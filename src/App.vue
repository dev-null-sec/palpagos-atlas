<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import {
  darkTheme,
  NAlert,
  NButton,
  NConfigProvider,
  NSelect,
  NSwitch,
  NTag,
} from 'naive-ui';
import {
  ArrowLeft,
  Compass,
  Database,
  Factory,
  GitFork,
  LayoutDashboard,
  ShieldCheck,
  Upload,
} from 'lucide-vue-next';
import { DEMO_GAME_DATA, DEMO_SAVE_SNAPSHOT } from '@/services/demo-data';
import { collectSaveBundleFromDataTransfer } from '@/services/workbench-engine';
import type { GameDataBundle } from '@/contracts/game-data';
import type { ParsedPalInstance, ParsedSaveContract } from '@/contracts/save-schema';
import type { SaveInputFileBundle } from '@/contracts/workers';
import OverviewView, { type WorkbenchTab } from '@/views/OverviewView.vue';
import BreedingLabView from '@/views/BreedingLabView.vue';
import BaseOpsView from '@/views/BaseOpsView.vue';
import AtlasRadarView from '@/views/AtlasRadarView.vue';
import PalboxProgressView from '@/views/PalboxProgressView.vue';

const activeTab = ref<WorkbenchTab>('overview');
const backTabStack = ref<WorkbenchTab[]>([]);
const highlightedPalId = ref<string | undefined>(undefined);

const lang = ref<'zh' | 'en'>('zh');
const techFilterEnabled = ref(false);
const gameData = ref<GameDataBundle>(DEMO_GAME_DATA);
const dataSourceLabel = ref('Demo 骨架');
const currentSave = ref<ParsedSaveContract>(DEMO_SAVE_SNAPSHOT);

onMounted(async () => {
  try {
    const resp = await fetch('./data/game/game_data.json');
    if (resp.ok) {
      const realBundle = (await resp.json()) as GameDataBundle;
      // 保留示范点位中的翠叶鼠/技能树/图纸点，合并真实 174 传送点
      const extraDemoMarkers = DEMO_GAME_DATA.markers.filter((m) => m.type !== 'fast_travel');
      realBundle.markers = [...realBundle.markers, ...extraDemoMarkers];
      gameData.value = realBundle;
      dataSourceLabel.value = `1.1.0 实机表 (${realBundle.species.length}帕鲁 / ${realBundle.schematics.length}图纸)`;
    }
  } catch {
    // 离线 file:// 场景回退内置 DEMO_GAME_DATA
  }
});
const selectedPlayerUid = ref(DEMO_SAVE_SNAPSHOT.defaultPlayerUid);
const fileInputRef = ref<HTMLInputElement | null>(null);
const draggingOver = ref(false);
const pendingBundle = ref<SaveInputFileBundle>({ playerSavs: [] });
const uploadHint = ref<string | null>(null);

const activePlayer = computed(
  () =>
    currentSave.value.players.find((p) => p.playerUid === selectedPlayerUid.value) ??
    currentSave.value.players[0]
);

const activeGuild = computed(() =>
  currentSave.value.guilds.find((g) => g.guildId === activePlayer.value?.guildId) ??
  currentSave.value.guilds[0]
);

const playerOptions = computed(() =>
  currentSave.value.players.map((p) => ({
    label: `${p.nickname} (Lv.${p.level})`,
    value: p.playerUid,
  }))
);

const navItems: Array<{ id: WorkbenchTab; labelZh: string; labelEn: string; icon: unknown }> = [
  { id: 'overview', labelZh: '牧场总览', labelEn: 'Overview', icon: LayoutDashboard },
  { id: 'breeding', labelZh: '配种与「霸」体检', labelEn: 'Breeding & Supreme', icon: GitFork },
  { id: 'base', labelZh: '据点红灯体检', labelEn: 'Base Audit', icon: Factory },
  { id: 'atlas', labelZh: '全岛收集雷达', labelEn: 'Atlas Radar', icon: Compass },
  { id: 'palbox', labelZh: '全库与设计图查漏', labelEn: 'Palbox & Schematics', icon: Database },
];

function switchTab(next: WorkbenchTab, pushBack = false) {
  if (pushBack && activeTab.value !== next) {
    backTabStack.value = [...backTabStack.value, activeTab.value];
  } else if (!pushBack) {
    backTabStack.value = [];
    highlightedPalId.value = undefined;
  }
  activeTab.value = next;
}

