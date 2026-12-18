<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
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
  BookOpen,
  Compass,
  Database,
  Download,
  Factory,
  GitFork,
  Image as ImageIcon,
  LayoutDashboard,
  Radio,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-vue-next';
import { DEMO_GAME_DATA, DEMO_SAVE_SNAPSHOT } from '@/services/demo-data';
import { collectSaveBundleFromDataTransfer } from '@/services/workbench-engine';
import {
  fetchBridgeSave,
  listBridgeWorlds,
  LocalBridgeWatcher,
  probeLocalBridge,
  type LocalBridgeWorldSummary,
} from '@/services/local-bridge-client';
import {
  mergeSaveBundles,
  normalizeParsedContract,
  wasmSaveParser,
  WasmSaveParseError,
} from '@/services/wasm-save-parser';
import type { GameDataBundle } from '@/contracts/game-data';
import type { ParsedPalInstance, ParsedSaveContract } from '@/contracts/save-schema';
import type { SaveInputFileBundle } from '@/contracts/workers';
import OverviewView, { type WorkbenchTab } from '@/views/OverviewView.vue';
import BreedingLabView from '@/views/BreedingLabView.vue';
import BaseOpsView from '@/views/BaseOpsView.vue';
import AtlasRadarView from '@/views/AtlasRadarView.vue';
import PalboxProgressView from '@/views/PalboxProgressView.vue';
import WikiCodexView from '@/views/WikiCodexView.vue';
import PosterExportModal from '@/components/PosterExportModal.vue';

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
  Tabs: {
    tabTextColorLine: '#8ea0ba',
    tabTextColorHoverLine: '#e2e8f0',
    tabTextColorActiveLine: '#7dd3fc',
    tabFontWeightActive: '600',
    barColor: '#38bdf8',
    tabBorderColor: 'rgba(148, 163, 184, 0.16)',
    colorSegment: 'rgba(10, 16, 28, 0.96)',
    tabColorSegment: 'rgba(56, 189, 248, 0.22)',
    tabTextColorSegment: '#8ea0ba',
    tabTextColorHoverSegment: '#e2e8f0',
    tabTextColorActiveSegment: '#f8fafc',
    tabBorderRadius: '9px',
  },
  Radio: {
    buttonColor: 'rgba(11, 18, 32, 0.88)',
    buttonColorActive: 'rgba(56, 189, 248, 0.22)',
    buttonTextColor: '#8ea0ba',
    buttonTextColorHover: '#e2e8f0',
    buttonTextColorActive: '#f0f9ff',
    buttonBorderColor: 'rgba(148, 163, 184, 0.18)',
    buttonBorderColorActive: 'rgba(56, 189, 248, 0.68)',
    buttonBoxShadowFocus: '0 0 0 2px rgba(56, 189, 248, 0.22)',
  },
  Card: {
    colorModal: '#0d1524',
    borderColor: 'rgba(148, 163, 184, 0.2)',
  },
};

const activeTab = ref<WorkbenchTab>('overview');
const backTabStack = ref<WorkbenchTab[]>([]);
const highlightedPalId = ref<string | undefined>(undefined);
const breedingPresetSpeciesId = ref<string | undefined>(undefined);
const atlasFocusMarkerGuid = ref<string | undefined>(undefined);
const showPosterModal = ref(false);

const lang = ref<'zh' | 'en'>('zh');
const isZh = computed(() => lang.value === 'zh');
const techFilterEnabled = ref(false);
const gameData = ref<GameDataBundle>(DEMO_GAME_DATA);
const dataSourceLoaded = ref(false);
const currentSave = ref<ParsedSaveContract>(DEMO_SAVE_SNAPSHOT);
const isRealSaveLoaded = ref(false);
const parsingSave = ref(false);
const selectedPlayerUid = ref(DEMO_SAVE_SNAPSHOT.defaultPlayerUid);
const fileInputRef = ref<HTMLInputElement | null>(null);
const draggingOver = ref(false);
const pendingBundle = ref<SaveInputFileBundle>({ playerSavs: [] });
const uploadHint = ref<string | null>(null);
const uploadHintType = ref<'info' | 'success' | 'warning' | 'error'>('info');
let parseSeq = 0;

