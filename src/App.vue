<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  darkTheme,
  dateEnUS,
  dateZhCN,
  enUS,
  NAlert,
  NButton,
  NConfigProvider,
  NDropdown,
  NPopover,
  NSelect,
  NSlider,
  NTooltip,
  zhCN,
  type DropdownOption,
} from 'naive-ui';
import {
  ArrowLeft,
  BookMarked,
  BookOpen,
  ChevronDown,
  Compass,
  Database,
  Factory,
  FolderCog,
  GitFork,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  MoreHorizontal,
  Radio,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Swords,
  Upload,
  Users,
} from 'lucide-vue-next';
import { WB_NAIVE_THEME_OVERRIDES } from '@/styles/theme-tokens';
import { DEMO_GAME_DATA, DEMO_SAVE_SNAPSHOT } from '@/services/demo-data';
import { collectSaveBundleFromDataTransfer } from '@/services/workbench-engine';
import { disposeBreedingWorker } from '@/services/breeding-worker-client';
import { scopeSaveForPlayer } from '@/services/save-scoping';
import {
  fetchBridgeRemoteManifest,
  fetchBridgeSave,
  fetchBridgeSaveRoot,
  fetchBridgeUpdateStatus,
  listBridgeWorlds,
  LocalBridgeWatcher,
  probeLocalBridge,
  triggerBridgeOnlineUpdate,
  type LocalBridgeSaveRootInfo,
  type LocalBridgeUpdateStatus,
  type LocalBridgeWorldSummary,
  type SaveRootSource,
} from '@/services/local-bridge-client';
import {
  mergeSaveBundles,
  normalizeParsedContract,
  wasmSaveParser,
  WasmSaveParseError,
} from '@/services/wasm-save-parser';
import type { GameDataBundle, MapMarkerType } from '@/contracts/game-data';
import { getCachedEncyclopediaExtra } from '@/contracts/encyclopedia';
import type { ParsedPalInstance, ParsedSaveContract } from '@/contracts/save-schema';
import type { SaveInputFileBundle } from '@/contracts/workers';
import type { EndgameDifficultyKey } from '@/data/endgame-bosses';
import type { GuideChapterId } from '@/data/strategy-guide';
import OverviewView, { type WorkbenchTab } from '@/views/OverviewView.vue';
import BreedingLabView from '@/views/BreedingLabView.vue';
import TeamsReadinessView from '@/views/TeamsReadinessView.vue';
import BaseOpsView from '@/views/BaseOpsView.vue';
import AtlasRadarView from '@/views/AtlasRadarView.vue';
import StrategyGuideView from '@/views/StrategyGuideView.vue';
import PalboxProgressView from '@/views/PalboxProgressView.vue';
import WikiCodexView from '@/views/WikiCodexView.vue';
import PosterExportModal from '@/components/PosterExportModal.vue';
import PalQuickPreviewModal from '@/components/PalQuickPreviewModal.vue';
import ItemQuickPreviewModal from '@/components/ItemQuickPreviewModal.vue';
import GlobalQuickSearch, { type QuickSearchResultAction } from '@/components/GlobalQuickSearch.vue';
import ChangelogModal, { type VersionManifest } from '@/components/ChangelogModal.vue';
import SaveRootModal from '@/components/SaveRootModal.vue';
import ToastHost from '@/components/ToastHost.vue';
import { TEAM_PRESETS } from '@/data/team-presets';
import { useToast } from '@/utils/toast';
import { formatPlayerNickname } from '@/utils/display-names';
import type { PalLevelBandFilter } from '@/utils/level-progression';
import {
  buildNavHash,
  createInitialNavSnapshot,
  formatNavLocationLabel,
  isAppNavSnapshot,
  isSameNavTarget,
  type AppNavSnapshot,
  type NavOverlayState,
  type NavTabId,
} from '@/utils/navigation-history';

const APP_VERSION = '1.2.0';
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

const themeOverrides = WB_NAIVE_THEME_OVERRIDES;

const activeTab = ref<WorkbenchTab>('overview');
const highlightedPalId = ref<string | undefined>(undefined);
const breedingPresetSpeciesId = ref<string | undefined>(undefined);
const breedingPresetPassives = ref<string[] | undefined>(undefined);
const breedingSubTab = ref<'breeding' | 'lookup' | undefined>(undefined);
const breedingLookupMode = ref<'reverse' | 'forward' | 'chain' | undefined>(undefined);
const breedingLookupSpeciesId = ref<string | undefined>(undefined);
const teamsSubTab = ref<'early' | 'teams' | 'supreme' | undefined>(undefined);
const teamsInitialBossId = ref<string | undefined>(undefined);
const teamsInitialTierKey = ref<EndgameDifficultyKey | undefined>(undefined);
const guideSubTab = ref<GuideChapterId | undefined>(undefined);
const palboxSubTab = ref<'palbox' | 'schematics' | undefined>(undefined);
const codexInitialSpeciesId = ref<string | undefined>(undefined);
const codexInitialItemId = ref<string | undefined>(undefined);
const codexSubTab = ref<'paldex' | 'items' | 'passive' | 'active' | undefined>(undefined);
const codexInitialLevelBand = ref<PalLevelBandFilter | undefined>(undefined);
const baseInitialCampId = ref<string | undefined>(undefined);
const crossNavTick = ref(0);
const showMoreTools = ref(false);
const atlasFocusMarkerGuid = ref<string | undefined>(undefined);
const atlasFocusLayer = ref<MapMarkerType | undefined>(undefined);
const showPosterModal = ref(false);
const posterTargetPal = ref<ParsedPalInstance | null>(null);
const showChangelogModal = ref(false);
const activeOverlay = ref<NavOverlayState | null>(null);
const navHistoryIdx = ref(0);
const navOverlayDepth = ref(0);
const navIsCrossJump = ref(false);
const navPrevLabelZh = ref<string | undefined>(undefined);
const navPrevLabelEn = ref<string | undefined>(undefined);
let currentNavSnap: AppNavSnapshot = createInitialNavSnapshot('');
let isApplyingPopState = false;
let isRestoringScroll = false;
let restoreScrollSeq = 0;
const navScrollByIdx = new Map<number, number>();

function getPageScrollTop(): number {
  if (typeof window === 'undefined') return 0;
  const main = document.querySelector<HTMLElement>('.wb-main');
  if (main && main.scrollTop > 0) return main.scrollTop;
  return window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
}

function applyScrollTopNow(y: number) {
  if (typeof window === 'undefined') return;
  const target = Math.max(0, Math.round(y));
  const main = document.querySelector<HTMLElement>('.wb-main');
  if (main && main.scrollHeight > main.clientHeight + 2) {
    main.scrollTop = target;
  }
  document.documentElement.scrollTop = target;
  window.scrollTo({ top: target, behavior: 'instant' as ScrollBehavior });
}

function scheduleScrollRestore(y: number) {
  if (typeof window === 'undefined') return;
  const target = Math.max(0, Math.round(y));
  const seq = ++restoreScrollSeq;
  isRestoringScroll = true;
  const finish = () => {
    if (seq === restoreScrollSeq) isRestoringScroll = false;
  };
  void nextTick(() => {
    if (seq !== restoreScrollSeq) return;
    applyScrollTopNow(target);
    requestAnimationFrame(() => {
      if (seq !== restoreScrollSeq) return;
      applyScrollTopNow(target);
      if (target <= 0) {
        finish();
        return;
      }
      // 懒加载子视图（如资源规划/图鉴）可能晚 1~2 帧撑开高度，二次落位确保精准还原
      requestAnimationFrame(() => {
        if (seq !== restoreScrollSeq) return;
        applyScrollTopNow(target);
        window.setTimeout(() => {
          if (seq !== restoreScrollSeq) return;
          if (Math.abs(getPageScrollTop() - target) > 8) {
            applyScrollTopNow(target);
          }
          finish();
        }, 120);
      });
    });
  });
}

function cancelScrollRestoreOnUserInput() {
  if (isRestoringScroll) {
    restoreScrollSeq++;
    isRestoringScroll = false;
  }
}

function onWindowScrollRecord() {
  if (isApplyingPopState || isRestoringScroll || currentNavSnap.overlay) return;
  navScrollByIdx.set(currentNavSnap.idx, getPageScrollTop());
}

function getActiveSubTabFor(tab: NavTabId): string | undefined {
  switch (tab) {
    case 'breeding':
      return breedingSubTab.value ?? 'breeding';
    case 'teams':
      return teamsSubTab.value ?? 'teams';
    case 'guide':
      return guideSubTab.value ?? 'roadmap';
    case 'palbox':
      return palboxSubTab.value ?? 'palbox';
    case 'codex':
      return codexSubTab.value ?? 'paldex';
    default:
      return undefined;
  }
}

function setSubTabRefFor(tab: NavTabId, subTab: string | undefined) {
  if (tab === 'breeding') {
    breedingSubTab.value = subTab === 'lookup' ? 'lookup' : 'breeding';
  } else if (tab === 'teams') {
    teamsSubTab.value = subTab === 'supreme' ? 'supreme' : subTab === 'early' ? 'early' : 'teams';
  } else if (tab === 'guide') {
    const valid: GuideChapterId[] = ['roadmap', 'resource_plan', 'breeding_pipeline', 'combat_matrix', 'base_books', 'reference_tables'];
    guideSubTab.value = valid.includes(subTab as GuideChapterId) ? (subTab as GuideChapterId) : 'roadmap';
  } else if (tab === 'palbox') {
    palboxSubTab.value = subTab === 'schematics' ? 'schematics' : 'palbox';
  } else if (tab === 'codex') {
    const valid = ['paldex', 'items', 'passive', 'active'] as const;
    codexSubTab.value = (valid as readonly string[]).includes(subTab ?? '')
      ? (subTab as 'paldex' | 'items' | 'passive' | 'active')
      : 'paldex';
  }
}

function formatOverlayLabel(ov: NavOverlayState | null | undefined, langVal: 'zh' | 'en'): string | undefined {
  if (!ov) return undefined;
  if (ov.kind === 'pal' || ov.kind === 'codex_pal') {
    const sp = gameData.value.species.find((s) => s.id.toLowerCase() === ov.speciesId.toLowerCase());
    return sp ? (langVal === 'zh' ? sp.nameZh : sp.nameEn) : ov.speciesId;
  }
  if (ov.kind === 'item') {
    const ex = getCachedEncyclopediaExtra();
    const it = ex?.items.find((x) => x.id === ov.itemId || x.id.toLowerCase() === ov.itemId.toLowerCase());
    if (it) return langVal === 'zh' ? it.nameZh : it.nameEn;
    return langVal === 'zh' ? '上一物品' : 'Previous Item';
  }
  if (ov.kind === 'codex_skill') {
    const sk = (gameData.value.activeSkills ?? []).find((s) => s.id === ov.skillId);
    return sk ? (langVal === 'zh' ? sk.nameZh : sk.nameEn) : ov.skillId;
  }
  if (ov.kind === 'poster') return langVal === 'zh' ? '一图流名片' : 'Poster';
  return langVal === 'zh' ? '版本公告' : 'Changelog';
}

function syncOverlayRefs(ov: NavOverlayState | null | undefined) {
  activeOverlay.value = ov ?? null;
  if (ov?.kind === 'poster') {
    posterTargetPal.value = ov.palInstanceId
      ? scopedSave.value.pals.find((p) => p.instanceId === ov.palInstanceId) ?? null
      : null;
    showPosterModal.value = true;
    showChangelogModal.value = false;
  } else if (ov?.kind === 'changelog') {
    showPosterModal.value = false;
    showChangelogModal.value = true;
  } else {
    showPosterModal.value = false;
    showChangelogModal.value = false;
  }
}

function applySnapshotToVue(snap: AppNavSnapshot, opts: { restoreScroll: boolean }) {
  const tabChanged = activeTab.value !== snap.tab;
  const subTabChanged = (currentNavSnap.subTab ?? '') !== (snap.subTab ?? '');
  const hadOverlay = Boolean(currentNavSnap.overlay);
  const hasOverlayNow = Boolean(snap.overlay);

  activeTab.value = snap.tab;
  setSubTabRefFor(snap.tab, snap.subTab);

  highlightedPalId.value = snap.highlightedPalId;
  atlasFocusMarkerGuid.value = snap.atlasFocusMarkerGuid;
  atlasFocusLayer.value = snap.atlasFocusLayer;
  teamsInitialBossId.value = snap.teamsInitialBossId;
  teamsInitialTierKey.value = snap.teamsInitialTierKey;
  breedingPresetSpeciesId.value = snap.breedingPresetSpeciesId;
  breedingPresetPassives.value = snap.breedingPresetPassives;
  breedingLookupMode.value = snap.breedingLookupMode;
  breedingLookupSpeciesId.value = snap.breedingLookupSpeciesId;
  codexInitialSpeciesId.value = snap.codexInitialSpeciesId;
  codexInitialItemId.value = snap.codexInitialItemId;
  baseInitialCampId.value = snap.baseCampId;

  const isPureOverlayToggle =
    !tabChanged &&
    !subTabChanged &&
    (hadOverlay || hasOverlayNow) &&
    (currentNavSnap.highlightedPalId ?? '') === (snap.highlightedPalId ?? '') &&
    (currentNavSnap.atlasFocusMarkerGuid ?? '') === (snap.atlasFocusMarkerGuid ?? '') &&
    (currentNavSnap.atlasFocusLayer ?? '') === (snap.atlasFocusLayer ?? '') &&
    (currentNavSnap.teamsInitialBossId ?? '') === (snap.teamsInitialBossId ?? '') &&
    (currentNavSnap.teamsInitialTierKey ?? '') === (snap.teamsInitialTierKey ?? '') &&
    (currentNavSnap.breedingPresetSpeciesId ?? '') === (snap.breedingPresetSpeciesId ?? '') &&
    (currentNavSnap.breedingPresetPassives ?? []).join(',') === (snap.breedingPresetPassives ?? []).join(',') &&
    (currentNavSnap.breedingLookupMode ?? '') === (snap.breedingLookupMode ?? '') &&
    (currentNavSnap.breedingLookupSpeciesId ?? '') === (snap.breedingLookupSpeciesId ?? '') &&
    (currentNavSnap.codexInitialSpeciesId ?? '') === (snap.codexInitialSpeciesId ?? '') &&
    (currentNavSnap.codexInitialItemId ?? '') === (snap.codexInitialItemId ?? '') &&
    (currentNavSnap.baseCampId ?? '') === (snap.baseCampId ?? '');

  if (
    !isPureOverlayToggle &&
    (snap.highlightedPalId ||
      snap.atlasFocusMarkerGuid ||
      snap.atlasFocusLayer ||
      snap.teamsInitialBossId ||
      snap.breedingPresetSpeciesId ||
      snap.breedingLookupSpeciesId ||
      snap.codexInitialSpeciesId ||
      snap.codexInitialItemId ||
      snap.baseCampId)
  ) {
    crossNavTick.value++;
  }

  syncOverlayRefs(snap.overlay);

  navHistoryIdx.value = snap.idx;
  navOverlayDepth.value = snap.overlayDepth ?? (snap.overlay ? 1 : 0);
  navIsCrossJump.value = Boolean(snap.isCrossJump);
  navPrevLabelZh.value = snap.prevLabelZh;
  navPrevLabelEn.value = snap.prevLabelEn;
  currentNavSnap = snap;

  if (typeof window !== 'undefined' && tabChanged && window.innerWidth <= 900) {
    void nextTick(() => {
      document.querySelector('.wb-rail .wb-nav-btn.is-active')?.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    });
  }

  if (opts.restoreScroll && !hasOverlayNow && (tabChanged || subTabChanged || !hadOverlay)) {
    const targetY = navScrollByIdx.get(snap.idx) ?? snap.scrollY ?? 0;
    scheduleScrollRestore(targetY);
  }
}

