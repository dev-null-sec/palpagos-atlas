<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NModal } from 'naive-ui';
import { HelpCircle, Pause, Play, RotateCcw } from 'lucide-vue-next';
import { PAGE_GUIDES, PAGE_GUIDE_ORDER, type PageGuideConfig } from '@/services/page-guides';
import type { WorkbenchTab } from '@/views/OverviewView.vue';

const props = defineProps<{
  show: boolean;
  pageId: WorkbenchTab;
}>();

const emit = defineEmits<{
  (e: 'update:show', value: boolean): void;
  (e: 'update:pageId', value: WorkbenchTab): void;
}>();

const currentPageId = ref<WorkbenchTab>(props.pageId);
const videoRef = ref<HTMLVideoElement | null>(null);
const isPlaying = ref(true);
const playbackRate = ref<0.75 | 1 | 1.25>(1);
const currentTime = ref(0);
const actualDuration = ref(0);
const videoError = ref(false);

watch(
  () => [props.show, props.pageId] as const,
  ([open, pid]) => {
    if (open) {
      currentPageId.value = pid;
      videoError.value = false;
      currentTime.value = 0;
    }
  },
  { immediate: true }
);

const guide = computed<PageGuideConfig>(() => PAGE_GUIDES[currentPageId.value] ?? PAGE_GUIDES.overview);

const duration = computed(() => (actualDuration.value > 0 ? actualDuration.value : guide.value.durationSec));

const progressPercent = computed(() =>
  duration.value > 0 ? Math.min(100, Math.max(0, (currentTime.value / duration.value) * 100)) : 0
);

const activeStepIndex = computed(() => {
  const steps = guide.value.steps;
  let idx = 0;
  for (let i = 0; i < steps.length; i++) {
    if (currentTime.value + 0.15 >= steps[i].timeSec) {
      idx = i;
    }
  }
  return idx;
});

function selectGuide(pid: WorkbenchTab) {
  currentPageId.value = pid;
  emit('update:pageId', pid);
  videoError.value = false;
  currentTime.value = 0;
  actualDuration.value = 0;
}

function onLoadedMetadata() {
  const v = videoRef.value;
  if (!v) return;
  actualDuration.value = Number.isFinite(v.duration) ? v.duration : guide.value.durationSec;
  v.playbackRate = playbackRate.value;
  v.play().then(() => {
    isPlaying.value = true;
  }).catch(() => {
    isPlaying.value = false;
  });
}

function onTimeUpdate() {
  const v = videoRef.value;
  if (!v) return;
  currentTime.value = v.currentTime;
}

function togglePlay() {
  const v = videoRef.value;
  if (!v) return;
  if (v.paused) {
    v.play().then(() => {
      isPlaying.value = true;
    }).catch(() => {});
  } else {
    v.pause();
    isPlaying.value = false;
  }
}

function replay() {
  const v = videoRef.value;
  if (!v) return;
  v.currentTime = 0;
  v.play().then(() => {
    isPlaying.value = true;
  }).catch(() => {});
}

function cycleSpeed() {
  const next = playbackRate.value === 1 ? 1.25 : playbackRate.value === 1.25 ? 0.75 : 1;
  playbackRate.value = next;
  if (videoRef.value) videoRef.value.playbackRate = next;
}

function jumpToStep(timeSec: number) {
  const v = videoRef.value;
  if (!v) return;
  v.currentTime = Math.min(Math.max(0, timeSec), Math.max(0, duration.value - 0.1));
  currentTime.value = v.currentTime;
  v.play().then(() => {
    isPlaying.value = true;
  }).catch(() => {});
}

function seekByBarClick(e: MouseEvent) {
  const bar = e.currentTarget as HTMLElement | null;
  const v = videoRef.value;
  if (!bar || !v || duration.value <= 0) return;
  const rect = bar.getBoundingClientRect();
  const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
  v.currentTime = ratio * duration.value;
  currentTime.value = v.currentTime;
}
</script>

