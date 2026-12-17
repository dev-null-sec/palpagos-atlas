<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NAlert, NCard, NProgress, NRadioButton, NRadioGroup, NTag, NSpace } from 'naive-ui';
import { Activity, AlertTriangle, BedDouble, Users } from 'lucide-vue-next';
import type { GameDataBundle } from '@/contracts/game-data';
import type { GuildSummary, ParsedSaveContract } from '@/contracts/save-schema';
import type { BaseAuditFocus, BaseAuditResult } from '@/contracts/workers';
import { auditBaseCamp } from '@/services/workbench-engine';
import { buildSpeciesLookup } from '@/workers/base-audit.core';
import { formatBaseCampName, formatSpeciesDisplayName } from '@/utils/display-names';
import { WORK_META } from '@/utils/work-icons';
import PassiveBadge from '@/components/PassiveBadge.vue';
import PalAvatar from '@/components/PalAvatar.vue';

const props = defineProps<{
  save: ParsedSaveContract;
  guild?: GuildSummary;
  gameData: GameDataBundle;
  techFilterEnabled?: boolean;
  playerLevel?: number;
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
  guildCamps.value.map((b, idx) => ({
    camp: b,
    label: formatBaseCampName(b.name, idx, props.lang),
  }))
);

const focusOptions = computed<Array<{ label: string; value: BaseAuditFocus }>>(() =>
  props.lang === 'zh'
    ? [
        { label: '夜间 24h 不断工', value: 'nocturnal_24h' },
        { label: '白昼产能', value: 'daytime_output' },
        { label: '均衡体检', value: 'balanced' },
      ]
    : [
        { label: '24h Night Shift', value: 'nocturnal_24h' },
        { label: 'Daytime Output', value: 'daytime_output' },
        { label: 'Balanced Audit', value: 'balanced' },
      ]
);

const speciesMap = computed(() => buildSpeciesLookup(props.gameData.species));
const passiveMap = computed(() => new Map(props.gameData.passives.map((p) => [p.id, p])));

const selectedCamp = computed(
  () => guildCamps.value.find((b) => b.baseCampId === selectedBaseId.value) ?? guildCamps.value[0]
);

const issueCount = computed(
  () => (result.value?.workBreakdown.filter((w) => w.status !== 'ok').length ?? 0)
);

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
      <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px;">
        <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px;">
          <span class="wb-muted" style="margin-right: 4px;">所属公会据点：</span>
          <button
            v-for="opt in baseOptions"
            :key="opt.camp.baseCampId"
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': selectedCamp?.baseCampId === opt.camp.baseCampId }"
            @click="selectedBaseId = opt.camp.baseCampId"
          >
            <span>{{ opt.label }}</span>
            <span class="wb-muted tabular-nums" style="font-size: 11px;">
              Lv.{{ opt.camp.level }} · {{ opt.camp.workerPalIds.length }}只
            </span>
          </button>
        </div>

        <div style="display: flex; align-items: center; gap: 8px;">
          <span class="wb-muted">体检侧重：</span>
          <n-radio-group v-model:value="focus" size="small">
            <n-radio-button v-for="fo in focusOptions" :key="fo.value" :value="fo.value">
              {{ fo.label }}
            </n-radio-button>
          </n-radio-group>
        </div>
      </div>
    </n-card>

    <template v-if="result && selectedCamp">
      <div class="wb-kpi-grid">
        <div class="wb-card wb-kpi-card" :class="result.healthScore >= 80 ? 'wb-kpi-emerald' : 'wb-kpi-gold'">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span class="wb-muted">据点综合健康分</span>
            <span class="wb-kpi-icon" style="color: var(--wb-emerald);"><Activity :size="15" /></span>
          </div>
          <div style="font-size: 28px; font-weight: 700; margin: 10px 0 4px;" class="tabular-nums">
            <span :style="{ color: result.healthScore >= 80 ? 'var(--wb-emerald)' : 'var(--wb-gold)' }">{{ result.healthScore }}</span>
            <span class="wb-muted" style="font-size: 14px;"> / 100</span>
          </div>
          <div class="wb-muted">按{{ focus === 'nocturnal_24h' ? '夜班 24h' : '日班' }}工种需求评估</div>
        </div>

        <div class="wb-card wb-kpi-card wb-kpi-sky">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span class="wb-muted">在岗工人 / 世界人数上限</span>
            <span class="wb-kpi-icon" style="color: var(--wb-accent);"><Users :size="15" /></span>
          </div>
          <div style="font-size: 28px; font-weight: 700; margin: 10px 0 4px;" class="tabular-nums">
            <span style="color: var(--wb-accent);">{{ selectedCamp.workerPalIds.length }}</span>
            <span class="wb-muted" style="font-size: 14px;"> / {{ save.worldMeta.baseCampWorkerMaxNum }}</span>
          </div>
          <div class="wb-muted">设施数 {{ selectedCamp.facilities.length }} 座 · 已按公会隔离</div>
        </div>

        <div class="wb-card wb-kpi-card" :class="selectedCamp.palBedCount >= selectedCamp.workerPalIds.length ? 'wb-kpi-emerald' : 'wb-kpi-gold'">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span class="wb-muted">帕鲁床位覆盖</span>
            <span class="wb-kpi-icon" style="color: var(--wb-violet);"><BedDouble :size="15" /></span>
          </div>
          <div style="font-size: 28px; font-weight: 700; margin: 10px 0 4px;" class="tabular-nums">
            {{ selectedCamp.palBedCount }}
            <span class="wb-muted" style="font-size: 14px;"> 张床</span>
          </div>
          <div class="wb-muted">
            {{ selectedCamp.palBedCount >= selectedCamp.workerPalIds.length ? '床位充足，无 SAN 值跌落风险' : `短缺 ${selectedCamp.workerPalIds.length - selectedCamp.palBedCount} 张床位` }}
          </div>
        </div>

        <div class="wb-card wb-kpi-card" :class="issueCount === 0 ? 'wb-kpi-emerald' : 'wb-kpi-gold'">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span class="wb-muted">工种红黄灯告警</span>
            <span class="wb-kpi-icon" style="color: var(--wb-gold);"><AlertTriangle :size="15" /></span>
          </div>
          <div style="font-size: 28px; font-weight: 700; margin: 10px 0 4px;" class="tabular-nums">
            <span :style="{ color: issueCount === 0 ? 'var(--wb-emerald)' : 'var(--wb-danger)' }">{{ issueCount }}</span>
            <span class="wb-muted" style="font-size: 14px;"> / {{ result.workBreakdown.length }} 项</span>
          </div>
          <div class="wb-muted">下方已为缺口筛出闲置 Top 3 替补</div>
        </div>
      </div>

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
                      {{ formatSpeciesDisplayName(cand.pal.speciesId, speciesMap, lang) }}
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
