import type { PalSpecies } from '../contracts/game-data';
import type { ParsedSaveContract, PlayerProgressSummary } from '../contracts/save-schema';
import type { ISaveParserClient, SaveInputFileBundle } from '../contracts/workers';
import type {
  PalSaveWasmModule,
  SaveParserWorkerInputBuffers,
  SaveParserWorkerRequest,
  SaveParserWorkerResponse,
} from '../workers/save-parser.worker';

export const NO_PLAYER_PLACEHOLDER_NICKNAME = '__NO_PLAYER_DATA__';

export class WasmSaveParseError extends Error {
  readonly code: 'WASM_NOT_BUILT' | 'WASM_SCHEMA_OUTDATED' | 'PARSE_FAILED';

  constructor(
    code: 'WASM_NOT_BUILT' | 'WASM_SCHEMA_OUTDATED' | 'PARSE_FAILED',
    message: string
  ) {
    super(message);
    this.name = 'WasmSaveParseError';
    this.code = code;
  }
}

async function toOwnedUint8Array(input: File | Uint8Array): Promise<Uint8Array> {
  if (input instanceof Uint8Array) {
    // 拷贝一份独立缓冲区，确保 transfer 到 Worker 后不会清空原 pendingBundle 内的字节
    return input.slice();
  }
  const ab = await input.arrayBuffer();
  return new Uint8Array(ab);
}

/**
 * 将新拖入/选择的存档组件合并到现有 bundle：
 * - 若已有 Level.sav 且本次又导入了新的 Level.sav（切换世界），清空旧世界专属的 LevelMeta/WorldOption/Players，
 *   但保留账号级 GlobalPalStorage.sav（除非本次也提供了新的 GlobalPalStorage.sav）；
 * - 否则做增量补齐（例如先拖 Level.sav，再补拖 Players/ 文件夹或 GlobalPalStorage.sav）。
 */
export function mergeSaveBundles(
  prev: SaveInputFileBundle,
  incoming: SaveInputFileBundle
): SaveInputFileBundle {
  const switchingWorld = Boolean(prev.levelSav && incoming.levelSav);
  if (switchingWorld) {
    return {
      levelSav: incoming.levelSav,
      levelMetaSav: incoming.levelMetaSav,
      worldOptionSav: incoming.worldOptionSav,
      playerSavs: [...incoming.playerSavs],
      globalPalStorageSav: incoming.globalPalStorageSav ?? prev.globalPalStorageSav,
    };
  }

  const nextPlayers = [...prev.playerSavs];
  for (const p of incoming.playerSavs) {
    const low = p.fileName.toLowerCase();
    const idx = nextPlayers.findIndex((x) => x.fileName.toLowerCase() === low);
    if (idx >= 0) nextPlayers[idx] = p;
    else nextPlayers.push(p);
  }

  return {
    levelSav: incoming.levelSav ?? prev.levelSav,
    levelMetaSav: incoming.levelMetaSav ?? prev.levelMetaSav,
    worldOptionSav: incoming.worldOptionSav ?? prev.worldOptionSav,
    playerSavs: nextPlayers,
    globalPalStorageSav: incoming.globalPalStorageSav ?? prev.globalPalStorageSav,
  };
}

/**
 * 规范化解析结果以无缝对齐前端 5 大视区：
 * 1. 按 game_data.json 规范物种 ID 大小写（如 BluePlatypus -> Blueplatypus），确保头像与图鉴 100% 命中；
 * 2. 若用户仅拖入了 GlobalPalStorage.sav / WorldOption.sav 导致 players 为空，补一条只读兜底占位记录防止视图空指针。
 */
