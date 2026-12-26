<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { NButton, NTag } from 'naive-ui';
import { Compass, MapPin, Minus, Moon, Plus, RotateCcw, Sparkles, Sun, Sunrise } from 'lucide-vue-next';
import { HABITAT_REGION_EN, HABITAT_SPECIAL_NOTE_EN } from '@/i18n/engine-en';
import { evaluateCombatLevelTier, formatLvSpan } from '@/utils/level-progression';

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
}>();

const isZh = computed(() => props.lang !== 'en');

const emit = defineEmits<{
  (e: 'locate-boss'): void;
  (e: 'breed-lookup'): void;
}>();

type TimeMode = 'both' | 'day' | 'night';
type MapLayer = 'world' | 'tree';

const timeMode = ref<TimeMode>('both');
const activeLayer = ref<MapLayer>('world');
const zoom = ref(1);
const panX = ref(0);
const panY = ref(0);
const isDragging = ref(false);
let dragPointerId: number | null = null;
let dragStartX = 0;
let dragStartY = 0;
let dragOriginX = 0;
let dragOriginY = 0;

const canvasRef = ref<HTMLCanvasElement | null>(null);
const hoveredBoss = ref<[number, number, number, number, number] | null>(null);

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
  const wildCount =
    (props.habitat?.dayWorld?.length ?? 0) +
    (props.habitat?.nightWorld?.length ?? 0) +
    (props.habitat?.dayTree?.length ?? 0) +
    (props.habitat?.nightTree?.length ?? 0);
  if (wildCount === 0 && bossPoints.value.length > 0) return isZh.value ? '仅固定野外头目' : 'Fixed Alpha Boss Only';
  if (isNightOnly.value) return isZh.value ? '仅夜晚出没' : 'Night Only';
  if (isDayOnly.value) return isZh.value ? '仅白天出没' : 'Day Only';
  if (isNightExpanded.value) return isZh.value ? '全天出没 · 夜晚范围显著扩大' : 'All Day · Wider at Night';
  return isZh.value ? '全天均会出没' : 'All Day';
});

const mapImgSrc = computed(() =>
  activeLayer.value === 'tree' ? './data/game/tree_map.webp' : './data/game/world_map.webp'
);

function resetView(autoFrame = true) {
  const pts = [
    ...dayPoints.value.map(([x, y]) => [x, y] as const),
    ...nightPoints.value.map(([x, y]) => [x, y] as const),
    ...bossPoints.value.map(([x, y]) => [x, y] as const),
  ];
  if (!autoFrame || pts.length === 0) {
    zoom.value = 1;
    panX.value = 0;
    panY.value = 0;
    return;
  }
  let minX = 1024;
  let maxX = 0;
  let minY = 1024;
  let maxY = 0;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const span = Math.max(maxX - minX, maxY - minY, 160);
  const rawZ = Math.max(1, Math.min(2.5, 820 / (span + 150)));
  if (rawZ <= 1.2) {
    zoom.value = 1;
    panX.value = 0;
    panY.value = 0;
    return;
  }
  const cleanSteps = [1.25, 1.5, 1.75, 2, 2.25, 2.5];
  const targetZ = cleanSteps.find((s) => s >= rawZ) ?? 2.5;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  zoom.value = targetZ;
  const rawX = 50 - (cx / 1024) * 100;
  const rawY = 50 - (cy / 1024) * 100;
  const p = clampPan(rawX, rawY, zoom.value);
  panX.value = p.x;
  panY.value = p.y;
}

function clampPan(nx: number, ny: number, z: number) {
  const maxPan = Math.max(0, 50 * (1 - 1 / Math.max(1, z)));
  return {
    x: Math.max(-maxPan, Math.min(maxPan, nx)),
    y: Math.max(-maxPan, Math.min(maxPan, ny)),
  };
}

function setZoom(nextZ: number) {
  const clamped = Math.max(1, Math.min(4.2, Number(nextZ.toFixed(2))));
  zoom.value = clamped;
  const p = clampPan(panX.value, panY.value, clamped);
  panX.value = p.x;
  panY.value = p.y;
}

function onWheel(e: WheelEvent) {
  const factor = e.deltaY < 0 ? 1.24 : 0.8;
  setZoom(zoom.value * factor);
}

