<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { NButton, NCollapse, NCollapseItem, NEmpty, NInput, NPagination, NSelect, NSwitch, NTag, NSpace } from 'naive-ui';
import { ArrowUpDown, BookOpen, Compass, GitFork, Image as ImageIcon, Moon, RotateCcw, Search, Sparkles } from 'lucide-vue-next';
import type { GameDataBundle, PalElementType, SchematicDef, WorkSuitabilityType } from '@/contracts/game-data';
import type { GuildSummary, ParsedPalInstance, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import { getGlobalStoragePals, getLocalWorldPals } from '@/services/save-scoping';
import { buildSpeciesLookup } from '@/workers/base-audit.core';
import { parseZukanSortKey } from '@/utils/breeding-lookup';
import { matchesLocalizedSearch } from '@/utils/search-match';
import { formatSpeciesDisplayName } from '@/utils/display-names';
import { ELEMENT_META, WORK_META, getElementIcon, getElementLabel, getWorkIcon, getWorkLabel } from '@/utils/work-icons';
import {
  getPalEffectiveWorkEntries,
  getPalWorkRankScore,
  getPalWorkSpeedBonusPct,
  hasPalNegativePassive,
  isPalNocturnalWorker,
  type PalEffectiveWorkEntry,
} from '@/utils/pal-work-metrics';
import { evaluateUnlockStatus } from '@/utils/level-progression';
import { useToast } from '@/utils/toast';
import PassiveBadge from '@/components/PassiveBadge.vue';
import PalAvatar from '@/components/PalAvatar.vue';
import PalElementIcons from '@/components/PalElementIcons.vue';

const props = defineProps<{
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  guild?: GuildSummary;
  gameData: GameDataBundle;
  highlightedPalId?: string;
  initialSubTab?: 'palbox' | 'schematics';
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'open-codex', speciesId: string): void;
  (e: 'breed-target', speciesId: string): void;
  (e: 'breed-as-parent', speciesId: string): void;
  (e: 'locate-marker', guid: string): void;
  (e: 'export-pal-card', pal: ParsedPalInstance): void;
  (e: 'update:sub-tab', tab: 'palbox' | 'schematics'): void;
}>();

const isZh = computed(() => props.lang === 'zh');
const activeSubTab = ref<'palbox' | 'schematics'>(props.initialSubTab || 'palbox');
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

type PalSortMode = 'iv' | 'work_desc' | 'work_speed_desc' | 'slot' | 'level' | 'awakening' | 'star' | 'dex';

const toast = useToast();
const keyword = ref('');
const locationFilter = ref<'local' | 'palbox' | 'base' | 'party' | 'global_storage'>('local');
const genderFilter = ref<'all' | 'Male' | 'Female'>('all');
const passiveTierFilter = ref<'all' | 'rainbow' | 'gold'>('all');
const elementFilters = ref<PalElementType[]>([]);
const workFilters = ref<WorkSuitabilityType[]>([]);
const nocturnalOnly = ref(false);
const workSpeedOnly = ref(false);
const noNegativeOnly = ref(false);
const bossOnly = ref(false);
const endgameOnly = ref(false);
const luckyOnly = ref(false);
const fourStarOnly = ref(false);
const highIvOnly = ref(false);
const palSortBy = ref<PalSortMode>('iv');
const sortBeforeWorkAuto = ref<PalSortMode>('iv');

const schematicKeyword = ref('');
const schematicFilter = ref<'all' | 'missing' | 'owned'>('all');
const schematicRarity = ref<'all' | 'legendary' | 'epic'>('all');
const schematicSlot = ref<'all' | 'weapon' | 'armor' | 'helm' | 'shield' | 'accessory' | 'other'>('all');
const schematicSourceGroup = ref<'all' | 'oilrig' | 'worldtree' | 'boss' | 'chest'>('all');
const schematicUsableOnly = ref(false);
const schematicSortBy = ref<'missing_first' | 'level_fit' | 'rarity_desc' | 'stat_desc' | 'tech_desc' | 'name_asc'>('missing_first');

const hasSchematicFilters = computed(
  () =>
    schematicKeyword.value.trim().length > 0 ||
    schematicFilter.value !== 'all' ||
    schematicRarity.value !== 'all' ||
    schematicSlot.value !== 'all' ||
    schematicSourceGroup.value !== 'all' ||
    schematicUsableOnly.value ||
    schematicSortBy.value !== 'missing_first'
);

function resetSchematicFilters() {
  schematicKeyword.value = '';
  schematicFilter.value = 'all';
  schematicRarity.value = 'all';
  schematicSlot.value = 'all';
  schematicSourceGroup.value = 'all';
  schematicUsableOnly.value = false;
  schematicSortBy.value = 'missing_first';
}

const ELEMENT_KEYS = Object.keys(ELEMENT_META) as PalElementType[];
const WORK_KEYS = (Object.keys(WORK_META) as WorkSuitabilityType[]).filter((k) => k !== 'OilExtraction');

function toggleElement(el: PalElementType) {
  if (elementFilters.value.includes(el)) {
    elementFilters.value = elementFilters.value.filter((x) => x !== el);
    return;
  }
  if (elementFilters.value.length >= 2) {
    toast.info(isZh.value ? '帕鲁最多具备 2 种属性，请先取消一项' : 'Pals can have at most 2 elements — remove one first');
    return;
  }
  elementFilters.value = [...elementFilters.value, el];
}

function toggleWork(wk: WorkSuitabilityType) {
  if (workFilters.value.includes(wk)) {
    workFilters.value = workFilters.value.filter((x) => x !== wk);
    return;
  }
  workFilters.value = [...workFilters.value, wk];
}

// 选工种时自动切到「按所选工种有效等级 + 工速」排序，清空工种时还原（与图鉴交互逻辑一致且更贴合实档打工需求）
watch(
  () => workFilters.value.length,
  (len, prevLen) => {
    if (len > 0 && (prevLen ?? 0) === 0) {
      if (palSortBy.value !== 'work_desc') {
        sortBeforeWorkAuto.value = palSortBy.value;
        palSortBy.value = 'work_desc';
      }
    } else if (len === 0 && palSortBy.value === 'work_desc') {
      palSortBy.value = sortBeforeWorkAuto.value === 'work_desc' ? 'iv' : sortBeforeWorkAuto.value;
    }
  }
);

const palSortOptions = computed(() => {
  const workLabelZh =
    workFilters.value.length === 1
      ? `按「${getWorkLabel(workFilters.value[0], 'zh')}」等级与工速最高`
      : workFilters.value.length > 1
        ? '按所选工种合计等级与工速'
        : '按最高单项工种与工速';
  const workLabelEn =
    workFilters.value.length === 1
      ? `Best ${getWorkLabel(workFilters.value[0], 'en')} (Lv + Speed)`
      : workFilters.value.length > 1
        ? 'Best Selected Work (Lv + Speed)'
        : 'Highest Work Lv + Speed';
  return isZh.value
    ? [
        { label: '按总 IV 降序', value: 'iv' },
        { label: workLabelZh, value: 'work_desc' },
        { label: '按打工工速加成降序', value: 'work_speed_desc' },
        { label: '按箱子页格顺序', value: 'slot' },
        { label: '按等级降序', value: 'level' },
        { label: '按浓缩星级降序', value: 'star' },
        { label: '按觉醒阶数降序', value: 'awakening' },
        { label: '按图鉴编号升序', value: 'dex' },
      ]
    : [
        { label: 'Total IV Desc', value: 'iv' },
        { label: workLabelEn, value: 'work_desc' },
        { label: 'Work Speed Bonus Desc', value: 'work_speed_desc' },
        { label: 'Box Slot Order', value: 'slot' },
        { label: 'Level Desc', value: 'level' },
        { label: 'Condense Stars Desc', value: 'star' },
        { label: 'Awakening Tier Desc', value: 'awakening' },
        { label: 'Paldeck # Asc', value: 'dex' },
      ];
});

const hasPalFilters = computed(
  () =>
    keyword.value.trim().length > 0 ||
    locationFilter.value !== 'local' ||
    genderFilter.value !== 'all' ||
    passiveTierFilter.value !== 'all' ||
    elementFilters.value.length > 0 ||
    workFilters.value.length > 0 ||
    nocturnalOnly.value ||
    workSpeedOnly.value ||
    noNegativeOnly.value ||
    bossOnly.value ||
    endgameOnly.value ||
    luckyOnly.value ||
    fourStarOnly.value ||
    highIvOnly.value ||
    palSortBy.value !== 'iv'
);

function resetPalFilters() {
  keyword.value = '';
  locationFilter.value = 'local';
  genderFilter.value = 'all';
  passiveTierFilter.value = 'all';
  elementFilters.value = [];
  workFilters.value = [];
  nocturnalOnly.value = false;
  workSpeedOnly.value = false;
  noNegativeOnly.value = false;
  bossOnly.value = false;
  endgameOnly.value = false;
  luckyOnly.value = false;
  fourStarOnly.value = false;
  highIvOnly.value = false;
  sortBeforeWorkAuto.value = 'iv';
  palSortBy.value = 'iv';
}

