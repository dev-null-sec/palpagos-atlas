<script setup lang="ts">
import { computed, h, nextTick, onMounted, ref, watch } from 'vue';
import { NButton, NEmpty, NInput, NPagination, NSelect, NSwitch, NTag, NSpace, type SelectOption } from 'naive-ui';
import { ArrowUpDown, BookOpen, ChevronDown, ChevronUp, Compass, Crosshair, Filter, GitFork, Image as ImageIcon, Layers, LayoutGrid, List, Lock, LockOpen, Moon, RotateCcw, Search, ShieldCheck, Sparkles, Zap } from 'lucide-vue-next';
import type { ActiveSkillDef, GameDataBundle, PalElementType, SchematicDef, WorkSuitabilityType } from '@/contracts/game-data';
import { getCachedEncyclopediaExtra, loadEncyclopediaExtra, type PalExtraInfo } from '@/contracts/encyclopedia';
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
import {
  buildSaveRareSeedCounts,
  getPalProtectionReasons,
  type BreedingQueueTargetRef,
  type PalProtectionReason,
} from '@/utils/pal-protection';
import { useToast } from '@/utils/toast';
import PassiveBadge from '@/components/PassiveBadge.vue';
import PalAvatar from '@/components/PalAvatar.vue';
import PalElementIcons from '@/components/PalElementIcons.vue';

