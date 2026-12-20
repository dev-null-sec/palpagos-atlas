export type TeamTrack = 'human' | 'pal' | 'explore';

export interface TeamMemberPreset {
  speciesId: string;
  roleLabel: string;
  mustCondenseStar?: number;
  passiveIds: string[];
  activeSkillIds: string[];
  whyZh: string;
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
    label: '功能探图',
    desc: '围绕世界树环境免疫、护盾与海陆空机动配置',
  },
};

/**
 * 1.0 / 1.1 实机毕业 5 帕配队预设库（含透明倍率测算）。
 * - 严格区分「人形帕鲁体系」「帕鲁体系」「功能探图」三套底层逻辑，绝不混搭互相稀释槽位。
 * - 人形帕鲁经数值核验：墨罗娜 + 蓝小鲨 + 红小鲨 + 召唤转属(+50%) + 对应克制拐(+40%) 全面碾压旧版「4 鲨 + 唤夜兽」。
 * - 帕鲁体系补齐最省心全能王牌「丹烽铁血火队」，4 辅助全走防御/生存/护盾，零玩家输出词条污染。
 * - 所有 speciesId、passiveIds、activeSkillIds 均由单元测试对照 public/data/game/game_data.json 严格核验。
 */
export const TEAM_PRESETS: TeamPreset[] = [
  // ==================== 一、人形帕鲁体系（墨罗娜 + 蓝小鲨 + 红小鲨 核心引擎） ====================
  {
    id: 'human_monochrome_element',
    track: 'human',
    trackLabel: '人形帕鲁',
    shortLabel: '墨罗娜双鲨转属',
    title: '墨罗娜双鲨 · 转属克制玩家C（上限天花板）',
    archetypeTag: '人形帕鲁 · 极致爆发',
    mathTag: '伙伴攻 +170% · 裸 3.20×~4.05×',
    mathSummaryZh: '墨罗娜(+80%) + 蓝小鲨(+20%) + 红小鲨(+20%) + 召唤转属(+50%) = +170% 伙伴攻（加 5×突袭 +50%）：裸伤加算 3.20× / 转属乘算 4.05×，显著高于旧版「4 鲨 + 唤夜兽」（+120% 伙伴攻 → 2.70× / 3.22×）；再叠克制拐 +40% 命中弱点可达 ~6.08×~8.51×。',
    summaryZh: '当前玩家主 C 理论伤害上限最高架构：图鉴里原版「鲨小子」与火亚种「红小鲨」判定为不同物种，可同时触发墨罗娜「孤染公主」(+80%) 并双双叠加(+40%)；召唤巫狐系转属不仅满星 +50% 高于唤夜兽 +40%，还解放了坐骑位。',
    rotationZh: '以火弱 Boss 为例：放出焰巫狐将玩家子弹转为火属性并增伤 +50% → 搭配粉粉布偶鲨常驻 +40% 火克制增伤与武器减重 100% → 用毕业高伤武器倾泻火力（坐骑位完全自由）。',
    caveatZh: '七属性 Boss 无缝平替：暗=幽巫狐+极道蛙 · 冰=冰姬灵+川霜龙 · 水=布偶鲨+闪丸王 · 雷=电针妖+雷角马 · 地=阿努比斯+金盔仔 · 草=密林陶洛斯+艾小兔。注：不同版本乘区归桶存在细微浮动，已同时列出加算保守值与乘算上限。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'MonochromeQueen',
        roleLabel: '核心拐 · 玩家攻+80%',
        mustCondenseStar: 4,
        passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['Unique_MonochromeQueen_BalletJump', 'HolyBlast', 'DarkLegion'],
        whyZh: '全队 5 只物种各不相同时，玩家攻击力提升 (30~80)%（不可叠加）。',
      },
      {
        speciesId: 'SharkKid',
        roleLabel: '蓝小鲨 · 玩家攻+20%',
        mustCondenseStar: 4,
        passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['SeaGush', 'HydroPump', 'HolyBlast'],
        whyZh: '与红小鲨属不同物种，不破坏孤染公主，在队稳定叠加 +20% 玩家攻击。',
      },
      {
        speciesId: 'SharkKid_Fire',
        roleLabel: '红小鲨 · 玩家攻+20%',
        mustCondenseStar: 4,
        passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['FireBall', 'Inferno', 'ThunderStorm'],
        whyZh: '火属性亚种独立计算物种，再叠 +20% 玩家攻击，与墨罗娜+蓝小鲨凑成 +120% 底座。',
      },
      {
        speciesId: 'FoxMage',
        roleLabel: '转属位 · 火转+50%',
        mustCondenseStar: 4,
        passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['FireBall', 'DragonMeteor', 'HolyBlast'],
        whyZh: '召唤即可将玩家攻击转为火属性并增伤 (30~50)%，无需骑乘；可按弱点换其余 6 系 +50% 巫狐/精灵。',
      },
      {
        speciesId: 'StuffedShark_Fire',
        roleLabel: '克制位 · 火伤+40%',
        mustCondenseStar: 4,
        passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['Unique_StuffedShark_HiddenWeapon', 'FireBall', 'SeaGush'],
        whyZh: '火属性克制增伤 (25~40)% 且背包武器减重 (60~100)%；按 Boss 弱点同步替换对应克制拐。',
      },
    ],
  },
  {
    id: 'human_monochrome_gun',
    track: 'human',
    trackLabel: '人形帕鲁',
    shortLabel: '墨罗娜双鲨枪械',
    title: '墨罗娜双鲨 · 泛用装弹射击队',
    archetypeTag: '人形帕鲁 · 不挑弱点',
    mathTag: '伙伴攻 +120% · 武器+35%/装弹+50%',
    mathSummaryZh: '墨罗娜(+80%) + 蓝小鲨(+20%) + 红小鲨(+20%) + 5×突袭(+50%) = 2.70× 面板底座（持平旧版 4 鲨+唤夜兽无弱点裸伤），再叠白真雪雀 +50% 装弹与杰诺路达能量武器 +35%（理论等效 ~3.65× 以上，且无需切换属性）。',
    summaryZh: '日常刷本、不想频繁换 Boss 对位属性时的泛用射击天花板：保留「墨罗娜 + 蓝小鲨 + 红小鲨」+120% 底座，后两格补满装弹速度与能量武器增伤，全程站着倾泻火力。',
    rotationZh: '使用能量武器（激光/等离子步枪等）全程压制弱点；不需要切转属宠或绑定骑乘，手感与输出稳定性极佳。',
    caveatZh: '若用实弹全自动步枪，可将杰诺路达换为「杰诺贝达」（末发 +160%）；若高压环境下容易破盾，可将杰诺路达换为「艾基鲁迦」（护盾减伤 80% + 修复缩短 60%）。旧版「4 鲨 + 唤夜兽」仅 +120% 伙伴攻且绑死骑乘暗属，已无优势。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'MonochromeQueen',
        roleLabel: '核心拐 · 玩家攻+80%',
        mustCondenseStar: 4,
        passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['Unique_MonochromeQueen_BalletJump', 'HolyBlast', 'DarkLegion'],
        whyZh: '全队 5 只物种各不相同时，玩家攻击力提升 (30~80)%（不可叠加）。',
      },
      {
        speciesId: 'SharkKid',
        roleLabel: '蓝小鲨 · 玩家攻+20%',
        mustCondenseStar: 4,
        passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['SeaGush', 'HydroPump', 'HolyBlast'],
        whyZh: '在队即叠加 +20% 玩家攻击 + 4 槽玩家向词条。',
      },
      {
        speciesId: 'SharkKid_Fire',
        roleLabel: '红小鲨 · 玩家攻+20%',
        mustCondenseStar: 4,
        passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['FireBall', 'Inferno', 'ThunderStorm'],
        whyZh: '火属性亚种独立计算物种，再叠 +20% 玩家攻击。',
      },
      {
        speciesId: 'SnowPeafowl',
        roleLabel: '换弹拐 · 装弹+50%',
        mustCondenseStar: 4,
        passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['IceAge', 'DiamondFall', 'HolyBlast'],
        whyZh: '在队即令玩家武器重新装弹速度提升 (20~50)%（不可叠加），大幅压缩换弹真空。',
      },
      {
        speciesId: 'WhiteAlienDragon',
        roleLabel: '武器拐 · 能量伤+35%',
        mustCondenseStar: 4,
        passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['DragonMeteor', 'HolyBlast', 'IceAge'],
        whyZh: '在队即令玩家使用能量武器时的伤害提升 (10~35)%（不可叠加）；高压本可换艾基鲁迦。',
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
    archetypeTag: '帕鲁体系 · 最省心全能',
    mathTag: '自拐 +210% 攻防 · 30层 +150%',
    mathSummaryZh: '丹烽「铁血卫士模式」自身攻防 +210%(×3.10) + 波鲁杰克斯 30 层 +150% 攻防(×2.50) + 织夜鹿 +80% 帕鲁攻 + 火灵儿 +30% 火攻，自带超高双防与不死之身窃血，再配艾基鲁迦护盾减伤 80%——综合容错率与省心度版本断档第一。',
    summaryZh: '高难塔主、石板团本与日常单刷最省心的毕业帕鲁队：丹烽开技后又肉又能打（「回旋炎锯」P700 爆发），艾基鲁迦防止玩家暴毙清空 30 层 buff，真正做到操作容错极高。',
    rotationZh: '开场用高频武器轻点射叠满波鲁杰克斯 30 层 → 放出丹烽开启伙伴技「铁血卫士模式」贴脸打「回旋炎锯 + 烈焰球 + 地狱火」→ 依靠艾基鲁迦护盾安心躲技能续层。',
    caveatZh: '四名辅助位全走纯防御与护玩家词条（零玩家攻击/装填词条）；若追求极限竞速且自信不死，可将艾基鲁迦替换为「腾炎龙」（对点燃目标 +65%）或「粉粉布偶鲨」（火克制 +40%）。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'WingGolem_Fire',
        roleLabel: '唯一主C · +210%攻防',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'MutationPal_Immortal', 'CoolTimeReduction_Up_1'],
        activeSkillIds: ['Unique_WingGolem_Fire_FlameCutter', 'FireBall', 'Inferno'],
        whyZh: '开启伙伴技自身攻防最高 +210%，配不死之身窃血完美抵消双刃圣剑扣防与织夜鹿缓扣血。',
      },
      {
        speciesId: 'ThunderDragonMan',
        roleLabel: '叠层工具人 · 攻防+150%',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_DEF', 'Deffence_up3', 'MutationPal_Mutant', 'TrainerDEF_UP_1'],
        activeSkillIds: ['Unique_ThunderDragonMan_NumerousSwordAttack', 'CommetRain', 'ThunderStorm'],
        whyZh: '子弹命中敌人叠满 30 层，最高提供 +150% 并肩帕鲁攻防（全队伤害放大引擎）。',
      },
      {
        speciesId: 'WhiteDeer_Dark',
        roleLabel: '狂暴工具人 · 帕攻+80%',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_DEF', 'Deffence_up3', 'MutationPal_Mutant', 'TrainerDEF_UP_1'],
        activeSkillIds: ['Unique_WhiteDeer_Dark_DarkPillar', 'DarkLegion', 'Apocalypse'],
        whyZh: '令并肩作战帕鲁攻击力提升 (40~80)%（不可叠加），副作用靠丹烽不死之身稳压。',
      },
      {
        speciesId: 'Kelpie_Fire',
        roleLabel: '光环工具人 · 火攻+30%',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_DEF', 'Deffence_up3', 'MutationPal_Mutant', 'TrainerDEF_UP_1'],
        activeSkillIds: ['FireBall', 'DragonMeteor', 'Flamethrower'],
        whyZh: '在队即令火属性帕鲁攻击力提升 (15~30)%（不可叠加），无弱点限制全覆盖。',
      },
      {
        speciesId: 'WhiteShieldDragon',
        roleLabel: '保命工具人 · 护盾减伤80%',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_DEF', 'Deffence_up3', 'MutationPal_Mutant', 'TrainerDEF_UP_1'],
        activeSkillIds: ['Unique_WhiteShieldDragon_ShieldTackle', 'DragonMeteor', 'IceAge'],
        whyZh: '护盾修复等待缩短 (30~60)% 且减伤 (65~80)%，防止玩家阵亡导致 30 层 Buff 清零。',
      },
    ],
  },
  {
    id: 'pal_dark_burst',
    track: 'pal',
    trackLabel: '帕鲁体系',
    shortLabel: '四保一暗核爆',
    title: '贝菈露洁 · 四保一暗系核爆队',
    archetypeTag: '帕鲁体系 · 极致单核',
    mathTag: '2.5× 大招 · 4 重帕鲁乘区',
    mathSummaryZh: '舍弃防御保命位，4 只队友全给暗系输出：啼卡尔(+30% 暗攻) + 极道蛙(+40% 暗克制) + 织夜鹿(+80% 帕鲁攻) + 波鲁杰克斯(+150% 攻防)，托起 150 攻面板 × 2.5 倍「噩梦绽放」。',
    summaryZh: '最极端的纯帕鲁暗属性核爆配置：4 个后台工具人零抢站场时间，全力拉满贝菈露洁的暗属性爆发上限，适合暗弱高难速杀与熟悉弹幕的进阶玩家。',
    rotationZh: '玩家远程高频点射维持波鲁杰克斯 30 层与走位躲技能 → 贝菈露洁驻场连放「噩梦绽放」→ 依靠不死之身窃血稳压织夜鹿持续扣血。',
    caveatZh: '四名辅助位均不带玩家攻击/装填词条；若目标不弱暗且能稳定挂黑暗异常，可将极道蛙换「盗影鸦」（对黑暗状态目标 +65%）；想更稳也可换「艾基鲁迦」防玩家暴毙。',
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
        passiveIds: ['WorldTree_DEF', 'Deffence_up3', 'MutationPal_Mutant', 'TrainerDEF_UP_1'],
        activeSkillIds: ['DarkLegion', 'DarkLaser', 'Apocalypse'],
        whyZh: '在队即令暗属性帕鲁攻击力提升 (15~30)%（不可叠加），无条件全覆盖。',
      },
      {
        speciesId: 'KendoFrog_Dark',
        roleLabel: '克制工具人 · 暗伤+40%',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_DEF', 'Deffence_up3', 'MutationPal_Mutant', 'TrainerDEF_UP_1'],
        activeSkillIds: ['DarkLegion', 'DarkLaser', 'ShadowBall'],
        whyZh: '在队即令玩家与帕鲁以暗属性攻击克制目标时伤害提升 (25~40)%（不可叠加）。',
      },
      {
        speciesId: 'WhiteDeer_Dark',
        roleLabel: '狂暴工具人 · 帕攻+80%',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_DEF', 'Deffence_up3', 'MutationPal_Mutant', 'TrainerDEF_UP_1'],
        activeSkillIds: ['Unique_WhiteDeer_Dark_DarkPillar', 'DarkLegion', 'Apocalypse'],
        whyZh: '令并肩作战帕鲁生命逐渐减少，但攻击力直接提升 (40~80)%（不可叠加）。',
      },
      {
        speciesId: 'ThunderDragonMan',
        roleLabel: '叠层工具人 · 攻防+150%',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_DEF', 'Deffence_up3', 'MutationPal_Mutant', 'TrainerDEF_UP_1'],
        activeSkillIds: ['Unique_ThunderDragonMan_NumerousSwordAttack', 'CommetRain', 'ThunderStorm'],
        whyZh: '子弹命中叠满 30 层，最高提供 +150% 并肩帕鲁攻防。',
      },
    ],
  },
  {
    id: 'pal_dragon_blue_sky',
    track: 'pal',
    trackLabel: '帕鲁体系',
    shortLabel: '霄龙多龙队',
    title: '霄龙多龙核爆队',
    archetypeTag: '帕鲁体系 · 龙系轮换',
    mathTag: '4 龙叠攻 +32% · 龙伤+40%',
    mathSummaryZh: '全队 5 只全龙属性：霄龙吃 4 龙队友 +32% 攻、灵曦龙吃 4 龙队友 +24% 攻速，叠天羽龙(+30% 龙攻)、殁殃(+40% 龙克制)与波鲁杰克斯(+150% 攻防)，三核轮换基本无技能真空期。',
    summaryZh: '舍弃玩家本体输出，依靠 3 只龙系主/副 C 在冷却期无缝轮换爆发，同时吃满全队同系光环与 30 层攻防叠加，兼具空战机动与群伤清场。',
    rotationZh: '玩家高频轻点射叠满波鲁杰克斯 30 层 → 放霄龙打天变之涡/苍龙炎/陨星雨 → 技能 CD 真空期轮换殁殃与灵曦龙持续倾泻龙系高威力技能。',
    caveatZh: '天羽龙与波鲁杰克斯作为纯工具人走防御生存词条；不带任何玩家攻击或装填词条。',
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
        speciesId: 'KingBahamut_Dragon',
        roleLabel: '克制副C · 龙伤+40%',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'EternalFlame', 'CoolTimeReduction_Up_1'],
        activeSkillIds: ['Unique_KingBahamut_AirCrash', 'Unique_KingBahamut_ArmSmash', 'CommetRain'],
        whyZh: '150 高攻面板且在队令龙属性攻击克制目标时伤害提升 (25~40)%（不可叠加）。',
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
        passiveIds: ['WorldTree_DEF', 'Deffence_up3', 'MutationPal_Mutant', 'TrainerDEF_UP_1'],
        activeSkillIds: ['DragonMeteor', 'DiamondFall', 'HolyBlast'],
        whyZh: '在队即令龙属性帕鲁攻击力提升 (15~30)%（不可叠加），词条纯保命防暴毙。',
      },
      {
        speciesId: 'ThunderDragonMan',
        roleLabel: '叠层工具人 · 攻防+150%',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_DEF', 'Deffence_up3', 'MutationPal_Mutant', 'TrainerDEF_UP_1'],
        activeSkillIds: ['Unique_ThunderDragonMan_NumerousSwordAttack', 'CommetRain', 'ThunderStorm'],
        whyZh: '子弹命中敌人时并肩帕鲁攻防 +(1~5)%，最多 30 层（满星 +150%，持续 5 秒）。',
      },
    ],
  },
  {
    id: 'pal_dual_centaur',
    track: 'pal',
    trackLabel: '帕鲁体系',
    shortLabel: '暗圣双骑队',
    title: '暗圣双骑 · 纯帕鲁齐射队',
    archetypeTag: '帕鲁体系 · 双骑联动',
    mathTag: '双枪连召 · 3重帕鲁乘区',
    mathSummaryZh: '混沌骑士(145攻)与圣光骑士(145防)双向召唤双枪齐射，叠加织夜鹿(+80% 帕鲁攻)、啼卡尔(+30% 暗攻)与波鲁杰克斯(+150% 攻防)，骑战爆发与三段跳躲技手感拉满。',
    summaryZh: '纯帕鲁向骑战联动队（不混玩家增伤拐墨罗娜），通过双向召唤机制在同一轮输出窗口打出双倍神兽协同爆发。',
    rotationZh: '玩家轻点射保持波鲁杰克斯 30 层 → 骑混沌骑士放「双枪一闪」召圣光骑士齐射 → 秒切圣光骑士放「闪枪冲锋」召混沌骑士再齐射，三段跳规避大招。',
    caveatZh: '两位主骑务必携带「不死之身」吸血稳扛织夜鹿持续扣血；偏爱圣光骑士无属性爆发可将啼卡尔替换为「米露菲」或「姬小兔」（无属性帕鲁攻 +30%）。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'BlackCentaur',
        roleLabel: '主骑主C · 召圣光',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'Legend', 'MutationPal_Immortal'],
        activeSkillIds: ['Unique_BlackCentaur_TwoSpearRushes', 'DarkLegion', 'RockBeat'],
        whyZh: '145 高攻且支持 2 段跳；发动「双枪一闪」后召唤队内 1 只圣光骑士协同齐射。',
      },
      {
        speciesId: 'SaintCentaur',
        roleLabel: '联动主C · 召混沌',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'Legend', 'MutationPal_Immortal'],
        activeSkillIds: ['Unique_SaintCentaur_OneSpearRushes', 'HolyBlast', 'IceAge'],
        whyZh: '145 高防且支持 3 段跳；发动「闪枪冲锋」后召唤队内 1 只混沌骑士协同齐射。',
      },
      {
        speciesId: 'WhiteDeer_Dark',
        roleLabel: '狂暴工具人 · 帕攻+80%',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_DEF', 'Deffence_up3', 'MutationPal_Mutant', 'TrainerDEF_UP_1'],
        activeSkillIds: ['Unique_WhiteDeer_Dark_DarkPillar', 'DarkLegion', 'Apocalypse'],
        whyZh: '并肩作战帕鲁生命逐渐减少，但攻击力提升 (40~80)%（不可叠加）。',
      },
      {
        speciesId: 'WizardOwl',
        roleLabel: '光环工具人 · 暗攻+30%',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_DEF', 'Deffence_up3', 'MutationPal_Mutant', 'TrainerDEF_UP_1'],
        activeSkillIds: ['DarkLegion', 'DarkLaser', 'Apocalypse'],
        whyZh: '无条件为混沌骑士的暗属性双枪爆发提供 +(15~30)% 攻击力（不可叠加）。',
      },
      {
        speciesId: 'ThunderDragonMan',
        roleLabel: '叠层工具人 · 攻防+150%',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_DEF', 'Deffence_up3', 'MutationPal_Mutant', 'TrainerDEF_UP_1'],
        activeSkillIds: ['Unique_ThunderDragonMan_NumerousSwordAttack', 'CommetRain', 'ThunderStorm'],
        whyZh: '高频射击叠满 30 层，让双骑联手齐射吃到最高 +150% 攻防。',
      },
    ],
  },

  // ==================== 三、功能探图体系（世界树免疫与海陆空机动） ====================
  {
    id: 'explore_world_tree',
    track: 'explore',
    trackLabel: '功能探图',
    shortLabel: '世界树探图队',
    title: '世界树探索 · 双免疫机动队',
    archetypeTag: '功能探图 · 环境免疫',
    mathTag: '双免疫 · 空地满速 +100%',
    mathSummaryZh: '夜蔓爵（免中毒+世界树毒气）+ 暮尘蛾（免世界树爆炸孢子）常驻保命；默世鹿无敌护盾+三段跳，空涡龙次元跳跃+神速+传说移速 +100% 配永动机 +75% 耐力。',
    summaryZh: '专门针对 1.0/1.1 世界树高危环境的探索配置，放弃极限输出换取零烦恼开图与采集跑图体验。',
    rotationZh: '保持夜蔓爵与暮尘蛾在队即常驻免疫毒气与孢子；遇危险地形/怪群骑默世鹿开盾拉扯，长距离跨区切次元跳跃空涡龙，短距跨崖用天擒鸟滑翔。',
    caveatZh: '毒气与爆炸孢子免疫均只需放进队伍无需出战；空涡龙与默世鹿专注堆移速/耐力，其余挂件全带防暴毙/回血/省耐力词条。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'FlowerPrince',
        roleLabel: '毒气免疫挂件',
        mustCondenseStar: 4,
        passiveIds: ['MutationPal_Mutant', 'TrainerDEF_UP_1', 'AutoHPRegeneRate_Passive', 'PlayerSP_DecreaseRate_Passive'],
        activeSkillIds: ['Unique_FlowerPrince_PoisonGasDance', 'Unique_FlowerPrince_PoisonGasTackle', 'DarkLegion'],
        whyZh: '队内免疫中毒与世界树区域毒气，发动可为玩家攻击附加 (2~6) 点中毒异常。',
      },
      {
        speciesId: 'Mothman',
        roleLabel: '爆孢免疫挂件',
        mustCondenseStar: 4,
        passiveIds: ['MutationPal_Mutant', 'TrainerDEF_UP_1', 'AutoHPRegeneRate_Passive', 'PlayerSP_DecreaseRate_Passive'],
        activeSkillIds: ['Unique_Mothman_SporeScatter', 'Unique_Mothman_GiantSpore', 'HolyBlast'],
        whyZh: '队内免世界树爆炸孢子；攻击缠绕目标引爆额外造成玩家攻击 (40~60)% 伤害。',
      },
      {
        speciesId: 'LegendDeer',
        roleLabel: '护盾地骑 · 三段跳',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_MoveSpeed', 'MoveSpeed_up_3', 'Legend', 'Stamina_Up_3'],
        activeSkillIds: ['Unique_LegendDeer_RadiantPurge_Otomo', 'Unique_LegendDeer_WarpPillarBurst', 'HolyBlast'],
        whyZh: '骑乘可生成护盾抵御一切攻击并支持 3 段跳，世界树与地下城探图极稳。',
      },
      {
        speciesId: 'JetDragon',
        roleLabel: '极限空骑 · 赶路',
        mustCondenseStar: 4,
        passiveIds: ['WorldTree_MoveSpeed', 'MoveSpeed_up_3', 'Legend', 'Stamina_Up_3'],
        activeSkillIds: ['Unique_JetDragon_JumpBeam', 'CommetRain', 'FireBall'],
        whyZh: '全图最快空骑，次元跳跃 + 神速 + 传说合计 +100% 移速，配永动机长续航。',
      },
      {
        speciesId: 'Eagle',
        roleLabel: '滑翔拉扯 · 省耐力',
        mustCondenseStar: 4,
        passiveIds: ['MutationPal_Mutant', 'TrainerDEF_UP_1', 'AutoHPRegeneRate_Passive', 'PlayerSP_DecreaseRate_Passive'],
        activeSkillIds: ['HolyBlast', 'HyperBeam', 'Unique_Eagle_GlidingNail'],
        whyZh: '高速滑翔且右手可在滑翔期间持枪，配合默世鹿三段跳无缝衔接。',
      },
    ],
  },
];
