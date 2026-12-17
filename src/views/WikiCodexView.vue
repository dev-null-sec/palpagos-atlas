<script setup lang="ts">
import { computed, ref } from 'vue';
import { NButton, NCard, NEmpty, NInput, NModal, NPagination, NRadioButton, NRadioGroup, NSwitch, NTabs, NTabPane, NTag } from 'naive-ui';
import {
  ArrowRight,
  Compass,
  GitFork,
  LocateFixed,
  Search,
  Sparkles,
  Swords,
} from 'lucide-vue-next';
import type { ActiveSkillDef, GameDataBundle, PalElementType, PalSpecies, PassiveRankTier, WorkSuitabilityType } from '@/contracts/game-data';
import type { GuildSummary, ParsedPalInstance, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import { buildSpeciesLookup } from '@/workers/base-audit.core';
import { formatPalContainerLabel, formatSpeciesDisplayName, stripUeRichText } from '@/utils/display-names';
import { ELEMENT_META, WORK_META, getElementIcon, getElementLabel, getWorkIcon, getWorkLabel } from '@/utils/work-icons';
import PalAvatar from '@/components/PalAvatar.vue';
import PalPickerModal from '@/components/PalPickerModal.vue';
import PassiveBadge from '@/components/PassiveBadge.vue';

const props = defineProps<{
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  guild?: GuildSummary;
  gameData: GameDataBundle;
  techFilterEnabled: boolean;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'breed-target', speciesId: string): void;
  (e: 'locate-boss', speciesId: string): void;
  (e: 'locate-schematic', schematicId?: string): void;
  (e: 'locate-pal', pal: ParsedPalInstance): void;
}>();

const subTab = ref<'paldex' | 'combos' | 'skills' | 'gear'>('paldex');
const speciesMap = computed(() => buildSpeciesLookup(props.gameData.species));
const passiveMap = computed(() => new Map(props.gameData.passives.map((p) => [p.id, p])));
const activeSkillMap = computed(() => new Map((props.gameData.activeSkills ?? []).map((s) => [s.id, s])));

