import type { PalElementType } from '../contracts/game-data.ts';

export type EndgameBattleCategory = 'tower_hard' | 'raid_slab' | 'world_endgame';
export type EndgameDifficultyKey = 'normal' | 'hard' | 'ultra' | 'supreme';
export type CompSlotRole = 'dps_pal' | 'player_buffer' | 'pal_support';

export interface EndgameCompSlot {
  speciesId: string;
  role: CompSlotRole;
  roleTagZh: string;
  minStar: 0 | 1 | 2 | 3 | 4;
  /** 备选替代物种（仓库缺主推物种时自动兜底匹配） */
  altSpeciesIds?: string[];
  /** 建议核心词条提示（用于一键跳配种与展示） */
  recommendedPassives: string[];
  noteZh: string;
}

export interface EndgameCompTemplate {
  id: string;
  labelZh: string;
  styleTagZh: string;
  summaryZh: string;
  slots: EndgameCompSlot[];
}

export interface EndgameDifficultyTier {
  key: EndgameDifficultyKey;
  labelZh: string;
  badgeZh: string;
  bossLevel: number;
  hpLabelZh: string;
  /** 团本减伤与攻击倍率（石板 Boss 实机核心门槛） */
  damageReductionPct?: number;
  attackMultPct?: number;
  /** 要求我方主力推荐等级 */
  minPalLevel: number;
  /** 主C要求星级 */
  minDpsStar: 0 | 1 | 2 | 3 | 4;
  /** 主C要求最低平均 IV */
  minDpsIv: number;
  /** 主C要求真战斗词条数 */
  minCombatPassives: number;
  /** 主C要求至少几条战斗虹词（区分刚满80与大后期成品！） */
  minRainbowCombatPassives: number;
  /** 要求觉醒阶数 */
  minAwakeningTier: number;
  /** 石板军团要求达标主力数（仅 raid_slab） */
  minRaidReadyCount?: number;
  /** 阶段定位提示（点破刚满80 vs 大后期差距） */
  stageVerdictZh: string;
  /** 机制变化说明 */
  mechanicsZh: string;
  /** 存档只读视图无法读取、需玩家游戏内自核的硬门槛清单 */
  externalChecklistZh: string[];
  /** 推荐成型体系（随身5帕战场的方案 A/B/C，按此精准体检） */
  recommendedComps?: EndgameCompTemplate[];
  /** 推荐军团物种（石板团本 15 帕军团） */
  recommendedArmySpecies?: Array<{ speciesId: string; tagZh: string }>;
}

export interface EndgameBossEntry {
  id: string;
  category: EndgameBattleCategory;
  encounterMode: 'party' | 'raid_army';
  shortNameZh: string;
  fullNameZh: string;
  bossSpeciesId: string;
  bossElements: PalElementType[];
  /** 二阶段切换属性（如贝菈露洁转冰、殁殃转雷） */
  phase2Elements?: PalElementType[];
  counterElements: PalElementType[];
  /** 二阶段克制属性 */
  phase2CounterElements?: PalElementType[];
  locationZh: string;
  rewardSummaryZh: string;
  tiers: EndgameDifficultyTier[];
}

export const ENDGAME_CATEGORY_META: Record<
  EndgameBattleCategory,
  { labelZh: string; modeTagZh: string; descZh: string }
> = {
  tower_hard: {
    labelZh: '高难塔主',
    modeTagZh: '随身 5 帕 · 10 分钟限时',
    descZh: 'Lv.72–80 高塔困难模式（46~57 万血），刚满 80 级配齐克制 5 帕体系即可逐个攻克，掉落传奇装备图纸与塔主外观。',
  },
  raid_slab: {
    labelZh: '石板团本',
    modeTagZh: '据点 15 帕军团 · 祭坛召唤',
    descZh: '据点召唤祭坛 15 帕群殴战。普通石板偏重属性克制与 15 只练度；【极】石板拥有 80~91.5% 减伤与 800~1300% 伤害倍率，必须大后期满配军团。',
  },
  world_endgame: {
    labelZh: '世界树与【霸】终局',
    modeTagZh: '普通初通 vs 高难/【霸】大后期',
    descZh: '奥沧鲸与泽娜拉·枯星龙分普通与高难/【霸】多档难度：普通版刚满 70~80 级可通；高难(Lv.100) 与【霸】(Lv.80/120, 4800~6400万血) 属于大后期究极成品检验。',
  },
};

const PLAYER_GUN_PASSIVES = ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'];
const PAL_SUPPORT_DEF_PASSIVES = ['WorldTree_DEF', 'Deffence_up3', 'MutationPal_Mutant', 'TrainerDEF_UP_1'];
const DPS_ENDGAME_PASSIVES = ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'MutationPal_Immortal', 'CoolTimeReduction_Up_1'];

function buildHumanConvertComp(opts: {
  id: string;
  labelZh: string;
  summaryZh: string;
  convertSpeciesId: string;
  convertTagZh: string;
  counterSpeciesId: string;
  counterTagZh: string;
}): EndgameCompTemplate {
  return {
    id: opts.id,
    labelZh: opts.labelZh,
    styleTagZh: '人形帕鲁体系',
    summaryZh: opts.summaryZh,
    slots: [
      {
        speciesId: 'MonochromeQueen',
        role: 'player_buffer',
        roleTagZh: '玩家攻+80%',
        minStar: 4,
        recommendedPassives: PLAYER_GUN_PASSIVES,
        noteZh: '5 异种触发孤染公主，4★ 满级决定增伤上限',
      },
      {
        speciesId: 'SharkKid',
        role: 'player_buffer',
        roleTagZh: '玩家攻+20%',
        minStar: 4,
        recommendedPassives: PLAYER_GUN_PASSIVES,
        noteZh: '后台纯吃突袭/铁壁/装填/特殊体质',
      },
      {
        speciesId: 'SharkKid_Fire',
        role: 'player_buffer',
        roleTagZh: '玩家攻+20%',
        minStar: 4,
        recommendedPassives: PLAYER_GUN_PASSIVES,
        noteZh: '与蓝小鲨异种不冲突，凑满 +120% 底座',
      },
      {
        speciesId: opts.convertSpeciesId,
        role: 'player_buffer',
        roleTagZh: opts.convertTagZh,
        minStar: 4,
        recommendedPassives: PLAYER_GUN_PASSIVES,
        noteZh: '放出即转属 +50%，解放坐骑位并专注枪械输出',
      },
      {
        speciesId: opts.counterSpeciesId,
        role: 'player_buffer',
        roleTagZh: opts.counterTagZh,
        minStar: 4,
        altSpeciesIds: ['WhiteShieldDragon', 'SnowPeafowl'],
        recommendedPassives: PLAYER_GUN_PASSIVES,
        noteZh: '对应克制增伤 +40%（高压可换艾基鲁迦 80% 护盾）',
      },
    ],
  };
}

