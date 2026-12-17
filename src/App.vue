<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import {
  darkTheme,
  NAlert,
  NButton,
  NConfigProvider,
  NSelect,
  NSwitch,
  NTooltip,
  type GlobalThemeOverrides,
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

const themeOverrides: GlobalThemeOverrides = {
  common: {
    primaryColor: '#38bdf8',
    primaryColorHover: '#7dd3fc',
    primaryColorPressed: '#0284c7',
    infoColor: '#38bdf8',
    infoColorHover: '#7dd3fc',
    infoColorPressed: '#0284c7',
    successColor: '#34d399',
    warningColor: '#f5b942',
    errorColor: '#fb7185',
    bodyColor: '#070b12',
    cardColor: '#0e1522',
    modalColor: '#0e1522',
    popoverColor: '#131d2f',
    inputColor: '#0b1220',
    borderColor: 'rgba(148, 163, 184, 0.16)',
    borderRadius: '10px',
  },
  Button: {
    borderRadiusSmall: '8px',
    borderRadiusMedium: '9px',
    fontWeight: '500',
  },
  Tag: {
    borderRadius: '6px',
  },
};

const activeTab = ref<WorkbenchTab>('overview');
const backTabStack = ref<WorkbenchTab[]>([]);
const highlightedPalId = ref<string | undefined>(undefined);

const lang = ref<'zh' | 'en'>('zh');
const techFilterEnabled = ref(false);
const gameData = ref<GameDataBundle>(DEMO_GAME_DATA);
const dataSourceLoaded = ref(false);
const currentSave = ref<ParsedSaveContract>(DEMO_SAVE_SNAPSHOT);
const selectedPlayerUid = ref(DEMO_SAVE_SNAPSHOT.defaultPlayerUid);
const fileInputRef = ref<HTMLInputElement | null>(null);
const draggingOver = ref(false);
const pendingBundle = ref<SaveInputFileBundle>({ playerSavs: [] });
const uploadHint = ref<string | null>(null);

onMounted(async () => {
  try {
    const resp = await fetch('./data/game/game_data.json');
    if (resp.ok) {
      const realBundle = (await resp.json()) as GameDataBundle;
      gameData.value = realBundle;
      dataSourceLoaded.value = true;
    }
  } catch {
    // 离线 file:// 回退内置示范数据
  }
});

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
    label: `Lv.${p.level} · ${p.nickname.replace(/（Lv\.\d+）/g, '').trim()}`,
    value: p.playerUid,
  }))
);

const coreNavItems = computed(() => [
  { id: 'overview' as WorkbenchTab, labelZh: '牧场总览', labelEn: 'Overview', icon: LayoutDashboard, badge: undefined },
  {
    id: 'breeding' as WorkbenchTab,
    labelZh: '配种与「霸」体检',
    labelEn: 'Breeding & Supreme',
    icon: GitFork,
    badge: `${gameData.value.uniqueCombos.length}`,
  },
  {
    id: 'base' as WorkbenchTab,
    labelZh: '据点红灯体检',
    labelEn: 'Base Audit',
    icon: Factory,
    badge: `${currentSave.value.baseCamps.length}`,
  },
]);

const atlasNavItems = computed(() => [
  {
    id: 'atlas' as WorkbenchTab,
    labelZh: '全岛收集雷达',
    labelEn: 'Atlas Radar',
    icon: Compass,
    badge: `${gameData.value.markers.length}`,
  },
  {
    id: 'palbox' as WorkbenchTab,
    labelZh: '全库与设计图查漏',
    labelEn: 'Palbox & Schematics',
    icon: Database,
    badge: `${gameData.value.schematics.length}`,
  },
]);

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
  uploadHint.value = `已识别本地存档组件（待接入 Rust WASM 解码器）：Level=${Boolean(next.levelSav)} · Players=${next.playerSavs.length} · GlobalPal=${Boolean(next.globalPalStorageSav)} · WorldOption=${Boolean(next.worldOptionSav)}。`;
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
    uploadHint.value = `已递归捕获 ${detectedNames.length} 个 .sav 文件（待接入 Rust WASM 解析）。`;
  }
}
</script>

