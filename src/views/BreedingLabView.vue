<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NAlert, NButton, NCard, NProgress, NRadioButton, NRadioGroup, NSwitch, NTabs, NTabPane, NTag, NSpace } from 'naive-ui';
import { ArrowRight, CheckCircle2, ChevronDown, GitFork, Plus, ShieldAlert, SlidersHorizontal, X } from 'lucide-vue-next';
import type { GameDataBundle, PalSpecies } from '@/contracts/game-data';
import type { ParsedPalInstance, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import type { BreedingSolveResult, BreedingStepNode } from '@/contracts/workers';
import { auditSupremeBossReadiness, solveBreedingPath } from '@/services/workbench-engine';
import { buildSpeciesLookup } from '@/workers/base-audit.core';
import { formatSpeciesDisplayName } from '@/utils/display-names';
import { getElementIcon, getElementLabel } from '@/utils/work-icons';
import PassiveBadge from '@/components/PassiveBadge.vue';
import PalAvatar from '@/components/PalAvatar.vue';
import PalPickerModal from '@/components/PalPickerModal.vue';
import PassivePickerModal from '@/components/PassivePickerModal.vue';

const props = defineProps<{
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  gameData: GameDataBundle;
  techFilterEnabled: boolean;
  initialTargetSpeciesId?: string;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'locate-pal', pal: ParsedPalInstance): void;
}>();

const activeSubTab = ref<'breeding' | 'lookup' | 'supreme'>('breeding');
const targetSpeciesId = ref(props.initialTargetSpeciesId || 'Anubis');
watch(
  () => props.initialTargetSpeciesId,
  (id) => {
    if (id) {
      targetSpeciesId.value = id;
      activeSubTab.value = 'breeding';
    }
  }
);
const requiredPassiveIds = ref<string[]>(['CraftSpeed_up2', 'CraftSpeed_up3']);
const inventoryOnly = ref(true);
const prioritizeHighIv = ref(false);
const maxGenerations = ref<2 | 3 | 4>(3);
const showPalPicker = ref(false);
const showPassivePicker = ref(false);
const solving = ref(false);
const result = ref<BreedingSolveResult | null>(null);

// 配种公式正反查（从百科合并至此）
const comboParentA = ref('LazyDragon');
const comboParentB = ref('ElecCat');
const comboTarget = ref('Anubis');
const lookupPickerField = ref<'A' | 'B' | 'T' | null>(null);

const selectedBossId = ref(props.gameData.supremeBosses[0]?.id ?? '');

function applyPreset(speciesId: string, passives: string[]) {
  targetSpeciesId.value = speciesId;
  requiredPassiveIds.value = passives.slice(0, 4);
}

const targetSpeciesObj = computed(() => speciesMap.value.get(targetSpeciesId.value));

const filteredSpeciesList = computed(() =>
  props.gameData.species.filter(
    (s) => !props.techFilterEnabled || (s.unlockTechLevel ?? 1) <= props.player.level + 8
  )
);

const ownedSpeciesCounts = computed(() => {
  const map: Record<string, number> = {};
  for (const pal of props.save.pals) {
    const key = speciesMap.value.get(pal.speciesId)?.id ?? pal.speciesId;
    map[key] = (map[key] ?? 0) + 1;
  }
  return map;
});

const ownedPassiveCounts = computed(() => {
  const map: Record<string, number> = {};
  for (const pal of props.save.pals) {
    const uniq = new Set(pal.passiveIds);
    for (const pid of uniq) {
      map[pid] = (map[pid] ?? 0) + 1;
    }
  }
  return map;
});

function removeRequiredPassive(pid: string) {
  requiredPassiveIds.value = requiredPassiveIds.value.filter((x) => x !== pid);
}

function updateRequiredPassives(nextIds: string[]) {
  requiredPassiveIds.value = Array.from(new Set(nextIds)).slice(0, 4);
}

const speciesMap = computed(() => buildSpeciesLookup(props.gameData.species));
const passiveMap = computed(() => new Map(props.gameData.passives.map((p) => [p.id, p])));
const activeSkillMap = computed(() => {
  const map = new Map<string, { nameZh: string; nameEn: string; element: string }>();
  for (const s of props.gameData.activeSkills ?? []) {
    map.set(s.id, s);
    map.set(s.id.toLowerCase(), s);
  }
  return map;
});

