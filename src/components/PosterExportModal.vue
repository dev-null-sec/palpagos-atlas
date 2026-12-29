<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { NButton, NModal, NRadioButton, NRadioGroup, NSpin, NSwitch } from 'naive-ui';
import { Check, Copy, Download, EyeOff, Image as ImageIcon } from 'lucide-vue-next';
import type { GameDataBundle } from '@/contracts/game-data';
import type {
  GuildSummary,
  ParsedPalInstance,
  ParsedSaveContract,
  PlayerProgressSummary,
} from '@/contracts/save-schema';
import { buildSpeciesLookup } from '@/workers/base-audit.core';
import { formatSpeciesDisplayName } from '@/utils/display-names';
import {
  renderRanchPoster,
  renderSinglePalCard,
  type PosterLayoutMode,
} from '@/utils/poster-renderer';
import { useToast } from '@/utils/toast';

const props = withDefaults(
  defineProps<{
    show: boolean;
    save: ParsedSaveContract;
    player: PlayerProgressSummary;
    guild?: GuildSummary;
    serverWide?: boolean;
    gameData: GameDataBundle;
    lang: 'zh' | 'en';
    /** 若传入某只具体帕鲁，则切换为「单宠毕业展示卡（1200×675）」模式 */
    pal?: ParsedPalInstance | null;
    appVersion?: string;
  }>(),
  {
    pal: null,
    appVersion: '1.0.0',
  }
);

const emit = defineEmits<{
  (e: 'update:show', val: boolean): void;
}>();

const layoutMode = ref<PosterLayoutMode>('landscape');
const hidePrivacy = ref(false);
const rendering = ref(false);
const posterDataUrl = ref<string | null>(null);
const posterDims = ref<{ width: number; height: number }>({ width: 1600, height: 1000 });
const copied = ref(false);
const toast = useToast();

const isZh = computed(() => props.lang === 'zh');
const isSinglePalMode = computed(() => Boolean(props.pal));
const speciesMap = computed(() => buildSpeciesLookup(props.gameData.species));

const modalTitle = computed(() => {
  if (props.pal) {
    const spName = formatSpeciesDisplayName(props.pal.speciesId, speciesMap.value, props.lang);
    const name = hidePrivacy.value ? spName : (props.pal.nickname?.trim() || spName);
    return isZh.value ? `单宠毕业展示卡 · ${name}` : `Pal Build Card · ${name}`;
  }
  return isZh.value ? '导出高清一图流档案卡' : 'Export HD Save Profile Poster';
});

const modalStyle = computed(() => {
  if (isSinglePalMode.value || layoutMode.value === 'landscape') {
    return 'width: min(940px, 95vw);';
  }
  return 'width: min(640px, 95vw);';
});

const previewImgStyle = computed(() => {
  if (isSinglePalMode.value || layoutMode.value === 'landscape') {
    return 'width: 100%; max-width: 880px; height: auto; border-radius: 10px; box-shadow: 0 14px 36px rgba(0,0,0,0.65);';
  }
  return 'width: 100%; max-width: 460px; height: auto; border-radius: 10px; box-shadow: 0 14px 36px rgba(0,0,0,0.65);';
});

let renderSeq = 0;
let copiedTimer: number | null = null;

function clearCopiedTimer() {
  if (copiedTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(copiedTimer);
    copiedTimer = null;
  }
}

async function generatePoster() {
  const seq = ++renderSeq;
  rendering.value = true;
  try {
    const res = props.pal
      ? await renderSinglePalCard({
          pal: props.pal,
          save: props.save,
          player: props.player,
          gameData: props.gameData,
          lang: props.lang,
          hidePrivacy: hidePrivacy.value,
          appVersion: props.appVersion,
        })
      : await renderRanchPoster({
          save: props.save,
          player: props.player,
          guild: props.guild,
          serverWide: props.serverWide,
          gameData: props.gameData,
          lang: props.lang,
          layout: layoutMode.value,
          hidePrivacy: hidePrivacy.value,
          appVersion: props.appVersion,
        });

    if (seq !== renderSeq) return;
    posterDataUrl.value = res.dataUrl;
    posterDims.value = { width: res.width, height: res.height };
  } catch (err) {
    if (seq !== renderSeq) return;
    posterDataUrl.value = null;
    console.error('[PosterExportModal] render failed:', err);
    toast.error(isZh.value ? '名片绘制失败，请重试' : 'Failed to render poster');
  } finally {
    if (seq === renderSeq) rendering.value = false;
  }
}

watch(
  [
    () => props.show,
    () => props.pal,
    () => props.save,
    () => props.player,
    () => props.guild,
    () => props.serverWide,
    () => props.gameData,
    () => props.lang,
    layoutMode,
    hidePrivacy,
  ],
  ([open]) => {
    if (open) {
      clearCopiedTimer();
      copied.value = false;
      void generatePoster();
    } else {
      renderSeq++;
      rendering.value = false;
      posterDataUrl.value = null;
      clearCopiedTimer();
      copied.value = false;
    }
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  renderSeq++;
  clearCopiedTimer();
});

