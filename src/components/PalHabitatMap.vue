<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { NButton, NTag } from 'naive-ui';
import {
  Compass,
  Crosshair,
  MapPin,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  Navigation,
  Plus,
  RotateCcw,
  Sparkles,
  Sun,
  Sunrise,
  Trees,
} from 'lucide-vue-next';
import type { MapMarker } from '@/contracts/game-data';
import { HABITAT_REGION_EN, HABITAT_SPECIAL_NOTE_EN } from '@/i18n/engine-en';
import { evaluateCombatLevelTier, formatLvSpan } from '@/utils/level-progression';
import { WB_MAP_SVG_COLORS } from '@/styles/theme-tokens';

export interface SpeciesRegionLevel {
  regionZh: string;
  regionEn: string;
  minLv: number;
  maxLv: number;
  kind: string;
}

export interface SpeciesHabitatRecord {
  dayWorld?: Array<[number, number, number]>;
  nightWorld?: Array<[number, number, number]>;
  dayTree?: Array<[number, number, number]>;
  nightTree?: Array<[number, number, number]>;
  bossWorld?: Array<[number, number, number, number, number]>;
  bossTree?: Array<[number, number, number, number, number]>;
  regions: string[];
  regionLevels?: SpeciesRegionLevel[];
  specialNote?: string;
}

export interface HabitatDataset {
  version: number;
  coordScale: number;
  speciesCount: number;
  species: Record<string, SpeciesHabitatRecord>;
}

const props = defineProps<{
  speciesId: string;
  speciesName: string;
  speciesIcon?: string;
  habitat: SpeciesHabitatRecord | null;
  loading?: boolean;
  hasFieldBoss?: boolean;
  playerLevel?: number;
  lang?: 'zh' | 'en';
  fastTravelMarkers?: MapMarker[];
  acquisitionKind?: string;
  acquisitionSummaryZh?: string;
  acquisitionSummaryEn?: string;
}>();

const isZh = computed(() => props.lang !== 'en');

const emit = defineEmits<{
  (e: 'locate-boss'): void;
  (e: 'breed-lookup'): void;
}>();

type TimeMode = 'both' | 'day' | 'night';
type MapLayer = 'world' | 'tree';

const MAP_SIZE = 2048;
const MAX_ZOOM = 16;

const timeMode = ref<TimeMode>('both');
const activeLayer = ref<MapLayer>('world');
const showWaypoints = ref(true);
const isExpanded = ref(false);

const zoom = ref(1);
const viewCenterX = ref(1024);
const viewCenterY = ref(1024);
const stageRef = ref<HTMLDivElement | null>(null);
const boxWidth = ref(680);
const boxHeight = ref(380);

const isDragging = ref(false);
const activePointers = new Map<number, { x: number; y: number }>();
let dragPointerId: number | null = null;
let dragStartClientX = 0;
let dragStartClientY = 0;
let dragStartCenterX = 1024;
let dragStartCenterY = 1024;
let movedDuringDrag = false;
let isPinching = false;
let pinchStartDist = 0;
let pinchStartZoom = 1;
let pinchAnchorX = 1024;
let pinchAnchorY = 1024;
let resizeObs: ResizeObserver | null = null;

const hoveredBoss = ref<[number, number, number, number, number] | null>(null);
const hoveredWaypoint = ref<MapMarker | null>(null);
const cursorGameCoords = ref<{ x: number; y: number } | null>(null);
const settledHdTileKeys = ref<Set<string>>(new Set());

const hasWorldData = computed(() => {
  const h = props.habitat;
  if (!h) return false;
  return Boolean(h.dayWorld?.length || h.nightWorld?.length || h.bossWorld?.length);
});

const hasTreeData = computed(() => {
  const h = props.habitat;
  if (!h) return false;
  return Boolean(h.dayTree?.length || h.nightTree?.length || h.bossTree?.length);
});

const hasAnyMapData = computed(() => hasWorldData.value || hasTreeData.value);

const hasWildCloud = computed(() => {
  const h = props.habitat;
  if (!h) return false;
  return Boolean(h.dayWorld?.length || h.nightWorld?.length || h.dayTree?.length || h.nightTree?.length);
});

const dayPoints = computed(() =>
  activeLayer.value === 'tree' ? props.habitat?.dayTree ?? [] : props.habitat?.dayWorld ?? []
);
const nightPoints = computed(() =>
  activeLayer.value === 'tree' ? props.habitat?.nightTree ?? [] : props.habitat?.nightWorld ?? []
);
const bossPoints = computed(() =>
  activeLayer.value === 'tree' ? props.habitat?.bossTree ?? [] : props.habitat?.bossWorld ?? []
);

const isNightOnly = computed(() => {
  const h = props.habitat;
  if (!h) return false;
  const d = (h.dayWorld?.length ?? 0) + (h.dayTree?.length ?? 0);
  const n = (h.nightWorld?.length ?? 0) + (h.nightTree?.length ?? 0);
  return d === 0 && n > 0;
});

const isNightExpanded = computed(() => {
  const h = props.habitat;
  if (!h) return false;
  const d = (h.dayWorld?.length ?? 0) + (h.dayTree?.length ?? 0);
  const n = (h.nightWorld?.length ?? 0) + (h.nightTree?.length ?? 0);
  return d > 0 && n > d * 1.25;
});

const isDayOnly = computed(() => {
  const h = props.habitat;
  if (!h) return false;
  const d = (h.dayWorld?.length ?? 0) + (h.dayTree?.length ?? 0);
  const n = (h.nightWorld?.length ?? 0) + (h.nightTree?.length ?? 0);
  return d > 0 && n === 0;
});

const scheduleBadgeText = computed(() => {
  if (!hasAnyMapData.value) return '';
  if (props.acquisitionKind === 'fishing') {
    if (isNightExpanded.value) return isZh.value ? '水域垂钓 · 夜晚点位更多' : 'Fishing · Wider at Night';
    return isZh.value ? '水域垂钓点分布' : 'Fishing Spots';
  }
  const wildCount =
    (props.habitat?.dayWorld?.length ?? 0) +
    (props.habitat?.nightWorld?.length ?? 0) +
    (props.habitat?.dayTree?.length ?? 0) +
    (props.habitat?.nightTree?.length ?? 0);
  if (wildCount === 0 && bossPoints.value.length > 0) {
    if (activeLayer.value === 'tree') return isZh.value ? '世界树固定头目' : 'World Tree Boss';
    return isZh.value ? '固定头目点位' : 'Fixed Alpha Boss';
  }
  if (isNightOnly.value) return isZh.value ? '仅夜晚出没' : 'Night Only';
  if (isDayOnly.value) return isZh.value ? '仅白天出没' : 'Day Only';
  if (isNightExpanded.value) return isZh.value ? '全天出没 · 夜晚范围显著扩大' : 'All Day · Wider at Night';
  return isZh.value ? '全天均会出没' : 'All Day';
});

