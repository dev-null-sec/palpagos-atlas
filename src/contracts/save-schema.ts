/**
 * Rust 核心解析器（桌面独立 CLI 与浏览器 WASM Worker）必须输出的唯一标准化 JSON 契约（v2 · 适配 1.0/1.1 多文件合并与公会隔离）。
 * 严禁把完整 GVAS AST 树反序列化到内存；必须通过线性游标扫描器跳过 FoliageGridSaveDataMap 等海量节点。
 */

import type { WorkSuitabilityType } from './game-data';

export const SAVE_SCHEMA_VERSION = 2;

export type SaveCompressionKind = 'PlZ_0x30_Raw' | 'PlZ_0x31' | 'PlZ_0x32' | 'PlM1_Oodle' | 'RawGVAS';

/** 4 份离散存档文件的载入状态（绝不静音显示 0） */
export interface LoadedSaveParts {
  hasLevelSav: boolean;
  hasPlayerSav: boolean;
  hasGlobalPalStorage: boolean;
  hasWorldOptionSav: boolean;
}

export interface SaveWorldOptions {
  expRate?: number;
  palCaptureRate?: number;
  palSpawnNumRate?: number;
  collectionDropRate?: number;
  enemyDropItemRate?: number;
  deathPenalty?: string;
  enableInvaderEnemy?: boolean;
  baseCampMaxNumInGuild?: number;
  dayTimeSpeedRate?: number;
  nightTimeSpeedRate?: number;
  palStaminaDecreaseRate?: number;
  palStomachDecreaseRate?: number;
  allowClientMod?: boolean;
}

export interface SaveWorldMeta {
  worldName: string;
  inGameDay: number;
  hostPlayerLevel: number;
  saveTimestampIso?: string;
  compression: SaveCompressionKind;
  uncompressedBytes: number;
  parseDurationMs: number;
  /** 来自 WorldOption.sav（若未导入则显示默认估算值并标明） */
  baseCampWorkerMaxNum?: number;
  palEggDefaultHatchingTimeHours?: number;
  /** 来自 WorldOption.sav 的详细世界规则倍率与开关 */
  worldOptions?: SaveWorldOptions;
  /** 存档头是否记录了 bSavedUsingMod（存在 Mod 物种/词条/建筑时自动以安全兼容模式读取） */
  savedUsingMod?: boolean;
  loadedParts: LoadedSaveParts;
}

/** 来自 GroupSaveDataMap 的公会信息（用于多人档隔离“自己的据点与储物箱”） */
export interface GuildSummary {
  guildId: string;
  guildName: string;
  adminPlayerUid: string;
  memberPlayerUids: string[];
  baseCampIds: string[];
  /** 1.1 帕鲁工作研究所进度（非零条目：`researchId -> workAmount`） */
  labResearchProgress?: Record<string, number>;
  /** 当前正在进行的研究 ID */
  currentLabResearchId?: string;
  /** 公会共享箱（GuildItemStorage）非设计图物品汇总 */
  guildChestItemCounts?: Record<string, number>;
}

/** 存档健康度诊断（服主/多周目刚需：地面掉落物堆积、幽灵实体膨胀） */
export interface SaveHealthDiagnostics {
  dynamicDroppedItemCount: number;
  totalCharacterCount: number;
  orphanPalCount: number;
  mapObjectCount: number;
  alerts: Array<{ severity: 'warn' | 'error' | 'info'; title: string; detail: string }>;
}

export interface PlayerProgressSummary {
  playerUid: string;
  nickname: string;
  level: number; // 1.0/1.1 上限 80
  technologyPoints: number;
  ancientTechnologyPoints: number;
  unlockedRecipes: string[];
  relicPossessNum: number;
  obtainedRelicGuids: string[];
  unlockedFastTravelGuids: string[];
  obtainedNoteIds: string[];
  defeatedBossIds: string[];
  /** 已解锁/完成的高塔首领或任务节点 ID（用于 1.1 8位塔主招募 & 遗失的记忆追踪） */
  questProgress: Record<string, { status: 'not_started' | 'in_progress' | 'completed'; completedStepIds: string[] }>;
  palCaptureCounts: Record<string, number>;
  /** 玩家个人背包及随身装备中的设计图 ID（与所属公会据点箱子合并统计） */
  ownedSchematicItemIds: string[];
  /** 玩家个人背包/随身容器中的非设计图物品汇总数量 */
  inventoryItemCounts?: Record<string, number>;
  guildId?: string;
}

export type PalLocationKind = 'party' | 'base' | 'palbox' | 'global_storage' | 'other';

export interface PalLocationRef {
  kind: PalLocationKind;
  baseCampId?: string;
  boxPage?: number;
  boxSlot?: number;
  containerId?: string;
}

export interface ParsedPalInstance {
  instanceId: string;
  speciesId: string;
  nickname?: string;
  level: number;
  gender: 'Male' | 'Female' | 'Unknown';
  condensationStar: 0 | 1 | 2 | 3 | 4;
  /** 1.0 新增：觉醒阶数（0 表示未觉醒） */
  awakeningTier: number;
  /** 1.0 新增：突变形态/突变标记 */
  isMutated: boolean;
  mutationTag?: string;
  isLucky: boolean;
  isBoss: boolean;
  /** 游戏内收藏/上锁档位（0 或未填 = 未上锁；1/2/3 = 收藏 I/II/III 已上锁） */
  favoriteIndex?: number;
  /** 是否正被派往帕鲁远征站执行远征（期间在帕鲁箱灰显锁定，无法取出参与配种） */
  isOnExpedition?: boolean;
  ivs: {
    hp: number;
    shot: number;
    melee: number;
    defense: number;
  };
  /** 主动技能列表（用于「霸」难度备战配招审计） */
  equippedActiveSkills: string[];
  passiveIds: string[];
  workSuitabilityBonus?: Partial<Record<WorkSuitabilityType, number>>;
  san?: number;
  hunger?: number;
  ownerPlayerUid?: string;
  guildId?: string;
  location: PalLocationRef;
}

export interface BasePlacedObject {
  instanceId: string;
  objectId: string;
  pixelX?: number;
  pixelY?: number;
  isBuilt: boolean;
}

export interface BaseCampSummary {
  baseCampId: string;
  name: string;
  guildId: string;
  level: number;
  pixelX: number;
  pixelY: number;
  gameX: number;
  gameY: number;
  workerPalIds: string[];
  facilities: BasePlacedObject[];
  /** 据点储物箱内扫描到的设计图物品 ID（来自 ItemContainerSaveData） */
  storedSchematicItemIds: string[];
  /** 据点储物箱/饲料箱/冰箱内的非设计图物品汇总数量 */
  storedItemCounts?: Record<string, number>;
  palBedCount: number;
  hotSpringCount: number;
  foodBoxCount: number;
}

export interface ParseWarning {
  code: string;
  message: string;
  recoverable: boolean;
}

export interface ParsedSaveContract {
  schemaVersion: number;
  worldMeta: SaveWorldMeta;
  guilds: GuildSummary[];
  players: PlayerProgressSummary[];
  defaultPlayerUid: string;
  pals: ParsedPalInstance[];
  baseCamps: BaseCampSummary[];
  health: SaveHealthDiagnostics;
  warnings: ParseWarning[];
}
