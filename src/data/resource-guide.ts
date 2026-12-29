/**
 * 1.1 资源规划与「肉猪」解体流水线权威攻略数据（全部数值严格对齐 PalStudio / PalDB 1.1 实机解包表）
 */

import type { MapMarkerType } from '@/contracts/game-data';
import type { WorkbenchTab } from '@/views/OverviewView.vue';

export interface InfiniteStationGuide {
  id: string;
  /** 存档内 BaseCampSummary.facilities[].objectId 匹配列表 */
  objectIds: string[];
  nameZh: string;
  nameEn: string;
  unlockLevel: number;
  isAncient: boolean;
  iconPath: string;
  outputItemId?: string;
  outputZh: string;
  outputEn: string;
  tipZh: string;
  tipEn: string;
}

export interface RanchEssentialRow {
  speciesId: string;
  itemId: string;
  outputZh: string;
  outputEn: string;
  noteZh: string;
  noteEn: string;
}

export interface MerchantBuyRow {
  itemId?: string;
  nameZh: string;
  nameEn: string;
  merchantZh: string;
  merchantEn: string;
  reasonZh: string;
  reasonEn: string;
}

export interface ButcherPigGuide {
  id: string;
  speciesId: string;
  altSpeciesId?: string;
  tierTagZh: string;
  tierTagEn: string;
  breedNoteZh: string;
  breedNoteEn: string;
  drops: Array<{
    itemId: string;
    labelZh: string;
    labelEn: string;
    qtyText: string;
    rate: number;
    highlight?: boolean;
  }>;
  verdictZh: string;
  verdictEn: string;
  /** 点击「按此配种猪」带入配种计算器的推荐亲代词条（满掉落 + 产蛋 + 夜行） */
  recommendedPassives: string[];
}

export interface ScarceBottleneckGuide {
  id: string;
  itemId?: string;
  titleZh: string;
  titleEn: string;
  tagZh: string;
  tagEn: string;
  iconPath: string;
  sourceZh: string;
  sourceEn: string;
  tipZh: string;
  tipEn: string;
  jumpMapLayer?: MapMarkerType;
  jumpTab?: WorkbenchTab;
  jumpSubTab?: string;
  jumpLabelZh?: string;
  jumpLabelEn?: string;
}

/** 1.1 肉猪标准亲代 4 词条：慷慨就义 (+100%) + 奉献精神 (+50%) + 博爱主义者 (产蛋+100%) + 不眠 (24h 产蛋) */
export const BUTCHER_PARENT_PASSIVES: string[] = [
  'SelfDeathAddItemDrop_up_3',
  'SelfDeathAddItemDrop_up_2',
  'Test_PalEgg_HatchingSpeed_Up',
  'Nocturnal',
];

