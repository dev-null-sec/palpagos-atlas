<script setup lang="ts">
import { computed, h, ref, watch } from 'vue';
import { NButton, NCollapse, NCollapseItem, NInput, NPagination, NRadioButton, NRadioGroup, NSelect, NTag, NSpace } from 'naive-ui';
import { ArrowUpDown, BookOpen, GitFork, RotateCcw, Search, Sparkles } from 'lucide-vue-next';
import type { GameDataBundle, PalElementType, SchematicDef, WorkSuitabilityType } from '@/contracts/game-data';
import type { GuildSummary, ParsedPalInstance, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import { buildSpeciesLookup } from '@/workers/base-audit.core';
import { parseZukanSortKey } from '@/utils/breeding-lookup';
import { formatSpeciesDisplayName } from '@/utils/display-names';
import { ELEMENT_META, WORK_META } from '@/utils/work-icons';
import PassiveBadge from '@/components/PassiveBadge.vue';
import PalAvatar from '@/components/PalAvatar.vue';

const props = defineProps<{
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  guild?: GuildSummary;
  gameData: GameDataBundle;
  highlightedPalId?: string;
  techFilterEnabled?: boolean;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'open-codex', speciesId: string): void;
  (e: 'breed-target', speciesId: string): void;
  (e: 'breed-as-parent', speciesId: string): void;
}>();

const isZh = computed(() => props.lang === 'zh');
const activeSubTab = ref<'palbox' | 'schematics'>('palbox');

const keyword = ref('');
const locationFilter = ref<'all' | 'palbox' | 'global_storage' | 'base' | 'party'>('all');
const genderFilter = ref<'all' | 'Male' | 'Female'>('all');
const elementFilters = ref<PalElementType[]>([]);
const elementMatchMode = ref<'and' | 'or'>('and');
const workFilters = ref<WorkSuitabilityType[]>([]);
const workMatchMode = ref<'and' | 'or'>('and');
const endgameOnly = ref(false);
const luckyOnly = ref(false);
const fourStarOnly = ref(false);
const highIvOnly = ref(false);
const palSortBy = ref<'iv' | 'slot' | 'level' | 'awakening' | 'star' | 'dex'>('iv');

const schematicKeyword = ref('');
const schematicFilter = ref<'all' | 'missing' | 'owned'>('all');
const schematicRarity = ref<'all' | 'legendary' | 'epic'>('all');
const schematicSlot = ref<'all' | 'weapon' | 'armor' | 'helm' | 'accessory'>('all');
const schematicSourceGroup = ref<'all' | 'oilrig' | 'worldtree' | 'boss' | 'chest'>('all');
const schematicSortBy = ref<'missing_first' | 'rarity_desc' | 'stat_desc' | 'tech_desc' | 'name_asc'>('missing_first');

const elementOptions = (
  Object.entries(ELEMENT_META) as Array<[PalElementType, (typeof ELEMENT_META)[PalElementType]]>
).map(([k, m]) => ({
  label: m.labelZh,
  value: k,
  icon: m.icon,
}));

const workOptions = (
  Object.entries(WORK_META) as Array<[WorkSuitabilityType, (typeof WORK_META)[WorkSuitabilityType]]>
)
  .filter(([k]) => k !== 'OilExtraction')
  .map(([k, m]) => ({
    label: m.labelZh,
    value: k,
    icon: m.icon,
  }));

function renderIconOptionLabel(option: { label?: string; icon?: string }) {
  return h(
    'span',
    { style: 'display: inline-flex; align-items: center; gap: 6px;' },
    [
      option.icon
        ? h('img', {
            src: option.icon,
            alt: '',
            style: 'width: 14px; height: 14px; object-fit: contain; flex-shrink: 0;',
          })
        : null,
      h('span', null, option.label ?? ''),
    ]
  );
}

