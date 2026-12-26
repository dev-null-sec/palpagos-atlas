<script setup lang="ts">
import { computed } from 'vue';
import { NAlert, NTag, NTooltip } from 'naive-ui';
import {
  ArrowUpRight,
  CheckCircle2,
  Circle,
} from 'lucide-vue-next';
import type { GameDataBundle } from '@/contracts/game-data';
import type { GuildSummary, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import { inspectSaveModStats } from '@/services/save-scoping';
import { formatPlayerNickname } from '@/utils/display-names';
import { localizeSaveHealthAlertEn } from '@/i18n/engine-en';
import PalAvatar from '@/components/PalAvatar.vue';
import PalElementIcons from '@/components/PalElementIcons.vue';

export type WorkbenchTab = 'overview' | 'breeding' | 'teams' | 'base' | 'atlas' | 'guide' | 'palbox' | 'codex';

const QUEST_PARTNER_PAL: Record<string, string> = {
  Sub_TowerBossAwaken_GrassBoss: 'ElecPanda',
  Sub_TowerBossAwaken_Lily: 'LilyQueen',
  Sub_TowerBossAwaken_ElectricBoss: 'ThunderDragonMan',
  Sub_TowerBossAwaken_DesertBoss: 'Horus',
  Sub_TowerBossAwaken_SnowBoss: 'BlackGriffon',
  Sub_TowerBossAwaken_SakurajimaBoss: 'MoonQueen',
  Sub_TowerBossAwaken_VikingBoss: 'SnowTigerBeastMan',
  Sub_TowerBossAwaken_SorajimaBoss: 'BlueSkyDragon',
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
  (e: 'navigate', tab: WorkbenchTab, subTab?: string): void;
  (e: 'export-poster'): void;
  (e: 'open-codex', speciesId: string): void;
}>();

const isZh = computed(() => props.lang === 'zh');

const speciesMap = computed(() => new Map(props.gameData.species.map((s) => [s.id, s])));
const speciesLowerSet = computed(() => new Set(props.gameData.species.map((s) => s.id.toLowerCase())));
const captureCountLower = computed(() => {
  const m = new Map<string, number>();
  for (const [k, v] of Object.entries(props.player.palCaptureCounts ?? {})) {
    const low = k.toLowerCase();
    m.set(low, Math.max(m.get(low) ?? 0, v));
  }
  return m;
});
function getCaptureCount(speciesId: string): number {
  return props.player.palCaptureCounts[speciesId] ?? captureCountLower.value.get(speciesId.toLowerCase()) ?? 0;
}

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
      count: getCaptureCount(s.id),
    }))
    .filter((row) => row.count > 0 && row.count < 12)
    .sort((a, b) => b.count - a.count);
});

const guildCamps = computed(() => {
  if (!props.guild) return props.save.baseCamps;
  const gLower = props.guild.guildId.toLowerCase();
  return props.save.baseCamps.filter((b) => b.guildId.toLowerCase() === gLower);
});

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

const effigyPct = computed(() =>
  relicMarkers.value.length ? Math.min(100, Math.round((matchedRelicCount.value / relicMarkers.value.length) * 100)) : 0
);
const schematicPct = computed(() =>
  props.gameData.schematics.length
    ? Math.min(100, Math.round((ownedSchematicCount.value / props.gameData.schematics.length) * 100))
    : 0
);
const ownedUniqueSpeciesCount = computed(() => {
  const set = new Set<string>();
  const valid = speciesLowerSet.value;
  for (const p of props.save.pals) {
    const low = p.speciesId.toLowerCase();
    if (valid.has(low)) set.add(low);
  }
  return set.size;
});
const speciesCoveragePct = computed(() =>
  props.gameData.species.length
    ? Math.min(100, Math.round((ownedUniqueSpeciesCount.value / props.gameData.species.length) * 100))
    : 0
);
const guildWorkerTotal = computed(() =>
  guildCamps.value.reduce((sum, c) => sum + c.workerPalIds.length, 0)
);
const guildWorkerCapTotal = computed(
  () => Math.max(1, guildCamps.value.length * (props.save.worldMeta.baseCampWorkerMaxNum ?? 15))
);
const guildWorkerUsagePct = computed(() =>
  guildCamps.value.length === 0 ? 0 : Math.min(100, Math.round((guildWorkerTotal.value / guildWorkerCapTotal.value) * 100))
);

