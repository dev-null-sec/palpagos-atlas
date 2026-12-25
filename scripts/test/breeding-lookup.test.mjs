import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createBreedingIndex,
  findAllOffspringForParent,
  findAllParentPairsForTarget,
  findShortestBreedingChains,
  parseZukanSortKey,
  predictBreedingChild,
} from '../../src/utils/breeding-lookup.ts';
import { BREEDING_PRESETS } from '../../src/data/breeding-presets.ts';
import { DROP_BOOST_STRIP, FARMING_UTILITY_PALS, TEAM_PRESETS } from '../../src/data/team-presets.ts';
import { ACTIVE_SKILL_META, TRAP_SKILL_LIST } from '../../src/data/skill-meta.ts';
import {
  FRUIT_ORCHARD_HIGHLIGHTS,
  WORK_BOOK_ACQUISITION_CHANNELS,
  getActiveSkillAcquisition,
  getPassiveAcquisition,
} from '../../src/data/acquisition-meta.ts';
import { CAKE_TYPES_1_1, STAGE_PLANS, WORK_BOOK_CHANNEL_ICONS } from '../../src/data/strategy-guide.ts';
import {
  BUTCHER_PARENT_PASSIVES,
  TIER1_INFINITE_STATIONS,
  TIER2_RANCH_ESSENTIALS,
  TIER3_BUTCHER_PIGS,
  TIER4_SCARCE_BOTTLENECKS,
} from '../../src/data/resource-guide.ts';
import { ENDGAME_BOSS_CATALOG } from '../../src/data/endgame-bosses.ts';
import { auditEndgameBoss } from '../../src/utils/endgame-audit.ts';
import { auditSupremeBossReadiness } from '../../src/utils/supreme-audit.ts';
import { ELEMENT_META, WORK_META } from '../../src/utils/work-icons.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const gameData = JSON.parse(
  fs.readFileSync(path.join(repoRoot, 'public/data/game/game_data.json'), 'utf-8')
);
const index = createBreedingIndex(gameData.species, gameData.uniqueCombos);

test('parseZukanSortKey: 正确排序带 B 亚种后缀的图鉴编号', () => {
  assert.ok(parseZukanSortKey('1') < parseZukanSortKey('5'));
  assert.ok(parseZukanSortKey('5') < parseZukanSortKey('5B'));
  assert.ok(parseZukanSortKey('5B') < parseZukanSortKey('6'));
  assert.ok(parseZukanSortKey('100') < parseZukanSortKey('101'));
});

