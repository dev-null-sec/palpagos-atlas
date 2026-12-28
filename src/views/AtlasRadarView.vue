<script lang="ts">
// 模块级底图缓存：切页再返回时直接复用已解码的 Blob URL，避免重复下载与内存泄漏
const DECODED_MAP_CACHE = new Map<string, string>();
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { NButton, NInput, NProgress, NRadioButton, NRadioGroup, NSwitch, NTag, NTooltip } from 'naive-ui';
import {
  Check,
  CheckCircle2,
  Copy,
  HelpCircle,
  LocateFixed,
  Maximize2,
  Minimize2,
  Minus,
  Navigation,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RotateCcw,
  Search,
  X,
} from 'lucide-vue-next';
import type { GameDataBundle, MapMarker, MapMarkerType } from '@/contracts/game-data';
import type { BaseCampSummary, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import { groupMarkersByFastTravel } from '@/services/workbench-engine';
import { formatBaseCampName } from '@/utils/display-names';
import { useToast } from '@/utils/toast';
import { matchesLocalizedSearch, startsWithLocalizedSearch } from '@/utils/search-match';
import {
  evaluateCombatLevelTier,
  getRecommendedSphereForTarget,
} from '@/utils/level-progression';
import { WB_MAP_SVG_COLORS } from '@/styles/theme-tokens';

const props = defineProps<{
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  gameData: GameDataBundle;
  focusMarkerGuid?: string;
  focusLayer?: MapMarkerType;
  navigationTick?: number;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'navigate-base', baseCampId: string): void;
}>();

const isZh = computed(() => props.lang === 'zh');
const toast = useToast();

const LAYER_CONFIG: Array<{
  type: MapMarkerType;
  label: string;
  labelEn: string;
  color: string;
  icon: string;
}> = [
  { type: 'lifmunk_effigy', label: '翠叶鼠雕像', labelEn: 'Effigies', color: WB_MAP_SVG_COLORS.relicColor, icon: './icons/map/lifmunk_effigy.webp' },
  { type: 'skill_fruit_tree', label: '技能果实树', labelEn: 'Skill Trees', color: WB_MAP_SVG_COLORS.fruitColor, icon: './icons/map/skill_fruit.webp' },
  { type: 'schematic_drop', label: '传奇图纸点', labelEn: 'Chests/Rigs', color: WB_MAP_SVG_COLORS.schematicColor, icon: './icons/map/treasure_chest.webp' },
  { type: 'fast_travel', label: '传送点', labelEn: 'Fast Travel', color: WB_MAP_SVG_COLORS.travelColor, icon: './icons/map/fast_travel.webp' },
  { type: 'field_boss', label: '野外头目', labelEn: 'Field Bosses', color: WB_MAP_SVG_COLORS.fieldBossColor, icon: './icons/pals/T_Anubis_icon_normal.webp' },
  { type: 'predator_boss', label: '捕食者', labelEn: 'Predators', color: WB_MAP_SVG_COLORS.predatorColor, icon: './icons/pals/T_SifuDog_icon_normal.webp' },
  { type: 'bounty_target', label: '通缉犯', labelEn: 'Bounties', color: WB_MAP_SVG_COLORS.bountyColor, icon: './icons/map/tower_boss.webp' },
  { type: 'note', label: '探索手记', labelEn: 'Journals', color: WB_MAP_SVG_COLORS.baseColor, icon: './icons/map/note_journal.webp' },
];

const WORLD_REGIONS: Array<{
  label: string;
  labelEn: string;
  levelText: string;
  pixelX: number;
  pixelY: number;
  zoom: number;
}> = [
  { label: '全岛', labelEn: 'All', levelText: '', pixelX: 1024, pixelY: 1024, zoom: 1 },
  { label: '初始台地', labelEn: 'Windswept Hills', levelText: 'Lv.1-18', pixelX: 1350, pixelY: 940, zoom: 4.4 },
  { label: '黑曜火山', labelEn: 'Mt. Obsidian', levelText: 'Lv.35-55', pixelX: 885, pixelY: 960, zoom: 3.8 },
  { label: '干燥沙漠', labelEn: 'Desiccated Desert', levelText: 'Lv.40-60', pixelX: 1565, pixelY: 445, zoom: 3.6 },
  { label: '白银灵峰', labelEn: 'Astral Mts', levelText: 'Lv.48-60', pixelX: 1185, pixelY: 360, zoom: 3.8 },
  { label: '樱岛', labelEn: 'Sakurajima', levelText: 'Lv.45-55', pixelX: 900, pixelY: 530, zoom: 4.8 },
  { label: '天坠之地', labelEn: 'Feybreak', levelText: 'Lv.58-70', pixelX: 470, pixelY: 1545, zoom: 3.2 },
  { label: '天屿浮岛', labelEn: 'Sunlit Isles', levelText: 'Lv.65-70', pixelX: 975, pixelY: 1600, zoom: 4.2 },
];
const TREE_REGIONS: Array<{
  label: string;
  labelEn: string;
  levelText: string;
  pixelX: number;
  pixelY: number;
  zoom: number;
}> = [
  { label: '全树', labelEn: 'All Tree', levelText: '', pixelX: 1024, pixelY: 1024, zoom: 1 },
  { label: '圣绿麓原', labelEn: 'Verdant Foothills', levelText: 'Lv.70-75', pixelX: 1843, pixelY: 1061, zoom: 3.4 },
  { label: '黄尘峡谷', labelEn: 'Amber Canyon', levelText: 'Lv.72-78', pixelX: 1556, pixelY: 710, zoom: 3.4 },
  { label: '圣冰山岭', labelEn: 'Sacred Frost', levelText: 'Lv.74-80', pixelX: 825, pixelY: 517, zoom: 3.4 },
  { label: '黄金废都', labelEn: 'Golden Ruins', levelText: 'Lv.75-80', pixelX: 876, pixelY: 1020, zoom: 3.4 },
  { label: '燐光孢子', labelEn: 'Luminous Spores', levelText: 'Lv.76-80', pixelX: 533, pixelY: 1697, zoom: 3.2 },
];
const activeRegionLabel = ref<string>('全岛');

function markerName(m: MapMarker): string {
  return isZh.value ? m.nameZh : (m.nameEn || m.nameZh);
}

function markerRegion(m: MapMarker): string {
  return isZh.value ? m.regionZh : (m.regionEn || m.regionZh);
}

function loadStoredTypes(): MapMarkerType[] {
  const fallback: MapMarkerType[] = ['lifmunk_effigy', 'skill_fruit_tree', 'schematic_drop', 'fast_travel', 'field_boss'];
  try {
    const raw = localStorage.getItem('palpagos_atlas_types');
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed as MapMarkerType[];
  } catch {
    // ignore
  }
  return fallback;
}

const selectedTypes = ref<MapMarkerType[]>(loadStoredTypes());
const uncollectedOnly = ref(
  typeof localStorage !== 'undefined' && localStorage.getItem('palpagos_atlas_uncollected') !== null
    ? localStorage.getItem('palpagos_atlas_uncollected') === '1'
    : true
);
const levelSuitableOnly = ref(false);
watch(selectedTypes, (v) => {
  try {
    localStorage.setItem('palpagos_atlas_types', JSON.stringify(v));
  } catch {
    // ignore
  }
});
watch(uncollectedOnly, (v) => {
  try {
    localStorage.setItem('palpagos_atlas_uncollected', v ? '1' : '0');
  } catch {
    // ignore
  }
});
const mapLayer = ref<'world' | 'tree'>('world');
const showRoutePanel = ref(typeof window !== 'undefined' ? window.innerWidth > 900 : true);
const isMapFullscreen = ref(false);
const routeSearch = ref('');
const quickSearch = ref('');
const quickSearchOpen = ref(false);
const selectedMarker = ref<MapMarker | null>(null);
const copiedKey = ref<string | null>(null);
let suppressNextLayerReset = false;

const MANUAL_COLLECTED_KEY = 'palpagos_manual_collected_guids';
function loadManualCollected(): string[] {
  try {
    const raw = localStorage.getItem(MANUAL_COLLECTED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === 'string');
  } catch {
    // ignore
  }
  return [];
}
const manualCollectedList = ref<string[]>(loadManualCollected());
const manualCollectedSet = computed(() => new Set(manualCollectedList.value));
watch(manualCollectedList, (v) => {
  try {
    localStorage.setItem(MANUAL_COLLECTED_KEY, JSON.stringify(v));
  } catch {
    // ignore
  }
});

function markerManualKey(m: MapMarker): string {
  return m.guid ? m.guid.toUpperCase() : `${m.type}:${Math.round(m.pixelX)}:${Math.round(m.pixelY)}`;
}

function toggleManualCollected(m: MapMarker) {
  const key = markerManualKey(m);
  if (manualCollectedSet.value.has(key)) {
    manualCollectedList.value = manualCollectedList.value.filter((k) => k !== key);
    toast.info(isZh.value ? `已取消「${m.nameZh}」的手动打勾` : `Unchecked "${markerName(m)}"`);
  } else {
    manualCollectedList.value = [...manualCollectedList.value, key];
    toast.success(isZh.value ? `已手动打勾「${m.nameZh}」（本地自动保存）` : `Checked "${markerName(m)}" (saved locally)`);
  }
}

function clearManualCollected() {
  const n = manualCollectedList.value.length;
  manualCollectedList.value = [];
  toast.info(isZh.value ? `已清空 ${n} 条手动打勾记录` : `Cleared ${n} manual check(s)`);
}

// 流畅平移、滚轮缩放与移动端双指捏合缩放状态（基于 2048px 逻辑坐标系 + 8192px 4×4 按需高清瓦片）
const MAX_ZOOM = 24;
const zoom = ref(1);
const viewCenterX = ref(1024);
const viewCenterY = ref(1024);
const viewportRef = ref<HTMLDivElement | null>(null);
const svgRef = ref<SVGSVGElement | null>(null);
const boxWidth = ref(800);
const boxHeight = ref(640);
const isDragging = ref(false);
const activePointers = new Map<number, { x: number; y: number }>();
let dragPointerId: number | null = null;
let dragStartClientX = 0;
let dragStartClientY = 0;
let dragStartCenterX = 1024;
let dragStartCenterY = 1024;
let pinchStartDist = 0;
let pinchStartZoom = 1;
let pinchAnchorWorldX = 1024;
let pinchAnchorWorldY = 1024;
let isPinching = false;
let movedDuringDrag = false;
let lastCanvasTapMs = 0;
let lastCanvasTapX = 0;
let lastCanvasTapY = 0;
let resizeObs: ResizeObserver | null = null;

function toggleMapFullscreen(next?: boolean) {
  const val = next ?? !isMapFullscreen.value;
  isMapFullscreen.value = val;
  if (typeof document !== 'undefined') {
    document.body.classList.toggle('wb-map-fullscreen', val);
  }
}

function onFullscreenKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && isMapFullscreen.value) {
    toggleMapFullscreen(false);
  }
}

const mapLoadState = ref<'loading' | 'ready' | 'error'>('loading');
const mapLoadPercent = ref(0);
const mapLoadDetail = ref(props.lang === 'zh' ? '正在准备地图资源…' : 'Preparing map assets…');
const resolvedMapHref = ref('');
const settledHdTileKeys = ref<Set<string>>(new Set());
let mapLoadSeq = 0;

function formatByteSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

async function decodeImageUrl(src: string): Promise<void> {
  await new Promise<void>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(() => resolve()).catch(() => resolve());
      } else {
        resolve();
      }
    };
    img.onerror = () => resolve();
    img.src = src;
  });
}

async function loadMapLayerWithProgress(layer: 'world' | 'tree', rawSrc: string) {
  const seq = ++mapLoadSeq;
  const cached = DECODED_MAP_CACHE.get(rawSrc);
  if (cached) {
    resolvedMapHref.value = cached;
    mapLoadPercent.value = 100;
    mapLoadState.value = 'ready';
    return;
  }

  mapLoadState.value = 'loading';
  mapLoadPercent.value = 6;
  const layerName = layer === 'tree'
    ? (isZh.value ? '世界树区域地图' : 'World Tree map')
    : (isZh.value ? '帕洛斯群岛地图' : 'Palpagos Islands map');
  mapLoadDetail.value = isZh.value ? `正在加载${layerName}…` : `Loading ${layerName}…`;

  try {
    const resp = await fetch(rawSrc);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const totalBytes = Number(resp.headers.get('content-length') || 0);

    let blob: Blob;
    if (resp.body) {
      const reader = resp.body.getReader();
      const chunks: BlobPart[] = [];
      let received = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (seq !== mapLoadSeq) return;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          if (totalBytes > 0) {
            const pct = Math.min(88, Math.max(10, Math.round((received / totalBytes) * 88)));
            mapLoadPercent.value = pct;
            mapLoadDetail.value = isZh.value
              ? `正在下载${layerName}（${formatByteSize(received)} / ${formatByteSize(totalBytes)}）`
              : `Downloading ${layerName} (${formatByteSize(received)} / ${formatByteSize(totalBytes)})`;
          } else {
            mapLoadPercent.value = Math.min(84, mapLoadPercent.value + 12);
            mapLoadDetail.value = isZh.value
              ? `正在下载${layerName}（已下载 ${formatByteSize(received)}）`
              : `Downloading ${layerName} (${formatByteSize(received)})`;
          }
        }
      }
      blob = new Blob(chunks, { type: resp.headers.get('content-type') || 'image/webp' });
    } else {
      mapLoadPercent.value = 72;
      blob = await resp.blob();
    }

    if (seq !== mapLoadSeq) return;
    const blobUrl = URL.createObjectURL(blob);
    mapLoadPercent.value = 92;
    mapLoadDetail.value = isZh.value ? `正在解码高清底图与标点图标…` : 'Decoding map tiles & marker icons…';

    // 同步解码底图与基础图例图标，确保界面出现瞬间即完整清晰
    await Promise.all([
      decodeImageUrl(blobUrl),
      ...LAYER_CONFIG.map((cfg) => decodeImageUrl(cfg.icon)),
    ]);

    if (seq !== mapLoadSeq) {
      URL.revokeObjectURL(blobUrl);
      return;
    }
    const prevCached = DECODED_MAP_CACHE.get(rawSrc);
    if (prevCached && prevCached.startsWith('blob:') && prevCached !== blobUrl) {
      URL.revokeObjectURL(prevCached);
    }
    DECODED_MAP_CACHE.set(rawSrc, blobUrl);
    resolvedMapHref.value = blobUrl;
    mapLoadPercent.value = 100;
    mapLoadDetail.value = isZh.value ? '加载完成' : 'Loaded';
    mapLoadState.value = 'ready';
  } catch {
    if (seq !== mapLoadSeq) return;
    // 离线 file:// 等不支持 fetch 的环境回退直连解码
    mapLoadPercent.value = 60;
    mapLoadDetail.value = isZh.value ? `正在解码${layerName}…` : `Decoding ${layerName}…`;
    await decodeImageUrl(rawSrc);
    if (seq !== mapLoadSeq) return;
    DECODED_MAP_CACHE.set(rawSrc, rawSrc);
    resolvedMapHref.value = rawSrc;
    mapLoadPercent.value = 100;
    mapLoadState.value = 'ready';
  }
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onFullscreenKeydown);
  }
  if (!viewportRef.value) return;
  const updateBox = () => {
    if (!viewportRef.value) return;
    const rect = viewportRef.value.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      boxWidth.value = rect.width;
      boxHeight.value = rect.height;
    }
  };
  updateBox();
  resizeObs = new ResizeObserver(updateBox);
  resizeObs.observe(viewportRef.value);
});

onBeforeUnmount(() => {
  resizeObs?.disconnect();
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', onFullscreenKeydown);
  }
  if (typeof document !== 'undefined') {
    document.body.classList.remove('wb-map-fullscreen');
  }
});

const mapSize = computed(() => props.gameData.worldMap.width || 2048);

const viewBoxRect = computed(() => {
  const s = mapSize.value;
  const aspect = boxHeight.value / Math.max(1, boxWidth.value);
  // 1x 时保证完整容纳正方形地图（高窄容器取宽度基准，宽扁容器取高度基准）
  const baseSpan = aspect < 1 ? s * (1 / aspect) : s;
  const vw = baseSpan / zoom.value;
  const vh = vw * aspect;

  const minCx = vw >= s ? s / 2 : vw / 2;
  const maxCx = vw >= s ? s / 2 : s - vw / 2;
  const minCy = vh >= s ? s / 2 : vh / 2;
  const maxCy = vh >= s ? s / 2 : s - vh / 2;

  const cx = Math.max(minCx, Math.min(maxCx, viewCenterX.value));
  const cy = Math.max(minCy, Math.min(maxCy, viewCenterY.value));
  return {
    x: cx - vw / 2,
    y: cy - vh / 2,
    w: vw,
    h: vh,
    cx,
    cy,
  };
});

const viewBoxStr = computed(() => {
  const r = viewBoxRect.value;
  return `${r.x.toFixed(2)} ${r.y.toFixed(2)} ${r.w.toFixed(2)} ${r.h.toFixed(2)}`;
});

// 放大 >= 1.8x 时仅加载当前视野相交的 8K (4×4 of 2048px) 超清瓦片
const visibleHdTiles = computed(() => {
  if (zoom.value < 1.8) return [];
  const r = viewBoxRect.value;
  const tileUnit = mapSize.value / 4; // 512 SVG units = 2048 physical pixels
  const minC = Math.max(0, Math.floor(r.x / tileUnit));
  const maxC = Math.min(3, Math.floor((r.x + r.w) / tileUnit));
  const minR = Math.max(0, Math.floor(r.y / tileUnit));
  const maxR = Math.min(3, Math.floor((r.y + r.h) / tileUnit));
  const list: Array<{ key: string; href: string; x: number; y: number; size: number }> = [];
  for (let row = minR; row <= maxR; row++) {
    for (let col = minC; col <= maxC; col++) {
      list.push({
        key: `${mapLayer.value}-${col}-${row}`,
        href: `./data/game/tiles/${mapLayer.value}/${col}_${row}.webp`,
        x: col * tileUnit,
        y: row * tileUnit,
        size: tileUnit,
      });
    }
  }
  return list;
});

function clampCenter(nx: number, ny: number, z: number) {
  const s = mapSize.value;
  const aspect = boxHeight.value / Math.max(1, boxWidth.value);
  const baseSpan = aspect < 1 ? s * (1 / aspect) : s;
  const vw = baseSpan / z;
  const vh = vw * aspect;
  const cx = vw >= s ? s / 2 : Math.max(vw / 2, Math.min(s - vw / 2, nx));
  const cy = vh >= s ? s / 2 : Math.max(vh / 2, Math.min(s - vh / 2, ny));
  return { cx, cy };
}

function setZoom(nextZ: number, anchorClientX?: number, anchorClientY?: number) {
  const newZ = Math.max(1, Math.min(MAX_ZOOM, Number(nextZ.toFixed(2))));
  if (anchorClientX !== undefined && anchorClientY !== undefined && viewportRef.value) {
    const rect = viewportRef.value.getBoundingClientRect();
    const r = viewBoxRect.value;
    const fx = (anchorClientX - rect.left) / Math.max(1, rect.width);
    const fy = (anchorClientY - rect.top) / Math.max(1, rect.height);
    const worldX = r.x + fx * r.w;
    const worldY = r.y + fy * r.h;

    const s = mapSize.value;
    const aspect = boxHeight.value / Math.max(1, boxWidth.value);
    const baseSpan = aspect < 1 ? s * (1 / aspect) : s;
    const newW = baseSpan / newZ;
    const newH = newW * aspect;
    const nextCx = worldX - (fx - 0.5) * newW;
    const nextCy = worldY - (fy - 0.5) * newH;
    zoom.value = newZ;
    const c = clampCenter(nextCx, nextCy, newZ);
    viewCenterX.value = c.cx;
    viewCenterY.value = c.cy;
    return;
  }
  zoom.value = newZ;
  const c = clampCenter(viewCenterX.value, viewCenterY.value, newZ);
  viewCenterX.value = c.cx;
  viewCenterY.value = c.cy;
}

function resetViewport() {
  activeRegionLabel.value = mapLayer.value === 'tree' ? '全树' : '全岛';
  zoom.value = 1;
  viewCenterX.value = mapSize.value / 2;
  viewCenterY.value = mapSize.value / 2;
}

function jumpToRegion(r: { label: string; pixelX: number; pixelY: number; zoom: number }) {
  activeRegionLabel.value = r.label;
  const z = Math.min(MAX_ZOOM, r.zoom);
  zoom.value = z;
  const c = clampCenter(r.pixelX, r.pixelY, z);
  viewCenterX.value = c.cx;
  viewCenterY.value = c.cy;
}

function focusMarker(m: MapMarker) {
  selectedMarker.value = m;
  const z = Math.max(zoom.value, 4.5);
  zoom.value = Math.min(MAX_ZOOM, z);
  const c = clampCenter(m.pixelX, m.pixelY, zoom.value);
  viewCenterX.value = c.cx;
  viewCenterY.value = c.cy;
}

function onWheel(e: WheelEvent) {
  const factor = e.deltaY < 0 ? 1.28 : 0.78;
  setZoom(zoom.value * factor, e.clientX, e.clientY);
}

