import type { PalSpecies, PassiveSkill, WorkSuitabilityType } from '../contracts/game-data';
import type { ParsedPalInstance } from '../contracts/save-schema';
import type {
  BaseAuditRequest,
  BaseAuditResult,
  BaseAuraPalStatus,
  BaseBuffFacility,
  BaseProductionEstimate,
  BaseScoreDeduction,
  BaseSustainabilityCheck,
  BaseWorkGear,
  WorkSuitabilityGap,
} from '../contracts/workers';
import { evaluateGuildLabResearch } from '../data/lab-research.ts';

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
  MultiElectricHatchingPalEgg: '大型电气孵蛋器',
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
  Clinic: '诊疗所',
  Ancient_Clinic: '古代文明诊疗所',
  BaseCampWorkHard: '监控台',
  BaseCampWorkHard02: '优质监控台',
  BaseCampWorkHard03: '古代文明监控台',
  CharacterRankUp: '帕鲁浓缩机',
  MedicalPalBed: '简陋的帕鲁床',
  MedicalPalBed_02: '松软帕鲁床',
  MedicalPalBed_03: '大型帕鲁床',
  MedicalPalBed_04: '豪华帕鲁床',
  MedicalPalBed_05: '大型高阶帕鲁床',
  PalBed: '简陋的帕鲁床',
  PalBed_02: '松软帕鲁床',
  PalBed_03: '大型帕鲁床',
  PalBed_04: '豪华帕鲁床',
  PalBed_05: '大型高阶帕鲁床',
  ItemChest: '木箱',
  ItemChest_02: '金属箱',
  ItemChest_03: '精炼金属箱',
  ItemChest_04: '帕鲁金属箱',
  BaseCampItemDispenser: '物品提取机',
  BaseCampWorkerExtraStation: '据点增援终端',
  Container01_Iron: '金属箱',
  Container02_Iron: '大型金属箱',
  WoodCrusher: '木材粉碎台',
  ManganesePit: '锰矿采矿场',
  ManganesePit_2: '珊瑚矿采矿场',
  OlympicCauldron: '圣火台',
  Cauldron: '魔女之釜',
  Lab: '帕鲁工作研究所',
};

interface BuffFacilitySpec {
  id: string;
  group: 'global' | 'work';
  match: RegExp;
  labelZh: string;
  effectZh: string;
  iconPath: string;
  noteZh?: string;
  workType?: WorkSuitabilityType;
  globalSpeedPct?: number;
  sanDrainReducePct?: number;
  workBonusPct?: number;
  /** 进阶阶梯型设施（如优质/古代监控台、普通/古代诊疗所） */
  tiers?: Array<{
    match: RegExp;
    labelZh: string;
    effectZh: string;
    iconPath: string;
    sanDrainReducePct?: number;
  }>;
}

/** 幻兽帕鲁 1.1 全量 15 项全据点增益设施（5 座全局环境设施 + 10 座专属工种雕像，全部不叠加） */
const BUFF_FACILITY_SPECS: BuffFacilitySpec[] = [
  // === 全局环境 / 速度 / SAN / 卫生 ===
  {
    id: 'beta_wave',
    group: 'global',
    match: /^WorkSpeedIncrease/i,
    labelZh: 'β波发生器',
    effectZh: '全据点工速 +20%',
    iconPath: './icons/base/buff_beta.webp',
    noteZh: '不叠加',
    globalSpeedPct: 20,
  },
  {
    id: 'alpha_wave',
    group: 'global',
    match: /^SanityDecrease/i,
    labelZh: 'α波发生器',
    effectZh: 'SAN 消耗 -10%/座（最多 2 座 = -20%）',
    iconPath: './icons/base/buff_alpha.webp',
    noteZh: '可与菇波叠加（总减免上限 90%）',
    sanDrainReducePct: 10,
  },
  {
    id: 'adv_monitor',
    group: 'global',
    match: /^BaseCampWorkHard0[23]$/i,
    labelZh: '优质 / 古代监控台',
    effectZh: '指挥兼减缓 SAN 下降',
    iconPath: './icons/base/buff_stand3.webp',
    noteZh: '1.0/1.1 进阶监控台',
    tiers: [
      {
        match: /^BaseCampWorkHard03$/i,
        labelZh: '古代文明监控台',
        effectZh: '全息指挥 · 降 SAN (-15%)',
        iconPath: './icons/base/buff_stand3.webp',
        sanDrainReducePct: 15,
      },
      {
        match: /^BaseCampWorkHard02$/i,
        labelZh: '优质监控台',
        effectZh: '指挥工作 · 降 SAN (-5%)',
        iconPath: './icons/base/buff_stand2.webp',
        sanDrainReducePct: 5,
      },
    ],
  },
  {
    id: 'clinic',
    group: 'global',
    match: /^(Clinic|Ancient_Clinic)$/i,
    labelZh: '诊疗所 / 古代诊疗所',
    effectZh: '派制药宠按等级降 SAN（最高 -25% / -55%）',
    iconPath: './icons/base/buff_ancient_clinic.webp',
    noteZh: '需制药宠驻守，随制药等级动态提升',
    tiers: [
      {
        match: /^Ancient_Clinic$/i,
        labelZh: '古代文明诊疗所',
        effectZh: '顶级卫生 · 按制药等级降 SAN（最高 -55%）',
        iconPath: './icons/base/buff_ancient_clinic.webp',
        sanDrainReducePct: 55,
      },
      {
        match: /^Clinic$/i,
        labelZh: '诊疗所',
        effectZh: '基础卫生 · 按制药等级降 SAN（最高 -25%）',
        iconPath: './icons/base/buff_clinic.webp',
        sanDrainReducePct: 25,
      },
    ],
  },
  {
    id: 'research_lab',
    group: 'global',
    match: /^Lab$/i,
    labelZh: '帕鲁工作研究所',
    effectZh: '永久研究全据点各工种加成',
    iconPath: './icons/base/buff_lab.webp',
    noteZh: '全公会共享 · 任一据点建 1 座即可',
  },
  // === 10 项专属工种效率雕像（均 +20%，不叠加；注：搬运与牧场无雕像，靠光环宠补） ===
  {
    id: 'flame_cauldron',
    group: 'work',
    match: /^OlympicCauldron$/i,
    labelZh: '圣火台',
    effectZh: '生火效率 +20%',
    iconPath: './icons/base/buff_flame.webp',
    noteZh: '不叠加',
    workType: 'EmitFlame',
    workBonusPct: 20,
  },
  {
    id: 'fountain',
    group: 'work',
    match: /^Fountain$/i,
    labelZh: '喷泉',
    effectZh: '浇水效率 +20%',
    iconPath: './icons/base/buff_fountain.webp',
    noteZh: '不叠加',
    workType: 'Watering',
    workBonusPct: 20,
  },
  {
    id: 'silo',
    group: 'work',
    match: /^Silo$/i,
    labelZh: '筒仓',
    effectZh: '播种效率 +20%',
    iconPath: './icons/base/buff_silo.webp',
    noteZh: '不叠加',
    workType: 'Seeding',
    workBonusPct: 20,
  },
  {
    id: 'transmission_tower',
    group: 'work',
    match: /^TransmissionTower$/i,
    labelZh: '输电塔',
    effectZh: '发电效率 +20%',
    iconPath: './icons/base/buff_tower.webp',
    noteZh: '不叠加',
    workType: 'GenerateElectricity',
    workBonusPct: 20,
  },
  {
    id: 'toolbox',
    group: 'work',
    match: /^ToolBox/i,
    labelZh: '大型工具箱',
    effectZh: '手工效率 +20%',
    iconPath: './icons/base/buff_toolbox.webp',
    noteZh: '不叠加',
    workType: 'Handcraft',
    workBonusPct: 20,
  },
  {
    id: 'flower_bed',
    group: 'work',
    match: /^FlowerBed$/i,
    labelZh: '花坛',
    effectZh: '采集效率 +20%',
    iconPath: './icons/base/buff_flower.webp',
    noteZh: '不叠加',
    workType: 'Collection',
    workBonusPct: 20,
  },
  {
    id: 'stump_axe',
    group: 'work',
    match: /^Stump$/i,
    labelZh: '树桩和斧头',
    effectZh: '伐木效率 +20%',
    iconPath: './icons/base/buff_lumber.webp',
    noteZh: '不叠加',
    workType: 'Deforest',
    workBonusPct: 20,
  },
  {
    id: 'mining_tool',
    group: 'work',
    match: /^MiningTool/i,
    labelZh: '矿车',
    effectZh: '采矿效率 +20%',
    iconPath: './icons/base/buff_mining.webp',
    noteZh: '不叠加',
    workType: 'Mining',
    workBonusPct: 20,
  },
  {
    id: 'witch_cauldron',
    group: 'work',
    match: /^Cauldron$/i,
    labelZh: '魔女之釜',
    effectZh: '制药效率 +20%',
    iconPath: './icons/base/buff_cauldron.webp',
    noteZh: '不叠加',
    workType: 'ProductMedicine',
    workBonusPct: 20,
  },
  {
    id: 'snowman',
    group: 'work',
    match: /^Snowman$/i,
    labelZh: '雪人',
    effectZh: '冷却效率 +20%',
    iconPath: './icons/base/buff_snowman.webp',
    noteZh: '不叠加',
    workType: 'Cool',
    workBonusPct: 20,
  },
];

