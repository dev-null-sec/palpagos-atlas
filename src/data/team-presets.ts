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

/**
 * 1.0 / 1.1 实机毕业 5 帕配队预设库（核心位 + 可切换灵活替补位）。
 * - 严格区分「人形帕鲁体系」「帕鲁体系」「刷材料与探图」三套底层逻辑，绝不混搭稀释槽位。
 * - 配队不再锁死 5 只帕鲁：关键灵活位（如墨罗娜 7 系转属/克制位、丹烽生存/竞速位、世界树刷材料位）均可直接点选切换替补。
 * - 所有 speciesId、passiveIds、activeSkillIds（含全部 flexOptions）均由单元测试对照 public/data/game/game_data.json 严格核验。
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
    caveatZh: '只要 5 只物种不同即可触发墨罗娜 +80%（蓝小鲨与红小鲨属不同物种）；不同版本乘区归桶存在浮动，已同时列出加算保守值与乘算上限。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'MonochromeQueen',
        roleLabel: '核心拐 · 玩家攻+80%',
        mustCondenseStar: 4,
        passiveIds: PLAYER_GUN_PASSIVES,
        activeSkillIds: ['Unique_MonochromeQueen_BalletJump', 'HolyBlast', 'DarkLegion'],
        whyZh: '全队 5 只物种各不相同时，玩家攻击力提升 (30~80)%（不可叠加）。',
      },
      {
        speciesId: 'SharkKid',
        roleLabel: '蓝小鲨 · 玩家攻+20%',
        mustCondenseStar: 4,
        passiveIds: PLAYER_GUN_PASSIVES,
        activeSkillIds: ['SeaGush', 'HydroPump', 'HolyBlast'],
        whyZh: '与红小鲨属不同物种，不破坏孤染公主，在队稳定叠加 +20% 玩家攻击。',
      },
      {
        speciesId: 'SharkKid_Fire',
        roleLabel: '红小鲨 · 玩家攻+20%',
        mustCondenseStar: 4,
        passiveIds: PLAYER_GUN_PASSIVES,
        activeSkillIds: ['FireBall', 'Inferno', 'ThunderStorm'],
        whyZh: '火属性亚种独立计算物种，再叠 +20% 玩家攻击，凑成 +120% 底座。',
      },
      {
        speciesId: 'FoxMage',
        roleLabel: '灵活转属位（7 选 1）',
        mustCondenseStar: 4,
        passiveIds: PLAYER_GUN_PASSIVES,
        activeSkillIds: ['FireBall', 'DragonMeteor', 'HolyBlast'],
        whyZh: '召唤即可将玩家攻击转为对应属性并增伤 (30~50)%，无需骑乘。',
        flexTitle: '按 Boss 弱点切换转属',
        flexOptions: [
          {
            tagZh: '火',
            speciesId: 'FoxMage',
            activeSkillIds: ['FireBall', 'DragonMeteor', 'HolyBlast'],
            whyZh: '召唤转为火属性，玩家攻击 +(30~50)%，适合打冰/草弱目标。',
          },
          {
            tagZh: '暗',
            speciesId: 'FoxMage_Dark',
            activeSkillIds: ['DarkLegion', 'Apocalypse', 'FlameWall'],
            whyZh: '召唤转为暗属性，玩家攻击 +(30~50)%，适合打无属性目标。',
          },
          {
            tagZh: '冰',
            speciesId: 'IceWitch',
            activeSkillIds: ['IceAge', 'DiamondFall', 'IcicleThrow'],
            whyZh: '召唤转为冰属性，玩家攻击 +(30~50)%，适合打龙系目标。',
          },
          {
            tagZh: '水',
            speciesId: 'StuffedShark',
            activeSkillIds: ['Unique_StuffedShark_HiddenWeapon', 'SeaGush', 'HydroPump'],
            whyZh: '召唤转为水属性，玩家攻击 +(30~50)%，适合打火系目标。',
          },
          {
            tagZh: '雷',
            speciesId: 'ScorpionMan_Electric',
            activeSkillIds: ['Unique_ScorpionMan_Erectric_UpperThunder', 'ShokeiLaser', 'RangeThunder'],
            whyZh: '召唤转为雷属性，玩家攻击 +(30~50)%，适合打水系目标。',
          },
          {
            tagZh: '地',
            speciesId: 'Anubis',
            activeSkillIds: ['RockBeat', 'SandTwister', 'RockLance'],
            whyZh: '召唤转为地属性，玩家攻击 +(30~50)%，适合打雷系目标。',
          },
          {
            tagZh: '草',
            speciesId: 'GrassMinotaur',
            activeSkillIds: ['Unique_GrassMinotaur_BullRush', 'WindBurst', 'CrossWind'],
            whyZh: '召唤转为草属性，玩家攻击 +(30~50)%，适合打地系目标。',
          },
        ],
      },
      {
        speciesId: 'StuffedShark_Fire',
        roleLabel: '灵活克制/功能位',
        mustCondenseStar: 4,
        passiveIds: PLAYER_GUN_PASSIVES,
        activeSkillIds: ['Unique_StuffedShark_HiddenWeapon', 'FireBall', 'SeaGush'],
        whyZh: '按转属属性同步挑选克制 +40% 拐，或改带装弹/护盾保命位。',
        flexTitle: '匹配弱点克制或通用功能',
        flexOptions: [
          {
            tagZh: '火克',
            speciesId: 'StuffedShark_Fire',
            activeSkillIds: ['Unique_StuffedShark_HiddenWeapon', 'FireBall', 'SeaGush'],
            whyZh: '火属性克制增伤 (25~40)%，兼背包武器减重 (60~100)%。',
          },
          {
            tagZh: '暗克',
            speciesId: 'KendoFrog_Dark',
            activeSkillIds: ['DarkLegion', 'DarkLaser', 'ShadowBall'],
            whyZh: '暗属性克制增伤 (25~40)%，兼起跳机动。',
          },
          {
            tagZh: '冰克',
            speciesId: 'VolcanoDragon_Ice',
            activeSkillIds: ['Unique_VolcanoDragon_Ice_IceLaser', 'Unique_VolcanoDragon_Ice_IcicleSpit', 'RockBeat'],
            whyZh: '冰属性克制增伤 (25~40)%，配冰姬灵打龙系核爆。',
          },
          {
            tagZh: '水克',
            speciesId: 'CaptainPenguin_Black',
            activeSkillIds: ['SeaGush', 'ThunderStorm', 'RipTide'],
            whyZh: '水属性克制增伤 (25~40)%，配布偶鲨打火系。',
          },
          {
            tagZh: '雷克',
            speciesId: 'Kirin',
            activeSkillIds: ['Railbolt', 'Thunderbolt', 'LightningStrike'],
            whyZh: '雷属性克制增伤 (25~40)%，配电针妖打水系。',
          },
          {
            tagZh: '地克',
            speciesId: 'TentacleTurtle_Ground',
            activeSkillIds: ['RockBeat', 'RockLance', 'SeaGush'],
            whyZh: '地属性克制增伤 (25~40)%，兼硫磺/石炭减重 100%。',
          },
          {
            tagZh: '草克',
            speciesId: 'PinkRabbit_Grass',
            activeSkillIds: ['WindBurst', 'SolarBeam', 'RootLance'],
            whyZh: '草属性克制增伤 (25~40)%，兼武器台提效。',
          },
          {
            tagZh: '点燃',
            speciesId: 'Umihebi_Fire',
            activeSkillIds: ['FireBall', 'DragonMeteor', 'ThunderStorm'],
            whyZh: '对点燃目标伤害提升 (50~65)% 并免疫熔岩伤害。',
          },
          {
            tagZh: '护盾',
            speciesId: 'WhiteShieldDragon',
            activeSkillIds: ['Unique_WhiteShieldDragon_ShieldTackle', 'DragonMeteor', 'IceAge'],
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
    caveatZh: '旧版「4 鲨 + 唤夜兽」仅 +120% 伙伴攻且绑死骑乘暗属，已经被墨罗娜双鲨底座替代；全员词条统一服务玩家输出与生存。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'MonochromeQueen',
        roleLabel: '核心拐 · 玩家攻+80%',
        mustCondenseStar: 4,
        passiveIds: PLAYER_GUN_PASSIVES,
        activeSkillIds: ['Unique_MonochromeQueen_BalletJump', 'HolyBlast', 'DarkLegion'],
        whyZh: '全队 5 只物种各不相同时，玩家攻击力提升 (30~80)%（不可叠加）。',
      },
      {
        speciesId: 'SharkKid',
        roleLabel: '蓝小鲨 · 玩家攻+20%',
        mustCondenseStar: 4,
        passiveIds: PLAYER_GUN_PASSIVES,
        activeSkillIds: ['SeaGush', 'HydroPump', 'HolyBlast'],
        whyZh: '在队即叠加 +20% 玩家攻击 + 4 槽玩家向词条。',
      },
      {
        speciesId: 'SharkKid_Fire',
        roleLabel: '红小鲨 · 玩家攻+20%',
        mustCondenseStar: 4,
        passiveIds: PLAYER_GUN_PASSIVES,
        activeSkillIds: ['FireBall', 'Inferno', 'ThunderStorm'],
        whyZh: '火属性亚种独立计算物种，再叠 +20% 玩家攻击。',
      },
      {
        speciesId: 'SnowPeafowl',
        roleLabel: '换弹拐 · 装弹+50%',
        mustCondenseStar: 4,
        passiveIds: PLAYER_GUN_PASSIVES,
        activeSkillIds: ['IceAge', 'DiamondFall', 'HolyBlast'],
        whyZh: '在队即令玩家武器重新装弹速度提升 (20~50)%（不可叠加）。',
      },
      {
        speciesId: 'WhiteAlienDragon',
        roleLabel: '灵活武器/生存位',
        mustCondenseStar: 4,
        passiveIds: PLAYER_GUN_PASSIVES,
        activeSkillIds: ['DragonMeteor', 'HolyBlast', 'IceAge'],
        whyZh: '根据手中主力枪械与副本高压程度自由切换。',
        flexTitle: '按武器或生存需求切换',
        flexOptions: [
          {
            tagZh: '能量+35%',
            speciesId: 'WhiteAlienDragon',
            activeSkillIds: ['DragonMeteor', 'HolyBlast', 'IceAge'],
            whyZh: '玩家使用能量武器时伤害提升 (10~35)%（不可叠加）。',
          },
          {
            tagZh: '末发+160%',
            speciesId: 'DarkAlien',
            activeSkillIds: ['Unique_DarkAlien_JumpScractch', 'DarkLaser', 'DarkLegion'],
            whyZh: '全自动武器弹匣最后一发伤害提升 (100~160)%（不可叠加）。',
          },
          {
            tagZh: '护盾80%',
            speciesId: 'WhiteShieldDragon',
            activeSkillIds: ['Unique_WhiteShieldDragon_ShieldTackle', 'DragonMeteor', 'IceAge'],
            whyZh: '护盾等待缩短 (30~60)% 且减伤 (65~80)%，站桩最稳。',
          },
          {
            tagZh: '半血+50%',
            speciesId: 'ClownRabbit',
            activeSkillIds: ['Unique_ClownRabbit_TrickShow', 'FireBall', 'Inferno'],
            whyZh: '玩家生命低于 50% 时引爆冲击波且玩家攻 +(30~50)%。',
          },
          {
            tagZh: '滑翔',
            speciesId: 'Eagle',
            activeSkillIds: ['HolyBlast', 'HyperBeam', 'Unique_Eagle_GlidingNail'],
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
    mathSummaryZh: '丹烽「铁血卫士模式」自身攻防 +210%(×3.10) + 波鲁杰克斯 30 层 +150% 攻防(×2.50) + 织夜鹿 +80% 帕鲁攻 + 火灵儿 +30% 火攻，自带高双防与不死之身窃血，配护盾位容错率版本第一。',
    summaryZh: '高难塔主、石板团本与日常单刷最省心的毕业帕鲁队：默认第 5 槽带艾基鲁迦防玩家暴毙，竞速可一键切换腾炎龙/粉粉布偶鲨。',
    rotationZh: '开场用高频武器轻点射叠满波鲁杰克斯 30 层 → 放出丹烽开启伙伴技「铁血卫士模式」贴脸打「回旋炎锯 + 烈焰球 + 地狱火」。',
    caveatZh: '四名辅助位全走纯防御与护玩家词条（零玩家攻击/装填词条）；若队伍尚缺丹烽的火系配种胚子，也可直接切「按此配种」算仓库路线。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'WingGolem_Fire',
        roleLabel: '唯一主C · +210%攻防',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'MutationPal_Immortal', 'CoolTimeReduction_Up_1'],
        activeSkillIds: ['Unique_WingGolem_Fire_FlameCutter', 'FireBall', 'Inferno'],
        whyZh: '开启伙伴技自身攻防最高 +210%，配不死之身窃血完美对冲扣防与织夜鹿缓扣血。',
      },
      {
        speciesId: 'ThunderDragonMan',
        roleLabel: '叠层工具人 · 攻防+150%',
        mustCondenseStar: 4,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: ['Unique_ThunderDragonMan_NumerousSwordAttack', 'CommetRain', 'ThunderStorm'],
        whyZh: '子弹命中敌人叠满 30 层，最高提供 +150% 并肩帕鲁攻防。',
      },
      {
        speciesId: 'WhiteDeer_Dark',
        roleLabel: '狂暴工具人 · 帕攻+80%',
        mustCondenseStar: 4,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: ['Unique_WhiteDeer_Dark_DarkPillar', 'DarkLegion', 'Apocalypse'],
        whyZh: '令并肩作战帕鲁攻击力提升 (40~80)%（不可叠加），副作用靠丹烽不死之身稳压。',
      },
      {
        speciesId: 'Kelpie_Fire',
        roleLabel: '光环工具人 · 火攻+30%',
        mustCondenseStar: 4,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: ['FireBall', 'DragonMeteor', 'Flamethrower'],
        whyZh: '在队即令火属性帕鲁攻击力提升 (15~30)%（不可叠加），无弱点限制全覆盖。',
      },
      {
        speciesId: 'WhiteShieldDragon',
        roleLabel: '灵活生存/竞速位',
        mustCondenseStar: 4,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: ['Unique_WhiteShieldDragon_ShieldTackle', 'DragonMeteor', 'IceAge'],
        whyZh: '日常单刷优先保命防清层，追求竞速直接切换火系乘区拐。',
        flexTitle: '省心保命 ↔ 极限竞速',
        flexOptions: [
          {
            tagZh: '护盾稳',
            speciesId: 'WhiteShieldDragon',
            activeSkillIds: ['Unique_WhiteShieldDragon_ShieldTackle', 'DragonMeteor', 'IceAge'],
            whyZh: '护盾修复等待缩短 (30~60)% 且减伤 (65~80)%，防止玩家暴毙清空 30 层 Buff。',
          },
          {
            tagZh: '点燃+65%',
            speciesId: 'Umihebi_Fire',
            activeSkillIds: ['FireBall', 'DragonMeteor', 'ThunderStorm'],
            whyZh: '对点燃状态目标伤害提升 (50~65)% 并免疫熔岩，上限爆发更高。',
          },
          {
            tagZh: '火克+40%',
            speciesId: 'StuffedShark_Fire',
            activeSkillIds: ['Unique_StuffedShark_HiddenWeapon', 'FireBall', 'SeaGush'],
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
    mathSummaryZh: '啼卡尔(+30% 暗攻) + 织夜鹿(+80% 帕鲁攻) + 波鲁杰克斯(+150% 攻防) 搭配灵活第 5 槽（极道蛙暗克 +40% / 盗影鸦黑暗 +65% / 艾基鲁迦护盾保命），托起 150 攻 × 2.5 倍「噩梦绽放」。',
    summaryZh: '纯帕鲁暗属性核爆配置：4 个后台工具人零抢站场时间，全力拉满贝菈露洁的暗属性爆发上限。',
    rotationZh: '玩家远程高频点射维持波鲁杰克斯 30 层与躲技能 → 贝菈露洁驻场连放「噩梦绽放」→ 不死之身窃血稳压织夜鹿持续扣血。',
    caveatZh: '四名辅助位均不带玩家攻击/装填词条；若对手不弱暗，优先把第 5 槽切为「盗影鸦」或「艾基鲁迦」。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'NightLady_Dark',
        roleLabel: '唯一主C · 2.5倍大招',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'Witch', 'MutationPal_Immortal'],
        activeSkillIds: ['Unique_NightLady_WarpBeam', 'Unique_NightLady_FlameNightmare', 'DarkLegion'],
        whyZh: '150 高攻面板配 2.5 倍「噩梦绽放」，不死之身窃血稳压织夜鹿缓扣血。',
      },
      {
        speciesId: 'WizardOwl',
        roleLabel: '光环工具人 · 暗攻+30%',
        mustCondenseStar: 4,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: ['DarkLegion', 'DarkLaser', 'Apocalypse'],
        whyZh: '在队即令暗属性帕鲁攻击力提升 (15~30)%（不可叠加），无条件全覆盖。',
      },
      {
        speciesId: 'WhiteDeer_Dark',
        roleLabel: '狂暴工具人 · 帕攻+80%',
        mustCondenseStar: 4,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: ['Unique_WhiteDeer_Dark_DarkPillar', 'DarkLegion', 'Apocalypse'],
        whyZh: '令并肩作战帕鲁攻击力提升 (40~80)%（不可叠加）。',
      },
      {
        speciesId: 'ThunderDragonMan',
        roleLabel: '叠层工具人 · 攻防+150%',
        mustCondenseStar: 4,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: ['Unique_ThunderDragonMan_NumerousSwordAttack', 'CommetRain', 'ThunderStorm'],
        whyZh: '子弹命中叠满 30 层，最高提供 +150% 并肩帕鲁攻防。',
      },
      {
        speciesId: 'KendoFrog_Dark',
        roleLabel: '灵活克制/异常/保命位',
        mustCondenseStar: 4,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: ['DarkLegion', 'DarkLaser', 'ShadowBall'],
        whyZh: '打无弱点 Boss 选极道蛙，能稳定挂黑暗异常选盗影鸦，求稳选艾基鲁迦。',
        flexTitle: '克制 / 异常 / 护盾',
        flexOptions: [
          {
            tagZh: '暗克+40%',
            speciesId: 'KendoFrog_Dark',
            activeSkillIds: ['DarkLegion', 'DarkLaser', 'ShadowBall'],
            whyZh: '暗属性克制目标时伤害提升 (25~40)%（不可叠加）。',
          },
          {
            tagZh: '黑暗+65%',
            speciesId: 'ThiefBird',
            activeSkillIds: ['DarkLegion', 'Apocalypse', 'HolyBlast'],
            whyZh: '对黑暗状态目标伤害提升 (50~65)%（不可叠加）。',
          },
          {
            tagZh: '护盾稳',
            speciesId: 'WhiteShieldDragon',
            activeSkillIds: ['Unique_WhiteShieldDragon_ShieldTackle', 'DragonMeteor', 'IceAge'],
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
    mathSummaryZh: '全队 5 只全龙属性：霄龙吃 4 龙队友 +32% 攻、灵曦龙吃 4 龙队友 +24% 攻速，叠天羽龙(+30% 龙攻) 与波鲁杰克斯(+150% 攻防)，第 5 槽保持龙系即可无缝轮换。',
    summaryZh: '舍弃玩家本体输出，依靠龙系主/副 C 在冷却期无缝轮换爆发，兼具空战机动与群伤清场。',
    rotationZh: '玩家高频轻点射叠满波鲁杰克斯 30 层 → 放霄龙打天变之涡/苍龙炎/陨星雨 → 真空期切第 5 槽龙副 C 或灵曦龙续爆发。',
    caveatZh: '第 5 槽只要仍是龙属性物种即可保住霄龙满层 +32% 攻击与灵曦龙满层 +24% 攻速。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'BlueSkyDragon',
        roleLabel: '核心主C · 叠龙攻',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'Invader', 'CoolTimeReduction_Up_1'],
        activeSkillIds: ['Unique_BlueSkyDragon_DrainStorm', 'Unique_BlueSkyDragon_SweepBreath', 'CommetRain'],
        whyZh: '队内每多 1 只其他龙属性帕鲁自身攻 +(4~8)%，4 只龙队友满星常驻 +32% 攻击。',
      },
      {
        speciesId: 'GhostDragon',
        roleLabel: '轮换副C · 龙暗空骑',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'Invader', 'CoolTimeReduction_Up_1'],
        activeSkillIds: ['Unique_GhostDragon_PhosphorousBeam', 'CommetRain', 'Unique_GhostDragon_TailSlash'],
        whyZh: '队内每多 1 只其他龙或暗属性帕鲁攻速提升 (2~6)%，同样吃满 4 只龙队友。',
      },
      {
        speciesId: 'SkyDragon',
        roleLabel: '光环工具人 · 龙攻+30%',
        mustCondenseStar: 4,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: ['DragonMeteor', 'DiamondFall', 'HolyBlast'],
        whyZh: '在队即令龙属性帕鲁攻击力提升 (15~30)%（不可叠加），词条纯保命防暴毙。',
      },
      {
        speciesId: 'ThunderDragonMan',
        roleLabel: '叠层工具人 · 攻防+150%',
        mustCondenseStar: 4,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: ['Unique_ThunderDragonMan_NumerousSwordAttack', 'CommetRain', 'ThunderStorm'],
        whyZh: '子弹命中敌人时并肩帕鲁攻防 +(1~5)%，最多 30 层（满星 +150%）。',
      },
      {
        speciesId: 'KingBahamut_Dragon',
        roleLabel: '灵活龙副C/保命位',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'EternalFlame', 'CoolTimeReduction_Up_1'],
        activeSkillIds: ['Unique_KingBahamut_AirCrash', 'Unique_KingBahamut_ArmSmash', 'CommetRain'],
        whyZh: '维持全队 5 龙满层的同时，按需在爆发副C、护盾与空骑间切换。',
        flexTitle: '保持龙属性即可切换',
        flexOptions: [
          {
            tagZh: '龙克+40%',
            speciesId: 'KingBahamut_Dragon',
            activeSkillIds: ['Unique_KingBahamut_AirCrash', 'Unique_KingBahamut_ArmSmash', 'CommetRain'],
            whyZh: '150 高攻面板且龙属性克制增伤 (25~40)%，打暗系首选。',
            passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'EternalFlame', 'CoolTimeReduction_Up_1'],
          },
          {
            tagZh: '护盾稳',
            speciesId: 'WhiteShieldDragon',
            activeSkillIds: ['Unique_WhiteShieldDragon_ShieldTackle', 'DragonMeteor', 'IceAge'],
            whyZh: '自身仍是龙属性不掉霄龙层数，同时给玩家 80% 护盾减伤！',
            passiveIds: PAL_SUPPORT_DEF_PASSIVES,
          },
          {
            tagZh: '极速空骑',
            speciesId: 'JetDragon',
            activeSkillIds: ['Unique_JetDragon_JumpBeam', 'CommetRain', 'FireBall'],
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
    mathSummaryZh: '混沌骑士(145攻)与圣光骑士(145防)双向召唤双枪齐射，叠加织夜鹿(+80% 帕鲁攻)与波鲁杰克斯(+150% 攻防)，第 5 槽按偏爱暗枪/无属枪或求稳护盾自由切换。',
    summaryZh: '纯帕鲁向骑战联动队（不混墨罗娜），通过双向召唤机制在同一轮输出窗口打出双倍神兽协同爆发。',
    rotationZh: '轻点射保持波鲁杰克斯 30 层 → 骑混沌骑士放「双枪一闪」召圣光骑士齐射 → 秒切圣光骑士放「闪枪冲锋」召混沌骑士再齐射。',
    caveatZh: '两位主骑务必携带「不死之身」吸血稳扛织夜鹿持续扣血。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'BlackCentaur',
        roleLabel: '主骑主C · 召圣光',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'Legend', 'MutationPal_Immortal'],
        activeSkillIds: ['Unique_BlackCentaur_TwoSpearRushes', 'DarkLegion', 'RockBeat'],
        whyZh: '145 高攻且支持 2 段跳；发动「双枪一闪」召唤队内圣光骑士协同齐射。',
      },
      {
        speciesId: 'SaintCentaur',
        roleLabel: '联动主C · 召混沌',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'Legend', 'MutationPal_Immortal'],
        activeSkillIds: ['Unique_SaintCentaur_OneSpearRushes', 'HolyBlast', 'IceAge'],
        whyZh: '145 高防且支持 3 段跳；发动「闪枪冲锋」召唤队内混沌骑士协同齐射。',
      },
      {
        speciesId: 'WhiteDeer_Dark',
        roleLabel: '狂暴工具人 · 帕攻+80%',
        mustCondenseStar: 4,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: ['Unique_WhiteDeer_Dark_DarkPillar', 'DarkLegion', 'Apocalypse'],
        whyZh: '并肩作战帕鲁生命逐渐减少，但攻击力提升 (40~80)%（不可叠加）。',
      },
      {
        speciesId: 'ThunderDragonMan',
        roleLabel: '叠层工具人 · 攻防+150%',
        mustCondenseStar: 4,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: ['Unique_ThunderDragonMan_NumerousSwordAttack', 'CommetRain', 'ThunderStorm'],
        whyZh: '高频射击叠满 30 层，让双骑联手齐射吃到最高 +150% 攻防。',
      },
      {
        speciesId: 'WizardOwl',
        roleLabel: '灵活光环/护盾位',
        mustCondenseStar: 4,
        passiveIds: PAL_SUPPORT_DEF_PASSIVES,
        activeSkillIds: ['DarkLegion', 'DarkLaser', 'Apocalypse'],
        whyZh: '根据侧重暗枪、无属枪还是求稳护盾自由切换。',
        flexTitle: '暗攻 / 无属攻 / 护盾',
        flexOptions: [
          {
            tagZh: '暗攻+30%',
            speciesId: 'WizardOwl',
            activeSkillIds: ['DarkLegion', 'DarkLaser', 'Apocalypse'],
            whyZh: '无条件为混沌骑士的暗属性双枪爆发提供 +(15~30)% 攻击。',
          },
          {
            tagZh: '无属+30%',
            speciesId: 'WoolFox',
            activeSkillIds: ['HolyBlast', 'Thunderbolt', 'PowerBall'],
            whyZh: '无条件为圣光骑士的无属性闪枪冲锋提供 +(15~30)% 攻击。',
          },
          {
            tagZh: '护盾稳',
            speciesId: 'WhiteShieldDragon',
            activeSkillIds: ['Unique_WhiteShieldDragon_ShieldTackle', 'DragonMeteor', 'IceAge'],
            whyZh: '护盾减伤 (65~80)%，防止切骑时失误暴毙清空 30 层。',
          },
        ],
      },
    ],
  },

  // ==================== 三、刷材料与探图体系（世界树刷材料队：2 核心 + 3 灵活位） ====================
  {
    id: 'explore_world_tree_farm',
    track: 'explore',
    trackLabel: '刷材料',
    shortLabel: '世界树刷材料队',
    title: '世界树刷材料 · 双免疫弹性工队',
    archetypeTag: '2 核心 + 3 灵活（不锁死五人）',
    mathTag: '防树矿消失 · 双免疫 · 掉落/减重',
    mathSummaryZh: '只锁死「夜蔓爵（免毒气）+ 暮尘蛾（免爆炸孢子）」2 只核心，并在核心词条带上世界树词条（神树苗床/仙人/次元跳跃），触发「靠近世界树树木/矿石不会消失」！其余 3 槽按当下目标材料灵活替换。',
    summaryZh: '不再把世界树跑图队锁死成 5 只固定宠：挖矿带寒霜兽/魔渊龙/墨丸、砍木带叶泥泥、摸箱带旺财/猫蝠怪、负重带捣蛋猫，随时按需拼装。',
    rotationZh: '保持夜蔓爵与暮尘蛾在队常驻免毒气与爆孢，且确保至少 1 只带世界树词条防资源接近消失 → 后 3 槽按当天刷铬铁矿、金属矿、木材还是开宝箱直接点选切换。',
    caveatZh: '矿山首领（玩家挖掘 +25%）与采伐领袖（玩家采伐 +25%）均可多只叠加；若只刷金属/铬铁且不想带双免疫，也可临时腾出核心位换捣蛋猫加负重上限。',
    requireUniqueSpecies: false,
    members: [
      {
        speciesId: 'FlowerPrince',
        roleLabel: '核心 · 免毒气/防消失',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_FullStomach', 'TrainerMining_up1', 'TrainerLogging_up1', 'PlayerSP_DecreaseRate_Passive'],
        activeSkillIds: ['Unique_FlowerPrince_PoisonGasDance', 'Unique_FlowerPrince_PoisonGasTackle', 'DarkLegion'],
        whyZh: '队内免疫中毒与世界树毒气；配「神树苗床」防止世界树树木/矿石接近时消失。',
      },
      {
        speciesId: 'Mothman',
        roleLabel: '核心 · 免爆孢/防消失',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_Sanity', 'TrainerMining_up1', 'TrainerLogging_up1', 'MutationPal_Mutant'],
        activeSkillIds: ['Unique_Mothman_SporeScatter', 'Unique_Mothman_GiantSpore', 'HolyBlast'],
        whyZh: '队内免世界树爆炸孢子；配「仙人」进一步确保长驻刷材料不掉节奏。',
      },
      {
        speciesId: 'VolcanicMonster_Ice',
        roleLabel: '灵活采集/矿产位',
        mustCondenseStar: 4,
        passiveIds: ['TrainerMining_up1', 'TrainerLogging_up1', 'PlayerSP_DecreaseRate_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['DiamondFall', 'RockLance', 'IcicleThrow'],
        whyZh: '根据今天要刷的资源一键切换矿石减重、铬铁矿探矿、空骑碎矿或伐木减重。',
        flexTitle: '按目标材料切换采集宠',
        flexOptions: [
          {
            tagZh: '全矿减重',
            speciesId: 'VolcanicMonster_Ice',
            activeSkillIds: ['DiamondFall', 'RockLance', 'IcicleThrow'],
            whyZh: '所有矿石重量减轻 (35~65)%，最泛用的世界树背矿位。',
          },
          {
            tagZh: '铬铁+200%',
            speciesId: 'BlackPuppy',
            activeSkillIds: ['DarkLegion', 'DarkLaser', 'Commet'],
            whyZh: '探测附近铬铁矿位置，并肩时铬铁矿掉落量提升 (100~200)%。',
          },
          {
            tagZh: '空骑碎矿',
            speciesId: 'BlackMetalDragon',
            activeSkillIds: ['DarkLegion', 'DragonMeteor', 'DarkLaser'],
            whyZh: '骑乘对矿石伤害 +(1100~3300)%，且金属矿石掉落 +(150~300)%。',
          },
          {
            tagZh: '伐木减重',
            speciesId: 'PlantSlime',
            activeSkillIds: ['WindBurst', 'SolarBeam', 'SandTornado'],
            whyZh: '玩家伐木伤害 +(30~50)%，所有木材重量减轻 (40~60)%。',
          },
          {
            tagZh: '旋风破矿',
            speciesId: 'DrillGame',
            activeSkillIds: ['RockBeat', 'RockLance', 'WaterBall'],
            whyZh: '甲壳回旋自动跟随破矿，破坏矿石效率提升 (800~2000)%。',
          },
        ],
      },
      {
        speciesId: 'JetDragon',
        roleLabel: '灵活机动/坐骑位',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_MoveSpeed', 'MoveSpeed_up_3', 'Legend', 'Stamina_Up_3'],
        activeSkillIds: ['Unique_JetDragon_JumpBeam', 'CommetRain', 'FireBall'],
        whyZh: '在高速空骑、无敌盾地骑与滑翔射击之间自由切换。',
        flexTitle: '按地形切换跑图坐骑',
        flexOptions: [
          {
            tagZh: '空涡赶路',
            speciesId: 'JetDragon',
            activeSkillIds: ['Unique_JetDragon_JumpBeam', 'CommetRain', 'FireBall'],
            whyZh: '全图最快空骑，次元跳跃兼防树矿接近消失，配永动机长续航。',
          },
          {
            tagZh: '默世护盾',
            speciesId: 'LegendDeer',
            activeSkillIds: ['Unique_LegendDeer_RadiantPurge_Otomo', 'Unique_LegendDeer_WarpPillarBurst', 'HolyBlast'],
            whyZh: '护盾抵御一切攻击 + 3 段跳，地下城/高危区贴脸采矿最稳。',
          },
          {
            tagZh: '天擒滑翔',
            speciesId: 'Eagle',
            activeSkillIds: ['HolyBlast', 'HyperBeam', 'Unique_Eagle_GlidingNail'],
            whyZh: '高速滑翔且可单手开枪，腾出大矿点转点效率极高。',
            passiveIds: ['TrainerMining_up1', 'TrainerLogging_up1', 'PlayerSP_DecreaseRate_Passive', 'MutationPal_Mutant'],
          },
        ],
      },
      {
        speciesId: 'MimicDog',
        roleLabel: '灵活摸箱/负重/解体位',
        mustCondenseStar: 4,
        passiveIds: ['TrainerMining_up1', 'TrainerLogging_up1', 'PlayerSP_DecreaseRate_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['HolyBlast', 'HyperBeam', 'DarkLegion'],
        whyZh: '按需求挂免钥匙开箱、探测宝箱废品、加负重上限或解体双倍掉落。',
        flexTitle: '按收益目标切换工具宠',
        flexOptions: [
          {
            tagZh: '免钥匙开箱',
            speciesId: 'MimicDog',
            activeSkillIds: ['HolyBlast', 'HyperBeam', 'DarkLegion'],
            whyZh: '并肩时无需钥匙即可打开各等级宝箱，世界树摸金神器。',
          },
          {
            tagZh: '探宝雷达',
            speciesId: 'CatBat',
            activeSkillIds: ['DarkLegion', 'DarkLaser', 'ShadowBall'],
            whyZh: '超声波探测附近地下城、宝箱与废品位置。',
          },
          {
            tagZh: '负重+200',
            speciesId: 'PinkCat',
            activeSkillIds: ['HolyBlast', 'HyperBeam', 'SeedMachinegun'],
            whyZh: '直接提高玩家负重上限 (100~200)（可与矿石减重宠叠加收益）。',
          },
          {
            tagZh: '解体+200%',
            speciesId: 'GrimGirl',
            activeSkillIds: ['Unique_GrimGirl_BrutalMachete', 'DarkLegion', 'FireBall'],
            whyZh: '用切肉刀解体帕鲁时掉落道具增加 (100~200)%（不可叠加）。',
          },
        ],
      },
    ],
  },
];
