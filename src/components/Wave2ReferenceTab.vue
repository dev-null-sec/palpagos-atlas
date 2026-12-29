<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { NButton, NEmpty, NInput } from 'naive-ui';
import {
  CheckCircle2,
  Compass,
  Egg,
  Flame,
  Lock,
  Search,
  Sparkles,
  Thermometer,
  Timer,
} from 'lucide-vue-next';
import type { GameDataBundle, MapMarkerType, PalSpecies } from '@/contracts/game-data';
import type { GuildSummary, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import {
  getCachedWave2Reference,
  loadWave2Reference,
  type Wave2ReferenceBundle,
} from '@/contracts/wave2-reference';
import { evaluateGuildLabResearch } from '@/data/lab-research';
import { isTowerDefeatedByAliases, TOWER_QUEST_LEVEL_MAP } from '@/utils/level-progression';
import { buildInventoryCountsMap } from '@/utils/save-inventory';
import { matchesLocalizedSearch } from '@/utils/search-match';
import { getElementIcon, getElementLabel } from '@/utils/work-icons';
import PalAvatar from '@/components/PalAvatar.vue';
import PalElementIcons from '@/components/PalElementIcons.vue';

const props = defineProps<{
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  guild?: GuildSummary;
  gameData: GameDataBundle;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'open-codex', speciesId: string): void;
  (e: 'open-codex-item', itemId: string): void;
  (e: 'open-map-layer', layer: MapMarkerType): void;
}>();

const isZh = computed(() => props.lang === 'zh');
const refData = ref<Wave2ReferenceBundle | null>(getCachedWave2Reference());
const loading = ref(!refData.value);

onMounted(async () => {
  if (!refData.value) {
    loading.value = true;
    try {
      refData.value = await loadWave2Reference();
    } finally {
      loading.value = false;
    }
  }
});

const activePanel = ref<'eggs' | 'expeditions' | 'souls'>('eggs');

const speciesMap = computed(() => new Map<string, PalSpecies>(props.gameData.species.map((s) => [s.id, s])));
const inventoryIndex = computed(() => buildInventoryCountsMap(props.save, props.player, props.guild));

// ==================== 1. 帕鲁蛋孵化对照表 ====================
const eggSearch = ref('');
const eggElementFilter = ref<string>('all');
const eggSizeFilter = ref<'all' | 'huge' | 'large' | 'normal'>('all');

const worldEggHours = computed(() => props.save.worldMeta.palEggDefaultHatchingTimeHours ?? 2);

function formatHatchDuration(hours: number): string {
  if (hours <= 0) return isZh.value ? '秒孵 (0s)' : 'Instant (0s)';
  const totalMin = Math.round(hours * 60);
  if (totalMin < 1) return isZh.value ? '< 1 分钟' : '< 1 min';
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return isZh.value ? `${m} 分钟` : `${m}m`;
  if (m === 0) return isZh.value ? `${h} 小时` : `${h}h`;
  return isZh.value ? `${h}h ${m}m` : `${h}h ${m}m`;
}

const hatchTimeSummary = computed(() => {
  const h = worldEggHours.value;
  return {
    hugeBase: formatHatchDuration(h),
    hugeComfort: formatHatchDuration(h * 0.5),
    largeBase: formatHatchDuration(h * 0.25),
    largeComfort: formatHatchDuration(h * 0.125),
    normalBase: formatHatchDuration(h / 12),
    normalComfort: formatHatchDuration(h / 24),
  };
});

const filteredEggGroups = computed(() => {
  const groups = refData.value?.eggGroups ?? [];
  const kw = eggSearch.value.trim();
  return groups
    .filter((g) => eggElementFilter.value === 'all' || g.element === eggElementFilter.value)
    .map((g) => {
      const filterSpecies = (ids: string[]) =>
        ids
          .map((id) => speciesMap.value.get(id))
          .filter((sp): sp is PalSpecies => Boolean(sp))
          .filter((sp) => {
            if (!kw) return true;
            if (matchesLocalizedSearch(kw, { zh: [g.nameZh, g.idealTempZh], en: [g.nameEn, g.idealTempEn] }, props.lang)) {
              return true;
            }
            return matchesLocalizedSearch(kw, { zh: [sp.nameZh], en: [sp.nameEn], common: [sp.zukanIndex] }, props.lang);
          });
      const huge = eggSizeFilter.value === 'all' || eggSizeFilter.value === 'huge' ? filterSpecies(g.hugeSpeciesIds) : [];
      const large = eggSizeFilter.value === 'all' || eggSizeFilter.value === 'large' ? filterSpecies(g.largeSpeciesIds) : [];
      const normal = eggSizeFilter.value === 'all' || eggSizeFilter.value === 'normal' ? filterSpecies(g.normalSpeciesIds) : [];
      return { group: g, huge, large, normal, total: huge.length + large.length + normal.length };
    })
    .filter((row) => row.total > 0);
});

