/**
 * 前端视图、计算 Web Worker 与 Rust 解析核心之间的通信类型定义。
 */

import type {
  GameDataBundle,
  MapMarker,
  MapMarkerType,
  PalSpecies,
  SupremeBossAuditProfile,
  WorkSuitabilityType,
} from './game-data';
import type { BaseCampSummary, GuildSummary, ParsedPalInstance, ParsedSaveContract } from './save-schema';
import type { GuildLabSummary } from '../data/lab-research';

// 1. 存档解析引擎契约（支持多文件/文件夹累积导入）
export interface SaveInputFileBundle {
  levelSav?: File | Uint8Array;
  levelMetaSav?: File | Uint8Array;
  worldOptionSav?: File | Uint8Array;
  playerSavs: Array<{ fileName: string; bytes: File | Uint8Array }>;
  globalPalStorageSav?: File | Uint8Array;
}

export interface ISaveParserClient {
  parseFromFiles(files: SaveInputFileBundle): Promise<ParsedSaveContract>;
}

// 2. 多代配种路径规划求解器（Compute Worker —— 必须严格剪枝防状态爆炸）
export interface BreedingSolveRequest {
  targetSpeciesId: string;
  requiredPassiveIds: string[];
  preferredPassiveIds?: string[];
  /** 可选：要求跨代遗传 1 个主动技能（如 陨星雨 CommetRain / 极寒双星 DoubleIcicleThrow / 光击阵 HolyBlast） */
  requiredActiveSkillId?: string;
  inventoryOnly: boolean;
  /** 契约强制上限：最大不超过 4 代，防止 287 物种状态爆炸 */
  maxGenerations: 1 | 2 | 3 | 4;
  prioritizeHighIv: boolean;
  ownedPals: ParsedPalInstance[];
  speciesList: PalSpecies[];
  uniqueCombos: GameDataBundle['uniqueCombos'];
}

export interface BreedingStepNode {
  stepId: string;
  generation: number;
  speciesId: string;
  sourcePal?: ParsedPalInstance;
  parentAStepId?: string;
  parentBStepId?: string;
  requiredParentAGender?: 'Male' | 'Female';
  requiredParentBGender?: 'Male' | 'Female';
  usedUniqueComboId?: string;
  expectedPassives: string[];
  /** 该节点是否携带/遗传目标主动技能 */
  inheritsActiveSkill?: boolean;
  estimatedStepProbability: number;
  estimatedCakes: number;
}

export interface BreedingRoutePlan {
  planId: string;
  totalGenerations: number;
  estimatedTotalCakes: number;
  overallScore: number;
  missingWildSpeciesIds: string[];
  nodes: BreedingStepNode[];
}

export interface BreedingSolveResult {
  elapsedMs: number;
  truncatedByBudget: boolean;
  routes: BreedingRoutePlan[];
  note?: string;
}

// 3. 据点产能估算、挂机可持续检测与闲置高阶替补推荐（不做破坏玩家专精布局的黑盒全量替换）
export type BaseAuditFocus = 'nocturnal_24h' | 'daytime_output' | 'balanced';
export type BaseWorkGear = 'normal' | 'hard' | 'brutal';

export interface BaseAuditRequest {
  baseCamp: BaseCampSummary;
  guild?: GuildSummary;
  focus: BaseAuditFocus;
  /** 监控台工作强度模拟换挡（默认 normal） */
  workGear?: BaseWorkGear;
  candidatePals: ParsedPalInstance[];
  lockedOtherBasePalIds: string[];
  gameData: Pick<GameDataBundle, 'species' | 'passives' | 'facilities'>;
}

export interface BaseProductionEstimate {
  key: string;
  labelZh: string;
  category?: 'resource' | 'workforce';
  iconPath?: string;
  facilityCount: number;
  workType: WorkSuitabilityType;
  estimatedPerHour: number;
  unitZh: string;
  status: 'optimal' | 'limited' | 'stalled';
  noteZh: string;
  /** 透明展示具体计算公式与参与数值 */
  formulaZh?: string;
  /** 参与该产线的在岗帕鲁物种摘要（用于在 UI 展示真实头像） */
  workerBreakdown?: Array<{ speciesId: string; count: number; maxLv: number }>;
}

export interface BaseBuffFacility {
  id: string;
  group: 'global' | 'work';
  labelZh: string;
  effectZh: string;
  iconPath: string;
  count: number;
  built: boolean;
  /** 是否与当前据点已有建筑/产能直接相关（未建时标为推荐补建） */
  relevant: boolean;
  workType?: WorkSuitabilityType;
  noteZh?: string;
}

