import type { PalSpecies } from '../contracts/game-data.ts';
import type { EndgameBossEntry, EndgameDifficultyKey } from '../data/endgame-bosses.ts';

export interface PalSphereTier {
  itemId: string;
  nameZh: string;
  nameEn: string;
  unlockLevel: number;
  comfortMaxLevel: number;
  iconPath: string;
  color: string;
}

/** 1.1 实机解包（DT_TechnologyRecipeUnlock_Common）全部 10 档帕鲁球科技解锁等级与舒适捕抓上限 */
export const PAL_SPHERE_TIERS: PalSphereTier[] = [
  {
    itemId: 'PalSphere',
    nameZh: '帕鲁球',
    nameEn: 'Pal Sphere',
    unlockLevel: 2,
    comfortMaxLevel: 12,
    iconPath: './icons/items/T_itemicon_PalSphere.webp',
    color: '#7dd3fc',
  },
  {
    itemId: 'PalSphere_Mega',
    nameZh: '高级帕鲁球',
    nameEn: 'Mega Sphere',
    unlockLevel: 14,
    comfortMaxLevel: 20,
    iconPath: './icons/items/T_itemicon_PalSphere_Mega.webp',
    color: '#4ade80',
  },
  {
    itemId: 'PalSphere_Giga',
    nameZh: '优质帕鲁球',
    nameEn: 'Giga Sphere',
    unlockLevel: 20,
    comfortMaxLevel: 28,
    iconPath: './icons/items/T_itemicon_PalSphere_Giga.webp',
    color: '#facc15',
  },
  {
    itemId: 'PalSphere_Tera',
    nameZh: '特级帕鲁球',
    nameEn: 'Hyper Sphere',
    unlockLevel: 27,
    comfortMaxLevel: 36,
    iconPath: './icons/items/T_itemicon_PalSphere_Tera.webp',
    color: '#fb7185',
  },
  {
    itemId: 'PalSphere_Master',
    nameZh: '大师帕鲁球',
    nameEn: 'Ultra Sphere',
    unlockLevel: 35,
    comfortMaxLevel: 44,
    iconPath: './icons/items/T_itemicon_PalSphere_Master.webp',
    color: '#f472b6',
  },
  {
    itemId: 'PalSphere_Legend',
    nameZh: '传奇帕鲁球',
    nameEn: 'Legendary Sphere',
    unlockLevel: 44,
    comfortMaxLevel: 52,
    iconPath: './icons/items/T_itemicon_PalSphere_Legend.webp',
    color: '#fbbf24',
  },
  {
    itemId: 'PalSphere_Ultimate',
    nameZh: '究极帕鲁球',
    nameEn: 'Ultimate Sphere',
    unlockLevel: 51,
    comfortMaxLevel: 60,
    iconPath: './icons/items/T_itemicon_PalSphere_Ultimate.webp',
    color: '#c084fc',
  },
  {
    itemId: 'PalSphere_Exotic',
    nameZh: '超限帕鲁球',
    nameEn: 'Exotic Sphere',
    unlockLevel: 58,
    comfortMaxLevel: 68,
    iconPath: './icons/items/T_itemicon_PalSphere_Exotic.webp',
    color: '#2dd4bf',
  },
  {
    itemId: 'PalSphere_Ancient_1',
    nameZh: '烈阳帕鲁球',
    nameEn: 'Sol Sphere',
    unlockLevel: 67,
    comfortMaxLevel: 76,
    iconPath: './icons/items/T_itemicon_PalSphere_Ancient_1.webp',
    color: '#fb923c',
  },
  {
    itemId: 'PalSphere_Ancient_2',
    nameZh: '远古帕鲁球',
    nameEn: 'Ancient Sphere',
    unlockLevel: 74,
    comfortMaxLevel: 85,
    iconPath: './icons/items/T_itemicon_PalSphere_Ancient_2.webp',
    color: '#f5b942',
  },
];

export interface TowerQuestLevelMeta {
  questId: string;
  markerGuid: string;
  auditBossId: string;
  normalLv: number;
  hardLv: number;
  defeatedAliases: string[];
  shortNameEn: string;
  regionZh: string;
  regionEn: string;
  weaknessZh: string;
  weaknessEn: string;
}