<template>
  <n-config-provider :theme="darkTheme" :theme-overrides="themeOverrides">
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

      <!-- 单行 SaaS 指挥顶栏 -->
      <header class="wb-topbar">
        <div class="wb-brand">
          <div class="wb-brand-mark">
            <img
              :src="'./brand/logo.webp'"
              alt="帕洛斯图志"
              decoding="sync"
              style="width: 100%; height: 100%; object-fit: cover; display: block;"
            />
          </div>
          <div style="display: flex; align-items: baseline; gap: 8px; white-space: nowrap;">
            <strong style="font-size: 15.5px; letter-spacing: -0.01em; color: #f8fafc;">《帕洛斯图志》</strong>
            <span class="wb-muted wb-brand-ver" style="font-size: 11.5px;">v1.1 工作台</span>
          </div>
          <span
            class="wb-pill-stat wb-readonly-badge"
            style="border-color: rgba(52,211,153,0.3); color: #6ee7b7; background: rgba(16,185,129,0.08);"
          >
            <ShieldCheck :size="13" />
            本地只读不改档
          </span>
        </div>

        <div class="wb-topbar-actions">
          <n-tooltip trigger="hover" placement="bottom">
            <template #trigger>
              <div class="wb-save-pills">
                <span class="wb-save-pill" :class="currentSave.worldMeta.loadedParts.hasLevelSav ? 'is-ok' : ''">
                  {{ currentSave.worldMeta.loadedParts.hasLevelSav ? '✓' : '+' }} 主档
                </span>
                <span class="wb-save-pill" :class="currentSave.worldMeta.loadedParts.hasPlayerSav ? 'is-ok' : 'is-miss'">
                  {{ currentSave.worldMeta.loadedParts.hasPlayerSav ? '✓' : '!' }} 个人
                </span>
                <span class="wb-save-pill" :class="currentSave.worldMeta.loadedParts.hasGlobalPalStorage ? 'is-ok' : ''">
                  {{ currentSave.worldMeta.loadedParts.hasGlobalPalStorage ? '✓' : '+' }} 全局箱
                </span>
                <span class="wb-save-pill" :class="currentSave.worldMeta.loadedParts.hasWorldOptionSav ? 'is-ok' : ''">
                  {{ currentSave.worldMeta.loadedParts.hasWorldOptionSav ? '✓' : '+' }} 规则
                </span>
              </div>
            </template>
            已载入存档组件：主世界档 (Level.sav) · 个人存档 · 跨世界全局箱 · 世界参数
          </n-tooltip>

          <n-select
            v-if="playerOptions.length > 0"
            v-model:value="selectedPlayerUid"
            size="small"
            style="width: 176px;"
            :options="playerOptions"
          />

          <n-tooltip trigger="hover" placement="bottom">
            <template #trigger>
              <label
                style="display: inline-flex; align-items: center; gap: 6px; padding: 0 2px; cursor: pointer; user-select: none;"
                @click="techFilterEnabled = !techFilterEnabled"
              >
                <n-switch :value="techFilterEnabled" size="small" @update:value="(v) => (techFilterEnabled = v)" @click.stop />
                <span class="wb-muted" style="white-space: nowrap;">按等级过滤</span>
              </label>
            </template>
            仅显示当前角色等级可解锁的图鉴与配种目标
          </n-tooltip>

          <n-button key="pick-save-btn" size="small" type="info" @click="triggerFileSelect">
            <template #icon><Upload :size="14" /></template>
            导入存档
          </n-button>
        </div>
      </header>

      <div class="wb-body">
        <aside class="wb-rail">
          <div style="display: flex; flex-direction: column; gap: 14px;">
            <div>
              <div class="wb-rail-group-title">存档诊断与配种</div>
              <div style="display: flex; flex-direction: column; gap: 4px;">
                <button
                  v-for="item in coreNavItems"
                  :key="item.id"
                  type="button"
                  class="wb-nav-btn"
                  :class="{ 'is-active': activeTab === item.id }"
                  @click="switchTab(item.id)"
                >
                  <span style="display: inline-flex; align-items: center; gap: 9px;">
                    <component :is="item.icon" :size="16" />
                    <span>{{ lang === 'zh' ? item.labelZh : item.labelEn }}</span>
                  </span>
                  <span v-if="item.badge" class="wb-nav-badge">{{ item.badge }}</span>
                </button>
              </div>
            </div>

            <div>
              <div class="wb-rail-group-title">群岛雷达与资产库</div>
              <div style="display: flex; flex-direction: column; gap: 4px;">
                <button
                  v-for="item in atlasNavItems"
                  :key="item.id"
                  type="button"
                  class="wb-nav-btn"
                  :class="{ 'is-active': activeTab === item.id }"
                  @click="switchTab(item.id)"
                >
                  <span style="display: inline-flex; align-items: center; gap: 9px;">
                    <component :is="item.icon" :size="16" />
                    <span>{{ lang === 'zh' ? item.labelZh : item.labelEn }}</span>
                  </span>
                  <span v-if="item.badge" class="wb-nav-badge">{{ item.badge }}</span>
                </button>
              </div>
            </div>
          </div>

          <!-- 左侧底部数据版本与当前状态锚定卡 -->
          <div class="wb-rail-footer">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <span style="font-size: 12px; font-weight: 600; color: #e2e8f0;">
                {{ dataSourceLoaded ? '1.1.0 实机数据库' : '离线示范库' }}
              </span>
              <span style="font-size: 10.5px; color: #34d399;">● 就绪</span>
            </div>
            <div class="wb-muted" style="font-size: 11.5px; line-height: 1.55;">
              <div>• 帕鲁图鉴：{{ gameData.species.length }} 种</div>
              <div>• 传奇/史诗图纸：{{ gameData.schematics.length }} 张</div>
              <div>• 示范存档预览中（支持直拖）</div>
            </div>
          </div>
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
