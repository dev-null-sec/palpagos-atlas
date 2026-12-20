<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NAlert, NButton, NEmpty, NInput, NPagination, NProgress, NRadioButton, NRadioGroup, NSelect, NSwitch, NTag, NTooltip, NSpace } from 'naive-ui';
import { ArrowLeftRight, ArrowRight, ArrowUpDown, CheckCircle2, ChevronDown, Filter, GitFork, Plus, Search, ShieldAlert, SlidersHorizontal, Sparkles, X } from 'lucide-vue-next';
import type { GameDataBundle, PalSpecies, WorkSuitabilityType } from '@/contracts/game-data';
import type { ParsedPalInstance, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import type { BreedingSolveResult, BreedingStepNode } from '@/contracts/workers';
import { auditSupremeBossReadiness, solveBreedingPath } from '@/services/workbench-engine';
import { buildSpeciesLookup } from '@/workers/base-audit.core';
import {
  createBreedingIndex,
  findAllOffspringForParent,
  findAllParentPairsForTarget,
  findShortestBreedingChains,
  parseZukanSortKey,
  predictBreedingChild,
} from '@/utils/breeding-lookup';
import { formatSpeciesDisplayName } from '@/utils/display-names';
import { WORK_META, getElementIcon, getElementLabel } from '@/utils/work-icons';
import {
  BREEDING_PRESET_CATEGORIES,
  BREEDING_PRESETS,
  type BreedingPreset,
  type BreedingPresetCategory,
} from '@/data/breeding-presets';
import { TEAM_PRESETS, TEAM_TRACK_META, type TeamFlexOption, type TeamMemberPreset, type TeamPreset, type TeamTrack } from '@/data/team-presets';
import { ACTIVE_SKILL_META_MAP, RECOMMENDED_FRUIT_LIST, TRAP_SKILL_LIST } from '@/data/skill-meta';
import { useToast } from '@/utils/toast';
import PassiveBadge from '@/components/PassiveBadge.vue';
import PalAvatar from '@/components/PalAvatar.vue';
import PalElementIcons from '@/components/PalElementIcons.vue';
import PalPickerModal from '@/components/PalPickerModal.vue';
import PassivePickerModal from '@/components/PassivePickerModal.vue';

const props = defineProps<{
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  gameData: GameDataBundle;
  techFilterEnabled: boolean;
  initialTargetSpeciesId?: string;
  initialSubTab?: 'breeding' | 'lookup' | 'supreme' | 'teams';
  initialLookupMode?: 'reverse' | 'forward' | 'chain';
  initialLookupSpeciesId?: string;
  navigationTick?: number;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'locate-pal', pal: ParsedPalInstance): void;
}>();

const toast = useToast();
const activeSubTab = ref<'breeding' | 'lookup' | 'supreme' | 'teams'>(props.initialSubTab || 'breeding');
const selectedTeamId = ref<string>(TEAM_PRESETS[0]?.id ?? '');
const selectedFlexBySlot = ref<Record<string, string>>({});
const targetSpeciesId = ref(props.initialTargetSpeciesId || 'Anubis');
const requiredPassiveIds = ref<string[]>(['CraftSpeed_up2', 'CraftSpeed_up3']);
const inventoryOnly = ref(true);
const prioritizeHighIv = ref(false);
const maxGenerations = ref<2 | 3 | 4>(3);
const showPalPicker = ref(false);
const showPassivePicker = ref(false);
const solving = ref(false);
const result = ref<BreedingSolveResult | null>(null);

// 三模式专业配种计算器状态（反向查双亲 / 正向试配+单亲推演 / A->B 最短跨代桥接）
const lookupMode = ref<'reverse' | 'forward' | 'chain'>(props.initialLookupMode || 'reverse');
const comboParentA = ref('LazyDragon');
const comboParentB = ref('ElecCat');
const comboTarget = ref('Anubis');
const reverseRequiredParentId = ref<string>('');
const reverseOwnedFilter = ref<'all' | 'both' | 'one' | 'unique'>('all');
const reverseExcludeEndgame = ref(false);
const reverseKeyword = ref('');
const reverseSortBy = ref<'owned' | 'rarity' | 'unique' | 'rank_asc'>('owned');
const reversePage = ref(1);
const REVERSE_PAGE_SIZE = 36;

const singleParentKeyword = ref('');
const singleParentOwnedOnly = ref(false);
const singleParentExcludeEndgame = ref(false);
const singleParentSortBy = ref<'owned' | 'dex_asc' | 'rank_asc' | 'unique'>('owned');
const singleParentPage = ref(1);
const SINGLE_PARENT_PAGE_SIZE = 36;

const chainSourceId = ref('JetDragon');
const chainTargetId = ref('Anubis');
const chainPreferOwned = ref(true);
const chainExcludeEndgame = ref(false);
const chainMaxDepth = ref<2 | 3 | 4>(3);

type LookupPickerField = 'A' | 'B' | 'T' | 'REQ' | 'CHAIN_SRC' | 'CHAIN_TGT' | null;
const lookupPickerField = ref<LookupPickerField>(null);

watch(
  () => [props.initialTargetSpeciesId, props.initialSubTab, props.initialLookupMode, props.initialLookupSpeciesId, props.navigationTick],
  () => {
    if (props.initialSubTab) {
      activeSubTab.value = props.initialSubTab;
    }
    if (props.initialTargetSpeciesId && (!props.initialSubTab || props.initialSubTab === 'breeding')) {
      targetSpeciesId.value = props.initialTargetSpeciesId;
      if (!props.initialSubTab) activeSubTab.value = 'breeding';
    }
    if (props.initialLookupMode) {
      lookupMode.value = props.initialLookupMode;
    }
    if (props.initialLookupSpeciesId) {
      if (props.initialLookupMode === 'forward') {
        comboParentA.value = props.initialLookupSpeciesId;
      } else if (props.initialLookupMode === 'chain') {
        chainSourceId.value = props.initialLookupSpeciesId;
      } else {
        comboTarget.value = props.initialLookupSpeciesId;
      }
    }
  },
  { immediate: true }
);

const selectedBossId = ref(props.gameData.supremeBosses[0]?.id ?? '');
const presetCategory = ref<BreedingPresetCategory>('hot');

const visiblePresets = computed(() => {
  if (presetCategory.value === 'hot') {
    return BREEDING_PRESETS.filter((p) => p.featured);
  }
  return BREEDING_PRESETS.filter((p) => p.category === presetCategory.value);
});

function isPresetActive(preset: BreedingPreset): boolean {
  if (targetSpeciesId.value !== preset.speciesId) return false;
  if (requiredPassiveIds.value.length !== preset.passiveIds.length) return false;
  return preset.passiveIds.every((pid) => requiredPassiveIds.value.includes(pid));
}

function applyPreset(preset: BreedingPreset) {
  targetSpeciesId.value = preset.speciesId;
  requiredPassiveIds.value = preset.passiveIds.slice(0, 4);
}

const targetSpeciesObj = computed(() => speciesMap.value.get(targetSpeciesId.value));

const filteredSpeciesList = computed(() =>
  props.gameData.species.filter(
    (s) => !props.techFilterEnabled || (s.unlockTechLevel ?? 1) <= props.player.level + 8
  )
);

const ownedSpeciesCounts = computed(() => {
  const map: Record<string, number> = {};
  for (const pal of props.save.pals) {
    const key = speciesMap.value.get(pal.speciesId)?.id ?? pal.speciesId;
    map[key] = (map[key] ?? 0) + 1;
  }
  return map;
});

const ownedPassiveCounts = computed(() => {
  const map: Record<string, number> = {};
  for (const pal of props.save.pals) {
    const uniq = new Set(pal.passiveIds);
    for (const pid of uniq) {
      map[pid] = (map[pid] ?? 0) + 1;
    }
  }
  return map;
});

function removeRequiredPassive(pid: string) {
  requiredPassiveIds.value = requiredPassiveIds.value.filter((x) => x !== pid);
}

function updateRequiredPassives(nextIds: string[]) {
  requiredPassiveIds.value = Array.from(new Set(nextIds)).slice(0, 4);
}

const speciesMap = computed(() => buildSpeciesLookup(props.gameData.species));
const passiveMap = computed(() => new Map(props.gameData.passives.map((p) => [p.id, p])));
const activeSkillMap = computed(() => {
  const map = new Map<
    string,
    { id: string; nameZh: string; nameEn: string; element: string; power: number; cooldown: number; hasSkillFruit?: boolean; isUnique?: boolean }
  >();
  for (const s of props.gameData.activeSkills ?? []) {
    map.set(s.id, s);
    map.set(s.id.toLowerCase(), s);
  }
  return map;
});

function skillSourceTag(skId: string): { code: string; label: string; cls: string } {
  const sk = activeSkillMap.value.get(skId);
  if (sk?.isUnique) return { code: '专', label: '专属技能（建议保留）', cls: 'is-uniq' };
  if (sk?.hasSkillFruit) return { code: '果', label: '技能果实直学（无需配种遗传）', cls: 'is-fruit' };
  return { code: '遗', label: '无对应果实（需自带或配种遗传）', cls: 'is-gen' };
}

function getSkillMetaVerdict(skId: string): string {
  return ACTIVE_SKILL_META_MAP.get(skId)?.verdictZh ?? '';
}

function formatActiveSkillName(rawId: string): string {
  const clean = rawId.replace(/^EPalWazaID::/i, '').trim();
  const hit = activeSkillMap.value.get(clean) ?? activeSkillMap.value.get(clean.toLowerCase());
  if (!hit) return clean;
  return props.lang === 'zh' ? hit.nameZh : hit.nameEn;
}

// ==================== 毕业配队推荐（实档重复实例感知） ====================
const ownedPalsByCanonical = computed(() => {
  const map = new Map<string, ParsedPalInstance[]>();
  for (const p of props.save.pals) {
    const canon = speciesMap.value.get(p.speciesId)?.id ?? p.speciesId;
    const arr = map.get(canon);
    if (arr) arr.push(p);
    else map.set(canon, [p]);
  }
  for (const arr of map.values()) {
    arr.sort((a, b) => {
      if (b.condensationStar !== a.condensationStar) return b.condensationStar - a.condensationStar;
      if (b.level !== a.level) return b.level - a.level;
      const ivA = a.ivs.hp + Math.max(a.ivs.shot, a.ivs.melee) + a.ivs.defense;
      const ivB = b.ivs.hp + Math.max(b.ivs.shot, b.ivs.melee) + b.ivs.defense;
      return ivB - ivA;
    });
  }
  return map;
});

function resolveActiveMember(teamId: string, index: number, member: TeamMemberPreset) {
  const flexKey = `${teamId}:${index}`;
  const chosenId = selectedFlexBySlot.value[flexKey];
  const flexList = member.flexOptions ?? [];
  const chosenFlex: TeamFlexOption | undefined =
    flexList.length > 0
      ? flexList.find((o) => o.speciesId === chosenId) ?? flexList[0]
      : undefined;
  return {
    flexKey,
    flexOptions: flexList,
    chosenFlex,
    speciesId: chosenFlex?.speciesId ?? member.speciesId,
    passiveIds: chosenFlex?.passiveIds ?? member.passiveIds,
    activeSkillIds: chosenFlex?.activeSkillIds ?? member.activeSkillIds,
    whyZh: chosenFlex?.whyZh ?? member.whyZh,
    mustCondenseStar: chosenFlex?.mustCondenseStar ?? member.mustCondenseStar ?? 4,
  };
}

function selectFlexOption(flexKey: string, speciesId: string) {
  selectedFlexBySlot.value = {
    ...selectedFlexBySlot.value,
    [flexKey]: speciesId,
  };
}