/** 8 座主线高塔的 1.1 普通/高难等级、地图标点 GUID 与备战审计 ID 映射 */
export const TOWER_QUEST_LEVEL_MAP: Record<string, TowerQuestLevelMeta> = {
  Sub_TowerBossAwaken_GrassBoss: {
    questId: 'Sub_TowerBossAwaken_GrassBoss',
    markerGuid: 'TOWER_GrassBoss',
    auditBossId: 'tower_hard_zoe',
    normalLv: 10,
    hardLv: 72,
    defeatedAliases: ['grassboss'],
    shortNameEn: 'Zoe & Grizzbolt',
    regionZh: '初始台地',
    regionEn: 'Windswept Hills',
    weaknessZh: '弱地',
    weaknessEn: 'Weak: Ground',
  },
  Sub_TowerBossAwaken_Lily: {
    questId: 'Sub_TowerBossAwaken_Lily',
    markerGuid: 'TOWER_Lily',
    auditBossId: 'tower_hard_lily',
    normalLv: 20,
    hardLv: 74,
    defeatedAliases: ['lily', 'forestboss'],
    shortNameEn: 'Lily & Lyleen',
    regionZh: '帕洛斯群岛',
    regionEn: 'Palpagos Islands',
    weaknessZh: '弱火',
    weaknessEn: 'Weak: Fire',
  },
  Sub_TowerBossAwaken_ElectricBoss: {
    questId: 'Sub_TowerBossAwaken_ElectricBoss',
    markerGuid: 'TOWER_ElectricBoss',
    auditBossId: 'tower_hard_axel',
    normalLv: 30,
    hardLv: 76,
    defeatedAliases: ['electricboss'],
    shortNameEn: 'Axel & Orserk',
    regionZh: '黑曜火山',
    regionEn: 'Mt. Obsidian',
    weaknessZh: '弱冰 / 地',
    weaknessEn: 'Weak: Ice / Ground',
  },
  Sub_TowerBossAwaken_DesertBoss: {
    questId: 'Sub_TowerBossAwaken_DesertBoss',
    markerGuid: 'TOWER_DesertBoss',
    auditBossId: 'tower_hard_marcus',
    normalLv: 40,
    hardLv: 78,
    defeatedAliases: ['desertboss'],
    shortNameEn: 'Marcus & Faleris',
    regionZh: '干燥沙漠',
    regionEn: 'Desiccated Desert',
    weaknessZh: '弱水',
    weaknessEn: 'Weak: Water',
  },
  Sub_TowerBossAwaken_SnowBoss: {
    questId: 'Sub_TowerBossAwaken_SnowBoss',
    markerGuid: 'TOWER_SnowBoss',
    auditBossId: 'tower_hard_victor',
    normalLv: 50,
    hardLv: 80,
    defeatedAliases: ['snowboss'],
    shortNameEn: 'Victor & Shadowbeak',
    regionZh: '白银灵峰',
    regionEn: 'Astral Mountains',
    weaknessZh: '弱龙',
    weaknessEn: 'Weak: Dragon',
  },
  Sub_TowerBossAwaken_SakurajimaBoss: {
    questId: 'Sub_TowerBossAwaken_SakurajimaBoss',
    markerGuid: 'TOWER_SakurajimaBoss',
    auditBossId: 'tower_hard_saya',
    normalLv: 55,
    hardLv: 80,
    defeatedAliases: ['sakurajimaboss'],
    shortNameEn: 'Saya & Selyne',
    regionZh: '樱岛',
    regionEn: 'Sakurajima',
    weaknessZh: '弱龙 / 暗',
    weaknessEn: 'Weak: Dragon / Dark',
  },
  Sub_TowerBossAwaken_VikingBoss: {
    questId: 'Sub_TowerBossAwaken_VikingBoss',
    markerGuid: 'TOWER_VikingBoss',
    auditBossId: 'tower_hard_bjorn',
    normalLv: 60,
    hardLv: 80,
    defeatedAliases: ['vikingboss', 'feybreakboss'],
    shortNameEn: 'Bjorn & Bastigor',
    regionZh: '天坠之地',
    regionEn: 'Feybreak',
    weaknessZh: '弱火',
    weaknessEn: 'Weak: Fire',
  },
  Sub_TowerBossAwaken_SorajimaBoss: {
    questId: 'Sub_TowerBossAwaken_SorajimaBoss',
    markerGuid: 'TOWER_SorajimaBoss',
    auditBossId: 'tower_hard_auri',
    normalLv: 68,
    hardLv: 80,
    defeatedAliases: ['sorajimaboss', 'skyboss'],
    shortNameEn: 'Auri & Shaolong',
    regionZh: '天屿浮岛',
    regionEn: 'Sunlit Isles',
    weaknessZh: '弱冰 / 雷',
    weaknessEn: 'Weak: Ice / Electric',
  },
};