function beginPinchGesture() {
  const pts = Array.from(activePointers.values());
  if (pts.length < 2 || !viewportRef.value) return;
  for (const pid of activePointers.keys()) {
    try {
      if (!viewportRef.value.hasPointerCapture(pid)) {
        viewportRef.value.setPointerCapture(pid);
      }
    } catch {
      // ignore
    }
  }
  const rect = viewportRef.value.getBoundingClientRect();
  const midX = (pts[0].x + pts[1].x) / 2;
  const midY = (pts[0].y + pts[1].y) / 2;
  const r = viewBoxRect.value;
  const fx = (midX - rect.left) / Math.max(1, rect.width);
  const fy = (midY - rect.top) / Math.max(1, rect.height);
  pinchStartDist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
  pinchStartZoom = zoom.value;
  pinchAnchorWorldX = r.x + fx * r.w;
  pinchAnchorWorldY = r.y + fy * r.h;
  isPinching = true;
  isDragging.value = true;
  movedDuringDrag = true;
}

function onPointerDown(e: PointerEvent) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  // 控件浮层（按钮/详情卡）上的点击不进入地图拖拽与捏合状态
  if ((e.target as HTMLElement | null)?.closest('[data-map-ui]')) return;

  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (activePointers.size >= 2) {
    beginPinchGesture();
    return;
  }

  // 注意：不可在 pointerdown 立即调用 setPointerCapture，否则浏览器会把后续 click 重定向到外层容器，吞掉子级 SVG 标点/数字簇点击
  isPinching = false;
  dragPointerId = e.pointerId;
  isDragging.value = true;
  movedDuringDrag = false;
  dragStartClientX = e.clientX;
  dragStartClientY = e.clientY;
  dragStartCenterX = viewBoxRect.value.cx;
  dragStartCenterY = viewBoxRect.value.cy;
}

function onPointerMove(e: PointerEvent) {
  if (!activePointers.has(e.pointerId) || !viewportRef.value) return;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (activePointers.size >= 2 && isPinching) {
    const pts = Array.from(activePointers.values());
    const rect = viewportRef.value.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const curDist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
    const nextZ = Math.max(1, Math.min(MAX_ZOOM, Number((pinchStartZoom * (curDist / pinchStartDist)).toFixed(2))));
    const midX = (pts[0].x + pts[1].x) / 2;
    const midY = (pts[0].y + pts[1].y) / 2;
    const fx = (midX - rect.left) / rect.width;
    const fy = (midY - rect.top) / rect.height;

    const s = mapSize.value;
    const aspect = boxHeight.value / Math.max(1, boxWidth.value);
    const baseSpan = aspect < 1 ? s * (1 / aspect) : s;
    const newW = baseSpan / nextZ;
    const newH = newW * aspect;
    const nextCx = pinchAnchorWorldX - (fx - 0.5) * newW;
    const nextCy = pinchAnchorWorldY - (fy - 0.5) * newH;
    zoom.value = nextZ;
    const c = clampCenter(nextCx, nextCy, nextZ);
    viewCenterX.value = c.cx;
    viewCenterY.value = c.cy;
    return;
  }

  if (!isDragging.value || dragPointerId !== e.pointerId) return;
  const dxPx = e.clientX - dragStartClientX;
  const dyPx = e.clientY - dragStartClientY;
  const moveThreshold = e.pointerType === 'touch' ? 7 : 4;
  if (!movedDuringDrag && Math.hypot(dxPx, dyPx) > moveThreshold) {
    movedDuringDrag = true;
    try {
      viewportRef.value.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }
  if (!movedDuringDrag) return;
  const rect = viewportRef.value.getBoundingClientRect();
  if (rect.width <= 0) return;
  const unitsPerPx = viewBoxRect.value.w / rect.width;
  const c = clampCenter(dragStartCenterX - dxPx * unitsPerPx, dragStartCenterY - dyPx * unitsPerPx, zoom.value);
  viewCenterX.value = c.cx;
  viewCenterY.value = c.cy;
}

function onPointerUp(e: PointerEvent) {
  activePointers.delete(e.pointerId);
  try {
    if (viewportRef.value?.hasPointerCapture(e.pointerId)) {
      viewportRef.value.releasePointerCapture(e.pointerId);
    }
  } catch {
    // ignore
  }

  if (activePointers.size >= 2) {
    beginPinchGesture();
    return;
  }

  if (activePointers.size === 1) {
    // 双指捏合抬起一指时，平滑续接剩余单指拖拽，不跳变视角
    const [[remainId, pos]] = Array.from(activePointers.entries());
    isPinching = false;
    dragPointerId = remainId;
    dragStartClientX = pos.x;
    dragStartClientY = pos.y;
    dragStartCenterX = viewBoxRect.value.cx;
    dragStartCenterY = viewBoxRect.value.cy;
    return;
  }

  isPinching = false;
  isDragging.value = false;
  dragPointerId = null;
}

function onMarkerClick(m: MapMarker) {
  if (movedDuringDrag) return;
  selectedBaseCamp.value = null;
  selectedMarker.value = m;
}

const selectedBaseCamp = ref<{ camp: BaseCampSummary; idx: number } | null>(null);
function onBaseCampClick(camp: BaseCampSummary, idx: number) {
  if (movedDuringDrag) return;
  selectedMarker.value = null;
  selectedBaseCamp.value = { camp, idx };
}

function onMapCanvasClick(e: MouseEvent) {
  if (movedDuringDrag) return;
  const now = Date.now();
  const isDoubleTap =
    now - lastCanvasTapMs < 320 && Math.hypot(e.clientX - lastCanvasTapX, e.clientY - lastCanvasTapY) < 30;
  lastCanvasTapMs = now;
  lastCanvasTapX = e.clientX;
  lastCanvasTapY = e.clientY;
  if (isDoubleTap) {
    lastCanvasTapMs = 0;
    if (zoom.value >= 10) {
      resetViewport();
    } else {
      setZoom(zoom.value * 2.2, e.clientX, e.clientY);
    }
    return;
  }
  selectedMarker.value = null;
  selectedBaseCamp.value = null;
}

function isBaseCampInWorldTree(camp: BaseCampSummary): boolean {
  // 世界树子图层对应的实机 gameX <= -1350 且 gameY >= 1020
  return camp.gameX <= -1350 && camp.gameY >= 1020;
}

const layerBaseCamps = computed(() =>
  props.save.baseCamps
    .map((camp, idx) => ({ camp, idx }))
    .filter(({ camp }) => (mapLayer.value === 'tree' ? isBaseCampInWorldTree(camp) : !isBaseCampInWorldTree(camp)))
);

function toggleType(t: MapMarkerType) {
  if (selectedTypes.value.includes(t)) {
    selectedTypes.value = selectedTypes.value.filter((x) => x !== t);
  } else {
    selectedTypes.value = [...selectedTypes.value, t];
  }
}

function soloType(t: MapMarkerType) {
  selectedTypes.value = [t];
  toast.info(
    isZh.value
      ? `已仅显示「${markerTypeLabel(t)}」，点「全选」可一键恢复`
      : `Showing "${markerTypeLabel(t)}" only — click All to restore`
  );
}

function selectAllTypes() {
  selectedTypes.value = LAYER_CONFIG.map((c) => c.type);
  toast.info(isZh.value ? `已开启全部 ${LAYER_CONFIG.length} 类地图标点` : `Enabled all ${LAYER_CONFIG.length} pin layers`);
}

function clearAllTypes() {
  selectedTypes.value = [];
  toast.info(isZh.value ? '已清空当前地图标点显示' : 'Cleared all visible pin layers');
}

watch(mapLayer, () => {
  if (suppressNextLayerReset) {
    suppressNextLayerReset = false;
    return;
  }
  selectedMarker.value = null;
  selectedBaseCamp.value = null;
  resetViewport();
});

async function copyCoords(m: MapMarker) {
  const text = `${m.gameX}, ${m.gameY}`;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // 兼容无剪贴板权限环境
  }
  copiedKey.value = m.guid ?? m.nameZh;
  toast.success(isZh.value ? `已复制坐标 (${text})` : `Copied coords (${text})`);
  window.setTimeout(() => {
    if (copiedKey.value === (m.guid ?? m.nameZh)) copiedKey.value = null;
  }, 1600);
}

const obtainedRelicSet = computed(
  () => new Set(props.player.obtainedRelicGuids.map((g) => g.toUpperCase()))
);
const unlockedFastTravelSet = computed(
  () => new Set(props.player.unlockedFastTravelGuids.map((g) => g.toUpperCase()))
);
const obtainedNoteSet = computed(
  () => new Set(props.player.obtainedNoteIds.map((g) => g.toUpperCase()))
);
const defeatedBossSet = computed(
  () => new Set(props.player.defeatedBossIds.map((g) => g.toUpperCase()))
);

function isSaveCollected(m: MapMarker): boolean {
  if (!m.guid) return false;
  const g = m.guid.toUpperCase();
  if (m.type === 'lifmunk_effigy') return obtainedRelicSet.value.has(g);
  if (m.type === 'fast_travel') return unlockedFastTravelSet.value.has(g);
  if (m.type === 'note') return obtainedNoteSet.value.has(g);
  if (m.type === 'field_boss') return defeatedBossSet.value.has(g);
  return false;
}

function isManuallyCollected(m: MapMarker): boolean {
  return manualCollectedSet.value.has(markerManualKey(m));
}

function isCollected(m: MapMarker): boolean {
  return isSaveCollected(m) || isManuallyCollected(m);
}

const quickSearchMatches = computed(() => {
  const kw = quickSearch.value.trim();
  if (!kw) return [];
  return props.gameData.markers
    .filter((m) =>
      matchesLocalizedSearch(
        kw,
        {
          zh: [m.nameZh, m.regionZh, isZh.value ? markerTypeLabel(m.type) : undefined],
          en: [m.nameEn, m.regionEn, !isZh.value ? markerTypeLabel(m.type) : undefined],
          common: [`${m.gameX},${m.gameY}`, `${Math.round(m.gameX)},${Math.round(m.gameY)}`],
        },
        props.lang
      )
    )
    .sort((a, b) => {
      const aExact = startsWithLocalizedSearch(kw, a.nameZh, a.nameEn, props.lang) ? 0 : 1;
      const bExact = startsWithLocalizedSearch(kw, b.nameZh, b.nameEn, props.lang) ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;
      const aSameLayer = (mapLayer.value === 'tree') === (a.regionEn === 'World Tree') ? 0 : 1;
      const bSameLayer = (mapLayer.value === 'tree') === (b.regionEn === 'World Tree') ? 0 : 1;
      return aSameLayer - bSameLayer;
    })
    .slice(0, 8);
});

