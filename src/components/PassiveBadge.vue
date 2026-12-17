<script setup lang="ts">
import { computed } from 'vue';
import { NTag, NTooltip } from 'naive-ui';
import type { PassiveSkill } from '@/contracts/game-data';
import { stripUeRichText } from '@/utils/display-names';

const props = defineProps<{
  skillId: string;
  skillMap: Map<string, PassiveSkill>;
  lang: 'zh' | 'en';
}>();

const skill = computed(() => props.skillMap.get(props.skillId));

const tagType = computed(() => {
  switch (skill.value?.tier) {
    case 'rainbow':
      return 'info';
    case 'gold':
      return 'warning';
    case 'negative':
      return 'error';
    default:
      return 'default';
  }
});

const label = computed(() => {
  if (!skill.value) return props.skillId;
  return props.lang === 'zh' ? skill.value.nameZh : skill.value.nameEn;
});

const desc = computed(() => {
  if (!skill.value) return '待解包词条说明';
  return stripUeRichText(props.lang === 'zh' ? skill.value.descZh : skill.value.descEn);
});
</script>

<template>
  <n-tooltip trigger="hover" placement="top">
    <template #trigger>
      <n-tag
        size="small"
        :type="tagType"
        :bordered="true"
        style="cursor: help; user-select: none;"
        :style="skill?.tier === 'rainbow' ? 'border-color: rgba(167,139,250,0.65); color: #ddd6fe; background: rgba(139,92,246,0.16);' : ''"
      >
        <span style="display: inline-flex; align-items: center; gap: 4px;">
          <img
            v-if="skill?.iconPath"
            :src="skill.iconPath"
            alt=""
            style="width: 12px; height: 12px; object-fit: contain;"
          />
          <span>{{ label }}</span>
        </span>
      </n-tag>
    </template>
    <div style="max-width: 260px;">
      <div style="font-weight: 600; margin-bottom: 4px;">{{ label }}</div>
      <div style="font-size: 12px; opacity: 0.9;">{{ desc }}</div>
    </div>
  </n-tooltip>
</template>
