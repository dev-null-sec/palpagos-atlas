import type { BreedingSolveRequest, BreedingSolveResult } from '../contracts/workers';
import { solveBreedingCore, type BreedingSolveBudgetOptions } from './breeding-solver.core';

export interface BreedingWorkerRequestMessage {
  requestId: number;
  request: BreedingSolveRequest;
  options?: BreedingSolveBudgetOptions;
}

export interface BreedingWorkerResponseMessage {
  requestId: number;
  result?: BreedingSolveResult;
  error?: string;
}

const workerScope = self as unknown as {
  onmessage: ((ev: MessageEvent<BreedingWorkerRequestMessage>) => void) | null;
  postMessage: (msg: BreedingWorkerResponseMessage) => void;
};

workerScope.onmessage = (event: MessageEvent<BreedingWorkerRequestMessage>) => {
  const { requestId, request, options } = event.data;
  try {
    const result = solveBreedingCore(request, options);
    workerScope.postMessage({ requestId, result });
  } catch (err) {
    workerScope.postMessage({
      requestId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
