import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  solveBreedingCore,
  estimateStepInheritance,
  resolveChildSpeciesWithCombo,
  DEFAULT_NODE_BUDGET,
} from '../../src/workers/breeding-solver.core.ts';
import { auditBaseCampCore, buildSpeciesLookup, dedupeBaseWorkers } from '../../src/workers/base-audit.core.ts';
import {
  dedupeSavePalsByInstance,
  getGlobalStoragePals,
  getLocalWorldPals,
  inspectSaveModStats,
  scopeSaveForPlayer,
} from '../../src/services/save-scoping.ts';
import {
  getPalEffectiveWorkEntries,
  getPalEffectiveWorkLevel,
  getPalWorkBookBonusTotal,
  getPalWorkRankScore,
  getPalWorkSpeedBonusPct,
  hasPalNegativePassive,
  isPalNocturnalWorker,
} from '../../src/utils/pal-work-metrics.ts';
import { LAB_RESEARCH_CATALOG, evaluateGuildLabResearch } from '../../src/data/lab-research.ts';
import { EARLY_MID_COMBAT_BANDS, SPEED_MOUNT_TRACKS } from '../../src/data/early-mid-picks.ts';
import { computeCraftShortage } from '../../src/utils/crafting-calculator.ts';
import { buildSaveRareSeedCounts, getPalProtectionReasons } from '../../src/utils/pal-protection.ts';
import { buildInventoryCountsMap, getCakeBreakdown } from '../../src/utils/save-inventory.ts';
import { matchesLocalizedSearch, startsWithLocalizedSearch } from '../../src/utils/search-match.ts';
import {
  detectPalRole,
  getPalIvGrade,
  scorePalForCombat,
  scorePalForMount,
  scorePalForWork,
  selectHallOfFamePals,
  selectPartyOrFallback,
  stripRichMarkup,
} from '../../src/utils/poster-scoring.ts';
import {
  localizeBaseAuditEn,
  localizeBreedingNoteEn,
  localizeCheckTagEn,
  localizeEndgameVerdictEn,
  localizePhaseMatchEn,
  localizeSaveHealthAlertEn,
} from '../../src/i18n/engine-en.ts';
import { formatPlayerNickname } from '../../src/utils/display-names.ts';
import { TEAM_PRESETS } from '../../src/data/team-presets.ts';
import { BREEDING_PRESETS } from '../../src/data/breeding-presets.ts';
import { ACTIVE_SKILL_META, TRAP_SKILL_LIST } from '../../src/data/skill-meta.ts';
import { ENDGAME_BOSS_CATALOG } from '../../src/data/endgame-bosses.ts';
import { STAGE_PLANS } from '../../src/data/strategy-guide.ts';
import {
  BASE_BUFF_UNLOCK_LEVEL,
  PAL_SPHERE_TIERS,
  TOWER_QUEST_LEVEL_MAP,
  evaluateCatchStatus,
  evaluateCombatLevelTier,
  evaluateUnlockStatus,
  getHighestUnlockedSphere,
  getLevelStageBrief,
  getRecommendedSphereForTarget,
  matchesPalLevelBand,
  pickRecommendedBossForPlayer,
} from '../../src/utils/level-progression.ts';
import { getEnglishVersionManifest } from '../../src/i18n/engine-en.ts';
import { auditEndgameBoss } from '../../src/utils/endgame-audit.ts';
import { auditSupremeBossReadiness } from '../../src/utils/supreme-audit.ts';
import { TIER3_BUTCHER_PIGS } from '../../src/data/resource-guide.ts';
import {
  BREEDING_PRESET_EN,
  ENDGAME_BOSS_EN,
  ENDGAME_COMP_EN,
  GUIDE_STAGE_EN,
  SKILL_META_EN,
  TEAM_PRESET_EN,
} from '../../src/i18n/data-en.ts';
import {
  buildNavHash,
  createInitialNavSnapshot,
  formatNavLocationLabel,
  isAppNavSnapshot,
  isSameNavTarget,
  parseNavHash,
} from '../../src/utils/navigation-history.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const gameData = JSON.parse(
  fs.readFileSync(path.join(repoRoot, 'public/data/game/game_data.json'), 'utf-8')
);

function makePal(overrides) {
  return {
    instanceId: overrides.instanceId ?? `PAL_${Math.random().toString(36).slice(2, 8)}`,
    speciesId: overrides.speciesId,
    level: overrides.level ?? 50,
    gender: overrides.gender ?? 'Male',
    condensationStar: overrides.condensationStar ?? 0,
    awakeningTier: overrides.awakeningTier ?? 0,
    isMutated: overrides.isMutated ?? false,
    isLucky: overrides.isLucky ?? false,
    isBoss: overrides.isBoss ?? false,
    favoriteIndex: overrides.favoriteIndex,
    isOnExpedition: overrides.isOnExpedition,
    ivs: overrides.ivs ?? { hp: 70, shot: 70, melee: 70, defense: 70 },
    equippedActiveSkills: overrides.equippedActiveSkills ?? [],
    passiveIds: overrides.passiveIds ?? [],
    workSuitabilityBonus: overrides.workSuitabilityBonus,
    ownerPlayerUid: overrides.ownerPlayerUid,
    guildId: overrides.guildId,
    location: overrides.location ?? { kind: 'palbox', boxPage: 1, boxSlot: 1 },
  };
}

/** 独立校验每条路线里的每一代父子物种推导是否 100% 合法。 */
function assertRouteLegality(route, expectedTargetId) {
  assert.ok(route.nodes.length >= 3, '路线至少包含 2 亲代与 1 子代');
  const byId = new Map(route.nodes.map((n) => [n.stepId, n]));
  const lookup = buildSpeciesLookup(gameData.species);
  const regularPool = gameData.species.filter(
    (s) => s.allowRegularBreeding && s.combiRank > 0 && s.combiRank < 9000
  );
  const uniqueLookup = new Map();
  const uniqueListByPair = new Map();
  for (const c of gameData.uniqueCombos) {
    const a = lookup.get(c.parentA);
    const b = lookup.get(c.parentB);
    const ch = lookup.get(c.child);
    if (a && b && ch) {
      const aLow = a.id.toLowerCase();
      const bLow = b.id.toLowerCase();
      uniqueLookup.set(`${aLow}|${bLow}`, {
        child: ch,
        comboId: c.id,
      });
      const pairKey = aLow <= bLow ? `${aLow}|${bLow}` : `${bLow}|${aLow}`;
      const list = uniqueListByPair.get(pairKey) ?? [];
      list.push({
        parentAId: aLow,
        parentBId: bLow,
        parentAGender: c.parentAGender,
        parentBGender: c.parentBGender,
        child: ch,
        comboId: c.id,
      });
      uniqueListByPair.set(pairKey, list);
    }
  }

  let maxGen = 0;
  let finalNode = null;
  for (const node of route.nodes) {
    if (node.generation > maxGen) {
      maxGen = node.generation;
      finalNode = node;
    }
    if (node.generation === 0) continue;
    const pa = byId.get(node.parentAStepId);
    const pb = byId.get(node.parentBStepId);
    assert.ok(pa && pb, `子代 ${node.stepId} 缺少父节点`);
    assert.ok(
      pa.generation < node.generation && pb.generation < node.generation,
      `父节点代数必须严格小于子节点`
    );
    const spA = lookup.get(pa.speciesId);
    const spB = lookup.get(pb.speciesId);
    const aLow = spA.id.toLowerCase();
    const bLow = spB.id.toLowerCase();
    const pairKey = aLow <= bLow ? `${aLow}|${bLow}` : `${bLow}|${aLow}`;
    const pairCombos = uniqueListByPair.get(pairKey);
    const gA = pa.gender && pa.gender !== 'Any' ? pa.gender : node.requiredParentAGender;
    const gB = pb.gender && pb.gender !== 'Any' ? pb.gender : node.requiredParentBGender;
    const matchGender = (actual, req) => !req || !actual || actual === 'Any' || actual === req;
    let expected;
    if (pairCombos && pairCombos.length > 0) {
      const matched = pairCombos.find(
        (c) =>
          (c.parentAId === aLow &&
            c.parentBId === bLow &&
            matchGender(gA, c.parentAGender) &&
            matchGender(gB, c.parentBGender)) ||
          (c.parentAId === bLow &&
            c.parentBId === aLow &&
            matchGender(gB, c.parentAGender) &&
            matchGender(gA, c.parentBGender))
      );
      if (matched) expected = { child: matched.child, uniqueComboId: matched.comboId };
    }
    if (!expected) {
      expected = resolveChildSpeciesWithCombo(spA, spB, regularPool, uniqueLookup);
    }
    assert.ok(expected, `无法推导出合法子代: ${pa.speciesId} x ${pb.speciesId}`);
    assert.equal(
      expected.child.id,
      node.speciesId,
      `子代物种不匹配: ${pa.speciesId} x ${pb.speciesId} 应产出 ${expected.child.id}，实际输出 ${node.speciesId}`
    );
  }
  assert.equal(finalNode.speciesId, expectedTargetId);
  assert.equal(route.totalGenerations, maxGen);
}

test('配种公式：特殊固定配方、双传说跨种传词条与概率衰减', () => {
  const lookup = buildSpeciesLookup(gameData.species);
  const regularPool = gameData.species.filter(
    (s) => s.allowRegularBreeding && s.combiRank > 0 && s.combiRank < 9000
  );
  const uniqueLookup = new Map();
  for (const c of gameData.uniqueCombos) {
    const a = lookup.get(c.parentA);
    const b = lookup.get(c.parentB);
    const ch = lookup.get(c.child);
    if (a && b && ch) {
      uniqueLookup.set(`${a.id.toLowerCase()}|${b.id.toLowerCase()}`, {
        child: ch,
        comboId: c.id,
      });
    }
  }

  // 固定配方：Umihebi + Manticore -> Umihebi_Fire
  const special = resolveChildSpeciesWithCombo(
    lookup.get('Umihebi'),
    lookup.get('Manticore'),
    regularPool,
    uniqueLookup
  );
  assert.equal(special?.child.id, 'Umihebi_Fire');
  assert.ok(special?.uniqueComboId);

  // 双传说（allowRegularBreeding=false）跨种配种仍应产出合法常规子代
  const legendCross = resolveChildSpeciesWithCombo(
    lookup.get('JetDragon'),
    lookup.get('KingWhale'),
    regularPool,
    uniqueLookup
  );
  assert.ok(legendCross?.child, '双传说跨种应能产出常规子代以传递传说词条');
  assert.ok(legendCross.child.allowRegularBreeding);
  assert.ok(legendCross.child.combiRank < 9000);

  // 杂词条稀释验证：纯净 2 词条命中率高于带 3 个杂词条的父母
  const clean = estimateStepInheritance(2, 2, false);
  const noisy = estimateStepInheritance(2, 5, false);
  assert.ok(clean.probability > noisy.probability);
  assert.ok(clean.cakes <= noisy.cakes);
});

test('多代剪枝配种：跨 2~3 代从库存合成目标物种并汇集词条（且数学不可达时不编造假路线）', () => {
  // 1) 数学上 3 代不可达阿努比斯的纯新手低阶库存：求解器必须诚实返回空路线，严禁编造假配方
  const unreachableOwned = [
    makePal({ instanceId: 'U_JET', speciesId: 'JetDragon', gender: 'Female', passiveIds: ['Legend'] }),
    makePal({ instanceId: 'U_SHEEP', speciesId: 'SheepBall', gender: 'Male', passiveIds: ['CraftSpeed_up3'] }),
  ];
  const unreachableRes = solveBreedingCore({
    targetSpeciesId: 'Anubis',
    requiredPassiveIds: ['Legend', 'CraftSpeed_up3'],
    inventoryOnly: true,
    maxGenerations: 3,
    prioritizeHighIv: false,
    ownedPals: unreachableOwned,
    speciesList: gameData.species,
    uniqueCombos: gameData.uniqueCombos,
  });
  assert.equal(unreachableRes.routes.length, 0, '数学不可达时不应返回伪造路线');

  // 2) 真实 2 代可达阿努比斯且 1 代无法直出的库存：
  //    G0 仅含 JetDragon(70, Female, Legend) + CatMage(2040, Male, CraftSpeed_up3) + Umihebi(590, Male, CraftSpeed_up2) + Manticore(1360, Female)
  //    通过 2~3 代跨种合成 Anubis(480) 并同时汇集 Legend + CraftSpeed_up3
  const owned = [
    makePal({
      instanceId: 'P_JET_F',
      speciesId: 'JetDragon',
      gender: 'Female',
      passiveIds: ['Legend'],
      ivs: { hp: 95, shot: 95, melee: 90, defense: 95 },
    }),
    makePal({
      instanceId: 'P_CATMAGE_M',
      speciesId: 'CatMage',
      gender: 'Male',
      passiveIds: ['CraftSpeed_up3'],
      ivs: { hp: 90, shot: 85, melee: 80, defense: 85 },
    }),
    makePal({
      instanceId: 'P_MANTICORE_M',
      speciesId: 'Manticore',
      gender: 'Male',
      passiveIds: ['CraftSpeed_up3'],
      ivs: { hp: 88, shot: 84, melee: 80, defense: 82 },
    }),
    makePal({
      instanceId: 'P_UMI_F',
      speciesId: 'Umihebi',
      gender: 'Female',
      passiveIds: ['CraftSpeed_up2'],
      ivs: { hp: 85, shot: 82, melee: 78, defense: 80 },
    }),
    makePal({
      instanceId: 'P_SHEEP_M',
      speciesId: 'SheepBall',
      gender: 'Male',
      passiveIds: ['Nocturnal'],
      ivs: { hp: 80, shot: 80, melee: 80, defense: 80 },
    }),
  ];

  // 先确认 1 代确实无法直出 Anubis
  const g1Res = solveBreedingCore({
    targetSpeciesId: 'Anubis',
    requiredPassiveIds: ['Legend', 'CraftSpeed_up3'],
    inventoryOnly: true,
    maxGenerations: 1,
    prioritizeHighIv: true,
    ownedPals: owned,
    speciesList: gameData.species,
    uniqueCombos: gameData.uniqueCombos,
  });
  assert.equal(g1Res.routes.length, 0, '该库存设计应无法 1 代直出 Anubis');

  // 放宽至 3 代后，必须找到合法的多代（>=2 代）合成路径且汇集双词条
  const res = solveBreedingCore({
    targetSpeciesId: 'Anubis',
    requiredPassiveIds: ['Legend', 'CraftSpeed_up3'],
    inventoryOnly: true,
    maxGenerations: 3,
    prioritizeHighIv: true,
    ownedPals: owned,
    speciesList: gameData.species,
    uniqueCombos: gameData.uniqueCombos,
  });

  assert.ok(res.routes.length > 0, `应找到合成 Anubis 的多代路线，实际 note=${res.note}`);
  for (const r of res.routes) {
    assertRouteLegality(r, 'Anubis');
    assert.ok(r.totalGenerations >= 2 && r.totalGenerations <= 3);
    assert.equal(r.missingWildSpeciesIds.length, 0);
  }
  const topTarget = res.routes[0].nodes.find((n) => n.generation === res.routes[0].totalGenerations);
  assert.ok(
    topTarget.expectedPassives.includes('Legend') &&
      topTarget.expectedPassives.includes('CraftSpeed_up3'),
    `最优路线应同时汇集 Legend 与 CraftSpeed_up3，实际=${JSON.stringify(topTarget.expectedPassives)}`
  );
});

test('部分必带词条缺失：按库存可达掩码提前收敛并提示中文词条名', () => {
  const requiredPassiveIds = ['Legend', 'CraftSpeed_up3', 'CraftSpeed_up2', 'Vampire'];
  const inventoryPassiveIds = requiredPassiveIds.slice(0, 3);
  const owned = [
    makePal({ instanceId: 'PARTIAL_JET', speciesId: 'JetDragon', gender: 'Female', passiveIds: ['Legend'] }),
    makePal({ instanceId: 'PARTIAL_CATMAGE', speciesId: 'CatMage', gender: 'Male', passiveIds: ['CraftSpeed_up3'] }),
    makePal({ instanceId: 'PARTIAL_MANTICORE', speciesId: 'Manticore', gender: 'Male', passiveIds: ['CraftSpeed_up3'] }),
    makePal({ instanceId: 'PARTIAL_UMIHEBI', speciesId: 'Umihebi', gender: 'Female', passiveIds: ['CraftSpeed_up2'] }),
    makePal({ instanceId: 'PARTIAL_SHEEP', speciesId: 'SheepBall', gender: 'Male', passiveIds: ['Nocturnal'] }),
  ];

  for (const inventoryOnly of [true, false]) {
    const res = solveBreedingCore({
      targetSpeciesId: 'Anubis',
      requiredPassiveIds,
      inventoryOnly,
      maxGenerations: 4,
      prioritizeHighIv: true,
      ownedPals: owned,
      speciesList: gameData.species,
      uniqueCombos: gameData.uniqueCombos,
    });

    assert.ok(res.routes.length > 0, `inventoryOnly=${inventoryOnly} 时应返回目标物种路线`);
    const best = res.routes[0];
    assertRouteLegality(best, 'Anubis');
    const target = best.nodes.find((node) => node.generation === best.totalGenerations);
    assert.ok(target);
    for (const passiveId of inventoryPassiveIds) {
      assert.ok(
        target.expectedPassives.includes(passiveId),
        `最优路线应命中库存词条 ${passiveId}，实际=${JSON.stringify(target.expectedPassives)}`
      );
    }
    assert.equal(
      target.expectedPassives.filter((id) => requiredPassiveIds.includes(id)).length,
      3,
      '四个必带词条中应恰好命中库存持有的三个'
    );
    assert.equal(best.missingWildSpeciesIds.length, 0, '更短的野外补抓路线不应抢占纯库存最优解');
    assert.equal(res.truncatedByBudget, false, `不可达词条不应触发预算熔断：${res.note}`);
    assert.ok(res.note?.includes('仓库暂缺'));
    assert.ok(res.note?.includes('吸血鬼'), '缺失词条应显示 gameData.passives 中的中文名');
    assert.ok(res.note?.includes('以下按当前最高可凑齐词条规划'));
    const expandedMatch = res.note?.match(/扩展 (\d+) 节点/);
    assert.ok(expandedMatch, 'note 应保留扩展节点数说明');
    assert.ok(
      Number(expandedMatch[1]) < DEFAULT_NODE_BUDGET,
      `应在覆盖 achievableMask 后收敛，而非盲扩至预算上限：${res.note}`
    );
  }
});

test('全部必带词条缺失：按零可达掩码收敛并列出中文词条名', () => {
  const requiredPassiveIds = ['Legend', 'Vampire'];
  const owned = [
    makePal({ instanceId: 'ZERO_SHEEP_M', speciesId: 'SheepBall', gender: 'Male', passiveIds: ['CraftSpeed_up2'] }),
    makePal({ instanceId: 'ZERO_SHEEP_F', speciesId: 'SheepBall', gender: 'Female', passiveIds: ['CraftSpeed_up3'] }),
  ];

  for (const inventoryOnly of [true, false]) {
    const res = solveBreedingCore({
      targetSpeciesId: 'SheepBall',
      requiredPassiveIds,
      inventoryOnly,
      maxGenerations: 4,
      prioritizeHighIv: false,
      ownedPals: owned,
      speciesList: gameData.species,
      uniqueCombos: gameData.uniqueCombos,
    });

    assert.ok(res.routes.length > 0);
    assertRouteLegality(res.routes[0], 'SheepBall');
    assert.equal(res.routes[0].totalGenerations, 1, '零可达掩码应在最短目标物种路线收敛');
    assert.equal(res.truncatedByBudget, false, `全部词条缺失不应触发预算熔断：${res.note}`);
    assert.ok(res.note?.includes('仓库暂缺全部必带词条'));
    assert.ok(res.note?.includes('传说'));
    assert.ok(res.note?.includes('吸血鬼'));
    assert.ok(res.note?.includes('以下仅按目标物种规划合成路径'));
    const target = res.routes[0].nodes.find((node) => node.generation === 1);
    assert.deepEqual(target?.expectedPassives, [], '野生白板或无关库存词条不应虚构必带词条');
  }

  // 验证 passiveLabels 外部覆盖以及未知词条 ID 回退原始 ID
  const customRes = solveBreedingCore(
    {
      targetSpeciesId: 'SheepBall',
      requiredPassiveIds: ['Custom_New_Passive', 'Unknown_Future_Id'],
      inventoryOnly: true,
      maxGenerations: 4,
      prioritizeHighIv: false,
      ownedPals: owned,
      speciesList: gameData.species,
      uniqueCombos: gameData.uniqueCombos,
    },
    { passiveLabels: { Custom_New_Passive: '测试新词条' } }
  );
  assert.equal(customRes.truncatedByBudget, false);
  assert.ok(customRes.note?.includes('测试新词条'), '应优先使用 passiveLabels 传入的中文名');
  assert.ok(customRes.note?.includes('Unknown_Future_Id'), '未知词条应安全回退原始 ID');
});

test('库存代表去重、4 代封顶与预算熔断保护', () => {
  // 40 只同种同性别同词条棉悠悠 + 不同 IV/杂词条 -> 去重后应挑出最纯净/最高 IV 代表
  const dupOwned = [];
  for (let i = 0; i < 40; i++) {
    dupOwned.push(
      makePal({
        instanceId: `SHEEP_${i}`,
        speciesId: 'SheepBall',
        gender: 'Male',
        passiveIds: i === 27 ? ['CraftSpeed_up2'] : ['CraftSpeed_up2', 'Slack', 'Deffence_down1'],
        ivs: i === 27 ? { hp: 100, shot: 100, melee: 100, defense: 100 } : { hp: 30, shot: 30, melee: 30, defense: 30 },
      })
    );
  }
  dupOwned.push(
    makePal({
      instanceId: 'SHEEP_F_CLEAN',
      speciesId: 'SheepBall',
      gender: 'Female',
      passiveIds: ['CraftSpeed_up3'],
      ivs: { hp: 99, shot: 99, melee: 99, defense: 99 },
    })
  );

  const cleanRes = solveBreedingCore({
    targetSpeciesId: 'SheepBall',
    requiredPassiveIds: ['CraftSpeed_up2', 'CraftSpeed_up3'],
    inventoryOnly: true,
    maxGenerations: 2,
    prioritizeHighIv: true,
    ownedPals: dupOwned,
    speciesList: gameData.species,
    uniqueCombos: gameData.uniqueCombos,
  });
  assert.ok(cleanRes.routes.length > 0);
  assert.ok(!cleanRes.note?.includes('仓库暂缺'), '词条齐全时不应显示缺失提示');
  assert.equal(cleanRes.routes[0].totalGenerations, 1);
  const pickedMale = cleanRes.routes[0].nodes.find((n) => n.sourcePal?.gender === 'Male');
  assert.equal(pickedMale?.sourcePal?.instanceId, 'SHEEP_27', '代表去重应优先选无杂词条最高 IV 个体');

  // 极紧预算熔断测试
  const tightRes = solveBreedingCore(
    {
      targetSpeciesId: 'Anubis',
      requiredPassiveIds: ['Legend', 'CraftSpeed_up3', 'CraftSpeed_up2', 'Vampire'],
      inventoryOnly: false,
      maxGenerations: 4,
      prioritizeHighIv: false,
      ownedPals: dupOwned,
      speciesList: gameData.species,
      uniqueCombos: gameData.uniqueCombos,
    },
    { nodeBudget: 200, timeBudgetMs: 800 }
  );
  assert.equal(tightRes.truncatedByBudget, true, '超节点预算时必须置 truncatedByBudget=true 并优雅返回');
});

test('非库存模式允许野外补抓 1 只亲代完成特殊固定配方', () => {
  const owned = [
    makePal({
      instanceId: 'ONLY_UMIHEBI',
      speciesId: 'Umihebi',
      gender: 'Male',
      passiveIds: ['CraftSpeed_up3'],
    }),
  ];
  const res = solveBreedingCore({
    targetSpeciesId: 'Umihebi_Fire',
    requiredPassiveIds: ['CraftSpeed_up3'],
    inventoryOnly: false,
    maxGenerations: 2,
    prioritizeHighIv: false,
    ownedPals: owned,
    speciesList: gameData.species,
    uniqueCombos: gameData.uniqueCombos,
  });
  assert.ok(res.routes.length > 0);
  assertRouteLegality(res.routes[0], 'Umihebi_Fire');
  assert.ok(res.routes[0].missingWildSpeciesIds.length > 0);
});

