import type { PalElementType } from '@/contracts/game-data';
import type { WorkbenchTab } from '@/views/OverviewView.vue';
import type { EndgameDifficultyKey } from './endgame-bosses';

export type GuideChapterId = 'roadmap' | 'resource_plan' | 'breeding_pipeline' | 'combat_matrix' | 'base_books' | 'reference_tables';
export type GuideEra = 'pre_world_tree' | 'post_world_tree';
export type PalInvestmentTier = 'catch_use' | 'breed_early' | 'condense_4' | 'breed_4_passives';

export interface GuideIconChip {
  labelZh: string;
  iconPath: string;
}

export interface GuideActionStep {
  stepNo: string;
  iconPath: string;
  titleZh: string;
  cueZh: string;
  jumpTab?: WorkbenchTab;
  jumpSubTab?: string;
  jumpLabel?: string;
}

export interface GuideBossPalChip {
  speciesId: string;
  roleTagZh: string;
}

export interface GuideSubBossCheck {
  labelZh: string;
  labelEn?: string;
  saveBossAliases?: string[];
  saveQuestId?: string;
  checkOwnedSpeciesId?: string;
}

export interface GuideBossPrepCard {
  id: string;
  nameZh: string;
  levelLabel: string;
  locationZh: string;
  categoryTag: '主线高塔' | '必抓头目' | '四大神兽' | '石板团本' | '世界树钥匙' | '终局「霸」首领';
  bossSpeciesId: string;
  bossElements: PalElementType[];
  weakElements: PalElementType[];
  saveBossAliases?: string[];
  saveQuestId?: string;
  checkOwnedSpeciesId?: string;
  /** 多只 Boss 合并卡片的逐只独立通关校验（全部达成才算「已达成」，否则标「部分达成」） */
  subBossChecks?: GuideSubBossCheck[];
  gearItems: GuideIconChip[];
  recommendedPals: GuideBossPalChip[];
  tacticsZh: string[];
  rewardZh: string;
  /** 可选：关联「配队与备战 -> 高难与石板备战」的具体 Boss 与难度档位，支持一键跳转体检 */
  auditBossId?: string;
  auditTierKey?: EndgameDifficultyKey;
}

export interface GuideStagePal {
  speciesId: string;
  roleZh: string;
  investment: PalInvestmentTier;
  presetId?: string;
}

export interface GuideStagePlan {
  id: string;
  era: GuideEra;
  stageCode: string;
  levelRange: string;
  minLv: number;
  maxLv: number;
  shortTitle: string;
  titleZh: string;
  actions: GuideActionStep[];
  bosses: GuideBossPrepCard[];
  keyPals: GuideStagePal[];
  goalLineZh: string;
}

export interface ElementCounterRule {
  attacker: PalElementType;
  strongAgainst: PalElementType[];
  shortNoteZh: string;
}

export interface CakeTypeRow {
  nameZh: string;
  iconPath: string;
  effectTagZh: string;
  useCaseZh: string;
}

export const GUIDE_CHAPTERS: Array<{ id: GuideChapterId; label: string }> = [
  { id: 'roadmap', label: '闯关路线与 Boss 备战' },
  { id: 'resource_plan', label: '资源规划与肉猪流水线' },
  { id: 'breeding_pipeline', label: '配种与双蛋流水线' },
  { id: 'combat_matrix', label: '属性克制与三大流派' },
  { id: 'base_books', label: '暗系满书与技能书' },
  { id: 'reference_tables', label: '蛋表 / 远征 / 帕鲁魂' },
];

export const INVESTMENT_META: Record<PalInvestmentTier, { label: string; cls: string }> = {
  catch_use: { label: '抓来即用', cls: 'is-catch' },
  breed_early: { label: '跨级配种', cls: 'is-early-breed' },
  condense_4: { label: '4★免洗词条', cls: 'is-condense' },
  breed_4_passives: { label: '洗4词条', cls: 'is-breed' },
};

export const CAKE_TYPES_1_1: CakeTypeRow[] = [
  { nameZh: '普通蛋糕', iconPath: './icons/base/kitchen.webp', effectTagZh: '单蛋', useCaseZh: '前期过渡用' },
  { nameZh: '蔬菜蛋糕', iconPath: './icons/base/mat_salad.webp', effectTagZh: '一次 2 颗（双蛋）', useCaseZh: '搭 4★ 笑魇猫 1 块出 3~4 蛋' },
  { nameZh: '蘑菇蛋糕', iconPath: './icons/ui/T_itemicon_Accessory_TalentChecker.webp', effectTagZh: '拉高个体值 IV', useCaseZh: '冲 300 满个体胚子' },
  { nameZh: '豪华蔬菜蛋糕', iconPath: './icons/base/mat_egg.webp', effectTagZh: '高概率出突变蛋', useCaseZh: '刷首领体型 + 突变虹词' },
  { nameZh: '特制蛋糕', iconPath: './icons/base/breed_farm.webp', effectTagZh: '易继承多词条', useCaseZh: '最后一步锁 4 词条省蛋' },
];

export const WORK_BOOK_CHANNEL_ICONS: string[] = [
  './icons/map/treasure_chest.webp',
  './icons/items/T_itemicon_Weapon_FishingRod_6.webp',
  './icons/items/T_itemicon_Material_Blueprint.webp',
  './icons/map/lifmunk_effigy.webp',
  './icons/base/palbox.webp',
];