function downloadPoster() {
  if (!posterDataUrl.value) return;
  const a = document.createElement('a');
  a.href = posterDataUrl.value;
  if (props.pal) {
    a.download = `palpagos-atlas-${props.pal.speciesId.toLowerCase()}-card.png`;
  } else {
    a.download = `palpagos-atlas-profile-${layoutMode.value}.png`;
  }
  a.click();
  toast.success(isZh.value ? '高清 PNG 已保存' : 'HD PNG downloaded');
}

async function copyPoster() {
  if (!posterDataUrl.value) return;
  try {
    const resp = await fetch(posterDataUrl.value);
    const blob = await resp.blob();
    if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      copied.value = true;
      toast.success(isZh.value ? '已复制高清图片到剪贴板' : 'HD image copied to clipboard');
      clearCopiedTimer();
      copiedTimer = window.setTimeout(() => {
        copied.value = false;
        copiedTimer = null;
      }, 2000);
      return;
    }
    downloadPoster();
  } catch {
    toast.info(
      isZh.value
        ? '当前浏览器不支持直接写入图片剪贴板，已自动转为下载 PNG'
        : 'Clipboard image blocked—downloaded PNG instead'
    );
    downloadPoster();
  }
}
</script>

<template>
  <n-modal
    v-if="show"
    :show="show"
    preset="card"
    transform-origin="center"
    :style="modalStyle"
    :title="modalTitle"
    @update:show="(v) => emit('update:show', v)"
  >
    <div style="display: flex; flex-direction: column; gap: 12px; align-items: center;">
      <!-- 顶部画幅切换与隐私开关 -->
      <div
        style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; width: 100%;"
      >
        <div v-if="!isSinglePalMode" style="display: flex; align-items: center; gap: 8px;">
          <n-radio-group v-model:value="layoutMode" size="small">
            <n-radio-button value="landscape">
              {{ isZh ? '横版档案卡 (16:10)' : 'Landscape (16:10)' }}
            </n-radio-button>
            <n-radio-button value="portrait">
              {{ isZh ? '竖版长图 (手机)' : 'Portrait (Mobile)' }}
            </n-radio-button>
          </n-radio-group>
        </div>
        <span v-else class="wb-muted" style="font-size: 12px;">
          {{
            isZh
              ? '16:9 高清单宠配置展示卡 · 含个体评级、词条效果与主动技能'
              : '16:9 Single-Pal Build Card · IV Grade, Passives & Active Skills'
          }}
        </span>

        <span
          class="wb-switch-row"
          style="gap: 7px; font-size: 12.5px; color: var(--wb-text-soft);"
          @click="hidePrivacy = !hidePrivacy"
        >
          <EyeOff :size="13" style="color: var(--wb-muted);" />
          <span>{{ isZh ? '隐藏昵称与世界名' : 'Hide Player & World Name' }}</span>
          <n-switch :value="hidePrivacy" size="small" @update:value="(v) => (hidePrivacy = v)" @click.stop />
        </span>
      </div>

      <!-- 预览容器 -->
      <div
        style="position: relative; width: 100%; max-height: 70vh; overflow: auto; display: flex; justify-content: center; align-items: flex-start; background: var(--wb-bg); border-radius: var(--wb-r-lg); border: 1px solid var(--wb-border); padding: 12px; min-height: 260px;"
      >
        <img
          v-if="posterDataUrl"
          :src="posterDataUrl"
          :alt="modalTitle"
          :style="previewImgStyle"
        />
        <div
          v-if="rendering"
          style="position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; background: rgba(5, 9, 17, 0.55); border-radius: 12px;"
        >
          <n-spin />
        </div>
      </div>

      <!-- 底部操作栏 -->
      <div
        style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; width: 100%; gap: 10px;"
      >
        <span class="wb-muted tabular-nums" style="font-size: 12px;">
          <ImageIcon :size="13" style="vertical-align: -2px; margin-right: 4px;" />
          {{ posterDims.width }} × {{ posterDims.height }} PNG ·
          {{ isZh ? '本地直接生成，不上传存档' : 'Generated locally, zero uploads' }}
        </span>
        <div style="display: flex; gap: 8px;">
          <n-button size="small" secondary :disabled="!posterDataUrl || rendering" @click="copyPoster">
            <template #icon><component :is="copied ? Check : Copy" :size="13" /></template>
            {{ copied ? (isZh ? '已复制图片' : 'Copied') : (isZh ? '复制图片' : 'Copy Image') }}
          </n-button>
          <n-button size="small" type="primary" :disabled="!posterDataUrl || rendering" @click="downloadPoster">
            <template #icon><Download :size="13" /></template>
            {{ isZh ? '下载 PNG' : 'Download PNG' }}
          </n-button>
        </div>
      </div>
    </div>
  </n-modal>
</template>
