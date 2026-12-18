<script setup lang="ts">
import { computed } from 'vue';
import { NButton, NModal, NTag } from 'naive-ui';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  History,
  RefreshCw,
  Sparkles,
  Terminal,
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
  updateSourceLabel: string;
}>();

const emit = defineEmits<{
  (e: 'update:show', value: boolean): void;
  (e: 'check-update'): void;
}>();

const effectiveManifest = computed<VersionManifest>(() => {
  if (props.manifest) return props.manifest;
  return {
    version: props.appVersion,
    tag: `v${props.appVersion}`,
    releasedAt: '2026-12-18',
    minCliVersion: props.appVersion,
    title: `《帕洛斯图志》v${props.appVersion}`,
    highlights: [
      '全本地只读解析幻兽帕鲁 1.0/1.1 存档，支持网页拖档与 Windows 本机自动跟进。',
      '支持多人联机按玩家与公会隔离视角、Mod 存档安全兼容、据点产能估算与 8K 全岛/世界树互动地图。',
    ],
    githubReleaseUrl: 'https://github.com/dev-null-sec/palpagos-atlas/releases',
    cnbReleaseUrl: 'https://cnb.cool/dev-null-sec/palpagos-atlas/-/releases',
    githubZipUrl: 'https://github.com/dev-null-sec/palpagos-atlas/releases/latest',
    cnbZipUrl: 'https://cnb.cool/dev-null-sec/palpagos-atlas/-/releases',
    history: [
      {
        version: props.appVersion,
        date: '2026-12-18',
        title: '正式版首发',
        summary: '适配幻兽帕鲁 1.1，支持联机公会隔离、Mod 安全兼容与 Windows 便携版离线直开。',
      },
    ],
  };
});

function openExternal(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer');
}
</script>

