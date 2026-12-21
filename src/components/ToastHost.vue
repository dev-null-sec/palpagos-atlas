<script setup lang="ts">
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-vue-next';
import { dismissToast, useToast, type ToastType } from '@/utils/toast';

const props = defineProps<{
  lang?: 'zh' | 'en';
}>();
const { toasts } = useToast();

function iconFor(type: ToastType) {
  if (type === 'success') return CheckCircle2;
  if (type === 'warning') return AlertTriangle;
  if (type === 'error') return XCircle;
  return Info;
}
</script>

<template>
  <teleport to="body">
    <div class="wb-toast-host" role="status" aria-live="polite">
      <transition-group name="wb-toast-pill">
        <div
          v-for="item in toasts"
          :key="item.id"
          class="wb-toast-pill"
          :class="`is-${item.type}`"
          @click="dismissToast(item.id)"
        >
          <component :is="iconFor(item.type)" :size="15" class="wb-toast-icon" />
          <span class="wb-toast-msg">{{ item.message }}</span>
          <button
            type="button"
            class="wb-toast-close"
            :aria-label="props.lang === 'en' ? 'Dismiss' : '关闭提示'"
            @click.stop="dismissToast(item.id)"
          >
            <X :size="13" />
          </button>
        </div>
      </transition-group>
    </div>
  </teleport>
</template>
