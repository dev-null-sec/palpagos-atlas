<script setup lang="ts">
import { computed } from 'vue';
import { NButton, NTag } from 'naive-ui';
import { CheckCircle2, Compass, Factory, Flame, GitFork, Package, Sparkles, Store } from 'lucide-vue-next';
import type { GameDataBundle, MapMarkerType } from '@/contracts/game-data';
import type { GuildSummary, ParsedPalInstance, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import type { WorkbenchTab } from '@/views/OverviewView.vue';
import type { SpeciesLookup } from '@/workers/base-audit.core';
import { getLocalWorldPals } from '@/services/save-scoping';
import {
  CORE_STOCK_METRICS,
  buildInventoryCountsMap,
  formatCompactStock,
} from '@/utils/save-inventory';
import {
  BUTCHER_PARENT_PASSIVES,
  TIER1_INFINITE_STATIONS,
  TIER2_BUY_INSTEAD,
  TIER2_RANCH_ESSENTIALS,
  TIER3_BUTCHER_PIGS,
  TIER4_SCARCE_BOTTLENECKS,
  type ButcherPigGuide,
  type InfiniteStationGuide,
  type ScarceBottleneckGuide,
} from '@/data/resource-guide';
import { formatSpeciesDisplayName } from '@/utils/display-names';
import { evaluateUnlockStatus } from '@/utils/level-progression';
import PalAvatar from '@/components/PalAvatar.vue';
import PalElementIcons from '@/components/PalElementIcons.vue';
import PassiveBadge from '@/components/PassiveBadge.vue';

const props = defineProps<{
  save: ParsedSaveContract;
  player?: PlayerProgressSummary;
  guild?: GuildSummary;
  serverWide?: boolean;
  gameData: GameDataBundle;
  speciesMap: SpeciesLookup;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'navigate', tab: WorkbenchTab, subTab?: string): void;
  (e: 'open-codex', speciesId: string): void;
  (e: 'open-codex-item', itemId: string): void;
  (e: 'open-map-layer', layer: MapMarkerType): void;
  (e: 'breed-with-passives', payload: { speciesId: string; passiveIds: string[] }): void;
}>();

const isZh = computed(() => props.lang === 'zh');
const playerLevel = computed(
  () => props.player?.level ?? props.save.players[0]?.level ?? props.save.worldMeta.hostPlayerLevel ?? 1
);
const passiveMap = computed(() => new Map(props.gameData.passives.map((p) => [p.id, p])));
const inventoryIndex = computed(() =>
  buildInventoryCountsMap(props.save, props.player, props.guild, { unscoped: Boolean(props.serverWide) })
);

const coreStockRows = computed(() => {
  const inv = inventoryIndex.value;
  return CORE_STOCK_METRICS.map((spec) => {
    const qty = spec.itemIds.reduce((sum, id) => sum + inv.getCount(id), 0);
    return { ...spec, qty };
  });
});

function stockCount(itemId?: string): number {
  return inventoryIndex.value.getCount(itemId);
}

function stockBadge(itemId?: string): string {
  const n = stockCount(itemId);
  if (n <= 0) return '';
  return isZh.value ? `库 ${formatCompactStock(n, 'zh')}` : `×${formatCompactStock(n, 'en')}`;
}