const acquisitionSummaryText = computed(() =>
  isZh.value ? props.acquisitionSummaryZh ?? '' : props.acquisitionSummaryEn ?? props.acquisitionSummaryZh ?? ''
);

const emptyCardTitle = computed(() => {
  const k = props.acquisitionKind;
  if (k === 'mutation_egg') return isZh.value ? '闪耀突变蛋限定 · 不可野外捕捉' : 'Radiant Mutated Egg Exclusive';
  if (k === 'raid_boss') return isZh.value ? '召唤祭坛石板团本获取' : 'Summoning Altar Raid Boss';
  if (k === 'meteor_event') return isZh.value ? '天降陨石随机事件获取' : 'Meteorite Fall Event Exclusive';
  if (k === 'dungeon_only') return isZh.value ? '地下城洞窟专属刷新' : 'Dungeon-Exclusive Spawn';
  return isZh.value ? '特定途径获取' : 'Special Acquisition';
});

const mapImgSrc = computed(() =>
  activeLayer.value === 'tree' ? './data/game/tree_map.webp' : './data/game/world_map.webp'
);

/** 2048px -> 实机游戏坐标 (GameX, GameY)，1.1 双图实测最大误差 <= 1 坐标单位 */
function pixelToGameCoords(px2048: number, py2048: number): { x: number; y: number } {
  if (activeLayer.value === 'tree') {
    return {
      x: Math.round(px2048 * 0.36364232 - 2126.1005),
      y: Math.round(py2048 * -0.36367863 + 1771.4166),
    };
  }
  return {
    x: Math.round(px2048 * 1.54118089 - 1921.6669),
    y: Math.round(py2048 * -1.54116163 + 1031.0775),
  };
}

/** 根据当前容器宽高比与缩放倍率计算 SVG viewBox（与全岛地图引擎同源） */
const viewBoxRect = computed(() => {
  const aspect = Math.max(0.25, boxHeight.value / Math.max(1, boxWidth.value));
  const baseW = aspect < 1 ? MAP_SIZE / aspect : MAP_SIZE;
  const w = baseW / zoom.value;
  const h = w * aspect;
  const x = viewCenterX.value - w / 2;
  const y = viewCenterY.value - h / 2;
  return { x, y, w, h, cx: viewCenterX.value, cy: viewCenterY.value };
});

const viewBoxAttr = computed(() => {
  const r = viewBoxRect.value;
  return `${r.x.toFixed(2)} ${r.y.toFixed(2)} ${r.w.toFixed(2)} ${r.h.toFixed(2)}`;
});

/** 1 屏幕 CSS 像素对应多少 SVG 逻辑单位（用于让标点、描边、文字在 100%~1600% 全程保持锐利恒定视觉尺寸） */
const unitsPerPx = computed(() => viewBoxRect.value.w / Math.max(1, boxWidth.value));

/** 放大 >= 1.8x 时按视野按需流式加载 8K (4×4 of 2048px) 超清瓦片 */
const visibleHdTiles = computed(() => {
  if (zoom.value < 1.8) return [];
  const r = viewBoxRect.value;
  const tileUnit = MAP_SIZE / 4; // 512 SVG units = 2048 physical pixels
  const minC = Math.max(0, Math.floor(r.x / tileUnit));
  const maxC = Math.min(3, Math.floor((r.x + r.w) / tileUnit));
  const minR = Math.max(0, Math.floor(r.y / tileUnit));
  const maxR = Math.min(3, Math.floor((r.y + r.h) / tileUnit));
  const list: Array<{ key: string; href: string; x: number; y: number; size: number }> = [];
  for (let row = minR; row <= maxR; row++) {
    for (let col = minC; col <= maxC; col++) {
      list.push({
        key: `${activeLayer.value}-${col}-${row}`,
        href: `./data/game/tiles/${activeLayer.value}/${col}_${row}.webp`,
        x: col * tileUnit,
        y: row * tileUnit,
        size: tileUnit,
      });
    }
  }
  return list;
});

function markHdTileSettled(key: string) {
  if (settledHdTileKeys.value.has(key)) return;
  const next = new Set(settledHdTileKeys.value);
  next.add(key);
  settledHdTileKeys.value = next;
}

/** 2048 空间坐标点集（分离全天/白天点与仅夜晚扩展点，消除雾糊叠加） */
const renderedSpawnPoints = computed(() => {
  const showDay = timeMode.value === 'day' || timeMode.value === 'both';
  const showNight = timeMode.value === 'night' || timeMode.value === 'both';

  const dayList: Array<{ cx: number; cy: number; w: number }> = [];
  const nightList: Array<{ cx: number; cy: number; w: number }> = [];

  if (timeMode.value === 'both' && dayPoints.value.length > 0 && nightPoints.value.length > 0) {
    const dayGrid = new Set(dayPoints.value.map(([x, y]) => `${Math.round(x / 14)}:${Math.round(y / 14)}`));
    for (const [x, y, w] of nightPoints.value) {
      if (!dayGrid.has(`${Math.round(x / 14)}:${Math.round(y / 14)}`)) {
        nightList.push({ cx: x * 2, cy: y * 2, w });
      }
    }
    for (const [x, y, w] of dayPoints.value) {
      dayList.push({ cx: x * 2, cy: y * 2, w });
    }
    return { dayList, nightList };
  }

  if (showNight) {
    for (const [x, y, w] of nightPoints.value) {
      nightList.push({ cx: x * 2, cy: y * 2, w });
    }
  }
  if (showDay) {
    for (const [x, y, w] of dayPoints.value) {
      dayList.push({ cx: x * 2, cy: y * 2, w });
    }
  }
  return { dayList, nightList };
});