<template>
  <n-modal
    :show="show"
    preset="card"
    style="width: min(760px, 94vw); background: #0e1619; border: 1px solid rgba(148,179,174,0.24);"
    :bordered="false"
    @update:show="emit('update:show', $event)"
  >
    <template #header>
      <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
        <History :size="18" style="color: var(--wb-accent);" />
        <span style="font-weight: 700; font-size: 16px; color: #f0f6f5;">更新日志与版本检查</span>
        <n-tag size="small" :bordered="false" type="info">v{{ appVersion }}</n-tag>
        <n-tag
          v-if="hasAppUpdate"
          size="small"
          :bordered="false"
          type="warning"
        >
          发现新版本 v{{ effectiveManifest.version }}
        </n-tag>
        <n-tag
          v-else-if="hasCliUpdate"
          size="small"
          :bordered="false"
          type="warning"
        >
          本机程序可升级至 v{{ effectiveManifest.version }}
        </n-tag>
        <n-tag v-else size="small" :bordered="false" type="success">
          已是最新
        </n-tag>
      </div>
    </template>

    <div style="display: flex; flex-direction: column; gap: 16px; max-height: 74vh; overflow-y: auto; padding-right: 4px;">
      <!-- 当前运行环境与版本状态 -->
      <div
        style="display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px;"
      >
        <div style="padding: 11px 13px; border-radius: 10px; background: #141f22; border: 1px solid rgba(148,179,174,0.16);">
          <div class="wb-muted" style="font-size: 11.5px;">当前界面版本</div>
          <div style="display: flex; align-items: baseline; gap: 6px; margin-top: 4px;">
            <strong class="tabular-nums" style="font-size: 17px; color: #f4f7f5;">v{{ appVersion }}</strong>
            <span class="wb-muted" style="font-size: 11.5px;">{{ bridgeOfflineWeb ? '本机离线界面' : '在线网页版' }}</span>
          </div>
        </div>

        <div style="padding: 11px 13px; border-radius: 10px; background: #141f22; border: 1px solid rgba(148,179,174,0.16);">
          <div class="wb-muted" style="font-size: 11.5px;">本机自动跟进程序</div>
          <div style="display: flex; align-items: baseline; gap: 6px; margin-top: 4px;">
            <strong class="tabular-nums" style="font-size: 17px; color: #f4f7f5;">
              {{ bridgeConnected ? `v${bridgeVersion ?? '?'}` : '未启动' }}
            </strong>
            <span class="wb-muted" style="font-size: 11.5px;">
              {{ bridgeConnected ? '已连接 127.0.0.1' : '可直接网页拖档' }}
            </span>
          </div>
        </div>

        <div style="padding: 11px 13px; border-radius: 10px; background: #141f22; border: 1px solid rgba(148,179,174,0.16);">
          <div class="wb-muted" style="font-size: 11.5px;">远端最新版本</div>
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-top: 4px;">
            <div>
              <strong class="tabular-nums" style="font-size: 17px; color: var(--wb-accent);">
                v{{ effectiveManifest.version }}
              </strong>
              <span class="wb-muted" style="font-size: 11px; margin-left: 6px;">{{ effectiveManifest.releasedAt }}</span>
            </div>
            <n-button size="tiny" quaternary :loading="checking" @click="emit('check-update')">
              <template #icon><RefreshCw :size="12" /></template>
              刷新
            </n-button>
          </div>
        </div>
      </div>

      <!-- 下载与升级通道 -->
      <div
        style="padding: 13px 15px; border-radius: 11px; background: linear-gradient(135deg, rgba(45,212,191,0.09), rgba(234,182,77,0.06)); border: 1px solid rgba(45,212,191,0.28); display: flex; flex-direction: column; gap: 10px;"
      >
        <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px;">
          <div style="display: flex; align-items: center; gap: 8px;">
            <Download :size="15" style="color: var(--wb-gold);" />
            <strong style="font-size: 13.5px; color: #f0f6f5;">Windows 便携版下载与一键更新</strong>
          </div>
          <span class="wb-muted" style="font-size: 11.5px;">检查源：{{ updateSourceLabel }}</span>
        </div>

        <div class="wb-muted" style="font-size: 12px; line-height: 1.6; color: #cbd5e1;">
          • <strong>网页版玩家：</strong>刷新浏览器页面即可自动获取最新版本。<br />
          • <strong>Windows 便携版玩家：</strong>直接双击解压目录里的 <code>一键更新工作台.bat</code>，脚本会优先走 <strong>CNB 国内高速镜像</strong>自动核验并原地升级程序与离线界面；也可下方手动下载最新整合包覆盖。
        </div>

        <div style="display: flex; flex-wrap: wrap; gap: 8px;">
          <n-button size="small" type="primary" @click="openExternal(effectiveManifest.cnbReleaseUrl)">
            <template #icon><Download :size="14" /></template>
            CNB 国内高速下载
          </n-button>
          <n-button size="small" secondary type="info" @click="openExternal(effectiveManifest.githubReleaseUrl)">
            <template #icon><ExternalLink :size="14" /></template>
            GitHub Releases 下载
          </n-button>
          <n-button
            size="small"
            quaternary
            @click="openExternal('https://github.com/dev-null-sec/palpagos-atlas/issues')"
          >
            <template #icon><Terminal :size="14" /></template>
            反馈问题 / 提建议
          </n-button>
        </div>
      </div>

      <!-- 本版主要内容 -->
      <div style="padding: 13px 15px; border-radius: 11px; background: #131d20; border: 1px solid rgba(148,179,174,0.16);">
        <div style="display: flex; align-items: center; gap: 7px; margin-bottom: 10px;">
          <Sparkles :size="15" style="color: var(--wb-accent);" />
          <strong style="font-size: 14px; color: #f0f6f5;">{{ effectiveManifest.title }}</strong>
        </div>
        <div style="display: flex; flex-direction: column; gap: 7px;">
          <div
            v-for="(item, idx) in effectiveManifest.highlights"
            :key="idx"
            style="display: flex; align-items: flex-start; gap: 8px; font-size: 12.5px; line-height: 1.6; color: #d5e2df;"
          >
            <CheckCircle2 :size="14" style="color: var(--wb-emerald); margin-top: 3px; flex-shrink: 0;" />
            <span>{{ item }}</span>
          </div>
        </div>
      </div>

      <!-- 历史版本时间轴 -->
      <div>
        <div style="font-size: 12px; font-weight: 600; color: var(--wb-muted); margin-bottom: 8px; letter-spacing: 0.04em;">
          版本历史
        </div>
        <div style="display: flex; flex-direction: column; gap: 8px;">
          <div
            v-for="entry in effectiveManifest.history"
            :key="entry.version"
            style="padding: 11px 13px; border-radius: 10px; background: #131d20; border: 1px solid rgba(148,179,174,0.14);"
          >
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <n-tag size="tiny" :bordered="false" type="info">v{{ entry.version }}</n-tag>
                <strong style="font-size: 13px; color: #f0f6f5;">{{ entry.title }}</strong>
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
  </n-modal>
</template>