export const TOWER_MARKER_GUID_MAP: Record<string, TowerQuestLevelMeta> = Object.fromEntries(
  Object.values(TOWER_QUEST_LEVEL_MAP).map((m) => [m.markerGuid.toUpperCase(), m])
);

export function getTowerMetaByMarkerGuid(guid?: string): TowerQuestLevelMeta | null {
  if (!guid) return null;
  return TOWER_MARKER_GUID_MAP[guid.toUpperCase()] ?? null;
}

export const TOWER_BOSS_ID_TO_ALIASES: Record<string, string[]> = Object.fromEntries(
  Object.values(TOWER_QUEST_LEVEL_MAP).map((m) => [m.auditBossId, m.defeatedAliases])
);

const TOWER_BOSS_ID_TO_NAME_EN: Record<string, string> = Object.fromEntries(
  Object.values(TOWER_QUEST_LEVEL_MAP).map((m) => [m.auditBossId, m.shortNameEn])
);

/** 1.1 实机解包：15 座全据点增益设施的真实科技解锁等级 */
export const BASE_BUFF_UNLOCK_LEVEL: Record<string, number> = {
  research_lab: 19,
  toolbox: 20,
  flame_cauldron: 21,
  fountain: 23,
  clinic: 24,
  flower_bed: 24,
  silo: 25,
  adv_monitor: 28,
  stump_axe: 28,
  mining_tool: 30,
  witch_cauldron: 32,
  snowman: 33,
  alpha_wave: 41,
  beta_wave: 46,
  transmission_tower: 48,
};

export type CombatLevelTier = 'easy' | 'suitable' | 'stretch' | 'danger';

export interface CombatLevelAssessment {
  tier: CombatLevelTier;
  delta: number;
  labelZh: string;
  labelEn: string;
  shortZh: string;
  shortEn: string;
  color: string;
  bg: string;
  border: string;
}

export function evaluateCombatLevelTier(playerLevel: number, targetLevel: number): CombatLevelAssessment {
  const pLv = Math.max(1, Math.round(playerLevel || 1));
  const tLv = Math.max(1, Math.round(targetLevel || 1));
  const delta = tLv - pLv;
  if (delta <= -8) {
    return {
      tier: 'easy',
      delta,
      labelZh: '稳打碾压',
      labelEn: 'Easy',
      shortZh: '稳打',
      shortEn: 'Easy',
      color: '#6ee7b7',
      bg: 'rgba(16, 185, 129, 0.14)',
      border: 'rgba(52, 211, 153, 0.34)',
    };
  }
  if (delta <= 3) {
    return {
      tier: 'suitable',
      delta,
      labelZh: '适级可打',
      labelEn: 'On-Level',
      shortZh: '适级',
      shortEn: 'On-Lv',
      color: '#5eead4',
      bg: 'rgba(45, 212, 191, 0.14)',
      border: 'rgba(45, 212, 191, 0.36)',
    };
  }
  if (delta <= 8) {
    return {
      tier: 'stretch',
      delta,
      labelZh: '微越级挑战',
      labelEn: 'Stretch',
      shortZh: '微越级',
      shortEn: 'Stretch',
      color: '#fcd34d',
      bg: 'rgba(245, 185, 66, 0.14)',
      border: 'rgba(245, 185, 66, 0.36)',
    };
  }
  return {
    tier: 'danger',
    delta,
    labelZh: '高危越级',
    labelEn: 'High Risk',
    shortZh: '越级',
    shortEn: 'Risk',
    color: '#fca5a5',
    bg: 'rgba(248, 113, 113, 0.14)',
    border: 'rgba(248, 113, 113, 0.36)',
  };
}

export function getHighestUnlockedSphere(playerLevel: number): PalSphereTier {
  const lv = Math.max(1, Math.round(playerLevel || 1));
  let best = PAL_SPHERE_TIERS[0];
  for (const s of PAL_SPHERE_TIERS) {
    if (lv >= s.unlockLevel) best = s;
  }
  return best;
}

export function getRecommendedSphereForTarget(targetLevel: number): PalSphereTier {
  const lv = Math.max(1, Math.round(targetLevel || 1));
  for (const s of PAL_SPHERE_TIERS) {
    if (lv <= s.comfortMaxLevel) return s;
  }
  return PAL_SPHERE_TIERS[PAL_SPHERE_TIERS.length - 1];
}

export type PalCatchTier = 'easy' | 'suitable' | 'stretch' | 'danger' | 'mutation_egg' | 'breed_only';

