import type { ActiveSkillDef, PalElementType, PassiveSkill } from '@/contracts/game-data';

export type PassiveAcquisitionChannel =
  | 'surgery_default'
  | 'surgery_bounty'
  | 'surgery_arena'
  | 'world_tree_implant'
  | 'mutation_egg'
  | 'boss_exclusive'
  | 'wild_rainbow'
  | 'wild_random';

export interface PassiveAcquisitionInfo {
  channel: PassiveAcquisitionChannel;
  shortTagZh: string;
  methodZh: string;
  /** true 表示可在帕鲁手术台（Lv.38）凭常驻配方或永久芯片直接植入，无需占多代配种坑 */
  surgeryDirect: boolean;
  /** 一次性植入体或芯片说明 */
  implantNoteZh?: string;
}

export const PASSIVE_ACQUISITION_FILTERS: Array<{
  key: 'all' | 'surgery' | 'world_tree' | 'mutation' | 'boss' | 'wild';
  label: string;
}> = [
  { key: 'all', label: '全部来源' },
  { key: 'surgery', label: '手术台可直打' },
  { key: 'world_tree', label: '世界树 / 遗物' },
  { key: 'mutation', label: '突变蛋 / 闪耀遗物' },
  { key: 'boss', label: '神兽 / 团本专属' },
  { key: 'wild', label: '常规捕获 / 孵蛋' },
];

const SURGERY_DEFAULT_IDS = new Set<string>([
  'PAL_ALLAttack_up1', // 勇敢
  'PAL_ALLAttack_up2', // 凶猛
  'Deffence_up1', // 坚硬皮肤
  'MoveSpeed_up_1', // 灵活
  'CraftSpeed_up1', // 认真
  'PAL_CorporateSlave', // 社畜
  'Nocturnal', // 不眠
  'Test_PalEgg_HatchingSpeed_Up', // 博爱主义者
  'NonKilling', // 手下留情
  'PAL_FullStomach_Down_1', // 小胃
  'PAL_FullStomach_Down_2', // 节食大师
  'PAL_Sanity_Down_1', // 积极思维
  'PAL_Sanity_Down_2', // 工作狂
  'Stamina_Up_2', // 健康宝宝
  'CoolTimeReduction_Up_2', // 急性子
  'SwimSpeed_up_1', // 悠然泳姿
  'TrainerMining_up1', // 矿山首领
  'TrainerLogging_up1', // 采伐领袖
  'SalePrice_Up_2', // 贵族
]);

const SURGERY_BOUNTY_IDS = new Set<string>([
  'CraftSpeed_up2', // 工匠精神
  'Deffence_up2', // 顽强肉体
  'Noukin', // 脑筋
  'TrainerATK_UP_1', // 突袭指挥官
  'TrainerDEF_UP_1', // 铁壁军师
  'TrainerWorkSpeed_UP_1', // 啦啦队
  'PlayerSP_DecreaseRate_Passive', // 防过劳帮手
]);

const SURGERY_ARENA_IDS = new Set<string>([
  'CoolTimeReduction_Up_1', // 沉着冷静
  'MoveSpeed_up_2', // 运动健将
  'Stamina_Up_1', // 无限精力
  'SwimSpeed_up_2', // 游泳健将
  'SalePrice_Up_1', // 高贵
  'AutoHPRegeneRate_Passive', // 疗愈教练
  'ReloadSpeedUp_Passive', // 装填大师
]);