<template>
  <n-modal
    :show="show"
    preset="card"
    :bordered="false"
    style="width: min(980px, 96vw); background: #0d1619; border: 1px solid rgba(45, 212, 191, 0.28);"
    @update:show="(v) => emit('update:show', v)"
  >
    <template #header>
      <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
        <HelpCircle :size="18" style="color: var(--wb-accent); flex-shrink: 0;" />
        <div style="min-width: 0;">
          <div style="font-size: 15px; font-weight: 700; color: #f4faf8; line-height: 1.25;">
            {{ guide.title }}
          </div>
          <div class="wb-muted" style="font-size: 12px; font-weight: 400; margin-top: 2px;">
            {{ guide.subtitle }}
          </div>
        </div>
      </div>
    </template>

    <div style="display: flex; flex-direction: column; gap: 13px;">
      <!-- 顶部 6 页教程快捷切换胶囊 -->
      <div class="wb-hscroll" style="display: flex; align-items: center; gap: 6px; padding-bottom: 2px;">
        <button
          v-for="pid in PAGE_GUIDE_ORDER"
          :key="pid"
          type="button"
          class="wb-layer-chip"
          :class="{ 'is-active': currentPageId === pid }"
          style="padding: 4px 10px; font-size: 12px;"
          @click="selectGuide(pid)"
        >
          {{ PAGE_GUIDES[pid]?.shortTitle ?? pid }}
        </button>
      </div>

      <!-- 视频外部的实时同步当前步骤引导条（绝不遮挡动图画面） -->
      <div v-if="guide.steps[activeStepIndex]" class="wb-guide-live-banner">
        <span class="wb-guide-live-badge tabular-nums">
          步骤 {{ activeStepIndex + 1 }} / {{ guide.steps.length }}
        </span>
        <strong style="font-size: 13px; color: #f4faf8; flex-shrink: 0;">
          {{ guide.steps[activeStepIndex].title.replace(/^\d+\.\s*/, '') }}
        </strong>
        <span class="wb-muted" style="font-size: 12px; line-height: 1.4;">
          — {{ guide.steps[activeStepIndex].desc }}
        </span>
      </div>

      <!-- 高清流畅操作演示动图舞台（纯操作画面 + 鼠标指针，无内置遮挡文字） -->
      <div class="wb-guide-stage">
        <video
          v-if="!videoError"
          ref="videoRef"
          :key="guide.videoSrc"
          :src="guide.videoSrc"
          class="wb-guide-video"
          autoplay
          loop
          muted
          playsinline
          preload="auto"
          @loadedmetadata="onLoadedMetadata"
          @timeupdate="onTimeUpdate"
          @play="isPlaying = true"
          @pause="isPlaying = false"
          @error="videoError = true"
          @click="togglePlay"
        />
        <div v-else class="wb-guide-fallback">
          <div style="font-size: 13.5px; font-weight: 600; color: #e6f1ee;">演示动画正在加载或暂不可用</div>
          <div class="wb-muted" style="font-size: 12px;">请直接参考下方分步说明操作，或刷新页面重试。</div>
        </div>

        <!-- 底部播放控制条 -->
        <div class="wb-guide-controls">
          <button type="button" class="wb-guide-ctrl-btn" :aria-label="isPlaying ? '暂停' : '播放'" @click="togglePlay">
            <component :is="isPlaying ? Pause : Play" :size="13" />
          </button>
          <button type="button" class="wb-guide-ctrl-btn" title="从头重播" aria-label="从头重播" @click="replay">
            <RotateCcw :size="12" />
          </button>

          <div class="wb-guide-track" @click="seekByBarClick">
            <div class="wb-guide-fill" :style="{ width: `${progressPercent}%` }" />
            <span
              v-for="(st, idx) in guide.steps"
              :key="idx"
              class="wb-guide-marker"
              :style="{ left: `${Math.min(98, (st.timeSec / Math.max(1, duration)) * 100)}%` }"
              :title="st.title"
            />
          </div>

          <span class="tabular-nums wb-muted" style="font-size: 11px; min-width: 58px; text-align: right;">
            {{ currentTime.toFixed(1) }}s / {{ duration.toFixed(0) }}s
          </span>
          <button type="button" class="wb-guide-speed-btn tabular-nums" title="切换播放速度" @click="cycleSpeed">
            {{ playbackRate }}x
          </button>
        </div>
      </div>

      <!-- 3 步新手分步讲解卡片（点击直接跳转视频对应片段） -->
      <div class="wb-guide-steps">
        <button
          v-for="(st, idx) in guide.steps"
          :key="idx"
          type="button"
          class="wb-guide-step-card"
          :class="{ 'is-active': activeStepIndex === idx }"
          @click="jumpToStep(st.timeSec)"
        >
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 4px;">
            <strong style="font-size: 12.5px; color: #f4faf8;">{{ st.title }}</strong>
            <span class="tabular-nums" style="font-size: 10.5px; color: var(--wb-accent); flex-shrink: 0;">
              {{ st.timeSec.toFixed(0) }}s ↗
            </span>
          </div>
          <div class="wb-muted" style="font-size: 11.5px; line-height: 1.5; text-align: left;">
            {{ st.desc }}
          </div>
        </button>
      </div>

      <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
        <span class="wb-muted" style="font-size: 11.5px;">
          提示：点击任意步骤卡片可直接跳到对应演示片段；右上角「？」随时可再次打开。
        </span>
        <n-button size="small" type="primary" secondary @click="emit('update:show', false)">
          我知道了
        </n-button>
      </div>
    </div>
  </n-modal>
</template>
