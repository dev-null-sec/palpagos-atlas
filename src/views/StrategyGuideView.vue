<script lang="ts">
import { ref as moduleRef } from 'vue';
import type { GuideChapterId } from '@/data/strategy-guide';

// 保留玩家上次查看的攻略子分页，从肉猪/地图跳回「返回上一页」时不重置到第一页
const persistedGuideChapter = moduleRef<GuideChapterId>('roadmap');
</script>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NTag } from 'naive-ui';
import { ArrowRight, CheckCircle2, Compass, Factory, GitFork, Swords } from 'lucide-vue-next';
import type { GameDataBundle, MapMarkerType } from '@/contracts/game-data';
import type { GuildSummary, ParsedPalInstance, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import type { WorkbenchTab } from '@/views/OverviewView.vue';
import { buildSpeciesLookup } from '@/workers/base-audit.core';
import { dedupeSavePalsByInstance } from '@/services/save-scoping';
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
  type GuideStagePal,
  type GuideStagePlan,
} from '@/data/strategy-guide';
import {
  BREEDING_PRESET_EN,
  FRUIT_ORCHARD_EN,
  GUIDE_ARCHETYPES_EN,
  GUIDE_CAKE_EN,
  GUIDE_CHAPTER_EN,
  GUIDE_ELEMENT_RULE_EN,
  GUIDE_INVEST_EN,
  GUIDE_STAGE_EN,
  SKILL_META_EN,
  SURGERY_CHIPS_EN,
  WORK_BOOK_CHANNEL_EN,
} from '@/i18n/data-en';
import PalAvatar from '@/components/PalAvatar.vue';
import PalElementIcons from '@/components/PalElementIcons.vue';
import ResourceStrategyTab from '@/components/ResourceStrategyTab.vue';

import type { EndgameDifficultyKey } from '@/data/endgame-bosses';

const props = defineProps<{
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  guild?: GuildSummary;
  serverWide?: boolean;
  gameData: GameDataBundle;
  initialSubTab?: GuideChapterId;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'navigate', tab: WorkbenchTab, subTab?: string): void;
  (e: 'open-codex', speciesId: string): void;
  (e: 'open-codex-item', itemId: string): void;
  (e: 'open-map-layer', layer: MapMarkerType): void;
  (e: 'open-skill-guide'): void;
  (e: 'open-boss-audit', payload: { bossId: string; tierKey?: EndgameDifficultyKey }): void;
  (e: 'breed-with-passives', payload: { speciesId: string; passiveIds: string[] }): void;
  (e: 'update:sub-tab', tab: GuideChapterId): void;
}>();

const isZh = computed(() => props.lang === 'zh');
const activeChapter = persistedGuideChapter;
let syncingSubTabProp = false;

if (props.initialSubTab && props.initialSubTab !== activeChapter.value) {
  syncingSubTabProp = true;
  activeChapter.value = props.initialSubTab;
  syncingSubTabProp = false;
}

watch(
  () => props.initialSubTab,
  (next) => {
    if (next && next !== activeChapter.value) {
      syncingSubTabProp = true;
      activeChapter.value = next;
      syncingSubTabProp = false;
    }
  }
);

watch(
  activeChapter,
  (next, prev) => {
    if (!syncingSubTabProp && next !== prev) {
      emit('update:sub-tab', next);
    }
  },
  { flush: 'sync' }
);

function stageEn(id: string) {
  return GUIDE_STAGE_EN[id];
}

function bossEn(stageId: string, bossId: string) {
  return GUIDE_STAGE_EN[stageId]?.bosses[bossId];
}
const speciesMap = computed(() => buildSpeciesLookup(props.gameData.species));
const activeSkillMap = computed(() => new Map((props.gameData.activeSkills ?? []).map((s) => [s.id, s])));
const nocturnalWorkPresets = computed(() => BREEDING_PRESETS.filter((p) => p.category === 'work'));
const t0Fruits = computed(() => RECOMMENDED_FRUIT_LIST.filter((m) => m.tier === 't0_fruit'));

const preWorldTreeStages = computed(() => STAGE_PLANS.filter((s) => s.era === 'pre_world_tree'));
const postWorldTreeStages = computed(() => STAGE_PLANS.filter((s) => s.era === 'post_world_tree'));

const currentPlayerStageId = computed(() => {
  const lv = Math.max(1, props.player.level ?? 1);
  const hit = STAGE_PLANS.find((s) => lv >= s.minLv && lv <= s.maxLv);
  return hit?.id ?? STAGE_PLANS[STAGE_PLANS.length - 1].id;
});

const selectedStageId = ref<string>(currentPlayerStageId.value);
const userPinnedStage = ref(false);
watch(
  () => [props.save, props.player.playerUid] as const,
  () => {
    userPinnedStage.value = false;
    selectedStageId.value = currentPlayerStageId.value;
  }
);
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
  for (const p of dedupeSavePalsByInstance(props.save.pals)) {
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
  const counts = props.player.palCaptureCounts ?? {};
  const low = speciesId.toLowerCase();
  let best = 0;
  for (const [k, v] of Object.entries(counts)) {
    if (k.toLowerCase() === low && typeof v === 'number' && v > best) best = v;
  }
  return best;
}

function getOwnedBest(speciesId: string): { count: number; maxStar: number } {
  const list = ownedBySpecies.value.get(speciesId) ?? [];
  return { count: list.length, maxStar: list[0]?.condensationStar ?? 0 };
}

function isSingleTargetCleared(target: {
  saveBossAliases?: string[];
  saveQuestId?: string;
  checkOwnedSpeciesId?: string;
}): boolean {
  if (target.saveBossAliases?.some((a) => defeatedBossSet.value.has(a.toLowerCase()))) return true;
  if (target.saveQuestId) {
    const qp = props.player.questProgress?.[target.saveQuestId];
    if (qp && (qp.status === 'completed' || (qp.completedStepIds ?? []).includes('defeat_tower'))) return true;
  }
  if (target.checkOwnedSpeciesId) {
    if (getCaptureCount(target.checkOwnedSpeciesId) > 0 || getOwnedBest(target.checkOwnedSpeciesId).count > 0) return true;
  }
  return false;
}

