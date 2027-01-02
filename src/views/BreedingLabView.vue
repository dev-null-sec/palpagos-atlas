<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { NAlert, NButton, NEmpty, NInput, NPagination, NRadioButton, NRadioGroup, NSelect, NSwitch, NTag } from 'naive-ui';
import { ArrowLeftRight, ArrowRight, ArrowUpDown, BookmarkPlus, CheckCircle2, ChevronDown, Compass, Filter, GitFork, ListChecks, Plus, Search, SlidersHorizontal, Sparkles, Trash2, X, Zap } from 'lucide-vue-next';
import type { GameDataBundle, PalSpecies, WorkSuitabilityType } from '@/contracts/game-data';
import type { GuildSummary, ParsedPalInstance, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import type { BreedingSolveResult, BreedingStepNode } from '@/contracts/workers';
import { getGlobalStoragePals, getLocalWorldPals } from '@/services/save-scoping';
import { solveBreedingPath } from '@/services/workbench-engine';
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
import { WORK_META } from '@/utils/work-icons';
import {
  BREEDING_PRESET_CATEGORIES,
  BREEDING_PRESETS,
  type BreedingPreset,
  type BreedingPresetCategory,
} from '@/data/breeding-presets';
import { ACTIVE_SKILL_META_MAP } from '@/data/skill-meta';
import { getPassiveAcquisition } from '@/data/acquisition-meta';
import {
  BREEDING_PRESET_CAT_EN,
  BREEDING_PRESET_EN,
  PASSIVE_ACQ_CHANNEL_EN,
} from '@/i18n/data-en';
import { localizeBreedingNoteEn } from '@/i18n/engine-en';
import { buildInventoryCountsMap, getCakeBreakdown } from '@/utils/save-inventory';
import { matchesLocalizedSearch } from '@/utils/search-match';
import { evaluateCatchStatus, evaluateUnlockStatus } from '@/utils/level-progression';
import PassiveBadge from '@/components/PassiveBadge.vue';
import PalAvatar from '@/components/PalAvatar.vue';
import PalElementIcons from '@/components/PalElementIcons.vue';
import PalPickerModal from '@/components/PalPickerModal.vue';
import PassivePickerModal from '@/components/PassivePickerModal.vue';

const props = defineProps<{
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  guild?: GuildSummary;
  serverWide?: boolean;
  gameData: GameDataBundle;
  initialTargetSpeciesId?: string;
  initialPassives?: string[];
  initialSubTab?: 'breeding' | 'lookup';
  initialLookupMode?: 'reverse' | 'forward' | 'chain';
  initialLookupSpeciesId?: string;
  navigationTick?: number;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'locate-pal', pal: ParsedPalInstance): void;
  (e: 'update:sub-tab', tab: 'breeding' | 'lookup'): void;
}>();

const isZh = computed(() => props.lang === 'zh');
const inventoryIndex = computed(() =>
  buildInventoryCountsMap(props.save, props.player, props.guild, { unscoped: Boolean(props.serverWide) })
);
const cakeStock = computed(() => getCakeBreakdown(inventoryIndex.value));
const cakeBreakdownDetail = computed(() => {
  const c = cakeStock.value;
  const parts: string[] = [];
  if (c.regular > 0) parts.push(isZh.value ? `普通 ${c.regular}` : `Regular ${c.regular}`);
  if (c.vegetable > 0) parts.push(isZh.value ? `蔬菜 ${c.vegetable}` : `Veg ${c.vegetable}`);
  if (c.mushroom > 0) parts.push(isZh.value ? `蘑菇 ${c.mushroom}` : `Mushroom ${c.mushroom}`);
  if (c.deluxeVegetable > 0) parts.push(isZh.value ? `豪华蔬菜 ${c.deluxeVegetable}` : `Deluxe ${c.deluxeVegetable}`);
  if (c.special > 0) parts.push(isZh.value ? `特制 ${c.special}` : `Special ${c.special}`);
  return parts.join(' · ');
});

function presetCategoryLabel(cat: { key: BreedingPresetCategory; label: string }): string {
  return isZh.value ? cat.label : (BREEDING_PRESET_CAT_EN[cat.key] ?? cat.label);
}

function presetLabel(p: BreedingPreset): string {
  return isZh.value ? p.label : (BREEDING_PRESET_EN[p.id]?.label ?? p.label);
}

function presetRoleTag(p: BreedingPreset): string {
  return isZh.value ? p.roleTag : (BREEDING_PRESET_EN[p.id]?.roleTag ?? p.roleTag);
}

function presetTip(p: BreedingPreset): string {
  return isZh.value ? p.tip : (BREEDING_PRESET_EN[p.id]?.tip ?? p.tip);
}

const activeSubTab = ref<'breeding' | 'lookup'>(props.initialSubTab || 'breeding');
let syncingSubTabProp = false;

watch(
  () => props.initialSubTab,
  (next) => {
    if (next && next !== activeSubTab.value) {
      syncingSubTabProp = true;
      activeSubTab.value = next;
      syncingSubTabProp = false;
    }
  }
);

watch(
  activeSubTab,
  (next, prev) => {
    if (!syncingSubTabProp && next !== prev) {
      emit('update:sub-tab', next);
    }
  },
  { flush: 'sync' }
);
const targetSpeciesId = ref(props.initialTargetSpeciesId || 'Anubis');
const requiredPassiveIds = ref<string[]>(['CraftSpeed_up2', 'CraftSpeed_up3']);
const requiredActiveSkillId = ref<string | null>(null);
const inventoryOnly = ref(true);
const includeGlobalBox = ref(false);
const excludeExpedition = ref(true);
const prioritizeHighIv = ref(false);
const maxGenerations = ref<2 | 3 | 4>(3);
const showPalPicker = ref(false);
const showPassivePicker = ref(false);
const solving = ref(false);
const result = ref<BreedingSolveResult | null>(null);

// ==================== 多目标在配任务清单（本地持久化，实时联动存档公母缺口与半成品进度） ====================
interface BreedingQueueTask {
  id: string;
  speciesId: string;
  passiveIds: string[];
  activeSkillId?: string;
  createdAt: number;
}

const BREEDING_QUEUE_STORAGE_KEY = 'palpagos_breeding_queue_v1';

function loadBreedingQueue(): BreedingQueueTask[] {
  try {
    const raw = localStorage.getItem(BREEDING_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x.speciesId === 'string' && Array.isArray(x.passiveIds))
      .slice(0, 8);
  } catch {
    return [];
  }
}

const breedingQueue = ref<BreedingQueueTask[]>(loadBreedingQueue());
const showBreedingQueue = ref(true);

function persistBreedingQueue() {
  try {
    localStorage.setItem(BREEDING_QUEUE_STORAGE_KEY, JSON.stringify(breedingQueue.value));
  } catch {
    // ignore quota error
  }
}

function makeQueueSignature(speciesId: string, passiveIds: string[], activeSkillId?: string | null): string {
  return `${speciesId}|${[...passiveIds].sort().join(',')}|${activeSkillId ?? ''}`;
}

const currentGoalInQueue = computed(() => {
  const sig = makeQueueSignature(targetSpeciesId.value, requiredPassiveIds.value, requiredActiveSkillId.value);
  return breedingQueue.value.some((t) => makeQueueSignature(t.speciesId, t.passiveIds, t.activeSkillId) === sig);
});

