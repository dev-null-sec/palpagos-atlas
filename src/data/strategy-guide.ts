import type { PalElementType } from '@/contracts/game-data';

export type GuideChapterId = 'progression' | 'combat' | 'breeding' | 'base' | 'roster';

export interface GuideStageMilestone {
  id: string;
  stageLabel: string;
  levelRange: string;
  minLv: number;
  maxLv: number;
  titleZh: string;
  summaryZh: string;
  goalsZh: string[];
  keyPals: Array<{ speciesId: string; roleZh: string }>;
  pitfallZh: string;
}

export interface ElementCounterRule {
  attacker: PalElementType;
  strongAgainst: PalElementType[];
  noteZh: string;
}

export interface GuideRosterGroup {
  id: string;
  titleZh: string;
  subtitleZh: string;
  items: Array<{
    speciesId: string;
    tagZh: string;
    whyZh: string;
    action: 'codex' | 'breed' | 'teams';
    presetId?: string;
  }>;
}

export const GUIDE_CHAPTERS: Array<{ id: GuideChapterId; label: string; shortDesc: string }> = [
  { id: 'progression', label: '阶段发育路线', shortDesc: 'Lv.1 → 世界树 80 级分期目标' },
  { id: 'combat', label: '战斗与伤害逻辑', shortDesc: '属性克制、人形/帕鲁体系与果实取舍' },
  { id: 'breeding', label: '配种与手术台基因', shortDesc: '公式、手术台省蛋糕、突变与浓缩顺序' },
  { id: 'base', label: '据点打工与满书', shortDesc: '暗系夜行满书逻辑与应用书 5 大刷法' },
  { id: 'roster', label: '全阶段帕鲁推荐', shortDesc: '开荒 / 坐骑 / 工具 / 终局核心一览' },
];