test('predictBreedingChild & findAllParentPairsForTarget: 特殊固定配方与全量双亲不截断', () => {
  // 佩克龙 + 伏特喵 -> 波鲁杰克斯（固定配方）
  const uniq = predictBreedingChild('LazyDragon', 'ElecCat', index);
  assert.ok(uniq.child);
  assert.equal(uniq.isUnique, true);

  // 阿努比斯（常规强宠）应有远超 40 组可行双亲（不再静默截断前 40 条）
  const anubisPairs = findAllParentPairsForTarget('Anubis', index, {
    Penking: 2,
    Bushi: 1,
  });
  assert.ok(anubisPairs.length > 60, `阿努比斯全量可行双亲应 > 60，实际=${anubisPairs.length}`);

  // 空涡龙（传说同种限定）应仅允许同种自交（或极少固定配方）
  const jetPairs = findAllParentPairsForTarget('JetDragon', index, { JetDragon: 2 });
  assert.ok(jetPairs.length >= 1);
  assert.ok(jetPairs.some((p) => p.a.id === 'JetDragon' && p.b.id === 'JetDragon'));

  // 四方 1.1 校准回归：UE5 CombiDuplicatePriority 等距平局裁决（较大值胜出）与特殊亚种隔离
  assert.equal(predictBreedingChild('SheepBall', 'PinkCat', index).child?.id, 'DreamDemon', '棉悠悠 + 捣蛋猫应按官方 CombiDuplicatePriority 产出寐魔');
  assert.equal(predictBreedingChild('SheepBall', 'ChickenPal', index).child?.id, 'Ganesha', '棉悠悠 + 皮皮鸡应产出壶小象');
  assert.equal(predictBreedingChild('SheepBall', 'KendoFrog', index).child?.id, 'SweetsSheep', '棉悠悠 + 武道蛙不应误出特殊限定亚种秋叶猿，应产出棉花糖');
  assert.equal(predictBreedingChild('ChickenPal_Gold', 'ChickenPal_Gold', index).child?.id, 'ChickenPal', '黄金皮皮鸡同种自交应产出普通皮皮鸡');
  assert.equal(predictBreedingChild('PlantSlime_Flower', 'PlantSlime_Flower', index).child?.id, 'PlantSlime', '花朵叶泥泥同种自交应产出普通叶泥泥');
  assert.equal(predictBreedingChild('KingWhale', 'KingWhale', index).child?.id, 'DomeArmorDragon', '双奥沧鲸不可配种自交，实机产出盾甲龙');
  assert.equal(predictBreedingChild('WorldTreeDragon', 'WorldTreeDragon', index).child?.id, 'DomeArmorDragon', '双枯星龙不可配种自交，实机产出盾甲龙');
  assert.equal(findAllParentPairsForTarget('WorldTreeDragon', index, {}).length, 0, '枯星龙不可通过任何配种公式孵化');
  assert.equal(findAllParentPairsForTarget('KingWhale', index, {}).length, 0, '奥沧鲸不可通过任何配种公式孵化');

  // 性别限定双分支：暗巫猫 × 火绒狐（♂暗巫猫+♀火绒狐 -> 幽巫狐；♀暗巫猫+♂火绒狐 -> 炽巫猫）
  const catFox = predictBreedingChild('CatMage', 'FoxMage', index);
  assert.equal(catFox.isUnique, true);
  assert.equal(catFox.genderSpecificOutcomes?.length, 2, '暗巫猫×火绒狐应同时返回性别限定双分支');
  const catFoxChildren = new Set(catFox.genderSpecificOutcomes.map((g) => g.child.id));
  assert.ok(catFoxChildren.has('FoxMage_Dark') && catFoxChildren.has('CatMage_Fire'));
  const foxDarkParents = findAllParentPairsForTarget('FoxMage_Dark', index, {});
  const foxDarkCatFoxRows = foxDarkParents.filter(
    (p) => (p.a.id === 'CatMage' && p.b.id === 'FoxMage') || (p.a.id === 'FoxMage' && p.b.id === 'CatMage')
  );
  assert.equal(foxDarkCatFoxRows.length, 1, '幽巫狐反向配方中 暗巫猫×火绒狐 不得出现重复无性别行');
  assert.ok(foxDarkCatFoxRows[0].isUnique && foxDarkCatFoxRows[0].parentAGender && foxDarkCatFoxRows[0].parentBGender);
  const catFireParents = findAllParentPairsForTarget('CatMage_Fire', index, {});
  assert.ok(catFireParents.some((p) => p.isUnique && p.a.id === 'CatMage' && p.b.id === 'FoxMage'));

  // 大小写不敏感库存统计（如 BluePlatypus 命中图鉴键 Blueplatypus）
  const ciPairs = findAllParentPairsForTarget('Blueplatypus', index, { BluePlatypus: 2 });
  const selfDuck = ciPairs.find((p) => p.a.id === 'Blueplatypus' && p.b.id === 'Blueplatypus');
  assert.ok(selfDuck && selfDuck.ownedA === 2 && selfDuck.ownedPairScore === 2, 'ownedCounts 查表应大小写不敏感');

  // 同种自交必须至少持有 2 只才算双亲齐全（ownedPairScore=2）；仅 1 只时应为 1，不得虚报双亲齐全
  const singleAnubisPairs = findAllParentPairsForTarget('Anubis', index, { Anubis: 1 });
  const selfAnubis1 = singleAnubisPairs.find((p) => p.a.id === 'Anubis' && p.b.id === 'Anubis');
  assert.ok(selfAnubis1, '应包含阿努比斯同种自交配方');
  assert.equal(selfAnubis1.ownedPairScore, 1, '仅持有 1 只阿努比斯时同种自交 ownedPairScore 应为 1');
  const doubleAnubisPairs = findAllParentPairsForTarget('Anubis', index, { Anubis: 2 });
  const selfAnubis2 = doubleAnubisPairs.find((p) => p.a.id === 'Anubis' && p.b.id === 'Anubis');
  assert.equal(selfAnubis2?.ownedPairScore, 2, '持有 2 只阿努比斯时同种自交 ownedPairScore 应为 2');

  // 帕鲁手术台 1.1 芯片归属回归（含 8 枚补齐芯片与游泳健将/悠然泳姿纠偏）
  assert.equal(getPassiveAcquisition({ id: 'SwimSpeed_up_1', tier: 'white' }).channel, 'surgery_default');
  assert.equal(getPassiveAcquisition({ id: 'SwimSpeed_up_2', tier: 'gold' }).channel, 'surgery_arena');
  assert.equal(getPassiveAcquisition({ id: 'SalePrice_Up_1', tier: 'gold' }).channel, 'surgery_arena');
  assert.equal(getPassiveAcquisition({ id: 'SalePrice_Up_2', tier: 'gold' }).channel, 'surgery_default');
  assert.equal(getPassiveAcquisition({ id: 'TrainerATK_UP_1', tier: 'gold' }).channel, 'surgery_bounty');
  assert.equal(getPassiveAcquisition({ id: 'ReloadSpeedUp_Passive', tier: 'gold' }).channel, 'surgery_arena');

  // 校准后的实机性别比抽检（三方一致）
  const spById = new Map(gameData.species.map((s) => [s.id, s]));
  assert.equal(spById.get('SoldierBee')?.maleProbability, 10);
  assert.equal(spById.get('LilyQueen')?.maleProbability, 30);
  assert.equal(spById.get('HerculesBeetle')?.maleProbability, 85);
  assert.equal(spById.get('WingGolem_Fire')?.maleProbability, 70);
  assert.equal(spById.get('LittleBriarRose')?.nameZh, '荆棘魔仙');
});

test('findAllOffspringForParent: 单亲推演覆盖多物种与库存标注', () => {
  const rows = findAllOffspringForParent('Anubis', index, { SheepBall: 3 });
  assert.ok(rows.length > 200, `单亲推演应覆盖全部可配搭档，实际=${rows.length}`);
  const sheepRow = rows.find((r) => r.partner.id === 'SheepBall');
  assert.ok(sheepRow);
  assert.equal(sheepRow.partnerOwnedCount, 3);
  assert.ok(sheepRow.child);
});

test('findShortestBreedingChains: BFS 1~3 步快速找到 A -> B 最短跨代传词条路径', () => {
  const t0 = Date.now();
  const chains = findShortestBreedingChains('JetDragon', 'Anubis', index, {
    SheepBall: 4,
    Penking: 2,
    Bushi: 1,
  });
  const elapsed = Date.now() - t0;
  assert.ok(chains.length > 0, '空涡龙应可在 1~3 步内桥接到阿努比斯');
  assert.ok(chains[0].totalSteps <= 2, `空涡龙 -> 阿努比斯最短步数应 <= 2，实际=${chains[0].totalSteps}`);
  assert.equal(chains[0].steps[0].parentA.id, 'JetDragon');
  assert.equal(chains[0].steps[chains[0].steps.length - 1].child.id, 'Anubis');
  assert.ok(elapsed < 500, `BFS 耗时应 < 500ms，实际=${elapsed}ms`);
});