export function normalizeParsedContract(
  contract: ParsedSaveContract,
  speciesList?: PalSpecies[]
): ParsedSaveContract {
  if (!Array.isArray(contract.pals)) contract.pals = [];
  if (!Array.isArray(contract.players)) contract.players = [];
  if (!Array.isArray(contract.guilds)) contract.guilds = [];
  if (!Array.isArray(contract.baseCamps)) contract.baseCamps = [];

  if (speciesList && speciesList.length > 0) {
    const exactSet = new Set(speciesList.map((s) => s.id));
    const lowerMap = new Map(speciesList.map((s) => [s.id.toLowerCase(), s.id]));
    const canon = (id: string) => (exactSet.has(id) ? id : lowerMap.get(id.toLowerCase()) ?? id);

    for (const pal of contract.pals) {
      pal.speciesId = canon(pal.speciesId);
    }
    for (const player of contract.players) {
      const nextCaptures: Record<string, number> = {};
      for (const [k, v] of Object.entries(player.palCaptureCounts ?? {})) {
        if (typeof v !== 'number' || !Number.isFinite(v)) continue;
        const ck = canon(k);
        if (ck === '__proto__' || ck === 'constructor' || ck === 'prototype') continue;
        const prev = Object.prototype.hasOwnProperty.call(nextCaptures, ck) ? nextCaptures[ck] : 0;
        nextCaptures[ck] = Math.max(prev, v);
      }
      player.palCaptureCounts = nextCaptures;
    }
  }

  if (contract.players.length === 0) {
    const fallbackUid = contract.defaultPlayerUid || '00000000000000000000000000000000';
    const placeholder: PlayerProgressSummary = {
      playerUid: fallbackUid,
      nickname: NO_PLAYER_PLACEHOLDER_NICKNAME,
      level: contract.worldMeta.hostPlayerLevel || 1,
      technologyPoints: 0,
      ancientTechnologyPoints: 0,
      unlockedRecipes: [],
      relicPossessNum: 0,
      obtainedRelicGuids: [],
      unlockedFastTravelGuids: [],
      obtainedNoteIds: [],
      defeatedBossIds: [],
      questProgress: {},
      palCaptureCounts: {},
      ownedSchematicItemIds: [],
      guildId: contract.guilds[0]?.guildId,
    };
    contract.players = [placeholder];
    contract.defaultPlayerUid = fallbackUid;
  } else if (
    !contract.defaultPlayerUid ||
    !contract.players.some((p) => p.playerUid === contract.defaultPlayerUid)
  ) {
    contract.defaultPlayerUid = contract.players[0].playerUid;
  }

  return contract;
}

/**
 * 纯同步/异步模块直调入口（供 Node V8 端到端测试及无 Worker 环境复用，与 Worker 内执行路径完全一致）。
 */
export async function parseSaveBundleWithWasmModule(
  wasmMod: PalSaveWasmModule,
  files: SaveInputFileBundle,
  speciesList?: PalSpecies[]
): Promise<ParsedSaveContract> {
  if (typeof wasmMod.WasmSaveBundle !== 'function') {
    throw new WasmSaveParseError(
      'WASM_SCHEMA_OUTDATED',
      '当前 WASM 模块缺少 WasmSaveBundle 导出。'
    );
  }
  const t0 = performance.now();
  const wasmBundle = new wasmMod.WasmSaveBundle();
  let trapped = false;
  try {
    if (files.levelSav) wasmBundle.set_level_sav(await toOwnedUint8Array(files.levelSav));
    if (files.levelMetaSav) {
      wasmBundle.set_level_meta_sav(await toOwnedUint8Array(files.levelMetaSav));
    }
    if (files.worldOptionSav) {
      wasmBundle.set_world_option_sav(await toOwnedUint8Array(files.worldOptionSav));
    }
    if (files.globalPalStorageSav) {
      wasmBundle.set_global_pal_storage_sav(await toOwnedUint8Array(files.globalPalStorageSav));
    }
    for (const p of files.playerSavs) {
      wasmBundle.add_player_sav(p.fileName, await toOwnedUint8Array(p.bytes));
    }
    const jsonStr = wasmBundle.parse_to_json();
    const contract = JSON.parse(jsonStr) as ParsedSaveContract;
    contract.worldMeta.parseDurationMs = Math.max(1, Math.round(performance.now() - t0));
    return normalizeParsedContract(contract, speciesList);
  } catch (err) {
    if (typeof WebAssembly !== 'undefined' && err instanceof WebAssembly.RuntimeError) {
      trapped = true;
    }
    if (err instanceof WasmSaveParseError) throw err;
    throw new WasmSaveParseError(
      'PARSE_FAILED',
      err instanceof Error ? err.message : String(err)
    );
  } finally {
    if (!trapped) {
      try {
        wasmBundle.free();
      } catch {
        // 避免 wasmBundle.free() 二次异常覆盖真实解析错误
      }
    }
  }
}

function resolveDefaultWasmBaseUrl(): string {
  if (typeof document !== 'undefined' && document.baseURI) {
    return new URL('./wasm/', document.baseURI).href;
  }
  if (typeof window !== 'undefined' && window.location?.href) {
    return new URL('./wasm/', window.location.href).href;
  }
  return './wasm/';
}

const PARSE_WORKER_TIMEOUT_MS = 60_000;