function goBack() {
  const prev = backTabStack.value[backTabStack.value.length - 1];
  if (!prev) return;
  backTabStack.value = backTabStack.value.slice(0, -1);
  highlightedPalId.value = undefined;
  activeTab.value = prev;
}

function handleLocatePal(pal: ParsedPalInstance) {
  highlightedPalId.value = pal.instanceId;
  switchTab('palbox', true);
}

function triggerFileSelect() {
  fileInputRef.value?.click();
}

function mergePickedFiles(files: FileList) {
  const next: SaveInputFileBundle = {
    levelSav: pendingBundle.value.levelSav,
    levelMetaSav: pendingBundle.value.levelMetaSav,
    worldOptionSav: pendingBundle.value.worldOptionSav,
    playerSavs: [...pendingBundle.value.playerSavs],
    globalPalStorageSav: pendingBundle.value.globalPalStorageSav,
  };
  for (const f of Array.from(files)) {
    const low = f.name.toLowerCase();
    if (low === 'level.sav') next.levelSav = f;
    else if (low === 'levelmeta.sav') next.levelMetaSav = f;
    else if (low === 'worldoption.sav') next.worldOptionSav = f;
    else if (low === 'globalpalstorage.sav') next.globalPalStorageSav = f;
    else if (/^[0-9a-f]{32}\.sav$/i.test(f.name)) {
      const idx = next.playerSavs.findIndex((p) => p.fileName === f.name);
      if (idx >= 0) next.playerSavs[idx] = { fileName: f.name, bytes: f };
      else next.playerSavs.push({ fileName: f.name, bytes: f });
    }
  }
  pendingBundle.value = next;
  uploadHint.value = `已累积识别存档组件（待接入 Rust WASM 解码器）：Level=${Boolean(next.levelSav)} / Players=${next.playerSavs.length} / GlobalPal=${Boolean(next.globalPalStorageSav)} / WorldOption=${Boolean(next.worldOptionSav)}。`;
}

function onFilePicked(e: Event) {
  const input = e.target as HTMLInputElement;
  if (!input.files || input.files.length === 0) return;
  mergePickedFiles(input.files);
  input.value = '';
}

async function onGlobalDrop(e: DragEvent) {
  draggingOver.value = false;
  if (!e.dataTransfer) return;
  const { bundle, detectedNames } = await collectSaveBundleFromDataTransfer(e.dataTransfer, pendingBundle.value);
  pendingBundle.value = bundle;
  if (detectedNames.length > 0) {
    uploadHint.value = `已通过文件夹/多文件拖放捕获 ${detectedNames.length} 个 .sav 文件（待接入 Rust WASM 解析）。`;
  }
}
</script>

