<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NEmpty, NInput, NPagination, NSelect, NTag } from 'naive-ui';
import {
  CircleDot,
  Coins,
  Flame,
  GitFork,
  Hammer,
  KeyRound,
  Package,
  RotateCcw,
  Search,
  Sparkles,
  Store,
  Swords,
  Utensils,
} from 'lucide-vue-next';
import type {
  EncyclopediaExtraBundle,
  ItemCodexEntry,
  ItemEncyclopediaCategory,
  MerchantSourceType,
} from '@/contracts/encyclopedia';
import type { PalSpecies } from '@/contracts/game-data';
import type { GuildSummary, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import type { SpeciesLookup } from '@/workers/base-audit.core';
import { buildInventoryCountsMap, formatCompactStock } from '@/utils/save-inventory';
import { matchesLocalizedSearch } from '@/utils/search-match';
import PalAvatar from '@/components/PalAvatar.vue';
import PalElementIcons from '@/components/PalElementIcons.vue';

const props = defineProps<{
  extra: EncyclopediaExtraBundle | null;
  loading: boolean;
  save?: ParsedSaveContract;
  player?: PlayerProgressSummary;
  guild?: GuildSummary;
  serverWide?: boolean;
  speciesMap: SpeciesLookup;
  initialItemId?: string;
  navigationTick?: number;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'open-pal', speciesId: string): void;
  (e: 'breed-target', speciesId: string): void;
}>();

const isZh = computed(() => props.lang === 'zh');
const inventoryIndex = computed(() =>
  buildInventoryCountsMap(props.save, props.player, props.guild, { unscoped: Boolean(props.serverWide) })
);

function itemStock(itemId: string): number {
  return inventoryIndex.value.getCount(itemId);
}

const search = ref('');
const categoryFilter = ref<'all' | ItemEncyclopediaCategory>('all');
const quickFilter = ref<'all' | 'in_save' | 'has_drop' | 'has_ranch' | 'has_recipe' | 'has_buff' | 'has_merchant'>('all');
const sortBy = ref<'default' | 'stock_desc' | 'rarity_desc' | 'price_desc' | 'name'>('default');
const page = ref(1);
const PAGE_SIZE = 28;
const focusedItemId = ref('');
const showSpecialSources = ref(false);

const CATEGORY_TABS: Array<{ id: 'all' | ItemEncyclopediaCategory; zh: string; en: string }> = [
  { id: 'all', zh: '全部物品', en: 'All' },
  { id: 'material', zh: '素材与矿石', en: 'Materials' },
  { id: 'food_med', zh: '料理与药剂', en: 'Food & Meds' },
  { id: 'equipment', zh: '武器与防具', en: 'Gear' },
  { id: 'sphere_ammo', zh: '帕鲁球与弹药', en: 'Spheres & Ammo' },
  { id: 'key_misc', zh: '植入体与杂项', en: 'Implants & Misc' },
];

const QUICK_FILTERS = computed<Array<{ id: typeof quickFilter.value; zh: string; en: string }>>(() => {
  const list: Array<{ id: typeof quickFilter.value; zh: string; en: string }> = [
    { id: 'all', zh: '不限来源', en: 'Any Source' },
  ];
  if (inventoryIndex.value.hasAnyInventory) {
    list.push({ id: 'in_save', zh: '存档已有', en: 'In My Save' });
  }
  list.push(
    { id: 'has_drop', zh: '帕鲁可掉落/解体', en: 'Pal Drops' },
    { id: 'has_ranch', zh: '牧场可产出', en: 'Ranch Output' },
    { id: 'has_buff', zh: '含料理增益', en: 'Food Buffs' },
    { id: 'has_recipe', zh: '可工作台合成', en: 'Craftable' },
    { id: 'has_merchant', zh: '商人可直买', en: 'Buyable' }
  );
  return list;
});

const RARITY_META: Record<number, { zh: string; en: string; color: string; bg: string; border: string }> = {
  0: { zh: '普通', en: 'Common', color: '#cbd5e1', bg: 'rgba(148,163,184,0.12)', border: 'rgba(148,163,184,0.25)' },
  1: { zh: '罕见', en: 'Uncommon', color: '#6ee7b7', bg: 'rgba(52,211,153,0.12)', border: 'rgba(52,211,153,0.32)' },
  2: { zh: '稀有', en: 'Rare', color: '#7dd3fc', bg: 'rgba(56,189,248,0.12)', border: 'rgba(56,189,248,0.34)' },
  3: { zh: '史诗', en: 'Epic', color: '#d8b4fe', bg: 'rgba(168,85,247,0.14)', border: 'rgba(168,85,247,0.36)' },
  4: { zh: '传奇', en: 'Legendary', color: '#fcd34d', bg: 'rgba(245,185,66,0.16)', border: 'rgba(245,185,66,0.42)' },
  5: { zh: '终局限定', en: 'Mythic', color: '#fda4af', bg: 'rgba(251,113,133,0.18)', border: 'rgba(251,113,133,0.46)' },
};