test('据点红灯体检：搬运严重失衡（满地掉矿）、床位/饲料箱与大小写兼容', () => {
  const workers = [
    // Digtoise / Anubis 负责高采矿但没有搬运或搬运不足
    makePal({ instanceId: 'W_MINER_1', speciesId: 'DrillGame', level: 55, condensationStar: 4 }),
    makePal({ instanceId: 'W_MINER_2', speciesId: 'DrillGame', level: 55, condensationStar: 4 }),
    // 大小写不一致的真实存档物种名（BluePlatypus -> game_data 中为 Blueplatypus）
    makePal({ instanceId: 'W_WATER_1', speciesId: 'BluePlatypus', level: 40 }),
  ];
  const idlePool = [
    ...workers,
    makePal({
      instanceId: 'IDLE_LOCKED',
      speciesId: 'Anubis',
      level: 70,
      passiveIds: ['CraftSpeed_up3', 'Nocturnal'],
      location: { kind: 'base', baseCampId: 'OTHER_BASE' },
    }),
    makePal({
      instanceId: 'IDLE_FREE_TRANSPORT',
      speciesId: 'Anubis',
      level: 65,
      passiveIds: ['CraftSpeed_up2', 'Vampire'],
      location: { kind: 'palbox', boxPage: 2, boxSlot: 5 },
    }),
  ];

  const audit = auditBaseCampCore({
    baseCamp: {
      baseCampId: 'BASE_MINE',
      name: '采矿专精据点',
      guildId: 'G1',
      level: 20,
      pixelX: 500,
      pixelY: 500,
      gameX: 0,
      gameY: 0,
      workerPalIds: ['W_MINER_1', 'W_MINER_2', 'W_WATER_1'],
      facilities: [
        { instanceId: 'F1', objectId: 'CopperPit_2', isBuilt: true },
        { instanceId: 'F2', objectId: 'CoalPit', isBuilt: true },
        { instanceId: 'F3', objectId: 'BlastFurnace3', isBuilt: true },
      ],
      storedSchematicItemIds: [],
      palBedCount: 1, // 床位不足
      hotSpringCount: 0,
      foodBoxCount: 0, // 缺饲料箱
    },
    focus: 'nocturnal_24h',
    candidatePals: idlePool,
    lockedOtherBasePalIds: ['IDLE_LOCKED'],
    gameData: {
      species: gameData.species,
      passives: gameData.passives,
      facilities: gameData.facilities,
    },
  });

  assert.ok(audit.alerts.some((a) => a.title === '床位不足'));
  assert.ok(audit.alerts.some((a) => a.title === '缺少饲料箱'));
  assert.ok(audit.alerts.some((a) => a.title.includes('搬运严重失衡')), '应触发满地掉矿搬运失衡预警');
  const transportGap = audit.workBreakdown.find((w) => w.workType === 'Transport');
  assert.ok(transportGap, 'workBreakdown 应包含 Transport 缺口与替补');
  assert.ok(
    transportGap.topIdleCandidates.some((c) => c.pal.instanceId === 'IDLE_FREE_TRANSPORT'),
    '应推荐闲置搬运替补'
  );
  assert.ok(
    !transportGap.topIdleCandidates.some((c) => c.pal.instanceId === 'IDLE_LOCKED'),
    '严禁推荐其他据点已锁定的在岗帕鲁'
  );
  // 缺失工种应报红灯 error 而非黄灯 warn
  const missingAlert = audit.alerts.find((a) => a.title.includes('工种红灯空缺'));
  assert.ok(missingAlert, '缺工人时应报工种红灯空缺预警');
  assert.equal(missingAlert.severity, 'error', '工种硬缺口应使用 error 红灯级别');

  // 1.0/1.1 超越 Lv.5 的工作适应性（如满星阿努比斯基础手工 6 + 浓缩 +1 = Lv.7）不得被旧版 5 级上限截断
  const handcraftFacility = gameData.facilities.find((f) => f.requiredWork === 'Handcraft');
  assert.ok(handcraftFacility, 'gameData.facilities 应包含手工设施');
  const highTierAudit = auditBaseCampCore({
    baseCamp: {
      baseCampId: 'BASE_CRAFT',
      name: '流水线制造',
      guildId: 'G1',
      level: 20,
      pixelX: 500,
      pixelY: 500,
      gameX: 0,
      gameY: 0,
      workerPalIds: ['W_ANUBIS_4STAR'],
      facilities: [{ instanceId: 'FC1', objectId: handcraftFacility.id, isBuilt: true }],
      storedSchematicItemIds: [],
      palBedCount: 5,
      hotSpringCount: 1,
      foodBoxCount: 1,
    },
    focus: 'general',
    candidatePals: [
      makePal({ instanceId: 'W_ANUBIS_4STAR', speciesId: 'Anubis', level: 80, condensationStar: 4 }),
    ],
    lockedOtherBasePalIds: [],
    gameData: {
      species: gameData.species,
      passives: gameData.passives,
      facilities: gameData.facilities,
    },
  });
  const handcraftItem = highTierAudit.workBreakdown.find((w) => w.workType === 'Handcraft');
  assert.ok(
    handcraftItem && handcraftItem.currentMaxLevel >= 7,
    `满星阿努比斯手工等级应 >= 7（不再截断在 5），实际=${handcraftItem?.currentMaxLevel}`
  );

  // 预估产能 + 可持续挂机检测 + 监控台换挡模拟验证
  const brutalAudit = auditBaseCampCore({
    baseCamp: {
      baseCampId: 'BASE_OIL_TEST',
      name: '原油与矿场',
      guildId: 'G1',
      level: 20,
      pixelX: 500,
      pixelY: 500,
      gameX: 0,
      gameY: 0,
      workerPalIds: ['W_ANUBIS_4STAR'],
      facilities: [
        { instanceId: 'OIL1', objectId: 'OilPump', isBuilt: true },
        { instanceId: 'MINE1', objectId: 'CopperPit_2', isBuilt: true },
      ],
      storedSchematicItemIds: [],
      palBedCount: 4,
      hotSpringCount: 0,
      foodBoxCount: 1,
    },
    focus: 'nocturnal_24h',
    workGear: 'brutal',
    candidatePals: [
      makePal({ instanceId: 'W_ANUBIS_4STAR', speciesId: 'Anubis', level: 80, condensationStar: 4, passiveIds: ['CraftSpeed_up3'] }),
    ],
    lockedOtherBasePalIds: [],
    gameData: {
      species: gameData.species,
      passives: gameData.passives,
      facilities: gameData.facilities,
    },
  });
  assert.ok(brutalAudit.productionEstimates && brutalAudit.productionEstimates.length >= 2, '应输出原油与矿场预估产能');
  assert.ok(brutalAudit.sustainability && brutalAudit.sustainability.pillars.length === 4, '应输出 4 项可持续发展支柱');
  assert.equal(brutalAudit.sustainability.overall, 'risk', '无发电驱动采油机应报挂机风险');
  const copperBrutal = brutalAudit.productionEstimates.find((e) => e.key === 'mine_copper')?.estimatedPerHour ?? 0;
  const normalAudit = auditBaseCampCore({
    baseCamp: {
      baseCampId: 'BASE_OIL_TEST',
      name: '原油与矿场',
      guildId: 'G1',
      level: 20,
      pixelX: 500,
      pixelY: 500,
      gameX: 0,
      gameY: 0,
      workerPalIds: ['W_ANUBIS_4STAR'],
      facilities: [
        { instanceId: 'OIL1', objectId: 'OilPump', isBuilt: true },
        { instanceId: 'MINE1', objectId: 'CopperPit_2', isBuilt: true },
      ],
      storedSchematicItemIds: [],
      palBedCount: 4,
      hotSpringCount: 0,
      foodBoxCount: 1,
    },
    focus: 'nocturnal_24h',
    workGear: 'normal',
    candidatePals: [
      makePal({ instanceId: 'W_ANUBIS_4STAR', speciesId: 'Anubis', level: 80, condensationStar: 4, passiveIds: ['CraftSpeed_up3'] }),
    ],
    lockedOtherBasePalIds: [],
    gameData: {
      species: gameData.species,
      passives: gameData.passives,
      facilities: gameData.facilities,
    },
  });
  const copperNormal = normalAudit.productionEstimates?.find((e) => e.key === 'mine_copper')?.estimatedPerHour ?? 0;
  assert.ok(copperBrutal > copperNormal, `残酷换挡预估采矿产能 (${copperBrutal}) 应高于正常档 (${copperNormal})`);
});

test('Mod 存档兼容：未知 Mod 物种、5 词条超限、Lv.120 与 Mod 建筑安全跳过不崩溃', () => {
  const moddedOwned = [
    makePal({
      instanceId: 'MOD_CYBER_1',
      speciesId: 'Mod_CyberDragon_X',
      level: 120,
      gender: 'Female',
      passiveIds: ['Legend', 'Mod_HyperWork', 'Mod_Overclock', 'CraftSpeed_up3', 'Mod_ExtraSlot5'],
      location: { kind: 'base', baseCampId: 'BASE_MOD' },
    }),
    makePal({
      instanceId: 'VANILLA_SHEEP_M',
      speciesId: 'SheepBall',
      level: 50,
      gender: 'Male',
      passiveIds: ['CraftSpeed_up2'],
    }),
    makePal({
      instanceId: 'VANILLA_SHEEP_F',
      speciesId: 'SheepBall',
      level: 50,
      gender: 'Female',
      passiveIds: ['CraftSpeed_up3'],
    }),
  ];

  const breedRes = solveBreedingCore({
    targetSpeciesId: 'SheepBall',
    requiredPassiveIds: ['CraftSpeed_up2', 'CraftSpeed_up3'],
    inventoryOnly: true,
    maxGenerations: 2,
    prioritizeHighIv: false,
    ownedPals: moddedOwned,
    speciesList: gameData.species,
    uniqueCombos: gameData.uniqueCombos,
  });
  assert.ok(breedRes.routes.length > 0, '含 Mod 帕鲁的库存应仍能为原版目标算出合法路线');
  assert.ok(breedRes.note?.includes('已自动跳过 1 只 Mod 物种'), `应温和提示跳过的 Mod 物种：${breedRes.note}`);

  const baseAudit = auditBaseCampCore({
    baseCamp: {
      baseCampId: 'BASE_MOD',
      name: 'Mod 实验基地',
      guildId: 'G1',
      level: 25,
      pixelX: 500,
      pixelY: 500,
      gameX: 0,
      gameY: 0,
      workerPalIds: ['MOD_CYBER_1', 'VANILLA_SHEEP_M'],
      facilities: [
        { instanceId: 'M1', objectId: 'Mod_SuperReactor_9000', isBuilt: true },
        { instanceId: 'M2', objectId: 'CopperPit_2', isBuilt: true },
      ],
      storedSchematicItemIds: [],
      palBedCount: 2,
      hotSpringCount: 1,
      foodBoxCount: 1,
    },
    focus: 'nocturnal_24h',
    candidatePals: moddedOwned,
    lockedOtherBasePalIds: [],
    gameData: {
      species: gameData.species,
      passives: gameData.passives,
      facilities: gameData.facilities,
    },
  });
  assert.ok(baseAudit.healthScore >= 10 && baseAudit.healthScore <= 100);
  assert.ok(baseAudit.sustainability && baseAudit.sustainability.pillars.length === 4);

  const modStats = inspectSaveModStats(
    {
      schemaVersion: 2,
      worldMeta: {
        worldName: 'ModWorld',
        inGameDay: 40,
        hostPlayerLevel: 120,
        compression: 'PlM1_Oodle',
        uncompressedBytes: 1024,
        parseDurationMs: 12,
        savedUsingMod: true,
        loadedParts: { hasLevelSav: true, hasPlayerSav: true, hasGlobalPalStorage: false, hasWorldOptionSav: true },
      },
      guilds: [],
      players: [],
      defaultPlayerUid: 'P1',
      pals: moddedOwned,
      baseCamps: [],
      health: { dynamicDroppedItemCount: 0, totalCharacterCount: 3, orphanPalCount: 0, mapObjectCount: 2, alerts: [] },
      warnings: [],
    },
    gameData.species,
    gameData.passives
  );
  assert.equal(modStats.isModded, true);
  assert.equal(modStats.modPalCount, 1);
  assert.deepEqual(modStats.unknownSpeciesIds, ['Mod_CyberDragon_X']);
  assert.ok(modStats.unknownPassiveIds.includes('Mod_HyperWork'));
});

test('多人联机 / 专属服务器视角隔离：按玩家与公会隔离帕鲁箱、队伍与据点，全服模式可一键展开', () => {
  const mpSave = {
    schemaVersion: 2,
    worldMeta: {
      worldName: 'Dedicated Server 1.1',
      inGameDay: 120,
      hostPlayerLevel: 80,
      compression: 'PlM1_Oodle',
      uncompressedBytes: 4096,
      parseDurationMs: 42,
      loadedParts: { hasLevelSav: true, hasPlayerSav: true, hasGlobalPalStorage: true, hasWorldOptionSav: true },
    },
    guilds: [
      { guildId: 'GUILD_A', guildName: '拂晓公会', adminPlayerUid: 'P_ALICE', memberPlayerUids: ['P_ALICE', 'P_BOB'], baseCampIds: ['CAMP_A1'] },
      { guildId: 'GUILD_B', guildName: '夜星公会', adminPlayerUid: 'P_CHARLIE', memberPlayerUids: ['P_CHARLIE'], baseCampIds: ['CAMP_B1'] },
    ],
    players: [
      { playerUid: 'P_ALICE', nickname: 'Alice', level: 80, technologyPoints: 0, ancientTechnologyPoints: 0, unlockedRecipes: [], relicPossessNum: 0, obtainedRelicGuids: [], unlockedFastTravelGuids: [], obtainedNoteIds: [], defeatedBossIds: [], questProgress: {}, palCaptureCounts: {}, ownedSchematicItemIds: [], guildId: 'GUILD_A' },
      { playerUid: 'P_BOB', nickname: 'Bob', level: 75, technologyPoints: 0, ancientTechnologyPoints: 0, unlockedRecipes: [], relicPossessNum: 0, obtainedRelicGuids: [], unlockedFastTravelGuids: [], obtainedNoteIds: [], defeatedBossIds: [], questProgress: {}, palCaptureCounts: {}, ownedSchematicItemIds: [], guildId: 'GUILD_A' },
      { playerUid: 'P_CHARLIE', nickname: 'Charlie', level: 70, technologyPoints: 0, ancientTechnologyPoints: 0, unlockedRecipes: [], relicPossessNum: 0, obtainedRelicGuids: [], unlockedFastTravelGuids: [], obtainedNoteIds: [], defeatedBossIds: [], questProgress: {}, palCaptureCounts: {}, ownedSchematicItemIds: [], guildId: 'GUILD_B' },
    ],
    defaultPlayerUid: 'P_ALICE',
    pals: [
      makePal({ instanceId: 'ALICE_BOX', speciesId: 'Anubis', ownerPlayerUid: 'P_ALICE', guildId: 'GUILD_A', location: { kind: 'palbox', boxPage: 1, boxSlot: 1 } }),
      makePal({ instanceId: 'BOB_PRIVATE_BOX', speciesId: 'JetDragon', ownerPlayerUid: 'P_BOB', guildId: 'GUILD_A', location: { kind: 'palbox', boxPage: 1, boxSlot: 2 } }),
      makePal({ instanceId: 'BOB_IN_GUILD_A_BASE', speciesId: 'Umihebi_Fire', ownerPlayerUid: 'P_BOB', guildId: 'GUILD_A', location: { kind: 'base', baseCampId: 'CAMP_A1' } }),
      makePal({ instanceId: 'CHARLIE_BOX', speciesId: 'KingWhale', ownerPlayerUid: 'P_CHARLIE', guildId: 'GUILD_B', location: { kind: 'palbox', boxPage: 1, boxSlot: 1 } }),
      makePal({ instanceId: 'CHARLIE_BASE', speciesId: 'DrillGame', ownerPlayerUid: 'P_CHARLIE', guildId: 'GUILD_B', location: { kind: 'base', baseCampId: 'CAMP_B1' } }),
      makePal({ instanceId: 'GLOBAL_PAL', speciesId: 'SheepBall', location: { kind: 'global_storage', boxPage: 1, boxSlot: 1 } }),
    ],
    baseCamps: [
      { baseCampId: 'CAMP_A1', name: '拂晓主基地', guildId: 'GUILD_A', level: 20, pixelX: 100, pixelY: 100, gameX: 0, gameY: 0, workerPalIds: ['BOB_IN_GUILD_A_BASE'], facilities: [], storedSchematicItemIds: [], palBedCount: 5, hotSpringCount: 1, foodBoxCount: 1 },
      { baseCampId: 'CAMP_B1', name: '夜星矿场', guildId: 'GUILD_B', level: 20, pixelX: 200, pixelY: 200, gameX: 10, gameY: 10, workerPalIds: ['CHARLIE_BASE'], facilities: [], storedSchematicItemIds: [], palBedCount: 5, hotSpringCount: 1, foodBoxCount: 1 },
    ],
    health: { dynamicDroppedItemCount: 0, totalCharacterCount: 6, orphanPalCount: 0, mapObjectCount: 0, alerts: [] },
    warnings: [],
  };

  const aliceScoped = scopeSaveForPlayer(mpSave, 'P_ALICE', true);
  assert.deepEqual(
    aliceScoped.baseCamps.map((b) => b.baseCampId),
    ['CAMP_A1'],
    'Alice 视角应仅包含拂晓公会据点'
  );
  const alicePalIds = aliceScoped.pals.map((p) => p.instanceId).sort();
  assert.deepEqual(
    alicePalIds,
    ['ALICE_BOX', 'BOB_IN_GUILD_A_BASE', 'GLOBAL_PAL'],
    'Alice 视角应包含本人私人箱、同公会据点在岗帕鲁与全局箱，不得混入 Bob 私人箱或他公会帕鲁'
  );

  const charlieScoped = scopeSaveForPlayer(mpSave, 'P_CHARLIE', true);
  assert.deepEqual(charlieScoped.baseCamps.map((b) => b.baseCampId), ['CAMP_B1']);
  assert.deepEqual(
    charlieScoped.pals.map((p) => p.instanceId).sort(),
    ['CHARLIE_BASE', 'CHARLIE_BOX', 'GLOBAL_PAL']
  );

  const adminAll = scopeSaveForPlayer(mpSave, 'P_ALICE', false);
  assert.equal(adminAll.pals.length, 6, '服主全服模式应展开全部玩家与公会帕鲁');
  assert.equal(adminAll.baseCamps.length, 2, '服主全服模式应展开全部公会据点');
});

test('真实 2026 存档 326 只帕鲁端到端压测（通过环境变量 PALPAGOS_PARSED_JSON 启用）', () => {
  const parsedPath = process.env.PALPAGOS_PARSED_JSON;
  if (!parsedPath || !fs.existsSync(parsedPath)) return;

  const save = JSON.parse(fs.readFileSync(parsedPath, 'utf-8'));
  assert.ok(save.pals.length >= 300);

  for (const target of ['Anubis', 'Umihebi_Fire']) {
    for (const maxGen of [2, 3, 4]) {
      const res = solveBreedingCore({
        targetSpeciesId: target,
        requiredPassiveIds: ['CraftSpeed_up2', 'CraftSpeed_up3'],
        inventoryOnly: true,
        maxGenerations: maxGen,
        prioritizeHighIv: false,
        ownedPals: save.pals,
        speciesList: gameData.species,
        uniqueCombos: gameData.uniqueCombos,
      });
      assert.ok(res.elapsedMs <= 1200, `${target} G${maxGen} 耗时过高: ${res.elapsedMs}ms`);
      for (const r of res.routes) {
        assertRouteLegality(r, target);
      }
      console.log(
        `  [REAL-SAVE BENCH] target=${target} maxGen=${maxGen}: routes=${res.routes.length}, elapsed=${res.elapsedMs}ms, truncated=${res.truncatedByBudget}, best=${res.routes[0]?.totalGenerations ?? '-'}G/${res.routes[0]?.estimatedTotalCakes ?? '-'}cakes`
      );
    }
  }

  for (const camp of save.baseCamps) {
    const locked = save.baseCamps
      .filter((b) => b.baseCampId !== camp.baseCampId)
      .flatMap((b) => b.workerPalIds);
    const audit = auditBaseCampCore({
      baseCamp: camp,
      focus: 'nocturnal_24h',
      candidatePals: save.pals,
      lockedOtherBasePalIds: locked,
      gameData: {
        species: gameData.species,
        passives: gameData.passives,
        facilities: gameData.facilities,
      },
    });
    assert.ok(audit.healthScore >= 10 && audit.healthScore <= 100);
    console.log(
      `  [REAL-BASE AUDIT] ${camp.name}: score=${audit.healthScore}, alerts=${audit.alerts.map((a) => a.title).join(' | ')}`
    );
  }
});

test('据点透明体检：全局箱重复 ID 去重、11 项增益雕像、放牧食材/素材分流与 100 分扣分账单恒等式', () => {
  // 1) dedupeBaseWorkers 必须过滤 GlobalPalStorage 同 instanceId 副本且优先保留 location.kind === 'base'
  const duplicatedPool = [
    makePal({ instanceId: 'DUP_1', speciesId: 'Anubis', location: { kind: 'global_storage', boxPage: 1, boxSlot: 1 } }),
    makePal({ instanceId: 'DUP_1', speciesId: 'Anubis', location: { kind: 'base', baseCampId: 'B1' } }),
    makePal({ instanceId: 'UNIQUE_2', speciesId: 'ChickenPal', location: { kind: 'base', baseCampId: 'B1' } }),
  ];
  const deduped = dedupeBaseWorkers(['DUP_1', 'UNIQUE_2'], duplicatedPool);
  assert.equal(deduped.length, 2, '重复 instanceId 必须去重为 2 只');
  assert.equal(deduped.find((p) => p.instanceId === 'DUP_1')?.location.kind, 'base', '应优先保留据点本体记录');

  // 2) 纯素材放牧（趴趴鲶/美露帕/绸笠蛾）不计入口粮产出，骑士蜂/波霸牛/皮皮鸡计入食材产出
  const ranchPals = [
    makePal({ instanceId: 'R_OIL', speciesId: 'LazyCatfish', location: { kind: 'base', baseCampId: 'B_RANCH' } }),
    makePal({ instanceId: 'R_WOOL', speciesId: 'Alpaca', location: { kind: 'base', baseCampId: 'B_RANCH' } }),
    makePal({ instanceId: 'R_CLOTH', speciesId: 'WhiteMoth', location: { kind: 'base', baseCampId: 'B_RANCH' } }),
  ];
  const matOnlyAudit = auditBaseCampCore({
    baseCamp: {
      baseCampId: 'B_RANCH',
      name: '素材牧场',
      guildId: 'G1',
      level: 20,
      pixelX: 500,
      pixelY: 500,
      gameX: 0,
      gameY: 0,
      workerPalIds: ['R_OIL', 'R_WOOL', 'R_CLOTH'],
      facilities: [{ instanceId: 'MF1', objectId: 'MonsterFarm', isBuilt: true }],
      storedSchematicItemIds: [],
      palBedCount: 4,
      hotSpringCount: 1,
      foodBoxCount: 1,
    },
    focus: 'balanced',
    candidatePals: ranchPals,
    lockedOtherBasePalIds: [],
    gameData,
  });
  assert.equal(matOnlyAudit.sustainability?.estimatedFoodOutputPerHour, 0, '纯素材放牧宠不得虚报口粮产出');
  assert.ok(matOnlyAudit.productionEstimates?.some((e) => e.key === 'ranch_material' && e.estimatedPerHour > 0));
  assert.ok(!matOnlyAudit.productionEstimates?.some((e) => e.key === 'ranch_food'));

  // 3) 真实示范存档 3 座据点全量核验：Base #2 去重 19 只、11 项增益雕像全识别、每座据点严格满足 100 + sum(delta) === healthScore
  const demoSave = JSON.parse(fs.readFileSync(path.join(repoRoot, 'public/data/game/demo_save.json'), 'utf8'));
  for (const camp of demoSave.baseCamps) {
    const locked = demoSave.baseCamps
      .filter((b) => b.baseCampId !== camp.baseCampId)
      .flatMap((b) => b.workerPalIds);
    const res = auditBaseCampCore({
      baseCamp: camp,
      focus: 'balanced',
      workGear: 'normal',
      candidatePals: demoSave.pals,
      lockedOtherBasePalIds: locked,
      gameData,
    });
    const sumDelta = (res.scoreBreakdown ?? []).reduce((s, d) => s + d.delta, 0);
    const expectedScore = Math.max(10, Math.min(100, 100 + sumDelta));
    assert.equal(res.healthScore, expectedScore, `${camp.name} 评分必须与 100 + 扣分明细严格一致`);
    assert.equal(res.dedupedWorkerCount, camp.workerPalIds.length, `${camp.name} 去重在岗数应等于去重 workerPalIds`);
  }
  const hubCamp = demoSave.baseCamps[1];
  const hubAudit = auditBaseCampCore({
    baseCamp: hubCamp,
    focus: 'balanced',
    workGear: 'normal',
    candidatePals: demoSave.pals,
    lockedOtherBasePalIds: [],
    gameData,
  });
  assert.equal(hubAudit.dedupedWorkerCount, 19, '高级矿脉枢纽去重在岗数应为 19（不再把全局箱副本算成 20）');
  assert.equal(hubAudit.buffFacilityChecklist?.length, 15, '应返回完整 15 项 1.1 官方全据点增益设施清单');
  assert.equal(hubAudit.activeBuffs?.length, 12, '高级矿脉枢纽应完整识别 12 项实建增益设施（含帕鲁工作研究所，圣火台未建）');
  assert.equal(hubAudit.baseAuraChecklist?.length, 23, '应返回完整 23 项 1.1 全据点光环帕鲁与育婴师词条清查（含双海月联动）');
  const flameStatue = hubAudit.buffFacilityChecklist?.find((b) => b.id === 'flame_cauldron');
  const medStatue = hubAudit.buffFacilityChecklist?.find((b) => b.id === 'witch_cauldron');
  assert.equal(flameStatue?.built, false, '圣火台 (OlympicCauldron) 未建造，不得与魔女之釜混淆');
  assert.equal(medStatue?.built, true, '魔女之釜 (Cauldron) 属于制药雕像且已建造');
  assert.ok(hubAudit.baseAuraChecklist?.some((a) => a.id === 'aura_braloha' && a.active), '应识别高级矿脉枢纽在岗的梁叶龙光环');
  // 电力缺失不应在 power 和 workforce 里被重复扣两次分
  const elecDeductions = (hubAudit.scoreBreakdown ?? []).filter((d) => d.reasonZh.includes('发电'));
  assert.equal(elecDeductions.length, 1, '缺失发电帕鲁只应扣一次分，不得双重扣分');
});

