<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { NButton, NEmpty, NProgress, NRadioButton, NRadioGroup, NSelect, NTag } from 'naive-ui';
import {
  ArrowDownRight,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  EyeOff,
  Gauge,
  Hammer,
  Moon,
  Sun,
} from 'lucide-vue-next';
import type { GameDataBundle, WorkSuitabilityType } from '@/contracts/game-data';
import type { BaseCampSummary, GuildSummary, ParsedPalInstance, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import type { BaseAuditFocus, BaseAuditResult, BaseBuffFacility, BaseWorkGear } from '@/contracts/workers';
import { getLocalWorldPals } from '@/services/save-scoping';
import { auditBaseCamp } from '@/services/workbench-engine';
import { buildSpeciesLookup, dedupeBaseWorkers } from '@/workers/base-audit.core';
import { formatPalContainerLabel, formatSpeciesDisplayName } from '@/utils/display-names';
import { WORK_META, getWorkIcon, getWorkLabel } from '@/utils/work-icons';
import { BASE_BUFF_UNLOCK_LEVEL, evaluateUnlockStatus } from '@/utils/level-progression';
import { FRIENDLY_FACILITY_EN, localizeBaseAuditEn } from '@/i18n/engine-en';
import PassiveBadge from '@/components/PassiveBadge.vue';
import PalAvatar from '@/components/PalAvatar.vue';
import PalElementIcons from '@/components/PalElementIcons.vue';

const props = defineProps<{
  save: ParsedSaveContract;
  player?: PlayerProgressSummary;
  guild?: GuildSummary;
  gameData: GameDataBundle;
  initialBaseCampId?: string;
  navigationTick?: number;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'locate-camp', camp: BaseCampSummary): void;
  (e: 'locate-pal', pal: ParsedPalInstance): void;
}>();

const isZh = computed(() => props.lang === 'zh');

const guildCamps = computed(() => {
  if (!props.guild) return props.save.baseCamps;
  const gLower = props.guild.guildId.toLowerCase();
  return props.save.baseCamps.filter((b) => b.guildId.toLowerCase() === gLower);
});

const selectedBaseId = ref(guildCamps.value[0]?.baseCampId ?? '');
const activeSubTab = ref<'overview' | 'buffs' | 'roster'>('overview');

const savedFocus = (typeof localStorage !== 'undefined' && localStorage.getItem('palpagos_base_focus_v2')) as BaseAuditFocus | null;
const focus = ref<BaseAuditFocus>(
  savedFocus === 'nocturnal_24h' || savedFocus === 'daytime_output' || savedFocus === 'balanced'
    ? savedFocus
    : 'balanced'
);
watch(focus, (v) => {
  try {
    localStorage.setItem('palpagos_base_focus_v2', v);
  } catch {
    // ignore storage quota errors
  }
});

const savedGear = (typeof localStorage !== 'undefined' && localStorage.getItem('palpagos_base_gear')) as BaseWorkGear | null;
const workGear = ref<BaseWorkGear>(
  savedGear === 'normal' || savedGear === 'hard' || savedGear === 'brutal' ? savedGear : 'normal'
);
watch(workGear, (v) => {
  try {
    localStorage.setItem('palpagos_base_gear', v);
  } catch {
    // ignore
  }
});

const showScoreLedger = ref(false);
const showFacilityLedger = ref(false);
const showFormulas = ref(false);
const auraFilterMode = ref<'relevant' | 'all'>('relevant');
const highlightedGapWork = ref<WorkSuitabilityType | null>(null);
const rosterSectionEl = ref<HTMLElement | null>(null);
const speciesZhToEn = computed(() => {
  const m = new Map<string, string>();
  for (const s of props.gameData.species) {
    m.set(s.nameZh, s.nameEn);
  }
  return m;
});
const facilityZhToEn = computed(() => {
  const m = new Map<string, string>();
  for (const f of props.gameData.facilities) {
    if (f.nameZh && f.nameEn) m.set(f.nameZh, f.nameEn);
  }
  return m;
});

const result = ref<BaseAuditResult | null>(null);
const displayResult = computed<BaseAuditResult | null>(() =>
  result.value
    ? isZh.value
      ? result.value
      : localizeBaseAuditEn(result.value, speciesZhToEn.value, facilityZhToEn.value)
    : null
);

const speciesMap = computed(() => buildSpeciesLookup(props.gameData.species));
const passiveMap = computed(() => new Map(props.gameData.passives.map((p) => [p.id, p])));
const facilityMap = computed(() => {
  const m = new Map<string, string>();
  for (const f of props.gameData.facilities) {
    m.set(f.id.toLowerCase(), isZh.value ? f.nameZh : f.nameEn);
  }
  return m;
});

const FRIENDLY_NAMES: Record<string, string> = {
  OilPump: '原油提炼机',
  OilPump02: '高压采油机',
  ElectricGenerator: '发电机',
  ElectricGenerator_Large: '大型发电机',
  AncientElectricGenerator: '古代发电机',
  ManualElectricGenerator: '手摇发电机',
  EnergyStorage_Electric: '蓄电池',
  MonsterFarm: '家畜牧场',
  BreedFarm: '配种牧场',
  MultiElectricHatchingPalEggWithBreed: '古代文明配种器',
  BlastFurnace: '原始熔炉',
  BlastFurnace2: '改善后的炉',
  BlastFurnace3: '电气炉',
  BlastFurnace4: '巨型熔炉',
  AncientBlastFurnace: '古代巨型熔炉',
  HighTechKitchen: '高科技厨房',
  HugeKitchen: '巨大电气厨房',
  ElectricKitchen: '电气厨房',
  CookingStove: '料理锅',
  Factory_Hard_01: '流水线工厂',
  Factory_Hard_02: '流水线工厂 II',
  Factory_Hard_03: '高级流水线工厂',
  Factory_Hard_04: '高等文明工厂',
  WeaponFactory_Dirty_01: '武器流水线',
  WeaponFactory_Dirty_02: '武器流水线 II',
  WeaponFactory_Dirty_03: '武器流水线 III',
  WeaponFactory_Dirty_04: '高阶武器流水线',
  SphereFactory_Black_01: '帕鲁球流水线',
  SphereFactory_Black_02: '帕鲁球流水线 II',
  SphereFactory_Black_03: '帕鲁球流水线 III',
  SphereFactory_Black_04: '高阶帕鲁球工厂',
  MedicineFacility_02: '中级制药台',
  MedicineFacility_03: '高级制药台',
  StationDeforest: '伐木场',
  StationDeforest2: '伐木场 II',
  StationDeforest3: '高级伐木场',
  CopperPit: '金属矿场',
  CopperPit_2: '金属矿场 II',
  Stonepit: '采石场',
  StonePit: '采石场',
  CoalPit: '石炭矿场',
  SulfurPit: '硫磺矿场',
  QuartzPit: '纯水晶矿场',
  CrystalPit: '六棱晶矿场',
  ManganesePit: '锰矿采矿场',
  ManganesePit_2: '珊瑚矿采矿场',
  WoodCrusher: '木材粉碎台',
  Refrigerator: '冰箱',
  CoolerBox: '保冷箱',
  CoolerPalFoodBox: '保冷饲料箱',
  PalFoodBox: '饲料箱',
  Container01_Iron: '金属箱',
  Container02_Iron: '大型金属箱',
  ItemChest: '木箱',
  ItemChest_02: '金属箱',
  ItemChest_03: '精炼金属箱',
  ItemChest_04: '帕鲁金属箱',
  BaseCampItemDispenser: '物品提取机',
  BaseCampWorkerExtraStation: '据点增援终端',
  Spa: '温泉',
  Spa2: '高阶温泉',
  Spa3: '和风温泉',
  Ancient_Spa: '古代文明温泉',
  MedicalPalBed: '简陋的帕鲁床',
  MedicalPalBed_02: '松软帕鲁床',
  MedicalPalBed_03: '大型帕鲁床',
  MedicalPalBed_04: '豪华帕鲁床',
  MedicalPalBed_05: '大型高阶帕鲁床',
  PalBed: '简陋的帕鲁床',
  PalBed_02: '松软帕鲁床',
  PalBed_03: '大型帕鲁床',
  PalBed_04: '豪华帕鲁床',
  PalBed_05: '大型高阶帕鲁床',
  HatchingPalEgg: '孵蛋器',
  ElectricHatchingPalEgg: '电气孵蛋器',
  MultiElectricHatching: '大型电气孵蛋器',
  MultiElectricHatchingPalEgg: '大型电气孵蛋器',
  CharacterRankUp: '帕鲁浓缩机',
  Lab: '帕鲁工作研究所',
  Clinic: '诊疗所',
  Ancient_Clinic: '古代文明诊疗所',
  BaseCampWorkHard: '监控台',
  BaseCampWorkHard02: '优质监控台',
  BaseCampWorkHard03: '古代文明监控台',
  Expedition: '远征站',
  GlobalPalStorage: '跨界终端',
  WorkSpeedIncrease1: 'β波发生器',
  SanityDecrease1: 'α波发生器',
  MiningTool: '矿车',
  Stump: '树桩和斧头',
  Silo: '筒仓',
  Fountain: '喷泉',
  FlowerBed: '花坛',
  ToolBoxV1: '大型工具箱',
  Cauldron: '魔女之釜',
  OlympicCauldron: '圣火台',
  TransmissionTower: '输电塔',
  Snowman: '雪人',
  PalBoxV2: '帕鲁终端',
};

function inferRegionFromCoords(pixelX: number, pixelY: number, gameX?: number, gameY?: number): string {
  if (gameX !== undefined && gameY !== undefined && gameX <= -1350 && gameY >= 1020) {
    return isZh.value ? '世界树' : 'World Tree';
  }
  if (pixelX < 660 && pixelY > 1220) return isZh.value ? '天坠之地' : 'Feybreak';
  if (pixelX >= 830 && pixelX <= 1130 && pixelY >= 1470 && pixelY <= 1720) {
    return isZh.value ? '天屿浮岛' : 'Sunlit Isles';
  }
  if (pixelX >= 660 && pixelX <= 1045 && pixelY >= 780 && pixelY <= 1180) return isZh.value ? '黑曜火山' : 'Mt. Obsidian';
  if (pixelX >= 740 && pixelX <= 1045 && pixelY >= 410 && pixelY <= 660) return isZh.value ? '樱岛' : 'Sakurajima';
  if (pixelX >= 975 && pixelX <= 1395 && pixelY >= 100 && pixelY <= 520) return isZh.value ? '白银灵峰' : 'Astral Mts';
  if (pixelX >= 1395 && pixelY >= 180 && pixelY <= 680) return isZh.value ? '干燥沙漠' : 'Desert';
  return isZh.value ? '帕洛斯群岛' : 'Palpagos';
}

function getCampDedupedCount(camp: BaseCampSummary): number {
  return dedupeBaseWorkers(camp.workerPalIds, props.save.pals).length;
}

