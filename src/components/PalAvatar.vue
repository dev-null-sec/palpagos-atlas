<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { PalElementType, PalSpecies } from '@/contracts/game-data';
import { getElementIcon, getElementLabel } from '@/utils/work-icons';
import { formatSpeciesAvatarFallback, isKnownSpecialEntity } from '@/utils/display-names';

const props = withDefaults(
  defineProps<{
    species?: PalSpecies;
    speciesId: string;
    size?: number;
    showElement?: boolean;
  }>(),
  {
    size: 42,
    showElement: true,
  }
);

const imgFailed = ref(false);

watch(
  () => props.species?.iconPath,
  () => {
    imgFailed.value = false;
  }
);

const displayElements = computed<PalElementType[]>(() =>
  (props.species?.elements ?? []).slice(0, 2)
);

const badgeIconPx = computed(() => {
  if (props.size >= 56) return 18;
  if (props.size >= 40) return 14;
  return 12;
});

const isModSpecies = computed(
  () => !props.species && Boolean(props.speciesId) && !isKnownSpecialEntity(props.speciesId)
);

const fallbackText = computed(() => formatSpeciesAvatarFallback(props.species, props.speciesId));
</script>

<template>
  <div
    style="position: relative; display: inline-flex; flex-shrink: 0; align-items: center; justify-content: center;"
    :style="{ width: `${size}px`, height: `${size}px` }"
  >
    <img
      v-if="species?.iconPath && !imgFailed"
      :src="species.iconPath"
      :alt="species.nameZh"
      decoding="sync"
      @error="imgFailed = true"
      style="width: 100%; height: 100%; object-fit: cover; border-radius: 50%; border: 1.5px solid rgba(148,179,174,0.35); background: #0f171a;"
    />
    <div
      v-else
      :title="isModSpecies ? `非原版 Mod 物种：${speciesId}` : speciesId"
      style="width: 100%; height: 100%; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 700;"
      :style="
        isModSpecies
          ? {
              fontSize: `${Math.max(10, Math.round(size * 0.28))}px`,
              border: '1.5px solid rgba(167,139,250,0.55)',
              background: 'linear-gradient(135deg, rgba(139,92,246,0.22), rgba(15,23,26,0.95))',
              color: '#ddd6fe',
            }
          : {
              fontSize: `${Math.max(11, Math.round(size * 0.34))}px`,
              border: '1.5px solid rgba(148,179,174,0.35)',
              background: '#162326',
              color: '#cbd5e1',
            }
      "
    >
      {{ fallbackText }}
    </div>

    <span
      v-if="showElement && displayElements.length > 0"
      class="wb-avatar-el-cluster"
      :class="{ 'is-dual': displayElements.length > 1 }"
    >
      <img
        v-for="el in displayElements"
        :key="el"
        :src="getElementIcon(el)"
        :alt="getElementLabel(el, 'zh')"
        :title="getElementLabel(el, 'zh')"
        decoding="sync"
        :style="{ width: `${badgeIconPx}px`, height: `${badgeIconPx}px`, display: 'block', objectFit: 'contain' }"
      />
    </span>
    <span
      v-else-if="isModSpecies"
      style="position: absolute; right: -4px; bottom: -3px; padding: 0 3px; border-radius: 4px; font-size: 8.5px; font-weight: 700; line-height: 13px; letter-spacing: 0.03em; background: #1e1633; color: #ddd6fe; border: 1px solid rgba(167,139,250,0.6);"
    >
      MOD
    </span>
  </div>
</template>