// 实时汇总玩家全部据点已建基础设施数量（按 objectId 匹配）
const builtObjectCounts = computed(() => {
  const counts = new Map<string, number>();
  for (const camp of props.save.baseCamps) {
    for (const fac of camp.facilities) {
      if (!fac.isBuilt) continue;
      const key = fac.objectId.toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return counts;
});

function getBuiltCount(station: InfiniteStationGuide): number {
  let total = 0;
  for (const oid of station.objectIds) {
    total += builtObjectCounts.value.get(oid.toLowerCase()) ?? 0;
  }
  return total;
}

const builtStationSummary = computed(() => {
  const built = TIER1_INFINITE_STATIONS.filter((st) => getBuiltCount(st) > 0).length;
  return { built, total: TIER1_INFINITE_STATIONS.length };
});

const ownedBySpecies = computed(() => {
  const map = new Map<string, ParsedPalInstance[]>();
  for (const p of getLocalWorldPals(props.save.pals)) {
    const canon = props.speciesMap.get(p.speciesId)?.id ?? p.speciesId;
    const arr = map.get(canon);
    if (arr) arr.push(p);
    else map.set(canon, [p]);
  }
  return map;
});

function ownedCount(speciesId: string): number {
  return ownedBySpecies.value.get(speciesId)?.length ?? 0;
}

const hasDisassemblyConveyor = computed(() => (builtObjectCounts.value.get('dismantlingconveyor') ?? 0) > 0);
const hasAncientHatchery = computed(
  () => (builtObjectCounts.value.get('multielectrichatchingpaleggwithbreed') ?? 0) > 0
);

function handleButcherBreed(pig: ButcherPigGuide) {
  emit('breed-with-passives', {
    speciesId: pig.speciesId,
    passiveIds: pig.recommendedPassives,
  });
}

function handleScarceJump(item: ScarceBottleneckGuide) {
  if (item.jumpMapLayer) {
    emit('open-map-layer', item.jumpMapLayer);
    return;
  }
  if (item.itemId && item.jumpTab === 'codex') {
    emit('open-codex-item', item.itemId);
    return;
  }
  if (item.jumpTab) {
    emit('navigate', item.jumpTab, item.jumpSubTab);
  }
}
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 14px;">
    <!-- ==================== 当前存档核心库存速览（点击直跳物品图鉴） ==================== -->
    <section v-if="inventoryIndex.hasAnyInventory" class="wb-card" style="display: flex; flex-direction: column; gap: 10px; padding: 12px 14px;">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
        <div style="display: flex; align-items: center; gap: 7px;">
          <Package :size="16" style="color: var(--wb-accent);" />
          <strong style="font-size: 13.5px; color: var(--wb-text-strong);">
            {{ isZh ? '当前存档核心材料库存速览' : 'Live Save Core Stock Overview' }}
          </strong>
          <span class="wb-muted tabular-nums" style="font-size: 11.5px;">
            {{
              isZh
                ? `已合并背包 + 公会箱 + ${save.baseCamps.length} 座据点箱（共 ${inventoryIndex.uniqueItemCount} 种物品）`
                : `Bag + Guild Chest + ${save.baseCamps.length} base(s) (${inventoryIndex.uniqueItemCount} unique items)`
            }}
          </span>
        </div>
        <span class="wb-muted" style="font-size: 11px;">
          {{ isZh ? '点击任意材料直查掉落与配方' : 'Click any item to inspect sources' }}
        </span>
      </div>
      <div class="wb-stock-overview-grid">
        <button
          v-for="row in coreStockRows"
          :key="row.id"
          type="button"
          class="wb-stock-chip"
          :class="[row.qty > 0 ? `is-${row.accent ?? 'cyan'}` : 'is-zero']"
          @click="emit('open-codex-item', row.jumpItemId)"
        >
          <span style="display: inline-flex; align-items: center; gap: 6px; min-width: 0;">
            <img
              v-if="row.iconPath"
              :src="row.iconPath"
              alt=""
              style="width: 20px; height: 20px; object-fit: contain; flex-shrink: 0;"
            />
            <span class="wb-stock-chip-label">{{ isZh ? row.labelZh : row.labelEn }}</span>
          </span>
          <strong class="wb-stock-chip-val tabular-nums">
            {{ formatCompactStock(row.qty, lang) }}
          </strong>
        </button>
      </div>
    </section>

    <!-- ==================== 一、据点自动化矿场与终局设施（无限挂机） ==================== -->
    <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
        <div style="display: flex; align-items: center; gap: 9px;">
          <img :src="'./icons/base/mat_hexolite.webp'" alt="" style="width: 26px; height: 26px; object-fit: contain;" />
          <div>
            <strong style="font-size: 14.5px; color: var(--wb-text-strong);">
              {{ isZh ? '一、据点矿场可无限挂机的资源（解锁即拆野外矿点）' : '1. Unlimited Base Quarries & Endgame Stations' }}
            </strong>
            <div class="wb-muted" style="font-size: 11.5px;">
              {{
                isZh
                  ? `已实时核对当前存档 ${save.baseCamps.length} 座据点：已建成 ${builtStationSummary.built} / ${builtStationSummary.total} 类自动化产线`
                  : `Live-synced across ${save.baseCamps.length} base(s): ${builtStationSummary.built} / ${builtStationSummary.total} automated lines built`
              }}
            </div>
          </div>
        </div>
        <n-button size="tiny" secondary type="primary" @click="emit('navigate', 'base')">
          <template #icon><Factory :size="13" /></template>
          {{ isZh ? '去据点产能检查' : 'Open Base Check' }}
        </n-button>
      </div>

      <div class="wb-res-station-grid">
        <div
          v-for="st in TIER1_INFINITE_STATIONS"
          :key="st.id"
          class="wb-res-station-card"
          :class="{ 'is-built': getBuiltCount(st) > 0 }"
        >
          <div style="display: flex; align-items: center; gap: 9px;">
            <img :src="st.iconPath" alt="" style="width: 28px; height: 28px; object-fit: contain; flex-shrink: 0;" />
            <div style="flex: 1; min-width: 0;">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
                <strong style="font-size: 13px; color: var(--wb-text-strong); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                  {{ isZh ? st.nameZh : st.nameEn }}
                </strong>
                <n-tag
                  size="tiny"
                  :bordered="false"
                  :type="getBuiltCount(st) > 0 ? 'success' : evaluateUnlockStatus(st.unlockLevel, playerLevel, st.isAncient).unlocked ? 'warning' : 'default'"
                  style="flex-shrink: 0;"
                >
                  <template v-if="getBuiltCount(st) > 0" #icon><CheckCircle2 :size="11" /></template>
                  {{
                    getBuiltCount(st) > 0
                      ? (isZh ? `已建 ${getBuiltCount(st)}` : `Built ×${getBuiltCount(st)}`)
                      : evaluateUnlockStatus(st.unlockLevel, playerLevel, st.isAncient).unlocked
                        ? (isZh ? '已解锁可建' : 'Ready to Build')
                        : (isZh
                            ? `差 ${evaluateUnlockStatus(st.unlockLevel, playerLevel, st.isAncient).diff} 级解锁`
                            : `Locked (-${evaluateUnlockStatus(st.unlockLevel, playerLevel, st.isAncient).diff} Lv)`)
                  }}
                </n-tag>
              </div>
              <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 3px;">
                <span class="wb-pill-stat tabular-nums" style="padding: 1px 6px; font-size: 10.5px;">
                  Lv.{{ st.unlockLevel }}{{ st.isAncient ? (isZh ? ' · 古代' : ' · Ancient') : '' }}
                </span>
                <button
                  v-if="st.outputItemId"
                  type="button"
                  class="wb-res-link-chip"
                  @click="emit('open-codex-item', st.outputItemId)"
                >
                  {{ isZh ? st.outputZh : st.outputEn }}
                  <span v-if="stockBadge(st.outputItemId)" class="wb-inline-stock tabular-nums">{{ stockBadge(st.outputItemId) }}</span>
                </button>
                <span v-else style="font-size: 11px; color: var(--wb-accent-soft);">{{ isZh ? st.outputZh : st.outputEn }}</span>
              </div>
            </div>
          </div>
          <div class="wb-muted" style="font-size: 11.5px; line-height: 1.48; margin-top: 7px;">
            {{ isZh ? st.tipZh : st.tipEn }}
          </div>
        </div>
      </div>
    </section>

    <!-- ==================== 二、家畜牧场必留清单 vs 金币商人直买 ==================== -->
    <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
      <div style="display: flex; align-items: center; gap: 8px;">
        <img :src="'./icons/base/monster_farm.webp'" alt="" style="width: 24px; height: 24px;" />
        <div>
          <strong style="font-size: 14.5px; color: var(--wb-text-strong);">
            {{ isZh ? '二、家畜牧场永动机 vs 商人金币直买（别把牧场槽浪费在便宜货上）' : '2. Ranch Essentials vs. Buy With Gold' }}
          </strong>
          <div class="wb-muted" style="font-size: 11.5px;">
            {{ isZh ? '牧场格极度宝贵：只留「买不到或消耗极大」的 8 种，器官/骨头/救急食材全靠金币秒买' : 'Ranch slots are precious: keep only the 8 high-impact producers and buy organs/bones/overflow with Gold' }}
          </div>
        </div>
      </div>

      <div class="wb-card-grid-2" style="align-items: start;">
        <div class="wb-surgery-col">
          <div class="wb-surgery-col-head is-ok">
            <Sparkles :size="13" style="vertical-align: -2px; margin-right: 4px;" />
            {{ isZh ? '值得常驻牧场的 8 只核心产宠（点击看详情）' : '8 Worth-Slotting Ranch Producers' }}
          </div>
          <div style="display: flex; flex-direction: column; gap: 6px; margin-top: 8px;">
            <div
              v-for="r in TIER2_RANCH_ESSENTIALS"
              :key="r.speciesId"
              class="wb-res-ranch-row"
              style="display: flex; align-items: center; justify-content: space-between; gap: 8px;"
            >
              <button
                type="button"
                class="wb-drop-pal-main"
                style="gap: 8px;"
                @click="emit('open-codex', r.speciesId)"
              >
                <PalAvatar :species="speciesMap.get(r.speciesId)" :species-id="r.speciesId" :size="30" :lang="lang" />
                <div style="min-width: 0; text-align: left;">
                  <strong style="font-size: 12.5px; color: var(--wb-text-strong);">{{ formatSpeciesDisplayName(r.speciesId, speciesMap, lang) }}</strong>
                  <div class="wb-muted" style="font-size: 11px; margin-top: 2px;">{{ isZh ? r.noteZh : r.noteEn }}</div>
                </div>
              </button>
              <button
                type="button"
                class="wb-res-link-chip"
                style="flex-shrink: 0;"
                @click="emit('open-codex-item', r.itemId)"
              >
                {{ isZh ? r.outputZh : r.outputEn }}
                <span v-if="stockBadge(r.itemId)" class="wb-inline-stock tabular-nums">{{ stockBadge(r.itemId) }}</span>
              </button>
            </div>
          </div>
        </div>

        <div class="wb-surgery-col">
          <div class="wb-surgery-col-head is-gold">
            <Store :size="13" style="vertical-align: -2px; margin-right: 4px;" />
            {{ isZh ? '别占牧场！走金币 / 悬赏 / 汪汪币直买更快' : 'Skip Ranching — Buy From Merchants Instead' }}
          </div>
          <div style="display: flex; flex-direction: column; gap: 8px; margin-top: 8px;">
            <div v-for="m in TIER2_BUY_INSTEAD" :key="m.nameEn" class="wb-res-buy-row">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap;">
                <strong style="font-size: 12.5px; color: var(--wb-text-strong);">{{ isZh ? m.nameZh : m.nameEn }}</strong>
                <span style="font-size: 11px; color: var(--wb-gold-soft);">{{ isZh ? m.merchantZh : m.merchantEn }}</span>
              </div>
              <div class="wb-muted" style="font-size: 11.5px; line-height: 1.48; margin-top: 3px;">
                {{ isZh ? m.reasonZh : m.reasonEn }}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ==================== 三、1.1 批量繁育 + 解体传送带「肉猪」流水线 ==================== -->
    <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
        <div style="display: flex; align-items: center; gap: 9px;">
          <Flame :size="22" style="color: var(--wb-danger); flex-shrink: 0;" />
          <div>
            <strong style="font-size: 14.5px; color: var(--wb-text-strong);">
              {{ isZh ? '三、批量繁育 + 解体传送带「肉猪」流水线（1.1 核心资源无限印钞）' : '3. 1.1 Mass-Breeding & Butcher Conveyor ("Meat Pig") Pipelines' }}
            </strong>
            <div class="wb-muted" style="font-size: 11.5px;">
              {{
                isZh
                  ? '以下全部掉落量与 100% 掉率均对齐 1.1 实机解包；点「按此配种猪」直接带入 4 条肉猪亲代词条算路线'
                  : 'All yields & drop rates verified against 1.1 live tables; click Breed Pig to load the 4 butcher passives'
              }}
            </div>
          </div>
        </div>
        <div style="display: flex; gap: 6px; flex-wrap: wrap;">
          <n-tag size="small" :bordered="false" :type="hasDisassemblyConveyor ? 'success' : playerLevel >= 56 ? 'warning' : 'default'">
            {{
              hasDisassemblyConveyor
                ? (isZh ? '✓ 已建帕鲁解体传送带 (Lv.56)' : '✓ Disassembly Conveyor Built')
                : playerLevel >= 56
                  ? (isZh ? '○ 已解锁 · 建议建解体传送带 (Lv.56)' : '○ Unlocked · Build Conveyor (Lv.56)')
                  : (isZh ? `○ 解体传送带需 Lv.56（差 ${56 - playerLevel} 级）` : `○ Conveyor at Lv.56 (-${56 - playerLevel} Lv)`)
            }}
          </n-tag>
          <n-tag size="small" :bordered="false" :type="hasAncientHatchery ? 'success' : playerLevel >= 76 ? 'info' : 'default'">
            {{
              hasAncientHatchery
                ? (isZh ? '✓ 已建古代文明配种器 (Lv.76)' : '✓ Ancient Hatchery Built')
                : playerLevel >= 76
                  ? (isZh ? '○ 已解锁 · 古代文明配种器 (Lv.76)' : '○ Unlocked · Ancient Hatchery (Lv.76)')
                  : (isZh ? `○ 古代配种器需 Lv.76（差 ${76 - playerLevel} 级）` : `○ Ancient Hatchery Lv.76 (-${76 - playerLevel} Lv)`)
            }}
          </n-tag>
        </div>
      </div>

      <!-- 1.1 肉猪标准配置条 -->
      <div class="wb-butcher-setup-bar">
        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
          <strong style="font-size: 12.5px; color: var(--wb-accent-soft);">
            {{ isZh ? '肉猪亲代 4 词条公式：' : 'Standard Butcher Parent Passives:' }}
          </strong>
          <PassiveBadge v-for="pid in BUTCHER_PARENT_PASSIVES" :key="pid" :skill-id="pid" :skill-map="passiveMap" :lang="lang" />
        </div>
        <div class="wb-muted" style="font-size: 11.5px; line-height: 1.55;">
          <template v-if="isZh">
            <b style="color: var(--wb-text);">关键机制：</b>「慷慨就义 (+100%)」与「奉献精神 (+50%)」只对<b style="color: var(--wb-gold-soft);">被解体的目标帕鲁自身</b>生效，叠满后单只基础掉落 ×2.5！亲代带齐 4 词条配合「蔬菜蛋糕 + 4★ 笑魇猫 + 育婴师梁叶龙」24 小时批量产蛋，大批量直接丢 <b style="color: var(--wb-text);">Lv.56 帕鲁解体传送带</b> 全自动解体；极稀缺单只可带 4★ <button type="button" class="wb-inline-text-btn" @click="emit('open-codex', 'GrimGirl')">幽恋娜</button> 手动切肉刀（再 +200%）。
          </template>
          <template v-else>
            <b style="color: var(--wb-text);">Key rule:</b> Lavish Hospitality (+100%) and Service-Minded (+50%) apply to the <b style="color: var(--wb-gold-soft);">butchered offspring itself</b> (2.5× base yield!). Breed parents with all 4 passives + Vegetable Cake + 4★ Grintale + Babysitter Plesiosaur, then feed hatches into the <b style="color: var(--wb-text);">Lv.56 Pal Disassembly Conveyor</b> — or manually butcher ultra-rare hatches with 4★ <button type="button" class="wb-inline-text-btn" @click="emit('open-codex', 'GrimGirl')">Splatterina</button> (+200%).
          </template>
        </div>
      </div>

      <!-- 11 大肉猪物种卡 -->
      <div class="wb-butcher-grid">
        <article v-for="pig in TIER3_BUTCHER_PIGS" :key="pig.id" class="wb-butcher-card">
          <div style="display: flex; align-items: center; gap: 10px;">
            <button
              type="button"
              class="wb-avatar-click"
              :title="formatSpeciesDisplayName(pig.speciesId, speciesMap, lang)"
              @click="emit('open-codex', pig.speciesId)"
            >
              <PalAvatar :species="speciesMap.get(pig.speciesId)" :species-id="pig.speciesId" :size="44" :lang="lang" />
            </button>
            <div style="flex: 1; min-width: 0;">
              <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                <PalElementIcons :elements="speciesMap.get(pig.speciesId)?.elements" :size="13" :gap="1" :lang="lang" />
                <strong style="font-size: 13.5px; color: var(--wb-text-strong);">{{ formatSpeciesDisplayName(pig.speciesId, speciesMap, lang) }}</strong>
                <span v-if="pig.altSpeciesId" class="wb-muted" style="font-size: 11.5px;">
                  / <button type="button" class="wb-inline-text-btn" @click="emit('open-codex', pig.altSpeciesId)">{{ formatSpeciesDisplayName(pig.altSpeciesId, speciesMap, lang) }}</button>
                </span>
              </div>
              <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 3px;">
                <span class="wb-butcher-tier-tag">{{ isZh ? pig.tierTagZh : pig.tierTagEn }}</span>
                <span class="wb-muted tabular-nums" style="font-size: 11px;">
                  {{
                    ownedCount(pig.speciesId) > 0
                      ? (isZh ? `箱内 ${ownedCount(pig.speciesId)} 只` : `${ownedCount(pig.speciesId)} owned`)
                      : (isZh ? '箱内暂无' : 'Not owned')
                  }}
                </span>
              </div>
            </div>
          </div>

          <div style="display: flex; flex-wrap: wrap; gap: 5px;">
            <button
              v-for="d in pig.drops"
              :key="d.itemId"
              type="button"
              class="wb-mat-chip"
              :class="{ 'is-highlight': d.highlight }"
              @click="emit('open-codex-item', d.itemId)"
            >
              <span>{{ isZh ? d.labelZh : d.labelEn }}</span>
              <b class="tabular-nums" :style="{ color: d.rate >= 100 ? 'var(--wb-emerald)' : 'var(--wb-gold-soft)' }">
                {{ d.qtyText }} · {{ d.rate }}%
              </b>
              <span v-if="stockBadge(d.itemId)" class="wb-inline-stock tabular-nums">{{ stockBadge(d.itemId) }}</span>
            </button>
          </div>

          <div class="wb-muted" style="font-size: 11.5px; line-height: 1.5; flex: 1;">
            {{ isZh ? pig.verdictZh : pig.verdictEn }}
          </div>

          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-top: 7px; border-top: 1px solid rgba(255,255,255,0.06);">
            <span class="wb-muted" style="font-size: 11px;">{{ isZh ? pig.breedNoteZh : pig.breedNoteEn }}</span>
            <n-button size="tiny" secondary type="primary" @click="handleButcherBreed(pig)">
              <template #icon><GitFork :size="11" /></template>
              {{ isZh ? '按此配种猪' : 'Breed Pig' }}
            </n-button>
          </div>
        </article>
      </div>
    </section>

    <!-- ==================== 四、无法自动化、需长期手刷/远征的真正稀缺资源 ==================== -->
    <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
      <div style="display: flex; align-items: center; gap: 8px;">
        <Package :size="20" style="color: var(--wb-gold-soft); flex-shrink: 0;" />
        <div>
          <strong style="font-size: 14.5px; color: var(--wb-text-strong);">
            {{ isZh ? '四、矿场与肉猪都替代不了的 6 类硬瓶颈（中后期趁早攒）' : '4. 6 True Scarce Bottlenecks (Farm & Expedition Early)' }}
          </strong>
          <div class="wb-muted" style="font-size: 11.5px;">
            {{ isZh ? '这些物资没有矿场也不能直接分解替代，建议日常上线顺手清或保持远征所不停工' : 'These cannot be fully automated via quarries — sweep routinely or keep Expeditions running' }}
          </div>
        </div>
      </div>

      <div class="wb-card-grid-3">
        <div v-for="sc in TIER4_SCARCE_BOTTLENECKS" :key="sc.id" class="wb-scarce-card">
          <div style="display: flex; align-items: center; gap: 9px;">
            <img :src="sc.iconPath" alt="" style="width: 30px; height: 30px; border-radius: 7px; object-fit: contain; flex-shrink: 0;" />
            <div style="flex: 1; min-width: 0;">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
                <strong style="font-size: 13px; color: var(--wb-text-strong);">{{ isZh ? sc.titleZh : sc.titleEn }}</strong>
                <span v-if="sc.itemId && inventoryIndex.hasAnyInventory" class="wb-inline-stock tabular-nums" :class="{ 'is-empty': stockCount(sc.itemId) === 0 }">
                  {{ isZh ? `库 ${formatCompactStock(stockCount(sc.itemId), 'zh')}` : `Stock ${formatCompactStock(stockCount(sc.itemId), 'en')}` }}
                </span>
              </div>
              <div style="font-size: 11px; color: var(--wb-gold-soft); margin-top: 1px;">{{ isZh ? sc.tagZh : sc.tagEn }}</div>
            </div>
          </div>
          <div class="wb-muted" style="font-size: 11.5px; line-height: 1.5;">
            {{ isZh ? sc.sourceZh : sc.sourceEn }}
          </div>
          <div style="font-size: 11.5px; color: var(--wb-emerald-soft); line-height: 1.48; flex: 1;">
            {{ isZh ? '建议：' : 'Tip: ' }}{{ isZh ? sc.tipZh : sc.tipEn }}
          </div>
          <div v-if="sc.jumpLabelZh" style="display: flex; justify-content: flex-end; padding-top: 4px;">
            <n-button size="tiny" quaternary type="info" @click="handleScarceJump(sc)">
              <template #icon><Compass :size="12" /></template>
              {{ isZh ? sc.jumpLabelZh : sc.jumpLabelEn }}
            </n-button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