/** 紧致战术区域半径（随放大微缩，绝不糊掉下方海岸线/岛屿地形） */
function zoneRadiusFor(weight: number): number {
  const isTree = activeLayer.value === 'tree';
  const isFish = props.acquisitionKind === 'fishing';
  const base = isTree ? 44 : isFish ? 19 : 24;
  const bonus = Math.min(weight, 5) * (isTree ? 3.5 : 1.8);
  const shrink = Math.pow(Math.max(1, zoom.value), 0.34);
  return Math.max(isTree ? 20 : 10, (base + bonus) / shrink);
}

/** 当前图层的实机传送点 */
const layerWaypoints = computed<MapMarker[]>(() => {
  const list = props.fastTravelMarkers ?? [];
  return list.filter((m) => {
    const inTree = m.regionEn === 'World Tree' || m.regionZh.includes('世界树');
    return activeLayer.value === 'tree' ? inTree : !inTree;
  });
});

/** 计算当前物种核心重心（优先头目点，其次栖息点均值） */
const focalCentroid2048 = computed<{ x: number; y: number } | null>(() => {
  if (bossPoints.value.length > 0 && dayPoints.value.length === 0 && nightPoints.value.length === 0) {
    const sx = bossPoints.value.reduce((a, b) => a + b[0] * 2, 0) / bossPoints.value.length;
    const sy = bossPoints.value.reduce((a, b) => a + b[1] * 2, 0) / bossPoints.value.length;
    return { x: sx, y: sy };
  }
  const pts = [...dayPoints.value, ...nightPoints.value];
  if (pts.length > 0) {
    const sx = pts.reduce((a, b) => a + b[0] * 2, 0) / pts.length;
    const sy = pts.reduce((a, b) => a + b[1] * 2, 0) / pts.length;
    return { x: sx, y: sy };
  }
  if (bossPoints.value.length > 0) {
    return { x: bossPoints.value[0][0] * 2, y: bossPoints.value[0][1] * 2 };
  }
  return null;
});

/** 距离头目（或集中栖息地）最近的传送点（用于导航提示） */
const nearestFastTravel = computed<MapMarker | null>(() => {
  const list = layerWaypoints.value;
  if (list.length === 0) return null;
  const anchor =
    bossPoints.value.length > 0
      ? { x: bossPoints.value[0][0] * 2, y: bossPoints.value[0][1] * 2 }
      : focalCentroid2048.value;
  if (!anchor) return null;
  let best: MapMarker | null = null;
  let bestD = Infinity;
  for (const m of list) {
    const d = Math.hypot(m.pixelX - anchor.x, m.pixelY - anchor.y);
    if (d < bestD) {
      bestD = d;
      best = m;
    }
  }
  return best;
});

/** 当前视野内展示的传送点：低倍仅显附近 4 座不遮挡，放大 >= 2.2x 显视野内全部并带地名标签 */
const visibleWaypoints = computed<Array<{ marker: MapMarker; showLabel: boolean; isNearest: boolean }>>(() => {
  if (!showWaypoints.value || layerWaypoints.value.length === 0) return [];
  const nearestGuid = nearestFastTravel.value?.guid;
  const r = viewBoxRect.value;
  const pad = r.w * 0.08;

  if (zoom.value >= 2.2) {
    return layerWaypoints.value
      .filter(
        (m) =>
          m.pixelX >= r.x - pad &&
          m.pixelX <= r.x + r.w + pad &&
          m.pixelY >= r.y - pad &&
          m.pixelY <= r.y + r.h + pad
      )
      .slice(0, 28)
      .map((m) => ({
        marker: m,
        showLabel: zoom.value >= 2.6 || m.guid === nearestGuid,
        isNearest: m.guid === nearestGuid,
      }));
  }

  // 低倍率仅显示靠近栖息重心的最近 4 座传送点
  const anchor = focalCentroid2048.value ?? { x: 1024, y: 1024 };
  return [...layerWaypoints.value]
    .sort((a, b) => Math.hypot(a.pixelX - anchor.x, a.pixelY - anchor.y) - Math.hypot(b.pixelX - anchor.x, b.pixelY - anchor.y))
    .slice(0, 4)
    .map((m) => ({
      marker: m,
      showLabel: m.guid === nearestGuid && zoom.value >= 1.5,
      isNearest: m.guid === nearestGuid,
    }));
});

function clampCenter(nx: number, ny: number, z: number) {
  const aspect = Math.max(0.25, boxHeight.value / Math.max(1, boxWidth.value));
  const baseW = aspect < 1 ? MAP_SIZE / aspect : MAP_SIZE;
  const vw = baseW / z;
  const vh = vw * aspect;
  const cx = vw >= MAP_SIZE ? MAP_SIZE / 2 : Math.max(vw / 2, Math.min(MAP_SIZE - vw / 2, nx));
  const cy = vh >= MAP_SIZE ? MAP_SIZE / 2 : Math.max(vh / 2, Math.min(MAP_SIZE - vh / 2, ny));
  return { cx, cy };
}

