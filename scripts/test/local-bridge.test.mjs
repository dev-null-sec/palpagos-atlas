import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  fetchBridgeRemoteManifest,
  fetchBridgeSave,
  fetchBridgeSaveRoot,
  fetchBridgeUpdateStatus,
  listBridgeWorlds,
  LocalBridgeWatcher,
  pickBridgeSaveRoot,
  probeLocalBridge,
  setBridgeSaveRoot,
  triggerBridgeOnlineUpdate,
} from '../../src/services/local-bridge-client.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');
const gameData = JSON.parse(
  fs.readFileSync(path.join(repoRoot, 'public/data/game/game_data.json'), 'utf-8')
);

function makeSampleContract(worldName, speciesId) {
  return {
    schemaVersion: 2,
    worldMeta: {
      worldName,
      inGameDay: 12,
      hostPlayerLevel: 60,
      compression: 'PlM1_Oodle',
      uncompressedBytes: 2048,
      parseDurationMs: 15,
      loadedParts: {
        hasLevelSav: true,
        hasPlayerSav: true,
        hasGlobalPalStorage: false,
        hasWorldOptionSav: true,
      },
    },
    guilds: [],
    players: [],
    defaultPlayerUid: '',
    pals: [
      {
        instanceId: 'PAL-1',
        speciesId,
        level: 50,
        gender: 'Female',
        condensationStar: 1,
        awakeningTier: 0,
        isMutated: false,
        isLucky: false,
        isBoss: false,
        ivs: { hp: 70, shot: 70, melee: 0, defense: 70 },
        equippedActiveSkills: [],
        passiveIds: [],
        location: { kind: 'palbox', boxPage: 1, boxSlot: 1 },
      },
    ],
    baseCamps: [],
    health: {
      dynamicDroppedItemCount: 0,
      totalCharacterCount: 1,
      orphanPalCount: 0,
      mapObjectCount: 0,
      alerts: [],
    },
    warnings: [],
  };
}

async function waitForCondition(predicate, timeoutMs = 2000, stepMs = 15) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return true;
    await new Promise((r) => setTimeout(r, stepMs));
  }
  return predicate();
}