const isWorkFocusedView = computed(
  () =>
    workFilters.value.length > 0 ||
    palSortBy.value === 'work_desc' ||
    palSortBy.value === 'work_speed_desc' ||
    workSpeedOnly.value ||
    nocturnalOnly.value
);

const activeWorkSortBanner = computed(() => {
  if (palSortBy.value === 'work_desc') {
    if (workFilters.value.length === 1) {
      const lbl = getWorkLabel(workFilters.value[0], props.lang);
      return isZh.value
        ? `已按「${lbl}」有效等级 → 工速 → 夜行自动排序`
        : `Sorted by ${lbl} effective Lv → Work Speed → Nocturnal`;
    }
    if (workFilters.value.length > 1) {
      return isZh.value
        ? '已按所选工种合计有效等级 → 工速 → 夜行自动排序'
        : 'Sorted by selected work total Lv → Work Speed → Nocturnal';
    }
    return isZh.value
      ? '按最高单项有效工种等级 → 工速排序'
      : 'Sorted by highest effective Work Lv → Work Speed';
  }
  if (palSortBy.value === 'work_speed_desc') {
    return isZh.value ? '按被动词条净工速加成降序' : 'Sorted by net Work Speed passive bonus';
  }
  return '';
});

const speciesMap = computed(() => buildSpeciesLookup(props.gameData.species));
const passiveMap = computed(() => new Map(props.gameData.passives.map((p) => [p.id, p])));

const palPage = ref(1);
const palPageSize = 36;
const schematicPage = ref(1);
const schematicPageSize = 48;

const localPals = computed(() => getLocalWorldPals(props.save.pals));
const globalPals = computed(() => getGlobalStoragePals(props.save.pals));

const palStats = computed(() => {
  const locals = localPals.value;
  const total = locals.length;
  const palboxCount = locals.filter((p) => p.location.kind === 'palbox').length;
  const baseCount = locals.filter((p) => p.location.kind === 'base').length;
  const partyCount = locals.filter((p) => p.location.kind === 'party').length;
  const globalCount = globalPals.value.length;
  const fourStar = locals.filter((p) => p.condensationStar >= 4).length;
  const awakened = locals.filter((p) => p.awakeningTier > 0 || p.isMutated).length;
  return { total, palboxCount, baseCount, partyCount, globalCount, fourStar, awakened };
});

function slotSortRank(p: ParsedPalInstance): number {
  const kindOrder: Record<string, number> = { party: 0, base: 1, palbox: 2, global_storage: 3 };
  const ko = kindOrder[p.location.kind] ?? 9;
  const pg = p.location.boxPage ?? 999;
  const sl = p.location.boxSlot ?? 999;
  return ko * 100000 + pg * 100 + sl;
}

function palTotalIv(p: ParsedPalInstance): number {
  return p.ivs.hp + Math.max(p.ivs.shot, p.ivs.melee) + p.ivs.defense;
}

const filteredPals = computed(() => {
  const kw = keyword.value.trim();
  const pMap = passiveMap.value;
  const sourcePool = locationFilter.value === 'global_storage' ? globalPals.value : localPals.value;
  const rows = sourcePool.filter((p) => {
    if (
      locationFilter.value !== 'local' &&
      locationFilter.value !== 'global_storage' &&
      p.location.kind !== locationFilter.value
    ) {
      return false;
    }
    if (genderFilter.value !== 'all' && p.gender !== genderFilter.value) return false;
    if (passiveTierFilter.value !== 'all') {
      const want = passiveTierFilter.value;
      if (!p.passiveIds.some((pid) => pMap.get(pid)?.tier === want)) return false;
    }
    if (bossOnly.value && !p.isBoss) return false;
    if (endgameOnly.value && p.awakeningTier === 0 && !p.isMutated) return false;
    if (luckyOnly.value && !p.isLucky) return false;
    if (fourStarOnly.value && p.condensationStar < 4) return false;
    if (highIvOnly.value) {
      const avgIv = palTotalIv(p) / 3;
      if (avgIv < 90 && p.ivs.hp < 95 && Math.max(p.ivs.shot, p.ivs.melee) < 95 && p.ivs.defense < 95) return false;
    }
    if (workSpeedOnly.value && getPalWorkSpeedBonusPct(p, pMap) <= 0) return false;
    if (noNegativeOnly.value && hasPalNegativePassive(p, pMap)) return false;
    const sp = speciesMap.value.get(p.speciesId);
    if (nocturnalOnly.value && !isPalNocturnalWorker(p, sp, pMap)) return false;
    if (elementFilters.value.length > 0) {
      if (!sp || !elementFilters.value.every((el) => sp.elements.includes(el))) return false;
    }
    if (workFilters.value.length > 0) {
      if (!sp || !workFilters.value.every((wk) => (sp.workSuitability[wk] ?? 0) > 0)) return false;
    }
    if (!kw) return true;
    const passiveZh = p.passiveIds.map((pid) => pMap.get(pid)?.nameZh);
    const passiveEn = p.passiveIds.map((pid) => pMap.get(pid)?.nameEn);
    const locStr = formatLoc(p);
    const slotCode =
      p.location.boxPage != null && p.location.boxSlot != null
        ? `P${p.location.boxPage}-${p.location.boxSlot}`
        : undefined;
    return matchesLocalizedSearch(
      kw,
      {
        zh: [sp?.nameZh, p.nickname, p.mutationTag, ...passiveZh, isZh.value ? locStr : undefined],
        en: [sp?.nameEn, p.nickname, p.mutationTag, ...passiveEn, !isZh.value ? locStr : undefined],
        common: [sp?.zukanIndex, sp ? `#${sp.zukanIndex}` : undefined, slotCode],
      },
      props.lang
    );
  });
  const selectedWorks = workFilters.value;
  return [...rows].sort((a, b) => {
    if (palSortBy.value === 'work_desc') {
      const sa = speciesMap.value.get(a.speciesId);
      const sb = speciesMap.value.get(b.speciesId);
      const wa = getPalWorkRankScore(a, sa, selectedWorks);
      const wb = getPalWorkRankScore(b, sb, selectedWorks);
      if (wb !== wa) return wb - wa;
      const spdA = getPalWorkSpeedBonusPct(a, pMap);
      const spdB = getPalWorkSpeedBonusPct(b, pMap);
      if (spdB !== spdA) return spdB - spdA;
      const nocA = isPalNocturnalWorker(a, sa, pMap) ? 1 : 0;
      const nocB = isPalNocturnalWorker(b, sb, pMap) ? 1 : 0;
      if (nocB !== nocA) return nocB - nocA;
      if (b.level !== a.level) return b.level - a.level;
      return palTotalIv(b) - palTotalIv(a);
    }
    if (palSortBy.value === 'work_speed_desc') {
      const sa = speciesMap.value.get(a.speciesId);
      const sb = speciesMap.value.get(b.speciesId);
      const spdA = getPalWorkSpeedBonusPct(a, pMap);
      const spdB = getPalWorkSpeedBonusPct(b, pMap);
      if (spdB !== spdA) return spdB - spdA;
      const wa = getPalWorkRankScore(a, sa, selectedWorks);
      const wb = getPalWorkRankScore(b, sb, selectedWorks);
      if (wb !== wa) return wb - wa;
      const nocA = isPalNocturnalWorker(a, sa, pMap) ? 1 : 0;
      const nocB = isPalNocturnalWorker(b, sb, pMap) ? 1 : 0;
      if (nocB !== nocA) return nocB - nocA;
      return b.level - a.level;
    }
    if (palSortBy.value === 'slot') return slotSortRank(a) - slotSortRank(b);
    if (palSortBy.value === 'level') return b.level - a.level;
    if (palSortBy.value === 'awakening') return b.awakeningTier - a.awakeningTier || b.level - a.level;
    if (palSortBy.value === 'star') return b.condensationStar - a.condensationStar || b.level - a.level;
    if (palSortBy.value === 'dex') {
      const sa = speciesMap.value.get(a.speciesId);
      const sb = speciesMap.value.get(b.speciesId);
      return (
        parseZukanSortKey(sa?.zukanIndex, sa?.indexOrder ?? 9999) -
        parseZukanSortKey(sb?.zukanIndex, sb?.indexOrder ?? 9999)
      );
    }
    return palTotalIv(b) - palTotalIv(a);
  });
});

function palWorkEntries(pal: ParsedPalInstance): PalEffectiveWorkEntry[] {
  return getPalEffectiveWorkEntries(pal, speciesMap.value.get(pal.speciesId), workFilters.value);
}

function formatWorkEntryTooltip(entry: PalEffectiveWorkEntry): string {
  const lbl = getWorkLabel(entry.work, props.lang);
  const parts: string[] = [isZh.value ? `基础 Lv.${entry.baseLv}` : `Base Lv.${entry.baseLv}`];
  if (entry.condenseBonus > 0) parts.push(isZh.value ? `满4星 +${entry.condenseBonus}` : `4★ +${entry.condenseBonus}`);
  if (entry.bookBonus > 0) parts.push(isZh.value ? `应用书 +${entry.bookBonus}` : `Work Book +${entry.bookBonus}`);
  if (entry.passiveBonus > 0) parts.push(isZh.value ? `词条 +${entry.passiveBonus}` : `Passive +${entry.passiveBonus}`);
  if (parts.length === 1) return `${lbl} Lv.${entry.effectiveLv}`;
  return `${lbl} Lv.${entry.effectiveLv} (${parts.join(' · ')})`;
}