/** 幻兽帕鲁 1.1 全量 12 种「其他据点帕鲁对应工种适应性 +1」光环帕鲁（不可叠加） */
const WORK_PLUS1_AURA_SPECS: Array<{
  speciesId: string;
  nameZh: string;
  workType: WorkSuitabilityType;
}> = [
  { speciesId: 'CatMage_Fire', nameZh: '炽巫猫', workType: 'EmitFlame' },
  { speciesId: 'ClioneTwins', nameZh: '莉欧·莉涅', workType: 'Watering' },
  { speciesId: 'FlowerDoll', nameZh: '花丽娜', workType: 'Seeding' },
  { speciesId: 'ElecPomeranian', nameZh: '电汪汪', workType: 'GenerateElectricity' },
  { speciesId: 'PinkRabbit', nameZh: '姬小兔', workType: 'Handcraft' },
  { speciesId: 'CloverFairy', nameZh: '幸叶茸', workType: 'Collection' },
  { speciesId: 'Deer_Ground', nameZh: '祇岳鹿', workType: 'Deforest' },
  { speciesId: 'CubeTurtle', nameZh: '重岩龟', workType: 'Mining' },
  { speciesId: 'MushroomLady', nameZh: '红菇娘', workType: 'ProductMedicine' },
  { speciesId: 'BlackPuppy_Ice', nameZh: '冬丸', workType: 'Cool' },
  { speciesId: 'Yeti', nameZh: '白绒雪怪', workType: 'Transport' },
  { speciesId: 'CuteButterfly', nameZh: '幻悦蝶', workType: 'MonsterFarm' },
];

function scaleByStar(star: number, table: [number, number, number, number, number]): number {
  const idx = Math.max(0, Math.min(4, Math.round(star || 0)));
  return table[idx];
}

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
  const workerIdSet = new Set(workerPalIds.map((id) => id.toLowerCase()));
  const picked = new Map<string, ParsedPalInstance>();
  for (const pal of candidatePals) {
    const key = pal.instanceId.toLowerCase();
    if (!workerIdSet.has(key)) continue;
    const prev = picked.get(key);
    if (!prev || (prev.location.kind !== 'base' && pal.location.kind === 'base')) {
      picked.set(key, pal);
    }
  }
  return Array.from(picked.values());
}

function getEffectiveWorkLevel(
  pal: ParsedPalInstance,
  sp: PalSpecies,
  workType: WorkSuitabilityType,
  workPlus1Providers?: Map<WorkSuitabilityType, Set<string>>
): number {
  const baseLv = sp.workSuitability[workType] ?? 0;
  if (baseLv <= 0) return 0;
  let bonusLv =
    (pal.condensationStar === 4 ? 1 : 0) + (pal.workSuitabilityBonus?.[workType] ?? 0);
  // 牧场之子 (+1) / 牧场之主 (+2) 专属词条
  if (workType === 'MonsterFarm') {
    if (pal.passiveIds.includes('WorkSuitabilityAddRank_MonsterFarm_2')) bonusLv += 2;
    else if (pal.passiveIds.includes('WorkSuitabilityAddRank_MonsterFarm_1')) bonusLv += 1;
  }
  // 1.0/1.1 全据点「其他据点帕鲁适应性 +1」光环宠（仅加成除自己以外的其他据点帕鲁；同种部署 ≥2 只时可互加）
  const providers = workPlus1Providers?.get(workType);
  if (providers && (providers.size >= 2 || (providers.size === 1 && !providers.has(pal.instanceId)))) {
    bonusLv += 1;
  }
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
    // 「啦啦队」等 Trainer*/Player* 词条仅在随身队伍中对玩家本人有效，严禁混入据点帕鲁工速
    if (/^(Trainer|Player)/i.test(pid)) continue;
    const eff = passiveMap.get(pid)?.effects.workSpeedPct;
    if (typeof eff === 'number') pct += eff;
  }
  return pct;
}

function getIndividualHungerMult(
  pal: ParsedPalInstance,
  passiveMap: Map<string, PassiveSkill>
): number {
  let reducePct = 0;
  for (const pid of pal.passiveIds) {
    if (pid === 'WorldTree_FullStomach') reducePct += 50;
    else if (pid === 'PAL_FullStomach_Down_3') reducePct += 20;
    else if (pid === 'PAL_FullStomach_Down_2') reducePct += 15;
    else if (pid === 'PAL_FullStomach_Down_1') reducePct += 10;
    else if (pid === 'PAL_FullStomach_Up_1') reducePct -= 10;
    else if (pid === 'PAL_FullStomach_Up_2') reducePct -= 15;
    else if (pid === 'WorldTree_MoveSpeed') reducePct -= 15;
    else {
      const hr = passiveMap.get(pid)?.effects.hungerReducePct;
      if (typeof hr === 'number') reducePct += hr;
    }
  }
  return Math.max(0.35, Math.min(1.5, 1 - reducePct / 100));
}

function getIndividualSanDrainDeltaPct(pal: ParsedPalInstance): number {
  let delta = 0;
  for (const pid of pal.passiveIds) {
    if (pid === 'WorldTree_Sanity') delta -= 50;
    else if (pid === 'PAL_Sanity_Down_3') delta -= 20;
    else if (pid === 'PAL_Sanity_Down_2') delta -= 15;
    else if (pid === 'PAL_Sanity_Down_1') delta -= 10;
    else if (pid === 'WorldTree_CraftSpeed') delta += 15;
    else if (pid === 'PAL_Sanity_Up_2') delta += 15;
    else if (pid === 'PAL_Sanity_Up_1') delta += 10;
  }
  return delta;
}

