/**
 * 游戏静态数据包类型定义（适配 Palworld 1.0 / 1.1）。
 */

export type WorkSuitabilityType =
  | 'EmitFlame'           // 生火
  | 'Watering'            // 浇水
  | 'Seeding'             // 播种
  | 'GenerateElectricity' // 发电
  | 'Handcraft'           // 手工
  | 'Collection'          // 采集
  | 'Deforest'            // 伐木
  | 'Mining'              // 采矿
  | 'OilExtraction'       // 采油
  | 'ProductMedicine'     // 制药
  | 'Cool'                // 冷却
  | 'Transport'           // 搬运
  | 'MonsterFarm';        // 牧场

export type PalElementType =
  | 'Normal'
  | 'Fire'
  | 'Water'
  | 'Leaf'
  | 'Electricity'
  | 'Ice'
  | 'Earth'
  | 'Dark'
  | 'Dragon';

export interface PalSpecies {
  id: string;
  zukanIndex: string;
  indexOrder: number;
  nameZh: string;
  nameEn: string;
  elements: PalElementType[];
  combiRank: number;
  /** UE5 原表平局裁决权重（等距平局时优先取较大值，严格对齐游戏 CombiDuplicatePriority） */
  combiDuplicatePriority?: number;
  /** 是否允许通过常规 CombiRank 平均公式出生（空涡龙/联动物种/特殊组合限定亚种仅走同种或特殊公式） */
  allowRegularBreeding: boolean;
  maleProbability: number;
  isNocturnal: boolean;
  foodAmount: number;
  workSuitability: Partial<Record<WorkSuitabilityType, number>>;
  /** 1.0/1.1 觉醒最高阶支持与推荐定位 */
  canAwaken?: boolean;
  unlockTechLevel?: number;
  iconPath: string;
  partnerSkillNameZh?: string;
  partnerSkillDescZh?: string;
  partnerSkillNameEn?: string;
  partnerSkillDescEn?: string;
  rarity?: number;
  baseHp?: number;
  baseAttack?: number;
  baseDefense?: number;
  learnset?: Array<{ skillId: string; level: number }>;
}

export interface ActiveSkillDef {
  id: string;
  nameZh: string;
  nameEn: string;
  element: PalElementType | 'None';
  power: number;
  cooldown: number;
  descZh: string;
  descEn: string;
  isUnique?: boolean;
  hasSkillFruit?: boolean;
}

export interface UniqueBreedingCombo {
  id: string;
  parentA: string;
  parentB: string;
  child: string;
  parentAGender?: 'Male' | 'Female';
  parentBGender?: 'Male' | 'Female';
}

export type PassiveRankTier = 'rainbow' | 'gold' | 'white' | 'negative';

export interface PassiveSkill {
  id: string;
  nameZh: string;
  nameEn: string;
  descZh: string;
  descEn: string;
  tier: PassiveRankTier;
  iconPath?: string;
  tags: Array<'work_speed' | 'move_speed' | 'attack' | 'defense' | 'san_save' | 'hunger_save' | 'nocturnal' | 'player_buff'>;
  effects: {
    workSpeedPct?: number;
    moveSpeedPct?: number;
    attackPct?: number;
    defensePct?: number;
    sanDropReducePct?: number;
    hungerReducePct?: number;
    grantsNocturnal?: boolean;
  };
  /** 1.1 可招募塔主 / 枯星龙专属不可遗传词条（仅在图鉴与帕鲁箱展示，不进入配种目标词条池） */
  nonBreedable?: boolean;
}

export interface BaseFacilityDef {
  id: string;
  nameZh: string;
  nameEn: string;
  category: 'production' | 'mining' | 'farming' | 'breeding' | 'power' | 'cooling' | 'infra' | 'research' | 'expedition';
  unlockLevel: number;
  requiredWork?: WorkSuitabilityType;
  minWorkLevel?: number;
  slots: number;
  powerDelta?: number;
}

