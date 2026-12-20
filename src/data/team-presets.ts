export type TeamTrack = 'human' | 'pal' | 'explore';

export interface TeamFlexOption {
  /** 短标签，如 "火" / "暗" / "铬铁矿" / "免钥匙" */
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

export const TEAM_TRACK_META: Record<TeamTrack, { label: string; desc: string }> = {
  human: {
    label: '人形帕鲁体系',
    desc: '全员围绕玩家本体输出与枪械循环拉满，绝不混入放宠主C',
  },
  pal: {
    label: '帕鲁体系',
    desc: '舍弃玩家本体输出，全员只为放大核心帕鲁战力与防暴毙',
  },
  explore: {
    label: '刷材料与探图',
    desc: '围绕世界树环境免疫、防树矿消失、采集减重与开箱配置（不锁死五人）',
  },
};

const PLAYER_GUN_PASSIVES = ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'];
const PAL_SUPPORT_DEF_PASSIVES = ['WorldTree_DEF', 'Deffence_up3', 'MutationPal_Mutant', 'TrainerDEF_UP_1'];

/** 后台挂件通用补刀果实组合（零陷阱、出手快、无需强刷原生技能） */
const UTILITY_BACKLINE_SKILLS = ['HolyBlast', 'FlameFunnel', 'AirBlade'];

/**
 * 1.0 / 1.1 实机毕业 5 帕配队预设库（核心位 + 可切换灵活替补位 + 技能果实实战配招）。
 * - 严格区分「人形帕鲁体系」「帕鲁体系」「刷材料与探图」三套底层逻辑，绝不混搭稀释槽位。
 * - 主动技全部遵循「专属/强力大招 + 技能果实脱手/短CD（光击阵/流火/真空刃/冰极冻域/念动引力等）」，严禁塞入僵直/自爆/延迟陷阱技能。
 * - 后台光环/工具位统一标注 isBacklineSlot，提示无需刻意刷原生技能。
 */
export const TEAM_PRESETS: TeamPreset[] = [
  // ==================== 一、人形帕鲁体系（墨罗娜 + 蓝小鲨 + 红小鲨 核心底座） ====================
  {
    id: 'human_monochrome_element',
    track: 'human',
    trackLabel: '人形帕鲁',
    shortLabel: '墨罗娜双鲨转属',
    title: '墨罗娜双鲨 · 转属克制玩家C（上限天花板）',
    archetypeTag: '3 核心 + 2 灵活',
    mathTag: '伙伴攻 +170% · 裸 3.20×~4.05×',
    mathSummaryZh: '墨罗娜(+80%) + 蓝小鲨(+20%) + 红小鲨(+20%) + 召唤转属(+50%) = +170% 伙伴攻（加 5×突袭 +50%）：裸伤加算 3.20× / 转属乘算 4.05×，高于旧版「4 鲨 + 唤夜兽」（+120% → 2.70× / 3.22×）；再叠克制拐 +40% 命中弱点可达 ~6.08×~8.51×。',
    summaryZh: '核心 3 槽锁死「墨罗娜 + 蓝小鲨 + 红小鲨」(+120% 底座)；后 2 槽做成灵活替补位，直接点选即可切换七属性召唤转属(+50%)与对应克制增伤(+40%)。',
    rotationZh: '先在下方灵活位选定对应 Boss 弱点的「转属宠 + 克制拐」→ 战斗时放出转属宠即可转属增伤 +50% 并释放坐骑位 → 用毕业高伤武器倾泻火力。',
    caveatZh: '只要 5 只物种不同即可触发墨罗娜 +80%（蓝小鲨与红小鲨属不同物种）；转属宠站场只为给玩家附魔，主动技用果实补光击阵/流火/真空刃防发呆即可。',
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
          {
            tagZh: '火',
            speciesId: 'FoxMage',
            activeSkillIds: ['FlameFunnel', 'HolyBlast', 'AirBlade'],
            whyZh: '召唤转为火属性，玩家攻击 +(30~50)%，适合打冰/草弱目标。',
          },
          {
            tagZh: '暗',
            speciesId: 'FoxMage_Dark',
            activeSkillIds: ['Psychokinesis', 'DarkLegion', 'AirBlade'],
            whyZh: '召唤转为暗属性，玩家攻击 +(30~50)%，适合打无属性目标。',
          },
          {
            tagZh: '冰',
            speciesId: 'IceWitch',
            activeSkillIds: ['IceAge', 'HolyBlast', 'AirBlade'],
            whyZh: '召唤转为冰属性，玩家攻击 +(30~50)%，适合打龙系目标。',
          },
          {
            tagZh: '水',
            speciesId: 'StuffedShark',
            activeSkillIds: ['SeaGush', 'WallSplash', 'AirBlade'],
            whyZh: '召唤转为水属性，玩家攻击 +(30~50)%，适合打火系目标。',
          },
          {
            tagZh: '雷',
            speciesId: 'ScorpionMan_Electric',
            activeSkillIds: ['RangeThunder', 'HolyBlast', 'AirBlade'],
            whyZh: '召唤转为雷属性，玩家攻击 +(30~50)%，适合打水系目标。',
          },
          {
            tagZh: '地',
            speciesId: 'Anubis',
            activeSkillIds: ['RockBeat', 'HolyBlast', 'AirBlade'],
            whyZh: '召唤转为地属性，玩家攻击 +(30~50)%，适合打雷系目标。',
          },
          {
            tagZh: '草',
            speciesId: 'GrassMinotaur',
            activeSkillIds: ['WindBurst', 'CrossWind', 'AirBlade'],
            whyZh: '召唤转为草属性，玩家攻击 +(30~50)%，适合打地系目标。',
          },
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
          {
            tagZh: '火克',
            speciesId: 'StuffedShark_Fire',
            activeSkillIds: ['Unique_StuffedShark_HiddenWeapon', 'FlameFunnel', 'HolyBlast'],
            whyZh: '火属性克制增伤 (25~40)%，兼背包武器减重 (60~100)%。',
          },
          {
            tagZh: '暗克',
            speciesId: 'KendoFrog_Dark',
            activeSkillIds: ['Psychokinesis', 'DarkLegion', 'AirBlade'],
            whyZh: '暗属性克制增伤 (25~40)%，兼起跳机动。',
          },
          {
            tagZh: '冰克',
            speciesId: 'VolcanoDragon_Ice',
            activeSkillIds: ['Unique_VolcanoDragon_Ice_IceLaser', 'IceAge', 'AirBlade'],
            whyZh: '冰属性克制增伤 (25~40)%，配冰姬灵打龙系核爆。',
          },
          {
            tagZh: '水克',
            speciesId: 'CaptainPenguin_Black',
            activeSkillIds: ['SeaGush', 'WallSplash', 'AirBlade'],
            whyZh: '水属性克制增伤 (25~40)%，配布偶鲨打火系。',
          },
          {
            tagZh: '雷克',
            speciesId: 'Kirin',
            activeSkillIds: ['RangeThunder', 'HolyBlast', 'AirBlade'],
            whyZh: '雷属性克制增伤 (25~40)%，配电针妖打水系。',
          },
          {
            tagZh: '地克',
            speciesId: 'TentacleTurtle_Ground',
            activeSkillIds: ['RockBeat', 'HolyBlast', 'AirBlade'],
            whyZh: '地属性克制增伤 (25~40)%，兼硫磺/石炭减重 100%。',
          },
          {
            tagZh: '草克',
            speciesId: 'PinkRabbit_Grass',
            activeSkillIds: ['WindBurst', 'CrossWind', 'AirBlade'],
            whyZh: '草属性克制增伤 (25~40)%，兼武器台提效。',
          },
          {
            tagZh: '点燃',
            speciesId: 'Umihebi_Fire',
            activeSkillIds: ['FlameFunnel', 'HolyBlast', 'AirBlade'],
            whyZh: '对点燃目标伤害提升 (50~65)% 并免疫熔岩伤害。',
          },
          {
            tagZh: '护盾',
            speciesId: 'WhiteShieldDragon',
            activeSkillIds: ['Unique_WhiteShieldDragon_ShieldTackle', 'HolyBlast', 'IceAge'],
            whyZh: '护盾修复缩短 (30~60)% 且减伤 (65~80)%，高压容错首选。',
          },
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
    summaryZh: '日常刷本、不想换 Boss 对位属性时的泛用射击天花板；第 5 槽按你手里武器或生存压力自由切换。',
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
          {
            tagZh: '能量+35%',
            speciesId: 'WhiteAlienDragon',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '玩家使用能量武器时伤害提升 (10~35)%（不可叠加）。',
          },
          {
            tagZh: '末发+160%',
            speciesId: 'DarkAlien',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '全自动武器弹匣最后一发伤害提升 (100~160)%（不可叠加）。',
          },
          {
            tagZh: '护盾80%',
            speciesId: 'WhiteShieldDragon',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '护盾等待缩短 (30~60)% 且减伤 (65~80)%，站桩最稳。',
          },
          {
            tagZh: '半血+50%',
            speciesId: 'ClownRabbit',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '玩家生命低于 50% 时引爆冲击波且玩家攻 +(30~50)%。',
          },
          {
            tagZh: '滑翔',
            speciesId: 'Eagle',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '高速滑翔且右手可在滑翔期间持枪射击。',
          },
        ],
      },
    ],
  },

  // ==================== 二、帕鲁体系（彻底舍弃玩家本体输出，纯帕鲁伤害与防暴毙辅助） ====================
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
    rotationZh: '开场用高频武器轻点射叠满波鲁杰克斯 30 层 → 放出丹烽开启「铁血卫士模式」，用「回旋炎锯 + 光击阵 + 流火」无僵直循环（切忌带地狱火/烈焰球等慢技打多动怪）。',
    caveatZh: '遇到火抗或特定弱点 Boss，可把丹烽的光击阵/流火用技能果实临时换成对应克制果实（如打龙换冰极冻域、打暗换念动引力）。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'WingGolem_Fire',
        roleLabel: '唯一主C · +210%攻防',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'MutationPal_Immortal', 'CoolTimeReduction_Up_1'],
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
          {
            tagZh: '护盾稳',
            speciesId: 'WhiteShieldDragon',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '护盾修复等待缩短 (30~60)% 且减伤 (65~80)%，防止玩家暴毙清空 30 层 Buff。',
          },
          {
            tagZh: '点燃+65%',
            speciesId: 'Umihebi_Fire',
            activeSkillIds: ['FlameFunnel', 'HolyBlast', 'AirBlade'],
            whyZh: '对点燃状态目标伤害提升 (50~65)% 并免疫熔岩，上限爆发更高。',
          },
          {
            tagZh: '火克+40%',
            speciesId: 'StuffedShark_Fire',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '打冰/草弱点 Boss 时火属性克制增伤 (25~40)%，兼武器减重。',
          },
        ],
      },
    ],
  },
  {
    id: 'pal_dark_burst',
    track: 'pal',
    trackLabel: '帕鲁体系',
    shortLabel: '四保一暗核爆',
    title: '贝菈露洁 · 四保一暗系核爆队',
    archetypeTag: '4 核心 + 1 灵活',
    mathTag: '2.5× 大招 · 4 重帕鲁乘区',
    mathSummaryZh: '啼卡尔(+30% 暗攻) + 织夜鹿(+80% 帕鲁攻) + 波鲁杰克斯(+150% 攻防) 搭配灵活第 5 槽，主 C 携带「噩梦绽放 + 光击阵 + 念动引力」果实组合，彻底剔除罚站光束暗黑雷射。',
    summaryZh: '纯帕鲁暗属性核爆配置：4 个后台工具人零抢站场时间，全力拉满贝菈露洁的暗属性爆发上限。',
    rotationZh: '玩家远程高频点射维持波鲁杰克斯 30 层 → 贝菈露洁连放 2.5 倍「噩梦绽放」+ 果实「光击阵 / 念动引力」，不死之身窃血稳压织夜鹿持续扣血。',
    caveatZh: '原生技能里的暗黑雷射前摇极长易空，务必用果实换「念动引力 / 黑暗之拥」或「光击阵」；遇到高机动无弱目标可换「盗影鸦」或「艾基鲁迦」。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'NightLady_Dark',
        roleLabel: '唯一主C · 2.5倍大招',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'Witch', 'MutationPal_Immortal'],
        activeSkillIds: ['Unique_NightLady_WarpBeam', 'HolyBlast', 'Psychokinesis'],
        whyZh: '150 攻配 2.5 倍「噩梦绽放」，副槽吃果实光击阵 + 念动引力兼顾巨型多段与追踪控场。',
      },
      {
        speciesId: 'WizardOwl',
        roleLabel: '光环工具人 · 暗攻+30%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '在队即令暗属性帕鲁攻击力提升 (15~30)%（不可叠加），无条件全覆盖。',
      },
      {
        speciesId: 'WhiteDeer_Dark',
        roleLabel: '狂暴工具人 · 帕攻+80%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '令并肩作战帕鲁攻击力提升 (40~80)%（不可叠加）。',
      },
      {
        speciesId: 'ThunderDragonMan',
        roleLabel: '叠层工具人 · 攻防+150%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '子弹命中叠满 30 层，最高提供 +150% 并肩帕鲁攻防。',
      },
      {
        speciesId: 'KendoFrog_Dark',
        roleLabel: '灵活克制/异常/保命位',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '打无弱点 Boss 选极道蛙，能稳定挂黑暗异常选盗影鸦，求稳选艾基鲁迦。',
        flexTitle: '克制 / 异常 / 护盾',
        flexOptions: [
          {
            tagZh: '暗克+40%',
            speciesId: 'KendoFrog_Dark',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '暗属性克制目标时伤害提升 (25~40)%（不可叠加）。',
          },
          {
            tagZh: '黑暗+65%',
            speciesId: 'ThiefBird',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '对黑暗状态目标伤害提升 (50~65)%（不可叠加）。',
          },
          {
            tagZh: '护盾稳',
            speciesId: 'WhiteShieldDragon',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '护盾减伤 (65~80)%，防止玩家暴毙清零 30 层。',
          },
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
    caveatZh: '第 5 槽只要仍是龙属性即可保住满层 +32% 攻击与 +24% 攻速；打特定弱点 Boss 可直接吃果实换冰极冻域/念动引力。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'BlueSkyDragon',
        roleLabel: '核心主C · 叠龙攻',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'Invader', 'CoolTimeReduction_Up_1'],
        activeSkillIds: ['Unique_BlueSkyDragon_DrainStorm', 'HolyBlast', 'AirBlade'],
        whyZh: '4 只龙队友满星常驻 +32% 攻击；天变之涡搭光击阵爆发、真空刃 8s 填真空期。',
      },
      {
        speciesId: 'GhostDragon',
        roleLabel: '轮换副C · 龙暗空骑',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'Invader', 'CoolTimeReduction_Up_1'],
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
        passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'EternalFlame', 'CoolTimeReduction_Up_1'],
        activeSkillIds: ['Unique_KingBahamut_AirCrash', 'FlameFunnel', 'HolyBlast'],
        whyZh: '维持全队 5 龙满层的同时，按需在爆发副C、护盾与空骑间切换。',
        flexTitle: '保持龙属性即可切换',
        flexOptions: [
          {
            tagZh: '龙克+40%',
            speciesId: 'KingBahamut_Dragon',
            activeSkillIds: ['Unique_KingBahamut_AirCrash', 'FlameFunnel', 'HolyBlast'],
            whyZh: '150 高攻面板且龙属性克制增伤 (25~40)%，打暗系首选。',
            passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'EternalFlame', 'CoolTimeReduction_Up_1'],
          },
          {
            tagZh: '护盾稳',
            speciesId: 'WhiteShieldDragon',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '自身仍是龙属性不掉霄龙层数，同时给玩家 80% 护盾减伤！',
            passiveIds: PAL_SUPPORT_DEF_PASSIVES,
          },
          {
            tagZh: '极速空骑',
            speciesId: 'JetDragon',
            activeSkillIds: ['Unique_JetDragon_JumpBeam', 'HolyBlast', 'AirBlade'],
            whyZh: '兼顾跑图与光束彗星补伤害，不掉龙队层数。',
            passiveIds: ['WorldTree_MoveSpeed', 'MoveSpeed_up_3', 'Legend', 'Stamina_Up_3'],
          },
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
    mathSummaryZh: '混沌骑士(145攻)与圣光骑士(145防)双向召唤双枪齐射，叠加织夜鹿(+80% 帕鲁攻)与波鲁杰克斯(+150% 攻防)，副槽通过果实统一补「光击阵 + 真空刃 / 冰极冻域」。',
    summaryZh: '纯帕鲁向骑战联动队（不混墨罗娜），通过双向召唤机制在同一轮输出窗口打出双倍神兽协同爆发。',
    rotationZh: '轻点射保持波鲁杰克斯 30 层 → 骑混沌骑士放「双枪一闪」召圣光骑士齐射 → 秒切圣光骑士放「闪枪冲锋」召混沌骑士再齐射。',
    caveatZh: '两位主骑务必携带「不死之身」吸血稳扛织夜鹿持续扣血；非专属技能优先用果实打光击阵与 8s 真空刃。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'BlackCentaur',
        roleLabel: '主骑主C · 召圣光',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'Legend', 'MutationPal_Immortal'],
        activeSkillIds: ['Unique_BlackCentaur_TwoSpearRushes', 'HolyBlast', 'AirBlade'],
        whyZh: '145 高攻且支持 2 段跳；双枪一闪召唤圣光骑士齐射，配光击阵 + 真空刃打爆发循环。',
      },
      {
        speciesId: 'SaintCentaur',
        roleLabel: '联动主C · 召混沌',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'Legend', 'MutationPal_Immortal'],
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
          {
            tagZh: '暗攻+30%',
            speciesId: 'WizardOwl',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '无条件为混沌骑士的暗属性双枪爆发提供 +(15~30)% 攻击。',
          },
          {
            tagZh: '无属+30%',
            speciesId: 'WoolFox',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '无条件为圣光骑士的无属性闪枪冲锋提供 +(15~30)% 攻击。',
          },
          {
            tagZh: '护盾稳',
            speciesId: 'WhiteShieldDragon',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '护盾减伤 (65~80)%，防止切骑时失误暴毙清空 30 层。',
          },
        ],
      },
    ],
  },

  // ==================== 三、刷材料与探图体系（纯爆率叠满队，绝不塞环境免疫废格） ====================
  {
    id: 'explore_world_tree_farm',
    track: 'explore',
    trackLabel: '刷材料',
    shortLabel: '世界树爆率队',
    title: '世界树爆率 · 多倍掉落弹性队',
    archetypeTag: '5 灵活增爆位（零免疫废格）',
    mathTag: '单系最高 +160% · 解体 +200%',
    mathSummaryZh: '不浪费格子带毒气/爆孢免疫宠（靠「防腐雾面具 / 世界树圣水」与空骑解决）。全队 5 格全给「击倒掉落 +80%」「特产 +200%」「钓鱼/打捞 +95%」与「解体 +200%」：如暗巫猫+狱阎王同为无属性掉落 +80%，不同物种叠满 +160%（刷世界树圣水与旺财汪汪币神组合）；同法火系有伊西斯+企丸王、雷系有冥铠蝎+金铠蝎。',
    summaryZh: '真正以「爆更多材料」为核心的世界树与高阶资源刷子队：抓怪/清怪叠满掉落加成，空骑位顺手带「次元跳跃」防树矿接近消失，按目标材料一键点选切换。',
    rotationZh: '喝「世界树圣水」+ 戴面具进图 → 按当下目标怪属性勾选第 1~3 槽对应「击倒 +80%」增爆宠（优先双异种叠 +160%），清野刷圣水/旺财/稀有素材；采集/钓鱼/解体切第 4~5 槽对应特产宠。',
    caveatZh: '「不可叠加」仅限同名重复；暗巫猫+狱阎王、伊西斯+企丸王、冥铠蝎+金铠蝎为不同物种，可按目标属性双叠 +160%（若后续补丁调整请以实机掉落为准）。另：词条「慷慨就义(+100%) / 奉献精神(+50%)」只对被击倒/解体的目标帕鲁本身生效，切勿浪费在自己出战挂件上！',
    requireUniqueSpecies: false,
    members: [
      {
        speciesId: 'CatMage',
        roleLabel: '爆率主位 · 默认无属性+80%',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: ['WorldTree_MoveSpeed', 'TrainerMining_up1', 'TrainerLogging_up1', 'PlayerSP_DecreaseRate_Passive'],
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '击倒无属性帕鲁掉落 +(40~80)% 且扔球 (10~50)% 不消耗——边抓边杀刷世界树圣水与汪汪币首选。',
        flexTitle: '按目标怪属性切 +80% 掉落',
        flexOptions: [
          {
            tagZh: '无+省球',
            speciesId: 'CatMage',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '击倒无属性掉落 +(40~80)%，并有最高 50% 概率不消耗帕鲁球。',
          },
          {
            tagZh: '暗+80%',
            speciesId: 'FairyDragon',
            activeSkillIds: ['Unique_FairyDragon_FairyTornado', 'HolyBlast', 'AirBlade'],
            whyZh: '兼高速空骑，击倒暗属性帕鲁掉落 +(40~80)%。',
          },
          {
            tagZh: '火+80%',
            speciesId: 'Horus_Water',
            activeSkillIds: ['Unique_Horus_Water_AquaStorm', 'HolyBlast', 'AirBlade'],
            whyZh: '兼高速空骑，击倒火属性帕鲁掉落 +(40~80)%。',
          },
          {
            tagZh: '冰+80%',
            speciesId: 'Horus',
            activeSkillIds: ['Unique_Horus_FlareBird', 'HolyBlast', 'AirBlade'],
            whyZh: '兼高速空骑，击倒冰属性帕鲁掉落 +(40~80)%。',
          },
          {
            tagZh: '龙+80%',
            speciesId: 'WhiteTiger',
            activeSkillIds: ['Unique_WhiteTiger_IceScratch', 'IceAge', 'AirBlade'],
            whyZh: '击倒龙属性帕鲁掉落 +(40~80)%。',
          },
          {
            tagZh: '雷+80%',
            speciesId: 'DarkScorpion',
            activeSkillIds: ['Unique_DarkScorpion_Pierce', 'HolyBlast', 'AirBlade'],
            whyZh: '击倒雷属性掉落 +(40~80)%，兼玩家防御 +(5~10)%。',
          },
          {
            tagZh: '水+80%',
            speciesId: 'FengyunDeeper_Electric',
            activeSkillIds: ['Unique_FengyunDeeper_Electric_ThunderTempest', 'RangeThunder', 'AirBlade'],
            whyZh: '兼二段跳陆骑，击倒水属性帕鲁掉落 +(40~80)%。',
          },
          {
            tagZh: '草+80%',
            speciesId: 'Manticore',
            activeSkillIds: ['Unique_Manticore_InfernoStrike', 'FlameFunnel', 'AirBlade'],
            whyZh: '击倒草属性帕鲁掉落 +(40~80)%。',
          },
          {
            tagZh: '地+80%',
            speciesId: 'VioletFairy',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '击倒地属性帕鲁掉落 +(40~80)%。',
          },
        ],
      },
      {
        speciesId: 'Manticore_Dark',
        roleLabel: '爆率叠加位 · 无属性二号',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: ['TrainerMining_up1', 'TrainerLogging_up1', 'PlayerSP_DecreaseRate_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['Unique_Manticore_InfernoStrike', 'HolyBlast', 'AirBlade'],
        whyZh: '与暗巫猫不同物种，再叠无属性掉落 +(40~80)% → 双叠高达 +160%！',
        flexTitle: '双叠同系或补第二种属性',
        flexOptions: [
          {
            tagZh: '无双叠',
            speciesId: 'Manticore_Dark',
            activeSkillIds: ['Unique_Manticore_InfernoStrike', 'HolyBlast', 'AirBlade'],
            whyZh: '击倒无属性掉落 +(40~80)%，与暗巫猫双叠刷旺财/圣水。',
          },
          {
            tagZh: '火双叠',
            speciesId: 'CaptainPenguin',
            activeSkillIds: ['Unique_CaptainPenguin_BodySlide', 'SeaGush', 'AirBlade'],
            whyZh: '击倒火属性掉落 +(40~80)%，可与伊西斯双叠。',
          },
          {
            tagZh: '雷双叠',
            speciesId: 'DarkScorpion_Ground',
            activeSkillIds: ['Unique_DarkScorpion_Pierce', 'RockBeat', 'AirBlade'],
            whyZh: '击倒雷属性掉落 +(40~80)%，可与冥铠蝎双叠。',
          },
          {
            tagZh: '龙+80%',
            speciesId: 'WhiteTiger',
            activeSkillIds: ['Unique_WhiteTiger_IceScratch', 'IceAge', 'AirBlade'],
            whyZh: '混刷世界树龙系怪时补充龙属性 +(40~80)% 掉落。',
          },
          {
            tagZh: '地+80%',
            speciesId: 'VioletFairy',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '混刷世界树地系怪时补充地属性 +(40~80)% 掉落。',
          },
        ],
      },
      {
        speciesId: 'FairyDragon',
        roleLabel: '爆率空骑位 · 兼防消失',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: ['WorldTree_MoveSpeed', 'MoveSpeed_up_3', 'Legend', 'Stamina_Up_3'],
        activeSkillIds: ['Unique_FairyDragon_FairyTornado', 'HolyBlast', 'AirBlade'],
        whyZh: '带「次元跳跃」防靠近树/矿消失 + 满速空骑，同时兼顾暗属性掉落 +(40~80)%！',
        flexTitle: '兼顾爆率与空骑转点',
        flexOptions: [
          {
            tagZh: '暗骑+80%',
            speciesId: 'FairyDragon',
            activeSkillIds: ['Unique_FairyDragon_FairyTornado', 'HolyBlast', 'AirBlade'],
            whyZh: '飞行提速 + 击倒暗属性帕鲁掉落 +(40~80)%。',
          },
          {
            tagZh: '冰骑+80%',
            speciesId: 'Horus',
            activeSkillIds: ['Unique_Horus_FlareBird', 'HolyBlast', 'AirBlade'],
            whyZh: '高机动空骑 + 击倒冰属性帕鲁掉落 +(40~80)%。',
          },
          {
            tagZh: '火骑+80%',
            speciesId: 'Horus_Water',
            activeSkillIds: ['Unique_Horus_Water_AquaStorm', 'HolyBlast', 'AirBlade'],
            whyZh: '高机动空骑 + 击倒火属性帕鲁掉落 +(40~80)%。',
          },
          {
            tagZh: '矿骑+300%',
            speciesId: 'BlackMetalDragon',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '空骑对矿石伤害 +3300% 且金属矿石掉落 +(150~300)%。',
          },
          {
            tagZh: '空涡极速',
            speciesId: 'JetDragon',
            activeSkillIds: ['Unique_JetDragon_JumpBeam', 'HolyBlast', 'AirBlade'],
            whyZh: '无脑最快跨图拉怪刷点位。',
          },
        ],
      },
      {
        speciesId: 'BlackPuppy',
        roleLabel: '特产爆量位 · 矿/钓/解体',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: ['TrainerMining_up1', 'TrainerLogging_up1', 'PlayerSP_DecreaseRate_Passive', 'MutationPal_Mutant'],
        activeSkillIds: UTILITY_BACKLINE_SKILLS,
        whyZh: '专放大非击杀类世界树/终局产出：铬铁矿、世界树钓鱼圣水、海上打捞或解体翻倍。',
        flexTitle: '按产出来源切换爆量宠',
        flexOptions: [
          {
            tagZh: '铬铁+200%',
            speciesId: 'BlackPuppy',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '探测铬铁矿点，并肩挖掘铬铁矿掉落 +(100~200)%。',
          },
          {
            tagZh: '钓鱼+95%',
            speciesId: 'JellyfishFairy',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '世界树周边钓点获取道具（含圣水等）增加 (55~95)%。',
          },
          {
            tagZh: '打捞+95%',
            speciesId: 'JellyfishGhost',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '海上打捞道具获取量增加 (55~95)%。',
          },
          {
            tagZh: '解体+200%',
            speciesId: 'GrimGirl',
            activeSkillIds: ['Unique_GrimGirl_BrutalMachete', 'HolyBlast', 'AirBlade'],
            whyZh: '回据点切肉刀解体多余世界树帕鲁掉落 +(100~200)%。',
          },
          {
            tagZh: '金属+300%',
            speciesId: 'BlackMetalDragon',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '骑乘碎矿并使金属矿石掉落 +(150~300)%。',
          },
        ],
      },
      {
        speciesId: 'GrimGirl',
        roleLabel: '收尾变现位 · 解体/开箱/背矿',
        mustCondenseStar: 4,
        isBacklineSlot: true,
        passiveIds: ['TrainerMining_up1', 'TrainerLogging_up1', 'PlayerSP_DecreaseRate_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['Unique_GrimGirl_BrutalMachete', 'HolyBlast', 'AirBlade'],
        whyZh: '刷完一轮回基地用幽恋娜解体放大材料，或换旺财免钥匙开箱 / 寒霜兽减重背矿。',
        flexTitle: '回程变现与负重辅助',
        flexOptions: [
          {
            tagZh: '解体+200%',
            speciesId: 'GrimGirl',
            activeSkillIds: ['Unique_GrimGirl_BrutalMachete', 'HolyBlast', 'AirBlade'],
            whyZh: '切肉刀解体帕鲁掉落道具增加 (100~200)%（不可叠加）。',
          },
          {
            tagZh: '免钥匙开箱',
            speciesId: 'MimicDog',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '并肩无需钥匙直接开启世界树各类等级宝箱。',
          },
          {
            tagZh: '全矿减重',
            speciesId: 'VolcanicMonster_Ice',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '所有矿石重量减轻 (35~65)%，配合圣水满载树晶矿。',
          },
          {
            tagZh: '负重+200',
            speciesId: 'PinkCat',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '玩家负重上限直接提高 (100~200)。',
          },
          {
            tagZh: '伐木减重',
            speciesId: 'PlantSlime',
            activeSkillIds: UTILITY_BACKLINE_SKILLS,
            whyZh: '玩家伐木伤 +(30~50)%，木材重量减轻 (40~60)%。',
          },
        ],
      },
    ],
  },
];
