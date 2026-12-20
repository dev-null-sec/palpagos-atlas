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
  { key: 'support', label: '石板炮台与战斗挂件' },
];

/**
 * 1.0 / 1.1 终局世界树毕业配种预设库（仅收录真正值得花蛋糕洗 4 词条的高 ROI 目标）。
 * - 爆率/减重/负重/开箱/钓鱼/探宝等工具宠只需野外抓满 4★ 浓缩即可，已移至「配队与备战 · 刷材与爆率」页，不再误导玩家洗 4 词条。
 * - 打工宠严格遵循「天生暗系夜行 + 该工种最高基础等级 + 应用技能书补满」原则，4 槽全部拉满工速/移速（其中工匠精神/社畜/运动健将/沉着冷静可由帕鲁手术台直接补打省蛋糕）。
 * - 所有 speciesId 与 passiveIds 均由单元测试对照 public/data/game/game_data.json 严格核验。
 */
export const BREEDING_PRESETS: BreedingPreset[] = [
  // ==================== 战斗主C（1.1 终局战力 + 世界树/突变词条） ====================
  {
    id: 'combat_world_tree_dragon',
    category: 'combat',
    featured: true,
    label: '终局顶点 · 枯星龙',
    roleTag: '200三维·双世界树',
    tip: '1.0/1.1 面板天花板（200/200/200），双刃圣剑+破坏神+鬼神配沉着冷静（沉着冷静可在手术台用竞技场芯片直接补打）。',
    speciesId: 'WorldTreeDragon',
    passiveIds: ['WorldTree_ATK', 'WorldTree_ATK_DEF', 'PAL_ALLAttack_up3', 'CoolTimeReduction_Up_1'],
  },
  {
    id: 'combat_wing_golem_fire',
    category: 'combat',
    featured: true,
    label: '铁血战神 · 丹烽',
    roleTag: '自拐+210%攻防',
    tip: '伙伴技「铁血卫士模式」自身攻防最高 +210%，双刃圣剑+鬼神+不死之身（吸血对冲扣防），沉着冷静可用手术台芯片补打。',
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
    tip: '150 高攻面板配 2.5 倍「噩梦绽放」，双刃圣剑+鬼神+魔女+沉着冷静，石板团本与四保一暗队核心输出。',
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
    tip: '150 攻面板 + 队内龙系克制增伤 40%，双刃圣剑+鬼神+永炎+沉着冷静，龙队与石板团本高爆发副C。',
    speciesId: 'KingBahamut_Dragon',
    passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'EternalFlame', 'CoolTimeReduction_Up_1'],
  },

  // ==================== 夜行满书打工（全员暗系天生夜行 + 最高基础等级 + 技能书补满，工匠/社畜可手术台补打） ====================
  {
    id: 'work_monochrome_queen',
    category: 'work',
    featured: true,
    label: '夜行手工 · 墨罗娜',
    roleTag: '暗系手工8·免书满槽',
    tip: '天生暗系夜行 + 基础手工 Lv.8 免吃书！配种只需锁「恶魔之手+卓绝技艺」，工匠精神与社畜直接上手术台植入省大量蛋糕。',
    speciesId: 'MonochromeQueen',
    passiveIds: ['WorldTree_CraftSpeed', 'CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave'],
  },
  {
    id: 'work_black_metal_dragon',
    category: 'work',
    featured: true,
    label: '夜行采矿 · 魔渊龙',
    roleTag: '暗系采矿7·4槽工速',
    tip: '暗系最高基础采矿 Lv.7（4 星或 1 本技能书即满），比非暗系省下吸血鬼格，4 槽纯工速 +245% 全天候挖矿。',
    speciesId: 'BlackMetalDragon',
    passiveIds: ['WorldTree_CraftSpeed', 'CraftSpeed_up3', 'CraftSpeed_up2', 'PAL_CorporateSlave'],
  },
  {
    id: 'work_manticore_dark',
    category: 'work',
    label: '夜行生火 · 狱阎王',
    roleTag: '暗系生火5+技能书',
    tip: '暗系最高基础生火 Lv.5（常规可配、吃书补满），天生不睡觉释放全部 4 槽堆 +245% 工速，24h 烧炉效率反超非暗系。',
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
    tip: '暗草双系基础播种 Lv.8 免吃书，天生不睡觉四槽纯工速 +245% 全天候种田。',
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
    tip: '暗系最高基础搬运 Lv.6 且仅有搬运单工种零分心！配种锁「次元跳跃+神速+传说」，运动健将用手术台竞技场芯片直打。',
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
    roleTag: '水速拉满·打捞神骑',
    tip: '次元跳跃+破浪王者+永动机配游泳健将（手术台可直打），外海油田与磁力打捞刷技能书必备极速水骑。',
    speciesId: 'PoseidonOrca',
    passiveIds: ['WorldTree_MoveSpeed', 'SwimSpeed_up_3', 'SwimSpeed_up_2', 'Stamina_Up_3'],
  },

  // ==================== 石板炮台与战斗挂件（真正需要 4 词条叠加光环的高 ROI 位置） ====================
  {
    id: 'support_king_whale_turret',
    category: 'support',
    featured: true,
    label: '石板炮台 · 奥沧鲸',
    roleTag: '常驻基地空中炮轰',
    tip: '据点限召 1 只，高空盘旋远程炮轰入侵据点的石板 Boss；主堆双刃圣剑+鬼神+不死之身，沉着冷静手术台直打。',
    speciesId: 'KingWhale',
    passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'CoolTimeReduction_Up_1', 'MutationPal_Immortal'],
  },
  {
    id: 'support_monochrome_buff',
    category: 'support',
    featured: true,
    label: '人形核心 · 墨罗娜',
    roleTag: '玩家攻+80%·4光环',
    tip: '全队 5 异种给玩家 +80% 攻击！必洗 4 玩家向光环（突袭指挥官+铁壁军师+装填大师+特殊体质）。',
    speciesId: 'MonochromeQueen',
    passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
  },
  {
    id: 'support_shark_blue_buff',
    category: 'support',
    label: '人形挂件 · 鲨小子',
    roleTag: '玩家攻+20%·4光环',
    tip: '与红小鲨属独立物种，同带不破坏墨罗娜 +80%；洗齐突袭+铁壁+装填+特殊体质，一劳永逸服务全人形射击队。',
    speciesId: 'SharkKid',
    passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
  },
  {
    id: 'support_shark_red_buff',
    category: 'support',
    label: '人形挂件 · 红小鲨',
    roleTag: '火亚种+20%·4光环',
    tip: '火属性亚种独立计物种，和蓝小鲨一起构成 +120% 玩家攻击底座；同样洗 4 玩家光环词条。',
    speciesId: 'SharkKid_Fire',
    passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
  },
  {
    id: 'support_snow_peafowl_reload',
    category: 'support',
    label: '装弹挂件 · 白真雪雀',
    roleTag: '换弹+50%·4光环',
    tip: '泛用人形射击队核心 4 号位（装弹速度 +50%），配齐突袭+铁壁+装填+特殊体质让枪械手感质变。',
    speciesId: 'SnowPeafowl',
    passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
  },
  {
    id: 'support_orserk_stack',
    category: 'support',
    label: '帕鲁队叠层 · 波鲁杰克斯',
    roleTag: '全队攻防+150%',
    tip: '子弹命中叠满 30 层给并肩帕鲁最高 +150% 攻防；帕鲁体系里只走保命词条（守护圣盾+金刚之躯+特殊体质+铁壁军师）。',
    speciesId: 'ThunderDragonMan',
    passiveIds: ['WorldTree_DEF', 'Deffence_up3', 'MutationPal_Mutant', 'TrainerDEF_UP_1'],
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