export interface BaseAuraPalStatus {
  id: string;
  kind: 'work_plus1' | 'global_aura' | 'passive_aura';
  speciesId?: string;
  passiveId?: string;
  labelZh: string;
  effectZh: string;
  stackRuleZh: string;
  workType?: WorkSuitabilityType;
  /** 是否与当前据点用途/在岗阵容直接相关 */
  relevant: boolean;
  /** 当前据点是否已部署并生效 */
  active: boolean;
  activeCount: number;
  activeEffectSummaryZh?: string;
  deployedPals: ParsedPalInstance[];
  /** 若玩家箱内/全局箱已有闲置可用个体，直接标明以便一键定位替换 */
  ownedIdlePals: ParsedPalInstance[];
}

export interface BaseScoreDeduction {
  labelZh: string;
  delta: number;
  reasonZh: string;
  category: 'bed_san' | 'food' | 'power' | 'logistics' | 'workforce' | 'passive';
}

export interface BaseSustainabilityCheck {
  overall: 'sustainable' | 'watch' | 'risk';
  verdictZh: string;
  summaryZh: string;
  workGear: BaseWorkGear;
  totalFoodDemandPerHour: number;
  estimatedFoodOutputPerHour: number;
  pillars: Array<{
    key: 'food' | 'san' | 'power' | 'logistics';
    labelZh: string;
    iconPath?: string;
    status: 'ok' | 'warn' | 'error';
    headlineZh: string;
    metricText?: string;
    ratioPercent?: number;
    detailZh: string;
    evidenceTags?: string[];
    /** 若有对应工种硬缺口（如电力/搬运），支持从底线卡直跳下方箱内替补 */
    jumpWorkType?: WorkSuitabilityType;
  }>;
}

export interface WorkSuitabilityGap {
  workType: WorkSuitabilityType;
  requiredMinLevel: number;
  demandSlots: number;
  currentMaxLevel: number;
  currentTotalScore: number;
  nightCoverageRatio: number;
  status: 'ok' | 'understaffed' | 'missing' | 'night_halt';
  /** 触发该工种需求的实建设施列表 */
  demandFacilityNames?: string[];
  /** 针对该缺口的闲置高阶替补推荐（Top 3，供玩家自挑） */
  topIdleCandidates: Array<{
    pal: ParsedPalInstance;
    effectiveLevel: number;
    isNocturnal: boolean;
    reason: string;
  }>;
}

export interface BaseAuditResult {
  baseCampId: string;
  /** 去重后的真实在岗帕鲁总数（排除跨世界全局箱重复 instanceId 副本） */
  dedupedWorkerCount?: number;
  healthScore: number;
  /** 100 分起评的逐项扣分明细账单（每一笔都能对照真实设施与帕鲁核验） */
  scoreBreakdown?: BaseScoreDeduction[];
  /** 已建造生效的据点增益设施 */
  activeBuffs?: BaseBuffFacility[];
  /** 全部 15 项 1.1 官方全据点增益设施全量清单（含已建与未建，绝不隐藏） */
  buffFacilityChecklist?: BaseBuffFacility[];
  /** 全部 24 项 1.1 全据点光环帕鲁与「育婴师」光环词条清查（含在岗与箱内可用提示） */
  baseAuraChecklist?: BaseAuraPalStatus[];
  /** 全公会共享的帕鲁工作研究所进度与已生效永久加成汇总 */
  labSummary?: GuildLabSummary;
  alerts: Array<{ severity: 'error' | 'warn' | 'info'; title: string; detail: string }>;
  workBreakdown: WorkSuitabilityGap[];
  productionEstimates?: BaseProductionEstimate[];
  sustainability?: BaseSustainabilityCheck;
}

// 4. 全岛收集点位：按最近已解锁传送点分组 + 直线距离排序（取代鸡肋 TSP）
export interface FastTravelGroupRequest {
  includeTypes: MapMarkerType[];
  uncollectedMarkers: MapMarker[];
  fastTravelMarkers: MapMarker[];
  unlockedFastTravelGuids: string[];
}

export interface FastTravelGroupedStop {
  anchorFastTravel: MapMarker | null;
  anchorUnlocked: boolean;
  stops: Array<{
    marker: MapMarker;
    distanceFromAnchorPx: number;
  }>;
}

export interface FastTravelGroupResult {
  groups: FastTravelGroupedStop[];
}

// 5. 1.1「霸」难度与团本备战审计结果
export interface SupremeReadinessResult {
  boss: SupremeBossAuditProfile;
  encounterMode?: 'party' | 'raid_army';
  recommendedRosterSize?: number;
  overallReady: boolean;
  readyCount: number;
  candidates: Array<{
    pal: ParsedPalInstance;
    score: number;
    passedChecks: string[];
    gaps: string[];
    trapSkillIds?: string[];
  }>;
}
