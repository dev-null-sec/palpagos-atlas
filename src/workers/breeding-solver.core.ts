import type { PalSpecies, UniqueBreedingCombo } from '../contracts/game-data';
import type { ParsedPalInstance } from '../contracts/save-schema';
import type {
  BreedingRoutePlan,
  BreedingSolveRequest,
  BreedingSolveResult,
  BreedingStepNode,
} from '../contracts/workers';

/** 单次求解默认硬预算：800 ms 或 50,000 扩展节点（防 3~4 代状态爆炸卡死浏览器）。 */
export const DEFAULT_TIME_BUDGET_MS = 800;
export const DEFAULT_NODE_BUDGET = 50_000;
export const HARD_MAX_GENERATIONS = 4;

/** 占位头目/召唤物在静态表中的哨兵配种值阈值，不得参与常规平均 CombiRank 公式。 */
const SENTINEL_COMBI_RANK_THRESHOLD = 9000;

/**
 * 常用 1.0/1.1 帕鲁配种词条中文名轻量兜底表（覆盖全部彩虹/金色帕鲁词条与高频工作词条）。
 * 避免 Worker 直接导入 public/data/game/game_data.json 导致体积暴涨；调用方亦可通过 budget.passiveLabels 传入完整表覆盖。
 */
const PAL_PASSIVE_NAME_ZH_FALLBACK: Readonly<Record<string, string>> = {
  AutoHPRegeneRate_Passive: '疗愈教练',
  CoolTimeReduction_Up_1: '沉着冷静',
  CoolTimeReduction_Up_2: '急性子',
  CraftSpeed_up1: '认真',
  CraftSpeed_up2: '工匠精神',
  CraftSpeed_up3: '卓绝技艺',
  Deffence_up1: '坚硬皮肤',
  Deffence_up2: '顽强肉体',
  Deffence_up2_2: '重量级',
  Deffence_up3: '金刚之躯',
  ElementBoost_Aqua_2_PAL: '海皇',
  ElementBoost_Dark_2_PAL: '冥王',
  ElementBoost_Dragon_2_PAL: '神龙',
  ElementBoost_Earth_2_PAL: '岩帝',
  ElementBoost_Fire_2_PAL: '炎帝',
  ElementBoost_Ice_2_PAL: '冰帝',
  ElementBoost_Leaf_2_PAL: '精灵王',
  ElementBoost_Normal_2_PAL: '圣天',
  ElementBoost_Thunder_2_PAL: '雷帝',
  ElementResist_Aqua_2: '减轻水属性伤害Lv2',
  ElementResist_Aqua_3: '减轻水属性伤害Lv3',
  ElementResist_Aqua_4: '减轻水属性伤害Lv4',
  ElementResist_Dark_2: '减轻暗属性伤害Lv2',
  ElementResist_Dark_3: '减轻暗属性伤害Lv3',
  ElementResist_Dark_4: '减轻暗属性伤害Lv4',
  ElementResist_Dragon_2: '减轻龙属性伤害Lv2',
  ElementResist_Dragon_3: '减轻龙属性伤害Lv3',
  ElementResist_Dragon_4: '减轻龙属性伤害Lv4',
  ElementResist_Earth_2: '减轻地属性伤害Lv2',
  ElementResist_Earth_3: '减轻地属性伤害Lv3',
  ElementResist_Earth_4: '减轻地属性伤害Lv4',
  ElementResist_Fire_2: '减轻火属性伤害Lv2',
  ElementResist_Fire_3: '减轻火属性伤害Lv3',
  ElementResist_Fire_4: '减轻火属性伤害Lv4',
  ElementResist_Ice_2: '减轻冰属性伤害Lv2',
  ElementResist_Ice_3: '减轻冰属性伤害Lv3',
  ElementResist_Ice_4: '减轻冰属性伤害Lv4',
  ElementResist_Leaf_2: '减轻草属性伤害Lv2',
  ElementResist_Leaf_3: '减轻草属性伤害Lv3',
  ElementResist_Leaf_4: '减轻草属性伤害Lv4',
  ElementResist_Normal_2: '减轻无属性伤害Lv2',
  ElementResist_Normal_3: '减轻无属性伤害Lv3',
  ElementResist_Normal_4: '减轻无属性伤害Lv4',
  ElementResist_Thunder_2: '减轻雷属性伤害Lv2',
  ElementResist_Thunder_3: '减轻雷属性伤害Lv3',
  ElementResist_Thunder_4: '减轻雷属性伤害Lv4',
  EternalFlame: '永炎',
  GYM_NAME_Desert: '帕洛斯群岛自卫队干部',
  GYM_NAME_Forest: '帕鲁保护团体-创始人',
  GYM_NAME_Meadow: '雷恩盗猎团的干部',
  GYM_NAME_Sakurajima: '月花众的首领',
  GYM_NAME_Snow: '帕鲁基因研究部队-队长',
  GYM_NAME_Viking: '天坠之民 首领',
  GYM_NAME_Volcano: '永炎同心会-灵魂领袖',
  Invader: '侵略者',
  Legend: '传说',
  MaxInventoryWeight_up3: '提升负重上限Lv3',
  MiniNushi: '大猎物',
  MoveSpeed_up_1: '灵活',
  MoveSpeed_up_2: '运动健将',
  MoveSpeed_up_3: '神速',
  MutationPal_Babysitter: '育婴师',
  MutationPal_ExplosionResist: '重装甲',
  MutationPal_Immortal: '不死之身',
  MutationPal_Mutant: '特殊体质',
  Nocturnal: '不眠',
  Noukin: '脑筋',
  Nushi: '湖之主',
  OctaviaArmorVampire: '血液燃料',
  PAL_ALLAttack_up1: '勇敢',
  PAL_ALLAttack_up2: '凶猛',
  PAL_ALLAttack_up3: '鬼神',
  PAL_CorporateSlave: '社畜',
  PAL_FullStomach_Down_2: '节食大师',
  PAL_FullStomach_Down_3: '极限绝食',
  PAL_Sanity_Down_2: '工作狂',
  PAL_Sanity_Down_3: '明镜止水',
  PlayerSP_DecreaseRate_Passive: '防过劳帮手',
  Rare: '稀有',
  ReloadSpeedUp_Passive: '装填大师',
  RideJumpCount_Increase1: '身轻如燕',
  RideJumpCount_Increase2: '凌空微步',
  SalePrice_Up_1: '高贵',
  Salvation: '救世主',
  SelfDeathAddItemDrop_up_2: '奉献精神',
  SelfDeathAddItemDrop_up_3: '慷慨就义',
  Stamina_Up_1: '无限精力',
  Stamina_Up_3: '永动机',
  StonDrop_Boost_3: '提升采矿量Lv3',
  StonDrop_Boost_4: '提升采矿量Lv4',
  StonDrop_Boost_5: '提升采矿量Lv5',
  StonWoodDrop_Boost: '挖掘/采伐量增加',
  SwimSpeed_up_2: '游泳健将',
  SwimSpeed_up_3: '破浪王者',
  TemperatureResist_Cold2: '耐寒Lv2',
  TemperatureResist_Cold3: '耐寒Lv3',
  TemperatureResist_Heat2: '耐暑Lv2',
  TemperatureResist_Heat2Cold2: '耐暑Lv2 / 耐寒Lv2',
  TemperatureResist_Heat3: '耐暑Lv3',
  TemperatureResist_Heat3Cold3: '耐暑Lv3 / 耐寒Lv3',
  TrainerATK_UP_1: '突袭指挥官',
  TrainerDEF_UP_1: '铁壁军师',
  TrainerLogging_up1: '采伐领袖',
  TrainerMining_up1: '矿山首领',
  TrainerWorkSpeed_UP_1: '啦啦队',
  Vampire: '吸血鬼',
  Witch: '魔女',
  WoodDrop_Boost_3: '提升伐木量Lv3',
  WoodDrop_Boost_4: '提升伐木量Lv4',
  WoodDrop_Boost_5: '提升伐木量Lv5',
  WorkSuitabilityAddRank_MonsterFarm_1: '牧场之子',
  WorkSuitabilityAddRank_MonsterFarm_2: '牧场之主',
  WorldTree_ATK: '双刃圣剑',
  WorldTree_ATK_DEF: '破坏神',
  WorldTree_CraftSpeed: '恶魔之手',
  WorldTree_DEF: '守护圣盾',
  WorldTree_FullStomach: '神树苗床',
  WorldTree_MoveSpeed: '次元跳跃',
  WorldTree_Sanity: '仙人',
  WorldTreeDragon: '恒稳态',
};

