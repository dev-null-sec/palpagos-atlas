import type { PalElementType } from '@/contracts/game-data';
import type { WorkbenchTab } from '@/views/OverviewView.vue';

export type GuideChapterId = 'roadmap' | 'breeding_pipeline' | 'combat_matrix' | 'base_books';
export type GuideEra = 'pre_world_tree' | 'post_world_tree';
export type PalInvestmentTier = 'catch_use' | 'condense_4' | 'breed_4_passives';

export interface GuideActionStep {
  stepNo: string;
  titleZh: string;
  tagZh: string;
  descZh: string;
  jumpTab?: WorkbenchTab;
  jumpLabel?: string;
}

export interface GuideBossPrepCard {
  id: string;
  nameZh: string;
  levelLabel: string;
  locationZh: string;
  categoryTag: '主线高塔' | '必抓野外头目' | '四大神兽' | '石板团本' | '世界树钥匙' | '终局「霸」首领';
  bossSpeciesId: string;
  bossElements: PalElementType[];
  weakElements: PalElementType[];
  /** 对应存档 player.defeatedBossIds 中的标识符（有命中则自动显示已击败） */
  saveBossAliases?: string[];
  /** 对应存档 player.questProgress 中的任务 ID */
  saveQuestId?: string;
  /** 若是必抓野外/神兽/解锁关键帕鲁，也可按已捕获计数判定完成 */
  checkOwnedSpeciesId?: string;
  gearZh: string;
  recommendedPalIds: string[];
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
  headlineZh: string;
  actions: GuideActionStep[];
  bosses: GuideBossPrepCard[];
  keyPals: GuideStagePal[];
  milestoneCheckZh: string;
}

export interface ElementCounterRule {
  attacker: PalElementType;
  strongAgainst: PalElementType[];
  noteZh: string;
}

export interface CakeTypeRow {
  nameZh: string;
  effectTagZh: string;
  useCaseZh: string;
}

export const GUIDE_CHAPTERS: Array<{ id: GuideChapterId; label: string }> = [
  { id: 'roadmap', label: '阶段闯关与 Boss 备战' },
  { id: 'breeding_pipeline', label: '配种与双蛋流水线' },
  { id: 'combat_matrix', label: '战斗克制与体系' },
  { id: 'base_books', label: '据点满书与技能书' },
];

export const INVESTMENT_META: Record<PalInvestmentTier, { label: string; cls: string }> = {
  catch_use: { label: '抓来即用', cls: 'is-catch' },
  condense_4: { label: '满 4★ 即可（免洗词条）', cls: 'is-condense' },
  breed_4_passives: { label: '值得洗 4 词条', cls: 'is-breed' },
};

