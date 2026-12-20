export type SkillMetaTier = 't0_fruit' | 't1_fruit' | 'genetic_only' | 'trap';

export interface ActiveSkillMeta {
  id: string;
  tier: SkillMetaTier;
  badgeZh: string;
  verdictZh: string;
}

/**
 * 1.0 / 1.1 主动技能实战口碑与技能果实避坑元数据。
 * - 区分「高效率脱手/多段技能果实」与「面板 DPS 虚高但僵直/自爆/易空的陷阱技能」。
 * - 所有 id 均对照 public/data/game/game_data.json 严格核验，且由单元测试锁定「毕业配队绝不包含 trap 技能」。
 */
export const ACTIVE_SKILL_META: ActiveSkillMeta[] = [
  // ==================== T0 通用必刷技能果实（不限原生表，吃果实即可） ====================
  {
    id: 'HolyBlast',
    tier: 't0_fruit',
    badgeZh: 'T0 果实',
    verdictZh: '版本通用核爆：脚下大范围多段光柱，打巨型/团本 Boss 命中极稳、爆发严重超标。',
  },
  {
    id: 'FlameFunnel',
    tier: 't0_fruit',
    badgeZh: 'T0 果实',
    verdictZh: '顶级脱手神技：出手极快，切宠/收球后火球仍持续追踪输出并高效叠点燃。',
  },
  {
    id: 'AirBlade',
    tier: 't0_fruit',
    badgeZh: 'T0 果实',
    verdictZh: '8 秒超短 CD 万金油：瞬发扇形气刃，无缝填补大招真空期、杜绝 AI 发呆。',
  },
  {
    id: 'IceAge',
    tier: 't0_fruit',
    badgeZh: 'T0 果实',
    verdictZh: '冰系大范围穿刺核爆：与光击阵同模板高覆盖多段，打龙系/巨型 Boss 必备。',
  },
  {
    id: 'Psychokinesis',
    tier: 't0_fruit',
    badgeZh: 'T0 果实',
    verdictZh: '暗系 P700 果实天花板：强力追踪控场加高额摔砸爆发，免去暗系站桩光束陷阱。',
  },

  // ==================== T1 强力属性对位技能果实 ====================
  {
    id: 'DarkLegion',
    tier: 't1_fruit',
    badgeZh: 'T1 果实',
    verdictZh: '多段追踪暗球弹幕，实战命中率远高于直线蓄力暗黑雷射。',
  },
  {
    id: 'WallSplash',
    tier: 't1_fruit',
    badgeZh: 'T1 果实',
    verdictZh: '水系 16s 中短 CD 间隙潮，多段判定打大火系目标手感极佳。',
  },
  {
    id: 'SeaGush',
    tier: 't1_fruit',
    badgeZh: 'T1 果实',
    verdictZh: '脚下连续喷出巨型水柱，打大型火系 Boss 稳定吃满多段克制。',
  },
  {
    id: 'BeamSlicer',
    tier: 't1_fruit',
    badgeZh: 'T1 果实',
    verdictZh: '龙系 16s 中 CD 扫射后延迟二段爆，循环丝滑且不长期锁死硬直。',
  },
  {
    id: 'RangeThunder',
    tier: 't1_fruit',
    badgeZh: 'T1 果实',
    verdictZh: '八向瞬发雷击，比站桩蓄力的闪电伏特安全得多、清杂与打大型目标兼顾。',
  },
  {
    id: 'RockBeat',
    tier: 't1_fruit',
    badgeZh: 'T1 果实',
    verdictZh: '地系脚下多段震岩，对多动目标命中稳定性明显优于直线技能。',
  },
  {
    id: 'RipTide',
    tier: 't1_fruit',
    badgeZh: 'T1 果实',
    verdictZh: '水系向中心汇聚爆炸，中大型目标覆盖面优秀、适合配合浸湿增伤。',
  },
  {
    id: 'CrossWind',
    tier: 't1_fruit',
    badgeZh: 'T1 果实',
    verdictZh: '草系 24s 目标点十字风切，出手快、不易打空。',
  },
  {
    id: 'WindBurst',
    tier: 't1_fruit',
    badgeZh: 'T1 果实',
    verdictZh: '草系 P600 范围高爆，打地系克制 Boss 稳定可靠。',
  },
  {
    id: 'FireBall',
    tier: 't1_fruit',
    badgeZh: 'T1 果实',
    verdictZh: '高伤大范围火爆，打慢速/巨型目标尚可；若 Boss 高机动建议优先换流火。',
  },

  // ==================== 无果实 · 仅能自带或配种遗传 ====================
  {
    id: 'CommetRain',
    tier: 'genetic_only',
    badgeZh: '遗传限定',
    verdictZh: '无对应技能果实，只能靠物种自带或配种遗传；大范围龙系陨石雨极强。',
  },
  {
    id: 'DoubleIcicleThrow',
    tier: 'genetic_only',
    badgeZh: '遗传限定',
    verdictZh: '无对应技能果实，冰系高威力双段追踪，靠唤冬兽/唤夜兽等自带或遗传。',
  },
  {
    id: 'Railbolt',
    tier: 'genetic_only',
    badgeZh: '遗传限定',
    verdictZh: '无对应技能果实，雷系高伤齐射，只能通过物种自带或配种遗传获取。',
  },

  // ==================== 常见陷阱技能（面板 DPS 虚高，实战慎带） ====================
  {
    id: 'SelfExplosion',
    tier: 'trap',
    badgeZh: '陷阱·自爆',
    verdictZh: '面板 P1200 看似炸裂，实则释放后直接濒死离场，高难战斗严禁给主力携带。',
  },
  {
    id: 'HyperBeam',
    tier: 'trap',
    badgeZh: '陷阱·僵直',
    verdictZh: '面板 DPS 22.5 虚高：超长蓄力站桩僵直，打位移 Boss 极易打空且原地吃满红圈。',
  },
  {
    id: 'SolarBeam',
    tier: 'trap',
    badgeZh: '陷阱·僵直',
    verdictZh: '同样是超长前摇直线光束，高难本容错极差；建议换成翠耀罡风或十字风切。',
  },
  {
    id: 'DarkLaser',
    tier: 'trap',
    badgeZh: '陷阱·僵直',
    verdictZh: '直线蓄力易扫空气并长时间罚站；暗系优先用念动引力 / 黑暗之拥替代。',
  },
  {
    id: 'HydroPump',
    tier: 'trap',
    badgeZh: '陷阱·僵直',
    verdictZh: '横扫水炮前摇僵直偏长，实战常被潮涌迸发 / 间隙潮完爆。',
  },
  {
    id: 'Thunderbolt',
    tier: 'trap',
    badgeZh: '陷阱·僵直',
    verdictZh: '蓄力罚站明显，建议改用雷动八方或瞬发中低 CD 雷系果实。',
  },
  {
    id: 'Inferno',
    tier: 'trap',
    badgeZh: '陷阱·延迟',
    verdictZh: '地面引爆延迟较长，高机动 Boss 容易走出伤害圈；火系实战首选脱手流火。',
  },
];

export const ACTIVE_SKILL_META_MAP = new Map<string, ActiveSkillMeta>(
  ACTIVE_SKILL_META.map((m) => [m.id, m])
);

export const RECOMMENDED_FRUIT_LIST = ACTIVE_SKILL_META.filter(
  (m) => m.tier === 't0_fruit' || m.tier === 't1_fruit'
);

export const TRAP_SKILL_LIST = ACTIVE_SKILL_META.filter((m) => m.tier === 'trap');