const specialEggSpecies = computed(() =>
  props.gameData.species.filter(
    (s) => s.acquisitionKind === 'mutation_egg' || s.acquisitionKind === 'raid_boss'
  )
);

// ==================== 2. 帕鲁远征站 19 条路线 ====================
const expeditionFilter = ref<'all' | 'normal' | 'hard'>('all');
const expeditionSearch = ref('');

const labSummary = computed(() => (props.guild ? evaluateGuildLabResearch(props.guild) : null));

function isExpeditionUnlocked(questId: string, isHard: boolean): boolean | null {
  if (!props.save.worldMeta.loadedParts.hasPlayerSav || !questId) return null;
  if (isHard) return null; // 存档未单独区分高难塔首通标记，仅可靠校验普通高塔前置
  const qp = props.player.questProgress[questId];
  if (qp?.status === 'completed' || qp?.completedStepIds?.includes('defeat_tower')) return true;
  const meta = TOWER_QUEST_LEVEL_MAP[questId];
  if (meta && isTowerDefeatedByAliases(props.player.defeatedBossIds, meta.defeatedAliases)) return true;
  return false;
}

const filteredExpeditions = computed(() => {
  const list = refData.value?.expeditions ?? [];
  const kw = expeditionSearch.value.trim();
  return list.filter((e) => {
    if (expeditionFilter.value === 'normal' && e.isHard) return false;
    if (expeditionFilter.value === 'hard' && !e.isHard) return false;
    if (!kw) return true;
    return matchesLocalizedSearch(
      kw,
      {
        zh: [e.nameZh, e.prereqZh, ...e.rewards.map((r) => r.nameZh)],
        en: [e.nameEn, e.prereqEn, ...e.rewards.map((r) => r.nameEn)],
      },
      props.lang
    );
  });
});

function formatEffectiveExpMinutes(baseMin: number): string {
  const reducePct = labSummary.value?.expeditionTimeReducePct ?? 0;
  if (reducePct <= 0) return isZh.value ? `${baseMin} 分钟` : `${baseMin}m`;
  const eff = Math.max(5, Math.round(baseMin * (1 - reducePct / 100)));
  return isZh.value ? `${eff} 分钟（原 ${baseMin}m）` : `${eff}m (base ${baseMin}m)`;
}

// ==================== 3. 帕鲁之魂 20 级 & 翠叶鼠 15 级 ====================
const soulSummary = computed(() => {
  const list = refData.value?.palSoulUpgrades ?? [];
  const byId = new Map<string, number>();
  for (const r of list) {
    byId.set(r.itemId, (byId.get(r.itemId) ?? 0) + r.count);
  }
  const defs = [
    { id: 'PalUpgradeStone', zh: '小型帕鲁之魂', en: 'Small Pal Soul', icon: './icons/items/T_itemicon_PalUpgradeStone.webp' },
    { id: 'PalUpgradeStone2', zh: '中型帕鲁之魂', en: 'Medium Pal Soul', icon: './icons/items/T_itemicon_PalUpgradeStone2.webp' },
    { id: 'PalUpgradeStone3', zh: '大型帕鲁之魂', en: 'Large Pal Soul', icon: './icons/items/T_itemicon_PalUpgradeStone3.webp' },
    { id: 'PalUpgradeStone4', zh: '究极帕鲁之魂', en: 'Giant Pal Soul', icon: './icons/items/T_itemicon_PalUpgradeStone4.webp' },
  ];
  return defs.map((d) => ({
    ...d,
    perStat: byId.get(d.id) ?? 0,
    all4Stats: (byId.get(d.id) ?? 0) * 4,
    stock: inventoryIndex.value.getCount(d.id),
  }));
});

const soulIconById: Record<string, string> = {
  PalUpgradeStone: './icons/items/T_itemicon_PalUpgradeStone.webp',
  PalUpgradeStone2: './icons/items/T_itemicon_PalUpgradeStone2.webp',
  PalUpgradeStone3: './icons/items/T_itemicon_PalUpgradeStone3.webp',
  PalUpgradeStone4: './icons/items/T_itemicon_PalUpgradeStone4.webp',
};

const totalOwnedEffigies = computed(() => props.player.obtainedRelicGuids.length);