export interface PalCatchAssessment {
  canCatchAtLevel: boolean;
  tier: PalCatchTier;
  minCatchLv: number | null;
  maxWildLv: number | null;
  /** 简短等级展示（供卡片角标），如 "野 Lv.1–5" / "垂钓 Lv.10–54" / "世界树头目 Lv.78" */
  compactLvZh: string;
  compactLvEn: string;
  /** 详细野生/头目区间说明（供弹窗详情），如 "头目 Lv.25 · 禁猎区野生 Lv.45–50" */
  rangeTextZh: string;
  rangeTextEn: string;
  badgeZh: string;
  badgeEn: string;
  color: string;
  bg: string;
  border: string;
  recommendedSphere: PalSphereTier | null;
}

export function formatLvSpan(minLv: number, maxLv?: number): string {
  if (!maxLv || maxLv <= minLv) return `Lv.${minLv}`;
  return `Lv.${minLv}–${maxLv}`;
}

export function evaluateCatchStatus(species: PalSpecies, playerLevel: number): PalCatchAssessment {
  const pLv = Math.max(1, Math.round(playerLevel || 1));
  const kind = species.acquisitionKind ?? (species.wildLevelMin != null ? 'wild' : 'breed_only');
  const wMin = species.wildLevelMin ?? null;
  const wMax = species.wildLevelMax ?? wMin;
  const fMin = species.fishingLevelMin ?? null;
  const fMax = species.fishingLevelMax ?? fMin;
  const bLv = species.fieldBossLevel ?? null;
  const dMin = species.dungeonLevelMin ?? null;
  const dMax = species.dungeonLevelMax ?? dMin;
  const minCatchLv = species.catchableMinLevel ?? wMin ?? fMin ?? bLv ?? dMin ?? null;

  let compactLvZh = '固定配种';
  let compactLvEn = 'Breeding';
  let rangeTextZh = species.acquisitionSummaryZh || '通过固定双亲配种获取';
  let rangeTextEn = species.acquisitionSummaryEn || 'Obtain via fixed breeding combination';

  if (kind === 'mutation_egg') {
    return {
      canCatchAtLevel: false,
      tier: 'mutation_egg',
      minCatchLv: null,
      maxWildLv: null,
      compactLvZh: '闪耀突变蛋',
      compactLvEn: 'Radiant Egg',
      rangeTextZh: '孵化「闪耀的突变帕鲁蛋」极低概率变异获得（不可野捕，双亲互配仅出普通种）',
      rangeTextEn: 'Ultra-rare mutation from hatching Radiant Mutated Eggs (cannot catch wild or breed directly)',
      badgeZh: '突变蛋限定',
      badgeEn: 'Mutated Egg',
      color: '#fde047',
      bg: 'rgba(234, 179, 8, 0.16)',
      border: 'rgba(250, 204, 21, 0.42)',
      recommendedSphere: null,
    };
  }

  if (kind === 'wild' && wMin !== null) {
    const wSpan = formatLvSpan(wMin, wMax ?? wMin);
    const fSpan = fMin !== null ? formatLvSpan(fMin, fMax ?? fMin) : null;
    if (fMin !== null && fMin < wMin && (bLv === null || fMin <= bLv)) {
      compactLvZh = `垂钓 Lv.${fMin} / 野 ${wSpan}`;
      compactLvEn = `Fish ${fMin} / ${wSpan}`;
      rangeTextZh = `水域垂钓 ${fSpan} · 陆地野生 ${wSpan}${bLv !== null ? `（头目 Lv.${bLv}）` : ''}`;
      rangeTextEn = `Fishing ${fSpan} · Wild ${wSpan}${bLv !== null ? ` (Alpha Lv.${bLv})` : ''}`;
    } else if (bLv !== null && bLv < wMin) {
      compactLvZh = `头目 Lv.${bLv} / 野 ${wSpan}`;
      compactLvEn = `Alpha ${bLv} / ${wSpan}`;
      rangeTextZh = `固定头目 Lv.${bLv} · 野生群体 ${wSpan}${fSpan ? ` · 垂钓 ${fSpan}` : ''}`;
      rangeTextEn = `Alpha Boss Lv.${bLv} · Wild ${wSpan}${fSpan ? ` · Fish ${fSpan}` : ''}`;
    } else if (dMin !== null && dMin < wMin) {
      compactLvZh = `洞窟 Lv.${dMin} / 野 ${wSpan}`;
      compactLvEn = `Cave ${dMin} / ${wSpan}`;
      rangeTextZh = `地下城 Lv.${dMin} · 野生群体 ${wSpan}${fSpan ? ` · 垂钓 ${fSpan}` : ''}`;
      rangeTextEn = `Dungeon Lv.${dMin} · Wild ${wSpan}${fSpan ? ` · Fish ${fSpan}` : ''}`;
    } else if (bLv !== null) {
      compactLvZh = `野 ${wSpan}`;
      compactLvEn = `Wild ${wSpan}`;
      rangeTextZh = `野生群体 ${wSpan}${fSpan ? ` · 垂钓 ${fSpan}` : ''}（另有固定头目 Lv.${bLv}）`;
      rangeTextEn = `Wild ${wSpan}${fSpan ? ` · Fish ${fSpan}` : ''} (Alpha Boss Lv.${bLv})`;
    } else if (fSpan) {
      compactLvZh = `野 ${wSpan}`;
      compactLvEn = `Wild ${wSpan}`;
      rangeTextZh = `野生群体 ${wSpan} · 水域垂钓 ${fSpan}`;
      rangeTextEn = `Wild ${wSpan} · Fishing ${fSpan}`;
    } else {
      compactLvZh = `野 ${wSpan}`;
      compactLvEn = `Wild ${wSpan}`;
      rangeTextZh = `野生群体 ${wSpan}`;
      rangeTextEn = `Wild ${wSpan}`;
    }
  } else if (kind === 'fishing' && wMin !== null) {
    const wSpan = formatLvSpan(wMin, wMax ?? wMin);
    compactLvZh = `垂钓 ${wSpan}`;
    compactLvEn = `Fish ${wSpan}`;
    rangeTextZh = `野外垂钓点 ${wSpan}（基地钓场亦可钓得）`;
    rangeTextEn = `Wild Fishing Spots ${wSpan} (also Base Fish Pond)`;
  } else if (kind === 'sanctuary' && wMin !== null) {
    const wSpan = formatLvSpan(wMin, wMax ?? wMin);
    if (bLv !== null && bLv < wMin) {
      compactLvZh = `头目 Lv.${bLv} / 禁猎 ${wSpan}`;
      compactLvEn = `Alpha ${bLv} / Sanct. ${wSpan}`;
      rangeTextZh = `固定头目 Lv.${bLv} · 禁猎区野生 ${wSpan}`;
      rangeTextEn = `Alpha Boss Lv.${bLv} · Sanctuary ${wSpan}`;
    } else if (bLv !== null) {
      compactLvZh = `禁猎 ${wSpan}`;
      compactLvEn = `Sanct. ${wSpan}`;
      rangeTextZh = `禁猎区野生 ${wSpan}（另有固定头目 Lv.${bLv}）`;
      rangeTextEn = `Wildlife Sanctuary ${wSpan} (Alpha Boss Lv.${bLv})`;
    } else {
      compactLvZh = `禁猎 ${wSpan}`;
      compactLvEn = `Sanct. ${wSpan}`;
      rangeTextZh = `禁猎区野生 ${wSpan}`;
      rangeTextEn = `Wildlife Sanctuary ${wSpan}`;
    }
  } else if (kind === 'world_tree_boss' && bLv !== null) {
    compactLvZh = `世界树头目 Lv.${bLv}`;
    compactLvEn = `Tree Boss Lv.${bLv}`;
    rangeTextZh = `世界树固定头目 Lv.${bLv}（见世界树地图标点）`;
    rangeTextEn = `World Tree Fixed Boss Lv.${bLv} (pinned on World Tree map)`;
  } else if (kind === 'boss_only' && bLv !== null) {
    compactLvZh = `头目 Lv.${bLv}`;
    compactLvEn = `Alpha Lv.${bLv}`;
    rangeTextZh = `固定头目 Lv.${bLv}（见地图标点）`;
    rangeTextEn = `Fixed Alpha Boss Lv.${bLv} (pinned on map)`;
  } else if (kind === 'dungeon_only' && dMin !== null) {
    const dSpan = formatLvSpan(dMin, dMax ?? dMin);
    compactLvZh = `洞窟 ${dSpan}`;
    compactLvEn = `Cave ${dSpan}`;
    rangeTextZh = `地下城洞窟专属 ${dSpan}`;
    rangeTextEn = `Dungeon-Exclusive Spawn ${dSpan}`;
  } else if (kind === 'raid_boss' && minCatchLv !== null) {
    compactLvZh = `团本 Lv.${minCatchLv}`;
    compactLvEn = `Raid Lv.${minCatchLv}`;
    rangeTextZh = `召唤祭坛石板团本 Lv.${minCatchLv}（讨伐后必掉帕鲁蛋）`;
    rangeTextEn = `Summoning Altar Raid Boss Lv.${minCatchLv} (drops Pal egg)`;
  } else if (kind === 'meteor_event' && wMin !== null) {
    const wSpan = formatLvSpan(wMin, wMax ?? wMin);
    compactLvZh = `陨石 ${wSpan}`;
    compactLvEn = `Meteor ${wSpan}`;
    rangeTextZh = `天降陨石随机事件 ${wSpan}（按区域等级浮动）`;
    rangeTextEn = `Meteorite Fall Event ${wSpan} (scales by region)`;
  } else if (kind === 'raid_or_special' && minCatchLv !== null) {
    compactLvZh = `特殊 Lv.${minCatchLv}`;
    compactLvEn = `Special Lv.${minCatchLv}`;
    rangeTextZh = `团本 / 终局 / 随机事件 Lv.${minCatchLv}`;
    rangeTextEn = `Raid / Endgame / Event Lv.${minCatchLv}`;
  }

  if (minCatchLv === null || kind === 'breed_only') {
    return {
      canCatchAtLevel: false,
      tier: 'breed_only',
      minCatchLv: null,
      maxWildLv: null,
      compactLvZh,
      compactLvEn,
      rangeTextZh,
      rangeTextEn,
      badgeZh: '配种限定',
      badgeEn: 'Breed Only',
      color: '#c4b5fd',
      bg: 'rgba(139, 92, 246, 0.14)',
      border: 'rgba(167, 139, 250, 0.34)',
      recommendedSphere: null,
    };
  }

  const sphere = getRecommendedSphereForTarget(minCatchLv);
  const delta = minCatchLv - pLv;
  if (delta <= -8) {
    return {
      canCatchAtLevel: true,
      tier: 'easy',
      minCatchLv,
      maxWildLv: wMax,
      compactLvZh,
      compactLvEn,
      rangeTextZh,
      rangeTextEn,
      badgeZh: '轻松抓',
      badgeEn: 'Easy Catch',
      color: '#6ee7b7',
      bg: 'rgba(16, 185, 129, 0.14)',
      border: 'rgba(52, 211, 153, 0.32)',
      recommendedSphere: sphere,
    };
  }
  if (delta <= 4) {
    return {
      canCatchAtLevel: true,
      tier: 'suitable',
      minCatchLv,
      maxWildLv: wMax,
      compactLvZh,
      compactLvEn,
      rangeTextZh,
      rangeTextEn,
      badgeZh: '适级可抓',
      badgeEn: 'On-Level',
      color: '#5eead4',
      bg: 'rgba(45, 212, 191, 0.14)',
      border: 'rgba(45, 212, 191, 0.36)',
      recommendedSphere: sphere,
    };
  }
  if (delta <= 10) {
    return {
      canCatchAtLevel: false,
      tier: 'stretch',
      minCatchLv,
      maxWildLv: wMax,
      compactLvZh,
      compactLvEn,
      rangeTextZh,
      rangeTextEn,
      badgeZh: '高球越级',
      badgeEn: 'Stretch Catch',
      color: '#fcd34d',
      bg: 'rgba(245, 185, 66, 0.14)',
      border: 'rgba(245, 185, 66, 0.36)',
      recommendedSphere: sphere,
    };
  }
  return {
    canCatchAtLevel: false,
    tier: 'danger',
    minCatchLv,
    maxWildLv: wMax,
    compactLvZh,
    compactLvEn,
    rangeTextZh,
    rangeTextEn,
    badgeZh: '等级过高',
    badgeEn: 'Overleveled',
    color: '#fca5a5',
    bg: 'rgba(248, 113, 113, 0.14)',
    border: 'rgba(248, 113, 113, 0.34)',
    recommendedSphere: sphere,
  };
}