// 本机只读微服（pal-save-cli serve）实时跟进状态
const bridgeConnected = ref(false);
const bridgeProbing = ref(false);
const bridgeAutoFollow = ref(true);
const bridgeWorlds = ref<LocalBridgeWorldSummary[]>([]);
const selectedBridgeWorldId = ref('');
const bridgeLastSyncLabel = ref('');
let bridgeWatcher: LocalBridgeWatcher | null = null;
let bridgeWorldSwitchSeq = 0;
let lastAppliedBridgeWorldId = '';

function formatSyncTime(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function applyParsedSaveContract(
  parsed: ParsedSaveContract,
  source: 'wasm' | 'bridge',
  bridgeWorldId = ''
) {
  const preserveContext =
    source === 'bridge' &&
    isRealSaveLoaded.value &&
    Boolean(bridgeWorldId) &&
    lastAppliedBridgeWorldId === bridgeWorldId;
  lastAppliedBridgeWorldId = source === 'bridge' ? bridgeWorldId : '';

  currentSave.value = parsed;
  isRealSaveLoaded.value = true;
  if (!preserveContext) {
    highlightedPalId.value = undefined;
    backTabStack.value = [];
  }
  const hasPrevPlayer =
    preserveContext && parsed.players.some((p) => p.playerUid === selectedPlayerUid.value);
  if (!hasPrevPlayer) {
    selectedPlayerUid.value =
      parsed.defaultPlayerUid || parsed.players[0]?.playerUid || DEMO_SAVE_SNAPSHOT.defaultPlayerUid;
  }

  const parts = parsed.worldMeta.loadedParts;
  const warnSuffix =
    parsed.warnings.length > 0
      ? `；另有 ${parsed.warnings.length} 条可恢复提示（${parsed.warnings[0].message}）`
      : '';
  const sourceLabel = source === 'bridge' ? '本机自动跟进' : '本地只读解析';

  if (parts.hasLevelSav && !parts.hasPlayerSav) {
    uploadHintType.value = 'warning';
    uploadHint.value = `${sourceLabel}「${parsed.worldMeta.worldName}」主档（${parsed.pals.length} 只帕鲁 · ${parsed.baseCamps.length} 座据点 · 耗时 ${parsed.worldMeta.parseDurationMs} ms），但尚未载入 Players/*.sav，可继续补拖 Players 文件夹以补齐翠叶鼠/传送点/1.1 任务进度${warnSuffix}。`;
  } else if (parsed.warnings.length > 0) {
    uploadHintType.value = 'warning';
    uploadHint.value = `已通过${sourceLabel}载入「${parsed.worldMeta.worldName}」：${parsed.pals.length} 只帕鲁 · ${parsed.baseCamps.length} 座据点 · ${parsed.guilds.length} 个公会（${parsed.worldMeta.compression}，耗时 ${parsed.worldMeta.parseDurationMs} ms）${warnSuffix}。`;
  } else if (source === 'wasm' || !preserveContext) {
    uploadHintType.value = 'success';
    uploadHint.value = `已通过${sourceLabel}载入「${parsed.worldMeta.worldName}」：${parsed.pals.length} 只帕鲁 · ${parsed.baseCamps.length} 座据点 · ${parsed.guilds.length} 个公会（${parsed.worldMeta.compression}，耗时 ${parsed.worldMeta.parseDurationMs} ms）。`;
  }
}

async function initOrRefreshBridge(manualProbe = false) {
  bridgeProbing.value = true;
  try {
    const health = await probeLocalBridge();
    if (!health) {
      bridgeConnected.value = false;
      bridgeWatcher?.stop();
      bridgeWatcher = null;
      if (manualProbe) {
        uploadHintType.value = 'info';
        uploadHint.value =
          '未检测到本机只读服务（127.0.0.1:17865）。直接双击 palpagos-atlas.exe（或运行 cargo run -p pal-save-cli -- serve）即可开启自动跟进；未启动时仍可直接拖放世界目录。';
      }
      return;
    }

    bridgeConnected.value = true;
    const list = await listBridgeWorlds();
    bridgeWorlds.value = list.worlds;
    const targetWorldId =
      list.worlds.find((w) => w.worldId === selectedBridgeWorldId.value)?.worldId ??
      list.defaultWorldId ??
      list.worlds[0]?.worldId ??
      '';
    selectedBridgeWorldId.value = targetWorldId;

    if (!bridgeWatcher) {
      bridgeWatcher = new LocalBridgeWatcher({
        worldId: targetWorldId || undefined,
        intervalMs: 4000,
        getSpeciesList: () => gameData.value.species,
        onSaveUpdate: ({ worldId, contract }) => {
          if (worldId) selectedBridgeWorldId.value = worldId;
          bridgeLastSyncLabel.value = formatSyncTime();
          applyParsedSaveContract(contract, 'bridge', worldId || selectedBridgeWorldId.value);
        },
        onStatusChange: (connected) => {
          bridgeConnected.value = connected;
        },
      });
    } else if (targetWorldId) {
      bridgeWatcher.setWorldId(targetWorldId);
    }

    if (bridgeAutoFollow.value) {
      bridgeWatcher.start();
    } else if (manualProbe) {
      await refreshBridgeNow();
    }
  } catch (err) {
    if (manualProbe) {
      uploadHintType.value = 'warning';
      uploadHint.value = `连接本机跟进服务失败：${err instanceof Error ? err.message : String(err)}`;
    }
  } finally {
    bridgeProbing.value = false;
  }
}

async function refreshBridgeNow() {
  if (!bridgeConnected.value) {
    await initOrRefreshBridge(true);
    return;
  }
  bridgeProbing.value = true;
  try {
    const list = await listBridgeWorlds();
    bridgeWorlds.value = list.worlds;
    const wid = selectedBridgeWorldId.value || list.defaultWorldId || list.worlds[0]?.worldId || '';
    if (wid) selectedBridgeWorldId.value = wid;
    const res = await fetchBridgeSave({
      worldId: wid || undefined,
      speciesList: gameData.value.species,
    });
    if (res.status === 'modified') {
      bridgeLastSyncLabel.value = formatSyncTime();
      applyParsedSaveContract(res.contract, 'bridge', res.worldId || wid);
    }
  } catch (err) {
    uploadHintType.value = 'warning';
    uploadHint.value = `手动刷新本机存档失败：${err instanceof Error ? err.message : String(err)}`;
  } finally {
    bridgeProbing.value = false;
  }
}

async function onBridgeWorldChange(worldId: string) {
  selectedBridgeWorldId.value = worldId;
  const seq = ++bridgeWorldSwitchSeq;
  if (bridgeWatcher && bridgeAutoFollow.value) {
    bridgeWatcher.setWorldId(worldId);
    return;
  }
  bridgeProbing.value = true;
  try {
    const res = await fetchBridgeSave({
      worldId,
      speciesList: gameData.value.species,
    });
    if (seq === bridgeWorldSwitchSeq && res.status === 'modified') {
      bridgeLastSyncLabel.value = formatSyncTime();
      applyParsedSaveContract(res.contract, 'bridge', res.worldId || worldId);
    }
  } catch (err) {
    if (seq === bridgeWorldSwitchSeq) {
      uploadHintType.value = 'warning';
      uploadHint.value = `切换本机世界失败：${err instanceof Error ? err.message : String(err)}`;
    }
  } finally {
    if (seq === bridgeWorldSwitchSeq) {
      bridgeProbing.value = false;
    }
  }
}

function onBridgeAutoFollowChange(enabled: boolean) {
  bridgeAutoFollow.value = enabled;
  if (enabled) {
    if (bridgeWatcher && bridgeConnected.value) {
      bridgeWatcher.start();
    } else {
      void initOrRefreshBridge(true);
    }
  } else {
    bridgeWatcher?.stop();
  }
}

const bridgeWorldOptions = computed(() =>
  bridgeWorlds.value.map((w) => ({
    label: `${w.worldName} (第${w.inGameDay}天 · Lv.${w.hostPlayerLevel})`,
    value: w.worldId,
  }))
);

onMounted(async () => {
  try {
    const resp = await fetch('./data/game/game_data.json');
    if (resp.ok) {
      const realBundle = (await resp.json()) as GameDataBundle;
      gameData.value = realBundle;
      dataSourceLoaded.value = true;
      if (isRealSaveLoaded.value) {
        currentSave.value = normalizeParsedContract({ ...currentSave.value }, realBundle.species);
      }
    }
  } catch {
    // 离线 file:// 回退内置示范数据
  }
  void initOrRefreshBridge(false);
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
    labelZh: '配种与「霸」',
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
    labelZh: '全库与设计图',
    labelEn: 'Palbox & Schematics',
    icon: Database,
    badge: `${gameData.value.schematics.length}`,
  },
  {
    id: 'codex' as WorkbenchTab,
    labelZh: '帕鲁百科图鉴',
    labelEn: 'Wiki & Codex',
    icon: BookOpen,
    badge: `${gameData.value.species.length}`,
  },
]);

