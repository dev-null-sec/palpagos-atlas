<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton } from 'naive-ui';
import { Ban, Layers, Scissors, Swords } from 'lucide-vue-next';
import {
  isItemButcherBanned,
  type ItemCodexEntry,
  type PalDropEntry,
  type PalDropLevelTier,
  type PalExtraInfo,
} from '@/contracts/encyclopedia';

const props = defineProps<{
  palExtra?: PalExtraInfo | null;
  itemMap: Map<string, ItemCodexEntry>;
  speciesKey?: string;
  hintZh?: string;
  hintEn?: string;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'open-item', itemId: string): void;
}>();

const isZh = computed(() => props.lang === 'zh');
const showSpecialDrops = ref(false);
const showLevelTiers = ref(true);

watch(
  () => props.speciesKey,
  () => {
    showSpecialDrops.value = false;
    showLevelTiers.value = true;
  }
);

const hasAnyContent = computed(() => {
  const ex = props.palExtra;
  if (!ex) return false;
  return (
    (ex.drops?.length ?? 0) > 0 ||
    (ex.levelTiers?.length ?? 0) > 0 ||
    (ex.ranchDrops?.length ?? 0) > 0 ||
    (ex.specialDrops?.length ?? 0) > 0
  );
});

function isDropNoButcher(d: PalDropEntry): boolean {
  return Boolean(d.noButcher) || isItemButcherBanned(d.itemId);
}

const baseDrops = computed(() => props.palExtra?.drops ?? []);
const hasNonButcherBaseDrop = computed(() => baseDrops.value.some((d) => isDropNoButcher(d)));
const butcherableBaseDrops = computed(() => baseDrops.value.filter((d) => !isDropNoButcher(d)));
const excludedButcherItemNames = computed(() =>
  baseDrops.value
    .filter((d) => isDropNoButcher(d))
    .map((d) => itemLabel(d.itemId))
);

const levelTiers = computed<PalDropLevelTier[]>(() => props.palExtra?.levelTiers ?? []);

// 若分档表的每一档物品列一致（如旺财：金币 / 汪汪币 / 修炼之书），用紧凑矩阵表展示，比扁平标签清晰十倍
const levelTierColumns = computed(() => {
  const tiers = levelTiers.value;
  if (tiers.length === 0) return [];
  const orderedIds: string[] = [];
  const seen = new Set<string>();
  for (const t of tiers) {
    for (const d of t.drops) {
      if (!seen.has(d.itemId)) {
        seen.add(d.itemId);
        orderedIds.push(d.itemId);
      }
    }
  }
  if (orderedIds.length === 0 || orderedIds.length > 4) return [];
  return orderedIds.map((id) => ({
    itemId: id,
    noButcher: isItemButcherBanned(id) || tiers.some((t) => t.drops.some((d) => d.itemId === id && d.noButcher)),
  }));
});

function findTierDrop(tier: PalDropLevelTier, itemId: string): PalDropEntry | undefined {
  return tier.drops.find((d) => d.itemId === itemId);
}

function formatTierRange(tier: PalDropLevelTier): string {
  if (!tier.maxLevel || tier.maxLevel <= tier.minLevel) {
    return `Lv.${tier.minLevel}`;
  }
  return `Lv.${tier.minLevel}–${tier.maxLevel}`;
}

interface SpecialDropGroup {
  key: 'alpha' | 'world_tree_70' | 'awakening';
  titleZh: string;
  titleEn: string;
  noteZh: string;
  noteEn: string;
  drops: PalDropEntry[];
}