function palNocturnal(pal: ParsedPalInstance): boolean {
  return isPalNocturnalWorker(pal, speciesMap.value.get(pal.speciesId), passiveMap.value);
}

function palWorkSpeedPct(pal: ParsedPalInstance): number {
  return getPalWorkSpeedBonusPct(pal, passiveMap.value);
}

function locBadgeClass(kind: ParsedPalInstance['location']['kind']): string {
  if (kind === 'base') return 'is-base';
  if (kind === 'party') return 'is-party';
  if (kind === 'global_storage') return 'is-global';
  return 'is-box';
}

const displayedPals = computed(() => {
  const start = (palPage.value - 1) * palPageSize;
  return filteredPals.value.slice(start, start + palPageSize);
});

watch(
  [
    keyword,
    locationFilter,
    genderFilter,
    passiveTierFilter,
    elementFilters,
    workFilters,
    nocturnalOnly,
    workSpeedOnly,
    noNegativeOnly,
    bossOnly,
    endgameOnly,
    luckyOnly,
    fourStarOnly,
    highIvOnly,
    palSortBy,
    () => props.save.pals,
  ],
  () => {
    palPage.value = 1;
  }
);

watch(
  () => props.highlightedPalId,
  (hid) => {
    if (!hid) return;
    if (activeSubTab.value !== 'palbox') {
      syncingSubTabProp = true;
      activeSubTab.value = 'palbox';
      syncingSubTabProp = false;
    }
    let idx = filteredPals.value.findIndex((p) => p.instanceId === hid);
    const targetPal = props.save.pals.find((p) => p.instanceId === hid);
    if (idx < 0 && targetPal) {
      resetPalFilters();
      if (targetPal.location.kind === 'global_storage') {
        locationFilter.value = 'global_storage';
      }
      idx = filteredPals.value.findIndex((p) => p.instanceId === hid);
    }
    if (idx >= 0) {
      palPage.value = Math.floor(idx / palPageSize) + 1;
      void nextTick(() => {
        document.getElementById(`wb-pal-card-${hid}`)?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      });
    }
  },
  { immediate: true }
);

const ownedSchematicSet = computed(() => {
  const set = new Set<string>(props.player.ownedSchematicItemIds);
  const camps = props.guild
    ? props.save.baseCamps.filter((b) => b.guildId.toLowerCase() === props.guild!.guildId.toLowerCase())
    : props.save.baseCamps;
  for (const camp of camps) {
    for (const sid of camp.storedSchematicItemIds) set.add(sid);
  }
  return set;
});

const ownedSchematicCount = computed(
  () => props.gameData.schematics.filter((s) => ownedSchematicSet.value.has(s.itemId)).length
);

function matchesSchematicSourceGroup(sc: SchematicDef, grp: typeof schematicSourceGroup.value): boolean {
  if (grp === 'all') return true;
  const s = `${sc.dropSourceZh} ${sc.nameZh}`.toLowerCase();
  if (grp === 'oilrig') return /油田|钻井/.test(s);
  if (grp === 'worldtree') return /世界树|天坠|樱岛|天屿/.test(s);
  if (grp === 'boss') return /头目|首领|高塔|高难|团本|alpha|boss/.test(s);
  if (grp === 'chest') return /宝箱|遗迹|地下城|禁猎|藏宝图|打捞|兑换|商人/.test(s);
  return true;
}

const filteredSchematics = computed(() => {
  const kw = schematicKeyword.value.trim();
  const pLv = props.player.level;
  const rows = props.gameData.schematics.filter((sc) => {
    if (schematicUsableOnly.value && sc.unlockTechLevel && sc.unlockTechLevel > pLv) return false;
    const owned = ownedSchematicSet.value.has(sc.itemId);
    if (schematicFilter.value === 'missing' && owned) return false;
    if (schematicFilter.value === 'owned' && !owned) return false;
    if (schematicRarity.value !== 'all' && sc.rarity !== schematicRarity.value) return false;
    if (schematicSlot.value !== 'all' && sc.slotType !== schematicSlot.value) return false;
    if (!matchesSchematicSourceGroup(sc, schematicSourceGroup.value)) return false;
    if (!kw) return true;
    return matchesLocalizedSearch(
      kw,
      {
        zh: [sc.nameZh, sc.dropSourceZh],
        en: [sc.nameEn, sc.dropSourceEn],
        common: [sc.unlockTechLevel ? `Lv.${sc.unlockTechLevel}` : undefined],
      },
      props.lang
    );
  });

  return [...rows].sort((a, b) => {
    const ownedA = ownedSchematicSet.value.has(a.itemId) ? 1 : 0;
    const ownedB = ownedSchematicSet.value.has(b.itemId) ? 1 : 0;
    const rarityScore = (r: string) => (r === 'legendary' ? 2 : r === 'epic' ? 1 : 0);
    const statScore = (sc: SchematicDef) => Math.max(sc.physicalAtk ?? 0, sc.physicalDef ?? 0);

    if (schematicSortBy.value === 'level_fit') {
      const aUnlocked = (a.unlockTechLevel ?? 1) <= pLv ? 0 : 1;
      const bUnlocked = (b.unlockTechLevel ?? 1) <= pLv ? 0 : 1;
      if (aUnlocked !== bUnlocked) return aUnlocked - bUnlocked;
      return (b.unlockTechLevel ?? 0) - (a.unlockTechLevel ?? 0) || ownedA - ownedB || rarityScore(b.rarity) - rarityScore(a.rarity);
    }
    if (schematicSortBy.value === 'rarity_desc') {
      return rarityScore(b.rarity) - rarityScore(a.rarity) || ownedA - ownedB || statScore(b) - statScore(a);
    }
    if (schematicSortBy.value === 'stat_desc') {
      return statScore(b) - statScore(a) || rarityScore(b.rarity) - rarityScore(a.rarity);
    }
    if (schematicSortBy.value === 'tech_desc') {
      return (b.unlockTechLevel ?? 0) - (a.unlockTechLevel ?? 0) || rarityScore(b.rarity) - rarityScore(a.rarity);
    }
    if (schematicSortBy.value === 'name_asc') {
      return isZh.value ? a.nameZh.localeCompare(b.nameZh, 'zh-Hans-CN') : a.nameEn.localeCompare(b.nameEn, 'en');
    }
    return ownedA - ownedB || rarityScore(b.rarity) - rarityScore(a.rarity) || (b.unlockTechLevel ?? 0) - (a.unlockTechLevel ?? 0);
  });
});

const displayedSchematics = computed(() => {
  const start = (schematicPage.value - 1) * schematicPageSize;
  return filteredSchematics.value.slice(start, start + schematicPageSize);
});

watch([schematicKeyword, schematicFilter, schematicRarity, schematicSlot, schematicSourceGroup, schematicUsableOnly, schematicSortBy], () => {
  schematicPage.value = 1;
});

function slotLabel(slot: SchematicDef['slotType']): string {
  switch (slot) {
    case 'weapon':
      return isZh.value ? '武器' : 'Weapon';
    case 'armor':
      return isZh.value ? '防具' : 'Armor';
    case 'helm':
      return isZh.value ? '头盔' : 'Headgear';
    case 'shield':
      return isZh.value ? '护盾' : 'Shield';
    case 'accessory':
      return isZh.value ? '饰品' : 'Accessory';
    case 'other':
      return isZh.value ? '杂项' : 'Misc';
    default:
      return isZh.value ? '装备' : 'Gear';
  }
}

function formatLoc(p: ParsedPalInstance): string {
  if (p.location.kind === 'palbox') {
    return isZh.value
      ? `帕鲁箱 P${p.location.boxPage ?? '?'}-${p.location.boxSlot ?? '?'}`
      : `Palbox P${p.location.boxPage ?? '?'}-${p.location.boxSlot ?? '?'}`;
  }
  if (p.location.kind === 'global_storage') {
    return isZh.value
      ? `全局箱 P${p.location.boxPage ?? '?'}-${p.location.boxSlot ?? '?'}`
      : `Global P${p.location.boxPage ?? '?'}-${p.location.boxSlot ?? '?'}`;
  }
  if (p.location.kind === 'base') return isZh.value ? '据点在岗' : 'Base';
  if (p.location.kind === 'party') return isZh.value ? '随身队伍' : 'Party';
  return isZh.value ? '其他' : 'Other';
}

function formatMutationTag(tag?: string): string {
  if (!tag) return '';
  if (isZh.value) return `·${tag}`;
  const cleaned = tag
    .replace(/变异|突变/g, 'Variant')
    .replace(/头目|首领/g, 'Alpha')
    .replace(/闪光/g, 'Lucky')
    .replace(/世界树/g, 'World Tree')
    .trim();
  return /[\u4e00-\u9fff]/.test(cleaned) ? '' : `·${cleaned}`;
}

