import type { GameDataBundle, SupremeBossAuditProfile } from '../contracts/game-data.ts';
import type { ParsedPalInstance } from '../contracts/save-schema.ts';
import type { SupremeReadinessResult } from '../contracts/workers.ts';
import { buildSpeciesLookup } from '../workers/base-audit.core.ts';
import { getElementLabel } from './work-icons.ts';
import { TRAP_SKILL_LIST } from '../data/skill-meta.ts';

const COMBAT_PASSIVE_EXPLICIT_IDS = new Set<string>([
  'WorldTree_ATK',
  'WorldTree_ATK_DEF',
  'WorldTree_DEF',
  'WorldTreeDragon',
  'MutationPal_Immortal',
  'MutationPal_Mutant',
  'MutationPal_ExplosionResist',
  'PAL_ALLAttack_up3',
  'PAL_ALLAttack_up2',
  'PAL_ALLAttack_up1',
  'Deffence_up3',
  'Deffence_up2',
  'Deffence_up2_2',
  'Deffence_up1',
  'Legend',
  'Witch',
  'EternalFlame',
  'Invader',
  'Salvation',
  'Nushi',
  'MiniNushi',
  'Vampire',
  'CoolTimeReduction_Up_1',
  'CoolTimeReduction_Up_2',
  'Noukin',
  'PAL_oraora',
  'PAL_sadist',
  'PAL_rude',
  'Rare',
  'Alien',
]);

const NON_COMBAT_WORK_PASSIVE_IDS = new Set<string>([
  'WorldTree_CraftSpeed',
  'WorldTree_MoveSpeed',
  'WorldTree_FullStomach',
  'WorldTree_Sanity',
  'CraftSpeed_up3',
  'CraftSpeed_up2',
  'CraftSpeed_up1',
  'PAL_CorporateSlave',
  'WorkSuitabilityAddRank_MonsterFarm_2',
  'WorkSuitabilityAddRank_MonsterFarm_1',
  'MutationPal_Babysitter',
  'MoveSpeed_up_3',
  'MoveSpeed_up_2',
  'Stamina_Up_3',
  'SwimSpeed_up_3',
  'PAL_FullStomach_Down_3',
  'PAL_Sanity_Down_3',
  'SelfDeathAddItemDrop_up_3',
]);

const PURE_WORK_SPEED_PASSIVES = new Set<string>([
  'WorldTree_CraftSpeed',
  'CraftSpeed_up3',
  'CraftSpeed_up2',
  'CraftSpeed_up1',
  'PAL_CorporateSlave',
]);

const NON_COMBAT_SPECIAL_PASSIVES = new Set<string>(['ForestBoss', 'PAL_masochist']);

const TRAP_SKILL_ID_SET = new Set<string>(TRAP_SKILL_LIST.map((s) => s.id.toLowerCase()));

function isTrueCombatPassive(
  pid: string,
  passiveMap: Map<string, { id: string; tier: string; tags: string[]; effects?: { attackPct?: number } }>
): boolean {
  if (NON_COMBAT_WORK_PASSIVE_IDS.has(pid) || NON_COMBAT_SPECIAL_PASSIVES.has(pid)) return false;
  if (COMBAT_PASSIVE_EXPLICIT_IDS.has(pid)) return true;
  if (pid.startsWith('ElementBoost_') || pid.startsWith('ElementResist_')) return true;
  const pk = passiveMap.get(pid) ?? passiveMap.get(pid.toLowerCase());
  if (!pk || pk.tier === 'negative') return false;
  if (pk.tags.includes('work_speed') && !pk.tags.includes('attack')) return false;
  if ((pk.effects?.attackPct ?? 0) < 0) return false;
  return pk.tags.includes('attack') || pk.tags.includes('defense');
}

/**
 * 1.1「霸」难度与石板团本备战审计
 * - 严格区分战斗词条与打工/移速虹词（杜绝把「恶魔之手/卓绝技艺」误判为战斗词条）
 * - 同时识别本体属性克制与技能果实克制，并对「超自爆/僵直光束」等陷阱主动技扣分预警
 * - 区分「随身 5 帕攻坚（Supreme_）」与「据点 15 帕团本军团（Raid_）」
 */
