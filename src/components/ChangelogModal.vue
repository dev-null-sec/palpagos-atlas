<script setup lang="ts">
import { computed } from 'vue';
import { NModal, NTag } from 'naive-ui';
import {
  AlertTriangle,
  Download,
  ExternalLink,
  RefreshCw,
} from 'lucide-vue-next';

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
  bridgeConnected: boolean;
  bridgeVersion: string | null;
  bridgeOfflineWeb: boolean;
  manifest: VersionManifest | null;
  checking: boolean;
  hasAppUpdate: boolean;
  hasCliUpdate: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:show', value: boolean): void;
  (e: 'check-update'): void;
  (e: 'export-diagnostic'): void;
}>();

const effectiveManifest = computed<VersionManifest>(() => {
  if (props.manifest) return props.manifest;
  return {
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
  const colonIdx = raw.indexOf('：');
  const lead = colonIdx > 0 && colonIdx <= 24 ? raw.slice(0, colonIdx + 1) : '';
  const body = lead ? raw.slice(colonIdx + 1) : raw;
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
    :show="show"
    preset="card"
    style="width: min(680px, 94vw); background: #0e1619; border: 1px solid rgba(148,179,174,0.24);"
    :bordered="false"
    @update:show="emit('update:show', $event)"
  >
    <template #header>
      <span style="font-weight: 700; font-size: 16px; color: #f2f8f6; letter-spacing: -0.01em;">
        版本公告与在线更新 · v{{ appVersion }}
      </span>
    </template>

    <div style="display: flex; flex-direction: column; gap: 15px;">
      <!-- 顶部一体状态与下载通道卡 -->
      <div class="wb-cl-topcard">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span style="font-size: 13px; color: var(--wb-muted);">当前版本：</span>
            <strong class="tabular-nums" style="font-size: 13.5px; color: #f2f8f6;">v{{ appVersion }}</strong>
            <n-tag v-if="hasAppUpdate" size="tiny" :bordered="false" type="warning">
              发现新版本 v{{ effectiveManifest.version }}
            </n-tag>
            <n-tag v-else-if="hasCliUpdate" size="tiny" :bordered="false" type="warning">
              本机程序 v{{ bridgeVersion }} 可升级
            </n-tag>
            <n-tag v-else size="tiny" :bordered="false" type="success">
              已是最新 ✓
            </n-tag>
          </div>
          <span class="wb-muted tabular-nums" style="font-size: 11.5px;">
            <template v-if="bridgeConnected">
              本机跟进 v{{ bridgeVersion ?? '?' }} · {{ bridgeOfflineWeb ? '离线本地模式' : '已连接' }}
            </template>
            <template v-else>纯网页本地只读模式</template>
          </span>
        </div>

        <div class="wb-muted" style="font-size: 12px; line-height: 1.55;">
          网页版刷新即更新；Windows 便携版支持双击目录内 <code style="color: #cbd5e1;">一键更新工作台.bat</code>，自动走 CNB 国内镜像校验并原地升级。
        </div>

        <div class="wb-cl-actions">
          <button
            type="button"
            class="wb-tool-btn"
            @click="openExternal(effectiveManifest.cnbReleaseUrl)"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" width="14" height="14" fill="none" aria-hidden="true" style="flex-shrink: 0;">
              <path d="M228.906 40.2412C229.882 37.5108 228.906 34.3903 226.759 32.44C219.342 26.004 200.799 12.3519 173.082 10.4016C141.852 8.06121 122.528 16.4475 112.769 22.6885C108.474 25.4189 108.279 31.4649 112.183 34.3903L191.625 96.2149C198.652 101.676 208.997 98.5553 211.729 90.169L228.711 40.2412H228.906Z" fill="#FF6200" />
              <path d="M32.9381 223.564C29.6199 225.71 28.2536 229.805 29.2295 233.511C32.1573 244.432 41.3312 266.861 66.9009 287.534C92.4706 308.012 122.725 310.353 135.607 309.963C139.511 309.963 142.829 307.427 144 303.722L194.945 142.627C198.653 130.925 185.576 121.173 175.426 127.999L32.9381 223.564Z" fill="#FF6200" />
              <path d="M70.2169 53.4955C67.6794 52.5203 64.9468 52.7153 62.6045 53.8855C53.2355 58.9563 29.032 74.7538 16.54 107.324C6.78054 132.288 10.0987 159.982 12.8314 173.439C13.6121 177.925 18.2967 180.46 22.5908 178.705L175.424 119.026C186.354 114.735 186.354 99.3276 175.424 95.0369L70.2169 53.4955Z" fill="#FF6200" />
              <path d="M297.03 168.968C301.519 171.893 307.57 169.358 308.351 164.092C310.303 150.05 312.06 125.866 304.057 107.338C293.321 82.9591 274.974 67.7468 266.19 61.7008C263.458 59.7505 259.749 59.9456 257.212 62.2859L218.564 96.4162C212.318 102.072 212.904 112.019 219.931 116.699L297.03 168.968Z" fill="#FF6200" />
              <path d="M189.089 299.428C188.699 303.914 192.603 307.814 197.092 307.229C211.731 305.669 241.79 299.818 264.237 278.365C286.098 257.496 293.32 232.728 295.272 222.781C295.858 220.051 295.272 217.32 293.515 215.175L225.98 131.897C218.758 122.925 204.119 127.411 203.143 138.918L189.089 299.233V299.428Z" fill="#FF6200" />
            </svg>
            <span>CNB 国内下载</span>
          </button>
          <button
            type="button"
            class="wb-tool-btn"
            @click="openExternal('https://github.com/dev-null-sec/palpagos-atlas')"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true" style="flex-shrink: 0; color: #e2edea;">
              <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.11.78-.25.78-.55 0-.27-.01-1.17-.02-2.12-3.2.69-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.23-1.28-5.23-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.17 1.18a10.98 10.98 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.62 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.14 0 1.55-.01 2.8-.01 3.18 0 .31.21.67.79.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
            </svg>
            <span>GitHub 仓库</span>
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
            <RefreshCw :size="13" style="color: var(--wb-accent);" />
            <span>{{ checking ? '检查中…' : '检查更新' }}</span>
          </button>
        </div>
      </div>

      <!-- 本版主要更新说明 -->
      <div>
        <div class="wb-cl-section-head">
          <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
            <span
              class="tabular-nums"
              style="padding: 2px 7px; border-radius: 6px; font-size: 11.5px; font-weight: 600; background: rgba(234,182,77,0.14); color: #f3c86b; border: 1px solid rgba(234,182,77,0.28); flex-shrink: 0;"
            >
              v{{ effectiveManifest.version }}
            </span>
            <strong style="font-size: 13.5px; color: #f2f8f6;">{{ effectiveManifest.title }}</strong>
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
          历史版本更新记录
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
                <strong style="font-size: 13px; color: #ebf4f2;">{{ entry.title }}</strong>
              </div>
              <span class="wb-muted tabular-nums" style="font-size: 11.5px;">{{ entry.date }}</span>
            </div>
            <div class="wb-muted" style="font-size: 12px; line-height: 1.55; margin-top: 5px;">
              {{ entry.summary }}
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
            <span>导出排查日志</span>
          </button>
          <button
            type="button"
            class="wb-tool-btn"
            style="height: 28px; font-size: 12px; border-color: transparent; background: transparent;"
            @click="openExternal('https://github.com/dev-null-sec/palpagos-atlas/issues/new/choose')"
          >
            <AlertTriangle :size="12" style="color: var(--wb-muted);" />
            <span>反馈 Bug</span>
          </button>
        </div>

        <button
          type="button"
          class="wb-tool-btn is-gold"
          style="padding: 0 18px;"
          @click="emit('update:show', false)"
        >
          知道了
        </button>
      </div>
    </div>
  </n-modal>
</template>