export type PalLevelBandFilter = 'all' | 'catchable' | '1-15' | '16-30' | '31-45' | '46-60' | '61-80' | 'special';

export function matchesPalLevelBand(species: PalSpecies, band: PalLevelBandFilter, playerLevel: number): boolean {
  if (band === 'all') return true;
  const info = evaluateCatchStatus(species, playerLevel);
  if (band === 'catchable') {
    return info.canCatchAtLevel;
  }
  if (band === 'special') {
    return (
      species.acquisitionKind === 'breed_only' ||
      species.acquisitionKind === 'boss_only' ||
      species.acquisitionKind === 'world_tree_boss' ||
      species.acquisitionKind === 'raid_boss' ||
      species.acquisitionKind === 'meteor_event' ||
      species.acquisitionKind === 'mutation_egg' ||
      species.acquisitionKind === 'dungeon_only' ||
      species.acquisitionKind === 'raid_or_special' ||
      species.acquisitionKind === 'sanctuary'
    );
  }
  if (info.minCatchLv === null) return false;
  const lo = info.minCatchLv;
  const hi = species.wildLevelMax ?? lo;
  if (band === '1-15') return lo <= 15 && hi >= 1;
  if (band === '16-30') return lo <= 30 && hi >= 16;
  if (band === '31-45') return lo <= 45 && hi >= 31;
  if (band === '46-60') return lo <= 60 && hi >= 46;
  if (band === '61-80') return hi >= 61;
  return true;
}