function summarizeBaseIdentity(camp: BaseCampSummary, idx: number): {
  title: string;
  roleTag: string;
  roleIcon: string;
  region: string;
  allGroupedFacilities: Array<{ id: string; label: string; count: number }>;
} {
  const counts = new Map<string, number>();
  for (const f of camp.facilities) {
    if (f.isBuilt === false) continue;
    counts.set(f.objectId, (counts.get(f.objectId) ?? 0) + 1);
  }
  const oilCount = (counts.get('OilPump') ?? 0) + (counts.get('OilPump02') ?? 0);
  const breedCount = (counts.get('BreedFarm') ?? 0) + (counts.get('MultiElectricHatchingPalEggWithBreed') ?? 0);
  const ranchCount = counts.get('MonsterFarm') ?? 0;
  let farmCount = 0;
  let mineCount = 0;
  let factoryCount = 0;
  for (const [oid, c] of counts.entries()) {
    if (oid.includes('FarmBlock')) farmCount += c;
    if (/^(CopperPit|CoalPit|SulfurPit|QuartzPit|CrystalPit|StonePit|SkyIslandOrePit|ManganesePit)/i.test(oid)) mineCount += c;
    if (oid.includes('Factory') || oid.includes('Furnace')) factoryCount += c;
  }

  let roleTag = isZh.value ? '综合据点' : 'General Base';
  let roleIcon = './icons/base/palbox.webp';
  if (oilCount > 0 && factoryCount === 0 && farmCount === 0) {
    roleTag = isZh.value ? `原油矿场 · ${oilCount} 井` : `Oil Rig · ${oilCount}`;
    roleIcon = './icons/base/oil_pump.webp';
  } else if (breedCount > 0 && farmCount === 0 && mineCount === 0) {
    roleTag = isZh.value ? `配种基地 · ${breedCount} 场` : `Breeding · ${breedCount}`;
    roleIcon = './icons/base/breed_farm.webp';
  } else if (ranchCount >= 2 && factoryCount === 0 && mineCount === 0) {
    roleTag = isZh.value ? `牧场基地 · ${ranchCount} 座` : `Ranch · ${ranchCount}`;
    roleIcon = './icons/base/monster_farm.webp';
  } else if (farmCount > 0 || factoryCount > 0) {
    roleTag = isZh.value
      ? `综合中心${mineCount > 0 ? ` · ${mineCount} 矿` : ''}${farmCount > 0 ? ` · ${farmCount} 田` : ''}`
      : `Hub${farmCount > 0 ? ` · ${farmCount} Farms` : ''}`;
    roleIcon = './icons/base/factory.webp';
  } else if (mineCount > 0) {
    roleTag = isZh.value ? `采矿据点 · ${mineCount} 矿` : `Mining Outpost`;
    roleIcon = './icons/base/mat_copper.webp';
  }

  const region = inferRegionFromCoords(camp.pixelX, camp.pixelY, camp.gameX, camp.gameY);
  const rawTrim = (camp.name ?? '').trim();
  const isDefaultName = !rawTrim || /^新規生成拠点テンプレート名\d*\(仮\)$/.test(rawTrim);
  const title = isDefaultName
    ? (isZh.value ? `${region}据点 #${idx + 1}` : `${region} Base #${idx + 1}`)
    : rawTrim;

  const allMerged = new Map<string, number>();
  for (const [oid, c] of counts.entries()) {
    const niceLabel = oid.startsWith('FarmBlock')
      ? (isZh.value ? '农田种植园' : 'Plantation')
      : isZh.value
        ? (FRIENDLY_NAMES[oid] ?? facilityMap.value.get(oid.toLowerCase()) ?? oid)
        : (FRIENDLY_FACILITY_EN[oid] ?? facilityMap.value.get(oid.toLowerCase()) ?? oid);
    allMerged.set(niceLabel, (allMerged.get(niceLabel) ?? 0) + c);
  }
  const allGroupedFacilities = Array.from(allMerged.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([label, count], i) => ({ id: `all_${i}_${label}`, label, count }));

  return { title, roleTag, roleIcon, region, allGroupedFacilities };
}

const baseOptions = computed(() =>
  guildCamps.value.map((b, idx) => ({
    camp: b,
    dedupedWorkers: getCampDedupedCount(b),
    meta: summarizeBaseIdentity(b, idx),
  }))
);

const focusOptions = computed<Array<{ label: string; value: BaseAuditFocus }>>(() =>
  isZh.value
    ? [
        { label: '均衡检查', value: 'balanced' },
        { label: '24h 夜班', value: 'nocturnal_24h' },
        { label: '白昼产能', value: 'daytime_output' },
      ]
    : [
        { label: 'Balanced', value: 'balanced' },
        { label: '24h Night', value: 'nocturnal_24h' },
        { label: 'Daytime', value: 'daytime_output' },
      ]
);

const workGearOptions = computed<Array<{ label: string; value: BaseWorkGear }>>(() =>
  isZh.value
    ? [
        { label: '正常 1.0×', value: 'normal' },
        { label: '卖力 1.25×', value: 'hard' },
        { label: '残酷 1.5×', value: 'brutal' },
      ]
    : [
        { label: 'Normal 1.0×', value: 'normal' },
        { label: 'Hard 1.25×', value: 'hard' },
        { label: 'Brutal 1.5×', value: 'brutal' },
      ]
);

const selectedCampEntry = computed(
  () => baseOptions.value.find((o) => o.camp.baseCampId === selectedBaseId.value) ?? baseOptions.value[0]
);
const selectedCamp = computed(() => selectedCampEntry.value?.camp);

const hasLabInOtherGuildBase = computed(() =>
  guildCamps.value.some(
    (c) =>
      c.baseCampId !== selectedCamp.value?.baseCampId &&
      c.facilities.some((f) => /^Lab$/i.test(f.objectId))
  )
);

const globalBuffFacilities = computed(() =>
  (displayResult.value?.buffFacilityChecklist ?? []).filter((b) => b.group === 'global')
);
const workBuffFacilities = computed(() =>
  (displayResult.value?.buffFacilityChecklist ?? []).filter((b) => b.group === 'work')
);

const playerLevel = computed(
  () => props.player?.level ?? props.save.players[0]?.level ?? props.save.worldMeta.hostPlayerLevel ?? 1
);

function getBuffUnlockLevel(buffId: string): number {
  return BASE_BUFF_UNLOCK_LEVEL[buffId] ?? 1;
}

function getBuffTileState(b: BaseBuffFacility): 'built' | 'guild_shared' | 'recommended' | 'locked' | 'inactive' {
  if (b.built) return 'built';
  if (b.id === 'research_lab' && hasLabInOtherGuildBase.value) return 'guild_shared';
  const unlockLv = getBuffUnlockLevel(b.id);
  if (playerLevel.value < unlockLv) return 'locked';
  if (b.relevant) return 'recommended';
  return 'inactive';
}

const buffWallSummary = computed(() => {
  const all = displayResult.value?.buffFacilityChecklist ?? [];
  let built = 0;
  let recommendedMissing = 0;
  let lockedCount = 0;
  for (const b of all) {
    const st = getBuffTileState(b);
    if (st === 'built' || st === 'guild_shared') built++;
    else if (st === 'recommended') recommendedMissing++;
    else if (st === 'locked') lockedCount++;
  }
  return { total: all.length, built, recommendedMissing, lockedCount };
});

const allAuraEntries = computed(() => displayResult.value?.baseAuraChecklist ?? []);
const relevantAuraEntries = computed(() =>
  allAuraEntries.value.filter((a) => a.relevant || a.active)
);
const displayedAuraEntries = computed(() => {
  const list = auraFilterMode.value === 'all' ? allAuraEntries.value : relevantAuraEntries.value;
  return [...list].sort((a, b) => {
    const score = (x: typeof a) =>
      (x.active ? 30 : 0) + (x.ownedIdlePals.length > 0 ? 20 : 0) + (x.relevant ? 10 : 0);
    return score(b) - score(a);
  });
});

const auraSummary = computed(() => {
  const active = allAuraEntries.value.filter((a) => a.active).length;
  const idleReady = relevantAuraEntries.value.filter((a) => !a.active && a.ownedIdlePals.length > 0).length;
  return { active, idleReady, relevantCount: relevantAuraEntries.value.length, total: allAuraEntries.value.length };
});

const workerShiftFilter = ref<'all' | 'nocturnal' | 'daytime'>('all');
const workerWorkFilters = ref<WorkSuitabilityType[]>([]);
const workerSortBy = ref<'work_desc' | 'issue_first' | 'level_desc'>('work_desc');

const currentCampWorkers = computed(() => {
  const camp = selectedCamp.value;
  if (!camp) return [];
  const workPlus1Providers = new Map<WorkSuitabilityType, Set<string>>();
  for (const a of allAuraEntries.value) {
    if (a.active && a.kind === 'work_plus1' && a.workType) {
      workPlus1Providers.set(
        a.workType,
        new Set(a.deployedPals.map((dp) => dp.instanceId.toLowerCase()))
      );
    }
  }
  return dedupeBaseWorkers(camp.workerPalIds, props.save.pals).map((pal) => {
    const sp = speciesMap.value.get(pal.speciesId);
    const allWorks: Array<{ work: WorkSuitabilityType; level: number }> = [];
    if (sp) {
      const starBonus = pal.condensationStar === 4 ? 1 : 0;
      const ranchPassiveBonus = pal.passiveIds.includes('WorkSuitabilityAddRank_MonsterFarm_2')
        ? 2
        : pal.passiveIds.includes('WorkSuitabilityAddRank_MonsterFarm_1')
          ? 1
          : 0;
      const palIdLower = pal.instanceId.toLowerCase();
      for (const [wk, lv] of Object.entries(sp.workSuitability)) {
        const base = lv ?? 0;
        if (base <= 0) continue;
        const workKey = wk as WorkSuitabilityType;
        const providers = workPlus1Providers.get(workKey);
        const auraBonus =
          providers && (providers.size > 1 || !providers.has(palIdLower)) ? 1 : 0;
        const extraRanch = workKey === 'MonsterFarm' ? ranchPassiveBonus : 0;
        const bonus = starBonus + (pal.workSuitabilityBonus?.[workKey] ?? 0) + auraBonus + extraRanch;
        const total = Math.min(10, base + bonus);
        allWorks.push({ work: workKey, level: total });
      }
      allWorks.sort((a, b) => b.level - a.level);
    }
    const hasVampireOrNocturnal = pal.passiveIds.some((pid) => /Nocturnal|NonSleep|Vampire/i.test(pid));
    const isNocturnal = Boolean(sp?.isNocturnal || hasVampireOrNocturnal);
    const hasNegativePassive = pal.passiveIds.some((pid) => passiveMap.value.get(pid)?.tier === 'negative');
    const topWorkLevel = allWorks[0]?.level ?? 0;
    return { pal, sp, allWorks, works: allWorks.slice(0, 4), isNocturnal, hasNegativePassive, topWorkLevel };
  });
});

const activeWorkerCount = computed(
  () => result.value?.dedupedWorkerCount ?? currentCampWorkers.value.length
);

const worldWorkerCap = computed(() => Math.max(1, props.save.worldMeta.baseCampWorkerMaxNum ?? 15));

const activeSanReliefNote = computed(() => {
  const tags: string[] = [];
  if (displayResult.value?.activeBuffs?.some((b) => b.id === 'alpha_wave')) tags.push(isZh.value ? 'α波' : 'Alpha Wave');
  if (displayResult.value?.activeBuffs?.some((b) => b.id === 'adv_monitor')) tags.push(isZh.value ? '进阶监控台' : 'Monitor Stand');
  if (displayResult.value?.activeBuffs?.some((b) => b.id === 'clinic')) tags.push(isZh.value ? '诊疗所' : 'Clinic');
  if (allAuraEntries.value.some((a) => a.id === 'aura_shroomer_dark' && a.active)) tags.push(isZh.value ? '菇波' : 'Shroomer Noct');
  return tags.join(' + ');
});

const totalScoreDelta = computed(() =>
  (displayResult.value?.scoreBreakdown ?? []).reduce((sum, item) => sum + item.delta, 0)
);

const scoreSummaryText = computed(() => {
  const list = displayResult.value?.scoreBreakdown ?? [];
  if (list.length === 0) return isZh.value ? '零扣分，全部达标' : 'Zero deductions · All checks passed';
  return list.map((d) => `${d.labelZh} (${d.delta})`).join(' · ');
});

const resourceEstimates = computed(() =>
  (displayResult.value?.productionEstimates ?? []).filter((e) => e.category !== 'workforce')
);
const workforceEstimates = computed(() =>
  (displayResult.value?.productionEstimates ?? []).filter((e) => e.category === 'workforce')
);

const issueWorkGaps = computed(() => {
  const rank: Record<string, number> = { missing: 0, understaffed: 1, night_halt: 2, ok: 3 };
  return (displayResult.value?.workBreakdown ?? [])
    .filter((w) => w.status !== 'ok')
    .sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9));
});

const healthyWorkGaps = computed(() =>
  (displayResult.value?.workBreakdown ?? []).filter((w) => w.status === 'ok')
);

const campWorkerWorkOptions = computed(() => {
  const set = new Set<WorkSuitabilityType>();
  for (const w of currentCampWorkers.value) {
    for (const wk of w.allWorks) set.add(wk.work);
  }
  return Array.from(set).map((wk) => ({ label: getWorkLabel(wk, props.lang), value: wk }));
});

