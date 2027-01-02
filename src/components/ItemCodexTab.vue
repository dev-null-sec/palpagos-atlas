<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { NButton, NEmpty, NInput, NInputNumber, NPagination, NSelect, NTag } from 'naive-ui';
import {
  Calculator,
  CheckCircle2,
  CircleDot,
  Coins,
  Flame,
  GitFork,
  Hammer,
  KeyRound,
  Lock,
  Package,
  RotateCcw,
  Search,
  Sparkles,
  Store,
  Swords,
  Utensils,
} from 'lucide-vue-next';
import {
  isItemButcherBanned,
  type EncyclopediaExtraBundle,
  type ItemCodexEntry,
  type ItemEncyclopediaCategory,
  type MerchantSourceType,
} from '@/contracts/encyclopedia';
import type { PalSpecies } from '@/contracts/game-data';
import type { GuildSummary, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import {
  getCachedWave2Reference,
  loadWave2Reference,
  type Wave2ReferenceBundle,
} from '@/contracts/wave2-reference';
import type { SpeciesLookup } from '@/workers/base-audit.core';
import { computeCraftShortage } from '@/utils/crafting-calculator';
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
const wave2Ref = ref<Wave2ReferenceBundle | null>(getCachedWave2Reference());

onMounted(async () => {
  if (!wave2Ref.value) {
    wave2Ref.value = await loadWave2Reference();
  }
});

const unlockedRecipeSet = computed(() => {
  const set = new Set<string>();
  for (const r of props.player?.unlockedRecipes ?? []) {
    set.add(r.toLowerCase());
  }
  return set;
});

function isItemTechUnlocked(it: Pick<ItemCodexEntry, 'id' | 'techId'>): boolean {
  if (unlockedRecipeSet.value.size === 0) return false;
  if (unlockedRecipeSet.value.has(it.id.toLowerCase())) return true;
  if (it.techId && unlockedRecipeSet.value.has(it.techId.toLowerCase())) return true;
  return false;
}

const hasPlayerTechData = computed(
  () =>
    Boolean(props.save?.worldMeta.loadedParts.hasPlayerSav) ||
    (props.player?.unlockedRecipes?.length ?? 0) > 0 ||
    (props.player?.technologyPoints ?? 0) > 0 ||
    (props.player?.ancientTechnologyPoints ?? 0) > 0
);

function itemStock(itemId: string): number {
  return inventoryIndex.value.getCount(itemId);
}

const search = ref('');
const categoryFilter = ref<'all' | ItemEncyclopediaCategory>('all');
const quickFilter = ref<'all' | 'in_save' | 'has_drop' | 'has_ranch' | 'has_recipe' | 'has_buff' | 'has_merchant' | 'ancient_tech'>('all');
const sortBy = ref<'default' | 'stock_desc' | 'tech_asc' | 'rarity_desc' | 'price_desc' | 'name'>('default');
const page = ref(1);
const PAGE_SIZE = 28;
const focusedItemId = ref('');
const showSpecialSources = ref(false);
const craftQty = ref(1);
const craftRecipeIdx = ref(0);
const deductIntermediate = ref(true);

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
    { id: 'ancient_tech', zh: '古代科技', en: 'Ancient Tech' },
    { id: 'has_merchant', zh: '商人可直买', en: 'Buyable' }
  );
  return list;
});

const RARITY_META: Record<number, { zh: string; en: string; color: string; bg: string; border: string }> = {
  0: { zh: '普通', en: 'Common', color: 'var(--wb-text-soft)', bg: 'var(--wb-surface-2)', border: 'var(--wb-border)' },
  1: { zh: '罕见', en: 'Uncommon', color: 'var(--wb-emerald-soft)', bg: 'var(--wb-emerald-bg)', border: 'var(--wb-emerald-border)' },
  2: { zh: '稀有', en: 'Rare', color: 'var(--wb-sky-soft)', bg: 'var(--wb-sky-bg)', border: 'var(--wb-sky-border)' },
  3: { zh: '史诗', en: 'Epic', color: 'var(--wb-violet-soft)', bg: 'var(--wb-violet-bg)', border: 'var(--wb-violet-border)' },
  4: { zh: '传奇', en: 'Legendary', color: 'var(--wb-gold-soft)', bg: 'var(--wb-gold-bg)', border: 'var(--wb-gold-border)' },
  5: { zh: '终局限定', en: 'Mythic', color: 'var(--wb-danger-soft)', bg: 'var(--wb-danger-bg)', border: 'var(--wb-danger-border)' },
};