function commitNav(
  nextPartial: Partial<AppNavSnapshot> & { tab: NavTabId },
  opts?: { replace?: boolean; isCrossJump?: boolean; resetScroll?: boolean }
) {
  if (isApplyingPopState) return;
  const replace = Boolean(opts?.replace);
  const outgoingScroll = getPageScrollTop();

  // 先把离开前页面的实时滚动位置写回内存表与当前 history.state，确保按浏览器后退/前进都能精准还原
  if (typeof window !== 'undefined' && !currentNavSnap.overlay) {
    navScrollByIdx.set(currentNavSnap.idx, outgoingScroll);
    currentNavSnap = { ...currentNavSnap, scrollY: outgoingScroll };
    try {
      window.history.replaceState(
        JSON.parse(JSON.stringify(currentNavSnap)),
        '',
        buildNavHash(currentNavSnap)
      );
    } catch {
      // 忽略沙盒/非标准协议环境下的 history 限制
    }
  }

  const nextOverlay = nextPartial.overlay !== undefined ? nextPartial.overlay : null;
  const nextSubTab =
    nextPartial.subTab !== undefined
      ? nextPartial.subTab
      : nextPartial.tab === currentNavSnap.tab
        ? getActiveSubTabFor(nextPartial.tab)
        : getActiveSubTabFor(nextPartial.tab);

  const sameBasePage = nextPartial.tab === currentNavSnap.tab && nextSubTab === currentNavSnap.subTab;
  const nextOverlayDepth = nextOverlay
    ? currentNavSnap.overlay && sameBasePage
      ? replace
        ? Math.max(1, currentNavSnap.overlayDepth)
        : currentNavSnap.overlayDepth + 1
      : 1
    : 0;

  const prevLabelZh =
    !replace && currentNavSnap.overlay
      ? formatOverlayLabel(currentNavSnap.overlay, 'zh')
      : replace && currentNavSnap.prevLabelZh
        ? currentNavSnap.prevLabelZh
        : formatNavLocationLabel(currentNavSnap.tab, currentNavSnap.subTab, 'zh');
  const prevLabelEn =
    !replace && currentNavSnap.overlay
      ? formatOverlayLabel(currentNavSnap.overlay, 'en')
      : replace && currentNavSnap.prevLabelEn
        ? currentNavSnap.prevLabelEn
        : formatNavLocationLabel(currentNavSnap.tab, currentNavSnap.subTab, 'en');

  const candidate: AppNavSnapshot = {
    __palpagosNav: 1,
    idx: replace ? currentNavSnap.idx : currentNavSnap.idx + 1,
    tab: nextPartial.tab,
    subTab: nextSubTab,
    overlay: nextOverlay,
    overlayDepth: nextOverlayDepth,
    isCrossJump: opts?.isCrossJump ?? false,
    prevLabelZh,
    prevLabelEn,
    scrollY: nextOverlay ? outgoingScroll : 0,
    highlightedPalId: nextPartial.highlightedPalId,
    atlasFocusMarkerGuid: nextPartial.atlasFocusMarkerGuid,
    atlasFocusLayer: nextPartial.atlasFocusLayer,
    teamsInitialBossId: nextPartial.teamsInitialBossId,
    teamsInitialTierKey: nextPartial.teamsInitialTierKey,
    breedingPresetSpeciesId: nextPartial.breedingPresetSpeciesId,
    breedingPresetPassives: nextPartial.breedingPresetPassives,
    breedingLookupMode: nextPartial.breedingLookupMode,
    breedingLookupSpeciesId: nextPartial.breedingLookupSpeciesId,
    codexInitialSpeciesId: nextPartial.codexInitialSpeciesId,
    codexInitialItemId: nextPartial.codexInitialItemId,
    baseCampId: nextPartial.baseCampId,
  };

  if (!replace && isSameNavTarget(currentNavSnap, candidate)) {
    return;
  }

  applySnapshotToVue(candidate, { restoreScroll: false });

  if (typeof window !== 'undefined') {
    const plain = JSON.parse(JSON.stringify(candidate));
    const hash = buildNavHash(candidate);
    try {
      if (replace) {
        window.history.replaceState(plain, '', hash);
      } else {
        window.history.pushState(plain, '', hash);
      }
    } catch {
      // ignore
    }
  }

  if (opts?.resetScroll && !nextOverlay) {
    navScrollByIdx.set(candidate.idx, 0);
    scheduleScrollRestore(0);
  }
}

function handlePopState(ev: PopStateEvent) {
  isApplyingPopState = true;
  try {
    const snap = isAppNavSnapshot(ev.state)
      ? ev.state
      : createInitialNavSnapshot(typeof window !== 'undefined' ? window.location.hash : '');
    applySnapshotToVue(snap, { restoreScroll: true });
  } finally {
    isApplyingPopState = false;
  }
}

function stepBackHistory() {
  if (typeof window !== 'undefined' && navHistoryIdx.value > 0) {
    window.history.back();
  }
}

function closeAllOverlays() {
  if (!activeOverlay.value && !showPosterModal.value && !showChangelogModal.value) return;
  const depth = navOverlayDepth.value;
  if (typeof window !== 'undefined' && depth > 0 && navHistoryIdx.value >= depth) {
    window.history.go(-depth);
    return;
  }
  commitNav(
    {
      ...currentNavSnap,
      overlay: null,
    },
    { replace: true }
  );
}

function closeSingleOverlay() {
  if (!activeOverlay.value && !showPosterModal.value && !showChangelogModal.value) return;
  if (typeof window !== 'undefined' && navOverlayDepth.value > 0 && navHistoryIdx.value > 0) {
    window.history.back();
    return;
  }
  closeAllOverlays();
}

function openRanchPoster() {
  commitNav({
    ...currentNavSnap,
    overlay: { kind: 'poster' },
  });
}

function openSinglePalCard(pal: ParsedPalInstance) {
  commitNav({
    ...currentNavSnap,
    overlay: { kind: 'poster', palInstanceId: pal.instanceId },
  });
}

function openChangelogModal() {
  commitNav({
    ...currentNavSnap,
    overlay: { kind: 'changelog' },
  });
}

function handleSubTabChange(tab: NavTabId, subTab: string) {
  if (isApplyingPopState || activeTab.value !== tab) return;
  setSubTabRefFor(tab, subTab);
  commitNav(
    {
      tab,
      subTab,
      overlay: null,
    },
    { isCrossJump: false, resetScroll: true }
  );
}
const remoteManifest = ref<VersionManifest | null>(null);
const checkingUpdate = ref(false);
const NOTICE_DISMISS_STORAGE_KEY = `palpagos_notice_dismissed_${APP_VERSION}`;
const noticeDismissed = ref(
  typeof localStorage !== 'undefined' && localStorage.getItem(NOTICE_DISMISS_STORAGE_KEY) === '1'
);
const scopeToActivePlayer = ref(true);

function dismissNoticeBar() {
  noticeDismissed.value = true;
  try {
    localStorage.setItem(NOTICE_DISMISS_STORAGE_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

const LANG_STORAGE_KEY = 'palpagos_lang_v1';
const initialLang: 'zh' | 'en' =
  typeof localStorage !== 'undefined' && localStorage.getItem(LANG_STORAGE_KEY) === 'en' ? 'en' : 'zh';
const lang = ref<'zh' | 'en'>(initialLang);
const isZh = computed(() => lang.value === 'zh');

const langDropdownOptions = computed<DropdownOption[]>(() => [
  { label: `${lang.value === 'zh' ? '✓ ' : '   '}简体中文`, key: 'zh' },
  { label: `${lang.value === 'en' ? '✓ ' : '   '}English`, key: 'en' },
]);

function applyLangDocumentMeta(next: 'zh' | 'en') {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = next === 'en' ? 'en' : 'zh-CN';
    document.title =
      next === 'en'
        ? 'Palpagos Atlas · Palworld 1.1 Save & Breeding Workbench'
        : '帕洛斯图志 · 幻兽帕鲁 1.1 存档与配种工作台';
  }
}

function onSelectLang(next: string) {
  if (next !== 'zh' && next !== 'en') return;
  const changed = lang.value !== next;
  lang.value = next;
  try {
    localStorage.setItem(LANG_STORAGE_KEY, next);
  } catch {
    // ignore storage errors
  }
  applyLangDocumentMeta(next);
  if (changed && uploadHint.value) {
    uploadHint.value = null;
  }
}

watch(lang, (next) => applyLangDocumentMeta(next), { immediate: true });

const naiveLocale = computed(() => (lang.value === 'en' ? enUS : zhCN));
const naiveDateLocale = computed(() => (lang.value === 'en' ? dateEnUS : dateZhCN));
const previewLevelOverride = ref<number | null>(null);
const showDesktopLevelPopover = ref(false);
const showMobileLevelPopover = ref(false);
const toast = useToast();

watch(activeTab, () => {
  showDesktopLevelPopover.value = false;
  showMobileLevelPopover.value = false;
});
const gameData = ref<GameDataBundle>(DEMO_GAME_DATA);
const dataSourceLoaded = ref(false);
const defaultDemoSave = ref<ParsedSaveContract>(DEMO_SAVE_SNAPSHOT);
const currentSave = ref<ParsedSaveContract>(DEMO_SAVE_SNAPSHOT);
const isRealSaveLoaded = ref(false);
const parsingSave = ref(false);
const selectedPlayerUid = ref(DEMO_SAVE_SNAPSHOT.defaultPlayerUid);
const fileInputRef = ref<HTMLInputElement | null>(null);
const folderInputRef = ref<HTMLInputElement | null>(null);
const draggingOver = ref(false);
let dragDepth = 0;
const pendingBundle = ref<SaveInputFileBundle>({ playerSavs: [] });
const loadedSnapshots = ref<Array<{ id: string; worldName: string; inGameDay: number; palCount: number; contract: ParsedSaveContract }>>([]);
const uploadHint = ref<string | null>(null);
const uploadHintType = ref<'info' | 'success' | 'warning' | 'error'>('info');
let parseSeq = 0;

// 本机只读微服（pal-save-cli serve）实时跟进状态
const bridgeConnected = ref(false);
const bridgeVersion = ref<string | null>(null);
const bridgeOfflineWeb = ref(false);
const bridgeSupportsSelfUpdate = ref(false);
const bridgeSupportsSaveRootConfig = ref(false);
const bridgeSaveRootInfo = ref<LocalBridgeSaveRootInfo | null>(null);
const showSaveRootModal = ref(false);
const saveRootNoticeDismissed = ref(false);
let hasAutoPromptedSaveRoot = false;
const bridgePid = ref<number | null>(null);
const bridgeProbing = ref(false);
const bridgeAutoFollow = ref(true);
const bridgeWorlds = ref<LocalBridgeWorldSummary[]>([]);
const selectedBridgeWorldId = ref('');
const bridgeLastSyncLabel = ref('');
let bridgeWatcher: LocalBridgeWatcher | null = null;
let bridgeWorldSwitchSeq = 0;
let bridgeInitSeq = 0;
let lastAppliedBridgeWorldId = '';

// 本机在线一键热更新状态
const updateApplying = ref(false);
const updateStatus = ref<LocalBridgeUpdateStatus | null>(null);
const updateError = ref<string | null>(null);
let updateRunSeq = 0;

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
    const rest = loadedSnapshots.value.filter((s) => s.id !== snapId);
    loadedSnapshots.value = [
      {
        id: snapId,
        worldName: parsed.worldMeta.worldName,
        inGameDay: parsed.worldMeta.inGameDay,
        palCount: parsed.pals.length,
        contract: parsed,
      },
      ...rest,
    ].slice(0, 6);
    selectedSnapshotId.value = snapId;
  } else {
    selectedSnapshotId.value = '';
  }
  if (!preserveContext) {
    highlightedPalId.value = undefined;
    navIsCrossJump.value = false;
  }
  const hasPrevPlayer =
    preserveContext && parsed.players.some((p) => p.playerUid === selectedPlayerUid.value);
  if (!hasPrevPlayer) {
    selectedPlayerUid.value =
      parsed.defaultPlayerUid || parsed.players[0]?.playerUid || DEMO_SAVE_SNAPSHOT.defaultPlayerUid;
  }
  if (activeOverlay.value?.kind === 'poster' && activeOverlay.value.palInstanceId) {
    syncOverlayRefs(activeOverlay.value);
  }

  const parts = parsed.worldMeta.loadedParts;
  const firstWarn = parsed.warnings[0];
  const firstWarnEn = firstWarn
    ? /[\u4e00-\u9fff]/.test(firstWarn.message)
      ? firstWarn.code
      : firstWarn.message
    : '';
  const warnSuffix =
    parsed.warnings.length > 0
      ? isZh.value
        ? `；另有 ${parsed.warnings.length} 条可恢复提示（${firstWarn.message}）`
        : `; ${parsed.warnings.length} recoverable warning(s) (${firstWarnEn})`
      : '';
  const sourceLabel = source === 'bridge'
    ? (isZh.value ? '本机自动跟进' : 'Local live sync')
    : (isZh.value ? '本地只读解析' : 'Local read-only parser');

  if (parts.hasLevelSav && !parts.hasPlayerSav) {
    uploadHintType.value = 'warning';
    uploadHint.value = isZh.value
      ? `${sourceLabel}「${parsed.worldMeta.worldName}」主档（${parsed.pals.length} 只帕鲁 · ${parsed.baseCamps.length} 座据点 · 耗时 ${parsed.worldMeta.parseDurationMs} ms），但尚未载入 Players/*.sav，可继续补拖 Players 文件夹以补齐翠叶鼠/传送点/1.1 任务进度${warnSuffix}。`
      : `${sourceLabel} loaded "${parsed.worldMeta.worldName}" (${parsed.pals.length} Pals · ${parsed.baseCamps.length} bases · ${parsed.worldMeta.parseDurationMs} ms) without Players/*.sav. Drop your Players folder to add Effigies, Fast Travel, and 1.1 quest progress${warnSuffix}.`;
    toast.warning(
      isZh.value
        ? `已载入主档（${parsed.pals.length} 只帕鲁），可补拖 Players 文件夹补齐个人进度`
        : `World loaded (${parsed.pals.length} Pals). Drop Players/ to add personal progress.`
    );
  } else if (parsed.warnings.length > 0) {
    uploadHintType.value = 'warning';
    uploadHint.value = isZh.value
      ? `已通过${sourceLabel}载入「${parsed.worldMeta.worldName}」：${parsed.pals.length} 只帕鲁 · ${parsed.baseCamps.length} 座据点 · ${parsed.guilds.length} 个公会（${parsed.worldMeta.compression}，耗时 ${parsed.worldMeta.parseDurationMs} ms）${warnSuffix}。`
      : `Loaded "${parsed.worldMeta.worldName}" via ${sourceLabel}: ${parsed.pals.length} Pals · ${parsed.baseCamps.length} bases · ${parsed.guilds.length} guild(s) (${parsed.worldMeta.compression}, ${parsed.worldMeta.parseDurationMs} ms)${warnSuffix}.`;
    toast.warning(
      isZh.value
        ? `已载入「${parsed.worldMeta.worldName}」（含 ${parsed.warnings.length} 条可恢复提示）`
        : `Loaded "${parsed.worldMeta.worldName}" (${parsed.warnings.length} warning(s))`
    );
  } else if (source === 'wasm') {
    uploadHintType.value = 'success';
    uploadHint.value = isZh.value
      ? `已载入「${parsed.worldMeta.worldName}」：${parsed.pals.length} 只帕鲁 · ${parsed.baseCamps.length} 座据点 · ${parsed.guilds.length} 个公会（耗时 ${parsed.worldMeta.parseDurationMs} ms）。`
      : `Loaded "${parsed.worldMeta.worldName}": ${parsed.pals.length} Pals · ${parsed.baseCamps.length} bases · ${parsed.guilds.length} guild(s) (${parsed.worldMeta.parseDurationMs} ms).`;
    toast.success(
      isZh.value
        ? `已载入「${parsed.worldMeta.worldName}」：${parsed.pals.length} 只帕鲁 · ${parsed.baseCamps.length} 座据点`
        : `Loaded "${parsed.worldMeta.worldName}": ${parsed.pals.length} Pals · ${parsed.baseCamps.length} bases`
    );
  } else {
    // 本机自动跟进正常读档时不弹出占屏绿条，由顶部状态栏与轻量胶囊提示
    uploadHint.value = null;
    if (!preserveContext) {
      toast.success(
        isZh.value
          ? `已同步本机存档「${parsed.worldMeta.worldName}」：${parsed.pals.length} 只帕鲁`
          : `Synced local save "${parsed.worldMeta.worldName}": ${parsed.pals.length} Pals`
      );
    }
  }
}

