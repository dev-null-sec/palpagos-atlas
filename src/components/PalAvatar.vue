<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { PalSpecies } from '@/contracts/game-data';
import { formatSpeciesAvatarFallback, isKnownSpecialEntity } from '@/utils/display-names';

const props = withDefaults(
  defineProps<{
    species?: PalSpecies;
    speciesId: string;
    size?: number;
    showElement?: boolean;
    lang?: 'zh' | 'en';
  }>(),
  {
    size: 42,
    showElement: false,
    lang: 'zh',
  }
);

const imgFailed = ref(false);

watch(
  () => props.species?.iconPath,
  () => {
    imgFailed.value = false;
  }
);

const isModSpecies = computed(
  () => !props.species && Boolean(props.speciesId) && !isKnownSpecialEntity(props.speciesId)
);

const fallbackText = computed(() =>
  formatSpeciesAvatarFallback(props.species, props.speciesId, props.lang)
);
const fallbackTitle = computed(() => {
  if (isModSpecies.value) {
    return props.lang === 'zh'
      ? `非原版 Mod 物种：${props.speciesId}`
      : `Custom Mod species: ${props.speciesId}`;
  }
  if (props.species) {
    return props.lang === 'zh' ? props.species.nameZh : props.species.nameEn;
  }
  return props.speciesId;
});
</script>

<template>
  <div
    style="position: relative; display: inline-flex; flex-shrink: 0; align-items: center; justify-content: center;"
    :style="{ width: `${size}px`, height: `${size}px` }"
  >
    <img
      v-if="species?.iconPath && !imgFailed"
      :src="species.iconPath"
      :alt="lang === 'zh' ? species.nameZh : species.nameEn"
      decoding="sync"
      @error="imgFailed = true"
      style="width: 100%; height: 100%; object-fit: cover; border-radius: 50%; border: 1.5px solid var(--wb-border-strong); background: var(--wb-surface-2);"
    />
    <div
      v-else
      :title="fallbackTitle"
      style="width: 100%; height: 100%; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 700;"
      :style="
        isModSpecies
          ? {
              fontSize: `${Math.max(10, Math.round(size * 0.28))}px`,
              border: '1.5px solid var(--wb-violet-border)',
              background: 'var(--wb-violet-bg)',
              color: 'var(--wb-violet-soft)',
            }
          : {
              fontSize: `${Math.max(11, Math.round(size * 0.34))}px`,
              border: '1.5px solid var(--wb-border-strong)',
              background: 'var(--wb-surface-2)',
              color: 'var(--wb-text-soft)',
            }
      "
    >
      {{ fallbackText }}
    </div>

    <span
      v-if="isModSpecies"
      style="position: absolute; right: -4px; bottom: -3px; padding: 0 3px; border-radius: 4px; font-size: 8.5px; font-weight: 700; line-height: 13px; letter-spacing: 0.03em; background: var(--wb-surface-3); color: var(--wb-violet-soft); border: 1px solid var(--wb-violet-border);"
    >
      MOD
    </span>
  </div>
</template>