const BOSS_EXCLUSIVE_DETAIL: Record<string, string> = {
  Legend: '神兽专属：捕获野生空涡龙 / 唤冬兽 / 圣光骑士 / 混沌骑士自带，捕获后通过跨种配种向下遗传。',
  Witch: '团本专属：击败「贝菈露洁」石板团本产出的蛋初始携带，之后通过配种向其他暗/冰主力遗传。',
  EternalFlame: '团本专属：击败「殁殃」石板团本产出的蛋初始携带，之后通过配种向火/雷主力遗传。',
  Invader: '团本/陨石专属：来自「杰诺多兰」团本蛋与异星帕鲁，捕获或孵化后通过配种向龙/暗主力遗传。',
  Salvation: '终局神兽专属：特定高阶无/草系神兽初始携带，获取后通过配种向目标物种遗传。',
  Nushi: '垂钓霸主专属：钓起特殊霸主级水系巨物自带，获得种宠后通过配种遗传。',
  MiniNushi: '垂钓大物专属：高阶垂钓大体型帕鲁自带，可向下配种遗传。',
  Rare: '幸运闪光专属：野外发光巨大化「幸运帕鲁」自带，捕获后可正常配种遗传。',
  Alien: '陨石事件专属：坠落陨石刷出的异星帕鲁自带，捕获后可配种遗传。',
  ElementBoost_Fire_2_PAL: '头目初始携带：捕获「焰煌」等高阶火头目自带，可配种遗传。',
  ElementBoost_Aqua_2_PAL: '头目初始携带：捕获「覆海龙」自带，可配种遗传。',
  ElementBoost_Thunder_2_PAL: '头目初始携带：捕获「波鲁杰克斯」自带，可配种遗传。',
  ElementBoost_Leaf_2_PAL: '头目初始携带：捕获「百合女王」自带，可配种遗传。',
  ElementBoost_Ice_2_PAL: '头目初始携带：捕获「唤冬兽」自带，可配种遗传。',
  ElementBoost_Earth_2_PAL: '头目初始携带：捕获「阿努比斯」自带，可配种遗传。',
  ElementBoost_Dark_2_PAL: '头目初始携带：捕获「混沌骑士」自带，可配种遗传。',
  ElementBoost_Dragon_2_PAL: '头目初始携带：捕获「空涡龙」自带，可配种遗传。',
  ElementBoost_Normal_2_PAL: '头目初始携带：捕获「圣光骑士」自带，可配种遗传。',
};

export function getPassiveAcquisition(p: Pick<PassiveSkill, 'id' | 'tier' | 'nonBreedable'>): PassiveAcquisitionInfo {
  if (SURGERY_DEFAULT_IDS.has(p.id)) {
    return {
      channel: 'surgery_default',
      shortTagZh: '手术台常驻',
      methodZh: '建造帕鲁手术台（Lv.38 科技解锁）后即可消耗金币直接植入，无需靠配种硬凑，配种时可空出该词条位。',
      surgeryDirect: true,
      implantNoteZh: '手术台常驻（建好即用）',
    };
  }
  if (SURGERY_BOUNTY_IDS.has(p.id)) {
    return {
      channel: 'surgery_bounty',
      shortTagZh: '手术台·悬赏芯片',
      methodZh: '在小型聚落（74, -487）找悬赏官用悬赏令牌兑换永久芯片后，可在帕鲁手术台无限次直接植入。',
      surgeryDirect: true,
      implantNoteZh: '小型聚落悬赏官永久芯片',
    };
  }
  if (SURGERY_ARENA_IDS.has(p.id)) {
    return {
      channel: 'surgery_arena',
      shortTagZh: '手术台·竞技场芯片',
      methodZh: '在帕鲁竞技场（633, 16）用对战券兑换永久芯片后，可在帕鲁手术台无限次直接植入。',
      surgeryDirect: true,
      implantNoteZh: '竞技场永久芯片',
    };
  }
  if (p.id.startsWith('WorldTree_')) {
    return {
      channel: 'world_tree_implant',
      shortTagZh: '世界树 / 遗物植入',
      methodZh: '① 捕捉世界树区域（Lv.70~80）野生帕鲁或拾取野生巨蛋随机出；② 通过古代遗物回收获得一次性植入体在手术台赋予（不可靠八云犬转移，但拿到种宠后可正常配种遗传）。',
      surgeryDirect: false,
      implantNoteZh: '世界树野生 / 古代遗物一次性植入体',
    };
  }
  if (p.id.startsWith('MutationPal_')) {
    return {
      channel: 'mutation_egg',
      shortTagZh: '突变蛋 / 闪耀遗物',
      methodZh: '① 配种牧场孵蛋触发低概率「突变蛋」基因变异产出；② 回收闪耀的古代文明遗物获得一次性植入体在手术台赋予，拿到后可作为种宠继续配种遗传。',
      surgeryDirect: false,
      implantNoteZh: '突变蛋 / 闪耀遗物一次性植入体',
    };
  }
  if (p.nonBreedable) {
    return {
      channel: 'boss_exclusive',
      shortTagZh: '1.1 首领专属',
      methodZh:
        p.id === 'WorldTreeDragon'
          ? '1.1 世界树终局「枯星龙」自带专属词条，无法通过配种向其他物种遗传。'
          : '1.1 完成高塔首领招募支线后，对应塔主或其搭档帕鲁自带的专属词条，无法通过配种遗传。',
      surgeryDirect: false,
    };
  }
  if (BOSS_EXCLUSIVE_DETAIL[p.id]) {
    return {
      channel: 'boss_exclusive',
      shortTagZh: '神兽 / 团本专属',
      methodZh: BOSS_EXCLUSIVE_DETAIL[p.id],
      surgeryDirect: false,
    };
  }
  if (p.tier === 'rainbow') {
    return {
      channel: 'wild_rainbow',
      shortTagZh: '高阶虹词池',
      methodZh: '野生捕获、野外拾蛋或配种时极低概率随机出现；拿到首只种宠后，可带满星「八云犬」定向抓目标物种，或直接放进配种牧场跨代提纯遗传。',
      surgeryDirect: false,
    };
  }
  return {
    channel: 'wild_random',
    shortTagZh: '常规捕获 / 孵蛋',
    methodZh: '大世界常规捕获、野外拾蛋或孵蛋随机词条池产出，拿到种宠后可通过配种跨代遗传。',
    surgeryDirect: false,
  };
}

