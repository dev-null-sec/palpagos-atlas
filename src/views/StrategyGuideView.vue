<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NTag } from 'naive-ui';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Factory,
  GitFork,
  Shield,
  Sparkles,
  Swords,
} from 'lucide-vue-next';
import type { GameDataBundle } from '@/contracts/game-data';
import type { ParsedPalInstance, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import type { WorkbenchTab } from '@/views/OverviewView.vue';
import { buildSpeciesLookup } from '@/workers/base-audit.core';
import { formatSpeciesDisplayName } from '@/utils/display-names';
import { getElementIcon, getElementLabel } from '@/utils/work-icons';
import { BREEDING_PRESETS } from '@/data/breeding-presets';
import { FRUIT_ORCHARD_HIGHLIGHTS, WORK_BOOK_ACQUISITION_CHANNELS } from '@/data/acquisition-meta';
import { RECOMMENDED_FRUIT_LIST, TRAP_SKILL_LIST } from '@/data/skill-meta';
import {
  CAKE_TYPES_1_1,
  ELEMENT_COUNTER_RULES,
  GUIDE_CHAPTERS,
  INVESTMENT_META,
  STAGE_PLANS,
  type GuideBossPrepCard,
  type GuideChapterId,
  type GuideStagePal,
  type GuideStagePlan,
} from '@/data/strategy-guide';
import PalAvatar from '@/components/PalAvatar.vue';
import PalElementIcons from '@/components/PalElementIcons.vue';

const props = defineProps<{
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  gameData: GameDataBundle;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'navigate', tab: WorkbenchTab): void;
  (e: 'open-codex', speciesId: string): void;
  (e: 'open-skill-guide'): void;
  (e: 'breed-with-passives', payload: { speciesId: string; passiveIds: string[] }): void;
}>();

const activeChapter = ref<GuideChapterId>('roadmap');
const speciesMap = computed(() => buildSpeciesLookup(props.gameData.species));
const activeSkillMap = computed(() => new Map((props.gameData.activeSkills ?? []).map((s) => [s.id, s])));
const nocturnalWorkPresets = computed(() => BREEDING_PRESETS.filter((p) => p.category === 'work'));
const t0Fruits = computed(() => RECOMMENDED_FRUIT_LIST.filter((m) => m.tier === 't0_fruit'));

const preWorldTreeStages = computed(() => STAGE_PLANS.filter((s) => s.era === 'pre_world_tree'));
const postWorldTreeStages = computed(() => STAGE_PLANS.filter((s) => s.era === 'post_world_tree'));

const currentPlayerStageId = computed(() => {
  const lv = props.player.level ?? 1;
  const hit = STAGE_PLANS.find((s) => lv >= s.minLv && lv <= s.maxLv);
  return hit?.id ?? STAGE_PLANS[STAGE_PLANS.length - 1].id;
});

const selectedStageId = ref<string>(currentPlayerStageId.value);
const userPinnedStage = ref(false);
watch(currentPlayerStageId, (next) => {
  if (!userPinnedStage.value) selectedStageId.value = next;
});

function selectStage(id: string) {
  userPinnedStage.value = true;
  selectedStageId.value = id;
}

const activeStage = computed<GuideStagePlan>(
  () => STAGE_PLANS.find((s) => s.id === selectedStageId.value) ?? STAGE_PLANS[0]
);

const ownedBySpecies = computed(() => {
  const map = new Map<string, ParsedPalInstance[]>();
  for (const p of props.save.pals) {
    const canon = speciesMap.value.get(p.speciesId)?.id ?? p.speciesId;
    const arr = map.get(canon);
    if (arr) arr.push(p);
    else map.set(canon, [p]);
  }
  for (const arr of map.values()) {
    arr.sort((a, b) => b.condensationStar - a.condensationStar || b.level - a.level);
  }
  return map;
});

const defeatedBossSet = computed(
  () => new Set((props.player.defeatedBossIds ?? []).map((s) => s.toLowerCase()))
);

function getCaptureCount(speciesId: string): number {
  const direct = props.player.palCaptureCounts[speciesId];
  if (typeof direct === 'number') return direct;
  const low = speciesId.toLowerCase();
  for (const [k, v] of Object.entries(props.player.palCaptureCounts)) {
    if (k.toLowerCase() === low) return v;
  }
  return 0;
}

function getOwnedBest(speciesId: string): { count: number; maxStar: number } {
  const list = ownedBySpecies.value.get(speciesId) ?? [];
  return { count: list.length, maxStar: list[0]?.condensationStar ?? 0 };
}

function isBossCleared(boss: GuideBossPrepCard): boolean {
  if (boss.saveBossAliases?.some((a) => defeatedBossSet.value.has(a.toLowerCase()))) {
    return true;
  }
  if (boss.saveQuestId) {
    const qp = props.player.questProgress[boss.saveQuestId];
    if (qp && (qp.status === 'completed' || qp.completedStepIds.includes('defeat_tower'))) {
      return true;
    }
  }
  if (boss.checkOwnedSpeciesId) {
    if (getCaptureCount(boss.checkOwnedSpeciesId) > 0 || getOwnedBest(boss.checkOwnedSpeciesId).count > 0) {
      return true;
    }
  }
  return false;
}