const displayedCampWorkers = computed(() => {
  const filtered = currentCampWorkers.value.filter((w) => {
    if (workerShiftFilter.value === 'nocturnal' && !w.isNocturnal) return false;
    if (workerShiftFilter.value === 'daytime' && w.isNocturnal) return false;
    if (
      workerWorkFilters.value.length > 0 &&
      !workerWorkFilters.value.every((targetWk) => w.allWorks.some((wk) => wk.work === targetWk))
    ) {
      return false;
    }
    return true;
  });
  return [...filtered].sort((a, b) => {
    if (workerSortBy.value === 'issue_first') {
      const scoreA = (a.hasNegativePassive ? 2 : 0) + (a.isNocturnal ? 0 : 1);
      const scoreB = (b.hasNegativePassive ? 2 : 0) + (b.isNocturnal ? 0 : 1);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return a.topWorkLevel - b.topWorkLevel;
    }
    if (workerSortBy.value === 'level_desc') {
      return b.pal.level - a.pal.level || b.topWorkLevel - a.topWorkLevel;
    }
    if (workerWorkFilters.value.length > 0) {
      const la = workerWorkFilters.value.reduce((s, tw) => s + (a.allWorks.find((x) => x.work === tw)?.level ?? 0), 0);
      const lb = workerWorkFilters.value.reduce((s, tw) => s + (b.allWorks.find((x) => x.work === tw)?.level ?? 0), 0);
      if (lb !== la) return lb - la;
    }
    return b.topWorkLevel - a.topWorkLevel || b.pal.level - a.pal.level;
  });
});

function findDaytimeWorkerToReplace(workType: WorkSuitabilityType): string | null {
  const sleeping = currentCampWorkers.value.find(
    (w) => !w.isNocturnal && w.allWorks.some((wk) => wk.work === workType)
  );
  if (!sleeping) return null;
  return formatSpeciesDisplayName(sleeping.pal.speciesId, speciesMap.value, props.lang);
}

function toggleScoreLedger() {
  showScoreLedger.value = !showScoreLedger.value;
}

async function jumpToWorkGap(workType: WorkSuitabilityType) {
  activeSubTab.value = 'roster';
  await nextTick();
  const target = document.getElementById(`wb-gap-${workType}`);
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    highlightedGapWork.value = workType;
    window.setTimeout(() => {
      if (highlightedGapWork.value === workType) highlightedGapWork.value = null;
    }, 1400);
  }
}

