<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NEmpty, NInput, NModal, NPagination, NRadioButton, NRadioGroup, NSelect, NSwitch, NTag } from 'naive-ui';
import {
  ArrowUpDown,
  Compass,
  GitFork,
  LocateFixed,
  RotateCcw,
  Search,
  Sparkles,
  Swords,
} from 'lucide-vue-next';
import type { ActiveSkillDef, GameDataBundle, PalElementType, PalSpecies, PassiveRankTier, WorkSuitabilityType } from '@/contracts/game-data';
import type { GuildSummary, ParsedPalInstance, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import { getLocalWorldPals } from '@/services/save-scoping';
import { buildSpeciesLookup } from '@/workers/base-audit.core';
import {
  createBreedingIndex,
  findAllParentPairsForTarget,
  parseZukanSortKey,
} from '@/utils/breeding-lookup';
import { formatPalContainerLabel, formatSpeciesDisplayName, stripUeRichText } from '@/utils/display-names';
import { ELEMENT_META, WORK_META, getElementIcon, getElementLabel, getWorkIcon, getWorkLabel } from '@/utils/work-icons';
import { ACTIVE_SKILL_META_MAP } from '@/data/skill-meta';
import {
  FRUIT_ORCHARD_HIGHLIGHTS,
  PASSIVE_ACQUISITION_FILTERS,
  WORK_BOOK_ACQUISITION_CHANNELS,
  getActiveSkillAcquisition,
  getPassiveAcquisition,
  matchesPassiveAcquisitionFilter,
} from '@/data/acquisition-meta';
import {
  FRUIT_ORCHARD_EN,
  PASSIVE_ACQ_BOSS_EN,
  PASSIVE_ACQ_CHANNEL_EN,
  PASSIVE_ACQ_FILTER_EN,
  SKILL_META_EN,
  WORK_BOOK_CHANNEL_EN,
} from '@/i18n/data-en';
import { useToast } from '@/utils/toast';
import { matchesLocalizedSearch } from '@/utils/search-match';
import {
  evaluateCatchStatus,
  evaluateUnlockStatus,
  matchesPalLevelBand,
  type PalLevelBandFilter,
} from '@/utils/level-progression';
import PalAvatar from '@/components/PalAvatar.vue';
import PalElementIcons from '@/components/PalElementIcons.vue';
import PassiveBadge from '@/components/PassiveBadge.vue';
import PalHabitatMap, { type HabitatDataset, type SpeciesHabitatRecord } from '@/components/PalHabitatMap.vue';
import ItemCodexTab from '@/components/ItemCodexTab.vue';
import {
  getCachedEncyclopediaExtra,
  loadEncyclopediaExtra,
  type EncyclopediaExtraBundle,
  type ItemCodexEntry,
  type PalExtraInfo,
} from '@/contracts/encyclopedia';
import type { NavOverlayState } from '@/utils/navigation-history';

const props = defineProps<{
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  guild?: GuildSummary;
  serverWide?: boolean;
  gameData: GameDataBundle;
  initialSpeciesId?: string;
  initialItemId?: string;
  initialSubTab?: 'paldex' | 'items' | 'passive' | 'active';
  initialLevelBand?: PalLevelBandFilter;
  navigationTick?: number;
  activeOverlay?: NavOverlayState | null;
  canStepBack?: boolean;
  backLabel?: string;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'breed-target', speciesId: string): void;
  (e: 'lookup-species', speciesId: string): void;
  (e: 'locate-boss', speciesId: string): void;
  (e: 'locate-pal', pal: ParsedPalInstance): void;
  (e: 'update:sub-tab', tab: 'paldex' | 'items' | 'passive' | 'active'): void;
  (e: 'open-pal-modal', speciesId: string): void;
  (e: 'open-skill-modal', skillId: string): void;
  (e: 'open-item-quick', itemId: string): void;
  (e: 'close-modal'): void;
  (e: 'step-back'): void;
}>();

const isZh = computed(() => props.lang === 'zh');
const subTab = ref<'paldex' | 'items' | 'passive' | 'active'>(props.initialSubTab || 'paldex');
let syncingSubTabProp = false;

watch(
  () => props.initialSubTab,
  (next) => {
    if (next && next !== subTab.value) {
      syncingSubTabProp = true;
      subTab.value = next;
      syncingSubTabProp = false;
    }
  }
);

watch(
  subTab,
  (next, prev) => {
    if (!syncingSubTabProp && next !== prev) {
      emit('update:sub-tab', next);
    }
  },
  { flush: 'sync' }
);
const extraData = ref<EncyclopediaExtraBundle | null>(getCachedEncyclopediaExtra());
const extraLoading = ref(false);
const focusedItemTargetId = ref<string | undefined>(undefined);
const itemNavTick = ref(0);
const showPalSpecialDrops = ref(false);

async function ensureExtraLoaded() {
  if (extraData.value || extraLoading.value) return;
  extraLoading.value = true;
  try {
    extraData.value = await loadEncyclopediaExtra();
  } finally {
    extraLoading.value = false;
  }
}

const extraItemMap = computed(() => {
  const m = new Map<string, ItemCodexEntry>();
  for (const it of extraData.value?.items ?? []) m.set(it.id, it);
  return m;
});

const palExtraLowerMap = computed(() => {
  const m = new Map<string, PalExtraInfo>();
  for (const [k, v] of Object.entries(extraData.value?.palExtra ?? {})) {
    m.set(k.toLowerCase(), v);
  }
  return m;
});

const selectedSpeciesExtra = computed<PalExtraInfo | null>(() => {
  const sp = selectedSpecies.value;
  const ex = extraData.value;
  if (!sp || !ex) return null;
  return ex.palExtra[sp.id] ?? palExtraLowerMap.value.get(sp.id.toLowerCase()) ?? null;
});

function jumpToItemCodex(itemId: string) {
  emit('open-item-quick', itemId);
}

function openPalById(speciesId: string) {
  const sp = speciesMap.value.get(speciesId);
  if (!sp) return;
  openPalDetail(sp);
}

function formatDropQty(minQty: number, maxQty: number): string {
  return minQty === maxQty ? `×${minQty}` : `${minQty}–${maxQty}`;
}

function formatDropCond(cond?: string): string {
  if (cond === 'awakening') return isZh.value ? '觉醒/头目' : 'Awakening';
  if (cond === 'world_tree_70') return isZh.value ? '世界树 70+' : 'Tree 70+';
  return isZh.value ? '头目' : 'Alpha';
}

function passiveAcqLabel(acq: ReturnType<typeof getPassiveAcquisition>): string {
  if (isZh.value) return acq.shortTagZh;
  const ch = PASSIVE_ACQ_CHANNEL_EN[acq.channel];
  return ch?.shortTag ?? acq.shortTagZh;
}

function passiveAcqMethod(acq: ReturnType<typeof getPassiveAcquisition>, passiveId?: string): string {
  if (isZh.value) return acq.methodZh;
  if (passiveId && PASSIVE_ACQ_BOSS_EN[passiveId]) return PASSIVE_ACQ_BOSS_EN[passiveId];
  if (acq.methodZh.includes('枯星龙')) {
    return '1.1 World Tree endgame Astralym exclusive passive; cannot be inherited via breeding.';
  }
  if (acq.methodZh.includes('招募支线')) {
    return '1.1 Recruited Tower Boss / partner exclusive passive; cannot be inherited via breeding.';
  }
  const ch = PASSIVE_ACQ_CHANNEL_EN[acq.channel];
  return ch?.method ?? ch?.shortTag ?? acq.methodZh;
}

function activeSkillAcqLabel(sk: ActiveSkillDef): { label: string; method: string; kind: string } {
  const acq = getActiveSkillAcquisition(sk);
  if (isZh.value) return { label: acq.shortTagZh, method: acq.methodZh, kind: acq.sourceKind };
  if (sk.isUnique) {
    return {
      label: 'Species Exclusive',
      method: 'Learned natively by specific Pal species; cannot be taught via Skill Fruit.',
      kind: acq.sourceKind,
    };
  }
  if (sk.hasSkillFruit) {
    const meta = ACTIVE_SKILL_META_MAP.get(sk.id);
    if (meta?.tier === 't0_fruit' || meta?.tier === 't1_fruit') {
      return {
        label: 'Skill Fruit / Orchard',
        method: 'Loot from Skill Fruit Trees or mutate in the 3rd slot of a matching-element Skill Fruit Orchard.',
        kind: acq.sourceKind,
      };
    }
    return {
      label: 'Skill Fruit Tree',
      method: 'Gather from glowing Skill Fruit Trees across Palpagos / World Tree.',
      kind: acq.sourceKind,
    };
  }
  return {
    label: 'Level / Inherit',
    method: 'No Skill Fruit exists. Breed parents that know this move to pass it down.',
    kind: acq.sourceKind,
  };
}
const speciesMap = computed(() => buildSpeciesLookup(props.gameData.species));
const passiveMap = computed(() => new Map(props.gameData.passives.map((p) => [p.id, p])));
const activeSkillMap = computed(() => new Map((props.gameData.activeSkills ?? []).map((s) => [s.id, s])));

const localPals = computed(() => getLocalWorldPals(props.save.pals));

