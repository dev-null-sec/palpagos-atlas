import type { PalSpecies, PassiveSkill, WorkSuitabilityType } from '../contracts/game-data';
import type { ParsedPalInstance } from '../contracts/save-schema';
import type { BaseAuditRequest, BaseAuditResult, WorkSuitabilityGap } from '../contracts/workers';

/** 工作等级权重表（适配 1.0/1.1 突破 Lv.5 上限至 Lv.6–10 的实机表现） */
export const WORK_LEVEL_WEIGHT: Record<number, number> = {
  1: 1,
  2: 2.5,
  3: 6,
  4: 15,
  5: 30,
  6: 46,
  7: 64,
  8: 84,
  9: 106,
  10: 130,
};

const HARVEST_WORK_TYPES: ReadonlySet<WorkSuitabilityType> = new Set([
  'Mining',
  'Deforest',
  'Seeding',
  'Collection',
  'MonsterFarm',
]);

const WORK_LABEL_ZH: Record<WorkSuitabilityType, string> = {
  EmitFlame: '生火',
  Watering: '浇水',
  Seeding: '播种',
  GenerateElectricity: '发电',
  Handcraft: '手工',
  Collection: '采集',
  Deforest: '伐木',
  Mining: '采矿',
  OilExtraction: '采油',
  ProductMedicine: '制药',
  Cool: '冷却',
  Transport: '搬运',
  MonsterFarm: '牧场',
};

export interface SpeciesLookup {
  get(id: string): PalSpecies | undefined;
}

/** 构造大小写不敏感的物种查表（兼容 Unreal 存档导出与静态表间的大小写差异，如 BluePlatypus / Blueplatypus）。 */
export function buildSpeciesLookup(speciesList: PalSpecies[]): SpeciesLookup {
  const exact = new Map<string, PalSpecies>();
  const lower = new Map<string, PalSpecies>();
  for (const s of speciesList) {
    exact.set(s.id, s);
    lower.set(s.id.toLowerCase(), s);
  }
  return {
    get(id: string): PalSpecies | undefined {
      return exact.get(id) ?? lower.get(id.toLowerCase());
    },
  };
}

function getEffectiveWorkLevel(
  pal: ParsedPalInstance,
  sp: PalSpecies,
  workType: WorkSuitabilityType
): number {
  const baseLv = sp.workSuitability[workType] ?? 0;
  if (baseLv <= 0) return 0;
  const bonusLv =
    (pal.condensationStar === 4 ? 1 : 0) + (pal.workSuitabilityBonus?.[workType] ?? 0);
  return Math.min(10, baseLv + bonusLv);
}

function isPalNocturnal(
  pal: ParsedPalInstance,
  sp: PalSpecies,
  passiveMap: Map<string, PassiveSkill>
): boolean {
  return (
    sp.isNocturnal ||
    pal.passiveIds.some((pid) => Boolean(passiveMap.get(pid)?.effects.grantsNocturnal))
  );
}

function getWorkSpeedBonusPct(
  pal: ParsedPalInstance,
  passiveMap: Map<string, PassiveSkill>
): number {
  let pct = 0;
  for (const pid of pal.passiveIds) {
    const eff = passiveMap.get(pid)?.effects.workSpeedPct;
    if (typeof eff === 'number') pct += eff;
  }
  return pct;
}

