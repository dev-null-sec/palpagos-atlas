import type { PalSpecies, PassiveSkill, WorkSuitabilityType } from '../contracts/game-data';
import type { ParsedPalInstance } from '../contracts/save-schema';

export type PalShowcaseRole = 'combat' | 'work' | 'mount' | 'support' | 'breed';

const COMBAT_PASSIVE_WEIGHTS: Record<string, number> = {
  WorldTree_ATK: 38,
  WorldTree_ATK_DEF: 38,
  PAL_ALLAttack_up3: 36,
  Legend: 32,
  Invader: 30,
  EternalFlame: 30,
  Witch: 30,
  Salvation: 30,
  Nushi: 28,
  MutationPal_Immortal: 28,
  MutationPal_Mutant: 26,
  Deffence_up3: 24,
  WorldTree_DEF: 24,
  Vampire: 22,
  WorldTreeDragon: 30,
  SorajimaBoss: 30,
  VikingBoss: 28,
  GYM_BlueSkyDragon_otomo: 24,
  SnowTigerBeastman_otomo: 22,
  GYM_ElecPanda_Otomo: 22,
  GYM_MoonQueen_otomo: 20,
  CoolTimeReduction_Up_1: 26,
  Noukin: 26,
  PAL_ALLAttack_up2: 20,
  ElementBoost_Aqua_2_PAL: 22,
  ElementBoost_Dark_2_PAL: 22,
  ElementBoost_Dragon_2_PAL: 22,
  ElementBoost_Earth_2_PAL: 22,
  ElementBoost_Fire_2_PAL: 22,
  ElementBoost_Ice_2_PAL: 22,
  ElementBoost_Leaf_2_PAL: 22,
  ElementBoost_Normal_2_PAL: 22,
  ElementBoost_Thunder_2_PAL: 22,
  Deffence_up2: 14,
  Deffence_up2_2: 14,
  Rare: 14,
  PAL_ALLAttack_up1: 10,
  CoolTimeReduction_Up_2: 12,
};

const WORK_PASSIVE_WEIGHTS: Record<string, number> = {
  WorldTree_CraftSpeed: 42,
  CraftSpeed_up3: 38,
  CraftSpeed_up2: 28,
  PAL_CorporateSlave: 22,
  Vampire: 24,
  Nocturnal: 20,
  CraftSpeed_up1: 14,
  PAL_Sanity_Down_3: 18,
  PAL_FullStomach_Down_3: 18,
  WorldTree_Sanity: 18,
  WorldTree_FullStomach: 18,
  PAL_Sanity_Down_2: 12,
  PAL_FullStomach_Down_2: 12,
  WorkSuitabilityAddRank_MonsterFarm_2: 30,
  WorkSuitabilityAddRank_MonsterFarm_1: 20,
  MutationPal_Babysitter: 24,
  Test_PalEgg_HatchingSpeed_Up: 20,
  Rare: 12,
};

const MOUNT_PASSIVE_WEIGHTS: Record<string, number> = {
  WorldTree_MoveSpeed: 42,
  MoveSpeed_up_3: 38,
  Stamina_Up_3: 34,
  Legend: 24,
  MoveSpeed_up_2: 24,
  Stamina_Up_1: 20,
  SwimSpeed_up_3: 28,
  SwimSpeed_up_2: 18,
  RideJumpCount_Increase2: 26,
  RideJumpCount_Increase1: 18,
  GYM_BlueSkyDragon_otomo: 26,
  MoveSpeed_up_1: 12,
};

const SUPPORT_PASSIVE_IDS = new Set([
  'TrainerATK_UP_1',
  'TrainerDEF_UP_1',
  'ReloadSpeedUp_Passive',
  'PlayerSP_DecreaseRate_Passive',
  'TrainerMining_up1',
  'TrainerLogging_up1',
  'TrainerWorkSpeed_UP_1',
  'AutoHPRegeneRate_Passive',
  'SelfDeathAddItemDrop_up_3',
  'SelfDeathAddItemDrop_up_2',
]);

