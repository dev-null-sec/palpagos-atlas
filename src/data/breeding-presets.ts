export type BreedingPresetCategory = 'hot' | 'work' | 'combat' | 'mount' | 'utility';

export interface BreedingPreset {
  id: string;
  category: Exclude<BreedingPresetCategory, 'hot'>;
  featured?: boolean;
  label: string;
  roleTag: string;
  tip: string;
  speciesId: string;
  passiveIds: string[];
}

export const BREEDING_PRESET_CATEGORIES: Array<{ key: BreedingPresetCategory; label: string }> = [
  { key: 'hot', label: '热门' },
  { key: 'work', label: '打工毕业' },
  { key: 'combat', label: '战斗攻坚' },
  { key: 'mount', label: '海陆空坐骑' },
  { key: 'utility', label: '功能辅助' },
];

/**
 * 1.0 / 1.1 玩家高频毕业配种预设库。
 * 所有 speciesId 与 passiveIds 均严格对应 public/data/game/game_data.json 中的实机原版 ID，
 * 并由单测强制校验，杜绝拼写错位触发 MOD 兜底标签。
 */
export const BREEDING_PRESETS: BreedingPreset[] = [
  // ==================== 打工毕业 ====================
  {
    id: 'work_anubis',
    category: 'work',
    featured: true,
    label: '全能手工 · 阿努比斯',
    roleTag: '手工6/采矿6',
    tip: '24 小时不眠流水线劳模，卓绝+工匠+社畜拉满工速，吸血鬼补夜班。',
    speciesId: 'Anubis',
    passiveIds: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'Vampire'],
  },
  {
    id: 'work_monochrome_queen',
    category: 'work',
    featured: true,
    label: '暗系手工王 · 墨罗娜',
    roleTag: '手工8·天生夜行',
    tip: '1.1 满级手工暗系宠，天生不睡觉无需夜行词条，4 槽全部叠加工速。',
    speciesId: 'MonochromeQueen',
    passiveIds: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1'],
  },
  {
    id: 'work_black_metal_dragon',
    category: 'work',
    label: '暗系矿工 · 魔渊龙',
    roleTag: '采矿7·天生夜行',
    tip: '暗系全天候挖矿主力，免吸血鬼占格，四工速词条最大化金属/六棱晶产量。',
    speciesId: 'BlackMetalDragon',
    passiveIds: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'CraftSpeed_up1'],
  },
  {
    id: 'work_wing_golem_transport',
    category: 'work',
    featured: true,
    label: '极速搬运 · 泰锋',
    roleTag: '搬运7·移速流',
    tip: '搬运只看移动速度不吃工速！三移速搭配吸血鬼，矿场/农田 24h 清地不卡矿。',
    speciesId: 'WingGolem',
    passiveIds: ['MoveSpeed_up_3', 'MoveSpeed_up_2', 'Legend', 'Vampire'],
  },
  {
    id: 'work_umihebi_fire',
    category: 'work',
    label: '24h 烧炉 · 腾炎龙',
    roleTag: '生火7',
    tip: '电炉冶炼与料理主厨，工速三件套搭配吸血鬼保持夜间不断火。',
    speciesId: 'Umihebi_Fire',
    passiveIds: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'Vampire'],
  },
  {
    id: 'work_thunder_dragon_man',
    category: 'work',
    label: '满级发电 · 波鲁杰克斯',
    roleTag: '发电8',
    tip: '采油机与大型工业据点供电核心，24h 不断电防停产。',
    speciesId: 'ThunderDragonMan',
    passiveIds: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'Vampire'],
  },

  // ==================== 战斗攻坚 ====================
  {
    id: 'combat_black_griffon',
    category: 'combat',
    featured: true,
    label: '暗龙核爆 · 异构格里芬',
    roleTag: '四攻通用模板',
    tip: '常规可跨种继承「传说」的终局输出范本：鬼神+传说+脑筋+沉着冷静。',
    speciesId: 'BlackGriffon',
    passiveIds: ['PAL_ALLAttack_up3', 'Legend', 'Noukin', 'CoolTimeReduction_Up_1'],
  },
  {
    id: 'combat_ice_horse',
    category: 'combat',
    label: '冰系主C · 唤冬兽',
    roleTag: '冰伤爆发',
    tip: '高塔与龙系头目克星，鬼神+传说+冰帝+沉着冷静兼顾爆发与循环。',
    speciesId: 'IceHorse',
    passiveIds: ['PAL_ALLAttack_up3', 'Legend', 'ElementBoost_Ice_2_PAL', 'CoolTimeReduction_Up_1'],
  },
  {
    id: 'combat_king_bahamut_dragon',
    category: 'combat',
    label: '团本输出 · 殁殃',
    roleTag: '永炎火雷核',
    tip: '团本自交毕业搭配，保留专属「永炎」并补齐鬼神、脑筋与沉着冷静。',
    speciesId: 'KingBahamut_Dragon',
    passiveIds: ['PAL_ALLAttack_up3', 'EternalFlame', 'Noukin', 'CoolTimeReduction_Up_1'],
  },
  {
    id: 'combat_king_whale',
    category: 'combat',
    featured: true,
    label: '「霸」攻坚 · 奥沧鲸',
    roleTag: '自交坦攻',
    tip: '1.1 极限难度站场方案：鬼神+金刚之躯+沉着冷静+吸血鬼（纯自交可达，不依赖传说）。',
    speciesId: 'KingWhale',
    passiveIds: ['PAL_ALLAttack_up3', 'Deffence_up3', 'CoolTimeReduction_Up_1', 'Vampire'],
  },

  // ==================== 海陆空坐骑 ====================
  {
    id: 'mount_jet_dragon',
    category: 'mount',
    featured: true,
    label: '极速飞骑 · 空涡龙',
    roleTag: '全图最快空骑',
    tip: '大世界跑图/收翠叶鼠毕业配置：神速+运动健将+传说+永动机。',
    speciesId: 'JetDragon',
    passiveIds: ['MoveSpeed_up_3', 'MoveSpeed_up_2', 'Legend', 'Stamina_Up_3'],
  },
  {
    id: 'mount_fengyun_deeper',
    category: 'mount',
    label: '地下城地骑 · 云海鹿',
    roleTag: '二段跳不卡门',
    tip: '地下城与油田穿梭手感天花板，体积小不易卡地形，三移速配永动机。',
    speciesId: 'FengyunDeeper',
    passiveIds: ['MoveSpeed_up_3', 'MoveSpeed_up_2', 'Legend', 'Stamina_Up_3'],
  },
  {
    id: 'mount_poseidon_orca',
    category: 'mount',
    label: '水上冲浪 · 海皇鲸',
    roleTag: '高速水骑',
    tip: '跨海刷油田与外海探索水骑：破浪王者+游泳健将+神速+永动机。',
    speciesId: 'PoseidonOrca',
    passiveIds: ['SwimSpeed_up_3', 'SwimSpeed_up_2', 'MoveSpeed_up_3', 'Stamina_Up_3'],
  },

  // ==================== 功能辅助 ====================
  {
    id: 'util_yakumo_work',
    category: 'utility',
    featured: true,
    label: '抓打工词条 · 八云犬',
    roleTag: '野外传词条',
    tip: '出战抓野生头目/传说时直接传递毕业打工四词条，大幅减少配种代数。',
    speciesId: 'GuardianDog',
    passiveIds: ['CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave', 'Vampire'],
  },
  {
    id: 'util_yakumo_combat',
    category: 'utility',
    label: '抓战斗词条 · 八云犬',
    roleTag: '野外传战斗虹词',
    tip: '专传顶级战斗词条（已自动避开八云犬机制无法传递的「传说」与属性帝）。',
    speciesId: 'GuardianDog',
    passiveIds: ['PAL_ALLAttack_up3', 'Deffence_up3', 'CoolTimeReduction_Up_1', 'Vampire'],
  },
  {
    id: 'util_cowpal_ranch',
    category: 'utility',
    label: '蛋糕产奶 · 波霸牛',
    roleTag: '1.1 牧场毕业',
    tip: '携带 1.1 虹词「牧场之主」+ 工速 + 吸血鬼，24h 稳定供给配种蛋糕牛奶。',
    speciesId: 'Cowpal',
    passiveIds: ['WorkSuitabilityAddRank_MonsterFarm_2', 'CraftSpeed_up3', 'CraftSpeed_up2', 'Vampire'],
  },
  {
    id: 'util_eagle_glider',
    category: 'utility',
    label: '随身挂件 · 天擒鸟',
    roleTag: '滑翔+人物四增益',
    tip: '人物攻防耐力回血四件套挂件，兼具全游戏最强战中滑翔机动。',
    speciesId: 'Eagle',
    passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'PlayerSP_DecreaseRate_Passive', 'AutoHPRegeneRate_Passive'],
  },
];
