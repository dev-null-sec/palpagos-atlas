<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NInput, NModal, NTag } from 'naive-ui';
import {
  AlertTriangle,
  CheckCircle2,
  FolderOpen,
  FolderSearch,
  HardDrive,
  Loader2,
  RefreshCw,
  Server,
} from 'lucide-vue-next';
import {
  fetchBridgeSaveRoot,
  LocalBridgeError,
  pickBridgeSaveRoot,
  setBridgeSaveRoot,
  type LocalBridgeSaveRootCandidate,
  type LocalBridgeSaveRootInfo,
  type LocalBridgeWorldSummary,
  type SaveRootSource,
} from '@/services/local-bridge-client';

const props = defineProps<{
  show: boolean;
  lang: 'zh' | 'en';
  bridgeConnected: boolean;
  bridgeVersion: string | null;
  bridgeSupportsSaveRootConfig: boolean;
  initialInfo: LocalBridgeSaveRootInfo | null;
}>();

const emit = defineEmits<{
  (e: 'update:show', value: boolean): void;
  (
    e: 'applied',
    payload: {
      displayPath: string;
      source: SaveRootSource;
      worldCount: number;
      defaultWorldId: string | null;
      worlds: LocalBridgeWorldSummary[];
    }
  ): void;
}>();

const isZh = computed(() => props.lang !== 'en');
const pathInput = ref('');
const loadingInfo = ref(false);
const applying = ref(false);
const picking = ref(false);
const switchingCandidateId = ref<string | null>(null);
const info = ref<LocalBridgeSaveRootInfo | null>(props.initialInfo);
const errorCode = ref<string | null>(null);
const errorDetail = ref<string | null>(null);
const rejectedDisplayPath = ref<string | null>(null);

const busy = computed(() => applying.value || picking.value || switchingCandidateId.value !== null);

function formatSourceLabel(source: SaveRootSource | undefined): string {
  switch (source) {
    case 'singleplayer':
      return isZh.value ? 'Steam 单机默认' : 'Steam Solo Default';
    case 'pal_server':
      return isZh.value ? 'PalServer 开服目录' : 'PalServer Dedicated';
    case 'saved_config':
      return isZh.value ? '已记住的目录' : 'Remembered Folder';
    case 'custom':
      return isZh.value ? '自定义监听目录' : 'Custom Watched Folder';
    case 'env':
      return isZh.value ? '环境变量指定' : 'Env Variable';
    default:
      return isZh.value ? '未挂载' : 'Unmounted';
  }
}

function localizeError(code: string | null, fallbackMsg: string | null): string {
  if (!code) return fallbackMsg ?? (isZh.value ? '设置存档目录失败，请重试。' : 'Failed to update save folder.');
  if (isZh.value) {
    switch (code) {
      case 'EMPTY_PATH':
        return '请先输入或粘贴包含 Level.sav 的存档文件夹路径。';
      case 'UNSAFE_ROOT_PATH':
        return '不要直接填写整个盘符或系统根目录（如 C:\\ 或 C:\\Windows），请具体到 PalServer、SaveGames\\0 或世界文件夹。';
      case 'PATH_NOT_FOUND':
        return '当前电脑上找不到该路径。请检查拼写，或确认服务器存档就在本机 / 已挂载到本地盘符（远程云服务器请直接在云主机桌面运行，或通过共享/同步盘映射到本地）。';
      case 'NOT_A_DIRECTORY':
        return '所填路径是普通文件而非文件夹，请粘贴包含 Level.sav 的世界文件夹或 SaveGames\\0 目录。';
      case 'NO_WORLDS_IN_DIR':
        return '已找到该文件夹，但里面没有扫描到 Level.sav 世界存档（已保留原可用目录）。请再往里进到 SaveGames\\0 或直接含 Level.sav 的具体世界文件夹。';
      case 'CANDIDATE_NOT_FOUND':
        return '该候选目录已失效，请点击刷新探测或手动粘贴路径。';
      case 'PICKER_BUSY':
        return '系统文件夹选择窗口已经打开，请先切换过去完成选择或取消。';
      case 'PICKER_FAILED':
        return fallbackMsg || '无法弹出系统文件夹选择窗口，请直接把路径粘贴到上方输入框。';
      default:
        return fallbackMsg || '设置存档目录失败，请确认本机伴侣服务仍在运行。';
    }
  }
  switch (code) {
    case 'EMPTY_PATH':
      return 'Enter or paste a save folder path containing Level.sav.';
    case 'UNSAFE_ROOT_PATH':
      return 'Drive roots and system folders (e.g. C:\\ or C:\\Windows) are blocked. Point to PalServer, SaveGames\\0, or a specific world folder.';
    case 'PATH_NOT_FOUND':
      return 'Path not found on this machine. Check the path or make sure the server folder is local or mounted (for remote cloud VPS servers, run the portable app on the server desktop or sync/mount the folder locally).';
    case 'NOT_A_DIRECTORY':
      return 'That path points to a regular file instead of a folder. Select your world folder or SaveGames\\0.';
    case 'NO_WORLDS_IN_DIR':
      return 'Folder exists, but no Level.sav was found inside (previous working folder was kept). Point deeper to SaveGames\\0 or the specific world folder containing Level.sav.';
    case 'CANDIDATE_NOT_FOUND':
      return 'That detected folder is no longer available. Refresh detection or paste a path manually.';
    case 'PICKER_BUSY':
      return 'The native folder picker is already open. Switch to it to pick or cancel.';
    case 'PICKER_FAILED':
      return 'Could not open the system folder picker. Paste the folder path directly above.';
    default:
      return 'Failed to update save folder. Ensure the local bridge is still running.';
  }
}