/** 一、后期有矿场 / 设施可完全无限自动化的资源 */
export const TIER1_INFINITE_STATIONS: InfiniteStationGuide[] = [
  {
    id: 'copper_pit_2',
    objectIds: ['CopperPit_2', 'CopperPit'],
    nameZh: '金属采矿场Ⅱ',
    nameEn: 'Ore Mining Site II',
    unlockLevel: 39,
    isAncient: true,
    iconPath: './icons/base/mat_copper.webp',
    outputItemId: 'CopperOre',
    outputZh: '金属矿石（无限）',
    outputEn: 'Ore (Unlimited)',
    tipZh: 'Lv.24 先建Ⅰ型，Lv.39 换Ⅱ型后彻底告别野外金属矿点，旧矿基地直接腾出搬去油井或世界树。',
    tipEn: 'Upgrade from Site I (Lv.24) at Lv.39 — retire wild ore outposts and free up a base slot.',
  },
  {
    id: 'coal_pit',
    objectIds: ['CoalPit'],
    nameZh: '石炭采矿场',
    nameEn: 'Coal Quarry',
    unlockLevel: 37,
    isAncient: true,
    iconPath: './icons/base/mat_coal.webp',
    outputItemId: 'Coal',
    outputZh: '石炭（精炼/碳纤维）',
    outputEn: 'Coal (Ingots / Carbon)',
    tipZh: '中期精炼金属锭与碳纤维核心；搭暗系满书挖矿宠 1 座即可养活全档。',
    tipEn: 'Feeds Refined Ingots and Carbon Fiber; 1 pit with nocturnal miners sustains the whole save.',
  },
  {
    id: 'sulfur_pit',
    objectIds: ['SulfurPit'],
    nameZh: '硫磺采矿场',
    nameEn: 'Sulfur Quarry',
    unlockLevel: 46,
    isAncient: true,
    iconPath: './icons/base/mat_sulfur.webp',
    outputItemId: 'Sulfur',
    outputZh: '硫磺（火药弹药）',
    outputEn: 'Sulfur (Gunpowder)',
    tipZh: '解锁后不再跑火山敲硫磺；枪械弹药与火箭弹可直接在据点闭环量产。',
    tipEn: 'Eliminates volcano sulfur runs; supports closed-loop gunpowder & rocket production.',
  },
  {
    id: 'oil_pump',
    objectIds: ['OilPump02', 'OilPump'],
    nameZh: '原油提炼机 / 高压型',
    nameEn: 'Crude Oil Extractor / High-Pressure',
    unlockLevel: 50,
    isAncient: false,
    iconPath: './icons/base/oil_pump.webp',
    outputItemId: 'CrudeOil',
    outputZh: '原油（塑钢刚需）',
    outputEn: 'Crude Oil (Plasteel)',
    tipZh: 'Lv.50 普通型、Lv.51 古代高压型；优先选火山西岸三油井据点（可放多台叠发电站）。',
    tipEn: 'Normal at Lv.50, High-Pressure (Ancient) at Lv.51. Prioritize the 3-node west volcano spot.',
  },
  {
    id: 'quartz_pit',
    objectIds: ['QuartzPit'],
    nameZh: '纯水晶采矿场',
    nameEn: 'Pure Quartz Quarry',
    unlockLevel: 52,
    isAncient: true,
    iconPath: './icons/base/mat_quartz.webp',
    outputItemId: 'Quartz',
    outputZh: '纯水晶（电路板）',
    outputEn: 'Pure Quartz (Circuits)',
    tipZh: '解放雪山手工挖水晶，后期所有电路板与激光武器产线都能原地供给。',
    tipEn: 'Replaces Astral Mountains quartz farming and keeps circuit boards fully automated.',
  },
  {
    id: 'crystal_pit',
    objectIds: ['CrystalPit'],
    nameZh: '六棱晶矿采矿场',
    nameEn: 'Hexolite Quartz Quarry',
    unlockLevel: 62,
    isAncient: true,
    iconPath: './icons/base/mat_hexolite.webp',
    outputItemId: 'RainbowCrystal',
    outputZh: '六棱晶矿（天坠终局）',
    outputEn: 'Hexolite Quartz',
    tipZh: '注意：六棱晶矿有矿场可无限挖，但熔炼六棱晶锭仍需要铬铁矿（需靠墨丸/肉猪/远征补齐）。',
    tipEn: 'Automates Hexolite Quartz, though smelting Hexolite still requires Chromite (caves/butchering/expeditions).',
  },
  {
    id: 'coral_pit',
    objectIds: ['ManganesePit_2'],
    nameZh: '珊瑚采矿场',
    nameEn: 'Coralum Quarry',
    unlockLevel: 64,
    isAncient: true,
    iconPath: './icons/base/mat_quartz.webp',
    outputItemId: 'ManganeseOre',
    outputZh: '珊瑚矿石（1.0/1.1）',
    outputEn: 'Coralum Ore',
    tipZh: 'Lv.64 解锁后可直接挂机产出珊瑚矿石，中期过渡若缺可顺手解体凉晶鲸/海皇鲸补量。',
    tipEn: 'Unlocks passive Coralum Ore at Lv.64; supplement early via Whalaska or Neptilius butchering.',
  },
  {
    id: 'sky_ore_pit',
    objectIds: ['SkyIslandOrePit'],
    nameZh: '烈阳金属采矿场',
    nameEn: 'Soralite Quarry',
    unlockLevel: 72,
    isAncient: true,
    iconPath: './icons/base/mat_skyore.webp',
    outputItemId: 'SkyIslandOre',
    outputZh: '烈阳金属（世界树）',
    outputEn: 'Soralite Ore (World Tree)',
    tipZh: '1.1 世界树核心终局矿石，Lv.72 建矿场即可全自动量产；缺口大时可配空涡龙肉猪双管齐下。',
    tipEn: '1.1 World Tree endgame ore automated at Lv.72; pair with Jetragon butchering if rushing.',
  },
  {
    id: 'ancient_farm',
    objectIds: ['AncientFarmBlock'],
    nameZh: '古代文明栽培器',
    nameEn: 'Ancient Farm',
    unlockLevel: 78,
    isAncient: false,
    iconPath: './icons/base/farm_block.webp',
    outputZh: '全作物高密度产出',
    outputEn: 'High-Density Crop Farming',
    tipZh: 'Lv.78 解锁终局农田替代多层叠田，极大降低据点寻路卡顿与工位占用。',
    tipEn: 'Lv.78 endgame farm replaces stacked plots and cuts pathfinding lag.',
  },
  {
    id: 'ancient_synth',
    objectIds: ['AncientMultiProduct'],
    nameZh: '古代文明物质生成器',
    nameEn: 'Ancient Material Synthesizer',
    unlockLevel: 78,
    isAncient: false,
    iconPath: './icons/base/factory.webp',
    outputZh: '终局多品类基础物资',
    outputEn: 'Endgame Multi-Material Gen',
    tipZh: 'Lv.78 终局基础设施，配满书夜行打工宠实现多类常规素材无人值守补仓。',
    tipEn: 'Lv.78 infrastructure providing unattended replenishment of staple crafting materials.',
  },
];

