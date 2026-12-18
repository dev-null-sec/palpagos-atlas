<script setup lang="ts">
import { computed } from 'vue';
import { NAlert, NButton, NProgress, NTag } from 'naive-ui';
import {
  ArrowUpRight,
  CheckCircle2,
  Circle,
} from 'lucide-vue-next';
import type { GameDataBundle } from '@/contracts/game-data';
import type { GuildSummary, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import PalAvatar from '@/components/PalAvatar.vue';

export type WorkbenchTab = 'overview' | 'breeding' | 'base' | 'atlas' | 'palbox' | 'codex';

const QUEST_PARTNER_PAL: Record<string, string> = {
  Sub_TowerBossAwaken_GrassBoss: 'ElecPanda',
  Sub_TowerBossAwaken_Lily: 'LilyQueen',
  Sub_TowerBossAwaken_ElectricBoss: 'ThunderDragonMan',
  Sub_TowerBossAwaken_DesertBoss: 'Horus',
  Sub_TowerBossAwaken_SnowBoss: 'BlackGriffon',
  Sub_TowerBossAwaken_SakurajimaBoss: 'MoonQueen',
  Sub_TowerBossAwaken_VikingBoss: 'WhiteTiger',
  Sub_TowerBossAwaken_SorajimaBoss: 'IceHorse',
  WorldTree_Main_LostMemory: 'WorldTreeDragon',
};

const props = defineProps<{
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  guild?: GuildSummary;
  gameData: GameDataBundle;
  techFilterEnabled: boolean;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'navigate', tab: WorkbenchTab): void;
  (e: 'export-poster'): void;
}>();

const isZh = computed(() => props.lang === 'zh');

const speciesMap = computed(() => new Map(props.gameData.species.map((s) => [s.id, s])));

const relicMarkers = computed(() => props.gameData.markers.filter((m) => m.type === 'lifmunk_effigy'));
const obtainedRelicGuidSet = computed(
  () => new Set(props.player.obtainedRelicGuids.map((g) => g.toUpperCase()))
);
const matchedRelicCount = computed(
  () =>
    relicMarkers.value.filter(
      (m) => m.guid && obtainedRelicGuidSet.value.has(m.guid.toUpperCase())
    ).length
);
const legacyRelicOffset = computed(() =>
  Math.max(0, props.player.obtainedRelicGuids.length - matchedRelicCount.value)
);

const nearTwelveSpecies = computed(() => {
  return props.gameData.species
    .filter((s) => !props.techFilterEnabled || (s.unlockTechLevel ?? 1) <= props.player.level + 5)
    .map((s) => ({
      species: s,
      count: props.player.palCaptureCounts[s.id] ?? 0,
    }))
    .filter((row) => row.count > 0 && row.count < 12)
    .sort((a, b) => b.count - a.count);
});

const guildCamps = computed(() =>
  props.guild
    ? props.save.baseCamps.filter((b) => b.guildId === props.guild?.guildId)
    : props.save.baseCamps
);

const ownedSchematicSet = computed(() => {
  const set = new Set<string>(props.player.ownedSchematicItemIds);
  for (const camp of guildCamps.value) {
    for (const sid of camp.storedSchematicItemIds) set.add(sid);
  }
  return set;
});

const ownedSchematicCount = computed(
  () => props.gameData.schematics.filter((s) => ownedSchematicSet.value.has(s.itemId)).length
);

const globalBoxCount = computed(() => props.save.pals.filter((p) => p.location.kind === 'global_storage').length);

const worldTreeQuest = computed(() =>
  props.gameData.questChains.find((q) => q.category === 'world_tree_memory')
);

const towerQuests = computed(() =>
  props.gameData.questChains.filter((q) => q.category === 'tower_recruit')
);