async function initOrRefreshBridge(manualProbe = false) {
  const initSeq = ++bridgeInitSeq;
  bridgeProbing.value = true;
  try {
    const health = await probeLocalBridge();
    if (initSeq !== bridgeInitSeq) return;
    if (!health) {
      bridgeConnected.value = false;
      bridgeVersion.value = null;
      bridgeOfflineWeb.value = false;
      bridgeSupportsSelfUpdate.value = false;
      bridgeSupportsSaveRootConfig.value = false;
      bridgeSaveRootInfo.value = null;
      bridgePid.value = null;
      bridgeWatcher?.stop();
      bridgeWatcher = null;
      if (manualProbe) {
        toast.warning(
          isZh.value
            ? '未检测到本机服务：请先双击运行 palpagos-atlas.exe，或直接拖入存档文件夹'
            : 'Local bridge not detected: launch palpagos-atlas.exe or drop your save folder directly',
          4500
        );
      }
      return;
    }

    bridgeConnected.value = true;
    if (manualProbe) {
      toast.success(
        isZh.value
          ? `已连接本机自动跟进服务（v${health.version}）`
          : `Connected to local live-sync service (v${health.version})`
      );
    }
    bridgeVersion.value = health.version;
    bridgeOfflineWeb.value = Boolean(health.offlineWeb);
    bridgeSupportsSelfUpdate.value = Boolean(health.supportsSelfUpdate);
    bridgeSupportsSaveRootConfig.value = Boolean(health.supportsSaveRootConfig);
    bridgePid.value = health.pid ?? null;
    if (health.supportsSaveRootConfig) {
      fetchBridgeSaveRoot()
        .then((sr) => {
          if (initSeq === bridgeInitSeq) bridgeSaveRootInfo.value = sr;
        })
        .catch(() => {
          // ignore
        });
    } else {
      bridgeSaveRootInfo.value = null;
    }
    const list = await listBridgeWorlds();
    if (initSeq !== bridgeInitSeq) return;
    bridgeWorlds.value = list.worlds;
    if (list.worlds.length === 0) {
      selectedBridgeWorldId.value = '';
      bridgeWatcher?.stop();
      bridgeWatcher = null;
      if (
        bridgeSupportsSaveRootConfig.value &&
        (manualProbe ||
          (!isRealSaveLoaded.value &&
            !parsingSave.value &&
            !hasAutoPromptedSaveRoot &&
            !activeOverlay.value &&
            !showPosterModal.value &&
            !showChangelogModal.value &&
            !showQuickSearch.value))
      ) {
        hasAutoPromptedSaveRoot = true;
        showSaveRootModal.value = true;
      } else if (manualProbe) {
        toast.warning(
          isZh.value
            ? '本机伴侣已连接，但当前目录下未找到 Level.sav；可直接把世界文件夹拖进网页，或更新至最新版在网页内设置目录'
            : 'Local bridge connected, but no Level.sav was found in the mounted folder. Drop your world folder or update the bridge to configure the folder in-app.',
          5500
        );
      }
      return;
    }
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
        onWorldsChanged: () => {
          void initOrRefreshBridge(false);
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
    if (initSeq !== bridgeInitSeq) return;
    if (manualProbe) {
      uploadHintType.value = 'warning';
      uploadHint.value = isZh.value
        ? `连接本机跟进服务失败：${err instanceof Error ? err.message : String(err)}`
        : `Failed to connect local bridge: ${err instanceof Error ? err.message : String(err)}`;
    }
  } finally {
    if (initSeq === bridgeInitSeq) {
      bridgeProbing.value = false;
    }
  }
}

async function refreshBridgeNow() {
  if (!bridgeConnected.value) {
    await initOrRefreshBridge(true);
    return;
  }
  const seq = ++bridgeWorldSwitchSeq;
  bridgeProbing.value = true;
  try {
    const list = await listBridgeWorlds();
    if (seq !== bridgeWorldSwitchSeq) return;
    bridgeWorlds.value = list.worlds;
    if (list.worlds.length === 0) {
      selectedBridgeWorldId.value = '';
      bridgeWatcher?.stop();
      bridgeWatcher = null;
      toast.warning(
        isZh.value
          ? '当前挂载目录下未发现 Level.sav，请确认选到 SaveGames\\0 或含 Level.sav 的世界文件夹（或直接拖入浏览器）'
          : 'No Level.sav found in the mounted directory. Point to SaveGames\\0 or a world folder (or drop it into the browser).',
        5000
      );
      return;
    }
    const wid = selectedBridgeWorldId.value || list.defaultWorldId || list.worlds[0]?.worldId || '';
    if (wid) selectedBridgeWorldId.value = wid;
    const res = await fetchBridgeSave({
      worldId: wid || undefined,
      speciesList: gameData.value.species,
    });
    if (seq !== bridgeWorldSwitchSeq) return;
    if (res.status === 'modified') {
      bridgeLastSyncLabel.value = formatSyncTime();
      bridgeWatcher?.syncFingerprint(res.worldId || wid, res.fingerprint);
      applyParsedSaveContract(res.contract, 'bridge', res.worldId || wid);
      toast.success(isZh.value ? `已刷新本机存档（${bridgeLastSyncLabel.value}）` : `Refreshed local save (${bridgeLastSyncLabel.value})`);
    } else {
      toast.info(isZh.value ? '当前本机存档已是最新，暂无新变动' : 'Local save is already up to date');
    }
  } catch (err) {
    if (seq !== bridgeWorldSwitchSeq) return;
    uploadHintType.value = 'warning';
    uploadHint.value = isZh.value
      ? `手动刷新本机存档失败：${err instanceof Error ? err.message : String(err)}`
      : `Failed to refresh local save: ${err instanceof Error ? err.message : String(err)}`;
    toast.error(isZh.value ? '刷新本机存档失败，请确认本机服务仍在运行' : 'Refresh failed—ensure the local bridge is running');
  } finally {
    if (seq === bridgeWorldSwitchSeq) {
      bridgeProbing.value = false;
    }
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
      bridgeWatcher?.syncFingerprint(res.worldId || worldId, res.fingerprint);
      applyParsedSaveContract(res.contract, 'bridge', res.worldId || worldId);
    }
  } catch (err) {
    if (seq === bridgeWorldSwitchSeq) {
      uploadHintType.value = 'warning';
      uploadHint.value = isZh.value
        ? `切换本机世界失败：${err instanceof Error ? err.message : String(err)}`
        : `Failed to switch world: ${err instanceof Error ? err.message : String(err)}`;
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
      toast.success(isZh.value ? '已开启自动跟进读档（游戏保存后自动刷新）' : 'Live sync enabled (refreshes when game saves)');
    } else {
      void initOrRefreshBridge(true);
    }
  } else {
    bridgeWatcher?.stop();
    toast.info(isZh.value ? '已暂停自动跟进，可随时点击「刷新存档」手动同步' : 'Live sync paused—click Refresh anytime');
  }
}

function openSaveRootModal() {
  showSaveRootModal.value = true;
}

async function onSaveRootApplied(payload: {
  displayPath: string;
  source: SaveRootSource;
  worldCount: number;
  defaultWorldId: string | null;
  worlds: LocalBridgeWorldSummary[];
}) {
  bridgeInitSeq++;
  const seq = ++bridgeWorldSwitchSeq;
  bridgeWorlds.value = payload.worlds;
  saveRootNoticeDismissed.value = false;
  showSaveRootModal.value = false;
  bridgeAutoFollow.value = true;

  const targetWorldId = payload.defaultWorldId ?? payload.worlds[0]?.worldId ?? '';
  selectedBridgeWorldId.value = targetWorldId;

  if (bridgeSupportsSaveRootConfig.value) {
    fetchBridgeSaveRoot()
      .then((sr) => {
        if (seq === bridgeWorldSwitchSeq) {
          bridgeSaveRootInfo.value = sr;
        }
      })
      .catch(() => {});
  }

  bridgeWatcher?.stop();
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
    onWorldsChanged: () => {
      void initOrRefreshBridge(false);
    },
  });

  if (targetWorldId) {
    bridgeProbing.value = true;
    try {
      const res = await fetchBridgeSave({
        worldId: targetWorldId,
        speciesList: gameData.value.species,
      });
      if (seq === bridgeWorldSwitchSeq && res.status === 'modified') {
        bridgeLastSyncLabel.value = formatSyncTime();
        bridgeWatcher?.syncFingerprint(res.worldId || targetWorldId, res.fingerprint);
        applyParsedSaveContract(res.contract, 'bridge', res.worldId || targetWorldId);
      }
    } catch {
      // 交由 watcher 重试
    } finally {
      if (seq === bridgeWorldSwitchSeq) {
        bridgeProbing.value = false;
      }
    }
  }

  if (seq !== bridgeWorldSwitchSeq) return;
  if (bridgeAutoFollow.value) {
    bridgeWatcher.start();
  }
  toast.success(
    isZh.value
      ? `已挂载存档目录并开启自动跟进（发现 ${payload.worldCount} 个世界）`
      : `Save folder applied & live sync started (${payload.worldCount} world(s))`,
    4000
  );
}