const MERCHANT_META: Record<MerchantSourceType, { zh: string; en: string; color: string }> = {
  wandering: { zh: '流浪商人', en: 'Wandering Merchant', color: '#5eead4' },
  caravan: { zh: '商队 / 渔村商人', en: 'Caravan Merchant', color: '#7dd3fc' },
  bounty: { zh: '悬赏官（悬赏令牌）', en: 'Vigilante Bounty Officer', color: '#fcd34d' },
  medal: { zh: '奖牌商人（汪汪币）', en: 'Medal Merchant (Dog Coin)', color: '#d8b4fe' },
};

function formatBuffEffect(type: string, value: number): string {
  if (type === 'HungerResist' && value < 0) {
    const abs = Math.abs(value);
    return isZh.value ? `饱食度消耗加快 +${abs}%` : `Faster Hunger +${abs}%`;
  }
  if (type === 'SANResist' && value < 0) {
    const abs = Math.abs(value);
    if (abs >= 1000) {
      const mult = (abs / 100).toLocaleString();
      return isZh.value ? `SAN 值加速下降 (${mult}×)` : `Rapid SAN Drain (${mult}×)`;
    }
    return isZh.value ? `SAN 值加速下降 +${abs}%` : `Faster SAN Drop +${abs}%`;
  }
  const map: Record<string, { zh: string; en: string; suffix?: string }> = {
    WorkSpeed: { zh: '工作速度', en: 'Work Speed', suffix: '%' },
    Attack: { zh: '攻击力', en: 'Attack', suffix: '%' },
    Defense: { zh: '防御力', en: 'Defense', suffix: '%' },
    HungerResist: { zh: '饱食度消耗减缓', en: 'Slower Hunger', suffix: '%' },
    SANResist: { zh: 'SAN 值下降减缓', en: 'Slower SAN Drop', suffix: '%' },
    Regene_Hp: { zh: '持续回复生命', en: 'HP Regen', suffix: '' },
    Exp_Increase: { zh: '经验获取提升', en: 'EXP Gain', suffix: '%' },
    FullStomachKeep: { zh: '饱食度维持不降', en: 'Prevent Hunger Drop', suffix: '' },
    LeanBackAndKnockbackInvalid: { zh: '免疫硬直与击退', en: 'Knockback Immunity', suffix: '' },
    ExplosionResist: { zh: '抗爆炸伤害', en: 'Explosion Resist', suffix: '%' },
  };
  const m = map[type];
  const sign = value > 0 ? '+' : '';
  if (!m) return `${type} ${sign}${value}`;
  const label = isZh.value ? m.zh : m.en;
  if (type === 'FullStomachKeep' || type === 'LeanBackAndKnockbackInvalid') return label;
  return `${label} ${sign}${value}${m.suffix ?? ''}`;
}

function formatDuration(sec?: number): string {
  if (!sec || sec <= 0) return '';
  if (sec >= 60) {
    const min = Math.round(sec / 60);
    return isZh.value ? `${min} 分钟` : `${min} min`;
  }
  return isZh.value ? `${sec} 秒` : `${sec}s`;
}

function materialDisplayName(itemId: string): string {
  const hit = itemMap.value.get(itemId);
  if (hit) return isZh.value ? hit.nameZh : hit.nameEn;
  return itemId;
}

const itemMap = computed(() => {
  const m = new Map<string, ItemCodexEntry>();
  for (const it of props.extra?.items ?? []) {
    m.set(it.id, it);
    m.set(it.id.toLowerCase(), it);
  }
  return m;
});

watch(
  () => inventoryIndex.value.hasAnyInventory,
  (hasInv) => {
    if (!hasInv) {
      if (quickFilter.value === 'in_save') quickFilter.value = 'all';
      if (sortBy.value === 'stock_desc') sortBy.value = 'default';
    }
  }
);

// 反向索引：每个物品由哪些帕鲁正常/解体掉落、特殊掉落、牧场产出、以及被哪些配方用作原料
interface PalDropSource {
  sp: PalSpecies;
  minQty: number;
  maxQty: number;
  rate: number;
  expected: number;
  condition?: 'alpha' | 'awakening' | 'world_tree_70';
}

