import type { PalSpecies, PassiveSkill, WorkSuitabilityType } from '../contracts/game-data.ts';
import type { ParsedPalInstance } from '../contracts/save-schema.ts';

export interface PalEffectiveWorkEntry {
  work: WorkSuitabilityType;
  baseLv: number;
  effectiveLv: number;
  condenseBonus: number;
  bookBonus: number;
  passiveBonus: number;
}

/**
 * 计算单只实档帕鲁在某工种上的真实有效工作适应性等级（不含其他据点光环宠）：
 * 基础适应性 + 满 4 星浓缩 (+1) + 应用技能书 (workSuitabilityBonus) + 牧场之子(+1)/牧场之主(+2)，上限 10。
 */
export function getPalEffectiveWorkLevel(
  pal: ParsedPalInstance,
  sp: PalSpecies | undefined,
  workType: WorkSuitabilityType
): number {
  if (!sp) return 0;
  const baseLv = sp.workSuitability[workType] ?? 0;
  if (baseLv <= 0) return 0;
  let bonus = (pal.condensationStar >= 4 ? 1 : 0) + (pal.workSuitabilityBonus?.[workType] ?? 0);
  if (workType === 'MonsterFarm') {
    if (pal.passiveIds.includes('WorkSuitabilityAddRank_MonsterFarm_2')) bonus += 2;
    else if (pal.passiveIds.includes('WorkSuitabilityAddRank_MonsterFarm_1')) bonus += 1;
  }
  return Math.min(10, baseLv + bonus);
}

/** 返回单只帕鲁全部有效工作适应性明细（默认按选中工种置顶，再按有效等级降序）。 */
export function getPalEffectiveWorkEntries(
  pal: ParsedPalInstance,
  sp: PalSpecies | undefined,
  highlightWorks: readonly WorkSuitabilityType[] = []
): PalEffectiveWorkEntry[] {
  if (!sp) return [];
  const entries: PalEffectiveWorkEntry[] = [];
  for (const [wkRaw, baseRaw] of Object.entries(sp.workSuitability)) {
    const baseLv = baseRaw ?? 0;
    if (baseLv <= 0) continue;
    const work = wkRaw as WorkSuitabilityType;
    const condenseBonus = pal.condensationStar >= 4 ? 1 : 0;
    const bookBonus = pal.workSuitabilityBonus?.[work] ?? 0;
    let passiveBonus = 0;
    if (work === 'MonsterFarm') {
      if (pal.passiveIds.includes('WorkSuitabilityAddRank_MonsterFarm_2')) passiveBonus = 2;
      else if (pal.passiveIds.includes('WorkSuitabilityAddRank_MonsterFarm_1')) passiveBonus = 1;
    }
    const effectiveLv = Math.min(10, baseLv + condenseBonus + bookBonus + passiveBonus);
    entries.push({ work, baseLv, effectiveLv, condenseBonus, bookBonus, passiveBonus });
  }
  const hiSet = new Set(highlightWorks);
  return entries.sort((a, b) => {
    const ha = hiSet.has(a.work) ? 1 : 0;
    const hb = hiSet.has(b.work) ? 1 : 0;
    if (ha !== hb) return hb - ha;
    if (b.effectiveLv !== a.effectiveLv) return b.effectiveLv - a.effectiveLv;
    return a.work.localeCompare(b.work);
  });
}

/** 计算帕鲁在选中工种（或全部工种最高单项）的有效等级总分，用于帕鲁箱智能排序。 */
export function getPalWorkRankScore(
  pal: ParsedPalInstance,
  sp: PalSpecies | undefined,
  selectedWorks: readonly WorkSuitabilityType[]
): number {
  if (!sp) return 0;
  if (selectedWorks.length > 0) {
    return selectedWorks.reduce((sum, wk) => sum + getPalEffectiveWorkLevel(pal, sp, wk), 0);
  }
  let best = 0;
  for (const wkRaw of Object.keys(sp.workSuitability)) {
    const lv = getPalEffectiveWorkLevel(pal, sp, wkRaw as WorkSuitabilityType);
    if (lv > best) best = lv;
  }
  return best;
}

/** 判断帕鲁是否可 24h 夜行不断工（先天暗系/夜行物种，或携带夜行性/吸血鬼等不眠词条）。 */
export function isPalNocturnalWorker(
  pal: ParsedPalInstance,
  sp: PalSpecies | undefined,
  passiveMap: Map<string, PassiveSkill>
): boolean {
  if (sp?.isNocturnal) return true;
  return pal.passiveIds.some(
    (pid) => Boolean(passiveMap.get(pid)?.effects.grantsNocturnal) || /Nocturnal|NonSleep|Vampire/i.test(pid)
  );
}

/** 计算帕鲁自身被动词条的净工作速度加成百分比（排除仅对玩家生效的 Trainer/Player 啦啦队类词条）。 */
export function getPalWorkSpeedBonusPct(
  pal: ParsedPalInstance,
  passiveMap: Map<string, PassiveSkill>
): number {
  let pct = 0;
  for (const pid of pal.passiveIds) {
    if (/^(Trainer|Player)/i.test(pid)) continue;
    const eff = passiveMap.get(pid)?.effects.workSpeedPct;
    if (typeof eff === 'number') pct += eff;
  }
  return pct;
}

/** 判断帕鲁是否携带任何红色负面词条（用于筛选干净胚子/无负面打工宠）。 */
export function hasPalNegativePassive(
  pal: ParsedPalInstance,
  passiveMap: Map<string, PassiveSkill>
): boolean {
  return pal.passiveIds.some((pid) => passiveMap.get(pid)?.tier === 'negative');
}

/** 判断帕鲁是否具有任意应用技能书加成。 */
export function getPalWorkBookBonusTotal(pal: ParsedPalInstance): number {
  if (!pal.workSuitabilityBonus) return 0;
  let total = 0;
  for (const v of Object.values(pal.workSuitabilityBonus)) {
    if (typeof v === 'number' && v > 0) total += v;
  }
  return total;
}
