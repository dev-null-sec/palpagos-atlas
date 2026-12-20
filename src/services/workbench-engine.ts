import type { MapMarker } from '@/contracts/game-data';
import type {
  BaseAuditRequest,
  BaseAuditResult,
  BreedingSolveRequest,
  BreedingSolveResult,
  FastTravelGroupedStop,
  FastTravelGroupRequest,
  FastTravelGroupResult,
  SaveInputFileBundle,
} from '@/contracts/workers';
import { solveBreedingInWorker } from '@/services/breeding-worker-client';
import { auditBaseCampCore } from '@/workers/base-audit.core';
import type { BreedingSolveBudgetOptions } from '@/workers/breeding-solver.core';
export { auditSupremeBossReadiness } from '@/utils/supreme-audit';

/**
 * 递归识别拖入的文件与文件夹（支持玩家直接把整个世界目录拖进网页，自动归位 4 份离散文件）
 */
export async function collectSaveBundleFromDataTransfer(
  dt: DataTransfer,
  prevBundle?: SaveInputFileBundle
): Promise<{ bundle: SaveInputFileBundle; detectedNames: string[] }> {
  const bundle: SaveInputFileBundle = {
    levelSav: prevBundle?.levelSav,
    levelMetaSav: prevBundle?.levelMetaSav,
    worldOptionSav: prevBundle?.worldOptionSav,
    playerSavs: [...(prevBundle?.playerSavs ?? [])],
    globalPalStorageSav: prevBundle?.globalPalStorageSav,
  };
  const detectedNames: string[] = [];

  const allFiles: Array<{ relPath: string; file: File }> = [];

  async function walkEntry(entry: FileSystemEntry, prefix = ''): Promise<void> {
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) =>
        (entry as FileSystemFileEntry).file(resolve, reject)
      );
      allFiles.push({ relPath: `${prefix}${entry.name}`, file });
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      // Chromium 的 readEntries 单次最多返回 100 条，必须循环读取直至空数组避免多人档漏读 Players/*.sav
      const entries: FileSystemEntry[] = [];
      for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
          reader.readEntries(resolve, reject)
        );
        if (batch.length === 0) break;
        entries.push(...batch);
      }
      for (const child of entries) {
        if (child.name === 'backup' || child.name === 'Palworld-Pal-Editor-Backup') continue;
        await walkEntry(child, `${prefix}${entry.name}/`);
      }
    }
  }

  const items = Array.from(dt.items ?? []);
  const entries = items
    .map((it) => it.webkitGetAsEntry?.())
    .filter((e): e is FileSystemEntry => Boolean(e));

  if (entries.length > 0) {
    for (const ent of entries) {
      await walkEntry(ent);
    }
  } else {
    for (const f of Array.from(dt.files)) {
      allFiles.push({ relPath: f.name, file: f });
    }
  }

  for (const { relPath, file } of allFiles) {
    const lower = file.name.toLowerCase();
    const pathLower = relPath.toLowerCase();
    if (!lower.endsWith('.sav')) continue;
    // 跳过专属服务器 1.0/1.1 维度帕鲁终端伴生档（*_dps.sav），避免被当成玩家个人存档报错
    if (lower.endsWith('_dps.sav')) continue;
    detectedNames.push(relPath);

    if (lower === 'level.sav') {
      bundle.levelSav = file;
    } else if (lower === 'levelmeta.sav') {
      bundle.levelMetaSav = file;
    } else if (lower === 'worldoption.sav') {
      bundle.worldOptionSav = file;
    } else if (lower === 'globalpalstorage.sav') {
      bundle.globalPalStorageSav = file;
    } else if (pathLower.includes('players/') || /^[0-9a-f]{32}\.sav$/i.test(file.name)) {
      const idx = bundle.playerSavs.findIndex((p) => p.fileName === file.name);
      if (idx >= 0) bundle.playerSavs[idx] = { fileName: file.name, bytes: file };
      else bundle.playerSavs.push({ fileName: file.name, bytes: file });
    }
  }

  return { bundle, detectedNames };
}

/**
 * 多代剪枝配种路径求解（运行在独立 Web Worker，4 重防爆炸剪枝 + 800ms 预算熔断）。
 */
export async function solveBreedingPath(
  req: BreedingSolveRequest,
  options?: BreedingSolveBudgetOptions
): Promise<BreedingSolveResult> {
  return solveBreedingInWorker(req, options);
}

/**
 * 据点红灯体检仪 + 闲置高阶替补筛选（不做破坏玩家专精据点的黑盒自动全替换）
 */
export async function auditBaseCamp(req: BaseAuditRequest): Promise<BaseAuditResult> {
  return auditBaseCampCore(req);
}

/**
 * 按最近传送点分组 + 直线距离排序（契合「传过去→飞200米→传下个点」的真实玩家动线）
 */
export function groupMarkersByFastTravel(req: FastTravelGroupRequest): FastTravelGroupResult {
  const targets = req.uncollectedMarkers.filter((m) => req.includeTypes.includes(m.type));
  const anchors = req.fastTravelMarkers.length > 0 ? req.fastTravelMarkers : [];
  const groupMap = new Map<string, { anchor: MapMarker | null; unlocked: boolean; stops: Array<{ marker: MapMarker; distanceFromAnchorPx: number }> }>();

  for (const m of targets) {
    let bestAnchor: MapMarker | null = null;
    let bestDist = Infinity;
    for (const wp of anchors) {
      const d = Math.hypot(m.pixelX - wp.pixelX, m.pixelY - wp.pixelY);
      if (d < bestDist) {
        bestDist = d;
        bestAnchor = wp;
      }
    }
    const key = bestAnchor?.guid ?? bestAnchor?.nameZh ?? 'no_anchor';
    const unlocked = Boolean(bestAnchor?.guid && req.unlockedFastTravelGuids.includes(bestAnchor.guid));
    const existing = groupMap.get(key) ?? { anchor: bestAnchor, unlocked, stops: [] };
    existing.stops.push({ marker: m, distanceFromAnchorPx: Math.round(bestDist) });
    groupMap.set(key, existing);
  }

  const groups: FastTravelGroupedStop[] = Array.from(groupMap.values()).map((g) => ({
    anchorFastTravel: g.anchor,
    anchorUnlocked: g.unlocked,
    stops: g.stops.sort((a, b) => a.distanceFromAnchorPx - b.distanceFromAnchorPx),
  }));

  // 已解锁传送点组排最前，方便玩家即刻开传补漏
  groups.sort((a, b) => Number(b.anchorUnlocked) - Number(a.anchorUnlocked));
  return { groups };
}