/** 二、值得放进家畜牧场的刚需永动机（对比：不值得占牧场、直接金币买的物资） */
export const TIER2_RANCH_ESSENTIALS: RanchEssentialRow[] = [
  {
    speciesId: 'Cowpal',
    itemId: 'Milk',
    outputZh: '牛奶',
    outputEn: 'Milk',
    noteZh: '蛋糕三巨头之一；满 4★ 叠牧场之主+工速词条产量暴涨',
    noteEn: 'Cake core; 4★ + Master of Ranch + Work Speed scales output massively',
  },
  {
    speciesId: 'ChickenPal',
    itemId: 'Egg',
    outputZh: '蛋',
    outputEn: 'Egg',
    noteZh: '蛋糕与料理消耗最大户，和波霸牛同驻配种粮仓基地',
    noteEn: 'Highest cake/cooking demand; house next to Mozzarina',
  },
  {
    speciesId: 'SoldierBee',
    itemId: 'Honey',
    outputZh: '蜂蜜',
    outputEn: 'Honey',
    noteZh: '商人买不到！前期尽早配满 1–2 只满星骑士蜂彻底无忧',
    noteEn: 'Cannot be bought from merchants — breed 1–2 high-star Beegarde early',
  },
  {
    speciesId: 'Kelpie',
    itemId: 'PalFluid',
    outputZh: '水栖帕鲁的黏液',
    outputEn: 'Pal Fluids',
    noteZh: '水泥与高阶帕鲁球刚需，放牧场彻底解放刷海滩',
    noteEn: 'Essential for Cement & high-tier Spheres without beach grinding',
  },
  {
    speciesId: 'LazyCatfish_Gold',
    itemId: 'PalOil',
    outputZh: '优质帕鲁油 + 金币',
    outputEn: 'High Quality Pal Oil + Gold',
    noteZh: '1.0/1.1 梆梆鲶同时产油和金币，比老趴趴鲶性价比更高',
    noteEn: 'Dumud Gild drops both Pal Oil and Gold Coins in Ranch',
  },
  {
    speciesId: 'MushroomDragon',
    itemId: 'CaveMushroom',
    outputZh: '蘑菇 + 洞穴蘑菇',
    outputEn: 'Mushroom + Cavern Mushroom',
    noteZh: '回复药、蘑菇蛋糕与抗性料理刚需，省下钻洞采蘑菇',
    noteEn: 'Fuels Recovery Meds & Mushroom Cakes without cave runs',
  },
  {
    speciesId: 'VioletFairy',
    itemId: 'TomatoSeeds',
    outputZh: '6 种作物种子',
    outputEn: '6 Crop Seeds',
    noteZh: '顺手稳定产出胡萝卜/洋葱/番茄/生菜/小麦/野莓种子',
    noteEn: 'Steadily stocks Carrot, Onion, Tomato, Lettuce, Wheat & Berry seeds',
  },
  {
    speciesId: 'SweetsSheep_Ground',
    itemId: 'Sweet_Caramel',
    outputZh: '焦糖棉花糖',
    outputEn: 'Caramel Cotton Candy',
    noteZh: '1.1 永不腐败的高 SAN 补给口粮，挂机防疯神器',
    noteEn: '1.1 non-spoiling high-SAN snack for unattended bases',
  },
];