function switchTab(next: WorkbenchTab, pushBack = false) {
  if (pushBack && activeTab.value !== next) {
    backTabStack.value = [...backTabStack.value, activeTab.value];
  } else if (!pushBack) {
    backTabStack.value = [];
    highlightedPalId.value = undefined;
    atlasFocusMarkerGuid.value = undefined;
  }
  activeTab.value = next;
  if (typeof window !== 'undefined' && window.innerWidth <= 900) {
    void nextTick(() => {
      document.querySelector('.wb-rail .wb-nav-btn.is-active')?.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    });
  }
}

function goBack() {
  const prev = backTabStack.value[backTabStack.value.length - 1];
  if (!prev) return;
  backTabStack.value = backTabStack.value.slice(0, -1);
  highlightedPalId.value = undefined;
  atlasFocusMarkerGuid.value = undefined;
  activeTab.value = prev;
}

function handleLocatePal(pal: ParsedPalInstance) {
  highlightedPalId.value = pal.instanceId;
  switchTab('palbox', true);
}

function handleCodexBreedTarget(speciesId: string) {
  breedingPresetSpeciesId.value = speciesId;
  switchTab('breeding', true);
}

const loadedPartsCount = computed(() => {
  const lp = currentSave.value.worldMeta.loadedParts;
  return Number(lp.hasLevelSav) + Number(lp.hasPlayerSav) + Number(lp.hasGlobalPalStorage) + Number(lp.hasWorldOptionSav);
});

