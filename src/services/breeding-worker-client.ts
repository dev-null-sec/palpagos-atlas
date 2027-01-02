import type { BreedingSolveRequest, BreedingSolveResult } from '@/contracts/workers';
import { solveBreedingCore, type BreedingSolveBudgetOptions } from '@/workers/breeding-solver.core';
import type {
  BreedingWorkerRequestMessage,
  BreedingWorkerResponseMessage,
} from '@/workers/breeding-solver.worker';

/**
 * 剥离 Vue 3 响应式 Proxy，避免 Worker postMessage 触发 DataCloneError。
 */
function stripReactivity(req: BreedingSolveRequest): BreedingSolveRequest {
  return {
    targetSpeciesId: req.targetSpeciesId,
    requiredPassiveIds: [...req.requiredPassiveIds],
    preferredPassiveIds: req.preferredPassiveIds ? [...req.preferredPassiveIds] : undefined,
    requiredActiveSkillId: req.requiredActiveSkillId,
    inventoryOnly: req.inventoryOnly,
    maxGenerations: req.maxGenerations,
    prioritizeHighIv: req.prioritizeHighIv,
    ownedPals: req.ownedPals.map((p) => ({
      instanceId: p.instanceId,
      speciesId: p.speciesId,
      nickname: p.nickname,
      level: p.level,
      gender: p.gender,
      condensationStar: p.condensationStar,
      awakeningTier: p.awakeningTier,
      isMutated: p.isMutated,
      mutationTag: p.mutationTag,
      isLucky: p.isLucky,
      isBoss: p.isBoss,
      favoriteIndex: p.favoriteIndex,
      isOnExpedition: p.isOnExpedition,
      ivs: {
        hp: p.ivs.hp,
        shot: p.ivs.shot,
        melee: p.ivs.melee,
        defense: p.ivs.defense,
      },
      equippedActiveSkills: [...p.equippedActiveSkills],
      passiveIds: [...p.passiveIds],
      workSuitabilityBonus: p.workSuitabilityBonus ? { ...p.workSuitabilityBonus } : undefined,
      san: p.san,
      hunger: p.hunger,
      ownerPlayerUid: p.ownerPlayerUid,
      guildId: p.guildId,
      location: { ...p.location },
    })),
    speciesList: req.speciesList.map((s) => ({
      ...s,
      elements: [...s.elements],
      workSuitability: { ...s.workSuitability },
      learnset: s.learnset ? s.learnset.map((l) => ({ ...l })) : undefined,
    })),
    uniqueCombos: req.uniqueCombos.map((u) => ({ ...u })),
  };
}

class WorkerUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WorkerUnavailableError';
  }
}

const BREEDING_WORKER_TIMEOUT_MS = 15_000;

let sharedWorker: Worker | null = null;
let workerFailed = false;
let workerRespondedOnce = false;
let nextRequestId = 1;
const pendingResolvers = new Map<
  number,
  {
    resolve: (r: BreedingSolveResult) => void;
    reject: (err: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }
>();

function rejectAllBreedingPending(err: Error): void {
  for (const [, entry] of pendingResolvers) {
    clearTimeout(entry.timer);
    entry.reject(err);
  }
  pendingResolvers.clear();
}

function getBreedingWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined') {
    return null;
  }
  if (sharedWorker) {
    return sharedWorker;
  }
  try {
    const worker = new Worker(new URL('../workers/breeding-solver.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (event: MessageEvent<BreedingWorkerResponseMessage>) => {
      if (sharedWorker !== worker) return;
      workerRespondedOnce = true;
      const { requestId, result, error } = event.data;
      const entry = pendingResolvers.get(requestId);
      if (!entry) return;
      clearTimeout(entry.timer);
      pendingResolvers.delete(requestId);
      if (error || !result) {
        entry.reject(new Error(error ?? 'Breeding Worker 返回空结果'));
      } else {
        entry.resolve(result);
      }
    };
    worker.onmessageerror = () => {
      if (sharedWorker !== worker) return;
      sharedWorker = null;
      try {
        worker.terminate();
      } catch {
        // ignore
      }
      rejectAllBreedingPending(new WorkerUnavailableError('Worker 消息反序列化失败'));
    };
    worker.onerror = () => {
      if (sharedWorker !== worker) return;
      // 仅在首次加载阶段失败（例如离线 file:// 源禁止加载 module Worker）时永久降级至同源纯算法
      if (!workerRespondedOnce) {
        workerFailed = true;
      }
      sharedWorker = null;
      try {
        worker.terminate();
      } catch {
        // ignore
      }
      rejectAllBreedingPending(new WorkerUnavailableError('Worker 加载或运行受限'));
    };
    sharedWorker = worker;
    return worker;
  } catch {
    workerFailed = true;
    return null;
  }
}

/**
 * 浏览器端优先在独立 Web Worker 中执行多代配种求解；
 * 在非浏览器环境（Node 单测）或受限 file:// 协议下自动回退至同源核心算法。
 */
export async function solveBreedingInWorker(
  req: BreedingSolveRequest,
  options?: BreedingSolveBudgetOptions
): Promise<BreedingSolveResult> {
  const plainReq = stripReactivity(req);
  const plainOptions: BreedingSolveBudgetOptions | undefined = options
    ? {
        timeBudgetMs: options.timeBudgetMs,
        nodeBudget: options.nodeBudget,
        maxRoutes: options.maxRoutes,
        passiveLabels: options.passiveLabels ? { ...options.passiveLabels } : undefined,
        activeSkillLabel: options.activeSkillLabel,
      }
    : undefined;
  const worker = getBreedingWorker();
  if (!worker) {
    return solveBreedingCore(plainReq, plainOptions);
  }

  const requestId = nextRequestId++;
  try {
    return await new Promise<BreedingSolveResult>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (!pendingResolvers.has(requestId)) return;
        if (sharedWorker === worker) {
          sharedWorker = null;
        }
        try {
          worker.terminate();
        } catch {
          // ignore
        }
        rejectAllBreedingPending(new Error('Breeding Worker 求解超时'));
      }, BREEDING_WORKER_TIMEOUT_MS);

      pendingResolvers.set(requestId, { resolve, reject, timer });
      const msg: BreedingWorkerRequestMessage = {
        requestId,
        request: plainReq,
        options: plainOptions,
      };
      try {
        worker.postMessage(msg);
      } catch (postErr) {
        clearTimeout(timer);
        pendingResolvers.delete(requestId);
        reject(
          new WorkerUnavailableError(
            postErr instanceof Error ? postErr.message : String(postErr)
          )
        );
      }
    });
  } catch (err) {
    if (err instanceof WorkerUnavailableError) {
      return solveBreedingCore(plainReq, plainOptions);
    }
    throw err;
  }
}

export function disposeBreedingWorker(): void {
  if (sharedWorker) {
    sharedWorker.terminate();
    sharedWorker = null;
  }
  if (pendingResolvers.size > 0) {
    rejectAllBreedingPending(new Error('Breeding Worker 已释放'));
  }
}
