import type { ActiveSkillDef, PalElementType, PalSpecies, PassiveSkill } from '../contracts/game-data';
import type { PalExtraInfo } from '../contracts/encyclopedia';
import type { ParsedPalInstance } from '../contracts/save-schema';

/** Lv.38 帕鲁手术台常驻 + 悬赏官/竞技场永久芯片可无限直打的 33 条词条（不可视为稀缺火种） */
const SURGERY_DIRECT_IDS = new Set<string>([
  'PAL_ALLAttack_up1', 'PAL_ALLAttack_up2', 'Deffence_up1', 'MoveSpeed_up_1', 'CraftSpeed_up1',
  'PAL_CorporateSlave', 'Nocturnal', 'Test_PalEgg_HatchingSpeed_Up', 'NonKilling',
  'PAL_FullStomach_Down_1', 'PAL_FullStomach_Down_2', 'PAL_Sanity_Down_1', 'PAL_Sanity_Down_2',
  'Stamina_Up_2', 'CoolTimeReduction_Up_2', 'SwimSpeed_up_1', 'TrainerMining_up1', 'TrainerLogging_up1',
  'SalePrice_Up_2', 'CraftSpeed_up2', 'Deffence_up2', 'Noukin', 'TrainerATK_UP_1', 'TrainerDEF_UP_1',
  'TrainerWorkSpeed_UP_1', 'PlayerSP_DecreaseRate_Passive', 'CoolTimeReduction_Up_1', 'MoveSpeed_up_2',
  'Stamina_Up_1', 'SwimSpeed_up_2', 'SalePrice_Up_1', 'AutoHPRegeneRate_Passive', 'ReloadSpeedUp_Passive',
]);

export type PalProtectionCategory = 'invested' | 'clean_build' | 'rare_seed' | 'special';

export interface PalProtectionReason {
  category: PalProtectionCategory;
  shortZh: string;
  shortEn: string;
  detailZh: string;
  detailEn: string;
}

export interface BreedingQueueTargetRef {
  speciesId: string;
  passiveIds: string[];
  activeSkillId?: string;
}

export interface PalProtectionContext {
  speciesMap: { get(id: string): PalSpecies | undefined };
  palExtraMap?: Record<string, PalExtraInfo>;
  passiveMap: Map<string, PassiveSkill>;
  activeSkillMap: Map<string, ActiveSkillDef>;
  /** 用于计算「全档唯一火种」（键为词条 ID，值为全存档持有该词条的帕鲁总数） */
  saveRareSeedCounts?: Map<string, number>;
  /** 可选：配种计算器「在配任务清单」，用于自动保护干净的在配半成品 */
  breedingQueue?: BreedingQueueTargetRef[];
}

/**
 * 1.1 真 T0 不可在手术台常驻/永久芯片直打的稀缺词条（剔除过时的「稀有 / 大猎物」等废虹）。
 * 仅对以下词条触发「纯净种宠」与「全档唯一火种」保护。
 */
export const META_RARE_SEED_IDS = new Set<string>([
  // 战斗 T0
  'PAL_ALLAttack_up3', // 鬼神
  'WorldTree_ATK', // 双刃圣剑
  'WorldTree_ATK_DEF', // 破坏神
  'Deffence_up3', // 金刚之躯
  'WorldTree_DEF', // 守护圣盾
  'Legend', // 传说
  'MutationPal_Immortal', // 不死之身
  'MutationPal_Mutant', // 特殊体质
  'Vampire', // 吸血鬼
  'Witch', // 魔女 (暗/冰)
  'EternalFlame', // 永炎 (火/雷)
  'Invader', // 侵略者 (暗/龙)
  'Salvation', // 救世主 (无/草)
  'Nushi', // 湖之主 (水/冰)
  // 打工 / 牧场 / 配种 T0
  'CraftSpeed_up3', // 卓绝技艺
  'WorldTree_CraftSpeed', // 恶魔之手
  'WorkSuitabilityAddRank_MonsterFarm_2', // 牧场之主
  'MutationPal_Babysitter', // 育婴师
  'WorldTree_Sanity', // 仙人
  'WorldTree_FullStomach', // 神树苗床
  'PAL_Sanity_Down_3', // 明镜止水
  'PAL_FullStomach_Down_3', // 极限绝食
  // 坐骑 T0
  'MoveSpeed_up_3', // 神速
  'WorldTree_MoveSpeed', // 次元跳跃
  'Stamina_Up_3', // 永动机
  'SwimSpeed_up_3', // 破浪王者
  'RideJumpCount_Increase2', // 凌空微步
  // 肉猪解体 T0
  'SelfDeathAddItemDrop_up_3', // 慷慨就义
]);

