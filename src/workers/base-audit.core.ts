import type { PalSpecies, PassiveSkill, WorkSuitabilityType } from '../contracts/game-data';
import type { ParsedPalInstance } from '../contracts/save-schema';
import type {
  BaseAuditRequest,
  BaseAuditResult,
  BaseProductionEstimate,
  BaseSustainabilityCheck,
  BaseWorkGear,
  WorkSuitabilityGap,
} from '../contracts/workers';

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
  const workGear: BaseWorkGear = req.workGear ?? 'normal';
  const gearOutputMult = workGear === 'brutal' ? 1.5 : workGear === 'hard' ? 1.25 : 1.0;
  const gearHungerMult = workGear === 'brutal' ? 1.5 : workGear === 'hard' ? 1.25 : 1.0;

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
    let effectiveHourlyPower = 0;
    let nightWorkers = 0;
    let dayWorkers = 0;

    for (const worker of currentWorkers) {
      const sp = speciesLookup.get(worker.speciesId);
      if (!sp) continue;
      const effectiveLv = getEffectiveWorkLevel(worker, sp, workType);
      if (effectiveLv > 0) {
        dayWorkers++;
        maxLv = Math.max(maxLv, effectiveLv);
        const baseWeight = WORK_LEVEL_WEIGHT[effectiveLv] ?? 1;
        totalScore += baseWeight;
        const speedPct = getWorkSpeedBonusPct(worker, passiveMap);
        const speedMult = Math.max(0.5, 1 + Math.min(200, speedPct) / 100);
        const nocturnal = isPalNocturnal(worker, sp, passiveMap);
        const uptime = nocturnal ? 1.0 : 0.72;
        effectiveHourlyPower += baseWeight * speedMult * uptime * gearOutputMult;
        if (nocturnal) {
          nightWorkers++;
        }
      }
    }
    const nightRatio = dayWorkers > 0 ? nightWorkers / dayWorkers : 0;
    return { maxLv, totalScore, effectiveHourlyPower, nightWorkers, dayWorkers, nightRatio };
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

  // === 预估每小时产能与可持续发展检测 ===
  const facilityCounts = new Map<string, number>();
  for (const placed of baseCamp.facilities) {
    facilityCounts.set(placed.objectId, (facilityCounts.get(placed.objectId) ?? 0) + 1);
  }
  const countMatching = (pred: (id: string) => boolean): number => {
    let n = 0;
    for (const [oid, c] of facilityCounts.entries()) {
      if (pred(oid)) n += c;
    }
    return n;
  };

  const electricStats = measureWorkType('GenerateElectricity');
  const miningStats = measureWorkType('Mining');
  const deforestStats = measureWorkType('Deforest');
  const seedingStats = measureWorkType('Seeding');
  const wateringStats = measureWorkType('Watering');
  const collectionStats = measureWorkType('Collection');
  const handcraftStats = measureWorkType('Handcraft');
  const flameStats = measureWorkType('EmitFlame');
  const ranchStats = measureWorkType('MonsterFarm');

  const oilStdCount = facilityCounts.get('OilPump') ?? 0;
  const oilHighCount = facilityCounts.get('OilPump02') ?? 0;
  const oilTotalCount = oilStdCount + oilHighCount;

  const generatorCount = countMatching((id) =>
    /ElectricGenerator|EnergyGenerator_Electric|ManualElectricGenerator/i.test(id)
  );
  const electricDrainCount = countMatching((id) =>
    /OilPump|ElectricKitchen|HugeKitchen|HighTechKitchen|BlastFurnace[345]|Factory_Hard_0[234]|WeaponFactory_.*0[234]|SphereFactory_.*0[234]|Refrigerator|CoolerElectric|CoolerPalFoodBox|ElectricCooler|ElectricHatchingPalEgg|MultiElectricHatching|MedicineFacility_0[23]|Ancient(BlastFurnace|CookingStove|WorkBench|FarmBlock|MultiProduct)/i.test(
      id
    )
  );
  const requiredElectricPower = oilStdCount * 22 + oilHighCount * 32 + Math.max(0, electricDrainCount - oilTotalCount) * 8;
  const powerFulfillment =
    electricDrainCount === 0
      ? 1
      : electricStats.dayWorkers === 0 || generatorCount === 0
        ? 0
        : Math.min(1, electricStats.effectiveHourlyPower / Math.max(12, requiredElectricPower));

  const productionEstimates: BaseProductionEstimate[] = [];

  // 1) 原油提炼机产能
  if (oilTotalCount > 0) {
    const maxOilPerHour = Math.round((oilStdCount * 20 + oilHighCount * 28) * gearOutputMult);
    const estOil = Math.round(maxOilPerHour * powerFulfillment);
    const powerStatus: BaseProductionEstimate['status'] =
      powerFulfillment === 0 ? 'stalled' : powerFulfillment < 0.78 || electricStats.nightRatio < 0.5 ? 'limited' : 'optimal';
    productionEstimates.push({
      key: 'oil',
      labelZh: '原油提炼',
      facilityCount: oilTotalCount,
      workType: 'GenerateElectricity',
      estimatedPerHour: estOil,
      unitZh: '桶/小时',
      status: powerStatus,
      noteZh:
        powerFulfillment === 0
          ? '缺少发电机或发电帕鲁，采油机处于停摆状态'
          : powerFulfillment < 0.78
            ? `电力吃紧（覆盖约 ${Math.round(powerFulfillment * 100)}%），建议增配发电帕鲁或大型发电机`
            : electricStats.nightRatio < 0.5
              ? '白昼满速，但入夜发电工睡觉会导致采油降速'
              : `供电充足 · ${oilTotalCount} 台采油机满速运转`,
    });
  }

  // 2) 各矿种采矿场产能（按坑位分摊采矿总出力）
  const miningSpecs: Array<{ key: string; labelZh: string; match: (id: string) => boolean; ratePerPower: number; capPerPit: number }> = [
    { key: 'copper', labelZh: '金属矿石', match: (id) => /^CopperPit/i.test(id), ratePerPower: 14, capPerPit: 360 },
    { key: 'coal', labelZh: '石炭', match: (id) => /^CoalPit/i.test(id), ratePerPower: 12, capPerPit: 300 },
    { key: 'sulfur', labelZh: '硫磺', match: (id) => /^SulfurPit/i.test(id), ratePerPower: 12, capPerPit: 300 },
    { key: 'quartz', labelZh: '纯水晶', match: (id) => /^QuartzPit/i.test(id), ratePerPower: 10, capPerPit: 260 },
    { key: 'hexolite', labelZh: '六棱晶矿', match: (id) => /^CrystalPit/i.test(id), ratePerPower: 9, capPerPit: 240 },
    { key: 'sky_ore', labelZh: '烈阳/珊瑚矿', match: (id) => /^(SkyIslandOrePit|ManganesePit)/i.test(id), ratePerPower: 10, capPerPit: 260 },
    { key: 'stone', labelZh: '石头', match: (id) => /^StonePit/i.test(id), ratePerPower: 18, capPerPit: 420 },
  ];
  const activeMiningGroups = miningSpecs
    .map((sp) => ({ ...sp, count: countMatching(sp.match) }))
    .filter((g) => g.count > 0);
  const totalMiningPits = activeMiningGroups.reduce((sum, g) => sum + g.count, 0);
  for (const grp of activeMiningGroups) {
    const sharePower = totalMiningPits > 0 ? (miningStats.effectiveHourlyPower * grp.count) / totalMiningPits : 0;
    const est = miningStats.dayWorkers === 0 ? 0 : Math.min(Math.round(grp.count * grp.capPerPit * gearOutputMult), Math.round(sharePower * grp.ratePerPower));
    productionEstimates.push({
      key: `mine_${grp.key}`,
      labelZh: grp.labelZh,
      facilityCount: grp.count,
      workType: 'Mining',
      estimatedPerHour: est,
      unitZh: '个/小时',
      status: miningStats.dayWorkers === 0 ? 'stalled' : transportImbalanced ? 'limited' : 'optimal',
      noteZh:
        miningStats.dayWorkers === 0
          ? '无采矿在岗帕鲁，矿场闲置'
          : transportImbalanced
            ? '采矿输出快于搬运，建议补高阶搬运工防掉矿'
            : `在岗采矿最高 Lv.${miningStats.maxLv}（共 ${miningStats.dayWorkers} 只分摊 ${totalMiningPits} 座矿场）`,
    });
  }

  // 3) 伐木场产能
  const lumberCount = countMatching((id) => /^(StationDeforest|Stump)/i.test(id));
  if (lumberCount > 0) {
    const estWood =
      deforestStats.dayWorkers === 0
        ? 0
        : Math.min(Math.round(lumberCount * 420 * gearOutputMult), Math.round(deforestStats.effectiveHourlyPower * 18));
    productionEstimates.push({
      key: 'wood',
      labelZh: '木材砍伐',
      facilityCount: lumberCount,
      workType: 'Deforest',
      estimatedPerHour: estWood,
      unitZh: '根/小时',
      status: deforestStats.dayWorkers === 0 ? 'stalled' : 'optimal',
      noteZh:
        deforestStats.dayWorkers === 0
          ? '无伐木在岗帕鲁'
          : `在岗伐木最高 Lv.${deforestStats.maxLv}（${deforestStats.dayWorkers} 只）`,
    });
  }

  // 4) 农田口粮产出（受播种/浇水/采集三环木桶效应约束）
  const foodFarmCount = countMatching((id) => /^FarmBlock|^AncientFarmBlock/i.test(id));
  let estimatedFoodOutputPerHour = 0;
  if (foodFarmCount > 0) {
    const minChainPower = Math.min(
      seedingStats.effectiveHourlyPower,
      wateringStats.effectiveHourlyPower,
      collectionStats.effectiveHourlyPower
    );
    const missingLinks: string[] = [];
    if (seedingStats.dayWorkers === 0) missingLinks.push('播种');
    if (wateringStats.dayWorkers === 0) missingLinks.push('浇水');
    if (collectionStats.dayWorkers === 0) missingLinks.push('采集');

    estimatedFoodOutputPerHour =
      missingLinks.length > 0
        ? 0
        : Math.min(Math.round(foodFarmCount * 55 * gearOutputMult), Math.round(minChainPower * 14));
    productionEstimates.push({
      key: 'food_crop',
      labelZh: '农田食材产出',
      facilityCount: foodFarmCount,
      workType: 'Seeding',
      estimatedPerHour: estimatedFoodOutputPerHour,
      unitZh: '份/小时',
      status: missingLinks.length > 0 ? 'stalled' : minChainPower < foodFarmCount * 3 ? 'limited' : 'optimal',
      noteZh:
        missingLinks.length > 0
          ? `农田链条缺少：${missingLinks.join('、')}，无法闭环收获`
          : `共 ${foodFarmCount} 块农田，按播种/浇水/采集最短板估算`,
    });
  }

  // 5) 家畜牧场副产物
  const ranchCount = facilityCounts.get('MonsterFarm') ?? 0;
  if (ranchCount > 0) {
    const ranchWorkers = Math.min(ranchCount * 4, ranchStats.dayWorkers);
    const estRanch = Math.round(ranchWorkers * 24 * gearOutputMult);
    estimatedFoodOutputPerHour += Math.round(estRanch * 0.45);
    productionEstimates.push({
      key: 'ranch',
      labelZh: '牧场副产（蛋/奶/蜜等）',
      facilityCount: ranchCount,
      workType: 'MonsterFarm',
      estimatedPerHour: estRanch,
      unitZh: '份/小时',
      status: ranchWorkers === 0 ? 'stalled' : 'optimal',
      noteZh:
        ranchWorkers === 0
          ? '牧场暂无放牧帕鲁'
          : `当前 ${ranchStats.dayWorkers} 只放牧帕鲁在岗（上限 ${ranchCount * 4} 槽位）`,
    });
  }

  // 6) 制造与冶炼综合工力（不同配方耗时差异大，展示有效工速倍率）
  const craftCount = countMatching((id) =>
    /^(Factory_|WeaponFactory|SphereFactory|WorkBench|AncientWorkBench)/i.test(id)
  );
  if (craftCount > 0) {
    const craftIndex = Math.round(handcraftStats.effectiveHourlyPower);
    productionEstimates.push({
      key: 'handcraft',
      labelZh: '流水线制造有效工力',
      facilityCount: craftCount,
      workType: 'Handcraft',
      estimatedPerHour: craftIndex,
      unitZh: '工力指数',
      status: handcraftStats.dayWorkers === 0 ? 'stalled' : handcraftStats.maxLv < 3 ? 'limited' : 'optimal',
      noteZh:
        handcraftStats.dayWorkers === 0
          ? '无手工在岗帕鲁，流水线队列无人推进'
          : `最高手工 Lv.${handcraftStats.maxLv} · ${handcraftStats.dayWorkers} 只在岗（已计入词条工速与档位）`,
    });
  }

  const furnaceCount = countMatching((id) => /^(BlastFurnace|AncientBlastFurnace)/i.test(id));
  if (furnaceCount > 0) {
    const flameIndex = Math.round(flameStats.effectiveHourlyPower);
    productionEstimates.push({
      key: 'smelt',
      labelZh: '熔炉冶炼有效工力',
      facilityCount: furnaceCount,
      workType: 'EmitFlame',
      estimatedPerHour: flameIndex,
      unitZh: '工力指数',
      status: flameStats.dayWorkers === 0 ? 'stalled' : flameStats.maxLv < 3 ? 'limited' : 'optimal',
      noteZh:
        flameStats.dayWorkers === 0
          ? '无生火帕鲁，熔炉与厨房无法运作'
          : `最高生火 Lv.${flameStats.maxLv} · ${flameStats.dayWorkers} 只在岗`,
    });
  }

  // === 据点可持续发展检测（能否长期 24h 挂机不崩盘）===
  const totalFoodAmountPoints = currentWorkers.reduce((sum, w) => {
    const sp = speciesLookup.get(w.speciesId);
    return sum + (sp?.foodAmount ?? 4);
  }, 0);
  const totalFoodDemandPerHour = Math.round(totalFoodAmountPoints * 3.0 * gearHungerMult);
  const kitchenCount = countMatching((id) => /^(CookingStove|ElectricKitchen|HugeKitchen|HighTechKitchen|AncientCookingStove|CampFire)/i.test(id));

  let foodStatus: 'ok' | 'warn' | 'error' = 'ok';
  let foodHeadline = '口粮自给充足';
  let foodDetail = `在岗 ${currentWorkers.length} 只食量约 ${totalFoodDemandPerHour} 份/时，据点食材估算 ${estimatedFoodOutputPerHour} 份/时。`;
  if (currentWorkers.length > 0 && baseCamp.foodBoxCount === 0) {
    foodStatus = 'error';
    foodHeadline = '缺少饲料箱（必饿病）';
    foodDetail = '在岗帕鲁没有饲料箱取食，挂机短时间内就会触发饥饿与生病。';
  } else if (currentWorkers.length === 0) {
    foodHeadline = '无在岗消耗';
    foodDetail = '当前据点无驻扎打工帕鲁。';
  } else if (estimatedFoodOutputPerHour === 0) {
    foodStatus = 'warn';
    foodHeadline = '依赖手动补粮';
    foodDetail = `该据点无自产农田/牧场（消耗约 ${totalFoodDemandPerHour} 份/时），长期挂机需定期往饲料箱补沙拉或披萨。`;
  } else if (estimatedFoodOutputPerHour < totalFoodDemandPerHour) {
    foodStatus = 'warn';
    foodHeadline = '口粮偏紧';
    foodDetail = `当前档位下消耗约 ${totalFoodDemandPerHour} 份/时，高于自产 ${estimatedFoodOutputPerHour} 份/时${kitchenCount === 0 ? '且缺少厨房加工熟食' : ''}。`;
  } else if (kitchenCount === 0) {
    foodStatus = 'warn';
    foodHeadline = '仅产粗粮（缺厨房）';
    foodDetail = `食材量充足（${estimatedFoodOutputPerHour} vs ${totalFoodDemandPerHour} 份/时），建议配料理锅/厨房做沙拉提升工速与回 SAN。`;
  }

  const workersPerSpring = workGear === 'brutal' ? 4 : workGear === 'hard' ? 5 : 7;
  const recommendedSprings = currentWorkers.length >= 4 ? Math.ceil(currentWorkers.length / workersPerSpring) : 0;
  let sanStatus: 'ok' | 'warn' | 'error' = 'ok';
  let sanHeadline = 'SAN 状态可长期稳态挂机';
  let sanDetail = `床位 ${baseCamp.palBedCount}/${currentWorkers.length}、温泉 ${baseCamp.hotSpringCount} 座，满足当前强度下的恢复需求。`;
  if (baseCamp.palBedCount < currentWorkers.length) {
    sanStatus = 'error';
    sanHeadline = `床位不足（缺 ${currentWorkers.length - baseCamp.palBedCount} 张）`;
    sanDetail = '帕鲁无床睡觉会持续掉 SAN，很快引发抑郁、骨折或偷懒。';
  } else if (workGear === 'brutal' && baseCamp.hotSpringCount < recommendedSprings) {
    sanStatus = 'error';
    sanHeadline = '「残酷」超频下温泉严重不足';
    sanDetail = `残酷档 SAN 消耗极快，${currentWorkers.length} 只在岗建议至少 ${recommendedSprings} 座高阶温泉（当前 ${baseCamp.hotSpringCount} 座）并喂高级熟食。`;
  } else if (recommendedSprings > 0 && baseCamp.hotSpringCount < recommendedSprings) {
    sanStatus = 'warn';
    sanHeadline = `温泉偏少（建议 ${recommendedSprings} 座）`;
    sanDetail = `当前 ${baseCamp.hotSpringCount} 座温泉，${workGear === 'hard' ? '卖力档下 ' : ''}高强度挂机容易出现 SAN 偏低或生病。`;
  } else if (workGear === 'brutal') {
    sanStatus = 'warn';
    sanHeadline = '「残酷」档需盯紧药品与熟食';
    sanDetail = '温泉数量达标，但残酷超频仍会显著加速伤病，建议常备药品柜并配沙拉/烤肉。';
  }

  let powerStatus: 'ok' | 'warn' | 'error' = 'ok';
  let powerHeadline = '无需供电（无耗电设备）';
  let powerDetail = '该据点未放置大型耗电建筑，无断电停产风险。';
  if (electricDrainCount > 0) {
    if (generatorCount === 0 || electricStats.dayWorkers === 0) {
      powerStatus = 'error';
      powerHeadline = '无供电保障（设备停摆）';
      powerDetail = `检测到 ${electricDrainCount} 座耗电设备，但缺少发电机或在岗发电帕鲁。`;
    } else if (powerFulfillment < 0.78) {
      powerStatus = 'warn';
      powerHeadline = `电力偏紧（覆盖约 ${Math.round(powerFulfillment * 100)}%）`;
      powerDetail = `耗电设备共 ${electricDrainCount} 座（含 ${oilTotalCount} 台采油机），建议增加大型发电机或高阶发电工。`;
    } else if (electricStats.nightRatio < 0.5) {
      powerStatus = 'warn';
      powerHeadline = '入夜易断电';
      powerDetail = `白昼供电充足，但发电夜班覆盖仅 ${Math.round(electricStats.nightRatio * 100)}%，入夜保冷箱或采油机可能断电。`;
    } else {
      powerHeadline = '24h 稳定供电';
      powerDetail = `${generatorCount} 座发电机 + 夜行发电覆盖 ${Math.round(electricStats.nightRatio * 100)}%，可通宵驱动 ${electricDrainCount} 座耗电设备。`;
    }
  }

  let logisticsStatus: 'ok' | 'warn' | 'error' = 'ok';
  let logisticsHeadline = '搬运与产出匹配';
  let logisticsDetail = '地面掉落物可及时入箱，不易卡档或刷没。';
  if (transportImbalanced && transportStats.dayWorkers === 0) {
    logisticsStatus = 'error';
    logisticsHeadline = '无人搬运（必满地掉矿）';
    logisticsDetail = `矿场/农田/伐木持续产出但搬运在岗为 0，挂机数小时后易造成地面掉落物堆积卡顿。`;
  } else if (transportImbalanced) {
    logisticsStatus = 'warn';
    logisticsHeadline = '搬运速度跟不上产出';
    logisticsDetail = `产出权重 ${harvestWorkerScore.toFixed(0)} 而搬运仅 ${transportStats.totalScore.toFixed(0)}，建议增配高阶搬运工。`;
  }

  const pillars: BaseSustainabilityCheck['pillars'] = [
    { key: 'food', labelZh: '口粮循环', status: foodStatus, headlineZh: foodHeadline, detailZh: foodDetail },
    { key: 'san', labelZh: 'SAN 与心理', status: sanStatus, headlineZh: sanHeadline, detailZh: sanDetail },
    { key: 'power', labelZh: '电力与夜班', status: powerStatus, headlineZh: powerHeadline, detailZh: powerDetail },
    { key: 'logistics', labelZh: '搬运防掉矿', status: logisticsStatus, headlineZh: logisticsHeadline, detailZh: logisticsDetail },
  ];
  const hasErr = pillars.some((p) => p.status === 'error');
  const hasWarn = pillars.some((p) => p.status === 'warn');
  const sustainability: BaseSustainabilityCheck = {
    overall: hasErr ? 'risk' : hasWarn ? 'watch' : 'sustainable',
    verdictZh: hasErr ? '挂机容易崩盘' : hasWarn ? '可运行但需偶尔照看' : '可长期安心挂机',
    summaryZh: hasErr
      ? '存在硬性短板（红灯项），长时间离线挂机容易饿病、断电或掉矿卡顿。'
      : hasWarn
        ? '主体可正常运作，但部分环节偏紧或依赖手动补给，建议按下方黄灯项补强。'
        : '食宿、SAN、电力与搬运均已闭环，适合 24 小时挂机产出。',
    workGear,
    totalFoodDemandPerHour,
    estimatedFoodOutputPerHour,
    pillars,
  };

  return {
    baseCampId: baseCamp.baseCampId,
    healthScore,
    alerts,
    workBreakdown,
    productionEstimates,
    sustainability,
  };
}