export interface BreedingSolveBudgetOptions {
  timeBudgetMs?: number;
  nodeBudget?: number;
  maxRoutes?: number;
  /** 可选词条 ID -> 展示名称映射（优先于内置中文兜底表，供缺失词条提示使用） */
  passiveLabels?: Readonly<Record<string, string>>;
  /** 可选目标遗传主动技能的展示名称 */
  activeSkillLabel?: string;
}

interface ReverseEdge {
  parentAIdx: number;
  parentBIdx: number;
  uniqueComboId?: string;
  requiredParentAGender?: 'Male' | 'Female';
  requiredParentBGender?: 'Male' | 'Female';
}

interface GenderSpecificComboOutcome {
  parentAIdx: number;
  parentBIdx: number;
  parentAGender?: 'Male' | 'Female';
  parentBGender?: 'Male' | 'Female';
  childIdx: number;
  comboId: string;
}

interface BreedingGraphIndex {
  cacheKey: string;
  speciesList: PalSpecies[];
  idToIdx: Map<string, number>;
  lowerIdToIdx: Map<string, number>;
  /** 扁平化 N*N 前向矩阵：forwardChild[a * n + b] = childIdx（-1 表示不可配种） */
  forwardChild: Int16Array;
  /** 特殊固定配方键 `${minIdx}:${maxIdx}` -> combo id */
  uniqueComboKeyMap: Map<string, string>;
  /** 少数性别限定特殊固定配方（如 暗巫猫×火绒狐 依公母产出幽巫狐或炽巫猫） */
  genderSpecificCombos: Map<string, GenderSpecificComboOutcome[]>;
  /** 反向物种图：reverseEdges[childIdx] = 所有能生出 childIdx 的合法无序亲代对 */
  reverseEdges: ReverseEdge[][];
}

let cachedGraphIndex: BreedingGraphIndex | null = null;

function pairKey(a: number, b: number): string {
  return a <= b ? `${a}:${b}` : `${b}:${a}`;
}

function fnv1aHashStr(hash: number, str: string): number {
  let h = hash;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= 0xff;
  return Math.imul(h, 0x01000193);
}

function buildGraphCacheKey(
  speciesList: PalSpecies[],
  uniqueCombos: UniqueBreedingCombo[]
): string {
  let h1 = 0x811c9dc5;
  for (const s of speciesList) {
    h1 = fnv1aHashStr(
      h1,
      `${s.id}|${s.combiRank}|${s.allowRegularBreeding ? 1 : 0}|${s.combiDuplicatePriority ?? ''}|${s.indexOrder}`
    );
  }
  let h2 = 0x811c9dc5;
  for (const u of uniqueCombos) {
    h2 = fnv1aHashStr(
      h2,
      `${u.id}|${u.parentA}|${u.parentB}|${u.child}|${u.parentAGender ?? ''}|${u.parentBGender ?? ''}`
    );
  }
  return `${speciesList.length}:${(h1 >>> 0).toString(16)}|${uniqueCombos.length}:${(h2 >>> 0).toString(16)}`;
}

function isRegularResultSpecies(s: PalSpecies): boolean {
  return s.allowRegularBreeding && s.combiRank > 0 && s.combiRank < SENTINEL_COMBI_RANK_THRESHOLD;
}

function canParticipateInRegularParentPair(s: PalSpecies): boolean {
  return s.combiRank > 0 && s.combiRank < SENTINEL_COMBI_RANK_THRESHOLD;
}

/**
 * UE5 实机 CombiRank 平局裁决规则（逆向对齐 1.0/1.1 原版）：
 * 等距平局时优先取 CombiDuplicatePriority 较大者；若缺少该字段则回退 indexOrder 较小者。
 */
export function isBetterBreedingTie(cand: PalSpecies, best: PalSpecies): boolean {
  const cp = cand.combiDuplicatePriority;
  const bp = best.combiDuplicatePriority;
  if (typeof cp === 'number' && typeof bp === 'number' && cp !== bp) {
    return cp > bp;
  }
  return cand.indexOrder < best.indexOrder;
}

/**
 * 确定性单步子代物种判定（严格对齐 Palworld 1.0/1.1 UE5 实机 2 步公式）：
 * 1. 特殊固定配种表（uniqueCombos）优先命中（所有可同种自交的神兽/特殊亚种均在此表中显式声明）；
 * 2. 常规 CombiRank 平均公式：targetRank = Math.floor((A + B + 1) / 2)，仅在 allowRegularBreeding 池取最近者，
 *    等距平局按 CombiDuplicatePriority 较大者打破（故不可配种的枯星龙/奥沧鲸/黄金皮皮鸡同种放入会自然落到最近常规种）。
 */
export function resolveChildSpeciesWithCombo(
  speciesA: PalSpecies,
  speciesB: PalSpecies,
  regularPool: PalSpecies[],
  uniquePairLookup: Map<string, { child: PalSpecies; comboId: string }>
): { child: PalSpecies; uniqueComboId?: string } | undefined {
  const exactCombo =
    uniquePairLookup.get(`${speciesA.id.toLowerCase()}|${speciesB.id.toLowerCase()}`) ??
    uniquePairLookup.get(`${speciesB.id.toLowerCase()}|${speciesA.id.toLowerCase()}`);
  if (exactCombo) {
    return { child: exactCombo.child, uniqueComboId: exactCombo.comboId };
  }

  if (!canParticipateInRegularParentPair(speciesA) || !canParticipateInRegularParentPair(speciesB)) {
    return undefined;
  }

  const targetRank = Math.floor((speciesA.combiRank + speciesB.combiRank + 1) / 2);
  let best: PalSpecies | undefined;
  let bestDiff = Infinity;
  for (let i = 0; i < regularPool.length; i++) {
    const s = regularPool[i];
    const diff = Math.abs(s.combiRank - targetRank);
    if (diff < bestDiff || (diff === bestDiff && (!best || isBetterBreedingTie(s, best)))) {
      bestDiff = diff;
      best = s;
    }
  }
  return best ? { child: best } : undefined;
}

