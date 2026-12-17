<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NAlert, NButton, NCard, NProgress, NSelect, NSwitch, NTabs, NTabPane, NTag, NSpace } from 'naive-ui';
import type { GameDataBundle } from '@/contracts/game-data';
import type { ParsedPalInstance, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import type { BreedingSolveResult, BreedingStepNode } from '@/contracts/workers';
import { auditSupremeBossReadiness, solveBreedingPath } from '@/services/workbench-engine';
import PassiveBadge from '@/components/PassiveBadge.vue';
import PalAvatar from '@/components/PalAvatar.vue';

const props = defineProps<{
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  gameData: GameDataBundle;
  techFilterEnabled: boolean;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'locate-pal', pal: ParsedPalInstance): void;
}>();

const targetSpeciesId = ref('Anubis');
const requiredPassiveIds = ref<string[]>(['CraftSpeed_up2', 'CraftSpeed_up3']);
const inventoryOnly = ref(true);
const maxGenerations = ref<1 | 2 | 3 | 4>(3);
const solving = ref(false);
const result = ref<BreedingSolveResult | null>(null);

const selectedBossId = ref(props.gameData.supremeBosses[0]?.id ?? '');

const speciesOptions = computed(() =>
  props.gameData.species
    .filter((s) => !props.techFilterEnabled || (s.unlockTechLevel ?? 1) <= props.player.level + 8)
    .map((s) => ({
      label: `#${s.zukanIndex} ${props.lang === 'zh' ? s.nameZh : s.nameEn} (Rank ${s.combiRank})`,
      value: s.id,
    }))
);

const passiveOptions = computed(() =>
  props.gameData.passives.map((p) => ({
    label: `${props.lang === 'zh' ? p.nameZh : p.nameEn} · ${props.lang === 'zh' ? p.descZh : p.descEn}`,
    value: p.id,
  }))
);

const speciesMap = computed(() => new Map(props.gameData.species.map((s) => [s.id, s])));
const passiveMap = computed(() => new Map(props.gameData.passives.map((p) => [p.id, p])));

const supremeAudit = computed(() => {
  const boss =
    props.gameData.supremeBosses.find((b) => b.id === selectedBossId.value) ??
    props.gameData.supremeBosses[0];
  if (!boss) return null;
  return auditSupremeBossReadiness(boss, props.save.pals, { species: props.gameData.species });
});

async function runSolve() {
  solving.value = true;
  try {
    result.value = await solveBreedingPath({
      targetSpeciesId: targetSpeciesId.value,
      requiredPassiveIds: requiredPassiveIds.value.slice(0, 4),
      inventoryOnly: inventoryOnly.value,
      maxGenerations: maxGenerations.value,
      prioritizeHighIv: false,
      ownedPals: props.save.pals,
      speciesList: props.gameData.species,
      uniqueCombos: props.gameData.uniqueCombos,
    });
  } finally {
    solving.value = false;
  }
}