test('1.1 全据点光环与词条物理：重岩龟采矿+1、梅莉姆农田增产、可可棉花糖省粮、啦啦队不污染帕鲁工速', () => {
  // 1) 重岩龟部署后应使同据点其他帕鲁的采矿有效等级 +1
  const baseWithMinerOnly = auditBaseCampCore({
    baseCamp: {
      baseCampId: 'B_AURA',
      name: '光环测试',
      guildId: 'G1',
      level: 20,
      pixelX: 500,
      pixelY: 500,
      gameX: 0,
      gameY: 0,
      workerPalIds: ['M1'],
      facilities: [{ instanceId: 'F1', objectId: 'CopperPit_2', isBuilt: true }],
      storedSchematicItemIds: [],
      palBedCount: 4,
      hotSpringCount: 1,
      foodBoxCount: 1,
    },
    focus: 'balanced',
    candidatePals: [makePal({ instanceId: 'M1', speciesId: 'Anubis', level: 50, condensationStar: 0 })],
    lockedOtherBasePalIds: [],
    gameData,
  });
  const baseWithCubeTurtle = auditBaseCampCore({
    baseCamp: {
      baseCampId: 'B_AURA',
      name: '光环测试',
      guildId: 'G1',
      level: 20,
      pixelX: 500,
      pixelY: 500,
      gameX: 0,
      gameY: 0,
      workerPalIds: ['M1', 'AURA_TURTLE'],
      facilities: [{ instanceId: 'F1', objectId: 'CopperPit_2', isBuilt: true }],
      storedSchematicItemIds: [],
      palBedCount: 4,
      hotSpringCount: 1,
      foodBoxCount: 1,
    },
    focus: 'balanced',
    candidatePals: [
      makePal({ instanceId: 'M1', speciesId: 'Anubis', level: 50, condensationStar: 0 }),
      makePal({ instanceId: 'AURA_TURTLE', speciesId: 'CubeTurtle', level: 50, condensationStar: 0 }),
    ],
    lockedOtherBasePalIds: [],
    gameData,
  });
  const lvBefore = baseWithMinerOnly.workBreakdown.find((w) => w.workType === 'Mining')?.currentMaxLevel ?? 0;
  const lvAfter = baseWithCubeTurtle.workBreakdown.find((w) => w.workType === 'Mining')?.currentMaxLevel ?? 0;
  assert.equal(lvAfter, lvBefore + 1, `部署重岩龟后其他帕鲁采矿等级应 +1 (${lvBefore} -> ${lvAfter})`);

  // 2) 啦啦队 (TrainerWorkSpeed_UP_1) 只加玩家本人，不得提高帕鲁制造工力
  const makeCraftAudit = (passives) =>
    auditBaseCampCore({
      baseCamp: {
        baseCampId: 'B_TRAINER',
        name: '词条口径验证',
        guildId: 'G1',
        level: 20,
        pixelX: 500,
        pixelY: 500,
        gameX: 0,
        gameY: 0,
        workerPalIds: ['W1'],
        facilities: [{ instanceId: 'FC1', objectId: 'Factory_Hard_04', isBuilt: true }],
        storedSchematicItemIds: [],
        palBedCount: 2,
        hotSpringCount: 1,
        foodBoxCount: 1,
      },
      focus: 'balanced',
      candidatePals: [makePal({ instanceId: 'W1', speciesId: 'Anubis', level: 50, passiveIds: passives })],
      lockedOtherBasePalIds: [],
      gameData,
    });
  const plainCraft = makeCraftAudit([]).productionEstimates?.find((e) => e.key === 'handcraft')?.estimatedPerHour ?? 0;
  const motivatorCraft =
    makeCraftAudit(['TrainerWorkSpeed_UP_1']).productionEstimates?.find((e) => e.key === 'handcraft')?.estimatedPerHour ?? 0;
  assert.equal(motivatorCraft, plainCraft, '啦啦队仅对玩家生效，不得污染帕鲁手工有效工力');

  // 3) 神树苗床 (-50% 饱腹) 与可可棉花糖光环 (-25% 饱腹) 应真实降低口粮消耗
  const normalFoodDemand = makeCraftAudit([]).sustainability?.totalFoodDemandPerHour ?? 0;
  const seedlingFoodDemand = makeCraftAudit(['WorldTree_FullStomach']).sustainability?.totalFoodDemandPerHour ?? 0;
  assert.ok(seedlingFoodDemand < normalFoodDemand, `神树苗床应显著降低口粮消耗 (${seedlingFoodDemand} < ${normalFoodDemand})`);
});

test('1.1 帕鲁工作研究所 168 项目录解析与据点产能真实乘入', () => {
  assert.equal(LAB_RESEARCH_CATALOG.length, 168, '1.1 研究所应完整收录 168 项研究');
  const demoSave = JSON.parse(
    fs.readFileSync(path.join(repoRoot, 'public/data/game/demo_save.json'), 'utf-8')
  );
  const guild = demoSave.guilds[0];
  const lab = evaluateGuildLabResearch(guild);
  assert.equal(lab.completedCount, 20, `示范档应完成 20 项研究所节点，实际=${lab.completedCount}`);
  assert.equal(lab.oilExtractionBonusPct, 50, '示范档应累计采油效率 +50% (Mining4 + Mining4_2)');
  assert.equal(lab.workSpeedBonusPct.Mining, 35, '示范档采矿工速加成应为 +35%');
  assert.equal(lab.currentResearch?.def.id, 'Mining1_5');

  // 对比同一油田基地在「无研究所」vs「带示范档研究所」时的原油预估产量
  const oilCamp = demoSave.baseCamps[2];
  const noLabAudit = auditBaseCampCore({
    baseCamp: oilCamp,
    focus: 'balanced',
    workGear: 'normal',
    candidatePals: demoSave.pals,
    lockedOtherBasePalIds: [],
    gameData,
  });
  const withLabAudit = auditBaseCampCore({
    baseCamp: oilCamp,
    guild,
    focus: 'balanced',
    workGear: 'normal',
    candidatePals: demoSave.pals,
    lockedOtherBasePalIds: [],
    gameData,
  });
  const oilNoLab = noLabAudit.productionEstimates?.find((e) => e.key === 'oil')?.estimatedPerHour ?? 0;
  const oilWithLab = withLabAudit.productionEstimates?.find((e) => e.key === 'oil')?.estimatedPerHour ?? 0;
  assert.ok(oilWithLab > oilNoLab, `计入研究所 +50% 采油后原油产能应提升 (${oilWithLab} > ${oilNoLab})`);
  assert.ok(
    withLabAudit.productionEstimates?.find((e) => e.key === 'oil')?.formulaZh?.includes('研究所采油 +50%'),
    '原油推导公式应透明列出研究所采油加成'
  );
});

test('实时存档物品库存：大小写不敏感归一化、蛋糕细分统计与联机公会隔离', () => {
  const mockSave = {
    guilds: [
      { guildId: 'G1', guildChestItemCounts: { bone: 100, Cake03: 15 } },
      { guildId: 'G2', guildChestItemCounts: { Bone: 9999, Cake: 500 } },
    ],
    baseCamps: [
      { baseCampId: 'B1', guildId: 'G1', storedItemCounts: { Bone: 50, Cake: 12, CrudeOil: 800 } },
      { baseCampId: 'B2', guildId: 'G2', storedItemCounts: { CrudeOil: 99999 } },
    ],
  };
  const player = { inventoryItemCounts: { Money: 5000, Cake02: 3 } };
  const g1 = mockSave.guilds[0];
  const inv = buildInventoryCountsMap(mockSave, player, g1);

  assert.equal(inv.getCount('Bone'), 150, '小写 bone 与大写 Bone 应自动合并');
  assert.equal(inv.getCount('bone'), 150);
  assert.equal(inv.getCount('CrudeOil'), 800, '应仅统计本公会据点箱，隔离 G2 据点库存');
  assert.equal(inv.getCount('Money'), 5000);

  const cakes = getCakeBreakdown(inv);
  assert.equal(cakes.total, 30);
  assert.equal(cakes.regular, 12);
  assert.equal(cakes.mushroom, 3);
  assert.equal(cakes.vegetable, 15);
});

test('全站拼音搜索与中英文严格隔离：中文支持全拼/简拼/混拼并阻断英文，英文阻断中文与拼音', () => {
  const jetFields = {
    zh: ['空涡龙', '导弹发射器'],
    en: ['Jetragon', 'Aerial Missile'],
    common: ['135', '#135'],
  };
  const passiveFields = {
    zh: ['卓绝技艺', '工作速度 +75% (SAN 不变)'],
    en: ['Remarkable Craftsmanship', 'Work Speed +75%'],
  };
  const lvFields = {
    zh: ['绿苔绒怪'],
    en: ['Mossanda'],
    common: ['033', '#033'],
  };

  // 中文模式：汉字 / 全拼 / 首字母 / 混拼 / ü→v / 编号全部命中
  assert.equal(matchesLocalizedSearch('空涡龙', jetFields, 'zh'), true);
  assert.equal(matchesLocalizedSearch('kongwolong', jetFields, 'zh'), true);
  assert.equal(matchesLocalizedSearch('kwl', jetFields, 'zh'), true);
  assert.equal(matchesLocalizedSearch('kongwl', jetFields, 'zh'), true);
  assert.equal(matchesLocalizedSearch('#135', jetFields, 'zh'), true);
  assert.equal(matchesLocalizedSearch('zjjy', passiveFields, 'zh'), true);
  assert.equal(matchesLocalizedSearch('zhuojuejiyi', passiveFields, 'zh'), true);
  assert.equal(matchesLocalizedSearch('lv', lvFields, 'zh'), true);
  assert.equal(startsWithLocalizedSearch('kwl', '空涡龙', 'Jetragon', 'zh'), true);

  // 中文模式：严格阻断英文名与常规英文词，同时精准放行 SAN / HP / IV / DPS 等游戏高频缩写
  assert.equal(matchesLocalizedSearch('Jetragon', jetFields, 'zh'), false);
  assert.equal(matchesLocalizedSearch('missile', jetFields, 'zh'), false);
  assert.equal(matchesLocalizedSearch('Remarkable', passiveFields, 'zh'), false);
  assert.equal(matchesLocalizedSearch('SAN', passiveFields, 'zh'), true, '中文模式应支持高频游戏缩写 SAN');
  assert.equal(matchesLocalizedSearch('HP', { zh: ['血量 +20%'], en: ['HP +20%'] }, 'zh'), true, '中文模式应支持 HP 缩写');
  assert.equal(matchesLocalizedSearch('DPS', { zh: ['高额输出技能'], en: ['High DPS'] }, 'zh'), true, '中文模式应支持 DPS 缩写');
  assert.equal(matchesLocalizedSearch('Mossanda', lvFields, 'zh'), false);

  // 英文模式：英文命中，严格阻断中文汉字与拼音
  assert.equal(matchesLocalizedSearch('jetragon', jetFields, 'en'), true);
  assert.equal(matchesLocalizedSearch('remarkable', passiveFields, 'en'), true);
  assert.equal(matchesLocalizedSearch('#135', jetFields, 'en'), true);
  assert.equal(matchesLocalizedSearch('空涡龙', jetFields, 'en'), false);
  assert.equal(matchesLocalizedSearch('kwl', jetFields, 'en'), false);
  assert.equal(matchesLocalizedSearch('kongwolong', jetFields, 'en'), false);
  assert.equal(matchesLocalizedSearch('zjjy', passiveFields, 'en'), false);

  // 全量 1,104 物品实测：中文模式下输入 Cake / Coal / Rifle 必须 0 命中，dangao 命中蛋糕
  const extra = JSON.parse(
    fs.readFileSync(path.join(repoRoot, 'public/data/game/encyclopedia_extra.json'), 'utf-8')
  );
  const countZh = (q) =>
    extra.items.filter((it) =>
      matchesLocalizedSearch(q, { zh: [it.nameZh], zhDesc: [it.descZh], en: [it.nameEn, it.descEn] }, 'zh')
    ).length;
  assert.equal(countZh('Cake'), 0, '中文模式下搜 Cake 应 0 命中（不得误撞长句拼音）');
  assert.equal(countZh('Coal'), 0, '中文模式下搜 Coal 应 0 命中');
  assert.equal(countZh('Rifle'), 0, '中文模式下搜 Rifle 应 0 命中');
  assert.ok(countZh('dangao') >= 5, '中文模式下搜 dangao 应命中 5 种蛋糕');
});

test('poster-scoring separates Combat/Work/Mount aces, deduplicates species, and strips UE markup', () => {
  const passiveMap = new Map(gameData.passives.map((p) => [p.id, p]));
  const speciesMap = buildSpeciesLookup(gameData.species);

  const combatFrost = makePal({
    instanceId: 'combat-1',
    speciesId: 'SnowTigerBeastMan',
    level: 65,
    condensationStar: 4,
    ivs: { hp: 100, shot: 100, melee: 100, defense: 100 },
    passiveIds: ['Legend', 'PAL_ALLAttack_up3', 'Nushi', 'Witch'],
    location: { kind: 'palbox', boxPage: 1, boxSlot: 1 },
  });
  const mountDeer = makePal({
    instanceId: 'mount-1',
    speciesId: 'Deer',
    level: 65,
    condensationStar: 4,
    ivs: { hp: 100, shot: 100, melee: 100, defense: 100 },
    passiveIds: ['Legend', 'MoveSpeed_up_3', 'Stamina_Up_3', 'MoveSpeed_up_2'],
    location: { kind: 'palbox', boxPage: 1, boxSlot: 2 },
  });
  const combatDeerDup = makePal({
    instanceId: 'combat-deer-2',
    speciesId: 'Deer',
    level: 65,
    condensationStar: 4,
    ivs: { hp: 100, shot: 100, melee: 100, defense: 100 },
    passiveIds: ['Legend', 'PAL_ALLAttack_up3', 'Salvation', 'CoolTimeReduction_Up_1'],
    location: { kind: 'palbox', boxPage: 1, boxSlot: 3 },
  });
  const workAnubis = makePal({
    instanceId: 'work-1',
    speciesId: 'Anubis',
    level: 60,
    condensationStar: 4,
    ivs: { hp: 80, shot: 80, melee: 80, defense: 80 },
    passiveIds: ['CraftSpeed_up3', 'CraftSpeed_up2', 'Vampire', 'PAL_CorporateSlave'],
    location: { kind: 'base', baseCampId: 'camp-1' },
  });
  const partyShark = makePal({
    instanceId: 'party-1',
    speciesId: 'SharkKid',
    level: 65,
    condensationStar: 4,
    passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive'],
    location: { kind: 'party' },
  });

  // 跑图坐骑绝对不能在战斗评分里压过正经战斗宠
  assert.ok(
    scorePalForCombat(combatFrost, passiveMap, speciesMap.get(combatFrost.speciesId)) >
      scorePalForCombat(mountDeer, passiveMap, speciesMap.get(mountDeer.speciesId)) + 100,
    'Combat build must heavily outscore pure speed mount'
  );

  // 三项之最按定位独立评定且严格去重
  const hof = selectHallOfFamePals([combatFrost, mountDeer, combatDeerDup, workAnubis, partyShark], passiveMap, speciesMap);
  assert.equal(hof.combatAce?.instanceId, 'combat-1');
  assert.equal(hof.mountAce?.instanceId, 'mount-1');
  assert.equal(hof.workAce?.instanceId, 'work-1');
  const uniqueSpecies = new Set([hof.combatAce?.speciesId, hof.workAce?.speciesId, hof.mountAce?.speciesId]);
  assert.equal(uniqueSpecies.size, 3, 'Hall of Fame slots must not duplicate species');

  // 单宠定位识别
  assert.equal(detectPalRole(combatFrost, passiveMap, speciesMap.get(combatFrost.speciesId)), 'combat');
  assert.equal(detectPalRole(mountDeer, passiveMap, speciesMap.get(mountDeer.speciesId)), 'mount');
  assert.equal(detectPalRole(workAnubis, passiveMap, speciesMap.get(workAnubis.speciesId)), 'work');
  assert.equal(detectPalRole(partyShark, passiveMap, speciesMap.get(partyShark.speciesId)), 'support');

  // 随身阵容优先真随身，空随身自动按物种去重补位
  const realP = selectPartyOrFallback([combatFrost, partyShark], passiveMap, speciesMap);
  assert.equal(realP.isRealParty, true);
  assert.equal(realP.pals.length, 1);
  assert.equal(realP.pals[0].instanceId, 'party-1');

  const fallbackP = selectPartyOrFallback([combatFrost, mountDeer, combatDeerDup, workAnubis], passiveMap, speciesMap);
  assert.equal(fallbackP.isRealParty, false);
  assert.equal(fallbackP.pals.length, 3, 'Fallback squad deduplicates species');

  // IV 评级与 UE 富文本清洗
  assert.equal(getPalIvGrade(combatFrost).grade, 'S+');
  assert.equal(stripRichMarkup('减少SAN值下降速度<NumBlue_13>+20.0%</> <Status_Up>免疫</>爆破'), '减少SAN值下降速度+20.0% 免疫爆破');
});

test('navigation-history serializes/parses tabs, sub-tabs, and in-place modal overlays cleanly', () => {
  const init = createInitialNavSnapshot('#guide/resource_plan?item=AncientParts2');
  assert.equal(isAppNavSnapshot(init), true);
  assert.equal(init.idx, 0);
  assert.equal(init.tab, 'guide');
  assert.equal(init.subTab, 'resource_plan');
  assert.deepEqual(init.overlay, { kind: 'item', itemId: 'AncientParts2' });
  assert.equal(init.overlayDepth, 1);
  assert.equal(buildNavHash(init), '#guide/resource_plan?item=AncientParts2');

  const palHash = buildNavHash({ tab: 'teams', subTab: 'supreme', overlay: { kind: 'pal', speciesId: 'JetDragon' } });
  assert.equal(palHash, '#teams/supreme?pal=JetDragon');
  const parsedPal = parseNavHash(palHash);
  assert.equal(parsedPal.tab, 'teams');
  assert.equal(parsedPal.subTab, 'supreme');
  assert.deepEqual(parsedPal.overlay, { kind: 'pal', speciesId: 'JetDragon' });

  const detailHash = buildNavHash({ tab: 'codex', subTab: 'paldex', overlay: { kind: 'codex_pal', speciesId: 'SheepBall' } });
  assert.equal(detailHash, '#codex/paldex?detail=SheepBall');
  assert.deepEqual(parseNavHash(detailHash).overlay, { kind: 'codex_pal', speciesId: 'SheepBall' });

  const skillHash = buildNavHash({ tab: 'codex', subTab: 'paldex', overlay: { kind: 'codex_skill', skillId: 'Unique_SheepBall_Roll' } });
  assert.equal(skillHash, '#codex/paldex?skill=Unique_SheepBall_Roll');
  assert.deepEqual(parseNavHash(skillHash).overlay, { kind: 'codex_skill', skillId: 'Unique_SheepBall_Roll' });

  // Invalid hashes (including malformed percent encoding) fall back safely without throwing URIError
  assert.equal(parseNavHash('#unknown_xyz').tab, 'overview');
  assert.equal(parseNavHash('').tab, 'overview');
  const malformed = parseNavHash('#palbox/100%');
  assert.equal(malformed.tab, 'palbox');
  assert.equal(malformed.subTab, '100%');

  // Same-target deduplication prevents duplicate history stack entries
  assert.equal(
    isSameNavTarget(
      { tab: 'guide', subTab: 'resource_plan', overlay: { kind: 'item', itemId: 'Money' } },
      { tab: 'guide', subTab: 'resource_plan', overlay: { kind: 'item', itemId: 'Money' } }
    ),
    true
  );
  assert.equal(
    isSameNavTarget(
      { tab: 'guide', subTab: 'resource_plan', overlay: { kind: 'item', itemId: 'Money' } },
      { tab: 'guide', subTab: 'resource_plan', overlay: { kind: 'pal', speciesId: 'Anubis' } }
    ),
    false
  );

  assert.equal(formatNavLocationLabel('guide', 'resource_plan', 'zh'), '游玩攻略 · 资源与肉猪');
  assert.equal(formatNavLocationLabel('codex', 'items', 'en'), 'Codex · Items');
});