function onPointerDown(e: PointerEvent) {
  if (zoom.value <= 1.02) return;
  if ((e.target as HTMLElement | null)?.closest('[data-hab-ui]')) return;
  isDragging.value = true;
  dragPointerId = e.pointerId;
  dragStartX = e.clientX;
  dragStartY = e.clientY;
  dragOriginX = panX.value;
  dragOriginY = panY.value;
  try {
    (e.currentTarget as HTMLElement | null)?.setPointerCapture?.(e.pointerId);
  } catch {
    // ignore pointer capture errors
  }
}

function onPointerMove(e: PointerEvent) {
  if (!isDragging.value) return;
  const el = e.currentTarget as HTMLElement;
  const rect = el.getBoundingClientRect();
  const baseSide = Math.min(rect.width, rect.height);
  if (baseSide <= 0) return;
  const dxPct = ((e.clientX - dragStartX) / (baseSide * zoom.value)) * 100;
  const dyPct = ((e.clientY - dragStartY) / (baseSide * zoom.value)) * 100;
  const p = clampPan(dragOriginX + dxPct, dragOriginY + dyPct, zoom.value);
  panX.value = p.x;
  panY.value = p.y;
}

function onPointerUp(e?: PointerEvent) {
  if (dragPointerId !== null && e?.currentTarget) {
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture?.(dragPointerId);
    } catch {
      // ignore
    }
  }
  dragPointerId = null;
  isDragging.value = false;
}