async function jumpToQuickMatch(m: MapMarker) {
  quickSearchOpen.value = false;
  quickSearch.value = '';
  selectedBaseCamp.value = null;
  const targetLayer = m.regionEn === 'World Tree' ? 'tree' : 'world';
  if (mapLayer.value !== targetLayer) {
    suppressNextLayerReset = true;
    mapLayer.value = targetLayer;
  }
  if (!selectedTypes.value.includes(m.type)) {
    selectedTypes.value = [...selectedTypes.value, m.type];
  }
  if (uncollectedOnly.value && isCollected(m)) {
    uncollectedOnly.value = false;
  }
  if (
    levelSuitableOnly.value &&
    typeof m.recommendedLevel === 'number' &&
    m.recommendedLevel > props.player.level + 5
  ) {
    levelSuitableOnly.value = false;
  }
  await nextTick();
  focusMarker(m);
}

const COMBAT_LEVEL_MARKER_TYPES = new Set<MapMarkerType>([
  'field_boss',
  'predator_boss',
  'bounty_target',
  'schematic_drop',
]);

function markerCombatTier(m: MapMarker) {
  if (!COMBAT_LEVEL_MARKER_TYPES.has(m.type) || typeof m.recommendedLevel !== 'number') {
    return null;
  }
  return evaluateCombatLevelTier(props.player.level, m.recommendedLevel);
}

function isRegionInPlayerBand(levelText: string): boolean {
  const m = levelText.match(/(\d+)\s*[-–]\s*(\d+)/);
  if (!m) return false;
  const lo = Number(m[1]);
  const hi = Number(m[2]);
  return props.player.level >= lo - 3 && props.player.level <= hi + 4;
}

const layerScopedMarkers = computed(() =>
  props.gameData.markers.filter((m) => {
    const inLayer = mapLayer.value === 'tree' ? m.regionEn === 'World Tree' : m.regionEn !== 'World Tree';
    if (!inLayer) return false;
    if (
      levelSuitableOnly.value &&
      COMBAT_LEVEL_MARKER_TYPES.has(m.type) &&
      typeof m.recommendedLevel === 'number' &&
      m.recommendedLevel > props.player.level + 5
    ) {
      return false;
    }
    return true;
  })
);

watch(
  () => [props.focusLayer, props.navigationTick] as const,
  ([layer]) => {
    if (!layer) return;
    mapLayer.value = 'world';
    selectedTypes.value = [layer, 'fast_travel'];
    selectedMarker.value = null;
    selectedBaseCamp.value = null;
    resetViewport();
    const label = markerTypeLabel(layer);
    toast.info(
      isZh.value
        ? `已开启「${label}」与传送点图层，可按右侧最近传送点顺路扫荡`
        : `Enabled "${label}" + Fast Travel layers — sweep via the checklist on the right`
    );
  },
  { immediate: true }
);

watch(
  () => [props.focusMarkerGuid, props.navigationTick] as const,
  ([guid]) => {
    if (!guid) return;
    if (guid.startsWith('camp:')) {
      const cid = guid.slice(5);
      const idx = props.save.baseCamps.findIndex((b) => b.baseCampId === cid);
      if (idx >= 0) {
        const camp = props.save.baseCamps[idx];
        const targetLayer = isBaseCampInWorldTree(camp) ? 'tree' : 'world';
        if (mapLayer.value !== targetLayer) {
          suppressNextLayerReset = true;
          mapLayer.value = targetLayer;
        }
        selectedMarker.value = null;
        selectedBaseCamp.value = { camp, idx };
        const z = Math.min(MAX_ZOOM, Math.max(zoom.value, 4.5));
        zoom.value = z;
        const c = clampCenter(camp.pixelX, camp.pixelY, z);
        viewCenterX.value = c.cx;
        viewCenterY.value = c.cy;
      }
      return;
    }
    const target = props.gameData.markers.find((m) => m.guid?.toUpperCase() === guid.toUpperCase());
    if (!target) return;
    selectedBaseCamp.value = null;
    const targetLayer = target.regionEn === 'World Tree' ? 'tree' : 'world';
    if (mapLayer.value !== targetLayer) {
      suppressNextLayerReset = true;
      mapLayer.value = targetLayer;
    }
    if (!selectedTypes.value.includes(target.type)) {
      selectedTypes.value = [...selectedTypes.value, target.type];
    }
    if (uncollectedOnly.value && isCollected(target)) {
      uncollectedOnly.value = false;
    }
    if (
      levelSuitableOnly.value &&
      typeof target.recommendedLevel === 'number' &&
      target.recommendedLevel > props.player.level + 5
    ) {
      levelSuitableOnly.value = false;
    }
    focusMarker(target);
  },
  { immediate: true }
);

const allEffigyMarkers = computed(() =>
  props.gameData.markers.filter((m) => m.type === 'lifmunk_effigy')
);
const matchedEffigyCount = computed(
  () =>
    allEffigyMarkers.value.filter(
      (m) => m.guid && obtainedRelicSet.value.has(m.guid.toUpperCase())
    ).length
);
const legacyEffigyExtra = computed(() =>
  Math.max(0, props.player.obtainedRelicGuids.length - matchedEffigyCount.value)
);

const layerTotalCounts = computed(() => {
  const map: Record<string, number> = {};
  for (const m of layerScopedMarkers.value) {
    map[m.type] = (map[m.type] ?? 0) + 1;
  }
  return map;
});

const visibleLayerConfigs = computed(() =>
  mapLayer.value === 'tree'
    ? LAYER_CONFIG.filter((c) => (layerTotalCounts.value[c.type] ?? 0) > 0)
    : LAYER_CONFIG
);

const activeRegionsList = computed(() =>
  mapLayer.value === 'tree' ? TREE_REGIONS : WORLD_REGIONS
);

const typeCounts = computed(() => {
  const map: Record<string, number> = {};
  for (const m of layerScopedMarkers.value) {
    if (uncollectedOnly.value && isCollected(m)) continue;
    map[m.type] = (map[m.type] ?? 0) + 1;
  }
  return map;
});

const visibleMarkers = computed(() =>
  layerScopedMarkers.value.filter((m) => {
    if (!selectedTypes.value.includes(m.type)) return false;
    if (uncollectedOnly.value && isCollected(m)) return false;
    return true;
  })
);

const fastTravelMarkers = computed(() =>
  layerScopedMarkers.value.filter((m) => m.type === 'fast_travel')
);

const groupedStops = computed(() => {
  const kw = routeSearch.value.trim();
  const targetMarkers = visibleMarkers.value.filter((m) => {
    if (m.type === 'fast_travel') return false;
    if (!kw) return true;
    return matchesLocalizedSearch(
      kw,
      {
        zh: [m.nameZh, m.regionZh],
        en: [m.nameEn, m.regionEn],
        common: [`${m.gameX},${m.gameY}`, `${Math.round(m.gameX)},${Math.round(m.gameY)}`],
      },
      props.lang
    );
  });
  return groupMarkersByFastTravel({
    includeTypes: selectedTypes.value,
    uncollectedMarkers: targetMarkers,
    fastTravelMarkers: fastTravelMarkers.value,
    unlockedFastTravelGuids: props.player.unlockedFastTravelGuids,
  });
});

function markerColor(t: MapMarkerType): string {
  return LAYER_CONFIG.find((c) => c.type === t)?.color ?? WB_MAP_SVG_COLORS.noteColor;
}

function markerIconSrc(m: MapMarker): string {
  if (m.type === 'field_boss' || m.type === 'predator_boss') {
    return m.iconPath || './icons/T_icon_unknown.webp';
  }
  if (m.type === 'bounty_target') {
    return './icons/map/tower_boss.webp';
  }
  if (m.type === 'schematic_drop') {
    if (m.guid?.startsWith('SCHEMATIC_OILRIG')) {
      return './icons/map/oil_rig.webp';
    }
    return './icons/map/treasure_chest.webp';
  }
  return LAYER_CONFIG.find((c) => c.type === m.type)?.icon ?? './icons/T_icon_unknown.webp';
}

// 按屏幕实际 CSS 像素恒定尺寸反推 SVG 缩放比，并在手机窄屏上按容器比例收紧基础尺寸防拥挤
const svgUnitsPerCssPx = computed(() => viewBoxRect.value.w / Math.max(1, boxWidth.value));
const isCompactViewport = computed(() => boxWidth.value < 680);
const zoomProgress = computed(() => Math.min(1, Math.max(0, (zoom.value - 1) / 3)));

// 手机窄屏低倍视图自动空间聚合，彻底消除 400+ 标点重叠糊成一团；点击数字簇或双指放大自动展开
interface MapClusterNode {
  key: string;
  x: number;
  y: number;
  count: number;
  color: string;
  markers: MapMarker[];
}

const shouldClusterMarkers = computed(
  () => isCompactViewport.value && zoom.value < 2.6 && visibleMarkers.value.length > 42
);

const clusteredRenderData = computed<{ singles: MapMarker[]; clusters: MapClusterNode[] }>(() => {
  if (!shouldClusterMarkers.value) {
    return { singles: visibleMarkers.value, clusters: [] };
  }
  const cellCssPx = 52;
  const cellUnits = Math.max(24, cellCssPx * svgUnitsPerCssPx.value);
  const buckets = new Map<string, MapMarker[]>();
  for (const m of visibleMarkers.value) {
    const gx = Math.floor(m.pixelX / cellUnits);
    const gy = Math.floor(m.pixelY / cellUnits);
    const key = `${gx}:${gy}`;
    const arr = buckets.get(key);
    if (arr) arr.push(m);
    else buckets.set(key, [m]);
  }

  const singles: MapMarker[] = [];
  const clusters: MapClusterNode[] = [];
  for (const [key, list] of buckets.entries()) {
    if (list.length === 1) {
      singles.push(list[0]);
      continue;
    }
    let sx = 0;
    let sy = 0;
    const typeFreq = new Map<MapMarkerType, number>();
    for (const m of list) {
      sx += m.pixelX;
      sy += m.pixelY;
      typeFreq.set(m.type, (typeFreq.get(m.type) ?? 0) + 1);
    }
    let dominantColor: string = WB_MAP_SVG_COLORS.baseColor;
    if (typeFreq.size === 1) {
      dominantColor = markerColor(list[0].type);
    } else if (typeFreq.has('field_boss')) {
      dominantColor = WB_MAP_SVG_COLORS.fieldBossColor;
    }
    clusters.push({
      key,
      x: sx / list.length,
      y: sy / list.length,
      count: list.length,
      color: dominantColor,
      markers: list,
    });
  }
  return { singles, clusters };
});

const renderedRegularMarkers = computed(() =>
  clusteredRenderData.value.singles.filter((x) => x.type !== 'field_boss' && x.type !== 'predator_boss')
);

const renderedBossMarkers = computed(() =>
  clusteredRenderData.value.singles.filter((x) => x.type === 'field_boss' || x.type === 'predator_boss')
);

