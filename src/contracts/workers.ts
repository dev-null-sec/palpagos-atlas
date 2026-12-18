/**
 * 前端体验骨架 <-> 协作者重计算 Worker & Rust 解析内核 的通信契约（v2）。
 */

import type {
  GameDataBundle,
  MapMarker,
  MapMarkerType,
  PalSpecies,
  SupremeBossAuditProfile,
  WorkSuitabilityType,
} from './game-data';
import type { BaseCampSummary, ParsedPalInstance, ParsedSaveContract } from './save-schema';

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
  usedUniqueComboId?: string;
  expectedPassives: string[];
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
  facilityCount: number;
  workType: WorkSuitabilityType;
  estimatedPerHour: number;
  unitZh: string;
  status: 'optimal' | 'limited' | 'stalled';
  noteZh: string;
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
    status: 'ok' | 'warn' | 'error';
    headlineZh: string;
    detailZh: string;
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
  healthScore: number;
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

// 5. 1.1「霸」难度备战审计结果
export interface SupremeReadinessResult {
  boss: SupremeBossAuditProfile;
  overallReady: boolean;
  readyCount: number;
  candidates: Array<{
    pal: ParsedPalInstance;
    score: number;
    passedChecks: string[];
    gaps: string[];
  }>;
}