function resolveTeamOwnership(team: TeamPreset) {
  const cursor = new Map<string, number>();
  let readySlots = 0;
  let fourStarSlots = 0;
  let coreSlots = 0;
  let coreReady = 0;
  const slots = team.members.map((member, index) => {
    const resolved = resolveActiveMember(team.id, index, member);
    const isFlex = resolved.flexOptions.length > 0;
    const list = ownedPalsByCanonical.value.get(resolved.speciesId) ?? [];
    const idx = cursor.get(resolved.speciesId) ?? 0;
    cursor.set(resolved.speciesId, idx + 1);
    const assigned = list[idx] ?? null;
    if (assigned) readySlots += 1;
    if (assigned && assigned.condensationStar >= resolved.mustCondenseStar) fourStarSlots += 1;
    if (!isFlex) {
      coreSlots += 1;
      if (assigned) coreReady += 1;
    }
    return {
      index,
      member,
      isFlex,
      flexKey: resolved.flexKey,
      flexOptions: resolved.flexOptions.map((opt) => ({
        ...opt,
        species: speciesMap.value.get(opt.speciesId),
        ownedCount: (ownedPalsByCanonical.value.get(opt.speciesId) ?? []).length,
      })),
      activeSpeciesId: resolved.speciesId,
      activePassiveIds: resolved.passiveIds,
      activeSkillIds: resolved.activeSkillIds,
      activeWhyZh: resolved.whyZh,
      mustCondenseStar: resolved.mustCondenseStar,
      species: speciesMap.value.get(resolved.speciesId),
      assignedPal: assigned,
      totalOwnedOfSpecies: list.length,
    };
  });
  return {
    team,
    slots,
    readySlots,
    fourStarSlots,
    coreSlots,
    coreReady,
    flexSlotCount: team.members.length - coreSlots,
    totalSlots: team.members.length,
  };
}

const teamEvaluations = computed(() => TEAM_PRESETS.map((t) => resolveTeamOwnership(t)));
const groupedTeamEvaluations = computed(() =>
  (['human', 'pal', 'explore'] as TeamTrack[]).map((track) => ({
    track,
    meta: TEAM_TRACK_META[track],
    items: teamEvaluations.value.filter((ev) => ev.team.track === track),
  }))
);
const activeTeamEval = computed(
  () => teamEvaluations.value.find((e) => e.team.id === selectedTeamId.value) ?? teamEvaluations.value[0]
);

function breedTeamSlot(speciesId: string, passiveIds: string[]) {
  targetSpeciesId.value = speciesId;
  requiredPassiveIds.value = passiveIds.slice(0, 4);
  activeSubTab.value = 'breeding';
  const name = formatSpeciesDisplayName(speciesId, speciesMap.value, props.lang);
  toast.info(`已填入「${name}」与 ${Math.min(4, passiveIds.length)} 条推荐词条`);
}

function lookupTeamSpecies(speciesId: string) {
  comboTarget.value = speciesId;
  reverseRequiredParentId.value = '';
  lookupMode.value = 'reverse';
  activeSubTab.value = 'lookup';
}

// 三模式配种索引与计算（复用纯函数模块，无 40 条截断）
const breedingIndex = computed(() =>
  createBreedingIndex(props.gameData.species, props.gameData.uniqueCombos)
);

const comboParentAObj = computed(() => speciesMap.value.get(comboParentA.value));
const comboParentBObj = computed(() => speciesMap.value.get(comboParentB.value));
const comboTargetObj = computed(() => speciesMap.value.get(comboTarget.value));
const reverseRequiredParentObj = computed(() =>
  reverseRequiredParentId.value ? speciesMap.value.get(reverseRequiredParentId.value) : undefined
);
const chainSourceObj = computed(() => speciesMap.value.get(chainSourceId.value));
const chainTargetObj = computed(() => speciesMap.value.get(chainTargetId.value));

const forwardBreedingResult = computed(() =>
  predictBreedingChild(comboParentA.value, comboParentB.value, breedingIndex.value)
);

const allReverseRecipes = computed(() =>
  findAllParentPairsForTarget(comboTarget.value, breedingIndex.value, ownedSpeciesCounts.value)
);

const reverseOwnedBothCount = computed(
  () => allReverseRecipes.value.filter((r) => r.ownedPairScore === 2).length
);

const filteredReverseRecipes = computed(() => {
  const kw = reverseKeyword.value.trim().toLowerCase();
  const reqId = reverseRequiredParentId.value;
  const rows = allReverseRecipes.value.filter((row) => {
    if (reqId && row.a.id !== reqId && row.b.id !== reqId) return false;
    if (reverseOwnedFilter.value === 'both' && row.ownedPairScore < 2) return false;
    if (reverseOwnedFilter.value === 'one' && row.ownedPairScore < 1) return false;
    if (reverseOwnedFilter.value === 'unique' && !row.isUnique) return false;
    if (reverseExcludeEndgame.value && row.hasEndgameParent && row.ownedPairScore < 2) return false;
    if (!kw) return true;
    const hay = `${row.a.nameZh} ${row.a.nameEn} #${row.a.zukanIndex} ${row.b.nameZh} ${row.b.nameEn} #${row.b.zukanIndex}`.toLowerCase();
    return hay.includes(kw);
  });

  return [...rows].sort((x, y) => {
    if (reverseSortBy.value === 'rarity') {
      return x.combinedRarity - y.combinedRarity || y.ownedPairScore - x.ownedPairScore;
    }
    if (reverseSortBy.value === 'unique') {
      return Number(y.isUnique) - Number(x.isUnique) || y.ownedPairScore - x.ownedPairScore || x.combinedRarity - y.combinedRarity;
    }
    if (reverseSortBy.value === 'rank_asc') {
      return x.avgRank - y.avgRank || y.ownedPairScore - x.ownedPairScore;
    }
    return (
      y.ownedPairScore - x.ownedPairScore ||
      Number(y.isUnique) - Number(x.isUnique) ||
      x.combinedRarity - y.combinedRarity
    );
  });
});

const pagedReverseRecipes = computed(() => {
  const maxPage = Math.max(1, Math.ceil(filteredReverseRecipes.value.length / REVERSE_PAGE_SIZE));
  const cur = Math.min(reversePage.value, maxPage);
  const start = (cur - 1) * REVERSE_PAGE_SIZE;
  return filteredReverseRecipes.value.slice(start, start + REVERSE_PAGE_SIZE);
});

watch([comboTarget, reverseRequiredParentId, reverseOwnedFilter, reverseExcludeEndgame, reverseKeyword, reverseSortBy], () => {
  reversePage.value = 1;
});

const allSingleParentOffspring = computed(() =>
  findAllOffspringForParent(comboParentA.value, breedingIndex.value, ownedSpeciesCounts.value)
);

const filteredSingleParentOffspring = computed(() => {
  const kw = singleParentKeyword.value.trim().toLowerCase();
  const rows = allSingleParentOffspring.value.filter((row) => {
    if (singleParentOwnedOnly.value && row.partnerOwnedCount <= 0) return false;
    if (singleParentExcludeEndgame.value && row.hasEndgamePartner && row.partnerOwnedCount <= 0) return false;
    if (!kw) return true;
    const hay = `${row.partner.nameZh} ${row.partner.nameEn} #${row.partner.zukanIndex} ${row.child.nameZh} ${row.child.nameEn} #${row.child.zukanIndex}`.toLowerCase();
    return hay.includes(kw);
  });

  return [...rows].sort((x, y) => {
    if (singleParentSortBy.value === 'dex_asc') {
      return parseZukanSortKey(x.child.zukanIndex, x.child.indexOrder) - parseZukanSortKey(y.child.zukanIndex, y.child.indexOrder);
    }
    if (singleParentSortBy.value === 'rank_asc') {
      return x.child.combiRank - y.child.combiRank || y.partnerOwnedCount - x.partnerOwnedCount;
    }
    if (singleParentSortBy.value === 'unique') {
      return Number(y.isUnique) - Number(x.isUnique) || y.partnerOwnedCount - x.partnerOwnedCount || x.child.combiRank - y.child.combiRank;
    }
    return (
      Number(y.partnerOwnedCount > 0) - Number(x.partnerOwnedCount > 0) ||
      Number(y.isUnique) - Number(x.isUnique) ||
      x.child.combiRank - y.child.combiRank
    );
  });
});

const pagedSingleParentOffspring = computed(() => {
  const maxPage = Math.max(1, Math.ceil(filteredSingleParentOffspring.value.length / SINGLE_PARENT_PAGE_SIZE));
  const cur = Math.min(singleParentPage.value, maxPage);
  const start = (cur - 1) * SINGLE_PARENT_PAGE_SIZE;
  return filteredSingleParentOffspring.value.slice(start, start + SINGLE_PARENT_PAGE_SIZE);
});

watch([comboParentA, singleParentKeyword, singleParentOwnedOnly, singleParentExcludeEndgame, singleParentSortBy], () => {
  singleParentPage.value = 1;
});

const shortestChains = computed(() =>
  findShortestBreedingChains(chainSourceId.value, chainTargetId.value, breedingIndex.value, ownedSpeciesCounts.value, {
    maxDepth: chainMaxDepth.value,
    maxResults: 6,
    preferOwnedPartners: chainPreferOwned.value,
    excludeEndgamePartners: chainExcludeEndgame.value,
  })
);

function swapForwardParents() {
  const tmp = comboParentA.value;
  comboParentA.value = comboParentB.value;
  comboParentB.value = tmp;
}

function swapChainEndpoints() {
  const tmp = chainSourceId.value;
  chainSourceId.value = chainTargetId.value;
  chainTargetId.value = tmp;
}

function loadPairIntoForward(aId: string, bId: string) {
  comboParentA.value = aId;
  comboParentB.value = bId;
  lookupMode.value = 'forward';
}

function topSpeciesWorks(sp?: PalSpecies): Array<{ type: WorkSuitabilityType; level: number; icon: string; label: string }> {
  if (!sp) return [];
  return (Object.entries(sp.workSuitability) as Array<[WorkSuitabilityType, number]>)
    .filter(([, lv]) => lv > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([type, level]) => ({
      type,
      level,
      icon: WORK_META[type].icon,
      label: props.lang === 'zh' ? WORK_META[type].labelZh : WORK_META[type].labelEn,
    }));
}

const lookupPickerTitle = computed(() => {
  switch (lookupPickerField.value) {
    case 'A':
      return '选择亲代 A（母本 / 起点）';
    case 'B':
      return '选择亲代 B（搭档）';
    case 'T':
      return '选择目标子代帕鲁（查全部可行双亲）';
    case 'REQ':
      return '限定必须包含的一侧亲代（可选）';
    case 'CHAIN_SRC':
      return '选择起始帕鲁（词条来源起点）';
    case 'CHAIN_TGT':
      return '选择最终目标帕鲁';
    default:
      return '选择帕鲁';
  }
});

const lookupPickerSelectedId = computed(() => {
  switch (lookupPickerField.value) {
    case 'A':
      return comboParentA.value;
    case 'B':
      return comboParentB.value;
    case 'T':
      return comboTarget.value;
    case 'REQ':
      return reverseRequiredParentId.value;
    case 'CHAIN_SRC':
      return chainSourceId.value;
    case 'CHAIN_TGT':
      return chainTargetId.value;
    default:
      return '';
  }
});