// 按物种聚合真实库存统计
const ownedBySpecies = computed(() => {
  const map = new Map<string, ParsedPalInstance[]>();
  for (const p of props.save.pals) {
    const canon = speciesMap.value.get(p.speciesId)?.id ?? p.speciesId;
    const arr = map.get(canon);
    if (arr) arr.push(p);
    else map.set(canon, [p]);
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

// ======================== 1. 帕鲁全图鉴 ========================
const palSearch = ref('');
const palElementFilter = ref<PalElementType | 'all'>('all');
const palWorkFilter = ref<WorkSuitabilityType | 'all'>('all');
const palIncompleteTwelveOnly = ref(false);
const selectedSpecies = ref<PalSpecies | null>(props.gameData.species[0] ?? null);
const showPalDetailModal = ref(false);

const paldexPage = ref(1);
const PALDEX_PAGE_SIZE = 36;

const ELEMENT_KEYS = Object.keys(ELEMENT_META) as PalElementType[];
const WORK_KEYS = (Object.keys(WORK_META) as WorkSuitabilityType[]).filter((w) => w !== 'OilExtraction');

const filteredSpecies = computed(() => {
  const kw = palSearch.value.trim().toLowerCase();
  const list = props.gameData.species.filter((sp) => {
    if (props.techFilterEnabled && (sp.unlockTechLevel ?? 1) > props.player.level + 5) return false;
    if (palElementFilter.value !== 'all' && !sp.elements.includes(palElementFilter.value)) return false;
    if (palWorkFilter.value !== 'all' && !(sp.workSuitability[palWorkFilter.value] ?? 0)) return false;
    if (palIncompleteTwelveOnly.value && getCaptureCount(sp.id) >= 12) return false;
    if (!kw) return true;
    return `${sp.zukanIndex} ${sp.id} ${sp.nameZh} ${sp.nameEn} ${sp.partnerSkillNameZh ?? ''}`
      .toLowerCase()
      .includes(kw);
  });
  return list;
});

const pagedSpecies = computed(() => {
  const maxPage = Math.max(1, Math.ceil(filteredSpecies.value.length / PALDEX_PAGE_SIZE));
  const cur = Math.min(paldexPage.value, maxPage);
  const start = (cur - 1) * PALDEX_PAGE_SIZE;
  return filteredSpecies.value.slice(start, start + PALDEX_PAGE_SIZE);
});

function openPalDetail(sp: PalSpecies) {
  selectedSpecies.value = sp;
  showPalDetailModal.value = true;
}

function getPalBestStats(spId: string) {
  const list = ownedBySpecies.value.get(spId) ?? [];
  let maxIv = 0;
  let maxAwaken = 0;
  for (const p of list) {
    const avg = Math.round((p.ivs.hp + p.ivs.shot + p.ivs.defense) / 3);
    if (avg > maxIv) maxIv = avg;
    if (p.awakeningTier > maxAwaken) maxAwaken = p.awakeningTier;
  }
  return { count: list.length, maxIv, maxAwaken, list };
}

// ======================== 2. 配种公式百科（正反双查） ========================
const comboParentA = ref('LazyDragon');
const comboParentB = ref('ElecCat');
const comboTarget = ref('Anubis');
const pickerTargetField = ref<'A' | 'B' | 'T' | null>(null);

const uniqueComboPairMap = computed(() => {
  const map = new Map<string, string>();
  for (const u of props.gameData.uniqueCombos) {
    const k1 = `${u.parentA.toLowerCase()}|${u.parentB.toLowerCase()}`;
    const k2 = `${u.parentB.toLowerCase()}|${u.parentA.toLowerCase()}`;
    map.set(k1, u.child);
    map.set(k2, u.child);
  }
  return map;
});

const regularChildrenPool = computed(() =>
  props.gameData.species
    .filter((s) => s.allowRegularBreeding && s.combiRank < 9000)
    .sort((a, b) => a.combiRank - b.combiRank || a.indexOrder - b.indexOrder)
);

function predictBreedingChild(idA: string, idB: string): { child: PalSpecies | null; isUnique: boolean } {
  const a = speciesMap.value.get(idA);
  const b = speciesMap.value.get(idB);
  if (!a || !b) return { child: null, isUnique: false };
  const uniqId = uniqueComboPairMap.value.get(`${a.id.toLowerCase()}|${b.id.toLowerCase()}`);
  if (uniqId) {
    return { child: speciesMap.value.get(uniqId) ?? null, isUnique: true };
  }
  if (a.id === b.id) {
    return { child: a, isUnique: false };
  }
  const avgRank = Math.floor((a.combiRank + b.combiRank + 1) / 2);
  let best: PalSpecies | null = null;
  let bestDist = Infinity;
  for (const cand of regularChildrenPool.value) {
    const d = Math.abs(cand.combiRank - avgRank);
    if (d < bestDist) {
      bestDist = d;
      best = cand;
    }
  }
  return { child: best, isUnique: false };
}

const forwardBreedingResult = computed(() => predictBreedingChild(comboParentA.value, comboParentB.value));

const reverseRecipesForTarget = computed(() => {
  const target = speciesMap.value.get(comboTarget.value);
  if (!target) return [];
  const rows: Array<{ a: PalSpecies; b: PalSpecies; isUnique: boolean; ownedPairScore: number }> = [];
  const seenPairs = new Set<string>();

  for (const u of props.gameData.uniqueCombos) {
    if (u.child.toLowerCase() === target.id.toLowerCase()) {
      const a = speciesMap.value.get(u.parentA);
      const b = speciesMap.value.get(u.parentB);
      if (a && b) {
        const key = [a.id, b.id].sort().join('|');
        if (!seenPairs.has(key)) {
          seenPairs.add(key);
          const ownA = (ownedBySpecies.value.get(a.id)?.length ?? 0) > 0 ? 1 : 0;
          const ownB = (ownedBySpecies.value.get(b.id)?.length ?? 0) > 0 ? 1 : 0;
          rows.push({ a, b, isUnique: true, ownedPairScore: ownA + ownB });
        }
      }
    }
  }

  if (target.allowRegularBreeding && target.combiRank < 9000) {
    // 为保证瞬时计算（297×297≈8.8万次内），取常规可育帕鲁做快速匹配
    const pool = regularChildrenPool.value;
    const targetRank = target.combiRank;
    for (let i = 0; i < pool.length; i++) {
      const a = pool[i];
      for (let j = i; j < pool.length; j++) {
        const b = pool[j];
        if (Math.abs((a.combiRank + b.combiRank + 1) / 2 - targetRank) > 120) continue;
        const pred = predictBreedingChild(a.id, b.id);
        if (pred.child?.id === target.id) {
          const key = [a.id, b.id].sort().join('|');
          if (!seenPairs.has(key)) {
            seenPairs.add(key);
            const ownA = (ownedBySpecies.value.get(a.id)?.length ?? 0) > 0 ? 1 : 0;
            const ownB = (ownedBySpecies.value.get(b.id)?.length ?? 0) > 0 ? 1 : 0;
            rows.push({ a, b, isUnique: false, ownedPairScore: ownA + ownB });
          }
        }
      }
    }
  }

  rows.sort(
    (x, y) =>
      Number(y.isUnique) - Number(x.isUnique) ||
      y.ownedPairScore - x.ownedPairScore ||
      (x.a.rarity ?? 5) + (x.b.rarity ?? 5) - ((y.a.rarity ?? 5) + (y.b.rarity ?? 5))
  );
  return rows.slice(0, 36);
});

// ======================== 3. 被动词条 & 主动技能（含果实） ========================
const skillSubMode = ref<'passive' | 'active'>('passive');
const passiveSearch = ref('');
const passiveTierFilter = ref<'all' | PassiveRankTier>('all');
const focusedPassiveId = ref<string>(props.gameData.passives[0]?.id ?? '');

const filteredPassives = computed(() => {
  const kw = passiveSearch.value.trim().toLowerCase();
  return props.gameData.passives.filter((p) => {
    if (passiveTierFilter.value !== 'all' && p.tier !== passiveTierFilter.value) return false;
    if (!kw) return true;
    return `${p.nameZh} ${p.nameEn} ${p.descZh} ${p.id}`.toLowerCase().includes(kw);
  });
});

const palsWithFocusedPassive = computed(() => {
  if (!focusedPassiveId.value) return [];
  return props.save.pals.filter((p) => p.passiveIds.includes(focusedPassiveId.value)).slice(0, 40);
});

const activeSearch = ref('');
const activeElementFilter = ref<PalElementType | 'all'>('all');
const activeFruitOnly = ref(false);

const filteredActiveSkills = computed<ActiveSkillDef[]>(() => {
  const kw = activeSearch.value.trim().toLowerCase();
  return (props.gameData.activeSkills ?? [])
    .filter((s) => {
      if (activeElementFilter.value !== 'all' && s.element !== activeElementFilter.value) return false;
      if (activeFruitOnly.value && !s.hasSkillFruit) return false;
      if (!kw) return true;
      return `${s.nameZh} ${s.nameEn} ${s.descZh} ${s.id}`.toLowerCase().includes(kw);
    })
    .sort((a, b) => b.power - a.power);
});

// ======================== 4. 装备图纸 & 终局速查 ========================
const gearSearch = ref('');
const gearRarity = ref<'all' | 'legendary' | 'epic'>('all');
const gearSlot = ref<'all' | 'weapon' | 'armor' | 'helm' | 'accessory'>('all');

const guildCamps = computed(() =>
  props.guild
    ? props.save.baseCamps.filter((b) => b.guildId === props.guild?.guildId)
    : props.save.baseCamps
);

const ownedSchematicSet = computed(() => {
  const set = new Set<string>(props.player.ownedSchematicItemIds);
  for (const camp of guildCamps.value) {
    for (const sid of camp.storedSchematicItemIds) set.add(sid);
  }
  return set;
});

const filteredSchematics = computed(() => {
  const kw = gearSearch.value.trim().toLowerCase();
  return props.gameData.schematics.filter((sc) => {
    if (props.techFilterEnabled && (sc.unlockTechLevel ?? 1) > props.player.level + 5) return false;
    if (gearRarity.value !== 'all' && sc.rarity !== gearRarity.value) return false;
    if (gearSlot.value !== 'all' && sc.slotType !== gearSlot.value) return false;
    if (!kw) return true;
    return `${sc.nameZh} ${sc.nameEn} ${sc.dropSourceZh} ${sc.itemId}`.toLowerCase().includes(kw);
  });
});

function onPickerSelect(speciesId: string) {
  if (pickerTargetField.value === 'A') comboParentA.value = speciesId;
  else if (pickerTargetField.value === 'B') comboParentB.value = speciesId;
  else if (pickerTargetField.value === 'T') comboTarget.value = speciesId;
  pickerTargetField.value = null;
}

const isZh = computed(() => props.lang === 'zh');
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <div>
        <h1 class="wb-page-title">{{ isZh ? '帕鲁百科与整合攻略库' : 'Palpagos Encyclopedia & Strategy Codex' }}</h1>
        <p class="wb-page-sub">
          {{
            isZh
              ? '打通 297 只帕鲁图鉴、离线配种正反全表、420 词条/技能果实、终局装备与实档所持状态'
              : 'Integrated 297 Paldex, full breeding formulas, 420 passives & skill fruits, and endgame gear linked to your live save'
          }}
        </p>
      </div>
      <div style="display: flex; gap: 8px; flex-wrap: wrap;">
        <span class="wb-pill-stat">{{ gameData.species.length }} {{ isZh ? '物种' : 'Pals' }}</span>
        <span class="wb-pill-stat">{{ gameData.activeSkills?.length ?? 0 }} {{ isZh ? '主动技能' : 'Active Skills' }}</span>
        <span class="wb-pill-stat">{{ gameData.schematics.length }} {{ isZh ? '高阶图纸' : 'Schematics' }}</span>
      </div>
    </div>

    <n-tabs v-model:value="subTab" type="segment" animated>
      <!-- Tab 1: 帕鲁全图鉴 -->
      <n-tab-pane name="paldex" :tab="isZh ? `帕鲁全图鉴 (${filteredSpecies.length})` : `Paldex (${filteredSpecies.length})`">
        <div class="wb-card" style="padding: 12px 14px; margin-bottom: 14px; display: flex; flex-direction: column; gap: 10px;">
          <div style="display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between;">
            <n-input
              v-model:value="palSearch"
              size="small"
              clearable
              style="width: 280px;"
              :placeholder="isZh ? '搜名称 / 编号 / 伙伴技能...' : 'Search Pal / No. / Partner Skill...'"
              @update:value="paldexPage = 1"
            >
              <template #prefix><Search :size="13" /></template>
            </n-input>
            <div style="display: flex; align-items: center; gap: 12px;">
              <label
                style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer; user-select: none;"
                @click="palIncompleteTwelveOnly = !palIncompleteTwelveOnly; paldexPage = 1"
              >
                <n-switch :value="palIncompleteTwelveOnly" size="small" @update:value="(v) => { palIncompleteTwelveOnly = v; paldexPage = 1; }" @click.stop />
                <span class="wb-muted" style="font-size: 12px;">{{ isZh ? '仅看未满 12 捕' : 'Capture < 12' }}</span>
              </label>
              <n-button
                v-if="palElementFilter !== 'all' || palWorkFilter !== 'all' || palSearch || palIncompleteTwelveOnly"
                size="tiny"
                quaternary
                type="info"
                @click="palElementFilter = 'all'; palWorkFilter = 'all'; palSearch = ''; palIncompleteTwelveOnly = false; paldexPage = 1;"
              >
                {{ isZh ? '重置筛选' : 'Reset' }}
              </n-button>
            </div>
          </div>

          <!-- 属性图标平铺快选（对齐配种弹窗直观交互） -->
          <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px;">
            <span class="wb-muted" style="font-size: 11.5px; min-width: 34px;">{{ isZh ? '属性' : 'Elem' }}</span>
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': palElementFilter === 'all' }"
              style="padding: 3px 9px; font-size: 11.5px;"
              @click="palElementFilter = 'all'; paldexPage = 1"
            >
              {{ isZh ? '全部' : 'All' }}
            </button>
            <button
              v-for="el in ELEMENT_KEYS"
              :key="el"
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': palElementFilter === el }"
              style="padding: 3px 9px; font-size: 11.5px;"
              @click="palElementFilter = palElementFilter === el ? 'all' : el; paldexPage = 1"
            >
              <img :src="getElementIcon(el)" alt="" style="width: 14px; height: 14px;" />
              <span>{{ getElementLabel(el, lang) }}</span>
            </button>
          </div>

          <!-- 工作适应性图标平铺快选 -->
          <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px;">
            <span class="wb-muted" style="font-size: 11.5px; min-width: 34px;">{{ isZh ? '工种' : 'Work' }}</span>
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': palWorkFilter === 'all' }"
              style="padding: 3px 9px; font-size: 11.5px;"
              @click="palWorkFilter = 'all'; paldexPage = 1"
            >
              {{ isZh ? '全部' : 'All' }}
            </button>
            <button
              v-for="wk in WORK_KEYS"
              :key="wk"
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': palWorkFilter === wk }"
              style="padding: 3px 9px; font-size: 11.5px;"
              @click="palWorkFilter = palWorkFilter === wk ? 'all' : wk; paldexPage = 1"
            >
              <img :src="getWorkIcon(wk)" alt="" style="width: 14px; height: 14px;" />
              <span>{{ getWorkLabel(wk, lang) }}</span>
            </button>
          </div>
        </div>

        <div class="wb-card-grid-4">
          <n-card
            v-for="sp in pagedSpecies"
            :key="sp.id"
            size="small"
            style="cursor: pointer; transition: border-color 0.15s ease;"
            @click="openPalDetail(sp)"
          >
            <div style="display: flex; gap: 10px; align-items: center;">
              <PalAvatar :species="sp" :species-id="sp.id" :size="48" />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 4px;">
                  <strong style="font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                    #{{ sp.zukanIndex }} {{ isZh ? sp.nameZh : sp.nameEn }}
                  </strong>
                  <div style="display: inline-flex; gap: 3px; flex-shrink: 0;">
                    <img
                      v-for="el in sp.elements"
                      :key="el"
                      :src="getElementIcon(el)"
                      :title="getElementLabel(el, lang)"
                      style="width: 16px; height: 16px;"
                    />
                  </div>
                </div>
                <div style="display: flex; gap: 4px; flex-wrap: wrap; margin-top: 4px;">
                  <span
                    v-for="(lv, wk) in sp.workSuitability"
                    :key="wk"
                    style="display: inline-flex; align-items: center; gap: 2px; font-size: 11px; color: #cbd5e1; background: rgba(148,163,184,0.1); padding: 1px 5px; border-radius: 4px;"
                  >
                    <img :src="getWorkIcon(String(wk))" style="width: 12px; height: 12px;" />
                    {{ lv }}
                  </span>
                </div>
                <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 6px; font-size: 11px;">
                  <span
                    class="tabular-nums"
                    :style="{ color: getCaptureCount(sp.id) >= 12 ? '#6ee7b7' : '#fcd34d' }"
                  >
                    {{ isZh ? '捕获' : 'Cap' }} {{ Math.min(12, getCaptureCount(sp.id)) }}/12
                  </span>
                  <span class="wb-muted tabular-nums">
                    {{
                      getPalBestStats(sp.id).count > 0
                        ? `${isZh ? '箱内' : 'Box'} ${getPalBestStats(sp.id).count}${isZh ? '只' : ''} · IV ${getPalBestStats(sp.id).maxIv}`
                        : (isZh ? '箱内暂无' : 'Not in box')
                    }}
                  </span>
                </div>
              </div>
            </div>
          </n-card>
        </div>

        <div v-if="filteredSpecies.length > PALDEX_PAGE_SIZE" style="display: flex; justify-content: center; margin-top: 14px;">
          <n-pagination
            v-model:page="paldexPage"
            :page-size="PALDEX_PAGE_SIZE"
            :item-count="filteredSpecies.length"
            size="small"
          />
        </div>
      </n-tab-pane>

      <!-- Tab 2: 配种公式百科（正反双查） -->
      <n-tab-pane name="combos" :tab="isZh ? '配种公式百科（正反查）' : 'Breeding Calculator & Lookup'">
        <div class="wb-card-grid-2" style="align-items: start;">
          <!-- 正查：A × B = ? -->
          <n-card :title="isZh ? '正向试配：已知双亲查子代' : 'Forward Lookup: Parent A × Parent B'">
            <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
              <n-button secondary @click="pickerTargetField = 'A'">
                {{ formatSpeciesDisplayName(comboParentA, speciesMap, lang) }}
              </n-button>
              <span class="wb-muted">×</span>
              <n-button secondary @click="pickerTargetField = 'B'">
                {{ formatSpeciesDisplayName(comboParentB, speciesMap, lang) }}
              </n-button>
              <ArrowRight :size="16" class="wb-muted" />
              <div
                v-if="forwardBreedingResult.child"
                style="display: inline-flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);"
              >
                <PalAvatar :species="forwardBreedingResult.child" :species-id="forwardBreedingResult.child.id" :size="34" />
                <div>
                  <strong style="font-size: 13.5px;">
                    {{ isZh ? forwardBreedingResult.child.nameZh : forwardBreedingResult.child.nameEn }}
                  </strong>
                  <div>
                    <n-tag size="tiny" :bordered="false" :type="forwardBreedingResult.isUnique ? 'warning' : 'info'">
                      {{ forwardBreedingResult.isUnique ? (isZh ? '特殊固定配方' : 'Unique Formula') : `Rank ${forwardBreedingResult.child.combiRank}` }}
                    </n-tag>
                  </div>
                </div>
              </div>
            </div>
            <div style="margin-top: 14px; display: flex; justify-content: space-between; align-items: center;">
              <span class="wb-muted" style="font-size: 12px;">
                {{ isZh ? '依据 Palworld 配种力均值公式与 261 条特殊配方实时计算' : 'Computed via CombiRank average & 261 unique rules' }}
              </span>
              <n-button
                v-if="forwardBreedingResult.child"
                size="small"
                type="info"
                secondary
                @click="emit('breed-target', forwardBreedingResult.child.id)"
              >
                <template #icon><GitFork :size="13" /></template>
                {{ isZh ? '用实档词条算多代路线' : 'Solve with Save Inventory' }}
              </n-button>
            </div>
          </n-card>

          <!-- 反查：? × ? = Target -->
          <n-card :title="isZh ? '反向查表：目标帕鲁可用双亲' : 'Reverse Lookup: All Parent Pairs'">
            <template #header-extra>
              <n-button size="small" type="primary" secondary @click="pickerTargetField = 'T'">
                {{ isZh ? '切换目标：' : 'Target: ' }}{{ formatSpeciesDisplayName(comboTarget, speciesMap, lang) }}
              </n-button>
            </template>
            <div v-if="reverseRecipesForTarget.length === 0" class="wb-muted">
              {{ isZh ? '该物种仅支持同种配对或野外捕捉。' : 'Only same-species breeding or wild capture.' }}
            </div>
            <div v-else style="display: flex; flex-direction: column; gap: 7px; max-height: 430px; overflow-y: auto;">
              <div
                v-for="(row, rIdx) in reverseRecipesForTarget"
                :key="rIdx"
                style="display: flex; align-items: center; justify-content: space-between; padding: 7px 10px; border-radius: 8px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); font-size: 12.5px;"
              >
                <div style="display: flex; align-items: center; gap: 6px; min-width: 0;">
                  <PalAvatar :species="row.a" :species-id="row.a.id" :size="24" />
                  <span>{{ isZh ? row.a.nameZh : row.a.nameEn }}</span>
                  <span class="wb-muted">×</span>
                  <PalAvatar :species="row.b" :species-id="row.b.id" :size="24" />
                  <span>{{ isZh ? row.b.nameZh : row.b.nameEn }}</span>
                </div>
                <div style="display: flex; gap: 5px; flex-shrink: 0;">
                  <n-tag v-if="row.isUnique" size="tiny" type="warning" :bordered="false">
                    {{ isZh ? '固定配方' : 'Unique' }}
                  </n-tag>
                  <n-tag v-if="row.ownedPairScore === 2" size="tiny" type="success" :bordered="false">
                    {{ isZh ? '双亲已有' : 'Both Owned' }}
                  </n-tag>
                  <n-tag v-else-if="row.ownedPairScore === 1" size="tiny" type="info" :bordered="false">
                    {{ isZh ? '已有1亲' : '1 Owned' }}
                  </n-tag>
                </div>
              </div>
            </div>
          </n-card>
        </div>
      </n-tab-pane>

      <!-- Tab 3: 被动词条 & 主动技能（含果实） -->
      <n-tab-pane name="skills" :tab="isZh ? '词条与技能果实百科' : 'Passives & Skill Fruits'">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 12px;">
          <n-radio-group v-model:value="skillSubMode" size="small">
            <n-radio-button value="passive">{{ isZh ? `被动词条 (${gameData.passives.length})` : `Passives (${gameData.passives.length})` }}</n-radio-button>
            <n-radio-button value="active">{{ isZh ? `主动技能与果实 (${gameData.activeSkills?.length ?? 0})` : `Active Skills (${gameData.activeSkills?.length ?? 0})` }}</n-radio-button>
          </n-radio-group>
        </div>

        <!-- 3A. 被动词条 + 仓库反查 -->
        <div v-if="skillSubMode === 'passive'" class="wb-card-grid-2" style="align-items: start;">
          <n-card :title="isZh ? '纯帕鲁词条图鉴（已剔除装备与废案，点击反查持宠）' : 'Pal Passives Directory (Click to Find Owned Pals)'">
            <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; align-items: center;">
              <n-input v-model:value="passiveSearch" size="small" clearable style="flex: 1; min-width: 160px;" :placeholder="isZh ? '搜词条名或效果...' : 'Search passive...'" />
              <n-radio-group v-model:value="passiveTierFilter" size="small">
                <n-radio-button value="all">{{ isZh ? '全部' : 'All' }}</n-radio-button>
                <n-radio-button value="rainbow">{{ isZh ? '虹色' : 'Rainbow' }}</n-radio-button>
                <n-radio-button value="gold">{{ isZh ? '金色' : 'Gold' }}</n-radio-button>
                <n-radio-button value="white">{{ isZh ? '白色' : 'White' }}</n-radio-button>
                <n-radio-button value="negative">{{ isZh ? '负面' : 'Neg' }}</n-radio-button>
              </n-radio-group>
            </div>
            <div style="max-height: 480px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px;">
              <div
                v-for="p in filteredPassives.slice(0, 140)"
                :key="p.id"
                style="padding: 8px 10px; border-radius: 8px; cursor: pointer; border: 1px solid var(--wb-border); background: var(--wb-surface-2);"
                :style="focusedPassiveId === p.id ? { borderColor: '#38bdf8' } : {}"
                @click="focusedPassiveId = p.id"
              >
                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <PassiveBadge :skill-id="p.id" :skill-map="passiveMap" :lang="lang" />
                  <span class="wb-muted" style="font-size: 11px;">{{ p.id }}</span>
                </div>
                <div class="wb-muted" style="font-size: 11.5px; margin-top: 4px;">
                  {{ stripUeRichText(isZh ? p.descZh : p.descEn) }}
                </div>
              </div>
            </div>
          </n-card>

          <n-card :title="isZh ? `实档持有此词条的帕鲁 (${palsWithFocusedPassive.length})` : `Owned Pals with Passive (${palsWithFocusedPassive.length})`">
            <n-empty v-if="palsWithFocusedPassive.length === 0" :description="isZh ? '当前存档仓库内暂未找到携带该词条的帕鲁' : 'No owned Pal carries this passive'" />
            <div v-else style="display: flex; flex-direction: column; gap: 8px; max-height: 520px; overflow-y: auto;">
              <div
                v-for="pal in palsWithFocusedPassive"
                :key="pal.instanceId"
                style="display: flex; justify-content: space-between; align-items: center; padding: 8px 10px; border-radius: 8px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);"
              >
                <div style="display: flex; align-items: center; gap: 8px;">
                  <PalAvatar :species="speciesMap.get(pal.speciesId)" :species-id="pal.speciesId" :size="32" />
                  <div>
                    <strong style="font-size: 13px;">{{ formatSpeciesDisplayName(pal.speciesId, speciesMap, lang) }}</strong>
                    <div class="wb-muted" style="font-size: 11.5px;">
                      Lv.{{ pal.level }} · {{ formatPalContainerLabel(pal.location, lang) }}
                    </div>
                  </div>
                </div>
                <n-button size="tiny" secondary type="info" @click="emit('locate-pal', pal)">
                  <template #icon><LocateFixed :size="12" /></template>
                  {{ isZh ? '在全库高亮' : 'Locate' }}
                </n-button>
              </div>
            </div>
          </n-card>
        </div>

        <!-- 3B. 主动技能与技能果实 -->
        <div v-else>
          <div class="wb-card" style="padding: 12px 14px; margin-bottom: 12px; display: flex; flex-direction: column; gap: 10px;">
            <div style="display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between;">
              <n-input v-model:value="activeSearch" size="small" clearable style="width: 260px;" :placeholder="isZh ? '搜技能名或说明...' : 'Search skill...'" />
              <label
                style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer; user-select: none;"
                @click="activeFruitOnly = !activeFruitOnly"
              >
                <n-switch :value="activeFruitOnly" size="small" @update:value="(v) => (activeFruitOnly = v)" @click.stop />
                <span class="wb-muted" style="font-size: 12px;">{{ isZh ? '仅看技能果实可学' : 'Has Skill Fruit' }}</span>
              </label>
            </div>
            <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px;">
              <button
                type="button"
                class="wb-layer-chip"
                :class="{ 'is-active': activeElementFilter === 'all' }"
                style="padding: 3px 9px; font-size: 11.5px;"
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
                style="padding: 3px 9px; font-size: 11.5px;"
                @click="activeElementFilter = activeElementFilter === el ? 'all' : el"
              >
                <img :src="getElementIcon(el)" alt="" style="width: 14px; height: 14px;" />
                <span>{{ getElementLabel(el, lang) }}</span>
              </button>
            </div>
          </div>
          <div class="wb-card-grid-3">
            <n-card v-for="sk in filteredActiveSkills.slice(0, 90)" :key="sk.id" size="small">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                <span style="display: inline-flex; align-items: center; gap: 6px;">
                  <img v-if="sk.element !== 'None'" :src="getElementIcon(sk.element)" style="width: 16px; height: 16px;" />
                  <strong style="font-size: 13.5px;">{{ isZh ? sk.nameZh : sk.nameEn }}</strong>
                </span>
                <div style="display: inline-flex; gap: 4px;">
                  <n-tag v-if="sk.hasSkillFruit" size="tiny" type="success" :bordered="false">
                    {{ isZh ? '果实可学' : 'Skill Fruit' }}
                  </n-tag>
                  <n-tag v-if="sk.isUnique" size="tiny" type="warning" :bordered="false">
                    {{ isZh ? '专属技' : 'Unique' }}
                  </n-tag>
                </div>
              </div>
              <div class="wb-muted tabular-nums" style="font-size: 11.5px; margin-top: 5px;">
                {{ isZh ? '威力' : 'Power' }} {{ sk.power }} · CT {{ sk.cooldown }}s
              </div>
              <div class="wb-muted" style="font-size: 11.5px; margin-top: 4px; line-height: 1.4;">
                {{ isZh ? sk.descZh : sk.descEn }}
              </div>
            </n-card>
          </div>
        </div>
      </n-tab-pane>

      <!-- Tab 4: 终局装备与图纸百科 -->
      <n-tab-pane name="gear" :tab="isZh ? `高阶图纸与装备数据 (${filteredSchematics.length})` : `Schematics & Gear (${filteredSchematics.length})`">
        <div class="wb-card" style="padding: 12px 14px; margin-bottom: 12px; display: flex; flex-wrap: wrap; gap: 10px; align-items: center;">
          <n-input v-model:value="gearSearch" size="small" clearable style="width: 240px;" :placeholder="isZh ? '搜图纸或掉落来源...' : 'Search gear / drop source...'" />
          <n-radio-group v-model:value="gearRarity" size="small">
            <n-radio-button value="all">{{ isZh ? '全部品质' : 'All' }}</n-radio-button>
            <n-radio-button value="legendary">{{ isZh ? '传奇' : 'Legendary' }}</n-radio-button>
            <n-radio-button value="epic">{{ isZh ? '史诗' : 'Epic' }}</n-radio-button>
          </n-radio-group>
          <n-radio-group v-model:value="gearSlot" size="small">
            <n-radio-button value="all">{{ isZh ? '全部部位' : 'All' }}</n-radio-button>
            <n-radio-button value="weapon">{{ isZh ? '武器' : 'Weapon' }}</n-radio-button>
            <n-radio-button value="armor">{{ isZh ? '防具' : 'Armor' }}</n-radio-button>
            <n-radio-button value="helm">{{ isZh ? '头盔' : 'Helm' }}</n-radio-button>
            <n-radio-button value="accessory">{{ isZh ? '饰品' : 'Accessory' }}</n-radio-button>
          </n-radio-group>
        </div>
        <div class="wb-card-grid-3">
          <n-card v-for="sc in filteredSchematics.slice(0, 90)" :key="sc.itemId" size="small">
            <div style="display: flex; gap: 10px; align-items: flex-start;">
              <img
                :src="sc.iconPath || './icons/map/treasure_chest.webp'"
                alt=""
                style="width: 40px; height: 40px; border-radius: 8px; background: var(--wb-surface-2); object-fit: contain; flex-shrink: 0;"
              />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                  <strong style="font-size: 13.5px;">{{ isZh ? sc.nameZh : sc.nameEn }}</strong>
                  <n-tag size="tiny" :bordered="false" :type="ownedSchematicSet.has(sc.itemId) ? 'success' : 'warning'">
                    {{ ownedSchematicSet.has(sc.itemId) ? (isZh ? '已拥有' : 'Owned') : (isZh ? '未获取' : 'Missing') }}
                  </n-tag>
                </div>
                <div class="wb-muted tabular-nums" style="font-size: 11px; margin-top: 3px;">
                  {{ sc.rarity === 'legendary' ? (isZh ? '传奇' : 'Legendary') : (isZh ? '史诗' : 'Epic') }}
                  <span v-if="sc.unlockTechLevel"> · Lv.{{ sc.unlockTechLevel }}</span>
                  <span v-if="sc.physicalAtk"> · {{ isZh ? '攻击' : 'ATK' }} {{ sc.physicalAtk }}</span>
                  <span v-if="sc.physicalDef"> · {{ isZh ? '防御' : 'DEF' }} {{ sc.physicalDef }}</span>
                  <span v-if="sc.hpValue"> · HP +{{ sc.hpValue }}</span>
                </div>
                <div class="wb-muted" style="font-size: 11.5px; margin-top: 4px; line-height: 1.4;">
                  {{ sc.dropSourceZh }}
                </div>
                <div style="margin-top: 6px;">
                  <n-button size="tiny" secondary type="info" @click="emit('locate-schematic', sc.relatedMarkerGuid)">
                    <template #icon><Compass :size="12" /></template>
                    {{ isZh ? '在雷达看掉落宝箱' : 'View Drop on Map' }}
                  </n-button>
                </div>
              </div>
            </div>
          </n-card>
        </div>
      </n-tab-pane>
    </n-tabs>

    <!-- 帕鲁全图鉴详情弹窗 -->
    <n-modal
      v-model:show="showPalDetailModal"
      preset="card"
      style="width: min(760px, 94vw);"
      :title="selectedSpecies ? `#${selectedSpecies.zukanIndex} ${isZh ? selectedSpecies.nameZh : selectedSpecies.nameEn}` : ''"
    >
      <div v-if="selectedSpecies" style="display: flex; flex-direction: column; gap: 14px;">
        <div style="display: flex; gap: 14px; align-items: center; flex-wrap: wrap;">
          <PalAvatar :species="selectedSpecies" :species-id="selectedSpecies.id" :size="68" />
          <div style="flex: 1; min-width: 220px;">
            <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap;">
              <span
                v-for="el in selectedSpecies.elements"
                :key="el"
                class="wb-pill-stat"
              >
                <img :src="getElementIcon(el)" style="width: 14px; height: 14px;" />
                {{ getElementLabel(el, lang) }}
              </span>
              <span class="wb-pill-stat tabular-nums">CombiRank {{ selectedSpecies.combiRank }}</span>
              <span class="wb-pill-stat tabular-nums">
                {{ isZh ? '12捕' : 'Cap' }} {{ Math.min(12, getCaptureCount(selectedSpecies.id)) }}/12
              </span>
            </div>
            <div class="wb-muted tabular-nums" style="font-size: 12px; margin-top: 8px;">
              HP {{ selectedSpecies.baseHp ?? '--' }} · {{ isZh ? '攻击' : 'ATK' }} {{ selectedSpecies.baseAttack ?? '--' }} · {{ isZh ? '防御' : 'DEF' }} {{ selectedSpecies.baseDefense ?? '--' }} · {{ isZh ? '食量' : 'Food' }} {{ selectedSpecies.foodAmount }}
            </div>
          </div>
          <div style="display: flex; gap: 6px; flex-wrap: wrap;">
            <n-button size="small" type="primary" secondary @click="showPalDetailModal = false; emit('breed-target', selectedSpecies.id)">
              <template #icon><GitFork :size="13" /></template>
              {{ isZh ? '算配种路线' : 'Breed Solver' }}
            </n-button>
            <n-button
              v-if="bossSpeciesSet.has(selectedSpecies.id.toLowerCase())"
              size="small"
              type="info"
              secondary
              @click="showPalDetailModal = false; emit('locate-boss', selectedSpecies.id)"
            >
              <template #icon><Compass :size="13" /></template>
              {{ isZh ? '雷达看头目' : 'Boss Map' }}
            </n-button>
          </div>
        </div>

        <div style="padding: 10px 12px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);">
          <div style="display: flex; align-items: center; gap: 6px; font-weight: 600; font-size: 13px;">
            <Sparkles :size="14" style="color: #f5b942;" />
            {{ isZh ? '伙伴技能：' : 'Partner Skill: ' }}{{ (isZh ? selectedSpecies.partnerSkillNameZh : selectedSpecies.partnerSkillNameEn) || '--' }}
          </div>
          <div class="wb-muted" style="font-size: 12px; margin-top: 4px; line-height: 1.5;">
            {{ isZh ? selectedSpecies.partnerSkillDescZh : selectedSpecies.partnerSkillDescEn }}
          </div>
        </div>

        <div v-if="(selectedSpecies.learnset?.length ?? 0) > 0">
          <div style="font-size: 12.5px; font-weight: 600; margin-bottom: 6px; display: flex; align-items: center; gap: 6px;">
            <Swords :size="14" style="color: #fb7185;" />
            {{ isZh ? '升级可学主动技能' : 'Level-up Active Skills' }}
          </div>
          <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 6px;">
            <div
              v-for="ls in selectedSpecies.learnset"
              :key="ls.skillId"
              style="padding: 6px 8px; border-radius: 8px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); font-size: 12px;"
            >
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <span style="display: inline-flex; align-items: center; gap: 4px;">
                  <img
                    v-if="activeSkillMap.get(ls.skillId)?.element && activeSkillMap.get(ls.skillId)?.element !== 'None'"
                    :src="getElementIcon(activeSkillMap.get(ls.skillId)!.element as PalElementType)"
                    style="width: 13px; height: 13px;"
                  />
                  <strong>{{ (isZh ? activeSkillMap.get(ls.skillId)?.nameZh : activeSkillMap.get(ls.skillId)?.nameEn) ?? ls.skillId }}</strong>
                </span>
                <span class="wb-muted tabular-nums">Lv.{{ ls.level }}</span>
              </div>
              <div v-if="activeSkillMap.get(ls.skillId)" class="wb-muted tabular-nums" style="font-size: 11px; margin-top: 2px;">
                {{ isZh ? '威力' : 'Pwr' }} {{ activeSkillMap.get(ls.skillId)!.power }} · CT {{ activeSkillMap.get(ls.skillId)!.cooldown }}s
              </div>
            </div>
          </div>
        </div>

        <div v-if="getPalBestStats(selectedSpecies.id).count > 0">
          <div style="font-size: 12.5px; font-weight: 600; margin-bottom: 6px;">
            {{ isZh ? `实档持有列表 (${getPalBestStats(selectedSpecies.id).count} 只)` : `Owned in Save (${getPalBestStats(selectedSpecies.id).count})` }}
          </div>
          <div style="display: flex; flex-direction: column; gap: 6px; max-height: 180px; overflow-y: auto;">
            <div
              v-for="pal in getPalBestStats(selectedSpecies.id).list.slice(0, 12)"
              :key="pal.instanceId"
              style="display: flex; justify-content: space-between; align-items: center; padding: 6px 10px; border-radius: 8px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); font-size: 12px;"
            >
              <span>
                Lv.{{ pal.level }} · {{ formatPalContainerLabel(pal.location, lang) }} · IV {{ pal.ivs.hp }}/{{ pal.ivs.shot }}/{{ pal.ivs.defense }}
                <span v-if="pal.awakeningTier > 0" style="color: #fcd34d;"> · +{{ pal.awakeningTier }}</span>
              </span>
              <n-button size="tiny" secondary type="info" @click="showPalDetailModal = false; emit('locate-pal', pal)">
                <template #icon><LocateFixed :size="12" /></template>
                {{ isZh ? '高亮定位' : 'Locate' }}
              </n-button>
            </div>
          </div>
        </div>
      </div>
    </n-modal>

    <PalPickerModal
      :show="pickerTargetField !== null"
      :species-list="gameData.species"
      :owned-counts="{}"
      :lang="lang"
      :selected-id="pickerTargetField === 'A' ? comboParentA : pickerTargetField === 'B' ? comboParentB : comboTarget"
      @update:show="(v) => { if (!v) pickerTargetField = null; }"
      @select="onPickerSelect"
    />
  </div>
</template>
