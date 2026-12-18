<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  darkTheme,
  NAlert,
  NButton,
  NConfigProvider,
  NDropdown,
  NSelect,
  NSwitch,
  NTooltip,
  type DropdownOption,
  type GlobalThemeOverrides,
} from 'naive-ui';
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  Compass,
  Database,
  Download,
  Factory,
  GitFork,
  History,
  Image as ImageIcon,
  LayoutDashboard,
  Radio,
  RefreshCw,
  ShieldCheck,
  Upload,
  Users,
} from 'lucide-vue-next';
import { DEMO_GAME_DATA, DEMO_SAVE_SNAPSHOT } from '@/services/demo-data';
import { collectSaveBundleFromDataTransfer } from '@/services/workbench-engine';
import { scopeSaveForPlayer } from '@/services/save-scoping';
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
import ChangelogModal, { type VersionManifest } from '@/components/ChangelogModal.vue';

const APP_VERSION = '1.0.0';
const REMOTE_VERSION_ENDPOINTS: Array<{ label: string; url: string }> = [
  { label: '本地清单', url: './version.json' },
  { label: 'GitHub Pages', url: 'https://dev-null-sec.github.io/palpagos-atlas/version.json' },
  { label: 'GitHub Raw', url: 'https://raw.githubusercontent.com/dev-null-sec/palpagos-atlas/main/public/version.json' },
];

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

const themeOverrides: GlobalThemeOverrides = {
  common: {
    primaryColor: '#2dd4bf',
    primaryColorHover: '#5eead4',
    primaryColorPressed: '#0d9488',
    infoColor: '#2dd4bf',
    infoColorHover: '#5eead4',
    infoColorPressed: '#0d9488',
    successColor: '#34d399',
    warningColor: '#eab64d',
    errorColor: '#f87171',
    bodyColor: '#080d0e',
    cardColor: '#0f171a',
    modalColor: '#0e1619',
    popoverColor: '#152125',
    inputColor: '#0b1214',
    borderColor: 'rgba(148, 179, 174, 0.18)',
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
    tabTextColorLine: '#90a8a4',
    tabTextColorHoverLine: '#e6f1ee',
    tabTextColorActiveLine: '#5eead4',
    tabFontWeightActive: '600',
    barColor: '#2dd4bf',
    tabBorderColor: 'rgba(148, 179, 174, 0.16)',
    colorSegment: 'rgba(10, 17, 19, 0.96)',
    tabColorSegment: 'rgba(45, 212, 191, 0.22)',
    tabTextColorSegment: '#90a8a4',
    tabTextColorHoverSegment: '#e6f1ee',
    tabTextColorActiveSegment: '#f0fdfa',
    tabBorderRadius: '9px',
  },
  Radio: {
    buttonColor: 'rgba(11, 19, 21, 0.9)',
    buttonColorActive: 'rgba(45, 212, 191, 0.22)',
    buttonTextColor: '#90a8a4',
    buttonTextColorHover: '#e6f1ee',
    buttonTextColorActive: '#f0fdfa',
    buttonBorderColor: 'rgba(148, 179, 174, 0.18)',
    buttonBorderColorActive: 'rgba(45, 212, 191, 0.68)',
    buttonBoxShadowFocus: '0 0 0 2px rgba(45, 212, 191, 0.22)',
  },
  Card: {
    colorModal: '#0e1619',
    borderColor: 'rgba(148, 179, 174, 0.2)',
  },
};

const activeTab = ref<WorkbenchTab>('overview');
const backTabStack = ref<WorkbenchTab[]>([]);
const highlightedPalId = ref<string | undefined>(undefined);
const breedingPresetSpeciesId = ref<string | undefined>(undefined);
const atlasFocusMarkerGuid = ref<string | undefined>(undefined);
const showPosterModal = ref(false);
const showChangelogModal = ref(false);
const remoteManifest = ref<VersionManifest | null>(null);
const checkingUpdate = ref(false);
const updateSourceLabel = ref('本地清单');
const dismissedUpdateBanner = ref(false);
const scopeToActivePlayer = ref(true);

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
const folderInputRef = ref<HTMLInputElement | null>(null);
const draggingOver = ref(false);
const pendingBundle = ref<SaveInputFileBundle>({ playerSavs: [] });
const loadedSnapshots = ref<Array<{ id: string; label: string; contract: ParsedSaveContract }>>([]);
const uploadHint = ref<string | null>(null);
const uploadHintType = ref<'info' | 'success' | 'warning' | 'error'>('info');
let parseSeq = 0;

