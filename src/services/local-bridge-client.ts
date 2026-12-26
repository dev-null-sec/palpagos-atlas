import type { PalSpecies } from '../contracts/game-data';
import type { LoadedSaveParts, ParsedSaveContract } from '../contracts/save-schema';
import { normalizeParsedContract } from './wasm-save-parser.ts';

export const DEFAULT_LOCAL_BRIDGE_URL = 'http://127.0.0.1:17865';

export type SaveRootSource =
  | 'env'
  | 'saved_config'
  | 'singleplayer'
  | 'pal_server'
  | 'custom'
  | 'unmounted';

export interface LocalBridgeHealth {
  ok: boolean;
  service: string;
  version: string;
  mode: 'read-only';
  offlineWeb?: boolean;
  supportsSelfUpdate?: boolean;
  supportsSaveRootConfig?: boolean;
  saveRootMounted?: boolean;
  saveRootSource?: SaveRootSource;
  saveRootDisplay?: string | null;
  port?: number;
  pid?: number;
  updateToken?: string;
  worldCount: number;
  defaultWorldId: string | null;
}

export interface LocalBridgeSaveRootCandidate {
  id: string;
  source: SaveRootSource;
  displayPath: string;
  worldCount: number;
  isCurrent: boolean;
}

export interface LocalBridgeSaveRootInfo {
  ok: boolean;
  mounted: boolean;
  displayPath: string | null;
  source: SaveRootSource;
  worldCount: number;
  canBrowseFolder: boolean;
  candidates: LocalBridgeSaveRootCandidate[];
}

export interface SetBridgeSaveRootResult {
  ok: boolean;
  applied: boolean;
  displayPath: string;
  source: SaveRootSource;
  worldCount: number;
  defaultWorldId: string | null;
  worlds: LocalBridgeWorldSummary[];
}

export interface PickBridgeSaveRootResult {
  ok: boolean;
  cancelled: boolean;
  applied: boolean;
  error?: string;
  message?: string;
  displayPath?: string;
  source?: SaveRootSource;
  worldCount?: number;
  defaultWorldId?: string | null;
  worlds?: LocalBridgeWorldSummary[];
}

export type LocalBridgeUpdateStage =
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'verifying'
  | 'extracting'
  | 'applying'
  | 'restarting'
  | 'done'
  | 'up_to_date'
  | 'error';

export interface LocalBridgeUpdateStatus {
  stage: LocalBridgeUpdateStage;
  percent: number;
  running: boolean;
  message: string;
  source: string | null;
  targetVersion: string | null;
  loadedBytes: number;
  totalBytes: number;
  error: string | null;
  updatedAtMs?: number;
}

export interface TriggerBridgeUpdateResult {
  ok: boolean;
  started?: boolean;
  alreadyRunning?: boolean;
  status: LocalBridgeUpdateStatus;
}

export interface LocalBridgeWorldSummary {
  worldId: string;
  worldName: string;
  inGameDay: number;
  hostPlayerLevel: number;
  lastModifiedMs: number;
  fingerprint: string;
  playerCount: number;
  loadedParts: LoadedSaveParts;
}

export interface LocalBridgeWorldList {
  defaultWorldId: string | null;
  worlds: LocalBridgeWorldSummary[];
}

export interface LocalBridgeSaveStatus {
  worldId: string;
  worldName: string;
  fingerprint: string;
  lastModifiedMs: number;
  cached: boolean;
  playerCount: number;
  loadedParts: LoadedSaveParts;
}

export type FetchBridgeSaveResult =
  | {
      status: 'not_modified';
      worldId: string;
      fingerprint: string;
    }
  | {
      status: 'modified';
      worldId: string;
      fingerprint: string;
      contract: ParsedSaveContract;
    };

export class LocalBridgeError extends Error {
  readonly code: string;
  readonly httpStatus?: number;