const reverseIndex = computed(() => {
  const normalDrops = new Map<string, PalDropSource[]>();
  const specialDrops = new Map<string, PalDropSource[]>();
  const ranchPals = new Map<string, PalSpecies[]>();
  const usedIn = new Map<string, Array<{ product: ItemCodexEntry; count: number }>>();

  const extra = props.extra;
  if (!extra) return { normalDrops, specialDrops, ranchPals, usedIn };

  for (const [spId, info] of Object.entries(extra.palExtra)) {
    const sp = props.speciesMap.get(spId);
    if (!sp) continue;

    for (const d of info.drops ?? []) {
      const avg = (d.minQty + d.maxQty) / 2;
      const expected = avg * (d.rate / 100);
      const list = normalDrops.get(d.itemId) ?? [];
      list.push({ sp, minQty: d.minQty, maxQty: d.maxQty, rate: d.rate, expected });
      normalDrops.set(d.itemId, list);
    }

    for (const d of info.specialDrops ?? []) {
      const avg = (d.minQty + d.maxQty) / 2;
      const expected = avg * (d.rate / 100);
      const list = specialDrops.get(d.itemId) ?? [];
      list.push({ sp, minQty: d.minQty, maxQty: d.maxQty, rate: d.rate, expected, condition: d.condition });
      specialDrops.set(d.itemId, list);
    }

    for (const iid of info.ranchDrops ?? []) {
      const list = ranchPals.get(iid) ?? [];
      list.push(sp);
      ranchPals.set(iid, list);
    }
  }

  for (const list of normalDrops.values()) {
    list.sort((a, b) => b.expected - a.expected || b.rate - a.rate || a.sp.indexOrder - b.sp.indexOrder);
  }
  for (const list of specialDrops.values()) {
    list.sort((a, b) => b.expected - a.expected || b.rate - a.rate || a.sp.indexOrder - b.sp.indexOrder);
  }

  for (const it of extra.items) {
    const seenMat = new Set<string>();
    for (const rec of it.recipes ?? []) {
      for (const m of rec.materials) {
        if (seenMat.has(m.itemId)) continue;
        seenMat.add(m.itemId);
        const list = usedIn.get(m.itemId) ?? [];
        list.push({ product: it, count: m.count });
        usedIn.set(m.itemId, list);
      }
    }
  }

  return { normalDrops, specialDrops, ranchPals, usedIn };
});

const filteredItems = computed(() => {
  const all = props.extra?.items ?? [];
  const kw = search.value.trim();
  const idx = reverseIndex.value;
  const inv = inventoryIndex.value;

  const rows = all.filter((it) => {
    if (categoryFilter.value !== 'all' && it.category !== categoryFilter.value) return false;
    if (quickFilter.value === 'in_save' && inv.getCount(it.id) <= 0) return false;
    if (quickFilter.value === 'has_drop' && !(idx.normalDrops.get(it.id)?.length || idx.specialDrops.get(it.id)?.length)) return false;
    if (quickFilter.value === 'has_ranch' && !idx.ranchPals.get(it.id)?.length) return false;
    if (quickFilter.value === 'has_recipe' && !it.recipes?.length) return false;
    if (quickFilter.value === 'has_buff' && !it.buffEffects?.length) return false;
    if (quickFilter.value === 'has_merchant' && !it.merchants?.length) return false;

    if (!kw) return true;
    const dropZh = (idx.normalDrops.get(it.id) ?? []).slice(0, 12).map((d) => d.sp.nameZh);
    const dropEn = (idx.normalDrops.get(it.id) ?? []).slice(0, 12).map((d) => d.sp.nameEn);
    const ranchZh = (idx.ranchPals.get(it.id) ?? []).map((s) => s.nameZh);
    const ranchEn = (idx.ranchPals.get(it.id) ?? []).map((s) => s.nameEn);
    return matchesLocalizedSearch(
      kw,
      {
        zh: [it.nameZh, ...dropZh, ...ranchZh],
        zhDesc: [it.descZh],
        en: [it.nameEn, it.descEn, ...dropEn, ...ranchEn],
      },
      props.lang
    );
  });

  if (sortBy.value === 'default') return rows;
  return [...rows].sort((a, b) => {
    if (sortBy.value === 'stock_desc') {
      const diff = inv.getCount(b.id) - inv.getCount(a.id);
      if (diff !== 0) return diff;
      return b.rarity - a.rarity || b.price - a.price;
    }
    if (sortBy.value === 'rarity_desc') return b.rarity - a.rarity || b.price - a.price;
    if (sortBy.value === 'price_desc') return b.price - a.price || b.rarity - a.rarity;
    return isZh.value ? a.nameZh.localeCompare(b.nameZh, 'zh-Hans-CN') : a.nameEn.localeCompare(b.nameEn, 'en');
  });
});

let focusingItem = false;

watch([search, categoryFilter, quickFilter, sortBy, inventoryIndex], () => {
  if (!focusingItem) {
    page.value = 1;
  }
});

watch(
  filteredItems,
  (list) => {
    if (list.length === 0) {
      focusedItemId.value = '';
      return;
    }
    if (!focusedItemId.value || !list.some((x) => x.id === focusedItemId.value)) {
      focusedItemId.value = list[0].id;
    }
  },
  { immediate: true }
);

function focusItemById(itemId: string) {
  if (!itemId) return;
  const hit = itemMap.value.get(itemId) ?? itemMap.value.get(itemId.toLowerCase());
  if (!hit) return;
  focusingItem = true;
  try {
    // 清空会藏掉目标物品的筛选条件，确保一眼定位
    if (categoryFilter.value !== 'all' && hit.category !== categoryFilter.value) {
      categoryFilter.value = 'all';
    }
    if (quickFilter.value !== 'all') quickFilter.value = 'all';
    if (search.value.trim()) search.value = '';
    focusedItemId.value = hit.id;
    showSpecialSources.value = false;
    const idx = filteredItems.value.findIndex((x) => x.id === hit.id);
    if (idx >= 0) {
      page.value = Math.floor(idx / PAGE_SIZE) + 1;
    }
  } finally {
    queueMicrotask(() => {
      focusingItem = false;
    });
  }
}

watch(
  () => [props.initialItemId, props.navigationTick, props.extra] as const,
  ([id, , extra]) => {
    if (id && extra) {
      focusItemById(id);
    }
  },
  { immediate: true }
);

