export type BreedingPresetCategory = 'hot' | 'combat' | 'work' | 'mount' | 'support';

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
  { key: 'combat', label: '战斗主C' },
  { key: 'work', label: '夜行满书打工' },
  { key: 'mount', label: '海陆空坐骑' },
  { key: 'support', label: '石板炮台与挂件' },
];

/**
 * 1.0 / 1.1 终局世界树毕业配种预设库。
 * - 打工宠严格遵循「天生暗系夜行 + 该工种最高基础等级 + 应用技能书补满」原则，省下不眠/吸血鬼格，4 槽全部拉满工速/移速。
 * - 战斗/坐骑/挂件全面纳入世界树虹词（双刃圣剑/破坏神/恶魔之手/次元跳跃）与突变词条（不死之身/特殊体质）。
 * - 所有 speciesId 与 passiveIds 均由单元测试与 public/data/game/game_data.json 严格核验。
 */
export const BREEDING_PRESETS: BreedingPreset[] = [
  // ==================== 战斗主C（1.1 终局战力 + 世界树/突变词条） ====================
  {
    id: 'combat_world_tree_dragon',
    category: 'combat',
    featured: true,
    label: '终局顶点 · 枯星龙',
    roleTag: '200三维·双世界树',
    tip: '1.0/1.1 面板天花板（200/200/200），双刃圣剑+破坏神+鬼神+沉着冷静极限核爆（破坏神降血，适合速杀/走位流）。',
    speciesId: 'WorldTreeDragon',
    passiveIds: ['WorldTree_ATK', 'WorldTree_ATK_DEF', 'PAL_ALLAttack_up3', 'CoolTimeReduction_Up_1'],
  },
  {
    id: 'combat_wing_golem_fire',
    category: 'combat',
    featured: true,
    label: '铁血战神 · 丹烽',
    roleTag: '自拐+210%攻防',
    tip: '伙伴技「铁血卫士模式」自身攻防最高 +210%，双刃圣剑+鬼神拉爆输出，不死之身窃血回血完美对冲扣防，单刷/高难真神。',
    speciesId: 'WingGolem_Fire',
    passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'MutationPal_Immortal', 'CoolTimeReduction_Up_1'],
  },
  {
    id: 'combat_blue_sky_dragon',
    category: 'combat',
    featured: true,
    label: '龙队主C · 霄龙',
    roleTag: '龙队叠攻·可跨配',
    tip: '1.1 苍天统治者（沁莲龙×灵曦龙可配），按队内龙系数量叠攻，配双刃圣剑+鬼神+侵略者+沉着冷静。',
    speciesId: 'BlueSkyDragon',
    passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'Invader', 'CoolTimeReduction_Up_1'],
  },
  {
    id: 'combat_night_lady_dark',
    category: 'combat',
    label: '噩梦主C · 贝菈露洁',
    roleTag: '150攻·2.5倍大招',
    tip: '150 高攻面板配 2.5 倍「噩梦绽放」，双刃圣剑+鬼神+魔女+沉着冷静，石板团本暗系核心输出。',
    speciesId: 'NightLady_Dark',
    passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'Witch', 'CoolTimeReduction_Up_1'],
  },
  {
    id: 'combat_ice_horse_dark',
    category: 'combat',
    label: '黑天马 · 唤夜兽',
    roleTag: '骑乘暗转+40%',
    tip: '140/140/135 高三维且可跨配继承传说（唤冬兽×雷冥鸟），骑乘将玩家伤害转暗属性并增伤 40%（兼暗系 Lv.7 采集）。',
    speciesId: 'IceHorse_Dark',
    passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'Legend', 'CoolTimeReduction_Up_1'],
  },
  {
    id: 'combat_black_centaur',
    category: 'combat',
    label: '双骑联动 · 混沌骑士',
    roleTag: '145攻·召圣光齐射',
    tip: '双枪一闪可召唤队内圣光骑士联手齐射，双刃圣剑+鬼神+传说配不死之身兼顾爆发与持续站场。',
    speciesId: 'BlackCentaur',
    passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'Legend', 'MutationPal_Immortal'],
  },
  {
    id: 'combat_king_bahamut_dragon',
    category: 'combat',
    label: '熔岩团本 · 殁殃',
    roleTag: '150攻·永炎克制',
    tip: '150 攻面板 + 队内龙系克制增伤 40%，双刃圣剑+鬼神+永炎+沉着冷静，团本群殴老牌主力。',
    speciesId: 'KingBahamut_Dragon',
    passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'EternalFlame', 'CoolTimeReduction_Up_1'],
  },

  // ==================== 夜行满书打工（全员暗系天生夜行 + 最高基础等级 + 技能书堆满，4 槽纯工速/移速） ====================
  {
    id: 'work_monochrome_queen',
    category: 'work',
    featured: true,
    label: '夜行手工 · 墨罗娜',
    roleTag: '暗系手工8·免书满槽',
    tip: '天生暗系夜行 + 基础手工直接 Lv.8 免吃书！4 槽全工速（恶魔之手+卓绝+工匠+社畜 = +245%），配 α 波/诊疗所压 SAN。',
    speciesId: 'MonochromeQueen',
    passiveIds: ['WorldTree_CraftSpeed', 'CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave'],
  },
  {
    id: 'work_black_metal_dragon',
    category: 'work',
    featured: true,
    label: '夜行采矿 · 魔渊龙',
    roleTag: '暗系采矿7·4槽工速',
    tip: '暗系最高基础采矿 Lv.7（4 星或 1 本技能书即满），比非暗系省下吸血鬼格，4 槽纯工速 +245% 全天候满负荷挖矿。',
    speciesId: 'BlackMetalDragon',
    passiveIds: ['WorldTree_CraftSpeed', 'CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave'],
  },
  {
    id: 'work_manticore_dark',
    category: 'work',
    label: '夜行生火 · 狱阎王',
    roleTag: '暗系生火5+技能书',
    tip: '暗系最高基础生火 Lv.5（常规可配、吃书补满），天生不睡觉释放全部 4 槽堆 +245% 工速，实际 24h 烧炉效率反超非暗系。',
    speciesId: 'Manticore_Dark',
    passiveIds: ['WorldTree_CraftSpeed', 'CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave'],
  },
  {
    id: 'work_ghost_anglerfish',
    category: 'work',
    label: '夜行浇水 · 冥灯鱼',
    roleTag: '暗系浇水5+技能书',
    tip: '暗系最高基础浇水 Lv.5（常规可配、吃书补满），天生夜行免占吸血鬼格，4 槽纯工速 +245% 碾压非暗系水宠。',
    speciesId: 'GhostAnglerfish',
    passiveIds: ['WorldTree_CraftSpeed', 'CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave'],
  },
  {
    id: 'work_flower_prince',
    category: 'work',
    label: '夜行播种 · 夜蔓爵',
    roleTag: '暗系播种8·免书满槽',
    tip: '暗草双系基础播种 Lv.8 免吃书，天生不睡觉四槽纯工速 +245%（放队伍还能免世界树毒气）。',
    speciesId: 'FlowerPrince',
    passiveIds: ['WorldTree_CraftSpeed', 'CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave'],
  },
  {
    id: 'work_hades_bird_electric',
    category: 'work',
    label: '夜行发电 · 雷鸣鸟',
    roleTag: '暗系发电4+技能书',
    tip: '暗系最高基础发电 Lv.4（吃书补满），天生夜行省下不眠格，4 槽纯工速 +245% 24h 稳带多台采油机不断电。',
    speciesId: 'HadesBird_Electric',
    passiveIds: ['WorldTree_CraftSpeed', 'CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave'],
  },
  {
    id: 'work_ghost_dragon_transport',
    category: 'work',
    featured: true,
    label: '纯搬运王 · 灵曦龙',
    roleTag: '暗系纯搬6·+120%移速',
    tip: '暗系最高基础搬运 Lv.6 且仅有搬运单工种零分心！天生夜行把 4 槽全给移速（次元跳跃+神速+健将+传说 = +120%），吃书满级后清地速度独一档。',
    speciesId: 'GhostDragon',
    passiveIds: ['WorldTree_MoveSpeed', 'MoveSpeed_up_3', 'MoveSpeed_up_2', 'Legend'],
  },
  {
    id: 'work_white_deer_dark',
    category: 'work',
    label: '夜行伐木 · 织夜鹿',
    roleTag: '暗系伐木8·免书满槽',
    tip: '天生暗系夜行 + 基础伐木 Lv.8 免吃书，4 槽纯工速 +245% 全天候砍木供炭。',
    speciesId: 'WhiteDeer_Dark',
    passiveIds: ['WorldTree_CraftSpeed', 'CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave'],
  },
  {
    id: 'work_bird_dragon_ice',
    category: 'work',
    label: '夜行冷却 · 霜歌龙',
    roleTag: '暗系冷却2+技能书',
    tip: '暗系天生夜行冷却宠（吃书堆满），4 槽纯工速 24h 锁冷冰箱与食物箱，彻底告别半夜睡觉化冰。',
    speciesId: 'BirdDragon_Ice',
    passiveIds: ['WorldTree_CraftSpeed', 'CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave'],
  },

  // ==================== 海陆空坐骑（世界树「次元跳跃」跑图毕业） ====================
  {
    id: 'mount_jet_dragon',
    category: 'mount',
    featured: true,
    label: '次元空骑 · 空涡龙',
    roleTag: '全图最快空骑',
    tip: '世界树「次元跳跃」+神速+传说直接 +100% 移速，配永动机 +75% 耐力，大世界飞行天花板。',
    speciesId: 'JetDragon',
    passiveIds: ['WorldTree_MoveSpeed', 'MoveSpeed_up_3', 'Legend', 'Stamina_Up_3'],
  },
  {
    id: 'mount_legend_deer',
    category: 'mount',
    label: '护盾地骑 · 默世鹿',
    roleTag: '无敌盾·三段跳',
    tip: '1.0/1.1 庇佑圣盾可抵御一切攻击 + 骑乘 3 段跳，次元跳跃+神速+传说+永动机，世界树与地下城跑图神骑。',
    speciesId: 'LegendDeer',
    passiveIds: ['WorldTree_MoveSpeed', 'MoveSpeed_up_3', 'Legend', 'Stamina_Up_3'],
  },
  {
    id: 'mount_poseidon_orca',
    category: 'mount',
    label: '极速水骑 · 海皇鲸',
    roleTag: '水速拉满·追击',
    tip: '次元跳跃+破浪王者+游泳健将+永动机，外海油田与跨海探图极速水骑，并肩作战还能水枪追击。',
    speciesId: 'PoseidonOrca',
    passiveIds: ['WorldTree_MoveSpeed', 'SwimSpeed_up_3', 'SwimSpeed_up_2', 'Stamina_Up_3'],
  },

  // ==================== 石板炮台与队伍挂件（1.1 实战功能位） ====================
  {
    id: 'support_king_whale_turret',
    category: 'support',
    featured: true,
    label: '石板炮台 · 奥沧鲸',
    roleTag: '常驻基地空中炮轰',
    tip: '据点限召 1 只，高空盘旋远程炮轰入侵据点的石板 Boss；主堆双刃圣剑+鬼神+沉着冷静打支援火力，不死之身保续航。',
    speciesId: 'KingWhale',
    passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'CoolTimeReduction_Up_1', 'MutationPal_Immortal'],
  },
  {
    id: 'support_monochrome_buff',
    category: 'support',
    label: '异种增伤 · 墨罗娜',
    roleTag: '玩家攻+80%挂件',
    tip: '队内帕鲁全异种时给玩家最高 +80% 攻击！词条选突袭+铁壁+特殊体质（免毒/灼烧+玩家回血）+疗愈教练。',
    speciesId: 'MonochromeQueen',
    passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'MutationPal_Mutant', 'AutoHPRegeneRate_Passive'],
  },
  {
    id: 'support_orserk_stack',
    category: 'support',
    label: '枪械叠层 · 波鲁杰克斯',
    roleTag: '全队攻防+150%',
    tip: '子弹命中敌人最高叠 30 层全队攻防 +150%，配突袭+铁壁+特殊体质+装填大师，枪械输出队核心拐。',
    speciesId: 'ThunderDragonMan',
    passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'MutationPal_Mutant', 'ReloadSpeedUp_Passive'],
  },
  {
    id: 'support_mothman_worldtree',
    category: 'support',
    label: '世界树抗孢 · 暮尘蛾',
    roleTag: '免爆孢·缠绕引爆',
    tip: '世界树探图刚需：全队免受爆炸孢子影响 + 攻击缠绕目标引爆 60% 额外伤害（兼 Lv.8 制药王）。',
    speciesId: 'Mothman',
    passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'MutationPal_Mutant', 'PlayerSP_DecreaseRate_Passive'],
  },
  {
    id: 'support_cowpal_ranch',
    category: 'support',
    label: '蛋糕产奶 · 波霸牛',
    roleTag: '牧场之主+恶魔手',
    tip: '非暗系专职产奶位：牧场之主+恶魔之手+卓绝技艺+吸血鬼，24h 极限产奶支撑高频配种蛋糕消耗。',
    speciesId: 'Cowpal',
    passiveIds: ['WorkSuitabilityAddRank_MonsterFarm_2', 'WorldTree_CraftSpeed', 'CraftSpeed_up3', 'Vampire'],
  },
];
