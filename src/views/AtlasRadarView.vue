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
const hoveredMarker = ref<MapMarker | null>(null);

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
    if (!selectedTypes.value.includes(m.type)) return false;
    if (uncollectedOnly.value && isCollected(m)) return false;
    return true;
  })
);

const groupedStops = computed(() => {
  const fastTravels = props.gameData.markers.filter((m) => m.type === 'fast_travel');
  const targetMarkers = visibleMarkers.value.filter((m) => m.type !== 'fast_travel');
  return groupMarkersByFastTravel({
    includeTypes: selectedTypes.value,
    uncollectedMarkers: targetMarkers,
    fastTravelMarkers: fastTravels,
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
    default:
      return '#cbd5e1';
  }
}

const mapImageSrc = computed(() =>
  mapLayer.value === 'tree' ? './data/game/tree_map.webp' : props.gameData.worldMap.imagePath
);

function pxCoord(val: number, marker: MapMarker): number {
  // 示范点位基于 1000x1000 坐标系，真实导出的 fast_travel 基于 worldMap.width (2048)
  const looksDemo = marker.type !== 'fast_travel' && props.gameData.worldMap.width > 1200;
  return looksDemo ? val * scaleFactor.value : val;
}
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <n-card title="全岛收集雷达 · 实机底图 + 174 传送点分组补漏" size="small" class="wb-card" :bordered="false">
      <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px;">
        <n-checkbox-group v-model:value="selectedTypes">
          <n-space>
            <n-checkbox value="lifmunk_effigy" label="翠叶鼠雕像" />
            <n-checkbox value="skill_fruit_tree" label="技能果实树" />
            <n-checkbox value="schematic_drop" label="传奇图纸掉落点" />
            <n-checkbox value="fast_travel" label="传送点 (174)" />
            <n-checkbox value="field_boss" label="野外头目" />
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

    <div style="display: grid; grid-template-columns: minmax(340px, 1.8fr) minmax(280px, 1.1fr); gap: 14px;">
      <div class="wb-card" style="padding: 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
          <span class="wb-muted">
            {{ hoveredMarker ? `${hoveredMarker.nameZh} · (${hoveredMarker.gameX}, ${hoveredMarker.gameY})` : '悬停圆点查看传送点/收集物详情' }}
          </span>
          <n-space size="small">
            <n-button size="tiny" secondary @click="zoom = Math.max(1, Number((zoom - 0.5).toFixed(1)))">-</n-button>
            <span class="wb-muted">{{ zoom }}x</span>
            <n-button size="tiny" secondary @click="zoom = Math.min(4, Number((zoom + 0.5).toFixed(1)))">+</n-button>
          </n-space>
        </div>

        <div style="overflow: auto; max-height: 540px; border-radius: 10px; border: 1px solid var(--wb-border); background: #091019;">
          <svg
            :viewBox="`0 0 ${gameData.worldMap.width} ${gameData.worldMap.height}`"
            :style="{ width: `${zoom * 100}%`, display: 'block' }"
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
                :cx="pxCoord(m.pixelX, m)"
                :cy="pxCoord(m.pixelY, m)"
                :r="(m.type === 'fast_travel' ? 9 : 13) * (scaleFactor / zoom + 0.35)"
                :fill="markerColor(m.type)"
                :opacity="isCollected(m) ? 0.3 : 0.92"
                stroke="#070b12"
                stroke-width="2.5"
                style="cursor: pointer;"
                @mouseenter="hoveredMarker = m"
              >
                <title>{{ m.nameZh }} ({{ m.gameX }}, {{ m.gameY }})</title>
              </circle>
            </g>
          </svg>
        </div>
      </div>

      <n-card title="按最近传送点分组顺路清单" size="small" class="wb-card" :bordered="false">
        <div style="display: flex; flex-direction: column; gap: 12px; max-height: 540px; overflow: auto;">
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
                style="font-size: 12.5px; display: flex; justify-content: space-between; gap: 8px;"
              >
                <span>• {{ lang === 'zh' ? stop.marker.nameZh : stop.marker.nameEn }}</span>
                <span class="wb-muted">({{ stop.marker.gameX }}, {{ stop.marker.gameY }})</span>
              </div>
            </div>
          </div>
        </div>
      </n-card>
    </div>
  </div>
</template>
