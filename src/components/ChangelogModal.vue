<script setup lang="ts">
import { computed } from 'vue';
import { NModal, NTag } from 'naive-ui';
import {
  AlertTriangle,
  Download,
  ExternalLink,
  GitBranch,
  RefreshCw,
  Zap,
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
            <Zap :size="13" style="color: var(--wb-gold);" />
            <span>CNB 国内下载</span>
          </button>
          <button
            type="button"
            class="wb-tool-btn"
            @click="openExternal('https://github.com/dev-null-sec/palpagos-atlas')"
          >
            <GitBranch :size="13" style="color: var(--wb-muted);" />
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