export function matchesPassiveAcquisitionFilter(
  p: Pick<PassiveSkill, 'id' | 'tier' | 'nonBreedable'>,
  filter: 'all' | 'surgery' | 'world_tree' | 'mutation' | 'boss' | 'wild'
): boolean {
  if (filter === 'all') return true;
  const info = getPassiveAcquisition(p);
  if (filter === 'surgery') return info.surgeryDirect;
  if (filter === 'world_tree') return info.channel === 'world_tree_implant';
  if (filter === 'mutation') return info.channel === 'mutation_egg';
  if (filter === 'boss') return info.channel === 'boss_exclusive';
  return info.channel === 'wild_rainbow' || info.channel === 'wild_random';
}

export interface ActiveSkillAcquisitionInfo {
  sourceKind: 'orchard_mutation' | 'wild_fruit_tree' | 'unique_skill' | 'genetic_only';
  shortTagZh: string;
  methodZh: string;
}

const ELEMENT_ZH_SHORT: Record<PalElementType, string> = {
  Normal: '无属性',
  Fire: '火属性',
  Water: '水属性',
  Electricity: '雷属性',
  Leaf: '草属性',
  Ice: '冰属性',
  Earth: '地属性',
  Dark: '暗属性',
  Dragon: '龙属性',
};

/**
 * 技能果实农园（第 3 槽同属性突变）重点高阶果实：
 * 大世界普通果实树极难或无法直接采到，实机主流刷法是在农园种植同属性任意果实赌第 3 槽突变，出 1 颗后可继续种植量产复制。
 */
const ORCHARD_MUTATION_FRUIT_IDS = new Set<string>([
  'HolyBlast', // 光击阵
  'FlameFunnel', // 流火
  'IceAge', // 冰极冻域
  'Psychokinesis', // 念动引力
  'DiamondFall', // 晶钻之雨
  'SeaGush', // 潮涌迸发
  'WindBurst', // 翠耀罡风
  'RockBeat', // 震岩
  'ThunderStorm', // 雷霆飓风
  'DarkLegion', // 黑暗之拥
  'DragonMeteor', // 龙彗星
  'WallSplash', // 间隙潮
  'BeamSlicer', // 切割龙息
  'RangeThunder', // 雷动八方
  'CrossWind', // 十字风切
  'RipTide', // 漩涡新星
]);

export function getActiveSkillAcquisition(
  sk: Pick<ActiveSkillDef, 'id' | 'element' | 'hasSkillFruit' | 'isUnique' | 'power'>
): ActiveSkillAcquisitionInfo {
  if (sk.isUnique) {
    return {
      sourceKind: 'unique_skill',
      shortTagZh: '物种专属·不可遗传',
      methodZh: '该物种升级自带专属技能，没有对应技能果实，也无法跨物种遗传给其他帕鲁。',
    };
  }
  if (sk.hasSkillFruit) {
    const elZh = sk.element !== 'None' ? ELEMENT_ZH_SHORT[sk.element] : '同属性';
    if (ORCHARD_MUTATION_FRUIT_IDS.has(sk.id)) {
      return {
        sourceKind: 'orchard_mutation',
        shortTagZh: `农园${elZh}突变`,
        methodZh: `主力刷法：在据点「技能果实农园」种任意${elZh}技能果实，收获时第 3 槽有概率突变为该高阶果实；拿到第 1 颗后再种回农园即可稳定量产复制（亦偶见于天坠/世界树高阶宝箱与竞技场）。`,
      };
    }
    return {
      sourceKind: 'wild_fruit_tree',
      shortTagZh: '大世界果实树 / 农园',
      methodZh: `采集大世界各区域技能果实树（可在「全岛收集地图」筛选果实树定位）、开启地下城终点宝箱获取；拿到后可种进据点技能果实农园批量复制。`,
    };
  }
  return {
    sourceKind: 'genetic_only',
    shortTagZh: '无果实·需配种遗传',
    methodZh: '游戏内没有对应技能果实，只能由原生可学物种升级习得，再放入配种牧场跨代遗传给目标子代（点击卡片可查看哪些帕鲁原生自带）。',
  };
}