export interface TechUnlockStatus {
  unlocked: boolean;
  diff: number;
  requiredLevel: number;
  isAncient: boolean;
  labelZh: string;
  labelEn: string;
}

export function evaluateUnlockStatus(
  requiredLevel: number | undefined,
  playerLevel: number,
  isAncient = false
): TechUnlockStatus {
  const req = Math.max(1, Math.round(requiredLevel ?? 1));
  const pLv = Math.max(1, Math.round(playerLevel || 1));
  const diff = Math.max(0, req - pLv);
  const unlocked = diff === 0;
  const ancZh = isAncient ? '古代 ' : '';
  const ancEn = isAncient ? 'Ancient ' : '';
  return {
    unlocked,
    diff,
    requiredLevel: req,
    isAncient,
    labelZh: unlocked ? `${ancZh}Lv.${req} 已解锁` : `${ancZh}Lv.${req} 解锁（差 ${diff} 级）`,
    labelEn: unlocked ? `${ancEn}Lv.${req} Unlocked` : `${ancEn}Lv.${req} (-${diff} Lv)`,
  };
}

export function isTowerDefeatedByAliases(defeatedBossIds: string[] | undefined, aliases: string[]): boolean {
  if (!defeatedBossIds || defeatedBossIds.length === 0) return false;
  const lowSet = new Set(defeatedBossIds.map((s) => s.toLowerCase()));
  return aliases.some((a) => lowSet.has(a.toLowerCase()));
}

