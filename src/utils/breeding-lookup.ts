import type { PalSpecies, UniqueBreedingCombo } from '../contracts/game-data.ts';
import { buildSpeciesLookup } from '../workers/base-audit.core.ts';

export interface ForwardBreedingPrediction {
  child: PalSpecies | null;
  isUnique: boolean;
  avgRank: number | null;
  isSameSpecies: boolean;
}

export interface ReverseBreedingPair {
  a: PalSpecies;
  b: PalSpecies;
  isUnique: boolean;
  ownedA: number;
  ownedB: number;
  ownedPairScore: 0 | 1 | 2;
  hasEndgameParent: boolean;
  combinedRarity: number;
  avgRank: number;
}

export interface SingleParentOffspringRow {
  partner: PalSpecies;
  child: PalSpecies;
  isUnique: boolean;
  partnerOwnedCount: number;
  childOwnedCount: number;
  hasEndgamePartner: boolean;
}

export interface BreedingChainStep {
  parentA: PalSpecies;
  parentB: PalSpecies;
  child: PalSpecies;
  isUnique: boolean;
  partnerOwnedCount: number;
}

export interface BreedingShortestChain {
  id: string;
  steps: BreedingChainStep[];
  totalSteps: number;
  ownedPartnerSteps: number;
  hasEndgamePartner: boolean;
}

export interface BreedingIndex {
  speciesMap: ReturnType<typeof buildSpeciesLookup>;
  allBreedableParents: PalSpecies[];
  regularChildrenPool: PalSpecies[];
  uniquePairMap: Map<string, PalSpecies>;
  uniqueCombosResolved: Array<{ parentA: PalSpecies; parentB: PalSpecies; child: PalSpecies }>;
}

/** 判定物种是否属于传说/高难终局/联动物种（用于「排除难抓传说亲代」开关） */
export function isEndgameOrRareSpecies(sp: PalSpecies): boolean {
  if (!sp.allowRegularBreeding && sp.combiRank <= 220) return true;
  if ((sp.rarity ?? 1) >= 18) return true;
  if (sp.combiRank <= 120) return true;
  return false;
}

/** 解析图鉴编号数字用于稳定排序（如 "100" -> 100, "005B" -> 5.1） */
export function parseZukanSortKey(zukanIndex: string | undefined, fallbackOrder = 9999): number {
  if (!zukanIndex) return fallbackOrder;
  const m = String(zukanIndex).trim().match(/^(\d+)([A-Za-z]?)$/);
  if (!m) return fallbackOrder;
  const base = Number.parseInt(m[1], 10);
  const suffix = m[2] ? (m[2].toUpperCase().charCodeAt(0) - 64) * 0.01 : 0;
  return base + suffix;
}

export function createBreedingIndex(
  speciesList: PalSpecies[],
  uniqueCombos: UniqueBreedingCombo[]
): BreedingIndex {
  const speciesMap = buildSpeciesLookup(speciesList);
  const allBreedableParents = speciesList.filter((s) => s.combiRank < 9000);
  const regularChildrenPool = speciesList
    .filter((s) => s.allowRegularBreeding && s.combiRank < 9000)
    .sort((a, b) => a.combiRank - b.combiRank || a.indexOrder - b.indexOrder);

  const uniquePairMap = new Map<string, PalSpecies>();
  const uniqueCombosResolved: Array<{ parentA: PalSpecies; parentB: PalSpecies; child: PalSpecies }> = [];
  for (const u of uniqueCombos) {
    const a = speciesMap.get(u.parentA);
    const b = speciesMap.get(u.parentB);
    const c = speciesMap.get(u.child);
    if (!a || !b || !c) continue;
    uniquePairMap.set(`${a.id.toLowerCase()}|${b.id.toLowerCase()}`, c);
    uniquePairMap.set(`${b.id.toLowerCase()}|${a.id.toLowerCase()}`, c);
    uniqueCombosResolved.push({ parentA: a, parentB: b, child: c });
  }

  return {
    speciesMap,
    allBreedableParents,
    regularChildrenPool,
    uniquePairMap,
    uniqueCombosResolved,
  };
}

/** 正向试配：已知亲代 A 与亲代 B，依据特殊配方与 CombiRank 均值规则计算子代 */
export function predictBreedingChild(
  idA: string,
  idB: string,
  index: BreedingIndex
): ForwardBreedingPrediction {
  const a = index.speciesMap.get(idA);
  const b = index.speciesMap.get(idB);
  if (!a || !b) {
    return { child: null, isUnique: false, avgRank: null, isSameSpecies: false };
  }
  const uniq = index.uniquePairMap.get(`${a.id.toLowerCase()}|${b.id.toLowerCase()}`);
  if (uniq) {
    return {
      child: uniq,
      isUnique: true,
      avgRank: Math.floor((a.combiRank + b.combiRank + 1) / 2),
      isSameSpecies: a.id === b.id,
    };
  }
  if (a.id === b.id) {
    return { child: a, isUnique: false, avgRank: a.combiRank, isSameSpecies: true };
  }
  if (a.combiRank >= 9000 || b.combiRank >= 9000) {
    return { child: null, isUnique: false, avgRank: null, isSameSpecies: false };
  }
  const avgRank = Math.floor((a.combiRank + b.combiRank + 1) / 2);
  let best: PalSpecies | null = null;
  let bestDist = Infinity;
  for (const cand of index.regularChildrenPool) {
    const d = Math.abs(cand.combiRank - avgRank);
    if (d < bestDist) {
      bestDist = d;
      best = cand;
    }
  }
  return { child: best, isUnique: false, avgRank, isSameSpecies: false };
}