/** 属性增伤词条 -> 要求物种至少具备其中一个对应属性，否则判错配无效 */
const ELEMENT_BOOST_REQUIRED: Record<string, PalElementType[]> = {
  ElementBoost_Fire_2_PAL: ['Fire'],
  ElementBoost_Aqua_2_PAL: ['Water'],
  ElementBoost_Thunder_2_PAL: ['Electricity'],
  ElementBoost_Leaf_2_PAL: ['Leaf'],
  ElementBoost_Ice_2_PAL: ['Ice'],
  ElementBoost_Earth_2_PAL: ['Earth'],
  ElementBoost_Dark_2_PAL: ['Dark'],
  ElementBoost_Dragon_2_PAL: ['Dragon'],
  ElementBoost_Normal_2_PAL: ['Normal'],
  Witch: ['Dark', 'Ice'],
  EternalFlame: ['Fire', 'Electricity'],
  Invader: ['Dark', 'Dragon'],
  Salvation: ['Normal', 'Leaf'],
  Nushi: ['Water', 'Ice'],
};

type BuildTrackId = 'combat' | 'work' | 'ranch' | 'mount' | 'swim_mount' | 'support' | 'breed_helper';

const TRACK_META: Record<BuildTrackId, { zh: string; en: string; passives: Set<string> }> = {
  combat: {
    zh: '战斗',
    en: 'Combat',
    passives: new Set([
      'PAL_ALLAttack_up3', 'WorldTree_ATK', 'WorldTree_ATK_DEF',
      'Deffence_up3', 'WorldTree_DEF', 'Legend',
      'MutationPal_Immortal', 'MutationPal_Mutant', 'MutationPal_ExplosionResist',
      'Vampire', 'CoolTimeReduction_Up_1', 'Noukin',
      'PAL_ALLAttack_up2', 'Deffence_up2', 'Deffence_up2_2', 'WorldTreeDragon',
      ...Object.keys(ELEMENT_BOOST_REQUIRED),
    ]),
  },
  work: {
    zh: '打工',
    en: 'Work',
    passives: new Set([
      'WorldTree_CraftSpeed', 'CraftSpeed_up3', 'CraftSpeed_up2',
      'PAL_CorporateSlave', 'CraftSpeed_up1', 'Vampire', 'Nocturnal',
      'WorldTree_Sanity', 'WorldTree_FullStomach',
      'PAL_Sanity_Down_3', 'PAL_FullStomach_Down_3',
      'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2',
      'MutationPal_Babysitter', 'Rare',
    ]),
  },
  ranch: {
    zh: '牧场',
    en: 'Ranch',
    passives: new Set([
      'WorkSuitabilityAddRank_MonsterFarm_2', 'WorkSuitabilityAddRank_MonsterFarm_1',
      'WorldTree_CraftSpeed', 'CraftSpeed_up3', 'CraftSpeed_up2',
      'PAL_CorporateSlave', 'CraftSpeed_up1', 'Vampire', 'Nocturnal',
      'WorldTree_Sanity', 'WorldTree_FullStomach',
      'PAL_Sanity_Down_3', 'PAL_FullStomach_Down_3',
      'PAL_Sanity_Down_2', 'PAL_FullStomach_Down_2',
    ]),
  },
  mount: {
    zh: '坐骑',
    en: 'Mount',
    passives: new Set([
      'WorldTree_MoveSpeed', 'MoveSpeed_up_3', 'MoveSpeed_up_2', 'MoveSpeed_up_1',
      'Legend', 'Stamina_Up_3', 'Stamina_Up_1',
      'RideJumpCount_Increase2', 'RideJumpCount_Increase1',
    ]),
  },
  swim_mount: {
    zh: '水骑',
    en: 'Swim',
    passives: new Set([
      'SwimSpeed_up_3', 'SwimSpeed_up_2', 'SwimSpeed_up_1',
      'WorldTree_MoveSpeed', 'MoveSpeed_up_3', 'MoveSpeed_up_2',
      'Legend',
    ]),
  },
  support: {
    zh: '挂件',
    en: 'Support',
    passives: new Set([
      'TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive',
      'PlayerSP_DecreaseRate_Passive', 'TrainerMining_up1', 'TrainerLogging_up1',
      'TrainerWorkSpeed_UP_1', 'AutoHPRegeneRate_Passive',
      'SalePrice_Up_1', 'SalePrice_Up_2', 'MutationPal_Mutant',
      'PAL_FullStomach_Down_3', 'PAL_FullStomach_Down_2',
    ]),
  },
  breed_helper: {
    zh: '配种',
    en: 'Breed',
    passives: new Set([
      'MutationPal_Babysitter', 'Test_PalEgg_HatchingSpeed_Up',
      'Vampire', 'Nocturnal',
      'WorldTree_Sanity', 'WorldTree_FullStomach',
      'PAL_FullStomach_Down_3', 'PAL_Sanity_Down_3',
    ]),
  },
};

