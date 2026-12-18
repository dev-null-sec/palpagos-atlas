import type { PalSpecies } from '../contracts/game-data';
import type { LoadedSaveParts, ParsedSaveContract } from '../contracts/save-schema';
import { normalizeParsedContract } from './wasm-save-parser.ts';

export const DEFAULT_LOCAL_BRIDGE_URL = 'http://127.0.0.1:17865';

export interface LocalBridgeHealth {
  ok: boolean;
  service: string;
  version: string;
  mode: 'read-only';
  offlineWeb?: boolean;
  worldCount: number;
  defaultWorldId: string | null;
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
  const raw = (baseUrl ?? DEFAULT_LOCAL_BRIDGE_URL).trim();
  return raw.endsWith('/') ? raw.slice(0, -1) : raw;
}

function stripEtagQuotes(etag: string | null): string {
  if (!etag) return '';
  return etag.trim().replace(/^W\//, '').replace(/^"+|"+$/g, '');
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      cache: 'no-store',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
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
  baseUrl = DEFAULT_LOCAL_BRIDGE_URL,
  timeoutMs = 1200
): Promise<LocalBridgeHealth | null> {
  const root = normalizeBaseUrl(baseUrl);
  try {
    const resp = await fetchWithTimeout(`${root}/api/health`, { method: 'GET' }, timeoutMs);
    if (!resp.ok) return null;
    const data = (await resp.json()) as Partial<LocalBridgeHealth>;
    if (!data.ok || data.mode !== 'read-only') return null;
    return {
      ok: true,
      service: data.service ?? 'pal-save-cli',
      version: data.version ?? '0.0.0',
      mode: 'read-only',
      offlineWeb: Boolean(data.offlineWeb),
      worldCount: Number(data.worldCount ?? 0),
      defaultWorldId: data.defaultWorldId ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * 获取本地伴侣自动发现的脱敏世界列表（不含用户名、SteamID 或磁盘绝对路径）。
 */
export async function listBridgeWorlds(
  baseUrl = DEFAULT_LOCAL_BRIDGE_URL,
  timeoutMs = 3000
): Promise<LocalBridgeWorldList> {
  const root = normalizeBaseUrl(baseUrl);
  const resp = await fetchWithTimeout(`${root}/api/worlds`, { method: 'GET' }, timeoutMs);
  if (!resp.ok) {
    throw await parseErrorResponse(resp);
  }
  return (await resp.json()) as LocalBridgeWorldList;
}

/**
 * 轻量查询目标世界的当前指纹（服务端仅读文件元信息，用于 F5 轮询判断是否需要重新拉档）。
 */
export async function fetchBridgeSaveStatus(
  baseUrl = DEFAULT_LOCAL_BRIDGE_URL,
  worldId?: string,
  timeoutMs = 3000
): Promise<LocalBridgeSaveStatus> {
  const root = normalizeBaseUrl(baseUrl);
  const query = worldId ? `?world=${encodeURIComponent(worldId)}` : '';
  const resp = await fetchWithTimeout(`${root}/api/status${query}`, { method: 'GET' }, timeoutMs);
  if (!resp.ok) {
    throw await parseErrorResponse(resp);
  }
  return (await resp.json()) as LocalBridgeSaveStatus;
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

  const resp = await fetchWithTimeout(
    `${root}/api/save${query}`,
    { method: 'GET', headers },
    options.timeoutMs ?? 15000
  );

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
        worldId: status.worldId,
        etag: this.lastFingerprint || undefined,
        speciesList: this.getSpeciesList?.(),
      });
      if (!this.running || currentSeq !== this.seq) return false;

      if (res.status === 'modified') {
        this.worldId = res.worldId || status.worldId;
        this.lastFingerprint = res.fingerprint || status.fingerprint;
        this.onSaveUpdate({
          worldId: this.worldId,
          fingerprint: this.lastFingerprint,
          contract: res.contract,
        });
        return true;
      }
      return false;
    } catch (err) {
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
