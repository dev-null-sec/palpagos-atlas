<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NAlert, NButton, NCard, NProgress, NRadioButton, NRadioGroup, NSwitch, NTabs, NTabPane, NTag, NSpace } from 'naive-ui';
import { CheckCircle2, ChevronDown, Plus, ShieldAlert, SlidersHorizontal, X } from 'lucide-vue-next';
import type { GameDataBundle } from '@/contracts/game-data';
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

const targetSpeciesId = ref(props.initialTargetSpeciesId || 'Anubis');
watch(
  () => props.initialTargetSpeciesId,
  (id) => {
    if (id) targetSpeciesId.value = id;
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
  return auditSupremeBossReadiness(boss, props.save.pals, { species: props.gameData.species });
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
        <h1 class="wb-page-title">配种与「霸」难度实验室</h1>
        <p class="wb-page-sub">基于真实仓库库存规划最短多代繁育树，并审计奥沧鲸等终局高难战力达标情况</p>
      </div>
    </div>

    <n-tabs type="line" animated>
    <n-tab-pane name="breeding" tab="真库存多代配种规划">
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
            <span v-if="targetSpeciesObj" class="wb-muted" style="margin-left: auto;">
              配种值 <b class="tabular-nums" style="color: var(--wb-text);">{{ targetSpeciesObj.combiRank }}</b>
              · {{ targetSpeciesObj.allowRegularBreeding ? '支持常规合成' : '仅限同种/固定配方' }}
            </span>
          </div>

          <!-- 两列可视化触发器：左侧目标帕鲁弹窗卡 + 右侧 4 词条槽位面板 -->
          <div style="display: grid; grid-template-columns: minmax(260px, 1fr) minmax(320px, 1.45fr); gap: 14px; align-items: stretch;">
            <!-- 目标帕鲁弹窗按钮 -->
            <div style="display: flex; flex-direction: column; gap: 6px;">
              <div class="wb-muted">目标子代帕鲁（点击弹窗按头像 / 属性 / 工种筛选）</div>
              <button
                type="button"
                class="wb-card-interactive"
                style="flex: 1; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px; border-radius: 10px; background: rgba(15, 23, 42, 0.72); border: 1px solid rgba(56, 189, 248, 0.32); cursor: pointer; text-align: left;"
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
                      配种值 {{ targetSpeciesObj?.combiRank ?? '?' }}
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
                  期望必带词条（严格上限 <b class="tabular-nums" style="color: var(--wb-text);">{{ requiredPassiveIds.length }}/4</b>）
                </span>
                <n-button size="tiny" secondary type="info" @click="showPassivePicker = true">
                  <template #icon><SlidersHorizontal :size="12" /></template>
                  选择 / 调整词条
                </n-button>
              </div>
              <div
                style="flex: 1; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 12px; border-radius: 10px; background: rgba(15, 23, 42, 0.72); border: 1px solid var(--wb-border);"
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
                  style="display: inline-flex; align-items: center; gap: 4px; padding: 4px 10px; border-radius: 7px; border: 1px dashed rgba(56, 189, 248, 0.42); background: rgba(56, 189, 248, 0.06); color: var(--wb-accent); font-size: 12px; cursor: pointer;"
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

            <n-button type="info" size="small" :loading="solving" @click="runSolve">重新求解</n-button>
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

        <n-alert v-if="result?.note" type="warning" :bordered="false" style="background: rgba(245, 185, 66, 0.08);">
          {{ result.note }}（耗时 {{ result.elapsedMs }} ms{{ result.truncatedByBudget ? ' · 已按预算提前返回当前最优解' : '' }}）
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

            <!-- 分代水平繁育树 -->
            <div style="display: flex; gap: 14px; overflow-x: auto; align-items: stretch; padding-bottom: 4px;">
              <template v-for="(col, cIdx) in groupNodesByGen(route.nodes)" :key="col.gen">
                <div style="min-width: 265px; flex: 1; display: flex; flex-direction: column; gap: 10px;">
                  <div class="wb-muted" style="font-weight: 600; letter-spacing: 0.4px;">
                    {{
                      col.gen === 0
                        ? col.items.some((n) => !n.sourcePal)
                          ? 'G0 · 亲代来源（含野外补抓）'
                          : 'G0 · 仓库现成亲代'
                        : `G${col.gen} · 合成子代`
                    }}
                  </div>
                  <div
                    v-for="node in col.items"
                    :key="node.stepId"
                    style="padding: 12px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);"
                    :style="
                      node.generation === 0 && !node.sourcePal
                        ? 'border-color: rgba(245, 158, 11, 0.5);'
                        : !node.sourcePal
                          ? 'border-color: rgba(52, 211, 153, 0.42);'
                          : ''
                    "
                  >
                    <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 8px;">
                      <PalAvatar
                        :species="speciesMap.get(node.speciesId)"
                        :species-id="node.speciesId"
                        :size="42"
                      />
                      <div style="flex: 1; min-width: 0;">
                        <div style="font-weight: 600; font-size: 14.5px;">
                          {{ speciesMap.get(node.speciesId)?.nameZh ?? node.speciesId }}
                          <span v-if="node.sourcePal" class="wb-muted">
                            ({{ node.sourcePal.gender === 'Male' ? '♂' : '♀' }} Lv.{{ node.sourcePal.level }})
                          </span>
                        </div>
                        <div v-if="nodeParentNames(node, route.nodes)" class="wb-muted" style="color: var(--wb-emerald);">
                          配方：{{ nodeParentNames(node, route.nodes) }}
                        </div>
                        <div v-else-if="node.sourcePal" class="wb-muted">
                          {{ formatLocation(node.sourcePal) }}
                        </div>
                        <div v-else-if="node.generation === 0" class="wb-muted" style="color: var(--wb-gold);">
                          野外补抓 · 建议抓任意白板亲代
                        </div>
                      </div>
                    </div>

                    <n-space v-if="node.expectedPassives.length > 0" size="small" style="margin-bottom: 8px;">
                      <PassiveBadge v-for="pid in node.expectedPassives" :key="pid" :skill-id="pid" :skill-map="passiveMap" :lang="lang" />
                    </n-space>

                    <div v-if="node.sourcePal" style="display: flex; justify-content: flex-end;">
                      <n-button size="tiny" secondary type="info" @click="emit('locate-pal', node.sourcePal)">
                        在帕鲁箱定位 ↗
                      </n-button>
                    </div>
                    <div v-else-if="node.generation === 0" class="wb-muted">
                      当前库存缺少该亲代物种，前往帕洛斯群岛捕捉 1~2 只即可开孵
                    </div>
                    <div v-else class="wb-muted">
                      单步遗传率 ~{{ Math.round(node.estimatedStepProbability * 100) }}% · 预计 {{ node.estimatedCakes }} 蛋糕
                    </div>
                  </div>
                </div>

                <div
                  v-if="cIdx < groupNodesByGen(route.nodes).length - 1"
                  style="display: flex; align-items: center; justify-content: center; padding: 0 4px; flex-shrink: 0;"
                >
                  <svg width="36" height="24" viewBox="0 0 36 24" fill="none" aria-hidden="true">
                    <path d="M2 12H31" stroke="rgba(56, 189, 248, 0.55)" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="3 3" />
                    <path d="M25 6L32 12L25 18" stroke="#38bdf8" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                </div>
              </template>
            </div>
          </div>
        </div>
      </div>
    </n-tab-pane>

    <n-tab-pane name="supreme" tab="1.1「霸」难度备战体检">
      <div v-if="supremeAudit" style="display: flex; flex-direction: column; gap: 14px;">
        <div class="wb-hero-strip">
          <div style="display: flex; flex-direction: column; gap: 12px; flex: 1; min-width: 280px;">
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
                    Lv.{{ cand.pal.level }} · 觉醒 +{{ cand.pal.awakeningTier }} · {{ '★'.repeat(cand.pal.condensationStar) || '0星' }}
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
                style="background: rgba(56,189,248,0.1); color: #bae6fd;"
              >
                {{ sk }}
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