test('审计回归：多人无公会 Fail-Closed、配种性别/自配边界、未完工建筑过滤、海报评分、lv55 搜索与英文零漏翻', () => {
  // 1. poster-scoring: PAL_CorporateSlave (社畜) 与 CoolTimeReduction_Up_2 (急性子) 必须正常计分
  const passiveMap = new Map(gameData.passives.map((p) => [p.id, p]));
  const speciesMap = buildSpeciesLookup(gameData.species);
  const plainAnubis = makePal({ speciesId: 'Anubis', passiveIds: [] });
  const slaveAnubis = makePal({ speciesId: 'Anubis', passiveIds: ['PAL_CorporateSlave'] });
  const impatientAnubis = makePal({ speciesId: 'Anubis', passiveIds: ['CoolTimeReduction_Up_2'] });
  assert.ok(
    scorePalForWork(slaveAnubis, passiveMap, speciesMap.get('Anubis')) >
      scorePalForWork(plainAnubis, passiveMap, speciesMap.get('Anubis')) + 40,
    'PAL_CorporateSlave（社畜）必须在打工评分中正确加分'
  );
  assert.ok(
    scorePalForCombat(impatientAnubis, passiveMap, speciesMap.get('Anubis')) >
      scorePalForCombat(plainAnubis, passiveMap, speciesMap.get('Anubis')) + 20,
    'CoolTimeReduction_Up_2（急性子）必须在战斗评分中正确加分'
  );

  // 2. 多人档中无所属公会的玩家必须 Fail-Closed（绝不泄露他家据点、在岗帕鲁或公会/据点箱物品）
  const mpSave = {
    schemaVersion: 2,
    worldMeta: {
      worldName: 'MPTest',
      inGameDay: 10,
      hostPlayerLevel: 50,
      compression: 'PlM1_Oodle',
      uncompressedBytes: 1024,
      parseDurationMs: 1,
      loadedParts: { hasLevelSav: true, hasPlayerSav: true, hasGlobalPalStorage: false, hasWorldOptionSav: false },
    },
    guilds: [
      {
        guildId: 'GUILD-AAA',
        guildName: 'Guild A',
        adminPlayerUid: 'P1',
        memberPlayerUids: ['P1'],
        baseCampIds: ['CAMP-A'],
        guildChestItemCounts: { Cake: 99 },
      },
    ],
    players: [
      {
        playerUid: 'P1',
        nickname: 'Alice',
        level: 50,
        guildId: 'GUILD-AAA',
        inventoryItemCounts: { Wood: 10 },
        palCaptureCounts: {},
        technologyPoints: 0,
        ancientTechnologyPoints: 0,
        unlockedRecipes: [],
        relicPossessNum: 0,
        obtainedRelicGuids: [],
        unlockedFastTravelGuids: [],
        obtainedNoteIds: [],
        defeatedBossIds: [],
        questProgress: {},
        ownedSchematicItemIds: [],
      },
      {
        playerUid: 'P2',
        nickname: 'LonelyBob',
        level: 20,
        guildId: undefined,
        inventoryItemCounts: { Stone: 5 },
        palCaptureCounts: {},
        technologyPoints: 0,
        ancientTechnologyPoints: 0,
        unlockedRecipes: [],
        relicPossessNum: 0,
        obtainedRelicGuids: [],
        unlockedFastTravelGuids: [],
        obtainedNoteIds: [],
        defeatedBossIds: [],
        questProgress: {},
        ownedSchematicItemIds: [],
      },
    ],
    defaultPlayerUid: 'P1',
    pals: [
      makePal({ instanceId: 'P1-BASE', speciesId: 'Anubis', ownerPlayerUid: 'P1', guildId: 'GUILD-AAA', location: { kind: 'base', baseCampId: 'CAMP-A' } }),
      makePal({ instanceId: 'P2-BOX', speciesId: 'SheepBall', ownerPlayerUid: 'P2', location: { kind: 'palbox', boxPage: 1, boxSlot: 1 } }),
    ],
    baseCamps: [
      {
        baseCampId: 'CAMP-A',
        guildId: 'guild-aaa', // 故意小写验证大小写不敏感匹配
        name: 'BaseA',
        workerPalIds: ['P1-BASE'],
        palBedCount: 1,
        foodBoxCount: 1,
        hotSpringCount: 1,
        facilities: [],
        storedSchematicItemIds: [],
        storedItemCounts: { Money: 5000 },
      },
    ],
    health: { dynamicDroppedItemCount: 0, totalCharacterCount: 2, orphanPalCount: 0, mapObjectCount: 0, alerts: [] },
    warnings: [],
  };
  const bobScoped = scopeSaveForPlayer(mpSave, 'P2', true);
  assert.equal(bobScoped.baseCamps.length, 0, '多人无公会玩家不应看到他家公会据点');
  assert.deepEqual(bobScoped.pals.map((p) => p.instanceId), ['P2-BOX'], '多人无公会玩家不应看到他家据点在岗帕鲁');

  const bobInv = buildInventoryCountsMap(bobScoped, mpSave.players[1], undefined);
  assert.equal(bobInv.getCount('Stone'), 5);
  assert.equal(bobInv.getCount('Cake'), 0, '无公会玩家库存不得混入他家公会箱');
  assert.equal(bobInv.getCount('Money'), 0, '无公会玩家库存不得混入他家据点箱');

  const aliceInv = buildInventoryCountsMap(mpSave, mpSave.players[0], mpSave.guilds[0]);
  assert.equal(aliceInv.getCount('Money'), 5000, '大小写差异的 camp.guildId 与 guild.guildId 应正确汇总据点箱');

  // 3. 配种求解器：单词条必出概率不被封顶 0.95；非库存模式不给 0 持有目标构造野生目标自交路线
  const singleProb = estimateStepInheritance(1, 1, false);
  assert.equal(singleProb.probability, 1, '唯一词条池必出概率应为 1.0');
  assert.equal(singleProb.cakes, 1);

  const wildJetRes = solveBreedingCore({
    targetSpeciesId: 'JetDragon',
    requiredPassiveIds: [],
    inventoryOnly: false,
    maxGenerations: 2,
    prioritizeHighIv: false,
    ownedPals: [],
    speciesList: gameData.species,
    uniqueCombos: gameData.uniqueCombos,
  });
  assert.equal(wildJetRes.routes.length, 0, '玩家 0 持有空涡龙时不应编造“抓两只野生空涡龙自交”废路线');

  // 倒数第二代（remainingGens === 1）必须校验性别限定固定配方（仅持有 ♀暗巫猫 + ♂火绒狐 不得产出 幽巫狐 FoxMage_Dark 作为中间亲代）
  const wrongGenderInterRes = solveBreedingCore({
    targetSpeciesId: 'FoxMage_Dark',
    requiredPassiveIds: ['Legend'],
    inventoryOnly: true,
    maxGenerations: 2,
    prioritizeHighIv: false,
    ownedPals: [
      makePal({ instanceId: 'cat-f', speciesId: 'CatMage', gender: 'Female', passiveIds: ['Legend'] }),
      makePal({ instanceId: 'fox-m', speciesId: 'FoxMage', gender: 'Male', passiveIds: [] }),
    ],
    speciesList: gameData.species,
    uniqueCombos: gameData.uniqueCombos,
  });
  assert.equal(
    wrongGenderInterRes.routes.length,
    0,
    '♀暗巫猫 + ♂火绒狐 只能产炽巫猫而非幽巫狐，任何代数都不应产出错误性别限定路线'
  );

  // 4. 据点审计：未完工蓝图 (isBuilt: false) 不计入设施数与工种需求；候选替补尊重工种 +1 光环
  const unbuiltAudit = auditBaseCampCore({
    baseCamp: {
      baseCampId: 'camp-unbuilt',
      guildId: 'g1',
      name: 'BlueprintBase',
      workerPalIds: ['w-cube'],
      palBedCount: 2,
      foodBoxCount: 1,
      hotSpringCount: 1,
      facilities: [
        { objectId: 'WorkSpeedIncrease1', isBuilt: false },
        { objectId: 'ElectricGenerator_Large', isBuilt: false },
        { objectId: 'CopperPit_2', isBuilt: true },
      ],
      storedSchematicItemIds: [],
    },
    candidatePals: [
      makePal({ instanceId: 'w-cube', speciesId: 'CubeTurtle', location: { kind: 'base', baseCampId: 'camp-unbuilt' } }),
      makePal({ instanceId: 'idle-anubis', speciesId: 'Anubis', location: { kind: 'palbox', boxPage: 1, boxSlot: 1 } }),
    ],
    lockedOtherBasePalIds: [],
    gameData,
    focus: 'balanced',
  });
  assert.equal(
    unbuiltAudit.activeBuffs.some((b) => b.id === 'beta_wave'),
    false,
    '未完工的 β波发生器蓝图不得计入生效增益'
  );
  assert.equal(
    unbuiltAudit.workBreakdown.some((w) => w.workType === 'GenerateElectricity'),
    false,
    '未完工的大型发电机蓝图不得触发发电工种需求'
  );
  const miningRow = unbuiltAudit.workBreakdown.find((w) => w.workType === 'Mining');
  const anubisCand = miningRow?.topIdleCandidates.find((c) => c.pal.instanceId === 'idle-anubis');
  assert.ok(anubisCand && anubisCand.effectiveLevel >= 4, '重岩龟在岗时闲置阿努比斯替补有效采矿等级应计入 +1 光环');

  // 5. search-match: lv55 兼容 Lv.55（中英文模式均成立）
  assert.equal(matchesLocalizedSearch('lv55', { zh: ['雷鸣鸟 Lv.55'] }, 'zh'), true);
  assert.equal(matchesLocalizedSearch('lv55', { en: ['Orserk Lv.55'] }, 'en'), true);

  // 6. engine-en: 小数折算温泉、非夜行替补原因与霸难度审核标签在英文模式零中文残留
  const enBase = localizeBaseAuditEn({
    ...unbuiltAudit,
    scoreBreakdown: [
      {
        labelZh: '温泉数量偏少（1/3 座）',
        delta: -5,
        reasonZh: '15 只在岗在当前档位下建议 ≥3 座温泉（当前折算 1.5 座）',
        category: 'bed_san',
      },
    ],
    workBreakdown: [
      {
        workType: 'Mining',
        requiredMinLevel: 2,
        demandSlots: 3,
        currentMaxLevel: 3,
        currentTotalScore: 10,
        nightCoverageRatio: 0,
        status: 'night_halt',
        topIdleCandidates: [
          {
            pal: makePal({ speciesId: 'Anubis' }),
            effectiveLevel: 3,
            isNocturnal: false,
            reason: 'Lv.3 · 工速+50% · 非夜行·需补不眠/吸血鬼',
          },
        ],
      },
    ],
  });
  const cjkRe = /[\u3400-\u9fff\uf900-\ufaff]/;
  assert.equal(cjkRe.test(enBase.scoreBreakdown[0].reasonZh), false, `EN scoreBreakdown leaked CJK: ${enBase.scoreBreakdown[0].reasonZh}`);
  assert.equal(
    cjkRe.test(enBase.workBreakdown[0].topIdleCandidates[0].reason),
    false,
    `EN topIdleCandidates leaked CJK: ${enBase.workBreakdown[0].topIdleCandidates[0].reason}`
  );
  for (const zhTag of [
    '本体+配招双克制',
    '4星浓缩',
    '浓缩不足（2/4星）',
    '未觉醒（世界树「霸」首领建议完成觉醒）',
    '战斗词条偏少（仅 1 条）',
    '缺少战斗词条（注意区分打工/移速词条）',
    '缺少克制输出（推荐 火 / 冰 或吃克制果实）',
    '已突变',
  ]) {
    const enTag = localizeCheckTagEn(zhTag);
    assert.equal(cjkRe.test(enTag), false, `EN localizeCheckTagEn leaked CJK for "${zhTag}" -> "${enTag}"`);
  }
});

test('1.1 配队与【霸】Boss 双轨备战审计：10 套配队合法性、巨型多段果实、双轨体检与英文零漏翻', () => {
  const spSet = new Set(gameData.species.map((s) => s.id));
  const pvSet = new Set(gameData.passives.map((p) => p.id));
  const skSet = new Set(gameData.activeSkills.map((s) => s.id));
  const trapSet = new Set(TRAP_SKILL_LIST.map((t) => t.id));
  const cjkRe = /[\u3400-\u9fff\uf900-\ufaff]/;

  // 1) 三大巨型 Boss T0 果实必须收录且在 game_data.json 中存在果实
  for (const fruitId of ['Apocalypse', 'SandTwister', 'RootLance']) {
    const meta = ACTIVE_SKILL_META.find((m) => m.id === fruitId);
    assert.equal(meta?.tier, 't0_fruit', `${fruitId} 应为 T0 技能果实`);
    const sk = gameData.activeSkills.find((s) => s.id === fruitId);
    assert.equal(sk?.hasSkillFruit, true, `${fruitId} 在 1.1 解包中应有技能果实`);
    assert.ok(SKILL_META_EN[fruitId] && !cjkRe.test(SKILL_META_EN[fruitId].verdict));
  }

  // 2) 10 套配队 + 全部灵活位 + 全部配种预设的物种/词条/主动技严格合法且零陷阱技、零 EN 漏翻
  assert.equal(TEAM_PRESETS.length, 10, '应包含 10 套 1.1 毕业/保命战斗配队');
  for (const team of TEAM_PRESETS) {
    const en = TEAM_PRESET_EN[team.id];
    assert.ok(en, `TEAM_PRESET_EN 缺少 ${team.id}`);
    assert.equal(cjkRe.test(`${en.title} ${en.summary} ${en.mathSummary} ${en.rotation}`), false, `TEAM_PRESET_EN.${team.id} 含中文残留`);
    for (const m of team.members) {
      assert.ok(spSet.has(m.speciesId), `${team.id} 含无效物种 ${m.speciesId}`);
      for (const pid of m.passiveIds) assert.ok(pvSet.has(pid), `${team.id} 含无效词条 ${pid}`);
      for (const sid of m.activeSkillIds) {
        assert.ok(skSet.has(sid), `${team.id} 含无效主动技 ${sid}`);
        assert.equal(trapSet.has(sid), false, `${team.id} 不得含陷阱技 ${sid}`);
      }
      for (const opt of m.flexOptions ?? []) {
        assert.ok(spSet.has(opt.speciesId), `${team.id} 灵活位含无效物种 ${opt.speciesId}`);
        for (const pid of opt.passiveIds ?? []) assert.ok(pvSet.has(pid), `${team.id} 灵活位含无效词条 ${pid}`);
        for (const sid of opt.activeSkillIds) {
          assert.ok(skSet.has(sid), `${team.id} 灵活位含无效主动技 ${sid}`);
          assert.equal(trapSet.has(sid), false, `${team.id} 灵活位不得含陷阱技 ${sid}`);
        }
      }
    }
  }
  const extraPalMap = JSON.parse(
    fs.readFileSync(path.resolve(repoRoot, 'public/data/game/encyclopedia_extra.json'), 'utf-8')
  ).palExtra;
  const spObjMap = new Map(gameData.species.map((s) => [s.id, s]));
  const elemBoostReq = {
    Witch: ['Dark', 'Ice'],
    EternalFlame: ['Fire', 'Electricity'],
    Invader: ['Dark', 'Dragon'],
    Salvation: ['Normal', 'Leaf'],
    Nushi: ['Water', 'Ice'],
  };
  const gliderIds = new Set(['Eagle', 'FlyingManta', 'WindChimes', 'WindChimes_Ice']);
  for (const bp of BREEDING_PRESETS) {
    assert.ok(spSet.has(bp.speciesId), `BREEDING_PRESETS 无效物种 ${bp.speciesId}`);
    for (const pid of bp.passiveIds) assert.ok(pvSet.has(pid), `BREEDING_PRESETS 无效词条 ${pid}`);
    assert.ok(BREEDING_PRESET_EN[bp.id], `BREEDING_PRESET_EN 缺少 ${bp.id}`);

    // 反无效词条硬门禁：严禁耐力给非骑乘/水骑、游泳给非水骑、连跳给空/水骑、不眠给暗系、吸血鬼给纯据点非战宠、移速给滑翔宠、自身防御给纯后台挂件、属性增伤错配
    const sp = spObjMap.get(bp.speciesId);
    const ex = extraPalMap[bp.speciesId] ?? {};
    const isRideable = Boolean(ex.isRideable);
    const isWaterMount = Boolean(ex.isWaterMount);
    const isFlying = (sp.partnerSkillDescZh ?? '').includes('在空中飞行');
    const isGlider = gliderIds.has(bp.speciesId);
    const isInPartyPassiveBot =
      bp.category === 'support' && (sp.partnerSkillDescZh ?? '').includes('若它在队伍中');

    for (const pid of bp.passiveIds) {
      if (pid.startsWith('Stamina_Up_')) {
        assert.ok(isRideable && !isWaterMount, `${bp.id}(${sp.nameZh}) 不得携带无效耐力词条 ${pid}`);
      }
      if (pid.startsWith('SwimSpeed_up_')) {
        assert.ok(isWaterMount, `${bp.id}(${sp.nameZh}) 非专属水骑不得携带水速词条 ${pid}`);
      }
      if (pid.startsWith('RideJumpCount_Increase')) {
        assert.ok(isRideable && !isWaterMount && !isFlying, `${bp.id}(${sp.nameZh}) 非陆地坐骑不得携带连跳词条 ${pid}`);
      }
      if (pid === 'Nocturnal' || pid === 'Vampire') {
        assert.equal(sp.isNocturnal, false, `${bp.id}(${sp.nameZh}) 天生暗系夜行不得携带 ${pid}`);
      }
      if (pid === 'Vampire') {
        assert.notEqual(bp.category, 'work', `${bp.id} 非战斗打工宠不得浪费虹位带吸血鬼`);
        assert.notEqual(bp.category, 'breeding_farm', `${bp.id} 纯据点/牧场宠应改用手术台免费不眠而非吸血鬼`);
      }
      if (pid.startsWith('WorkSuitabilityAddRank_MonsterFarm_')) {
        assert.ok((sp.workSuitability?.MonsterFarm ?? 0) > 0, `${bp.id}(${sp.nameZh}) 无牧场适应性不得携带牧场词条 ${pid}`);
      }
      if (elemBoostReq[pid]) {
        assert.ok(
          sp.elements.some((el) => elemBoostReq[pid].includes(el)),
          `${bp.id}(${sp.nameZh}) 属性与 ${pid} 错配`
        );
      }
      if (isGlider) {
        assert.equal(
          pid.startsWith('MoveSpeed_up_') || pid === 'WorldTree_MoveSpeed',
          false,
          `${bp.id}(${sp.nameZh}) 滑翔速度不吃移速词条，不得携带 ${pid}`
        );
      }
      if (isInPartyPassiveBot) {
        assert.equal(
          pid === 'WorldTree_DEF' || pid === 'Deffence_up3',
          false,
          `${bp.id}(${sp.nameZh}) 纯在队后台挂件不得携带仅对自身生效的防御词条 ${pid}`
        );
      }
    }
    // 数学单调性门禁：携带双刃圣剑 (-30%防) 的战斗主C绝不能漏掉更高收益的沉着冷静 (-30%CD/+10%攻)
    if (bp.passiveIds.includes('WorldTree_ATK')) {
      assert.ok(
        bp.passiveIds.includes('CoolTimeReduction_Up_1'),
        `${bp.id}(${sp.nameZh}) 携带双刃圣剑时不得漏掉沉着冷静（数学倒挂）`
      );
    }
  }
  const byPresetId = new Map(BREEDING_PRESETS.map((p) => [p.id, p]));
  assert.ok(byPresetId.get('combat_black_centaur')?.passiveIds.includes('CoolTimeReduction_Up_1'), '混沌骑士必须携带沉着冷静');
  assert.ok(byPresetId.get('mount_poseidon_orca')?.passiveIds.includes('SwimSpeed_up_1'), '海皇鲸应用手术台免费悠然泳姿省蛋糕达满+170%');
  assert.ok(byPresetId.get('mount_galeclaw_glider')?.passiveIds.includes('MutationPal_Mutant'), '天擒鸟第4槽应默认特殊体质');
  assert.ok(
    byPresetId.get('breed_cowpal_ranch')?.passiveIds.includes('WorkSuitabilityAddRank_MonsterFarm_1'),
    '波霸牛省书流应叠双牧场词条'
  );
  assert.ok(
    byPresetId.get('breed_plesiosaur_egg_speed')?.passiveIds.includes('WorldTree_Sanity'),
    '梁叶龙纯站桩光环应用仙人(-50%SAN)'
  );
  // 校验「夜行与光环打工」覆盖全部 11 个非牧场工种（含此前缺失的采集与制药），且世界树前可跨配主力齐全
  const workPresets = BREEDING_PRESETS.filter((p) => p.category === 'work');
  const workSpecies = new Set(workPresets.map((p) => p.speciesId));
  for (const reqWorker of ['BlueberryFairy', 'LeafPrincess', 'NightBlueHorse', 'IceHorse_Dark', 'LilyQueen_Dark', 'GrimGirl', 'IceWitch', 'BlackPuppy_Ice', 'CatMage_Fire', 'MushroomDragon_Dark']) {
    assert.ok(workSpecies.has(reqWorker), `夜行与光环打工预设缺少 1.1 关键打工宠 ${reqWorker}`);
  }
  assert.equal(workSpecies.has('BirdDragon_Ice'), false, '前期不应诱导玩家花蛋糕配 2 级无光环霜歌龙，应由高基数冰姬灵过渡+后期吃书换冬丸');
  const coveredWorkJobs = new Set();
  for (const wp of workPresets) {
    const sp = spObjMap.get(wp.speciesId);
    assert.ok(wp.highlightWork && (sp?.workSuitability?.[wp.highlightWork] ?? 0) > 0, `打工预设 ${wp.id} 必须声明有效主分工种 highlightWork`);
    for (const [k, v] of Object.entries(sp?.workSuitability ?? {})) {
      if (v > 0 && k !== 'MonsterFarm') coveredWorkJobs.add(k);
    }
  }
  for (const job of ['Handcraft', 'Mining', 'EmitFlame', 'Watering', 'Seeding', 'Collection', 'ProductMedicine', 'GenerateElectricity', 'Transport', 'Deforest', 'Cool']) {
    assert.ok(coveredWorkJobs.has(job), `夜行与光环打工预设未覆盖工种 ${job}`);
  }
  // 校验「配种与牧场」覆盖刷钱梆梆鲶、黄金皮皮鸡、幻悦蝶光环与 1.1 蛋糕/营养剂/挖骨刚需牧场宠
  const ranchSpecies = new Set(BREEDING_PRESETS.filter((p) => p.category === 'breeding_farm').map((p) => p.speciesId));
  for (const reqRanch of ['LazyCatfish_Gold', 'ChickenPal_Gold', 'CuteButterfly', 'SweetsSheep', 'SweetsSheep_Ground', 'MushroomDragon', 'CandleGhost']) {
    assert.ok(ranchSpecies.has(reqRanch), `配种与牧场预设缺少 1.1 核心牧场/刷钱宠 ${reqRanch}`);
  }
  assert.equal(
    byPresetId.get('breed_candle_ghost_bones')?.passiveIds.includes('Nocturnal'),
    false,
    '天生暗系夜行恐炬灵不得浪费格子带不眠'
  );
  const mountPresetSpecies = new Set(BREEDING_PRESETS.filter((p) => p.category === 'mount').map((p) => p.speciesId));
  for (const reqMount of ['JetDragon', 'DarkMechaDragon', 'GhostDragon', 'LegendDeer', 'SaintCentaur', 'FengyunDeeper', 'PoseidonOrca', 'Umihebi', 'Eagle']) {
    assert.ok(mountPresetSpecies.has(reqMount), `海陆空坐骑预设缺少关键毕业坐骑 ${reqMount}`);
  }
  assert.equal(extraPalMap.DarkMechaDragon?.rideSprintSpeed, 2700, '杰诺多兰 rideSprintSpeed 应修正为 1.1 实机 2700');
  assert.equal(extraPalMap.DarkMechaDragon?.stamina, 300, '杰诺多兰 stamina 应为 300');
  assert.equal(extraPalMap.WorldTreeDragon?.rideSprintSpeed, 3000, '枯星龙 rideSprintSpeed 应修正为 1.1 实机 3000');

  // 3) 双【霸】Boss 实机解包血量/减伤校验 + dual_arena 双轨体检验证（含无弱点枯星龙 + 启示录/恒稳态/金刚之躯识别）
  const whale = ENDGAME_BOSS_CATALOG.find((b) => b.id === 'endgame_king_whale');
  const dragon = ENDGAME_BOSS_CATALOG.find((b) => b.id === 'endgame_world_tree_dragon');
  const whaleSup = whale?.tiers.find((t) => t.key === 'supreme');
  const dragonSup = dragon?.tiers.find((t) => t.key === 'supreme');
  assert.equal(whaleSup?.encounterModeOverride, 'dual_arena');
  assert.equal(whaleSup?.damageReductionPct, 25);
  assert.equal(whaleSup?.attackMultPct, 550);
  assert.equal(dragonSup?.encounterModeOverride, 'dual_arena');
  assert.equal(dragonSup?.bossLevel, 120);
  assert.equal(dragonSup?.damageReductionPct, 55);
  assert.equal(dragonSup?.attackMultPct, 350);

  // 构造一支满配【霸】枯星龙双轨仓库：15 只默世鹿（金刚+鬼神+不死+救世主，带启示录/沙尘暴/缠根牢狱）+ 随身保命 5 帕（默世鹿+枯星龙恒稳态+艾基鲁迦+达鼠泥+吓丝妮）
  const endgameBox = [
    ...Array.from({ length: 16 }, (_, i) =>
      makePal({
        instanceId: `DEER_${i}`,
        speciesId: 'LegendDeer',
        level: 80,
        condensationStar: 4,
        awakeningTier: 1,
        ivs: { hp: 95, shot: 95, melee: 95, defense: 95 },
        passiveIds: ['Deffence_up3', 'PAL_ALLAttack_up3', 'MutationPal_Immortal', 'Salvation'],
        equippedActiveSkills: ['Unique_LegendDeer_WarpPillarBurst', 'Apocalypse', 'RootLance'],
      })
    ),
    makePal({
      instanceId: 'WT_MAIN',
      speciesId: 'WorldTreeDragon',
      level: 80,
      condensationStar: 4,
      awakeningTier: 1,
      ivs: { hp: 100, shot: 100, melee: 100, defense: 100 },
      passiveIds: ['WorldTreeDragon', 'PAL_ALLAttack_up3', 'Deffence_up3', 'CoolTimeReduction_Up_1'],
      equippedActiveSkills: ['Unique_WorldTreeDragon_PaldiumCannon', 'Apocalypse', 'SandTwister'],
    }),
    makePal({
      instanceId: 'SHIELD_1',
      speciesId: 'WhiteShieldDragon',
      level: 80,
      condensationStar: 4,
      passiveIds: ['TrainerDEF_UP_1', 'PlayerSP_DecreaseRate_Passive', 'AutoHPRegeneRate_Passive', 'MutationPal_Mutant'],
    }),
    makePal({
      instanceId: 'REVIVE_1',
      speciesId: 'LeafMomonga',
      level: 80,
      condensationStar: 4,
      passiveIds: ['TrainerDEF_UP_1', 'PlayerSP_DecreaseRate_Passive', 'AutoHPRegeneRate_Passive', 'MutationPal_Mutant'],
    }),
    makePal({
      instanceId: 'BAKEMI_1',
      speciesId: 'OniGhostGirl',
      level: 80,
      condensationStar: 4,
      passiveIds: ['TrainerDEF_UP_1', 'PlayerSP_DecreaseRate_Passive', 'AutoHPRegeneRate_Passive', 'MutationPal_Mutant'],
    }),
  ];

  const supDragonReport = auditEndgameBoss(dragon, 'supreme', endgameBox, gameData);
  assert.equal(supDragonReport.mode, 'dual_arena');
  assert.equal(supDragonReport.verdictLevel, 'ready', `满配双轨仓库打【霸】枯星龙应判 ready，实际=${supDragonReport.verdictLabelZh}`);
  assert.equal(supDragonReport.army.readyCount, 15);
  assert.ok(supDragonReport.army.backupReadyCount >= 1);
  assert.equal(supDragonReport.army.roster[0].phaseMatchZh, '核心军团+多段神技');
  assert.equal(supDragonReport.party.comps[supDragonReport.party.bestCompIndex].readySlotCount, 5);

  // 英文模式全量无中文泄漏验证
  const enVerdict = localizeEndgameVerdictEn(
    supDragonReport,
    ENDGAME_COMP_EN[supDragonReport.party.comps[supDragonReport.party.bestCompIndex].comp.id]?.label,
    ENDGAME_BOSS_EN.endgame_world_tree_dragon.tiers.supreme.label,
    ENDGAME_BOSS_EN.endgame_world_tree_dragon.shortName
  );
  assert.equal(cjkRe.test(`${enVerdict.label} ${enVerdict.detail}`), false, `EN dual_arena verdict leaked CJK: ${enVerdict.label} ${enVerdict.detail}`);
  for (const r of supDragonReport.army.roster.slice(0, 3)) {
    assert.equal(cjkRe.test(localizePhaseMatchEn(r.phaseMatchZh)), false);
    for (const tag of [...r.passedChecks, ...r.gaps]) {
      assert.equal(cjkRe.test(localizeCheckTagEn(tag)), false, `EN check tag leaked CJK: ${tag}`);
    }
  }

  // Stage 6 全部 boss 卡片在 GUIDE_STAGE_EN.post_2 中完整翻译
  const stage6 = STAGE_PLANS.find((s) => s.id === 'post_2');
  assert.ok(stage6);
  for (const b of stage6.bosses) {
    assert.ok(GUIDE_STAGE_EN.post_2.bosses[b.id], `GUIDE_STAGE_EN.post_2 缺少 ${b.id}`);
  }
});