const specialDropGroups = computed<SpecialDropGroup[]>(() => {
  const list = props.palExtra?.specialDrops ?? [];
  if (list.length === 0) return [];
  const byCond: Record<'alpha' | 'world_tree_70' | 'awakening', PalDropEntry[]> = {
    alpha: [],
    world_tree_70: [],
    awakening: [],
  };
  for (const d of list) {
    const k = d.condition ?? 'world_tree_70';
    byCond[k].push(d);
  }
  const out: SpecialDropGroup[] = [];
  if (byCond.alpha.length > 0) {
    out.push({
      key: 'alpha',
      titleZh: 'α 头目专属追加',
      titleEn: 'Alpha Boss Bonus',
      noteZh: '击杀或解体 α 头目生效',
      noteEn: 'Kill or butcher Alpha',
      drops: byCond.alpha,
    });
  }
  if (byCond.world_tree_70.length > 0) {
    out.push({
      key: 'world_tree_70',
      titleZh: '世界树 Lv.70+ 野生追加',
      titleEn: 'World Tree Lv.70+ Wild Bonus',
      noteZh: '仅野外击杀/捕获，辉石与遗物不可解体',
      noteEn: 'Wild kill/capture only; Gems & Relics non-butcherable',
      drops: byCond.world_tree_70,
    });
  }
  if (byCond.awakening.length > 0) {
    out.push({
      key: 'awakening',
      titleZh: '世界树 Lv.80 高阶/觉醒追加',
      titleEn: 'World Tree Lv.80 Endgame Bonus',
      noteZh: '仅野外击杀/捕获，辉石与遗物不可解体',
      noteEn: 'Wild kill/capture only; Gems & Relics non-butcherable',
      drops: byCond.awakening,
    });
  }
  return out;
});

const specialDropsSummaryLabel = computed(() => {
  const groups = specialDropGroups.value;
  if (groups.length === 0) return '';
  if (isZh.value) {
    const names = groups.map((g) =>
      g.key === 'alpha' ? 'α 头目' : g.key === 'world_tree_70' ? '世界树 Lv.70+' : '世界树 Lv.80 觉醒'
    );
    return `${names.join(' / ')} 追加掉落（${groups.length} 组）`;
  }
  const names = groups.map((g) =>
    g.key === 'alpha' ? 'Alpha' : g.key === 'world_tree_70' ? 'World Tree 70+' : 'World Tree 80'
  );
  return `${names.join(' / ')} Bonus Drops (${groups.length} groups)`;
});

function itemLabel(itemId: string): string {
  const it = props.itemMap.get(itemId);
  if (!it) return itemId;
  return isZh.value ? it.nameZh : it.nameEn;
}

function formatQty(minQty: number, maxQty: number): string {
  return minQty === maxQty ? `×${minQty}` : `${minQty}–${maxQty}`;
}

function formatRate(rate: number): string {
  if (rate >= 100) return isZh.value ? '必掉' : '100%';
  return `${rate}%`;
}
</script>