function getBossClearDetail(boss: GuideBossPrepCard): {
  state: 'cleared' | 'partial' | 'pending';
  clearedCount: number;
  totalCount: number;
  items: Array<{ label: string; cleared: boolean }>;
} {
  if (boss.subBossChecks && boss.subBossChecks.length > 0) {
    const items = boss.subBossChecks.map((sub) => ({
      label: isZh.value ? sub.labelZh : (sub.labelEn ?? sub.labelZh),
      cleared: isSingleTargetCleared(sub),
    }));
    const clearedCount = items.filter((x) => x.cleared).length;
    const totalCount = items.length;
    const state = clearedCount === totalCount ? 'cleared' : clearedCount > 0 ? 'partial' : 'pending';
    return { state, clearedCount, totalCount, items };
  }
  const done = isSingleTargetCleared(boss);
  return { state: done ? 'cleared' : 'pending', clearedCount: done ? 1 : 0, totalCount: 1, items: [] };
}

function isBossCleared(boss: GuideBossPrepCard): boolean {
  return getBossClearDetail(boss).state === 'cleared';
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
    badgeZh: '通用 / 高难塔主 / 单刷',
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
    titleZh: '毒流贝菈 / 唤冬兽冰域多段',
    badgeZh: '高难枯星龙 / 龙系大体型',
    accentColor: '#d8b4fe',
    palIds: ['NightLady_Dark', 'IceHorse', 'ScorpionMan', 'OniGhostGirl', 'SleeveRabbit'],
    points: [
      '毒箭挂毒 + 吓丝妮令 Boss 攻击 -80% + 蛊刺妖 +65% + 兔绣袖冷却 -50%',
      '唤冬兽大范围冰极冻域/冰晶之翼多段覆盖，配冰天马高频冻结打断',
      '辅助全员纯防词条，泰拉棱镜/点射续波鲁杰克斯 30 层 (+150%)',
    ],
  },
  {
    id: 'iron',
    titleZh: '默世鹿军团 / 枯星龙 /【霸】双轨保命',
    badgeZh: '终端15帕轮换 + 随身5帕保命',
    accentColor: '#fcd34d',
    palIds: ['LegendDeer', 'WorldTreeDragon', 'WhiteShieldDragon', 'LeafMomonga', 'WindChimes_Ice'],
    points: [
      '双【霸】竞技场终端双批 15 帕轮换，统一吃「启示录 / 沙尘暴 / 缠根牢狱 / 光之雨」',
      '高压终端军团首选「金刚之躯+鬼神+不死之身」防秒杀，【霸】枯星龙备好 30s 破盾队',
      '随身保命核心：艾基鲁迦(80%护盾) + 达鼠泥(濒死60%复活) + 默世鹿/枯星龙免伤骑',
    ],
  },
];
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 14px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <h1 class="wb-page-title">{{ isZh ? '游玩攻略与 Boss 备战' : 'Strategy Guide & Boss Prep' }}</h1>
      <div class="wb-inline-metrics">
        <span>{{ isZh ? '当前角色' : 'Player' }} <b>Lv.{{ player.level }}</b></span>
        <span class="wb-sep">·</span>
        <span>{{ isZh ? '已同步存档通关与持宠状态' : 'Synced with your save clears & Palbox' }}</span>
      </div>
    </div>

    <div class="wb-subtabs" role="tablist" :aria-label="isZh ? '游玩攻略模块' : 'Guide chapters'">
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
        <span>{{ isZh ? ch.label : (GUIDE_CHAPTER_EN[ch.id] ?? ch.label) }}</span>
      </button>
    </div>

    <!-- ==================== TAB 1: 世界树前后分阶段闯关 & Boss 备战 ==================== -->
    <template v-if="activeChapter === 'roadmap'">
      <!-- 极简单行双纪元闯关条（世界树前 1-4 | 跨红墙 | 世界树后 5-6） -->
      <nav class="wb-era-ribbon" :aria-label="isZh ? '世界树前后阶段切换' : 'Progression stages'">
        <div class="wb-era-segment">
          <span class="wb-era-label is-pre">{{ isZh ? '世界树前' : 'Pre-Tree' }}</span>
          <button
            v-for="st in preWorldTreeStages"
            :key="st.id"
            type="button"
            class="wb-era-pill"
            :class="{ 'is-active': activeStage.id === st.id, 'is-current': currentPlayerStageId === st.id }"
            :title="isZh ? st.titleZh : (stageEn(st.id)?.title ?? st.titleZh)"
            @click="selectStage(st.id)"
          >
            <span class="wb-era-pill-lv tabular-nums">{{ isZh ? st.levelRange : (stageEn(st.id)?.levelRange ?? st.levelRange) }}</span>
            <span class="wb-era-pill-name">{{ isZh ? st.shortTitle : (stageEn(st.id)?.shortTitle ?? st.shortTitle) }}</span>
            <span class="wb-era-pill-prog tabular-nums">{{ stageBossProgress(st).cleared }}/{{ stageBossProgress(st).total }}</span>
          </button>
        </div>

        <div class="wb-era-arrow" :title="isZh ? '携奥沧鲸 + 空骑从樱岛北岸越红墙登世界树' : 'Bring Panthalus + flying mount past the red barrier north of Sakurajima'">
          <img :src="'./icons/items/T_itemicon_Essential_WhaleWhistle.webp'" alt="" style="width: 16px; height: 16px;" />
          <ArrowRight :size="12" />
        </div>

        <div class="wb-era-segment is-post">
          <span class="wb-era-label is-post">{{ isZh ? '世界树后' : 'World Tree' }}</span>
          <button
            v-for="st in postWorldTreeStages"
            :key="st.id"
            type="button"
            class="wb-era-pill is-post"
            :class="{ 'is-active': activeStage.id === st.id, 'is-current': currentPlayerStageId === st.id }"
            :title="isZh ? st.titleZh : (stageEn(st.id)?.title ?? st.titleZh)"
            @click="selectStage(st.id)"
          >
            <span class="wb-era-pill-lv tabular-nums">{{ isZh ? st.levelRange : (stageEn(st.id)?.levelRange ?? st.levelRange) }}</span>
            <span class="wb-era-pill-name">{{ isZh ? st.shortTitle : (stageEn(st.id)?.shortTitle ?? st.shortTitle) }}</span>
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
              {{ activeStage.era === 'post_world_tree' ? (isZh ? '世界树后' : 'World Tree') : (isZh ? '世界树前' : 'Pre-Tree') }} · {{ isZh ? activeStage.stageCode : (stageEn(activeStage.id)?.stageCode ?? activeStage.stageCode) }}
            </span>
            <span class="wb-muted tabular-nums" style="font-size: 12px;">{{ isZh ? activeStage.levelRange : (stageEn(activeStage.id)?.levelRange ?? activeStage.levelRange) }}</span>
          </div>
          <h2 style="margin: 8px 0 0; font-size: 15px; color: #f8fafc; line-height: 1.35;">{{ isZh ? activeStage.titleZh : (stageEn(activeStage.id)?.title ?? activeStage.titleZh) }}</h2>

          <!-- 4 步极简行动流（细线分隔，配真游戏图标） -->
          <div class="wb-action-list">
            <div v-for="(act, actIdx) in activeStage.actions" :key="act.stepNo" class="wb-action-row">
              <div class="wb-action-icon-wrap">
                <img v-if="act.iconPath" :src="act.iconPath" alt="" style="width: 24px; height: 24px; object-fit: contain;" />
                <span class="wb-action-no tabular-nums">{{ act.stepNo }}</span>
              </div>
              <div style="flex: 1; min-width: 0;">
                <div style="font-size: 13px; font-weight: 600; color: #eef2f4; line-height: 1.35;">{{ isZh ? act.titleZh : (stageEn(activeStage.id)?.actions[actIdx]?.title ?? act.titleZh) }}</div>
                <div class="wb-muted" style="font-size: 11.5px; margin-top: 2px; line-height: 1.45;">{{ isZh ? act.cueZh : (stageEn(activeStage.id)?.actions[actIdx]?.cue ?? act.cueZh) }}</div>
              </div>
              <button
                v-if="act.jumpTab"
                type="button"
                class="wb-action-jump"
                @click="emit('navigate', act.jumpTab, act.jumpSubTab)"
              >
                {{ isZh ? act.jumpLabel : (stageEn(activeStage.id)?.actions[actIdx]?.jumpLabel ?? act.jumpLabel) }} ↗
              </button>
            </div>
          </div>

          <!-- 本阶段必抓 / 必配帕鲁 -->
          <div class="wb-stage-subblock">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
              <strong style="font-size: 12.5px; color: #cbd5e1;">{{ isZh ? '本阶段必抓 / 必配帕鲁' : 'Key Pals This Stage' }}</strong>
              <span class="wb-muted" style="font-size: 11px;">{{ isZh ? '点击直跳' : 'Click to jump' }}</span>
            </div>
            <div style="display: flex; flex-direction: column; gap: 6px;">
              <button
                v-for="(kp, kpIdx) in activeStage.keyPals"
                :key="kp.speciesId"
                type="button"
                class="wb-stage-pal-row"
                @click="handleStagePalClick(kp)"
              >
                <PalAvatar :species="speciesMap.get(kp.speciesId)" :species-id="kp.speciesId" :size="32" :lang="lang" />
                <div style="flex: 1; min-width: 0; text-align: left;">
                  <div style="display: flex; align-items: center; gap: 5px;">
                    <PalElementIcons :elements="speciesMap.get(kp.speciesId)?.elements" :size="12" :lang="lang" />
                    <strong style="font-size: 12.5px; color: #f8fafc;">{{ formatSpeciesDisplayName(kp.speciesId, speciesMap, lang) }}</strong>
                    <span v-if="getOwnedBest(kp.speciesId).count > 0" class="tabular-nums" style="font-size: 10.5px; color: var(--wb-gold);">
                      {{ getOwnedBest(kp.speciesId).maxStar }}★
                    </span>
                  </div>
                  <div class="wb-muted" style="font-size: 11px; margin-top: 1px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                    {{ isZh ? kp.roleZh : (stageEn(activeStage.id)?.keyPals[kpIdx] ?? kp.roleZh) }}
                  </div>
                </div>
                <span class="wb-invest-pill" :class="INVESTMENT_META[kp.investment].cls">
                  {{ isZh ? INVESTMENT_META[kp.investment].label : GUIDE_INVEST_EN[kp.investment] }}
                </span>
              </button>
            </div>
          </div>

          <div class="wb-stage-goal-foot">{{ isZh ? activeStage.goalLineZh : (stageEn(activeStage.id)?.goalLine ?? activeStage.goalLineZh) }}</div>
        </aside>

        <!-- 右列：本阶段必打 Boss 视觉备战区（无嵌套灰框，全真实图标芯片） -->
        <section style="display: flex; flex-direction: column; gap: 12px; min-width: 0;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 0 2px;">
            <strong style="font-size: 14px; color: #f8fafc;">
              {{ isZh
                ? `本阶段必打 Boss 备战（${stageBossProgress(activeStage).cleared}/${stageBossProgress(activeStage).total} 已达成）`
                : `Key Boss Prep (${stageBossProgress(activeStage).cleared}/${stageBossProgress(activeStage).total} cleared)` }}
            </strong>
            <span class="wb-muted" style="font-size: 11.5px;">{{ isZh ? '配队帕鲁头像可点击直看栖息地 · 绿点代表仓库已有' : 'Click any Pal for habitat · green dot = owned' }}</span>
          </div>

          <article
            v-for="boss in activeStage.bosses"
            :key="boss.id"
            class="wb-card wb-boss-clean-card"
            :class="{ 'is-cleared': isBossCleared(boss) }"
          >
            <!-- 1. 头部：Boss 头像 + 属性弱点 + 存档状态 -->
            <div class="wb-boss-clean-head">
              <PalAvatar :species="speciesMap.get(boss.bossSpeciesId)" :species-id="boss.bossSpeciesId" :size="50" :lang="lang" />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; align-items: center; gap: 7px; flex-wrap: wrap;">
                  <strong style="font-size: 15px; color: #f8fafc;">{{ isZh ? boss.nameZh : (bossEn(activeStage.id, boss.id)?.name ?? boss.nameZh) }}</strong>
                  <span class="wb-pill-stat tabular-nums" style="padding: 1px 7px; font-size: 11px;">{{ isZh ? boss.levelLabel : (bossEn(activeStage.id, boss.id)?.levelLabel ?? boss.levelLabel) }}</span>
                  <span class="wb-muted" style="font-size: 11.5px;">{{ isZh ? boss.locationZh : (bossEn(activeStage.id, boss.id)?.location ?? boss.locationZh) }}</span>
                </div>
                <div style="display: flex; align-items: center; gap: 7px; flex-wrap: wrap; margin-top: 6px;">
                  <span v-for="el in boss.bossElements" :key="`b-${el}`" class="wb-el-chip">
                    <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
                    {{ getElementLabel(el, lang) }}
                  </span>
                  <span v-if="boss.bossElements.length === 0" class="wb-el-chip">
                    {{ isZh ? '无元素' : 'Typeless' }}
                  </span>
                  <ArrowRight :size="12" style="color: #5eead4;" />
                  <template v-if="boss.weakElements.length > 0">
                    <span style="font-size: 11.5px; color: #6ee7b7; font-weight: 600;">{{ isZh ? '弱 2×' : 'Weak 2×' }}</span>
                    <span v-for="el in boss.weakElements" :key="`w-${el}`" class="wb-el-chip is-counter">
                      <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
                      {{ getElementLabel(el, lang) }}
                    </span>
                  </template>
                  <span v-else class="wb-el-chip">
                    {{ isZh ? '无属性弱点' : 'No Weakness' }}
                  </span>
                </div>
                <div v-if="getBossClearDetail(boss).items.length > 0" style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap; margin-top: 6px;">
                  <span
                    v-for="sub in getBossClearDetail(boss).items"
                    :key="sub.label"
                    class="tabular-nums"
                    style="display: inline-flex; align-items: center; gap: 3px; padding: 1px 6px; border-radius: 5px; font-size: 11px; border: 1px solid;"
                    :style="
                      sub.cleared
                        ? 'background: rgba(52, 211, 153, 0.12); border-color: rgba(52, 211, 153, 0.35); color: #6ee7b7;'
                        : 'background: rgba(148, 163, 184, 0.08); border-color: rgba(148, 163, 184, 0.22); color: #94a3b8;'
                    "
                  >
                    {{ sub.cleared ? '✓' : '○' }} {{ sub.label }}
                  </span>
                </div>
              </div>
              <n-tag
                size="small"
                :bordered="false"
                :type="getBossClearDetail(boss).state === 'cleared' ? 'success' : getBossClearDetail(boss).state === 'partial' ? 'info' : 'warning'"
                style="flex-shrink: 0;"
              >
                <template v-if="getBossClearDetail(boss).state === 'cleared'" #icon><CheckCircle2 :size="13" /></template>
                {{
                  getBossClearDetail(boss).state === 'cleared'
                    ? (isZh ? '已达成' : 'Cleared')
                    : getBossClearDetail(boss).state === 'partial'
                      ? (isZh ? `部分 ${getBossClearDetail(boss).clearedCount}/${getBossClearDetail(boss).totalCount}` : `${getBossClearDetail(boss).clearedCount}/${getBossClearDetail(boss).totalCount} Done`)
                      : (isZh ? '待挑战' : 'Pending')
                }}
              </n-tag>
            </div>

            <!-- 2. 推荐装备（真游戏武器/防具图标芯片） -->
            <div class="wb-boss-band">
              <span class="wb-boss-band-label">{{ isZh ? '推荐装备' : 'Gear' }}</span>
              <div class="wb-boss-chip-row">
                <span v-for="(g, gIdx) in boss.gearItems" :key="g.labelZh" class="wb-gear-chip">
                  <img v-if="g.iconPath" :src="g.iconPath" alt="" style="width: 20px; height: 20px; object-fit: contain;" />
                  <span>{{ isZh ? g.labelZh : (bossEn(activeStage.id, boss.id)?.gear[gIdx] ?? g.labelZh) }}</span>
                </span>
              </div>
            </div>

            <!-- 3. 推荐出战帕鲁（真帕鲁头像 + 角色短签 + 持宠绿点） -->
            <div class="wb-boss-band">
              <span class="wb-boss-band-label">{{ isZh ? '推荐主力' : 'Squad' }}</span>
              <div class="wb-boss-chip-row">
                <button
                  v-for="rp in boss.recommendedPals"
                  :key="rp.speciesId"
                  type="button"
                  class="wb-boss-pal-chip"
                  @click="emit('open-codex', rp.speciesId)"
                >
                  <PalAvatar :species="speciesMap.get(rp.speciesId)" :species-id="rp.speciesId" :size="22" :lang="lang" />
                  <strong style="font-size: 12px; color: #f8fafc;">{{ formatSpeciesDisplayName(rp.speciesId, speciesMap, lang) }}</strong>
                  <span class="wb-boss-pal-role">{{ isZh ? rp.roleTagZh : (bossEn(activeStage.id, boss.id)?.palTags[rp.speciesId] ?? rp.roleTagZh) }}</span>
                  <span v-if="getOwnedBest(rp.speciesId).count > 0" class="wb-flex-owned-dot" :title="isZh ? '仓库已持有' : 'Owned in box'" />
                </button>
              </div>
            </div>

            <!-- 4. 打法要点（最多 2 句短口令） + 通关收益 -->
            <div class="wb-boss-band is-tactics">
              <span class="wb-boss-band-label">{{ isZh ? '打法要点' : 'Tactics' }}</span>
              <ul class="wb-boss-short-list">
                <li v-for="(t, i) in (isZh ? boss.tacticsZh : (bossEn(activeStage.id, boss.id)?.tactics ?? boss.tacticsZh))" :key="i">{{ t }}</li>
              </ul>
            </div>

            <div class="wb-boss-reward-bar">
              <img :src="'./icons/items/T_itemicon_Material_Blueprint.webp'" alt="" style="width: 15px; height: 15px;" />
              <strong style="color: #fcd34d;">{{ isZh ? '收益：' : 'Reward: ' }}</strong>
              <span style="flex: 1; min-width: 0;">{{ isZh ? boss.rewardZh : (bossEn(activeStage.id, boss.id)?.reward ?? boss.rewardZh) }}</span>
              <button
                v-if="boss.auditBossId"
                type="button"
                class="wb-action-jump"
                @click="emit('open-boss-audit', { bossId: boss.auditBossId, tierKey: boss.auditTierKey })"
              >
                {{ isZh ? '备战体检 ↗' : 'Audit Squad ↗' }}
              </button>
            </div>
          </article>
        </section>
      </div>
    </template>

    <!-- ==================== TAB 2: 资源规划与肉猪流水线 ==================== -->
    <template v-else-if="activeChapter === 'resource_plan'">
      <ResourceStrategyTab
        :save="save"
        :player="player"
        :guild="guild"
        :server-wide="serverWide"
        :game-data="gameData"
        :species-map="speciesMap"
        :lang="lang"
        @navigate="(tab, subTab) => emit('navigate', tab, subTab)"
        @open-codex="(id) => emit('open-codex', id)"
        @open-codex-item="(id) => emit('open-codex-item', id)"
        @open-map-layer="(layer) => emit('open-map-layer', layer)"
        @breed-with-passives="(p) => emit('breed-with-passives', p)"
      />
    </template>

    <!-- ==================== TAB 3: 配种与双蛋流水线（纯图标流程图） ==================== -->
    <template v-else-if="activeChapter === 'breeding_pipeline'">
      <section class="wb-card" style="display: flex; flex-direction: column; gap: 14px;">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 9px;">
            <img :src="'./icons/base/breed_farm.webp'" alt="" style="width: 28px; height: 28px;" />
            <div>
              <strong style="font-size: 15px; color: #f8fafc;">{{ isZh ? '1.0 / 1.1 配种提速四件套：基地加速 + 随身双蛋 + 蛋糕产粮' : '1.0 / 1.1 Breeding Engine: Base Auras + Double Eggs + Ranch' }}</strong>
              <div class="wb-muted" style="font-size: 11.5px;">{{ isZh ? '配齐这 7 只基础宠，后面洗任何终局神宠效率翻倍、蛋糕省一半' : 'Set up these 7 Pals first to double breeding speed and halve cake costs' }}</div>
            </div>
          </div>
          <n-button size="small" secondary type="primary" @click="emit('navigate', 'breeding')">
            <template #icon><GitFork :size="13" /></template>
            {{ isZh ? '打开配种计算器' : 'Open Breeding Calc' }}
          </n-button>
        </div>

        <div class="wb-pipe-grid">
          <!-- 列 1: 基地光环 -->
          <div class="wb-pipe-col">
            <div class="wb-pipe-head">
              <span class="wb-step-num">01</span>
              <img :src="'./icons/base/breed_farm.webp'" alt="" style="width: 18px; height: 18px;" />
              <strong>{{ isZh ? '放配种基地（洗育婴师+吸血鬼）' : 'Base Auras (Babysitter + Vampiric)' }}</strong>
            </div>
            <div role="button" tabindex="0" class="wb-pipe-item" @click="jumpPreset('breed_plesiosaur_egg_speed', 'Plesiosaur')" @keydown.enter.prevent="jumpPreset('breed_plesiosaur_egg_speed', 'Plesiosaur')" @keydown.space.prevent="jumpPreset('breed_plesiosaur_egg_speed', 'Plesiosaur')">
              <PalAvatar :species="speciesMap.get('Plesiosaur')" species-id="Plesiosaur" :size="38" :lang="lang" />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; align-items: center; gap: 6px;">
                  <strong style="color: #f8fafc; font-size: 13px;">{{ formatSpeciesDisplayName('Plesiosaur', speciesMap, lang) }}</strong>
                  <span class="wb-pipe-stat">{{ isZh ? '产蛋 +50%' : 'Eggs +50%' }}</span>
                </div>
                <div class="wb-muted" style="font-size: 11px;">{{ isZh ? '叠「育婴师」再加全基地 +30% 产蛋/孵化' : 'Stacks with Babysitter for +30% egg/hatch' }}</div>
              </div>
              <span class="wb-action-jump">{{ isZh ? '配种 ↗' : 'Breed ↗' }}</span>
            </div>
            <div role="button" tabindex="0" class="wb-pipe-item" @click="jumpPreset('breed_thunder_fluffy_hatch', 'ThunderFluffyBird')" @keydown.enter.prevent="jumpPreset('breed_thunder_fluffy_hatch', 'ThunderFluffyBird')" @keydown.space.prevent="jumpPreset('breed_thunder_fluffy_hatch', 'ThunderFluffyBird')">
              <PalAvatar :species="speciesMap.get('ThunderFluffyBird')" species-id="ThunderFluffyBird" :size="38" :lang="lang" />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; align-items: center; gap: 6px;">
                  <strong style="color: #f8fafc; font-size: 13px;">{{ formatSpeciesDisplayName('ThunderFluffyBird', speciesMap, lang) }}</strong>
                  <span class="wb-pipe-stat">{{ isZh ? '孵化 +40%' : 'Hatch +40%' }}</span>
                </div>
                <div class="wb-muted" style="font-size: 11px;">{{ isZh ? '联机/非 0 秒孵蛋服必放，叠育婴师+吸血鬼' : 'Essential on timed-hatch servers' }}</div>
              </div>
              <span class="wb-action-jump">{{ isZh ? '配种 ↗' : 'Breed ↗' }}</span>
            </div>
          </div>

          <!-- 列 2: 随身捡双蛋 -->
          <div class="wb-pipe-col">
            <div class="wb-pipe-head">
              <span class="wb-step-num">02</span>
              <img :src="'./icons/base/mat_egg.webp'" alt="" style="width: 18px; height: 18px;" />
              <strong>{{ isZh ? '带身上捡蛋（满 4★ 免洗 4 词条）' : 'Party Pickup (4★ only)' }}</strong>
            </div>
            <div role="button" tabindex="0" class="wb-pipe-item" @click="emit('open-codex', 'NaughtyCat')" @keydown.enter.prevent="emit('open-codex', 'NaughtyCat')" @keydown.space.prevent="emit('open-codex', 'NaughtyCat')">
              <PalAvatar :species="speciesMap.get('NaughtyCat')" species-id="NaughtyCat" :size="38" :lang="lang" />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; align-items: center; gap: 6px;">
                  <strong style="color: #f8fafc; font-size: 13px;">{{ formatSpeciesDisplayName('NaughtyCat', speciesMap, lang) }}</strong>
                  <span class="wb-pipe-stat is-gold">{{ isZh ? '75% 双蛋' : '75% 2× Egg' }}</span>
                </div>
                <div class="wb-muted" style="font-size: 11px;">{{ isZh ? '做鞍放队里捡蛋 1 变 2，手术台打博爱速满 4★' : '75% chance for double egg pickup in party' }}</div>
              </div>
              <span class="wb-action-jump">{{ isZh ? '栖息 ↗' : 'Habitat ↗' }}</span>
            </div>
            <div role="button" tabindex="0" class="wb-pipe-item" @click="emit('open-codex', 'SakuraSaurus_Water')" @keydown.enter.prevent="emit('open-codex', 'SakuraSaurus_Water')" @keydown.space.prevent="emit('open-codex', 'SakuraSaurus_Water')">
              <PalAvatar :species="speciesMap.get('SakuraSaurus_Water')" species-id="SakuraSaurus_Water" :size="38" :lang="lang" />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; align-items: center; gap: 6px;">
                  <strong style="color: #f8fafc; font-size: 13px;">{{ formatSpeciesDisplayName('SakuraSaurus_Water', speciesMap, lang) }}</strong>
                  <span class="wb-pipe-stat is-purple">{{ isZh ? '55% 头目蛋' : '55% Alpha Egg' }}</span>
                </div>
                <div class="wb-muted" style="font-size: 11px;">{{ isZh ? '做鞍放队里捡蛋变 Alpha 蛋，与笑魇猫同带' : 'Pair with Grintale to roll Alpha eggs' }}</div>
              </div>
              <span class="wb-action-jump">{{ isZh ? '栖息 ↗' : 'Habitat ↗' }}</span>
            </div>
          </div>

          <!-- 列 3: 蛋糕三巨头 -->
          <div class="wb-pipe-col">
            <div class="wb-pipe-head">
              <span class="wb-step-num">03</span>
              <img :src="'./icons/base/monster_farm.webp'" alt="" style="width: 18px; height: 18px;" />
              <strong>{{ isZh ? '牧场产粮（牧场之主+恶魔手+卓绝+吸血鬼）' : 'Cake Ranch Trio' }}</strong>
            </div>
            <div role="button" tabindex="0" class="wb-pipe-item" @click="jumpPreset('breed_cowpal_ranch', 'Cowpal')" @keydown.enter.prevent="jumpPreset('breed_cowpal_ranch', 'Cowpal')" @keydown.space.prevent="jumpPreset('breed_cowpal_ranch', 'Cowpal')">
              <PalAvatar :species="speciesMap.get('Cowpal')" species-id="Cowpal" :size="32" :lang="lang" />
              <strong style="color: #f8fafc; font-size: 12.5px; flex: 1;">{{ isZh ? '波霸牛 · 产奶' : `${formatSpeciesDisplayName('Cowpal', speciesMap, lang)} · Milk` }}</strong>
              <span class="wb-action-jump">{{ isZh ? '配种 ↗' : 'Breed ↗' }}</span>
            </div>
            <div role="button" tabindex="0" class="wb-pipe-item" @click="jumpPreset('breed_chicken_ranch', 'ChickenPal')" @keydown.enter.prevent="jumpPreset('breed_chicken_ranch', 'ChickenPal')" @keydown.space.prevent="jumpPreset('breed_chicken_ranch', 'ChickenPal')">
              <PalAvatar :species="speciesMap.get('ChickenPal')" species-id="ChickenPal" :size="32" :lang="lang" />
              <strong style="color: #f8fafc; font-size: 12.5px; flex: 1;">{{ isZh ? '皮皮鸡 · 产蛋' : `${formatSpeciesDisplayName('ChickenPal', speciesMap, lang)} · Eggs` }}</strong>
              <span class="wb-action-jump">{{ isZh ? '配种 ↗' : 'Breed ↗' }}</span>
            </div>
            <div role="button" tabindex="0" class="wb-pipe-item" @click="jumpPreset('breed_soldier_bee_ranch', 'SoldierBee')" @keydown.enter.prevent="jumpPreset('breed_soldier_bee_ranch', 'SoldierBee')" @keydown.space.prevent="jumpPreset('breed_soldier_bee_ranch', 'SoldierBee')">
              <PalAvatar :species="speciesMap.get('SoldierBee')" species-id="SoldierBee" :size="32" :lang="lang" />
              <strong style="color: #f8fafc; font-size: 12.5px; flex: 1;">{{ isZh ? '骑士蜂 · 蜂蜜' : `${formatSpeciesDisplayName('SoldierBee', speciesMap, lang)} · Honey` }}</strong>
              <span class="wb-action-jump">{{ isZh ? '配种 ↗' : 'Breed ↗' }}</span>
            </div>
          </div>
        </div>

        <!-- 5 种蛋糕横向速查 -->
        <div style="padding-top: 12px; border-top: 1px solid var(--wb-border);">
          <div style="font-size: 12.5px; font-weight: 700; color: #cbd5e1; margin-bottom: 8px;">{{ isZh ? '1.0 / 1.1 五种配种蛋糕怎么选' : '5 Cake Types in 1.0 / 1.1' }}</div>
          <div class="wb-cake-grid">
            <div v-for="ck in CAKE_TYPES_1_1" :key="ck.nameZh" class="wb-cake-tile">
              <div style="display: flex; align-items: center; gap: 6px;">
                <img :src="ck.iconPath" alt="" style="width: 20px; height: 20px; object-fit: contain;" />
                <strong style="font-size: 12.5px; color: #f8fafc;">{{ isZh ? ck.nameZh : (GUIDE_CAKE_EN[ck.nameZh]?.name ?? ck.nameZh) }}</strong>
              </div>
              <div style="font-size: 11.5px; color: #5eead4; font-weight: 600; margin-top: 4px;">{{ isZh ? ck.effectTagZh : (GUIDE_CAKE_EN[ck.nameZh]?.effect ?? ck.effectTagZh) }}</div>
              <div class="wb-muted" style="font-size: 11px; margin-top: 2px;">{{ isZh ? ck.useCaseZh : (GUIDE_CAKE_EN[ck.nameZh]?.useCase ?? ck.useCaseZh) }}</div>
            </div>
          </div>
        </div>

        <!-- 手术台省蛋糕 3 栏速查 -->
        <div style="padding-top: 12px; border-top: 1px solid var(--wb-border);">
          <div style="display: flex; align-items: center; gap: 7px; margin-bottom: 8px;">
            <img :src="'./icons/ui/T_icon_buildup.webp'" alt="" style="width: 18px; height: 18px;" />
            <strong style="font-size: 12.5px; color: #cbd5e1;">{{ isZh ? 'Lv.38 帕鲁手术台分工（配种只锁右栏，前两栏直接上手术台打！）' : 'Lv.38 Surgery Table Split (Breed only the right column!)' }}</strong>
          </div>
          <div class="wb-card-grid-3">
            <div class="wb-surgery-col">
              <div class="wb-surgery-col-head is-ok">{{ isZh ? '手术台常驻（金币直打）' : 'Default Implants (Gold)' }}</div>
              <div class="wb-tag-cloud">
                <span v-for="t in (isZh ? ['社畜', '不眠', '博爱主义者', '凶猛', '认真', '工作狂', '手下留情', '悠然泳姿', '矿山/采伐', '贵族'] : SURGERY_CHIPS_EN.default)" :key="t" class="wb-kw-pill">{{ t }}</span>
              </div>
            </div>
            <div class="wb-surgery-col">
              <div class="wb-surgery-col-head is-teal">{{ isZh ? '永久芯片（买一次无限打）' : 'Permanent Chips (Unlimited)' }}</div>
              <div class="wb-tag-cloud">
                <span v-for="t in (isZh ? ['悬赏：工匠精神', '悬赏：顽强肉体', '悬赏：脑筋', '悬赏：突袭/铁壁/啦啦队', '竞技场：沉着冷静', '竞技场：运动健将', '竞技场：无限精力', '竞技场：游泳健将', '竞技场：高贵/装填大师'] : SURGERY_CHIPS_EN.chips)" :key="t" class="wb-kw-pill is-teal">{{ t }}</span>
              </div>
            </div>
            <div class="wb-surgery-col">
              <div class="wb-surgery-col-head is-gold">{{ isZh ? '必须配种遗传 / 一次性植入' : 'Must Breed / One-Time Serum' }}</div>
              <div class="wb-tag-cloud">
                <span v-for="t in (isZh ? ['双刃圣剑', '恶魔之手', '次元跳跃', '破坏神', '不死之身', '特殊体质', '育婴师', '鬼神', '卓绝技艺', '神速', '吸血鬼', '传说/魔女/永炎/侵略者'] : SURGERY_CHIPS_EN.breedOnly)" :key="t" class="wb-kw-pill is-gold">{{ t }}</span>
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
          <strong style="font-size: 14px; color: #f8fafc;">{{ isZh ? '一、九属性克制速查（克制 2× · 被克 0.5× · 同属技 +20%）' : '1. Element Chart (2× Strong · 0.5× Resisted · +20% STAB)' }}</strong>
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
            <span v-else class="wb-muted" style="font-size: 11.5px;">{{ isZh ? '无克制' : 'None' }}</span>
            <span class="wb-muted" style="font-size: 11px; margin-left: auto;">{{ isZh ? rule.shortNoteZh : (GUIDE_ELEMENT_RULE_EN[rule.attacker] ?? rule.shortNoteZh) }}</span>
          </div>
        </div>
      </section>

      <!-- 三大实战流派并排对比 -->
      <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
          <strong style="font-size: 14px; color: #f8fafc;">{{ isZh ? '二、1.1 三大主流毕业流派对比（切忌混搭）' : '2. Top 3 Meta Archetypes (Do Not Mix)' }}</strong>
          <n-button size="tiny" secondary type="primary" @click="emit('navigate', 'teams')">
            <template #icon><Swords :size="13" /></template>
            {{ isZh ? '去「配队与备战」照抄完整 5 槽方案' : 'View Full 5-Slot Teams' }}
          </n-button>
        </div>
        <div class="wb-card-grid-3">
          <div v-for="(arc, arcIdx) in COMBAT_ARCHETYPES" :key="arc.id" class="wb-archetype-col">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap;">
              <strong style="font-size: 13.5px;" :style="{ color: arc.accentColor }">{{ isZh ? arc.titleZh : (GUIDE_ARCHETYPES_EN[arcIdx]?.title ?? arc.titleZh) }}</strong>
              <span class="wb-muted" style="font-size: 11px;">{{ isZh ? arc.badgeZh : (GUIDE_ARCHETYPES_EN[arcIdx]?.badge ?? arc.badgeZh) }}</span>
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
                <PalAvatar :species="speciesMap.get(pid)" :species-id="pid" :size="32" :lang="lang" />
              </button>
            </div>
            <ul class="wb-boss-short-list">
              <li v-for="(pt, i) in (isZh ? arc.points : (GUIDE_ARCHETYPES_EN[arcIdx]?.points ?? arc.points))" :key="i">{{ pt }}</li>
            </ul>
          </div>
        </div>
      </section>

      <!-- T0 果实 vs 陷阱技 -->
      <section class="wb-card" style="display: flex; flex-direction: column; gap: 10px;">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
          <strong style="font-size: 14px; color: #f8fafc;">{{ isZh ? `三、主动技取舍：T0 必刷 ${t0Fruits.length} 果实 vs ${TRAP_SKILL_LIST.length} 大陷阱技` : `3. Skill Fruit Priority: ${t0Fruits.length} T0 Fruits vs ${TRAP_SKILL_LIST.length} Trap Skills` }}</strong>
          <n-button size="tiny" quaternary type="info" @click="emit('open-skill-guide')">
            {{ isZh ? '查看全部技能与农园获取' : 'All Skills & Orchards' }} <template #icon><ArrowRight :size="12" /></template>
          </n-button>
        </div>
        <div class="wb-card-grid-2">
          <div class="wb-surgery-col">
            <div class="wb-surgery-col-head is-ok">{{ isZh ? 'T0 必刷果实（脱手 / 多段 / 短 CD）' : 'T0 Must-Farm Fruits' }}</div>
            <div style="display: flex; flex-direction: column; gap: 6px; margin-top: 6px;">
              <div v-for="m in t0Fruits" :key="m.id" style="display: flex; align-items: center; gap: 7px; font-size: 12px;">
                <img
                  v-if="activeSkillMap.get(m.id)?.element && activeSkillMap.get(m.id)?.element !== 'None'"
                  :src="getElementIcon(activeSkillMap.get(m.id)!.element as any)"
                  alt=""
                  style="width: 14px; height: 14px; flex-shrink: 0;"
                />
                <strong style="color: #eef2f4; flex-shrink: 0;">{{ isZh ? (activeSkillMap.get(m.id)?.nameZh ?? m.id) : (activeSkillMap.get(m.id)?.nameEn ?? m.id) }}</strong>
                <span class="wb-muted" style="font-size: 11.5px;">{{ isZh ? m.verdictZh : (SKILL_META_EN[m.id]?.verdict ?? m.verdictZh) }}</span>
              </div>
            </div>
          </div>
          <div class="wb-surgery-col">
            <div class="wb-surgery-col-head is-err">{{ isZh ? `${TRAP_SKILL_LIST.length} 大陷阱技（僵直 / 自爆，务必用果实换掉）` : `${TRAP_SKILL_LIST.length} Trap Skills (Swap Out Immediately)` }}</div>
            <div class="wb-tag-cloud" style="margin-top: 8px;">
              <span v-for="t in TRAP_SKILL_LIST" :key="t.id" class="wb-kw-pill is-err">
                {{ isZh ? (activeSkillMap.get(t.id)?.nameZh ?? t.id) : (activeSkillMap.get(t.id)?.nameEn ?? t.id) }} · {{ isZh ? t.badgeZh : (SKILL_META_EN[t.id]?.badge ?? t.badgeZh) }}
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
              <strong style="font-size: 14px; color: #f8fafc;">{{ isZh ? '一、暗系夜行满书 9 工种毕业表（省吸血鬼格，4 槽工速 +245%）' : '1. Nocturnal Applied-Book Workers (All 9 Jobs, +245% Speed)' }}</strong>
              <div class="wb-muted" style="font-size: 11.5px;">{{ isZh ? '配种只锁「恶魔之手 + 卓绝技艺」，「工匠精神 + 社畜」直接上手术台打！' : 'Breed only Demon Hand + Remarkable Craftsmanship; implant Artisan + Work Slave at Surgery Table!' }}</div>
            </div>
          </div>
          <n-button size="tiny" secondary type="primary" @click="emit('navigate', 'base')">
            <template #icon><Factory :size="13" /></template>
            {{ isZh ? '体检自家据点' : 'Audit My Bases' }}
          </n-button>
        </div>

        <div class="wb-card-grid-3">
          <div
            v-for="preset in nocturnalWorkPresets"
            :key="preset.id"
            role="button"
            tabindex="0"
            class="wb-pipe-item"
            @click="emit('breed-with-passives', { speciesId: preset.speciesId, passiveIds: preset.passiveIds })"
            @keydown.enter.prevent="emit('breed-with-passives', { speciesId: preset.speciesId, passiveIds: preset.passiveIds })"
            @keydown.space.prevent="emit('breed-with-passives', { speciesId: preset.speciesId, passiveIds: preset.passiveIds })"
          >
            <PalAvatar :species="speciesMap.get(preset.speciesId)" :species-id="preset.speciesId" :size="36" :lang="lang" />
            <div style="flex: 1; min-width: 0;">
              <div style="display: flex; align-items: center; gap: 5px;">
                <img v-if="WORK_PRESET_ICONS[preset.id]" :src="WORK_PRESET_ICONS[preset.id]" alt="" style="width: 14px; height: 14px;" />
                <strong style="font-size: 12.5px; color: #f8fafc;">{{ isZh ? preset.label : (BREEDING_PRESET_EN[preset.id]?.label ?? preset.label) }}</strong>
              </div>
              <div style="font-size: 11px; color: #5eead4; margin-top: 2px;">{{ isZh ? preset.roleTag : (BREEDING_PRESET_EN[preset.id]?.roleTag ?? preset.roleTag) }}</div>
            </div>
            <span class="wb-action-jump">{{ isZh ? '配种 ↗' : 'Breed ↗' }}</span>
          </div>
        </div>
      </section>

      <section class="wb-card" style="display: flex; flex-direction: column; gap: 10px;">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
          <strong style="font-size: 14px; color: #f8fafc;">{{ isZh ? '二、应用技能书（工作适应性 +1）五大刷法' : '2. Top 5 Ways to Farm Applied Work Books (+1)' }}</strong>
          <n-button size="tiny" quaternary type="info" @click="emit('navigate', 'atlas')">
            <template #icon><Compass :size="12" /></template>
            {{ isZh ? '去地图看点位' : 'Open Map' }}
          </n-button>
        </div>
        <div class="wb-book-grid">
          <div v-for="(ch, idx) in WORK_BOOK_ACQUISITION_CHANNELS" :key="ch.titleZh" class="wb-book-card">
            <div style="display: flex; align-items: center; gap: 8px;">
              <img :src="WORK_BOOK_CHANNEL_ICONS[idx] || './icons/map/treasure_chest.webp'" alt="" style="width: 24px; height: 24px; object-fit: contain;" />
              <div style="flex: 1; min-width: 0;">
                <strong style="font-size: 12.5px; color: #f8fafc;">{{ isZh ? ch.titleZh : (WORK_BOOK_CHANNEL_EN[idx]?.title ?? ch.titleZh) }}</strong>
                <div style="font-size: 10.5px; color: #5eead4;">{{ isZh ? ch.tagZh : (WORK_BOOK_CHANNEL_EN[idx]?.tag ?? ch.tagZh) }}</div>
              </div>
            </div>
            <div class="wb-muted" style="font-size: 11.5px; line-height: 1.45; margin-top: 6px;">{{ isZh ? ch.summaryZh : (WORK_BOOK_CHANNEL_EN[idx]?.summary ?? ch.summaryZh) }}</div>
            <div style="font-size: 11px; color: #6ee7b7; margin-top: 4px;">{{ isZh ? '技巧：' : 'Tip: ' }}{{ isZh ? ch.tipZh : (WORK_BOOK_CHANNEL_EN[idx]?.tip ?? ch.tipZh) }}</div>
          </div>
        </div>
      </section>

      <section class="wb-card" style="display: flex; flex-direction: column; gap: 8px;">
        <strong style="font-size: 14px; color: #f8fafc;">{{ isZh ? '三、技能果实农园 · 第 3 槽同系突变速查' : '3. Skill Fruit Orchard 3rd-Slot Mutations' }}</strong>
        <div class="wb-el-matrix">
          <div v-for="row in FRUIT_ORCHARD_HIGHLIGHTS" :key="row.element" class="wb-el-matrix-item">
            <img :src="getElementIcon(row.element)" alt="" style="width: 15px; height: 15px;" />
            <strong style="font-size: 12px; color: #eef2f4;">{{ getElementLabel(row.element, lang) }}</strong>
            <ArrowRight :size="12" class="wb-muted" />
            <span style="font-size: 12px; color: #6ee7b7; font-weight: 600;">
              {{ row.targets.map((t) => (isZh ? t.nameZh : (FRUIT_ORCHARD_EN[row.element]?.targets[t.skillId] ?? t.nameZh))).join(' / ') }}
            </span>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>