const displayedError = computed(() => {
  if (!errorCode.value && !errorDetail.value) return null;
  return localizeError(errorCode.value, errorDetail.value);
});

function clearError() {
  errorCode.value = null;
  errorDetail.value = null;
  rejectedDisplayPath.value = null;
}

let infoReqSeq = 0;

async function refreshSaveRootInfo() {
  if (!props.bridgeConnected || !props.bridgeSupportsSaveRootConfig) return;
  const seq = ++infoReqSeq;
  loadingInfo.value = true;
  try {
    const res = await fetchBridgeSaveRoot();
    if (seq === infoReqSeq && props.bridgeConnected) {
      info.value = res;
    }
  } catch {
    // 保留已有状态
  } finally {
    if (seq === infoReqSeq) {
      loadingInfo.value = false;
    }
  }
}

watch(
  () => props.initialInfo,
  (next) => {
    if (next) {
      infoReqSeq++;
      info.value = next;
    }
  }
);

watch(
  () => props.show,
  (open) => {
    if (open) {
      clearError();
      void refreshSaveRootInfo();
    } else {
      infoReqSeq++;
    }
  }
);

async function submitManualPath() {
  if (busy.value || !props.bridgeConnected) return;
  clearError();
  const trimmed = pathInput.value.trim();
  if (!trimmed) {
    errorCode.value = 'EMPTY_PATH';
    return;
  }
  applying.value = true;
  try {
    const res = await setBridgeSaveRoot({ path: trimmed });
    if (res.applied && props.show && props.bridgeConnected) {
      pathInput.value = '';
      emit('applied', {
        displayPath: res.displayPath,
        source: res.source,
        worldCount: res.worldCount,
        defaultWorldId: res.defaultWorldId,
        worlds: res.worlds,
      });
      void refreshSaveRootInfo();
    }
  } catch (err) {
    if (!props.show) return;
    if (err instanceof LocalBridgeError) {
      errorCode.value = err.code;
      errorDetail.value = err.message;
    } else {
      errorCode.value = 'UNKNOWN';
      errorDetail.value = isZh.value
        ? '无法连接本机伴侣服务，请确认程序仍在运行后重试。'
        : 'Cannot reach local bridge service—check that it is still running.';
    }
  } finally {
    applying.value = false;
  }
}

async function triggerBrowseFolder() {
  if (busy.value || !props.bridgeConnected) return;
  clearError();
  picking.value = true;
  try {
    const res = await pickBridgeSaveRoot();
    if (res.cancelled || !props.show || !props.bridgeConnected) return;
    if (res.applied && res.worlds && res.displayPath && res.source) {
      pathInput.value = '';
      emit('applied', {
        displayPath: res.displayPath,
        source: res.source,
        worldCount: res.worldCount ?? res.worlds.length,
        defaultWorldId: res.defaultWorldId ?? null,
        worlds: res.worlds,
      });
      void refreshSaveRootInfo();
    } else if (res.error) {
      errorCode.value = res.error;
      errorDetail.value = res.message ?? null;
      rejectedDisplayPath.value = res.displayPath ?? null;
    }
  } catch (err) {
    if (!props.show) return;
    if (err instanceof LocalBridgeError) {
      errorCode.value = err.code;
      errorDetail.value = err.message;
    } else {
      errorCode.value = 'PICKER_FAILED';
      errorDetail.value = isZh.value
        ? '调用文件夹选择窗口失败或连接已断开，请重试或直接粘贴目录路径。'
        : 'Folder picker failed or bridge disconnected—retry or paste the path directly.';
    }
  } finally {
    picking.value = false;
  }
}