watch(
  () => elementFilters.value.length,
  (len) => {
    if (len >= 3 && elementMatchMode.value === 'and') {
      elementMatchMode.value = 'or';
    }
  }
);

const hasPalFilters = computed(
  () =>
    keyword.value.trim().length > 0 ||
    locationFilter.value !== 'all' ||
    genderFilter.value !== 'all' ||
    elementFilters.value.length > 0 ||
    workFilters.value.length > 0 ||
    endgameOnly.value ||
    luckyOnly.value ||
    fourStarOnly.value ||
    highIvOnly.value ||
    palSortBy.value !== 'iv'
);

function resetPalFilters() {
  keyword.value = '';
  locationFilter.value = 'all';
  genderFilter.value = 'all';
  elementFilters.value = [];
  elementMatchMode.value = 'and';
  workFilters.value = [];
  workMatchMode.value = 'and';
  endgameOnly.value = false;
  luckyOnly.value = false;
  fourStarOnly.value = false;
  highIvOnly.value = false;
  palSortBy.value = 'iv';
}

const speciesMap = computed(() => buildSpeciesLookup(props.gameData.species));
const passiveMap = computed(() => new Map(props.gameData.passives.map((p) => [p.id, p])));

const palPage = ref(1);
const palPageSize = 36;
const schematicPage = ref(1);
const schematicPageSize = 48;

const palStats = computed(() => {
  const total = props.save.pals.length;
  const globalCount = props.save.pals.filter((p) => p.location.kind === 'global_storage').length;
  const fourStar = props.save.pals.filter((p) => p.condensationStar >= 4).length;
  const awakened = props.save.pals.filter((p) => p.awakeningTier > 0 || p.isMutated).length;
  return { total, globalCount, fourStar, awakened };
});

function slotSortRank(p: ParsedPalInstance): number {
  const kindOrder: Record<string, number> = { party: 0, base: 1, palbox: 2, global_storage: 3 };
  const ko = kindOrder[p.location.kind] ?? 9;
  const pg = p.location.boxPage ?? 999;
  const sl = p.location.boxSlot ?? 999;
  return ko * 100000 + pg * 100 + sl;
}