function pickTopIdleCandidates(
  workType: WorkSuitabilityType,
  idleCandidates: ParsedPalInstance[],
  speciesLookup: SpeciesLookup,
  passiveMap: Map<string, PassiveSkill>,
  focus: BaseAuditRequest['focus']
): WorkSuitabilityGap['topIdleCandidates'] {
  return idleCandidates
    .map((pal) => {
      const sp = speciesLookup.get(pal.speciesId);
      if (!sp) return null;
      const effectiveLevel = getEffectiveWorkLevel(pal, sp, workType);
      if (effectiveLevel <= 0) return null;
      const isNocturnal = isPalNocturnal(pal, sp, passiveMap);
      const workSpeedPct = getWorkSpeedBonusPct(pal, passiveMap);
      const weight = WORK_LEVEL_WEIGHT[effectiveLevel] ?? effectiveLevel;
      // 综合分：工种有效等级权重 > 夜行不断工（24h 模式）> 词条工速加成 > 闲置箱位优先
      const nightBonus =
        focus === 'nocturnal_24h'
          ? (isNocturnal ? 28 : -10)
          : focus === 'balanced' && isNocturnal
            ? 8
            : 0;
      const speedBonus = Math.max(-8, Math.min(12, Math.round(workSpeedPct / 15)));
      const boxBonus =
        pal.location.kind === 'palbox' || pal.location.kind === 'global_storage' ? 2 : 0;
      const score = weight * 3 + effectiveLevel * 10 + nightBonus + speedBonus + boxBonus;

      const tags: string[] = [`Lv.${effectiveLevel}`];
      if (workSpeedPct > 0) tags.push(`工速+${workSpeedPct}%`);
      if (isNocturnal) tags.push('夜行不断工');
      return {
        pal,
        effectiveLevel,
        isNocturnal,
        score,
        reason: tags.join(' · '),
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
}

/**
 * 据点红灯体检仪核心算法（严格对齐 docs/GAME_RULES.md 三.1）：
 * - 尊重专精据点，只报硬伤（床位/饲料箱/温泉、工种缺口、夜间断工、采矿/伐木/农田 vs 搬运失衡）；
 * - 针对每项红黄灯缺口，从非锁定的闲置库存中筛出 Top 3 高阶替补供玩家自挑。
 */
export function auditBaseCampCore(req: BaseAuditRequest): BaseAuditResult {
  const { baseCamp, candidatePals, gameData, focus } = req;
  const speciesLookup = buildSpeciesLookup(gameData.species);
  const passiveMap = new Map(gameData.passives.map((p) => [p.id, p]));
  const facilityMap = new Map(gameData.facilities.map((f) => [f.id, f]));
  const facilityLowerMap = new Map(gameData.facilities.map((f) => [f.id.toLowerCase(), f]));

  const workerIdSet = new Set(baseCamp.workerPalIds);
  const lockedOtherSet = new Set(req.lockedOtherBasePalIds);

  const currentWorkers = candidatePals.filter((p) => workerIdSet.has(p.instanceId));
  const idleCandidates = candidatePals.filter(
    (p) => !workerIdSet.has(p.instanceId) && !lockedOtherSet.has(p.instanceId)
  );

  const demandMap = new Map<WorkSuitabilityType, { minLv: number; slots: number }>();
  for (const placed of baseCamp.facilities) {
    const def =
      facilityMap.get(placed.objectId) ?? facilityLowerMap.get(placed.objectId.toLowerCase());
    if (!def?.requiredWork) continue;
    const prev = demandMap.get(def.requiredWork);
    demandMap.set(def.requiredWork, {
      minLv: Math.max(prev?.minLv ?? 1, def.minWorkLevel ?? 1),
      slots: (prev?.slots ?? 0) + def.slots,
    });
  }

  function measureWorkType(workType: WorkSuitabilityType) {
    let maxLv = 0;
    let totalScore = 0;
    let nightWorkers = 0;
    let dayWorkers = 0;

    for (const worker of currentWorkers) {
      const sp = speciesLookup.get(worker.speciesId);
      if (!sp) continue;
      const effectiveLv = getEffectiveWorkLevel(worker, sp, workType);
      if (effectiveLv > 0) {
        dayWorkers++;
        maxLv = Math.max(maxLv, effectiveLv);
        totalScore += WORK_LEVEL_WEIGHT[effectiveLv] ?? 1;
        if (isPalNocturnal(worker, sp, passiveMap)) {
          nightWorkers++;
        }
      }
    }
    const nightRatio = dayWorkers > 0 ? nightWorkers / dayWorkers : 0;
    return { maxLv, totalScore, nightWorkers, dayWorkers, nightRatio };
  }

  const workBreakdown: WorkSuitabilityGap[] = [];
  let harvestDemandSlots = 0;
  let harvestWorkerScore = 0;

  for (const [workType, demand] of demandMap.entries()) {
    const stats = measureWorkType(workType);
    if (HARVEST_WORK_TYPES.has(workType)) {
      harvestDemandSlots += demand.slots;
      harvestWorkerScore += stats.totalScore;
    }

    let status: WorkSuitabilityGap['status'] = 'ok';
    if (stats.dayWorkers === 0) status = 'missing';
    else if (stats.maxLv < demand.minLv) status = 'understaffed';
    else if (focus === 'nocturnal_24h' && stats.nightRatio < 0.5) status = 'night_halt';

    workBreakdown.push({
      workType,
      requiredMinLevel: demand.minLv,
      demandSlots: demand.slots,
      currentMaxLevel: stats.maxLv,
      currentTotalScore: Number(stats.totalScore.toFixed(1)),
      nightCoverageRatio: Number(stats.nightRatio.toFixed(2)),
      status,
      topIdleCandidates: pickTopIdleCandidates(
        workType,
        idleCandidates,
        speciesLookup,
        passiveMap,
        focus
      ),
    });
  }

  // 搬运匹配体检（满地掉矿预警）：当采矿/伐木/农田总产出权重高而搬运能力不足时触发
  const transportStats = measureWorkType('Transport');
  const hasHeavyHarvest = harvestDemandSlots >= 2 || harvestWorkerScore >= 15;
  const transportRequiredMinLv = harvestWorkerScore >= 30 ? 3 : 2;
  const transportImbalanced =
    hasHeavyHarvest &&
    (transportStats.dayWorkers === 0 ||
      transportStats.totalScore < Math.max(6, harvestWorkerScore * 0.25) ||
      (harvestWorkerScore >= 30 && transportStats.maxLv < 2));

  if (transportImbalanced) {
    const existingIdx = workBreakdown.findIndex((w) => w.workType === 'Transport');
    const transportGap: WorkSuitabilityGap = {
      workType: 'Transport',
      requiredMinLevel: transportRequiredMinLv,
      demandSlots: Math.max(1, Math.ceil(harvestDemandSlots / 2)),
      currentMaxLevel: transportStats.maxLv,
      currentTotalScore: Number(transportStats.totalScore.toFixed(1)),
      nightCoverageRatio: Number(transportStats.nightRatio.toFixed(2)),
      status: transportStats.dayWorkers === 0 ? 'missing' : 'understaffed',
      topIdleCandidates: pickTopIdleCandidates(
        'Transport',
        idleCandidates,
        speciesLookup,
        passiveMap,
        focus
      ),
    };
    if (existingIdx >= 0) {
      workBreakdown[existingIdx] = transportGap;
    } else {
      workBreakdown.push(transportGap);
    }
  }

  // 生成分级硬伤告警
  const alerts: BaseAuditResult['alerts'] = [];

  if (baseCamp.palBedCount < currentWorkers.length) {
    alerts.push({
      severity: 'error',
      title: '床位不足',
      detail: `当前在岗 ${currentWorkers.length} 只，但仅有 ${baseCamp.palBedCount} 张床，易触发 SAN 下跌。`,
    });
  }

  if (currentWorkers.length > 0 && baseCamp.foodBoxCount === 0) {
    alerts.push({
      severity: 'error',
      title: '缺少饲料箱',
      detail: `该据点有 ${currentWorkers.length} 只在岗帕鲁，但未检测到饲料箱，易触发饥饿与生病。`,
    });
  }

  if (currentWorkers.length >= 6 && baseCamp.hotSpringCount === 0) {
    alerts.push({
      severity: 'warn',
      title: '缺少温泉设施',
      detail: `当前在岗 ${currentWorkers.length} 只帕鲁但无温泉，高强度作业下 SAN 值难以恢复。`,
    });
  }

  if (transportImbalanced) {
    alerts.push({
      severity: 'warn',
      title: '搬运严重失衡（满地掉矿风险）',
      detail: `采矿/伐木/农田总产出权重 ${harvestWorkerScore.toFixed(1)}（${harvestDemandSlots} 设施槽位），但搬运权重仅 ${transportStats.totalScore.toFixed(1)}（最高 Lv.${transportStats.maxLv}，${transportStats.dayWorkers} 只），易造成地面掉落物堆积卡顿。`,
    });
  }

  const missingWorks = workBreakdown.filter((w) => w.status === 'missing');
  if (missingWorks.length > 0) {
    alerts.push({
      severity: 'error',
      title: `${missingWorks.length} 项工种红灯空缺`,
      detail: `当前无人负责：${missingWorks.map((m) => WORK_LABEL_ZH[m.workType] ?? m.workType).join('、')}，可在下方直接挑选闲置替补。`,
    });
  }

  const nightHaltWorks = workBreakdown.filter((w) => w.status === 'night_halt');
  if (focus === 'nocturnal_24h' && nightHaltWorks.length > 0) {
    alerts.push({
      severity: 'warn',
      title: `${nightHaltWorks.length} 项工种存在夜间停工风险`,
      detail: `夜班覆盖率低于 50%：${nightHaltWorks.map((m) => WORK_LABEL_ZH[m.workType] ?? m.workType).join('、')}，建议替换为夜行种族或带「夜行性/吸血鬼」词条的帕鲁。`,
    });
  }

  let weightedCredits = 0;
  for (const w of workBreakdown) {
    if (w.status === 'ok') weightedCredits += 1;
    else if (w.status === 'night_halt' || w.status === 'understaffed') weightedCredits += 0.6;
  }
  let healthScore =
    workBreakdown.length === 0 ? 100 : Math.round((weightedCredits / workBreakdown.length) * 100);
  if (baseCamp.palBedCount < currentWorkers.length) healthScore -= 15;
  if (currentWorkers.length > 0 && baseCamp.foodBoxCount === 0) healthScore -= 20;
  if (currentWorkers.length >= 6 && baseCamp.hotSpringCount === 0) healthScore -= 5;
  if (transportImbalanced) healthScore -= 10;
  healthScore = Math.max(10, Math.min(100, healthScore));

  return {
    baseCampId: baseCamp.baseCampId,
    healthScore,
    alerts,
    workBreakdown,
  };
}