function getOrBuildBreedingGraph(
  speciesList: PalSpecies[],
  uniqueCombos: UniqueBreedingCombo[]
): BreedingGraphIndex {
  const cacheKey = buildGraphCacheKey(speciesList, uniqueCombos);
  if (cachedGraphIndex && cachedGraphIndex.cacheKey === cacheKey) {
    return cachedGraphIndex;
  }

  const n = speciesList.length;
  const idToIdx = new Map<string, number>();
  const lowerIdToIdx = new Map<string, number>();
  const regularPool: PalSpecies[] = [];

  for (let i = 0; i < n; i++) {
    const sp = speciesList[i];
    idToIdx.set(sp.id, i);
    lowerIdToIdx.set(sp.id.toLowerCase(), i);
    if (isRegularResultSpecies(sp)) {
      regularPool.push(sp);
    }
  }
  // 预按 combiRank 升序、同值按 CombiDuplicatePriority 降序（回退 indexOrder 升序）排列
  regularPool.sort((a, b) => {
    if (a.combiRank !== b.combiRank) return a.combiRank - b.combiRank;
    return isBetterBreedingTie(a, b) ? -1 : 1;
  });

  const uniqueCombosByPair = new Map<string, GenderSpecificComboOutcome[]>();
  const uniqueComboKeyMap = new Map<string, string>();
  const genderSpecificCombos = new Map<string, GenderSpecificComboOutcome[]>();
  for (const combo of uniqueCombos) {
    const idxA = idToIdx.get(combo.parentA) ?? lowerIdToIdx.get(combo.parentA.toLowerCase());
    const idxB = idToIdx.get(combo.parentB) ?? lowerIdToIdx.get(combo.parentB.toLowerCase());
    const idxC = idToIdx.get(combo.child) ?? lowerIdToIdx.get(combo.child.toLowerCase());
    if (idxA === undefined || idxB === undefined || idxC === undefined) continue;
    const pKey = pairKey(idxA, idxB);
    const entry: GenderSpecificComboOutcome = {
      parentAIdx: idxA,
      parentBIdx: idxB,
      parentAGender: combo.parentAGender,
      parentBGender: combo.parentBGender,
      childIdx: idxC,
      comboId: combo.id,
    };
    const arr = uniqueCombosByPair.get(pKey);
    if (arr) arr.push(entry);
    else uniqueCombosByPair.set(pKey, [entry]);
    if (!uniqueComboKeyMap.has(pKey)) {
      uniqueComboKeyMap.set(pKey, combo.id);
    }
  }
  for (const [pKey, list] of uniqueCombosByPair.entries()) {
    if (list.length > 1 || list.some((x) => x.parentAGender || x.parentBGender)) {
      genderSpecificCombos.set(pKey, list);
    }
  }

  const forwardChild = new Int16Array(n * n);
  forwardChild.fill(-1);
  const reverseEdges: ReverseEdge[][] = Array.from({ length: n }, () => []);

  // 预计算常规有序索引用于二分查找，建全图仅需 ~2-4ms
  const regLen = regularPool.length;
  const regRanks = new Int32Array(regLen);
  const regIdx = new Int16Array(regLen);
  for (let i = 0; i < regLen; i++) {
    regRanks[i] = regularPool[i].combiRank;
    regIdx[i] = idToIdx.get(regularPool[i].id)!;
  }

  function findClosestRegularIdx(targetRank: number): number {
    if (regLen === 0) return -1;
    let lo = 0;
    let hi = regLen - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (regRanks[mid] < targetRank) lo = mid + 1;
      else hi = mid;
    }
    let bestPos = lo;
    let bestDiff = Math.abs(regRanks[lo] - targetRank);
    // 向左右扫描覆盖所有等距平局（combiRank 重复或左右对称距离相等）
    for (let k = lo - 1; k >= 0; k--) {
      const d = Math.abs(regRanks[k] - targetRank);
      if (d > bestDiff) break;
      if (d < bestDiff || (d === bestDiff && isBetterBreedingTie(regularPool[k], regularPool[bestPos]))) {
        bestDiff = d;
        bestPos = k;
      }
    }
    for (let k = lo + 1; k < regLen; k++) {
      const d = Math.abs(regRanks[k] - targetRank);
      if (d > bestDiff) break;
      if (d < bestDiff || (d === bestDiff && isBetterBreedingTie(regularPool[k], regularPool[bestPos]))) {
        bestDiff = d;
        bestPos = k;
      }
    }
    return regIdx[bestPos];
  }

  for (let a = 0; a < n; a++) {
    const spA = speciesList[a];
    const aCanReg = canParticipateInRegularParentPair(spA);
    for (let b = a; b < n; b++) {
      const spB = speciesList[b];
      const uKey = pairKey(a, b);
      const uniqueList = uniqueCombosByPair.get(uKey);
      if (uniqueList && uniqueList.length > 0) {
        // 前向矩阵写入首个结果；多性别分支由 genderSpecificCombos 完整表达，反向边写入全部合法结果
        forwardChild[a * n + b] = uniqueList[0].childIdx;
        forwardChild[b * n + a] = uniqueList[0].childIdx;
        for (const u of uniqueList) {
          reverseEdges[u.childIdx].push({
            parentAIdx: u.parentAIdx,
            parentBIdx: u.parentBIdx,
            uniqueComboId: u.comboId,
            requiredParentAGender: u.parentAGender,
            requiredParentBGender: u.parentBGender,
          });
        }
        continue;
      }

      let childIdx = -1;
      if (aCanReg && canParticipateInRegularParentPair(spB)) {
        const avgRank = Math.floor((spA.combiRank + spB.combiRank + 1) / 2);
        childIdx = findClosestRegularIdx(avgRank);
      }

      if (childIdx >= 0) {
        forwardChild[a * n + b] = childIdx;
        forwardChild[b * n + a] = childIdx;
        reverseEdges[childIdx].push({
          parentAIdx: a,
          parentBIdx: b,
        });
      }
    }
  }

  cachedGraphIndex = {
    cacheKey,
    speciesList,
    idToIdx,
    lowerIdToIdx,
    forwardChild,
    uniqueComboKeyMap,
    genderSpecificCombos,
    reverseEdges,
  };
  return cachedGraphIndex;
}

/** 组合数 C(n, k)（n <= 8 极小整数）。 */
function comb(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  if (k === 0 || k === n) return 1;
  let num = 1;
  let den = 1;
  const r = Math.min(k, n - k);
  for (let i = 1; i <= r; i++) {
    num *= n - r + i;
    den *= i;
  }
  return num / den;
}

/**
 * 依据 docs/GAME_RULES.md 二.3 经验分布计算单步遗传概率与预估蛋糕数：
 * 4词条 10% / 3词条 20% / 2词条 30% / 1词条 40%。
 * 父母额外杂词条会扩大并集 U 从而真实稀释命中率。
 */
export function estimateStepInheritance(
  desiredTargetCount: number,
  unionPoolSize: number,
  needsSpecificGender: boolean
): { probability: number; cakes: number } {
  const k = Math.min(4, Math.max(0, desiredTargetCount));
  if (k === 0) {
    const prob = needsSpecificGender ? 0.5 : 1.0;
    return { probability: prob, cakes: needsSpecificGender ? 2 : 1 };
  }
  const u = Math.max(k, unionPoolSize);
  // P(子代继承 n 个父母词条)（若父母总词条不足 n 个，最多继承 u 个）
  const dist: Array<[number, number]> = [
    [4, 0.1],
    [3, 0.2],
    [2, 0.3],
    [1, 0.4],
  ];
  let prob = 0;
  for (const [drawN, weight] of dist) {
    const actualN = Math.min(drawN, u);
    if (actualN < k) continue;
    const totalWays = comb(u, actualN);
    if (totalWays > 0) {
      prob += weight * (comb(u - k, actualN - k) / totalWays);
    }
  }
  // 极罕见边界兜底（保持数值稳定，允许必出概率 1.0 不被强压至 0.95）
  let finalProb = Math.max(0.02, Math.min(1, prob));
  if (needsSpecificGender) {
    finalProb = Math.max(0.015, finalProb * 0.5);
  }
  const cakes = Math.max(1, Math.min(60, Math.ceil(1 / finalProb)));
  return {
    probability: Number(finalProb.toFixed(3)),
    cakes,
  };
}

/** 位图 bit 4：标记该状态是否携带/遗传目标主动技能（bit 0..3 为最多 4 个必带被动词条） */
const ACTIVE_SKILL_BIT = 1 << 4;

function normalizeActiveSkillId(raw?: string): string {
  return (raw ?? '').replace(/^EPalWazaID::/i, '').trim().toLowerCase();
}

function popcount4(mask: number): number {
  let m = mask & 0xf;
  let c = 0;
  while (m) {
    c += m & 1;
    m >>= 1;
  }
  return c;
}

function popcountGoal(mask: number): number {
  return popcount4(mask) + ((mask & ACTIVE_SKILL_BIT) !== 0 ? 1 : 0);
}

type StateGender = 'Male' | 'Female' | 'Any';

interface SearchState {
  id: number;
  generation: number;
  speciesIdx: number;
  gender: StateGender;
  /** 目标必带词条命中位图（最多 4 bit） */
  mask: number;
  /** 携带的无关杂词条数量（稀释遗传概率） */
  junkCount: number;
  /** 优选词条加分 */
  preferredCount: number;
  /** 四维/三维 IV 总分（0~400） */
  ivSum: number;
  /** 累计预估蛋糕数 */
  totalCakes: number;
  /** 本步单步概率 */
  stepProb: number;
  /** 本步预估蛋糕 */
  stepCakes: number;
  /** 实际库存来源（仅 G0 持有帕鲁有值；野生捕捉节点与中间子代为 undefined） */
  sourcePal?: ParsedPalInstance;
  /** 野生捕捉缺失物种列表（仅 inventoryOnly=false 时可能非空） */
  wildSpeciesIds: string[];
  parentA?: SearchState;
  parentB?: SearchState;
  requiredParentAGender?: 'Male' | 'Female';
  requiredParentBGender?: 'Male' | 'Female';
  uniqueComboId?: string;
}

function gendersCompatible(a: StateGender, b: StateGender): boolean {
  if (a === 'Any' || b === 'Any') return true;
  return a !== b;
}

function palIvSum(pal: ParsedPalInstance): number {
  return (pal.ivs.hp ?? 0) + (pal.ivs.shot ?? 0) + (pal.ivs.melee ?? 0) + (pal.ivs.defense ?? 0);
}

