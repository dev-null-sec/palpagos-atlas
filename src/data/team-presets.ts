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
  summaryZh: string;
  rotationZh: string;
  caveatZh: string;
  requireUniqueSpecies: boolean;
  members: TeamMemberPreset[];
}

export const TEAM_TRACK_META: Record<TeamTrack, { label: string; desc: string }> = {
  human: {
    label: '人形帕鲁体系',
    desc: '全员围绕玩家本体射击与生存拉满，不塞放宠主C',
  },
  pal: {
    label: '帕鲁体系',
    desc: '舍弃玩家本体输出，全员只为放大核心帕鲁战力',
  },
  explore: {
    label: '功能探图',
    desc: '围绕世界树环境免疫、护盾与海陆空机动配置',
  },
};

/**
 * 1.0 / 1.1 实机毕业 5 帕配队预设库。
 * - 严格区分「人形帕鲁体系（玩家主C）」「帕鲁体系（帕鲁主C）」「功能探图」三套底层逻辑，绝不混搭互相稀释槽位。
 * - 所有 speciesId、passiveIds、activeSkillIds 与伙伴技能叠加说明均对照 public/data/game/game_data.json 逐条核验。
 * - 单元测试 scripts/test/breeding-lookup.test.mjs 锁定引用合法性、5 槽完整性、异种约束与体系纯净度。
 */
