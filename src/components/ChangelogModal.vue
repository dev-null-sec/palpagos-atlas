<script setup lang="ts">
import { computed } from 'vue';
import { NModal, NTag } from 'naive-ui';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
} from 'lucide-vue-next';
import type { LocalBridgeUpdateStatus } from '@/services/local-bridge-client';
import { getEnglishVersionManifest } from '@/i18n/engine-en';

export interface VersionHistoryItem {
  version: string;
  date: string;
  title: string;
  summary: string;
}

export interface VersionManifest {
  version: string;
  tag: string;
  releasedAt: string;
  minCliVersion?: string;
  title: string;
  highlights: string[];
  githubReleaseUrl: string;
  cnbReleaseUrl: string;
  githubZipUrl: string;
  cnbZipUrl: string;
  history: VersionHistoryItem[];
}

const props = defineProps<{
  show: boolean;
  appVersion: string;
  lang?: 'zh' | 'en';
  bridgeConnected: boolean;
  bridgeVersion: string | null;
  bridgeOfflineWeb: boolean;
  bridgeSupportsSelfUpdate: boolean;
  manifest: VersionManifest | null;
  checking: boolean;
  hasAppUpdate: boolean;
  hasCliUpdate: boolean;
  updateApplying: boolean;
  updateStatus: LocalBridgeUpdateStatus | null;
  updateError: string | null;
}>();

const emit = defineEmits<{
  (e: 'update:show', value: boolean): void;
  (e: 'check-update'): void;
  (e: 'apply-online-update', force: boolean): void;
  (e: 'export-diagnostic'): void;
}>();

function formatBytesMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  return `${mb >= 10 ? mb.toFixed(1) : mb.toFixed(2)} MB`;
}

const showUpdateProgress = computed(
  () =>
    props.updateApplying ||
    Boolean(props.updateError) ||
    props.updateStatus?.stage === 'done' ||
    props.updateStatus?.stage === 'up_to_date'
);

const progressPercent = computed(() => {
  if (props.updateError) return 100;
  const st = props.updateStatus;
  if (st?.stage === 'done' || st?.stage === 'up_to_date') return 100;
  return Math.max(0, Math.min(100, st?.percent ?? (props.updateApplying ? 8 : 0)));
});

const isZh = computed(() => props.lang !== 'en');

const progressHeadline = computed(() => {
  if (props.updateError) return props.updateError;
  if (props.updateStatus?.message) return props.updateStatus.message;
  if (props.updateApplying) return isZh.value ? '正在准备在线更新…' : 'Preparing online update…';
  return '';
});

const progressRightMeta = computed(() => {
  if (props.updateError) return isZh.value ? '更新失败' : 'Failed';
  const st = props.updateStatus;
  if (st?.stage === 'downloading' && st.loadedBytes > 0) {
    if (st.totalBytes > 0) {
      return `${formatBytesMb(st.loadedBytes)} / ${formatBytesMb(st.totalBytes)} · ${progressPercent.value}%`;
    }
    return `${formatBytesMb(st.loadedBytes)} · ${progressPercent.value}%`;
  }
  if (st?.stage === 'done' || st?.stage === 'up_to_date') return '100%';
  return `${progressPercent.value}%`;
});

const canTriggerPrimaryOnlineUpdate = computed(
  () => props.bridgeConnected && props.bridgeSupportsSelfUpdate && (props.hasAppUpdate || props.hasCliUpdate)
);