export const TIER2_BUY_INSTEAD: MerchantBuyRow[] = [
  {
    itemId: 'FireOrgan',
    nameZh: '喷火 / 发电器官 / 结冰器官 / 毒腺',
    nameEn: 'Flame / Electric / Ice Organs & Venom Gland',
    merchantZh: '流浪商人（小型聚落 / 沙漠城镇）',
    merchantEn: 'Wandering Merchants',
    reasonZh: '金币印钞机量产后几秒买 999 组，绝不要浪费 4 个牧场帕鲁槽慢慢产。',
    reasonEn: 'Buy stacks of 999 in seconds with Gold Coin production instead of wasting Ranch slots.',
  },
  {
    itemId: 'Bone',
    nameZh: '骨头 / 皮革 / 优质帕鲁油（救急）',
    nameEn: 'Bone / Leather / Pal Oil (Burst)',
    merchantZh: '流浪商人 / 渔村商人',
    merchantEn: 'Wandering & Fisherman Merchants',
    reasonZh: '后期做水泥与防具单次缺口大，直接扫商人货架比牧场等更快。',
    reasonEn: 'Faster to bulk-buy for Cement & armor bursts than waiting on slow Ranch drops.',
  },
  {
    itemId: 'Milk',
    nameZh: '牛奶 / 鸡蛋 / 小麦（扩产补口）',
    nameEn: 'Milk / Egg / Wheat (Overflow)',
    merchantZh: '小型聚落流浪商人',
    merchantEn: 'Small Settlement Merchant',
    reasonZh: '当全档切入大规模蔬菜蛋糕肉猪流水线时，缺口直接金币补仓，仅蜂蜜必须自产。',
    reasonEn: 'Top up cake shortages with Gold during heavy butcher breeding; only Honey must be ranched.',
  },
  {
    itemId: 'BountyProof_1',
    nameZh: '手术台永久词条芯片（工匠/顽强/脑筋/突袭/铁壁）',
    nameEn: 'Permanent Surgery Implants',
    merchantZh: '悬赏官（33 名通缉犯掉落讨伐证明）',
    merchantEn: 'Vigilante Bounty Officer',
    reasonZh: '买一次永久无限打！优先于一切外观与一次性道具，直接省下几百块配种蛋糕。',
    reasonEn: 'Unlock once for unlimited Surgery Table implants — top priority over cosmetics.',
  },
  {
    itemId: 'DogCoin',
    nameZh: '个体值果实 / 饰品槽扩展箱 / 多元洗点药',
    nameEn: 'IV Fruits / Accessory Boxes / Stat Elixirs',
    merchantZh: '奖牌商人（教堂废墟 · 汪汪币）',
    merchantEn: 'Medal Merchant (Church Ruins)',
    reasonZh: '配合下方「旺财」肉猪流水线无限刷汪汪币，直接搬空奖牌商人库存。',
    reasonEn: 'Pair with Mimog butcher pipeline below for unlimited Dog Coins to clear out the shop.',
  },
];