export const TEAM_PRESETS: TeamPreset[] = [
  // ==================== 一、人形帕鲁体系（纯玩家主C，全员玩家向词条） ====================
  {
    id: 'human_four_sharks',
    track: 'human',
    trackLabel: '人形帕鲁',
    shortLabel: '唤夜四鲨队',
    title: '唤夜四鲨 · 极限玩家枪伤队',
    archetypeTag: '人形帕鲁 · 纯玩家C',
    summaryZh: '彻底舍弃帕鲁输出，把全部 5 个槽位都投入到玩家本体伤害：唤夜兽骑乘转暗 +40% 攻并挂黑暗异常，4 只满星鲨小子叠加 +80% 玩家攻击，全员 4 槽玩家向词条吃满 +50% 攻 / +50% 防 / +20% 装填。',
    rotationZh: '全程骑乘唤夜兽拉满暗属性转伤与机动，使用高射速枪械持续点射弱点；打冰克制本时将主骑无缝替换为唤冬兽（转冰 +40% 攻并附冻结）。',
    caveatZh: '鲨小子伙伴技「玩家攻 +(10~20)%」无不可叠加限制，4 只务必全部浓缩 4 星；若大世界嫌主骑移速慢，可将唤夜兽的铁壁/装填按需换成次元跳跃/神速。',
    requireUniqueSpecies: false,
    members: [
      {
        speciesId: 'IceHorse_Dark',
        roleLabel: '主骑 · 暗转+40%',
        mustCondenseStar: 4,
        passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['Unique_IceHorse_Dark_DarkBladeAttack', 'IceAge', 'DoubleIcicleThrow'],
        whyZh: '骑乘期间玩家攻击转为暗属性、攻击 +(10~40)%，并附加 (2~6) 点黑暗异常值。',
      },
      {
        speciesId: 'SharkKid',
        roleLabel: '叠攻挂件 #1',
        mustCondenseStar: 4,
        passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['SeaGush', 'HydroPump', 'HolyBlast'],
        whyZh: '在队即加玩家攻 +(10~20)%（可叠加）+ 词条 +10% 攻 / +10% 防 / +4% 装填。',
      },
      {
        speciesId: 'SharkKid',
        roleLabel: '叠攻挂件 #2',
        mustCondenseStar: 4,
        passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['SeaGush', 'HydroPump', 'HolyBlast'],
        whyZh: '第 2 只满星将鲨小子伙伴技叠至玩家攻 +40%，特殊体质同步提升玩家回血并免毒/灼烧。',
      },
      {
        speciesId: 'SharkKid',
        roleLabel: '叠攻挂件 #3',
        mustCondenseStar: 4,
        passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['SeaGush', 'HydroPump', 'HolyBlast'],
        whyZh: '第 3 只满星将伙伴技叠至玩家攻 +60%，不放出来也全程生效。',
      },
      {
        speciesId: 'SharkKid',
        roleLabel: '叠攻挂件 #4',
        mustCondenseStar: 4,
        passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['SeaGush', 'HydroPump', 'HolyBlast'],
        whyZh: '第 4 只满星合计伙伴技 +80% 玩家攻击，与全队 5 层玩家向词条叠加收益爆炸。',
      },
    ],
  },
  {
    id: 'human_monochrome_gun',
    track: 'human',
    trackLabel: '人形帕鲁',
    shortLabel: '墨罗娜射击队',
    title: '墨罗娜 · 全异种纯枪械队',
    archetypeTag: '人形帕鲁 · 装填护盾',
    summaryZh: '用 5 只完全不同物种触发墨罗娜「孤染公主」（单格顶满 +80% 玩家攻击），腾出的 3 个槽位全部交给玩家武器/装填/护盾拐（白真雪雀 +50% 装弹、杰诺路达 +35% 能量武器伤、艾基鲁迦护盾减伤 80%）。',
    rotationZh: '骑乘唤夜兽用能量武器（激光步枪/等离子等）持续输出：白真雪雀大幅缩短换弹真空，艾基鲁迦加快护盾重启并减伤 80%，让你稳站输出位倾泻火力。',
    caveatZh: '只要队内出现 2 只同种帕鲁墨罗娜即失效；若主打全自动实弹步枪，可将杰诺路达换为「杰诺贝达」（末发 +160%）；若需要高空滑翔射击可换「天擒鸟」。',
    requireUniqueSpecies: true,
    members: [
      {
        speciesId: 'MonochromeQueen',
        roleLabel: '核心拐 · 玩家攻+80%',
        mustCondenseStar: 4,
        passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['Unique_MonochromeQueen_BalletJump', 'HolyBlast', 'DarkLegion'],
        whyZh: '全队帕鲁种类均不同时，玩家攻击力提升 (30~80)%（不可叠加），单格顶 4 鲨。',
      },
      {
        speciesId: 'IceHorse_Dark',
        roleLabel: '主骑 · 暗转+40%',
        mustCondenseStar: 4,
        passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['Unique_IceHorse_Dark_DarkBladeAttack', 'IceAge', 'DoubleIcicleThrow'],
        whyZh: '骑乘将玩家攻击转为暗属性并增伤 (10~40)%，打冰弱本可无缝换成唤冬兽。',
      },
      {
        speciesId: 'SnowPeafowl',
        roleLabel: '换弹拐 · 装弹+50%',
        mustCondenseStar: 4,
        passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['IceAge', 'DiamondFall', 'HolyBlast'],
        whyZh: '在队即令玩家武器重新装弹速度提升 (20~50)%（不可叠加），大幅提升射速覆盖率。',
      },
      {
        speciesId: 'WhiteAlienDragon',
        roleLabel: '武器拐 · 能量伤+35%',
        mustCondenseStar: 4,
        passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['DragonMeteor', 'HolyBlast', 'IceAge'],
        whyZh: '在队即令玩家使用能量武器时的伤害提升 (10~35)%（不可叠加）。',
      },
      {
        speciesId: 'WhiteShieldDragon',
        roleLabel: '生存拐 · 护盾减伤80%',
        mustCondenseStar: 4,
        passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
        activeSkillIds: ['Unique_WhiteShieldDragon_ShieldTackle', 'DragonMeteor', 'IceAge'],
        whyZh: '护盾修复等待缩短 (30~60)% 且护盾减伤 (65~80)%（不可叠加），确保安心站桩输出。',
      },
    ],
  },

  // ==================== 二、帕鲁体系（彻底舍弃玩家本体输出，纯帕鲁伤害与光环拐） ====================
  {
    id: 'pal_dragon_blue_sky',
    track: 'pal',
    trackLabel: '帕鲁体系',
    shortLabel: '霄龙多龙队',
    title: '霄龙多龙核爆队',
    archetypeTag: '帕鲁体系 · 龙系主C',
    summaryZh: '舍弃玩家本体输出，全队 5 只全龙属性只为极限放大龙系帕鲁战力：霄龙吃 4 龙队友 +32% 攻，殁殃加 40% 龙克制伤，天羽龙常驻 +30% 龙系帕鲁攻，波鲁杰克斯提供 30 层 +150% 并肩帕鲁攻防。',
    rotationZh: '玩家只负责用低负担高频枪械叠满波鲁杰克斯 30 层并走位保命 → 放霄龙打天变之涡/苍龙炎/陨星雨 → 技能 CD 真空期轮换殁殃与灵曦龙无缝衔接爆发。',
    caveatZh: '天羽龙与波鲁杰克斯作为纯光环/叠层工具人，词条全走防御生存保人不掉链子，不带任何玩家攻击或装填词条；若打无龙弱目标可将殁殃替换为纯输出向龙宠。',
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
    id: 'pal_dark_burst',
    track: 'pal',
    trackLabel: '帕鲁体系',
    shortLabel: '四保一暗核爆',
    title: '贝菈露洁 · 四保一暗系核爆队',
    archetypeTag: '帕鲁体系 · 极致单核',
    summaryZh: '最纯粹的「四保一」帕鲁爆发体系：彻底放弃玩家输出，4 只队友全部用来把 150 攻 + 2.5 倍「噩梦绽放」的贝菈露洁推向伤害上限（啼卡尔 +30% 暗攻、极道蛙 +40% 暗克制、织夜鹿 +80% 帕鲁攻、波鲁杰克斯 +150% 攻防）。',
    rotationZh: '玩家只负责远程高频点射维持波鲁杰克斯 30 层与躲技能 → 贝菈露洁全程驻场打「噩梦绽放」→ 依靠不死之身窃血稳稳抵消织夜鹿的持续扣血副作用。',
    caveatZh: '四名辅助位均不抢站场时间，词条全带纯防御/抗性/护玩家不暴毙；若目标弱点非暗属性且你能稳定挂黑暗异常，可将极道蛙换成「盗影鸦」（对黑暗状态目标 +65% 易伤）。',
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
    id: 'pal_dual_centaur',
    track: 'pal',
    trackLabel: '帕鲁体系',
    shortLabel: '暗圣双骑队',
    title: '暗圣双骑 · 纯帕鲁齐射队',
    archetypeTag: '帕鲁体系 · 双骑联动',
    summaryZh: '完全剔除玩家向输出拐（不混墨罗娜），全队纯围绕混沌骑士 + 圣光骑士双向召唤齐射构建：织夜鹿 +80% 帕鲁攻、啼卡尔 +30% 暗攻、波鲁杰克斯 30 层 +150% 攻防，把双骑联手爆发推到极致。',
    rotationZh: '玩家轻点射保持波鲁杰克斯 30 层 → 骑混沌骑士放「双枪一闪」召圣光骑士齐射 → 秒切圣光骑士放「闪枪冲锋」召混沌骑士再齐射，三段跳规避大招。',
    caveatZh: '两位主骑务必携带「不死之身」吸血稳扛织夜鹿持续扣血；若更偏爱圣光骑士无属性爆发，可将啼卡尔替换为「米露菲」或「姬小兔」（无属性帕鲁攻 +30%）。',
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
    summaryZh: '专门针对 1.0/1.1 世界树高危环境的探索配置，放弃极限输出换取零烦恼开图：夜蔓爵免毒气、暮尘蛾免爆炸孢子，默世鹿无敌护盾 + 三段跳，空涡龙与天擒鸟补齐空地立体机动。',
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
