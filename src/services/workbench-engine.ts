import { WORK_META } from '@/utils/work-icons';
import type { GameDataBundle, MapMarker, SupremeBossAuditProfile, WorkSuitabilityType } from '@/contracts/game-data';
import type { ParsedPalInstance } from '@/contracts/save-schema';
import type {
  BaseAuditRequest,
  BaseAuditResult,
  BreedingSolveRequest,
  BreedingSolveResult,
  FastTravelGroupedStop,
  FastTravelGroupRequest,
  FastTravelGroupResult,
  SaveInputFileBundle,
  SupremeReadinessResult,
  WorkSuitabilityGap,
} from '@/contracts/workers';

const WORK_LEVEL_WEIGHT: Record<number, number> = {
  1: 1,
  2: 2.5,
  3: 6,
  4: 15,
  5: 30,
};

/**
 * 递归识别拖入的文件与文件夹（支持玩家直接把整个世界目录拖进网页，自动归位 4 份离散文件）
 */
export async function collectSaveBundleFromDataTransfer(
  dt: DataTransfer,
  prevBundle?: SaveInputFileBundle
): Promise<{ bundle: SaveInputFileBundle; detectedNames: string[] }> {
  const bundle: SaveInputFileBundle = {
    levelSav: prevBundle?.levelSav,
    levelMetaSav: prevBundle?.levelMetaSav,
    worldOptionSav: prevBundle?.worldOptionSav,
    playerSavs: [...(prevBundle?.playerSavs ?? [])],
    globalPalStorageSav: prevBundle?.globalPalStorageSav,
  };
  const detectedNames: string[] = [];

  const allFiles: Array<{ relPath: string; file: File }> = [];

  async function walkEntry(entry: FileSystemEntry, prefix = ''): Promise<void> {
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) =>
        (entry as FileSystemFileEntry).file(resolve, reject)
      );
      allFiles.push({ relPath: `${prefix}${entry.name}`, file });
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      const entries = await new Promise<FileSystemEntry[]>((resolve, reject) =>
        reader.readEntries(resolve, reject)
      );
      for (const child of entries) {
        if (child.name === 'backup' || child.name === 'Palworld-Pal-Editor-Backup') continue;
        await walkEntry(child, `${prefix}${entry.name}/`);
      }
    }
  }

  const items = Array.from(dt.items ?? []);
  const entries = items
    .map((it) => it.webkitGetAsEntry?.())
    .filter((e): e is FileSystemEntry => Boolean(e));

  if (entries.length > 0) {
    for (const ent of entries) {
      await walkEntry(ent);
    }
  } else {
    for (const f of Array.from(dt.files)) {
      allFiles.push({ relPath: f.name, file: f });
    }
  }

  for (const { relPath, file } of allFiles) {
    const lower = file.name.toLowerCase();
    const pathLower = relPath.toLowerCase();
    if (!lower.endsWith('.sav')) continue;
    detectedNames.push(relPath);

    if (lower === 'level.sav') {
      bundle.levelSav = file;
    } else if (lower === 'levelmeta.sav') {
      bundle.levelMetaSav = file;
    } else if (lower === 'worldoption.sav') {
      bundle.worldOptionSav = file;
    } else if (lower === 'globalpalstorage.sav') {
      bundle.globalPalStorageSav = file;
    } else if (pathLower.includes('players/') || /^[0-9a-f]{32}\.sav$/i.test(file.name)) {
      const idx = bundle.playerSavs.findIndex((p) => p.fileName === file.name);
      if (idx >= 0) bundle.playerSavs[idx] = { fileName: file.name, bytes: file };
      else bundle.playerSavs.push({ fileName: file.name, bytes: file });
    }
  }

  return { bundle, detectedNames };
}

export async function solveBreedingPath(req: BreedingSolveRequest): Promise<BreedingSolveResult> {
  const t0 = performance.now();
  const targetSpecies = req.speciesList.find((s) => s.id === req.targetSpeciesId);
  const candidatePool = req.ownedPals.filter((p) =>
    p.passiveIds.some((id) => req.requiredPassiveIds.includes(id))
  );

  const male = candidatePool.find((p) => p.gender === 'Male') ?? req.ownedPals.find((p) => p.gender === 'Male');
  const female =
    candidatePool.find((p) => p.gender === 'Female') ?? req.ownedPals.find((p) => p.gender === 'Female');

  if (!targetSpecies || !male || !female) {
    return {
      elapsedMs: Math.round(performance.now() - t0),
      truncatedByBudget: false,
      routes: [],
      note: '当前筛选条件下暂无可用异性胚子（真实 Worker 接入后将按 4 代上限剪枝求解）。',
    };
  }

  return {
    elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
    truncatedByBudget: false,
    note: '当前为前端骨架演示路径；协作者接入按物种去重剪枝的 Worker 后将返回真实最优繁育树。',
    routes: [
      {
        planId: 'skeleton-demo-plan-1',
        totalGenerations: 2,
        estimatedTotalCakes: 14,
        overallScore: 92,
        missingWildSpeciesIds: [],
        nodes: [
          {
            stepId: 'leaf-a',
            generation: 0,
            speciesId: male.speciesId,
            sourcePal: male,
            expectedPassives: male.passiveIds,
            estimatedStepProbability: 1,
            estimatedCakes: 0,
          },
          {
            stepId: 'leaf-b',
            generation: 0,
            speciesId: female.speciesId,
            sourcePal: female,
            expectedPassives: female.passiveIds,
            estimatedStepProbability: 1,
            estimatedCakes: 0,
          },
          {
            stepId: 'target-final',
            generation: 1,
            speciesId: targetSpecies.id,
            parentAStepId: 'leaf-a',
            parentBStepId: 'leaf-b',
            expectedPassives: req.requiredPassiveIds,
            estimatedStepProbability: 0.14,
            estimatedCakes: 14,
          },
        ],
      },
    ],
  };
}

