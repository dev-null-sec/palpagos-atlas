import type { BreedingSolveRequest, BreedingSolveResult } from '../contracts/workers';
import { solveBreedingCore } from './breeding-solver.core';

export interface BreedingWorkerRequestMessage {
  requestId: number;
  request: BreedingSolveRequest;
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
  const { requestId, request } = event.data;
  try {
    const result = solveBreedingCore(request);
    workerScope.postMessage({ requestId, result });
  } catch (err) {
    workerScope.postMessage({
      requestId,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
