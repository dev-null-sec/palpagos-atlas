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
import { auditBaseCampCore, buildSpeciesLookup } from '../../src/workers/base-audit.core.ts';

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
    isMutated: false,
    isLucky: false,
    isBoss: false,
    ivs: overrides.ivs ?? { hp: 70, shot: 70, melee: 70, defense: 70 },
    equippedActiveSkills: [],
    passiveIds: overrides.passiveIds ?? [],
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
    const expected = resolveChildSpeciesWithCombo(spA, spB, regularPool, uniqueLookup);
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