const ownedBySpecies = computed(() => {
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

const captureMapLower = computed(() => {
  const m = new Map<string, number>();
  for (const [k, v] of Object.entries(props.player.palCaptureCounts)) {
    m.set(k.toLowerCase(), v);
  }
  return m;
});

function getCaptureCount(speciesId: string): number {
  return props.player.palCaptureCounts[speciesId] ?? captureMapLower.value.get(speciesId.toLowerCase()) ?? 0;
}

const bossSpeciesSet = computed(() => {
  const set = new Set<string>();
  for (const m of props.gameData.markers) {
    if (m.type === 'field_boss' && m.speciesId) set.add(m.speciesId.toLowerCase());
  }
  return set;
});

const fastTravelMarkers = computed(() =>
  props.gameData.markers.filter((m) => m.type === 'fast_travel')
);

const toast = useToast();
// ======================== 1. 帕鲁全图鉴（严格交集 AND 多选，属性最多 2 项） ========================
const palSearch = ref('');
const palElementFilters = ref<PalElementType[]>([]);
const palWorkFilters = ref<WorkSuitabilityType[]>([]);
const palLevelBand = ref<PalLevelBandFilter>(props.initialLevelBand ?? 'all');
const palIncompleteTwelveOnly = ref(false);
const palSortBy = ref<'dex_asc' | 'dex_desc' | 'wild_asc' | 'wild_desc' | 'rank_asc' | 'work_desc' | 'owned_desc' | 'capture_near' | 'atk_desc' | 'hp_desc'>('dex_asc');
const paldexPage = ref(1);
const PALDEX_PAGE_SIZE = 36;

const catchableCountAtLevel = computed(
  () => props.gameData.species.filter((sp) => evaluateCatchStatus(sp, props.player.level).canCatchAtLevel).length
);

const PAL_LEVEL_BAND_OPTIONS = computed<Array<{ key: PalLevelBandFilter; labelZh: string; labelEn: string }>>(() => [
  { key: 'all', labelZh: '全部', labelEn: 'All' },
  {
    key: 'catchable',
    labelZh: `Lv.${props.player.level} 可抓 (${catchableCountAtLevel.value})`,
    labelEn: `Catchable ≤Lv.${props.player.level + 4} (${catchableCountAtLevel.value})`,
  },
  { key: '1-15', labelZh: 'Lv.1–15', labelEn: 'Lv.1–15' },
  { key: '16-30', labelZh: 'Lv.16–30', labelEn: 'Lv.16–30' },
  { key: '31-45', labelZh: 'Lv.31–45', labelEn: 'Lv.31–45' },
  { key: '46-60', labelZh: 'Lv.46–60', labelEn: 'Lv.46–60' },
  { key: '61-80', labelZh: 'Lv.61–80', labelEn: 'Lv.61–80' },
  { key: 'special', labelZh: '头目/禁猎/限定', labelEn: 'Alpha / Special' },
]);

const selectedSpeciesCatchInfo = computed(() =>
  selectedSpecies.value ? evaluateCatchStatus(selectedSpecies.value, props.player.level) : null
);

const selectedSpeciesSaddleStatus = computed(() =>
  selectedSpecies.value?.saddleTechLevel
    ? evaluateUnlockStatus(
        selectedSpecies.value.saddleTechLevel,
        props.player.level,
        Boolean(selectedSpecies.value.saddleIsAncient)
      )
    : null
);

function togglePalElement(el: PalElementType) {
  if (palElementFilters.value.includes(el)) {
    palElementFilters.value = palElementFilters.value.filter((x) => x !== el);
  } else {
    if (palElementFilters.value.length >= 2) {
      toast.info(isZh.value ? '帕鲁最多具备 2 种属性，请先取消一项' : 'Pals can have at most 2 elements — deselect one first');
      return;
    }
    palElementFilters.value = [...palElementFilters.value, el];
  }
  paldexPage.value = 1;
}

function togglePalWork(wk: WorkSuitabilityType) {
  if (palWorkFilters.value.includes(wk)) {
    palWorkFilters.value = palWorkFilters.value.filter((x) => x !== wk);
  } else {
    palWorkFilters.value = [...palWorkFilters.value, wk];
  }
  paldexPage.value = 1;
}
const selectedSpecies = ref<PalSpecies | null>(props.gameData.species[0] ?? null);
const showPalDetailModal = ref(false);
const habitatDataset = ref<HabitatDataset | null>(null);
const habitatLoading = ref(false);

async function ensureHabitatsLoaded() {
  if (habitatDataset.value || habitatLoading.value) return;
  habitatLoading.value = true;
  try {
    const resp = await fetch('./data/game/habitats.json');
    if (resp.ok) {
      habitatDataset.value = (await resp.json()) as HabitatDataset;
    }
  } catch {
    // 离线回退：静默不阻断图鉴主功能
  } finally {
    habitatLoading.value = false;
  }
}

const selectedSpeciesHabitat = computed<SpeciesHabitatRecord | null>(() => {
  const sp = selectedSpecies.value;
  const ds = habitatDataset.value;
  if (!sp || !ds) return null;
  if (ds.species[sp.id]) return ds.species[sp.id];
  const low = sp.id.toLowerCase();
  const hitKey = Object.keys(ds.species).find((k) => k.toLowerCase() === low);
  return hitKey ? ds.species[hitKey] : null;
});

watch(showPalDetailModal, (open) => {
  if (open) {
    showPalSpecialDrops.value = false;
    void ensureHabitatsLoaded();
    void ensureExtraLoaded();
  }
}, { immediate: true });

watch(
  subTab,
  (tab) => {
    if (tab === 'items') void ensureExtraLoaded();
  },
  { immediate: true }
);

watch(
  () => [props.initialSpeciesId, props.initialItemId, props.initialSubTab, props.initialLevelBand, props.navigationTick] as const,
  ([id, itemId, nextTab, nextBand]) => {
    syncingSubTabProp = true;
    try {
      if (nextTab === 'paldex' || nextTab === 'items' || nextTab === 'passive' || nextTab === 'active') {
        subTab.value = nextTab;
      }
      if (nextBand) {
        palLevelBand.value = nextBand;
        paldexPage.value = 1;
      }
      if (itemId && typeof itemId === 'string') {
        subTab.value = 'items';
        focusedItemTargetId.value = itemId;
        itemNavTick.value++;
        void ensureExtraLoaded();
        return;
      }
      if (!id || typeof id !== 'string') return;
      const hit = speciesMap.value.get(id);
      if (hit) {
        subTab.value = 'paldex';
        selectedSpecies.value = hit;
      }
    } finally {
      syncingSubTabProp = false;
    }
  },
  { immediate: true }
);

watch(
  () => palWorkFilters.value.length,
  (len, prevLen) => {
    if (len > 0 && (prevLen ?? 0) === 0) {
      palSortBy.value = 'work_desc';
    } else if (len === 0 && palSortBy.value === 'work_desc') {
      palSortBy.value = 'dex_asc';
    }
  }
);

const ELEMENT_KEYS = Object.keys(ELEMENT_META) as PalElementType[];
const WORK_KEYS = (Object.keys(WORK_META) as WorkSuitabilityType[]).filter((w) => w !== 'OilExtraction');

const palSortOptions = computed(() =>
  isZh.value
    ? [
        { label: '图鉴编号（升序）', value: 'dex_asc' },
        { label: '图鉴编号（降序）', value: 'dex_desc' },
        { label: '野生等级从低到高', value: 'wild_asc' },
        { label: '野生等级从高到低', value: 'wild_desc' },
        { label: '配种力高阶在前', value: 'rank_asc' },
        {
          label:
            palWorkFilters.value.length === 1
              ? `按「${getWorkLabel(palWorkFilters.value[0], props.lang)}」等级最高`
              : palWorkFilters.value.length > 1
                ? '按所选工种合计等级最高'
                : '最高单项工种等级',
          value: 'work_desc',
        },
        { label: '仓库持有最多', value: 'owned_desc' },
        { label: '12 捕临门一脚优先', value: 'capture_near' },
        { label: '基础攻击从高到低', value: 'atk_desc' },
        { label: '基础血量从高到低', value: 'hp_desc' },
      ]
    : [
        { label: 'Paldeck # Asc', value: 'dex_asc' },
        { label: 'Paldeck # Desc', value: 'dex_desc' },
        { label: 'Wild Level Asc', value: 'wild_asc' },
        { label: 'Wild Level Desc', value: 'wild_desc' },
        { label: 'Breeding Rank Asc', value: 'rank_asc' },
        {
          label:
            palWorkFilters.value.length === 1
              ? `Highest ${getWorkLabel(palWorkFilters.value[0], props.lang)}`
              : palWorkFilters.value.length > 1
                ? 'Total Selected Work Lv'
                : 'Highest Work Lv',
          value: 'work_desc',
        },
        { label: 'Most Owned', value: 'owned_desc' },
        { label: 'Near 12 Captures', value: 'capture_near' },
        { label: 'Base ATK Desc', value: 'atk_desc' },
        { label: 'Base HP Desc', value: 'hp_desc' },
      ]
);

function getPalWorkScore(sp: PalSpecies): number {
  if (palWorkFilters.value.length > 0) {
    return palWorkFilters.value.reduce((sum, wk) => sum + (sp.workSuitability[wk] ?? 0), 0);
  }
  let best = 0;
  for (const lv of Object.values(sp.workSuitability)) {
    if ((lv ?? 0) > best) best = lv ?? 0;
  }
  return best;
}

const filteredSpecies = computed(() => {
  const kw = palSearch.value.trim();
  const elSel = palElementFilters.value;
  const wkSel = palWorkFilters.value;
  const rows = props.gameData.species.filter((sp) => {
    if (!matchesPalLevelBand(sp, palLevelBand.value, props.player.level)) {
      return false;
    }
    if (elSel.length > 0 && !elSel.every((el) => sp.elements.includes(el))) {
      return false;
    }
    if (wkSel.length > 0 && !wkSel.every((wk) => (sp.workSuitability[wk] ?? 0) > 0)) {
      return false;
    }
    if (palIncompleteTwelveOnly.value && getCaptureCount(sp.id) >= 12) return false;
    if (!kw) return true;
    return matchesLocalizedSearch(
      kw,
      {
        zh: [sp.nameZh, sp.partnerSkillNameZh],
        en: [sp.nameEn, sp.partnerSkillNameEn],
        common: [sp.zukanIndex, `#${sp.zukanIndex}`],
      },
      props.lang
    );
  });

  return [...rows].sort((a, b) => {
    if (palSortBy.value === 'dex_desc') {
      return parseZukanSortKey(b.zukanIndex, b.indexOrder) - parseZukanSortKey(a.zukanIndex, a.indexOrder);
    }
    if (palSortBy.value === 'wild_asc') {
      const la = a.catchableMinLevel ?? 999;
      const lb = b.catchableMinLevel ?? 999;
      return la - lb || parseZukanSortKey(a.zukanIndex, a.indexOrder) - parseZukanSortKey(b.zukanIndex, b.indexOrder);
    }
    if (palSortBy.value === 'wild_desc') {
      const la = a.catchableMinLevel ?? -1;
      const lb = b.catchableMinLevel ?? -1;
      return lb - la || parseZukanSortKey(a.zukanIndex, a.indexOrder) - parseZukanSortKey(b.zukanIndex, b.indexOrder);
    }
    if (palSortBy.value === 'rank_asc') {
      return a.combiRank - b.combiRank || a.indexOrder - b.indexOrder;
    }
    if (palSortBy.value === 'work_desc') {
      const diff = getPalWorkScore(b) - getPalWorkScore(a);
      if (diff !== 0) return diff;
      return a.combiRank - b.combiRank;
    }
    if (palSortBy.value === 'owned_desc') {
      const diff = (ownedBySpecies.value.get(b.id)?.length ?? 0) - (ownedBySpecies.value.get(a.id)?.length ?? 0);
      if (diff !== 0) return diff;
      return parseZukanSortKey(a.zukanIndex, a.indexOrder) - parseZukanSortKey(b.zukanIndex, b.indexOrder);
    }
    if (palSortBy.value === 'capture_near') {
      const ca = Math.min(12, getCaptureCount(a.id));
      const cb = Math.min(12, getCaptureCount(b.id));
      const rank = (c: number) => (c > 0 && c < 12 ? 100 + c : c === 0 ? 50 : 0);
      const diff = rank(cb) - rank(ca);
      if (diff !== 0) return diff;
      return parseZukanSortKey(a.zukanIndex, a.indexOrder) - parseZukanSortKey(b.zukanIndex, b.indexOrder);
    }
    if (palSortBy.value === 'atk_desc') {
      return (b.baseAttack ?? 0) - (a.baseAttack ?? 0) || a.combiRank - b.combiRank;
    }
    if (palSortBy.value === 'hp_desc') {
      return (b.baseHp ?? 0) - (a.baseHp ?? 0) || a.combiRank - b.combiRank;
    }
    return parseZukanSortKey(a.zukanIndex, a.indexOrder) - parseZukanSortKey(b.zukanIndex, b.indexOrder);
  });
});

watch([palSearch, palElementFilters, palWorkFilters, palLevelBand, palIncompleteTwelveOnly, palSortBy], () => {
  paldexPage.value = 1;
});

const breedingIndex = computed(() =>
  createBreedingIndex(props.gameData.species, props.gameData.uniqueCombos)
);

const ownedSpeciesCounts = computed(() => {
  const out: Record<string, number> = {};
  for (const [k, list] of ownedBySpecies.value.entries()) out[k] = list.length;
  return out;
});

const selectedSpeciesBreedingPreview = computed(() => {
  if (!selectedSpecies.value) return { total: 0, topPairs: [] as ReturnType<typeof findAllParentPairsForTarget> };
  const all = findAllParentPairsForTarget(selectedSpecies.value.id, breedingIndex.value, ownedSpeciesCounts.value);
  all.sort(
    (x, y) =>
      Number(y.isUnique) - Number(x.isUnique) ||
      y.ownedPairScore - x.ownedPairScore ||
      x.combinedRarity - y.combinedRarity
  );
  return { total: all.length, topPairs: all.slice(0, 6) };
});

const pagedSpecies = computed(() => {
  const maxPage = Math.max(1, Math.ceil(filteredSpecies.value.length / PALDEX_PAGE_SIZE));
  const cur = Math.min(paldexPage.value, maxPage);
  const start = (cur - 1) * PALDEX_PAGE_SIZE;
  return filteredSpecies.value.slice(start, start + PALDEX_PAGE_SIZE);
});

function openPalDetail(sp: PalSpecies) {
  selectedSpecies.value = sp;
  emit('open-pal-modal', sp.id);
}

function openActiveSkillModal(sk: ActiveSkillDef, fromPal = false) {
  skillModalOpenedFromPal.value = fromPal;
  selectedActiveSkill.value = sk;
  emit('open-skill-modal', sk.id);
}

function openSkillFromDetail(skillId: string) {
  const sk = activeSkillMap.value.get(skillId);
  if (!sk) return;
  skillModalOpenedFromPal.value = true;
  selectedActiveSkill.value = sk;
  emit('open-skill-modal', sk.id);
}

function backToPalDetailFromSkill() {
  if (props.canStepBack) {
    emit('step-back');
    return;
  }
  if (selectedSpecies.value) {
    emit('open-pal-modal', selectedSpecies.value.id);
  }
}

function getPalBestStats(spId: string) {
  const list = ownedBySpecies.value.get(spId) ?? [];
  let maxIv = 0;
  for (const p of list) {
    const avg = Math.round((p.ivs.hp + Math.max(p.ivs.shot, p.ivs.melee) + p.ivs.defense) / 3);
    if (avg > maxIv) maxIv = avg;
  }
  return { count: list.length, maxIv, list };
}

// ======================== 2. 被动词条 & 主动技能（含果实、技能书与基因获取途径） ========================
const passiveSearch = ref('');
const passiveTierFilter = ref<'all' | PassiveRankTier>('all');
const passiveSourceFilter = ref<'all' | 'surgery' | 'world_tree' | 'mutation' | 'boss' | 'wild'>('all');
const passiveSortBy = ref<'tier' | 'owned_desc' | 'name'>('tier');
const focusedPassiveId = ref<string>('');
const activeGuideDrawer = ref<'none' | 'orchard' | 'books'>('none');

const focusedPassiveDef = computed(() => passiveMap.value.get(focusedPassiveId.value) ?? null);
const focusedPassiveAcq = computed(() =>
  focusedPassiveDef.value ? getPassiveAcquisition(focusedPassiveDef.value) : null
);

const PASSIVE_TIER_ORDER: Record<PassiveRankTier, number> = {
  rainbow: 0,
  gold: 1,
  white: 2,
  negative: 3,
};

const ownedPassiveCountMap = computed(() => {
  const map = new Map<string, number>();
  for (const p of localPals.value) {
    for (const pid of new Set(p.passiveIds)) {
      map.set(pid, (map.get(pid) ?? 0) + 1);
    }
  }
  return map;
});

const filteredPassives = computed(() => {
  const kw = passiveSearch.value.trim();
  const rows = props.gameData.passives.filter((p) => {
    if (passiveTierFilter.value !== 'all' && p.tier !== passiveTierFilter.value) return false;
    if (!matchesPassiveAcquisitionFilter(p, passiveSourceFilter.value)) return false;
    if (!kw) return true;
    const acq = getPassiveAcquisition(p);
    return matchesLocalizedSearch(
      kw,
      {
        zh: [p.nameZh, acq.shortTagZh],
        zhDesc: [stripUeRichText(p.descZh), acq.methodZh],
        en: [
          p.nameEn,
          stripUeRichText(p.descEn ?? ''),
          PASSIVE_ACQ_CHANNEL_EN[acq.channel]?.shortTag,
          PASSIVE_ACQ_BOSS_EN[p.id] ?? PASSIVE_ACQ_CHANNEL_EN[acq.channel]?.method,
        ],
      },
      props.lang
    );
  });
  return [...rows].sort((a, b) => {
    if (passiveSortBy.value === 'owned_desc') {
      const diff = (ownedPassiveCountMap.value.get(b.id) ?? 0) - (ownedPassiveCountMap.value.get(a.id) ?? 0);
      if (diff !== 0) return diff;
      return (PASSIVE_TIER_ORDER[a.tier] ?? 9) - (PASSIVE_TIER_ORDER[b.tier] ?? 9);
    }
    if (passiveSortBy.value === 'name') {
      return isZh.value ? a.nameZh.localeCompare(b.nameZh, 'zh-Hans-CN') : a.nameEn.localeCompare(b.nameEn, 'en');
    }
    const td = (PASSIVE_TIER_ORDER[a.tier] ?? 9) - (PASSIVE_TIER_ORDER[b.tier] ?? 9);
    if (td !== 0) return td;
    return (ownedPassiveCountMap.value.get(b.id) ?? 0) - (ownedPassiveCountMap.value.get(a.id) ?? 0);
  });
});

watch(
  filteredPassives,
  (list) => {
    if (list.length === 0) {
      focusedPassiveId.value = '';
      return;
    }
    if (!list.some((p) => p.id === focusedPassiveId.value)) {
      focusedPassiveId.value = list[0].id;
    }
  },
  { immediate: true }
);

const allPalsWithFocusedPassive = computed(() => {
  if (!focusedPassiveId.value) return [];
  return localPals.value.filter((p) => p.passiveIds.includes(focusedPassiveId.value));
});

const palsWithFocusedPassive = computed(() => allPalsWithFocusedPassive.value.slice(0, 60));

const activeSearch = ref('');
const activeElementFilter = ref<'all' | PalElementType>('all');
const activeFruitFilter = ref<'all' | 'fruit' | 'no_fruit'>('all');
const activeMetaFilter = ref<'all' | 'rec' | 'trap'>('all');
const activeSortBy = ref<'power_desc' | 'ct_asc' | 'dps_desc'>('power_desc');
const activeSkillPage = ref(1);
const ACTIVE_PAGE_SIZE = 36;
const selectedActiveSkill = ref<ActiveSkillDef | null>(null);
const showActiveSkillModal = ref(false);
const skillModalOpenedFromPal = ref(false);

watch(
  [() => props.activeOverlay, speciesMap, activeSkillMap],
  ([ov]) => {
    if (ov?.kind === 'codex_pal') {
      const hit = speciesMap.value.get(ov.speciesId);
      if (hit) {
        selectedSpecies.value = hit;
        showActiveSkillModal.value = false;
        showPalDetailModal.value = true;
      } else {
        showPalDetailModal.value = false;
        showActiveSkillModal.value = false;
      }
      return;
    }
    if (ov?.kind === 'codex_skill') {
      const sk = activeSkillMap.value.get(ov.skillId);
      if (sk) {
        selectedActiveSkill.value = sk;
        showPalDetailModal.value = false;
        showActiveSkillModal.value = true;
      } else {
        showPalDetailModal.value = false;
        showActiveSkillModal.value = false;
        skillModalOpenedFromPal.value = false;
      }
      return;
    }
    showPalDetailModal.value = false;
    showActiveSkillModal.value = false;
    skillModalOpenedFromPal.value = false;
  },
  { immediate: true }
);

const filteredActiveSkills = computed<ActiveSkillDef[]>(() => {
  const kw = activeSearch.value.trim();
  const rows = (props.gameData.activeSkills ?? []).filter((s) => {
    if (activeElementFilter.value !== 'all' && s.element !== activeElementFilter.value) {
      return false;
    }
    if (activeFruitFilter.value === 'fruit' && !s.hasSkillFruit) return false;
    if (activeFruitFilter.value === 'no_fruit' && s.hasSkillFruit) return false;
    if (activeMetaFilter.value === 'rec') {
      const tier = ACTIVE_SKILL_META_MAP.get(s.id)?.tier;
      if (tier !== 't0_fruit' && tier !== 't1_fruit') return false;
    } else if (activeMetaFilter.value === 'trap') {
      if (ACTIVE_SKILL_META_MAP.get(s.id)?.tier !== 'trap') return false;
    }
    if (!kw) return true;
    return matchesLocalizedSearch(
      kw,
      {
        zh: [s.nameZh],
        zhDesc: [s.descZh],
        en: [s.nameEn, s.descEn],
      },
      props.lang
    );
  });
  return [...rows].sort((a, b) => {
    if (activeSortBy.value === 'ct_asc') {
      return (a.cooldown || 999) - (b.cooldown || 999) || b.power - a.power;
    }
    if (activeSortBy.value === 'dps_desc') {
      const da = a.cooldown > 0 ? a.power / a.cooldown : 0;
      const db = b.cooldown > 0 ? b.power / b.cooldown : 0;
      return db - da || b.power - a.power;
    }
    return b.power - a.power;
  });
});

const pagedActiveSkills = computed(() => {
  const maxPage = Math.max(1, Math.ceil(filteredActiveSkills.value.length / ACTIVE_PAGE_SIZE));
  const cur = Math.min(activeSkillPage.value, maxPage);
  const start = (cur - 1) * ACTIVE_PAGE_SIZE;
  return filteredActiveSkills.value.slice(start, start + ACTIVE_PAGE_SIZE);
});

watch([activeSearch, activeElementFilter, activeFruitFilter, activeMetaFilter, activeSortBy], () => {
  activeSkillPage.value = 1;
});

const learnersOfSelectedSkill = computed(() => {
  const sk = selectedActiveSkill.value;
  if (!sk) return [];
  const out: Array<{ sp: PalSpecies; level: number }> = [];
  for (const sp of props.gameData.species) {
    const hit = sp.learnset?.find((ls) => ls.skillId === sk.id);
    if (hit) out.push({ sp, level: hit.level });
  }
  return out.sort((a, b) => a.level - b.level);
});
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <h1 class="wb-page-title">{{ isZh ? '帕鲁图鉴与词条百科' : 'Paldeck & Skill Codex' }}</h1>
      <div class="wb-inline-metrics">
        <span><b>{{ gameData.species.length }}</b> {{ isZh ? '物种' : 'Pals' }}</span>
        <span class="wb-sep">·</span>
        <span><b>{{ extraData?.items.length ?? 1073 }}</b> {{ isZh ? '物品配方' : 'Items' }}</span>
        <span class="wb-sep">·</span>
        <span><b>{{ gameData.passives.length }}</b> {{ isZh ? '被动词条' : 'Passives' }}</span>
        <span class="wb-sep">·</span>
        <span><b>{{ gameData.activeSkills?.length ?? 0 }}</b> {{ isZh ? '主动技能' : 'Skills' }}</span>
      </div>
    </div>

    <div class="wb-subtabs" role="tablist">
      <button
        type="button"
        role="tab"
        class="wb-subtab"
        :class="{ 'is-active': subTab === 'paldex' }"
        :aria-selected="subTab === 'paldex'"
        @click="subTab = 'paldex'"
      >
        <span>{{ isZh ? '帕鲁全图鉴' : 'Paldeck' }}</span>
        <span class="wb-subtab-count tabular-nums">{{ filteredSpecies.length }}</span>
      </button>
      <button
        type="button"
        role="tab"
        class="wb-subtab"
        :class="{ 'is-active': subTab === 'items' }"
        :aria-selected="subTab === 'items'"
        @click="subTab = 'items'"
      >
        <span>{{ isZh ? '物品与配方' : 'Items & Recipes' }}</span>
        <span class="wb-subtab-count tabular-nums">{{ extraData?.items.length ?? 1073 }}</span>
      </button>
      <button
        type="button"
        role="tab"
        class="wb-subtab"
        :class="{ 'is-active': subTab === 'passive' }"
        :aria-selected="subTab === 'passive'"
        @click="subTab = 'passive'"
      >
        <span>{{ isZh ? '被动词条' : 'Passives' }}</span>
        <span class="wb-subtab-count tabular-nums">{{ gameData.passives.length }}</span>
      </button>
      <button
        type="button"
        role="tab"
        class="wb-subtab"
        :class="{ 'is-active': subTab === 'active' }"
        :aria-selected="subTab === 'active'"
        @click="subTab = 'active'"
      >
        <span>{{ isZh ? '主动技能与果实' : 'Active Skills & Fruits' }}</span>
        <span class="wb-subtab-count tabular-nums">{{ gameData.activeSkills?.length ?? 0 }}</span>
      </button>
    </div>

    <!-- Tab 1: 帕鲁全图鉴 -->
    <template v-if="subTab === 'paldex'">
      <div class="wb-toolbar" style="flex-direction: column; align-items: stretch; gap: 10px;">
        <div style="display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between;">
          <n-input
            v-model:value="palSearch"
            size="small"
            clearable
            style="width: 260px;"
            :placeholder="isZh ? '搜帕鲁名 / 拼音 / 编号 / 伙伴技…' : 'Search Pal / # / Partner Skill…'"
            @update:value="paldexPage = 1"
          >
            <template #prefix><Search :size="13" /></template>
          </n-input>
          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
            <div style="display: inline-flex; align-items: center; gap: 6px;">
              <ArrowUpDown :size="13" style="color: var(--wb-muted);" />
              <n-select
                v-model:value="palSortBy"
                size="small"
                style="width: 176px;"
                :options="palSortOptions"
              />
            </div>
            <label
              style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer; user-select: none;"
              @click="palIncompleteTwelveOnly = !palIncompleteTwelveOnly; paldexPage = 1"
            >
              <n-switch :value="palIncompleteTwelveOnly" size="small" @update:value="(v) => { palIncompleteTwelveOnly = v; paldexPage = 1; }" @click.stop />
              <span class="wb-muted" style="font-size: 12px;">{{ isZh ? '仅未满 12 捕' : 'Under 12 captures' }}</span>
            </label>
            <n-button
              v-if="palElementFilters.length > 0 || palWorkFilters.length > 0 || palLevelBand !== 'all' || palSearch || palIncompleteTwelveOnly || palSortBy !== 'dex_asc'"
              size="tiny"
              quaternary
              type="info"
              @click="palElementFilters = []; palWorkFilters = []; palLevelBand = 'all'; palSearch = ''; palIncompleteTwelveOnly = false; palSortBy = 'dex_asc'; paldexPage = 1;"
            >
              <template #icon><RotateCcw :size="12" /></template>
              {{ isZh ? '重置' : 'Reset' }}
            </n-button>
          </div>
        </div>

        <div style="display: flex; align-items: center; gap: 8px;">
          <span class="wb-muted" style="font-size: 11.5px; min-width: 30px; flex-shrink: 0;">{{ isZh ? '等级' : 'Lv' }}</span>
          <div class="wb-chip-strip" style="display: flex; flex-wrap: wrap; align-items: center; gap: 5px; flex: 1; min-width: 0;">
            <button
              v-for="opt in PAL_LEVEL_BAND_OPTIONS"
              :key="opt.key"
              type="button"
              class="wb-layer-chip tabular-nums"
              :class="{ 'is-active': palLevelBand === opt.key }"
              style="padding: 3px 8px; font-size: 11.5px;"
              :style="opt.key === 'catchable' && palLevelBand !== 'catchable' ? 'color: var(--wb-accent-soft);' : ''"
              @click="palLevelBand = opt.key; paldexPage = 1"
            >
              {{ isZh ? opt.labelZh : opt.labelEn }}
            </button>
          </div>
        </div>

        <div style="display: flex; align-items: center; gap: 8px;">
          <span class="wb-muted" style="font-size: 11.5px; min-width: 30px; flex-shrink: 0;">{{ isZh ? '属性' : 'Elem' }}</span>
          <div class="wb-chip-strip" style="display: flex; flex-wrap: wrap; align-items: center; gap: 5px; flex: 1; min-width: 0;">
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': palElementFilters.length === 0 }"
              style="padding: 3px 8px; font-size: 11.5px;"
              @click="palElementFilters = []; paldexPage = 1"
            >
              {{ isZh ? '全部' : 'All' }}
            </button>
            <button
              v-for="el in ELEMENT_KEYS"
              :key="el"
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': palElementFilters.includes(el) }"
              style="padding: 3px 8px; font-size: 11.5px;"
              :style="!palElementFilters.includes(el) && palElementFilters.length >= 2 ? 'opacity: 0.45;' : ''"
              @click="togglePalElement(el)"
            >
              <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
              <span>{{ getElementLabel(el, lang) }}</span>
            </button>
            <span v-if="palElementFilters.length >= 1" class="wb-muted" style="font-size: 11px; white-space: nowrap;">
              {{ isZh ? '同时具备 · 最多 2 项' : 'Match all · max 2' }}
            </span>
          </div>
        </div>

        <div style="display: flex; align-items: center; gap: 8px;">
          <span class="wb-muted" style="font-size: 11.5px; min-width: 30px; flex-shrink: 0;">{{ isZh ? '工种' : 'Work' }}</span>
          <div class="wb-chip-strip" style="display: flex; flex-wrap: wrap; align-items: center; gap: 5px; flex: 1; min-width: 0;">
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': palWorkFilters.length === 0 }"
              style="padding: 3px 8px; font-size: 11.5px;"
              @click="palWorkFilters = []; paldexPage = 1"
            >
              {{ isZh ? '全部' : 'All' }}
            </button>
            <button
              v-for="wk in WORK_KEYS"
              :key="wk"
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': palWorkFilters.includes(wk) }"
              style="padding: 3px 8px; font-size: 11.5px;"
              @click="togglePalWork(wk)"
            >
              <img :src="getWorkIcon(wk)" alt="" style="width: 13px; height: 13px;" />
              <span>{{ getWorkLabel(wk, lang) }}</span>
            </button>
            <span v-if="palWorkFilters.length >= 1" class="wb-muted" style="font-size: 11px; white-space: nowrap;">
              {{ isZh ? '同时具备' : 'Match all' }}
            </span>
          </div>
        </div>
      </div>

      <div v-if="filteredSpecies.length === 0" class="wb-card" style="padding: 28px 16px; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 10px;">
        <span class="wb-muted">{{ isZh ? '没有同时满足当前全部筛选条件的帕鲁。' : 'No Pals match all selected filters.' }}</span>
        <n-button
          size="tiny"
          quaternary
          type="info"
          @click="palElementFilters = []; palWorkFilters = []; palLevelBand = 'all'; palSearch = ''; palIncompleteTwelveOnly = false; paldexPage = 1;"
        >
          <template #icon><RotateCcw :size="12" /></template>
          {{ isZh ? '重置筛选' : 'Reset Filters' }}
        </n-button>
      </div>

      <div v-if="filteredSpecies.length > PALDEX_PAGE_SIZE" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
        <span class="wb-muted" style="font-size: 12px;">
          <template v-if="isZh">匹配 <b class="tabular-nums" style="color: var(--wb-text);">{{ filteredSpecies.length }}</b> 种</template>
          <template v-else><b class="tabular-nums" style="color: var(--wb-text);">{{ filteredSpecies.length }}</b> matched</template>
        </span>
        <n-pagination
          v-model:page="paldexPage"
          :page-size="PALDEX_PAGE_SIZE"
          :item-count="filteredSpecies.length"
          size="small"
        />
      </div>

      <div v-if="filteredSpecies.length > 0" class="wb-card-grid-4">
        <div
          v-for="sp in pagedSpecies"
          :key="sp.id"
          role="button"
          tabindex="0"
          :aria-label="isZh ? `查看 ${sp.nameZh} #${sp.zukanIndex} 图鉴详情` : `Inspect ${sp.nameEn} #${sp.zukanIndex}`"
          class="wb-card wb-card-interactive"
          style="padding: 12px 13px;"
          @click="openPalDetail(sp)"
          @keydown.enter.stop.prevent="(e) => { if (!e.repeat) openPalDetail(sp); }"
          @keydown.space.stop.prevent="(e) => { if (!e.repeat) openPalDetail(sp); }"
        >
          <div style="display: flex; gap: 10px; align-items: center;">
            <PalAvatar :species="sp" :species-id="sp.id" :size="46" :show-element="false" :lang="lang" />
            <div style="flex: 1; min-width: 0;">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                <span class="wb-pal-name-row" style="flex: 1; min-width: 0;">
                  <PalElementIcons :elements="sp.elements" :size="14" :lang="lang" />
                  <strong style="font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                    {{ isZh ? sp.nameZh : sp.nameEn }}
                  </strong>
                </span>
                <span class="wb-muted tabular-nums" style="font-size: 11px; flex-shrink: 0;">#{{ sp.zukanIndex }}</span>
              </div>
              <div style="display: flex; gap: 5px; flex-wrap: wrap; margin-top: 5px;">
                <span
                  v-for="(lv, wk) in sp.workSuitability"
                  :key="wk"
                  style="display: inline-flex; align-items: center; gap: 2px; font-size: 11px; color: var(--wb-text-soft);"
                  :style="palWorkFilters.includes(String(wk) as WorkSuitabilityType) ? 'color: var(--wb-accent-soft); font-weight: 700;' : ''"
                >
                  <img :src="getWorkIcon(String(wk))" alt="" style="width: 12px; height: 12px;" />
                  <span class="tabular-nums">{{ lv }}</span>
                </span>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-top: 5px; font-size: 11px;">
                <span
                  class="wb-lv-pill tabular-nums"
                  :style="{
                    color: evaluateCatchStatus(sp, player.level).color,
                    background: evaluateCatchStatus(sp, player.level).bg,
                    borderColor: evaluateCatchStatus(sp, player.level).border,
                  }"
                >
                  {{ isZh ? evaluateCatchStatus(sp, player.level).compactLvZh : evaluateCatchStatus(sp, player.level).compactLvEn }}
                </span>
                <span v-if="sp.saddleTechLevel" class="wb-muted tabular-nums" style="font-size: 10.5px; flex-shrink: 0;">
                  {{ isZh ? `鞍 Lv.${sp.saddleTechLevel}` : `Gear ${sp.saddleTechLevel}` }}
                </span>
              </div>
              <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 5px; font-size: 11px;">
                <span
                  class="tabular-nums"
                  :style="{ color: getCaptureCount(sp.id) >= 12 ? 'var(--wb-emerald)' : 'var(--wb-gold)' }"
                >
                  {{ Math.min(12, getCaptureCount(sp.id)) }}/12{{ isZh ? ' 捕' : '' }}
                </span>
                <span class="wb-muted tabular-nums">
                  {{
                    getPalBestStats(sp.id).count > 0
                      ? (isZh ? `箱内 ${getPalBestStats(sp.id).count} · IV ${getPalBestStats(sp.id).maxIv}` : `×${getPalBestStats(sp.id).count} · IV ${getPalBestStats(sp.id).maxIv}`)
                      : (isZh ? '暂无' : 'None')
                  }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div v-if="filteredSpecies.length > PALDEX_PAGE_SIZE" style="display: flex; justify-content: center;">
        <n-pagination
          v-model:page="paldexPage"
          :page-size="PALDEX_PAGE_SIZE"
          :item-count="filteredSpecies.length"
          size="small"
        />
      </div>
    </template>

    <!-- Tab 2: 物品与配方 / 料理双向百科 -->
    <template v-else-if="subTab === 'items'">
      <ItemCodexTab
        :extra="extraData"
        :loading="extraLoading"
        :save="save"
        :player="player"
        :guild="guild"
        :server-wide="serverWide"
        :species-map="speciesMap"
        :initial-item-id="focusedItemTargetId"
        :navigation-tick="itemNavTick"
        :lang="lang"
        @open-pal="openPalById"
        @breed-target="(id) => emit('breed-target', id)"
      />
    </template>

    <!-- Tab 3: 被动词条与基因获取 + 仓库反查 -->
    <template v-else-if="subTab === 'passive'">
      <div class="wb-card-grid-2" style="align-items: start;">
        <section class="wb-card" style="display: flex; flex-direction: column; gap: 10px;">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
            <strong style="font-size: 13.5px;">{{ isZh ? '被动词条与基因来源（点选查看获取与箱内持宠）' : 'Passive Skills & Acquisition (Click to inspect)' }}</strong>
            <span class="wb-muted tabular-nums" style="font-size: 11.5px;">{{ filteredPassives.length }} {{ isZh ? '条' : 'skills' }}</span>
          </div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
            <n-input v-model:value="passiveSearch" size="small" clearable style="flex: 1; min-width: 150px;" :placeholder="isZh ? '搜词条名、效果或获取途径...' : 'Search passive, effect, or source…'" />
            <n-select
              v-model:value="passiveSortBy"
              size="small"
              style="width: 154px;"
              :options="isZh ? [
                { label: '品质优先排序', value: 'tier' },
                { label: '仓库持有最多', value: 'owned_desc' },
                { label: '按名称排序', value: 'name' },
              ] : [
                { label: 'Tier First', value: 'tier' },
                { label: 'Most Owned', value: 'owned_desc' },
                { label: 'Name A–Z', value: 'name' },
              ]"
            />
            <n-radio-group v-model:value="passiveTierFilter" size="small">
              <n-radio-button value="all">{{ isZh ? '全部' : 'All' }}</n-radio-button>
              <n-radio-button value="rainbow">{{ isZh ? '虹' : 'RB' }}</n-radio-button>
              <n-radio-button value="gold">{{ isZh ? '金' : 'G' }}</n-radio-button>
              <n-radio-button value="white">{{ isZh ? '白' : 'W' }}</n-radio-button>
              <n-radio-button value="negative">{{ isZh ? '负' : 'Neg' }}</n-radio-button>
            </n-radio-group>
          </div>
          <div style="display: flex; flex-wrap: wrap; gap: 5px;">
            <button
              v-for="f in PASSIVE_ACQUISITION_FILTERS"
              :key="f.key"
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': passiveSourceFilter === f.key }"
              style="padding: 3px 9px; font-size: 11.5px;"
              @click="passiveSourceFilter = f.key"
            >
              {{ isZh ? f.label : (PASSIVE_ACQ_FILTER_EN[f.key] ?? f.label) }}
            </button>
          </div>
          <div style="max-height: 540px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; padding-right: 2px;">
            <div
              v-for="p in filteredPassives"
              :key="p.id"
              role="button"
              tabindex="0"
              :aria-pressed="focusedPassiveId === p.id"
              class="wb-list-item-interactive"
              :class="{ 'is-selected': focusedPassiveId === p.id }"
              @click="focusedPassiveId = p.id"
              @keydown.enter.prevent="focusedPassiveId = p.id"
              @keydown.space.prevent="focusedPassiveId = p.id"
            >
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
                <span style="display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                  <PassiveBadge :skill-id="p.id" :skill-map="passiveMap" :lang="lang" />
                  <span
                    class="wb-acq-pill"
                    :class="`is-${getPassiveAcquisition(p).channel}`"
                  >
                    {{ passiveAcqLabel(getPassiveAcquisition(p)) }}
                  </span>
                </span>
                <span
                  v-if="(ownedPassiveCountMap.get(p.id) ?? 0) > 0"
                  class="tabular-nums"
                  style="font-size: 11.5px; color: var(--wb-emerald); font-weight: 600;"
                >
                  {{ isZh ? `箱内 ${ownedPassiveCountMap.get(p.id)} 只` : `${ownedPassiveCountMap.get(p.id)} owned` }}
                </span>
                <span v-else class="wb-muted" style="font-size: 11px;">{{ isZh ? '暂无' : 'None' }}</span>
              </div>
              <div class="wb-muted" style="font-size: 11.5px; margin-top: 4px;">
                {{ stripUeRichText(isZh ? p.descZh : (p.descEn || p.descZh)) }}
              </div>
            </div>
          </div>
        </section>

        <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
          <div
            v-if="focusedPassiveDef && focusedPassiveAcq"
            class="wb-acq-detail-box"
          >
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
              <span style="display: inline-flex; align-items: center; gap: 6px;">
                <PassiveBadge :skill-id="focusedPassiveDef.id" :skill-map="passiveMap" :lang="lang" />
                <span class="wb-acq-pill" :class="`is-${focusedPassiveAcq.channel}`">
                  {{ passiveAcqLabel(focusedPassiveAcq) }}
                </span>
              </span>
              <span v-if="focusedPassiveAcq.surgeryDirect" style="font-size: 11px; color: var(--wb-accent-soft); font-weight: 600;">
                {{ isZh ? '手术台可直打 · 省配种位' : 'Surgery Table Direct · Saves cakes' }}
              </span>
            </div>
            <div style="font-size: 12px; color: var(--wb-text); line-height: 1.55; margin-top: 6px;">
              <strong style="color: var(--wb-muted);">{{ isZh ? '获取方式：' : 'How to get: ' }}</strong>{{ passiveAcqMethod(focusedPassiveAcq, focusedPassiveDef.id) }}
            </div>
          </div>

          <div style="display: flex; justify-content: space-between; align-items: center;">
            <strong style="font-size: 13.5px;">{{ isZh ? '实档持有此词条的帕鲁' : 'Pals With This Passive in Your Save' }}</strong>
            <span class="wb-muted tabular-nums" style="font-size: 12px;">
              {{ allPalsWithFocusedPassive.length }}{{ isZh ? ' 只' : '' }}<template v-if="allPalsWithFocusedPassive.length > 60"> ({{ isZh ? '显示前 60 只' : 'top 60' }})</template>
            </span>
          </div>
          <n-empty v-if="palsWithFocusedPassive.length === 0" :description="isZh ? '当前存档仓库内暂未找到携带该词条的帕鲁' : 'No Pals with this passive in your box'" />
          <div v-else style="display: flex; flex-direction: column; gap: 6px; max-height: 460px; overflow-y: auto;">
            <div
              v-for="pal in palsWithFocusedPassive"
              :key="pal.instanceId"
              style="display: flex; justify-content: space-between; align-items: center; padding: 8px 10px; border-radius: 8px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);"
            >
              <div style="display: flex; align-items: center; gap: 8px;">
                <PalAvatar :species="speciesMap.get(pal.speciesId)" :species-id="pal.speciesId" :size="32" :lang="lang" />
                <div>
                  <span class="wb-pal-name-row">
                    <PalElementIcons :elements="speciesMap.get(pal.speciesId)?.elements" :size="13" :lang="lang" />
                    <strong style="font-size: 13px;">{{ formatSpeciesDisplayName(pal.speciesId, speciesMap, lang) }}</strong>
                  </span>
                  <div class="wb-muted" style="font-size: 11.5px;">
                    Lv.{{ pal.level }} · {{ formatPalContainerLabel(pal.location, lang) }}
                  </div>
                </div>
              </div>
              <n-button size="tiny" secondary type="info" @click="emit('locate-pal', pal)">
                <template #icon><LocateFixed :size="12" /></template>
                {{ isZh ? '在帕鲁箱定位' : 'Locate in Box' }}
              </n-button>
            </div>
          </div>
        </section>
      </div>
    </template>

    <!-- Tab 3: 主动技能、果实农园与应用技能书获取 -->
    <template v-else>
      <div class="wb-toolbar" style="flex-direction: column; align-items: stretch; gap: 10px;">
        <div style="display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between;">
          <n-input v-model:value="activeSearch" size="small" clearable style="width: 240px;" :placeholder="isZh ? '搜技能名或说明...' : 'Search skill or description…'">
            <template #prefix><Search :size="13" /></template>
          </n-input>
          <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px;">
            <span class="wb-muted tabular-nums" style="font-size: 12px;">
              {{ isZh ? '匹配' : 'Matched' }} <b style="color: var(--wb-text);">{{ filteredActiveSkills.length }}</b>{{ isZh ? ' 个' : '' }}
            </span>
            <n-radio-group v-model:value="activeMetaFilter" size="small">
              <n-radio-button value="all">{{ isZh ? '全部口碑' : 'All Ratings' }}</n-radio-button>
              <n-radio-button value="rec">{{ isZh ? '推荐果实' : 'Meta Fruits' }}</n-radio-button>
              <n-radio-button value="trap">{{ isZh ? '避坑陷阱' : 'Traps' }}</n-radio-button>
            </n-radio-group>
            <n-radio-group v-model:value="activeFruitFilter" size="small">
              <n-radio-button value="all">{{ isZh ? '全部' : 'All' }}</n-radio-button>
              <n-radio-button value="fruit">{{ isZh ? '果实可学' : 'Has Fruit' }}</n-radio-button>
              <n-radio-button value="no_fruit">{{ isZh ? '无果实/专属' : 'Exclusive' }}</n-radio-button>
            </n-radio-group>
            <n-select
              v-model:value="activeSortBy"
              size="small"
              style="width: 168px;"
              :options="isZh ? [
                { label: '威力从高到低', value: 'power_desc' },
                { label: '冷却 CT 从短到长', value: 'ct_asc' },
                { label: '秒均威力 (威力/CT)', value: 'dps_desc' },
              ] : [
                { label: 'Power Desc', value: 'power_desc' },
                { label: 'Cooldown Asc', value: 'ct_asc' },
                { label: 'Power / Cooldown', value: 'dps_desc' },
              ]"
            />
          </div>
        </div>
        <div class="wb-chip-strip" style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;">
          <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 5px;">
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': activeElementFilter === 'all' }"
              style="padding: 3px 8px; font-size: 11.5px;"
              @click="activeElementFilter = 'all'"
            >
              {{ isZh ? '全部属性' : 'All' }}
            </button>
            <button
              v-for="el in ELEMENT_KEYS"
              :key="el"
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': activeElementFilter === el }"
              style="padding: 3px 8px; font-size: 11.5px;"
              @click="activeElementFilter = activeElementFilter === el ? 'all' : el"
            >
              <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
              <span>{{ getElementLabel(el, lang) }}</span>
            </button>
          </div>
          <div style="display: flex; gap: 6px; flex-wrap: wrap;">
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': activeGuideDrawer === 'orchard' }"
              style="padding: 3px 9px; font-size: 11.5px;"
              @click="activeGuideDrawer = activeGuideDrawer === 'orchard' ? 'none' : 'orchard'"
            >
              {{ isZh ? '果实农园突变速查' : 'Fruit Orchard Mutations' }}
            </button>
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': activeGuideDrawer === 'books' }"
              style="padding: 3px 9px; font-size: 11.5px;"
              @click="activeGuideDrawer = activeGuideDrawer === 'books' ? 'none' : 'books'"
            >
              {{ isZh ? '应用技能书 5 大刷法' : 'Applied Work Books' }}
            </button>
          </div>
        </div>
      </div>

      <!-- 可展开的速查面板：技能果实农园突变表 / 应用技能书获取渠道 -->
      <section v-if="activeGuideDrawer === 'orchard'" class="wb-card wb-acq-drawer">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
          <strong style="font-size: 13.5px; color: var(--wb-text-strong);">{{ isZh ? '技能果实农园 · 第 3 槽同属性突变速查' : 'Skill Fruit Orchard · 3rd-Slot Element Mutations' }}</strong>
          <span class="wb-muted" style="font-size: 11.5px;">{{ isZh ? '种任意同属性果实，收获时第 3 槽有概率突变出高阶稀有果实；拿到 1 颗后再种回农园即可无限量产' : 'Plant any fruit of that element — slot 3 can mutate into a rare fruit. Replant once to farm infinitely.' }}</span>
        </div>
        <div class="wb-card-grid-3" style="margin-top: 10px;">
          <div v-for="row in FRUIT_ORCHARD_HIGHLIGHTS" :key="row.element" class="wb-acq-mini-card">
            <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 5px;">
              <img :src="getElementIcon(row.element)" alt="" style="width: 15px; height: 15px;" />
              <strong style="font-size: 12.5px; color: var(--wb-text);">{{ isZh ? `${getElementLabel(row.element, lang)}系农园` : `${getElementLabel(row.element, lang)} Orchard` }}</strong>
            </div>
            <div class="wb-muted" style="font-size: 11.5px;">{{ isZh ? row.seedHintZh : (FRUIT_ORCHARD_EN[row.element]?.seedHint ?? row.seedHintZh) }}</div>
            <div style="display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px;">
              <button
                v-for="t in row.targets"
                :key="t.skillId"
                type="button"
                class="wb-acq-target-btn"
                @click="activeSkillMap.get(t.skillId) && openActiveSkillModal(activeSkillMap.get(t.skillId)!, false)"
              >
                → {{ isZh ? t.nameZh : (FRUIT_ORCHARD_EN[row.element]?.targets[t.skillId] ?? t.nameZh) }}
              </button>
            </div>
          </div>
        </div>
      </section>

      <section v-else-if="activeGuideDrawer === 'books'" class="wb-card wb-acq-drawer">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
          <strong style="font-size: 13.5px; color: var(--wb-text-strong);">{{ isZh ? '应用技能书（工作适应性 +1）五大实机获取渠道' : 'Applied Work Books (+1 Work Suitability) — Top 5 Sources' }}</strong>
          <span class="wb-muted" style="font-size: 11.5px;">{{ isZh ? '用于把「天生暗系夜行」打工宠拉满工作等级，省下吸血鬼槽' : 'Use on naturally nocturnal Dark workers to hit max suitability without Vampiric' }}</span>
        </div>
        <div class="wb-card-grid-3" style="margin-top: 10px;">
          <div v-for="(ch, idx) in WORK_BOOK_ACQUISITION_CHANNELS" :key="ch.titleZh" class="wb-acq-mini-card">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 4px;">
              <strong style="font-size: 12.5px; color: var(--wb-text);">{{ isZh ? ch.titleZh : (WORK_BOOK_CHANNEL_EN[idx]?.title ?? ch.titleZh) }}</strong>
              <n-tag size="tiny" :bordered="false" style="background: var(--wb-accent-bg); color: var(--wb-accent-soft);">{{ isZh ? ch.tagZh : (WORK_BOOK_CHANNEL_EN[idx]?.tag ?? ch.tagZh) }}</n-tag>
            </div>
            <div class="wb-muted" style="font-size: 11.5px; line-height: 1.5;">{{ isZh ? ch.summaryZh : (WORK_BOOK_CHANNEL_EN[idx]?.summary ?? ch.summaryZh) }}</div>
            <div style="font-size: 11px; color: var(--wb-emerald-soft); margin-top: 5px; line-height: 1.45;">{{ isZh ? '技巧：' : 'Tip: ' }}{{ isZh ? ch.tipZh : (WORK_BOOK_CHANNEL_EN[idx]?.tip ?? ch.tipZh) }}</div>
          </div>
        </div>
      </section>

      <div class="wb-card-grid-3">
        <div
          v-for="sk in pagedActiveSkills"
          :key="sk.id"
          role="button"
          tabindex="0"
          class="wb-card wb-card-interactive"
          style="padding: 12px 14px; display: flex; flex-direction: column;"
          @click="openActiveSkillModal(sk, false)"
          @keydown.enter.prevent="openActiveSkillModal(sk, false)"
          @keydown.space.prevent="openActiveSkillModal(sk, false)"
        >
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
            <span style="display: inline-flex; align-items: center; gap: 6px;">
              <img v-if="sk.element !== 'None'" :src="getElementIcon(sk.element)" alt="" style="width: 16px; height: 16px;" />
              <strong style="font-size: 13.5px;">{{ isZh ? sk.nameZh : sk.nameEn }}</strong>
            </span>
            <span style="display: inline-flex; gap: 5px; font-size: 11px; align-items: center; flex-shrink: 0;">
              <span
                v-if="ACTIVE_SKILL_META_MAP.get(sk.id)"
                class="wb-sk-tier-pill"
                :class="{
                  'is-t0': ACTIVE_SKILL_META_MAP.get(sk.id)?.tier === 't0_fruit',
                  'is-t1': ACTIVE_SKILL_META_MAP.get(sk.id)?.tier === 't1_fruit',
                  'is-gen': ACTIVE_SKILL_META_MAP.get(sk.id)?.tier === 'genetic_only',
                  'is-trap': ACTIVE_SKILL_META_MAP.get(sk.id)?.tier === 'trap',
                }"
              >
                {{ isZh ? ACTIVE_SKILL_META_MAP.get(sk.id)!.badgeZh : (SKILL_META_EN[sk.id]?.badge ?? ACTIVE_SKILL_META_MAP.get(sk.id)!.badgeZh) }}
              </span>
              <span v-else-if="sk.hasSkillFruit" style="color: var(--wb-emerald);">{{ isZh ? '果实' : 'Fruit' }}</span>
              <span v-if="sk.isUnique" style="color: var(--wb-gold);">{{ isZh ? '专属' : 'Unique' }}</span>
            </span>
          </div>
          <div class="wb-muted tabular-nums" style="font-size: 11.5px; margin-top: 5px;">
            {{ isZh ? '威力' : 'PWR' }} <b style="color: var(--wb-text-soft);">{{ sk.power }}</b> · CT <b style="color: var(--wb-text-soft);">{{ sk.cooldown }}s</b>
          </div>
          <div class="wb-muted" style="font-size: 11.5px; margin-top: 4px; line-height: 1.45; flex: 1;">
            {{ stripUeRichText(isZh ? sk.descZh : (sk.descEn || sk.descZh)) }}
          </div>
          <div
            class="wb-skill-acq-foot"
            :class="`is-${activeSkillAcqLabel(sk).kind}`"
          >
            {{ isZh ? '获取：' : 'Source: ' }}{{ activeSkillAcqLabel(sk).label }}
          </div>
        </div>
      </div>

      <div v-if="filteredActiveSkills.length > ACTIVE_PAGE_SIZE" style="display: flex; justify-content: center;">
        <n-pagination
          v-model:page="activeSkillPage"
          :page-size="ACTIVE_PAGE_SIZE"
          :item-count="filteredActiveSkills.length"
          size="small"
        />
      </div>
    </template>

    <!-- 帕鲁全图鉴详情弹窗 -->
    <n-modal
      v-if="showPalDetailModal"
      :show="showPalDetailModal"
      preset="card"
      transform-origin="center"
      :auto-focus="false"
      style="width: min(820px, 95vw);"
      :title="selectedSpecies ? `#${selectedSpecies.zukanIndex} ${isZh ? selectedSpecies.nameZh : selectedSpecies.nameEn}` : ''"
      @update:show="(v) => { if (!v) emit('close-modal'); }"
    >
      <template v-if="canStepBack" #header-extra>
        <n-button size="tiny" secondary style="margin-right: 8px;" @click="emit('step-back')">
          ← {{ backLabel || (isZh ? '返回上一项' : 'Back') }}
        </n-button>
      </template>
      <div v-if="selectedSpecies" class="wb-modal-scroll-body" style="display: flex; flex-direction: column; gap: 14px;">
        <div style="display: flex; gap: 14px; align-items: center; flex-wrap: wrap;">
          <PalAvatar :species="selectedSpecies" :species-id="selectedSpecies.id" :size="68" :lang="lang" />
          <div style="flex: 1; min-width: 220px;">
            <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap;">
              <span v-for="el in selectedSpecies.elements" :key="el" class="wb-pill-stat">
                <img :src="getElementIcon(el)" alt="" style="width: 14px; height: 14px;" />
                {{ getElementLabel(el, lang) }}
              </span>
              <span v-if="selectedSpecies.elements.length === 0" class="wb-pill-stat">
                {{ isZh ? '无元素' : 'Typeless' }}
              </span>
              <span class="wb-pill-stat tabular-nums">{{ isZh ? '配种值' : 'Rank' }} {{ selectedSpecies.combiRank }}</span>
              <span class="wb-pill-stat tabular-nums">
                {{ isZh ? '12捕' : 'Cap' }} {{ Math.min(12, getCaptureCount(selectedSpecies.id)) }}/12
              </span>
            </div>
            <div class="wb-muted tabular-nums" style="font-size: 12px; margin-top: 8px;">
              {{ isZh ? `血量 ${selectedSpecies.baseHp ?? '--'} · 攻击 ${selectedSpecies.baseAttack ?? '--'} · 防御 ${selectedSpecies.baseDefense ?? '--'} · 食量 ${selectedSpecies.foodAmount}` : `HP ${selectedSpecies.baseHp ?? '--'} · ATK ${selectedSpecies.baseAttack ?? '--'} · DEF ${selectedSpecies.baseDefense ?? '--'} · Food ${selectedSpecies.foodAmount}` }}
            </div>
            <div
              v-if="selectedSpeciesExtra && (selectedSpeciesExtra.runSpeed || (selectedSpeciesExtra.isRideable && (selectedSpeciesExtra.rideSprintSpeed || selectedSpeciesExtra.swimDashSpeed)) || selectedSpeciesExtra.stamina || selectedSpeciesExtra.size)"
              class="wb-muted tabular-nums"
              style="font-size: 11.5px; margin-top: 4px; display: flex; flex-wrap: wrap; gap: 8px;"
            >
              <span v-if="selectedSpeciesExtra.swimDashSpeed">
                {{ isZh ? '水冲' : 'Swim Dash' }} <b style="color: var(--wb-sky-soft);">{{ selectedSpeciesExtra.swimDashSpeed }}</b><template v-if="selectedSpeciesExtra.swimSpeed"> ({{ isZh ? '游' : 'Swim' }} {{ selectedSpeciesExtra.swimSpeed }})</template><span v-if="selectedSpeciesExtra.isWaterMount" style="color: var(--wb-emerald-soft); font-weight: 600;"> · {{ isZh ? '水上不耗耐' : '∞ Water Sta' }}</span>
              </span>
              <span v-if="selectedSpeciesExtra.isRideable && selectedSpeciesExtra.rideSprintSpeed">
                {{ selectedSpeciesExtra.isWaterMount ? (isZh ? '陆冲' : 'Land Sprint') : (isZh ? '骑乘冲刺' : 'Sprint') }} <b style="color: var(--wb-accent-soft);">{{ selectedSpeciesExtra.rideSprintSpeed }}</b>
              </span>
              <span v-if="selectedSpeciesExtra.runSpeed">
                {{ isZh ? '跑速' : 'Run' }} <b style="color: var(--wb-text-soft);">{{ selectedSpeciesExtra.runSpeed }}</b>
              </span>
              <span v-if="selectedSpeciesExtra.transportSpeed">
                {{ isZh ? '搬运速' : 'Transport' }} <b style="color: var(--wb-text-soft);">{{ selectedSpeciesExtra.transportSpeed }}</b>
              </span>
              <span v-if="selectedSpeciesExtra.stamina">
                {{ selectedSpeciesExtra.isWaterMount ? (isZh ? '陆地耐力' : 'Land Stamina') : (isZh ? '耐力' : 'Stamina') }} <b style="color: var(--wb-text-soft);">{{ selectedSpeciesExtra.stamina }}</b>
              </span>
              <span v-if="selectedSpeciesExtra.size">
                {{ isZh ? '体格' : 'Size' }} <b style="color: var(--wb-text-soft);">{{ selectedSpeciesExtra.size }}</b>
              </span>
              <span v-if="selectedSpeciesExtra.maxFullStomach">
                {{ isZh ? '饱食上限' : 'Stomach' }} <b style="color: var(--wb-text-soft);">{{ selectedSpeciesExtra.maxFullStomach }}</b>
              </span>
            </div>
            <div
              v-if="Object.keys(selectedSpecies.workSuitability).length > 0"
              style="display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px;"
            >
              <span
                v-for="(lv, wk) in selectedSpecies.workSuitability"
                :key="wk"
                style="display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; color: var(--wb-text); background: var(--wb-surface-2); padding: 2px 8px; border-radius: var(--wb-r-sm); border: 1px solid var(--wb-border);"
              >
                <img :src="getWorkIcon(String(wk))" alt="" style="width: 13px; height: 13px;" />
                <span>{{ getWorkLabel(String(wk) as WorkSuitabilityType, lang) }}</span>
                <b class="tabular-nums" style="color: var(--wb-accent-soft);">Lv.{{ lv }}</b>
              </span>
            </div>
          </div>
          <div style="display: flex; gap: 6px; flex-wrap: wrap;">
            <n-button size="small" type="primary" secondary @click="showPalDetailModal = false; emit('breed-target', selectedSpecies.id)">
              <template #icon><GitFork :size="13" /></template>
              {{ isZh ? '算词条路线' : 'Plan Passives' }}
            </n-button>
            <n-button size="small" secondary @click="showPalDetailModal = false; emit('lookup-species', selectedSpecies.id)">
              {{ isZh ? '查双亲公式' : 'Find Parents' }}
            </n-button>
            <n-button
              v-if="bossSpeciesSet.has(selectedSpecies.id.toLowerCase())"
              size="small"
              type="info"
              secondary
              @click="showPalDetailModal = false; emit('locate-boss', selectedSpecies.id)"
            >
              <template #icon><Compass :size="13" /></template>
              {{ isZh ? '在地图看头目' : 'Boss Pin' }}
            </n-button>
          </div>
        </div>

        <!-- 1.1 实机野生等级、捕获难度、推荐帕鲁球与鞍具解锁状态 -->
        <div
          v-if="selectedSpeciesCatchInfo"
          class="wb-level-strip"
        >
          <div class="wb-level-strip-item">
            <span
              class="wb-lv-pill tabular-nums"
              :style="{
                color: selectedSpeciesCatchInfo.color,
                background: selectedSpeciesCatchInfo.bg,
                borderColor: selectedSpeciesCatchInfo.border,
              }"
            >
              {{ isZh ? selectedSpeciesCatchInfo.badgeZh : selectedSpeciesCatchInfo.badgeEn }}
            </span>
            <span class="tabular-nums" style="font-size: 12.5px; color: var(--wb-text);">
              {{ isZh ? selectedSpeciesCatchInfo.rangeTextZh : selectedSpeciesCatchInfo.rangeTextEn }}
            </span>
          </div>
          <div class="wb-level-strip-meta">
            <span
              v-if="selectedSpeciesCatchInfo.recommendedSphere"
              class="wb-sphere-chip tabular-nums"
            >
              <img :src="selectedSpeciesCatchInfo.recommendedSphere.iconPath" alt="" style="width: 15px; height: 15px; object-fit: contain;" />
              <span>{{ isZh ? `推荐 ${selectedSpeciesCatchInfo.recommendedSphere.nameZh}` : `Rec. ${selectedSpeciesCatchInfo.recommendedSphere.nameEn}` }}</span>
            </span>
            <span
              v-if="selectedSpeciesSaddleStatus"
              class="wb-lv-pill tabular-nums"
              :style="
                selectedSpeciesSaddleStatus.unlocked
                  ? { color: 'var(--wb-emerald-soft)', background: 'var(--wb-emerald-bg)', borderColor: 'var(--wb-emerald-border)' }
                  : { color: 'var(--wb-gold-soft)', background: 'var(--wb-gold-bg)', borderColor: 'var(--wb-gold-border)' }
              "
            >
              {{ isZh ? `鞍具/装备 · ${selectedSpeciesSaddleStatus.labelZh}` : `Gear · ${selectedSpeciesSaddleStatus.labelEn}` }}
            </span>
          </div>
        </div>

        <!-- 1.1 官方栖息区域精准分布图（8K 瓦片 + 1600% 缩放 + 昼/夜 + 主岛/世界树双图 + 传送点地标 + 头目坐标） -->
        <PalHabitatMap
          :species-id="selectedSpecies.id"
          :species-name="isZh ? selectedSpecies.nameZh : selectedSpecies.nameEn"
          :species-icon="selectedSpecies.iconPath"
          :habitat="selectedSpeciesHabitat"
          :loading="habitatLoading"
          :has-field-boss="bossSpeciesSet.has(selectedSpecies.id.toLowerCase())"
          :fast-travel-markers="fastTravelMarkers"
          :acquisition-kind="selectedSpecies.acquisitionKind"
          :acquisition-summary-zh="selectedSpecies.acquisitionSummaryZh"
          :acquisition-summary-en="selectedSpecies.acquisitionSummaryEn"
          :player-level="player.level"
          :lang="lang"
          @locate-boss="showPalDetailModal = false; emit('locate-boss', selectedSpecies.id)"
          @breed-lookup="showPalDetailModal = false; emit('lookup-species', selectedSpecies.id)"
        />

        <!-- 1.1 常规/解体掉落 & 家畜牧场产出（点物品直跳物品与配方双向反查） -->
        <div
          v-if="selectedSpeciesExtra && ((selectedSpeciesExtra.drops?.length ?? 0) > 0 || (selectedSpeciesExtra.ranchDrops?.length ?? 0) > 0 || (selectedSpeciesExtra.specialDrops?.length ?? 0) > 0)"
          style="padding: 10px 12px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); display: flex; flex-direction: column; gap: 8px;"
        >
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
            <strong style="font-size: 12.5px; color: var(--wb-text);">
              {{ isZh ? '击杀 / 解体掉落与牧场产出' : 'Drops, Butcher Yields & Ranch' }}
            </strong>
            <span class="wb-muted" style="font-size: 11px;">
              {{ isZh ? '点击物品直查用途、配方与全部产宠' : 'Click any item for recipes & all sources' }}
            </span>
          </div>

          <div v-if="selectedSpeciesExtra.drops.length > 0" style="display: flex; flex-wrap: wrap; gap: 6px;">
            <button
              v-for="(d, dIdx) in selectedSpeciesExtra.drops"
              :key="`${d.itemId}-${dIdx}`"
              type="button"
              class="wb-mat-chip"
              @click="jumpToItemCodex(d.itemId)"
            >
              <img
                v-if="extraItemMap.get(d.itemId)?.iconPath"
                :src="extraItemMap.get(d.itemId)!.iconPath"
                alt=""
                style="width: 16px; height: 16px; object-fit: contain; flex-shrink: 0;"
              />
              <span>{{ extraItemMap.get(d.itemId) ? (isZh ? extraItemMap.get(d.itemId)!.nameZh : extraItemMap.get(d.itemId)!.nameEn) : d.itemId }}</span>
              <b class="tabular-nums" :style="{ color: d.rate >= 100 ? 'var(--wb-emerald)' : 'var(--wb-gold-soft)' }">
                {{ formatDropQty(d.minQty, d.maxQty) }} · {{ d.rate }}%
              </b>
            </button>
          </div>

          <div
            v-if="selectedSpeciesExtra.ranchDrops && selectedSpeciesExtra.ranchDrops.length > 0"
            style="display: flex; align-items: center; flex-wrap: wrap; gap: 6px; padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.06);"
          >
            <span class="wb-item-micro-tag is-ranch" style="font-size: 11px; padding: 2px 7px;">
              {{ isZh ? '家畜牧场产出' : 'Ranch Output' }}
            </span>
            <button
              v-for="rid in selectedSpeciesExtra.ranchDrops"
              :key="rid"
              type="button"
              class="wb-mat-chip"
              @click="jumpToItemCodex(rid)"
            >
              <img
                v-if="extraItemMap.get(rid)?.iconPath"
                :src="extraItemMap.get(rid)!.iconPath"
                alt=""
                style="width: 16px; height: 16px; object-fit: contain; flex-shrink: 0;"
              />
              <span>{{ extraItemMap.get(rid) ? (isZh ? extraItemMap.get(rid)!.nameZh : extraItemMap.get(rid)!.nameEn) : rid }}</span>
            </button>
          </div>

          <div
            v-if="selectedSpeciesExtra.specialDrops && selectedSpeciesExtra.specialDrops.length > 0"
            style="padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.06);"
          >
            <div style="display: flex; align-items: center; justify-content: space-between;">
              <span class="wb-muted" style="font-size: 11.5px;">
                {{ isZh ? `头目 / 觉醒 / 世界树 Lv.70+ 追加掉落（${selectedSpeciesExtra.specialDrops.length} 项）` : `Alpha / Awakening / Tree 70+ Extra Drops (${selectedSpeciesExtra.specialDrops.length})` }}
              </span>
              <n-button size="tiny" quaternary type="info" @click="showPalSpecialDrops = !showPalSpecialDrops">
                {{ showPalSpecialDrops ? (isZh ? '收起' : 'Hide') : (isZh ? '展开' : 'Show') }}
              </n-button>
            </div>
            <div v-if="showPalSpecialDrops" style="display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px;">
              <button
                v-for="(d, sIdx) in selectedSpeciesExtra.specialDrops"
                :key="`sp-${d.itemId}-${sIdx}`"
                type="button"
                class="wb-mat-chip"
                @click="jumpToItemCodex(d.itemId)"
              >
                <img
                  v-if="extraItemMap.get(d.itemId)?.iconPath"
                  :src="extraItemMap.get(d.itemId)!.iconPath"
                  alt=""
                  style="width: 16px; height: 16px; object-fit: contain; flex-shrink: 0;"
                />
                <span class="wb-muted" style="font-size: 10.5px;">[{{ formatDropCond(d.condition) }}]</span>
                <span>{{ extraItemMap.get(d.itemId) ? (isZh ? extraItemMap.get(d.itemId)!.nameZh : extraItemMap.get(d.itemId)!.nameEn) : d.itemId }}</span>
                <b class="tabular-nums" style="color: var(--wb-gold-soft);">{{ formatDropQty(d.minQty, d.maxQty) }} · {{ d.rate }}%</b>
              </button>
            </div>
          </div>
        </div>

        <!-- 快捷配种双亲预览（点击直达全部公式） -->
        <div
          v-if="selectedSpeciesBreedingPreview.total > 0"
          style="padding: 10px 12px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);"
        >
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
            <strong style="font-size: 12.5px; display: inline-flex; align-items: center; gap: 6px;">
              <GitFork :size="13" style="color: var(--wb-accent);" />
              {{ isZh ? `常用配种双亲（共 ${selectedSpeciesBreedingPreview.total} 组）` : `Top Breeding Pairs (${selectedSpeciesBreedingPreview.total} total)` }}
            </strong>
            <n-button size="tiny" quaternary type="info" @click="showPalDetailModal = false; emit('lookup-species', selectedSpecies.id)">
              {{ isZh ? '查看全部配方' : 'View All' }}
            </n-button>
          </div>
          <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(265px, 1fr)); gap: 6px;">
            <div
              v-for="pair in selectedSpeciesBreedingPreview.topPairs"
              :key="`${pair.a.id}|${pair.b.id}`"
              style="display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 5px 8px; border-radius: 7px; background: rgba(11,19,21,0.72); border: 1px solid rgba(148,179,174,0.14); font-size: 12px;"
            >
              <span style="display: inline-flex; align-items: center; gap: 4px; min-width: 0;">
                <PalAvatar :species="pair.a" :species-id="pair.a.id" :size="20" :lang="lang" />
                <PalElementIcons :elements="pair.a.elements" :size="11" :gap="1" :lang="lang" />
                <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">{{ isZh ? pair.a.nameZh : pair.a.nameEn }}</span>
                <span class="wb-muted">×</span>
                <PalAvatar :species="pair.b" :species-id="pair.b.id" :size="20" :lang="lang" />
                <PalElementIcons :elements="pair.b.elements" :size="11" :gap="1" :lang="lang" />
                <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">{{ isZh ? pair.b.nameZh : pair.b.nameEn }}</span>
              </span>
              <n-tag v-if="pair.isUnique" size="tiny" type="warning" :bordered="false">{{ isZh ? '固定' : 'Unique' }}</n-tag>
              <n-tag v-else-if="pair.ownedPairScore === 2" size="tiny" type="success" :bordered="false">{{ isZh ? '已有' : 'Owned' }}</n-tag>
            </div>
          </div>
        </div>

        <div style="padding: 10px 12px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);">
          <div style="display: flex; align-items: center; gap: 6px; font-weight: 600; font-size: 13px;">
            <Sparkles :size="14" style="color: var(--wb-gold);" />
            {{ isZh ? '伙伴技能：' : 'Partner Skill: ' }}{{ (isZh ? selectedSpecies.partnerSkillNameZh : (selectedSpecies.partnerSkillNameEn || selectedSpecies.partnerSkillNameZh)) || '--' }}
          </div>
          <div class="wb-muted" style="font-size: 12px; margin-top: 4px; line-height: 1.5;">
            {{ stripUeRichText(isZh ? selectedSpecies.partnerSkillDescZh : (selectedSpecies.partnerSkillDescEn || selectedSpecies.partnerSkillDescZh)) }}
          </div>
        </div>

        <div v-if="(selectedSpecies.learnset?.length ?? 0) > 0">
          <div style="font-size: 12.5px; font-weight: 600; margin-bottom: 6px; display: flex; align-items: center; gap: 6px;">
            <Swords :size="14" style="color: var(--wb-danger);" />
            {{ isZh ? '升级可学主动技能' : 'Level-Up Active Skills' }}
          </div>
          <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 6px;">
            <div
              v-for="ls in selectedSpecies.learnset"
              :key="ls.skillId"
              role="button"
              tabindex="0"
              class="wb-card wb-card-interactive"
              style="padding: 6px 8px; border-radius: 8px; font-size: 12px;"
              :title="isZh ? '点击反查该技能的全部可学帕鲁' : 'Click to view all Pals learning this move'"
              @click="openSkillFromDetail(ls.skillId)"
              @keydown.enter.prevent="openSkillFromDetail(ls.skillId)"
              @keydown.space.prevent="openSkillFromDetail(ls.skillId)"
            >
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <span style="display: inline-flex; align-items: center; gap: 4px;">
                  <img
                    v-if="activeSkillMap.get(ls.skillId)?.element && activeSkillMap.get(ls.skillId)?.element !== 'None'"
                    :src="getElementIcon(activeSkillMap.get(ls.skillId)!.element as PalElementType)"
                    alt=""
                    style="width: 13px; height: 13px;"
                  />
                  <strong>{{ (isZh ? activeSkillMap.get(ls.skillId)?.nameZh : activeSkillMap.get(ls.skillId)?.nameEn) ?? ls.skillId }}</strong>
                </span>
                <span class="wb-muted tabular-nums">Lv.{{ ls.level }}</span>
              </div>
              <div v-if="activeSkillMap.get(ls.skillId)" class="wb-muted tabular-nums" style="font-size: 11px; margin-top: 2px;">
                {{ isZh ? '威力' : 'PWR' }} {{ activeSkillMap.get(ls.skillId)!.power }} · CT {{ activeSkillMap.get(ls.skillId)!.cooldown }}s
              </div>
            </div>
          </div>
        </div>

        <div v-if="getPalBestStats(selectedSpecies.id).count > 0">
          <div style="font-size: 12.5px; font-weight: 600; margin-bottom: 6px;">
            {{ isZh ? `实档持有列表 (${getPalBestStats(selectedSpecies.id).count} 只)` : `Owned in Your Save (${getPalBestStats(selectedSpecies.id).count})` }}
          </div>
          <div style="display: flex; flex-direction: column; gap: 6px; max-height: 180px; overflow-y: auto;">
            <div
              v-for="pal in getPalBestStats(selectedSpecies.id).list.slice(0, 12)"
              :key="pal.instanceId"
              style="display: flex; justify-content: space-between; align-items: center; padding: 6px 10px; border-radius: 8px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); font-size: 12px;"
            >
              <span>
                Lv.{{ pal.level }} · {{ formatPalContainerLabel(pal.location, lang) }} · IV {{ pal.ivs.hp }}/{{ Math.max(pal.ivs.shot, pal.ivs.melee) }}/{{ pal.ivs.defense }}
                <span v-if="pal.awakeningTier > 0" style="color: var(--wb-gold-soft);"> · {{ isZh ? `觉醒+${pal.awakeningTier}` : `Awk+${pal.awakeningTier}` }}</span>
              </span>
              <n-button size="tiny" secondary type="info" @click="showPalDetailModal = false; emit('locate-pal', pal)">
                <template #icon><LocateFixed :size="12" /></template>
                {{ isZh ? '高亮定位' : 'Locate' }}
              </n-button>
            </div>
            <div
              v-if="getPalBestStats(selectedSpecies.id).count > 12"
              class="wb-muted"
              style="font-size: 11px; text-align: center; padding-top: 2px;"
            >
              {{ isZh ? `已按星级/等级/IV 优先展示前 12 只，其余 ${getPalBestStats(selectedSpecies.id).count - 12} 只可在帕鲁箱查看` : `Showing top 12 by stars/Lv/IV (+${getPalBestStats(selectedSpecies.id).count - 12} more in Palbox)` }}
            </div>
          </div>
        </div>
      </div>
    </n-modal>

    <!-- 主动技能可学帕鲁反查弹窗（置于图鉴弹窗之后并独立状态，支持双向平滑切换） -->
    <n-modal
      v-if="showActiveSkillModal"
      :show="showActiveSkillModal"
      preset="card"
      transform-origin="center"
      :z-index="2200"
      style="width: min(640px, 94vw);"
      :title="selectedActiveSkill ? (isZh ? `${selectedActiveSkill.nameZh} · 升级习得物种` : `${selectedActiveSkill.nameEn} · Learned By`) : ''"
      @update:show="(v) => { if (!v) emit('close-modal'); }"
    >
      <div v-if="selectedActiveSkill" class="wb-modal-scroll-body" style="display: flex; flex-direction: column; gap: 12px;">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
          <div class="wb-muted" style="font-size: 12.5px; line-height: 1.5;">
            {{ isZh ? '威力' : 'PWR' }} <b style="color: var(--wb-text-strong);">{{ selectedActiveSkill.power }}</b> · {{ isZh ? '冷却' : 'CD' }} <b style="color: var(--wb-text-strong);">{{ selectedActiveSkill.cooldown }}s</b> ·
            {{
              selectedActiveSkill.hasSkillFruit
                ? (isZh ? '可通过技能果实直接学习' : 'Learnable via Skill Fruit')
                : (isZh ? '无对应技能果实，需靠物种自带或配种遗传' : 'No Skill Fruit — innate or inherit via breeding')
            }}
          </div>
          <n-button
            v-if="canStepBack || (skillModalOpenedFromPal && selectedSpecies)"
            size="tiny"
            secondary
            @click="backToPalDetailFromSkill"
          >
            {{
              canStepBack && backLabel
                ? `← ${backLabel}`
                : isZh
                  ? `← 返回 ${selectedSpecies?.nameZh ?? ''}`
                  : `← Back to ${selectedSpecies?.nameEn ?? ''}`
            }}
          </n-button>
        </div>
        <div class="wb-muted" style="font-size: 12.5px; line-height: 1.55;">{{ stripUeRichText(isZh ? selectedActiveSkill.descZh : (selectedActiveSkill.descEn || selectedActiveSkill.descZh)) }}</div>
        <div class="wb-acq-detail-box">
          <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 4px;">
            <strong style="font-size: 12px; color: var(--wb-accent-soft);">{{ isZh ? '获取方式' : 'How to get' }}</strong>
            <span class="wb-acq-pill" :class="`is-${activeSkillAcqLabel(selectedActiveSkill).kind}`">
              {{ activeSkillAcqLabel(selectedActiveSkill).label }}
            </span>
          </div>
          <div style="font-size: 12px; color: var(--wb-text); line-height: 1.55;">
            {{ activeSkillAcqLabel(selectedActiveSkill).method }}
          </div>
        </div>
        <div
          v-if="ACTIVE_SKILL_META_MAP.get(selectedActiveSkill.id)"
          style="padding: 8px 11px; border-radius: var(--wb-r-md); font-size: 12px; line-height: 1.5;"
          :style="
            ACTIVE_SKILL_META_MAP.get(selectedActiveSkill.id)?.tier === 'trap'
              ? 'background: var(--wb-danger-bg); border: 1px solid var(--wb-danger-border); color: var(--wb-danger);'
              : 'background: var(--wb-emerald-bg); border: 1px solid var(--wb-emerald-border); color: var(--wb-emerald-soft);'
          "
        >
          <strong>{{ isZh ? ACTIVE_SKILL_META_MAP.get(selectedActiveSkill.id)!.badgeZh : (SKILL_META_EN[selectedActiveSkill.id]?.badge ?? ACTIVE_SKILL_META_MAP.get(selectedActiveSkill.id)!.badgeZh) }}:</strong>
          {{ isZh ? ACTIVE_SKILL_META_MAP.get(selectedActiveSkill.id)!.verdictZh : (SKILL_META_EN[selectedActiveSkill.id]?.verdict ?? ACTIVE_SKILL_META_MAP.get(selectedActiveSkill.id)!.verdictZh) }}
        </div>
        <div v-if="learnersOfSelectedSkill.length === 0" class="wb-muted">{{ isZh ? '暂无常规图鉴物种通过升级习得该技能。' : 'No regular Paldeck species learn this move by leveling up.' }}</div>
        <div v-else style="display: grid; grid-template-columns: repeat(auto-fill, minmax(175px, 1fr)); gap: 8px; max-height: 360px; overflow-y: auto;">
          <div
            v-for="row in learnersOfSelectedSkill"
            :key="row.sp.id"
            role="button"
            tabindex="0"
            class="wb-card wb-card-interactive"
            style="display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 8px;"
            @click="openPalDetail(row.sp)"
            @keydown.enter.prevent="openPalDetail(row.sp)"
            @keydown.space.prevent="openPalDetail(row.sp)"
          >
            <PalAvatar :species="row.sp" :species-id="row.sp.id" :size="30" :lang="lang" />
            <div style="min-width: 0;">
              <span class="wb-pal-name-row">
                <PalElementIcons :elements="row.sp.elements" :size="12" :gap="1" :lang="lang" />
                <span style="font-size: 12.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                  {{ isZh ? row.sp.nameZh : row.sp.nameEn }}
                </span>
              </span>
              <div class="wb-muted tabular-nums" style="font-size: 11px;">{{ isZh ? `Lv.${row.level} 习得` : `Learned at Lv.${row.level}` }}</div>
            </div>
          </div>
        </div>
      </div>
    </n-modal>
  </div>
</template>