/** 去除 UE5 富文本标签（如 <Status_Up>免疫</>、<NumBlue_13>+20%</>） */
export function stripRichMarkup(text: string | undefined): string {
  if (!text) return '';
  return text
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getEffectiveWorkLevels(
  pal: ParsedPalInstance,
  species?: PalSpecies
): Array<{ work: WorkSuitabilityType; level: number }> {
  const result: Array<{ work: WorkSuitabilityType; level: number }> = [];
  if (!species) return result;
  const starBonus = pal.condensationStar >= 4 ? 1 : 0;
  for (const [workKey, baseLv] of Object.entries(species.workSuitability)) {
    if (!baseLv || baseLv <= 0) continue;
    const work = workKey as WorkSuitabilityType;
    const bookBonus = pal.workSuitabilityBonus?.[work] ?? 0;
    let passiveBonus = 0;
    if (work === 'MonsterFarm') {
      if (pal.passiveIds.includes('WorkSuitabilityAddRank_MonsterFarm_2')) passiveBonus = 2;
      else if (pal.passiveIds.includes('WorkSuitabilityAddRank_MonsterFarm_1')) passiveBonus = 1;
    }
    result.push({ work, level: Math.min(10, baseLv + starBonus + bookBonus + passiveBonus) });
  }
  result.sort((a, b) => b.level - a.level);
  return result;
}

export function getPalAtkIv(pal: ParsedPalInstance): number {
  return Math.max(pal.ivs.shot ?? 0, pal.ivs.melee ?? 0);
}

export function getPalAverageIv(pal: ParsedPalInstance): number {
  return Math.round((pal.ivs.hp + getPalAtkIv(pal) + pal.ivs.defense) / 3);
}

export function getPalIvGrade(pal: ParsedPalInstance): { grade: string; color: string } {
  const sum = pal.ivs.hp + getPalAtkIv(pal) + pal.ivs.defense;
  if (sum >= 295) return { grade: 'S+', color: '#68ffd8' };
  if (sum >= 270) return { grade: 'S', color: '#fcd34d' };
  if (sum >= 240) return { grade: 'A', color: '#38bdf8' };
  if (sum >= 195) return { grade: 'B', color: '#a7f3d0' };
  return { grade: 'C', color: '#94a3b8' };
}

export function scorePalForCombat(
  pal: ParsedPalInstance,
  passiveMap: Map<string, PassiveSkill>,
  species?: PalSpecies
): number {
  let combatPassivePts = 0;
  let pureMountPts = 0;
  let pureWorkPts = 0;
  let negCount = 0;

  for (const pid of pal.passiveIds) {
    const sk = passiveMap.get(pid);
    if (sk?.tier === 'negative') negCount += 1;
    const c = COMBAT_PASSIVE_WEIGHTS[pid] ?? 0;
    const m = pid === 'Legend' ? 0 : (MOUNT_PASSIVE_WEIGHTS[pid] ?? 0);
    const w = pid === 'Vampire' || pid === 'Rare' ? 0 : (WORK_PASSIVE_WEIGHTS[pid] ?? 0);
    combatPassivePts += c;
    pureMountPts += m;
    pureWorkPts += w;
    // Fallback for unlisted custom/new combat passives with positive combat effects (exclude negative, ForestBoss, and player-only buffs)
    if (
      c === 0 &&
      m === 0 &&
      w === 0 &&
      sk &&
      sk.tier !== 'negative' &&
      pid !== 'ForestBoss' &&
      !sk.tags.includes('player_buff') &&
      ((sk.effects.attackPct ?? 0) > 0 ||
        ((sk.effects.defensePct ?? 0) > 0 && (sk.effects.attackPct ?? 0) >= 0))
    ) {
      combatPassivePts += sk.tier === 'rainbow' ? 24 : sk.tier === 'gold' ? 14 : 6;
    }
  }

  // 若词条明显是纯跑图坐骑或纯打工胚子，直接压低战斗分，防止坐骑抢占“最强战力”
  let rolePenalty = 0;
  if (pureMountPts >= 40 && combatPassivePts <= 32) rolePenalty += 180;
  if (pureWorkPts >= 45 && combatPassivePts <= 20) rolePenalty += 180;

  const avgIv = (pal.ivs.hp + getPalAtkIv(pal) + pal.ivs.defense) / 3;
  const basePower = ((species?.baseAttack ?? 90) + (species?.baseHp ?? 90)) * 0.16;

  return (
    combatPassivePts * 2.1 +
    pal.awakeningTier * 70 +
    pal.condensationStar * 36 +
    (pal.isMutated ? 35 : 0) +
    avgIv * 1.05 +
    pal.level * 0.75 +
    basePower -
    negCount * 35 -
    rolePenalty
  );
}

export function scorePalForWork(
  pal: ParsedPalInstance,
  passiveMap: Map<string, PassiveSkill>,
  species?: PalSpecies
): number {
  let workPassivePts = 0;
  let negCount = 0;
  let hasNocturnal = Boolean(species?.isNocturnal);

  for (const pid of pal.passiveIds) {
    const sk = passiveMap.get(pid);
    if (sk?.tier === 'negative') negCount += 1;
    const w = WORK_PASSIVE_WEIGHTS[pid] ?? 0;
    workPassivePts += w;
    if (pid === 'Vampire' || pid === 'Nocturnal' || sk?.effects.grantsNocturnal) {
      hasNocturnal = true;
    }
    if (
      w === 0 &&
      sk &&
      sk.tier !== 'negative' &&
      ((sk.effects.workSpeedPct ?? 0) > 0 || (sk.effects.sanDropReducePct ?? 0) > 0)
    ) {
      workPassivePts += sk.tier === 'rainbow' ? 24 : sk.tier === 'gold' ? 14 : 6;
    }
  }

  const works = getEffectiveWorkLevels(pal, species);
  const topWorkLv = works[0]?.level ?? 0;
  const secondWorkLv = works[1]?.level ?? 0;

  // 没有任何打工词条且最高工种 < 3 的帕鲁不适合入选最强打工
  if (workPassivePts === 0 && topWorkLv < 3) return -999;

  return (
    workPassivePts * 2.4 +
    topWorkLv * 24 +
    secondWorkLv * 8 +
    (hasNocturnal ? 26 : 0) +
    pal.condensationStar * 22 +
    (pal.location.kind === 'base' ? 10 : 0) -
    negCount * 30
  );
}

export function scorePalForMount(
  pal: ParsedPalInstance,
  passiveMap: Map<string, PassiveSkill>
): number {
  let mountPassivePts = 0;
  let pureMountCount = 0;
  let negCount = 0;

  for (const pid of pal.passiveIds) {
    const sk = passiveMap.get(pid);
    if (sk?.tier === 'negative') negCount += 1;
    const m = MOUNT_PASSIVE_WEIGHTS[pid] ?? 0;
    mountPassivePts += m;
    if (m > 0 && pid !== 'Legend') pureMountCount += 1;
    if (
      m === 0 &&
      sk &&
      sk.tier !== 'negative' &&
      !sk.tags.includes('player_buff') &&
      (sk.effects.moveSpeedPct ?? 0) > 0
    ) {
      mountPassivePts += sk.tier === 'rainbow' ? 28 : sk.tier === 'gold' ? 16 : 8;
      pureMountCount += 1;
    }
  }

  // 必须至少带 1 条纯移速/耐力/跳跃词条（避免仅靠「传说」入选坐骑王）
  if (pureMountCount === 0) return -999;

  return (
    mountPassivePts * 2.6 +
    pureMountCount * 30 +
    pal.condensationStar * 24 +
    pal.level * 0.4 -
    negCount * 25
  );
}

export function detectPalRole(
  pal: ParsedPalInstance,
  passiveMap: Map<string, PassiveSkill>,
  species?: PalSpecies
): PalShowcaseRole {
  let combatPts = 0;
  let workPts = 0;
  let mountPts = 0;
  let supportPts = 0;

  for (const pid of pal.passiveIds) {
    const sk = passiveMap.get(pid);
    if (SUPPORT_PASSIVE_IDS.has(pid)) supportPts += 28;
    combatPts += COMBAT_PASSIVE_WEIGHTS[pid] ?? 0;
    workPts += WORK_PASSIVE_WEIGHTS[pid] ?? 0;
    mountPts += pid === 'Legend' ? 12 : (MOUNT_PASSIVE_WEIGHTS[pid] ?? 0);
    if (sk?.id === 'Test_PalEgg_HatchingSpeed_Up' || sk?.id === 'MutationPal_Babysitter') {
      workPts += 10;
    }
  }

  if (supportPts >= 50 && combatPts < 40) return 'support';
  if (mountPts >= 56 && mountPts >= combatPts) return 'mount';
  if (workPts >= 45 && workPts >= combatPts) return 'work';
  if (combatPts >= 36) return 'combat';
  if (workPts >= 24 && (getEffectiveWorkLevels(pal, species)[0]?.level ?? 0) >= 3) return 'work';
  if (mountPts >= 28) return 'mount';
  if (supportPts >= 28) return 'support';
  return pal.condensationStar >= 3 || getPalAverageIv(pal) >= 85 ? 'combat' : 'breed';
}

export interface HallOfFameSelection {
  combatAce: ParsedPalInstance | null;
  workAce: ParsedPalInstance | null;
  mountAce: ParsedPalInstance | null;
}

/**
 * 选出仓库三项之最（最强战力 / 最强打工 / 最强坐骑），严格按定位独立评分并按物种去重。
 */
export type SpeciesGetter = { get(id: string): PalSpecies | undefined };

export function selectHallOfFamePals(
  pals: ParsedPalInstance[],
  passiveMap: Map<string, PassiveSkill>,
  speciesMap: SpeciesGetter
): HallOfFameSelection {
  if (pals.length === 0) {
    return { combatAce: null, workAce: null, mountAce: null };
  }

  const usedSpecies = new Set<string>();
  const usedIds = new Set<string>();

  const pickBest = (
    scorer: (p: ParsedPalInstance) => number,
    allowSameSpeciesFallback = false
  ): ParsedPalInstance | null => {
    const scored = pals
      .filter((p) => !usedIds.has(p.instanceId))
      .map((p) => ({ pal: p, score: scorer(p) }))
      .filter((x) => x.score > -500)
      .sort((a, b) => b.score - a.score);

    const distinct = scored.find((x) => !usedSpecies.has(x.pal.speciesId.toLowerCase()));
    const chosen = distinct ?? (allowSameSpeciesFallback ? scored[0] : undefined);
    if (!chosen) return null;
    usedIds.add(chosen.pal.instanceId);
    usedSpecies.add(chosen.pal.speciesId.toLowerCase());
    return chosen.pal;
  };

  // 先选坐骑王（特征最明确，防止高星移速坐骑干扰其他位置），再选战斗王与打工王
  const mountAce = pickBest((p) => scorePalForMount(p, passiveMap));
  const combatAce = pickBest(
    (p) => scorePalForCombat(p, passiveMap, speciesMap.get(p.speciesId)),
    true
  );
  const workAce = pickBest(
    (p) => scorePalForWork(p, passiveMap, speciesMap.get(p.speciesId)),
    true
  );

  return { combatAce, workAce, mountAce };
}

/**
 * 优先取玩家真实随身 5 帕阵容；若随身为空（例如联机刚下线），自动从仓库取前 5 只不同物种的高评分战力补位。
 */
export function selectPartyOrFallback(
  pals: ParsedPalInstance[],
  passiveMap: Map<string, PassiveSkill>,
  speciesMap: SpeciesGetter
): { pals: ParsedPalInstance[]; isRealParty: boolean } {
  const realParty = pals
    .filter((p) => p.location.kind === 'party')
    .sort((a, b) => (a.location.boxSlot ?? 99) - (b.location.boxSlot ?? 99))
    .slice(0, 5);
  if (realParty.length > 0) {
    return { pals: realParty, isRealParty: true };
  }

  const sorted = [...pals].sort(
    (a, b) =>
      scorePalForCombat(b, passiveMap, speciesMap.get(b.speciesId)) -
      scorePalForCombat(a, passiveMap, speciesMap.get(a.speciesId))
  );
  const picked: ParsedPalInstance[] = [];
  const seenSpecies = new Set<string>();
  for (const p of sorted) {
    if (picked.length >= 5) break;
    const key = p.speciesId.toLowerCase();
    if (seenSpecies.has(key)) continue;
    seenSpecies.add(key);
    picked.push(p);
  }
  return { pals: picked, isRealParty: false };
}
