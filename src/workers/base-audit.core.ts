import type { PalSpecies, PassiveSkill, WorkSuitabilityType } from '../contracts/game-data';
import type { ParsedPalInstance } from '../contracts/save-schema';
import type {
  BaseAuditRequest,
  BaseAuditResult,
  BaseBuffFacility,
  BaseProductionEstimate,
  BaseScoreDeduction,
  BaseSustainabilityCheck,
  BaseWorkGear,
  WorkSuitabilityGap,
} from '../contracts/workers';

/** 工作等级权重表（适配 1.0/1.1 突破 Lv.5 上限至 Lv.6–10 的实机效率曲线） */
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

/** 均衡模式下仅对「入夜会直接断电/变质」的核心工种强要求夜班 */
const NIGHT_CRITICAL_WORKS: ReadonlySet<WorkSuitabilityType> = new Set([
  'GenerateElectricity',
  'Cool',
]);

/** 家畜牧场中真实产出「可食用食材（蛋/奶/蜜/莓/棉花糖/蘑菇）」的物种 ID（小写，严格对照 1.1 实机伙伴技） */
const EDIBLE_RANCH_SPECIES: ReadonlySet<string> = new Set([
  'chickenpal',
  'chickenpal_gold',
  'cowpal',
  'soldierbee',
  'berrygoat',
  'sweetssheep',
  'sweetssheep_ground',
  'mushroomdragon',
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

const FRIENDLY_FACILITY_ZH: Record<string, string> = {
  OilPump: '原油提炼机',
  OilPump02: '高压采油机',
  ElectricGenerator: '发电机',
  ElectricGenerator_Large: '大型发电机',
  AncientElectricGenerator: '古代发电机',
  ManualElectricGenerator: '手摇发电机',
  EnergyStorage_Electric: '蓄电池',
  MonsterFarm: '家畜牧场',
  BreedFarm: '配种牧场',
  BlastFurnace: '原始熔炉',
  BlastFurnace2: '改善后的炉',
  BlastFurnace3: '电气炉',
  BlastFurnace4: '巨型熔炉',
  AncientBlastFurnace: '古代巨型熔炉',
  CookingStove: '料理锅',
  ElectricKitchen: '电气厨房',
  HugeKitchen: '巨大电气厨房',
  HighTechKitchen: '高科技厨房',
  Factory_Hard_01: '流水线工厂',
  Factory_Hard_02: '流水线工厂 II',
  Factory_Hard_03: '高级流水线工厂',
  Factory_Hard_04: '高等文明工厂',
  WeaponFactory_Dirty_01: '武器流水线',
  WeaponFactory_Dirty_02: '武器流水线 II',
  WeaponFactory_Dirty_03: '武器流水线 III',
  WeaponFactory_Dirty_04: '高阶武器流水线',
  SphereFactory_Black_01: '帕鲁球流水线',
  SphereFactory_Black_02: '帕鲁球流水线 II',
  SphereFactory_Black_03: '帕鲁球流水线 III',
  SphereFactory_Black_04: '高阶帕鲁球工厂',
  MedicineFacility_02: '中级制药台',
  MedicineFacility_03: '高级制药台',
  Refrigerator: '冰箱',
  CoolerPalFoodBox: '保冷饲料箱',
  CoolerBox: '保冷箱',
  ElectricHatchingPalEgg: '电气孵蛋器',
  MultiElectricHatching: '大型电气孵蛋器',
  CopperPit: '金属矿场',
  CopperPit_2: '金属矿场 II',
  CoalPit: '石炭矿场',
  SulfurPit: '硫磺矿场',
  QuartzPit: '纯水晶矿场',
  CrystalPit: '六棱晶矿场',
  Stonepit: '采石场',
  StonePit: '采石场',
  StationDeforest: '伐木场',
  StationDeforest2: '伐木场 II',
  StationDeforest3: '高级伐木场',
};

const BUFF_FACILITY_SPECS: Array<{
  id: string;
  match: RegExp;
  labelZh: string;
  effectZh: string;
  iconPath: string;
  workType?: WorkSuitabilityType;
  globalSpeedPct?: number;
  sanDrainReducePct?: number;
  workBonusPct?: number;
}> = [
  {
    id: 'beta_wave',
    match: /^WorkSpeedIncrease/i,
    labelZh: 'β波发生器',
    effectZh: '全据点工速 +20%',
    iconPath: './icons/base/buff_beta.webp',
    globalSpeedPct: 20,
  },
  {
    id: 'alpha_wave',
    match: /^SanityDecrease/i,
    labelZh: 'α波发生器',
    effectZh: 'SAN 消耗 -20%',
    iconPath: './icons/base/buff_alpha.webp',
    sanDrainReducePct: 20,
  },
  {
    id: 'mining_tool',
    match: /^MiningTool/i,
    labelZh: '矿镐与头盔',
    effectZh: '采矿效率 +20%',
    iconPath: './icons/base/buff_mining.webp',
    workType: 'Mining',
    workBonusPct: 20,
  },
  {
    id: 'stump_axe',
    match: /^Stump$/i,
    labelZh: '树桩与斧',
    effectZh: '伐木效率 +20%',
    iconPath: './icons/base/buff_lumber.webp',
    workType: 'Deforest',
    workBonusPct: 20,
  },
  {
    id: 'silo',
    match: /^Silo$/i,
    labelZh: '筒仓',
    effectZh: '播种效率 +20%',
    iconPath: './icons/base/buff_silo.webp',
    workType: 'Seeding',
    workBonusPct: 20,
  },
  {
    id: 'fountain',
    match: /^Fountain$/i,
    labelZh: '喷泉',
    effectZh: '浇水效率 +20%',
    iconPath: './icons/base/buff_fountain.webp',
    workType: 'Watering',
    workBonusPct: 20,
  },
  {
    id: 'flower_bed',
    match: /^FlowerBed$/i,
    labelZh: '花坛',
    effectZh: '采集效率 +20%',
    iconPath: './icons/base/buff_flower.webp',
    workType: 'Collection',
    workBonusPct: 20,
  },
  {
    id: 'toolbox',
    match: /^ToolBox/i,
    labelZh: '工具箱',
    effectZh: '手工效率 +20%',
    iconPath: './icons/base/buff_toolbox.webp',
    workType: 'Handcraft',
    workBonusPct: 20,
  },
  {
    id: 'cauldron',
    match: /^(Cauldron|OlympicCauldron)$/i,
    labelZh: '魔女大锅',
    effectZh: '生火效率 +20%',
    iconPath: './icons/base/buff_cauldron.webp',
    workType: 'EmitFlame',
    workBonusPct: 20,
  },
  {
    id: 'transmission_tower',
    match: /^TransmissionTower$/i,
    labelZh: '输电塔',
    effectZh: '发电效率 +20%',
    iconPath: './icons/base/buff_tower.webp',
    workType: 'GenerateElectricity',
    workBonusPct: 20,
  },
  {
    id: 'snowman',
    match: /^Snowman$/i,
    labelZh: '雪人',
    effectZh: '冷却效率 +20%',
    iconPath: './icons/base/buff_snowman.webp',
    workType: 'Cool',
    workBonusPct: 20,
  },
];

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

/**
 * 按 instanceId 去重提取据点真实在岗帕鲁（防止跨世界全局箱 GlobalPalStorage 存在同 ID 副本时把一只宠算成两只）。
 * 优先保留 location.kind === 'base' 的本体记录。
 */
export function dedupeBaseWorkers(
  workerPalIds: string[],
  candidatePals: ParsedPalInstance[]
): ParsedPalInstance[] {
  const workerIdSet = new Set(workerPalIds);
  const picked = new Map<string, ParsedPalInstance>();
  for (const pal of candidatePals) {
    if (!workerIdSet.has(pal.instanceId)) continue;
    const prev = picked.get(pal.instanceId);
    if (!prev || (prev.location.kind !== 'base' && pal.location.kind === 'base')) {
      picked.set(pal.instanceId, pal);
    }
  }
  return Array.from(picked.values());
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
    pal.passiveIds.some(
      (pid) => Boolean(passiveMap.get(pid)?.effects.grantsNocturnal) || /Nocturnal|NonSleep|Vampire/i.test(pid)
    )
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
  // 对闲置候选池也按 instanceId 去重，避免全局箱与帕鲁箱重复出现同一只帕鲁
  const uniqueIdle = new Map<string, ParsedPalInstance>();
  for (const p of idleCandidates) {
    if (!uniqueIdle.has(p.instanceId)) uniqueIdle.set(p.instanceId, p);
  }
  return Array.from(uniqueIdle.values())
    .map((pal) => {
      const sp = speciesLookup.get(pal.speciesId);
      if (!sp) return null;
      const effectiveLevel = getEffectiveWorkLevel(pal, sp, workType);
      if (effectiveLevel <= 0) return null;
      const isNocturnal = isPalNocturnal(pal, sp, passiveMap);
      const workSpeedPct = getWorkSpeedBonusPct(pal, passiveMap);
      const weight = WORK_LEVEL_WEIGHT[effectiveLevel] ?? effectiveLevel;
      const nightBonus =
        focus === 'nocturnal_24h'
          ? (isNocturnal ? 28 : -10)
          : NIGHT_CRITICAL_WORKS.has(workType) && isNocturnal
            ? 24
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

function summarizeWorkersBySpecies(
  workers: Array<{ pal: ParsedPalInstance; sp: PalSpecies; effectiveLv: number }>
): Array<{ speciesId: string; count: number; maxLv: number }> {
  const bySp = new Map<string, { speciesId: string; count: number; maxLv: number }>();
  for (const w of workers) {
    const prev = bySp.get(w.sp.id);
    if (prev) {
      prev.count++;
      prev.maxLv = Math.max(prev.maxLv, w.effectiveLv);
    } else {
      bySp.set(w.sp.id, { speciesId: w.sp.id, count: 1, maxLv: w.effectiveLv });
    }
  }
  return Array.from(bySp.values())
    .sort((a, b) => b.maxLv - a.maxLv || b.count - a.count)
    .slice(0, 6);
}

/**
 * 据点透明工业体检核心算法（零黑盒、100% 对照实档建筑与在岗帕鲁）：
 * 1. 按 instanceId 去重在岗帕鲁，杜绝跨世界全局箱重复副本把 19 只算成 20 只；
 * 2. 识别全部 11 种实建增益设施（α/β波发生器、矿镐架、喷泉、筒仓、花坛等）并实际乘入工速与 SAN 缓冲；
 * 3. 矿场严格按「每座 3 工位上限 + 总采矿帕鲁均摊槽位」估算，牧场区分「食材放牧（蛋/奶/蜜/莓）」与「素材放牧（体液/羊毛/帕鲁油/器官）」；
 * 4. 100 分起评，每笔扣分写入 scoreBreakdown 并附上具体实建建筑与帕鲁实体依据。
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

  const currentWorkers = dedupeBaseWorkers(baseCamp.workerPalIds, candidatePals);
  const idleCandidates = candidatePals.filter(
    (p) => !workerIdSet.has(p.instanceId) && !lockedOtherSet.has(p.instanceId)
  );

  // 汇总实建设施频次与增益设施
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
  const labelFacility = (oid: string): string => {
    if (oid.startsWith('FarmBlock')) return '农田种植园';
    return (
      FRIENDLY_FACILITY_ZH[oid] ??
      facilityMap.get(oid)?.nameZh ??
      facilityLowerMap.get(oid.toLowerCase())?.nameZh ??
      oid
    );
  };

  // 检测已生效的 11 种据点增益设施
  const activeBuffs: BaseBuffFacility[] = [];
  let globalSpeedBuffPct = 0;
  let sanDrainReducePct = 0;
  const workBuffPctMap = new Map<WorkSuitabilityType, number>();
  for (const spec of BUFF_FACILITY_SPECS) {
    const cnt = countMatching((oid) => spec.match.test(oid));
    if (cnt <= 0) continue;
    activeBuffs.push({
      id: spec.id,
      labelZh: spec.labelZh,
      effectZh: spec.effectZh,
      iconPath: spec.iconPath,
      count: cnt,
    });
    if (spec.globalSpeedPct) globalSpeedBuffPct += spec.globalSpeedPct;
    if (spec.sanDrainReducePct) sanDrainReducePct += spec.sanDrainReducePct;
    if (spec.workType && spec.workBonusPct) {
      workBuffPctMap.set(spec.workType, (workBuffPctMap.get(spec.workType) ?? 0) + spec.workBonusPct);
    }
  }
  const globalSpeedMult = 1 + globalSpeedBuffPct / 100;

  // 统计每项工种需求及触发该需求的实建设施名
  const demandMap = new Map<WorkSuitabilityType, { minLv: number; slots: number; facNames: Map<string, number> }>();
  for (const placed of baseCamp.facilities) {
    // 树桩与斧 (Stump) / 矿镐架 (MiningTool) 是增益雕像，不是需要分配帕鲁常驻的工位设施
    if (/^(Stump|MiningTool|Silo|Fountain|FlowerBed|ToolBox|Snowman|TransmissionTower|Cauldron|OlympicCauldron)$/i.test(placed.objectId)) {
      continue;
    }
    const def =
      facilityMap.get(placed.objectId) ?? facilityLowerMap.get(placed.objectId.toLowerCase());
    if (!def?.requiredWork) continue;
    const prev = demandMap.get(def.requiredWork) ?? { minLv: 1, slots: 0, facNames: new Map<string, number>() };
    prev.minLv = Math.max(prev.minLv, def.minWorkLevel ?? 1);
    prev.slots += def.slots;
    const fn = labelFacility(placed.objectId);
    prev.facNames.set(fn, (prev.facNames.get(fn) ?? 0) + 1);
    demandMap.set(def.requiredWork, prev);
  }

  function measureWorkType(workType: WorkSuitabilityType) {
    let maxLv = 0;
    let totalScore = 0;
    let effectiveHourlyPower = 0;
    let nightWorkers = 0;
    let dayWorkers = 0;
    let sumSpeedMult = 0;
    let sumLv = 0;
    const matchedWorkers: Array<{ pal: ParsedPalInstance; sp: PalSpecies; effectiveLv: number; speedMult: number; nocturnal: boolean }> = [];
    const workStructMult = (1 + (workBuffPctMap.get(workType) ?? 0) / 100) * globalSpeedMult;

    for (const worker of currentWorkers) {
      const sp = speciesLookup.get(worker.speciesId);
      if (!sp) continue;
      const effectiveLv = getEffectiveWorkLevel(worker, sp, workType);
      if (effectiveLv > 0) {
        dayWorkers++;
        maxLv = Math.max(maxLv, effectiveLv);
        sumLv += effectiveLv;
        const baseWeight = WORK_LEVEL_WEIGHT[effectiveLv] ?? 1;
        totalScore += baseWeight;
        const speedPct = getWorkSpeedBonusPct(worker, passiveMap);
        const speedMult = Math.max(0.5, 1 + Math.min(200, speedPct) / 100);
        sumSpeedMult += speedMult;
        const nocturnal = isPalNocturnal(worker, sp, passiveMap);
        const uptime = nocturnal ? 1.0 : 0.72;
        effectiveHourlyPower += baseWeight * speedMult * workStructMult * uptime * gearOutputMult;
        if (nocturnal) {
          nightWorkers++;
        }
        matchedWorkers.push({ pal: worker, sp, effectiveLv, speedMult, nocturnal });
      }
    }
    const nightRatio = dayWorkers > 0 ? nightWorkers / dayWorkers : 0;
    const avgSpeedMult = dayWorkers > 0 ? sumSpeedMult / dayWorkers : 1;
    const avgLv = dayWorkers > 0 ? sumLv / dayWorkers : 0;
    return {
      maxLv,
      avgLv,
      totalScore,
      effectiveHourlyPower,
      nightWorkers,
      dayWorkers,
      nightRatio,
      avgSpeedMult,
      workStructMult,
      matchedWorkers,
    };
  }

  const workBreakdown: WorkSuitabilityGap[] = [];
  let harvestDemandSlots = 0;
  const activeHarvestWorkTypes: WorkSuitabilityType[] = [];

  for (const [workType, demand] of demandMap.entries()) {
    const stats = measureWorkType(workType);
    if (HARVEST_WORK_TYPES.has(workType)) {
      harvestDemandSlots += demand.slots;
      activeHarvestWorkTypes.push(workType);
    }

    let status: WorkSuitabilityGap['status'] = 'ok';
    if (stats.dayWorkers === 0) {
      status = 'missing';
    } else if (stats.maxLv < demand.minLv) {
      status = 'understaffed';
    } else if (
      (focus === 'nocturnal_24h' && stats.nightRatio < 0.5) ||
      (focus === 'balanced' && NIGHT_CRITICAL_WORKS.has(workType) && stats.nightRatio < 0.5)
    ) {
      status = 'night_halt';
    }

    const demandFacilityNames = Array.from(demand.facNames.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, cnt]) => (cnt > 1 ? `${name} ×${cnt}` : name));

    workBreakdown.push({
      workType,
      requiredMinLevel: demand.minLv,
      demandSlots: demand.slots,
      currentMaxLevel: stats.maxLv,
      currentTotalScore: Number(stats.totalScore.toFixed(1)),
      nightCoverageRatio: Number(stats.nightRatio.toFixed(2)),
      status,
      demandFacilityNames,
      topIdleCandidates: pickTopIdleCandidates(
        workType,
        idleCandidates,
        speciesLookup,
        passiveMap,
        focus
      ),
    });
  }

  // 搬运匹配体检（满地掉矿预警）：每只帕鲁同一时间只能干一项采收活，取其参与中的最高单工种权重求和，杜绝多面手重复记账
  let harvestWorkerScore = 0;
  if (activeHarvestWorkTypes.length > 0) {
    for (const worker of currentWorkers) {
      const sp = speciesLookup.get(worker.speciesId);
      if (!sp) continue;
      let bestWeight = 0;
      for (const wt of activeHarvestWorkTypes) {
        const lv = getEffectiveWorkLevel(worker, sp, wt);
        if (lv > 0) {
          bestWeight = Math.max(bestWeight, WORK_LEVEL_WEIGHT[lv] ?? 1);
        }
      }
      harvestWorkerScore += bestWeight;
    }
  }
  const transportStats = measureWorkType('Transport');
  const hasHeavyHarvest = harvestDemandSlots >= 2 || harvestWorkerScore >= 15;
  const transportRequiredMinLv = harvestWorkerScore >= 30 ? 3 : 2;
  const transportTargetScore = Math.max(6, Math.round(harvestWorkerScore * 0.18));
  const transportImbalanced =
    hasHeavyHarvest &&
    (transportStats.dayWorkers === 0 ||
      transportStats.totalScore < transportTargetScore ||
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
      demandFacilityNames: ['矿场/农田/牧场掉落物入箱'],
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

  // === 电力设施与耗电建筑精确盘点 ===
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
    /ElectricGenerator|EnergyGenerator_Electric|ManualElectricGenerator|AncientElectricGenerator/i.test(id)
  );
  const batteryCount = countMatching((id) => /EnergyStorage_Electric/i.test(id));
  const electricDrainRegex =
    /OilPump|ElectricKitchen|HugeKitchen|HighTechKitchen|BlastFurnace[345]|Factory_Hard_0[234]|WeaponFactory_.*0[234]|SphereFactory_.*0[234]|Refrigerator|CoolerElectric|CoolerPalFoodBox|ElectricCooler|ElectricHatchingPalEgg|MultiElectricHatching|MedicineFacility_0[23]|Ancient(BlastFurnace|CookingStove|WorkBench|FarmBlock|MultiProduct)/i;

  const electricDrainList: string[] = [];
  let electricDrainCount = 0;
  for (const [oid, c] of facilityCounts.entries()) {
    if (electricDrainRegex.test(oid)) {
      electricDrainCount += c;
      electricDrainList.push(c > 1 ? `${labelFacility(oid)} ×${c}` : labelFacility(oid));
    }
  }
  const requiredElectricPower =
    oilStdCount * 24 + oilHighCount * 34 + Math.max(0, electricDrainCount - oilTotalCount) * 8;
  const powerFulfillment =
    electricDrainCount === 0
      ? 1
      : electricStats.dayWorkers === 0 || generatorCount === 0
        ? 0
        : Math.min(1, electricStats.effectiveHourlyPower / Math.max(12, requiredElectricPower));

  // === 预估每小时产能（严格遵循实机槽位竞争、放牧物种食材/素材分流与增益乘数） ===
  const productionEstimates: BaseProductionEstimate[] = [];

  // 1) 原油提炼机产能
  if (oilTotalCount > 0) {
    const maxOilPerHour = Math.round((oilStdCount * 20 + oilHighCount * 28) * gearOutputMult);
    const estOil = Math.round(maxOilPerHour * powerFulfillment);
    const powerStatus: BaseProductionEstimate['status'] =
      powerFulfillment === 0 ? 'stalled' : powerFulfillment < 0.78 || electricStats.nightRatio < 0.5 ? 'limited' : 'optimal';
    const powerFormula =
      `${oilTotalCount} 台采油机上限 ${maxOilPerHour} 桶/时 × 供电覆盖 ${Math.round(powerFulfillment * 100)}%` +
      `（发电工力 ${Math.round(electricStats.effectiveHourlyPower)} / 需 ${requiredElectricPower}，发电机 ${generatorCount} · 蓄电池 ${batteryCount}）`;
    productionEstimates.push({
      key: 'oil',
      labelZh: '原油提炼',
      category: 'resource',
      iconPath: './icons/base/mat_oil.webp',
      facilityCount: oilTotalCount,
      workType: 'GenerateElectricity',
      estimatedPerHour: estOil,
      unitZh: '桶/小时',
      status: powerStatus,
      noteZh:
        powerFulfillment === 0
          ? '缺少发电机或发电帕鲁，采油机处于停摆状态'
          : powerFulfillment < 0.78
            ? `电力覆盖约 ${Math.round(powerFulfillment * 100)}%，增配发电帕鲁或大型发电机可跑满`
            : electricStats.nightRatio < 0.5
              ? `白昼满速，但入夜发电工休眠（蓄电池 ×${batteryCount} 可短时缓冲）`
              : `供电充足 · ${oilTotalCount} 台采油机稳定运转`,
      formulaZh: powerFormula,
      workerBreakdown: summarizeWorkersBySpecies(electricStats.matchedWorkers),
    });
  }

  // 2) 各矿种采矿场产能（实机每座矿场最多 3 工位，多矿并存时按实际采矿帕鲁数合理均摊）
  const miningSpecs: Array<{
    key: string;
    labelZh: string;
    iconPath: string;
    match: (id: string) => boolean;
    basePerSlotPerHr: number;
    capPerPit: number;
  }> = [
    { key: 'copper', labelZh: '金属矿石', iconPath: './icons/base/mat_copper.webp', match: (id) => /^CopperPit/i.test(id), basePerSlotPerHr: 95, capPerPit: 360 },
    { key: 'coal', labelZh: '石炭', iconPath: './icons/base/mat_coal.webp', match: (id) => /^CoalPit/i.test(id), basePerSlotPerHr: 80, capPerPit: 300 },
    { key: 'sulfur', labelZh: '硫磺', iconPath: './icons/base/mat_sulfur.webp', match: (id: string) => /^SulfurPit/i.test(id), basePerSlotPerHr: 80, capPerPit: 300 },
    { key: 'quartz', labelZh: '纯水晶', iconPath: './icons/base/mat_quartz.webp', match: (id) => /^QuartzPit/i.test(id), basePerSlotPerHr: 68, capPerPit: 260 },
    { key: 'hexolite', labelZh: '六棱晶矿', iconPath: './icons/base/mat_hexolite.webp', match: (id) => /^CrystalPit/i.test(id), basePerSlotPerHr: 62, capPerPit: 240 },
    { key: 'sky_ore', labelZh: '烈阳/珊瑚矿', iconPath: './icons/base/mat_skyore.webp', match: (id) => /^(SkyIslandOrePit|ManganesePit)/i.test(id), basePerSlotPerHr: 68, capPerPit: 260 },
    { key: 'stone', labelZh: '石头', iconPath: './icons/base/mat_stone.webp', match: (id) => /^StonePit/i.test(id), basePerSlotPerHr: 120, capPerPit: 420 },
  ];
  const activeMiningGroups = miningSpecs
    .map((sp) => ({ ...sp, count: countMatching(sp.match) }))
    .filter((g) => g.count > 0);
  const totalMiningPits = activeMiningGroups.reduce((sum, g) => sum + g.count, 0);
  const totalMineSlots = totalMiningPits * 3;
  const activeSlotsPerPit = totalMiningPits > 0 ? Math.min(3, miningStats.dayWorkers / totalMiningPits) : 0;
  const minerSingleBasePower =
    miningStats.dayWorkers > 0
      ? miningStats.effectiveHourlyPower / miningStats.dayWorkers / gearOutputMult
      : 0;
  const miningWorkersSummary = summarizeWorkersBySpecies(miningStats.matchedWorkers);

  for (const grp of activeMiningGroups) {
    // 单矿按均摊工位数（最多 3 槽）× 单矿工基础实效倍率 × 监控台档位倍率估算，确保换挡 1.0×/1.25×/1.5× 严格生效
    const effRatio = Math.min(1.6, minerSingleBasePower / 18);
    const rawEst = Math.round(grp.count * activeSlotsPerPit * grp.basePerSlotPerHr * effRatio * gearOutputMult);
    const est =
      miningStats.dayWorkers === 0
        ? 0
        : Math.min(Math.round(grp.count * grp.capPerPit * gearOutputMult), Math.max(12, rawEst));
    const slotNote =
      totalMiningPits > 1
        ? `共 ${miningStats.dayWorkers} 只采矿宠分摊 ${totalMiningPits} 座矿场（${totalMineSlots} 槽），均分约 ${activeSlotsPerPit.toFixed(1)} 槽/矿`
        : `${miningStats.dayWorkers} 只采矿帕鲁驻扎（上限 ${grp.count * 3} 槽）`;
    productionEstimates.push({
      key: `mine_${grp.key}`,
      labelZh: grp.labelZh,
      category: 'resource',
      iconPath: grp.iconPath,
      facilityCount: grp.count,
      workType: 'Mining',
      estimatedPerHour: est,
      unitZh: '个/小时',
      status: miningStats.dayWorkers === 0 ? 'stalled' : activeSlotsPerPit < 1.0 || transportImbalanced ? 'limited' : 'optimal',
      noteZh:
        miningStats.dayWorkers === 0
          ? '无采矿在岗帕鲁，矿场闲置'
          : activeSlotsPerPit < 1.0
            ? `矿场多于矿工（平均每矿不足 1 槽），实际会在各矿间轮流开采`
            : transportImbalanced
              ? `${slotNote}；搬运偏弱易积矿`
              : `${slotNote} · 最高 Lv.${miningStats.maxLv}`,
      formulaZh:
        `${slotNote} × 均级 Lv.${miningStats.avgLv.toFixed(1)} × 词条均速 ${miningStats.avgSpeedMult.toFixed(2)}× × 建筑增益 ${miningStats.workStructMult.toFixed(2)}× × 档位 ${gearOutputMult}×`,
      workerBreakdown: miningWorkersSummary,
    });
  }

  // 3) 伐木场产能
  const lumberCount = countMatching((id) => /^StationDeforest/i.test(id));
  if (lumberCount > 0) {
    const lumberSlots = Math.min(lumberCount * 3, deforestStats.dayWorkers);
    const singleWoodBaseRate =
      deforestStats.dayWorkers > 0
        ? deforestStats.effectiveHourlyPower / deforestStats.dayWorkers / gearOutputMult
        : 0;
    const estWood =
      deforestStats.dayWorkers === 0
        ? 0
        : Math.min(
            Math.round(lumberCount * 420 * gearOutputMult),
            Math.max(18, Math.round(lumberSlots * 110 * Math.min(1.8, singleWoodBaseRate / 16) * gearOutputMult))
          );
    productionEstimates.push({
      key: 'wood',
      labelZh: '木材砍伐',
      category: 'resource',
      iconPath: './icons/base/mat_wood.webp',
      facilityCount: lumberCount,
      workType: 'Deforest',
      estimatedPerHour: estWood,
      unitZh: '根/小时',
      status: deforestStats.dayWorkers === 0 ? 'stalled' : 'optimal',
      noteZh:
        deforestStats.dayWorkers === 0
          ? '无伐木在岗帕鲁'
          : `在岗伐木最高 Lv.${deforestStats.maxLv}（${deforestStats.dayWorkers} 只 · 占用 ${lumberSlots}/${lumberCount * 3} 槽）`,
      formulaZh:
        `${lumberSlots} 有效工位 × 均级 Lv.${deforestStats.avgLv.toFixed(1)} × 词条均速 ${deforestStats.avgSpeedMult.toFixed(2)}× × 建筑增益 ${deforestStats.workStructMult.toFixed(2)}× × 档位 ${gearOutputMult}×`,
      workerBreakdown: summarizeWorkersBySpecies(deforestStats.matchedWorkers),
    });
  }

  // 4) 农田口粮产出（受播种/浇水/采集三环木桶效应约束）
  const foodFarmCount = countMatching((id) => /^FarmBlock|^AncientFarmBlock/i.test(id));
  let estimatedFoodOutputPerHour = 0;
  let cropFoodOutputPerHour = 0;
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

    cropFoodOutputPerHour =
      missingLinks.length > 0
        ? 0
        : Math.min(Math.round(foodFarmCount * 55 * gearOutputMult), Math.round(minChainPower * 12));
    estimatedFoodOutputPerHour += cropFoodOutputPerHour;
    const farmWorkersMerged = [
      ...seedingStats.matchedWorkers,
      ...wateringStats.matchedWorkers,
      ...collectionStats.matchedWorkers,
    ];
    productionEstimates.push({
      key: 'food_crop',
      labelZh: '农田食材产出',
      category: 'resource',
      iconPath: './icons/base/mat_salad.webp',
      facilityCount: foodFarmCount,
      workType: 'Seeding',
      estimatedPerHour: cropFoodOutputPerHour,
      unitZh: '份/小时',
      status: missingLinks.length > 0 ? 'stalled' : minChainPower < foodFarmCount * 3 ? 'limited' : 'optimal',
      noteZh:
        missingLinks.length > 0
          ? `农田链条缺少：${missingLinks.join('、')}，无法闭环收获`
          : `共 ${foodFarmCount} 块农田（播种 ${seedingStats.dayWorkers} · 浇水 ${wateringStats.dayWorkers} · 采集 ${collectionStats.dayWorkers}）`,
      formulaZh:
        missingLinks.length > 0
          ? `三环缺项：${missingLinks.join(' / ')}`
          : `min(播种 ${Math.round(seedingStats.effectiveHourlyPower)}, 浇水 ${Math.round(wateringStats.effectiveHourlyPower)}, 采集 ${Math.round(collectionStats.effectiveHourlyPower)}) × 12，上限 ${Math.round(foodFarmCount * 55 * gearOutputMult)} 份/时`,
      workerBreakdown: summarizeWorkersBySpecies(farmWorkersMerged),
    });
  }

  // 5) 家畜牧场副产物（严格按物种区分：产蛋/奶/蜜/红莓的食材宠 vs 产帕鲁油/体液/羊毛/器官的素材宠）
  const ranchCount = facilityCounts.get('MonsterFarm') ?? 0;
  let edibleRanchWorkersCount = 0;
  let materialRanchWorkersCount = 0;
  let ranchFoodOutputPerHour = 0;
  if (ranchCount > 0) {
    const maxRanchSlots = ranchCount * 4;
    const activeRanchMatched = ranchStats.matchedWorkers.slice(0, maxRanchSlots);
    const edibleRanchMatched = activeRanchMatched.filter((w) => EDIBLE_RANCH_SPECIES.has(w.sp.id.toLowerCase()));
    const materialRanchMatched = activeRanchMatched.filter((w) => !EDIBLE_RANCH_SPECIES.has(w.sp.id.toLowerCase()));
    edibleRanchWorkersCount = edibleRanchMatched.length;
    materialRanchWorkersCount = materialRanchMatched.length;

    if (materialRanchMatched.length > 0) {
      const estMat = Math.round(materialRanchMatched.length * 22 * globalSpeedMult * gearOutputMult);
      productionEstimates.push({
        key: 'ranch_material',
        labelZh: '牧场素材（体液/羊毛/油/器官）',
        category: 'resource',
        iconPath: './icons/base/mat_paloil.webp',
        facilityCount: ranchCount,
        workType: 'MonsterFarm',
        estimatedPerHour: estMat,
        unitZh: '个/小时',
        status: 'optimal',
        noteZh: `${materialRanchMatched.length} 只素材型放牧帕鲁在岗（不计入口粮产出）`,
        formulaZh: `${materialRanchMatched.length} 只素材放牧宠 × 基准 22 个/时 × 建筑增益 ${globalSpeedMult.toFixed(2)}× × 档位 ${gearOutputMult}×`,
        workerBreakdown: summarizeWorkersBySpecies(materialRanchMatched),
      });
    }

    if (edibleRanchMatched.length > 0 || activeRanchMatched.length === 0) {
      ranchFoodOutputPerHour = Math.round(edibleRanchMatched.length * 24 * globalSpeedMult * gearOutputMult);
      estimatedFoodOutputPerHour += ranchFoodOutputPerHour;
      productionEstimates.push({
        key: 'ranch_food',
        labelZh: '牧场食材（蛋/奶/蜜/浆果）',
        category: 'resource',
        iconPath: './icons/base/mat_egg.webp',
        facilityCount: ranchCount,
        workType: 'MonsterFarm',
        estimatedPerHour: ranchFoodOutputPerHour,
        unitZh: '份/小时',
        status: edibleRanchMatched.length === 0 ? 'stalled' : 'optimal',
        noteZh:
          activeRanchMatched.length === 0
            ? '牧场暂无放牧帕鲁'
            : `${edibleRanchMatched.length} 只食材型放牧帕鲁在岗（牧场总槽位 ${activeRanchMatched.length}/${maxRanchSlots}）`,
        formulaZh:
          edibleRanchMatched.length === 0
            ? '当前无产蛋/奶/蜜的放牧帕鲁'
            : `${edibleRanchMatched.length} 只食材放牧宠 × 基准 24 份/时 × 建筑增益 ${globalSpeedMult.toFixed(2)}× × 档位 ${gearOutputMult}×`,
        workerBreakdown: summarizeWorkersBySpecies(edibleRanchMatched),
      });
    }
  }

  // 6) 按需制造与冶炼工力（与持续挂机产出分类展示）
  const craftCount = countMatching((id) =>
    /^(Factory_|WeaponFactory|SphereFactory|WorkBench|AncientWorkBench)/i.test(id)
  );
  if (craftCount > 0) {
    const craftIndex = Math.round(handcraftStats.effectiveHourlyPower);
    productionEstimates.push({
      key: 'handcraft',
      labelZh: '流水线制造有效工力',
      category: 'workforce',
      iconPath: './icons/base/factory.webp',
      facilityCount: craftCount,
      workType: 'Handcraft',
      estimatedPerHour: craftIndex,
      unitZh: '有效工力',
      status: handcraftStats.dayWorkers === 0 ? 'stalled' : handcraftStats.maxLv < 3 ? 'limited' : 'optimal',
      noteZh:
        handcraftStats.dayWorkers === 0
          ? '无手工在岗帕鲁，流水线队列无人推进'
          : `最高手工 Lv.${handcraftStats.maxLv} · ${handcraftStats.dayWorkers} 只在岗（按需制作球/武器/弹药）`,
      formulaZh:
        `${handcraftStats.dayWorkers} 只手工宠累计等级权重 ${Math.round(handcraftStats.totalScore)} × 词条均速 ${handcraftStats.avgSpeedMult.toFixed(2)}× × 建筑增益 ${handcraftStats.workStructMult.toFixed(2)}× × 档位 ${gearOutputMult}×`,
      workerBreakdown: summarizeWorkersBySpecies(handcraftStats.matchedWorkers),
    });
  }

  const furnaceCount = countMatching((id) => /^(BlastFurnace|AncientBlastFurnace)/i.test(id));
  if (furnaceCount > 0) {
    const flameIndex = Math.round(flameStats.effectiveHourlyPower);
    productionEstimates.push({
      key: 'smelt',
      labelZh: '熔炉冶炼与烹饪工力',
      category: 'workforce',
      iconPath: './icons/base/furnace.webp',
      facilityCount: furnaceCount,
      workType: 'EmitFlame',
      estimatedPerHour: flameIndex,
      unitZh: '有效工力',
      status: flameStats.dayWorkers === 0 ? 'stalled' : flameStats.maxLv < 3 ? 'limited' : 'optimal',
      noteZh:
        flameStats.dayWorkers === 0
          ? '无生火帕鲁，熔炉与厨房无法运作'
          : `最高生火 Lv.${flameStats.maxLv} · ${flameStats.dayWorkers} 只在岗（按需烧锭/做料理）`,
      formulaZh:
        `${flameStats.dayWorkers} 只生火宠累计等级权重 ${Math.round(flameStats.totalScore)} × 词条均速 ${flameStats.avgSpeedMult.toFixed(2)}× × 建筑增益 ${flameStats.workStructMult.toFixed(2)}× × 档位 ${gearOutputMult}×`,
      workerBreakdown: summarizeWorkersBySpecies(flameStats.matchedWorkers),
    });
  }

  // === 据点可持续发展 4 大底线检测（每一项都附可核验数值比例与实建设施依据） ===
  const totalFoodAmountPoints = currentWorkers.reduce((sum, w) => {
    const sp = speciesLookup.get(w.speciesId);
    return sum + (sp?.foodAmount ?? 4);
  }, 0);
  const totalFoodDemandPerHour = Math.round(totalFoodAmountPoints * 3.0 * gearHungerMult);
  const kitchenCount = countMatching((id) =>
    /^(CookingStove|ElectricKitchen|HugeKitchen|HighTechKitchen|AncientCookingStove|CampFire)/i.test(id)
  );
  const isPureRanchOrOilOutpost = foodFarmCount === 0 && (ranchCount > 0 || oilTotalCount > 0);

  let foodStatus: 'ok' | 'warn' | 'error' = 'ok';
  let foodHeadline = '口粮自给充足';
  let foodDetail = `农田+牧场食材约 ${estimatedFoodOutputPerHour} 份/时，覆盖在岗 ${currentWorkers.length} 只消耗（${totalFoodDemandPerHour} 份/时）。`;
  const foodEvidence: string[] = [
    `饲料箱 ×${baseCamp.foodBoxCount}`,
    `总食量点 ${totalFoodAmountPoints}`,
  ];
  if (foodFarmCount > 0) foodEvidence.push(`农田 ×${foodFarmCount}（~${cropFoodOutputPerHour}/时）`);
  if (edibleRanchWorkersCount > 0) foodEvidence.push(`食材放牧 ${edibleRanchWorkersCount} 只（~${ranchFoodOutputPerHour}/时）`);
  if (materialRanchWorkersCount > 0) foodEvidence.push(`素材放牧 ${materialRanchWorkersCount} 只（不产口粮）`);
  if (kitchenCount > 0) foodEvidence.push(`厨房/料理锅 ×${kitchenCount}`);

  if (currentWorkers.length > 0 && baseCamp.foodBoxCount === 0) {
    foodStatus = 'error';
    foodHeadline = '缺少饲料箱（必饿病）';
    foodDetail = '在岗帕鲁没有饲料箱取食，挂机短时间内就会触发饥饿与生病。';
  } else if (currentWorkers.length === 0) {
    foodHeadline = '无在岗消耗';
    foodDetail = '当前据点无驻扎打工帕鲁。';
  } else if (estimatedFoodOutputPerHour === 0) {
    foodStatus = 'warn';
    foodHeadline = isPureRanchOrOilOutpost ? '专精副产基地 · 需外调口粮' : '依赖手动补粮';
    foodDetail = `该据点无自产农田（全员 ${currentWorkers.length} 只耗粮约 ${totalFoodDemandPerHour} 份/时），定期从主基地搬沙拉入饲料箱即可。`;
  } else if (estimatedFoodOutputPerHour < totalFoodDemandPerHour) {
    foodStatus = 'warn';
    foodHeadline = isPureRanchOrOilOutpost ? '副产口粮不足自给 · 需补沙拉' : '口粮自产偏紧';
    foodDetail = `仅计入真实可食用产出 ${estimatedFoodOutputPerHour} 份/时，低于全员消耗 ${totalFoodDemandPerHour} 份/时${kitchenCount === 0 ? '且缺少厨房加工熟食' : ''}。`;
  } else if (kitchenCount === 0) {
    foodStatus = 'warn';
    foodHeadline = '食材充足（建议补厨房做沙拉）';
    foodDetail = `生食材自产 ${estimatedFoodOutputPerHour} 份/时已超消耗，补座料理锅/厨房做沙拉可同步提升工速与回 SAN。`;
  }
  const foodRatioPct =
    totalFoodDemandPerHour <= 0
      ? 100
      : Math.min(100, Math.round((estimatedFoodOutputPerHour / totalFoodDemandPerHour) * 100));

  // SAN 与心理（计入 α 波发生器减免！）
  const baseWorkersPerSpring = workGear === 'brutal' ? 4 : workGear === 'hard' ? 5 : 7;
  const effectiveWorkersPerSpring = sanDrainReducePct > 0 ? Math.round(baseWorkersPerSpring * 1.25) : baseWorkersPerSpring;
  const recommendedSprings =
    currentWorkers.length >= 4 ? Math.ceil(currentWorkers.length / effectiveWorkersPerSpring) : 0;
  const sanEvidence: string[] = [
    `帕鲁床 ${baseCamp.palBedCount}/${currentWorkers.length}`,
    `温泉 ×${baseCamp.hotSpringCount}（建议 ≥${recommendedSprings}）`,
  ];
  if (sanDrainReducePct > 0) sanEvidence.push(`α波发生器（降SAN消耗 ${sanDrainReducePct}%）`);
  const negativeWorkers = currentWorkers.filter((w) =>
    w.passiveIds.some((pid) => passiveMap.get(pid)?.tier === 'negative')
  );
  if (negativeWorkers.length > 0) {
    sanEvidence.push(`负面词条帕鲁 ${negativeWorkers.length} 只`);
  }

  let sanStatus: 'ok' | 'warn' | 'error' = 'ok';
  let sanHeadline = '食宿与回 SAN 稳健';
  let sanDetail = `床位 ${baseCamp.palBedCount}/${currentWorkers.length}、温泉 ${baseCamp.hotSpringCount} 座${sanDrainReducePct > 0 ? ' + α波发生器' : ''}，满足当前强度挂机恢复。`;
  if (baseCamp.palBedCount < currentWorkers.length) {
    sanStatus = 'error';
    sanHeadline = `床位不足（缺 ${currentWorkers.length - baseCamp.palBedCount} 张）`;
    sanDetail = '帕鲁无床睡觉会持续掉 SAN，很快引发抑郁、骨折或偷懒。';
  } else if (workGear === 'brutal' && baseCamp.hotSpringCount < recommendedSprings) {
    sanStatus = 'error';
    sanHeadline = '「残酷」超频下温泉严重不足';
    sanDetail = `残酷档 SAN 消耗翻倍，${currentWorkers.length} 只在岗建议至少 ${recommendedSprings} 座高阶温泉（当前 ${baseCamp.hotSpringCount} 座）。`;
  } else if (recommendedSprings > 0 && baseCamp.hotSpringCount < recommendedSprings) {
    sanStatus = 'warn';
    sanHeadline = `温泉偏少（建议 ${recommendedSprings} 座）`;
    sanDetail = `当前 ${baseCamp.hotSpringCount} 座温泉，${workGear === 'hard' ? '卖力档下 ' : ''}高强度挂机容易出现 SAN 偏低。`;
  } else if (workGear === 'brutal') {
    sanStatus = 'warn';
    sanHeadline = '「残酷」档需常备药品与熟食';
    sanDetail = '温泉数量达标，但残酷超频仍会加速伤病，建议常备药品柜并喂高级料理。';
  }
  const sanRatioPct =
    baseCamp.palBedCount < currentWorkers.length
      ? Math.round((baseCamp.palBedCount / Math.max(1, currentWorkers.length)) * 60)
      : recommendedSprings <= 0
        ? 100
        : Math.min(100, Math.round((baseCamp.hotSpringCount / recommendedSprings) * 100));

  // 电力与夜班（明确点出实建发电机、蓄电池、发电帕鲁和具体耗电设施清单！）
  const powerEvidence: string[] = [];
  if (generatorCount > 0) powerEvidence.push(`发电机 ×${generatorCount}`);
  else if (electricDrainCount > 0) powerEvidence.push('发电机 ×0');
  if (batteryCount > 0) powerEvidence.push(`蓄电池 ×${batteryCount}`);
  if (electricDrainCount > 0) {
    powerEvidence.push(`发电帕鲁 ${electricStats.dayWorkers} 只（夜行 ${electricStats.nightWorkers}）`);
    for (const dn of electricDrainList.slice(0, 4)) powerEvidence.push(dn);
    if (electricDrainList.length > 4) powerEvidence.push(`等共 ${electricDrainCount} 座耗电`);
  }

  let powerStatus: 'ok' | 'warn' | 'error' = 'ok';
  let powerHeadline = '无需供电（无耗电设施）';
  let powerDetail = '该据点未放置耗电建筑，无断电停产风险。';
  if (electricDrainCount > 0) {
    if (generatorCount === 0) {
      powerStatus = 'error';
      powerHeadline = '缺少发电机（耗电建筑停摆）';
      powerDetail = `实建 ${electricDrainCount} 座耗电设施（${electricDrainList.slice(0, 3).join('、')}${electricDrainList.length > 3 ? '等' : ''}），但未检测到发电机。`;
    } else if (electricStats.dayWorkers === 0) {
      powerStatus = 'error';
      powerHeadline = '有发电机但无发电帕鲁';
      powerDetail = `已建发电机 ${generatorCount} 座${batteryCount > 0 ? ` + 蓄电池 ${batteryCount} 座` : ''}，但在岗发电帕鲁为 0，${electricDrainCount} 座耗电建筑无法补电。`;
    } else if (powerFulfillment < 0.78) {
      powerStatus = 'warn';
      powerHeadline = `电力偏紧（覆盖 ${Math.round(powerFulfillment * 100)}%）`;
      powerDetail = `有效发电工力 ${Math.round(electricStats.effectiveHourlyPower)} / 估算需求 ${requiredElectricPower}，建议补高阶发电帕鲁或大型发电机。`;
    } else if (electricStats.nightRatio < 0.5) {
      powerStatus = 'warn';
      powerHeadline = batteryCount >= 2 ? '入夜依赖蓄电池缓冲' : '入夜易断电';
      powerDetail = `白昼供电充足，但发电夜班覆盖仅 ${Math.round(electricStats.nightRatio * 100)}%${batteryCount > 0 ? `（当前有 ${batteryCount} 座蓄电池缓冲）` : ''}。`;
    } else {
      powerHeadline = '24h 稳定供电';
      powerDetail = `${generatorCount} 座发电机${batteryCount > 0 ? ` + ${batteryCount} 座蓄电池` : ''} + 夜行发电覆盖 ${Math.round(electricStats.nightRatio * 100)}%，驱动全部 ${electricDrainCount} 座耗电建筑。`;
    }
  }

  // 搬运防掉矿
  const logisticsRatioPct =
    !hasHeavyHarvest
      ? 100
      : Math.min(100, Math.round((transportStats.totalScore / Math.max(1, transportTargetScore)) * 100));
  const logisticsEvidence: string[] = [
    `搬运帕鲁 ${transportStats.dayWorkers} 只（最高 Lv.${transportStats.maxLv}）`,
    `搬运权 ${transportStats.totalScore.toFixed(0)} / 目标 ≥${transportTargetScore}`,
    `产出总权 ${harvestWorkerScore.toFixed(0)}`,
  ];
  let logisticsStatus: 'ok' | 'warn' | 'error' = 'ok';
  let logisticsHeadline = '搬运与产出匹配';
  let logisticsDetail = `在岗 ${transportStats.dayWorkers} 只搬运帕鲁（权重 ${transportStats.totalScore.toFixed(0)} ≥ 需求 ${transportTargetScore}），掉落物可及时入箱。`;
  if (transportImbalanced && transportStats.dayWorkers === 0) {
    logisticsStatus = 'error';
    logisticsHeadline = '无人搬运（必满地掉矿）';
    logisticsDetail = `矿场/农田/牧场持续产出（权重 ${harvestWorkerScore.toFixed(0)}），但搬运帕鲁为 0，挂机易堆积卡顿。`;
  } else if (transportImbalanced) {
    logisticsStatus = 'warn';
    logisticsHeadline = '搬运速度偏慢';
    logisticsDetail = `产出总权 ${harvestWorkerScore.toFixed(0)} 需搬运权 ≥${transportTargetScore}（当前 ${transportStats.totalScore.toFixed(0)}），建议增配高阶搬运工。`;
  }

  // === 生成分级硬伤告警 + 100 分起评透明扣分账单 ===
  const alerts: BaseAuditResult['alerts'] = [];
  const scoreBreakdown: BaseScoreDeduction[] = [];

  if (baseCamp.palBedCount < currentWorkers.length) {
    const gap = currentWorkers.length - baseCamp.palBedCount;
    const pen = Math.min(20, gap * 5);
    scoreBreakdown.push({
      labelZh: `床位不足（缺 ${gap} 张）`,
      delta: -pen,
      reasonZh: `实建 ${baseCamp.palBedCount} 张床 < 在岗 ${currentWorkers.length} 只帕鲁`,
      category: 'bed_san',
    });
    alerts.push({
      severity: 'error',
      title: '床位不足',
      detail: `当前在岗 ${currentWorkers.length} 只，但仅有 ${baseCamp.palBedCount} 张床，易触发 SAN 下跌。`,
    });
  }

  if (currentWorkers.length > 0 && baseCamp.foodBoxCount === 0) {
    scoreBreakdown.push({
      labelZh: '缺少饲料箱',
      delta: -25,
      reasonZh: `在岗 ${currentWorkers.length} 只帕鲁无饲料箱取食`,
      category: 'food',
    });
    alerts.push({
      severity: 'error',
      title: '缺少饲料箱',
      detail: `该据点有 ${currentWorkers.length} 只在岗帕鲁，但未检测到饲料箱，易触发饥饿与生病。`,
    });
  }

  if (recommendedSprings > 0 && baseCamp.hotSpringCount < recommendedSprings) {
    const pen = workGear === 'brutal' ? 10 : baseCamp.hotSpringCount === 0 ? 8 : 5;
    scoreBreakdown.push({
      labelZh: baseCamp.hotSpringCount === 0 ? '缺少温泉设施' : `温泉数量偏少（${baseCamp.hotSpringCount}/${recommendedSprings} 座）`,
      delta: -pen,
      reasonZh: `${currentWorkers.length} 只在岗在当前档位下建议 ≥${recommendedSprings} 座温泉`,
      category: 'bed_san',
    });
    if (baseCamp.hotSpringCount === 0 && currentWorkers.length >= 6) {
      alerts.push({
        severity: 'warn',
        title: '缺少温泉设施',
        detail: `当前在岗 ${currentWorkers.length} 只帕鲁但无温泉，高强度作业下 SAN 值难以恢复。`,
      });
    }
  }

  let powerPenalizedMissingElectric = false;
  let powerPenalizedNightElectric = false;
  if (electricDrainCount > 0 && (generatorCount === 0 || electricStats.dayWorkers === 0)) {
    powerPenalizedMissingElectric = true;
    scoreBreakdown.push({
      labelZh: generatorCount === 0 ? '耗电设施缺少发电机' : '已建发电机但无发电帕鲁',
      delta: -15,
      reasonZh: `检测到 ${electricDrainCount} 座耗电建筑（${electricDrainList.slice(0, 3).join('、')}${electricDrainList.length > 3 ? '等' : ''}），发电覆盖为 0%`,
      category: 'power',
    });
  } else if (electricDrainCount > 0 && (powerFulfillment < 0.78 || electricStats.nightRatio < 0.5)) {
    powerPenalizedNightElectric = electricStats.nightRatio < 0.5;
    scoreBreakdown.push({
      labelZh: powerFulfillment < 0.78 ? '供电能力偏紧' : '发电缺少夜行值守',
      delta: -6,
      reasonZh: `供电覆盖 ${Math.round(powerFulfillment * 100)}% · 夜行发电覆盖 ${Math.round(electricStats.nightRatio * 100)}%`,
      category: 'power',
    });
  }

  if (transportImbalanced) {
    const pen = transportStats.dayWorkers === 0 ? 14 : 8;
    scoreBreakdown.push({
      labelZh: transportStats.dayWorkers === 0 ? '无搬运帕鲁（必掉矿）' : '搬运能力滞后于产出',
      delta: -pen,
      reasonZh: `搬运总权 ${transportStats.totalScore.toFixed(0)} < 建议值 ${transportTargetScore}（产出总权 ${harvestWorkerScore.toFixed(0)}）`,
      category: 'logistics',
    });
    alerts.push({
      severity: 'warn',
      title: '搬运严重失衡（满地掉矿风险）',
      detail: `采矿/伐木/农田总产出权重 ${harvestWorkerScore.toFixed(1)}（${harvestDemandSlots} 设施槽位），但搬运权重仅 ${transportStats.totalScore.toFixed(1)}（最高 Lv.${transportStats.maxLv}，${transportStats.dayWorkers} 只），易造成地面掉落物堆积卡顿。`,
    });
  }

  const missingWorks = workBreakdown.filter((w) => w.status === 'missing');
  // 若电力项已计入无发电帕鲁扣分，则避免在通用工种扣分里对 GenerateElectricity 重复扣分
  const missingWorksForScore = missingWorks.filter(
    (w) => !(powerPenalizedMissingElectric && w.workType === 'GenerateElectricity')
  );
  if (missingWorksForScore.length > 0) {
    const pen = Math.min(24, missingWorksForScore.length * 8);
    scoreBreakdown.push({
      labelZh: `${missingWorksForScore.length} 项工种无人负责`,
      delta: -pen,
      reasonZh: `空缺工种：${missingWorksForScore.map((m) => WORK_LABEL_ZH[m.workType] ?? m.workType).join('、')}（每项 -8 分，上限 -24）`,
      category: 'workforce',
    });
  }
  if (missingWorks.length > 0) {
    alerts.push({
      severity: 'error',
      title: `${missingWorks.length} 项工种红灯空缺`,
      detail: `当前无人负责：${missingWorks.map((m) => WORK_LABEL_ZH[m.workType] ?? m.workType).join('、')}，可在下方直接挑选闲置替补。`,
    });
  }

  const understaffedWorks = workBreakdown.filter((w) => w.status === 'understaffed' && w.workType !== 'Transport');
  if (understaffedWorks.length > 0) {
    const pen = Math.min(12, understaffedWorks.length * 4);
    scoreBreakdown.push({
      labelZh: `${understaffedWorks.length} 项工种等级低于设施要求`,
      delta: -pen,
      reasonZh: `${understaffedWorks.map((m) => `${WORK_LABEL_ZH[m.workType]}(当前Lv.${m.currentMaxLevel}/需Lv.${m.requiredMinLevel})`).join('、')}`,
      category: 'workforce',
    });
  }

  const nightHaltWorks = workBreakdown.filter((w) => w.status === 'night_halt');
  const nightHaltWorksForScore = nightHaltWorks.filter(
    (w) => !(powerPenalizedNightElectric && w.workType === 'GenerateElectricity')
  );
  if (nightHaltWorksForScore.length > 0) {
    const pen = Math.min(15, nightHaltWorksForScore.length * 3);
    scoreBreakdown.push({
      labelZh: `${nightHaltWorksForScore.length} 项工种入夜停工风险`,
      delta: -pen,
      reasonZh: `夜班覆盖 <50%：${nightHaltWorksForScore.map((m) => WORK_LABEL_ZH[m.workType] ?? m.workType).join('、')}（当前检查口径：${focus === 'nocturnal_24h' ? '严格 24h 全夜班' : '关键夜班'}）`,
      category: 'workforce',
    });
  }
  if (nightHaltWorks.length > 0 && focus === 'nocturnal_24h') {
    alerts.push({
      severity: 'warn',
      title: `${nightHaltWorks.length} 项工种存在夜间停工风险`,
      detail: `夜班覆盖率低于 50%：${nightHaltWorks.map((m) => WORK_LABEL_ZH[m.workType] ?? m.workType).join('、')}，建议替换为夜行种族或带「夜行性/吸血鬼」词条的帕鲁。`,
    });
  }

  if (negativeWorkers.length > 0) {
    const pen = Math.min(8, negativeWorkers.length * 2);
    const negNames = Array.from(
      new Set(negativeWorkers.map((w) => speciesLookup.get(w.speciesId)?.nameZh ?? w.speciesId))
    ).slice(0, 4);
    scoreBreakdown.push({
      labelZh: `${negativeWorkers.length} 只在岗帕鲁带负面词条`,
      delta: -pen,
      reasonZh: `涉及：${negNames.join('、')}${negativeWorkers.length > negNames.length ? '等' : ''}（每只 -2 分，上限 -8）`,
      category: 'passive',
    });
  }

  const totalDelta = scoreBreakdown.reduce((s, item) => s + item.delta, 0);
  const healthScore = Math.max(10, Math.min(100, 100 + totalDelta));

  const pillars: BaseSustainabilityCheck['pillars'] = [
    {
      key: 'food',
      labelZh: '口粮循环',
      iconPath: './icons/base/mat_salad.webp',
      status: foodStatus,
      headlineZh: foodHeadline,
      metricText: `产 ${estimatedFoodOutputPerHour} / 耗 ${totalFoodDemandPerHour} 份/时`,
      ratioPercent: foodRatioPct,
      detailZh: foodDetail,
      evidenceTags: foodEvidence,
    },
    {
      key: 'san',
      labelZh: 'SAN 与心理',
      iconPath: './icons/base/spa.webp',
      status: sanStatus,
      headlineZh: sanHeadline,
      metricText: `床位 ${baseCamp.palBedCount}/${currentWorkers.length} · 温泉 ${baseCamp.hotSpringCount}`,
      ratioPercent: sanRatioPct,
      detailZh: sanDetail,
      evidenceTags: sanEvidence,
    },
    {
      key: 'power',
      labelZh: '电力与夜班',
      iconPath: './icons/base/generator.webp',
      status: powerStatus,
      headlineZh: powerHeadline,
      metricText:
        electricDrainCount === 0
          ? '0 座耗电设施'
          : `覆盖 ${Math.round(powerFulfillment * 100)}% · ${electricDrainCount} 座耗电`,
      ratioPercent: Math.round(powerFulfillment * 100),
      detailZh: powerDetail,
      evidenceTags: powerEvidence,
    },
    {
      key: 'logistics',
      labelZh: '搬运防掉矿',
      iconPath: './icons/base/container.webp',
      status: logisticsStatus,
      headlineZh: logisticsHeadline,
      metricText: `搬运权 ${transportStats.totalScore.toFixed(0)} / 需 ${transportTargetScore}`,
      ratioPercent: logisticsRatioPct,
      detailZh: logisticsDetail,
      evidenceTags: logisticsEvidence,
    },
  ];
  const hasErr = pillars.some((p) => p.status === 'error');
  const hasWarn = pillars.some((p) => p.status === 'warn');
  const sustainability: BaseSustainabilityCheck = {
    overall: hasErr ? 'risk' : hasWarn ? 'watch' : 'sustainable',
    verdictZh: hasErr ? '存在硬伤 · 挂机易出问题' : hasWarn ? '可运行 · 建议微调黄灯项' : '食宿电搬全闭环 · 安心 24h 挂机',
    summaryZh: hasErr
      ? '下方标红项属于硬性缺口（缺床/缺饲料箱/缺供电帕鲁等），长时间离线挂机容易停产或生病。'
      : hasWarn
        ? '核心设施可正常运转，但部分环节偏紧或需跨据点补粮，点开下方依据即可逐项核对。'
        : '口粮、床位温泉、供电与搬运全部对照实档验证达标。',
    workGear,
    totalFoodDemandPerHour,
    estimatedFoodOutputPerHour,
    pillars,
  };

  return {
    baseCampId: baseCamp.baseCampId,
    dedupedWorkerCount: currentWorkers.length,
    healthScore,
    scoreBreakdown,
    activeBuffs,
    alerts,
    workBreakdown,
    productionEstimates,
    sustainability,
  };
}