export const PROGRESSION_STAGES: GuideStageMilestone[] = [
  {
    id: 'stage_early',
    stageLabel: '阶段一',
    levelRange: 'Lv.1 – 25',
    minLv: 1,
    maxLv: 25,
    titleZh: '开荒筑基与 12 捕冲级',
    summaryZh: '前 25 级最快的升级方式不是硬刷高阶怪，而是「每种帕鲁抓满 12 只」吃巨额图鉴经验，同时搭起第一座自动金属矿据点。',
    goalsZh: [
      '抓满初始台地常见帕鲁 12 捕，快速解锁据点终端与第 2 座分基地（专门建在密集金属矿点）。',
      '解锁飞行过渡坐骑（疾风隼 / 烽歌龙）与高速地面二段跳坐骑（云海鹿），把主岛关键传送点先开一圈。',
      '顺路多捡翠叶鼠雕像，在力量雕像优先拉高捕获力，为中后期抓高阶帕鲁打基础。',
    ],
    keyPals: [
      { speciesId: 'PinkCat', roleZh: '开荒手工/搬运 + 负重上限' },
      { speciesId: 'Boar', roleZh: '骑乘冲锋手挖初期金属矿' },
      { speciesId: 'WeaselDragon', roleZh: '初期神宠·骑乘冰转抗火' },
      { speciesId: 'HawkBird', roleZh: '首只轻便飞行坐骑' },
      { speciesId: 'FengyunDeeper', roleZh: '二段跳地下城/平地神骑' },
    ],
    pitfallZh: '千万别在 30 级前给过渡宠花蛋糕洗 4 词条！前期产奶/产蛋慢，蛋糕应该全部留到解锁配种中期主力之后。',
  },
  {
    id: 'stage_mid',
    stageLabel: '阶段二',
    levelRange: 'Lv.26 – 45',
    minLv: 26,
    maxLv: 45,
    titleZh: '工业成型、阿努比斯量产与帕鲁手术台',
    summaryZh: '这一阶段核心是打通精炼金属/聚合物/蛋糕生产线，并在 Lv.38 立刻建造「帕鲁手术台」，彻底摆脱纯靠运气刷词条的痛苦。',
    goalsZh: [
      '通过常规配种合成首批「阿努比斯」「覆海龙」「腾炎龙」「荷鲁斯」，迅速拉高据点手工/浇水/生火/搬运产能。',
      'Lv.38 立刻建好「帕鲁手术台」，顺手清小型聚落悬赏官（换工匠精神/顽强肉体/脑筋芯片）与帕鲁竞技场（换沉着冷静/运动健将/无限精力芯片）。',
      '建好据点「技能果实农园」，开始往里种无系/火系/冰系普通果实，赌第 3 槽突变出 T0 果实「光击阵 / 流火 / 冰极冻域」。',
    ],
    keyPals: [
      { speciesId: 'Anubis', roleZh: '中期手工/搬运绝对核心' },
      { speciesId: 'Umihebi', roleZh: '中期浇水主力' },
      { speciesId: 'Umihebi_Fire', roleZh: '中期生火烧炉主力' },
      { speciesId: 'DrillGame', roleZh: '采矿过渡主力' },
      { speciesId: 'Cowpal', roleZh: '蛋糕产奶基石（尽早高星）' },
    ],
    pitfallZh: '配种洗词条前先看一眼手术台能打哪些——工匠精神、社畜、沉着冷静、运动健将全能手术台直打，别把它们和稀有虹词混在一起硬配 4 词条。',
  },
  {
    id: 'stage_late',
    stageLabel: '阶段三',
    levelRange: 'Lv.46 – 65',
    minLv: 46,
    maxLv: 65,
    titleZh: '樱岛 / 天坠工业化、应用技能书与首套毕业队',
    summaryZh: '进入原油、六棱晶与铬铁时代：开始刷应用技能书把据点升级成「全暗系夜行满书阵容」，同时选定一条主力战斗体系攻坚高塔与团本。',
    goalsZh: [
      '在外海/樱岛/天坠建好采油机 + 大型发电机 + 蓄电池，保证塑钢与六棱晶稳定产出；抓空涡龙替代低速空骑。',
      '围绕「天坠补给箱 + 外海磁力打捞（海皇鲸 + 海月灵）+ 派系藏宝图 + 鉴赏家 NPC」收集应用技能书，逐步换装暗系夜行打工队。',
      '在「人形帕鲁（墨罗娜双鲨）」或「帕鲁体系（丹烽火队 / 霄龙队）」中先做精一套 4★ 成型队，开始打贝菈露洁、殁殃、杰诺多兰石板团本并准备 15 只据点团本军团。',
    ],
    keyPals: [
      { speciesId: 'JetDragon', roleZh: '全图最快空骑·跨代传说源' },
      { speciesId: 'PoseidonOrca', roleZh: '极速水骑·外海打捞技能书' },
      { speciesId: 'MonochromeQueen', roleZh: '暗系手工8 + 人形体系+80%核心' },
      { speciesId: 'WingGolem_Fire', roleZh: '最省心单刷帕鲁主C（自拐+210%）' },
      { speciesId: 'BlackMetalDragon', roleZh: '暗系采矿7·兼骑乘破矿' },
    ],
    pitfallZh: '不要把「人形帕鲁」和「帕鲁体系」混着组！人形队全员带突袭/装填/铁壁服务玩家开枪；帕鲁队彻底放弃玩家输出，全员防暴毙拐主 C。',
  },
  {
    id: 'stage_endgame',
    stageLabel: '阶段四',
    levelRange: 'Lv.65 – 80',
    minLv: 65,
    maxLv: 80,
    titleZh: '世界树虹词、基因突变、觉醒与「霸」首领终局',
    summaryZh: '踏入 1.0/1.1 世界树终局：获取世界树七大虹词与突变词条，配合满配 T0 果实与奥沧鲸石板炮台，挑战最高难度「霸」首领。',
    goalsZh: [
      '推进世界树主线解锁区域，收集「双刃圣剑 / 恶魔之手 / 次元跳跃 / 破坏神」等世界树虹词（兼防树矿接近消失）与「不死之身 / 特殊体质」突变词条。',
      '刷齐 T0 技能果实（光击阵、流火、冰极冻域、念动引力、真空刃）替换主力身上高僵直陷阱技能。',
      '完成主力 4★ 浓缩、高个体值（IV）与觉醒突破；基地常驻培养 1 只毕业「奥沧鲸」担任石板团本防空炮台。',
    ],
    keyPals: [
      { speciesId: 'WorldTreeDragon', roleZh: '200三维面板天花板主C' },
      { speciesId: 'KingWhale', roleZh: '石板团本常驻基地防空炮台' },
      { speciesId: 'LegendDeer', roleZh: '无敌盾+三段跳世界树跑图神骑' },
      { speciesId: 'BlueSkyDragon', roleZh: '多龙体系主C·可跨配' },
      { speciesId: 'NightLady_Dark', roleZh: '四保一暗核爆 / 团本王牌' },
    ],
    pitfallZh: '世界树虹词无法通过八云犬转移，必须靠世界树野生捕捉、拾取野生蛋或古代遗物回收一次性植入体拿到首只种宠后再配种遗传。',
  },
];

export const ELEMENT_COUNTER_RULES: ElementCounterRule[] = [
  { attacker: 'Fire', strongAgainst: ['Leaf', 'Ice'], noteZh: '火克草与冰（唯一双克制属性）；点燃目标可叠草系/腾炎龙增伤。' },
  { attacker: 'Water', strongAgainst: ['Fire'], noteZh: '水克火；浸湿异常会大幅放大后续雷属性伤害。' },
  { attacker: 'Electricity', strongAgainst: ['Water'], noteZh: '雷克水；打【霸】奥沧鲸与水系头目首选，配合浸湿爆发极高。' },
  { attacker: 'Earth', strongAgainst: ['Electricity'], noteZh: '地克雷；打【极】殁殃二阶段雷形态与波鲁杰克斯极有效。' },
  { attacker: 'Leaf', strongAgainst: ['Earth'], noteZh: '草克地；缠绕异常可触发暮尘蛾等引爆联动。' },
  { attacker: 'Ice', strongAgainst: ['Dragon'], noteZh: '冰克龙；打空涡龙、杰诺多兰与世界树巨龙的顶级克制属性。' },
  { attacker: 'Dragon', strongAgainst: ['Dark'], noteZh: '龙克暗；打贝菈露洁一阶段、唤夜兽与暗系塔主核心输出。' },
  { attacker: 'Dark', strongAgainst: ['Normal'], noteZh: '暗克无；打圣光骑士、世界树无属性野怪及常规无属 Boss 首选。' },
  { attacker: 'Normal', strongAgainst: [], noteZh: '无属性不克制任何属性，但无属 T0 果实「光击阵 / 真空刃」凭倍率与判定仍泛用极强。' },
];