test('v1.0.8 全量捉虫回归：多代配种同性别翻盘、单人+全局箱隔离、农田/采矿/牧场产出、替补择优与全量 EN 零漏翻', () => {
  const cjkRe = /[\u3400-\u9fff\uf900-\ufaff]/;

  // 1. 配种求解器：2 代性别翻盘 4/4 方案在 maxGenerations=2/3/4 下全部稳定命中最优解，不得在 3/4 代因激进剪枝丢失
  const genderFlipOwned = [
    makePal({
      instanceId: 'ANU_M1',
      speciesId: 'Anubis',
      gender: 'Male',
      passiveIds: ['Legend', 'PAL_ALLAttack_up3'],
    }),
    makePal({
      instanceId: 'ANU_M2',
      speciesId: 'Anubis',
      gender: 'Male',
      passiveIds: ['Deffence_up3', 'CoolTimeReduction_Up_1'],
    }),
    makePal({
      instanceId: 'ANU_F_BLANK',
      speciesId: 'Anubis',
      gender: 'Female',
      passiveIds: [],
    }),
  ];
  const req4 = ['Legend', 'PAL_ALLAttack_up3', 'Deffence_up3', 'CoolTimeReduction_Up_1'];
  for (const maxGen of [2, 3, 4]) {
    const res = solveBreedingCore({
      targetSpeciesId: 'Anubis',
      requiredPassiveIds: req4,
      inventoryOnly: true,
      maxGenerations: maxGen,
      prioritizeHighIv: false,
      ownedPals: genderFlipOwned,
      speciesList: gameData.species,
      uniqueCombos: gameData.uniqueCombos,
    });
    assert.ok(res.routes.length > 0, `maxGen=${maxGen} 应找到 2 代性别翻盘 4/4 路线`);
    assertRouteLegality(res.routes[0], 'Anubis');
    const finalNode = res.routes[0].nodes.find((n) => n.generation === res.routes[0].totalGenerations);
    assert.ok(finalNode);
    for (const pid of req4) {
      assert.ok(
        finalNode.expectedPassives.includes(pid),
        `maxGen=${maxGen} 应凑齐全部 4 词条（缺 ${pid}），实际=${JSON.stringify(finalNode.expectedPassives)}`
      );
    }
    assert.equal(res.routes[0].totalGenerations, 2, `maxGen=${maxGen} 应优先输出 2 代最短性别翻盘解`);
  }

  // 2. 单人存档混入跨世界全局箱外源 UID 帕鲁时，不得误判多人 Fail-Closed 而清空本世界据点
  const soloWithGlobalCrossWorld = {
    schemaVersion: 2,
    worldMeta: {
      worldName: 'SoloWithGlobalBox',
      inGameDay: 50,
      hostPlayerLevel: 65,
      compression: 'PlM1_Oodle',
      uncompressedBytes: 2048,
      parseDurationMs: 10,
      loadedParts: { hasLevelSav: true, hasPlayerSav: true, hasGlobalPalStorage: true, hasWorldOptionSav: true },
    },
    guilds: [
      {
        guildId: 'SOLO_G1',
        guildName: 'Solo Guild',
        adminPlayerUid: 'SOLO_P1',
        memberPlayerUids: ['SOLO_P1'],
        baseCampIds: ['SOLO_CAMP_1'],
      },
    ],
    players: [
      {
        playerUid: 'SOLO_P1',
        nickname: 'SoloHost',
        level: 65,
        guildId: undefined, // 模拟部分存档 Player.sav 未写回 guildId，仅靠单人分支识别
        technologyPoints: 0,
        ancientTechnologyPoints: 0,
        unlockedRecipes: [],
        relicPossessNum: 0,
        obtainedRelicGuids: [],
        unlockedFastTravelGuids: [],
        obtainedNoteIds: [],
        defeatedBossIds: [],
        questProgress: {},
        palCaptureCounts: {},
        ownedSchematicItemIds: [],
      },
    ],
    defaultPlayerUid: 'SOLO_P1',
    pals: [
      makePal({ instanceId: 'LOCAL_PAL', speciesId: 'Anubis', ownerPlayerUid: 'SOLO_P1', guildId: 'SOLO_G1', location: { kind: 'base', baseCampId: 'SOLO_CAMP_1' } }),
      makePal({ instanceId: 'FOREIGN_GLOBAL', speciesId: 'JetDragon', ownerPlayerUid: 'OTHER_WORLD_UID', guildId: 'OTHER_WORLD_GUILD', location: { kind: 'global_storage', boxPage: 1, boxSlot: 1 } }),
    ],
    baseCamps: [
      {
        baseCampId: 'SOLO_CAMP_1',
        guildId: 'SOLO_G1',
        name: 'Solo Main Base',
        level: 20,
        pixelX: 500,
        pixelY: 500,
        gameX: 0,
        gameY: 0,
        workerPalIds: ['LOCAL_PAL'],
        facilities: [],
        storedSchematicItemIds: [],
        palBedCount: 5,
        hotSpringCount: 1,
        foodBoxCount: 1,
      },
    ],
    health: { dynamicDroppedItemCount: 0, totalCharacterCount: 2, orphanPalCount: 0, mapObjectCount: 0, alerts: [] },
    warnings: [],
  };
  const scopedSolo = scopeSaveForPlayer(soloWithGlobalCrossWorld, 'SOLO_P1', true);
  assert.equal(scopedSolo.baseCamps.length, 1, '单人档含跨世界全局箱帕鲁不得误触发多人 Fail-Closed 丢失据点');
  assert.equal(scopedSolo.pals.length, 2, '单人档应完整保留本世界与全局箱帕鲁');

  // 3. 据点体检：农田缺浇水/采集进入 workBreakdown 与扣分；Lv.8 采矿 > Lv.5 采矿（不再 1.6 封顶）；牧场产出随有效等级缩放
  const farmOnlySeeding = auditBaseCampCore({
    baseCamp: {
      baseCampId: 'B_FARM',
      name: '农田缺水采测试',
      guildId: 'G1',
      level: 20,
      pixelX: 500,
      pixelY: 500,
      gameX: 0,
      gameY: 0,
      workerPalIds: ['SEEDER_ONLY'],
      facilities: [{ instanceId: 'FM1', objectId: 'FarmBlockV2_Berries', isBuilt: true }],
      storedSchematicItemIds: [],
      palBedCount: 2,
      hotSpringCount: 1,
      foodBoxCount: 1,
    },
    focus: 'balanced',
    candidatePals: [makePal({ instanceId: 'SEEDER_ONLY', speciesId: 'LilyQueen', level: 50, condensationStar: 0 })],
    lockedOtherBasePalIds: [],
    gameData,
  });
  const farmWaterRow = farmOnlySeeding.workBreakdown.find((w) => w.workType === 'Watering');
  assert.ok(farmWaterRow && farmWaterRow.status === 'missing', '农田缺少浇水工种必须在 workBreakdown 标记 missing');
  assert.ok(
    farmOnlySeeding.scoreBreakdown.some((d) => d.reasonZh.includes('浇水')),
    '农田缺少浇水必须进入扣分账单'
  );

  const makeMineAudit = (star, labMiningIds = []) =>
    auditBaseCampCore({
      baseCamp: {
        baseCampId: 'B_MINE_SCALE',
        name: '采矿缩放测试',
        guildId: 'G1',
        level: 20,
        pixelX: 500,
        pixelY: 500,
        gameX: 0,
        gameY: 0,
        workerPalIds: ['MINER_1'],
        facilities: [{ instanceId: 'CP1', objectId: 'CopperPit_2', isBuilt: true }],
        storedSchematicItemIds: [],
        palBedCount: 4,
        hotSpringCount: 1,
        foodBoxCount: 1,
      },
      guild: labMiningIds.length
        ? { guildId: 'G1', guildName: 'G1', adminPlayerUid: 'P1', memberPlayerUids: ['P1'], baseCampIds: ['B_MINE_SCALE'], labResearchCompletedIds: labMiningIds }
        : undefined,
      focus: 'balanced',
      candidatePals: [
        makePal({
          instanceId: 'MINER_1',
          speciesId: 'BlackMetalDragon',
          level: 80,
          condensationStar: star,
          workSuitabilityRanks: star === 4 ? { Mining: 4 } : undefined,
        }),
      ],
      lockedOtherBasePalIds: [],
      gameData,
    });
  const mineLv5 = makeMineAudit(0).productionEstimates?.find((e) => e.key === 'mine_copper')?.estimatedPerHour ?? 0;
  const mineLv8Lab = makeMineAudit(4, ['Mining1', 'Mining1_2', 'Mining1_3']).productionEstimates?.find((e) => e.key === 'mine_copper')?.estimatedPerHour ?? 0;
  assert.ok(mineLv8Lab > mineLv5, `高阶采矿 + 研究所产能 (${mineLv8Lab}) 应严格高于 Lv.5 基础 (${mineLv5})，不得被 1.6 上限截断`);

  const makeRanchAudit = (star) =>
    auditBaseCampCore({
      baseCamp: {
        baseCampId: 'B_RANCH_SCALE',
        name: '牧场缩放测试',
        guildId: 'G1',
        level: 20,
        pixelX: 500,
        pixelY: 500,
        gameX: 0,
        gameY: 0,
        workerPalIds: ['CHICK_1'],
        facilities: [{ instanceId: 'MF1', objectId: 'MonsterFarm', isBuilt: true }],
        storedSchematicItemIds: [],
        palBedCount: 2,
        hotSpringCount: 1,
        foodBoxCount: 1,
      },
      focus: 'balanced',
      candidatePals: [makePal({ instanceId: 'CHICK_1', speciesId: 'ChickenPal', level: 50, condensationStar: star })],
      lockedOtherBasePalIds: [],
      gameData,
    });
  const ranch0 = makeRanchAudit(0).productionEstimates?.find((e) => e.key === 'ranch_food')?.estimatedPerHour ?? 0;
  const ranch4 = makeRanchAudit(4).productionEstimates?.find((e) => e.key === 'ranch_food')?.estimatedPerHour ?? 0;
  assert.ok(ranch4 > ranch0, `4★ 满浓牧场帕鲁产出 (${ranch4}) 应严格高于 0★ (${ranch0})`);

  // 4. 终局备战审计：满配替补物种 (altSpeciesIds) 击败低练主推物种并标注 matchedViaAlt；未觉醒 / 0-IV 主C 不得误判 ready
  const zoeBoss = ENDGAME_BOSS_CATALOG.find((b) => b.id === 'tower_hard_zoe');
  assert.ok(zoeBoss);
  const weakPrimary = makePal({
    instanceId: 'WEAK_TURTLE',
    speciesId: 'TentacleTurtle_Ground',
    level: 25,
    condensationStar: 0,
    passiveIds: [],
  });
  const maxedAlt = makePal({
    instanceId: 'MAXED_SHIELD',
    speciesId: 'WhiteShieldDragon',
    level: 65,
    condensationStar: 4,
    passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
  });
  const zoeAudit = auditEndgameBoss(zoeBoss, 'normal', [weakPrimary, maxedAlt], gameData);
  assert.equal(zoeAudit.mode, 'party');
  const zoeComp = zoeAudit.comps.find((c) => c.comp.id === 'comp_zoe_norm_earth');
  const altSlot = zoeComp?.slots.find((s) => s.slot.speciesId === 'TentacleTurtle_Ground');
  assert.ok(altSlot, '应找到带替补的槽位');
  assert.equal(altSlot.matchedPal?.instanceId, 'MAXED_SHIELD', '满配替补应击败低练主推物种');
  assert.equal(altSlot.matchedViaAlt, true, '替补胜出时应标记 matchedViaAlt=true');

  const wtdBoss = ENDGAME_BOSS_CATALOG.find((b) => b.id === 'endgame_world_tree_dragon');
  assert.ok(wtdBoss);
  const zeroIvUnawakenedCarry = makePal({
    instanceId: 'ZERO_IV_CARRY',
    speciesId: 'WorldTreeDragon',
    level: 80,
    condensationStar: 4,
    awakeningTier: 0,
    ivs: { hp: 0, shot: 0, melee: 0, defense: 0 },
    passiveIds: ['WorldTreeDragon', 'PAL_ALLAttack_up3', 'Legend', 'Deffence_up3'],
    equippedActiveSkills: ['Unique_WorldTreeDragon_PaldiumCannon', 'Apocalypse', 'SandTwister'],
  });
  const hardCarryAudit = auditEndgameBoss(wtdBoss, 'hard', [zeroIvUnawakenedCarry], gameData);
  assert.equal(hardCarryAudit.mode, 'party');
  const carrySlots = hardCarryAudit.comps.flatMap((c) => c.slots).filter((s) => s.matchedPal?.instanceId === 'ZERO_IV_CARRY');
  assert.ok(carrySlots.length > 0);
  for (const s of carrySlots) {
    assert.equal(s.ready, false, '未觉醒且 0-IV 的主 C 面对高难枯星龙绝不得误判 ready');
  }

  // 5. EN 全量零中文残留回归（含全部 117 设施名、陷阱技、突变标签、配种提示、存档健康提示与无玩家占位名）
  const activeSkillZhToEn = new Map(gameData.activeSkills.filter((s) => s.nameZh && s.nameEn).map((s) => [s.nameZh, s.nameEn]));
  const speciesZhToEn = new Map(gameData.species.filter((s) => s.nameZh && s.nameEn).map((s) => [s.nameZh, s.nameEn]));
  const facilityZhToEn = new Map(gameData.facilities.filter((f) => f.nameZh && f.nameEn).map((f) => [f.nameZh, f.nameEn]));

  for (const tag of [
    '含陷阱技（闪电伏特、地狱火，建议换果实）',
    '含陷阱技（超自爆、帕鲁光束）',
    '缺克制输出（推荐 龙/火 或吃 T0 果实）',
    '突变·极寒',
    '已突变',
  ]) {
    const en = localizeCheckTagEn(tag, activeSkillZhToEn);
    assert.equal(cjkRe.test(en), false, `localizeCheckTagEn leaked CJK: "${tag}" -> "${en}"`);
  }
  assert.ok(localizeCheckTagEn('含陷阱技（闪电伏特）', activeSkillZhToEn).includes('Lightning Bolt'));

  const allFacEnAudit = localizeBaseAuditEn(
    {
      ...farmOnlySeeding,
      workBreakdown: [
        {
          workType: 'Cooling',
          requiredMinLevel: 1,
          demandSlots: 2,
          currentMaxLevel: 0,
          currentTotalScore: 0,
          nightCoverageRatio: 0,
          status: 'missing',
          demandFacilityNames: gameData.facilities.map((f) => f.nameZh),
          topIdleCandidates: [],
        },
      ],
      alerts: [
        {
          severity: 'warn',
          title: '1 项工种红灯空缺',
          detail: '设施需求无人覆盖：冷冻粉碎机、制图桌。',
        },
      ],
    },
    speciesZhToEn,
    facilityZhToEn
  );
  for (const name of allFacEnAudit.workBreakdown[0].demandFacilityNames ?? []) {
    assert.equal(cjkRe.test(name), false, `EN facility name leaked CJK: ${name}`);
  }
  assert.equal(cjkRe.test(allFacEnAudit.alerts[0].detail), false, `EN base alert leaked CJK: ${allFacEnAudit.alerts[0].detail}`);

  for (const zhNote of [
    '「空涡龙」仅支持同种自交或固定配方，当前库存缺少对应亲代组合。',
    '仅使用当前仓库库存时，在 3 代内未找到可合成「阿努比斯」的合法配种链（可尝试放宽代数上限或关闭「仅用已有库存」）。',
    '在 4 代与预算内暂未找到合成「唤冬兽」的可行路线。',
  ]) {
    const enNote = localizeBreedingNoteEn(zhNote, speciesZhToEn);
    assert.equal(cjkRe.test(enNote), false, `localizeBreedingNoteEn leaked CJK: "${zhNote}" -> "${enNote}"`);
  }

  for (const alert of [
    {
      title: '动态物品实例偏高（读档膨胀提示）',
      detail: '检测到 6200 条动态物品实例（含背包/储物箱装备、蛋及未拾取掉落物），长期堆积可能拖慢读档速度。',
    },
    {
      title: '存在较多未挂载容器的幽灵帕鲁实体',
      detail: '发现 35 条未出现在任何帕鲁箱/队伍/据点容器中的实体记录。',
    },
    {
      title: '检测到 Mod 存档标记',
      detail: '该存档含 bSavedUsingMod=true 标记，未知自定义字段已由游标扫描器安全跳过。',
    },
    {
      title: '存档健康良好',
      detail: '动态物品实例 420 条，未挂载幽灵实体 0 条，结构校验正常。',
    },
    {
      title: '存档健康良好',
      detail: '地面散落未拾取物 142 件，暂无失效幽灵帕鲁实体膨胀风险。',
    },
  ]) {
    const enAlert = localizeSaveHealthAlertEn(alert);
    assert.equal(cjkRe.test(`${enAlert.title} ${enAlert.detail}`), false, `localizeSaveHealthAlertEn leaked CJK: ${JSON.stringify(enAlert)}`);
  }

  const enPlaceholder = formatPlayerNickname('__NO_PLAYER_DATA__', 'en');
  assert.equal(cjkRe.test(enPlaceholder), false, `formatPlayerNickname(en) leaked CJK: ${enPlaceholder}`);
  assert.ok(formatPlayerNickname('__NO_PLAYER_DATA__', 'zh').includes('未载入个人档'));
});

test('v1.1.0 实机等级数据完整性、全阶段推荐引擎与 EN 零中文残留回归', () => {
  const cjkRe = /[\u4e00-\u9fff]/;

  // 1) 1.1 .pak 实机解包野生等级 / 捕食者等级 / 鞍具解锁等级 / 分区栖息等级校验
  const predatorMarkers = gameData.markers.filter((m) => m.type === 'predator_boss');
  assert.equal(predatorMarkers.length, 29, '应有 29 处捕食者标点');
  for (const pm of predatorMarkers) {
    assert.ok(
      typeof pm.recommendedLevel === 'number' && pm.recommendedLevel >= 25 && pm.recommendedLevel <= 60,
      `捕食者 ${pm.nameZh} 应有实机等级 (25..60)，实际=${pm.recommendedLevel}`
    );
  }

  const wildSpecies = gameData.species.filter((s) => typeof s.wildLevelMin === 'number');
  assert.ok(wildSpecies.length >= 250, `应有至少 250 种带实机野生等级的帕鲁，实际=${wildSpecies.length}`);

  const spById = new Map(gameData.species.map((s) => [s.id, s]));
  const deer = spById.get('Deer');
  assert.ok(deer, '应存在紫霞鹿 Deer');
  assert.ok((deer.wildLevelMin ?? 99) <= 10 && (deer.wildLevelMax ?? 99) <= 20, `紫霞鹿野生等级不应被 Lv.80 世界树光环池污染，实际=${deer.wildLevelMin}-${deer.wildLevelMax}`);
  assert.equal(deer.saddleTechLevel, 12, '紫霞鹿鞍具应为 Lv.12');

  const chillet = spById.get('WeaselDragon');
  assert.ok(chillet);
  assert.equal(chillet.fieldBossLevel, 11, '疾旋鼬野外头目应为 Lv.11');
  assert.ok((chillet.wildLevelMin ?? 0) >= 30 && (chillet.wildLevelMax ?? 99) <= 40, `疾旋鼬野生区间应约 Lv.32-36，实际=${chillet.wildLevelMin}-${chillet.wildLevelMax}`);

  const necromus = spById.get('BlackCentaur');
  assert.ok(necromus);
  assert.equal(necromus.fieldBossLevel, 60, '混沌骑士双子头目应为 Lv.60');

  const jetragon = spById.get('JetDragon');
  assert.ok(jetragon);
  assert.equal(jetragon.saddleTechLevel, 70, '空涡龙导弹鞍具应为 Lv.70');

  const bastigor = spById.get('SnowTigerBeastMan');
  assert.ok(bastigor);
  assert.equal(bastigor.saddleTechLevel, 73, '霜牙王装备应为 Lv.73');

  const wtd = spById.get('WorldTreeDragon');
  assert.ok(wtd);
  assert.notEqual(wtd.unlockTechLevel, 40, '枯星龙不得残留旧版假公式 rarity*4=40');

  const saddleSpeciesCount = gameData.species.filter((s) => typeof s.saddleTechLevel === 'number').length;
  assert.ok(saddleSpeciesCount >= 120, `应解包至少 120 种实机鞍具/装备解锁等级，实际=${saddleSpeciesCount}`);

  const habitatsPath = path.resolve(repoRoot, 'public/data/game/habitats.json');
  const habitatsJson = JSON.parse(fs.readFileSync(habitatsPath, 'utf-8'));
  assert.ok(habitatsJson.species.KendoFrog?.regionLevels?.length >= 2, '武士蛙应含多区域野生等级');

  // 2) 全部 10 档帕鲁球图标存在且解锁等级单调递增
  assert.equal(PAL_SPHERE_TIERS.length, 10);
  let prevUnlock = 0;
  for (const s of PAL_SPHERE_TIERS) {
    assert.ok(s.unlockLevel > prevUnlock, `帕鲁球解锁等级应递增: ${s.itemId}`);
    prevUnlock = s.unlockLevel;
    const iconDisk = path.resolve(repoRoot, 'public', s.iconPath.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(iconDisk), `缺少帕鲁球图标: ${s.iconPath}`);
    assert.equal(cjkRe.test(s.nameEn), false, `EN sphere name leaked CJK: ${s.nameEn}`);
  }
  assert.equal(getHighestUnlockedSphere(1).itemId, 'PalSphere');
  assert.equal(getHighestUnlockedSphere(58).itemId, 'PalSphere_Exotic');
  assert.equal(getHighestUnlockedSphere(80).itemId, 'PalSphere_Ancient_2');
  assert.equal(getRecommendedSphereForTarget(10).itemId, 'PalSphere');
  assert.equal(getRecommendedSphereForTarget(72).itemId, 'PalSphere_Ancient_1');

  // 3) 15 座据点增益设施科技解锁等级完整
  assert.equal(Object.keys(BASE_BUFF_UNLOCK_LEVEL).length, 15);
  assert.equal(BASE_BUFF_UNLOCK_LEVEL.research_lab, 19);
  assert.equal(BASE_BUFF_UNLOCK_LEVEL.beta_wave, 46);
  assert.equal(BASE_BUFF_UNLOCK_LEVEL.transmission_tower, 48);

  // 4) 抓捕/战斗/科技解锁与分段过滤判定
  const sheep = spById.get('SheepBall');
  assert.ok(sheep);
  assert.equal(evaluateCatchStatus(sheep, 15).canCatchAtLevel, true);
  assert.equal(evaluateCatchStatus(jetragon, 30).canCatchAtLevel, false);
  assert.equal(evaluateCatchStatus(jetragon, 30).tier, 'danger');
  assert.equal(evaluateCatchStatus(jetragon, 68).canCatchAtLevel, true);
  assert.equal(matchesPalLevelBand(sheep, '1-15', 20), true);
  assert.equal(matchesPalLevelBand(sheep, '61-80', 20), false);
  assert.equal(matchesPalLevelBand(jetragon, 'special', 65), true);

  assert.equal(evaluateCombatLevelTier(50, 20).tier, 'easy');
  assert.equal(evaluateCombatLevelTier(50, 52).tier, 'suitable');
  assert.equal(evaluateCombatLevelTier(50, 56).tier, 'stretch');
  assert.equal(evaluateCombatLevelTier(50, 70).tier, 'danger');

  const lockedSaddle = evaluateUnlockStatus(70, 52, false);
  assert.equal(lockedSaddle.unlocked, false);
  assert.equal(lockedSaddle.diff, 18);
  assert.equal(evaluateUnlockStatus(12, 52, false).unlocked, true);

  // 5) 按等级自动推荐 Boss：不同阶段均给出合理目标，绝不误把 Lv.15 丢去 Lv.120【霸】
  const rec15 = pickRecommendedBossForPlayer(15, [], ENDGAME_BOSS_CATALOG);
  assert.equal(rec15.bossId, 'tower_hard_zoe');
  assert.equal(rec15.tierKey, 'normal');

  const rec35 = pickRecommendedBossForPlayer(35, ['grassboss', 'lily'], ENDGAME_BOSS_CATALOG);
  assert.equal(rec35.bossId, 'tower_hard_axel');
  assert.equal(rec35.tierKey, 'normal');

  const allTowerAliases = Object.values(TOWER_QUEST_LEVEL_MAP).flatMap((m) => m.defeatedAliases);
  const rec72 = pickRecommendedBossForPlayer(72, allTowerAliases, ENDGAME_BOSS_CATALOG);
  assert.equal(rec72.bossId, 'endgame_king_whale');
  assert.equal(rec72.tierKey, 'normal');

  const rec80 = pickRecommendedBossForPlayer(80, allTowerAliases, ENDGAME_BOSS_CATALOG);
  assert.equal(rec80.bossId, 'endgame_world_tree_dragon');
  assert.equal(rec80.tierKey, 'normal');

  // 6) EN 零中文残留全量扫查（level-progression + v1.1.0 公告清单）
  for (const lv of [10, 25, 45, 62, 74, 80]) {
    const br = getLevelStageBrief(lv);
    assert.equal(cjkRe.test(`${br.titleEn} ${br.recommendedRegionsEn} ${br.sphere.nameEn}`), false);
    const rec = pickRecommendedBossForPlayer(lv, lv >= 70 ? allTowerAliases : [], ENDGAME_BOSS_CATALOG);
    assert.equal(cjkRe.test(rec.reasonEn), false, `reasonEn leaked CJK: ${rec.reasonEn}`);
    for (const sp of [sheep, chillet, jetragon, wtd]) {
      const cs = evaluateCatchStatus(sp, lv);
      assert.equal(cjkRe.test(`${cs.compactLvEn} ${cs.rangeTextEn} ${cs.badgeEn}`), false);
    }
    const ul = evaluateUnlockStatus(70, lv, true);
    assert.equal(cjkRe.test(ul.labelEn), false);
    const ct = evaluateCombatLevelTier(lv, 60);
    assert.equal(cjkRe.test(`${ct.labelEn} ${ct.shortEn}`), false);
  }

  const versionJson = JSON.parse(fs.readFileSync(path.resolve(repoRoot, 'public/version.json'), 'utf-8'));
  const enManifest = getEnglishVersionManifest(versionJson.version, versionJson);
  assert.equal(cjkRe.test(enManifest.title), false, `EN manifest title leaked CJK: ${enManifest.title}`);
  for (const h of enManifest.highlights ?? []) {
    assert.equal(cjkRe.test(h), false, `EN manifest highlight leaked CJK: ${h}`);
  }
  for (const item of enManifest.history ?? []) {
    assert.equal(cjkRe.test(`${item.title} ${item.summary}`), false, `EN manifest history leaked CJK: ${item.version}`);
  }
});