test('BREEDING_PRESETS: 所有毕业预设物种与词条均为 game_data.json 原版真实 ID（杜绝 MOD 误报）', () => {
  const speciesIds = new Set(gameData.species.map((s) => s.id));
  const passiveIds = new Set(gameData.passives.map((p) => p.id));
  assert.ok(BREEDING_PRESETS.length >= 12, `预设数量应 >= 12，实际=${BREEDING_PRESETS.length}`);

  const seenPresetIds = new Set();
  for (const preset of BREEDING_PRESETS) {
    assert.ok(!seenPresetIds.has(preset.id), `重复预设 ID: ${preset.id}`);
    seenPresetIds.add(preset.id);
    assert.ok(speciesIds.has(preset.speciesId), `预设 ${preset.id} 物种 ID 不存在于原版库: ${preset.speciesId}`);
    assert.ok(preset.passiveIds.length >= 1 && preset.passiveIds.length <= 4, `预设 ${preset.id} 词条数应为 1..4`);
    assert.equal(new Set(preset.passiveIds).size, preset.passiveIds.length, `预设 ${preset.id} 存在重复词条`);
    for (const pid of preset.passiveIds) {
      assert.ok(passiveIds.has(pid), `预设 ${preset.id} 词条 ID 不存在于原版库（会误判 MOD）: ${pid}`);
    }
  }
});

test('ELEMENT_META & WORK_META: 9 属性图标与 13 工种图标严格匹配实机贴图序号（防冰暗/搬运制药等错位）', () => {
  // 像素核验：s_05 为暗紫漩涡（暗），s_08 为青蓝雪花（冰）
  assert.equal(ELEMENT_META.Normal.icon, './icons/elements/T_Icon_element_s_00.webp');
  assert.equal(ELEMENT_META.Fire.icon, './icons/elements/T_Icon_element_s_01.webp');
  assert.equal(ELEMENT_META.Water.icon, './icons/elements/T_Icon_element_s_02.webp');
  assert.equal(ELEMENT_META.Electricity.icon, './icons/elements/T_Icon_element_s_03.webp');
  assert.equal(ELEMENT_META.Leaf.icon, './icons/elements/T_Icon_element_s_04.webp');
  assert.equal(ELEMENT_META.Dark.icon, './icons/elements/T_Icon_element_s_05.webp');
  assert.equal(ELEMENT_META.Dragon.icon, './icons/elements/T_Icon_element_s_06.webp');
  assert.equal(ELEMENT_META.Earth.icon, './icons/elements/T_Icon_element_s_07.webp');
  assert.equal(ELEMENT_META.Ice.icon, './icons/elements/T_Icon_element_s_08.webp');

  // 像素核验：08=药水瓶(制药), 09=油桶(采油), 10=雪花(冷却), 11=纸箱(搬运), 12=栅栏(牧场)
  assert.equal(WORK_META.ProductMedicine.icon, './icons/ui/T_icon_palwork_08.webp');
  assert.equal(WORK_META.OilExtraction.icon, './icons/ui/T_icon_palwork_09.webp');
  assert.equal(WORK_META.Cool.icon, './icons/ui/T_icon_palwork_10.webp');
  assert.equal(WORK_META.Transport.icon, './icons/ui/T_icon_palwork_11.webp');
  assert.equal(WORK_META.MonsterFarm.icon, './icons/ui/T_icon_palwork_12.webp');
});

