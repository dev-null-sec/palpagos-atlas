import { ref } from 'vue';

export type ToastType = 'info' | 'success' | 'warning' | 'error';

export interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
  duration: number;
}

const toasts = ref<ToastItem[]>([]);
let nextToastId = 1;
const timers = new Map<number, number>();

export function dismissToast(id: number) {
  const timer = timers.get(id);
  if (timer !== undefined) {
    if (typeof window !== 'undefined') window.clearTimeout(timer);
    timers.delete(id);
  }
  toasts.value = toasts.value.filter((t) => t.id !== id);
}

export function showToast(
  message: string,
  type: ToastType = 'info',
  duration = type === 'error' ? 4600 : type === 'warning' ? 3800 : 2800
): number {
  const clean = message.trim();
  if (!clean) return -1;

  // 合并短时间内完全相同的连续提示，避免连点刷屏
  const dup = toasts.value.find((t) => t.message === clean && t.type === type);
  if (dup) {
    const oldTimer = timers.get(dup.id);
    if (oldTimer !== undefined) {
      if (typeof window !== 'undefined') window.clearTimeout(oldTimer);
      timers.delete(dup.id);
    }
    dup.duration = duration;
    if (typeof window !== 'undefined' && duration > 0) {
      timers.set(
        dup.id,
        window.setTimeout(() => dismissToast(dup.id), duration)
      );
    }
    return dup.id;
  }

  const id = nextToastId++;
  const nextList = [...toasts.value, { id, type, message: clean, duration }];
  // 最多同时展示 3 条顶部胶囊，保持顶部视觉干净
  while (nextList.length > 3) {
    const removed = nextList.shift();
    if (removed) {
      const old = timers.get(removed.id);
      if (old !== undefined) {
        if (typeof window !== 'undefined') window.clearTimeout(old);
        timers.delete(removed.id);
      }
    }
  }
  toasts.value = nextList;

  if (typeof window !== 'undefined' && duration > 0) {
    timers.set(
      id,
      window.setTimeout(() => dismissToast(id), duration)
    );
  }
  return id;
}

export function useToast() {
  return {
    toasts,
    show: showToast,
    info: (msg: string, duration?: number) => showToast(msg, 'info', duration),
    success: (msg: string, duration?: number) => showToast(msg, 'success', duration),
    warning: (msg: string, duration?: number) => showToast(msg, 'warning', duration),
    error: (msg: string, duration?: number) => showToast(msg, 'error', duration),
    dismiss: dismissToast,
  };
}