function shortTowerTitle(qc: { id: string; titleZh: string; titleEn: string }): string {
  if (props.lang !== 'zh') return qc.titleEn;
  const map: Record<string, string> = {
    Sub_TowerBossAwaken_GrassBoss: '佐伊 · 暴电熊',
    Sub_TowerBossAwaken_Lily: '莉莉 · 百合女王',
    Sub_TowerBossAwaken_ElectricBoss: '阿克塞尔 · 波鲁杰克斯',
    Sub_TowerBossAwaken_DesertBoss: '马库斯 · 荷鲁斯',
    Sub_TowerBossAwaken_SnowBoss: '维克多 · 异构格里芬',
    Sub_TowerBossAwaken_SakurajimaBoss: '纱夜 · 辉月伊',
    Sub_TowerBossAwaken_VikingBoss: '比约恩 · 冰棘兽',
    Sub_TowerBossAwaken_SorajimaBoss: '空岛塔主 · 终局高塔',
  };
  return map[qc.id] ?? qc.titleZh;
}

const completedQuestCount = computed(
  () =>
    props.gameData.questChains.filter((qc) => props.player.questProgress[qc.id]?.status === 'completed').length
);

const displayGuildName = computed(() => {
  const raw = (props.guild?.guildName ?? '').trim();
  if (!raw || raw === '无名公会' || raw === 'Unnamed Guild') {
    return isZh.value ? '个人默认公会' : 'Solo Guild';
  }
  return raw;
});
const healthAlerts = computed(() =>
  props.save.health.alerts.filter((a) => a.severity === 'error' || a.severity === 'warn')
);
const hasHealthIssue = computed(
  () => healthAlerts.value.length > 0 || props.save.warnings.length > 0
);
const cleanWorldName = computed(() => props.save.worldMeta.worldName.replace(/（Skeleton Demo）|\(Skeleton Demo\)/g, '').trim());
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 18px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <div>
        <h1 class="wb-page-title">{{ isZh ? '牧场总览与版本进度' : 'Ranch Overview & 1.1 Progress' }}</h1>
        <p class="wb-page-sub">{{ isZh ? '一屏扫清 1.1 高塔招募进度、传奇设计图缺口、翠叶鼠补漏与据点隐患' : 'Track 1.1 tower recruit quests, schematic gaps, effigies & base health at a glance' }}</p>
      </div>
      <div style="display: flex; gap: 8px; flex-wrap: wrap;">
        <span class="wb-pill-stat">{{ isZh ? `第 ${save.worldMeta.inGameDay} 天` : `Day ${save.worldMeta.inGameDay}` }}</span>
        <span class="wb-pill-stat">{{ isZh ? `据点上限 ${save.worldMeta.baseCampWorkerMaxNum ?? 15} 只` : `Worker Cap ${save.worldMeta.baseCampWorkerMaxNum ?? 15}` }}</span>
        <span class="wb-pill-stat">{{ isZh ? `动态物品 ${save.health.dynamicDroppedItemCount} · 幽灵实体 ${save.health.orphanPalCount}` : `Dynamic Items ${save.health.dynamicDroppedItemCount} · Orphans ${save.health.orphanPalCount}` }}</span>
      </div>
    </div>

    <n-alert v-if="!save.worldMeta.loadedParts.hasPlayerSav" type="error" :bordered="false">
      <strong>未检测到玩家个人存档：</strong>
      翠叶鼠雕像、12 捕计数、传送点与 1.1 高塔招募进度存放在个人存档中，请拖入整个世界目录或补拖 <code>Players/*.sav</code>。
    </n-alert>

    <n-alert
      v-for="(ha, idx) in healthAlerts"
      :key="`ha-${idx}`"
      :type="ha.severity === 'error' ? 'error' : 'warning'"
      :bordered="false"
    >
      <strong>{{ ha.title }}：</strong>{{ ha.detail }}
    </n-alert>

    <!-- 世界遥测 Hero 条（世界树氛围底图 + 定制徽章） -->
    <div class="wb-hero-strip">
      <img
        :src="'./brand/hero_backdrop.webp'"
        alt=""
        aria-hidden="true"
        decoding="sync"
        style="position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: right center; opacity: 0.72; pointer-events: none;"
      />
      <div
        aria-hidden="true"
        style="position: absolute; inset: 0; background: linear-gradient(90deg, rgba(10,19,20,0.96) 0%, rgba(12,23,24,0.84) 48%, rgba(12,23,24,0.26) 100%); pointer-events: none;"
      />

      <div style="position: relative; z-index: 1; display: flex; align-items: center; gap: 15px;">
        <div
          style="width: 54px; height: 54px; border-radius: 14px; overflow: hidden; flex-shrink: 0; border: 1px solid rgba(234,182,77,0.46); box-shadow: 0 0 22px rgba(45,212,191,0.24); background: #0c1718;"
        >
          <img
            :src="'./brand/world_crest.webp'"
            alt="世界档案徽章"
            decoding="sync"
            style="width: 100%; height: 100%; object-fit: cover; display: block;"
          />
        </div>
        <div>
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <strong style="font-size: 16.5px; color: #f8fafc;">{{ cleanWorldName }}</strong>
            <n-tag size="tiny" type="info" :bordered="false">档案解析 · {{ save.worldMeta.parseDurationMs }} 毫秒</n-tag>
            <n-tag size="tiny" :type="hasHealthIssue ? 'warning' : 'success'" :bordered="false">
              {{ hasHealthIssue ? `需关注（${healthAlerts.length + save.warnings.length} 项提示）` : '健康状态良好' }}
            </n-tag>
          </div>
          <div class="wb-muted" style="margin-top: 4px; color: #cbd5e1;">
            {{ isZh ? `当前视角：${player.nickname} · ${displayGuildName} · 已完成 ${completedQuestCount} / ${gameData.questChains.length} 条 1.1 核心支线` : `${player.nickname} · ${displayGuildName} · ${completedQuestCount}/${gameData.questChains.length} 1.1 quests` }}
          </div>
        </div>
      </div>

      <div style="position: relative; z-index: 1; display: flex; gap: 8px; flex-wrap: wrap;">
        <n-button size="small" secondary type="warning" @click="emit('export-poster')">
          {{ isZh ? '生成一图流名片' : 'Export Poster' }}
        </n-button>
        <n-button size="small" secondary type="info" @click="emit('navigate', 'breeding')">
          {{ isZh ? '配种 &「霸」战备' : 'Breeding & Supreme' }}
        </n-button>
        <n-button size="small" secondary type="success" @click="emit('navigate', 'codex')">
          {{ isZh ? '打开帕鲁百科' : 'Wiki & Codex' }}
        </n-button>
      </div>
    </div>

    <!-- 4 列对称 KPI 指标卡 -->
    <div class="wb-kpi-grid">
      <div class="wb-card wb-card-interactive wb-kpi-card wb-kpi-emerald">
        <div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
            <span class="wb-muted">{{ isZh ? '翠叶鼠雕像进度' : 'Lifmunk Effigies' }}</span>
            <span class="wb-kpi-icon" style="padding: 3px; overflow: hidden;">
              <img :src="'./icons/pals/T_Carbunclo_icon_normal.webp'" alt="" decoding="sync" style="width: 24px; height: 24px; border-radius: 50%; object-fit: cover;" />
            </span>
          </div>
          <div class="tabular-nums" style="font-size: 28px; font-weight: 700; line-height: 1.1; color: var(--wb-emerald);">
            {{ matchedRelicCount }} <span style="font-size: 15px; font-weight: 500; color: var(--wb-muted);">/ {{ relicMarkers.length || 155 }}</span>
          </div>
          <div style="margin-top: 10px;">
            <n-progress
              type="line"
              :percentage="relicMarkers.length ? Math.min(100, Math.round((matchedRelicCount / relicMarkers.length) * 100)) : 0"
              :show-indicator="false"
              status="success"
            />
          </div>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 12px; gap: 6px;">
          <span class="wb-muted" style="font-size: 11.5px; line-height: 1.35;">
            {{ isZh ? `背包未花 ${player.relicPossessNum} 个` : `${player.relicPossessNum} unspent` }}<template v-if="legacyRelicOffset > 0">{{ isZh ? ` · 含 ${legacyRelicOffset} 条旧版重置前记录` : ` · ${legacyRelicOffset} legacy` }}</template>
          </span>
          <n-button size="tiny" quaternary type="success" @click="emit('navigate', 'atlas')">
            补漏 <ArrowUpRight :size="13" />
          </n-button>
        </div>
      </div>

      <div class="wb-card wb-card-interactive wb-kpi-card wb-kpi-gold">
        <div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
            <span class="wb-muted">{{ isZh ? '传奇 / 史诗设计图' : 'High-Tier Schematics' }}</span>
            <span class="wb-kpi-icon" style="padding: 3px;">
              <img :src="'./icons/items/T_itemicon_Material_Blueprint.webp'" alt="" decoding="sync" style="width: 22px; height: 22px; object-fit: contain;" />
            </span>
          </div>
          <div class="tabular-nums" style="font-size: 28px; font-weight: 700; line-height: 1.1; color: var(--wb-gold);">
            {{ ownedSchematicCount }} <span style="font-size: 15px; font-weight: 500; color: var(--wb-muted);">/ {{ gameData.schematics.length }}</span>
          </div>
          <div class="wb-muted" style="margin-top: 10px;">已合并个人背包与公会据点储物箱</div>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 12px;">
          <span class="wb-muted">待刷 {{ gameData.schematics.length - ownedSchematicCount }} 张</span>
          <n-button size="tiny" quaternary type="warning" @click="emit('navigate', 'palbox')">
            查缺口 <ArrowUpRight :size="13" />
          </n-button>
        </div>
      </div>

      <div class="wb-card wb-card-interactive wb-kpi-card wb-kpi-sky">
        <div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
            <span class="wb-muted">{{ isZh ? '帕鲁全库与「霸」备战' : 'Palbox & Supreme Prep' }}</span>
            <span class="wb-kpi-icon" style="padding: 4px;">
              <img :src="'./icons/ui/T_Icon_PalGlobalInport.webp'" alt="" decoding="sync" style="width: 20px; height: 20px; object-fit: contain;" />
            </span>
          </div>
          <div class="tabular-nums" style="font-size: 28px; font-weight: 700; line-height: 1.1; color: var(--wb-accent);">
            {{ save.pals.length }} <span style="font-size: 15px; font-weight: 500; color: var(--wb-muted);">只</span>
          </div>
          <div class="wb-muted" style="margin-top: 10px;">含跨世界全局箱 {{ globalBoxCount }} 只，可参与配种</div>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 12px;">
          <span class="wb-muted">支持觉醒 / 突变体检</span>
          <n-button size="tiny" quaternary type="info" @click="emit('navigate', 'breeding')">
            去规划 <ArrowUpRight :size="13" />
          </n-button>
        </div>
      </div>

      <div class="wb-card wb-card-interactive wb-kpi-card wb-kpi-violet">
        <div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
            <span class="wb-muted">{{ isZh ? '公会据点红灯体检' : 'Guild Base Audit' }}</span>
            <span class="wb-kpi-icon" style="padding: 4px;">
              <img :src="'./icons/ui/T_icon_palwork_04.webp'" alt="" decoding="sync" style="width: 20px; height: 20px; object-fit: contain;" />
            </span>
          </div>
          <div class="tabular-nums" style="font-size: 28px; font-weight: 700; line-height: 1.1; color: var(--wb-violet);">
            {{ guildCamps.length }} <span style="font-size: 15px; font-weight: 500; color: var(--wb-muted);">座据点</span>
          </div>
          <div class="wb-muted" style="margin-top: 10px;">{{ isZh ? `已按 ${displayGuildName} 隔离他人据点` : `Scoped to ${displayGuildName}` }}</div>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 12px;">
          <span class="wb-muted">排查夜班停工与床位</span>
          <n-button size="tiny" quaternary @click="emit('navigate', 'base')">
            体检 <ArrowUpRight :size="13" />
          </n-button>
        </div>
      </div>
    </div>

    <!-- 1.1 版本核心追踪矩阵（1 张全宽世界树主线卡 + 工整 4×2 塔主网格） -->
    <div class="wb-card">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; flex-wrap: wrap; gap: 8px;">
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="width: 3px; height: 15px; border-radius: 99px; background: var(--wb-accent);" />
          <strong style="font-size: 15px;">{{ isZh ? '1.1 高塔首领招募 & 世界树「遗失的记忆」追踪矩阵' : '1.1 Tower Boss Recruits & World Tree Lost Memories' }}</strong>
        </div>
        <span class="wb-muted">{{ isZh ? '已收编 / 完成' : 'Completed' }} <b class="tabular-nums" style="color: var(--wb-text);">{{ completedQuestCount }} / {{ gameData.questChains.length }}</b></span>
      </div>

      <!-- 世界树主线独占一行横幅卡 -->
      <div
        v-if="worldTreeQuest"
        style="padding: 13px 16px; border-radius: 12px; background: linear-gradient(135deg, rgba(45,212,191,0.11), rgba(234,182,77,0.06)); border: 1px solid rgba(45,212,191,0.3); margin-bottom: 12px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px;"
      >
        <div style="display: flex; align-items: center; gap: 12px;">
          <PalAvatar
            :species="speciesMap.get('WorldTreeDragon')"
            species-id="WorldTreeDragon"
            :size="44"
          />
          <div>
            <div style="display: flex; align-items: center; gap: 8px;">
              <strong style="font-size: 14px;">{{ lang === 'zh' ? worldTreeQuest.titleZh : worldTreeQuest.titleEn }}</strong>
              <n-tag
                size="tiny"
                :bordered="false"
                :type="player.questProgress[worldTreeQuest.id]?.status === 'completed' ? 'success' : player.questProgress[worldTreeQuest.id]?.status === 'in_progress' ? 'warning' : 'default'"
              >
                {{
                  player.questProgress[worldTreeQuest.id]?.status === 'completed'
                    ? '已完成'
                    : player.questProgress[worldTreeQuest.id]?.status === 'in_progress'
                      ? '推进中'
                      : '未触发'
                }}
              </n-tag>
            </div>
            <div class="wb-muted" style="font-size: 12px; margin-top: 2px;">{{ worldTreeQuest.rewardSummaryZh }}</div>
          </div>
        </div>

        <div style="display: flex; flex-wrap: wrap; gap: 12px;">
          <div
            v-for="st in worldTreeQuest.steps"
            :key="st.stepId"
            style="display: inline-flex; align-items: center; gap: 6px; font-size: 12px; padding: 4px 10px; border-radius: 999px; background: rgba(10,19,20,0.65); border: 1px solid var(--wb-border);"
            :style="player.questProgress[worldTreeQuest.id]?.completedStepIds.includes(st.stepId) ? 'color: #a7f3d0; border-color: rgba(52,211,153,0.35);' : 'color: var(--wb-muted);'"
          >
            <CheckCircle2
              v-if="player.questProgress[worldTreeQuest.id]?.completedStepIds.includes(st.stepId)"
              :size="13"
              style="color: var(--wb-emerald);"
            />
            <Circle v-else :size="13" style="color: var(--wb-dim);" />
            <span>{{ st.labelZh }}</span>
          </div>
        </div>
      </div>

      <!-- 8 位高塔首领工整 4×2 网格 -->
      <div class="wb-tower-grid">
        <div
          v-for="qc in towerQuests"
          :key="qc.id"
          style="padding: 13px 14px; border-radius: 12px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); display: flex; flex-direction: column; gap: 10px;"
          :style="
            player.questProgress[qc.id]?.status === 'completed'
              ? 'border-color: rgba(52, 211, 153, 0.36); background: linear-gradient(180deg, rgba(16,185,129,0.08), rgba(20,30,48,0.95));'
              : player.questProgress[qc.id]?.status === 'in_progress'
                ? 'border-color: rgba(245, 185, 66, 0.35);'
                : ''
          "
        >
          <div style="display: flex; align-items: center; gap: 10px;">
            <PalAvatar
              :species="speciesMap.get(QUEST_PARTNER_PAL[qc.id] ?? '')"
              :species-id="QUEST_PARTNER_PAL[qc.id] ?? 'Anubis'"
              :size="40"
            />
            <div style="flex: 1; min-width: 0;">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                <strong style="font-size: 12.5px; line-height: 1.25;">
                  {{ shortTowerTitle(qc) }}
                </strong>
                <n-tag
                  size="tiny"
                  :bordered="false"
                  :type="
                    player.questProgress[qc.id]?.status === 'completed'
                      ? 'success'
                      : player.questProgress[qc.id]?.status === 'in_progress'
                        ? 'warning'
                        : 'default'
                  "
                >
                  {{
                    player.questProgress[qc.id]?.status === 'completed'
                      ? '已完成'
                      : player.questProgress[qc.id]?.status === 'in_progress'
                        ? '推进中'
                        : '未触发'
                  }}
                </n-tag>
              </div>
              <div class="wb-muted" style="font-size: 11.5px; margin-top: 2px;">
                {{ qc.id === 'Sub_TowerBossAwaken_GrassBoss' ? '收编入队 + 解锁化妆台服装' : '收编塔主入队 + 解锁服装' }}
              </div>
            </div>
          </div>

          <div style="display: flex; flex-direction: column; gap: 5px; padding-top: 6px; border-top: 1px solid rgba(148,163,184,0.1);">
            <div
              v-for="st in qc.steps"
              :key="st.stepId"
              style="display: flex; align-items: center; gap: 7px; font-size: 12px;"
              :style="player.questProgress[qc.id]?.completedStepIds.includes(st.stepId) ? 'color: #a7f3d0;' : 'color: var(--wb-muted);'"
            >
              <CheckCircle2
                v-if="player.questProgress[qc.id]?.completedStepIds.includes(st.stepId)"
                :size="14"
                style="color: var(--wb-emerald); flex-shrink: 0;"
              />
              <Circle v-else :size="14" style="color: var(--wb-dim); flex-shrink: 0;" />
              <span>{{ st.labelZh }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 12 捕经验缺口 -->
    <div class="wb-card">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
        <strong style="font-size: 15px;">{{ isZh ? '临门一脚 · 差几只拿满 12 捕经验加成' : 'Near 12-Capture EXP Bonus' }}</strong>
        <span class="wb-muted">{{ isZh ? `共 ${nearTwelveSpecies.length} 种接近满捕` : `${nearTwelveSpecies.length} species remaining` }}</span>
      </div>
      <div v-if="nearTwelveSpecies.length === 0" class="wb-muted">当前可见图鉴均已抓满 12 只或尚未开抓。</div>
      <div v-else class="wb-grid-6">
        <div
          v-for="item in nearTwelveSpecies.slice(0, 12)"
          :key="item.species.id"
          style="padding: 10px 12px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); display: flex; align-items: center; gap: 10px;"
        >
          <PalAvatar :species="item.species" :species-id="item.species.id" :size="40" />
          <div style="flex: 1; min-width: 0;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
              <strong style="font-size: 13.5px;">{{ lang === 'zh' ? item.species.nameZh : item.species.nameEn }}</strong>
              <span class="tabular-nums" style="font-size: 12px; font-weight: 600; color: var(--wb-gold);">
                {{ item.count }}/12
              </span>
            </div>
            <div class="wb-iv-track" style="margin-top: 6px;">
              <div
                class="wb-iv-fill"
                :style="{
                  width: `${Math.round((item.count / 12) * 100)}%`,
                  background: item.count >= 9 ? 'var(--wb-gold)' : 'var(--wb-accent)',
                }"
              />
            </div>
            <div class="wb-muted" style="margin-top: 4px; font-size: 11.5px;">还差 {{ 12 - item.count }} 只满额经验</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
