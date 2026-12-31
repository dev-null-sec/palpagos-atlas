<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NProgress, NSpace, NTag, NTooltip } from 'naive-ui';
import { ArrowRight, CheckCircle2, ChevronDown, ChevronUp, Compass, ShieldAlert, Swords, Users } from 'lucide-vue-next';
import type { GameDataBundle } from '@/contracts/game-data';
import type { ParsedPalInstance, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import { getLocalWorldPals } from '@/services/save-scoping';
import { buildSpeciesLookup } from '@/workers/base-audit.core';
import { formatSpeciesDisplayName } from '@/utils/display-names';
import { getElementIcon, getElementLabel } from '@/utils/work-icons';
import {
  evaluateCombatLevelTier,
  isTowerDefeatedByAliases,
  pickRecommendedBossForPlayer,
  TOWER_BOSS_ID_TO_ALIASES,
} from '@/utils/level-progression';
import {
  ENDGAME_BOSS_CATALOG,
  ENDGAME_CATEGORY_META,
  type CompSlotRole,
  type EndgameBattleCategory,
  type EndgameDifficultyKey,
} from '@/data/endgame-bosses';
import { auditEndgameBoss } from '@/utils/endgame-audit';
import {
  EARLY_MID_COMBAT_BANDS,
  SPEED_MOUNT_TRACKS,
  type EarlyCombatBandId,
  type SpeedMountNode,
  type SpeedMountTrack,
} from '@/data/early-mid-picks';
import {
  DROP_BOOST_STRIP,
  FARMING_UTILITY_PALS,
  TEAM_PRESETS,
  TEAM_TRACK_META,
  type TeamFlexOption,
  type TeamMemberPreset,
  type TeamPreset,
  type TeamTrack,
} from '@/data/team-presets';
import { ACTIVE_SKILL_META_MAP, TRAP_SKILL_LIST } from '@/data/skill-meta';
import {
  COMP_ROLE_EN,
  DROP_BOOST_EN,
  ENDGAME_BOSS_EN,
  ENDGAME_CAT_EN,
  ENDGAME_COMP_EN,
  EXTERNAL_CHECK_EN,
  FARMING_CAT_EN,
  FARMING_INVEST_EN,
  FARMING_UTILITY_EN,
  SKILL_META_EN,
  TEAM_PRESET_EN,
  TEAM_TRACK_EN,
  getCompSlotNotesEn,
  getCompSlotTagEn,
} from '@/i18n/data-en';
import {
  localizeCheckTagEn,
  localizeEndgameVerdictEn,
  localizePhaseMatchEn,
} from '@/i18n/engine-en';
import PassiveBadge from '@/components/PassiveBadge.vue';
import PalAvatar from '@/components/PalAvatar.vue';
import PalElementIcons from '@/components/PalElementIcons.vue';

const FARMING_PANEL_ID = '__farming_drop_guide__';

const props = defineProps<{
  save: ParsedSaveContract;
  player?: PlayerProgressSummary;
  gameData: GameDataBundle;
  initialSubTab?: 'early' | 'teams' | 'supreme';
  initialBossId?: string;
  initialTierKey?: EndgameDifficultyKey;
  navigationTick?: number;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'locate-pal', pal: ParsedPalInstance): void;
  (e: 'breed-with-passives', payload: { speciesId: string; passiveIds: string[] }): void;
  (e: 'open-codex', speciesId: string): void;
  (e: 'lookup-species', speciesId: string): void;
  (e: 'open-skill-guide'): void;
  (e: 'update:sub-tab', tab: 'early' | 'teams' | 'supreme'): void;
}>();

const activeSubTab = ref<'early' | 'teams' | 'supreme'>(props.initialSubTab || 'teams');
let syncingSubTabProp = false;

const earlySectionMode = ref<'combat' | 'mounts'>('combat');
const userPinnedCombatBand = ref(false);
const selectedCombatBandId = ref<EarlyCombatBandId>('mid_20_38');

watch(
  activeSubTab,
  (next, prev) => {
    if (!syncingSubTabProp && next !== prev) {
      emit('update:sub-tab', next);
    }
  },
  { flush: 'sync' }
);
const selectedTeamId = ref<string>(TEAM_PRESETS[0]?.id ?? '');
const selectedFlexBySlot = ref<Record<string, string>>({});

const effectivePlayer = computed(() => props.player ?? props.save.players[0]);
const playerLevel = computed(
  () => effectivePlayer.value?.level ?? props.save.worldMeta.hostPlayerLevel ?? 1
);

const currentCombatBandId = computed<EarlyCombatBandId>(() => {
  const lv = playerLevel.value;
  if (lv <= 20) return 'early_1_20';
  if (lv <= 38) return 'mid_20_38';
  return 'late_mid_38_55';
});

watch(
  currentCombatBandId,
  (next) => {
    if (!userPinnedCombatBand.value) {
      selectedCombatBandId.value = next;
    }
  },
  { immediate: true }
);

function selectCombatBand(id: EarlyCombatBandId) {
  userPinnedCombatBand.value = true;
  selectedCombatBandId.value = id;
}

const activeCombatBand = computed(
  () => EARLY_MID_COMBAT_BANDS.find((b) => b.id === selectedCombatBandId.value) ?? EARLY_MID_COMBAT_BANDS[0]
);

function getBestUnlockedMountSpeciesId(track: SpeedMountTrack): string | null {
  const lv = playerLevel.value;
  let best: SpeedMountNode | null = null;
  for (const node of track.nodes) {
    const reqSaddle = node.saddleLv ?? 1;
    const unlocked = lv >= reqSaddle && lv >= node.catchLv - 2;
    if (!unlocked) continue;
    if (
      !best ||
      node.sprintSpeed > best.sprintSpeed ||
      (node.sprintSpeed === best.sprintSpeed && (node.saddleLv ?? 0) >= (best.saddleLv ?? 0))
    ) {
      best = node;
    }
  }
  return best?.speciesId ?? null;
}

const recommendedBossTarget = computed(() =>
  pickRecommendedBossForPlayer(
    playerLevel.value,
    effectivePlayer.value?.defeatedBossIds,
    ENDGAME_BOSS_CATALOG
  )
);

const selectedBattleCategory = ref<EndgameBattleCategory>('world_endgame');
const selectedEndgameBossId = ref<string>('endgame_world_tree_dragon');
const selectedTierKey = ref<EndgameDifficultyKey>('normal');
const selectedCompIdx = ref<number>(0);
const userPickedComp = ref<boolean>(false);
const userPickedBoss = ref<boolean>(false);
const showTeamMetaNotes = ref<boolean>(false);
const showBossMechanics = ref<boolean>(false);

const isFarmingTrackActive = computed(() => selectedTeamId.value === FARMING_PANEL_ID);
const trapSkillSet = new Set(TRAP_SKILL_LIST.map((s) => s.id));

function applyRecommendedBoss() {
  const rec = recommendedBossTarget.value;
  const hit = ENDGAME_BOSS_CATALOG.find((b) => b.id === rec.bossId);
  if (!hit) return;
  selectedBattleCategory.value = hit.category;
  selectedEndgameBossId.value = hit.id;
  selectedTierKey.value = rec.tierKey;
  userPickedComp.value = false;
  userPickedBoss.value = false;
}

function selectBattleCategory(cat: EndgameBattleCategory) {
  userPickedBoss.value = true;
  selectedBattleCategory.value = cat;
  const first = ENDGAME_BOSS_CATALOG.find((b) => b.category === cat);
  if (first) {
    selectedEndgameBossId.value = first.id;
    selectedTierKey.value = first.tiers[0].key;
    userPickedComp.value = false;
  }
}

function selectEndgameBoss(bossId: string, tierOverride?: EndgameDifficultyKey, isUserAction = true) {
  const hit = ENDGAME_BOSS_CATALOG.find((b) => b.id === bossId);
  if (!hit) return;
  if (isUserAction) userPickedBoss.value = true;
  selectedBattleCategory.value = hit.category;
  selectedEndgameBossId.value = hit.id;
  if (tierOverride && hit.tiers.some((t) => t.key === tierOverride)) {
    selectedTierKey.value = tierOverride;
  } else if (!hit.tiers.some((t) => t.key === selectedTierKey.value)) {
    selectedTierKey.value = hit.tiers[0].key;
  }
  userPickedComp.value = false;
}

watch(
  () => [props.initialSubTab, props.initialBossId, props.initialTierKey, props.navigationTick],
  () => {
    if (props.initialSubTab && props.initialSubTab !== activeSubTab.value) {
      syncingSubTabProp = true;
      activeSubTab.value = props.initialSubTab;
      syncingSubTabProp = false;
    }
    if (props.initialBossId) {
      selectEndgameBoss(props.initialBossId, props.initialTierKey, true);
    }
  },
  { immediate: true }
);

watch(
  () => [props.save, effectivePlayer.value?.playerUid] as const,
  () => {
    if (!props.initialBossId) {
      userPickedBoss.value = false;
      applyRecommendedBoss();
    }
  }
);

watch(
  recommendedBossTarget,
  () => {
    if (!userPickedBoss.value && !props.initialBossId) {
      applyRecommendedBoss();
    }
  },
  { immediate: true }
);

const isViewingRecommendedBoss = computed(
  () =>
    activeEndgameBoss.value.id === recommendedBossTarget.value.bossId &&
    selectedTierKey.value === recommendedBossTarget.value.tierKey
);

function getBossChipMeta(boss: (typeof ENDGAME_BOSS_CATALOG)[number]) {
  const aliases = TOWER_BOSS_ID_TO_ALIASES[boss.id];
  const normalCleared = aliases ? isTowerDefeatedByAliases(effectivePlayer.value?.defeatedBossIds, aliases) : false;
  const evalTier = normalCleared && boss.tiers.length > 1 ? boss.tiers[1] : boss.tiers[0];
  const assess = evaluateCombatLevelTier(playerLevel.value, evalTier.bossLevel);
  const lvSpan =
    boss.tiers.length > 1
      ? `Lv.${boss.tiers[0].bossLevel}/${boss.tiers[boss.tiers.length - 1].bossLevel}`
      : `Lv.${boss.tiers[0].bossLevel}`;
  return { normalCleared, assess, lvSpan };
}

const activeBossLevelAssessment = computed(() =>
  evaluateCombatLevelTier(playerLevel.value, endgameReport.value.tier.bossLevel)
);

const TEAM_STAGE_BADGE: Record<string, { zh: string; en: string; minLv: number }> = {
  arena_dual_supreme_survive: { zh: 'Lv.80 · 双【霸】终局', en: 'Lv.80 · Supreme', minLv: 75 },
  world_tree_astralym: { zh: 'Lv.75+ · 世界树', en: 'Lv.75+ · World Tree', minLv: 70 },
  human_frost_burst: { zh: 'Lv.60+ · 通用毕业', en: 'Lv.60+ · Endgame', minLv: 55 },
  human_flame_cannon: { zh: 'Lv.60+ · 高难塔/团本', en: 'Lv.60+ · Hard Towers', minLv: 55 },
  human_universal_gun: { zh: 'Lv.55+ · 全能推图', en: 'Lv.55+ · All-Purpose', minLv: 50 },
};

