export type TeamTrack = 'human' | 'pal' | 'arena_survive';

export interface TeamFlexOption {
  /** 短标签，如 "火" / "暗" / "护盾稳" */
  tagZh: string;
  speciesId: string;
  activeSkillIds: string[];
  whyZh: string;
  mustCondenseStar?: number;
  passiveIds?: string[];
}

export interface TeamMemberPreset {
  speciesId: string;
  roleLabel: string;
  mustCondenseStar?: number;
  /** true 表示该位主要吃后台光环/工具效果，主动技仅作通用补刀参考 */
  isBacklineSlot?: boolean;
  passiveIds: string[];
  activeSkillIds: string[];
  whyZh: string;
  /** 若存在，代表该槽位不锁死固定帕鲁，玩家可在推荐替补中自由切换 */
  flexTitle?: string;
  flexOptions?: TeamFlexOption[];
}

export interface TeamPreset {
  id: string;
  track: TeamTrack;
  trackLabel: string;
  shortLabel: string;
  title: string;
  archetypeTag: string;
  mathTag: string;
  mathSummaryZh: string;
  summaryZh: string;
  rotationZh: string;
  caveatZh: string;
  requireUniqueSpecies: boolean;
  members: TeamMemberPreset[];
}

export interface DropPairEntry {
  elementKey: 'Normal' | 'Fire' | 'Electricity' | 'Dark' | 'Ice' | 'Dragon' | 'Water' | 'Leaf' | 'Earth';
  elementLabelZh: string;
  /** 同系异种双叠组合（满星各 +80% → 最高 +160%），无双叠时为 1 只 */
  speciesIds: string[];
  boostLabelZh: string;
  noteZh: string;
  isDoubleStack: boolean;
}

export interface FarmingUtilityEntry {
  speciesId: string;
  categoryZh: '配种与捡蛋必备' | '解体与特产' | '钓鱼与打捞' | '探索与减重';
  roleTagZh: string;
  effectZh: string;
  investmentZh: '抓/生满 4★ 浓缩即可' | '抓满 4★ 浓缩即可' | '单只即用，无需浓缩' | '4★ + 育婴师/不眠' | '可兼打工/坐骑';
}

export const TEAM_TRACK_META: Record<TeamTrack, { label: string; desc: string }> = {
  human: {
    label: '人形帕鲁体系',
    desc: '全员围绕玩家本体输出与枪械循环拉满，绝不混入放宠主C',
  },
  pal: {
    label: '帕鲁体系',
    desc: '舍弃玩家本体输出，全员只为放大核心帕鲁战力与防暴毙',
  },
  arena_survive: {
    label: '【霸】终端保命队',
    desc: '双【霸】竞技场由终端 15 帕军团灌伤害，随身 5 帕专职保人物不死、躲海啸与切破盾队',
  },
};

/**
 * 同系双叠 / 属性击倒掉落加成表（归属「配队与备战 · 刷材与爆率」独立体系，抓满 4★ 浓缩即可，无需洗 4 词条）。
 */
export const DROP_BOOST_STRIP: DropPairEntry[] = [
  {
    elementKey: 'Normal',
    elementLabelZh: '无',
    speciesIds: ['CatMage', 'Manticore_Dark'],
    boostLabelZh: '最高 +160%',
    noteZh: '暗巫猫另带扔球 50% 不消耗，刷圣水 / 汪汪币首选',
    isDoubleStack: true,
  },
  {
    elementKey: 'Fire',
    elementLabelZh: '火',
    speciesIds: ['Horus_Water', 'CaptainPenguin'],
    boostLabelZh: '最高 +160%',
    noteZh: '伊西斯兼高速空骑',
    isDoubleStack: true,
  },
  {
    elementKey: 'Electricity',
    elementLabelZh: '雷',
    speciesIds: ['DarkScorpion', 'DarkScorpion_Ground'],
    boostLabelZh: '最高 +160%',
    noteZh: '两只均兼玩家防御 +10%',
    isDoubleStack: true,
  },
  {
    elementKey: 'Dark',
    elementLabelZh: '暗',
    speciesIds: ['FairyDragon'],
    boostLabelZh: '+80%',
    noteZh: '兼飞行提速',
    isDoubleStack: false,
  },
  {
    elementKey: 'Ice',
    elementLabelZh: '冰',
    speciesIds: ['Horus'],
    boostLabelZh: '+80%',
    noteZh: '兼高速空骑',
    isDoubleStack: false,
  },
  {
    elementKey: 'Dragon',
    elementLabelZh: '龙',
    speciesIds: ['WhiteTiger'],
    boostLabelZh: '+80%',
    noteZh: '刷龙系高阶怪',
    isDoubleStack: false,
  },
  {
    elementKey: 'Water',
    elementLabelZh: '水',
    speciesIds: ['FengyunDeeper_Electric'],
    boostLabelZh: '+80%',
    noteZh: '兼二段跳陆骑',
    isDoubleStack: false,
  },
  {
    elementKey: 'Leaf',
    elementLabelZh: '草',
    speciesIds: ['Manticore'],
    boostLabelZh: '+80%',
    noteZh: '刷草系野怪',
    isDoubleStack: false,
  },
  {
    elementKey: 'Earth',
    elementLabelZh: '地',
    speciesIds: ['VioletFairy'],
    boostLabelZh: '+80%',
    noteZh: '放牧产种子',
    isDoubleStack: false,
  },
];

/**
 * 实用刷材与探索单宠工具表（实机只需抓满浓缩或单只即用，绝不误导玩家去花蛋糕洗 4 词条）。
 */
