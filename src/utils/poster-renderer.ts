import type {
  ActiveSkillDef,
  GameDataBundle,
  PalElementType,
  PalSpecies,
  PassiveSkill,
} from '../contracts/game-data';
import type {
  GuildSummary,
  ParsedPalInstance,
  ParsedSaveContract,
  PlayerProgressSummary,
} from '../contracts/save-schema';
import { getLocalWorldPals } from '../services/save-scoping';
import { auditBaseCampCore, buildSpeciesLookup, dedupeBaseWorkers, type SpeciesLookup } from '../workers/base-audit.core';
import { evaluateGuildLabResearch } from '../data/lab-research';
import {
  formatBaseCampName,
  formatPlayerNickname,
  formatSpeciesDisplayName,
} from './display-names';
import {
  CORE_STOCK_METRICS,
  buildInventoryCountsMap,
  formatCompactStock,
} from './save-inventory';
import { ELEMENT_META, getElementIcon, getElementLabel, getWorkIcon, getWorkLabel } from './work-icons';
import {
  detectPalRole,
  getEffectiveWorkLevels,
  getPalAtkIv,
  getPalAverageIv,
  getPalIvGrade,
  selectHallOfFamePals,
  selectPartyOrFallback,
  stripRichMarkup,
} from './poster-scoring';

export type PosterLayoutMode = 'landscape' | 'portrait';

export interface RanchPosterOptions {
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  guild?: GuildSummary;
  serverWide?: boolean;
  gameData: GameDataBundle;
  lang: 'zh' | 'en';
  layout: PosterLayoutMode;
  hidePrivacy?: boolean;
  appVersion?: string;
}

export interface SinglePalCardOptions {
  pal: ParsedPalInstance;
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  gameData: GameDataBundle;
  lang: 'zh' | 'en';
  hidePrivacy?: boolean;
  appVersion?: string;
}

const FONT_STACK = '"Segoe UI", "Microsoft YaHei", "PingFang SC", sans-serif';

const TOWER_BADGE_ORDER: Array<{
  questId: string;
  palId: string;
  shortZh: string;
  shortEn: string;
}> = [
  { questId: 'Sub_TowerBossAwaken_GrassBoss', palId: 'ElecPanda', shortZh: '佐伊', shortEn: 'Zoe' },
  { questId: 'Sub_TowerBossAwaken_Lily', palId: 'LilyQueen', shortZh: '莉莉', shortEn: 'Lily' },
  { questId: 'Sub_TowerBossAwaken_ElectricBoss', palId: 'ThunderDragonMan', shortZh: '阿克塞尔', shortEn: 'Axel' },
  { questId: 'Sub_TowerBossAwaken_DesertBoss', palId: 'Horus', shortZh: '马库斯', shortEn: 'Marcus' },
  { questId: 'Sub_TowerBossAwaken_SnowBoss', palId: 'BlackGriffon', shortZh: '维克多', shortEn: 'Victor' },
  { questId: 'Sub_TowerBossAwaken_SakurajimaBoss', palId: 'MoonQueen', shortZh: '纱夜', shortEn: 'Saya' },
  { questId: 'Sub_TowerBossAwaken_VikingBoss', palId: 'SnowTigerBeastMan', shortZh: '比约恩', shortEn: 'Bjorn' },
  { questId: 'Sub_TowerBossAwaken_SorajimaBoss', palId: 'BlueSkyDragon', shortZh: '苍璃', shortEn: 'Auri' },
];

function buildActiveSkillLookup(skills: ActiveSkillDef[] | undefined): Map<string, ActiveSkillDef> {
  const map = new Map<string, ActiveSkillDef>();
  for (const s of skills ?? []) {
    map.set(s.id, s);
    map.set(s.id.toLowerCase(), s);
  }
  return map;
}

function lookupActiveSkill(
  map: Map<string, ActiveSkillDef>,
  rawId: string
): ActiveSkillDef | undefined {
  const clean = rawId.replace(/^EPalWazaID::/i, '');
  return map.get(clean) ?? map.get(clean.toLowerCase());
}

function dedupeSavePalsByInstance(pals: ParsedPalInstance[]): ParsedPalInstance[] {
  const byId = new Map<string, ParsedPalInstance>();
  for (let i = 0; i < pals.length; i++) {
    const pal = pals[i];
    const key = pal.instanceId ? pal.instanceId.toLowerCase() : `${pal.speciesId}:${i}`;
    const existing = byId.get(key);
    if (!existing || (existing.location.kind === 'global_storage' && pal.location.kind !== 'global_storage')) {
      byId.set(key, pal);
    }
  }
  return Array.from(byId.values());
}

const STOCK_ICON_FALLBACK: Record<string, string> = {
  money: './icons/items/T_itemicon_Material_Money.webp',
  cakes: './icons/items/T_itemicon_Food_Cake.webp',
  crude_oil: './icons/items/T_itemicon_Material_CrudeOil.webp',
  hexolite: './icons/items/T_itemicon_Material_RainbowCrystal.webp',
  chromium: './icons/items/T_itemicon_Material_Chromium.webp',
  coralum: './icons/items/T_itemicon_Material_ManganeseOre.webp',
  sky_ore: './icons/items/T_itemicon_Material_SkyIslandOre.webp',
  ancient_core: './icons/items/T_itemicon_Material_AncientParts2.webp',
  pal_souls: './icons/items/T_itemicon_PalUpgradeStone4.webp',
  predator_core: './icons/items/T_itemicon_Material_PredatorCrystal.webp',
  bounty_token: './icons/items/T_icon_item_Jewelry_BountyProof_1.webp',
  dog_coin: './icons/items/T_itemicon_Material_DogCoin.webp',
};

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();
const IMAGE_LOAD_TIMEOUT_MS = 5000;

function formatCondensationStars(star: number | undefined): string {
  const clamped = Math.max(0, Math.min(4, Math.round(Number.isFinite(star) ? (star as number) : 0)));
  return '★'.repeat(clamped) + '☆'.repeat(4 - clamped);
}

function formatMutationTag(mutationTag: string | undefined, isZh: boolean, full = false): string {
  const trimmed = mutationTag?.trim();
  if (!trimmed) {
    return isZh ? (full ? '突变个体' : '突变') : 'Mutated';
  }
  if (isZh) {
    return full ? `突变·${trimmed}` : trimmed;
  }
  if (/[\u3400-\u9fff\uf900-\ufaff]/.test(trimmed)) {
    return 'Mutated';
  }
  return full ? `Mutated·${trimmed}` : trimmed;
}

function loadImageSafe(src: string | undefined): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  const existing = imageCache.get(src);
  if (existing) return existing;
  const p = new Promise<HTMLImageElement | null>((resolve) => {
    let settled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const done = (val: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (!val) {
        imageCache.delete(src);
      }
      resolve(val);
    };
    const timer = setTimeout(() => {
      img.onload = null;
      img.onerror = null;
      done(null);
    }, IMAGE_LOAD_TIMEOUT_MS);
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = src;
  });
  imageCache.set(src, p);
  return p;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function fillGlassPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r = 14,
  opts?: { fill?: string; border?: string; topAccent?: string }
) {
  drawRoundedRect(ctx, x, y, w, h, r);
  ctx.fillStyle = opts?.fill ?? 'rgba(13, 23, 26, 0.92)';
  ctx.fill();
  ctx.strokeStyle = opts?.border ?? 'rgba(148, 179, 174, 0.2)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  if (opts?.topAccent) {
    ctx.save();
    drawRoundedRect(ctx, x, y, w, h, r);
    ctx.clip();
    ctx.fillStyle = opts.topAccent;
    ctx.fillRect(x, y, w, 3);
    ctx.restore();
  }
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (maxW <= 0) return '';
  if (ctx.measureText(text).width <= maxW) return text;
  const ell = '…';
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(text.slice(0, mid) + ell).width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return text.slice(0, lo) + ell;
}

function drawEllipsisText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number
) {
  ctx.fillText(truncateText(ctx, text, maxW), x, y);
}

function ivBarColor(val: number): string {
  if (val >= 100) return '#68ffd8';
  if (val >= 90) return '#34d399';
  if (val >= 75) return '#38bdf8';
  if (val >= 50) return '#eab64d';
  return '#94a3b8';
}

function drawCircleAvatar(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  cx: number,
  cy: number,
  radius: number,
  borderColor: string,
  borderWidth = 2.5,
  dimmed = false
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#091214';
  ctx.fill();
  ctx.clip();
  if (img) {
    if (dimmed) {
      ctx.filter = 'grayscale(100%) brightness(0.45)';
    }
    ctx.drawImage(img, cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.filter = 'none';
  }
  ctx.restore();

  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = borderWidth;
  ctx.stroke();
}

function drawPassivePill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  tier: PassiveSkill['tier'] | undefined,
  fontSize = 13
) {
  drawRoundedRect(ctx, x, y, w, h, 7);
  if (tier === 'rainbow') {
    const grad = ctx.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, 'rgba(66, 212, 164, 0.34)');
    grad.addColorStop(0.5, 'rgba(56, 189, 248, 0.30)');
    grad.addColorStop(1, 'rgba(116, 98, 232, 0.44)');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#5cf1e2';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    ctx.save();
    drawRoundedRect(ctx, x, y, w, h, 7);
    ctx.clip();
    ctx.fillStyle = '#68ffd8';
    ctx.fillRect(x, y, 3.5, h);
    ctx.restore();

    ctx.fillStyle = '#b4fff0';
  } else if (tier === 'gold') {
    ctx.fillStyle = 'rgba(255, 216, 63, 0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 216, 63, 0.62)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.fillStyle = '#ffe169';
  } else if (tier === 'negative') {
    ctx.fillStyle = 'rgba(248, 113, 113, 0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.58)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.fillStyle = '#fca5a5';
  } else {
    ctx.fillStyle = 'rgba(148, 179, 174, 0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 179, 174, 0.32)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
  }

  ctx.font = `600 ${fontSize}px ${FONT_STACK}`;
  ctx.textBaseline = 'middle';
  drawEllipsisText(ctx, label, x + 9, y + h / 2 + 0.5, w - 16);
  ctx.textBaseline = 'alphabetic';
}

function drawProgressRow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  icon: HTMLImageElement | null,
  label: string,
  valueText: string,
  pct: number,
  accent: string
) {
  const clamped = Math.max(0, Math.min(100, pct));
  if (icon) {
    ctx.drawImage(icon, x, y - 2, 18, 18);
  }
  const textX = icon ? x + 24 : x;
  ctx.fillStyle = '#f8fafc';
  ctx.font = `600 12.5px ${FONT_STACK}`;
  const valW = ctx.measureText(valueText).width;
  ctx.fillText(valueText, x + w - valW, y + 11);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = `600 13px ${FONT_STACK}`;
  const maxLabelW = Math.max(40, x + w - textX - valW - 10);
  drawEllipsisText(ctx, label, textX, y + 11, maxLabelW);

  const barY = y + 18;
  const barH = 6;
  drawRoundedRect(ctx, textX, barY, x + w - textX, barH, 3);
  ctx.fillStyle = 'rgba(148, 179, 174, 0.14)';
  ctx.fill();

  const fillW = Math.max(clamped > 0 ? 6 : 0, ((x + w - textX) * clamped) / 100);
  if (fillW > 0) {
    drawRoundedRect(ctx, textX, barY, fillW, barH, 3);
    ctx.fillStyle = accent;
    ctx.fill();
  }
}

function formatPalLocationShort(pal: ParsedPalInstance, isZh: boolean): string {
  switch (pal.location.kind) {
    case 'party':
      return isZh ? '随身出战' : 'Party';
    case 'base':
      return isZh ? '据点在岗' : 'Base Worker';
    case 'global_storage':
      return isZh ? '全局帕鲁箱' : 'Global Box';
    case 'palbox': {
      const p = pal.location.boxPage;
      const s = pal.location.boxSlot;
      if (p && s) return `P${p}-${s}`;
      return isZh ? '帕鲁箱' : 'Palbox';
    }
    default:
      return isZh ? '仓库' : 'Storage';
  }
}