function exportSanitizedDiagnostic() {
  const s = currentSave.value;
  const payload = {
    tool: 'Palpagos Atlas',
    exportedAt: new Date().toISOString(),
    schemaVersion: s.schemaVersion,
    gameDataSpeciesCount: gameData.value.species.length,
    worldMeta: {
      inGameDay: s.worldMeta.inGameDay,
      hostPlayerLevel: s.worldMeta.hostPlayerLevel,
      compression: s.worldMeta.compression,
      uncompressedBytes: s.worldMeta.uncompressedBytes,
      parseDurationMs: s.worldMeta.parseDurationMs,
      baseCampWorkerMaxNum: s.worldMeta.baseCampWorkerMaxNum,
      loadedParts: s.worldMeta.loadedParts,
    },
    counts: {
      players: s.players.length,
      guilds: s.guilds.length,
      pals: s.pals.length,
      baseCamps: s.baseCamps.length,
      awakenedPals: s.pals.filter((p) => p.awakeningTier > 0).length,
      mutatedPals: s.pals.filter((p) => p.isMutated).length,
    },
    health: s.health,
    warnings: s.warnings,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'palpagos-diagnostic-sanitized.json';
  a.click();
  URL.revokeObjectURL(url);
}

function handleCodexLocateBoss(speciesId: string) {
  const bossMarker = gameData.value.markers.find(
    (m) => m.type === 'field_boss' && m.speciesId?.toLowerCase() === speciesId.toLowerCase()
  );
  if (bossMarker?.guid) {
    atlasFocusMarkerGuid.value = bossMarker.guid;
  }
  switchTab('atlas', true);
}

function triggerFileSelect() {
  fileInputRef.value?.click();
}

async function parsePendingBundle(bundle: SaveInputFileBundle) {
  const hasAny =
    Boolean(bundle.levelSav) ||
    Boolean(bundle.levelMetaSav) ||
    Boolean(bundle.worldOptionSav) ||
    Boolean(bundle.globalPalStorageSav) ||
    bundle.playerSavs.length > 0;
  if (!hasAny) return;

  // 手动拖入文件时自动暂停本机跟进，避免后台轮询覆盖玩家手选的存档
  bridgeAutoFollow.value = false;
  bridgeWatcher?.stop();

  const seq = ++parseSeq;
  parsingSave.value = true;
  uploadHintType.value = 'info';
  uploadHint.value = '正在本地只读解析存档（Web Worker + Rust WASM，不上传任何数据）…';

  try {
    const parsed = await wasmSaveParser.parseFromFiles(bundle, gameData.value.species);
    if (seq !== parseSeq) return;
    pendingBundle.value = bundle;
    applyParsedSaveContract(parsed, 'wasm');
  } catch (err) {
    if (seq !== parseSeq) return;
    if (err instanceof WasmSaveParseError && err.code === 'WASM_NOT_BUILT') {
      uploadHintType.value = 'warning';
      uploadHint.value = `已捕获本地 .sav 文件，但浏览器 WASM 解码内核尚未构建；本地开发请先运行 npm run build:wasm（在线版随 CI 自动构建）。`;
    } else {
      uploadHintType.value = 'error';
      uploadHint.value = `存档解析失败：${err instanceof Error ? err.message : String(err)}`;
    }
  } finally {
    if (seq === parseSeq) {
      parsingSave.value = false;
    }
  }
}

function resetToDemoSave() {
  parseSeq++;
  lastAppliedBridgeWorldId = '';
  bridgeAutoFollow.value = false;
  bridgeWatcher?.stop();
  pendingBundle.value = { playerSavs: [] };
  currentSave.value = DEMO_SAVE_SNAPSHOT;
  selectedPlayerUid.value = DEMO_SAVE_SNAPSHOT.defaultPlayerUid;
  highlightedPalId.value = undefined;
  backTabStack.value = [];
  isRealSaveLoaded.value = false;
  parsingSave.value = false;
  uploadHintType.value = 'info';
  uploadHint.value = '已切回 1.1 示范存档，可直接拖入新的世界存档文件夹（或开启本机自动跟进）重新分析。';
}

function mergePickedFiles(files: FileList) {
  const incoming: SaveInputFileBundle = { playerSavs: [] };
  let matchedCount = 0;
  for (const f of Array.from(files)) {
    const low = f.name.toLowerCase();
    if (low === 'level.sav') {
      incoming.levelSav = f;
      matchedCount++;
    } else if (low === 'levelmeta.sav') {
      incoming.levelMetaSav = f;
      matchedCount++;
    } else if (low === 'worldoption.sav') {
      incoming.worldOptionSav = f;
      matchedCount++;
    } else if (low === 'globalpalstorage.sav') {
      incoming.globalPalStorageSav = f;
      matchedCount++;
    } else if (/^[0-9a-f]{32}\.sav$/i.test(f.name)) {
      const idx = incoming.playerSavs.findIndex(
        (p) => p.fileName.toLowerCase() === f.name.toLowerCase()
      );
      if (idx >= 0) incoming.playerSavs[idx] = { fileName: f.name, bytes: f };
      else incoming.playerSavs.push({ fileName: f.name, bytes: f });
      matchedCount++;
    }
  }
  if (matchedCount > 0) {
    const next = mergeSaveBundles(pendingBundle.value, incoming);
    void parsePendingBundle(next);
  } else {
    uploadHintType.value = 'warning';
    uploadHint.value = '未识别到有效的幻兽帕鲁 .sav 文件（支持 Level.sav、LevelMeta.sav、WorldOption.sav、Players/*.sav、GlobalPalStorage.sav）。';
  }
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
  const { bundle: incoming, detectedNames } = await collectSaveBundleFromDataTransfer(e.dataTransfer);
  if (detectedNames.length > 0) {
    const next = mergeSaveBundles(pendingBundle.value, incoming);
    void parsePendingBundle(next);
  } else {
    uploadHintType.value = 'warning';
    uploadHint.value = '拖入内容中未发现 .sav 存档文件，请直接拖入包含 Level.sav 的世界存档目录。';
  }
}

onBeforeUnmount(() => {
  bridgeWatcher?.stop();
  bridgeWatcher = null;
  wasmSaveParser.dispose();
});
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
            <strong style="font-size: 15.5px; letter-spacing: -0.01em; color: #f8fafc;">{{ isZh ? '《帕洛斯图志》' : 'Palpagos Atlas' }}</strong>
            <span class="wb-muted wb-brand-ver" style="font-size: 11.5px;">{{ isZh ? 'v1.1 工作台' : 'v1.1 Suite' }}</span>
          </div>
          <span
            class="wb-pill-stat wb-readonly-badge"
            style="border-color: rgba(52,211,153,0.3); color: #6ee7b7; background: rgba(16,185,129,0.08);"
          >
            <ShieldCheck :size="13" />
            {{ isZh ? '本地只读不改档' : '100% Read-Only' }}
          </span>
        </div>

        <div class="wb-topbar-actions">
          <n-tooltip trigger="hover" placement="bottom">
            <template #trigger>
              <span
                class="wb-pill-stat wb-save-summary-pill tabular-nums"
                :style="
                  currentSave.worldMeta.loadedParts.hasPlayerSav
                    ? 'border-color: rgba(52,211,153,0.34); color: #6ee7b7; background: rgba(16,185,129,0.08); cursor: default;'
                    : 'border-color: rgba(248,113,113,0.42); color: #fca5a5; background: rgba(248,113,113,0.1); cursor: default;'
                "
              >
                {{ currentSave.worldMeta.loadedParts.hasPlayerSav ? `✓ 存档 ${loadedPartsCount}/4` : '! 缺个人存档' }}
              </span>
            </template>
            <div style="font-size: 12px; line-height: 1.6;">
              <div>{{ currentSave.worldMeta.loadedParts.hasLevelSav ? '✓' : '○' }} 主世界档 (Level.sav)</div>
              <div>{{ currentSave.worldMeta.loadedParts.hasPlayerSav ? '✓' : '✕' }} 玩家个人档 (Players/*.sav)</div>
              <div>{{ currentSave.worldMeta.loadedParts.hasGlobalPalStorage ? '✓' : '○' }} 跨世界全局箱 (GlobalPalStorage.sav)</div>
              <div>{{ currentSave.worldMeta.loadedParts.hasWorldOptionSav ? '✓' : '○' }} 世界规则参数 (WorldOption.sav)</div>
            </div>
          </n-tooltip>

          <n-select
            v-if="playerOptions.length > 1"
            v-model:value="selectedPlayerUid"
            size="small"
            class="wb-player-pill"
            style="width: 164px;"
            :options="playerOptions"
          />
          <span
            v-else-if="playerOptions.length === 1"
            class="wb-pill-stat wb-player-pill"
            style="height: 28px; white-space: nowrap;"
          >
            {{ playerOptions[0].label }}
          </span>

          <n-button size="small" secondary type="warning" @click="showPosterModal = true">
            <template #icon><ImageIcon :size="14" /></template>
            一图流
          </n-button>

          <n-button key="pick-save-btn" size="small" type="info" :loading="parsingSave" @click="triggerFileSelect">
            <template #icon><Upload :size="14" /></template>
            {{ parsingSave ? '解析中…' : '导入存档' }}
          </n-button>
        </div>
      </header>

      <div class="wb-body">
        <aside class="wb-rail">
          <div class="wb-rail-groups">
            <div>
              <div class="wb-rail-group-title">存档诊断与配种</div>
              <div class="wb-rail-list">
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
                    <span>{{ item.labelZh }}</span>
                  </span>
                  <span v-if="item.badge" class="wb-nav-badge">{{ item.badge }}</span>
                </button>
              </div>
            </div>

            <div>
              <div class="wb-rail-group-title">群岛雷达与百科</div>
              <div class="wb-rail-list">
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
                    <span>{{ item.labelZh }}</span>
                  </span>
                  <span v-if="item.badge" class="wb-nav-badge">{{ item.badge }}</span>
                </button>
              </div>
            </div>
          </div>

          <!-- 左侧底部数据版本、本机伴侣跟进与当前状态锚定卡 -->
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
              <div>• {{ isRealSaveLoaded ? `实档：${currentSave.worldMeta.worldName}` : '示范存档预览中（支持直拖）' }}</div>
            </div>

            <!-- 本机伴侣微服务（自动发现 + F5 热跟进） -->
            <div style="margin-top: 10px; padding-top: 9px; border-top: 1px solid rgba(148,163,184,0.14);">
              <template v-if="bridgeConnected">
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 6px;">
                  <span style="display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; font-weight: 600; color: #6ee7b7; white-space: nowrap;">
                    <Radio :size="12" style="flex-shrink: 0;" />
                    本机跟进在线
                  </span>
                  <n-button size="tiny" quaternary :loading="bridgeProbing" title="立即从本机读取最新存档" @click="refreshBridgeNow">
                    <template #icon><RefreshCw :size="12" /></template>
                    刷新
                  </n-button>
                </div>

                <n-select
                  v-if="bridgeWorldOptions.length > 1"
                  :value="selectedBridgeWorldId"
                  size="tiny"
                  style="margin-bottom: 6px;"
                  :options="bridgeWorldOptions"
                  @update:value="onBridgeWorldChange"
                />

                <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
                  <label style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer; user-select: none;">
                    <n-switch :value="bridgeAutoFollow" size="small" @update:value="onBridgeAutoFollowChange" />
                    <span class="wb-muted" style="font-size: 11.5px;">自动跟进读档</span>
                  </label>
                  <span v-if="bridgeLastSyncLabel" class="wb-muted tabular-nums" style="font-size: 10.5px;">
                    {{ bridgeLastSyncLabel }}
                  </span>
                </div>
              </template>

              <n-button
                v-else
                size="tiny"
                quaternary
                type="info"
                style="width: 100%; justify-content: center;"
                :loading="bridgeProbing"
                @click="initOrRefreshBridge(true)"
              >
                <template #icon><Radio :size="12" /></template>
                连接本机自动跟进服务
              </n-button>
            </div>

            <n-button
              v-if="isRealSaveLoaded"
              size="tiny"
              secondary
              style="margin-top: 8px; width: 100%;"
              @click="resetToDemoSave"
            >
              清空并恢复示范档
            </n-button>
            <n-button
              size="tiny"
              quaternary
              style="margin-top: 4px; width: 100%;"
              @click="exportSanitizedDiagnostic"
            >
              <template #icon><Download :size="12" /></template>
              导出脱敏诊断包
            </n-button>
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
            :type="uploadHintType"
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
            @export-poster="showPosterModal = true"
          />
          <BreedingLabView
            v-else-if="activeTab === 'breeding'"
            :save="currentSave"
            :player="activePlayer"
            :game-data="gameData"
            :tech-filter-enabled="techFilterEnabled"
            :initial-target-species-id="breedingPresetSpeciesId"
            :lang="lang"
            @locate-pal="handleLocatePal"
          />
          <BaseOpsView
            v-else-if="activeTab === 'base'"
            :save="currentSave"
            :guild="activeGuild"
            :game-data="gameData"
            :tech-filter-enabled="techFilterEnabled"
            :player-level="activePlayer.level"
            :lang="lang"
            @locate-camp="(camp) => { atlasFocusMarkerGuid = `camp:${camp.baseCampId}`; switchTab('atlas', true); }"
            @locate-pal="handleLocatePal"
          />
          <AtlasRadarView
            v-else-if="activeTab === 'atlas'"
            :save="currentSave"
            :player="activePlayer"
            :game-data="gameData"
            :tech-filter-enabled="techFilterEnabled"
            :focus-marker-guid="atlasFocusMarkerGuid"
            :lang="lang"
            @navigate-base="() => switchTab('base', true)"
          />
          <PalboxProgressView
            v-else-if="activeTab === 'palbox'"
            :save="currentSave"
            :player="activePlayer"
            :guild="activeGuild"
            :game-data="gameData"
            :highlighted-pal-id="highlightedPalId"
            :tech-filter-enabled="techFilterEnabled"
            :lang="lang"
          />
          <WikiCodexView
            v-else-if="activeTab === 'codex'"
            :save="currentSave"
            :player="activePlayer"
            :game-data="gameData"
            :lang="lang"
            @breed-target="handleCodexBreedTarget"
            @locate-boss="handleCodexLocateBoss"
            @locate-pal="handleLocatePal"
          />
        </main>
      </div>

      <PosterExportModal
        v-model:show="showPosterModal"
        :save="currentSave"
        :player="activePlayer"
        :guild="activeGuild"
        :game-data="gameData"
        :lang="lang"
      />
    </div>
  </n-config-provider>
</template>