function setZoom(nextZ: number, anchorClientX?: number, anchorClientY?: number) {
  const newZ = Math.max(1, Math.min(MAX_ZOOM, Number(nextZ.toFixed(2))));
  if (anchorClientX !== undefined && anchorClientY !== undefined && stageRef.value) {
    const rect = stageRef.value.getBoundingClientRect();
    const r = viewBoxRect.value;
    const fx = (anchorClientX - rect.left) / Math.max(1, rect.width);
    const fy = (anchorClientY - rect.top) / Math.max(1, rect.height);
    const worldX = r.x + fx * r.w;
    const worldY = r.y + fy * r.h;

    const aspect = Math.max(0.25, boxHeight.value / Math.max(1, boxWidth.value));
    const baseW = aspect < 1 ? MAP_SIZE / aspect : MAP_SIZE;
    const newW = baseW / newZ;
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

function resetView(autoFrame = true) {
  const pts2048 = [
    ...dayPoints.value.map(([x, y]) => [x * 2, y * 2] as const),
    ...nightPoints.value.map(([x, y]) => [x * 2, y * 2] as const),
    ...bossPoints.value.map(([x, y]) => [x * 2, y * 2] as const),
  ];
  if (!autoFrame || pts2048.length === 0) {
    zoom.value = 1;
    viewCenterX.value = 1024;
    viewCenterY.value = 1024;
    return;
  }

  let minX = MAP_SIZE;
  let maxX = 0;
  let minY = MAP_SIZE;
  let maxY = 0;
  for (const [x, y] of pts2048) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  // 纯单点头目（如夜蔓爵、暮尘蛾、枯星龙、空涡龙）：直接聚焦 4.5x 8K 清晰展示周边地形与传送点
  const isBossOnlyView = dayPoints.value.length === 0 && nightPoints.value.length === 0 && bossPoints.value.length > 0;
  if (isBossOnlyView && bossPoints.value.length === 1) {
    zoom.value = 4.5;
    const c = clampCenter(cx, cy, 4.5);
    viewCenterX.value = c.cx;
    viewCenterY.value = c.cy;
    return;
  }

  const aspect = Math.max(0.25, boxHeight.value / Math.max(1, boxWidth.value));
  const baseW = aspect < 1 ? MAP_SIZE / aspect : MAP_SIZE;
  const spanX = Math.max(maxX - minX, 70);
  const spanY = Math.max(maxY - minY, 70);
  const pad = activeLayer.value === 'tree' ? 220 : 150;
  const fitZ = Math.min(baseW / (spanX + pad * 1.4), MAP_SIZE / (spanY + pad));

  if (fitZ <= 1.25) {
    zoom.value = 1;
    viewCenterX.value = 1024;
    viewCenterY.value = 1024;
    return;
  }
  // 小岛禁猎区（如第三禁猎区颚莉丝）自动直推至 5x~6.5x，开窗即看清具体岛屿方位
  const targetZ = Number(Math.max(1.5, Math.min(6.5, fitZ)).toFixed(2));
  zoom.value = targetZ;
  const c = clampCenter(cx, cy, targetZ);
  viewCenterX.value = c.cx;
  viewCenterY.value = c.cy;
}

function onWheel(e: WheelEvent) {
  const factor = e.deltaY < 0 ? 1.3 : 0.77;
  setZoom(zoom.value * factor, e.clientX, e.clientY);
}

function onDoubleClick(e: MouseEvent) {
  if ((e.target as HTMLElement | null)?.closest('[data-hab-ui]')) return;
  const nextZ = zoom.value >= 12 ? 1 : zoom.value * 2;
  setZoom(nextZ, e.clientX, e.clientY);
}

function updateCursorCoords(e: PointerEvent) {
  if (!stageRef.value) return;
  const rect = stageRef.value.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const fx = (e.clientX - rect.left) / rect.width;
  const fy = (e.clientY - rect.top) / rect.height;
  const r = viewBoxRect.value;
  const wx = r.x + fx * r.w;
  const wy = r.y + fy * r.h;
  if (wx >= 0 && wx <= MAP_SIZE && wy >= 0 && wy <= MAP_SIZE) {
    cursorGameCoords.value = pixelToGameCoords(wx, wy);
  } else {
    cursorGameCoords.value = null;
  }
}

function beginPinchGesture() {
  const pts = Array.from(activePointers.values());
  if (pts.length < 2 || !stageRef.value) return;
  for (const pid of activePointers.keys()) {
    try {
      if (!stageRef.value.hasPointerCapture(pid)) {
        stageRef.value.setPointerCapture(pid);
      }
    } catch {
      // ignore
    }
  }
  const rect = stageRef.value.getBoundingClientRect();
  const midX = (pts[0].x + pts[1].x) / 2;
  const midY = (pts[0].y + pts[1].y) / 2;
  const r = viewBoxRect.value;
  const fx = (midX - rect.left) / Math.max(1, rect.width);
  const fy = (midY - rect.top) / Math.max(1, rect.height);
  pinchStartDist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
  pinchStartZoom = zoom.value;
  pinchAnchorX = r.x + fx * r.w;
  pinchAnchorY = r.y + fy * r.h;
  isPinching = true;
  isDragging.value = true;
  movedDuringDrag = true;
}

function onPointerDown(e: PointerEvent) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if ((e.target as HTMLElement | null)?.closest('[data-hab-ui]')) return;

  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (activePointers.size >= 2) {
    beginPinchGesture();
    return;
  }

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
  updateCursorCoords(e);
  if (!activePointers.has(e.pointerId) || !stageRef.value) return;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (activePointers.size >= 2 && isPinching) {
    const pts = Array.from(activePointers.values());
    const rect = stageRef.value.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const curDist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
    const nextZ = Math.max(1, Math.min(MAX_ZOOM, Number((pinchStartZoom * (curDist / pinchStartDist)).toFixed(2))));
    const midX = (pts[0].x + pts[1].x) / 2;
    const midY = (pts[0].y + pts[1].y) / 2;
    const fx = (midX - rect.left) / rect.width;
    const fy = (midY - rect.top) / rect.height;
    const aspect = Math.max(0.25, boxHeight.value / Math.max(1, boxWidth.value));
    const baseW = aspect < 1 ? MAP_SIZE / aspect : MAP_SIZE;
    const newW = baseW / nextZ;
    const newH = newW * aspect;
    zoom.value = nextZ;
    const c = clampCenter(pinchAnchorX - (fx - 0.5) * newW, pinchAnchorY - (fy - 0.5) * newH, nextZ);
    viewCenterX.value = c.cx;
    viewCenterY.value = c.cy;
    return;
  }

  if (!isDragging.value || dragPointerId !== e.pointerId) return;
  const dxPx = e.clientX - dragStartClientX;
  const dyPx = e.clientY - dragStartClientY;
  const moveThreshold = e.pointerType === 'touch' ? 6 : 3;
  if (!movedDuringDrag && Math.hypot(dxPx, dyPx) > moveThreshold) {
    movedDuringDrag = true;
    try {
      stageRef.value.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }
  if (!movedDuringDrag) return;
  const rect = stageRef.value.getBoundingClientRect();
  if (rect.width <= 0) return;
  const u = viewBoxRect.value.w / rect.width;
  const c = clampCenter(dragStartCenterX - dxPx * u, dragStartCenterY - dyPx * u, zoom.value);
  viewCenterX.value = c.cx;
  viewCenterY.value = c.cy;
}

function onPointerUp(e: PointerEvent) {
  activePointers.delete(e.pointerId);
  try {
    if (stageRef.value?.hasPointerCapture(e.pointerId)) {
      stageRef.value.releasePointerCapture(e.pointerId);
    }
  } catch {
    // ignore
  }
  if (activePointers.size < 2) isPinching = false;
  if (dragPointerId === e.pointerId) dragPointerId = null;
  if (activePointers.size === 0) isDragging.value = false;
}

function onPointerLeave() {
  cursorGameCoords.value = null;
}

watch(
  () => [props.speciesId, props.habitat],
  () => {
    hoveredBoss.value = null;
    hoveredWaypoint.value = null;
    if (!hasWorldData.value && hasTreeData.value) {
      activeLayer.value = 'tree';
    } else {
      activeLayer.value = 'world';
    }
    if (isNightOnly.value) {
      timeMode.value = 'night';
    } else if (isDayOnly.value) {
      timeMode.value = 'day';
    } else {
      timeMode.value = 'both';
    }
    resetView(true);
  },
  { immediate: true }
);

function attachResizeObserver() {
  if (resizeObs) {
    resizeObs.disconnect();
    resizeObs = null;
  }
  if (!stageRef.value || typeof ResizeObserver === 'undefined') return;
  const updateSize = () => {
    if (!stageRef.value) return;
    const rect = stageRef.value.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      boxWidth.value = rect.width;
      boxHeight.value = rect.height;
    }
  };
  updateSize();
  resizeObs = new ResizeObserver(updateSize);
  resizeObs.observe(stageRef.value);
}

watch([stageRef, isExpanded], () => {
  attachResizeObserver();
});

onMounted(() => {
  attachResizeObserver();
});

onBeforeUnmount(() => {
  if (resizeObs) {
    resizeObs.disconnect();
    resizeObs = null;
  }
});
</script>

<template>
  <div class="wb-habitat-panel" :class="{ 'is-tree-layer': hasAnyMapData && activeLayer === 'tree' }">
    <!-- 顶部栏：标题 + 世界树标识 + 昼/夜切换 + 主岛/世界树切换 + 传送点开关 -->
    <div class="wb-habitat-head">
      <div style="display: flex; align-items: center; gap: 7px; flex-wrap: wrap;">
        <Trees v-if="hasAnyMapData && activeLayer === 'tree'" :size="14" style="color: var(--wb-emerald);" />
        <MapPin v-else :size="14" style="color: var(--wb-gold);" />
        <strong style="font-size: 13px; color: var(--wb-text-strong);">
          {{
            hasAnyMapData
              ? activeLayer === 'tree'
                ? (isZh ? '世界树栖息与头目分布图' : 'World Tree Habitat & Boss Map')
                : (isZh ? '栖息区域精准分布图' : 'Tactical Habitat Map')
              : (isZh ? '获取途径与位置说明' : 'Acquisition & Location')
          }}
        </strong>
        <n-tag
          v-if="hasAnyMapData && activeLayer === 'tree'"
          size="tiny"
          :bordered="false"
          type="success"
        >
          {{ isZh ? '世界树地图' : 'World Tree' }}
        </n-tag>
        <n-tag v-if="scheduleBadgeText" size="tiny" :bordered="false" :type="isNightOnly ? 'info' : 'warning'">
          {{ scheduleBadgeText }}
        </n-tag>
      </div>

      <div v-if="hasAnyMapData" style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
        <!-- 昼/夜/同显开关（仅在存在野生/垂钓点位时展示） -->
        <div v-if="hasWildCloud" class="wb-hab-seg" role="group" :aria-label="isZh ? '昼夜栖息切换' : 'Time of day'">
          <button
            type="button"
            class="wb-hab-seg-btn"
            :class="{ 'is-active': timeMode === 'both' }"
            @click="timeMode = 'both'"
          >
            <Sunrise :size="12" />
            <span>{{ isZh ? '昼夜' : 'Both' }}</span>
          </button>
          <button
            type="button"
            class="wb-hab-seg-btn is-day"
            :class="{ 'is-active': timeMode === 'day' }"
            @click="timeMode = 'day'"
          >
            <Sun :size="12" />
            <span>{{ isZh ? '白天' : 'Day' }}</span>
          </button>
          <button
            type="button"
            class="wb-hab-seg-btn is-night"
            :class="{ 'is-active': timeMode === 'night' }"
            @click="timeMode = 'night'"
          >
            <Moon :size="12" />
            <span>{{ isZh ? '夜晚' : 'Night' }}</span>
          </button>
        </div>

        <!-- 同时栖息于主岛和世界树时显示图层切换 -->
        <div v-if="hasWorldData && hasTreeData" class="wb-hab-seg">
          <button
            type="button"
            class="wb-hab-seg-btn"
            :class="{ 'is-active': activeLayer === 'world' }"
            @click="activeLayer = 'world'; hoveredBoss = null; hoveredWaypoint = null; resetView(true)"
          >
            {{ isZh ? '主岛' : 'Main' }}
          </button>
          <button
            type="button"
            class="wb-hab-seg-btn is-tree"
            :class="{ 'is-active': activeLayer === 'tree' }"
            @click="activeLayer = 'tree'; hoveredBoss = null; hoveredWaypoint = null; resetView(true)"
          >
            {{ isZh ? '世界树' : 'Tree' }}
          </button>
        </div>

        <!-- 传送点地标开关 -->
        <button
          v-if="layerWaypoints.length > 0"
          type="button"
          class="wb-hab-seg-btn wb-hab-wp-toggle"
          :class="{ 'is-active': showWaypoints }"
          :title="isZh ? '显示/隐藏附近传送点地标，方便对齐方位' : 'Toggle nearby Fast Travel landmarks'"
          @click="showWaypoints = !showWaypoints"
        >
          <Navigation :size="11" />
          <span>{{ isZh ? '传送点' : 'Waypoints' }}</span>
        </button>
      </div>
    </div>

    <!-- 针对垂钓/世界树BOSS/禁猎/1.1迁移物种的 1.1 明确获取条 -->
    <div v-if="hasAnyMapData && acquisitionSummaryText" class="wb-hab-acq-banner">
      <Sparkles :size="13" style="color: var(--wb-gold); flex-shrink: 0; margin-top: 2px;" />
      <span>{{ acquisitionSummaryText }}</span>
    </div>

    <!-- 加载态 -->
    <div v-if="loading" class="wb-muted" style="padding: 22px 0; text-align: center; font-size: 12px;">
      {{ isZh ? '正在加载 1.1 官方栖息分布数据…' : 'Loading 1.1 habitat map…' }}
    </div>

    <!-- 无大世界野外地图的物种（闪耀突变蛋 / 地下城专属 / 石板团本 / 天降陨石）：明确具体获取卡，绝不模糊 -->
    <div v-else-if="!hasAnyMapData" class="wb-habitat-empty">
      <div style="display: flex; align-items: flex-start; gap: 10px; flex-wrap: wrap;">
        <Sparkles :size="16" style="color: var(--wb-gold); flex-shrink: 0; margin-top: 2px;" />
        <div style="flex: 1; min-width: 220px;">
          <div style="font-size: 13px; font-weight: 600; color: var(--wb-text-strong);">{{ emptyCardTitle }}</div>
          <div style="font-size: 12.2px; color: var(--wb-text-soft); margin-top: 4px; line-height: 1.6;">
            {{
              acquisitionSummaryText ||
              (isZh
                ? (habitat?.specialNote || '请通过下方固定配种公式或对应副本获取。')
                : ((habitat?.specialNote && HABITAT_SPECIAL_NOTE_EN[habitat.specialNote]) || 'Obtain via the verified method or breeding pairs below.'))
            }}
          </div>
        </div>
        <n-button
          v-if="acquisitionKind !== 'mutation_egg'"
          size="tiny"
          type="info"
          secondary
          @click="emit('breed-lookup')"
        >
          {{ isZh ? '查双亲公式' : 'Breeding Pairs' }}
        </n-button>
      </div>
    </div>

    <!-- 8K 矢量精准分布图（2048 SVG viewBox + 8K 4×4 超清瓦片 + 1600% 缩放 + 锐利矢量区/点 + 传送点地标） -->
    <template v-else>
      <div
        ref="stageRef"
        class="wb-habitat-stage"
        :class="{
          'is-night-tint': timeMode === 'night',
          'is-dragging': isDragging,
          'is-expanded': isExpanded,
        }"
        :style="{ cursor: isDragging ? 'grabbing' : zoom > 1.02 ? 'grab' : 'crosshair' }"
        @wheel.prevent="onWheel"
        @dblclick.prevent="onDoubleClick"
        @click="hoveredBoss = null; hoveredWaypoint = null"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
        @pointerleave="onPointerLeave"
      >
        <svg
          class="wb-habitat-svg"
          :viewBox="viewBoxAttr"
          preserveAspectRatio="xMidYMid slice"
          role="img"
          :aria-label="isZh ? `${speciesName} 精准栖息分布图` : `${speciesName} tactical habitat map`"
        >
          <defs>
            <clipPath
              v-for="(_bp, idx) in bossPoints"
              :key="`clip-${speciesId}-${activeLayer}-${idx}`"
              :id="`hab-boss-clip-${speciesId}-${activeLayer}-${idx}`"
            >
              <circle cx="0" cy="0" r="14" />
            </clipPath>
          </defs>

          <!-- 1. 2048px 基础底图 -->
          <image
            :href="mapImgSrc"
            x="0"
            y="0"
            :width="MAP_SIZE"
            :height="MAP_SIZE"
            preserveAspectRatio="none"
          />

          <!-- 2. 放大 >= 1.8x 按视野自动叠加 8K (8192×8192) 超清瓦片 -->
          <g v-if="visibleHdTiles.length > 0">
            <image
              v-for="t in visibleHdTiles"
              :key="t.key"
              :href="t.href"
              :x="t.x"
              :y="t.y"
              :width="t.size"
              :height="t.size"
              preserveAspectRatio="none"
              :opacity="settledHdTileKeys.has(t.key) ? 1 : 0.99"
              @load="markHdTileSettled(t.key)"
            />
          </g>

          <!-- 3A. 夜晚扩展区：通透矢量平整区域（统一组透明度，零雾糊、零过曝）+ 锐利轮廓线 + 精确刷怪点 -->
          <g v-if="renderedSpawnPoints.nightList.length > 0" pointer-events="none">
            <g opacity="0.24">
              <circle
                v-for="(pt, idx) in renderedSpawnPoints.nightList"
                :key="`nf-${idx}`"
                :cx="pt.cx"
                :cy="pt.cy"
                :r="zoneRadiusFor(pt.w)"
                :fill="WB_MAP_SVG_COLORS.nightFill"
              />
            </g>
            <g fill="none" :stroke="WB_MAP_SVG_COLORS.nightStroke" stroke-opacity="0.62" :stroke-width="Math.max(0.8, 1.35 * unitsPerPx)">
              <circle
                v-for="(pt, idx) in renderedSpawnPoints.nightList"
                :key="`ns-${idx}`"
                :cx="pt.cx"
                :cy="pt.cy"
                :r="zoneRadiusFor(pt.w)"
                :stroke-dasharray="`${4 * unitsPerPx} ${3 * unitsPerPx}`"
              />
            </g>
            <g>
              <rect
                v-for="(pt, idx) in renderedSpawnPoints.nightList"
                :key="`np-${idx}`"
                :x="pt.cx - (zoom >= 3 ? 3.8 : 2.9) * unitsPerPx"
                :y="pt.cy - (zoom >= 3 ? 3.8 : 2.9) * unitsPerPx"
                :width="(zoom >= 3 ? 7.6 : 5.8) * unitsPerPx"
                :height="(zoom >= 3 ? 7.6 : 5.8) * unitsPerPx"
                :transform="`rotate(45 ${pt.cx} ${pt.cy})`"
                :fill="WB_MAP_SVG_COLORS.nightFill"
                :stroke="WB_MAP_SVG_COLORS.nightDotStroke"
                :stroke-width="1.2 * unitsPerPx"
              />
            </g>
          </g>

          <!-- 3B. 白天 / 全天区：通透琥珀金矢量区域 + 锐利轮廓线 + 精确刷怪点 -->
          <g v-if="renderedSpawnPoints.dayList.length > 0" pointer-events="none">
            <g opacity="0.25">
              <circle
                v-for="(pt, idx) in renderedSpawnPoints.dayList"
                :key="`df-${idx}`"
                :cx="pt.cx"
                :cy="pt.cy"
                :r="zoneRadiusFor(pt.w)"
                :fill="WB_MAP_SVG_COLORS.dayFill"
              />
            </g>
            <g fill="none" :stroke="WB_MAP_SVG_COLORS.dayStroke" stroke-opacity="0.68" :stroke-width="Math.max(0.8, 1.35 * unitsPerPx)">
              <circle
                v-for="(pt, idx) in renderedSpawnPoints.dayList"
                :key="`ds-${idx}`"
                :cx="pt.cx"
                :cy="pt.cy"
                :r="zoneRadiusFor(pt.w)"
              />
            </g>
            <g>
              <circle
                v-for="(pt, idx) in renderedSpawnPoints.dayList"
                :key="`dp-${idx}`"
                :cx="pt.cx"
                :cy="pt.cy"
                :r="(zoom >= 3 ? 4.2 : 3.2) * unitsPerPx"
                :fill="WB_MAP_SVG_COLORS.dayDotFill"
                :stroke="WB_MAP_SVG_COLORS.dayDotStroke"
                :stroke-width="1.3 * unitsPerPx"
              />
            </g>
          </g>

          <!-- 4. 附近传送点地标层（方便玩家一眼对齐游戏内方位） -->
          <g v-if="visibleWaypoints.length > 0">
            <g
              v-for="item in visibleWaypoints"
              :key="item.marker.guid || `${item.marker.pixelX}-${item.marker.pixelY}`"
              :transform="`translate(${item.marker.pixelX}, ${item.marker.pixelY}) scale(${unitsPerPx})`"
              class="wb-hab-svg-wp"
              data-hab-ui
              @mouseenter="hoveredWaypoint = item.marker"
              @mouseleave="hoveredWaypoint = null"
              @click.stop="hoveredWaypoint = item.marker"
            >
              <circle
                v-if="item.isNearest"
                cx="0"
                cy="0"
                r="10"
                fill="rgba(56, 189, 248, 0.22)"
                :stroke="WB_MAP_SVG_COLORS.wpNear"
                stroke-width="1.2"
              />
              <polygon
                points="0,-6.5 5.5,0 0,6.5 -5.5,0"
                :fill="item.isNearest ? WB_MAP_SVG_COLORS.wpNear : WB_MAP_SVG_COLORS.wpBase"
                :stroke="WB_MAP_SVG_COLORS.wpStroke"
                stroke-width="1.6"
              />
              <circle cx="0" cy="0" r="1.8" :fill="WB_MAP_SVG_COLORS.wpCenter" />
              <g v-if="item.showLabel" transform="translate(11, 4)">
                <text
                  x="0"
                  y="0"
                  font-size="10.5"
                  font-weight="600"
                  :fill="WB_MAP_SVG_COLORS.wpStroke"
                  :stroke="WB_MAP_SVG_COLORS.wpStroke"
                  stroke-width="4.4"
                  stroke-linejoin="round"
                >
                  {{ isZh ? item.marker.nameZh : (item.marker.nameEn || item.marker.nameZh) }}
                </text>
                <text
                  x="0"
                  y="0"
                  font-size="10.5"
                  font-weight="600"
                  :fill="item.isNearest ? WB_MAP_SVG_COLORS.wpTextNear : WB_MAP_SVG_COLORS.wpTextBase"
                >
                  {{ isZh ? item.marker.nameZh : (item.marker.nameEn || item.marker.nameZh) }}
                </text>
              </g>
            </g>
          </g>

          <!-- 5. 野外 / 世界树固定头目标点（带实机头像 + 等级徽标，全程锐利恒定尺寸） -->
          <g v-if="bossPoints.length > 0">
            <g
              v-for="(bp, idx) in bossPoints"
              :key="`boss-${idx}`"
              :transform="`translate(${bp[0] * 2}, ${bp[1] * 2}) scale(${unitsPerPx})`"
              class="wb-hab-svg-boss"
              data-hab-ui
              @mouseenter="hoveredBoss = bp"
              @mouseleave="hoveredBoss = null"
              @click.stop="hasFieldBoss ? emit('locate-boss') : (hoveredBoss = bp)"
            >
              <circle cx="0" cy="0" r="22" fill="rgba(251, 113, 133, 0.22)" />
              <circle cx="0" cy="0" r="16.5" :fill="WB_MAP_SVG_COLORS.bossBg" :stroke="WB_MAP_SVG_COLORS.bossStroke" stroke-width="2.2" />
              <image
                v-if="speciesIcon"
                :href="speciesIcon"
                x="-14"
                y="-14"
                width="28"
                height="28"
                :clip-path="`url(#hab-boss-clip-${speciesId}-${activeLayer}-${idx})`"
                preserveAspectRatio="xMidYMid slice"
              />
              <text
                v-else
                x="0"
                y="4"
                text-anchor="middle"
                font-size="11"
                font-weight="800"
                :fill="WB_MAP_SVG_COLORS.bossFallback"
              >
                B
              </text>
              <g v-if="bp[4] > 0" transform="translate(0, 22)">
                <rect
                  x="-19"
                  y="-7.5"
                  width="38"
                  height="15"
                  rx="7.5"
                  fill="rgba(11, 19, 21, 0.94)"
                  stroke="rgba(251, 113, 133, 0.8)"
                  stroke-width="1.1"
                />
                <text
                  x="0"
                  y="3.5"
                  text-anchor="middle"
                  font-size="9.5"
                  font-weight="700"
                  :fill="WB_MAP_SVG_COLORS.bossText"
                >
                  Lv.{{ bp[4] }}
                </text>
              </g>
            </g>
          </g>
        </svg>

        <!-- 左上角图例浮层 -->
        <div
          v-if="(dayPoints.length > 0 && timeMode !== 'night') || (nightPoints.length > 0 && timeMode !== 'day') || bossPoints.length > 0"
          class="wb-hab-legend"
          data-hab-ui
        >
          <span v-if="dayPoints.length > 0 && timeMode !== 'night'" class="wb-hab-leg-item">
            <i class="wb-hab-dot is-day" />{{ acquisitionKind === 'fishing' ? (isZh ? '白天钓点' : 'Day Fish') : (isZh ? '白天/全天' : 'Day') }}
          </span>
          <span v-if="nightPoints.length > 0 && timeMode !== 'day'" class="wb-hab-leg-item">
            <i class="wb-hab-dot is-night" />{{ acquisitionKind === 'fishing' ? (isZh ? '夜晚钓点' : 'Night Fish') : (isZh ? '仅夜晚' : 'Night') }}
          </span>
          <span v-if="bossPoints.length > 0" class="wb-hab-leg-item">
            <i class="wb-hab-dot is-boss" />{{ activeLayer === 'tree' ? (isZh ? '世界树头目' : 'Tree Boss') : (isZh ? '固定头目' : 'Alpha Boss') }}
          </span>
          <span v-if="showWaypoints && visibleWaypoints.length > 0" class="wb-hab-leg-item">
            <i class="wb-hab-dot is-wp" />{{ isZh ? '传送点' : 'Warp' }}
          </span>
        </div>

        <!-- 右上角缩放控制栏（最高 1600% + 8K 标识 + 一键聚焦 + 展开大图） -->
        <div class="wb-hab-zoombar" data-hab-ui>
          <span v-if="zoom >= 1.8" class="wb-hab-8k-pill">8K</span>
          <button
            type="button"
            class="wb-hab-zbtn"
            :aria-label="isZh ? '缩小栖息图' : 'Zoom out'"
            @click.stop="setZoom(zoom / 1.45)"
          >
            <Minus :size="12" />
          </button>
          <span class="tabular-nums" style="font-size: 11px; min-width: 38px; text-align: center; color: var(--wb-text);">
            {{ Math.round(zoom * 100) }}%
          </span>
          <button
            type="button"
            class="wb-hab-zbtn"
            :aria-label="isZh ? '放大栖息图' : 'Zoom in'"
            @click.stop="setZoom(zoom * 1.45)"
          >
            <Plus :size="12" />
          </button>
          <button
            type="button"
            class="wb-hab-zbtn"
            :title="isZh ? '自动聚焦栖息区' : 'Auto-focus habitat'"
            :aria-label="isZh ? '自动聚焦栖息区' : 'Auto-focus habitat'"
            @click.stop="resetView(true)"
          >
            <Crosshair :size="11" />
          </button>
          <button
            v-if="zoom > 1.05"
            type="button"
            class="wb-hab-zbtn"
            :title="isZh ? '重置为全图视角 (100%)' : 'Reset to Full Map (100%)'"
            :aria-label="isZh ? '重置为全图视角' : 'Reset to Full Map'"
            @click.stop="resetView(false)"
          >
            <RotateCcw :size="11" />
          </button>
          <button
            type="button"
            class="wb-hab-zbtn"
            :title="isExpanded ? (isZh ? '收起高度' : 'Compact view') : (isZh ? '展开大图视野' : 'Expand map height')"
            :aria-label="isExpanded ? (isZh ? '收起高度' : 'Compact view') : (isZh ? '展开大图视野' : 'Expand map height')"
            @click.stop="isExpanded = !isExpanded"
          >
            <Minimize2 v-if="isExpanded" :size="11" />
            <Maximize2 v-else :size="11" />
          </button>
        </div>

        <!-- 左下角悬浮信息胶囊（头目 / 传送点 / 最近传送指引） -->
        <div v-if="hoveredBoss" class="wb-hab-boss-tip tabular-nums" data-hab-ui>
          {{ activeLayer === 'tree' ? (isZh ? '世界树头目' : 'World Tree Boss') : (isZh ? '固定头目' : 'Alpha Boss') }}{{ hoveredBoss[4] ? ` Lv.${hoveredBoss[4]}` : '' }} · ({{ hoveredBoss[2] }}, {{ hoveredBoss[3] }})
        </div>
        <div v-else-if="hoveredWaypoint" class="wb-hab-wp-tip tabular-nums" data-hab-ui>
          {{ isZh ? '传送点' : 'Fast Travel' }} · {{ isZh ? hoveredWaypoint.nameZh : (hoveredWaypoint.nameEn || hoveredWaypoint.nameZh) }} ({{ hoveredWaypoint.gameX }}, {{ hoveredWaypoint.gameY }})
        </div>
        <div v-else-if="nearestFastTravel" class="wb-hab-wp-tip is-subtle tabular-nums" data-hab-ui>
          {{ isZh ? '最近传送：' : 'Nearest Warp: ' }}{{ isZh ? nearestFastTravel.nameZh : (nearestFastTravel.nameEn || nearestFastTravel.nameZh) }} ({{ nearestFastTravel.gameX }}, {{ nearestFastTravel.gameY }})
        </div>

        <!-- 右下角实时鼠标游戏坐标读数 -->
        <div v-if="cursorGameCoords" class="wb-hab-coord-hud tabular-nums" data-hab-ui>
          {{ cursorGameCoords.x }}, {{ cursorGameCoords.y }}
        </div>
      </div>

      <!-- 底部主要栖息区域摘要（含 1.1 实机分区等级） + 跳转全岛/世界树大地图 -->
      <div class="wb-habitat-foot">
        <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
          <span class="wb-muted" style="font-size: 11.5px;">{{ isZh ? '主要出没：' : 'Regions:' }}</span>
          <template v-if="habitat?.regionLevels && habitat.regionLevels.length > 0">
            <span
              v-for="rl in habitat.regionLevels"
              :key="`${rl.regionZh}-${rl.minLv}-${rl.maxLv}-${rl.kind}`"
              class="wb-hab-region-tag tabular-nums"
              :style="
                playerLevel
                  ? {
                      borderColor: evaluateCombatLevelTier(playerLevel, rl.minLv).border,
                      color: evaluateCombatLevelTier(playerLevel, rl.minLv).color,
                      background: evaluateCombatLevelTier(playerLevel, rl.minLv).bg,
                    }
                  : undefined
              "
            >
              {{ isZh ? rl.regionZh : rl.regionEn }} · {{ formatLvSpan(rl.minLv, rl.maxLv) }}
            </span>
          </template>
          <template v-else-if="habitat?.regions?.length">
            <span
              v-for="reg in habitat.regions"
              :key="reg"
              class="wb-hab-region-tag"
            >
              {{ isZh ? reg : (HABITAT_REGION_EN[reg] ?? reg) }}
            </span>
          </template>
          <span v-else class="wb-muted" style="font-size: 11.5px;">
            {{ activeLayer === 'tree' ? (isZh ? '世界树区域' : 'World Tree') : (isZh ? '帕洛斯主岛' : 'Palpagos Islands') }}
          </span>
        </div>
        <n-button
          v-if="hasFieldBoss"
          size="tiny"
          quaternary
          type="info"
          @click="emit('locate-boss')"
        >
          <template #icon><Compass :size="12" /></template>
          {{ activeLayer === 'tree' ? (isZh ? '在世界树大地图定位' : 'Locate on Tree Map') : (isZh ? '在大地图定位头目' : 'Locate on Map') }}
        </n-button>
      </div>
    </template>
  </div>
</template>