const TRACK_ORDER: BuildTrackId[] = ['ranch', 'swim_mount', 'mount', 'combat', 'work', 'support', 'breed_helper'];

function normSkillId(raw?: string): string {
  return (raw ?? '').replace(/^EPalWazaID::/i, '').trim().toLowerCase();
}

function lookupPalExtra(
  speciesId: string,
  canonId: string | undefined,
  extraMap?: Record<string, PalExtraInfo>
): PalExtraInfo | undefined {
  if (!extraMap) return undefined;
  if (canonId && extraMap[canonId]) return extraMap[canonId];
  if (extraMap[speciesId]) return extraMap[speciesId];
  const low = (canonId ?? speciesId).toLowerCase();
  for (const [k, v] of Object.entries(extraMap)) {
    if (k.toLowerCase() === low) return v;
  }
  return undefined;
}

/** 预统计全存档稀缺 T0 词条总持有只数（用于精准识别「全档唯一火种」） */
export function buildSaveRareSeedCounts(pals: ParsedPalInstance[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const p of pals) {
    const uniq = new Set(p.passiveIds);
    for (const pid of uniq) {
      if (META_RARE_SEED_IDS.has(pid)) {
        counts.set(pid, (counts.get(pid) ?? 0) + 1);
      }
    }
  }
  return counts;
}

function isPassiveSurgeryDirect(pid: string): boolean {
  return SURGERY_DIRECT_IDS.has(pid);
}

