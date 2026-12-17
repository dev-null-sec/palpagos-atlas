<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NAlert, NButton, NCard, NProgress, NSelect, NSwitch, NTabs, NTabPane, NTag, NSpace } from 'naive-ui';
import type { GameDataBundle } from '@/contracts/game-data';
import type { ParsedPalInstance, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import type { BreedingSolveResult } from '@/contracts/workers';
import { auditSupremeBossReadiness, solveBreedingPath } from '@/services/workbench-engine';
import PassiveBadge from '@/components/PassiveBadge.vue';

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

function formatLocation(pal: ParsedPalInstance): string {
  if (pal.location.kind === 'palbox') {
    return `帕鲁箱 第${pal.location.boxPage ?? '?'}页 第${pal.location.boxSlot ?? '?'}格`;
  }
  if (pal.location.kind === 'global_storage') {
    return `全局箱 第${pal.location.boxPage ?? '?'}页 第${pal.location.boxSlot ?? '?'}格`;
  }
  if (pal.location.kind === 'base') return '据点在岗中';
  if (pal.location.kind === 'party') return '随身队伍';
  return '其他位置';
}
</script>

<template>
  <n-tabs type="line" animated>
    <n-tab-pane name="breeding" tab="真库存多代配种规划">
      <div style="display: flex; flex-direction: column; gap: 16px;">
        <n-card size="small" class="wb-card" :bordered="false">
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; align-items: end;">
            <div>
              <div class="wb-muted" style="margin-bottom: 6px;">目标子代帕鲁</div>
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
            <n-space align="center" style="margin-bottom: 12px;">
              <n-tag type="info">总代数：{{ route.totalGenerations }} 代</n-tag>
              <n-tag type="warning">预估蛋糕：{{ route.estimatedTotalCakes }} 个</n-tag>
              <n-tag type="success">综合评分：{{ route.overallScore }}</n-tag>
            </n-space>

            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px;">
              <div
                v-for="node in route.nodes"
                :key="node.stepId"
                style="padding: 12px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);"
              >
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                  <n-tag size="tiny" :type="node.sourcePal ? 'default' : 'success'">
                    {{ node.sourcePal ? '仓库现成胚子 (G0)' : `第 ${node.generation} 代合成` }}
                  </n-tag>
                  <span v-if="!node.sourcePal" class="wb-muted">
                    遗传率 ~{{ Math.round(node.estimatedStepProbability * 100) }}% · {{ node.estimatedCakes }} 蛋糕
                  </span>
                </div>

                <div style="font-weight: 600; font-size: 15px; margin-bottom: 6px;">
                  {{ speciesMap.get(node.speciesId)?.nameZh ?? node.speciesId }}
                  <span v-if="node.sourcePal" class="wb-muted">
                    ({{ node.sourcePal.gender === 'Male' ? '♂' : '♀' }} Lv.{{ node.sourcePal.level }})
                  </span>
                </div>

                <n-space size="small" style="margin-bottom: 8px;">
                  <PassiveBadge v-for="pid in node.expectedPassives" :key="pid" :skill-id="pid" :skill-map="passiveMap" :lang="lang" />
                </n-space>

                <div v-if="node.sourcePal" style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                  <span class="wb-muted">{{ formatLocation(node.sourcePal) }}</span>
                  <n-button size="tiny" secondary type="info" @click="emit('locate-pal', node.sourcePal)">
                    在帕鲁箱定位 ↗
                  </n-button>
                </div>
              </div>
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
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <strong>
                {{ speciesMap.get(cand.pal.speciesId)?.nameZh ?? cand.pal.speciesId }}
                <span class="wb-muted">Lv.{{ cand.pal.level }}</span>
              </strong>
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
</template>