function formatActiveSkillName(rawId: string): string {
  const clean = rawId.replace(/^EPalWazaID::/i, '').trim();
  const hit = activeSkillMap.value.get(clean) ?? activeSkillMap.value.get(clean.toLowerCase());
  if (!hit) return clean;
  return props.lang === 'zh' ? hit.nameZh : hit.nameEn;
}

// 正反配种公式查表计算
const uniqueComboPairMap = computed(() => {
  const map = new Map<string, string>();
  for (const u of props.gameData.uniqueCombos) {
    map.set(`${u.parentA.toLowerCase()}|${u.parentB.toLowerCase()}`, u.child);
    map.set(`${u.parentB.toLowerCase()}|${u.parentA.toLowerCase()}`, u.child);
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
  if (uniqId) return { child: speciesMap.value.get(uniqId) ?? null, isUnique: true };
  if (a.id === b.id) return { child: a, isUnique: false };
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
  const seen = new Set<string>();
  for (const u of props.gameData.uniqueCombos) {
    if (u.child.toLowerCase() === target.id.toLowerCase()) {
      const a = speciesMap.value.get(u.parentA);
      const b = speciesMap.value.get(u.parentB);
      if (a && b) {
        const key = [a.id, b.id].sort().join('|');
        if (!seen.has(key)) {
          seen.add(key);
          const oa = (ownedSpeciesCounts.value[a.id] ?? 0) > 0 ? 1 : 0;
          const ob = (ownedSpeciesCounts.value[b.id] ?? 0) > 0 ? 1 : 0;
          rows.push({ a, b, isUnique: true, ownedPairScore: oa + ob });
        }
      }
    }
  }
  if (target.allowRegularBreeding && target.combiRank < 9000) {
    const pool = regularChildrenPool.value;
    const tRank = target.combiRank;
    for (let i = 0; i < pool.length; i++) {
      const a = pool[i];
      for (let j = i; j < pool.length; j++) {
        const b = pool[j];
        if (Math.abs((a.combiRank + b.combiRank + 1) / 2 - tRank) > 120) continue;
        const pred = predictBreedingChild(a.id, b.id);
        if (pred.child?.id === target.id) {
          const key = [a.id, b.id].sort().join('|');
          if (!seen.has(key)) {
            seen.add(key);
            const oa = (ownedSpeciesCounts.value[a.id] ?? 0) > 0 ? 1 : 0;
            const ob = (ownedSpeciesCounts.value[b.id] ?? 0) > 0 ? 1 : 0;
            rows.push({ a, b, isUnique: false, ownedPairScore: oa + ob });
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
  return rows.slice(0, 40);
});

function onLookupPickerSelect(speciesId: string) {
  if (lookupPickerField.value === 'A') comboParentA.value = speciesId;
  else if (lookupPickerField.value === 'B') comboParentB.value = speciesId;
  else if (lookupPickerField.value === 'T') comboTarget.value = speciesId;
  lookupPickerField.value = null;
}

const passiveLabels = computed<Record<string, string>>(() => {
  const out: Record<string, string> = {};
  for (const p of props.gameData.passives) {
    out[p.id] = p.nameZh;
  }
  return out;
});

const supremeAudit = computed(() => {
  const boss =
    props.gameData.supremeBosses.find((b) => b.id === selectedBossId.value) ??
    props.gameData.supremeBosses[0];
  if (!boss) return null;
  return auditSupremeBossReadiness(boss, props.save.pals, {
    species: props.gameData.species,
    passives: props.gameData.passives,
  });
});

let solveSeq = 0;

async function runSolve() {
  const seq = ++solveSeq;
  solving.value = true;
  try {
    const res = await solveBreedingPath(
      {
        targetSpeciesId: targetSpeciesId.value,
        requiredPassiveIds: requiredPassiveIds.value.slice(0, 4),
        inventoryOnly: inventoryOnly.value,
        maxGenerations: maxGenerations.value,
        prioritizeHighIv: prioritizeHighIv.value,
        ownedPals: props.save.pals,
        speciesList: props.gameData.species,
        uniqueCombos: props.gameData.uniqueCombos,
      },
      { passiveLabels: passiveLabels.value }
    );
    if (seq === solveSeq) {
      result.value = res;
    }
  } finally {
    if (seq === solveSeq) {
      solving.value = false;
    }
  }
}

watch(
  () => [
    targetSpeciesId.value,
    requiredPassiveIds.value.join(','),
    inventoryOnly.value,
    prioritizeHighIv.value,
    maxGenerations.value,
    props.save.pals.length,
  ],
  () => {
    void runSolve();
  },
  { immediate: true }
);

function groupNodesByGen(nodes: BreedingStepNode[]): Array<{ gen: number; items: BreedingStepNode[] }> {
  const map = new Map<number, BreedingStepNode[]>();
  for (const n of nodes) {
    const arr = map.get(n.generation) ?? [];
    arr.push(n);
    map.set(n.generation, arr);
  }
  return Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([gen, items]) => ({ gen, items }));
}

function nodeParentNames(node: BreedingStepNode, allNodes: BreedingStepNode[]): string | null {
  if (!node.parentAStepId || !node.parentBStepId) return null;
  const pa = allNodes.find((x) => x.stepId === node.parentAStepId);
  const pb = allNodes.find((x) => x.stepId === node.parentBStepId);
  if (!pa || !pb) return null;
  const na = speciesMap.value.get(pa.speciesId)?.nameZh ?? pa.speciesId;
  const nb = speciesMap.value.get(pb.speciesId)?.nameZh ?? pb.speciesId;
  return `${na} × ${nb}`;
}

function formatLocation(pal: ParsedPalInstance): string {
  if (pal.location.kind === 'palbox') {
    return `帕鲁箱 P${pal.location.boxPage ?? '?'}-${pal.location.boxSlot ?? '?'}`;
  }
  if (pal.location.kind === 'global_storage') {
    return `全局箱 P${pal.location.boxPage ?? '?'}-${pal.location.boxSlot ?? '?'}`;
  }
  if (pal.location.kind === 'base') return '据点在岗';
  if (pal.location.kind === 'party') return '随身队伍';
  return '其他位置';
}
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <div>
        <h1 class="wb-page-title">配种规划与「霸」备战</h1>
        <p class="wb-page-sub">直接按你仓库现有帕鲁算最短配种路线，并检查挑战「霸」与团本头目的主力达标情况</p>
      </div>
    </div>

    <n-tabs v-model:value="activeSubTab" type="line" animated>
    <n-tab-pane name="breeding" tab="按仓库算配种路线">
      <div style="display: flex; flex-direction: column; gap: 16px;">
        <n-card size="small" class="wb-card" :bordered="false">
          <!-- 快捷预设栏（带实机头像） -->
          <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px solid var(--wb-border);">
            <span class="wb-muted">常用目标：</span>
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': targetSpeciesId === 'Anubis' }"
              @click="applyPreset('Anubis', ['CraftSpeed_up2', 'CraftSpeed_up3'])"
            >
              <PalAvatar :species="speciesMap.get('Anubis')" species-id="Anubis" :size="20" :show-element="false" />
              <span>工匠阿努比斯</span>
            </button>
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': targetSpeciesId === 'JetDragon' }"
              @click="applyPreset('JetDragon', ['MoveSpeed_up_3', 'Legend'])"
            >
              <PalAvatar :species="speciesMap.get('JetDragon')" species-id="JetDragon" :size="20" :show-element="false" />
              <span>极速空涡龙</span>
            </button>
            <button
              type="button"
              class="wb-layer-chip"
              :class="{ 'is-active': targetSpeciesId === 'KingWhale' }"
              @click="applyPreset('KingWhale', ['PAL_ALLAttack_up2', 'Defense_up2'])"
            >
              <PalAvatar :species="speciesMap.get('KingWhale')" species-id="KingWhale" :size="20" :show-element="false" />
              <span>「霸」备战奥沧鲸</span>
            </button>
          </div>

          <!-- 两列可视化触发器：左侧目标帕鲁弹窗卡 + 右侧 4 词条槽位面板（小屏自动单列） -->
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr)); gap: 14px; align-items: stretch;">
            <!-- 目标帕鲁弹窗按钮 -->
            <div style="display: flex; flex-direction: column; gap: 6px;">
              <div class="wb-muted">目标子代帕鲁（点击弹窗按头像 / 属性 / 工种筛选）</div>
              <button
                type="button"
                class="wb-card-interactive"
                style="flex: 1; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px; border-radius: 10px; background: rgba(14, 24, 27, 0.78); border: 1px solid rgba(45, 212, 191, 0.34); cursor: pointer; text-align: left;"
                @click="showPalPicker = true"
              >
                <div style="display: flex; align-items: center; gap: 11px; min-width: 0;">
                  <PalAvatar :species="targetSpeciesObj" :species-id="targetSpeciesId" :size="44" />
                  <div style="min-width: 0;">
                    <div style="display: flex; align-items: center; gap: 6px;">
                      <strong style="font-size: 14.5px; color: #f8fafc;">
                        {{ formatSpeciesDisplayName(targetSpeciesId, speciesMap, lang) }}
                      </strong>
                      <span v-if="targetSpeciesObj" class="wb-muted tabular-nums" style="font-size: 11.5px;">
                        #{{ targetSpeciesObj.zukanIndex }}
                      </span>
                    </div>
                    <div class="wb-muted" style="font-size: 12px; margin-top: 2px;">
                      仓库现有 {{ ownedSpeciesCounts[targetSpeciesObj?.id ?? targetSpeciesId] ?? 0 }} 只 ·
                      配种值 {{ targetSpeciesObj?.combiRank ?? '?' }} ·
                      {{ targetSpeciesObj?.allowRegularBreeding ? '常规可合成' : '仅限同种/固定配方' }}
                    </div>
                  </div>
                </div>
                <span style="display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: var(--wb-accent); white-space: nowrap; flex-shrink: 0;">
                  更换 <ChevronDown :size="14" />
                </span>
              </button>
            </div>

            <!-- 期望必带词条 4 槽位区 -->
            <div style="display: flex; flex-direction: column; gap: 6px;">
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <span class="wb-muted">
                  期望必带词条（上限 <b class="tabular-nums" style="color: var(--wb-text);">{{ requiredPassiveIds.length }}/4</b>）
                </span>
                <n-button v-if="requiredPassiveIds.length >= 4" size="tiny" quaternary type="info" @click="showPassivePicker = true">
                  <template #icon><SlidersHorizontal :size="12" /></template>
                  更换词条
                </n-button>
              </div>
              <div
                style="flex: 1; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 12px; border-radius: 10px; background: rgba(14, 24, 27, 0.78); border: 1px solid var(--wb-border);"
              >
                <span
                  v-for="pid in requiredPassiveIds"
                  :key="pid"
                  style="display: inline-flex; align-items: center; gap: 3px; padding: 2px 5px 2px 3px; border-radius: 8px; background: rgba(30, 41, 59, 0.85); border: 1px solid rgba(148, 163, 184, 0.2);"
                >
                  <PassiveBadge :skill-id="pid" :skill-map="passiveMap" :lang="lang" />
                  <button
                    type="button"
                    style="border: none; background: transparent; color: #94a3b8; cursor: pointer; padding: 2px; display: inline-flex;"
                    title="移除该词条"
                    @click="removeRequiredPassive(pid)"
                  >
                    <X :size="12" />
                  </button>
                </span>

                <button
                  v-if="requiredPassiveIds.length < 4"
                  type="button"
                  style="display: inline-flex; align-items: center; gap: 4px; padding: 4px 10px; border-radius: 7px; border: 1px dashed rgba(45, 212, 191, 0.45); background: rgba(45, 212, 191, 0.07); color: var(--wb-accent); font-size: 12px; cursor: pointer;"
                  @click="showPassivePicker = true"
                >
                  <Plus :size="13" /> 添加词条（还可加 {{ 4 - requiredPassiveIds.length }} 个）
                </button>
                <span v-else class="wb-muted" style="font-size: 11.5px; color: var(--wb-gold);">
                  已满 4/4 个必带词条上限
                </span>
              </div>
            </div>
          </div>

          <!-- 求解控制条 -->
          <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--wb-border);">
            <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 14px;">
              <div style="display: inline-flex; align-items: center; gap: 8px;">
                <span class="wb-muted">搜索深度：</span>
                <n-radio-group v-model:value="maxGenerations" size="small">
                  <n-radio-button :value="2">2 代</n-radio-button>
                  <n-radio-button :value="3">3 代（推荐）</n-radio-button>
                  <n-radio-button :value="4">4 代上限</n-radio-button>
                </n-radio-group>
              </div>

              <label style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer; user-select: none;">
                <n-switch v-model:value="inventoryOnly" size="small" />
                <span class="wb-muted">仅用已有库存</span>
              </label>

              <label style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer; user-select: none;">
                <n-switch v-model:value="prioritizeHighIv" size="small" />
                <span class="wb-muted">优先高个体值（IV）</span>
              </label>
            </div>

            <span class="wb-muted tabular-nums" style="font-size: 12px;">
              {{ solving ? '正在计算路线…' : result ? `已自动计算 · ${result.elapsedMs} ms` : '修改条件后自动计算' }}
            </span>
          </div>
        </n-card>

        <PalPickerModal
          v-model:show="showPalPicker"
          :species-list="filteredSpeciesList"
          :selected-id="targetSpeciesId"
          :owned-counts="ownedSpeciesCounts"
          :lang="lang"
          @select="(id) => (targetSpeciesId = id)"
        />

        <PassivePickerModal
          v-model:show="showPassivePicker"
          :passives="gameData.passives"
          :selected-ids="requiredPassiveIds"
          :owned-passive-counts="ownedPassiveCounts"
          :max-count="4"
          :lang="lang"
          @update:selected-ids="updateRequiredPassives"
        />

        <n-alert v-if="result?.note" type="warning" :bordered="false" style="background: rgba(234, 182, 77, 0.08);">
          {{ result.note.replace(/剪枝搜索中/g, '').replace(/，扩展 \d+ 节点/g, '') }}（耗时 {{ result.elapsedMs }} ms{{ result.truncatedByBudget ? ' · 已返回当前最优方案' : '' }}）
        </n-alert>

        <div v-if="result && result.routes.length > 0" style="display: flex; flex-direction: column; gap: 12px;">
          <div v-for="route in result.routes" :key="route.planId" class="wb-card">
            <n-space align="center" style="margin-bottom: 14px;">
              <n-tag type="info">总代数：{{ route.totalGenerations }} 代</n-tag>
              <n-tag type="warning">预估蛋糕：{{ route.estimatedTotalCakes }} 个</n-tag>
              <n-tag type="success">综合评分：{{ route.overallScore }}</n-tag>
              <n-tag v-if="route.missingWildSpeciesIds.length > 0" type="error">
                需野外补抓：{{ route.missingWildSpeciesIds.length }} 种亲代
              </n-tag>
            </n-space>

            <!-- 分代繁育树（桌面横向展开，手机端自动纵向顺排免横滑） -->
            <div class="wb-breeding-tree" style="display: flex; gap: 8px; overflow-x: auto; align-items: stretch; padding-bottom: 4px;">
              <template v-for="(col, cIdx) in groupNodesByGen(route.nodes)" :key="col.gen">
                <div class="wb-breeding-tree-col" style="min-width: 196px; flex: 1 1 200px; display: flex; flex-direction: column; gap: 8px;">
                  <div class="wb-muted" style="font-weight: 600; font-size: 12px; letter-spacing: 0.3px;">
                    {{
                      col.gen === 0
                        ? col.items.some((n) => !n.sourcePal)
                          ? 'G0 · 亲代来源（含补抓）'
                          : 'G0 · 仓库现成亲代'
                        : `G${col.gen} · 合成子代`
                    }}
                  </div>
                  <div
                    v-for="node in col.items"
                    :key="node.stepId"
                    style="padding: 10px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);"
                    :style="
                      node.generation === 0 && !node.sourcePal
                        ? 'border-color: rgba(245, 158, 11, 0.5);'
                        : !node.sourcePal
                          ? 'border-color: rgba(52, 211, 153, 0.42);'
                          : ''
                    "
                  >
                    <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 7px;">
                      <PalAvatar
                        :species="speciesMap.get(node.speciesId)"
                        :species-id="node.speciesId"
                        :size="36"
                      />
                      <div style="flex: 1; min-width: 0;">
                        <div style="font-weight: 600; font-size: 13.5px; line-height: 1.25;">
                          {{ speciesMap.get(node.speciesId)?.nameZh ?? node.speciesId }}
                          <span v-if="node.sourcePal" class="wb-muted" style="font-size: 11.5px;">
                            ({{ node.sourcePal.gender === 'Male' ? '♂' : '♀' }} Lv.{{ node.sourcePal.level }})
                          </span>
                        </div>
                        <div v-if="nodeParentNames(node, route.nodes)" class="wb-muted" style="color: var(--wb-emerald); font-size: 11.5px;">
                          配方：{{ nodeParentNames(node, route.nodes) }}
                        </div>
                        <div v-else-if="node.sourcePal" class="wb-muted" style="font-size: 11.5px;">
                          {{ formatLocation(node.sourcePal) }}
                        </div>
                        <div v-else-if="node.generation === 0" class="wb-muted" style="color: var(--wb-gold); font-size: 11.5px;">
                          野外补抓 · 抓任意白板亲代
                        </div>
                      </div>
                    </div>

                    <n-space v-if="node.expectedPassives.length > 0" size="small" style="margin-bottom: 7px;">
                      <PassiveBadge v-for="pid in node.expectedPassives" :key="pid" :skill-id="pid" :skill-map="passiveMap" :lang="lang" />
                    </n-space>

                    <div v-if="node.sourcePal" style="display: flex; justify-content: flex-end;">
                      <n-button size="tiny" secondary type="info" @click="emit('locate-pal', node.sourcePal)">
                        在帕鲁箱定位 ↗
                      </n-button>
                    </div>
                    <div v-else-if="node.generation === 0" class="wb-muted" style="font-size: 11.5px;">
                      缺少该亲代物种，野外捕捉 1~2 只即可开孵
                    </div>
                    <div v-else class="wb-muted" style="font-size: 11.5px;">
                      单步遗传 ~{{ Math.round(node.estimatedStepProbability * 100) }}% · 约 {{ node.estimatedCakes }} 蛋糕
                    </div>
                  </div>
                </div>

                <div
                  v-if="cIdx < groupNodesByGen(route.nodes).length - 1"
                  class="wb-breeding-tree-arrow"
                  style="display: flex; align-items: center; justify-content: center; flex-shrink: 0;"
                >
                  <svg width="22" height="20" viewBox="0 0 22 20" fill="none" aria-hidden="true">
                    <path d="M1 10H18" stroke="rgba(45, 212, 191, 0.58)" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="3 3" />
                    <path d="M13 5L19 10L13 15" stroke="#2dd4bf" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                </div>
              </template>
            </div>
          </div>
        </div>
      </div>
    </n-tab-pane>

    <!-- 从百科合并进来的离线正反配种公式查表 -->
    <n-tab-pane name="lookup" tab="配种公式正反查">
      <div class="wb-card-grid-2" style="align-items: start;">
        <n-card title="正向试配：已知双亲查子代" size="small" class="wb-card" :bordered="false">
          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
            <n-button secondary @click="lookupPickerField = 'A'">
              {{ formatSpeciesDisplayName(comboParentA, speciesMap, lang) }}
            </n-button>
            <span class="wb-muted">×</span>
            <n-button secondary @click="lookupPickerField = 'B'">
              {{ formatSpeciesDisplayName(comboParentB, speciesMap, lang) }}
            </n-button>
            <ArrowRight :size="16" class="wb-muted" />
            <div
              v-if="forwardBreedingResult.child"
              style="display: inline-flex; align-items: center; gap: 8px; padding: 6px 10px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);"
            >
              <PalAvatar :species="forwardBreedingResult.child" :species-id="forwardBreedingResult.child.id" :size="34" />
              <div>
                <strong style="font-size: 13.5px;">{{ forwardBreedingResult.child.nameZh }}</strong>
                <div>
                  <n-tag size="tiny" :bordered="false" :type="forwardBreedingResult.isUnique ? 'warning' : 'info'">
                    {{ forwardBreedingResult.isUnique ? '特殊固定配方' : `Rank ${forwardBreedingResult.child.combiRank}` }}
                  </n-tag>
                </div>
              </div>
            </div>
          </div>
          <div style="margin-top: 14px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
            <span class="wb-muted" style="font-size: 12px;">
              依据 Palworld 配种力均值公式与 {{ gameData.uniqueCombos.length }} 条特殊配方实时计算
            </span>
            <n-button
              v-if="forwardBreedingResult.child"
              size="small"
              type="info"
              secondary
              @click="targetSpeciesId = forwardBreedingResult.child.id; activeSubTab = 'breeding';"
            >
              <template #icon><GitFork :size="13" /></template>
              用实档词条算多代路线
            </n-button>
          </div>
        </n-card>

        <n-card title="反向查表：可用双亲" size="small" class="wb-card" :bordered="false">
          <template #header-extra>
            <n-button size="small" type="primary" secondary @click="lookupPickerField = 'T'">
              切换目标：{{ formatSpeciesDisplayName(comboTarget, speciesMap, lang) }}
            </n-button>
          </template>
          <div v-if="reverseRecipesForTarget.length === 0" class="wb-muted">
            该物种仅支持同种配对或野外捕捉。
          </div>
          <div v-else style="display: flex; flex-direction: column; gap: 7px; max-height: 440px; overflow-y: auto;">
            <div
              v-for="(row, rIdx) in reverseRecipesForTarget"
              :key="rIdx"
              style="display: flex; align-items: center; justify-content: space-between; padding: 7px 10px; border-radius: 8px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); font-size: 12.5px;"
            >
              <div style="display: flex; align-items: center; gap: 6px; min-width: 0;">
                <PalAvatar :species="row.a" :species-id="row.a.id" :size="24" />
                <span>{{ row.a.nameZh }}</span>
                <span class="wb-muted">×</span>
                <PalAvatar :species="row.b" :species-id="row.b.id" :size="24" />
                <span>{{ row.b.nameZh }}</span>
              </div>
              <div style="display: flex; gap: 5px; flex-shrink: 0;">
                <n-tag v-if="row.isUnique" size="tiny" type="warning" :bordered="false">固定配方</n-tag>
                <n-tag v-if="row.ownedPairScore === 2" size="tiny" type="success" :bordered="false">双亲已有</n-tag>
                <n-tag v-else-if="row.ownedPairScore === 1" size="tiny" type="info" :bordered="false">已有1亲</n-tag>
              </div>
            </div>
          </div>
        </n-card>
      </div>
      <PalPickerModal
        :show="lookupPickerField !== null"
        :species-list="gameData.species"
        :owned-counts="ownedSpeciesCounts"
        :lang="lang"
        :selected-id="lookupPickerField === 'A' ? comboParentA : lookupPickerField === 'B' ? comboParentB : comboTarget"
        @update:show="(v) => { if (!v) lookupPickerField = null; }"
        @select="onLookupPickerSelect"
      />
    </n-tab-pane>

    <n-tab-pane name="supreme" tab="1.1「霸」与团本战力检查">
      <div v-if="supremeAudit" style="display: flex; flex-direction: column; gap: 14px;">
        <div class="wb-hero-strip">
          <div style="display: flex; flex-direction: column; gap: 12px; flex: 1; min-width: min(280px, 100%);">
            <div>
              <div class="wb-muted" style="margin-bottom: 8px;">选择挑战目标（对比 Lv.80 / 觉醒 / 突变 / 克制）</div>
              <div style="display: flex; flex-wrap: wrap; gap: 8px;">
                <button
                  v-for="boss in gameData.supremeBosses"
                  :key="boss.id"
                  type="button"
                  class="wb-layer-chip"
                  :class="{ 'is-active': selectedBossId === boss.id }"
                  @click="selectedBossId = boss.id"
                >
                  <img
                    v-if="boss.bossElements[0]"
                    :src="getElementIcon(boss.bossElements[0])"
                    alt=""
                    style="width: 14px; height: 14px; object-fit: contain;"
                  />
                  <span>{{ lang === 'zh' ? boss.nameZh : boss.nameEn }}</span>
                </button>
              </div>
            </div>
            <div style="display: flex; flex-direction: column; gap: 6px;">
              <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <span class="wb-muted">Boss 属性：</span>
                <span
                  v-for="el in supremeAudit.boss.bossElements"
                  :key="el"
                  class="wb-pill-stat"
                  style="padding: 2px 8px;"
                >
                  <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
                  {{ getElementLabel(el, lang) }}
                </span>
                <span class="wb-muted" style="margin-left: 6px;">推荐克制输出：</span>
                <span
                  v-for="el in supremeAudit.boss.counterElements"
                  :key="`cnt-${el}`"
                  class="wb-pill-stat"
                  style="padding: 2px 8px; border-color: rgba(52,211,153,0.35); color: #6ee7b7;"
                >
                  <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
                  {{ getElementLabel(el, lang) }}
                </span>
              </div>
              <div class="wb-muted">机制要点：{{ supremeAudit.boss.keyMechanicsTipZh }}</div>
            </div>
          </div>

          <n-tag :type="supremeAudit.overallReady ? 'success' : 'warning'" size="large" :bordered="false">
            <template #icon>
              <component :is="supremeAudit.overallReady ? CheckCircle2 : ShieldAlert" :size="15" />
            </template>
            {{ supremeAudit.overallReady ? `备战就绪（${supremeAudit.readyCount} 只达标主力）` : `尚需打磨（仅 ${supremeAudit.readyCount} 只达标主力）` }}
          </n-tag>
        </div>

        <div class="wb-card-grid-3">
          <div v-for="cand in supremeAudit.candidates" :key="cand.pal.instanceId" class="wb-card wb-card-interactive">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; gap: 10px;">
              <div style="display: flex; align-items: center; gap: 10px;">
                <PalAvatar
                  :species="speciesMap.get(cand.pal.speciesId)"
                  :species-id="cand.pal.speciesId"
                  :size="42"
                />
                <div>
                  <strong style="font-size: 14.5px;">{{ formatSpeciesDisplayName(cand.pal.speciesId, speciesMap, lang) }}</strong>
                  <div class="wb-muted">
                    Lv.{{ cand.pal.level }} · 觉醒 +{{ cand.pal.awakeningTier }} ·
                    <span style="color: var(--wb-gold); letter-spacing: 0.5px;">
                      {{ '★'.repeat(cand.pal.condensationStar) }}{{ '☆'.repeat(4 - cand.pal.condensationStar) }}
                    </span>
                  </div>
                </div>
              </div>
              <n-button size="tiny" secondary type="info" @click="emit('locate-pal', cand.pal)">定位 ↗</n-button>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
              <span class="wb-muted">战备匹配度</span>
              <b class="tabular-nums" :style="{ color: cand.score >= 70 ? 'var(--wb-emerald)' : 'var(--wb-gold)' }">
                {{ cand.score }}%
              </b>
            </div>
            <n-progress
              type="line"
              :percentage="cand.score"
              :show-indicator="false"
              :status="cand.score >= 70 ? 'success' : 'warning'"
              style="margin-bottom: 10px;"
            />

            <n-space size="small" style="margin-bottom: 10px;">
              <n-tag v-for="ok in cand.passedChecks" :key="ok" size="tiny" type="success" :bordered="false">✓ {{ ok }}</n-tag>
              <n-tag v-for="gap in cand.gaps" :key="gap" size="tiny" type="error" :bordered="false">! {{ gap }}</n-tag>
            </n-space>

            <div style="padding-top: 8px; border-top: 1px solid var(--wb-border); display: flex; flex-wrap: wrap; gap: 6px; align-items: center;">
              <span class="wb-muted">配招：</span>
              <n-tag
                v-for="sk in cand.pal.equippedActiveSkills"
                :key="sk"
                size="tiny"
                :bordered="false"
                style="background: rgba(45,212,191,0.12); color: #99f6e4;"
              >
                {{ formatActiveSkillName(sk) }}
              </n-tag>
              <span v-if="cand.pal.equippedActiveSkills.length === 0" class="wb-muted">未读取主动技</span>
            </div>
          </div>
        </div>
      </div>
    </n-tab-pane>
  </n-tabs>
  </div>
</template>