export function auditSupremeBossReadiness(
  boss: SupremeBossAuditProfile,
  ownedPals: ParsedPalInstance[],
  gameData: Pick<GameDataBundle, 'species'> & Partial<Pick<GameDataBundle, 'passives' | 'activeSkills'>>
): SupremeReadinessResult {
  const spMap = buildSpeciesLookup(gameData.species);
  const passiveMap = new Map(
    (gameData.passives ?? []).flatMap((p) => [
      [p.id, p] as const,
      [p.id.toLowerCase(), p] as const,
    ])
  );
  const activeSkillMap = new Map(
    (gameData.activeSkills ?? []).flatMap((s) => [
      [s.id, s] as const,
      [s.id.toLowerCase(), s] as const,
    ])
  );
  const isRaidArmy = boss.id.startsWith('Raid_');
  const encounterMode: 'party' | 'raid_army' = isRaidArmy ? 'raid_army' : 'party';
  const recommendedRosterSize = isRaidArmy ? 15 : 5;
  const requireAwakening = !isRaidArmy && boss.minAwakeningTier > 0;

  const dedupedPals = Array.from(
    ownedPals
      .reduce((acc, pal) => {
        const key = (pal.instanceId || `${pal.speciesId}:${acc.size}`).toLowerCase();
        const existing = acc.get(key);
        if (!existing || (existing.location?.kind === 'global_storage' && pal.location?.kind !== 'global_storage')) {
          acc.set(key, pal);
        }
        return acc;
      }, new Map<string, ParsedPalInstance>())
      .values()
  );

  const scored = dedupedPals.map((pal) => {
    const sp = spMap.get(pal.speciesId);
    const passedChecks: string[] = [];
    const gaps: string[] = [];
    const trapSkillIds: string[] = [];
    let score = 0;

    const cleanSkills = (pal.equippedActiveSkills ?? []).map((raw) =>
      raw.replace(/^EPalWazaID::/i, '').trim()
    );
    const resolvedSkills = cleanSkills.map((id) => activeSkillMap.get(id) ?? activeSkillMap.get(id.toLowerCase()));
    const hasSpeciesCounter = Boolean(sp && sp.elements.some((el) => boss.counterElements.includes(el)));
    const hasSkillCounter = resolvedSkills.some(
      (sk) => sk && sk.element !== 'None' && boss.counterElements.includes(sk.element)
    );

    if (boss.counterElements.length === 0) {
      passedChecks.push('无属性弱点 · 泛用直伤');
      score += 24;
    } else if (hasSpeciesCounter) {
      passedChecks.push(hasSkillCounter ? '本体+配招双克制' : '属性克制');
      score += 28;
    } else if (hasSkillCounter) {
      passedChecks.push('技能果实克制');
      score += 20;
    } else {
      const counterZh = boss.counterElements.map((el) => getElementLabel(el, 'zh')).join(' / ');
      gaps.push(`缺少克制输出（推荐 ${counterZh} 或吃克制果实）`);
    }

    if (pal.level >= boss.recommendedLevel - 5) {
      passedChecks.push(`Lv.${pal.level}`);
      score += 22;
    } else {
      gaps.push(`等级偏低（Lv.${pal.level}/${boss.recommendedLevel}）`);
    }

    if (pal.condensationStar >= boss.minCondensationStar) {
      passedChecks.push(`${pal.condensationStar}星浓缩`);
      score += 18;
    } else {
      gaps.push(`浓缩不足（${pal.condensationStar}/${boss.minCondensationStar}星）`);
    }

    if (!requireAwakening || pal.awakeningTier >= boss.minAwakeningTier) {
      if (pal.awakeningTier > 0) passedChecks.push(`觉醒+${pal.awakeningTier}`);
      score += 12;
    } else {
      gaps.push(`未觉醒（世界树「霸」首领建议完成觉醒）`);
    }

    const avgIv = Math.round((pal.ivs.hp + Math.max(pal.ivs.shot, pal.ivs.melee) + pal.ivs.defense) / 3);
    if (avgIv >= 80) {
      passedChecks.push(`高个体 IV ${avgIv}`);
      score += 10;
    } else if (avgIv < 60) {
      gaps.push(`个体偏低（均值 ${avgIv}）`);
    } else {
      score += 5;
    }

    const combatPassiveCount = pal.passiveIds.filter((pid) => isTrueCombatPassive(pid, passiveMap)).length;
    if (combatPassiveCount >= 3) {
      passedChecks.push(`${combatPassiveCount} 条战斗词条`);
      score += 10;
    } else if (combatPassiveCount === 2) {
      passedChecks.push('2 条战斗词条');
      score += 7;
    } else if (combatPassiveCount === 1) {
      score += 3;
      gaps.push('战斗词条偏少（仅 1 条）');
    } else {
      gaps.push('缺少战斗词条（注意区分打工/移速词条）');
    }

    const workPassiveCount = pal.passiveIds.filter((pid) => PURE_WORK_SPEED_PASSIVES.has(pid)).length;
    const isWorkerBuild = workPassiveCount >= 2;
    if (isWorkerBuild) {
      gaps.push(`打工配装（含 ${workPassiveCount} 条工速词条，非战斗主力）`);
      score = Math.max(0, score - 32);
    }

    for (const skId of cleanSkills) {
      if (TRAP_SKILL_ID_SET.has(skId.toLowerCase())) {
        trapSkillIds.push(skId);
      }
    }
    if (trapSkillIds.length > 0) {
      const trapNames = trapSkillIds
        .map((id) => activeSkillMap.get(id)?.nameZh ?? activeSkillMap.get(id.toLowerCase())?.nameZh ?? id)
        .join('、');
      gaps.push(`含陷阱技（${trapNames}，建议换果实）`);
      score = Math.max(0, score - 12 * trapSkillIds.length);
    }

    if (pal.isMutated) {
      passedChecks.push(pal.mutationTag ? `突变·${pal.mutationTag}` : '已突变');
      score = Math.min(100, score + 6);
    }

    return { pal, score: Math.min(100, score), passedChecks, gaps, trapSkillIds, isWorkerBuild };
  });

  scored.sort((a, b) => b.score - a.score || b.pal.level - a.pal.level);
  const top = scored.slice(0, recommendedRosterSize);
  const readyCount = top.filter((c) => !c.isWorkerBuild && c.score >= 70).length;
  const readyThreshold = isRaidArmy ? 10 : 2;

  return {
    boss,
    encounterMode,
    recommendedRosterSize,
    overallReady: readyCount >= readyThreshold,
    readyCount,
    candidates: top.map(({ isWorkerBuild: _isWorkerBuild, ...rest }) => rest),
  };
}