const bridgeWorldOptions = computed(() =>
  bridgeWorlds.value.map((w) => ({
    label: isZh.value
      ? `${w.worldName} · 第${w.inGameDay}天`
      : `${w.worldName} · Day ${w.inGameDay}`,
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
  let remoteSourceHit: string | null = null;
  try {
    const isLocalHost =
      typeof window !== 'undefined' &&
      (window.location.hostname === '127.0.0.1' ||
        window.location.hostname === 'localhost' ||
        window.location.protocol === 'file:');

    const localData = await fetchJsonWithTimeout<VersionManifest>('./version.json', 2500);
    if (localData && (!remoteManifest.value || compareSemver(localData.version, remoteManifest.value.version) >= 0)) {
      remoteManifest.value = localData;
    }

    if (preferRemote || isLocalHost) {
      const currentKnownVer = remoteManifest.value?.version ?? APP_VERSION;
      // 本机服务已连接时优先通过本地桥接拉取 CNB 国内镜像（规避浏览器 CORS 拦截），失败再回退网页直连源
      if (bridgeConnected.value) {
        const viaBridge = await fetchBridgeRemoteManifest<VersionManifest>(undefined, 14000, preferRemote);
        if (viaBridge?.manifest?.version) {
          remoteSourceHit =
            viaBridge.source === 'CNB' ? (isZh.value ? 'CNB 国内镜像' : 'CNB Mirror') : viaBridge.source;
          if (compareSemver(viaBridge.manifest.version, currentKnownVer) > 0 || !remoteManifest.value) {
            remoteManifest.value = viaBridge.manifest;
          }
        }
      }
      if (!remoteSourceHit) {
        for (const ep of REMOTE_VERSION_ENDPOINTS.slice(1)) {
          const remote = await fetchJsonWithTimeout<VersionManifest>(ep.url, 3800);
          if (remote && remote.version) {
            remoteSourceHit = ep.label;
            if (compareSemver(remote.version, currentKnownVer) > 0 || !remoteManifest.value) {
              remoteManifest.value = remote;
            }
            break;
          }
        }
      }
    }

    if (preferRemote) {
      const latestVer = remoteManifest.value?.version ?? APP_VERSION;
      if (hasAppUpdate.value || hasCliUpdate.value) {
        const canSelfUpdate = bridgeConnected.value && bridgeSupportsSelfUpdate.value;
        toast.info(
          isZh.value
            ? canSelfUpdate
              ? `发现新版本 v${latestVer}，可直接在弹窗内一键更新`
              : `发现新版本 v${latestVer}，请在弹窗内下载最新便携包`
            : canSelfUpdate
              ? `Update v${latestVer} available—click Update Now inside the dialog`
              : `Update v${latestVer} available—download the latest portable zip from the dialog`,
          4200
        );
      } else if (remoteSourceHit) {
        toast.success(
          isZh.value
            ? `检查完成：当前已是最新版本 v${APP_VERSION}（来源：${remoteSourceHit}）`
            : `Up to date: v${APP_VERSION} (via ${remoteSourceHit})`
        );
      } else {
        toast.warning(
          isZh.value
            ? `远端版本源暂不可达，已核对本地清单（v${APP_VERSION}）`
            : `Remote manifest unreachable; checked local version (v${APP_VERSION})`
        );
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
  return compareSemver(targetVer, bridgeVersion.value) > 0;
});

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitBridgeHotRestartAndReload(runSeq: number, prevPid: number | null, initialSawDisconnect: boolean) {
  updateStatus.value = {
    stage: 'restarting',
    percent: Math.max(initialSawDisconnect ? 96 : 94, updateStatus.value?.percent ?? 94),
    running: true,
    message: initialSawDisconnect
      ? (isZh.value ? '本机服务重启中，等待新版程序重新上线…' : 'Restarting local bridge, waiting for new build…')
      : (isZh.value ? '正在替换文件并热重启本机服务，等待重新连接…' : 'Replacing files and restarting local bridge…'),
    source: updateStatus.value?.source ?? null,
    targetVersion: updateStatus.value?.targetVersion ?? remoteManifest.value?.version ?? null,
    loadedBytes: updateStatus.value?.loadedBytes ?? 0,
    totalBytes: updateStatus.value?.totalBytes ?? 0,
    error: null,
  };

  for (let attempt = 0; attempt < 60; attempt++) {
    if (runSeq !== updateRunSeq) return;
    await sleepMs(500);
    if (runSeq !== updateRunSeq) return;

    const health = await probeLocalBridge(undefined, 1200);
    if (!health) {
      updateStatus.value = {
        ...(updateStatus.value as LocalBridgeUpdateStatus),
        percent: 96,
        message: isZh.value ? '本机服务重启中，等待新版程序重新上线…' : 'Restarting local bridge, waiting for new build…',
      };
      continue;
    }

    // 若旧进程 PID 仍未变化，绝不能仅凭单次网络波动就提前重载网页；
    // 必须检查状态，只有确认 stage === 'done'（纯前端增量热更新无需换 PID）才重载
    if (prevPid !== null && health.pid === prevPid) {
      let uiOnlyDone = false;
      try {
        const cur = await fetchBridgeUpdateStatus(undefined, 1500);
        if (cur.stage === 'error') {
          updateError.value = cur.error || cur.message || (isZh.value ? '在线更新失败' : 'Online update failed');
          updateStatus.value = cur;
          updateApplying.value = false;
          if (bridgeAutoFollow.value) bridgeWatcher?.start();
          return;
        }
        if (cur.stage === 'up_to_date') {
          updateStatus.value = cur;
          updateApplying.value = false;
          if (bridgeAutoFollow.value) bridgeWatcher?.start();
          return;
        }
        if (cur.stage === 'done') {
          uiOnlyDone = true;
        } else {
          updateStatus.value = cur;
        }
      } catch {
        // 服务可能正在切换进程，等待下一次探活
      }
      if (!uiOnlyDone) {
        continue;
      }
    }

    // 新进程已响应：核查最终状态（防止替换失败回滚重启旧进程时误刷新）
    try {
      const postStatus = await fetchBridgeUpdateStatus(undefined, 1800);
      if (postStatus.stage === 'error') {
        updateError.value = postStatus.error || postStatus.message || (isZh.value ? '更新替换失败，已自动回滚至原版本。' : 'Update replace failed and rolled back to previous version.');
        updateStatus.value = postStatus;
        updateApplying.value = false;
        bridgeVersion.value = health.version;
        bridgePid.value = health.pid ?? null;
        if (bridgeAutoFollow.value) bridgeWatcher?.start();
        return;
      }
    } catch {
      // 忽略单次状态读取异常，服务已健康上线
    }

    updateStatus.value = {
      ...(updateStatus.value as LocalBridgeUpdateStatus),
      stage: 'done',
      percent: 100,
      running: false,
      message: isZh.value
        ? `已更新至 v${health.version} 并完成热重启，正在刷新工作台…`
        : `Updated to v${health.version} and restarted. Reloading…`,
    };
    await sleepMs(450);
    if (runSeq === updateRunSeq) {
      window.location.reload();
    }
    return;
  }

  if (runSeq === updateRunSeq) {
    updateError.value = isZh.value
      ? '热重启等待超时，请手动双击目录内 palpagos-atlas.exe 启动后刷新页面。'
      : 'Restart timed out. Relaunch palpagos-atlas.exe manually and refresh.';
    updateApplying.value = false;
    if (bridgeAutoFollow.value) bridgeWatcher?.start();
  }
}

async function startBridgeOnlineUpdate(force = false) {
  if (updateApplying.value) return;
  openChangelogModal();
  if (!bridgeConnected.value || !bridgeSupportsSelfUpdate.value) {
    updateError.value = isZh.value
      ? '当前未连接到支持一键热更新的本机服务，请先下载最新便携包或运行「一键更新工作台.bat」。'
      : 'Not connected to a self-updating local bridge. Download the latest portable zip to update.';
    return;
  }

  const runSeq = ++updateRunSeq;
  const prevPid = bridgePid.value;
  updateError.value = null;
  updateApplying.value = true;
  updateStatus.value = {
    stage: 'checking',
    percent: 5,
    running: true,
    message: isZh.value ? '正在启动本机在线更新程序…' : 'Starting local updater…',
    source: null,
    targetVersion: remoteManifest.value?.version ?? null,
    loadedBytes: 0,
    totalBytes: 0,
    error: null,
  };

  // 更新期间暂停存档轮询，避免重启瞬间产生噪声提示
  bridgeWatcher?.stop();

  try {
    const res = await triggerBridgeOnlineUpdate({ force });
    if (runSeq !== updateRunSeq) return;
    if (res.status) {
      updateStatus.value = res.status;
    }
  } catch (err) {
    if (runSeq !== updateRunSeq) return;
    updateError.value = err instanceof Error ? err.message : String(err);
    updateApplying.value = false;
    if (bridgeAutoFollow.value) bridgeWatcher?.start();
    return;
  }

  // 持续轮询下载与校验进度，直到完成、失败或进入热重启重连阶段
  const deadline = Date.now() + 5 * 60 * 1000;
  let consecutivePollErrors = 0;
  while (runSeq === updateRunSeq && Date.now() < deadline) {
    await sleepMs(400);
    if (runSeq !== updateRunSeq) return;
    try {
      const st = await fetchBridgeUpdateStatus(undefined, 2000);
      if (runSeq !== updateRunSeq) return;
      consecutivePollErrors = 0;
      updateStatus.value = st;

      if (st.stage === 'up_to_date') {
        updateApplying.value = false;
        if (bridgeAutoFollow.value) bridgeWatcher?.start();
        return;
      }
      if (st.stage === 'error') {
        updateError.value = st.error || st.message || (isZh.value ? '在线更新失败' : 'Online update failed');
        updateApplying.value = false;
        if (bridgeAutoFollow.value) bridgeWatcher?.start();
        return;
      }
      if (st.stage === 'done') {
        await sleepMs(400);
        if (runSeq === updateRunSeq) window.location.reload();
        return;
      }
      if (st.stage === 'restarting') {
        await waitBridgeHotRestartAndReload(runSeq, prevPid, false);
        return;
      }
    } catch {
      consecutivePollErrors++;
      // 单次状态轮询超时不能误判旧进程已退出：先探测 /api/health，仅在进程真失联或连续 3 次失败后转入热重启等待
      const alive = consecutivePollErrors < 3 ? await probeLocalBridge(undefined, 1200) : null;
      if (alive && consecutivePollErrors < 3) {
        continue;
      }
      await waitBridgeHotRestartAndReload(runSeq, prevPid, !alive);
      return;
    }
  }

  if (runSeq === updateRunSeq) {
    updateError.value = isZh.value
      ? '等待更新响应超时，请稍后重试或手动下载安装包。'
      : 'Update timed out. Please retry or download manually.';
    updateApplying.value = false;
    if (bridgeAutoFollow.value) bridgeWatcher?.start();
  }
}

let a11ySuffixObserver: MutationObserver | null = null;

function sanitizeIdleNaiveSuffixA11y(root: ParentNode = document) {
  const nodes = root.querySelectorAll('.n-base-suffix.n-base-loading');
  nodes.forEach((el) => {
    const isActivelySpinning = Boolean(el.querySelector('.n-base-loading__container'));
    if (!isActivelySpinning) {
      if (el.getAttribute('aria-label') === 'loading') el.removeAttribute('aria-label');
      if (el.getAttribute('role') === 'img') el.removeAttribute('role');
      el.setAttribute('aria-hidden', 'true');
    } else {
      el.removeAttribute('aria-hidden');
    }
  });
}

const showQuickSearch = ref(false);

function handleGlobalKeydown(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    showQuickSearch.value = !showQuickSearch.value;
  }
}

function handleQuickSearchSelect(action: QuickSearchResultAction) {
  if (action.kind === 'pal') {
    handleOpenCodexSpecies(action.speciesId);
    return;
  }
  if (action.kind === 'item') {
    handleOpenCodexItem(action.itemId);
    return;
  }
  if (action.kind === 'marker') {
    commitNav({ tab: 'atlas', atlasFocusMarkerGuid: action.guid, overlay: null }, { isCrossJump: true, resetScroll: true });
    return;
  }
  if (action.kind === 'boss') {
    handleOpenBossAudit({ bossId: action.bossId, tierKey: action.tierKey });
    return;
  }
  if (action.kind === 'passive') {
    commitNav({ tab: 'codex', subTab: 'passive', overlay: null }, { isCrossJump: true, resetScroll: true });
    return;
  }
  if (action.kind === 'skill') {
    commitNav({ tab: 'codex', subTab: 'active', overlay: { kind: 'codex_skill', skillId: action.skillId } }, { isCrossJump: true, resetScroll: true });
    return;
  }
  if (action.kind === 'route') {
    commitNav({ tab: action.tab, subTab: action.subTab, overlay: null }, { isCrossJump: true, resetScroll: true });
  }
}

onMounted(async () => {
  if (typeof window !== 'undefined') {
    if ('scrollRestoration' in window.history) {
      try {
        window.history.scrollRestoration = 'manual';
      } catch {
        // ignore
      }
    }
    const rawHash = window.location.hash;
    const stateSnap = isAppNavSnapshot(window.history.state) ? window.history.state : null;
    const initSnap =
      stateSnap && (!rawHash || buildNavHash(stateSnap) === rawHash)
        ? stateSnap
        : createInitialNavSnapshot(rawHash);
    isApplyingPopState = true;
    applySnapshotToVue(initSnap, { restoreScroll: false });
    isApplyingPopState = false;
    try {
      window.history.replaceState(JSON.parse(JSON.stringify(initSnap)), '', buildNavHash(initSnap));
    } catch {
      // ignore
    }
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleGlobalKeydown);
    window.addEventListener('scroll', onWindowScrollRecord, { passive: true });
    window.addEventListener('wheel', cancelScrollRestoreOnUserInput, { passive: true });
    window.addEventListener('touchstart', cancelScrollRestoreOnUserInput, { passive: true });
    window.addEventListener('dragend', onWindowDragEnd);
  }
  sanitizeIdleNaiveSuffixA11y();
  if (typeof MutationObserver !== 'undefined') {
    a11ySuffixObserver = new MutationObserver(() => sanitizeIdleNaiveSuffixA11y());
    a11ySuffixObserver.observe(document.body, { childList: true, subtree: true });
  }
  try {
    const [gameResp, demoResp] = await Promise.all([
      fetch('./data/game/game_data.json').catch(() => null),
      fetch('./data/game/demo_save.json').catch(() => null),
    ]);
    if (gameResp && gameResp.ok) {
      const realBundle = (await gameResp.json()) as GameDataBundle;
      gameData.value = realBundle;
      dataSourceLoaded.value = true;
      if (isRealSaveLoaded.value) {
        currentSave.value = normalizeParsedContract({ ...currentSave.value }, realBundle.species);
      }
    }
    if (demoResp && demoResp.ok) {
      const rawDemo = (await demoResp.json()) as ParsedSaveContract;
      const normalizedDemo = normalizeParsedContract(rawDemo, gameData.value.species);
      defaultDemoSave.value = normalizedDemo;
      if (!isRealSaveLoaded.value) {
        currentSave.value = normalizedDemo;
        selectedPlayerUid.value =
          normalizedDemo.defaultPlayerUid || normalizedDemo.players[0]?.playerUid || DEMO_SAVE_SNAPSHOT.defaultPlayerUid;
        if (activeOverlay.value?.kind === 'poster' && activeOverlay.value.palInstanceId) {
          syncOverlayRefs(activeOverlay.value);
        }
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

watch([currentSave, selectedPlayerUid], () => {
  previewLevelOverride.value = null;
});

const effectivePlayer = computed(() => {
  const base = activePlayer.value;
  if (!base || previewLevelOverride.value === null) return base;
  return {
    ...base,
    level: previewLevelOverride.value,
  };
});

const isLevelSimulated = computed(
  () => previewLevelOverride.value !== null && previewLevelOverride.value !== (activePlayer.value?.level ?? 1)
);

const LEVEL_PREVIEW_MARKS = [15, 30, 45, 60, 80] as const;

const activeGuild = computed(() => {
  const playerGuildLower = activePlayer.value?.guildId?.toLowerCase() ?? '';
  const playerUidLower = activePlayer.value?.playerUid?.toLowerCase() ?? '';
  if (playerGuildLower) {
    const byId = currentSave.value.guilds.find((g) => g.guildId.toLowerCase() === playerGuildLower);
    if (byId) return byId;
  }
  const byMember = currentSave.value.guilds.find(
    (g) =>
      g.memberPlayerUids.some((m) => m.toLowerCase() === playerUidLower) ||
      g.adminPlayerUid.toLowerCase() === playerUidLower
  );
  if (byMember) return byMember;
  // 多人/多公会存档中绝不盲目回退 guilds[0] 导致无公会玩家串看他家公会数据
  if (currentSave.value.players.length > 1 || currentSave.value.guilds.length > 1) {
    return undefined;
  }
  return currentSave.value.guilds[0];
});

const effectiveGuild = computed(() =>
  scopeToActivePlayer.value ? activeGuild.value : undefined
);

const isMultiplayerSave = computed(
  () => currentSave.value.players.length > 1 || currentSave.value.guilds.length > 1
);

const resolvedUniqueComboCount = computed(() => {
  const validSpecies = new Set(gameData.value.species.map((s) => s.id.toLowerCase()));
  let count = 0;
  for (const u of gameData.value.uniqueCombos) {
    if (
      validSpecies.has(u.parentA.toLowerCase()) &&
      validSpecies.has(u.parentB.toLowerCase()) &&
      validSpecies.has(u.child.toLowerCase())
    ) {
      count += 1;
    }
  }
  return count;
});

const scopedSave = computed(() =>
  scopeSaveForPlayer(currentSave.value, selectedPlayerUid.value, scopeToActivePlayer.value)
);

const playerOptions = computed(() =>
  currentSave.value.players.map((p) => ({
    label: formatPlayerNickname(p.nickname, lang.value).replace(/（Lv\.\d+）/g, '').trim(),
    value: p.playerUid,
  }))
);

const coreNavItems = computed(() => [
  { id: 'overview' as WorkbenchTab, labelZh: '牧场总览', shortZh: '总览', labelEn: 'Overview', shortEn: 'Home', icon: LayoutDashboard, badge: undefined, hideMobile: false },
  {
    id: 'breeding' as WorkbenchTab,
    labelZh: '配种计算器',
    shortZh: '配种',
    labelEn: 'Breeding',
    shortEn: 'Breed',
    icon: GitFork,
    badge: `${resolvedUniqueComboCount.value}`,
    hideMobile: false,
  },
  {
    id: 'teams' as WorkbenchTab,
    labelZh: '配队与备战',
    shortZh: '配队',
    labelEn: 'Teams & Prep',
    shortEn: 'Teams',
    icon: Swords,
    badge: `${TEAM_PRESETS.length}`,
    hideMobile: false,
  },
  {
    id: 'base' as WorkbenchTab,
    labelZh: '据点产能检查',
    shortZh: '据点',
    labelEn: 'Base Check',
    shortEn: 'Base',
    icon: Factory,
    badge: `${scopedSave.value.baseCamps.length}`,
    hideMobile: false,
  },
]);

const atlasNavItems = computed(() => [
  {
    id: 'atlas' as WorkbenchTab,
    labelZh: '全岛收集地图',
    shortZh: '地图',
    labelEn: 'World Map',
    shortEn: 'Map',
    icon: Compass,
    badge: `${gameData.value.markers.length}`,
    hideMobile: false,
  },
  {
    id: 'guide' as WorkbenchTab,
    labelZh: '游玩攻略',
    shortZh: '攻略',
    labelEn: 'Strategy Guide',
    shortEn: 'Guide',
    icon: BookMarked,
    badge: isZh.value ? '6阶段' : '6',
    hideMobile: false,
  },
  {
    id: 'palbox' as WorkbenchTab,
    labelZh: '帕鲁箱与图纸',
    shortZh: '帕鲁箱',
    labelEn: 'Palbox & Plans',
    shortEn: 'Box',
    icon: Database,
    badge: `${gameData.value.schematics.length}`,
    hideMobile: false,
  },
  {
    id: 'codex' as WorkbenchTab,
    labelZh: '帕鲁百科图鉴',
    shortZh: '图鉴',
    labelEn: 'Wiki & Codex',
    shortEn: 'Codex',
    icon: BookOpen,
    badge: `${gameData.value.species.length}`,
    hideMobile: false,
  },
]);

function switchTab(next: WorkbenchTab, pushBack = false) {
  const fromOverlay = Boolean(currentNavSnap.overlay);
  commitNav(
    {
      tab: next,
      subTab: getActiveSubTabFor(next),
      overlay: null,
    },
    {
      replace: fromOverlay && navOverlayDepth.value === 1,
      isCrossJump: pushBack,
      resetScroll: true,
    }
  );
}

function goBack() {
  stepBackHistory();
}

function handleLocatePal(pal: ParsedPalInstance) {
  const fromOverlay = Boolean(currentNavSnap.overlay);
  commitNav(
    {
      tab: 'palbox',
      subTab: 'palbox',
      highlightedPalId: pal.instanceId,
      overlay: null,
    },
    {
      replace: fromOverlay && navOverlayDepth.value === 1,
      isCrossJump: true,
      resetScroll: true,
    }
  );
  toast.info(isZh.value ? '已在帕鲁箱高亮定位该帕鲁' : 'Highlighted Pal in Palbox');
}

function handleOpenCodexSpecies(speciesId: string) {
  commitNav({
    ...currentNavSnap,
    overlay: { kind: 'pal', speciesId },
  });
}

function handleOpenCodexItem(itemId: string) {
  commitNav({
    ...currentNavSnap,
    overlay: { kind: 'item', itemId },
  });
}

function handleOpenWikiPalModal(speciesId: string) {
  commitNav({
    ...currentNavSnap,
    overlay: { kind: 'codex_pal', speciesId },
  });
}

function handleOpenWikiSkillModal(skillId: string) {
  commitNav({
    ...currentNavSnap,
    overlay: { kind: 'codex_skill', skillId },
  });
}

function handleOpenFullCodexSpecies(speciesId: string) {
  const fromOverlay = Boolean(currentNavSnap.overlay);
  commitNav(
    {
      tab: 'codex',
      subTab: 'paldex',
      codexInitialSpeciesId: speciesId,
      overlay: null,
    },
    {
      replace: fromOverlay && navOverlayDepth.value === 1,
      isCrossJump: true,
      resetScroll: true,
    }
  );
  commitNav({
    ...currentNavSnap,
    overlay: { kind: 'codex_pal', speciesId },
  });
}

function handleOpenFullCodexItem(itemId: string) {
  const fromOverlay = Boolean(currentNavSnap.overlay);
  commitNav(
    {
      tab: 'codex',
      subTab: 'items',
      codexInitialItemId: itemId,
      overlay: null,
    },
    {
      replace: fromOverlay && navOverlayDepth.value === 1,
      isCrossJump: true,
      resetScroll: true,
    }
  );
}

function handleOpenMapLayer(layer: MapMarkerType) {
  commitNav(
    {
      tab: 'atlas',
      atlasFocusLayer: layer,
      overlay: null,
    },
    { isCrossJump: true, resetScroll: true }
  );
}

function handleOpenSkillGuide() {
  commitNav(
    {
      tab: 'codex',
      subTab: 'active',
      overlay: null,
    },
    { isCrossJump: true, resetScroll: true }
  );
}

function handleOpenBossAudit(payload: { bossId: string; tierKey?: EndgameDifficultyKey }) {
  commitNav(
    {
      tab: 'teams',
      subTab: 'supreme',
      teamsInitialBossId: payload.bossId,
      teamsInitialTierKey: payload.tierKey,
      overlay: null,
    },
    { isCrossJump: true, resetScroll: true }
  );
}

function handleOpenCodexCatchable() {
  codexInitialLevelBand.value = 'catchable';
  crossNavTick.value++;
  commitNav(
    {
      tab: 'codex',
      subTab: 'paldex',
      overlay: null,
    },
    { isCrossJump: true, resetScroll: true }
  );
}

function handleOpenEarlyPicks() {
  crossNavTick.value++;
  commitNav(
    {
      tab: 'teams',
      subTab: 'early',
      overlay: null,
    },
    { isCrossJump: true, resetScroll: true }
  );
}

function handleCodexBreedTarget(speciesId: string, passives?: string[]) {
  const fromOverlay = Boolean(currentNavSnap.overlay);
  commitNav(
    {
      tab: 'breeding',
      subTab: 'breeding',
      breedingPresetSpeciesId: speciesId,
      breedingPresetPassives: passives && passives.length > 0 ? passives.slice(0, 4) : undefined,
      overlay: null,
    },
    {
      replace: fromOverlay && navOverlayDepth.value === 1,
      isCrossJump: true,
      resetScroll: true,
    }
  );
  const hit = gameData.value.species.find((s) => s.id.toLowerCase() === speciesId.toLowerCase());
  const name = hit ? (isZh.value ? hit.nameZh : hit.nameEn) : speciesId;
  toast.info(
    isZh.value
      ? passives && passives.length > 0
        ? `已填入「${name}」与 ${Math.min(4, passives.length)} 条推荐词条`
        : `已将「${name}」设为多代词条配种目标`
      : passives && passives.length > 0
        ? `Loaded ${name} with ${Math.min(4, passives.length)} target passives`
        : `Set ${name} as breeding target`
  );
}

function handleOpenBreedingLookup(speciesId: string, mode: 'reverse' | 'forward' | 'chain' = 'reverse') {
  const fromOverlay = Boolean(currentNavSnap.overlay);
  commitNav(
    {
      tab: 'breeding',
      subTab: 'lookup',
      breedingLookupMode: mode,
      breedingLookupSpeciesId: speciesId,
      overlay: null,
    },
    {
      replace: fromOverlay && navOverlayDepth.value === 1,
      isCrossJump: true,
      resetScroll: true,
    }
  );
  const hit = gameData.value.species.find((s) => s.id.toLowerCase() === speciesId.toLowerCase());
  const name = hit ? (isZh.value ? hit.nameZh : hit.nameEn) : speciesId;
  toast.info(
    isZh.value
      ? mode === 'forward' ? `已带入「${name}」开始正向试配与单亲推演` : `正在查看「${name}」全部可行双亲公式`
      : mode === 'forward' ? `Loaded ${name} for forward pairing` : `Viewing all parent pairs for ${name}`
  );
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
  toast.success(isZh.value ? '已导出脱敏排查日志（不含任何本机隐私路径）' : 'Exported sanitized diagnostic log (no local paths)');
}

function handleCodexLocateBoss(speciesId: string) {
  const fromOverlay = Boolean(currentNavSnap.overlay);
  const bossMarker = gameData.value.markers.find(
    (m) => m.type === 'field_boss' && m.speciesId?.toLowerCase() === speciesId.toLowerCase()
  );
  commitNav(
    {
      tab: 'atlas',
      atlasFocusMarkerGuid: bossMarker?.guid,
      overlay: null,
    },
    {
      replace: fromOverlay && navOverlayDepth.value === 1,
      isCrossJump: true,
      resetScroll: true,
    }
  );
}

function triggerFileSelect() {
  fileInputRef.value?.click();
}

function triggerFolderSelect() {
  folderInputRef.value?.click();
}

const importSaveOptions = computed<DropdownOption[]>(() => {
  const base: DropdownOption[] = isZh.value
    ? [
        { label: '选择整个世界文件夹（一次性读取）', key: 'pick-folder' },
        { label: '选择单个 / 多个 .sav 文件', key: 'pick-files' },
      ]
    : [
        { label: 'Select World Save Folder (One-Shot)', key: 'pick-folder' },
        { label: 'Select Single / Multiple .sav Files', key: 'pick-files' },
      ];
  if (bridgeConnected.value && bridgeSupportsSaveRootConfig.value) {
    return [
      {
        label: isZh.value
          ? '设置本机自动跟进目录（开服 / 自定义路径）'
          : 'Configure Live-Sync Save Folder (Solo / Server)',
        key: 'config-save-root',
      },
      { type: 'divider', key: 'div-bridge-save-root' },
      ...base,
    ];
  }
  return base;
});

const selectedSnapshotId = ref('');

const snapshotWorldOptions = computed(() =>
  loadedSnapshots.value.map((s) => ({
    label: isZh.value
      ? `${s.worldName}（第${s.inGameDay}天 · ${s.palCount}只帕鲁）`
      : `${s.worldName} (Day ${s.inGameDay} · ${s.palCount} Pals)`,
    value: s.id,
  }))
);

function onSnapshotWorldChange(sid: string) {
  const found = loadedSnapshots.value.find((s) => s.id === sid);
  if (!found) return;
  parseSeq++;
  bridgeWorldSwitchSeq++;
  parsingSave.value = false;
  selectedSnapshotId.value = sid;
  bridgeAutoFollow.value = false;
  bridgeWatcher?.stop();
  currentSave.value = found.contract;
  isRealSaveLoaded.value = true;
  selectedPlayerUid.value =
    found.contract.defaultPlayerUid || found.contract.players[0]?.playerUid || DEMO_SAVE_SNAPSHOT.defaultPlayerUid;
  highlightedPalId.value = undefined;
  navIsCrossJump.value = false;
  uploadHint.value = null;
  if (activeOverlay.value?.kind === 'poster' && activeOverlay.value.palInstanceId) {
    syncOverlayRefs(activeOverlay.value);
  }
}

const hasMobileCmdbarControls = computed(
  () =>
    bridgeConnected.value ||
    snapshotWorldOptions.value.length > 1 ||
    playerOptions.value.length > 1 ||
    isMultiplayerSave.value
);

const moreToolsOptions = computed<DropdownOption[]>(() => {
  const opts: DropdownOption[] = isZh.value
    ? [
        { label: '游玩攻略与机制手册', key: 'nav-guide' },
        { label: '帕鲁箱与图纸', key: 'nav-palbox' },
        { label: '帕鲁百科图鉴', key: 'nav-codex' },
        { type: 'divider', key: 'div-nav' },
        { label: 'Switch to English (EN)', key: 'lang-en' },
        { label: '生成一图流名片', key: 'poster' },
        { label: `版本公告与在线更新 (v${APP_VERSION})`, key: 'changelog' },
        { label: '导出排查日志（不含隐私路径）', key: 'diagnostic' },
      ]
    : [
        { label: 'Strategy Guide', key: 'nav-guide' },
        { label: 'Palbox & Schematics', key: 'nav-palbox' },
        { label: 'Wiki & Codex', key: 'nav-codex' },
        { type: 'divider', key: 'div-nav' },
        { label: '切换为简体中文 (ZH)', key: 'lang-zh' },
        { label: 'Export Ranch Poster', key: 'poster' },
        { label: `Changelog & Updates (v${APP_VERSION})`, key: 'changelog' },
        { label: 'Export Diagnostic Log', key: 'diagnostic' },
      ];
  if (bridgeConnected.value && bridgeSupportsSaveRootConfig.value) {
    opts.splice(4, 0, {
      label: isZh.value ? '设置本机存档目录（自动跟进）' : 'Configure Local Save Folder',
      key: 'config-save-root',
    });
  }
  if (isRealSaveLoaded.value) {
    opts.push({
      label: isZh.value ? '清空并切回 1.1 示范档' : 'Reset to 1.1 Demo Save',
      key: 'reset-demo',
    });
  }
  opts.push({ type: 'divider', key: 'div-links' });
  opts.push({ label: isZh.value ? 'CNB 国内高速镜像下载' : 'CNB Mirror Download', key: 'cnb-download' });
  opts.push({ label: isZh.value ? 'GitHub 问题反馈 / 提建议' : 'GitHub Issues / Feedback', key: 'issues' });
  return opts;
});

function onMoreToolsSelect(key: string) {
  showMoreTools.value = false;
  if (key === 'lang-en') {
    onSelectLang('en');
    return;
  }
  if (key === 'lang-zh') {
    onSelectLang('zh');
    return;
  }
  if (key === 'nav-guide') {
    switchTab('guide');
    return;
  }
  if (key === 'nav-palbox') {
    switchTab('palbox');
    return;
  }
  if (key === 'nav-codex') {
    switchTab('codex');
    return;
  }
  if (key === 'config-save-root') {
    void nextTick(() => openSaveRootModal());
    return;
  }
  if (key === 'poster') {
    void nextTick(() => openRanchPoster());
    return;
  }
  if (key === 'changelog') {
    void nextTick(() => openChangelogModal());
    return;
  }
  if (key === 'diagnostic') {
    exportSanitizedDiagnostic();
    return;
  }
  if (key === 'reset-demo') {
    resetToDemoSave();
    return;
  }
  if (key === 'cnb-download') {
    window.open(
      remoteManifest.value?.cnbReleaseUrl ?? 'https://cnb.cool/dev-null-sec/palpagos-atlas/-/releases',
      '_blank',
      'noopener,noreferrer'
    );
    return;
  }
  if (key === 'issues') {
    window.open('https://github.com/dev-null-sec/palpagos-atlas/issues/new/choose', '_blank', 'noopener,noreferrer');
  }
}

const showSaveRootNoticeBar = computed(
  () =>
    bridgeConnected.value &&
    bridgeWorlds.value.length === 0 &&
    !saveRootNoticeDismissed.value
);

const showNoticeBar = computed(() => {
  if (noticeDismissed.value) return false;
  return hasAppUpdate.value || hasCliUpdate.value;
});

const noticeBarBadge = computed(() => {
  if (hasAppUpdate.value && remoteManifest.value) return `v${remoteManifest.value.version}`;
  if (hasCliUpdate.value && remoteManifest.value) return `v${remoteManifest.value.version}`;
  return `v${APP_VERSION}`;
});

const noticeBarSummary = computed(() => {
  if (hasAppUpdate.value && remoteManifest.value) {
    return isZh.value
      ? `发现新版本：${remoteManifest.value.title}`
      : `New version available: v${remoteManifest.value.version}`;
  }
  if (hasCliUpdate.value && remoteManifest.value && bridgeVersion.value) {
    const cliTargetVer = remoteManifest.value.minCliVersion ?? remoteManifest.value.version;
    return isZh.value
      ? `本机自动跟进程序（v${bridgeVersion.value}）可升级至 v${cliTargetVer}，建议更新至最新离线便携包`
      : `Local bridge (v${bridgeVersion.value}) can update to v${cliTargetVer}.`;
  }
  return isZh.value
    ? (remoteManifest.value?.title ?? '正式版首发：1.1 全面适配、据点产能检测与联机 / Mod 兼容')
    : 'Launch Release: Full 1.1 Support, Base Telemetry & Co-op / Mod Ready';
});

function onImportSaveSelect(key: string) {
  if (key === 'config-save-root') {
    openSaveRootModal();
    return;
  }
  if (key === 'pick-folder') {
    triggerFolderSelect();
    return;
  }
  if (key === 'pick-files') {
    triggerFileSelect();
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

  // 手动拖入文件时自动暂停本机跟进，并作废所有在途桥接请求，避免覆盖玩家手选的存档
  bridgeWorldSwitchSeq++;
  bridgeProbing.value = false;
  bridgeAutoFollow.value = false;
  bridgeWatcher?.stop();

  const seq = ++parseSeq;
  const prevBundle = pendingBundle.value;
  // 立即更新 pendingBundle，防止解析期间玩家连续补拖 Players/*.sav 或 GlobalPalStorage.sav 丢失主档
  pendingBundle.value = bundle;
  parsingSave.value = true;
  uploadHintType.value = 'info';
  uploadHint.value = isZh.value
    ? '正在本地只读解析存档（Web Worker + Rust WASM，不上传任何数据）…'
    : 'Parsing save locally (read-only Web Worker + Rust WASM, no uploads)…';

  try {
    const parsed = await wasmSaveParser.parseFromFiles(bundle, gameData.value.species);
    if (seq !== parseSeq) return;
    applyParsedSaveContract(parsed, 'wasm');
  } catch (err) {
    if (seq !== parseSeq) return;
    pendingBundle.value = prevBundle;
    if (err instanceof WasmSaveParseError && err.code === 'WASM_NOT_BUILT') {
      uploadHintType.value = 'warning';
      uploadHint.value = isZh.value
        ? '已捕获本地 .sav 文件，但浏览器 WASM 解码内核尚未构建；本地开发请先运行 npm run build:wasm（在线版随 CI 自动构建）。'
        : 'Detected local .sav file, but the WASM decoder is not built yet. Run npm run build:wasm locally.';
    } else {
      uploadHintType.value = 'error';
      uploadHint.value = isZh.value
        ? `存档解析失败：${err instanceof Error ? err.message : String(err)}`
        : `Failed to parse save: ${err instanceof Error ? err.message : String(err)}`;
    }
  } finally {
    if (seq === parseSeq) {
      parsingSave.value = false;
    }
  }
}

function resetToDemoSave() {
  parseSeq++;
  bridgeWorldSwitchSeq++;
  bridgeProbing.value = false;
  lastAppliedBridgeWorldId = '';
  selectedSnapshotId.value = '';
  bridgeAutoFollow.value = false;
  bridgeWatcher?.stop();
  pendingBundle.value = { playerSavs: [] };
  currentSave.value = defaultDemoSave.value;
  selectedPlayerUid.value =
    defaultDemoSave.value.defaultPlayerUid ||
    defaultDemoSave.value.players[0]?.playerUid ||
    DEMO_SAVE_SNAPSHOT.defaultPlayerUid;
  highlightedPalId.value = undefined;
  navIsCrossJump.value = false;
  isRealSaveLoaded.value = false;
  parsingSave.value = false;
  if (activeOverlay.value?.kind === 'poster' && activeOverlay.value.palInstanceId) {
    syncOverlayRefs(activeOverlay.value);
  }
  uploadHintType.value = 'info';
  uploadHint.value = isZh.value
    ? '已切回 1.1 真实示范存档，可直接拖入新的世界存档文件夹（或开启本机自动跟进）重新分析。'
    : 'Switched back to the 1.1 demo save. Drop your save folder or connect the local bridge anytime.';
  toast.info(
    isZh.value
      ? `已切回 1.1 真实示范档（${defaultDemoSave.value.pals.length} 只帕鲁 · ${defaultDemoSave.value.baseCamps.length} 座据点）`
      : `Reset to 1.1 demo save (${defaultDemoSave.value.pals.length} Pals · ${defaultDemoSave.value.baseCamps.length} bases)`
  );
}

function mergePickedFiles(files: FileList) {
  const incoming: SaveInputFileBundle = { playerSavs: [] };
  let matchedCount = 0;

  const dirOf = (relPath: string): string => {
    const idx = relPath.lastIndexOf('/');
    return idx >= 0 ? relPath.slice(0, idx + 1) : '';
  };

  const candidates = Array.from(files)
    .map((f) => {
      const rel = ((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name).replace(/\\/g, '/');
      return { file: f, rel, relLower: rel.toLowerCase(), low: f.name.toLowerCase() };
    })
    .filter(({ relLower, low }) => {
      if (!low.endsWith('.sav') || low.endsWith('_dps.sav')) return false;
      if (
        relLower.includes('/backup/') ||
        relLower.startsWith('backup/') ||
        relLower.includes('/backups/') ||
        relLower.startsWith('backups/') ||
        relLower.includes('/palworld-pal-editor-backup/')
      ) {
        return false;
      }
      return true;
    });

  // 与拖拽入口一致：选中包含多个世界的父目录（如 SaveGames）时锁定最近修改的单一世界目录，防止跨世界混拼
  const levelCandidates = candidates.filter((c) => c.low === 'level.sav');
  let targetWorldDir: string | null = null;
  if (levelCandidates.length > 1) {
    levelCandidates.sort((a, b) => {
      const depthA = a.rel.split('/').length;
      const depthB = b.rel.split('/').length;
      return (b.file.lastModified ?? 0) - (a.file.lastModified ?? 0) || depthA - depthB;
    });
    targetWorldDir = dirOf(levelCandidates[0].relLower);
  }

  for (const { file: f, relLower, low } of candidates) {
    if (low === 'globalpalstorage.sav') {
      incoming.globalPalStorageSav = f;
      matchedCount++;
      continue;
    }
    const fileDir = dirOf(relLower);
    const isWorldRootFile =
      low === 'level.sav' || low === 'levelmeta.sav' || low === 'worldoption.sav';
    const isPlayerCandidate =
      relLower.includes('players/') || /^[0-9a-f]{32}\.sav$/i.test(f.name);

    if (targetWorldDir !== null) {
      if (isWorldRootFile) {
        if (fileDir !== targetWorldDir) continue;
      } else if (isPlayerCandidate) {
        if (fileDir !== targetWorldDir && fileDir !== `${targetWorldDir}players/`) continue;
      } else {
        continue;
      }
    }

    if (low === 'level.sav') {
      incoming.levelSav = f;
      matchedCount++;
    } else if (low === 'levelmeta.sav') {
      incoming.levelMetaSav = f;
      matchedCount++;
    } else if (low === 'worldoption.sav') {
      incoming.worldOptionSav = f;
      matchedCount++;
    } else if (isPlayerCandidate) {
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
    uploadHint.value = isZh.value
      ? '未识别到有效的幻兽帕鲁 .sav 文件（支持 Level.sav、LevelMeta.sav、WorldOption.sav、Players/*.sav、GlobalPalStorage.sav）。'
      : 'No valid Palworld .sav files found (supports Level.sav, LevelMeta.sav, WorldOption.sav, Players/*.sav, GlobalPalStorage.sav).';
  }
}

function onFilePicked(e: Event) {
  const input = e.target as HTMLInputElement;
  if (!input.files || input.files.length === 0) return;
  mergePickedFiles(input.files);
  input.value = '';
}

function onShellDragEnter(e: DragEvent) {
  if (e.dataTransfer?.types && Array.from(e.dataTransfer.types).includes('Files')) {
    dragDepth++;
    draggingOver.value = true;
  }
}

function onShellDragLeave() {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) {
    draggingOver.value = false;
  }
}

function onWindowDragEnd() {
  dragDepth = 0;
  draggingOver.value = false;
}

let globalDropSeq = 0;

async function onGlobalDrop(e: DragEvent) {
  dragDepth = 0;
  draggingOver.value = false;
  if (!e.dataTransfer) return;
  const seq = ++globalDropSeq;
  const startParseSeq = parseSeq;
  const { bundle: incoming, detectedNames } = await collectSaveBundleFromDataTransfer(e.dataTransfer);
  if (seq !== globalDropSeq || startParseSeq !== parseSeq) return;
  if (detectedNames.length > 0) {
    const next = mergeSaveBundles(pendingBundle.value, incoming);
    void parsePendingBundle(next);
  } else {
    uploadHintType.value = 'warning';
    uploadHint.value = isZh.value
      ? '拖入内容中未发现 .sav 存档文件，请直接拖入包含 Level.sav 的世界存档目录。'
      : 'No .sav files found in drop. Drop your world save folder containing Level.sav.';
  }
}

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('popstate', handlePopState);
    window.removeEventListener('keydown', handleGlobalKeydown);
    window.removeEventListener('scroll', onWindowScrollRecord);
    window.removeEventListener('wheel', cancelScrollRestoreOnUserInput);
    window.removeEventListener('touchstart', cancelScrollRestoreOnUserInput);
    window.removeEventListener('dragend', onWindowDragEnd);
  }
  a11ySuffixObserver?.disconnect();
  a11ySuffixObserver = null;
  updateRunSeq++;
  bridgeWatcher?.stop();
  bridgeWatcher = null;
  wasmSaveParser.dispose();
  disposeBreedingWorker();
});
</script>

<template>
  <n-config-provider
    :theme="darkTheme"
    :theme-overrides="themeOverrides"
    :locale="naiveLocale"
    :date-locale="naiveDateLocale"
  >
    <div
      class="wb-shell"
      @dragenter.prevent="onShellDragEnter"
      @dragover.prevent
      @dragleave.prevent="onShellDragLeave"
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

      <!-- 极简单行顶栏：品牌 + 存档控制 + 工具收纳（彻底取消双排与横幅叠罗汉） -->
      <header class="wb-header">
        <div class="wb-topbar">
          <div class="wb-brand">
            <div class="wb-brand-mark">
              <img
                :src="'./brand/logo.webp'"
                :alt="isZh ? '帕洛斯图志' : 'Palpagos Atlas'"
                decoding="sync"
                style="width: 100%; height: 100%; object-fit: cover; display: block;"
              />
            </div>
            <strong style="font-size: 15px; letter-spacing: -0.01em; color: var(--wb-text-strong);">
              {{ isZh ? '帕洛斯图志' : 'Palpagos Atlas' }}
            </strong>
            <button
              type="button"
              class="wb-ver-pill"
              :title="isZh ? '查看版本公告与在线更新' : 'Changelog & Updates'"
              @click="openChangelogModal"
            >
              <span>v{{ APP_VERSION }}</span>
              <span v-if="hasAppUpdate || hasCliUpdate" class="wb-ver-dot" />
            </button>
          </div>

          <div class="wb-topbar-center wb-desktop-only">
            <n-select
              v-if="bridgeConnected && bridgeWorldOptions.length > 0"
              :value="selectedBridgeWorldId"
              size="small"
              class="wb-world-select-desktop"
              :options="bridgeWorldOptions"
              @update:value="onBridgeWorldChange"
            />
            <n-select
              v-else-if="snapshotWorldOptions.length > 1"
              :value="selectedSnapshotId"
              size="small"
              class="wb-world-select-desktop"
              :options="snapshotWorldOptions"
              @update:value="onSnapshotWorldChange"
            />

            <n-dropdown trigger="click" placement="bottom-start" :options="importSaveOptions" @select="onImportSaveSelect">
              <button
                type="button"
                class="wb-tool-btn"
                :class="{ 'is-primary': !(bridgeConnected && bridgeWorlds.length > 0) }"
                :disabled="parsingSave"
              >
                <Upload :size="13" />
                <span>{{ parsingSave ? (isZh ? '解析中…' : 'Parsing…') : (isZh ? '导入存档' : 'Import Save') }}</span>
                <ChevronDown :size="12" style="opacity: 0.72;" />
              </button>
            </n-dropdown>

            <template v-if="bridgeConnected">
              <template v-if="bridgeWorlds.length > 0">
                <n-tooltip trigger="hover" placement="bottom">
                  <template #trigger>
                    <button
                      type="button"
                      class="wb-tool-btn"
                      :class="{ 'is-live': bridgeAutoFollow }"
                      @click="onBridgeAutoFollowChange(!bridgeAutoFollow)"
                    >
                      <span class="wb-live-dot" :class="{ 'is-on': bridgeAutoFollow }" />
                      <span>{{ bridgeAutoFollow ? (isZh ? '实时跟进' : 'Live Sync') : (isZh ? '跟进已暂停' : 'Paused') }}</span>
                    </button>
                  </template>
                  <div style="font-size: 12px; line-height: 1.6; max-width: 300px;">
                    <div>{{ isZh ? `本机只读服务已连接（v${bridgeVersion ?? '?'}）· 存档 ${loadedPartsCount}/4` : `Local read-only bridge connected (v${bridgeVersion ?? '?'}) · Files ${loadedPartsCount}/4` }}</div>
                    <div v-if="bridgeSaveRootInfo?.displayPath" style="color: var(--wb-muted); word-break: break-all;">
                      {{ isZh ? `监听目录：${bridgeSaveRootInfo.displayPath}` : `Watched: ${bridgeSaveRootInfo.displayPath}` }}
                    </div>
                    <div v-if="bridgeLastSyncLabel">{{ isZh ? `最近同步：${bridgeLastSyncLabel}` : `Last sync: ${bridgeLastSyncLabel}` }}</div>
                    <div>{{ isZh ? '点击切换游戏存盘自动刷新开关' : 'Click to toggle auto-refresh on save' }}</div>
                  </div>
                </n-tooltip>

                <button
                  type="button"
                  class="wb-tool-btn"
                  :disabled="bridgeProbing"
                  :title="isZh ? '立即从本机重新读取最新存档' : 'Reload latest save from disk'"
                  :aria-label="isZh ? '立即刷新存档' : 'Refresh save'"
                  @click="refreshBridgeNow"
                >
                  <RefreshCw :size="13" :class="{ 'wb-spin': bridgeProbing }" />
                  <span class="wb-refresh-label">{{ isZh ? '刷新' : 'Refresh' }}</span>
                </button>

                <button
                  v-if="bridgeSupportsSaveRootConfig"
                  type="button"
                  class="wb-tool-btn is-ghost"
                  style="padding: 0 8px;"
                  :title="isZh ? '设置或切换本机存档目录（单机 / PalServer 开服）' : 'Configure or switch local save folder'"
                  :aria-label="isZh ? '设置本机存档目录' : 'Configure local save folder'"
                  @click="openSaveRootModal"
                >
                  <FolderCog :size="14" />
                </button>
              </template>
              <template v-else>
                <button
                  type="button"
                  class="wb-tool-btn is-gold"
                  :title="isZh ? '设置单机或开服（PalServer）存档目录以开启自动跟进' : 'Set solo or PalServer save folder for live sync'"
                  @click="openSaveRootModal"
                >
                  <FolderCog :size="13" />
                  <span>{{ isZh ? '未定位存档 · 设置目录' : 'No Save · Set Folder' }}</span>
                </button>
                <button
                  type="button"
                  class="wb-tool-btn"
                  :disabled="bridgeProbing"
                  :title="isZh ? '重新扫描当前目录' : 'Rescan mounted folder'"
                  @click="refreshBridgeNow"
                >
                  <RefreshCw :size="13" :class="{ 'wb-spin': bridgeProbing }" />
                </button>
              </template>
            </template>
            <button
              v-else
              type="button"
              class="wb-tool-btn is-ghost"
              :disabled="bridgeProbing"
              :title="isZh ? '连接本机 palpagos-atlas.exe 自动跟进服务' : 'Connect local palpagos-atlas.exe live sync'"
              @click="initOrRefreshBridge(true)"
            >
              <Radio :size="13" style="opacity: 0.75;" />
              <span>{{ bridgeProbing ? (isZh ? '探测中…' : 'Probing…') : (isZh ? '连接本机' : 'Local Sync') }}</span>
            </button>

            <n-select
              v-if="playerOptions.length > 1"
              v-model:value="selectedPlayerUid"
              size="small"
              class="wb-player-pill wb-player-select-desktop"
              :options="playerOptions"
            />
            <n-popover
              v-if="effectivePlayer"
              v-model:show="showDesktopLevelPopover"
              trigger="click"
              placement="bottom"
              :width="270"
            >
              <template #trigger>
                <button
                  type="button"
                  class="wb-tool-btn wb-player-pill tabular-nums"
                  :class="{ 'is-gold': isLevelSimulated }"
                  style="padding: 0 7px;"
                  :title="isZh ? '点击可临时滑块试算任意等级（Lv.1–80）的适级范围，不改动存档' : 'Click to preview any level (Lv.1–80) without editing your save'"
                >
                  <SlidersHorizontal :size="12" style="opacity: 0.78;" />
                  <span v-if="playerOptions.length === 1">
                    {{
                      isLevelSimulated
                        ? (isZh ? `试算 Lv.${effectivePlayer.level}` : `Sim Lv.${effectivePlayer.level}`)
                        : `Lv.${effectivePlayer.level} · ${formatPlayerNickname(activePlayer.nickname, lang).replace(/（Lv\.\d+）/g, '').trim()}`
                    }}
                  </span>
                  <span v-else>
                    {{ isLevelSimulated ? (isZh ? `试算 ${effectivePlayer.level}` : `Sim ${effectivePlayer.level}`) : `Lv.${effectivePlayer.level}` }}
                  </span>
                </button>
              </template>
              <div class="wb-level-popover">
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                  <strong style="font-size: 12.5px; color: var(--wb-text-strong);">
                    {{ isZh ? '参考等级视角（只读试算）' : 'Reference Level Preview' }}
                  </strong>
                  <span class="tabular-nums" style="font-size: 13px; font-weight: 700; color: var(--wb-accent-soft);">
                    Lv.{{ effectivePlayer.level }}
                  </span>
                </div>
                <div class="wb-muted" style="font-size: 11px; line-height: 1.45;">
                  {{
                    isZh
                      ? `存档真实等级为 Lv.${activePlayer.level}；拖动滑块可预览任意阶段的可抓帕鲁、高塔与图纸解锁状态。`
                      : `Save level is Lv.${activePlayer.level}. Preview catchable Pals, bosses & unlocks at any level.`
                  }}
                </div>
                <n-slider
                  :value="effectivePlayer.level"
                  :min="1"
                  :max="80"
                  :step="1"
                  @update:value="(v: number) => { previewLevelOverride = v === activePlayer.level ? null : v; }"
                />
                <div style="display: flex; gap: 5px; flex-wrap: wrap; align-items: center; justify-content: space-between;">
                  <div style="display: flex; gap: 4px; flex-wrap: wrap;">
                    <button
                      v-for="lv in LEVEL_PREVIEW_MARKS"
                      :key="lv"
                      type="button"
                      class="wb-layer-chip tabular-nums"
                      :class="{ 'is-active': effectivePlayer.level === lv }"
                      style="padding: 2px 7px; font-size: 11px;"
                      @click="previewLevelOverride = lv === activePlayer.level ? null : lv"
                    >
                      {{ lv }}
                    </button>
                  </div>
                  <n-button
                    v-if="isLevelSimulated"
                    size="tiny"
                    type="warning"
                    secondary
                    @click="previewLevelOverride = null"
                  >
                    {{ isZh ? `恢复 Lv.${activePlayer.level}` : `Reset Lv.${activePlayer.level}` }}
                  </n-button>
                </div>
              </div>
            </n-popover>

            <n-tooltip v-if="isMultiplayerSave" trigger="hover" placement="bottom">
              <template #trigger>
                <button
                  type="button"
                  class="wb-tool-btn"
                  @click="scopeToActivePlayer = !scopeToActivePlayer"
                >
                  <Users :size="13" />
                  <span>{{ scopeToActivePlayer ? (isZh ? '本公会' : 'Guild') : (isZh ? '全服' : 'Server') }}</span>
                </button>
              </template>
              <div style="max-width: 240px; font-size: 12px; line-height: 1.55;">
                {{
                  isZh
                    ? scopeToActivePlayer
                      ? '已隔离其他玩家私人帕鲁箱与他家公会据点（点击切至全服视角）'
                      : '当前展示全服所有玩家的帕鲁与据点（点击切回本公会视角）'
                    : scopeToActivePlayer
                      ? 'Isolated to active player & guild (click for full server view)'
                      : 'Showing all players & guilds (click to scope to active guild)'
                }}
              </div>
            </n-tooltip>
          </div>

          <div class="wb-topbar-actions">
            <n-tooltip v-if="!bridgeConnected || !currentSave.worldMeta.loadedParts.hasPlayerSav" trigger="hover" placement="bottom-end">
              <template #trigger>
                <span
                  class="wb-topbar-parts wb-desktop-only tabular-nums"
                  :class="currentSave.worldMeta.loadedParts.hasPlayerSav ? 'is-ok' : 'is-warn'"
                >
                  <span class="wb-dot-mini" />
                  {{
                    currentSave.worldMeta.loadedParts.hasPlayerSav
                      ? (isZh ? `存档 ${loadedPartsCount}/4` : `Files ${loadedPartsCount}/4`)
                      : (isZh ? '缺个人档' : 'No Player')
                  }}
                </span>
              </template>
              <div style="font-size: 12px; line-height: 1.6;">
                <div>{{ currentSave.worldMeta.loadedParts.hasLevelSav ? '✓' : '○' }} {{ isZh ? '主世界档 (Level.sav)' : 'World Data (Level.sav)' }}</div>
                <div>{{ currentSave.worldMeta.loadedParts.hasPlayerSav ? '✓' : '✕' }} {{ isZh ? '玩家个人档 (Players/*.sav)' : 'Player Data (Players/*.sav)' }}</div>
                <div>{{ currentSave.worldMeta.loadedParts.hasGlobalPalStorage ? '✓' : '○' }} {{ isZh ? '跨世界全局箱 (GlobalPalStorage.sav)' : 'Global Palbox (GlobalPalStorage.sav)' }}</div>
                <div>{{ currentSave.worldMeta.loadedParts.hasWorldOptionSav ? '✓' : '○' }} {{ isZh ? '世界规则参数 (WorldOption.sav)' : 'World Settings (WorldOption.sav)' }}</div>
              </div>
            </n-tooltip>

            <n-popover
              v-if="effectivePlayer"
              v-model:show="showMobileLevelPopover"
              trigger="click"
              placement="bottom-end"
              :width="260"
            >
              <template #trigger>
                <button
                  type="button"
                  class="wb-tool-btn wb-mobile-only tabular-nums"
                  :class="{ 'is-gold': isLevelSimulated }"
                  style="padding: 0 7px; font-size: 11.5px;"
                  :aria-label="isZh ? '参考等级试算' : 'Preview level'"
                >
                  <span>Lv.{{ effectivePlayer.level }}</span>
                </button>
              </template>
              <div class="wb-level-popover">
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px;">
                  <strong style="font-size: 12.5px; color: var(--wb-text-strong);">
                    {{ isZh ? '参考等级试算' : 'Reference Level' }}
                  </strong>
                  <span class="tabular-nums" style="font-size: 13px; font-weight: 700; color: var(--wb-accent-soft);">
                    Lv.{{ effectivePlayer.level }}
                  </span>
                </div>
                <n-slider
                  :value="effectivePlayer.level"
                  :min="1"
                  :max="80"
                  :step="1"
                  @update:value="(v: number) => { previewLevelOverride = v === activePlayer.level ? null : v; }"
                />
                <div style="display: flex; gap: 4px; flex-wrap: wrap; align-items: center; justify-content: space-between;">
                  <div style="display: flex; gap: 4px; flex-wrap: wrap;">
                    <button
                      v-for="lv in LEVEL_PREVIEW_MARKS"
                      :key="lv"
                      type="button"
                      class="wb-layer-chip tabular-nums"
                      :class="{ 'is-active': effectivePlayer.level === lv }"
                      style="padding: 2px 7px; font-size: 11px;"
                      @click="previewLevelOverride = lv === activePlayer.level ? null : lv"
                    >
                      {{ lv }}
                    </button>
                  </div>
                  <n-button
                    v-if="isLevelSimulated"
                    size="tiny"
                    type="warning"
                    secondary
                    @click="previewLevelOverride = null"
                  >
                    {{ isZh ? `恢复 Lv.${activePlayer.level}` : `Reset` }}
                  </n-button>
                </div>
              </div>
            </n-popover>

            <n-dropdown
              trigger="click"
              placement="bottom-end"
              :options="importSaveOptions"
              @select="onImportSaveSelect"
            >
              <button type="button" class="wb-tool-btn is-primary wb-mobile-only" :disabled="parsingSave">
                <Upload :size="13" />
                <span>{{ parsingSave ? (isZh ? '解析中' : 'Loading') : (isZh ? '导入' : 'Import') }}</span>
              </button>
            </n-dropdown>

            <button
              type="button"
              class="wb-tool-btn is-ghost"
              :title="isZh ? '全站快捷搜索 (Ctrl+K)' : 'Global Quick Search (Ctrl+K)'"
              :aria-label="isZh ? '全站快捷搜索' : 'Global Quick Search'"
              @click="showQuickSearch = true"
            >
              <Search :size="13" />
              <span class="wb-desktop-only">{{ isZh ? '快搜' : 'Search' }}</span>
              <span class="wb-desktop-only wb-kbd-hint">Ctrl K</span>
            </button>

            <button
              type="button"
              class="wb-tool-btn is-ghost wb-desktop-only"
              @click="openRanchPoster"
            >
              <ImageIcon :size="14" />
              <span>{{ isZh ? '一图流' : 'Poster' }}</span>
            </button>

            <n-dropdown
              trigger="click"
              placement="bottom-end"
              :options="langDropdownOptions"
              @select="onSelectLang"
            >
              <button
                type="button"
                class="wb-tool-btn wb-lang-btn wb-desktop-only"
                title="Switch Language / 切换语言"
                aria-label="Switch Language / 切换语言"
              >
                <Globe :size="14" />
                <span>{{ lang === 'en' ? 'English' : '简体中文' }}</span>
                <ChevronDown :size="12" style="opacity: 0.72;" />
              </button>
            </n-dropdown>

            <n-dropdown
              trigger="click"
              placement="bottom-end"
              :show="showMoreTools"
              :options="moreToolsOptions"
              @update:show="(v) => { showMoreTools = v; }"
              @select="onMoreToolsSelect"
            >
              <button type="button" class="wb-tool-btn is-ghost" :aria-label="isZh ? '更多工具' : 'More tools'">
                <MoreHorizontal :size="15" />
              </button>
            </n-dropdown>
          </div>
        </div>

        <!-- 手机端仅在有世界/玩家/公会切换时按需呈现轻量二级条 -->
        <div v-if="hasMobileCmdbarControls" class="wb-cmdbar wb-mobile-only-bar">
          <div class="wb-cmdbar-left">
            <n-select
              v-if="bridgeConnected && bridgeWorldOptions.length > 0"
              :value="selectedBridgeWorldId"
              size="small"
              class="wb-mobile-world-select"
              :options="bridgeWorldOptions"
              @update:value="onBridgeWorldChange"
            />
            <button
              v-else-if="bridgeConnected && bridgeWorlds.length === 0 && bridgeSupportsSaveRootConfig"
              type="button"
              class="wb-tool-btn is-gold"
              @click="openSaveRootModal"
            >
              <FolderCog :size="12" />
              <span>{{ isZh ? '设置存档目录' : 'Set Save Folder' }}</span>
            </button>
            <n-select
              v-else-if="snapshotWorldOptions.length > 1"
              :value="selectedSnapshotId"
              size="small"
              class="wb-mobile-world-select"
              :options="snapshotWorldOptions"
              @update:value="onSnapshotWorldChange"
            />
            <n-select
              v-if="playerOptions.length > 1"
              v-model:value="selectedPlayerUid"
              size="small"
              class="wb-mobile-player-select"
              :options="playerOptions"
            />
            <button
              v-if="isMultiplayerSave"
              type="button"
              class="wb-tool-btn"
              @click="scopeToActivePlayer = !scopeToActivePlayer"
            >
              <Users :size="12" />
              <span>{{ scopeToActivePlayer ? (isZh ? '本公会' : 'Guild') : (isZh ? '全服' : 'Server') }}</span>
            </button>
          </div>
        </div>
      </header>

      <div class="wb-body">
        <aside class="wb-rail">
          <div class="wb-rail-groups">
            <div>
              <div class="wb-rail-group-title">{{ isZh ? '存档与据点' : 'Save & Base' }}</div>
              <div class="wb-rail-list">
                <button
                  v-for="item in coreNavItems"
                  :key="item.id"
                  type="button"
                  class="wb-nav-btn"
                  :class="{ 'is-active': activeTab === item.id }"
                  :aria-current="activeTab === item.id ? 'page' : undefined"
                  @click="switchTab(item.id)"
                >
                  <span class="wb-nav-inner">
                    <component :is="item.icon" :size="17" />
                    <span class="wb-nav-label-full">{{ isZh ? item.labelZh : item.labelEn }}</span>
                    <span class="wb-nav-label-short">{{ isZh ? item.shortZh : item.shortEn }}</span>
                  </span>
                  <span v-if="item.badge" class="wb-nav-badge">{{ item.badge }}</span>
                </button>
              </div>
            </div>

            <div>
              <div class="wb-rail-group-title">{{ isZh ? '地图与攻略' : 'Map & Guides' }}</div>
              <div class="wb-rail-list">
                <button
                  v-for="item in atlasNavItems"
                  :key="item.id"
                  type="button"
                  class="wb-nav-btn"
                  :class="{ 'is-active': activeTab === item.id, 'is-hide-mobile': item.hideMobile }"
                  :aria-current="activeTab === item.id ? 'page' : undefined"
                  @click="switchTab(item.id)"
                >
                  <span class="wb-nav-inner">
                    <component :is="item.icon" :size="17" />
                    <span class="wb-nav-label-full">{{ isZh ? item.labelZh : item.labelEn }}</span>
                    <span class="wb-nav-label-short">{{ isZh ? item.shortZh : item.shortEn }}</span>
                  </span>
                  <span v-if="item.badge" class="wb-nav-badge">{{ item.badge }}</span>
                </button>
              </div>
            </div>
          </div>

          <!-- 左侧静默数据锚点（移除装饰态绿点，仅保留版本与库规模事实） -->
          <div class="wb-rail-footer">
            <div style="font-size: 11.5px; font-weight: 600; color: var(--wb-text-soft);">
              {{ dataSourceLoaded ? (isZh ? 'Palworld 1.1 数据集' : 'Palworld 1.1 Dataset') : (isZh ? '离线示范库' : 'Offline Sample') }}
            </div>
            <div class="wb-muted tabular-nums" style="font-size: 11px; margin-top: 3px; line-height: 1.45;">
              {{ isZh ? `${gameData.species.length} 种帕鲁 · ${gameData.schematics.length} 张图纸` : `${gameData.species.length} Pals · ${gameData.schematics.length} Schematics` }}
            </div>
          </div>
        </aside>

        <main class="wb-main">
          <div class="wb-main-inner" :class="{ 'is-wide': activeTab === 'atlas' }">
          <!-- 未在默认位置找到存档时的可视化设置引导条 -->
          <div v-if="showSaveRootNoticeBar" class="wb-notice-bar">
            <div class="wb-notice-main">
              <span
                style="padding: 1px 7px; border-radius: var(--wb-r-sm); font-size: 11px; font-weight: 600; background: var(--wb-gold-bg); color: var(--wb-gold-soft); flex-shrink: 0;"
              >
                {{ isZh ? '未挂载存档' : 'No Save' }}
              </span>
              <span class="wb-notice-text">
                {{
                  isZh
                    ? '本机服务已连接，但当前未找到存档（正显示 1.1 示范档）— 粘贴或选择你的单机 / 开服存档目录即可自动跟进'
                    : 'Local bridge connected with no save found (showing 1.1 demo) — paste or pick your solo / PalServer save folder for live sync'
                }}
              </span>
            </div>
            <div class="wb-notice-actions">
              <button
                type="button"
                class="wb-notice-btn"
                style="border-color: var(--wb-accent-border); color: var(--wb-accent-soft);"
                @click="openSaveRootModal"
              >
                {{ isZh ? '设置存档目录' : 'Set Save Folder' }}
              </button>
              <button type="button" class="wb-notice-btn is-ghost" @click="saveRootNoticeDismissed = true">
                {{ isZh ? '知道了' : 'Dismiss' }}
              </button>
            </div>
          </div>

          <!-- 仅在存在版本更新时显示轻量公告条 -->
          <div v-if="showNoticeBar" class="wb-notice-bar">
            <div class="wb-notice-main">
              <span
                class="tabular-nums"
                style="padding: 1px 7px; border-radius: var(--wb-r-sm); font-size: 11px; font-weight: 600; background: var(--wb-gold-bg); color: var(--wb-gold-soft); flex-shrink: 0;"
              >
                {{ noticeBarBadge }}
              </span>
              <span class="wb-notice-text">{{ noticeBarSummary }}</span>
            </div>
            <div class="wb-notice-actions">
              <button
                v-if="bridgeConnected && bridgeSupportsSelfUpdate && (hasAppUpdate || hasCliUpdate)"
                type="button"
                class="wb-notice-btn"
                style="border-color: var(--wb-accent-border); color: var(--wb-accent-soft);"
                :disabled="updateApplying"
                @click="startBridgeOnlineUpdate(false)"
              >
                {{ updateApplying ? (isZh ? '正在更新…' : 'Updating…') : (isZh ? '立即在线更新' : 'Update Now') }}
              </button>
              <button type="button" class="wb-notice-btn" @click="openChangelogModal">
                {{ isZh ? '查看完整公告' : 'Release Notes' }}
              </button>
              <button type="button" class="wb-notice-btn is-ghost" @click="dismissNoticeBar">
                {{ isZh ? '知道了' : 'Dismiss' }}
              </button>
            </div>
          </div>

          <n-alert v-if="draggingOver" type="info" style="margin-bottom: 14px;">
            <template v-if="isZh">
              松手即可自动递归识别整个世界存档目录（<code>Level.sav</code> + <code>Players/*.sav</code> + <code>WorldOption.sav</code>），也支持单独补拖上一级目录中的 <code>GlobalPalStorage.sav</code>。
            </template>
            <template v-else>
              Drop to recursively scan your world save folder (<code>Level.sav</code> + <code>Players/*.sav</code> + <code>WorldOption.sav</code>), or drop <code>GlobalPalStorage.sav</code> from the parent folder.
            </template>
          </n-alert>

          <div v-if="navHistoryIdx > 0 && navIsCrossJump" style="margin-bottom: 12px;">
            <n-button size="small" secondary @click="goBack">
              <template #icon><ArrowLeft :size="14" /></template>
              {{
                isZh
                  ? (navPrevLabelZh ? `返回 ${navPrevLabelZh}` : '返回上一页')
                  : (navPrevLabelEn ? `Back to ${navPrevLabelEn}` : 'Back')
              }}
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
            :player="effectivePlayer"
            :guild="effectiveGuild"
            :game-data="gameData"
            :lang="lang"
            @navigate="(tab, subTab) => (subTab ? commitNav({ tab, subTab, overlay: null }, { isCrossJump: true, resetScroll: true }) : switchTab(tab, true))"
            @export-poster="openRanchPoster"
            @open-codex="handleOpenCodexSpecies"
            @open-boss-audit="handleOpenBossAudit"
            @locate-marker="(guid) => commitNav({ tab: 'atlas', atlasFocusMarkerGuid: guid, overlay: null }, { isCrossJump: true, resetScroll: true })"
            @open-codex-catchable="handleOpenCodexCatchable"
            @open-early-picks="handleOpenEarlyPicks"
          />
          <BreedingLabView
            v-else-if="activeTab === 'breeding'"
            :save="scopedSave"
            :player="effectivePlayer"
            :guild="effectiveGuild"
            :server-wide="!scopeToActivePlayer"
            :game-data="gameData"
            :initial-target-species-id="breedingPresetSpeciesId"
            :initial-passives="breedingPresetPassives"
            :initial-sub-tab="breedingSubTab"
            :initial-lookup-mode="breedingLookupMode"
            :initial-lookup-species-id="breedingLookupSpeciesId"
            :navigation-tick="crossNavTick"
            :lang="lang"
            @locate-pal="handleLocatePal"
            @update:sub-tab="(sub) => handleSubTabChange('breeding', sub)"
          />
          <TeamsReadinessView
            v-else-if="activeTab === 'teams'"
            :save="scopedSave"
            :player="effectivePlayer"
            :game-data="gameData"
            :initial-sub-tab="teamsSubTab"
            :initial-boss-id="teamsInitialBossId"
            :initial-tier-key="teamsInitialTierKey"
            :navigation-tick="crossNavTick"
            :lang="lang"
            @locate-pal="handleLocatePal"
            @breed-with-passives="(p) => handleCodexBreedTarget(p.speciesId, p.passiveIds)"
            @open-codex="handleOpenCodexSpecies"
            @lookup-species="(id) => handleOpenBreedingLookup(id, 'reverse')"
            @open-skill-guide="handleOpenSkillGuide"
            @update:sub-tab="(sub) => handleSubTabChange('teams', sub)"
          />
          <BaseOpsView
            v-else-if="activeTab === 'base'"
            :save="scopedSave"
            :player="effectivePlayer"
            :guild="effectiveGuild"
            :game-data="gameData"
            :initial-base-camp-id="baseInitialCampId"
            :navigation-tick="crossNavTick"
            :lang="lang"
            @locate-camp="(camp) => commitNav({ tab: 'atlas', atlasFocusMarkerGuid: `camp:${camp.baseCampId}`, overlay: null }, { isCrossJump: true, resetScroll: true })"
            @locate-pal="handleLocatePal"
          />
          <AtlasRadarView
            v-else-if="activeTab === 'atlas'"
            :save="scopedSave"
            :player="effectivePlayer"
            :game-data="gameData"
            :focus-marker-guid="atlasFocusMarkerGuid"
            :focus-layer="atlasFocusLayer"
            :navigation-tick="crossNavTick"
            :lang="lang"
            @navigate-base="(campId) => commitNav({ tab: 'base', baseCampId: campId || undefined, overlay: null }, { isCrossJump: true, resetScroll: true })"
            @open-boss-audit="handleOpenBossAudit"
          />
          <StrategyGuideView
            v-else-if="activeTab === 'guide'"
            :save="scopedSave"
            :player="effectivePlayer"
            :guild="effectiveGuild"
            :server-wide="!scopeToActivePlayer"
            :game-data="gameData"
            :initial-sub-tab="guideSubTab"
            :lang="lang"
            @navigate="(tab, subTab) => (subTab ? commitNav({ tab, subTab, overlay: null }, { isCrossJump: true, resetScroll: true }) : switchTab(tab, true))"
            @open-codex="handleOpenCodexSpecies"
            @open-codex-item="handleOpenCodexItem"
            @open-map-layer="handleOpenMapLayer"
            @open-skill-guide="handleOpenSkillGuide"
            @open-boss-audit="handleOpenBossAudit"
            @breed-with-passives="(p) => handleCodexBreedTarget(p.speciesId, p.passiveIds)"
            @update:sub-tab="(sub) => handleSubTabChange('guide', sub)"
          />
          <PalboxProgressView
            v-else-if="activeTab === 'palbox'"
            :save="scopedSave"
            :player="effectivePlayer"
            :guild="effectiveGuild"
            :server-wide="!scopeToActivePlayer"
            :game-data="gameData"
            :highlighted-pal-id="highlightedPalId"
            :navigation-tick="crossNavTick"
            :initial-sub-tab="palboxSubTab"
            :lang="lang"
            @open-codex="handleOpenCodexSpecies"
            @breed-target="handleCodexBreedTarget"
            @breed-as-parent="(id) => handleOpenBreedingLookup(id, 'forward')"
            @locate-marker="(guid) => commitNav({ tab: 'atlas', atlasFocusMarkerGuid: guid, overlay: null }, { isCrossJump: true, resetScroll: true })"
            @export-pal-card="openSinglePalCard"
            @update:sub-tab="(sub) => handleSubTabChange('palbox', sub)"
          />
          <WikiCodexView
            v-else-if="activeTab === 'codex'"
            :save="scopedSave"
            :player="effectivePlayer"
            :guild="effectiveGuild"
            :server-wide="!scopeToActivePlayer"
            :game-data="gameData"
            :initial-species-id="codexInitialSpeciesId"
            :initial-item-id="codexInitialItemId"
            :initial-sub-tab="codexSubTab"
            :initial-level-band="codexInitialLevelBand"
            :navigation-tick="crossNavTick"
            :active-overlay="activeOverlay"
            :can-step-back="navOverlayDepth > 1 && navHistoryIdx > 0"
            :back-label="isZh ? (navPrevLabelZh ? `返回 ${navPrevLabelZh}` : '返回上一项') : (navPrevLabelEn ? `Back to ${navPrevLabelEn}` : 'Back')"
            :lang="lang"
            @breed-target="handleCodexBreedTarget"
            @lookup-species="(id) => handleOpenBreedingLookup(id, 'reverse')"
            @locate-boss="handleCodexLocateBoss"
            @locate-pal="handleLocatePal"
            @open-pal-modal="handleOpenWikiPalModal"
            @open-skill-modal="handleOpenWikiSkillModal"
            @open-item-quick="handleOpenCodexItem"
            @close-modal="closeAllOverlays"
            @step-back="stepBackHistory"
            @update:sub-tab="(sub) => handleSubTabChange('codex', sub)"
          />
          </div>
        </main>
      </div>

      <GlobalQuickSearch
        :show="showQuickSearch"
        :game-data="gameData"
        :lang="lang"
        @update:show="(v) => { showQuickSearch = v; }"
        @select="handleQuickSearchSelect"
      />

      <PalQuickPreviewModal
        :show="activeOverlay?.kind === 'pal'"
        :species-id="activeOverlay?.kind === 'pal' ? activeOverlay.speciesId : null"
        :save="scopedSave"
        :game-data="gameData"
        :player-level="effectivePlayer?.level"
        :lang="lang"
        :can-step-back="navOverlayDepth > 1 && navHistoryIdx > 0"
        :back-label="isZh ? (navPrevLabelZh ? `返回 ${navPrevLabelZh}` : '返回上一项') : (navPrevLabelEn ? `Back to ${navPrevLabelEn}` : 'Back')"
        @close="closeAllOverlays"
        @step-back="stepBackHistory"
        @open-item="handleOpenCodexItem"
        @breed-target="(id) => handleCodexBreedTarget(id)"
        @breed-lookup="(id) => handleOpenBreedingLookup(id, 'reverse')"
        @locate-boss="handleCodexLocateBoss"
        @locate-pal="handleLocatePal"
        @export-pal-card="openSinglePalCard"
        @open-full-codex="handleOpenFullCodexSpecies"
      />

      <ItemQuickPreviewModal
        :show="activeOverlay?.kind === 'item'"
        :item-id="activeOverlay?.kind === 'item' ? activeOverlay.itemId : null"
        :save="scopedSave"
        :player="effectivePlayer"
        :guild="effectiveGuild"
        :server-wide="!scopeToActivePlayer"
        :game-data="gameData"
        :lang="lang"
        :can-step-back="navOverlayDepth > 1 && navHistoryIdx > 0"
        :back-label="isZh ? (navPrevLabelZh ? `返回 ${navPrevLabelZh}` : '返回上一项') : (navPrevLabelEn ? `Back to ${navPrevLabelEn}` : 'Back')"
        @close="closeAllOverlays"
        @step-back="stepBackHistory"
        @open-item="handleOpenCodexItem"
        @open-pal="handleOpenCodexSpecies"
        @breed-target="(id) => handleCodexBreedTarget(id)"
        @open-full-codex-item="handleOpenFullCodexItem"
      />

      <PosterExportModal
        :show="showPosterModal"
        :save="scopedSave"
        :player="activePlayer"
        :guild="effectiveGuild"
        :server-wide="!scopeToActivePlayer"
        :game-data="gameData"
        :lang="lang"
        :pal="posterTargetPal"
        :app-version="APP_VERSION"
        @update:show="(v) => { if (!v) closeSingleOverlay(); }"
      />

      <SaveRootModal
        :show="showSaveRootModal"
        :lang="lang"
        :bridge-connected="bridgeConnected"
        :bridge-version="bridgeVersion"
        :bridge-supports-save-root-config="bridgeSupportsSaveRootConfig"
        :initial-info="bridgeSaveRootInfo"
        @update:show="(v) => { showSaveRootModal = v; }"
        @applied="onSaveRootApplied"
      />

      <ChangelogModal
        :show="showChangelogModal"
        :app-version="APP_VERSION"
        :lang="lang"
        :bridge-connected="bridgeConnected"
        :bridge-version="bridgeVersion"
        :bridge-offline-web="bridgeOfflineWeb"
        :bridge-supports-self-update="bridgeSupportsSelfUpdate"
        :manifest="remoteManifest"
        :checking="checkingUpdate"
        :has-app-update="hasAppUpdate"
        :has-cli-update="hasCliUpdate"
        :update-applying="updateApplying"
        :update-status="updateStatus"
        :update-error="updateError"
        @update:show="(v) => { if (!v) closeSingleOverlay(); }"
        @check-update="checkRemoteVersion(true)"
        @apply-online-update="startBridgeOnlineUpdate"
        @export-diagnostic="exportSanitizedDiagnostic"
      />

      <ToastHost :lang="lang" />
    </div>
  </n-config-provider>
</template>