/** 反向全量查双亲：返回全部可行 (A, B) 组合（不截断） */
export function findAllParentPairsForTarget(
  targetId: string,
  index: BreedingIndex,
  ownedCounts: Record<string, number>
): ReverseBreedingPair[] {
  const target = index.speciesMap.get(targetId);
  if (!target) return [];

  const rows: ReverseBreedingPair[] = [];
  const seen = new Set<string>();

  const pushPair = (a: PalSpecies, b: PalSpecies, isUnique: boolean) => {
    const [first, second] = a.id <= b.id ? [a, b] : [b, a];
    const key = `${first.id}|${second.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    const ownedA = ownedCounts[first.id] ?? 0;
    const ownedB = ownedCounts[second.id] ?? 0;
    const score = ((ownedA > 0 ? 1 : 0) + (ownedB > 0 ? 1 : 0)) as 0 | 1 | 2;
    rows.push({
      a: first,
      b: second,
      isUnique,
      ownedA,
      ownedB,
      ownedPairScore: score,
      hasEndgameParent: isEndgameOrRareSpecies(first) || isEndgameOrRareSpecies(second),
      combinedRarity: (first.rarity ?? 5) + (second.rarity ?? 5),
      avgRank: Math.floor((first.combiRank + second.combiRank + 1) / 2),
    });
  };

  // 1. 特殊固定配方优先
  for (const u of index.uniqueCombosResolved) {
    if (u.child.id === target.id) {
      pushPair(u.parentA, u.parentB, true);
    }
  }

  // 2. 同种自交始终合法（只要不是特殊排除的不可配物种）
  if (target.combiRank < 9000) {
    const samePred = predictBreedingChild(target.id, target.id, index);
    if (samePred.child?.id === target.id) {
      pushPair(target, target, samePred.isUnique);
    }
  }

  // 3. 常规 CombiRank 公式全量配对（支持不可常规出生但可当亲代的物种，如传说帕鲁当亲代生普通宠）
  if (target.allowRegularBreeding && target.combiRank < 9000) {
    const parents = index.allBreedableParents;
    const tRank = target.combiRank;
    for (let i = 0; i < parents.length; i++) {
      const a = parents[i];
      for (let j = i; j < parents.length; j++) {
        const b = parents[j];
        if (Math.abs((a.combiRank + b.combiRank + 1) / 2 - tRank) > 130) continue;
        const pred = predictBreedingChild(a.id, b.id, index);
        if (pred.child?.id === target.id) {
          pushPair(a, b, pred.isUnique);
        }
      }
    }
  }

  return rows;
}

/** 单亲全推演：给定亲代 A，列出它与不同搭档能生出的全部子代 */
export function findAllOffspringForParent(
  parentAId: string,
  index: BreedingIndex,
  ownedCounts: Record<string, number>
): SingleParentOffspringRow[] {
  const a = index.speciesMap.get(parentAId);
  if (!a || a.combiRank >= 9000) return [];
  const rows: SingleParentOffspringRow[] = [];
  for (const partner of index.allBreedableParents) {
    const pred = predictBreedingChild(a.id, partner.id, index);
    if (!pred.child) continue;
    rows.push({
      partner,
      child: pred.child,
      isUnique: pred.isUnique,
      partnerOwnedCount: ownedCounts[partner.id] ?? 0,
      childOwnedCount: ownedCounts[pred.child.id] ?? 0,
      hasEndgamePartner: isEndgameOrRareSpecies(partner),
    });
  }
  return rows;
}

/**
 * 最短跨代桥接（A -> B，对标 Paldb / Palpedia 最短传词条路径）：
 * 使用分层 BFS 在 1~maxDepth 步内找出从起始物种 A 繁育到目标物种 B 的最短公式链。
 */
export function findShortestBreedingChains(
  sourceId: string,
  targetId: string,
  index: BreedingIndex,
  ownedCounts: Record<string, number>,
  options: {
    maxDepth?: number;
    maxResults?: number;
    preferOwnedPartners?: boolean;
    excludeEndgamePartners?: boolean;
  } = {}
): BreedingShortestChain[] {
  const source = index.speciesMap.get(sourceId);
  const target = index.speciesMap.get(targetId);
  if (!source || !target) return [];
  if (source.id === target.id) {
    return [
      {
        id: `same-${source.id}`,
        steps: [
          {
            parentA: source,
            parentB: source,
            child: source,
            isUnique: false,
            partnerOwnedCount: ownedCounts[source.id] ?? 0,
          },
        ],
        totalSteps: 1,
        ownedPartnerSteps: (ownedCounts[source.id] ?? 0) > 0 ? 1 : 0,
        hasEndgamePartner: isEndgameOrRareSpecies(source),
      },
    ];
  }

  const maxDepth = Math.max(1, Math.min(4, options.maxDepth ?? 4));
  const maxResults = Math.max(1, Math.min(12, options.maxResults ?? 6));
  const preferOwned = options.preferOwnedPartners ?? true;
  const excludeEndgame = options.excludeEndgamePartners ?? false;

  const allowedPartners = index.allBreedableParents.filter(
    (p) => !excludeEndgame || !isEndgameOrRareSpecies(p) || (ownedCounts[p.id] ?? 0) > 0
  );

  // 为每个物种按最优搭档排序后缓存出边（每条边 (curr -> child) 保留最多 2 个最佳搭档，避免重复爆炸）
  const edgeCache = new Map<string, BreedingChainStep[]>();
  const getOutgoingEdges = (curr: PalSpecies): BreedingChainStep[] => {
    const cached = edgeCache.get(curr.id);
    if (cached) return cached;
    const byChild = new Map<string, BreedingChainStep[]>();
    for (const partner of allowedPartners) {
      const pred = predictBreedingChild(curr.id, partner.id, index);
      if (!pred.child || pred.child.id === curr.id) continue;
      const step: BreedingChainStep = {
        parentA: curr,
        parentB: partner,
        child: pred.child,
        isUnique: pred.isUnique,
        partnerOwnedCount: ownedCounts[partner.id] ?? 0,
      };
      const arr = byChild.get(pred.child.id);
      if (arr) arr.push(step);
      else byChild.set(pred.child.id, [step]);
    }
    const bestEdges: BreedingChainStep[] = [];
    for (const candidates of byChild.values()) {
      candidates.sort((x, y) => {
        if (preferOwned) {
          const ox = x.partnerOwnedCount > 0 ? 1 : 0;
          const oy = y.partnerOwnedCount > 0 ? 1 : 0;
          if (oy !== ox) return oy - ox;
        }
        const ex = isEndgameOrRareSpecies(x.parentB) ? 1 : 0;
        const ey = isEndgameOrRareSpecies(y.parentB) ? 1 : 0;
        if (ex !== ey) return ex - ey;
        return (x.parentB.rarity ?? 5) - (y.parentB.rarity ?? 5) || x.parentB.indexOrder - y.parentB.indexOrder;
      });
      // 目标直达边保留前 3 个可选搭档，中间过渡边保留最优 1 个
      const keep = candidates[0].child.id === target.id ? 3 : 1;
      bestEdges.push(...candidates.slice(0, keep));
    }
    edgeCache.set(curr.id, bestEdges);
    return bestEdges;
  };

  interface QueueNode {
    species: PalSpecies;
    steps: BreedingChainStep[];
  }

  let frontier: QueueNode[] = [{ species: source, steps: [] }];
  const visitedDepth = new Map<string, number>([[source.id, 0]]);
  const found: BreedingShortestChain[] = [];
  let shortestDepthFound: number | null = null;

  for (let depth = 1; depth <= maxDepth; depth++) {
    if (shortestDepthFound !== null && depth > shortestDepthFound) break;
    const nextFrontier: QueueNode[] = [];
    const seenNextSpecies = new Map<string, number>();

    for (const node of frontier) {
      const edges = getOutgoingEdges(node.species);
      for (const step of edges) {
        const nextSteps = [...node.steps, step];
        if (step.child.id === target.id) {
          shortestDepthFound = depth;
          const ownedPartnerSteps = nextSteps.filter((s) => s.partnerOwnedCount > 0).length;
          const hasEndgamePartner = nextSteps.some((s) => isEndgameOrRareSpecies(s.parentB));
          const sig = nextSteps.map((s) => `${s.parentA.id}+${s.parentB.id}=${s.child.id}`).join('>');
          if (!found.some((f) => f.id === sig)) {
            found.push({
              id: sig,
              steps: nextSteps,
              totalSteps: depth,
              ownedPartnerSteps,
              hasEndgamePartner,
            });
          }
          continue;
        }
        if (shortestDepthFound !== null || depth === maxDepth) continue;
        const prevD = visitedDepth.get(step.child.id);
        if (prevD !== undefined && prevD < depth) continue;
        const countAtDepth = seenNextSpecies.get(step.child.id) ?? 0;
        if (countAtDepth >= 2) continue;
        seenNextSpecies.set(step.child.id, countAtDepth + 1);
        visitedDepth.set(step.child.id, depth);
        nextFrontier.push({ species: step.child, steps: nextSteps });
      }
    }
    frontier = nextFrontier;
  }

  found.sort(
    (a, b) =>
      a.totalSteps - b.totalSteps ||
      b.ownedPartnerSteps - a.ownedPartnerSteps ||
      Number(a.hasEndgamePartner) - Number(b.hasEndgamePartner)
  );
  return found.slice(0, maxResults);
}