const COMP_DANFENG_IRON: EndgameCompTemplate = {
  id: 'comp_danfeng_iron',
  labelZh: '丹烽铁血火队（最省心单刷）',
  styleTagZh: '帕鲁主C体系',
  summaryZh: '丹烽自拐 +210% 攻防配不死之身稳抗高难塔主，配波鲁杰克斯 30 层 + 艾基鲁迦护盾容错极高。',
  slots: [
    {
      speciesId: 'WingGolem_Fire',
      role: 'dps_pal',
      roleTagZh: '铁血主C',
      minStar: 4,
      recommendedPassives: DPS_ENDGAME_PASSIVES,
      noteZh: '双刃圣剑+鬼神+不死之身+沉着冷静，吃流火/光击阵',
    },
    {
      speciesId: 'ThunderDragonMan',
      role: 'pal_support',
      roleTagZh: '30层+150%拐',
      minStar: 4,
      recommendedPassives: PAL_SUPPORT_DEF_PASSIVES,
      noteZh: '后台不站场，靠枪械/无人机命中叠满 30 层',
    },
    {
      speciesId: 'WhiteShieldDragon',
      role: 'pal_support',
      roleTagZh: '80%护盾保命',
      minStar: 4,
      recommendedPassives: PAL_SUPPORT_DEF_PASSIVES,
      noteZh: '防玩家暴毙清空 30 层增伤',
    },
    {
      speciesId: 'Umihebi_Fire',
      role: 'pal_support',
      roleTagZh: '点燃增伤+65%',
      minStar: 4,
      altSpeciesIds: ['WhiteDeer_Dark', 'SleeveRabbit'],
      recommendedPassives: PAL_SUPPORT_DEF_PASSIVES,
      noteZh: '放大丹烽灼烧爆发，也可换织夜鹿/兔绣袖',
    },
    {
      speciesId: 'SleeveRabbit',
      role: 'pal_support',
      roleTagZh: '伙伴CD-50%',
      minStar: 4,
      altSpeciesIds: ['OniGhostGirl', 'WhiteDeer_Dark'],
      recommendedPassives: PAL_SUPPORT_DEF_PASSIVES,
      noteZh: '缩短铁血卫士与大招真空期',
    },
  ],
};

const COMP_POISON_BELLANOIR: EndgameCompTemplate = {
  id: 'comp_poison_bellanoir',
  labelZh: '1.1 毒流贝菈露洁（高难核爆）',
  styleTagZh: '帕鲁主C体系',
  summaryZh: '毒箭挂毒后，吓丝妮令 Boss 攻击 -80% 保命、蛊刺妖增伤 +65%、兔绣袖冷却 -50%，贝菈露洁高频连发 2.5× 噩梦绽放。',
  slots: [
    {
      speciesId: 'NightLady_Dark',
      role: 'dps_pal',
      roleTagZh: '毒流核爆主C',
      minStar: 4,
      recommendedPassives: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'Witch', 'CoolTimeReduction_Up_1'],
      noteZh: '大后期拉满 Lv.80 + 4★ + 满魂 + 觉醒，带光击阵/念动引力',
    },
    {
      speciesId: 'ThunderDragonMan',
      role: 'pal_support',
      roleTagZh: '30层+150%拐',
      minStar: 4,
      recommendedPassives: PAL_SUPPORT_DEF_PASSIVES,
      noteZh: '纯防词条在队，玩家点射叠满 30 层',
    },
    {
      speciesId: 'ScorpionMan',
      role: 'pal_support',
      roleTagZh: '毒伤+65%',
      minStar: 4,
      recommendedPassives: PAL_SUPPORT_DEF_PASSIVES,
      noteZh: '全队对中毒目标增伤 +65%',
    },
    {
      speciesId: 'OniGhostGirl',
      role: 'pal_support',
      roleTagZh: '敌攻-80%保命',
      minStar: 4,
      recommendedPassives: PAL_SUPPORT_DEF_PASSIVES,
      noteZh: '令中毒首领攻击暴降 80%，防大后期全屏招秒杀',
    },
    {
      speciesId: 'SleeveRabbit',
      role: 'pal_support',
      roleTagZh: '伙伴CD-50%',
      minStar: 4,
      altSpeciesIds: ['WhiteShieldDragon', 'WhiteDeer_Dark'],
      recommendedPassives: PAL_SUPPORT_DEF_PASSIVES,
      noteZh: '缩短贝菈伙伴技 CD 一半，手残可换艾基鲁迦护盾',
    },
  ],
};

const COMP_LEGEND_DEER_SHIELD: EndgameCompTemplate = {
  id: 'comp_legend_deer',
  labelZh: '觉醒默世鹿轮椅流（枯星龙首选）',
  styleTagZh: '帕鲁主C体系',
  summaryZh: '利用默世鹿无敌盾与瞬移贴脸「光之雨/启示录」灌伤，释放后立刻收球躲星光轰炸，高难与【霸】枯星龙容错最高。',
  slots: [
    {
      speciesId: 'LegendDeer',
      role: 'dps_pal',
      roleTagZh: '觉醒光之雨主C',
      minStar: 4,
      recommendedPassives: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'MutationPal_Immortal', 'CoolTimeReduction_Up_1'],
      noteZh: '高难/【霸】必须满魂+觉醒+满IV+双刃圣剑/鬼神',
    },
    {
      speciesId: 'ThunderDragonMan',
      role: 'pal_support',
      roleTagZh: '30层+150%拐',
      minStar: 4,
      recommendedPassives: PAL_SUPPORT_DEF_PASSIVES,
      noteZh: '持续射击叠满 30 层放大光之雨爆发',
    },
    {
      speciesId: 'WhiteShieldDragon',
      role: 'pal_support',
      roleTagZh: '80%护盾保命',
      minStar: 4,
      recommendedPassives: PAL_SUPPORT_DEF_PASSIVES,
      noteZh: '高难防暴毙断层，必满 4★',
    },
    {
      speciesId: 'OniGhostGirl',
      role: 'pal_support',
      roleTagZh: '敌攻-80%保命',
      minStar: 4,
      altSpeciesIds: ['WhiteDeer_Dark', 'ScorpionMan'],
      recommendedPassives: PAL_SUPPORT_DEF_PASSIVES,
      noteZh: '配毒箭降枯星龙攻击 80%，大幅降低容错门槛',
    },
    {
      speciesId: 'SleeveRabbit',
      role: 'pal_support',
      roleTagZh: '伙伴CD-50%',
      minStar: 4,
      altSpeciesIds: ['WhiteDeer_Dark'],
      recommendedPassives: PAL_SUPPORT_DEF_PASSIVES,
      noteZh: '减 CD 提频（缺兔绣袖可先用织夜鹿补保命/暗系光环）',
    },
  ],
};

