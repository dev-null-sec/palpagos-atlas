import type { PalSpecies, UniqueBreedingCombo } from '../contracts/game-data.ts';
import { buildSpeciesLookup } from '../workers/base-audit.core.ts';

export interface GenderSpecificBreedingOutcome {
  child: PalSpecies;
  parentAGender: 'Male' | 'Female';
  parentBGender: 'Male' | 'Female';
}

export interface ForwardBreedingPrediction {
  child: PalSpecies | null;
  isUnique: boolean;
  avgRank: number | null;
  isSameSpecies: boolean;
  /** 性别限定组合（如 暗巫猫×火绒狐 依公母产出不同子代）时列出全部分支 */
  genderSpecificOutcomes?: GenderSpecificBreedingOutcome[];
}

export interface ReverseBreedingPair {
  a: PalSpecies;
  b: PalSpecies;
  isUnique: boolean;
  parentAGender?: 'Male' | 'Female';
  parentBGender?: 'Male' | 'Female';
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
  parentAGender?: 'Male' | 'Female';
  parentBGender?: 'Male' | 'Female';
  partnerOwnedCount: number;
  childOwnedCount: number;
  hasEndgamePartner: boolean;
}

export interface BreedingChainStep {
  parentA: PalSpecies;
  parentB: PalSpecies;
  child: PalSpecies;
  isUnique: boolean;
  parentAGender?: 'Male' | 'Female';
  parentBGender?: 'Male' | 'Female';
  partnerOwnedCount: number;
}

export interface BreedingShortestChain {
  id: string;
  steps: BreedingChainStep[];
  totalSteps: number;
  ownedPartnerSteps: number;
  hasEndgamePartner: boolean;
}

export interface ResolvedUniqueCombo {
  parentA: PalSpecies;
  parentB: PalSpecies;
  child: PalSpecies;
  parentAGender?: 'Male' | 'Female';
  parentBGender?: 'Male' | 'Female';
}

export interface BreedingIndex {
  speciesMap: ReturnType<typeof buildSpeciesLookup>;
  allBreedableParents: PalSpecies[];
  regularChildrenPool: PalSpecies[];
  uniquePairMap: Map<string, ResolvedUniqueCombo[]>;
  uniqueCombosResolved: ResolvedUniqueCombo[];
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

function isBetterTiePriority(cand: PalSpecies, best: PalSpecies): boolean {
  const cp = cand.combiDuplicatePriority;
  const bp = best.combiDuplicatePriority;
  if (typeof cp === 'number' && typeof bp === 'number' && cp !== bp) {
    return cp > bp;
  }
  return cand.indexOrder < best.indexOrder;
}

export function createBreedingIndex(
  speciesList: PalSpecies[],
  uniqueCombos: UniqueBreedingCombo[]
): BreedingIndex {
  const speciesMap = buildSpeciesLookup(speciesList);
  const allBreedableParents = speciesList.filter((s) => s.combiRank < 9000);
  const regularChildrenPool = speciesList
    .filter((s) => s.allowRegularBreeding && s.combiRank < 9000)
    .sort((a, b) => {
      if (a.id === b.id) return 0;
      if (a.combiRank !== b.combiRank) return a.combiRank - b.combiRank;
      return isBetterTiePriority(a, b) ? -1 : 1;
    });

  const uniquePairMap = new Map<string, ResolvedUniqueCombo[]>();
  const uniqueCombosResolved: ResolvedUniqueCombo[] = [];
  for (const u of uniqueCombos) {
    const a = speciesMap.get(u.parentA);
    const b = speciesMap.get(u.parentB);
    const c = speciesMap.get(u.child);
    if (!a || !b || !c) continue;
    const entry: ResolvedUniqueCombo = {
      parentA: a,
      parentB: b,
      child: c,
      parentAGender: u.parentAGender,
      parentBGender: u.parentBGender,
    };
    const keyAB = `${a.id.toLowerCase()}|${b.id.toLowerCase()}`;
    const arrAB = uniquePairMap.get(keyAB);
    if (arrAB) arrAB.push(entry);
    else uniquePairMap.set(keyAB, [entry]);

    if (a.id.toLowerCase() !== b.id.toLowerCase()) {
      const keyBA = `${b.id.toLowerCase()}|${a.id.toLowerCase()}`;
      const swapped: ResolvedUniqueCombo = {
        parentA: b,
        parentB: a,
        child: c,
        parentAGender: u.parentBGender,
        parentBGender: u.parentAGender,
      };
      const arrBA = uniquePairMap.get(keyBA);
      if (arrBA) arrBA.push(swapped);
      else uniquePairMap.set(keyBA, [swapped]);
    }
    uniqueCombosResolved.push(entry);
  }

  return {
    speciesMap,
    allBreedableParents,
    regularChildrenPool,
    uniquePairMap,
    uniqueCombosResolved,
  };
}

/** 正向试配：已知亲代 A 与亲代 B，严格按 UE5 1.0/1.1 特殊配方与 CombiRank + CombiDuplicatePriority 规则计算子代 */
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
  const uniqList = index.uniquePairMap.get(`${a.id.toLowerCase()}|${b.id.toLowerCase()}`);
  if (uniqList && uniqList.length > 0) {
    const genderSpecificOutcomes =
      uniqList.length > 1
        ? uniqList
            .filter((u): u is ResolvedUniqueCombo & { parentAGender: 'Male' | 'Female'; parentBGender: 'Male' | 'Female' } =>
              Boolean(u.parentAGender && u.parentBGender)
            )
            .map((u) => ({
              child: u.child,
              parentAGender: u.parentAGender,
              parentBGender: u.parentBGender,
            }))
        : undefined;
    return {
      child: uniqList[0].child,
      isUnique: true,
      avgRank: Math.floor((a.combiRank + b.combiRank + 1) / 2),
      isSameSpecies: a.id === b.id && uniqList[0].child.id === a.id,
      genderSpecificOutcomes: genderSpecificOutcomes?.length ? genderSpecificOutcomes : undefined,
    };
  }
  if (a.combiRank >= 9000 || b.combiRank >= 9000) {
    return { child: null, isUnique: false, avgRank: null, isSameSpecies: a.id === b.id };
  }
  const avgRank = Math.floor((a.combiRank + b.combiRank + 1) / 2);
  let best: PalSpecies | null = null;
  let bestDist = Infinity;
  for (const cand of index.regularChildrenPool) {
    const d = Math.abs(cand.combiRank - avgRank);
    if (d < bestDist || (d === bestDist && (!best || isBetterTiePriority(cand, best)))) {
      bestDist = d;
      best = cand;
    }
  }
  return { child: best, isUnique: false, avgRank, isSameSpecies: a.id === b.id && best?.id === a.id };
}