const worldTreeQuest = computed(() =>
  props.gameData.questChains.find((q) => q.category === 'world_tree_memory')
);

const towerQuests = computed(() =>
  props.gameData.questChains.filter((q) => q.category === 'tower_recruit')
);

function shortTowerTitle(qc: { id: string; titleZh: string; titleEn: string }): string {
  if (props.lang !== 'zh') {
    const mapEn: Record<string, string> = {
      Sub_TowerBossAwaken_GrassBoss: 'Zoe · Grizzbolt',
      Sub_TowerBossAwaken_Lily: 'Lily · Lyleen',
      Sub_TowerBossAwaken_ElectricBoss: 'Axel · Orserk',
      Sub_TowerBossAwaken_DesertBoss: 'Marcus · Faleris',
      Sub_TowerBossAwaken_SnowBoss: 'Victor · Shadowbeak',
      Sub_TowerBossAwaken_SakurajimaBoss: 'Saya · Selyne',
      Sub_TowerBossAwaken_VikingBoss: 'Bjorn · Bastigor',
      Sub_TowerBossAwaken_SorajimaBoss: 'Auri · Shaolong',
    };
    return mapEn[qc.id] ?? qc.titleEn;
  }
  const map: Record<string, string> = {
    Sub_TowerBossAwaken_GrassBoss: '佐伊 · 暴电熊',
    Sub_TowerBossAwaken_Lily: '莉莉 · 百合女王',
    Sub_TowerBossAwaken_ElectricBoss: '阿克塞尔 · 波鲁杰克斯',
    Sub_TowerBossAwaken_DesertBoss: '马库斯 · 荷鲁斯',
    Sub_TowerBossAwaken_SnowBoss: '维克多 · 异构格里芬',
    Sub_TowerBossAwaken_SakurajimaBoss: '纱夜 · 辉月伊',
    Sub_TowerBossAwaken_VikingBoss: '比约恩 · 霜牙王',
    Sub_TowerBossAwaken_SorajimaBoss: '苍璃 · 霄龙',
  };
  return map[qc.id] ?? qc.titleZh;
}

const completedQuestCount = computed(
  () =>
    props.gameData.questChains.filter((qc) => props.player.questProgress[qc.id]?.status === 'completed').length
);
const towerDefeatedCount = computed(
  () =>
    props.gameData.questChains.filter((qc) => {
      if (qc.category !== 'tower_recruit') return false;
      const qp = props.player.questProgress[qc.id];
      return qp?.status === 'completed' || qp?.completedStepIds?.includes('defeat_tower');
    }).length
);
const towerRecruitTotal = computed(
  () => props.gameData.questChains.filter((qc) => qc.category === 'tower_recruit').length || 8
);