function getTeamStageBadge(teamId: string): { zh: string; en: string; minLv: number } {
  return TEAM_STAGE_BADGE[teamId] ?? { zh: 'Lv.65+ · 后期成型', en: 'Lv.65+ · Late-Game', minLv: 60 };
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

const activeSkillZhToEn = computed(() => {
  const m = new Map<string, string>();
  for (const s of props.gameData.activeSkills ?? []) {
    if (s.nameZh && s.nameEn) m.set(s.nameZh, s.nameEn);
  }
  return m;
});

function formatActiveSkillName(rawId: string): string {
  const clean = rawId.replace(/^EPalWazaID::/i, '').trim();
  const hit = activeSkillMap.value.get(clean) ?? activeSkillMap.value.get(clean.toLowerCase());
  if (!hit) return clean;
  return props.lang === 'zh' ? hit.nameZh : hit.nameEn;
}

function isTrapSkill(rawId: string): boolean {
  const clean = rawId.replace(/^EPalWazaID::/i, '').trim();
  return trapSkillSet.has(clean);
}

const isZh = computed(() => props.lang === 'zh');

function skillSourceTag(skId: string): { code: string; label: string; cls: string } {
  const sk = activeSkillMap.value.get(skId);
  if (sk?.isUnique) {
    return {
      code: isZh.value ? '专' : 'Uniq',
      label: isZh.value ? '专属技能（建议保留）' : 'Exclusive skill (keep)',
      cls: 'is-uniq',
    };
  }
  if (sk?.hasSkillFruit) {
    return {
      code: isZh.value ? '果' : 'Fruit',
      label: isZh.value ? '技能果实直学（无需配种遗传）' : 'Learnable via Skill Fruit',
      cls: 'is-fruit',
    };
  }
  return {
    code: isZh.value ? '遗' : 'Inh',
    label: isZh.value ? '无对应果实（需自带或配种遗传）' : 'Inherit or innate only',
    cls: 'is-gen',
  };
}

function getSkillMetaVerdict(skId: string): string {
  if (isZh.value) return ACTIVE_SKILL_META_MAP.get(skId)?.verdictZh ?? '';
  return SKILL_META_EN[skId]?.verdict ?? ACTIVE_SKILL_META_MAP.get(skId)?.verdictZh ?? '';
}

function teamEn(id: string) {
  return TEAM_PRESET_EN[id];
}

function bossEn(id: string) {
  return ENDGAME_BOSS_EN[id];
}

function tierEn(bossId: string, tierKey: string) {
  return ENDGAME_BOSS_EN[bossId]?.tiers[tierKey];
}

function compEn(compId: string) {
  return ENDGAME_COMP_EN[compId];
}

const activeVerdictDisplay = computed(() => {
  const r = endgameReport.value;
  if (isZh.value) {
    return { label: r.verdictLabelZh, detail: r.verdictDetailZh };
  }
  const bestComp =
    r.mode === 'party'
      ? r.comps[r.bestCompIndex]?.comp
      : r.mode === 'dual_arena'
        ? r.party.comps[r.party.bestCompIndex]?.comp
        : undefined;
  return localizeEndgameVerdictEn(
    r,
    bestComp ? (compEn(bestComp.id)?.label ?? bestComp.labelZh) : undefined,
    tierEn(r.boss.id, r.tier.key)?.label ?? r.tier.labelZh,
    bossEn(r.boss.id)?.shortName ?? r.boss.shortNameZh
  );
});

const activeExternalChecklist = computed(() => {
  const r = endgameReport.value;
  if (isZh.value) return r.tier.externalChecklistZh;
  const ckKey = tierEn(r.boss.id, r.tier.key)?.checklistKey;
  return (ckKey && EXTERNAL_CHECK_EN[ckKey]) ? EXTERNAL_CHECK_EN[ckKey] : r.tier.externalChecklistZh;
});

const localPals = computed(() => getLocalWorldPals(props.save.pals));

const ownedPalsByCanonical = computed(() => {
  const map = new Map<string, ParsedPalInstance[]>();
  for (const p of localPals.value) {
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

function bestOwnedPal(speciesId: string): { best: ParsedPalInstance | null; count: number } {
  const list = ownedPalsByCanonical.value.get(speciesId) ?? [];
  return { best: list[0] ?? null, count: list.length };
}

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
  (['human', 'pal', 'arena_survive'] as TeamTrack[]).map((track) => ({
    track,
    meta: TEAM_TRACK_META[track],
    items: teamEvaluations.value.filter((ev) => ev.team.track === track),
  }))
);
const activeTeamEval = computed(
  () => teamEvaluations.value.find((e) => e.team.id === selectedTeamId.value) ?? teamEvaluations.value[0]
);

const doubleDropEntries = computed(() => DROP_BOOST_STRIP.filter((d) => d.isDoubleStack));
const singleDropEntries = computed(() => DROP_BOOST_STRIP.filter((d) => !d.isDoubleStack));
const farmingUtilityGroups = computed(() => {
  const categories: Array<'配种与捡蛋必备' | '解体与特产' | '钓鱼与打捞' | '探索与减重'> = [
    '配种与捡蛋必备',
    '解体与特产',
    '钓鱼与打捞',
    '探索与减重',
  ];
  return categories.map((cat) => ({
    category: cat,
    items: FARMING_UTILITY_PALS.filter((p) => p.categoryZh === cat),
  }));
});

const ownedDropSpeciesCount = computed(() => {
  const uniq = new Set<string>();
  for (const d of DROP_BOOST_STRIP) {
    for (const sid of d.speciesIds) uniq.add(sid);
  }
  for (const u of FARMING_UTILITY_PALS) {
    uniq.add(u.speciesId);
  }
  let hit = 0;
  for (const sid of uniq) {
    if ((ownedPalsByCanonical.value.get(sid)?.length ?? 0) > 0) hit++;
  }
  return { hit, total: uniq.size };
});

const categoryBosses = computed(() =>
  ENDGAME_BOSS_CATALOG.filter((b) => b.category === selectedBattleCategory.value)
);

const activeEndgameBoss = computed(
  () => ENDGAME_BOSS_CATALOG.find((b) => b.id === selectedEndgameBossId.value) ?? ENDGAME_BOSS_CATALOG[0]
);

const endgameReport = computed(() =>
  auditEndgameBoss(activeEndgameBoss.value, selectedTierKey.value, localPals.value, {
    species: props.gameData.species,
    passives: props.gameData.passives,
    activeSkills: props.gameData.activeSkills,
  })
);

const activePartyTrack = computed(() => {
  const r = endgameReport.value;
  if (r.mode === 'party') return { comps: r.comps, bestCompIndex: r.bestCompIndex };
  if (r.mode === 'dual_arena') return { comps: r.party.comps, bestCompIndex: r.party.bestCompIndex };
  return null;
});

const activeArmyTrack = computed(() => {
  const r = endgameReport.value;
  if (r.mode === 'raid_army') return r;
  if (r.mode === 'dual_arena') return r.army;
  return null;
});

watch(
  () => [selectedEndgameBossId.value, selectedTierKey.value, activePartyTrack.value?.bestCompIndex ?? 0, userPickedComp.value],
  () => {
    if (activePartyTrack.value && !userPickedComp.value) {
      selectedCompIdx.value = activePartyTrack.value.bestCompIndex;
    }
  },
  { immediate: true }
);

const activePartyComp = computed(() => {
  if (!activePartyTrack.value) return null;
  return activePartyTrack.value.comps[selectedCompIdx.value] ?? activePartyTrack.value.comps[0] ?? null;
});

const defaultArmyBreedPassives = computed(() => {
  const t = endgameReport.value.tier;
  if (t.armyPassivePreset && t.armyPassivePreset.length > 0) return t.armyPassivePreset;
  if (t.key === 'ultra' || t.key === 'supreme') {
    return ['Deffence_up3', 'PAL_ALLAttack_up3', 'MutationPal_Immortal', 'Legend'];
  }
  return ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'MutationPal_Immortal', 'CoolTimeReduction_Up_1'];
});

const activeCoopScaleNote = computed(() => {
  const r = endgameReport.value;
  if (isZh.value) return r.tier.coopScaleNoteZh ?? '';
  const en = tierEn(r.boss.id, r.tier.key)?.coopScaleNote;
  if (en) return en;
  if (r.boss.category === 'tower_hard' && r.tier.key === 'hard') {
    return 'Co-op HP: 2P 1.40× · 3P 1.80× · 4P 2.10× · 8P 3.30×';
  }
  return '';
});

const activeEffectiveHpLabel = computed(() => {
  const r = endgameReport.value;
  if (!r.tier.effectiveHpLabelZh) return '';
  if (isZh.value) return r.tier.effectiveHpLabelZh;
  const en = tierEn(r.boss.id, r.tier.key)?.effectiveHpLabel;
  if (en) return en;
  // Convert compact Chinese 万 label cleanly for Hard Towers & Ultra Slabs
  const m = r.tier.effectiveHpLabelZh.replace(/,/g, '').match(/^([\d.]+)\s*万$/);
  if (m) {
    const valM = Number(m[1]) / 100;
    return valM >= 10 ? `${valM.toFixed(1)}M` : `${valM.toFixed(2)}M`;
  }
  return r.tier.effectiveHpLabelZh;
});

function slotRoleBadge(role: CompSlotRole): { label: string; cls: string } {
  if (!isZh.value) {
    if (role === 'dps_pal') return { label: COMP_ROLE_EN.dps_pal, cls: 'is-dps' };
    if (role === 'player_buffer') return { label: COMP_ROLE_EN.player_buffer, cls: 'is-human' };
    return { label: COMP_ROLE_EN.pal_support, cls: 'is-sup' };
  }
  if (role === 'dps_pal') return { label: '主C输出', cls: 'is-dps' };
  if (role === 'player_buffer') return { label: '人形玩家拐', cls: 'is-human' };
  return { label: '保命/光环拐', cls: 'is-sup' };
}

function verdictTagType(level: 'ready' | 'close' | 'early' | 'far'): 'success' | 'info' | 'warning' | 'error' {
  if (level === 'ready') return 'success';
  if (level === 'close') return 'info';
  if (level === 'early') return 'warning';
  return 'error';
}

const totalEndgameBossCount = ENDGAME_BOSS_CATALOG.length;
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <h1 class="wb-page-title">{{ isZh ? '配队与高难备战' : 'Teams & Endgame Prep' }}</h1>
      <div class="wb-inline-metrics">
        <span><b>{{ TEAM_PRESETS.length }}</b> {{ isZh ? '套战斗体系' : 'combat comps' }}</span>
        <span class="wb-sep">·</span>
        <span><b>1</b> {{ isZh ? '套刷材爆率对照' : 'farming guide' }}</span>
        <span class="wb-sep">·</span>
        <span><b>{{ totalEndgameBossCount }}</b> {{ isZh ? '高难/石板/【霸】体检' : 'endgame checks' }}</span>
      </div>
    </div>

    <div class="wb-subtabs" role="tablist">
      <button
        type="button"
        role="tab"
        class="wb-subtab"
        :class="{ 'is-active': activeSubTab === 'early' }"
        :aria-selected="activeSubTab === 'early'"
        @click="activeSubTab = 'early'"
      >
        <span>{{ isZh ? '开荒过渡 · 抓来即用' : 'Early & Mounts' }}</span>
        <span
          class="wb-subtab-count tabular-nums"
          :style="playerLevel <= 55 ? 'color: var(--wb-accent-soft);' : ''"
        >
          {{ playerLevel <= 55 ? (isZh ? `Lv.${playerLevel} 适级` : `Lv.${playerLevel}`) : 'Lv.1–55' }}
        </span>
      </button>
      <button
        type="button"
        role="tab"
        class="wb-subtab"
        :class="{ 'is-active': activeSubTab === 'teams' }"
        :aria-selected="activeSubTab === 'teams'"
        @click="activeSubTab = 'teams'"
      >
        <span>{{ isZh ? '毕业配队与刷材' : 'Meta Teams & Drops' }}</span>
        <span class="wb-subtab-count tabular-nums">{{ TEAM_PRESETS.length }} + 1</span>
      </button>
      <button
        type="button"
        role="tab"
        class="wb-subtab"
        :class="{ 'is-active': activeSubTab === 'supreme' }"
        :aria-selected="activeSubTab === 'supreme'"
        @click="activeSubTab = 'supreme'"
      >
        <span>{{ isZh ? '高难塔主 / 石板 /【霸】备战' : 'Towers / Raids / Supreme' }}</span>
        <span class="wb-subtab-count tabular-nums">{{ isZh ? '3 战场' : '3 Tiers' }}</span>
      </button>
    </div>

    <!-- ==================== TAB 0: 前中期抓来即用战力 + 纯移速坐骑跃迁 ==================== -->
    <template v-if="activeSubTab === 'early'">
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px;">
          <div class="wb-seg-group" role="tablist" :aria-label="isZh ? '开荒过渡分类' : 'Early progression mode'">
            <button
              type="button"
              role="tab"
              class="wb-seg-btn"
              :class="{ 'is-active': earlySectionMode === 'combat' }"
              :aria-selected="earlySectionMode === 'combat'"
              @click="earlySectionMode = 'combat'"
            >
              {{ isZh ? '实战战力（零配种零升星）' : 'Combat Carries (0★ Unbred)' }}
            </button>
            <button
              type="button"
              role="tab"
              class="wb-seg-btn"
              :class="{ 'is-active': earlySectionMode === 'mounts' }"
              :aria-selected="earlySectionMode === 'mounts'"
              @click="earlySectionMode = 'mounts'"
            >
              {{ isZh ? '纯移速坐骑跃迁（空 / 陆 / 水 / 滑翔）' : 'Speed-First Mounts (Air / Land / Water / Glider)' }}
            </button>
          </div>

          <span class="wb-muted tabular-nums" style="font-size: 12px;">
            {{
              isZh
                ? `已按 Lv.${playerLevel} 自动联动鞍具解锁与当前适级档位 · 点击卡片直查 8K 栖息地`
                : `Synced to Lv.${playerLevel} saddles & tier · Click any Pal for 8K habitat map`
            }}
          </span>
        </div>

        <!-- 子模式 A：零配种零升星实战打手（按技能组与体型筛选，防演员） -->
        <template v-if="earlySectionMode === 'combat'">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <button
              v-for="band in EARLY_MID_COMBAT_BANDS"
              :key="band.id"
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': selectedCombatBandId === band.id }"
              @click="selectCombatBand(band.id)"
            >
              <span class="tabular-nums">{{ band.rangeLabel }}</span>
              <span>{{ isZh ? band.titleZh : band.titleEn }}</span>
              <span
                v-if="currentCombatBandId === band.id && playerLevel <= 60"
                style="font-size: 10.5px; color: var(--wb-accent-soft); font-weight: 600;"
              >
                · {{ isZh ? '当前适级' : 'On-Level' }}
              </span>
            </button>
          </div>

          <div class="wb-early-pitfall">
            <ShieldAlert :size="14" style="color: var(--wb-gold); flex-shrink: 0; margin-top: 1px;" />
            <span>{{ isZh ? activeCombatBand.antiActorTipZh : activeCombatBand.antiActorTipEn }}</span>
          </div>

          <div class="wb-card-grid-3">
            <article
              v-for="(pick, pickIdx) in activeCombatBand.picks"
              :key="pick.speciesId"
              class="wb-early-card"
              :class="{ 'is-tier-t0': pick.tier === 'T0' }"
            >
              <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 10px;">
                <div
                  role="button"
                  tabindex="0"
                  style="display: flex; align-items: center; gap: 10px; min-width: 0; cursor: pointer;"
                  @click="emit('open-codex', pick.speciesId)"
                  @keydown.enter.prevent="emit('open-codex', pick.speciesId)"
                >
                  <PalAvatar
                    :species="speciesMap.get(pick.speciesId)"
                    :species-id="pick.speciesId"
                    :size="42"
                    :lang="lang"
                  />
                  <div style="min-width: 0;">
                    <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                      <span
                        class="wb-early-rank-pill tabular-nums"
                        :class="pick.tier === 'T0' ? 'is-t0' : pick.tier === 'T1' ? 'is-t1' : 'is-t15'"
                      >
                        #{{ pickIdx + 1 }} · {{ pick.tier }}
                      </span>
                      <span class="wb-pal-name-row">
                        <PalElementIcons :elements="speciesMap.get(pick.speciesId)?.elements" :size="13" :lang="lang" />
                        <strong style="font-size: 14px; color: var(--wb-text-strong);">
                          {{ formatSpeciesDisplayName(pick.speciesId, speciesMap, lang) }}
                        </strong>
                      </span>
                      <span class="wb-early-role-tag">{{ isZh ? pick.roleTagZh : pick.roleTagEn }}</span>
                    </div>
                    <div class="wb-muted tabular-nums" style="font-size: 11.5px; margin-top: 2px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                      <span>{{ isZh ? `体型 ${pick.sizeTag}` : `Size ${pick.sizeTag}` }}</span>
                      <template v-if="speciesMap.get(pick.speciesId)">
                        <span>
                          {{
                            isZh
                              ? `三围 ${speciesMap.get(pick.speciesId)!.baseHp}/${speciesMap.get(pick.speciesId)!.baseAttack}/${speciesMap.get(pick.speciesId)!.baseDefense}`
                              : `Stats ${speciesMap.get(pick.speciesId)!.baseHp}/${speciesMap.get(pick.speciesId)!.baseAttack}/${speciesMap.get(pick.speciesId)!.baseDefense}`
                          }}
                        </span>
                      </template>
                    </div>
                  </div>
                </div>

                <span
                  v-if="bestOwnedPal(pick.speciesId).best"
                  class="tabular-nums"
                  style="font-size: 11.5px; font-weight: 600; color: var(--wb-emerald-soft); white-space: nowrap; flex-shrink: 0;"
                >
                  ● {{ isZh ? `已有 Lv.${bestOwnedPal(pick.speciesId).best!.level}` : `Owned Lv.${bestOwnedPal(pick.speciesId).best!.level}` }}
                </span>
                <span
                  v-else
                  class="wb-muted"
                  style="font-size: 11.5px; white-space: nowrap; flex-shrink: 0;"
                >
                  {{ isZh ? '未拥有' : 'Not owned' }}
                </span>
              </div>

              <div class="wb-early-skill-line">
                <span style="color: var(--wb-accent-soft); font-weight: 600;">{{ isZh ? '实战技能：' : 'Skills: ' }}</span>
                <span>{{ isZh ? pick.keySkillsZh : pick.keySkillsEn }}</span>
              </div>

              <div style="font-size: 12px; color: var(--wb-text-soft); line-height: 1.55;">
                {{ isZh ? pick.whyStrongZh : pick.whyStrongEn }}
              </div>

              <div class="wb-early-card-foot">
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0;">
                  <span class="wb-muted tabular-nums" style="font-size: 11.5px;">
                    {{ isZh ? pick.obtainZh : pick.obtainEn }}
                  </span>
                  <span
                    v-if="pick.gearLv"
                    class="tabular-nums"
                    style="font-size: 11px; font-weight: 500;"
                    :style="playerLevel >= pick.gearLv ? 'color: var(--wb-emerald-soft);' : 'color: var(--wb-gold-soft);'"
                  >
                    {{
                      playerLevel >= pick.gearLv
                        ? (isZh ? `装备 Lv.${pick.gearLv} 已解锁` : `Gear Lv.${pick.gearLv} Ready`)
                        : (isZh ? `装备 Lv.${pick.gearLv} (差${pick.gearLv - playerLevel}级)` : `Gear Lv.${pick.gearLv} (-${pick.gearLv - playerLevel})`)
                    }}
                  </span>
                </div>

                <div style="display: inline-flex; align-items: center; gap: 4px; flex-shrink: 0;">
                  <n-button
                    v-if="bestOwnedPal(pick.speciesId).best"
                    size="tiny"
                    quaternary
                    type="primary"
                    @click="emit('locate-pal', bestOwnedPal(pick.speciesId).best!)"
                  >
                    {{ isZh ? '箱内定位' : 'Locate' }}
                  </n-button>
                  <n-button
                    size="tiny"
                    quaternary
                    type="info"
                    @click="emit('open-codex', pick.speciesId)"
                  >
                    {{ isZh ? '查分布' : 'Habitat' }}
                  </n-button>
                </div>
              </div>
            </article>
          </div>
        </template>

        <!-- 子模式 B：纯移速坐骑跃迁线（按真实 sprintSpeed 排梯队，附避坑说明） -->
        <template v-else>
          <div style="display: flex; flex-direction: column; gap: 14px;">
            <section
              v-for="track in SPEED_MOUNT_TRACKS"
              :key="track.id"
              class="wb-card wb-mount-track-section"
            >
              <div style="display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 8px;">
                <strong style="font-size: 14.5px; color: var(--wb-text-strong);">
                  {{ isZh ? track.titleZh : track.titleEn }}
                </strong>
                <span class="tabular-nums" style="font-size: 12px; color: var(--wb-accent-soft); font-weight: 600;">
                  {{ isZh ? track.ruleSummaryZh : track.ruleSummaryEn }}
                </span>
              </div>

              <div class="wb-early-pitfall" style="margin-top: 8px;">
                <ShieldAlert :size="13" style="color: var(--wb-gold); flex-shrink: 0; margin-top: 2px;" />
                <span>{{ isZh ? track.pitfallNoteZh : track.pitfallNoteEn }}</span>
              </div>

              <div class="wb-mount-ladder-grid" style="margin-top: 12px;">
                <button
                  v-for="node in track.nodes"
                  :key="node.speciesId"
                  type="button"
                  class="wb-mount-node"
                  :class="{
                    'is-best': getBestUnlockedMountSpeciesId(track) === node.speciesId,
                    'is-late': node.isLateAnchor && getBestUnlockedMountSpeciesId(track) !== node.speciesId,
                  }"
                  @click="emit('open-codex', node.speciesId)"
                >
                  <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%;">
                    <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
                      <PalAvatar
                        :species="speciesMap.get(node.speciesId)"
                        :species-id="node.speciesId"
                        :size="34"
                        :show-element="false"
                        :lang="lang"
                      />
                      <div style="min-width: 0; text-align: left;">
                        <div style="font-size: 13px; font-weight: 600; color: var(--wb-text-strong); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                          {{ formatSpeciesDisplayName(node.speciesId, speciesMap, lang) }}
                        </div>
                        <div class="wb-muted tabular-nums" style="font-size: 11px;">
                          {{ isZh ? `可抓 Lv.${node.catchLv}` : `Catch Lv.${node.catchLv}` }}
                          <span v-if="bestOwnedPal(node.speciesId).best" style="color: var(--wb-emerald-soft); margin-left: 4px;">
                            · {{ isZh ? '已有' : 'Owned' }}
                          </span>
                        </div>
                      </div>
                    </div>

                    <span
                      v-if="getBestUnlockedMountSpeciesId(track) === node.speciesId"
                      class="wb-early-role-tag is-accent"
                    >
                      {{ isZh ? '当前最快' : 'Best Now' }}
                    </span>
                    <span
                      v-else-if="node.isLateAnchor"
                      class="wb-early-role-tag"
                    >
                      {{ isZh ? '终局换代' : 'Endgame' }}
                    </span>
                  </div>

                  <div style="display: flex; align-items: baseline; justify-content: space-between; gap: 8px; width: 100%; margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--wb-border-subtle);">
                    <div class="tabular-nums" style="display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap;">
                      <template v-if="track.id === 'water'">
                        <span class="wb-mount-speed-val">{{ node.sprintSpeed }}</span>
                        <span class="wb-muted" style="font-size: 11px;">
                          {{
                            isZh
                              ? `水冲${node.swimSpeed ? ` · 游${node.swimSpeed}` : ''}${node.noWaterStaminaDrain ? ' · 不耗耐' : ''}`
                              : `swim dash${node.swimSpeed ? ` · ${node.swimSpeed} cruise` : ''}${node.noWaterStaminaDrain ? ' · ∞ sta' : ''}`
                          }}
                        </span>
                      </template>
                      <template v-else-if="track.id === 'glider'">
                        <span style="font-size: 12.5px; font-weight: 600; color: var(--wb-accent-soft);">
                          {{ isZh ? '滑翔伞替换' : 'Glider Swap' }}
                        </span>
                      </template>
                      <template v-else>
                        <span class="wb-mount-speed-val">{{ node.sprintSpeed }}</span>
                        <span class="wb-muted" style="font-size: 11px;">
                          {{ isZh ? `冲刺 · 耐${node.stamina}` : `sprint · ${node.stamina} sta` }}
                        </span>
                      </template>
                    </div>
                    <span
                      class="tabular-nums"
                      style="font-size: 11px; font-weight: 500;"
                      :style="
                        node.saddleLv == null || playerLevel >= node.saddleLv
                          ? 'color: var(--wb-emerald-soft);'
                          : 'color: var(--wb-gold-soft);'
                      "
                    >
                      {{
                        node.saddleLv == null
                          ? (isZh ? '在队生效' : 'Passive')
                          : playerLevel >= node.saddleLv
                            ? (isZh ? `鞍 Lv.${node.saddleLv} 已解锁` : `Saddle Lv.${node.saddleLv}`)
                            : (isZh ? `鞍 Lv.${node.saddleLv} (差${node.saddleLv - playerLevel}级)` : `Lv.${node.saddleLv} (-${node.saddleLv - playerLevel})`)
                      }}
                    </span>
                  </div>

                  <div style="font-size: 11.5px; color: var(--wb-text-soft); text-align: left; line-height: 1.45; margin-top: 6px; width: 100%;">
                    {{ isZh ? node.perkZh : node.perkEn }}
                  </div>
                  <div class="wb-muted" style="font-size: 11px; text-align: left; margin-top: auto; padding-top: 4px; width: 100%;">
                    {{ isZh ? node.obtainZh : node.obtainEn }}
                  </div>
                </button>
              </div>
            </section>
          </div>
        </template>
      </div>
    </template>

    <!-- ==================== TAB 1: 毕业战斗配队 + 独立刷材爆率体系 ==================== -->
    <template v-else-if="activeSubTab === 'teams'">
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <!-- 三体系并列切换条：人形帕鲁体系 | 帕鲁体系 | 刷材与爆率 -->
        <div class="wb-team-track-row" role="tablist" :aria-label="isZh ? '1.1 配队与刷材体系' : '1.1 team tracks'">
          <div
            v-for="grp in groupedTeamEvaluations"
            :key="grp.track"
            class="wb-team-track-group"
            :title="isZh ? grp.meta.desc : TEAM_TRACK_EN[grp.track].desc"
          >
            <span class="wb-team-track-label">{{ isZh ? grp.meta.label : TEAM_TRACK_EN[grp.track].label }}</span>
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
              <span>{{ isZh ? ev.team.shortLabel : (teamEn(ev.team.id)?.shortLabel ?? ev.team.shortLabel) }}</span>
              <span class="wb-team-pill-count tabular-nums">{{ ev.readySlots }}/{{ ev.totalSlots }}</span>
            </button>
          </div>

          <div class="wb-team-track-group" :title="isZh ? '属性击倒爆率双叠、解体/钓鱼/打捞/探矿实用工具宠（抓满 4★ 浓缩即可，无需洗 4 词条）' : 'Drop-rate multipliers & utility Pals (4★ condense only, no 4-passive breeding needed)'">
            <span class="wb-team-track-label">{{ isZh ? '刷材与工具' : 'Farming' }}</span>
            <button
              type="button"
              role="tab"
              class="wb-team-pill"
              :class="{ 'is-active': isFarmingTrackActive }"
              :aria-selected="isFarmingTrackActive"
              @click="selectedTeamId = FARMING_PANEL_ID"
            >
              <span>{{ isZh ? '爆率与特产工具' : 'Drops & Utility' }}</span>
              <span class="wb-team-pill-count tabular-nums">{{ ownedDropSpeciesCount.hit }}/{{ ownedDropSpeciesCount.total }}</span>
            </button>
          </div>
        </div>

        <!-- 独立体系三：属性爆率与刷材工具（抓满浓缩即可，绝不误导去洗 4 词条） -->
        <template v-if="isFarmingTrackActive">
          <section class="wb-card wb-team-hero">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap;">
              <div style="flex: 1; min-width: min(280px, 100%);">
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                  <strong style="font-size: 16px; color: var(--wb-text-strong);">{{ isZh ? '属性爆率双叠 & 实用刷材工具宠' : 'Drop-Rate Stacking & Utility Pals' }}</strong>
                  <span style="font-size: 12px; color: var(--wb-emerald-soft); font-weight: 500;">
                    {{ isZh ? '无需洗 4 词条 · 抓满 4★ 浓缩即毕业' : 'No 4-passive breeding · 4★ condense = done' }}
                  </span>
                </div>
                <p style="margin: 6px 0 0; font-size: 13px; color: var(--wb-text-soft); line-height: 1.55;">
                  <template v-if="isZh">刷材料和跑图工具宠只吃伙伴技倍率（由浓缩星级决定），<strong>不必浪费蛋糕洗 4 条毕业词条</strong>：野外抓满 116 只浓缩到 4★（或单只开技能）就能直接上岗；需要打什么属性的怪，按下面挑 1~2 只放进随身队即可。</template>
                  <template v-else>Farming and exploration Pals scale off Partner Skill condensation stars—<strong>don't waste cakes breeding 4 passives</strong>. Condense wild copies to 4★ and swap 1–2 matching drop boosters into your party for whatever element you're hunting.</template>
                </p>
              </div>
            </div>
            <div class="wb-team-hero-meta">
              <div class="wb-team-meta-box">
                <div class="wb-team-meta-label is-math">{{ isZh ? '异种双叠规则（+160%）' : 'Dual-Species Stacking (+160%)' }}</div>
                <div v-if="isZh">「不可叠加」仅限同名帕鲁重复。无属（暗巫猫+狱阎王）、火属（伊西斯+企丸王）、雷属（冥铠蝎+金铠蝎）属于不同物种，同时带满 4★ 可叠加至 <b>+160%</b> 掉落。</div>
                <div v-else>"Does not stack" only blocks duplicates of the same species. Katress + Blazehowl Noct (Neutral), Faleris Aqua + Penking Lux (Fire), and Menasting + Terra (Electric) stack up to <b>+160%</b> drops at 4★.</div>
              </div>
              <div class="wb-team-meta-box">
                <div class="wb-team-meta-label">{{ isZh ? '世界树 / 圣水刷法' : 'World Tree / Sacred Water Run' }}</div>
                <div v-if="isZh">喝抗毒/备好抗孢子手段进图，只按目标怪属性选对应爆率宠，其余位置留给跑图坐骑（空涡龙带「次元跳跃」顺便防树/矿消失）与清怪主力。</div>
                <div v-else>Use poison/spore resists when entering, slot only the drop boosters for your target element, and fill the rest with a fast mount (Dimensional Leap Jetragon) and clear DPS.</div>
              </div>
              <div class="wb-team-meta-box">
                <div class="wb-team-meta-label is-warn">{{ isZh ? '避坑提醒' : 'Common Mistake' }}</div>
                <div v-if="isZh">词条「慷慨就义 (+100%) / 奉献精神 (+50%)」只对<strong>被击倒或被解体的目标帕鲁本身</strong>生效，切勿花蛋糕洗到自己的出战工具宠上。</div>
                <div v-else>Drop passives like Generous (+100%) / Devotion (+50%) only apply to the <strong>defeated or butchered Pal itself</strong>—never breed them onto your active farmer.</div>
              </div>
            </div>
          </section>

          <!-- 九属性击倒掉落加成表 -->
          <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
              <strong style="font-size: 14px; color: var(--wb-text-strong);">{{ isZh ? '一、九属性击倒掉落加成（按目标怪物属性选带）' : '1. Kill-Drop Boosters by Target Element' }}</strong>
              <span class="wb-muted" style="font-size: 11.5px;">{{ isZh ? '点击帕鲁直接看图鉴栖息地与抓捕点' : 'Click any Pal for habitat & spawn locations' }}</span>
            </div>

            <div class="wb-drop-double-row">
              <div v-for="entry in doubleDropEntries" :key="entry.elementKey" class="wb-drop-pair-card">
                <span class="wb-drop-el-tag">
                  <img :src="getElementIcon(entry.elementKey)" :alt="isZh ? entry.elementLabelZh : (DROP_BOOST_EN[entry.elementKey]?.label ?? entry.elementLabelZh)" style="width: 14px; height: 14px;" />
                  <b>{{ isZh ? `${entry.elementLabelZh}属性怪` : `${DROP_BOOST_EN[entry.elementKey]?.label ?? entry.elementLabelZh} Mobs` }}</b>
                  <span class="wb-drop-pct">{{ isZh ? entry.boostLabelZh : (DROP_BOOST_EN[entry.elementKey]?.boost ?? entry.boostLabelZh) }}</span>
                </span>
                <div class="wb-drop-pals">
                  <button
                    v-for="sid in entry.speciesIds"
                    :key="sid"
                    type="button"
                    class="wb-drop-pal-chip"
                    @click="emit('open-codex', sid)"
                  >
                    <PalAvatar :species="speciesMap.get(sid)" :species-id="sid" :size="22" :lang="lang" />
                    <span>{{ formatSpeciesDisplayName(sid, speciesMap, lang) }}</span>
                    <span
                      v-if="bestOwnedPal(sid).best"
                      class="tabular-nums"
                      style="font-size: 10.5px; color: var(--wb-gold);"
                    >
                      {{ bestOwnedPal(sid).best!.condensationStar }}★
                    </span>
                    <span v-else class="wb-muted" style="font-size: 10.5px;">{{ isZh ? '未抓' : 'None' }}</span>
                  </button>
                </div>
                <span class="wb-muted" style="font-size: 11px;">{{ isZh ? entry.noteZh : (DROP_BOOST_EN[entry.elementKey]?.note ?? entry.noteZh) }}</span>
              </div>
            </div>

            <div class="wb-drop-single-row">
              <button
                v-for="entry in singleDropEntries"
                :key="entry.elementKey"
                type="button"
                class="wb-drop-single-chip"
                :title="isZh ? `${entry.elementLabelZh}属性掉落 ${entry.boostLabelZh} · ${entry.noteZh}（点击查看栖息地）` : `${DROP_BOOST_EN[entry.elementKey]?.label ?? entry.elementLabelZh} ${DROP_BOOST_EN[entry.elementKey]?.boost ?? ''} · ${DROP_BOOST_EN[entry.elementKey]?.note ?? ''}`"
                @click="emit('open-codex', entry.speciesIds[0])"
              >
                <img :src="getElementIcon(entry.elementKey)" :alt="isZh ? entry.elementLabelZh : (DROP_BOOST_EN[entry.elementKey]?.label ?? entry.elementLabelZh)" style="width: 13px; height: 13px;" />
                <span class="wb-muted">{{ isZh ? entry.elementLabelZh : (DROP_BOOST_EN[entry.elementKey]?.label ?? entry.elementLabelZh) }}</span>
                <PalAvatar :species="speciesMap.get(entry.speciesIds[0])" :species-id="entry.speciesIds[0]" :size="18" :lang="lang" />
                <strong>{{ formatSpeciesDisplayName(entry.speciesIds[0], speciesMap, lang) }}</strong>
                <span class="wb-drop-pct-mini">{{ isZh ? entry.boostLabelZh : (DROP_BOOST_EN[entry.elementKey]?.boost ?? entry.boostLabelZh) }}</span>
                <span
                  v-if="bestOwnedPal(entry.speciesIds[0]).best"
                  class="tabular-nums"
                  style="font-size: 10.5px; color: var(--wb-gold);"
                >
                  {{ bestOwnedPal(entry.speciesIds[0]).best!.condensationStar }}★
                </span>
                <span v-else class="wb-muted" style="font-size: 10.5px;">
                  {{ isZh ? '未抓' : 'Missing' }}
                </span>
              </button>
            </div>
          </section>

          <!-- 特产 / 打捞 / 探索单宠工具 -->
          <section class="wb-card" style="display: flex; flex-direction: column; gap: 14px;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
              <strong style="font-size: 14px; color: var(--wb-text-strong);">{{ isZh ? '二、高价值刷材与跑图实用工具宠（按需单带）' : '2. High-Value Utility & Gathering Pals' }}</strong>
              <span class="wb-muted" style="font-size: 11.5px;">{{ isZh ? '按存档最高浓缩星级对照' : 'Synced with your highest owned stars' }}</span>
            </div>

            <div v-for="grp in farmingUtilityGroups" :key="grp.category" style="display: flex; flex-direction: column; gap: 8px;">
              <div class="wb-muted" style="font-size: 12px; font-weight: 600;">{{ isZh ? grp.category : (FARMING_CAT_EN[grp.category] ?? grp.category) }}</div>
              <div class="wb-card-grid-3">
                <article
                  v-for="item in grp.items"
                  :key="item.speciesId"
                  class="wb-card wb-utility-card"
                >
                  <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
                    <div style="display: flex; align-items: center; gap: 9px; min-width: 0;">
                      <PalAvatar :species="speciesMap.get(item.speciesId)" :species-id="item.speciesId" :size="38" :lang="lang" />
                      <div style="min-width: 0;">
                        <span class="wb-pal-name-row">
                          <PalElementIcons :elements="speciesMap.get(item.speciesId)?.elements" :size="13" :lang="lang" />
                          <strong style="font-size: 13.5px; color: var(--wb-text-strong);">
                            {{ formatSpeciesDisplayName(item.speciesId, speciesMap, lang) }}
                          </strong>
                        </span>
                        <div class="wb-muted tabular-nums" style="font-size: 11px; margin-top: 2px;">
                          <template v-if="bestOwnedPal(item.speciesId).best">
                            {{ isZh ? `已有 ${bestOwnedPal(item.speciesId).count} 只 · 最高 ` : `${bestOwnedPal(item.speciesId).count} owned · best ` }}
                            <span style="color: var(--wb-gold);">
                              {{ '★'.repeat(bestOwnedPal(item.speciesId).best!.condensationStar) }}{{ '☆'.repeat(4 - bestOwnedPal(item.speciesId).best!.condensationStar) }}
                            </span>
                          </template>
                          <template v-else>{{ isZh ? '仓库暂未捕获' : 'Not owned' }}</template>
                        </div>
                      </div>
                    </div>
                    <n-tag size="tiny" :bordered="false" style="background: var(--wb-accent-bg); color: var(--wb-accent-soft); flex-shrink: 0;">
                      {{ isZh ? item.roleTagZh : (FARMING_UTILITY_EN[item.speciesId]?.roleTag ?? item.roleTagZh) }}
                    </n-tag>
                  </div>

                  <p class="wb-muted" style="margin: 8px 0 0; font-size: 11.5px; line-height: 1.5;">
                    {{ isZh ? item.effectZh : (FARMING_UTILITY_EN[item.speciesId]?.effect ?? item.effectZh) }}
                  </p>

                  <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 10px; padding-top: 8px; border-top: 1px solid var(--wb-border);">
                    <span style="font-size: 11px; color: var(--wb-emerald-soft);">{{ isZh ? item.investmentZh : (FARMING_INVEST_EN[item.investmentZh] ?? item.investmentZh) }}</span>
                    <div style="display: flex; gap: 4px;">
                      <n-button
                        v-if="bestOwnedPal(item.speciesId).best"
                        size="tiny"
                        quaternary
                        type="info"
                        @click="emit('locate-pal', bestOwnedPal(item.speciesId).best!)"
                      >
                        {{ isZh ? '定位' : 'Locate' }}
                      </n-button>
                      <n-button size="tiny" secondary @click="emit('open-codex', item.speciesId)">
                        <template #icon><Compass :size="12" /></template>
                        {{ isZh ? '栖息地 / 图鉴' : 'Habitat / Codex' }}
                      </n-button>
                    </div>
                  </div>
                </article>
              </div>
            </div>
          </section>
        </template>

        <!-- 6 套纯粹战斗配队视图（不再在底部拼接无关掉落条） -->
        <template v-else-if="activeTeamEval">
          <section class="wb-card wb-team-hero">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap;">
              <div style="flex: 1; min-width: min(280px, 100%);">
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                  <strong style="font-size: 16px; color: var(--wb-text-strong);">{{ isZh ? activeTeamEval.team.title : (teamEn(activeTeamEval.team.id)?.title ?? activeTeamEval.team.title) }}</strong>
                  <span
                    class="wb-lv-pill tabular-nums"
                    :style="
                      playerLevel >= getTeamStageBadge(activeTeamEval.team.id).minLv
                        ? { color: 'var(--wb-emerald-soft)', background: 'var(--wb-emerald-bg)', borderColor: 'var(--wb-emerald-border)' }
                        : { color: 'var(--wb-gold-soft)', background: 'var(--wb-gold-bg)', borderColor: 'var(--wb-gold-border)' }
                    "
                  >
                    {{ isZh ? getTeamStageBadge(activeTeamEval.team.id).zh : getTeamStageBadge(activeTeamEval.team.id).en }}
                  </span>
                </div>
                <div class="wb-inline-metrics" style="margin-top: 5px; font-size: 12px;">
                  <span>{{ isZh ? activeTeamEval.team.archetypeTag : (teamEn(activeTeamEval.team.id)?.archetypeTag ?? activeTeamEval.team.archetypeTag) }}</span>
                  <span class="wb-sep">·</span>
                  <span>{{ activeTeamEval.team.requireUniqueSpecies ? (isZh ? '5 异种' : '5 Unique') : (isZh ? '允许同种叠加' : 'Duplicates OK') }}</span>
                  <span class="wb-sep">·</span>
                  <span style="color: var(--wb-gold-soft);">{{ isZh ? activeTeamEval.team.mathTag : (teamEn(activeTeamEval.team.id)?.mathTag ?? activeTeamEval.team.mathTag) }}</span>
                </div>
                <p style="margin: 6px 0 0; font-size: 13px; color: var(--wb-text-soft); line-height: 1.55;">
                  {{ isZh ? activeTeamEval.team.summaryZh : (teamEn(activeTeamEval.team.id)?.summary ?? activeTeamEval.team.summaryZh) }}
                </p>
                <div
                  v-if="playerLevel < getTeamStageBadge(activeTeamEval.team.id).minLv"
                  style="margin-top: 6px; font-size: 11.5px; color: var(--wb-gold-soft);"
                >
                  {{
                    isZh
                      ? `当前参考等级 Lv.${playerLevel}，该套属后期成型目标；当下推进可切「高难塔主/备战」体检适级高塔。`
                      : `At Lv.${playerLevel}, this is a late-game target comp. Audit on-level Towers in Boss Prep.`
                  }}
                </div>
              </div>

              <div style="min-width: 196px; display: flex; flex-direction: column; gap: 5px;">
                <div style="display: flex; justify-content: space-between; align-items: baseline; font-size: 12px;">
                  <span class="wb-muted">{{ isZh ? '存档凑齐度' : 'Save Readiness' }}</span>
                  <b
                    class="tabular-nums"
                    :style="{
                      fontSize: '15px',
                      color: activeTeamEval.readySlots === activeTeamEval.totalSlots ? 'var(--wb-emerald)' : 'var(--wb-text-strong)',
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
                  {{ isZh
                    ? `核心 ${activeTeamEval.coreReady}/${activeTeamEval.coreSlots} · 灵活 ${activeTeamEval.flexSlotCount} 槽 · 满 4★ ${activeTeamEval.fourStarSlots}/${activeTeamEval.totalSlots}`
                    : `Core ${activeTeamEval.coreReady}/${activeTeamEval.coreSlots} · Flex ${activeTeamEval.flexSlotCount} · 4★ ${activeTeamEval.fourStarSlots}/${activeTeamEval.totalSlots}` }}
                </span>
              </div>
            </div>

            <div style="display: flex; justify-content: flex-end; margin-top: 8px;">
              <button
                type="button"
                class="wb-link-subtle"
                style="display: inline-flex; align-items: center; gap: 4px;"
                @click="showTeamMetaNotes = !showTeamMetaNotes"
              >
                <span>{{ showTeamMetaNotes ? (isZh ? '收起乘区、循环与避坑细节' : 'Hide multiplier, rotation & caveat notes') : (isZh ? '展开乘区测算、实战循环与平替避坑' : 'Show multiplier, rotation & caveat notes') }}</span>
                <component :is="showTeamMetaNotes ? ChevronUp : ChevronDown" :size="13" />
              </button>
            </div>

            <div v-if="showTeamMetaNotes" class="wb-team-hero-meta">
              <div class="wb-team-meta-box">
                <div class="wb-team-meta-label is-math">{{ isZh ? '强度与乘区测算' : 'Multiplier Breakdown' }}</div>
                <div>{{ isZh ? activeTeamEval.team.mathSummaryZh : (teamEn(activeTeamEval.team.id)?.mathSummary ?? activeTeamEval.team.mathSummaryZh) }}</div>
              </div>
              <div class="wb-team-meta-box">
                <div class="wb-team-meta-label">{{ isZh ? '实战循环' : 'Combat Rotation' }}</div>
                <div>{{ isZh ? activeTeamEval.team.rotationZh : (teamEn(activeTeamEval.team.id)?.rotation ?? activeTeamEval.team.rotationZh) }}</div>
              </div>
              <div class="wb-team-meta-box">
                <div class="wb-team-meta-label is-warn">{{ isZh ? '平替与避坑' : 'Substitutes & Pitfalls' }}</div>
                <div>{{ isZh ? activeTeamEval.team.caveatZh : (teamEn(activeTeamEval.team.id)?.caveat ?? activeTeamEval.team.caveatZh) }}</div>
              </div>
            </div>
          </section>

          <!-- 5 帕协同槽位网格 -->
          <div class="wb-team-grid">
            <article
              v-for="slot in activeTeamEval.slots"
              :key="`${activeTeamEval.team.id}-${slot.index}`"
              class="wb-card wb-team-card"
              :class="{ 'is-owned': Boolean(slot.assignedPal), 'is-flex': slot.isFlex }"
            >
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                <span class="wb-muted tabular-nums" style="font-size: 11.5px; font-weight: 600; display: inline-flex; align-items: center; gap: 5px; min-width: 0;">
                  <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                    {{ slot.index + 1 }} · {{ isZh ? slot.member.roleLabel : (teamEn(activeTeamEval.team.id)?.members[slot.index]?.roleLabel ?? slot.member.roleLabel) }}
                  </span>
                </span>
                <span v-if="slot.isFlex" style="display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0;">
                  <span
                    style="display: inline-flex; align-items: center; gap: 4px; font-size: 11px;"
                    :style="{ color: slot.assignedPal ? 'var(--wb-emerald)' : 'var(--wb-muted)' }"
                  >
                    <span class="wb-status-dot" :class="slot.assignedPal ? 'is-ok' : 'is-idle'" />
                    {{ slot.assignedPal ? (isZh ? '已有' : 'Owned') : (isZh ? '未抓' : 'Miss') }}
                  </span>
                  <span class="wb-slot-badge is-flex">
                    {{ isZh ? `灵活 ${slot.flexOptions.length}选1` : `Flex (${slot.flexOptions.length})` }}
                  </span>
                </span>
                <span
                  v-else
                  style="display: inline-flex; align-items: center; gap: 4px; font-size: 11px; flex-shrink: 0;"
                  :style="{ color: slot.assignedPal ? 'var(--wb-emerald)' : 'var(--wb-muted)' }"
                >
                  <span class="wb-status-dot" :class="slot.assignedPal ? 'is-ok' : 'is-idle'" />
                  {{ slot.assignedPal ? (isZh ? '已拥有' : 'Owned') : (isZh ? '待获取' : 'Missing') }}
                </span>
              </div>

              <div
                role="button"
                tabindex="0"
                style="display: flex; align-items: center; gap: 10px; cursor: pointer; border-radius: 8px; padding: 3px 4px; margin: -3px -4px; transition: background 0.14s ease;"
                :title="isZh ? '点击原地查看图鉴、掉落与栖息地' : 'Click to preview stats, drops & habitat in place'"
                @click="emit('open-codex', slot.activeSpeciesId)"
                @keydown.enter.prevent="emit('open-codex', slot.activeSpeciesId)"
                @keydown.space.prevent="emit('open-codex', slot.activeSpeciesId)"
              >
                <PalAvatar :species="slot.species" :species-id="slot.activeSpeciesId" :size="44" :lang="lang" />
                <div style="flex: 1; min-width: 0;">
                  <span class="wb-pal-name-row">
                    <PalElementIcons :elements="slot.species?.elements" :size="14" :lang="lang" />
                    <strong style="font-size: 14px; color: var(--wb-text-strong); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                      {{ formatSpeciesDisplayName(slot.activeSpeciesId, speciesMap, lang) }}
                    </strong>
                  </span>
                  <div class="wb-muted tabular-nums" style="font-size: 11px; margin-top: 2px;">
                    <template v-if="slot.assignedPal">
                      Lv.{{ slot.assignedPal.level }} ·
                      <span style="color: var(--wb-gold);">
                        {{ '★'.repeat(slot.assignedPal.condensationStar) }}{{ '☆'.repeat(4 - slot.assignedPal.condensationStar) }}
                      </span>
                      <template v-if="slot.totalOwnedOfSpecies > 1"> · {{ isZh ? `库${slot.totalOwnedOfSpecies}` : `×${slot.totalOwnedOfSpecies}` }}</template>
                    </template>
                    <template v-else>
                      {{ isZh ? `建议 ${slot.mustCondenseStar}★ · 库${slot.totalOwnedOfSpecies}` : `Rec ${slot.mustCondenseStar}★ · ×${slot.totalOwnedOfSpecies}` }}
                    </template>
                  </div>
                </div>
              </div>

              <p style="margin: 0; font-size: 11.5px; color: var(--wb-muted); line-height: 1.5;">
                {{
                  isZh
                    ? slot.activeWhyZh
                    : (teamEn(activeTeamEval.team.id)?.members[slot.index]?.flexOptions?.[slot.activeSpeciesId]?.why
                        ?? teamEn(activeTeamEval.team.id)?.members[slot.index]?.why
                        ?? slot.activeWhyZh)
                }}
              </p>

              <div style="display: flex; flex-direction: column; gap: 5px;">
                <span class="wb-muted" style="font-size: 11px;">{{ isZh ? '推荐词条' : 'Passives' }}</span>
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
                    {{ slot.member.isBacklineSlot ? (isZh ? '可选主动技（后台位）' : 'Optional Skills (Backline)') : (isZh ? '推荐主动技' : 'Active Skills') }}
                  </span>
                  <span class="wb-muted" style="font-size: 10px;">
                    <template v-if="isZh"><b style="color: var(--wb-gold-soft);">专</b>专属 · <b style="color: var(--wb-emerald);">果</b>果实</template>
                    <template v-else><b style="color: var(--wb-gold-soft);">Uniq</b> · <b style="color: var(--wb-emerald);">Fruit</b></template>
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
                      <div style="font-weight: 600; color: var(--wb-text-strong);">
                        {{ formatActiveSkillName(skId) }}
                        <span v-if="activeSkillMap.get(skId)" style="color: var(--wb-muted); font-weight: 400;">
                          · P{{ activeSkillMap.get(skId)!.power }} / CT {{ activeSkillMap.get(skId)!.cooldown }}s
                        </span>
                      </div>
                      <div style="color: var(--wb-accent-soft); margin-top: 2px;">{{ skillSourceTag(skId).label }}</div>
                      <div v-if="getSkillMetaVerdict(skId)" style="color: var(--wb-text-soft); margin-top: 3px;">
                        {{ getSkillMetaVerdict(skId) }}
                      </div>
                    </div>
                  </n-tooltip>
                </div>
              </div>

              <div v-if="slot.isFlex" class="wb-flex-box">
                <div class="wb-flex-head">
                  <span>{{ isZh ? (slot.member.flexTitle || '可选替补') : (teamEn(activeTeamEval.team.id)?.members[slot.index]?.flexTitle ?? 'Flex Swap') }}</span>
                  <span class="wb-muted">{{ isZh ? '点选切换' : 'Click' }}</span>
                </div>
                <div class="wb-flex-strip">
                  <button
                    v-for="opt in slot.flexOptions"
                    :key="opt.speciesId"
                    type="button"
                    class="wb-flex-chip"
                    :class="{ 'is-active': slot.activeSpeciesId === opt.speciesId }"
                    :title="`${formatSpeciesDisplayName(opt.speciesId, speciesMap, lang)}: ${isZh ? opt.whyZh : (teamEn(activeTeamEval.team.id)?.members[slot.index]?.flexOptions?.[opt.speciesId]?.why ?? opt.whyZh)}`"
                    @click="selectFlexOption(slot.flexKey, opt.speciesId)"
                  >
                    <PalAvatar :species="opt.species" :species-id="opt.speciesId" :size="18" :lang="lang" />
                    <span>{{ isZh ? opt.tagZh : (teamEn(activeTeamEval.team.id)?.members[slot.index]?.flexOptions?.[opt.speciesId]?.tag ?? opt.tagZh) }}</span>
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
                  {{ isZh ? '定位' : 'Locate' }}
                </n-button>
                <n-button
                  v-else
                  size="tiny"
                  quaternary
                  @click="emit('lookup-species', slot.activeSpeciesId)"
                >
                  {{ isZh ? '配方' : 'Formula' }}
                </n-button>
                <div style="display: flex; gap: 4px; margin-left: auto;">
                  <n-button
                    v-if="slot.assignedPal"
                    size="tiny"
                    quaternary
                    @click="emit('lookup-species', slot.activeSpeciesId)"
                  >
                    {{ isZh ? '配方' : 'Formula' }}
                  </n-button>
                  <n-button
                    size="tiny"
                    quaternary
                    type="primary"
                    @click="emit('breed-with-passives', { speciesId: slot.activeSpeciesId, passiveIds: slot.activePassiveIds })"
                  >
                    {{ isZh ? '按此配种' : 'Breed' }}
                  </n-button>
                </div>
              </div>
            </article>
          </div>

          <!-- 轻量一行引导：完整技能果实获取 & 陷阱榜已归位百科图鉴 -->
          <div class="wb-inline-guide-bar">
            <span class="wb-muted" style="font-size: 12px;">
              <template v-if="isZh">主动技已过滤陷阱技 · 查看 <b style="color: var(--wb-emerald-soft);">技能果实农园突变</b> 与 <b style="color: var(--wb-danger);">陷阱榜</b></template>
              <template v-else>Trap skills filtered out · Browse <b style="color: var(--wb-emerald-soft);">Fruit Orchard mutations</b> &amp; <b style="color: var(--wb-danger);">Trap Skills</b></template>
            </span>
            <n-button size="tiny" quaternary type="info" @click="emit('open-skill-guide')">
              {{ isZh ? '前往「主动技能与果实」查看' : 'Open Active Skills & Fruits' }}
              <template #icon><ArrowRight :size="12" /></template>
            </n-button>
          </div>
        </template>
      </div>
    </template>

    <!-- ==================== TAB 2: 三大战场分级备战体检（高难塔主 | 石板团本 | 世界树与【霸】） ==================== -->
    <template v-else-if="activeSubTab === 'supreme'">
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <!-- 1. 三大战场分类切换 + Boss 选择器 -->
        <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
          <div class="wb-battle-cat-bar" role="tablist" :aria-label="isZh ? '终局战场分类' : 'Endgame battlegrounds'">
            <button
              v-for="cat in (['world_endgame', 'tower_hard', 'raid_slab'] as EndgameBattleCategory[])"
              :key="cat"
              type="button"
              role="tab"
              class="wb-battle-cat-btn"
              :class="{ 'is-active': selectedBattleCategory === cat }"
              :aria-selected="selectedBattleCategory === cat"
              @click="selectBattleCategory(cat)"
            >
              <span class="wb-battle-cat-head">
                <component :is="cat === 'raid_slab' ? Users : Swords" :size="14" />
                <strong>{{ isZh ? ENDGAME_CATEGORY_META[cat].labelZh : ENDGAME_CAT_EN[cat].label }}</strong>
                <span class="wb-battle-cat-count tabular-nums">
                  {{ ENDGAME_BOSS_CATALOG.filter((b) => b.category === cat).length }}
                </span>
              </span>
              <span class="wb-battle-cat-sub">{{ isZh ? ENDGAME_CATEGORY_META[cat].modeTagZh : ENDGAME_CAT_EN[cat].modeTag }}</span>
            </button>
          </div>

          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
            <div class="wb-muted" style="font-size: 12px; line-height: 1.5;">
              {{ isZh ? ENDGAME_CATEGORY_META[selectedBattleCategory].descZh : ENDGAME_CAT_EN[selectedBattleCategory].desc }}
            </div>
            <div style="display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0;">
              <span
                v-if="isViewingRecommendedBoss"
                class="wb-lv-pill tabular-nums"
                style="color: var(--wb-accent-soft); background: var(--wb-accent-bg); border-color: var(--wb-accent-border);"
              >
                {{ isZh ? recommendedBossTarget.reasonZh : recommendedBossTarget.reasonEn }}
              </span>
              <n-button v-else size="tiny" secondary type="primary" @click="applyRecommendedBoss">
                {{ isZh ? `定位 Lv.${playerLevel} 推荐目标` : `Auto-Pick for Lv.${playerLevel}` }}
              </n-button>
            </div>
          </div>

          <!-- Boss 头像芯片列表（带 1.1 等级跨度与适级/已破状态） -->
          <div style="display: flex; flex-wrap: wrap; gap: 7px;">
            <button
              v-for="boss in categoryBosses"
              :key="boss.id"
              type="button"
              class="wb-layer-chip wb-boss-pick-chip"
              :class="{ 'is-active': activeEndgameBoss.id === boss.id }"
              @click="selectEndgameBoss(boss.id)"
            >
              <PalAvatar :species="speciesMap.get(boss.bossSpeciesId)" :species-id="boss.bossSpeciesId" :size="22" :show-element="false" :lang="lang" />
              <span style="font-weight: 600;">{{ isZh ? boss.shortNameZh : (bossEn(boss.id)?.shortName ?? boss.shortNameZh) }}</span>
              <span class="wb-muted tabular-nums" style="font-size: 10.5px;">
                {{ getBossChipMeta(boss).lvSpan }}
              </span>
              <span
                v-if="getBossChipMeta(boss).normalCleared"
                class="wb-lv-pill"
                style="padding: 0 5px; font-size: 10px; color: var(--wb-emerald-soft); background: var(--wb-emerald-bg); border-color: var(--wb-emerald-border);"
              >
                {{ isZh ? '普通已破' : 'Cleared' }}
              </span>
              <span
                v-else
                class="wb-lv-pill"
                style="padding: 0 5px; font-size: 10px;"
                :style="{
                  color: getBossChipMeta(boss).assess.color,
                  background: getBossChipMeta(boss).assess.bg,
                  borderColor: getBossChipMeta(boss).assess.border,
                }"
              >
                {{ isZh ? getBossChipMeta(boss).assess.shortZh : getBossChipMeta(boss).assess.shortEn }}
              </span>
            </button>
          </div>
        </section>

        <!-- 2. 当前 Boss 档案 + 难度梯度切换（明确区分普通 vs 高难 Lv.100 vs 【霸】Lv.80/120 vs 【极】91%减伤） -->
        <section class="wb-card wb-endgame-brief">
          <div class="wb-endgame-brief-top">
            <div style="display: flex; align-items: center; gap: 12px; flex: 1; min-width: min(280px, 100%);">
              <PalAvatar :species="speciesMap.get(endgameReport.boss.bossSpeciesId)" :species-id="endgameReport.boss.bossSpeciesId" :size="56" :lang="lang" />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                  <strong style="font-size: 16px; color: var(--wb-text-strong);">
                    {{
                      isZh
                        ? (endgameReport.boss.category === 'tower_hard' && endgameReport.tier.key === 'normal'
                          ? endgameReport.boss.fullNameZh.replace(/^高难\s*[·・]\s*/, '普通 · ')
                          : endgameReport.boss.fullNameZh)
                        : (endgameReport.boss.category === 'tower_hard' && endgameReport.tier.key === 'normal'
                          ? (bossEn(endgameReport.boss.id)?.fullName ?? endgameReport.boss.fullNameZh).replace(/^Hard\s*[·・:]\s*/i, 'Normal · ')
                          : (bossEn(endgameReport.boss.id)?.fullName ?? endgameReport.boss.fullNameZh))
                    }}
                  </strong>
                  <span
                    class="wb-lv-pill tabular-nums"
                    :style="{
                      color: activeBossLevelAssessment.color,
                      background: activeBossLevelAssessment.bg,
                      borderColor: activeBossLevelAssessment.border,
                    }"
                  >
                    {{
                      isZh
                        ? `你 Lv.${playerLevel} · ${activeBossLevelAssessment.labelZh}`
                        : `You Lv.${playerLevel} · ${activeBossLevelAssessment.labelEn}`
                    }}
                  </span>
                </div>

                <!-- 收口为清爽的单行中性数值指标（去彩色胶囊堆叠） -->
                <div class="wb-inline-metrics tabular-nums" style="margin-top: 5px; font-size: 12px;">
                  <span><b>Lv.{{ endgameReport.tier.bossLevel }}</b></span>
                  <span class="wb-sep">·</span>
                  <span>{{ isZh ? '单人 HP ' : 'Solo HP ' }}<b style="color: var(--wb-gold-soft);">{{ isZh ? endgameReport.tier.hpLabelZh : (tierEn(endgameReport.boss.id, endgameReport.tier.key)?.hpLabel ?? endgameReport.tier.hpLabelZh) }}</b></span>
                  <template v-if="endgameReport.tier.damageReductionPct !== undefined && endgameReport.tier.damageReductionPct > 0">
                    <span class="wb-sep">·</span>
                    <span style="color: var(--wb-danger);">
                      {{ isZh
                        ? `减伤 ${endgameReport.tier.damageReductionPct}%${activeEffectiveHpLabel ? ` (等效 ${activeEffectiveHpLabel})` : ''} · 攻 ${endgameReport.tier.attackMultPct}%`
                        : `DR ${endgameReport.tier.damageReductionPct}%${activeEffectiveHpLabel ? ` (eHP ${activeEffectiveHpLabel})` : ''} · ATK ${endgameReport.tier.attackMultPct}%` }}
                    </span>
                  </template>
                  <template v-if="endgameReport.mode === 'dual_arena'">
                    <span class="wb-sep">·</span>
                    <span style="color: var(--wb-accent-soft);">{{ isZh ? '双轨：终端 15 帕 + 随身 5 帕' : 'Dual: 15-Pal Box + 5-Pal Party' }}</span>
                  </template>
                </div>

                <!-- 属性与二阶段切换 -->
                <div style="display: flex; align-items: center; gap: 7px; flex-wrap: wrap; margin-top: 7px;">
                  <span class="wb-muted" style="font-size: 11.5px;">{{ endgameReport.boss.phase2Elements ? (isZh ? '一阶：' : 'P1:') : (isZh ? '属性：' : 'Type:') }}</span>
                  <span v-for="el in endgameReport.boss.bossElements" :key="`b1-${el}`" class="wb-el-chip">
                    <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
                    {{ getElementLabel(el, lang) }}
                  </span>
                  <span v-if="endgameReport.boss.bossElements.length === 0" class="wb-el-chip">
                    {{ isZh ? '无元素' : 'Typeless' }}
                  </span>
                  <ArrowRight :size="12" style="color: var(--wb-accent-soft);" />
                  <template v-if="endgameReport.boss.counterElements.length > 0">
                    <span style="font-size: 11.5px; color: var(--wb-emerald-soft); font-weight: 600;">{{ isZh ? '弱' : 'Weak' }}</span>
                    <span v-for="el in endgameReport.boss.counterElements" :key="`c1-${el}`" class="wb-el-chip is-counter">
                      <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
                      {{ getElementLabel(el, lang) }}
                    </span>
                  </template>
                  <span v-else class="wb-el-chip">
                    {{ isZh ? '无属性弱点' : 'No Weakness' }}
                  </span>

                  <template v-if="endgameReport.boss.phase2Elements && endgameReport.boss.phase2CounterElements">
                    <span class="wb-sep" style="margin: 0 2px;">|</span>
                    <span class="wb-muted" style="font-size: 11.5px;">{{ isZh ? '二阶转：' : 'P2:' }}</span>
                    <span v-for="el in endgameReport.boss.phase2Elements" :key="`b2-${el}`" class="wb-el-chip">
                      <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
                      {{ getElementLabel(el, lang) }}
                    </span>
                    <ArrowRight :size="12" style="color: var(--wb-gold-soft);" />
                    <span v-for="el in endgameReport.boss.phase2CounterElements" :key="`c2-${el}`" class="wb-el-chip is-counter">
                      <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
                      {{ getElementLabel(el, lang) }}
                    </span>
                  </template>
                </div>
              </div>
            </div>

            <!-- 难度档位切换器（多难度 Boss 清晰对比普通 vs 高难 vs 【霸】/【极】） -->
            <div v-if="endgameReport.boss.tiers.length > 1" class="wb-tier-switch" role="tablist" :aria-label="isZh ? 'Boss 难度梯度' : 'Boss tiers'">
              <button
                v-for="t in endgameReport.boss.tiers"
                :key="t.key"
                type="button"
                role="tab"
                class="wb-tier-btn"
                :class="{
                  'is-active': endgameReport.tier.key === t.key,
                  'is-extreme': t.key === 'supreme' || t.key === 'ultra' || (t.key === 'hard' && t.bossLevel >= 100),
                }"
                :aria-selected="endgameReport.tier.key === t.key"
                @click="selectedTierKey = t.key; userPickedComp = false"
              >
                <span style="font-weight: 700;">{{ isZh ? t.labelZh : (tierEn(endgameReport.boss.id, t.key)?.label ?? t.labelZh) }}</span>
                <span class="wb-tier-btn-sub tabular-nums">Lv.{{ t.bossLevel }} · {{ isZh ? t.hpLabelZh : (tierEn(endgameReport.boss.id, t.key)?.hpLabel ?? t.hpLabelZh) }}</span>
              </button>
            </div>
          </div>

          <!-- 诚实的阶段定位与实档诊断结论（第一焦点），机制/联机倍率/外部门槛按需展开释放首屏 -->
          <div class="wb-endgame-verdict-strip" :class="`is-${endgameReport.verdictLevel}`">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
              <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <n-tag size="small" :bordered="false" :type="verdictTagType(endgameReport.verdictLevel)">
                  <template #icon>
                    <component :is="endgameReport.verdictLevel === 'ready' ? CheckCircle2 : ShieldAlert" :size="13" />
                  </template>
                  {{ activeVerdictDisplay.label }}
                </n-tag>
                <span style="font-size: 12.5px; color: var(--wb-text-strong);">{{ activeVerdictDisplay.detail }}</span>
              </div>
              <button
                type="button"
                class="wb-link-subtle"
                style="display: inline-flex; align-items: center; gap: 4px; flex-shrink: 0;"
                @click="showBossMechanics = !showBossMechanics"
              >
                <span>{{ showBossMechanics ? (isZh ? '收起机制与外部门槛' : 'Hide mechanics & checklist') : (isZh ? '展开机制、联机倍率与外部门槛' : 'Mechanics, Co-op & Checklist') }}</span>
                <component :is="showBossMechanics ? ChevronUp : ChevronDown" :size="13" />
              </button>
            </div>

            <div v-if="showBossMechanics" class="wb-muted" style="font-size: 12px; line-height: 1.55; margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--wb-divider); display: flex; flex-direction: column; gap: 5px;">
              <div v-if="activeCoopScaleNote" class="tabular-nums" style="color: var(--wb-sky-soft);">
                <strong>{{ isZh ? '实机联机倍率：' : 'Co-op Scaling: ' }}</strong>{{ activeCoopScaleNote }}
              </div>
              <div><strong style="color: var(--wb-gold-soft);">{{ isZh ? '难度梯度说明：' : 'Tier Note: ' }}</strong>{{ isZh ? endgameReport.tier.stageVerdictZh : (tierEn(endgameReport.boss.id, endgameReport.tier.key)?.stageVerdict ?? endgameReport.tier.stageVerdictZh) }}</div>
              <div><strong style="color: var(--wb-text-soft);">{{ isZh ? '实战机制：' : 'Mechanics: ' }}</strong>{{ isZh ? endgameReport.tier.mechanicsZh : (tierEn(endgameReport.boss.id, endgameReport.tier.key)?.mechanics ?? endgameReport.tier.mechanicsZh) }}</div>
              <div class="wb-external-check-bar" style="margin-top: 4px;">
                <span class="wb-external-check-label">{{ isZh ? '实战外部门槛（游戏内自核）' : 'In-Game Checklist (Verify Manually)' }}</span>
                <ul class="wb-external-check-list">
                  <li v-for="(item, idx) in activeExternalChecklist" :key="idx">{{ item }}</li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        <!-- 3A. 竞技场 / 石板 15 帕轮换军团审计（raid_army 单轨 & dual_arena 轨道一） -->
        <template v-if="activeArmyTrack">
          <div
            v-if="endgameReport.mode === 'dual_arena'"
            style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 2px 2px 0;"
          >
            <strong style="font-size: 14px; color: var(--wb-text-strong); display: inline-flex; align-items: center; gap: 6px;">
              <Users :size="15" style="color: var(--wb-accent-soft);" />
              {{ isZh ? '轨道一 · 竞技场帕鲁终端 15 帕轮换军团（主 DPS & 破盾替补）' : 'Track 1 · Arena Palbox 15-Pal Rotating Army (Main DPS & Breakers)' }}
            </strong>
            <span class="wb-muted" style="font-size: 11.5px;">
              {{ isZh ? '高压终端站桩首选「金刚之躯+鬼神+不死之身」防团灭，技能吃启示录/沙尘暴/缠根牢狱/光之雨' : 'Prefer Diamond Body + Demon God + Immortal to avoid wipes; equip Apocalypse / Sand Twister / Circle Vine / Light Rain' }}
            </span>
          </div>

          <!-- 15 帕军团梯队总览 + 推荐量产军团物种 -->
          <section class="wb-card" style="display: flex; flex-direction: column; gap: 11px;">
            <div class="wb-raid-summary-row">
              <div class="wb-raid-kpi">
                <span class="wb-muted" style="font-size: 11.5px;">{{ isZh ? '首发达标主力' : 'Starters Ready' }}</span>
                <strong class="tabular-nums" style="font-size: 18px; color: var(--wb-emerald);">
                  {{ activeArmyTrack.readyCount }} / {{ activeArmyTrack.targetRosterSize }}
                </strong>
              </div>
              <div class="wb-raid-kpi">
                <span class="wb-muted" style="font-size: 11.5px;">{{ isZh ? '半成品（待拉星/级）' : 'Partial (Need ★/Lv)' }}</span>
                <strong class="tabular-nums" style="font-size: 18px; color: var(--wb-gold-soft);">{{ activeArmyTrack.partialCount }}</strong>
              </div>
              <div class="wb-raid-kpi">
                <span class="wb-muted" style="font-size: 11.5px;">{{ isZh ? '需重练/未克制' : 'Weak / Off-Element' }}</span>
                <strong class="tabular-nums" style="font-size: 18px; color: var(--wb-danger);">{{ activeArmyTrack.weakCount }}</strong>
              </div>
              <div class="wb-raid-kpi">
                <span class="wb-muted" style="font-size: 11.5px;">{{ isZh ? '仓库达标替补池' : 'Ready Backups' }}</span>
                <strong class="tabular-nums" style="font-size: 18px; color: var(--wb-accent-soft);">{{ activeArmyTrack.backupReadyCount }}{{ isZh ? ' 只' : '' }}</strong>
              </div>
            </div>

            <!-- 推荐批量孵化军团物种（点即跳配种计算器，高压默认抗秒杀词条） -->
            <div
              v-if="endgameReport.tier.recommendedArmySpecies && endgameReport.tier.recommendedArmySpecies.length > 0"
              style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding-top: 9px; border-top: 1px solid var(--wb-border);"
            >
              <span class="wb-muted" style="font-size: 12px;">{{ isZh ? '推荐量产军团物种（点即按抗秒杀军团词条配种）：' : 'Top Mass-Breed Picks (Tanky Army Passives):' }}</span>
              <button
                v-for="rec in endgameReport.tier.recommendedArmySpecies"
                :key="rec.speciesId"
                type="button"
                class="wb-boss-pal-chip"
                @click="emit('breed-with-passives', { speciesId: rec.speciesId, passiveIds: defaultArmyBreedPassives })"
              >
                <PalAvatar :species="speciesMap.get(rec.speciesId)" :species-id="rec.speciesId" :size="20" :lang="lang" />
                <strong style="font-size: 12px; color: var(--wb-text-strong);">{{ formatSpeciesDisplayName(rec.speciesId, speciesMap, lang) }}</strong>
                <span class="wb-boss-pal-role">{{ isZh ? rec.tagZh : (tierEn(endgameReport.boss.id, endgameReport.tier.key)?.armyTags?.[rec.speciesId] ?? rec.tagZh) }}</span>
              </button>
            </div>
          </section>

          <!-- Top 15 团本/终端军团成员明细 -->
          <div class="wb-card-grid-3">
            <div v-for="(cand, cIdx) in activeArmyTrack.roster" :key="cand.pal.instanceId" class="wb-card">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 9px; gap: 8px;">
                <div style="display: flex; align-items: center; gap: 9px; min-width: 0;">
                  <PalAvatar :species="speciesMap.get(cand.pal.speciesId)" :species-id="cand.pal.speciesId" :size="40" :lang="lang" />
                  <div style="min-width: 0;">
                    <div style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap;">
                      <span class="wb-muted tabular-nums" style="font-size: 11px;">#{{ cIdx + 1 }}</span>
                      <PalElementIcons :elements="speciesMap.get(cand.pal.speciesId)?.elements" :size="13" :lang="lang" />
                      <strong style="font-size: 13.5px;">{{ formatSpeciesDisplayName(cand.pal.speciesId, speciesMap, lang) }}</strong>
                    </div>
                    <div class="wb-muted tabular-nums" style="font-size: 11.5px;">
                      Lv.{{ cand.pal.level }} ·
                      <span style="color: var(--wb-gold);">{{ '★'.repeat(cand.pal.condensationStar) }}{{ '☆'.repeat(4 - cand.pal.condensationStar) }}</span>
                      · <span style="color: var(--wb-accent-soft);">{{ isZh ? cand.phaseMatchZh : localizePhaseMatchEn(cand.phaseMatchZh) }}</span>
                    </div>
                  </div>
                </div>
                <n-button size="tiny" quaternary type="info" @click="emit('locate-pal', cand.pal)">{{ isZh ? '定位' : 'Locate' }}</n-button>
              </div>

              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                <span class="wb-muted" style="font-size: 11.5px;">{{ isZh ? '军团战备度' : 'Raid Score' }}</span>
                <b
                  class="tabular-nums"
                  :style="{ color: cand.bucket === 'ready' ? 'var(--wb-emerald)' : cand.bucket === 'partial' ? 'var(--wb-gold)' : 'var(--wb-danger)' }"
                >
                  {{ cand.score }}%
                </b>
              </div>
              <n-progress
                type="line"
                :percentage="cand.score"
                :show-indicator="false"
                :status="cand.bucket === 'ready' ? 'success' : cand.bucket === 'partial' ? 'warning' : 'error'"
                style="margin-bottom: 9px;"
              />

              <n-space size="small" style="margin-bottom: 8px;">
                <n-tag v-for="ok in cand.passedChecks" :key="ok" size="tiny" type="success" :bordered="false">✓ {{ isZh ? ok : localizeCheckTagEn(ok, activeSkillZhToEn) }}</n-tag>
                <n-tag v-for="gap in cand.gaps" :key="gap" size="tiny" type="error" :bordered="false">! {{ isZh ? gap : localizeCheckTagEn(gap, activeSkillZhToEn) }}</n-tag>
              </n-space>

              <div style="padding-top: 7px; border-top: 1px solid var(--wb-border); display: flex; flex-wrap: wrap; gap: 5px; align-items: center;">
                <span class="wb-muted" style="font-size: 11.5px;">{{ isZh ? '配招：' : 'Skills: ' }}</span>
                <n-tag
                  v-for="sk in cand.pal.equippedActiveSkills"
                  :key="sk"
                  size="tiny"
                  :bordered="false"
                  :style="
                    isTrapSkill(sk)
                      ? { background: 'var(--wb-danger-bg)', color: 'var(--wb-danger)' }
                      : { background: 'var(--wb-accent-bg)', color: 'var(--wb-accent-soft)' }
                  "
                >
                  {{ formatActiveSkillName(sk) }}{{ isTrapSkill(sk) ? (isZh ? ' (陷阱)' : ' (Trap)') : '' }}
                </n-tag>
                <span v-if="cand.pal.equippedActiveSkills.length === 0" class="wb-muted" style="font-size: 11.5px;">{{ isZh ? '未读取主动技' : 'No active skills read' }}</span>
              </div>
            </div>
          </div>
        </template>

        <!-- 3B. 随身 5 帕体系化体检（party 单轨 & dual_arena 轨道二保命/机制队） -->
        <template v-if="activePartyTrack && activePartyComp">
          <div
            v-if="endgameReport.mode === 'dual_arena'"
            style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 6px 2px 0; border-top: 1px solid var(--wb-border);"
          >
            <strong style="font-size: 14px; color: var(--wb-text-strong); display: inline-flex; align-items: center; gap: 6px;">
              <Swords :size="15" style="color: var(--wb-gold-soft);" />
              {{ isZh ? '轨道二 · 随身 5 帕保命 / 机动 / 机制队（防暴毙与操作终端）' : 'Track 2 · Personal 5-Pal Survival & Mechanics Squad' }}
            </strong>
            <span class="wb-muted" style="font-size: 11.5px;">
              {{ isZh ? '艾基鲁迦 80% 护盾 + 达鼠泥濒死 60% 复活 + 冰缚灵/无敌盾保人不死' : 'Silvegis 80% shield + Herbil 60% auto-revive + Hangyu Cryst / invulnerable mount' }}
            </span>
          </div>

          <!-- 方案切换条（系统自动选中仓库最接近的一套，支持自由切换对比） -->
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
            <div style="display: flex; align-items: center; gap: 7px; flex-wrap: wrap;">
              <span class="wb-muted" style="font-size: 12px;">{{ isZh ? '按真实成型体系逐槽核验：' : 'Audit by meta squad:' }}</span>
              <button
                v-for="(c, idx) in activePartyTrack.comps"
                :key="c.comp.id"
                type="button"
                class="wb-layer-chip"
                :class="{ 'is-active': selectedCompIdx === idx }"
                @click="selectedCompIdx = idx; userPickedComp = true"
              >
                <span>{{ isZh ? c.comp.labelZh : (compEn(c.comp.id)?.label ?? c.comp.labelZh) }}</span>
                <span class="tabular-nums" style="font-size: 11px; opacity: 0.85;">
                  ({{ c.readySlotCount }}/5 · {{ c.compScore }}%)
                </span>
              </button>
            </div>
            <span class="wb-muted" style="font-size: 11.5px;">
              {{ isZh ? '主C看等级/星级/IV/虹词/觉醒 · 人形与保命拐只看 4★ 与对应光环词条，不误判属性' : 'Carries check Lv/★/IV/Rainbows/Awakening · Buffers check 4★ & aura passives only' }}
            </span>
          </div>

          <div class="wb-muted" style="font-size: 12px; padding: 0 2px;">
            <strong style="color: var(--wb-accent-soft);">{{ isZh ? activePartyComp.comp.styleTagZh : (compEn(activePartyComp.comp.id)?.styleTag ?? activePartyComp.comp.styleTagZh) }}:</strong>
            {{ isZh ? activePartyComp.comp.summaryZh : (compEn(activePartyComp.comp.id)?.summary ?? activePartyComp.comp.summaryZh) }}
          </div>

          <!-- 5 槽位体检测评卡 -->
          <div class="wb-comp-audit-grid">
            <article
              v-for="(s, sIdx) in activePartyComp.slots"
              :key="`${activePartyComp.comp.id}-${sIdx}`"
              class="wb-card wb-comp-slot-card"
              :class="{ 'is-ready': s.ready, 'is-missing': !s.matchedPal }"
            >
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
                <span class="wb-slot-role-pill" :class="slotRoleBadge(s.slot.role).cls">
                  {{ sIdx + 1 }} · {{ slotRoleBadge(s.slot.role).label }}
                </span>
                <span class="tabular-nums" style="font-size: 12px; font-weight: 700;" :style="{ color: s.ready ? 'var(--wb-emerald)' : s.matchedPal ? 'var(--wb-gold-soft)' : 'var(--wb-danger)' }">
                  {{ s.matchedPal ? `${s.score}%` : (isZh ? '暂缺' : 'Missing') }}
                </span>
              </div>

              <!-- 物种与仓库匹配状态 -->
              <div style="display: flex; align-items: center; gap: 9px;">
                <PalAvatar
                  :species="speciesMap.get(s.matchedPal ? (speciesMap.get(s.matchedPal.speciesId)?.id ?? s.matchedPal.speciesId) : s.slot.speciesId)"
                  :species-id="s.matchedPal?.speciesId ?? s.slot.speciesId"
                  :size="40"
                  :lang="lang"
                />
                <div style="flex: 1; min-width: 0;">
                  <div style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap;">
                    <strong style="font-size: 13.5px; color: var(--wb-text-strong);">
                      {{ formatSpeciesDisplayName(s.matchedPal?.speciesId ?? s.slot.speciesId, speciesMap, lang) }}
                    </strong>
                    <span class="wb-muted" style="font-size: 11px;">{{ isZh ? s.slot.roleTagZh : getCompSlotTagEn(activePartyComp.comp.id, sIdx, s.slot.roleTagZh) }}</span>
                  </div>
                  <div v-if="s.matchedPal" class="wb-muted tabular-nums" style="font-size: 11.5px; margin-top: 2px;">
                    Lv.{{ s.matchedPal.level }} ·
                    <span style="color: var(--wb-gold);">{{ '★'.repeat(s.matchedPal.condensationStar) }}{{ '☆'.repeat(4 - s.matchedPal.condensationStar) }}</span>
                    <template v-if="s.matchedPal.awakeningTier > 0"> · {{ isZh ? `觉醒+${s.matchedPal.awakeningTier}` : `Awk+${s.matchedPal.awakeningTier}` }}</template>
                  </div>
                  <div v-else style="font-size: 11.5px; color: var(--wb-danger); margin-top: 2px;">
                    {{ isZh ? `要求 ${s.slot.minStar}★ · 仓库未持有` : `Needs ${s.slot.minStar}★ · Not owned` }}
                  </div>
                </div>
              </div>

              <n-progress
                type="line"
                :percentage="s.score"
                :show-indicator="false"
                :status="s.ready ? 'success' : s.matchedPal ? 'warning' : 'error'"
              />

              <!-- 通过项与缺口 -->
              <div style="display: flex; flex-wrap: wrap; gap: 4px;">
                <n-tag v-for="ok in s.passedChecks" :key="ok" size="tiny" type="success" :bordered="false">✓ {{ isZh ? ok : localizeCheckTagEn(ok, activeSkillZhToEn) }}</n-tag>
                <n-tag v-for="gap in s.gaps" :key="gap" size="tiny" type="error" :bordered="false">! {{ isZh ? gap : localizeCheckTagEn(gap, activeSkillZhToEn) }}</n-tag>
              </div>

              <!-- 实宠词条或推荐词条 -->
              <div v-if="s.matchedPal && s.matchedPal.passiveIds.length > 0" style="display: flex; flex-wrap: wrap; gap: 4px;">
                <PassiveBadge
                  v-for="pid in s.matchedPal.passiveIds.slice(0, 4)"
                  :key="pid"
                  :skill-id="pid"
                  :skill-map="passiveMap"
                  :lang="lang"
                />
              </div>
              <div v-else class="wb-muted" style="font-size: 11px; line-height: 1.45;">
                {{ isZh ? s.slot.noteZh : getCompSlotNotesEn(activePartyComp.comp.id, sIdx, s.slot.noteZh) }}
              </div>

              <!-- 底部定位/补齐操作 -->
              <div style="margin-top: auto; padding-top: 8px; border-top: 1px solid var(--wb-border); display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                <button
                  type="button"
                  class="wb-action-jump"
                  @click="emit('breed-with-passives', { speciesId: s.slot.speciesId, passiveIds: s.slot.recommendedPassives })"
                >
                  {{ isZh ? '去配种补齐' : 'Breed Slot' }}
                </button>
                <n-button
                  v-if="s.matchedPal"
                  size="tiny"
                  quaternary
                  type="info"
                  @click="emit('locate-pal', s.matchedPal)"
                >
                  {{ isZh ? '箱内定位' : 'Locate' }}
                </n-button>
                <n-button
                  v-else
                  size="tiny"
                  quaternary
                  type="info"
                  @click="emit('open-codex', s.slot.speciesId)"
                >
                  {{ isZh ? '查栖息' : 'Habitat' }}
                </n-button>
              </div>
            </article>
          </div>
        </template>
      </div>
    </template>
  </div>
</template>