/** 三、1.1 必配「肉猪」批量繁育 + 解体传送带流水线（全部掉落量与掉率 100% 对齐 1.1 实机解包） */
export const TIER3_BUTCHER_PIGS: ButcherPigGuide[] = [
  {
    id: 'butcher_dome_armor',
    speciesId: 'DomeArmorDragon',
    tierTagZh: '1.1 终局双料之王',
    tierTagEn: '1.1 Endgame #1',
    breedNoteZh: '常规可配 · 极易凑双亲',
    breedNoteEn: 'Regular breeding pool',
    drops: [
      { itemId: 'Thermal_Core', labelZh: '超高热核心', labelEn: 'Thermal Core', qtyText: '1–2', rate: 100, highlight: true },
      { itemId: 'PalUpgradeStone4', labelZh: '究极帕鲁之魂', labelEn: 'Giant Pal Soul', qtyText: '×1', rate: 100, highlight: true },
    ],
    verdictZh: '1.1 性价比第一肉猪！一只同时必爆超高热核心 + 究极魂，配齐慷慨就义+奉献精神后解体传送带批量印核心。',
    verdictEn: 'Best overall 1.1 butcher Pal: 100% Thermal Core + Giant Pal Soul per Pal, and reachable via regular breeding.',
    recommendedPassives: BUTCHER_PARENT_PASSIVES,
  },
  {
    id: 'butcher_mothman',
    speciesId: 'Mothman',
    altSpeciesId: 'FlowerPrince',
    tierTagZh: '古代核心 + 究极魂',
    tierTagEn: 'Ancient Core + Giant Soul',
    breedNoteZh: '同种繁育（暮尘蛾 / 夜蔓爵二选一）',
    breedNoteEn: 'Same-species pair (Silvance / Dandilord)',
    drops: [
      { itemId: 'AncientParts2', labelZh: '古代文明核心', labelEn: 'Ancient Civ. Core', qtyText: '×1', rate: 100, highlight: true },
      { itemId: 'PalUpgradeStone4', labelZh: '究极帕鲁之魂', labelEn: 'Giant Pal Soul', qtyText: '×1', rate: 100, highlight: true },
    ],
    verdictZh: '告别死磕油田与低级石板团本刷古代核心！暮尘蛾与夜蔓爵均 100% 必掉古代核心 + 究极帕鲁之魂。',
    verdictEn: 'Retires oil-rig & low-raid Ancient Core grinding — both Silvance and Dandilord guarantee Core + Giant Soul.',
    recommendedPassives: BUTCHER_PARENT_PASSIVES,
  },
  {
    id: 'butcher_poseidon_orca',
    speciesId: 'PoseidonOrca',
    altSpeciesId: 'IceNarwhal',
    tierTagZh: '终局双矿 10×10 暴产',
    tierTagEn: '10× Coralum + 10× Hexolite',
    breedNoteZh: '海皇鲸同种配（过渡可用常规凉晶鲸）',
    breedNoteEn: 'Neptilius same-species (or Whalaska)',
    drops: [
      { itemId: 'ManganeseOre', labelZh: '珊瑚矿石', labelEn: 'Coralum Ore', qtyText: '×10', rate: 100, highlight: true },
      { itemId: 'StainlessSteel', labelZh: '六棱晶锭', labelEn: 'Hexolite', qtyText: '×10', rate: 100, highlight: true },
      { itemId: 'Diamond', labelZh: '钻石', labelEn: 'Diamond', qtyText: '×1', rate: 30 },
    ],
    verdictZh: '直接产出成品「六棱晶锭」×10（跳过铬铁矿熔炼！）+ 珊瑚矿石×10，后期造终局弹药与重甲最省心。',
    verdictEn: 'Drops finished Hexolite ×10 (bypassing Chromite smelting!) plus Coralum Ore ×10 per butcher.',
    recommendedPassives: BUTCHER_PARENT_PASSIVES,
  },
  {
    id: 'butcher_jetdragon',
    speciesId: 'JetDragon',
    tierTagZh: '烈阳金属 + 超高热核心',
    tierTagEn: 'Soralite + Thermal Core',
    breedNoteZh: '空涡龙同种繁育',
    breedNoteEn: 'Jetragon same-species pair',
    drops: [
      { itemId: 'SkyIslandOre', labelZh: '烈阳金属', labelEn: 'Soralite Ore', qtyText: '×10', rate: 100, highlight: true },
      { itemId: 'Thermal_Core', labelZh: '超高热核心', labelEn: 'Thermal Core', qtyText: '1–2', rate: 100, highlight: true },
      { itemId: 'Diamond', labelZh: '钻石', labelEn: 'Diamond', qtyText: '×1', rate: 30 },
    ],
    verdictZh: '刚登世界树还没解锁 Lv.72 烈阳矿场前，顺手把多余空涡龙胚子塞解体机，直接实现烈阳金属自由。',
    verdictEn: 'Great bridge before Lv.72 Soralite Quarry — turns spare Jetragon hatches into 10× Soralite + Thermal Cores.',
    recommendedPassives: BUTCHER_PARENT_PASSIVES,
  },
  {
    id: 'butcher_centaur',
    speciesId: 'SaintCentaur',
    altSpeciesId: 'BlackCentaur',
    tierTagZh: '成品六棱晶锭 + 大魂 + 钻石',
    tierTagEn: 'Hexolite + Large Soul + Diamond',
    breedNoteZh: '双骑士同种繁育',
    breedNoteEn: 'Paladius / Necromus same-species',
    drops: [
      { itemId: 'StainlessSteel', labelZh: '六棱晶锭', labelEn: 'Hexolite', qtyText: '×10', rate: 100, highlight: true },
      { itemId: 'PalUpgradeStone3', labelZh: '大型帕鲁之魂', labelEn: 'Large Pal Soul', qtyText: '×1', rate: 100, highlight: true },
      { itemId: 'Diamond', labelZh: '钻石', labelEn: 'Diamond', qtyText: '×1', rate: 100 },
    ],
    verdictZh: '老牌天坠毕业肉猪：同样直接出 10 个六棱晶锭免挖铬铁矿，还附送 100% 钻石变现 + 大型魂。',
    verdictEn: 'Classic Feybreak pig: bypasses Chromite smelting for 10× Hexolite while stacking guaranteed Diamonds & Large Souls.',
    recommendedPassives: BUTCHER_PARENT_PASSIVES,
  },
  {
    id: 'butcher_black_griffon',
    speciesId: 'BlackGriffon',
    altSpeciesId: 'BlackMetalDragon',
    tierTagZh: '塑钢 + 碳纤维 + 技术书',
    tierTagEn: 'Plasteel + Carbon + Tech Manual',
    breedNoteZh: '噬魂兽×艾基鲁迦 / 同种配',
    breedNoteEn: 'Maraith × Silvegis / same-species',
    drops: [
      { itemId: 'Plastic', labelZh: '塑钢', labelEn: 'Plasteel', qtyText: '2–3', rate: 100, highlight: true },
      { itemId: 'CarbonFiber', labelZh: '碳纤维', labelEn: 'Carbon Fiber', qtyText: '2–3', rate: 100 },
      { itemId: 'PalUpgradeStone3', labelZh: '大型帕鲁之魂', labelEn: 'Large Pal Soul', qtyText: '×1', rate: 100 },
      { itemId: 'TechnologyBook_G2', labelZh: '革新技术书', labelEn: 'Innovative Tech Manual', qtyText: '×1', rate: 10 },
    ],
    verdictZh: '原油紧张期直接跳炉子印成品塑钢与碳纤维，顺带 10% 抽革新技术书补科技点。',
    verdictEn: 'Prints finished Plasteel & Carbon Fiber when Crude Oil is tight, with a 10% bonus Innovative Tech Manual.',
    recommendedPassives: BUTCHER_PARENT_PASSIVES,
  },
  {
    id: 'butcher_silvegis',
    speciesId: 'WhiteShieldDragon',
    altSpeciesId: 'BlackPuppy',
    tierTagZh: '零下洞产铬铁矿',
    tierTagEn: 'Cave-Free Chromite',
    breedNoteZh: '常规可配 · 中后期即建',
    breedNoteEn: 'Regular breeding pool',
    drops: [
      { itemId: 'Chromium', labelZh: '铬铁矿', labelEn: 'Chromite', qtyText: '2–3', rate: 100, highlight: true },
    ],
    verdictZh: '矿场唯一没有的金属矿！不想反复带墨丸扫天坠洞窟时，繁育艾基鲁迦（2–3 个）走传送带自动产铬铁矿。',
    verdictEn: 'Automates Chromite (the one ore with no quarry) without running Feybreak caves.',
    recommendedPassives: BUTCHER_PARENT_PASSIVES,
  },
  {
    id: 'butcher_mimic_dog',
    speciesId: 'MimicDog',
    tierTagZh: '汪汪币 + 特大修炼书',
    tierTagEn: 'Dog Coin + XL Training Manual',
    breedNoteZh: '旺财同种繁育（抓公母各 1 只即可）',
    breedNoteEn: 'Mimog same-species pair',
    drops: [
      { itemId: 'DogCoin', labelZh: '汪汪币', labelEn: 'Dog Coin', qtyText: '14–21', rate: 100, highlight: true },
      { itemId: 'ExpBoost_04', labelZh: '修炼之书（特大）', labelEn: 'Training Manual (XL)', qtyText: '×1', rate: 20, highlight: true },
      { itemId: 'Money', labelZh: '金币', labelEn: 'Gold Coin', qtyText: '1000–2000', rate: 100 },
    ],
    verdictZh: '单只解体 14–21 汪汪币（叠慷慨+奉献可达 35–52 枚！），全自动搬空奖牌商人个体值果与饰品箱。',
    verdictEn: '14–21 Dog Coins per butcher (35–52 with drop passives!) plus 20% XL Training Manuals.',
    recommendedPassives: BUTCHER_PARENT_PASSIVES,
  },
  {
    id: 'butcher_anubis_lotus',
    speciesId: 'LotusDragon',
    altSpeciesId: 'Anubis',
    tierTagZh: '中后期亲民大魂猪',
    tierTagEn: 'Easy Large Soul Pig',
    breedNoteZh: '常规可配 · 沁莲龙 / 塞赫麦特 / 阿努比斯',
    breedNoteEn: 'Regular pool (Ophydia / Sekhmet / Anubis)',
    drops: [
      { itemId: 'PalUpgradeStone3', labelZh: '大型帕鲁之魂', labelEn: 'Large Pal Soul', qtyText: '1–2', rate: 100, highlight: true },
      { itemId: 'PalOil', labelZh: '优质帕鲁油', labelEn: 'High Quality Pal Oil', qtyText: '4–5', rate: 100 },
    ],
    verdictZh: '1.1 沁莲龙与塞赫麦特常规配方极多，单只稳定掉 1–2 个大型魂（配阿努比斯还能顺带抽 5% 革新技术书）。',
    verdictEn: 'Easy regular-breeding pig dropping 1–2 Large Pal Souls + 4–5 Pal Oil (Anubis also gives 5% Tech Manuals).',
    recommendedPassives: BUTCHER_PARENT_PASSIVES,
  },
  {
    id: 'butcher_nightstar',
    speciesId: 'NightBlueHorse_Neutral',
    altSpeciesId: 'MoonChild',
    tierTagZh: '全自动夜星砂',
    tierTagEn: 'Automated Nightstar Sand',
    breedNoteZh: '缀夜星常规可配 / 日耀驹同种配',
    breedNoteEn: 'Wistella regular / Starryon Primo',
    drops: [
      { itemId: 'NightStone', labelZh: '夜星砂', labelEn: 'Nightstar Sand', qtyText: '1–2', rate: 100, highlight: true },
      { itemId: 'Leather', labelZh: '皮革', labelEn: 'Leather', qtyText: '2–3', rate: 100 },
    ],
    verdictZh: '告别晚上满世界找海滩发光点捡夜星砂，批量繁育缀夜星或日耀驹即可流水线稳定供货。',
    verdictEn: 'Replaces nighttime beach scavenging for Nightstar Sand via automated conveyor butchering.',
    recommendedPassives: BUTCHER_PARENT_PASSIVES,
  },
  {
    id: 'butcher_mammoth',
    speciesId: 'GrassMammoth',
    tierTagZh: '咖喱巨兽肉 + 帕鲁油',
    tierTagEn: 'Mammorest Curry Meat + Oil',
    breedNoteZh: '常规可配 · 中期即可起步',
    breedNoteEn: 'Regular breeding pool',
    drops: [
      { itemId: 'PalOil', labelZh: '优质帕鲁油', labelEn: 'High Quality Pal Oil', qtyText: '5–10', rate: 100, highlight: true },
      { itemId: 'Meat_GrassMammoth', labelZh: '森猛犸的巨兽肉', labelEn: 'Mammorest Meat', qtyText: '×2', rate: 100, highlight: true },
      { itemId: 'Leather', labelZh: '皮革', labelEn: 'Leather', qtyText: '5–10', rate: 100 },
    ],
    verdictZh: '打高难塔主与【霸】前必吃的「森猛犸咖喱（攻+25%/防+25%）」唯一肉源，同时一把狂爆 5–10 瓶优质帕鲁油。',
    verdictEn: 'Only source of Mammorest Meat for endgame Attack/Defense Curry, plus 5–10 Pal Oil per Pal.',
    recommendedPassives: BUTCHER_PARENT_PASSIVES,
  },
];