function renderCloudLayer(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number, number]>,
  rgb: [number, number, number],
  coreRgb: [number, number, number],
  baseRadius: number
) {
  if (pts.length === 0) return;
  const off = document.createElement('canvas');
  off.width = 1024;
  off.height = 1024;
  const octx = off.getContext('2d');
  if (!octx) return;

  for (const [x, y, weight] of pts) {
    const r = baseRadius + Math.min(weight, 6) * (activeLayer.value === 'tree' ? 4.2 : 1.9);
    const alpha = Math.min(0.46, 0.22 + weight * 0.042);
    const grad = octx.createRadialGradient(x, y, r * 0.16, x, y, r);
    grad.addColorStop(0, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`);
    grad.addColorStop(0.55, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${(alpha * 0.52).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`);
    octx.fillStyle = grad;
    octx.beginPath();
    octx.arc(x, y, r, 0, Math.PI * 2);
    octx.fill();
  }

  // 主云团采用正常混合叠加柔和外晕，避免红/蓝叠加过曝成纯白，保持下方海岸线清晰锐利
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 0.88;
  ctx.drawImage(off, 0, 0);

  // 轻度高光核心，强化栖息密度重心而不失真
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = 0.34;
  for (const [x, y, weight] of pts) {
    if (weight < 2) continue;
    const coreR = (activeLayer.value === 'tree' ? 14 : 7) + Math.min(weight, 5) * 0.9;
    const cg = ctx.createRadialGradient(x, y, 0, x, y, coreR);
    cg.addColorStop(0, `rgba(${coreRgb[0]}, ${coreRgb[1]}, ${coreRgb[2]}, 0.72)`);
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(x, y, coreR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function redrawHabitatCanvas() {
  const canvas = canvasRef.value;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, 1024, 1024);

  const rBase = activeLayer.value === 'tree' ? 42 : 20;
  const showDay = timeMode.value === 'day' || timeMode.value === 'both';
  const showNight = timeMode.value === 'night' || timeMode.value === 'both';

  if (timeMode.value === 'both' && dayPoints.value.length > 0 && nightPoints.value.length > 0) {
    // 昼夜同显时分离「仅夜晚额外扩展区」，全天区保通透琥珀金，夜晚扩展区呈冷青蓝，彻底避免白曝
    const dayGrid = new Set(dayPoints.value.map(([x, y]) => `${Math.round(x / 18)}:${Math.round(y / 18)}`));
    const nightExtra = nightPoints.value.filter(([x, y]) => !dayGrid.has(`${Math.round(x / 18)}:${Math.round(y / 18)}`));
    if (nightExtra.length > 0) {
      renderCloudLayer(ctx, nightExtra, [56, 189, 248], [147, 197, 253], rBase);
    }
    renderCloudLayer(ctx, dayPoints.value, [245, 168, 38], [253, 224, 71], rBase);
    return;
  }

  if (showNight && nightPoints.value.length > 0) {
    renderCloudLayer(ctx, nightPoints.value, [56, 189, 248], [147, 197, 253], rBase);
  }
  if (showDay && dayPoints.value.length > 0) {
    renderCloudLayer(ctx, dayPoints.value, [245, 168, 38], [253, 224, 71], rBase);
  }
}

watch(
  () => [props.speciesId, props.habitat],
  () => {
    hoveredBoss.value = null;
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
    void nextTick(redrawHabitatCanvas);
  },
  { immediate: true }
);

watch([activeLayer, timeMode], () => {
  void nextTick(redrawHabitatCanvas);
});

onMounted(() => {
  void nextTick(redrawHabitatCanvas);
});
</script>

<template>
  <div class="wb-habitat-panel">
    <!-- 顶部栏：标题 + 昼/夜云图切换 + 主岛/世界树切换 -->
    <div class="wb-habitat-head">
      <div style="display: flex; align-items: center; gap: 7px; flex-wrap: wrap;">
        <MapPin :size="14" style="color: var(--wb-gold);" />
        <strong style="font-size: 13px; color: #f4faf8;">{{ isZh ? '栖息区域分布云图' : 'Habitat Heatmap' }}</strong>
        <n-tag v-if="scheduleBadgeText" size="tiny" :bordered="false" :type="isNightOnly ? 'info' : 'warning'">
          {{ scheduleBadgeText }}
        </n-tag>
      </div>

      <div v-if="hasAnyMapData && (hasWildCloud || (hasWorldData && hasTreeData))" style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
        <!-- 昼/夜/同显开关（仅在存在野生分布云图时展示） -->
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
            @click="activeLayer = 'world'; resetView(true)"
          >
            {{ isZh ? '主岛' : 'Main' }}
          </button>
          <button
            type="button"
            class="wb-hab-seg-btn"
            :class="{ 'is-active': activeLayer === 'tree' }"
            @click="activeLayer = 'tree'; resetView(true)"
          >
            {{ isZh ? '世界树' : 'Tree' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 加载态 -->
    <div v-if="loading" class="wb-muted" style="padding: 22px 0; text-align: center; font-size: 12px;">
      {{ isZh ? '正在加载 1.1 官方栖息分布云图数据…' : 'Loading 1.1 habitat heatmap…' }}
    </div>

    <!-- 无野生栖息地（团本 / 陨石 / 地下城 / 特殊变体）优雅展示 -->
    <div v-else-if="!hasAnyMapData" class="wb-habitat-empty">
      <div style="display: flex; align-items: flex-start; gap: 10px;">
        <Sparkles :size="16" style="color: var(--wb-gold); flex-shrink: 0; margin-top: 2px;" />
        <div style="flex: 1; min-width: 0;">
          <div style="font-size: 13px; font-weight: 600; color: #f1f5f9;">{{ isZh ? '无常规野外野生分布' : 'No Wild Overworld Spawns' }}</div>
          <div class="wb-muted" style="font-size: 12px; margin-top: 3px; line-height: 1.5;">
            {{
              isZh
                ? (habitat?.specialNote || '该物种不在大世界常规刷怪区出没，可通过特殊配种公式、地下城或团本获取。')
                : ((habitat?.specialNote && HABITAT_SPECIAL_NOTE_EN[habitat.specialNote]) || 'Not found in regular overworld spawns. Obtain via breeding combos, dungeons, or raids.')
            }}
          </div>
        </div>
        <n-button size="tiny" type="info" secondary @click="emit('breed-lookup')">
          {{ isZh ? '查双亲公式 ↗' : 'Breeding Pairs ↗' }}
        </n-button>
      </div>
    </div>

    <!-- 实机地图 + 昼夜云图 Canvas + 头目皇冠标点 -->
    <template v-else>
      <div
        class="wb-habitat-stage"
        :class="{ 'is-night-tint': timeMode === 'night', 'is-dragging': isDragging }"
        :style="{ cursor: isDragging ? 'grabbing' : zoom > 1.02 ? 'grab' : 'default' }"
        @wheel.prevent="onWheel"
        @click="hoveredBoss = null"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
      >
        <div
          class="wb-habitat-transform"
          :style="{ transform: `scale(${zoom}) translate(${panX}%, ${panY}%)` }"
        >
          <img
            :src="mapImgSrc"
            :alt="isZh ? `${speciesName} 栖息地图` : `${speciesName} habitat map`"
            class="wb-habitat-base-img"
            draggable="false"
          />
          <canvas
            ref="canvasRef"
            width="1024"
            height="1024"
            class="wb-habitat-cloud-canvas"
          />
          <!-- 野外 Alpha 头目固定点位标（直接显示该头目实机圆形头像 + 等级徽标） -->
          <button
            v-for="(bp, idx) in bossPoints"
            :key="idx"
            type="button"
            class="wb-hab-boss-pin"
            :class="{ 'has-avatar': Boolean(speciesIcon) }"
            data-hab-ui
            :style="{
              left: `${(bp[0] / 1024) * 100}%`,
              top: `${(bp[1] / 1024) * 100}%`,
              transform: `translate(-50%, -50%) scale(${(1 / Math.sqrt(zoom)).toFixed(3)})`,
            }"
            :title="`${isZh ? '野外头目' : 'Alpha Boss'} ${speciesName}${bp[4] ? ` Lv.${bp[4]}` : ''} (${bp[2]}, ${bp[3]})`"
            @mouseenter="hoveredBoss = bp"
            @mouseleave="hoveredBoss = null"
            @click.stop="hasFieldBoss ? emit('locate-boss') : (hoveredBoss = bp)"
          >
            <img
              v-if="speciesIcon"
              :src="speciesIcon"
              :alt="speciesName"
              class="wb-hab-boss-avatar"
              draggable="false"
            />
            <span v-else class="wb-hab-boss-core">B</span>
            <span v-if="bp[4] > 0" class="wb-hab-boss-lv tabular-nums">Lv.{{ bp[4] }}</span>
          </button>
        </div>

        <!-- 左上角图例浮层 -->
        <div
          v-if="(dayPoints.length > 0 && timeMode !== 'night') || (nightPoints.length > 0 && timeMode !== 'day') || bossPoints.length > 0"
          class="wb-hab-legend"
          data-hab-ui
        >
          <span v-if="dayPoints.length > 0 && timeMode !== 'night'" class="wb-hab-leg-item">
            <i class="wb-hab-dot is-day" />{{ isZh ? '白天栖息' : 'Day' }}
          </span>
          <span v-if="nightPoints.length > 0 && timeMode !== 'day'" class="wb-hab-leg-item">
            <i class="wb-hab-dot is-night" />{{ isZh ? '夜晚栖息' : 'Night' }}
          </span>
          <span v-if="bossPoints.length > 0" class="wb-hab-leg-item">
            <i class="wb-hab-dot is-boss" />{{ isZh ? '野外头目' : 'Alpha Boss' }}
          </span>
        </div>

        <!-- 右上角缩放按钮 -->
        <div class="wb-hab-zoombar" data-hab-ui>
          <button type="button" class="wb-hab-zbtn" :aria-label="isZh ? '缩小栖息图' : 'Zoom out'" @click.stop="setZoom(zoom / 1.4)">
            <Minus :size="12" />
          </button>
          <span class="tabular-nums" style="font-size: 11px; min-width: 34px; text-align: center; color: #dbe7e4;">
            {{ Math.round(zoom * 100) }}%
          </span>
          <button type="button" class="wb-hab-zbtn" :aria-label="isZh ? '放大栖息图' : 'Zoom in'" @click.stop="setZoom(zoom * 1.4)">
            <Plus :size="12" />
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
        </div>

        <!-- 左下角头目悬浮坐标胶囊 -->
        <div v-if="hoveredBoss" class="wb-hab-boss-tip tabular-nums" data-hab-ui>
          {{ isZh ? '野外头目' : 'Alpha Boss' }}{{ hoveredBoss[4] ? ` Lv.${hoveredBoss[4]}` : '' }} · ({{ hoveredBoss[2] }}, {{ hoveredBoss[3] }})
        </div>
      </div>

      <!-- 底部主要栖息区域摘要（含 1.1 实机分区野生等级） + 跳转全岛地图 -->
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
          {{ isZh ? '在大地图定位头目 ↗' : 'Locate on Map ↗' }}
        </n-button>
      </div>
    </template>
  </div>
</template>