async function switchToCandidate(cand: LocalBridgeSaveRootCandidate) {
  if (busy.value || cand.isCurrent || !props.bridgeConnected) return;
  clearError();
  switchingCandidateId.value = cand.id;
  try {
    const res = await setBridgeSaveRoot({ candidateId: cand.id });
    if (res.applied && props.show && props.bridgeConnected) {
      emit('applied', {
        displayPath: res.displayPath,
        source: res.source,
        worldCount: res.worldCount,
        defaultWorldId: res.defaultWorldId,
        worlds: res.worlds,
      });
      void refreshSaveRootInfo();
    }
  } catch (err) {
    if (!props.show) return;
    if (err instanceof LocalBridgeError) {
      errorCode.value = err.code;
      errorDetail.value = err.message;
    } else {
      errorCode.value = 'UNKNOWN';
      errorDetail.value = isZh.value
        ? '切换目录失败，请确认本机伴侣仍在运行。'
        : 'Failed to switch folder—check that the local bridge is running.';
    }
  } finally {
    switchingCandidateId.value = null;
  }
}
</script>

<template>
  <n-modal
    v-if="show"
    :show="show"
    preset="card"
    transform-origin="center"
    :mask-closable="!applying && !switchingCandidateId"
    :close-on-esc="!applying && !switchingCandidateId"
    :closable="!applying && !switchingCandidateId"
    style="width: min(630px, 94vw); background: var(--wb-surface); border: 1px solid var(--wb-border-strong);"
    :bordered="false"
    @update:show="emit('update:show', $event)"
  >
    <template #header>
      <div style="display: flex; align-items: center; gap: 8px;">
        <FolderSearch :size="17" style="color: var(--wb-accent); flex-shrink: 0;" />
        <span style="font-weight: 700; font-size: 16px; color: var(--wb-text-strong); letter-spacing: -0.01em;">
          {{ isZh ? '本机存档目录与自动跟进' : 'Local Save Folder & Live Sync' }}
        </span>
      </div>
    </template>

    <div class="wb-sr-body">
      <!-- 1. 当前挂载状态卡 -->
      <div class="wb-sr-card">
        <div class="wb-sr-card-head">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span class="wb-sr-dot" :class="(info?.worldCount ?? 0) > 0 ? 'is-ok' : 'is-warn'" />
            <strong style="font-size: 13.5px; color: var(--wb-text-strong);">
              {{
                (info?.worldCount ?? 0) > 0
                  ? (isZh ? `已挂载 · 发现 ${info?.worldCount} 个世界` : `Mounted · ${info?.worldCount} world(s)`)
                  : (isZh ? '尚未定位到有效世界存档' : 'No Valid Save Folder Mounted')
              }}
            </strong>
            <n-tag
              v-if="info?.mounted"
              size="tiny"
              :bordered="false"
              :type="(info?.worldCount ?? 0) > 0 ? 'success' : 'warning'"
            >
              {{ formatSourceLabel(info?.source) }}
            </n-tag>
          </div>
          <button
            type="button"
            class="wb-sr-mini-btn"
            :disabled="loadingInfo || busy"
            :title="isZh ? '重新探测本机存档目录' : 'Re-scan local save folders'"
            @click="refreshSaveRootInfo"
          >
            <RefreshCw :size="12" :class="{ 'wb-spin': loadingInfo }" />
            <span>{{ isZh ? '重新探测' : 'Rescan' }}</span>
          </button>
        </div>

        <div v-if="info?.displayPath" class="wb-sr-path-pill">
          <code>{{ info.displayPath }}</code>
        </div>
        <div class="wb-muted" style="font-size: 12px; line-height: 1.55;">
          {{
            (info?.worldCount ?? 0) > 0
              ? (isZh
                  ? '本机程序会持续只读监听该目录：游戏或服务器每次存盘后，工作台约 4 秒内自动刷新最新数据。'
                  : 'The local bridge watches this folder in read-only mode and refreshes automatically within ~4s whenever the game or server saves.')
              : (isZh
                  ? '把你的单机或开服（PalServer）存档目录粘贴到下方，或点击「浏览文件夹」，生效后就会持久记住并持续自动更新。'
                  : 'Paste your solo or PalServer save path below—or click Browse Folder—to remember it and start live auto-sync.')
          }}
        </div>
      </div>

      <!-- 本机伴侣断连提示（优先于旧版降级提示，防止断连误报旧版 v?） -->
      <div v-if="!bridgeConnected" class="wb-sr-error">
        <AlertTriangle :size="15" style="flex-shrink: 0; margin-top: 2px;" />
        <div>
          {{
            isZh
              ? '当前未连接到本机伴侣程序（palpagos-atlas.exe）。请先启动本机伴侣后再切换监听目录，或直接将存档文件夹拖进网页只读解析。'
              : 'Disconnected from the local bridge (palpagos-atlas.exe). Restart the local bridge to configure folders, or drag your save folder straight into the page.'
          }}
        </div>
      </div>

      <!-- 旧版伴侣降级提示 -->
      <div v-else-if="!bridgeSupportsSaveRootConfig" class="wb-sr-error">
        <AlertTriangle :size="15" style="flex-shrink: 0; margin-top: 2px;" />
        <div>
          {{
            isZh
              ? `当前连接的本机程序（v${bridgeVersion ?? '?'}）版本较早，暂不支持在网页内切换监听目录。请先在右上角「版本公告」中一键更新至最新版。`
              : `Your running local bridge (v${bridgeVersion ?? '?'}) is older and does not support in-app folder switching yet. Update via the Changelog dialog first.`
          }}
        </div>
      </div>

      <!-- 2. 手动填入地址框 + 现代浏览文件夹 -->
      <div v-else class="wb-sr-card">
        <div style="font-size: 13px; font-weight: 600; color: var(--wb-text);">
          {{ isZh ? '手动填入 / 粘贴存档目录地址' : 'Enter or Paste Save Folder Path' }}
        </div>
        <div class="wb-sr-input-row">
          <n-input
            v-model:value="pathInput"
            size="medium"
            clearable
            :disabled="busy"
            :placeholder="
              isZh
                ? '例如 D:\\PalServer\\Pal\\Saved\\SaveGames\\0（可直接粘贴含 Level.sav 的目录）'
                : 'e.g. D:\\PalServer\\Pal\\Saved\\SaveGames\\0 (or a folder containing Level.sav)'
            "
            @keydown.enter.prevent="submitManualPath"
            @input="clearError"
          />
        </div>

        <div class="wb-sr-actions">
          <button
            type="button"
            class="wb-sr-btn is-primary"
            :disabled="busy || !pathInput.trim()"
            @click="submitManualPath"
          >
            <Loader2 v-if="applying" :size="14" class="wb-spin" />
            <CheckCircle2 v-else :size="14" />
            <span>{{ applying ? (isZh ? '校验并挂载中…' : 'Validating…') : (isZh ? '应用并开启自动跟进' : 'Apply & Start Live Sync') }}</span>
          </button>

          <button
            v-if="info?.canBrowseFolder ?? true"
            type="button"
            class="wb-sr-btn"
            :disabled="busy"
            @click="triggerBrowseFolder"
          >
            <Loader2 v-if="picking" :size="14" class="wb-spin" />
            <FolderOpen v-else :size="14" />
            <span>{{ picking ? (isZh ? '等待文件夹窗口…' : 'Waiting for picker…') : (isZh ? '浏览文件夹…' : 'Browse Folder…') }}</span>
          </button>
        </div>

        <!-- 实时诊断反馈 -->
        <div v-if="displayedError" class="wb-sr-error">
          <AlertTriangle :size="15" style="flex-shrink: 0; margin-top: 2px;" />
          <div style="display: flex; flex-direction: column; gap: 4px; min-width: 0;">
            <div>{{ displayedError }}</div>
            <code v-if="rejectedDisplayPath" class="wb-sr-error-path">{{ rejectedDisplayPath }}</code>
          </div>
        </div>

        <div class="wb-sr-hints">
          <template v-if="isZh">
            <span>常用示例：</span>
            <code>%LOCALAPPDATA%\Pal\Saved\SaveGames</code>
            <span>（单机）·</span>
            <code>&lt;开服目录&gt;\Pal\Saved\SaveGames\0</code>
            <span>（PalServer，支持带引号或直接贴到 Level.sav / Players）</span>
          </template>
          <template v-else>
            <span>Examples: </span>
            <code>%LOCALAPPDATA%\Pal\Saved\SaveGames</code>
            <span> (Solo) · </span>
            <code>&lt;PalServer&gt;\Pal\Saved\SaveGames\0</code>
            <span> (Dedicated; quotes, Level.sav, or Players paths are auto-normalized)</span>
          </template>
        </div>
      </div>

      <!-- 3. 本机已探测到的候选目录一键切换 -->
      <div v-if="bridgeSupportsSaveRootConfig && (info?.candidates.length ?? 0) > 0" class="wb-sr-card">
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
          <span style="font-size: 13px; font-weight: 600; color: var(--wb-text); text-wrap: balance;">
            {{ isZh ? '本机已自动发现的存档目录（点击一键切换）' : 'Detected Save Folders on This PC (One-Click Switch)' }}
          </span>
          <span class="wb-muted tabular-nums" style="font-size: 11.5px;">
            {{ isZh ? `共 ${info?.candidates.length} 处` : `${info?.candidates.length} found` }}
          </span>
        </div>

        <div class="wb-sr-cand-list">
          <button
            v-for="cand in info?.candidates ?? []"
            :key="cand.id"
            type="button"
            class="wb-sr-cand-item"
            :class="{ 'is-active': cand.isCurrent }"
            :disabled="busy || cand.isCurrent"
            @click="switchToCandidate(cand)"
          >
            <div class="wb-sr-cand-left">
              <Server v-if="cand.source === 'pal_server'" :size="15" style="color: var(--wb-accent-soft); flex-shrink: 0;" />
              <HardDrive v-else :size="15" style="color: var(--wb-muted); flex-shrink: 0;" />
              <div style="min-width: 0; text-align: left;">
                <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                  <span style="font-size: 12.5px; font-weight: 600; color: var(--wb-text-strong);">{{ formatSourceLabel(cand.source) }}</span>
                  <span class="wb-muted tabular-nums" style="font-size: 11.5px;">
                    {{ isZh ? `${cand.worldCount} 个世界` : `${cand.worldCount} world(s)` }}
                  </span>
                </div>
                <div class="wb-sr-cand-path" :title="cand.displayPath">{{ cand.displayPath }}</div>
              </div>
            </div>
            <span class="wb-sr-cand-badge" :class="{ 'is-active': cand.isCurrent }">
              <template v-if="switchingCandidateId === cand.id">
                <Loader2 :size="12" class="wb-spin" />
              </template>
              <template v-else-if="cand.isCurrent">
                {{ isZh ? '当前使用' : 'Active' }}
              </template>
              <template v-else>
                {{ isZh ? '切换' : 'Use' }}
              </template>
            </span>
          </button>
        </div>
      </div>

      <!-- 4. 隐私与云服务器边界说明 -->
      <div class="wb-sr-foot-note">
        <div>
          {{
            isZh
              ? '纯本地只读：绝不修改或上传存档，界面路径已自动脱敏用户名/SteamID；选定后会保存在程序同级 save-root.txt，下次启动自动生效。'
              : 'Strictly local & read-only: never modifies or uploads saves. Usernames/SteamIDs are masked in the UI, and your chosen folder is saved to save-root.txt.'
          }}
        </div>
        <div style="margin-top: 4px; opacity: 0.84;">
          {{
            isZh
              ? '远程云服务器提示：若服开在 Linux/Windows 云主机上，请在云主机桌面运行本便携版，或通过共享/同步盘将存档目录映射到本地盘符后再填入。'
              : 'Remote cloud VPS note: run the portable app directly on the Windows server desktop, or mount/sync the remote save folder to a local drive before entering its path.'
          }}
        </div>
      </div>
    </div>
  </n-modal>