<template>
  <n-config-provider :theme="darkTheme">
    <div
      class="wb-shell"
      @dragover.prevent="draggingOver = true"
      @dragleave.self="draggingOver = false"
      @drop.prevent="onGlobalDrop"
    >
      <input
        ref="fileInputRef"
        type="file"
        accept=".sav"
        multiple
        style="display: none;"
        @change="onFilePicked"
      />

      <header class="wb-topbar">
        <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
          <strong style="font-size: 15px; letter-spacing: 0.2px;">
            {{ lang === 'zh' ? '《帕洛斯图志》' : 'Palpagos Atlas' }}
          </strong>
          <n-tag size="small" type="success" :bordered="false">
            <template #icon><ShieldCheck :size="14" /></template>
            {{ lang === 'zh' ? '100% 本地只读' : 'Read-Only Local' }}
          </n-tag>
          <n-tag size="tiny" type="info" :bordered="false">{{ dataSourceLabel }}</n-tag>

          <!-- 4 份离散存档文件状态胶囊 -->
          <n-tag size="tiny" :type="currentSave.worldMeta.loadedParts.hasLevelSav ? 'info' : 'default'">
            {{ currentSave.worldMeta.loadedParts.hasLevelSav ? '✓' : '+' }} Level.sav
          </n-tag>
          <n-tag size="tiny" :type="currentSave.worldMeta.loadedParts.hasPlayerSav ? 'info' : 'error'">
            {{ currentSave.worldMeta.loadedParts.hasPlayerSav ? '✓' : '!' }} 玩家存档
          </n-tag>
          <n-tag size="tiny" :type="currentSave.worldMeta.loadedParts.hasGlobalPalStorage ? 'success' : 'default'">
            {{ currentSave.worldMeta.loadedParts.hasGlobalPalStorage ? '✓' : '+' }} 全局箱
          </n-tag>
          <n-tag size="tiny" :type="currentSave.worldMeta.loadedParts.hasWorldOptionSav ? 'success' : 'default'">
            {{ currentSave.worldMeta.loadedParts.hasWorldOptionSav ? '✓' : '+' }} WorldOption
          </n-tag>
        </div>

        <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
          <n-button key="pick-save-btn" size="small" type="info" secondary @click="triggerFileSelect">
            <template #icon><Upload :size="14" /></template>
            {{ lang === 'zh' ? '拖入世界目录 / 选 .sav' : 'Drop World Folder / .sav' }}
          </n-button>

          <n-select
            v-if="playerOptions.length > 0"
            v-model:value="selectedPlayerUid"
            size="small"
            style="width: 195px;"
            :options="playerOptions"
          />

          <div style="display: flex; align-items: center; gap: 6px;">
            <n-switch v-model:value="techFilterEnabled" size="small" />
            <span class="wb-muted">{{ lang === 'zh' ? '按当前等级过滤' : 'Level Filter' }}</span>
          </div>

          <n-button
            key="lang-toggle"
            size="small"
            quaternary
            @click="lang = lang === 'zh' ? 'en' : 'zh'"
          >
            {{ lang === 'zh' ? 'EN' : '中文' }}
          </n-button>
        </div>
      </header>

      <div class="wb-body">
        <aside class="wb-rail">
          <button
            v-for="item in navItems"
            :key="item.id"
            type="button"
            class="wb-nav-btn"
            :class="{ 'is-active': activeTab === item.id }"
            @click="switchTab(item.id)"
          >
            <component :is="item.icon" :size="17" />
            <span>{{ lang === 'zh' ? item.labelZh : item.labelEn }}</span>
          </button>
        </aside>

        <main class="wb-main">
          <n-alert v-if="draggingOver" type="info" style="margin-bottom: 14px;">
            松手即可自动递归识别整个世界存档目录（<code>Level.sav</code> + <code>Players/*.sav</code> + <code>WorldOption.sav</code>），也支持单独补拖上一级目录中的 <code>GlobalPalStorage.sav</code>。
          </n-alert>

          <div v-if="backTabStack.length > 0" style="margin-bottom: 12px;">
            <n-button size="small" secondary @click="goBack">
              <template #icon><ArrowLeft :size="14" /></template>
              返回上一页
            </n-button>
          </div>

          <n-alert
            v-if="uploadHint"
            type="info"
            closable
            style="margin-bottom: 14px;"
            @close="uploadHint = null"
          >
            {{ uploadHint }}
          </n-alert>

          <OverviewView
            v-if="activeTab === 'overview'"
            :save="currentSave"
            :player="activePlayer"
            :guild="activeGuild"
            :game-data="gameData"
            :tech-filter-enabled="techFilterEnabled"
            :lang="lang"
            @navigate="(tab) => switchTab(tab)"
          />
          <BreedingLabView
            v-else-if="activeTab === 'breeding'"
            :save="currentSave"
            :player="activePlayer"
            :game-data="gameData"
            :tech-filter-enabled="techFilterEnabled"
            :lang="lang"
            @locate-pal="handleLocatePal"
          />
          <BaseOpsView
            v-else-if="activeTab === 'base'"
            :save="currentSave"
            :guild="activeGuild"
            :game-data="gameData"
            :lang="lang"
          />
          <AtlasRadarView
            v-else-if="activeTab === 'atlas'"
            :save="currentSave"
            :player="activePlayer"
            :game-data="gameData"
            :lang="lang"
          />
          <PalboxProgressView
            v-else-if="activeTab === 'palbox'"
            :save="currentSave"
            :player="activePlayer"
            :guild="activeGuild"
            :game-data="gameData"
            :highlighted-pal-id="highlightedPalId"
            :lang="lang"
          />
        </main>
      </div>
    </div>
  </n-config-provider>
</template>