/** 物种 × 词条对口核查：拦截牧场词给非牧场宠、坐骑词给不可骑宠、水骑打耐力、空/水骑打连跳、属性词错配、暗系打不眠等废词条 */
function passiveFitsSpeciesOnTrack(
  pid: string,
  sp: PalSpecies,
  extra: PalExtraInfo | undefined,
  track: BuildTrackId
): boolean {
  const hasRanch = (sp.workSuitability.MonsterFarm ?? 0) > 0;
  const hasNonRanchWork = Object.entries(sp.workSuitability).some(
    ([wk, lv]) => wk !== 'MonsterFarm' && (lv ?? 0) > 0
  );
  const isRideable = extra ? Boolean(extra.isRideable) : Boolean(sp.saddleTechLevel);
  const isWaterMount = Boolean(extra?.isWaterMount);
  const isFlyingMount = (sp.partnerSkillDescZh ?? '').includes('在空中飞行');

  if (pid === 'WorkSuitabilityAddRank_MonsterFarm_2' || pid === 'WorkSuitabilityAddRank_MonsterFarm_1') {
    return hasRanch;
  }
  const reqEls = ELEMENT_BOOST_REQUIRED[pid];
  if (reqEls) {
    return sp.elements.some((el) => reqEls.includes(el));
  }
  if (track === 'work' || track === 'ranch' || track === 'breed_helper') {
    if (pid === 'Nocturnal' && sp.isNocturnal) return false;
  }
  if (pid === 'Stamina_Up_3' || pid === 'Stamina_Up_1' || pid === 'Stamina_Up_2') {
    // 专属水骑水上不耗耐力，耐力词条属于无效槽位
    if (!isRideable || isWaterMount) return false;
  }
  if (pid === 'RideJumpCount_Increase2' || pid === 'RideJumpCount_Increase1') {
    // 连续跳跃仅对陆地坐骑有效，空骑/水骑/不可骑宠均无效
    if (!isRideable || isWaterMount || isFlyingMount) return false;
  }
  if (track === 'ranch') return hasRanch;
  if (track === 'work') return hasNonRanchWork;
  if (track === 'mount') return isRideable;
  if (track === 'swim_mount') return isWaterMount || (isRideable && sp.elements.includes('Water'));
  return true;
}

/**
 * 1.1 四层智能「值得保护」判定引擎：
 * - 明确不保：α 头目（后期批量孵不值钱）、纯高 IV（能力果实可养）、纯闪光/稀有词条、串味或错配废胚。
 * - 精准保护：① 已培养成品 ② 词条完全干净且契合物种能力的实用胚子 ③ 纯净 T0 稀缺种宠 / 全档唯一火种 ④ 在配半成品与跨代无果实限定技。
 */