</template>

<style scoped>
.wb-sr-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-height: calc(100dvh - 150px);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-right: 2px;
}

.wb-sr-card {
  padding: 13px 15px;
  border-radius: 11px;
  background: var(--wb-surface-2);
  border: 1px solid var(--wb-border);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.wb-sr-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.wb-sr-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.wb-sr-dot.is-ok {
  background: var(--wb-emerald);
}

.wb-sr-dot.is-warn {
  background: var(--wb-gold);
}

.wb-sr-path-pill {
  padding: 7px 10px;
  border-radius: var(--wb-r-md);
  background: var(--wb-surface-inset);
  border: 1px solid var(--wb-border);
  font-size: var(--wb-fs-sm);
  color: var(--wb-text-soft);
  word-break: break-all;
}

.wb-sr-input-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.wb-sr-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.wb-sr-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 13px;
  border-radius: var(--wb-r-md);
  border: 1px solid var(--wb-border-strong);
  background: var(--wb-control-fill);
  color: var(--wb-text);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color var(--motion-fast) var(--motion-ease), border-color var(--motion-fast) var(--motion-ease), color var(--motion-fast) var(--motion-ease);
}

.wb-sr-btn:hover:not(:disabled) {
  border-color: var(--wb-accent-border);
  background: var(--wb-control-hover);
  color: var(--wb-text-strong);
}