function ivColor(v: number): string {
  if (v >= 95) return '#f5b942';
  if (v >= 80) return '#34d399';
  return '#2dd4bf';
}

const STAR_EQUIV_COUNT = [1, 5, 21, 53, 117];

const condensationSummary = computed(() => {
  const counts = new Map<string, number>();
  const fourStars = new Map<string, number>();
  const nonFourWeight = new Map<string, number>();
  for (const p of localPals.value) {
    const key = speciesMap.value.get(p.speciesId)?.id ?? p.speciesId;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    const star = Math.max(0, Math.min(4, p.condensationStar ?? 0));
    if (star >= 4) {
      fourStars.set(key, (fourStars.get(key) ?? 0) + 1);
    } else {
      nonFourWeight.set(key, (nonFourWeight.get(key) ?? 0) + (STAR_EQUIV_COUNT[star] ?? 1));
    }
  }
  const captureLower = new Map<string, number>();
  for (const [k, v] of Object.entries(props.player.palCaptureCounts ?? {})) {
    const low = k.toLowerCase();
    captureLower.set(low, Math.max(captureLower.get(low) ?? 0, v));
  }
  return props.gameData.species
    .map((s) => {
      const owned = counts.get(s.id) ?? 0;
      const fourStarCount = fourStars.get(s.id) ?? 0;
      const weight = nonFourWeight.get(s.id) ?? 0;
      return {
        species: s,
        owned,
        fourStarCount,
        leftForNext4Star: Math.max(0, 117 - weight),
        captured: props.player.palCaptureCounts[s.id] ?? captureLower.get(s.id.toLowerCase()) ?? 0,
      };
    })
    .filter((x) => x.owned > 0 || x.captured > 0);
});
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <h1 class="wb-page-title">{{ isZh ? '帕鲁箱与设计图查漏' : 'Palbox & Schematics' }}</h1>
      <div class="wb-inline-metrics">
        <span>{{ isZh ? '本存档' : 'Local' }} <b>{{ palStats.total }}</b>{{ isZh ? ' 只' : '' }}</span>
        <span class="wb-sep">·</span>
        <span>{{ isZh ? '满 4 星' : '4★ Max' }} <b style="color: var(--wb-gold);">{{ palStats.fourStar }}</b></span>
        <span class="wb-sep">·</span>
        <span>{{ isZh ? '觉醒/突变' : 'Awakened/Mut' }} <b style="color: var(--wb-emerald);">{{ palStats.awakened }}</b></span>
        <template v-if="palStats.globalCount > 0">
          <span class="wb-sep">·</span>
          <span class="wb-muted">{{ isZh ? '基因终端未取出' : 'Global Box' }} <b style="color: var(--wb-accent);">{{ palStats.globalCount }}</b></span>
        </template>
      </div>
    </div>

    <div class="wb-subtabs" role="tablist">
      <button
        type="button"
        role="tab"
        class="wb-subtab"
        :class="{ 'is-active': activeSubTab === 'palbox' }"
        :aria-selected="activeSubTab === 'palbox'"
        @click="activeSubTab = 'palbox'"
      >
        <span>{{ isZh ? '帕鲁箱与随身' : 'Palbox & Roster' }}</span>
        <span class="wb-subtab-count tabular-nums">{{ filteredPals.length }}</span>
      </button>
      <button
        type="button"
        role="tab"
        class="wb-subtab"
        :class="{ 'is-active': activeSubTab === 'schematics' }"
        :aria-selected="activeSubTab === 'schematics'"
        @click="activeSubTab = 'schematics'"
      >
        <span>{{ isZh ? '传奇与史诗设计图' : 'Schematics' }}</span>
        <span class="wb-subtab-count tabular-nums">{{ ownedSchematicCount }}/{{ gameData.schematics.length }}</span>
      </button>
    </div>

    <template v-if="activeSubTab === 'palbox'">
      <div class="wb-toolbar" style="flex-direction: column; align-items: stretch; gap: 10px;">
        <!-- Row 1: 搜索 + 排序 + 一键重置 -->
        <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;">
          <n-input
            v-model:value="keyword"
            size="small"
            :placeholder="isZh ? '搜帕鲁名 / 拼音 / 词条 / 页格（如 kwl zjjy / 传说）' : 'Search Pal / Passive / Slot (e.g. Anubis Artisan P1-2)'"
            clearable
            style="width: min(320px, 100%);"
          >
            <template #prefix><Search :size="13" /></template>
          </n-input>

          <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center;">
            <div style="display: inline-flex; align-items: center; gap: 5px;">
              <ArrowUpDown :size="13" style="color: var(--wb-muted);" />
              <n-select
                v-model:value="palSortBy"
                size="small"
                style="width: 214px;"
                :options="palSortOptions"
              />
            </div>
            <n-button v-if="hasPalFilters" size="tiny" quaternary type="info" @click="resetPalFilters">
              <template #icon><RotateCcw :size="12" /></template>
              {{ isZh ? '重置' : 'Reset' }}
            </n-button>
          </div>
        </div>

        <!-- Row 2: 位置直点标签（本存档默认排除跨世界未取出的基因终端，同时保留单独入口按需查看） -->
        <div style="display: flex; align-items: center; gap: 8px;">
          <span class="wb-muted" style="font-size: 11.5px; min-width: 30px; flex-shrink: 0;">{{ isZh ? '位置' : 'Loc' }}</span>
          <div class="wb-chip-strip" style="display: flex; flex-wrap: wrap; align-items: center; gap: 5px; flex: 1; min-width: 0;">
            <button
              type="button"
              class="wb-layer-chip tabular-nums"
              :class="{ 'is-active': locationFilter === 'local' }"
              style="padding: 3px 9px; font-size: 11.5px;"
              @click="locationFilter = 'local'"
            >
              {{ isZh ? `本存档全部 (${palStats.total})` : `All Local (${palStats.total})` }}
            </button>
            <button
              type="button"
              class="wb-layer-chip tabular-nums"
              :class="{ 'is-active': locationFilter === 'palbox' }"
              style="padding: 3px 9px; font-size: 11.5px;"
              @click="locationFilter = 'palbox'"
            >
              {{ isZh ? `帕鲁箱 (${palStats.palboxCount})` : `Palbox (${palStats.palboxCount})` }}
            </button>
            <button
              type="button"
              class="wb-layer-chip tabular-nums"
              :class="{ 'is-active': locationFilter === 'base' }"
              style="padding: 3px 9px; font-size: 11.5px;"
              @click="locationFilter = 'base'"
            >
              {{ isZh ? `据点 (${palStats.baseCount})` : `Base (${palStats.baseCount})` }}
            </button>
            <button
              type="button"
              class="wb-layer-chip tabular-nums"
              :class="{ 'is-active': locationFilter === 'party' }"
              style="padding: 3px 9px; font-size: 11.5px;"
              @click="locationFilter = 'party'"
            >
              {{ isZh ? `队伍 (${palStats.partyCount})` : `Party (${palStats.partyCount})` }}
            </button>
            <template v-if="palStats.globalCount > 0">
              <span class="wb-sep" style="margin: 0 2px;">|</span>
              <button
                type="button"
                class="wb-layer-chip tabular-nums"
                :class="{ 'is-active': locationFilter === 'global_storage' }"
                style="padding: 3px 9px; font-size: 11.5px;"
                :style="locationFilter !== 'global_storage' ? 'border-color: rgba(56, 189, 248, 0.28); color: #7dd3fc;' : ''"
                :title="isZh ? '仅查看跨世界基因终端（全局箱）中尚未取出的帕鲁' : 'Inspect un-withdrawn cross-world Global Palbox Pals separately'"
                @click="locationFilter = 'global_storage'"
              >
                {{ isZh ? `基因终端 (${palStats.globalCount})` : `Global Box (${palStats.globalCount})` }}
              </button>
            </template>
          </div>
        </div>

        <!-- Row 3: 属性直点图标条（与图鉴同款，单点直选，最多 2 项） -->
        <div style="display: flex; align-items: center; gap: 8px;">
          <span class="wb-muted" style="font-size: 11.5px; min-width: 30px; flex-shrink: 0;">{{ isZh ? '属性' : 'Elem' }}</span>
          <div class="wb-chip-strip" style="display: flex; flex-wrap: wrap; align-items: center; gap: 5px; flex: 1; min-width: 0;">
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': elementFilters.length === 0 }"
              style="padding: 3px 8px; font-size: 11.5px;"
              @click="elementFilters = []"
            >
              {{ isZh ? '全部' : 'All' }}
            </button>
            <button
              v-for="el in ELEMENT_KEYS"
              :key="el"
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': elementFilters.includes(el) }"
              style="padding: 3px 8px; font-size: 11.5px;"
              :style="!elementFilters.includes(el) && elementFilters.length >= 2 ? 'opacity: 0.45;' : ''"
              @click="toggleElement(el)"
            >
              <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
              <span>{{ getElementLabel(el, lang) }}</span>
            </button>
            <span v-if="elementFilters.length >= 1" class="wb-muted" style="font-size: 11px; white-space: nowrap;">
              {{ isZh ? '同时具备 · 最多 2 项' : 'Match all · max 2' }}
            </span>
          </div>
        </div>

        <!-- Row 4: 工种直点图标条（与图鉴同款，多选叠加） -->
        <div style="display: flex; align-items: center; gap: 8px;">
          <span class="wb-muted" style="font-size: 11.5px; min-width: 30px; flex-shrink: 0;">{{ isZh ? '工种' : 'Work' }}</span>
          <div class="wb-chip-strip" style="display: flex; flex-wrap: wrap; align-items: center; gap: 5px; flex: 1; min-width: 0;">
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': workFilters.length === 0 }"
              style="padding: 3px 8px; font-size: 11.5px;"
              @click="workFilters = []"
            >
              {{ isZh ? '全部' : 'All' }}
            </button>
            <button
              v-for="wk in WORK_KEYS"
              :key="wk"
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': workFilters.includes(wk) }"
              style="padding: 3px 8px; font-size: 11.5px;"
              @click="toggleWork(wk)"
            >
              <img :src="getWorkIcon(wk)" alt="" style="width: 13px; height: 13px;" />
              <span>{{ getWorkLabel(wk, lang) }}</span>
            </button>
            <span v-if="workFilters.length >= 1" class="wb-muted" style="font-size: 11px; white-space: nowrap;">
              {{ isZh ? '同时具备 · 自动按该工种排序' : 'Match all · Auto-sorted by work' }}
            </span>
          </div>
        </div>

        <!-- Row 5: 性别 + 打工特性 + 词条品质 + 育成特性直点筛选 -->
        <div style="display: flex; align-items: center; gap: 8px;">
          <span class="wb-muted" style="font-size: 11.5px; min-width: 30px; flex-shrink: 0;">{{ isZh ? '筛选' : 'Filter' }}</span>
          <div class="wb-chip-strip" style="display: flex; flex-wrap: wrap; align-items: center; gap: 5px; flex: 1; min-width: 0;">
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': genderFilter === 'all' }"
              style="padding: 3px 8px; font-size: 11.5px;"
              @click="genderFilter = 'all'"
            >
              {{ isZh ? '全部性别' : 'Any Gender' }}
            </button>
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': genderFilter === 'Male' }"
              style="padding: 3px 8px; font-size: 11.5px;"
              @click="genderFilter = genderFilter === 'Male' ? 'all' : 'Male'"
            >
              {{ isZh ? '♂ 雄性' : '♂ Male' }}
            </button>
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': genderFilter === 'Female' }"
              style="padding: 3px 8px; font-size: 11.5px;"
              @click="genderFilter = genderFilter === 'Female' ? 'all' : 'Female'"
            >
              {{ isZh ? '♀ 雌性' : '♀ Female' }}
            </button>
            <span class="wb-sep" style="margin: 0 2px;">|</span>
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': nocturnalOnly }"
              style="padding: 3px 8px; font-size: 11.5px;"
              :style="!nocturnalOnly ? 'border-color: rgba(129, 140, 248, 0.3); color: #c7d2fe;' : ''"
              :title="isZh ? '筛选先天夜行或携带不眠/吸血鬼的 24h 不断工帕鲁' : 'Naturally nocturnal or Nocturnal/Vampiric 24h workers'"
              @click="nocturnalOnly = !nocturnalOnly"
            >
              <Moon :size="11" /> {{ isZh ? '夜行不断工' : 'Nocturnal' }}
            </button>
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': workSpeedOnly }"
              style="padding: 3px 8px; font-size: 11.5px;"
              :style="!workSpeedOnly ? 'border-color: rgba(52, 211, 153, 0.3); color: #6ee7b7;' : ''"
              :title="isZh ? '筛选净工速加成 > 0% 的打工词条帕鲁' : 'Net Work Speed passive bonus > 0%'"
              @click="workSpeedOnly = !workSpeedOnly"
            >
              {{ isZh ? '工速词条' : 'Work Speed+' }}
            </button>
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': noNegativeOnly }"
              style="padding: 3px 8px; font-size: 11.5px;"
              :title="isZh ? '排除任何带红色负面词条的帕鲁' : 'Exclude Pals with any red negative passive'"
              @click="noNegativeOnly = !noNegativeOnly"
            >
              {{ isZh ? '无负面词条' : 'No Negatives' }}
            </button>
            <span class="wb-sep" style="margin: 0 2px;">|</span>
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': passiveTierFilter === 'rainbow' }"
              style="padding: 3px 8px; font-size: 11.5px;"
              :style="passiveTierFilter !== 'rainbow' ? 'border-color: rgba(56, 189, 248, 0.3); color: #7dd3fc;' : ''"
              @click="passiveTierFilter = passiveTierFilter === 'rainbow' ? 'all' : 'rainbow'"
            >
              {{ isZh ? '含虹词条' : 'Rainbow Passive' }}
            </button>
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': passiveTierFilter === 'gold' }"
              style="padding: 3px 8px; font-size: 11.5px;"
              :style="passiveTierFilter !== 'gold' ? 'border-color: rgba(245, 185, 66, 0.3); color: #fde68a;' : ''"
              @click="passiveTierFilter = passiveTierFilter === 'gold' ? 'all' : 'gold'"
            >
              {{ isZh ? '含金词条' : 'Gold Passive' }}
            </button>
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': highIvOnly }"
              style="padding: 3px 8px; font-size: 11.5px;"
              @click="highIvOnly = !highIvOnly"
            >
              {{ isZh ? '高 IV (≥90)' : 'High IV (≥90)' }}
            </button>
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': fourStarOnly }"
              style="padding: 3px 8px; font-size: 11.5px;"
              @click="fourStarOnly = !fourStarOnly"
            >
              {{ isZh ? '满 4 星' : '4★ Max' }}
            </button>
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': bossOnly }"
              style="padding: 3px 8px; font-size: 11.5px;"
              @click="bossOnly = !bossOnly"
            >
              {{ isZh ? 'α 头目' : 'α Alpha' }}
            </button>
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': luckyOnly }"
              style="padding: 3px 8px; font-size: 11.5px;"
              @click="luckyOnly = !luckyOnly"
            >
              <Sparkles :size="12" /> {{ isZh ? '闪光' : 'Lucky' }}
            </button>
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': endgameOnly }"
              style="padding: 3px 8px; font-size: 11.5px;"
              @click="endgameOnly = !endgameOnly"
            >
              {{ isZh ? '觉醒/突变' : 'Awakened/Mut' }}
            </button>
          </div>
        </div>
      </div>

      <div
        v-if="locationFilter === 'global_storage'"
        style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding: 8px 12px; border-radius: 9px; background: rgba(56, 189, 248, 0.08); border: 1px solid rgba(56, 189, 248, 0.25); font-size: 12px; color: #bae6fd;"
      >
        <span>
          {{
            isZh
              ? `当前正在单独查看跨世界「基因终端（全局箱）」中尚未取出的帕鲁（共 ${palStats.globalCount} 只），已默认从本存档统计与查漏中排除。`
              : `Viewing un-withdrawn Pals in your cross-world Global Palbox (${palStats.globalCount}). They are excluded from current-save totals by default.`
          }}
        </span>
        <n-button size="tiny" secondary type="info" @click="locationFilter = 'local'">
          {{ isZh ? '切回本存档全部' : 'Back to Local Save' }}
        </n-button>
      </div>

      <div
        v-if="filteredPals.length > 0"
        style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;"
      >
        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
          <span class="wb-muted" style="font-size: 12px;">
            <template v-if="isZh">
              筛选 <b class="tabular-nums" style="color: var(--wb-text);">{{ filteredPals.length }}</b> 只
              <template v-if="filteredPals.length > palPageSize"> · 第 {{ (palPage - 1) * palPageSize + 1 }}–{{ Math.min(palPage * palPageSize, filteredPals.length) }} 只</template>
            </template>
            <template v-else>
              <template v-if="filteredPals.length > palPageSize">Showing {{ (palPage - 1) * palPageSize + 1 }}–{{ Math.min(palPage * palPageSize, filteredPals.length) }} of </template>
              <b class="tabular-nums" style="color: var(--wb-text);">{{ filteredPals.length }}</b>{{ filteredPals.length <= palPageSize ? ' Pals' : '' }}
            </template>
          </span>
          <span v-if="activeWorkSortBanner" class="wb-pal-sort-hint">
            {{ activeWorkSortBanner }}
          </span>
        </div>
        <n-pagination
          v-if="filteredPals.length > palPageSize"
          v-model:page="palPage"
          :page-size="palPageSize"
          :item-count="filteredPals.length"
          size="small"
        />
      </div>

      <div v-if="displayedPals.length === 0" class="wb-card" style="padding: 30px 16px;">
        <n-empty :description="isZh ? '当前筛选条件下未找到匹配的帕鲁。' : 'No Pals match the active filters.'">
          <template v-if="hasPalFilters" #extra>
            <n-button size="small" secondary type="info" @click="resetPalFilters">
              <template #icon><RotateCcw :size="13" /></template>
              {{ isZh ? '重置筛选' : 'Reset Filters' }}
            </n-button>
          </template>
        </n-empty>
      </div>

      <div v-else class="wb-card-grid-4">
        <div
          v-for="pal in displayedPals"
          :id="`wb-pal-card-${pal.instanceId}`"
          :key="pal.instanceId"
          class="wb-card"
          :class="{ 'is-highlighted': highlightedPalId === pal.instanceId }"
          style="padding: 13px 14px;"
        >
          <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px; gap: 8px;">
            <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1;">
              <PalAvatar
                :species="speciesMap.get(pal.speciesId)"
                :species-id="pal.speciesId"
                :size="42"
                :lang="lang"
              />
              <div style="min-width: 0; flex: 1;">
                <span
                  class="wb-pal-name-row"
                  :title="formatSpeciesDisplayName(pal.speciesId, speciesMap, lang)"
                >
                  <PalElementIcons :elements="speciesMap.get(pal.speciesId)?.elements" :size="13" :lang="lang" />
                  <strong style="font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                    {{ formatSpeciesDisplayName(pal.speciesId, speciesMap, lang) }}
                  </strong>
                </span>
                <div class="wb-muted" style="display: flex; align-items: center; gap: 5px; flex-wrap: nowrap; white-space: nowrap; margin-top: 2px; font-size: 11.5px;">
                  <span class="tabular-nums">{{ pal.gender === 'Male' ? '♂' : pal.gender === 'Female' ? '♀' : '?' }} Lv.{{ pal.level }}</span>
                  <span style="font-size: 10.5px; color: var(--wb-gold); letter-spacing: 0.5px;">
                    {{ '★'.repeat(pal.condensationStar) }}{{ '☆'.repeat(4 - pal.condensationStar) }}
                  </span>
                </div>
              </div>
            </div>
            <span class="wb-pal-loc-pill tabular-nums" :class="locBadgeClass(pal.location.kind)">
              {{ formatLoc(pal) }}
            </span>
          </div>

          <!-- 实机有效工作适应性行（自动计入 4★ +1 / 应用技能书 / 牧场词条，选工种时高亮置顶）+ 夜行/工速信号 -->
          <div
            v-if="palWorkEntries(pal).length > 0 || palNocturnal(pal) || palWorkSpeedPct(pal) !== 0"
            class="wb-pal-work-strip"
            :class="{ 'is-focused': isWorkFocusedView }"
          >
            <span
              v-for="entry in palWorkEntries(pal)"
              :key="entry.work"
              class="wb-pal-work-item tabular-nums"
              :class="{
                'is-matched': workFilters.includes(entry.work),
                'is-boosted': entry.effectiveLv > entry.baseLv,
              }"
              :title="formatWorkEntryTooltip(entry)"
            >
              <img :src="getWorkIcon(entry.work)" alt="" style="width: 12px; height: 12px;" />
              <span>{{ entry.effectiveLv }}</span>
              <span v-if="entry.effectiveLv > entry.baseLv" class="wb-pal-work-plus">+{{ entry.effectiveLv - entry.baseLv }}</span>
            </span>
            <span
              v-if="palNocturnal(pal)"
              class="wb-pal-work-sig is-nocturnal"
              :title="isZh ? '24h 夜行不断工（先天暗系/夜行或携带不眠/吸血鬼）' : '24h Nocturnal worker (innate or Nocturnal/Vampiric)'"
            >
              <Moon :size="10" />
              <span>{{ isZh ? '夜行' : 'Noct' }}</span>
            </span>
            <span
              v-if="palWorkSpeedPct(pal) > 0"
              class="wb-pal-work-sig is-speed-up tabular-nums"
              :title="isZh ? '被动词条合计工速加成' : 'Total passive Work Speed bonus'"
            >
              {{ isZh ? `工速+${palWorkSpeedPct(pal)}%` : `Work +${palWorkSpeedPct(pal)}%` }}
            </span>
            <span
              v-else-if="palWorkSpeedPct(pal) < 0"
              class="wb-pal-work-sig is-speed-down tabular-nums"
              :title="isZh ? '负面词条导致工速下降' : 'Negative Work Speed penalty'"
            >
              {{ isZh ? `工速${palWorkSpeedPct(pal)}%` : `Work ${palWorkSpeedPct(pal)}%` }}
            </span>
          </div>

          <div v-if="pal.isBoss || pal.awakeningTier > 0 || pal.isMutated || pal.isLucky" style="display: flex; flex-wrap: wrap; gap: 5px; margin-bottom: 8px;">
            <n-tag v-if="pal.isBoss" size="tiny" type="error" :bordered="false">{{ isZh ? 'α 头目' : 'α Alpha' }}</n-tag>
            <n-tag v-if="pal.awakeningTier > 0" size="tiny" type="warning" :bordered="false">{{ isZh ? `觉醒 +${pal.awakeningTier}` : `Awaken +${pal.awakeningTier}` }}</n-tag>
            <n-tag v-if="pal.isMutated" size="tiny" type="success" :bordered="false">{{ isZh ? '突变' : 'Mutated' }}{{ formatMutationTag(pal.mutationTag) }}</n-tag>
            <n-tag v-if="pal.isLucky" size="tiny" type="warning" :bordered="false">{{ isZh ? '✨闪光' : '✨ Lucky' }}</n-tag>
          </div>

          <!-- 迷你三项 IV 进度条 -->
          <div class="wb-iv-bar" style="margin-bottom: 10px;">
            <div class="wb-iv-cell">
              <div style="display: flex; justify-content: space-between; font-size: 11px;">
                <span class="wb-muted">{{ isZh ? '血量' : 'HP' }}</span>
                <b class="tabular-nums">{{ pal.ivs.hp }}</b>
              </div>
              <div class="wb-iv-track"><div class="wb-iv-fill" :style="{ width: `${pal.ivs.hp}%`, background: ivColor(pal.ivs.hp) }" /></div>
            </div>
            <div class="wb-iv-cell">
              <div style="display: flex; justify-content: space-between; font-size: 11px;">
                <span class="wb-muted">{{ isZh ? '攻击' : 'ATK' }}</span>
                <b class="tabular-nums">{{ Math.max(pal.ivs.shot, pal.ivs.melee) }}</b>
              </div>
              <div class="wb-iv-track"><div class="wb-iv-fill" :style="{ width: `${Math.max(pal.ivs.shot, pal.ivs.melee)}%`, background: ivColor(Math.max(pal.ivs.shot, pal.ivs.melee)) }" /></div>
            </div>
            <div class="wb-iv-cell">
              <div style="display: flex; justify-content: space-between; font-size: 11px;">
                <span class="wb-muted">{{ isZh ? '防御' : 'DEF' }}</span>
                <b class="tabular-nums">{{ pal.ivs.defense }}</b>
              </div>
              <div class="wb-iv-track"><div class="wb-iv-fill" :style="{ width: `${pal.ivs.defense}%`, background: ivColor(pal.ivs.defense) }" /></div>
            </div>
          </div>

          <n-space size="small">
            <PassiveBadge v-for="pid in pal.passiveIds" :key="pid" :skill-id="pid" :skill-map="passiveMap" :lang="lang" />
          </n-space>

          <div
            style="display: flex; justify-content: space-between; align-items: center; gap: 4px; margin-top: 10px; padding-top: 8px; border-top: 1px solid var(--wb-border);"
          >
            <n-button
              size="tiny"
              quaternary
              :title="isZh ? '生成该帕鲁的高清毕业展示卡' : 'Export HD build card for this Pal'"
              @click="emit('export-pal-card', pal)"
            >
              <template #icon><ImageIcon :size="11" /></template>
              {{ isZh ? '晒卡' : 'Card' }}
            </n-button>
            <div style="display: flex; gap: 4px;">
              <n-button size="tiny" quaternary @click="emit('open-codex', speciesMap.get(pal.speciesId)?.id ?? pal.speciesId)">
                <template #icon><BookOpen :size="11" /></template>
                {{ isZh ? '图鉴' : 'Codex' }}
              </n-button>
              <n-button size="tiny" quaternary type="info" @click="emit('breed-as-parent', speciesMap.get(pal.speciesId)?.id ?? pal.speciesId)">
                <template #icon><GitFork :size="11" /></template>
                {{ isZh ? '当亲代' : 'Parent' }}
              </n-button>
              <n-button size="tiny" secondary type="primary" @click="emit('breed-target', speciesMap.get(pal.speciesId)?.id ?? pal.speciesId)">
                {{ isZh ? '做目标' : 'Target' }}
              </n-button>
            </div>
          </div>
        </div>
      </div>

      <div
        v-if="filteredPals.length > palPageSize"
        style="display: flex; justify-content: center; padding-top: 4px;"
      >
        <n-pagination
          v-model:page="palPage"
          :page-size="palPageSize"
          :item-count="filteredPals.length"
          size="small"
        />
      </div>
    </template>

    <template v-else>
      <div class="wb-toolbar" style="flex-direction: column; align-items: stretch; gap: 10px;">
        <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px;">
          <div class="wb-inline-metrics">
            <span>{{ isZh ? '已持有' : 'Owned' }} <b style="color: var(--wb-gold);">{{ ownedSchematicCount }}</b> / {{ gameData.schematics.length }}</span>
            <span class="wb-sep">·</span>
            <span>{{ isZh ? `合并「个人背包 + ${(!guild?.guildName || guild.guildName === '无名公会' || guild.guildName === 'Unnamed Guild') ? '个人默认公会' : guild.guildName}储物箱」` : `Bag + ${(!guild?.guildName || guild.guildName === '无名公会' || guild.guildName === 'Unnamed Guild') ? 'Solo Guild' : guild.guildName} chests` }}</span>
            <span class="wb-sep">·</span>
            <span>{{ isZh ? '命中' : 'Matched' }} <b>{{ filteredSchematics.length }}</b>{{ isZh ? ' 张' : '' }}</span>
          </div>
          <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 10px;">
            <label
              style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer; user-select: none; white-space: nowrap;"
              @click="schematicUsableOnly = !schematicUsableOnly"
            >
              <n-switch :value="schematicUsableOnly" size="small" @update:value="(v) => (schematicUsableOnly = v)" @click.stop />
              <span class="wb-muted tabular-nums" style="font-size: 12px;" :style="schematicUsableOnly ? 'color: #5eead4;' : ''">
                {{ isZh ? `仅 Lv.${player.level} 可用` : `Usable ≤Lv.${player.level}` }}
              </span>
            </label>
            <div style="display: inline-flex; align-items: center; gap: 6px;">
              <ArrowUpDown :size="13" style="color: var(--wb-muted);" />
              <n-select
                v-model:value="schematicSortBy"
                size="small"
                style="width: 162px;"
                :options="isZh ? [
                  { label: '未获得优先', value: 'missing_first' },
                  { label: '当前等级可用优先', value: 'level_fit' },
                  { label: '传奇品质优先', value: 'rarity_desc' },
                  { label: '攻防数值从高到低', value: 'stat_desc' },
                  { label: '科技等级从高到低', value: 'tech_desc' },
                  { label: '按图纸名称排序', value: 'name_asc' },
                ] : [
                  { label: 'Missing First', value: 'missing_first' },
                  { label: 'Usable at Lv First', value: 'level_fit' },
                  { label: 'Legendary First', value: 'rarity_desc' },
                  { label: 'ATK/DEF Desc', value: 'stat_desc' },
                  { label: 'Tech Level Desc', value: 'tech_desc' },
                  { label: 'Name A–Z', value: 'name_asc' },
                ]"
              />
            </div>
            <n-button v-if="hasSchematicFilters" size="tiny" quaternary type="info" @click="resetSchematicFilters">
              <template #icon><RotateCcw :size="12" /></template>
              {{ isZh ? '重置' : 'Reset' }}
            </n-button>
          </div>
        </div>

        <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px;">
          <n-input v-model:value="schematicKeyword" size="small" :placeholder="isZh ? '搜图纸名 / 掉落来源…' : 'Search schematic / drop…'" clearable style="width: min(260px, 100%);">
            <template #prefix><Search :size="13" /></template>
          </n-input>
        </div>

        <!-- 设计图状态与品质直点栏 -->
        <div style="display: flex; align-items: center; gap: 8px;">
          <span class="wb-muted" style="font-size: 11.5px; min-width: 30px; flex-shrink: 0;">{{ isZh ? '状态' : 'State' }}</span>
          <div class="wb-chip-strip" style="display: flex; flex-wrap: wrap; align-items: center; gap: 5px; flex: 1; min-width: 0;">
            <button
              v-for="st in ([
                { value: 'all', zh: '全部', en: 'All' },
                { value: 'missing', zh: '未获得', en: 'Missing' },
                { value: 'owned', zh: '已持有', en: 'Owned' },
              ] as const)"
              :key="st.value"
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': schematicFilter === st.value }"
              style="padding: 3px 9px; font-size: 11.5px;"
              @click="schematicFilter = st.value"
            >
              {{ isZh ? st.zh : st.en }}
            </button>
            <span class="wb-sep" style="margin: 0 2px;">|</span>
            <button
              v-for="rar in ([
                { value: 'all', zh: '全品质', en: 'All Tiers' },
                { value: 'legendary', zh: '传奇', en: 'Legendary' },
                { value: 'epic', zh: '史诗', en: 'Epic' },
              ] as const)"
              :key="rar.value"
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': schematicRarity === rar.value }"
              style="padding: 3px 9px; font-size: 11.5px;"
              :style="
                schematicRarity !== rar.value && rar.value === 'legendary'
                  ? 'border-color: rgba(245, 185, 66, 0.3); color: #fde68a;'
                  : schematicRarity !== rar.value && rar.value === 'epic'
                    ? 'border-color: rgba(167, 139, 250, 0.3); color: #ddd6fe;'
                    : ''
              "
              @click="schematicRarity = rar.value"
            >
              {{ isZh ? rar.zh : rar.en }}
            </button>
          </div>
        </div>

        <!-- 设计图部位直点栏 -->
        <div style="display: flex; align-items: center; gap: 8px;">
          <span class="wb-muted" style="font-size: 11.5px; min-width: 30px; flex-shrink: 0;">{{ isZh ? '部位' : 'Slot' }}</span>
          <div class="wb-chip-strip" style="display: flex; flex-wrap: wrap; align-items: center; gap: 5px; flex: 1; min-width: 0;">
            <button
              v-for="sl in ([
                { value: 'all', zh: '全部部位', en: 'All Slots' },
                { value: 'weapon', zh: '武器', en: 'Weapon' },
                { value: 'armor', zh: '防具', en: 'Armor' },
                { value: 'helm', zh: '头盔', en: 'Headgear' },
                { value: 'shield', zh: '护盾', en: 'Shield' },
                { value: 'accessory', zh: '饰品', en: 'Accessory' },
                { value: 'other', zh: '杂项', en: 'Misc' },
              ] as const)"
              :key="sl.value"
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': schematicSlot === sl.value }"
              style="padding: 3px 9px; font-size: 11.5px;"
              @click="schematicSlot = sl.value"
            >
              {{ isZh ? sl.zh : sl.en }}
            </button>
          </div>
        </div>

        <!-- 设计图掉落区直点栏 -->
        <div style="display: flex; align-items: center; gap: 8px;">
          <span class="wb-muted" style="font-size: 11.5px; min-width: 30px; flex-shrink: 0;">{{ isZh ? '来源' : 'Drop' }}</span>
          <div class="wb-chip-strip" style="display: flex; flex-wrap: wrap; align-items: center; gap: 5px; flex: 1; min-width: 0;">
            <button
              v-for="src in ([
                { value: 'all', zh: '全部掉落区', en: 'All Sources' },
                { value: 'oilrig', zh: '石油钻井平台', en: 'Oil Rigs' },
                { value: 'worldtree', zh: '世界树 / 天坠', en: 'World Tree / Feybreak' },
                { value: 'boss', zh: '头目 / 高塔', en: 'Alpha / Tower Bosses' },
                { value: 'chest', zh: '宝箱 / 地下城', en: 'Chests / Dungeons' },
              ] as const)"
              :key="src.value"
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': schematicSourceGroup === src.value }"
              style="padding: 3px 9px; font-size: 11.5px;"
              @click="schematicSourceGroup = src.value"
            >
              {{ isZh ? src.zh : src.en }}
            </button>
          </div>
        </div>
      </div>

      <div
        v-if="filteredSchematics.length > schematicPageSize"
        style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;"
      >
        <span class="wb-muted" style="font-size: 12px;">
          <template v-if="isZh">第 {{ (schematicPage - 1) * schematicPageSize + 1 }}–{{ Math.min(schematicPage * schematicPageSize, filteredSchematics.length) }} 张 / 共 {{ filteredSchematics.length }} 张</template>
          <template v-else>{{ (schematicPage - 1) * schematicPageSize + 1 }}–{{ Math.min(schematicPage * schematicPageSize, filteredSchematics.length) }} of {{ filteredSchematics.length }}</template>
        </span>
        <n-pagination
          v-model:page="schematicPage"
          :page-size="schematicPageSize"
          :item-count="filteredSchematics.length"
          size="small"
        />
      </div>

      <div v-if="displayedSchematics.length === 0" class="wb-card" style="padding: 30px 16px;">
        <n-empty :description="isZh ? '当前筛选条件下未找到匹配的设计图。' : 'No schematics match the active filters.'" />
      </div>

      <div v-else class="wb-card-grid-4">
        <div
          v-for="sc in displayedSchematics"
          :key="sc.itemId"
          class="wb-card"
          :class="{ 'is-owned': ownedSchematicSet.has(sc.itemId) }"
          style="display: flex; gap: 11px; align-items: flex-start; padding: 12px 13px;"
        >
          <div
            style="position: relative; width: 44px; height: 44px; border-radius: 10px; background: var(--wb-icon-plate); flex-shrink: 0; display: flex; align-items: center; justify-content: center; padding: 4px;"
            :style="
              sc.rarity === 'legendary'
                ? 'border: 1px solid rgba(245,185,66,0.45);'
                : 'border: 1px solid rgba(167,139,250,0.38);'
            "
          >
            <img
              v-if="sc.iconPath"
              :src="sc.iconPath"
              :alt="isZh ? sc.nameZh : sc.nameEn"
              decoding="sync"
              style="width: 100%; height: 100%; object-fit: contain;"
            />
            <img
              :src="'./icons/items/T_itemicon_Material_Blueprint.webp'"
              alt=""
              decoding="sync"
              style="position: absolute; right: -4px; bottom: -4px; width: 16px; height: 16px; border-radius: 4px; background: #11161a; border: 1px solid var(--wb-border-strong); padding: 1px;"
            />
          </div>
          <div style="flex: 1; min-width: 0;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 4px;">
              <strong
                style="font-size: 13px; line-height: 1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; flex: 1;"
                :title="lang === 'zh' ? sc.nameZh : sc.nameEn"
              >
                {{ lang === 'zh' ? sc.nameZh : sc.nameEn }}
              </strong>
              <span
                style="display: inline-flex; align-items: center; gap: 4px; font-size: 11px; flex-shrink: 0;"
                :style="{ color: ownedSchematicSet.has(sc.itemId) ? 'var(--wb-emerald)' : 'var(--wb-muted)' }"
              >
                <span class="wb-status-dot" :class="ownedSchematicSet.has(sc.itemId) ? 'is-ok' : 'is-idle'" />
                {{ ownedSchematicSet.has(sc.itemId) ? (isZh ? '已持有' : 'Owned') : (isZh ? '未获得' : 'Missing') }}
              </span>
            </div>
            <div class="wb-muted tabular-nums" style="font-size: 11.5px; margin-bottom: 5px; display: flex; flex-wrap: wrap; gap: 5px;">
              <span :style="{ color: sc.rarity === 'legendary' ? '#f5b942' : '#c4b5fd', fontWeight: 600 }">
                {{ sc.rarity === 'legendary' ? (isZh ? '传奇' : 'Legendary') : (isZh ? '史诗' : 'Epic') }}
              </span>
              <span>· {{ slotLabel(sc.slotType) }}</span>
              <span
                v-if="sc.unlockTechLevel"
                :style="{
                  color: evaluateUnlockStatus(sc.unlockTechLevel, player.level).unlocked ? '#6ee7b7' : '#fcd34d',
                  fontWeight: 600,
                }"
              >
                · {{
                  evaluateUnlockStatus(sc.unlockTechLevel, player.level).unlocked
                    ? `Lv.${sc.unlockTechLevel} ✓`
                    : (isZh
                        ? `Lv.${sc.unlockTechLevel} (差${evaluateUnlockStatus(sc.unlockTechLevel, player.level).diff}级)`
                        : `Lv.${sc.unlockTechLevel} (-${evaluateUnlockStatus(sc.unlockTechLevel, player.level).diff})`)
                }}
              </span>
              <span v-if="sc.physicalAtk" style="color: #fca5a5;">· ATK {{ sc.physicalAtk }}</span>
              <span v-else-if="sc.physicalDef" style="color: #93c5fd;">· DEF {{ sc.physicalDef }}</span>
            </div>
            <div class="wb-muted" style="font-size: 11.5px; line-height: 1.45;">
              {{ isZh ? sc.dropSourceZh : (sc.dropSourceEn || sc.dropSourceZh) }}
            </div>
            <div v-if="sc.relatedMarkerGuid" style="margin-top: 6px;">
              <button
                type="button"
                class="wb-res-link-chip"
                @click="emit('locate-marker', sc.relatedMarkerGuid!)"
              >
                <Compass :size="11" />
                {{ isZh ? '在地图定位头目' : 'Locate Boss on Map' }} ↗
              </button>
            </div>
          </div>
        </div>
      </div>

      <div
        v-if="filteredSchematics.length > schematicPageSize"
        style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; padding-top: 4px;"
      >
        <span class="wb-muted" style="font-size: 12px;">
          <template v-if="isZh">第 {{ (schematicPage - 1) * schematicPageSize + 1 }}–{{ Math.min(schematicPage * schematicPageSize, filteredSchematics.length) }} 张 / 共 {{ filteredSchematics.length }} 张</template>
          <template v-else>{{ (schematicPage - 1) * schematicPageSize + 1 }}–{{ Math.min(schematicPage * schematicPageSize, filteredSchematics.length) }} of {{ filteredSchematics.length }}</template>
        </span>
        <n-pagination
          v-model:page="schematicPage"
          :page-size="schematicPageSize"
          :item-count="filteredSchematics.length"
          size="small"
        />
      </div>

      <n-collapse>
        <n-collapse-item :title="isZh ? '次要账本：12 捕奖励与 4 星浓缩（116 只）狗粮统计' : 'Condensation Ledger: 12-Capture & 4★ Fodder (116 Pals)'" name="condense">
          <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px;">
            <div
              v-for="row in condensationSummary"
              :key="row.species.id"
              style="padding: 10px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); display: flex; align-items: center; gap: 10px;"
            >
              <PalAvatar :species="row.species" :species-id="row.species.id" :size="34" :show-element="false" :lang="lang" />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                  <span class="wb-pal-name-row" style="min-width: 0;">
                    <PalElementIcons :elements="row.species.elements" :size="13" :lang="lang" />
                    <strong style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">{{ lang === 'zh' ? row.species.nameZh : row.species.nameEn }}</strong>
                  </span>
                  <span class="tabular-nums" :style="{ fontSize: '11.5px', color: row.captured >= 12 ? 'var(--wb-emerald)' : 'var(--wb-gold)', flexShrink: 0 }">
                    {{ row.captured }}/12
                  </span>
                </div>
                <div class="wb-muted" style="margin-top: 3px;">
                  <template v-if="row.fourStarCount > 0">
                    <span style="color: var(--wb-emerald); font-weight: 600;">
                      {{ isZh ? `已满 4★ (×${row.fourStarCount})` : `4★ Max (×${row.fourStarCount})` }}
                    </span>
                    <span class="wb-muted"> · {{ isZh ? `现存 ${row.owned} 只` : `${row.owned} owned` }}</span>
                  </template>
                  <template v-else>
                    {{ isZh ? `现存 ${row.owned} 只 · 差 ${row.leftForNext4Star} 只满 4 星` : `${row.owned} owned · ${row.leftForNext4Star} left for 4★` }}
                  </template>
                </div>
              </div>
            </div>
          </div>
        </n-collapse-item>
      </n-collapse>
    </template>
  </div>