const COMP_DUAL_WORLDTREE: EndgameCompTemplate = {
  id: 'comp_dual_worldtree',
  labelZh: '1.1 双枯星龙轮切流（大后期压制）',
  styleTagZh: '帕鲁主C体系',
  summaryZh: '通关普通枯星龙并孵化两只 4★ 满魂枯星龙后，双主C轮流上场无缝衔接专属爆发，全程规避单宠大招真空期。',
  slots: [
    {
      speciesId: 'WorldTreeDragon',
      role: 'dps_pal',
      roleTagZh: '枯星龙一号位',
      minStar: 4,
      recommendedPassives: DPS_ENDGAME_PASSIVES,
      noteZh: '200 三维面板天花板，打完一套大招立刻收球切二号位',
    },
    {
      speciesId: 'WorldTreeDragon',
      role: 'dps_pal',
      roleTagZh: '枯星龙二号位',
      minStar: 4,
      altSpeciesIds: ['LegendDeer'],
      recommendedPassives: DPS_ENDGAME_PASSIVES,
      noteZh: '第二只毕业枯星龙（或先用觉醒默世鹿过渡）',
    },
    {
      speciesId: 'ThunderDragonMan',
      role: 'pal_support',
      roleTagZh: '30层+150%拐',
      minStar: 4,
      recommendedPassives: PAL_SUPPORT_DEF_PASSIVES,
      noteZh: '持续叠满 30 层放大双龙核爆',
    },
    {
      speciesId: 'WhiteShieldDragon',
      role: 'pal_support',
      roleTagZh: '80%护盾保命',
      minStar: 4,
      recommendedPassives: PAL_SUPPORT_DEF_PASSIVES,
      noteZh: '80% 减伤护盾稳住站场叠层',
    },
    {
      speciesId: 'OniGhostGirl',
      role: 'pal_support',
      roleTagZh: '敌攻-80%保命',
      minStar: 4,
      altSpeciesIds: ['SleeveRabbit', 'WhiteDeer_Dark'],
      recommendedPassives: PAL_SUPPORT_DEF_PASSIVES,
      noteZh: '配毒箭削弱 Lv.100/120 枯星龙致命伤害',
    },
  ],
};

const COMP_WHALE_HUMAN_ELEC = buildHumanConvertComp({
  id: 'comp_whale_human_elec',
  labelZh: '人形雷转远程射击队（海空首选）',
  summaryZh: '奥沧鲸为纯水海空巨兽，地面帕鲁极易被海啸灌死；人形队电针妖转雷 + 雷角马雷克 + 等离子炮/步枪远程拉扯最稳。',
  convertSpeciesId: 'ScorpionMan_Electric',
  convertTagZh: '转雷+50%',
  counterSpeciesId: 'Kirin',
  counterTagZh: '雷克+40%',
});

const COMP_WHALE_AIR_ELEC: EndgameCompTemplate = {
  id: 'comp_whale_air_elec',
  labelZh: '空骑雷鸣鸟滞空雷队',
  styleTagZh: '帕鲁主C体系',
  summaryZh: '骑乘雷鸣鸟吃海啸上升气流滞空，躲环形水波与水龙卷，趁鲸跃落地硬直打并联雷光 + 等离子炮（严禁带地面站桩雷宠硬刚）。',
  slots: [
    {
      speciesId: 'HadesBird_Electric',
      role: 'dps_pal',
      roleTagZh: '空骑雷主C',
      minStar: 4,
      recommendedPassives: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'Legend', 'CoolTimeReduction_Up_1'],
      noteZh: '飞行滞空避海啸，骑乘兼雷属转化与高频雷技输出',
    },
    {
      speciesId: 'ThunderBird',
      role: 'dps_pal',
      roleTagZh: '副空骑雷C',
      minStar: 4,
      altSpeciesIds: ['JetDragon'],
      recommendedPassives: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'MutationPal_Immortal', 'CoolTimeReduction_Up_1'],
      noteZh: '雷鸣鸟残血/CD 期间无缝换乘滞空，绝不落地吃水波',
    },
    {
      speciesId: 'Kirin',
      role: 'pal_support',
      roleTagZh: '雷克+40%',
      minStar: 4,
      recommendedPassives: PAL_SUPPORT_DEF_PASSIVES,
      noteZh: '后台放大切水系目标的雷系克制伤害',
    },
    {
      speciesId: 'WhiteShieldDragon',
      role: 'pal_support',
      roleTagZh: '80%护盾保命',
      minStar: 4,
      recommendedPassives: PAL_SUPPORT_DEF_PASSIVES,
      noteZh: '防追踪泡泡连爆破盾秒人',
    },
    {
      speciesId: 'OniGhostGirl',
      role: 'pal_support',
      roleTagZh: '敌攻-80%保命',
      minStar: 4,
      altSpeciesIds: ['ScorpionMan_Electric', 'MonochromeQueen'],
      recommendedPassives: PAL_SUPPORT_DEF_PASSIVES,
      noteZh: '【霸】4865万血高压战可配毒箭大幅降低水波致命伤',
    },
  ],
};

const COMP_DRAGON_BLUE_SKY: EndgameCompTemplate = {
  id: 'comp_dragon_bluesky',
  labelZh: '霄龙多龙队（克暗/通用）',
  styleTagZh: '帕鲁主C体系',
  summaryZh: '霄龙领衔高机动多龙轮切，专治维克多/纱夜等暗系高难塔主。',
  slots: [
    {
      speciesId: 'BlueSkyDragon',
      role: 'dps_pal',
      roleTagZh: '霄龙主C',
      minStar: 4,
      recommendedPassives: DPS_ENDGAME_PASSIVES,
      noteZh: '高攻速龙系主力，配合波鲁杰克斯与护盾稳推',
    },
    {
      speciesId: 'JetDragon',
      role: 'dps_pal',
      roleTagZh: '空涡龙副C',
      minStar: 4,
      altSpeciesIds: ['WorldTreeDragon', 'KingBahamut_Dragon'],
      recommendedPassives: DPS_ENDGAME_PASSIVES,
      noteZh: '龙系高爆发轮换，打完大招及时收球',
    },
    {
      speciesId: 'ThunderDragonMan',
      role: 'pal_support',
      roleTagZh: '30层+150%拐',
      minStar: 4,
      recommendedPassives: PAL_SUPPORT_DEF_PASSIVES,
      noteZh: '后台吃枪械命中叠 30 层',
    },
    {
      speciesId: 'WhiteShieldDragon',
      role: 'pal_support',
      roleTagZh: '80%护盾保命',
      minStar: 4,
      recommendedPassives: PAL_SUPPORT_DEF_PASSIVES,
      noteZh: '保玩家不暴毙断层',
    },
    {
      speciesId: 'SleeveRabbit',
      role: 'pal_support',
      roleTagZh: '伙伴CD-50%',
      minStar: 4,
      altSpeciesIds: ['OniGhostGirl'],
      recommendedPassives: PAL_SUPPORT_DEF_PASSIVES,
      noteZh: '缩短爆发真空期',
    },
  ],
};

const TOWER_HARD_EXTERNAL_CHECK = [
  '武器：传奇/史诗等离子步枪、苍穹突击步枪或高阶火箭筒',
  '防具：金远古甲 / 塑钢甲 + 终局护盾 + 对应属性减伤/攻击饰品',
  '料理：森猛犸咖喱（攻击 +25%），10 分钟限时内拉满 DPS',
];

const RAID_NORMAL_EXTERNAL_CHECK = [
  '专用团本空地据点（绝不在主产线基地插石板，防拆家）',
  '据点 15 只参战宠吃攻击料理，帕鲁箱常备 10~15 只替补随时秒换',
  '玩家持传奇火箭筒/等离子步枪配合清小怪与补伤害',
];