.wb-sr-btn.is-primary {
  border-color: var(--wb-accent-border);
  background: var(--wb-accent-bg);
  color: var(--wb-accent-soft);
}

.wb-sr-btn.is-primary:hover:not(:disabled) {
  border-color: var(--wb-accent);
  background: rgba(45, 212, 191, 0.2);
  color: var(--wb-text-strong);
}

.wb-sr-btn:disabled {
  opacity: 0.48;
  cursor: not-allowed;
}

.wb-sr-mini-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 9px;
  border-radius: var(--wb-r-sm);
  border: 1px solid var(--wb-border-strong);
  background: var(--wb-control-fill);
  color: var(--wb-muted);
  font-size: 11.5px;
  cursor: pointer;
  transition: border-color var(--motion-fast) var(--motion-ease), color var(--motion-fast) var(--motion-ease);
}

.wb-sr-mini-btn:hover:not(:disabled) {
  border-color: var(--wb-accent-border);
  color: var(--wb-text-strong);
}

.wb-sr-error {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 9px 11px;
  border-radius: var(--wb-r-md);
  background: var(--wb-gold-bg);
  border: 1px solid var(--wb-gold-border);
  color: var(--wb-gold-soft);
  font-size: var(--wb-fs-sm);
  line-height: 1.55;
}

