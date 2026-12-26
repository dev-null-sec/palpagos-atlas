import type { PalElementType } from '@/contracts/game-data';
import type { WorkbenchTab } from '@/views/OverviewView.vue';
import type { EndgameDifficultyKey } from './endgame-bosses';

export type GuideChapterId = 'roadmap' | 'resource_plan' | 'breeding_pipeline' | 'combat_matrix' | 'base_books';
export type GuideEra = 'pre_world_tree' | 'post_world_tree';
export type PalInvestmentTier = 'catch_use' | 'condense_4' | 'breed_4_passives';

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
];

export const INVESTMENT_META: Record<PalInvestmentTier, { label: string; cls: string }> = {
  catch_use: { label: '抓来即用', cls: 'is-catch' },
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
        levelLabel: 'Lv.10–15',
        locationZh: '雷恩盗猎高塔 · 迎风丘陵',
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
          { speciesId: 'DrillGame', roleTagZh: '地系抗伤' },
          { speciesId: 'Boar', roleTagZh: '地系冲锋' },
          { speciesId: 'WeaselDragon', roleTagZh: '初期主力' },
        ],
        tacticsZh: [
          '绕塔内石柱卡视野躲激光，蓄力红光时按 E 收宠防吃满',
          '弓箭持续点暴电熊头部弱点触发硬直',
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
          { speciesId: 'FoxMage', roleTagZh: '火转破冰' },
          { speciesId: 'ElecCat', roleTagZh: '雷克企丸王' },
          { speciesId: 'DreamDemon', roleTagZh: '项圈后台输出' },
        ],
        tacticsZh: [
          '残血按 4 切「不攻击」防打死，绕背后丢球捕获',
          '企丸王初期全能浇水/手工/采矿/搬运，抓一只全基地提速',
        ],
        rewardZh: '开荒冰转神宠 + 全能打工头目',
      },
    ],
    keyPals: [
      { speciesId: 'WeaselDragon', roleZh: '骑乘冰转开荒主力', investment: 'catch_use' },
      { speciesId: 'HawkBird', roleZh: '首只空骑开传送点', investment: 'catch_use' },
      { speciesId: 'NaughtyCat', roleZh: '75% 捡双蛋（早抓）', investment: 'condense_4' },
      { speciesId: 'Cowpal', roleZh: '牧场产奶（蛋糕基石）', investment: 'breed_4_passives', presetId: 'breed_cowpal_ranch' },
    ],
    goalLineZh: '通关标志：Lv.20 · 第 2 矿基地运转 · 推掉佐伊高塔 · 解锁配种与孵蛋器',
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
        titleZh: '跨级合阿努比斯 + 梁叶龙',
        cueZh: '阿努比斯解放手工，梁叶龙给配种牧场提速 50%',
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
        titleZh: '推掉莉莉(草)与阿克塞尔(龙雷)',
        cueZh: '备齐耐寒/耐热金属甲与火/地系主力连推双塔',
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
        levelLabel: 'Lv.25–30',
        locationZh: '帕鲁保护团体高塔 · 雪山脚',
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
          { speciesId: 'FoxMage', roleTagZh: '召唤转火+50%' },
          { speciesId: 'Umihebi_Fire', roleTagZh: '火系高输出' },
          { speciesId: 'Ronin', roleTagZh: '平民火战' },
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
        levelLabel: 'Lv.38–40',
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
          { speciesId: 'Anubis', roleTagZh: '地系闪避主C' },
          { speciesId: 'IceWitch', roleTagZh: '召唤转冰+50%' },
          { speciesId: 'WeaselDragon', roleTagZh: '冰系副手' },
        ],
        tacticsZh: [
          '地系阿努比斯自带侧闪极克雷技，或用冰姬灵转冰猛打龙弱点',
          '看到举枪/跳砸立刻收球，防止主力吃满全段雷爆',
        ],
        rewardZh: '5 古代科技点 · 阿克塞尔招募支线前置',
      },
    ],
    keyPals: [
      { speciesId: 'Anubis', roleZh: '中期手工王 + 打火山塔', investment: 'catch_use' },
      { speciesId: 'FengyunDeeper', roleZh: '二段跳地下城神骑', investment: 'catch_use' },
      { speciesId: 'Plesiosaur', roleZh: '据点产蛋 +50%（配育婴师）', investment: 'breed_4_passives', presetId: 'breed_plesiosaur_egg_speed' },
      { speciesId: 'SakuraSaurus_Water', roleZh: '捡蛋 55% 变头目蛋', investment: 'condense_4' },
    ],
    goalLineZh: '通关标志：Lv.38 落地帕鲁手术台 · 悬赏/竞技场永久芯片换齐 · 连推莉莉与阿克塞尔',
  },

  // ==================== 世界树前 · 阶段 3 ====================
  {
    id: 'pre_3',
    era: 'pre_world_tree',
    stageCode: '阶段 3',
    levelRange: 'Lv.38–52',
    minLv: 38,
    maxLv: 52,
    shortTitle: '双塔与四大神兽',
    titleZh: '世界树前 · 沙漠/雪山双塔、四大神兽与初阶团本',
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
        titleZh: '推平马库斯(沙漠)与维克多(雪山)',
        cueZh: '旧主岛五塔全通，解锁全部主岛招募前置',
      },
      {
        stepNo: '03',
        iconPath: './icons/map/fast_travel.webp',
        titleZh: '按克制顺序收齐四大神兽',
        cueZh: '火抓唤冬兽 → 冰抓空涡龙 → 夜晚单挑圣光/混沌双骑',
        jumpTab: 'atlas',
        jumpLabel: '看点位',
      },
      {
        stepNo: '04',
        iconPath: './icons/base/palbox.webp',
        titleZh: '单独建「空基地」打贝菈露洁',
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
        levelLabel: 'Lv.45 / Lv.50',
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
          { speciesId: 'Umihebi', roleTagZh: '水系主C' },
          { speciesId: 'Umihebi_Fire', roleTagZh: '龙火打雪山塔' },
          { speciesId: 'JetDragon', roleTagZh: '龙系压制' },
        ],
        tacticsZh: [
          '马库斯(火)：布偶鲨转水 + 覆海龙速杀；维克多(暗)：限时紧，突击步枪猛打头',
          '维克多激光与全屏暗爆前摇明显，绕柱+收球保龙系主力',
        ],
        rewardZh: '古代科技点 · 主岛五塔全通',
      },
      {
        id: 'boss_four_legends',
        nameZh: '四大神兽（唤冬→空涡→双骑）',
        levelLabel: 'Lv.50–60',
        locationZh: '雪山 / 火山西 / 沙漠北',
        categoryTag: '四大神兽',
        bossSpeciesId: 'JetDragon',
        bossElements: ['Ice', 'Dragon', 'Dark'],
        weakElements: ['Fire', 'Ice', 'Dragon'],
        checkOwnedSpeciesId: 'JetDragon',
        subBossChecks: [
          { labelZh: '唤冬兽', labelEn: 'Frostallion', checkOwnedSpeciesId: 'IceHorse' },
          { labelZh: '空涡龙', labelEn: 'Jetragon', checkOwnedSpeciesId: 'JetDragon' },
          { labelZh: '圣光骑士', labelEn: 'Paladius', checkOwnedSpeciesId: 'SaintCentaur' },
          { labelZh: '混沌骑士', labelEn: 'Necromus', checkOwnedSpeciesId: 'BlackCentaur' },
        ],
        gearItems: [
          { labelZh: '火箭筒（强打断）', iconPath: './icons/items/T_itemicon_Weapon_Launcher_Default.webp' },
          { labelZh: '帕鲁金属甲', iconPath: './icons/items/T_itemicon_Armor_StealArmorHeat.webp' },
        ],
        recommendedPals: [
          { speciesId: 'Umihebi_Fire', roleTagZh: '火抓唤冬兽' },
          { speciesId: 'IceHorse', roleTagZh: '冰抓空涡龙' },
          { speciesId: 'JetDragon', roleTagZh: '打双骑主力' },
        ],
        tacticsZh: [
          '火箭筒可稳定击飞打断神兽大招，创造安全输出窗',
          '双骑务必「夜晚」趁混沌骑士睡觉拉走圣光骑士逐个捕获',
        ],
        rewardZh: '「传说」词条种马 · 传奇火箭筒/帕鲁甲图纸 · 全图最快空骑',
      },
      {
        id: 'boss_bellanoir',
        nameZh: '石板团本 · 贝菈露洁',
        levelLabel: 'Lv.50–55',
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
          { speciesId: 'JetDragon', roleTagZh: '一阶段龙军团' },
          { speciesId: 'Umihebi_Fire', roleTagZh: '二阶段火军团' },
          { speciesId: 'FoxMage', roleTagZh: '转火补刀' },
        ],
        tacticsZh: [
          '低血转二阶段变「冰属性」：开局 15 龙强攻，转阶段终端秒换火系军团',
          '开战前背包用金币塞满格子，防误捡碎片超重滚不动',
        ],
        rewardZh: '「魔女」专属词条蛋 · 古代文明核心 · 个体值果实',
      },
    ],
    keyPals: [
      { speciesId: 'JetDragon', roleZh: '全图最快空骑 + 传说源', investment: 'breed_4_passives', presetId: 'mount_jet_dragon' },
      { speciesId: 'NightLady_Dark', roleZh: '毒流核爆主C + 魔女源', investment: 'breed_4_passives', presetId: 'combat_night_lady_dark' },
      { speciesId: 'SharkKid', roleZh: '人形队 +20% 攻击挂件', investment: 'breed_4_passives', presetId: 'support_shark_blue_buff' },
      { speciesId: 'SharkKid_Fire', roleZh: '红小鲨独立物种 +20%', investment: 'breed_4_passives', presetId: 'support_shark_red_buff' },
    ],
    goalLineZh: '通关标志：收齐四大神兽 · 建成独立团本空基地 · 拿下首颗「魔女」贝菈露洁蛋',
  },

  // ==================== 世界树前 · 阶段 4 ====================
  {
    id: 'pre_4',
    era: 'pre_world_tree',
    stageCode: '阶段 4',
    levelRange: 'Lv.52–68',
    minLv: 52,
    maxLv: 68,
    shortTitle: '樱岛天坠 · 登树',
    titleZh: '世界树前 · 樱岛、天坠、天阳乡与登岛钥匙「奥沧鲸」',
    actions: [
      {
        stepNo: '01',
        iconPath: './icons/base/oil_pump.webp',
        titleZh: '塑钢/六棱晶 + 外海刷应用技能书',
        cueZh: '海皇鲸+4★海月灵磁力打捞 + 天坠补给箱，转暗系满书打工',
        jumpTab: 'codex',
        jumpSubTab: 'active',
        jumpLabel: '刷书渠道',
      },
      {
        stepNo: '02',
        iconPath: './icons/items/T_itemicon_Weapon_ElectricArcAssaultRifle.webp',
        titleZh: '成型首套 4★ 毕业战斗配队',
        cueZh: '人形双鲨 / 丹烽火队 / 毒流贝菈露洁三选一先做精',
        jumpTab: 'teams',
        jumpLabel: '抄毕业队',
      },
      {
        stepNo: '03',
        iconPath: './icons/map/tower_boss.webp',
        titleZh: '推樱岛、天坠、天阳乡三高塔',
        cueZh: '先关天坠防空塔与天阳乡 6 防御模块再进塔',
      },
      {
        stepNo: '04',
        iconPath: './icons/items/T_itemicon_Essential_WhaleWhistle.webp',
        titleZh: '吹「残响之笛」抓奥沧鲸登世界树',
        cueZh: '带奥沧鲸+空骑从樱岛北岸渡海，贴红墙拉高飞越登岛',
      },
    ],
    bosses: [
      {
        id: 'boss_saya_bjorn',
        nameZh: '纱夜(樱岛) & 比约恩 · 霜牙王(天坠)',
        levelLabel: 'Lv.55 / Lv.60',
        locationZh: '樱岛月花高塔 / 天坠高塔',
        categoryTag: '主线高塔',
        bossSpeciesId: 'SnowTigerBeastMan',
        bossElements: ['Dark', 'Ice'],
        weakElements: ['Dragon', 'Fire'],
        saveBossAliases: ['SakurajimaBoss', 'VikingBoss'],
        saveQuestId: 'Sub_TowerBossAwaken_VikingBoss',
        subBossChecks: [
          { labelZh: '纱夜', labelEn: 'Saya', saveBossAliases: ['SakurajimaBoss'], saveQuestId: 'Sub_TowerBossAwaken_SakurajimaBoss' },
          { labelZh: '比约恩', labelEn: 'Bjorn', saveBossAliases: ['VikingBoss'], saveQuestId: 'Sub_TowerBossAwaken_VikingBoss' },
        ],
        gearItems: [
          { labelZh: '激光步枪 / 加特林', iconPath: './icons/items/T_itemicon_Weapon_LaserRifle.webp' },
          { labelZh: '六棱晶盔甲', iconPath: './icons/items/T_itemicon_Armor_SFArmorCold.webp' },
          { labelZh: '塑钢盔甲', iconPath: './icons/items/T_itemicon_Armor_PlasticArmorCold.webp' },
        ],
        recommendedPals: [
          { speciesId: 'WingGolem_Fire', roleTagZh: '丹烽火C主攻' },
          { speciesId: 'MonochromeQueen', roleTagZh: '人形双鲨+80%' },
          { speciesId: 'FoxMage', roleTagZh: '转火克霜牙王' },
          { speciesId: 'WhiteShieldDragon', roleTagZh: '80%护盾保命' },
        ],
        tacticsZh: [
          '比约恩搭档为纯冰「霜牙王」，带丹烽火队或焰巫狐转火吃满 2× 克制',
          '霜牙王双爪裂冰带冻结，见抬手翻滚或收宠防被连秒',
        ],
        rewardZh: '古代科技点 · 1.1 比约恩/纱夜招募入队支线',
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
          { speciesId: 'SnowTigerBeastMan', roleTagZh: '冰系团本军团' },
          { speciesId: 'IceHorse', roleTagZh: '唤冬冰军团' },
          { speciesId: 'Anubis', roleTagZh: '殁殃二阶地军团' },
          { speciesId: 'Umihebi', roleTagZh: '殁殃一阶水军团' },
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
      { speciesId: 'HadesBird_Electric', roleZh: '打奥沧鲸空骑雷转 + 夜行发电', investment: 'breed_4_passives', presetId: 'work_hades_bird_electric' },
      { speciesId: 'MonochromeQueen', roleZh: '暗系手工8 + 人形 +80% 核心', investment: 'breed_4_passives', presetId: 'support_monochrome_buff' },
      { speciesId: 'PoseidonOrca', roleZh: '外海磁力打捞刷技能书水骑', investment: 'breed_4_passives', presetId: 'mount_poseidon_orca' },
      { speciesId: 'JellyfishGhost', roleZh: '海上打捞 +95%（刷书搭档）', investment: 'condense_4' },
    ],
    goalLineZh: '通关标志：Lv.70 · 捕获普通奥沧鲸 · 越过樱岛北红墙点亮世界树「圣绿麓原」传送点',
  },

  // ==================== 世界树后 · 阶段 5（刚满 Lv.80 初通：普通枯星龙 + 高难塔主 + 双蛋虹词） ====================
  {
    id: 'post_1',
    era: 'post_world_tree',
    stageCode: '阶段 5',
    levelRange: 'Lv.68–80',
    minLv: 68,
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