test('TEAM_PRESETS: 所有 5 帕毕业配队的物种、词条、主动技与异种约束均与 game_data.json 严格一致', () => {
  const speciesIds = new Set(gameData.species.map((s) => s.id));
  const passiveIds = new Set(gameData.passives.map((p) => p.id));
  const activeSkillIds = new Set(gameData.activeSkills.map((a) => a.id));
  assert.ok(TEAM_PRESETS.length >= 6, `配队预设数量应 >= 6，实际=${TEAM_PRESETS.length}`);
  assert.ok(TEAM_PRESETS.some((t) => t.id === 'pal_wing_golem_fire'), '应包含丹烽铁血火队');
  assert.ok(
    TEAM_PRESETS.some(
      (t) =>
        t.track === 'human' &&
        t.members.some((m) => m.speciesId === 'MonochromeQueen') &&
        t.members.some((m) => m.speciesId === 'SharkKid') &&
        t.members.some((m) => m.speciesId === 'SharkKid_Fire')
    ),
    '人形帕鲁队应包含 墨罗娜 + 蓝小鲨 + 红小鲨 独立物种叠伤核心'
  );

  const palOnlyDpsPassives = new Set(['WorldTree_ATK', 'WorldTree_ATK_DEF', 'PAL_ALLAttack_up3', 'Noukin']);
  const playerOnlyDpsPassives = new Set(['TrainerATK_UP_1', 'ReloadSpeedUp_Passive']);
  const seenIds = new Set();
  for (const team of TEAM_PRESETS) {
    assert.ok(!seenIds.has(team.id), `重复配队 ID: ${team.id}`);
    seenIds.add(team.id);
    assert.equal(team.members.length, 5, `配队 ${team.id} 必须恰有 5 个槽位`);
    if (team.requireUniqueSpecies) {
      const uniq = new Set(team.members.map((m) => m.speciesId));
      assert.equal(uniq.size, 5, `异种约束配队 ${team.id} 存在重复物种`);
    }
    for (const m of team.members) {
      assert.ok(speciesIds.has(m.speciesId), `配队 ${team.id} 物种不存在: ${m.speciesId}`);
      assert.ok(m.passiveIds.length >= 1 && m.passiveIds.length <= 4, `配队 ${team.id}/${m.speciesId} 词条数越界`);
      assert.equal(new Set(m.passiveIds).size, m.passiveIds.length, `配队 ${team.id}/${m.speciesId} 词条重复`);
      for (const pid of m.passiveIds) {
        assert.ok(passiveIds.has(pid), `配队 ${team.id}/${m.speciesId} 词条不存在: ${pid}`);
        if (team.track === 'human') {
          assert.ok(!palOnlyDpsPassives.has(pid), `人形帕鲁队 ${team.id}/${m.speciesId} 不应混入纯帕鲁输出词条 ${pid}`);
        }
        if (team.track === 'pal') {
          assert.ok(!playerOnlyDpsPassives.has(pid), `帕鲁体系队 ${team.id}/${m.speciesId} 不应混入玩家输出词条 ${pid}`);
        }
      }
      if (team.track === 'pal') {
        assert.notEqual(m.speciesId, 'MonochromeQueen', `帕鲁体系队 ${team.id} 不应混入玩家增伤拐墨罗娜`);
      }
      assert.ok(m.activeSkillIds.length >= 1 && m.activeSkillIds.length <= 3, `配队 ${team.id}/${m.speciesId} 主动技数量越界`);
      for (const sk of m.activeSkillIds) {
        assert.ok(activeSkillIds.has(sk), `配队 ${team.id}/${m.speciesId} 主动技不存在: ${sk}`);
      }
      if (m.flexOptions) {
        assert.ok(m.flexOptions.length >= 2, `灵活位 ${team.id}/${m.speciesId} 至少应有 2 个替补选项`);
        for (const opt of m.flexOptions) {
          assert.ok(speciesIds.has(opt.speciesId), `灵活位 ${team.id} 替补物种不存在: ${opt.speciesId}`);
          assert.ok(opt.activeSkillIds.length >= 1 && opt.activeSkillIds.length <= 3, `灵活位 ${team.id}/${opt.speciesId} 主动技数量越界`);
          for (const sk of opt.activeSkillIds) {
            assert.ok(activeSkillIds.has(sk), `灵活位 ${team.id}/${opt.speciesId} 主动技不存在: ${sk}`);
          }
          for (const pid of opt.passiveIds ?? []) {
            assert.ok(passiveIds.has(pid), `灵活位 ${team.id}/${opt.speciesId} 词条不存在: ${pid}`);
            if (team.track === 'human') {
              assert.ok(!palOnlyDpsPassives.has(pid), `人形帕鲁灵活位 ${team.id}/${opt.speciesId} 不应混入纯帕鲁输出词条 ${pid}`);
            }
            if (team.track === 'pal') {
              assert.ok(!playerOnlyDpsPassives.has(pid), `帕鲁体系灵活位 ${team.id}/${opt.speciesId} 不应混入玩家输出词条 ${pid}`);
            }
          }
        }
      }
    }
  }
  // 配种预设不再收录无需洗 4 词条的爆率/探索/减重杂宠（猫蝠怪/捣蛋猫/寒霜兽/叶泥泥/旺财）
  const forbiddenBreedingUtility = new Set(['CatBat', 'PinkCat', 'VolcanicMonster_Ice', 'PlantSlime', 'MimicDog']);
  for (const preset of BREEDING_PRESETS) {
    assert.ok(!forbiddenBreedingUtility.has(preset.speciesId), `配种预设不应诱导玩家给工具宠洗 4 词条: ${preset.speciesId}`);
  }
  assert.ok(FARMING_UTILITY_PALS.length >= 8, `独立刷材工具表应 >= 8 项，实际=${FARMING_UTILITY_PALS.length}`);
  for (const util of FARMING_UTILITY_PALS) {
    assert.ok(speciesIds.has(util.speciesId), `刷材工具物种不存在: ${util.speciesId}`);
  }
  assert.ok(
    DROP_BOOST_STRIP.length === 9 &&
      DROP_BOOST_STRIP.filter((d) => d.isDoubleStack).length === 3,
    '同系双叠/属性掉落速查条应完整覆盖 9 属性且含 3 组异种双叠'
  );
  for (const entry of DROP_BOOST_STRIP) {
    for (const sid of entry.speciesIds) {
      assert.ok(speciesIds.has(sid), `掉落速查物种不存在: ${sid}`);
    }
  }
  assert.equal(TEAM_PRESETS.length, 10, '配队页应纯净保留 10 套 1.1 战斗体系（2 人形 + 7 帕鲁 + 1【霸】保命随身队）');
  assert.ok(
    TEAM_PRESETS.every((t) => t.track === 'human' || t.track === 'pal' || t.track === 'arena_survive'),
    '配队页不应混入非战斗体系的凑数伪队伍'
  );

  // 校验配种加速/双蛋/蛋糕三巨头必备帕鲁均已覆盖
  for (const mustBreedHelper of ['NaughtyCat', 'Plesiosaur', 'ThunderFluffyBird', 'SakuraSaurus_Water', 'Cowpal', 'ChickenPal', 'SoldierBee']) {
    assert.ok(
      BREEDING_PRESETS.some((p) => p.speciesId === mustBreedHelper),
      `配种预设应涵盖必备配种加速/双蛋/牧场帕鲁: ${mustBreedHelper}`
    );
  }
  // 校验攻略页世界树前后 6 阶段、必打 Boss、推荐帕鲁与全部真游戏图标路径均真实存在
  assert.equal(STAGE_PLANS.filter((s) => s.era === 'pre_world_tree').length, 4, '世界树前应包含 4 个闯关阶段');
  assert.equal(STAGE_PLANS.filter((s) => s.era === 'post_world_tree').length, 2, '世界树后应包含 2 个终局阶段');
  assert.equal(CAKE_TYPES_1_1.length, 5, '应完整列出 1.0/1.1 五种配种蛋糕');
  const assertPublicIconExists = (iconPath, ctxLabel) => {
    const rel = String(iconPath || '').replace(/^\.\//, '');
    const full = path.join(repoRoot, 'public', rel);
    assert.ok(fs.existsSync(full), `图标文件缺失 [${ctxLabel}]: ${iconPath} -> ${full}`);
  };
  for (const ck of CAKE_TYPES_1_1) {
    assertPublicIconExists(ck.iconPath, `蛋糕:${ck.nameZh}`);
  }
  for (const [idx, ic] of WORK_BOOK_CHANNEL_ICONS.entries()) {
    assertPublicIconExists(ic, `技能书渠道图标#${idx}`);
  }
  const presetIdSet = new Set(BREEDING_PRESETS.map((p) => p.id));
  for (const st of STAGE_PLANS) {
    assert.ok(st.actions.length >= 3 && st.bosses.length >= 1, `阶段 ${st.id} 应含行动步骤与必打 Boss`);
    for (const act of st.actions) {
      assertPublicIconExists(act.iconPath, `阶段:${st.id}/步骤:${act.stepNo}`);
    }
    for (const boss of st.bosses) {
      assert.ok(speciesIds.has(boss.bossSpeciesId), `Boss 头像物种不存在: ${boss.bossSpeciesId}`);
      assert.ok(boss.gearItems.length >= 2, `Boss ${boss.id} 应配置至少 2 个真实图标装备芯片`);
      for (const g of boss.gearItems) {
        assertPublicIconExists(g.iconPath, `Boss:${boss.id}/装备:${g.labelZh}`);
      }
      assert.ok(boss.recommendedPals.length >= 3, `Boss ${boss.id} 应推荐至少 3 只主力帕鲁`);
      for (const rp of boss.recommendedPals) {
        assert.ok(speciesIds.has(rp.speciesId), `Boss ${boss.id} 推荐帕鲁不存在: ${rp.speciesId}`);
        if (boss.bossSpeciesId === 'KingWhale') {
          assert.notEqual(
            rp.speciesId,
            'ThunderDragonMan',
            `奥沧鲸海上空中战绝不应把波鲁杰克斯排进前排主力 (${boss.id})`
          );
        }
      }
    }
    for (const kp of st.keyPals) {
      assert.ok(speciesIds.has(kp.speciesId), `阶段 ${st.id} 推荐帕鲁不存在: ${kp.speciesId}`);
      if (kp.presetId) {
        assert.ok(presetIdSet.has(kp.presetId), `阶段 ${st.id} 关联预设不存在: ${kp.presetId}`);
      }
    }
  }
  // 校验攻略页关联的 auditBossId / auditTierKey 均指向真实终局 Boss 梯度
  const endgameMap = new Map(ENDGAME_BOSS_CATALOG.map((b) => [b.id, b]));
  for (const st of STAGE_PLANS) {
    for (const boss of st.bosses) {
      if (boss.auditBossId) {
        const eb = endgameMap.get(boss.auditBossId);
        assert.ok(eb, `攻略 Boss ${boss.id} 指向未知 auditBossId: ${boss.auditBossId}`);
        if (boss.auditTierKey) {
          assert.ok(
            eb.tiers.some((t) => t.key === boss.auditTierKey),
            `攻略 Boss ${boss.id} 指向未知 tierKey: ${boss.auditTierKey}`
          );
        }
      }
    }
  }

  // 校验三大战场终局 Boss 梯度目录（高难塔主 8 + 石板团本 4×2 档 + 世界树与【霸】2 位多档）
  assert.equal(ENDGAME_BOSS_CATALOG.filter((b) => b.category === 'tower_hard').length, 8, '应完整覆盖 8 位高难塔主');
  assert.equal(ENDGAME_BOSS_CATALOG.filter((b) => b.category === 'raid_slab').length, 4, '应覆盖 4 大原生石板团本');
  assert.equal(ENDGAME_BOSS_CATALOG.filter((b) => b.category === 'world_endgame').length, 2, '应覆盖奥沧鲸与枯星龙终局多档');

  const wtd = endgameMap.get('endgame_world_tree_dragon');
  assert.deepEqual(
    wtd?.tiers.map((t) => `${t.key}:${t.bossLevel}`),
    ['normal:80', 'hard:100', 'supreme:120'],
    '枯星龙应严格区分普通(Lv.80)、高难(Lv.100)与【霸】(Lv.120)三档'
  );
  const whale = endgameMap.get('endgame_king_whale');
  assert.deepEqual(
    whale?.tiers.map((t) => `${t.key}:${t.bossLevel}`),
    ['normal:70', 'supreme:80'],
    '奥沧鲸应严格区分普通(Lv.70)与【霸】(Lv.80)两档'
  );

  for (const eb of ENDGAME_BOSS_CATALOG) {
    assert.ok(speciesIds.has(eb.bossSpeciesId), `终局 Boss 头像物种不存在: ${eb.bossSpeciesId}`);
    for (const t of eb.tiers) {
      for (const comp of t.recommendedComps ?? []) {
        assert.equal(comp.slots.length, 5, `体系 ${comp.id} 应为完整 5 帕`);
        for (const sl of comp.slots) {
          assert.ok(speciesIds.has(sl.speciesId), `体系 ${comp.id} 槽位物种不存在: ${sl.speciesId}`);
          if (eb.id === 'endgame_king_whale') {
            assert.notEqual(sl.speciesId, 'ThunderDragonMan', `奥沧鲸海空战体系不应推荐波鲁杰克斯 (${comp.id})`);
          }
          for (const alt of sl.altSpeciesIds ?? []) {
            assert.ok(speciesIds.has(alt), `体系 ${comp.id} 替补物种不存在: ${alt}`);
          }
          for (const pid of sl.recommendedPassives) {
            assert.ok(passiveIds.has(pid), `体系 ${comp.id} 推荐词条不存在: ${pid}`);
          }
        }
      }
      for (const rec of t.recommendedArmySpecies ?? []) {
        assert.ok(speciesIds.has(rec.speciesId), `团本 ${eb.id} 推荐军团物种不存在: ${rec.speciesId}`);
      }
    }
  }

  // 校验分角色体系化备战引擎：人形拐看 4★+玩家增益词条（不误判属性），且 Lv.65 仓库打【霸】枯星龙不会被误报就绪
  const perfectMonochrome = {
    instanceId: 'MQ_1',
    speciesId: 'MonochromeQueen',
    level: 80,
    gender: 'Female',
    condensationStar: 4,
    awakeningTier: 0,
    isMutated: false,
    isLucky: false,
    isBoss: false,
    ivs: { hp: 60, shot: 60, melee: 60, defense: 60 },
    equippedActiveSkills: ['HolyBlast'],
    passiveIds: ['TrainerATK_UP_1', 'TrainerDEF_UP_1', 'ReloadSpeedUp_Passive', 'MutationPal_Mutant'],
    location: { kind: 'party' },
  };
  const whaleReport = auditEndgameBoss(whale, 'normal', [perfectMonochrome], gameData);
  assert.equal(whaleReport.mode, 'party');
  const mqSlot = whaleReport.comps[0].slots[0];
  assert.equal(mqSlot.ready, true, '4★满玩家光环词条的墨罗娜在人形拐位应直接达标，不应误判缺克制属性');
  assert.equal(mqSlot.gaps.length, 0);

  const lv65Orserk = {
    ...perfectMonochrome,
    instanceId: 'OR_65',
    speciesId: 'ThunderDragonMan',
    level: 65,
    passiveIds: ['PAL_ALLAttack_up3'],
  };
  const hardDragonReport = auditEndgameBoss(wtd, 'hard', [lv65Orserk], gameData);
  assert.equal(hardDragonReport.mode, 'party');
  assert.equal(hardDragonReport.verdictLevel, 'far', 'Lv.65 半成品面对 Lv.100 高难枯星龙应诚实判定为差距较大');

  const supremeDragonReport = auditEndgameBoss(wtd, 'supreme', [lv65Orserk], gameData);
  assert.equal(supremeDragonReport.mode, 'dual_arena', '【霸】枯星龙应为竞技场终端 15 帕 + 随身 5 帕双轨审计');
  assert.equal(supremeDragonReport.verdictLevel, 'far', 'Lv.65 半成品面对 Lv.120 【霸】枯星龙应诚实判定为差距较大');

  const ultraXeno = endgameMap.get('raid_xenolord');
  const raidArmyReport = auditEndgameBoss(ultraXeno, 'ultra', [lv65Orserk], gameData);
  assert.equal(raidArmyReport.mode, 'raid_army');
  assert.equal(raidArmyReport.verdictLevel, 'far', '单只 Lv.65 打 91.5% 减伤【极】杰诺多兰应判定尚未组建军团');

  // 校验 game_data.json 中奥沧鲸与枯星龙 1.0/1.1 实机属性准确
  const kingWhaleBoss = gameData.supremeBosses.find((b) => b.id === 'Supreme_KingWhale');
  assert.deepEqual(kingWhaleBoss?.bossElements, ['Water'], '奥沧鲸实机应为纯水属性');
  assert.deepEqual(kingWhaleBoss?.counterElements, ['Electricity'], '奥沧鲸实机应仅弱雷属性');
  const worldTreeBoss = gameData.supremeBosses.find((b) => b.id === 'Supreme_WorldTreeDragon');
  assert.deepEqual(worldTreeBoss?.bossElements, [], '枯星龙实机应为无元素（Typeless）');
  assert.deepEqual(worldTreeBoss?.counterElements, [], '枯星龙实机无元素属性弱点');
  for (const row of FRUIT_ORCHARD_HIGHLIGHTS) {
    for (const t of row.targets) {
      assert.ok(activeSkillIds.has(t.skillId), `农园突变目标技能不存在: ${t.skillId}`);
    }
  }
  assert.equal(WORK_BOOK_ACQUISITION_CHANNELS.length, 5);
  assert.equal(getPassiveAcquisition({ id: 'CraftSpeed_up2', tier: 'gold' }).surgeryDirect, true);
  assert.equal(getPassiveAcquisition({ id: 'WorldTree_ATK', tier: 'rainbow' }).channel, 'world_tree_implant');
  assert.equal(getPassiveAcquisition({ id: 'MutationPal_Immortal', tier: 'rainbow' }).channel, 'mutation_egg');
  assert.equal(
    getActiveSkillAcquisition({ id: 'HolyBlast', element: 'Normal', hasSkillFruit: true, isUnique: false, power: 700 }).sourceKind,
    'orchard_mutation'
  );

  // 校验「霸」与团本备战审计：剔除打工虹词、识别果实克制、扣分预警陷阱技、团本展示 Top 15
  const supremeWhale = gameData.supremeBosses.find((b) => b.id === 'Supreme_KingWhale');
  const raidBellanoir = gameData.supremeBosses.find((b) => b.id === 'Raid_BellanoirLibero_Ultra');
  assert.ok(supremeWhale && raidBellanoir);
  const workRainbowPal = {
    instanceId: 'W1',
    speciesId: 'ThunderDragonMan',
    level: 80,
    gender: 'Male',
    condensationStar: 4,
    awakeningTier: 1,
    isMutated: false,
    isLucky: false,
    isBoss: false,
    ivs: { hp: 90, shot: 90, melee: 90, defense: 90 },
    equippedActiveSkills: ['SelfExplosion', 'HyperBeam'],
    passiveIds: ['WorldTree_CraftSpeed', 'CraftSpeed_up3', 'WorldTree_MoveSpeed'],
    location: { kind: 'palbox', boxPage: 1, boxSlot: 1 },
  };
  const auditRes = auditSupremeBossReadiness(supremeWhale, [workRainbowPal], gameData);
  assert.equal(auditRes.encounterMode, 'party');
  assert.ok(auditRes.candidates[0].gaps.some((g) => g.includes('缺少战斗词条')), '不应把打工/移速虹词误判为战斗词条');
  assert.ok(auditRes.candidates[0].gaps.some((g) => g.includes('含陷阱技')), '应对超自爆/帕鲁光束给出陷阱技预警');
  assert.equal(auditRes.candidates[0].trapSkillIds?.length, 2);

  const armyPals = Array.from({ length: 18 }, (_, i) => ({
    ...workRainbowPal,
    instanceId: `ARMY_${i}`,
    speciesId: 'KingBahamut_Dragon',
    equippedActiveSkills: ['FlameFunnel', 'HolyBlast'],
    passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'EternalFlame'],
  }));
  const raidAudit = auditSupremeBossReadiness(raidBellanoir, armyPals, gameData);
  assert.equal(raidAudit.encounterMode, 'raid_army');
  assert.equal(raidAudit.candidates.length, 15, '石板团本应体检 Top 15 军团而非截断为 5 只');

  // 严格锁定技能果实与陷阱技能防回归
  const trapIds = new Set(TRAP_SKILL_LIST.map((s) => s.id));
  for (const meta of ACTIVE_SKILL_META) {
    assert.ok(activeSkillIds.has(meta.id), `SKILL_META 技能 ID 不存在: ${meta.id}`);
  }
  for (const team of TEAM_PRESETS) {
    for (const m of team.members) {
      for (const sk of m.activeSkillIds) {
        assert.ok(!trapIds.has(sk), `配队 ${team.id}/${m.speciesId} 不应推荐陷阱技能: ${sk}`);
      }
      for (const opt of m.flexOptions ?? []) {
        for (const sk of opt.activeSkillIds) {
          assert.ok(!trapIds.has(sk), `灵活位 ${team.id}/${opt.speciesId} 不应推荐陷阱技能: ${sk}`);
        }
      }
    }
  }
});