export interface RecommendedBossTarget {
  bossId: string;
  tierKey: EndgameDifficultyKey;
  bossLevel: number;
  reasonZh: string;
  reasonEn: string;
}

/**
 * 按玩家当前等级与已破塔记录，自动选中最适合当前推进的 Boss 与难度档位，
 * 避免中前期玩家一进备战页就被 Lv.120【霸】枯星龙吓退。
 */
export function pickRecommendedBossForPlayer(
  playerLevel: number,
  defeatedBossIds: string[] | undefined,
  catalog: EndgameBossEntry[]
): RecommendedBossTarget {
  const pLv = Math.max(1, Math.round(playerLevel || 1));
  const towers = catalog.filter((b) => b.category === 'tower_hard');

  // 1) 优先找未通关普通高塔中，等级最贴近当前等级的那一座
  const undefeatedTowers = towers
    .map((b) => {
      const normalTier = b.tiers.find((t) => t.key === 'normal') ?? b.tiers[0];
      const aliases = TOWER_BOSS_ID_TO_ALIASES[b.id] ?? [];
      const defeated = isTowerDefeatedByAliases(defeatedBossIds, aliases);
      return { boss: b, tier: normalTier, defeated };
    })
    .filter((row) => !row.defeated)
    .sort((a, b) => a.tier.bossLevel - b.tier.bossLevel);

  if (undefeatedTowers.length > 0 && pLv < 72) {
    // 按主线顺序选中下一座尚未通关的普通高塔，避免跳过低级未破塔直接越级
    const chosen = undefeatedTowers[0];
    return {
      bossId: chosen.boss.id,
      tierKey: chosen.tier.key,
      bossLevel: chosen.tier.bossLevel,
      reasonZh: `按当前 Lv.${pLv} 自动定位到下一座未破高塔`,
      reasonEn: `Auto-selected next uncleared Tower for Lv.${pLv}`,
    };
  }

  // 2) 若 Lv.68–76 仍处于主线世界树前期，优先推荐普通奥沧鲸(Lv.70) 或第一座高难高塔(Lv.72)
  if (pLv < 75) {
    const whale = catalog.find((b) => b.id === 'endgame_king_whale');
    if (whale) {
      return {
        bossId: whale.id,
        tierKey: 'normal',
        bossLevel: 70,
        reasonZh: `按当前 Lv.${pLv} 自动定位到世界树入场钥匙 · 普通奥沧鲸`,
        reasonEn: `Auto-selected World Tree gateway (Normal Panthalus) for Lv.${pLv}`,
      };
    }
  }

  // 3) 若未破完全部普通高塔（即使 Lv.75+），也优先提示未破的普通塔；否则默认进入普通枯星龙 Lv.80
  if (undefeatedTowers.length > 0) {
    const chosen = undefeatedTowers[0];
    return {
      bossId: chosen.boss.id,
      tierKey: chosen.tier.key,
      bossLevel: chosen.tier.bossLevel,
      reasonZh: `你仍有未通关主线高塔（${chosen.boss.shortNameZh}）`,
      reasonEn: `Next uncleared story Tower: ${TOWER_BOSS_ID_TO_NAME_EN[chosen.boss.id] ?? 'Story Tower'}`,
    };
  }

  const wtd = catalog.find((b) => b.id === 'endgame_world_tree_dragon') ?? catalog[0];
  return {
    bossId: wtd.id,
    tierKey: 'normal',
    bossLevel: wtd.tiers[0]?.bossLevel ?? 80,
    reasonZh: `已满级/全破主线高塔，自动进入世界树终局备战`,
    reasonEn: 'Story Towers cleared — ready for World Tree endgame audit',
  };
}