/** 四、矿场与肉猪都无法彻底替代、需长期手刷或挂远征的硬瓶颈 */
export const TIER4_SCARCE_BOTTLENECKS: ScarceBottleneckGuide[] = [
  {
    id: 'scarce_predator',
    itemId: 'PredatorCrystal',
    titleZh: '捕食者核心（29 处野外定点）',
    titleEn: 'Predator Core (29 Wild Spawns)',
    tagZh: '必须定点手刷',
    tagEn: 'Manual Hunt',
    iconPath: './icons/pals/T_SifuDog_icon_normal.webp',
    sourceZh: '仅击杀帕洛斯主岛 29 处红色光环捕食者帕鲁掉落（不可捕获、不可繁育）。',
    sourceEn: 'Only dropped by defeating the 29 red-aura Predator Pals across Palpagos (uncatchable).',
    tipZh: '做大容量背包袋与后期核心配件刚需；点右侧直开地图「捕食者」图层按传送点顺路扫一圈。',
    tipEn: 'Required for max inventory pouches; toggle the Predator layer on the World Map to sweep by waypoint.',
    jumpMapLayer: 'predator_boss',
    jumpLabelZh: '地图开捕食者图层',
    jumpLabelEn: 'Show Predators on Map',
  },
  {
    id: 'scarce_bounty',
    itemId: 'BountyProof_1',
    titleZh: '通缉犯讨伐证明（33 名通缉犯）',
    titleEn: 'Bounty Tokens (33 Targets)',
    tagZh: '必清优先项',
    tagEn: 'High Priority',
    iconPath: './icons/items/T_icon_item_Jewelry_BountyProof_1.webp',
    sourceZh: '击败或捕获全岛 33 名通缉犯掉落，交给聚落「悬赏官」兑换永久手术台芯片与奖励。',
    sourceEn: 'Dropped by 33 Bounty targets island-wide; turn in to Vigilante Bounty Officers for permanent Surgery Implants.',
    tipZh: '优先换齐工匠/顽强/脑筋/突袭/铁壁 5 张永久芯片，之后每次配种直接省下 1–2 个必带词条槽。',
    tipEn: 'Unlock Artisan, Burly Body, Musclehead, Vanguard & Stronghold first to cut breeding RNG in half.',
    jumpMapLayer: 'bounty_target',
    jumpLabelZh: '地图开通缉犯图层',
    jumpLabelEn: 'Show Bounties on Map',
  },
  {
    id: 'scarce_chromite',
    itemId: 'Chromium',
    titleZh: '铬铁矿（无据点采矿场）',
    titleEn: 'Chromite (No Base Quarry)',
    tagZh: '墨丸洞窟 + 远征 + 肉猪',
    tagEn: 'Smokie + Expedition',
    iconPath: './icons/pals/T_BlackPuppy_icon_normal.webp',
    sourceZh: '天坠之地洞窟与野外头目坑位隐藏矿点，必须带「墨丸」或金属探测器显形。',
    sourceEn: 'Hidden nodes inside Feybreak caves & boss dungeons; reveal with Smokie or Metal Detector.',
    tipZh: '满 4★ 墨丸挖矿 +200%（单坑 300+ 矿）+ 长期挂「传送型帕鲁远征所」天坠路线，或解体海皇鲸直接拿成品六棱晶锭。',
    tipEn: '4★ Smokie triples cave yields; keep Feybreak Expeditions running 24/7, or butcher Neptilius for finished Hexolite.',
    jumpTab: 'codex',
    jumpLabelZh: '看铬铁矿全来源',
    jumpLabelEn: 'Inspect Chromite',
  },
  {
    id: 'scarce_world_tree_water',
    itemId: 'WorldTreeHolyWater',
    titleZh: '世界树圣水、远古遗物与属性晶石',
    titleEn: 'World Tree Holy Water & Relics',
    tagZh: '1.1 终局觉醒瓶颈',
    tagEn: '1.1 Awakening Bottleneck',
    iconPath: './icons/items/T_itemicon_Essential_WhaleWhistle.webp',
    sourceZh: '仅世界树 Lv.70+ 野生帕鲁、野外头目与觉醒挑战掉落，无法靠据点矿场自动生成。',
    sourceEn: 'Only drops from World Tree Lv.70+ wild/alpha/awakening encounters — cannot be base-mined.',
    tipZh: '组「世界树爆率队」（同属性双叠 +160% 或 4★ 幽恋娜手动切肉）配喝圣水清野，效率直接翻倍。',
    tipEn: 'Bring a Drop-Boost squad (+160% dual-element stack) when clearing World Tree spawns.',
    jumpTab: 'teams',
    jumpLabelZh: '看世界树爆率队',
    jumpLabelEn: 'Drop-Boost Squad',
  },
  {
    id: 'scarce_books_iv',
    titleZh: '应用技能书（+1 工种）与个体值果实',
    titleEn: 'Applied Work Books & IV Fruits',
    tagZh: '长期积累型稀缺品',
    tagEn: 'Long-Term Grind',
    iconPath: './icons/items/T_itemicon_Weapon_FishingRod_6.webp',
    sourceZh: '应用技能书靠世界树/天坠金箱、高阶钓鱼、任务与【极】团本；IV 果实靠汪汪币/竞技场/团本。',
    sourceEn: 'Work Books come from World Tree/Feybreak chests, fishing & Raid bosses; IV Fruits from Dog Coins, Arena & Raids.',
    tipZh: '应用技能书千万别喂给非夜行打工宠！全部留给天生暗系夜行毕业打工宠省下吸血鬼槽。',
    tipEn: 'Save Applied Work Books exclusively for naturally nocturnal Dark workers so you save a passive slot.',
    jumpTab: 'codex',
    jumpSubTab: 'active',
    jumpLabelZh: '看技能书 5 大刷法',
    jumpLabelEn: 'Work Book Sources',
  },
  {
    id: 'scarce_schematics',
    titleZh: '传奇设计图与高阶石板碎片',
    titleEn: 'Legendary Schematics & Raid Slabs',
    tagZh: '油田 / 世界树宝箱',
    tagEn: 'Oil Rigs & Chests',
    iconPath: './icons/map/oil_rig.webp',
    sourceZh: 'Lv.55 / Lv.60 油田大宝箱、世界树终局宝箱、天坠地下城与对应野外 Alpha 头目周期刷取。',
    sourceEn: 'Farmed from Lv.55/60 Oil Rig big chests, World Tree chests, Feybreak dungeons, and specific Alpha bosses.',
    tipZh: '去「帕鲁箱与图纸」可实时核对 280 张史诗/传奇图纸里还漏了哪几张及对应掉落点。',
    tipEn: 'Use Palbox & Schematics to audit all 280 Epic/Legendary blueprints against your live save.',
    jumpTab: 'palbox',
    jumpSubTab: 'schematics',
    jumpLabelZh: '核对 280 张图纸',
    jumpLabelEn: 'Audit 280 Schematics',
  },
];