<template>
  <div v-if="hasAnyContent && palExtra" class="wb-drops-panel">
    <div class="wb-drops-panel-head">
      <strong style="font-size: 12.5px; color: var(--wb-text);">
        {{ isZh ? '掉落与产出' : 'Drops & Yields' }}
      </strong>
      <span class="wb-muted" style="font-size: 11px;">
        {{ isZh ? (hintZh ?? '点击物品直查用途、配方与全部产宠') : (hintEn ?? 'Click any item for recipes & all sources') }}
      </span>
    </div>

    <!-- 1. 常规掉落：若含官方禁解体物品（如旺财的汪汪币），拆为「野外击杀/捕获」与「解体流水线」两行彻底防误导 -->
    <template v-if="baseDrops.length > 0">
      <template v-if="hasNonButcherBaseDrop">
        <div class="wb-drops-row">
          <div class="wb-drops-row-label is-kill">
            <Swords :size="12" />
            <span>{{ isZh ? (levelTiers.length > 0 ? '野外击杀 / 捕获（基础 Lv.1–9）' : '野外击杀 / 捕获掉落') : (levelTiers.length > 0 ? 'Wild Kill / Capture (Base Lv.1–9)' : 'Wild Kill / Capture') }}</span>
          </div>
          <div class="wb-drops-chips">
            <button
              v-for="(d, idx) in baseDrops"
              :key="`kill-${d.itemId}-${idx}`"
              type="button"
              class="wb-mat-chip"
              @click="emit('open-item', d.itemId)"
            >
              <img
                v-if="itemMap.get(d.itemId)?.iconPath"
                :src="itemMap.get(d.itemId)!.iconPath"
                alt=""
                style="width: 16px; height: 16px; object-fit: contain; flex-shrink: 0;"
              />
              <span>{{ itemLabel(d.itemId) }}</span>
              <b class="tabular-nums" :style="{ color: d.rate >= 100 ? 'var(--wb-emerald)' : 'var(--wb-gold-soft)' }">
                {{ formatQty(d.minQty, d.maxQty) }} · {{ formatRate(d.rate) }}
              </b>
              <span
                v-if="isDropNoButcher(d)"
                class="wb-drop-nobutcher-tag"
                :title="isZh ? '官方禁解体清单（ExceptMeatCutItemList）：切肉刀与帕鲁解体流水线均不会掉落' : 'Excluded from Butcher / Disassembly Conveyor by game rules'"
              >
                <Ban :size="9" />
                <span>{{ isZh ? '不可解体' : 'No Butcher' }}</span>
              </span>
            </button>
          </div>
        </div>

        <div class="wb-drops-row wb-drops-divider">
          <div class="wb-drops-row-label is-butcher">
            <Scissors :size="12" />
            <span>{{ isZh ? '切肉刀 / 解体流水线产出' : 'Butcher / Disassembly Conveyor' }}</span>
            <span class="wb-drop-nobutcher-note">
              {{
                isZh
                  ? `不掉${excludedButcherItemNames.join('、')}（官方禁解体）`
                  : `Excludes ${excludedButcherItemNames.join(', ')}`
              }}
            </span>
          </div>
          <div v-if="butcherableBaseDrops.length > 0" class="wb-drops-chips">
            <button
              v-for="(d, idx) in butcherableBaseDrops"
              :key="`butcher-${d.itemId}-${idx}`"
              type="button"
              class="wb-mat-chip"
              @click="emit('open-item', d.itemId)"
            >
              <img
                v-if="itemMap.get(d.itemId)?.iconPath"
                :src="itemMap.get(d.itemId)!.iconPath"
                alt=""
                style="width: 16px; height: 16px; object-fit: contain; flex-shrink: 0;"
              />
              <span>{{ itemLabel(d.itemId) }}</span>
              <b class="tabular-nums" :style="{ color: d.rate >= 100 ? 'var(--wb-emerald)' : 'var(--wb-gold-soft)' }">
                {{ formatQty(d.minQty, d.maxQty) }} · {{ formatRate(d.rate) }}
              </b>
            </button>
          </div>
          <span v-else class="wb-muted" style="font-size: 11.5px;">
            {{ isZh ? '无解体产出' : 'No butcher drops' }}
          </span>
        </div>
      </template>

      <div v-else class="wb-drops-row">
        <div class="wb-drops-row-label is-both">
          <Scissors :size="12" />
          <span>{{ isZh ? '击杀 / 捕获 / 解体通用掉落' : 'Kill, Capture & Butcher Drops' }}</span>
        </div>
        <div class="wb-drops-chips">
          <button
            v-for="(d, idx) in baseDrops"
            :key="`base-${d.itemId}-${idx}`"
            type="button"
            class="wb-mat-chip"
            @click="emit('open-item', d.itemId)"
          >
            <img
              v-if="itemMap.get(d.itemId)?.iconPath"
              :src="itemMap.get(d.itemId)!.iconPath"
              alt=""
              style="width: 16px; height: 16px; object-fit: contain; flex-shrink: 0;"
            />
            <span>{{ itemLabel(d.itemId) }}</span>
            <b class="tabular-nums" :style="{ color: d.rate >= 100 ? 'var(--wb-emerald)' : 'var(--wb-gold-soft)' }">
              {{ formatQty(d.minQty, d.maxQty) }} · {{ formatRate(d.rate) }}
            </b>
          </button>
        </div>
      </div>
    </template>

    <!-- 2. 野生等级分档掉落表（如旺财 Lv.1~80 共 9 档，告别 19 条重复 [头目] 浆糊） -->
    <div v-if="levelTiers.length > 0" class="wb-drops-divider">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
        <div class="wb-drops-row-label is-tier">
          <Layers :size="12" />
          <span>{{ isZh ? `按野生等级分档掉落（共 ${levelTiers.length} 档 · 等级越高越肥）` : `Wild Level-Scaled Drops (${levelTiers.length} tiers)` }}</span>
        </div>
        <n-button size="tiny" quaternary type="info" @click="showLevelTiers = !showLevelTiers">
          {{ showLevelTiers ? (isZh ? '收起' : 'Hide') : (isZh ? '展开' : 'Show') }}
        </n-button>
      </div>

      <div v-if="showLevelTiers && levelTierColumns.length > 0" class="wb-drop-tier-table-wrap">
        <table class="wb-drop-tier-table tabular-nums">
          <thead>
            <tr>
              <th>{{ isZh ? '野生等级' : 'Wild Lv.' }}</th>
              <th v-for="col in levelTierColumns" :key="col.itemId">
                <button type="button" class="wb-drop-col-btn" @click="emit('open-item', col.itemId)">
                  <img
                    v-if="itemMap.get(col.itemId)?.iconPath"
                    :src="itemMap.get(col.itemId)!.iconPath"
                    alt=""
                    style="width: 14px; height: 14px; object-fit: contain;"
                  />
                  <span>{{ itemLabel(col.itemId) }}</span>
                  <span v-if="col.noButcher" class="wb-drop-nobutcher-tag">{{ isZh ? '不可解体' : 'No Butcher' }}</span>
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="tier in levelTiers" :key="tier.minLevel">
              <td class="wb-drop-tier-lv">{{ formatTierRange(tier) }}</td>
              <td v-for="col in levelTierColumns" :key="`${tier.minLevel}-${col.itemId}`">
                <template v-if="findTierDrop(tier, col.itemId)">
                  <span
                    class="wb-drop-tier-qty"
                    :class="{ 'is-highlight': col.noButcher && tier.minLevel >= 60 }"
                  >
                    {{ formatQty(findTierDrop(tier, col.itemId)!.minQty, findTierDrop(tier, col.itemId)!.maxQty) }}
                  </span>
                  <span
                    v-if="findTierDrop(tier, col.itemId)!.rate < 100"
                    class="wb-drop-tier-rate"
                  >
                    ({{ findTierDrop(tier, col.itemId)!.rate }}%)
                  </span>
                </template>
                <span v-else class="wb-muted">—</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- 3. 家畜牧场产出 -->
    <div
      v-if="palExtra.ranchDrops && palExtra.ranchDrops.length > 0"
      class="wb-drops-divider"
      style="display: flex; align-items: center; flex-wrap: wrap; gap: 6px;"
    >
      <span class="wb-item-micro-tag is-ranch" style="font-size: 11px; padding: 2px 7px;">
        {{ isZh ? '家畜牧场产出' : 'Ranch Output' }}
      </span>
      <button
        v-for="rid in palExtra.ranchDrops"
        :key="rid"
        type="button"
        class="wb-mat-chip"
        @click="emit('open-item', rid)"
      >
        <img
          v-if="itemMap.get(rid)?.iconPath"
          :src="itemMap.get(rid)!.iconPath"
          alt=""
          style="width: 16px; height: 16px; object-fit: contain; flex-shrink: 0;"
        />
        <span>{{ itemLabel(rid) }}</span>
      </button>
    </div>

    <!-- 4. 场景追加掉落：按场景分组渲染，告别前缀刷屏 -->
    <div v-if="specialDropGroups.length > 0" class="wb-drops-divider">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
        <span class="wb-muted" style="font-size: 11.5px;">
          {{ specialDropsSummaryLabel }}
        </span>
        <n-button size="tiny" quaternary type="info" @click="showSpecialDrops = !showSpecialDrops">
          {{ showSpecialDrops ? (isZh ? '收起' : 'Hide') : (isZh ? '展开' : 'Show') }}
        </n-button>
      </div>

      <div v-if="showSpecialDrops" class="wb-drops-special-groups">
        <div v-for="grp in specialDropGroups" :key="grp.key" class="wb-drops-special-group">
          <div class="wb-drops-special-group-head">
            <strong style="font-size: 11.5px; color: var(--wb-text);">{{ isZh ? grp.titleZh : grp.titleEn }}</strong>
            <span class="wb-muted" style="font-size: 11px;">{{ isZh ? grp.noteZh : grp.noteEn }}</span>
          </div>
          <div class="wb-drops-chips">
            <button
              v-for="(d, sIdx) in grp.drops"
              :key="`${grp.key}-${d.itemId}-${sIdx}`"
              type="button"
              class="wb-mat-chip"
              @click="emit('open-item', d.itemId)"
            >
              <img
                v-if="itemMap.get(d.itemId)?.iconPath"
                :src="itemMap.get(d.itemId)!.iconPath"
                alt=""
                style="width: 16px; height: 16px; object-fit: contain; flex-shrink: 0;"
              />
              <span>{{ itemLabel(d.itemId) }}</span>
              <b class="tabular-nums" :style="{ color: d.rate >= 100 ? 'var(--wb-emerald)' : 'var(--wb-gold-soft)' }">
                {{ formatQty(d.minQty, d.maxQty) }} · {{ formatRate(d.rate) }}
              </b>
              <span v-if="isDropNoButcher(d)" class="wb-drop-nobutcher-tag">
                {{ isZh ? '不可解体' : 'No Butcher' }}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