const effectiveManifest = computed<VersionManifest>(() => {
  const base: VersionManifest = props.manifest ?? {
    version: props.appVersion,
    tag: `v${props.appVersion}`,
    releasedAt: '2026-12-18',
    minCliVersion: props.appVersion,
    title: '正式版首发：1.1 全面适配、据点产能检测与联机 / Mod 兼容',
    highlights: [
      '全本地只读与双端直开：网页版拖入「世界存档文件夹」即可秒开解析（不上传、不改档）；Windows 便携版内置离线界面与自动跟进。',
      '联机公会隔离与 Mod 安全兼容：多人档默认按「所选玩家与所属公会」隔离私人箱与据点，并安全兼容 Mod 物种与词条。',
    ],
    githubReleaseUrl: 'https://github.com/dev-null-sec/palpagos-atlas/releases',
    cnbReleaseUrl: 'https://cnb.cool/dev-null-sec/palpagos-atlas/-/releases',
    githubZipUrl: 'https://github.com/dev-null-sec/palpagos-atlas/releases/latest',
    cnbZipUrl: 'https://cnb.cool/dev-null-sec/palpagos-atlas/-/releases',
    history: [
      {
        version: props.appVersion,
        date: '2026-12-18',
        title: '正式版首发：1.1 全面适配、据点产能检测与联机 / Mod 兼容',
        summary: '上线世界树翠金暗调视觉、据点每小时产能估算与监控台换挡模拟、8K 双图加载进度、多人公会隔离与 Mod 兼容模式。',
      },
    ],
  };
  return isZh.value ? base : getEnglishVersionManifest(props.appVersion, base);
});

interface FormattedSegment {
  text: string;
  kind: 'plain' | 'accent';
}

interface FormattedHighlight {
  lead: string;
  segments: FormattedSegment[];
}

function parseHighlight(raw: string): FormattedHighlight {
  const zhColon = raw.indexOf('：');
  const enColon = raw.indexOf(': ');
  const leadLen =
    zhColon > 0 && zhColon <= 42
      ? zhColon + 1
      : enColon > 0 && enColon <= 42
        ? enColon + 2
        : 0;
  const lead = leadLen > 0 ? raw.slice(0, leadLen) : '';
  const body = lead ? raw.slice(leadLen) : raw;
  const segments: FormattedSegment[] = [];
  const re = /(「[^」]+」)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
    if (m.index > last) {
      segments.push({ text: body.slice(last, m.index), kind: 'plain' });
    }
    segments.push({ text: m[1], kind: 'accent' });
    last = re.lastIndex;
  }
  if (last < body.length) {
    segments.push({ text: body.slice(last), kind: 'plain' });
  }
  return { lead, segments };
}

const formattedHighlights = computed(() =>
  effectiveManifest.value.highlights.map(parseHighlight)
);

function openExternal(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer');
}
</script>