function addCurrentGoalToQueue() {
  if (currentGoalInQueue.value) return;
  const next: BreedingQueueTask = {
    id: `bq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    speciesId: targetSpeciesId.value,
    passiveIds: [...requiredPassiveIds.value.slice(0, 4)],
    activeSkillId: requiredActiveSkillId.value ?? undefined,
    createdAt: Date.now(),
  };
  breedingQueue.value = [next, ...breedingQueue.value].slice(0, 8);
  showBreedingQueue.value = true;
  persistBreedingQueue();
}

function removeQueueTask(id: string) {
  breedingQueue.value = breedingQueue.value.filter((t) => t.id !== id);
  persistBreedingQueue();
}

function loadQueueTask(task: BreedingQueueTask) {
  targetSpeciesId.value = task.speciesId;
  requiredPassiveIds.value = [...task.passiveIds];
  requiredActiveSkillId.value = task.activeSkillId ?? null;
  activeSubTab.value = 'breeding';
}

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
  () => [props.initialTargetSpeciesId, props.initialPassives, props.initialSubTab, props.initialLookupMode, props.initialLookupSpeciesId, props.navigationTick],
  () => {
    syncingSubTabProp = true;
    try {
      if (props.initialSubTab) {
        activeSubTab.value = props.initialSubTab;
      }
      if (props.initialTargetSpeciesId && (!props.initialSubTab || props.initialSubTab === 'breeding')) {
        targetSpeciesId.value = props.initialTargetSpeciesId;
        if (props.initialPassives && props.initialPassives.length > 0) {
          requiredPassiveIds.value = Array.from(new Set(props.initialPassives)).slice(0, 4);
        }
        if (!props.initialSubTab) activeSubTab.value = 'breeding';
      }
    } finally {
      syncingSubTabProp = false;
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

const activeMatchedPreset = computed<BreedingPreset | null>(
  () => BREEDING_PRESETS.find((p) => isPresetActive(p)) ?? null
);

const hoveredPreset = ref<BreedingPreset | null>(null);
const hoveredPresetPos = ref<{ left: number; top: number } | null>(null);
const dismissedPresetId = ref<string | null>(null);
let presetTooltipTimer: number | null = null;

function clearPresetTooltipTimer() {
  if (presetTooltipTimer !== null) {
    window.clearTimeout(presetTooltipTimer);
    presetTooltipTimer = null;
  }
}

function hidePresetTooltip(dismissId: string | null = null) {
  clearPresetTooltipTimer();
  hoveredPreset.value = null;
  hoveredPresetPos.value = null;
  if (dismissId !== null) {
    dismissedPresetId.value = dismissId;
  }
}

function onPresetMouseEnter(e: MouseEvent, preset: BreedingPreset) {
  clearPresetTooltipTimer();
  if (dismissedPresetId.value === preset.id) return;
  const el = e.currentTarget as HTMLElement | null;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const cardWidth = Math.min(296, window.innerWidth - 24);
  const left = Math.max(12, Math.min(rect.left + rect.width / 2 - cardWidth / 2, window.innerWidth - cardWidth - 12));
  const top = Math.min(rect.bottom + 8, window.innerHeight - 172);
  presetTooltipTimer = window.setTimeout(() => {
    presetTooltipTimer = null;
    if (dismissedPresetId.value !== preset.id) {
      hoveredPreset.value = preset;
      hoveredPresetPos.value = { left, top };
    }
  }, 110);
}

function onPresetMouseLeave(presetId: string) {
  clearPresetTooltipTimer();
  if (dismissedPresetId.value === presetId) {
    dismissedPresetId.value = null;
  }
  if (hoveredPreset.value?.id === presetId) {
    hoveredPreset.value = null;
    hoveredPresetPos.value = null;
  }
}

function applyPreset(preset: BreedingPreset) {
  hidePresetTooltip(preset.id);
  targetSpeciesId.value = preset.speciesId;
  requiredPassiveIds.value = preset.passiveIds.slice(0, 4);
  requiredActiveSkillId.value = null;
}

function onViewportChangeHideTooltip() {
  if (hoveredPreset.value) {
    hidePresetTooltip();
  }
}

onMounted(() => {
  window.addEventListener('scroll', onViewportChangeHideTooltip, true);
  window.addEventListener('resize', onViewportChangeHideTooltip);
});

onBeforeUnmount(() => {
  clearPresetTooltipTimer();
  window.removeEventListener('scroll', onViewportChangeHideTooltip, true);
  window.removeEventListener('resize', onViewportChangeHideTooltip);
});

const targetSpeciesObj = computed(() => speciesMap.value.get(targetSpeciesId.value));

const targetCatchInfo = computed(() =>
  targetSpeciesObj.value ? evaluateCatchStatus(targetSpeciesObj.value, props.player.level) : null
);

const targetSaddleStatus = computed(() =>
  targetSpeciesObj.value?.saddleTechLevel
    ? evaluateUnlockStatus(
        targetSpeciesObj.value.saddleTechLevel,
        props.player.level,
        Boolean(targetSpeciesObj.value.saddleIsAncient)
      )
    : null
);

const filteredSpeciesList = computed(() => props.gameData.species);

const localPals = computed(() => getLocalWorldPals(props.save.pals));
const globalBoxCount = computed(() => getGlobalStoragePals(props.save.pals).length);
const baseBreedingPoolPals = computed(() => (includeGlobalBox.value ? props.save.pals : localPals.value));
const expeditionPalCount = computed(() => baseBreedingPoolPals.value.filter((p) => Boolean(p.isOnExpedition)).length);
const breedingPoolPals = computed(() =>
  excludeExpedition.value
    ? baseBreedingPoolPals.value.filter((p) => !p.isOnExpedition)
    : baseBreedingPoolPals.value
);

const ownedSpeciesCounts = computed(() => {
  const map: Record<string, number> = {};
  for (const pal of breedingPoolPals.value) {
    const key = speciesMap.value.get(pal.speciesId)?.id ?? pal.speciesId;
    map[key] = (map[key] ?? 0) + 1;
  }
  return map;
});

const ownedPassiveCounts = computed(() => {
  const map: Record<string, number> = {};
  for (const pal of breedingPoolPals.value) {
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
const speciesZhToEn = computed(() => {
  const m = new Map<string, string>();
  for (const s of props.gameData.species) {
    if (s.nameZh && s.nameEn) m.set(s.nameZh, s.nameEn);
  }
  return m;
});
const passiveMap = computed(() => new Map(props.gameData.passives.map((p) => [p.id, p])));

const surgeryDirectSelected = computed(() =>
  requiredPassiveIds.value
    .map((pid) => {
      const def = passiveMap.value.get(pid);
      if (!def) return null;
      const acq = getPassiveAcquisition(def);
      if (!acq.surgeryDirect) return null;
      const chEn = PASSIVE_ACQ_CHANNEL_EN[acq.channel];
      return {
        id: pid,
        name: isZh.value ? def.nameZh : def.nameEn,
        note: isZh.value
          ? (acq.implantNoteZh ?? acq.shortTagZh)
          : (chEn?.implantNote ?? chEn?.shortTag ?? acq.shortTagZh),
      };
    })
    .filter((x): x is { id: string; name: string; note: string } => Boolean(x))
);

const nonSurgerySelectedCount = computed(
  () => requiredPassiveIds.value.length - surgeryDirectSelected.value.length
);

function stripSurgeryPassivesForBreeding() {
  const surgeryIds = new Set(surgeryDirectSelected.value.map((x) => x.id));
  requiredPassiveIds.value = requiredPassiveIds.value.filter((id) => !surgeryIds.has(id));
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

const uniqueChildIdSet = computed(
  () => new Set(props.gameData.uniqueCombos.map((u) => u.child.toLowerCase()))
);

function isSpeciesUnbreedable(sp: PalSpecies | undefined): boolean {
  if (!sp) return false;
  return !sp.allowRegularBreeding && !uniqueChildIdSet.value.has(sp.id.toLowerCase());
}

const isTargetUnbreedable = computed(() => isSpeciesUnbreedable(targetSpeciesObj.value));
const isComboTargetUnbreedable = computed(() => isSpeciesUnbreedable(comboTargetObj.value));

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
  const kw = reverseKeyword.value.trim();
  const reqId = reverseRequiredParentId.value;
  const rows = allReverseRecipes.value.filter((row) => {
    if (reqId && row.a.id !== reqId && row.b.id !== reqId) return false;
    if (reverseOwnedFilter.value === 'both' && row.ownedPairScore < 2) return false;
    if (reverseOwnedFilter.value === 'one' && row.ownedPairScore < 1) return false;
    if (reverseOwnedFilter.value === 'unique' && !row.isUnique) return false;
    if (reverseExcludeEndgame.value && row.hasEndgameParent && row.ownedPairScore < 2) return false;
    if (!kw) return true;
    return matchesLocalizedSearch(
      kw,
      {
        zh: [row.a.nameZh, row.b.nameZh],
        en: [row.a.nameEn, row.b.nameEn],
        common: [`#${row.a.zukanIndex}`, row.a.zukanIndex, `#${row.b.zukanIndex}`, row.b.zukanIndex],
      },
      props.lang
    );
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
  const kw = singleParentKeyword.value.trim();
  const rows = allSingleParentOffspring.value.filter((row) => {
    if (singleParentOwnedOnly.value && row.partnerOwnedCount <= 0) return false;
    if (singleParentExcludeEndgame.value && row.hasEndgamePartner && row.partnerOwnedCount <= 0) return false;
    if (!kw) return true;
    return matchesLocalizedSearch(
      kw,
      {
        zh: [row.partner.nameZh, row.child.nameZh],
        en: [row.partner.nameEn, row.child.nameEn],
        common: [`#${row.partner.zukanIndex}`, row.partner.zukanIndex, `#${row.child.zukanIndex}`, row.child.zukanIndex],
      },
      props.lang
    );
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

function allSpeciesWorks(sp?: PalSpecies): Array<{ type: WorkSuitabilityType; level: number; icon: string; label: string }> {
  if (!sp) return [];
  return (Object.entries(sp.workSuitability) as Array<[WorkSuitabilityType, number]>)
    .filter(([, lv]) => lv > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([type, level]) => ({
      type,
      level,
      icon: WORK_META[type].icon,
      label: props.lang === 'zh' ? WORK_META[type].labelZh : WORK_META[type].labelEn,
    }));
}

function topSpeciesWorks(sp?: PalSpecies): Array<{ type: WorkSuitabilityType; level: number; icon: string; label: string }> {
  return allSpeciesWorks(sp).slice(0, 3);
}

function presetHighlightWorkBadge(
  preset: BreedingPreset
): { type: WorkSuitabilityType; level: number; icon: string; label: string } | null {
  if (!preset.highlightWork) return null;
  const sp = speciesMap.value.get(preset.speciesId);
  const lv = sp?.workSuitability?.[preset.highlightWork] ?? 0;
  if (lv <= 0) return null;
  const meta = WORK_META[preset.highlightWork];
  return {
    type: preset.highlightWork,
    level: lv,
    icon: meta.icon,
    label: props.lang === 'zh' ? meta.labelZh : meta.labelEn,
  };
}

const targetSpeciesWorks = computed(() => allSpeciesWorks(targetSpeciesObj.value));

const lookupPickerTitle = computed(() => {
  if (!isZh.value) {
    switch (lookupPickerField.value) {
      case 'A':
        return 'Select Parent A (Base / Source)';
      case 'B':
        return 'Select Parent B (Partner)';
      case 'T':
        return 'Select Target Child Pal';
      case 'REQ':
        return 'Require One Parent Species (Optional)';
      case 'CHAIN_SRC':
        return 'Select Starting Pal (Passive Source)';
      case 'CHAIN_TGT':
        return 'Select Final Target Pal';
      default:
        return 'Select Pal';
    }
  }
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
    out[p.id] = isZh.value ? p.nameZh : p.nameEn;
  }
  return out;
});

const activeSkillById = computed(() => {
  const m = new Map<string, NonNullable<GameDataBundle['activeSkills']>[number]>();
  for (const sk of props.gameData.activeSkills ?? []) {
    m.set(sk.id, sk);
    m.set(sk.id.toLowerCase(), sk);
  }
  return m;
});

const selectedActiveSkillObj = computed(() =>
  requiredActiveSkillId.value ? activeSkillById.value.get(requiredActiveSkillId.value) ?? null : null
);

function normSkill(raw?: string): string {
  return (raw ?? '').replace(/^EPalWazaID::/i, '').trim().toLowerCase();
}

function palCarriesActiveSkill(pal: ParsedPalInstance, skillId: string): boolean {
  const want = normSkill(skillId);
  if (!want) return false;
  if ((pal.equippedActiveSkills ?? []).some((s) => normSkill(s) === want)) return true;
  const sp = speciesMap.value.get(pal.speciesId);
  if (sp?.learnset?.some((ls) => normSkill(ls.skillId) === want && ls.level <= pal.level)) return true;
  return false;
}

const QUICK_INHERIT_SKILL_IDS = ['CommetRain', 'DoubleIcicleThrow', 'Railbolt', 'HolyBlast', 'IceAge'] as const;

const ownedActiveSkillCarrierCounts = computed(() => {
  const counts = new Map<string, number>();
  for (const pal of breedingPoolPals.value) {
    const sp = speciesMap.value.get(pal.speciesId);
    const carried = new Set<string>();
    for (const s of pal.equippedActiveSkills ?? []) {
      const k = normSkill(s);
      if (k) carried.add(k);
    }
    for (const ls of sp?.learnset ?? []) {
      if (ls.level <= pal.level) carried.add(normSkill(ls.skillId));
    }
    for (const k of carried) {
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
  }
  return counts;
});

const inheritableActiveSkillOptions = computed(() => {
  const list = (props.gameData.activeSkills ?? []).filter((sk) => !sk.isUnique);
  const rankSkill = (sk: (typeof list)[number]) => {
    const meta = ACTIVE_SKILL_META_MAP.get(sk.id);
    if (meta?.tier === 'genetic_only' || !sk.hasSkillFruit) return 0;
    if (meta?.tier === 't0_fruit') return 1;
    if (meta?.tier === 't1_fruit') return 2;
    return 3;
  };
  return [...list]
    .sort((a, b) => rankSkill(a) - rankSkill(b) || b.power - a.power)
    .map((sk) => {
      const cnt = ownedActiveSkillCarrierCounts.value.get(normSkill(sk.id)) ?? 0;
      const tag = !sk.hasSkillFruit
        ? (isZh.value ? '无果实·遗传' : 'Breed-only')
        : `P${sk.power}`;
      const ownTxt = cnt > 0 ? (isZh.value ? ` · 库${cnt}` : ` · ${cnt} owned`) : '';
      return {
        label: `${isZh.value ? sk.nameZh : sk.nameEn} (${tag}${ownTxt})`,
        value: sk.id,
      };
    });
});

// 实时计算在配清单里每条线的成品数、半成品数与公母缺口
const evaluatedBreedingQueue = computed(() =>
  breedingQueue.value.map((task) => {
    const sp = speciesMap.value.get(task.speciesId);
    const canonId = sp?.id ?? task.speciesId;
    const allTargetPals = baseBreedingPoolPals.value.filter(
      (p) => (speciesMap.value.get(p.speciesId)?.id ?? p.speciesId) === canonId
    );
    const targetPals = breedingPoolPals.value.filter(
      (p) => (speciesMap.value.get(p.speciesId)?.id ?? p.speciesId) === canonId
    );
    const reqP = task.passiveIds;
    const reqSk = task.activeSkillId;
    let finishedCount = 0;
    let semiMales = 0;
    let semiFemales = 0;
    const semiMinPassives = reqP.length <= 1 ? reqP.length : Math.max(2, reqP.length - 1);

    for (const p of allTargetPals) {
      const hitP = reqP.filter((pid) => p.passiveIds.includes(pid)).length;
      const hitSk = !reqSk || palCarriesActiveSkill(p, reqSk);
      if (hitP === reqP.length && hitSk) {
        finishedCount++;
      }
    }

    for (const p of targetPals) {
      const hitP = reqP.filter((pid) => p.passiveIds.includes(pid)).length;
      const hitSk = !reqSk || palCarriesActiveSkill(p, reqSk);
      if (hitP === reqP.length && hitSk) continue;
      if (hitP >= semiMinPassives || (reqSk && hitSk && hitP >= Math.max(1, semiMinPassives - 1))) {
        if (p.gender === 'Male') semiMales++;
        else if (p.gender === 'Female') semiFemales++;
      }
    }

    const totalMales = targetPals.filter((p) => p.gender === 'Male').length;
    const totalFemales = targetPals.filter((p) => p.gender === 'Female').length;
    const checkM = semiMales > 0 || semiFemales > 0 ? semiMales : totalMales;
    const checkF = semiMales > 0 || semiFemales > 0 ? semiFemales : totalFemales;

    let genderGap: 'done' | 'none' | 'need_male' | 'need_female' | 'paired' = 'none';
    if (finishedCount > 0) genderGap = 'done';
    else if (targetPals.length === 0) genderGap = 'none';
    else if (checkM > 0 && checkF === 0) genderGap = 'need_female';
    else if (checkF > 0 && checkM === 0) genderGap = 'need_male';
    else if (checkM > 0 && checkF > 0) genderGap = 'paired';

    const activeSig = makeQueueSignature(targetSpeciesId.value, requiredPassiveIds.value, requiredActiveSkillId.value);
    const isActive = makeQueueSignature(task.speciesId, task.passiveIds, task.activeSkillId) === activeSig;
    const skillObj = reqSk ? activeSkillById.value.get(reqSk) : undefined;

    return {
      task,
      species: sp,
      skillObj,
      isActive,
      ownedTotal: targetPals.length,
      finishedCount,
      semiMales,
      semiFemales,
      genderGap,
    };
  })
);

let solveSeq = 0;

async function runSolve() {
  const seq = ++solveSeq;
  solving.value = true;
  try {
    const skObj = selectedActiveSkillObj.value;
    const res = await solveBreedingPath(
      {
        targetSpeciesId: targetSpeciesId.value,
        requiredPassiveIds: requiredPassiveIds.value.slice(0, 4),
        requiredActiveSkillId: requiredActiveSkillId.value ?? undefined,
        inventoryOnly: inventoryOnly.value,
        maxGenerations: maxGenerations.value,
        prioritizeHighIv: prioritizeHighIv.value,
        ownedPals: breedingPoolPals.value,
        speciesList: props.gameData.species,
        uniqueCombos: props.gameData.uniqueCombos,
      },
      {
        passiveLabels: passiveLabels.value,
        activeSkillLabel: skObj ? (isZh.value ? skObj.nameZh : skObj.nameEn) : undefined,
      }
    );
    if (seq === solveSeq) {
      result.value = res;
    }
  } catch (err) {
    if (seq === solveSeq) {
      const detail = err instanceof Error ? err.message : String(err);
      result.value = {
        elapsedMs: 0,
        truncatedByBudget: true,
        routes: [],
        note: isZh.value
          ? `配种路线求解中断（${detail}），请稍后重试或减少搜索代数。`
          : `Breeding solver interrupted (${detail}). Retry or lower max generations.`,
      };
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
    requiredActiveSkillId.value ?? '',
    inventoryOnly.value,
    includeGlobalBox.value,
    excludeExpedition.value,
    prioritizeHighIv.value,
    maxGenerations.value,
    props.save.pals,
    props.gameData.species.length,
    props.lang,
  ],
  () => {
    void runSolve();
  },
  { immediate: true }
);

type HatchGenderHint = 'Male' | 'Female' | 'Opposite' | null;

interface BreedingStepSlot {
  node: BreedingStepNode;
  fromStepNum: number | null;
  requiredGender: 'Male' | 'Female' | null;
}

interface BreedingStepRow {
  stepNum: number;
  generation: number;
  isFinal: boolean;
  parentLeft: BreedingStepSlot;
  parentRight: BreedingStepSlot;
  child: BreedingStepNode;
  keepGender: HatchGenderHint;
  feedsStepNum: number | null;
  hasGenderConstraint: boolean;
}

function buildRouteSteps(nodes: BreedingStepNode[]): BreedingStepRow[] {
  const nodeById = new Map(nodes.map((n) => [n.stepId, n]));
  const offspring = nodes
    .filter((n) => n.generation > 0)
    .sort((a, b) => a.generation - b.generation || a.stepId.localeCompare(b.stepId));

  const stepNumById = new Map<string, number>();
  offspring.forEach((n, idx) => stepNumById.set(n.stepId, idx + 1));

  const keepGenderById = new Map<string, HatchGenderHint>();
  const feedsStepById = new Map<string, number>();

  const inferChildGender = (
    childNode: BreedingStepNode,
    mateNode: BreedingStepNode | undefined,
    explicitReq: 'Male' | 'Female' | undefined
  ) => {
    if (explicitReq === 'Male' || explicitReq === 'Female') {
      keepGenderById.set(childNode.stepId, explicitReq);
      return;
    }
    const existing = keepGenderById.get(childNode.stepId);
    if (existing === 'Male' || existing === 'Female') return;
    if (mateNode?.sourcePal?.gender === 'Male') {
      keepGenderById.set(childNode.stepId, 'Female');
    } else if (mateNode?.sourcePal?.gender === 'Female') {
      keepGenderById.set(childNode.stepId, 'Male');
    } else if (mateNode && mateNode.generation > 0) {
      keepGenderById.set(childNode.stepId, 'Opposite');
    }
  };

  for (const step of offspring) {
    const stepNum = stepNumById.get(step.stepId)!;
    const pa = step.parentAStepId ? nodeById.get(step.parentAStepId) : undefined;
    const pb = step.parentBStepId ? nodeById.get(step.parentBStepId) : undefined;
    if (pa && pa.generation > 0) {
      feedsStepById.set(pa.stepId, stepNum);
      inferChildGender(pa, pb, step.requiredParentAGender);
    }
    if (pb && pb.generation > 0) {
      feedsStepById.set(pb.stepId, stepNum);
      inferChildGender(pb, pa, step.requiredParentBGender);
    }
  }

  return offspring.reduce<BreedingStepRow[]>((acc, child, idx) => {
    const pa = child.parentAStepId ? nodeById.get(child.parentAStepId) : undefined;
    const pb = child.parentBStepId ? nodeById.get(child.parentBStepId) : undefined;
    if (!pa || !pb) return acc;

    const slotA: BreedingStepSlot = {
      node: pa,
      fromStepNum: stepNumById.get(pa.stepId) ?? null,
      requiredGender:
        child.requiredParentAGender ??
        (pa.generation > 0 && (keepGenderById.get(pa.stepId) === 'Male' || keepGenderById.get(pa.stepId) === 'Female')
          ? (keepGenderById.get(pa.stepId) as 'Male' | 'Female')
          : null),
    };
    const slotB: BreedingStepSlot = {
      node: pb,
      fromStepNum: stepNumById.get(pb.stepId) ?? null,
      requiredGender:
        child.requiredParentBGender ??
        (pb.generation > 0 && (keepGenderById.get(pb.stepId) === 'Male' || keepGenderById.get(pb.stepId) === 'Female')
          ? (keepGenderById.get(pb.stepId) as 'Male' | 'Female')
          : null),
    };

    // 若其中一位亲代衔接自上一步子代，统一放在左侧，让多代配种流水线顺眼连贯
    const shouldSwap = slotA.fromStepNum === null && slotB.fromStepNum !== null;
    const parentLeft = shouldSwap ? slotB : slotA;
    const parentRight = shouldSwap ? slotA : slotB;
    const stepNum = idx + 1;
    const isFinal = idx === offspring.length - 1;

    acc.push({
      stepNum,
      generation: child.generation,
      isFinal,
      parentLeft,
      parentRight,
      child,
      keepGender: isFinal ? null : (keepGenderById.get(child.stepId) ?? null),
      feedsStepNum: isFinal ? null : (feedsStepById.get(child.stepId) ?? null),
      hasGenderConstraint: Boolean(child.requiredParentAGender || child.requiredParentBGender),
    });
    return acc;
  }, []);
}

function formatLocation(pal: ParsedPalInstance): string {
  if (pal.location.kind === 'palbox') {
    return isZh.value
      ? `帕鲁箱 P${pal.location.boxPage ?? '?'}-${pal.location.boxSlot ?? '?'}`
      : `Palbox P${pal.location.boxPage ?? '?'}-${pal.location.boxSlot ?? '?'}`;
  }
  if (pal.location.kind === 'global_storage') {
    return isZh.value
      ? `全局箱 P${pal.location.boxPage ?? '?'}-${pal.location.boxSlot ?? '?'}`
      : `Global P${pal.location.boxPage ?? '?'}-${pal.location.boxSlot ?? '?'}`;
  }
  if (pal.location.kind === 'base') return isZh.value ? '据点在岗' : 'Base';
  if (pal.location.kind === 'party') return isZh.value ? '随身队伍' : 'Party';
  return isZh.value ? '其他位置' : 'Other';
}

const displayResultNote = computed(() => {
  const raw = result.value?.note ?? '';
  if (!raw) return '';
  const cleaned = raw.replace(/剪枝搜索中/g, '').replace(/，扩展 \d+ 节点/g, '');
  return isZh.value ? cleaned : localizeBreedingNoteEn(cleaned, speciesZhToEn.value);
});

const bestRoutePassiveHits = computed(() => {
  const first = result.value?.routes?.[0];
  if (!first || first.nodes.length === 0) return 0;
  const finalNode = first.nodes.reduce(
    (best, cur) => (cur.generation >= best.generation ? cur : best),
    first.nodes[0]
  );
  return finalNode.expectedPassives.filter((id) => requiredPassiveIds.value.includes(id)).length;
});

const isPartialPassiveResult = computed(() => {
  if (solving.value || !result.value) return false;
  if (result.value.routes.length === 0) {
    return requiredPassiveIds.value.length > 0 || Boolean(requiredActiveSkillId.value);
  }
  if (requiredPassiveIds.value.length > 0 && bestRoutePassiveHits.value < requiredPassiveIds.value.length) {
    return true;
  }
  if (requiredActiveSkillId.value) {
    const first = result.value.routes[0];
    const finalNode = first.nodes.reduce(
      (best, cur) => (cur.generation >= best.generation ? cur : best),
      first.nodes[0]
    );
    if (!finalNode?.inheritsActiveSkill) return true;
  }
  return false;
});
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <h1 class="wb-page-title">{{ isZh ? '配种计算器' : 'Breeding Calculator' }}</h1>
      <div class="wb-inline-metrics">
        <span>
          {{ isZh ? '仓库' : 'Box' }} <b>{{ breedingPoolPals.length }}</b> {{ isZh ? '只可配' : 'Pals' }}
          <span v-if="excludeExpedition && expeditionPalCount > 0" class="wb-muted tabular-nums" style="font-size: 11px;">
            {{ isZh ? `（已排 ${expeditionPalCount} 远征）` : `(${expeditionPalCount} on expedition)` }}
          </span>
        </span>
        <template v-if="inventoryIndex.hasAnyInventory">
          <span class="wb-sep">·</span>
          <span :title="cakeBreakdownDetail || undefined">
            {{ isZh ? '箱内蛋糕' : 'Cakes in Box' }}
            <b class="tabular-nums" :style="{ color: cakeStock.total > 0 ? 'var(--wb-emerald)' : 'var(--wb-gold)' }">{{ cakeStock.total }}</b>
            <span v-if="cakeBreakdownDetail" class="wb-muted" style="font-size: 11px;"> ({{ cakeBreakdownDetail }})</span>
          </span>
        </template>
        <span class="wb-sep">·</span>
        <span class="tabular-nums">
          {{ isZh ? '大蛋耗时 ' : 'Huge Egg ' }}
          <b style="color: var(--wb-accent-soft);">
            {{
              save.worldMeta.palEggDefaultHatchingTimeHours === undefined
                ? (isZh ? '默认 2h' : '2h')
                : save.worldMeta.palEggDefaultHatchingTimeHours === 0
                  ? (isZh ? '秒孵 0h' : 'Instant 0h')
                  : `${save.worldMeta.palEggDefaultHatchingTimeHours}h`
            }}
          </b>
        </span>
        <span class="wb-sep">·</span>
        <span><b>{{ gameData.species.length }}</b> {{ isZh ? '物种配方' : 'Species' }}</span>
        <span class="wb-sep">·</span>
        <span><b>{{ breedingIndex.uniqueCombosResolved.length }}</b> {{ isZh ? '固定组合' : 'Unique Combos' }}</span>
      </div>
    </div>

    <div class="wb-subtabs" role="tablist">
      <button
        type="button"
        role="tab"
        class="wb-subtab"
        :class="{ 'is-active': activeSubTab === 'breeding' }"
        :aria-selected="activeSubTab === 'breeding'"
        @click="activeSubTab = 'breeding'"
      >
        <span>{{ isZh ? '仓库词条路线' : 'Box Passive Routes' }}</span>
      </button>
      <button
        type="button"
        role="tab"
        class="wb-subtab"
        :class="{ 'is-active': activeSubTab === 'lookup' }"
        :aria-selected="activeSubTab === 'lookup'"
        @click="activeSubTab = 'lookup'"
      >
        <span>{{ isZh ? '配种公式正反查' : 'Formula Lookup' }}</span>
      </button>
    </div>

    <template v-if="activeSubTab === 'breeding'">
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <section class="wb-card">
          <!-- 1.1 毕业词条预设库（按用途分类切换，悬停看配招思路与 4 词条明细） -->
          <div style="display: flex; flex-direction: column; gap: 9px; margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px solid var(--wb-border);">
            <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;">
              <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <span class="wb-muted" style="font-size: 12px;">{{ isZh ? '毕业词条预设：' : 'Endgame Presets:' }}</span>
                <div class="wb-preset-cats" role="tablist" :aria-label="isZh ? '毕业预设分类' : 'Preset categories'">
                  <button
                    v-for="cat in BREEDING_PRESET_CATEGORIES"
                    :key="cat.key"
                    type="button"
                    role="tab"
                    class="wb-preset-cat-btn"
                    :class="{ 'is-active': presetCategory === cat.key }"
                    :aria-selected="presetCategory === cat.key"
                    @click="presetCategory = cat.key; hidePresetTooltip(); dismissedPresetId = null"
                  >
                    {{ presetCategoryLabel(cat) }}
                  </button>
                </div>
              </div>
              <span class="wb-muted tabular-nums" style="font-size: 11.5px;">
                {{ isZh ? `${BREEDING_PRESETS.length} 套预设` : `${BREEDING_PRESETS.length} presets` }}
              </span>
            </div>

            <div class="wb-preset-strip">
              <button
                v-for="preset in visiblePresets"
                :key="preset.id"
                type="button"
                class="wb-layer-chip wb-preset-chip"
                :class="{ 'is-active': isPresetActive(preset) }"
                @mouseenter="onPresetMouseEnter($event, preset)"
                @mouseleave="onPresetMouseLeave(preset.id)"
                @click="applyPreset(preset)"
              >
                <PalAvatar
                  :species="speciesMap.get(preset.speciesId)"
                  :species-id="preset.speciesId"
                  :size="20"
                  :show-element="false"
                  :lang="lang"
                />
                <span class="wb-preset-chip-name">{{ presetLabel(preset) }}</span>
                <span
                  v-if="presetHighlightWorkBadge(preset)"
                  class="tabular-nums"
                  :title="`${presetHighlightWorkBadge(preset)!.label} Lv.${presetHighlightWorkBadge(preset)!.level}`"
                  style="display: inline-flex; align-items: center; gap: 2px; font-size: 11px; color: var(--wb-text-soft); padding-left: 2px;"
                >
                  <img :src="presetHighlightWorkBadge(preset)!.icon" alt="" style="width: 13px; height: 13px; object-fit: contain;" />
                  <span>{{ presetHighlightWorkBadge(preset)!.level }}</span>
                </span>
              </button>
            </div>

            <div
              v-if="activeMatchedPreset"
              style="font-size: 11.5px; color: var(--wb-muted); line-height: 1.5;"
            >
              <strong style="color: var(--wb-text-soft); font-weight: 600;">
                {{ presetRoleTag(activeMatchedPreset) }}：
              </strong>
              <span>{{ presetTip(activeMatchedPreset) }}</span>
            </div>

            <Teleport to="body">
              <div
                v-if="hoveredPreset && hoveredPresetPos"
                class="wb-preset-floating-tip"
                role="tooltip"
                :style="{ left: `${hoveredPresetPos.left}px`, top: `${hoveredPresetPos.top}px` }"
              >
                <strong style="color: var(--wb-text-strong);">{{ presetLabel(hoveredPreset) }} ({{ presetRoleTag(hoveredPreset) }})</strong>
                <div
                  v-if="allSpeciesWorks(speciesMap.get(hoveredPreset.speciesId)).length > 0"
                  style="display: flex; align-items: center; flex-wrap: wrap; gap: 7px; margin: 2px 0;"
                >
                  <span
                    v-for="wk in allSpeciesWorks(speciesMap.get(hoveredPreset.speciesId))"
                    :key="wk.type"
                    class="tabular-nums"
                    style="display: inline-flex; align-items: center; gap: 3px; font-size: 11px;"
                    :style="wk.type === hoveredPreset.highlightWork ? 'color: var(--wb-emerald-soft); font-weight: 700;' : 'color: var(--wb-text-soft);'"
                  >
                    <img :src="wk.icon" alt="" style="width: 13px; height: 13px; object-fit: contain;" />
                    <span>{{ wk.label }} {{ wk.level }}</span>
                  </span>
                  <span
                    v-if="speciesMap.get(hoveredPreset.speciesId)?.isNocturnal"
                    style="font-size: 10.5px; color: var(--wb-violet-soft);"
                  >
                    {{ isZh ? '· 天生夜行' : '· Nocturnal' }}
                  </span>
                </div>
                <div style="color: var(--wb-text-soft);">{{ presetTip(hoveredPreset) }}</div>
                <div style="color: var(--wb-accent-soft);">
                  {{ isZh ? '词条：' : 'Passives: ' }}{{ hoveredPreset.passiveIds.map((pid) => (isZh ? passiveMap.get(pid)?.nameZh : passiveMap.get(pid)?.nameEn) ?? pid).join(' · ') }}
                </div>
              </div>
            </Teleport>
          </div>

          <!-- 两列可视化触发器：左侧目标帕鲁弹窗卡 + 右侧 4 词条槽位面板（小屏自动单列） -->
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr)); gap: 14px; align-items: stretch;">
            <!-- 目标帕鲁弹窗按钮 -->
            <div style="display: flex; flex-direction: column; gap: 6px;">
              <div class="wb-muted" style="font-size: 12px;">{{ isZh ? '目标子代帕鲁' : 'Target Child Pal' }}</div>
              <button
                type="button"
                class="wb-picker-trigger"
                @click="showPalPicker = true"
              >
                <div style="display: flex; align-items: center; gap: 11px; min-width: 0;">
                  <PalAvatar :species="targetSpeciesObj" :species-id="targetSpeciesId" :size="44" :lang="lang" />
                  <div style="min-width: 0;">
                    <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                      <span class="wb-pal-name-row">
                        <PalElementIcons :elements="targetSpeciesObj?.elements" :size="14" :lang="lang" />
                        <strong style="font-size: 14.5px; color: var(--wb-text-strong);">
                          {{ formatSpeciesDisplayName(targetSpeciesId, speciesMap, lang) }}
                        </strong>
                      </span>
                      <span v-if="targetSpeciesObj" class="wb-muted tabular-nums" style="font-size: 11.5px;">
                        #{{ targetSpeciesObj.zukanIndex }}
                      </span>
                      <span
                        v-if="targetSpeciesObj?.isNocturnal"
                        style="font-size: 11px; color: var(--wb-violet-soft); font-weight: 600;"
                      >
                        {{ isZh ? '天生夜行' : 'Nocturnal' }}
                      </span>
                      <span
                        v-else-if="targetSpeciesWorks.length > 0"
                        class="wb-muted"
                        style="font-size: 11px;"
                      >
                        {{ isZh ? '昼行(夜班需不眠)' : 'Daytime' }}
                      </span>
                    </div>
                    <div class="wb-muted" style="font-size: 12px; margin-top: 2px;">
                      {{
                        isZh
                          ? `仓库现有 ${ownedSpeciesCounts[targetSpeciesObj?.id ?? targetSpeciesId] ?? 0} 只 · 配种值 ${targetSpeciesObj?.combiRank ?? '?'} · ${isTargetUnbreedable ? '不可配种孵化（仅捕获/兑换）' : targetSpeciesObj?.allowRegularBreeding ? '常规可合成' : '仅限同种/固定配方'}`
                          : `${ownedSpeciesCounts[targetSpeciesObj?.id ?? targetSpeciesId] ?? 0} owned · Rank ${targetSpeciesObj?.combiRank ?? '?'} · ${isTargetUnbreedable ? 'Unbreedable (capture/exchange only)' : targetSpeciesObj?.allowRegularBreeding ? 'Regular breeding' : 'Same/Unique only'}`
                      }}
                    </div>
                    <div
                      v-if="targetSpeciesWorks.length > 0"
                      style="display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 5px;"
                    >
                      <span
                        v-for="wk in targetSpeciesWorks"
                        :key="wk.type"
                        class="tabular-nums"
                        :title="`${wk.label} Lv.${wk.level}`"
                        style="display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px;"
                        :style="wk.type === activeMatchedPreset?.highlightWork ? 'color: var(--wb-emerald-soft); font-weight: 700;' : 'color: var(--wb-text-soft);'"
                      >
                        <img :src="wk.icon" alt="" style="width: 14px; height: 14px; object-fit: contain;" />
                        <span>{{ wk.label }} {{ wk.level }}</span>
                      </span>
                    </div>
                    <div
                      v-else-if="targetSpeciesObj"
                      class="wb-muted tabular-nums"
                      style="font-size: 11.5px; margin-top: 4px;"
                    >
                      {{
                        isZh
                          ? `无工作适性 · 基础三维 HP ${targetSpeciesObj.baseHp} / 攻 ${targetSpeciesObj.baseAttack} / 防 ${targetSpeciesObj.baseDefense}`
                          : `No work skills · Stats HP ${targetSpeciesObj.baseHp} / ATK ${targetSpeciesObj.baseAttack} / DEF ${targetSpeciesObj.baseDefense}`
                      }}
                    </div>
                  </div>
                </div>
                <span style="display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: var(--wb-accent); white-space: nowrap; flex-shrink: 0;">
                  {{ isZh ? '更换' : 'Change' }} <ChevronDown :size="14" />
                </span>
              </button>
            </div>

            <!-- 期望必带词条 4 槽位区 -->
            <div style="display: flex; flex-direction: column; gap: 6px;">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <span class="wb-muted" style="font-size: 12px;">
                  {{ isZh ? '期望必带词条' : 'Desired Passives' }} (<b class="tabular-nums" style="color: var(--wb-text);">{{ requiredPassiveIds.length }}/4</b>)
                </span>
                <n-button v-if="requiredPassiveIds.length >= 4" size="tiny" quaternary type="info" @click="showPassivePicker = true">
                  <template #icon><SlidersHorizontal :size="12" /></template>
                  {{ isZh ? '更换词条' : 'Edit Passives' }}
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
                    :title="isZh ? '移除该词条' : 'Remove passive'"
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
                  <Plus :size="13" /> {{ isZh ? `添加词条（余 ${4 - requiredPassiveIds.length}）` : `Add Passive (${4 - requiredPassiveIds.length} left)` }}
                </button>
                <span v-else class="wb-muted" style="font-size: 11.5px; color: var(--wb-gold);">
                  {{ isZh ? '已满 4/4 个词条上限' : '4/4 passive slots full' }}
                </span>
              </div>
            </div>
          </div>

          <!-- 可选：跨代遗传 1 个主动技能（支持无果实限定技如陨星雨/极寒双星）+ 加入在配任务清单 -->
          <div
            style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--wb-border);"
          >
            <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 7px; flex: 1; min-width: min(280px, 100%);">
              <span class="wb-muted" style="display: inline-flex; align-items: center; gap: 4px; font-size: 12px; white-space: nowrap;">
                <Zap :size="13" style="color: var(--wb-gold-soft);" />
                {{ isZh ? '附带遗传主动技：' : 'Inherit Active Skill:' }}
              </span>
              <n-select
                v-model:value="requiredActiveSkillId"
                size="small"
                filterable
                clearable
                style="width: min(250px, 100%);"
                :options="inheritableActiveSkillOptions"
                :placeholder="isZh ? '可选（如 陨星雨 / 极寒双星）' : 'Optional (e.g. Meteorain / Double Blizzard)'"
              />
              <div style="display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap;">
                <button
                  v-for="skId in QUICK_INHERIT_SKILL_IDS"
                  :key="skId"
                  type="button"
                  class="wb-layer-chip"
                  :class="{ 'is-active': requiredActiveSkillId === skId }"
                  style="padding: 2.5px 7px; font-size: 11px;"
                  @click="requiredActiveSkillId = requiredActiveSkillId === skId ? null : skId"
                >
                  {{ isZh ? (activeSkillById.get(skId)?.nameZh ?? skId) : (activeSkillById.get(skId)?.nameEn ?? skId) }}
                </button>
              </div>
            </div>

            <n-button
              size="small"
              :type="currentGoalInQueue ? 'default' : 'primary'"
              secondary
              :disabled="currentGoalInQueue"
              @click="addCurrentGoalToQueue"
            >
              <template #icon><component :is="currentGoalInQueue ? CheckCircle2 : BookmarkPlus" :size="13" /></template>
              {{ currentGoalInQueue ? (isZh ? '已在配种清单' : 'In Queue') : (isZh ? '收入在配清单' : 'Track in Queue') }}
            </n-button>
          </div>

          <!-- 1.1 实机目标野生等级与鞍具/伙伴装备科技解锁提醒（防止前期提前孵出却骑不了的坐骑） -->
          <div
            v-if="targetSpeciesObj && (targetSaddleStatus || targetCatchInfo)"
            class="wb-level-strip"
            style="margin-top: 10px;"
          >
            <div class="wb-level-strip-item">
              <span
                v-if="targetSaddleStatus"
                class="wb-lv-pill tabular-nums"
                :style="
                  targetSaddleStatus.unlocked
                    ? { color: 'var(--wb-emerald-soft)', background: 'var(--wb-emerald-bg)', borderColor: 'var(--wb-emerald-border)' }
                    : { color: 'var(--wb-gold-soft)', background: 'var(--wb-gold-bg)', borderColor: 'var(--wb-gold-border)' }
                "
              >
                {{
                  targetSaddleStatus.unlocked
                    ? (isZh ? `鞍具/装备 Lv.${targetSaddleStatus.requiredLevel} 已解锁` : `Gear Lv.${targetSaddleStatus.requiredLevel} Unlocked`)
                    : (isZh ? `鞍具需 Lv.${targetSaddleStatus.requiredLevel}（差 ${targetSaddleStatus.diff} 级）` : `Gear Lv.${targetSaddleStatus.requiredLevel} (-${targetSaddleStatus.diff} Lv)`)
                }}
              </span>
              <span v-if="targetSaddleStatus && !targetSaddleStatus.unlocked" style="font-size: 12px; color: var(--wb-gold-soft);">
                {{
                  isZh
                    ? `当前参考等级 Lv.${player.level}，配出「${targetSpeciesObj.nameZh}」后暂无法解锁其骑乘鞍具或伙伴装备。`
                    : `At Lv.${player.level}, ${targetSpeciesObj.nameEn}'s saddle/partner gear is not unlocked yet.`
                }}
              </span>
              <span v-else-if="targetCatchInfo" class="wb-muted tabular-nums" style="font-size: 12px;">
                {{ isZh ? targetCatchInfo.rangeTextZh : targetCatchInfo.rangeTextEn }}
              </span>
            </div>
            <div v-if="targetSaddleStatus && !targetSaddleStatus.unlocked && targetCatchInfo" class="wb-muted tabular-nums" style="font-size: 11.5px;">
              {{ isZh ? targetCatchInfo.compactLvZh : targetCatchInfo.compactLvEn }}
            </div>
          </div>

          <!-- 不可配种物种实机说明（枯星龙 / 奥沧鲸 / 黄金皮皮鸡 / 花朵叶泥泥） -->
          <div
            v-if="isTargetUnbreedable"
            style="padding: 10px 14px; border-radius: var(--wb-r-md); background: var(--wb-gold-bg); border: 1px solid var(--wb-gold-border); font-size: 12.5px; color: var(--wb-gold-soft); line-height: 1.55;"
          >
            {{
              isZh
                ? `实机提示：「${targetSpeciesObj?.nameZh}」无法通过配种牧场孵出（即使两只同种放入也会按配种值落到常规种，如双枯星龙/双奥沧鲸会产出盾甲龙）。请通过捕获或世界树复生兑换获取，并在帕鲁手术台搭配芯片/古代遗物植入体打齐上方推荐词条。`
                : `In-game rule: ${targetSpeciesObj?.nameEn} cannot be hatched via breeding (even same-species pairs fall back to the nearest regular Pal, e.g. two Astralyms/Panthalus hatch Aegidron). Obtain via capture or World Tree rebirth exchange, then apply the recommended passives at the Pal Surgery Table using chips/implants.`
            }}
          </div>

          <!-- 帕鲁手术台省蛋糕智能提示：自动识别可手术台直打词条 -->
          <div v-if="surgeryDirectSelected.length > 0" class="wb-surgery-tip-bar">
            <div style="flex: 1; min-width: min(260px, 100%); font-size: 12px; line-height: 1.55; color: var(--wb-text-soft);">
              <strong style="color: var(--wb-accent-soft);">{{ isZh ? '帕鲁手术台省蛋糕提示：' : 'Surgery Table Cake-Saver Tip:' }}</strong>
              <span v-if="isZh">
                <b
                  v-for="(item, idx) in surgeryDirectSelected"
                  :key="item.id"
                  style="color: var(--wb-text); font-weight: 600;"
                >{{ item.name }}<span v-if="item.note" class="wb-muted" style="font-weight: 400;"> · {{ item.note }}</span>{{ idx < surgeryDirectSelected.length - 1 ? '、' : '' }}</b>
                可在 Lv.38 帕鲁手术台直接植入。
                <template v-if="nonSurgerySelectedCount > 0">
                  配种只需先锁住其余 <b>{{ nonSurgerySelectedCount }}</b> 条词条，成品再上手术台补齐即可大幅省蛋糕。
                </template>
                <template v-else>
                  当前所选词条全部支持手术台直打，配出目标物种后直接上手术台即可。
                </template>
              </span>
              <span v-else>
                <b
                  v-for="(item, idx) in surgeryDirectSelected"
                  :key="item.id"
                  style="color: var(--wb-text); font-weight: 600;"
                >{{ item.name }}<span v-if="item.note" class="wb-muted" style="font-weight: 400;"> · {{ item.note }}</span>{{ idx < surgeryDirectSelected.length - 1 ? ', ' : '' }}</b>
                can be implanted directly at the Lv.38 Surgery Table.
                <template v-if="nonSurgerySelectedCount > 0">
                  Breed only the other <b>{{ nonSurgerySelectedCount }}</b> passive(s) and implant these afterward to save cakes.
                </template>
                <template v-else>
                  All selected passives are Surgery-implantable—just breed the species first.
                </template>
              </span>
            </div>
            <n-button
              size="tiny"
              secondary
              type="primary"
              style="flex-shrink: 0;"
              @click="stripSurgeryPassivesForBreeding"
            >
              {{
                nonSurgerySelectedCount > 0
                  ? (isZh ? `仅配其余 ${nonSurgerySelectedCount} 条（省蛋糕）` : `Breed ${nonSurgerySelectedCount} Only`)
                  : (isZh ? '仅配物种（省蛋糕）' : 'Breed Species Only')
              }}
            </n-button>
          </div>

          <!-- 求解控制条 -->
          <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--wb-border);">
            <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 14px;">
              <div style="display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <span class="wb-muted" style="white-space: nowrap; font-size: 12px;">{{ isZh ? '搜索深度：' : 'Max depth:' }}</span>
                <n-radio-group v-model:value="maxGenerations" size="small">
                  <n-radio-button :value="2">{{ isZh ? '2 代' : '2 gen' }}</n-radio-button>
                  <n-radio-button :value="3">{{ isZh ? '3 代' : '3 gen' }}</n-radio-button>
                  <n-radio-button :value="4">{{ isZh ? '4 代' : '4 gen' }}</n-radio-button>
                </n-radio-group>
              </div>

              <span class="wb-switch-row" @click="inventoryOnly = !inventoryOnly">
                <n-switch :value="inventoryOnly" size="small" @update:value="(v) => (inventoryOnly = v)" @click.stop />
                <span class="wb-muted" style="font-size: 12px;">{{ isZh ? '仅用已有库存' : 'Inventory only' }}</span>
              </span>

              <span v-if="globalBoxCount > 0" class="wb-switch-row" @click="includeGlobalBox = !includeGlobalBox">
                <n-switch :value="includeGlobalBox" size="small" @update:value="(v) => (includeGlobalBox = v)" @click.stop />
                <span class="wb-muted" style="font-size: 12px;">{{ isZh ? `含全局箱 (${globalBoxCount})` : `Include Global (${globalBoxCount})` }}</span>
              </span>

              <span
                class="wb-switch-row"
                :title="isZh ? '排除当前在帕鲁远征站执行任务的帕鲁（游戏内远征期间无法取出配种）' : 'Exclude Pals currently assigned to a Pal Expedition Station (locked in-game until claimed or cancelled)'"
                @click="excludeExpedition = !excludeExpedition"
              >
                <n-switch :value="excludeExpedition" size="small" @update:value="(v) => (excludeExpedition = v)" @click.stop />
                <span class="wb-muted" style="font-size: 12px;">
                  {{
                    expeditionPalCount > 0
                      ? (isZh ? `排除远征 (${expeditionPalCount})` : `Exclude Expedition (${expeditionPalCount})`)
                      : (isZh ? '排除远征' : 'Exclude Expedition')
                  }}
                </span>
              </span>

              <span class="wb-switch-row" @click="prioritizeHighIv = !prioritizeHighIv">
                <n-switch :value="prioritizeHighIv" size="small" @update:value="(v) => (prioritizeHighIv = v)" @click.stop />
                <span class="wb-muted" style="font-size: 12px;">{{ isZh ? '优先高个体值（IV）' : 'Prioritize high IV' }}</span>
              </span>
            </div>

            <span class="wb-muted tabular-nums" style="font-size: 12px;">
              {{
                solving
                  ? (isZh ? '正在计算路线…' : 'Solving routes…')
                  : result
                    ? (isZh ? `已自动计算 · ${result.elapsedMs} ms` : `Solved · ${result.elapsedMs} ms`)
                    : (isZh ? '修改条件后自动计算' : 'Auto-solves on change')
              }}
            </span>
          </div>
        </section>

        <!-- 多目标在配任务清单：同时盯 2~6 条配种线的成品、半成品与公母缺口（自动联动当前存档） -->
        <section v-if="evaluatedBreedingQueue.length > 0" class="wb-card" style="display: flex; flex-direction: column; gap: 10px;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
            <div style="display: flex; align-items: center; gap: 7px;">
              <ListChecks :size="15" style="color: var(--wb-accent-soft);" />
              <strong style="font-size: 13.5px; color: var(--wb-text-strong);">
                {{ isZh ? `在配任务清单 (${evaluatedBreedingQueue.length} 条线)` : `Active Breeding Queue (${evaluatedBreedingQueue.length})` }}
              </strong>
              <span class="wb-muted" style="font-size: 11.5px;">
                {{ isZh ? '实时核对仓库成品与半成品公母缺口，点任意卡片切回求解' : 'Live finished & half-bred gender gap check vs your Palbox' }}
              </span>
            </div>
            <n-button size="tiny" quaternary @click="showBreedingQueue = !showBreedingQueue">
              {{ showBreedingQueue ? (isZh ? '收起' : 'Hide') : (isZh ? '展开' : 'Show') }}
            </n-button>
          </div>

          <div
            v-if="showBreedingQueue"
            style="display: grid; grid-template-columns: repeat(auto-fill, minmax(265px, 1fr)); gap: 8px;"
          >
            <div
              v-for="item in evaluatedBreedingQueue"
              :key="item.task.id"
              role="button"
              tabindex="0"
              class="wb-card-interactive"
              style="padding: 9px 11px; border-radius: 9px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); display: flex; flex-direction: column; gap: 6px;"
              :style="item.isActive ? 'border-color: var(--wb-accent-border); background: var(--wb-accent-bg);' : ''"
              @click="loadQueueTask(item.task)"
              @keydown.enter.prevent="loadQueueTask(item.task)"
            >
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
                <div style="display: flex; align-items: center; gap: 7px; min-width: 0;">
                  <PalAvatar :species="item.species" :species-id="item.task.speciesId" :size="28" :show-element="false" :lang="lang" />
                  <strong style="font-size: 13px; color: var(--wb-text-strong); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                    {{ formatSpeciesDisplayName(item.task.speciesId, speciesMap, lang) }}
                  </strong>
                </div>
                <div style="display: inline-flex; align-items: center; gap: 5px; flex-shrink: 0;">
                  <span
                    class="tabular-nums"
                    style="font-size: 11px; font-weight: 600;"
                    :style="{
                      color:
                        item.genderGap === 'done'
                          ? 'var(--wb-emerald)'
                          : item.genderGap === 'need_male' || item.genderGap === 'need_female'
                            ? 'var(--wb-gold)'
                            : item.genderGap === 'paired'
                              ? 'var(--wb-accent-soft)'
                              : 'var(--wb-muted)',
                    }"
                  >
                    {{
                      item.genderGap === 'done'
                        ? (isZh ? `毕业 ×${item.finishedCount}` : `Done ×${item.finishedCount}`)
                        : item.genderGap === 'need_male'
                          ? (isZh ? '缺 ♂ 公种' : 'Need ♂')
                          : item.genderGap === 'need_female'
                            ? (isZh ? '缺 ♀ 母种' : 'Need ♀')
                            : item.genderGap === 'paired'
                              ? (isZh ? '公母齐备' : '♂+♀ Ready')
                              : (isZh ? '未孵出' : '0 hatched')
                    }}
                  </span>
                  <button
                    type="button"
                    class="wb-icon-close-btn"
                    :title="isZh ? '移出清单' : 'Remove'"
                    @click.stop="removeQueueTask(item.task.id)"
                  >
                    <Trash2 :size="12" />
                  </button>
                </div>
              </div>

              <div class="wb-muted" style="font-size: 11px; display: flex; flex-wrap: wrap; gap: 4px; align-items: center;">
                <span>{{ item.task.passiveIds.map((pid) => passiveLabels[pid] ?? pid).join(' · ') || (isZh ? '仅物种' : 'Species only') }}</span>
                <span v-if="item.skillObj" style="color: var(--wb-gold-soft); font-weight: 600;">
                  · ⚡{{ isZh ? item.skillObj.nameZh : item.skillObj.nameEn }}
                </span>
              </div>

              <div class="wb-muted tabular-nums" style="font-size: 10.5px;">
                {{
                  isZh
                    ? `同种共 ${item.ownedTotal} 只 · 成品 ${item.finishedCount} · 半成品 ♂${item.semiMales} / ♀${item.semiFemales}`
                    : `${item.ownedTotal} total · ${item.finishedCount} done · half-bred ♂${item.semiMales} / ♀${item.semiFemales}`
                }}
              </div>
            </div>
          </div>
        </section>

        <PalPickerModal
          v-model:show="showPalPicker"
          :species-list="filteredSpeciesList"
          :selected-id="targetSpeciesId"
          :owned-counts="ownedSpeciesCounts"
          :title="isZh ? '选择目标子代帕鲁' : 'Select Target Child Pal'"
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
          v-if="displayResultNote && result && (result.routes.length === 0 || result.truncatedByBudget || isPartialPassiveResult)"
          type="warning"
          :bordered="false"
        >
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
            <span>
              {{ displayResultNote }} ({{ result.elapsedMs }} ms{{ result.truncatedByBudget ? (isZh ? ' · 已返回当前最优方案' : ' · best found') : '' }})
            </span>
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <n-button
                v-if="excludeExpedition && expeditionPalCount > 0 && (result.routes.length === 0 || isPartialPassiveResult)"
                size="tiny"
                secondary
                type="info"
                @click="excludeExpedition = false"
              >
                {{ isZh ? `含 ${expeditionPalCount} 只远征帕鲁重试` : `Include ${expeditionPalCount} Expedition Pals` }}
              </n-button>
              <n-button
                v-if="inventoryOnly && (result.routes.length === 0 || isPartialPassiveResult)"
                size="tiny"
                secondary
                type="warning"
                @click="inventoryOnly = false"
              >
                {{ isZh ? '允许野外补抓重试' : 'Allow wild Pals & retry' }}
              </n-button>
            </div>
          </div>
        </n-alert>
        <div
          v-else-if="displayResultNote && result"
          class="wb-muted"
          style="display: flex; align-items: center; gap: 6px; font-size: 12px; padding: 0 2px;"
        >
          <span class="wb-status-dot is-ok" />
          <span>{{ displayResultNote }} ({{ result.elapsedMs }} ms)</span>
        </div>

        <div v-if="result && result.routes.length > 0" style="display: flex; flex-direction: column; gap: 12px;">
          <div v-for="(route, rIdx) in result.routes" :key="route.planId" class="wb-card">
            <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; padding-bottom: 10px; border-bottom: 1px solid var(--wb-border);">
              <strong style="font-size: 13.5px;">{{ isZh ? `方案 ${rIdx + 1}` : `Route ${rIdx + 1}` }}</strong>
              <div class="wb-inline-metrics">
                <span><b>{{ route.totalGenerations }}</b> {{ isZh ? '代' : 'gen' }}</span>
                <span class="wb-sep">·</span>
                <span>{{ isZh ? '预估' : 'Est.' }} <b style="color: var(--wb-gold);">{{ route.estimatedTotalCakes }}</b> {{ isZh ? '蛋糕' : 'cakes' }}</span>
                <template v-if="inventoryIndex.hasAnyInventory">
                  <span class="wb-sep">·</span>
                  <span
                    class="wb-cake-stock-pill tabular-nums"
                    :class="{ 'is-short': cakeStock.total < route.estimatedTotalCakes }"
                    :title="cakeBreakdownDetail || undefined"
                  >
                    {{
                      cakeStock.total >= route.estimatedTotalCakes
                        ? (isZh ? `箱内蛋糕 ${cakeStock.total}（够用）` : `${cakeStock.total} cakes in box (ready)`)
                        : (isZh ? `箱内 ${cakeStock.total}（缺 ${route.estimatedTotalCakes - cakeStock.total}）` : `${cakeStock.total} in box (-${route.estimatedTotalCakes - cakeStock.total})`)
                    }}
                  </span>
                </template>
                <span class="wb-sep">·</span>
                <span>{{ isZh ? '综合评分' : 'Score' }} <b style="color: var(--wb-emerald);">{{ route.overallScore }}</b></span>
                <template v-if="route.missingWildSpeciesIds.length > 0">
                  <span class="wb-sep">·</span>
                  <span style="color: var(--wb-danger);">{{ isZh ? `需野外补抓 ${route.missingWildSpeciesIds.length} 种` : `Catch ${route.missingWildSpeciesIds.length} wild` }}</span>
                </template>
              </div>
            </div>

            <!-- 分步配种牧场流水线（每步一行：亲代 A × 亲代 B → 子代，零留白空洞 + 自动标注中间代需留公母） -->
            <div class="wb-breed-pipeline">
              <div
                v-for="step in buildRouteSteps(route.nodes)"
                :key="step.child.stepId"
                class="wb-breed-step"
                :class="{ 'is-final': step.isFinal }"
              >
                <div class="wb-breed-step-head">
                  <div style="display: flex; align-items: center; gap: 7px; flex-wrap: wrap;">
                    <span class="wb-breed-step-badge tabular-nums" :class="{ 'is-final': step.isFinal }">
                      {{
                        step.isFinal
                          ? (isZh ? `第 ${step.stepNum} 步 · 终代目标` : `Step ${step.stepNum} · Final Target`)
                          : (isZh ? `第 ${step.stepNum} 步 · G${step.generation}` : `Step ${step.stepNum} · G${step.generation}`)
                      }}
                    </span>
                    <span
                      v-if="step.feedsStepNum && step.feedsStepNum !== step.stepNum + 1"
                      class="wb-muted tabular-nums"
                      style="font-size: 11px;"
                    >
                      {{ isZh ? `→ 供第 ${step.feedsStepNum} 步使用` : `→ Feeds Step ${step.feedsStepNum}` }}
                    </span>
                    <span
                      v-if="step.hasGenderConstraint"
                      class="wb-breed-gender-chip is-warn"
                    >
                      {{ isZh ? '性别限定配方' : 'Gender-locked' }}
                    </span>
                  </div>
                  <div class="wb-muted tabular-nums" style="font-size: 11.5px;">
                    {{
                      isZh
                        ? `单步遗传 ~${Math.round(step.child.estimatedStepProbability * 100)}% · 约 ${step.child.estimatedCakes} 蛋糕`
                        : `Step odds ~${Math.round(step.child.estimatedStepProbability * 100)}% · ~${step.child.estimatedCakes} cakes`
                    }}
                  </div>
                </div>

                <div class="wb-breed-step-grid">
                  <!-- 亲代 A / B -->
                  <template v-for="(slot, sIdx) in [step.parentLeft, step.parentRight]" :key="`${step.child.stepId}-p-${sIdx}`">
                    <div
                      class="wb-breed-slot"
                      :class="{
                        'is-chained': slot.fromStepNum !== null,
                        'is-wild': slot.fromStepNum === null && !slot.node.sourcePal,
                      }"
                    >
                      <div class="wb-breed-slot-top">
                        <PalAvatar
                          :species="speciesMap.get(slot.node.speciesId)"
                          :species-id="slot.node.speciesId"
                          :size="34"
                          :show-element="false"
                          :lang="lang"
                        />
                        <div style="flex: 1; min-width: 0;">
                          <div style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap;">
                            <span class="wb-pal-name-row" style="min-width: 0;">
                              <PalElementIcons :elements="speciesMap.get(slot.node.speciesId)?.elements" :size="12" :gap="1" :lang="lang" />
                              <strong style="font-size: 13px; color: var(--wb-text-strong); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                                {{ formatSpeciesDisplayName(slot.node.speciesId, speciesMap, lang) }}
                              </strong>
                            </span>
                            <span v-if="slot.node.sourcePal" class="wb-muted tabular-nums" style="font-size: 11px;">
                              {{ slot.node.sourcePal.gender === 'Male' ? '♂' : slot.node.sourcePal.gender === 'Female' ? '♀' : '' }} Lv.{{ slot.node.sourcePal.level }}
                            </span>
                            <span v-else-if="slot.requiredGender" class="wb-breed-gender-chip" :class="slot.requiredGender === 'Male' ? 'is-male' : 'is-female'">
                              {{ slot.requiredGender === 'Male' ? '♂' : '♀' }}
                            </span>
                          </div>

                          <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-top: 2px;">
                            <span v-if="slot.fromStepNum !== null" class="wb-breed-chain-tag tabular-nums">
                              {{ isZh ? `← 第 ${slot.fromStepNum} 步产出` : `← From Step ${slot.fromStepNum}` }}
                            </span>
                            <span v-else-if="slot.node.sourcePal" style="display: inline-flex; align-items: center; gap: 5px; flex-wrap: wrap;">
                              <span class="wb-muted tabular-nums" style="font-size: 11px;">
                                {{ formatLocation(slot.node.sourcePal) }}
                              </span>
                              <span
                                v-if="slot.node.sourcePal.isOnExpedition"
                                class="wb-pal-expedition-pill"
                                :title="isZh ? '正在帕鲁远征站执行远征，领奖或取消前无法取出配种' : 'Currently on an expedition; claim or cancel before breeding'"
                              >
                                <Compass :size="10" />
                                <span>{{ isZh ? '远征中' : 'Expedition' }}</span>
                              </span>
                            </span>
                            <span v-else class="wb-muted" style="color: var(--wb-gold-soft); font-size: 11px;">
                              {{ isZh ? '野外补抓 · 任意白板' : 'Wild catch · blank' }}
                            </span>

                            <button
                              v-if="slot.node.sourcePal"
                              type="button"
                              class="wb-breed-locate-btn"
                              @click="emit('locate-pal', slot.node.sourcePal)"
                            >
                              {{ isZh ? '定位' : 'Locate' }}
                            </button>
                          </div>
                        </div>
                      </div>

                      <div v-if="slot.node.expectedPassives.length > 0 || (slot.node.inheritsActiveSkill && selectedActiveSkillObj)" class="wb-breed-slot-tags">
                        <PassiveBadge
                          v-for="pid in slot.node.expectedPassives"
                          :key="pid"
                          :skill-id="pid"
                          :skill-map="passiveMap"
                          :lang="lang"
                        />
                        <span
                          v-if="slot.node.inheritsActiveSkill && selectedActiveSkillObj"
                          class="wb-breed-skill-chip"
                        >
                          <Zap :size="10" />
                          <span>{{ isZh ? selectedActiveSkillObj.nameZh : selectedActiveSkillObj.nameEn }}</span>
                        </span>
                      </div>
                    </div>

                    <div v-if="sIdx === 0" class="wb-breed-op" aria-hidden="true">×</div>
                  </template>

                  <div class="wb-breed-op is-arrow" aria-hidden="true">
                    <ArrowRight :size="15" />
                  </div>

                  <!-- 本步产出子代 -->
                  <div class="wb-breed-slot is-child" :class="{ 'is-final': step.isFinal }">
                    <div class="wb-breed-slot-top">
                      <PalAvatar
                        :species="speciesMap.get(step.child.speciesId)"
                        :species-id="step.child.speciesId"
                        :size="36"
                        :show-element="false"
                        :lang="lang"
                      />
                      <div style="flex: 1; min-width: 0;">
                        <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap;">
                          <span class="wb-pal-name-row" style="min-width: 0;">
                            <PalElementIcons :elements="speciesMap.get(step.child.speciesId)?.elements" :size="12" :gap="1" :lang="lang" />
                            <strong style="font-size: 13.5px; color: var(--wb-text-strong); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                              {{ formatSpeciesDisplayName(step.child.speciesId, speciesMap, lang) }}
                            </strong>
                          </span>

                          <span v-if="step.isFinal" class="wb-breed-gender-chip is-goal">
                            {{ isZh ? '目标成品' : 'Target' }}
                          </span>
                          <span
                            v-else-if="step.keepGender === 'Male'"
                            class="wb-breed-gender-chip is-male"
                            :title="isZh ? '下一步需与仓库雌性配对，本步请保留雄性子代' : 'Next step pairs with a Female—keep a Male hatchling'"
                          >
                            {{ isZh ? '留 ♂ 雄性' : 'Keep ♂' }}
                          </span>
                          <span
                            v-else-if="step.keepGender === 'Female'"
                            class="wb-breed-gender-chip is-female"
                            :title="isZh ? '下一步需与仓库雄性配对，本步请保留雌性子代' : 'Next step pairs with a Male—keep a Female hatchling'"
                          >
                            {{ isZh ? '留 ♀ 雌性' : 'Keep ♀' }}
                          </span>
                          <span
                            v-else-if="step.keepGender === 'Opposite'"
                            class="wb-breed-gender-chip is-pair"
                            :title="isZh ? '与另一支线子代配对，一公一母互补即可' : 'Pairs with the other branch—keep one ♂ and one ♀'"
                          >
                            {{ isZh ? '♂/♀ 互补' : '♂/♀ Pair' }}
                          </span>
                        </div>

                        <div v-if="step.child.expectedPassives.length === 0 && !(step.child.inheritsActiveSkill && selectedActiveSkillObj)" class="wb-muted" style="font-size: 11px; margin-top: 2px;">
                          {{ isZh ? '物种桥接子代（无必带词条约束）' : 'Species bridge (any passives)' }}
                        </div>
                      </div>
                    </div>

                    <div v-if="step.child.expectedPassives.length > 0 || (step.child.inheritsActiveSkill && selectedActiveSkillObj)" class="wb-breed-slot-tags">
                      <PassiveBadge
                        v-for="pid in step.child.expectedPassives"
                        :key="pid"
                        :skill-id="pid"
                        :skill-map="passiveMap"
                        :lang="lang"
                      />
                      <span
                        v-if="step.child.inheritsActiveSkill && selectedActiveSkillObj"
                        class="wb-breed-skill-chip"
                      >
                        <Zap :size="10" />
                        <span>{{ isZh ? `遗传：${selectedActiveSkillObj.nameZh}` : `Inherit: ${selectedActiveSkillObj.nameEn}` }}</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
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
          <div class="wb-mode-switcher" role="tablist" :aria-label="isZh ? '配种计算模式' : 'Breeding lookup modes'">
            <button
              type="button"
              role="tab"
              class="wb-mode-btn"
              :class="{ 'is-active': lookupMode === 'reverse' }"
              :aria-selected="lookupMode === 'reverse'"
              @click="lookupMode = 'reverse'"
            >
              {{ isZh ? '反向查双亲' : 'Reverse Parents' }}
            </button>
            <button
              type="button"
              role="tab"
              class="wb-mode-btn"
              :class="{ 'is-active': lookupMode === 'forward' }"
              :aria-selected="lookupMode === 'forward'"
              @click="lookupMode = 'forward'"
            >
              {{ isZh ? '正向试配与推演' : 'Forward Calculator' }}
            </button>
            <button
              type="button"
              role="tab"
              class="wb-mode-btn"
              :class="{ 'is-active': lookupMode === 'chain' }"
              :aria-selected="lookupMode === 'chain'"
              @click="lookupMode = 'chain'"
            >
              {{ isZh ? 'A → B 跨代传词条' : 'A → B Chain Path' }}
            </button>
          </div>
          <span class="wb-muted" style="font-size: 12px;">
            {{ isZh ? '实时对照当前仓库库存' : 'Synced with your Palbox inventory' }}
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
                <PalAvatar :species="comboTargetObj" :species-id="comboTarget" :size="50" :show-element="false" :lang="lang" />
                <div style="flex: 1; min-width: 0;">
                  <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                    <span class="wb-pal-name-row">
                      <PalElementIcons :elements="comboTargetObj?.elements" :size="15" :lang="lang" />
                      <strong style="font-size: 15.5px; color: var(--wb-text-strong);">
                        {{ formatSpeciesDisplayName(comboTarget, speciesMap, lang) }}
                      </strong>
                    </span>
                    <span v-if="comboTargetObj" class="wb-muted tabular-nums" style="font-size: 12px;">#{{ comboTargetObj.zukanIndex }}</span>
                  </div>
                  <div class="wb-muted" style="font-size: 12px; margin-top: 3px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                    <span>{{ isZh ? '配种值' : 'Rank' }} <b class="tabular-nums">{{ comboTargetObj?.combiRank ?? '--' }}</b></span>
                    <span>{{ isComboTargetUnbreedable ? (isZh ? '不可配种孵化' : 'Unbreedable') : comboTargetObj?.allowRegularBreeding ? (isZh ? '常规可合成' : 'Regular breeding') : (isZh ? '仅限固定/同种' : 'Fixed / Same only') }}</span>
                    <span
                      v-for="wk in topSpeciesWorks(comboTargetObj)"
                      :key="wk.type"
                      style="display: inline-flex; align-items: center; gap: 2px; color: var(--wb-text-soft);"
                    >
                      <img :src="wk.icon" alt="" style="width: 12px; height: 12px;" />{{ wk.level }}
                    </span>
                  </div>
                </div>
                <span style="display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: var(--wb-accent); white-space: nowrap; flex-shrink: 0;">
                  {{ isZh ? '更换目标' : 'Change' }} <ChevronDown :size="14" />
                </span>
              </button>

              <!-- 目标统计与一键直达词条路线 -->
              <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px;">
                <span class="wb-pill-stat">{{ isZh ? '全量可行双亲' : 'Total pairs' }} <b class="tabular-nums">{{ allReverseRecipes.length }}</b>{{ isZh ? ' 组' : '' }}</span>
                <span class="wb-pill-stat" style="border-color: var(--wb-emerald-border); color: var(--wb-emerald-soft);">
                  {{ isZh ? '双亲仓库都有' : 'Both owned' }} <b class="tabular-nums">{{ reverseOwnedBothCount }}</b>{{ isZh ? ' 组' : '' }}
                </span>
                <n-button
                  size="small"
                  type="info"
                  secondary
                  @click="targetSpeciesId = comboTarget; activeSubTab = 'breeding';"
                >
                  <template #icon><GitFork :size="13" /></template>
                  {{ isZh ? '用实档词条算多代路线' : 'Plan Multi-Gen Passives' }}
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
                <PalAvatar v-else :species="reverseRequiredParentObj" :species-id="reverseRequiredParentObj.id" :size="18" :show-element="false" :lang="lang" />
                <span>
                  {{
                    reverseRequiredParentObj
                      ? (isZh ? `必含亲代：${reverseRequiredParentObj.nameZh}` : `Must include: ${reverseRequiredParentObj.nameEn}`)
                      : (isZh ? '限定必含某只亲代（可选）' : 'Require parent (optional)')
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
                :placeholder="isZh ? '搜亲代名称 / 编号…' : 'Search parent / #…'"
              >
                <template #prefix><Search :size="13" /></template>
              </n-input>

              <n-radio-group v-model:value="reverseOwnedFilter" size="small">
                <n-radio-button value="all">{{ isZh ? '全部' : 'All' }}</n-radio-button>
                <n-radio-button value="both">{{ isZh ? '双亲都有' : 'Both Owned' }}</n-radio-button>
                <n-radio-button value="one">{{ isZh ? '已有≥1亲' : '≥1 Owned' }}</n-radio-button>
                <n-radio-button value="unique">{{ isZh ? '仅固定' : 'Unique' }}</n-radio-button>
              </n-radio-group>

              <div style="display: inline-flex; align-items: center; gap: 5px;">
                <ArrowUpDown :size="13" style="color: var(--wb-muted);" />
                <n-select
                  v-model:value="reverseSortBy"
                  size="small"
                  style="width: 168px;"
                  :options="isZh ? [
                    { label: '按仓库最省事排序', value: 'owned' },
                    { label: '按亲代易获取排序', value: 'rarity' },
                    { label: '按固定配方优先', value: 'unique' },
                    { label: '按配种值升序', value: 'rank_asc' },
                  ] : [
                    { label: 'Easiest (Box Owned)', value: 'owned' },
                    { label: 'Lowest Rarity', value: 'rarity' },
                    { label: 'Unique Combos First', value: 'unique' },
                    { label: 'Avg Rank Asc', value: 'rank_asc' },
                  ]"
                />
              </div>

              <span class="wb-switch-row" style="gap: 5px;" @click="reverseExcludeEndgame = !reverseExcludeEndgame">
                <n-switch :value="reverseExcludeEndgame" size="small" @update:value="(v) => (reverseExcludeEndgame = v)" @click.stop />
                <span class="wb-muted" style="font-size: 12px;">{{ isZh ? '排除未持有传说/终局' : 'Hide unowned legends' }}</span>
              </span>
            </div>
          </div>

          <!-- 顶部计数与分页 -->
          <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
            <span class="wb-muted" style="font-size: 12px;">
              <template v-if="isZh">匹配 <b class="tabular-nums" style="color: var(--wb-text);">{{ filteredReverseRecipes.length }}</b> 组双亲</template>
              <template v-else><b class="tabular-nums" style="color: var(--wb-text);">{{ filteredReverseRecipes.length }}</b> pair(s) matched</template>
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
            :description="isZh ? '当前筛选条件下暂无可用双亲组合，可放宽库存筛选或清除「必含亲代」限制' : 'No matching pairs. Relax inventory filters or clear the required parent.'"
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
                    :title="isZh ? `查看 ${row.a.nameZh} 的双亲配方` : `View parents for ${row.a.nameEn}`"
                    @click="comboTarget = row.a.id; reverseRequiredParentId = ''"
                  >
                    <PalAvatar :species="row.a" :species-id="row.a.id" :size="28" :lang="lang" />
                    <PalElementIcons :elements="row.a.elements" :size="12" :gap="1" :lang="lang" />
                    <span class="wb-inline-pal-name">
                      {{ row.parentAGender === 'Male' ? '♂ ' : row.parentAGender === 'Female' ? '♀ ' : '' }}{{ isZh ? row.a.nameZh : row.a.nameEn }}
                    </span>
                    <span v-if="row.ownedA > 0" class="wb-owned-dot" :title="isZh ? `仓库已有 ${row.ownedA} 只` : `${row.ownedA} owned`" />
                  </button>
                  <span class="wb-muted" style="flex-shrink: 0;">×</span>
                  <button
                    type="button"
                    class="wb-inline-pal-btn"
                    :title="isZh ? `查看 ${row.b.nameZh} 的双亲配方` : `View parents for ${row.b.nameEn}`"
                    @click="comboTarget = row.b.id; reverseRequiredParentId = ''"
                  >
                    <PalAvatar :species="row.b" :species-id="row.b.id" :size="28" :lang="lang" />
                    <PalElementIcons :elements="row.b.elements" :size="12" :gap="1" :lang="lang" />
                    <span class="wb-inline-pal-name">
                      {{ row.parentBGender === 'Male' ? '♂ ' : row.parentBGender === 'Female' ? '♀ ' : '' }}{{ isZh ? row.b.nameZh : row.b.nameEn }}
                    </span>
                    <span v-if="row.ownedB > 0" class="wb-owned-dot" :title="isZh ? `仓库已有 ${row.ownedB} 只` : `${row.ownedB} owned`" />
                  </button>
                </div>
              </div>

              <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; padding-top: 6px; border-top: 1px solid rgba(148,179,174,0.1);">
                <div style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap;">
                  <n-tag v-if="row.isUnique" size="tiny" type="warning" :bordered="false">{{ isZh ? '固定配方' : 'Unique' }}</n-tag>
                  <n-tag v-if="row.ownedPairScore === 2" size="tiny" type="success" :bordered="false">{{ isZh ? '双亲已有' : 'Both Owned' }}</n-tag>
                  <n-tag v-else-if="row.ownedPairScore === 1" size="tiny" type="info" :bordered="false">{{ isZh ? '已有1亲' : '1 Owned' }}</n-tag>
                  <span class="wb-muted tabular-nums" style="font-size: 11px;">
                    {{ isZh ? '配种值' : 'Rank' }} {{ row.a.combiRank }} / {{ row.b.combiRank }}
                  </span>
                </div>
                <n-button size="tiny" quaternary type="info" @click="loadPairIntoForward(row.a.id, row.b.id)">
                  {{ isZh ? '试配' : 'Try Pair' }}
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
                  <span>{{ isZh ? '亲代 A（点击更换）' : 'Parent A (Click to change)' }}</span>
                  <span v-if="comboParentAObj" class="tabular-nums">#{{ comboParentAObj.zukanIndex }}</span>
                </div>
                <div style="display: flex; align-items: center; gap: 10px;">
                  <PalAvatar :species="comboParentAObj" :species-id="comboParentA" :size="46" :show-element="false" :lang="lang" />
                  <div style="flex: 1; min-width: 0; text-align: left;">
                    <span class="wb-pal-name-row">
                      <PalElementIcons :elements="comboParentAObj?.elements" :size="14" :lang="lang" />
                      <strong style="font-size: 14.5px; color: var(--wb-text-strong); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                        {{ formatSpeciesDisplayName(comboParentA, speciesMap, lang) }}
                      </strong>
                    </span>
                    <div class="wb-muted tabular-nums" style="font-size: 11.5px; margin-top: 2px;">
                      {{ isZh ? `配种值 ${comboParentAObj?.combiRank ?? '--'} · 库存 ${ownedSpeciesCounts[comboParentAObj?.id ?? comboParentA] ?? 0} 只` : `Rank ${comboParentAObj?.combiRank ?? '--'} · ${ownedSpeciesCounts[comboParentAObj?.id ?? comboParentA] ?? 0} owned` }}
                    </div>
                  </div>
                </div>
              </button>

              <!-- 中间互换操作 -->
              <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;">
                <span style="font-size: 16px; font-weight: 700; color: var(--wb-muted);">×</span>
                <n-button size="tiny" quaternary :title="isZh ? '互换亲代 A / B' : 'Swap Parent A / B'" @click="swapForwardParents">
                  <template #icon><ArrowLeftRight :size="13" /></template>
                  {{ isZh ? '互换' : 'Swap' }}
                </n-button>
              </div>

              <!-- 亲代 B 槽位卡 -->
              <button
                type="button"
                class="wb-card-interactive wb-eq-slot"
                @click="lookupPickerField = 'B'"
              >
                <div class="wb-muted" style="font-size: 11px; margin-bottom: 6px; display: flex; justify-content: space-between;">
                  <span>{{ isZh ? '亲代 B（点击更换）' : 'Parent B (Click to change)' }}</span>
                  <span v-if="comboParentBObj" class="tabular-nums">#{{ comboParentBObj.zukanIndex }}</span>
                </div>
                <div style="display: flex; align-items: center; gap: 10px;">
                  <PalAvatar :species="comboParentBObj" :species-id="comboParentB" :size="46" :show-element="false" :lang="lang" />
                  <div style="flex: 1; min-width: 0; text-align: left;">
                    <span class="wb-pal-name-row">
                      <PalElementIcons :elements="comboParentBObj?.elements" :size="14" :lang="lang" />
                      <strong style="font-size: 14.5px; color: var(--wb-text-strong); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                        {{ formatSpeciesDisplayName(comboParentB, speciesMap, lang) }}
                      </strong>
                    </span>
                    <div class="wb-muted tabular-nums" style="font-size: 11.5px; margin-top: 2px;">
                      {{ isZh ? `配种值 ${comboParentBObj?.combiRank ?? '--'} · 库存 ${ownedSpeciesCounts[comboParentBObj?.id ?? comboParentB] ?? 0} 只` : `Rank ${comboParentBObj?.combiRank ?? '--'} · ${ownedSpeciesCounts[comboParentBObj?.id ?? comboParentB] ?? 0} owned` }}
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
                        ? (isZh ? '特殊固定配方' : 'Unique Combo')
                        : forwardBreedingResult.isSameSpecies
                          ? (isZh ? '同种自交' : 'Same Species')
                          : (isZh ? `均值 ${forwardBreedingResult.avgRank} → 最近配种值 ${forwardBreedingResult.child.combiRank}` : `Avg ${forwardBreedingResult.avgRank} → Rank ${forwardBreedingResult.child.combiRank}`)
                    }}
                  </n-tag>
                  <span class="wb-muted tabular-nums" style="font-size: 11px;">#{{ forwardBreedingResult.child.zukanIndex }}</span>
                </div>
                <div style="display: flex; align-items: center; gap: 11px;">
                  <PalAvatar :species="forwardBreedingResult.child" :species-id="forwardBreedingResult.child.id" :size="52" :show-element="false" :lang="lang" />
                  <div style="flex: 1; min-width: 0;">
                    <span class="wb-pal-name-row">
                      <PalElementIcons :elements="forwardBreedingResult.child.elements" :size="15" :lang="lang" />
                      <strong style="font-size: 15.5px; color: var(--wb-text-strong);">{{ isZh ? forwardBreedingResult.child.nameZh : forwardBreedingResult.child.nameEn }}</strong>
                    </span>
                    <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 4px;">
                      <span
                        v-for="wk in topSpeciesWorks(forwardBreedingResult.child)"
                        :key="wk.type"
                        style="display: inline-flex; align-items: center; gap: 2px; font-size: 11px; color: var(--wb-text-soft);"
                      >
                        <img :src="wk.icon" alt="" style="width: 12px; height: 12px;" />{{ wk.level }}
                      </span>
                    </div>
                  </div>
                </div>
                <div
                  v-if="forwardBreedingResult.genderSpecificOutcomes?.length"
                  style="margin-top: 8px; padding: 6px 8px; border-radius: var(--wb-r-sm); background: var(--wb-gold-bg); border: 1px solid var(--wb-gold-border); font-size: 11.5px; color: var(--wb-gold-soft); line-height: 1.5;"
                >
                  <div style="font-weight: 600; margin-bottom: 2px;">
                    {{ isZh ? '性别限定双分支配方：' : 'Gender-specific outcomes:' }}
                  </div>
                  <div v-for="go in forwardBreedingResult.genderSpecificOutcomes" :key="go.child.id">
                    {{ go.parentAGender === 'Male' ? '♂' : '♀' }} {{ formatSpeciesDisplayName(comboParentA, speciesMap, lang) }} ×
                    {{ go.parentBGender === 'Male' ? '♂' : '♀' }} {{ formatSpeciesDisplayName(comboParentB, speciesMap, lang) }} →
                    <b>{{ isZh ? go.child.nameZh : go.child.nameEn }}</b>
                  </div>
                </div>
                <div style="display: flex; gap: 6px; margin-top: 10px; justify-content: flex-end; flex-wrap: wrap;">
                  <n-button
                    size="tiny"
                    quaternary
                    type="info"
                    @click="comboTarget = forwardBreedingResult.child.id; reverseRequiredParentId = ''; lookupMode = 'reverse';"
                  >
                    {{ isZh ? '反查全部双亲' : 'Find All Parents' }}
                  </n-button>
                  <n-button
                    size="tiny"
                    type="primary"
                    secondary
                    @click="targetSpeciesId = forwardBreedingResult.child.id; activeSubTab = 'breeding';"
                  >
                    <template #icon><GitFork :size="12" /></template>
                    {{ isZh ? '算多代词条路线' : 'Plan Passives' }}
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
                  {{
                    isZh
                      ? `单亲全推演：用「${formatSpeciesDisplayName(comboParentA, speciesMap, lang)}」配其他帕鲁能生出什么？`
                      : `All Offspring from ${formatSpeciesDisplayName(comboParentA, speciesMap, lang)}`
                  }}
                </strong>
                <span class="wb-muted tabular-nums" style="font-size: 12px;">({{ filteredSingleParentOffspring.length }}{{ isZh ? ' 组' : '' }})</span>
              </div>
              <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px;">
                <n-input
                  v-model:value="singleParentKeyword"
                  size="small"
                  clearable
                  style="width: 180px;"
                  :placeholder="isZh ? '搜搭档或子代名称…' : 'Search partner / child…'"
                >
                  <template #prefix><Search :size="13" /></template>
                </n-input>
                <n-select
                  v-model:value="singleParentSortBy"
                  size="small"
                  style="width: 192px;"
                  :options="isZh ? [
                    { label: '搭档仓库已有优先', value: 'owned' },
                    { label: '子代配种值高阶在前', value: 'rank_asc' },
                    { label: '子代图鉴号升序', value: 'dex_asc' },
                    { label: '固定特殊配方优先', value: 'unique' },
                  ] : [
                    { label: 'Owned Partners First', value: 'owned' },
                    { label: 'Child Rank Asc', value: 'rank_asc' },
                    { label: 'Child Paldeck #', value: 'dex_asc' },
                    { label: 'Unique Combos First', value: 'unique' },
                  ]"
                />
                <span class="wb-switch-row" style="gap: 5px;" @click="singleParentOwnedOnly = !singleParentOwnedOnly">
                  <n-switch :value="singleParentOwnedOnly" size="small" @update:value="(v) => (singleParentOwnedOnly = v)" @click.stop />
                  <span class="wb-muted" style="font-size: 12px;">{{ isZh ? '仅已有搭档' : 'Owned partners' }}</span>
                </span>
                <span class="wb-switch-row" style="gap: 5px;" @click="singleParentExcludeEndgame = !singleParentExcludeEndgame">
                  <n-switch :value="singleParentExcludeEndgame" size="small" @update:value="(v) => (singleParentExcludeEndgame = v)" @click.stop />
                  <span class="wb-muted" style="font-size: 12px;">{{ isZh ? '排除未持有传说' : 'Hide unowned legends' }}</span>
                </span>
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
                v-for="(row, rIdx) in pagedSingleParentOffspring"
                :key="`${row.partner.id}-${row.child.id}-${row.parentBGender ?? rIdx}`"
                type="button"
                class="wb-card wb-card-interactive"
                :class="{ 'is-highlighted': comboParentB === row.partner.id }"
                style="padding: 9px 11px; text-align: left; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 8px;"
                @click="comboParentB = row.partner.id"
              >
                <div style="display: flex; align-items: center; gap: 6px; min-width: 0;">
                  <PalAvatar :species="row.partner" :species-id="row.partner.id" :size="26" :lang="lang" />
                  <span class="wb-pal-name-row" style="min-width: 0;">
                    <PalElementIcons :elements="row.partner.elements" :size="11" :gap="1" :lang="lang" />
                    <span style="font-size: 12.5px; color: var(--wb-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                      {{ row.parentBGender === 'Male' ? '♂ ' : row.parentBGender === 'Female' ? '♀ ' : '' }}{{ isZh ? row.partner.nameZh : row.partner.nameEn }}
                    </span>
                  </span>
                  <span v-if="row.partnerOwnedCount > 0" class="wb-owned-dot" :title="isZh ? `仓库已有 ${row.partnerOwnedCount} 只` : `${row.partnerOwnedCount} owned`" />
                </div>
                <div style="display: flex; align-items: center; gap: 6px; flex-shrink: 0;">
                  <ArrowRight :size="12" class="wb-muted" />
                  <PalAvatar :species="row.child" :species-id="row.child.id" :size="28" :lang="lang" />
                  <div style="text-align: right;">
                    <span class="wb-pal-name-row">
                      <PalElementIcons :elements="row.child.elements" :size="11" :gap="1" :lang="lang" />
                      <span style="font-size: 12.5px; font-weight: 600; color: var(--wb-text-strong);">{{ isZh ? row.child.nameZh : row.child.nameEn }}</span>
                    </span>
                    <div v-if="row.isUnique" style="font-size: 10px; color: var(--wb-gold);">
                      {{ isZh ? '固定配方' : 'Unique' }}{{ row.parentAGender ? (row.parentAGender === 'Male' ? (isZh ? ' · 主亲需♂' : ' · Base ♂') : (isZh ? ' · 主亲需♀' : ' · Base ♀')) : '' }}
                    </div>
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
                <div class="wb-muted" style="font-size: 11px; margin-bottom: 4px;">{{ isZh ? '起始帕鲁（如携带传说 / 稀有词条的来源）' : 'Starting Pal (passive donor)' }}</div>
                <div style="display: flex; align-items: center; gap: 10px;">
                  <PalAvatar :species="chainSourceObj" :species-id="chainSourceId" :size="42" :lang="lang" />
                  <div style="text-align: left;">
                    <span class="wb-pal-name-row">
                      <PalElementIcons :elements="chainSourceObj?.elements" :size="14" :lang="lang" />
                      <strong style="font-size: 14.5px; color: var(--wb-text-strong);">{{ formatSpeciesDisplayName(chainSourceId, speciesMap, lang) }}</strong>
                    </span>
                    <div class="wb-muted tabular-nums" style="font-size: 11.5px;">
                      {{ isZh ? `配种值 ${chainSourceObj?.combiRank ?? '--'} · 库存 ${ownedSpeciesCounts[chainSourceObj?.id ?? chainSourceId] ?? 0} 只` : `Rank ${chainSourceObj?.combiRank ?? '--'} · ${ownedSpeciesCounts[chainSourceObj?.id ?? chainSourceId] ?? 0} owned` }}
                    </div>
                  </div>
                </div>
              </button>

              <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;">
                <ArrowRight :size="18" style="color: var(--wb-accent);" />
                <n-button size="tiny" quaternary @click="swapChainEndpoints">
                  <template #icon><ArrowLeftRight :size="12" /></template>
                  {{ isZh ? '互换' : 'Swap' }}
                </n-button>
              </div>

              <button
                type="button"
                class="wb-card-interactive wb-eq-slot"
                @click="lookupPickerField = 'CHAIN_TGT'"
              >
                <div class="wb-muted" style="font-size: 11px; margin-bottom: 4px;">{{ isZh ? '目标子代帕鲁（想把词条传给谁？）' : 'Target Pal (receive passives)' }}</div>
                <div style="display: flex; align-items: center; gap: 10px;">
                  <PalAvatar :species="chainTargetObj" :species-id="chainTargetId" :size="42" :lang="lang" />
                  <div style="text-align: left;">
                    <span class="wb-pal-name-row">
                      <PalElementIcons :elements="chainTargetObj?.elements" :size="14" :lang="lang" />
                      <strong style="font-size: 14.5px; color: var(--wb-text-strong);">{{ formatSpeciesDisplayName(chainTargetId, speciesMap, lang) }}</strong>
                    </span>
                    <div class="wb-muted tabular-nums" style="font-size: 11.5px;">
                      {{ isZh ? `配种值 ${chainTargetObj?.combiRank ?? '--'} · 库存 ${ownedSpeciesCounts[chainTargetObj?.id ?? chainTargetId] ?? 0} 只` : `Rank ${chainTargetObj?.combiRank ?? '--'} · ${ownedSpeciesCounts[chainTargetObj?.id ?? chainTargetId] ?? 0} owned` }}
                    </div>
                  </div>
                </div>
              </button>
            </div>

            <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding-top: 10px; border-top: 1px solid var(--wb-border);">
              <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 12px;">
                <div style="display: inline-flex; align-items: center; gap: 6px;">
                  <span class="wb-muted" style="font-size: 12px;">{{ isZh ? '最大步数：' : 'Max steps:' }}</span>
                  <n-radio-group v-model:value="chainMaxDepth" size="small">
                    <n-radio-button :value="2">{{ isZh ? '2 步' : '2' }}</n-radio-button>
                    <n-radio-button :value="3">{{ isZh ? '3 步' : '3' }}</n-radio-button>
                    <n-radio-button :value="4">{{ isZh ? '4 步' : '4' }}</n-radio-button>
                  </n-radio-group>
                </div>
                <span class="wb-switch-row" style="gap: 5px;" @click="chainPreferOwned = !chainPreferOwned">
                  <n-switch :value="chainPreferOwned" size="small" @update:value="(v) => (chainPreferOwned = v)" @click.stop />
                  <span class="wb-muted" style="font-size: 12px;">{{ isZh ? '优先选我仓库已有的搭档' : 'Prefer owned partners' }}</span>
                </span>
                <span class="wb-switch-row" style="gap: 5px;" @click="chainExcludeEndgame = !chainExcludeEndgame">
                  <n-switch :value="chainExcludeEndgame" size="small" @update:value="(v) => (chainExcludeEndgame = v)" @click.stop />
                  <span class="wb-muted" style="font-size: 12px;">{{ isZh ? '排除未持有传说搭档' : 'Hide unowned legends' }}</span>
                </span>
              </div>
              <n-button
                size="small"
                type="primary"
                secondary
                @click="targetSpeciesId = chainTargetId; activeSubTab = 'breeding';"
              >
                <template #icon><GitFork :size="13" /></template>
                {{ isZh ? '用实档词条精算目标路线' : 'Solve with Box Passives' }}
              </n-button>
            </div>
          </div>

          <n-empty
            v-if="shortestChains.length === 0"
            :description="isZh
              ? `在 ${chainMaxDepth} 步内无法从「${formatSpeciesDisplayName(chainSourceId, speciesMap, lang)}」配出「${formatSpeciesDisplayName(chainTargetId, speciesMap, lang)}」（目标可能仅限同种自交或特定固定配方）`
              : `No chain from ${formatSpeciesDisplayName(chainSourceId, speciesMap, lang)} to ${formatSpeciesDisplayName(chainTargetId, speciesMap, lang)} within ${chainMaxDepth} steps.`"
            style="padding: 36px 0;"
          />

          <div v-else style="display: flex; flex-direction: column; gap: 10px;">
            <div v-for="(chain, idx) in shortestChains" :key="chain.id" class="wb-card" style="padding: 13px 15px;">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 10px;">
                <div style="display: flex; align-items: center; gap: 8px;">
                  <n-tag size="small" type="info" :bordered="false">{{ isZh ? `方案 ${idx + 1} · 最短 ${chain.totalSteps} 步` : `Path ${idx + 1} · ${chain.totalSteps} steps` }}</n-tag>
                  <n-tag
                    size="small"
                    :type="chain.ownedPartnerSteps === chain.totalSteps ? 'success' : 'default'"
                    :bordered="false"
                  >
                    {{ isZh ? `搭档仓库已有 ${chain.ownedPartnerSteps}/${chain.totalSteps} 步` : `Owned partners: ${chain.ownedPartnerSteps}/${chain.totalSteps}` }}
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
                      <span>{{ isZh ? `第 ${sIdx + 1} 步` : `Step ${sIdx + 1}` }}</span>
                      <span v-if="step.isUnique" style="color: var(--wb-gold);">{{ isZh ? '固定配方' : 'Unique' }}</span>
                    </div>
                    <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                      <span style="display: inline-flex; align-items: center; gap: 5px;">
                        <PalAvatar :species="step.parentA" :species-id="step.parentA.id" :size="26" :lang="lang" />
                        <PalElementIcons :elements="step.parentA.elements" :size="11" :gap="1" :lang="lang" />
                        <strong style="font-size: 12.5px;">{{ step.parentAGender === 'Male' ? '♂ ' : step.parentAGender === 'Female' ? '♀ ' : '' }}{{ isZh ? step.parentA.nameZh : step.parentA.nameEn }}</strong>
                      </span>
                      <span class="wb-muted">×</span>
                      <span style="display: inline-flex; align-items: center; gap: 5px;">
                        <PalAvatar :species="step.parentB" :species-id="step.parentB.id" :size="26" :lang="lang" />
                        <PalElementIcons :elements="step.parentB.elements" :size="11" :gap="1" :lang="lang" />
                        <strong style="font-size: 12.5px;">{{ step.parentBGender === 'Male' ? '♂ ' : step.parentBGender === 'Female' ? '♀ ' : '' }}{{ isZh ? step.parentB.nameZh : step.parentB.nameEn }}</strong>
                        <n-tag v-if="step.partnerOwnedCount > 0" size="tiny" type="success" :bordered="false">
                          {{ isZh ? `有${step.partnerOwnedCount}只` : `${step.partnerOwnedCount} owned` }}
                        </n-tag>
                      </span>
                      <ArrowRight :size="13" style="color: var(--wb-accent);" />
                      <span style="display: inline-flex; align-items: center; gap: 5px;">
                        <PalAvatar :species="step.child" :species-id="step.child.id" :size="28" :lang="lang" />
                        <PalElementIcons :elements="step.child.elements" :size="11" :gap="1" :lang="lang" />
                        <strong style="font-size: 13px; color: var(--wb-accent-soft);">{{ isZh ? step.child.nameZh : step.child.nameEn }}</strong>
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
  </div>
</template>