test('v1.1.1 全量 290 物种明确获取途径、世界树头目、垂钓物种与零模糊文案防线', () => {
  const cjkRe = /[\u4e00-\u9fff]/;
  const habitatsPath = path.resolve(repoRoot, 'public/data/game/habitats.json');
  const habitatsJson = JSON.parse(fs.readFileSync(habitatsPath, 'utf-8'));
  const spById = new Map(gameData.species.map((s) => [s.id, s]));
  const fbBySp = new Map();
  for (const m of gameData.markers) {
    if (m.type === 'field_boss' && m.speciesId) {
      const k = m.speciesId.toLowerCase();
      if (!fbBySp.has(k)) fbBySp.set(k, []);
      fbBySp.get(k).push(m);
    }
  }

  assert.equal(gameData.species.length, 290, '应完整覆盖 290 物种');

  // 1) 290/290 绝对零模糊获取（禁止残留 breed_only / raid_or_special / "特殊途径" / "配种/特殊"）
  for (const sp of gameData.species) {
    assert.ok(
      sp.acquisitionKind && sp.acquisitionKind !== 'breed_only' && sp.acquisitionKind !== 'raid_or_special',
      `${sp.id} (${sp.nameZh}) 不得残留模糊 acquisitionKind=${sp.acquisitionKind}`
    );
    const cs = evaluateCatchStatus(sp, 30);
    assert.equal(cs.compactLvZh.includes('配种/特殊'), false, `${sp.id} 卡片角标不得含模糊「配种/特殊」`);
    assert.equal(cs.rangeTextZh.includes('特殊途径'), false, `${sp.id} 详情说明不得含模糊「特殊途径」`);
    assert.equal(cjkRe.test(`${cs.compactLvEn} ${cs.rangeTextEn} ${cs.badgeEn}`), false, `${sp.id} EN catch status leaked CJK`);
    if (sp.acquisitionSummaryEn) {
      assert.equal(cjkRe.test(sp.acquisitionSummaryEn), false, `${sp.id} acquisitionSummaryEn leaked CJK`);
    }

    const h = habitatsJson.species[sp.id];
    assert.ok(h, `${sp.id} 应存在于 habitats.json`);
    if (h.specialNote) {
      assert.equal(h.specialNote.includes('特定事件/配种/收集途径'), false, `${sp.id} specialNote 残留旧版模糊文案`);
    }
    const hasMapPts = Boolean(
      h.dayWorld?.length || h.nightWorld?.length || h.dayTree?.length || h.nightTree?.length || h.bossWorld?.length || h.bossTree?.length
    );
    if (!hasMapPts) {
      assert.ok(sp.acquisitionSummaryZh && sp.acquisitionSummaryEn, `${sp.id} 无大世界标点时必须具备中英明确获取说明`);
    }
    // 零 Lv=0 头目标点防线
    for (const bp of [...(h.bossWorld ?? []), ...(h.bossTree ?? [])]) {
      assert.ok(bp[4] > 0, `${sp.id} 不得存在 Lv=0 的头目标点: ${JSON.stringify(bp)}`);
    }
    for (const rl of h.regionLevels ?? []) {
      assert.equal(cjkRe.test(rl.regionEn), false, `${sp.id} regionEn leaked CJK: ${rl.regionEn}`);
    }
  }

  // 2) #3B 皮皮鸡（黄金变体）：明确为闪耀的突变帕鲁蛋限定
  const goldChick = spById.get('ChickenPal_Gold');
  assert.equal(goldChick.acquisitionKind, 'mutation_egg');
  assert.ok(goldChick.acquisitionSummaryZh.includes('闪耀的突变帕鲁蛋'));
  assert.ok(goldChick.acquisitionSummaryEn.includes('Radiant Mutated Egg'));
  assert.equal(evaluateCatchStatus(goldChick, 19).compactLvZh, '闪耀突变蛋');

  // 3) 4 种垂钓帕鲁不再误标为「配种/特殊」，且具备实机垂钓等级与区域
  for (const fid of ['Penguin_Electric', 'CaptainPenguin_Black', 'StuffedShark_Fire', 'GhostAnglerfish_Fire']) {
    const sp = spById.get(fid);
    assert.equal(sp.acquisitionKind, 'fishing', `${fid} 应为 fishing`);
    assert.ok(typeof sp.wildLevelMin === 'number' && sp.wildLevelMin >= 10, `${fid} 应有实机垂钓最低等级`);
    assert.ok((habitatsJson.species[fid]?.regionLevels?.length ?? 0) >= 2, `${fid} 应有垂钓分区等级`);
    assert.ok(evaluateCatchStatus(sp, 50).compactLvZh.startsWith('垂钓 '), `${fid} 角标应显示垂钓等级`);
  }

  // 4) 全部 6 个世界树专属头目（含夜蔓爵、暮尘蛾、枯星龙）必须在世界树图层标点 + 存在世界树大地图 marker
  for (const [wtId, expectedLv] of [
    ['FlowerPrince', 78],
    ['Mothman', 78],
    ['WorldTreeDragon', 80],
    ['VolcanoDragon_Ice', 78],
    ['WhiteDeer_Dark', 79],
    ['DomeArmorDragon', 79],
  ]) {
    const sp = spById.get(wtId);
    assert.equal(sp.acquisitionKind, 'world_tree_boss', `${wtId} 应为 world_tree_boss`);
    assert.equal(sp.fieldBossLevel, expectedLv, `${wtId} 头目等级应为 ${expectedLv}`);
    const h = habitatsJson.species[wtId];
    assert.ok((h.bossTree?.length ?? 0) >= 1, `${wtId} 必须在 habitats.json 中具备 bossTree 标点`);
    assert.equal(h.bossTree[0][4], expectedLv, `${wtId} bossTree 标点等级应为 ${expectedLv}`);
    assert.equal(h.dayWorld?.length ?? 0, 0, `${wtId} 仅在世界树出没，应自动切换世界树地图`);
    const markers = fbBySp.get(wtId.toLowerCase()) ?? [];
    assert.ok(
      markers.some((m) => m.regionEn === 'World Tree' && m.recommendedLevel === expectedLv),
      `${wtId} 应在 game_data.json 中具备世界树大地图头目 marker`
    );
  }

  // 5) 关键纠偏校验：空涡龙 1.1 Lv.70 天屿浮岛、奥沧鲸忘却孤岛 Lv.70、混沌骑士双生 Lv.60、净世鹿无世界树假标、百合/黑月女王 Lv.58、云海鹿 Lv.25 头目、冰丝特 Lv.30-34 野生
  assert.equal(spById.get('JetDragon').fieldBossLevel, 70);
  assert.equal(spById.get('KingWhale').fieldBossLevel, 70);
  assert.ok((habitatsJson.species.KingWhale.bossWorld?.length ?? 0) >= 1);
  assert.equal(spById.get('BlackCentaur').fieldBossLevel, 60);
  assert.ok((fbBySp.get('blackcentaur')?.length ?? 0) >= 1);
  assert.equal(habitatsJson.species.WhiteDeer.bossTree?.length ?? 0, 0, '净世鹿不得误挂织夜鹿的世界树头目标点');
  assert.equal(habitatsJson.species.WhiteDeer.bossWorld[0][4], 65);
  assert.equal(habitatsJson.species.LilyQueen.bossWorld[0][4], 58);
  assert.equal(habitatsJson.species.LilyQueen_Dark.bossWorld[0][4], 58);
  assert.equal(spById.get('FengyunDeeper').catchableMinLevel, 25);
  assert.equal(evaluateCatchStatus(spById.get('FengyunDeeper'), 25).canCatchAtLevel, true);
  assert.equal(spById.get('Bastet_Ice').acquisitionKind, 'wild');
  assert.equal(spById.get('Bastet_Ice').wildLevelMin, 30);
  assert.equal(spById.get('LegendDeer').acquisitionKind, 'raid_boss');
  assert.equal(spById.get('LegendDeer').catchableMinLevel, 70);

  // 6) 全局版本号强一致防线：package.json === Cargo.toml === public/version.json === src/App.vue APP_VERSION
  const pkgJson = JSON.parse(fs.readFileSync(path.resolve(repoRoot, 'package.json'), 'utf-8'));
  const verJson = JSON.parse(fs.readFileSync(path.resolve(repoRoot, 'public/version.json'), 'utf-8'));
  const cargoToml = fs.readFileSync(path.resolve(repoRoot, 'Cargo.toml'), 'utf-8');
  const appVueSrc = fs.readFileSync(path.resolve(repoRoot, 'src/App.vue'), 'utf-8');
  const cargoVer = cargoToml.match(/^version\s*=\s*"([^"]+)"/m)?.[1];
  const appVer = appVueSrc.match(/const APP_VERSION\s*=\s*'([^']+)'/)?.[1];
  assert.equal(verJson.version, pkgJson.version, 'public/version.json 必须与 package.json 版本一致');
  assert.equal(cargoVer, pkgJson.version, 'Cargo.toml workspace.package.version 必须与 package.json 版本一致');
  assert.equal(appVer, pkgJson.version, 'src/App.vue APP_VERSION 必须与 package.json 版本一致（防止顶栏旧版本号与假更新横幅）');
});

test('v1.1.2 全量 290 物种蓝图/垂钓群落复核、炎魔羊 1.1 说明与基因终端默认排除防线', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(__dirname, '../..');
  const gameData = JSON.parse(fs.readFileSync(path.resolve(repoRoot, 'public/data/game/game_data.json'), 'utf-8'));
  const habitatsJson = JSON.parse(fs.readFileSync(path.resolve(repoRoot, 'public/data/game/habitats.json'), 'utf-8'));
  const spById = new Map(gameData.species.map((s) => [s.id, s]));

  // 1) 7 个此前漏解的 1.1 Blueprint 刷怪蓝图全部校准到位（朱雀不再误落 Lv.80、熔岩兽/毛掸儿/毛老爹/冰棘兽/噬魂兽/白绒雪怪/遁地鼠等全部生效）
  assert.equal(spById.get('Suzaku').wildLevelMin, 40, '#122 朱雀应在干燥沙漠 Lv.40-44，不再误落世界树光环 Lv.80');
  assert.equal(spById.get('Suzaku').wildLevelMax, 44);
  assert.equal(spById.get('Volcanicmonster').wildLevelMin, 34, '#129 熔岩兽应含 3_1_volcano_1 的 Lv.34-37');
  assert.equal(spById.get('Volcanicmonster').wildLevelMax, 48);
  assert.equal(spById.get('MopBaby').wildLevelMin, 10, '#35 毛掸儿应含 1_15_plain_mopking 的 Lv.10-14');
  assert.equal(spById.get('MopKing').wildLevelMin, 15, '#36 毛老爹应含 1_15_plain_mopking 的 Lv.15-18');
  assert.equal(spById.get('WhiteTiger').wildLevelMin, 36, '#132 冰棘兽应含 snow_5_1_snow_1 的 Lv.36-40');
  assert.equal(spById.get('GhostBeast').wildLevelMin, 36, '#117 噬魂兽应含 snow_5_1_snow_1 的 Lv.36-40');
  assert.equal(spById.get('Yeti').wildLevelMin, 41, '#134 白绒雪怪应含 snow_5_1_snow_1 的 Lv.41-43');
  assert.equal(spById.get('CuteMole').wildLevelMin, 24, '#31 遁地鼠应含 4_2_dessert_1 的 Lv.24-30');
  assert.equal(spById.get('FireKirin').wildLevelMin, 28, '#93 火麒麟应含 3_1_volcano_1 的 Lv.28-32');
  assert.equal(spById.get('FireKirin_Dark').wildLevelMin, 30, '#93B 邪麒麟应含 3_1_volcano_1 的 Lv.30-34');
  assert.equal(spById.get('Penguin').wildLevelMax, 35, '#17 企丸丸应规范化雪山原表 35/34 倒挂为 35');

  // 2) 全部 39 种水域垂钓物种补全 fishingLevelMin/Max 与早期垂钓可抓评估
  const fishingSpecies = gameData.species.filter((s) => typeof s.fishingLevelMin === 'number');
  assert.equal(fishingSpecies.length, 39, '应完整覆盖 1.1 实机 39 种真实水域垂钓点物种');
  const azurobe = spById.get('BlueDragon');
  assert.equal(azurobe.wildLevelMin, 35);
  assert.equal(azurobe.fishingLevelMin, 10);
  assert.equal(azurobe.catchableMinLevel, 10, '#41 碧海龙可通过翠竹溪谷 Lv.10 垂钓前置获取');
  assert.equal(evaluateCatchStatus(azurobe, 15).canCatchAtLevel, true);
  assert.ok(evaluateCatchStatus(azurobe, 15).compactLvZh.startsWith('垂钓 Lv.10 / 野 '));
  assert.equal(spById.get('BlueDragon_Ice').fishingLevelMin, 28);
  assert.equal(spById.get('JellyfishGhost').fishingLevelMin, 1);
  assert.equal(spById.get('KendoFrog_Dark').fishingLevelMin, 40);
  assert.equal(spById.get('KingSunfish_Thunder').fishingLevelMin, 65);
  assert.ok(
    (habitatsJson.species.BlueDragon?.regionLevels ?? []).some((r) => r.kind === 'fishing' && r.minLv === 10),
    '碧海龙栖息分区应列出 Lv.10 垂钓区域'
  );

  // 3) #91 炎魔羊 1.1 实机火山群落与初始台地 (-8, -492) Lv.10 驯兽师说明
  const baph = spById.get('Baphomet');
  assert.equal(baph.wildLevelMin, 30);
  assert.equal(baph.wildLevelMax, 40);
  assert.ok(baph.acquisitionSummaryZh.includes('-8, -492') && baph.acquisitionSummaryZh.includes('Lv.10'));
  assert.ok(baph.acquisitionSummaryEn.includes('-8, -492') && baph.acquisitionSummaryEn.includes('Lv.10'));

  // 4) 未取出基因终端（global_storage）隔离防线
  const mixedPals = [
    makePal({ instanceId: 'LOCAL_1', speciesId: 'SheepBall', location: { kind: 'palbox', boxPage: 1, boxSlot: 1 } }),
    makePal({ instanceId: 'LOCAL_2', speciesId: 'Anubis', location: { kind: 'base', baseCampId: 'B1' } }),
    makePal({ instanceId: 'LOCAL_3', speciesId: 'Galeclaw', location: { kind: 'party' } }),
    makePal({ instanceId: 'GLOBAL_1', speciesId: 'JetDragon', location: { kind: 'global_storage', boxPage: 1, boxSlot: 1 } }),
    makePal({ instanceId: 'GLOBAL_2', speciesId: 'FengyunDeeper', location: { kind: 'global_storage', boxPage: 1, boxSlot: 2 } }),
  ];
  const locals = getLocalWorldPals(mixedPals);
  const globals = getGlobalStoragePals(mixedPals);
  assert.equal(locals.length, 3, 'getLocalWorldPals 必须排除全部未取出的 global_storage 帕鲁');
  assert.equal(locals.some((p) => p.location.kind === 'global_storage'), false);
  assert.equal(globals.length, 2, 'getGlobalStoragePals 应单独保留基因终端帕鲁供按需查看');
});

test('v1.1.3 帕鲁箱有效工种等级（4★/技能书/牧场）、夜行/工速判定与工种智能排序回归', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(__dirname, '../..');
  const gameData = JSON.parse(fs.readFileSync(path.resolve(repoRoot, 'public/data/game/game_data.json'), 'utf-8'));
  const spById = new Map(gameData.species.map((s) => [s.id, s]));
  const passiveMap = new Map(gameData.passives.map((p) => [p.id, p]));

  const baphSp = spById.get('Baphomet'); // EmitFlame Lv.3, innate nocturnal
  const deerFireSp = spById.get('FlameBambi'); // EmitFlame Lv.1, diurnal
  const artisanId = gameData.passives.find((p) => p.nameZh === '工匠精神')?.id;
  const slackerId = gameData.passives.find((p) => p.nameZh === '偷懒成瘾')?.id;
  const nocturnalId = gameData.passives.find((p) => p.id === 'Nocturnal' || p.effects?.grantsNocturnal)?.id;
  const cheerleaderId = gameData.passives.find((p) => /^Trainer/i.test(p.id) && p.effects?.workSpeedPct > 0)?.id;
  assert.ok(baphSp && deerFireSp && artisanId && slackerId && nocturnalId, '基础物种与词条必须存在于 game_data.json');

  // 1) 有效工种等级计算：基础 + 满4星(+1) + 应用技能书(+N)
  const normalBaph = makePal({ instanceId: 'B1', speciesId: 'Baphomet', condensationStar: 0, passiveIds: [] });
  const boostedBaph = makePal({
    instanceId: 'B2',
    speciesId: 'Baphomet',
    condensationStar: 4,
    workSuitabilityBonus: { EmitFlame: 2 },
    passiveIds: [artisanId],
  });
  const slackerBaph = makePal({ instanceId: 'B3', speciesId: 'Baphomet', condensationStar: 0, passiveIds: [slackerId] });
  const perfectIvDeer = makePal({
    instanceId: 'D1',
    speciesId: 'FlameBambi',
    level: 50,
    ivs: { hp: 100, shot: 100, melee: 100, defense: 100 },
    passiveIds: cheerleaderId ? [cheerleaderId] : [],
  });
  const nocturnalDeer = makePal({ instanceId: 'D2', speciesId: 'FlameBambi', passiveIds: [nocturnalId] });

  assert.equal(getPalEffectiveWorkLevel(normalBaph, baphSp, 'EmitFlame'), baphSp.workSuitability.EmitFlame);
  assert.equal(
    getPalEffectiveWorkLevel(boostedBaph, baphSp, 'EmitFlame'),
    baphSp.workSuitability.EmitFlame + 3,
    '满 4 星 (+1) + 生火应用书 (+2) 应累计 +3 有效生火等级'
  );
  assert.equal(getPalWorkBookBonusTotal(boostedBaph), 2);

  // 2) 命中工种置顶排序（选生火时 EmitFlame 排第一位）
  const entries = getPalEffectiveWorkEntries(boostedBaph, baphSp, ['EmitFlame']);
  assert.equal(entries[0].work, 'EmitFlame');
  assert.equal(entries[0].condenseBonus, 1);
  assert.equal(entries[0].bookBonus, 2);

  // 3) 夜行判定、工速净加成（屏蔽玩家向啦啦队词条）与红词条判定
  assert.equal(isPalNocturnalWorker(normalBaph, baphSp, passiveMap), true, '暗系炎魔羊先天夜行');
  assert.equal(isPalNocturnalWorker(perfectIvDeer, deerFireSp, passiveMap), false);
  assert.equal(isPalNocturnalWorker(nocturnalDeer, deerFireSp, passiveMap), true, '携带夜行性词条应判定为夜行');
  assert.ok(getPalWorkSpeedBonusPct(boostedBaph, passiveMap) >= 50, '工匠精神应计入 >= +50% 工速');
  assert.ok(getPalWorkSpeedBonusPct(slackerBaph, passiveMap) < 0, '偷懒成瘾应计入负工速');
  assert.equal(getPalWorkSpeedBonusPct(perfectIvDeer, passiveMap), 0, '玩家向啦啦队词条不得计入帕鲁自身打工工速');
  assert.equal(hasPalNegativePassive(slackerBaph, passiveMap), true);
  assert.equal(hasPalNegativePassive(boostedBaph, passiveMap), false);

  // 4) 选「生火」后的智能排序：生火 Lv.6 强化炎魔羊 > 生火 Lv.3 普通炎魔羊 > 生火 Lv.3 偷懒炎魔羊 > 生火 Lv.1 满IV燎火鹿
  const pool = [perfectIvDeer, slackerBaph, normalBaph, boostedBaph];
  const sorted = [...pool].sort((a, b) => {
    const sa = spById.get(a.speciesId);
    const sb = spById.get(b.speciesId);
    const wa = getPalWorkRankScore(a, sa, ['EmitFlame']);
    const wb = getPalWorkRankScore(b, sb, ['EmitFlame']);
    if (wb !== wa) return wb - wa;
    return getPalWorkSpeedBonusPct(b, passiveMap) - getPalWorkSpeedBonusPct(a, passiveMap);
  });
  assert.deepEqual(
    sorted.map((p) => p.instanceId),
    ['B2', 'B1', 'B3', 'D1'],
    '按生火筛选排序应将高有效等级 + 高工速个体排在最前，绝不让 1 级生火满 IV 宠压过 3 级生火炎魔羊'
  );
});

test('v1.1.4 设计体系单一真源与去 AI 味机械门禁（零硬编码色值 / 零 transition:all / 降噪动效 / 告警条防倒置）', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(__dirname, '../..');
  const srcRoot = path.resolve(repoRoot, 'src');

  // 1) 单一真源 Token 文件必须存在且包含 prefers-reduced-motion
  const tokensCss = fs.readFileSync(path.resolve(srcRoot, 'styles/tokens.css'), 'utf-8');
  assert.ok(tokensCss.includes('--wb-surface:') && tokensCss.includes('--motion-ease:'), 'src/styles/tokens.css 必须定义核心表面与动效语义变量');
  assert.ok(/prefers-reduced-motion\s*:\s*reduce/i.test(tokensCss), 'src/styles/tokens.css 必须提供 prefers-reduced-motion: reduce 兜底');

  // 2) 全量扫描 src/**/*.vue 与 src/style.css：严禁硬编码 hex 色值与 transition: all
  const hexRe = /#[0-9a-fA-F]{3,8}\b/;
  const transAllRe = /transition\s*:\s*all\b/i;
  const hexHits = [];
  const transAllHits = [];

  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(full);
        continue;
      }
      if (!/\.(vue|css)$/.test(ent.name)) continue;
      const rel = path.relative(srcRoot, full).replace(/\\/g, '/');
      const isTokenFile = /(?:^|[._-])(?:globals?|tokens?|theme|variables|palette)\./i.test(ent.name);
      const lines = fs.readFileSync(full, 'utf-8').split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (!isTokenFile && hexRe.test(line)) {
          hexHits.push(`${rel}:${idx + 1} ${line.trim().slice(0, 80)}`);
        }
        if (transAllRe.test(line)) {
          transAllHits.push(`${rel}:${idx + 1} ${line.trim().slice(0, 80)}`);
        }
      });
    }
  }
  walk(srcRoot);

  assert.deepEqual(hexHits, [], `组件/样式层不得出现硬编码十六进制色值，命中:\n${hexHits.join('\n')}`);
  assert.deepEqual(transAllHits, [], `全站不得出现 transition: all，命中:\n${transAllHits.join('\n')}`);

  // 3) 据点 KPI #4「工种与告警」防语义倒置校验（红条应对应告警占比 issueCount / total，不得用 (total - issueCount) 涂红）
  const baseOpsVue = fs.readFileSync(path.resolve(srcRoot, 'views/BaseOpsView.vue'), 'utf-8');
  assert.equal(
    baseOpsVue.includes('(displayResult.workBreakdown.length - issueCount) / displayResult.workBreakdown.length'),
    false,
    'BaseOpsView 工种与告警红条不得再出现 (total - issueCount)/total 反向填充'
  );
  assert.ok(
    baseOpsVue.includes('issueCount / displayResult.workBreakdown.length'),
    'BaseOpsView 工种与告警红条应按 issueCount / total 正向表达异常占比'
  );
});