test('PalAvatar & filters: 移除头像角标与 OR 任一满足切换', () => {
  const palAvatarSrc = fs.readFileSync(path.join(repoRoot, 'src/components/PalAvatar.vue'), 'utf-8');
  assert.ok(!palAvatarSrc.includes('wb-avatar-el-cluster'), 'PalAvatar 不应再渲染属性角标');
  assert.ok(palAvatarSrc.includes('showElement: false'), 'PalAvatar 默认不应显示角标');
  const styleSrc = fs.readFileSync(path.join(repoRoot, 'src/style.css'), 'utf-8');
  assert.ok(!styleSrc.includes('.wb-avatar-el-cluster'), 'style.css 不应残留旧角标样式');
  assert.ok(!styleSrc.includes('.wb-match-mode-mini'), 'style.css 不应残留旧同时/任一切换样式');
});

test('Phase 1: encyclopedia_extra.json、资源规划肉猪指南与捕食者/通缉犯标点全量一致性校验', () => {
  const extra = JSON.parse(
    fs.readFileSync(path.join(repoRoot, 'public/data/game/encyclopedia_extra.json'), 'utf-8')
  );
  const speciesIds = new Set(gameData.species.map((s) => s.id));
  const passiveIds = new Set(gameData.passives.map((p) => p.id));
  const itemMap = new Map(extra.items.map((it) => [it.id, it]));

  // 1. 290 帕鲁扩展信息 + 30 牧场帕鲁 + 关键 1.1 掉落校验
  assert.equal(Object.keys(extra.palExtra).length, gameData.species.length);
  const ranchSpeciesCount = Object.values(extra.palExtra).filter((e) => (e.ranchDrops?.length ?? 0) > 0).length;
  assert.ok(ranchSpeciesCount >= 30, `牧场产出帕鲁应 >= 30，实际=${ranchSpeciesCount}`);
  assert.ok(extra.palExtra.DomeArmorDragon.drops.some((d) => d.itemId === 'Thermal_Core' && d.rate === 100));
  assert.ok(extra.palExtra.DomeArmorDragon.drops.some((d) => d.itemId === 'PalUpgradeStone4' && d.rate === 100));
  assert.ok(extra.palExtra.Mothman.drops.some((d) => d.itemId === 'AncientParts2' && d.rate === 100));
  assert.ok(extra.palExtra.PoseidonOrca.drops.some((d) => d.itemId === 'StainlessSteel' && d.minQty === 10));
  assert.ok(extra.palExtra.MimicDog.drops.some((d) => d.itemId === 'DogCoin' && d.rate === 100));
  assert.ok(extra.palExtra.JetDragon.rideSprintSpeed >= 3000, '空涡龙骑乘冲刺速应 >= 3000');

  // 2. 物品配方与料理增益校验
  assert.ok(extra.items.length >= 1000, `物品图鉴条数应 >= 1000，实际=${extra.items.length}`);
  const salad = itemMap.get('Salad');
  assert.ok(salad && salad.nutrition > 0 && salad.buffEffects?.some((e) => e.type === 'WorkSpeed'));
  assert.ok(salad.recipes && salad.recipes.length >= 1);

  // 3. resource-guide.ts 引用完整性校验
  for (const pid of BUTCHER_PARENT_PASSIVES) {
    assert.ok(passiveIds.has(pid), `肉猪标准亲代词条不存在: ${pid}`);
  }
  for (const st of TIER1_INFINITE_STATIONS) {
    assert.ok(fs.existsSync(path.join(repoRoot, 'public', st.iconPath.replace(/^\.\//, ''))), `缺失设施图标: ${st.iconPath}`);
    if (st.outputItemId) assert.ok(itemMap.has(st.outputItemId), `矿场产出物品不存在: ${st.outputItemId}`);
  }
  for (const r of TIER2_RANCH_ESSENTIALS) {
    assert.ok(speciesIds.has(r.speciesId), `牧场物种不存在: ${r.speciesId}`);
    assert.ok(itemMap.has(r.itemId), `牧场物品不存在: ${r.itemId}`);
  }
  for (const pig of TIER3_BUTCHER_PIGS) {
    assert.ok(speciesIds.has(pig.speciesId), `肉猪物种不存在: ${pig.speciesId}`);
    if (pig.altSpeciesId) assert.ok(speciesIds.has(pig.altSpeciesId), `肉猪备选物种不存在: ${pig.altSpeciesId}`);
    for (const pid of pig.recommendedPassives) assert.ok(passiveIds.has(pid), `肉猪推荐词条不存在: ${pid}`);
    for (const d of pig.drops) assert.ok(itemMap.has(d.itemId), `肉猪掉落物品不存在: ${d.itemId}`);
  }
  for (const sc of TIER4_SCARCE_BOTTLENECKS) {
    assert.ok(fs.existsSync(path.join(repoRoot, 'public', sc.iconPath.replace(/^\.\//, ''))), `缺失瓶颈图标: ${sc.iconPath}`);
    if (sc.itemId) assert.ok(itemMap.has(sc.itemId), `瓶颈物品不存在: ${sc.itemId}`);
  }

  // 4. 地图捕食者 (29) + 通缉犯 (33) 标点校验
  const predators = gameData.markers.filter((m) => m.type === 'predator_boss');
  const bounties = gameData.markers.filter((m) => m.type === 'bounty_target');
  assert.equal(predators.length, 29, `捕食者标点应为 29，实际=${predators.length}`);
  assert.equal(bounties.length, 33, `通缉犯标点应为 33，实际=${bounties.length}`);
  for (const p of predators) {
    assert.ok(speciesIds.has(p.speciesId), `捕食者物种不存在: ${p.speciesId}`);
  }
});

test('Round 2 regressions: 任务链、枯星龙无元素、设施requiredWork、全局箱去重与物品快查增益键完备', () => {
  const gameData = JSON.parse(
    fs.readFileSync(path.join(repoRoot, 'public/data/game/game_data.json'), 'utf8')
  );
  const extra = JSON.parse(
    fs.readFileSync(path.join(repoRoot, 'public/data/game/encyclopedia_extra.json'), 'utf8')
  );

  // 1. 佐伊任务链不再包含 1.1 不存在的 Sub_TowerBossRejoin_Awaken_GrassBoss，且其余任务链 hintEn 无复制错位
  const zoeChain = gameData.questChains.find((q) => q.id === 'Sub_TowerBossAwaken_GrassBoss');
  assert.ok(zoeChain);
  assert.equal(zoeChain.steps.length, 2);
  assert.ok(!zoeChain.steps.some((s) => s.stepId === 'Sub_TowerBossRejoin_Awaken_GrassBoss'));
  for (const qc of gameData.questChains.slice(1)) {
    for (const st of qc.steps) {
      assert.notEqual(st.hintEn, 'Legacy cleared save activates directly', `${qc.id}/${st.stepId} hintEn 未纠偏`);
    }
  }

  // 2. 枯星龙无元素/无弱点，且 auditSupremeBossReadiness 面对空 counterElements 不输出空白推荐文案
  const wtdSpecies = gameData.species.find((s) => s.id === 'WorldTreeDragon');
  assert.deepEqual(wtdSpecies?.elements, []);
  const wtdSupreme = gameData.supremeBosses.find((b) => b.id === 'Supreme_WorldTreeDragon');
  assert.ok(wtdSupreme);
  const wtdAudit = auditSupremeBossReadiness(
    wtdSupreme,
    [
      {
        instanceId: 'PAL_WTD_TEST',
        speciesId: 'LegendDeer',
        level: 80,
        gender: 'Female',
        location: { kind: 'party' },
        condensationStar: 4,
        awakeningTier: 1,
        ivs: { hp: 100, shot: 100, melee: 100, defense: 100 },
        passiveIds: ['Legend', 'PAL_ALLAttack_up3'],
        equippedActiveSkills: ['HolyBlast'],
      },
    ],
    gameData
  );
  assert.ok(wtdAudit.candidates[0].passedChecks.some((c) => c.includes('无属性弱点')));
  assert.ok(!wtdAudit.candidates[0].gaps.some((g) => g.includes('推荐  ')));

  // 3. 药品柜/蓄电器/垂钓池 requiredWork 准确性
  const facMap = new Map(gameData.facilities.map((f) => [f.id, f]));
  assert.equal(facMap.get('PalMedicineBox')?.requiredWork, null);
  assert.equal(facMap.get('EnergyStorage_Electric')?.requiredWork, null);
  assert.equal(facMap.get('FishingPond1')?.requiredWork, 'Handcraft');
  assert.equal(facMap.get('FishingPond2')?.requiredWork, 'Handcraft');

  // 4. 跨世界全局箱重复 instanceId 在团本与「霸」审计中去重并优先保留本体
  const dupBasePal = {
    instanceId: 'DUP_PAL_001',
    speciesId: 'SnowTigerBeastMan',
    level: 80,
    gender: 'Male',
    location: { kind: 'palbox' },
    condensationStar: 4,
    awakeningTier: 1,
    ivs: { hp: 100, shot: 100, melee: 100, defense: 100 },
    passiveIds: ['Legend', 'PAL_ALLAttack_up3'],
    equippedActiveSkills: ['IceAge'],
  };
  const dupGlobalCopy = { ...dupBasePal, location: { kind: 'global_storage' } };
  const ultraXeno = ENDGAME_BOSS_CATALOG.find((b) => b.id === 'raid_xenolord');
  const raidDupReport = auditEndgameBoss(ultraXeno, 'ultra', [dupGlobalCopy, dupBasePal], gameData);
  assert.equal(raidDupReport.roster.length, 1);
  assert.equal(raidDupReport.roster[0].pal.location.kind, 'palbox');

  const whaleSupreme = gameData.supremeBosses.find((b) => b.id === 'Supreme_KingWhale');
  const supremeDupReport = auditSupremeBossReadiness(whaleSupreme, [dupGlobalCopy, dupBasePal], gameData);
  assert.equal(supremeDupReport.candidates.length, 1);
  assert.equal(supremeDupReport.candidates[0].pal.location.kind, 'palbox');

  // 5. ItemQuickPreviewModal.vue 增益字典覆盖 encyclopedia_extra.json 全部实际 buffEffects[].type
  const modalSrc = fs.readFileSync(
    path.join(repoRoot, 'src/components/ItemQuickPreviewModal.vue'),
    'utf8'
  );
  const buffTypes = new Set();
  for (const it of extra.items) {
    for (const b of it.buffEffects ?? []) {
      if (b.type) buffTypes.add(b.type);
    }
  }
  for (const t of buffTypes) {
    assert.ok(modalSrc.includes(`${t}:`), `ItemQuickPreviewModal.vue 缺少增益类型本地化键: ${t}`);
  }
});
