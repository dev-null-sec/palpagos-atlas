<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NCard, NCheckbox, NCheckboxGroup, NRadioButton, NRadioGroup, NSwitch, NTag, NSpace } from 'naive-ui';
import { Check, Copy, LocateFixed, Minus, Plus, RotateCcw } from 'lucide-vue-next';
import type { GameDataBundle, MapMarker, MapMarkerType } from '@/contracts/game-data';
import type { ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import { groupMarkersByFastTravel } from '@/services/workbench-engine';

const props = defineProps<{
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  gameData: GameDataBundle;
  lang: 'zh' | 'en';
}>();

const selectedTypes = ref<MapMarkerType[]>([
  'lifmunk_effigy',
  'skill_fruit_tree',
  'schematic_drop',
  'fast_travel',
  'field_boss',
]);
const uncollectedOnly = ref(true);
const mapLayer = ref<'world' | 'tree'>('world');
const selectedMarker = ref<MapMarker | null>(null);
const copiedKey = ref<string | null>(null);

// 流畅平移与滚轮缩放视口状态（基于 2048px 原生坐标系）
const zoom = ref(1);
const panX = ref(0);
const panY = ref(0);
const svgRef = ref<SVGSVGElement | null>(null);
const isDragging = ref(false);
let dragStartClientX = 0;
let dragStartClientY = 0;
let dragStartPanX = 0;
let dragStartPanY = 0;
let movedDuringDrag = false;

const mapSize = computed(() => props.gameData.worldMap.width || 2048);

const viewBoxStr = computed(() => {
  const s = mapSize.value;
  const vw = s / zoom.value;
  const vh = s / zoom.value;
  const cx = s / 2 + panX.value;
  const cy = s / 2 + panY.value;
  const x = Math.max(0, Math.min(s - vw, cx - vw / 2));
  const y = Math.max(0, Math.min(s - vh, cy - vh / 2));
  return `${x.toFixed(1)} ${y.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}`;
});

function clampPan(nx: number, ny: number, z: number) {
  const s = mapSize.value;
  const halfFree = Math.max(0, (s - s / z) / 2);
  return {
    x: Math.max(-halfFree, Math.min(halfFree, nx)),
    y: Math.max(-halfFree, Math.min(halfFree, ny)),
  };
}

function setZoom(nextZ: number) {
  const z = Math.max(1, Math.min(6, Number(nextZ.toFixed(2))));
  zoom.value = z;
  const clamped = clampPan(panX.value, panY.value, z);
  panX.value = clamped.x;
  panY.value = clamped.y;
}

function resetViewport() {
  zoom.value = 1;
  panX.value = 0;
  panY.value = 0;
}

function focusMarker(m: MapMarker) {
  selectedMarker.value = m;
  if (zoom.value < 2.2) {
    zoom.value = 2.4;
  }
  const s = mapSize.value;
  const clamped = clampPan(m.pixelX - s / 2, m.pixelY - s / 2, zoom.value);
  panX.value = clamped.x;
  panY.value = clamped.y;
}

function onWheel(e: WheelEvent) {
  const factor = e.deltaY < 0 ? 1.25 : 0.8;
  setZoom(zoom.value * factor);
}

function onPointerDown(e: PointerEvent) {
  if (e.button !== 0) return;
  isDragging.value = true;
  movedDuringDrag = false;
  dragStartClientX = e.clientX;
  dragStartClientY = e.clientY;
  dragStartPanX = panX.value;
  dragStartPanY = panY.value;
}

function onPointerMove(e: PointerEvent) {
  if (!isDragging.value || !svgRef.value) return;
  const dxPx = e.clientX - dragStartClientX;
  const dyPx = e.clientY - dragStartClientY;
  if (Math.hypot(dxPx, dyPx) > 4) {
    movedDuringDrag = true;
  }
  const rect = svgRef.value.getBoundingClientRect();
  if (rect.width <= 0) return;
  const unitsPerPx = (mapSize.value / zoom.value) / rect.width;
  const clamped = clampPan(dragStartPanX - dxPx * unitsPerPx, dragStartPanY - dyPx * unitsPerPx, zoom.value);
  panX.value = clamped.x;
  panY.value = clamped.y;
}

function onPointerUp() {
  isDragging.value = false;
}

function onMarkerClick(m: MapMarker) {
  if (movedDuringDrag) return;
  selectedMarker.value = m;
}

watch(mapLayer, () => {
  selectedMarker.value = null;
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
  window.setTimeout(() => {
    if (copiedKey.value === (m.guid ?? m.nameZh)) copiedKey.value = null;
  }, 1600);
}

function isCollected(m: MapMarker): boolean {
  if (!m.guid) return false;
  if (m.type === 'lifmunk_effigy') return props.player.obtainedRelicGuids.includes(m.guid);
  if (m.type === 'fast_travel') return props.player.unlockedFastTravelGuids.includes(m.guid);
  if (m.type === 'note') return props.player.obtainedNoteIds.includes(m.guid);
  if (m.type === 'field_boss') return props.player.defeatedBossIds.includes(m.guid);
  return false;
}

const visibleMarkers = computed(() =>
  props.gameData.markers.filter((m) => {
    if (mapLayer.value === 'tree' && m.regionEn !== 'World Tree') return false;
    if (mapLayer.value === 'world' && m.regionEn === 'World Tree') return false;
    if (!selectedTypes.value.includes(m.type)) return false;
    if (uncollectedOnly.value && isCollected(m)) return false;
    return true;
  })
);

const fastTravelMarkers = computed(() =>
  props.gameData.markers.filter((m) => {
    if (m.type !== 'fast_travel') return false;
    if (mapLayer.value === 'tree') return m.regionEn === 'World Tree';
    return m.regionEn !== 'World Tree';
  })
);

const groupedStops = computed(() => {
  const targetMarkers = visibleMarkers.value.filter((m) => m.type !== 'fast_travel');
  return groupMarkersByFastTravel({
    includeTypes: selectedTypes.value,
    uncollectedMarkers: targetMarkers,
    fastTravelMarkers: fastTravelMarkers.value,
    unlockedFastTravelGuids: props.player.unlockedFastTravelGuids,
  });
});

function markerColor(t: MapMarkerType): string {
  switch (t) {
    case 'lifmunk_effigy':
      return '#34d399';
    case 'skill_fruit_tree':
      return '#a855f7';
    case 'schematic_drop':
      return '#f5b942';
    case 'fast_travel':
      return '#38bdf8';
    case 'field_boss':
      return '#fb7185';
    case 'note':
      return '#2dd4bf';
    default:
      return '#cbd5e1';
  }
}

function markerRadius(m: MapMarker): number {
  const base =
    m.type === 'fast_travel'
      ? 9
      : m.type === 'field_boss' || m.type === 'schematic_drop'
        ? 13
        : 10.5;
  const selBoost = selectedMarker.value === m ? 5 : 0;
  return (base + selBoost) / Math.pow(zoom.value, 0.72);
}

function markerTypeLabel(t: MapMarkerType): string {
  switch (t) {
    case 'lifmunk_effigy':
      return '翠叶鼠雕像';
    case 'skill_fruit_tree':
      return '技能果实树';
    case 'schematic_drop':
      return '传奇图纸掉落点';
    case 'fast_travel':
      return '传送点';
    case 'field_boss':
      return '野外 Alpha 头目';
    case 'note':
      return '探索手记';
    default:
      return t;
  }
}

const mapImageSrc = computed(() =>
  mapLayer.value === 'tree' ? './data/game/tree_map.webp' : props.gameData.worldMap.imagePath
);

const scaleFactor = computed(() => mapSize.value / 1000);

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
        unlocked: Boolean(best.guid && props.player.unlockedFastTravelGuids.includes(best.guid)),
      }
    : null;
});
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <div>
        <h1 class="wb-page-title">全岛收集雷达</h1>
        <p class="wb-page-sub">支持滚轮缩放与按住拖拽，按最近已开传送点分组排列待补漏点位</p>
      </div>
      <span class="wb-pill-stat">当前可见标点：<b class="tabular-nums">{{ visibleMarkers.length }}</b></span>
    </div>

    <n-card size="small" class="wb-card" :bordered="false">
      <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px;">
        <n-checkbox-group v-model:value="selectedTypes">
          <n-space :size="14">
            <n-checkbox value="lifmunk_effigy" label="翠叶鼠雕像" />
            <n-checkbox value="skill_fruit_tree" label="技能果实树" />
            <n-checkbox value="schematic_drop" label="传奇图纸点" />
            <n-checkbox value="fast_travel" :label="`传送点 (${fastTravelMarkers.length})`" />
            <n-checkbox value="field_boss" label="野外头目" />
            <n-checkbox value="note" label="手记" />
          </n-space>
        </n-checkbox-group>

        <n-space align="center" :size="12">
          <n-radio-group v-model:value="mapLayer" size="small">
            <n-radio-button value="world">主世界地图</n-radio-button>
            <n-radio-button value="tree">1.0/1.1 世界树</n-radio-button>
          </n-radio-group>
          <label
            style="display: inline-flex; align-items: center; gap: 7px; cursor: pointer; user-select: none;"
            @click="uncollectedOnly = !uncollectedOnly"
          >
            <n-switch :value="uncollectedOnly" size="small" @update:value="(v) => (uncollectedOnly = v)" @click.stop />
            <span class="wb-muted">隐藏已收集</span>
          </label>
        </n-space>
      </div>
    </n-card>

    <div class="wb-atlas-layout">
      <div class="wb-card" style="padding: 10px; position: relative;">
        <div
          style="position: relative; overflow: hidden; border-radius: 12px; border: 1px solid var(--wb-border); background: #060a11; aspect-ratio: 1 / 1; max-height: 690px; width: 100%;"
          :style="{ cursor: isDragging ? 'grabbing' : zoom > 1 ? 'grab' : 'default' }"
          @wheel.prevent="onWheel"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointerleave="onPointerUp"
        >
          <!-- 悬浮玻璃态 HUD -->
          <div
            style="position: absolute; top: 10px; left: 10px; right: 10px; z-index: 10; display: flex; justify-content: space-between; align-items: center; gap: 8px; pointer-events: none;"
          >
            <span
              style="pointer-events: auto; display: inline-flex; align-items: center; gap: 10px; padding: 5px 12px; border-radius: 999px; font-size: 11.5px; background: rgba(8,13,22,0.86); backdrop-filter: blur(10px); border: 1px solid var(--wb-border); color: #cbd5e1;"
            >
              <span><i style="color: #34d399; font-style: normal;">●</i> 翠叶鼠</span>
              <span><i style="color: #a855f7; font-style: normal;">●</i> 技能树</span>
              <span><i style="color: #f5b942; font-style: normal;">●</i> 图纸</span>
              <span><i style="color: #fb7185; font-style: normal;">●</i> 头目</span>
              <span><i style="color: #2dd4bf; font-style: normal;">●</i> 手记</span>
              <span><i style="color: #38bdf8; font-style: normal;">◆</i> 传送点</span>
            </span>
            <div
              style="pointer-events: auto; display: inline-flex; align-items: center; gap: 2px; padding: 3px 6px; border-radius: 999px; background: rgba(8,13,22,0.86); backdrop-filter: blur(10px); border: 1px solid var(--wb-border);"
            >
              <n-button size="tiny" quaternary @click="setZoom(zoom / 1.35)">
                <template #icon><Minus :size="13" /></template>
              </n-button>
              <span class="tabular-nums" style="font-size: 12px; min-width: 38px; text-align: center; color: #e2e8f0;">
                {{ zoom.toFixed(1) }}x
              </span>
              <n-button size="tiny" quaternary @click="setZoom(zoom * 1.35)">
                <template #icon><Plus :size="13" /></template>
              </n-button>
              <n-button v-if="zoom > 1.05" size="tiny" quaternary title="重置视角" @click="resetViewport">
                <template #icon><RotateCcw :size="12" /></template>
              </n-button>
            </div>
          </div>

          <svg
            ref="svgRef"
            :viewBox="viewBoxStr"
            style="width: 100%; height: 100%; display: block; user-select: none;"
          >
            <image
              v-if="mapImageSrc"
              :href="mapImageSrc"
              x="0"
              y="0"
              :width="mapSize"
              :height="mapSize"
            />
            <g v-for="camp in save.baseCamps" :key="camp.baseCampId">
              <circle
                :cx="camp.pixelX * scaleFactor"
                :cy="camp.pixelY * scaleFactor"
                :r="28 / Math.pow(zoom, 0.7)"
                fill="rgba(56,189,248,0.18)"
                stroke="#38bdf8"
                :stroke-width="3 / Math.pow(zoom, 0.7)"
              />
            </g>

            <!-- 先画普通标点，最后再画选中光环防被盖住 -->
            <g v-for="(m, idx) in visibleMarkers" :key="m.guid ?? idx">
              <rect
                v-if="m.type === 'fast_travel'"
                :x="m.pixelX - markerRadius(m) * 0.9"
                :y="m.pixelY - markerRadius(m) * 0.9"
                :width="markerRadius(m) * 1.8"
                :height="markerRadius(m) * 1.8"
                :transform="`rotate(45 ${m.pixelX} ${m.pixelY})`"
                :fill="markerColor(m.type)"
                :opacity="isCollected(m) ? 0.45 : 0.92"
                :stroke="selectedMarker === m ? '#ffffff' : '#05080f'"
                :stroke-width="(selectedMarker === m ? 3.5 : 2) / Math.pow(zoom, 0.72)"
                style="cursor: pointer;"
                @click.stop="onMarkerClick(m)"
              >
                <title>{{ m.nameZh }} ({{ m.gameX }}, {{ m.gameY }})</title>
              </rect>
              <circle
                v-else
                :cx="m.pixelX"
                :cy="m.pixelY"
                :r="markerRadius(m)"
                :fill="markerColor(m.type)"
                :opacity="isCollected(m) ? 0.35 : 0.92"
                :stroke="selectedMarker === m ? '#ffffff' : '#05080f'"
                :stroke-width="(selectedMarker === m ? 3.5 : 2.2) / Math.pow(zoom, 0.72)"
                style="cursor: pointer;"
                @click.stop="onMarkerClick(m)"
              >
                <title>{{ m.nameZh }} ({{ m.gameX }}, {{ m.gameY }})</title>
              </circle>
            </g>

            <!-- 选中态定位光圈 -->
            <circle
              v-if="selectedMarker && visibleMarkers.includes(selectedMarker)"
              :cx="selectedMarker.pixelX"
              :cy="selectedMarker.pixelY"
              :r="28 / Math.pow(zoom, 0.72)"
              fill="none"
              stroke="#ffffff"
              :stroke-width="3 / Math.pow(zoom, 0.72)"
              stroke-dasharray="8 6"
              opacity="0.9"
              style="pointer-events: none;"
            />
          </svg>
        </div>
      </div>

      <div style="display: flex; flex-direction: column; gap: 12px;">
        <n-card v-if="selectedMarker" title="标点详情" size="small" class="wb-card" :bordered="false">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 8px;">
            <strong style="font-size: 14px;">{{ lang === 'zh' ? selectedMarker.nameZh : selectedMarker.nameEn }}</strong>
            <n-tag size="tiny" :bordered="false" :type="isCollected(selectedMarker) ? 'default' : 'success'">
              {{ isCollected(selectedMarker) ? '已收集/已开' : '未收集' }}
            </n-tag>
          </div>
          <div class="wb-muted" style="margin-bottom: 8px;">
            {{ markerTypeLabel(selectedMarker.type) }} · {{ selectedMarker.regionZh }}
          </div>

          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px;">
            <button
              type="button"
              class="wb-coord-btn"
              @click="copyCoords(selectedMarker)"
            >
              <span class="tabular-nums">坐标 ({{ selectedMarker.gameX }}, {{ selectedMarker.gameY }})</span>
              <component :is="copiedKey === (selectedMarker.guid ?? selectedMarker.nameZh) ? Check : Copy" :size="12" />
              <span style="font-size: 11px;">
                {{ copiedKey === (selectedMarker.guid ?? selectedMarker.nameZh) ? '已复制' : '复制' }}
              </span>
            </button>
            <n-button size="tiny" secondary type="info" @click="focusMarker(selectedMarker)">
              <template #icon><LocateFixed :size="12" /></template>
              居中放大
            </n-button>
          </div>

          <div v-if="nearestFastTravelForSelected" class="wb-muted" style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
            <span>最近传送点：✈ {{ nearestFastTravelForSelected.marker.nameZh }}</span>
            <n-tag size="tiny" :bordered="false" :type="nearestFastTravelForSelected.unlocked ? 'info' : 'warning'">
              {{ nearestFastTravelForSelected.unlocked ? '已解锁' : '未解锁' }}
            </n-tag>
          </div>
        </n-card>

        <n-card title="按最近传送点分组顺路清单" size="small" class="wb-card" :bordered="false" style="flex: 1;">
          <div style="display: flex; flex-direction: column; gap: 10px; max-height: 520px; overflow: auto; padding-right: 4px;">
            <div
              v-if="groupedStops.groups.length === 0"
              class="wb-muted"
              style="padding: 18px; text-align: center;"
            >
              当前筛选下暂无未收集补漏点位。
            </div>
            <div
              v-for="(grp, gIdx) in groupedStops.groups"
              :key="gIdx"
              style="padding: 10px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);"
            >
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; gap: 8px;">
                <strong style="font-size: 13px;">✈ {{ grp.anchorFastTravel?.nameZh ?? '未绑定传送点' }}</strong>
                <n-tag size="tiny" :bordered="false" :type="grp.anchorUnlocked ? 'info' : 'warning'">
                  {{ grp.anchorUnlocked ? '已开传送点' : '未开传送点' }}
                </n-tag>
              </div>
              <div style="display: flex; flex-direction: column; gap: 4px;">
                <div
                  v-for="(stop, sIdx) in grp.stops"
                  :key="stop.marker.guid ?? sIdx"
                  class="wb-radar-stop"
                  :class="{ 'is-selected': selectedMarker === stop.marker }"
                  @click="focusMarker(stop.marker)"
                >
                  <span style="display: inline-flex; align-items: center; gap: 6px; min-width: 0;">
                    <i :style="{ color: markerColor(stop.marker.type), fontStyle: 'normal', flexShrink: 0 }">●</i>
                    <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                      {{ lang === 'zh' ? stop.marker.nameZh : stop.marker.nameEn }}
                    </span>
                  </span>
                  <span class="wb-muted tabular-nums" style="flex-shrink: 0;">({{ stop.marker.gameX }}, {{ stop.marker.gameY }})</span>
                </div>
              </div>
            </div>
          </div>
        </n-card>
      </div>
    </div>
  </div>
</template>