const RAID_ULTRA_EXTERNAL_CHECK = [
  '满魂门槛：主力军团攻/防/血帕鲁之魂强化 +60%（刚满 80 无魂会被 1000% 攻击秒杀）',
  '军团厚度：91% 减伤下，需 15 首发 + 15~30 满星替补轮换，严禁带僵直/自爆陷阱技',
  '玩家配装：金远古甲 + 传奇终局武器 + 满防御/攻饰品 + 全队森猛犸咖喱',
];

const ENDGAME_SUPREME_EXTERNAL_CHECK = [
  '满魂 + 满信赖：主C 帕鲁之魂攻/防/血拉满 +60%，并非“刚升到 80 级”就能硬碰',
  '装备底线：金远古终局甲 + 远古护盾 + 传奇等离子炮 / 苍穹突击步枪 + 满配属性饰品',
  '消耗与操作：森猛犸咖喱 + 毒箭（挂毒配吓丝妮 -80% 敌攻）+ 大招/转阶必按 E 收球躲秒杀',
];

export const ENDGAME_BOSS_CATALOG: EndgameBossEntry[] = [
  // ==================== 一、高难塔主（8 位 · 随身 5 帕 · Lv.72~80） ====================
  {
    id: 'tower_hard_zoe',
    category: 'tower_hard',
    encounterMode: 'party',
    shortNameZh: '佐伊 · 暴电熊',
    fullNameZh: '高难 · 佐伊 & 暴电熊（雷恩高塔）',
    bossSpeciesId: 'ElecPanda',
    bossElements: ['Electricity'],
    counterElements: ['Earth'],
    locationZh: '雷恩盗猎集团高塔 · 困难模式',
    rewardSummaryZh: '高难佐伊外观帽 · 高阶装备图纸 · 塔主成就',
    tiers: [
      {
        key: 'hard',
        labelZh: '高难模式',
        badgeZh: '高难塔主入门',
        bossLevel: 72,
        hpLabelZh: '46.4 万',
        minPalLevel: 72,
        minDpsStar: 3,
        minDpsIv: 75,
        minCombatPassives: 3,
        minRainbowCombatPassives: 1,
        minAwakeningTier: 0,
        stageVerdictZh: '8 位高难塔主中最亲民，刚到 Lv.75~80 的成型 5 帕即可拿来试水。',
        mechanicsZh: '纯雷属性（弱地 2×），高频电爪追击与范围雷柱；绕柱躲激光、转地属射击或帕鲁稳推。',
        externalChecklistZh: TOWER_HARD_EXTERNAL_CHECK,
        recommendedComps: [
          buildHumanConvertComp({
            id: 'comp_zoe_human_earth',
            labelZh: '墨罗娜双鲨 · 阿努比斯转地队',
            summaryZh: '阿努比斯放出转地 +50% 配冥地龟地克 +40%，打 46.4 万血暴电熊极速融化。',
            convertSpeciesId: 'Anubis',
            convertTagZh: '转地+50%',
            counterSpeciesId: 'TentacleTurtle_Ground',
            counterTagZh: '地克+40%',
          }),
          COMP_DANFENG_IRON,
        ],
      },
    ],
  },
  {
    id: 'tower_hard_lily',
    category: 'tower_hard',
    encounterMode: 'party',
    shortNameZh: '莉莉 · 百合女王',
    fullNameZh: '高难 · 莉莉 & 百合女王（雪山南塔）',
    bossSpeciesId: 'LilyQueen',
    bossElements: ['Leaf'],
    counterElements: ['Fire'],
    locationZh: '帕鲁保护团体高塔 · 困难模式',
    rewardSummaryZh: '高难莉莉外观帽 · 传奇武器/防具图纸池',
    tiers: [
      {
        key: 'hard',
        labelZh: '高难模式',
        badgeZh: '火克速刷',
        bossLevel: 74,
        hpLabelZh: '49.4 万',
        minPalLevel: 74,
        minDpsStar: 3,
        minDpsIv: 75,
        minCombatPassives: 3,
        minRainbowCombatPassives: 1,
        minAwakeningTier: 0,
        stageVerdictZh: '纯草属性被火系 2× 暴克，丹烽火队或焰巫狐人形火队均可轻松碾压。',
        mechanicsZh: '高频草系藤蔓缠绕与回血，火属性点燃可大幅压低战损并在 10 分钟内轻松击杀。',
        externalChecklistZh: TOWER_HARD_EXTERNAL_CHECK,
        recommendedComps: [
          COMP_DANFENG_IRON,
          buildHumanConvertComp({
            id: 'comp_lily_human_fire',
            labelZh: '墨罗娜双鲨 · 焰巫狐转火队',
            summaryZh: '焰巫狐转火 +50% 配粉粉布偶鲨火克 +40%，火枪爆头数轮带走。',
            convertSpeciesId: 'FoxMage',
            convertTagZh: '转火+50%',
            counterSpeciesId: 'StuffedShark_Fire',
            counterTagZh: '火克+40%',
          }),
        ],
      },
    ],
  },
  {
    id: 'tower_hard_axel',
    category: 'tower_hard',
    encounterMode: 'party',
    shortNameZh: '阿克塞尔 · 波鲁杰克斯',
    fullNameZh: '高难 · 阿克塞尔 & 波鲁杰克斯（火山塔）',
    bossSpeciesId: 'ThunderDragonMan',
    bossElements: ['Dragon', 'Electricity'],
    counterElements: ['Ice', 'Earth'],
    locationZh: '永炎同心会高塔 · 困难模式',
    rewardSummaryZh: '高难阿克塞尔外观帽 · 传奇图纸池',
    tiers: [
      {
        key: 'hard',
        labelZh: '高难模式',
        badgeZh: '双属性弱冰/地',
        bossLevel: 76,
        hpLabelZh: '51.5 万',
        minPalLevel: 76,
        minDpsStar: 4,
        minDpsIv: 80,
        minCombatPassives: 3,
        minRainbowCombatPassives: 1,
        minAwakeningTier: 0,
        stageVerdictZh: 'Lv.76 进中坚难度，雷矛突刺伤害高，主力建议 4★ + Lv.78+ 再冲。',
        mechanicsZh: '龙/雷双属性，弱冰与地；注意躲避三连雷矛冲锋，切冰转或地转人形队稳定风筝。',
        externalChecklistZh: TOWER_HARD_EXTERNAL_CHECK,
        recommendedComps: [
          buildHumanConvertComp({
            id: 'comp_axel_human_ice',
            labelZh: '墨罗娜双鲨 · 冰姬灵转冰队',
            summaryZh: '冰姬灵转冰 +50% 配冰爆龙冰克 +40%，专克龙/雷双属且保持远程安全距。',
            convertSpeciesId: 'IceWitch',
            convertTagZh: '转冰+50%',
            counterSpeciesId: 'VolcanoDragon_Ice',
            counterTagZh: '冰克+40%',
          }),
          COMP_POISON_BELLANOIR,
        ],
      },
    ],
  },
  {
    id: 'tower_hard_marcus',
    category: 'tower_hard',
    encounterMode: 'party',
    shortNameZh: '马库斯 · 荷鲁斯',
    fullNameZh: '高难 · 马库斯 & 荷鲁斯（沙漠塔）',
    bossSpeciesId: 'Horus',
    bossElements: ['Fire'],
    counterElements: ['Water'],
    locationZh: '自卫队高塔 · 困难模式',
    rewardSummaryZh: '高难马库斯外观帽 · 传奇图纸池',
    tiers: [
      {
        key: 'hard',
        labelZh: '高难模式',
        badgeZh: '高机动空战',
        bossLevel: 78,
        hpLabelZh: '52.7 万',
        minPalLevel: 78,
        minDpsStar: 4,
        minDpsIv: 80,
        minCombatPassives: 3,
        minRainbowCombatPassives: 1,
        minAwakeningTier: 0,
        stageVerdictZh: '荷鲁斯频繁升空冲刺，地面帕鲁易空技能；水转人形枪械或锁定型技能更稳。',
        mechanicsZh: '纯火属性（弱水 2×），高频俯冲火旋风；带布偶鲨转水射击不吃地形空刀。',
        externalChecklistZh: TOWER_HARD_EXTERNAL_CHECK,
        recommendedComps: [
          buildHumanConvertComp({
            id: 'comp_marcus_human_water',
            labelZh: '墨罗娜双鲨 · 布偶鲨转水队',
            summaryZh: '布偶鲨转水 +50% 配寒企王水克 +40%，空中追踪射击效率远高于近战帕鲁。',
            convertSpeciesId: 'StuffedShark',
            convertTagZh: '转水+50%',
            counterSpeciesId: 'CaptainPenguin_Black',
            counterTagZh: '水克+40%',
          }),
          COMP_POISON_BELLANOIR,
        ],
      },
    ],
  },
  {
    id: 'tower_hard_victor',
    category: 'tower_hard',
    encounterMode: 'party',
    shortNameZh: '维克多 · 异构格里芬',
    fullNameZh: '高难 · 维克多 & 异构格里芬（雪山塔）',
    bossSpeciesId: 'BlackGriffon',
    bossElements: ['Dark'],
    counterElements: ['Dragon'],
    locationZh: '基因研究部队高塔 · 困难模式',
    rewardSummaryZh: '高难维克多外观帽 · 传奇图纸池',
    tiers: [
      {
        key: 'hard',
        labelZh: '高难模式',
        badgeZh: 'Lv.80 高压塔主',
        bossLevel: 80,
        hpLabelZh: '57.0 万',
        minPalLevel: 80,
        minDpsStar: 4,
        minDpsIv: 85,
        minCombatPassives: 3,
        minRainbowCombatPassives: 2,
        minAwakeningTier: 0,
        stageVerdictZh: '8 塔血量最高（57 万）且神圣灾祸冲锋易秒人，需 Lv.80 成品 5 帕。',
        mechanicsZh: '纯暗属性（弱龙 2×），神圣灾祸二连冲锋高威胁；带霄龙多龙队或艾基鲁迦护盾稳接。',
        externalChecklistZh: TOWER_HARD_EXTERNAL_CHECK,
        recommendedComps: [
          COMP_DRAGON_BLUE_SKY,
          COMP_POISON_BELLANOIR,
        ],
      },
    ],
  },
  {
    id: 'tower_hard_saya',
    category: 'tower_hard',
    encounterMode: 'party',
    shortNameZh: '纱夜 · 辉月伊',
    fullNameZh: '高难 · 纱夜 & 辉月伊（樱岛塔）',
    bossSpeciesId: 'MoonQueen',
    bossElements: ['Dark', 'Normal'],
    counterElements: ['Dragon', 'Dark'],
    locationZh: '月花众高塔 · 困难模式',
    rewardSummaryZh: '高难纱夜外观帽 · 高阶图纸池',
    tiers: [
      {
        key: 'hard',
        labelZh: '高难模式',
        badgeZh: '弹幕高压',
        bossLevel: 80,
        hpLabelZh: '56.7 万',
        minPalLevel: 80,
        minDpsStar: 4,
        minDpsIv: 85,
        minCombatPassives: 3,
        minRainbowCombatPassives: 2,
        minAwakeningTier: 0,
        stageVerdictZh: 'Lv.80 终局高难塔，月刃与光束覆盖密，需满级 4★ 成品队。',
        mechanicsZh: '暗/无双属性，弱龙与暗；毒流贝菈露洁（降攻 -80%）或霄龙多龙队均为稳解。',
        externalChecklistZh: TOWER_HARD_EXTERNAL_CHECK,
        recommendedComps: [
          COMP_POISON_BELLANOIR,
          COMP_DRAGON_BLUE_SKY,
        ],
      },
    ],
  },
  {
    id: 'tower_hard_bjorn',
    category: 'tower_hard',
    encounterMode: 'party',
    shortNameZh: '比约恩 · 霜牙王',
    fullNameZh: '高难 · 比约恩 & 霜牙王（天坠塔）',
    bossSpeciesId: 'SnowTigerBeastMan',
    bossElements: ['Ice'],
    counterElements: ['Fire'],
    locationZh: '天坠之塔 · 困难模式',
    rewardSummaryZh: '高难比约恩外观帽 · 天坠高阶图纸',
    tiers: [
      {
        key: 'hard',
        labelZh: '高难模式',
        badgeZh: '冻伤强控',
        bossLevel: 80,
        hpLabelZh: '48.8 万',
        minPalLevel: 80,
        minDpsStar: 4,
        minDpsIv: 85,
        minCombatPassives: 3,
        minRainbowCombatPassives: 2,
        minAwakeningTier: 0,
        stageVerdictZh: 'Lv.80 高攻近战强压，但纯冰弱火 2×，丹烽铁血火队或焰巫狐人形火队克制明显。',
        mechanicsZh: '纯冰属性（弱火 2×），冰锤砸地与冰极冻域极易秒无防宠；必须绕柱收球防吃满冰冻连招。',
        externalChecklistZh: TOWER_HARD_EXTERNAL_CHECK,
        recommendedComps: [
          COMP_DANFENG_IRON,
          buildHumanConvertComp({
            id: 'comp_bjorn_human_fire',
            labelZh: '墨罗娜双鲨 · 焰巫狐转火队',
            summaryZh: '焰巫狐转火 +50% 配粉粉布偶鲨火克 +40%，边拉扯边爆头效率极高。',
            convertSpeciesId: 'FoxMage',
            convertTagZh: '转火+50%',
            counterSpeciesId: 'StuffedShark_Fire',
            counterTagZh: '火克+40%',
          }),
        ],
      },
    ],
  },
  {
    id: 'tower_hard_auri',
    category: 'tower_hard',
    encounterMode: 'party',
    shortNameZh: '苍璃 · 霄龙',
    fullNameZh: '高难 · 苍璃 & 霄龙（盟约之塔）',
    bossSpeciesId: 'BlueSkyDragon',
    bossElements: ['Dragon', 'Water'],
    counterElements: ['Ice', 'Electricity'],
    locationZh: '天阳乡 · 盟约之塔 · 困难模式',
    rewardSummaryZh: '高难苍璃外观帽 · 1.0/1.1 终局图纸',
    tiers: [
      {
        key: 'hard',
        labelZh: '高难模式',
        badgeZh: '1.0 空岛终塔',
        bossLevel: 80,
        hpLabelZh: '50.2 万',
        minPalLevel: 80,
        minDpsStar: 4,
        minDpsIv: 85,
        minCombatPassives: 3,
        minRainbowCombatPassives: 2,
        minAwakeningTier: 0,
        stageVerdictZh: '1.0 压轴高难塔，龙/水双属高爆发，需 Lv.80 完整 5 帕体系。',
        mechanicsZh: '龙/水双属性（弱冰/雷），高频水龙卷与龙息；带人形雷转/冰转或毒流贝菈露洁稳破。',
        externalChecklistZh: TOWER_HARD_EXTERNAL_CHECK,
        recommendedComps: [
          COMP_WHALE_HUMAN_ELEC,
          COMP_POISON_BELLANOIR,
        ],
      },
    ],
  },

  // ==================== 二、石板团本（4 位 × 普通 /【极】 · 据点 15 帕军团） ====================
  {
    id: 'raid_bellanoir_libero',
    category: 'raid_slab',
    encounterMode: 'raid_army',
    shortNameZh: '贝菈露洁',
    fullNameZh: '石板团本 · 幽玄魔女 贝菈露洁',
    bossSpeciesId: 'NightLady_Dark',
    bossElements: ['Dark'],
    phase2Elements: ['Ice'],
    counterElements: ['Dragon'],
    phase2CounterElements: ['Fire'],
    locationZh: '据点召唤祭坛 · 暗黑魔女石板',
    rewardSummaryZh: '贝菈露洁蛋 · 魔女词条 · 个体值果实 · 古代文明核心',
    tiers: [
      {
        key: 'normal',
        labelZh: '普通石板',
        badgeZh: 'Lv.45 · 41.1 万血',
        bossLevel: 45,
        hpLabelZh: '41.1 万',
        damageReductionPct: 60,
        attackMultPct: 200,
        minPalLevel: 55,
        minDpsStar: 2,
        minDpsIv: 60,
        minCombatPassives: 2,
        minRainbowCombatPassives: 0,
        minAwakeningTier: 0,
        minRaidReadyCount: 10,
        stageVerdictZh: '中后期第一座双阶段石板，Lv.55+ 龙/火军团（10~15 只）即可稳过。',
        mechanicsZh: '减伤 60%、攻 200%；残血回 1/3 血切冰属性并放全屏冰极冻域，龙系压一阶、腾炎龙/丹烽火系斩二阶。',
        externalChecklistZh: RAID_NORMAL_EXTERNAL_CHECK,
        recommendedArmySpecies: [
          { speciesId: 'Umihebi_Fire', tagZh: '一二阶通吃(龙/火)' },
          { speciesId: 'WingGolem_Fire', tagZh: '火系二阶核心' },
          { speciesId: 'JetDragon', tagZh: '龙系一阶速压' },
          { speciesId: 'KingBahamut_Dragon', tagZh: '龙火双核' },
        ],
      },
      {
        key: 'ultra',
        labelZh: '【极】石板',
        badgeZh: 'Lv.80 · 239.4 万血 · 减伤91%',
        bossLevel: 80,
        hpLabelZh: '239.4 万',
        damageReductionPct: 91,
        attackMultPct: 1000,
        minPalLevel: 80,
        minDpsStar: 4,
        minDpsIv: 85,
        minCombatPassives: 3,
        minRainbowCombatPassives: 2,
        minAwakeningTier: 1,
        minRaidReadyCount: 12,
        stageVerdictZh: '大后期门槛！91% 减伤 + 1000% 攻击，刚满 80 级无满星/无魂军团进场即团灭。',
        mechanicsZh: '一阶暗弱龙、二阶切冰弱火；1000% 攻击下必须全军 Lv.80 + 4★ + 满魂 + 吸血/不死续航，并准备第 2 批替补。',
        externalChecklistZh: RAID_ULTRA_EXTERNAL_CHECK,
        recommendedArmySpecies: [
          { speciesId: 'KingBahamut_Dragon', tagZh: '龙火双属团战王' },
          { speciesId: 'Umihebi_Fire', tagZh: '量产龙火军团' },
          { speciesId: 'WingGolem_Fire', tagZh: '二阶冰抗火C' },
          { speciesId: 'KingWhale', tagZh: '基地炮台火力压制' },
        ],
      },
    ],
  },
  {
    id: 'raid_blazamut_ryu',
    category: 'raid_slab',
    encounterMode: 'raid_army',
    shortNameZh: '殁殃',
    fullNameZh: '石板团本 · 永炎现世 殁殃',
    bossSpeciesId: 'KingBahamut_Dragon',
    bossElements: ['Dragon', 'Fire'],
    phase2Elements: ['Dragon', 'Electricity'],
    counterElements: ['Water', 'Ice'],
    phase2CounterElements: ['Earth', 'Ice'],
    locationZh: '据点召唤祭坛 · 裂焰魔龙石板',
    rewardSummaryZh: '殁殃蛋 · 永炎词条 · 个体值果实 · 古代核心',
    tiers: [
      {
        key: 'normal',
        labelZh: '普通石板',
        badgeZh: 'Lv.55 · 51.3 万血',
        bossLevel: 55,
        hpLabelZh: '51.3 万',
        damageReductionPct: 60,
        attackMultPct: 200,
        minPalLevel: 60,
        minDpsStar: 3,
        minDpsIv: 65,
        minCombatPassives: 2,
        minRainbowCombatPassives: 0,
        minAwakeningTier: 0,
        minRaidReadyCount: 10,
        stageVerdictZh: '登世界树前后的经典石板，水/地混编军团（覆海龙 + 阿努比斯）即可稳刷。',
        mechanicsZh: '一阶龙/火（弱水/冰），二阶回血切龙/雷（弱地/冰）；覆海龙压一阶、转阶段换阿努比斯/霜牙王收尾。',
        externalChecklistZh: RAID_NORMAL_EXTERNAL_CHECK,
        recommendedArmySpecies: [
          { speciesId: 'Umihebi', tagZh: '一阶水克主力' },
          { speciesId: 'Anubis', tagZh: '二阶地克收尾' },
          { speciesId: 'SnowTigerBeastMan', tagZh: '冰系通吃双阶龙' },
          { speciesId: 'IceHorse', tagZh: '冰系高面板军团' },
        ],
      },
      {
        key: 'ultra',
        labelZh: '【极】石板',
        badgeZh: 'Lv.80 · 255 万血 · 减伤91%',
        bossLevel: 80,
        hpLabelZh: '255.0 万',
        damageReductionPct: 91,
        attackMultPct: 800,
        minPalLevel: 80,
        minDpsStar: 4,
        minDpsIv: 85,
        minCombatPassives: 3,
        minRainbowCombatPassives: 2,
        minAwakeningTier: 1,
        minRaidReadyCount: 12,
        stageVerdictZh: '大后期石板！91% 减伤等效近 2800 万有效血量，需 15 只满星满魂水/冰/地成品军团。',
        mechanicsZh: '一阶龙/火、二阶转龙/雷，火柱与雷瀑清场极快；严禁上草/水脆皮硬吃二阶雷招，提前备好地/冰二队轮换。',
        externalChecklistZh: RAID_ULTRA_EXTERNAL_CHECK,
        recommendedArmySpecies: [
          { speciesId: 'SnowTigerBeastMan', tagZh: '双阶通吃冰军团' },
          { speciesId: 'Umihebi', tagZh: '一阶水系主力' },
          { speciesId: 'Anubis', tagZh: '二阶地系收官' },
          { speciesId: 'KingWhale', tagZh: '水系据点炮台' },
        ],
      },
    ],
  },
  {
    id: 'raid_xenolord',
    category: 'raid_slab',
    encounterMode: 'raid_army',
    shortNameZh: '杰诺多兰',
    fullNameZh: '石板团本 · 异星霸主 杰诺多兰',
    bossSpeciesId: 'DarkMechaDragon',
    bossElements: ['Dark', 'Dragon'],
    counterElements: ['Ice', 'Dragon'],
    locationZh: '据点召唤祭坛 · 异星石板',
    rewardSummaryZh: '杰诺多兰蛋 · 侵略者词条 · 高阶核心',
    tiers: [
      {
        key: 'normal',
        labelZh: '普通石板',
        badgeZh: 'Lv.65 · 141.4 万血',
        bossLevel: 65,
        hpLabelZh: '141.4 万',
        damageReductionPct: 65,
        attackMultPct: 500,
        minPalLevel: 70,
        minDpsStar: 3,
        minDpsIv: 75,
        minCombatPassives: 3,
        minRainbowCombatPassives: 1,
        minAwakeningTier: 0,
        minRaidReadyCount: 12,
        stageVerdictZh: '普通版就有 141 万血与 500% 攻击，必须 Lv.70+ 满配冰/龙军团 + 清小怪 AOE。',
        mechanicsZh: '暗/龙双属（弱冰/龙），战斗中会分两波召唤大批跳击小怪，冰军团统一吃「冰极冻域 + 光击阵」清场。',
        externalChecklistZh: RAID_NORMAL_EXTERNAL_CHECK,
        recommendedArmySpecies: [
          { speciesId: 'SnowTigerBeastMan', tagZh: '冰系团战天花板' },
          { speciesId: 'IceHorse', tagZh: '唤冬兽冰军团' },
          { speciesId: 'BlueSkyDragon', tagZh: '龙系高频输出' },
          { speciesId: 'JetDragon', tagZh: '龙系清场主力' },
        ],
      },
      {
        key: 'ultra',
        labelZh: '【极】石板',
        badgeZh: 'Lv.80 · 256.2 万血 · 攻1300%',
        bossLevel: 80,
        hpLabelZh: '256.2 万',
        damageReductionPct: 91.5,
        attackMultPct: 1300,
        minPalLevel: 80,
        minDpsStar: 4,
        minDpsIv: 90,
        minCombatPassives: 4,
        minRainbowCombatPassives: 2,
        minAwakeningTier: 1,
        minRaidReadyCount: 14,
        stageVerdictZh: '石板团本最高难度之一！91.5% 减伤 + 1300% 伤害，刚满 80 级绝对打不过，需大后期满魂满星冰/龙双批次军团。',
        mechanicsZh: '1300% 攻击带火/暗/光击阵与双波小怪，常规脆皮一碰即碎；需 15 首发 + 15 替补全员 4★ 满魂+吸血/不死，清慢小怪必翻车。',
        externalChecklistZh: RAID_ULTRA_EXTERNAL_CHECK,
        recommendedArmySpecies: [
          { speciesId: 'SnowTigerBeastMan', tagZh: '4★满魂冰军团' },
          { speciesId: 'IceHorse', tagZh: '抗伤冰核军团' },
          { speciesId: 'WorldTreeDragon', tagZh: '大后期200三维压制' },
          { speciesId: 'KingWhale', tagZh: '基地炮台群攻清怪' },
        ],
      },
    ],
  },
  {
    id: 'raid_legend_deer',
    category: 'raid_slab',
    encounterMode: 'raid_army',
    shortNameZh: '默世鹿',
    fullNameZh: '石板团本 · 救赎之王 默世鹿',
    bossSpeciesId: 'LegendDeer',
    bossElements: ['Normal'],
    counterElements: ['Dark'],
    locationZh: '据点召唤祭坛 · 救赎石板',
    rewardSummaryZh: '默世鹿蛋 · 觉醒光之雨核心 · 终局养成素材',
    tiers: [
      {
        key: 'normal',
        labelZh: '普通石板',
        badgeZh: 'Lv.70 · 97.2 万血',
        bossLevel: 70,
        hpLabelZh: '97.2 万',
        damageReductionPct: 50,
        attackMultPct: 400,
        minPalLevel: 72,
        minDpsStar: 3,
        minDpsIv: 75,
        minCombatPassives: 3,
        minRainbowCombatPassives: 1,
        minAwakeningTier: 0,
        minRaidReadyCount: 12,
        stageVerdictZh: '1.0/1.1 必打关键石板（产出打枯星龙核心宠），Lv.75+ 暗系军团即可开荒。',
        mechanicsZh: '无属性（弱暗 2×），光之雨与瞬移轰炸密集；用贝菈露洁、异构格里芬、魔渊龙等暗系军团集中压制。',
        externalChecklistZh: RAID_NORMAL_EXTERNAL_CHECK,
        recommendedArmySpecies: [
          { speciesId: 'NightLady_Dark', tagZh: '暗系团战主C' },
          { speciesId: 'BlackGriffon', tagZh: '高防暗系军团' },
          { speciesId: 'BlackMetalDragon', tagZh: '耐打暗龙军团' },
          { speciesId: 'IceHorse_Dark', tagZh: '高三维暗军团' },
        ],
      },
      {
        key: 'ultra',
        labelZh: '【极】石板',
        badgeZh: 'Lv.80 · 195.2 万血 · 攻1300%',
        bossLevel: 80,
        hpLabelZh: '195.2 万',
        damageReductionPct: 80,
        attackMultPct: 1300,
        minPalLevel: 80,
        minDpsStar: 4,
        minDpsIv: 90,
        minCombatPassives: 4,
        minRainbowCombatPassives: 2,
        minAwakeningTier: 1,
        minRaidReadyCount: 14,
        stageVerdictZh: '大后期暗系毕业考！1300% 攻击光之雨瞬秒低魂宠，需 4★ 满魂暗/枯星龙成品军团。',
        mechanicsZh: '80% 减伤 + 1300% 伤害倍率，全屏圣光轰炸频率极高，军团务必携带不死之身/守护圣盾与暗系 T0 果实（念动引力/黑暗之拥）。',
        externalChecklistZh: RAID_ULTRA_EXTERNAL_CHECK,
        recommendedArmySpecies: [
          { speciesId: 'NightLady_Dark', tagZh: '4★满魂暗核军团' },
          { speciesId: 'BlackGriffon', tagZh: '神圣灾祸硬扛军团' },
          { speciesId: 'WorldTreeDragon', tagZh: '大后期高耐军团' },
          { speciesId: 'IceHorse_Dark', tagZh: '暗系高血军团' },
        ],
      },
    ],
  },

  // ==================== 三、世界树与【霸】终局（奥沧鲸 + 枯星龙 · 严格区分普通 vs 高难 vs【霸】） ====================
  {
    id: 'endgame_king_whale',
    category: 'world_endgame',
    encounterMode: 'party',
    shortNameZh: '奥沧鲸',
    fullNameZh: '汪洋之主 · 奥沧鲸（纯水海空战）',
    bossSpeciesId: 'KingWhale',
    bossElements: ['Water'],
    counterElements: ['Electricity'],
    locationZh: '忘却孤岛近海 · 残响之笛召唤',
    rewardSummaryZh: '普通：解锁奥沧鲸 & 越世界树红墙 · 【霸】：终局海空荣耀与高阶素材',
    tiers: [
      {
        key: 'normal',
        labelZh: '普通 · 登树钥匙',
        badgeZh: 'Lv.70 · 35.3 万血',
        bossLevel: 70,
        hpLabelZh: '35.3 万',
        minPalLevel: 68,
        minDpsStar: 3,
        minDpsIv: 70,
        minCombatPassives: 2,
        minRainbowCombatPassives: 0,
        minAwakeningTier: 0,
        stageVerdictZh: '登世界树前的必打主线钥匙（35.3 万血），Lv.68~70 备好空骑雷鸣鸟或人形雷转即可通。',
        mechanicsZh: '纯水海空战（仅弱雷），绝不用地面站桩雷宠硬刚！吃海啸上升气流滞空躲水波，残血锁 1 血后可收编。',
        externalChecklistZh: [
          '前置道具：集齐 4 块响骨并在作业台合成【残响之笛】',
          '武器：等离子步枪 / 等离子炮 + 远古盾 + 雷攻饰品',
          '机制：见脚下漩涡立刻起飞躲鲸跃双环水波',
        ],
        recommendedComps: [COMP_WHALE_HUMAN_ELEC, COMP_WHALE_AIR_ELEC],
      },
      {
        key: 'supreme',
        labelZh: '【霸】高难终局',
        badgeZh: 'Lv.80 · 4865 万血 · 大后期',
        bossLevel: 80,
        hpLabelZh: '4,865 万',
        minPalLevel: 80,
        minDpsStar: 4,
        minDpsIv: 95,
        minCombatPassives: 4,
        minRainbowCombatPassives: 3,
        minAwakeningTier: 1,
        stageVerdictZh: '大后期究极门槛！血量从 35 万暴涨 137 倍至 4,865 万，刚满 80 级远远打不过，必须满魂满星全虹金究极成品队。',
        mechanicsZh: '纯水海空巨兽，4865 万超高血量压榨 DPS 极限：人形雷转（墨罗娜+双鲨+电针妖+雷角马）配传奇等离子炮拉满乘区，或觉醒满魂雷鸣鸟空战轮切。',
        externalChecklistZh: ENDGAME_SUPREME_EXTERNAL_CHECK,
        recommendedComps: [COMP_WHALE_HUMAN_ELEC, COMP_WHALE_AIR_ELEC],
      },
    ],
  },
  {
    id: 'endgame_world_tree_dragon',
    category: 'world_endgame',
    encounterMode: 'party',
    shortNameZh: '泽娜拉 · 枯星龙',
    fullNameZh: '终星 / 灭星灾厄 · 泽娜拉 & 枯星龙',
    bossSpeciesId: 'WorldTreeDragon',
    bossElements: ['Normal'],
    counterElements: ['Dark'],
    locationZh: '世界树终局之巅',
    rewardSummaryZh: '普通：解锁 1.1 主线与枯星龙孵化 · 高难/【霸】：终局最高难度认证',
    tiers: [
      {
        key: 'normal',
        labelZh: '普通 · 终星灾厄',
        badgeZh: 'Lv.80 · 42.0 万血',
        bossLevel: 80,
        hpLabelZh: '42.0 万',
        minPalLevel: 78,
        minDpsStar: 3,
        minDpsIv: 75,
        minCombatPassives: 3,
        minRainbowCombatPassives: 1,
        minAwakeningTier: 0,
        stageVerdictZh: '刚满 Lv.80 的剧情初通版（仅 42 万血），常规 80 级成品队即可通关并解锁枯星龙孵化！',
        mechanicsZh: '无/特殊属性（暗系或高爆泛用直伤），攻击预警清晰；转阶段全屏爆发时按 E 收球躲掩体即可稳过。',
        externalChecklistZh: TOWER_HARD_EXTERNAL_CHECK,
        recommendedComps: [COMP_LEGEND_DEER_SHIELD, COMP_POISON_BELLANOIR, COMP_DANFENG_IRON],
      },
      {
        key: 'hard',
        labelZh: '高难 · 灭星灾厄',
        badgeZh: 'Lv.100 · 623.7 万血 · 毕业成品',
        bossLevel: 100,
        hpLabelZh: '623.7 万',
        minPalLevel: 80,
        minDpsStar: 4,
        minDpsIv: 90,
        minCombatPassives: 4,
        minRainbowCombatPassives: 2,
        minAwakeningTier: 1,
        stageVerdictZh: '真正的大后期分水岭！Lv.100 跨级压制 + 623.7 万血（普通版 15 倍），刚到 80 级没满魂/没完整 5 帕体系必翻车。',
        mechanicsZh: '双阶段全屏星光轰炸，必须靠「觉醒默世鹿无敌盾光之雨」「毒流贝菈露洁(-80%敌攻)」或「双枯星龙轮切」打完输出窗并及时收球躲秒杀。',
        externalChecklistZh: ENDGAME_SUPREME_EXTERNAL_CHECK,
        recommendedComps: [COMP_LEGEND_DEER_SHIELD, COMP_POISON_BELLANOIR, COMP_DUAL_WORLDTREE],
      },
      {
        key: 'supreme',
        labelZh: '【霸】灭星灾厄',
        badgeZh: 'Lv.120 · 6433 万血 · 究极顶配',
        bossLevel: 120,
        hpLabelZh: '6,433 万',
        minPalLevel: 80,
        minDpsStar: 4,
        minDpsIv: 95,
        minCombatPassives: 4,
        minRainbowCombatPassives: 3,
        minAwakeningTier: 1,
        stageVerdictZh: '全游最高顶峰！Lv.120 + 6,433 万血（普通版 153 倍），严苛检验满魂、全 300 IV、全虹金词条、觉醒与究极 5 帕体系配合。',
        mechanicsZh: '任何失误即融化：全队 4★ 满魂 + 毒箭配合吓丝妮 -80% 敌攻防秒杀 + 艾基鲁迦 80% 护盾保 30 层不断，按节奏瞬移放光之雨/双枯星龙轮切斩杀。',
        externalChecklistZh: ENDGAME_SUPREME_EXTERNAL_CHECK,
        recommendedComps: [COMP_DUAL_WORLDTREE, COMP_LEGEND_DEER_SHIELD, COMP_POISON_BELLANOIR],
      },
    ],
  },
];
