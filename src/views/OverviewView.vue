<script setup lang="ts">
import { computed } from 'vue';
import { NAlert, NButton, NCard, NProgress, NTag, NSpace } from 'naive-ui';
import type { GameDataBundle } from '@/contracts/game-data';
import type { GuildSummary, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import PalAvatar from '@/components/PalAvatar.vue';

export type WorkbenchTab = 'overview' | 'breeding' | 'base' | 'atlas' | 'palbox';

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
}>();

const relicMarkers = computed(() => props.gameData.markers.filter((m) => m.type === 'lifmunk_effigy'));
const collectedRelicCount = computed(
  () => relicMarkers.value.filter((m) => m.guid && props.player.obtainedRelicGuids.includes(m.guid)).length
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
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <n-alert
      v-if="!save.worldMeta.loadedParts.hasPlayerSav"
      type="error"
      :bordered="false"
    >
      <strong>未检测到玩家个人存档（Players/*.sav）：</strong>
      翠叶鼠雕像、12 捕计数、传送点与 1.1 塔主招募进度存在个人存档中。请直接拖入整个世界目录或补拖 <code>Players/*.sav</code>，工作台不会静音显示为 0。
    </n-alert>

    <n-alert type="info" :bordered="false" style="background: rgba(56, 189, 248, 0.08);">
      <strong>100% 本地只读工作台：</strong>
      世界 <b>{{ save.worldMeta.worldName }}</b>（第 {{ save.worldMeta.inGameDay }} 天 · 据点工人上限
      {{ save.worldMeta.baseCampWorkerMaxNum ?? '默认 15' }} · 解析 {{ save.worldMeta.parseDurationMs }} ms）·
      地面掉落物 {{ save.health.dynamicDroppedItemCount }} 件 / 幽灵实体 {{ save.health.orphanPalCount }} 只。
    </n-alert>

    <div class="wb-kpi-grid">
      <div class="wb-card">
        <div class="wb-muted">翠叶鼠雕像（背包未花：{{ player.relicPossessNum }}）</div>
        <div style="font-size: 26px; font-weight: 700; margin: 6px 0; color: var(--wb-emerald);">
          {{ collectedRelicCount }} / {{ relicMarkers.length }}
        </div>
        <n-progress
          type="line"
          :percentage="relicMarkers.length ? Math.round((collectedRelicCount / relicMarkers.length) * 100) : 0"
          :show-indicator="false"
          status="success"
        />
        <div style="margin-top: 10px;">
          <n-button size="small" secondary type="success" @click="emit('navigate', 'atlas')">
            按最近传送点补漏 ↗
          </n-button>
        </div>
      </div>

      <div class="wb-card">
        <div class="wb-muted">传奇 / 史诗设计图实档查漏</div>
        <div style="font-size: 26px; font-weight: 700; margin: 6px 0; color: var(--wb-gold);">
          {{ ownedSchematicCount }} / {{ gameData.schematics.length }}
        </div>
        <div class="wb-muted">已合并个人背包 + 公会据点箱子（ItemContainer）</div>
        <div style="margin-top: 10px;">
          <n-button size="small" secondary type="warning" @click="emit('navigate', 'palbox')">
            查看缺哪张图纸 ↗
          </n-button>
        </div>
      </div>

      <div class="wb-card">
        <div class="wb-muted">帕鲁全库与「霸」难度备战</div>
        <div style="font-size: 26px; font-weight: 700; margin: 6px 0; color: var(--wb-accent);">
          {{ save.pals.length }} 只
        </div>
        <div class="wb-muted">含跨世界全局箱 {{ globalBoxCount }} 只，支持觉醒/突变与配种计算</div>
        <div style="margin-top: 10px;">
          <n-space size="small">
            <n-button size="small" secondary type="info" @click="emit('navigate', 'breeding')">配种 &amp; 「霸」体检 ↗</n-button>
          </n-space>
        </div>
      </div>

      <div class="wb-card">
        <div class="wb-muted">所属公会据点体检</div>
        <div style="font-size: 26px; font-weight: 700; margin: 6px 0; color: #c084fc;">
          {{ guildCamps.length }} 个据点
        </div>
        <div class="wb-muted">已按 {{ guild?.guildName ?? '当前公会' }} 隔离他人据点</div>
        <div style="margin-top: 10px;">
          <n-button size="small" secondary @click="emit('navigate', 'base')">进入红灯体检 ↗</n-button>
        </div>
      </div>
    </div>

    <!-- 1.1 最吸睛新机制：塔主招募支线 & 世界树遗失的记忆 -->
    <n-card title="1.1 版本核心追踪 · 高塔首领招募 &amp; 世界树「遗失的记忆」" size="small" class="wb-card" :bordered="false">
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 12px;">
        <div
          v-for="qc in gameData.questChains"
          :key="qc.id"
          style="padding: 12px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);"
        >
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 6px;">
            <strong>{{ lang === 'zh' ? qc.titleZh : qc.titleEn }}</strong>
            <n-tag
              size="tiny"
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
                  ? '已收编/完成'
                  : player.questProgress[qc.id]?.status === 'in_progress'
                    ? '推进中'
                    : '未触发'
              }}
            </n-tag>
          </div>
          <div class="wb-muted" style="margin-bottom: 8px;">奖励：{{ qc.rewardSummaryZh }}</div>
          <div style="display: flex; flex-direction: column; gap: 4px;">
            <div v-for="st in qc.steps" :key="st.stepId" class="wb-muted" style="font-size: 12px;">
              {{ player.questProgress[qc.id]?.completedStepIds.includes(st.stepId) ? '✅' : '⬜' }}
              {{ st.labelZh }}
              <span style="opacity: 0.75;">（{{ st.hintZh }}）</span>
            </div>
          </div>
        </div>
      </div>
    </n-card>

    <n-card title="临门一脚：差几只拿满 12 捕经验加成" size="small" class="wb-card" :bordered="false">
      <div v-if="nearTwelveSpecies.length === 0" class="wb-muted">当前可见图鉴均已抓满 12 只或尚未开抓。</div>
      <div v-else style="display: flex; flex-wrap: wrap; gap: 10px;">
        <div
          v-for="item in nearTwelveSpecies"
          :key="item.species.id"
          style="padding: 8px 12px; border-radius: 8px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); min-width: 215px; display: flex; align-items: center; gap: 10px;"
        >
          <PalAvatar :species="item.species" :species-id="item.species.id" :size="38" />
          <div style="flex: 1; min-width: 0;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
              <strong>{{ lang === 'zh' ? item.species.nameZh : item.species.nameEn }}</strong>
              <n-tag size="tiny" :type="item.count >= 9 ? 'warning' : 'default'">
                {{ item.count }} / 12
              </n-tag>
            </div>
            <div class="wb-muted" style="margin-top: 3px;">还差 {{ 12 - item.count }} 只拿满额外经验</div>
          </div>
        </div>
      </div>
    </n-card>
  </div>
</template>