export const GUIDE_ROSTER_GROUPS: GuideRosterGroup[] = [
  {
    id: 'early_value',
    titleZh: '一、开荒与中期高性价比神宠',
    subtitleZh: '获取门槛低、功能覆盖广，陪你顺滑过渡到工业化与高塔攻坚',
    items: [
      { speciesId: 'WeaselDragon', tagZh: '前期骑战', whyZh: '初期野外头目好抓，骑乘玩家攻击转冰属性且造型手感极佳。', action: 'codex' },
      { speciesId: 'FengyunDeeper', tagZh: '平地神骑', whyZh: '小体型不卡地下城门洞，自带二段跳与高速冲刺，跑图过渡第一选择。', action: 'codex' },
      { speciesId: 'Anubis', tagZh: '中期手工王', whyZh: '配方极多极易提前合出，兼具高手工、采矿与搬运，中期建家核心。', action: 'codex' },
      { speciesId: 'Eagle', tagZh: '滑翔射击', whyZh: '高机动滑翔且右手可边滑翔边开枪，走位拉扯打高难 Boss 手感一流。', action: 'codex' },
    ],
  },
  {
    id: 'mounts_endgame',
    titleZh: '二、海陆空毕业跑图坐骑（值得洗 4 移速/耐力词条）',
    subtitleZh: '带上「次元跳跃」兼防世界树树/矿靠近消失，三栖切换无死角',
    items: [
      { speciesId: 'JetDragon', tagZh: '空骑顶点', whyZh: '全图飞行速度天花板，次元跳跃+神速+传说+永动机跨图秒达。', action: 'breed', presetId: 'mount_jet_dragon' },
      { speciesId: 'LegendDeer', tagZh: '护盾地骑', whyZh: '无敌护盾抵挡一切攻击 + 3 段跳，地下城与世界树探图容错拉满。', action: 'breed', presetId: 'mount_legend_deer' },
      { speciesId: 'PoseidonOrca', tagZh: '极速水骑', whyZh: '外海油田与深海磁力打捞刷应用技能书的专属水骑。', action: 'breed', presetId: 'mount_poseidon_orca' },
    ],
  },
  {
    id: 'farming_tools',
    titleZh: '三、刷材爆率与实用工具（抓满 4★ 浓缩即可，无需洗 4 词条）',
    subtitleZh: '只吃伙伴技倍率，把蛋糕省给战斗主 C 与夜行打工队',
    items: [
      { speciesId: 'CatMage', tagZh: '无属+80%·省球', whyZh: '击倒无属性掉落 +80% 且扔球 50% 不消耗，搭狱阎王双叠 +160%。', action: 'codex' },
      { speciesId: 'GrimGirl', tagZh: '解体+200%', whyZh: '切肉刀解体帕鲁掉落翻倍，清理配种狗粮刷核心素材必带。', action: 'codex' },
      { speciesId: 'JellyfishGhost', tagZh: '打捞+95%', whyZh: '配合海皇鲸跑外海黑金漂浮物，显著拉高应用技能书出货率。', action: 'codex' },
      { speciesId: 'MimicDog', tagZh: '免钥匙开箱', whyZh: '单只即用免浓缩！跑藏宝图与扫锁箱直接省掉造钥匙的麻烦。', action: 'codex' },
    ],
  },
  {
    id: 'combat_cores',
    titleZh: '四、1.1 终局两大战斗体系核心代表',
    subtitleZh: '先选定一条体系集中资源做满 4★，再往另一条扩展',
    items: [
      { speciesId: 'MonochromeQueen', tagZh: '人形核心+80%', whyZh: '配蓝小鲨 + 红小鲨凑 +120% 玩家攻击底座，人形射击队绝对发动机。', action: 'teams' },
      { speciesId: 'WingGolem_Fire', tagZh: '最省心帕鲁C', whyZh: '铁血模式自拐 +210% 攻防配不死之身吸血，单刷高塔与团本最稳。', action: 'teams' },
      { speciesId: 'BlueSkyDragon', tagZh: '龙队主C', whyZh: '按队内龙系数量叠攻，搭灵曦龙轮换兼顾清场与巨型 Boss 爆发。', action: 'teams' },
      { speciesId: 'KingWhale', tagZh: '石板防空炮台', whyZh: '常驻基地空中远程轰炸入侵据点的石板 Boss，团本最强据点外援。', action: 'breed', presetId: 'support_king_whale_turret' },
    ],
  },
];
