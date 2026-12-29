import type { PalSpecies, PassiveSkill } from '../contracts/game-data';
import type { GuildSummary, ParsedPalInstance, ParsedSaveContract } from '../contracts/save-schema';

/**
 * 按 instanceId（大小写不敏感）对存档帕鲁列表去重，优先保留非跨世界全局箱（global_storage）的本体实例，
 * 避免在体检或一图流等汇总场景下对同一实体重复计数。
 */
export function dedupeSavePalsByInstance(pals: ParsedPalInstance[]): ParsedPalInstance[] {
  const byId = new Map<string, ParsedPalInstance>();
  let fallbackSeq = 0;
  for (const pal of pals) {
    const rawId = (pal.instanceId || '').trim();
    const key = rawId ? rawId.toLowerCase() : `__anon_${fallbackSeq++}`;
    const existing = byId.get(key);
    if (
      !existing ||
      (existing.location?.kind === 'global_storage' && pal.location?.kind !== 'global_storage')
    ) {
      byId.set(key, pal);
    }
  }
  return Array.from(byId.values());
}

const SPECIAL_VANILLA_SPECIES_PATTERNS = [
  /^(Female|Male)_People|^People_|Merchant|Syndicate|Police|PalDealer|Visitor/i,
  /^Yakushima/i,
];

export function isKnownSpecialVanillaSpecies(speciesId: string): boolean {
  return SPECIAL_VANILLA_SPECIES_PATTERNS.some((re) => re.test(speciesId));
}

export interface SaveModStats {
  isModded: boolean;
  savedUsingModFlag: boolean;
  modPalCount: number;
  unknownSpeciesIds: string[];
  unknownPassiveIds: string[];
}

/**
 * 统计存档中的 Mod 特征（官方 bSavedUsingMod 标记、非原版物种、非原版被动词条）。
 * 已排除原版可捕获人类 NPC 与泰拉瑞亚联动实体，避免误判为 Mod。
 */
export function inspectSaveModStats(
  save: ParsedSaveContract,
  speciesList: PalSpecies[],
  passives: PassiveSkill[]
): SaveModStats {
  const knownSpecies = new Set(speciesList.map((s) => s.id.toLowerCase()));
  const knownPassives = new Set(passives.map((p) => p.id.toLowerCase()));

  const unknownSpecies = new Set<string>();
  const unknownPassives = new Set<string>();
  let modPalCount = 0;

  for (const pal of save.pals) {
    const spLower = pal.speciesId.toLowerCase();
    const isUnknownSpecies = !knownSpecies.has(spLower) && !isKnownSpecialVanillaSpecies(pal.speciesId);
    let hasUnknownPassive = false;

    if (isUnknownSpecies) {
      unknownSpecies.add(pal.speciesId);
    }
    for (const pid of pal.passiveIds) {
      if (!knownPassives.has(pid.toLowerCase())) {
        unknownPassives.add(pid);
        hasUnknownPassive = true;
      }
    }
    if (isUnknownSpecies || hasUnknownPassive) {
      modPalCount++;
    }
  }

  const savedUsingModFlag = Boolean(save.worldMeta.savedUsingMod);
  const isModded = savedUsingModFlag || unknownSpecies.size > 0 || unknownPassives.size > 0;

  return {
    isModded,
    savedUsingModFlag,
    modPalCount,
    unknownSpeciesIds: Array.from(unknownSpecies),
    unknownPassiveIds: Array.from(unknownPassives),
  };
}

function findPlayerGuild(save: ParsedSaveContract, playerUid: string, playerGuildId?: string): GuildSummary | undefined {
  const uidLower = playerUid.toLowerCase();
  if (playerGuildId) {
    const byId = save.guilds.find((g) => g.guildId.toLowerCase() === playerGuildId.toLowerCase());
    if (byId) return byId;
  }
  return save.guilds.find((g) =>
    g.memberPlayerUids.some((m) => m.toLowerCase() === uidLower) ||
    g.adminPlayerUid.toLowerCase() === uidLower
  );
}