export const STAGE_PLANS: GuideStagePlan[] = [
  // ==================== 世界树前 · 阶段 1 ====================
  {
    id: 'pre_1',
    era: 'pre_world_tree',
    stageCode: '阶段 1',
    levelRange: 'Lv.1–20',
    minLv: 1,
    maxLv: 20,
    shortTitle: '开荒与雷恩塔',
    titleZh: '世界树前 · 开荒冲级与雷恩高塔',
    actions: [
      {
        stepNo: '01',
        iconPath: './icons/map/lifmunk_effigy.webp',
        titleZh: '抓满 12 捕冲级 + 捡翠叶鼠',
        cueZh: '初期图鉴 12 捕升级最快，顺手拉高捕获力',
        jumpTab: 'codex',
        jumpLabel: '查进度',
      },
      {
        stepNo: '02',
        iconPath: './icons/base/mat_copper.webp',
        titleZh: '据点 Lv.10 拍第 2 金属矿基地',
        cueZh: '找密集金属矿平地自动化挖矿，告别手敲',
        jumpTab: 'base',
        jumpLabel: '查据点',
      },
      {
        stepNo: '03',
        iconPath: './icons/base/breed_farm.webp',
        titleZh: '抓疾风隼开图 + 抓笑魇猫攒双蛋',
        cueZh: 'Lv.15 飞行开传送点，Lv.19 建配种牧场',
        jumpTab: 'atlas',
        jumpLabel: '看地图',
      },
      {
        stepNo: '04',
        iconPath: './icons/map/tower_boss.webp',
        titleZh: '推雷恩高塔解锁孵蛋器与抓钩',
        cueZh: '拿首笔古代科技点，开启配种节奏',
      },
    ],
    bosses: [
      {
        id: 'boss_zoe',
        nameZh: '佐伊 & 暴电熊',
        levelLabel: 'Lv.10',
        locationZh: '雷恩盗猎高塔 · 初始台地',
        categoryTag: '主线高塔',
        bossSpeciesId: 'ElecPanda',
        bossElements: ['Electricity'],
        weakElements: ['Earth'],
        saveBossAliases: ['GrassBoss', 'Tower_Grass'],
        saveQuestId: 'Sub_TowerBossAwaken_GrassBoss',
        gearItems: [
          { labelZh: '十字弓 / 三连弓', iconPath: './icons/items/T_itemicon_Weapon_BowGun.webp' },
          { labelZh: '金属甲', iconPath: './icons/items/T_itemicon_Armor_CopperArmor.webp' },
        ],
        recommendedPals: [
          { speciesId: 'Boar', roleTagZh: '地系冲锋克雷' },
          { speciesId: 'Kirin', roleTagZh: '105攻防/冲1100' },
          { speciesId: 'WeaselDragon', roleTagZh: '头目血量主力' },
        ],
        tacticsZh: [
          '绕塔内石柱卡视野躲激光，蓄力红光时按 E 收宠防吃满',
          '弓箭持续点暴电熊头部弱点触发硬直；通塔后可在破败教会接佐伊招募支线',
        ],
        rewardZh: '5 古代科技点 · 佐伊招募支线前置',
      },
      {
        id: 'boss_chillet_penking',
        nameZh: '疾旋鼬 & 企丸王',
        levelLabel: 'Lv.11 / Lv.15',
        locationZh: '初始台地北部 / 封印领域',
        categoryTag: '必抓头目',
        bossSpeciesId: 'WeaselDragon',
        bossElements: ['Ice', 'Dragon'],
        weakElements: ['Fire'],
        checkOwnedSpeciesId: 'WeaselDragon',
        subBossChecks: [
          { labelZh: '疾旋鼬', labelEn: 'Chillet', checkOwnedSpeciesId: 'WeaselDragon' },
          { labelZh: '企丸王', labelEn: 'Penking', checkOwnedSpeciesId: 'CaptainPenguin' },
        ],
        gearItems: [
          { labelZh: '火箭十字弓', iconPath: './icons/items/T_itemicon_Weapon_BowGun_Fire.webp' },
          { labelZh: '金属甲', iconPath: './icons/items/T_itemicon_Armor_CopperArmor.webp' },
        ],
        recommendedPals: [
          { speciesId: 'Kitsunebi', roleTagZh: '喷火器破冰' },
          { speciesId: 'ElecCat', roleTagZh: '雷克企丸王' },
          { speciesId: 'DreamDemon', roleTagZh: '项圈后台输出' },
        ],
        tacticsZh: [
          '残血按 4 切「不攻击」防打死，绕背后丢球捕获',
          '企丸王初期全能浇水/手工/采矿/搬运，抓一只全基地提速',
        ],
        rewardZh: '开荒龙转坐骑 + 全能打工头目',
      },
    ],
    keyPals: [
      { speciesId: 'WeaselDragon', roleZh: 'Lv.11 鞍具 · 骑乘龙转开荒主力', investment: 'catch_use' },
      { speciesId: 'HawkBird', roleZh: 'Lv.15 首只空骑开传送点', investment: 'catch_use' },
      { speciesId: 'Eagle', roleZh: '高速滑翔 + 单手开枪（一路用到毕业）', investment: 'catch_use' },
      { speciesId: 'NaughtyCat', roleZh: '0★ 即享 50% 捡双蛋（先抓备用）', investment: 'catch_use' },
    ],
    goalLineZh: '通关标志：Lv.20 · 第 2 矿基地运转 · 推掉佐伊高塔(Lv.10) · 解锁配种与孵蛋器',
  },

  // ==================== 世界树前 · 阶段 2 ====================
  {
    id: 'pre_2',
    era: 'pre_world_tree',
    stageCode: '阶段 2',
    levelRange: 'Lv.20–38',
    minLv: 20,
    maxLv: 38,
    shortTitle: '工业与手术台',
    titleZh: '世界树前 · 精炼工业、农园与 Lv.38 帕鲁手术台',
    actions: [
      {
        stepNo: '01',
        iconPath: './icons/base/breed_farm.webp',
        titleZh: '跨级配阿努比斯 + 抓燧火鸟/云海鹿',
        cueZh: '1.1 阿努比斯野外 55 级，中期用低级配种提前出；Lv.33 燧火鸟是 60 级前最快空骑',
        jumpTab: 'breeding',
        jumpLabel: '查配方',
      },
      {
        stepNo: '02',
        iconPath: './icons/map/skill_fruit.webp',
        titleZh: '建技能果实农园赌 T0 果实',
        cueZh: '种无/火/冰普通果实，3 号位突变光击阵/流火/冰极冻域',
        jumpTab: 'codex',
        jumpSubTab: 'active',
        jumpLabel: '突变表',
      },
      {
        stepNo: '03',
        iconPath: './icons/map/tower_boss.webp',
        titleZh: '推掉莉莉(Lv.20)与阿克塞尔(Lv.30)',
        cueZh: '备齐耐寒/耐热金属甲，用适级火/地/冰主力连推双塔',
      },
      {
        stepNo: '04',
        iconPath: './icons/ui/T_icon_buildup.webp',
        titleZh: 'Lv.38 造帕鲁手术台 + 换芯片',
        cueZh: '小型聚落换工匠/脑筋，竞技场换沉着冷静/运动健将',
        jumpTab: 'breeding',
        jumpLabel: '省蛋糕',
      },
    ],
    bosses: [
      {
        id: 'boss_lily',
        nameZh: '莉莉 & 百合女王',
        levelLabel: 'Lv.20',
        locationZh: '帕鲁保护团体高塔 · 翠竹溪谷北/雪山脚',
        categoryTag: '主线高塔',
        bossSpeciesId: 'LilyQueen',
        bossElements: ['Leaf'],
        weakElements: ['Fire'],
        saveBossAliases: ['Lily', 'ForestBoss', 'Tower_Forest'],
        saveQuestId: 'Sub_TowerBossAwaken_Lily',
        gearItems: [
          { labelZh: '手枪 / 单发步枪', iconPath: './icons/items/T_itemicon_Weapon_HandGun_Default.webp' },
          { labelZh: '耐寒金属甲', iconPath: './icons/items/T_itemicon_Armor_CopperArmorCold.webp' },
        ],
        recommendedPals: [
          { speciesId: 'FoxMage', roleTagZh: '0★ 召唤转火+30%' },
          { speciesId: 'Ronin', roleTagZh: '125攻·居合斩爆发' },
          { speciesId: 'Baphomet', roleTagZh: '狱火爪火暗输出' },
        ],
        tacticsZh: [
          '必穿耐寒甲进场，焰巫狐转火点射配合点燃掉血极快',
          '草龙卷与跟踪种子横向冲刺即可甩开',
        ],
        rewardZh: '5 古代科技点 · 莉莉招募支线前置',
      },
      {
        id: 'boss_axel',
        nameZh: '阿克塞尔 & 波鲁杰克斯',
        levelLabel: 'Lv.30',
        locationZh: '永炎同心会高塔 · 黑曜火山',
        categoryTag: '主线高塔',
        bossSpeciesId: 'ThunderDragonMan',
        bossElements: ['Dragon', 'Electricity'],
        weakElements: ['Ice', 'Earth'],
        saveBossAliases: ['ElectricBoss', 'Tower_Electric'],
        saveQuestId: 'Sub_TowerBossAwaken_ElectricBoss',
        gearItems: [
          { labelZh: '泵动霰弹枪', iconPath: './icons/items/T_itemicon_Weapon_PumpActionShotgun.webp' },
          { labelZh: '耐热精炼甲', iconPath: './icons/items/T_itemicon_Armor_IronArmorHeat.webp' },
        ],
        recommendedPals: [
          { speciesId: 'VolcanoDragon', roleTagZh: '350三围·熔岩/震岩' },
          { speciesId: 'BirdDragon_Ice', roleTagZh: '120攻·冰暗克龙' },
          { speciesId: 'WeaselDragon', roleTagZh: '冰系副手' },
          { speciesId: 'GrassPanda_Electric', roleTagZh: '骑乘榴弹硬直压制' },
        ],
        tacticsZh: [
          '不配种可直接抓火山 Lv.32 流焰龙或 Lv.23 霜歌龙压制，若提前跨级配出阿努比斯也可直接上场',
          '看到举枪/跳砸立刻收球，防止主力吃满全段雷爆',
        ],
        rewardZh: '5 古代科技点 · 阿克塞尔招募支线前置',
      },
    ],
    keyPals: [
      { speciesId: 'Anubis', roleZh: '中期手工王（用 企丸王×浪刃武士 等低级合，1.1 野外为 55 级）', investment: 'breed_early' },
      { speciesId: 'FengyunDeeper', roleZh: 'S 体型大二段跳地下城神骑（Lv.25 头目直抓）', investment: 'catch_use' },
      { speciesId: 'RedArmorBird', roleZh: '冲刺 1300 · 60 级前最快空骑 + 骑乘火转', investment: 'catch_use' },
      { speciesId: 'CatVampire', roleZh: '0★ 攻击 5% 吸血，单刷地下城/高塔续航神宠', investment: 'catch_use' },
    ],
    goalLineZh: '通关标志：Lv.38 落地帕鲁手术台 · 悬赏/竞技场永久芯片换齐 · 连推莉莉(Lv.20)与阿克塞尔(Lv.30)',
  },

  // ==================== 世界树前 · 阶段 3 ====================
  {
    id: 'pre_3',
    era: 'pre_world_tree',
    stageCode: '阶段 3',
    levelRange: 'Lv.38–55',
    minLv: 38,
    maxLv: 55,
    shortTitle: '三塔与初阶团本',
    titleZh: '世界树前 · 沙漠/雪山/樱岛三塔与初阶团本',
    actions: [
      {
        stepNo: '01',
        iconPath: './icons/items/T_itemicon_Weapon_AssaultRifle_Default1.webp',
        titleZh: '换装突击步枪 + 帕鲁金属甲',
        cueZh: '刷首波传奇设计图（突击步枪 / 火箭筒 / 帕鲁甲）',
        jumpTab: 'palbox',
        jumpSubTab: 'schematics',
        jumpLabel: '查图纸',
      },
      {
        stepNo: '02',
        iconPath: './icons/map/tower_boss.webp',
        titleZh: '连推马库斯(Lv.40)、维克多(Lv.50)与纱夜(Lv.55)',
        cueZh: '1.1 四大神兽为 Lv.60–70，本阶段先用 38–55 级实战主力推平三座高塔',
      },
      {
        stepNo: '03',
        iconPath: './icons/map/fast_travel.webp',
        titleZh: '收编 Lv.50–55 野外/禁猎区顶级主力',
        cueZh: '第三禁猎区抓异构格里芬(Lv.50)，55 级直抓泰锋/阿努比斯/覆海龙/魔渊龙',
        jumpTab: 'atlas',
        jumpLabel: '看点位',
      },
      {
        stepNo: '04',
        iconPath: './icons/base/palbox.webp',
        titleZh: '单独建「空基地」打贝菈露洁 (Lv.50)',
        cueZh: '严禁在主家召唤团本！开打前用金币塞满背包防超重',
        jumpTab: 'teams',
        jumpSubTab: 'supreme',
        jumpLabel: '团本体检',
      },
    ],
    bosses: [
      {
        id: 'boss_marcus_victor',
        nameZh: '马库斯(沙漠) & 维克多(雪山)',
        levelLabel: 'Lv.40 / Lv.50',
        locationZh: '自卫队高塔 / 基因研究部队高塔',
        categoryTag: '主线高塔',
        bossSpeciesId: 'BlackGriffon',
        bossElements: ['Fire', 'Dark'],
        weakElements: ['Water', 'Dragon'],
        saveBossAliases: ['DesertBoss', 'SnowBoss', 'SnowyMountainBoss'],
        saveQuestId: 'Sub_TowerBossAwaken_SnowBoss',
        subBossChecks: [
          { labelZh: '马库斯', labelEn: 'Marcus', saveBossAliases: ['DesertBoss'], saveQuestId: 'Sub_TowerBossAwaken_DesertBoss' },
          { labelZh: '维克多', labelEn: 'Victor', saveBossAliases: ['SnowBoss', 'SnowyMountainBoss'], saveQuestId: 'Sub_TowerBossAwaken_SnowBoss' },
        ],
        gearItems: [
          { labelZh: '突击步枪', iconPath: './icons/items/T_itemicon_Weapon_AssaultRifle_Default1.webp' },
          { labelZh: '耐寒帕鲁甲', iconPath: './icons/items/T_itemicon_Armor_StealArmorCold.webp' },
        ],
        recommendedPals: [
          { speciesId: 'StuffedShark', roleTagZh: '转水打沙漠塔' },
          { speciesId: 'GhostAnglerfish', roleTagZh: '125攻·提灯横扫' },
          { speciesId: 'WhiteAlienDragon', roleTagZh: '360三围·龙系压制' },
          { speciesId: 'MummyPal', roleTagZh: '沙尘暴+濒死复活' },
        ],
        tacticsZh: [
          '马库斯(Lv.40 火)：布偶鲨转水 + 冥灯鱼/碧海龙速杀；维克多(Lv.50 暗)：限时紧，突击步枪猛打头',
          '维克多激光与全屏暗爆前摇明显，绕柱 + 收球保杰诺路达等龙系主力',
        ],
        rewardZh: '古代科技点 · 主岛五塔全通',
      },
      {
        id: 'boss_saya',
        nameZh: '纱夜 & 辉月伊（樱岛月花高塔）',
        levelLabel: 'Lv.55',
        locationZh: '樱岛月花高塔',
        categoryTag: '主线高塔',
        bossSpeciesId: 'MoonQueen',
        bossElements: ['Dark', 'Normal'],
        weakElements: ['Dragon'],
        saveBossAliases: ['SakurajimaBoss'],
        saveQuestId: 'Sub_TowerBossAwaken_SakurajimaBoss',
        gearItems: [
          { labelZh: '突击步枪 / 激光步枪', iconPath: './icons/items/T_itemicon_Weapon_LaserRifle.webp' },
          { labelZh: '塑钢盔甲', iconPath: './icons/items/T_itemicon_Armor_PlasticArmorCold.webp' },
        ],
        recommendedPals: [
          { speciesId: 'WhiteAlienDragon', roleTagZh: '龙系高伤主C' },
          { speciesId: 'BlackGriffon', roleTagZh: '神圣灾祸爆发' },
          { speciesId: 'WingGolem', roleTagZh: '0★ 钢铁卫士抗压' },
        ],
        tacticsZh: [
          '辉月伊带高频暗系弹幕与月光激光，善用塔内立柱挡线并在大招前收球',
          'Lv.50 第三禁猎区抓异构格里芬或 Lv.55 泰锋即可零配种稳过',
        ],
        rewardZh: '古代科技点 · 1.1 纱夜招募支线前置',
      },
      {
        id: 'boss_bellanoir',
        nameZh: '石板团本 · 贝菈露洁',
        levelLabel: 'Lv.50',
        locationZh: '独立召唤空基地（15 只军团）',
        categoryTag: '石板团本',
        bossSpeciesId: 'NightLady_Dark',
        bossElements: ['Dark'],
        weakElements: ['Dragon', 'Fire'],
        checkOwnedSpeciesId: 'NightLady_Dark',
        gearItems: [
          { labelZh: '突击步枪', iconPath: './icons/items/T_itemicon_Weapon_AssaultRifle_Default1.webp' },
          { labelZh: '火箭筒', iconPath: './icons/items/T_itemicon_Weapon_Launcher_Default.webp' },
          { labelZh: '帕鲁金属甲', iconPath: './icons/items/T_itemicon_Armor_StealArmorCold.webp' },
        ],
        recommendedPals: [
          { speciesId: 'WhiteAlienDragon', roleTagZh: '一阶段龙军团' },
          { speciesId: 'KingBahamut', roleTagZh: '二阶段火军团' },
          { speciesId: 'CandleGhost', roleTagZh: '自学流火补刀' },
          { speciesId: 'FoxMage', roleTagZh: '转火补刀' },
        ],
        tacticsZh: [
          '低血转二阶段变「冰属性」：开局龙系军团强攻，转阶段终端秒换焰煌/恐炬灵等火系军团',
          '开战前背包用金币塞满格子，防误捡碎片超重滚不动',
        ],
        rewardZh: '「魔女」专属词条蛋 · 古代文明核心 · 个体值果实',
      },
    ],
    keyPals: [
      { speciesId: 'BlackGriffon', roleZh: '380 三围 + 神圣灾祸（第三禁猎区 Lv.50 直抓）', investment: 'catch_use' },
      { speciesId: 'MummyPal', roleZh: '自学 T0 沙尘暴 + 0★ 濒死自带复活', investment: 'catch_use' },
      { speciesId: 'WingGolem', roleZh: '0★ 钢铁卫士 +50% 攻防，Lv.55 固定头目直抓', investment: 'catch_use' },
      { speciesId: 'SharkKid', roleZh: '人形队 +20% 攻击挂件（提前攒胚）', investment: 'breed_4_passives', presetId: 'support_shark_blue_buff' },
    ],
    goalLineZh: '通关标志：Lv.55 · 连通沙漠/雪山/樱岛三塔 · 拿下首颗「魔女」贝菈露洁蛋 · 收编 55 级顶流头目',
  },

  // ==================== 世界树前 · 阶段 4 ====================
  {
    id: 'pre_4',
    era: 'pre_world_tree',
    stageCode: '阶段 4',
    levelRange: 'Lv.55–70',
    minLv: 55,
    maxLv: 70,
    shortTitle: '天坠神兽 · 登树',
    titleZh: '世界树前 · 天坠、四大神兽与登岛钥匙「奥沧鲸」',
    actions: [
      {
        stepNo: '01',
        iconPath: './icons/map/fast_travel.webp',
        titleZh: '推比约恩(Lv.60) + 收齐四大神兽与海皇鲸',
        cueZh: '火抓唤冬兽(Lv.60) → 夜晚分拉双骑(Lv.60) → 冰抓空涡龙(Lv.70)，顺手抓 Lv.60 海皇鲸',
        jumpTab: 'atlas',
        jumpLabel: '看点位',
      },
      {
        stepNo: '02',
        iconPath: './icons/base/oil_pump.webp',
        titleZh: '塑钢/六棱晶 + 外海刷应用技能书',
        cueZh: '海皇鲸+4★海月灵磁力打捞 + 天坠补给箱，转暗系满书打工',
        jumpTab: 'codex',
        jumpSubTab: 'active',
        jumpLabel: '刷书渠道',
      },
      {
        stepNo: '03',
        iconPath: './icons/items/T_itemicon_Weapon_ElectricArcAssaultRifle.webp',
        titleZh: '清普通殁殃/杰诺多兰 + 推苍璃(Lv.68)',
        cueZh: '先关天坠防空塔与天阳乡 6 防御模块再进塔，攒「永炎」「侵略者」词条',
        jumpTab: 'teams',
        jumpLabel: '抄毕业队',
      },
      {
        stepNo: '04',
        iconPath: './icons/items/T_itemicon_Essential_WhaleWhistle.webp',
        titleZh: '吹「残响之笛」抓普通奥沧鲸(Lv.70)登世界树',
        cueZh: '带奥沧鲸+空骑从樱岛北岸渡海，贴红墙拉高飞越登岛',
      },
    ],
    bosses: [
      {
        id: 'boss_bjorn_legends',
        nameZh: '比约恩(天坠) & 四大神兽（唤冬/双骑/空涡）',
        levelLabel: 'Lv.60 / Lv.70',
        locationZh: '天坠高塔 · 雪山 · 沙漠北 · 火山西',
        categoryTag: '四大神兽',
        bossSpeciesId: 'JetDragon',
        bossElements: ['Ice', 'Dragon', 'Dark'],
        weakElements: ['Fire', 'Ice', 'Dragon'],
        saveBossAliases: ['VikingBoss'],
        saveQuestId: 'Sub_TowerBossAwaken_VikingBoss',
        subBossChecks: [
          { labelZh: '比约恩', labelEn: 'Bjorn', saveBossAliases: ['VikingBoss'], saveQuestId: 'Sub_TowerBossAwaken_VikingBoss' },
          { labelZh: '唤冬兽', labelEn: 'Frostallion', checkOwnedSpeciesId: 'IceHorse' },
          { labelZh: '圣光骑士', labelEn: 'Paladius', checkOwnedSpeciesId: 'SaintCentaur' },
          { labelZh: '混沌骑士', labelEn: 'Necromus', checkOwnedSpeciesId: 'BlackCentaur' },
          { labelZh: '空涡龙', labelEn: 'Jetragon', checkOwnedSpeciesId: 'JetDragon' },
        ],
        gearItems: [
          { labelZh: '火箭筒（强打断）', iconPath: './icons/items/T_itemicon_Weapon_Launcher_Default.webp' },
          { labelZh: '激光步枪 / 加特林', iconPath: './icons/items/T_itemicon_Weapon_LaserRifle.webp' },
          { labelZh: '六棱晶盔甲', iconPath: './icons/items/T_itemicon_Armor_SFArmorCold.webp' },
        ],
        recommendedPals: [
          { speciesId: 'WingGolem_Fire', roleTagZh: '丹烽火C克冰' },
          { speciesId: 'KingBahamut', roleTagZh: '火抓唤冬兽' },
          { speciesId: 'IceHorse', roleTagZh: '冰抓空涡龙' },
          { speciesId: 'WhiteShieldDragon', roleTagZh: '80%护盾保命' },
        ],
        tacticsZh: [
          '比约恩(Lv.60)与唤冬兽(Lv.60)均为纯冰，火系主力吃满 2× 克制；抓到唤冬兽后再用冰系抓 Lv.70 空涡龙',
          '双骑(Lv.60)务必「夜晚」趁混沌骑士睡觉拉走圣光骑士逐个捕获；火箭筒可稳断神兽大招',
        ],
        rewardZh: '「传说」词条种马 · 传奇火箭筒图纸 · 3300 冲刺全图最快空骑',
      },
      {
        id: 'boss_ryu_xenolord',
        nameZh: '普通石板团本 · 殁殃 & 杰诺多兰',
        levelLabel: 'Lv.55 / Lv.65 · 51万 / 141万血',
        locationZh: '独立团本空基地（15 只据点军团）',
        categoryTag: '石板团本',
        bossSpeciesId: 'DarkMechaDragon',
        bossElements: ['Dark', 'Dragon'],
        weakElements: ['Ice', 'Water', 'Earth'],
        checkOwnedSpeciesId: 'DarkMechaDragon',
        subBossChecks: [
          { labelZh: '殁殃', labelEn: 'Blazamut Ryu', checkOwnedSpeciesId: 'KingBahamut_Dragon' },
          { labelZh: '杰诺多兰', labelEn: 'Xenolord', checkOwnedSpeciesId: 'DarkMechaDragon' },
        ],
        auditBossId: 'raid_xenolord',
        auditTierKey: 'normal',
        gearItems: [
          { labelZh: '等离子步枪', iconPath: './icons/items/T_itemicon_Weapon_ElectricArcAssaultRifle.webp' },
          { labelZh: '多连发导弹', iconPath: './icons/items/T_itemicon_Weapon_MultiGuidedMissileLauncher.webp' },
          { labelZh: '六棱晶甲', iconPath: './icons/items/T_itemicon_Armor_SFArmorHeat.webp' },
        ],
        recommendedPals: [
          { speciesId: 'IceHorse', roleTagZh: '唤冬冰军团' },
          { speciesId: 'Anubis', roleTagZh: '殁殃二阶地军团' },
          { speciesId: 'Umihebi', roleTagZh: '殁殃一阶水军团' },
          { speciesId: 'JetDragon', roleTagZh: '空涡龙压制' },
        ],
        tacticsZh: [
          '先打普通石板拿「永炎」「侵略者」词条蛋；【极】石板减伤 91%，留到大后期满魂军团再碰',
          '殁殃二阶转雷换地/冰军团，杰诺多兰双波召小怪需玩家优先清场',
        ],
        rewardZh: '「永炎」「侵略者」词条蛋 · 古代文明核心（大后期【极】石板留待阶段 6）',
      },
      {
        id: 'boss_whale_unlock',
        nameZh: '苍璃 · 霄龙(盟约之塔) & 普通奥沧鲸',
        levelLabel: 'Lv.68 / Lv.70 · 35.3万血',
        locationZh: '天阳乡盟约之塔 & 忘却孤岛近海（残响之笛）',
        categoryTag: '世界树钥匙',
        bossSpeciesId: 'KingWhale',
        bossElements: ['Water'],
        weakElements: ['Electricity'],
        saveBossAliases: ['SorajimaBoss', 'Tower_Sorajima'],
        checkOwnedSpeciesId: 'KingWhale',
        subBossChecks: [
          { labelZh: '苍璃 · 霄龙', labelEn: 'Auri · Shaolong', saveBossAliases: ['SorajimaBoss', 'Tower_Sorajima'], saveQuestId: 'Sub_TowerBossAwaken_SorajimaBoss' },
          { labelZh: '奥沧鲸', labelEn: 'Panthalus', checkOwnedSpeciesId: 'KingWhale' },
        ],
        auditBossId: 'endgame_king_whale',
        auditTierKey: 'normal',
        gearItems: [
          { labelZh: '残响之笛（开启）', iconPath: './icons/items/T_itemicon_Essential_WhaleWhistle.webp' },
          { labelZh: '等离子炮', iconPath: './icons/items/T_itemicon_Weapon_EnergyRocketLauncher.webp' },
          { labelZh: '等离子步枪', iconPath: './icons/items/T_itemicon_Weapon_ElectricArcAssaultRifle.webp' },
          { labelZh: '六棱晶甲', iconPath: './icons/items/T_itemicon_Armor_SFArmorCold.webp' },
        ],
        recommendedPals: [
          { speciesId: 'HadesBird_Electric', roleTagZh: '空骑雷转主C' },
          { speciesId: 'ScorpionMan_Electric', roleTagZh: '人形转雷+50%' },
          { speciesId: 'Kirin', roleTagZh: '雷克+40%' },
          { speciesId: 'WhiteShieldDragon', roleTagZh: '护盾保命' },
        ],
        tacticsZh: [
          '普通奥沧鲸仅 35.3 万血，是登世界树必打钥匙！绝不用地面宠硬刚，用空骑雷鸣鸟或人形雷转拉扯',
          '潜水水波起飞躲避，大海啸吃上升气流滞空灌伤，锁 1 血后即可收编（【霸】4865万血留到大后期）',
        ],
        rewardZh: '捕获奥沧鲸 → 携空骑从樱岛北越红墙正式解锁世界树！',
      },
    ],
    keyPals: [
      { speciesId: 'JetDragon', roleZh: '3300 冲刺全图最快空骑 + 传说词条源（Lv.70 头目）', investment: 'breed_4_passives', presetId: 'mount_jet_dragon' },
      { speciesId: 'PoseidonOrca', roleZh: '2000 水冲无限耐水骑之王 + 外海磁力打捞刷技能书', investment: 'breed_4_passives', presetId: 'mount_poseidon_orca' },
      { speciesId: 'SakuraSaurus_Water', roleZh: '捡蛋 55% 变头目蛋（Lv.51 野外直抓）', investment: 'condense_4' },
      { speciesId: 'JellyfishGhost', roleZh: '海上打捞 +95%（刷书搭档）', investment: 'condense_4' },
    ],
    goalLineZh: '通关标志：Lv.70 · 收齐四大神兽与普通奥沧鲸 · 越过樱岛北红墙点亮世界树「圣绿麓原」传送点',
  },

  // ==================== 世界树后 · 阶段 5（刚满 Lv.80 初通：普通枯星龙 + 高难塔主 + 双蛋虹词） ====================
  {
    id: 'post_1',
    era: 'post_world_tree',
    stageCode: '阶段 5',
    levelRange: 'Lv.70–80',
    minLv: 70,
    maxLv: 80,
    shortTitle: '初通枯星龙与高难塔',
    titleZh: '世界树后 · 7 大虹词、初通「普通枯星龙」与扫荡 8 高难塔主',
    actions: [
      {
        stepNo: '01',
        iconPath: './icons/base/mat_salad.webp',
        titleZh: '备圣水抗毒 + 收 7 大世界树虹词',
        cueZh: '带次元跳跃防树矿消失，回收古代遗物拿双刃圣剑/恶魔之手',
        jumpTab: 'atlas',
        jumpLabel: '世界树图',
      },
      {
        stepNo: '02',
        iconPath: './icons/base/mat_egg.webp',
        titleZh: '建「双蛋 + 育婴师」产线与夜行满书队',
        cueZh: '梁叶龙产蛋+50% · 雷云鹫孵蛋+40% · 笑魇猫捡蛋75%双蛋',
        jumpTab: 'breeding',
        jumpLabel: '配种预设',
      },
      {
        stepNo: '03',
        iconPath: './icons/map/tower_boss.webp',
        titleZh: '刚满 80 级先通「普通枯星龙」& 8 高难塔',
        cueZh: '普通枯星龙仅 42 万血、高难塔 46~57 万血，先拿图纸与枯星龙蛋',
        jumpTab: 'teams',
        jumpSubTab: 'supreme',
        jumpLabel: '高难体检',
      },
      {
        stepNo: '04',
        iconPath: './icons/ui/T_icon_buildup.webp',
        titleZh: '刷普通默世鹿石板 + 攒满魂/金远古装',
        cueZh: '80 级只是入场券，攒够满魂(+60%)与虹词再去碰高难/【极】/【霸】',
        jumpTab: 'palbox',
        jumpSubTab: 'schematics',
        jumpLabel: '图纸查漏',
      },
    ],
    bosses: [
      {
        id: 'boss_normal_worldtree_dragon',
        nameZh: '普通 · 泽娜拉 & 枯星龙（终星的灾厄）',
        levelLabel: 'Lv.80 · 42.0 万血（剧情初通）',
        locationZh: '世界树终局之巅（普通难度）',
        categoryTag: '世界树钥匙',
        bossSpeciesId: 'WorldTreeDragon',
        bossElements: [],
        weakElements: [],
        saveQuestId: 'WorldTree_Main_LostMemory',
        auditBossId: 'endgame_world_tree_dragon',
        auditTierKey: 'normal',
        gearItems: [
          { labelZh: '苍穹突击步枪', iconPath: './icons/items/T_itemicon_Weapon_SkyAssaultRifle.webp' },
          { labelZh: '等离子步枪', iconPath: './icons/items/T_itemicon_Weapon_ElectricArcAssaultRifle.webp' },
          { labelZh: '远古终局甲', iconPath: './icons/items/T_itemicon_Armor_AncientArmor.webp' },
        ],
        recommendedPals: [
          { speciesId: 'LegendDeer', roleTagZh: '无敌盾光之雨' },
          { speciesId: 'NightLady_Dark', roleTagZh: '暗系主C' },
          { speciesId: 'WingGolem_Fire', roleTagZh: '丹烽单刷主力' },
          { speciesId: 'WhiteShieldDragon', roleTagZh: '80%护盾保命' },
        ],
        tacticsZh: [
          '普通枯星龙仅 42 万血，刚升到 Lv.80 的常规 5 帕即可通（别与 Lv.100 高难 / Lv.120【霸】混淆！）',
          '转阶段全屏星光轰炸时立刻按 E 收球躲掩体；通关后前往初始台地风起沙滩接支线孵化枯星龙',
        ],
        rewardZh: '通关 1.1 世界树主线 · 解锁枯星龙孵化与高难挑战入口',
      },
      {
        id: 'boss_hard_towers_ladder',
        nameZh: '8 位高难塔主（佐伊 Lv.72 → 苍璃 Lv.80）',
        levelLabel: 'Lv.72–80 · 46.4~57.0 万血',
        locationZh: '8 座高塔困难模式（随身 5 帕 · 10 分钟限时）',
        categoryTag: '主线高塔',
        bossSpeciesId: 'BlackGriffon',
        bossElements: ['Dark', 'Ice'],
        weakElements: ['Fire', 'Dragon', 'Earth'],
        auditBossId: 'tower_hard_zoe',
        auditTierKey: 'hard',
        gearItems: [
          { labelZh: '等离子步枪', iconPath: './icons/items/T_itemicon_Weapon_ElectricArcAssaultRifle.webp' },
          { labelZh: '苍穹突击步枪', iconPath: './icons/items/T_itemicon_Weapon_SkyAssaultRifle.webp' },
          { labelZh: '远古终局甲', iconPath: './icons/items/T_itemicon_Armor_AncientArmor.webp' },
        ],
        recommendedPals: [
          { speciesId: 'MonochromeQueen', roleTagZh: '人形转属克制+80%' },
          { speciesId: 'WingGolem_Fire', roleTagZh: '丹烽克草/冰塔' },
          { speciesId: 'BlueSkyDragon', roleTagZh: '霄龙克暗塔' },
          { speciesId: 'NightLady_Dark', roleTagZh: '毒流泛用通杀' },
        ],
        tacticsZh: [
          '按梯度从佐伊(Lv.72)/莉莉(Lv.74) 往维克多/纱夜/比约恩/苍璃(Lv.80) 逐个攻克',
          '高难塔与石板团本完全不同：属于随身 5 帕快节奏克制战，在「配队与备战 -> 高难与石板备战」可逐塔体检',
        ],
        rewardZh: '8 套塔主高难外观帽 · 传奇武器/防具图纸 · 大后期过渡练兵场',
      },
    ],
    keyPals: [
      { speciesId: 'LegendDeer', roleZh: '普通默世鹿石板产出，终局探图与打枯星龙核心', investment: 'breed_4_passives', presetId: 'mount_legend_deer' },
      { speciesId: 'NaughtyCat', roleZh: '75% 双蛋（博爱快生满 4★）', investment: 'condense_4', presetId: 'breed_naughty_cat_double_egg' },
      { speciesId: 'ThunderFluffyBird', roleZh: '据点孵蛋 +40%（配育婴师）', investment: 'breed_4_passives', presetId: 'breed_thunder_fluffy_hatch' },
      { speciesId: 'BlackMetalDragon', roleZh: '暗系采矿 7 + 恶魔手毕业', investment: 'breed_4_passives', presetId: 'work_black_metal_dragon' },
    ],
    goalLineZh: '通关标志：Lv.80 · 通关普通枯星龙 + 扫荡高难塔主 · 双蛋基地运转 · 攒齐满魂与金远古装',
  },

  // ==================== 世界树后 · 阶段 6（大后期 Lv.80+ 究极成品：极石板 / 高难 Lv.100 / 霸 Lv.80&120） ====================
  {
    id: 'post_2',
    era: 'post_world_tree',
    stageCode: '阶段 6',
    levelRange: '大后期 Lv.80+',
    minLv: 81,
    maxLv: 120,
    shortTitle: '极石板与【霸】终局',
    titleZh: '大后期终局 · 同为 80 级的真正分水岭（极石板 / 高难枯星龙 / 双【霸】）',
    actions: [
      {
        stepNo: '01',
        iconPath: './icons/ui/T_itemicon_Accessory_TalentChecker.webp',
        titleZh: '拉满「满魂 +60% · 300 IV」+ 刷三大巨型多段果实',
        cueZh: '刷启示录(默示录)/沙尘暴/缠根牢狱/光击阵；终端军团优先金刚+鬼神+不死防秒杀',
        jumpTab: 'teams',
        jumpSubTab: 'supreme',
        jumpLabel: '终局体检',
      },
      {
        stepNo: '02',
        iconPath: './icons/map/tower_boss.webp',
        titleZh: '攻克【极】石板 & 高难枯星龙 (Lv.100 · 624 万)',
        cueZh: '高难枯星龙 55% 减伤(等效 1,386 万)，通关后正式解锁【霸】奥沧鲸入口',
      },
      {
        stepNo: '03',
        iconPath: './icons/items/T_itemicon_Weapon_EnergyRocketLauncher.webp',
        titleZh: '双轨攻克【霸】奥沧鲸 (4,865 万) 解锁【霸】枯星龙',
        cueZh: '终端轮换 15 帕多段/雷军团 + 随身艾基鲁迦/达鼠泥复活/冰缚灵升空躲 5 波海啸',
      },
      {
        stepNo: '04',
        iconPath: './icons/items/T_itemicon_Weapon_BowGun_Poison.webp',
        titleZh: '决战【霸】枯星龙 (Lv.120 · 6,433 万 · 30s 破盾)',
        cueZh: '双批 15 只默世鹿/高耐军团收放刷 CD + 30 秒属性破盾换队；2~4 人开黑血量仅 +5%~15%',
        jumpTab: 'overview',
        jumpLabel: '看总进度',
      },
    ],
    bosses: [
      {
        id: 'boss_ultra_slabs',
        nameZh: '【极】石板团本（贝菈 / 殁殃 / 杰诺 / 默世鹿）',
        levelLabel: 'Lv.80 · 单人 195~256 万血 · 减伤 80~91.5%',
        locationZh: '专用空地团本基地（15 首发 + 15~30 满星替补）',
        categoryTag: '石板团本',
        bossSpeciesId: 'DarkMechaDragon',
        bossElements: ['Dark', 'Dragon'],
        weakElements: ['Ice', 'Fire', 'Dark'],
        auditBossId: 'raid_xenolord',
        auditTierKey: 'ultra',
        gearItems: [
          { labelZh: '传奇等离子步枪', iconPath: './icons/items/T_itemicon_Weapon_ElectricArcAssaultRifle.webp' },
          { labelZh: '多连发导弹', iconPath: './icons/items/T_itemicon_Weapon_MultiGuidedMissileLauncher.webp' },
          { labelZh: '金远古终局甲', iconPath: './icons/items/T_itemicon_Armor_AncientArmor.webp' },
        ],
        recommendedPals: [
          { speciesId: 'SnowTigerBeastMan', roleTagZh: '极杰诺/殁殃冰军团' },
          { speciesId: 'IceHorse', roleTagZh: '唤冬兽大范围冰域' },
          { speciesId: 'KingBahamut_Dragon', roleTagZh: '极贝菈龙火军团' },
          { speciesId: 'NightLady_Dark', roleTagZh: '极默世鹿暗军团' },
        ],
        tacticsZh: [
          '【极】石板高达 91% 减伤与 800~1300% 伤害倍率，军团慎带双刃圣剑(-30%防)，优先金刚之躯+鬼神+不死之身防团灭',
          '切勿在主基地插石板；统一换上「启示录 / 沙尘暴 / 缠根牢狱 / 光击阵 / 冰极冻域」多段果实并清掉陷阱技',
        ],
        rewardZh: '顶级终局词条蛋 · 满配团本验证 · 高阶个体值果实与核心',
      },
      {
        id: 'boss_hard_dragon',
        nameZh: '高难 · 灭星灾厄 泽娜拉 & 枯星龙（解锁【霸】钥匙）',
        levelLabel: 'Lv.100 · 单人 623.7 万血 · 55% 减伤 (等效 1,386 万)',
        locationZh: '世界树终局之巅（5 帕究极成品 · 2~4 人联机仅 +5%~15%）',
        categoryTag: '世界树钥匙',
        bossSpeciesId: 'WorldTreeDragon',
        bossElements: [],
        weakElements: [],
        auditBossId: 'endgame_world_tree_dragon',
        auditTierKey: 'hard',
        gearItems: [
          { labelZh: '传奇等离子步枪', iconPath: './icons/items/T_itemicon_Weapon_ElectricArcAssaultRifle.webp' },
          { labelZh: '毒箭（配吓丝妮-80%攻）', iconPath: './icons/items/T_itemicon_Weapon_BowGun_Poison.webp' },
          { labelZh: '金远古终局甲', iconPath: './icons/items/T_itemicon_Armor_AncientArmor.webp' },
          { labelZh: '防御血量腰带', iconPath: './icons/items/T_itemicon_Accessory_DFHP_1.webp' },
        ],
        recommendedPals: [
          { speciesId: 'LegendDeer', roleTagZh: '觉醒无敌盾光之雨' },
          { speciesId: 'WorldTreeDragon', roleTagZh: '双枯星龙恒稳态轮切' },
          { speciesId: 'NightLady_Dark', roleTagZh: '毒流核爆主C' },
          { speciesId: 'OniGhostGirl', roleTagZh: '敌攻-80%保命' },
          { speciesId: 'WhiteShieldDragon', roleTagZh: '80%护盾不断层' },
        ],
        tacticsZh: [
          'Lv.100 高难枯星龙为普通版 15 倍血量且带 55% 减伤（攻 500%），通关后才能解锁【霸】奥沧鲸！',
          '主流三解：① 觉醒默世鹿无敌盾贴脸光之雨+启示录；② 毒流贝菈配吓丝妮 -80% 敌攻；③ 双枯星龙恒稳态轮切',
        ],
        rewardZh: '解锁【霸】奥沧鲸挑战资格 · 终局顶配 5 帕检验',
      },
      {
        id: 'boss_supreme_whale',
        nameZh: '【霸】汪洋之主 · 奥沧鲸（解锁【霸】枯星龙）',
        levelLabel: 'Lv.80 · 单人 4,865 万血 · 25% 减伤 (等效 6,487 万)',
        locationZh: '海空终局竞技场（内置终端 15 帕轮换 + 随身 5 帕保命）',
        categoryTag: '终局「霸」首领',
        bossSpeciesId: 'KingWhale',
        bossElements: ['Water'],
        weakElements: ['Electricity'],
        auditBossId: 'endgame_king_whale',
        auditTierKey: 'supreme',
        gearItems: [
          { labelZh: '传奇等离子炮', iconPath: './icons/items/T_itemicon_Weapon_EnergyRocketLauncher.webp' },
          { labelZh: '苍穹突击步枪', iconPath: './icons/items/T_itemicon_Weapon_SkyAssaultRifle.webp' },
          { labelZh: '金远古终局甲', iconPath: './icons/items/T_itemicon_Armor_AncientArmor.webp' },
          { labelZh: '雷攻徽章', iconPath: './icons/items/T_itemicon_Accessory_Otomo_ATElectricity_ElementBoost_1.webp' },
        ],
        recommendedPals: [
          { speciesId: 'HadesBird_Electric', roleTagZh: '终端15帕飞行雷军团' },
          { speciesId: 'ThunderBird', roleTagZh: '飞行雷/多段补位' },
          { speciesId: 'WhiteShieldDragon', roleTagZh: '随身80%护盾' },
          { speciesId: 'LeafMomonga', roleTagZh: '随身濒死复活60%' },
          { speciesId: 'WindChimes_Ice', roleTagZh: '随身滑翔躲5波海啸' },
        ],
        tacticsZh: [
          '10 分钟需 ~8.1 万 DPS！靠竞技场内置帕鲁终端批量轮换 15 帕飞行雷系/多段果实军团灌伤（避开地面陆宠下水游动停火）',
          '随身带艾基鲁迦+达鼠泥(濒死复活)+冰缚灵(海啸升空)保人不死；2~4 人开黑血量仅 +5%~+15% (4人 5,595 万)，联机收益极大',
        ],
        rewardZh: '解锁【霸】枯星龙挑战入口 · 终局海空霸主荣耀',
      },
      {
        id: 'boss_supreme_dragon',
        nameZh: '【霸】灭星灾厄 · 泽娜拉 & 枯星龙（终局之巅）',
        levelLabel: 'Lv.120 · 单人 6,433 万血 · 55% 减伤 (等效 1.43 亿)',
        locationZh: '世界树终局竞技场（双批 15 帕轮换 + 30 秒破盾队 + 随身保命）',
        categoryTag: '终局「霸」首领',
        bossSpeciesId: 'WorldTreeDragon',
        bossElements: [],
        weakElements: [],
        auditBossId: 'endgame_world_tree_dragon',
        auditTierKey: 'supreme',
        gearItems: [
          { labelZh: '传奇等离子步枪', iconPath: './icons/items/T_itemicon_Weapon_ElectricArcAssaultRifle.webp' },
          { labelZh: '毒箭（降伤护军团）', iconPath: './icons/items/T_itemicon_Weapon_BowGun_Poison.webp' },
          { labelZh: '金远古终局甲', iconPath: './icons/items/T_itemicon_Armor_AncientArmor.webp' },
          { labelZh: '防御血量腰带', iconPath: './icons/items/T_itemicon_Accessory_DFHP_1.webp' },
        ],
        recommendedPals: [
          { speciesId: 'LegendDeer', roleTagZh: '双批15只默世鹿轮换' },
          { speciesId: 'WorldTreeDragon', roleTagZh: '恒稳态免伤骑/军团' },
          { speciesId: 'IceHorse', roleTagZh: '唤冬兽多段冰域' },
          { speciesId: 'WhiteShieldDragon', roleTagZh: '随身80%护盾' },
          { speciesId: 'LeafMomonga', roleTagZh: '随身濒死复活60%' },
        ],
        tacticsZh: [
          '核心杀招是「30 秒属性破盾机制」（破不掉直接团灭）：必须在箱内预编属性破盾队，出盾瞬间去终端一键批量换上！',
          '常规输出用 2 批 15 只满配默世鹿/高耐军团（光之雨 + 启示录 + 沙尘暴 + 缠根牢狱）靠终端收放刷新 CD；2~4 人联机血量仅 +5%~+15% (4人 7,398 万)',
        ],
        rewardZh: '1.1 终局最高难度完美通关认证',
      },
    ],
    keyPals: [
      { speciesId: 'LegendDeer', roleZh: '【霸】枯星龙双批 15 帕轮换核心（金刚+鬼神+不死+救世主）', investment: 'breed_4_passives', presetId: 'combat_legend_deer_army' },
      { speciesId: 'WorldTreeDragon', roleZh: '恒稳态骑乘免伤 & 200 三维终局主C', investment: 'breed_4_passives', presetId: 'combat_world_tree_dragon' },
      { speciesId: 'IceHorse', roleZh: '大范围冰域多段覆盖 + 冰天马高频冻结（兼冷却 7）', investment: 'breed_4_passives', presetId: 'combat_ice_horse' },
      { speciesId: 'LeafMomonga', roleZh: '起搏鼠鼠濒死自动复活 60% 血，双【霸】保命必带', investment: 'condense_4', presetId: 'support_leaf_momonga' },
    ],
    goalLineZh: '通关标志：征服【极】石板 → 高难枯星龙 → 【霸】奥沧鲸 → 【霸】枯星龙（双轨终端轮换 + 30 秒破盾）',
  },
];

export const ELEMENT_COUNTER_RULES: ElementCounterRule[] = [
  { attacker: 'Fire', strongAgainst: ['Leaf', 'Ice'], shortNoteZh: '双克制 · 点燃增伤' },
  { attacker: 'Water', strongAgainst: ['Fire'], shortNoteZh: '浸湿后放大雷/冰冻' },
  { attacker: 'Electricity', strongAgainst: ['Water'], shortNoteZh: '打奥沧鲸核心' },
  { attacker: 'Earth', strongAgainst: ['Electricity'], shortNoteZh: '沙尘暴打巨型多段' },
  { attacker: 'Leaf', strongAgainst: ['Earth'], shortNoteZh: '缠根牢狱巨型神技' },
  { attacker: 'Ice', strongAgainst: ['Dragon'], shortNoteZh: '唤冬兽大范围多段' },
  { attacker: 'Dragon', strongAgainst: ['Dark'], shortNoteZh: '打雪山/樱岛塔/贝菈一阶' },
  { attacker: 'Dark', strongAgainst: ['Normal'], shortNoteZh: '启示录(默示录)破血核心' },
  { attacker: 'Normal', strongAgainst: [], shortNoteZh: '光击阵/光之雨 T0 泛用' },
];