export interface CondensationRule {
  star: 1 | 2 | 3 | 4;
  stepRequired: number;
  cumulativeRequired: number;
  workSuitabilityBonusAtMax: boolean;
}

/** 1.1 高塔首领招募支线 & 世界树「遗失的记忆」等关键任务链定义 */
export interface QuestChainDef {
  id: string;
  category: 'tower_recruit' | 'world_tree_memory' | 'main_story';
  titleZh: string;
  titleEn: string;
  /** 对应存档内前置触发条件，如击败对应高塔 Boss ID */
  prereqBossId?: string;
  rewardSummaryZh: string;
  rewardSummaryEn?: string;
  steps: Array<{
    stepId: string;
    labelZh: string;
    labelEn?: string;
    hintZh: string;
    hintEn?: string;
  }>;
}

/** 传奇 / 史诗装备设计图目录（对应 ItemContainerSaveData 查漏） */
export interface SchematicDef {
  /** 物品静态 ID，如 "Blueprint_AssaultRifle_5" */
  itemId: string;
  nameZh: string;
  nameEn: string;
  rarity: 'legendary' | 'epic';
  slotType: 'weapon' | 'armor' | 'helm' | 'shield' | 'accessory' | 'other';
  /** 1.0/1.1 新增高阶设计图标注 */
  isNewEndgame?: boolean;
  /** 掉落来源提示（如油田大宝箱 / 世界树宝箱 / 某 Alpha 头目） */
  dropSourceZh: string;
  dropSourceEn?: string;
  iconPath?: string;
  relatedMarkerGuid?: string;
  unlockTechLevel?: number;
  physicalAtk?: number;
  physicalDef?: number;
  hpValue?: number;
  durability?: number;
}

/** 1.1「霸」难度高难头目备战校验基准 */
export interface SupremeBossAuditProfile {
  id: string;
  nameZh: string;
  nameEn: string;
  recommendedLevel: number; // 1.0/1.1 满级 80
  bossElements: PalElementType[];
  /** 克制输出属性 */
  counterElements: PalElementType[];
  minAwakeningTier: number;
  minCondensationStar: number;
  keyMechanicsTipZh: string;
  keyMechanicsTipEn?: string;
}

export type MapMarkerType =
  | 'lifmunk_effigy'   // 翠叶鼠雕像 / Relic
  | 'fast_travel'      // 传送点
  | 'skill_fruit_tree' // 技能果实树刷新点
  | 'schematic_drop'   // 传奇设计图高塔/宝箱/Boss 掉落点
  | 'note'             // 手记
  | 'field_boss'       // 野外头目
  | 'predator_boss'    // 捕食者帕鲁（掉落捕食者核心）
  | 'bounty_target'    // 通缉犯目标（掉落悬赏令牌）
  | 'tower_boss'       // 高塔头目
  | 'resource_cluster';// 高密资源矿点

export interface MapMarker {
  guid?: string;
  type: MapMarkerType;
  nameZh: string;
  nameEn: string;
  regionZh: string;
  regionEn: string;
  pixelX: number;
  pixelY: number;
  gameX: number;
  gameY: number;
  recommendedLevel?: number;
  speciesId?: string;
  iconPath?: string;
  note?: string;
}

export interface WorldMapMeta {
  width: number;
  height: number;
  imagePath: string;
  calibrationVersion: string;
}

export interface GameDataBundle {
  gameVersion: string;
  dataSchemaVersion: number;
  species: PalSpecies[];
  uniqueCombos: UniqueBreedingCombo[];
  passives: PassiveSkill[];
  activeSkills?: ActiveSkillDef[];
  facilities: BaseFacilityDef[];
  condensation: CondensationRule[];
  questChains: QuestChainDef[];
  schematics: SchematicDef[];
  supremeBosses: SupremeBossAuditProfile[];
  worldMap: WorldMapMeta;
  markers: MapMarker[];
}
