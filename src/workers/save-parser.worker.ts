import type { ParsedSaveContract } from '../contracts/save-schema';

export interface SaveParserWorkerInputBuffers {
  levelSav?: Uint8Array;
  levelMetaSav?: Uint8Array;
  worldOptionSav?: Uint8Array;
  globalPalStorageSav?: Uint8Array;
  playerSavs: Array<{ fileName: string; bytes: Uint8Array }>;
}

export interface SaveParserWorkerRequest {
  requestId: number;
  wasmBaseUrl: string;
  bundle: SaveParserWorkerInputBuffers;
}

export interface SaveParserWorkerResponse {
  requestId: number;
  contract?: ParsedSaveContract;
  errorCode?: 'WASM_NOT_BUILT' | 'WASM_SCHEMA_OUTDATED' | 'PARSE_FAILED';
  errorMessage?: string;
  fatalWasmTrap?: boolean;
}

export interface WasmSaveBundleInstance {
  set_level_sav(bytes: Uint8Array): void;
  set_level_meta_sav(bytes: Uint8Array): void;
  set_world_option_sav(bytes: Uint8Array): void;
  set_global_pal_storage_sav(bytes: Uint8Array): void;
  add_player_sav(fileName: string, bytes: Uint8Array): void;
  parse_to_json(): string;
  free(): void;
}

export interface PalSaveWasmModule {
  default: (moduleOrPath?: unknown) => Promise<unknown>;
  WasmSaveBundle?: new () => WasmSaveBundleInstance;
}

let cachedWasmPromise: Promise<PalSaveWasmModule> | null = null;
let cachedBaseUrl = '';

async function loadWasmModule(wasmBaseUrl: string): Promise<PalSaveWasmModule> {
  if (cachedWasmPromise && cachedBaseUrl === wasmBaseUrl) {
    return cachedWasmPromise;
  }
  const normalizedBase = wasmBaseUrl.endsWith('/') ? wasmBaseUrl : `${wasmBaseUrl}/`;
  const jsUrl = `${normalizedBase}pal_save_wasm.js`;
  const wasmUrl = `${normalizedBase}pal_save_wasm_bg.wasm`;

  const promise = (async () => {
    let mod: PalSaveWasmModule;
    try {
      mod = (await import(/* @vite-ignore */ jsUrl)) as PalSaveWasmModule;
    } catch (err) {
      const e = new Error(
        `浏览器 WASM 解码内核尚未构建或加载失败（${jsUrl}）：${err instanceof Error ? err.message : String(err)}`
      ) as Error & { code?: string };
      e.code = 'WASM_NOT_BUILT';
      throw e;
    }

    if (typeof mod.default !== 'function' || typeof mod.WasmSaveBundle !== 'function') {
      const e = new Error(
        '当前构建的 pal_save_wasm 缺少 WasmSaveBundle 导出，请合并最新 Rust 解析核心后运行 npm run build:wasm 重新构建。'
      ) as Error & { code?: string };
      e.code = 'WASM_SCHEMA_OUTDATED';
      throw e;
    }

    try {
      await mod.default({ module_or_path: wasmUrl });
    } catch (err) {
      const e = new Error(
        `WASM 二进制初始化失败（${wasmUrl}）：${err instanceof Error ? err.message : String(err)}`
      ) as Error & { code?: string };
      e.code = 'WASM_NOT_BUILT';
      throw e;
    }
    return mod;
  })();

  cachedBaseUrl = wasmBaseUrl;
  cachedWasmPromise = promise;
  try {
    return await promise;
  } catch (err) {
    if (cachedWasmPromise === promise) {
      cachedWasmPromise = null;
      cachedBaseUrl = '';
    }
    throw err;
  }
}

const workerScope = self as unknown as {
  onmessage: ((ev: MessageEvent<SaveParserWorkerRequest>) => void) | null;
  postMessage: (msg: SaveParserWorkerResponse) => void;
};

workerScope.onmessage = async (event: MessageEvent<SaveParserWorkerRequest>) => {
  const { requestId, wasmBaseUrl, bundle } = event.data;
  const t0 = performance.now();
  try {
    const mod = await loadWasmModule(wasmBaseUrl);
    const WasmBundleCtor = mod.WasmSaveBundle!;
    const wasmBundle = new WasmBundleCtor();
    let trapped = false;
    try {
      if (bundle.levelSav) wasmBundle.set_level_sav(bundle.levelSav);
      if (bundle.levelMetaSav) wasmBundle.set_level_meta_sav(bundle.levelMetaSav);
      if (bundle.worldOptionSav) wasmBundle.set_world_option_sav(bundle.worldOptionSav);
      if (bundle.globalPalStorageSav) {
        wasmBundle.set_global_pal_storage_sav(bundle.globalPalStorageSav);
      }
      for (const p of bundle.playerSavs) {
        wasmBundle.add_player_sav(p.fileName, p.bytes);
      }
      const jsonStr = wasmBundle.parse_to_json();
      const contract = JSON.parse(jsonStr) as ParsedSaveContract;
      contract.worldMeta.parseDurationMs = Math.max(1, Math.round(performance.now() - t0));
      workerScope.postMessage({ requestId, contract });
    } catch (innerErr) {
      if (typeof WebAssembly !== 'undefined' && innerErr instanceof WebAssembly.RuntimeError) {
        trapped = true;
        cachedWasmPromise = null;
        cachedBaseUrl = '';
      }
      throw innerErr;
    } finally {
      if (!trapped) {
        try {
          wasmBundle.free();
        } catch {
          // 防止 wasmBundle.free() 二次异常覆盖真实解析错误
        }
      }
    }
  } catch (err) {
    const fatalWasmTrap =
      typeof WebAssembly !== 'undefined' && err instanceof WebAssembly.RuntimeError;
    if (fatalWasmTrap) {
      cachedWasmPromise = null;
      cachedBaseUrl = '';
    }
    const code =
      (err as { code?: SaveParserWorkerResponse['errorCode'] })?.code ?? 'PARSE_FAILED';
    workerScope.postMessage({
      requestId,
      errorCode: code,
      errorMessage: err instanceof Error ? err.message : String(err),
      fatalWasmTrap,
    });
  }
};
