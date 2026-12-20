<script setup lang="ts">
import { computed, ref } from 'vue';
import { NButton, NTag } from 'naive-ui';
import { ArrowRight, Compass, Factory, GitFork, Swords } from 'lucide-vue-next';
import type { GameDataBundle } from '@/contracts/game-data';
import type { PlayerProgressSummary } from '@/contracts/save-schema';
import type { WorkbenchTab } from '@/views/OverviewView.vue';
import { buildSpeciesLookup } from '@/workers/base-audit.core';
import { formatSpeciesDisplayName } from '@/utils/display-names';
import { getElementIcon, getElementLabel } from '@/utils/work-icons';
import { BREEDING_PRESETS } from '@/data/breeding-presets';
import { FRUIT_ORCHARD_HIGHLIGHTS, WORK_BOOK_ACQUISITION_CHANNELS } from '@/data/acquisition-meta';
import { RECOMMENDED_FRUIT_LIST, TRAP_SKILL_LIST } from '@/data/skill-meta';
import {
  ELEMENT_COUNTER_RULES,
  GUIDE_CHAPTERS,
  GUIDE_ROSTER_GROUPS,
  PROGRESSION_STAGES,
  type GuideChapterId,
} from '@/data/strategy-guide';
import PalAvatar from '@/components/PalAvatar.vue';
import PalElementIcons from '@/components/PalElementIcons.vue';