const pagedItems = computed(() => {
  const maxPage = Math.max(1, Math.ceil(filteredItems.value.length / PAGE_SIZE));
  const cur = Math.min(page.value, maxPage);
  const start = (cur - 1) * PAGE_SIZE;
  return filteredItems.value.slice(start, start + PAGE_SIZE);
});

const focusedItem = computed(() => itemMap.value.get(focusedItemId.value) ?? null);

watch(focusedItemId, () => {
  showSpecialSources.value = false;
});

const focusedNormalDrops = computed(() =>
  focusedItem.value ? (reverseIndex.value.normalDrops.get(focusedItem.value.id) ?? []) : []
);
const focusedSpecialDrops = computed(() =>
  focusedItem.value ? (reverseIndex.value.specialDrops.get(focusedItem.value.id) ?? []) : []
);
const focusedRanchPals = computed(() =>
  focusedItem.value ? (reverseIndex.value.ranchPals.get(focusedItem.value.id) ?? []) : []
);
const focusedUsedIn = computed(() =>
  focusedItem.value ? (reverseIndex.value.usedIn.get(focusedItem.value.id) ?? []) : []
);

function fallbackIconComponent(cat: ItemEncyclopediaCategory) {
  if (cat === 'food_med') return Utensils;
  if (cat === 'equipment') return Swords;
  if (cat === 'sphere_ammo') return CircleDot;
  if (cat === 'key_misc') return KeyRound;
  return Package;
}

function rarityInfo(r: number) {
  return RARITY_META[r] ?? RARITY_META[0];
}

function formatQty(minQty: number, maxQty: number): string {
  return minQty === maxQty ? `×${minQty}` : `${minQty}–${maxQty}`;
}

function conditionLabel(cond?: string): string {
  if (cond === 'awakening') return isZh.value ? '觉醒/头目' : 'Awakening';
  if (cond === 'world_tree_70') return isZh.value ? '世界树 Lv.70+' : 'World Tree 70+';
  return isZh.value ? '头目额外' : 'Alpha';
}