  constructor(code: string, message: string, httpStatus?: number) {
    super(message);
    this.name = 'LocalBridgeError';
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

function normalizeBaseUrl(baseUrl?: string): string {
  if (baseUrl && baseUrl.trim()) {
    const raw = baseUrl.trim();
    return raw.endsWith('/') ? raw.slice(0, -1) : raw;
  }
  if (typeof window !== 'undefined' && window.location) {
    const { protocol, hostname, port, origin } = window.location;
    if (
      protocol === 'http:' &&
      (hostname === '127.0.0.1' || hostname === 'localhost') &&
      port &&
      port !== '5173' &&
      port !== '4173' &&
      port !== '3000'
    ) {
      return origin;
    }
  }
  return DEFAULT_LOCAL_BRIDGE_URL;
}

function stripEtagQuotes(etag: string | null): string {
  if (!etag) return '';
  return etag.trim().replace(/^W\//, '').replace(/^"+|"+$/g, '');
}

const bridgeUpdateTokens = new Map<string, string>();

async function withTimeout<T>(
  timeoutMs: number,
  run: (signal: AbortSignal) => Promise<T>
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await run(controller.signal);
  } finally {
    clearTimeout(timer);
  }
}

async function fetchNoStore(
  url: string,
  init: RequestInit,
  signal: AbortSignal
): Promise<Response> {
  return fetch(url, {
    ...init,
    cache: 'no-store',
    signal,
  });
}

async function parseErrorResponse(resp: Response): Promise<LocalBridgeError> {
  try {
    const body = (await resp.json()) as { error?: string; message?: string };
    return new LocalBridgeError(
      body.error ?? `HTTP_${resp.status}`,
      body.message ?? `本地伴侣返回异常状态 ${resp.status}`,
      resp.status
    );
  } catch {
    return new LocalBridgeError(
      `HTTP_${resp.status}`,
      `本地伴侣返回异常状态 ${resp.status}`,
      resp.status
    );
  }
}

/**
 * 静默探测本机只读伴侣微服务（pal-save-cli serve）是否在线。
 * 未启动或连接超时时返回 null，不抛出噪声异常，确保纯网页拖档体验零打扰。
 */
export async function probeLocalBridge(
  baseUrl?: string,
  timeoutMs = 1200
): Promise<LocalBridgeHealth | null> {
  const root = normalizeBaseUrl(baseUrl);
  try {
    return await withTimeout(timeoutMs, async (signal) => {
      const resp = await fetchNoStore(`${root}/api/health`, { method: 'GET' }, signal);
      if (!resp.ok) return null;
      const data = (await resp.json()) as Partial<LocalBridgeHealth>;
      if (!data.ok || data.mode !== 'read-only') return null;
      const updateToken =
        typeof data.updateToken === 'string' && data.updateToken.trim()
          ? data.updateToken.trim()
          : undefined;
      if (updateToken) {
        bridgeUpdateTokens.set(root, updateToken);
      }
      return {
        ok: true,
        service: data.service ?? 'pal-save-cli',
        version: data.version ?? '0.0.0',
        mode: 'read-only',
        offlineWeb: Boolean(data.offlineWeb),
        supportsSelfUpdate: Boolean(data.supportsSelfUpdate),
        supportsSaveRootConfig: Boolean(data.supportsSaveRootConfig),
        saveRootMounted:
          typeof data.saveRootMounted === 'boolean' ? data.saveRootMounted : undefined,
        saveRootSource: data.saveRootSource as SaveRootSource | undefined,
        saveRootDisplay:
          typeof data.saveRootDisplay === 'string' ? data.saveRootDisplay : null,
        port: typeof data.port === 'number' ? data.port : undefined,
        pid: typeof data.pid === 'number' ? data.pid : undefined,
        updateToken,
        worldCount: Number(data.worldCount ?? 0),
        defaultWorldId: data.defaultWorldId ?? null,
      };
    });
  } catch {
    return null;
  }
}

/**
 * 通过本机桥接拉取远端版本清单（CNB 国内镜像优先 -> GitHub 回退，规避浏览器跨域限制）。
 */
export async function fetchBridgeRemoteManifest<T = Record<string, unknown>>(
  baseUrl?: string,
  timeoutMs = 14000,
  force = false
): Promise<{ source: string; manifest: T } | null> {
  const root = normalizeBaseUrl(baseUrl);
  const qs = force ? '?force=1' : '';
  try {
    return await withTimeout(timeoutMs, async (signal) => {
      const resp = await fetchNoStore(`${root}/api/update/manifest${qs}`, { method: 'GET' }, signal);
      if (!resp.ok) return null;
      const raw = (await resp.json()) as { ok?: boolean; source?: string; manifest?: T };
      if (!raw?.ok || !raw.manifest) return null;
      return { source: raw.source || 'CNB', manifest: raw.manifest };
    });
  } catch {
    return null;
  }
}

/**
 * 查询本机程序当前在线更新进度（下载字节、校验、替换、热重启状态）。
 */
export async function fetchBridgeUpdateStatus(
  baseUrl?: string,
  timeoutMs = 2500
): Promise<LocalBridgeUpdateStatus> {
  const root = normalizeBaseUrl(baseUrl);
  return withTimeout(timeoutMs, async (signal) => {
    const resp = await fetchNoStore(`${root}/api/update/status`, { method: 'GET' }, signal);
    if (!resp.ok) {
      throw await parseErrorResponse(resp);
    }
    const raw = (await resp.json()) as Partial<LocalBridgeUpdateStatus>;
    return {
      stage: (raw.stage ?? 'idle') as LocalBridgeUpdateStage,
      percent: Number(raw.percent ?? 0),
      running: Boolean(raw.running),
      message: String(raw.message ?? ''),
      source: raw.source ?? null,
      targetVersion: raw.targetVersion ?? null,
      loadedBytes: Number(raw.loadedBytes ?? 0),
      totalBytes: Number(raw.totalBytes ?? 0),
      error: raw.error ?? null,
      updatedAtMs: typeof raw.updatedAtMs === 'number' ? raw.updatedAtMs : undefined,
    };
  });
}

/**
 * 触发本机 palpagos-atlas.exe 一键在线更新与静默热重启（受本机 Origin 白名单、X-Pal-Update-Action 与一次性会话令牌保护）。
 */
export async function triggerBridgeOnlineUpdate(options: {
  baseUrl?: string;
  force?: boolean;
  timeoutMs?: number;
} = {}): Promise<TriggerBridgeUpdateResult> {
  const root = normalizeBaseUrl(options.baseUrl);
  const query = options.force ? '?force=1' : '';
  const timeoutMs = options.timeoutMs ?? 8000;

  const sendApply = async (token?: string): Promise<TriggerBridgeUpdateResult> =>
    withTimeout(timeoutMs, async (signal) => {
      const headers: Record<string, string> = {
        'X-Pal-Update-Action': 'apply',
      };
      if (token) {
        headers['X-Pal-Update-Token'] = token;
      }
      const resp = await fetchNoStore(
        `${root}/api/update/apply${query}`,
        { method: 'POST', headers },
        signal
      );
      if (!resp.ok) {
        throw await parseErrorResponse(resp);
      }
      return (await resp.json()) as TriggerBridgeUpdateResult;
    });

  let token = bridgeUpdateTokens.get(root);
  if (!token) {
    const health = await probeLocalBridge(root, Math.min(timeoutMs, 2500));
    token = health?.updateToken ?? bridgeUpdateTokens.get(root);
  }

  try {
    return await sendApply(token);
  } catch (err) {
    if (err instanceof LocalBridgeError && err.code === 'UPDATE_TOKEN_INVALID') {
      bridgeUpdateTokens.delete(root);
      const refreshed = await probeLocalBridge(root, Math.min(timeoutMs, 2500));
      const freshToken = refreshed?.updateToken ?? bridgeUpdateTokens.get(root);
      if (freshToken && freshToken !== token) {
        return sendApply(freshToken);
      }
    }
    throw err;
  }
}

async function sendAuthenticatedBridgePost<T>(options: {
  baseUrl?: string;
  endpoint: string;
  action: string;
  body?: Record<string, unknown>;
  timeoutMs?: number;
}): Promise<T> {
  const root = normalizeBaseUrl(options.baseUrl);
  const timeoutMs = options.timeoutMs ?? 8000;

  const sendOnce = async (token?: string): Promise<T> =>
    withTimeout(timeoutMs, async (signal) => {
      const headers: Record<string, string> = {
        'X-Pal-Bridge-Action': options.action,
      };
      if (token) {
        headers['X-Pal-Update-Token'] = token;
      }
      let payload: string | undefined;
      if (options.body !== undefined) {
        headers['Content-Type'] = 'application/json';
        payload = JSON.stringify(options.body);
      }
      const resp = await fetchNoStore(
        `${root}${options.endpoint}`,
        { method: 'POST', headers, body: payload },
        signal
      );
      if (!resp.ok) {
        throw await parseErrorResponse(resp);
      }
      return (await resp.json()) as T;
    });

  let token = bridgeUpdateTokens.get(root);
  if (!token) {
    const health = await probeLocalBridge(root, Math.min(timeoutMs, 2500));
    token = health?.updateToken ?? bridgeUpdateTokens.get(root);
  }

  try {
    return await sendOnce(token);
  } catch (err) {
    if (err instanceof LocalBridgeError && err.code === 'UPDATE_TOKEN_INVALID') {
      bridgeUpdateTokens.delete(root);
      const refreshed = await probeLocalBridge(root, Math.min(timeoutMs, 2500));
      const freshToken = refreshed?.updateToken ?? bridgeUpdateTokens.get(root);
      if (freshToken && freshToken !== token) {
        return sendOnce(freshToken);
      }
    }
    throw err;
  }
}

/**
 * 查询本机伴侣当前挂载的脱敏存档目录与本机自动发现的所有候选目录（单机 / PalServer 开服等）。
 */
export async function fetchBridgeSaveRoot(
  baseUrl?: string,
  timeoutMs = 3500
): Promise<LocalBridgeSaveRootInfo> {
  const root = normalizeBaseUrl(baseUrl);
  return withTimeout(timeoutMs, async (signal) => {
    const resp = await fetchNoStore(`${root}/api/save-root`, { method: 'GET' }, signal);
    if (!resp.ok) {
      throw await parseErrorResponse(resp);
    }
    return (await resp.json()) as LocalBridgeSaveRootInfo;
  });
}

/**
 * 热切换本机伴侣监听的存档目录（支持手动路径或候选目录 ID），立即生效并持久化到 save-root.txt。
 */
export async function setBridgeSaveRoot(options: {
  path?: string;
  candidateId?: string;
  baseUrl?: string;
  timeoutMs?: number;
}): Promise<SetBridgeSaveRootResult> {
  const body: Record<string, unknown> = {};
  if (options.candidateId) {
    body.candidateId = options.candidateId;
  } else {
    body.path = options.path ?? '';
  }
  return sendAuthenticatedBridgePost<SetBridgeSaveRootResult>({
    baseUrl: options.baseUrl,
    endpoint: '/api/save-root',
    action: 'set-save-root',
    body,
    timeoutMs: options.timeoutMs ?? 12000,
  });
}

/**
 * 唤起本机现代 Windows 资源管理器文件夹选择框（带地址栏），选完自动热切并记住。
 */
export async function pickBridgeSaveRoot(options: {
  baseUrl?: string;
  timeoutMs?: number;
} = {}): Promise<PickBridgeSaveRootResult> {
  return sendAuthenticatedBridgePost<PickBridgeSaveRootResult>({
    baseUrl: options.baseUrl,
    endpoint: '/api/save-root/pick',
    action: 'pick-save-root',
    timeoutMs: options.timeoutMs ?? 5 * 60 * 1000,
  });
}

/**
 * 获取本地伴侣自动发现的脱敏世界列表（不含用户名、SteamID 或磁盘绝对路径）。
 */
export async function listBridgeWorlds(
  baseUrl?: string,
  timeoutMs = 3000
): Promise<LocalBridgeWorldList> {
  const root = normalizeBaseUrl(baseUrl);
  return withTimeout(timeoutMs, async (signal) => {
    const resp = await fetchNoStore(`${root}/api/worlds`, { method: 'GET' }, signal);
    if (!resp.ok) {
      throw await parseErrorResponse(resp);
    }
    return (await resp.json()) as LocalBridgeWorldList;
  });
}

/**
 * 轻量查询目标世界的当前指纹（服务端仅读文件元信息，用于 F5 轮询判断是否需要重新拉档）。
 */
export async function fetchBridgeSaveStatus(
  baseUrl?: string,
  worldId?: string,
  timeoutMs = 3000
): Promise<LocalBridgeSaveStatus> {
  const root = normalizeBaseUrl(baseUrl);
  const query = worldId ? `?world=${encodeURIComponent(worldId)}` : '';
  return withTimeout(timeoutMs, async (signal) => {
    const resp = await fetchNoStore(`${root}/api/status${query}`, { method: 'GET' }, signal);
    if (!resp.ok) {
      throw await parseErrorResponse(resp);
    }
    return (await resp.json()) as LocalBridgeSaveStatus;
  });
}

export interface FetchBridgeSaveOptions {
  baseUrl?: string;
  worldId?: string;
  etag?: string;
  speciesList?: PalSpecies[];
  timeoutMs?: number;
}

/**
 * 从本地伴侣拉取最新只读存档契约（支持 ETag / 304 跳过重复传输，并自动做物种大小写归一化）。
 */
export async function fetchBridgeSave(
  options: FetchBridgeSaveOptions = {}
): Promise<FetchBridgeSaveResult> {
  const root = normalizeBaseUrl(options.baseUrl);
  const query = options.worldId ? `?world=${encodeURIComponent(options.worldId)}` : '';
  const headers: Record<string, string> = {};
  if (options.etag) {
    headers['If-None-Match'] = `"${stripEtagQuotes(options.etag)}"`;
  }

  return withTimeout(options.timeoutMs ?? 15000, async (signal) => {
    const resp = await fetchNoStore(`${root}/api/save${query}`, { method: 'GET', headers }, signal);

    const respWorldId = resp.headers.get('x-pal-world-id') ?? options.worldId ?? '';
    const respFingerprint =
      resp.headers.get('x-pal-fingerprint') ?? stripEtagQuotes(resp.headers.get('etag'));

    if (resp.status === 304) {
      return {
        status: 'not_modified',
        worldId: respWorldId,
        fingerprint: respFingerprint || stripEtagQuotes(options.etag ?? null),
      };
    }

    if (!resp.ok) {
      throw await parseErrorResponse(resp);
    }

    const raw = (await resp.json()) as ParsedSaveContract;
    const contract = normalizeParsedContract(raw, options.speciesList);
    return {
      status: 'modified',
      worldId: respWorldId,
      fingerprint: respFingerprint,
      contract,
    };
  });
}

export interface LocalBridgeWatcherOptions {
  baseUrl?: string;
  worldId?: string;
  intervalMs?: number;
  getSpeciesList?: () => PalSpecies[] | undefined;
  onSaveUpdate: (payload: {
    worldId: string;
    fingerprint: string;
    contract: ParsedSaveContract;
  }) => void;
  onStatusChange?: (connected: boolean, detail?: string) => void;
  onWorldsChanged?: () => void;
}

/**
 * 面向 F5 实时跟进的轻量轮询管理器：
 * - 周期性探测 /api/status 指纹，仅在存档真实变更时拉取完整 JSON；
 * - 自动防并发重入与切世界乱序覆盖；
 * - 在浏览器切后台时暂停轮询，切回前台时立即检测一次更新。
 */
export class LocalBridgeWatcher {
  private readonly baseUrl: string;
  private readonly intervalMs: number;
  private readonly getSpeciesList?: () => PalSpecies[] | undefined;
  private readonly onSaveUpdate: LocalBridgeWatcherOptions['onSaveUpdate'];
  private readonly onStatusChange?: LocalBridgeWatcherOptions['onStatusChange'];
  private readonly onWorldsChanged?: LocalBridgeWatcherOptions['onWorldsChanged'];

  private worldId?: string;
  private lastFingerprint = '';
  private timer: ReturnType<typeof setInterval> | null = null;
  private inFlight = false;
  private pendingRepoll = false;
  private running = false;
  private seq = 0;
  private connected = false;
  private visibilityListener: (() => void) | null = null;

  constructor(options: LocalBridgeWatcherOptions) {
    this.baseUrl = normalizeBaseUrl(options.baseUrl);
    this.worldId = options.worldId;
    this.intervalMs = Math.max(500, options.intervalMs ?? 4000);
    this.getSpeciesList = options.getSpeciesList;
    this.onSaveUpdate = options.onSaveUpdate;
    this.onStatusChange = options.onStatusChange;
    this.onWorldsChanged = options.onWorldsChanged;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    void this.pollNow();
    this.timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        return;
      }
      void this.pollNow();
    }, this.intervalMs);

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      this.visibilityListener = () => {
        if (this.running && document.visibilityState === 'visible') {
          void this.pollNow();
        }
      };
      document.addEventListener('visibilitychange', this.visibilityListener);
    }
  }

  setWorldId(worldId?: string): void {
    if (this.worldId === worldId) return;
    this.worldId = worldId;
    this.lastFingerprint = '';
    this.seq++;
    if (this.running) {
      if (this.inFlight) {
        this.pendingRepoll = true;
      } else {
        void this.pollNow();
      }
    }
  }

  /** 手动刷新或外部切目录后同步当前已知世界与指纹，并使之前在途的旧轮询失效，避免旧响应回退覆盖。 */
  syncFingerprint(worldId: string | undefined, fingerprint: string): void {
    this.seq++;
    if (worldId) {
      this.worldId = worldId;
    }
    this.lastFingerprint = fingerprint;
  }

  async pollNow(): Promise<boolean> {
    if (!this.running || this.inFlight) return false;
    this.inFlight = true;
    const currentSeq = this.seq;
    const targetWorldId = this.worldId;

    try {
      const status = await fetchBridgeSaveStatus(this.baseUrl, targetWorldId);
      if (!this.running || currentSeq !== this.seq) return false;

      if (!this.connected) {
        this.connected = true;
        this.onStatusChange?.(true);
      }

      if (this.lastFingerprint && status.fingerprint === this.lastFingerprint) {
        return false;
      }

      const res = await fetchBridgeSave({
        baseUrl: this.baseUrl,
        worldId: targetWorldId || status.worldId,
        etag: this.lastFingerprint || undefined,
        speciesList: this.getSpeciesList?.(),
      });
      if (!this.running || currentSeq !== this.seq) return false;

      if (res.status === 'modified') {
        const resolvedWorldId = targetWorldId || res.worldId || status.worldId;
        if (!this.worldId) {
          this.worldId = resolvedWorldId;
        }
        this.lastFingerprint = res.fingerprint || status.fingerprint;
        this.onSaveUpdate({
          worldId: resolvedWorldId,
          fingerprint: this.lastFingerprint,
          contract: res.contract,
        });
        return true;
      }
      return false;
    } catch (err) {
      if (
        this.running &&
        currentSeq === this.seq &&
        err instanceof LocalBridgeError &&
        (err.code === 'WORLD_NOT_FOUND' || err.code === 'NO_SAVES_FOUND')
      ) {
        // 本机目录通过托盘或其它窗口热切换时，自动通知上层重新拉取世界列表而不是误报断连
        this.lastFingerprint = '';
        this.onWorldsChanged?.();
        return false;
      }
      if (this.running && currentSeq === this.seq && this.connected) {
        this.connected = false;
        this.onStatusChange?.(false, err instanceof Error ? err.message : String(err));
      }
      return false;
    } finally {
      this.inFlight = false;
      if (this.running && this.pendingRepoll) {
        this.pendingRepoll = false;
        void this.pollNow();
      }
    }
  }

  stop(): void {
    this.running = false;
    this.pendingRepoll = false;
    // 清空上次指纹，确保用户暂停跟进（或切到示范档/拖档）后再恢复实时跟进时必定重新拉取磁盘存档
    this.lastFingerprint = '';
    this.seq++;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (
      this.visibilityListener &&
      typeof document !== 'undefined' &&
      typeof document.removeEventListener === 'function'
    ) {
      document.removeEventListener('visibilitychange', this.visibilityListener);
      this.visibilityListener = null;
    }
  }
}
