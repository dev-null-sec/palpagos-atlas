<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NEmpty, NModal, NSpin, NTag } from 'naive-ui';
import {
  ArrowLeft,
  Coins,
  ExternalLink,
  GitFork,
  Hammer,
  Package,
  Sparkles,
  Store,
  Utensils,
} from 'lucide-vue-next';
import type { GameDataBundle, PalSpecies } from '@/contracts/game-data';
import type { GuildSummary, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import {
  getCachedEncyclopediaExtra,
  isItemButcherBanned,
  loadEncyclopediaExtra,
  type EncyclopediaExtraBundle,
  type ItemCodexEntry,
  type MerchantSourceType,
} from '@/contracts/encyclopedia';
import { buildSpeciesLookup } from '@/workers/base-audit.core';
import { buildInventoryCountsMap, formatCompactStock } from '@/utils/save-inventory';
import PalAvatar from '@/components/PalAvatar.vue';
import PalElementIcons from '@/components/PalElementIcons.vue';

const props = defineProps<{
  show: boolean;
  itemId: string | null;
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  guild?: GuildSummary;
  serverWide?: boolean;
  gameData: GameDataBundle;
  lang: 'zh' | 'en';
  canStepBack?: boolean;
  backLabel?: string;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'step-back'): void;
  (e: 'open-item', itemId: string): void;
  (e: 'open-pal', speciesId: string): void;
  (e: 'breed-target', speciesId: string): void;
  (e: 'open-full-codex-item', itemId: string): void;
}>();

const isZh = computed(() => props.lang === 'zh');
const extraData = ref<EncyclopediaExtraBundle | null>(getCachedEncyclopediaExtra());
const extraLoading = ref(false);
const extraLoadFailed = ref(false);
const showSpecialSources = ref(false);

const speciesMap = computed(() => buildSpeciesLookup(props.gameData.species));
const inventoryIndex = computed(() =>
  buildInventoryCountsMap(props.save, props.player, props.guild, { unscoped: Boolean(props.serverWide) })
);

function materialDisplayName(itemId: string): string {
  const hit = itemMap.value.get(itemId);
  if (hit) return isZh.value ? hit.nameZh : hit.nameEn;
  return itemId;
}

const itemMap = computed(() => {
  const m = new Map<string, ItemCodexEntry>();
  for (const it of extraData.value?.items ?? []) {
    m.set(it.id, it);
    m.set(it.id.toLowerCase(), it);
  }
  return m;
});

const cachedItemId = ref<string | null>(props.itemId);
watch(
  () => props.itemId,
  (next) => {
    if (next) cachedItemId.value = next;
  }
);