<template>
  <n-modal
    v-if="show"
    :show="show"
    preset="card"
    transform-origin="center"
    :mask-closable="!updateApplying"
    :close-on-esc="!updateApplying"
    :closable="!updateApplying"
    style="width: min(680px, 94vw); background: var(--wb-surface); border: 1px solid var(--wb-border-strong);"
    :bordered="false"
    @update:show="emit('update:show', $event)"
  >
    <template #header>
      <span style="font-weight: 700; font-size: 16px; color: var(--wb-text-strong); letter-spacing: -0.01em;">
        {{ isZh ? `版本公告与在线更新 · v${appVersion}` : `Changelog & Updates · v${appVersion}` }}
      </span>
    </template>

    <div class="wb-cl-modal-body">
      <!-- 顶部一体状态与下载通道卡 -->
      <div class="wb-cl-topcard">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span style="font-size: 13px; color: var(--wb-muted);">{{ isZh ? '当前版本：' : 'Current:' }}</span>
            <strong class="tabular-nums" style="font-size: 13.5px; color: var(--wb-text-strong);">v{{ appVersion }}</strong>
            <n-tag v-if="hasAppUpdate" size="tiny" :bordered="false" type="warning">
              {{ isZh ? `发现新版本 v${effectiveManifest.version}` : `Update v${effectiveManifest.version} available` }}
            </n-tag>
            <n-tag v-else-if="hasCliUpdate" size="tiny" :bordered="false" type="warning">
              {{ isZh ? `本机程序 v${bridgeVersion} 可升级` : `Bridge v${bridgeVersion} can update` }}
            </n-tag>
            <n-tag v-else size="tiny" :bordered="false" type="success">
              {{ isZh ? '已是最新 ✓' : 'Up to date ✓' }}
            </n-tag>
            <button
              v-if="bridgeConnected && bridgeSupportsSelfUpdate && !hasAppUpdate && !hasCliUpdate"
              type="button"
              class="wb-cl-resync-link"
              :disabled="updateApplying"
              :title="isZh ? '强制重新拉取最新安装包并热重启本机程序' : 'Re-sync latest package and hot-restart'"
              @click="emit('apply-online-update', true)"
            >
              {{ updateApplying ? (isZh ? '同步中…' : 'Syncing…') : (isZh ? '重新覆盖同步' : 'Re-sync') }}
            </button>
          </div>
          <span class="wb-muted tabular-nums" style="font-size: 11.5px;">
            <template v-if="bridgeConnected">
              {{
                isZh
                  ? `本机跟进 v${bridgeVersion ?? '?'} · ${bridgeOfflineWeb ? '离线本地模式' : '已连接'}`
                  : `Local bridge v${bridgeVersion ?? '?'} · ${bridgeOfflineWeb ? 'Offline mode' : 'Connected'}`
              }}
            </template>
            <template v-else>{{ isZh ? '纯网页本地只读模式' : 'Browser read-only mode' }}</template>
          </span>
        </div>

        <div class="wb-muted" style="font-size: 12px; line-height: 1.55;">
          <template v-if="bridgeConnected && bridgeSupportsSelfUpdate">
            {{
              isZh
                ? '已连接支持增量更新的本机服务：会自动对比变动文件，仅下载有更新的部分（纯界面或数据改动无需重启程序），异常时自动回退完整包。'
                : 'Connected with incremental updates: downloads only what changed (UI/data patches reload with no restart) and falls back to the full bundle if needed.'
            }}
          </template>
          <template v-else-if="bridgeConnected && !bridgeSupportsSelfUpdate">
            {{
              isZh
                ? `当前本机程序（v${bridgeVersion ?? '?'}）旁边未找到更新脚本（scripts/update-workbench.ps1），暂时无法弹窗一键更新。请将完整压缩包解压到同一目录后再运行（勿只单拖 exe），或从下方下载最新便携包替换。`
                : `Local bridge (v${bridgeVersion ?? '?'}) did not find scripts/update-workbench.ps1 next to the executable, so in-app updating is unavailable. Extract the full portable zip into one folder (do not move only the .exe) or download the latest bundle below.`
            }}
          </template>
          <template v-else>
            <template v-if="isZh">
              网页版刷新即更新；Windows 便携版可在弹窗内一键热更新，也可双击 <code style="color: var(--wb-text-soft);">一键更新工作台.bat</code> 升级。
            </template>
            <template v-else>
              Web users update on refresh; Windows portable users can hot-update here or run the bundled <code style="color: var(--wb-text-soft);">.bat</code> updater.
            </template>
          </template>
        </div>

        <div
          v-if="showUpdateProgress"
          class="wb-cl-progress"
          :class="{
            'is-error': Boolean(updateError),
            'is-done': !updateError && (updateStatus?.stage === 'done' || updateStatus?.stage === 'up_to_date'),
          }"
        >
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 12px;">
            <span style="display: inline-flex; align-items: center; gap: 6px; color: var(--wb-text); min-width: 0;">
              <AlertTriangle v-if="updateError" :size="14" style="color: var(--wb-danger); flex-shrink: 0;" />
              <CheckCircle2
                v-else-if="updateStatus?.stage === 'done' || updateStatus?.stage === 'up_to_date'"
                :size="14"
                style="color: var(--wb-emerald); flex-shrink: 0;"
              />
              <Loader2 v-else :size="14" class="wb-spin" style="color: var(--wb-accent); flex-shrink: 0;" />
              <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">{{ progressHeadline }}</span>
            </span>
            <span class="wb-muted tabular-nums" style="font-size: 11.5px; flex-shrink: 0;">
              {{ progressRightMeta }}
            </span>
          </div>
          <div class="wb-cl-progress-track">
            <div class="wb-cl-progress-fill" :style="{ width: `${progressPercent}%` }" />
          </div>
          <div
            v-if="updateError && bridgeConnected && bridgeSupportsSelfUpdate"
            style="display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11.5px;"
          >
            <span class="wb-muted">{{ isZh ? '原程序已受备份保护，未影响您的游戏存档。' : 'Original binary backed up; your game saves were never touched.' }}</span>
            <button
              type="button"
              class="wb-cl-resync-link"
              @click="emit('apply-online-update', !hasAppUpdate && !hasCliUpdate)"
            >
              {{ isZh ? '重试在线更新' : 'Retry Update' }}
            </button>
          </div>
        </div>

        <div class="wb-cl-actions">
          <button
            v-if="canTriggerPrimaryOnlineUpdate"
            type="button"
            class="wb-tool-btn is-primary"
            :disabled="updateApplying"
            @click="emit('apply-online-update', false)"
          >
            <Loader2 v-if="updateApplying" :size="13" class="wb-spin" />
            <Download v-else :size="13" />
            <span>{{ updateApplying ? (isZh ? '正在在线更新…' : 'Updating…') : (isZh ? '立即在线更新' : 'Update Now') }}</span>
          </button>
          <button
            type="button"
            class="wb-tool-btn"
            @click="openExternal(effectiveManifest.cnbReleaseUrl)"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" width="14" height="14" fill="currentColor" aria-hidden="true" style="flex-shrink: 0; color: var(--wb-orange);">
              <path d="M228.906 40.2412C229.882 37.5108 228.906 34.3903 226.759 32.44C219.342 26.004 200.799 12.3519 173.082 10.4016C141.852 8.06121 122.528 16.4475 112.769 22.6885C108.474 25.4189 108.279 31.4649 112.183 34.3903L191.625 96.2149C198.652 101.676 208.997 98.5553 211.729 90.169L228.711 40.2412H228.906Z" />
              <path d="M32.9381 223.564C29.6199 225.71 28.2536 229.805 29.2295 233.511C32.1573 244.432 41.3312 266.861 66.9009 287.534C92.4706 308.012 122.725 310.353 135.607 309.963C139.511 309.963 142.829 307.427 144 303.722L194.945 142.627C198.653 130.925 185.576 121.173 175.426 127.999L32.9381 223.564Z" />
              <path d="M70.2169 53.4955C67.6794 52.5203 64.9468 52.7153 62.6045 53.8855C53.2355 58.9563 29.032 74.7538 16.54 107.324C6.78054 132.288 10.0987 159.982 12.8314 173.439C13.6121 177.925 18.2967 180.46 22.5908 178.705L175.424 119.026C186.354 114.735 186.354 99.3276 175.424 95.0369L70.2169 53.4955Z" />
              <path d="M297.03 168.968C301.519 171.893 307.57 169.358 308.351 164.092C310.303 150.05 312.06 125.866 304.057 107.338C293.321 82.9591 274.974 67.7468 266.19 61.7008C263.458 59.7505 259.749 59.9456 257.212 62.2859L218.564 96.4162C212.318 102.072 212.904 112.019 219.931 116.699L297.03 168.968Z" />
              <path d="M189.089 299.428C188.699 303.914 192.603 307.814 197.092 307.229C211.731 305.669 241.79 299.818 264.237 278.365C286.098 257.496 293.32 232.728 295.272 222.781C295.858 220.051 295.272 217.32 293.515 215.175L225.98 131.897C218.758 122.925 204.119 127.411 203.143 138.918L189.089 299.233V299.428Z" />
            </svg>
            <span>{{ isZh ? 'CNB 国内下载' : 'CNB Mirror' }}</span>
          </button>
          <button
            type="button"
            class="wb-tool-btn"
            @click="openExternal('https://github.com/dev-null-sec/palpagos-atlas')"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true" style="flex-shrink: 0; color: var(--wb-text);">
              <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.11.78-.25.78-.55 0-.27-.01-1.17-.02-2.12-3.2.69-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.23-1.28-5.23-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a10.98 10.98 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.14 0 1.55-.01 2.8-.01 3.18 0 .31.21.67.79.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
            </svg>
            <span>{{ isZh ? 'GitHub 仓库' : 'GitHub Repo' }}</span>
          </button>
          <button
            type="button"
            class="wb-tool-btn"
            @click="openExternal(effectiveManifest.githubReleaseUrl)"
          >
            <ExternalLink :size="13" style="color: var(--wb-muted);" />
            <span>Releases</span>
          </button>
          <button
            type="button"
            class="wb-tool-btn"
            :disabled="checking"
            @click="emit('check-update')"
          >
            <RefreshCw :size="13" :class="{ 'wb-spin': checking }" style="color: var(--wb-accent);" />
            <span>{{ checking ? (isZh ? '检查中…' : 'Checking…') : (isZh ? '检查更新' : 'Check Updates') }}</span>
          </button>
        </div>
      </div>

      <div class="wb-cl-scroll-body">
        <!-- 本版主要更新说明 -->
        <div>
        <div class="wb-cl-section-head">
          <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
            <span
              class="tabular-nums"
              style="padding: 2px 7px; border-radius: var(--wb-r-sm); font-size: 11.5px; font-weight: 600; background: var(--wb-gold-bg); color: var(--wb-gold-soft); border: 1px solid var(--wb-gold-border); flex-shrink: 0;"
            >
              v{{ effectiveManifest.version }}
            </span>
            <strong style="font-size: 13.5px; color: var(--wb-text-strong);">{{ effectiveManifest.title }}</strong>
          </div>
          <span class="wb-muted tabular-nums" style="font-size: 12px; flex-shrink: 0;">
            {{ effectiveManifest.releasedAt }}
          </span>
        </div>

        <div class="wb-cl-notes-card">
          <ul class="wb-cl-list">
            <li v-for="(item, idx) in formattedHighlights" :key="idx">
              <span v-if="item.lead" class="wb-cl-lead">{{ item.lead }}</span>
              <span
                v-for="(seg, segIdx) in item.segments"
                :key="`${idx}-${segIdx}`"
                :class="seg.kind === 'accent' ? 'wb-cl-accent' : ''"
              >{{ seg.text }}</span>
            </li>
          </ul>
        </div>
      </div>

      <!-- 历史版本更新记录 -->
      <div>
        <div style="font-size: 12px; font-weight: 600; color: var(--wb-muted); margin-bottom: 8px;">
          {{ isZh ? '历史版本更新记录' : 'Version History' }}
        </div>
        <div class="wb-cl-history">
          <div
            v-for="entry in effectiveManifest.history"
            :key="entry.version"
            class="wb-cl-history-item"
          >
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <span class="tabular-nums" style="font-size: 12px; font-weight: 600; color: var(--wb-accent);">
                  v{{ entry.version }}
                </span>
                <strong style="font-size: 13px; color: var(--wb-text);">{{ entry.title }}</strong>
              </div>
              <span class="wb-muted tabular-nums" style="font-size: 11.5px;">{{ entry.date }}</span>
            </div>
            <div class="wb-muted" style="font-size: 12px; line-height: 1.55; margin-top: 5px;">
              {{ entry.summary }}
            </div>
          </div>
        </div>
      </div>
      </div>

      <!-- 底部固定操作栏 -->
      <div class="wb-cl-footer">
        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
          <button
            type="button"
            class="wb-tool-btn"
            style="height: 28px; font-size: 12px;"
            @click="emit('export-diagnostic')"
          >
            <Download :size="12" style="color: var(--wb-accent);" />
            <span>{{ isZh ? '导出排查日志' : 'Export Diagnostic Log' }}</span>
          </button>
          <button
            type="button"
            class="wb-tool-btn"
            style="height: 28px; font-size: 12px; border-color: transparent; background: transparent;"
            @click="openExternal('https://github.com/dev-null-sec/palpagos-atlas/issues/new/choose')"
          >
            <AlertTriangle :size="12" style="color: var(--wb-muted);" />
            <span>{{ isZh ? '反馈 Bug' : 'Report Issue' }}</span>
          </button>
        </div>

        <button
          type="button"
          class="wb-tool-btn is-gold"
          style="padding: 0 18px;"
          :disabled="updateApplying"
          @click="emit('update:show', false)"
        >
          {{ isZh ? '知道了' : 'Close' }}
        </button>
      </div>
    </div>
  </n-modal>
</template>