export const FARMING_UTILITY_PALS: FarmingUtilityEntry[] = [
  {
    speciesId: 'NaughtyCat',
    categoryZh: '配种与捡蛋必备',
    roleTagZh: '捡蛋 75% 双蛋（1变2）',
    effectZh: '在队时捡起配种牧场或野外的帕鲁蛋，有最高 75% 概率额外再捡到 1 颗（不可叠加），配合蔬菜蛋糕产蛋效率翻倍！',
    investmentZh: '抓/生满 4★ 浓缩即可',
  },
  {
    speciesId: 'SakuraSaurus_Water',
    categoryZh: '配种与捡蛋必备',
    roleTagZh: '捡蛋 55% 变头目蛋',
    effectZh: '在队时捡到的帕鲁蛋有最高 55% 概率升级为头目帕鲁蛋（Alpha 体型、血量更高），与笑魇猫同带捡蛋最佳。',
    investmentZh: '抓/生满 4★ 浓缩即可',
  },
  {
    speciesId: 'Plesiosaur',
    categoryZh: '配种与捡蛋必备',
    roleTagZh: '据点产蛋速度 +50%',
    effectZh: '放在配种据点内即令所有配种牧场产蛋速度加快 20~50%（不可叠加），洗上「育婴师」可再叠全据点 +30% 产蛋与孵化！',
    investmentZh: '4★ + 育婴师/不眠',
  },
  {
    speciesId: 'ThunderFluffyBird',
    categoryZh: '配种与捡蛋必备',
    roleTagZh: '据点孵蛋速度 +40%',
    effectZh: '放在配种据点内即令所有孵蛋器孵化速度加快 20~40%（不可叠加），联机/官服非 0 秒孵蛋档必配。',
    investmentZh: '4★ + 育婴师/不眠',
  },
  {
    speciesId: 'GrimGirl',
    categoryZh: '解体与特产',
    roleTagZh: '切肉刀掉落 +200%',
    effectZh: '在队时用切肉刀解体帕鲁的道具掉落翻倍（100~200%，不可叠加），清理繁殖狗粮刷 Boss 掉落/核心材料必带。',
    investmentZh: '抓满 4★ 浓缩即可',
  },
  {
    speciesId: 'BlackPuppy',
    categoryZh: '解体与特产',
    roleTagZh: '铬铁探矿 +200%',
    effectZh: '主动探测附近铬铁矿点，并肩采矿时铬铁矿掉落量最高 +200%（天坠/高阶洞窟必备）。',
    investmentZh: '抓满 4★ 浓缩即可',
  },
  {
    speciesId: 'BlackMetalDragon',
    categoryZh: '解体与特产',
    roleTagZh: '骑乘破矿 3300% · 金属 +300%',
    effectZh: '骑乘时对矿石伤害大幅飙升且金属矿掉落最高 +300%；本身也是顶级暗系采矿打工宠。',
    investmentZh: '可兼打工/坐骑',
  },
  {
    speciesId: 'JellyfishGhost',
    categoryZh: '钓鱼与打捞',
    roleTagZh: '海上打捞道具 +95%',
    effectZh: '在队时外海磁力打捞获得的道具（含应用技能书与高阶素材）最高 +95%（不可叠加）。',
    investmentZh: '抓满 4★ 浓缩即可',
  },
  {
    speciesId: 'JellyfishFairy',
    categoryZh: '钓鱼与打捞',
    roleTagZh: '垂钓道具 +95%',
    effectZh: '在队时垂钓获得的道具（含世界树钓点圣水等）最高 +95%（不可叠加）。',
    investmentZh: '抓满 4★ 浓缩即可',
  },
  {
    speciesId: 'MimicDog',
    categoryZh: '探索与减重',
    roleTagZh: '免钥匙开锁箱',
    effectZh: '并肩时无需钥匙即可打开铜/银/金各等级常规锁箱，跑图扫箱与挖藏宝图极省心。',
    investmentZh: '单只即用，无需浓缩',
  },
  {
    speciesId: 'CatBat',
    categoryZh: '探索与减重',
    roleTagZh: '超声波探宝雷达',
    effectZh: '发动超声波扫描周围地下城、宝箱与废品点，跑图摸金开荒期随手抓一只即可上岗。',
    investmentZh: '单只即用，无需浓缩',
  },
  {
    speciesId: 'VolcanicMonster_Ice',
    categoryZh: '探索与减重',
    roleTagZh: '全矿石减重 65%',
    effectZh: '在队时背包内所有矿石重量最高减轻 65%（不可叠加），外出搬铬铁/纯水晶防超重。',
    investmentZh: '抓满 4★ 浓缩即可',
  },
  {
    speciesId: 'PlantSlime',
    categoryZh: '探索与减重',
    roleTagZh: '伐木 +50% · 木材减重 60%',
    effectZh: '在队时提升玩家伐木伤害并减轻所有木材重量（不可叠加），早期砍木建家过渡。',
    investmentZh: '抓满 4★ 浓缩即可',
  },
  {
    speciesId: 'PinkCat',
    categoryZh: '探索与减重',
    roleTagZh: '负重上限 +200',
    effectZh: '在队直接提升玩家最大负重（100~200，不可叠加），前期搬家/跑商零成本过渡。',
    investmentZh: '抓满 4★ 浓缩即可',
  },
];

const PLAYER_GUN_PASSIVES = ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'];
/** 纯在队后台保命挂件词条（不下场抗伤，严禁打仅对自身生效的防御词条，也不混入玩家输出词；前 3 条均可在手术台直接植入） */
const PAL_SUPPORT_DEF_PASSIVES = ['TrainerDEF_UP_1', 'PlayerSP_DecreaseRate_Passive', 'AutoHPRegeneRate_Passive', 'MutationPal_Mutant'];

/** 后台挂件通用补刀果实组合（零陷阱、出手快、无需强刷原生技能） */
const UTILITY_BACKLINE_SKILLS = ['HolyBlast', 'FlameFunnel', 'AirBlade'];

/**
 * 1.0 / 1.1 实机毕业 5 帕战斗配队预设库（10 套成套体系：2 套人形 + 7 套帕鲁主C + 1 套【霸】终端保命随身队）。
 * - 主动技全部遵循「专属/巨型 Boss 多段神技 + 技能果实脱手/短CD」，严禁塞入僵直/自爆/延迟陷阱技能。
 * - 所有 speciesId、passiveIds、activeSkillIds（含 flexOptions 与 DROP_BOOST_STRIP）均由单元测试对照 game_data.json 严格核验。
 */