// 本机只读微服（pal-save-cli serve）实时跟进状态
const bridgeConnected = ref(false);
const bridgeVersion = ref<string | null>(null);
const bridgeOfflineWeb = ref(false);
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
  // 记录本次会话载入过的存档快照（最多保留 6 份，便于在浏览器里一键换档对比）
  if (source === 'wasm') {
    const snapId = `${parsed.worldMeta.worldName}::${parsed.worldMeta.inGameDay}::${parsed.pals.length}`;
    const snapLabel = `${parsed.worldMeta.worldName}（第${parsed.worldMeta.inGameDay}天 · ${parsed.pals.length}只帕鲁）`;
    const rest = loadedSnapshots.value.filter((s) => s.id !== snapId);
    loadedSnapshots.value = [{ id: snapId, label: snapLabel, contract: parsed }, ...rest].slice(0, 6);
  }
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
      bridgeVersion.value = null;
      bridgeOfflineWeb.value = false;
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
    bridgeVersion.value = health.version;
    bridgeOfflineWeb.value = Boolean(health.offlineWeb);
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

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { cache: 'no-store', signal: controller.signal });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function checkRemoteVersion(preferRemote = false) {
  checkingUpdate.value = true;
  try {
    const isLocalHost =
      typeof window !== 'undefined' &&
      (window.location.hostname === '127.0.0.1' ||
        window.location.hostname === 'localhost' ||
        window.location.protocol === 'file:');

    const localData = await fetchJsonWithTimeout<VersionManifest>('./version.json', 2500);
    if (localData && (!remoteManifest.value || compareSemver(localData.version, remoteManifest.value.version) >= 0)) {
      remoteManifest.value = localData;
      updateSourceLabel.value = '本地清单';
    }

    if (preferRemote || isLocalHost) {
      for (const ep of REMOTE_VERSION_ENDPOINTS.slice(1)) {
        const remote = await fetchJsonWithTimeout<VersionManifest>(ep.url, 3800);
        if (remote && remote.version) {
          remoteManifest.value = remote;
          updateSourceLabel.value = ep.label;
          break;
        }
      }
    }
  } finally {
    checkingUpdate.value = false;
  }
}

const hasAppUpdate = computed(() => {
  if (!remoteManifest.value?.version) return false;
  return compareSemver(remoteManifest.value.version, APP_VERSION) > 0;
});

const hasCliUpdate = computed(() => {
  if (!bridgeConnected.value || !bridgeVersion.value || !remoteManifest.value) return false;
  const targetVer = remoteManifest.value.minCliVersion ?? remoteManifest.value.version;
  return (
    compareSemver(remoteManifest.value.version, bridgeVersion.value) > 0 ||
    compareSemver(targetVer, bridgeVersion.value) > 0
  );
});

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
  void checkRemoteVersion(false);
});

const activePlayer = computed(
  () =>
    currentSave.value.players.find((p) => p.playerUid === selectedPlayerUid.value) ??
    currentSave.value.players[0]
);

const activeGuild = computed(() =>
  currentSave.value.guilds.find((g) => g.guildId === activePlayer.value?.guildId) ??
  currentSave.value.guilds.find((g) =>
    g.memberPlayerUids.some((m) => m.toLowerCase() === (activePlayer.value?.playerUid ?? '').toLowerCase())
  ) ??
  currentSave.value.guilds[0]
);

const isMultiplayerSave = computed(() => currentSave.value.players.length > 1);

const scopedSave = computed(() =>
  scopeSaveForPlayer(currentSave.value, selectedPlayerUid.value, scopeToActivePlayer.value)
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
    labelZh: '据点产能检查',
    labelEn: 'Base Check',
    icon: Factory,
    badge: `${scopedSave.value.baseCamps.length}`,
  },
]);