const props = defineProps<{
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

const activeChapter = ref<GuideChapterId>('progression');
const speciesMap = computed(() => buildSpeciesLookup(props.gameData.species));
const activeSkillMap = computed(() => new Map((props.gameData.activeSkills ?? []).map((s) => [s.id, s])));
const nocturnalWorkPresets = computed(() => BREEDING_PRESETS.filter((p) => p.category === 'work'));
const t0Fruits = computed(() => RECOMMENDED_FRUIT_LIST.filter((m) => m.tier === 't0_fruit'));

const currentPlayerStageId = computed(() => {
  const lv = props.player.level ?? 1;
  const hit = PROGRESSION_STAGES.find((s) => lv >= s.minLv && lv <= s.maxLv);
  return hit?.id ?? PROGRESSION_STAGES[PROGRESSION_STAGES.length - 1].id;
});

function handleRosterAction(item: {
  speciesId: string;
  action: 'codex' | 'breed' | 'teams';
  presetId?: string;
}) {
  if (item.action === 'teams') {
    emit('navigate', 'teams');
    return;
  }
  if (item.action === 'breed') {
    const preset = item.presetId ? BREEDING_PRESETS.find((p) => p.id === item.presetId) : undefined;
    emit('breed-with-passives', {
      speciesId: item.speciesId,
      passiveIds: preset?.passiveIds ?? [],
    });
    return;
  }
  emit('open-codex', item.speciesId);
}
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <h1 class="wb-page-title">游玩攻略与 1.1 机制手册</h1>
      <div class="wb-inline-metrics">
        <span>当前角色 <b>Lv.{{ player.level }}</b></span>
        <span class="wb-sep">·</span>
        <span><b>5</b> 篇核心攻略</span>
        <span class="wb-sep">·</span>
        <span>帕鲁头像均可点击直跳图鉴 / 配种</span>
      </div>
    </div>

    <div class="wb-subtabs" role="tablist" aria-label="游玩攻略章节">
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

    <!-- ==================== 1. 阶段发育路线 ==================== -->
    <template v-if="activeChapter === 'progression'">
      <section class="wb-card wb-guide-intro">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;">
          <div>
            <strong style="font-size: 15px; color: #f8fafc;">从 Lv.1 开荒到世界树「霸」终局的四阶段发育路线</strong>
            <p class="wb-muted" style="margin: 5px 0 0; font-size: 12.5px; line-height: 1.55;">
              把时间花在回报最高的事情上：前期靠 12 捕冲级，中期靠帕鲁手术台和农园省蛋糕，后期靠暗系夜行满书解放据点、专精一套毕业体系通关团本与世界树。
            </p>
          </div>
          <n-tag size="small" :bordered="false" style="background: rgba(45,212,191,0.14); color: #5eead4;">
            当前存档 Lv.{{ player.level }} · 已标亮对应阶段
          </n-tag>
        </div>
      </section>

      <div style="display: flex; flex-direction: column; gap: 14px;">
        <article
          v-for="st in PROGRESSION_STAGES"
          :key="st.id"
          class="wb-card wb-guide-stage-card"
          :class="{ 'is-current': currentPlayerStageId === st.id }"
        >
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <span class="wb-guide-stage-badge">{{ st.stageLabel }}</span>
              <span class="wb-pill-stat tabular-nums" style="padding: 2px 8px;">{{ st.levelRange }}</span>
              <strong style="font-size: 15px; color: #f8fafc;">{{ st.titleZh }}</strong>
            </div>
            <n-tag v-if="currentPlayerStageId === st.id" size="tiny" type="success" :bordered="false">
              当前所处阶段
            </n-tag>
          </div>

          <p style="margin: 8px 0 0; font-size: 13px; color: var(--wb-text-soft); line-height: 1.6;">
            {{ st.summaryZh }}
          </p>

          <div class="wb-guide-stage-grid">
            <div class="wb-guide-subpanel">
              <div class="wb-guide-sublabel">本阶段核心目标</div>
              <ul class="wb-guide-list">
                <li v-for="(g, i) in st.goalsZh" :key="i">{{ g }}</li>
              </ul>
            </div>

            <div class="wb-guide-subpanel">
              <div class="wb-guide-sublabel">阶段关键帕鲁（点击看图鉴与栖息地）</div>
              <div style="display: flex; flex-direction: column; gap: 6px;">
                <button
                  v-for="kp in st.keyPals"
                  :key="kp.speciesId"
                  type="button"
                  class="wb-guide-pal-row"
                  @click="emit('open-codex', kp.speciesId)"
                >
                  <PalAvatar :species="speciesMap.get(kp.speciesId)" :species-id="kp.speciesId" :size="28" />
                  <span class="wb-pal-name-row" style="flex-shrink: 0;">
                    <PalElementIcons :elements="speciesMap.get(kp.speciesId)?.elements" :size="12" :lang="lang" />
                    <strong style="font-size: 12.5px; color: #eef2f4;">
                      {{ formatSpeciesDisplayName(kp.speciesId, speciesMap, lang) }}
                    </strong>
                  </span>
                  <span class="wb-muted" style="font-size: 11.5px; text-align: left; flex: 1;">{{ kp.roleZh }}</span>
                </button>
              </div>
            </div>
          </div>

          <div class="wb-guide-callout is-warn">
            <strong>避坑提醒：</strong>{{ st.pitfallZh }}
          </div>
        </article>
      </div>
    </template>

    <!-- ==================== 2. 战斗与伤害逻辑 ==================== -->
    <template v-else-if="activeChapter === 'combat'">
      <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
          <strong style="font-size: 15px; color: #f8fafc;">一、九属性克制与同属增伤规则</strong>
          <span class="wb-muted" style="font-size: 12px;">克制 2× · 被克 0.5× · 同属性帕鲁放同属技能享 STAB +20%</span>
        </div>
        <div class="wb-card-grid-3">
          <div v-for="rule in ELEMENT_COUNTER_RULES" :key="rule.attacker" class="wb-acq-mini-card">
            <div style="display: flex; align-items: center; gap: 7px; margin-bottom: 5px; flex-wrap: wrap;">
              <span style="display: inline-flex; align-items: center; gap: 4px;">
                <img :src="getElementIcon(rule.attacker)" alt="" style="width: 15px; height: 15px;" />
                <strong style="font-size: 13px; color: #f8fafc;">{{ getElementLabel(rule.attacker, lang) }}</strong>
              </span>
              <span class="wb-muted" style="font-size: 12px;">→ 克制 →</span>
              <template v-if="rule.strongAgainst.length > 0">
                <span
                  v-for="t in rule.strongAgainst"
                  :key="t"
                  style="display: inline-flex; align-items: center; gap: 3px; padding: 1px 6px; border-radius: 5px; background: rgba(52,211,153,0.12); color: #6ee7b7; font-size: 12px; font-weight: 600;"
                >
                  <img :src="getElementIcon(t)" alt="" style="width: 13px; height: 13px;" />
                  {{ getElementLabel(t, lang) }}
                </span>
              </template>
              <span v-else class="wb-muted" style="font-size: 12px;">无克制对象</span>
            </div>
            <div class="wb-muted" style="font-size: 11.5px; line-height: 1.5;">{{ rule.noteZh }}</div>
          </div>
        </div>
      </section>

      <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
          <strong style="font-size: 15px; color: #f8fafc;">二、两大主流战斗体系：绝对不要混搭</strong>
          <n-button size="tiny" secondary type="primary" @click="emit('navigate', 'teams')">
            <template #icon><Swords :size="13" /></template>
            去「配队与备战」对照自己存档
          </n-button>
        </div>
        <div class="wb-card-grid-2">
          <div class="wb-guide-subpanel">
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
              <strong style="font-size: 14px; color: #5eead4;">路线 A · 人形帕鲁体系（玩家本体打伤害）</strong>
            </div>
            <ul class="wb-guide-list">
              <li><strong>核心底座</strong>：4★ 墨罗娜（5 异种玩家攻 +80%）+ 4★ 蓝小鲨（+20%）+ 4★ 红小鲨（+20%）= +120% 伙伴攻（红蓝小鲨属不同物种，不破坏墨罗娜条件）。</li>
              <li><strong>后 2 槽思路</strong>：攻坚换「7 选 1 召唤转属（+50%）+ 对应克制拐（+40%）」，日常刷本换「白真雪雀（装弹 +50%）+ 武器增伤 / 艾基鲁迦护盾」。</li>
              <li><strong>词条铁律</strong>：全队 5 只统一洗「突袭指挥官 + 铁壁军师 + 装填大师 + 特殊体质」，<strong>不要浪费槽位给帕鲁打双刃/鬼神</strong>。</li>
            </ul>
          </div>
          <div class="wb-guide-subpanel">
            <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 6px;">
              <strong style="font-size: 14px; color: #fcd34d;">路线 B · 纯帕鲁体系（帕鲁主 C 打伤害）</strong>
            </div>
            <ul class="wb-guide-list">
              <li><strong>核心乘区</strong>：波鲁杰克斯（轻点射叠满 30 层 +150% 并肩攻防）+ 织夜鹿（+80% 帕鲁攻）+ 同系攻击光环（+30%）+ 主 C 自身倍率（如丹烽 +210%、贝菈露洁 2.5× 大招）。</li>
              <li><strong>玩家职责</strong>：放弃本体输出，只负责高频轻点射保 30 层与躲红圈——玩家一倒 30 层清零，因此第 5 槽强烈建议备一只「艾基鲁迦」（80% 护盾减伤）。</li>
              <li><strong>词条铁律</strong>：主 C 满攻 + 吸血（不死之身对冲织夜鹿扣血）；4 名辅助全部走「守护圣盾 + 金刚之躯 + 特殊体质 + 铁壁军师」，绝不混墨罗娜/突袭。</li>
            </ul>
          </div>
        </div>
      </section>

      <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
          <strong style="font-size: 15px; color: #f8fafc;">三、主动技能配招铁律：脱手 / 多段 / 短 CD ＞ 虚高面板</strong>
          <n-button size="tiny" quaternary type="info" @click="emit('open-skill-guide')">
            查看全部技能果实与获取
            <template #icon><ArrowRight :size="12" /></template>
          </n-button>
        </div>
        <p class="wb-muted" style="margin: 0; font-size: 12.5px; line-height: 1.6;">
          帕鲁战斗并非死守原生技能表——只要给主力吃技能果实，任何属性都能跨系补强。实战里最怕「超长前摇直线蓄力」导致 Boss 位移打空且原地吃满红圈，所以 <strong>1 个高倍率专属/大招 + 1 个 T0 脱手/脚下多段果实 + 1 个短 CD 补空技能（如 8s 真空刃）</strong> 才是最强循环。
        </p>
        <div class="wb-card-grid-2">
          <div class="wb-guide-subpanel">
            <div class="wb-guide-sublabel" style="color: #6ee7b7;">版本 5 大必刷 T0 技能果实</div>
            <ul class="wb-guide-list">
              <li v-for="m in t0Fruits" :key="m.id">
                <strong style="color: #eef2f4;">{{ activeSkillMap.get(m.id)?.nameZh ?? m.id }}</strong>：{{ m.verdictZh }}
              </li>
            </ul>
          </div>
          <div class="wb-guide-subpanel">
            <div class="wb-guide-sublabel" style="color: #fca5a5;">7 大常见陷阱技能（务必换掉）</div>
            <ul class="wb-guide-list">
              <li v-for="t in TRAP_SKILL_LIST" :key="t.id">
                <strong style="color: #fecaca;">{{ activeSkillMap.get(t.id)?.nameZh ?? t.id }}（{{ t.badgeZh }}）</strong>：{{ t.verdictZh }}
              </li>
            </ul>
          </div>
        </div>
      </section>
    </template>

    <!-- ==================== 3. 配种、手术台与基因突变 ==================== -->
    <template v-else-if="activeChapter === 'breeding'">
      <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
          <strong style="font-size: 15px; color: #f8fafc;">一、配种核心规则与「词条提纯」省蛋糕原理</strong>
          <n-button size="tiny" secondary type="primary" @click="emit('navigate', 'breeding')">
            <template #icon><GitFork :size="13" /></template>
            打开配种计算器
          </n-button>
        </div>
        <div class="wb-card-grid-3">
          <div class="wb-acq-mini-card">
            <strong style="font-size: 13px; color: #5eead4;">1. 物种推导公式</strong>
            <p class="wb-muted" style="margin: 6px 0 0; font-size: 12px; line-height: 1.55;">
              优先匹配游戏内 261 组「特殊固定配方」（如佩克龙×伏特喵→波鲁杰克斯）；无固定配方时，取 <code>floor((亲代A配种值 + 亲代B配种值 + 1) / 2)</code> 找最近的常规可配物种。神兽/团本仅能同种自交，但可向外跨种传「传说」等词条。
            </p>
          </div>
          <div class="wb-acq-mini-card">
            <strong style="font-size: 13px; color: #fcd34d;">2. 父母词条必须「提纯」</strong>
            <p class="wb-muted" style="margin: 6px 0 0; font-size: 12px; line-height: 1.55;">
              子代继承词条是从双亲合并池里随机抽的：<strong>(2目标+0杂) × (2目标+0杂)</strong> 或 <strong>(3+1)</strong> 命中 4 词条的概率远高于身上塞满无用白/负词条的父母。多出的每一条杂词条都会成倍放大蛋糕消耗。
            </p>
          </div>
          <div class="wb-acq-mini-card">
            <strong style="font-size: 13px; color: #a7f3d0;">3. 技能遗传与突变蛋</strong>
            <p class="wb-muted" style="margin: 6px 0 0; font-size: 12px; line-height: 1.55;">
              子代还会从双亲已学会的主动技中随机继承 1 个（用于传递「陨石雨 / 双冰锥」等无果实限定技）。同时配种有低概率触发 1.0/1.1<strong>「突变蛋」</strong>：必出首领大体型、高阶双彩词条（含不死之身/特殊体质等突变词条）并自带觉醒进度。
            </p>
          </div>
        </div>
      </section>

      <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
        <strong style="font-size: 15px; color: #f8fafc;">二、帕鲁手术台（Lv.38）vs 配种牧场分工表</strong>
        <p class="wb-muted" style="margin: 0; font-size: 12.5px; line-height: 1.55;">
          1.0/1.1 绝对不要再用老版本纯赌概率的思路洗 4 词条！<strong>先用配种牧场锁住 2~3 条无法植入的稀有词条，成品出蛋后直接拉上帕鲁手术台打满剩余词条</strong>，能省掉 70% 以上的蛋糕和孵蛋时间（手术台还能改性别，救活同性毕业胚子）。
        </p>
        <div class="wb-card-grid-3">
          <div class="wb-guide-subpanel">
            <div class="wb-guide-sublabel" style="color: #6ee7b7;">手术台常驻（建好花金币直打）</div>
            <ul class="wb-guide-list">
              <li>打工类：<strong>社畜</strong>、认真、<strong>不眠</strong>、工作狂、积极思维、节食大师</li>
              <li>战斗/功能：凶猛、手下留情、<strong>博爱主义者</strong>（极速生蛋必备）、游泳健将</li>
              <li>采集类：矿山首领、采伐领袖</li>
            </ul>
          </div>
          <div class="wb-guide-subpanel">
            <div class="wb-guide-sublabel" style="color: #5eead4;">永久芯片（买一次无限植入）</div>
            <ul class="wb-guide-list">
              <li><strong>小型聚落悬赏官（74, -487）</strong>：工匠精神、顽强肉体、脑筋</li>
              <li><strong>帕鲁竞技场（633, 16）</strong>：<strong>沉着冷静</strong>、<strong>运动健将</strong>、无限精力</li>
              <li>打工宠只需配种出「恶魔之手+卓绝技艺」，后两槽直接手术台开工匠+社畜！</li>
            </ul>
          </div>
          <div class="wb-guide-subpanel">
            <div class="wb-guide-sublabel" style="color: #fcd34d;">必须配种遗传 / 一次性植入体</div>
            <ul class="wb-guide-list">
              <li><strong>世界树虹词</strong>：双刃圣剑、恶魔之手、次元跳跃、破坏神、守护圣盾（世界树野生/巨蛋或古代遗物回收一次性植入体）</li>
              <li><strong>突变词条</strong>：不死之身、特殊体质、重装甲、育婴师（突变蛋或闪耀遗物回收）</li>
              <li><strong>常规/专属虹词</strong>：鬼神、卓绝技艺、神速、吸血鬼、永动机、传说、魔女、永炎、侵略者</li>
            </ul>
          </div>
        </div>
      </section>

      <section class="wb-card" style="display: flex; flex-direction: column; gap: 10px;">
        <strong style="font-size: 15px; color: #f8fafc;">三、4★ 浓缩（总计 116 只狗粮）推荐优先级</strong>
        <div class="wb-guide-callout">
          <strong>优先级排序：</strong>
          ① <strong>队伍核心倍率拐</strong>（墨罗娜、蓝/红小鲨、波鲁杰克斯、织夜鹿、白真雪雀、艾基鲁迦 —— 伙伴技数值随星级飙升）
          → ② <strong>出战主 C</strong>（丹烽、贝菈露洁、霄龙、枯星龙等，拉高三维与专属倍率）
          → ③ <strong>高频刷材工具宠</strong>（暗巫猫/狱阎王/幽恋娜/海月灵 —— 抓野生的直接喂，不用洗词条）
          → ④ <strong>牧场产奶/产蛋宠 &amp; 毕业暗系打工宠</strong>（4★ 额外给全工作适应性 +1，省 1 本应用技能书）。
        </div>
      </section>
    </template>

    <!-- ==================== 4. 据点打工与满书工业化 ==================== -->
    <template v-else-if="activeChapter === 'base'">
      <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
          <strong style="font-size: 15px; color: #f8fafc;">一、为什么终局据点一律选「天生暗系夜行 + 应用技能书」？</strong>
          <n-button size="tiny" secondary type="primary" @click="emit('navigate', 'base')">
            <template #icon><Factory :size="13" /></template>
            去「据点产能检查」体检自家基地
          </n-button>
        </div>
        <p class="wb-muted" style="margin: 0; font-size: 12.5px; line-height: 1.6;">
          1.0/1.1 开放了 <strong>应用技能书（工作适应性 +1）</strong>，任何工种都可以靠吃书和 4★ 浓缩补到满级。非暗系打工宠想 24 小时不停工，必须浪费 1 个珍贵被动槽打「吸血鬼 / 不眠」，工速最多堆到 3 槽；而<strong>天生暗系帕鲁夜晚自带不睡觉</strong>，4 个词条槽可以全打满工速（恶魔之手 +90% + 卓绝技艺 +75% + 工匠精神 +50% + 社畜 +30% = <strong>+245%</strong>，且后两条可手术台直打），全天候实际产能稳压非暗系。
        </p>

        <div class="wb-card-grid-3">
          <div
            v-for="preset in nocturnalWorkPresets"
            :key="preset.id"
            class="wb-acq-mini-card"
            style="display: flex; flex-direction: column; gap: 6px;"
          >
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
              <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
                <PalAvatar :species="speciesMap.get(preset.speciesId)" :species-id="preset.speciesId" :size="32" />
                <div style="min-width: 0;">
                  <strong style="font-size: 13px; color: #f8fafc;">{{ preset.label }}</strong>
                  <div style="font-size: 11px; color: #5eead4;">{{ preset.roleTag }}</div>
                </div>
              </div>
              <n-button
                size="tiny"
                quaternary
                type="primary"
                @click="emit('breed-with-passives', { speciesId: preset.speciesId, passiveIds: preset.passiveIds })"
              >
                去配种
              </n-button>
            </div>
            <div class="wb-muted" style="font-size: 11.5px; line-height: 1.45;">{{ preset.tip }}</div>
          </div>
        </div>
      </section>

      <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
        <strong style="font-size: 15px; color: #f8fafc;">二、应用技能书 5 大实机刷取渠道</strong>
        <div class="wb-card-grid-3">
          <div v-for="ch in WORK_BOOK_ACQUISITION_CHANNELS" :key="ch.titleZh" class="wb-acq-mini-card">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 4px;">
              <strong style="font-size: 13px; color: #eef2f4;">{{ ch.titleZh }}</strong>
              <n-tag size="tiny" :bordered="false" style="background: rgba(45,212,191,0.12); color: #5eead4;">{{ ch.tagZh }}</n-tag>
            </div>
            <div class="wb-muted" style="font-size: 12px; line-height: 1.5;">{{ ch.summaryZh }}</div>
            <div style="font-size: 11.5px; color: #6ee7b7; margin-top: 6px;">技巧：{{ ch.tipZh }}</div>
          </div>
        </div>
      </section>

      <section class="wb-card" style="display: flex; flex-direction: column; gap: 10px;">
        <strong style="font-size: 15px; color: #f8fafc;">三、据点挂机永动 4 条硬底线 + 农园副业</strong>
        <div class="wb-card-grid-2">
          <div class="wb-guide-subpanel">
            <div class="wb-guide-sublabel">挂机不断线的 4 项检查</div>
            <ul class="wb-guide-list">
              <li><strong>伙食与 SAN</strong>：优先供「沙拉 / 烤蘑菇 / 披萨」而非只塞烤浆果；搭「α 波发生器 + 高阶/古代温泉 + 诊疗所」压住恶魔之手与超负荷档的 SAN 消耗。</li>
              <li><strong>供电冗余</strong>：每座采油机/高阶工厂耗电极大，务必配「大型/古代发电机 + 蓄电池」加夜行发电宠（雷鸣鸟），避免半夜断电停摆。</li>
              <li><strong>纯搬运清地</strong>：矿场/伐木场据点必须配专职高移速搬运宠（如灵曦龙），否则矿石堆满地面既掉帧又停产。</li>
              <li><strong>增益建筑别漏造</strong>：据点内矿车、树桩斧头、筒仓、喷泉、工具箱、β 波发生器与帕鲁工作研究所均给全据点提供可观加成。</li>
            </ul>
          </div>
          <div class="wb-guide-subpanel">
            <div class="wb-guide-sublabel">顺手挂机种「技能果实农园」</div>
            <div style="display: flex; flex-direction: column; gap: 6px;">
              <div v-for="row in FRUIT_ORCHARD_HIGHLIGHTS" :key="row.element" style="display: flex; align-items: center; gap: 6px; font-size: 12px; flex-wrap: wrap;">
                <img :src="getElementIcon(row.element)" alt="" style="width: 14px; height: 14px;" />
                <strong style="color: #eef2f4;">{{ getElementLabel(row.element, lang) }}系：</strong>
                <span class="wb-muted">{{ row.seedHintZh }} →</span>
                <span style="color: #6ee7b7;">{{ row.targets.map((t) => t.nameZh).join(' / ') }}</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </template>

    <!-- ==================== 5. 全阶段帕鲁推荐总览 ==================== -->
    <template v-else>
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <section v-for="grp in GUIDE_ROSTER_GROUPS" :key="grp.id" class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
          <div>
            <strong style="font-size: 15px; color: #f8fafc;">{{ grp.titleZh }}</strong>
            <div class="wb-muted" style="font-size: 12px; margin-top: 3px;">{{ grp.subtitleZh }}</div>
          </div>
          <div class="wb-card-grid-2">
            <div v-for="item in grp.items" :key="item.speciesId" class="wb-guide-roster-card">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
                <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
                  <PalAvatar :species="speciesMap.get(item.speciesId)" :species-id="item.speciesId" :size="40" />
                  <div style="min-width: 0;">
                    <span class="wb-pal-name-row">
                      <PalElementIcons :elements="speciesMap.get(item.speciesId)?.elements" :size="13" :lang="lang" />
                      <strong style="font-size: 14px; color: #f8fafc;">
                        {{ formatSpeciesDisplayName(item.speciesId, speciesMap, lang) }}
                      </strong>
                    </span>
                    <div style="font-size: 11.5px; color: #5eead4; margin-top: 2px;">{{ item.tagZh }}</div>
                  </div>
                </div>
                <n-button size="tiny" secondary type="primary" @click="handleRosterAction(item)">
                  <template #icon>
                    <component
                      :is="item.action === 'teams' ? Swords : item.action === 'breed' ? GitFork : Compass"
                      :size="12"
                    />
                  </template>
                  {{ item.action === 'teams' ? '看完整配队' : item.action === 'breed' ? '按此配种' : '图鉴 / 栖息地' }}
                </n-button>
              </div>
              <p class="wb-muted" style="margin: 8px 0 0; font-size: 12px; line-height: 1.5;">
                {{ item.whyZh }}
              </p>
            </div>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>