export class WasmSaveParserClient implements ISaveParserClient {
  private worker: Worker | null = null;
  private disposed = false;
  private nextRequestId = 1;
  private pending = new Map<
    number,
    {
      resolve: (c: ParsedSaveContract) => void;
      reject: (e: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  private readonly wasmBaseUrl?: string;

  constructor(wasmBaseUrl?: string) {
    this.wasmBaseUrl = wasmBaseUrl;
  }

  private rejectAllPending(err: Error): void {
    for (const [, entry] of this.pending) {
      clearTimeout(entry.timer);
      entry.reject(err);
    }
    this.pending.clear();
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    if (typeof Worker === 'undefined') {
      throw new WasmSaveParseError('WASM_NOT_BUILT', '当前运行环境不支持 Web Worker。');
    }
    const worker = new Worker(new URL('../workers/save-parser.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (event: MessageEvent<SaveParserWorkerResponse>) => {
      const { requestId, contract, errorCode, errorMessage, fatalWasmTrap } = event.data;
      if (fatalWasmTrap && this.worker === worker) {
        this.worker = null;
        try {
          worker.terminate();
        } catch {
          // ignore
        }
      }
      const entry = this.pending.get(requestId);
      if (!entry) return;
      clearTimeout(entry.timer);
      this.pending.delete(requestId);
      if (contract) {
        entry.resolve(contract);
      } else {
        entry.reject(
          new WasmSaveParseError(
            errorCode ?? 'PARSE_FAILED',
            errorMessage ?? '存档解析失败'
          )
        );
      }
    };
    worker.onmessageerror = () => {
      if (this.worker !== worker) return;
      this.worker = null;
      try {
        worker.terminate();
      } catch {
        // ignore
      }
      this.rejectAllPending(
        new WasmSaveParseError('PARSE_FAILED', '存档解析结果传输失败（结构化克隆异常），请重试。')
      );
    };
    worker.onerror = (ev) => {
      if (this.worker !== worker) return;
      this.worker = null;
      try {
        worker.terminate();
      } catch {
        // ignore
      }
      const err = new WasmSaveParseError(
        'PARSE_FAILED',
        `存档解析 Worker 异常退出：${ev.message || '未知错误'}`
      );
      this.rejectAllPending(err);
    };
    this.worker = worker;
    return worker;
  }

  async parseFromFiles(
    files: SaveInputFileBundle,
    speciesList?: PalSpecies[]
  ): Promise<ParsedSaveContract> {
    if (this.disposed) {
      throw new WasmSaveParseError('PARSE_FAILED', '存档解析器已关闭。');
    }
    const buffers: SaveParserWorkerInputBuffers = {
      playerSavs: [],
    };
    const transferables: ArrayBuffer[] = [];

    const pack = async (f?: File | Uint8Array): Promise<Uint8Array | undefined> => {
      if (!f) return undefined;
      const u8 = await toOwnedUint8Array(f);
      transferables.push(u8.buffer as ArrayBuffer);
      return u8;
    };

    buffers.levelSav = await pack(files.levelSav);
    buffers.levelMetaSav = await pack(files.levelMetaSav);
    buffers.worldOptionSav = await pack(files.worldOptionSav);
    buffers.globalPalStorageSav = await pack(files.globalPalStorageSav);
    for (const p of files.playerSavs) {
      const u8 = await pack(p.bytes);
      if (u8) {
        buffers.playerSavs.push({ fileName: p.fileName, bytes: u8 });
      }
    }

    if (this.disposed) {
      throw new WasmSaveParseError('PARSE_FAILED', '存档解析器已关闭。');
    }

    // 单用户连续补拖/切换存档时，终止仍在排队或阻塞旧任务的 Worker，防止旧请求超时连带误杀最新请求
    if (this.pending.size > 0 && this.worker) {
      const staleWorker = this.worker;
      this.worker = null;
      try {
        staleWorker.terminate();
      } catch {
        // ignore
      }
      this.rejectAllPending(
        new WasmSaveParseError('PARSE_FAILED', '已发起新的存档解析请求，旧任务已取消。')
      );
    }

    const worker = this.ensureWorker();
    const requestId = this.nextRequestId++;
    const wasmBaseUrl = this.wasmBaseUrl ?? resolveDefaultWasmBaseUrl();

    const rawContract = await new Promise<ParsedSaveContract>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (!this.pending.has(requestId)) return;
        if (this.worker === worker) {
          this.worker = null;
        }
        try {
          worker.terminate();
        } catch {
          // ignore
        }
        this.rejectAllPending(
          new WasmSaveParseError('PARSE_FAILED', '存档解析超时，请检查文件是否损坏或重试。')
        );
      }, PARSE_WORKER_TIMEOUT_MS);

      this.pending.set(requestId, { resolve, reject, timer });
      const msg: SaveParserWorkerRequest = {
        requestId,
        wasmBaseUrl,
        bundle: buffers,
      };
      try {
        worker.postMessage(msg, transferables);
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(requestId);
        reject(
          new WasmSaveParseError(
            'PARSE_FAILED',
            `向解析 Worker 投递存档数据失败：${err instanceof Error ? err.message : String(err)}`
          )
        );
      }
    });

    return normalizeParsedContract(rawContract, speciesList);
  }

  dispose(): void {
    this.disposed = true;
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    if (this.pending.size > 0) {
      this.rejectAllPending(new WasmSaveParseError('PARSE_FAILED', '存档解析器已关闭。'));
    }
  }
}

export const wasmSaveParser = new WasmSaveParserClient();