function onClusterClick(cluster: MapClusterNode) {
  if (movedDuringDrag) return;
  selectedMarker.value = null;
  selectedBaseCamp.value = null;
  const nextZ = Math.min(MAX_ZOOM, Math.max(zoom.value * 2.25, 3.2));
  zoom.value = Number(nextZ.toFixed(2));
  const c = clampCenter(cluster.x, cluster.y, zoom.value);
  viewCenterX.value = c.cx;
  viewCenterY.value = c.cy;
}

function clusterRadius(count: number): number {
  const px = Math.min(15.5, 10.5 + Math.log2(Math.max(2, count)) * 1.45);
  return px * svgUnitsPerCssPx.value;
}

function bossPinScale(): number {
  const basePx = isCompactViewport.value ? 15 : 20;
  const maxAddPx = isCompactViewport.value ? 15 : 16;
  const targetDiameterPx = basePx + maxAddPx * zoomProgress.value;
  return (targetDiameterPx * svgUnitsPerCssPx.value) / 28;
}

function iconPinScale(): number {
  const basePx = isCompactViewport.value ? 12 : 16;
  const maxAddPx = isCompactViewport.value ? 13 : 12;
  const targetDiameterPx = basePx + maxAddPx * zoomProgress.value;
  return (targetDiameterPx * svgUnitsPerCssPx.value) / 26;
}

function fastTravelPinScale(): number {
  const basePx = isCompactViewport.value ? 12 : 15;
  const maxAddPx = isCompactViewport.value ? 12 : 11;
  const targetSizePx = basePx + maxAddPx * zoomProgress.value;
  return (targetSizePx * svgUnitsPerCssPx.value) / 24;
}

function baseCampPinRadius(): number {
  const basePx = isCompactViewport.value ? 12 : 16;
  const maxAddPx = isCompactViewport.value ? 11 : 12;
  return (basePx + maxAddPx * zoomProgress.value) * svgUnitsPerCssPx.value;
}

function selectionRingProps(m: MapMarker) {
  if (m.type === 'field_boss' || m.type === 'predator_boss') {
    const r = (22 + 4 * zoomProgress.value) * svgUnitsPerCssPx.value;
    return { cx: m.pixelX, cy: m.pixelY, r, sw: 2.2 * svgUnitsPerCssPx.value };
  }
  if (m.type === 'fast_travel') {
    const r = (16 + 4 * zoomProgress.value) * svgUnitsPerCssPx.value;
    return { cx: m.pixelX, cy: m.pixelY, r, sw: 2.2 * svgUnitsPerCssPx.value };
  }
  const r = (17 + 4 * zoomProgress.value) * svgUnitsPerCssPx.value;
  return { cx: m.pixelX, cy: m.pixelY, r, sw: 2.2 * svgUnitsPerCssPx.value };
}

function markerTypeLabel(t: MapMarkerType): string {
  const cfg = LAYER_CONFIG.find((c) => c.type === t);
  if (!cfg) return t;
  return isZh.value ? cfg.label : cfg.labelEn;
}

function markerStatusInfo(m: MapMarker): { text: string; color: string; hint?: string } {
  if (!isSaveCollected(m) && isManuallyCollected(m)) {
    return { text: isZh.value ? '已手动打勾' : 'Checked manually', color: 'var(--wb-emerald)' };
  }
  if (m.type === 'fast_travel') {
    return isSaveCollected(m)
      ? { text: isZh.value ? '已解锁' : 'Unlocked', color: 'var(--wb-muted)' }
      : { text: isZh.value ? '未解锁' : 'Locked', color: 'var(--wb-gold)' };
  }
  if (m.type === 'lifmunk_effigy' || m.type === 'note') {
    return isSaveCollected(m)
      ? { text: isZh.value ? '已收集' : 'Collected', color: 'var(--wb-muted)' }
      : { text: isZh.value ? '待收集' : 'Missing', color: 'var(--wb-emerald)' };
  }
  if (m.type === 'field_boss') {
    if (isSaveCollected(m)) {
      return { text: isZh.value ? '已击败（可重复挑战）' : 'Defeated (Repeatable)', color: 'var(--wb-accent-soft)' };
    }
    const capLower = m.speciesId ? m.speciesId.toLowerCase() : '';
    let captured = m.speciesId ? (props.player.palCaptureCounts[m.speciesId] ?? 0) : 0;
    if (captured === 0 && capLower) {
      for (const [k, v] of Object.entries(props.player.palCaptureCounts ?? {})) {
        if (k.toLowerCase() === capLower) {
          captured = Math.max(captured, v);
        }
      }
    }
    const text =
      captured > 0
        ? (isZh.value ? `可重复挑战 · 该物种已收图鉴 ${captured} 只` : `Repeatable · ${captured} captured`)
        : (isZh.value ? `可重复挑战${m.recommendedLevel ? ` · Lv.${m.recommendedLevel}` : ''}` : `Repeatable${m.recommendedLevel ? ` · Lv.${m.recommendedLevel}` : ''}`);
    return {
      text,
      color: 'var(--wb-danger)',
      hint: isZh.value
        ? '1.0/1.1 存档不再单独写入单个野外头目击败状态，挑战后不会自动隐藏。'
        : '1.0/1.1 saves no longer flag individual field boss clears, so pins stay visible.',
    };
  }
  if (m.type === 'predator_boss') {
    return {
      text: isZh.value
        ? `不可捕获 · 掉捕食者核心${m.recommendedLevel ? ` · Lv.${m.recommendedLevel}` : ''}`
        : `Uncatchable · Predator Core${m.recommendedLevel ? ` · Lv.${m.recommendedLevel}` : ''}`,
      color: 'var(--wb-orange)',
      hint: isZh.value
        ? '捕食者帕鲁不可捕获，击败后必定掉落捕食者核心（用于制作大容量背包袋等高阶配件）。'
        : 'Predator Pals cannot be captured; defeat to obtain Predator Cores for large inventory pouches.',
    };
  }
  if (m.type === 'bounty_target') {
    return {
      text: isZh.value
        ? `掉落通缉犯讨伐证明${m.recommendedLevel ? ` · Lv.${m.recommendedLevel}` : ''}`
        : `Drops Bounty Token${m.recommendedLevel ? ` · Lv.${m.recommendedLevel}` : ''}`,
      color: 'var(--wb-gold-soft)',
      hint: isZh.value
        ? '击败或捕获后获得通缉犯讨伐证明，可交给小型聚落/渔村悬赏官兑换手术台永久词条芯片。'
        : 'Defeat or capture for Bounty Tokens; exchange with Vigilante Bounty Officers for permanent Surgery Implants.',
    };
  }
  if (m.type === 'skill_fruit_tree') {
    return { text: isZh.value ? '可周期采集' : 'Respawns periodically', color: 'var(--wb-violet-soft)' };
  }
  if (m.type === 'schematic_drop') {
    return {
      text: isZh.value
        ? `可周期刷取${m.recommendedLevel ? ` · 推荐 Lv.${m.recommendedLevel}` : ''}`
        : `Farmable${m.recommendedLevel ? ` · Rec Lv.${m.recommendedLevel}` : ''}`,
      color: 'var(--wb-gold-soft)',
    };
  }
  return { text: isZh.value ? '已标记' : 'Marked', color: 'var(--wb-muted)' };
}

const mapImageSrc = computed(() =>
  mapLayer.value === 'tree' ? './data/game/tree_map.webp' : props.gameData.worldMap.imagePath
);

watch(
  [mapLayer, mapImageSrc],
  ([layer, src]) => {
    if (src) void loadMapLayerWithProgress(layer, src);
  },
  { immediate: true }
);

const hdTilesPending = computed(() =>
  visibleHdTiles.value.filter((t) => !settledHdTileKeys.value.has(t.key)).length
);

function onHdTileSettled(key: string) {
  if (settledHdTileKeys.value.has(key)) return;
  const next = new Set(settledHdTileKeys.value);
  next.add(key);
  settledHdTileKeys.value = next;
}