test('local-bridge-client: 离线静默探测、ETag 304 与指纹变化热更新回调', async () => {
  // 1) 未监听端口安静返回 null，不抛异常
  const offline = await probeLocalBridge('http://127.0.0.1:1', 300);
  assert.equal(offline, null);

  // 2) 本地 Mock Server 验证健康检查、304、大小写归一化与 Watcher 增量触发
  let currentFp = 'fp_v1';
  let currentWorldName = 'MockWorldV1';
  let saveFetchCount = 0;

  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (url.pathname === '/api/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          ok: true,
          service: 'pal-save-cli',
          version: '1.0.0',
          mode: 'read-only',
          offlineWeb: true,
          supportsSelfUpdate: true,
          supportsSaveRootConfig: true,
          saveRootMounted: true,
          saveRootSource: 'singleplayer',
          saveRootDisplay: 'C:\\Users\\***\\AppData\\Local\\Pal\\Saved\\SaveGames',
          port: 17865,
          pid: 4242,
          updateToken: 'mock-session-token-1234',
          worldCount: 1,
          defaultWorldId: 'w_mock1',
        })
      );
      return;
    }
    if (url.pathname === '/api/update/manifest') {
      const forced = url.searchParams.get('force') === '1';
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          ok: true,
          source: forced ? 'CNB-FORCE' : 'CNB',
          manifest: { version: '1.0.1', forced },
        })
      );
      return;
    }
    if (url.pathname === '/api/update/status') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          stage: 'downloading',
          percent: 48,
          running: true,
          message: '正在从 CNB 国内高速通道下载更新包…',
          source: 'CNB 国内高速通道',
          targetVersion: '1.0.0',
          loadedBytes: 4_800_000,
          totalBytes: 10_000_000,
          error: null,
        })
      );
      return;
    }
    if (url.pathname === '/api/update/apply') {
      if (req.method !== 'POST' || req.headers['x-pal-update-action'] !== 'apply') {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'CSRF_GUARD_REQUIRED', message: 'forbidden' }));
        return;
      }
      if (req.headers['x-pal-update-token'] !== 'mock-session-token-1234') {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'UPDATE_TOKEN_INVALID', message: 'bad token' }));
        return;
      }
      res.writeHead(202, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          ok: true,
          started: true,
          status: {
            stage: 'checking',
            percent: 5,
            running: true,
            message: url.searchParams.get('force') === '1' ? '强制同步检查中…' : '正在检查更新…',
            source: null,
            targetVersion: null,
            loadedBytes: 0,
            totalBytes: 0,
            error: null,
          },
        })
      );
      return;
    }
    if (url.pathname === '/api/save-root' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          ok: true,
          mounted: true,
          displayPath: 'C:\\Users\\***\\AppData\\Local\\Pal\\Saved\\SaveGames',
          source: 'singleplayer',
          worldCount: 1,
          canBrowseFolder: true,
          candidates: [
            {
              id: 'cand_sp',
              source: 'singleplayer',
              displayPath: 'C:\\Users\\***\\AppData\\Local\\Pal\\Saved\\SaveGames',
              worldCount: 1,
              isCurrent: true,
            },
          ],
        })
      );
      return;
    }
    if (url.pathname === '/api/save-root' && req.method === 'POST') {
      if (
        req.headers['x-pal-bridge-action'] !== 'set-save-root' ||
        req.headers['x-pal-update-token'] !== 'mock-session-token-1234'
      ) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'CSRF_GUARD_REQUIRED', message: 'forbidden' }));
        return;
      }
      let rawBody = '';
      req.on('data', (chunk) => {
        rawBody += chunk;
      });
      req.on('end', () => {
        const parsed = JSON.parse(rawBody || '{}');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ok: true,
            applied: true,
            displayPath: parsed.path || 'D:\\PalServer\\Pal\\Saved\\SaveGames\\0',
            source: 'custom',
            worldCount: 1,
            defaultWorldId: 'w_server_1',
            worlds: [],
          })
        );
      });
      return;
    }
    if (url.pathname === '/api/save-root/pick' && req.method === 'POST') {
      if (
        req.headers['x-pal-bridge-action'] !== 'pick-save-root' ||
        req.headers['x-pal-update-token'] !== 'mock-session-token-1234'
      ) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'CSRF_GUARD_REQUIRED', message: 'forbidden' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, cancelled: true, applied: false }));
      return;
    }
    if (url.pathname === '/api/status') {
      if (url.searchParams.get('world') === 'w_deleted_by_tray') {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'WORLD_NOT_FOUND', message: 'world changed' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          worldId: 'w_mock1',
          worldName: currentWorldName,
          fingerprint: currentFp,
          lastModifiedMs: Date.now(),
          cached: true,
          playerCount: 1,
          loadedParts: {
            hasLevelSav: true,
            hasPlayerSav: true,
            hasGlobalPalStorage: false,
            hasWorldOptionSav: true,
          },
        })
      );
      return;
    }
    if (url.pathname === '/api/save') {
      saveFetchCount++;
      if (req.headers['if-none-match'] === `"${currentFp}"`) {
        res.writeHead(304, {
          ETag: `"${currentFp}"`,
          'X-Pal-World-Id': 'w_mock1',
          'X-Pal-Fingerprint': currentFp,
        });
        res.end();
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'application/json',
        ETag: `"${currentFp}"`,
        'X-Pal-World-Id': 'w_mock1',
        'X-Pal-Fingerprint': currentFp,
      });
      res.end(JSON.stringify(makeSampleContract(currentWorldName, 'BluePlatypus')));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const health = await probeLocalBridge(baseUrl);
    assert.ok(health?.ok);
    assert.equal(health.mode, 'read-only');
    assert.equal(health.supportsSelfUpdate, true);
    assert.equal(health.supportsSaveRootConfig, true);
    assert.equal(health.pid, 4242);

    const srInfo = await fetchBridgeSaveRoot(baseUrl);
    assert.equal(srInfo.mounted, true);
    assert.equal(srInfo.canBrowseFolder, true);
    assert.equal(srInfo.candidates.length, 1);

    const srApplied = await setBridgeSaveRoot({
      baseUrl,
      path: 'D:\\PalServer\\Pal\\Saved\\SaveGames\\0',
    });
    assert.equal(srApplied.applied, true);
    assert.equal(srApplied.defaultWorldId, 'w_server_1');

    const srPicked = await pickBridgeSaveRoot({ baseUrl });
    assert.equal(srPicked.cancelled, true);

    const updateStatus = await fetchBridgeUpdateStatus(baseUrl);
    assert.equal(updateStatus.stage, 'downloading');
    assert.equal(updateStatus.percent, 48);
    assert.equal(updateStatus.loadedBytes, 4_800_000);

    const manifestCached = await fetchBridgeRemoteManifest(baseUrl, 3000, false);
    assert.equal(manifestCached?.source, 'CNB');
    assert.equal(manifestCached?.manifest?.forced, false);
    const manifestForced = await fetchBridgeRemoteManifest(baseUrl, 3000, true);
    assert.equal(manifestForced?.source, 'CNB-FORCE');
    assert.equal(manifestForced?.manifest?.forced, true);

    const applied = await triggerBridgeOnlineUpdate({ baseUrl, force: true });
    assert.equal(applied.ok, true);
    assert.equal(applied.started, true);
    assert.equal(applied.status.stage, 'checking');
    assert.ok(applied.status.message.includes('强制同步'));

    const first = await fetchBridgeSave({ baseUrl, speciesList: gameData.species });
    assert.equal(first.status, 'modified');
    assert.equal(first.fingerprint, 'fp_v1');
    assert.equal(first.contract.pals[0].speciesId, 'Blueplatypus', '应自动按图鉴规范物种大小写');
    assert.equal(first.contract.players.length, 1, '空玩家列表应自动补齐占位防视图崩溃');

    const cached = await fetchBridgeSave({ baseUrl, etag: first.fingerprint });
    assert.equal(cached.status, 'not_modified');

    // Watcher 首次拉取 -> 指纹不变跳过 -> 指纹变化触发第二次拉取 -> 托盘切目录 404 WORLD_NOT_FOUND 触发 onWorldsChanged
    const updates = [];
    let worldsChangedCalls = 0;
    const watcher = new LocalBridgeWatcher({
      baseUrl,
      intervalMs: 60_000,
      getSpeciesList: () => gameData.species,
      onSaveUpdate: (payload) => updates.push(payload),
      onWorldsChanged: () => {
        worldsChangedCalls++;
      },
    });
    try {
      watcher.start();
      // 等待 start() 内首轮 pollNow 完成
      assert.equal(await waitForCondition(() => updates.length >= 1), true);
      assert.equal(updates.length, 1);
      const fetchesAfterFirst = saveFetchCount;

      const changed1 = await watcher.pollNow();
      assert.equal(changed1, false, '指纹未变时不应重复拉取 /api/save');
      assert.equal(saveFetchCount, fetchesAfterFirst);

      currentFp = 'fp_v2';
      currentWorldName = 'MockWorldV2';
      const changed2 = await watcher.pollNow();
      assert.equal(changed2, true, '指纹变化后应立刻拉取新存档');
      assert.equal(updates.length, 2);
      assert.equal(updates[1].contract.worldMeta.worldName, 'MockWorldV2');

      // 验证 pollNow 进行中调用 setWorldId 会触发 pendingRepoll 立即补拉新世界（无需干等下一周期）
      currentFp = 'fp_v3';
      currentWorldName = 'MockWorldV3';
      const pendingPoll = watcher.pollNow();
      watcher.setWorldId('w_mock2');
      await pendingPoll;
      assert.equal(
        await waitForCondition(() => updates.length >= 3),
        true,
        'inFlight 期间切世界应在完成后立即补拉新世界'
      );
      assert.equal(updates[2].contract.worldMeta.worldName, 'MockWorldV3');
      assert.equal(updates[2].worldId, 'w_mock2', '显式切世界后不应被默认响应头覆盖 worldId');

      watcher.setWorldId('w_deleted_by_tray');
      assert.equal(
        await waitForCondition(() => worldsChangedCalls >= 1),
        true,
        '托盘切换目录导致旧 worldId 返回 404 时应触发 onWorldsChanged 自动同步'
      );

      // v1.0.8 回归：stop() 必须清空 lastFingerprint，重启后即使磁盘指纹未变也要重新同步回本机存档；
      // syncFingerprint() 同步当前已知指纹后则应跳过冗余 /api/save 拉取
      watcher.stop();
      watcher.setWorldId('w_mock1');
      const updatesBeforeRestart = updates.length;
      watcher.start();
      assert.equal(
        await waitForCondition(() => updates.length > updatesBeforeRestart),
        true,
        'stop() 后重新 start() 应清空旧指纹并重新推送本机存档'
      );
      const fetchesAfterRestart = saveFetchCount;
      watcher.syncFingerprint('w_mock1', currentFp);
      const changedAfterSync = await watcher.pollNow();
      assert.equal(changedAfterSync, false, 'syncFingerprint 同步当前指纹后不应重复拉取 /api/save');
      assert.equal(saveFetchCount, fetchesAfterRestart);
    } finally {
      watcher.stop();
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('真进程 E2E：pal-save-cli serve + 双真档脱敏多世界发现 + 304 + F5 热刷新（需环境变量）', async () => {
  const bridgeBin = process.env.PALPAGOS_BRIDGE_BIN;
  const samplesDir = process.env.PALPAGOS_SAMPLES_DIR;
  if (!bridgeBin || !samplesDir || !fs.existsSync(bridgeBin) || !fs.existsSync(samplesDir)) {
    return;
  }

  // 构造模拟的 Steam SaveGames/<SteamID>/<WorldHash> 两世界目录 + 上级 GlobalPalStorage.sav + backup 干扰目录
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'pal_bridge_e2e_'));
  const steamDir = path.join(tmpRoot, '76561198888SECRETID');
  const world2026 = path.join(steamDir, 'WORLD_2026_SECRET');
  const worldLegacy = path.join(steamDir, 'WORLD_LEGACY_SECRET');
  fs.mkdirSync(path.join(world2026, 'Players'), { recursive: true });
  fs.mkdirSync(path.join(world2026, 'backup'), { recursive: true });
  fs.mkdirSync(path.join(worldLegacy, 'Players'), { recursive: true });

  const s26 = path.join(samplesDir, 'sav_plm1_2026');
  fs.copyFileSync(path.join(s26, 'Level.sav'), path.join(world2026, 'Level.sav'));
  fs.copyFileSync(path.join(s26, 'LevelMeta.sav'), path.join(world2026, 'LevelMeta.sav'));
  fs.copyFileSync(path.join(s26, 'WorldOption.sav'), path.join(world2026, 'WorldOption.sav'));
  fs.copyFileSync(
    path.join(s26, 'Players/00000000000000000000000000000001.sav'),
    path.join(world2026, 'Players/00000000000000000000000000000001.sav')
  );
  // GlobalPalStorage.sav 放在真实游戏的上一级 SaveGames/<SteamID>/ 目录
  fs.copyFileSync(
    path.join(s26, 'GlobalPalStorage.sav'),
    path.join(steamDir, 'GlobalPalStorage.sav')
  );
  // backup 目录放一份 Level.sav 验证会被忽略
  fs.copyFileSync(path.join(s26, 'Level.sav'), path.join(world2026, 'backup', 'Level.sav'));

  const sLeg = path.join(samplesDir, 'sav_plz_legacy');
  fs.copyFileSync(path.join(sLeg, 'Level.sav'), path.join(worldLegacy, 'Level.sav'));
  fs.copyFileSync(path.join(sLeg, 'LevelMeta.sav'), path.join(worldLegacy, 'LevelMeta.sav'));
  fs.copyFileSync(path.join(sLeg, 'WorldOption.sav'), path.join(worldLegacy, 'WorldOption.sav'));
  fs.copyFileSync(
    path.join(sLeg, 'Players/00000000000000000000000000000001.sav'),
    path.join(worldLegacy, 'Players/00000000000000000000000000000001.sav')
  );

  // 将老世界全套文件设为更早时间，2026 世界设为较新时间，且保持共享 GlobalPalStorage.sav 为当前时间
  // 以验证跨世界共享全局箱不会干扰“最近游玩世界排第一”的排序逻辑
  const nowSec = Math.floor(Date.now() / 1000);
  const setWorldMtime = (dir, sec) => {
    for (const rel of [
      'Level.sav',
      'LevelMeta.sav',
      'WorldOption.sav',
      'Players/00000000000000000000000000000001.sav',
    ]) {
      const full = path.join(dir, rel);
      if (fs.existsSync(full)) fs.utimesSync(full, sec, sec);
    }
  };
  setWorldMtime(worldLegacy, nowSec - 600);
  setWorldMtime(world2026, nowSec - 10);
  fs.utimesSync(path.join(steamDir, 'GlobalPalStorage.sav'), nowSec, nowSec);

  const proc = spawn(bridgeBin, ['serve', '--dir', tmpRoot, '--port', '0'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    const baseUrl = await new Promise((resolve, reject) => {
      let stderrBuf = '';
      const timer = setTimeout(
        () => reject(new Error(`等待 pal-save-cli serve 启动超时: ${stderrBuf}`)),
        8000
      );
      proc.stderr.on('data', (chunk) => {
        stderrBuf += chunk.toString('utf-8');
        const m = stderrBuf.match(/http:\/\/127\.0\.0\.1:\d+/);
        if (m) {
          clearTimeout(timer);
          resolve(m[0]);
        }
      });
      proc.once('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`pal-save-cli serve 异常退出 code=${code}: ${stderrBuf}`));
      });
    });

    // 1) 健康检查 & 恶意 Origin 拦截校验
    const health = await probeLocalBridge(baseUrl);
    assert.ok(health?.ok);
    assert.equal(health.worldCount, 2);

    const evilResp = await fetch(`${baseUrl}/api/worlds`, {
      headers: { Origin: 'https://evil-site.example' },
    });
    assert.equal(evilResp.status, 403, '未授权 Origin 必须被 403 拦截');
    assert.equal(evilResp.headers.get('access-control-allow-origin'), null);

    // 2) 多世界列表脱敏校验
    const worldList = await listBridgeWorlds(baseUrl);
    const serialized = JSON.stringify(worldList);
    assert.equal(worldList.worlds.length, 2);
    assert.ok(!serialized.includes('76561198888SECRETID'), '严禁泄露 SteamID');
    assert.ok(!serialized.includes('WORLD_2026_SECRET'), '严禁泄露磁盘目录名');
    assert.ok(!serialized.includes('pal_bridge_e2e_'), '严禁泄露本机临时路径');
    assert.equal(worldList.worlds[0].loadedParts.hasGlobalPalStorage, true);

    // 3) 首次拉取 2026 PlM1 Oodle 5 件套真档并验证归一化 + 304 缓存
    const w26Id = worldList.defaultWorldId;
    const first = await fetchBridgeSave({
      baseUrl,
      worldId: w26Id,
      speciesList: gameData.species,
    });
    assert.equal(first.status, 'modified');
    assert.equal(first.contract.worldMeta.compression, 'PlM1_Oodle');
    assert.equal(first.contract.pals.length, 326);
    assert.equal(first.contract.baseCamps.length, 3);
    assert.equal(first.contract.health.orphanPalCount, 0);

    const speciesSet = new Set(gameData.species.map((s) => s.id));
    const hits = first.contract.pals.filter((p) => speciesSet.has(p.speciesId)).length;
    assert.ok(hits >= 320, `归一化命中图鉴应 >= 320，实际=${hits}`);

    const second = await fetchBridgeSave({
      baseUrl,
      worldId: w26Id,
      etag: first.fingerprint,
    });
    assert.equal(second.status, 'not_modified');

    // 4) 模拟游戏存盘更新 mtime -> LocalBridgeWatcher 自动感知并热推送
    const pushed = [];
    const watcher = new LocalBridgeWatcher({
      baseUrl,
      worldId: w26Id,
      intervalMs: 60_000,
      getSpeciesList: () => gameData.species,
      onSaveUpdate: (p) => pushed.push(p),
    });
    try {
      watcher.start();
      assert.equal(await waitForCondition(() => pushed.length >= 1, 5000), true);
      assert.equal(pushed.length, 1);

      // 修改 Level.sav mtime 模拟游戏自动保存
      fs.utimesSync(path.join(world2026, 'Level.sav'), nowSec + 5, nowSec + 5);
      const hotReloaded = await watcher.pollNow();
      assert.equal(hotReloaded, true, '游戏存盘后 Watcher 应感知新指纹并重新拉取');
      assert.equal(pushed.length, 2);
      assert.notEqual(pushed[0].fingerprint, pushed[1].fingerprint);
    } finally {
      watcher.stop();
    }

    console.log(
      `  [BRIDGE E2E] ${baseUrl} | worlds=${worldList.worlds.length} | pals=${first.contract.pals.length} (matched=${hits}) | hotReload=OK`
    );
  } finally {
    proc.kill('SIGTERM');
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