function palLocationTieBreak(pal: ParsedPalInstance): number {
  // 优先挑帕鲁箱/全局箱的闲置胚子，尽量不打扰据点正在打工的帕鲁
  switch (pal.location.kind) {
    case 'palbox':
      return 4;
    case 'global_storage':
      return 3;
    case 'party':
      return 2;
    case 'other':
      return 1;
    case 'base':
      return 0;
    default:
      return 0;
  }
}

/** 判断候选状态 s1 是否优于 s2（同 speciesIdx + 同 mask 时用于代表去重与支配剪枝）。 */
function isBetterState(a: SearchState, b: SearchState, prioritizeHighIv: boolean): boolean {
  if (a.wildSpeciesIds.length !== b.wildSpeciesIds.length) {
    return a.wildSpeciesIds.length < b.wildSpeciesIds.length;
  }
  if (a.generation !== b.generation) {
    return a.generation < b.generation;
  }
  if (a.totalCakes !== b.totalCakes) {
    return a.totalCakes < b.totalCakes;
  }
  if (a.junkCount !== b.junkCount) {
    return a.junkCount < b.junkCount;
  }
  if (prioritizeHighIv && a.ivSum !== b.ivSum) {
    return a.ivSum > b.ivSum;
  }
  if (a.preferredCount !== b.preferredCount) {
    return a.preferredCount > b.preferredCount;
  }
  if (a.ivSum !== b.ivSum) {
    return a.ivSum > b.ivSum;
  }
  const locA = a.sourcePal ? palLocationTieBreak(a.sourcePal) : 2;
  const locB = b.sourcePal ? palLocationTieBreak(b.sourcePal) : 2;
  return locA > locB;
}

/** 对最终到达目标物种的完整方案打分（用于排名与展示综合分 0~99）。 */
function scoreFinalState(
  st: SearchState,
  reqCount: number,
  hasReqActiveSkill: boolean,
  prioritizeHighIv: boolean
): { rankTuple: number[]; displayScore: number } {
  const matchedPassives = popcount4(st.mask);
  const matchedSkill = hasReqActiveSkill && (st.mask & ACTIVE_SKILL_BIT) !== 0 ? 1 : 0;
  const matchedTotal = matchedPassives + matchedSkill;
  const totalGoalCount = reqCount + (hasReqActiveSkill ? 1 : 0);
  const missingWild = st.wildSpeciesIds.length;
  // rankTuple 越大越好
  const rankTuple = [
    matchedTotal, // 1. 目标词条+主动技命中总数最高优先
    matchedSkill, // 2. 同命中数下优先满足指定主动技遗传
    -missingWild, // 3. 无需野外补抓优先
    -st.generation, // 4. 代数越短越好
    -st.totalCakes, // 5. 蛋糕消耗越少越好
    -st.junkCount, // 6. 杂词条越少越好
    prioritizeHighIv ? st.ivSum : st.preferredCount * 40 + st.ivSum, // 7. IV / 偏好词条
  ];

  const coverageRatio = totalGoalCount > 0 ? matchedTotal / totalGoalCount : 1;
  let score = Math.round(52 + coverageRatio * 38);
  score -= Math.max(0, st.generation - 1) * 4;
  score -= missingWild * 10;
  score -= Math.min(12, Math.floor(st.totalCakes / 6));
  score += Math.min(8, Math.round(st.ivSum / 45));
  if (matchedTotal === totalGoalCount && totalGoalCount > 0 && missingWild === 0) {
    score = Math.max(score, 82);
  }
  const displayScore = Math.max(20, Math.min(99, score));
  return { rankTuple, displayScore };
}

function compareRankTuple(a: number[], b: number[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) return b[i] - a[i];
  }
  return 0;
}

/** 反向 BFS 计算每个物种距离目标物种的最短合法配种代数（O(E)，< 1ms）。 */
function computeBackwardDistances(
  graph: BreedingGraphIndex,
  targetIdx: number,
  maxDepth: number
): Int8Array {
  const n = graph.speciesList.length;
  const dist = new Int8Array(n);
  dist.fill(127);
  dist[targetIdx] = 0;
  let frontier = [targetIdx];

  for (let d = 1; d <= maxDepth; d++) {
    const next: number[] = [];
    for (let i = 0; i < frontier.length; i++) {
      const child = frontier[i];
      const edges = graph.reverseEdges[child];
      for (let j = 0; j < edges.length; j++) {
        const { parentAIdx, parentBIdx } = edges[j];
        if (dist[parentAIdx] === 127) {
          dist[parentAIdx] = d;
          next.push(parentAIdx);
        }
        if (dist[parentBIdx] === 127) {
          dist[parentBIdx] = d;
          next.push(parentBIdx);
        }
      }
    }
    if (next.length === 0) break;
    frontier = next;
  }
  return dist;
}

/** 将 SearchState 树展开为契约规定的拓扑有序 `BreedingStepNode[]`。 */
function materializeRoutePlan(
  finalState: SearchState,
  planIndex: number,
  graph: BreedingGraphIndex,
  requiredPassiveIds: string[],
  displayScore: number
): BreedingRoutePlan {
  const nodes: BreedingStepNode[] = [];
  const stateToStepId = new Map<SearchState, string>();
  let seq = 0;

  function passivesFromMask(mask: number): string[] {
    const list: string[] = [];
    for (let i = 0; i < requiredPassiveIds.length; i++) {
      if ((mask & (1 << i)) !== 0) {
        list.push(requiredPassiveIds[i]);
      }
    }
    return list;
  }

  function visit(st: SearchState): string {
    const existing = stateToStepId.get(st);
    if (existing) return existing;

    let parentAStepId: string | undefined;
    let parentBStepId: string | undefined;
    if (st.parentA && st.parentB) {
      parentAStepId = visit(st.parentA);
      parentBStepId = visit(st.parentB);
    }

    const stepId =
      st === finalState
        ? `target-g${st.generation}`
        : `g${st.generation}-n${++seq}`;
    stateToStepId.set(st, stepId);

    const speciesId = graph.speciesList[st.speciesIdx].id;
    const expectedPassives = st.sourcePal
      ? st.sourcePal.passiveIds
      : passivesFromMask(st.mask);

    nodes.push({
      stepId,
      generation: st.generation,
      speciesId,
      sourcePal: st.sourcePal,
      parentAStepId,
      parentBStepId,
      requiredParentAGender: st.requiredParentAGender,
      requiredParentBGender: st.requiredParentBGender,
      usedUniqueComboId: st.uniqueComboId,
      expectedPassives,
      inheritsActiveSkill: (st.mask & ACTIVE_SKILL_BIT) !== 0 ? true : undefined,
      estimatedStepProbability: st.stepProb,
      estimatedCakes: st.stepCakes,
    });
    return stepId;
  }

  visit(finalState);
  nodes.sort((a, b) => a.generation - b.generation);

  return {
    planId: `plan-${planIndex + 1}-g${finalState.generation}`,
    totalGenerations: finalState.generation,
    estimatedTotalCakes: finalState.totalCakes,
    overallScore: displayScore,
    missingWildSpeciesIds: Array.from(new Set(finalState.wildSpeciesIds)),
    nodes,
  };
}

function buildRouteSignature(st: SearchState): string {
  const parts: string[] = [];
  function walk(node: SearchState) {
    if (node.parentA && node.parentB) {
      const aKey = `${node.parentA.speciesIdx}:${node.parentA.mask}:${node.parentA.sourcePal?.instanceId ?? 'gen'}`;
      const bKey = `${node.parentB.speciesIdx}:${node.parentB.mask}:${node.parentB.sourcePal?.instanceId ?? 'gen'}`;
      const ordered = aKey <= bKey ? `${aKey}+${bKey}` : `${bKey}+${aKey}`;
      parts.push(`G${node.generation}(${node.speciesIdx}:${node.mask}<=${ordered})`);
      walk(node.parentA);
      walk(node.parentB);
    }
  }
  walk(st);
  return parts.join('|');
}