const nearestFastTravelForSelected = computed(() => {
  const m = selectedMarker.value;
  if (!m || m.type === 'fast_travel' || fastTravelMarkers.value.length === 0) return null;
  let best: MapMarker | null = null;
  let bestD = Infinity;
  for (const wp of fastTravelMarkers.value) {
    const d = Math.hypot(m.pixelX - wp.pixelX, m.pixelY - wp.pixelY);
    if (d < bestD) {
      bestD = d;
      best = wp;
    }
  }
  return best
    ? {
        marker: best,
        unlocked: Boolean(best.guid && unlockedFastTravelSet.value.has(best.guid.toUpperCase())),
      }
    : null;
});
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 10px;">
    <div class="wb-page-header wb-atlas-page-head" style="margin-bottom: 0;">
      <div style="display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap;">
        <h1 class="wb-page-title">{{ isZh ? '全岛收集地图' : 'Interactive World Map' }}</h1>
        <span class="wb-muted tabular-nums" style="font-size: 12px;">
          {{
            isZh
              ? `显示 ${visibleMarkers.length} / ${layerScopedMarkers.length} 个本图层标点`
              : `${visibleMarkers.length} / ${layerScopedMarkers.length} pins`
          }}
        </span>
        <n-tooltip v-if="legacyEffigyExtra > 0" trigger="hover" placement="bottom">
          <template #trigger>
            <span
              class="wb-muted"
              style="display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; cursor: help;"
            >
              <HelpCircle :size="13" />
              {{ isZh ? `翠叶鼠已收集 ${matchedEffigyCount}/${allEffigyMarkers.length}` : `Effigies ${matchedEffigyCount}/${allEffigyMarkers.length}` }}
            </span>
          </template>
          <div style="max-width: 300px; font-size: 12px; line-height: 1.55;">
            {{
              isZh
                ? `新版 1.1 地图已消 ${matchedEffigyCount} / ${allEffigyMarkers.length} 座（余 ${allEffigyMarkers.length - matchedEffigyCount} 座可收集）；个人存档内另有 ${legacyEffigyExtra} 条跨版本地图重置前的历史 GUID 记录。`
                : `Effigies: ${matchedEffigyCount}/${allEffigyMarkers.length} cleared on 1.1 map (+${legacyEffigyExtra} legacy GUIDs from pre-1.0 versions).`
            }}
          </div>
        </n-tooltip>
      </div>
      <div style="display: flex; align-items: center; gap: 8px; flex-wrap: nowrap;">
        <n-button size="small" secondary @click="showRoutePanel = !showRoutePanel">
          <template #icon>
            <component :is="showRoutePanel ? PanelRightClose : PanelRightOpen" :size="14" />
          </template>
          {{ showRoutePanel ? (isZh ? '收起清单' : 'Hide List') : (isZh ? '补漏清单' : 'Show List') }}
        </n-button>
      </div>
    </div>

    <!-- 图例筛选条（克制统一质感，取消霓虹边框；桌面自动换行，手机端单行横滑） -->
    <div class="wb-toolbar wb-atlas-filter-card" style="flex-direction: column; align-items: stretch; gap: 8px; padding: 8px 0 10px;">
      <div class="wb-atlas-layers-strip wb-hscroll">
        <button
          v-for="cfg in visibleLayerConfigs"
          :key="cfg.type"
          type="button"
          class="wb-layer-chip"
          :class="{ 'is-active': selectedTypes.includes(cfg.type) }"
          :title="isZh ? '单击开关图层 · 双击仅看此类' : 'Click to toggle · Double-click to solo'"
          @click="toggleType(cfg.type)"
          @dblclick.prevent="soloType(cfg.type)"
        >
          <img
            :src="cfg.icon"
            alt=""
            style="width: 15px; height: 15px; object-fit: contain; border-radius: 3px; flex-shrink: 0;"
            :style="{ opacity: selectedTypes.includes(cfg.type) ? 1 : 0.42, filter: selectedTypes.includes(cfg.type) ? 'none' : 'grayscale(0.7)' }"
          />
          <span>{{ isZh ? cfg.label : cfg.labelEn }}</span>
          <span
            class="tabular-nums"
            style="font-size: 11px;"
            :style="{ color: selectedTypes.includes(cfg.type) ? cfg.color : 'var(--wb-dim)' }"
          >
            {{ typeCounts[cfg.type] ?? 0 }}
          </span>
        </button>

        <button
          type="button"
          class="wb-layer-util-btn"
          :disabled="selectedTypes.length === LAYER_CONFIG.length"
          @click="selectAllTypes"
        >
          {{ isZh ? '全选' : 'All' }}
        </button>
        <button
          type="button"
          class="wb-layer-util-btn"
          :disabled="selectedTypes.length === 0"
          @click="clearAllTypes"
        >
          {{ isZh ? '清空' : 'None' }}
        </button>
      </div>

      <div class="wb-atlas-mode-row">
        <div class="wb-map-quick-search-wrap">
          <n-input
            v-model:value="quickSearch"
            size="small"
            clearable
            :placeholder="isZh ? '地图快搜跳点 / 坐标…' : 'Quick jump pin / coords…'"
            @focus="quickSearchOpen = true"
            @input="quickSearchOpen = true"
            @blur="quickSearchOpen = false"
            @keydown.escape="quickSearchOpen = false"
          >
            <template #prefix>
              <Search :size="13" style="color: var(--wb-muted);" />
            </template>
          </n-input>
          <div v-if="quickSearchOpen && quickSearch.trim()" class="wb-map-quick-dropdown">
            <div v-if="quickSearchMatches.length === 0" class="wb-muted" style="padding: 10px 12px; font-size: 12px;">
              {{ isZh ? '未找到匹配标点' : 'No matching pins' }}
            </div>
            <button
              v-for="(m, idx) in quickSearchMatches"
              :key="`q-${m.guid ?? idx}`"
              type="button"
              class="wb-map-quick-item"
              @mousedown.prevent="jumpToQuickMatch(m)"
            >
              <img
                :src="markerIconSrc(m)"
                alt=""
                style="width: 20px; height: 20px; border-radius: 50%; object-fit: contain; flex-shrink: 0;"
              />
              <div style="flex: 1; min-width: 0; text-align: left;">
                <div style="font-size: 12.5px; font-weight: 600; color: var(--wb-text-strong); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                  {{ markerName(m) }}
                </div>
                <div class="wb-muted tabular-nums" style="font-size: 11px;">
                  {{ markerTypeLabel(m.type) }}<template v-if="m.recommendedLevel"> · Lv.{{ m.recommendedLevel }}</template> · {{ markerRegion(m) }} · ({{ m.gameX }}, {{ m.gameY }})
                </div>
              </div>
              <n-tag v-if="m.regionEn === 'World Tree'" size="tiny" :bordered="false" type="info">{{ isZh ? '世界树' : 'World Tree' }}</n-tag>
            </button>
          </div>
        </div>

        <n-radio-group v-model:value="mapLayer" size="small">
          <n-radio-button value="world">{{ isZh ? '帕洛斯主岛' : 'Palpagos' }}</n-radio-button>
          <n-radio-button value="tree">{{ isZh ? '世界树区域' : 'World Tree' }}</n-radio-button>
        </n-radio-group>
        <label
          style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer; user-select: none; white-space: nowrap;"
          @click="uncollectedOnly = !uncollectedOnly"
        >
          <n-switch :value="uncollectedOnly" size="small" @update:value="(v) => (uncollectedOnly = v)" @click.stop />
          <span class="wb-muted" style="font-size: 12px;">{{ isZh ? '隐藏已收集' : 'Hide Collected' }}</span>
        </label>
        <label
          style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer; user-select: none; white-space: nowrap;"
          :title="isZh ? '仅保留当前等级适级（≤ Lv.' + (player.level + 5) + '）的头目、捕食者、通缉犯与油田；传送点/雕像/手记不受影响' : 'Show only combat/oil rig markers up to Lv.' + (player.level + 5) + ' (waypoints & collectibles stay visible)'"
          @click="levelSuitableOnly = !levelSuitableOnly"
        >
          <n-switch :value="levelSuitableOnly" size="small" @update:value="(v) => (levelSuitableOnly = v)" @click.stop />
          <span class="wb-muted tabular-nums" style="font-size: 12px;" :style="levelSuitableOnly ? 'color: var(--wb-accent-soft);' : ''">
            {{ isZh ? `适级 ≤Lv.${player.level + 5}` : `≤Lv.${player.level + 5}` }}
          </span>
        </label>
        <button
          v-if="manualCollectedList.length > 0"
          type="button"
          class="wb-layer-util-btn"
          :title="isZh ? '清除手动打勾的标点记录（不影响存档自带进度）' : 'Clear manual checks (does not affect save data)'"
          @click="clearManualCollected"
        >
          {{ isZh ? `手标 ${manualCollectedList.length} · 清空` : `Checked ${manualCollectedList.length} · Clear` }}
        </button>
      </div>
    </div>

    <div class="wb-atlas-layout" :class="{ 'is-panel-collapsed': !showRoutePanel }">
      <!-- 主地图画布（支持手机端全屏沉浸浏览与双指捏合缩放） -->
      <div class="wb-card wb-atlas-canvas-card" :class="{ 'is-fullscreen': isMapFullscreen }">
        <div
          ref="viewportRef"
          class="wb-atlas-viewport"
          :class="{ 'is-fullscreen': isMapFullscreen }"
          :style="{ cursor: isDragging ? 'grabbing' : zoom > 1 ? 'grab' : 'default' }"
          @wheel.prevent="onWheel"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerUp"
        >
          <!-- 左上角地区速跳条（手机端隐藏滚动条并带右缘淡出，绝不与缩放条重叠） -->
          <div
            class="wb-region-bar"
            data-map-ui
          >
            <button
              v-for="reg in activeRegionsList"
              :key="reg.label"
              type="button"
              class="wb-region-pill"
              :class="{ 'is-active': activeRegionLabel === reg.label }"
              style="pointer-events: auto;"
              @click.stop="jumpToRegion(reg)"
            >
              <span>{{ isZh ? reg.label : reg.labelEn }}</span>
              <span
                v-if="reg.levelText"
                class="wb-region-lv tabular-nums"
                :style="isRegionInPlayerBand(reg.levelText) ? 'color: var(--wb-accent-soft); font-weight: 600;' : ''"
              >{{ reg.levelText }}</span>
            </button>
          </div>

          <!-- 缩放与全屏控制器（桌面端右上角；手机端右下角拇指区，选中标点时自动上移避让） -->
          <div
            class="wb-map-zoombar notranslate"
            :class="{ 'is-lifted': Boolean(selectedMarker || selectedBaseCamp) }"
            translate="no"
            data-map-ui
          >
            <n-button size="tiny" quaternary :aria-label="isZh ? '缩小地图' : 'Zoom out'" @click.stop="setZoom(zoom / 1.5)">
              <template #icon><Minus :size="14" /></template>
            </n-button>
            <span class="tabular-nums" style="font-size: 12px; min-width: 42px; text-align: center; color: var(--wb-text);">
              {{ Math.round(zoom * 100) }}%
            </span>
            <n-button size="tiny" quaternary :aria-label="isZh ? '放大地图' : 'Zoom in'" @click.stop="setZoom(zoom * 1.5)">
              <template #icon><Plus :size="14" /></template>
            </n-button>
            <n-button v-if="zoom > 1.05" size="tiny" quaternary :title="isZh ? '重置视角' : 'Reset view'" :aria-label="isZh ? '重置视角' : 'Reset view'" @click.stop="resetViewport">
              <template #icon><RotateCcw :size="13" /></template>
            </n-button>
            <n-button
              size="tiny"
              quaternary
              :title="isMapFullscreen ? (isZh ? '退出全屏' : 'Exit fullscreen') : (isZh ? '全屏看图' : 'Fullscreen')"
              :aria-label="isMapFullscreen ? (isZh ? '退出全屏' : 'Exit fullscreen') : (isZh ? '全屏看图' : 'Fullscreen')"
              @click.stop="toggleMapFullscreen()"
            >
              <template #icon>
                <component :is="isMapFullscreen ? Minimize2 : Maximize2" :size="13" />
              </template>
            </n-button>
          </div>

          <!-- 手机端首次低倍聚合操作微提示（点击数字簇或双指捏合即展开） -->
          <div
            v-if="mapLoadState === 'ready' && shouldClusterMarkers && !selectedMarker && !selectedBaseCamp"
            class="wb-map-gesture-hint"
            data-map-ui
          >
            {{ isZh ? '双指捏合缩放 · 点数字簇放大展开' : 'Pinch to zoom · Tap clusters to expand' }}
          </div>

          <!-- 初次加载 / 切换大底图进度遮罩（完整下载并解码后再展示，不让标点漂在黑屏上） -->
          <div
            v-if="mapLoadState !== 'ready'"
            style="position: absolute; inset: 0; z-index: 20; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; background: radial-gradient(circle at 50% 45%, rgba(16, 30, 33, 0.96), rgba(7, 13, 14, 0.98)); padding: 24px;"
          >
            <div style="width: min(340px, 84%); display: flex; flex-direction: column; gap: 10px; align-items: center;">
              <div style="font-size: 14px; font-weight: 600; color: var(--wb-text);">
                {{ mapLoadDetail }}
              </div>
              <n-progress
                type="line"
                :percentage="mapLoadPercent"
                :height="8"
                :color="WB_MAP_SVG_COLORS.baseColor"
                rail-color="rgba(148, 179, 174, 0.18)"
                indicator-placement="inside"
                style="width: 100%;"
              />
              <div class="wb-muted" style="font-size: 11.5px; text-align: center;">
                {{ isZh ? '首次打开会完整加载并缓存高清底图，切图时秒开不重复消耗流量' : 'Base map downloads once and caches locally for instant layer switching' }}
              </div>
            </div>
          </div>

          <!-- 放大后按需加载 8K 局部高清瓦片时的轻提示 -->
          <div
            v-if="mapLoadState === 'ready' && hdTilesPending > 0 && zoom >= 1.8"
            class="wb-map-hd-toast"
            data-map-ui
          >
            {{ isZh ? `正在细化高清区块（余 ${hdTilesPending} 块）…` : `Streaming HD tiles (${hdTilesPending} left)…` }}
          </div>

          <!-- 交互式 SVG 矢量画布（底图完整解码后再显示；点击空白处自动关闭悬浮标点卡） -->
          <svg
            v-show="mapLoadState === 'ready'"
            ref="svgRef"
            :viewBox="viewBoxStr"
            preserveAspectRatio="xMidYMid meet"
            style="width: 100%; height: 100%; display: block; user-select: none;"
            @click="onMapCanvasClick"
          >
            <defs>
              <clipPath id="atlas-boss-avatar-clip" clipPathUnits="objectBoundingBox">
                <circle cx="0.5" cy="0.5" r="0.5" />
              </clipPath>
            </defs>

            <image
              v-if="resolvedMapHref"
              :key="mapLayer"
              :href="resolvedMapHref"
              x="0"
              y="0"
              :width="mapSize"
              :height="mapSize"
            />
            <!-- 放大后按需叠加当前视口相交的 8192×8192 超清瓦片 -->
            <image
              v-for="tile in visibleHdTiles"
              :key="tile.key"
              :href="tile.href"
              :x="tile.x"
              :y="tile.y"
              :width="tile.size"
              :height="tile.size"
              @load="onHdTileSettled(tile.key)"
              @error="onHdTileSettled(tile.key)"
            />

            <!-- 据点圈（严格按帕洛斯主岛/世界树图层隔离，不再把主岛据点误绘到世界树） -->
            <g
              v-for="{ camp, idx: cIdx } in layerBaseCamps"
              :key="camp.baseCampId"
              style="cursor: pointer;"
              @click.stop="onBaseCampClick(camp, cIdx)"
            >
              <circle
                :cx="camp.pixelX"
                :cy="camp.pixelY"
                :r="baseCampPinRadius()"
                fill="rgba(45,212,191,0.2)"
                :stroke="selectedBaseCamp?.camp.baseCampId === camp.baseCampId ? WB_MAP_SVG_COLORS.markerWhite : WB_MAP_SVG_COLORS.baseColor"
                :stroke-width="(selectedBaseCamp?.camp.baseCampId === camp.baseCampId ? 2.8 : 2) * svgUnitsPerCssPx"
              />
              <image
                :href="'./icons/map/base_camp.webp'"
                :x="camp.pixelX - baseCampPinRadius() * 0.78"
                :y="camp.pixelY - baseCampPinRadius() * 0.78"
                :width="baseCampPinRadius() * 1.56"
                :height="baseCampPinRadius() * 1.56"
              />
              <title>{{ formatBaseCampName(camp.name, cIdx, lang) }} ({{ camp.gameX }}, {{ camp.gameY }})</title>
            </g>

            <!-- 1. 传送点与原版游戏内图标标点（翠叶鼠 / 果实树 / 宝箱油田 / 探索手记） -->
            <g
              v-for="(m, idx) in renderedRegularMarkers"
              :key="`pin-${m.guid ?? idx}`"
              :transform="`translate(${m.pixelX}, ${m.pixelY}) scale(${m.type === 'fast_travel' ? fastTravelPinScale() : iconPinScale()})`"
              style="cursor: pointer;"
              @click.stop="onMarkerClick(m)"
            >
              <!-- 游戏原版传送点鹰徽图标 -->
              <g v-if="m.type === 'fast_travel'" :opacity="isCollected(m) ? 0.68 : 0.98">
                <circle
                  r="11.5"
                  fill="rgba(7, 13, 24, 0.74)"
                  :stroke="selectedMarker === m ? WB_MAP_SVG_COLORS.markerWhite : isCollected(m) ? 'rgba(45,212,191,0.72)' : 'rgba(234,182,77,0.85)'"
                  :stroke-width="selectedMarker === m ? 2.4 : 1.5"
                />
                <image
                  :href="markerIconSrc(m)"
                  x="-11"
                  y="-11"
                  width="22"
                  height="22"
                />
              </g>

              <!-- 翠叶鼠 / 果实树 / 传奇宝箱·油田 / 手记：圆形徽章 + 原版游戏图标 -->
              <g v-else :opacity="isCollected(m) ? 0.38 : 0.98">
                <circle
                  r="13"
                  fill="rgba(8, 13, 24, 0.88)"
                  :stroke="selectedMarker === m ? WB_MAP_SVG_COLORS.markerWhite : markerColor(m.type)"
                  :stroke-width="selectedMarker === m ? 2.6 : 1.8"
                />
                <image
                  :href="markerIconSrc(m)"
                  x="-10"
                  y="-10"
                  width="20"
                  height="20"
                  clip-path="url(#atlas-boss-avatar-clip)"
                />
              </g>
              <title>{{ markerName(m) }} ({{ m.gameX }}, {{ m.gameY }})</title>
            </g>

            <!-- 2. 野外头目 & 捕食者：实机帕鲁圆形头像 Pin（捕食者带双层炽橙光环区分） -->
            <g
              v-for="(m, idx) in renderedBossMarkers"
              :key="`boss-${m.guid ?? idx}`"
              :transform="`translate(${m.pixelX}, ${m.pixelY}) scale(${bossPinScale()})`"
              :opacity="isCollected(m) ? 0.45 : 1"
              style="cursor: pointer;"
              @click.stop="onMarkerClick(m)"
            >
              <circle
                v-if="m.type === 'predator_boss'"
                r="17.5"
                fill="rgba(249, 115, 22, 0.24)"
                :stroke="WB_MAP_SVG_COLORS.predatorColor"
                stroke-width="1.4"
                stroke-dasharray="4 2.5"
              />
              <circle
                r="14"
                :fill="WB_MAP_SVG_COLORS.bossBg"
                :stroke="selectedMarker === m ? WB_MAP_SVG_COLORS.markerWhite : (markerCombatTier(m)?.color ?? (m.type === 'predator_boss' ? WB_MAP_SVG_COLORS.predatorColor : WB_MAP_SVG_COLORS.fieldBossColor))"
                :stroke-width="selectedMarker === m ? 2.8 : 2.1"
              />
              <image
                v-if="m.iconPath"
                :href="m.iconPath"
                x="-12"
                y="-12"
                width="24"
                height="24"
                clip-path="url(#atlas-boss-avatar-clip)"
              />
              <circle v-else r="8" :fill="m.type === 'predator_boss' ? WB_MAP_SVG_COLORS.predatorColor : WB_MAP_SVG_COLORS.fieldBossColor" />
              <g v-if="m.recommendedLevel && zoom >= 1.8" transform="translate(0, 14)">
                <rect
                  x="-15"
                  y="-5.5"
                  width="30"
                  height="11"
                  rx="4"
                  fill="rgba(7, 13, 18, 0.92)"
                  :stroke="markerCombatTier(m)?.color ?? WB_MAP_SVG_COLORS.noteColor"
                  stroke-width="0.9"
                />
                <text
                  x="0"
                  y="0.5"
                  text-anchor="middle"
                  dominant-baseline="central"
                  :fill="markerCombatTier(m)?.color ?? WB_MAP_SVG_COLORS.markerWhite"
                  font-size="7.5"
                  font-weight="700"
                  style="pointer-events: none; font-variant-numeric: tabular-nums;"
                >
                  Lv.{{ m.recommendedLevel }}
                </text>
              </g>
              <title>{{ markerName(m) }}{{ m.recommendedLevel ? ` · Lv.${m.recommendedLevel}` : '' }} ({{ m.gameX }}, {{ m.gameY }})</title>
            </g>

            <!-- 2.5 手机低倍空间聚合数字簇（点击直接放大展开） -->
            <g
              v-for="cluster in clusteredRenderData.clusters"
              :key="`cluster-${cluster.key}`"
              style="cursor: pointer;"
              @click.stop="onClusterClick(cluster)"
            >
              <circle
                :cx="cluster.x"
                :cy="cluster.y"
                :r="clusterRadius(cluster.count) * 1.24"
                :fill="cluster.color"
                opacity="0.22"
              />
              <circle
                :cx="cluster.x"
                :cy="cluster.y"
                :r="clusterRadius(cluster.count)"
                fill="rgba(9, 17, 20, 0.92)"
                :stroke="cluster.color"
                :stroke-width="2 * svgUnitsPerCssPx"
              />
              <text
                :x="cluster.x"
                :y="cluster.y"
                text-anchor="middle"
                dominant-baseline="central"
                :fill="WB_MAP_SVG_COLORS.markerWhite"
                :font-size="11.5 * svgUnitsPerCssPx"
                font-weight="700"
                style="pointer-events: none; font-variant-numeric: tabular-nums;"
              >
                {{ cluster.count }}
              </text>
            </g>

            <!-- 3. 选中态定位脉冲外环 -->
            <circle
              v-if="selectedMarker && clusteredRenderData.singles.includes(selectedMarker)"
              :cx="selectionRingProps(selectedMarker).cx"
              :cy="selectionRingProps(selectedMarker).cy"
              :r="selectionRingProps(selectedMarker).r"
              fill="none"
              :stroke="WB_MAP_SVG_COLORS.markerWhite"
              :stroke-width="selectionRingProps(selectedMarker).sw"
              :stroke-dasharray="`${6 * svgUnitsPerCssPx} ${4 * svgUnitsPerCssPx}`"
              opacity="0.94"
              style="pointer-events: none;"
            />
          </svg>

          <!-- 左下角悬浮据点详情卡 -->
          <div
            v-if="selectedBaseCamp"
            class="wb-map-detail-card"
            data-map-ui
            style="border-color: rgba(45, 212, 191, 0.45);"
          >
            <div style="display: flex; align-items: flex-start; gap: 10px;">
              <img
                :src="'./icons/map/base_camp.webp'"
                alt=""
                style="width: 38px; height: 38px; border-radius: 50%; background: var(--wb-surface-2); border: 1.5px solid var(--wb-accent); flex-shrink: 0; padding: 3px;"
              />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                  <strong style="font-size: 13.5px; color: var(--wb-text-strong);">
                    {{ formatBaseCampName(selectedBaseCamp.camp.name, selectedBaseCamp.idx, lang) }}
                  </strong>
                  <button
                    type="button"
                    class="wb-icon-close-btn"
                    :aria-label="isZh ? '关闭' : 'Close'"
                    @click.stop="selectedBaseCamp = null"
                  >
                    <X :size="14" />
                  </button>
                </div>
                <div class="wb-muted tabular-nums" style="font-size: 11.5px; margin-top: 3px;">
                  ({{ Math.round(selectedBaseCamp.camp.gameX) }}, {{ Math.round(selectedBaseCamp.camp.gameY) }}) ·
                  {{ isZh ? `在岗 ${selectedBaseCamp.camp.workerPalIds.length} 只 · 设施 ${selectedBaseCamp.camp.facilities.length} 座` : `${selectedBaseCamp.camp.workerPalIds.length} pals · ${selectedBaseCamp.camp.facilities.length} built` }}
                </div>
              </div>
            </div>
            <div style="margin-top: 10px; display: flex; justify-content: flex-end;">
              <n-button size="tiny" type="info" secondary @click.stop="emit('navigate-base', selectedBaseCamp.camp.baseCampId)">
                {{ isZh ? '查看该据点产能与挂机检查' : 'Open Base Check' }}
              </n-button>
            </div>
          </div>

          <!-- 左下角悬浮标点详情卡（点击标点即刻弹出，不占侧栏） -->
          <div
            v-else-if="selectedMarker"
            class="wb-map-detail-card"
            data-map-ui
          >
            <div style="display: flex; align-items: flex-start; gap: 10px;">
              <img
                :src="markerIconSrc(selectedMarker)"
                alt=""
                decoding="sync"
                style="width: 38px; height: 38px; border-radius: 50%; background: var(--wb-surface-2); flex-shrink: 0; object-fit: contain; padding: 2px;"
                :style="{ border: `1.5px solid ${markerColor(selectedMarker.type)}` }"
              />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                  <strong style="font-size: 13.5px; color: var(--wb-text-strong);">{{ markerName(selectedMarker) }}</strong>
                  <button
                    type="button"
                    class="wb-icon-close-btn"
                    :aria-label="isZh ? '关闭标点详情' : 'Close pin details'"
                    @click.stop="selectedMarker = null"
                  >
                    <X :size="14" />
                  </button>
                </div>
                <div class="wb-muted" style="font-size: 11.5px; margin-top: 2px;">
                  {{ markerTypeLabel(selectedMarker.type) }} · {{ markerRegion(selectedMarker) }}
                  <span :style="{ color: markerStatusInfo(selectedMarker).color, marginLeft: '6px' }">
                    · {{ markerStatusInfo(selectedMarker).text }}
                  </span>
                </div>
                <div
                  v-if="markerCombatTier(selectedMarker)"
                  style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 6px;"
                >
                  <span
                    class="wb-lv-pill tabular-nums"
                    :style="{
                      color: markerCombatTier(selectedMarker)!.color,
                      background: markerCombatTier(selectedMarker)!.bg,
                      borderColor: markerCombatTier(selectedMarker)!.border,
                    }"
                  >
                    {{ isZh ? `目标 Lv.${selectedMarker.recommendedLevel} vs 你 Lv.${player.level} · ${markerCombatTier(selectedMarker)!.labelZh}` : `Lv.${selectedMarker.recommendedLevel} vs You Lv.${player.level} · ${markerCombatTier(selectedMarker)!.labelEn}` }}
                  </span>
                  <span
                    v-if="selectedMarker.type === 'field_boss' && selectedMarker.recommendedLevel"
                    class="wb-sphere-chip tabular-nums"
                    style="padding: 1px 6px; font-size: 10.5px;"
                  >
                    <img
                      :src="getRecommendedSphereForTarget(selectedMarker.recommendedLevel).iconPath"
                      alt=""
                      style="width: 13px; height: 13px; object-fit: contain;"
                    />
                    <span>{{ isZh ? getRecommendedSphereForTarget(selectedMarker.recommendedLevel).nameZh : getRecommendedSphereForTarget(selectedMarker.recommendedLevel).nameEn }}</span>
                  </span>
                </div>
                <div
                  v-if="markerStatusInfo(selectedMarker).hint"
                  class="wb-muted"
                  style="font-size: 11px; margin-top: 3px; opacity: 0.84; line-height: 1.35;"
                >
                  {{ markerStatusInfo(selectedMarker).hint }}
                </div>
              </div>
            </div>

            <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; margin-top: 10px;">
              <button type="button" class="wb-coord-btn" @click.stop="copyCoords(selectedMarker)">
                <span class="tabular-nums">({{ selectedMarker.gameX }}, {{ selectedMarker.gameY }})</span>
                <component :is="copiedKey === (selectedMarker.guid ?? selectedMarker.nameZh) ? Check : Copy" :size="12" />
                <span style="font-size: 11px;">
                  {{ copiedKey === (selectedMarker.guid ?? selectedMarker.nameZh) ? (isZh ? '已复制' : 'Copied') : (isZh ? '复制' : 'Copy') }}
                </span>
              </button>
              <div style="display: flex; align-items: center; gap: 6px;">
                <n-button
                  v-if="!isSaveCollected(selectedMarker)"
                  size="tiny"
                  :type="isManuallyCollected(selectedMarker) ? 'success' : 'default'"
                  secondary
                  @click.stop="toggleManualCollected(selectedMarker)"
                >
                  <template #icon><CheckCircle2 :size="12" /></template>
                  {{
                    isManuallyCollected(selectedMarker)
                      ? (isZh ? '已打勾' : 'Checked')
                      : selectedMarker.type === 'field_boss' || selectedMarker.type === 'predator_boss' || selectedMarker.type === 'bounty_target' || selectedMarker.type === 'schematic_drop' || selectedMarker.type === 'skill_fruit_tree'
                        ? (isZh ? '标记已刷' : 'Mark Farmed')
                        : (isZh ? '标记已拿' : 'Mark Found')
                  }}
                </n-button>
                <n-button size="tiny" secondary type="info" @click.stop="focusMarker(selectedMarker)">
                  <template #icon><LocateFixed :size="12" /></template>
                  {{ isZh ? '放大定位' : 'Zoom In' }}
                </n-button>
              </div>
            </div>

            <div
              v-if="nearestFastTravelForSelected"
              class="wb-muted"
              style="display: flex; align-items: center; gap: 6px; margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--wb-border); font-size: 12px;"
            >
              <Navigation :size="12" style="color: var(--wb-accent); flex-shrink: 0;" />
              <span>{{ isZh ? `最近传送：${nearestFastTravelForSelected.marker.nameZh}` : `Nearest: ${markerName(nearestFastTravelForSelected.marker)}` }}</span>
              <n-tag size="tiny" :bordered="false" :type="nearestFastTravelForSelected.unlocked ? 'info' : 'warning'">
                {{ nearestFastTravelForSelected.unlocked ? (isZh ? '已解锁' : 'Unlocked') : (isZh ? '未解锁' : 'Locked') }}
              </n-tag>
            </div>
          </div>
        </div>
      </div>

      <!-- 右侧按传送点分组补漏抽屉 -->
      <div
        v-if="showRoutePanel"
        class="wb-card wb-atlas-route-card"
      >
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <strong style="font-size: 14px;">{{ isZh ? '按最近传送点补漏' : 'Checklist by Fast Travel' }}</strong>
          <span class="wb-muted tabular-nums">{{ isZh ? `${groupedStops.groups.length} 个传送点区域` : `${groupedStops.groups.length} zone(s)` }}</span>
        </div>

        <n-input
          v-model:value="routeSearch"
          size="small"
          clearable
          :placeholder="isZh ? '过滤下方补漏清单（如 疾旋鼬）' : 'Filter checklist below…'"
        />

        <div style="flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; padding-right: 4px;">
          <div
            v-if="groupedStops.groups.length === 0"
            class="wb-muted"
            style="padding: 24px 10px; text-align: center;"
          >
            {{ isZh ? '当前筛选下暂无待补漏点位。' : 'No remaining pins for current filter.' }}
          </div>
          <div
            v-for="(grp, gIdx) in groupedStops.groups"
            :key="gIdx"
            style="padding: 8px 0; border-bottom: 1px solid var(--wb-border);"
          >
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 6px;">
              <span style="display: inline-flex; align-items: center; gap: 6px; min-width: 0;">
                <Navigation :size="13" style="color: var(--wb-accent); flex-shrink: 0;" />
                <strong style="font-size: 12.5px; color: var(--wb-text-strong); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                  {{ grp.anchorFastTravel ? markerName(grp.anchorFastTravel) : (isZh ? '未绑定传送点' : 'Unlinked Waypoint') }}
                </strong>
              </span>
              <span
                style="font-size: 11px; font-weight: 500; flex-shrink: 0;"
                :style="{ color: grp.anchorUnlocked ? 'var(--wb-accent-soft)' : 'var(--wb-gold)' }"
              >
                {{ grp.anchorUnlocked ? (isZh ? '已开' : 'Open') : (isZh ? '未开' : 'Locked') }}
              </span>
            </div>
            <div style="display: flex; flex-direction: column; gap: 2px;">
              <button
                v-for="(stop, sIdx) in grp.stops"
                :key="stop.marker.guid ?? sIdx"
                type="button"
                class="wb-radar-stop"
                :class="{ 'is-selected': selectedMarker === stop.marker }"
                :title="`${markerName(stop.marker)} (${stop.marker.gameX}, ${stop.marker.gameY})`"
                @click="focusMarker(stop.marker)"
              >
                <img
                  :src="markerIconSrc(stop.marker)"
                  alt=""
                  style="width: 17px; height: 17px; border-radius: 50%; object-fit: contain; flex-shrink: 0;"
                />
                <div style="min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 2px; text-align: left;">
                  <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0;">
                    <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; font-size: 12px; color: var(--wb-text);">
                      {{ markerName(stop.marker) }}
                    </span>
                    <span
                      v-if="markerCombatTier(stop.marker)"
                      class="wb-lv-pill tabular-nums"
                      style="padding: 0 5px; font-size: 10px; flex-shrink: 0;"
                      :style="{
                        color: markerCombatTier(stop.marker)!.color,
                        background: markerCombatTier(stop.marker)!.bg,
                        borderColor: markerCombatTier(stop.marker)!.border,
                      }"
                    >
                      Lv.{{ stop.marker.recommendedLevel }} · {{ isZh ? markerCombatTier(stop.marker)!.shortZh : markerCombatTier(stop.marker)!.shortEn }}
                    </span>
                    <span v-else class="wb-muted tabular-nums" style="font-size: 11px; flex-shrink: 0;">
                      ({{ stop.marker.gameX }}, {{ stop.marker.gameY }})
                    </span>
                  </div>
                  <div v-if="markerCombatTier(stop.marker)" class="wb-muted tabular-nums" style="font-size: 10.5px;">
                    ({{ stop.marker.gameX }}, {{ stop.marker.gameY }})
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