const currentEffigyRank = computed(() => {
  const ranks = refData.value?.effigyRanks ?? [];
  let best = 0;
  for (const r of ranks) {
    if (totalOwnedEffigies.value >= r.cumulative) best = r.rank;
  }
  return best;
});

const nextEffigyRank = computed(() => {
  const ranks = refData.value?.effigyRanks ?? [];
  return ranks.find((r) => r.rank === currentEffigyRank.value + 1) ?? null;
});
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 14px;">
    <!-- 顶部 3 专题切换条 -->
    <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
      <div class="wb-seg-group" role="tablist">
        <button
          type="button"
          role="tab"
          class="wb-seg-btn"
          :class="{ 'is-active': activePanel === 'eggs' }"
          :aria-selected="activePanel === 'eggs'"
          @click="activePanel = 'eggs'"
        >
          <Egg :size="13" style="vertical-align: -2px; margin-right: 4px;" />
          {{ isZh ? '帕鲁蛋孵化对照表' : 'Pal Egg Hatch Table' }}
        </button>
        <button
          type="button"
          role="tab"
          class="wb-seg-btn"
          :class="{ 'is-active': activePanel === 'expeditions' }"
          :aria-selected="activePanel === 'expeditions'"
          @click="activePanel = 'expeditions'"
        >
          <Compass :size="13" style="vertical-align: -2px; margin-right: 4px;" />
          {{ isZh ? '帕鲁远征站（19 路线）' : 'Expeditions (19 Routes)' }}
        </button>
        <button
          type="button"
          role="tab"
          class="wb-seg-btn"
          :class="{ 'is-active': activePanel === 'souls' }"
          :aria-selected="activePanel === 'souls'"
          @click="activePanel = 'souls'"
        >
          <Flame :size="13" style="vertical-align: -2px; margin-right: 4px;" />
          {{ isZh ? '帕鲁之魂 & 翠叶鼠捕获力' : 'Pal Souls & Effigy Ranks' }}
        </button>
      </div>
    </div>

    <div v-if="loading && !refData" class="wb-card" style="padding: 36px 16px; text-align: center;">
      <span class="wb-muted">{{ isZh ? '正在载入 1.1 蛋表、远征与强化数据…' : 'Loading 1.1 Eggs, Expeditions & Upgrade tables…' }}</span>
    </div>

    <!-- ==================== PANEL 1: 帕鲁蛋孵化与温控反查表 ==================== -->
    <template v-else-if="refData && activePanel === 'eggs'">
      <!-- 联动当前存档 WorldOption.sav 实际孵蛋时长横条 -->
      <section class="wb-card" style="display: flex; flex-direction: column; gap: 10px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <Timer :size="15" style="color: var(--wb-accent-soft);" />
            <strong style="font-size: 13.5px; color: var(--wb-text-strong);">
              {{
                isZh
                  ? `当前存档实际孵蛋耗时（WorldOption 基准：大蛋 ${worldEggHours === 0 ? '秒孵 0h' : `${worldEggHours}h`}）`
                  : `Current Save Hatch Timers (WorldOption Base: ${worldEggHours === 0 ? 'Instant 0h' : `${worldEggHours}h`})`
              }}
            </strong>
          </div>
          <span class="wb-muted" style="font-size: 11.5px;">
            {{ isZh ? '温度达「非常舒适」或使用电动孵蛋器触发 +100% 孵速（耗时减半）' : 'Ideal temp or Electric Incubator gives +100% speed (halves time)' }}
          </span>
        </div>

        <div class="wb-card-grid-3">
          <div style="padding: 8px 10px; border-radius: 8px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);">
            <div class="wb-muted" style="font-size: 11px;">{{ isZh ? '巨大蛋（Rarity ≥ 8 / 头目 / 传说）' : 'Huge Egg (Rarity ≥ 8 / Alpha / Legend)' }}</div>
            <div class="tabular-nums" style="font-size: 13.5px; font-weight: 700; color: var(--wb-gold-soft); margin-top: 3px;">
              {{ hatchTimeSummary.hugeBase }}
              <span class="wb-muted" style="font-size: 11.5px; font-weight: 400;">
                · {{ isZh ? `舒适 ${hatchTimeSummary.hugeComfort}` : `Ideal ${hatchTimeSummary.hugeComfort}` }}
              </span>
            </div>
          </div>
          <div style="padding: 8px 10px; border-radius: 8px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);">
            <div class="wb-muted" style="font-size: 11px;">{{ isZh ? '大帕鲁蛋（Rarity 5–7）' : 'Large Egg (Rarity 5–7)' }}</div>
            <div class="tabular-nums" style="font-size: 13.5px; font-weight: 700; color: var(--wb-sky-soft); margin-top: 3px;">
              {{ hatchTimeSummary.largeBase }}
              <span class="wb-muted" style="font-size: 11.5px; font-weight: 400;">
                · {{ isZh ? `舒适 ${hatchTimeSummary.largeComfort}` : `Ideal ${hatchTimeSummary.largeComfort}` }}
              </span>
            </div>
          </div>
          <div style="padding: 8px 10px; border-radius: 8px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);">
            <div class="wb-muted" style="font-size: 11px;">{{ isZh ? '普通帕鲁蛋（Rarity 1–4）' : 'Normal Egg (Rarity 1–4)' }}</div>
            <div class="tabular-nums" style="font-size: 13.5px; font-weight: 700; color: var(--wb-emerald-soft); margin-top: 3px;">
              {{ hatchTimeSummary.normalBase }}
              <span class="wb-muted" style="font-size: 11.5px; font-weight: 400;">
                · {{ isZh ? `舒适 ${hatchTimeSummary.normalComfort}` : `Ideal ${hatchTimeSummary.normalComfort}` }}
              </span>
            </div>
          </div>
        </div>
      </section>

      <!-- 蛋种筛选栏 -->
      <div class="wb-toolbar" style="flex-direction: column; align-items: stretch; gap: 8px;">
        <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;">
          <n-input
            v-model:value="eggSearch"
            size="small"
            clearable
            style="width: min(300px, 100%);"
            :placeholder="isZh ? '搜蛋名或帕鲁（如 龙蛋 / 腾炎龙）…' : 'Search egg type or Pal name…'"
          >
            <template #prefix><Search :size="13" /></template>
          </n-input>
          <div class="wb-seg-group">
            <button
              v-for="sz in ([
                { id: 'all', zh: '全部尺寸', en: 'All Sizes' },
                { id: 'huge', zh: '巨大蛋', en: 'Huge' },
                { id: 'large', zh: '大蛋', en: 'Large' },
                { id: 'normal', zh: '普通蛋', en: 'Normal' },
              ] as const)"
              :key="sz.id"
              type="button"
              class="wb-seg-btn"
              :class="{ 'is-active': eggSizeFilter === sz.id }"
              @click="eggSizeFilter = sz.id"
            >
              {{ isZh ? sz.zh : sz.en }}
            </button>
          </div>
        </div>

        <div style="display: flex; flex-wrap: wrap; gap: 5px;">
          <button
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': eggElementFilter === 'all' }"
            style="padding: 3px 9px; font-size: 11.5px;"
            @click="eggElementFilter = 'all'"
          >
            {{ isZh ? '全蛋种' : 'All Eggs' }}
          </button>
          <button
            v-for="g in refData.eggGroups"
            :key="g.element"
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': eggElementFilter === g.element }"
            style="padding: 3px 9px; font-size: 11.5px;"
            @click="eggElementFilter = g.element"
          >
            <img
              v-if="g.element !== 'WorldTree'"
              :src="getElementIcon(g.element)"
              alt=""
              style="width: 13px; height: 13px; object-fit: contain;"
            />
            <span>{{ isZh ? g.nameZh : g.nameEn }}</span>
          </button>
        </div>
      </div>

      <!-- 突变蛋与团本专属巨大蛋特别提示 -->
      <section v-if="specialEggSpecies.length > 0 && !eggSearch.trim() && eggElementFilter === 'all'" class="wb-card" style="display: flex; flex-direction: column; gap: 8px;">
        <div style="display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; color: var(--wb-violet-soft);">
          <Sparkles :size="14" />
          {{ isZh ? '闪耀突变蛋 & 祭坛团本专属巨大蛋（野外无法捡到）' : 'Radiant Mutation & Raid-Exclusive Huge Eggs (Not Found Wild)' }}
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 6px;">
          <button
            v-for="sp in specialEggSpecies"
            :key="sp.id"
            type="button"
            class="wb-item-drop-pal-chip"
            @click="emit('open-codex', sp.id)"
          >
            <PalAvatar :species="sp" :species-id="sp.id" :size="24" :lang="lang" />
            <PalElementIcons :elements="sp.elements" :size="11" :gap="1" :lang="lang" />
            <strong style="font-size: 12px; color: var(--wb-text-strong);">{{ isZh ? sp.nameZh : sp.nameEn }}</strong>
            <span class="wb-muted" style="font-size: 10.5px;">
              {{ sp.acquisitionKind === 'mutation_egg' ? (isZh ? '突变蛋' : 'Mutation') : (isZh ? '团本首杀蛋' : 'Raid Drop') }}
            </span>
          </button>
        </div>
      </section>

      <n-empty v-if="filteredEggGroups.length === 0" :description="isZh ? '未找到匹配的蛋种或帕鲁' : 'No matching egg groups or Pals'" />

      <div v-else style="display: flex; flex-direction: column; gap: 12px;">
        <section v-for="row in filteredEggGroups" :key="row.group.element" class="wb-card" style="display: flex; flex-direction: column; gap: 10px;">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; flex-wrap: wrap;">
            <div style="display: flex; align-items: center; gap: 10px;">
              <img :src="row.group.iconPath" alt="" style="width: 34px; height: 34px; object-fit: contain; flex-shrink: 0;" />
              <div>
                <div style="display: flex; align-items: center; gap: 7px; flex-wrap: wrap;">
                  <strong style="font-size: 14.5px; color: var(--wb-text-strong);">{{ isZh ? row.group.nameZh : row.group.nameEn }}</strong>
                  <span class="wb-pill-stat" style="font-size: 11px; padding: 1px 7px; color: var(--wb-accent-soft);">
                    <Thermometer :size="11" />
                    {{ isZh ? row.group.idealTempZh : row.group.idealTempEn }}
                  </span>
                </div>
                <div class="wb-muted" style="font-size: 11.5px; margin-top: 2px;">
                  {{ isZh ? row.group.tipZh : row.group.tipEn }}
                </div>
              </div>
            </div>
            <span class="wb-muted tabular-nums" style="font-size: 11.5px;">
              {{ isZh ? `共 ${row.total} 种帕鲁` : `${row.total} species` }}
            </span>
          </div>

          <div v-if="row.huge.length > 0" style="display: flex; flex-direction: column; gap: 6px;">
            <div style="font-size: 11.5px; font-weight: 600; color: var(--wb-gold-soft);">
              {{ isZh ? `巨大${row.group.nameZh}（${row.huge.length} 种 · 基准 ${hatchTimeSummary.hugeBase}）` : `Huge ${row.group.nameEn} (${row.huge.length} · ${hatchTimeSummary.hugeBase})` }}
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 5px;">
              <button
                v-for="sp in row.huge"
                :key="sp.id"
                type="button"
                class="wb-item-drop-pal-chip"
                @click="emit('open-codex', sp.id)"
              >
                <PalAvatar :species="sp" :species-id="sp.id" :size="22" :lang="lang" />
                <span style="font-size: 11.5px; color: var(--wb-text);">{{ isZh ? sp.nameZh : sp.nameEn }}</span>
              </button>
            </div>
          </div>

          <div v-if="row.large.length > 0" style="display: flex; flex-direction: column; gap: 6px;">
            <div style="font-size: 11.5px; font-weight: 600; color: var(--wb-sky-soft);">
              {{ isZh ? `大${row.group.nameZh}（${row.large.length} 种 · 基准 ${hatchTimeSummary.largeBase}）` : `Large ${row.group.nameEn} (${row.large.length} · ${hatchTimeSummary.largeBase})` }}
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 5px;">
              <button
                v-for="sp in row.large"
                :key="sp.id"
                type="button"
                class="wb-item-drop-pal-chip"
                @click="emit('open-codex', sp.id)"
              >
                <PalAvatar :species="sp" :species-id="sp.id" :size="22" :lang="lang" />
                <span style="font-size: 11.5px; color: var(--wb-text);">{{ isZh ? sp.nameZh : sp.nameEn }}</span>
              </button>
            </div>
          </div>

          <div v-if="row.normal.length > 0" style="display: flex; flex-direction: column; gap: 6px;">
            <div style="font-size: 11.5px; font-weight: 600; color: var(--wb-emerald-soft);">
              {{ isZh ? `普通${row.group.nameZh}（${row.normal.length} 种 · 基准 ${hatchTimeSummary.normalBase}）` : `Normal ${row.group.nameEn} (${row.normal.length} · ${hatchTimeSummary.normalBase})` }}
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 5px;">
              <button
                v-for="sp in row.normal"
                :key="sp.id"
                type="button"
                class="wb-item-drop-pal-chip"
                @click="emit('open-codex', sp.id)"
              >
                <PalAvatar :species="sp" :species-id="sp.id" :size="22" :lang="lang" />
                <span style="font-size: 11.5px; color: var(--wb-text);">{{ isZh ? sp.nameZh : sp.nameEn }}</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </template>

    <!-- ==================== PANEL 2: 帕鲁远征站全 19 条路线 ==================== -->
    <template v-else-if="refData && activePanel === 'expeditions'">
      <div class="wb-toolbar" style="justify-content: space-between; gap: 8px; flex-wrap: wrap;">
        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
          <n-input
            v-model:value="expeditionSearch"
            size="small"
            clearable
            style="width: min(290px, 100%);"
            :placeholder="isZh ? '搜远征或掉落（如 铬铁矿 / 古代核心）…' : 'Search route or drop item…'"
          >
            <template #prefix><Search :size="13" /></template>
          </n-input>
          <div class="wb-seg-group">
            <button type="button" class="wb-seg-btn" :class="{ 'is-active': expeditionFilter === 'all' }" @click="expeditionFilter = 'all'">
              {{ isZh ? `全部 (${refData.expeditions.length})` : `All (${refData.expeditions.length})` }}
            </button>
            <button type="button" class="wb-seg-btn" :class="{ 'is-active': expeditionFilter === 'normal' }" @click="expeditionFilter = 'normal'">
              {{ isZh ? '普通路线 (10)' : 'Normal (10)' }}
            </button>
            <button type="button" class="wb-seg-btn" :class="{ 'is-active': expeditionFilter === 'hard' }" @click="expeditionFilter = 'hard'">
              {{ isZh ? '高难路线 (9)' : 'Hard (9)' }}
            </button>
          </div>
        </div>
        <div v-if="labSummary && (labSummary.expeditionTimeReducePct > 0 || labSummary.expeditionRewardBonusPct > 0)" class="wb-pill-stat tabular-nums" style="font-size: 11.5px; color: var(--wb-accent-soft);">
          {{
            isZh
              ? `研究所加成生效：省时 -${labSummary.expeditionTimeReducePct}% · 奖励 +${labSummary.expeditionRewardBonusPct}%`
              : `Lab Bonus Active: Time -${labSummary.expeditionTimeReducePct}% · Loot +${labSummary.expeditionRewardBonusPct}%`
          }}
        </div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(380px, 1fr)); gap: 10px;">
        <section
          v-for="exp in filteredExpeditions"
          :key="exp.id"
          class="wb-card"
          style="display: flex; flex-direction: column; gap: 9px;"
        >
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px;">
            <div style="min-width: 0;">
              <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                <strong style="font-size: 14px; color: var(--wb-text-strong);">{{ isZh ? exp.nameZh : exp.nameEn }}</strong>
                <span
                  class="wb-rarity-pill"
                  :style="
                    exp.isHard
                      ? { color: 'var(--wb-violet-soft)', background: 'var(--wb-violet-bg)', borderColor: 'var(--wb-violet-border)' }
                      : { color: 'var(--wb-sky-soft)', background: 'var(--wb-sky-bg)', borderColor: 'var(--wb-sky-border)' }
                  "
                >
                  {{ exp.isHard ? (isZh ? '高难远征' : 'Hard') : (isZh ? '常规远征' : 'Normal') }}
                </span>
                <span
                  v-if="isExpeditionUnlocked(exp.prereqQuestId, exp.isHard) === true"
                  class="wb-rarity-pill"
                  style="color: var(--wb-emerald-soft); background: var(--wb-emerald-bg); border-color: var(--wb-emerald-border); display: inline-flex; align-items: center; gap: 3px;"
                >
                  <CheckCircle2 :size="10" />
                  {{ isZh ? '已解锁' : 'Unlocked' }}
                </span>
                <span
                  v-else-if="isExpeditionUnlocked(exp.prereqQuestId, exp.isHard) === false"
                  class="wb-rarity-pill"
                  style="color: var(--wb-muted); background: var(--wb-surface-2); border-color: var(--wb-border); display: inline-flex; align-items: center; gap: 3px;"
                >
                  <Lock :size="10" />
                  {{ isZh ? '待破前置塔' : 'Locked' }}
                </span>
              </div>
              <div class="wb-muted" style="font-size: 11.5px; margin-top: 3px;">
                {{ isZh ? `前置：${exp.prereqZh}` : `Requires: ${exp.prereqEn}` }}
              </div>
            </div>
          </div>

          <div class="wb-item-stat-strip tabular-nums" style="font-size: 11.5px;">
            <span>
              {{ isZh ? '100% 满额战力' : '100% Power' }}
              <b style="color: var(--wb-gold-soft);">{{ exp.recommendedPower.toLocaleString() }}</b>
            </span>
            <span>
              {{ isZh ? '耗时' : 'Time' }}
              <b style="color: var(--wb-accent-soft);">{{ formatEffectiveExpMinutes(exp.durationMin) }}</b>
            </span>
            <span v-if="exp.reqElement && exp.reqElementCount" style="display: inline-flex; align-items: center; gap: 4px;">
              {{ isZh ? '必带属性' : 'Req.' }}
              <img :src="getElementIcon(exp.reqElement)" alt="" style="width: 13px; height: 13px;" />
              <b>{{ getElementLabel(exp.reqElement, lang) }} ×{{ exp.reqElementCount }}</b>
            </span>
          </div>

          <div style="display: flex; flex-wrap: wrap; gap: 5px;">
            <button
              v-for="rw in exp.rewards"
              :key="rw.itemId"
              type="button"
              class="wb-mat-chip"
              style="font-size: 11px; padding: 2px 7px;"
              @click="emit('open-codex-item', rw.itemId)"
            >
              <span>{{ isZh ? rw.nameZh : rw.nameEn }}</span>
              <span class="wb-muted tabular-nums">{{ rw.min === rw.max ? `×${rw.min}` : `${rw.min}–${rw.max}` }}</span>
            </button>
          </div>
        </section>
      </div>
    </template>

    <!-- ==================== PANEL 3: 帕鲁之魂 20 级 & 翠叶鼠 15 级捕获力 ==================== -->
    <template v-else-if="refData && activePanel === 'souls'">
      <div class="wb-card-grid-2">
        <!-- 左卡：帕鲁之魂 1–20 级强化表 -->
        <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
          <div>
            <strong style="font-size: 14.5px; color: var(--wb-text-strong);">
              {{ isZh ? '一、帕鲁之魂力量石像强化表（1–20 级 · 单项 +60%）' : '1. Pal Soul Statue Upgrades (Rank 1–20 · +60% Max)' }}
            </strong>
            <div class="wb-muted" style="font-size: 11.5px; margin-top: 3px;">
              {{
                isZh
                  ? '每级 +3%（生命 / 攻击 / 防御 / 工速各自独立强化），20 级封顶 +60%；低级魂可在粉碎机/炼成台升降级互转。'
                  : '+3% per rank (HP / ATK / DEF / Work Speed separately, +60% at Rank 20). Convert tiers at Crusher / Furnace.'
              }}
            </div>
          </div>

          <!-- 4 种魂汇总与存档库存对比 -->
          <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px;">
            <button
              v-for="s in soulSummary"
              :key="s.id"
              type="button"
              class="wb-list-item-interactive"
              style="display: flex; align-items: center; gap: 8px; padding: 7px 9px; text-align: left;"
              @click="emit('open-codex-item', s.id)"
            >
              <img :src="s.icon" alt="" style="width: 24px; height: 24px; object-fit: contain; flex-shrink: 0;" />
              <div style="min-width: 0; flex: 1;">
                <div style="font-size: 12px; font-weight: 600; color: var(--wb-text-strong);">{{ isZh ? s.zh : s.en }}</div>
                <div class="wb-muted tabular-nums" style="font-size: 11px;">
                  {{ isZh ? `单项 ${s.perStat} · 全4项 ${s.all4Stats}` : `1-Stat ${s.perStat} · All 4: ${s.all4Stats}` }}
                </div>
                <div
                  v-if="inventoryIndex.hasAnyInventory"
                  class="tabular-nums"
                  style="font-size: 11px; font-weight: 600;"
                  :style="{ color: s.stock >= s.perStat ? 'var(--wb-emerald-soft)' : 'var(--wb-gold-soft)' }"
                >
                  {{ isZh ? `存档库存 ${s.stock.toLocaleString()}` : `In Save: ${s.stock.toLocaleString()}` }}
                </div>
              </div>
            </button>
          </div>

          <!-- 20 级明细双列紧凑网格 -->
          <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 10px; font-size: 11.5px;">
            <div
              v-for="row in refData.palSoulUpgrades"
              :key="row.rank"
              style="display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 4px 6px; border-radius: 5px; background: var(--wb-surface-2);"
            >
              <span class="tabular-nums" style="color: var(--wb-text-strong); font-weight: 600;">
                Lv.{{ row.rank }}
                <span style="color: var(--wb-emerald-soft); font-weight: 500;">(+{{ row.bonusPct }}%)</span>
              </span>
              <span style="display: inline-flex; align-items: center; gap: 4px;" class="tabular-nums">
                <img :src="soulIconById[row.itemId]" alt="" style="width: 14px; height: 14px; object-fit: contain;" />
                <span style="color: var(--wb-text);">×{{ row.count }}</span>
                <span class="wb-muted" style="font-size: 10.5px;">({{ (row.resetGold / 1000).toFixed(row.resetGold >= 1000 ? 1 : 1) }}kG)</span>
              </span>
            </div>
          </div>

          <div class="wb-muted" style="font-size: 11.5px; line-height: 1.5; padding-top: 6px; border-top: 1px solid var(--wb-border);">
            {{
              isZh
                ? '最快刷法：① 配种大量阿努比斯 / 霜歌龙 / 杰诺多兰批量解体（稳定出大/巨魂）；② 帕鲁远征站高难路线挂机产巨魂；③ 夜晚绕天坠/雪山地面光点与高阶宝箱顺手捡。'
                : 'Fastest farm: ① Mass-breed & butcher Anubis / Frostallion / Xenolord for Large/Giant Souls; ② Run Hard Expeditions passively; ③ Night loot sweeps on Feybreak & Astral Mountains.'
            }}
          </div>
        </section>

        <!-- 右卡：翠叶鼠雕像 1–15 级捕获力表 -->
        <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; flex-wrap: wrap;">
            <div>
              <strong style="font-size: 14.5px; color: var(--wb-text-strong);">
                {{ isZh ? '二、翠叶鼠雕像捕获力档位表（1–15 级 · 满级 100 座）' : '2. Lifmunk Effigy Capture Power (Rank 1–15 · 100 Total)' }}
              </strong>
              <div class="wb-muted" style="font-size: 11.5px; margin-top: 3px;">
                {{
                  isZh
                    ? '每升 1 级固定 +0.5 捕获力（满 15 级 +7.5，约等效帕鲁球跨升 2.5 阶），全图共 155+ 座可轻松溢出拿满。'
                    : '+0.5 Capture Power per rank (+7.5 at Rank 15 — roughly +2.5 sphere tiers). 155+ effigies on map easily cap Rank 15.'
                }}
              </div>
            </div>
            <n-button size="tiny" secondary type="primary" @click="emit('open-map-layer', 'lifmunk_effigy')">
              <template #icon><Compass :size="12" /></template>
              {{ isZh ? '地图补漏翠叶鼠' : 'Map Effigies' }}
            </n-button>
          </div>

          <!-- 联动当前存档雕像数 -->
          <div style="padding: 9px 11px; border-radius: 8px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span class="tabular-nums" style="font-size: 12.5px; color: var(--wb-text-strong);">
              {{
                isZh
                  ? `本档已收雕像 ${totalOwnedEffigies} 座 · 理论可达 Lv.${currentEffigyRank}（+${(currentEffigyRank * 0.5).toFixed(1)} 捕获力）`
                  : `Collected ${totalOwnedEffigies} Effigies · Eligible for Rank ${currentEffigyRank} (+${(currentEffigyRank * 0.5).toFixed(1)} Power)`
              }}
            </span>
            <span class="wb-muted tabular-nums" style="font-size: 11.5px;">
              {{
                nextEffigyRank
                  ? (isZh ? `距 Lv.${nextEffigyRank.rank} 还差 ${Math.max(0, nextEffigyRank.cumulative - totalOwnedEffigies)} 座` : `${Math.max(0, nextEffigyRank.cumulative - totalOwnedEffigies)} more for Rank ${nextEffigyRank.rank}`)
                  : (isZh ? '✓ 已凑满 15 级全捕获力上限' : '✓ Enough for Max Rank 15')
              }}
            </span>
          </div>

          <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; font-size: 11.5px;">
            <div
              v-for="er in refData.effigyRanks"
              :key="er.rank"
              style="padding: 6px 8px; border-radius: 7px; border: 1px solid var(--wb-border); display: flex; flex-direction: column; gap: 2px;"
              :style="
                er.rank <= currentEffigyRank
                  ? { background: 'var(--wb-emerald-bg)', borderColor: 'var(--wb-emerald-border)' }
                  : { background: 'var(--wb-surface-2)' }
              "
            >
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <strong class="tabular-nums" style="color: var(--wb-text-strong);">Lv.{{ er.rank }}</strong>
                <span class="tabular-nums" style="color: var(--wb-accent-soft); font-weight: 600;">+{{ er.capturePowerBonus.toFixed(1) }}</span>
              </div>
              <div class="wb-muted tabular-nums" style="font-size: 10.5px;">
                {{ isZh ? `耗 ${er.cost} · 累计 ${er.cumulative}` : `+${er.cost} · Sum ${er.cumulative}` }}
              </div>
            </div>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>