const props = defineProps<{
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  guild?: GuildSummary;
  serverWide?: boolean;
  gameData: GameDataBundle;
  highlightedPalId?: string;
  navigationTick?: number;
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
const selectedSpeciesId = ref<string | null>(null);
const locationFilter = ref<'local' | 'palbox' | 'base' | 'party' | 'global_storage'>('local');
const lockFilter = ref<'all' | 'unlocked' | 'locked'>('all');
const genderFilter = ref<'all' | 'Male' | 'Female'>('all');
const passiveTierFilter = ref<'all' | 'rainbow' | 'gold'>('all');
const selectedPassiveIds = ref<string[]>([]);
const selectedActiveSkillId = ref<string | null>(null);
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
const protectOnly = ref(false);
const protectCategory = ref<'all' | 'invested' | 'clean_build' | 'rare_seed'>('all');
const palViewMode = ref<'cards' | 'grid'>('cards');
const boxGridPage = ref(1);
const selectedGridPalId = ref<string | null>(null);
const palExtraMap = ref<Record<string, PalExtraInfo>>(getCachedEncyclopediaExtra()?.palExtra ?? {});

function readBreedingQueueTargets(): BreedingQueueTargetRef[] {
  try {
    const raw = localStorage.getItem('palpagos_breeding_queue_v1');
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((x) => x && typeof x.speciesId === 'string' && Array.isArray(x.passiveIds))
      .map((x) => ({ speciesId: x.speciesId, passiveIds: x.passiveIds, activeSkillId: x.activeSkillId }));
  } catch {
    return [];
  }
}

const breedingQueueTargets = ref<BreedingQueueTargetRef[]>(readBreedingQueueTargets());

onMounted(async () => {
  breedingQueueTargets.value = readBreedingQueueTargets();
  if (Object.keys(palExtraMap.value).length === 0) {
    const extra = await loadEncyclopediaExtra();
    if (extra?.palExtra) {
      palExtraMap.value = extra.palExtra;
    }
  }
});
const showAdvancedFilters = ref(false);
const showCondenseLedger = ref(false);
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

const advancedFilterCount = computed(() => {
  let n = 0;
  if (elementFilters.value.length > 0) n += elementFilters.value.length;
  if (workFilters.value.length > 0) n += workFilters.value.length;
  if (selectedPassiveIds.value.length > 0) n += selectedPassiveIds.value.length;
  if (selectedActiveSkillId.value) n += 1;
  if (genderFilter.value !== 'all') n += 1;
  if (lockFilter.value === 'locked') n += 1;
  if (passiveTierFilter.value !== 'all') n += 1;
  if (nocturnalOnly.value) n += 1;
  if (workSpeedOnly.value) n += 1;
  if (noNegativeOnly.value) n += 1;
  if (bossOnly.value) n += 1;
  if (endgameOnly.value) n += 1;
  if (luckyOnly.value) n += 1;
  if (fourStarOnly.value) n += 1;
  if (highIvOnly.value) n += 1;
  return n;
});

const hasPalFilters = computed(
  () =>
    keyword.value.trim().length > 0 ||
    Boolean(selectedSpeciesId.value) ||
    locationFilter.value !== 'local' ||
    lockFilter.value !== 'all' ||
    protectOnly.value ||
    advancedFilterCount.value > 0 ||
    palSortBy.value !== 'iv'
);

function resetPalFilters() {
  keyword.value = '';
  selectedSpeciesId.value = null;
  locationFilter.value = 'local';
  lockFilter.value = 'all';
  genderFilter.value = 'all';
  passiveTierFilter.value = 'all';
  selectedPassiveIds.value = [];
  selectedActiveSkillId.value = null;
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
  protectOnly.value = false;
  protectCategory.value = 'all';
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

function canonicalSpeciesId(speciesId: string): string {
  return speciesMap.value.get(speciesId)?.id ?? speciesId;
}

function isPalLocked(pal: ParsedPalInstance): boolean {
  return (pal.favoriteIndex ?? 0) > 0;
}

function formatFavoriteTier(pal: ParsedPalInstance): string {
  const idx = pal.favoriteIndex ?? 0;
  if (idx === 1) return 'I';
  if (idx === 2) return 'II';
  if (idx === 3) return 'III';
  return idx > 0 ? String(idx) : '';
}

function formatLockTooltip(pal: ParsedPalInstance): string {
  const tier = formatFavoriteTier(pal);
  return isZh.value
    ? `游戏内已收藏/上锁（收藏 ${tier}，防浓缩/解体/出售）`
    : `Favorited / Locked in-game (Fav ${tier} — protected from condensing/butchering)`;
}

function locationScopedPool(loc: typeof locationFilter.value): ParsedPalInstance[] {
  if (loc === 'global_storage') return globalPals.value;
  if (loc === 'local') return localPals.value;
  return localPals.value.filter((p) => p.location.kind === loc);
}

interface SpeciesPickerOption extends SelectOption {
  value: string;
  label: string;
  count: number;
  iconPath?: string;
  nameZh: string;
  nameEn: string;
  zukanIndex?: string;
}

const speciesSelectOptions = computed<SpeciesPickerOption[]>(() => {
  const pool = locationScopedPool(locationFilter.value);
  const counts = new Map<string, number>();
  for (const p of pool) {
    const cid = canonicalSpeciesId(p.speciesId);
    counts.set(cid, (counts.get(cid) ?? 0) + 1);
  }
  const ids = new Set<string>(counts.keys());
  if (selectedSpeciesId.value) ids.add(selectedSpeciesId.value);

  return [...ids]
    .map((id) => {
      const sp = speciesMap.value.get(id);
      const count = counts.get(id) ?? 0;
      const nameZh = sp?.nameZh ?? id;
      const nameEn = sp?.nameEn ?? id;
      const displayName = isZh.value ? nameZh : nameEn;
      return {
        value: id,
        label: `${displayName} (${count})`,
        count,
        iconPath: sp?.iconPath,
        nameZh,
        nameEn,
        zukanIndex: sp?.zukanIndex,
        _sortDex: parseZukanSortKey(sp?.zukanIndex, sp?.indexOrder ?? 9999),
      };
    })
    .sort((a, b) => b.count - a.count || a._sortDex - b._sortDex);
});

function filterSpeciesOption(pattern: string, option: SelectOption): boolean {
  const q = pattern.trim();
  if (!q) return true;
  const opt = option as SpeciesPickerOption;
  return matchesLocalizedSearch(
    q,
    {
      zh: [opt.nameZh],
      en: [opt.nameEn],
      common: [opt.value, opt.zukanIndex, opt.zukanIndex ? `#${opt.zukanIndex}` : undefined],
    },
    props.lang
  );
}

function renderSpeciesOptionLabel(option: SelectOption) {
  const opt = option as SpeciesPickerOption;
  const name = isZh.value ? opt.nameZh : opt.nameEn;
  return h(
    'div',
    {
      style: 'display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; min-width: 0;',
    },
    [
      h('span', { style: 'display: inline-flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden;' }, [
        opt.iconPath
          ? h('img', {
              src: opt.iconPath,
              alt: '',
              style: 'width: 18px; height: 18px; border-radius: 50%; object-fit: cover; flex-shrink: 0; background: var(--wb-surface-2);',
            })
          : null,
        h(
          'span',
          { style: 'overflow: hidden; text-overflow: ellipsis; white-space: nowrap;' },
          name
        ),
      ]),
      h(
        'span',
        { class: 'wb-muted tabular-nums', style: 'font-size: 11px; flex-shrink: 0;' },
        `×${opt.count}`
      ),
    ]
  );
}

const activeSpeciesScopePool = computed(() => {
  const base = locationScopedPool(locationFilter.value);
  if (!selectedSpeciesId.value) return base;
  const target = selectedSpeciesId.value;
  return base.filter((p) => canonicalSpeciesId(p.speciesId) === target);
});

const lockedInScopeCount = computed(() => activeSpeciesScopePool.value.filter(isPalLocked).length);

const selectedSpeciesExtraLocationSummary = computed(() => {
  if (!selectedSpeciesId.value || locationFilter.value === 'global_storage') return '';
  const target = selectedSpeciesId.value;
  let baseCnt = 0;
  let partyCnt = 0;
  for (const p of localPals.value) {
    if (canonicalSpeciesId(p.speciesId) !== target) continue;
    if (p.location.kind === 'base') baseCnt++;
    else if (p.location.kind === 'party') partyCnt++;
  }
  const parts: string[] = [];
  if (baseCnt > 0) parts.push(isZh.value ? `${baseCnt} 只在据点` : `${baseCnt} at Base`);
  if (partyCnt > 0) parts.push(isZh.value ? `${partyCnt} 只在队伍` : `${partyCnt} in Party`);
  if (parts.length === 0) return '';
  return isZh.value ? `另有 ${parts.join(' · ')}` : `Also ${parts.join(' · ')}`;
});
const activeSkillMap = computed(() => {
  const map = new Map<string, ActiveSkillDef>();
  for (const sk of props.gameData.activeSkills ?? []) {
    map.set(sk.id, sk);
    map.set(sk.id.toLowerCase(), sk);
  }
  return map;
});

function palEquippedSkillNames(pal: ParsedPalInstance): Array<{ id: string; label: string }> {
  const out: Array<{ id: string; label: string }> = [];
  const seen = new Set<string>();
  for (const rawId of pal.equippedActiveSkills ?? []) {
    if (!rawId || seen.has(rawId)) continue;
    seen.add(rawId);
    const cleaned = rawId.replace(/^EPalWazaID::/i, '');
    const hit = activeSkillMap.value.get(cleaned) ?? activeSkillMap.value.get(cleaned.toLowerCase());
    if (hit) {
      out.push({ id: cleaned, label: isZh.value ? hit.nameZh : hit.nameEn });
    }
  }
  return out;
}

const passiveSelectOptions = computed(() => {
  const counts = new Map<string, number>();
  for (const p of localPals.value) {
    for (const pid of new Set(p.passiveIds)) {
      counts.set(pid, (counts.get(pid) ?? 0) + 1);
    }
  }
  const tierRank: Record<string, number> = { rainbow: 0, gold: 1, white: 2, negative: 3 };
  return props.gameData.passives
    .filter((p) => (counts.get(p.id) ?? 0) > 0 || selectedPassiveIds.value.includes(p.id))
    .sort((a, b) => (tierRank[a.tier] ?? 9) - (tierRank[b.tier] ?? 9) || (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0))
    .map((p) => ({
      label: `${isZh.value ? p.nameZh : p.nameEn} (${counts.get(p.id) ?? 0})`,
      value: p.id,
    }));
});

const activeSkillSelectOptions = computed(() => {
  const counts = new Map<string, number>();
  const pool = locationFilter.value === 'global_storage' ? globalPals.value : localPals.value;
  for (const p of pool) {
    const seen = new Set<string>();
    for (const raw of p.equippedActiveSkills ?? []) {
      const cleaned = raw.replace(/^EPalWazaID::/i, '').toLowerCase();
      if (!cleaned || seen.has(cleaned)) continue;
      seen.add(cleaned);
      counts.set(cleaned, (counts.get(cleaned) ?? 0) + 1);
    }
  }
  return (props.gameData.activeSkills ?? [])
    .filter((sk) => (counts.get(sk.id.toLowerCase()) ?? 0) > 0 || selectedActiveSkillId.value === sk.id)
    .sort((a, b) => (counts.get(b.id.toLowerCase()) ?? 0) - (counts.get(a.id.toLowerCase()) ?? 0) || b.power - a.power)
    .map((sk) => ({
      label: `${isZh.value ? sk.nameZh : sk.nameEn} (${counts.get(sk.id.toLowerCase()) ?? 0})`,
      value: sk.id,
    }));
});

const saveRareSeedCounts = computed(() => buildSaveRareSeedCounts(localPals.value));

const protectionCtx = computed(() => ({
  speciesMap: speciesMap.value,
  palExtraMap: palExtraMap.value,
  passiveMap: passiveMap.value,
  activeSkillMap: activeSkillMap.value,
  saveRareSeedCounts: saveRareSeedCounts.value,
  breedingQueue: breedingQueueTargets.value,
}));

const palProtectionCache = computed(() => {
  const m = new Map<string, PalProtectionReason[]>();
  const ctx = protectionCtx.value;
  for (const p of props.save.pals) {
    const reasons = getPalProtectionReasons(p, ctx);
    if (reasons.length > 0) m.set(p.instanceId, reasons);
  }
  return m;
});

function getProtectionReasons(p: ParsedPalInstance): PalProtectionReason[] {
  return palProtectionCache.value.get(p.instanceId) ?? [];
}

function isWorthProtecting(p: ParsedPalInstance): boolean {
  return palProtectionCache.value.has(p.instanceId);
}

function matchesProtectCategory(
  p: ParsedPalInstance,
  cat: 'all' | 'invested' | 'clean_build' | 'rare_seed'
): boolean {
  const reasons = getProtectionReasons(p);
  if (reasons.length === 0) return false;
  if (cat === 'all') return true;
  const isInvested = reasons.some((r) => r.category === 'invested');
  if (cat === 'invested') return isInvested;
  // 「对口干净胚子」与「纯净/唯一火种」聚焦于尚未升星培养的 0★ 隐藏宝藏，避免被几十只已 4★ 老成品淹没
  if (cat === 'clean_build') return !isInvested && reasons.some((r) => r.category === 'clean_build');
  return !isInvested && reasons.some((r) => r.category === 'rare_seed' || r.category === 'special');
}

const protectedCategoryCounts = computed(() => {
  const basePool = activeSpeciesScopePool.value;
  const pool =
    lockFilter.value === 'unlocked'
      ? basePool.filter((p) => !isPalLocked(p))
      : lockFilter.value === 'locked'
        ? basePool.filter(isPalLocked)
        : basePool;
  let all = 0;
  let invested = 0;
  let cleanBuild = 0;
  let rareSeed = 0;
  for (const p of pool) {
    const rs = getProtectionReasons(p);
    if (rs.length === 0) continue;
    all++;
    const isInv = rs.some((r) => r.category === 'invested');
    if (isInv) {
      invested++;
    } else {
      if (rs.some((r) => r.category === 'clean_build')) cleanBuild++;
      if (rs.some((r) => r.category === 'rare_seed' || r.category === 'special')) rareSeed++;
    }
  }
  return { all, invested, cleanBuild, rareSeed };
});

const protectedPalCount = computed(() => protectedCategoryCounts.value.all);

const ready4StarCount = computed(
  () => condensationSummary.value.filter((r) => r.fourStarCount === 0 && r.leftForNext4Star === 0).length
);

function filterToSpeciesInspect(speciesId: string, protectInGrid: boolean, excludeAlreadyLocked = false) {
  showCondenseLedger.value = false;
  locationFilter.value = protectInGrid ? 'palbox' : 'local';
  selectedSpeciesId.value = canonicalSpeciesId(speciesId);
  keyword.value = '';
  protectOnly.value = protectInGrid;
  protectCategory.value = 'all';
  lockFilter.value = excludeAlreadyLocked ? 'unlocked' : 'all';
  if (protectInGrid) {
    palViewMode.value = 'grid';
  }
  palPage.value = 1;
}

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
    if (selectedSpeciesId.value && canonicalSpeciesId(p.speciesId) !== selectedSpeciesId.value) return false;
    if (lockFilter.value === 'unlocked' && isPalLocked(p)) return false;
    if (lockFilter.value === 'locked' && !isPalLocked(p)) return false;
    if (genderFilter.value !== 'all' && p.gender !== genderFilter.value) return false;
    if (passiveTierFilter.value !== 'all') {
      const want = passiveTierFilter.value;
      if (!p.passiveIds.some((pid) => pMap.get(pid)?.tier === want)) return false;
    }
    if (selectedPassiveIds.value.length > 0) {
      if (!selectedPassiveIds.value.every((pid) => p.passiveIds.includes(pid))) return false;
    }
    if (selectedActiveSkillId.value) {
      const wantSk = selectedActiveSkillId.value.toLowerCase();
      const hasSk = (p.equippedActiveSkills ?? []).some(
        (raw) => raw.replace(/^EPalWazaID::/i, '').toLowerCase() === wantSk
      );
      if (!hasSk) return false;
    }
    if (protectOnly.value && !matchesProtectCategory(p, protectCategory.value)) return false;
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
    const activeSkills = (p.equippedActiveSkills ?? [])
      .map((raw) => {
        const cleaned = raw.replace(/^EPalWazaID::/i, '');
        return activeSkillMap.value.get(cleaned) ?? activeSkillMap.value.get(cleaned.toLowerCase());
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    const skillZh = activeSkills.map((s) => s.nameZh);
    const skillEn = activeSkills.map((s) => s.nameEn);
    const locStr = formatLoc(p);
    const slotCode =
      p.location.boxPage != null && p.location.boxSlot != null
        ? `P${p.location.boxPage}-${p.location.boxSlot}`
        : undefined;
    return matchesLocalizedSearch(
      kw,
      {
        zh: [sp?.nameZh, p.nickname, p.mutationTag, ...passiveZh, ...skillZh, isZh.value ? locStr : undefined],
        en: [sp?.nameEn, p.nickname, p.mutationTag, ...passiveEn, ...skillEn, !isZh.value ? locStr : undefined],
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

function palCardKey(p: ParsedPalInstance): string {
  return `${p.instanceId}::${p.location.kind}::${p.location.containerId ?? ''}::${p.location.boxPage ?? ''}::${p.location.boxSlot ?? ''}`;
}

function clampStar(n: number | undefined): number {
  return Math.max(0, Math.min(4, Math.floor(n ?? 0)));
}

const palMaxPage = computed(() => Math.max(1, Math.ceil(filteredPals.value.length / palPageSize)));
const safePalPage = computed(() => Math.max(1, Math.min(palPage.value, palMaxPage.value)));

const displayedPals = computed(() => {
  const start = (safePalPage.value - 1) * palPageSize;
  return filteredPals.value.slice(start, start + palPageSize);
});

// ==================== 游戏内 5×6 帕鲁箱空间网格视图（P1-1 ~ P32-30） ====================
const gridSourcePals = computed(() =>
  locationFilter.value === 'global_storage'
    ? globalPals.value
    : localPals.value.filter((p) => p.location.kind === 'palbox')
);

const filteredPalIdSet = computed(() => new Set(filteredPals.value.map((p) => p.instanceId)));

const hasGridHighlightFilter = computed(
  () =>
    keyword.value.trim().length > 0 ||
    Boolean(selectedSpeciesId.value) ||
    lockFilter.value !== 'all' ||
    protectOnly.value ||
    advancedFilterCount.value > 0
);

const hasExtraGridNarrowing = computed(
  () =>
    keyword.value.trim().length > 0 ||
    Boolean(selectedSpeciesId.value) ||
    protectCategory.value !== 'all' ||
    lockFilter.value === 'locked' ||
    advancedFilterCount.value > 0
);

const gridPageStats = computed(() => {
  let maxPg = 8;
  const occ = new Map<number, number>();
  const mat = new Map<number, number>();
  const anyProt = new Map<number, number>();
  const locked = new Map<number, number>();
  const safeClear = new Map<number, number>();
  const mSet = filteredPalIdSet.value;
  for (const p of gridSourcePals.value) {
    const pg = p.location.boxPage;
    if (typeof pg !== 'number' || pg < 1) continue;
    if (pg > maxPg) maxPg = pg;
    occ.set(pg, (occ.get(pg) ?? 0) + 1);
    if (mSet.has(p.instanceId)) {
      mat.set(pg, (mat.get(pg) ?? 0) + 1);
    }
    const isProt = isWorthProtecting(p);
    const isLck = isPalLocked(p);
    if (isProt) {
      anyProt.set(pg, (anyProt.get(pg) ?? 0) + 1);
    }
    if (isLck) {
      locked.set(pg, (locked.get(pg) ?? 0) + 1);
    }
    if (!isProt && !isLck) {
      safeClear.set(pg, (safeClear.get(pg) ?? 0) + 1);
    }
  }
  const capped = Math.min(32, maxPg);
  const out: Array<{
    page: number;
    occupied: number;
    matched: number;
    totalProtected: number;
    locked: number;
    safeClearable: number;
  }> = [];
  for (let pg = 1; pg <= capped; pg++) {
    out.push({
      page: pg,
      occupied: occ.get(pg) ?? 0,
      matched: mat.get(pg) ?? 0,
      totalProtected: anyProt.get(pg) ?? 0,
      locked: locked.get(pg) ?? 0,
      safeClearable: safeClear.get(pg) ?? 0,
    });
  }
  return out;
});

const currentGridPageStat = computed(
  () =>
    gridPageStats.value.find((s) => s.page === boxGridPage.value) ?? {
      page: boxGridPage.value,
      occupied: 0,
      matched: 0,
      totalProtected: 0,
      locked: 0,
      safeClearable: 0,
    }
);

const gridMatchedPages = computed(() =>
  gridPageStats.value.filter((s) => s.matched > 0)
);

const gridMatchedTotal = computed(() =>
  gridMatchedPages.value.reduce((acc, s) => acc + s.matched, 0)
);

const currentGridSlots = computed(() => {
  const pg = boxGridPage.value;
  const bySlot = new Map<number, ParsedPalInstance>();
  for (const p of gridSourcePals.value) {
    if (p.location.boxPage === pg && typeof p.location.boxSlot === 'number') {
      bySlot.set(p.location.boxSlot, p);
    }
  }
  const mSet = filteredPalIdSet.value;
  const pMap = passiveMap.value;
  const slots: Array<{
    slot: number;
    coord: string;
    pal: ParsedPalInstance | null;
    isMatched: boolean;
    isLocked: boolean;
    protectReasons: PalProtectionReason[];
    hasRainbow: boolean;
  }> = [];
  for (let sl = 1; sl <= 30; sl++) {
    const pal = bySlot.get(sl) ?? null;
    slots.push({
      slot: sl,
      coord: `P${pg}-${sl}`,
      pal,
      isMatched: pal ? mSet.has(pal.instanceId) : false,
      isLocked: pal ? isPalLocked(pal) : false,
      protectReasons: pal ? getProtectionReasons(pal) : [],
      hasRainbow: pal ? pal.passiveIds.some((pid) => pMap.get(pid)?.tier === 'rainbow') : false,
    });
  }
  return slots;
});

const selectedGridPal = computed<ParsedPalInstance | null>(() => {
  if (selectedGridPalId.value) {
    const hit = gridSourcePals.value.find((p) => p.instanceId === selectedGridPalId.value);
    if (hit) return hit;
  }
  const firstMatch = currentGridSlots.value.find((s) => s.pal && s.isMatched)?.pal;
  if (firstMatch) return firstMatch;
  return currentGridSlots.value.find((s) => s.pal)?.pal ?? null;
});

let suppressPalPageReset = false;

watch(
  [
    keyword,
    selectedSpeciesId,
    locationFilter,
    lockFilter,
    genderFilter,
    passiveTierFilter,
    selectedPassiveIds,
    selectedActiveSkillId,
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
    protectOnly,
    protectCategory,
    palSortBy,
    palViewMode,
    () => props.save.pals,
  ],
  () => {
    if (suppressPalPageReset) return;
    palPage.value = 1;
    if (palViewMode.value === 'grid') {
      const curStat = gridPageStats.value.find((s) => s.page === boxGridPage.value);
      if (!curStat || (hasGridHighlightFilter.value && curStat.matched === 0)) {
        const firstHit = gridPageStats.value.find((s) => (hasGridHighlightFilter.value ? s.matched > 0 : s.occupied > 0));
        if (firstHit) boxGridPage.value = firstHit.page;
      }
    }
  }
);

watch(
  () => [props.highlightedPalId, props.navigationTick] as const,
  ([hid]) => {
    if (!hid) return;
    if (activeSubTab.value !== 'palbox') {
      syncingSubTabProp = true;
      activeSubTab.value = 'palbox';
      syncingSubTabProp = false;
    }
    let idx = filteredPals.value.findIndex((p) => p.instanceId === hid);
    const targetPal = props.save.pals.find((p) => p.instanceId === hid);
    if (idx < 0 && targetPal) {
      suppressPalPageReset = true;
      resetPalFilters();
      if (targetPal.location.kind === 'global_storage') {
        locationFilter.value = 'global_storage';
      }
      idx = filteredPals.value.findIndex((p) => p.instanceId === hid);
      void nextTick(() => {
        suppressPalPageReset = false;
      });
    }
    if (idx >= 0) {
      palPage.value = Math.floor(idx / palPageSize) + 1;
      if (targetPal?.location.boxPage) {
        boxGridPage.value = targetPal.location.boxPage;
        selectedGridPalId.value = targetPal.instanceId;
      }
      const domId =
        targetPal?.location.kind === 'global_storage'
          ? `wb-pal-card-global-${hid}`
          : `wb-pal-card-${hid}`;
      void nextTick(() => {
        document.getElementById(domId)?.scrollIntoView({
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

const schematicMaxPage = computed(() =>
  Math.max(1, Math.ceil(filteredSchematics.value.length / schematicPageSize))
);
const safeSchematicPage = computed(() =>
  Math.max(1, Math.min(schematicPage.value, schematicMaxPage.value))
);

const displayedSchematics = computed(() => {
  const start = (safeSchematicPage.value - 1) * schematicPageSize;
  return filteredSchematics.value.slice(start, start + schematicPageSize);
});

watch(
  [
    schematicKeyword,
    schematicFilter,
    schematicRarity,
    schematicSlot,
    schematicSourceGroup,
    schematicUsableOnly,
    schematicSortBy,
    () => props.player.level,
    () => props.save,
  ],
  () => {
    schematicPage.value = 1;
  }
);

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
  if (v >= 95) return 'var(--wb-gold)';
  if (v >= 80) return 'var(--wb-emerald)';
  return 'var(--wb-accent)';
}

const STAR_EQUIV_COUNT = [1, 5, 21, 53, 117];

const condensationSummary = computed(() => {
  const counts = new Map<string, number>();
  const fourStars = new Map<string, number>();
  const nonFourWeight = new Map<string, number>();
  const protectedCounts = new Map<string, number>();
  const unlockedProtectedCounts = new Map<string, number>();
  for (const p of localPals.value) {
    const key = speciesMap.value.get(p.speciesId)?.id ?? p.speciesId;
    counts.set(key, (counts.get(key) ?? 0) + 1);
    const star = Math.max(0, Math.min(4, p.condensationStar ?? 0));
    if (star >= 4) {
      fourStars.set(key, (fourStars.get(key) ?? 0) + 1);
    } else {
      nonFourWeight.set(key, (nonFourWeight.get(key) ?? 0) + (STAR_EQUIV_COUNT[star] ?? 1));
    }
    if (p.location.kind === 'palbox' && isWorthProtecting(p)) {
      protectedCounts.set(key, (protectedCounts.get(key) ?? 0) + 1);
      if (!isPalLocked(p)) {
        unlockedProtectedCounts.set(key, (unlockedProtectedCounts.get(key) ?? 0) + 1);
      }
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
        protectedCount: protectedCounts.get(s.id) ?? 0,
        unlockedProtectedCount: unlockedProtectedCounts.get(s.id) ?? 0,
        leftForNext4Star: Math.max(0, 117 - weight),
        captured: props.player.palCaptureCounts?.[s.id] ?? captureLower.get(s.id.toLowerCase()) ?? 0,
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
          <span class="wb-muted">{{ isZh ? '跨世界全局箱' : 'Global Box' }} <b style="color: var(--wb-accent);">{{ palStats.globalCount }}</b></span>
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
      <div class="wb-toolbar" style="flex-direction: column; align-items: stretch; gap: 9px;">
        <!-- Row 1: 物种直筛 + 关键词搜索 + 视图切换 + 排序 + 更多筛选抽屉 + 4★ 浓缩账本 -->
        <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;">
          <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px; flex: 1; min-width: min(260px, 100%);">
            <n-select
              v-model:value="selectedSpeciesId"
              size="small"
              filterable
              clearable
              :options="speciesSelectOptions"
              :filter="filterSpeciesOption"
              :render-label="renderSpeciesOptionLabel"
              :placeholder="isZh ? '按帕鲁物种直筛…' : 'Filter by Pal species…'"
              style="width: min(210px, 100%);"
            />
            <n-input
              v-model:value="keyword"
              size="small"
              :placeholder="isZh ? '搜词条 / 主动技 / 昵称 / 页格…' : 'Search passive / skill / slot…'"
              clearable
              style="flex: 1; min-width: min(190px, 100%); max-width: 268px;"
            >
              <template #prefix><Search :size="13" /></template>
            </n-input>
          </div>

          <div style="display: flex; flex-wrap: wrap; gap: 6px; align-items: center;">
            <div class="wb-seg-group" role="tablist" :aria-label="isZh ? '帕鲁箱视图模式' : 'Palbox view mode'">
              <button
                type="button"
                role="tab"
                class="wb-seg-btn"
                :class="{ 'is-active': palViewMode === 'cards' }"
                :aria-selected="palViewMode === 'cards'"
                @click="palViewMode = 'cards'"
              >
                <List :size="12" style="vertical-align: -2px; margin-right: 3px;" />
                {{ isZh ? '列表' : 'List' }}
              </button>
              <button
                type="button"
                role="tab"
                class="wb-seg-btn"
                :class="{ 'is-active': palViewMode === 'grid' }"
                :aria-selected="palViewMode === 'grid'"
                :title="isZh ? '按游戏内 5×6 帕鲁箱空间格位查看（P1-1 ~ P32-30）' : 'In-game 5×6 Palbox spatial grid (P1-1 to P32-30)'"
                @click="palViewMode = 'grid'; if (locationFilter === 'base' || locationFilter === 'party') locationFilter = 'palbox';"
              >
                <LayoutGrid :size="12" style="vertical-align: -2px; margin-right: 3px;" />
                {{ isZh ? '5×6 网格' : '5×6 Grid' }}
              </button>
            </div>
            <div style="display: inline-flex; align-items: center; gap: 5px;">
              <ArrowUpDown :size="13" style="color: var(--wb-muted);" />
              <n-select
                v-model:value="palSortBy"
                size="small"
                style="width: 186px;"
                :options="palSortOptions"
              />
            </div>
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': showAdvancedFilters || advancedFilterCount > 0 }"
              style="padding: 4px 10px; font-size: 12px;"
              @click="showAdvancedFilters = !showAdvancedFilters"
            >
              <Filter :size="12" />
              <span>{{ isZh ? '更多筛选' : 'Filters' }}</span>
              <span v-if="advancedFilterCount > 0" class="tabular-nums" style="color: var(--wb-accent-soft); font-weight: 700;">({{ advancedFilterCount }})</span>
              <component :is="showAdvancedFilters ? ChevronUp : ChevronDown" :size="12" />
            </button>
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': showCondenseLedger }"
              style="padding: 4px 10px; font-size: 12px;"
              :title="isZh ? '查看每个物种 12 捕进度与 4 星浓缩（116 只）狗粮差额' : 'Check 12-capture & 4★ condensation (116 Pals) progress'"
              @click="showCondenseLedger = !showCondenseLedger"
            >
              <Layers :size="12" />
              <span>{{ isZh ? '4★ 浓缩账本' : '4★ Fodder' }}</span>
              <span v-if="ready4StarCount > 0" class="tabular-nums" style="color: var(--wb-emerald-soft); font-weight: 700;">
                {{ isZh ? `${ready4StarCount} 达标` : `${ready4StarCount} Ready` }}
              </span>
            </button>
            <n-button v-if="hasPalFilters" size="tiny" quaternary type="info" @click="resetPalFilters">
              <template #icon><RotateCcw :size="12" /></template>
              {{ isZh ? '重置' : 'Reset' }}
            </n-button>
          </div>
        </div>

        <!-- Row 2: 位置分段 + 高频 1-click 快捷芯片（默认只占 2 排，大幅释放首屏空间） -->
        <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 7px;">
          <div class="wb-seg-group" role="tablist" :aria-label="isZh ? '存储位置' : 'Storage location'">
            <button
              type="button"
              role="tab"
              class="wb-seg-btn tabular-nums"
              :class="{ 'is-active': locationFilter === 'local' }"
              :aria-selected="locationFilter === 'local'"
              @click="locationFilter = 'local'"
            >
              {{ isZh ? `本存档 (${palStats.total})` : `Local (${palStats.total})` }}
            </button>
            <button
              type="button"
              role="tab"
              class="wb-seg-btn tabular-nums"
              :class="{ 'is-active': locationFilter === 'palbox' }"
              :aria-selected="locationFilter === 'palbox'"
              @click="locationFilter = 'palbox'"
            >
              {{ isZh ? `帕鲁箱 (${palStats.palboxCount})` : `Palbox (${palStats.palboxCount})` }}
            </button>
            <button
              type="button"
              role="tab"
              class="wb-seg-btn tabular-nums"
              :class="{ 'is-active': locationFilter === 'base' }"
              :aria-selected="locationFilter === 'base'"
              @click="locationFilter = 'base'; if (palViewMode === 'grid') palViewMode = 'cards';"
            >
              {{ isZh ? `据点 (${palStats.baseCount})` : `Base (${palStats.baseCount})` }}
            </button>
            <button
              type="button"
              role="tab"
              class="wb-seg-btn tabular-nums"
              :class="{ 'is-active': locationFilter === 'party' }"
              :aria-selected="locationFilter === 'party'"
              @click="locationFilter = 'party'; if (palViewMode === 'grid') palViewMode = 'cards';"
            >
              {{ isZh ? `队伍 (${palStats.partyCount})` : `Party (${palStats.partyCount})` }}
            </button>
          </div>

          <button
            v-if="palStats.globalCount > 0"
            type="button"
            class="wb-layer-chip tabular-nums"
            :class="{ 'is-active': locationFilter === 'global_storage' }"
            style="padding: 3px 9px; font-size: 11.5px;"
            :title="isZh ? '仅查看跨世界全局箱中尚未取出的帕鲁' : 'Inspect un-withdrawn cross-world Global Palbox Pals'"
            @click="locationFilter = locationFilter === 'global_storage' ? 'local' : 'global_storage'"
          >
            {{ isZh ? `全局箱 (${palStats.globalCount})` : `Global (${palStats.globalCount})` }}
          </button>

          <span class="wb-sep" style="opacity: 0.45;">|</span>

          <button
            type="button"
            class="wb-layer-chip tabular-nums"
            :class="{ 'is-active': protectOnly }"
            style="padding: 3px 8px; font-size: 11.5px;"
            :title="isZh ? '智能识别值得锁收藏的帕鲁（①已升星/吃书/觉醒/突变 ②词条干净且契合物种能力的对口胚子 ③纯净T0火种或全档唯一孤本 ④在配半成品与无果实遗传技）；已排除不值钱的头目、纯IV与错配杂胚' : 'Smart protection filter: Built Pals, clean species-matched builds, clean T0 / sole-save seeds, and queue half-breds / breed-only skills (excludes Alpha, raw IV, and mismatched passives)'"
            @click="protectOnly = !protectOnly; if (!protectOnly) protectCategory = 'all';"
          >
            <ShieldCheck :size="12" style="color: var(--wb-gold-soft);" />
            <span>{{ isZh ? `值得保护 (${protectedPalCount})` : `Keep / Gems (${protectedPalCount})` }}</span>
          </button>
          <button
            type="button"
            class="wb-layer-chip tabular-nums"
            :class="{ 'is-active': lockFilter === 'unlocked' }"
            style="padding: 3px 8px; font-size: 11.5px;"
            :title="isZh ? '隐藏游戏内已收藏/上锁的帕鲁，配合「值得保护」和「5×6 网格」一眼揪出还没上锁的新胚子' : 'Hide Pals already favorited/locked in-game — pair with Keep / Gems & 5×6 Grid to spot new unlocked gems instantly'"
            @click="lockFilter = lockFilter === 'unlocked' ? 'all' : 'unlocked'"
          >
            <LockOpen :size="11" style="color: var(--wb-sky-soft);" />
            <span>
              {{
                isZh
                  ? `排除已上锁${lockedInScopeCount > 0 ? ` (已锁 ${lockedInScopeCount})` : ''}`
                  : `Hide Locked${lockedInScopeCount > 0 ? ` (${lockedInScopeCount})` : ''}`
              }}
            </span>
          </button>
          <button
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': passiveTierFilter === 'rainbow' }"
            style="padding: 3px 8px; font-size: 11.5px;"
            @click="passiveTierFilter = passiveTierFilter === 'rainbow' ? 'all' : 'rainbow'"
          >
            {{ isZh ? '含虹词条' : 'Rainbow' }}
          </button>
          <button
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': nocturnalOnly }"
            style="padding: 3px 8px; font-size: 11.5px;"
            @click="nocturnalOnly = !nocturnalOnly"
          >
            <Moon :size="11" /> {{ isZh ? '夜行' : 'Nocturnal' }}
          </button>
          <button
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': fourStarOnly }"
            style="padding: 3px 8px; font-size: 11.5px;"
            @click="fourStarOnly = !fourStarOnly"
          >
            {{ isZh ? '满 4★' : '4★ Max' }}
          </button>
          <button
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': highIvOnly }"
            style="padding: 3px 8px; font-size: 11.5px;"
            @click="highIvOnly = !highIvOnly"
          >
            {{ isZh ? '高 IV' : 'High IV' }}
          </button>
        </div>

        <!-- 仅在开启「值得保护」时展开的 4 类精准分层快切（方便老存档一键隐藏已 4★ 成品，专揪 0★ 隐藏胚子与火种） -->
        <div
          v-if="protectOnly"
          style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding-top: 8px; border-top: 1px solid var(--wb-border);"
        >
          <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
            <span class="wb-muted" style="font-size: 11.5px;">{{ isZh ? '保护分层：' : 'Keep Tier:' }}</span>
            <button
              type="button"
              class="wb-layer-chip tabular-nums"
              :class="{ 'is-active': protectCategory === 'all' }"
              style="padding: 2.5px 8px; font-size: 11.5px;"
              @click="protectCategory = 'all'"
            >
              {{ isZh ? `全部必保 (${protectedCategoryCounts.all})` : `All Kept (${protectedCategoryCounts.all})` }}
            </button>
            <button
              type="button"
              class="wb-layer-chip tabular-nums"
              :class="{ 'is-active': protectCategory === 'invested' }"
              style="padding: 2.5px 8px; font-size: 11.5px;"
              @click="protectCategory = 'invested'"
            >
              {{ isZh ? `已培养 (${protectedCategoryCounts.invested})` : `Built (${protectedCategoryCounts.invested})` }}
            </button>
            <button
              type="button"
              class="wb-layer-chip tabular-nums"
              :class="{ 'is-active': protectCategory === 'clean_build' }"
              style="padding: 2.5px 8px; font-size: 11.5px;"
              :title="isZh ? '仅看尚未升星培养、但词条 100% 干净且对口物种能力的 0★ 潜力胚子' : '0★ unbuilt Pals with 100% clean, species-matched passives'"
              @click="protectCategory = 'clean_build'"
            >
              {{ isZh ? `0★ 对口干净胚子 (${protectedCategoryCounts.cleanBuild})` : `0★ Clean Builds (${protectedCategoryCounts.cleanBuild})` }}
            </button>
            <button
              type="button"
              class="wb-layer-chip tabular-nums"
              :class="{ 'is-active': protectCategory === 'rare_seed' }"
              style="padding: 2.5px 8px; font-size: 11.5px;"
              :title="isZh ? '仅看 0★ 纯净 T0 稀缺种宠、全档唯一火种、在配半成品或跨代遗传限定技' : '0★ clean T0 seeds, sole-save sparks, queue half-breds, or breed-only skills'"
              @click="protectCategory = 'rare_seed'"
            >
              {{ isZh ? `纯净火种 / 遗传 (${protectedCategoryCounts.rareSeed})` : `Rare Seeds / Bred (${protectedCategoryCounts.rareSeed})` }}
            </button>
          </div>
          <span class="wb-muted" style="font-size: 11px;">
            {{ isZh ? '已自动排除白板头目、纯 IV、过时「稀有」与错配串味胚子' : 'Excludes Alpha, raw IV, outdated Lucky, and mismatched passives' }}
          </span>
        </div>

        <!-- 展开态「更多筛选」：多选被动精准组合 + 属性 + 工种 + 细项筛选 -->
        <div
          v-if="showAdvancedFilters"
          style="display: flex; flex-direction: column; gap: 9px; padding-top: 9px; border-top: 1px solid var(--wb-border);"
        >
          <!-- 多选被动词条精准组合 + 已装备主动技能筛选 -->
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span class="wb-muted" style="font-size: 11.5px; min-width: 30px; flex-shrink: 0;">{{ isZh ? '词条' : 'Pass.' }}</span>
            <n-select
              v-model:value="selectedPassiveIds"
              multiple
              filterable
              clearable
              size="small"
              max-tag-count="responsive"
              style="flex: 1; min-width: 220px; max-width: 400px;"
              :options="passiveSelectOptions"
              :placeholder="isZh ? '多选被动词条组合（如 鬼神 + 传说）' : 'Multi-select passives (ALL)…'"
            />
            <n-select
              v-model:value="selectedActiveSkillId"
              filterable
              clearable
              size="small"
              style="width: min(220px, 100%);"
              :options="activeSkillSelectOptions"
              :placeholder="isZh ? '按已装备主动技筛选（如 光击阵）' : 'Filter by equipped Active Skill…'"
            />
            <div style="display: inline-flex; align-items: center; gap: 5px; flex-wrap: wrap;">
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
              <button
                type="button"
                class="wb-layer-chip tabular-nums"
                :class="{ 'is-active': lockFilter === 'locked' }"
                style="padding: 3px 8px; font-size: 11.5px;"
                :title="isZh ? '仅查看游戏内已收藏/上锁的帕鲁' : 'Show only Pals favorited/locked in-game'"
                @click="lockFilter = lockFilter === 'locked' ? 'all' : 'locked'"
              >
                <Lock :size="11" style="color: var(--wb-sky-soft);" />
                <span>{{ isZh ? `仅看已上锁 (${lockedInScopeCount})` : `Locked Only (${lockedInScopeCount})` }}</span>
              </button>
              <button
                type="button"
                class="wb-layer-chip"
                :class="{ 'is-active': workSpeedOnly }"
                style="padding: 3px 8px; font-size: 11.5px;"
                @click="workSpeedOnly = !workSpeedOnly"
              >
                {{ isZh ? '工速词条' : 'Work Speed+' }}
              </button>
              <button
                type="button"
                class="wb-layer-chip"
                :class="{ 'is-active': noNegativeOnly }"
                style="padding: 3px 8px; font-size: 11.5px;"
                @click="noNegativeOnly = !noNegativeOnly"
              >
                {{ isZh ? '无负面' : 'No Neg' }}
              </button>
              <button
                type="button"
                class="wb-layer-chip"
                :class="{ 'is-active': passiveTierFilter === 'gold' }"
                style="padding: 3px 8px; font-size: 11.5px;"
                @click="passiveTierFilter = passiveTierFilter === 'gold' ? 'all' : 'gold'"
              >
                {{ isZh ? '含金词条' : 'Gold' }}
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
                {{ isZh ? '觉醒/突变' : 'Awaken/Mut' }}
              </button>
            </div>
          </div>

          <!-- 属性直点图标条（最多 2 项） -->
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
            </div>
          </div>

          <!-- 工种直点图标条（多选叠加，自动切工种排序） -->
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
            </div>
          </div>
        </div>
      </div>

      <!-- 4★ 浓缩（116 只）狗粮账本（已从设计图底部提至帕鲁箱主栏，支持一键筛出该种重复狗粮） -->
      <section v-if="showCondenseLedger" class="wb-card" style="display: flex; flex-direction: column; gap: 10px;">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
          <div>
            <strong style="font-size: 14px; color: var(--wb-text-strong);">
              {{ isZh ? '12 捕奖励与 4★ 浓缩（116 只）狗粮账本' : '12-Capture & 4★ Condensation (116 Pals) Ledger' }}
            </strong>
            <span class="wb-muted" style="font-size: 12px; margin-left: 8px;">
              {{ isZh ? '先用「锁必保」在 5×6 网格锁定该种少数潜力宠，其余整批放心浓缩' : 'Lock the few gems in 5×6 grid first, then safely mass-condense the rest' }}
            </span>
          </div>
          <n-button size="tiny" quaternary @click="showCondenseLedger = false">{{ isZh ? '收起' : 'Close' }}</n-button>
        </div>
        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(236px, 1fr)); gap: 8px; max-height: 360px; overflow-y: auto; padding-right: 4px;">
          <div
            v-for="row in [...condensationSummary].sort((a, b) => a.leftForNext4Star - b.leftForNext4Star || b.owned - a.owned)"
            :key="row.species.id"
            role="button"
            tabindex="0"
            class="wb-card-interactive"
            style="padding: 9px 10px; border-radius: 8px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); display: flex; align-items: center; gap: 9px;"
            @click="filterToSpeciesInspect(row.species.id, false, false)"
            @keydown.enter.prevent="filterToSpeciesInspect(row.species.id, false, false)"
          >
            <PalAvatar :species="row.species" :species-id="row.species.id" :size="32" :show-element="false" :lang="lang" />
            <div style="flex: 1; min-width: 0;">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                <span class="wb-pal-name-row" style="min-width: 0;">
                  <PalElementIcons :elements="row.species.elements" :size="12" :lang="lang" />
                  <strong style="font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                    {{ isZh ? row.species.nameZh : row.species.nameEn }}
                  </strong>
                </span>
                <span class="tabular-nums" :style="{ fontSize: '11px', color: row.captured >= 12 ? 'var(--wb-emerald)' : 'var(--wb-gold)', flexShrink: 0 }">
                  {{ Math.min(12, row.captured) }}/12
                </span>
              </div>
              <div class="wb-muted tabular-nums" style="font-size: 11px; margin-top: 2px; display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap;">
                <span>
                  <template v-if="row.fourStarCount > 0">
                    <span style="color: var(--wb-emerald); font-weight: 600;">{{ isZh ? `已满 4★ (×${row.fourStarCount})` : `4★ Max (×${row.fourStarCount})` }}</span>
                    <span> · {{ isZh ? `现存 ${row.owned} 只` : `${row.owned} owned` }}</span>
                  </template>
                  <template v-else-if="row.leftForNext4Star === 0">
                    <span style="color: var(--wb-emerald-soft); font-weight: 600;">{{ isZh ? `够升 4★！现存 ${row.owned} 只` : `Ready for 4★! (${row.owned})` }}</span>
                  </template>
                  <template v-else>
                    {{ isZh ? `现存 ${row.owned} 只 · 差 ${row.leftForNext4Star} 只满 4★` : `${row.owned} owned · ${row.leftForNext4Star} left` }}
                  </template>
                </span>
                <button
                  v-if="row.unlockedProtectedCount > 0"
                  type="button"
                  class="wb-link-subtle tabular-nums"
                  style="color: var(--wb-gold-soft); padding: 0 4px;"
                  :title="isZh ? '直达 5×6 网格定位该物种尚未上锁的必保宠' : 'Locate unlocked gems of this species in 5×6 Grid'"
                  @click.stop="filterToSpeciesInspect(row.species.id, true, true)"
                >
                  {{ isZh ? `待锁必保 ${row.unlockedProtectedCount}` : `Lock ${row.unlockedProtectedCount} Gems` }}
                </button>
                <button
                  v-else-if="row.protectedCount > 0"
                  type="button"
                  class="wb-link-subtle tabular-nums"
                  style="color: var(--wb-emerald-soft); padding: 0 4px;"
                  :title="isZh ? '该物种箱内必保宠均已在游戏内上锁' : 'All gems of this species in Palbox are already locked'"
                  @click.stop="filterToSpeciesInspect(row.species.id, true, false)"
                >
                  {{ isZh ? `必保已全锁 (${row.protectedCount})` : `All Locked (${row.protectedCount})` }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div
        v-if="locationFilter === 'global_storage'"
        style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding: 8px 12px; border-radius: var(--wb-r-md); background: var(--wb-sky-bg); border: 1px solid var(--wb-sky-border); font-size: 12px; color: var(--wb-sky-soft);"
      >
        <span>
          {{
            isZh
              ? `当前正在单独查看「跨世界全局箱」中尚未取出的帕鲁（共 ${palStats.globalCount} 只），已默认从本存档统计与查漏中排除。`
              : `Viewing un-withdrawn Pals in your cross-world Global Palbox (${palStats.globalCount}). They are excluded from current-save totals by default.`
          }}
        </span>
        <n-button size="tiny" secondary type="info" @click="locationFilter = 'local'">
          {{ isZh ? '切回本存档全部' : 'Back to Local Save' }}
        </n-button>
      </div>

      <!-- ==================== 视图 A：游戏内 5×6 帕鲁箱空间网格视图（P1-1 ~ P32-30） ==================== -->
      <template v-if="palViewMode === 'grid'">
        <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <strong style="font-size: 14px; color: var(--wb-text-strong);">
                {{
                  locationFilter === 'global_storage'
                    ? (isZh ? `跨世界全局箱 · 第 ${boxGridPage} 页 (5×6)` : `Global Box · Page ${boxGridPage} (5×6)`)
                    : (isZh ? `帕鲁箱 · 第 ${boxGridPage} 页 (5×6)` : `Palbox · Page ${boxGridPage} (5×6)`)
                }}
              </strong>
              <span class="wb-muted tabular-nums" style="font-size: 12px;">
                {{
                  isZh
                    ? `本页 ${currentGridPageStat.occupied}/30 格${hasGridHighlightFilter ? ` · 命中 ${currentGridPageStat.matched} 只` : ''}`
                    : `${currentGridPageStat.occupied}/30 slots${hasGridHighlightFilter ? ` · ${currentGridPageStat.matched} matched` : ''}`
                }}
              </span>
              <span
                v-if="selectedSpeciesExtraLocationSummary"
                class="wb-muted tabular-nums"
                style="font-size: 11.5px;"
              >
                ({{ selectedSpeciesExtraLocationSummary }} ·
                <button
                  type="button"
                  class="wb-link-subtle"
                  style="padding: 0 2px; font-size: 11.5px;"
                  @click="palViewMode = 'cards'; locationFilter = 'local';"
                >
                  {{ isZh ? '切列表看全部' : 'View all in List' }}
                </button>)
              </span>
            </div>
            <div class="wb-muted" style="display: inline-flex; align-items: center; gap: 10px; font-size: 11px;">
              <span style="display: inline-flex; align-items: center; gap: 4px;">
                <Lock :size="10" style="color: var(--wb-sky-soft);" /> {{ isZh ? '已上锁' : 'Locked' }}
              </span>
              <span style="display: inline-flex; align-items: center; gap: 4px;">
                <Compass :size="10" style="color: var(--wb-violet-soft);" /> {{ isZh ? '远征中' : 'Expedition' }}
              </span>
              <span style="display: inline-flex; align-items: center; gap: 4px;">
                <span class="wb-box-dot is-rainbow" /> {{ isZh ? '含虹词条' : 'Rainbow' }}
              </span>
              <span style="display: inline-flex; align-items: center; gap: 4px;">
                <span class="wb-box-dot is-gem" /> {{ isZh ? '值得保护 / 潜力宠' : 'Keep / Gem' }}
              </span>
            </div>
          </div>

          <!-- 「值得保护」清箱辅助结论：区分已上锁、待锁必保与真正可放心清理的未锁白板 -->
          <div
            v-if="protectOnly"
            class="tabular-nums"
            style="display: flex; align-items: center; gap: 8px; padding: 7px 10px; border-radius: var(--wb-r-md); font-size: 12px;"
            :style="
              currentGridPageStat.matched > 0
                ? 'background: var(--wb-gold-bg); border: 1px solid var(--wb-gold-border); color: var(--wb-gold-soft);'
                : 'background: var(--wb-emerald-bg); border: 1px solid var(--wb-emerald-border); color: var(--wb-emerald-soft);'
            "
          >
            <ShieldCheck :size="14" style="flex-shrink: 0;" />
            <span v-if="hasExtraGridNarrowing">
              {{
                isZh
                  ? `当前筛选在本页命中 ${currentGridPageStat.matched} 只必保宠${
                      lockFilter === 'unlocked' && currentGridPageStat.locked > 0 ? `（已隐藏本页 ${currentGridPageStat.locked} 只已上锁帕鲁）` : ''
                    }${
                      (currentGridPageStat.totalProtected - currentGridPageStat.matched) > 0
                        ? `；本页共有 ${currentGridPageStat.totalProtected} 只必保宠，整页清仓前请先核对全部必保`
                        : ''
                    }`
                  : `${currentGridPageStat.matched} matching gem(s) on this page${
                      lockFilter === 'unlocked' && currentGridPageStat.locked > 0 ? ` (${currentGridPageStat.locked} locked hidden)` : ''
                    }${
                      (currentGridPageStat.totalProtected - currentGridPageStat.matched) > 0
                        ? `; ${currentGridPageStat.totalProtected} total protected Pal(s) on this page — verify before mass-clearing`
                        : ''
                    }`
              }}
            </span>
            <span v-else-if="lockFilter === 'unlocked'">
              <template v-if="currentGridPageStat.matched > 0">
                {{
                  isZh
                    ? `本页有 ${currentGridPageStat.matched} 只尚未上锁的必保宠待收藏${currentGridPageStat.locked > 0 ? `（已隐藏 ${currentGridPageStat.locked} 只已上锁帕鲁）` : ''}；锁好这 ${currentGridPageStat.matched} 只后，本页其余 ${currentGridPageStat.safeClearable} 只未锁白板可放心浓缩/解体`
                    : `${currentGridPageStat.matched} unlocked gem(s) on this page waiting to be favorited${currentGridPageStat.locked > 0 ? ` (${currentGridPageStat.locked} already locked hidden)` : ''} — once locked, ${currentGridPageStat.safeClearable} remaining unlocked Pal(s) are safe to clear`
                }}
              </template>
              <template v-else-if="currentGridPageStat.locked > 0">
                {{
                  isZh
                    ? `本页必保宠已全部上锁（${currentGridPageStat.locked} 只游戏内已锁保护），其余 ${currentGridPageStat.safeClearable} 只未锁帕鲁可放心浓缩/解体`
                    : `All gems on this page are already locked (${currentGridPageStat.locked} locked in-game) — ${currentGridPageStat.safeClearable} remaining unlocked Pal(s) are safe to clear`
                }}
              </template>
              <template v-else>
                {{
                  isZh
                    ? `本页 ${currentGridPageStat.occupied} 只均未上锁且无养成投入、对口干净胚子或唯一火种，可整页放心浓缩或解体`
                    : `All ${currentGridPageStat.occupied} Pals on this page are unlocked with no investment, clean build, or rare seed — safe to mass-clear`
                }}
              </template>
            </span>
            <span v-else-if="currentGridPageStat.matched > 0">
              {{
                isZh
                  ? `本页高亮 ${currentGridPageStat.matched} 只值得保护的帕鲁${currentGridPageStat.locked > 0 ? `（其中 ${currentGridPageStat.locked} 只已在游戏内上锁）` : ''}，锁好收藏后其余 ${currentGridPageStat.safeClearable} 只可放心浓缩/解体`
                  : `${currentGridPageStat.matched} Pal(s) worth protecting on this page${currentGridPageStat.locked > 0 ? ` (${currentGridPageStat.locked} already locked in-game)` : ''} — ${currentGridPageStat.safeClearable} other unlocked Pal(s) are safe to clear`
              }}
            </span>
            <span v-else-if="currentGridPageStat.locked > 0">
              {{
                isZh
                  ? `本页无算法必保宠，但有 ${currentGridPageStat.locked} 只你手动上锁的帕鲁；其余 ${currentGridPageStat.safeClearable} 只未锁帕鲁可放心浓缩/解体`
                  : `No algorithmic gems on this page, with ${currentGridPageStat.locked} manually locked Pal(s) — ${currentGridPageStat.safeClearable} other unlocked Pal(s) are safe to clear`
              }}
            </span>
            <span v-else>
              {{
                isZh
                  ? `本页 ${currentGridPageStat.occupied} 只均无养成投入、对口干净胚子或唯一火种，可整页放心浓缩或解体`
                  : `All ${currentGridPageStat.occupied} Pals on this page have no investment, clean matched build, or rare seed — safe to mass-clear`
              }}
            </span>
          </div>

          <!-- 物种 / 未锁快速定位跳转条（未开「值得保护」但选了物种或筛选条件时，直接列出所有命中页码一键直达） -->
          <div
            v-else-if="selectedSpeciesId || lockFilter !== 'all'"
            class="tabular-nums"
            style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 6px 10px; border-radius: var(--wb-r-md); background: var(--wb-surface-2); border: 1px solid var(--wb-border); font-size: 12px;"
          >
            <span style="display: inline-flex; align-items: center; gap: 6px; color: var(--wb-text-soft);">
              <Crosshair :size="13" style="color: var(--wb-accent-soft); flex-shrink: 0;" />
              <template v-if="gridMatchedTotal > 0">
                {{
                  isZh
                    ? `箱内定位命中 ${gridMatchedTotal} 只${selectedSpeciesId ? `「${formatSpeciesDisplayName(selectedSpeciesId, speciesMap, lang)}」` : ''}${lockFilter === 'unlocked' ? '（已排除上锁）' : lockFilter === 'locked' ? '（仅已上锁）' : ''}，分布于 ${gridMatchedPages.length} 页：`
                    : `Located ${gridMatchedTotal} matching Pal(s)${selectedSpeciesId ? ` (${formatSpeciesDisplayName(selectedSpeciesId, speciesMap, lang)})` : ''}${lockFilter === 'unlocked' ? ' (unlocked only)' : lockFilter === 'locked' ? ' (locked only)' : ''} across ${gridMatchedPages.length} page(s):`
                }}
              </template>
              <template v-else-if="lockFilter === 'unlocked' && lockedInScopeCount > 0">
                {{
                  isZh
                    ? `${selectedSpeciesId ? `「${formatSpeciesDisplayName(selectedSpeciesId, speciesMap, lang)}」` : '当前范围内'}共 ${lockedInScopeCount} 只均已在游戏内上锁保护`
                    : `All ${lockedInScopeCount} ${selectedSpeciesId ? formatSpeciesDisplayName(selectedSpeciesId, speciesMap, lang) : 'matching'} Pal(s) in scope are already locked in-game`
                }}
                <button
                  type="button"
                  class="wb-link-subtle"
                  style="padding: 0 4px; font-size: 12px;"
                  @click="lockFilter = 'all'"
                >
                  {{ isZh ? '显示已上锁' : 'Show locked' }}
                </button>
              </template>
              <template v-else>
                {{
                  isZh
                    ? `当前箱内暂无符合条件的${selectedSpeciesId ? `「${formatSpeciesDisplayName(selectedSpeciesId, speciesMap, lang)}」` : '帕鲁'}`
                    : `No matching ${selectedSpeciesId ? formatSpeciesDisplayName(selectedSpeciesId, speciesMap, lang) : 'Pals'} in Palbox`
                }}
              </template>
            </span>
            <div v-if="gridMatchedPages.length > 0" style="display: flex; align-items: center; gap: 4px; flex-wrap: wrap;">
              <button
                v-for="mp in gridMatchedPages"
                :key="mp.page"
                type="button"
                class="wb-layer-chip tabular-nums"
                :class="{ 'is-active': boxGridPage === mp.page }"
                style="padding: 1.5px 7px; font-size: 11px;"
                @click="boxGridPage = mp.page"
              >
                P{{ mp.page }} ({{ mp.matched }})
              </button>
            </div>
          </div>

          <!-- 页码快速切换条（P1..P32，显示占用与筛选命中数） -->
          <div class="wb-box-page-strip">
            <button
              v-for="pg in gridPageStats"
              :key="pg.page"
              type="button"
              class="wb-box-page-btn tabular-nums"
              :class="{
                'is-active': boxGridPage === pg.page,
                'has-match': hasGridHighlightFilter && pg.matched > 0,
                'is-empty': pg.occupied === 0,
              }"
              @click="boxGridPage = pg.page"
            >
              <span>P{{ pg.page }}</span>
              <span v-if="hasGridHighlightFilter && pg.matched > 0" class="wb-box-page-badge">{{ pg.matched }}</span>
              <span v-else-if="!hasGridHighlightFilter && pg.occupied > 0" class="wb-box-page-occ">{{ pg.occupied }}</span>
            </button>
          </div>

          <!-- 精确 5 行 × 6 列空间网格 -->
          <div class="wb-palbox-grid-5x6">
            <button
              v-for="cell in currentGridSlots"
              :key="cell.coord"
              type="button"
              class="wb-palbox-slot"
              :class="{
                'is-empty': !cell.pal,
                'is-selected': cell.pal && selectedGridPal?.instanceId === cell.pal.instanceId,
                'is-dimmed': cell.pal && hasGridHighlightFilter && !cell.isMatched,
                'is-matched': cell.pal && hasGridHighlightFilter && cell.isMatched && !protectOnly,
                'is-gem': cell.pal && protectOnly && cell.isMatched,
              }"
              :disabled="!cell.pal"
              @click="cell.pal && (selectedGridPalId = cell.pal.instanceId)"
            >
              <div class="wb-palbox-slot-head tabular-nums">
                <span style="display: inline-flex; align-items: center; gap: 3px;">
                  <span>{{ cell.coord }}</span>
                  <Lock
                    v-if="cell.pal && cell.isLocked"
                    :size="10"
                    class="wb-box-lock-icon"
                    :title="formatLockTooltip(cell.pal)"
                  />
                  <Compass
                    v-if="cell.pal && cell.pal.isOnExpedition"
                    :size="10"
                    class="wb-box-expedition-icon"
                    :title="isZh ? '正在远征中（领奖或取消前无法取出配种）' : 'On Expedition (locked until claimed or cancelled)'"
                  />
                </span>
                <span v-if="cell.pal" style="display: inline-flex; align-items: center; gap: 3px;">
                  <span v-if="cell.hasRainbow" class="wb-box-dot is-rainbow" />
                  <span v-else-if="cell.protectReasons.length > 0" class="wb-box-dot is-gem" />
                  <span>{{ cell.pal.gender === 'Male' ? '♂' : cell.pal.gender === 'Female' ? '♀' : '' }}{{ cell.pal.level }}</span>
                </span>
              </div>
              <template v-if="cell.pal">
                <div class="wb-palbox-slot-body">
                  <PalAvatar
                    :species="speciesMap.get(cell.pal.speciesId)"
                    :species-id="cell.pal.speciesId"
                    :size="36"
                    :show-element="false"
                    :lang="lang"
                  />
                  <div class="wb-palbox-slot-name">
                    {{ formatSpeciesDisplayName(cell.pal.speciesId, speciesMap, lang) }}
                  </div>
                </div>
                <div class="wb-palbox-slot-foot tabular-nums">
                  <span
                    v-if="protectOnly && cell.isMatched && cell.protectReasons.length > 0"
                    style="color: var(--wb-gold-soft); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;"
                  >
                    {{
                      isZh
                        ? (protectCategory === 'clean_build'
                            ? (cell.protectReasons.find((r) => r.category === 'clean_build') ?? cell.protectReasons[0]).shortZh
                            : protectCategory === 'rare_seed'
                              ? (cell.protectReasons.find((r) => r.category === 'rare_seed' || r.category === 'special') ?? cell.protectReasons[0]).shortZh
                              : cell.protectReasons[0].shortZh)
                        : (protectCategory === 'clean_build'
                            ? (cell.protectReasons.find((r) => r.category === 'clean_build') ?? cell.protectReasons[0]).shortEn
                            : protectCategory === 'rare_seed'
                              ? (cell.protectReasons.find((r) => r.category === 'rare_seed' || r.category === 'special') ?? cell.protectReasons[0]).shortEn
                              : cell.protectReasons[0].shortEn)
                    }}
                  </span>
                  <span v-else-if="clampStar(cell.pal.condensationStar) > 0" style="color: var(--wb-gold);">
                    {{ '★'.repeat(clampStar(cell.pal.condensationStar)) }}
                  </span>
                  <span v-else class="wb-muted">IV {{ Math.round(palTotalIv(cell.pal) / 3) }}</span>
                  <span v-if="cell.pal.isBoss" style="color: var(--wb-danger);">α</span>
                  <span v-else-if="cell.pal.isLucky" style="color: var(--wb-gold);">✨</span>
                </div>
              </template>
              <div v-else class="wb-palbox-slot-empty-label">—</div>
            </button>
          </div>
        </section>

        <!-- 选中格位原地详情检查面板 -->
        <section v-if="selectedGridPal" class="wb-card" style="display: flex; flex-direction: column; gap: 10px;">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;">
            <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
              <PalAvatar
                :species="speciesMap.get(selectedGridPal.speciesId)"
                :species-id="selectedGridPal.speciesId"
                :size="44"
                :lang="lang"
              />
              <div style="min-width: 0;">
                <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                  <PalElementIcons :elements="speciesMap.get(selectedGridPal.speciesId)?.elements" :size="13" :lang="lang" />
                  <strong style="font-size: 14.5px; color: var(--wb-text-strong);">
                    {{ formatSpeciesDisplayName(selectedGridPal.speciesId, speciesMap, lang) }}
                  </strong>
                  <span class="wb-pal-loc-pill tabular-nums" :class="locBadgeClass(selectedGridPal.location.kind)">
                    {{ formatLoc(selectedGridPal) }}
                  </span>
                  <span
                    v-if="isPalLocked(selectedGridPal)"
                    class="wb-pal-lock-pill tabular-nums"
                    :title="formatLockTooltip(selectedGridPal)"
                  >
                    <Lock :size="10" />
                    <span>{{ isZh ? `已上锁 · 收藏 ${formatFavoriteTier(selectedGridPal)}` : `Locked · Fav ${formatFavoriteTier(selectedGridPal)}` }}</span>
                  </span>
                  <span
                    v-if="selectedGridPal.isOnExpedition"
                    class="wb-pal-expedition-pill"
                    :title="isZh ? '正在帕鲁远征站执行远征（结束或取消前无法取出配种）' : 'Assigned to Pal Expedition Station (unavailable for breeding until claimed/cancelled)'"
                  >
                    <Compass :size="10" />
                    <span>{{ isZh ? '远征中' : 'On Expedition' }}</span>
                  </span>
                  <span
                    v-if="getProtectionReasons(selectedGridPal).length > 0"
                    style="display: inline-flex; align-items: center; gap: 4px; font-size: 11px; color: var(--wb-gold-soft); font-weight: 600;"
                  >
                    <ShieldCheck :size="12" />
                    {{
                      isZh
                        ? `值得保护：${getProtectionReasons(selectedGridPal).map((r) => r.detailZh).join(' · ')}`
                        : `Keep: ${getProtectionReasons(selectedGridPal).map((r) => r.detailEn).join(' · ')}`
                    }}
                  </span>
                </div>
                <div class="wb-muted tabular-nums" style="font-size: 12px; margin-top: 2px;">
                  {{ selectedGridPal.gender === 'Male' ? '♂' : selectedGridPal.gender === 'Female' ? '♀' : '?' }} Lv.{{ selectedGridPal.level }}
                  · <span style="color: var(--wb-gold);">{{ '★'.repeat(clampStar(selectedGridPal.condensationStar)) }}{{ '☆'.repeat(4 - clampStar(selectedGridPal.condensationStar)) }}</span>
                  · HP {{ selectedGridPal.ivs.hp }} / ATK {{ Math.max(selectedGridPal.ivs.shot, selectedGridPal.ivs.melee) }} / DEF {{ selectedGridPal.ivs.defense }}
                </div>
              </div>
            </div>
            <div style="display: flex; gap: 5px; flex-wrap: wrap;">
              <n-button
                size="tiny"
                secondary
                :type="selectedSpeciesId === canonicalSpeciesId(selectedGridPal.speciesId) ? 'info' : 'default'"
                @click="selectedSpeciesId = selectedSpeciesId === canonicalSpeciesId(selectedGridPal.speciesId) ? null : canonicalSpeciesId(selectedGridPal.speciesId)"
              >
                <template #icon><Crosshair :size="11" /></template>
                {{
                  selectedSpeciesId === canonicalSpeciesId(selectedGridPal.speciesId)
                    ? (isZh ? '取消同类' : 'Clear Filter')
                    : (isZh ? '只看同类' : 'Same Species')
                }}
              </n-button>
              <n-button size="tiny" secondary @click="emit('export-pal-card', selectedGridPal)">
                <template #icon><ImageIcon :size="11" /></template>
                {{ isZh ? '晒卡' : 'Card' }}
              </n-button>
              <n-button size="tiny" secondary @click="emit('open-codex', speciesMap.get(selectedGridPal.speciesId)?.id ?? selectedGridPal.speciesId)">
                <template #icon><BookOpen :size="11" /></template>
                {{ isZh ? '图鉴' : 'Codex' }}
              </n-button>
              <n-button size="tiny" secondary @click="emit('breed-as-parent', speciesMap.get(selectedGridPal.speciesId)?.id ?? selectedGridPal.speciesId)">
                <template #icon><GitFork :size="11" /></template>
                {{ isZh ? '当亲代' : 'Parent' }}
              </n-button>
              <n-button size="tiny" secondary type="primary" @click="emit('breed-target', speciesMap.get(selectedGridPal.speciesId)?.id ?? selectedGridPal.speciesId)">
                {{ isZh ? '做目标' : 'Target' }}
              </n-button>
            </div>
          </div>

          <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 10px;">
            <n-space v-if="selectedGridPal.passiveIds.length > 0" size="small">
              <PassiveBadge v-for="pid in selectedGridPal.passiveIds" :key="pid" :skill-id="pid" :skill-map="passiveMap" :lang="lang" />
            </n-space>
            <div
              v-if="palEquippedSkillNames(selectedGridPal).length > 0"
              class="wb-muted"
              style="display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px;"
            >
              <Zap :size="11" style="color: var(--wb-gold-soft);" />
              <span>{{ palEquippedSkillNames(selectedGridPal).map((s) => s.label).join(' · ') }}</span>
            </div>
          </div>
        </section>
      </template>

      <!-- ==================== 视图 B：标准卡片列表视图 ==================== -->
      <template v-else>
      <div
        v-if="filteredPals.length > 0"
        style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;"
      >
        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
          <span class="wb-muted" style="font-size: 12px;">
            <template v-if="isZh">
              筛选 <b class="tabular-nums" style="color: var(--wb-text);">{{ filteredPals.length }}</b> 只
              <template v-if="filteredPals.length > palPageSize"> · 第 {{ (safePalPage - 1) * palPageSize + 1 }}–{{ Math.min(safePalPage * palPageSize, filteredPals.length) }} 只</template>
            </template>
            <template v-else>
              <template v-if="filteredPals.length > palPageSize">Showing {{ (safePalPage - 1) * palPageSize + 1 }}–{{ Math.min(safePalPage * palPageSize, filteredPals.length) }} of </template>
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
          :id="pal.location.kind === 'global_storage' ? `wb-pal-card-global-${pal.instanceId}` : `wb-pal-card-${pal.instanceId}`"
          :key="palCardKey(pal)"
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
                    {{ '★'.repeat(clampStar(pal.condensationStar)) }}{{ '☆'.repeat(4 - clampStar(pal.condensationStar)) }}
                  </span>
                </div>
              </div>
            </div>
            <div style="display: inline-flex; flex-direction: column; align-items: flex-end; gap: 3px; flex-shrink: 0;">
              <span class="wb-pal-loc-pill tabular-nums" :class="locBadgeClass(pal.location.kind)">
                {{ formatLoc(pal) }}
              </span>
              <span
                v-if="isPalLocked(pal)"
                class="wb-pal-lock-pill tabular-nums"
                :title="formatLockTooltip(pal)"
              >
                <Lock :size="10" />
                <span>{{ isZh ? `已锁 ${formatFavoriteTier(pal)}` : `Lock ${formatFavoriteTier(pal)}` }}</span>
              </span>
              <span
                v-if="pal.isOnExpedition"
                class="wb-pal-expedition-pill"
                :title="isZh ? '正在帕鲁远征站执行远征（结束或取消前无法取出配种）' : 'Assigned to Pal Expedition Station (unavailable for breeding until claimed/cancelled)'"
              >
                <Compass :size="10" />
                <span>{{ isZh ? '远征中' : 'Expedition' }}</span>
              </span>
            </div>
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

          <div
            v-if="protectOnly && getProtectionReasons(pal).length > 0"
            style="display: flex; align-items: center; gap: 5px; margin-bottom: 8px; padding: 4px 7px; border-radius: var(--wb-r-sm); background: var(--wb-gold-bg); border: 1px solid var(--wb-gold-border); font-size: 11px; color: var(--wb-gold-soft); font-weight: 600;"
          >
            <ShieldCheck :size="12" style="flex-shrink: 0;" />
            <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
              {{ getProtectionReasons(pal).map((r) => (isZh ? r.detailZh : r.detailEn)).join(' · ') }}
            </span>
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

          <!-- 已装备主动技能速览（方便找携带光击阵/冰极冻域/黑暗之拥等神技的帕鲁） -->
          <div
            v-if="palEquippedSkillNames(pal).length > 0"
            class="wb-muted"
            style="display: flex; align-items: center; gap: 4px; flex-wrap: wrap; margin-top: 7px; font-size: 11px; line-height: 1.35;"
          >
            <Zap :size="11" style="color: var(--wb-gold-soft); flex-shrink: 0;" />
            <span
              v-for="(sk, si) in palEquippedSkillNames(pal)"
              :key="sk.id"
              style="color: var(--wb-text-soft);"
            >{{ sk.label }}<template v-if="si < palEquippedSkillNames(pal).length - 1"> · </template></span>
          </div>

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
            <div style="display: flex; gap: 2px;">
              <n-button size="tiny" quaternary @click="emit('open-codex', speciesMap.get(pal.speciesId)?.id ?? pal.speciesId)">
                <template #icon><BookOpen :size="11" /></template>
                {{ isZh ? '图鉴' : 'Codex' }}
              </n-button>
              <n-button size="tiny" quaternary @click="emit('breed-as-parent', speciesMap.get(pal.speciesId)?.id ?? pal.speciesId)">
                <template #icon><GitFork :size="11" /></template>
                {{ isZh ? '当亲代' : 'Parent' }}
              </n-button>
              <n-button size="tiny" quaternary type="primary" @click="emit('breed-target', speciesMap.get(pal.speciesId)?.id ?? pal.speciesId)">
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
    </template>

    <template v-else>
      <div class="wb-toolbar" style="flex-direction: column; align-items: stretch; gap: 10px;">
        <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px;">
          <div class="wb-inline-metrics">
            <span>{{ isZh ? '已持有' : 'Owned' }} <b style="color: var(--wb-gold);">{{ ownedSchematicCount }}</b> / {{ gameData.schematics.length }}</span>
            <span class="wb-sep">·</span>
            <span>{{
              serverWide
                ? (isZh ? '合并「全服所有背包 + 公会与据点储物箱」' : 'All bags + guild & base chests (Server-wide)')
                : (isZh ? `合并「个人背包 + ${(!guild?.guildName || guild.guildName === '无名公会' || guild.guildName === 'Unnamed Guild') ? '个人默认公会' : guild.guildName}储物箱」` : `Bag + ${(!guild?.guildName || guild.guildName === '无名公会' || guild.guildName === 'Unnamed Guild') ? 'Solo Guild' : guild.guildName} chests`)
            }}</span>
            <span class="wb-sep">·</span>
            <span>{{ isZh ? '命中' : 'Matched' }} <b>{{ filteredSchematics.length }}</b>{{ isZh ? ' 张' : '' }}</span>
          </div>
          <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 10px;">
            <label
              style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer; user-select: none; white-space: nowrap;"
              @click="schematicUsableOnly = !schematicUsableOnly"
            >
              <n-switch :value="schematicUsableOnly" size="small" @update:value="(v) => (schematicUsableOnly = v)" @click.stop />
              <span class="wb-muted tabular-nums" style="font-size: 12px;" :style="schematicUsableOnly ? 'color: var(--wb-accent-soft);' : ''">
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
          <template v-if="isZh">第 {{ (safeSchematicPage - 1) * schematicPageSize + 1 }}–{{ Math.min(safeSchematicPage * schematicPageSize, filteredSchematics.length) }} 张 / 共 {{ filteredSchematics.length }} 张</template>
          <template v-else>{{ (safeSchematicPage - 1) * schematicPageSize + 1 }}–{{ Math.min(safeSchematicPage * schematicPageSize, filteredSchematics.length) }} of {{ filteredSchematics.length }}</template>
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
              style="position: absolute; right: -4px; bottom: -4px; width: 16px; height: 16px; border-radius: 4px; background: var(--wb-surface); border: 1px solid var(--wb-border-strong); padding: 1px;"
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
              <span :style="{ color: sc.rarity === 'legendary' ? 'var(--wb-gold)' : 'var(--wb-violet-soft)', fontWeight: 600 }">
                {{ sc.rarity === 'legendary' ? (isZh ? '传奇' : 'Legendary') : (isZh ? '史诗' : 'Epic') }}
              </span>
              <span>· {{ slotLabel(sc.slotType) }}</span>
              <span
                v-if="sc.unlockTechLevel"
                :style="{
                  color: evaluateUnlockStatus(sc.unlockTechLevel, player.level).unlocked ? 'var(--wb-emerald-soft)' : 'var(--wb-gold-soft)',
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
              <span v-if="sc.physicalAtk" style="color: var(--wb-danger);">· ATK {{ sc.physicalAtk }}</span>
              <span v-else-if="sc.physicalDef" style="color: var(--wb-sky-soft);">· DEF {{ sc.physicalDef }}</span>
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
                {{ isZh ? '在地图定位头目' : 'Locate Boss on Map' }}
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
          <template v-if="isZh">第 {{ (safeSchematicPage - 1) * schematicPageSize + 1 }}–{{ Math.min(safeSchematicPage * schematicPageSize, filteredSchematics.length) }} 张 / 共 {{ filteredSchematics.length }} 张</template>
          <template v-else>{{ (safeSchematicPage - 1) * schematicPageSize + 1 }}–{{ Math.min(safeSchematicPage * schematicPageSize, filteredSchematics.length) }} of {{ filteredSchematics.length }}</template>
        </span>
        <n-pagination
          v-model:page="schematicPage"
          :page-size="schematicPageSize"
          :item-count="filteredSchematics.length"
          size="small"
        />
      </div>
    </template>
  </div>
</template>

<style scoped>
.wb-pal-sort-hint {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: var(--wb-r-pill);
  font-size: 11px;
  font-weight: 500;
  color: var(--wb-accent-soft);
  background: var(--wb-accent-bg);
  border: 1px solid var(--wb-accent-border);
}

.wb-pal-loc-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: var(--wb-r-sm);
  font-size: 10.5px;
  font-weight: 600;
  flex-shrink: 0;
  line-height: 1.35;
}

.wb-pal-loc-pill.is-box {
  color: var(--wb-muted);
  background: transparent;
  border: 1px solid var(--wb-border-subtle);
}

.wb-pal-loc-pill.is-base {
  color: var(--wb-emerald-soft);
  background: var(--wb-emerald-bg);
  border: 1px solid var(--wb-emerald-border);
}

.wb-pal-loc-pill.is-party {
  color: var(--wb-gold-soft);
  background: var(--wb-gold-bg);
  border: 1px solid var(--wb-gold-border);
}

.wb-pal-loc-pill.is-global {
  color: var(--wb-sky-soft);
  background: var(--wb-sky-bg);
  border: 1px solid var(--wb-sky-border);
}

.wb-pal-work-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  margin-bottom: 9px;
  padding: 4px 0 7px;
  border-bottom: 1px solid var(--wb-border-subtle);
  background: transparent;
}

.wb-pal-work-strip.is-focused {
  padding: 5px 8px;
  border-bottom: none;
  border-left: 2px solid var(--wb-accent);
  border-radius: 0 var(--wb-r-sm) var(--wb-r-sm) 0;
  background: var(--wb-accent-bg);
}

.wb-pal-work-item {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 4px;
  border-radius: 4px;
  font-size: 11px;
  color: var(--wb-text-soft);
  background: transparent;
  border: 1px solid transparent;
}

.wb-pal-work-item.is-matched {
  color: var(--wb-accent-soft);
  font-weight: 700;
  background: var(--wb-accent-bg);
  border-color: var(--wb-accent-border);
}

.wb-pal-work-item.is-boosted:not(.is-matched) {
  color: var(--wb-gold-soft);
  font-weight: 600;
  border-color: var(--wb-gold-border);
}

.wb-pal-work-plus {
  font-size: 9.5px;
  color: var(--wb-gold-soft);
  font-weight: 700;
  margin-left: -1px;
}

.wb-pal-work-sig {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 6px;
  border-radius: var(--wb-r-pill);
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.35;
}

.wb-pal-work-sig.is-nocturnal {
  color: var(--wb-violet-soft);
  background: var(--wb-violet-bg);
  border: 1px solid var(--wb-violet-border);
}

.wb-pal-work-sig.is-speed-up {
  color: var(--wb-emerald-soft);
  background: var(--wb-emerald-bg);
  border: 1px solid var(--wb-emerald-border);
}

.wb-pal-work-sig.is-speed-down {
  color: var(--wb-danger);
  background: var(--wb-danger-bg);
  border: 1px solid var(--wb-danger-border);
}
</style>