export const CAKE_TYPES_1_1: CakeTypeRow[] = [
  { nameZh: '普通蛋糕', effectTagZh: '单蛋 · 常规配种', useCaseZh: '前期过度或随便生狗粮用。' },
  { nameZh: '蔬菜蛋糕', effectTagZh: '一次产 2 颗蛋（双蛋）', useCaseZh: '日常量产与浓缩狗粮主力！配随身 4★ 笑魇猫捡蛋效率直接翻倍。' },
  { nameZh: '蘑菇蛋糕', effectTagZh: '提高子代个体值 (IV)', useCaseZh: '冲 300 满个体值毕业战宠胚子时使用。' },
  { nameZh: '豪华蔬菜蛋糕', effectTagZh: '提高突变蛋与成长概率', useCaseZh: '专门刷 1.0/1.1 突变蛋（首领体型 + 双彩突变词条 + 初始觉醒）必备。' },
  { nameZh: '特制蛋糕', effectTagZh: '提高多词条继承概率', useCaseZh: '父母已提纯、冲刺最后一步 4 毕业词条合成时使用，大幅省蛋。' },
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
    shortTitle: '开荒与雷恩高塔',
    titleZh: '世界树前 · 开荒起步与金属矿基地',
    headlineZh: '先靠 12 捕光速升到 15~20 级，建好金属矿分基地、抓好代步坐骑，再推掉第一座雷恩高塔。',
    actions: [
      {
        stepNo: '01',
        titleZh: '每种帕鲁抓 12 只冲级',
        tagZh: 'Lv.1–15 最快经验',
        descZh: '初期别硬刚高级怪，沿途棉悠悠/捣蛋猫/翠叶鼠各抓满 12 只，直接跳级解锁全套初期科技。',
        jumpTab: 'codex',
        jumpLabel: '查 12 捕进度',
      },
      {
        stepNo: '02',
        titleZh: '建第 2 据点专挖金属矿',
        tagZh: '据点终端 Lv.10',
        descZh: '找到 6~8 块密集金属矿平地拍第 2 终端，配矿宠 + 饲料箱彻底告别手敲矿石。',
        jumpTab: 'base',
        jumpLabel: '体检据点',
      },
      {
        stepNo: '03',
        titleZh: '抓空骑 + 笑魇猫（双蛋）',
        tagZh: 'Lv.15–19 必抓',
        descZh: 'Lv.15 解锁疾风隼鞍具开图，Lv.19 建配种牧场并提早把「笑魇猫（捡双蛋）」抓到手。',
        jumpTab: 'atlas',
        jumpLabel: '地图找传送点',
      },
      {
        stepNo: '04',
        titleZh: '推掉雷恩高塔拿古代科技点',
        tagZh: 'Lv.12–18 挑战',
        descZh: '带三连弓 + 地系帕鲁打完佐伊，拿古代科技点立刻解锁孵蛋器与抓钩枪。',
      },
    ],
    bosses: [
      {
        id: 'boss_zoe',
        nameZh: '佐伊 & 暴电熊（雷恩盗猎高塔）',
        levelLabel: 'Lv.10–15',
        locationZh: '初始台地 · 迎风丘陵',
        categoryTag: '主线高塔',
        bossSpeciesId: 'ElecPanda',
        bossElements: ['Electricity'],
        weakElements: ['Earth'],
        saveBossAliases: ['GrassBoss', 'Tower_Grass'],
        saveQuestId: 'Sub_TowerBossAwaken_GrassBoss',
        gearZh: '三连弓 / 十字弓 + 金属头盔与护甲 + 普通护盾',
        recommendedPalIds: ['DrillGame', 'Boar', 'WeaselDragon'],
        tacticsZh: [
          '暴电熊起手激光和爪击前摇很长，躲在塔内石柱后卡视野即可无伤躲技能。',
          '看到帕鲁头顶冒感叹号/蓄力红光时立刻按 E 收球躲避，再放出来继续吃地系 2× 伤害。',
        ],
        rewardZh: '5 点古代科技点 + 开启佐伊 1.1 招募支线前置',
      },
      {
        id: 'boss_chillet_penking',
        nameZh: '疾旋鼬 & 企丸王（开荒双必抓头目）',
        levelLabel: 'Lv.11 / Lv.15',
        locationZh: '初始台地北部 / 封印领域',
        categoryTag: '必抓野外头目',
        bossSpeciesId: 'WeaselDragon',
        bossElements: ['Ice', 'Dragon'],
        weakElements: ['Fire'],
        checkOwnedSpeciesId: 'WeaselDragon',
        gearZh: '火弓 / 十字弓 + 帕鲁球 / 高级球 + 火系小宠压血',
        recommendedPalIds: ['FoxMage', 'PinkCat'],
        tacticsZh: [
          '残血时按 4 把帕鲁切「不攻击」防打死，绕背后丢球提高捕获率。',
          '企丸王每天刷新，初期全能浇水/手工作业/采矿/搬运，抓 1 只全基地提速。',
        ],
        rewardZh: '疾旋鼬（初期骑乘冰转神宠）+ 企丸王（初期全能打工兼火系掉落 +80%）',
      },
    ],
    keyPals: [
      { speciesId: 'WeaselDragon', roleZh: '初期冰转骑战主力', investment: 'catch_use' },
      { speciesId: 'CaptainPenguin', roleZh: '初期全能打工 / 后期火系掉率', investment: 'catch_use' },
      { speciesId: 'HawkBird', roleZh: '第一只轻便空骑开图', investment: 'catch_use' },
      { speciesId: 'NaughtyCat', roleZh: '双蛋神宠（早抓早攒浓缩）', investment: 'condense_4' },
      { speciesId: 'Cowpal', roleZh: '牧场产奶（蛋糕基石）', investment: 'breed_4_passives', presetId: 'breed_cowpal_ranch' },
    ],
    milestoneCheckZh: '本阶段毕业标准：角色 Lv.20、第 2 金属矿基地运转、推掉佐伊高塔、解锁孵蛋器与配种牧场。',
  },

  // ==================== 世界树前 · 阶段 2 ====================
  {
    id: 'pre_2',
    era: 'pre_world_tree',
    stageCode: '阶段 2',
    levelRange: 'Lv.20–38',
    minLv: 20,
    maxLv: 38,
    shortTitle: '工业化与帕鲁手术台',
    titleZh: '世界树前 · 精炼金属、中期配种与 Lv.38 手术台',
    headlineZh: '合出阿努比斯/覆海龙/腾炎龙解放据点，推掉自由与永炎双塔，在 Lv.38 落地「帕鲁手术台」彻底告别盲赌词条。',
    actions: [
      {
        stepNo: '01',
        titleZh: '跨级配出阿努比斯与梁叶龙',
        tagZh: 'Lv.19–36 核心配种',
        descZh: '用「配种公式正反查」直接合出阿努比斯（手工/搬运）、覆海龙、腾炎龙，以及配种产蛋加速「梁叶龙」。',
        jumpTab: 'breeding',
        jumpLabel: '查配种公式',
      },
      {
        stepNo: '02',
        titleZh: '搭起蛋糕三巨头 + 技能果实农园',
        tagZh: '量产基建',
        descZh: '牧场放波霸牛+皮皮鸡+骑士蜂稳供蛋糕；农园种无/火/冰普通果实，尽早赌第 3 槽出 T0「光击阵 / 流火 / 冰极冻域」。',
        jumpTab: 'codex',
        jumpLabel: '看农园突变表',
      },
      {
        stepNo: '03',
        titleZh: '推掉莉莉与阿克塞尔双高塔',
        tagZh: 'Lv.25–38 推塔',
        descZh: '穿耐寒/耐热金属甲配手枪/单发步枪与火/地系主力，连推雪山脚与黑曜火山两座高塔。',
      },
      {
        stepNo: '04',
        titleZh: 'Lv.38 立刻建造帕鲁手术台',
        tagZh: '质变里程碑',
        descZh: '去小型聚落悬赏官换「工匠精神/顽强肉体/脑筋」芯片、竞技场换「沉着冷静/运动健将/无限精力」永久芯片！',
        jumpTab: 'breeding',
        jumpLabel: '体验手术台提示',
      },
    ],
    bosses: [
      {
        id: 'boss_lily',
        nameZh: '莉莉 & 百合女王（自由帕鲁同盟高塔）',
        levelLabel: 'Lv.25–30',
        locationZh: '帕洛斯北部 · 寒风呼啸之岛雪山脚',
        categoryTag: '主线高塔',
        bossSpeciesId: 'LilyQueen',
        bossElements: ['Leaf'],
        weakElements: ['Fire'],
        saveBossAliases: ['Lily', 'ForestBoss', 'Tower_Forest'],
        saveQuestId: 'Sub_TowerBossAwaken_Lily',
        gearZh: '耐寒金属甲 + 手枪 / 单发步枪 / 火弩 + 超级护盾',
        recommendedPalIds: ['Umihebi_Fire', 'FoxMage', 'Ronin'],
        tacticsZh: [
          '入场前务必穿耐寒甲；百合女王吃火属性 2× 克制且怕点燃持续掉血。',
          '带焰巫狐召唤转火属性用枪点射头部，配腾炎龙/浪刃武士轻松速杀。',
        ],
        rewardZh: '5 点古代科技点 + 莉莉 1.1 招募支线前置',
      },
      {
        id: 'boss_axel',
        nameZh: '阿克塞尔 & 波鲁杰克斯（永炎兄弟会高塔）',
        levelLabel: 'Lv.38–40',
        locationZh: '黑曜火山 · 火山口高塔',
        categoryTag: '主线高塔',
        bossSpeciesId: 'ThunderDragonMan',
        bossElements: ['Dragon', 'Electricity'],
        weakElements: ['Ice', 'Earth'],
        saveBossAliases: ['ElectricBoss', 'Tower_Electric'],
        saveQuestId: 'Sub_TowerBossAwaken_ElectricBoss',
        gearZh: '耐热精炼金属甲 + 泵动式霰弹枪 / 单发步枪 + 超级护盾',
        recommendedPalIds: ['Anubis', 'WeaselDragon', 'IceWitch'],
        tacticsZh: [
          '波鲁杰克斯为龙+雷双属，同时弱冰与地！地系阿努比斯自带回避动作，扛伤打输出极稳。',
          '躲开它的跳砸落雷与直线雷枪，及时收球防主力吃满全段雷击。',
        ],
        rewardZh: '5 点古代科技点 + 阿克塞尔 1.1 招募支线前置',
      },
    ],
    keyPals: [
      { speciesId: 'Anubis', roleZh: '中期手工/采矿/搬运+打火山塔主力', investment: 'catch_use' },
      { speciesId: 'FengyunDeeper', roleZh: '二段跳地骑，扫地下城不卡门', investment: 'catch_use' },
      { speciesId: 'Plesiosaur', roleZh: '据点产蛋加速 +50%（配种必配）', investment: 'breed_4_passives', presetId: 'breed_plesiosaur_egg_speed' },
      { speciesId: 'Umihebi_Fire', roleZh: '中期烧炉 + 打百合女王火系主力', investment: 'catch_use' },
      { speciesId: 'SakuraSaurus_Water', roleZh: '捡蛋 55% 变头目蛋（与笑魇猫同带）', investment: 'condense_4' },
    ],
    milestoneCheckZh: '本阶段毕业标准：角色 Lv.38、帕鲁手术台 + 悬赏/竞技场芯片落地、蛋糕三巨头与农园运转、推掉莉莉与阿克塞尔高塔。',
  },

  // ==================== 世界树前 · 阶段 3 ====================
  {
    id: 'pre_3',
    era: 'pre_world_tree',
    stageCode: '阶段 3',
    levelRange: 'Lv.38–52',
    minLv: 38,
    maxLv: 52,
    shortTitle: '沙漠雪山塔与四大神兽',
    titleZh: '世界树前 · 突击步枪、四大神兽与初阶石板团本',
    headlineZh: '推平沙漠与雪山高塔，逐个拿下四大神兽（收传奇设计图 + 「传说」词条种马），开始备战初阶石板团本。',
    actions: [
      {
        stepNo: '01',
        titleZh: '换装突击步枪 / 火箭筒与帕鲁金属甲',
        tagZh: 'Lv.45–50 装备跃迁',
        descZh: '做出突击步枪/泵动霰弹枪、耐热/耐寒帕鲁金属甲与终极护盾，刷第一批传奇设计图（焰煌/唤冬兽/空涡龙）。',
        jumpTab: 'palbox',
        jumpLabel: '查缺失传奇图纸',
      },
      {
        stepNo: '02',
        titleZh: '推掉马库斯（沙漠）与维克多（雪山）高塔',
        tagZh: 'Lv.45 / Lv.50',
        descZh: '沙漠塔弱水、雪山塔弱龙；打完维克多标志着旧主岛五塔全部通关。',
      },
      {
        stepNo: '03',
        titleZh: '顺序捕获四大神兽拿「传说」词条',
        tagZh: '唤冬→空涡→双骑',
        descZh: '先用火队/火箭筒打唤冬兽，再用唤冬兽打空涡龙，最后拿空涡龙打圣光/混沌双骑，凑齐顶级空骑与「传说」词条源。',
        jumpTab: 'atlas',
        jumpLabel: '地图定位神兽',
      },
      {
        stepNo: '04',
        titleZh: '建独立「石板团本专用空基地」',
        tagZh: '防拆主基地！',
        descZh: '绝对不要在主基地召唤石板 Boss！找空旷平地单独拍 1 个空终端，专放 15 只战斗宠群殴贝菈诺娃 / 贝菈露洁。',
        jumpTab: 'teams',
        jumpLabel: '体检团本军团',
      },
    ],
    bosses: [
      {
        id: 'boss_marcus_victor',
        nameZh: '马库斯(沙漠塔 Lv.45) & 维克多(雪山塔 Lv.50)',
        levelLabel: 'Lv.45 / Lv.50',
        locationZh: '干燥沙漠 / 白银灵峰雪山顶',
        categoryTag: '主线高塔',
        bossSpeciesId: 'BlackGriffon',
        bossElements: ['Fire', 'Dark'],
        weakElements: ['Water', 'Dragon'],
        saveBossAliases: ['DesertBoss', 'SnowBoss', 'SnowyMountainBoss'],
        saveQuestId: 'Sub_TowerBossAwaken_SnowBoss',
        gearZh: '耐热/耐寒帕鲁金属甲 + 突击步枪 / 泵动霰弹枪 + 高阶护盾 + 攻击挂坠',
        recommendedPalIds: ['Umihebi', 'JetDragon', 'Umihebi_Fire', 'StuffedShark'],
        tacticsZh: [
          '打马库斯(荷鲁斯/火)：布偶鲨召唤转水 + 覆海龙/潮涌迸发压制，注意荷鲁斯俯冲火圈。',
          '打维克多(异构格里芬/暗)：10 分钟限时紧，务必带龙系主力(腾炎龙/空涡龙)配突击步枪猛点弱点头部，躲开大范围暗激光。',
        ],
        rewardZh: '古代科技点 + 马库斯/维克多 1.1 招募支线前置',
      },
      {
        id: 'boss_four_legends',
        nameZh: '四大神兽（唤冬兽 → 空涡龙 → 圣光/混沌双骑）',
        levelLabel: 'Lv.50–60',
        locationZh: '白银灵峰 / 黑曜火山西 / 干燥沙漠北',
        categoryTag: '四大神兽',
        bossSpeciesId: 'JetDragon',
        bossElements: ['Ice', 'Dragon', 'Dark'],
        weakElements: ['Fire', 'Ice', 'Dragon'],
        checkOwnedSpeciesId: 'JetDragon',
        gearZh: '火箭筒（打断硬直极强）+ 传奇球以上 + 耐寒/耐热帕鲁甲',
        recommendedPalIds: ['Umihebi_Fire', 'IceHorse', 'JetDragon', 'BlackCentaur'],
        tacticsZh: [
          '攻略闭环：火系抓唤冬兽(冰) → 唤冬兽(冰)克制抓空涡龙(龙) → 夜晚趁混沌骑士睡觉拉走圣光骑士逐个击破，避免双骑混战！',
          '每只神兽必带「传说」词条且掉落顶级传奇设计图（火箭筒/耐寒甲/突击步枪），建议反复刷。',
        ],
        rewardZh: '「传说」词条种马 + 空涡龙全图最快空骑 + 传奇火箭筒/帕鲁甲设计图',
      },
      {
        id: 'boss_bellanoir',
        nameZh: '石板团本 · 贝菈诺娃 / 贝菈露洁',
        levelLabel: 'Lv.30 / Lv.50–55',
        locationZh: '独立召唤空基地（石板祭坛）',
        categoryTag: '石板团本',
        bossSpeciesId: 'NightLady_Dark',
        bossElements: ['Dark'],
        weakElements: ['Dragon', 'Fire'],
        checkOwnedSpeciesId: 'NightLady_Dark',
        gearZh: '独立空基地放 15 只龙/火系高星宠 + 突击步枪/火箭筒 + 冰/火转属宠',
        recommendedPalIds: ['JetDragon', 'Umihebi_Fire', 'FoxMage', 'SharkKid'],
        tacticsZh: [
          '贝菈露洁血量压低后会进入二阶段转「冰属性」！开局 15 只龙系强攻，转阶段立刻在终端一键换火系宠集火斩杀。',
          '打完掉落的蛋孵化出带「魔女（暗/冰+30%）」词条的贝菈露洁，是顶级暗系主 C 与团本主力。',
        ],
        rewardZh: '「魔女」专属词条蛋 + 古代文明核心 + 个体值果实 / 技能果实',
      },
    ],
    keyPals: [
      { speciesId: 'JetDragon', roleZh: '全图最快空骑 + 传说词条源', investment: 'breed_4_passives', presetId: 'mount_jet_dragon' },
      { speciesId: 'IceHorse', roleZh: '冰系战神 + 克制龙系打空涡龙', investment: 'catch_use' },
      { speciesId: 'NightLady_Dark', roleZh: '噩梦主C + 魔女词条源', investment: 'breed_4_passives', presetId: 'combat_night_lady_dark' },
      { speciesId: 'SharkKid', roleZh: '人形队 +20% 攻击挂件（早攒 4★）', investment: 'breed_4_passives', presetId: 'support_shark_blue_buff' },
      { speciesId: 'SharkKid_Fire', roleZh: '人形队独立物种 +20% 攻击挂件', investment: 'breed_4_passives', presetId: 'support_shark_red_buff' },
    ],
    milestoneCheckZh: '本阶段毕业标准：角色 Lv.52、收齐空涡龙与唤冬兽、通关雪山高塔、建成独立团本空基地并拿下首颗贝菈露洁蛋。',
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
    titleZh: '世界树前 · 樱岛、天坠、外海油田与登岛钥匙「奥沧鲸」',
    headlineZh: '完成塑钢/六棱晶/暗系满书转型，成型第一套毕业配队，打穿樱岛/天坠/天阳乡三塔与团本，捕获「奥沧鲸」拿到世界树入场券！',
    actions: [
      {
        stepNo: '01',
        titleZh: '塑钢/原油/六棱晶工业化 + 刷应用技能书',
        tagZh: 'Lv.50–65 核心基建',
        descZh: '采油机配大型发电机；用「海皇鲸 + 4★ 海月灵」扫外海磁力打捞 + 天坠补给箱狂刷应用技能书，把据点逐步换成暗系夜行满书队。',
        jumpTab: 'codex',
        jumpLabel: '看技能书 5 大刷法',
      },
      {
        stepNo: '02',
        titleZh: '专精一套 4★ 毕业战斗配队',
        tagZh: '人形 / 帕鲁二选一',
        descZh: '先集中资源把「墨罗娜双鲨」或「丹烽铁血火队」做满 4★ 浓缩与 T0 果实，打高塔与外海大油田质变。',
        jumpTab: 'teams',
        jumpLabel: '照抄毕业配队',
      },
      {
        stepNo: '03',
        titleZh: '推樱岛、天坠与天阳乡三座高阶高塔',
        tagZh: 'Lv.55 / 60 / 68',
        descZh: '先关掉天坠防空塔与天阳乡 6 处防御模块再挑战高塔；顺带攻略【极】殁殃与【极】杰诺多兰团本拿「永炎/侵略者」词条。',
      },
      {
        stepNo: '04',
        titleZh: '做结界主线捕获「奥沧鲸」解锁世界树',
        tagZh: '进入世界树硬门槛',
        descZh: '清完天阳乡 6 处封印并捕获奥沧鲸 → 带上它与一只飞行宠去樱岛北岸渡海，贴近红色空气墙切空骑拉高越墙登岛！',
      },
    ],
    bosses: [
      {
        id: 'boss_saya_bjorn',
        nameZh: '纱夜(樱岛 Lv.55) & 比约恩(天坠 Lv.60)',
        levelLabel: 'Lv.55 / Lv.60',
        locationZh: '樱岛月花高塔 / 天坠之地高塔',
        categoryTag: '主线高塔',
        bossSpeciesId: 'WhiteTiger',
        bossElements: ['Dark', 'Ice'],
        weakElements: ['Dragon', 'Fire'],
        saveBossAliases: ['SakurajimaBoss', 'VikingBoss'],
        saveQuestId: 'Sub_TowerBossAwaken_VikingBoss',
        gearZh: '塑钢甲 / 六棱晶甲 + 激光步枪 / 加特林 / 多连发导弹 + 终极护盾',
        recommendedPalIds: ['WingGolem_Fire', 'MonochromeQueen', 'FoxMage', 'JetDragon'],
        tacticsZh: [
          '打纱夜(辉月伊)：龙系主力配合激光步枪集火，躲开追踪月轮与激光扫射。',
          '打比约恩(冰棘兽)：全图最高压的旧大陆高塔之一，带「墨罗娜双鲨 + 焰巫狐转火」或「丹烽铁血火队」吃满火系 2× 克制，务必带足弹药与艾基鲁迦护盾！',
        ],
        rewardZh: '古代科技点 + 纱夜/比约恩 1.1 招募支线前置',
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
        gearZh: '15~20 只 4★ 冰/水/地系军团（统一吃光击阵/冰极冻域/流火）+ 基地 1 只奥沧鲸炮台',
        recommendedPalIds: ['SnowTigerBeastMan', 'IceHorse', 'Anubis', 'Umihebi'],
        tacticsZh: [
          '【极】殁殃二阶段转雷属：一阶段水/地压血，转阶段全换地系(阿努比斯/双骑)斩杀。',
          '【极】杰诺多兰高频召小怪并全场横扫激光：准备霜牙王/唤冬兽冰系军团，玩家优先清小怪保住军团血线。',
        ],
        rewardZh: '「永炎」「侵略者」顶级词条蛋 + 大量古代文明核心',
      },
      {
        id: 'boss_sky_tower_whale',
        nameZh: '天阳乡高塔(Lv.68) & 世界树钥匙「奥沧鲸」',
        levelLabel: 'Lv.68–70',
        locationZh: '天阳乡高塔 & 外海封印主线',
        categoryTag: '世界树钥匙',
        bossSpeciesId: 'KingWhale',
        bossElements: ['Water', 'Dragon'],
        weakElements: ['Electricity', 'Ice'],
        saveBossAliases: ['SorajimaBoss', 'Tower_Sorajima'],
        checkOwnedSpeciesId: 'KingWhale',
        gearZh: '六棱晶甲 + 毕业能量/连发步枪 + 雷/冰转属人形队或满配帕鲁队',
        recommendedPalIds: ['ThunderDragonMan', 'ScorpionMan_Electric', 'IceWitch', 'WhiteShieldDragon'],
        tacticsZh: [
          '先关闭天阳乡 6 个防御模块再进高塔（塔主弱冰/雷）；随后清完 6 处结界封印捕获奥沧鲸。',
          '抓到奥沧鲸后，队里带「奥沧鲸 + 空涡龙」，从樱岛北部海岸向世界树方向渡海，撞到红墙时切空涡龙向上飞越即可解锁「圣绿麓原」传送点！',
        ],
        rewardZh: '正式解锁 1.0/1.1 世界树终局区域 + 解锁据点防空炮台奥沧鲸',
      },
    ],
    keyPals: [
      { speciesId: 'MonochromeQueen', roleZh: '暗系手工8 + 人形体系 +80% 核心', investment: 'breed_4_passives', presetId: 'support_monochrome_buff' },
      { speciesId: 'WingGolem_Fire', roleZh: '单刷高塔最省心火系主C（+210%）', investment: 'breed_4_passives', presetId: 'combat_wing_golem_fire' },
      { speciesId: 'PoseidonOrca', roleZh: '极速水骑（外海打捞技能书必备）', investment: 'breed_4_passives', presetId: 'mount_poseidon_orca' },
      { speciesId: 'JellyfishGhost', roleZh: '海上打捞道具 +95%（刷书搭档）', investment: 'condense_4' },
      { speciesId: 'KingWhale', roleZh: '登世界树钥匙 + 基地团本炮台', investment: 'breed_4_passives', presetId: 'support_king_whale_turret' },
    ],
    milestoneCheckZh: '本阶段毕业标准：角色 Lv.68、应用技能书换装暗系夜行打工、推完天阳乡高塔、捕获奥沧鲸并越墙点亮世界树首个传送点！',
  },

  // ==================== 世界树后 · 阶段 5 ====================
  {
    id: 'post_1',
    era: 'post_world_tree',
    stageCode: '阶段 5',
    levelRange: 'Lv.68–75',
    minLv: 68,
    maxLv: 75,
    shortTitle: '世界树开荒与虹词突变',
    titleZh: '世界树后 · 环境防毒、世界树 7 大虹词与双蛋突变流水线',
    headlineZh: '真正踏入 1.0/1.1 终局内容：解决世界树毒气/孢子与树矿消失机制，收集世界树虹词 + 突变词条，把配种与打工全部升级到 1.1 毕业形态。',
    actions: [
      {
        stepNo: '01',
        titleZh: '备好抗毒/抗孢与「次元跳跃」跑图骑',
        tagZh: '登岛第一件事',
        descZh: '世界树有致命毒气、爆炸孢子，且无世界树词条靠近树/矿会消失！备好世界树圣水/防毒手段，尽快拿到首个世界树词条打在空涡龙/默世鹿上。',
        jumpTab: 'atlas',
        jumpLabel: '切世界树图层',
      },
      {
        stepNo: '02',
        titleZh: '收齐 7 大世界树虹词 & 4 大突变词条',
        tagZh: '古代遗物 / 突变蛋',
        descZh: '抓世界树野生怪/捡野生巨蛋，并回收古代遗物拿一次性植入体（双刃圣剑/恶魔之手/次元跳跃/破坏神）；用豪华蔬菜蛋糕刷突变蛋拿不死之身/特殊体质/育婴师。',
        jumpTab: 'codex',
        jumpLabel: '查词条获取途径',
      },
      {
        stepNo: '03',
        titleZh: '升级「双蛋 + 育婴师」超级配种基地',
        tagZh: '效率翻 4 倍',
        descZh: '据点放 4★ 梁叶龙(产蛋+50%) + 4★ 雷云鹫(孵蛋+40%)配「育婴师(+30%)」，箱里喂蔬菜/豪华蛋糕，随身带 4★ 笑魇猫(75%双蛋)+海誓龙(55%头目蛋)捡蛋！',
        jumpTab: 'breeding',
        jumpLabel: '套用配种基地预设',
      },
      {
        stepNo: '04',
        titleZh: '推进世界树主线「遗失的记忆」与刷圣水',
        tagZh: '主线 + 资源',
        descZh: '需要大量世界树圣水与野怪素材时，切「配队页 · 刷材与工具」按怪物属性带异种双叠 +160%（如暗巫猫+狱阎王）。',
        jumpTab: 'teams',
        jumpLabel: '看属性双叠爆率',
      },
    ],
    bosses: [
      {
        id: 'boss_worldtree_explore',
        nameZh: '世界树精英首领与「遗失的记忆」主线攻坚',
        levelLabel: 'Lv.70–75',
        locationZh: '世界树区域（圣绿麓原 → 树冠高地）',
        categoryTag: '世界树钥匙',
        bossSpeciesId: 'LegendDeer',
        bossElements: ['Leaf', 'Normal'],
        weakElements: ['Fire', 'Dark'],
        saveQuestId: 'WorldTree_Main_LostMemory',
        gearZh: '世界树高阶护甲 + 抗毒/圣水消耗品 + 满配毕业武器 + 艾基鲁迦护盾',
        recommendedPalIds: ['WingGolem_Fire', 'LegendDeer', 'MonochromeQueen', 'BlueSkyDragon'],
        tacticsZh: [
          '探图骑「默世鹿」（无敌盾+三段跳）或带「次元跳跃」空涡龙，防树矿靠近消失且零暴毙风险。',
          '优先收齐「恶魔之手」升级暗系打工队、「双刃圣剑 + 不死之身」升级战宠，再挑战 Lv.80「霸」首领。',
        ],
        rewardZh: '世界树树晶矿 + 古代遗物一次性植入体 + 开启终局「霸」首领挑战',
      },
    ],
    keyPals: [
      { speciesId: 'LegendDeer', roleZh: '无敌盾 + 三段跳，世界树跑图神骑', investment: 'breed_4_passives', presetId: 'mount_legend_deer' },
      { speciesId: 'NaughtyCat', roleZh: '75% 捡双蛋（配种流水线灵魂）', investment: 'condense_4', presetId: 'breed_naughty_cat_double_egg' },
      { speciesId: 'ThunderFluffyBird', roleZh: '据点孵蛋加速 +40%（配育婴师）', investment: 'breed_4_passives', presetId: 'breed_thunder_fluffy_hatch' },
      { speciesId: 'BlackMetalDragon', roleZh: '暗系夜行采矿7 + 恶魔之手毕业', investment: 'breed_4_passives', presetId: 'work_black_metal_dragon' },
      { speciesId: 'CatMage', roleZh: '无属掉落+80% 省球50%（搭狱阎王+160%）', investment: 'condense_4' },
    ],
    milestoneCheckZh: '本阶段毕业标准：角色 Lv.75、双蛋育婴流水线与暗系恶魔手打工毕业、收齐双刃圣剑/不死之身/特殊体质、T0 果实全齐。',
  },

  // ==================== 世界树后 · 阶段 6 ====================
  {
    id: 'post_2',
    era: 'post_world_tree',
    stageCode: '阶段 6',
    levelRange: 'Lv.75–80',
    minLv: 75,
    maxLv: 80,
    shortTitle: '觉醒与「霸」首领毕业',
    titleZh: '世界树后 · 满星觉醒、终局「霸」首领与全图鉴收官',
    headlineZh: '1.1 终局最高难度检验：把主力升至 Lv.80、满 4★ 浓缩 + 高个体值 + 觉醒，配 T0 果实零陷阱配招，征服双「霸」首领！',
    actions: [
      {
        stepNo: '01',
        titleZh: '完成主力 4★ + 高 IV + 觉醒强化',
        tagZh: 'Lv.80 战力拉满',
        descZh: '用蘑菇/豪华蛋糕与个体值果实补满三维 IV，吃满帕鲁之魂并完成觉醒突破；顺手清掉主力身上所有「超自爆 / 僵直光束」陷阱技能。',
        jumpTab: 'teams',
        jumpLabel: '跑「霸」备战体检',
      },
      {
        stepNo: '02',
        titleZh: '攻克【霸】深海巨兽 · 奥沧鲸',
        tagZh: 'Lv.80 · 弱雷/冰',
        descZh: '切「墨罗娜双鲨 + 电针妖/冰姬灵转属」或雷/冰满配帕鲁队，全员 T0 果实「光击阵 + 冰极冻域 + 雷动八方」。',
      },
      {
        stepNo: '03',
        titleZh: '攻克【霸】世界树巨龙 · 枯星龙',
        tagZh: 'Lv.80 · 弱冰/火',
        descZh: '版本最终试炼！高频光束扫射伤害极高，务必满防 IV + 艾基鲁迦 80% 护盾减伤，用冰/火克制爆发斩杀。',
      },
      {
        stepNo: '04',
        titleZh: '全岛补漏 & 一图流毕业名片',
        tagZh: '收官成就',
        descZh: '用全岛 8K 地图按最近传送点补齐剩余翠叶鼠雕像、传奇设计图与 8 位高塔首领招募支线，导出专属毕业战绩海报！',
        jumpTab: 'overview',
        jumpLabel: '核对全收集进度',
      },
    ],
    bosses: [
      {
        id: 'boss_supreme_whale',
        nameZh: '【霸】深海巨兽 · 奥沧鲸',
        levelLabel: 'Lv.80',
        locationZh: '终局挑战目标',
        categoryTag: '终局「霸」首领',
        bossSpeciesId: 'KingWhale',
        bossElements: ['Water', 'Dragon'],
        weakElements: ['Electricity', 'Ice'],
        gearZh: 'Lv.80 毕业护甲 + 传奇能量/连发步枪 + 毕业护盾 + 减伤/攻击饰品',
        recommendedPalIds: ['ThunderDragonMan', 'SnowTigerBeastMan', 'ScorpionMan_Electric', 'IceWitch', 'WhiteShieldDragon'],
        tacticsZh: [
          '血量极厚且有大范围跃击震荡波，切忌给主力带直线蓄力僵直技（帕鲁光束/闪电伏特），全换「光击阵 + 冰极冻域 + 雷动八方」。',
          '人形体系推荐「墨罗娜双鲨 + 电针妖(转雷) + 雷角马(雷克+40%)」；帕鲁体系务必保证主力满 4★ + 觉醒 + 不死之身吸血。',
        ],
        rewardZh: '终局顶级荣誉与材料 + 验证雷/冰毕业阵容',
      },
      {
        id: 'boss_supreme_dragon',
        nameZh: '【霸】世界树巨龙 · 枯星龙',
        levelLabel: 'Lv.80',
        locationZh: '世界树终局挑战',
        categoryTag: '终局「霸」首领',
        bossSpeciesId: 'WorldTreeDragon',
        bossElements: ['Dragon', 'Leaf'],
        weakElements: ['Ice', 'Fire'],
        gearZh: '全套终局传奇护甲/武器 + 艾基鲁迦 80% 护盾减伤 + 满防御 IV 觉醒主力',
        recommendedPalIds: ['WingGolem_Fire', 'IceWitch', 'FoxMage', 'SnowTigerBeastMan', 'WhiteShieldDragon'],
        tacticsZh: [
          '高频全屏光束扫射极其致命，带「破坏神(-50%血)」容易瞬间暴毙，稳健开荒优先用「双刃圣剑 + 鬼神 + 不死之身 + 沉着冷静」。',
          '丹烽铁血火队（配流火+光击阵+回旋炎锯）或墨罗娜火/冰转属克制队均可稳定通关；注意看光束抬手立刻 Ctrl 翻滚或收球保主力。',
        ],
        rewardZh: '200/200/200 三维面板天花板终局认可 · 1.1 版本完美毕业',
      },
    ],
    keyPals: [
      { speciesId: 'WorldTreeDragon', roleZh: '200三维天花板终局主C', investment: 'breed_4_passives', presetId: 'combat_world_tree_dragon' },
      { speciesId: 'WingGolem_Fire', roleZh: '稳健单刷「霸」首领铁血主C', investment: 'breed_4_passives', presetId: 'combat_wing_golem_fire' },
      { speciesId: 'BlueSkyDragon', roleZh: '多龙核爆体系核心', investment: 'breed_4_passives', presetId: 'combat_blue_sky_dragon' },
      { speciesId: 'WhiteShieldDragon', roleZh: '80% 护盾减伤防暴毙真神', investment: 'condense_4' },
      { speciesId: 'ThunderDragonMan', roleZh: '帕鲁队 30 层 +150% 攻防发动机', investment: 'breed_4_passives', presetId: 'support_orserk_stack' },
    ],
    milestoneCheckZh: '本阶段毕业标准：双「霸」首领通关、全塔主 1.1 招募完成、高塔/石板/世界树全内容收官！',
  },
];

