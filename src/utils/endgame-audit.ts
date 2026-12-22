import type { GameDataBundle, PassiveSkill } from '../contracts/game-data.ts';
import type { ParsedPalInstance } from '../contracts/save-schema.ts';
import { buildSpeciesLookup } from '../workers/base-audit.core.ts';
import { TRAP_SKILL_LIST } from '../data/skill-meta.ts';
import type {
  CompSlotRole,
  EndgameBossEntry,
  EndgameCompSlot,
  EndgameCompTemplate,
  EndgameDifficultyTier,
} from '../data/endgame-bosses.ts';
import { getElementLabel } from './work-icons.ts';

const TRAP_SKILL_ID_SET = new Set<string>(TRAP_SKILL_LIST.map((s) => s.id));

/** 主C真战斗输出/生存词条（严格剔除打工/移速/省粮虹词） */
const DPS_COMBAT_PASSIVES = new Set<string>([
  'WorldTree_ATK',
  'WorldTree_ATK_DEF',
  'WorldTree_DEF',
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

/** 人形帕鲁体系后台拐词条（突袭/铁壁/装填/特殊体质/移速保命） */
const PLAYER_BUFFER_PASSIVES = new Set<string>([
  'TrainerATK_UP_1',
  'TrainerDEF_UP_1',
  'ReloadSpeedUp_Passive',
  'MutationPal_Mutant',
  'TrainerWorkSpeed_UP_1',
  'TrainerMining_up1',
  'TrainerLogging_up1',
]);

/** 纯打工工速词条集合（携 ≥2 条视为基地打工胚子，严禁误判为团本/终局战斗主力达标！） */
const PURE_WORK_SPEED_PASSIVES = new Set<string>([
  'WorldTree_CraftSpeed',
  'CraftSpeed_up3',
  'CraftSpeed_up2',
  'CraftSpeed_up1',
  'PAL_CorporateSlave',
]);

/** 帕鲁体系后台保命/防暴毙词条 */
const PAL_SUPPORT_PASSIVES = new Set<string>([
  'WorldTree_DEF',
  'Deffence_up3',
  'Deffence_up2',
  'Deffence_up2_2',
  'MutationPal_Mutant',
  'MutationPal_Immortal',
  'MutationPal_ExplosionResist',
  'TrainerDEF_UP_1',
  'Legend',
  'Vampire',
]);

const WORK_ONLY_PASSIVES = new Set<string>([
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
]);

const T0_FRUIT_SKILL_IDS = new Set<string>([
  'HolyBlast',
  'FlameFunnel',
  'AirBlade',
  'IceAge',
  'Psychokinesis',
  'DarkLegion',
  'WallSplash',
  'SeaGush',
  'RangeThunder',
  'RockBeat',
]);

function isDpsCombatPassive(pid: string, passiveMap: Map<string, PassiveSkill>): boolean {
  if (WORK_ONLY_PASSIVES.has(pid)) return false;
  if (DPS_COMBAT_PASSIVES.has(pid)) return true;
  if (pid.startsWith('ElementBoost_') || pid.startsWith('ElementResist_')) return true;
  const pk = passiveMap.get(pid);
  if (!pk || pk.tier === 'negative') return false;
  if (pk.tags.includes('work_speed') && !pk.tags.includes('attack')) return false;
  return pk.tags.includes('attack') || pk.tags.includes('defense');
}

function isRainbowCombatPassive(pid: string, passiveMap: Map<string, PassiveSkill>): boolean {
  if (!isDpsCombatPassive(pid, passiveMap)) return false;
  return passiveMap.get(pid)?.tier === 'rainbow';
}

function avgPalIv(pal: ParsedPalInstance): number {
  return Math.round((pal.ivs.hp + Math.max(pal.ivs.shot, pal.ivs.melee) + pal.ivs.defense) / 3);
}

function cleanActiveSkills(pal: ParsedPalInstance): string[] {
  return (pal.equippedActiveSkills ?? []).map((raw) => raw.replace(/^EPalWazaID::/i, '').trim());
}

export interface AuditedCompSlot {
  slot: EndgameCompSlot;
  matchedPal: ParsedPalInstance | null;
  matchedViaAlt: boolean;
  score: number;
  ready: boolean;
  passedChecks: string[];
  gaps: string[];
  trapSkillIds: string[];
}

export interface AuditedPartyCompResult {
  comp: EndgameCompTemplate;
  compScore: number;
  ownedSlotCount: number;
  readySlotCount: number;
  slots: AuditedCompSlot[];
}

export interface PartyBossAuditReport {
  mode: 'party';
  boss: EndgameBossEntry;
  tier: EndgameDifficultyTier;
  verdictLevel: 'ready' | 'close' | 'early' | 'far';
  verdictLabelZh: string;
  verdictDetailZh: string;
  comps: AuditedPartyCompResult[];
  bestCompIndex: number;
}

export interface AuditedRaidFighter {
  pal: ParsedPalInstance;
  score: number;
  bucket: 'ready' | 'partial' | 'weak';
  passedChecks: string[];
  gaps: string[];
  trapSkillIds: string[];
  phaseMatchZh: string;
}

export interface RaidArmyAuditReport {
  mode: 'raid_army';
  boss: EndgameBossEntry;
  tier: EndgameDifficultyTier;
  verdictLevel: 'ready' | 'close' | 'early' | 'far';
  verdictLabelZh: string;
  verdictDetailZh: string;
  targetRosterSize: number;
  readyCount: number;
  partialCount: number;
  weakCount: number;
  backupReadyCount: number;
  speciesSummary: Array<{ speciesId: string; count: number }>;
  roster: AuditedRaidFighter[];
}

export type EndgameBossAuditReport = PartyBossAuditReport | RaidArmyAuditReport;

function gradePalForRole(
  pal: ParsedPalInstance,
  role: CompSlotRole,
  minStar: number,
  tier: EndgameDifficultyTier,
  passiveMap: Map<string, PassiveSkill>,
  activeSkillMap: Map<string, { id: string; nameZh: string }>
): { score: number; ready: boolean; passedChecks: string[]; gaps: string[]; trapSkillIds: string[] } {
  const passedChecks: string[] = [];
  const gaps: string[] = [];
  const trapSkillIds: string[] = [];
  let score = 0;

  const cleanSkills = cleanActiveSkills(pal);
  for (const skId of cleanSkills) {
    if (TRAP_SKILL_ID_SET.has(skId)) trapSkillIds.push(skId);
  }

  if (role === 'dps_pal') {
    const workPassiveCount = pal.passiveIds.filter((id) => PURE_WORK_SPEED_PASSIVES.has(id)).length;
    const isWorkerBuild = workPassiveCount >= 2;
    // 1. 等级 (24分)
    if (pal.level >= tier.minPalLevel) {
      passedChecks.push(`Lv.${pal.level}`);
      score += 24;
    } else if (pal.level >= tier.minPalLevel - 6) {
      score += 12;
      gaps.push(`差满级（Lv.${pal.level}/${tier.minPalLevel}）`);
    } else {
      gaps.push(`等级差距大（Lv.${pal.level}/${tier.minPalLevel}）`);
    }

    // 2. 浓缩星级 (20分)
    const reqStar = Math.max(minStar, tier.minDpsStar);
    if (pal.condensationStar >= reqStar) {
      passedChecks.push(`${pal.condensationStar}★ 满配`);
      score += 20;
    } else {
      score += Math.round((pal.condensationStar / Math.max(1, reqStar)) * 10);
      gaps.push(`浓缩不足（${pal.condensationStar}/${reqStar}★）`);
    }

    // 3. 战斗词条 + 虹词深度 (26分 —— 专门区分刚满 80 与大后期成品)
    const combatCount = pal.passiveIds.filter((id) => isDpsCombatPassive(id, passiveMap)).length;
    const rainbowCombatCount = pal.passiveIds.filter((id) => isRainbowCombatPassive(id, passiveMap)).length;
    if (combatCount >= tier.minCombatPassives) {
      passedChecks.push(`${combatCount} 条战斗词条`);
      score += 16;
    } else {
      score += Math.min(10, combatCount * 4);
      gaps.push(`战斗词条不足（${combatCount}/${tier.minCombatPassives} 条）`);
    }

    if (tier.minRainbowCombatPassives > 0) {
      if (rainbowCombatCount >= tier.minRainbowCombatPassives) {
        passedChecks.push(`${rainbowCombatCount} 条战斗虹词`);
        score += 10;
      } else {
        score += Math.min(5, rainbowCombatCount * 3);
        gaps.push(`缺高阶战斗虹词（${rainbowCombatCount}/${tier.minRainbowCombatPassives}）`);
      }
    } else {
      score += 10;
    }

    // 4. 个体值 IV (16分)
    const iv = avgPalIv(pal);
    if (iv >= tier.minDpsIv) {
      passedChecks.push(`高个体 IV ${iv}`);
      score += 16;
    } else if (iv >= tier.minDpsIv - 15) {
      score += 8;
      gaps.push(`个体偏低（均值 ${iv}，建议 ≥${tier.minDpsIv}）`);
    } else {
      gaps.push(`个体过低（均值 ${iv}，需吃果实拉高）`);
    }

    // 5. 觉醒/突变 (14分)
    if (tier.minAwakeningTier <= 0 || pal.awakeningTier >= tier.minAwakeningTier) {
      if (pal.awakeningTier > 0) passedChecks.push(`觉醒+${pal.awakeningTier}`);
      score += 14;
    } else {
      gaps.push('未觉醒（高难/【霸】核心主C需完成觉醒）');
    }

    if (trapSkillIds.length > 0) {
      const names = trapSkillIds.map((id) => activeSkillMap.get(id)?.nameZh ?? id).join('、');
      gaps.push(`含陷阱技（${names}）`);
      score = Math.max(0, score - 14 * trapSkillIds.length);
    }

    if (isWorkerBuild) {
      gaps.push(`打工配装（含 ${workPassiveCount} 条工速词条，需换战斗词条）`);
      score = Math.max(0, score - 32);
    }

    const ready =
      !isWorkerBuild &&
      score >= 82 &&
      pal.level >= tier.minPalLevel &&
      pal.condensationStar >= reqStar &&
      combatCount >= tier.minCombatPassives &&
      rainbowCombatCount >= tier.minRainbowCombatPassives &&
      trapSkillIds.length === 0;
    return { score: Math.min(100, score), ready, passedChecks, gaps, trapSkillIds };
  }

  if (role === 'player_buffer') {
    // 人形帕鲁后台拐：最核心是 4★ 浓缩（决定 +80%/+20%/+50%/+40% 伙伴技倍率）+ 玩家增益词条（突袭/铁壁/装填/特殊体质）
    if (pal.condensationStar >= minStar) {
      passedChecks.push(`${pal.condensationStar}★ 满级伙伴光环`);
      score += 48;
    } else {
      score += Math.round((pal.condensationStar / Math.max(1, minStar)) * 26);
      gaps.push(`浓缩未满（${pal.condensationStar}/${minStar}★，直接影响增伤倍率）`);
    }

    const bufCount = pal.passiveIds.filter((id) => PLAYER_BUFFER_PASSIVES.has(id)).length;
    const reqBuf = tier.key === 'normal' ? 2 : 3;
    if (bufCount >= reqBuf) {
      passedChecks.push(`${bufCount} 条玩家增益词条`);
      score += 36;
    } else if (bufCount > 0) {
      score += bufCount * 10;
      gaps.push(`玩家增益词条不足（${bufCount}/${reqBuf}，推荐突袭/铁壁/装填/特殊体质）`);
    } else {
      gaps.push('缺少突袭/铁壁/装填/特殊体质等玩家光环词条');
    }

    if (pal.level >= Math.min(70, tier.minPalLevel - 5)) {
      passedChecks.push(`Lv.${pal.level}`);
      score += 16;
    } else {
      score += 8;
      gaps.push(`等级偏低（Lv.${pal.level}，放出来转属易被秒）`);
    }

    const ready = score >= 80 && pal.condensationStar >= minStar;
    return { score: Math.min(100, score), ready, passedChecks, gaps, trapSkillIds: [] };
  }

  // pal_support（波鲁杰克斯/蛊刺妖/吓丝妮/兔绣袖/艾基鲁迦等后台保命增伤拐）
  if (pal.condensationStar >= minStar) {
    passedChecks.push(`${pal.condensationStar}★ 满级光环`);
    score += 46;
  } else {
    score += Math.round((pal.condensationStar / Math.max(1, minStar)) * 24);
    gaps.push(`浓缩不足（${pal.condensationStar}/${minStar}★，光环倍率未拉满）`);
  }

  const defCount = pal.passiveIds.filter((id) => PAL_SUPPORT_PASSIVES.has(id)).length;
  const reqDef = tier.key === 'normal' ? 1 : 2;
  if (defCount >= reqDef) {
    passedChecks.push(`${defCount} 条保命/防词条`);
    score += 30;
  } else {
    score += defCount * 10;
    gaps.push(`保命词条偏少（${defCount}/${reqDef}，建议守护圣盾/金刚/特殊体质）`);
  }

  if (pal.level >= Math.min(75, tier.minPalLevel - 4)) {
    passedChecks.push(`Lv.${pal.level}`);
    score += 24;
  } else {
    score += 10;
    gaps.push(`等级偏低（Lv.${pal.level}）`);
  }

  const ready = score >= 78 && pal.condensationStar >= minStar;
  return { score: Math.min(100, score), ready, passedChecks, gaps, trapSkillIds: [] };
}

export function auditEndgameBoss(
  boss: EndgameBossEntry,
  tierKey: EndgameDifficultyTier['key'],
  ownedPals: ParsedPalInstance[],
  gameData: Pick<GameDataBundle, 'species'> & Partial<Pick<GameDataBundle, 'passives' | 'activeSkills'>>
): EndgameBossAuditReport {
  const tier = boss.tiers.find((t) => t.key === tierKey) ?? boss.tiers[0];
  const spMap = buildSpeciesLookup(gameData.species);
  const passiveMap = new Map((gameData.passives ?? []).map((p) => [p.id, p]));
  const activeSkillMap = new Map(
    (gameData.activeSkills ?? []).flatMap((s) => [
      [s.id, s] as const,
      [s.id.toLowerCase(), s] as const,
    ])
  );
  // 跨世界全局箱（global_storage）与存档本体共享同一 instanceId，统一去重并优先保留本体实例
  const dedupedPals = Array.from(
    ownedPals
      .reduce((acc, pal) => {
        const key = pal.instanceId || `${pal.speciesId}:${acc.size}`;
        const existing = acc.get(key);
        if (!existing || (existing.location?.kind === 'global_storage' && pal.location?.kind !== 'global_storage')) {
          acc.set(key, pal);
        }
        return acc;
      }, new Map<string, ParsedPalInstance>())
      .values()
  );

  // ==================== 模式 A：随身 5 帕体系化审计（高难塔主 / 世界树与【霸】终局） ====================
  if (boss.encounterMode === 'party') {
    const byCanonical = new Map<string, ParsedPalInstance[]>();
    for (const p of dedupedPals) {
      const canon = spMap.get(p.speciesId)?.id ?? p.speciesId;
      const arr = byCanonical.get(canon);
      if (arr) arr.push(p);
      else byCanonical.set(canon, [p]);
    }

    const comps: AuditedPartyCompResult[] = (tier.recommendedComps ?? []).map((comp) => {
      const usedInstanceIds = new Set<string>();
      const slots: AuditedCompSlot[] = comp.slots.map((slot) => {
        const primaryPool = (byCanonical.get(slot.speciesId) ?? []).filter((p) => !usedInstanceIds.has(p.instanceId));
        let matchedViaAlt = false;
        let pool = primaryPool;
        if (pool.length === 0 && slot.altSpeciesIds && slot.altSpeciesIds.length > 0) {
          const altPool: ParsedPalInstance[] = [];
          for (const altId of slot.altSpeciesIds) {
            for (const p of byCanonical.get(altId) ?? []) {
              if (!usedInstanceIds.has(p.instanceId)) altPool.push(p);
            }
          }
          if (altPool.length > 0) {
            pool = altPool;
            matchedViaAlt = true;
          }
        }

        if (pool.length === 0) {
          return {
            slot,
            matchedPal: null,
            matchedViaAlt: false,
            score: 0,
            ready: false,
            passedChecks: [],
            gaps: ['仓库未持有该体系槽位帕鲁'],
            trapSkillIds: [],
          };
        }

        // 挑该槽位评分最高的一只实宠，且同一实例不重复分配给两槽
        let bestPal = pool[0];
        let bestEval = gradePalForRole(bestPal, slot.role, slot.minStar, tier, passiveMap, activeSkillMap);
        for (let i = 1; i < pool.length; i++) {
          const ev = gradePalForRole(pool[i], slot.role, slot.minStar, tier, passiveMap, activeSkillMap);
          if (ev.score > bestEval.score || (ev.score === bestEval.score && pool[i].level > bestPal.level)) {
            bestPal = pool[i];
            bestEval = ev;
          }
        }
        usedInstanceIds.add(bestPal.instanceId);

        return {
          slot,
          matchedPal: bestPal,
          matchedViaAlt,
          score: bestEval.score,
          ready: bestEval.ready,
          passedChecks: matchedViaAlt ? ['替补位顶替', ...bestEval.passedChecks] : bestEval.passedChecks,
          gaps: bestEval.gaps,
          trapSkillIds: bestEval.trapSkillIds,
        };
      });

      const ownedSlotCount = slots.filter((s) => s.matchedPal !== null).length;
      const readySlotCount = slots.filter((s) => s.ready).length;
      const compScore = Math.round(slots.reduce((sum, s) => sum + s.score, 0) / Math.max(1, slots.length));
      return { comp, compScore, ownedSlotCount, readySlotCount, slots };
    });

    let bestCompIndex = 0;
    for (let i = 1; i < comps.length; i++) {
      if (
        comps[i].readySlotCount > comps[bestCompIndex].readySlotCount ||
        (comps[i].readySlotCount === comps[bestCompIndex].readySlotCount &&
          comps[i].compScore > comps[bestCompIndex].compScore)
      ) {
        bestCompIndex = i;
      }
    }

    const best = comps[bestCompIndex];
    const isExtremeTier = tier.key === 'supreme' || (tier.key === 'hard' && tier.bossLevel >= 100);
    let verdictLevel: PartyBossAuditReport['verdictLevel'] = 'far';
    let verdictLabelZh = '差距较大 · 暂不建议硬闯';
    let verdictDetailZh = '';

    if (best && best.readySlotCount >= 5 && best.compScore >= 85) {
      verdictLevel = 'ready';
      verdictLabelZh = isExtremeTier ? '体系成型 · 核对满魂/金装即可开荒' : '体系就绪 · 可直接挑战';
      verdictDetailZh = `最优体系「${best.comp.labelZh}」已凑齐 5/5 达标槽位（均分 ${best.compScore}%）；请核对下方满魂、防具与料理即可进场。`;
    } else if (best && best.readySlotCount >= 3 && best.compScore >= 68) {
      verdictLevel = 'close';
      verdictLabelZh = '接近成型 · 补齐缺口槽位即可冲刺';
      verdictDetailZh = `最优体系「${best.comp.labelZh}」已有 ${best.readySlotCount}/5 槽位达标（拥有 ${best.ownedSlotCount}/5）；按下方红标补满星级/词条即可尝试。`;
    } else if (best && best.ownedSlotCount >= 3 && best.compScore >= 45) {
      verdictLevel = 'early';
      verdictLabelZh = isExtremeTier ? '尚处过渡期 · 距高难/【霸】差距明显' : '体系初具雏形 · 仍需练级与浓缩';
      verdictDetailZh = isExtremeTier
        ? `当前虽已凑出 ${best.ownedSlotCount}/5 物种，但仅 ${best.readySlotCount}/5 达标——${tier.labelZh}（Lv.${tier.bossLevel} · ${tier.hpLabelZh}）属于大后期究极成品考，建议先刷普通版与高难塔主积累满魂与虹词。`
        : `已拥有 ${best.ownedSlotCount}/5 槽位但达标仅 ${best.readySlotCount}/5，优先补齐 4★ 浓缩与核心词条后再进场。`;
    } else {
      verdictLevel = 'far';
      verdictLabelZh = isExtremeTier ? '大后期终局考 · 当前差距较大' : '缺少核心体系成员';
      verdictDetailZh = best
        ? `推荐体系「${best.comp.labelZh}」目前仅持有 ${best.ownedSlotCount}/5、达标 ${best.readySlotCount}/5；点击缺口槽位可直接跳「配种计算器」定向补齐。`
        : '当前仓库暂无匹配该难度的成型体系。';
    }

    return {
      mode: 'party',
      boss,
      tier,
      verdictLevel,
      verdictLabelZh,
      verdictDetailZh,
      comps,
      bestCompIndex,
    };
  }

  // ==================== 模式 B：石板团本 15 帕据点军团审计（区分普通 vs【极】） ====================
  const targetRosterSize = 15;
  const phase1Counters = new Set(boss.counterElements);
  const phase2Counters = new Set(boss.phase2CounterElements ?? []);
  const allCounters = new Set([...boss.counterElements, ...(boss.phase2CounterElements ?? [])]);
  const recommendedArmySet = new Set((tier.recommendedArmySpecies ?? []).map((x) => x.speciesId));

  const scoredFighters: AuditedRaidFighter[] = dedupedPals.map((pal) => {
    const sp = spMap.get(pal.speciesId);
    const canonId = sp?.id ?? pal.speciesId;
    const passedChecks: string[] = [];
    const gaps: string[] = [];
    const trapSkillIds: string[] = [];
    let score = 0;

    const skills = cleanActiveSkills(pal);
    const resolvedSkills = skills.map((id) => activeSkillMap.get(id) ?? activeSkillMap.get(id.toLowerCase()));
    const hasP1Species = Boolean(sp && sp.elements.some((el) => phase1Counters.has(el)));
    const hasP2Species = Boolean(sp && sp.elements.some((el) => phase2Counters.has(el)));
    const hasSkillCounter = resolvedSkills.some((sk) => sk && sk.element !== 'None' && allCounters.has(sk.element));
    const hasT0Fruit = skills.some((id) => T0_FRUIT_SKILL_IDS.has(id));

    let phaseMatchZh = '泛用输出';
    if (hasP1Species && hasP2Species) {
      phaseMatchZh = '一二阶双克';
      passedChecks.push('一二阶双克制');
      score += 24;
    } else if (hasP1Species) {
      phaseMatchZh = boss.phase2Elements ? '一阶克制' : '属性克制';
      passedChecks.push(phaseMatchZh);
      score += 22;
    } else if (hasP2Species) {
      phaseMatchZh = '二阶克制';
      passedChecks.push('二阶属性克制');
      score += 21;
    } else if (hasSkillCounter) {
      phaseMatchZh = '果实克制';
      passedChecks.push('技能果实克制');
      score += 16;
    } else if (hasT0Fruit && recommendedArmySet.has(canonId)) {
      phaseMatchZh = '炮台/高面板';
      passedChecks.push('版本团战强宠');
      score += 18;
    } else if (hasT0Fruit) {
      phaseMatchZh = 'T0果实泛用';
      score += 10;
      const counterZh = Array.from(allCounters).map((el) => getElementLabel(el, 'zh')).join('/');
      gaps.push(`非克制属性（推荐 ${counterZh}）`);
    } else {
      const counterZh = Array.from(allCounters).map((el) => getElementLabel(el, 'zh')).join('/');
      gaps.push(`缺克制输出（推荐 ${counterZh} 或吃 T0 果实）`);
    }

    // 等级 (22分)
    if (pal.level >= tier.minPalLevel) {
      passedChecks.push(`Lv.${pal.level}`);
      score += 22;
    } else if (pal.level >= tier.minPalLevel - 6) {
      score += 11;
      gaps.push(`等级偏低（Lv.${pal.level}/${tier.minPalLevel}）`);
    } else {
      gaps.push(`等级差距大（Lv.${pal.level}/${tier.minPalLevel}）`);
    }

    // 浓缩星级 (20分)
    if (pal.condensationStar >= tier.minDpsStar) {
      passedChecks.push(`${pal.condensationStar}★`);
      score += 20;
    } else {
      score += Math.round((pal.condensationStar / Math.max(1, tier.minDpsStar)) * 10);
      gaps.push(`浓缩不足（${pal.condensationStar}/${tier.minDpsStar}★）`);
    }

    // 真战斗词条 + 虹词深度 (22分)
    const combatCount = pal.passiveIds.filter((id) => isDpsCombatPassive(id, passiveMap)).length;
    const rainbowCombatCount = pal.passiveIds.filter((id) => isRainbowCombatPassive(id, passiveMap)).length;
    if (combatCount >= tier.minCombatPassives) {
      passedChecks.push(`${combatCount} 战词`);
      score += 14;
    } else {
      score += Math.min(8, combatCount * 3);
      gaps.push(`战词不足（${combatCount}/${tier.minCombatPassives}）`);
    }

    if (tier.minRainbowCombatPassives > 0) {
      if (rainbowCombatCount >= tier.minRainbowCombatPassives) {
        passedChecks.push(`${rainbowCombatCount} 虹战`);
        score += 8;
      } else {
        score += Math.min(4, rainbowCombatCount * 2);
        gaps.push(`缺高阶战斗虹词（${rainbowCombatCount}/${tier.minRainbowCombatPassives}）`);
      }
    } else {
      score += 8;
    }

    // 个体值 IV (12分)
    const iv = avgPalIv(pal);
    if (iv >= tier.minDpsIv) {
      passedChecks.push(`IV ${iv}`);
      score += 12;
    } else if (iv >= tier.minDpsIv - 15) {
      score += 6;
    } else {
      gaps.push(`个体偏低（均值 ${iv}）`);
    }

    // 续航加分（吸血/不死在 1000%~1300% 团本极关键）
    if (pal.passiveIds.includes('MutationPal_Immortal') || pal.passiveIds.includes('Vampire')) {
      passedChecks.push('带续航防暴毙');
      score = Math.min(100, score + 4);
    }

    const workPassiveCount = pal.passiveIds.filter((id) => PURE_WORK_SPEED_PASSIVES.has(id)).length;
    const isWorkerBuild = workPassiveCount >= 2;
    if (isWorkerBuild) {
      gaps.push(`打工配装（含 ${workPassiveCount} 条工速词条，非战斗主力）`);
      score = Math.max(0, score - 32);
    }

    for (const skId of skills) {
      if (TRAP_SKILL_ID_SET.has(skId)) trapSkillIds.push(skId);
    }
    if (trapSkillIds.length > 0) {
      const names = trapSkillIds.map((id) => activeSkillMap.get(id)?.nameZh ?? id).join('、');
      gaps.push(`含陷阱技（${names}）`);
      score = Math.max(0, score - 14 * trapSkillIds.length);
    }

    const capped = Math.min(100, score);
    const isReady =
      !isWorkerBuild &&
      capped >= 78 &&
      pal.level >= tier.minPalLevel &&
      pal.condensationStar >= tier.minDpsStar &&
      combatCount >= tier.minCombatPassives &&
      rainbowCombatCount >= tier.minRainbowCombatPassives &&
      trapSkillIds.length === 0;
    const bucket: AuditedRaidFighter['bucket'] = isReady ? 'ready' : capped >= 55 ? 'partial' : 'weak';

    return {
      pal,
      score: capped,
      bucket,
      passedChecks,
      gaps,
      trapSkillIds,
      phaseMatchZh,
    };
  });

  scoredFighters.sort((a, b) => b.score - a.score || b.pal.level - a.pal.level);
  const roster = scoredFighters.slice(0, targetRosterSize);
  const readyCount = roster.filter((r) => r.bucket === 'ready').length;
  const partialCount = roster.filter((r) => r.bucket === 'partial').length;
  const weakCount = roster.filter((r) => r.bucket === 'weak').length;
  const backupReadyCount = scoredFighters.slice(targetRosterSize).filter((r) => r.bucket === 'ready').length;

  const speciesCounts = new Map<string, number>();
  for (const r of roster) {
    const canon = spMap.get(r.pal.speciesId)?.id ?? r.pal.speciesId;
    speciesCounts.set(canon, (speciesCounts.get(canon) ?? 0) + 1);
  }
  const speciesSummary = Array.from(speciesCounts.entries())
    .map(([speciesId, count]) => ({ speciesId, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const minReady = tier.minRaidReadyCount ?? 12;
  let verdictLevel: RaidArmyAuditReport['verdictLevel'] = 'far';
  let verdictLabelZh = '';
  let verdictDetailZh = '';

  if (readyCount >= minReady) {
    verdictLevel = 'ready';
    verdictLabelZh = tier.key === 'ultra' ? `军团成型（${readyCount}/15 达标 · 替补 ${backupReadyCount}）` : `军团就绪（${readyCount}/15 达标）`;
    verdictDetailZh =
      tier.key === 'ultra'
        ? `前 15 首发已有 ${readyCount} 只达标且仓库另备 ${backupReadyCount} 只达标替补；核对满魂与清掉陷阱技后即可插【极】石板。`
        : `15 帕首发军团已有 ${readyCount} 只达标，可在专用空地据点直接插石板开打。`;
  } else if (readyCount + partialCount >= minReady && readyCount >= Math.floor(minReady / 2)) {
    verdictLevel = 'close';
    verdictLabelZh = `差临门一脚（${readyCount}/15 达标 · ${partialCount} 半成品）`;
    verdictDetailZh = `已有 ${readyCount} 只主力达标、${partialCount} 只半成品；把半成品补满星级/等级并换掉陷阱技即可成型。`;
  } else if (readyCount + partialCount >= 5) {
    verdictLevel = 'early';
    verdictLabelZh =
      tier.key === 'ultra'
        ? `军团厚度不足【极】门槛（仅 ${readyCount}/15 达标）`
        : `军团初建（${readyCount}/15 达标 · ${partialCount} 半成品）`;
    verdictDetailZh =
      tier.key === 'ultra'
        ? `【极】石板高达 ${tier.damageReductionPct}% 减伤与 ${tier.attackMultPct}% 攻击，刚满 80 或半成品军团极易团灭，建议先刷普通石板并量产推荐物种满星军团。`
        : `当前达标主力偏少，先量产 10~15 只对应克制属性的主力再插石板更稳。`;
  } else {
    verdictLevel = 'far';
    verdictLabelZh = `尚未组建对应团本军团（${readyCount}/15 达标）`;
    verdictDetailZh = `当前仓库几乎没有匹配「${boss.shortNameZh} · ${tier.labelZh}」的 15 帕成品军团，先按下方推荐军团物种批量孵蛋起队。`;
  }

  return {
    mode: 'raid_army',
    boss,
    tier,
    verdictLevel,
    verdictLabelZh,
    verdictDetailZh,
    targetRosterSize,
    readyCount,
    partialCount,
    weakCount,
    backupReadyCount,
    speciesSummary,
    roster,
  };
}
