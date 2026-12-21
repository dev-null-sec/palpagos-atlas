<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NTag } from 'naive-ui';
import { ArrowRight, CheckCircle2, Compass, Factory, GitFork, Swords } from 'lucide-vue-next';
import type { GameDataBundle } from '@/contracts/game-data';
import type { ParsedPalInstance, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import type { WorkbenchTab } from '@/views/OverviewView.vue';
import { buildSpeciesLookup } from '@/workers/base-audit.core';
import { formatSpeciesDisplayName } from '@/utils/display-names';
import { getElementIcon, getElementLabel, getWorkIcon } from '@/utils/work-icons';
import { BREEDING_PRESETS } from '@/data/breeding-presets';
import { FRUIT_ORCHARD_HIGHLIGHTS, WORK_BOOK_ACQUISITION_CHANNELS } from '@/data/acquisition-meta';
import { RECOMMENDED_FRUIT_LIST, TRAP_SKILL_LIST } from '@/data/skill-meta';
import {
  CAKE_TYPES_1_1,
  ELEMENT_COUNTER_RULES,
  GUIDE_CHAPTERS,
  INVESTMENT_META,
  STAGE_PLANS,
  WORK_BOOK_CHANNEL_ICONS,
  type GuideBossPrepCard,
  type GuideChapterId,
  type GuideStagePal,
  type GuideStagePlan,
} from '@/data/strategy-guide';
import PalAvatar from '@/components/PalAvatar.vue';
import PalElementIcons from '@/components/PalElementIcons.vue';

import type { EndgameDifficultyKey } from '@/data/endgame-bosses';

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
  (e: 'open-boss-audit', payload: { bossId: string; tierKey?: EndgameDifficultyKey }): void;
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
  if (boss.saveBossAliases?.some((a) => defeatedBossSet.value.has(a.toLowerCase()))) return true;
  if (boss.saveQuestId) {
    const qp = props.player.questProgress[boss.saveQuestId];
    if (qp && (qp.status === 'completed' || qp.completedStepIds.includes('defeat_tower'))) return true;
  }
  if (boss.checkOwnedSpeciesId) {
    if (getCaptureCount(boss.checkOwnedSpeciesId) > 0 || getOwnedBest(boss.checkOwnedSpeciesId).count > 0) return true;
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

const WORK_PRESET_ICONS: Record<string, string> = {
  work_monochrome_queen: getWorkIcon('Handcraft'),
  work_black_metal_dragon: getWorkIcon('Mining'),
  work_manticore_dark: getWorkIcon('EmitFlame'),
  work_ghost_anglerfish: getWorkIcon('Watering'),
  work_flower_prince: getWorkIcon('Seeding'),
  work_hades_bird_electric: getWorkIcon('GenerateElectricity'),
  work_ghost_dragon_transport: getWorkIcon('Transport'),
  work_white_deer_dark: getWorkIcon('Deforest'),
  work_bird_dragon_ice: getWorkIcon('Cool'),
};

const COMBAT_ARCHETYPES = [
  {
    id: 'human',
    titleZh: '人形枪械转属流',
    badgeZh: '通用 / 奥沧鲸 / 高塔',
    accentColor: '#5eead4',
    palIds: ['MonochromeQueen', 'SharkKid', 'SharkKid_Fire', 'ScorpionMan_Electric', 'Kirin'],
    points: [
      '底座：墨罗娜(+80%) + 蓝/红小鲨(+40%) = +120% 玩家攻',
      '后 2 槽按 Boss 弱点切转属(+50%) + 克制(+40%)，或白真雪雀装弹',
      '全队词条：突袭 + 铁壁 + 装填 + 特殊体质（绝不打帕鲁攻）',
    ],
  },
  {
    id: 'poison',
    titleZh: '1.1 毒流贝菈露洁',
    badgeZh: '枯星龙 / 终局团本真神',
    accentColor: '#d8b4fe',
    palIds: ['NightLady_Dark', 'ThunderDragonMan', 'ScorpionMan', 'OniGhostGirl', 'SleeveRabbit'],
    points: [
      '毒箭挂毒 + 吓丝妮令 Boss 攻击 -80% 防秒杀 + 蛊刺妖增伤 +65%',
      '兔绣袖缩短伙伴技冷却 -50%，高频连发 2.5× 噩梦绽放',
      '辅助全员纯防词条，无人机/点射续波鲁杰克斯 30 层 (+150%)',
    ],
  },
  {
    id: 'iron',
    titleZh: '丹烽铁血 / 默世鹿觉醒流',
    badgeZh: '最省心单刷 / 枯星龙轮椅',
    accentColor: '#fcd34d',
    palIds: ['WingGolem_Fire', 'LegendDeer', 'ThunderDragonMan', 'WhiteDeer_Dark', 'WhiteShieldDragon'],
    points: [
      '丹烽自拐 +210% 攻防配不死之身稳刷火弱/日常高难',
      '觉醒默世鹿瞬移贴脸「光之雨」+无敌盾，打枯星龙容错拉满',
      '第 5 槽常备艾基鲁迦(80%护盾)，防止玩家暴毙清空 30 层',
    ],
  },
];
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 14px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <h1 class="wb-page-title">游玩攻略与 Boss 备战</h1>
      <div class="wb-inline-metrics">
        <span>当前角色 <b>Lv.{{ player.level }}</b></span>
        <span class="wb-sep">·</span>
        <span>已同步存档通关与持宠状态</span>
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

    <!-- ==================== TAB 1: 世界树前后分阶段闯关 & Boss 备战 ==================== -->
    <template v-if="activeChapter === 'roadmap'">
      <!-- 极简单行双纪元闯关条（世界树前 1-4 | 跨红墙 | 世界树后 5-6） -->
      <nav class="wb-era-ribbon" aria-label="世界树前后阶段切换">
        <div class="wb-era-segment">
          <span class="wb-era-label is-pre">世界树前</span>
          <button
            v-for="st in preWorldTreeStages"
            :key="st.id"
            type="button"
            class="wb-era-pill"
            :class="{ 'is-active': activeStage.id === st.id, 'is-current': currentPlayerStageId === st.id }"
            @click="selectStage(st.id)"
          >
            <span class="wb-era-pill-lv tabular-nums">{{ st.levelRange }}</span>
            <span class="wb-era-pill-name">{{ st.shortTitle }}</span>
            <span class="wb-era-pill-prog tabular-nums">{{ stageBossProgress(st).cleared }}/{{ stageBossProgress(st).total }}</span>
          </button>
        </div>

        <div class="wb-era-arrow" title="携奥沧鲸 + 空骑从樱岛北岸越红墙登世界树">
          <img :src="'./icons/items/T_itemicon_Essential_WhaleWhistle.webp'" alt="" style="width: 16px; height: 16px;" />
          <ArrowRight :size="12" />
        </div>

        <div class="wb-era-segment is-post">
          <span class="wb-era-label is-post">世界树后</span>
          <button
            v-for="st in postWorldTreeStages"
            :key="st.id"
            type="button"
            class="wb-era-pill is-post"
            :class="{ 'is-active': activeStage.id === st.id, 'is-current': currentPlayerStageId === st.id }"
            @click="selectStage(st.id)"
          >
            <span class="wb-era-pill-lv tabular-nums">{{ st.levelRange }}</span>
            <span class="wb-era-pill-name">{{ st.shortTitle }}</span>
            <span class="wb-era-pill-prog tabular-nums">{{ stageBossProgress(st).cleared }}/{{ stageBossProgress(st).total }}</span>
          </button>
        </div>
      </nav>

      <!-- 2 列扁平化主看板（左：做什么 + 必抓帕鲁；右：必打 Boss 图示备战卡）—— 彻底去除多层灰框嵌套 -->
      <div class="wb-stage-board">
        <!-- 左列：本阶段行动清单 + 必抓帕鲁 -->
        <aside class="wb-card wb-stage-left">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;">
            <span class="wb-guide-stage-badge" :class="{ 'is-post': activeStage.era === 'post_world_tree' }">
              {{ activeStage.era === 'post_world_tree' ? '世界树后' : '世界树前' }} · {{ activeStage.stageCode }}
            </span>
            <span class="wb-muted tabular-nums" style="font-size: 12px;">{{ activeStage.levelRange }}</span>
          </div>
          <h2 style="margin: 8px 0 0; font-size: 15px; color: #f8fafc; line-height: 1.35;">{{ activeStage.titleZh }}</h2>

          <!-- 4 步极简行动流（细线分隔，配真游戏图标） -->
          <div class="wb-action-list">
            <div v-for="act in activeStage.actions" :key="act.stepNo" class="wb-action-row">
              <div class="wb-action-icon-wrap">
                <img :src="act.iconPath" alt="" style="width: 24px; height: 24px; object-fit: contain;" />
                <span class="wb-action-no tabular-nums">{{ act.stepNo }}</span>
              </div>
              <div style="flex: 1; min-width: 0;">
                <div style="font-size: 13px; font-weight: 600; color: #eef2f4; line-height: 1.35;">{{ act.titleZh }}</div>
                <div class="wb-muted" style="font-size: 11.5px; margin-top: 2px; line-height: 1.45;">{{ act.cueZh }}</div>
              </div>
              <button
                v-if="act.jumpTab"
                type="button"
                class="wb-action-jump"
                @click="emit('navigate', act.jumpTab)"
              >
                {{ act.jumpLabel }} ↗
              </button>
            </div>
          </div>

          <!-- 本阶段必抓 / 必配帕鲁 -->
          <div class="wb-stage-subblock">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
              <strong style="font-size: 12.5px; color: #cbd5e1;">本阶段必抓 / 必配帕鲁</strong>
              <span class="wb-muted" style="font-size: 11px;">点击直跳</span>
            </div>
            <div style="display: flex; flex-direction: column; gap: 6px;">
              <button
                v-for="kp in activeStage.keyPals"
                :key="kp.speciesId"
                type="button"
                class="wb-stage-pal-row"
                @click="handleStagePalClick(kp)"
              >
                <PalAvatar :species="speciesMap.get(kp.speciesId)" :species-id="kp.speciesId" :size="32" />
                <div style="flex: 1; min-width: 0; text-align: left;">
                  <div style="display: flex; align-items: center; gap: 5px;">
                    <PalElementIcons :elements="speciesMap.get(kp.speciesId)?.elements" :size="12" :lang="lang" />
                    <strong style="font-size: 12.5px; color: #f8fafc;">{{ formatSpeciesDisplayName(kp.speciesId, speciesMap, lang) }}</strong>
                    <span v-if="getOwnedBest(kp.speciesId).count > 0" class="tabular-nums" style="font-size: 10.5px; color: var(--wb-gold);">
                      {{ getOwnedBest(kp.speciesId).maxStar }}★
                    </span>
                  </div>
                  <div class="wb-muted" style="font-size: 11px; margin-top: 1px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                    {{ kp.roleZh }}
                  </div>
                </div>
                <span class="wb-invest-pill" :class="INVESTMENT_META[kp.investment].cls">
                  {{ INVESTMENT_META[kp.investment].label }}
                </span>
              </button>
            </div>
          </div>

          <div class="wb-stage-goal-foot">{{ activeStage.goalLineZh }}</div>
        </aside>

        <!-- 右列：本阶段必打 Boss 视觉备战区（无嵌套灰框，全真实图标芯片） -->
        <section style="display: flex; flex-direction: column; gap: 12px; min-width: 0;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 0 2px;">
            <strong style="font-size: 14px; color: #f8fafc;">
              本阶段必打 Boss 备战（{{ stageBossProgress(activeStage).cleared }}/{{ stageBossProgress(activeStage).total }} 已达成）
            </strong>
            <span class="wb-muted" style="font-size: 11.5px;">配队帕鲁头像可点击直看栖息地 · 绿点代表仓库已有</span>
          </div>

          <article
            v-for="boss in activeStage.bosses"
            :key="boss.id"
            class="wb-card wb-boss-clean-card"
            :class="{ 'is-cleared': isBossCleared(boss) }"
          >
            <!-- 1. 头部：Boss 头像 + 属性弱点 + 存档状态 -->
            <div class="wb-boss-clean-head">
              <PalAvatar :species="speciesMap.get(boss.bossSpeciesId)" :species-id="boss.bossSpeciesId" :size="50" />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; align-items: center; gap: 7px; flex-wrap: wrap;">
                  <strong style="font-size: 15px; color: #f8fafc;">{{ boss.nameZh }}</strong>
                  <span class="wb-pill-stat tabular-nums" style="padding: 1px 7px; font-size: 11px;">{{ boss.levelLabel }}</span>
                  <span class="wb-muted" style="font-size: 11.5px;">{{ boss.locationZh }}</span>
                </div>
                <div style="display: flex; align-items: center; gap: 7px; flex-wrap: wrap; margin-top: 6px;">
                  <span v-for="el in boss.bossElements" :key="`b-${el}`" class="wb-el-chip">
                    <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
                    {{ getElementLabel(el, lang) }}
                  </span>
                  <ArrowRight :size="12" style="color: #5eead4;" />
                  <span style="font-size: 11.5px; color: #6ee7b7; font-weight: 600;">弱 2×</span>
                  <span v-for="el in boss.weakElements" :key="`w-${el}`" class="wb-el-chip is-counter">
                    <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
                    {{ getElementLabel(el, lang) }}
                  </span>
                </div>
              </div>
              <n-tag
                size="small"
                :bordered="false"
                :type="isBossCleared(boss) ? 'success' : 'warning'"
                style="flex-shrink: 0;"
              >
                <template v-if="isBossCleared(boss)" #icon><CheckCircle2 :size="13" /></template>
                {{ isBossCleared(boss) ? '已达成' : '待挑战' }}
              </n-tag>
            </div>

            <!-- 2. 推荐装备（真游戏武器/防具图标芯片） -->
            <div class="wb-boss-band">
              <span class="wb-boss-band-label">推荐装备</span>
              <div class="wb-boss-chip-row">
                <span v-for="g in boss.gearItems" :key="g.labelZh" class="wb-gear-chip">
                  <img :src="g.iconPath" alt="" style="width: 20px; height: 20px; object-fit: contain;" />
                  <span>{{ g.labelZh }}</span>
                </span>
              </div>
            </div>

            <!-- 3. 推荐出战帕鲁（真帕鲁头像 + 角色短签 + 持宠绿点） -->
            <div class="wb-boss-band">
              <span class="wb-boss-band-label">推荐主力</span>
              <div class="wb-boss-chip-row">
                <button
                  v-for="rp in boss.recommendedPals"
                  :key="rp.speciesId"
                  type="button"
                  class="wb-boss-pal-chip"
                  @click="emit('open-codex', rp.speciesId)"
                >
                  <PalAvatar :species="speciesMap.get(rp.speciesId)" :species-id="rp.speciesId" :size="22" />
                  <strong style="font-size: 12px; color: #f8fafc;">{{ formatSpeciesDisplayName(rp.speciesId, speciesMap, lang) }}</strong>
                  <span class="wb-boss-pal-role">{{ rp.roleTagZh }}</span>
                  <span v-if="getOwnedBest(rp.speciesId).count > 0" class="wb-flex-owned-dot" title="仓库已持有" />
                </button>
              </div>
            </div>

            <!-- 4. 打法要点（最多 2 句短口令） + 通关收益 -->
            <div class="wb-boss-band is-tactics">
              <span class="wb-boss-band-label">打法要点</span>
              <ul class="wb-boss-short-list">
                <li v-for="(t, i) in boss.tacticsZh" :key="i">{{ t }}</li>
              </ul>
            </div>

            <div class="wb-boss-reward-bar">
              <img :src="'./icons/items/T_itemicon_Material_Blueprint.webp'" alt="" style="width: 15px; height: 15px;" />
              <strong style="color: #fcd34d;">收益：</strong>
              <span style="flex: 1; min-width: 0;">{{ boss.rewardZh }}</span>
              <button
                v-if="boss.auditBossId"
                type="button"
                class="wb-action-jump"
                @click="emit('open-boss-audit', { bossId: boss.auditBossId, tierKey: boss.auditTierKey })"
              >
                备战体检 ↗
              </button>
            </div>
          </article>
        </section>
      </div>
    </template>

    <!-- ==================== TAB 2: 配种与双蛋流水线（纯图标流程图） ==================== -->
    <template v-else-if="activeChapter === 'breeding_pipeline'">
      <section class="wb-card" style="display: flex; flex-direction: column; gap: 14px;">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 9px;">
            <img :src="'./icons/base/breed_farm.webp'" alt="" style="width: 28px; height: 28px;" />
            <div>
              <strong style="font-size: 15px; color: #f8fafc;">1.0 / 1.1 配种提速四件套：基地加速 + 随身双蛋 + 蛋糕产粮</strong>
              <div class="wb-muted" style="font-size: 11.5px;">配齐这 7 只基础宠，后面洗任何终局神宠效率翻倍、蛋糕省一半</div>
            </div>
          </div>
          <n-button size="small" secondary type="primary" @click="emit('navigate', 'breeding')">
            <template #icon><GitFork :size="13" /></template>
            打开配种计算器
          </n-button>
        </div>

        <div class="wb-pipe-grid">
          <!-- 列 1: 基地光环 -->
          <div class="wb-pipe-col">
            <div class="wb-pipe-head">
              <span class="wb-step-num">01</span>
              <img :src="'./icons/base/breed_farm.webp'" alt="" style="width: 18px; height: 18px;" />
              <strong>放配种基地（洗育婴师+吸血鬼）</strong>
            </div>
            <div class="wb-pipe-item" @click="jumpPreset('breed_plesiosaur_egg_speed', 'Plesiosaur')">
              <PalAvatar :species="speciesMap.get('Plesiosaur')" species-id="Plesiosaur" :size="38" />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; align-items: center; gap: 6px;">
                  <strong style="color: #f8fafc; font-size: 13px;">梁叶龙</strong>
                  <span class="wb-pipe-stat">产蛋 +50%</span>
                </div>
                <div class="wb-muted" style="font-size: 11px;">叠「育婴师」再加全基地 +30% 产蛋/孵化</div>
              </div>
              <span class="wb-action-jump">配种 ↗</span>
            </div>
            <div class="wb-pipe-item" @click="jumpPreset('breed_thunder_fluffy_hatch', 'ThunderFluffyBird')">
              <PalAvatar :species="speciesMap.get('ThunderFluffyBird')" species-id="ThunderFluffyBird" :size="38" />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; align-items: center; gap: 6px;">
                  <strong style="color: #f8fafc; font-size: 13px;">雷云鹫</strong>
                  <span class="wb-pipe-stat">孵化 +40%</span>
                </div>
                <div class="wb-muted" style="font-size: 11px;">联机/非 0 秒孵蛋服必放，叠育婴师+吸血鬼</div>
              </div>
              <span class="wb-action-jump">配种 ↗</span>
            </div>
          </div>

          <!-- 列 2: 随身捡双蛋 -->
          <div class="wb-pipe-col">
            <div class="wb-pipe-head">
              <span class="wb-step-num">02</span>
              <img :src="'./icons/base/mat_egg.webp'" alt="" style="width: 18px; height: 18px;" />
              <strong>带身上捡蛋（满 4★ 免洗 4 词条）</strong>
            </div>
            <div class="wb-pipe-item" @click="emit('open-codex', 'NaughtyCat')">
              <PalAvatar :species="speciesMap.get('NaughtyCat')" species-id="NaughtyCat" :size="38" />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; align-items: center; gap: 6px;">
                  <strong style="color: #f8fafc; font-size: 13px;">笑魇猫</strong>
                  <span class="wb-pipe-stat is-gold">75% 双蛋</span>
                </div>
                <div class="wb-muted" style="font-size: 11px;">做鞍放队里捡蛋 1 变 2，手术台打博爱速满 4★</div>
              </div>
              <span class="wb-action-jump">栖息 ↗</span>
            </div>
            <div class="wb-pipe-item" @click="emit('open-codex', 'SakuraSaurus_Water')">
              <PalAvatar :species="speciesMap.get('SakuraSaurus_Water')" species-id="SakuraSaurus_Water" :size="38" />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; align-items: center; gap: 6px;">
                  <strong style="color: #f8fafc; font-size: 13px;">海誓龙</strong>
                  <span class="wb-pipe-stat is-purple">55% 头目蛋</span>
                </div>
                <div class="wb-muted" style="font-size: 11px;">做鞍放队里捡蛋变 Alpha 蛋，与笑魇猫同带</div>
              </div>
              <span class="wb-action-jump">栖息 ↗</span>
            </div>
          </div>

          <!-- 列 3: 蛋糕三巨头 -->
          <div class="wb-pipe-col">
            <div class="wb-pipe-head">
              <span class="wb-step-num">03</span>
              <img :src="'./icons/base/monster_farm.webp'" alt="" style="width: 18px; height: 18px;" />
              <strong>牧场产粮（牧场之主+恶魔手+卓绝+吸血鬼）</strong>
            </div>
            <div class="wb-pipe-item" @click="jumpPreset('breed_cowpal_ranch', 'Cowpal')">
              <PalAvatar :species="speciesMap.get('Cowpal')" species-id="Cowpal" :size="32" />
              <strong style="color: #f8fafc; font-size: 12.5px; flex: 1;">波霸牛 · 产奶</strong>
              <span class="wb-action-jump">配种 ↗</span>
            </div>
            <div class="wb-pipe-item" @click="jumpPreset('breed_chicken_ranch', 'ChickenPal')">
              <PalAvatar :species="speciesMap.get('ChickenPal')" species-id="ChickenPal" :size="32" />
              <strong style="color: #f8fafc; font-size: 12.5px; flex: 1;">皮皮鸡 · 产蛋</strong>
              <span class="wb-action-jump">配种 ↗</span>
            </div>
            <div class="wb-pipe-item" @click="jumpPreset('breed_soldier_bee_ranch', 'SoldierBee')">
              <PalAvatar :species="speciesMap.get('SoldierBee')" species-id="SoldierBee" :size="32" />
              <strong style="color: #f8fafc; font-size: 12.5px; flex: 1;">骑士蜂 · 蜂蜜</strong>
              <span class="wb-action-jump">配种 ↗</span>
            </div>
          </div>
        </div>

        <!-- 5 种蛋糕横向速查 -->
        <div style="padding-top: 12px; border-top: 1px solid var(--wb-border);">
          <div style="font-size: 12.5px; font-weight: 700; color: #cbd5e1; margin-bottom: 8px;">1.0 / 1.1 五种配种蛋糕怎么选</div>
          <div class="wb-cake-grid">
            <div v-for="ck in CAKE_TYPES_1_1" :key="ck.nameZh" class="wb-cake-tile">
              <div style="display: flex; align-items: center; gap: 6px;">
                <img :src="ck.iconPath" alt="" style="width: 20px; height: 20px; object-fit: contain;" />
                <strong style="font-size: 12.5px; color: #f8fafc;">{{ ck.nameZh }}</strong>
              </div>
              <div style="font-size: 11.5px; color: #5eead4; font-weight: 600; margin-top: 4px;">{{ ck.effectTagZh }}</div>
              <div class="wb-muted" style="font-size: 11px; margin-top: 2px;">{{ ck.useCaseZh }}</div>
            </div>
          </div>
        </div>

        <!-- 手术台省蛋糕 3 栏速查 -->
        <div style="padding-top: 12px; border-top: 1px solid var(--wb-border);">
          <div style="display: flex; align-items: center; gap: 7px; margin-bottom: 8px;">
            <img :src="'./icons/ui/T_icon_buildup.webp'" alt="" style="width: 18px; height: 18px;" />
            <strong style="font-size: 12.5px; color: #cbd5e1;">Lv.38 帕鲁手术台分工（配种只锁右栏，前两栏直接上手术台打！）</strong>
          </div>
          <div class="wb-card-grid-3">
            <div class="wb-surgery-col">
              <div class="wb-surgery-col-head is-ok">手术台常驻（金币直打）</div>
              <div class="wb-tag-cloud">
                <span v-for="t in ['社畜', '不眠', '博爱主义者', '凶猛', '认真', '工作狂', '手下留情', '游泳健将', '矿山/采伐']" :key="t" class="wb-kw-pill">{{ t }}</span>
              </div>
            </div>
            <div class="wb-surgery-col">
              <div class="wb-surgery-col-head is-teal">永久芯片（买一次无限打）</div>
              <div class="wb-tag-cloud">
                <span class="wb-kw-pill is-teal">悬赏：工匠精神</span>
                <span class="wb-kw-pill is-teal">悬赏：顽强肉体</span>
                <span class="wb-kw-pill is-teal">悬赏：脑筋</span>
                <span class="wb-kw-pill is-teal">竞技场：沉着冷静</span>
                <span class="wb-kw-pill is-teal">竞技场：运动健将</span>
                <span class="wb-kw-pill is-teal">竞技场：无限精力</span>
              </div>
            </div>
            <div class="wb-surgery-col">
              <div class="wb-surgery-col-head is-gold">必须配种遗传 / 一次性植入</div>
              <div class="wb-tag-cloud">
                <span v-for="t in ['双刃圣剑', '恶魔之手', '次元跳跃', '破坏神', '不死之身', '特殊体质', '育婴师', '鬼神', '卓绝技艺', '神速', '吸血鬼', '传说/魔女/永炎/侵略者']" :key="t" class="wb-kw-pill is-gold">{{ t }}</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </template>

    <!-- ==================== TAB 3: 属性克制与三大实战流派 ==================== -->
    <template v-else-if="activeChapter === 'combat_matrix'">
      <!-- 九属性克制极简图标矩阵 -->
      <section class="wb-card" style="display: flex; flex-direction: column; gap: 10px;">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px;">
          <strong style="font-size: 14px; color: #f8fafc;">一、九属性克制速查（克制 2× · 被克 0.5× · 同属技 +20%）</strong>
        </div>
        <div class="wb-el-matrix">
          <div v-for="rule in ELEMENT_COUNTER_RULES" :key="rule.attacker" class="wb-el-matrix-item">
            <span style="display: inline-flex; align-items: center; gap: 4px;">
              <img :src="getElementIcon(rule.attacker)" alt="" style="width: 16px; height: 16px;" />
              <strong style="font-size: 12.5px; color: #f8fafc;">{{ getElementLabel(rule.attacker, lang) }}</strong>
            </span>
            <ArrowRight :size="12" class="wb-muted" />
            <span v-if="rule.strongAgainst.length > 0" style="display: inline-flex; gap: 4px;">
              <span v-for="t in rule.strongAgainst" :key="t" class="wb-el-chip is-counter">
                <img :src="getElementIcon(t)" alt="" style="width: 13px; height: 13px;" />
                {{ getElementLabel(t, lang) }}
              </span>
            </span>
            <span v-else class="wb-muted" style="font-size: 11.5px;">无克制</span>
            <span class="wb-muted" style="font-size: 11px; margin-left: auto;">{{ rule.shortNoteZh }}</span>
          </div>
        </div>
      </section>

      <!-- 三大实战流派并排对比 -->
      <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
          <strong style="font-size: 14px; color: #f8fafc;">二、1.1 三大主流毕业流派对比（切忌混搭）</strong>
          <n-button size="tiny" secondary type="primary" @click="emit('navigate', 'teams')">
            <template #icon><Swords :size="13" /></template>
            去「配队与备战」照抄完整 5 槽方案
          </n-button>
        </div>
        <div class="wb-card-grid-3">
          <div v-for="arc in COMBAT_ARCHETYPES" :key="arc.id" class="wb-archetype-col">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap;">
              <strong style="font-size: 13.5px;" :style="{ color: arc.accentColor }">{{ arc.titleZh }}</strong>
              <span class="wb-muted" style="font-size: 11px;">{{ arc.badgeZh }}</span>
            </div>
            <div style="display: flex; gap: 6px; flex-wrap: wrap; margin: 8px 0;">
              <button
                v-for="pid in arc.palIds"
                :key="pid"
                type="button"
                class="wb-avatar-click"
                :title="formatSpeciesDisplayName(pid, speciesMap, lang)"
                @click="emit('open-codex', pid)"
              >
                <PalAvatar :species="speciesMap.get(pid)" :species-id="pid" :size="32" />
              </button>
            </div>
            <ul class="wb-boss-short-list">
              <li v-for="(pt, i) in arc.points" :key="i">{{ pt }}</li>
            </ul>
          </div>
        </div>
      </section>

      <!-- T0 果实 vs 陷阱技 -->
      <section class="wb-card" style="display: flex; flex-direction: column; gap: 10px;">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
          <strong style="font-size: 14px; color: #f8fafc;">三、主动技取舍：T0 必刷 5 果实 vs 7 大陷阱技</strong>
          <n-button size="tiny" quaternary type="info" @click="emit('open-skill-guide')">
            查看全部技能与农园获取 <template #icon><ArrowRight :size="12" /></template>
          </n-button>
        </div>
        <div class="wb-card-grid-2">
          <div class="wb-surgery-col">
            <div class="wb-surgery-col-head is-ok">T0 必刷果实（脱手 / 多段 / 短 CD）</div>
            <div style="display: flex; flex-direction: column; gap: 6px; margin-top: 6px;">
              <div v-for="m in t0Fruits" :key="m.id" style="display: flex; align-items: center; gap: 7px; font-size: 12px;">
                <img
                  v-if="activeSkillMap.get(m.id)?.element && activeSkillMap.get(m.id)?.element !== 'None'"
                  :src="getElementIcon(activeSkillMap.get(m.id)!.element as any)"
                  alt=""
                  style="width: 14px; height: 14px; flex-shrink: 0;"
                />
                <strong style="color: #eef2f4; flex-shrink: 0;">{{ activeSkillMap.get(m.id)?.nameZh }}</strong>
                <span class="wb-muted" style="font-size: 11.5px;">{{ m.verdictZh }}</span>
              </div>
            </div>
          </div>
          <div class="wb-surgery-col">
            <div class="wb-surgery-col-head is-err">7 大陷阱技（僵直 / 自爆，务必用果实换掉）</div>
            <div class="wb-tag-cloud" style="margin-top: 8px;">
              <span v-for="t in TRAP_SKILL_LIST" :key="t.id" class="wb-kw-pill is-err">
                {{ activeSkillMap.get(t.id)?.nameZh }} · {{ t.badgeZh }}
              </span>
            </div>
          </div>
        </div>
      </section>
    </template>

    <!-- ==================== TAB 4: 暗系满书与技能书 ==================== -->
    <template v-else>
      <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
          <div style="display: flex; align-items: center; gap: 8px;">
            <img :src="'./icons/base/factory.webp'" alt="" style="width: 24px; height: 24px;" />
            <div>
              <strong style="font-size: 14px; color: #f8fafc;">一、暗系夜行满书 9 工种毕业表（省吸血鬼格，4 槽工速 +245%）</strong>
              <div class="wb-muted" style="font-size: 11.5px;">配种只锁「恶魔之手 + 卓绝技艺」，「工匠精神 + 社畜」直接上手术台打！</div>
            </div>
          </div>
          <n-button size="tiny" secondary type="primary" @click="emit('navigate', 'base')">
            <template #icon><Factory :size="13" /></template>
            体检自家据点
          </n-button>
        </div>

        <div class="wb-card-grid-3">
          <div
            v-for="preset in nocturnalWorkPresets"
            :key="preset.id"
            class="wb-pipe-item"
            @click="emit('breed-with-passives', { speciesId: preset.speciesId, passiveIds: preset.passiveIds })"
          >
            <PalAvatar :species="speciesMap.get(preset.speciesId)" :species-id="preset.speciesId" :size="36" />
            <div style="flex: 1; min-width: 0;">
              <div style="display: flex; align-items: center; gap: 5px;">
                <img v-if="WORK_PRESET_ICONS[preset.id]" :src="WORK_PRESET_ICONS[preset.id]" alt="" style="width: 14px; height: 14px;" />
                <strong style="font-size: 12.5px; color: #f8fafc;">{{ preset.label }}</strong>
              </div>
              <div style="font-size: 11px; color: #5eead4; margin-top: 2px;">{{ preset.roleTag }}</div>
            </div>
            <span class="wb-action-jump">配种 ↗</span>
          </div>
        </div>
      </section>

      <section class="wb-card" style="display: flex; flex-direction: column; gap: 10px;">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
          <strong style="font-size: 14px; color: #f8fafc;">二、应用技能书（工作适应性 +1）五大刷法</strong>
          <n-button size="tiny" quaternary type="info" @click="emit('navigate', 'atlas')">
            <template #icon><Compass :size="12" /></template>
            去地图看点位
          </n-button>
        </div>
        <div class="wb-card-grid-3">
          <div v-for="(ch, idx) in WORK_BOOK_ACQUISITION_CHANNELS" :key="ch.titleZh" class="wb-book-card">
            <div style="display: flex; align-items: center; gap: 8px;">
              <img :src="WORK_BOOK_CHANNEL_ICONS[idx] || './icons/map/treasure_chest.webp'" alt="" style="width: 24px; height: 24px; object-fit: contain;" />
              <div style="flex: 1; min-width: 0;">
                <strong style="font-size: 12.5px; color: #f8fafc;">{{ ch.titleZh }}</strong>
                <div style="font-size: 10.5px; color: #5eead4;">{{ ch.tagZh }}</div>
              </div>
            </div>
            <div class="wb-muted" style="font-size: 11.5px; line-height: 1.45; margin-top: 6px;">{{ ch.summaryZh }}</div>
            <div style="font-size: 11px; color: #6ee7b7; margin-top: 4px;">技巧：{{ ch.tipZh }}</div>
          </div>
        </div>
      </section>

      <section class="wb-card" style="display: flex; flex-direction: column; gap: 8px;">
        <strong style="font-size: 14px; color: #f8fafc;">三、技能果实农园 · 第 3 槽同系突变速查</strong>
        <div class="wb-el-matrix">
          <div v-for="row in FRUIT_ORCHARD_HIGHLIGHTS" :key="row.element" class="wb-el-matrix-item">
            <img :src="getElementIcon(row.element)" alt="" style="width: 15px; height: 15px;" />
            <strong style="font-size: 12px; color: #eef2f4;">{{ getElementLabel(row.element, lang) }}系</strong>
            <ArrowRight :size="12" class="wb-muted" />
            <span style="font-size: 12px; color: #6ee7b7; font-weight: 600;">{{ row.targets.map((t) => t.nameZh).join(' / ') }}</span>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>
