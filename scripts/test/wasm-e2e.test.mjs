import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  mergeSaveBundles,
  normalizeParsedContract,
  parseSaveBundleWithWasmModule,
} from '../../src/services/wasm-save-parser.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const gameData = JSON.parse(
  fs.readFileSync(path.join(repoRoot, 'public/data/game/game_data.json'), 'utf-8')
);

test('normalizeParsedContract: 物种大小写归一化与空玩家占位防视图崩溃', () => {
  const sample = {
    schemaVersion: 2,
    worldMeta: {
      worldName: 'OnlyGlobal',
      inGameDay: 0,
      hostPlayerLevel: 65,
      compression: 'PlM1_Oodle',
      uncompressedBytes: 1000,
      parseDurationMs: 12,
      loadedParts: {
        hasLevelSav: false,
        hasPlayerSav: false,
        hasGlobalPalStorage: true,
        hasWorldOptionSav: false,
      },
    },
    guilds: [],
    players: [],
    defaultPlayerUid: '',
    pals: [
      {
        instanceId: 'P1',
        speciesId: 'BluePlatypus',
        level: 40,
        gender: 'Male',
        condensationStar: 0,
        awakeningTier: 0,
        isMutated: false,
        isLucky: false,
        isBoss: false,
        ivs: { hp: 50, shot: 50, melee: 0, defense: 50 },
        equippedActiveSkills: [],
        passiveIds: [],
        location: { kind: 'global_storage', boxPage: 1, boxSlot: 1 },
      },
      {
        instanceId: 'P2',
        speciesId: 'SnowTigerBeastman',
        level: 60,
        gender: 'Female',
        condensationStar: 2,
        awakeningTier: 0,
        isMutated: false,
        isLucky: false,
        isBoss: false,
        ivs: { hp: 80, shot: 80, melee: 0, defense: 80 },
        equippedActiveSkills: [],
        passiveIds: [],
        location: { kind: 'global_storage', boxPage: 1, boxSlot: 2 },
      },
    ],
    baseCamps: [],
    health: {
      dynamicDroppedItemCount: 0,
      totalCharacterCount: 2,
      orphanPalCount: 0,
      mapObjectCount: 0,
      alerts: [],
    },
    warnings: [],
  };

  const normalized = normalizeParsedContract(sample, gameData.species);
  assert.equal(normalized.pals[0].speciesId, 'Blueplatypus');
  assert.equal(normalized.pals[1].speciesId, 'SnowTigerBeastMan');
  assert.equal(normalized.players.length, 1, '空玩家列表应补兜底占位避免视图空指针');
  assert.ok(normalized.defaultPlayerUid.length > 0);
});

test('mergeSaveBundles: 增量补拖保留已载入主档，切换新世界自动清理旧世界残余文件', () => {
  const worldALevel = new Uint8Array([1]);
  const worldAMeta = new Uint8Array([2]);
  const worldAPlayer = new Uint8Array([3]);
  const globalPal = new Uint8Array([9]);

  // 1) 先拖 Level.sav，再补拖 Players + GlobalPalStorage -> 增量合并
  const step1 = mergeSaveBundles(
    { playerSavs: [] },
    { levelSav: worldALevel, levelMetaSav: worldAMeta, playerSavs: [] }
  );
  const step2 = mergeSaveBundles(step1, {
    globalPalStorageSav: globalPal,
    playerSavs: [{ fileName: '00000000000000000000000000000001.sav', bytes: worldAPlayer }],
  });
  assert.equal(step2.levelSav, worldALevel);
  assert.equal(step2.levelMetaSav, worldAMeta);
  assert.equal(step2.globalPalStorageSav, globalPal);
  assert.equal(step2.playerSavs.length, 1);

  // 2) 直接拖入新世界 B 的 Level.sav + Players/B -> 自动清空世界 A 的 Meta/Players，但保留账号级 GlobalPalStorage
  const worldBLevel = new Uint8Array([11]);
  const worldBPlayer = new Uint8Array([12]);
  const step3 = mergeSaveBundles(step2, {
    levelSav: worldBLevel,
    playerSavs: [{ fileName: '00000000000000000000000000000002.sav', bytes: worldBPlayer }],
  });
  assert.equal(step3.levelSav, worldBLevel);
  assert.equal(step3.levelMetaSav, undefined, '切新世界应清空旧世界的 LevelMeta.sav');
  assert.equal(step3.playerSavs.length, 1, '切新世界应清空旧世界的 Players/*.sav');
  assert.equal(step3.playerSavs[0].fileName, '00000000000000000000000000000002.sav');
  assert.equal(step3.globalPalStorageSav, globalPal, '账号级 GlobalPalStorage.sav 应保留');
});