export const ELEMENT_COUNTER_RULES: ElementCounterRule[] = [
  { attacker: 'Fire', strongAgainst: ['Leaf', 'Ice'], noteZh: '唯一双克制（打草/冰 2×），点燃叠伤极强。' },
  { attacker: 'Water', strongAgainst: ['Fire'], noteZh: '克火 2×；浸湿状态大幅放大后续雷伤。' },
  { attacker: 'Electricity', strongAgainst: ['Water'], noteZh: '克水 2×；打【霸】奥沧鲸主力属性。' },
  { attacker: 'Earth', strongAgainst: ['Electricity'], noteZh: '克雷 2×；打雷恩/火山塔与殁殃二阶段。' },
  { attacker: 'Leaf', strongAgainst: ['Earth'], noteZh: '克地 2×；缠绕状态可配暮尘蛾引爆。' },
  { attacker: 'Ice', strongAgainst: ['Dragon'], noteZh: '克龙 2×；打空涡龙/杰诺多兰/世界树巨龙首选。' },
  { attacker: 'Dragon', strongAgainst: ['Dark'], noteZh: '克暗 2×；打雪山/樱岛高塔与贝菈露洁一阶段。' },
  { attacker: 'Dark', strongAgainst: ['Normal'], noteZh: '克无 2×；打圣光骑士与世界树无属怪。' },
  { attacker: 'Normal', strongAgainst: [], noteZh: '无克制，但「光击阵 / 真空刃」凭倍率仍 T0 泛用。' },
];