export interface LevelStageBrief {
  stageId: string;
  stageCode: string;
  titleZh: string;
  titleEn: string;
  recommendedRegionsZh: string;
  recommendedRegionsEn: string;
  sphere: PalSphereTier;
}

export function getLevelStageBrief(playerLevel: number): LevelStageBrief {
  const lv = Math.max(1, Math.round(playerLevel || 1));
  const sphere = getHighestUnlockedSphere(lv);
  if (lv <= 19) {
    return {
      stageId: 'pre_1',
      stageCode: 'S1',
      titleZh: '初登主岛 · 建家破首塔',
      titleEn: 'Starter Isles · First Base & Zoe',
      recommendedRegionsZh: '初始台地 / 潮风群岛 (Lv.1–18)',
      recommendedRegionsEn: 'Windswept Hills / Sea Breeze (Lv.1–18)',
      sphere,
    };
  }
  if (lv <= 39) {
    return {
      stageId: 'pre_2',
      stageCode: 'S2',
      titleZh: '金属工业 · 中期扩图',
      titleEn: 'Ore Era · Mid-Game Expansion',
      recommendedRegionsZh: '翠竹溪谷 / 第一禁猎区 / 黑曜火山边缘 (Lv.18–38)',
      recommendedRegionsEn: 'Bamboo Groves / Sanctuary 1 / Volcano Edge (Lv.18–38)',
      sphere,
    };
  }
  if (lv <= 54) {
    return {
      stageId: 'pre_3',
      stageCode: 'S3',
      titleZh: '精炼帕鲁金属 · 四大神兽',
      titleEn: 'Pal Metal · Four Legends',
      recommendedRegionsZh: '干燥沙漠 / 黑曜火山 / 白银灵峰 / 樱岛 (Lv.38–55)',
      recommendedRegionsEn: 'Desert / Volcano / Astral Mts / Sakurajima (Lv.38–55)',
      sphere,
    };
  }
  if (lv <= 69) {
    return {
      stageId: 'pre_4',
      stageCode: 'S4',
      titleZh: '原油天坠 · 备战世界树',
      titleEn: 'Feybreak & Sunlit · World Tree Prep',
      recommendedRegionsZh: '天坠之地 / 天屿浮岛 / 60级油田 (Lv.55–70)',
      recommendedRegionsEn: 'Feybreak / Sunlit Isles / Lv.60 Rig (Lv.55–70)',
      sphere,
    };
  }
  if (lv <= 79) {
    return {
      stageId: 'post_1',
      stageCode: 'S5',
      titleZh: '登顶世界树 · 觉醒与冲满级',
      titleEn: 'World Tree Ascent · Awakening & Lv.80',
      recommendedRegionsZh: '世界树五大区域 (Lv.70–80)',
      recommendedRegionsEn: 'World Tree Regions (Lv.70–80)',
      sphere,
    };
  }
  return {
    stageId: 'post_2',
    stageCode: 'S6',
    titleZh: '满级终局 · 高难塔 / 团本 / 双【霸】',
    titleEn: 'Endgame · Hard Towers / Raids / Supreme',
    recommendedRegionsZh: '世界树高阶区 / 高难塔 / 祭坛团本 / 双【霸】',
    recommendedRegionsEn: 'World Tree Apex / Hard Towers / Raids / Supreme',
    sphere,
  };
}
