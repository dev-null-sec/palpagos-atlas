<script setup lang="ts">
import { HelpCircle } from 'lucide-vue-next';

defineProps<{
  label?: string;
}>();

const emit = defineEmits<{
  (e: 'click'): void;
}>();
</script>

<template>
  <button
    type="button"
    class="wb-help-trigger"
    title="查看本页带鼠标指针的动图演示教程"
    aria-label="打开本页操作演示教程"
    @click="emit('click')"
  >
    <HelpCircle :size="14" />
    <span class="wb-help-trigger-label">{{ label || '演示教程' }}</span>
  </button>
</template>