</template>

<style scoped>
.wb-pal-sort-hint {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  color: #5eead4;
  background: rgba(45, 212, 191, 0.1);
  border: 1px solid rgba(45, 212, 191, 0.28);
}

.wb-pal-loc-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 6px;
  font-size: 10.5px;
  font-weight: 600;
  flex-shrink: 0;
  line-height: 1.35;
}

.wb-pal-loc-pill.is-box {
  color: var(--wb-muted);
  background: rgba(148, 163, 184, 0.08);
  border: 1px solid rgba(148, 163, 184, 0.16);
}

.wb-pal-loc-pill.is-base {
  color: #6ee7b7;
  background: rgba(16, 185, 129, 0.13);
  border: 1px solid rgba(52, 211, 153, 0.34);
}

.wb-pal-loc-pill.is-party {
  color: #fcd34d;
  background: rgba(245, 185, 66, 0.13);
  border: 1px solid rgba(245, 185, 66, 0.34);
}

.wb-pal-loc-pill.is-global {
  color: #7dd3fc;
  background: rgba(56, 189, 248, 0.13);
  border: 1px solid rgba(56, 189, 248, 0.34);
}

.wb-pal-work-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  margin-bottom: 9px;
  padding: 5px 7px;
  border-radius: 8px;
  background: rgba(10, 20, 24, 0.55);
  border: 1px solid rgba(148, 179, 174, 0.12);
}