export interface AcquisitionChannelCard {
  titleZh: string;
  tagZh: string;
  summaryZh: string;
  tipZh: string;
}

/** 1.0 / 1.1 应用技能书（工作适应性 +1）五大实机获取渠道 */
export const WORK_BOOK_ACQUISITION_CHANNELS: AcquisitionChannelCard[] = [
  {
    titleZh: '天坠之地 & 外海小岛补给箱',
    tagZh: '单人最高效',
    summaryZh: '天坠之地与高阶外海小岛坠落的空投补给箱有极高概率开出各类应用技能书，也是单人档最稳定的批量来源。',
    tipZh: '单人/自建服可适当缩短世界设置中的「陨石/补给掉落间隔」，绕岛巡航效率翻倍。',
  },
  {
    titleZh: '外海磁力打捞（黑金漂浮物）',
    tagZh: '水骑常驻刷法',
    summaryZh: '驾驶高速水骑（如海皇鲸）在天坠东南/西南深海及外圈海域打捞漂浮残骸点，频繁产出工作适应性书与高阶素材。',
    tipZh: '队内带上 4★ 海月灵（海上打捞道具 +95%）可显著拉高单次出货量。',
  },
  {
    titleZh: '敌对派系营地 & III~V 阶藏宝图',
    tagZh: '高阶宝箱',
    summaryZh: '清理各区域高阶派系营地宝箱拿稀有/史诗/传奇藏宝图，按图索骥挖出的高阶宝藏箱常出应用技能书。',
    tipZh: '搭配 4★ 旺财可免钥匙开沿途常规锁箱，顺路把图纸与技能书一并扫完。',
  },
  {
    titleZh: '各地帕鲁鉴赏家 NPC（一次性保底）',
    tagZh: '开荒必拿',
    summaryZh: '分布于各区域传送点附近的「傲慢帕鲁鉴赏家 / 友好驯兽师」NPC，按要求展示指定帕鲁即可直接领取对应工作技能书。',
    tipZh: '前期急缺手工/生火/采矿书时优先清完，零概率风险稳拿第一批核心书。',
  },
  {
    titleZh: '帕鲁远征站 & 竞技场 / 地下城',
    tagZh: '挂机补充',
    summaryZh: '高阶据点远征站挂机回报、天坠/世界树地下城终点宝箱以及竞技场兑换也会定期补充工作适应性书。',
    tipZh: '建议优先把书喂给「天生暗系夜行且基础等级高」的帕鲁（如狱阎王/冥灯鱼/雷鸣鸟/灵曦龙），收益最大化。',
  },
];

/** 技能果实农园 3 号位突变速查 */
export const FRUIT_ORCHARD_HIGHLIGHTS: Array<{
  element: PalElementType;
  seedHintZh: string;
  targets: Array<{ skillId: string; nameZh: string }>;
}> = [
  {
    element: 'Normal',
    seedHintZh: '种任意无系果实（如真空刃 / 空气炮）',
    targets: [{ skillId: 'HolyBlast', nameZh: '光击阵（T0 必刷）' }],
  },
  {
    element: 'Fire',
    seedHintZh: '种任意火系果实（如烈焰箭 / 烈焰球）',
    targets: [{ skillId: 'FlameFunnel', nameZh: '流火（T0 脱手）' }],
  },
  {
    element: 'Ice',
    seedHintZh: '种任意冰系果实（如冰锋之路 / 钻石星辰）',
    targets: [
      { skillId: 'IceAge', nameZh: '冰极冻域（T0）' },
      { skillId: 'DiamondFall', nameZh: '晶钻之雨' },
    ],
  },
  {
    element: 'Dark',
    seedHintZh: '种任意暗系果实（如恶梦球 / 黑暗之拥）',
    targets: [
      { skillId: 'Psychokinesis', nameZh: '念动引力（T0）' },
      { skillId: 'DarkLegion', nameZh: '黑暗之拥（T1）' },
    ],
  },
  {
    element: 'Water',
    seedHintZh: '种任意水系果实',
    targets: [
      { skillId: 'SeaGush', nameZh: '潮涌迸发（T1）' },
      { skillId: 'WallSplash', nameZh: '间隙潮（T1）' },
    ],
  },
  {
    element: 'Dragon',
    seedHintZh: '种任意龙系果实',
    targets: [{ skillId: 'BeamSlicer', nameZh: '切割龙息（T1）' }],
  },
];