function onLookupPickerSelect(speciesId: string) {
  if (lookupPickerField.value === 'A') comboParentA.value = speciesId;
  else if (lookupPickerField.value === 'B') comboParentB.value = speciesId;
  else if (lookupPickerField.value === 'T') {
    comboTarget.value = speciesId;
    reverseRequiredParentId.value = '';
  } else if (lookupPickerField.value === 'REQ') reverseRequiredParentId.value = speciesId;
  else if (lookupPickerField.value === 'CHAIN_SRC') chainSourceId.value = speciesId;
  else if (lookupPickerField.value === 'CHAIN_TGT') chainTargetId.value = speciesId;
  lookupPickerField.value = null;
}

function onLookupPickerClear() {
  if (lookupPickerField.value === 'REQ') {
    reverseRequiredParentId.value = '';
  }
  lookupPickerField.value = null;
}

const passiveLabels = computed<Record<string, string>>(() => {
  const out: Record<string, string> = {};
  for (const p of props.gameData.passives) {
    out[p.id] = p.nameZh;
  }
  return out;
});

const supremeAudit = computed(() => {
  const boss =
    props.gameData.supremeBosses.find((b) => b.id === selectedBossId.value) ??
    props.gameData.supremeBosses[0];
  if (!boss) return null;
  return auditSupremeBossReadiness(boss, props.save.pals, {
    species: props.gameData.species,
    passives: props.gameData.passives,
  });
});

let solveSeq = 0;

async function runSolve() {
  const seq = ++solveSeq;
  solving.value = true;
  try {
    const res = await solveBreedingPath(
      {
        targetSpeciesId: targetSpeciesId.value,
        requiredPassiveIds: requiredPassiveIds.value.slice(0, 4),
        inventoryOnly: inventoryOnly.value,
        maxGenerations: maxGenerations.value,
        prioritizeHighIv: prioritizeHighIv.value,
        ownedPals: props.save.pals,
        speciesList: props.gameData.species,
        uniqueCombos: props.gameData.uniqueCombos,
      },
      { passiveLabels: passiveLabels.value }
    );
    if (seq === solveSeq) {
      result.value = res;
    }
  } finally {
    if (seq === solveSeq) {
      solving.value = false;
    }
  }
}

watch(
  () => [
    targetSpeciesId.value,
    requiredPassiveIds.value.join(','),
    inventoryOnly.value,
    prioritizeHighIv.value,
    maxGenerations.value,
    props.save.pals.length,
  ],
  () => {
    void runSolve();
  },
  { immediate: true }
);

function groupNodesByGen(nodes: BreedingStepNode[]): Array<{ gen: number; items: BreedingStepNode[] }> {
  const map = new Map<number, BreedingStepNode[]>();
  for (const n of nodes) {
    const arr = map.get(n.generation) ?? [];
    arr.push(n);
    map.set(n.generation, arr);
  }
  return Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([gen, items]) => ({ gen, items }));
}

function nodeParentNames(node: BreedingStepNode, allNodes: BreedingStepNode[]): string | null {
  if (!node.parentAStepId || !node.parentBStepId) return null;
  const pa = allNodes.find((x) => x.stepId === node.parentAStepId);
  const pb = allNodes.find((x) => x.stepId === node.parentBStepId);
  if (!pa || !pb) return null;
  const na = speciesMap.value.get(pa.speciesId)?.nameZh ?? pa.speciesId;
  const nb = speciesMap.value.get(pb.speciesId)?.nameZh ?? pb.speciesId;
  return `${na} × ${nb}`;
}