.wb-pal-work-strip.is-focused {
  background: rgba(13, 32, 34, 0.72);
  border-color: rgba(45, 212, 191, 0.28);
}

.wb-pal-work-item {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 5px;
  border-radius: 5px;
  font-size: 11px;
  color: var(--wb-text-soft);
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid transparent;
}

.wb-pal-work-item.is-matched {
  color: #5eead4;
  font-weight: 700;
  background: rgba(45, 212, 191, 0.15);
  border-color: rgba(45, 212, 191, 0.45);
}

.wb-pal-work-item.is-boosted:not(.is-matched) {
  color: #fde68a;
  font-weight: 600;
  border-color: rgba(245, 185, 66, 0.26);
}

.wb-pal-work-plus {
  font-size: 9.5px;
  color: #fcd34d;
  font-weight: 700;
  margin-left: -1px;
}

.wb-pal-work-sig {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.35;
}

.wb-pal-work-sig.is-nocturnal {
  color: #c7d2fe;
  background: rgba(99, 102, 241, 0.16);
  border: 1px solid rgba(129, 140, 248, 0.34);
}

.wb-pal-work-sig.is-speed-up {
  color: #6ee7b7;
  background: rgba(16, 185, 129, 0.15);
  border: 1px solid rgba(52, 211, 153, 0.34);
}

.wb-pal-work-sig.is-speed-down {
  color: #fda4af;
  background: rgba(244, 63, 94, 0.14);
  border: 1px solid rgba(251, 113, 133, 0.34);
}
</style>