/**
 * 据点红灯体检仪 + 闲置高阶替补筛选（不做破坏玩家专精据点的黑盒自动全替换）
 */
export async function auditBaseCamp(req: BaseAuditRequest): Promise<BaseAuditResult> {
  const { baseCamp, candidatePals, gameData, focus } = req;
  const speciesMap = new Map(gameData.species.map((s) => [s.id, s]));
  const passiveMap = new Map(gameData.passives.map((p) => [p.id, p]));
  const facilityMap = new Map(gameData.facilities.map((f) => [f.id, f]));

  const currentWorkers = candidatePals.filter((p) => baseCamp.workerPalIds.includes(p.instanceId));
  const idleCandidates = candidatePals.filter(
    (p) => !baseCamp.workerPalIds.includes(p.instanceId) && !req.lockedOtherBasePalIds.includes(p.instanceId)
  );

  const demandMap = new Map<WorkSuitabilityType, { minLv: number; slots: number }>();
  for (const placed of baseCamp.facilities) {
    const def = facilityMap.get(placed.objectId);
    if (!def?.requiredWork) continue;
    const prev = demandMap.get(def.requiredWork);
    demandMap.set(def.requiredWork, {
      minLv: Math.max(prev?.minLv ?? 1, def.minWorkLevel ?? 1),
      slots: (prev?.slots ?? 0) + def.slots,
    });
  }

  const workBreakdown: WorkSuitabilityGap[] = [];
  for (const [workType, demand] of demandMap.entries()) {
    let maxLv = 0;
    let totalScore = 0;
    let nightWorkers = 0;
    let dayWorkers = 0;

    for (const worker of currentWorkers) {
      const sp = speciesMap.get(worker.speciesId);
      if (!sp) continue;
      const baseLv = sp.workSuitability[workType] ?? 0;
      const bonusLv = (worker.condensationStar === 4 ? 1 : 0) + (worker.workSuitabilityBonus?.[workType] ?? 0);
      const effectiveLv = baseLv > 0 ? Math.min(5, baseLv + bonusLv) : 0;
      if (effectiveLv > 0) {
        dayWorkers++;
        maxLv = Math.max(maxLv, effectiveLv);
        totalScore += WORK_LEVEL_WEIGHT[effectiveLv] ?? 1;
        const isNightActive =
          sp.isNocturnal || worker.passiveIds.some((pid) => passiveMap.get(pid)?.effects.grantsNocturnal);
        if (isNightActive) nightWorkers++;
      }
    }

    const nightRatio = dayWorkers > 0 ? nightWorkers / dayWorkers : 0;
    let status: WorkSuitabilityGap['status'] = 'ok';
    if (dayWorkers === 0) status = 'missing';
    else if (maxLv < demand.minLv) status = 'understaffed';
    else if (focus === 'nocturnal_24h' && nightRatio < 0.5) status = 'night_halt';

    // 为该项工作筛选前 3 只闲置高阶替补（供玩家自己决定换不换）
    const topIdleCandidates = idleCandidates
      .map((pal) => {
        const sp = speciesMap.get(pal.speciesId);
        if (!sp) return null;
        const baseLv = sp.workSuitability[workType] ?? 0;
        if (baseLv <= 0) return null;
        const effectiveLv = Math.min(5, baseLv + (pal.condensationStar === 4 ? 1 : 0));
        const isNocturnal =
          sp.isNocturnal || pal.passiveIds.some((pid) => Boolean(passiveMap.get(pid)?.effects.grantsNocturnal));
        const score = effectiveLv * 10 + (isNocturnal && focus === 'nocturnal_24h' ? 8 : 0);
        return {
          pal,
          effectiveLevel: effectiveLv,
          isNocturnal,
          score,
          reason: `Lv.${effectiveLv}${isNocturnal ? ' · 夜行不断工' : ''}`,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(({ pal, effectiveLevel, isNocturnal, reason }) => ({
        pal,
        effectiveLevel,
        isNocturnal,
        reason,
      }));

    workBreakdown.push({
      workType,
      requiredMinLevel: demand.minLv,
      demandSlots: demand.slots,
      currentMaxLevel: maxLv,
      currentTotalScore: Number(totalScore.toFixed(1)),
      nightCoverageRatio: Number(nightRatio.toFixed(2)),
      status,
      topIdleCandidates,
    });
  }

  const alerts: BaseAuditResult['alerts'] = [];
  if (baseCamp.palBedCount < currentWorkers.length) {
    alerts.push({
      severity: 'error',
      title: '床位不足',
      detail: `当前在岗 ${currentWorkers.length} 只，但仅有 ${baseCamp.palBedCount} 张床，易触发 SAN 下跌。`,
    });
  }
  const missingWorks = workBreakdown.filter((w) => w.status === 'missing');
  if (missingWorks.length > 0) {
    alerts.push({
      severity: 'warn',
      title: `${missingWorks.length} 项工种红灯空缺`,
      detail: `当前无人负责：${missingWorks.map((m) => WORK_META[m.workType]?.labelZh ?? m.workType).join('、')}，可在下方直接挑选闲置替补。`,
    });
  }

  const okCount = workBreakdown.filter((w) => w.status === 'ok').length;
  const healthScore =
    workBreakdown.length === 0 ? 100 : Math.max(20, Math.round((okCount / workBreakdown.length) * 100));

  return {
    baseCampId: baseCamp.baseCampId,
    healthScore,
    alerts,
    workBreakdown,
  };
}

/**
 * 按最近传送点分组 + 直线距离排序（契合「传过去→飞200米→传下个点」的真实玩家动线）
 */
export function groupMarkersByFastTravel(req: FastTravelGroupRequest): FastTravelGroupResult {
  const targets = req.uncollectedMarkers.filter((m) => req.includeTypes.includes(m.type));
  const anchors = req.fastTravelMarkers.length > 0 ? req.fastTravelMarkers : [];
  const groupMap = new Map<string, { anchor: MapMarker | null; unlocked: boolean; stops: Array<{ marker: MapMarker; distanceFromAnchorPx: number }> }>();

  for (const m of targets) {
    let bestAnchor: MapMarker | null = null;
    let bestDist = Infinity;
    for (const wp of anchors) {
      const d = Math.hypot(m.pixelX - wp.pixelX, m.pixelY - wp.pixelY);
      if (d < bestDist) {
        bestDist = d;
        bestAnchor = wp;
      }
    }
    const key = bestAnchor?.guid ?? bestAnchor?.nameZh ?? 'no_anchor';
    const unlocked = Boolean(bestAnchor?.guid && req.unlockedFastTravelGuids.includes(bestAnchor.guid));
    const existing = groupMap.get(key) ?? { anchor: bestAnchor, unlocked, stops: [] };
    existing.stops.push({ marker: m, distanceFromAnchorPx: Math.round(bestDist) });
    groupMap.set(key, existing);
  }

  const groups: FastTravelGroupedStop[] = Array.from(groupMap.values()).map((g) => ({
    anchorFastTravel: g.anchor,
    anchorUnlocked: g.unlocked,
    stops: g.stops.sort((a, b) => a.distanceFromAnchorPx - b.distanceFromAnchorPx),
  }));

  // 已解锁传送点组排最前，方便玩家即刻开传补漏
  groups.sort((a, b) => Number(b.anchorUnlocked) - Number(a.anchorUnlocked));
  return { groups };
}

/**
 * 1.1「霸」难度备战审计
 */
export function auditSupremeBossReadiness(
  boss: SupremeBossAuditProfile,
  ownedPals: ParsedPalInstance[],
  gameData: Pick<GameDataBundle, 'species'>
): SupremeReadinessResult {
  const spMap = new Map(gameData.species.map((s) => [s.id, s]));
  const scored = ownedPals.map((pal) => {
    const sp = spMap.get(pal.speciesId);
    const passedChecks: string[] = [];
    const gaps: string[] = [];
    let score = 0;

    if (sp && sp.elements.some((el) => boss.counterElements.includes(el))) {
      passedChecks.push('属性克制');
      score += 30;
    } else {
      gaps.push(`非克制属性（推荐 ${boss.counterElements.join('/')}）`);
    }

    if (pal.level >= boss.recommendedLevel - 5) {
      passedChecks.push(`Lv.${pal.level}`);
      score += 25;
    } else {
      gaps.push(`等级偏低（Lv.${pal.level}/${boss.recommendedLevel}）`);
    }

    if (pal.condensationStar >= boss.minCondensationStar) {
      passedChecks.push(`${pal.condensationStar}星浓缩`);
      score += 20;
    } else {
      gaps.push(`浓缩不足（${pal.condensationStar}/${boss.minCondensationStar}星）`);
    }

    if (pal.awakeningTier >= boss.minAwakeningTier) {
      passedChecks.push(`觉醒+${pal.awakeningTier}`);
      score += 15;
    } else {
      gaps.push(`觉醒偏低（${pal.awakeningTier}/${boss.minAwakeningTier}阶）`);
    }

    if (pal.isMutated) {
      passedChecks.push('已突变');
      score += 10;
    }

    return { pal, score, passedChecks, gaps };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, 5);
  const readyCount = top.filter((c) => c.score >= 70).length;

  return {
    boss,
    overallReady: readyCount >= 2,
    readyCount,
    candidates: top,
  };
}