test('v1.1.5 游玩攻略 1.1 实机等级一致性、抓来即用战力/纯移速坐骑实机核验与宽屏居中防裁切门禁', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(__dirname, '../..');
  const spById = new Map(gameData.species.map((s) => [s.id, s]));
  const palExtra = JSON.parse(
    fs.readFileSync(path.resolve(repoRoot, 'public/data/game/encyclopedia_extra.json'), 'utf-8')
  ).palExtra;
  const cjkRe = /[\u3400-\u9fff\uf900-\ufaff]/;

  // 1) 游玩攻略 6 阶段实机等级严格校验：
  //    - 凡标「抓来即用 (catch_use)」与 Boss 推荐帕鲁，其 1.1 catchableMinLevel 必须 <= 该阶段 maxLv
  //    - Stage 1 疾旋鼬绝不误写「冰转」；Stage 2 阿努比斯必须标「breed_early」；Stage 3 不得混入 Lv.70 空涡龙
  const stageViolations = [];
  for (const st of STAGE_PLANS) {
    const enSt = GUIDE_STAGE_EN[st.id];
    assert.ok(enSt, `GUIDE_STAGE_EN 缺少阶段 ${st.id}`);
    assert.equal(enSt.keyPals.length, st.keyPals.length, `GUIDE_STAGE_EN.${st.id}.keyPals 数量不匹配`);

    for (const kp of st.keyPals) {
      const sp = spById.get(kp.speciesId);
      assert.ok(sp, `STAGE_PLANS.${st.id}.keyPals 引用未知物种 ${kp.speciesId}`);
      if (kp.investment === 'catch_use' && typeof sp.catchableMinLevel === 'number' && sp.catchableMinLevel > st.maxLv) {
        stageViolations.push(`${st.id} keyPal ${sp.nameZh}(${kp.speciesId}) 标为 catch_use 但实机可抓 Lv.${sp.catchableMinLevel} > 阶段上限 ${st.maxLv}`);
      }
    }

    for (const b of st.bosses) {
      assert.ok(enSt.bosses[b.id], `GUIDE_STAGE_EN.${st.id}.bosses 缺少 ${b.id}`);
      for (const rec of b.recommendedPals) {
        const sp = spById.get(rec.speciesId);
        assert.ok(sp, `STAGE_PLANS.${st.id}.${b.id} 引用未知物种 ${rec.speciesId}`);
        if (typeof sp.catchableMinLevel === 'number' && sp.catchableMinLevel > st.maxLv) {
          stageViolations.push(`${st.id} ${b.nameZh} 推荐 ${sp.nameZh}(${rec.speciesId}) 实机可抓 Lv.${sp.catchableMinLevel} > 阶段上限 ${st.maxLv}`);
        }
      }
    }
  }
  assert.deepEqual(stageViolations, [], `游玩攻略存在超阶错配:\n${stageViolations.join('\n')}`);

  const s1 = STAGE_PLANS.find((s) => s.id === 'pre_1');
  const s2 = STAGE_PLANS.find((s) => s.id === 'pre_2');
  const s3 = STAGE_PLANS.find((s) => s.id === 'pre_3');
  assert.ok(s1 && s2 && s3);
  assert.equal(
    s1.keyPals.find((k) => k.speciesId === 'WeaselDragon')?.roleZh.includes('冰转'),
    false,
    '疾旋鼬骑乘为龙转而非冰转'
  );
  assert.equal(
    s2.keyPals.find((k) => k.speciesId === 'Anubis')?.investment,
    'breed_early',
    'Stage 2 阿努比斯必须标为跨级配种 (breed_early)，绝不能标抓来即用'
  );
  assert.equal(
    s3.keyPals.some((k) => k.speciesId === 'JetDragon'),
    false,
    'Stage 3 (Lv.38-55) 不得再塞入 Lv.70 空涡龙'
  );

  // 2) 前中期抓来即用战力库：全量存在 + 最低可抓等级 <= 档位上限 + 按 T0→T1→T1.5 严格排序 + EN 零中文残留
  const tierRank = { T0: 0, T1: 1, 'T1.5': 2 };
  for (const band of EARLY_MID_COMBAT_BANDS) {
    assert.equal(cjkRe.test(`${band.titleEn} ${band.antiActorTipEn}`), false, `EN band ${band.id} leaked CJK`);
    assert.ok(band.picks.length >= 5);
    let prevTier = 0;
    for (const pick of band.picks) {
      const sp = spById.get(pick.speciesId);
      assert.ok(sp, `EARLY_MID_COMBAT_BANDS.${band.id} 未知物种 ${pick.speciesId}`);
      assert.ok(
        typeof sp.catchableMinLevel === 'number' && sp.catchableMinLevel <= band.maxLv,
        `${band.id} 战力推荐 ${sp.nameZh} 实机可抓 Lv.${sp.catchableMinLevel} 超过档位上限 ${band.maxLv}`
      );
      assert.ok(
        tierRank[pick.tier] >= prevTier,
        `${band.id} 战力榜梯度排序倒置: ${sp.nameZh}(${pick.tier}) 排在更低梯度之后`
      );
      prevTier = tierRank[pick.tier];
      assert.equal(
        cjkRe.test(`${pick.roleTagEn} ${pick.keySkillsEn} ${pick.whyStrongEn} ${pick.obtainEn}`),
        false,
        `EN combat pick ${pick.speciesId} leaked CJK`
      );
    }
  }

  // 3) 纯移速坐骑跃迁线：空/陆按 rideSprintSpeed、水骑按独立实机 swimDashSpeed/swimSpeed + 水上无限耐力严格核验
  for (const track of SPEED_MOUNT_TRACKS) {
    assert.equal(cjkRe.test(`${track.titleEn} ${track.ruleSummaryEn} ${track.pitfallNoteEn}`), false, `EN mount track ${track.id} leaked CJK`);
    let prevSpeed = 0;
    for (const node of track.nodes) {
      const sp = spById.get(node.speciesId);
      const ex = palExtra[node.speciesId];
      assert.ok(sp && ex, `SPEED_MOUNT_TRACKS.${track.id} 缺少物种数据 ${node.speciesId}`);
      if (track.id === 'water') {
        assert.equal(node.sprintSpeed, ex.swimDashSpeed, `${sp.nameZh} 水面冲刺应与 1.1 实机 swimDashSpeed 一致`);
        assert.equal(node.swimSpeed, ex.swimSpeed, `${sp.nameZh} 常态游速应与 1.1 实机 swimSpeed 一致`);
        assert.equal(node.noWaterStaminaDrain, true, `${sp.nameZh} 作为专属水骑应标记水上不耗耐力`);
        assert.equal(ex.isWaterMount, true, `${sp.nameZh} 在 encyclopedia_extra 中应标记 isWaterMount=true`);
      } else {
        assert.equal(node.sprintSpeed, ex.rideSprintSpeed, `${sp.nameZh} 冲刺移速应与 1.1 实机数据一致`);
      }
      assert.equal(node.saddleLv, sp.saddleTechLevel ?? null, `${sp.nameZh} 鞍具等级应与 1.1 实机数据一致`);
      if (track.id === 'air' || track.id === 'land_speed') {
        assert.ok(
          node.sprintSpeed >= prevSpeed,
          `${track.id} 移速阶梯出现倒退：${sp.nameZh}(${node.sprintSpeed}) < 前一档(${prevSpeed})`
        );
        prevSpeed = node.sprintSpeed;
      }
      assert.equal(cjkRe.test(`${node.perkEn} ${node.obtainEn}`), false, `EN mount node ${node.speciesId} leaked CJK`);
    }
  }

  // 4) 宽屏居中紧凑壳层 + 配种预设防裁切 CSS 回归门禁
  const tokensCss = fs.readFileSync(path.resolve(repoRoot, 'src/styles/tokens.css'), 'utf-8');
  const styleCss = fs.readFileSync(path.resolve(repoRoot, 'src/style.css'), 'utf-8');
  assert.ok(tokensCss.includes('--wb-shell-max:'), 'tokens.css 必须定义统一居中工作台最大宽度 --wb-shell-max');
  const presetStripBlock = styleCss.slice(styleCss.indexOf('.wb-preset-strip {'), styleCss.indexOf('.wb-preset-strip {') + 180);
  assert.ok(presetStripBlock.includes('flex-wrap: wrap'), '.wb-preset-strip 必须允许折行展示，禁止单行裁切隐藏预设');

  // 5) 全岛收集地图 8 座主线高塔首领标点完整对齐（坐标、普通等级、搭档帕鲁、英文零中文残留）
  const towerMarkers = gameData.markers.filter((m) => m.type === 'tower_boss');
  assert.equal(towerMarkers.length, 8, `全岛地图必须包含 8 座主线高塔标点，当前=${towerMarkers.length}`);
  const towerGuids = new Set(towerMarkers.map((m) => m.guid));
  for (const meta of Object.values(TOWER_QUEST_LEVEL_MAP)) {
    assert.ok(towerGuids.has(meta.markerGuid), `game_data.json 缺少高塔标点 ${meta.markerGuid}`);
    const tm = towerMarkers.find((m) => m.guid === meta.markerGuid);
    assert.equal(tm.recommendedLevel, meta.normalLv, `${meta.markerGuid} 等级应等于普通高塔 Lv.${meta.normalLv}`);
    assert.equal(cjkRe.test(`${tm.nameEn} ${tm.regionEn} ${meta.weaknessEn}`), false, `EN tower marker ${meta.markerGuid} leaked CJK`);
  }

  // 6) Wave 1 实机数据清洗与地图防撞车门禁
  const extraFull = JSON.parse(
    fs.readFileSync(path.resolve(repoRoot, 'public/data/game/encyclopedia_extra.json'), 'utf-8')
  );
  assert.equal(extraFull.items.some((x) => x.id === 'SniperRifle_Default' || /^Relic_\d+$/.test(x.id)), false, '不得残留废弃测试武器与未实装帕鲁雕像');
  const moneyIt = extraFull.items.find((x) => x.id === 'Money');
  assert.ok(moneyIt && moneyIt.isCurrency === true && !moneyIt.merchants?.length, '金币应标为通用货币，绝不能标为可直买');
  assert.equal(extraFull.palExtra.SheepBall?.isRideable, false, '棉悠悠不可骑乘');
  assert.equal(extraFull.palExtra.Anubis?.isRideable, false, '阿努比斯不可骑乘');
  assert.equal(extraFull.palExtra.JetDragon?.isRideable, true, '空涡龙应标为可骑乘');
  const regionBarBlock = styleCss.slice(styleCss.indexOf('.wb-region-bar {'), styleCss.indexOf('.wb-region-bar {') + 300);
  assert.ok(regionBarBlock.includes('flex-wrap: nowrap') && regionBarBlock.includes('right: 198px'), '桌面端地图区域条必须单行横向滚动并避让右上角缩放条');

  // 7) 野外头目与通缉犯首通追踪回归门禁（33 个通缉犯剥离 BOUNTY_XX_ 前缀后无重名冲突 + 清除过时误导文案）
  const bountyMarkers = gameData.markers.filter((m) => m.type === 'bounty_target');
  const bountyStrippedSet = new Set(bountyMarkers.map((m) => m.guid.toUpperCase().replace(/^BOUNTY_\d+_/, '')));
  assert.equal(bountyStrippedSet.size, bountyMarkers.length, '通缉犯剥离 BOUNTY_XX_ 前缀后不得出现重名冲突');
  const atlasSrc = fs.readFileSync(path.resolve(repoRoot, 'src/views/AtlasRadarView.vue'), 'utf-8');
  assert.equal(atlasSrc.includes('不再单独写入单个野外头目击败状态'), false, '不得残留与实机存档矛盾的“不写入野外头目击败状态”文案');
  assert.ok(atlasSrc.includes("m.type === 'bounty_target'") && atlasSrc.includes('replace(/^BOUNTY_\\d+_/, \'\')'), '地图必须同步识别通缉犯首通状态');
});

test('Wave 2 实机地图点位、科技树解锁、递归制作缺口计算器、蛋表/远征/帕鲁魂/雕像全量核验', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(__dirname, '../..');
  const cjkRe = /[\u3400-\u9fff\uf900-\ufaff]/;

  const extra = JSON.parse(fs.readFileSync(path.resolve(repoRoot, 'public/data/game/encyclopedia_extra.json'), 'utf-8'));
  const wave2 = JSON.parse(fs.readFileSync(path.resolve(repoRoot, 'public/data/game/wave2_reference.json'), 'utf-8'));

  // 1) 科技树解锁元数据：>=350 项含精准等级，古代科技标志准确（抓钩枪 Lv.12 古代，究极球 Lv.51 普通）
  const techItems = extra.items.filter((x) => typeof x.techLevel === 'number');
  assert.ok(techItems.length >= 350, `Expected >=350 items with techLevel, got ${techItems.length}`);
  const grappling = extra.items.find((x) => x.id === 'GrapplingGun');
  assert.equal(grappling?.techLevel, 12);
  assert.equal(grappling?.isAncientTech, true, 'GrapplingGun 必须是古代科技');
  const ultSphere = extra.items.find((x) => x.id === 'PalSphere_Ultimate');
  assert.equal(ultSphere?.techLevel, 51);
  assert.equal(ultSphere?.isAncientTech, false);

  // 2) 递归制作缺口计算器：对 100 颗究极球验证中间品抵扣与从零全量展开口径
  const itemMap = new Map();
  for (const it of extra.items) {
    itemMap.set(it.id, it);
    itemMap.set(it.id.toLowerCase(), it);
  }
  const stockMap = new Map([['plastic', 40], ['crudeoil', 50]]);
  const netRes = computeCraftShortage({
    targetItem: ultSphere,
    quantity: 100,
    itemMap,
    getStock: (id) => stockMap.get(id.toLowerCase()) ?? 0,
    deductIntermediateStock: true,
  });
  const grossRes = computeCraftShortage({
    targetItem: ultSphere,
    quantity: 100,
    itemMap,
    getStock: (id) => stockMap.get(id.toLowerCase()) ?? 0,
    deductIntermediateStock: false,
  });
  assert.ok(netRes && grossRes);
  assert.ok(netRes.rawMaterials.length >= 4, '究极球应递归展开至少 4 种底层基础原料');
  const netOil = netRes.rawMaterials.find((r) => r.itemId.toLowerCase() === 'crudeoil');
  const grossOil = grossRes.rawMaterials.find((r) => r.itemId.toLowerCase() === 'crudeoil');
  assert.ok(netOil && grossOil && netOil.needed === 120 && grossOil.needed === 200, '100颗究极球：全量需200原油，抵扣40塑钢后需120原油');
  assert.equal(netOil.deficit, 70, '已有50原油时净缺口应为70');
  const netPaldium = netRes.rawMaterials.find((r) => r.itemId.toLowerCase() === 'pal_crystal_s');
  assert.ok(netPaldium && netPaldium.needed > 0, '帕鲁矿碎块应保持为底层原料而不被误拆成金属矿石');

  // 3) 地图新增 6 类高频标点完整性 & 零外海油井误标
  const byType = new Map();
  for (const m of gameData.markers) byType.set(m.type, (byType.get(m.type) ?? 0) + 1);
  assert.equal(byType.get('merchant'), 20, '应包含 20 处商人/黑市/悬赏官/奖牌/竞技场标点');
  assert.equal(byType.get('pal_critic'), 9, '应包含全部 9 位帕鲁鉴赏家 NPC（A-I）');
  assert.equal(byType.get('dungeon'), 170, '应包含全部 170 座 1.1 地下城入口');
  assert.equal(byType.get('aa_tower'), 14, '应包含全部 11 座天坠防空塔 + 3 座天屿屏障');
  assert.ok((byType.get('resource_cluster') ?? 0) >= 18, '应包含经典陆地三油井/矿点');
  assert.ok((byType.get('fishing_spot') ?? 0) >= 200, '应包含水域垂钓点');
  assert.equal(
    gameData.markers.some((m) => m.guid === 'RES_OIL_SEIsland6' || m.guid === 'RES_OIL_EastIsland6'),
    false,
    '不得将外海非陆地油点误标为建家选址'
  );
  for (const m of gameData.markers) {
    if (['merchant', 'pal_critic', 'dungeon', 'aa_tower', 'resource_cluster', 'fishing_spot'].includes(m.type)) {
      assert.equal(cjkRe.test(`${m.nameEn} ${m.regionEn}`), false, `EN map marker leaked CJK: ${m.guid} -> ${m.nameEn}`);
    }
  }

  // 4) wave2_reference.json 货单、鉴赏家、蛋表、远征、帕鲁魂、雕像数值恒等式与 EN 零漏翻
  assert.equal(Object.keys(wave2.merchantShops).length, 10);
  assert.equal(wave2.merchantShops.Medal_Shop_1.currencyItemId, 'DogCoin');
  assert.equal(wave2.merchantShops.Bounty_Shop_1.currencyItemId, 'BountyProof_1');
  assert.equal(wave2.merchantShops.Arena_Shop_1.currencyItemId, 'BattleTicket');

  const criticSteps = Object.values(wave2.palCritics).flatMap((c) => c.steps);
  assert.equal(criticSteps.length, 54, '9 位帕鲁鉴赏家合计应为 54 步实机任务');
  const skillBookRewards = criticSteps.flatMap((s) => s.rewards).filter((r) => r.isSkillBook);
  assert.equal(skillBookRewards.length, 3, '鉴赏家 G/H/I 应准确标出 3 本应用技能书（搬运/浇水/手工）');

  const eggSpeciesCovered = wave2.eggGroups.reduce(
    (sum, g) => sum + g.hugeSpeciesIds.length + g.largeSpeciesIds.length + g.normalSpeciesIds.length,
    0
  );
  assert.ok(eggSpeciesCovered >= 285, `蛋表应覆盖绝大多数常规物种，当前=${eggSpeciesCovered}`);
  assert.equal(wave2.expeditions.length, 19, '应包含 1.1 全部 19 条远征路线');
  assert.equal(wave2.expeditions.filter((e) => !e.isHard).length, 10);
  assert.equal(wave2.expeditions.filter((e) => e.isHard).length, 9);

  // 帕鲁魂单属性总和：10 小 + 6 中 + 6 大 + 30 巨
  const soulSum = (id) => wave2.palSoulUpgrades.filter((r) => r.itemId === id).reduce((s, r) => s + r.count, 0);
  assert.equal(soulSum('PalUpgradeStone'), 10);
  assert.equal(soulSum('PalUpgradeStone2'), 6);
  assert.equal(soulSum('PalUpgradeStone3'), 6);
  assert.equal(soulSum('PalUpgradeStone4'), 30);

  // 翠叶鼠 15 级累计 100 座，满级 +7.5 捕获力
  assert.equal(wave2.effigyRanks.length, 15);
  assert.equal(wave2.effigyRanks[14].cumulative, 100);
  assert.equal(wave2.effigyRanks[14].capturePowerBonus, 7.5);

  for (const e of wave2.expeditions) {
    assert.equal(cjkRe.test(`${e.nameEn} ${e.prereqEn}`), false, `EN expedition leaked CJK: ${e.id}`);
  }
  for (const g of wave2.eggGroups) {
    assert.equal(cjkRe.test(`${g.nameEn} ${g.idealTempEn} ${g.tipEn}`), false, `EN egg group leaked CJK: ${g.element}`);
  }
});

test('Wave 3 主动技能跨代遗传求解（仓库携带/升级习得/野外技能源/缺亲代诚实提示与 EN 零漏翻）', () => {
  const cjkRe = /[\u3400-\u9fff\uf900-\ufaff]/;
  const speciesZhToEn = new Map(gameData.species.map((s) => [s.nameZh, s.nameEn]));

  // 1) 仓库拥有带「陨星雨 CommetRain」的雄性空涡龙 + 雌性捣蛋猫/常规桥物种 -> 1-2 代跨代传给目标物种并带必带词条
  const meteorOwned = [
    makePal({
      instanceId: 'JET_METEOR_M',
      speciesId: 'JetDragon',
      gender: 'Male',
      level: 55,
      passiveIds: ['Legend'],
      equippedActiveSkills: ['EPalWazaID::CommetRain'],
    }),
    makePal({
      instanceId: 'CAT_F',
      speciesId: 'PinkCat',
      gender: 'Female',
      level: 30,
      passiveIds: ['PAL_ALLAttack_up3'],
      equippedActiveSkills: [],
    }),
    makePal({
      instanceId: 'ANU_F',
      speciesId: 'Anubis',
      gender: 'Female',
      level: 40,
      passiveIds: ['Deffence_up3'],
      equippedActiveSkills: [],
    }),
  ];
  const resInherit = solveBreedingCore(
    {
      targetSpeciesId: 'Anubis',
      requiredPassiveIds: ['Legend', 'Deffence_up3'],
      requiredActiveSkillId: 'CommetRain',
      inventoryOnly: true,
      maxGenerations: 3,
      prioritizeHighIv: false,
      ownedPals: meteorOwned,
      speciesList: gameData.species,
      uniqueCombos: gameData.uniqueCombos,
    },
    { activeSkillLabel: '陨星雨' }
  );
  assert.ok(resInherit.routes.length > 0, '应能规划出携带「陨星雨」的跨代遗传路线');
  assertRouteLegality(resInherit.routes[0], 'Anubis');
  const finalInheritNode = resInherit.routes[0].nodes.find(
    (n) => n.generation === resInherit.routes[0].totalGenerations
  );
  assert.ok(finalInheritNode?.inheritsActiveSkill, '终点子代必须标记 inheritsActiveSkill=true');
  assert.ok(resInherit.note?.includes('陨星雨'), `结果备注应包含主动技命中提示，实际=${resInherit.note}`);

  const enHitNote = localizeBreedingNoteEn(resInherit.note ?? '', speciesZhToEn);
  assert.equal(cjkRe.test(enHitNote.replace(/陨星雨/g, 'Meteorain')), false, `EN active skill hit note leaked CJK: ${enHitNote}`);

  // 2) 仓库完全没有携带「陨星雨」的亲代（inventoryOnly=true）-> 诚实提示缺亲代与原生习得物种
  const noMeteorOwned = [
    makePal({ instanceId: 'ANU_M_PLAIN', speciesId: 'Anubis', gender: 'Male', level: 40, passiveIds: ['Legend'] }),
    makePal({ instanceId: 'ANU_F_PLAIN', speciesId: 'Anubis', gender: 'Female', level: 40, passiveIds: ['Deffence_up3'] }),
  ];
  const resMiss = solveBreedingCore(
    {
      targetSpeciesId: 'Anubis',
      requiredPassiveIds: ['Legend', 'Deffence_up3'],
      requiredActiveSkillId: 'CommetRain',
      inventoryOnly: true,
      maxGenerations: 2,
      prioritizeHighIv: false,
      ownedPals: noMeteorOwned,
      speciesList: gameData.species,
      uniqueCombos: gameData.uniqueCombos,
    },
    { activeSkillLabel: 'Meteorain' }
  );
  assert.ok(resMiss.routes.length > 0);
  const missFinal = resMiss.routes[0].nodes.find((n) => n.generation === resMiss.routes[0].totalGenerations);
  assert.ok(!missFinal?.inheritsActiveSkill, '仓库无技能源且仅库存模式下不得编造主动技遗传');
  assert.ok(resMiss.note?.includes('仓库暂未发现携带主动技'), `应诚实提示缺少主动技亲代，实际=${resMiss.note}`);
  const enMissNote = localizeBreedingNoteEn(resMiss.note ?? '', speciesZhToEn);
  assert.equal(cjkRe.test(enMissNote), false, `EN missing active-skill note leaked CJK: ${enMissNote}`);

  // 3) 关闭仅库存后，允许通过原生习得「极寒双星」的野生物种跨代引入主动技
  const resWildSkill = solveBreedingCore(
    {
      targetSpeciesId: 'Anubis',
      requiredPassiveIds: ['Legend'],
      requiredActiveSkillId: 'DoubleIcicleThrow',
      inventoryOnly: false,
      maxGenerations: 3,
      prioritizeHighIv: false,
      ownedPals: noMeteorOwned,
      speciesList: gameData.species,
      uniqueCombos: gameData.uniqueCombos,
    },
    { activeSkillLabel: 'Double Blizzard Spike' }
  );
  assert.ok(resWildSkill.routes.length > 0, '允许野外补抓时应能规划跨代遗传「极寒双星」');
  const wildFinal = resWildSkill.routes[0].nodes.find((n) => n.generation === resWildSkill.routes[0].totalGenerations);
  assert.ok(wildFinal?.inheritsActiveSkill, '关闭仅库存后终点应成功遗传主动技 DoubleIcicleThrow');

  // 4) 帕鲁箱四层智能「值得保护」判定：剔除头目/纯IV/过时稀有/物种错配/串味杂胚，精准识别已培养/对口干净胚子/纯净火种/全档唯一火种/在配半成品与真遗传技
  const extraData = JSON.parse(
    fs.readFileSync(path.join(repoRoot, 'public/data/game/encyclopedia_extra.json'), 'utf-8')
  );
  const baseCtx = {
    speciesMap: buildSpeciesLookup(gameData.species),
    palExtraMap: extraData.palExtra,
    passiveMap: new Map(gameData.passives.map((p) => [p.id, p])),
    activeSkillMap: new Map(gameData.activeSkills.map((s) => [s.id.toLowerCase(), s])),
  };

  // (a) 头目、满 IV 100/100/100、闪光/稀有、手术台单金、带负面杂胚、人类 NPC 击打 -> 一律不保护
  const alphaOnly = makePal({ instanceId: 'ALPHA_1', speciesId: 'Anubis', isBoss: true, ivs: { hp: 100, shot: 100, melee: 100, defense: 100 }, passiveIds: ['CraftSpeed_up2'] });
  assert.equal(getPalProtectionReasons(alphaOnly, baseCtx).length, 0, 'α头目 + 满IV + 手术台单金不应被误标为值得保护');

  const luckyPolluted = makePal({ instanceId: 'LUCKY_1', speciesId: 'ThunderHorse_Dark', isLucky: true, passiveIds: ['Rare', 'CraftSpeed_down1'] });
  assert.equal(getPalProtectionReasons(luckyPolluted, baseCtx).length, 0, '闪光稀有 + 负面词条不应保护');

  const wrongElemMixed = makePal({ instanceId: 'MIX_1', speciesId: 'Anubis', passiveIds: ['CoolTimeReduction_Up_1', 'ElementBoost_Aqua_2_PAL', 'CraftSpeed_up2'] });
  assert.equal(getPalProtectionReasons(wrongElemMixed, baseCtx).length, 0, '地系阿努比斯带海皇+工匠+冷静属属性错配+串味，必须剔除');

  const ranchOnNonRanch = makePal({ instanceId: 'RANCH_BAD', speciesId: 'Anubis', passiveIds: ['WorkSuitabilityAddRank_MonsterFarm_2', 'CraftSpeed_up2'] });
  const twoRanchSeeds = [ranchOnNonRanch, makePal({ instanceId: 'RANCH_OTHER', speciesId: 'Cowpal', passiveIds: ['WorkSuitabilityAddRank_MonsterFarm_2'] })];
  assert.equal(
    getPalProtectionReasons(ranchOnNonRanch, { ...baseCtx, saveRareSeedCounts: buildSaveRareSeedCounts(twoRanchSeeds) }).length,
    0,
    '无牧场适应性的阿努比斯带牧场之主+工匠（且非全档唯一火种）属错配废胚，不得保护'
  );

  const mountOnNonRideable = makePal({ instanceId: 'MOUNT_BAD', speciesId: 'SheepBall', passiveIds: ['MoveSpeed_up_3', 'MoveSpeed_up_2'] });
  const twoSpeedSeeds = [mountOnNonRideable, makePal({ instanceId: 'SPEED_OTHER', speciesId: 'JetDragon', passiveIds: ['MoveSpeed_up_3'] })];
  assert.equal(
    getPalProtectionReasons(mountOnNonRideable, { ...baseCtx, saveRareSeedCounts: buildSaveRareSeedCounts(twoSpeedSeeds) }).length,
    0,
    '不可骑乘的棉悠悠带神速+运动健将（且非唯一火种）不算对口坐骑胚子'
  );

  const nocturnalWaste = makePal({ instanceId: 'NOCT_WASTE', speciesId: 'Baphomet_Dark', passiveIds: ['CraftSpeed_up3', 'Nocturnal'] });
  const twoCraftSeeds = [nocturnalWaste, makePal({ instanceId: 'CRAFT_OTHER', speciesId: 'Anubis', passiveIds: ['CraftSpeed_up3'] })];
  assert.equal(
    getPalProtectionReasons(nocturnalWaste, { ...baseCtx, saveRareSeedCounts: buildSaveRareSeedCounts(twoCraftSeeds) }).length,
    0,
    '先天夜行暗系帕鲁打不眠视为浪费词条槽，不算对口干净打工胚子'
  );

  const humanNpc = makePal({ instanceId: 'NPC_1', speciesId: 'Female_People03', passiveIds: ['Stamina_Down_1'], equippedActiveSkills: ['EPalWazaID::HumanPunch'] });
  assert.equal(getPalProtectionReasons(humanNpc, baseCtx).length, 0, '普通人类 NPC 不得误报遗传限定技');

  const capturedMerchant = makePal({ instanceId: 'MERCH_1', speciesId: 'SalesPerson_Wander', passiveIds: [] });
  assert.equal(getPalProtectionReasons(capturedMerchant, baseCtx)[0]?.shortZh, '捕获商人');

  // (b) 0★ 词条完全干净且对口物种 -> 精准保护！
  const horusMount = makePal({ instanceId: 'HORUS_0', speciesId: 'Horus', passiveIds: ['Legend', 'MoveSpeed_up_3', 'Stamina_Up_3', 'MoveSpeed_up_2'] });
  const horusReasons = getPalProtectionReasons(horusMount, baseCtx);
  assert.ok(horusReasons.some((r) => r.category === 'clean_build' && r.shortZh.includes('坐骑')), `0★ 4词对口坐骑荷鲁斯应保护，实际=${JSON.stringify(horusReasons)}`);

  const waterCombat = makePal({ instanceId: 'JORM_0', speciesId: 'Umihebi', passiveIds: ['ElementBoost_Aqua_2_PAL', 'CoolTimeReduction_Up_1'] });
  assert.ok(getPalProtectionReasons(waterCombat, baseCtx).some((r) => r.category === 'clean_build'), '0★ 水系覆海龙带海皇+沉着冷静应认对口战斗胚子');

  // (c) 纯净 T0 火种 vs 全档唯一火种动态降级
  const cleanWitch = makePal({ instanceId: 'WITCH_CLEAN', speciesId: 'NightLady_Dark', passiveIds: ['Witch'] });
  assert.ok(getPalProtectionReasons(cleanWitch, baseCtx).some((r) => r.category === 'rare_seed' && r.shortZh.includes('纯种')));

  const dirtyDemonGod = makePal({ instanceId: 'DG_DIRTY', speciesId: 'SheepBall', passiveIds: ['PAL_ALLAttack_up3', 'PAL_ALLAttack_down1'] });
  const soleCtx = { ...baseCtx, saveRareSeedCounts: buildSaveRareSeedCounts([dirtyDemonGod]) };
  assert.ok(getPalProtectionReasons(dirtyDemonGod, soleCtx).some((r) => r.category === 'rare_seed' && r.shortZh.includes('唯一火种')), '全档仅此1只鬼神时即使带负面也必须保火种');
  const dupCtx = { ...baseCtx, saveRareSeedCounts: buildSaveRareSeedCounts([dirtyDemonGod, makePal({ instanceId: 'DG_2', speciesId: 'Anubis', passiveIds: ['PAL_ALLAttack_up3'] })]) };
  assert.equal(getPalProtectionReasons(dirtyDemonGod, dupCtx).length, 0, '一旦档里有了第2只鬼神，带负面的旧杂胚自动取消保护');

  // (d) 已培养 + 在配半成品 + 真无果实遗传技 + EN 零漏翻
  const gemPal = makePal({
    instanceId: 'GEM_1',
    speciesId: 'Anubis',
    condensationStar: 1,
    passiveIds: ['PAL_ALLAttack_up3', 'Deffence_up3'],
    equippedActiveSkills: ['EPalWazaID::CommetRain'],
  });
  const gemReasons = getPalProtectionReasons(gemPal, {
    ...baseCtx,
    breedingQueue: [{ speciesId: 'Anubis', passiveIds: ['PAL_ALLAttack_up3', 'Deffence_up3', 'Legend', 'CoolTimeReduction_Up_1'] }],
  });
  const cats = new Set(gemReasons.map((r) => r.category));
  assert.ok(cats.has('invested'), '已升 1★ 应标 invested');
  assert.ok(cats.has('clean_build'), '阿努比斯带鬼神+金刚之躯应标 clean_build');
  assert.ok(cats.has('special'), '阿努比斯跨代携带无果实陨星雨应标 special');
  for (const r of [...horusReasons, ...gemReasons]) {
    assert.equal(cjkRe.test(`${r.shortEn} ${r.detailEn}`), false, `EN protection reason leaked CJK: ${r.detailEn}`);
  }
});