.wb-sr-error-path {
  font-size: 11.5px;
  color: var(--wb-gold);
  word-break: break-all;
}

.wb-sr-hints {
  font-size: 11.5px;
  color: var(--wb-muted);
  line-height: 1.6;
  word-break: break-word;
}

.wb-sr-hints code {
  color: var(--wb-text-soft);
  background: var(--wb-control-hover);
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 11px;
}

.wb-sr-cand-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.wb-sr-cand-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  padding: 9px 11px;
  border-radius: var(--wb-r-md);
  border: 1px solid var(--wb-border);
  background: var(--wb-surface-inset);
  cursor: pointer;
  transition: background-color var(--motion-fast) var(--motion-ease), border-color var(--motion-fast) var(--motion-ease);
}

.wb-sr-cand-item:hover:not(:disabled) {
  border-color: var(--wb-accent-border);
  background: var(--wb-accent-bg);
}

.wb-sr-cand-item.is-active {
  border-color: var(--wb-emerald-border);
  background: var(--wb-emerald-bg);
  cursor: default;
}

.wb-sr-cand-left {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  flex: 1;
}

.wb-sr-cand-path {
  font-size: 11.5px;
  color: var(--wb-muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-top: 2px;
}

.wb-sr-cand-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  padding: 3px 9px;
  border-radius: var(--wb-r-sm);
  font-size: 11.5px;
  font-weight: 600;
  border: 1px solid var(--wb-accent-border);
  background: var(--wb-accent-bg);
  color: var(--wb-accent-soft);
}

.wb-sr-cand-badge.is-active {
  border-color: var(--wb-emerald-border);
  background: var(--wb-emerald-bg);
  color: var(--wb-emerald-soft);
}

.wb-sr-foot-note {
  font-size: 11.5px;
  line-height: 1.55;
  color: var(--wb-muted);
  padding: 2px 2px 0;
}
</style>
