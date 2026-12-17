<script setup lang="ts">
import { computed, ref } from 'vue';
import { NButton, NCard, NCheckbox, NCheckboxGroup, NRadioButton, NRadioGroup, NSwitch, NTag, NSpace } from 'naive-ui';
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
const zoom = ref(1);
const selectedMarker = ref<MapMarker | null>(null);

function isCollected(m: MapMarker): boolean {
  if (!m.guid) return false;
  if (m.type === 'lifmunk_effigy') return props.player.obtainedRelicGuids.includes(m.guid);
  if (m.type === 'fast_travel') return props.player.unlockedFastTravelGuids.includes(m.guid);
  if (m.type === 'note') return props.player.obtainedNoteIds.includes(m.guid);
  if (m.type === 'field_boss') return props.player.defeatedBossIds.includes(m.guid);
  return false;
}

const scaleFactor = computed(() => props.gameData.worldMap.width / 1000);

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
      return '#f87171';
    case 'note':
      return '#2dd4bf';
    default:
      return '#cbd5e1';
  }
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

function pxCoord(val: number): number {
  return val;
}

const nearestFastTravelForSelected = computed(() => {
  const m = selectedMarker.value;
  if (!m || m.type === 'fast_travel' || fastTravelMarkers.value.length === 0) return null;
  let best: MapMarker | null = null;
  let bestD = Infinity;
  const mx = pxCoord(m.pixelX);
  const my = pxCoord(m.pixelY);
  for (const wp of fastTravelMarkers.value) {
    const d = Math.hypot(mx - wp.pixelX, my - wp.pixelY);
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
        <p class="wb-page-sub">实机 2048px 地形底图 + 174 传送点自动分组补漏（点击圆点或右侧条目定位坐标）</p>
      </div>
      <div style="display: flex; align-items: center; gap: 8px;">
        <span class="wb-pill-stat">当前图层可见标点：<b class="tabular-nums">{{ visibleMarkers.length }}</b> 个</span>
      </div>
    </div>

    <n-card size="small" class="wb-card" :bordered="false">
      <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px;">
        <n-checkbox-group v-model:value="selectedTypes">
          <n-space>
            <n-checkbox value="lifmunk_effigy" label="翠叶鼠雕像" />
            <n-checkbox value="skill_fruit_tree" label="技能果实树" />
            <n-checkbox value="schematic_drop" label="传奇图纸点" />
            <n-checkbox value="fast_travel" :label="`传送点 (${fastTravelMarkers.length})`" />
            <n-checkbox value="field_boss" label="野外头目" />
            <n-checkbox value="note" label="手记" />
          </n-space>
        </n-checkbox-group>

        <n-space align="center">
          <n-radio-group v-model:value="mapLayer" size="small">
            <n-radio-button value="world">主世界地图</n-radio-button>
            <n-radio-button value="tree">1.0/1.1 世界树</n-radio-button>
          </n-radio-group>
          <n-switch v-model:value="uncollectedOnly" />
          <span class="wb-muted">隐藏已收集</span>
        </n-space>
      </div>
    </n-card>

    <div class="wb-atlas-layout">
      <div class="wb-card" style="padding: 12px; position: relative;">
        <!-- 悬浮玻璃态地图控制与图例 HUD -->
        <div style="position: relative; overflow: auto; max-height: 640px; border-radius: 12px; border: 1px solid var(--wb-border); background: #070b12;">
          <div
            style="position: sticky; top: 10px; z-index: 10; display: flex; justify-content: space-between; align-items: center; padding: 0 10px; pointer-events: none;"
          >
            <span
              style="pointer-events: auto; display: inline-flex; align-items: center; gap: 10px; padding: 4px 11px; border-radius: 999px; font-size: 11.5px; background: rgba(9,14,24,0.84); backdrop-filter: blur(8px); border: 1px solid var(--wb-border); color: #cbd5e1;"
            >
              <span><i style="color: #34d399; font-style: normal;">●</i> 翠叶鼠</span>
              <span><i style="color: #a855f7; font-style: normal;">●</i> 技能树</span>
              <span><i style="color: #f5b942; font-style: normal;">●</i> 图纸</span>
              <span><i style="color: #f87171; font-style: normal;">●</i> 头目</span>
              <span><i style="color: #2dd4bf; font-style: normal;">●</i> 手记</span>
              <span><i style="color: #38bdf8; font-style: normal;">●</i> 传送点</span>
            </span>
            <div
              style="pointer-events: auto; display: inline-flex; align-items: center; gap: 6px; padding: 4px 8px; border-radius: 999px; background: rgba(9,14,24,0.82); backdrop-filter: blur(8px); border: 1px solid var(--wb-border);"
            >
              <n-button size="tiny" quaternary @click="zoom = Math.max(1, Number((zoom - 0.5).toFixed(1)))">-</n-button>
              <span class="tabular-nums" style="font-size: 12px; min-width: 30px; text-align: center;">{{ zoom }}x</span>
              <n-button size="tiny" quaternary @click="zoom = Math.min(4, Number((zoom + 0.5).toFixed(1)))">+</n-button>
            </div>
          </div>
          <svg
            :viewBox="`0 0 ${gameData.worldMap.width} ${gameData.worldMap.height}`"
            :style="{ width: `${zoom * 100}%`, display: 'block', marginTop: '-26px' }"
          >
            <image
              v-if="mapImageSrc"
              :href="mapImageSrc"
              x="0"
              y="0"
              :width="gameData.worldMap.width"
              :height="gameData.worldMap.height"
            />
            <g v-for="camp in save.baseCamps" :key="camp.baseCampId">
              <circle
                :cx="camp.pixelX * scaleFactor"
                :cy="camp.pixelY * scaleFactor"
                :r="24 * scaleFactor"
                fill="rgba(56,189,248,0.22)"
                stroke="#38bdf8"
                stroke-width="3"
              />
            </g>
            <g v-for="(m, idx) in visibleMarkers" :key="m.guid ?? idx">
              <circle
                :cx="pxCoord(m.pixelX)"
                :cy="pxCoord(m.pixelY)"
                :r="(selectedMarker === m ? 16 : m.type === 'fast_travel' ? 9 : 13) * (scaleFactor / zoom + 0.35)"
                :fill="markerColor(m.type)"
                :opacity="isCollected(m) ? 0.3 : 0.94"
                :stroke="selectedMarker === m ? '#ffffff' : '#070b12'"
                :stroke-width="selectedMarker === m ? 4 : 2.5"
                style="cursor: pointer;"
                @click="selectedMarker = m"
              >
                <title>{{ m.nameZh }} ({{ m.gameX }}, {{ m.gameY }})</title>
              </circle>
            </g>
          </svg>
        </div>
      </div>

      <div style="display: flex; flex-direction: column; gap: 12px;">
        <n-card v-if="selectedMarker" title="标点详情" size="small" class="wb-card" :bordered="false">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 6px;">
            <strong>{{ lang === 'zh' ? selectedMarker.nameZh : selectedMarker.nameEn }}</strong>
            <n-tag size="tiny" :type="isCollected(selectedMarker) ? 'default' : 'success'">
              {{ isCollected(selectedMarker) ? '已收集/已开' : '未收集' }}
            </n-tag>
          </div>
          <div class="wb-muted" style="margin-bottom: 4px;">
            类型：{{ markerTypeLabel(selectedMarker.type) }} · 区域：{{ selectedMarker.regionZh }}
          </div>
          <div class="wb-muted" style="margin-bottom: 6px;">
            游戏内坐标：<b class="tabular-nums" style="color: var(--wb-text);">({{ selectedMarker.gameX }}, {{ selectedMarker.gameY }})</b>
          </div>
          <div v-if="nearestFastTravelForSelected" class="wb-muted">
            最近传送点：✈ {{ nearestFastTravelForSelected.marker.nameZh }}
            <n-tag size="tiny" :type="nearestFastTravelForSelected.unlocked ? 'info' : 'warning'" style="margin-left: 4px;">
              {{ nearestFastTravelForSelected.unlocked ? '已解锁' : '未解锁' }}
            </n-tag>
          </div>
        </n-card>

        <n-card title="按最近传送点分组顺路清单" size="small" class="wb-card" :bordered="false" style="flex: 1;">
          <div style="display: flex; flex-direction: column; gap: 12px; max-height: 470px; overflow: auto;">
            <div
              v-if="groupedStops.groups.length === 0"
              class="wb-muted"
              style="padding: 18px; text-align: center;"
            >
              当前筛选下暂无未收集补漏点位（可取消勾选“隐藏已收集”或切换世界树图层查看）。
            </div>
            <div
              v-for="(grp, gIdx) in groupedStops.groups"
              :key="gIdx"
              style="padding: 10px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);"
            >
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                <strong>✈ {{ grp.anchorFastTravel?.nameZh ?? '未绑定传送点' }}</strong>
                <n-tag size="tiny" :type="grp.anchorUnlocked ? 'info' : 'warning'">
                  {{ grp.anchorUnlocked ? '已开传送点' : '未开传送点' }}
                </n-tag>
              </div>
              <div style="display: flex; flex-direction: column; gap: 6px;">
                <div
                  v-for="(stop, sIdx) in grp.stops"
                  :key="stop.marker.guid ?? sIdx"
                  style="font-size: 12.5px; display: flex; justify-content: space-between; gap: 8px; cursor: pointer; padding: 4px 6px; border-radius: 6px;"
                  :style="selectedMarker === stop.marker ? 'background: rgba(56,189,248,0.14); color: #f0f9ff;' : ''"
                  @click="selectedMarker = stop.marker"
                >
                  <span style="display: inline-flex; align-items: center; gap: 6px;">
                    <i :style="{ color: markerColor(stop.marker.type), fontStyle: 'normal' }">●</i>
                    {{ lang === 'zh' ? stop.marker.nameZh : stop.marker.nameEn }}
                  </span>
                  <span class="wb-muted tabular-nums">({{ stop.marker.gameX }}, {{ stop.marker.gameY }})</span>
                </div>
              </div>
            </div>
          </div>
        </n-card>
      </div>
    </div>
  </div>
</template>