const atlasNavItems = computed(() => [
  {
    id: 'atlas' as WorkbenchTab,
    labelZh: '全岛收集地图',
    labelEn: 'World Map',
    icon: Compass,
    badge: `${gameData.value.markers.length}`,
  },
  {
    id: 'palbox' as WorkbenchTab,
    labelZh: '帕鲁箱与图纸',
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
    appVersion: APP_VERSION,
    bridgeVersion: bridgeVersion.value,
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
      savedUsingMod: Boolean(s.worldMeta.savedUsingMod),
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

function triggerFolderSelect() {
  folderInputRef.value?.click();
}

const saveSwitchOptions = computed<DropdownOption[]>(() => {
  const opts: DropdownOption[] = [
    { label: '选择整个世界文件夹（推荐，一次读齐）', key: 'pick-folder' },
    { label: '选择单个 / 多个 .sav 文件', key: 'pick-files' },
  ];

  if (bridgeConnected.value && bridgeWorlds.value.length > 0) {
    opts.push({ type: 'divider', key: 'div-bridge' });
    opts.push({
      type: 'group',
      label: '本机世界存档（点击一键换档）',
      key: 'grp-bridge',
      children: bridgeWorlds.value.map((w) => ({
        key: `bridge:${w.worldId}`,
        label: `${w.worldId === selectedBridgeWorldId.value && isRealSaveLoaded.value ? '✓ ' : ''}${w.worldName}（第${w.inGameDay}天 · ${w.playerCount}人）`,
      })),
    });
  }

  if (loadedSnapshots.value.length > 0) {
    opts.push({ type: 'divider', key: 'div-snap' });
    opts.push({
      type: 'group',
      label: '本次已导入存档（秒切对比）',
      key: 'grp-snap',
      children: loadedSnapshots.value.map((s) => ({
        key: `snap:${s.id}`,
        label: `${currentSave.value === s.contract ? '✓ ' : ''}${s.label}`,
      })),
    });
  }

  if (isRealSaveLoaded.value) {
    opts.push({ type: 'divider', key: 'div-demo' });
    opts.push({ label: '切回 1.1 示范存档', key: 'reset-demo' });
  }
  return opts;
});

function onSaveSwitchSelect(key: string) {
  if (key === 'pick-folder') {
    triggerFolderSelect();
    return;
  }
  if (key === 'pick-files') {
    triggerFileSelect();
    return;
  }
  if (key === 'reset-demo') {
    resetToDemoSave();
    return;
  }
  if (key.startsWith('bridge:')) {
    const wid = key.slice('bridge:'.length);
    void onBridgeWorldChange(wid);
    return;
  }
  if (key.startsWith('snap:')) {
    const sid = key.slice('snap:'.length);
    const found = loadedSnapshots.value.find((s) => s.id === sid);
    if (found) {
      bridgeAutoFollow.value = false;
      bridgeWatcher?.stop();
      currentSave.value = found.contract;
      isRealSaveLoaded.value = true;
      selectedPlayerUid.value =
        found.contract.defaultPlayerUid || found.contract.players[0]?.playerUid || DEMO_SAVE_SNAPSHOT.defaultPlayerUid;
      highlightedPalId.value = undefined;
      backTabStack.value = [];
      uploadHintType.value = 'success';
      uploadHint.value = `已切换至存档「${found.label}」。`;
    }
  }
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
  let bestLevelDepth = Infinity;
  let bestMetaDepth = Infinity;
  let bestOptDepth = Infinity;
  for (const f of Array.from(files)) {
    const rel = ((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name).replace(/\\/g, '/');
    const relLower = rel.toLowerCase();
    if (
      relLower.includes('/backup/') ||
      relLower.startsWith('backup/') ||
      relLower.includes('/palworld-pal-editor-backup/')
    ) {
      continue;
    }
    const low = f.name.toLowerCase();
    if (low.endsWith('_dps.sav')) continue;
    const depth = rel.split('/').length;
    if (low === 'level.sav') {
      if (depth <= bestLevelDepth) {
        bestLevelDepth = depth;
        incoming.levelSav = f;
        matchedCount++;
      }
    } else if (low === 'levelmeta.sav') {
      if (depth <= bestMetaDepth) {
        bestMetaDepth = depth;
        incoming.levelMetaSav = f;
        matchedCount++;
      }
    } else if (low === 'worldoption.sav') {
      if (depth <= bestOptDepth) {
        bestOptDepth = depth;
        incoming.worldOptionSav = f;
        matchedCount++;
      }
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
      <input
        ref="folderInputRef"
        type="file"
        webkitdirectory
        directory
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
            <span class="wb-muted wb-brand-ver" style="font-size: 11.5px;">{{ isZh ? '1.1 存档工作台' : 'Palworld 1.1 Suite' }}</span>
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
          <n-tooltip v-if="isMultiplayerSave" trigger="hover" placement="bottom">
            <template #trigger>
              <n-button
                size="small"
                :type="scopeToActivePlayer ? 'info' : 'warning'"
                secondary
                @click="scopeToActivePlayer = !scopeToActivePlayer"
              >
                <template #icon><Users :size="13" /></template>
                {{ scopeToActivePlayer ? '仅看本人与公会' : '全服视角' }}
              </n-button>
            </template>
            <div style="max-width: 260px; font-size: 12px; line-height: 1.55;">
              {{
                scopeToActivePlayer
                  ? '已隔离其他玩家私人帕鲁箱与他家公会据点（点击可切换为服主全服视角）。'
                  : '当前展示全服所有玩家的帕鲁与据点（点击可切回仅看所选玩家与所属公会）。'
              }}
            </div>
          </n-tooltip>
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

          <n-dropdown trigger="click" placement="bottom-end" :options="saveSwitchOptions" @select="onSaveSwitchSelect">
            <n-button key="pick-save-btn" size="small" type="info" :loading="parsingSave">
              <template #icon><Upload :size="14" /></template>
              {{ parsingSave ? '解析中…' : '换档 / 导入' }}
              <ChevronDown :size="13" style="margin-left: 3px;" />
            </n-button>
          </n-dropdown>
        </div>
      </header>

      <div class="wb-body">
        <aside class="wb-rail">
          <div class="wb-rail-groups">
            <div>
              <div class="wb-rail-group-title">存档与据点</div>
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
              <div class="wb-rail-group-title">地图与百科</div>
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
              title="导出不含个人路径的结构日志，方便排查读档问题"
              @click="exportSanitizedDiagnostic"
            >
              <template #icon><Download :size="12" /></template>
              导出排查日志
            </n-button>
            <n-button
              size="tiny"
              quaternary
              style="margin-top: 2px; width: 100%; justify-content: center;"
              @click="showChangelogModal = true"
            >
              <template #icon><History :size="12" /></template>
              <span style="display: inline-flex; align-items: center; gap: 5px;">
                <span>v{{ APP_VERSION }} · 更新日志</span>
                <span
                  v-if="hasAppUpdate || hasCliUpdate"
                  style="width: 6px; height: 6px; border-radius: 50%; background: var(--wb-gold); box-shadow: 0 0 8px rgba(234,182,77,0.8);"
                />
              </span>
            </n-button>
          </div>
        </aside>

        <main class="wb-main">
          <n-alert
            v-if="(hasAppUpdate || hasCliUpdate) && !dismissedUpdateBanner && remoteManifest"
            type="warning"
            closable
            style="margin-bottom: 14px;"
            @close="dismissedUpdateBanner = true"
          >
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;">
              <span v-if="hasAppUpdate">
                发现工作台新版本 <strong>v{{ remoteManifest.version }}</strong>（{{ remoteManifest.title }}）
              </span>
              <span v-else>
                检测到本机自动跟进程序（<strong>v{{ bridgeVersion }}</strong>）早于最新版 <strong>v{{ remoteManifest.version }}</strong>，建议更新至最新 Windows 离线整合包以获得完整兼容。
              </span>
              <n-button size="tiny" secondary type="warning" @click="showChangelogModal = true">
                查看更新日志与下载
              </n-button>
            </div>
          </n-alert>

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
            :save="scopedSave"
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
            :save="scopedSave"
            :player="activePlayer"
            :game-data="gameData"
            :tech-filter-enabled="techFilterEnabled"
            :initial-target-species-id="breedingPresetSpeciesId"
            :lang="lang"
            @locate-pal="handleLocatePal"
          />
          <BaseOpsView
            v-else-if="activeTab === 'base'"
            :save="scopedSave"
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
            :save="scopedSave"
            :player="activePlayer"
            :game-data="gameData"
            :tech-filter-enabled="techFilterEnabled"
            :focus-marker-guid="atlasFocusMarkerGuid"
            :lang="lang"
            @navigate-base="() => switchTab('base', true)"
          />
          <PalboxProgressView
            v-else-if="activeTab === 'palbox'"
            :save="scopedSave"
            :player="activePlayer"
            :guild="activeGuild"
            :game-data="gameData"
            :highlighted-pal-id="highlightedPalId"
            :tech-filter-enabled="techFilterEnabled"
            :lang="lang"
          />
          <WikiCodexView
            v-else-if="activeTab === 'codex'"
            :save="scopedSave"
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
        :save="scopedSave"
        :player="activePlayer"
        :guild="activeGuild"
        :game-data="gameData"
        :lang="lang"
      />

      <ChangelogModal
        v-model:show="showChangelogModal"
        :app-version="APP_VERSION"
        :bridge-connected="bridgeConnected"
        :bridge-version="bridgeVersion"
        :bridge-offline-web="bridgeOfflineWeb"
        :manifest="remoteManifest"
        :checking="checkingUpdate"
        :has-app-update="hasAppUpdate"
        :has-cli-update="hasCliUpdate"
        :update-source-label="updateSourceLabel"
        @check-update="checkRemoteVersion(true)"
      />
    </div>
  </n-config-provider>
</template>