/**
 * 4 重防爆炸剪枝多代配种求解核心（可在 Web Worker 或 Node 测试环境直接运行）：
 * 1. 代数硬封顶：maxGenerations <= 4（按 1→2→3→4 逐代扩展，覆盖库存可达词条的短代方案提前收敛）；
 * 2. 库存代表去重：同 (物种, 性别, 目标词条子集) 仅保留 1 只杂词条最少/最高 IV 代表进入搜索图；
 * 3. 目标反向图裁剪：利用反向配种表 distToTarget 过滤无法在剩余代数抵达目标的中间态；
 * 4. 时间 + 节点预算熔断：800 ms 或 50,000 扩展节点即优雅熔断，返回当前最优解并标明 truncatedByBudget。
 */
export function solveBreedingCore(
  req: BreedingSolveRequest,
  budget: BreedingSolveBudgetOptions = {}
): BreedingSolveResult {
  const t0 = performance.now();
  const timeBudgetMs = budget.timeBudgetMs ?? DEFAULT_TIME_BUDGET_MS;
  const nodeBudget = budget.nodeBudget ?? DEFAULT_NODE_BUDGET;
  const maxRoutes = budget.maxRoutes ?? 3;
  const maxGen = Math.min(HARD_MAX_GENERATIONS, Math.max(1, req.maxGenerations));

  const graph = getOrBuildBreedingGraph(req.speciesList, req.uniqueCombos);
  const targetIdxOpt =
    graph.idToIdx.get(req.targetSpeciesId) ??
    graph.lowerIdToIdx.get(req.targetSpeciesId.toLowerCase());

  if (targetIdxOpt === undefined) {
    return {
      elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
      truncatedByBudget: false,
      routes: [],
      note: '未在静态图鉴中找到该目标帕鲁。',
    };
  }
  const targetIdx: number = targetIdxOpt;

  const targetSpecies = graph.speciesList[targetIdx];
  const requiredPassives = Array.from(new Set(req.requiredPassiveIds)).slice(0, 4);
  const reqActiveSkillNorm = normalizeActiveSkillId(req.requiredActiveSkillId);
  const hasReqActiveSkill = reqActiveSkillNorm.length > 0;
  const fullMask =
    (requiredPassives.length > 0 ? (1 << requiredPassives.length) - 1 : 0) |
    (hasReqActiveSkill ? ACTIVE_SKILL_BIT : 0);
  const preferredSet = new Set(req.preferredPassiveIds ?? []);
  const reqIndexMap = new Map<string, number>(requiredPassives.map((id, i) => [id, i]));

  // 预扫描各物种自然升级习得该主动技的最低等级（用于识别仓库高等级自带宠 & 野外补抓技能源）
  const nSpeciesPre = graph.speciesList.length;
  const speciesSkillLearnLevel = new Int16Array(nSpeciesPre);
  speciesSkillLearnLevel.fill(999);
  const nativeSkillCarriers: PalSpecies[] = [];
  if (hasReqActiveSkill) {
    for (let i = 0; i < nSpeciesPre; i++) {
      const sp = graph.speciesList[i];
      const hit = (sp.learnset ?? []).find((ls) => normalizeActiveSkillId(ls.skillId) === reqActiveSkillNorm);
      if (hit) {
        speciesSkillLearnLevel[i] = hit.level;
        nativeSkillCarriers.push(sp);
      }
    }
  }

  // 反向距离表：任何物种距离目标的最短代数
  const distToTarget = computeBackwardDistances(graph, targetIdx, maxGen);

  // ================================================================
  // 剪枝 2：库存去重代表制 -> 同 (speciesIdx, gender, targetMask) 只留 1 只最优代表
  // ================================================================
  let nextStateId = 1;
  const g0RepMap = new Map<string, SearchState>();
  // 仅累计实际可进入 G0 的库存亲代；后注入的野生白板仅在自带所需主动技时可贡献主动技位。
  let achievableMask = 0;
  let ownedActiveSkillCarrierCount = 0;
  let skippedModSpeciesCount = 0;

  for (const pal of req.ownedPals) {
    if (pal.gender !== 'Male' && pal.gender !== 'Female') continue;
    const spIdx =
      graph.idToIdx.get(pal.speciesId) ?? graph.lowerIdToIdx.get(pal.speciesId.toLowerCase());
    if (spIdx === undefined) {
      if (!/^(Female|Male)_People|^People_|Merchant|Syndicate|Police|PalDealer|Visitor|^Yakushima/i.test(pal.speciesId)) {
        skippedModSpeciesCount++;
      }
      continue;
    }

    let mask = 0;
    let junkCount = 0;
    let preferredCount = 0;
    const seenPassives = new Set<string>();
    for (const pid of pal.passiveIds) {
      if (seenPassives.has(pid)) continue;
      seenPassives.add(pid);
      const bit = reqIndexMap.get(pid);
      if (bit !== undefined) {
        mask |= 1 << bit;
      } else if (preferredSet.has(pid)) {
        preferredCount++;
      } else {
        junkCount++;
      }
    }
    if (hasReqActiveSkill) {
      const hasEquipped = (pal.equippedActiveSkills ?? []).some(
        (s) => normalizeActiveSkillId(s) === reqActiveSkillNorm
      );
      const hasMastered = speciesSkillLearnLevel[spIdx] <= pal.level;
      if (hasEquipped || hasMastered) {
        mask |= ACTIVE_SKILL_BIT;
        ownedActiveSkillCarrierCount++;
      }
    }
    achievableMask |= mask;

    const candidate: SearchState = {
      id: nextStateId++,
      generation: 0,
      speciesIdx: spIdx,
      gender: pal.gender,
      mask,
      junkCount,
      preferredCount,
      ivSum: palIvSum(pal),
      totalCakes: 0,
      stepProb: 1,
      stepCakes: 0,
      sourcePal: pal,
      wildSpeciesIds: [],
    };

    const repKey = `${spIdx}:${pal.gender}:${mask}`;
    const prev = g0RepMap.get(repKey);
    if (!prev || isBetterState(candidate, prev, req.prioritizeHighIv)) {
      g0RepMap.set(repKey, candidate);
    }
  }

  // 所有已探索状态按物种索引分桶：statesBySpecies[spIdx] -> SearchState[]
  const nSpecies = graph.speciesList.length;
  const statesBySpecies: SearchState[][] = Array.from({ length: nSpecies }, () => []);
  const ownedSpeciesSet = new Set<number>();

  for (const st of g0RepMap.values()) {
    statesBySpecies[st.speciesIdx].push(st);
    ownedSpeciesSet.add(st.speciesIdx);
  }

  // 若允许野外补抓（inventoryOnly === false），为反向可达目标的缺失物种注入“野生白板胚子”（最多距离 <= 2）
  // 若要求遗传主动技且该野生物种原生习得该技能，则允许将其作为技能源亲代注入！
  if (!req.inventoryOnly) {
    for (let spIdx = 0; spIdx < nSpecies; spIdx++) {
      if (distToTarget[spIdx] > Math.min(2, maxGen)) continue;
      const sp = graph.speciesList[spIdx];
      // 跳过哨兵占位怪
      if (sp.combiRank >= SENTINEL_COMBI_RANK_THRESHOLD) continue;
      const hasMale = statesBySpecies[spIdx].some((s) => s.gender === 'Male');
      const hasFemale = statesBySpecies[spIdx].some((s) => s.gender === 'Female');
      const wildSkillBit = hasReqActiveSkill && speciesSkillLearnLevel[spIdx] < 999 ? ACTIVE_SKILL_BIT : 0;
      // 玩家完全未持有目标物种时，不注入野生目标自交废路线（仅当已有目标某性别时允许补抓异性）
      if (spIdx === targetIdx && !hasMale && !hasFemale) continue;
      const needWildSkillInject =
        wildSkillBit !== 0 &&
        !statesBySpecies[spIdx].some((s) => (s.mask & ACTIVE_SKILL_BIT) !== 0);
      if (!hasMale || !hasFemale || needWildSkillInject) {
        if (wildSkillBit !== 0) achievableMask |= ACTIVE_SKILL_BIT;
        statesBySpecies[spIdx].push({
          id: nextStateId++,
          generation: 0,
          speciesIdx: spIdx,
          gender: !hasMale && !hasFemale ? 'Any' : !hasMale ? 'Male' : !hasFemale ? 'Female' : 'Any',
          mask: wildSkillBit,
          junkCount: 0,
          preferredCount: 0,
          ivSum: 150,
          totalCakes: 0,
          stepProb: 1,
          stepCakes: 0,
          sourcePal: undefined,
          wildSpeciesIds: [sp.id],
        });
      }
    }
  }

  let nodesExpanded = 0;
  let truncatedByBudget = false;
  const finalCandidates: SearchState[] = [];

  function checkBudget(): boolean {
    if (nodesExpanded >= nodeBudget) {
      truncatedByBudget = true;
      return true;
    }
    if ((nodesExpanded & 0x1ff) === 0 && performance.now() - t0 >= timeBudgetMs) {
      truncatedByBudget = true;
      return true;
    }
    return false;
  }

  function makeChildState(
    a: SearchState,
    b: SearchState,
    childIdx: number,
    gen: number,
    uniqueComboId: string | undefined,
    isFinalStep: boolean,
    requiredParentAGender?: 'Male' | 'Female',
    requiredParentBGender?: 'Male' | 'Female'
  ): SearchState | null {
    if (!gendersCompatible(a.gender, b.gender)) return null;
    // 禁止单只 G0 实体或单只孵化中间子代（generation > 0）自己和自己配种
    if (a.id === b.id && (a.generation > 0 || Boolean(a.sourcePal))) {
      return null;
    }
    if (a.sourcePal && b.sourcePal && a.sourcePal.instanceId === b.sourcePal.instanceId) {
      return null;
    }

    const combinedMask = a.mask | b.mask;
    const desiredCount = popcount4(combinedMask);
    // 合并后野生缺失物种上限 <= 2，避免给出抓一堆野怪的无意义方案
    const wildMerged =
      a.wildSpeciesIds.length === 0 && b.wildSpeciesIds.length === 0
        ? []
        : Array.from(new Set([...a.wildSpeciesIds, ...b.wildSpeciesIds]));
    if (wildMerged.length > 2) return null;

    // 父母词条并集近似估量（含杂词条与非必带优选词条，真实反映双亲词条总数上限 8 的稀释效应）
    const approxOtherPassives = Math.min(
      Math.max(0, 8 - desiredCount),
      a.junkCount + b.junkCount + a.preferredCount + b.preferredCount
    );
    const unionSize = Math.min(8, desiredCount + approxOtherPassives);
    const approxJunk = Math.min(4, a.junkCount + b.junkCount);
    const { probability: baseProb, cakes: baseCakes } = estimateStepInheritance(
      desiredCount,
      unionSize,
      !isFinalStep && gen < maxGen
    );
    // 若该步需同步跨代传递目标主动技能（单亲携带时按实机约 50% 继承率修正预估概率与蛋糕）
    let probability = baseProb;
    let cakes = baseCakes;
    if (hasReqActiveSkill && (combinedMask & ACTIVE_SKILL_BIT) !== 0 && speciesSkillLearnLevel[childIdx] >= 999) {
      const bothCarry = (a.mask & ACTIVE_SKILL_BIT) !== 0 && (b.mask & ACTIVE_SKILL_BIT) !== 0;
      const skillFactor = bothCarry ? 0.8 : 0.55;
      probability = Number(Math.max(0.01, baseProb * skillFactor).toFixed(3));
      cakes = Math.max(baseCakes, Math.min(80, Math.ceil(1 / probability)));
    }
    const childJunk = Math.max(0, Math.min(4 - desiredCount, Math.floor(approxJunk / 2)));

    return {
      id: nextStateId++,
      generation: gen,
      speciesIdx: childIdx,
      gender: 'Any', // 新孵化子代可刷出所需性别
      mask: combinedMask,
      junkCount: childJunk,
      preferredCount: Math.max(a.preferredCount, b.preferredCount),
      ivSum: Math.round((a.ivSum + b.ivSum) / 2),
      totalCakes: a.totalCakes + b.totalCakes + cakes,
      stepProb: probability,
      stepCakes: cakes,
      sourcePal: undefined,
      wildSpeciesIds: wildMerged,
      parentA: a,
      parentB: b,
      requiredParentAGender,
      requiredParentBGender,
      uniqueComboId,
    };
  }

  /**
   * 尝试在当前第 `gen` 代直接产出目标物种 `targetIdx`（反向图直接查 `reverseEdges[targetIdx]`，极速 O(deg(T))）。
   */
  function collectTargetSolutionsAtGen(gen: number): boolean {
    let foundAchievablePureInventory = false;
    const edges = graph.reverseEdges[targetIdx];
    const bestByKey = new Map<string, SearchState>();

    for (let eIdx = 0; eIdx < edges.length; eIdx++) {
      if (checkBudget()) break;
      const edge = edges[eIdx];
      const listA = statesBySpecies[edge.parentAIdx];
      const listB = statesBySpecies[edge.parentBIdx];
      if (listA.length === 0 || listB.length === 0) continue;

      const sameSpecies = edge.parentAIdx === edge.parentBIdx;
      for (let i = 0; i < listA.length; i++) {
        const stA = listA[i];
        // 仅允许 G0 野生白板模板（generation === 0 且无 sourcePal）同种自配，禁止实体或孵化中间子代自配
        const jStart = sameSpecies ? (stA.generation === 0 && !stA.sourcePal ? i : i + 1) : 0;
        for (let j = jStart; j < listB.length; j++) {
          const stB = listB[j];
          // 必须至少有一侧是 gen - 1 代，才能真正构成第 gen 代方案
          if (Math.max(stA.generation, stB.generation) !== gen - 1) continue;
          // 性别限定特殊配方校验（如 ♂暗巫猫 + ♀火绒狐 -> 幽巫狐；♀暗巫猫 + ♂火绒狐 -> 炽巫猫）
          if (
            (edge.requiredParentAGender && stA.gender !== 'Any' && stA.gender !== edge.requiredParentAGender) ||
            (edge.requiredParentBGender && stB.gender !== 'Any' && stB.gender !== edge.requiredParentBGender)
          ) {
            continue;
          }
          nodesExpanded++;
          if (checkBudget()) break;

          const child = makeChildState(
            stA,
            stB,
            targetIdx,
            gen,
            edge.uniqueComboId,
            true,
            edge.requiredParentAGender,
            edge.requiredParentBGender
          );
          if (!child) continue;

          // 按 (mask, wildCount, parentSpeciesPair) 保留最优方案
          const k = `${child.mask}:${child.wildSpeciesIds.length}:${edge.parentAIdx}:${edge.parentBIdx}`;
          const prev = bestByKey.get(k);
          if (!prev || isBetterState(child, prev, req.prioritizeHighIv)) {
            bestByKey.set(k, child);
          }
          if (child.mask === achievableMask && child.wildSpeciesIds.length === 0) {
            foundAchievablePureInventory = true;
          }
        }
        if (truncatedByBudget) break;
      }
    }

    for (const st of bestByKey.values()) {
      finalCandidates.push(st);
    }
    return foundAchievablePureInventory;
  }

  // ================================================================
  // 剪枝 1 & 3：按代数 1 -> 2 -> 3 -> 4 逐层扩展 + 目标反向距离裁剪
  // ================================================================
  // 仅保留对合成目标有用的活跃物种，防止中间层发散
  let activeSpeciesList: number[] = [];
  for (let s = 0; s < nSpecies; s++) {
    if (statesBySpecies[s].length > 0) activeSpeciesList.push(s);
  }

  for (let gen = 1; gen <= maxGen; gen++) {
    // 1) 先用反向表 O(deg(T)) 收集本代直达目标的解
    const hitAchievable = collectTargetSolutionsAtGen(gen);
    if (truncatedByBudget) break;

    if (hitAchievable) {
      // 有不可达词条时，当前代已完成同代择优，纯库存解已覆盖库存实际上限，无需为缺失词条继续扩代。
      // 这也覆盖 achievableMask === 0：第一代目标物种纯库存解即可收敛。
      if (achievableMask !== fullMask) break;

      // 词条齐全时保持原行为：较短代数找到满词条纯库存解，且已有足够候选后提前收敛。
      if (gen >= 2) {
        const perfectCount = finalCandidates.filter(
          (c) => c.mask === fullMask && c.wildSpeciesIds.length === 0
        ).length;
        if (perfectCount >= maxRoutes || gen >= 3) {
          break;
        }
      }
    }
    if (gen === maxGen) break;

    // 2) 扩展第 `gen` 代中间子代，严格要求 distToTarget[child] <= maxGen - gen
    const remainingGens = maxGen - gen;
    const nextGenBest = new Map<string, SearchState>();

    // 若 remainingGens === 1（倒数第二代），只枚举能直接做目标亲代的物种（反向表驱动，极大剪枝！）
    if (remainingGens === 1) {
      // 优先搜索“另一半亲代已在当前可用池中”的物种，确保即便触发预算熔断也能优先命中完整解
      const partnerReadyScore = new Map<number, number>();
      for (const edge of graph.reverseEdges[targetIdx]) {
        const aReady = statesBySpecies[edge.parentAIdx].length > 0 ? 1 : 0;
        const bReady = statesBySpecies[edge.parentBIdx].length > 0 ? 1 : 0;
        partnerReadyScore.set(
          edge.parentAIdx,
          Math.max(partnerReadyScore.get(edge.parentAIdx) ?? 0, bReady)
        );
        partnerReadyScore.set(
          edge.parentBIdx,
          Math.max(partnerReadyScore.get(edge.parentBIdx) ?? 0, aReady)
        );
      }
      const neededParentSpecies = Array.from(partnerReadyScore.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([sp]) => sp);

      for (const childSp of neededParentSpecies) {
        if (truncatedByBudget) break;
        const edges = graph.reverseEdges[childSp];
        for (let eIdx = 0; eIdx < edges.length; eIdx++) {
          if (checkBudget()) break;
          const edge = edges[eIdx];
          const listA = statesBySpecies[edge.parentAIdx];
          const listB = statesBySpecies[edge.parentBIdx];
          if (listA.length === 0 || listB.length === 0) continue;

          const sameSp = edge.parentAIdx === edge.parentBIdx;
          for (let i = 0; i < listA.length; i++) {
            const stA = listA[i];
            const jStart = sameSp ? (stA.generation === 0 && !stA.sourcePal ? i : i + 1) : 0;
            for (let j = jStart; j < listB.length; j++) {
              const stB = listB[j];
              if (Math.max(stA.generation, stB.generation) !== gen - 1) continue;
              // 倒数第二代同样严格校验性别限定特殊配方（如 暗巫猫×火绒狐）
              if (
                (edge.requiredParentAGender && stA.gender !== 'Any' && stA.gender !== edge.requiredParentAGender) ||
                (edge.requiredParentBGender && stB.gender !== 'Any' && stB.gender !== edge.requiredParentBGender)
              ) {
                continue;
              }
              // 至少推进词条、产出新物种，或补齐可刷任意性别的中间种（防库存仅剩单一性别导致无解）
              const combinedMask = stA.mask | stB.mask;
              const improvesPassives = combinedMask > stA.mask && combinedMask > stB.mask;
              const sameMaskOwned = statesBySpecies[childSp].filter(
                (x) => x.mask === combinedMask && x.wildSpeciesIds.length === 0
              );
              const alreadyHasAnyGender =
                sameMaskOwned.some((x) => x.gender === 'Any') ||
                (sameMaskOwned.some((x) => x.gender === 'Male') &&
                  sameMaskOwned.some((x) => x.gender === 'Female'));
              const createsMissingSp = !ownedSpeciesSet.has(childSp) || !alreadyHasAnyGender;
              if (!improvesPassives && !createsMissingSp) continue;

              nodesExpanded++;
              if (checkBudget()) break;
              const child = makeChildState(
                stA,
                stB,
                childSp,
                gen,
                edge.uniqueComboId,
                false,
                edge.requiredParentAGender,
                edge.requiredParentBGender
              );
              if (!child) continue;

              const key = `${childSp}:${child.mask}:${child.wildSpeciesIds.length > 0 ? 1 : 0}`;
              const prev = nextGenBest.get(key);
              if (!prev || isBetterState(child, prev, req.prioritizeHighIv)) {
                nextGenBest.set(key, child);
              }
            }
            if (truncatedByBudget) break;
          }
        }
      }
    } else {
      // 较早中间代（例如 maxGen=3 时的 G1，或 maxGen=4 时的 G1/G2）：
      // 仅对活跃物种中“有词条贡献或可缩近距离”的精简代表两两扩展，并用 distToTarget <= remainingGens 剪枝
      const activeReps: SearchState[] = [];
      for (const spIdx of activeSpeciesList) {
        // 每个物种取前 4 个最具代表性的词条掩码状态；若清一色单一性别，额外保留 1 只异性最优代表防性别转桥饿死
        const sortedBucket = statesBySpecies[spIdx]
          .slice()
          .sort((a, b) => {
            const pm = popcountGoal(b.mask) - popcountGoal(a.mask);
            if (pm !== 0) return pm;
            return isBetterState(a, b, req.prioritizeHighIv) ? -1 : 1;
          });
        const bucket = sortedBucket.slice(0, 4);
        const hasMale = bucket.some((x) => x.gender === 'Male' || x.gender === 'Any');
        const hasFemale = bucket.some((x) => x.gender === 'Female' || x.gender === 'Any');
        if (!hasMale) {
          const extraM = sortedBucket.slice(4).find((x) => x.gender === 'Male');
          if (extraM) bucket.push(extraM);
        } else if (!hasFemale) {
          const extraF = sortedBucket.slice(4).find((x) => x.gender === 'Female');
          if (extraF) bucket.push(extraF);
        }
        for (const s of bucket) activeReps.push(s);
      }

      // 若活跃代表过多，按性别均衡 + 目标近邻优先保底，再按“命中词条+主动技数 > 离目标更近 > 非野生 > 杂词条少”截断至 Top 140，
      // 防止单一性别高命中无关宠挤掉关键桥接亲本而破坏 maxGenerations 单调性
      if (activeReps.length > 140) {
        const cmpRep = (a: SearchState, b: SearchState): number => {
          const pm = popcountGoal(b.mask) - popcountGoal(a.mask);
          if (pm !== 0) return pm;
          if (a.wildSpeciesIds.length !== b.wildSpeciesIds.length) {
            return a.wildSpeciesIds.length - b.wildSpeciesIds.length;
          }
          const da = distToTarget[a.speciesIdx];
          const db = distToTarget[b.speciesIdx];
          if (da !== db) return da - db;
          return a.junkCount - b.junkCount;
        };

        const picked = new Set<SearchState>();
        const addUpTo = (candidates: SearchState[], limit: number) => {
          let added = 0;
          for (const st of candidates) {
            if (picked.size >= 140 || added >= limit) break;
            if (!picked.has(st)) {
              picked.add(st);
              added++;
            }
          }
        };

        // 1) 为目标反向边直连及 2 步内桥接物种优先保底（按距离与词条命中排序）
        const nearBridge = activeReps
          .filter((s) => distToTarget[s.speciesIdx] <= Math.min(2, remainingGens))
          .sort((a, b) => distToTarget[a.speciesIdx] - distToTarget[b.speciesIdx] || cmpRep(a, b));
        addUpTo(nearBridge, 48);

        // 2) 保底雌雄双性别代表，避免单一性别高命中物种把另一性别全部挤出
        const females = activeReps
          .filter((s) => s.gender === 'Female' || s.gender === 'Any')
          .sort(cmpRep);
        const males = activeReps
          .filter((s) => s.gender === 'Male' || s.gender === 'Any')
          .sort(cmpRep);
        addUpTo(females, 46);
        addUpTo(males, 46);

        // 3) 剩余配额按全局最优补满至 140
        activeReps.sort(cmpRep);
        addUpTo(activeReps, 140 - picked.size);

        activeReps.length = 0;
        for (const st of picked) activeReps.push(st);
      }

      for (let i = 0; i < activeReps.length; i++) {
        if (truncatedByBudget) break;
        const stA = activeReps[i];
        for (let j = i + 1; j < activeReps.length; j++) {
          const stB = activeReps[j];
          if (Math.max(stA.generation, stB.generation) !== gen - 1) continue;
          const pKey = pairKey(stA.speciesIdx, stB.speciesIdx);
          const genderCombos = graph.genderSpecificCombos.get(pKey);
          const outcomes: Array<{
            childSp: number;
            comboId?: string;
            reqAGender?: 'Male' | 'Female';
            reqBGender?: 'Male' | 'Female';
          }> = [];
          if (genderCombos && genderCombos.length > 0) {
            for (const gc of genderCombos) {
              const directMatch =
                stA.speciesIdx === gc.parentAIdx &&
                stB.speciesIdx === gc.parentBIdx &&
                (!gc.parentAGender || stA.gender === 'Any' || stA.gender === gc.parentAGender) &&
                (!gc.parentBGender || stB.gender === 'Any' || stB.gender === gc.parentBGender);
              const swappedMatch =
                stA.speciesIdx === gc.parentBIdx &&
                stB.speciesIdx === gc.parentAIdx &&
                (!gc.parentBGender || stA.gender === 'Any' || stA.gender === gc.parentBGender) &&
                (!gc.parentAGender || stB.gender === 'Any' || stB.gender === gc.parentAGender);
              if (directMatch) {
                outcomes.push({
                  childSp: gc.childIdx,
                  comboId: gc.comboId,
                  reqAGender: gc.parentAGender,
                  reqBGender: gc.parentBGender,
                });
              } else if (swappedMatch) {
                outcomes.push({
                  childSp: gc.childIdx,
                  comboId: gc.comboId,
                  reqAGender: gc.parentBGender,
                  reqBGender: gc.parentAGender,
                });
              }
            }
          } else {
            const singleChild = graph.forwardChild[stA.speciesIdx * nSpecies + stB.speciesIdx];
            if (singleChild >= 0) {
              outcomes.push({ childSp: singleChild, comboId: graph.uniqueComboKeyMap.get(pKey) });
            }
          }

          for (const out of outcomes) {
            const childSp = out.childSp;
            // 剪枝 3：反向距离裁剪，无法在剩余代数到达目标的物种直接丢弃
            if (distToTarget[childSp] > remainingGens) continue;

            const combinedMask = stA.mask | stB.mask;
            const improvesPassives = combinedMask > stA.mask && combinedMask > stB.mask;
            const closerToTarget =
              distToTarget[childSp] < Math.min(distToTarget[stA.speciesIdx], distToTarget[stB.speciesIdx]);
            const sameMaskOwned = statesBySpecies[childSp].filter(
              (x) => x.mask === combinedMask && x.wildSpeciesIds.length === 0
            );
            const alreadyHasAnyGender =
              sameMaskOwned.some((x) => x.gender === 'Any') ||
              (sameMaskOwned.some((x) => x.gender === 'Male') &&
                sameMaskOwned.some((x) => x.gender === 'Female'));
            if (
              !improvesPassives &&
              !closerToTarget &&
              childSp === stA.speciesIdx &&
              childSp === stB.speciesIdx &&
              alreadyHasAnyGender
            ) {
              continue;
            }

            nodesExpanded++;
            if (checkBudget()) break;

            const child = makeChildState(
              stA,
              stB,
              childSp,
              gen,
              out.comboId,
              false,
              out.reqAGender,
              out.reqBGender
            );
            if (!child) continue;

            const key = `${childSp}:${child.mask}:${child.wildSpeciesIds.length > 0 ? 1 : 0}`;
            const prev = nextGenBest.get(key);
            if (!prev || isBetterState(child, prev, req.prioritizeHighIv)) {
              nextGenBest.set(key, child);
            }
          }
          if (truncatedByBudget) break;
        }
      }
    }

    // 合并本代精选状态到各物种桶（每个物种每种 mask 仅保留更优者）
    const activeSet = new Set(activeSpeciesList);
    for (const st of nextGenBest.values()) {
      const bucket = statesBySpecies[st.speciesIdx];
      const dupIdx = bucket.findIndex(
        (x) =>
          x.gender === st.gender &&
          x.mask === st.mask &&
          x.wildSpeciesIds.length === st.wildSpeciesIds.length
      );
      if (dupIdx >= 0) {
        if (isBetterState(st, bucket[dupIdx], req.prioritizeHighIv)) {
          bucket[dupIdx] = st;
        }
      } else {
        bucket.push(st);
      }
      activeSet.add(st.speciesIdx);
    }
    activeSpeciesList = Array.from(activeSet);
  }

  // 汇总排序并去重，返回 Top N 差异化最优路线
  const scored = finalCandidates.map((st) => ({
    st,
    ...scoreFinalState(st, requiredPassives.length, hasReqActiveSkill, req.prioritizeHighIv),
  }));
  scored.sort((a, b) => compareRankTuple(a.rankTuple, b.rankTuple));

  const routes: BreedingRoutePlan[] = [];
  const seenSig = new Set<string>();
  for (const item of scored) {
    const sig = buildRouteSignature(item.st);
    if (seenSig.has(sig)) continue;
    seenSig.add(sig);
    routes.push(
      materializeRoutePlan(item.st, routes.length, graph, requiredPassives, item.displayScore)
    );
    if (routes.length >= maxRoutes) break;
  }

  const elapsedMs = Math.max(1, Math.round(performance.now() - t0));

  const modSkipNote =
    skippedModSpeciesCount > 0 ? `（已自动跳过 ${skippedModSpeciesCount} 只 Mod 物种）` : '';

  if (routes.length === 0) {
    const hasAnyFormula = graph.reverseEdges[targetIdx].length > 0;
    const reasonHint = !hasAnyFormula
      ? `「${targetSpecies.nameZh}」暂无可合成的常规或固定配种配方，需通过捕获或特定活动/孵蛋获取${modSkipNote}`
      : !targetSpecies.allowRegularBreeding
        ? `「${targetSpecies.nameZh}」仅支持同种自交或固定配方，当前库存缺少对应亲代组合${modSkipNote}`
        : req.inventoryOnly
          ? `仅使用当前仓库库存时，在 ${maxGen} 代内未找到可合成「${targetSpecies.nameZh}」的合法配种链（可尝试放宽代数上限或关闭「仅用已有库存」）${modSkipNote}`
          : `在 ${maxGen} 代与预算内暂未找到合成「${targetSpecies.nameZh}」的可行路线${modSkipNote}`;
    return {
      elapsedMs,
      truncatedByBudget,
      routes: [],
      note: reasonHint,
    };
  }

  const best = routes[0];
  const bestMatched = popcount4(scored[0].st.mask);
  const bestHasActiveSkill = hasReqActiveSkill && (scored[0].st.mask & ACTIVE_SKILL_BIT) !== 0;
  const skillDisplayName = budget?.activeSkillLabel ?? req.requiredActiveSkillId ?? '';
  const missingPassiveIds = requiredPassives.filter(
    (_, index) => (achievableMask & (1 << index)) === 0
  );
  const missingPassiveNames = missingPassiveIds.map(
    (id) => budget?.passiveLabels?.[id] ?? PAL_PASSIVE_NAME_ZH_FALLBACK[id] ?? id
  );
  const missingPassiveNote =
    missingPassiveNames.length === 0
      ? ''
      : (achievableMask & 0xf) === 0 && requiredPassives.length > 0
        ? `仓库暂缺全部必带词条（「${missingPassiveNames.join('、')}」），以下仅按目标物种规划合成路径。`
        : `仓库暂缺「${missingPassiveNames.join('、')}」词条，以下按当前最高可凑齐词条规划。`;
  const missingSkillNote =
    hasReqActiveSkill && !bestHasActiveSkill
      ? ownedActiveSkillCarrierCount === 0 && req.inventoryOnly
        ? `仓库暂未发现携带主动技「${skillDisplayName}」的亲代${
            nativeSkillCarriers.length > 0
              ? `（原生习得：${nativeSkillCarriers.slice(0, 3).map((s) => s.nameZh).join(' / ')}）`
              : ''
          }，关闭「仅用已有库存」可规划野外补抓跨代遗传。`
        : `当前代数内暂未同时把主动技「${skillDisplayName}」遗传到位（可放宽代数上限）。`
      : '';
  const wildNote =
    best.missingWildSpeciesIds.length > 0
      ? `（需补抓 ${best.missingWildSpeciesIds.length} 种野生亲代）`
      : '';
  const passiveNote =
    requiredPassives.length > 0
      ? `，最高命中 ${bestMatched}/${requiredPassives.length} 个必带词条`
      : '';
  const activeSkillHitNote = bestHasActiveSkill ? ` · 含主动技「${skillDisplayName}」遗传` : '';
  const note = `${missingPassiveNote}${missingSkillNote}已在 1~${maxGen} 代内找到 ${routes.length} 条真实配种方案（最优 ${best.totalGenerations} 代 · 预估 ${best.estimatedTotalCakes} 蛋糕${passiveNote}${activeSkillHitNote}${wildNote}${modSkipNote}，扩展 ${nodesExpanded} 节点）。`;

  return {
    elapsedMs,
    truncatedByBudget,
    routes,
    note,
  };
}