function resetFilters() {
  search.value = '';
  categoryFilter.value = 'all';
  quickFilter.value = 'all';
  sortBy.value = 'default';
  page.value = 1;
}
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 12px;">
    <div v-if="loading && !extra" class="wb-card" style="padding: 36px 16px; text-align: center;">
      <span class="wb-muted">{{ isZh ? '正在载入 1.1 物品、料理与配方库…' : 'Loading 1.1 items, food buffs & recipes…' }}</span>
    </div>

    <template v-else-if="extra">
      <!-- 顶部筛选条 -->
      <div class="wb-toolbar" style="flex-direction: column; align-items: stretch; gap: 10px;">
        <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between;">
          <n-input
            v-model:value="search"
            size="small"
            clearable
            style="width: 300px;"
            :placeholder="isZh ? '搜物品 / 拼音 / 料理效果或帕鲁…' : 'Search item, food buff, or Pal…'"
          >
            <template #prefix><Search :size="13" /></template>
          </n-input>
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span class="wb-muted tabular-nums" style="font-size: 12px;">
              {{ isZh ? '匹配' : 'Matched' }} <b style="color: var(--wb-text);">{{ filteredItems.length }}</b> {{ isZh ? '项' : 'items' }}
            </span>
            <n-select
              v-model:value="sortBy"
              size="small"
              style="width: 146px;"
              :options="isZh ? [
                { label: '官方默认排序', value: 'default' },
                ...(inventoryIndex.hasAnyInventory ? [{ label: '存档持有最多', value: 'stock_desc' }] : []),
                { label: '品质从高到低', value: 'rarity_desc' },
                { label: '售价从高到低', value: 'price_desc' },
                { label: '按名称排序', value: 'name' },
              ] : [
                { label: 'Default Order', value: 'default' },
                ...(inventoryIndex.hasAnyInventory ? [{ label: 'In-Save Stock Desc', value: 'stock_desc' }] : []),
                { label: 'Rarity Desc', value: 'rarity_desc' },
                { label: 'Price Desc', value: 'price_desc' },
                { label: 'Name A–Z', value: 'name' },
              ]"
            />
            <n-button
              v-if="search || categoryFilter !== 'all' || quickFilter !== 'all' || sortBy !== 'default'"
              size="tiny"
              quaternary
              type="info"
              @click="resetFilters"
            >
              <template #icon><RotateCcw :size="12" /></template>
              {{ isZh ? '重置' : 'Reset' }}
            </n-button>
          </div>
        </div>

        <div style="display: flex; flex-wrap: wrap; gap: 6px; align-items: center;">
          <button
            v-for="cat in CATEGORY_TABS"
            :key="cat.id"
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': categoryFilter === cat.id }"
            style="padding: 3px 9px; font-size: 11.5px;"
            @click="categoryFilter = cat.id"
          >
            {{ isZh ? cat.zh : cat.en }}
          </button>
          <span class="wb-sep" style="opacity: 0.45;">|</span>
          <button
            v-for="qf in QUICK_FILTERS"
            :key="qf.id"
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': quickFilter === qf.id }"
            style="padding: 3px 9px; font-size: 11.5px;"
            @click="quickFilter = qf.id"
          >
            {{ isZh ? qf.zh : qf.en }}
          </button>
        </div>
      </div>

      <!-- 左右双栏：物品清单 + 双向来源/配方详情 -->
      <div class="wb-item-codex-grid">
        <!-- 左栏：物品列表 -->
        <section class="wb-card" style="display: flex; flex-direction: column; gap: 10px; min-width: 0;">
          <n-empty v-if="filteredItems.length === 0" :description="isZh ? '没有符合当前筛选条件的物品' : 'No items match current filters'" />
          <div v-else style="display: flex; flex-direction: column; gap: 5px; max-height: 620px; overflow-y: auto; padding-right: 2px;">
            <div
              v-for="it in pagedItems"
              :key="it.id"
              role="button"
              tabindex="0"
              :aria-pressed="focusedItemId === it.id"
              class="wb-list-item-interactive"
              :class="{ 'is-selected': focusedItemId === it.id }"
              style="display: flex; align-items: center; gap: 10px; padding: 7px 9px;"
              @click="focusedItemId = it.id"
              @keydown.enter.prevent="focusedItemId = it.id"
              @keydown.space.prevent="focusedItemId = it.id"
            >
              <div
                class="wb-item-icon-box"
                :style="{ borderColor: rarityInfo(it.rarity).border, background: rarityInfo(it.rarity).bg }"
              >
                <img v-if="it.iconPath" :src="it.iconPath" alt="" style="width: 24px; height: 24px; object-fit: contain;" />
                <component :is="fallbackIconComponent(it.category)" v-else :size="16" :style="{ color: rarityInfo(it.rarity).color }" />
              </div>

              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
                  <strong style="font-size: 13px; color: #f8fafc; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                    {{ isZh ? it.nameZh : it.nameEn }}
                  </strong>
                  <div style="display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0;">
                    <span v-if="itemStock(it.id) > 0" class="wb-inline-stock tabular-nums">
                      {{ isZh ? `库 ${formatCompactStock(itemStock(it.id), 'zh')}` : `×${formatCompactStock(itemStock(it.id), 'en')}` }}
                    </span>
                    <span v-if="it.price > 0" class="wb-muted tabular-nums" style="font-size: 11px;">
                      {{ it.price.toLocaleString() }} G
                    </span>
                  </div>
                </div>
                <div style="display: flex; align-items: center; gap: 4px; flex-wrap: wrap; margin-top: 3px;">
                  <span v-if="reverseIndex.normalDrops.get(it.id)?.length" class="wb-item-micro-tag is-drop">
                    {{ isZh ? `${reverseIndex.normalDrops.get(it.id)!.length} 帕鲁掉` : `${reverseIndex.normalDrops.get(it.id)!.length} Pals` }}
                  </span>
                  <span v-if="reverseIndex.ranchPals.get(it.id)?.length" class="wb-item-micro-tag is-ranch">
                    {{ isZh ? '牧场' : 'Ranch' }}
                  </span>
                  <span v-if="it.buffEffects?.length" class="wb-item-micro-tag is-buff">
                    {{ isZh ? '料理增益' : 'Buff' }}
                  </span>
                  <span v-if="it.recipes?.length" class="wb-item-micro-tag is-craft">
                    {{ isZh ? '可合成' : 'Craft' }}
                  </span>
                  <span v-if="it.merchants?.length" class="wb-item-micro-tag is-shop">
                    {{ isZh ? '可直买' : 'Shop' }}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div v-if="filteredItems.length > PAGE_SIZE" style="display: flex; justify-content: center; padding-top: 4px;">
            <n-pagination
              v-model:page="page"
              :page-size="PAGE_SIZE"
              :item-count="filteredItems.length"
              :page-slot="5"
              size="small"
            />
          </div>
        </section>

        <!-- 右栏：当前物品双向详情面板 -->
        <section class="wb-card" style="display: flex; flex-direction: column; gap: 14px; min-width: 0;">
          <n-empty v-if="!focusedItem" :description="isZh ? '点击左侧任意物品查看掉落、牧场、料理增益与配方' : 'Select an item to inspect drops, ranch, buffs & recipes'" />

          <template v-else>
            <!-- 1. 头部基础信息 -->
            <div style="display: flex; align-items: flex-start; gap: 12px;">
              <div
                class="wb-item-icon-box is-lg"
                :style="{ borderColor: rarityInfo(focusedItem.rarity).border, background: rarityInfo(focusedItem.rarity).bg }"
              >
                <img v-if="focusedItem.iconPath" :src="focusedItem.iconPath" alt="" style="width: 36px; height: 36px; object-fit: contain;" />
                <component :is="fallbackIconComponent(focusedItem.category)" v-else :size="24" :style="{ color: rarityInfo(focusedItem.rarity).color }" />
              </div>
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                  <strong style="font-size: 16px; color: #f8fafc;">{{ isZh ? focusedItem.nameZh : focusedItem.nameEn }}</strong>
                  <span
                    class="wb-rarity-pill"
                    :style="{ color: rarityInfo(focusedItem.rarity).color, background: rarityInfo(focusedItem.rarity).bg, borderColor: rarityInfo(focusedItem.rarity).border }"
                  >
                    {{ isZh ? rarityInfo(focusedItem.rarity).zh : rarityInfo(focusedItem.rarity).en }}
                  </span>
                  <span
                    v-if="inventoryIndex.hasAnyInventory"
                    class="wb-inline-stock tabular-nums"
                    :class="{ 'is-empty': itemStock(focusedItem.id) === 0 }"
                    style="padding: 1px 7px; font-size: 11.5px;"
                  >
                    {{
                      itemStock(focusedItem.id) > 0
                        ? (isZh ? `存档现有 ${itemStock(focusedItem.id).toLocaleString()}` : `In Save: ${itemStock(focusedItem.id).toLocaleString()}`)
                        : (isZh ? '存档暂缺' : 'Not in save')
                    }}
                  </span>
                </div>
                <div v-if="isZh && focusedItem.nameEn" class="wb-muted" style="font-size: 11.5px; margin-top: 2px;">
                  {{ focusedItem.nameEn }}
                </div>
                <div class="wb-muted tabular-nums" style="display: flex; gap: 10px; flex-wrap: wrap; font-size: 12px; margin-top: 6px;">
                  <span>{{ isZh ? '售价' : 'Price' }} <b style="color: #fcd34d;">{{ focusedItem.price.toLocaleString() }}</b> G</span>
                  <span>{{ isZh ? '负重' : 'Weight' }} <b style="color: var(--wb-text);">{{ focusedItem.weight }}</b></span>
                  <span>{{ isZh ? '堆叠上限' : 'Stack' }} <b style="color: var(--wb-text);">{{ focusedItem.stack }}</b></span>
                </div>
              </div>
            </div>

            <div v-if="isZh ? focusedItem.descZh : focusedItem.descEn" class="wb-muted" style="font-size: 12.5px; line-height: 1.55;">
              {{ isZh ? focusedItem.descZh : (focusedItem.descEn || focusedItem.descZh) }}
            </div>

            <!-- 2. 装备数值条（如有） -->
            <div
              v-if="focusedItem.atk || focusedItem.def || focusedItem.hp || focusedItem.shield || focusedItem.durability"
              class="wb-item-stat-strip"
            >
              <span v-if="focusedItem.atk">{{ isZh ? '攻击' : 'ATK' }} <b class="tabular-nums">{{ focusedItem.atk }}</b></span>
              <span v-if="focusedItem.def">{{ isZh ? '防御' : 'DEF' }} <b class="tabular-nums">{{ focusedItem.def }}</b></span>
              <span v-if="focusedItem.hp">{{ isZh ? '生命' : 'HP' }} <b class="tabular-nums">+{{ focusedItem.hp }}</b></span>
              <span v-if="focusedItem.shield">{{ isZh ? '护盾' : 'Shield' }} <b class="tabular-nums">{{ focusedItem.shield }}</b></span>
              <span v-if="focusedItem.durability">{{ isZh ? '耐久' : 'Durability' }} <b class="tabular-nums">{{ focusedItem.durability }}</b></span>
            </div>

            <!-- 3. 料理与药剂增益（如有） -->
            <div
              v-if="focusedItem.nutrition || focusedItem.sanity || focusedItem.healHp || focusedItem.buffEffects?.length"
              class="wb-item-section-box is-food"
            >
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
                <strong style="font-size: 12.5px; color: #6ee7b7; display: inline-flex; align-items: center; gap: 5px;">
                  <Utensils :size="13" />
                  {{ isZh ? '饱食、SAN 与料理增益' : 'Nutrition, SAN & Buffs' }}
                </strong>
                <span v-if="focusedItem.buffDurationSec" class="wb-muted tabular-nums" style="font-size: 11.5px;">
                  {{ isZh ? '持续' : 'Duration' }} {{ formatDuration(focusedItem.buffDurationSec) }}
                </span>
              </div>
              <div class="wb-muted tabular-nums" style="display: flex; gap: 12px; flex-wrap: wrap; font-size: 12px; margin-top: 6px;">
                <span v-if="focusedItem.nutrition">{{ isZh ? '饱食度' : 'Nutrition' }} <b style="color: #f8fafc;">+{{ focusedItem.nutrition }}</b></span>
                <span v-if="focusedItem.sanity">SAN <b style="color: #5eead4;">+{{ focusedItem.sanity }}</b></span>
                <span v-if="focusedItem.healHp">{{ isZh ? '回复生命' : 'Heal HP' }} <b style="color: #6ee7b7;">+{{ focusedItem.healHp }}</b></span>
              </div>
              <div v-if="focusedItem.buffEffects?.length" style="display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px;">
                <span v-for="(ef, i) in focusedItem.buffEffects" :key="i" class="wb-buff-chip">
                  <Sparkles :size="11" />
                  {{ formatBuffEffect(ef.type, ef.value) }}
                </span>
              </div>
            </div>

            <!-- 4. 商人购买渠道 -->
            <div v-if="focusedItem.merchants?.length" class="wb-item-section-box">
              <div style="font-size: 12.5px; font-weight: 600; color: #eef2f4; display: flex; align-items: center; gap: 6px; margin-bottom: 6px;">
                <Store :size="13" style="color: #fcd34d;" />
                {{ isZh ? '商人直买渠道' : 'Available from Merchants' }}
              </div>
              <div style="display: flex; gap: 6px; flex-wrap: wrap;">
                <span
                  v-for="m in focusedItem.merchants"
                  :key="m"
                  class="wb-pill-stat"
                  :style="{ color: MERCHANT_META[m]?.color ?? '#e2e8f0' }"
                >
                  <Coins :size="11" />
                  {{ isZh ? MERCHANT_META[m]?.zh : MERCHANT_META[m]?.en }}
                </span>
              </div>
            </div>

            <!-- 5. 合成配方（点击原料直接下钻） -->
            <div v-if="focusedItem.recipes?.length" class="wb-item-section-box">
              <div style="font-size: 12.5px; font-weight: 600; color: #eef2f4; display: flex; align-items: center; gap: 6px; margin-bottom: 8px;">
                <Hammer :size="13" style="color: #5eead4;" />
                {{ isZh ? '合成配方（点原料直接跳转）' : 'Crafting Recipes (Click ingredient to inspect)' }}
              </div>
              <div style="display: flex; flex-direction: column; gap: 8px;">
                <div v-for="(rec, rIdx) in focusedItem.recipes" :key="rIdx" class="wb-recipe-block">
                  <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; font-size: 11.5px;">
                    <span class="wb-muted">{{ isZh ? '设施：' : 'Station: ' }}<b style="color: #cbd5e1;">{{ isZh ? rec.stationZh : rec.stationEn }}</b></span>
                    <span class="tabular-nums" style="color: #5eead4; font-weight: 600;">{{ isZh ? `产出 ×${rec.count}` : `Yield ×${rec.count}` }}</span>
                  </div>
                  <div style="display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px;">
                    <template v-for="mat in rec.materials" :key="mat.itemId">
                      <button
                        v-if="itemMap.get(mat.itemId)"
                        type="button"
                        class="wb-mat-chip"
                        @click="focusItemById(mat.itemId)"
                      >
                        <img
                          v-if="itemMap.get(mat.itemId)?.iconPath"
                          :src="itemMap.get(mat.itemId)!.iconPath"
                          alt=""
                          style="width: 16px; height: 16px; object-fit: contain; flex-shrink: 0;"
                        />
                        <span>{{ materialDisplayName(mat.itemId) }}</span>
                        <b class="tabular-nums" style="color: #5eead4;">×{{ mat.count }}</b>
                        <span v-if="itemStock(mat.itemId) > 0" class="wb-inline-stock tabular-nums">
                          {{ isZh ? `库 ${formatCompactStock(itemStock(mat.itemId), 'zh')}` : `×${formatCompactStock(itemStock(mat.itemId), 'en')}` }}
                        </span>
                      </button>
                      <span
                        v-else
                        class="wb-mat-chip"
                        style="cursor: default; opacity: 0.78;"
                      >
                        <span>{{ materialDisplayName(mat.itemId) }}</span>
                        <b class="tabular-nums" style="color: #5eead4;">×{{ mat.count }}</b>
                        <span v-if="itemStock(mat.itemId) > 0" class="wb-inline-stock tabular-nums">
                          {{ isZh ? `库 ${formatCompactStock(itemStock(mat.itemId), 'zh')}` : `×${formatCompactStock(itemStock(mat.itemId), 'en')}` }}
                        </span>
                      </span>
                    </template>
                  </div>
                </div>
              </div>
            </div>

            <!-- 6. 牧场产出帕鲁 -->
            <div v-if="focusedRanchPals.length > 0" class="wb-item-section-box">
              <div style="font-size: 12.5px; font-weight: 600; color: #eef2f4; display: flex; align-items: center; gap: 6px; margin-bottom: 8px;">
                <Sparkles :size="13" style="color: #34d399;" />
                {{ isZh ? `家畜牧场产出帕鲁 (${focusedRanchPals.length} 种)` : `Ranch Producing Pals (${focusedRanchPals.length})` }}
              </div>
              <div style="display: flex; flex-wrap: wrap; gap: 6px;">
                <button
                  v-for="sp in focusedRanchPals"
                  :key="sp.id"
                  type="button"
                  class="wb-item-drop-pal-chip"
                  @click="emit('open-pal', sp.id)"
                >
                  <PalAvatar :species="sp" :species-id="sp.id" :size="24" :lang="lang" />
                  <PalElementIcons :elements="sp.elements" :size="11" :gap="1" :lang="lang" />
                  <strong style="font-size: 12px; color: #f8fafc;">{{ isZh ? sp.nameZh : sp.nameEn }}</strong>
                </button>
              </div>
            </div>

            <!-- 7. 常规击杀 / 捕获 / 解体掉落帕鲁（按期望产量降序） -->
            <div v-if="focusedNormalDrops.length > 0" class="wb-item-section-box">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 8px; flex-wrap: wrap;">
                <strong style="font-size: 12.5px; color: #eef2f4; display: inline-flex; align-items: center; gap: 6px;">
                  <Flame :size="13" style="color: #fb7185;" />
                  {{ isZh ? `击杀 / 捕获 / 解体掉落帕鲁（共 ${focusedNormalDrops.length} 种 · 按产量排序）` : `Drop / Butcher Pals (${focusedNormalDrops.length} · Highest Yield First)` }}
                </strong>
              </div>
              <div style="display: flex; flex-direction: column; gap: 5px; max-height: 290px; overflow-y: auto;">
                <div
                  v-for="row in focusedNormalDrops.slice(0, 30)"
                  :key="row.sp.id"
                  class="wb-drop-pal-row"
                >
                  <button type="button" class="wb-drop-pal-main" @click="emit('open-pal', row.sp.id)">
                    <PalAvatar :species="row.sp" :species-id="row.sp.id" :size="28" :lang="lang" />
                    <PalElementIcons :elements="row.sp.elements" :size="12" :gap="1" :lang="lang" />
                    <strong style="font-size: 12.5px; color: #f8fafc;">{{ isZh ? row.sp.nameZh : row.sp.nameEn }}</strong>
                    <span class="wb-muted tabular-nums" style="font-size: 11px;">#{{ row.sp.zukanIndex }}</span>
                  </button>
                  <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0;">
                    <span class="tabular-nums" style="font-size: 12px; font-weight: 600;" :style="{ color: row.rate >= 100 ? '#34d399' : '#fcd34d' }">
                      {{ formatQty(row.minQty, row.maxQty) }} · {{ row.rate }}%
                    </span>
                    <n-button size="tiny" quaternary type="info" @click="emit('breed-target', row.sp.id)">
                      <template #icon><GitFork :size="11" /></template>
                      {{ isZh ? '配种' : 'Breed' }}
                    </n-button>
                  </div>
                </div>
              </div>
            </div>

            <!-- 8. 头目 / 觉醒 / 世界树 Lv.70+ 特殊掉落来源 -->
            <div v-if="focusedSpecialDrops.length > 0" class="wb-item-section-box">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                <strong style="font-size: 12px; color: #cbd5e1;">
                  {{ isZh ? `头目 / 觉醒 / 世界树 Lv.70+ 特殊掉落 (${focusedSpecialDrops.length} 条)` : `Alpha / Awakening / World Tree 70+ Drops (${focusedSpecialDrops.length})` }}
                </strong>
                <n-button size="tiny" quaternary type="info" @click="showSpecialSources = !showSpecialSources">
                  {{ showSpecialSources ? (isZh ? '收起' : 'Hide') : (isZh ? '展开' : 'Show') }}
                </n-button>
              </div>
              <div v-if="showSpecialSources" style="display: flex; flex-direction: column; gap: 5px; margin-top: 8px; max-height: 220px; overflow-y: auto;">
                <div
                  v-for="(row, i) in focusedSpecialDrops.slice(0, 30)"
                  :key="`${row.sp.id}-${i}`"
                  class="wb-drop-pal-row"
                >
                  <button type="button" class="wb-drop-pal-main" @click="emit('open-pal', row.sp.id)">
                    <PalAvatar :species="row.sp" :species-id="row.sp.id" :size="24" :lang="lang" />
                    <strong style="font-size: 12px; color: #f8fafc;">{{ isZh ? row.sp.nameZh : row.sp.nameEn }}</strong>
                    <n-tag size="tiny" :bordered="false" type="warning">{{ conditionLabel(row.condition) }}</n-tag>
                  </button>
                  <span class="tabular-nums" style="font-size: 11.5px; color: #fcd34d; flex-shrink: 0;">
                    {{ formatQty(row.minQty, row.maxQty) }} · {{ row.rate }}%
                  </span>
                </div>
              </div>
            </div>

            <!-- 9. 作为原料可用于合成（反向用途） -->
            <div v-if="focusedUsedIn.length > 0" class="wb-item-section-box">
              <div style="font-size: 12px; font-weight: 600; color: #cbd5e1; margin-bottom: 6px;">
                {{ isZh ? `可作为原料用于合成（共 ${focusedUsedIn.length} 项）` : `Used to Craft (${focusedUsedIn.length} recipes)` }}
              </div>
              <div style="display: flex; flex-wrap: wrap; gap: 6px;">
                <button
                  v-for="u in focusedUsedIn.slice(0, 18)"
                  :key="u.product.id"
                  type="button"
                  class="wb-mat-chip"
                  @click="focusItemById(u.product.id)"
                >
                  <img
                    v-if="u.product.iconPath"
                    :src="u.product.iconPath"
                    alt=""
                    style="width: 16px; height: 16px; object-fit: contain; flex-shrink: 0;"
                  />
                  <span>{{ isZh ? u.product.nameZh : u.product.nameEn }}</span>
                  <span class="wb-muted tabular-nums" style="font-size: 10.5px;">({{ isZh ? '需' : '×' }}{{ u.count }})</span>
                </button>
              </div>
            </div>
          </template>
        </section>
      </div>
    </template>

    <div v-else class="wb-card" style="padding: 28px 16px; text-align: center;">
      <span class="wb-muted">{{ isZh ? '未能加载物品与配方扩展数据包，请刷新重试。' : 'Failed to load items & recipes dataset. Refresh to retry.' }}</span>
    </div>
  </div>
</template>