function stageBossProgress(stage: GuideStagePlan): { cleared: number; total: number } {
  const cleared = stage.bosses.filter((b) => isBossCleared(b)).length;
  return { cleared, total: stage.bosses.length };
}

function handleStagePalClick(pal: GuideStagePal) {
  if (pal.presetId) {
    const preset = BREEDING_PRESETS.find((p) => p.id === pal.presetId);
    if (preset) {
      emit('breed-with-passives', { speciesId: preset.speciesId, passiveIds: preset.passiveIds });
      return;
    }
  }
  emit('open-codex', pal.speciesId);
}

function jumpPreset(presetId: string, fallbackSpeciesId: string) {
  const preset = BREEDING_PRESETS.find((p) => p.id === presetId);
  if (preset) {
    emit('breed-with-passives', { speciesId: preset.speciesId, passiveIds: preset.passiveIds });
  } else {
    emit('open-codex', fallbackSpeciesId);
  }
}
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <h1 class="wb-page-title">游玩攻略与 Boss 备战</h1>
      <div class="wb-inline-metrics">
        <span>当前角色 <b>Lv.{{ player.level }}</b></span>
        <span class="wb-sep">·</span>
        <span>已对照存档自动标出通关与持宠状态</span>
      </div>
    </div>

    <div class="wb-subtabs" role="tablist" aria-label="游玩攻略模块">
      <button
        v-for="ch in GUIDE_CHAPTERS"
        :key="ch.id"
        type="button"
        role="tab"
        class="wb-subtab"
        :class="{ 'is-active': activeChapter === ch.id }"
        :aria-selected="activeChapter === ch.id"
        @click="activeChapter = ch.id"
      >
        <span>{{ ch.label }}</span>
      </button>
    </div>

    <!-- ==================== TAB 1: 世界树前后分阶段闯关 & 必打 Boss 备战 ==================== -->
    <template v-if="activeChapter === 'roadmap'">
      <!-- 双纪元可视化时间轴（明确区分 世界树前 vs 世界树后） -->
      <section class="wb-card wb-era-stepper">
        <div class="wb-era-group">
          <div class="wb-era-head">
            <span class="wb-era-dot is-pre" />
            <strong>世界树前 · 主岛至天坠开拓期</strong>
            <span class="wb-muted">Lv.1 – 68（解锁奥沧鲸越墙登岛前）</span>
          </div>
          <div class="wb-stage-rail">
            <button
              v-for="st in preWorldTreeStages"
              :key="st.id"
              type="button"
              class="wb-stage-node"
              :class="{
                'is-active': activeStage.id === st.id,
                'is-current': currentPlayerStageId === st.id,
              }"
              @click="selectStage(st.id)"
            >
              <div class="wb-stage-node-top">
                <span class="wb-stage-code">{{ st.stageCode }}</span>
                <span class="wb-stage-lv tabular-nums">{{ st.levelRange }}</span>
                <span v-if="currentPlayerStageId === st.id" class="wb-stage-here">当前</span>
              </div>
              <div class="wb-stage-node-title">{{ st.shortTitle }}</div>
              <div class="wb-stage-node-meta tabular-nums">
                Boss {{ stageBossProgress(st).cleared }}/{{ stageBossProgress(st).total }}
              </div>
            </button>
          </div>
        </div>

        <div class="wb-era-divider" aria-hidden="true">
          <span>跨过樱岛北红墙</span>
          <ArrowRight :size="13" />
        </div>

        <div class="wb-era-group is-post">
          <div class="wb-era-head">
            <span class="wb-era-dot is-post" />
            <strong>世界树后 · 1.0 / 1.1 终局期</strong>
            <span class="wb-muted">Lv.68 – 80（世界树虹词 / 突变 / 觉醒 / 「霸」）</span>
          </div>
          <div class="wb-stage-rail is-two">
            <button
              v-for="st in postWorldTreeStages"
              :key="st.id"
              type="button"
              class="wb-stage-node is-post"
              :class="{
                'is-active': activeStage.id === st.id,
                'is-current': currentPlayerStageId === st.id,
              }"
              @click="selectStage(st.id)"
            >
              <div class="wb-stage-node-top">
                <span class="wb-stage-code">{{ st.stageCode }}</span>
                <span class="wb-stage-lv tabular-nums">{{ st.levelRange }}</span>
                <span v-if="currentPlayerStageId === st.id" class="wb-stage-here">当前</span>
              </div>
              <div class="wb-stage-node-title">{{ st.shortTitle }}</div>
              <div class="wb-stage-node-meta tabular-nums">
                Boss {{ stageBossProgress(st).cleared }}/{{ stageBossProgress(st).total }}
              </div>
            </button>
          </div>
        </div>
      </section>

      <!-- 当前选中阶段的可视化行动面板（零大段废话） -->
      <section class="wb-card wb-stage-banner" :class="{ 'is-post': activeStage.era === 'post_world_tree' }">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span class="wb-guide-stage-badge" :class="{ 'is-post': activeStage.era === 'post_world_tree' }">
              {{ activeStage.era === 'post_world_tree' ? '世界树后' : '世界树前' }} · {{ activeStage.stageCode }}
            </span>
            <span class="wb-pill-stat tabular-nums" style="padding: 2px 8px;">{{ activeStage.levelRange }}</span>
            <strong style="font-size: 15.5px; color: #f8fafc;">{{ activeStage.titleZh }}</strong>
          </div>
          <n-tag
            size="small"
            :bordered="false"
            :type="stageBossProgress(activeStage).cleared === stageBossProgress(activeStage).total ? 'success' : 'info'"
          >
            本阶段必打目标 {{ stageBossProgress(activeStage).cleared }} / {{ stageBossProgress(activeStage).total }} 已达成
          </n-tag>
        </div>
        <div style="margin-top: 6px; font-size: 12.5px; color: var(--wb-text-soft); line-height: 1.55;">
          {{ activeStage.headlineZh }}
        </div>
      </section>

      <!-- Block A: 按顺序干这 4 件事（编号横排行动卡） -->
      <section style="display: flex; flex-direction: column; gap: 10px;">
        <div class="wb-section-head-row">
          <strong style="font-size: 14px; color: #f8fafc;">一、这一阶段按顺序干这 {{ activeStage.actions.length }} 件事</strong>
          <span class="wb-muted" style="font-size: 11.5px;">按编号推进，绝不走弯路</span>
        </div>
        <div class="wb-action-step-grid">
          <article v-for="act in activeStage.actions" :key="act.stepNo" class="wb-card wb-action-step-card">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
              <span class="wb-step-num tabular-nums">{{ act.stepNo }}</span>
              <span class="wb-step-tag">{{ act.tagZh }}</span>
            </div>
            <strong style="font-size: 13.5px; color: #f8fafc; margin-top: 8px;">{{ act.titleZh }}</strong>
            <p class="wb-muted" style="margin: 5px 0 0; font-size: 12px; line-height: 1.55; flex: 1;">
              {{ act.descZh }}
            </p>
            <div v-if="act.jumpTab" style="margin-top: 10px;">
              <n-button size="tiny" secondary type="primary" @click="emit('navigate', act.jumpTab)">
                {{ act.jumpLabel || '前往工具' }}
                <template #icon><ArrowRight :size="12" /></template>
              </n-button>
            </div>
          </article>
        </div>
      </section>

      <!-- Block B: 本阶段必打 Boss & 备战卡片 -->
      <section style="display: flex; flex-direction: column; gap: 10px;">
        <div class="wb-section-head-row">
          <strong style="font-size: 14px; color: #f8fafc;">二、本阶段必打 Boss 与备战方案</strong>
          <span class="wb-muted" style="font-size: 11.5px;">直接标出属性弱点、推荐装备、克制帕鲁（头像可点）与保命打法</span>
        </div>

        <div class="wb-boss-prep-grid">
          <article
            v-for="boss in activeStage.bosses"
            :key="boss.id"
            class="wb-card wb-boss-prep-card"
            :class="{ 'is-cleared': isBossCleared(boss) }"
          >
            <!-- Boss 头部 -->
            <div class="wb-boss-prep-head">
              <div style="display: flex; align-items: center; gap: 11px; min-width: 0;">
                <PalAvatar :species="speciesMap.get(boss.bossSpeciesId)" :species-id="boss.bossSpeciesId" :size="48" />
                <div style="min-width: 0;">
                  <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                    <strong style="font-size: 14.5px; color: #f8fafc;">{{ boss.nameZh }}</strong>
                    <span class="wb-pill-stat tabular-nums" style="padding: 1px 7px; font-size: 11px;">{{ boss.levelLabel }}</span>
                  </div>
                  <div class="wb-muted" style="font-size: 11.5px; margin-top: 2px;">
                    {{ boss.categoryTag }} · {{ boss.locationZh }}
                  </div>
                </div>
              </div>
              <n-tag
                size="small"
                :bordered="false"
                :type="isBossCleared(boss) ? 'success' : 'warning'"
                style="flex-shrink: 0;"
              >
                <template v-if="isBossCleared(boss)" #icon><CheckCircle2 :size="13" /></template>
                {{ isBossCleared(boss) ? '存档已达成' : '待挑战' }}
              </n-tag>
            </div>

            <!-- 属性弱点可视化对照条 -->
            <div class="wb-boss-matchup-strip">
              <div style="display: inline-flex; align-items: center; gap: 5px;">
                <span class="wb-muted" style="font-size: 11.5px;">Boss 属性</span>
                <span v-for="el in boss.bossElements" :key="`be-${el}`" class="wb-el-chip">
                  <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
                  {{ getElementLabel(el, lang) }}
                </span>
              </div>
              <ArrowRight :size="13" style="color: #5eead4; flex-shrink: 0;" />
              <div style="display: inline-flex; align-items: center; gap: 5px; flex-wrap: wrap;">
                <span style="font-size: 11.5px; color: #6ee7b7; font-weight: 600;">弱点 2× 推荐带</span>
                <span v-for="el in boss.weakElements" :key="`we-${el}`" class="wb-el-chip is-counter">
                  <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
                  {{ getElementLabel(el, lang) }}
                </span>
              </div>
            </div>

            <!-- 4 格结构化备战清单 -->
            <div class="wb-boss-prep-body">
              <div class="wb-boss-prep-cell">
                <div class="wb-boss-cell-label"><Shield :size="12" /> 推荐装备</div>
                <div class="wb-boss-cell-text">{{ boss.gearZh }}</div>
              </div>

              <div class="wb-boss-prep-cell">
                <div class="wb-boss-cell-label"><Swords :size="12" /> 推荐出战帕鲁（点击看栖息地）</div>
                <div style="display: flex; flex-wrap: wrap; gap: 5px; margin-top: 4px;">
                  <button
                    v-for="pid in boss.recommendedPalIds"
                    :key="pid"
                    type="button"
                    class="wb-mini-pal-chip"
                    @click="emit('open-codex', pid)"
                  >
                    <PalAvatar :species="speciesMap.get(pid)" :species-id="pid" :size="20" />
                    <span>{{ formatSpeciesDisplayName(pid, speciesMap, lang) }}</span>
                    <span v-if="getOwnedBest(pid).count > 0" class="wb-flex-owned-dot" title="当前存档已持有" />
                  </button>
                </div>
              </div>

              <div class="wb-boss-prep-cell is-full">
                <div class="wb-boss-cell-label"><Sparkles :size="12" /> 打法与保命要点</div>
                <ul class="wb-boss-tactic-list">
                  <li v-for="(t, idx) in boss.tacticsZh" :key="idx">{{ t }}</li>
                </ul>
              </div>
            </div>

            <div class="wb-boss-prep-foot">
              <span style="color: #fcd34d; font-weight: 600;">击败收益：</span>
              <span style="color: #dbe7e4;">{{ boss.rewardZh }}</span>
            </div>
          </article>
        </div>
      </section>

      <!-- Block C: 本阶段必抓 / 必配帕鲁（明确投资层级，绝不误导浪费蛋糕） -->
      <section class="wb-card" style="display: flex; flex-direction: column; gap: 10px;">
        <div class="wb-section-head-row">
          <strong style="font-size: 14px; color: #f8fafc;">三、本阶段必抓 / 必配帕鲁（已标明投入层级）</strong>
          <span class="wb-muted" style="font-size: 11.5px;">看清「抓来即用」「满 4★ 免洗词条」与「值得洗 4 词条」，把蛋糕花在刀刃上</span>
        </div>
        <div class="wb-stage-pal-grid">
          <div v-for="kp in activeStage.keyPals" :key="kp.speciesId" class="wb-stage-pal-card">
            <div style="display: flex; align-items: center; gap: 9px;">
              <PalAvatar :species="speciesMap.get(kp.speciesId)" :species-id="kp.speciesId" :size="38" />
              <div style="min-width: 0; flex: 1;">
                <span class="wb-pal-name-row">
                  <PalElementIcons :elements="speciesMap.get(kp.speciesId)?.elements" :size="13" :lang="lang" />
                  <strong style="font-size: 13px; color: #f8fafc; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                    {{ formatSpeciesDisplayName(kp.speciesId, speciesMap, lang) }}
                  </strong>
                </span>
                <div class="wb-muted tabular-nums" style="font-size: 11px; margin-top: 2px;">
                  <template v-if="getOwnedBest(kp.speciesId).count > 0">
                    已有 {{ getOwnedBest(kp.speciesId).count }} 只 · 最高 {{ getOwnedBest(kp.speciesId).maxStar }}★
                  </template>
                  <template v-else>仓库暂缺</template>
                </div>
              </div>
            </div>
            <div class="wb-muted" style="font-size: 11.5px; line-height: 1.45; flex: 1;">{{ kp.roleZh }}</div>
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; padding-top: 6px; border-top: 1px solid var(--wb-border);">
              <span class="wb-invest-pill" :class="INVESTMENT_META[kp.investment].cls">
                {{ INVESTMENT_META[kp.investment].label }}
              </span>
              <n-button size="tiny" quaternary type="primary" @click="handleStagePalClick(kp)">
                {{ kp.presetId ? '去配种' : '栖息地' }}
              </n-button>
            </div>
          </div>
        </div>
        <div class="wb-guide-callout" style="margin-top: 2px;">
          <strong>{{ activeStage.milestoneCheckZh }}</strong>
        </div>
      </section>
    </template>

    <!-- ==================== TAB 2: 配种与双蛋加速流水线（4 步可视化） ==================== -->
    <template v-else-if="activeChapter === 'breeding_pipeline'">
      <section class="wb-card wb-guide-intro">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;">
          <div>
            <strong style="font-size: 15px; color: #f8fafc;">1.0 / 1.1 高效配种四步流水线：双蛋 + 育婴加速 + 手术台省 70% 蛋糕</strong>
            <div class="wb-muted" style="font-size: 12.5px; margin-top: 4px;">
              先配齐下面这批「配种基础设施宠」，之后洗任何终局神宠速度翻倍、蛋糕消耗砍半！
            </div>
          </div>
          <n-button size="small" secondary type="primary" @click="emit('navigate', 'breeding')">
            <template #icon><GitFork :size="14" /></template>
            打开配种计算器
          </n-button>
        </div>
      </section>

      <!-- Step 1 & Step 2: 超级配种据点光环 + 随身捡双蛋双神 -->
      <div class="wb-card-grid-2">
        <section class="wb-card" style="display: flex; flex-direction: column; gap: 10px;">
          <div style="display: flex; align-items: center; gap: 8px;">
            <span class="wb-step-num">01</span>
            <strong style="font-size: 14px; color: #f8fafc;">据点产蛋 / 孵蛋加速（放配种基地即生效）</strong>
          </div>
          <div style="display: flex; flex-direction: column; gap: 8px;">
            <div class="wb-pipeline-pal-box">
              <PalAvatar :species="speciesMap.get('Plesiosaur')" species-id="Plesiosaur" :size="42" />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                  <strong style="font-size: 13.5px; color: #f8fafc;">梁叶龙</strong>
                  <n-tag size="tiny" :bordered="false" style="background: rgba(45,212,191,0.14); color: #5eead4;">产蛋 +50%</n-tag>
                  <span class="wb-muted tabular-nums" style="font-size: 11px;">
                    {{ getOwnedBest('Plesiosaur').count > 0 ? `最高 ${getOwnedBest('Plesiosaur').maxStar}★` : '未持有' }}
                  </span>
                </div>
                <div class="wb-muted" style="font-size: 11.5px; margin-top: 3px;">
                  4★ 全据点配种牧场产蛋提速 50%！再洗「育婴师(+30%产蛋/孵化) + 吸血鬼(夜行)」叠加起飞。
                </div>
              </div>
              <n-button size="tiny" secondary type="primary" @click="jumpPreset('breed_plesiosaur_egg_speed', 'Plesiosaur')">配种</n-button>
            </div>

            <div class="wb-pipeline-pal-box">
              <PalAvatar :species="speciesMap.get('ThunderFluffyBird')" species-id="ThunderFluffyBird" :size="42" />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                  <strong style="font-size: 13.5px; color: #f8fafc;">雷云鹫</strong>
                  <n-tag size="tiny" :bordered="false" style="background: rgba(45,212,191,0.14); color: #5eead4;">孵化 +40%</n-tag>
                  <span class="wb-muted tabular-nums" style="font-size: 11px;">
                    {{ getOwnedBest('ThunderFluffyBird').count > 0 ? `最高 ${getOwnedBest('ThunderFluffyBird').maxStar}★` : '未持有' }}
                  </span>
                </div>
                <div class="wb-muted" style="font-size: 11.5px; margin-top: 3px;">
                  4★ 全据点孵蛋器提速 40%，同样搭「育婴师 + 吸血鬼」，联机/非 0 秒孵蛋服必配！
                </div>
              </div>
              <n-button size="tiny" secondary type="primary" @click="jumpPreset('breed_thunder_fluffy_hatch', 'ThunderFluffyBird')">配种</n-button>
            </div>
          </div>
          <div class="wb-guide-callout" style="margin-top: 2px;">
            <strong>双亲再打「博爱主义者」：</strong>产蛋速度直接 +100%（Lv.38 帕鲁手术台常驻，花金币直接打，刷 116 只浓缩狗粮神速！）。
          </div>
        </section>

        <section class="wb-card" style="display: flex; flex-direction: column; gap: 10px;">
          <div style="display: flex; align-items: center; gap: 8px;">
            <span class="wb-step-num">02</span>
            <strong style="font-size: 14px; color: #f8fafc;">随身捡蛋双神（捡蛋必带！满 4★ 免洗 4 词条）</strong>
          </div>
          <div style="display: flex; flex-direction: column; gap: 8px;">
            <div class="wb-pipeline-pal-box">
              <PalAvatar :species="speciesMap.get('NaughtyCat')" species-id="NaughtyCat" :size="42" />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                  <strong style="font-size: 13.5px; color: #f8fafc;">笑魇猫（双蛋真神）</strong>
                  <n-tag size="tiny" :bordered="false" style="background: rgba(245,185,66,0.16); color: #fcd34d;">75% 再捡 1 颗</n-tag>
                  <span class="wb-muted tabular-nums" style="font-size: 11px;">
                    {{ getOwnedBest('NaughtyCat').count > 0 ? `最高 ${getOwnedBest('NaughtyCat').maxStar}★` : '未持有' }}
                  </span>
                </div>
                <div class="wb-muted" style="font-size: 11.5px; margin-top: 3px;">
                  随身带着去牧场捡蛋，最高 75% 概率 1 变 2！配合蔬菜蛋糕等于 1 块蛋糕出 3~4 颗蛋！
                </div>
              </div>
              <n-button size="tiny" secondary @click="emit('open-codex', 'NaughtyCat')">栖息地</n-button>
            </div>

            <div class="wb-pipeline-pal-box">
              <PalAvatar :species="speciesMap.get('SakuraSaurus_Water')" species-id="SakuraSaurus_Water" :size="42" />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                  <strong style="font-size: 13.5px; color: #f8fafc;">海誓龙（变头目蛋）</strong>
                  <n-tag size="tiny" :bordered="false" style="background: rgba(168,85,247,0.16); color: #d8b4fe;">55% 变 Alpha 蛋</n-tag>
                  <span class="wb-muted tabular-nums" style="font-size: 11px;">
                    {{ getOwnedBest('SakuraSaurus_Water').count > 0 ? `最高 ${getOwnedBest('SakuraSaurus_Water').maxStar}★` : '未持有' }}
                  </span>
                </div>
                <div class="wb-muted" style="font-size: 11.5px; margin-top: 3px;">
                  随身带着捡蛋最高 55% 升格为头目蛋（血量更高），比连理龙(45%)多 10%。
                </div>
              </div>
              <n-button size="tiny" secondary @click="emit('open-codex', 'SakuraSaurus_Water')">栖息地</n-button>
            </div>
          </div>
          <div class="wb-guide-callout is-warn" style="margin-top: 2px;">
            <strong>快速满星技巧：</strong>笑魇猫和海誓龙不用洗 4 战斗词条——给双亲在手术台打上「博爱主义者」，放牧场生满 116 只直接浓缩到 4★ 就能用一辈子！
          </div>
        </section>
      </div>

      <!-- Step 3: 蛋糕三巨头 + 5 种 1.0/1.1 专用蛋糕对照 -->
      <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
          <span class="wb-step-num">03</span>
          <strong style="font-size: 14px; color: #f8fafc;">蛋糕产粮三巨头 + 5 种 1.0/1.1 配种蛋糕怎么选</strong>
        </div>

        <div class="wb-card-grid-3">
          <div class="wb-pipeline-pal-box">
            <PalAvatar :species="speciesMap.get('Cowpal')" species-id="Cowpal" :size="36" />
            <div style="flex: 1; min-width: 0;">
              <strong style="font-size: 13px; color: #f8fafc;">波霸牛 · 产奶</strong>
              <div class="wb-muted" style="font-size: 11px;">牧场之主+恶魔手+卓绝+吸血鬼</div>
            </div>
            <n-button size="tiny" quaternary type="primary" @click="jumpPreset('breed_cowpal_ranch', 'Cowpal')">配种</n-button>
          </div>
          <div class="wb-pipeline-pal-box">
            <PalAvatar :species="speciesMap.get('ChickenPal')" species-id="ChickenPal" :size="36" />
            <div style="flex: 1; min-width: 0;">
              <strong style="font-size: 13px; color: #f8fafc;">皮皮鸡 · 产蛋</strong>
              <div class="wb-muted" style="font-size: 11px;">牧场之主+恶魔手+卓绝+吸血鬼</div>
            </div>
            <n-button size="tiny" quaternary type="primary" @click="jumpPreset('breed_chicken_ranch', 'ChickenPal')">配种</n-button>
          </div>
          <div class="wb-pipeline-pal-box">
            <PalAvatar :species="speciesMap.get('SoldierBee')" species-id="SoldierBee" :size="36" />
            <div style="flex: 1; min-width: 0;">
              <strong style="font-size: 13px; color: #f8fafc;">骑士蜂 · 蜂蜜</strong>
              <div class="wb-muted" style="font-size: 11px;">牧场之主+恶魔手+卓绝+吸血鬼</div>
            </div>
            <n-button size="tiny" quaternary type="primary" @click="jumpPreset('breed_soldier_bee_ranch', 'SoldierBee')">配种</n-button>
          </div>
        </div>

        <div class="wb-cake-grid">
          <div v-for="ck in CAKE_TYPES_1_1" :key="ck.nameZh" class="wb-acq-mini-card">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
              <strong style="font-size: 13px; color: #f8fafc;">{{ ck.nameZh }}</strong>
              <span style="font-size: 11px; color: #5eead4; font-weight: 600;">{{ ck.effectTagZh }}</span>
            </div>
            <div class="wb-muted" style="font-size: 11.5px; margin-top: 4px; line-height: 1.45;">{{ ck.useCaseZh }}</div>
          </div>
        </div>
      </section>

      <!-- Step 4: 手术台 vs 配种分工矩阵 -->
      <section class="wb-card" style="display: flex; flex-direction: column; gap: 10px;">
        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
          <span class="wb-step-num">04</span>
          <strong style="font-size: 14px; color: #f8fafc;">帕鲁手术台（Lv.38）省蛋糕分工：哪些别傻孵、哪些必须配</strong>
        </div>
        <div class="wb-card-grid-3">
          <div class="wb-guide-subpanel">
            <div class="wb-guide-sublabel" style="color: #6ee7b7;">手术台常驻（建好花金币直打）</div>
            <ul class="wb-guide-list">
              <li>打工：<strong>社畜</strong>、认真、<strong>不眠</strong>、工作狂、积极思维、节食大师</li>
              <li>功能：<strong>博爱主义者</strong>、手下留情、凶猛、游泳健将、矿山首领、采伐领袖</li>
            </ul>
          </div>
          <div class="wb-guide-subpanel">
            <div class="wb-guide-sublabel" style="color: #5eead4;">永久芯片（买一次无限植入）</div>
            <ul class="wb-guide-list">
              <li><strong>小型聚落悬赏官(74,-487)</strong>：工匠精神、顽强肉体、脑筋</li>
              <li><strong>帕鲁竞技场(633,16)</strong>：<strong>沉着冷静</strong>、<strong>运动健将</strong>、无限精力</li>
            </ul>
          </div>
          <div class="wb-guide-subpanel">
            <div class="wb-guide-sublabel" style="color: #fcd34d;">必须配种遗传 / 一次性植入体</div>
            <ul class="wb-guide-list">
              <li><strong>世界树虹词</strong>：双刃圣剑、恶魔之手、次元跳跃、破坏神、守护圣盾</li>
              <li><strong>突变/神兽/常规虹词</strong>：不死之身、特殊体质、育婴师、传说、魔女、永炎、侵略者、鬼神、卓绝、神速、吸血鬼、牧场之主</li>
            </ul>
          </div>
        </div>
      </section>
    </template>

    <!-- ==================== TAB 3: 战斗克制与体系速查 ==================== -->
    <template v-else-if="activeChapter === 'combat_matrix'">
      <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
          <strong style="font-size: 14.5px; color: #f8fafc;">一、九属性克制速查（克制 2× · 被克 0.5× · 同属技 +20%）</strong>
        </div>
        <div class="wb-card-grid-3">
          <div v-for="rule in ELEMENT_COUNTER_RULES" :key="rule.attacker" class="wb-acq-mini-card">
            <div style="display: flex; align-items: center; gap: 7px; margin-bottom: 4px; flex-wrap: wrap;">
              <span style="display: inline-flex; align-items: center; gap: 4px;">
                <img :src="getElementIcon(rule.attacker)" alt="" style="width: 15px; height: 15px;" />
                <strong style="font-size: 13px; color: #f8fafc;">{{ getElementLabel(rule.attacker, lang) }}</strong>
              </span>
              <ArrowRight :size="12" class="wb-muted" />
              <template v-if="rule.strongAgainst.length > 0">
                <span v-for="t in rule.strongAgainst" :key="t" class="wb-el-chip is-counter">
                  <img :src="getElementIcon(t)" alt="" style="width: 13px; height: 13px;" />
                  {{ getElementLabel(t, lang) }}
                </span>
              </template>
              <span v-else class="wb-muted" style="font-size: 11.5px;">无克制</span>
            </div>
            <div class="wb-muted" style="font-size: 11.5px;">{{ rule.noteZh }}</div>
          </div>
        </div>
      </section>

      <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
          <strong style="font-size: 14.5px; color: #f8fafc;">二、人形帕鲁体系 vs 纯帕鲁体系（严禁混搭）</strong>
          <n-button size="tiny" secondary type="primary" @click="emit('navigate', 'teams')">
            <template #icon><Swords :size="13" /></template>
            去「配队与备战」照抄完整 6 套阵容
          </n-button>
        </div>
        <div class="wb-card-grid-2">
          <div class="wb-guide-subpanel">
            <div class="wb-guide-sublabel" style="color: #5eead4;">路线 A · 人形帕鲁体系（玩家拿枪 C）</div>
            <ul class="wb-guide-list">
              <li><strong>核心底座</strong>：4★ 墨罗娜(+80%) + 蓝小鲨(+20%) + 红小鲨(+20%) = +120% 玩家攻。</li>
              <li><strong>灵活后 2 槽</strong>：打 Boss 带「召唤转属(+50%) + 对应克制(+40%)」，刷本带「白真雪雀(+50%装弹) + 武器增伤/护盾」。</li>
              <li><strong>词条统一</strong>：全队 5 只「突袭指挥官 + 铁壁军师 + 装填大师 + 特殊体质」，<strong>不带双刃/鬼神</strong>。</li>
            </ul>
          </div>
          <div class="wb-guide-subpanel">
            <div class="wb-guide-sublabel" style="color: #fcd34d;">路线 B · 纯帕鲁体系（主力帕鲁 C）</div>
            <ul class="wb-guide-list">
              <li><strong>核心乘区</strong>：波鲁杰克斯(30层+150%攻防) + 织夜鹿(+80%帕攻) + 同系+30% + 丹烽/贝菈露洁/霄龙/双骑。</li>
              <li><strong>保命关键</strong>：玩家轻点射续 30 层，绝不能暴毙（一倒清层），第 5 槽常备 4★ 艾基鲁迦 80% 护盾减伤。</li>
              <li><strong>词条统一</strong>：主 C 满攻 + 不死之身吸血；4 辅助纯防「守护圣盾 + 金刚之躯 + 特殊体质 + 铁壁军师」，<strong>不混墨罗娜/突袭</strong>。</li>
            </ul>
          </div>
        </div>
      </section>

      <section class="wb-card" style="display: flex; flex-direction: column; gap: 10px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
          <strong style="font-size: 14.5px; color: #f8fafc;">三、主动技取舍：5 颗 T0 必刷果实 vs 7 大陷阱技能</strong>
          <n-button size="tiny" quaternary type="info" @click="emit('open-skill-guide')">
            查全部技能与农园突变获取 <template #icon><ArrowRight :size="12" /></template>
          </n-button>
        </div>
        <div class="wb-card-grid-2">
          <div class="wb-guide-subpanel">
            <div class="wb-guide-sublabel" style="color: #6ee7b7;">必刷 T0 果实（脱手 / 脚下多段 / 短 CD）</div>
            <ul class="wb-guide-list">
              <li v-for="m in t0Fruits" :key="m.id">
                <strong style="color: #eef2f4;">{{ activeSkillMap.get(m.id)?.nameZh ?? m.id }}</strong>：{{ m.verdictZh }}
              </li>
            </ul>
          </div>
          <div class="wb-guide-subpanel">
            <div class="wb-guide-sublabel" style="color: #fca5a5;">7 大实战陷阱技（站桩僵直/自爆，务必换掉）</div>
            <ul class="wb-guide-list">
              <li v-for="t in TRAP_SKILL_LIST" :key="t.id">
                <strong style="color: #fecaca;">{{ activeSkillMap.get(t.id)?.nameZh ?? t.id }}（{{ t.badgeZh }}）</strong>：{{ t.verdictZh }}
              </li>
            </ul>
          </div>
        </div>
      </section>
    </template>

    <!-- ==================== TAB 4: 据点满书与技能书渠道 ==================== -->
    <template v-else>
      <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
          <div>
            <strong style="font-size: 14.5px; color: #f8fafc;">一、暗系夜行满书 9 工种毕业表（省下吸血鬼槽，4 槽纯工速 +245%）</strong>
            <div class="wb-muted" style="font-size: 12px; margin-top: 3px;">
              配种只需锁住「恶魔之手 + 卓绝技艺」，后两条「工匠精神 + 社畜」直接上 Lv.38 帕鲁手术台补齐！
            </div>
          </div>
          <n-button size="tiny" secondary type="primary" @click="emit('navigate', 'base')">
            <template #icon><Factory :size="13" /></template>
            体检自家据点
          </n-button>
        </div>

        <div class="wb-card-grid-3">
          <div v-for="preset in nocturnalWorkPresets" :key="preset.id" class="wb-pipeline-pal-box">
            <PalAvatar :species="speciesMap.get(preset.speciesId)" :species-id="preset.speciesId" :size="36" />
            <div style="flex: 1; min-width: 0;">
              <strong style="font-size: 13px; color: #f8fafc;">{{ preset.label }}</strong>
              <div style="font-size: 11px; color: #5eead4;">{{ preset.roleTag }}</div>
            </div>
            <n-button
              size="tiny"
              quaternary
              type="primary"
              @click="emit('breed-with-passives', { speciesId: preset.speciesId, passiveIds: preset.passiveIds })"
            >
              配种
            </n-button>
          </div>
        </div>
      </section>

      <section class="wb-card" style="display: flex; flex-direction: column; gap: 10px;">
        <strong style="font-size: 14.5px; color: #f8fafc;">二、应用技能书（工作适应性 +1）五大刷法</strong>
        <div class="wb-card-grid-3">
          <div v-for="ch in WORK_BOOK_ACQUISITION_CHANNELS" :key="ch.titleZh" class="wb-acq-mini-card">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 4px;">
              <strong style="font-size: 12.5px; color: #eef2f4;">{{ ch.titleZh }}</strong>
              <n-tag size="tiny" :bordered="false" style="background: rgba(45,212,191,0.12); color: #5eead4;">{{ ch.tagZh }}</n-tag>
            </div>
            <div class="wb-muted" style="font-size: 11.5px; line-height: 1.5;">{{ ch.summaryZh }}</div>
            <div style="font-size: 11px; color: #6ee7b7; margin-top: 5px;">技巧：{{ ch.tipZh }}</div>
          </div>
        </div>
      </section>

      <section class="wb-card" style="display: flex; flex-direction: column; gap: 10px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
          <strong style="font-size: 14.5px; color: #f8fafc;">三、据点挂机种「技能果实农园」3 号位突变速查</strong>
          <n-button size="tiny" quaternary type="info" @click="emit('navigate', 'atlas')">
            <template #icon><Compass :size="12" /></template>
            去地图看野外果实树
          </n-button>
        </div>
        <div class="wb-card-grid-3">
          <div v-for="row in FRUIT_ORCHARD_HIGHLIGHTS" :key="row.element" class="wb-acq-mini-card">
            <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 4px;">
              <img :src="getElementIcon(row.element)" alt="" style="width: 14px; height: 14px;" />
              <strong style="font-size: 12.5px; color: #eef2f4;">{{ getElementLabel(row.element, lang) }}系农园</strong>
            </div>
            <div class="wb-muted" style="font-size: 11.5px;">{{ row.seedHintZh }}</div>
            <div style="font-size: 11.5px; color: #6ee7b7; margin-top: 4px; font-weight: 600;">
              → {{ row.targets.map((t) => t.nameZh).join(' / ') }}
            </div>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>