test('V8 真实 WebAssembly 端到端解码测试（public/wasm + PALPAGOS_SAMPLES_DIR 均就绪时运行）', async () => {
  const wasmJsPath = path.join(repoRoot, 'public/wasm/pal_save_wasm.js');
  const wasmBgPath = path.join(repoRoot, 'public/wasm/pal_save_wasm_bg.wasm');
  const samplesDir = process.env.PALPAGOS_SAMPLES_DIR;
  if (!samplesDir || !fs.existsSync(wasmJsPath) || !fs.existsSync(wasmBgPath)) {
    return;
  }

  const wasmMod = await import(pathToFileURL(wasmJsPath).href);
  const wasmBytes = fs.readFileSync(wasmBgPath);
  await wasmMod.default({ module_or_path: wasmBytes });

  const speciesIdSet = new Set(gameData.species.map((s) => s.id));

  // 1) 老版 PlZ_0x32 4 件套
  const legDir = path.join(samplesDir, 'sav_plz_legacy');
  const legContract = await parseSaveBundleWithWasmModule(
    wasmMod,
    {
      levelSav: new Uint8Array(fs.readFileSync(path.join(legDir, 'Level.sav'))),
      levelMetaSav: new Uint8Array(fs.readFileSync(path.join(legDir, 'LevelMeta.sav'))),
      worldOptionSav: new Uint8Array(fs.readFileSync(path.join(legDir, 'WorldOption.sav'))),
      playerSavs: [
        {
          fileName: '00000000000000000000000000000001.sav',
          bytes: new Uint8Array(
            fs.readFileSync(path.join(legDir, 'Players/00000000000000000000000000000001.sav'))
          ),
        },
      ],
    },
    gameData.species
  );
  assert.equal(legContract.worldMeta.compression, 'PlZ_0x32');
  assert.equal(legContract.pals.length, 63);
  assert.equal(legContract.baseCamps.length, 1);
  assert.equal(legContract.health.orphanPalCount, 0);
  console.log(
    `  [WASM-V8 LEGACY] world=${legContract.worldMeta.worldName}, pals=${legContract.pals.length}, elapsed=${legContract.worldMeta.parseDurationMs}ms`
  );

  // 2) 新版 2026 PlM1_Oodle 5 件套（含 Oodle Kraken 27.8MB 解压 + 增量重复解析不清空缓冲区校验）
  const s26Dir = path.join(samplesDir, 'sav_plm1_2026');
  const sharedLevel = new Uint8Array(fs.readFileSync(path.join(s26Dir, 'Level.sav')));

  // 先仅拖 Level.sav
  const step1 = await parseSaveBundleWithWasmModule(
    wasmMod,
    { levelSav: sharedLevel, playerSavs: [] },
    gameData.species
  );
  assert.equal(step1.worldMeta.loadedParts.hasLevelSav, true);
  assert.equal(step1.worldMeta.loadedParts.hasPlayerSav, false);
  assert.equal(step1.pals.length, 319);

  // 再补拖其余 4 件套（复用同一 sharedLevel Uint8Array，验证未被 detach）
  const step2 = await parseSaveBundleWithWasmModule(
    wasmMod,
    {
      levelSav: sharedLevel,
      levelMetaSav: new Uint8Array(fs.readFileSync(path.join(s26Dir, 'LevelMeta.sav'))),
      worldOptionSav: new Uint8Array(fs.readFileSync(path.join(s26Dir, 'WorldOption.sav'))),
      globalPalStorageSav: new Uint8Array(fs.readFileSync(path.join(s26Dir, 'GlobalPalStorage.sav'))),
      playerSavs: [
        {
          fileName: '00000000000000000000000000000001.sav',
          bytes: new Uint8Array(
            fs.readFileSync(path.join(s26Dir, 'Players/00000000000000000000000000000001.sav'))
          ),
        },
      ],
    },
    gameData.species
  );
  assert.equal(step2.worldMeta.compression, 'PlM1_Oodle');
  assert.equal(step2.worldMeta.loadedParts.hasPlayerSav, true);
  assert.equal(step2.worldMeta.loadedParts.hasGlobalPalStorage, true);
  assert.equal(step2.pals.length, 326);
  assert.equal(step2.baseCamps.length, 3);
  assert.equal(step2.guilds[0].guildName, '无名公会');
  assert.equal(step2.health.orphanPalCount, 0);

  // 验证物种大小写归一化后 100% 匹配之前差大小写的 5 个物种
  const normalizedHits = step2.pals.filter((p) => speciesIdSet.has(p.speciesId)).length;
  assert.ok(normalizedHits >= 320, `归一化后匹配图鉴帕鲁数应 >= 320，实际=${normalizedHits}`);

  // 验证 PR #1 合入的新字段通过 WASM JSON 契约完整透传到前端（工作适应性书本加点、坐标与翠叶鼠）
  const bookBoosted = step2.pals.filter(
    (p) => p.workSuitabilityBonus && Object.keys(p.workSuitabilityBonus).length > 0
  ).length;
  assert.ok(bookBoosted >= 1, `2026 真档应检出工作适应性书本加点帕鲁，实际=${bookBoosted}`);
  for (const camp of step2.baseCamps) {
    assert.ok(
      Number.isFinite(camp.gameX) && Number.isFinite(camp.gameY),
      `据点游戏坐标应为有限数值: ${JSON.stringify(camp)}`
    );
  }
  console.log(
    `  [WASM-V8 2026 PlM1] world=${step2.worldMeta.worldName}, pals=${step2.pals.length} (matched=${normalizedHits}, bookBoosted=${bookBoosted}), elapsed=${step2.worldMeta.parseDurationMs}ms`
  );
});
