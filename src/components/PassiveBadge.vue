<script setup lang="ts">
import { computed } from 'vue';
import { NTag, NTooltip } from 'naive-ui';
import type { PassiveSkill } from '@/contracts/game-data';
import { formatModPassiveLabel, stripUeRichText } from '@/utils/display-names';

const props = defineProps<{
  skillId: string;
  skillMap: Map<string, PassiveSkill>;
  lang: 'zh' | 'en';
}>();

const skill = computed(() => props.skillMap.get(props.skillId));
const isModPassive = computed(() => !skill.value);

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
  if (!skill.value) return formatModPassiveLabel(props.skillId);
  return props.lang === 'zh' ? skill.value.nameZh : skill.value.nameEn;
});

const desc = computed(() => {
  if (!skill.value) {
    return props.lang === 'zh'
      ? `非原版 Mod 词条（原始 ID：${props.skillId}），工作台已安全兼容保留展示。`
      : `Custom Mod passive (raw ID: ${props.skillId}), preserved safely in read-only mode.`;
  }
  return stripUeRichText(props.lang === 'zh' ? skill.value.descZh : skill.value.descEn);
});
</script>

<template>
  <n-tooltip trigger="hover" placement="top">
    <template #trigger>
      <n-tag
        size="small"
        :type="tagType"
        :bordered="false"
        class="wb-passive-badge"
        :class="[
          isModPassive
            ? 'wb-passive-mod'
            : skill?.tier === 'rainbow'
              ? 'wb-passive-rainbow'
              : skill?.tier === 'gold'
                ? 'wb-passive-gold'
                : skill?.tier === 'negative'
                  ? 'wb-passive-negative'
                  : 'wb-passive-white',
          skill?.iconPath?.includes('arrow_05') ? 'is-wt5' : '',
        ]"
        style="cursor: help; user-select: none;"
      >
        <span style="display: inline-flex; align-items: center; gap: 4px;">
          <img
            v-if="skill?.iconPath"
            :src="skill.iconPath"
            alt=""
            class="wb-passive-tier-icon"
            style="width: 12px; height: 12px; object-fit: contain;"
          />
          <span
            v-else-if="isModPassive"
            style="font-size: 9px; font-weight: 700; opacity: 0.9; letter-spacing: 0.03em;"
          >
            MOD
          </span>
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
