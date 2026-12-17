<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { PalElementType, PalSpecies } from '@/contracts/game-data';
import { getElementIcon } from '@/utils/work-icons';
import { formatSpeciesAvatarFallback } from '@/utils/display-names';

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

const primaryElement = computed<PalElementType | undefined>(
  () => props.species?.elements?.[0]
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
      style="width: 100%; height: 100%; object-fit: cover; border-radius: 50%; border: 1.5px solid rgba(148,163,184,0.35); background: #0f172a;"
    />
    <div
      v-else
      style="width: 100%; height: 100%; border-radius: 50%; border: 1.5px solid rgba(148,163,184,0.35); background: #1e293b; color: #cbd5e1; display: flex; align-items: center; justify-content: center; font-weight: 700;"
      :style="{ fontSize: `${Math.max(11, Math.round(size * 0.34))}px` }"
    >
      {{ fallbackText }}
    </div>

    <img
      v-if="showElement && primaryElement"
      :src="getElementIcon(primaryElement)"
      :alt="primaryElement"
      style="position: absolute; right: -3px; bottom: -3px; width: 17px; height: 17px; border-radius: 50%; background: #0b1018; border: 1px solid rgba(255,255,255,0.22); padding: 1px;"
    />
  </div>
</template>
