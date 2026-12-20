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
import { TEAM_PRESETS } from '../../src/data/team-presets.ts';
import { ACTIVE_SKILL_META, TRAP_SKILL_LIST } from '../../src/data/skill-meta.ts';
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
  const farmTeam = TEAM_PRESETS.find((t) => t.id === 'explore_world_tree_farm');
  assert.ok(farmTeam, '应包含世界树爆率队');
  assert.ok(
    !farmTeam.members.some((m) => m.speciesId === 'FlowerPrince' || m.speciesId === 'Mothman'),
    '世界树爆率队不应塞入环境免疫宠浪费掉落格子'
  );
  assert.ok(
    farmTeam.members.some((m) => m.speciesId === 'CatMage') &&
      farmTeam.members.some((m) => m.speciesId === 'Manticore_Dark'),
    '世界树爆率队应包含无属性掉落双叠核心（暗巫猫 + 狱阎王）'
  );
  assert.ok(
    farmTeam.members.some((m) => m.passiveIds.some((pid) => pid.startsWith('WorldTree_'))),
    '世界树爆率队应携带至少 1 个世界树词条以防树/矿接近消失'
  );
  assert.ok(
    farmTeam.members.filter((m) => (m.flexOptions?.length ?? 0) >= 2).length === 5,
    '世界树爆率队应 5 槽全为灵活增爆位避免锁死'
  );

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