watch(
  () => [
    targetSpeciesId.value,
    requiredPassiveIds.value.join(','),
    inventoryOnly.value,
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
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; align-items: end;">
            <div>
              <div class="wb-muted" style="margin-bottom: 6px;">目标子代帕鲁（{{ speciesOptions.length }} 种）</div>
              <n-select v-model:value="targetSpeciesId" filterable :options="speciesOptions" />
            </div>
            <div>
              <div class="wb-muted" style="margin-bottom: 6px;">期望必带词条（最多 4 个）</div>
              <n-select v-model:value="requiredPassiveIds" multiple :max-tag-count="3" filterable :options="passiveOptions" />
            </div>
            <div>
              <div class="wb-muted" style="margin-bottom: 6px;">搜索深度剪枝上限</div>
              <n-select
                v-model:value="maxGenerations"
                :options="[
                  { label: '最多 2 代（极速）', value: 2 },
                  { label: '最多 3 代（推荐）', value: 3 },
                  { label: '最多 4 代（硬上限）', value: 4 },
                ]"
              />
            </div>
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px;">
              <n-space align="center">
                <n-switch v-model:value="inventoryOnly" />
                <span class="wb-muted">仅用已有库存</span>
              </n-space>
              <n-button type="info" :loading="solving" @click="runSolve">重新求解</n-button>
            </div>
          </div>
        </n-card>

        <n-alert v-if="result?.note" type="warning" :bordered="false" style="background: rgba(245, 185, 66, 0.08);">
          {{ result.note }}（耗时 {{ result.elapsedMs }} ms{{ result.truncatedByBudget ? ' · 已按预算提前返回当前最优解' : '' }}）
        </n-alert>

        <div v-if="result && result.routes.length > 0" style="display: flex; flex-direction: column; gap: 12px;">
          <div v-for="route in result.routes" :key="route.planId" class="wb-card">
            <n-space align="center" style="margin-bottom: 14px;">
              <n-tag type="info">总代数：{{ route.totalGenerations }} 代</n-tag>
              <n-tag type="warning">预估蛋糕：{{ route.estimatedTotalCakes }} 个</n-tag>
              <n-tag type="success">综合评分：{{ route.overallScore }}</n-tag>
            </n-space>

            <!-- 分代水平繁育树 -->
            <div style="display: flex; gap: 14px; overflow-x: auto; align-items: stretch; padding-bottom: 4px;">
              <template v-for="(col, cIdx) in groupNodesByGen(route.nodes)" :key="col.gen">
                <div style="min-width: 265px; flex: 1; display: flex; flex-direction: column; gap: 10px;">
                  <div class="wb-muted" style="font-weight: 600; letter-spacing: 0.4px;">
                    {{ col.gen === 0 ? 'G0 · 仓库现成亲代' : `G${col.gen} · 合成子代` }}
                  </div>
                  <div
                    v-for="node in col.items"
                    :key="node.stepId"
                    style="padding: 12px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);"
                    :style="!node.sourcePal ? 'border-color: rgba(52, 211, 153, 0.42);' : ''"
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
                      </div>
                    </div>

                    <n-space size="small" style="margin-bottom: 8px;">
                      <PassiveBadge v-for="pid in node.expectedPassives" :key="pid" :skill-id="pid" :skill-map="passiveMap" :lang="lang" />
                    </n-space>

                    <div v-if="node.sourcePal" style="display: flex; justify-content: flex-end;">
                      <n-button size="tiny" secondary type="info" @click="emit('locate-pal', node.sourcePal)">
                        在帕鲁箱定位 ↗
                      </n-button>
                    </div>
                    <div v-else class="wb-muted">
                      单步遗传率 ~{{ Math.round(node.estimatedStepProbability * 100) }}% · 预计 {{ node.estimatedCakes }} 蛋糕
                    </div>
                  </div>
                </div>

                <div
                  v-if="cIdx < groupNodesByGen(route.nodes).length - 1"
                  style="display: flex; align-items: center; justify-content: center; color: var(--wb-muted); font-size: 20px; padding: 0 2px;"
                >
                  ──▶
                </div>
              </template>
            </div>
          </div>
        </div>
      </div>
    </n-tab-pane>

    <n-tab-pane name="supreme" tab="1.1「霸」难度备战体检">
      <div v-if="supremeAudit" style="display: flex; flex-direction: column; gap: 14px;">
        <n-card size="small" class="wb-card" :bordered="false">
          <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px;">
            <div style="min-width: 260px;">
              <div class="wb-muted" style="margin-bottom: 6px;">选择挑战目标（对比 Lv.80 满级 / 觉醒 / 突变 / 克制）</div>
              <n-select
                v-model:value="selectedBossId"
                :options="gameData.supremeBosses.map((b) => ({ label: b.nameZh, value: b.id }))"
              />
            </div>
            <n-tag :type="supremeAudit.overallReady ? 'success' : 'warning'" size="medium">
              {{ supremeAudit.overallReady ? `备战就绪（${supremeAudit.readyCount} 只达标主力）` : `尚需打磨（仅 ${supremeAudit.readyCount} 只达标主力）` }}
            </n-tag>
          </div>
          <div class="wb-muted" style="margin-top: 10px;">
            机制要点：{{ supremeAudit.boss.keyMechanicsTipZh }}
          </div>
        </n-card>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 12px;">
          <div v-for="cand in supremeAudit.candidates" :key="cand.pal.instanceId" class="wb-card">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; gap: 10px;">
              <div style="display: flex; align-items: center; gap: 10px;">
                <PalAvatar
                  :species="speciesMap.get(cand.pal.speciesId)"
                  :species-id="cand.pal.speciesId"
                  :size="40"
                />
                <div>
                  <strong>{{ speciesMap.get(cand.pal.speciesId)?.nameZh ?? cand.pal.speciesId }}</strong>
                  <div class="wb-muted">Lv.{{ cand.pal.level }} · 战备匹配度 {{ cand.score }}%</div>
                </div>
              </div>
              <n-button size="tiny" quaternary type="info" @click="emit('locate-pal', cand.pal)">定位 ↗</n-button>
            </div>
            <n-progress
              type="line"
              :percentage="cand.score"
              :status="cand.score >= 70 ? 'success' : 'warning'"
              style="margin-bottom: 8px;"
            />
            <n-space size="small" style="margin-bottom: 6px;">
              <n-tag v-for="ok in cand.passedChecks" :key="ok" size="tiny" type="success">{{ ok }}</n-tag>
              <n-tag v-for="gap in cand.gaps" :key="gap" size="tiny" type="error">{{ gap }}</n-tag>
            </n-space>
            <div class="wb-muted">
              当前配招：{{ cand.pal.equippedActiveSkills.join(' / ') || '未读取主动技' }}
            </div>
          </div>
        </div>
      </div>
    </n-tab-pane>
  </n-tabs>
  </div>
</template>