function pickTopIdleCandidates(
  workType: WorkSuitabilityType,
  idleCandidates: ParsedPalInstance[],
  speciesLookup: SpeciesLookup,
  passiveMap: Map<string, PassiveSkill>,
  focus: BaseAuditRequest['focus'],
  preferNocturnal = false,
  workPlus1Providers?: Map<WorkSuitabilityType, Set<string>>
): WorkSuitabilityGap['topIdleCandidates'] {
  // 对闲置候选池也按 instanceId 去重，避免全局箱与帕鲁箱重复出现同一只帕鲁
  const uniqueIdle = new Map<string, ParsedPalInstance>();
  for (const p of idleCandidates) {
    const key = p.instanceId.toLowerCase();
    if (!uniqueIdle.has(key)) uniqueIdle.set(key, p);
  }
  const scored = Array.from(uniqueIdle.values())
    .map((pal) => {
      const sp = speciesLookup.get(pal.speciesId);
      if (!sp) return null;
      const effectiveLevel = getEffectiveWorkLevel(pal, sp, workType, workPlus1Providers);
      if (effectiveLevel <= 0) return null;
      const isNocturnal = isPalNocturnal(pal, sp, passiveMap);
      const workSpeedPct = getWorkSpeedBonusPct(pal, passiveMap);
      const weight = WORK_LEVEL_WEIGHT[effectiveLevel] ?? effectiveLevel;
      const nightBonus =
        preferNocturnal
          ? (isNocturnal ? 260 : -80)
          : focus === 'nocturnal_24h'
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
      else if (preferNocturnal) tags.push('非夜行·需补不眠/吸血鬼');
      return {
        pal,
        effectiveLevel,
        isNocturnal,
        score,
        reason: tags.join(' · '),
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => {
      if (preferNocturnal && a.isNocturnal !== b.isNocturnal) {
        return a.isNocturnal ? -1 : 1;
      }
      return b.score - a.score;
    });
  return scored.slice(0, 3).map(({ pal, effectiveLevel, isNocturnal, reason }) => ({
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
  const labSummary = evaluateGuildLabResearch(req.guild);

  const speciesLookup = buildSpeciesLookup(gameData.species);
  const passiveMap = new Map(gameData.passives.map((p) => [p.id, p]));
  const facilityMap = new Map(gameData.facilities.map((f) => [f.id, f]));
  const facilityLowerMap = new Map(gameData.facilities.map((f) => [f.id.toLowerCase(), f]));

  const workerIdSet = new Set(baseCamp.workerPalIds.map((id) => id.toLowerCase()));
  const lockedOtherSet = new Set(req.lockedOtherBasePalIds.map((id) => id.toLowerCase()));

  const currentWorkers = dedupeBaseWorkers(baseCamp.workerPalIds, candidatePals);
  const idleCandidates = candidatePals.filter(
    (p) =>
      !workerIdSet.has(p.instanceId.toLowerCase()) &&
      !lockedOtherSet.has(p.instanceId.toLowerCase())
  );

  // 汇总实建设施频次与增益设施（排除未完工的蓝图建筑架）
  const facilityCounts = new Map<string, number>();
  for (const placed of baseCamp.facilities) {
    if (placed.isBuilt === false) continue;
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

  // 1) 先统计每项工种需求及触发该需求的实建设施名（排除纯雕像与未完工蓝图，保留诊疗所对制药宠的真实需求）
  const demandMap = new Map<WorkSuitabilityType, { minLv: number; slots: number; facNames: Map<string, number> }>();
  for (const placed of baseCamp.facilities) {
    if (placed.isBuilt === false) continue;
    if (
      /^(Stump|MiningTool|Silo|Fountain|FlowerBed|ToolBox|Snowman|TransmissionTower|Cauldron|OlympicCauldron|WorkSpeedIncrease|SanityDecrease|BaseCampWorkHard|Lab)/i.test(
        placed.objectId
      )
    ) {
      continue;
    }
    const def =
      facilityMap.get(placed.objectId) ?? facilityLowerMap.get(placed.objectId.toLowerCase());
    if (!def?.requiredWork) {
      if (/^(Clinic|Ancient_Clinic)$/i.test(placed.objectId)) {
        const prev = demandMap.get('ProductMedicine') ?? { minLv: 1, slots: 0, facNames: new Map<string, number>() };
        prev.minLv = Math.max(prev.minLv, /^Ancient_Clinic$/i.test(placed.objectId) ? 3 : 1);
        prev.slots += 1;
        const fn = labelFacility(placed.objectId);
        prev.facNames.set(fn, (prev.facNames.get(fn) ?? 0) + 1);
        demandMap.set('ProductMedicine', prev);
      }
      continue;
    }
    const prev = demandMap.get(def.requiredWork) ?? { minLv: 1, slots: 0, facNames: new Map<string, number>() };
    prev.minLv = Math.max(prev.minLv, def.minWorkLevel ?? 1);
    prev.slots += def.slots;
    const fn = labelFacility(placed.objectId);
    prev.facNames.set(fn, (prev.facNames.get(fn) ?? 0) + 1);
    demandMap.set(def.requiredWork, prev);
  }

  // 农田/配种/孵化/牧场/矿场/油田数量前置统计（用于精准判断哪些增益建筑和光环宠与当前据点相关）
  const foodFarmCount = countMatching((id) => /^FarmBlock|^AncientFarmBlock/i.test(id));
  if (foodFarmCount > 0) {
    // 农田需要播种、浇水、采集三环闭环：把浇水与采集也纳入工种需求清单，避免缺浇水/采集时 0 扣分且无闲置替补推荐
    for (const farmWork of ['Watering', 'Collection'] as const) {
      const prev = demandMap.get(farmWork) ?? {
        minLv: 1,
        slots: 0,
        facNames: new Map<string, number>(),
      };
      prev.minLv = Math.max(prev.minLv, 1);
      prev.slots += foodFarmCount;
      prev.facNames.set('农田种植园', (prev.facNames.get('农田种植园') ?? 0) + foodFarmCount);
      demandMap.set(farmWork, prev);
    }
  }
  const ranchCount = countMatching((id) => /^MonsterFarm$/i.test(id));
  const breedCount = countMatching((id) => /^(BreedFarm|MultiElectricHatchingPalEggWithBreed)$/i.test(id));
  const hatcherCount = countMatching((id) => /HatchingPalEgg/i.test(id));
  const oilPreCount = countMatching((id) => /^OilPump/i.test(id));
  const hasRelevantWork = (wt: WorkSuitabilityType): boolean => {
    if (demandMap.has(wt)) return true;
    if (foodFarmCount > 0 && (wt === 'Seeding' || wt === 'Watering' || wt === 'Collection')) return true;
    if (ranchCount > 0 && wt === 'MonsterFarm') return true;
    if (oilPreCount > 0 && wt === 'GenerateElectricity') return true;
    return false;
  };

  // 2) 构建 1.1 全量 15 项据点增益建筑清查表（永不隐藏未建项，且自动标明本据点是否相关）
  const buffFacilityChecklist: BaseBuffFacility[] = [];
  const activeBuffs: BaseBuffFacility[] = [];
  let globalSpeedBuffPct = 0;
  let alphaWaveSanPct = 0;
  let advMonitorSanPct = 0;
  let clinicSanPct = 0;
  const workBuffPctMap = new Map<WorkSuitabilityType, number>();

  for (const spec of BUFF_FACILITY_SPECS) {
    let labelZh = spec.labelZh;
    let effectZh = spec.effectZh;
    let iconPath = spec.iconPath;
    let cnt = 0;
    let tierSanPct = spec.sanDrainReducePct ?? 0;

    if (spec.tiers && spec.tiers.length > 0) {
      let matchedTier: (typeof spec.tiers)[number] | null = null;
      for (const tier of spec.tiers) {
        const tc = countMatching((oid) => tier.match.test(oid));
        cnt += tc;
        if (tc > 0 && !matchedTier) {
          matchedTier = tier;
        }
      }
      if (matchedTier) {
        labelZh = matchedTier.labelZh;
        effectZh = matchedTier.effectZh;
        iconPath = matchedTier.iconPath;
        tierSanPct = matchedTier.sanDrainReducePct ?? 0;
      } else {
        tierSanPct = 0;
      }
    } else {
      cnt = countMatching((oid) => spec.match.test(oid));
    }

    const built = cnt > 0;
    const relevant =
      spec.group === 'global'
        ? currentWorkers.length >= 4 || built
        : spec.workType
          ? hasRelevantWork(spec.workType) || built
          : built;

    const entry: BaseBuffFacility = {
      id: spec.id,
      group: spec.group,
      labelZh,
      effectZh,
      iconPath,
      count: cnt,
      built,
      relevant,
      workType: spec.workType,
      noteZh: spec.noteZh,
    };
    buffFacilityChecklist.push(entry);

    if (built) {
      activeBuffs.push(entry);
      if (spec.globalSpeedPct) globalSpeedBuffPct += spec.globalSpeedPct;
      if (spec.id === 'alpha_wave') {
        // 1.0/1.1 实机：α波单座 -10%，最多叠加 2 座 = -20%，且可与菇波叠加（总 SAN 减免硬上限 90%）
        alphaWaveSanPct = Math.min(20, alphaWaveSanPct + Math.min(2, cnt) * tierSanPct);
      } else if (spec.id === 'adv_monitor') {
        advMonitorSanPct = Math.max(advMonitorSanPct, tierSanPct);
      } else if (spec.id === 'clinic') {
        clinicSanPct = Math.max(clinicSanPct, tierSanPct);
      }
      if (spec.workType && spec.workBonusPct) {
        workBuffPctMap.set(spec.workType, (workBuffPctMap.get(spec.workType) ?? 0) + spec.workBonusPct);
      }
    }
  }
  const globalSpeedMult = 1 + globalSpeedBuffPct / 100;

  // 3) 1.1 全量 24 项「全据点光环帕鲁 & 育婴师词条」清查与实效换算
  const uniqueIdleMap = new Map<string, ParsedPalInstance>();
  for (const p of idleCandidates) {
    const idKey = (p.instanceId || '').toLowerCase();
    if (!idKey) continue;
    const existing = uniqueIdleMap.get(idKey);
    if (!existing || (existing.location?.kind === 'global_storage' && p.location?.kind !== 'global_storage')) {
      uniqueIdleMap.set(idKey, p);
    }
  }
  const uniqueIdleList = Array.from(uniqueIdleMap.values());
  const findIdleBySpecies = (speciesId: string): ParsedPalInstance[] => {
    const low = speciesId.toLowerCase();
    return uniqueIdleList
      .filter((p) => p.speciesId.toLowerCase() === low)
      .sort((a, b) => (b.condensationStar - a.condensationStar) || (b.level - a.level))
      .slice(0, 3);
  };
  const findDeployedBySpecies = (speciesId: string): ParsedPalInstance[] => {
    const low = speciesId.toLowerCase();
    return currentWorkers.filter((p) => p.speciesId.toLowerCase() === low);
  };

  const baseAuraChecklist: BaseAuraPalStatus[] = [];
  const workPlus1Providers = new Map<WorkSuitabilityType, Set<string>>();

  // 3a) 12 项「其他据点帕鲁对应工种适应性 +1」光环宠
  for (const ws of WORK_PLUS1_AURA_SPECS) {
    const deployed = findDeployedBySpecies(ws.speciesId);
    const ownedIdle = findIdleBySpecies(ws.speciesId);
    if (deployed.length > 0) {
      workPlus1Providers.set(ws.workType, new Set(deployed.map((p) => p.instanceId)));
    }
    const wl = WORK_LABEL_ZH[ws.workType] ?? ws.workType;
    const isRel =
      hasRelevantWork(ws.workType) ||
      (ws.workType === 'Transport' && (foodFarmCount > 0 || ranchCount > 0 || demandMap.has('Mining') || demandMap.has('Deforest'))) ||
      deployed.length > 0;
    baseAuraChecklist.push({
      id: `aura_work_${ws.workType.toLowerCase()}`,
      kind: 'work_plus1',
      speciesId: ws.speciesId,
      labelZh: `${ws.nameZh} · 全据点${wl} +1`,
      effectZh: `其他据点帕鲁「${wl}」适应性等级 +1`,
      stackRuleZh: '不可叠加',
      workType: ws.workType,
      relevant: isRel,
      active: deployed.length > 0,
      activeCount: deployed.length,
      activeEffectSummaryZh: deployed.length > 0 ? `已生效 · 其余在岗帕鲁${wl} +1 级` : undefined,
      deployedPals: deployed,
      ownedIdlePals: ownedIdle,
    });
  }

  // 3b) 11 项全局功能光环帕鲁
  const shroomerDeployed = findDeployedBySpecies('MushroomDragon_Dark');
  const shroomerSanReducePct = Math.min(
    90,
    shroomerDeployed.reduce((s, p) => s + scaleByStar(p.condensationStar, [10, 11, 12, 13, 15]), 0)
  );
  baseAuraChecklist.push({
    id: 'aura_shroomer_dark',
    kind: 'global_aura',
    speciesId: 'MushroomDragon_Dark',
    labelZh: '菇波 · 全据点减 SAN 消耗',
    effectZh: '全据点 SAN 下降速度 -10~15%（每只按星级）',
    stackRuleZh: '可与α波/监控台/诊疗所叠加（总上限 90%）',
    relevant: currentWorkers.length >= 4 || shroomerDeployed.length > 0,
    active: shroomerDeployed.length > 0,
    activeCount: shroomerDeployed.length,
    activeEffectSummaryZh:
      shroomerDeployed.length > 0
        ? `在岗 ${shroomerDeployed.length} 只 · SAN 消耗 -${shroomerSanReducePct}%${alphaWaveSanPct > 0 ? '（与α波叠加，上限 90%）' : ''}`
        : undefined,
    deployedPals: shroomerDeployed,
    ownedIdlePals: findIdleBySpecies('MushroomDragon_Dark'),
  });

  const sweetsDeployed = findDeployedBySpecies('SweetsSheep');
  const sweetsGroundDeployed = findDeployedBySpecies('SweetsSheep_Ground');
  const sweetsMaxPct = sweetsDeployed.reduce(
    (m, p) => Math.max(m, scaleByStar(p.condensationStar, [10, 12, 14, 17, 20])),
    0
  );
  const sweetsGroundMaxPct = sweetsGroundDeployed.reduce(
    (m, p) => Math.max(m, scaleByStar(p.condensationStar, [15, 17, 19, 22, 25])),
    0
  );
  const baseHungerAuraReducePct = Math.max(sweetsMaxPct, sweetsGroundMaxPct);
  baseAuraChecklist.push({
    id: 'aura_sweets_ground',
    kind: 'global_aura',
    speciesId: 'SweetsSheep_Ground',
    labelZh: '可可棉花糖 · 全据点省口粮',
    effectZh: '全据点帕鲁饱腹度消耗 -15~25%',
    stackRuleZh: '不可叠加',
    relevant: currentWorkers.length >= 6 || sweetsGroundDeployed.length > 0,
    active: sweetsGroundDeployed.length > 0,
    activeCount: sweetsGroundDeployed.length,
    activeEffectSummaryZh: sweetsGroundDeployed.length > 0 ? `已生效 · 全据点饱腹消耗 -${sweetsGroundMaxPct}%` : undefined,
    deployedPals: sweetsGroundDeployed,
    ownedIdlePals: findIdleBySpecies('SweetsSheep_Ground'),
  });
  baseAuraChecklist.push({
    id: 'aura_sweets',
    kind: 'global_aura',
    speciesId: 'SweetsSheep',
    labelZh: '棉花糖 · 全据点省口粮',
    effectZh: '全据点帕鲁饱腹度消耗 -10~20%',
    stackRuleZh: '不可叠加',
    relevant: (currentWorkers.length >= 6 && sweetsGroundDeployed.length === 0) || sweetsDeployed.length > 0,
    active: sweetsDeployed.length > 0,
    activeCount: sweetsDeployed.length,
    activeEffectSummaryZh: sweetsDeployed.length > 0 ? `已生效 · 全据点饱腹消耗 -${sweetsMaxPct}%` : undefined,
    deployedPals: sweetsDeployed,
    ownedIdlePals: findIdleBySpecies('SweetsSheep'),
  });

  const lulluDeployed = findDeployedBySpecies('LeafPrincess');
  // 春彩娘 2 只后边际递减，取前 2 只主导增幅换算折合生长提速
  const lulluSortedPcts = lulluDeployed
    .map((p) => scaleByStar(p.condensationStar, [50, 55, 60, 65, 70]))
    .sort((a, b) => b - a);
  const lulluEffectiveBonusPct =
    lulluSortedPcts.length === 0
      ? 0
      : Math.round(
          (lulluSortedPcts[0] ?? 0) * 0.25 +
            (lulluSortedPcts[1] ?? 0) * 0.1 +
            Math.max(0, lulluSortedPcts.length - 2) * 3
        );
  const lulluGrowthMult = 1 + lulluEffectiveBonusPct / 100;
  baseAuraChecklist.push({
    id: 'aura_lullu',
    kind: 'global_aura',
    speciesId: 'LeafPrincess',
    labelZh: '春彩娘 · 农田生长加速',
    effectZh: '全据点农田作物生长速度 +50~70%',
    stackRuleZh: '可叠加（2 只后明显递减）',
    relevant: foodFarmCount > 0 || lulluDeployed.length > 0,
    active: lulluDeployed.length > 0,
    activeCount: lulluDeployed.length,
    activeEffectSummaryZh:
      lulluDeployed.length > 0
        ? `在岗 ${lulluDeployed.length} 只 · 农田综合提速约 +${lulluEffectiveBonusPct}%`
        : undefined,
    deployedPals: lulluDeployed,
    ownedIdlePals: findIdleBySpecies('LeafPrincess'),
  });

  const pruneliaDeployed = findDeployedBySpecies('BlueberryFairy');
  const pruneliaYieldBonusPct = pruneliaDeployed.reduce(
    (s, p) => s + scaleByStar(p.condensationStar, [18, 22, 26, 30, 35]),
    0
  );
  const pruneliaYieldMult = 1 + pruneliaYieldBonusPct / 100;
  baseAuraChecklist.push({
    id: 'aura_prunelia',
    kind: 'global_aura',
    speciesId: 'BlueberryFairy',
    labelZh: '梅莉姆 · 农田收获增产',
    effectZh: '全据点农田作物收获量 +18~35%（每只按星级）',
    stackRuleZh: '可多只叠加',
    relevant: foodFarmCount > 0 || pruneliaDeployed.length > 0,
    active: pruneliaDeployed.length > 0,
    activeCount: pruneliaDeployed.length,
    activeEffectSummaryZh:
      pruneliaDeployed.length > 0 ? `在岗 ${pruneliaDeployed.length} 只 · 农田收获量 +${pruneliaYieldBonusPct}%` : undefined,
    deployedPals: pruneliaDeployed,
    ownedIdlePals: findIdleBySpecies('BlueberryFairy'),
  });

  const bralohaDeployed = findDeployedBySpecies('Plesiosaur');
  const bralohaEggPct = bralohaDeployed.reduce(
    (m, p) => Math.max(m, scaleByStar(p.condensationStar, [20, 27, 35, 42, 50])),
    0
  );
  baseAuraChecklist.push({
    id: 'aura_braloha',
    kind: 'global_aura',
    speciesId: 'Plesiosaur',
    labelZh: '梁叶龙 · 配种产蛋加速',
    effectZh: '全据点配种牧场产蛋速度 +20~50%',
    stackRuleZh: '不可叠加',
    relevant: breedCount > 0 || bralohaDeployed.length > 0,
    active: bralohaDeployed.length > 0,
    activeCount: bralohaDeployed.length,
    activeEffectSummaryZh:
      bralohaDeployed.length > 0
        ? `已生效 · 配种产蛋 +${bralohaEggPct}%${breedCount === 0 ? '（本据点当前无配种牧场）' : ''}`
        : undefined,
    deployedPals: bralohaDeployed,
    ownedIdlePals: findIdleBySpecies('Plesiosaur'),
  });

  const thunderBirdDeployed = findDeployedBySpecies('ThunderFluffyBird');
  const thunderHatchPct = thunderBirdDeployed.reduce(
    (m, p) => Math.max(m, scaleByStar(p.condensationStar, [20, 25, 30, 35, 40])),
    0
  );
  baseAuraChecklist.push({
    id: 'aura_thunder_bird',
    kind: 'global_aura',
    speciesId: 'ThunderFluffyBird',
    labelZh: '雷云鹫 · 孵蛋速度加速',
    effectZh: '全据点帕鲁蛋孵化速度 +20~40%',
    stackRuleZh: '不可叠加',
    relevant: breedCount > 0 || hatcherCount > 0 || thunderBirdDeployed.length > 0,
    active: thunderBirdDeployed.length > 0,
    activeCount: thunderBirdDeployed.length,
    activeEffectSummaryZh: thunderBirdDeployed.length > 0 ? `已生效 · 孵化速度 +${thunderHatchPct}%` : undefined,
    deployedPals: thunderBirdDeployed,
    ownedIdlePals: findIdleBySpecies('ThunderFluffyBird'),
  });

  const anubisDeployedCount = findDeployedBySpecies('Anubis').length;
  const sekhmetDeployed = findDeployedBySpecies('Sekhmet');
  const sekhmetAnubisBoostPct = sekhmetDeployed.reduce(
    (m, p) => Math.max(m, scaleByStar(p.condensationStar, [20, 25, 30, 35, 40])),
    0
  );
  baseAuraChecklist.push({
    id: 'aura_sekhmet',
    kind: 'global_aura',
    speciesId: 'Sekhmet',
    labelZh: '塞赫麦特 · 阿努比斯工速增幅',
    effectZh: '据点内所有阿努比斯工作速度 +20~40%',
    stackRuleZh: '不可叠加',
    relevant: anubisDeployedCount > 0 || sekhmetDeployed.length > 0,
    active: sekhmetDeployed.length > 0 && anubisDeployedCount > 0,
    activeCount: sekhmetDeployed.length,
    activeEffectSummaryZh:
      sekhmetDeployed.length > 0
        ? anubisDeployedCount > 0
          ? `已生效 · 正在增幅 ${anubisDeployedCount} 只阿努比斯 (+${sekhmetAnubisBoostPct}%)`
          : '已在岗（当前据点暂无阿努比斯受加成）'
        : undefined,
    deployedPals: sekhmetDeployed,
    ownedIdlePals: findIdleBySpecies('Sekhmet'),
  });

  const jellyFairyDeployed = findDeployedBySpecies('JellyfishFairy');
  const jellyGhostDeployed = findDeployedBySpecies('JellyfishGhost');
  const jellyPairActive = jellyFairyDeployed.length > 0 && jellyGhostDeployed.length > 0;
  const jellyFairyBoostPct = jellyPairActive
    ? jellyFairyDeployed.reduce((m, p) => Math.max(m, scaleByStar(p.condensationStar, [50, 65, 80, 100, 120])), 0)
    : 0;
  const jellyGhostBoostPct = jellyPairActive
    ? jellyGhostDeployed.reduce((m, p) => Math.max(m, scaleByStar(p.condensationStar, [50, 65, 80, 100, 120])), 0)
    : 0;
  baseAuraChecklist.push({
    id: 'aura_jellyfish_pair',
    kind: 'global_aura',
    speciesId: 'JellyfishFairy',
    labelZh: '海月仙 + 海月灵 · 双人浇水联动',
    effectZh: '两者同时在据点时，互相浇水工速 +50~120%',
    stackRuleZh: '双人联动 · 不可叠加',
    workType: 'Watering',
    relevant: jellyFairyDeployed.length > 0 || jellyGhostDeployed.length > 0,
    active: jellyPairActive,
    activeCount: jellyFairyDeployed.length + jellyGhostDeployed.length,
    activeEffectSummaryZh: jellyPairActive
      ? `双人已联动 · 浇水工速 +${Math.max(jellyFairyBoostPct, jellyGhostBoostPct)}%`
      : jellyFairyDeployed.length > 0 || jellyGhostDeployed.length > 0
        ? '仅上阵其一，补齐另一只即可触发浇水联动'
        : undefined,
    deployedPals: [...jellyFairyDeployed, ...jellyGhostDeployed],
    ownedIdlePals: [...findIdleBySpecies('JellyfishFairy'), ...findIdleBySpecies('JellyfishGhost')].slice(0, 3),
  });

  const kingWhaleDeployed = findDeployedBySpecies('KingWhale');
  baseAuraChecklist.push({
    id: 'aura_king_whale',
    kind: 'global_aura',
    speciesId: 'KingWhale',
    labelZh: '奥沧鲸 · 据点空防炮击',
    effectZh: '据点上空持续盘旋并远程炮轰入侵敌人',
    stackRuleZh: '每据点限 1 只',
    relevant: kingWhaleDeployed.length > 0,
    active: kingWhaleDeployed.length > 0,
    activeCount: kingWhaleDeployed.length,
    activeEffectSummaryZh: kingWhaleDeployed.length > 0 ? '已在岗 · 据点空防值守中' : undefined,
    deployedPals: kingWhaleDeployed,
    ownedIdlePals: findIdleBySpecies('KingWhale'),
  });

  // 3c) 1.0/1.1 唯一全据点被动光环词条：「育婴师」(MutationPal_Babysitter)
  const babysitterDeployed = currentWorkers.filter((p) => p.passiveIds.includes('MutationPal_Babysitter'));
  const babysitterIdle = uniqueIdleList
    .filter((p) => p.passiveIds.includes('MutationPal_Babysitter'))
    .sort((a, b) => b.level - a.level)
    .slice(0, 3);
  baseAuraChecklist.push({
    id: 'aura_passive_babysitter',
    kind: 'passive_aura',
    passiveId: 'MutationPal_Babysitter',
    labelZh: '词条「育婴师」· 配种/孵化双加速',
    effectZh: '携此彩词条驻守据点：配种产蛋 +30%、孵化 +30%',
    stackRuleZh: '全据点被动光环词条',
    relevant: breedCount > 0 || hatcherCount > 0 || babysitterDeployed.length > 0,
    active: babysitterDeployed.length > 0,
    activeCount: babysitterDeployed.length,
    activeEffectSummaryZh:
      babysitterDeployed.length > 0
        ? `在岗 ${babysitterDeployed.length} 只携带「育婴师」· 产蛋/孵化 +30%`
        : undefined,
    deployedPals: babysitterDeployed,
    ownedIdlePals: babysitterIdle,
  });

  // 诊疗所 / 古代文明诊疗所按实机最高在岗制药等级动态折算（无制药宠驻守时效果为 0）
  const maxMedicineLv = currentWorkers.reduce((mx, w) => {
    const sp = speciesLookup.get(w.speciesId);
    if (!sp) return mx;
    return Math.max(mx, getEffectiveWorkLevel(w, sp, 'ProductMedicine', workPlus1Providers));
  }, 0);
  const effectiveClinicSanPct =
    clinicSanPct <= 0 || maxMedicineLv <= 0
      ? 0
      : clinicSanPct >= 50
        ? Math.min(55, Math.round(maxMedicineLv * 5.5))
        : Math.min(25, Math.round(maxMedicineLv * 2.5));
  clinicSanPct = effectiveClinicSanPct;

  // 合并最终 SAN 减免（1.1 实机规则：α波单座 -10% 最多 2 座、菇波每只 -10~15%、监控台 -5/-15%、诊疗所随制药等级最高 -25/-55%，全部加算并硬封顶 90%）
  const totalBaseSanReducePct = Math.min(90, alphaWaveSanPct + shroomerSanReducePct + advMonitorSanPct + clinicSanPct);

  function measureWorkType(workType: WorkSuitabilityType) {
    let maxLv = 0;
    let totalScore = 0;
    let effectiveHourlyPower = 0;
    let nightWorkers = 0;
    let dayWorkers = 0;
    let sumSpeedMult = 0;
    let sumLv = 0;
    const matchedWorkers: Array<{ pal: ParsedPalInstance; sp: PalSpecies; effectiveLv: number; speedMult: number; nocturnal: boolean }> = [];
    const labWorkPct = labSummary.workSpeedBonusPct[workType] ?? 0;
    const workStructMult = (1 + ((workBuffPctMap.get(workType) ?? 0) + labWorkPct) / 100) * globalSpeedMult;

    for (const worker of currentWorkers) {
      const sp = speciesLookup.get(worker.speciesId);
      if (!sp) continue;
      const effectiveLv = getEffectiveWorkLevel(worker, sp, workType, workPlus1Providers);
      if (effectiveLv > 0) {
        dayWorkers++;
        maxLv = Math.max(maxLv, effectiveLv);
        sumLv += effectiveLv;
        const baseWeight = WORK_LEVEL_WEIGHT[effectiveLv] ?? 1;
        totalScore += baseWeight;
        let speedPct = getWorkSpeedBonusPct(worker, passiveMap);
        // 塞赫麦特：据点中全部阿努比斯工速 +20~40%
        if (sekhmetAnubisBoostPct > 0 && sp.id.toLowerCase() === 'anubis') {
          speedPct += sekhmetAnubisBoostPct;
        }
        // 海月仙 + 海月灵双人浇水联动
        if (workType === 'Watering' && jellyPairActive) {
          if (sp.id.toLowerCase() === 'jellyfishfairy') speedPct += jellyFairyBoostPct;
          if (sp.id.toLowerCase() === 'jellyfishghost') speedPct += jellyGhostBoostPct;
        }
        const speedMult = Math.max(0.5, 1 + Math.min(600, speedPct) / 100);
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
      labWorkPct,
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
        focus,
        status === 'night_halt',
        workPlus1Providers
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
        const lv = getEffectiveWorkLevel(worker, sp, wt, workPlus1Providers);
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
        focus,
        false,
        workPlus1Providers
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

  const oilStdCount = countMatching((id) => /^OilPump$/i.test(id));
  const oilHighCount = countMatching((id) => /^OilPump02$/i.test(id));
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
  const rawRequiredElectricPower =
    oilStdCount * 24 + oilHighCount * 34 + Math.max(0, electricDrainCount - oilTotalCount) * 8;
  const requiredElectricPower = Math.max(
    0,
    Math.round(rawRequiredElectricPower * (1 - labSummary.powerConsumptionReducePct / 100))
  );
  const powerFulfillment =
    electricDrainCount === 0
      ? 1
      : electricStats.dayWorkers === 0 || generatorCount === 0
        ? 0
        : Math.min(1, electricStats.effectiveHourlyPower / Math.max(12, requiredElectricPower));

  // === 预估每小时产能（严格遵循实机槽位竞争、放牧物种食材/素材分流与增益/研究所乘数） ===
  const productionEstimates: BaseProductionEstimate[] = [];

  // 1) 原油提炼机产能（计入研究所采油效率加成，最高 +90%）
  if (oilTotalCount > 0) {
    const oilLabMult = 1 + labSummary.oilExtractionBonusPct / 100;
    const maxOilPerHour = Math.round((oilStdCount * 20 + oilHighCount * 28) * oilLabMult * gearOutputMult);
    const estOil = Math.round(maxOilPerHour * powerFulfillment);
    const powerStatus: BaseProductionEstimate['status'] =
      powerFulfillment === 0 ? 'stalled' : powerFulfillment < 0.78 || electricStats.nightRatio < 0.5 ? 'limited' : 'optimal';
    const oilLabTag = labSummary.oilExtractionBonusPct > 0 ? `（含研究所采油 +${labSummary.oilExtractionBonusPct}%）` : '';
    const powerSaveTag = labSummary.powerConsumptionReducePct > 0 ? ` · 研究所省电 -${labSummary.powerConsumptionReducePct}%` : '';
    const powerFormula =
      `${oilTotalCount} 台采油机上限 ${maxOilPerHour} 桶/时${oilLabTag} × 供电覆盖 ${Math.round(powerFulfillment * 100)}%` +
      `（发电工力 ${Math.round(electricStats.effectiveHourlyPower)} / 需 ${requiredElectricPower}，发电机 ${generatorCount} · 蓄电池 ${batteryCount}${powerSaveTag}）`;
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
  // 按多工种并发折算每位采矿帕鲁的实际采矿工时占比（避免兼职浇水/手工/制药的全能宠被当成 100% 专职矿工）
  const activeDemandedJobs = Array.from(demandMap.keys()).filter((wt) => wt !== 'Transport' && wt !== 'GenerateElectricity');
  let effectiveMinerCount = 0;
  for (const mw of miningStats.matchedWorkers) {
    let competingJobs = 0;
    for (const jt of activeDemandedJobs) {
      if (getEffectiveWorkLevel(mw.pal, mw.sp, jt, workPlus1Providers) > 0) {
        competingJobs++;
      }
    }
    const share = competingJobs <= 1 ? 1.0 : Math.max(0.35, 1 / (1 + (competingJobs - 1) * 0.55));
    effectiveMinerCount += share;
  }
  const effectiveMinerSharePct =
    miningStats.dayWorkers > 0 ? Math.round((effectiveMinerCount / miningStats.dayWorkers) * 100) : 0;
  const activeSlotsPerPit = totalMiningPits > 0 ? Math.min(3, effectiveMinerCount / totalMiningPits) : 0;
  const minerSingleBasePower =
    miningStats.dayWorkers > 0
      ? miningStats.effectiveHourlyPower / miningStats.dayWorkers / gearOutputMult
      : 0;
  const miningWorkersSummary = summarizeWorkersBySpecies(miningStats.matchedWorkers);

  for (const grp of activeMiningGroups) {
    // 单矿按并发折算有效工位数（最多 3 槽）× 单矿工基础实效倍率（平滑递减曲线，真实反映 1.1 Lv.6-10 / 词条 / 矿车 / 研究所提升）× 监控台档位倍率
    const effRatio =
      minerSingleBasePower <= 18
        ? minerSingleBasePower / 18
        : 1 + Math.log1p((minerSingleBasePower - 18) / 22) * 1.15;
    const rawEst = Math.round(grp.count * activeSlotsPerPit * grp.basePerSlotPerHr * effRatio * gearOutputMult);
    const est =
      miningStats.dayWorkers === 0
        ? 0
        : Math.min(Math.round(grp.count * grp.capPerPit * 3.5 * gearOutputMult), Math.max(12, rawEst));
    const slotNote =
      totalMiningPits > 1
        ? `共 ${miningStats.dayWorkers} 只矿工（兼职折算等效 ${effectiveMinerCount.toFixed(1)} 人 · ${effectiveMinerSharePct}%）分摊 ${totalMiningPits} 座矿场，均分 ${activeSlotsPerPit.toFixed(1)} 槽/矿`
        : `${miningStats.dayWorkers} 只采矿帕鲁（等效 ${effectiveMinerCount.toFixed(1)} 专职 · 上限 ${grp.count * 3} 槽）`;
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
        `${slotNote} × 均级 Lv.${miningStats.avgLv.toFixed(1)} × 词条均速 ${miningStats.avgSpeedMult.toFixed(2)}× × 建筑增益 ${miningStats.workStructMult.toFixed(2)}×${miningStats.labWorkPct > 0 ? `（含研究所 +${miningStats.labWorkPct}%）` : ''} × 档位 ${gearOutputMult}×`,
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
    const woodEffRatio =
      singleWoodBaseRate <= 16
        ? singleWoodBaseRate / 16
        : 1 + Math.log1p((singleWoodBaseRate - 16) / 20) * 1.15;
    const estWood =
      deforestStats.dayWorkers === 0
        ? 0
        : Math.min(
            Math.round(lumberCount * 1400 * gearOutputMult),
            Math.max(18, Math.round(lumberSlots * 110 * woodEffRatio * gearOutputMult))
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
        `${lumberSlots} 有效工位 × 均级 Lv.${deforestStats.avgLv.toFixed(1)} × 词条均速 ${deforestStats.avgSpeedMult.toFixed(2)}× × 建筑增益 ${deforestStats.workStructMult.toFixed(2)}×${deforestStats.labWorkPct > 0 ? `（含研究所 +${deforestStats.labWorkPct}%）` : ''} × 档位 ${gearOutputMult}×`,
      workerBreakdown: summarizeWorkersBySpecies(deforestStats.matchedWorkers),
    });
  }

  // 4) 农田口粮产出（受播种/浇水/采集三环木桶效应约束 + 春彩娘生长提速 + 梅莉姆收获增产！）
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

    const labFarmMult =
      (1 + labSummary.farmYieldBonusPct / 100) * (1 + (labSummary.farmGrowthBonusPct * 0.5) / 100);
    const farmAuraMult = lulluGrowthMult * pruneliaYieldMult * labFarmMult;
    cropFoodOutputPerHour =
      missingLinks.length > 0
        ? 0
        : Math.min(
            Math.round(foodFarmCount * 55 * gearOutputMult * farmAuraMult),
            Math.round(minChainPower * 12 * farmAuraMult)
          );
    estimatedFoodOutputPerHour += cropFoodOutputPerHour;
    const farmWorkersMerged = [
      ...seedingStats.matchedWorkers,
      ...wateringStats.matchedWorkers,
      ...collectionStats.matchedWorkers,
    ];
    const labFarmParts: string[] = [];
    if (labSummary.farmYieldBonusPct > 0) labFarmParts.push(`研究所收成+${labSummary.farmYieldBonusPct}%`);
    if (labSummary.farmGrowthBonusPct > 0) labFarmParts.push(`研究所生长+${labSummary.farmGrowthBonusPct}%`);
    const farmAuraNote =
      farmAuraMult > 1.001
        ? ` × 农田光环 ${farmAuraMult.toFixed(2)}×${lulluDeployed.length > 0 ? `(春彩娘×${lulluDeployed.length})` : ''}${pruneliaDeployed.length > 0 ? `(梅莉姆×${pruneliaDeployed.length})` : ''}${labFarmParts.length > 0 ? `(${labFarmParts.join(' · ')})` : ''}`
        : '';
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
          : `min(播种 ${Math.round(seedingStats.effectiveHourlyPower)}, 浇水 ${Math.round(wateringStats.effectiveHourlyPower)}, 采集 ${Math.round(collectionStats.effectiveHourlyPower)}) × 12${farmAuraNote}，上限 ${Math.round(foodFarmCount * 55 * gearOutputMult * farmAuraMult)} 份/时`,
      workerBreakdown: summarizeWorkersBySpecies(farmWorkersMerged),
    });
  }

  // 5) 家畜牧场副产物（严格按物种区分：产蛋/奶/蜜/红莓/棉花糖/蘑菇的食材宠 vs 产帕鲁油/体液/羊毛/器官的素材宠）
  let edibleRanchWorkersCount = 0;
  let materialRanchWorkersCount = 0;
  let ranchFoodOutputPerHour = 0;
  if (ranchCount > 0) {
    const maxRanchSlots = ranchCount * 4;
    const sortedRanchWorkers = ranchStats.matchedWorkers
      .slice()
      .sort((a, b) => b.effectiveLv - a.effectiveLv || b.speedMult - a.speedMult);
    const activeRanchMatched = sortedRanchWorkers.slice(0, maxRanchSlots);
    const edibleRanchMatched = activeRanchMatched.filter((w) => EDIBLE_RANCH_SPECIES.has(w.sp.id.toLowerCase()));
    const materialRanchMatched = activeRanchMatched.filter((w) => !EDIBLE_RANCH_SPECIES.has(w.sp.id.toLowerCase()));
    edibleRanchWorkersCount = edibleRanchMatched.length;
    materialRanchWorkersCount = materialRanchMatched.length;

    const ranchWorkerOutputFactor = (w: (typeof activeRanchMatched)[number]): number => {
      const lvFactor = 1 + Math.max(0, w.effectiveLv - 1) * 0.35;
      const spdFactor = 0.7 + 0.3 * Math.min(2.5, w.speedMult);
      const uptimeFactor = w.nocturnal ? 1.0 : 0.78;
      return lvFactor * spdFactor * uptimeFactor;
    };

    if (materialRanchMatched.length > 0) {
      const matFactorSum = materialRanchMatched.reduce((sum, w) => sum + ranchWorkerOutputFactor(w), 0);
      const avgMatLv = materialRanchMatched.reduce((sum, w) => sum + w.effectiveLv, 0) / materialRanchMatched.length;
      const estMat = Math.round(matFactorSum * 22 * globalSpeedMult * gearOutputMult);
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
        formulaZh: `${materialRanchMatched.length} 只素材放牧宠（均牧场 Lv.${avgMatLv.toFixed(1)}） × 基准 22 个/时 × 建筑增益 ${globalSpeedMult.toFixed(2)}× × 档位 ${gearOutputMult}×`,
        workerBreakdown: summarizeWorkersBySpecies(materialRanchMatched),
      });
    }

    if (edibleRanchMatched.length > 0 || activeRanchMatched.length === 0) {
      const foodFactorSum = edibleRanchMatched.reduce((sum, w) => sum + ranchWorkerOutputFactor(w), 0);
      const avgFoodLv =
        edibleRanchMatched.length > 0
          ? edibleRanchMatched.reduce((sum, w) => sum + w.effectiveLv, 0) / edibleRanchMatched.length
          : 0;
      ranchFoodOutputPerHour = Math.round(foodFactorSum * 24 * globalSpeedMult * gearOutputMult);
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
            : `${edibleRanchMatched.length} 只食材放牧宠（均牧场 Lv.${avgFoodLv.toFixed(1)}） × 基准 24 份/时 × 建筑增益 ${globalSpeedMult.toFixed(2)}× × 档位 ${gearOutputMult}×`,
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
        `${handcraftStats.dayWorkers} 只手工宠累计等级权重 ${Math.round(handcraftStats.totalScore)} × 词条均速 ${handcraftStats.avgSpeedMult.toFixed(2)}× × 建筑增益 ${handcraftStats.workStructMult.toFixed(2)}×${handcraftStats.labWorkPct > 0 ? `（含研究所 +${handcraftStats.labWorkPct}%）` : ''} × 档位 ${gearOutputMult}×`,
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
        `${flameStats.dayWorkers} 只生火宠累计等级权重 ${Math.round(flameStats.totalScore)} × 词条均速 ${flameStats.avgSpeedMult.toFixed(2)}× × 建筑增益 ${flameStats.workStructMult.toFixed(2)}×${flameStats.labWorkPct > 0 ? `（含研究所 +${flameStats.labWorkPct}%）` : ''} × 档位 ${gearOutputMult}×`,
      workerBreakdown: summarizeWorkersBySpecies(flameStats.matchedWorkers),
    });
  }

  // === 据点可持续发展 4 大底线检测（计入单体食量词条 + 棉花糖/可可棉花糖省粮光环 + 高阶温泉/监控台/诊疗所/菇波） ===
  const rawFoodAmountPoints = currentWorkers.reduce((sum, w) => {
    const sp = speciesLookup.get(w.speciesId);
    return sum + (sp?.foodAmount ?? 4);
  }, 0);
  const adjustedFoodAmountPoints = currentWorkers.reduce((sum, w) => {
    const sp = speciesLookup.get(w.speciesId);
    return sum + (sp?.foodAmount ?? 4) * getIndividualHungerMult(w, passiveMap);
  }, 0);
  const baseHungerAuraMult = Math.max(0.5, 1 - baseHungerAuraReducePct / 100);
  const totalFoodDemandPerHour = Math.round(adjustedFoodAmountPoints * 3.0 * gearHungerMult * baseHungerAuraMult);
  const kitchenCount = countMatching((id) =>
    /^(CookingStove|ElectricKitchen|HugeKitchen|HighTechKitchen|AncientCookingStove|CampFire)/i.test(id)
  );
  const isPureRanchOrOilOutpost = foodFarmCount === 0 && (ranchCount > 0 || oilTotalCount > 0);

  let foodStatus: 'ok' | 'warn' | 'error' = 'ok';
  let foodHeadline = '口粮自给充足';
  let foodDetail = `农田+牧场食材约 ${estimatedFoodOutputPerHour} 份/时，覆盖在岗 ${currentWorkers.length} 只消耗（${totalFoodDemandPerHour} 份/时）。`;
  const foodEvidence: string[] = [
    `饲料箱 ×${baseCamp.foodBoxCount}`,
    `总食量点 ${rawFoodAmountPoints}`,
  ];
  if (baseHungerAuraReducePct > 0) foodEvidence.push(`棉花糖光环 -${baseHungerAuraReducePct}% 饱腹消耗`);
  if (Math.abs(adjustedFoodAmountPoints - rawFoodAmountPoints) >= 1) {
    foodEvidence.push(`词条折算食量 ${adjustedFoodAmountPoints.toFixed(0)}`);
  }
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

  // SAN 与心理（兼容旧/新解析器，统一按实建全部温泉总数 + Spa3/Ancient_Spa 品质加成计算）
  const spaStdCount = countMatching((id) => /^Spa$/i.test(id));
  const spa2Count = countMatching((id) => /^Spa2/i.test(id));
  const spa3Count = countMatching((id) => /^Spa3/i.test(id));
  const ancientSpaCount = countMatching((id) => /^(Ancient_Spa|AncientSpa)/i.test(id));
  const totalSpringCount = Math.max(baseCamp.hotSpringCount, spaStdCount + spa2Count + spa3Count + ancientSpaCount);
  const effectiveSpringPower =
    totalSpringCount + spa3Count * 0.25 + ancientSpaCount * 0.5;
  const baseWorkersPerSpring = workGear === 'brutal' ? 4 : workGear === 'hard' ? 5 : 7;
  const sanReliefMult = 1 + Math.min(1.5, totalBaseSanReducePct / 60);
  const effectiveWorkersPerSpring = Math.max(baseWorkersPerSpring, Math.round(baseWorkersPerSpring * sanReliefMult));
  const recommendedSprings =
    currentWorkers.length >= 4 ? Math.ceil(currentWorkers.length / effectiveWorkersPerSpring) : 0;

  const sanEvidence: string[] = [
    `帕鲁床 ${baseCamp.palBedCount}/${currentWorkers.length}`,
    `温泉 ×${totalSpringCount}（建议 ≥${recommendedSprings}）`,
  ];
  if (ancientSpaCount > 0) sanEvidence.push(`古代文明温泉 ×${ancientSpaCount}`);
  if (spa3Count > 0) sanEvidence.push(`和风温泉 ×${spa3Count}`);
  if (shroomerSanReducePct > 0) {
    sanEvidence.push(`菇波光环（降SAN -${shroomerSanReducePct}%）`);
  }
  if (alphaWaveSanPct > 0) {
    sanEvidence.push(`α波发生器（降SAN -${alphaWaveSanPct}%）`);
  }
  if (advMonitorSanPct > 0) sanEvidence.push(`进阶监控台（降SAN -${advMonitorSanPct}%）`);
  if (clinicSanPct > 0) sanEvidence.push(`诊疗所卫生（制药Lv.${maxMedicineLv} · 降SAN -${clinicSanPct}%）`);
  else if (countMatching((id) => /^(Clinic|Ancient_Clinic)$/i.test(id)) > 0) {
    sanEvidence.push('诊疗所已建（缺制药宠驻守）');
  }
  const highSanDrainCount = currentWorkers.filter((w) => getIndividualSanDrainDeltaPct(w) > 0).length;
  if (highSanDrainCount > 0) sanEvidence.push(`高掉SAN词条(恶魔之手等) ${highSanDrainCount} 只`);

  const negativeWorkers = currentWorkers.filter((w) =>
    w.passiveIds.some((pid) => passiveMap.get(pid)?.tier === 'negative')
  );
  if (negativeWorkers.length > 0) {
    sanEvidence.push(`负面词条帕鲁 ${negativeWorkers.length} 只`);
  }

  let sanStatus: 'ok' | 'warn' | 'error' = 'ok';
  let sanHeadline = '食宿与回 SAN 稳健';
  let sanDetail = `床位 ${baseCamp.palBedCount}/${currentWorkers.length}、温泉 ${totalSpringCount} 座${totalBaseSanReducePct > 0 ? ` + 全据点降SAN -${totalBaseSanReducePct}%` : ''}，满足当前强度挂机恢复。`;
  if (baseCamp.palBedCount < currentWorkers.length) {
    sanStatus = 'error';
    sanHeadline = `床位不足（缺 ${currentWorkers.length - baseCamp.palBedCount} 张）`;
    sanDetail = '帕鲁无床睡觉会持续掉 SAN，很快引发抑郁、骨折或偷懒。';
  } else if (workGear === 'brutal' && effectiveSpringPower < recommendedSprings) {
    sanStatus = 'error';
    sanHeadline = '「残酷」超频下温泉严重不足';
    sanDetail = `残酷档 SAN 消耗翻倍，${currentWorkers.length} 只在岗建议至少 ${recommendedSprings} 座高阶温泉（当前折算 ${effectiveSpringPower.toFixed(1)} 座）。`;
  } else if (recommendedSprings > 0 && effectiveSpringPower < recommendedSprings) {
    sanStatus = 'warn';
    sanHeadline = `温泉偏少（建议 ${recommendedSprings} 座）`;
    sanDetail = `当前 ${totalSpringCount} 座温泉（折算 ${effectiveSpringPower.toFixed(1)}），${workGear === 'hard' ? '卖力档下 ' : ''}高强度挂机容易出现 SAN 偏低（建 α波/诊疗所或放菇波可降低需求）。`;
  } else if (workGear === 'brutal') {
    sanStatus = 'warn';
    sanHeadline = '「残酷」档需常备药品与熟食';
    sanDetail = '温泉与减 SAN 配置达标，但残酷超频仍会加速伤病，建议常备诊疗所/药品柜并喂高级料理。';
  }
  const sanRatioPct =
    baseCamp.palBedCount < currentWorkers.length
      ? Math.round((baseCamp.palBedCount / Math.max(1, currentWorkers.length)) * 60)
      : recommendedSprings <= 0
        ? 100
        : Math.min(100, Math.round((effectiveSpringPower / recommendedSprings) * 100));

  // 电力与夜班（明确点出实建发电机、蓄电池、发电帕鲁和具体耗电设施清单！）
  const powerEvidence: string[] = [];
  if (generatorCount > 0) powerEvidence.push(`发电机 ×${generatorCount}`);
  else if (electricDrainCount > 0) powerEvidence.push('发电机 ×0');
  if (batteryCount > 0) powerEvidence.push(`蓄电池 ×${batteryCount}`);
  if (labSummary.powerConsumptionReducePct > 0) powerEvidence.push(`研究所省电 -${labSummary.powerConsumptionReducePct}%`);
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
  } else if (hasHeavyHarvest && transportStats.totalScore >= transportTargetScore * 6) {
    logisticsHeadline = '搬运显著富余（可调配人手）';
    logisticsDetail = `搬运权 ${transportStats.totalScore.toFixed(0)} 远高于需求 ${transportTargetScore}（约 ${Math.round(transportStats.totalScore / Math.max(1, transportTargetScore))}×），可匀出多余工位补其他缺口。`;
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

  if (recommendedSprings > 0 && effectiveSpringPower < recommendedSprings) {
    const pen = workGear === 'brutal' ? 10 : totalSpringCount === 0 ? 8 : 5;
    scoreBreakdown.push({
      labelZh: totalSpringCount === 0 ? '缺少温泉设施' : `温泉数量偏少（${totalSpringCount}/${recommendedSprings} 座）`,
      delta: -pen,
      reasonZh: `${currentWorkers.length} 只在岗在当前档位下建议 ≥${recommendedSprings} 座温泉（当前折算 ${effectiveSpringPower.toFixed(1)} 座）`,
      category: 'bed_san',
    });
    if (totalSpringCount === 0 && currentWorkers.length >= 6) {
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
  // 若电力项或搬运项已在专项诊断中扣分，避免在通用工种扣分里对 GenerateElectricity / Transport 重复扣分
  const missingWorksForScore = missingWorks.filter(
    (w) =>
      !(powerPenalizedMissingElectric && w.workType === 'GenerateElectricity') &&
      !(transportImbalanced && w.workType === 'Transport')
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
  const missingWorksForAlerts = missingWorks.filter(
    (w) => !(transportImbalanced && w.workType === 'Transport')
  );
  if (missingWorksForAlerts.length > 0) {
    alerts.push({
      severity: 'error',
      title: `${missingWorksForAlerts.length} 项工种红灯空缺`,
      detail: `当前无人负责：${missingWorksForAlerts.map((m) => WORK_LABEL_ZH[m.workType] ?? m.workType).join('、')}，可在下方直接挑选闲置替补。`,
    });
  }

  const understaffedWorks = workBreakdown.filter(
    (w) =>
      w.status === 'understaffed' &&
      w.workType !== 'Transport' &&
      !(powerPenalizedMissingElectric && w.workType === 'GenerateElectricity')
  );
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
    (w) =>
      !((powerPenalizedMissingElectric || powerPenalizedNightElectric) && w.workType === 'GenerateElectricity')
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
      metricText: `床位 ${baseCamp.palBedCount}/${currentWorkers.length} · 温泉 ${totalSpringCount}`,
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
      jumpWorkType: powerStatus !== 'ok' ? 'GenerateElectricity' : undefined,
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
      jumpWorkType: logisticsStatus !== 'ok' ? 'Transport' : undefined,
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
    buffFacilityChecklist,
    baseAuraChecklist,
    labSummary,
    alerts,
    workBreakdown,
    productionEstimates,
    sustainability,
  };
}