test('PR #8 移植回归：炸蛋鸟掉落、配种单调性、据点防重扣、终局/海报评分、数字检索与全局箱去重', () => {
  // 1. 炸蛋鸟掉落真实火药 Gunpowder2，且百科中不再残留 "zh-hans text" 废弃占位物品
  const extra = JSON.parse(
    fs.readFileSync(path.join(repoRoot, 'public/data/game/encyclopedia_extra.json'), 'utf-8')
  );
  assert.ok(
    extra.palExtra.ColorfulBird.drops.some((d) => d.itemId === 'Gunpowder2'),
    '炸蛋鸟应掉落真实火药 Gunpowder2 而非废弃占位 Gunpowder'
  );
  assert.equal(
    extra.items.some(
      (it) =>
        String(it.nameZh || '').trim().toLowerCase() === 'zh-hans text' ||
        String(it.nameEn || '').trim().toLowerCase() === 'en text'
    ),
    false,
    'encyclopedia_extra.items 不应残留未本地化占位条目'
  );

  // 2. 自爆陷阱技补全 + 异构格里芬配方与 Stage 5 EN 纠偏
  const trapIds = new Set(TRAP_SKILL_LIST.map((s) => s.id));
  assert.ok(trapIds.has('SelfDestruct') && trapIds.has('SelfDestruct_Bee'));
  assert.ok(SKILL_META_EN.SelfDestruct && SKILL_META_EN.SelfDestruct_Bee);
  const bgPig = TIER3_BUTCHER_PIGS.find((p) => p.speciesId === 'BlackGriffon');
  assert.ok(bgPig?.breedNoteZh.includes('噬魂兽') && bgPig?.breedNoteZh.includes('艾基鲁迦'));
  assert.ok(bgPig?.breedNoteEn.includes('Maraith') && bgPig?.breedNoteEn.includes('Silvegis'));
  assert.ok(GUIDE_STAGE_EN.post_1.actions[1].cue.includes('+50% egg speed'));
  assert.ok(GUIDE_STAGE_EN.post_1.keyPals[1].includes('75% double egg'));

  // 3. 配种求解器 maxGenerations 单调性：145 只无关雄性填充下 2/3/4 代均应稳定找到 2 代桥接路线
  const fillerMales = Array.from({ length: 145 }, (_, i) =>
    makePal({
      instanceId: `FILLER_M_${i}`,
      speciesId: 'SheepBall',
      gender: 'Male',
      passiveIds: ['Legend', 'CraftSpeed_up3'],
    })
  );
  const bridgeOwned = [
    makePal({ instanceId: 'BR_1', speciesId: 'PinkCat', gender: 'Male', passiveIds: ['Legend'] }),
    makePal({ instanceId: 'BR_2', speciesId: 'TentacleTurtle_Ground', gender: 'Female', passiveIds: ['CraftSpeed_up3'] }),
    makePal({ instanceId: 'BR_3', speciesId: 'BluePlatypus_Fire', gender: 'Male', passiveIds: [] }),
    makePal({ instanceId: 'BR_4', speciesId: 'KendoFrog_Dark', gender: 'Female', passiveIds: [] }),
    ...fillerMales,
  ];
  for (const maxGen of [2, 3, 4]) {
    const res = solveBreedingCore({
      targetSpeciesId: 'FoxMage_Dark',
      requiredPassiveIds: ['Legend', 'CraftSpeed_up3'],
      inventoryOnly: true,
      maxGenerations: maxGen,
      prioritizeHighIv: false,
      ownedPals: bridgeOwned,
      speciesList: gameData.species,
      uniqueCombos: gameData.uniqueCombos,
    });
    assert.ok(res.routes.length > 0, `maxGenerations=${maxGen} 不应因 Top-140 截断丢失可行路线`);
    assertRouteLegality(res.routes[0], 'FoxMage_Dark');
  }

  // 4. 据点评分防重复扣分（缺搬运仅扣 -14 不再叠扣 -8；缺发电机不再叠扣发电等级/夜行扣分）
  const noTransAudit = auditBaseCampCore({
    baseCamp: {
      baseCampId: 'R3_NO_TRANS',
      name: 'NoTransport',
      guildId: 'G1',
      level: 20,
      pixelX: 500,
      pixelY: 500,
      gameX: 0,
      gameY: 0,
      workerPalIds: ['M1', 'M2'],
      facilities: [
        { instanceId: 'C1', objectId: 'CopperPit', isBuilt: true },
        { instanceId: 'C2', objectId: 'CopperPit_2', isBuilt: true },
      ],
      storedSchematicItemIds: [],
      palBedCount: 4,
      hotSpringCount: 1,
      foodBoxCount: 1,
    },
    candidatePals: [
      makePal({ instanceId: 'M1', speciesId: 'IceSeal_Ground', level: 50 }),
      makePal({ instanceId: 'M2', speciesId: 'IceSeal_Ground', level: 50 }),
    ],
    lockedOtherBasePalIds: [],
    gameData,
    focus: 'balanced',
  });
  const transportDeductions = noTransAudit.scoreBreakdown.filter(
    (d) => d.category === 'logistics' || d.reasonZh.includes('搬运')
  );
  assert.equal(transportDeductions.length, 1, `缺少搬运只应扣一次分，实际=${JSON.stringify(transportDeductions)}`);

  const noGenAudit = auditBaseCampCore({
    baseCamp: {
      baseCampId: 'R3_NO_GEN',
      name: 'NoGenerator',
      guildId: 'G1',
      level: 20,
      pixelX: 500,
      pixelY: 500,
      gameX: 0,
      gameY: 0,
      workerPalIds: ['E1'],
      facilities: [{ instanceId: 'O1', objectId: 'OilPump', isBuilt: true }],
      storedSchematicItemIds: [],
      palBedCount: 2,
      hotSpringCount: 1,
      foodBoxCount: 1,
    },
    candidatePals: [makePal({ instanceId: 'E1', speciesId: 'FlyingManta_Thunder', level: 50 })],
    lockedOtherBasePalIds: [],
    gameData,
    focus: 'nocturnal_24h',
  });
  const elecWorkforceDup = noGenAudit.scoreBreakdown.filter(
    (d) => d.category === 'workforce' && d.reasonZh.includes('发电')
  );
  assert.equal(elecWorkforceDup.length, 0, `缺发电机扣 -15 后不应在通用工种里重复扣发电分: ${JSON.stringify(elecWorkforceDup)}`);

  // 5. 单导入无公会玩家联机 Fail-Closed + 全服库存 unscoped 聚合
  const coopSave = {
    schemaVersion: 2,
    worldMeta: {
      worldName: 'CoopR3',
      inGameDay: 10,
      hostPlayerLevel: 50,
      compression: 'PlM1_Oodle',
      uncompressedBytes: 1024,
      parseDurationMs: 5,
      loadedParts: { hasLevelSav: true, hasPlayerSav: true, hasGlobalPalStorage: false, hasWorldOptionSav: false },
    },
    guilds: [
      { guildId: 'GUILD_OTHER', guildName: 'Other', adminPlayerUid: 'P_OTHER', memberPlayerUids: ['P_OTHER'], baseCampIds: ['CAMP_OTHER'], guildChestItemCounts: { Cake: 20 } },
    ],
    players: [
      {
        playerUid: 'P_SOLO',
        nickname: 'Unguilded',
        level: 40,
        technologyPoints: 0,
        ancientTechnologyPoints: 0,
        unlockedRecipes: [],
        relicPossessNum: 0,
        obtainedRelicGuids: [],
        unlockedFastTravelGuids: [],
        obtainedNoteIds: [],
        defeatedBossIds: [],
        questProgress: {},
        palCaptureCounts: {},
        ownedSchematicItemIds: [],
        inventoryItemCounts: { Cake: 3 },
      },
    ],
    defaultPlayerUid: 'P_SOLO',
    pals: [],
    baseCamps: [
      {
        baseCampId: 'CAMP_OTHER',
        guildId: 'GUILD_OTHER',
        name: 'OtherBase',
        level: 10,
        pixelX: 500,
        pixelY: 500,
        gameX: 0,
        gameY: 0,
        workerPalIds: [],
        facilities: [],
        storedSchematicItemIds: [],
        storedItemCounts: { Cake: 7 },
        palBedCount: 1,
        hotSpringCount: 1,
        foodBoxCount: 1,
      },
    ],
    health: { dynamicDroppedItemCount: 0, totalCharacterCount: 1, orphanPalCount: 0, mapObjectCount: 0, alerts: [] },
    warnings: [],
  };
  const scopedUnguilded = scopeSaveForPlayer(coopSave, 'P_SOLO', true);
  assert.equal(scopedUnguilded.baseCamps.length, 0, '单导入无公会玩家不得看见他人工会据点');
  const serverWideInv = buildInventoryCountsMap(coopSave, coopSave.players[0], undefined, { unscoped: true });
  assert.equal(serverWideInv.getCount('Cake'), 30, '全服视角应合并玩家背包 + 公会箱 + 据点箱');

  // 6. ForestBoss/受虐狂排除、普通佐伊低 IV 门槛与纯打工宠团本扣分
  const zoeBoss = ENDGAME_BOSS_CATALOG.find((b) => b.id === 'tower_hard_zoe');
  const zoeIv25 = makePal({
    instanceId: 'ZOE_IV25',
    speciesId: 'Anubis',
    level: 40,
    condensationStar: 1,
    ivs: { hp: 25, shot: 25, melee: 25, defense: 25 },
    passiveIds: ['Legend', 'PAL_ALLAttack_up3'],
  });
  const zoeNormalReport = auditEndgameBoss(zoeBoss, 'normal', [zoeIv25], gameData);
  const zoeCarrySlot = zoeNormalReport.comps
    .flatMap((c) => c.slots)
    .find((s) => s.matchedPal?.instanceId === 'ZOE_IV25' && s.slot.role === 'dps_pal');
  if (zoeCarrySlot) {
    assert.equal(zoeCarrySlot.ready, true, '平均 IV 25 超过普通佐伊 minDpsIv(20) 时不应被硬编码 40 误拒');
  }

  const raidRyu = gameData.supremeBosses.find((b) => b.id === 'Raid_BlazamutRyu_Ultra');
  if (raidRyu) {
    const pureWorkerAnubis = makePal({
      instanceId: 'WORK_ANU',
      speciesId: 'Anubis',
      level: 80,
      condensationStar: 4,
      ivs: { hp: 85, shot: 85, melee: 85, defense: 85 },
      passiveIds: ['WorldTree_CraftSpeed', 'CraftSpeed_up3', 'PAL_CorporateSlave', 'WorldTree_Sanity'],
    });
    const supRes = auditSupremeBossReadiness(raidRyu, [pureWorkerAnubis], gameData);
    assert.equal(supRes.readyCount, 0, '纯打工配装不得被 auditSupremeBossReadiness 误判为团本达标战力');
    assert.ok(supRes.candidates[0].gaps.some((g) => g.includes('打工配装')));
  }

  // 7. 海报评分过滤负面/人伤/玩家移速词条 + 随身队伍按 boxSlot 排序
  const passiveMap = new Map(gameData.passives.map((p) => [p.id, p]));
  const spMap = buildSpeciesLookup(gameData.species);
  const plainAnubis = makePal({ instanceId: 'P_PLAIN', speciesId: 'Anubis', passiveIds: [] });
  const noukinAnubis = makePal({ instanceId: 'P_NOUKIN', speciesId: 'Anubis', passiveIds: ['Noukin'] });
  assert.ok(
    scorePalForWork(noukinAnubis, passiveMap, spMap.get('Anubis')) <=
      scorePalForWork(plainAnubis, passiveMap, spMap.get('Anubis')),
    '脑筋(-50% 工速)不应增加打工评分'
  );
  const plainLamb = makePal({ instanceId: 'L_PLAIN', speciesId: 'SheepBall', passiveIds: [] });
  const forestLamb = makePal({ instanceId: 'L_FOREST', speciesId: 'SheepBall', passiveIds: ['ForestBoss'] });
  assert.ok(
    scorePalForCombat(forestLamb, passiveMap, spMap.get('SheepBall')) <=
      scorePalForCombat(plainLamb, passiveMap, spMap.get('SheepBall')),
    'ForestBoss(-999% 对帕鲁伤害)不应增加战斗评分'
  );
  const moonPlayerSpeed = makePal({ instanceId: 'M_SPD', speciesId: 'MoonQueen', passiveIds: ['GYM_MoonQueen_otomo'] });
  assert.equal(scorePalForMount(moonPlayerSpeed, passiveMap), -999, '仅加玩家移速的词条不应入选坐骑王');

  const unorderedParty = [
    makePal({ instanceId: 'SLOT5', speciesId: 'SharkKid', location: { kind: 'party', boxSlot: 5 } }),
    makePal({ instanceId: 'SLOT1', speciesId: 'CatVampire', location: { kind: 'party', boxSlot: 1 } }),
    makePal({ instanceId: 'SLOT3', speciesId: 'Anubis', location: { kind: 'party', boxSlot: 3 } }),
  ];
  const orderedParty = selectPartyOrFallback(unorderedParty, passiveMap, spMap);
  assert.deepEqual(orderedParty.pals.map((p) => p.instanceId), ['SLOT1', 'SLOT3', 'SLOT5']);

  // 8. 搜索数字约束（保留 v1.2.0 中文模式下搜 SAN/HP/IV/DPS 能力）、导航校验与全局箱去重
  assert.equal(matchesLocalizedSearch('印花枪2', { zh: ['印花枪1'] }, 'zh'), false);
  assert.equal(matchesLocalizedSearch('印花枪2', { zh: ['印花枪2'] }, 'zh'), true);
  assert.equal(matchesLocalizedSearch('SAN', { zh: ['SAN 值下降减缓'] }, 'zh'), true);
  assert.equal(isAppNavSnapshot({ __palpagosNav: 1, idx: Number.NaN, tab: 'overview' }), false);
  assert.equal(isAppNavSnapshot({ __palpagosNav: 1, idx: -1, tab: 'overview' }), false);
  assert.equal(parseNavHash('#codex/items?item=a?b').overlay?.kind, 'item');
  assert.equal(
    isSameNavTarget(
      { tab: 'breeding', subTab: 'breeding', breedingPresetSpeciesId: 'Anubis', breedingPresetPassives: ['Legend'] },
      { tab: 'breeding', subTab: 'breeding', breedingPresetSpeciesId: 'Anubis', breedingPresetPassives: ['CraftSpeed_up3'] }
    ),
    false
  );

  const demoSave = JSON.parse(
    fs.readFileSync(path.join(repoRoot, 'public/data/game/demo_save.json'), 'utf-8')
  );
  const dedupedDemo = dedupeSavePalsByInstance(demoSave.pals);
  assert.equal(demoSave.pals.length, 326);
  assert.equal(dedupedDemo.length, 319, 'demo_save 含 7 组全局箱重复 instanceId，去重后应为 319');
  assert.equal(dedupedDemo.filter((p) => p.condensationStar >= 4).length, 83);
});

test('远征帕鲁排除：排除远征中亲代后求解器只选用闲置帕鲁，且 worker-client 与视图完整透传 isOnExpedition', () => {
  const expeditionPal = makePal({
    instanceId: 'EXP_ANUBIS_M',
    speciesId: 'Anubis',
    gender: 'Male',
    passiveIds: ['CraftSpeed_up3', 'CraftSpeed_up2'],
    isOnExpedition: true,
    location: { kind: 'palbox', boxPage: 1, boxSlot: 1 },
  });
  const idleMale = makePal({
    instanceId: 'IDLE_ANUBIS_M',
    speciesId: 'Anubis',
    gender: 'Male',
    passiveIds: ['CraftSpeed_up3'],
    isOnExpedition: false,
    location: { kind: 'palbox', boxPage: 1, boxSlot: 2 },
  });
  const idleFemale = makePal({
    instanceId: 'IDLE_ANUBIS_F',
    speciesId: 'Anubis',
    gender: 'Female',
    passiveIds: ['CraftSpeed_up2'],
    isOnExpedition: false,
    location: { kind: 'palbox', boxPage: 1, boxSlot: 3 },
  });

  const allPals = [expeditionPal, idleMale, idleFemale];
  const filteredPool = allPals.filter((p) => !p.isOnExpedition);

  const excludedRes = solveBreedingCore({
    targetSpeciesId: 'Anubis',
    requiredPassiveIds: ['CraftSpeed_up3', 'CraftSpeed_up2'],
    inventoryOnly: true,
    maxGenerations: 2,
    prioritizeHighIv: false,
    ownedPals: filteredPool,
    speciesList: gameData.species,
    uniqueCombos: gameData.uniqueCombos,
  });
  assert.ok(excludedRes.routes.length > 0, '排除远征中帕鲁后仍应利用其余闲置亲代算出路线');
  const usedIds = excludedRes.routes[0].nodes
    .map((n) => n.sourcePal?.instanceId)
    .filter(Boolean);
  assert.ok(!usedIds.includes('EXP_ANUBIS_M'), '排除远征开关开启时绝不可选中远征中帕鲁作为亲代');
  assert.ok(usedIds.includes('IDLE_ANUBIS_M') && usedIds.includes('IDLE_ANUBIS_F'));

  const workerClientSrc = fs.readFileSync(
    path.join(repoRoot, 'src/services/breeding-worker-client.ts'),
    'utf-8'
  );
  assert.ok(
    workerClientSrc.includes('isOnExpedition: p.isOnExpedition'),
    'breeding-worker-client stripReactivity 必须保留 isOnExpedition 字段'
  );

  const breedingViewSrc = fs.readFileSync(
    path.join(repoRoot, 'src/views/BreedingLabView.vue'),
    'utf-8'
  );
  assert.ok(breedingViewSrc.includes('const excludeExpedition = ref(true);'));
  assert.ok(breedingViewSrc.includes('排除远征'));
});

test('1.1 百科掉落与解体防误导：15 项官方禁解体标记、旺财 9 档野生等级表与全物种零错位校验', () => {
  const extra = JSON.parse(
    fs.readFileSync(path.join(repoRoot, 'public/data/game/encyclopedia_extra.json'), 'utf-8')
  );
  const itemIds = new Set(extra.items.map((it) => it.id));
  const banned = new Set(extra.exceptMeatCutItemIds ?? []);

  assert.equal(banned.size, 15, 'BP_PalGameSetting.ExceptMeatCutItemList 应精确包含 15 种官方禁解体物品');
  assert.ok(banned.has('DogCoin'), '汪汪币必须在官方禁解体清单中');
  assert.ok(banned.has('PalAwakening_Material_Dark') && banned.has('WorldTreeRelic_05'));

  const mimic = extra.palExtra.MimicDog;
  assert.ok(!mimic.specialDrops || mimic.specialDrops.length === 0, '旺财不得再把 9 档野生等级误标成 19 条 [头目] 追加掉落');
  assert.equal(mimic.levelTiers?.length, 9, '旺财应完整保留 Lv.1–9 至 Lv.80 共 9 档野生掉落');
  assert.equal(mimic.drops.find((d) => d.itemId === 'DogCoin')?.noButcher, true, '旺财汪汪币必须标记 noButcher=true');
  assert.equal(mimic.drops.find((d) => d.itemId === 'Money')?.noButcher, undefined, '旺财金币允许解体掉落');
  assert.equal(mimic.levelTiers[0].drops.find((d) => d.itemId === 'ExpBoost_04')?.rate, 20);
  assert.equal(mimic.levelTiers[1].drops.find((d) => d.itemId === 'ExpBoost_04')?.rate, 30);
  const lv80Dog = mimic.levelTiers[8].drops.find((d) => d.itemId === 'DogCoin');
  assert.deepEqual([lv80Dog?.minQty, lv80Dog?.maxQty, lv80Dog?.noButcher], [170, 250, true]);

  // 全物种所有掉落 itemId 大小写精准命中物品表，且禁解体物品 100% 带 noButcher 标记
  for (const [sid, info] of Object.entries(extra.palExtra)) {
    const allEntries = [
      ...(info.drops ?? []),
      ...(info.specialDrops ?? []),
      ...((info.levelTiers ?? []).flatMap((t) => t.drops)),
    ];
    for (const d of allEntries) {
      assert.ok(itemIds.has(d.itemId), `${sid} 掉落物品 ${d.itemId} 未精准命中 encyclopedia_extra.items`);
      if (banned.has(d.itemId)) {
        assert.equal(d.noButcher, true, `${sid} 的官方禁解体掉落 ${d.itemId} 缺少 noButcher=true`);
      }
      assert.ok(d.rate > 0 && d.rate <= 100, `${sid} 掉落 ${d.itemId} 掉率越界: ${d.rate}`);
    }
  }
});