function buildOwnedCountLookup(ownedCounts: Record<string, number>): (id: string) => number {
  const lowerMap = new Map<string, number>();
  for (const [k, v] of Object.entries(ownedCounts)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      const low = k.toLowerCase();
      lowerMap.set(low, (lowerMap.get(low) ?? 0) + v);
    }
  }
  return (id: string) => lowerMap.get(id.toLowerCase()) ?? 0;
}

/** 反向全量查双亲：返回全部可行 (A, B) 组合（不截断） */
export function findAllParentPairsForTarget(
  targetId: string,
  index: BreedingIndex,
  ownedCounts: Record<string, number>
): ReverseBreedingPair[] {
  const target = index.speciesMap.get(targetId);
  if (!target) return [];

  const getOwned = buildOwnedCountLookup(ownedCounts);
  const rows: ReverseBreedingPair[] = [];
  const seen = new Set<string>();

  const pushPair = (
    a: PalSpecies,
    b: PalSpecies,
    isUnique: boolean,
    parentAGender?: 'Male' | 'Female',
    parentBGender?: 'Male' | 'Female'
  ) => {
    const swapped = a.id > b.id;
    const first = swapped ? b : a;
    const second = swapped ? a : b;
    const firstGender = swapped ? parentBGender : parentAGender;
    const secondGender = swapped ? parentAGender : parentBGender;
    const key = `${first.id}|${second.id}|${firstGender ?? ''}|${secondGender ?? ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    const ownedA = getOwned(first.id);
    const ownedB = getOwned(second.id);
    const score = (
      first.id === second.id
        ? ownedA >= 2
          ? 2
          : ownedA >= 1
            ? 1
            : 0
        : (ownedA > 0 ? 1 : 0) + (ownedB > 0 ? 1 : 0)
    ) as 0 | 1 | 2;
    rows.push({
      a: first,
      b: second,
      isUnique,
      parentAGender: firstGender,
      parentBGender: secondGender,
      ownedA,
      ownedB,
      ownedPairScore: score,
      hasEndgameParent: isEndgameOrRareSpecies(first) || isEndgameOrRareSpecies(second),
      combinedRarity: (first.rarity ?? 5) + (second.rarity ?? 5),
      avgRank: Math.floor((first.combiRank + second.combiRank + 1) / 2),
    });
  };

  // 1. 特殊固定配方优先（所有可同种自交的神兽/特殊亚种均已在 uniqueCombos 中显式声明）
  for (const u of index.uniqueCombosResolved) {
    if (u.child.id === target.id) {
      pushPair(u.parentA, u.parentB, true, u.parentAGender, u.parentBGender);
    }
  }

  // 2. 常规 CombiRank 公式全量配对（排除已在上方带性别标注录入的特殊固定配方，杜绝重复无性别行）
  if (target.allowRegularBreeding && target.combiRank < 9000) {
    const parents = index.allBreedableParents;
    const tRank = target.combiRank;
    for (let i = 0; i < parents.length; i++) {
      const a = parents[i];
      for (let j = i; j < parents.length; j++) {
        const b = parents[j];
        if (Math.abs((a.combiRank + b.combiRank + 1) / 2 - tRank) > 400) continue;
        const pred = predictBreedingChild(a.id, b.id, index);
        if (!pred.isUnique && pred.child?.id === target.id) {
          pushPair(a, b, false);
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
  const getOwned = buildOwnedCountLookup(ownedCounts);
  const rows: SingleParentOffspringRow[] = [];
  for (const partner of index.allBreedableParents) {
    const pred = predictBreedingChild(a.id, partner.id, index);
    if (!pred.child) continue;
    const outcomes: Array<{
      child: PalSpecies;
      parentAGender?: 'Male' | 'Female';
      parentBGender?: 'Male' | 'Female';
    }> = pred.genderSpecificOutcomes?.length
      ? pred.genderSpecificOutcomes
      : [{ child: pred.child }];
    for (const out of outcomes) {
      rows.push({
        partner,
        child: out.child,
        isUnique: pred.isUnique,
        parentAGender: out.parentAGender,
        parentBGender: out.parentBGender,
        partnerOwnedCount: getOwned(partner.id),
        childOwnedCount: getOwned(out.child.id),
        hasEndgamePartner: isEndgameOrRareSpecies(partner),
      });
    }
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
  const getOwned = buildOwnedCountLookup(ownedCounts);
  if (source.id === target.id) {
    const selfPred = predictBreedingChild(source.id, source.id, index);
    if (selfPred.child?.id !== source.id) return [];
    return [
      {
        id: `same-${source.id}`,
        steps: [
          {
            parentA: source,
            parentB: source,
            child: source,
            isUnique: selfPred.isUnique,
            partnerOwnedCount: getOwned(source.id),
          },
        ],
        totalSteps: 1,
        ownedPartnerSteps: getOwned(source.id) >= 2 ? 1 : 0,
        hasEndgamePartner: isEndgameOrRareSpecies(source),
      },
    ];
  }

  const maxDepth = Math.max(1, Math.min(4, options.maxDepth ?? 4));
  const maxResults = Math.max(1, Math.min(12, options.maxResults ?? 6));
  const preferOwned = options.preferOwnedPartners ?? true;
  const excludeEndgame = options.excludeEndgamePartners ?? false;

  const allowedPartners = index.allBreedableParents.filter(
    (p) => !excludeEndgame || !isEndgameOrRareSpecies(p) || getOwned(p.id) > 0
  );

  // 为每个物种按最优搭档排序后缓存出边（每条边 (curr -> child) 保留最多 2 个最佳搭档，避免重复爆炸）
  const edgeCache = new Map<string, BreedingChainStep[]>();
  const getOutgoingEdges = (curr: PalSpecies): BreedingChainStep[] => {
    const cached = edgeCache.get(curr.id);
    if (cached) return cached;
    const byChild = new Map<string, BreedingChainStep[]>();
    for (const partner of allowedPartners) {
      const pred = predictBreedingChild(curr.id, partner.id, index);
      if (!pred.child) continue;
      const outcomes: Array<{
        child: PalSpecies;
        parentAGender?: 'Male' | 'Female';
        parentBGender?: 'Male' | 'Female';
      }> = pred.genderSpecificOutcomes?.length
        ? pred.genderSpecificOutcomes
        : [{ child: pred.child }];
      for (const out of outcomes) {
        const ch = out.child;
        if (ch.id === curr.id) continue;
        const step: BreedingChainStep = {
          parentA: curr,
          parentB: partner,
          child: ch,
          isUnique: pred.isUnique,
          parentAGender: out.parentAGender,
          parentBGender: out.parentBGender,
          partnerOwnedCount: getOwned(partner.id),
        };
        const arr = byChild.get(ch.id);
        if (arr) arr.push(step);
        else byChild.set(ch.id, [step]);
      }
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
          const sig = nextSteps
            .map((s) => `${s.parentA.id}${s.parentAGender ?? ''}+${s.parentB.id}${s.parentBGender ?? ''}=${s.child.id}`)
            .join('>');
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