export function getPalProtectionReasons(
  pal: ParsedPalInstance,
  ctx: PalProtectionContext
): PalProtectionReason[] {
  const reasons: PalProtectionReason[] = [];
  const sp = ctx.speciesMap.get(pal.speciesId) ?? ctx.speciesMap.get(pal.speciesId.toLowerCase());

  // 人类 NPC 特殊处理：只保护捕获的商人（方便据点随身买货），彻底避免人类基础技误报遗传技
  if (!sp) {
    if (/(SalesPerson|Merchant|Trader|PalDealer|Bounty)/i.test(pal.speciesId)) {
      reasons.push({
        category: 'invested',
        shortZh: '捕获商人',
        shortEn: 'Merchant NPC',
        detailZh: '捕获的商人 NPC（据点随身商店）',
        detailEn: 'Captured Merchant NPC (base shop)',
      });
    }
    return reasons;
  }

  const extra = lookupPalExtra(pal.speciesId, sp.id, ctx.palExtraMap);
  const pids = pal.passiveIds;

  // ==================== 层 1：已培养成品（不可逆养成投入 / 首领专属词条） ====================
  const investedZh: string[] = [];
  const investedEn: string[] = [];
  if (pal.condensationStar > 0) {
    investedZh.push(`已升 ${pal.condensationStar}★`);
    investedEn.push(`${pal.condensationStar}★`);
  }
  if (pal.awakeningTier > 0) {
    investedZh.push(`觉醒 +${pal.awakeningTier}`);
    investedEn.push(`Awaken +${pal.awakeningTier}`);
  }
  if (pal.isMutated) {
    investedZh.push('突变');
    investedEn.push('Mutated');
  }
  const hasBookBonus = Object.values(pal.workSuitabilityBonus ?? {}).some((v) => (v ?? 0) > 0);
  if (hasBookBonus) {
    investedZh.push('吃过技能书');
    investedEn.push('Work Book');
  }
  const hasExclusiveTowerPassive = pids.some((pid) => ctx.passiveMap.get(pid)?.nonBreedable);
  if (hasExclusiveTowerPassive) {
    investedZh.push('首领专属');
    investedEn.push('Boss Exclusive');
  }
  if (investedZh.length > 0) {
    reasons.push({
      category: 'invested',
      shortZh: investedZh[0],
      shortEn: investedEn[0],
      detailZh: `已培养：${investedZh.join(' · ')}`,
      detailEn: `Built: ${investedEn.join(' · ')}`,
    });
  }

  // ==================== 层 2：词条完全干净且对口物种的实用胚子 ====================
  const hasNegative = pids.some((pid) => ctx.passiveMap.get(pid)?.tier === 'negative');
  if (!hasNegative && pids.length >= 2) {
    let bestTrack: { id: BuildTrackId; nonSurgeryCount: number } | null = null;
    for (const trackId of TRACK_ORDER) {
      const def = TRACK_META[trackId];
      // 牧场赛道至少包含 1 条牧场专属词条，否则归打工赛道
      if (
        trackId === 'ranch' &&
        !pids.some((pid) => pid === 'WorkSuitabilityAddRank_MonsterFarm_2' || pid === 'WorkSuitabilityAddRank_MonsterFarm_1')
      ) {
        continue;
      }
      // 水骑赛道至少包含 1 条游泳词条，否则归普通坐骑赛道
      if (
        trackId === 'swim_mount' &&
        !pids.some((pid) => pid === 'SwimSpeed_up_3' || pid === 'SwimSpeed_up_2' || pid === 'SwimSpeed_up_1')
      ) {
        continue;
      }
      const allFit = pids.every(
        (pid) => def.passives.has(pid) && passiveFitsSpeciesOnTrack(pid, sp, extra, trackId)
      );
      if (!allFit) continue;

      const nonSurgeryCount = pids.filter((pid) => !isPassiveSurgeryDirect(pid)).length;
      // 4 词条全对口直接认成品胚子；2–3 词条要求至少含 1 条无法在手术台直打的核心词条防野怪刷屏
      if (pids.length === 4 || nonSurgeryCount >= 1) {
        if (!bestTrack || nonSurgeryCount > bestTrack.nonSurgeryCount) {
          bestTrack = { id: trackId, nonSurgeryCount };
        }
      }
    }

    if (bestTrack) {
      const meta = TRACK_META[bestTrack.id];
      const tag = pids.length === 4 ? `${meta.zh}4词成品` : `${meta.zh}${pids.length}词胚子`;
      const tagEn = pids.length === 4 ? `${meta.en} 4/4` : `${meta.en} ${pids.length}-pass`;
      reasons.push({
        category: 'clean_build',
        shortZh: tag,
        shortEn: tagEn,
        detailZh: `对口干净胚子（${meta.zh} · ${pids.length} 词零杂污染）`,
        detailEn: `Clean ${meta.en} build (${pids.length} matched, 0 junk)`,
      });
    }
  }

  // ==================== 层 3：纯净稀缺 T0 种宠 & 全档唯一孤本火种 ====================
  const rareT0OnPal = pids.filter((pid) => META_RARE_SEED_IDS.has(pid));
  const hasCleanBuild = reasons.some((r) => r.category === 'clean_build');

  // 3A. 1–2 词条且全部为 T0 不可直打稀缺词条（0 杂词条、0 负面 -> 跨种过继最省蛋糕）
  if (!hasCleanBuild && pids.length >= 1 && pids.length <= 2 && rareT0OnPal.length === pids.length) {
    const namesZh = rareT0OnPal.map((pid) => ctx.passiveMap.get(pid)?.nameZh ?? pid).join('+');
    const namesEn = rareT0OnPal.map((pid) => ctx.passiveMap.get(pid)?.nameEn ?? pid).join('+');
    reasons.push({
      category: 'rare_seed',
      shortZh: `纯种·${ctx.passiveMap.get(rareT0OnPal[0])?.nameZh ?? rareT0OnPal[0]}`,
      shortEn: `Clean Seed`,
      detailZh: `纯净稀缺种宠（${namesZh} · 零杂词条）`,
      detailEn: `Clean rare seed (${namesEn}, 0 junk)`,
    });
  } else if (!hasCleanBuild && rareT0OnPal.length > 0 && ctx.saveRareSeedCounts) {
    // 3B. 全档唯一火种：哪怕带了杂词条，只要全档仅此 1 只拥有该 T0 词条就强保火种！
    const soleIds = rareT0OnPal.filter((pid) => (ctx.saveRareSeedCounts?.get(pid) ?? 0) === 1);
    if (soleIds.length > 0) {
      const namesZh = soleIds.map((pid) => ctx.passiveMap.get(pid)?.nameZh ?? pid).join('+');
      const namesEn = soleIds.map((pid) => ctx.passiveMap.get(pid)?.nameEn ?? pid).join('+');
      reasons.push({
        category: 'rare_seed',
        shortZh: `唯一火种·${ctx.passiveMap.get(soleIds[0])?.nameZh ?? soleIds[0]}`,
        shortEn: `Sole Spark`,
        detailZh: `全档唯一火种（仅此 1 只带 ${namesZh}）`,
        detailEn: `Sole save spark (only copy with ${namesEn})`,
      });
    }
  }

  // ==================== 层 4：不可复制极稀有变体、在配清单干净半成品 & 跨代遗传技 ====================
  if (sp.id === 'ChickenPal_Gold') {
    reasons.push({
      category: 'special',
      shortZh: '黄金变体·切勿拆卖',
      shortEn: 'Golden Variant',
      detailZh: '仅闪耀突变蛋极低概率产出、不可自交复制，放牧产 100 万金蛋，务必锁死保护',
      detailEn: 'Ultra-rare Radiant Mutated Egg variant (lays 1M Gold Eggs, cannot breed-clone)—keep locked',
    });
  }
  if (!hasNegative && ctx.breedingQueue && ctx.breedingQueue.length > 0) {
    for (const task of ctx.breedingQueue) {
      const taskSp = ctx.speciesMap.get(task.speciesId) ?? ctx.speciesMap.get(task.speciesId.toLowerCase());
      if ((taskSp?.id ?? task.speciesId).toLowerCase() !== sp.id.toLowerCase()) continue;
      if (task.passiveIds.length === 0) continue;
      const wantedSet = new Set(task.passiveIds);
      const allWanted = pids.length > 0 && pids.every((pid) => wantedSet.has(pid));
      const minNeeded = Math.max(1, Math.ceil(task.passiveIds.length / 2));
      if (allWanted && pids.length >= minNeeded && !hasCleanBuild) {
        reasons.push({
          category: 'special',
          shortZh: `在配 ${pids.length}/${task.passiveIds.length}`,
          shortEn: `Queue ${pids.length}/${task.passiveIds.length}`,
          detailZh: `在配清单干净半成品（命中 ${pids.length}/${task.passiveIds.length} 目标词条）`,
          detailEn: `Clean queue half-bred (${pids.length}/${task.passiveIds.length} target passives)`,
        });
        break;
      }
    }
  }

  const nativeSkillIds = new Set((sp.learnset ?? []).map((ls) => normSkillId(ls.skillId)));
  const inheritedRareSkills: ActiveSkillDef[] = [];
  for (const rawSk of pal.equippedActiveSkills ?? []) {
    const k = normSkillId(rawSk);
    if (!k || nativeSkillIds.has(k)) continue;
    const defSk = ctx.activeSkillMap.get(k);
    if (defSk && !defSk.isUnique && !defSk.hasSkillFruit && defSk.power >= 120) {
      inheritedRareSkills.push(defSk);
    }
  }
  if (inheritedRareSkills.length > 0) {
    reasons.push({
      category: 'special',
      shortZh: `遗传·${inheritedRareSkills[0].nameZh}`,
      shortEn: 'Bred Skill',
      detailZh: `跨代无果实遗传技：${inheritedRareSkills.map((s) => s.nameZh).join('+')}`,
      detailEn: `Breed-only active skill: ${inheritedRareSkills.map((s) => s.nameEn).join('+')}`,
    });
  }

  return reasons;
}

export function isPalWorthProtecting(pal: ParsedPalInstance, ctx: PalProtectionContext): boolean {
  return getPalProtectionReasons(pal, ctx).length > 0;
}