async function jumpToWorkAudit() {
  activeSubTab.value = 'roster';
  await nextTick();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function filterRosterByWork(workType: WorkSuitabilityType) {
  activeSubTab.value = 'roster';
  workerShiftFilter.value = 'all';
  workerWorkFilters.value = [workType];
  workerSortBy.value = 'work_desc';
  await nextTick();
  rosterSectionEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

const issueCount = computed(
  () => (result.value?.workBreakdown.filter((w) => w.status !== 'ok').length ?? 0)
);

/** 第一眼最优先整改项（最多 3 条，直给“现在先改什么”与一键跳转） */
const topPriorityActions = computed(() => {
  const res = displayResult.value;
  const camp = selectedCamp.value;
  if (!res || !camp) return [] as Array<{ key: string; severity: 'error' | 'warn'; text: string; jumpWork?: WorkSuitabilityType; jumpTab?: 'roster' | 'buffs' }>;
  const actions: Array<{ key: string; severity: 'error' | 'warn'; text: string; jumpWork?: WorkSuitabilityType; jumpTab?: 'roster' | 'buffs' }> = [];
  if (camp.palBedCount < activeWorkerCount.value) {
    const miss = activeWorkerCount.value - camp.palBedCount;
    actions.push({
      key: 'beds',
      severity: 'error',
      text: isZh.value ? `补建 ${miss} 张帕鲁床（易掉 SAN）` : `Build ${miss} more Pal bed(s) (SAN risk)`,
    });
  }
  for (const p of res.sustainability?.pillars ?? []) {
    if (p.status === 'error' || p.status === 'warn') {
      actions.push({
        key: `pillar-${p.key}`,
        severity: p.status === 'error' ? 'error' : 'warn',
        text: `${p.labelZh}：${p.headlineZh}`,
        jumpWork: p.jumpWorkType,
      });
    }
  }
  for (const gap of issueWorkGaps.value) {
    if (actions.some((a) => a.jumpWork === gap.workType)) continue;
    const wkLbl = getWorkLabel(gap.workType, props.lang);
    const statusTxt =
      gap.status === 'missing'
        ? (isZh.value ? '无人负责' : 'uncovered')
        : gap.status === 'night_halt'
          ? (isZh.value ? '夜间停工' : 'halts at night')
          : (isZh.value ? '等级偏低' : 'level low');
    actions.push({
      key: `gap-${gap.workType}`,
      severity: gap.status === 'missing' ? 'error' : 'warn',
      text: `${wkLbl}${isZh.value ? '·' : ': '}${statusTxt}`,
      jumpWork: gap.workType,
    });
  }
  actions.sort((a, b) => (a.severity === 'error' ? 0 : 1) - (b.severity === 'error' ? 0 : 1));
  return actions.slice(0, 3);
});

const labSummary = computed(() => displayResult.value?.labSummary ?? null);

const labTopBonusChips = computed(() => {
  const lab = labSummary.value;
  if (!lab) return [] as Array<{ label: string; accent: 'cyan' | 'emerald' | 'gold' | 'purple' }>;
  const chips: Array<{ label: string; accent: 'cyan' | 'emerald' | 'gold' | 'purple' }> = [];
  if (lab.oilExtractionBonusPct > 0) {
    chips.push({
      label: isZh.value ? `采油速度 +${lab.oilExtractionBonusPct}%` : `Oil Speed +${lab.oilExtractionBonusPct}%`,
      accent: 'gold',
    });
  }
  if (lab.farmYieldBonusPct > 0) {
    chips.push({
      label: isZh.value ? `农田收成 +${lab.farmYieldBonusPct}%` : `Crop Yield +${lab.farmYieldBonusPct}%`,
      accent: 'emerald',
    });
  }
  if (lab.farmGrowthBonusPct > 0) {
    chips.push({
      label: isZh.value ? `农田生长 +${lab.farmGrowthBonusPct}%` : `Crop Growth +${lab.farmGrowthBonusPct}%`,
      accent: 'emerald',
    });
  }
  if (lab.powerConsumptionReducePct > 0) {
    chips.push({
      label: isZh.value ? `据点省电 -${lab.powerConsumptionReducePct}%` : `Power Use -${lab.powerConsumptionReducePct}%`,
      accent: 'cyan',
    });
  }
  if (lab.expeditionTimeReducePct > 0) {
    chips.push({
      label: isZh.value ? `远征省时 -${lab.expeditionTimeReducePct}%` : `Exped. Time -${lab.expeditionTimeReducePct}%`,
      accent: 'purple',
    });
  }
  if (lab.expeditionRewardBonusPct > 0) {
    chips.push({
      label: isZh.value ? `远征奖励 +${lab.expeditionRewardBonusPct}%` : `Exped. Loot +${lab.expeditionRewardBonusPct}%`,
      accent: 'purple',
    });
  }
  for (const br of lab.branches) {
    if (br.workSpeedBonusPct > 0) {
      chips.push({
        label: isZh.value
          ? `${getWorkLabel(br.workType, 'zh')} +${br.workSpeedBonusPct}%`
          : `${getWorkLabel(br.workType, 'en')} +${br.workSpeedBonusPct}%`,
        accent: 'cyan',
      });
    }
  }
  return chips;
});

watch(
  () => [props.initialBaseCampId, props.navigationTick] as const,
  ([initId]) => {
    if (initId && guildCamps.value.some((b) => b.baseCampId === initId)) {
      selectedBaseId.value = initId;
    }
  },
  { immediate: true }
);

watch(
  guildCamps,
  (camps) => {
    if (!camps.some((b) => b.baseCampId === selectedBaseId.value)) {
      const initId = props.initialBaseCampId;
      selectedBaseId.value =
        (initId && camps.some((b) => b.baseCampId === initId) ? initId : camps[0]?.baseCampId) ?? '';
    }
  },
  { immediate: true }
);

watch(selectedBaseId, () => {
  workerWorkFilters.value = [];
});

let auditSeq = 0;

watch(
  () => [
    selectedBaseId.value,
    focus.value,
    workGear.value,
    props.save,
    props.guild,
    props.gameData.species.length,
    props.gameData.facilities.length,
  ],
  async () => {
    const seq = ++auditSeq;
    const camp = guildCamps.value.find((b) => b.baseCampId === selectedBaseId.value) ?? guildCamps.value[0];
    if (!camp) {
      result.value = null;
      return;
    }
    const lockedIds = props.save.baseCamps
      .filter((b) => b.baseCampId !== camp.baseCampId)
      .flatMap((b) => b.workerPalIds);
    const nextRes = await auditBaseCamp({
      baseCamp: camp,
      guild: props.guild,
      focus: focus.value,
      workGear: workGear.value,
      candidatePals: getLocalWorldPals(props.save.pals),
      lockedOtherBasePalIds: lockedIds,
      gameData: {
        species: props.gameData.species,
        passives: props.gameData.passives,
        facilities: props.gameData.facilities,
      },
    });
    if (seq === auditSeq) {
      result.value = nextRes;
    }
  },
  { immediate: true }
);
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 18px;">
    <!-- 简洁单行页头 + 轻量操作 -->
    <div class="wb-page-header" style="margin-bottom: 0; align-items: center;">
      <h1 class="wb-page-title">{{ isZh ? '据点产能与挂机体检' : 'Base Production & Telemetry' }}</h1>
      <div v-if="selectedCamp" style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
        <n-button size="small" quaternary @click="showFacilityLedger = !showFacilityLedger">
          <template #icon><Hammer :size="13" /></template>
          {{ isZh ? `实建设施 (${selectedCamp.facilities.length})` : `Structures (${selectedCamp.facilities.length})` }}
          <component :is="showFacilityLedger ? ChevronUp : ChevronDown" :size="13" style="margin-left: 2px;" />
        </n-button>
        <n-button size="small" secondary @click="emit('locate-camp', selectedCamp)">
          <template #icon><Compass :size="13" /></template>
          {{ isZh ? '在地图定位' : 'Locate' }}
        </n-button>
      </div>
    </div>

    <!-- 无外框清爽据点切换条 + 口径与监控台换挡 -->
    <div v-if="baseOptions.length === 0" class="wb-card" style="padding: 28px 16px;">
      <n-empty
        :description="
          isZh
            ? '当前视角下暂无已建造的据点（联机存档可在顶栏切换「本公会 / 全服」或切换玩家）。'
            : 'No bases found in the current view (in co-op saves, switch Guild / Server or player in the top bar).'
        "
      />
    </div>
    <div v-else style="display: flex; flex-direction: column; gap: 10px;">
      <div class="wb-base-switcher" role="tablist" :aria-label="isZh ? '据点切换' : 'Base switcher'">
        <button
          v-for="opt in baseOptions"
          :key="opt.camp.baseCampId"
          type="button"
          role="tab"
          class="wb-base-tab"
          :class="{ 'is-active': selectedCamp?.baseCampId === opt.camp.baseCampId }"
          :aria-selected="selectedCamp?.baseCampId === opt.camp.baseCampId"
          @click="selectedBaseId = opt.camp.baseCampId"
        >
          <div class="wb-base-tab-icon">
            <img :src="opt.meta.roleIcon" alt="" decoding="sync" />
          </div>
          <div style="min-width: 0; flex: 1;">
            <div style="display: flex; align-items: center; gap: 6px; min-width: 0;">
              <strong style="font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                {{ opt.meta.title }}
              </strong>
              <span class="wb-muted tabular-nums" style="font-size: 11px; flex-shrink: 0;">
                ({{ Math.round(opt.camp.gameX) }}, {{ Math.round(opt.camp.gameY) }})
              </span>
            </div>
            <div class="wb-muted tabular-nums" style="font-size: 11.5px; margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
              {{ opt.meta.roleTag }} · {{ isZh ? `${opt.dedupedWorkers} 只在岗 · ${opt.camp.facilities.length} 设施` : `${opt.dedupedWorkers} active · ${opt.camp.facilities.length} built` }}
            </div>
          </div>
        </button>
      </div>

      <div v-if="showFacilityLedger && selectedCampEntry" class="wb-facility-ledger">
        <div v-for="item in selectedCampEntry.meta.allGroupedFacilities" :key="item.id" class="wb-facility-ledger-item">
          <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">{{ item.label }}</span>
          <strong class="tabular-nums" style="color: var(--wb-accent); flex-shrink: 0;">×{{ item.count }}</strong>
        </div>
      </div>
    </div>

    <template v-if="displayResult && selectedCamp && selectedCampEntry">
      <!-- 4 张安静高对比 KPI 卡 -->
      <div class="wb-kpi-grid">
        <div
          role="button"
          tabindex="0"
          class="wb-stat-card is-clickable"
          :class="displayResult.healthScore >= 80 ? '' : displayResult.healthScore >= 55 ? 'is-gold' : 'is-danger'"
          @click="toggleScoreLedger"
          @keydown.enter.prevent="toggleScoreLedger"
          @keydown.space.prevent="toggleScoreLedger"
        >
          <div class="wb-stat-head">
            <span class="wb-stat-label">{{ isZh ? '据点运营评分' : 'Base Score' }}</span>
            <span class="wb-stat-pct">{{ displayResult.healthScore >= 80 ? (isZh ? '稳健' : 'Healthy') : displayResult.healthScore >= 55 ? (isZh ? '偏紧' : 'Tight') : (isZh ? '隐患' : 'At Risk') }}</span>
          </div>
          <div class="wb-stat-body">
            <div class="wb-stat-body-row">
              <div class="wb-stat-value">
                <span class="wb-stat-num">{{ displayResult.healthScore }}</span>
                <span class="wb-stat-denom">/ 100</span>
              </div>
              <div class="wb-stat-emblem" aria-hidden="true">
                <img :src="'./icons/base/work_stand.webp'" alt="" />
              </div>
            </div>
            <div class="wb-stat-track">
              <div class="wb-stat-fill" :style="{ width: `${displayResult.healthScore}%` }" />
            </div>
          </div>
          <div class="wb-stat-foot">
            <span class="wb-stat-meta">
              {{
                (displayResult.scoreBreakdown?.length ?? 0) === 0
                  ? (isZh ? '零扣分 · 全部达标' : 'Zero deductions · Passed')
                  : (isZh ? `${displayResult.scoreBreakdown?.length} 项扣分（总 ${totalScoreDelta} 分）` : `${displayResult.scoreBreakdown?.length} ${(displayResult.scoreBreakdown?.length ?? 0) === 1 ? 'penalty' : 'penalties'} (${totalScoreDelta} pts)`)
              }}
            </span>
            <span class="wb-stat-action" style="color: var(--wb-accent);">
              {{ showScoreLedger ? (isZh ? '收起 ▴' : 'Hide ▴') : (isZh ? '明细 ▾' : 'Details ▾') }}
            </span>
          </div>
        </div>

        <div
          role="button"
          tabindex="0"
          class="wb-stat-card is-clickable"
          @click="activeSubTab = 'buffs'"
          @keydown.enter.prevent="activeSubTab = 'buffs'"
          @keydown.space.prevent="activeSubTab = 'buffs'"
        >
          <div class="wb-stat-head">
            <span class="wb-stat-label">{{ isZh ? '在岗帕鲁 / 上限' : 'Workers / Cap' }}</span>
            <span class="wb-stat-pct">
              {{ Math.min(100, Math.round((activeWorkerCount / worldWorkerCap) * 100)) }}%
            </span>
          </div>
          <div class="wb-stat-body">
            <div class="wb-stat-body-row">
              <div class="wb-stat-value">
                <span class="wb-stat-num">{{ activeWorkerCount }}</span>
                <span class="wb-stat-denom">/ {{ worldWorkerCap }}{{ isZh ? ' 只' : '' }}</span>
              </div>
              <div class="wb-stat-emblem" aria-hidden="true">
                <img :src="'./icons/base/palbox.webp'" alt="" />
              </div>
            </div>
            <div class="wb-stat-track">
              <div
                class="wb-stat-fill"
                :style="{ width: `${Math.min(100, Math.round((activeWorkerCount / worldWorkerCap) * 100))}%` }"
              />
            </div>
          </div>
          <div class="wb-stat-foot">
            <span class="wb-stat-meta">
              {{
                isZh
                  ? `增益 ${buffWallSummary.built}/${buffWallSummary.total} · 光环 ${auraSummary.active}${labSummary?.completedCount ? ` · 研究所 ${labSummary.completedCount}/${labSummary.totalCount}` : ''}`
                  : `Buffs ${buffWallSummary.built}/${buffWallSummary.total} · Auras ${auraSummary.active}${labSummary?.completedCount ? ` · Lab ${labSummary.completedCount}/${labSummary.totalCount}` : ''}`
              }}
            </span>
            <span class="wb-stat-action">{{ isZh ? '增益' : 'Buffs' }}</span>
          </div>
        </div>

        <div class="wb-stat-card" :class="selectedCamp.palBedCount >= activeWorkerCount ? '' : 'is-danger'">
          <div class="wb-stat-head">
            <span class="wb-stat-label">{{ isZh ? '帕鲁床位与温泉' : 'Beds & Hot Springs' }}</span>
            <span class="wb-stat-pct">
              {{ selectedCamp.palBedCount >= activeWorkerCount ? (isZh ? '充足' : 'Enough') : (isZh ? `缺 ${activeWorkerCount - selectedCamp.palBedCount} 张` : `-${activeWorkerCount - selectedCamp.palBedCount} beds`) }}
            </span>
          </div>
          <div class="wb-stat-body">
            <div class="wb-stat-body-row">
              <div class="wb-stat-value">
                <span class="wb-stat-num">{{ selectedCamp.palBedCount }}</span>
                <span class="wb-stat-denom">{{ isZh ? `床 · ${selectedCamp.hotSpringCount} 温泉` : `beds · ${selectedCamp.hotSpringCount} ${selectedCamp.hotSpringCount === 1 ? 'spring' : 'springs'}` }}</span>
              </div>
              <div class="wb-stat-emblem" aria-hidden="true">
                <img :src="'./icons/base/pal_bed.webp'" alt="" />
              </div>
            </div>
            <div class="wb-stat-track">
              <div
                class="wb-stat-fill"
                :style="{
                  width: `${activeWorkerCount === 0 ? 100 : Math.min(100, Math.round((selectedCamp.palBedCount / activeWorkerCount) * 100))}%`,
                }"
              />
            </div>
          </div>
          <div class="wb-stat-foot">
            <span class="wb-stat-meta">
              {{
                selectedCamp.palBedCount >= activeWorkerCount
                  ? (activeSanReliefNote
                      ? (isZh ? `减SAN已生效：${activeSanReliefNote}` : `SAN relief: ${activeSanReliefNote}`)
                      : (isZh ? '床位覆盖全部在岗帕鲁' : 'Beds cover all workers'))
                  : (isZh ? `缺 ${activeWorkerCount - selectedCamp.palBedCount} 张床，易掉 SAN` : `Missing ${activeWorkerCount - selectedCamp.palBedCount} bed(s), SAN drops fast`)
              }}
            </span>
          </div>
        </div>

        <div
          role="button"
          tabindex="0"
          class="wb-stat-card is-clickable"
          :class="issueCount === 0 ? '' : 'is-danger'"
          @click="jumpToWorkAudit"
          @keydown.enter.prevent="jumpToWorkAudit"
          @keydown.space.prevent="jumpToWorkAudit"
        >
          <div class="wb-stat-head">
            <span class="wb-stat-label">{{ isZh ? '工种与告警' : 'Work & Alerts' }}</span>
            <span class="wb-stat-pct">{{ issueCount === 0 ? (isZh ? '达标' : 'OK') : (isZh ? `${issueCount} 项待处理` : `${issueCount} issue(s)`) }}</span>
          </div>
          <div class="wb-stat-body">
            <div class="wb-stat-body-row">
              <div class="wb-stat-value">
                <span class="wb-stat-num" :style="issueCount > 0 ? 'color: var(--wb-danger);' : ''">{{ issueCount === 0 ? displayResult.workBreakdown.length : issueCount }}</span>
                <span class="wb-stat-denom">/ {{ displayResult.workBreakdown.length }} {{ isZh ? '工种' : 'types' }}</span>
              </div>
              <div class="wb-stat-emblem" aria-hidden="true">
                <img :src="'./icons/base/factory.webp'" alt="" />
              </div>
            </div>
            <div class="wb-stat-track">
              <div
                class="wb-stat-fill"
                :style="{
                  width: `${
                    displayResult.workBreakdown.length === 0 || issueCount === 0
                      ? 100
                      : Math.max(8, Math.min(100, Math.round((issueCount / displayResult.workBreakdown.length) * 100)))
                  }%`,
                }"
              />
            </div>
          </div>
          <div class="wb-stat-foot">
            <span class="wb-stat-meta">{{ issueCount === 0 ? (isZh ? '所有设施工种均已覆盖' : 'All work types covered') : (isZh ? '查看缺口与帕鲁箱替补' : 'Check gaps & subs') }}</span>
            <span class="wb-stat-action">{{ isZh ? '在岗' : 'Roster' }}</span>
          </div>
        </div>
      </div>

      <!-- 极简可折叠 100 分核算条（纯文字单行摘要，零多余彩色药丸） -->
      <div class="wb-score-ledger" :style="showScoreLedger ? 'border-color: rgba(45, 212, 191, 0.3);' : ''">
        <div
          role="button"
          tabindex="0"
          class="wb-score-ledger-head"
          :aria-expanded="showScoreLedger"
          @click="toggleScoreLedger"
          @keydown.enter.prevent="toggleScoreLedger"
          @keydown.space.prevent="toggleScoreLedger"
        >
          <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1;">
            <span class="wb-score-equation">
              <span class="wb-muted">100</span>
              <span v-if="totalScoreDelta < 0" style="color: var(--wb-danger); font-weight: 600;">{{ totalScoreDelta }}</span>
              <span v-else style="color: var(--wb-emerald); font-weight: 600;">-0</span>
              <span class="wb-muted">=</span>
              <strong :style="{ color: displayResult.healthScore >= 80 ? 'var(--wb-emerald)' : displayResult.healthScore >= 55 ? 'var(--wb-gold)' : 'var(--wb-danger)' }">
                {{ displayResult.healthScore }}{{ isZh ? ' 分' : ' pts' }}
              </strong>
            </span>
            <span class="wb-score-ledger-summary-text">{{ scoreSummaryText }}</span>
          </div>
          <span class="wb-score-ledger-toggle" style="font-size: 12px; color: var(--wb-muted); display: inline-flex; align-items: center; gap: 3px; flex-shrink: 0; transition: color 0.14s ease;">
            {{ showScoreLedger ? (isZh ? '收起依据' : 'Hide log') : (isZh ? '核对依据' : 'Breakdown') }}
            <component :is="showScoreLedger ? ChevronUp : ChevronDown" :size="14" />
          </span>
        </div>

        <div v-if="showScoreLedger" class="wb-score-ledger-body">
          <div v-if="!displayResult.scoreBreakdown || displayResult.scoreBreakdown.length === 0" class="wb-muted" style="font-size: 12.5px;">
            {{ isZh ? '✓ 基准 100 分，所有挂机底线与工种均达标。' : '✓ Baseline 100 pts — all idle checks & work types pass.' }}
          </div>
          <div
            v-for="(item, idx) in displayResult.scoreBreakdown"
            :key="`${item.category}_${idx}`"
            class="wb-ledger-row"
            :class="{ 'is-minor': Math.abs(item.delta) <= 6 }"
          >
            <span class="wb-ledger-delta">{{ item.delta }}{{ isZh ? ' 分' : ' pt' }}</span>
            <div style="min-width: 0; flex: 1;">
              <strong style="font-size: 12.5px; color: var(--wb-text);">{{ item.labelZh }}</strong>
              <div class="wb-muted" style="font-size: 11.5px; margin-top: 2px;">{{ item.reasonZh }}</div>
            </div>
          </div>
        </div>
      </div>

      <!-- 第一眼优先整改条：把“我现在最该先改哪 1–3 件事”直接顶置在次级页签上方 -->
      <div
        v-if="topPriorityActions.length > 0"
        class="wb-priority-fix-strip"
        :class="{ 'is-risk': topPriorityActions.some((a) => a.severity === 'error') }"
      >
        <div class="wb-priority-fix-list">
          <strong style="font-size: 12px; letter-spacing: 0.02em;" :style="{ color: topPriorityActions.some((a) => a.severity === 'error') ? 'var(--wb-danger)' : 'var(--wb-gold-soft)' }">
            {{ isZh ? '优先整改' : 'Fix First' }}
          </strong>
          <span v-for="(act, idx) in topPriorityActions" :key="act.key" style="display: inline-flex; align-items: center; gap: 5px;">
            <span class="wb-muted tabular-nums" style="font-size: 11px;">{{ idx + 1 }}.</span>
            <span>{{ act.text }}</span>
          </span>
        </div>
        <div style="display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0;">
          <n-button
            v-if="topPriorityActions.find((a) => a.jumpWork)?.jumpWork"
            size="tiny"
            secondary
            :type="topPriorityActions.some((a) => a.severity === 'error') ? 'error' : 'warning'"
            @click="jumpToWorkGap(topPriorityActions.find((a) => a.jumpWork)!.jumpWork!)"
          >
            {{ isZh ? '直达挑箱内替补' : 'Find Sub in Box' }}
          </n-button>
          <n-button v-else size="tiny" quaternary @click="jumpToWorkAudit">
            {{ isZh ? '查看在岗明细' : 'Inspect Roster' }}
          </n-button>
        </div>
      </div>

      <!-- 全站统一极简下划线二级 Tab + 右侧换挡与口径微控条 -->
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; border-bottom: 1px solid var(--wb-border);">
        <div class="wb-subtabs" role="tablist" style="border-bottom: none;">
          <button
            type="button"
            role="tab"
            class="wb-subtab"
            :class="{ 'is-active': activeSubTab === 'overview' }"
            :aria-selected="activeSubTab === 'overview'"
            @click="activeSubTab = 'overview'"
          >
            <span>{{ isZh ? '体检与产能' : 'Health & Output' }}</span>
            <span class="wb-subtab-count">{{ displayResult.productionEstimates?.length ?? 0 }}</span>
          </button>
          <button
            type="button"
            role="tab"
            class="wb-subtab"
            :class="{ 'is-active': activeSubTab === 'buffs' }"
            :aria-selected="activeSubTab === 'buffs'"
            @click="activeSubTab = 'buffs'"
          >
            <span>{{ isZh ? '增益、研究所与光环' : 'Buffs, Lab & Auras' }}</span>
            <span class="wb-subtab-count">
              {{ buffWallSummary.built }}/{{ buffWallSummary.total }}<template v-if="labSummary?.completedCount"> · {{ isZh ? '研' : 'Lab' }} {{ labSummary.completedCount }}</template>
            </span>
          </button>
          <button
            type="button"
            role="tab"
            class="wb-subtab"
            :class="{ 'is-active': activeSubTab === 'roster' }"
            :aria-selected="activeSubTab === 'roster'"
            @click="activeSubTab = 'roster'"
          >
            <span>{{ isZh ? '在岗与替补' : 'Roster & Swaps' }}</span>
            <span class="wb-subtab-count" :style="issueCount > 0 ? 'color: var(--wb-danger);' : ''">
              {{ issueCount > 0 ? (isZh ? `${issueCount} 告警 · ` : `${issueCount} ! · `) : '' }}{{ currentCampWorkers.length }}{{ isZh ? ' 只' : '' }}
            </span>
          </button>
        </div>

        <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding-bottom: 6px;">
          <n-radio-group v-model:value="focus" size="small">
            <n-radio-button v-for="fo in focusOptions" :key="fo.value" :value="fo.value">
              {{ fo.label }}
            </n-radio-button>
          </n-radio-group>
          <div style="display: inline-flex; align-items: center; gap: 6px;">
            <Gauge :size="13" style="color: var(--wb-muted);" />
            <n-radio-group v-model:value="workGear" size="small">
              <n-radio-button v-for="go in workGearOptions" :key="go.value" :value="go.value">
                {{ go.label }}
              </n-radio-button>
            </n-radio-group>
          </div>
        </div>
      </div>

      <!-- ==================== TAB 1: 体检与产能 ==================== -->
      <template v-if="activeSubTab === 'overview'">
        <!-- 4 列等高 24h 挂机底线（平铺在画布上，去掉外层套娃大框与药丸堆砌） -->
        <div v-if="displayResult.sustainability" style="display: flex; flex-direction: column; gap: 10px;">
          <div style="display: flex; justify-content: space-between; align-items: baseline; gap: 10px; flex-wrap: wrap;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <strong style="font-size: 14px; color: var(--wb-text);">{{ isZh ? '24h 挂机底线' : '24h Idle Sustainability' }}</strong>
              <span
                style="font-size: 12px; font-weight: 500;"
                :style="{
                  color:
                    displayResult.sustainability.overall === 'sustainable'
                      ? 'var(--wb-emerald)'
                      : displayResult.sustainability.overall === 'watch'
                        ? 'var(--wb-gold)'
                        : 'var(--wb-danger)',
                }"
              >
                · {{ displayResult.sustainability.verdictZh }}
              </span>
            </div>
          </div>

          <div class="wb-pillars-grid">
            <div
              v-for="p in displayResult.sustainability.pillars"
              :key="p.key"
              class="wb-pillar-card"
              :class="`is-${p.status}`"
            >
              <div class="wb-pillar-head">
                <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
                  <div class="wb-pillar-icon-wrap">
                    <img :src="p.iconPath" alt="" decoding="sync" />
                  </div>
                  <span style="font-size: 13px; font-weight: 600; color: var(--wb-text);">{{ p.labelZh }}</span>
                </div>
                <span style="display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; font-weight: 500;" :style="{ color: p.status === 'ok' ? 'var(--wb-emerald)' : p.status === 'warn' ? 'var(--wb-gold)' : 'var(--wb-danger)' }">
                  <span class="wb-status-dot" :class="`is-${p.status}`" />
                  {{ p.status === 'ok' ? (isZh ? '稳健' : 'OK') : p.status === 'warn' ? (isZh ? '关注' : 'Watch') : (isZh ? '风险' : 'Risk') }}
                </span>
              </div>

              <div>
                <div style="font-size: 13px; font-weight: 600; color: var(--wb-text-strong);">{{ p.headlineZh }}</div>
                <div class="tabular-nums" style="font-size: 12px; color: var(--wb-muted); margin-top: 2px;">
                  {{ p.metricText }}
                </div>
              </div>

              <div class="wb-pillar-bar">
                <div
                  class="wb-pillar-bar-fill"
                  :style="{
                    width: `${Math.max(4, Math.min(100, p.ratioPercent ?? 100))}%`,
                    background:
                      p.status === 'ok'
                        ? 'var(--wb-emerald)'
                        : p.status === 'warn'
                          ? 'var(--wb-gold)'
                          : 'var(--wb-danger)',
                  }"
                />
              </div>

              <div v-if="p.status !== 'ok'" class="wb-muted" style="font-size: 11.5px; line-height: 1.5;">{{ p.detailZh }}</div>

              <div v-if="p.jumpWorkType" style="display: flex;">
                <button type="button" class="wb-pillar-jump-btn" @click="jumpToWorkGap(p.jumpWorkType)">
                  {{ isZh ? `去挑箱内${getWorkLabel(p.jumpWorkType, lang)}替补` : `Find ${getWorkLabel(p.jumpWorkType, lang)} Sub` }}
                  <ArrowDownRight :size="12" />
                </button>
              </div>

              <div v-if="p.status !== 'ok' && p.evidenceTags && p.evidenceTags.length > 0" class="wb-pillar-evidence-line">
                {{ p.evidenceTags.join(' · ') }}
              </div>
            </div>
          </div>
        </div>

        <!-- 预估每小时产能（无外层大框，平铺 2 列，公式按需展开） -->
        <div style="display: flex; flex-direction: column; gap: 10px;">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;">
            <div style="display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap;">
              <strong style="font-size: 14px; color: var(--wb-text);">{{ isZh ? '预估每小时产能' : 'Est. Hourly Output' }}</strong>
              <span class="wb-muted" style="font-size: 12px;">
                {{
                  isZh
                    ? `监控台 ${workGear === 'brutal' ? '残酷 1.5×' : workGear === 'hard' ? '卖力 1.25×' : '正常 1.0×'} · 含增益雕像、研究所与光环宠`
                    : `Mode: ${workGear === 'brutal' ? 'Brutal 1.5×' : workGear === 'hard' ? 'Hard 1.25×' : 'Normal 1.0×'} · incl. statues, Lab & auras`
                }}
              </span>
              <button
                v-if="labSummary && labSummary.completedCount > 0"
                type="button"
                class="wb-res-link-chip tabular-nums"
                @click="activeSubTab = 'buffs'"
              >
                {{ isZh ? `研究所 ${labSummary.completedCount}/${labSummary.totalCount}` : `Lab ${labSummary.completedCount}/${labSummary.totalCount}` }}
              </button>
            </div>
            <n-button size="tiny" quaternary @click="showFormulas = !showFormulas">
              <template #icon><component :is="showFormulas ? EyeOff : Eye" :size="13" /></template>
              {{ showFormulas ? (isZh ? '隐藏公式' : 'Hide Formulas') : (isZh ? '查看推导公式' : 'Show Formulas') }}
            </n-button>
          </div>

          <div
            v-if="!displayResult.productionEstimates || displayResult.productionEstimates.length === 0"
            class="wb-card wb-muted"
            style="font-size: 12.5px;"
          >
            {{ isZh ? '当前据点未检测到矿场、采油机、农田、牧场或流水线设施（可能为纯配种或传送中转基地）。' : 'No mines, oil extractors, farms, ranches, or assembly lines detected here.' }}
          </div>

          <template v-else>
            <div v-if="resourceEstimates.length > 0" class="wb-prod-grid">
              <div
                v-for="est in resourceEstimates"
                :key="est.key"
                class="wb-prod-card"
                :class="`is-${est.status}`"
              >
                <div class="wb-prod-top">
                  <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1;">
                    <div class="wb-prod-icon">
                      <img :src="est.iconPath || getWorkIcon(est.workType)" alt="" decoding="sync" />
                    </div>
                    <div style="min-width: 0; flex: 1;">
                      <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                        <strong style="font-size: 13.5px; color: var(--wb-text-strong);">{{ est.labelZh }}</strong>
                        <span class="wb-muted tabular-nums" style="font-size: 11.5px;">×{{ est.facilityCount }}</span>
                        <span
                          v-if="est.status !== 'optimal'"
                          style="font-size: 11px; font-weight: 600;"
                          :style="{ color: est.status === 'stalled' ? 'var(--wb-danger)' : 'var(--wb-gold)' }"
                        >
                          · {{ est.status === 'stalled' ? (isZh ? '停摆' : 'Stalled') : (isZh ? '受限' : 'Limited') }}
                        </span>
                      </div>
                      <div class="wb-muted" style="font-size: 11.5px; margin-top: 2px; line-height: 1.4;">{{ est.noteZh }}</div>
                    </div>
                  </div>
                  <div style="text-align: right; flex-shrink: 0;">
                    <b
                      class="tabular-nums"
                      style="font-size: 20px; letter-spacing: -0.02em;"
                      :style="{ color: est.status === 'stalled' ? 'var(--wb-danger)' : est.status === 'limited' ? 'var(--wb-gold)' : 'var(--wb-text-strong)' }"
                    >
                      ~{{ est.estimatedPerHour }}
                    </b>
                    <div class="wb-muted" style="font-size: 11px;">{{ est.unitZh }}</div>
                  </div>
                </div>

                <div v-if="est.workerBreakdown && est.workerBreakdown.length > 0" class="wb-prod-workers">
                  <button
                    v-for="wb in est.workerBreakdown"
                    :key="wb.speciesId"
                    type="button"
                    class="wb-prod-worker-pill is-clickable"
                    :title="isZh ? `点击去「在岗与替补」筛选 ${getWorkLabel(est.workType, lang)}` : `Filter Roster by ${getWorkLabel(est.workType, lang)}`"
                    @click="filterRosterByWork(est.workType)"
                  >
                    <PalAvatar :species="speciesMap.get(wb.speciesId)" :species-id="wb.speciesId" :size="18" :lang="lang" />
                    <span class="wb-pal-name-row">
                      <PalElementIcons :elements="speciesMap.get(wb.speciesId)?.elements" :size="11" :gap="1" :lang="lang" />
                      <span>{{ formatSpeciesDisplayName(wb.speciesId, speciesMap, lang) }}</span>
                    </span>
                    <span style="color: var(--wb-accent);">×{{ wb.count }}</span>
                    <span class="wb-muted">Lv.{{ wb.maxLv }}</span>
                  </button>
                </div>

                <div v-if="showFormulas && est.formulaZh" class="wb-prod-formula">
                  {{ est.formulaZh }}
                </div>
              </div>
            </div>

            <template v-if="workforceEstimates.length > 0">
              <div class="wb-muted" style="font-size: 12px; margin-top: 4px;">{{ isZh ? '按需制造与冶炼工力' : 'On-Demand Crafting & Smelting Power' }}</div>
              <div class="wb-prod-grid">
                <div
                  v-for="est in workforceEstimates"
                  :key="est.key"
                  class="wb-prod-card"
                  :class="`is-${est.status}`"
                >
                  <div class="wb-prod-top">
                    <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1;">
                      <div class="wb-prod-icon">
                        <img :src="est.iconPath || getWorkIcon(est.workType)" alt="" decoding="sync" />
                      </div>
                      <div style="min-width: 0; flex: 1;">
                        <div style="display: flex; align-items: center; gap: 6px;">
                          <strong style="font-size: 13.5px; color: var(--wb-text-strong);">{{ est.labelZh }}</strong>
                          <span class="wb-muted tabular-nums" style="font-size: 11.5px;">×{{ est.facilityCount }}</span>
                        </div>
                        <div class="wb-muted" style="font-size: 11.5px; margin-top: 2px;">{{ est.noteZh }}</div>
                      </div>
                    </div>
                    <div style="text-align: right; flex-shrink: 0;">
                      <b class="tabular-nums" style="font-size: 20px; color: var(--wb-text-strong);">~{{ est.estimatedPerHour }}</b>
                      <div class="wb-muted" style="font-size: 11px;">{{ est.unitZh }}</div>
                    </div>
                  </div>
                  <div v-if="est.workerBreakdown && est.workerBreakdown.length > 0" class="wb-prod-workers">
                    <button
                      v-for="wb in est.workerBreakdown"
                      :key="wb.speciesId"
                      type="button"
                      class="wb-prod-worker-pill is-clickable"
                      @click="filterRosterByWork(est.workType)"
                    >
                      <PalAvatar :species="speciesMap.get(wb.speciesId)" :species-id="wb.speciesId" :size="18" :lang="lang" />
                      <span class="wb-pal-name-row">
                        <PalElementIcons :elements="speciesMap.get(wb.speciesId)?.elements" :size="11" :gap="1" :lang="lang" />
                        <span>{{ formatSpeciesDisplayName(wb.speciesId, speciesMap, lang) }}</span>
                      </span>
                      <span style="color: var(--wb-accent);">×{{ wb.count }}</span>
                      <span class="wb-muted">Lv.{{ wb.maxLv }}</span>
                    </button>
                  </div>
                  <div v-if="showFormulas && est.formulaZh" class="wb-prod-formula">
                    {{ est.formulaZh }}
                  </div>
                </div>
              </div>
            </template>
          </template>

          <div v-if="showFormulas" class="wb-muted" style="font-size: 11px; color: var(--wb-dim);">
            {{
              isZh
                ? '口径说明：计入每矿 3 槽均摊、增益雕像、帕鲁工作研究所永久加成、在岗光环宠、满星 +1/技能书、词条工速、昼夜出勤与监控台档位；未计入寻路卡顿。'
                : 'Notes: Accounts for 3-slot mines, buff statues, Pal Labor Research Lab bonuses, base auras, 4★ +1/Applied Books, work passives, day/night uptime, and monitor mode. Excludes pathing stuck time.'
            }}
          </div>
        </div>
      </template>

      <!-- ==================== TAB 2: 增益建筑与光环 ==================== -->
      <template v-else-if="activeSubTab === 'buffs'">
        <div style="display: flex; flex-direction: column; gap: 18px;">
          <!-- 15 座全量增益建筑 -->
          <div style="display: flex; flex-direction: column; gap: 10px;">
            <div style="display: flex; justify-content: space-between; align-items: baseline; gap: 10px; flex-wrap: wrap;">
              <div class="wb-inline-metrics">
                <strong style="font-size: 14px; color: var(--wb-text);">{{ isZh ? '全据点增益设施' : 'Base-Wide Buff Structures' }}</strong>
                <span>{{ isZh ? '已生效' : 'Active' }} <b>{{ buffWallSummary.built }}</b> / {{ buffWallSummary.total }}</span>
                <span v-if="buffWallSummary.recommendedMissing > 0" style="color: var(--wb-gold);">
                  {{ isZh ? `已解锁建议补建 ${buffWallSummary.recommendedMissing} 座` : `Unlocked & recommended: ${buffWallSummary.recommendedMissing}` }}
                </span>
                <span v-if="buffWallSummary.lockedCount > 0" class="wb-muted">
                  {{ isZh ? `科技未解锁 ${buffWallSummary.lockedCount} 座` : `Locked by Lv: ${buffWallSummary.lockedCount}` }}
                </span>
              </div>
              <span class="wb-muted" style="font-size: 11.5px;">{{ isZh ? '全局 5 座 + 专属工种雕像 10 座（按当前 Lv.' + playerLevel + ' 自动区分已解锁与未解锁）' : '5 global + 10 work statues (auto-filtered by Lv.' + playerLevel + ' tech unlock)' }}</span>
            </div>

            <div class="wb-buff-grid">
              <div
                v-for="b in [...globalBuffFacilities, ...workBuffFacilities]"
                :key="b.id"
                class="wb-buff-tile"
                :class="{
                  'is-built': getBuffTileState(b) === 'built',
                  'is-guild-shared': getBuffTileState(b) === 'guild_shared',
                  'is-recommended': getBuffTileState(b) === 'recommended',
                  'is-locked': getBuffTileState(b) === 'locked',
                  'is-inactive': getBuffTileState(b) === 'inactive',
                }"
              >
                <div class="wb-buff-tile-icon">
                  <img :src="b.iconPath" alt="" decoding="sync" />
                </div>
                <div style="min-width: 0; flex: 1;">
                  <div style="display: flex; align-items: center; justify-content: space-between; gap: 4px;">
                    <strong style="font-size: 12px; color: var(--wb-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                      {{ b.labelZh }}
                    </strong>
                    <span
                      class="tabular-nums"
                      style="font-size: 10.5px; font-weight: 600; flex-shrink: 0;"
                      :style="{
                        color:
                          getBuffTileState(b) === 'built'
                            ? 'var(--wb-emerald)'
                            : getBuffTileState(b) === 'guild_shared'
                              ? 'var(--wb-sky)'
                              : getBuffTileState(b) === 'recommended'
                                ? 'var(--wb-gold)'
                                : getBuffTileState(b) === 'locked'
                                  ? 'var(--wb-muted)'
                                  : 'var(--wb-dim)',
                      }"
                    >
                      {{
                        getBuffTileState(b) === 'built'
                          ? (isZh ? '已建' : 'Built')
                          : getBuffTileState(b) === 'guild_shared'
                            ? (isZh ? '他基地已建' : 'Shared')
                            : getBuffTileState(b) === 'recommended'
                              ? (isZh ? `Lv.${getBuffUnlockLevel(b.id)} 建议补建` : `Lv.${getBuffUnlockLevel(b.id)} Build`)
                              : getBuffTileState(b) === 'locked'
                                ? (isZh
                                    ? `Lv.${getBuffUnlockLevel(b.id)}（差${evaluateUnlockStatus(getBuffUnlockLevel(b.id), playerLevel).diff}级）`
                                    : `Lv.${getBuffUnlockLevel(b.id)} (-${evaluateUnlockStatus(getBuffUnlockLevel(b.id), playerLevel).diff})`)
                                : (isZh ? `Lv.${getBuffUnlockLevel(b.id)} 未建` : `Lv.${getBuffUnlockLevel(b.id)}`)
                      }}
                    </span>
                  </div>
                  <div class="wb-muted" style="font-size: 11px; margin-top: 2px; line-height: 1.35;">{{ b.effectZh }}</div>
                  <div v-if="b.noteZh && b.group === 'global'" style="font-size: 10px; color: var(--wb-dim); margin-top: 1px;">{{ b.noteZh }}</div>
                </div>
              </div>
            </div>
          </div>

          <!-- 帕鲁工作研究所进度（全公会共享 · 168 项永久加成实档同步） -->
          <div
            v-if="labSummary"
            style="display: flex; flex-direction: column; gap: 10px; padding-top: 6px; border-top: 1px solid var(--wb-border);"
          >
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;">
              <div class="wb-inline-metrics" style="align-items: center;">
                <img :src="'./icons/base/buff_lab.webp'" alt="" style="width: 20px; height: 20px; object-fit: contain;" />
                <strong style="font-size: 14px; color: var(--wb-text);">
                  {{ isZh ? '帕鲁工作研究所进度（全公会永久加成）' : 'Pal Labor Research Lab (Guild Permanent Bonuses)' }}
                </strong>
                <span class="tabular-nums">
                  {{ isZh ? '已完成' : 'Completed' }}
                  <b style="color: var(--wb-accent);">{{ labSummary.completedCount }}</b> / {{ labSummary.totalCount }}
                </span>
              </div>
              <span v-if="labSummary.currentResearch" class="wb-lab-active-pill tabular-nums">
                {{
                  isZh
                    ? `正在研究：${labSummary.currentResearch.def.nameZh} (${labSummary.currentResearch.progressPct}%)`
                    : `Researching: ${labSummary.currentResearch.def.nameEn} (${labSummary.currentResearch.progressPct}%)`
                }}
              </span>
              <span v-else class="wb-muted" style="font-size: 11.5px;">
                {{
                  labSummary.completedCount > 0
                    ? (isZh ? '当前无进行中研究项目' : 'No active research queued')
                    : (isZh ? '尚未开启研究 · 任一据点建 1 座研究所即全公会共享' : 'No research completed yet · 1 Lab serves the whole guild')
                }}
              </span>
            </div>

            <div v-if="labTopBonusChips.length > 0" style="display: flex; flex-wrap: wrap; gap: 6px;">
              <span
                v-for="chip in labTopBonusChips"
                :key="chip.label"
                class="wb-lab-bonus-chip tabular-nums"
                :class="`is-${chip.accent}`"
              >
                {{ chip.label }}
              </span>
            </div>

            <div class="wb-lab-branch-grid">
              <div
                v-for="br in labSummary.branches"
                :key="br.workType"
                class="wb-lab-branch-card"
                :class="{ 'is-started': br.completedCount > 0 }"
              >
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
                  <span style="display: inline-flex; align-items: center; gap: 6px; min-width: 0;">
                    <img :src="getWorkIcon(br.workType)" alt="" style="width: 16px; height: 16px; object-fit: contain; flex-shrink: 0;" />
                    <strong style="font-size: 12.5px; color: var(--wb-text-strong);">{{ getWorkLabel(br.workType, lang) }}</strong>
                  </span>
                  <span class="tabular-nums" style="font-size: 11.5px;" :style="{ color: br.completedCount > 0 ? 'var(--wb-emerald)' : 'var(--wb-dim)' }">
                    {{ br.completedCount }}/{{ br.totalCount }}
                  </span>
                </div>

                <div class="wb-pillar-bar" style="height: 4px;">
                  <div
                    class="wb-pillar-bar-fill"
                    :style="{
                      width: `${Math.round((br.completedCount / Math.max(1, br.totalCount)) * 100)}%`,
                      background: br.completedCount > 0 ? 'var(--wb-accent)' : 'rgba(255,255,255,0.12)',
                    }"
                  />
                </div>

                <div class="tabular-nums" style="display: flex; flex-wrap: wrap; gap: 5px; font-size: 11px;">
                  <span :style="{ color: br.workSpeedBonusPct > 0 ? 'var(--wb-accent-soft)' : 'var(--wb-dim)' }">
                    {{ isZh ? `工速 +${br.workSpeedBonusPct}%/${br.maxWorkSpeedBonusPct}%` : `Speed +${br.workSpeedBonusPct}%/${br.maxWorkSpeedBonusPct}%` }}
                  </span>
                  <span
                    v-for="eb in (isZh ? br.extraBonusesZh : br.extraBonusesEn).slice(0, 2)"
                    :key="eb"
                    style="color: var(--wb-gold-soft);"
                  >
                    · {{ eb }}
                  </span>
                </div>

                <div v-if="br.nextRecommended" class="wb-muted" style="font-size: 10.5px; line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;" :title="isZh ? `${br.nextRecommended.nameZh}：${br.nextRecommended.effectZh}` : `${br.nextRecommended.nameEn}: ${br.nextRecommended.effectEn}`">
                  <span style="color: var(--wb-dim);">{{ isZh ? '优先：' : 'Next: ' }}</span>
                  <span style="color: var(--wb-text-soft);">{{ isZh ? br.nextRecommended.nameZh : br.nextRecommended.nameEn }}</span>
                  <span class="wb-muted"> · {{ isZh ? br.nextRecommended.effectZh : br.nextRecommended.effectEn }}</span>
                </div>
                <div v-else style="font-size: 10.5px; color: var(--wb-emerald);">
                  {{ isZh ? '✓ 本分支核心研究已全部完成' : '✓ Branch complete' }}
                </div>
              </div>
            </div>
          </div>

          <!-- 23 项 1.1 全据点光环帕鲁与「育婴师」词条 -->
          <div style="display: flex; flex-direction: column; gap: 10px; padding-top: 6px; border-top: 1px solid var(--wb-border);">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;">
              <div class="wb-inline-metrics">
                <strong style="font-size: 14px; color: var(--wb-text);">{{ isZh ? '全据点光环帕鲁 & 「育婴师」词条' : 'Base Aura Pals & Babysitter' }}</strong>
                <span>{{ isZh ? '在岗生效' : 'Active' }} <b>{{ auraSummary.active }}</b></span>
                <span v-if="auraSummary.idleReady > 0" style="color: var(--wb-gold);">
                  {{ isZh ? `箱内闲置可调入 ${auraSummary.idleReady} 项` : `Idle in box: ${auraSummary.idleReady}` }}
                </span>
              </div>
              <n-radio-group v-model:value="auraFilterMode" size="small">
                <n-radio-button value="relevant">{{ isZh ? `本据点相关 (${auraSummary.relevantCount})` : `Relevant (${auraSummary.relevantCount})` }}</n-radio-button>
                <n-radio-button value="all">{{ isZh ? `全部 ${auraSummary.total} 项` : `All (${auraSummary.total})` }}</n-radio-button>
              </n-radio-group>
            </div>

            <div class="wb-aura-grid">
              <div
                v-for="aura in displayedAuraEntries"
                :key="aura.id"
                class="wb-aura-card"
                :class="{
                  'is-active': aura.active,
                  'is-idle-owned': !aura.active && aura.ownedIdlePals.length > 0,
                  'is-unowned': !aura.active && aura.ownedIdlePals.length === 0,
                }"
              >
                <div style="display: flex; align-items: center; gap: 9px;">
                  <PalAvatar
                    v-if="aura.speciesId"
                    :species="speciesMap.get(aura.speciesId)"
                    :species-id="aura.speciesId"
                    :size="32"
                    :show-element="false"
                    :lang="lang"
                  />
                  <div
                    v-else
                    style="width: 32px; height: 32px; border-radius: 50%; background: var(--wb-icon-plate); border: 1px solid var(--wb-border-strong); display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; font-size: 13px; color: var(--wb-accent);"
                  >
                    ✦
                  </div>
                  <div style="min-width: 0; flex: 1;">
                    <div style="display: flex; align-items: center; justify-content: space-between; gap: 4px;">
                      <span class="wb-pal-name-row" style="min-width: 0;">
                        <PalElementIcons v-if="aura.speciesId" :elements="speciesMap.get(aura.speciesId)?.elements" :size="12" :gap="1" :lang="lang" />
                        <strong style="font-size: 12px; color: var(--wb-text-strong); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                          {{ aura.labelZh }}
                        </strong>
                      </span>
                      <span
                        style="font-size: 10.5px; font-weight: 600; flex-shrink: 0;"
                        :style="{
                          color: aura.active ? 'var(--wb-emerald)' : aura.ownedIdlePals.length > 0 ? 'var(--wb-gold)' : 'var(--wb-dim)',
                        }"
                      >
                        {{ aura.active ? (isZh ? '生效中' : 'Active') : aura.ownedIdlePals.length > 0 ? (isZh ? `箱内 ${aura.ownedIdlePals.length} 只` : `${aura.ownedIdlePals.length} in box`) : (isZh ? '未持有' : 'None') }}
                      </span>
                    </div>
                    <div class="wb-muted" style="font-size: 11px; margin-top: 2px;">
                      {{ aura.effectZh }} · {{ aura.stackRuleZh }}
                    </div>
                  </div>
                </div>

                <div v-if="aura.activeEffectSummaryZh" style="font-size: 11.5px; color: var(--wb-emerald);">
                  {{ aura.activeEffectSummaryZh }}
                </div>

                <div v-if="aura.ownedIdlePals.length > 0" style="display: flex; flex-wrap: wrap; align-items: center; gap: 5px;">
                  <button
                    v-for="idle in aura.ownedIdlePals.slice(0, 2)"
                    :key="idle.instanceId"
                    type="button"
                    class="wb-aura-locate-btn"
                    @click="emit('locate-pal', idle)"
                  >
                    <span>Lv.{{ idle.level }}{{ idle.condensationStar > 0 ? ` ${idle.condensationStar}★` : '' }}</span>
                    <span>· {{ formatPalContainerLabel(idle.location, lang) }}</span>
                  </button>
                </div>
              </div>
            </div>

            <div style="font-size: 11px; color: var(--wb-dim);">
              {{
                isZh
                  ? '注：「啦啦队 / 矿山首领 / 采伐领袖」仅随身携带在玩家队伍中对玩家本人生效，放据点不加帕鲁工速，已从公式剔除。'
                  : 'Note: Motivational Leader / Mine Foreman / Logging Foreman only boost the player in party—they do not buff base Pals.'
              }}
            </div>
          </div>
        </div>
      </template>

      <!-- ==================== TAB 3: 在岗与替补 ==================== -->
      <template v-else>
        <div style="display: flex; flex-direction: column; gap: 18px;">
          <!-- 工种缺口与箱内替补 -->
          <div style="display: flex; flex-direction: column; gap: 10px;">
            <div class="wb-inline-metrics">
              <strong style="font-size: 14px; color: var(--wb-text);">{{ isZh ? '工种供需诊断与箱内替补' : 'Work Suitability Gaps & Idle Subs' }}</strong>
              <span>{{ isZh ? '异常' : 'Alerts' }} <b :style="issueWorkGaps.length > 0 ? 'color: var(--wb-danger);' : ''">{{ issueWorkGaps.length }}</b></span>
              <span>{{ isZh ? '已达标' : 'OK' }} <b>{{ healthyWorkGaps.length }}</b></span>
            </div>

            <div
              v-for="gap in issueWorkGaps"
              :id="`wb-gap-${gap.workType}`"
              :key="gap.workType"
              class="wb-card"
              :class="{ 'wb-gap-highlight': highlightedGapWork === gap.workType }"
              :style="gap.status === 'missing' ? 'border-color: rgba(248, 113, 113, 0.36);' : 'border-color: rgba(229, 179, 78, 0.3);'"
            >
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; flex-wrap: wrap; gap: 8px;">
                <span style="display: inline-flex; align-items: center; gap: 7px; flex-wrap: wrap;">
                  <img :src="WORK_META[gap.workType].icon" alt="" style="width: 18px; height: 18px; object-fit: contain;" />
                  <b>{{ getWorkLabel(gap.workType, lang) }}</b>
                  <span class="wb-muted tabular-nums" style="font-size: 12px;" :title="isZh ? '1.1 实机含 4★ 满星(+1)、全据点工种光环(+1)与工作适应性技能书，最高可突破 Lv.10' : '1.1 includes 4★ +1, base auras (+1), and Applied Books up to Lv.10'">
                    {{ isZh ? `需求 Lv.${gap.requiredMinLevel} / 当前最高 Lv.${gap.currentMaxLevel}（上限10）` : `Req Lv.${gap.requiredMinLevel} / Max Lv.${gap.currentMaxLevel} (Cap 10)` }}
                  </span>
                </span>
                <span style="font-size: 12px; font-weight: 600;" :style="{ color: gap.status === 'missing' ? 'var(--wb-danger)' : 'var(--wb-gold)' }">
                  {{ gap.status === 'missing' ? (isZh ? '无人负责' : 'Uncovered') : gap.status === 'night_halt' ? (isZh ? '夜间停工' : 'Halts at Night') : (isZh ? '等级偏低' : 'Level Low') }}
                </span>
              </div>

              <div v-if="gap.demandFacilityNames && gap.demandFacilityNames.length > 0" class="wb-muted" style="font-size: 11.5px; margin-bottom: 8px;">
                {{ isZh ? '触发建筑：' : 'Demanded by: ' }}{{ gap.demandFacilityNames.join(' · ') }}
              </div>

              <n-progress
                type="line"
                :percentage="Math.min(100, Math.round(gap.nightCoverageRatio * 100))"
                :status="gap.nightCoverageRatio >= 0.5 ? 'success' : 'warning'"
                style="margin-bottom: 10px;"
              >
                <span class="wb-muted">{{ isZh ? '夜班' : 'Night' }} {{ Math.round(gap.nightCoverageRatio * 100) }}%</span>
              </n-progress>

              <div v-if="gap.topIdleCandidates.length > 0" style="display: flex; flex-direction: column; gap: 10px;">
                <template v-if="gap.status === 'night_halt'">
                  <!-- 分组 1：天然夜行 / 已带不眠，立刻可上岗顶夜班 -->
                  <div v-if="gap.topIdleCandidates.some((c) => c.isNocturnal)">
                    <div class="wb-muted" style="margin-bottom: 6px; font-size: 12px;">
                      {{
                        isZh
                          ? findDaytimeWorkerToReplace(gap.workType)
                            ? `立即可顶班（天然夜行 / 已带不眠），直接替换会睡觉的【${findDaytimeWorkerToReplace(gap.workType)}】：`
                            : '立即可顶班的夜行替补（点击高亮定位）：'
                          : findDaytimeWorkerToReplace(gap.workType)
                            ? `Ready for night shift (Nocturnal) — swap in for sleeping ${findDaytimeWorkerToReplace(gap.workType)}:`
                            : 'Ready nocturnal subs in box (click to locate):'
                      }}
                    </div>
                    <div style="display: flex; flex-wrap: wrap; gap: 8px;">
                      <div
                        v-for="cand in gap.topIdleCandidates.filter((c) => c.isNocturnal)"
                        :key="cand.pal.instanceId"
                        role="button"
                        tabindex="0"
                        class="wb-card wb-card-interactive"
                        style="padding: 8px 11px; border-radius: 8px; display: flex; flex-direction: column; gap: 4px; min-width: 195px;"
                        @click="emit('locate-pal', cand.pal)"
                        @keydown.enter.prevent="emit('locate-pal', cand.pal)"
                        @keydown.space.prevent="emit('locate-pal', cand.pal)"
                      >
                        <div style="display: flex; align-items: center; gap: 8px;">
                          <PalAvatar :species="speciesMap.get(cand.pal.speciesId)" :species-id="cand.pal.speciesId" :size="28" :lang="lang" />
                          <div style="min-width: 0;">
                            <div style="display: flex; align-items: center; gap: 5px; font-size: 12.5px; font-weight: 600;">
                              <span class="wb-pal-name-row">
                                <PalElementIcons :elements="speciesMap.get(cand.pal.speciesId)?.elements" :size="12" :gap="1" :lang="lang" />
                                <span>{{ formatSpeciesDisplayName(cand.pal.speciesId, speciesMap, lang) }}</span>
                              </span>
                              <span class="wb-muted" style="font-weight: 400; font-size: 11px; flex-shrink: 0;">Lv.{{ cand.pal.level }}</span>
                            </div>
                            <div style="font-size: 11px; color: var(--wb-emerald-soft);">{{ cand.reason }}</div>
                          </div>
                        </div>
                        <div class="wb-muted" style="font-size: 11px;">
                          {{ formatPalContainerLabel(cand.pal.location, lang) }}
                        </div>
                      </div>
                    </div>
                  </div>
                  <!-- 分组 2：非夜行高阶替补，明确标注需先去手术台植入不眠/吸血鬼 -->
                  <div v-if="gap.topIdleCandidates.some((c) => !c.isNocturnal)">
                    <div class="wb-muted" style="margin-bottom: 6px; font-size: 12px;">
                      {{
                        isZh
                          ? !gap.topIdleCandidates.some((c) => c.isNocturnal)
                            ? `箱内暂缺天然夜行【${getWorkLabel(gap.workType, lang)}】替补 · 以下为高阶非夜行备选（需先去手术台补「夜行性/吸血鬼」才能顶夜班）：`
                            : '高阶非夜行备选（需先去手术台植入「夜行性/吸血鬼」再上岗）：'
                          : !gap.topIdleCandidates.some((c) => c.isNocturnal)
                            ? `No nocturnal ${getWorkLabel(gap.workType, lang)} sub in box — non-nocturnal candidates below need Nocturnal/Vampiric via Surgery Table first:`
                            : 'High-tier non-nocturnal options (implant Nocturnal/Vampiric via Surgery Table first):'
                      }}
                    </div>
                    <div style="display: flex; flex-wrap: wrap; gap: 8px;">
                      <div
                        v-for="cand in gap.topIdleCandidates.filter((c) => !c.isNocturnal)"
                        :key="cand.pal.instanceId"
                        role="button"
                        tabindex="0"
                        class="wb-card wb-card-interactive"
                        style="padding: 8px 11px; border-radius: 8px; display: flex; flex-direction: column; gap: 4px; min-width: 195px;"
                        @click="emit('locate-pal', cand.pal)"
                        @keydown.enter.prevent="emit('locate-pal', cand.pal)"
                        @keydown.space.prevent="emit('locate-pal', cand.pal)"
                      >
                        <div style="display: flex; align-items: center; gap: 8px;">
                          <PalAvatar :species="speciesMap.get(cand.pal.speciesId)" :species-id="cand.pal.speciesId" :size="28" :lang="lang" />
                          <div style="min-width: 0;">
                            <div style="display: flex; align-items: center; gap: 5px; font-size: 12.5px; font-weight: 600;">
                              <span class="wb-pal-name-row">
                                <PalElementIcons :elements="speciesMap.get(cand.pal.speciesId)?.elements" :size="12" :gap="1" :lang="lang" />
                                <span>{{ formatSpeciesDisplayName(cand.pal.speciesId, speciesMap, lang) }}</span>
                              </span>
                              <span class="wb-muted" style="font-weight: 400; font-size: 11px; flex-shrink: 0;">Lv.{{ cand.pal.level }}</span>
                            </div>
                            <div style="font-size: 11px; color: var(--wb-gold-soft);">{{ cand.reason }}</div>
                          </div>
                        </div>
                        <div class="wb-muted" style="font-size: 11px;">
                          {{ formatPalContainerLabel(cand.pal.location, lang) }}
                        </div>
                      </div>
                    </div>
                  </div>
                </template>
                <template v-else>
                  <div class="wb-muted" style="margin-bottom: -3px; font-size: 12px;">
                    {{ isZh ? '帕鲁箱闲置高阶候选（点击直接高亮定位）：' : 'Idle high-tier candidates in Palbox (click to locate):' }}
                  </div>
                  <div style="display: flex; flex-wrap: wrap; gap: 8px;">
                    <div
                      v-for="cand in gap.topIdleCandidates"
                      :key="cand.pal.instanceId"
                      role="button"
                      tabindex="0"
                      class="wb-card wb-card-interactive"
                      style="padding: 8px 11px; border-radius: 8px; display: flex; flex-direction: column; gap: 4px; min-width: 195px;"
                      @click="emit('locate-pal', cand.pal)"
                      @keydown.enter.prevent="emit('locate-pal', cand.pal)"
                      @keydown.space.prevent="emit('locate-pal', cand.pal)"
                    >
                      <div style="display: flex; align-items: center; gap: 8px;">
                        <PalAvatar :species="speciesMap.get(cand.pal.speciesId)" :species-id="cand.pal.speciesId" :size="28" :lang="lang" />
                        <div style="min-width: 0;">
                          <div style="display: flex; align-items: center; gap: 5px; font-size: 12.5px; font-weight: 600;">
                            <span class="wb-pal-name-row">
                              <PalElementIcons :elements="speciesMap.get(cand.pal.speciesId)?.elements" :size="12" :gap="1" :lang="lang" />
                              <span>{{ formatSpeciesDisplayName(cand.pal.speciesId, speciesMap, lang) }}</span>
                            </span>
                            <span class="wb-muted" style="font-weight: 400; font-size: 11px; flex-shrink: 0;">Lv.{{ cand.pal.level }}</span>
                          </div>
                          <div style="font-size: 11px; color: var(--wb-accent);">{{ cand.reason }}</div>
                        </div>
                      </div>
                      <div class="wb-muted" style="font-size: 11px;">
                        {{ formatPalContainerLabel(cand.pal.location, lang) }}
                      </div>
                    </div>
                  </div>
                </template>
              </div>
            </div>

            <div v-if="healthyWorkGaps.length > 0" class="wb-work-ok-grid">
              <div v-for="gap in healthyWorkGaps" :key="gap.workType" class="wb-work-ok-chip">
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                  <span style="display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 600;">
                    <img :src="WORK_META[gap.workType].icon" alt="" style="width: 15px; height: 15px;" />
                    {{ getWorkLabel(gap.workType, lang) }}
                  </span>
                  <span class="tabular-nums" style="font-size: 11.5px; color: var(--wb-emerald); font-weight: 600;">
                    Lv.{{ gap.currentMaxLevel }} ✓
                  </span>
                </div>
                <div class="wb-muted tabular-nums" style="font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                  {{ isZh ? `需 Lv.${gap.requiredMinLevel} · 夜班 ${Math.round(gap.nightCoverageRatio * 100)}%` : `Req Lv.${gap.requiredMinLevel} · Night ${Math.round(gap.nightCoverageRatio * 100)}%` }}
                  <template v-if="gap.demandFacilityNames?.length"> · {{ gap.demandFacilityNames[0] }}</template>
                </div>
              </div>
            </div>
          </div>

          <!-- 当前驻扎在岗帕鲁 -->
          <div ref="rosterSectionEl" style="display: flex; flex-direction: column; gap: 10px; padding-top: 6px; border-top: 1px solid var(--wb-border);">
            <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;">
              <strong style="font-size: 14px; color: var(--wb-text);">
                {{ isZh ? `在岗帕鲁（${displayedCampWorkers.length}/${currentCampWorkers.length} 只）` : `Stationed Pals (${displayedCampWorkers.length}/${currentCampWorkers.length})` }}
              </strong>
              <div v-if="currentCampWorkers.length > 0" style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <n-radio-group v-model:value="workerShiftFilter" size="small">
                  <n-radio-button value="all">{{ isZh ? '全部' : 'All' }}</n-radio-button>
                  <n-radio-button value="nocturnal">{{ isZh ? '夜行' : 'Nocturnal' }}</n-radio-button>
                  <n-radio-button value="daytime">{{ isZh ? '白班' : 'Daytime' }}</n-radio-button>
                </n-radio-group>
                <n-select
                  v-model:value="workerWorkFilters"
                  size="small"
                  multiple
                  clearable
                  max-tag-count="responsive"
                  :placeholder="isZh ? '工种（同时具备）' : 'Work (match all)'"
                  style="min-width: 152px; max-width: 220px;"
                  :options="campWorkerWorkOptions"
                />
                <n-select
                  v-model:value="workerSortBy"
                  size="small"
                  style="width: 156px;"
                  :options="isZh ? [
                    { label: '按工种等级降序', value: 'work_desc' },
                    { label: '排查白班/负面词条', value: 'issue_first' },
                    { label: '按等级降序', value: 'level_desc' },
                  ] : [
                    { label: 'Work Lv Desc', value: 'work_desc' },
                    { label: 'Day / Negative First', value: 'issue_first' },
                    { label: 'Level Desc', value: 'level_desc' },
                  ]"
                />
              </div>
            </div>

            <div v-if="currentCampWorkers.length === 0" class="wb-muted">{{ isZh ? '当前据点尚未部署任何在岗帕鲁。' : 'No Pals currently assigned to this base.' }}</div>
            <div v-else-if="displayedCampWorkers.length === 0" class="wb-muted">{{ isZh ? '当前筛选下无匹配在岗帕鲁。' : 'No workers match the active filters.' }}</div>
            <div v-else class="wb-card-grid-4">
              <div
                v-for="w in displayedCampWorkers"
                :key="w.pal.instanceId"
                role="button"
                tabindex="0"
                class="wb-card wb-card-interactive"
                :class="{ 'is-negative': w.hasNegativePassive }"
                style="padding: 10px 11px; border-radius: 9px; display: flex; flex-direction: column; gap: 6px;"
                @click="emit('locate-pal', w.pal)"
                @keydown.enter.prevent="emit('locate-pal', w.pal)"
                @keydown.space.prevent="emit('locate-pal', w.pal)"
              >
                <div style="display: flex; align-items: center; gap: 9px;">
                  <PalAvatar :species="w.sp" :species-id="w.pal.speciesId" :size="34" :show-element="false" :lang="lang" />
                  <div style="flex: 1; min-width: 0;">
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 4px;">
                      <span class="wb-pal-name-row" style="flex: 1; min-width: 0;">
                        <PalElementIcons :elements="w.sp?.elements" :size="12" :gap="1" :lang="lang" />
                        <strong style="font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                          {{ formatSpeciesDisplayName(w.pal.speciesId, speciesMap, lang) }}
                        </strong>
                      </span>
                      <n-tag size="tiny" :bordered="false" :type="w.isNocturnal ? 'info' : 'default'">
                        <template #icon><component :is="w.isNocturnal ? Moon : Sun" :size="10" /></template>
                        {{ w.isNocturnal ? (isZh ? '夜行' : 'Night') : (isZh ? '白班' : 'Day') }}
                      </n-tag>
                    </div>
                    <div style="display: flex; gap: 5px; flex-wrap: wrap; margin-top: 3px;">
                      <span
                        v-for="wk in w.works"
                        :key="wk.work"
                        style="display: inline-flex; align-items: center; gap: 2px; font-size: 11px; color: var(--wb-text-soft);"
                      >
                        <img :src="getWorkIcon(wk.work)" alt="" :title="getWorkLabel(wk.work, lang)" style="width: 12px; height: 12px;" />
                        {{ wk.level }}
                      </span>
                    </div>
                  </div>
                </div>
                <div v-if="w.pal.passiveIds.length > 0" style="display: flex; flex-wrap: wrap; gap: 4px;">
                  <PassiveBadge v-for="pid in w.pal.passiveIds" :key="pid" :skill-id="pid" :skill-map="passiveMap" :lang="lang" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>
    </template>
  </div>
</template>