function formatDateToday(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

interface ComputedRanchContext {
  isZh: boolean;
  worldTitle: string;
  playerTitle: string;
  guildLabel: string;
  speciesMap: SpeciesLookup;
  passiveMap: Map<string, PassiveSkill>;
  activeSkillMap: Map<string, ActiveSkillDef>;
  towerStatuses: Array<{
    palId: string;
    shortName: string;
    state: 'recruited' | 'cleared' | 'locked';
  }>;
  towerCleared: number;
  towerRecruited: number;
  worldTreeDone: number;
  worldTreeTotal: number;
  capturedSpecies: number;
  twelveMaxed: number;
  relicMatched: number;
  relicTotal: number;
  bpOwned: number;
  bpLegendOwned: number;
  bpEpicOwned: number;
  bpTotal: number;
  labCompleted: number;
  labTotal: number;
  fastTravelDone: number;
  fastTravelTotal: number;
  totalPals: number;
  fourStarCount: number;
  perfectIvCount: number;
  alphaLuckyCount: number;
  globalBoxCount: number;
  partySelection: { pals: ParsedPalInstance[]; isRealParty: boolean };
  hallOfFame: ReturnType<typeof selectHallOfFamePals>;
  baseSummaries: Array<{
    name: string;
    score: number;
    workers: number;
    workerMax: number;
    topOutputText: string;
  }>;
  totalBases: number;
  totalWorkers: number;
  stockHighlights: Array<{
    id: string;
    label: string;
    qtyText: string;
    accent: string;
    iconPath: string;
  }>;
}

function buildRanchContext(opts: RanchPosterOptions): ComputedRanchContext {
  const { save, player, guild, gameData, lang, hidePrivacy } = opts;
  const isZh = lang === 'zh';
  const speciesMap = buildSpeciesLookup(gameData.species);
  const passiveMap = new Map(gameData.passives.map((p) => [p.id, p]));
  const activeSkillMap = buildActiveSkillLookup(gameData.activeSkills);

  const rawWorld = save.worldMeta.worldName.replace(/（Skeleton Demo）|\(Skeleton Demo\)/g, '').trim();
  const rawPlayer = formatPlayerNickname(player.nickname, lang).replace(/（Lv\.\d+）/g, '').trim();
  const worldTitle = hidePrivacy ? (isZh ? '隐秘帕洛斯世界' : 'Private Palpagos World') : rawWorld;
  const playerTitle = hidePrivacy ? (isZh ? '匿名旅人' : 'Anonymous Tamer') : rawPlayer;
  const rawGuild = guild?.guildName?.trim() ?? '';
  const guildLabel =
    hidePrivacy || !rawGuild || rawGuild === '无名公会' || rawGuild === 'Unnamed Guild'
      ? ''
      : rawGuild;

  // Towers & World Tree
  const questProgressMap = player.questProgress ?? {};
  const towerStatuses = TOWER_BADGE_ORDER.map((t) => {
    const qp = questProgressMap[t.questId];
    const recruited = qp?.status === 'completed';
    const cleared = recruited || Boolean(qp?.completedStepIds?.includes('defeat_tower'));
    return {
      palId: t.palId,
      shortName: isZh ? t.shortZh : t.shortEn,
      state: (recruited ? 'recruited' : cleared ? 'cleared' : 'locked') as
        | 'recruited'
        | 'cleared'
        | 'locked',
    };
  });
  const towerCleared = towerStatuses.filter((t) => t.state !== 'locked').length;
  const towerRecruited = towerStatuses.filter((t) => t.state === 'recruited').length;

  const wtQuest = gameData.questChains.find((q) => q.category === 'world_tree_memory');
  const wtProg = wtQuest ? questProgressMap[wtQuest.id] : undefined;
  const worldTreeTotal = wtQuest?.steps.length || 3;
  const wtValidSteps = new Set((wtQuest?.steps ?? []).map((s) => s.stepId));
  const wtMatchedSteps = new Set(
    (wtProg?.completedStepIds ?? []).filter((sid) => wtValidSteps.size === 0 || wtValidSteps.has(sid))
  );
  const worldTreeDone =
    wtProg?.status === 'completed'
      ? worldTreeTotal
      : Math.min(worldTreeTotal, wtMatchedSteps.size);

  // Progress counts（按官方 species 集合过滤并小写去重，避免 Boss/人类/Mod 键导致超过分母）
  const captureByLower = new Map<string, number>();
  for (const [rawId, rawCnt] of Object.entries(player.palCaptureCounts ?? {})) {
    if (typeof rawCnt !== 'number' || !Number.isFinite(rawCnt) || rawCnt <= 0) continue;
    const low = rawId.toLowerCase();
    captureByLower.set(low, Math.max(captureByLower.get(low) ?? 0, rawCnt));
  }
  let capturedSpecies = 0;
  let twelveMaxed = 0;
  for (const sp of gameData.species) {
    const cnt = captureByLower.get(sp.id.toLowerCase()) ?? 0;
    if (cnt > 0) capturedSpecies++;
    if (cnt >= 12) twelveMaxed++;
  }

  const relicMarkers = gameData.markers.filter((m) => m.type === 'lifmunk_effigy');
  const relSet = new Set((player.obtainedRelicGuids ?? []).map((g) => g.toUpperCase()));
  const relicMatched = relicMarkers.filter((m) => m.guid && relSet.has(m.guid.toUpperCase())).length;

  const ftMarkers = gameData.markers.filter((m) => m.type === 'fast_travel');
  const ftSet = new Set((player.unlockedFastTravelGuids ?? []).map((g) => g.toUpperCase()));
  const fastTravelDone = ftMarkers.filter((m) => m.guid && ftSet.has(m.guid.toUpperCase())).length;

  const guildCamps = guild
    ? (save.baseCamps ?? []).filter((b) => b.guildId.toLowerCase() === guild.guildId.toLowerCase())
    : (save.baseCamps ?? []);

  const ownedBp = new Set<string>(player.ownedSchematicItemIds ?? []);
  for (const camp of guildCamps) {
    for (const sid of camp.storedSchematicItemIds ?? []) ownedBp.add(sid);
  }
  const ownedSchematics = gameData.schematics.filter((s) => ownedBp.has(s.itemId));
  const bpLegendOwned = ownedSchematics.filter((s) => s.rarity === 'legendary').length;
  const bpEpicOwned = ownedSchematics.length - bpLegendOwned;

  const labSummary = evaluateGuildLabResearch(guild);

  // Pal asset counters (仅统计本存档已持有帕鲁，排除未取出的跨世界基因终端/全局箱副本；全局箱数量单独展示)
  const rawPals = save.pals ?? [];
  const localPals = getLocalWorldPals(rawPals);
  const uniquePals = dedupeSavePalsByInstance(localPals);
  const totalPals = uniquePals.length;
  const fourStarCount = uniquePals.filter((p) => p.condensationStar >= 4).length;
  const perfectIvCount = uniquePals.filter(
    (p) => p.ivs.hp >= 100 && getPalAtkIv(p) >= 100 && p.ivs.defense >= 100
  ).length;
  const alphaLuckyCount = uniquePals.filter((p) => p.isBoss || p.isLucky).length;
  const globalBoxCount = rawPals.filter((p) => p.location?.kind === 'global_storage').length;

  // Party & Hall of Fame
  const partySelection = selectPartyOrFallback(uniquePals, passiveMap, speciesMap);
  const hallOfFame = selectHallOfFamePals(uniquePals, passiveMap, speciesMap);

  // Base camp audits
  const workerMax = save.worldMeta.baseCampWorkerMaxNum ?? 15;
  const prodEnByKey: Record<string, string> = {
    oil: 'Crude Oil',
    oil_extraction: 'Crude Oil',
    mining: 'Mining',
    mine_stone: 'Stone',
    mining_stone: 'Stone',
    mine_copper: 'Ore',
    mining_ore: 'Ore',
    mine_coal: 'Coal',
    mining_coal: 'Coal',
    mine_sulfur: 'Sulfur',
    mining_sulfur: 'Sulfur',
    mine_quartz: 'Quartz',
    mining_quartz: 'Quartz',
    mine_hexolite: 'Hexolite',
    mining_hexolite: 'Hexolite',
    mine_sky_ore: 'Soralite',
    food_crop: 'Crops',
    farming: 'Crops',
    ranch_food: 'Ranch Food',
    edible_ranch: 'Ranch Food',
    ranch_material: 'Ranch Mats',
    ranch_materials: 'Ranch Mats',
    wood: 'Wood',
    lumber: 'Wood',
    deforest: 'Wood',
    power: 'Power',
    cooking: 'Cooking',
    smelt: 'Smelting',
    smelting: 'Smelting',
    handcraft: 'Craft',
    medicine: 'Medicine',
  };
  const baseSummaries = guildCamps.slice(0, 4).map((camp, idx) => {
    const lockedOtherBasePalIds = guildCamps
      .filter((c) => c.baseCampId !== camp.baseCampId)
      .flatMap((c) => c.workerPalIds);
    const audit = auditBaseCampCore({
      baseCamp: camp,
      candidatePals: localPals,
      lockedOtherBasePalIds,
      gameData,
      focus: 'balanced',
      workGear: 'normal',
      guild,
    });
    const positiveProds = [...(audit.productionEstimates ?? [])].filter((p) => p.estimatedPerHour > 0);
    const resourceProds = positiveProds.filter((p) => p.category !== 'workforce');
    const topProd = (resourceProds.length > 0 ? resourceProds : positiveProds)
      .sort((a, b) => b.estimatedPerHour - a.estimatedPerHour)
      .slice(0, 2);
    const builtFacCount = camp.facilities.filter((f) => f.isBuilt !== false).length;
    const topOutputText =
      topProd.length > 0
        ? topProd
            .map((p) => {
              const shortZh = p.labelZh.replace(/（.*）|\(.*\)/g, '').trim();
              const label = isZh
                ? shortZh
                : (prodEnByKey[p.key] ?? getWorkLabel(p.workType, 'en'));
              if (p.category === 'workforce') {
                return isZh
                  ? `${label} ${Math.round(p.estimatedPerHour)}`
                  : `${label} ${Math.round(p.estimatedPerHour)} pwr`;
              }
              return `${label} ~${Math.round(p.estimatedPerHour)}/h`;
            })
            .join(' · ')
        : isZh
          ? `${builtFacCount} 处设施运行中`
          : `${builtFacCount} facilities`;

    return {
      name: hidePrivacy
        ? (isZh ? `据点 #${idx + 1}` : `Base #${idx + 1}`)
        : formatBaseCampName(camp.name, idx, lang),
      score: audit.healthScore,
      workers: audit.dedupedWorkerCount ?? camp.workerPalIds.length,
      workerMax,
      topOutputText,
    };
  });
  const totalWorkers = guildCamps.reduce((sum, c) => sum + dedupeBaseWorkers(c.workerPalIds, save.pals).length, 0);

  // Core stock highlights (pick 6 most informative real metrics)
  const inv = buildInventoryCountsMap(save, player, guild, { unscoped: Boolean(opts.serverWide) });
  const accentHex: Record<string, string> = {
    gold: '#eab64d',
    emerald: '#34d399',
    cyan: '#38bdf8',
    purple: '#c084fc',
  };
  const allStock = CORE_STOCK_METRICS.map((spec) => {
    const qty = spec.itemIds.reduce((sum, id) => sum + inv.getCount(id), 0);
    return {
      id: spec.id,
      label: isZh ? spec.labelZh : spec.labelEn,
      qty,
      qtyText: formatCompactStock(qty, lang),
      accent: accentHex[spec.accent ?? 'cyan'] ?? '#38bdf8',
      iconPath: spec.iconPath || STOCK_ICON_FALLBACK[spec.id] || './icons/base/container.webp',
    };
  });

  // Always keep Money & Cakes first, then pick top 4 non-zero (or default endgame items)
  const pinnedIds = new Set(['money', 'cakes', 'crude_oil', 'hexolite', 'chromium', 'ancient_core']);
  const nonZeroExtra = allStock.filter((s) => s.id !== 'money' && s.id !== 'cakes' && s.qty > 0);
  const chosenStock = [
    ...allStock.filter((s) => s.id === 'money' || s.id === 'cakes'),
    ...nonZeroExtra.slice(0, 4),
  ];
  if (chosenStock.length < 6) {
    for (const s of allStock) {
      if (chosenStock.length >= 6) break;
      if (!chosenStock.some((x) => x.id === s.id) && pinnedIds.has(s.id)) {
        chosenStock.push(s);
      }
    }
  }

  return {
    isZh,
    worldTitle,
    playerTitle,
    guildLabel,
    speciesMap,
    passiveMap,
    activeSkillMap,
    towerStatuses,
    towerCleared,
    towerRecruited,
    worldTreeDone,
    worldTreeTotal,
    capturedSpecies,
    twelveMaxed,
    relicMatched,
    relicTotal: relicMarkers.length || 155,
    bpOwned: ownedSchematics.length,
    bpLegendOwned,
    bpEpicOwned,
    bpTotal: gameData.schematics.length || 280,
    labCompleted: labSummary.completedCount,
    labTotal: labSummary.totalCount || 168,
    fastTravelDone,
    fastTravelTotal: ftMarkers.length || 174,
    totalPals,
    fourStarCount,
    perfectIvCount,
    alphaLuckyCount,
    globalBoxCount,
    partySelection,
    hallOfFame,
    baseSummaries,
    totalBases: guildCamps.length,
    totalWorkers,
    stockHighlights: chosenStock.slice(0, 6),
  };
}

function getPrimaryElementColor(species?: PalSpecies): string {
  const el = species?.elements?.[0];
  return (el && ELEMENT_META[el]?.color) || '#2dd4bf';
}

async function preloadRanchAssets(rc: ComputedRanchContext) {
  const paths = new Set<string>([
    './brand/hero_backdrop.webp',
    './brand/logo.webp',
    './icons/base/palbox.webp',
    './icons/map/lifmunk_effigy.webp',
    './icons/map/treasure_chest.webp',
    './icons/base/buff_lab.webp',
    './icons/map/fast_travel.webp',
    './icons/map/base_camp.webp',
  ]);

  const wtPal = rc.speciesMap.get('WorldTreeDragon');
  if (wtPal?.iconPath) paths.add(wtPal.iconPath);

  for (const t of rc.towerStatuses) {
    const sp = rc.speciesMap.get(t.palId);
    if (sp?.iconPath) paths.add(sp.iconPath);
  }

  const allShownPals = [
    ...rc.partySelection.pals,
    rc.hallOfFame.combatAce,
    rc.hallOfFame.workAce,
    rc.hallOfFame.mountAce,
  ].filter((p): p is ParsedPalInstance => Boolean(p));

  for (const pal of allShownPals) {
    const sp = rc.speciesMap.get(pal.speciesId);
    if (sp?.iconPath) paths.add(sp.iconPath);
    for (const el of sp?.elements ?? []) {
      paths.add(getElementIcon(el));
    }
    for (const w of getEffectiveWorkLevels(pal, sp).slice(0, 3)) {
      paths.add(getWorkIcon(w.work));
    }
  }

  for (const s of rc.stockHighlights) {
    paths.add(s.iconPath);
  }

  const entries = await Promise.all(
    [...paths].map(async (p) => [p, await loadImageSafe(p)] as const)
  );
  return new Map<string, HTMLImageElement | null>(entries);
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  heroImg: HTMLImageElement | null,
  accentTint = 'rgba(45, 212, 191, 0.14)'
) {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#071012');
  bg.addColorStop(0.5, '#0b1619');
  bg.addColorStop(1, '#060c0e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  if (heroImg) {
    ctx.save();
    ctx.globalAlpha = 0.24;
    const drawH = Math.min(300, Math.round(H * 0.34));
    ctx.drawImage(heroImg, 0, 0, W, drawH);
    const fade = ctx.createLinearGradient(0, 40, 0, drawH);
    fade.addColorStop(0, 'rgba(7,16,18,0.15)');
    fade.addColorStop(1, 'rgba(7,16,18,1)');
    ctx.fillStyle = fade;
    ctx.globalAlpha = 1;
    ctx.fillRect(0, 0, W, drawH);
    ctx.restore();
  }

  // Subtle corner radial glow
  const glow = ctx.createRadialGradient(W * 0.14, 0, 10, W * 0.14, 0, W * 0.45);
  glow.addColorStop(0, accentTint);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H * 0.5);

  // Subtle outer frame hairline
  ctx.strokeStyle = 'rgba(148, 179, 174, 0.18)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, W - 2, H - 2);
}

