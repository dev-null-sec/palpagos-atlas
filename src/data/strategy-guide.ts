import type { PalElementType } from '@/contracts/game-data';
import type { WorkbenchTab } from '@/views/OverviewView.vue';

export type GuideChapterId = 'roadmap' | 'breeding_pipeline' | 'combat_matrix' | 'base_books';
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
  jumpLabel?: string;
}

export interface GuideBossPalChip {
  speciesId: string;
  roleTagZh: string;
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
  gearItems: GuideIconChip[];
  recommendedPals: GuideBossPalChip[];
  tacticsZh: string[];
  rewardZh: string;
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
    shortTitle: '樱岛/天坠与解锁世界树',
    titleZh: '世界树前 · 樱岛、天坠、天阳乡与登岛钥匙「奥沧鲸」',
    actions: [
      {
        stepNo: '01',
        iconPath: './icons/base/oil_pump.webp',
        titleZh: '塑钢/六棱晶 + 外海刷应用技能书',
        cueZh: '海皇鲸+4★海月灵磁力打捞 + 天坠补给箱，转暗系满书打工',
        jumpTab: 'codex',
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
        nameZh: '高阶团本 · 【极】殁殃 & 【极】杰诺多兰',
        levelLabel: 'Lv.60 / Lv.65',
        locationZh: '独立团本空基地（15~20 只军团）',
        categoryTag: '石板团本',
        bossSpeciesId: 'DarkMechaDragon',
        bossElements: ['Dark', 'Dragon'],
        weakElements: ['Ice', 'Water', 'Earth'],
        checkOwnedSpeciesId: 'DarkMechaDragon',
        gearItems: [
          { labelZh: '等离子步枪', iconPath: './icons/items/T_itemicon_Weapon_ElectricArcAssaultRifle.webp' },
          { labelZh: '多连发导弹', iconPath: './icons/items/T_itemicon_Weapon_MultiGuidedMissileLauncher.webp' },
          { labelZh: '六棱晶甲', iconPath: './icons/items/T_itemicon_Armor_SFArmorHeat.webp' },
        ],
        recommendedPals: [
          { speciesId: 'SnowTigerBeastMan', roleTagZh: '冰系团本军团' },
          { speciesId: 'IceHorse', roleTagZh: '唤冬冰军团' },
          { speciesId: 'Anubis', roleTagZh: '殁殃二阶地军团' },
          { speciesId: 'NightLady_Dark', roleTagZh: '毒流核心' },
        ],
        tacticsZh: [
          '殁殃二阶段转雷：一阶水/地压血，转阶段换满地系军团集火',
          '杰诺多兰高频召小怪：玩家持等离子步枪/多连发优先清小怪保军团',
        ],
        rewardZh: '「永炎」「侵略者」顶级词条蛋 · 古代文明核心',
      },
      {
        id: 'boss_whale_unlock',
        nameZh: '奥莉(天阳乡 Lv.68) & 世界树钥匙「奥沧鲸」',
        levelLabel: 'Lv.68–70',
        locationZh: '天阳乡高塔 & 忘却孤岛祠堂（海空战）',
        categoryTag: '世界树钥匙',
        bossSpeciesId: 'KingWhale',
        bossElements: ['Water'],
        weakElements: ['Electricity'],
        saveBossAliases: ['SorajimaBoss', 'Tower_Sorajima'],
        checkOwnedSpeciesId: 'KingWhale',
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
          '奥沧鲸是纯水海空巨兽！地面站桩宠摸不到，用「空骑雷鸣鸟」或「人形电针妖转雷+等离子炮」打',
          '潜水水波起飞躲避，大海啸阶段顺上升气流飞空灌伤，血条清空立刻丢高阶球捕获',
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
    goalLineZh: '通关标志：Lv.70 · 捕获奥沧鲸 · 越过樱岛北红墙点亮世界树「圣绿麓原」传送点',
  },

  // ==================== 世界树后 · 阶段 5 ====================
  {
    id: 'post_1',
    era: 'post_world_tree',
    stageCode: '阶段 5',
    levelRange: 'Lv.68–75',
    minLv: 68,
    maxLv: 75,
    shortTitle: '世界树虹词与双蛋',
    titleZh: '世界树后 · 登岛防毒、7 大虹词与双蛋突变流水线',
    actions: [
      {
        stepNo: '01',
        iconPath: './icons/base/mat_salad.webp',
        titleZh: '备圣水抗毒 + 换「次元跳跃」空骑',
        cueZh: '带世界树词条防止世界树树木/矿石靠近消失',
        jumpTab: 'atlas',
        jumpLabel: '世界树图',
      },
      {
        stepNo: '02',
        iconPath: './icons/map/treasure_chest.webp',
        titleZh: '收 7 大世界树虹词 + 古代遗物植入体',
        cueZh: '抓世界树野生怪/巨蛋 + 回收遗物拿双刃圣剑/恶魔之手',
        jumpTab: 'codex',
        jumpLabel: '查词条源',
      },
      {
        stepNo: '03',
        iconPath: './icons/base/mat_egg.webp',
        titleZh: '建「双蛋 + 育婴师」超级配种基地',
        cueZh: '梁叶龙+雷云鹫+育婴师，喂蔬菜/豪华蛋糕，带笑魇猫捡双蛋',
        jumpTab: 'breeding',
        jumpLabel: '配种预设',
      },
      {
        stepNo: '04',
        iconPath: './icons/base/oil_pump.webp',
        titleZh: '恶魔之手换装暗系夜行满书队',
        cueZh: '4 槽工速 +245% 24h 永动，彻底解放资源与蛋糕产线',
        jumpTab: 'base',
        jumpLabel: '据点体检',
      },
    ],
    bosses: [
      {
        id: 'boss_worldtree_explore',
        nameZh: '世界树精英首领 & 「遗失的记忆」主线',
        levelLabel: 'Lv.70–75',
        locationZh: '世界树区域 · 圣绿麓原 → 树冠高地',
        categoryTag: '世界树钥匙',
        bossSpeciesId: 'LegendDeer',
        bossElements: ['Normal'],
        weakElements: ['Dark'],
        saveQuestId: 'WorldTree_Main_LostMemory',
        gearItems: [
          { labelZh: '苍穹突击步枪', iconPath: './icons/items/T_itemicon_Weapon_SkyAssaultRifle.webp' },
          { labelZh: '等离子步枪', iconPath: './icons/items/T_itemicon_Weapon_ElectricArcAssaultRifle.webp' },
          { labelZh: '远古终局甲', iconPath: './icons/items/T_itemicon_Armor_AncientArmor.webp' },
        ],
        recommendedPals: [
          { speciesId: 'LegendDeer', roleTagZh: '无敌盾探图骑' },
          { speciesId: 'WingGolem_Fire', roleTagZh: '丹烽单刷主力' },
          { speciesId: 'MonochromeQueen', roleTagZh: '人形射击队' },
          { speciesId: 'CatMage', roleTagZh: '无属+80%刷圣水' },
        ],
        tacticsZh: [
          '探图骑默世鹿（无敌盾+三段跳）或次元跳跃空涡龙，零暴毙且树矿不消失',
          '刷圣水与世界树素材切「配队页 · 爆率与特产工具」带异种双叠 +160%',
        ],
        rewardZh: '世界树树晶矿 · 古代遗物一次性植入体 · 终局「霸」前置',
      },
    ],
    keyPals: [
      { speciesId: 'LegendDeer', roleZh: '无敌盾+三段跳，终局跑图与打枯星龙核心', investment: 'breed_4_passives', presetId: 'mount_legend_deer' },
      { speciesId: 'NaughtyCat', roleZh: '75% 双蛋（博爱快生满 4★）', investment: 'condense_4', presetId: 'breed_naughty_cat_double_egg' },
      { speciesId: 'ThunderFluffyBird', roleZh: '据点孵蛋 +40%（配育婴师）', investment: 'breed_4_passives', presetId: 'breed_thunder_fluffy_hatch' },
      { speciesId: 'BlackMetalDragon', roleZh: '暗系采矿 7 + 恶魔手毕业', investment: 'breed_4_passives', presetId: 'work_black_metal_dragon' },
    ],
    goalLineZh: '通关标志：Lv.75 · 双蛋育婴基地成型 · 收齐世界树虹词与不死之身/特殊体质 · 满配 T0 果实',
  },

  // ==================== 世界树后 · 阶段 6 ====================
  {
    id: 'post_2',
    era: 'post_world_tree',
    stageCode: '阶段 6',
    levelRange: 'Lv.75–80',
    minLv: 75,
    maxLv: 80,
    shortTitle: '觉醒与「霸」毕业',
    titleZh: '世界树后 · Lv.80 觉醒满魂与双「霸」终局毕业',
    actions: [
      {
        stepNo: '01',
        iconPath: './icons/ui/T_itemicon_Accessory_TalentChecker.webp',
        titleZh: '拉满 Lv.80 + 4★ + 满 IV + 觉醒',
        cueZh: 'Lv.80 防等级压制，清掉所有「超自爆 / 僵直光束」陷阱技',
        jumpTab: 'teams',
        jumpLabel: '备战体检',
      },
      {
        stepNo: '02',
        iconPath: './icons/items/T_itemicon_Weapon_EnergyRocketLauncher.webp',
        titleZh: '攻克【霸】奥沧鲸（纯水海空战）',
        cueZh: '空骑雷鸣鸟 / 电针妖人形雷转 + 等离子炮远程灌伤',
      },
      {
        stepNo: '03',
        iconPath: './icons/items/T_itemicon_Weapon_BowGun_Poison.webp',
        titleZh: '攻克【霸】枯星龙（终局之巅）',
        cueZh: '默世鹿无敌盾光之雨轮椅流，或毒流贝菈露洁(-80%敌攻)',
      },
      {
        stepNo: '04',
        iconPath: './icons/items/T_itemicon_Material_Blueprint.webp',
        titleZh: '全岛雕像/图纸补漏 + 导出名片',
        cueZh: '按最近传送点收官 100% 收集，晒出 1.1 毕业一图流',
        jumpTab: 'overview',
        jumpLabel: '看总进度',
      },
    ],
    bosses: [
      {
        id: 'boss_supreme_whale',
        nameZh: '【霸】深海巨兽 · 奥沧鲸',
        levelLabel: 'Lv.80',
        locationZh: '海空终局挑战（纯水属性）',
        categoryTag: '终局「霸」首领',
        bossSpeciesId: 'KingWhale',
        bossElements: ['Water'],
        weakElements: ['Electricity'],
        gearItems: [
          { labelZh: '等离子炮', iconPath: './icons/items/T_itemicon_Weapon_EnergyRocketLauncher.webp' },
          { labelZh: '苍穹突击步枪', iconPath: './icons/items/T_itemicon_Weapon_SkyAssaultRifle.webp' },
          { labelZh: '远古终局甲', iconPath: './icons/items/T_itemicon_Armor_AncientArmor.webp' },
          { labelZh: '雷攻徽章', iconPath: './icons/items/T_itemicon_Accessory_Otomo_ATElectricity_ElementBoost_1.webp' },
        ],
        recommendedPals: [
          { speciesId: 'HadesBird_Electric', roleTagZh: '空骑雷转主C' },
          { speciesId: 'ScorpionMan_Electric', roleTagZh: '人形转雷+50%' },
          { speciesId: 'Kirin', roleTagZh: '雷克+40%' },
          { speciesId: 'MonochromeQueen', roleTagZh: '人形+80%' },
          { speciesId: 'WhiteShieldDragon', roleTagZh: '80%护盾' },
        ],
        tacticsZh: [
          '绝对不要用地面站桩帕鲁硬刚！骑雷鸣鸟滞空打雷技，或人形电针妖转雷+等离子炮远距离点射',
          '海啸水龙卷必吃上升气流起飞躲水波，进场前吃满森猛犸咖喱拉爆面板',
        ],
        rewardZh: '终局水空霸主通关联动材料 · 基地防空炮台终极检验',
      },
      {
        id: 'boss_supreme_dragon',
        nameZh: '【霸】世界树巨龙 · 枯星龙',
        levelLabel: 'Lv.80',
        locationZh: '世界树终局之巅（无/未知属性）',
        categoryTag: '终局「霸」首领',
        bossSpeciesId: 'WorldTreeDragon',
        bossElements: ['Normal'],
        weakElements: ['Dark'],
        gearItems: [
          { labelZh: '等离子步枪', iconPath: './icons/items/T_itemicon_Weapon_ElectricArcAssaultRifle.webp' },
          { labelZh: '毒箭（挂毒）', iconPath: './icons/items/T_itemicon_Weapon_BowGun_Poison.webp' },
          { labelZh: '远古终局甲', iconPath: './icons/items/T_itemicon_Armor_AncientArmor.webp' },
          { labelZh: '防御血量腰带', iconPath: './icons/items/T_itemicon_Accessory_DFHP_1.webp' },
        ],
        recommendedPals: [
          { speciesId: 'LegendDeer', roleTagZh: '觉醒无敌盾光之雨' },
          { speciesId: 'NightLady_Dark', roleTagZh: '毒流核爆主C' },
          { speciesId: 'ScorpionMan', roleTagZh: '毒伤+65%' },
          { speciesId: 'OniGhostGirl', roleTagZh: '敌攻-80%保命' },
          { speciesId: 'SleeveRabbit', roleTagZh: '伙伴CD-50%' },
        ],
        tacticsZh: [
          '主流双解：① 觉醒默世鹿瞬移贴脸「光之雨/启示录」放完立刻收球躲星光轰炸；② 毒流贝菈露洁挂毒令其攻击 -80% 稳杀',
          '飞空破盾阶段抢爆发，最后 10% 锁血狂暴留大招打完斩杀窗，每 15s 主动收放防 AI 卡住',
        ],
        rewardZh: '1.1 终局最高难度完美通关认证',
      },
    ],
    keyPals: [
      { speciesId: 'LegendDeer', roleZh: '打枯星龙轮椅核心（光之雨+无敌盾）', investment: 'breed_4_passives', presetId: 'mount_legend_deer' },
      { speciesId: 'NightLady_Dark', roleZh: '毒流核爆终局主C', investment: 'breed_4_passives', presetId: 'combat_night_lady_dark' },
      { speciesId: 'OniGhostGirl', roleZh: '中毒敌攻 -80% 高难保命真神', investment: 'condense_4' },
      { speciesId: 'WorldTreeDragon', roleZh: '200 三维面板天花板', investment: 'breed_4_passives', presetId: 'combat_world_tree_dragon' },
    ],
    goalLineZh: '通关标志：征服双 Lv.80「霸」首领 · 8 塔主招募与全收集 100% 毕业',
  },
];

export const ELEMENT_COUNTER_RULES: ElementCounterRule[] = [
  { attacker: 'Fire', strongAgainst: ['Leaf', 'Ice'], shortNoteZh: '双克制 · 点燃增伤' },
  { attacker: 'Water', strongAgainst: ['Fire'], shortNoteZh: '浸湿后放大雷伤' },
  { attacker: 'Electricity', strongAgainst: ['Water'], shortNoteZh: '打奥沧鲸核心' },
  { attacker: 'Earth', strongAgainst: ['Electricity'], shortNoteZh: '打雷恩/火山塔/殁殃二阶' },
  { attacker: 'Leaf', strongAgainst: ['Earth'], shortNoteZh: '缠绕联动引爆' },
  { attacker: 'Ice', strongAgainst: ['Dragon'], shortNoteZh: '打空涡龙/杰诺多兰' },
  { attacker: 'Dragon', strongAgainst: ['Dark'], shortNoteZh: '打雪山/樱岛塔/贝菈一阶' },
  { attacker: 'Dark', strongAgainst: ['Normal'], shortNoteZh: '打圣光骑士/枯星龙' },
  { attacker: 'Normal', strongAgainst: [], shortNoteZh: '光击阵/真空刃 T0 泛用' },
];