function formatLocation(pal: ParsedPalInstance): string {
  if (pal.location.kind === 'palbox') {
    return `帕鲁箱 P${pal.location.boxPage ?? '?'}-${pal.location.boxSlot ?? '?'}`;
  }
  if (pal.location.kind === 'global_storage') {
    return `全局箱 P${pal.location.boxPage ?? '?'}-${pal.location.boxSlot ?? '?'}`;
  }
  if (pal.location.kind === 'base') return '据点在岗';
  if (pal.location.kind === 'party') return '随身队伍';
  return '其他位置';
}
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <h1 class="wb-page-title">配种规划与「霸」备战</h1>
      <div class="wb-inline-metrics">
        <span>仓库 <b>{{ save.pals.length }}</b> 只可配</span>
        <span class="wb-sep">·</span>
        <span><b>{{ gameData.species.length }}</b> 物种配方</span>
        <span class="wb-sep">·</span>
        <span><b>{{ gameData.uniqueCombos.length }}</b> 固定组合</span>
      </div>
    </div>

    <div class="wb-subtabs" role="tablist">
      <button
        type="button"
        role="tab"
        class="wb-subtab"
        :class="{ 'is-active': activeSubTab === 'breeding' }"
        @click="activeSubTab = 'breeding'"
      >
        <span>仓库词条路线</span>
      </button>
      <button
        type="button"
        role="tab"
        class="wb-subtab"
        :class="{ 'is-active': activeSubTab === 'lookup' }"
        @click="activeSubTab = 'lookup'"
      >
        <span>配种公式正反查</span>
      </button>
      <button
        type="button"
        role="tab"
        class="wb-subtab"
        :class="{ 'is-active': activeSubTab === 'supreme' }"
        @click="activeSubTab = 'supreme'"
      >
        <span>「霸」与团本备战</span>
        <span v-if="supremeAudit" class="wb-subtab-count tabular-nums">{{ supremeAudit.readyCount }} 达标</span>
      </button>
      <button
        type="button"
        role="tab"
        class="wb-subtab"
        :class="{ 'is-active': activeSubTab === 'teams' }"
        @click="activeSubTab = 'teams'"
      >
        <span>毕业配队推荐</span>
        <span class="wb-subtab-count tabular-nums">{{ TEAM_PRESETS.length }} 套</span>
      </button>
    </div>

    <template v-if="activeSubTab === 'breeding'">
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <section class="wb-card">
          <!-- 1.1 毕业词条预设库（按用途分类切换，悬停看配招思路与 4 词条明细） -->
          <div style="display: flex; flex-direction: column; gap: 9px; margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px solid var(--wb-border);">
            <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;">
              <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <span class="wb-muted" style="font-size: 12px;">毕业词条预设：</span>
                <div class="wb-preset-cats" role="tablist" aria-label="毕业预设分类">
                  <button
                    v-for="cat in BREEDING_PRESET_CATEGORIES"
                    :key="cat.key"
                    type="button"
                    role="tab"
                    class="wb-preset-cat-btn"
                    :class="{ 'is-active': presetCategory === cat.key }"
                    :aria-selected="presetCategory === cat.key"
                    @click="presetCategory = cat.key"
                  >
                    {{ cat.label }}
                  </button>
                </div>
              </div>
              <span class="wb-muted tabular-nums" style="font-size: 11.5px;">
                共 {{ BREEDING_PRESETS.length }} 套 1.1 实机毕业方案 · 悬停看配招思路
              </span>
            </div>

            <div class="wb-preset-strip">
              <n-tooltip
                v-for="preset in visiblePresets"
                :key="preset.id"
                trigger="hover"
                placement="bottom"
              >
                <template #trigger>
                  <button
                    type="button"
                    class="wb-layer-chip wb-preset-chip"
                    :class="{ 'is-active': isPresetActive(preset) }"
                    @click="applyPreset(preset)"
                  >
                    <PalAvatar
                      :species="speciesMap.get(preset.speciesId)"
                      :species-id="preset.speciesId"
                      :size="22"
                      :show-element="false"
                    />
                    <span class="wb-preset-chip-name">{{ preset.label }}</span>
                    <span class="wb-preset-chip-tag">{{ preset.roleTag }}</span>
                  </button>
                </template>
                <div style="max-width: 280px; display: flex; flex-direction: column; gap: 5px; font-size: 12px; line-height: 1.5;">
                  <strong style="color: #f8fafc;">{{ preset.label }}（{{ preset.roleTag }}）</strong>
                  <div style="color: #cbd5e1;">{{ preset.tip }}</div>
                  <div style="color: #5eead4;">
                    词条：{{ preset.passiveIds.map((pid) => passiveMap.get(pid)?.nameZh ?? pid).join(' · ') }}
                  </div>
                </div>
              </n-tooltip>
            </div>
          </div>

          <!-- 两列可视化触发器：左侧目标帕鲁弹窗卡 + 右侧 4 词条槽位面板（小屏自动单列） -->
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr)); gap: 14px; align-items: stretch;">
            <!-- 目标帕鲁弹窗按钮 -->
            <div style="display: flex; flex-direction: column; gap: 6px;">
              <div class="wb-muted" style="font-size: 12px;">目标子代帕鲁</div>
              <button
                type="button"
                class="wb-picker-trigger"
                @click="showPalPicker = true"
              >
                <div style="display: flex; align-items: center; gap: 11px; min-width: 0;">
                  <PalAvatar :species="targetSpeciesObj" :species-id="targetSpeciesId" :size="44" />
                  <div style="min-width: 0;">
                    <div style="display: flex; align-items: center; gap: 6px;">
                      <span class="wb-pal-name-row">
                        <PalElementIcons :elements="targetSpeciesObj?.elements" :size="14" :lang="lang" />
                        <strong style="font-size: 14.5px; color: #f8fafc;">
                          {{ formatSpeciesDisplayName(targetSpeciesId, speciesMap, lang) }}
                        </strong>
                      </span>
                      <span v-if="targetSpeciesObj" class="wb-muted tabular-nums" style="font-size: 11.5px;">
                        #{{ targetSpeciesObj.zukanIndex }}
                      </span>
                    </div>
                    <div class="wb-muted" style="font-size: 12px; margin-top: 2px;">
                      仓库现有 {{ ownedSpeciesCounts[targetSpeciesObj?.id ?? targetSpeciesId] ?? 0 }} 只 ·
                      配种值 {{ targetSpeciesObj?.combiRank ?? '?' }} ·
                      {{ targetSpeciesObj?.allowRegularBreeding ? '常规可合成' : '仅限同种/固定配方' }}
                    </div>
                  </div>
                </div>
                <span style="display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: var(--wb-accent); white-space: nowrap; flex-shrink: 0;">
                  更换 <ChevronDown :size="14" />
                </span>
              </button>
            </div>

            <!-- 期望必带词条 4 槽位区 -->
            <div style="display: flex; flex-direction: column; gap: 6px;">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <span class="wb-muted" style="font-size: 12px;">
                  期望必带词条（<b class="tabular-nums" style="color: var(--wb-text);">{{ requiredPassiveIds.length }}/4</b>）
                </span>
                <n-button v-if="requiredPassiveIds.length >= 4" size="tiny" quaternary type="info" @click="showPassivePicker = true">
                  <template #icon><SlidersHorizontal :size="12" /></template>
                  更换词条
                </n-button>
              </div>
              <div
                style="flex: 1; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 12px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);"
              >
                <span
                  v-for="pid in requiredPassiveIds"
                  :key="pid"
                  style="display: inline-flex; align-items: center; gap: 3px; padding: 2px 5px 2px 3px; border-radius: 7px; background: rgba(255, 255, 255, 0.04); border: 1px solid var(--wb-border);"
                >
                  <PassiveBadge :skill-id="pid" :skill-map="passiveMap" :lang="lang" />
                  <button
                    type="button"
                    class="wb-icon-close-btn"
                    title="移除该词条"
                    @click="removeRequiredPassive(pid)"
                  >
                    <X :size="12" />
                  </button>
                </span>

                <button
                  v-if="requiredPassiveIds.length < 4"
                  type="button"
                  class="wb-add-passive-btn"
                  @click="showPassivePicker = true"
                >
                  <Plus :size="13" /> 添加词条（余 {{ 4 - requiredPassiveIds.length }}）
                </button>
                <span v-else class="wb-muted" style="font-size: 11.5px; color: var(--wb-gold);">
                  已满 4/4 个词条上限
                </span>
              </div>
            </div>
          </div>

          <!-- 求解控制条 -->
          <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--wb-border);">
            <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 14px;">
              <div style="display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <span class="wb-muted" style="white-space: nowrap; font-size: 12px;">搜索深度：</span>
                <n-radio-group v-model:value="maxGenerations" size="small">
                  <n-radio-button :value="2">2 代</n-radio-button>
                  <n-radio-button :value="3">3 代</n-radio-button>
                  <n-radio-button :value="4">4 代</n-radio-button>
                </n-radio-group>
              </div>

              <label style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer; user-select: none;">
                <n-switch v-model:value="inventoryOnly" size="small" />
                <span class="wb-muted" style="font-size: 12px;">仅用已有库存</span>
              </label>

              <label style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer; user-select: none;">
                <n-switch v-model:value="prioritizeHighIv" size="small" />
                <span class="wb-muted" style="font-size: 12px;">优先高个体值（IV）</span>
              </label>
            </div>

            <span class="wb-muted tabular-nums" style="font-size: 12px;">
              {{ solving ? '正在计算路线…' : result ? `已自动计算 · ${result.elapsedMs} ms` : '修改条件后自动计算' }}
            </span>
          </div>
        </section>

        <PalPickerModal
          v-model:show="showPalPicker"
          :species-list="filteredSpeciesList"
          :selected-id="targetSpeciesId"
          :owned-counts="ownedSpeciesCounts"
          title="选择目标子代帕鲁"
          :lang="lang"
          @select="(id) => (targetSpeciesId = id)"
        />

        <PassivePickerModal
          v-model:show="showPassivePicker"
          :passives="gameData.passives"
          :selected-ids="requiredPassiveIds"
          :owned-passive-counts="ownedPassiveCounts"
          :max-count="4"
          :lang="lang"
          @update:selected-ids="updateRequiredPassives"
        />

        <n-alert
          v-if="result?.note && (result.routes.length === 0 || result.truncatedByBudget)"
          type="warning"
          :bordered="false"
        >
          {{ result.note.replace(/剪枝搜索中/g, '').replace(/，扩展 \d+ 节点/g, '') }}（耗时 {{ result.elapsedMs }} ms{{ result.truncatedByBudget ? ' · 已返回当前最优方案' : '' }}）
        </n-alert>
        <div
          v-else-if="result?.note"
          class="wb-muted"
          style="display: flex; align-items: center; gap: 6px; font-size: 12px; padding: 0 2px;"
        >
          <span class="wb-status-dot is-ok" />
          <span>{{ result.note.replace(/剪枝搜索中/g, '').replace(/，扩展 \d+ 节点/g, '') }}（{{ result.elapsedMs }} ms）</span>
        </div>

        <div v-if="result && result.routes.length > 0" style="display: flex; flex-direction: column; gap: 12px;">
          <div v-for="(route, rIdx) in result.routes" :key="route.planId" class="wb-card">
            <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; padding-bottom: 10px; border-bottom: 1px solid var(--wb-border);">
              <strong style="font-size: 13.5px;">方案 {{ rIdx + 1 }}</strong>
              <div class="wb-inline-metrics">
                <span><b>{{ route.totalGenerations }}</b> 代</span>
                <span class="wb-sep">·</span>
                <span>预估 <b style="color: var(--wb-gold);">{{ route.estimatedTotalCakes }}</b> 蛋糕</span>
                <span class="wb-sep">·</span>
                <span>综合评分 <b style="color: var(--wb-emerald);">{{ route.overallScore }}</b></span>
                <template v-if="route.missingWildSpeciesIds.length > 0">
                  <span class="wb-sep">·</span>
                  <span style="color: #fca5a5;">需野外补抓 {{ route.missingWildSpeciesIds.length }} 种</span>
                </template>
              </div>
            </div>

            <!-- 分代繁育树（桌面横向展开，手机端自动纵向顺排免横滑） -->
            <div class="wb-breeding-tree" style="display: flex; gap: 8px; overflow-x: auto; align-items: stretch; padding-bottom: 4px;">
              <template v-for="(col, cIdx) in groupNodesByGen(route.nodes)" :key="col.gen">
                <div class="wb-breeding-tree-col" style="min-width: 196px; flex: 1 1 200px; display: flex; flex-direction: column; gap: 8px;">
                  <div class="wb-muted" style="font-weight: 600; font-size: 12px; letter-spacing: 0.3px;">
                    {{
                      col.gen === 0
                        ? col.items.some((n) => !n.sourcePal)
                          ? 'G0 · 亲代来源（含补抓）'
                          : 'G0 · 仓库现成亲代'
                        : `G${col.gen} · 合成子代`
                    }}
                  </div>
                  <div
                    v-for="node in col.items"
                    :key="node.stepId"
                    style="padding: 10px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);"
                    :style="
                      node.generation === 0 && !node.sourcePal
                        ? 'border-color: rgba(245, 158, 11, 0.5);'
                        : !node.sourcePal
                          ? 'border-color: rgba(52, 211, 153, 0.42);'
                          : ''
                    "
                  >
                    <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 7px;">
                      <PalAvatar
                        :species="speciesMap.get(node.speciesId)"
                        :species-id="node.speciesId"
                        :size="36"
                      />
                      <div style="flex: 1; min-width: 0;">
                        <div style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap; font-weight: 600; font-size: 13.5px; line-height: 1.25;">
                          <span class="wb-pal-name-row">
                            <PalElementIcons :elements="speciesMap.get(node.speciesId)?.elements" :size="12" :gap="1" :lang="lang" />
                            <span>{{ speciesMap.get(node.speciesId)?.nameZh ?? node.speciesId }}</span>
                          </span>
                          <span v-if="node.sourcePal" class="wb-muted" style="font-size: 11.5px; font-weight: 400;">
                            ({{ node.sourcePal.gender === 'Male' ? '♂' : '♀' }} Lv.{{ node.sourcePal.level }})
                          </span>
                        </div>
                        <div v-if="nodeParentNames(node, route.nodes)" class="wb-muted" style="color: var(--wb-emerald); font-size: 11.5px;">
                          配方：{{ nodeParentNames(node, route.nodes) }}
                        </div>
                        <div v-else-if="node.sourcePal" class="wb-muted" style="font-size: 11.5px;">
                          {{ formatLocation(node.sourcePal) }}
                        </div>
                        <div v-else-if="node.generation === 0" class="wb-muted" style="color: var(--wb-gold); font-size: 11.5px;">
                          野外补抓 · 抓任意白板亲代
                        </div>
                      </div>
                    </div>

                    <n-space v-if="node.expectedPassives.length > 0" size="small" style="margin-bottom: 7px;">
                      <PassiveBadge v-for="pid in node.expectedPassives" :key="pid" :skill-id="pid" :skill-map="passiveMap" :lang="lang" />
                    </n-space>

                    <div v-if="node.sourcePal" style="display: flex; justify-content: flex-end;">
                      <n-button size="tiny" secondary type="info" @click="emit('locate-pal', node.sourcePal)">
                        在帕鲁箱定位 ↗
                      </n-button>
                    </div>
                    <div v-else-if="node.generation === 0" class="wb-muted" style="font-size: 11.5px;">
                      缺少该亲代物种，野外捕捉 1~2 只即可开孵
                    </div>
                    <div v-else class="wb-muted" style="font-size: 11.5px;">
                      单步遗传 ~{{ Math.round(node.estimatedStepProbability * 100) }}% · 约 {{ node.estimatedCakes }} 蛋糕
                    </div>
                  </div>
                </div>

                <div
                  v-if="cIdx < groupNodesByGen(route.nodes).length - 1"
                  class="wb-breeding-tree-arrow"
                  style="display: flex; align-items: center; justify-content: center; flex-shrink: 0;"
                >
                  <svg width="22" height="20" viewBox="0 0 22 20" fill="none" aria-hidden="true">
                    <path d="M1 10H18" stroke="rgba(45, 212, 191, 0.58)" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="3 3" />
                    <path d="M13 5L19 10L13 15" stroke="#2dd4bf" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                </div>
              </template>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- 三模式专业配种公式计算器（对标 Paldb / Palworld.gg / Palpedia + 实档库存联动） -->
    <template v-else-if="activeSubTab === 'lookup'">
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <!-- 三模式切换条（无外框轻量工具栏） -->
        <div class="wb-toolbar" style="justify-content: space-between;">
          <div class="wb-mode-switcher" role="tablist" aria-label="配种计算模式">
            <button
              type="button"
              role="tab"
              class="wb-mode-btn"
              :class="{ 'is-active': lookupMode === 'reverse' }"
              :aria-selected="lookupMode === 'reverse'"
              @click="lookupMode = 'reverse'"
            >
              反向查双亲
            </button>
            <button
              type="button"
              role="tab"
              class="wb-mode-btn"
              :class="{ 'is-active': lookupMode === 'forward' }"
              :aria-selected="lookupMode === 'forward'"
              @click="lookupMode = 'forward'"
            >
              正向试配与推演
            </button>
            <button
              type="button"
              role="tab"
              class="wb-mode-btn"
              :class="{ 'is-active': lookupMode === 'chain' }"
              :aria-selected="lookupMode === 'chain'"
              @click="lookupMode = 'chain'"
            >
              A → B 跨代传词条
            </button>
          </div>
          <span class="wb-muted" style="font-size: 12px;">
            实时对照当前仓库库存
          </span>
        </div>

        <!-- ==================== 模式 1：反向查双亲（全量无截断 + 必含亲代过滤 + 多维排序） ==================== -->
        <template v-if="lookupMode === 'reverse'">
          <div class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
            <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px;">
              <!-- 大图鉴目标卡（点击更换目标） -->
              <button
                type="button"
                class="wb-picker-trigger"
                style="flex: 0 1 auto; min-width: min(320px, 100%); padding: 10px 14px;"
                @click="lookupPickerField = 'T'"
              >
                <PalAvatar :species="comboTargetObj" :species-id="comboTarget" :size="50" :show-element="false" />
                <div style="flex: 1; min-width: 0;">
                  <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                    <span class="wb-pal-name-row">
                      <PalElementIcons :elements="comboTargetObj?.elements" :size="15" :lang="lang" />
                      <strong style="font-size: 15.5px; color: #f8fafc;">
                        {{ formatSpeciesDisplayName(comboTarget, speciesMap, lang) }}
                      </strong>
                    </span>
                    <span v-if="comboTargetObj" class="wb-muted tabular-nums" style="font-size: 12px;">#{{ comboTargetObj.zukanIndex }}</span>
                  </div>
                  <div class="wb-muted" style="font-size: 12px; margin-top: 3px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                    <span>配种值 <b class="tabular-nums">{{ comboTargetObj?.combiRank ?? '--' }}</b></span>
                    <span>{{ comboTargetObj?.allowRegularBreeding ? '常规可合成' : '仅限固定/同种' }}</span>
                    <span
                      v-for="wk in topSpeciesWorks(comboTargetObj)"
                      :key="wk.type"
                      style="display: inline-flex; align-items: center; gap: 2px; color: #cbd5e1;"
                    >
                      <img :src="wk.icon" alt="" style="width: 12px; height: 12px;" />{{ wk.level }}
                    </span>
                  </div>
                </div>
                <span style="display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: var(--wb-accent); white-space: nowrap; flex-shrink: 0;">
                  更换目标 <ChevronDown :size="14" />
                </span>
              </button>

              <!-- 目标统计与一键直达词条路线 -->
              <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px;">
                <span class="wb-pill-stat">全量可行双亲 <b class="tabular-nums">{{ allReverseRecipes.length }}</b> 组</span>
                <span class="wb-pill-stat" style="border-color: rgba(52, 211, 153, 0.32); color: #6ee7b7;">
                  双亲仓库都有 <b class="tabular-nums">{{ reverseOwnedBothCount }}</b> 组
                </span>
                <n-button
                  size="small"
                  type="info"
                  secondary
                  @click="targetSpeciesId = comboTarget; activeSubTab = 'breeding';"
                >
                  <template #icon><GitFork :size="13" /></template>
                  用实档词条算多代路线
                </n-button>
              </div>
            </div>

            <!-- 筛选 + 必含亲代锁定 + 排序栏 -->
            <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding-top: 10px; border-top: 1px solid var(--wb-border);">
              <button
                type="button"
                class="wb-layer-chip"
                :class="{ 'is-active': Boolean(reverseRequiredParentObj) }"
                style="padding: 4px 10px;"
                @click="lookupPickerField = 'REQ'"
              >
                <Filter v-if="!reverseRequiredParentObj" :size="13" />
                <PalAvatar v-else :species="reverseRequiredParentObj" :species-id="reverseRequiredParentObj.id" :size="18" :show-element="false" />
                <span>
                  {{
                    reverseRequiredParentObj
                      ? `必含亲代：${reverseRequiredParentObj.nameZh}`
                      : '限定必含某只亲代（可选）'
                  }}
                </span>
                <X
                  v-if="reverseRequiredParentObj"
                  :size="13"
                  style="margin-left: 2px; opacity: 0.8;"
                  @click.stop="reverseRequiredParentId = ''"
                />
              </button>

              <n-input
                v-model:value="reverseKeyword"
                size="small"
                clearable
                style="width: 185px;"
                placeholder="搜亲代名称 / 编号…"
              >
                <template #prefix><Search :size="13" /></template>
              </n-input>

              <n-radio-group v-model:value="reverseOwnedFilter" size="small">
                <n-radio-button value="all">全部</n-radio-button>
                <n-radio-button value="both">双亲都有</n-radio-button>
                <n-radio-button value="one">已有≥1亲</n-radio-button>
                <n-radio-button value="unique">仅固定</n-radio-button>
              </n-radio-group>

              <div style="display: inline-flex; align-items: center; gap: 5px;">
                <ArrowUpDown :size="13" style="color: var(--wb-muted);" />
                <n-select
                  v-model:value="reverseSortBy"
                  size="small"
                  style="width: 158px;"
                  :options="[
                    { label: '按仓库最省事排序', value: 'owned' },
                    { label: '按亲代易获取排序', value: 'rarity' },
                    { label: '按固定配方优先', value: 'unique' },
                    { label: '按配种值升序', value: 'rank_asc' },
                  ]"
                />
              </div>

              <label style="display: inline-flex; align-items: center; gap: 5px; cursor: pointer; user-select: none;">
                <n-switch v-model:value="reverseExcludeEndgame" size="small" />
                <span class="wb-muted" style="font-size: 12px;">排除未持有传说/终局</span>
              </label>
            </div>
          </div>

          <!-- 顶部计数与分页 -->
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
            <span class="wb-muted" style="font-size: 12px;">
              当前匹配 <b class="tabular-nums" style="color: var(--wb-text);">{{ filteredReverseRecipes.length }}</b> 组双亲（点击任一亲代可继续反查，点击「试配」可带入正向推演）
            </span>
            <n-pagination
              v-if="filteredReverseRecipes.length > REVERSE_PAGE_SIZE"
              v-model:page="reversePage"
              :page-size="REVERSE_PAGE_SIZE"
              :item-count="filteredReverseRecipes.length"
              size="small"
            />
          </div>

          <n-empty
            v-if="pagedReverseRecipes.length === 0"
            description="当前筛选条件下暂无可用双亲组合，可放宽库存筛选或清除「必含亲代」限制"
            style="padding: 36px 0;"
          />

          <div v-else class="wb-card-grid-3">
            <div
              v-for="row in pagedReverseRecipes"
              :key="`${row.a.id}|${row.b.id}`"
              class="wb-card"
              style="padding: 10px 12px; display: flex; flex-direction: column; gap: 8px;"
              :style="
                row.ownedPairScore === 2
                  ? 'border-color: rgba(52, 211, 153, 0.34);'
                  : row.isUnique
                    ? 'border-color: rgba(234, 182, 77, 0.38);'
                    : ''
              "
            >
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
                <div style="display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1;">
                  <button
                    type="button"
                    class="wb-inline-pal-btn"
                    :title="`查看 ${row.a.nameZh} 的双亲配方`"
                    @click="comboTarget = row.a.id; reverseRequiredParentId = ''"
                  >
                    <PalAvatar :species="row.a" :species-id="row.a.id" :size="28" />
                    <PalElementIcons :elements="row.a.elements" :size="12" :gap="1" :lang="lang" />
                    <span class="wb-inline-pal-name">{{ row.a.nameZh }}</span>
                    <span v-if="row.ownedA > 0" class="wb-owned-dot" :title="`仓库已有 ${row.ownedA} 只`" />
                  </button>
                  <span class="wb-muted" style="flex-shrink: 0;">×</span>
                  <button
                    type="button"
                    class="wb-inline-pal-btn"
                    :title="`查看 ${row.b.nameZh} 的双亲配方`"
                    @click="comboTarget = row.b.id; reverseRequiredParentId = ''"
                  >
                    <PalAvatar :species="row.b" :species-id="row.b.id" :size="28" />
                    <PalElementIcons :elements="row.b.elements" :size="12" :gap="1" :lang="lang" />
                    <span class="wb-inline-pal-name">{{ row.b.nameZh }}</span>
                    <span v-if="row.ownedB > 0" class="wb-owned-dot" :title="`仓库已有 ${row.ownedB} 只`" />
                  </button>
                </div>
              </div>

              <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; padding-top: 6px; border-top: 1px solid rgba(148,179,174,0.1);">
                <div style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap;">
                  <n-tag v-if="row.isUnique" size="tiny" type="warning" :bordered="false">固定配方</n-tag>
                  <n-tag v-if="row.ownedPairScore === 2" size="tiny" type="success" :bordered="false">双亲已有</n-tag>
                  <n-tag v-else-if="row.ownedPairScore === 1" size="tiny" type="info" :bordered="false">已有1亲</n-tag>
                  <span class="wb-muted tabular-nums" style="font-size: 11px;">
                    Rank {{ row.a.combiRank }} / {{ row.b.combiRank }}
                  </span>
                </div>
                <n-button size="tiny" quaternary type="info" @click="loadPairIntoForward(row.a.id, row.b.id)">
                  试配 ↗
                </n-button>
              </div>
            </div>
          </div>

          <div v-if="filteredReverseRecipes.length > REVERSE_PAGE_SIZE" style="display: flex; justify-content: center;">
            <n-pagination
              v-model:page="reversePage"
              :page-size="REVERSE_PAGE_SIZE"
              :item-count="filteredReverseRecipes.length"
              size="small"
            />
          </div>
        </template>

        <!-- ==================== 模式 2：正向试配 + 单亲全推演 ==================== -->
        <template v-else-if="lookupMode === 'forward'">
          <div class="wb-card" style="display: flex; flex-direction: column; gap: 14px;">
            <div class="wb-breeding-eq-grid">
              <!-- 亲代 A 槽位卡 -->
              <button
                type="button"
                class="wb-card-interactive wb-eq-slot"
                @click="lookupPickerField = 'A'"
              >
                <div class="wb-muted" style="font-size: 11px; margin-bottom: 6px; display: flex; justify-content: space-between;">
                  <span>亲代 A（点击更换）</span>
                  <span v-if="comboParentAObj" class="tabular-nums">#{{ comboParentAObj.zukanIndex }}</span>
                </div>
                <div style="display: flex; align-items: center; gap: 10px;">
                  <PalAvatar :species="comboParentAObj" :species-id="comboParentA" :size="46" :show-element="false" />
                  <div style="flex: 1; min-width: 0; text-align: left;">
                    <span class="wb-pal-name-row">
                      <PalElementIcons :elements="comboParentAObj?.elements" :size="14" :lang="lang" />
                      <strong style="font-size: 14.5px; color: #f8fafc; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                        {{ formatSpeciesDisplayName(comboParentA, speciesMap, lang) }}
                      </strong>
                    </span>
                    <div class="wb-muted tabular-nums" style="font-size: 11.5px; margin-top: 2px;">
                      配种值 {{ comboParentAObj?.combiRank ?? '--' }} · 库存 {{ ownedSpeciesCounts[comboParentAObj?.id ?? comboParentA] ?? 0 }} 只
                    </div>
                  </div>
                </div>
              </button>

              <!-- 中间互换操作 -->
              <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;">
                <span style="font-size: 16px; font-weight: 700; color: var(--wb-muted);">×</span>
                <n-button size="tiny" quaternary title="互换亲代 A / B" @click="swapForwardParents">
                  <template #icon><ArrowLeftRight :size="13" /></template>
                  互换
                </n-button>
              </div>

              <!-- 亲代 B 槽位卡 -->
              <button
                type="button"
                class="wb-card-interactive wb-eq-slot"
                @click="lookupPickerField = 'B'"
              >
                <div class="wb-muted" style="font-size: 11px; margin-bottom: 6px; display: flex; justify-content: space-between;">
                  <span>亲代 B（点击更换）</span>
                  <span v-if="comboParentBObj" class="tabular-nums">#{{ comboParentBObj.zukanIndex }}</span>
                </div>
                <div style="display: flex; align-items: center; gap: 10px;">
                  <PalAvatar :species="comboParentBObj" :species-id="comboParentB" :size="46" :show-element="false" />
                  <div style="flex: 1; min-width: 0; text-align: left;">
                    <span class="wb-pal-name-row">
                      <PalElementIcons :elements="comboParentBObj?.elements" :size="14" :lang="lang" />
                      <strong style="font-size: 14.5px; color: #f8fafc; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                        {{ formatSpeciesDisplayName(comboParentB, speciesMap, lang) }}
                      </strong>
                    </span>
                    <div class="wb-muted tabular-nums" style="font-size: 11.5px; margin-top: 2px;">
                      配种值 {{ comboParentBObj?.combiRank ?? '--' }} · 库存 {{ ownedSpeciesCounts[comboParentBObj?.id ?? comboParentB] ?? 0 }} 只
                    </div>
                  </div>
                </div>
              </button>

              <div style="display: flex; align-items: center; justify-content: center;">
                <ArrowRight :size="18" style="color: var(--wb-accent);" />
              </div>

              <!-- 子代结果卡 -->
              <div
                v-if="forwardBreedingResult.child"
                class="wb-eq-result"
              >
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 6px;">
                  <n-tag size="tiny" :bordered="false" :type="forwardBreedingResult.isUnique ? 'warning' : 'success'">
                    {{
                      forwardBreedingResult.isUnique
                        ? '特殊固定配方'
                        : forwardBreedingResult.isSameSpecies
                          ? '同种自交'
                          : `均值 ${forwardBreedingResult.avgRank} → 最近 Rank ${forwardBreedingResult.child.combiRank}`
                    }}
                  </n-tag>
                  <span class="wb-muted tabular-nums" style="font-size: 11px;">#{{ forwardBreedingResult.child.zukanIndex }}</span>
                </div>
                <div style="display: flex; align-items: center; gap: 11px;">
                  <PalAvatar :species="forwardBreedingResult.child" :species-id="forwardBreedingResult.child.id" :size="52" :show-element="false" />
                  <div style="flex: 1; min-width: 0;">
                    <span class="wb-pal-name-row">
                      <PalElementIcons :elements="forwardBreedingResult.child.elements" :size="15" :lang="lang" />
                      <strong style="font-size: 15.5px; color: #f8fafc;">{{ forwardBreedingResult.child.nameZh }}</strong>
                    </span>
                    <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 4px;">
                      <span
                        v-for="wk in topSpeciesWorks(forwardBreedingResult.child)"
                        :key="wk.type"
                        style="display: inline-flex; align-items: center; gap: 2px; font-size: 11px; color: #cbd5e1;"
                      >
                        <img :src="wk.icon" alt="" style="width: 12px; height: 12px;" />{{ wk.level }}
                      </span>
                    </div>
                  </div>
                </div>
                <div style="display: flex; gap: 6px; margin-top: 10px; justify-content: flex-end; flex-wrap: wrap;">
                  <n-button
                    size="tiny"
                    quaternary
                    type="info"
                    @click="comboTarget = forwardBreedingResult.child.id; reverseRequiredParentId = ''; lookupMode = 'reverse';"
                  >
                    反查全部双亲
                  </n-button>
                  <n-button
                    size="tiny"
                    type="primary"
                    secondary
                    @click="targetSpeciesId = forwardBreedingResult.child.id; activeSubTab = 'breeding';"
                  >
                    <template #icon><GitFork :size="12" /></template>
                    算多代词条路线
                  </n-button>
                </div>
              </div>
            </div>
          </div>

          <!-- 单亲全推演：以亲代 A 搭配不同帕鲁可生出的全部子代 -->
          <div class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
            <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <Sparkles :size="15" style="color: var(--wb-gold);" />
                <strong style="font-size: 14px;">
                  单亲全推演：用「{{ formatSpeciesDisplayName(comboParentA, speciesMap, lang) }}」配其他帕鲁能生出什么？
                </strong>
                <span class="wb-muted tabular-nums" style="font-size: 12px;">({{ filteredSingleParentOffspring.length }} 组)</span>
              </div>
              <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px;">
                <n-input
                  v-model:value="singleParentKeyword"
                  size="small"
                  clearable
                  style="width: 180px;"
                  placeholder="搜搭档或子代名称…"
                >
                  <template #prefix><Search :size="13" /></template>
                </n-input>
                <n-select
                  v-model:value="singleParentSortBy"
                  size="small"
                  style="width: 192px;"
                  :options="[
                    { label: '搭档仓库已有优先', value: 'owned' },
                    { label: '子代配种值高阶在前', value: 'rank_asc' },
                    { label: '子代图鉴号升序', value: 'dex_asc' },
                    { label: '固定特殊配方优先', value: 'unique' },
                  ]"
                />
                <label style="display: inline-flex; align-items: center; gap: 5px; cursor: pointer; user-select: none;">
                  <n-switch v-model:value="singleParentOwnedOnly" size="small" />
                  <span class="wb-muted" style="font-size: 12px;">仅已有搭档</span>
                </label>
                <label style="display: inline-flex; align-items: center; gap: 5px; cursor: pointer; user-select: none;">
                  <n-switch v-model:value="singleParentExcludeEndgame" size="small" />
                  <span class="wb-muted" style="font-size: 12px;">排除未持有传说</span>
                </label>
              </div>
            </div>

            <div v-if="filteredSingleParentOffspring.length > SINGLE_PARENT_PAGE_SIZE" style="display: flex; justify-content: flex-end;">
              <n-pagination
                v-model:page="singleParentPage"
                :page-size="SINGLE_PARENT_PAGE_SIZE"
                :item-count="filteredSingleParentOffspring.length"
                size="small"
              />
            </div>

            <div class="wb-card-grid-3">
              <button
                v-for="row in pagedSingleParentOffspring"
                :key="row.partner.id"
                type="button"
                class="wb-card wb-card-interactive"
                :class="{ 'is-highlighted': comboParentB === row.partner.id }"
                style="padding: 9px 11px; text-align: left; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 8px;"
                @click="comboParentB = row.partner.id"
              >
                <div style="display: flex; align-items: center; gap: 6px; min-width: 0;">
                  <span class="wb-muted" style="font-size: 11px;">+</span>
                  <PalAvatar :species="row.partner" :species-id="row.partner.id" :size="26" />
                  <span class="wb-pal-name-row" style="min-width: 0;">
                    <PalElementIcons :elements="row.partner.elements" :size="11" :gap="1" :lang="lang" />
                    <span style="font-size: 12.5px; color: #e2edea; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                      {{ row.partner.nameZh }}
                    </span>
                  </span>
                  <span v-if="row.partnerOwnedCount > 0" class="wb-owned-dot" :title="`仓库已有 ${row.partnerOwnedCount} 只`" />
                </div>
                <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
                  <ArrowRight :size="12" class="wb-muted" />
                  <PalAvatar :species="row.child" :species-id="row.child.id" :size="28" />
                  <div style="text-align: right;">
                    <span class="wb-pal-name-row">
                      <PalElementIcons :elements="row.child.elements" :size="11" :gap="1" :lang="lang" />
                      <span style="font-size: 12.5px; font-weight: 600; color: #f8fafc;">{{ row.child.nameZh }}</span>
                    </span>
                    <div v-if="row.isUnique" style="font-size: 10px; color: var(--wb-gold);">固定配方</div>
                    <div v-else class="wb-muted tabular-nums" style="font-size: 10px;">#{{ row.child.zukanIndex }}</div>
                  </div>
                </div>
              </button>
            </div>

            <div v-if="filteredSingleParentOffspring.length > SINGLE_PARENT_PAGE_SIZE" style="display: flex; justify-content: center;">
              <n-pagination
                v-model:page="singleParentPage"
                :page-size="SINGLE_PARENT_PAGE_SIZE"
                :item-count="filteredSingleParentOffspring.length"
                size="small"
              />
            </div>
          </div>
        </template>

        <!-- ==================== 模式 3：A → B 最短跨代桥接（BFS） ==================== -->
        <template v-else>
          <div class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
            <div class="wb-chain-eq-grid">
              <button
                type="button"
                class="wb-card-interactive wb-eq-slot"
                @click="lookupPickerField = 'CHAIN_SRC'"
              >
                <div class="wb-muted" style="font-size: 11px; margin-bottom: 4px;">起始帕鲁（如携带传说 / 稀有词条的来源）</div>
                <div style="display: flex; align-items: center; gap: 10px;">
                  <PalAvatar :species="chainSourceObj" :species-id="chainSourceId" :size="42" />
                  <div style="text-align: left;">
                    <span class="wb-pal-name-row">
                      <PalElementIcons :elements="chainSourceObj?.elements" :size="14" :lang="lang" />
                      <strong style="font-size: 14.5px; color: #f8fafc;">{{ formatSpeciesDisplayName(chainSourceId, speciesMap, lang) }}</strong>
                    </span>
                    <div class="wb-muted tabular-nums" style="font-size: 11.5px;">
                      配种值 {{ chainSourceObj?.combiRank ?? '--' }} · 库存 {{ ownedSpeciesCounts[chainSourceObj?.id ?? chainSourceId] ?? 0 }} 只
                    </div>
                  </div>
                </div>
              </button>

              <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;">
                <ArrowRight :size="18" style="color: var(--wb-accent);" />
                <n-button size="tiny" quaternary @click="swapChainEndpoints">
                  <template #icon><ArrowLeftRight :size="12" /></template>
                  互换
                </n-button>
              </div>

              <button
                type="button"
                class="wb-card-interactive wb-eq-slot"
                @click="lookupPickerField = 'CHAIN_TGT'"
              >
                <div class="wb-muted" style="font-size: 11px; margin-bottom: 4px;">目标子代帕鲁（想把词条传给谁？）</div>
                <div style="display: flex; align-items: center; gap: 10px;">
                  <PalAvatar :species="chainTargetObj" :species-id="chainTargetId" :size="42" />
                  <div style="text-align: left;">
                    <span class="wb-pal-name-row">
                      <PalElementIcons :elements="chainTargetObj?.elements" :size="14" :lang="lang" />
                      <strong style="font-size: 14.5px; color: #f8fafc;">{{ formatSpeciesDisplayName(chainTargetId, speciesMap, lang) }}</strong>
                    </span>
                    <div class="wb-muted tabular-nums" style="font-size: 11.5px;">
                      配种值 {{ chainTargetObj?.combiRank ?? '--' }} · 库存 {{ ownedSpeciesCounts[chainTargetObj?.id ?? chainTargetId] ?? 0 }} 只
                    </div>
                  </div>
                </div>
              </button>
            </div>

            <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding-top: 10px; border-top: 1px solid var(--wb-border);">
              <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 12px;">
                <div style="display: inline-flex; align-items: center; gap: 6px;">
                  <span class="wb-muted" style="font-size: 12px;">最大步数：</span>
                  <n-radio-group v-model:value="chainMaxDepth" size="small">
                    <n-radio-button :value="2">2 步</n-radio-button>
                    <n-radio-button :value="3">3 步</n-radio-button>
                    <n-radio-button :value="4">4 步</n-radio-button>
                  </n-radio-group>
                </div>
                <label style="display: inline-flex; align-items: center; gap: 5px; cursor: pointer; user-select: none;">
                  <n-switch v-model:value="chainPreferOwned" size="small" />
                  <span class="wb-muted" style="font-size: 12px;">优先选我仓库已有的搭档</span>
                </label>
                <label style="display: inline-flex; align-items: center; gap: 5px; cursor: pointer; user-select: none;">
                  <n-switch v-model:value="chainExcludeEndgame" size="small" />
                  <span class="wb-muted" style="font-size: 12px;">排除未持有传说搭档</span>
                </label>
              </div>
              <n-button
                size="small"
                type="primary"
                secondary
                @click="targetSpeciesId = chainTargetId; activeSubTab = 'breeding';"
              >
                <template #icon><GitFork :size="13" /></template>
                用实档词条精算目标路线
              </n-button>
            </div>
          </div>

          <n-empty
            v-if="shortestChains.length === 0"
            :description="`在 ${chainMaxDepth} 步内无法从「${formatSpeciesDisplayName(chainSourceId, speciesMap, lang)}」配出「${formatSpeciesDisplayName(chainTargetId, speciesMap, lang)}」（目标可能仅限同种自交或特定固定配方）`"
            style="padding: 36px 0;"
          />

          <div v-else style="display: flex; flex-direction: column; gap: 10px;">
            <div v-for="(chain, idx) in shortestChains" :key="chain.id" class="wb-card" style="padding: 13px 15px;">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 10px;">
                <div style="display: flex; align-items: center; gap: 8px;">
                  <n-tag size="small" type="info" :bordered="false">方案 {{ idx + 1 }} · 最短 {{ chain.totalSteps }} 步</n-tag>
                  <n-tag
                    size="small"
                    :type="chain.ownedPartnerSteps === chain.totalSteps ? 'success' : 'default'"
                    :bordered="false"
                  >
                    搭档仓库已有 {{ chain.ownedPartnerSteps }}/{{ chain.totalSteps }} 步
                  </n-tag>
                </div>
              </div>

              <div class="wb-breeding-tree" style="display: flex; align-items: center; gap: 8px; overflow-x: auto; padding-bottom: 2px;">
                <template v-for="(step, sIdx) in chain.steps" :key="`${chain.id}-${sIdx}`">
                  <div
                    class="wb-breeding-tree-col"
                    style="padding: 9px 11px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); display: flex; flex-direction: column; gap: 6px; min-width: 240px;"
                  >
                    <div class="wb-muted" style="font-size: 11px; display: flex; justify-content: space-between;">
                      <span>第 {{ sIdx + 1 }} 步</span>
                      <span v-if="step.isUnique" style="color: var(--wb-gold);">固定配方</span>
                    </div>
                    <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                      <span style="display: inline-flex; align-items: center; gap: 5px;">
                        <PalAvatar :species="step.parentA" :species-id="step.parentA.id" :size="26" />
                        <PalElementIcons :elements="step.parentA.elements" :size="11" :gap="1" :lang="lang" />
                        <strong style="font-size: 12.5px;">{{ step.parentA.nameZh }}</strong>
                      </span>
                      <span class="wb-muted">×</span>
                      <span style="display: inline-flex; align-items: center; gap: 5px;">
                        <PalAvatar :species="step.parentB" :species-id="step.parentB.id" :size="26" />
                        <PalElementIcons :elements="step.parentB.elements" :size="11" :gap="1" :lang="lang" />
                        <strong style="font-size: 12.5px;">{{ step.parentB.nameZh }}</strong>
                        <n-tag v-if="step.partnerOwnedCount > 0" size="tiny" type="success" :bordered="false">
                          有{{ step.partnerOwnedCount }}只
                        </n-tag>
                      </span>
                      <ArrowRight :size="13" style="color: var(--wb-accent);" />
                      <span style="display: inline-flex; align-items: center; gap: 5px;">
                        <PalAvatar :species="step.child" :species-id="step.child.id" :size="28" />
                        <PalElementIcons :elements="step.child.elements" :size="11" :gap="1" :lang="lang" />
                        <strong style="font-size: 13px; color: #5eead4;">{{ step.child.nameZh }}</strong>
                      </span>
                    </div>
                  </div>
                  <ArrowRight
                    v-if="sIdx < chain.steps.length - 1"
                    :size="16"
                    class="wb-breeding-tree-arrow"
                    style="color: var(--wb-accent); flex-shrink: 0;"
                  />
                </template>
              </div>
            </div>
          </div>
        </template>
      </div>

      <PalPickerModal
        :show="lookupPickerField !== null"
        :species-list="gameData.species"
        :owned-counts="ownedSpeciesCounts"
        :lang="lang"
        :title="lookupPickerTitle"
        :allow-clear="lookupPickerField === 'REQ'"
        :default-sort="lookupPickerField === 'REQ' || lookupPickerField === 'A' || lookupPickerField === 'CHAIN_SRC' ? 'owned_desc' : 'dex_asc'"
        :selected-id="lookupPickerSelectedId"
        @update:show="(v) => { if (!v) lookupPickerField = null; }"
        @select="onLookupPickerSelect"
        @clear="onLookupPickerClear"
      />
    </template>

    <template v-else-if="activeSubTab === 'supreme'">
      <div v-if="supremeAudit" style="display: flex; flex-direction: column; gap: 14px;">
        <div class="wb-hero-strip">
          <div style="display: flex; flex-direction: column; gap: 12px; flex: 1; min-width: min(280px, 100%);">
            <div>
              <div class="wb-muted" style="margin-bottom: 8px;">选择挑战目标（对比 Lv.80 / 觉醒 / 突变 / 克制）</div>
              <div style="display: flex; flex-wrap: wrap; gap: 8px;">
                <button
                  v-for="boss in gameData.supremeBosses"
                  :key="boss.id"
                  type="button"
                  class="wb-layer-chip"
                  :class="{ 'is-active': selectedBossId === boss.id }"
                  @click="selectedBossId = boss.id"
                >
                  <span
                    v-if="boss.bossElements.length > 0"
                    style="display: inline-flex; align-items: center; gap: 2px;"
                  >
                    <img
                      v-for="el in boss.bossElements"
                      :key="el"
                      :src="getElementIcon(el)"
                      :title="getElementLabel(el, lang)"
                      alt=""
                      style="width: 14px; height: 14px; object-fit: contain;"
                    />
                  </span>
                  <span>{{ lang === 'zh' ? boss.nameZh : boss.nameEn }}</span>
                </button>
              </div>
            </div>
            <div style="display: flex; flex-direction: column; gap: 6px;">
              <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <span class="wb-muted">Boss 属性：</span>
                <span
                  v-for="el in supremeAudit.boss.bossElements"
                  :key="el"
                  class="wb-pill-stat"
                  style="padding: 2px 8px;"
                >
                  <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
                  {{ getElementLabel(el, lang) }}
                </span>
                <span class="wb-muted" style="margin-left: 6px;">推荐克制输出：</span>
                <span
                  v-for="el in supremeAudit.boss.counterElements"
                  :key="`cnt-${el}`"
                  class="wb-pill-stat"
                  style="padding: 2px 8px; border-color: rgba(52,211,153,0.35); color: #6ee7b7;"
                >
                  <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
                  {{ getElementLabel(el, lang) }}
                </span>
              </div>
              <div class="wb-muted">机制要点：{{ supremeAudit.boss.keyMechanicsTipZh }}</div>
            </div>
          </div>

          <n-tag :type="supremeAudit.overallReady ? 'success' : 'warning'" size="large" :bordered="false">
            <template #icon>
              <component :is="supremeAudit.overallReady ? CheckCircle2 : ShieldAlert" :size="15" />
            </template>
            {{ supremeAudit.overallReady ? `备战就绪（${supremeAudit.readyCount} 只达标主力）` : `尚需打磨（仅 ${supremeAudit.readyCount} 只达标主力）` }}
          </n-tag>
        </div>

        <div class="wb-card-grid-3">
          <div v-for="cand in supremeAudit.candidates" :key="cand.pal.instanceId" class="wb-card wb-card-interactive">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; gap: 10px;">
              <div style="display: flex; align-items: center; gap: 10px;">
                <PalAvatar
                  :species="speciesMap.get(cand.pal.speciesId)"
                  :species-id="cand.pal.speciesId"
                  :size="42"
                />
                <div>
                  <span class="wb-pal-name-row">
                    <PalElementIcons :elements="speciesMap.get(cand.pal.speciesId)?.elements" :size="14" :lang="lang" />
                    <strong style="font-size: 14.5px;">{{ formatSpeciesDisplayName(cand.pal.speciesId, speciesMap, lang) }}</strong>
                  </span>
                  <div class="wb-muted">
                    Lv.{{ cand.pal.level }} · 觉醒 +{{ cand.pal.awakeningTier }} ·
                    <span style="color: var(--wb-gold); letter-spacing: 0.5px;">
                      {{ '★'.repeat(cand.pal.condensationStar) }}{{ '☆'.repeat(4 - cand.pal.condensationStar) }}
                    </span>
                  </div>
                </div>
              </div>
              <n-button size="tiny" secondary type="info" @click="emit('locate-pal', cand.pal)">定位 ↗</n-button>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
              <span class="wb-muted">战备匹配度</span>
              <b class="tabular-nums" :style="{ color: cand.score >= 70 ? 'var(--wb-emerald)' : 'var(--wb-gold)' }">
                {{ cand.score }}%
              </b>
            </div>
            <n-progress
              type="line"
              :percentage="cand.score"
              :show-indicator="false"
              :status="cand.score >= 70 ? 'success' : 'warning'"
              style="margin-bottom: 10px;"
            />

            <n-space size="small" style="margin-bottom: 10px;">
              <n-tag v-for="ok in cand.passedChecks" :key="ok" size="tiny" type="success" :bordered="false">✓ {{ ok }}</n-tag>
              <n-tag v-for="gap in cand.gaps" :key="gap" size="tiny" type="error" :bordered="false">! {{ gap }}</n-tag>
            </n-space>

            <div style="padding-top: 8px; border-top: 1px solid var(--wb-border); display: flex; flex-wrap: wrap; gap: 6px; align-items: center;">
              <span class="wb-muted">配招：</span>
              <n-tag
                v-for="sk in cand.pal.equippedActiveSkills"
                :key="sk"
                size="tiny"
                :bordered="false"
                style="background: rgba(45,212,191,0.12); color: #99f6e4;"
              >
                {{ formatActiveSkillName(sk) }}
              </n-tag>
              <span v-if="cand.pal.equippedActiveSkills.length === 0" class="wb-muted">未读取主动技</span>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- ==================== TAB 4: 毕业配队推荐（1.1 实机核验 5 帕协同阵容） ==================== -->
    <template v-else>
      <div v-if="activeTeamEval" style="display: flex; flex-direction: column; gap: 14px;">
        <!-- 顶部三体系分组切换条（人形帕鲁 / 帕鲁体系 / 功能探图，绝不混搭） -->
        <div class="wb-team-track-row" role="tablist" aria-label="1.1 毕业配队方案">
          <div
            v-for="grp in groupedTeamEvaluations"
            :key="grp.track"
            class="wb-team-track-group"
            :title="grp.meta.desc"
          >
            <span class="wb-team-track-label">{{ grp.meta.label }}</span>
            <button
              v-for="ev in grp.items"
              :key="ev.team.id"
              type="button"
              role="tab"
              class="wb-team-pill"
              :class="{ 'is-active': selectedTeamId === ev.team.id }"
              :aria-selected="selectedTeamId === ev.team.id"
              @click="selectedTeamId = ev.team.id"
            >
              <span>{{ ev.team.shortLabel }}</span>
              <span class="wb-team-pill-count tabular-nums">{{ ev.readySlots }}/{{ ev.totalSlots }}</span>
            </button>
          </div>
        </div>

        <!-- 阵容机制概览卡 + 实档集齐度 -->
        <section class="wb-card wb-team-hero">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap;">
            <div style="flex: 1; min-width: min(280px, 100%);">
              <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <strong style="font-size: 16px; color: #f8fafc;">{{ activeTeamEval.team.title }}</strong>
                <n-tag size="tiny" :bordered="false" style="background: rgba(45, 212, 191, 0.14); color: #5eead4;">
                  {{ activeTeamEval.team.archetypeTag }}
                </n-tag>
                <n-tag
                  size="tiny"
                  :bordered="false"
                  :type="activeTeamEval.team.requireUniqueSpecies ? 'info' : 'warning'"
                >
                  {{ activeTeamEval.team.requireUniqueSpecies ? '5 异种' : '允许同种叠加' }}
                </n-tag>
                <n-tag
                  size="tiny"
                  :bordered="false"
                  style="background: rgba(245, 185, 66, 0.14); color: #fcd34d;"
                >
                  {{ activeTeamEval.team.mathTag }}
                </n-tag>
              </div>
              <p style="margin: 6px 0 0; font-size: 13px; color: var(--wb-text-soft); line-height: 1.55;">
                {{ activeTeamEval.team.summaryZh }}
              </p>
            </div>

            <div style="min-width: 190px; display: flex; flex-direction: column; gap: 5px;">
              <div style="display: flex; justify-content: space-between; align-items: baseline; font-size: 12px;">
                <span class="wb-muted">存档凑齐度</span>
                <b
                  class="tabular-nums"
                  :style="{
                    fontSize: '15px',
                    color: activeTeamEval.readySlots === activeTeamEval.totalSlots ? 'var(--wb-emerald)' : '#f8fafc',
                  }"
                >
                  {{ activeTeamEval.readySlots }} / {{ activeTeamEval.totalSlots }}
                </b>
              </div>
              <n-progress
                type="line"
                :percentage="Math.round((activeTeamEval.readySlots / activeTeamEval.totalSlots) * 100)"
                :show-indicator="false"
                :status="activeTeamEval.readySlots === activeTeamEval.totalSlots ? 'success' : 'info'"
              />
              <span class="wb-muted tabular-nums" style="font-size: 11px;">
                <template v-if="activeTeamEval.coreSlots > 0">
                  核心 {{ activeTeamEval.coreReady }}/{{ activeTeamEval.coreSlots }} · 灵活 {{ activeTeamEval.flexSlotCount }} 槽 · 满 4★ {{ activeTeamEval.fourStarSlots }}/{{ activeTeamEval.totalSlots }}
                </template>
                <template v-else>
                  5 槽全部可按需切换 · 满 4★ {{ activeTeamEval.fourStarSlots }}/{{ activeTeamEval.totalSlots }}
                </template>
              </span>
            </div>
          </div>

          <div class="wb-team-hero-meta">
            <div class="wb-team-meta-box">
              <div class="wb-team-meta-label is-math">强度与乘区测算</div>
              <div>{{ activeTeamEval.team.mathSummaryZh }}</div>
            </div>
            <div class="wb-team-meta-box">
              <div class="wb-team-meta-label">实战循环</div>
              <div>{{ activeTeamEval.team.rotationZh }}</div>
            </div>
            <div class="wb-team-meta-box">
              <div class="wb-team-meta-label is-warn">平替与避坑</div>
              <div>{{ activeTeamEval.team.caveatZh }}</div>
            </div>
          </div>
        </section>

        <!-- 5 帕协同槽位网格（核心位 + 可点选切换的灵活替补位） -->
        <div class="wb-team-grid">
          <article
            v-for="slot in activeTeamEval.slots"
            :key="`${activeTeamEval.team.id}-${slot.index}`"
            class="wb-card wb-team-card"
            :class="{
              'is-owned': Boolean(slot.assignedPal),
              'is-flex': slot.isFlex,
            }"
          >
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
              <span class="wb-muted tabular-nums" style="font-size: 11.5px; font-weight: 600; display: inline-flex; align-items: center; gap: 5px; min-width: 0;">
                <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">{{ slot.index + 1 }} · {{ slot.member.roleLabel }}</span>
              </span>
              <span
                v-if="slot.isFlex"
                class="wb-slot-badge is-flex"
              >
                灵活 {{ slot.flexOptions.length }}选1
              </span>
              <span
                v-else
                style="display: inline-flex; align-items: center; gap: 4px; font-size: 11px; flex-shrink: 0;"
                :style="{ color: slot.assignedPal ? 'var(--wb-emerald)' : 'var(--wb-muted)' }"
              >
                <span class="wb-status-dot" :class="slot.assignedPal ? 'is-ok' : 'is-idle'" />
                {{ slot.assignedPal ? '已拥有' : '待获取' }}
              </span>
            </div>

            <div style="display: flex; align-items: center; gap: 10px;">
              <PalAvatar :species="slot.species" :species-id="slot.activeSpeciesId" :size="44" />
              <div style="flex: 1; min-width: 0;">
                <span class="wb-pal-name-row">
                  <PalElementIcons :elements="slot.species?.elements" :size="14" :lang="lang" />
                  <strong style="font-size: 14px; color: #f8fafc; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                    {{ formatSpeciesDisplayName(slot.activeSpeciesId, speciesMap, lang) }}
                  </strong>
                </span>
                <div class="wb-muted tabular-nums" style="font-size: 11px; margin-top: 2px;">
                  <template v-if="slot.assignedPal">
                    Lv.{{ slot.assignedPal.level }} ·
                    <span style="color: var(--wb-gold);">
                      {{ '★'.repeat(slot.assignedPal.condensationStar) }}{{ '☆'.repeat(4 - slot.assignedPal.condensationStar) }}
                    </span>
                    <template v-if="slot.totalOwnedOfSpecies > 1"> · 库{{ slot.totalOwnedOfSpecies }}</template>
                  </template>
                  <template v-else>
                    建议 {{ slot.mustCondenseStar }}★ · 库{{ slot.totalOwnedOfSpecies }}
                  </template>
                </div>
              </div>
            </div>

            <p style="margin: 0; font-size: 11.5px; color: var(--wb-muted); line-height: 1.5;">
              {{ slot.activeWhyZh }}
            </p>

            <div style="display: flex; flex-direction: column; gap: 5px;">
              <span class="wb-muted" style="font-size: 11px;">推荐词条</span>
              <div style="display: flex; flex-wrap: wrap; gap: 4px;">
                <PassiveBadge
                  v-for="pid in slot.activePassiveIds"
                  :key="pid"
                  :skill-id="pid"
                  :skill-map="passiveMap"
                  :lang="lang"
                />
              </div>
            </div>

            <div style="display: flex; flex-direction: column; gap: 5px;">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                <span class="wb-muted" style="font-size: 11px;">
                  {{ slot.member.isBacklineSlot ? '可选主动技（后台位）' : '推荐主动技' }}
                </span>
                <span class="wb-muted" style="font-size: 10px;">
                  <b style="color: #fcd34d;">专</b>专属 · <b style="color: #34d399;">果</b>果实
                </span>
              </div>
              <div style="display: flex; flex-wrap: wrap; gap: 4px;">
                <n-tooltip v-for="skId in slot.activeSkillIds" :key="skId" trigger="hover" placement="top">
                  <template #trigger>
                    <span class="wb-team-skill-pill is-interactive">
                      <img
                        v-if="activeSkillMap.get(skId)?.element && activeSkillMap.get(skId)?.element !== 'None'"
                        :src="getElementIcon(activeSkillMap.get(skId)!.element as any)"
                        :alt="getElementLabel(activeSkillMap.get(skId)!.element as any, lang)"
                        style="width: 12px; height: 12px; object-fit: contain;"
                      />
                      <span>{{ formatActiveSkillName(skId) }}</span>
                      <span class="wb-sk-src-tag" :class="skillSourceTag(skId).cls">{{ skillSourceTag(skId).code }}</span>
                    </span>
                  </template>
                  <div style="max-width: 240px; font-size: 11.5px; line-height: 1.5;">
                    <div style="font-weight: 600; color: #f8fafc;">
                      {{ formatActiveSkillName(skId) }}
                      <span v-if="activeSkillMap.get(skId)" style="color: #94a3b8; font-weight: 400;">
                        · P{{ activeSkillMap.get(skId)!.power }} / CT {{ activeSkillMap.get(skId)!.cooldown }}s
                      </span>
                    </div>
                    <div style="color: #5eead4; margin-top: 2px;">{{ skillSourceTag(skId).label }}</div>
                    <div v-if="getSkillMetaVerdict(skId)" style="color: #cbd5e1; margin-top: 3px;">
                      {{ getSkillMetaVerdict(skId) }}
                    </div>
                  </div>
                </n-tooltip>
              </div>
            </div>

            <!-- 灵活替补位切换条（点选实时更换物种、技能、库存判定与配种目标） -->
            <div v-if="slot.isFlex" class="wb-flex-box">
              <div class="wb-flex-head">
                <span>{{ slot.member.flexTitle || '可选替补' }}</span>
                <span class="wb-muted">点选切换</span>
              </div>
              <div class="wb-flex-strip">
                <button
                  v-for="opt in slot.flexOptions"
                  :key="opt.speciesId"
                  type="button"
                  class="wb-flex-chip"
                  :class="{ 'is-active': slot.activeSpeciesId === opt.speciesId }"
                  :title="`${formatSpeciesDisplayName(opt.speciesId, speciesMap, lang)}：${opt.whyZh}`"
                  @click="selectFlexOption(slot.flexKey, opt.speciesId)"
                >
                  <PalAvatar :species="opt.species" :species-id="opt.speciesId" :size="18" />
                  <span>{{ opt.tagZh }}</span>
                  <span v-if="opt.ownedCount > 0" class="wb-flex-owned-dot" />
                </button>
              </div>
            </div>

            <div class="wb-team-card-foot">
              <n-button
                v-if="slot.assignedPal"
                size="tiny"
                quaternary
                type="info"
                @click="emit('locate-pal', slot.assignedPal)"
              >
                定位
              </n-button>
              <n-button
                v-else
                size="tiny"
                quaternary
                @click="lookupTeamSpecies(slot.activeSpeciesId)"
              >
                查配方
              </n-button>
              <div style="display: flex; gap: 4px; margin-left: auto;">
                <n-button
                  v-if="slot.assignedPal"
                  size="tiny"
                  quaternary
                  @click="lookupTeamSpecies(slot.activeSpeciesId)"
                >
                  配方
                </n-button>
                <n-button
                  size="tiny"
                  secondary
                  type="primary"
                  @click="breedTeamSlot(slot.activeSpeciesId, slot.activePassiveIds)"
                >
                  按此配种
                </n-button>
              </div>
            </div>
          </article>
        </div>

        <!-- 技能果实速查 & 陷阱技能避坑（跨物种通用，不再盲目照抄原生表） -->
        <section class="wb-card wb-skill-guide-grid">
          <div class="wb-skill-guide-col">
            <div class="wb-skill-guide-head">
              <strong style="color: #34d399;">必刷技能果实（不限原生表 · 脱手/多段/短 CD）</strong>
              <span class="wb-muted" style="font-size: 11px;">帕鲁无需死守原生技能</span>
            </div>
            <div class="wb-skill-guide-list">
              <div
                v-for="meta in RECOMMENDED_FRUIT_LIST.slice(0, 8)"
                :key="meta.id"
                class="wb-skill-guide-row"
              >
                <div style="display: flex; align-items: center; gap: 6px; min-width: 0;">
                  <img
                    v-if="activeSkillMap.get(meta.id)?.element && activeSkillMap.get(meta.id)?.element !== 'None'"
                    :src="getElementIcon(activeSkillMap.get(meta.id)!.element as any)"
                    style="width: 13px; height: 13px; object-fit: contain; flex-shrink: 0;"
                  />
                  <strong style="font-size: 12px; color: #f8fafc; white-space: nowrap;">
                    {{ formatActiveSkillName(meta.id) }}
                  </strong>
                  <span class="wb-sk-tier-pill" :class="meta.tier === 't0_fruit' ? 'is-t0' : 'is-t1'">
                    {{ meta.badgeZh }}
                  </span>
                  <span v-if="activeSkillMap.get(meta.id)" class="wb-muted tabular-nums" style="font-size: 10.5px; margin-left: auto; white-space: nowrap;">
                    P{{ activeSkillMap.get(meta.id)!.power }} · {{ activeSkillMap.get(meta.id)!.cooldown }}s
                  </span>
                </div>
                <div class="wb-muted" style="font-size: 11px; line-height: 1.4;">{{ meta.verdictZh }}</div>
              </div>
            </div>
          </div>

          <div class="wb-skill-guide-col">
            <div class="wb-skill-guide-head">
              <strong style="color: #fca5a5;">常见陷阱技能（面板 DPS 虚高 · 实战慎带）</strong>
              <span class="wb-muted" style="font-size: 11px;">已在所有推荐配队中剔除</span>
            </div>
            <div class="wb-skill-guide-list">
              <div
                v-for="meta in TRAP_SKILL_LIST"
                :key="meta.id"
                class="wb-skill-guide-row is-trap"
              >
                <div style="display: flex; align-items: center; gap: 6px; min-width: 0;">
                  <img
                    v-if="activeSkillMap.get(meta.id)?.element && activeSkillMap.get(meta.id)?.element !== 'None'"
                    :src="getElementIcon(activeSkillMap.get(meta.id)!.element as any)"
                    style="width: 13px; height: 13px; object-fit: contain; flex-shrink: 0;"
                  />
                  <strong style="font-size: 12px; color: #fecaca; white-space: nowrap;">
                    {{ formatActiveSkillName(meta.id) }}
                  </strong>
                  <span class="wb-sk-tier-pill is-trap">{{ meta.badgeZh }}</span>
                  <span v-if="activeSkillMap.get(meta.id)" class="wb-muted tabular-nums" style="font-size: 10.5px; margin-left: auto; white-space: nowrap;">
                    P{{ activeSkillMap.get(meta.id)!.power }} · {{ activeSkillMap.get(meta.id)!.cooldown }}s
                  </span>
                </div>
                <div class="wb-muted" style="font-size: 11px; line-height: 1.4;">{{ meta.verdictZh }}</div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>
