<script setup lang="ts">
import { computed } from 'vue';
import type { PalElementType } from '@/contracts/game-data';
import { getElementIcon, getElementLabel } from '@/utils/work-icons';

const props = withDefaults(
  defineProps<{
    elements?: PalElementType[];
    size?: number;
    gap?: number;
    lang?: 'zh' | 'en';
  }>(),
  {
    elements: () => [],
    size: 14,
    gap: 2,
    lang: 'zh',
  }
);

const list = computed(() => (props.elements ?? []).filter((e) => Boolean(e) && String(e) !== 'None').slice(0, 2));
</script>

<template>
  <span v-if="list.length > 0" class="wb-el-icons-inline" :style="{ gap: `${gap}px` }">
    <img
      v-for="el in list"
      :key="el"
      :src="getElementIcon(el)"
      :alt="getElementLabel(el, lang)"
      :title="getElementLabel(el, lang)"
      decoding="sync"
      :style="{ width: `${size}px`, height: `${size}px` }"
    />
  </span>
</template>
