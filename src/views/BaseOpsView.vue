<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NAlert, NCard, NProgress, NSelect, NTag, NSpace } from 'naive-ui';
import type { GameDataBundle } from '@/contracts/game-data';
import type { GuildSummary, ParsedSaveContract } from '@/contracts/save-schema';
import type { BaseAuditFocus, BaseAuditResult } from '@/contracts/workers';
import { auditBaseCamp } from '@/services/workbench-engine';
import { WORK_META } from '@/utils/work-icons';
import PassiveBadge from '@/components/PassiveBadge.vue';
import PalAvatar from '@/components/PalAvatar.vue';

const props = defineProps<{
  save: ParsedSaveContract;
  guild?: GuildSummary;
  gameData: GameDataBundle;
  lang: 'zh' | 'en';
}>();

const guildCamps = computed(() =>
  props.guild
    ? props.save.baseCamps.filter((b) => b.guildId === props.guild?.guildId)
    : props.save.baseCamps
);

const selectedBaseId = ref(guildCamps.value[0]?.baseCampId ?? '');
const focus = ref<BaseAuditFocus>('nocturnal_24h');
const result = ref<BaseAuditResult | null>(null);

const baseOptions = computed(() =>
  guildCamps.value.map((b) => ({
    label: `${b.name} (Lv.${b.level} · 在岗 ${b.workerPalIds.length} 只)`,
    value: b.baseCampId,
  }))
);

const focusOptions = [
  { label: '夜间 24h 不断工体检（熔炉/发电/流水线推荐）', value: 'nocturnal_24h' },
  { label: '白昼产能体检', value: 'daytime_output' },
  { label: '均衡综合体检', value: 'balanced' },
];

const speciesMap = computed(() => new Map(props.gameData.species.map((s) => [s.id, s])));
const passiveMap = computed(() => new Map(props.gameData.passives.map((p) => [p.id, p])));

watch(
  () => [selectedBaseId.value, focus.value, guildCamps.value],
  async () => {
    const camp = guildCamps.value.find((b) => b.baseCampId === selectedBaseId.value) ?? guildCamps.value[0];
    if (!camp) {
      result.value = null;
      return;
    }
    selectedBaseId.value = camp.baseCampId;
    const lockedIds = props.save.baseCamps
      .filter((b) => b.baseCampId !== camp.baseCampId)
      .flatMap((b) => b.workerPalIds);
    result.value = await auditBaseCamp({
      baseCamp: camp,
      focus: focus.value,
      candidatePals: props.save.pals,
      lockedOtherBasePalIds: lockedIds,
      gameData: {
        species: props.gameData.species,
        passives: props.gameData.passives,
        facilities: props.gameData.facilities,
      },
    });
  },
  { immediate: true }
);
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <div>
        <h1 class="wb-page-title">据点红灯体检仪</h1>
        <p class="wb-page-sub">尊重专精据点流水线，只报夜班断工、床位不足与工种缺口，并推荐闲置高阶替补</p>
      </div>
    </div>

    <n-card size="small" class="wb-card" :bordered="false">
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px;">
        <div>
          <div class="wb-muted" style="margin-bottom: 6px;">选择所属公会据点</div>
          <n-select v-model:value="selectedBaseId" :options="baseOptions" />
        </div>
        <div>
          <div class="wb-muted" style="margin-bottom: 6px;">体检侧重点</div>
          <n-select v-model:value="focus" :options="focusOptions" />
        </div>
      </div>
    </n-card>

    <template v-if="result">
      <n-alert
        v-for="(al, idx) in result.alerts"
        :key="idx"
        :type="al.severity === 'error' ? 'error' : al.severity === 'warn' ? 'warning' : 'info'"
        :bordered="false"
      >
        <strong>{{ al.title }}：</strong>{{ al.detail }}
      </n-alert>

      <n-card :title="`工种供需红灯体检（健康度 ${result.healthScore} 分）`" size="small" class="wb-card" :bordered="false">
        <div style="display: flex; flex-direction: column; gap: 14px;">
          <div
            v-for="gap in result.workBreakdown"
            :key="gap.workType"
            style="padding: 12px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);"
          >
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; flex-wrap: wrap; gap: 8px;">
              <span style="display: inline-flex; align-items: center; gap: 6px;">
                <img
                  :src="WORK_META[gap.workType].icon"
                  alt=""
                  style="width: 18px; height: 18px; object-fit: contain;"
                />
                <b>{{ WORK_META[gap.workType]?.labelZh ?? gap.workType }}</b>
                <span class="wb-muted">（要求 Lv.{{ gap.requiredMinLevel }} / 当前最高 Lv.{{ gap.currentMaxLevel }}）</span>
              </span>
              <n-tag
                size="tiny"
                :type="gap.status === 'ok' ? 'success' : gap.status === 'missing' ? 'error' : 'warning'"
              >
                {{
                  gap.status === 'ok'
                    ? '正常'
                    : gap.status === 'missing'
                      ? '红灯：无人负责'
                      : gap.status === 'night_halt'
                        ? '黄灯：夜间停工'
                        : '黄灯：等级偏低'
                }}
              </n-tag>
            </div>

            <n-progress
              type="line"
              :percentage="Math.min(100, Math.round(gap.nightCoverageRatio * 100))"
              :status="gap.nightCoverageRatio >= 0.5 ? 'success' : 'warning'"
              style="margin-bottom: 8px;"
            >
              <span class="wb-muted">夜班 {{ Math.round(gap.nightCoverageRatio * 100) }}%</span>
            </n-progress>

            <div v-if="gap.topIdleCandidates.length > 0">
              <div class="wb-muted" style="margin-bottom: 6px;">仓库闲置高阶候选（可进游戏用基地一键替换）：</div>
              <div style="display: flex; flex-wrap: wrap; gap: 8px;">
                <div
                  v-for="cand in gap.topIdleCandidates"
                  :key="cand.pal.instanceId"
                  style="padding: 8px 10px; border-radius: 8px; background: rgba(15, 23, 42, 0.7); border: 1px solid var(--wb-border); display: flex; align-items: center; gap: 10px;"
                >
                  <PalAvatar
                    :species="speciesMap.get(cand.pal.speciesId)"
                    :species-id="cand.pal.speciesId"
                    :size="36"
                  />
                  <div>
                    <div style="font-size: 13px; font-weight: 600; margin-bottom: 4px;">
                      {{ speciesMap.get(cand.pal.speciesId)?.nameZh ?? cand.pal.speciesId }}
                      <span class="wb-muted">({{ cand.reason }})</span>
                    </div>
                    <n-space size="small">
                      <PassiveBadge v-for="pid in cand.pal.passiveIds" :key="pid" :skill-id="pid" :skill-map="passiveMap" :lang="lang" />
                    </n-space>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </n-card>
    </template>
  </div>
</template>