/**
 * 多人联机 / 专属服务器存档视角隔离：
 * - 单人档或关闭隔离（服主全服视角）时直接原样返回；
 * - 多人档开启隔离时，仅保留当前所选玩家的随身队伍与私人帕鲁箱、所属公会的据点与在岗打工帕鲁、
 *   跨世界全局箱（GlobalPalStorage），以及极少数无归属遗留帕鲁；彻底杜绝其他玩家私人箱子与他家公会据点串台。
 */
export function scopeSaveForPlayer(
  save: ParsedSaveContract,
  playerUid: string,
  scopeToActivePlayer = true
): ParsedSaveContract {
  if (!scopeToActivePlayer) {
    return save;
  }

  const activePlayer =
    save.players.find((p) => p.playerUid.toLowerCase() === playerUid.toLowerCase()) ??
    save.players[0];
  if (!activePlayer) return save;

  const activeUidLower = activePlayer.playerUid.toLowerCase();
  const activeGuild = findPlayerGuild(save, activePlayer.playerUid, activePlayer.guildId);
  const activeGuildIdLower = activeGuild?.guildId.toLowerCase() ?? '';

  const isMultiplayerContext =
    save.players.length > 1 ||
    save.guilds.length > 1 ||
    save.pals.some(
      (p) =>
        p.location.kind !== 'global_storage' &&
        Boolean(p.ownerPlayerUid && p.ownerPlayerUid.toLowerCase() !== activeUidLower)
    ) ||
    save.baseCamps.some(
      (c) => Boolean(c.guildId) && c.guildId.toLowerCase() !== activeGuildIdLower
    );

  if (!isMultiplayerContext) {
    return save;
  }

  const guildCampIdSet = new Set<string>();
  if (activeGuild) {
    for (const cid of activeGuild.baseCampIds) guildCampIdSet.add(cid.toLowerCase());
    for (const camp of save.baseCamps) {
      if (camp.guildId.toLowerCase() === activeGuildIdLower) {
        guildCampIdSet.add(camp.baseCampId.toLowerCase());
      }
    }
  }

  // 多人上下文中当前玩家无所属公会时采用 Fail-Closed，绝不越权暴露他家公会据点
  const scopedBaseCamps = activeGuild
    ? save.baseCamps.filter(
        (camp) =>
          camp.guildId.toLowerCase() === activeGuildIdLower ||
          guildCampIdSet.has(camp.baseCampId.toLowerCase())
      )
    : [];

  const guildWorkerPalIds = new Set<string>();
  for (const camp of scopedBaseCamps) {
    for (const wid of camp.workerPalIds) {
      guildWorkerPalIds.add(wid.toLowerCase());
    }
  }

  const scopedPals: ParsedPalInstance[] = save.pals.filter((pal) => {
    if (pal.location.kind === 'global_storage') return true;

    const ownerLower = pal.ownerPlayerUid?.toLowerCase() ?? '';
    const palGuildLower = pal.guildId?.toLowerCase() ?? '';
    const locCampLower = pal.location.baseCampId?.toLowerCase() ?? '';

    if (pal.location.kind === 'base') {
      if (!activeGuild) return false;
      if (locCampLower && guildCampIdSet.has(locCampLower)) return true;
      if (guildWorkerPalIds.has(pal.instanceId.toLowerCase())) return true;
      if (activeGuildIdLower && palGuildLower === activeGuildIdLower && !locCampLower) return true;
      return false;
    }

    if (ownerLower) {
      return ownerLower === activeUidLower;
    }

    if (palGuildLower) {
      return Boolean(activeGuildIdLower && palGuildLower === activeGuildIdLower);
    }

    // 多人档中既无归属玩家也无公会标记的孤立容器帕鲁：若当前玩家无公会，不越权显示他服遗留帕鲁
    return Boolean(activeGuild);
  });

  return {
    ...save,
    pals: scopedPals,
    baseCamps: scopedBaseCamps,
  };
}

/** 返回本存档已实际持有的帕鲁（排除跨世界基因终端/全局箱中尚未取出的副本）。 */
export function getLocalWorldPals(pals: ParsedPalInstance[]): ParsedPalInstance[] {
  return pals.filter((p) => p.location.kind !== 'global_storage');
}

/** 返回仅存于跨世界基因终端/全局箱中的帕鲁副本。 */
export function getGlobalStoragePals(pals: ParsedPalInstance[]): ParsedPalInstance[] {
  return pals.filter((p) => p.location.kind === 'global_storage');
}