export const TEAM_PRESETS: TeamPreset[] = [
  // ==================== 一、人形帕鲁体系（墨罗娜 + 蓝小鲨 + 红小鲨 核心底座） ====================
  {
    id: 'human_monochrome_element',
    track: 'human',
    trackLabel: '人形帕鲁',
    shortLabel: '墨罗娜双鲨转属',
    title: '墨罗娜双鲨 · 转属克制玩家C',
    archetypeTag: '3 核心 + 2 灵活',
    mathTag: '伙伴攻 +170% · 裸 3.20×~4.05×',
    mathSummaryZh: '墨罗娜(+80%) + 蓝小鲨(+20%) + 红小鲨(+20%) + 召唤转属(+50%) = +170% 伙伴攻（加 5×突袭 +50%）：裸伤加算 3.20× / 转属乘算 4.05×，高于旧版「4 鲨 + 唤夜兽」（+120% → 2.70× / 3.22×）；再叠克制拐 +40% 命中弱点可达 ~6.08×~8.51×。',
    summaryZh: '核心 3 槽锁死「墨罗娜 + 蓝小鲨 + 红小鲨」(+120% 底座)；后 2 槽为灵活替补位，直接点选切换七属性召唤转属(+50%)与对应克制增伤(+40%)。',
    rotationZh: '在下方灵活位选定对应 Boss 弱点的「转属宠 + 克制拐」→ 战斗时放出转属宠即可转属增伤 +50% 并释放坐骑位 → 用毕业高伤武器倾泻火力。',
    caveatZh: '只要 5 只物种不同即可触发墨罗娜 +80%（蓝小鲨与红小鲨属不同物种）；不同版本乘区归桶存在浮动，已同时列出加算保守值与乘算上限。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'MonochromeQueen',
        roleLabel: '核心拐 · 玩家攻+80%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PLAYER_GUN_PASSIVES,
        activeSkillIds: ['Unique_MonochromeQueen_BalletJump', 'HolyBlast', 'AirBlade'],
        whyZh: '全队 5 只物种各不相同时，玩家攻击力提升 (30~80)%（不可叠加）。',
      },
      {
        speciesId: 'SharkKid',
        roleLabel: '蓝小鲨 · 玩家攻+20%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PLAYER_GUN_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '与红小鲨属不同物种，不破坏孤染公主，在队稳定叠加 +20% 玩家攻击。',
      },
      {
        speciesId: 'SharkKid_Fire',
        roleLabel: '红小鲨 · 玩家攻+20%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PLAYER_GUN_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '火属性亚种独立计算物种，再叠 +20% 玩家攻击，凑成 +120% 底座。',
      },
      {
        speciesId: 'FoxMage',
        roleLabel: '灵活转属位（7 选 1）',
        mustCondenseStar: 4,
        passiveIds: PLAYER_GUN_PASSIVES,
        activeSkillIds: ['FlameFunnel', 'HolyBlast', 'AirBlade'],
        whyZh: '召唤即可将玩家攻击转为对应属性并增伤 (30~50)%，无需骑乘。',
        flexTitle: '按 Boss 弱点切换转属',
        flexOptions: [
          { tagZh: '火', speciesId: 'FoxMage', activeSkillIds: ['FlameFunnel', 'HolyBlast', 'AirBlade'], whyZh: '召唤转为火属性，玩家攻击 +(30~50)%，适合打冰/草弱目标。' },
          { tagZh: '暗', speciesId: 'FoxMage_Dark', activeSkillIds: ['Psychokinesis', 'DarkLegion', 'AirBlade'], whyZh: '召唤转为暗属性，玩家攻击 +(30~50)%，适合打无属性目标。' },
          { tagZh: '冰', speciesId: 'IceWitch', activeSkillIds: ['IceAge', 'HolyBlast', 'AirBlade'], whyZh: '召唤转为冰属性，玩家攻击 +(30~50)%，适合打龙系目标。' },
          { tagZh: '水', speciesId: 'StuffedShark', activeSkillIds: ['SeaGush', 'WallSplash', 'AirBlade'], whyZh: '召唤转为水属性，玩家攻击 +(30~50)%，适合打火系目标。' },
          { tagZh: '雷', speciesId: 'ScorpionMan_Electric', activeSkillIds: ['RangeThunder', 'HolyBlast', 'AirBlade'], whyZh: '召唤转为雷属性，玩家攻击 +(30~50)%，适合打水系目标。' },
          { tagZh: '地', speciesId: 'Anubis', activeSkillIds: ['RockBeat', 'HolyBlast', 'AirBlade'], whyZh: '召唤转为地属性，玩家攻击 +(30~50)%，适合打雷系目标。' },
          { tagZh: '草', speciesId: 'GrassMinotaur', activeSkillIds: ['WindBurst', 'CrossWind', 'AirBlade'], whyZh: '召唤转为草属性，玩家攻击 +(30~50)%，适合打地系目标。' },
        ],
      },
      {
        speciesId: 'StuffedShark_Fire',
        roleLabel: '灵活克制/功能位',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PLAYER_GUN_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '按转属属性同步挑选克制 +40% 拐，或改带护盾保命位。',
        flexTitle: '匹配弱点克制或通用功能',
        flexOptions: [
          { tagZh: '火克', speciesId: 'StuffedShark_Fire', activeSkillIds: ['Unique_StuffedShark_HiddenWeapon', 'FlameFunnel', 'HolyBlast'], whyZh: '火属性克制增伤 (25~40)%，兼背包武器减重 (60~100)%。' },
          { tagZh: '暗克', speciesId: 'KendoFrog_Dark', activeSkillIds: ['Psychokinesis', 'DarkLegion', 'AirBlade'], whyZh: '暗属性克制增伤 (25~40)%，兼起跳机动。' },
          { tagZh: '冰克', speciesId: 'VolcanoDragon_Ice', activeSkillIds: ['Unique_VolcanoDragon_Ice_IceLaser', 'IceAge', 'AirBlade'], whyZh: '冰属性克制增伤 (25~40)%，配冰姬灵打龙系核爆。' },
          { tagZh: '水克', speciesId: 'CaptainPenguin_Black', activeSkillIds: ['SeaGush', 'WallSplash', 'AirBlade'], whyZh: '水属性克制增伤 (25~40)%，配布偶鲨打火系。' },
          { tagZh: '雷克', speciesId: 'Kirin', activeSkillIds: ['RangeThunder', 'HolyBlast', 'AirBlade'], whyZh: '雷属性克制增伤 (25~40)%，配电针妖打水系。' },
          { tagZh: '地克', speciesId: 'TentacleTurtle_Ground', activeSkillIds: ['RockBeat', 'HolyBlast', 'AirBlade'], whyZh: '地属性克制增伤 (25~40)%，兼硫磺/石炭减重 100%。' },
          { tagZh: '草克', speciesId: 'PinkRabbit_Grass', activeSkillIds: ['WindBurst', 'CrossWind', 'AirBlade'], whyZh: '草属性克制增伤 (25~40)%，兼武器台提效。' },
          { tagZh: '点燃', speciesId: 'Umihebi_Fire', activeSkillIds: ['FlameFunnel', 'HolyBlast', 'AirBlade'], whyZh: '对点燃目标伤害提升 (50~65)% 并免疫熔岩伤害。' },
          { tagZh: '护盾', speciesId: 'WhiteShieldDragon', activeSkillIds: ['Unique_WhiteShieldDragon_ShieldTackle', 'HolyBlast', 'IceAge'], whyZh: '护盾修复缩短 (30~60)% 且减伤 (65~80)%，高压容错首选。' },
        ],
      },
    ],
  },
  {
    id: 'human_monochrome_gun',
    track: 'human',
    trackLabel: '人形帕鲁',
    shortLabel: '墨罗娜双鲨枪械',
    title: '墨罗娜双鲨 · 泛用装弹射击队',
    archetypeTag: '4 核心 + 1 灵活',
    mathTag: '伙伴攻 +120% · 武器+35%/装弹+50%',
    mathSummaryZh: '墨罗娜(+80%) + 蓝小鲨(+20%) + 红小鲨(+20%) + 5×突袭(+50%) = 2.70× 面板底座，再叠白真雪雀 +50% 装弹与第 5 槽武器/护盾位（如能量武器 +35% 等效 ~3.65× 以上，不挑弱点）。',
    summaryZh: '日常刷本、不想换 Boss 对位属性时的泛用射击天花板；第 5 槽按主力武器或生存压力自由切换。',
    rotationZh: '保持 4 只核心在队拉满攻击底座与 +50% 装弹，第 5 槽按主力武器选择能量增伤、全自动末发爆发或护盾减伤。',
    caveatZh: '全队 5 槽皆为后台挂件，不用特意刷原生技能表；若偶尔拉出来打两下，统一吃「光击阵 + 流火 + 真空刃」果实即可。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'MonochromeQueen',
        roleLabel: '核心拐 · 玩家攻+80%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PLAYER_GUN_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '全队 5 只物种各不相同时，玩家攻击力提升 (30~80)%（不可叠加）。',
      },
      {
        speciesId: 'SharkKid',
        roleLabel: '蓝小鲨 · 玩家攻+20%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PLAYER_GUN_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '在队即叠加 +20% 玩家攻击 + 4 槽玩家向词条。',
      },
      {
        speciesId: 'SharkKid_Fire',
        roleLabel: '红小鲨 · 玩家攻+20%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PLAYER_GUN_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '火属性亚种独立计算物种，再叠 +20% 玩家攻击。',
      },
      {
        speciesId: 'SnowPeafowl',
        roleLabel: '换弹拐 · 装弹+50%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PLAYER_GUN_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '在队即令玩家武器重新装弹速度提升 (20~50)%（不可叠加）。',
      },
      {
        speciesId: 'WhiteAlienDragon',
        roleLabel: '灵活武器/生存位',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PLAYER_GUN_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '根据手中主力枪械与副本高压程度自由切换。',
        flexTitle: '按武器或生存需求切换',
        flexOptions: [
          { tagZh: '能量+35%', speciesId: 'WhiteAlienDragon', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '玩家使用能量武器时伤害提升 (10~35)%（不可叠加）。' },
          { tagZh: '末发+160%', speciesId: 'DarkAlien', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '全自动武器弹匣最后一发伤害提升 (100~160)%（不可叠加）。' },
          { tagZh: '护盾80%', speciesId: 'WhiteShieldDragon', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '护盾等待缩短 (30~60)% 且减伤 (65~80)%，站桩最稳。' },
          { tagZh: '半血+50%', speciesId: 'ClownRabbit', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '玩家生命低于 50% 时引爆冲击波且玩家攻 +(30~50)%。' },
          { tagZh: '滑翔', speciesId: 'Eagle', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '高速滑翔且右手可在滑翔期间持枪射击。' },
        ],
      },
    ],
  },

  // ==================== 二、帕鲁体系（彻底舍弃玩家本体输出，纯帕鲁伤害与防暴毙辅助） ====================
  {
    id: 'pal_legend_deer_shield',
    track: 'pal',
    trackLabel: '帕鲁体系',
    shortLabel: '觉醒默世鹿',
    title: '默世鹿 · 1.1 圣盾光之雨 / 启示录轮椅队',
    archetypeTag: '4 核心 + 1 灵活',
    mathTag: '无敌盾贴脸 · 光之雨+启示录多段',
    mathSummaryZh: '默世鹿骑乘「庇佑圣盾」可抵御一切攻击，瞬移贴脸灌满「光之雨 (P800) + 启示录 (P400 多段暗龙卷) + 缠根牢狱/沙尘暴」；在【霸】枯星龙战中更可用竞技场终端双批 15 只默世鹿收放刷 CD 狂轰。',
    summaryZh: '高难/【霸】枯星龙与巨型团本容错率最高的 1.1 顶流体系：随身打高难无脑稳，量产 15~30 只更是终端轮换军团的核心答案。',
    rotationZh: '持泰拉棱镜/枪械叠满波鲁杰克斯 30 层 + 毒箭触发吓丝妮 -80% 敌攻 → 骑默世鹿开无敌盾贴脸放光之雨 + 启示录 + 缠根牢狱 → 躲完全屏轰炸继续循环。',
    caveatZh: '手操收球竞速可把金刚之躯换双刃圣剑；若量产去打【极】石板或【霸】终端 15 帕站桩，务必用「金刚之躯+鬼神+不死之身+救世主」防被高倍 AOE 秒清。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'LegendDeer',
        roleLabel: '核心主C · 无敌盾光之雨',
        mustCondenseStar: 4,
        passiveIds: ['Deffence_up3', 'PAL_ALLAttack_up3', 'MutationPal_Immortal', 'Salvation'],
        activeSkillIds: ['Unique_LegendDeer_WarpPillarBurst', 'Apocalypse', 'RootLance'],
        whyZh: '骑乘庇佑圣盾抵御一切攻击 + 3 段跳；光之雨搭「启示录（玩家常称默示录）+ 缠根牢狱/沙尘暴」打大体型 Boss 全段吃满。',
      },
      {
        speciesId: 'ThunderDragonMan',
        roleLabel: '叠层工具人 · 攻防+150%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '配合泰拉棱镜或步枪点射自动叠满 30 层，最高提供 +150% 并肩帕鲁攻防。',
      },
      {
        speciesId: 'WhiteShieldDragon',
        roleLabel: '护盾工具人 · 减伤80%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '护盾修复 -60% 且减伤 80%，防下马换宠或吃余波暴毙清空 30 层。',
      },
      {
        speciesId: 'OniGhostGirl',
        roleLabel: '减攻真神 · 敌攻-80%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '配合毒箭令中毒 Boss 攻击暴降 80%，大幅降低高难与【霸】本翻车率。',
      },
      {
        speciesId: 'SleeveRabbit',
        roleLabel: '灵活减CD/复活/狂暴位',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '默认带兔绣袖加快技能节奏；高压开荒可一键切换达鼠泥濒死 60% 复活兜底。',
        flexTitle: '减CD / 复活 / 狂暴 / 无属攻',
        flexOptions: [
          { tagZh: 'CD-50%', speciesId: 'SleeveRabbit', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '缩短伙伴技能冷却 (10~50)%（不可叠加），提升无敌盾与爆发频率。' },
          { tagZh: '复活60%', speciesId: 'LeafMomonga', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '起搏鼠鼠在队时濒死自动以 30~60% 血复活，极高容错兜底。' },
          { tagZh: '帕攻+80%', speciesId: 'WhiteDeer_Dark', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '令并肩帕鲁攻击 +(40~80)%（不可叠加），配合不死之身打竞速上限。' },
          { tagZh: '无属+30%', speciesId: 'WoolFox', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '无条件令无属性光之雨/神光尽灭攻击力提升 +(15~30)%。' },
        ],
      },
    ],
  },
  {
    id: 'pal_dual_worldtree_dragon',
    track: 'pal',
    trackLabel: '帕鲁体系',
    shortLabel: '双枯星龙轮切',
    title: '双枯星龙 · 1.1 恒稳态骑乘免伤轮切队',
    archetypeTag: '4 核心 + 1 灵活',
    mathTag: '200三维天花板 · 骑乘免疫非即死',
    mathSummaryZh: '枯星龙拥有全游最高 200/200/200 三维、无元素弱点，且专属词条「恒稳态」赋予帕鲁自然回血 +1000% 与骑乘期间除即死外免疫敌人伤害；双只轮切无缝倾泻「耀变喷流 + 簇射星雨 + 启示录」彻底消灭大招真空期。',
    summaryZh: '通关普通枯星龙并孵化两只满魂成品后的大后期终极压制队，兼顾空中极高机动、无视异常状态与几乎不死的骑乘手感。',
    rotationZh: '泰拉棱镜/枪械叠满波鲁杰克斯 30 层 → 骑一号枯星龙放耀变喷流/启示录/大爆炸 → 秒切二号枯星龙继续融一体爆发，全程保持骑乘恒稳态免伤。',
    caveatZh: '枯星龙不可常规配种孵化（双枯星龙会出盾甲龙），需通过世界树主线/复生渠道入手并用手术台/遗物补齐词条；务必要保留专属词条「恒稳态」。',
    requireUniqueSpecies: false,
    members: [
      {
        speciesId: 'WorldTreeDragon',
        roleLabel: '主骑主C · 恒稳态一号',
        mustCondenseStar: 4,
        passiveIds: ['WorldTreeDragon', 'PAL_ALLAttack_up3', 'Deffence_up3', 'CoolTimeReduction_Up_1'],
        activeSkillIds: ['Unique_WorldTreeDragon_PaldiumCannon', 'Unique_WorldTreeDragon_PaldiumRain', 'Apocalypse'],
        whyZh: '200 三维 + 恒稳态自回 +1000% 与骑乘免伤；专属耀变喷流/簇射星雨配启示录打大体型极猛。',
      },
      {
        speciesId: 'WorldTreeDragon',
        roleLabel: '轮换主C · 恒稳态二号',
        mustCondenseStar: 4,
        passiveIds: ['WorldTreeDragon', 'PAL_ALLAttack_up3', 'MutationPal_Immortal', 'CoolTimeReduction_Up_1'],
        activeSkillIds: ['Unique_WorldTreeDragon_PaldiumCannon', 'HolyBlast', 'SandTwister'],
        whyZh: '一号位进 CD 立刻秒切二号位无缝续爆发；暂缺第二只可先点下方切换觉醒默世鹿过渡。',
        flexTitle: '双枯星龙 ↔ 默世鹿过渡',
        flexOptions: [
          { tagZh: '枯星龙#2', speciesId: 'WorldTreeDragon', activeSkillIds: ['Unique_WorldTreeDragon_PaldiumCannon', 'HolyBlast', 'SandTwister'], whyZh: '两只满魂枯星龙无缝交替爆发，大后期纯面板天花板。', passiveIds: ['WorldTreeDragon', 'PAL_ALLAttack_up3', 'MutationPal_Immortal', 'CoolTimeReduction_Up_1'] },
          { tagZh: '默世鹿过渡', speciesId: 'LegendDeer', activeSkillIds: ['Unique_LegendDeer_WarpPillarBurst', 'Apocalypse', 'RootLance'], whyZh: '仅有 1 只枯星龙时用觉醒默世鹿补二号主C，双无敌骑乘无缝交替。', passiveIds: ['Deffence_up3', 'PAL_ALLAttack_up3', 'MutationPal_Immortal', 'Salvation'] },
        ],
      },
      {
        speciesId: 'ThunderDragonMan',
        roleLabel: '叠层工具人 · 攻防+150%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '子弹/泰拉棱镜叠满 30 层放大双龙 200 面板基础攻击，收益极夸张。',
      },
      {
        speciesId: 'WhiteShieldDragon',
        roleLabel: '护盾工具人 · 减伤80%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '切龙落地空档靠 80% 护盾减伤稳住 30 层不断。',
      },
      {
        speciesId: 'OniGhostGirl',
        roleLabel: '灵活减攻/复活/狂暴位',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '高难/【霸】本带吓丝妮压低 Boss 伤害，也可切达鼠泥防即死或织夜鹿提上限。',
        flexTitle: '敌攻-80% / 复活 / 狂暴',
        flexOptions: [
          { tagZh: '敌攻-80%', speciesId: 'OniGhostGirl', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '配毒箭令中毒目标攻击直降 80%，兼顾保护自身与竞技场终端军团。' },
          { tagZh: '复活60%', speciesId: 'LeafMomonga', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '濒死自动以 60% 血复活，防止失误吃即死/破盾技能直接重打。' },
          { tagZh: '帕攻+80%', speciesId: 'WhiteDeer_Dark', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '恒稳态 +1000% 自回完全无视织夜鹿扣血副作用，纯白嫖 +80% 帕鲁攻！' },
        ],
      },
    ],
  },
  {
    id: 'pal_frostallion_ice',
    track: 'pal',
    trackLabel: '帕鲁体系',
    shortLabel: '唤冬兽冰域多段',
    title: '唤冬兽 · 大范围冰域多段与高频冻结队',
    archetypeTag: '4 核心 + 1 灵活',
    mathTag: '冰域大覆盖多段 · 冰攻+30%/克+40%/强冻',
    mathSummaryZh: '唤冬兽 140/140/120 三维配「冰极冻域 (P700 超大范围穿刺) + 冰晶之翼 (P700 可闪避断后摇) + 极寒双星 (P700 双段追踪)」对大体型 Boss 多段覆盖极猛；1.1「冰天马」还为骑乘攻击转冰 +40% 且每段附加 2~6 点冻结值，叠吹雪狐(+30%) + 川霜龙(+40%冰克) + 波鲁杰克斯(+150%) 控杀一体。',
    summaryZh: '对龙系（空涡龙 / 杰诺多兰 / 苍璃 / 阿克塞尔）与超大体型 Boss 表现亮眼的 1.1 冰系顶配体系，兼顾群伤清场、多段破血与高频冻结打断。',
    rotationZh: '骑唤冬兽用散弹/泰拉棱镜等高频多段武器同步叠波鲁杰克斯 30 层与冻结异常值 → 触发冻结打断 Boss 动作瞬间灌满「冰极冻域 + 冰晶之翼 + 极寒双星 / 启示录」多段伤害。',
    caveatZh: '唤冬兽只能双唤冬兽自交继承词条（或借手术台/遗物补打）；打高难非龙系大体型 Boss 时可把「极寒双星」替换为「启示录 / 光击阵」进一步拉满多段覆盖。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'IceHorse',
        roleLabel: '核心主C · 冰域多段/强冻',
        mustCondenseStar: 4,
        passiveIds: ['Deffence_up3', 'PAL_ALLAttack_up3', 'Legend', 'CoolTimeReduction_Up_1'],
        activeSkillIds: ['IceAge', 'Unique_IceHorse_IceBladeAttack', 'DoubleIcicleThrow'],
        whyZh: '冰极冻域+冰晶之翼+极寒双星覆盖面极大、打大型 Boss 多段伤害夸张；骑乘冰天马附玩家转冰 +40% 与逐次 2~6 点冻结值（兼据点冷却 Lv.7）。',
      },
      {
        speciesId: 'IceFox',
        roleLabel: '光环工具人 · 冰攻+30%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '在队即令冰属性帕鲁攻击力提升 (15~30)%（不可叠加），无弱点限制全覆盖。',
      },
      {
        speciesId: 'VolcanoDragon_Ice',
        roleLabel: '冰克乘区 · 冰克+40%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: ['IceAge', 'HolyBlast', 'AirBlade'],
        whyZh: '人宠以冰属性攻击克制属性（龙系）时伤害再提升 (25~40)%（不可叠加）。',
      },
      {
        speciesId: 'ThunderDragonMan',
        roleLabel: '叠层工具人 · 攻防+150%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '骑乘唤冬兽射击/开泰拉棱镜时自动叠满 30 层，放大冰域多段爆发与身板硬度。',
      },
      {
        speciesId: 'WhiteShieldDragon',
        roleLabel: '灵活护盾/永冻/副C位',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '默认带艾基鲁迦稳盾防清层；也可按需换冰峰陶洛斯打浸湿必冻，或霜牙王补冰系副C。',
        flexTitle: '护盾稳 / 浸湿必冻 / 冰副C / 狂暴',
        flexOptions: [
          { tagZh: '护盾80%', speciesId: 'WhiteShieldDragon', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '护盾减伤 (65~80)%，稳住骑乘对轰与波鲁杰克斯 30 层。' },
          { tagZh: '浸湿必冻', speciesId: 'GrassMinotaur_Ice', activeSkillIds: ['IceAge', 'SeaGush', 'AirBlade'], whyZh: '在队时玩家攻击浸湿敌人一击直接冻结，配合水技能/水球无限打断控制！' },
          { tagZh: '霜牙王副C', speciesId: 'SnowTigerBeastMan', activeSkillIds: ['IceAge', 'Apocalypse', 'HolyBlast'], whyZh: '唤冬兽大招进 CD 时轮换上场继续灌冰极冻域与启示录多段。', passiveIds: ['Deffence_up3', 'PAL_ALLAttack_up3', 'Legend', 'MutationPal_Immortal'] },
          { tagZh: '帕攻+80%', speciesId: 'WhiteDeer_Dark', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '竞速向再叠 +80% 并肩帕鲁攻击，配合冰系多段爆发秒龙系。' },
        ],
      },
    ],
  },
  {
    id: 'pal_wing_golem_fire',
    track: 'pal',
    trackLabel: '帕鲁体系',
    shortLabel: '丹烽铁血火队',
    title: '丹烽 · 最省心铁血单刷火队',
    archetypeTag: '4 核心 + 1 灵活',
    mathTag: '自拐 +210% 攻防 · 30层 +150%',
    mathSummaryZh: '丹烽「铁血卫士模式」自身攻防 +210%(×3.10) + 波鲁杰克斯 30 层 +150% 攻防(×2.50) + 织夜鹿 +80% 帕鲁攻 + 火灵儿 +30% 火攻，配「回旋炎锯 + 光击阵 + 流火」杜绝地狱火延迟空技。',
    summaryZh: '高难塔主、石板团本与日常单刷最省心的毕业帕鲁队：默认第 5 槽带艾基鲁迦防玩家暴毙，竞速可一键切换腾炎龙/粉粉布偶鲨。',
    rotationZh: '开场用泰拉棱镜或高频武器轻点射叠满波鲁杰克斯 30 层 → 放出丹烽开启「铁血卫士模式」，用「回旋炎锯 + 光击阵 + 流火」无僵直循环。',
    caveatZh: '四名辅助位全走纯防御与护玩家词条（零玩家攻击/装填词条）；遇火抗 Boss 可把丹烽的副槽果实临时换成对应克制果实。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'WingGolem_Fire',
        roleLabel: '唯一主C · +210%攻防',
        mustCondenseStar: 4,
        passiveIds: ['PAL_ALLAttack_up3', 'Deffence_up3', 'MutationPal_Immortal', 'CoolTimeReduction_Up_1'],
        activeSkillIds: ['Unique_WingGolem_Fire_FlameCutter', 'HolyBlast', 'FlameFunnel'],
        whyZh: '开启伙伴技自身攻防 +210%；回旋炎锯搭脱手流火与 T0 光击阵，实战完爆原生慢技地狱火。',
      },
      {
        speciesId: 'ThunderDragonMan',
        roleLabel: '叠层工具人 · 攻防+150%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '子弹命中敌人叠满 30 层，最高提供 +150% 并肩帕鲁攻防。',
      },
      {
        speciesId: 'WhiteDeer_Dark',
        roleLabel: '狂暴工具人 · 帕攻+80%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '令并肩作战帕鲁攻击力提升 (40~80)%（不可叠加），副作用靠丹烽不死之身稳压。',
      },
      {
        speciesId: 'Kelpie_Fire',
        roleLabel: '光环工具人 · 火攻+30%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '在队即令火属性帕鲁攻击力提升 (15~30)%（不可叠加），无弱点限制全覆盖。',
      },
      {
        speciesId: 'WhiteShieldDragon',
        roleLabel: '灵活生存/竞速位',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '日常单刷优先保命防清层，追求竞速直接切换火系乘区拐。',
        flexTitle: '省心保命 ↔ 极限竞速',
        flexOptions: [
          { tagZh: '护盾稳', speciesId: 'WhiteShieldDragon', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '护盾修复等待缩短 (30~60)% 且减伤 (65~80)%，防止玩家暴毙清空 30 层 Buff。' },
          { tagZh: '点燃+65%', speciesId: 'Umihebi_Fire', activeSkillIds: ['FlameFunnel', 'HolyBlast', 'AirBlade'], whyZh: '对点燃状态目标伤害提升 (50~65)% 并免疫熔岩，上限爆发更高。' },
          { tagZh: '火克+40%', speciesId: 'StuffedShark_Fire', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '打冰/草弱点 Boss 时火属性克制增伤 (25~40)%，兼武器减重。' },
        ],
      },
    ],
  },
  {
    id: 'pal_dark_burst',
    track: 'pal',
    trackLabel: '帕鲁体系',
    shortLabel: '毒爆贝菈露洁',
    title: '贝菈露洁 · 1.1 毒流减攻核爆队',
    archetypeTag: '4 核心 + 1 灵活',
    mathTag: '毒伤+65% · 敌攻-80% · 伙伴CD-50%',
    mathSummaryZh: '实机终局团本/枯星龙王牌体系：玩家用毒箭/夜蔓爵挂毒后，蛊刺妖(+65%毒伤) + 吓丝妮(令中毒 Boss 攻击 -80%!) + 波鲁杰克斯(30层+150%攻防) + 灵活位兔绣袖(伙伴技冷却 -50%，高频连发 2.5 倍「噩梦绽放」)。',
    summaryZh: '攻守一体的 1.1 终局暗系真神队：吓丝妮让中毒 Boss 伤害直降 80% 彻底解决高难暴毙痛点，同时靠兔绣袖翻倍「噩梦绽放」释放频率。',
    rotationZh: '开场用毒箭三连弓给 Boss 挂毒 + 泰拉棱镜/无人机点射叠满波鲁杰克斯 30 层 → 放贝菈露洁连发「噩梦绽放 + 光击阵 + 念动引力」（约 15s 主动收放防 AI 卡住）。',
    caveatZh: '四名辅助位均不带玩家攻击/装填词条；若目标免疫中毒，可将蛊刺妖/吓丝妮切为织夜鹿(+80%帕攻)+艾基鲁迦(护盾)或极道蛙(+40%暗克)。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'NightLady_Dark',
        roleLabel: '唯一主C · 2.5倍大招',
        mustCondenseStar: 4,
        passiveIds: ['PAL_ALLAttack_up3', 'Witch', 'MutationPal_Immortal', 'CoolTimeReduction_Up_1'],
        activeSkillIds: ['Unique_NightLady_WarpBeam', 'HolyBlast', 'Psychokinesis'],
        whyZh: '150 攻配 2.5 倍「噩梦绽放」，副槽吃果实光击阵 + 念动引力，完美吃满兔绣袖 -50% 伙伴技冷却。',
      },
      {
        speciesId: 'ThunderDragonMan',
        roleLabel: '叠层工具人 · 攻防+150%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '子弹/无人机命中叠满 30 层，最高提供 +150% 并肩帕鲁攻防。',
      },
      {
        speciesId: 'ScorpionMan',
        roleLabel: '毒伤乘区 · 中毒+65%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '在队即令全队对中毒状态敌人伤害提升 (50~65)%（不可叠加），与吓丝妮组成毒流双核。',
      },
      {
        speciesId: 'OniGhostGirl',
        roleLabel: '减伤真神 · 敌攻-80%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '攻击中毒状态敌人时令其攻击力直降 (40~80)%（不可叠加），高难「霸」首领防秒杀神技。',
      },
      {
        speciesId: 'SleeveRabbit',
        roleLabel: '灵活减CD/狂暴/护盾位',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '默认带兔绣袖直接把贝菈露洁大招冷却砍半，按需可切织夜鹿/艾基鲁迦/啼卡尔。',
        flexTitle: '减CD / 狂暴 / 护盾 / 暗攻',
        flexOptions: [
          { tagZh: 'CD-50%', speciesId: 'SleeveRabbit', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '缩短其他队伍帕鲁伙伴技能冷却时间 (10~50)%（不可叠加），大幅提升噩梦绽放频率。' },
          { tagZh: '帕攻+80%', speciesId: 'WhiteDeer_Dark', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '令并肩帕鲁攻击 +(40~80)%（不可叠加），极限竞速用。' },
          { tagZh: '护盾80%', speciesId: 'WhiteShieldDragon', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '护盾减伤 (65~80)%，防止玩家暴毙清零 30 层。' },
          { tagZh: '暗攻+30%', speciesId: 'WizardOwl', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '无条件令暗属性帕鲁攻击力提升 (15~30)%（不可叠加）。' },
        ],
      },
    ],
  },
  {
    id: 'pal_dragon_blue_sky',
    track: 'pal',
    trackLabel: '帕鲁体系',
    shortLabel: '霄龙多龙队',
    title: '霄龙多龙核爆队',
    archetypeTag: '4 核心 + 1 灵活',
    mathTag: '4 龙叠攻 +32% · 龙伤+40%',
    mathSummaryZh: '全队 5 只全龙属性：霄龙吃 4 龙队友 +32% 攻、灵曦龙吃 4 龙队友 +24% 攻速，叠天羽龙(+30% 龙攻) 与波鲁杰克斯(+150% 攻防)，配「专属 + 光击阵 + 真空刃」全程无缝倾泻。',
    summaryZh: '舍弃玩家本体输出，依靠龙系主/副 C 在冷却期无缝轮换爆发，兼具空战机动与群伤清场。',
    rotationZh: '玩家高频轻点射叠满波鲁杰克斯 30 层 → 霄龙放天变之涡/光击阵/真空刃 → 真空期切灵曦龙或第 5 槽龙副 C 持续输出。',
    caveatZh: '第 5 槽只要仍是龙属性即可保住满层 +32% 攻击与 +24% 攻速；打特定弱点 Boss 可吃果实换冰极冻域/念动引力。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'BlueSkyDragon',
        roleLabel: '核心主C · 叠龙攻',
        mustCondenseStar: 4,
        passiveIds: ['PAL_ALLAttack_up3', 'Invader', 'MutationPal_Immortal', 'CoolTimeReduction_Up_1'],
        activeSkillIds: ['Unique_BlueSkyDragon_DrainStorm', 'HolyBlast', 'AirBlade'],
        whyZh: '4 只龙队友满星常驻 +32% 攻击；天变之涡搭光击阵爆发、真空刃 8s 填真空期。',
      },
      {
        speciesId: 'GhostDragon',
        roleLabel: '轮换副C · 龙暗空骑',
        mustCondenseStar: 4,
        passiveIds: ['PAL_ALLAttack_up3', 'Invader', 'MutationPal_Immortal', 'CoolTimeReduction_Up_1'],
        activeSkillIds: ['Unique_GhostDragon_PhosphorousBeam', 'BeamSlicer', 'AirBlade'],
        whyZh: '吃满 4 只龙队友 +24% 攻速；切割龙息 + 真空刃无缝轮换。',
      },
      {
        speciesId: 'SkyDragon',
        roleLabel: '光环工具人 · 龙攻+30%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '在队即令龙属性帕鲁攻击力提升 (15~30)%（不可叠加），词条纯保命防暴毙。',
      },
      {
        speciesId: 'ThunderDragonMan',
        roleLabel: '叠层工具人 · 攻防+150%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '子弹命中敌人时并肩帕鲁攻防 +(1~5)%，最多 30 层（满星 +150%）。',
      },
      {
        speciesId: 'KingBahamut_Dragon',
        roleLabel: '灵活龙副C/保命位',
        mustCondenseStar: 4,
        passiveIds: ['PAL_ALLAttack_up3', 'EternalFlame', 'MutationPal_Immortal', 'CoolTimeReduction_Up_1'],
        activeSkillIds: ['Unique_KingBahamut_AirCrash', 'FlameFunnel', 'HolyBlast'],
        whyZh: '维持全队 5 龙满层的同时，按需在爆发副C、护盾与空骑间切换。',
        flexTitle: '保持龙属性即可切换',
        flexOptions: [
          { tagZh: '龙克+40%', speciesId: 'KingBahamut_Dragon', activeSkillIds: ['Unique_KingBahamut_AirCrash', 'FlameFunnel', 'HolyBlast'], whyZh: '150 高攻面板且龙属性克制增伤 (25~40)%，打暗系首选。', passiveIds: ['PAL_ALLAttack_up3', 'EternalFlame', 'MutationPal_Immortal', 'CoolTimeReduction_Up_1'] },
          { tagZh: '护盾稳', speciesId: 'WhiteShieldDragon', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '自身仍是龙属性不掉霄龙层数，同时给玩家 80% 护盾减伤！', passiveIds: PAL_SUPPORT_DEF_PASSIVES },
          { tagZh: '极速空骑', speciesId: 'JetDragon', activeSkillIds: ['Unique_JetDragon_JumpBeam', 'HolyBlast', 'AirBlade'], whyZh: '兼顾跑图与光束彗星补伤害，不掉龙队层数。', passiveIds: ['WorldTree_MoveSpeed', 'MoveSpeed_up_3', 'Legend', 'Stamina_Up_3'] },
        ],
      },
    ],
  },
  {
    id: 'pal_dual_centaur',
    track: 'pal',
    trackLabel: '帕鲁体系',
    shortLabel: '暗圣双骑队',
    title: '暗圣双骑 · 纯帕鲁齐射队',
    archetypeTag: '4 核心 + 1 灵活',
    mathTag: '双枪连召 · 3重帕鲁乘区',
    mathSummaryZh: '混沌骑士(145攻)与圣光骑士(145防)双向召唤双枪齐射，叠加织夜鹿(+80% 帕鲁攻)与波鲁杰克斯(+150% 攻防)，副槽通过果实统一补「光击阵 + 启示录 / 冰极冻域」；量产 15 只满星混沌骑士也是【霸】本终端军团常客。',
    summaryZh: '纯帕鲁向骑战联动队（不混墨罗娜），通过双向召唤机制在同一轮输出窗口打出双倍神兽协同爆发。',
    rotationZh: '轻点射保持波鲁杰克斯 30 层 → 骑混沌骑士放「双枪一闪」召圣光骑士齐射 → 秒切圣光骑士放「闪枪冲锋」召混沌骑士再齐射。',
    caveatZh: '两位主骑务必携带「不死之身」吸血稳扛织夜鹿持续扣血；非专属技能优先用果实打光击阵与 8s 真空刃。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'BlackCentaur',
        roleLabel: '主骑主C · 召圣光',
        mustCondenseStar: 4,
        passiveIds: ['PAL_ALLAttack_up3', 'Legend', 'MutationPal_Immortal', 'CoolTimeReduction_Up_1'],
        activeSkillIds: ['Unique_BlackCentaur_TwoSpearRushes', 'HolyBlast', 'AirBlade'],
        whyZh: '145 高攻且支持 2 段跳；双枪一闪召唤圣光骑士齐射，配光击阵 + 真空刃打爆发循环。',
      },
      {
        speciesId: 'SaintCentaur',
        roleLabel: '联动主C · 召混沌',
        mustCondenseStar: 4,
        passiveIds: ['PAL_ALLAttack_up3', 'Legend', 'MutationPal_Immortal', 'CoolTimeReduction_Up_1'],
        activeSkillIds: ['Unique_SaintCentaur_OneSpearRushes', 'HolyBlast', 'IceAge'],
        whyZh: '145 高防且支持 3 段跳；闪枪冲锋召唤混沌骑士齐射，配光击阵 + 冰极冻域。',
      },
      {
        speciesId: 'WhiteDeer_Dark',
        roleLabel: '狂暴工具人 · 帕攻+80%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '并肩作战帕鲁生命逐渐减少，但攻击力提升 (40~80)%（不可叠加）。',
      },
      {
        speciesId: 'ThunderDragonMan',
        roleLabel: '叠层工具人 · 攻防+150%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '高频射击叠满 30 层，让双骑联手齐射吃到最高 +150% 攻防。',
      },
      {
        speciesId: 'WizardOwl',
        roleLabel: '灵活光环/护盾位',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '根据侧重暗枪、无属枪还是求稳护盾自由切换。',
        flexTitle: '暗攻 / 无属攻 / 护盾',
        flexOptions: [
          { tagZh: '暗攻+30%', speciesId: 'WizardOwl', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '无条件为混沌骑士的暗属性双枪爆发提供 +(15~30)% 攻击。' },
          { tagZh: '无属+30%', speciesId: 'WoolFox', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '无条件为圣光骑士的无属性闪枪冲锋提供 +(15~30)% 攻击。' },
          { tagZh: '护盾稳', speciesId: 'WhiteShieldDragon', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '护盾减伤 (65~80)%，防止切骑时失误暴毙清空 30 层。' },
        ],
      },
    ],
  },

  // ==================== 三、【霸】终局竞技场随身保命/机制队（配合终端 15 帕轮换军团） ====================
  {
    id: 'arena_supreme_survival',
    track: 'arena_survive',
    trackLabel: '【霸】保命队',
    shortLabel: '双【霸】终端保命',
    title: '双【霸】竞技场 · 随身 5 帕防暴毙与机制队',
    archetypeTag: '3 保命核心 + 2 战场灵活',
    mathTag: '护盾减伤80% · 濒死复活60% · 终端15帕主C',
    mathSummaryZh: '【霸】奥沧鲸(单人 4,865 万) 与 【霸】枯星龙(单人 6,433 万 / 55% 减伤) 竞技场均内置帕鲁终端：真正打满 10 分钟 DPS 的是箱内 2 批 15 帕轮换军团与 30 秒破盾队，随身 5 帕只追求「人物绝对不死 + 躲海啸 + 安全操作终端换队」。',
    summaryZh: '专为 1.1 双【霸】竞技场打造的随身保命底座：艾基鲁迦 80% 护盾 + 达鼠泥濒死 60% 复活 + 骑乘免伤盾，后 2 槽按打【霸】奥沧鲸（海啸升空）还是【霸】枯星龙（恒稳态/敌攻-80%）一键切换。',
    rotationZh: '开场在竞技场帕鲁终端放出第 1 批 15 帕军团（全员吃启示录/沙尘暴/缠根牢狱/光之雨）→ 人物骑默世鹿/枯星龙或靠冰缚灵滑翔升空躲大招 → 军团进 CD/残血或枯星龙开 30 秒属性盾时，立刻回终端批量换上第 2 批或破盾队。',
    caveatZh: '达鼠泥「起搏鼠鼠」濒死自动复活 30~60% 血，务必满 4★ 浓缩；2~4 人开黑打双【霸】血量仅涨 +5%~+15%，带好这套保命随身队联机极稳！',
    requireUniqueSpecies: false,
    members: [
      {
        speciesId: 'WhiteShieldDragon',
        roleLabel: '保命底座 · 护盾减伤80%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '护盾修复等待 -60% 且护盾承伤 -80%，下马打开竞技场终端批量换队时顶住流弹不暴毙。',
      },
      {
        speciesId: 'LeafMomonga',
        roleLabel: '起搏核心 · 濒死复活60%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '在队时玩家濒死自动触发「起搏鼠鼠」以最大血量 (30~60)% 复活，防止 10 分钟持久战功亏一篑。',
      },
      {
        speciesId: 'LegendDeer',
        roleLabel: '免伤主骑 · 庇佑圣盾',
        mustCondenseStar: 4,
        passiveIds: ['Deffence_up3', 'PAL_ALLAttack_up3', 'MutationPal_Immortal', 'Salvation'],
        activeSkillIds: ['Unique_LegendDeer_WarpPillarBurst', 'Apocalypse', 'RootLance'],
        whyZh: '骑乘生成护盾抵御一切攻击 + 3 段跳；也可点下方切枯星龙（恒稳态骑乘免疫非即死伤害）。',
        flexTitle: '默世鹿无敌盾 ↔ 枯星龙恒稳态',
        flexOptions: [
          { tagZh: '默世鹿盾', speciesId: 'LegendDeer', activeSkillIds: ['Unique_LegendDeer_WarpPillarBurst', 'Apocalypse', 'RootLance'], whyZh: '庇佑圣盾抵御一切攻击并兼顾贴脸光之雨+启示录补输出。', passiveIds: ['Deffence_up3', 'PAL_ALLAttack_up3', 'MutationPal_Immortal', 'Salvation'] },
          { tagZh: '枯星龙免伤', speciesId: 'WorldTreeDragon', activeSkillIds: ['Unique_WorldTreeDragon_PaldiumCannon', 'Apocalypse', 'HolyBlast'], whyZh: '专属「恒稳态」骑乘期间除即死外免疫伤害 + 空中飞行，躲全屏技极稳。', passiveIds: ['WorldTreeDragon', 'Deffence_up3', 'PAL_ALLAttack_up3', 'CoolTimeReduction_Up_1'] },
        ],
      },
      {
        speciesId: 'WindChimes_Ice',
        roleLabel: '灵活机动位 · 海啸/空骑',
        mustCondenseStar: 2,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '打【霸】奥沧鲸默认带冰缚灵滑翔升空越过 5 波海啸；打【霸】枯星龙可切空骑/双骑。',
        flexTitle: '奥沧鲸海啸 ↔ 枯星龙机动',
        flexOptions: [
          { tagZh: '海啸升空', speciesId: 'WindChimes_Ice', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '寒空秋千让滑翔伞持续缓缓上升，吃上升气流轻松越过【霸】奥沧鲸海啸。', mustCondenseStar: 2 },
          { tagZh: '雷空骑', speciesId: 'HadesBird_Electric', activeSkillIds: ['RangeThunder', 'Apocalypse', 'HolyBlast'], whyZh: '高速飞行穿梭终端换队，同时空中补雷系输出。', mustCondenseStar: 4, passiveIds: ['WorldTree_MoveSpeed', 'Legend', 'Deffence_up3', 'MutationPal_Immortal'] },
          { tagZh: '极速空骑', speciesId: 'JetDragon', activeSkillIds: ['Unique_JetDragon_JumpBeam', 'HolyBlast', 'AirBlade'], whyZh: '全图最快空骑，第一时间拉回竞技场终端切换 30 秒属性破盾队。', mustCondenseStar: 4, passiveIds: ['WorldTree_MoveSpeed', 'MoveSpeed_up_3', 'Legend', 'Stamina_Up_3'] },
        ],
      },
      {
        speciesId: 'OniGhostGirl',
        roleLabel: '灵活机制位 · 减攻/二复活',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '配毒箭降 Boss 伤害保护终端 15 帕军团，或带第二只达鼠泥/唤冬兽补控场。',
        flexTitle: '敌攻-80% / 双复活 / 冰控',
        flexOptions: [
          { tagZh: '敌攻-80%', speciesId: 'OniGhostGirl', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '给【霸】Boss 挂毒后令其攻击大幅下降，显著延长终端 15 帕站场时间。' },
          { tagZh: '双起搏鼠', speciesId: 'LeafMomonga', activeSkillIds: UTILITY_BACKLINE_SKILLS, whyZh: '极限容错双复活兜底，容许两次失误倒地照常打完 10 分钟。' },
          { tagZh: '冰域补控', speciesId: 'IceHorse', activeSkillIds: ['IceAge', 'Unique_IceHorse_IceBladeAttack', 'Apocalypse'], whyZh: '补大范围冰域多段覆盖与骑乘冻结打断。', passiveIds: ['Deffence_up3', 'PAL_ALLAttack_up3', 'Legend', 'CoolTimeReduction_Up_1'] },
        ],
      },
    ],
  },
];