const isMultiplayerSave = computed(
  () => props.save.players.length > 1 || props.save.guilds.length > 1
);
const displayGuildName = computed(() => {
  if (!props.guild && isMultiplayerSave.value) {
    return isZh.value ? '暂无公会' : 'No Guild';
  }
  const raw = (props.guild?.guildName ?? '').trim();
  if (!raw || raw === '无名公会' || raw === 'Unnamed Guild') {
    return isZh.value ? '个人默认公会' : 'Solo Guild';
  }
  return raw;
});
const healthAlerts = computed(() =>
  (props.save.health?.alerts ?? [])
    .filter((a) => a.severity === 'error' || a.severity === 'warn')
    .map((a) => (isZh.value ? a : { ...a, ...localizeSaveHealthAlertEn(a) }))
);
const displayPlayerNickname = computed(() => formatPlayerNickname(props.player.nickname, props.lang));
const hasHealthIssue = computed(
  () => healthAlerts.value.length > 0 || (props.save.warnings?.length ?? 0) > 0
);
const cleanWorldName = computed(() => props.save.worldMeta.worldName.replace(/（Skeleton Demo）|\(Skeleton Demo\)/g, '').trim());
const modStats = computed(() =>
  inspectSaveModStats(props.save, props.gameData.species, props.gameData.passives)
);
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <h1 class="wb-page-title">{{ isZh ? '牧场总览与版本进度' : 'Ranch Overview & 1.1 Progress' }}</h1>
      <div class="wb-inline-metrics">
        <span>{{ isZh ? `第 ${save.worldMeta.inGameDay} 天` : `Day ${save.worldMeta.inGameDay}` }}</span>
        <span class="wb-sep">·</span>
        <span>{{ isZh ? `据点上限 ${save.worldMeta.baseCampWorkerMaxNum ?? 15} 只` : `Cap ${save.worldMeta.baseCampWorkerMaxNum ?? 15}` }}</span>
        <template v-if="save.health.orphanPalCount > 0">
          <span class="wb-sep">·</span>
          <span style="color: #fca5a5;">{{ isZh ? `异常幽灵实体 ${save.health.orphanPalCount}` : `Orphan Pals ${save.health.orphanPalCount}` }}</span>
        </template>
      </div>
    </div>

    <n-alert v-if="!save.worldMeta.loadedParts.hasPlayerSav" type="error" :bordered="false">
      <template v-if="isZh">
        <strong>未检测到玩家个人存档：</strong>
        翠叶鼠雕像、12 捕计数、传送点与 1.1 高塔招募进度存放在个人存档中，请拖入整个世界目录或补拖 <code>Players/*.sav</code>。
      </template>
      <template v-else>
        <strong>Player save not detected:</strong>
        Lifmunk Effigies, 12-capture counts, fast travel unlocks, and 1.1 Tower recruit progress live in your player file. Drop the full world folder or add <code>Players/*.sav</code>.
      </template>
    </n-alert>

    <n-alert
      v-for="(ha, idx) in healthAlerts"
      :key="`ha-${idx}`"
      :type="ha.severity === 'error' ? 'error' : 'warning'"
      :bordered="false"
    >
      <strong>{{ ha.title }}{{ isZh ? '：' : ': ' }}</strong>{{ ha.detail }}
    </n-alert>

    <!-- 世界档案 Hero 条（右锚定定比世界树景窗 + 左侧自然羽化融合，超宽屏不拉伸裁切） -->
    <div class="wb-hero-strip">
      <div class="wb-hero-art-stage" aria-hidden="true">
        <img
          :src="'./brand/hero_backdrop.webp'"
          alt=""
          decoding="sync"
          class="wb-hero-art-img"
        />
      </div>

      <div style="position: relative; z-index: 1; display: flex; align-items: center; gap: 14px;">
        <div
          style="width: 48px; height: 48px; border-radius: 12px; overflow: hidden; flex-shrink: 0; border: 1px solid rgba(255,255,255,0.14); background: #0c1317;"
        >
          <img
            :src="'./brand/world_crest.webp'"
            :alt="isZh ? '世界档案徽章' : 'World Crest'"
            decoding="sync"
            style="width: 100%; height: 100%; object-fit: cover; display: block;"
          />
        </div>
        <div>
          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
            <strong style="font-size: 16px; color: #f8fafc;">{{ cleanWorldName }}</strong>
            <span style="display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px;" :style="{ color: hasHealthIssue ? 'var(--wb-gold)' : 'var(--wb-emerald)' }">
              <span class="wb-status-dot" :class="hasHealthIssue ? 'is-warn' : 'is-ok'" />
              {{
                hasHealthIssue
                  ? (isZh ? `有 ${healthAlerts.length + save.warnings.length} 条提醒` : `${healthAlerts.length + save.warnings.length} alert(s)`)
                  : (isZh ? '存档正常' : 'Healthy')
              }}
            </span>
            <span class="wb-muted tabular-nums" style="font-size: 11.5px;">{{ save.worldMeta.parseDurationMs }} ms</span>
            <n-tooltip v-if="modStats.isModded" trigger="hover" placement="top">
              <template #trigger>
                <n-tag
                  size="tiny"
                  :bordered="true"
                  style="border-color: rgba(167,139,250,0.4); color: #ddd6fe; background: rgba(139,92,246,0.12); cursor: help;"
                >
                  {{ isZh ? 'Mod 兼容模式' : 'Mod Compatibility' }}
                </n-tag>
              </template>
              <div style="max-width: 280px; font-size: 12px; line-height: 1.55;">
                {{
                  isZh
                    ? `已识别到非原版 Mod 内容（${modStats.unknownSpeciesIds.length} 种自定义物种 · ${modStats.unknownPassiveIds.length} 条自定义词条，涉及 ${modStats.modPalCount} 只帕鲁）。工作台将安全保留展示，并在原版配种推导中自动跳过非原版物种。`
                    : `Detected custom Mod content (${modStats.unknownSpeciesIds.length} species · ${modStats.unknownPassiveIds.length} passives across ${modStats.modPalCount} Pals). Kept visible safely and skipped during vanilla breeding math.`
                }}
              </div>
            </n-tooltip>
            <span v-if="isMultiplayerSave" class="wb-muted tabular-nums" style="font-size: 11.5px;">
              {{ isZh ? `· 联机 ${save.players.length} 人 / ${save.guilds.length} 公会` : `· Co-op ${save.players.length} players / ${save.guilds.length} guilds` }}
            </span>
          </div>
          <div class="wb-muted" style="margin-top: 3px; font-size: 12.5px;">
            {{
              isZh
                ? `${displayPlayerNickname} · ${displayGuildName} · 已破塔 ${towerDefeatedCount}/${towerRecruitTotal} · 1.1 招募全通 ${completedQuestCount}/${gameData.questChains.length}`
                : `${displayPlayerNickname} · ${displayGuildName} · ${towerDefeatedCount}/${towerRecruitTotal} towers · ${completedQuestCount}/${gameData.questChains.length} quests`
            }}
          </div>
        </div>
      </div>
    </div>

    <!-- 4 列对称典藏数据卡（纯白主数字 + 右侧内凹暗玻璃徽位，绝不压百分比胶囊、宽屏不空洞） -->
    <div class="wb-kpi-grid">
      <div
        role="button"
        tabindex="0"
        class="wb-stat-card is-clickable"
        @click="emit('navigate', 'atlas')"
        @keydown.enter.prevent="emit('navigate', 'atlas')"
        @keydown.space.prevent="emit('navigate', 'atlas')"
      >
        <div class="wb-stat-head">
          <span class="wb-stat-label">{{ isZh ? '翠叶鼠雕像进度' : 'Lifmunk Effigies' }}</span>
          <span class="wb-stat-pct">{{ effigyPct }}%</span>
        </div>
        <div class="wb-stat-body">
          <div class="wb-stat-body-row">
            <div class="wb-stat-value">
              <span class="wb-stat-num">{{ matchedRelicCount }}</span>
              <span class="wb-stat-denom">/ {{ relicMarkers.length || 155 }}</span>
            </div>
            <div class="wb-stat-emblem" aria-hidden="true">
              <img :src="'./icons/map/lifmunk_effigy.webp'" alt="" decoding="sync" />
            </div>
          </div>
          <div class="wb-stat-track">
            <div class="wb-stat-fill" :style="{ width: `${Math.max(effigyPct, matchedRelicCount > 0 ? 3 : 0)}%` }" />
          </div>
        </div>
        <div class="wb-stat-foot">
          <span
            class="wb-stat-meta"
            :title="legacyRelicOffset > 0 ? (isZh ? `背包未花 ${player.relicPossessNum} 个；+${legacyRelicOffset} 条为大版本更新或洗点重置前保留的旧版雕像记录` : `${player.relicPossessNum} unspent; +${legacyRelicOffset} pre-reset legacy effigy records from earlier patches`) : ''"
          >
            {{ isZh ? `未花 ${player.relicPossessNum}` : `${player.relicPossessNum} free` }}<template v-if="legacyRelicOffset > 0"> · +{{ legacyRelicOffset }} {{ isZh ? '旧档' : 'legacy' }}</template>
          </span>
          <span class="wb-stat-action">{{ isZh ? '补漏' : 'Track' }} <ArrowUpRight :size="13" /></span>
        </div>
      </div>

      <div
        role="button"
        tabindex="0"
        class="wb-stat-card is-gold is-clickable"
        @click="emit('navigate', 'palbox', 'schematics')"
        @keydown.enter.prevent="emit('navigate', 'palbox', 'schematics')"
        @keydown.space.prevent="emit('navigate', 'palbox', 'schematics')"
      >
        <div class="wb-stat-head">
          <span class="wb-stat-label">{{ isZh ? '传奇 / 史诗设计图' : 'High-Tier Schematics' }}</span>
          <span class="wb-stat-pct">{{ schematicPct }}%</span>
        </div>
        <div class="wb-stat-body">
          <div class="wb-stat-body-row">
            <div class="wb-stat-value">
              <span class="wb-stat-num">{{ ownedSchematicCount }}</span>
              <span class="wb-stat-denom">/ {{ gameData.schematics.length }}</span>
            </div>
            <div class="wb-stat-emblem" aria-hidden="true">
              <img :src="'./icons/items/T_itemicon_Material_Blueprint.webp'" alt="" decoding="sync" />
            </div>
          </div>
          <div class="wb-stat-track">
            <div class="wb-stat-fill" :style="{ width: `${Math.max(schematicPct, ownedSchematicCount > 0 ? 3 : 0)}%` }" />
          </div>
        </div>
        <div class="wb-stat-foot">
          <span class="wb-stat-meta">{{ isZh ? `背包+公会箱 · 待刷 ${gameData.schematics.length - ownedSchematicCount} 张` : `Bag + Guild · ${gameData.schematics.length - ownedSchematicCount} missing` }}</span>
          <span class="wb-stat-action">{{ isZh ? '查缺口' : 'Check' }} <ArrowUpRight :size="13" /></span>
        </div>
      </div>

      <div
        role="button"
        tabindex="0"
        class="wb-stat-card is-clickable"
        @click="emit('navigate', 'breeding')"
        @keydown.enter.prevent="emit('navigate', 'breeding')"
        @keydown.space.prevent="emit('navigate', 'breeding')"
      >
        <div class="wb-stat-head">
          <span class="wb-stat-label">{{ isZh ? '帕鲁箱与备战' : 'Palbox & Prep' }}</span>
          <span class="wb-stat-pct">{{ isZh ? `${ownedUniqueSpeciesCount} 种` : `${ownedUniqueSpeciesCount} spp.` }}</span>
        </div>
        <div class="wb-stat-body">
          <div class="wb-stat-body-row">
            <div class="wb-stat-value">
              <span class="wb-stat-num">{{ save.pals.length }}</span>
              <span class="wb-stat-denom">{{ isZh ? '只持宠' : 'Pals' }}</span>
            </div>
            <div class="wb-stat-emblem" aria-hidden="true">
              <img :src="'./icons/ui/T_Icon_PalGlobalInport.webp'" alt="" decoding="sync" />
            </div>
          </div>
          <div class="wb-stat-track">
            <div class="wb-stat-fill" :style="{ width: `${Math.max(speciesCoveragePct, save.pals.length > 0 ? 4 : 0)}%` }" />
          </div>
        </div>
        <div class="wb-stat-foot">
          <span class="wb-stat-meta">
            {{
              isZh
                ? (globalBoxCount > 0 ? `全局箱 ${globalBoxCount} · 覆盖 ${speciesCoveragePct}%` : `图鉴覆盖率 ${speciesCoveragePct}%`)
                : (globalBoxCount > 0 ? `${globalBoxCount} global · ${speciesCoveragePct}% dex` : `${speciesCoveragePct}% Paldeck`)
            }}
          </span>
          <span class="wb-stat-action">{{ isZh ? '去配种' : 'Breed' }} <ArrowUpRight :size="13" /></span>
        </div>
      </div>

      <div
        role="button"
        tabindex="0"
        class="wb-stat-card is-gold is-clickable"
        @click="emit('navigate', 'base')"
        @keydown.enter.prevent="emit('navigate', 'base')"
        @keydown.space.prevent="emit('navigate', 'base')"
      >
        <div class="wb-stat-head">
          <span class="wb-stat-label">{{ isZh ? '公会据点检查' : 'Guild Bases' }}</span>
          <span class="wb-stat-pct">{{ isZh ? `在岗 ${guildWorkerTotal} 只` : `${guildWorkerTotal} active` }}</span>
        </div>
        <div class="wb-stat-body">
          <div class="wb-stat-body-row">
            <div class="wb-stat-value">
              <span class="wb-stat-num">{{ guildCamps.length }}</span>
              <span class="wb-stat-denom">{{ isZh ? '座据点' : 'bases' }}</span>
            </div>
            <div class="wb-stat-emblem" aria-hidden="true">
              <img :src="'./icons/map/base_camp.webp'" alt="" decoding="sync" />
            </div>
          </div>
          <div class="wb-stat-track">
            <div class="wb-stat-fill" :style="{ width: `${Math.max(guildWorkerUsagePct, guildWorkerTotal > 0 ? 6 : 0)}%` }" />
          </div>
        </div>
        <div class="wb-stat-foot">
          <span class="wb-stat-meta">{{ isZh ? `${displayGuildName} · 查产量与挂机` : `${displayGuildName} · Output & idle` }}</span>
          <span class="wb-stat-action">{{ isZh ? '查看' : 'Inspect' }} <ArrowUpRight :size="13" /></span>
        </div>
      </div>
    </div>

    <!-- 1.1 高塔招募与世界树主线进度（1 张全宽世界树主线卡 + 工整 4×2 塔主网格） -->
    <div class="wb-card">
      <div style="display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 14px; flex-wrap: wrap; gap: 8px;">
        <div style="display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap;">
          <strong style="font-size: 14.5px;">{{ isZh ? '1.1 高塔首领招募 & 世界树主线' : '1.1 Tower Boss Recruits & World Tree' }}</strong>
          <span class="wb-muted" style="font-size: 12px;">{{ isZh ? '完成委托可收编塔主入队并解锁服装' : 'Complete quests to recruit Tower Bosses & unlock outfits' }}</span>
        </div>
        <span class="wb-muted" style="font-size: 12px;">
          <template v-if="isZh">
            已破塔 <b class="tabular-nums" style="color: var(--wb-text);">{{ towerDefeatedCount }} / {{ towerRecruitTotal }}</b>
            · 支线全通 <b class="tabular-nums" style="color: var(--wb-text);">{{ completedQuestCount }} / {{ gameData.questChains.length }}</b>
          </template>
          <template v-else>
            Towers <b class="tabular-nums" style="color: var(--wb-text);">{{ towerDefeatedCount }} / {{ towerRecruitTotal }}</b>
            · Full Quests <b class="tabular-nums" style="color: var(--wb-text);">{{ completedQuestCount }} / {{ gameData.questChains.length }}</b>
          </template>
        </span>
      </div>

      <!-- 世界树主线独占一行横幅卡 -->
      <div
        v-if="worldTreeQuest"
        style="padding: 12px 14px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); border-left: 3px solid var(--wb-accent); margin-bottom: 12px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px;"
      >
        <div style="display: flex; align-items: center; gap: 11px;">
          <PalAvatar
            :species="speciesMap.get('WorldTreeDragon')"
            species-id="WorldTreeDragon"
            :size="40"
            :lang="lang"
          />
          <div>
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <span class="wb-pal-name-row">
                <PalElementIcons :elements="speciesMap.get('WorldTreeDragon')?.elements" :size="14" :lang="lang" />
                <strong style="font-size: 13.5px;">{{ lang === 'zh' ? worldTreeQuest.titleZh : worldTreeQuest.titleEn }}</strong>
              </span>
              <span
                style="display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; white-space: nowrap; flex-shrink: 0;"
                :style="{
                  color:
                    player.questProgress[worldTreeQuest.id]?.status === 'completed'
                      ? 'var(--wb-emerald)'
                      : player.questProgress[worldTreeQuest.id]?.status === 'in_progress'
                        ? 'var(--wb-gold)'
                        : 'var(--wb-muted)',
                }"
              >
                <span
                  class="wb-status-dot"
                  :class="
                    player.questProgress[worldTreeQuest.id]?.status === 'completed'
                      ? 'is-ok'
                      : player.questProgress[worldTreeQuest.id]?.status === 'in_progress'
                        ? 'is-warn'
                        : 'is-idle'
                  "
                />
                {{
                  player.questProgress[worldTreeQuest.id]?.status === 'completed'
                    ? (isZh ? '已完成' : 'Completed')
                    : player.questProgress[worldTreeQuest.id]?.status === 'in_progress'
                      ? (isZh ? '推进中' : 'In Progress')
                      : (isZh ? '未触发' : 'Not Started')
                }}
              </span>
            </div>
            <div class="wb-muted" style="font-size: 12px; margin-top: 2px;">{{ isZh ? worldTreeQuest.rewardSummaryZh : (worldTreeQuest.rewardSummaryEn || worldTreeQuest.rewardSummaryZh) }}</div>
          </div>
        </div>

        <div style="display: flex; flex-wrap: wrap; gap: 12px;">
          <div
            v-for="st in worldTreeQuest.steps"
            :key="st.stepId"
            style="display: inline-flex; align-items: center; gap: 5px; font-size: 12px;"
            :style="player.questProgress[worldTreeQuest.id]?.completedStepIds.includes(st.stepId) ? 'color: #a7f3d0;' : 'color: var(--wb-muted);'"
          >
            <CheckCircle2
              v-if="player.questProgress[worldTreeQuest.id]?.completedStepIds.includes(st.stepId)"
              :size="13"
              style="color: var(--wb-emerald);"
            />
            <Circle v-else :size="13" style="color: var(--wb-dim);" />
            <span>{{ isZh ? st.labelZh : (st.labelEn || st.labelZh) }}</span>
          </div>
        </div>
      </div>

      <!-- 8 位高塔首领工整 4×2 网格 -->
      <div class="wb-tower-grid">
        <div
          v-for="qc in towerQuests"
          :key="qc.id"
          style="padding: 11px 13px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); display: flex; flex-direction: column; gap: 9px;"
          :style="
            player.questProgress[qc.id]?.status === 'completed'
              ? 'border-color: rgba(52, 211, 153, 0.28); background: rgba(52, 211, 153, 0.04);'
              : player.questProgress[qc.id]?.status === 'in_progress'
                ? 'border-color: rgba(245, 185, 66, 0.25);'
                : ''
          "
        >
          <div style="display: flex; align-items: flex-start; gap: 9px;">
            <PalAvatar
              :species="speciesMap.get(QUEST_PARTNER_PAL[qc.id] ?? '')"
              :species-id="QUEST_PARTNER_PAL[qc.id] ?? 'Anubis'"
              :size="36"
              :lang="lang"
            />
            <div style="flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px;">
              <span class="wb-pal-name-row" style="align-items: center;">
                <PalElementIcons :elements="speciesMap.get(QUEST_PARTNER_PAL[qc.id] ?? '')?.elements" :size="13" :lang="lang" />
                <strong style="font-size: 12.5px; line-height: 1.3; word-break: keep-all;">
                  {{ shortTowerTitle(qc) }}
                </strong>
              </span>
              <span
                style="display: inline-flex; align-items: center; gap: 4px; font-size: 11px;"
                :style="{
                  color:
                    player.questProgress[qc.id]?.status === 'completed'
                      ? 'var(--wb-emerald)'
                      : player.questProgress[qc.id]?.status === 'in_progress'
                        ? 'var(--wb-gold)'
                        : 'var(--wb-muted)',
                }"
              >
                <span
                  class="wb-status-dot"
                  :class="
                    player.questProgress[qc.id]?.status === 'completed'
                      ? 'is-ok'
                      : player.questProgress[qc.id]?.status === 'in_progress'
                        ? 'is-warn'
                        : 'is-idle'
                  "
                />
                {{
                  player.questProgress[qc.id]?.status === 'completed'
                    ? (isZh ? '已完成' : 'Completed')
                    : player.questProgress[qc.id]?.status === 'in_progress'
                      ? (isZh ? '推进中' : 'In Progress')
                      : (isZh ? '未触发' : 'Not Started')
                }}
              </span>
            </div>
          </div>

          <div style="display: flex; flex-direction: column; gap: 4px; padding-top: 7px; border-top: 1px solid var(--wb-border);">
            <div
              v-for="st in qc.steps"
              :key="st.stepId"
              style="display: flex; align-items: center; gap: 6px; font-size: 11.5px;"
              :style="player.questProgress[qc.id]?.completedStepIds.includes(st.stepId) ? 'color: #a7f3d0;' : 'color: var(--wb-muted);'"
            >
              <CheckCircle2
                v-if="player.questProgress[qc.id]?.completedStepIds.includes(st.stepId)"
                :size="13"
                style="color: var(--wb-emerald); flex-shrink: 0;"
              />
              <Circle v-else :size="13" style="color: var(--wb-dim); flex-shrink: 0;" />
              <span>{{ isZh ? st.labelZh : (st.labelEn || st.labelZh) }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 12 捕经验缺口 -->
    <div class="wb-card">
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
        <strong style="font-size: 15px;">{{ isZh ? '临门一脚 · 差几只拿满 12 捕经验加成' : 'Near 12-Capture EXP Bonus' }}</strong>
        <span class="wb-muted">{{ isZh ? `仅统计已抓 1–11 只 · 共 ${nearTwelveSpecies.length} 种` : `1–11 captures · ${nearTwelveSpecies.length} remaining` }}</span>
      </div>
      <div v-if="nearTwelveSpecies.length === 0" class="wb-muted">{{ isZh ? '当前可见图鉴均已抓满 12 只或尚未开抓。' : 'All visible species have hit 12 captures or none captured yet.' }}</div>
      <div v-else class="wb-grid-6">
        <div
          v-for="item in nearTwelveSpecies.slice(0, 12)"
          :key="item.species.id"
          class="wb-card wb-card-interactive"
          role="button"
          tabindex="0"
          style="padding: 10px 12px; border-radius: 10px; display: flex; align-items: center; gap: 10px;"
          @click="emit('open-codex', item.species.id)"
          @keydown.enter.prevent="emit('open-codex', item.species.id)"
          @keydown.space.prevent="emit('open-codex', item.species.id)"
        >
          <PalAvatar :species="item.species" :species-id="item.species.id" :size="40" :lang="lang" />
          <div style="flex: 1; min-width: 0;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
              <span class="wb-pal-name-row" style="flex: 1; min-width: 0;">
                <PalElementIcons :elements="item.species.elements" :size="13" :lang="lang" />
                <strong style="font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">{{ lang === 'zh' ? item.species.nameZh : item.species.nameEn }}</strong>
              </span>
              <span class="tabular-nums" style="font-size: 12px; font-weight: 600; color: var(--wb-gold); flex-shrink: 0;">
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
            <div style="margin-top: 4px; display: flex; justify-content: space-between; align-items: center; gap: 6px; font-size: 11.5px;">
              <span class="wb-muted" style="font-size: 11.5px;">{{ isZh ? `还差 ${12 - item.count} 只满额经验` : `${12 - item.count} left for bonus` }}</span>
              <span style="color: #5eead4; font-size: 11px; flex-shrink: 0;">{{ isZh ? '图鉴 ↗' : 'Codex ↗' }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