const filteredPals = computed(() => {
  const tokens = keyword.value
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const rows = props.save.pals.filter((p) => {
    if (locationFilter.value !== 'all' && p.location.kind !== locationFilter.value) return false;
    if (genderFilter.value !== 'all' && p.gender !== genderFilter.value) return false;
    if (endgameOnly.value && p.awakeningTier === 0 && !p.isMutated) return false;
    if (luckyOnly.value && !p.isLucky) return false;
    if (fourStarOnly.value && p.condensationStar < 4) return false;
    if (highIvOnly.value) {
      const avgIv = (p.ivs.hp + Math.max(p.ivs.shot, p.ivs.melee) + p.ivs.defense) / 3;
      if (avgIv < 90 && p.ivs.hp < 95 && Math.max(p.ivs.shot, p.ivs.melee) < 95 && p.ivs.defense < 95) return false;
    }
    const sp = speciesMap.value.get(p.speciesId);
    if (elementFilters.value.length > 0) {
      if (!sp) return false;
      const ok =
        elementMatchMode.value === 'and'
          ? elementFilters.value.every((el) => sp.elements.includes(el))
          : elementFilters.value.some((el) => sp.elements.includes(el));
      if (!ok) return false;
    }
    if (workFilters.value.length > 0) {
      if (!sp) return false;
      const ok =
        workMatchMode.value === 'and'
          ? workFilters.value.every((wk) => (sp.workSuitability[wk] ?? 0) > 0)
          : workFilters.value.some((wk) => (sp.workSuitability[wk] ?? 0) > 0);
      if (!ok) return false;
    }
    if (tokens.length === 0) return true;
    const displayName = formatSpeciesDisplayName(p.speciesId, speciesMap.value, props.lang);
    const passiveNames = p.passiveIds.map((pid) => passiveMap.value.get(pid)?.nameZh ?? pid).join(' ');
    const hay = `${displayName} ${sp?.nameEn ?? ''} #${sp?.zukanIndex ?? ''} ${p.speciesId} ${p.nickname ?? ''} ${p.mutationTag ?? ''} ${passiveNames} ${formatLoc(p)}`.toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
  return [...rows].sort((a, b) => {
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
    return (
      (b.ivs.hp + Math.max(b.ivs.shot, b.ivs.melee) + b.ivs.defense) -
      (a.ivs.hp + Math.max(a.ivs.shot, a.ivs.melee) + a.ivs.defense)
    );
  });
});

const displayedPals = computed(() => {
  const start = (palPage.value - 1) * palPageSize;
  return filteredPals.value.slice(start, start + palPageSize);
});

watch(
  [keyword, locationFilter, genderFilter, elementFilters, elementMatchMode, workFilters, workMatchMode, endgameOnly, luckyOnly, fourStarOnly, highIvOnly, palSortBy, () => props.save.pals],
  () => {
    palPage.value = 1;
  }
);

watch(
  () => props.highlightedPalId,
  (hid) => {
    if (!hid) return;
    activeSubTab.value = 'palbox';
    const idx = filteredPals.value.findIndex((p) => p.instanceId === hid);
    if (idx >= 0) {
      palPage.value = Math.floor(idx / palPageSize) + 1;
    }
  },
  { immediate: true }
);

const ownedSchematicSet = computed(() => {
  const set = new Set<string>(props.player.ownedSchematicItemIds);
  const camps = props.guild
    ? props.save.baseCamps.filter((b) => b.guildId === props.guild?.guildId)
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
  if (grp === 'worldtree') return /世界树|天坠|樱岛/.test(s);
  if (grp === 'boss') return /头目|首领|高塔|alpha|boss/.test(s);
  if (grp === 'chest') return /宝箱|地下城|禁猎/.test(s);
  return true;
}

const filteredSchematics = computed(() => {
  const tokens = schematicKeyword.value
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const rows = props.gameData.schematics.filter((sc) => {
    if (props.techFilterEnabled && sc.unlockTechLevel && sc.unlockTechLevel > props.player.level + 5) return false;
    const owned = ownedSchematicSet.value.has(sc.itemId);
    if (schematicFilter.value === 'missing' && owned) return false;
    if (schematicFilter.value === 'owned' && !owned) return false;
    if (schematicRarity.value !== 'all' && sc.rarity !== schematicRarity.value) return false;
    if (schematicSlot.value !== 'all' && sc.slotType !== schematicSlot.value) return false;
    if (!matchesSchematicSourceGroup(sc, schematicSourceGroup.value)) return false;
    if (tokens.length === 0) return true;
    const hay = `${sc.nameZh} ${sc.nameEn} ${sc.itemId} ${sc.dropSourceZh}`.toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });

  return [...rows].sort((a, b) => {
    const ownedA = ownedSchematicSet.value.has(a.itemId) ? 1 : 0;
    const ownedB = ownedSchematicSet.value.has(b.itemId) ? 1 : 0;
    const rarityScore = (r: string) => (r === 'legendary' ? 2 : r === 'epic' ? 1 : 0);
    const statScore = (sc: SchematicDef) => Math.max(sc.physicalAtk ?? 0, sc.physicalDef ?? 0);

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
      return a.nameZh.localeCompare(b.nameZh, 'zh-Hans-CN');
    }
    return ownedA - ownedB || rarityScore(b.rarity) - rarityScore(a.rarity) || (b.unlockTechLevel ?? 0) - (a.unlockTechLevel ?? 0);
  });
});

const displayedSchematics = computed(() => {
  const start = (schematicPage.value - 1) * schematicPageSize;
  return filteredSchematics.value.slice(start, start + schematicPageSize);
});

watch([schematicKeyword, schematicFilter, schematicRarity, schematicSlot, schematicSourceGroup, schematicSortBy], () => {
  schematicPage.value = 1;
});

function slotLabel(slot: SchematicDef['slotType']): string {
  switch (slot) {
    case 'weapon':
      return '武器';
    case 'armor':
      return '防具';
    case 'helm':
      return '头盔';
    case 'shield':
      return '护盾';
    case 'accessory':
      return '饰品';
    default:
      return '装备';
  }
}

function formatLoc(p: ParsedPalInstance): string {
  if (p.location.kind === 'palbox') return `帕鲁箱 P${p.location.boxPage ?? '?'}-${p.location.boxSlot ?? '?'}`;
  if (p.location.kind === 'global_storage') return `全局箱 P${p.location.boxPage ?? '?'}-${p.location.boxSlot ?? '?'}`;
  if (p.location.kind === 'base') return '据点在岗';
  if (p.location.kind === 'party') return '随身队伍';
  return '其他';
}

function ivColor(v: number): string {
  if (v >= 95) return '#f5b942';
  if (v >= 80) return '#34d399';
  return '#2dd4bf';
}

const condensationSummary = computed(() => {
  const counts = new Map<string, number>();
  for (const p of props.save.pals) {
    const key = speciesMap.value.get(p.speciesId)?.id ?? p.speciesId;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return props.gameData.species
    .map((s) => ({
      species: s,
      owned: counts.get(s.id) ?? 0,
      captured: props.player.palCaptureCounts[s.id] ?? 0,
    }))
    .filter((x) => x.owned > 0 || x.captured > 0);
});
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <h1 class="wb-page-title">{{ isZh ? '帕鲁箱与设计图查漏' : 'Palbox & Schematics' }}</h1>
      <div class="wb-inline-metrics">
        <span>共 <b>{{ palStats.total }}</b> 只</span>
        <span class="wb-sep">·</span>
        <span>全局箱 <b style="color: var(--wb-accent);">{{ palStats.globalCount }}</b></span>
        <span class="wb-sep">·</span>
        <span>满 4 星 <b style="color: var(--wb-gold);">{{ palStats.fourStar }}</b></span>
        <span class="wb-sep">·</span>
        <span>觉醒/突变 <b style="color: var(--wb-emerald);">{{ palStats.awakened }}</b></span>
      </div>
    </div>

    <div class="wb-subtabs" role="tablist">
      <button
        type="button"
        role="tab"
        class="wb-subtab"
        :class="{ 'is-active': activeSubTab === 'palbox' }"
        @click="activeSubTab = 'palbox'"
      >
        <span>{{ isZh ? '帕鲁箱与全局箱' : 'Palbox & Global' }}</span>
        <span class="wb-subtab-count tabular-nums">{{ filteredPals.length }}</span>
      </button>
      <button
        type="button"
        role="tab"
        class="wb-subtab"
        :class="{ 'is-active': activeSubTab === 'schematics' }"
        @click="activeSubTab = 'schematics'"
      >
        <span>{{ isZh ? '传奇与史诗设计图' : 'Schematics' }}</span>
        <span class="wb-subtab-count tabular-nums">{{ ownedSchematicCount }}/{{ gameData.schematics.length }}</span>
      </button>
    </div>

    <template v-if="activeSubTab === 'palbox'">
      <div class="wb-toolbar" style="flex-direction: column; align-items: stretch; gap: 10px;">
        <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;">
          <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center;">
            <n-input
              v-model:value="keyword"
              size="small"
              placeholder="多词空格搜（如 阿努比斯 工匠 认真）"
              clearable
              style="width: 245px;"
            >
              <template #prefix><Search :size="13" /></template>
            </n-input>
            <n-radio-group v-model:value="locationFilter" size="small">
              <n-radio-button value="all">全部</n-radio-button>
              <n-radio-button value="palbox">帕鲁箱</n-radio-button>
              <n-radio-button value="global_storage">全局箱</n-radio-button>
              <n-radio-button value="base">据点</n-radio-button>
              <n-radio-button value="party">队伍</n-radio-button>
            </n-radio-group>
          </div>

          <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center;">
            <div style="display: inline-flex; align-items: center; gap: 5px;">
              <ArrowUpDown :size="13" style="color: var(--wb-muted);" />
              <n-select
                v-model:value="palSortBy"
                size="small"
                style="width: 152px;"
                :options="[
                  { label: '按总 IV 降序', value: 'iv' },
                  { label: '按箱子页格顺序', value: 'slot' },
                  { label: '按等级降序', value: 'level' },
                  { label: '按浓缩星级降序', value: 'star' },
                  { label: '按觉醒阶数降序', value: 'awakening' },
                  { label: '按图鉴编号升序', value: 'dex' },
                ]"
              />
            </div>
            <n-button v-if="hasPalFilters" size="tiny" quaternary type="info" @click="resetPalFilters">
              <template #icon><RotateCcw :size="12" /></template>
              重置
            </n-button>
          </div>
        </div>

        <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center;">
          <n-select
            v-model:value="genderFilter"
            size="small"
            style="width: 96px;"
            :options="[
              { label: '全部性别', value: 'all' },
              { label: '雄性 ♂', value: 'Male' },
              { label: '雌性 ♀', value: 'Female' },
            ]"
          />
          <n-select
            v-model:value="elementFilters"
            size="small"
            multiple
            clearable
            max-tag-count="responsive"
            placeholder="属性（可多选）"
            style="min-width: 148px; max-width: 220px;"
            :options="elementOptions"
            :render-label="renderIconOptionLabel"
          />
          <div v-if="elementFilters.length >= 2" class="wb-match-mode-mini" title="多选属性匹配方式">
            <button type="button" :class="{ 'is-active': elementMatchMode === 'and' }" @click="elementMatchMode = 'and'">
              同时
            </button>
            <button type="button" :class="{ 'is-active': elementMatchMode === 'or' }" @click="elementMatchMode = 'or'">
              任一
            </button>
          </div>
          <n-select
            v-model:value="workFilters"
            size="small"
            multiple
            clearable
            max-tag-count="responsive"
            placeholder="工种（可多选）"
            style="min-width: 148px; max-width: 220px;"
            :options="workOptions"
            :render-label="renderIconOptionLabel"
          />
          <div v-if="workFilters.length >= 2" class="wb-match-mode-mini" title="多选工种匹配方式">
            <button type="button" :class="{ 'is-active': workMatchMode === 'and' }" @click="workMatchMode = 'and'">
              同时
            </button>
            <button type="button" :class="{ 'is-active': workMatchMode === 'or' }" @click="workMatchMode = 'or'">
              任一
            </button>
          </div>
          <button type="button" class="wb-layer-chip" :class="{ 'is-active': luckyOnly }" style="padding: 3px 9px; font-size: 11.5px;" @click="luckyOnly = !luckyOnly">
            <Sparkles :size="12" /> 仅闪光
          </button>
          <button type="button" class="wb-layer-chip" :class="{ 'is-active': fourStarOnly }" style="padding: 3px 9px; font-size: 11.5px;" @click="fourStarOnly = !fourStarOnly">
            仅满 4 星
          </button>
          <button type="button" class="wb-layer-chip" :class="{ 'is-active': highIvOnly }" style="padding: 3px 9px; font-size: 11.5px;" @click="highIvOnly = !highIvOnly">
            高 IV (≥90)
          </button>
          <button type="button" class="wb-layer-chip" :class="{ 'is-active': endgameOnly }" style="padding: 3px 9px; font-size: 11.5px;" @click="endgameOnly = !endgameOnly">
            仅觉醒/突变
          </button>
        </div>
      </div>

      <div
        v-if="filteredPals.length > palPageSize"
        style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;"
      >
        <span class="wb-muted" style="font-size: 12px;">
          筛选 <b class="tabular-nums" style="color: var(--wb-text);">{{ filteredPals.length }}</b> 只 · 第 {{ (palPage - 1) * palPageSize + 1 }}–{{ Math.min(palPage * palPageSize, filteredPals.length) }} 只
        </span>
        <n-pagination
          v-model:page="palPage"
          :page-size="palPageSize"
          :item-count="filteredPals.length"
          size="small"
        />
      </div>

      <div class="wb-card-grid-4">
        <div
          v-for="pal in displayedPals"
          :key="pal.instanceId"
          class="wb-card wb-card-interactive"
          :class="{ 'is-highlighted': highlightedPalId === pal.instanceId }"
          style="padding: 13px 14px;"
        >
          <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px; gap: 8px;">
            <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1;">
              <PalAvatar
                :species="speciesMap.get(pal.speciesId)"
                :species-id="pal.speciesId"
                :size="42"
              />
              <div style="min-width: 0; flex: 1;">
                <strong
                  style="display: block; font-size: 13.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;"
                  :title="formatSpeciesDisplayName(pal.speciesId, speciesMap, lang)"
                >
                  {{ formatSpeciesDisplayName(pal.speciesId, speciesMap, lang) }}
                </strong>
                <div class="wb-muted" style="display: flex; align-items: center; gap: 5px; flex-wrap: nowrap; white-space: nowrap; margin-top: 2px; font-size: 11.5px;">
                  <span class="tabular-nums">{{ pal.gender === 'Male' ? '♂' : pal.gender === 'Female' ? '♀' : '?' }} Lv.{{ pal.level }}</span>
                  <span style="font-size: 10.5px; color: var(--wb-gold); letter-spacing: 0.5px;">
                    {{ '★'.repeat(pal.condensationStar) }}{{ '☆'.repeat(4 - pal.condensationStar) }}
                  </span>
                </div>
              </div>
            </div>
            <span class="wb-muted tabular-nums" style="font-size: 11px; flex-shrink: 0;">{{ formatLoc(pal) }}</span>
          </div>

          <div v-if="pal.awakeningTier > 0 || pal.isMutated || pal.isLucky" style="display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px;">
            <n-tag v-if="pal.awakeningTier > 0" size="tiny" type="warning" :bordered="false">觉醒 +{{ pal.awakeningTier }}</n-tag>
            <n-tag v-if="pal.isMutated" size="tiny" type="success" :bordered="false">突变{{ pal.mutationTag ? `·${pal.mutationTag}` : '' }}</n-tag>
            <n-tag v-if="pal.isLucky" size="tiny" type="warning" :bordered="false">✨闪光</n-tag>
          </div>

          <!-- 迷你三项 IV 进度条 -->
          <div class="wb-iv-bar" style="margin-bottom: 10px;">
            <div class="wb-iv-cell">
              <div style="display: flex; justify-content: space-between; font-size: 11px;">
                <span class="wb-muted">血量</span>
                <b class="tabular-nums">{{ pal.ivs.hp }}</b>
              </div>
              <div class="wb-iv-track"><div class="wb-iv-fill" :style="{ width: `${pal.ivs.hp}%`, background: ivColor(pal.ivs.hp) }" /></div>
            </div>
            <div class="wb-iv-cell">
              <div style="display: flex; justify-content: space-between; font-size: 11px;">
                <span class="wb-muted">攻击</span>
                <b class="tabular-nums">{{ pal.ivs.shot }}</b>
              </div>
              <div class="wb-iv-track"><div class="wb-iv-fill" :style="{ width: `${pal.ivs.shot}%`, background: ivColor(pal.ivs.shot) }" /></div>
            </div>
            <div class="wb-iv-cell">
              <div style="display: flex; justify-content: space-between; font-size: 11px;">
                <span class="wb-muted">防御</span>
                <b class="tabular-nums">{{ pal.ivs.defense }}</b>
              </div>
              <div class="wb-iv-track"><div class="wb-iv-fill" :style="{ width: `${pal.ivs.defense}%`, background: ivColor(pal.ivs.defense) }" /></div>
            </div>
          </div>

          <n-space size="small">
            <PassiveBadge v-for="pid in pal.passiveIds" :key="pid" :skill-id="pid" :skill-map="passiveMap" :lang="lang" />
          </n-space>

          <div
            style="display: flex; justify-content: flex-end; gap: 4px; margin-top: 10px; padding-top: 8px; border-top: 1px solid var(--wb-border);"
          >
            <n-button size="tiny" quaternary @click="emit('open-codex', speciesMap.get(pal.speciesId)?.id ?? pal.speciesId)">
              <template #icon><BookOpen :size="11" /></template>
              图鉴
            </n-button>
            <n-button size="tiny" quaternary type="info" @click="emit('breed-as-parent', speciesMap.get(pal.speciesId)?.id ?? pal.speciesId)">
              <template #icon><GitFork :size="11" /></template>
              当亲代
            </n-button>
            <n-button size="tiny" secondary type="primary" @click="emit('breed-target', speciesMap.get(pal.speciesId)?.id ?? pal.speciesId)">
              做目标
            </n-button>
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
            <span>已持有 <b style="color: var(--wb-gold);">{{ ownedSchematicCount }}</b> / {{ gameData.schematics.length }}</span>
            <span class="wb-sep">·</span>
            <span>合并「个人背包 + {{ (!guild?.guildName || guild.guildName === '无名公会' || guild.guildName === 'Unnamed Guild') ? '个人默认公会' : guild.guildName }}储物箱」</span>
            <span class="wb-sep">·</span>
            <span>命中 <b>{{ filteredSchematics.length }}</b> 张</span>
          </div>
          <div style="display: inline-flex; align-items: center; gap: 6px;">
            <ArrowUpDown :size="13" style="color: var(--wb-muted);" />
            <n-select
              v-model:value="schematicSortBy"
              size="small"
              style="width: 158px;"
              :options="[
                { label: '未获得优先', value: 'missing_first' },
                { label: '传奇品质优先', value: 'rarity_desc' },
                { label: '攻防数值从高到低', value: 'stat_desc' },
                { label: '科技等级从高到低', value: 'tech_desc' },
                { label: '按图纸名称排序', value: 'name_asc' },
              ]"
            />
          </div>
        </div>

        <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
          <n-input v-model:value="schematicKeyword" size="small" placeholder="搜图纸名 / 掉落来源" clearable style="width: 190px;">
            <template #prefix><Search :size="13" /></template>
          </n-input>
          <n-radio-group v-model:value="schematicFilter" size="small">
            <n-radio-button value="all">全部</n-radio-button>
            <n-radio-button value="missing">未获得</n-radio-button>
            <n-radio-button value="owned">已持有</n-radio-button>
          </n-radio-group>
          <n-radio-group v-model:value="schematicRarity" size="small">
            <n-radio-button value="all">全品质</n-radio-button>
            <n-radio-button value="legendary">传奇</n-radio-button>
            <n-radio-button value="epic">史诗</n-radio-button>
          </n-radio-group>
          <n-select
            v-model:value="schematicSlot"
            size="small"
            style="width: 102px;"
            :options="[
              { label: '全部部位', value: 'all' },
              { label: '武器', value: 'weapon' },
              { label: '防具', value: 'armor' },
              { label: '头盔', value: 'helm' },
              { label: '饰品', value: 'accessory' },
            ]"
          />
          <n-select
            v-model:value="schematicSourceGroup"
            size="small"
            style="width: 148px;"
            :options="[
              { label: '全部掉落区', value: 'all' },
              { label: '石油钻井平台', value: 'oilrig' },
              { label: '世界树 / 天坠', value: 'worldtree' },
              { label: '头目 / 高塔', value: 'boss' },
              { label: '宝箱 / 地下城', value: 'chest' },
            ]"
          />
        </div>
      </div>

      <div
        v-if="filteredSchematics.length > schematicPageSize"
        style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;"
      >
        <span class="wb-muted" style="font-size: 12px;">
          第 {{ (schematicPage - 1) * schematicPageSize + 1 }}–{{ Math.min(schematicPage * schematicPageSize, filteredSchematics.length) }} 张 / 共 {{ filteredSchematics.length }} 张
        </span>
        <n-pagination
          v-model:page="schematicPage"
          :page-size="schematicPageSize"
          :item-count="filteredSchematics.length"
          size="small"
        />
      </div>

      <div class="wb-card-grid-4">
        <div
          v-for="sc in displayedSchematics"
          :key="sc.itemId"
          class="wb-card wb-card-interactive"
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
              :alt="sc.nameZh"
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
                {{ ownedSchematicSet.has(sc.itemId) ? '已持有' : '未获得' }}
              </span>
            </div>
            <div class="wb-muted tabular-nums" style="font-size: 11.5px; margin-bottom: 5px; display: flex; flex-wrap: wrap; gap: 5px;">
              <span :style="{ color: sc.rarity === 'legendary' ? '#f5b942' : '#c4b5fd', fontWeight: 600 }">
                {{ sc.rarity === 'legendary' ? (isZh ? '传奇' : 'Legendary') : (isZh ? '史诗' : 'Epic') }}
              </span>
              <span>· {{ slotLabel(sc.slotType) }}</span>
              <span v-if="sc.unlockTechLevel">· Lv.{{ sc.unlockTechLevel }}</span>
              <span v-if="sc.physicalAtk" style="color: #fca5a5;">· ATK {{ sc.physicalAtk }}</span>
              <span v-else-if="sc.physicalDef" style="color: #93c5fd;">· DEF {{ sc.physicalDef }}</span>
            </div>
            <div class="wb-muted" style="font-size: 11.5px; line-height: 1.45;">
              {{ sc.dropSourceZh }}
            </div>
          </div>
        </div>
      </div>

      <div
        v-if="filteredSchematics.length > schematicPageSize"
        style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; padding-top: 4px;"
      >
        <span class="wb-muted" style="font-size: 12px;">
          第 {{ (schematicPage - 1) * schematicPageSize + 1 }}–{{ Math.min(schematicPage * schematicPageSize, filteredSchematics.length) }} 张 / 共 {{ filteredSchematics.length }} 张
        </span>
        <n-pagination
          v-model:page="schematicPage"
          :page-size="schematicPageSize"
          :item-count="filteredSchematics.length"
          size="small"
        />
      </div>

      <n-collapse>
        <n-collapse-item title="次要账本：12 捕奖励与 4 星浓缩（116 只）狗粮统计" name="condense">
          <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px;">
            <div
              v-for="row in condensationSummary"
              :key="row.species.id"
              style="padding: 10px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); display: flex; align-items: center; gap: 10px;"
            >
              <PalAvatar :species="row.species" :species-id="row.species.id" :size="34" :show-element="false" />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; justify-content: space-between;">
                  <strong>{{ lang === 'zh' ? row.species.nameZh : row.species.nameEn }}</strong>
                  <span class="tabular-nums" :style="{ fontSize: '11.5px', color: row.captured >= 12 ? 'var(--wb-emerald)' : 'var(--wb-gold)' }">
                    {{ row.captured }}/12
                  </span>
                </div>
                <div class="wb-muted" style="margin-top: 3px;">
                  现存 {{ row.owned }} 只 · 差 {{ Math.max(0, 116 - row.owned) }} 只满 4 星
                </div>
              </div>
            </div>
          </div>
        </n-collapse-item>
      </n-collapse>
    </template>
  </div>
</template>