const MERCHANT_META: Record<MerchantSourceType, { zh: string; en: string; color: string }> = {
  wandering: { zh: '流浪商人', en: 'Wandering Merchant', color: 'var(--wb-accent-soft)' },
  caravan: { zh: '商队 / 渔村商人', en: 'Caravan Merchant', color: 'var(--wb-sky-soft)' },
  bounty: { zh: '悬赏官（悬赏令牌）', en: 'Vigilante Bounty Officer', color: 'var(--wb-gold-soft)' },
  medal: { zh: '奖牌商人（汪汪币）', en: 'Medal Merchant (Dog Coin)', color: 'var(--wb-violet-soft)' },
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
  noButcher?: boolean;
  levelScaled?: boolean;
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

    // 若物种按等级分档（如旺财 Lv.1~80），汇总展示全等级区间而非只报最低档或拆成 8 条假头目
    if (info.levelTiers && info.levelTiers.length > 0) {
      const byItem = new Map<string, { minQty: number; maxQty: number; maxRate: number; noButcher: boolean }>();
      for (const tier of info.levelTiers) {
        for (const d of tier.drops) {
          const cur = byItem.get(d.itemId);
          const nb = Boolean(d.noButcher) || isItemButcherBanned(d.itemId, extra);
          if (!cur) {
            byItem.set(d.itemId, { minQty: d.minQty, maxQty: d.maxQty, maxRate: d.rate, noButcher: nb });
          } else {
            cur.minQty = Math.min(cur.minQty, d.minQty);
            cur.maxQty = Math.max(cur.maxQty, d.maxQty);
            cur.maxRate = Math.max(cur.maxRate, d.rate);
            cur.noButcher = cur.noButcher || nb;
          }
        }
      }
      for (const [itemId, agg] of byItem.entries()) {
        const expected = ((agg.minQty + agg.maxQty) / 2) * (agg.maxRate / 100);
        const list = normalDrops.get(itemId) ?? [];
        list.push({
          sp,
          minQty: agg.minQty,
          maxQty: agg.maxQty,
          rate: agg.maxRate,
          expected,
          noButcher: agg.noButcher,
          levelScaled: true,
        });
        normalDrops.set(itemId, list);
      }
    } else {
      for (const d of info.drops ?? []) {
        const avg = (d.minQty + d.maxQty) / 2;
        const expected = avg * (d.rate / 100);
        const list = normalDrops.get(d.itemId) ?? [];
        list.push({
          sp,
          minQty: d.minQty,
          maxQty: d.maxQty,
          rate: d.rate,
          expected,
          noButcher: Boolean(d.noButcher) || isItemButcherBanned(d.itemId, extra),
        });
        normalDrops.set(d.itemId, list);
      }
    }

    for (const d of info.specialDrops ?? []) {
      const avg = (d.minQty + d.maxQty) / 2;
      const expected = avg * (d.rate / 100);
      const list = specialDrops.get(d.itemId) ?? [];
      list.push({
        sp,
        minQty: d.minQty,
        maxQty: d.maxQty,
        rate: d.rate,
        expected,
        condition: d.condition,
        noButcher: Boolean(d.noButcher) || isItemButcherBanned(d.itemId, extra),
      });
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
    if (quickFilter.value === 'ancient_tech' && !it.isAncientTech) return false;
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
    if (sortBy.value === 'tech_asc') {
      const la = a.techLevel ?? 999;
      const lb = b.techLevel ?? 999;
      if (la !== lb) return la - lb;
      return b.rarity - a.rarity;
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
  craftQty.value = 1;
  craftRecipeIdx.value = 0;
});

const craftShortage = computed(() => {
  const it = focusedItem.value;
  if (!it || !it.recipes?.length) return null;
  return computeCraftShortage({
    targetItem: it,
    quantity: craftQty.value,
    recipeIndex: craftRecipeIdx.value,
    itemMap: itemMap.value,
    getStock: (id) => inventoryIndex.value.getCount(id),
    deductIntermediateStock: deductIntermediate.value,
  });
});

interface ExactShopOffer {
  shopId: string;
  titleZh: string;
  titleEn: string;
  price: number;
  currencyZh: string;
  currencyEn: string;
  currencyItemId: string;
}

const focusedExactShopOffers = computed<ExactShopOffer[]>(() => {
  const it = focusedItem.value;
  const refData = wave2Ref.value;
  if (!it || !refData || it.isCurrency) return [];
  const low = it.id.toLowerCase();
  const out: ExactShopOffer[] = [];
  for (const shop of Object.values(refData.merchantShops)) {
    const match = shop.items.find((x) => x.itemId.toLowerCase() === low);
    if (!match) continue;
    out.push({
      shopId: shop.shopId,
      titleZh: shop.titleZh,
      titleEn: shop.titleEn,
      price: match.price,
      currencyZh: shop.currencyZh,
      currencyEn: shop.currencyEn,
      currencyItemId: shop.currencyItemId,
    });
  }
  return out;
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
  if (cond === 'awakening') return isZh.value ? '世界树 Lv.80 觉醒' : 'World Tree Lv.80';
  if (cond === 'world_tree_70') return isZh.value ? '世界树 Lv.70+' : 'World Tree 70+';
  return isZh.value ? 'α 头目专属' : 'Alpha';
}

const focusedItemButcherBanned = computed(() =>
  focusedItem.value ? (Boolean(focusedItem.value.noButcher) || isItemButcherBanned(focusedItem.value.id, props.extra)) : false
);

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
            <span
              v-if="hasPlayerTechData && player"
              class="wb-pill-stat tabular-nums"
              style="font-size: 11.5px; padding: 2px 8px;"
            >
              {{
                isZh
                  ? `科技点 ${player.technologyPoints} · 古代点 ${player.ancientTechnologyPoints} · 已解锁 ${player.unlockedRecipes.length} 项`
                  : `Tech ${player.technologyPoints} · Ancient ${player.ancientTechnologyPoints} · ${player.unlockedRecipes.length} Unlocked`
              }}
            </span>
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
                { label: '科技等级升序', value: 'tech_asc' },
                { label: '品质从高到低', value: 'rarity_desc' },
                { label: '售价从高到低', value: 'price_desc' },
                { label: '按名称排序', value: 'name' },
              ] : [
                { label: 'Default Order', value: 'default' },
                ...(inventoryIndex.hasAnyInventory ? [{ label: 'In-Save Stock Desc', value: 'stock_desc' }] : []),
                { label: 'Tech Level Asc', value: 'tech_asc' },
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
                  <strong style="font-size: 13px; color: var(--wb-text-strong); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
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
                  <span v-if="it.isCurrency" class="wb-item-micro-tag is-buff">
                    {{ isZh ? '通用货币' : 'Currency' }}
                  </span>
                  <span v-else-if="it.merchants?.length" class="wb-item-micro-tag is-shop">
                    {{ isZh ? '可直买' : 'Shop' }}
                  </span>
                  <span v-if="typeof it.techLevel === 'number'" class="wb-item-micro-tag tabular-nums" :class="it.isAncientTech ? 'is-buff' : 'is-craft'">
                    {{ it.isAncientTech ? (isZh ? `古代 Lv.${it.techLevel}` : `Anc. Lv.${it.techLevel}`) : `Lv.${it.techLevel}` }}
                  </span>
                  <span v-if="isItemTechUnlocked(it)" class="wb-item-micro-tag is-ranch">
                    {{ isZh ? '已解锁' : 'Unlocked' }}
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
                  <strong style="font-size: 16px; color: var(--wb-text-strong);">{{ isZh ? focusedItem.nameZh : focusedItem.nameEn }}</strong>
                  <span
                    class="wb-rarity-pill"
                    :style="{ color: rarityInfo(focusedItem.rarity).color, background: rarityInfo(focusedItem.rarity).bg, borderColor: rarityInfo(focusedItem.rarity).border }"
                  >
                    {{ isZh ? rarityInfo(focusedItem.rarity).zh : rarityInfo(focusedItem.rarity).en }}
                  </span>
                  <span
                    v-if="focusedItem.isCurrency"
                    class="wb-rarity-pill"
                    style="color: var(--wb-gold-soft); background: var(--wb-gold-bg); border-color: var(--wb-gold-border);"
                  >
                    {{ isZh ? '通用交易货币' : 'Currency' }}
                  </span>
                  <span
                    v-if="typeof focusedItem.techLevel === 'number'"
                    class="wb-rarity-pill tabular-nums"
                    :style="
                      focusedItem.isAncientTech
                        ? { color: 'var(--wb-violet-soft)', background: 'var(--wb-violet-bg)', borderColor: 'var(--wb-violet-border)' }
                        : { color: 'var(--wb-sky-soft)', background: 'var(--wb-sky-bg)', borderColor: 'var(--wb-sky-border)' }
                    "
                  >
                    {{
                      focusedItem.isAncientTech
                        ? (isZh ? `古代科技 Lv.${focusedItem.techLevel} · 耗 ${focusedItem.techCost ?? 1} 点` : `Ancient Tech Lv.${focusedItem.techLevel} (${focusedItem.techCost ?? 1} pt)`)
                        : (isZh ? `科技树 Lv.${focusedItem.techLevel} · 耗 ${focusedItem.techCost ?? 1} 点` : `Tech Lv.${focusedItem.techLevel} (${focusedItem.techCost ?? 1} pt)`)
                    }}
                  </span>
                  <span
                    v-if="isItemTechUnlocked(focusedItem)"
                    class="wb-rarity-pill"
                    style="color: var(--wb-emerald-soft); background: var(--wb-emerald-bg); border-color: var(--wb-emerald-border); display: inline-flex; align-items: center; gap: 3px;"
                  >
                    <CheckCircle2 :size="11" />
                    {{ isZh ? '当前档已解锁' : 'Unlocked in Save' }}
                  </span>
                  <span
                    v-else-if="typeof focusedItem.techLevel === 'number' && player"
                    class="wb-rarity-pill tabular-nums"
                    :style="
                      player.level >= focusedItem.techLevel
                        ? { color: 'var(--wb-gold-soft)', background: 'var(--wb-gold-bg)', borderColor: 'var(--wb-gold-border)', display: 'inline-flex', alignItems: 'center', gap: '3px' }
                        : { color: 'var(--wb-muted)', background: 'var(--wb-surface-2)', borderColor: 'var(--wb-border)', display: 'inline-flex', alignItems: 'center', gap: '3px' }
                    "
                  >
                    <Lock :size="10" />
                    {{
                      player.level >= focusedItem.techLevel
                        ? (isZh ? '已达等级 · 科技树未点' : 'Eligible · Not Unlocked')
                        : (isZh ? `需人物 Lv.${focusedItem.techLevel}` : `Requires Lv.${focusedItem.techLevel}`)
                    }}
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
                  <span>{{ isZh ? '售价' : 'Price' }} <b style="color: var(--wb-gold-soft);">{{ focusedItem.price.toLocaleString() }}</b> G</span>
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
                <strong style="font-size: 12.5px; color: var(--wb-emerald-soft); display: inline-flex; align-items: center; gap: 5px;">
                  <Utensils :size="13" />
                  {{ isZh ? '饱食、SAN 与料理增益' : 'Nutrition, SAN & Buffs' }}
                </strong>
                <span v-if="focusedItem.buffDurationSec" class="wb-muted tabular-nums" style="font-size: 11.5px;">
                  {{ isZh ? '持续' : 'Duration' }} {{ formatDuration(focusedItem.buffDurationSec) }}
                </span>
              </div>
              <div class="wb-muted tabular-nums" style="display: flex; gap: 12px; flex-wrap: wrap; font-size: 12px; margin-top: 6px;">
                <span v-if="focusedItem.nutrition">{{ isZh ? '饱食度' : 'Nutrition' }} <b style="color: var(--wb-text-strong);">+{{ focusedItem.nutrition }}</b></span>
                <span v-if="focusedItem.sanity">SAN <b style="color: var(--wb-accent-soft);">+{{ focusedItem.sanity }}</b></span>
                <span v-if="focusedItem.healHp">{{ isZh ? '回复生命' : 'Heal HP' }} <b style="color: var(--wb-emerald-soft);">+{{ focusedItem.healHp }}</b></span>
              </div>
              <div v-if="focusedItem.buffEffects?.length" style="display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px;">
                <span v-for="(ef, i) in focusedItem.buffEffects" :key="i" class="wb-buff-chip">
                  <Sparkles :size="11" />
                  {{ formatBuffEffect(ef.type, ef.value) }}
                </span>
              </div>
            </div>

            <!-- 4. 商人购买渠道（精确列出具体聚落/商人名 + 货币与参考价） -->
            <div v-if="focusedExactShopOffers.length > 0 || (focusedItem.merchants?.length && !focusedItem.isCurrency)" class="wb-item-section-box">
              <div style="font-size: 12.5px; font-weight: 600; color: var(--wb-text); display: flex; align-items: center; gap: 6px; margin-bottom: 6px;">
                <Store :size="13" style="color: var(--wb-gold-soft);" />
                {{ isZh ? '商人直买渠道与报价' : 'Exact Merchant Shops & Prices' }}
              </div>
              <div v-if="focusedExactShopOffers.length > 0" style="display: flex; flex-direction: column; gap: 5px;">
                <div
                  v-for="off in focusedExactShopOffers"
                  :key="off.shopId"
                  style="display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 5px 8px; border-radius: 6px; background: var(--wb-surface-2); font-size: 12px;"
                >
                  <span style="color: var(--wb-text-soft);">{{ isZh ? off.titleZh : off.titleEn }}</span>
                  <span class="tabular-nums" style="color: var(--wb-gold-soft); font-weight: 600; flex-shrink: 0;">
                    <Coins :size="11" style="vertical-align: -1px; margin-right: 3px;" />
                    {{ off.price > 0 ? `${off.price.toLocaleString()} ${isZh ? off.currencyZh : off.currencyEn}` : (isZh ? '按基准价' : 'Base Price') }}
                  </span>
                </div>
              </div>
              <div v-else style="display: flex; gap: 6px; flex-wrap: wrap;">
                <span
                  v-for="m in focusedItem.merchants"
                  :key="m"
                  class="wb-pill-stat"
                  :style="{ color: MERCHANT_META[m]?.color ?? 'var(--wb-text)' }"
                >
                  <Coins :size="11" />
                  {{ isZh ? MERCHANT_META[m]?.zh : MERCHANT_META[m]?.en }}
                </span>
              </div>
            </div>

            <!-- 5. 合成配方 + 递归底层原料缺口计算器 -->
            <div v-if="focusedItem.recipes?.length" class="wb-item-section-box">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 8px;">
                <div style="font-size: 12.5px; font-weight: 600; color: var(--wb-text); display: flex; align-items: center; gap: 6px;">
                  <Hammer :size="13" style="color: var(--wb-accent-soft);" />
                  {{ isZh ? '合成配方与制作缺口计算' : 'Recipe & Craft Shortage Calculator' }}
                </div>
                <div style="display: inline-flex; align-items: center; gap: 5px; flex-wrap: wrap;">
                  <span class="wb-muted" style="font-size: 11px;">{{ isZh ? '制作数量' : 'Qty' }}</span>
                  <n-input-number
                    v-model:value="craftQty"
                    size="tiny"
                    :min="1"
                    :max="9999"
                    :show-button="false"
                    style="width: 64px;"
                  />
                  <button
                    v-for="preset in [1, 10, 50, 100]"
                    :key="preset"
                    type="button"
                    class="wb-layer-chip tabular-nums"
                    :class="{ 'is-active': craftQty === preset }"
                    style="padding: 1px 6px; font-size: 11px;"
                    @click="craftQty = preset"
                  >
                    ×{{ preset }}
                  </button>
                </div>
              </div>

              <div v-if="focusedItem.recipes.length > 1" style="display: flex; gap: 5px; flex-wrap: wrap; margin-bottom: 8px;">
                <button
                  v-for="(rec, rIdx) in focusedItem.recipes"
                  :key="rIdx"
                  type="button"
                  class="wb-layer-chip"
                  :class="{ 'is-active': craftRecipeIdx === rIdx }"
                  style="padding: 2px 8px; font-size: 11px;"
                  @click="craftRecipeIdx = rIdx"
                >
                  {{ isZh ? `配方 ${rIdx + 1} · ${rec.stationZh}` : `Recipe ${rIdx + 1} · ${rec.stationEn}` }}
                </button>
              </div>

              <div v-if="craftShortage" style="display: flex; flex-direction: column; gap: 10px;">
                <!-- 一级直接原料 -->
                <div class="wb-recipe-block">
                  <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; font-size: 11.5px; flex-wrap: wrap;">
                    <span class="wb-muted">
                      {{ isZh ? '设施：' : 'Station: ' }}
                      <b style="color: var(--wb-text-soft);">{{ isZh ? focusedItem.recipes[craftShortage.recipeIndex].stationZh : focusedItem.recipes[craftShortage.recipeIndex].stationEn }}</b>
                    </span>
                    <span class="tabular-nums" style="color: var(--wb-accent-soft); font-weight: 600;">
                      {{
                        isZh
                          ? `做 ${craftShortage.batches} 批 · 实产 ×${craftShortage.actualOutput.toLocaleString()}`
                          : `${craftShortage.batches} batch(es) · Yield ×${craftShortage.actualOutput.toLocaleString()}`
                      }}
                    </span>
                  </div>
                  <div style="display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px;">
                    <template v-for="mat in craftShortage.directMaterials" :key="mat.itemId">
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
                        <b class="tabular-nums" style="color: var(--wb-accent-soft);">×{{ mat.needed.toLocaleString() }}</b>
                        <span
                          v-if="inventoryIndex.hasAnyInventory"
                          class="tabular-nums"
                          style="font-size: 10.5px; font-weight: 600;"
                          :style="{ color: mat.deficit === 0 ? 'var(--wb-emerald-soft)' : 'var(--wb-gold-soft)' }"
                        >
                          {{
                            mat.deficit === 0
                              ? (isZh ? `✓ 库 ${formatCompactStock(mat.stock, 'zh')}` : `✓ ${formatCompactStock(mat.stock, 'en')}`)
                              : (isZh ? `差 ${mat.deficit.toLocaleString()}` : `-${mat.deficit.toLocaleString()}`)
                          }}
                        </span>
                      </button>
                      <span
                        v-else
                        class="wb-mat-chip"
                        style="cursor: default; opacity: 0.78;"
                      >
                        <span>{{ materialDisplayName(mat.itemId) }}</span>
                        <b class="tabular-nums" style="color: var(--wb-accent-soft);">×{{ mat.needed.toLocaleString() }}</b>
                      </span>
                    </template>
                  </div>
                </div>

                <!-- 二/三级递归底层基础原料与库存缺口 -->
                <div
                  v-if="craftShortage.rawMaterials.length > 0 && (craftShortage.directMaterials.some((d) => d.hasSubRecipe) || craftQty > 1)"
                  style="padding: 9px 10px; border-radius: 8px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); display: flex; flex-direction: column; gap: 7px;"
                >
                  <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
                    <span style="display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 600; color: var(--wb-text);">
                      <Calculator :size="12" style="color: var(--wb-accent-soft);" />
                      {{ isZh ? '递归展开底层基础原料' : 'Base Raw Materials Breakdown' }}
                      <span
                        v-if="inventoryIndex.hasAnyInventory"
                        class="tabular-nums"
                        style="font-size: 11px; font-weight: 600;"
                        :style="{ color: craftShortage.allRawSufficient ? 'var(--wb-emerald-soft)' : 'var(--wb-gold-soft)' }"
                      >
                        ·
                        {{
                          craftShortage.allRawSufficient
                            ? (isZh ? '箱子库存已全部充足' : 'All materials covered')
                            : (isZh ? `还缺 ${craftShortage.rawDeficitKinds} 种原料` : `${craftShortage.rawDeficitKinds} shortage(s)`)
                        }}
                      </span>
                    </span>
                    <button
                      v-if="inventoryIndex.hasAnyInventory && craftShortage.directMaterials.some((d) => d.hasSubRecipe)"
                      type="button"
                      class="wb-layer-chip"
                      :class="{ 'is-active': deductIntermediate }"
                      style="padding: 1px 7px; font-size: 10.5px;"
                      @click="deductIntermediate = !deductIntermediate"
                    >
                      {{
                        deductIntermediate
                          ? (isZh ? '已扣减箱内半成品' : 'Net of Intermediates')
                          : (isZh ? '从零全量展开' : 'Gross Raw Total')
                      }}
                    </button>
                  </div>

                  <div
                    v-if="deductIntermediate && craftShortage.usedIntermediateStock.length > 0"
                    class="wb-muted tabular-nums"
                    style="font-size: 11px;"
                  >
                    {{ isZh ? '已优先抵扣箱内现有半成品：' : 'Offset by existing intermediates: ' }}
                    {{ craftShortage.usedIntermediateStock.map((u) => `${materialDisplayName(u.itemId)} ×${u.used.toLocaleString()}`).join(' · ') }}
                  </div>

                  <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 5px;">
                    <button
                      v-for="rm in craftShortage.rawMaterials"
                      :key="rm.itemId"
                      type="button"
                      class="wb-list-item-interactive"
                      style="display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 5px 8px; text-align: left;"
                      @click="focusItemById(rm.itemId)"
                    >
                      <span style="display: inline-flex; align-items: center; gap: 5px; min-width: 0;">
                        <img
                          v-if="itemMap.get(rm.itemId)?.iconPath"
                          :src="itemMap.get(rm.itemId)!.iconPath"
                          alt=""
                          style="width: 16px; height: 16px; object-fit: contain; flex-shrink: 0;"
                        />
                        <span style="font-size: 12px; color: var(--wb-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                          {{ materialDisplayName(rm.itemId) }}
                        </span>
                      </span>
                      <span class="tabular-nums" style="font-size: 11.5px; flex-shrink: 0; display: inline-flex; align-items: center; gap: 5px;">
                        <span class="wb-muted">{{ isZh ? `需 ${rm.needed.toLocaleString()}` : `×${rm.needed.toLocaleString()}` }}</span>
                        <b
                          v-if="inventoryIndex.hasAnyInventory"
                          :style="{ color: rm.deficit === 0 ? 'var(--wb-emerald-soft)' : 'var(--wb-danger)' }"
                        >
                          {{ rm.deficit === 0 ? (isZh ? '✓ 够' : '✓ OK') : (isZh ? `缺 ${rm.deficit.toLocaleString()}` : `-${rm.deficit.toLocaleString()}`) }}
                        </b>
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- 6. 牧场产出帕鲁 -->
            <div v-if="focusedRanchPals.length > 0" class="wb-item-section-box">
              <div style="font-size: 12.5px; font-weight: 600; color: var(--wb-text); display: flex; align-items: center; gap: 6px; margin-bottom: 8px;">
                <Sparkles :size="13" style="color: var(--wb-emerald);" />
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
                  <strong style="font-size: 12px; color: var(--wb-text-strong);">{{ isZh ? sp.nameZh : sp.nameEn }}</strong>
                </button>
              </div>
            </div>

            <!-- 7. 常规击杀 / 捕获 / 解体掉落帕鲁（官方禁解体物品明确标注不可解体） -->
            <div v-if="focusedNormalDrops.length > 0" class="wb-item-section-box">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 8px; flex-wrap: wrap;">
                <strong style="font-size: 12.5px; color: var(--wb-text); display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                  <Flame :size="13" style="color: var(--wb-danger);" />
                  <span>
                    {{
                      focusedItemButcherBanned
                        ? (isZh ? `仅野外击杀 / 捕获掉落（共 ${focusedNormalDrops.length} 种）` : `Wild Kill / Capture Only (${focusedNormalDrops.length})`)
                        : (isZh ? `击杀 / 捕获 / 解体掉落帕鲁（共 ${focusedNormalDrops.length} 种 · 按产量排序）` : `Drop / Butcher Pals (${focusedNormalDrops.length} · Highest Yield First)`)
                    }}
                  </span>
                  <span v-if="focusedItemButcherBanned" class="wb-drop-nobutcher-tag">
                    {{ isZh ? '官方禁解体 · 切肉刀/解体流水线不掉' : 'No Butcher / Disassembly' }}
                  </span>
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
                    <strong style="font-size: 12.5px; color: var(--wb-text-strong);">{{ isZh ? row.sp.nameZh : row.sp.nameEn }}</strong>
                    <span class="wb-muted tabular-nums" style="font-size: 11px;">#{{ row.sp.zukanIndex }}</span>
                    <span v-if="row.levelScaled" class="wb-muted" style="font-size: 10.5px;">
                      {{ isZh ? '按野生等级 Lv.1–80 递增' : 'Scales Lv.1–80' }}
                    </span>
                  </button>
                  <div style="display: flex; align-items: center; gap: 8px; flex-shrink: 0;">
                    <span class="tabular-nums" style="font-size: 12px; font-weight: 600;" :style="{ color: row.rate >= 100 ? 'var(--wb-emerald)' : 'var(--wb-gold-soft)' }">
                      {{ formatQty(row.minQty, row.maxQty) }} · {{ row.rate >= 100 ? (isZh ? '必掉' : '100%') : `${row.rate}%` }}
                    </span>
                    <n-button
                      v-if="!row.noButcher"
                      size="tiny"
                      quaternary
                      type="info"
                      @click="emit('breed-target', row.sp.id)"
                    >
                      <template #icon><GitFork :size="11" /></template>
                      {{ isZh ? '配种' : 'Breed' }}
                    </n-button>
                  </div>
                </div>
              </div>
            </div>

            <!-- 8. 世界树 Lv.70+ / Lv.80 觉醒 / 头目追加掉落来源 -->
            <div v-if="focusedSpecialDrops.length > 0" class="wb-item-section-box">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                <strong style="font-size: 12px; color: var(--wb-text-soft); display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                  <span>{{ isZh ? `世界树 Lv.70+ / Lv.80 觉醒追加掉落 (${focusedSpecialDrops.length} 条)` : `World Tree 70+ / Lv.80 Endgame Drops (${focusedSpecialDrops.length})` }}</span>
                  <span v-if="focusedItemButcherBanned" class="wb-drop-nobutcher-tag">
                    {{ isZh ? '仅击杀/捕获 · 不可解体' : 'Kill/Capture Only · No Butcher' }}
                  </span>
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
                    <strong style="font-size: 12px; color: var(--wb-text-strong);">{{ isZh ? row.sp.nameZh : row.sp.nameEn }}</strong>
                    <n-tag size="tiny" :bordered="false" type="warning">{{ conditionLabel(row.condition) }}</n-tag>
                  </button>
                  <span class="tabular-nums" style="font-size: 11.5px; color: var(--wb-gold-soft); flex-shrink: 0;">
                    {{ formatQty(row.minQty, row.maxQty) }} · {{ row.rate >= 100 ? (isZh ? '必掉' : '100%') : `${row.rate}%` }}
                  </span>
                </div>
              </div>
            </div>

            <!-- 9. 作为原料可用于合成（反向用途） -->
            <div v-if="focusedUsedIn.length > 0" class="wb-item-section-box">
              <div style="font-size: 12px; font-weight: 600; color: var(--wb-text-soft); margin-bottom: 6px;">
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