const item = computed<ItemCodexEntry | null>(() => {
  const id = props.itemId ?? cachedItemId.value;
  if (!id) return null;
  return itemMap.value.get(id) ?? itemMap.value.get(id.toLowerCase()) ?? null;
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

interface PalDropSource {
  sp: PalSpecies;
  minQty: number;
  maxQty: number;
  rate: number;
  condition?: string;
  noButcher?: boolean;
  levelScaled?: boolean;
}

const itemButcherBanned = computed(() =>
  item.value ? (Boolean(item.value.noButcher) || isItemButcherBanned(item.value.id, extraData.value)) : false
);

const itemReverse = computed(() => {
  const normalDrops: PalDropSource[] = [];
  const specialDrops: PalDropSource[] = [];
  const ranchPals: PalSpecies[] = [];
  const usedIn: Array<{ product: ItemCodexEntry; count: number }> = [];
  const cur = item.value;
  const ex = extraData.value;
  if (!cur || !ex) return { normalDrops, specialDrops, ranchPals, usedIn };

  for (const [spId, info] of Object.entries(ex.palExtra)) {
    const sp = speciesMap.value.get(spId);
    if (!sp) continue;
    if (info.levelTiers && info.levelTiers.length > 0) {
      let found = false;
      let minQty = Number.POSITIVE_INFINITY;
      let maxQty = 0;
      let maxRate = 0;
      let noButcher = isItemButcherBanned(cur.id, ex);
      for (const tier of info.levelTiers) {
        for (const d of tier.drops) {
          if (d.itemId !== cur.id) continue;
          found = true;
          minQty = Math.min(minQty, d.minQty);
          maxQty = Math.max(maxQty, d.maxQty);
          maxRate = Math.max(maxRate, d.rate);
          if (d.noButcher) noButcher = true;
        }
      }
      if (found) {
        normalDrops.push({ sp, minQty, maxQty, rate: maxRate, noButcher, levelScaled: true });
      }
    } else {
      for (const d of info.drops ?? []) {
        if (d.itemId === cur.id) {
          normalDrops.push({
            sp,
            minQty: d.minQty,
            maxQty: d.maxQty,
            rate: d.rate,
            noButcher: Boolean(d.noButcher) || isItemButcherBanned(cur.id, ex),
          });
        }
      }
    }
    for (const d of info.specialDrops ?? []) {
      if (d.itemId === cur.id) {
        specialDrops.push({
          sp,
          minQty: d.minQty,
          maxQty: d.maxQty,
          rate: d.rate,
          condition: d.condition,
          noButcher: Boolean(d.noButcher) || isItemButcherBanned(cur.id, ex),
        });
      }
    }
    if ((info.ranchDrops ?? []).includes(cur.id)) {
      ranchPals.push(sp);
    }
  }
  const expectedYield = (d: PalDropSource) => ((d.minQty + d.maxQty) / 2) * (d.rate / 100);
  normalDrops.sort((a, b) => expectedYield(b) - expectedYield(a) || b.rate - a.rate || b.maxQty - a.maxQty);
  specialDrops.sort((a, b) => expectedYield(b) - expectedYield(a) || b.rate - a.rate || b.maxQty - a.maxQty);

  for (const prod of ex.items) {
    if (!prod.recipes?.length) continue;
    for (const rec of prod.recipes) {
      const mat = rec.materials.find((m) => m.itemId === cur.id);
      if (mat) {
        usedIn.push({ product: prod, count: mat.count });
        break;
      }
    }
  }
  return { normalDrops, specialDrops, ranchPals, usedIn };
});

async function loadExtraNow() {
  extraLoading.value = true;
  extraLoadFailed.value = false;
  try {
    const loaded = await loadEncyclopediaExtra();
    extraData.value = loaded;
    if (!loaded) extraLoadFailed.value = true;
  } catch {
    extraLoadFailed.value = true;
  } finally {
    extraLoading.value = false;
  }
}

watch(
  [() => props.show, () => props.itemId],
  async ([open]) => {
    if (!open) return;
    showSpecialSources.value = false;
    if (!extraData.value) {
      await loadExtraNow();
    }
  },
  { immediate: true }
);

function rarityInfo(r: number) {
  return RARITY_META[r] ?? RARITY_META[0]!;
}

function itemStock(id: string): number {
  return inventoryIndex.value.getCount(id);
}

function formatQty(minQty: number, maxQty: number): string {
  return minQty === maxQty ? `×${minQty}` : `${minQty}–${maxQty}`;
}

function formatDuration(sec: number): string {
  if (sec < 60) {
    return isZh.value ? `${sec} 秒` : `${sec}s`;
  }
  const m = Math.round(sec / 60);
  return isZh.value ? `${m} 分钟` : `${m} min`;
}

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
  const meta = map[type];
  if (!meta) return `${type} ${value > 0 ? `+${value}` : value}`;
  const label = isZh.value ? meta.zh : meta.en;
  if (type === 'FullStomachKeep' || type === 'LeanBackAndKnockbackInvalid') return label;
  const sign = value > 0 ? '+' : '';
  return `${label} ${sign}${value}${meta.suffix ?? ''}`;
}

function conditionLabel(cond?: string): string {
  if (cond === 'awakening') return isZh.value ? '世界树 Lv.80 觉醒' : 'World Tree Lv.80';
  if (cond === 'world_tree_70') return isZh.value ? '世界树 Lv.70+' : 'World Tree 70+';
  return isZh.value ? 'α 头目专属' : 'Alpha';
}
</script>

<template>
  <n-modal
    v-if="show"
    :show="show"
    preset="card"
    transform-origin="center"
    :bordered="false"
    style="width: min(720px, 95vw); background: var(--wb-surface); border: 1px solid var(--wb-border-strong);"
    @update:show="(v) => { if (!v) emit('close'); }"
  >
    <template #header>
      <div v-if="item" style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
        <n-button
          v-if="canStepBack"
          size="tiny"
          secondary
          @click="emit('step-back')"
        >
          <template #icon><ArrowLeft :size="12" /></template>
          {{ backLabel || (isZh ? '返回上一项' : 'Back') }}
        </n-button>
        <div
          class="wb-item-icon-box"
          :style="{ borderColor: rarityInfo(item.rarity).border, background: rarityInfo(item.rarity).bg, width: '38px', height: '38px' }"
        >
          <img v-if="item.iconPath" :src="item.iconPath" alt="" style="width: 30px; height: 30px; object-fit: contain;" />
          <Package v-else :size="20" :style="{ color: rarityInfo(item.rarity).color }" />
        </div>
        <div style="min-width: 0;">
          <div style="display: flex; align-items: center; gap: 7px; flex-wrap: wrap;">
            <strong style="font-size: 16px; color: var(--wb-text-strong);">{{ isZh ? item.nameZh : item.nameEn }}</strong>
            <span
              class="wb-rarity-pill"
              :style="{ color: rarityInfo(item.rarity).color, background: rarityInfo(item.rarity).bg, borderColor: rarityInfo(item.rarity).border }"
            >
              {{ isZh ? rarityInfo(item.rarity).zh : rarityInfo(item.rarity).en }}
            </span>
            <span
              v-if="inventoryIndex.hasAnyInventory"
              class="wb-inline-stock tabular-nums"
              :class="{ 'is-empty': itemStock(item.id) === 0 }"
              style="padding: 1px 7px; font-size: 11.5px;"
            >
              {{
                itemStock(item.id) > 0
                  ? (isZh ? `存档现有 ${itemStock(item.id).toLocaleString()}` : `In Save: ${itemStock(item.id).toLocaleString()}`)
                  : (isZh ? '存档暂缺' : 'Not in save')
              }}
            </span>
          </div>
          <div class="wb-muted tabular-nums" style="font-size: 11.5px; margin-top: 2px;">
            <template v-if="isZh">{{ item.nameEn }} · </template>
            {{ isZh ? '售价' : 'Price' }} {{ item.price.toLocaleString() }} G ·
            {{ isZh ? '负重' : 'Wt' }} {{ item.weight }} ·
            {{ isZh ? '堆叠' : 'Stack' }} {{ item.stack }}
          </div>
        </div>
      </div>
      <div v-else style="display: flex; align-items: center; gap: 8px;">
        <n-button v-if="canStepBack" size="tiny" secondary @click="emit('step-back')">
          <template #icon><ArrowLeft :size="12" /></template>
          {{ backLabel || (isZh ? '返回上一项' : 'Back') }}
        </n-button>
        <strong style="font-size: 15px; color: var(--wb-text-strong);">{{ isZh ? '物品快速预览' : 'Item Quick Preview' }}</strong>
      </div>
    </template>

    <div
      v-if="item"
      style="display: flex; flex-direction: column; gap: 12px; max-height: 74vh; overflow-y: auto; padding-right: 2px;"
    >
      <div v-if="isZh ? item.descZh : item.descEn" class="wb-muted" style="font-size: 12.5px; line-height: 1.55;">
        {{ isZh ? item.descZh : (item.descEn || item.descZh) }}
      </div>

      <!-- 装备数值 -->
      <div
        v-if="item.atk || item.def || item.hp || item.shield || item.durability"
        class="wb-item-stat-strip"
      >
        <span v-if="item.atk">{{ isZh ? '攻击' : 'ATK' }} <b class="tabular-nums">{{ item.atk }}</b></span>
        <span v-if="item.def">{{ isZh ? '防御' : 'DEF' }} <b class="tabular-nums">{{ item.def }}</b></span>
        <span v-if="item.hp">{{ isZh ? '生命' : 'HP' }} <b class="tabular-nums">+{{ item.hp }}</b></span>
        <span v-if="item.shield">{{ isZh ? '护盾' : 'Shield' }} <b class="tabular-nums">{{ item.shield }}</b></span>
        <span v-if="item.durability">{{ isZh ? '耐久' : 'Durability' }} <b class="tabular-nums">{{ item.durability }}</b></span>
      </div>

      <!-- 料理与增益 -->
      <div
        v-if="item.nutrition || item.sanity || item.healHp || item.buffEffects?.length"
        class="wb-item-section-box is-food"
      >
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
          <strong style="font-size: 12.5px; color: var(--wb-emerald-soft); display: inline-flex; align-items: center; gap: 5px;">
            <Utensils :size="13" />
            {{ isZh ? '饱食、SAN 与料理增益' : 'Nutrition, SAN & Buffs' }}
          </strong>
          <span v-if="item.buffDurationSec" class="wb-muted tabular-nums" style="font-size: 11.5px;">
            {{ isZh ? '持续' : 'Duration' }} {{ formatDuration(item.buffDurationSec) }}
          </span>
        </div>
        <div class="wb-muted tabular-nums" style="display: flex; gap: 12px; flex-wrap: wrap; font-size: 12px; margin-top: 6px;">
          <span v-if="item.nutrition">{{ isZh ? '饱食度' : 'Nutrition' }} <b style="color: var(--wb-text-strong);">+{{ item.nutrition }}</b></span>
          <span v-if="item.sanity">SAN <b style="color: var(--wb-accent-soft);">+{{ item.sanity }}</b></span>
          <span v-if="item.healHp">{{ isZh ? '回复生命' : 'Heal HP' }} <b style="color: var(--wb-emerald-soft);">+{{ item.healHp }}</b></span>
        </div>
        <div v-if="item.buffEffects?.length" style="display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px;">
          <span v-for="(ef, i) in item.buffEffects" :key="i" class="wb-buff-chip">
            <Sparkles :size="11" />
            {{ formatBuffEffect(ef.type, ef.value) }}
          </span>
        </div>
      </div>

      <!-- 商人直买 -->
      <div v-if="item.merchants?.length" class="wb-item-section-box">
        <div style="font-size: 12.5px; font-weight: 600; color: var(--wb-text); display: flex; align-items: center; gap: 6px; margin-bottom: 6px;">
          <Store :size="13" style="color: var(--wb-gold-soft);" />
          {{ isZh ? '商人直买渠道' : 'Available from Merchants' }}
        </div>
        <div style="display: flex; gap: 6px; flex-wrap: wrap;">
          <span
            v-for="m in item.merchants"
            :key="m"
            class="wb-pill-stat"
            :style="{ color: MERCHANT_META[m]?.color ?? 'var(--wb-text)' }"
          >
            <Coins :size="11" />
            {{ isZh ? MERCHANT_META[m]?.zh : MERCHANT_META[m]?.en }}
          </span>
        </div>
      </div>

      <!-- 合成配方 -->
      <div v-if="item.recipes?.length" class="wb-item-section-box">
        <div style="font-size: 12.5px; font-weight: 600; color: var(--wb-text); display: flex; align-items: center; gap: 6px; margin-bottom: 8px;">
          <Hammer :size="13" style="color: var(--wb-accent-soft);" />
          {{ isZh ? '合成配方（点原料原地继续查）' : 'Crafting Recipes (Click ingredient to drill down)' }}
        </div>
        <div style="display: flex; flex-direction: column; gap: 8px;">
          <div v-for="(rec, rIdx) in item.recipes" :key="rIdx" class="wb-recipe-block">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; font-size: 11.5px;">
              <span class="wb-muted">{{ isZh ? '设施：' : 'Station: ' }}<b style="color: var(--wb-text-soft);">{{ isZh ? rec.stationZh : rec.stationEn }}</b></span>
              <span class="tabular-nums" style="color: var(--wb-accent-soft); font-weight: 600;">{{ isZh ? `产出 ×${rec.count}` : `Yield ×${rec.count}` }}</span>
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px;">
              <template v-for="mat in rec.materials" :key="mat.itemId">
                <button
                  v-if="itemMap.get(mat.itemId)"
                  type="button"
                  class="wb-mat-chip"
                  @click="emit('open-item', mat.itemId)"
                >
                  <img
                    v-if="itemMap.get(mat.itemId)?.iconPath"
                    :src="itemMap.get(mat.itemId)!.iconPath"
                    alt=""
                    style="width: 16px; height: 16px; object-fit: contain; flex-shrink: 0;"
                  />
                  <span>{{ materialDisplayName(mat.itemId) }}</span>
                  <b class="tabular-nums" style="color: var(--wb-accent-soft);">×{{ mat.count }}</b>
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
                  <b class="tabular-nums" style="color: var(--wb-accent-soft);">×{{ mat.count }}</b>
                  <span v-if="itemStock(mat.itemId) > 0" class="wb-inline-stock tabular-nums">
                    {{ isZh ? `库 ${formatCompactStock(itemStock(mat.itemId), 'zh')}` : `×${formatCompactStock(itemStock(mat.itemId), 'en')}` }}
                  </span>
                </span>
              </template>
            </div>
          </div>
        </div>
      </div>

      <!-- 牧场产出帕鲁 -->
      <div v-if="itemReverse.ranchPals.length > 0" class="wb-item-section-box">
        <div style="font-size: 12.5px; font-weight: 600; color: var(--wb-text); display: flex; align-items: center; gap: 6px; margin-bottom: 8px;">
          <Sparkles :size="13" style="color: var(--wb-emerald);" />
          {{ isZh ? `家畜牧场产出帕鲁 (${itemReverse.ranchPals.length} 种)` : `Ranch Producing Pals (${itemReverse.ranchPals.length})` }}
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 6px;">
          <button
            v-for="sp in itemReverse.ranchPals"
            :key="sp.id"
            type="button"
            class="wb-item-drop-pal-chip"
            @click="emit('open-pal', sp.id)"
          >
            <PalAvatar :species="sp" :species-id="sp.id" :size="24" :lang="lang" />
            <PalElementIcons :elements="sp.elements" :size="11" :gap="1" :lang="lang" />
            <span>{{ isZh ? sp.nameZh : sp.nameEn }}</span>
          </button>
        </div>
      </div>

      <!-- 击杀 / 解体掉落帕鲁（官方禁解体物品明确防误导） -->
      <div v-if="itemReverse.normalDrops.length > 0" class="wb-item-section-box">
        <div style="font-size: 12.5px; font-weight: 600; color: var(--wb-text); margin-bottom: 8px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
          <span>
            {{
              itemButcherBanned
                ? (isZh ? `仅野外击杀 / 捕获掉落（共 ${itemReverse.normalDrops.length} 种）` : `Wild Kill / Capture Only (${itemReverse.normalDrops.length})`)
                : (isZh ? `击杀 / 捕获 / 解体掉落帕鲁（共 ${itemReverse.normalDrops.length} 种 · 按产量排序）` : `Drop / Butcher Pals (${itemReverse.normalDrops.length})`)
            }}
          </span>
          <span v-if="itemButcherBanned" class="wb-drop-nobutcher-tag">
            {{ isZh ? '官方禁解体 · 切肉刀/解体流水线不掉' : 'No Butcher / Disassembly' }}
          </span>
        </div>
        <div style="display: flex; flex-direction: column; gap: 5px; max-height: 220px; overflow-y: auto;">
          <div
            v-for="(row, i) in itemReverse.normalDrops.slice(0, 24)"
            :key="`${row.sp.id}-${i}`"
            class="wb-drop-pal-row"
          >
            <button type="button" class="wb-drop-pal-main" @click="emit('open-pal', row.sp.id)">
              <PalAvatar :species="row.sp" :species-id="row.sp.id" :size="24" :lang="lang" />
              <PalElementIcons :elements="row.sp.elements" :size="11" :gap="1" :lang="lang" />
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

      <!-- 特殊掉落 -->
      <div v-if="itemReverse.specialDrops.length > 0" class="wb-item-section-box">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
          <strong style="font-size: 12px; color: var(--wb-text-soft); display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap;">
            <span>{{ isZh ? `世界树 Lv.70+ / Lv.80 觉醒追加掉落 (${itemReverse.specialDrops.length} 条)` : `World Tree 70+ / Lv.80 Endgame Drops (${itemReverse.specialDrops.length})` }}</span>
            <span v-if="itemButcherBanned" class="wb-drop-nobutcher-tag">
              {{ isZh ? '仅击杀/捕获 · 不可解体' : 'Kill/Capture Only · No Butcher' }}
            </span>
          </strong>
          <n-button size="tiny" quaternary type="info" @click="showSpecialSources = !showSpecialSources">
            {{ showSpecialSources ? (isZh ? '收起' : 'Hide') : (isZh ? '展开' : 'Show') }}
          </n-button>
        </div>
        <div v-if="showSpecialSources" style="display: flex; flex-direction: column; gap: 5px; margin-top: 8px; max-height: 180px; overflow-y: auto;">
          <div
            v-for="(row, i) in itemReverse.specialDrops.slice(0, 20)"
            :key="`${row.sp.id}-${i}`"
            class="wb-drop-pal-row"
          >
            <button type="button" class="wb-drop-pal-main" @click="emit('open-pal', row.sp.id)">
              <PalAvatar :species="row.sp" :species-id="row.sp.id" :size="22" :lang="lang" />
              <strong style="font-size: 12px; color: var(--wb-text-strong);">{{ isZh ? row.sp.nameZh : row.sp.nameEn }}</strong>
              <n-tag size="tiny" :bordered="false" type="warning">{{ conditionLabel(row.condition) }}</n-tag>
            </button>
            <span class="tabular-nums" style="font-size: 11.5px; color: var(--wb-gold-soft); flex-shrink: 0;">
              {{ formatQty(row.minQty, row.maxQty) }} · {{ row.rate >= 100 ? (isZh ? '必掉' : '100%') : `${row.rate}%` }}
            </span>
          </div>
        </div>
      </div>

      <!-- 反向用途 -->
      <div v-if="itemReverse.usedIn.length > 0" class="wb-item-section-box">
        <div style="font-size: 12px; font-weight: 600; color: var(--wb-text-soft); margin-bottom: 6px;">
          {{ isZh ? `可作为原料用于合成（共 ${itemReverse.usedIn.length} 项）` : `Used to Craft (${itemReverse.usedIn.length} recipes)` }}
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 6px;">
          <button
            v-for="u in itemReverse.usedIn.slice(0, 16)"
            :key="u.product.id"
            type="button"
            class="wb-mat-chip"
            @click="emit('open-item', u.product.id)"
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

      <!-- 底部动作栏 -->
      <div
        style="display: flex; justify-content: flex-end; align-items: center; gap: 8px; padding-top: 8px; border-top: 1px solid var(--wb-border);"
      >
        <n-button size="small" quaternary @click="emit('open-full-codex-item', item.id)">
          <template #icon><ExternalLink :size="12" /></template>
          {{ isZh ? '在物品图鉴完整打开' : 'Open in Item Codex' }}
        </n-button>
      </div>
    </div>
    <div v-else-if="extraLoading" style="padding: 36px 12px; display: flex; flex-direction: column; align-items: center; gap: 10px;">
      <n-spin size="medium" />
      <span class="wb-muted" style="font-size: 12px;">{{ isZh ? '正在载入 1.1 物品与配方数据…' : 'Loading 1.1 item & recipe data…' }}</span>
    </div>
    <div v-else-if="extraLoadFailed" style="padding: 24px 12px;">
      <n-empty
        :description="
          isZh
            ? '物品与配方数据加载失败，请检查网络连接后重试。'
            : 'Failed to load item & recipe catalog. Check your connection and retry.'
        "
      >
        <template #extra>
          <div style="display: flex; gap: 8px; justify-content: center;">
            <n-button size="small" type="primary" secondary @click="loadExtraNow">
              {{ isZh ? '重试加载' : 'Retry' }}
            </n-button>
            <n-button size="small" quaternary @click="emit('close')">
              {{ isZh ? '关闭' : 'Close' }}
            </n-button>
          </div>
        </template>
      </n-empty>
    </div>
    <div v-else style="padding: 24px 12px;">
      <n-empty
        :description="
          isZh
            ? `未在 1.1 物品库中找到「${itemId ?? cachedItemId ?? '?'}」（可能为 Mod 物品或隐藏条目）。`
            : `Item '${itemId ?? cachedItemId ?? '?'}' not found in vanilla 1.1 catalog.`
        "
      >
        <template #extra>
          <n-button size="small" secondary @click="emit('close')">
            {{ isZh ? '关闭预览' : 'Close' }}
          </n-button>
        </template>
      </n-empty>
    </div>
  </n-modal>
</template>