function drawMiniIvStrip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  pal: ParsedPalInstance,
  isZh: boolean
) {
  const cells = [
    { label: isZh ? '血' : 'HP', val: pal.ivs.hp },
    { label: isZh ? '攻' : 'ATK', val: getPalAtkIv(pal) },
    { label: isZh ? '防' : 'DEF', val: pal.ivs.defense },
  ];
  const gap = 8;
  const cw = (w - gap * 2) / 3;
  cells.forEach((c, idx) => {
    const cx = x + idx * (cw + gap);
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 11.5px ${FONT_STACK}`;
    ctx.fillText(c.label, cx, y + 11);

    const valStr = String(c.val);
    ctx.fillStyle = c.val >= 100 ? '#68ffd8' : '#f1f5f9';
    ctx.font = `700 12px ${FONT_STACK}`;
    const vw = ctx.measureText(valStr).width;
    ctx.fillText(valStr, cx + cw - vw, y + 11);

    drawRoundedRect(ctx, cx, y + 16, cw, 5, 2.5);
    ctx.fillStyle = 'rgba(148, 179, 174, 0.16)';
    ctx.fill();

    const fw = Math.max(3, (cw * Math.min(100, Math.max(0, c.val))) / 100);
    drawRoundedRect(ctx, cx, y + 16, fw, 5, 2.5);
    ctx.fillStyle = ivBarColor(c.val);
    ctx.fill();
  });
}

function drawSkillNameLine(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  skillId: string,
  activeSkillMap: Map<string, ActiveSkillDef>,
  isZh: boolean
) {
  const sk = lookupActiveSkill(activeSkillMap, skillId);
  const el = sk?.element && sk.element !== 'None' ? sk.element : 'Normal';
  const dotColor = ELEMENT_META[el as PalElementType]?.color ?? '#94a3b8';

  ctx.beginPath();
  ctx.arc(x + 5, y - 4, 3.8, 0, Math.PI * 2);
  ctx.fillStyle = dotColor;
  ctx.fill();

  const label = sk ? (isZh ? sk.nameZh : sk.nameEn) : skillId;
  const powerText = sk?.power ? `P${sk.power}` : '';
  ctx.font = `600 11.5px ${FONT_STACK}`;
  const pw = powerText ? ctx.measureText(powerText).width + 6 : 0;

  ctx.fillStyle = '#cbd5e1';
  ctx.font = `500 12px ${FONT_STACK}`;
  drawEllipsisText(ctx, label, x + 14, y, w - 16 - pw);

  if (powerText) {
    ctx.fillStyle = '#7a9691';
    ctx.font = `600 11px ${FONT_STACK}`;
    ctx.fillText(powerText, x + w - pw + 6, y);
  }
}

function drawLandscapePoster(
  ctx: CanvasRenderingContext2D,
  rc: ComputedRanchContext,
  opts: RanchPosterOptions,
  imgs: Map<string, HTMLImageElement | null>
) {
  const W = 1600;
  const H = 1000;
  const isZh = rc.isZh;
  drawBackground(ctx, W, H, imgs.get('./brand/hero_backdrop.webp') ?? null);

  // ================= ROW 1: HEADER (y=24, h=86) =================
  const logo = imgs.get('./brand/logo.webp') ?? null;
  if (logo) {
    ctx.save();
    drawRoundedRect(ctx, 36, 30, 62, 62, 14);
    ctx.clip();
    ctx.drawImage(logo, 36, 30, 62, 62);
    ctx.restore();
  }

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 28px ${FONT_STACK}`;
  ctx.fillText(
    isZh ? '《帕洛斯图志》 · 1.1 存档档案卡' : 'Palpagos Atlas · 1.1 Save Profile',
    112,
    58
  );

  const subParts = [
    rc.worldTitle,
    `Lv.${opts.player.level} ${rc.playerTitle}`,
    isZh ? `第 ${opts.save.worldMeta.inGameDay} 天` : `Day ${opts.save.worldMeta.inGameDay}`,
  ];
  if (rc.guildLabel) subParts.push(rc.guildLabel);
  ctx.fillStyle = '#94a3b8';
  ctx.font = `500 15px ${FONT_STACK}`;
  drawEllipsisText(ctx, subParts.join('  ·  '), 112, 86, 620);

  // Rule pills next to title
  const rules: string[] = [
    isZh
      ? `工人上限 ${opts.save.worldMeta.baseCampWorkerMaxNum ?? 15}`
      : `Workers ${opts.save.worldMeta.baseCampWorkerMaxNum ?? 15}`,
    isZh
      ? `孵蛋 ${opts.save.worldMeta.palEggDefaultHatchingTimeHours ?? 2}h`
      : `Egg ${opts.save.worldMeta.palEggDefaultHatchingTimeHours ?? 2}h`,
  ];
  if (opts.save.worldMeta.savedUsingMod) rules.push('Mod');
  let rx = 740;
  for (const rule of rules) {
    ctx.font = `600 12px ${FONT_STACK}`;
    const rw = ctx.measureText(rule).width + 18;
    if (rx + rw > 960) break;
    drawRoundedRect(ctx, rx, 68, rw, 24, 6);
    ctx.fillStyle = 'rgba(45, 212, 191, 0.1)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#99f6e4';
    ctx.fillText(rule, rx + 9, 84);
    rx += rw + 8;
  }

  // Right 5 Pal Asset Micro-Badges (x=980..1564)
  const assetBadges = [
    { label: isZh ? '总持宠' : 'Total Pals', val: String(rc.totalPals), color: '#f8fafc' },
    { label: isZh ? '4★ 满星' : '4★ Maxed', val: String(rc.fourStarCount), color: '#fcd34d' },
    { label: isZh ? '满300 IV' : '300 IV', val: String(rc.perfectIvCount), color: '#68ffd8' },
    { label: isZh ? '头目/闪光' : 'Alpha/Shiny', val: String(rc.alphaLuckyCount), color: '#c084fc' },
    { label: isZh ? '全局箱' : 'Global Box', val: String(rc.globalBoxCount), color: '#38bdf8' },
  ];
  const abW = 110;
  const abGap = 8;
  const abStart = 1564 - (abW * 5 + abGap * 4);
  assetBadges.forEach((b, i) => {
    const bx = abStart + i * (abW + abGap);
    fillGlassPanel(ctx, bx, 28, abW, 66, 11, {
      fill: 'rgba(13, 24, 27, 0.88)',
      border: 'rgba(148, 179, 174, 0.2)',
    });
    ctx.fillStyle = b.color;
    ctx.font = `700 22px ${FONT_STACK}`;
    const vw = ctx.measureText(b.val).width;
    ctx.fillText(b.val, bx + (abW - vw) / 2, 60);

    ctx.fillStyle = '#8aa5a0';
    ctx.font = `600 11.5px ${FONT_STACK}`;
    const lw = ctx.measureText(b.label).width;
    ctx.fillText(b.label, bx + (abW - lw) / 2, 82);
  });

  // ================= ROW 2: TOWER WALL + PROGRESS (y=114, h=196) =================
  // Left Panel: 8 Tower Boss Badges + World Tree (x=36, w=786, h=196)
  fillGlassPanel(ctx, 36, 114, 786, 196, 14, { topAccent: '#2dd4bf' });

  const towerHeaderTitle = isZh ? '高塔首通与 1.1 招募徽章' : 'Tower Clears & 1.1 Recruits';
  ctx.fillStyle = '#f1f5f9';
  ctx.font = `700 16px ${FONT_STACK}`;
  ctx.fillText(towerHeaderTitle, 56, 144);
  const towerHeaderW = ctx.measureText(towerHeaderTitle).width;

  const towerStatText = isZh
    ? `首通 ${rc.towerCleared}/8  ·  招募 ${rc.towerRecruited}/8`
    : `Clear ${rc.towerCleared}/8  ·  Recruit ${rc.towerRecruited}/8`;
  ctx.fillStyle = '#5eead4';
  ctx.font = `600 13px ${FONT_STACK}`;
  ctx.fillText(towerStatText, 56 + towerHeaderW + 16, 144);

  // World Tree pill on right of panel header
  const wtPillText = isZh
    ? `世界树主线 ${rc.worldTreeDone}/${rc.worldTreeTotal}`
    : `World Tree ${rc.worldTreeDone}/${rc.worldTreeTotal}`;
  ctx.font = `600 12.5px ${FONT_STACK}`;
  const wtPillW = ctx.measureText(wtPillText).width + 44;
  const wtPillX = 36 + 786 - 18 - wtPillW;
  drawRoundedRect(ctx, wtPillX, 125, wtPillW, 28, 14);
  ctx.fillStyle =
    rc.worldTreeDone >= rc.worldTreeTotal ? 'rgba(234, 182, 77, 0.18)' : 'rgba(45, 212, 191, 0.12)';
  ctx.fill();
  ctx.strokeStyle =
    rc.worldTreeDone >= rc.worldTreeTotal ? 'rgba(234, 182, 77, 0.55)' : 'rgba(45, 212, 191, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  const wtImg = imgs.get(rc.speciesMap.get('WorldTreeDragon')?.iconPath ?? '') ?? null;
  drawCircleAvatar(ctx, wtImg, wtPillX + 15, 139, 10, '#eab64d', 1.4, rc.worldTreeDone === 0);
  ctx.fillStyle = rc.worldTreeDone >= rc.worldTreeTotal ? '#fde68a' : '#99f6e4';
  ctx.fillText(wtPillText, wtPillX + 31, 143);

  // 8 Tower portraits evenly spaced
  const tStartX = 56;
  const tColW = (786 - 40) / 8;
  rc.towerStatuses.forEach((tb, idx) => {
    const cx = tStartX + idx * tColW + tColW / 2;
    const cy = 212;
    const sp = rc.speciesMap.get(tb.palId);
    const av = imgs.get(sp?.iconPath ?? '') ?? null;

    const ringColor =
      tb.state === 'recruited'
        ? '#eab64d'
        : tb.state === 'cleared'
          ? '#2dd4bf'
          : 'rgba(148, 179, 174, 0.25)';

    if (tb.state === 'recruited') {
      ctx.beginPath();
      ctx.arc(cx, cy, 34, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(234, 182, 77, 0.35)';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    drawCircleAvatar(ctx, av, cx, cy, 29, ringColor, tb.state === 'locked' ? 1.5 : 2.6, tb.state === 'locked');

    // Status corner dot
    if (tb.state !== 'locked') {
      ctx.beginPath();
      ctx.arc(cx + 21, cy - 21, 9, 0, Math.PI * 2);
      ctx.fillStyle = tb.state === 'recruited' ? '#eab64d' : '#10b981';
      ctx.fill();
      ctx.strokeStyle = '#071012';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#071012';
      ctx.font = `700 11px ${FONT_STACK}`;
      const sym = tb.state === 'recruited' ? '★' : '✓';
      const sw = ctx.measureText(sym).width;
      ctx.fillText(sym, cx + 21 - sw / 2, cy - 17);
    }

    ctx.fillStyle = tb.state === 'locked' ? '#64748b' : '#f1f5f9';
    ctx.font = `600 12.5px ${FONT_STACK}`;
    const nw = ctx.measureText(tb.shortName).width;
    ctx.fillText(tb.shortName, cx - nw / 2, 266);

    const statusLbl =
      tb.state === 'recruited'
        ? isZh
          ? '已招募'
          : 'Recruit'
        : tb.state === 'cleared'
          ? isZh
            ? '已首通'
            : 'Clear'
          : isZh
            ? '未通'
            : 'Locked';
    ctx.fillStyle =
      tb.state === 'recruited' ? '#fcd34d' : tb.state === 'cleared' ? '#5eead4' : '#475569';
    ctx.font = `600 11px ${FONT_STACK}`;
    const slw = ctx.measureText(statusLbl).width;
    ctx.fillText(statusLbl, cx - slw / 2, 286);
  });

  // Right Panel: 5 Progress Bars (x=840, w=724, h=196)
  fillGlassPanel(ctx, 840, 114, 724, 196, 14, { topAccent: '#eab64d' });
  ctx.fillStyle = '#f1f5f9';
  ctx.font = `700 16px ${FONT_STACK}`;
  ctx.fillText(isZh ? '收集、设计图与研究所进度' : 'Collection, Schematics & Research', 860, 144);

  const progRows = [
    {
      icon: imgs.get('./icons/base/palbox.webp') ?? null,
      label: isZh ? '帕鲁图鉴' : 'Paldex Captured',
      val: isZh
        ? `${rc.capturedSpecies} / ${opts.gameData.species.length} · 满12捕 ${rc.twelveMaxed} 种`
        : `${rc.capturedSpecies} / ${opts.gameData.species.length} · 12-Cap ${rc.twelveMaxed}`,
      pct: (rc.capturedSpecies / Math.max(1, opts.gameData.species.length)) * 100,
      accent: '#a78bfa',
    },
    {
      icon: imgs.get('./icons/map/lifmunk_effigy.webp') ?? null,
      label: isZh ? '翠叶鼠雕像' : 'Lifmunk Effigies',
      val: `${rc.relicMatched} / ${rc.relicTotal} (${Math.round((rc.relicMatched / Math.max(1, rc.relicTotal)) * 100)}%)`,
      pct: (rc.relicMatched / Math.max(1, rc.relicTotal)) * 100,
      accent: '#34d399',
    },
    {
      icon: imgs.get('./icons/map/treasure_chest.webp') ?? null,
      label: isZh ? '高阶设计图' : 'High-Tier Schematics',
      val: isZh
        ? `${rc.bpOwned} / ${rc.bpTotal} (传奇 ${rc.bpLegendOwned} · 史诗 ${rc.bpEpicOwned})`
        : `${rc.bpOwned} / ${rc.bpTotal} (Leg ${rc.bpLegendOwned} · Epic ${rc.bpEpicOwned})`,
      pct: (rc.bpOwned / Math.max(1, rc.bpTotal)) * 100,
      accent: '#eab64d',
    },
    {
      icon: imgs.get('./icons/base/buff_lab.webp') ?? null,
      label: isZh ? '帕鲁工作研究所' : 'Pal Labor Research Lab',
      val: `${rc.labCompleted} / ${rc.labTotal} (${Math.round((rc.labCompleted / Math.max(1, rc.labTotal)) * 100)}%)`,
      pct: (rc.labCompleted / Math.max(1, rc.labTotal)) * 100,
      accent: '#2dd4bf',
    },
    {
      icon: imgs.get('./icons/map/fast_travel.webp') ?? null,
      label: isZh ? '全岛传送点' : 'Fast Travel Points',
      val: `${rc.fastTravelDone} / ${rc.fastTravelTotal} (${Math.round((rc.fastTravelDone / Math.max(1, rc.fastTravelTotal)) * 100)}%)`,
      pct: (rc.fastTravelDone / Math.max(1, rc.fastTravelTotal)) * 100,
      accent: '#38bdf8',
    },
  ];
  // 2-column grid for first 4 + full-width bottom bar for 5th (zero cramping!)
  const pColW = 334;
  progRows.slice(0, 4).forEach((row, idx) => {
    const col = idx % 2;
    const r = Math.floor(idx / 2);
    drawProgressRow(
      ctx,
      860 + col * (pColW + 18),
      166 + r * 46,
      pColW,
      row.icon,
      row.label,
      row.val,
      row.pct,
      row.accent
    );
  });
  const fifth = progRows[4]!;
  drawProgressRow(
    ctx,
    860,
    260,
    686,
    fifth.icon,
    fifth.label,
    fifth.val,
    fifth.pct,
    fifth.accent
  );

  // ================= ROW 3: ACTIVE 5-PAL PARTY (y=324, h=350) =================
  const partyPals = rc.partySelection.pals;
  ctx.fillStyle = '#f1f5f9';
  ctx.font = `700 18px ${FONT_STACK}`;
  const partyTitle = rc.partySelection.isRealParty
    ? isZh
      ? `当前随身出战阵容（${partyPals.length} / 5 帕）`
      : `Active Combat Party (${partyPals.length} / 5)`
    : isZh
      ? `仓库主力推荐阵容（${partyPals.length} 帕）`
      : `Top Box Squad (${partyPals.length} Pals)`;
  ctx.fillText(partyTitle, 36, 350);

  if (partyPals.length > 0) {
    const avgLv = Math.round(partyPals.reduce((s, p) => s + p.level, 0) / partyPals.length);
    const maxStar = partyPals.filter((p) => p.condensationStar >= 4).length;
    const avgIvAll = Math.round(
      partyPals.reduce((s, p) => s + getPalAverageIv(p), 0) / partyPals.length
    );
    const partyMeta = isZh
      ? `平均 Lv.${avgLv}  ·  4★ 满星 ${maxStar}/${partyPals.length}  ·  平均个体值 ${avgIvAll}`
      : `Avg Lv.${avgLv}  ·  4★ ${maxStar}/${partyPals.length}  ·  Avg IV ${avgIvAll}`;
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 13.5px ${FONT_STACK}`;
    const mw = ctx.measureText(partyMeta).width;
    ctx.fillText(partyMeta, 1564 - mw, 350);
  }

  const slotW = 294;
  const slotGap = 14.5;
  const slotY = 364;
  const slotH = 310;

  for (let i = 0; i < 5; i++) {
    const sx = 36 + i * (slotW + slotGap);
    const pal = partyPals[i];
    if (!pal) {
      fillGlassPanel(ctx, sx, slotY, slotW, slotH, 14, {
        fill: 'rgba(10, 18, 21, 0.55)',
        border: 'rgba(148, 179, 174, 0.14)',
      });
      ctx.fillStyle = '#475569';
      ctx.font = `600 14px ${FONT_STACK}`;
      const emptyTxt = isZh ? '空编队槽位' : 'Empty Slot';
      const ew = ctx.measureText(emptyTxt).width;
      ctx.fillText(emptyTxt, sx + (slotW - ew) / 2, slotY + slotH / 2);
      continue;
    }

    const sp = rc.speciesMap.get(pal.speciesId);
    const elColor = getPrimaryElementColor(sp);
    fillGlassPanel(ctx, sx, slotY, slotW, slotH, 14, {
      fill: 'rgba(13, 24, 27, 0.94)',
      border: 'rgba(148, 179, 174, 0.24)',
      topAccent: elColor,
    });

    // Avatar + identity
    const av = imgs.get(sp?.iconPath ?? '') ?? null;
    drawCircleAvatar(ctx, av, sx + 44, slotY + 46, 28, elColor, 2.4);

    if (pal.isBoss || pal.isLucky) {
      ctx.beginPath();
      ctx.arc(sx + 65, slotY + 24, 9, 0, Math.PI * 2);
      ctx.fillStyle = pal.isLucky ? '#eab64d' : '#fb7185';
      ctx.fill();
      ctx.fillStyle = '#071012';
      ctx.font = `700 10px ${FONT_STACK}`;
      const bSym = pal.isLucky ? '✦' : 'α';
      ctx.fillText(bSym, sx + 61.5, slotY + 27.5);
    }

    // Elements + Name
    const els = sp?.elements ?? [];
    let nx = sx + 82;
    for (const el of els.slice(0, 2)) {
      const eImg = imgs.get(getElementIcon(el)) ?? null;
      if (eImg) {
        ctx.drawImage(eImg, nx, slotY + 22, 16, 16);
        nx += 19;
      }
    }
    const spName = formatSpeciesDisplayName(pal.speciesId, rc.speciesMap, opts.lang);
    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 16.5px ${FONT_STACK}`;
    drawEllipsisText(ctx, spName, nx, slotY + 36, sx + slotW - 14 - nx);

    // Gender + Level + Stars + conditional Awakening/Mutated
    const gSym = pal.gender === 'Male' ? '♂' : pal.gender === 'Female' ? '♀' : '';
    const stars = formatCondensationStars(pal.condensationStar);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `600 13px ${FONT_STACK}`;
    const lvTxt = `${gSym ? `${gSym} ` : ''}Lv.${pal.level}`;
    ctx.fillText(lvTxt, sx + 82, slotY + 58);

    const lvW = ctx.measureText(lvTxt).width;
    ctx.fillStyle = '#fcd34d';
    ctx.font = `700 12.5px ${FONT_STACK}`;
    ctx.fillText(stars, sx + 88 + lvW, slotY + 58);

    if (pal.awakeningTier > 0 || pal.isMutated) {
      const tagTxt =
        pal.awakeningTier > 0
          ? isZh
            ? `觉醒+${pal.awakeningTier}`
            : `Awk+${pal.awakeningTier}`
          : formatMutationTag(pal.mutationTag, isZh, false);
      ctx.fillStyle = '#5eead4';
      ctx.font = `600 11px ${FONT_STACK}`;
      drawEllipsisText(ctx, tagTxt, sx + 82, slotY + 75, sx + slotW - 14 - (sx + 82));
    }

    // IV mini strip
    drawMiniIvStrip(ctx, sx + 14, slotY + 86, slotW - 28, pal, isZh);

    // 4 Passive pills (2x2 grid)
    const pGap = 7;
    const pW = (slotW - 28 - pGap) / 2;
    const pH = 28;
    const pStartY = slotY + 120;
    for (let k = 0; k < 4; k++) {
      const pid = pal.passiveIds[k];
      const px = sx + 14 + (k % 2) * (pW + pGap);
      const py = pStartY + Math.floor(k / 2) * (pH + 6);
      if (pid) {
        const sk = rc.passiveMap.get(pid);
        const lbl = sk ? (isZh ? sk.nameZh : sk.nameEn) : pid;
        drawPassivePill(ctx, px, py, pW, pH, lbl, sk?.tier, 12.5);
      } else {
        drawRoundedRect(ctx, px, py, pW, pH, 7);
        ctx.fillStyle = 'rgba(148, 179, 174, 0.05)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 179, 174, 0.12)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Divider before Active Skills
    ctx.strokeStyle = 'rgba(148, 179, 174, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sx + 14, slotY + 195);
    ctx.lineTo(sx + slotW - 14, slotY + 195);
    ctx.stroke();

    ctx.fillStyle = '#7a9691';
    ctx.font = `600 11px ${FONT_STACK}`;
    ctx.fillText(isZh ? '装备主动技' : 'Active Skills', sx + 14, slotY + 214);

    const skills = (pal.equippedActiveSkills ?? []).slice(0, 3);
    if (skills.length === 0) {
      ctx.fillStyle = '#475569';
      ctx.font = `500 12px ${FONT_STACK}`;
      ctx.fillText(isZh ? '未记录主动技' : 'No skills recorded', sx + 14, slotY + 238);
    } else {
      skills.forEach((skId, sIdx) => {
        drawSkillNameLine(ctx, sx + 14, slotY + 238 + sIdx * 23, slotW - 28, skId, rc.activeSkillMap, isZh);
      });
    }
  }

  // ================= ROW 4: HALL OF FAME + BASE & STOCK (y=690, h=266) =================
  // Left Panel: Hall of Fame 3 Role Aces (x=36, w=956, h=266)
  fillGlassPanel(ctx, 36, 690, 956, 266, 14, { topAccent: '#a78bfa' });
  ctx.fillStyle = '#f1f5f9';
  ctx.font = `700 16px ${FONT_STACK}`;
  ctx.fillText(isZh ? '仓库三项之最（按玩法定位独立评定 · 物种去重）' : 'Box Hall of Fame (Role-Separated & Deduplicated)', 56, 720);

  const aceSlots: Array<{
    role: 'combat' | 'work' | 'mount';
    title: string;
    accent: string;
    pal: ParsedPalInstance | null;
  }> = [
    {
      role: 'combat',
      title: isZh ? '⚔ 最强战力' : '⚔ Combat Ace',
      accent: '#fb7185',
      pal: rc.hallOfFame.combatAce,
    },
    {
      role: 'work',
      title: isZh ? '⚙ 最强打工' : '⚙ Work Ace',
      accent: '#34d399',
      pal: rc.hallOfFame.workAce,
    },
    {
      role: 'mount',
      title: isZh ? '⚡ 最强坐骑' : '⚡ Mount Ace',
      accent: '#38bdf8',
      pal: rc.hallOfFame.mountAce,
    },
  ];

  const aceW = 298;
  const aceGap = 13;
  aceSlots.forEach((slot, idx) => {
    const ax = 54 + idx * (aceW + aceGap);
    const ay = 736;
    const ah = 204;
    fillGlassPanel(ctx, ax, ay, aceW, ah, 12, {
      fill: 'rgba(9, 17, 20, 0.92)',
      border: 'rgba(148, 179, 174, 0.2)',
    });

    // Role tag pill
    ctx.font = `700 12px ${FONT_STACK}`;
    const rtw = ctx.measureText(slot.title).width + 16;
    drawRoundedRect(ctx, ax + 12, ay + 10, rtw, 22, 6);
    ctx.fillStyle = `${slot.accent}24`;
    ctx.fill();
    ctx.strokeStyle = `${slot.accent}70`;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = slot.accent;
    ctx.fillText(slot.title, ax + 20, ay + 25);

    const pal = slot.pal;
    if (!pal) {
      ctx.fillStyle = '#64748b';
      ctx.font = `500 13px ${FONT_STACK}`;
      ctx.fillText(isZh ? '仓库暂无符合该定位的帕鲁' : 'No matching Pal in box', ax + 16, ay + 106);
      return;
    }

    const sp = rc.speciesMap.get(pal.speciesId);
    const av = imgs.get(sp?.iconPath ?? '') ?? null;
    drawCircleAvatar(ctx, av, ax + 38, ay + 74, 24, slot.accent, 2.2);

    const spName = formatSpeciesDisplayName(pal.speciesId, rc.speciesMap, opts.lang);
    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 16px ${FONT_STACK}`;
    drawEllipsisText(ctx, spName, ax + 72, ay + 66, aceW - 84);

    const stars = formatCondensationStars(pal.condensationStar);
    ctx.fillStyle = '#fcd34d';
    ctx.font = `600 12.5px ${FONT_STACK}`;
    ctx.fillText(`Lv.${pal.level}  ${stars}`, ax + 72, ay + 87);

    // Role-specific key metric line
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 12px ${FONT_STACK}`;
    if (slot.role === 'combat') {
      const ivAvg = getPalAverageIv(pal);
      const awkPart =
        pal.awakeningTier > 0 ? (isZh ? ` · 觉醒+${pal.awakeningTier}` : ` · Awk+${pal.awakeningTier}`) : '';
      ctx.fillStyle = '#6ee7b7';
      drawEllipsisText(
        ctx,
        `IV ${pal.ivs.hp}/${getPalAtkIv(pal)}/${pal.ivs.defense} (AVG ${ivAvg})${awkPart}`,
        ax + 12,
        ay + 118,
        aceW - 24
      );
    } else if (slot.role === 'work') {
      const works = getEffectiveWorkLevels(pal, sp).slice(0, 3);
      let wx = ax + 12;
      const maxX = ax + aceW - 12;
      ctx.font = `600 12px ${FONT_STACK}`;
      for (const w of works) {
        const wt = `${getWorkLabel(w.work, opts.lang)} Lv.${w.level}`;
        const itemW = 18 + ctx.measureText(wt).width;
        if (wx > ax + 12 && wx + itemW > maxX) break;
        const wImg = imgs.get(getWorkIcon(w.work)) ?? null;
        if (wImg) {
          ctx.drawImage(wImg, wx, ay + 105, 16, 16);
          wx += 18;
        }
        ctx.fillStyle = '#a7f3d0';
        drawEllipsisText(ctx, wt, wx, ay + 118, maxX - wx);
        wx += ctx.measureText(wt).width + 10;
      }
    } else {
      const locTxt = formatPalLocationShort(pal, isZh);
      ctx.fillStyle = '#7dd3fc';
      drawEllipsisText(
        ctx,
        isZh
          ? `个体均 ${getPalAverageIv(pal)} · 位置：${locTxt}`
          : `Avg IV ${getPalAverageIv(pal)} · ${locTxt}`,
        ax + 12,
        ay + 118,
        aceW - 24
      );
    }

    // 4 Passives (2x2)
    const pw = (aceW - 24 - 6) / 2;
    for (let k = 0; k < 4; k++) {
      const pid = pal.passiveIds[k];
      const px = ax + 12 + (k % 2) * (pw + 6);
      const py = ay + 130 + Math.floor(k / 2) * 32;
      if (pid) {
        const sk = rc.passiveMap.get(pid);
        drawPassivePill(ctx, px, py, pw, 26, sk ? (isZh ? sk.nameZh : sk.nameEn) : pid, sk?.tier, 12);
      } else {
        drawRoundedRect(ctx, px, py, pw, 26, 6);
        ctx.fillStyle = 'rgba(148, 179, 174, 0.05)';
        ctx.fill();
      }
    }
  });

  // Right Panel: Base Economy & Core Stock (x=1010, w=554, h=266)
  fillGlassPanel(ctx, 1010, 690, 554, 266, 14, { topAccent: '#34d399' });
  ctx.fillStyle = '#f1f5f9';
  ctx.font = `700 16px ${FONT_STACK}`;
  ctx.fillText(
    isZh
      ? `据点产业（${rc.totalBases} 座 · ${rc.totalWorkers} 只在岗）`
      : `Guild Bases (${rc.totalBases} · ${rc.totalWorkers} Workers)`,
    1030,
    720
  );

  // Up to 3 base rows (y=732..824)
  if (rc.baseSummaries.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = `500 13px ${FONT_STACK}`;
    ctx.fillText(isZh ? '当前存档尚未建造公会据点' : 'No guild bases built yet', 1030, 764);
  } else {
    rc.baseSummaries.slice(0, 3).forEach((b, idx) => {
      const by = 732 + idx * 32;
      drawRoundedRect(ctx, 1028, by, 518, 27, 7);
      ctx.fillStyle = 'rgba(9, 17, 20, 0.85)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 179, 174, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const scoreColor = b.score >= 85 ? '#34d399' : b.score >= 70 ? '#eab64d' : '#fb7185';
      ctx.fillStyle = scoreColor;
      ctx.font = `700 12px ${FONT_STACK}`;
      ctx.fillText(isZh ? `${b.score}分` : `${b.score}`, 1038, by + 18);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = `600 12.5px ${FONT_STACK}`;
      drawEllipsisText(ctx, b.name, 1078, by + 18, 165);

      ctx.fillStyle = '#94a3b8';
      ctx.font = `500 11.5px ${FONT_STACK}`;
      drawEllipsisText(
        ctx,
        `${b.workers}/${b.workerMax} · ${b.topOutputText}`,
        1252,
        by + 18,
        284
      );
    });
  }

  // Core stock section (y=834..942)
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `700 13px ${FONT_STACK}`;
  ctx.fillText(
    isZh ? '存档核心库存（背包 + 公会箱 + 据点箱）' : 'Live Core Inventory (Bag + Guild + Base Chests)',
    1030,
    850
  );

  const stW = 166;
  const stGap = 10;
  rc.stockHighlights.forEach((st, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const sx = 1028 + col * (stW + stGap);
    const sy = 860 + row * 43;
    drawRoundedRect(ctx, sx, sy, stW, 37, 8);
    ctx.fillStyle = 'rgba(9, 17, 20, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 179, 174, 0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const ic = imgs.get(st.iconPath) ?? null;
    if (ic) ctx.drawImage(ic, sx + 8, sy + 7, 22, 22);

    ctx.fillStyle = '#94a3b8';
    ctx.font = `500 11px ${FONT_STACK}`;
    drawEllipsisText(ctx, st.label, sx + 36, sy + 16, stW - 44);

    ctx.fillStyle = st.accent;
    ctx.font = `700 13.5px ${FONT_STACK}`;
    drawEllipsisText(ctx, st.qtyText, sx + 36, sy + 32, stW - 44);
  });

  // ================= FOOTER (y=966..990) =================
  const ver = opts.appVersion ?? '1.0.0';
  ctx.fillStyle = '#64748b';
  ctx.font = `500 13px ${FONT_STACK}`;
  ctx.fillText(
    isZh ? `帕洛斯图志 · Palpagos Atlas v${ver}` : `Palpagos Atlas v${ver}`,
    36,
    982
  );
  const footRight = `${isZh ? '档案快照' : 'Snapshot'} · ${formatDateToday()}`;
  const frw = ctx.measureText(footRight).width;
  ctx.fillText(footRight, W - 36 - frw, 982);
}

function drawPortraitPoster(
  ctx: CanvasRenderingContext2D,
  rc: ComputedRanchContext,
  opts: RanchPosterOptions,
  imgs: Map<string, HTMLImageElement | null>
) {
  const W = 1080;
  const H = 1620;
  const isZh = rc.isZh;
  drawBackground(ctx, W, H, imgs.get('./brand/hero_backdrop.webp') ?? null);

  // ================= HEADER (y=24..144) =================
  const logo = imgs.get('./brand/logo.webp') ?? null;
  if (logo) {
    ctx.save();
    drawRoundedRect(ctx, 36, 28, 60, 60, 14);
    ctx.clip();
    ctx.drawImage(logo, 36, 28, 60, 60);
    ctx.restore();
  }

  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 28px ${FONT_STACK}`;
  ctx.fillText(
    isZh ? '《帕洛斯图志》 · 1.1 存档档案卡' : 'Palpagos Atlas · 1.1 Save Profile',
    110,
    56
  );

  const subLine = [
    rc.worldTitle,
    `Lv.${opts.player.level} ${rc.playerTitle}`,
    isZh ? `第 ${opts.save.worldMeta.inGameDay} 天` : `Day ${opts.save.worldMeta.inGameDay}`,
    rc.guildLabel,
  ]
    .filter(Boolean)
    .join('  ·  ');
  ctx.fillStyle = '#94a3b8';
  ctx.font = `500 15px ${FONT_STACK}`;
  drawEllipsisText(ctx, subLine, 110, 82, 920);

  // 5 Asset strip pills (y=100, h=46)
  const assetBadges = [
    { label: isZh ? '总持宠' : 'Pals', val: String(rc.totalPals), color: '#f8fafc' },
    { label: isZh ? '4★ 满星' : '4★', val: String(rc.fourStarCount), color: '#fcd34d' },
    { label: isZh ? '满300 IV' : '300 IV', val: String(rc.perfectIvCount), color: '#68ffd8' },
    { label: isZh ? '头目/闪光' : 'Alpha/Shiny', val: String(rc.alphaLuckyCount), color: '#c084fc' },
    { label: isZh ? '全局箱' : 'Global', val: String(rc.globalBoxCount), color: '#38bdf8' },
  ];
  const abW = 193;
  const abGap = 10.5;
  assetBadges.forEach((b, i) => {
    const bx = 36 + i * (abW + abGap);
    fillGlassPanel(ctx, bx, 100, abW, 44, 10, { fill: 'rgba(13, 24, 27, 0.88)' });
    ctx.fillStyle = '#8aa5a0';
    ctx.font = `600 12.5px ${FONT_STACK}`;
    ctx.fillText(b.label, bx + 14, 127);

    ctx.fillStyle = b.color;
    ctx.font = `700 19px ${FONT_STACK}`;
    const vw = ctx.measureText(b.val).width;
    ctx.fillText(b.val, bx + abW - 14 - vw, 129);
  });

  // ================= TOWER WALL + PROGRESS (y=158, h=300) =================
  fillGlassPanel(ctx, 36, 158, 1008, 300, 14, { topAccent: '#2dd4bf' });
  ctx.fillStyle = '#f1f5f9';
  ctx.font = `700 16px ${FONT_STACK}`;
  ctx.fillText(isZh ? '高塔首通与 1.1 招募徽章' : 'Tower Clears & 1.1 Recruits', 56, 188);

  const tMeta = isZh
    ? `首通 ${rc.towerCleared}/8  ·  招募 ${rc.towerRecruited}/8  ·  世界树 ${rc.worldTreeDone}/${rc.worldTreeTotal}`
    : `Clear ${rc.towerCleared}/8  ·  Recruit ${rc.towerRecruited}/8  ·  World Tree ${rc.worldTreeDone}/${rc.worldTreeTotal}`;
  ctx.fillStyle = '#5eead4';
  ctx.font = `600 13.5px ${FONT_STACK}`;
  const tmw = ctx.measureText(tMeta).width;
  ctx.fillText(tMeta, 1024 - tmw, 188);

  const tColW = 968 / 8;
  rc.towerStatuses.forEach((tb, idx) => {
    const cx = 56 + idx * tColW + tColW / 2;
    const cy = 236;
    const sp = rc.speciesMap.get(tb.palId);
    const av = imgs.get(sp?.iconPath ?? '') ?? null;
    const ringColor =
      tb.state === 'recruited'
        ? '#eab64d'
        : tb.state === 'cleared'
          ? '#2dd4bf'
          : 'rgba(148, 179, 174, 0.25)';

    drawCircleAvatar(ctx, av, cx, cy, 27, ringColor, tb.state === 'locked' ? 1.5 : 2.5, tb.state === 'locked');
    if (tb.state !== 'locked') {
      ctx.beginPath();
      ctx.arc(cx + 20, cy - 20, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = tb.state === 'recruited' ? '#eab64d' : '#10b981';
      ctx.fill();
      ctx.fillStyle = '#071012';
      ctx.font = `700 10.5px ${FONT_STACK}`;
      const sym = tb.state === 'recruited' ? '★' : '✓';
      const sw = ctx.measureText(sym).width;
      ctx.fillText(sym, cx + 20 - sw / 2, cy - 16.5);
    }

    ctx.fillStyle = tb.state === 'locked' ? '#64748b' : '#f1f5f9';
    ctx.font = `600 12px ${FONT_STACK}`;
    const nw = ctx.measureText(tb.shortName).width;
    ctx.fillText(tb.shortName, cx - nw / 2, 282);
  });

  // Divider inside panel
  ctx.strokeStyle = 'rgba(148, 179, 174, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(56, 298);
  ctx.lineTo(1024, 298);
  ctx.stroke();

  // 5 Progress rows (2x2 + 1 full)
  const pRows = [
    {
      icon: imgs.get('./icons/base/palbox.webp') ?? null,
      label: isZh ? '帕鲁图鉴' : 'Paldex',
      val: isZh
        ? `${rc.capturedSpecies}/${opts.gameData.species.length} · 满12捕 ${rc.twelveMaxed}`
        : `${rc.capturedSpecies}/${opts.gameData.species.length} · 12-Cap ${rc.twelveMaxed}`,
      pct: (rc.capturedSpecies / Math.max(1, opts.gameData.species.length)) * 100,
      accent: '#a78bfa',
    },
    {
      icon: imgs.get('./icons/map/lifmunk_effigy.webp') ?? null,
      label: isZh ? '翠叶鼠雕像' : 'Lifmunk Effigies',
      val: `${rc.relicMatched} / ${rc.relicTotal}`,
      pct: (rc.relicMatched / Math.max(1, rc.relicTotal)) * 100,
      accent: '#34d399',
    },
    {
      icon: imgs.get('./icons/map/treasure_chest.webp') ?? null,
      label: isZh ? '高阶设计图' : 'Schematics',
      val: isZh
        ? `${rc.bpOwned}/${rc.bpTotal} (传${rc.bpLegendOwned}·史${rc.bpEpicOwned})`
        : `${rc.bpOwned}/${rc.bpTotal} (L${rc.bpLegendOwned}·E${rc.bpEpicOwned})`,
      pct: (rc.bpOwned / Math.max(1, rc.bpTotal)) * 100,
      accent: '#eab64d',
    },
    {
      icon: imgs.get('./icons/base/buff_lab.webp') ?? null,
      label: isZh ? '帕鲁工作研究所' : 'Research Lab',
      val: `${rc.labCompleted} / ${rc.labTotal}`,
      pct: (rc.labCompleted / Math.max(1, rc.labTotal)) * 100,
      accent: '#2dd4bf',
    },
    {
      icon: imgs.get('./icons/map/fast_travel.webp') ?? null,
      label: isZh ? '全岛传送点' : 'Fast Travel Points',
      val: `${rc.fastTravelDone} / ${rc.fastTravelTotal} (${Math.round((rc.fastTravelDone / Math.max(1, rc.fastTravelTotal)) * 100)}%)`,
      pct: (rc.fastTravelDone / Math.max(1, rc.fastTravelTotal)) * 100,
      accent: '#38bdf8',
    },
  ];
  const pw2 = 474;
  pRows.slice(0, 4).forEach((row, idx) => {
    const col = idx % 2;
    const r = Math.floor(idx / 2);
    drawProgressRow(ctx, 56 + col * (pw2 + 20), 316 + r * 44, pw2, row.icon, row.label, row.val, row.pct, row.accent);
  });
  drawProgressRow(ctx, 56, 408, 968, pRows[4]!.icon, pRows[4]!.label, pRows[4]!.val, pRows[4]!.pct, pRows[4]!.accent);

  // ================= ACTIVE 5-PAL PARTY (5 compact horizontal strips, y=474..960) =================
  const partyPals = rc.partySelection.pals;
  ctx.fillStyle = '#f1f5f9';
  ctx.font = `700 18px ${FONT_STACK}`;
  ctx.fillText(
    rc.partySelection.isRealParty
      ? isZh
        ? `当前随身出战阵容（${partyPals.length} / 5 帕）`
        : `Active Combat Party (${partyPals.length} / 5)`
      : isZh
        ? `仓库主力推荐阵容（${partyPals.length} 帕）`
        : `Top Box Squad (${partyPals.length} Pals)`,
    36,
    500
  );

  for (let i = 0; i < 5; i++) {
    const ry = 514 + i * 88;
    const rh = 80;
    const pal = partyPals[i];
    if (!pal) {
      fillGlassPanel(ctx, 36, ry, 1008, rh, 12, { fill: 'rgba(10, 18, 21, 0.5)' });
      ctx.fillStyle = '#475569';
      ctx.font = `600 13.5px ${FONT_STACK}`;
      ctx.fillText(isZh ? '空编队槽位' : 'Empty Slot', 56, ry + 45);
      continue;
    }

    const sp = rc.speciesMap.get(pal.speciesId);
    const elColor = getPrimaryElementColor(sp);
    fillGlassPanel(ctx, 36, ry, 1008, rh, 12, {
      fill: 'rgba(13, 24, 27, 0.94)',
      border: 'rgba(148, 179, 174, 0.22)',
    });
    // Left color bar
    ctx.save();
    drawRoundedRect(ctx, 36, ry, 1008, rh, 12);
    ctx.clip();
    ctx.fillStyle = elColor;
    ctx.fillRect(36, ry, 4, rh);
    ctx.restore();

    const av = imgs.get(sp?.iconPath ?? '') ?? null;
    drawCircleAvatar(ctx, av, 82, ry + 40, 27, elColor, 2.2);

    // Name + elements
    let nx = 122;
    for (const el of (sp?.elements ?? []).slice(0, 2)) {
      const eImg = imgs.get(getElementIcon(el)) ?? null;
      if (eImg) {
        ctx.drawImage(eImg, nx, ry + 18, 15, 15);
        nx += 18;
      }
    }
    const spName = formatSpeciesDisplayName(pal.speciesId, rc.speciesMap, opts.lang);
    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 16px ${FONT_STACK}`;
    drawEllipsisText(ctx, spName, nx, ry + 31, 180 - (nx - 122));

    const gSym = pal.gender === 'Male' ? '♂' : pal.gender === 'Female' ? '♀' : '';
    const stars = formatCondensationStars(pal.condensationStar);
    const lvTxt = `${gSym ? `${gSym} ` : ''}Lv.${pal.level}`;
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `600 12.5px ${FONT_STACK}`;
    ctx.fillText(lvTxt, 122, ry + 54);
    const lvW = ctx.measureText(lvTxt).width;
    ctx.fillStyle = '#fcd34d';
    ctx.fillText(stars, 122 + lvW + 8, ry + 54);

    // IV strip in center-left (x=312..498)
    drawMiniIvStrip(ctx, 310, ry + 26, 186, pal, isZh);

    // 4 Passives (2x2 at x=514..796)
    const pW = 136;
    for (let k = 0; k < 4; k++) {
      const pid = pal.passiveIds[k];
      const px = 514 + (k % 2) * (pW + 6);
      const py = ry + 11 + Math.floor(k / 2) * 31;
      if (pid) {
        const sk = rc.passiveMap.get(pid);
        drawPassivePill(ctx, px, py, pW, 26, sk ? (isZh ? sk.nameZh : sk.nameEn) : pid, sk?.tier, 12);
      } else {
        drawRoundedRect(ctx, px, py, pW, 26, 6);
        ctx.fillStyle = 'rgba(148, 179, 174, 0.05)';
        ctx.fill();
      }
    }

    // 3 Active Skills on right (x=808..1028)
    (pal.equippedActiveSkills ?? []).slice(0, 3).forEach((skId, sIdx) => {
      drawSkillNameLine(ctx, 810, ry + 24 + sIdx * 21, 218, skId, rc.activeSkillMap, isZh);
    });
  }

  // ================= HALL OF FAME (3 columns, y=972..1260) =================
  ctx.fillStyle = '#f1f5f9';
  ctx.font = `700 18px ${FONT_STACK}`;
  ctx.fillText(
    isZh ? '仓库三项之最（按定位评定 · 物种去重）' : 'Box Hall of Fame (Role-Separated)',
    36,
    996
  );

  const aceSlots = [
    { role: 'combat' as const, title: isZh ? '⚔ 最强战力' : '⚔ Combat Ace', accent: '#fb7185', pal: rc.hallOfFame.combatAce },
    { role: 'work' as const, title: isZh ? '⚙ 最强打工' : '⚙ Work Ace', accent: '#34d399', pal: rc.hallOfFame.workAce },
    { role: 'mount' as const, title: isZh ? '⚡ 最强坐骑' : '⚡ Mount Ace', accent: '#38bdf8', pal: rc.hallOfFame.mountAce },
  ];

  const aceW = 326;
  const aceGap = 15;
  aceSlots.forEach((slot, idx) => {
    const ax = 36 + idx * (aceW + aceGap);
    const ay = 1010;
    const ah = 248;
    fillGlassPanel(ctx, ax, ay, aceW, ah, 14, { topAccent: slot.accent });

    ctx.fillStyle = slot.accent;
    ctx.font = `700 13px ${FONT_STACK}`;
    ctx.fillText(slot.title, ax + 16, ay + 28);

    const pal = slot.pal;
    if (!pal) {
      ctx.fillStyle = '#64748b';
      ctx.font = `500 13px ${FONT_STACK}`;
      ctx.fillText(isZh ? '暂无符合定位帕鲁' : 'No matching Pal', ax + 16, ay + 120);
      return;
    }

    const sp = rc.speciesMap.get(pal.speciesId);
    const av = imgs.get(sp?.iconPath ?? '') ?? null;
    drawCircleAvatar(ctx, av, ax + 44, ay + 74, 27, slot.accent, 2.2);

    const spName = formatSpeciesDisplayName(pal.speciesId, rc.speciesMap, opts.lang);
    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 17px ${FONT_STACK}`;
    drawEllipsisText(ctx, spName, ax + 82, ay + 66, aceW - 96);

    const stars = formatCondensationStars(pal.condensationStar);
    ctx.fillStyle = '#fcd34d';
    ctx.font = `600 13px ${FONT_STACK}`;
    ctx.fillText(`Lv.${pal.level}  ${stars}`, ax + 82, ay + 88);

    // Role summary
    if (slot.role === 'combat') {
      drawMiniIvStrip(ctx, ax + 16, ay + 114, aceW - 32, pal, isZh);
    } else if (slot.role === 'work') {
      const works = getEffectiveWorkLevels(pal, sp).slice(0, 3);
      let wx = ax + 16;
      const maxX = ax + aceW - 14;
      ctx.font = `600 12.5px ${FONT_STACK}`;
      for (const w of works) {
        const wt = `${getWorkLabel(w.work, opts.lang)} Lv.${w.level}`;
        const itemW = 19 + ctx.measureText(wt).width;
        if (wx > ax + 16 && wx + itemW > maxX) break;
        const wImg = imgs.get(getWorkIcon(w.work)) ?? null;
        if (wImg) {
          ctx.drawImage(wImg, wx, ay + 118, 16, 16);
          wx += 19;
        }
        ctx.fillStyle = '#a7f3d0';
        drawEllipsisText(ctx, wt, wx, ay + 131, maxX - wx);
        wx += ctx.measureText(wt).width + 10;
      }
    } else {
      ctx.fillStyle = '#7dd3fc';
      ctx.font = `600 13px ${FONT_STACK}`;
      drawEllipsisText(
        ctx,
        `IV ${pal.ivs.hp}/${getPalAtkIv(pal)}/${pal.ivs.defense}  ·  ${formatPalLocationShort(pal, isZh)}`,
        ax + 16,
        ay + 131,
        aceW - 32
      );
    }

    // 4 Passives (2x2)
    const pW = (aceW - 32 - 8) / 2;
    for (let k = 0; k < 4; k++) {
      const pid = pal.passiveIds[k];
      const px = ax + 16 + (k % 2) * (pW + 8);
      const py = ay + 158 + Math.floor(k / 2) * 38;
      if (pid) {
        const sk = rc.passiveMap.get(pid);
        drawPassivePill(ctx, px, py, pW, 30, sk ? (isZh ? sk.nameZh : sk.nameEn) : pid, sk?.tier, 12.5);
      } else {
        drawRoundedRect(ctx, px, py, pW, 30, 7);
        ctx.fillStyle = 'rgba(148, 179, 174, 0.05)';
        ctx.fill();
      }
    }
  });

  // ================= BASE ECONOMY + CORE STOCK (y=1274, h=296) =================
  // Left: Guild Bases (x=36, w=510, h=296)
  fillGlassPanel(ctx, 36, 1274, 510, 296, 14, { topAccent: '#34d399' });
  ctx.fillStyle = '#f1f5f9';
  ctx.font = `700 16px ${FONT_STACK}`;
  ctx.fillText(
    isZh
      ? `据点产业（${rc.totalBases} 座 · ${rc.totalWorkers} 只在岗）`
      : `Guild Bases (${rc.totalBases} · ${rc.totalWorkers} Workers)`,
    56,
    1306
  );

  if (rc.baseSummaries.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = `500 13.5px ${FONT_STACK}`;
    ctx.fillText(isZh ? '尚未建造公会据点' : 'No guild bases built', 56, 1360);
  } else {
    rc.baseSummaries.slice(0, 4).forEach((b, idx) => {
      const by = 1322 + idx * 58;
      drawRoundedRect(ctx, 54, by, 474, 50, 9);
      ctx.fillStyle = 'rgba(9, 17, 20, 0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 179, 174, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const scoreColor = b.score >= 85 ? '#34d399' : b.score >= 70 ? '#eab64d' : '#fb7185';
      ctx.fillStyle = scoreColor;
      ctx.font = `700 14px ${FONT_STACK}`;
      ctx.fillText(isZh ? `${b.score}分` : `${b.score}`, 66, by + 23);

      ctx.fillStyle = '#f1f5f9';
      ctx.font = `600 13.5px ${FONT_STACK}`;
      drawEllipsisText(ctx, b.name, 114, by + 23, 290);

      ctx.fillStyle = '#94a3b8';
      ctx.font = `600 12px ${FONT_STACK}`;
      const wStr = `${b.workers}/${b.workerMax}`;
      const ww = ctx.measureText(wStr).width;
      ctx.fillText(wStr, 516 - ww, by + 23);

      ctx.fillStyle = '#7a9691';
      ctx.font = `500 11.5px ${FONT_STACK}`;
      drawEllipsisText(ctx, b.topOutputText, 66, by + 42, 446);
    });
  }

  // Right: Core Stock 2x3 Grid (x=564, w=480, h=296)
  fillGlassPanel(ctx, 564, 1274, 480, 296, 14, { topAccent: '#eab64d' });
  ctx.fillStyle = '#f1f5f9';
  ctx.font = `700 16px ${FONT_STACK}`;
  ctx.fillText(
    isZh ? '核心库存（背包 + 公会箱 + 据点箱）' : 'Live Core Inventory',
    584,
    1306
  );

  const stW = 216;
  const stGap = 12;
  rc.stockHighlights.forEach((st, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const sx = 582 + col * (stW + stGap);
    const sy = 1326 + row * 76;
    drawRoundedRect(ctx, sx, sy, stW, 66, 10);
    ctx.fillStyle = 'rgba(9, 17, 20, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 179, 174, 0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const ic = imgs.get(st.iconPath) ?? null;
    if (ic) ctx.drawImage(ic, sx + 12, sy + 18, 30, 30);

    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 12.5px ${FONT_STACK}`;
    drawEllipsisText(ctx, st.label, sx + 52, sy + 27, stW - 62);

    ctx.fillStyle = st.accent;
    ctx.font = `700 19px ${FONT_STACK}`;
    drawEllipsisText(ctx, st.qtyText, sx + 52, sy + 53, stW - 62);
  });

  // ================= FOOTER (y=1584..1610) =================
  const ver = opts.appVersion ?? '1.0.0';
  ctx.fillStyle = '#64748b';
  ctx.font = `500 13.5px ${FONT_STACK}`;
  ctx.fillText(
    isZh ? `帕洛斯图志 · Palpagos Atlas v${ver}` : `Palpagos Atlas v${ver}`,
    36,
    1600
  );
  const footRight = `${isZh ? '档案快照' : 'Snapshot'} · ${formatDateToday()}`;
  const frw = ctx.measureText(footRight).width;
  ctx.fillText(footRight, W - 36 - frw, 1600);
}

export async function renderRanchPoster(opts: RanchPosterOptions): Promise<{
  dataUrl: string;
  width: number;
  height: number;
}> {
  const rc = buildRanchContext(opts);
  const imgs = await preloadRanchAssets(rc);

  const width = opts.layout === 'landscape' ? 1600 : 1080;
  const height = opts.layout === 'landscape' ? 1000 : 1620;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  if (opts.layout === 'landscape') {
    drawLandscapePoster(ctx, rc, opts, imgs);
  } else {
    drawPortraitPoster(ctx, rc, opts, imgs);
  }

  const dataUrl = canvas.toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;
  return {
    dataUrl,
    width,
    height,
  };
}

/**
 * 16:9 单宠毕业展示卡（1200 × 675），专门用于展示单只成品战斗宠 / 打工宠 / 坐骑。
 */
export async function renderSinglePalCard(opts: SinglePalCardOptions): Promise<{
  dataUrl: string;
  width: number;
  height: number;
}> {
  const { pal, save, player, gameData, lang, hidePrivacy } = opts;
  const isZh = lang === 'zh';
  const speciesMap = buildSpeciesLookup(gameData.species);
  const passiveMap = new Map(gameData.passives.map((p) => [p.id, p]));
  const activeSkillMap = buildActiveSkillLookup(gameData.activeSkills);

  const sp = speciesMap.get(pal.speciesId);
  const elColor = getPrimaryElementColor(sp);
  const works = getEffectiveWorkLevels(pal, sp);
  const role = detectPalRole(pal, passiveMap, sp);

  const roleMeta: Record<typeof role, { zh: string; en: string; color: string }> = {
    combat: { zh: '⚔ 战斗主力', en: '⚔ Combat Build', color: '#fb7185' },
    work: { zh: '⚙ 据点打工', en: '⚙ Base Worker', color: '#34d399' },
    mount: { zh: '⚡ 极速坐骑', en: '⚡ Mount Build', color: '#38bdf8' },
    support: { zh: '✦ 光环挂件', en: '✦ Support Aura', color: '#c084fc' },
    breed: { zh: '🧬 培育种宠', en: '🧬 Breeding Stock', color: '#eab64d' },
  };
  const rm = roleMeta[role];

  const preloadPaths = new Set<string>([
    './brand/hero_backdrop.webp',
    './brand/logo.webp',
  ]);
  if (sp?.iconPath) preloadPaths.add(sp.iconPath);
  for (const el of sp?.elements ?? []) preloadPaths.add(getElementIcon(el));
  for (const w of works) preloadPaths.add(getWorkIcon(w.work));
  for (const skId of (pal.equippedActiveSkills ?? []).slice(0, 3)) {
    const sk = lookupActiveSkill(activeSkillMap, skId);
    if (sk?.element && sk.element !== 'None') preloadPaths.add(getElementIcon(sk.element));
  }
  const imgs = new Map(
    await Promise.all([...preloadPaths].map(async (p) => [p, await loadImageSafe(p)] as const))
  );

  const W = 1200;
  const H = 675;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  drawBackground(ctx, W, H, imgs.get('./brand/hero_backdrop.webp') ?? null, `${elColor}26`);

  // Radial spotlight behind left Pal portrait
  const spot = ctx.createRadialGradient(236, 260, 15, 236, 260, 260);
  spot.addColorStop(0, `${elColor}36`);
  spot.addColorStop(0.65, `${elColor}0e`);
  spot.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, 500, H);

  // ================= LEFT HERO PANEL (x=32, y=28, w=408, h=598) =================
  fillGlassPanel(ctx, 32, 28, 408, 598, 18, {
    fill: 'rgba(11, 20, 23, 0.90)',
    border: `${elColor}50`,
    topAccent: elColor,
  });

  // Top role + location pills
  ctx.font = `700 13px ${FONT_STACK}`;
  const rtw = ctx.measureText(isZh ? rm.zh : rm.en).width + 20;
  drawRoundedRect(ctx, 50, 48, rtw, 26, 8);
  ctx.fillStyle = `${rm.color}22`;
  ctx.fill();
  ctx.strokeStyle = `${rm.color}70`;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.fillStyle = rm.color;
  ctx.fillText(isZh ? rm.zh : rm.en, 60, 65);

  const locTxt = formatPalLocationShort(pal, isZh);
  ctx.font = `600 12.5px ${FONT_STACK}`;
  const lw = ctx.measureText(locTxt).width + 18;
  drawRoundedRect(ctx, 422 - lw, 48, lw, 26, 8);
  ctx.fillStyle = 'rgba(148, 179, 174, 0.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 179, 174, 0.28)';
  ctx.stroke();
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(locTxt, 422 - lw + 9, 65);

  // Giant Hero Portrait
  const av = imgs.get(sp?.iconPath ?? '') ?? null;
  ctx.beginPath();
  ctx.arc(236, 206, 108, 0, Math.PI * 2);
  ctx.strokeStyle = `${elColor}30`;
  ctx.lineWidth = 8;
  ctx.stroke();
  drawCircleAvatar(ctx, av, 236, 206, 98, elColor, 3.5);

  // Level badge over bottom of portrait
  const gSym = pal.gender === 'Male' ? '♂ ' : pal.gender === 'Female' ? '♀ ' : '';
  const lvBadge = `${gSym}Lv.${pal.level}`;
  ctx.font = `700 15px ${FONT_STACK}`;
  const lbw = ctx.measureText(lvBadge).width + 24;
  drawRoundedRect(ctx, 236 - lbw / 2, 288, lbw, 28, 14);
  ctx.fillStyle = '#081113';
  ctx.fill();
  ctx.strokeStyle = elColor;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(lvBadge, 236 - lbw / 2 + 12, 307);

  // Species Name + custom nickname (mask custom nickname when hidePrivacy is enabled)
  const spDisplayName = formatSpeciesDisplayName(pal.speciesId, speciesMap, lang);
  const customNick = hidePrivacy ? '' : pal.nickname?.trim();
  const mainTitle = customNick && customNick !== spDisplayName ? customNick : spDisplayName;
  ctx.fillStyle = '#f8fafc';
  ctx.font = `700 30px ${FONT_STACK}`;
  const mtw = Math.min(368, ctx.measureText(mainTitle).width);
  drawEllipsisText(ctx, mainTitle, 236 - mtw / 2, 356, 368);

  let nextY = 382;
  if (customNick && customNick !== spDisplayName) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 14px ${FONT_STACK}`;
    const subw = Math.min(360, ctx.measureText(spDisplayName).width);
    drawEllipsisText(ctx, spDisplayName, 236 - subw / 2, nextY, 360);
    nextY += 24;
  }

  // Elements row centered
  const els = sp?.elements ?? [];
  if (els.length > 0) {
    const elChipW = els.reduce((sum, el) => {
      ctx.font = `600 13px ${FONT_STACK}`;
      return sum + 24 + ctx.measureText(getElementLabel(el, lang)).width + 18;
    }, 0) + (els.length - 1) * 8;
    let ex = 236 - elChipW / 2;
    for (const el of els) {
      const lbl = getElementLabel(el, lang);
      ctx.font = `600 13px ${FONT_STACK}`;
      const cw = 24 + ctx.measureText(lbl).width + 18;
      const chipColor = ELEMENT_META[el]?.color ?? '#94a3b8';
      drawRoundedRect(ctx, ex, nextY - 12, cw, 24, 12);
      ctx.fillStyle = `${chipColor}20`;
      ctx.fill();
      ctx.strokeStyle = `${chipColor}55`;
      ctx.lineWidth = 1;
      ctx.stroke();
      const eImg = imgs.get(getElementIcon(el)) ?? null;
      if (eImg) ctx.drawImage(eImg, ex + 8, nextY - 8, 16, 16);
      ctx.fillStyle = '#f1f5f9';
      ctx.fillText(lbl, ex + 28, nextY + 4);
      ex += cw + 8;
    }
    nextY += 32;
  }

  // Stars + special badges (Alpha / Lucky / Awaken > 0 / Mutated)
  const stars = formatCondensationStars(pal.condensationStar);
  ctx.fillStyle = '#fcd34d';
  ctx.font = `700 22px ${FONT_STACK}`;
  const stw = ctx.measureText(stars).width;
  ctx.fillText(stars, 236 - stw / 2, nextY + 4);
  nextY += 26;

  const specialTags: Array<{ text: string; color: string }> = [];
  if (pal.awakeningTier > 0) {
    specialTags.push({
      text: isZh ? `觉醒 +${pal.awakeningTier}` : `Awaken +${pal.awakeningTier}`,
      color: '#fcd34d',
    });
  }
  if (pal.isMutated) {
    specialTags.push({
      text: formatMutationTag(pal.mutationTag, isZh, true),
      color: '#34d399',
    });
  }
  if (pal.isBoss) specialTags.push({ text: isZh ? '头目 Alpha' : 'Alpha Boss', color: '#fb7185' });
  if (pal.isLucky) specialTags.push({ text: isZh ? '✦ 闪光' : '✦ Lucky', color: '#fde047' });
  if (sp?.isNocturnal) specialTags.push({ text: isZh ? '🌙 原生夜行' : '🌙 Nocturnal', color: '#a78bfa' });

  if (specialTags.length > 0) {
    const shownTags = specialTags.slice(0, 3);
    ctx.font = `600 11.5px ${FONT_STACK}`;
    const maxPanelRight = 422;
    const totalW =
      shownTags.reduce((s, t) => s + Math.min(130, ctx.measureText(t.text).width + 16), 0) +
      (shownTags.length - 1) * 6;
    let tx = Math.max(48, 236 - totalW / 2);
    for (const tag of shownTags) {
      const avail = maxPanelRight - tx;
      if (avail < 36) break;
      const tw = Math.min(avail, Math.min(130, ctx.measureText(tag.text).width + 16));
      drawRoundedRect(ctx, tx, nextY, tw, 22, 6);
      ctx.fillStyle = `${tag.color}20`;
      ctx.fill();
      ctx.strokeStyle = `${tag.color}60`;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = tag.color;
      drawEllipsisText(ctx, tag.text, tx + 8, nextY + 15, tw - 16);
      tx += tw + 6;
    }
  }

  // Work suitability footer strip inside Left Panel (y=516..608)
  ctx.strokeStyle = 'rgba(148, 179, 174, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(52, 514);
  ctx.lineTo(420, 514);
  ctx.stroke();

  ctx.fillStyle = '#8aa5a0';
  ctx.font = `600 12px ${FONT_STACK}`;
  ctx.fillText(
    isZh ? '工作适应性（含满星 +1 与技能书加成）' : 'Work Suitability (incl. 4★ +1 & Books)',
    52,
    536
  );

  let wx = 52;
  let wy = 550;
  let rowIdx = 0;
  const maxWorkRight = 422;
  for (let wi = 0; wi < works.length; wi++) {
    const w = works[wi];
    const label = `${getWorkLabel(w.work, lang)} ${w.level}`;
    ctx.font = `600 12.5px ${FONT_STACK}`;
    const chipW = 24 + ctx.measureText(label).width + 14;
    const remainingAfter = works.length - wi - 1;
    const reserveOverflow = rowIdx === 1 && remainingAfter > 0 ? 44 : 0;
    if (wx > 52 && wx + chipW + reserveOverflow > maxWorkRight) {
      if (rowIdx === 0) {
        rowIdx = 1;
        wx = 52;
        wy += 32;
      } else {
        const overflowTxt = `+${works.length - wi}`;
        const ovW = ctx.measureText(overflowTxt).width + 16;
        if (wx + ovW <= maxWorkRight) {
          drawRoundedRect(ctx, wx, wy, ovW, 26, 7);
          ctx.fillStyle = 'rgba(45, 212, 191, 0.14)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(45, 212, 191, 0.36)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = '#99f6e4';
          ctx.fillText(overflowTxt, wx + 8, wy + 17);
        }
        break;
      }
    }
    drawRoundedRect(ctx, wx, wy, chipW, 26, 7);
    ctx.fillStyle = 'rgba(148, 179, 174, 0.1)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 179, 174, 0.24)';
    ctx.lineWidth = 1;
    ctx.stroke();
    const wImg = imgs.get(getWorkIcon(w.work)) ?? null;
    if (wImg) ctx.drawImage(wImg, wx + 6, wy + 5, 16, 16);
    ctx.fillStyle = w.level >= 5 ? '#68ffd8' : '#e2e8f0';
    ctx.fillText(label, wx + 26, wy + 17);
    wx += chipW + 8;
  }

  // ================= RIGHT DETAIL COLUMN (x=460, w=708) =================
  // Block 1: IVs & Rating (y=28, h=154)
  fillGlassPanel(ctx, 460, 28, 708, 154, 16, { topAccent: '#68ffd8' });
  ctx.fillStyle = '#f1f5f9';
  ctx.font = `700 16px ${FONT_STACK}`;
  ctx.fillText(isZh ? '个体值与种族面板' : 'Individual Values & Base Stats', 482, 58);

  const atkIv = getPalAtkIv(pal);
  const ivSum = pal.ivs.hp + atkIv + pal.ivs.defense;
  const ivAvg = getPalAverageIv(pal);
  const { grade, color: gradeColor } = getPalIvGrade(pal);

  // Grade badge box on right of Block 1
  drawRoundedRect(ctx, 1024, 44, 124, 120, 14);
  ctx.fillStyle = 'rgba(8, 16, 19, 0.92)';
  ctx.fill();
  ctx.strokeStyle = `${gradeColor}75`;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = gradeColor;
  ctx.font = `800 44px ${FONT_STACK}`;
  const gw = ctx.measureText(grade).width;
  ctx.fillText(grade, 1086 - gw / 2, 102);

  ctx.fillStyle = '#94a3b8';
  ctx.font = `600 12.5px ${FONT_STACK}`;
  const avgLbl = `AVG ${ivAvg}`;
  const avw = ctx.measureText(avgLbl).width;
  ctx.fillText(avgLbl, 1086 - avw / 2, 128);

  ctx.fillStyle = '#64748b';
  ctx.font = `600 11.5px ${FONT_STACK}`;
  const sumLbl = `${ivSum} / 300`;
  const smw = ctx.measureText(sumLbl).width;
  ctx.fillText(sumLbl, 1086 - smw / 2, 149);

  // 3 wide IV progress bars (x=482..1002)
  const ivRows = [
    { label: isZh ? '生命 HP' : 'HP', val: pal.ivs.hp, base: sp?.baseHp },
    { label: isZh ? '攻击 ATK' : 'Attack', val: atkIv, base: sp?.baseAttack },
    { label: isZh ? '防御 DEF' : 'Defense', val: pal.ivs.defense, base: sp?.baseDefense },
  ];
  ivRows.forEach((row, idx) => {
    const ry = 76 + idx * 32;
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `600 13.5px ${FONT_STACK}`;
    ctx.fillText(row.label, 482, ry + 12);

    const barX = 568;
    const barW = 310;
    drawRoundedRect(ctx, barX, ry + 3, barW, 10, 5);
    ctx.fillStyle = 'rgba(148, 179, 174, 0.14)';
    ctx.fill();

    const fw = Math.max(6, (barW * Math.min(100, Math.max(0, row.val))) / 100);
    drawRoundedRect(ctx, barX, ry + 3, fw, 10, 5);
    ctx.fillStyle = ivBarColor(row.val);
    ctx.fill();

    ctx.fillStyle = row.val >= 100 ? '#68ffd8' : '#f8fafc';
    ctx.font = `700 14px ${FONT_STACK}`;
    ctx.fillText(String(row.val), barX + barW + 14, ry + 13);

    if (row.base) {
      ctx.fillStyle = '#7a9691';
      ctx.font = `500 12px ${FONT_STACK}`;
      ctx.fillText(isZh ? `种族 ${row.base}` : `Base ${row.base}`, barX + barW + 52, ry + 12);
    }
  });

  // Block 2: 4 Passive Skill Cards with real effect summaries (y=198, h=208)
  fillGlassPanel(ctx, 460, 198, 708, 208, 16, { topAccent: '#eab64d' });
  ctx.fillStyle = '#f1f5f9';
  ctx.font = `700 16px ${FONT_STACK}`;
  ctx.fillText(
    isZh ? `被动词条配置（${pal.passiveIds.length} / 4）` : `Passive Skills (${pal.passiveIds.length} / 4)`,
    482,
    228
  );

  const pcW = 326;
  const pcH = 72;
  const pcGapX = 14;
  const pcGapY = 12;
  for (let k = 0; k < 4; k++) {
    const pid = pal.passiveIds[k];
    const px = 482 + (k % 2) * (pcW + pcGapX);
    const py = 242 + Math.floor(k / 2) * (pcH + pcGapY);

    if (!pid) {
      drawRoundedRect(ctx, px, py, pcW, pcH, 10);
      ctx.fillStyle = 'rgba(148, 179, 174, 0.04)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 179, 174, 0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#475569';
      ctx.font = `500 13px ${FONT_STACK}`;
      ctx.fillText(isZh ? '空词条槽位' : 'Empty Passive Slot', px + 14, py + 41);
      continue;
    }

    const sk = passiveMap.get(pid);
    const tier = sk?.tier ?? 'white';
    drawRoundedRect(ctx, px, py, pcW, pcH, 10);
    if (tier === 'rainbow') {
      const grad = ctx.createLinearGradient(px, py, px + pcW, py + pcH);
      grad.addColorStop(0, 'rgba(66, 212, 164, 0.28)');
      grad.addColorStop(0.5, 'rgba(56, 189, 248, 0.24)');
      grad.addColorStop(1, 'rgba(116, 98, 232, 0.36)');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#5cf1e2';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.save();
      drawRoundedRect(ctx, px, py, pcW, pcH, 10);
      ctx.clip();
      ctx.fillStyle = '#68ffd8';
      ctx.fillRect(px, py, 4, pcH);
      ctx.restore();
    } else if (tier === 'gold') {
      ctx.fillStyle = 'rgba(255, 216, 63, 0.13)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 216, 63, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else if (tier === 'negative') {
      ctx.fillStyle = 'rgba(248, 113, 113, 0.15)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.52)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(148, 179, 174, 0.1)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 179, 174, 0.28)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    const name = sk ? (isZh ? sk.nameZh : sk.nameEn) : pid;
    const desc = stripRichMarkup(sk ? (isZh ? sk.descZh : sk.descEn) : '');
    ctx.fillStyle =
      tier === 'rainbow'
        ? '#b4fff0'
        : tier === 'gold'
          ? '#ffe169'
          : tier === 'negative'
            ? '#fca5a5'
            : '#f8fafc';
    ctx.font = `700 16px ${FONT_STACK}`;
    drawEllipsisText(ctx, name, px + 14, py + 28, pcW - 28);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = `500 12px ${FONT_STACK}`;
    drawEllipsisText(ctx, desc || (isZh ? '未知词条' : 'Custom passive'), px + 14, py + 53, pcW - 28);
  }

  // Block 3: Equipped Active Skills + Partner Skill (y=422, h=204)
  fillGlassPanel(ctx, 460, 422, 708, 204, 16, { topAccent: '#38bdf8' });
  ctx.fillStyle = '#f1f5f9';
  ctx.font = `700 16px ${FONT_STACK}`;
  ctx.fillText(isZh ? '主动技能配置与伙伴技能' : 'Equipped Active Skills & Partner Skill', 482, 452);

  // 3 Active Skill cards side by side
  const skW = 214;
  const skGap = 12;
  const skills = (pal.equippedActiveSkills ?? []).slice(0, 3);
  for (let i = 0; i < 3; i++) {
    const skId = skills[i];
    const sx = 482 + i * (skW + skGap);
    const sy = 466;
    const sh = 74;
    drawRoundedRect(ctx, sx, sy, skW, sh, 10);
    ctx.fillStyle = 'rgba(9, 17, 20, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 179, 174, 0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (!skId) {
      ctx.fillStyle = '#475569';
      ctx.font = `500 12.5px ${FONT_STACK}`;
      ctx.fillText(isZh ? '空技能槽' : 'Empty Skill', sx + 14, sy + 42);
      continue;
    }

    const sk = lookupActiveSkill(activeSkillMap, skId);
    const el = sk?.element && sk.element !== 'None' ? sk.element : 'Normal';
    const eImg = imgs.get(getElementIcon(el as PalElementType)) ?? null;
    if (eImg) ctx.drawImage(eImg, sx + 12, sy + 14, 18, 18);

    const sName = sk ? (isZh ? sk.nameZh : sk.nameEn) : skId;
    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 14.5px ${FONT_STACK}`;
    drawEllipsisText(ctx, sName, sx + 36, sy + 28, skW - 48);

    const metaTxt = sk
      ? `${isZh ? '威力' : 'PWR'} ${sk.power}  ·  CT ${sk.cooldown}s`
      : isZh
        ? '自定义技能'
        : 'Custom Skill';
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 12px ${FONT_STACK}`;
    ctx.fillText(metaTxt, sx + 12, sy + 55);

    if (sk?.isUnique || sk?.hasSkillFruit) {
      const badge = sk.isUnique ? (isZh ? '专属' : 'Unique') : isZh ? '果实' : 'Fruit';
      ctx.font = `600 10.5px ${FONT_STACK}`;
      const bw = ctx.measureText(badge).width + 10;
      drawRoundedRect(ctx, sx + skW - 10 - bw, sy + 42, bw, 18, 4);
      ctx.fillStyle = sk.isUnique ? 'rgba(234, 182, 77, 0.2)' : 'rgba(45, 212, 191, 0.16)';
      ctx.fill();
      ctx.fillStyle = sk.isUnique ? '#fcd34d' : '#5eead4';
      ctx.fillText(badge, sx + skW - 10 - bw + 5, sy + 54);
    }
  }

  // Partner Skill strip at bottom of Block 3 (y=552..612)
  drawRoundedRect(ctx, 482, 552, 664, 58, 10);
  ctx.fillStyle = 'rgba(9, 17, 20, 0.85)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 179, 174, 0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const pSkillName = (isZh ? sp?.partnerSkillNameZh : sp?.partnerSkillNameEn) || (isZh ? '伙伴技能' : 'Partner Skill');
  const pSkillDesc = stripRichMarkup(isZh ? sp?.partnerSkillDescZh : sp?.partnerSkillDescEn);

  ctx.fillStyle = '#fcd34d';
  ctx.font = `700 13.5px ${FONT_STACK}`;
  drawEllipsisText(ctx, `${isZh ? '伙伴技能' : 'Partner Skill'} · ${pSkillName}`, 496, 574, 636);

  ctx.fillStyle = '#94a3b8';
  ctx.font = `500 12px ${FONT_STACK}`;
  drawEllipsisText(
    ctx,
    pSkillDesc || (isZh ? '无伙伴技能说明' : 'No partner skill description'),
    496,
    598,
    636
  );

  // ================= FOOTER (y=642..664) =================
  const rawWorld = save.worldMeta.worldName.replace(/（Skeleton Demo）|\(Skeleton Demo\)/g, '').trim();
  const rawPlayer = formatPlayerNickname(player.nickname, lang).replace(/（Lv\.\d+）/g, '').trim();
  const ownerLine = hidePrivacy
    ? isZh
      ? `隐秘世界 · Lv.${player.level} 匿名旅人`
      : `Private World · Lv.${player.level} Anonymous`
    : `${rawWorld} · Lv.${player.level} ${rawPlayer}`;
  const ver = opts.appVersion ?? '1.0.0';
  const rightFoot = `${isZh ? '帕洛斯图志 · Palpagos Atlas' : 'Palpagos Atlas'} v${ver} · ${formatDateToday()}`;
  ctx.fillStyle = '#64748b';
  ctx.font = `500 13px ${FONT_STACK}`;
  const rfw = ctx.measureText(rightFoot).width;
  drawEllipsisText(ctx, ownerLine, 34, 656, Math.max(120, W - 84 - rfw));
  ctx.fillText(rightFoot, W - 34 - rfw, 656);

  const dataUrl = canvas.toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;
  return {
    dataUrl,
    width: W,
    height: H,
  };
}
