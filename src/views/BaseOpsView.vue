<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NCard, NProgress, NRadioButton, NRadioGroup, NSelect, NTag } from 'naive-ui';
import {
  ArrowDownRight,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  EyeOff,
  Gauge,
  Hammer,
  ListChecks,
  Moon,
  Sparkles,
  Sun,
} from 'lucide-vue-next';
import type { GameDataBundle, WorkSuitabilityType } from '@/contracts/game-data';
import type { BaseCampSummary, GuildSummary, ParsedPalInstance, ParsedSaveContract } from '@/contracts/save-schema';
import type { BaseAuditFocus, BaseAuditResult, BaseBuffFacility, BaseWorkGear } from '@/contracts/workers';
import { auditBaseCamp } from '@/services/workbench-engine';
import { buildSpeciesLookup, dedupeBaseWorkers } from '@/workers/base-audit.core';
import { formatPalContainerLabel, formatSpeciesDisplayName } from '@/utils/display-names';
import { WORK_META, getWorkIcon, getWorkLabel } from '@/utils/work-icons';
import PassiveBadge from '@/components/PassiveBadge.vue';
import PalAvatar from '@/components/PalAvatar.vue';
import GuideHelpButton from '@/components/GuideHelpButton.vue';

const props = defineProps<{
  save: ParsedSaveContract;
  guild?: GuildSummary;
  gameData: GameDataBundle;
  techFilterEnabled?: boolean;
  playerLevel?: number;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'locate-camp', camp: BaseCampSummary): void;
  (e: 'locate-pal', pal: ParsedPalInstance): void;
  (e: 'open-guide'): void;
}>();

const isZh = computed(() => props.lang === 'zh');

const guildCamps = computed(() =>
  props.guild
    ? props.save.baseCamps.filter((b) => b.guildId === props.guild?.guildId)
    : props.save.baseCamps
);

const selectedBaseId = ref(guildCamps.value[0]?.baseCampId ?? '');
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

// 扣分账单默认折叠成单行紧凑算式条；点击顶部评分卡或算式条双向展开/收起
const showScoreLedger = ref(false);
const showFacilityLedger = ref(false);
const showFormulas = ref(true);
const auraFilterMode = ref<'relevant' | 'all'>('relevant');
const highlightedGapWork = ref<WorkSuitabilityType | null>(null);
const workAuditSectionEl = ref<HTMLElement | null>(null);
const rosterSectionEl = ref<HTMLElement | null>(null);
const result = ref<BaseAuditResult | null>(null);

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
  EnergyStorage_Electric: '蓄电池',
  MonsterFarm: '家畜牧场',
  BreedFarm: '配种牧场',
  MultiElectricHatchingPalEggWithBreed: '古代文明配种器',
  BlastFurnace: '原始熔炉',
  BlastFurnace2: '改善后的炉',
  BlastFurnace3: '电气炉',
  BlastFurnace4: '巨型熔炉',
  AncientBlastFurnace: '古代巨型熔炉',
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
  CopperPit: '金属矿场',
  CopperPit_2: '金属矿场 II',
  Stonepit: '采石场',
  StonePit: '采石场',
  CoalPit: '石炭矿场',
  SulfurPit: '硫磺矿场',
  QuartzPit: '纯水晶矿场',
  CrystalPit: '六棱晶矿场',
  Refrigerator: '冰箱',
  CoolerBox: '保冷箱',
  CoolerPalFoodBox: '保冷饲料箱',
  PalFoodBox: '饲料箱',
  Spa: '温泉',
  Spa2: '高阶温泉',
  Spa3: '和风温泉',
  Ancient_Spa: '古代文明温泉',
  HatchingPalEgg: '孵蛋器',
  ElectricHatchingPalEgg: '电气孵蛋器',
  Lab: '帕鲁工作研究所',
  Clinic: '诊疗所',
  Ancient_Clinic: '古代文明诊疗所',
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

function inferRegionFromCoords(pixelX: number, pixelY: number): string {
  if (pixelX < 660 && pixelY > 1220) return isZh.value ? '天坠之地' : 'Feybreak';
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
    roleTag = isZh.value ? `原油矿场 · ${oilCount} 台采油机` : `Oil Rig · ${oilCount} Pumps`;
    roleIcon = './icons/base/oil_pump.webp';
  } else if (breedCount > 0 && farmCount === 0 && mineCount === 0) {
    roleTag = isZh.value ? `配种基地 · ${breedCount} 座配种场` : `Breeding · ${breedCount} Pens`;
    roleIcon = './icons/base/breed_farm.webp';
  } else if (ranchCount >= 2 && factoryCount === 0 && mineCount === 0) {
    roleTag = isZh.value ? `牧场基地 · ${ranchCount} 座畜牧场` : `Ranch · ${ranchCount} Ranches`;
    roleIcon = './icons/base/monster_farm.webp';
  } else if (farmCount > 0 || factoryCount > 0) {
    roleTag = isZh.value
      ? `工业综合中心${mineCount > 0 ? ` · ${mineCount} 矿` : ''}${farmCount > 0 ? ` · ${farmCount} 农田` : ''}`
      : `Production Hub${farmCount > 0 ? ` · ${farmCount} Farms` : ''}`;
    roleIcon = './icons/base/factory.webp';
  } else if (mineCount > 0) {
    roleTag = isZh.value ? `矿石采集据点 · ${mineCount} 矿` : `Mining Outpost`;
    roleIcon = './icons/base/mat_copper.webp';
  }

  const region = inferRegionFromCoords(camp.pixelX, camp.pixelY);
  const rawTrim = (camp.name ?? '').trim();
  const isDefaultName = !rawTrim || /^新規生成拠点テンプレート名\d*\(仮\)$/.test(rawTrim);
  const title = isDefaultName ? `${region}据点 #${idx + 1}` : rawTrim;

  const allMerged = new Map<string, number>();
  for (const [oid, c] of counts.entries()) {
    const niceLabel = oid.startsWith('FarmBlock')
      ? (isZh.value ? '农田种植园' : 'Plantation')
      : (FRIENDLY_NAMES[oid] ?? facilityMap.value.get(oid.toLowerCase()) ?? oid);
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
        { label: '均衡检查 (推荐)', value: 'balanced' },
        { label: '24h 全夜班', value: 'nocturnal_24h' },
        { label: '白昼产能', value: 'daytime_output' },
      ]
    : [
        { label: 'Balanced', value: 'balanced' },
        { label: '24h Night Shift', value: 'nocturnal_24h' },
        { label: 'Daytime Output', value: 'daytime_output' },
      ]
);

const workGearOptions: Array<{ label: string; value: BaseWorkGear }> = [
  { label: '正常 1.0×', value: 'normal' },
  { label: '卖力 1.25×', value: 'hard' },
  { label: '残酷 1.5×', value: 'brutal' },
];

const selectedCampEntry = computed(
  () => baseOptions.value.find((o) => o.camp.baseCampId === selectedBaseId.value) ?? baseOptions.value[0]
);
const selectedCamp = computed(() => selectedCampEntry.value?.camp);

// 帕鲁工作研究所全公会共享：检查同公会其他据点是否已建造 Lab，避免误报「建议补建」
const hasLabInOtherGuildBase = computed(() =>
  guildCamps.value.some(
    (c) =>
      c.baseCampId !== selectedCamp.value?.baseCampId &&
      c.facilities.some((f) => /^Lab$/i.test(f.objectId))
  )
);

const globalBuffFacilities = computed(() =>
  (result.value?.buffFacilityChecklist ?? []).filter((b) => b.group === 'global')
);
const workBuffFacilities = computed(() =>
  (result.value?.buffFacilityChecklist ?? []).filter((b) => b.group === 'work')
);

function getBuffTileState(b: BaseBuffFacility): 'built' | 'guild_shared' | 'recommended' | 'inactive' {
  if (b.built) return 'built';
  if (b.id === 'research_lab' && hasLabInOtherGuildBase.value) return 'guild_shared';
  if (b.relevant) return 'recommended';
  return 'inactive';
}

const buffWallSummary = computed(() => {
  const all = result.value?.buffFacilityChecklist ?? [];
  let built = 0;
  let recommendedMissing = 0;
  for (const b of all) {
    const st = getBuffTileState(b);
    if (st === 'built' || st === 'guild_shared') built++;
    else if (st === 'recommended') recommendedMissing++;
  }
  return { total: all.length, built, recommendedMissing };
});

const allAuraEntries = computed(() => result.value?.baseAuraChecklist ?? []);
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
const workerWorkFilter = ref<'all' | WorkSuitabilityType>('all');
const workerSortBy = ref<'work_desc' | 'issue_first' | 'level_desc'>('work_desc');

const currentCampWorkers = computed(() => {
  const camp = selectedCamp.value;
  if (!camp) return [];
  return dedupeBaseWorkers(camp.workerPalIds, props.save.pals).map((pal) => {
    const sp = speciesMap.value.get(pal.speciesId);
    const works: Array<{ work: WorkSuitabilityType; level: number }> = [];
    if (sp) {
      const starBonus = pal.condensationStar === 4 ? 1 : 0;
      for (const [wk, lv] of Object.entries(sp.workSuitability)) {
        const base = lv ?? 0;
        if (base <= 0) continue;
        const bonus = starBonus + (pal.workSuitabilityBonus?.[wk as WorkSuitabilityType] ?? 0);
        const total = Math.min(10, base + bonus);
        works.push({ work: wk as WorkSuitabilityType, level: total });
      }
      works.sort((a, b) => b.level - a.level);
    }
    const hasVampireOrNocturnal = pal.passiveIds.some((pid) => /Nocturnal|NonSleep|Vampire/i.test(pid));
    const isNocturnal = Boolean(sp?.isNocturnal || hasVampireOrNocturnal);
    const hasNegativePassive = pal.passiveIds.some((pid) => passiveMap.value.get(pid)?.tier === 'negative');
    const topWorkLevel = works[0]?.level ?? 0;
    return { pal, sp, works: works.slice(0, 4), isNocturnal, hasNegativePassive, topWorkLevel };
  });
});

const activeWorkerCount = computed(
  () => result.value?.dedupedWorkerCount ?? currentCampWorkers.value.length
);

const worldWorkerCap = computed(() => Math.max(1, props.save.worldMeta.baseCampWorkerMaxNum ?? 15));

const activeSanReliefNote = computed(() => {
  const tags: string[] = [];
  if (result.value?.activeBuffs?.some((b) => b.id === 'alpha_wave')) tags.push('α波');
  if (result.value?.activeBuffs?.some((b) => b.id === 'adv_monitor')) tags.push('进阶监控台');
  if (result.value?.activeBuffs?.some((b) => b.id === 'clinic')) tags.push('诊疗所');
  if (allAuraEntries.value.some((a) => a.id === 'aura_shroomer_dark' && a.active)) tags.push('菇波');
  return tags.join(' + ');
});

const totalScoreDelta = computed(() =>
  (result.value?.scoreBreakdown ?? []).reduce((sum, item) => sum + item.delta, 0)
);

const resourceEstimates = computed(() =>
  (result.value?.productionEstimates ?? []).filter((e) => e.category !== 'workforce')
);
const workforceEstimates = computed(() =>
  (result.value?.productionEstimates ?? []).filter((e) => e.category === 'workforce')
);

const issueWorkGaps = computed(() => {
  const rank: Record<string, number> = { missing: 0, understaffed: 1, night_halt: 2, ok: 3 };
  return (result.value?.workBreakdown ?? [])
    .filter((w) => w.status !== 'ok')
    .sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9));
});

const healthyWorkGaps = computed(() =>
  (result.value?.workBreakdown ?? []).filter((w) => w.status === 'ok')
);

const campWorkerWorkOptions = computed(() => {
  const set = new Set<WorkSuitabilityType>();
  for (const w of currentCampWorkers.value) {
    for (const wk of w.works) set.add(wk.work);
  }
  return [
    { label: '全部工种', value: 'all' },
    ...Array.from(set).map((wk) => ({ label: getWorkLabel(wk, props.lang), value: wk })),
  ];
});

const displayedCampWorkers = computed(() => {
  const filtered = currentCampWorkers.value.filter((w) => {
    if (workerShiftFilter.value === 'nocturnal' && !w.isNocturnal) return false;
    if (workerShiftFilter.value === 'daytime' && w.isNocturnal) return false;
    if (workerWorkFilter.value !== 'all' && !w.works.some((wk) => wk.work === workerWorkFilter.value)) return false;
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
    if (workerWorkFilter.value !== 'all') {
      const la = a.works.find((x) => x.work === workerWorkFilter.value)?.level ?? 0;
      const lb = b.works.find((x) => x.work === workerWorkFilter.value)?.level ?? 0;
      if (lb !== la) return lb - la;
    }
    return b.topWorkLevel - a.topWorkLevel || b.pal.level - a.pal.level;
  });
});

function findDaytimeWorkerToReplace(workType: WorkSuitabilityType): string | null {
  const sleeping = currentCampWorkers.value.find(
    (w) => !w.isNocturnal && w.works.some((wk) => wk.work === workType)
  );
  if (!sleeping) return null;
  return formatSpeciesDisplayName(sleeping.pal.speciesId, speciesMap.value, props.lang);
}

function toggleScoreLedger() {
  showScoreLedger.value = !showScoreLedger.value;
}

function jumpToWorkGap(workType: WorkSuitabilityType) {
  const target = document.getElementById(`wb-gap-${workType}`) ?? workAuditSectionEl.value;
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    highlightedGapWork.value = workType;
    window.setTimeout(() => {
      if (highlightedGapWork.value === workType) highlightedGapWork.value = null;
    }, 1400);
  }
}

function jumpToWorkAudit() {
  workAuditSectionEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function filterRosterByWork(workType: WorkSuitabilityType) {
  workerShiftFilter.value = 'all';
  workerWorkFilter.value = workType;
  workerSortBy.value = 'work_desc';
  rosterSectionEl.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

const issueCount = computed(
  () => (result.value?.workBreakdown.filter((w) => w.status !== 'ok').length ?? 0)
);

watch(
  () => [selectedBaseId.value, focus.value, workGear.value, guildCamps.value, props.gameData.facilities],
  async () => {
    const camp = guildCamps.value.find((b) => b.baseCampId === selectedBaseId.value) ?? guildCamps.value[0];
    if (!camp) {
      result.value = null;
      return;
    }
    selectedBaseId.value = camp.baseCampId;
    const lockedIds = props.save.baseCamps
      .filter((b) => b.baseCampId !== camp.baseCampId)
      .flatMap((b) => b.workerPalIds);
    result.value = await auditBaseCamp({
      baseCamp: camp,
      focus: focus.value,
      workGear: workGear.value,
      candidatePals: props.save.pals,
      lockedOtherBasePalIds: lockedIds,
      gameData: {
        species: props.gameData.species,
        passives: props.gameData.passives,
        facilities: props.gameData.facilities,
      },
    });
  },
  { immediate: true }
);
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 15px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <div>
        <div class="wb-title-row">
          <h1 class="wb-page-title">{{ isZh ? '据点产能与挂机体检' : 'Base Production & Telemetry' }}</h1>
          <GuideHelpButton @click="emit('open-guide')" />
        </div>
        <p class="wb-page-sub">
          {{
            isZh
              ? '核对全量 15 座据点增益建筑与 23 项 1.1 光环帕鲁/词条：公开 100 分扣分账单、4 项底线、每小时产能公式与箱内替补'
              : 'Audits all 15 buff buildings, 23 base-wide Pal/passive auras, transparent 100-pt deductions & hourly output formulas'
          }}
        </p>
      </div>
    </div>

    <!-- 紧凑双排据点指挥台：切换据点 + 口径/换挡/设施明细抽屉/地图定位 -->
    <n-card size="small" class="wb-card" :bordered="false">
      <div style="display: flex; flex-direction: column; gap: 10px;">
        <div class="wb-base-switcher">
          <button
            v-for="opt in baseOptions"
            :key="opt.camp.baseCampId"
            type="button"
            class="wb-base-tab"
            :class="{ 'is-active': selectedCamp?.baseCampId === opt.camp.baseCampId }"
            @click="selectedBaseId = opt.camp.baseCampId"
          >
            <div class="wb-base-tab-icon">
              <img :src="opt.meta.roleIcon" alt="" />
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
                {{ opt.meta.roleTag }} · {{ opt.dedupedWorkers }} {{ isZh ? '只在岗' : 'pals' }} · {{ opt.camp.facilities.length }} {{ isZh ? '设施' : 'obj' }}
              </div>
            </div>
          </button>
        </div>

        <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding-top: 8px; border-top: 1px solid var(--wb-border);">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span class="wb-muted" style="font-size: 12px;">{{ isZh ? '体检口径：' : 'Focus:' }}</span>
            <n-radio-group v-model:value="focus" size="small">
              <n-radio-button v-for="fo in focusOptions" :key="fo.value" :value="fo.value">
                {{ fo.label }}
              </n-radio-button>
            </n-radio-group>
            <span class="wb-muted" style="font-size: 11px;">
              {{ focus === 'balanced' ? '仅发电/冷却强要求夜班' : focus === 'nocturnal_24h' ? '全工种按 24h 夜班严检' : '仅看白昼产出' }}
            </span>
          </div>
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span class="wb-muted" style="display: inline-flex; align-items: center; gap: 4px; font-size: 12px;">
              <Gauge :size="13" style="color: var(--wb-gold);" />
              监控台换挡：
            </span>
            <n-radio-group v-model:value="workGear" size="small">
              <n-radio-button v-for="go in workGearOptions" :key="go.value" :value="go.value">
                {{ go.label }}
              </n-radio-button>
            </n-radio-group>
            <n-button v-if="selectedCamp" size="tiny" quaternary @click="showFacilityLedger = !showFacilityLedger">
              <template #icon><Hammer :size="12" /></template>
              设施清单 ({{ selectedCamp.facilities.length }})
              <component :is="showFacilityLedger ? ChevronUp : ChevronDown" :size="12" style="margin-left: 2px;" />
            </n-button>
            <n-button v-if="selectedCamp" size="tiny" secondary type="info" @click="emit('locate-camp', selectedCamp)">
              <template #icon><Compass :size="12" /></template>
              {{ isZh ? '在地图看据点' : 'Map' }}
            </n-button>
          </div>
        </div>

        <div v-if="showFacilityLedger && selectedCampEntry" class="wb-facility-ledger">
          <div v-for="item in selectedCampEntry.meta.allGroupedFacilities" :key="item.id" class="wb-facility-ledger-item">
            <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">{{ item.label }}</span>
            <strong class="tabular-nums" style="color: var(--wb-accent); flex-shrink: 0;">×{{ item.count }}</strong>
          </div>
        </div>
      </div>
    </n-card>

    <template v-if="result && selectedCamp && selectedCampEntry">
      <!-- 4 张官方实机图标 KPI 卡（双向联动交互，零死按钮） -->
      <div class="wb-kpi-grid">
        <div
          class="wb-stat-card is-clickable"
          :class="result.healthScore >= 80 ? '' : result.healthScore >= 55 ? 'is-gold' : 'is-danger'"
          @click="toggleScoreLedger"
        >
          <div class="wb-stat-head">
            <span class="wb-stat-label">{{ isZh ? '据点运营评分' : 'Base Score' }}</span>
            <span class="wb-stat-pct">{{ result.healthScore >= 80 ? '稳健' : result.healthScore >= 55 ? '偏紧' : '隐患' }}</span>
          </div>
          <div class="wb-stat-body">
            <div class="wb-stat-body-row">
              <div class="wb-stat-value">
                <span class="wb-stat-num">{{ result.healthScore }}</span>
                <span class="wb-stat-denom">/ 100</span>
              </div>
              <div class="wb-stat-emblem" aria-hidden="true">
                <img :src="'./icons/base/work_stand.webp'" alt="" />
              </div>
            </div>
            <div class="wb-stat-track">
              <div class="wb-stat-fill" :style="{ width: `${result.healthScore}%` }" />
            </div>
          </div>
          <div class="wb-stat-foot">
            <span class="wb-stat-meta">
              {{ (result.scoreBreakdown?.length ?? 0) === 0 ? '实测零扣分 · 全部达标' : `共 ${result.scoreBreakdown?.length} 项扣分（总 ${totalScoreDelta} 分）` }}
            </span>
            <span class="wb-stat-action" style="color: var(--wb-accent);">
              {{ showScoreLedger ? '收起明细 ▴' : '展开明细 ▾' }}
            </span>
          </div>
        </div>

        <div class="wb-stat-card">
          <div class="wb-stat-head">
            <span class="wb-stat-label">{{ isZh ? '在岗帕鲁 / 世界上限' : 'Workers / Cap' }}</span>
            <span class="wb-stat-pct">
              {{ Math.min(100, Math.round((activeWorkerCount / worldWorkerCap) * 100)) }}%
            </span>
          </div>
          <div class="wb-stat-body">
            <div class="wb-stat-body-row">
              <div class="wb-stat-value">
                <span class="wb-stat-num">{{ activeWorkerCount }}</span>
                <span class="wb-stat-denom">/ {{ worldWorkerCap }} 只</span>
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
              增益建筑 {{ buffWallSummary.built }}/{{ buffWallSummary.total }} · 光环宠 {{ auraSummary.active }} 项生效
            </span>
          </div>
        </div>

        <div class="wb-stat-card" :class="selectedCamp.palBedCount >= activeWorkerCount ? '' : 'is-danger'">
          <div class="wb-stat-head">
            <span class="wb-stat-label">{{ isZh ? '帕鲁床位与温泉' : 'Beds & Hot Springs' }}</span>
            <span class="wb-stat-pct">
              {{ selectedCamp.palBedCount >= activeWorkerCount ? '床位充足' : `缺 ${activeWorkerCount - selectedCamp.palBedCount} 张` }}
            </span>
          </div>
          <div class="wb-stat-body">
            <div class="wb-stat-body-row">
              <div class="wb-stat-value">
                <span class="wb-stat-num">{{ selectedCamp.palBedCount }}</span>
                <span class="wb-stat-denom">张床 · {{ selectedCamp.hotSpringCount }} 温泉</span>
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
                  ? (activeSanReliefNote ? `全员有床 · 减SAN已生效：${activeSanReliefNote}` : '床位覆盖全部在岗帕鲁，不易掉 SAN')
                  : `短缺 ${activeWorkerCount - selectedCamp.palBedCount} 张床，易触发抑郁`
              }}
            </span>
          </div>
        </div>

        <div
          class="wb-stat-card"
          :class="[issueCount === 0 ? '' : 'is-danger', issueCount > 0 ? 'is-clickable' : '']"
          @click="issueCount > 0 && jumpToWorkAudit()"
        >
          <div class="wb-stat-head">
            <span class="wb-stat-label">{{ isZh ? '工种覆盖与告警' : 'Work Coverage' }}</span>
            <span class="wb-stat-pct">{{ issueCount === 0 ? '全部正常' : `待处理 ${issueCount} 项` }}</span>
          </div>
          <div class="wb-stat-body">
            <div class="wb-stat-body-row">
              <div class="wb-stat-value">
                <span class="wb-stat-num" :style="issueCount > 0 ? 'color: #fca5a5;' : ''">{{ issueCount }}</span>
                <span class="wb-stat-denom">/ {{ result.workBreakdown.length }} 项工种</span>
              </div>
              <div class="wb-stat-emblem" aria-hidden="true">
                <img :src="'./icons/base/factory.webp'" alt="" />
              </div>
            </div>
            <div class="wb-stat-track">
              <div
                class="wb-stat-fill"
                :style="{
                  width: `${result.workBreakdown.length === 0 ? 100 : Math.min(100, Math.round(((result.workBreakdown.length - issueCount) / result.workBreakdown.length) * 100))}%`,
                }"
              />
            </div>
          </div>
          <div class="wb-stat-foot">
            <span class="wb-stat-meta">{{ issueCount === 0 ? '全部设施需求工种均已达标' : '点击直达下方缺口与箱内替补' }}</span>
            <span v-if="issueCount > 0" class="wb-stat-action">查看 ↓</span>
          </div>
        </div>
      </div>

      <!-- 100 分起评扣分账单：默认紧凑单行摘要，点击上方评分卡或本条随时展开/收起逐分依据 -->
      <div class="wb-score-ledger" :style="showScoreLedger ? 'border-color: rgba(45, 212, 191, 0.36);' : ''">
        <div class="wb-score-ledger-head" @click="toggleScoreLedger">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0; flex: 1;">
            <ListChecks :size="15" style="color: var(--wb-accent); flex-shrink: 0;" />
            <strong style="font-size: 13px; color: #f1f9f7;">100 分起评核算</strong>
            <span class="wb-score-equation">
              <span style="color: #9fb8b3;">100</span>
              <span v-if="totalScoreDelta < 0" style="color: #fca5a5; font-weight: 700;">{{ totalScoreDelta }}</span>
              <span v-else style="color: #34d399; font-weight: 700;">-0</span>
              <span style="color: #9fb8b3;">=</span>
              <strong :style="{ color: result.healthScore >= 80 ? '#34d399' : result.healthScore >= 55 ? '#fcd34d' : '#fca5a5' }">
                {{ result.healthScore }} 分
              </strong>
            </span>
            <div v-if="!showScoreLedger && result.scoreBreakdown && result.scoreBreakdown.length > 0" class="wb-score-ledger-summary-pills">
              <span
                v-for="(item, idx) in result.scoreBreakdown"
                :key="idx"
                class="wb-score-mini-pill"
                :class="{ 'is-minor': Math.abs(item.delta) <= 6 }"
              >
                {{ item.delta }} {{ item.labelZh }}
              </span>
            </div>
            <span v-else-if="!showScoreLedger" style="font-size: 12px; color: #6ee7b7;">✓ 零扣分</span>
          </div>
          <span style="font-size: 11.5px; color: var(--wb-accent); display: inline-flex; align-items: center; gap: 4px; flex-shrink: 0;">
            {{ showScoreLedger ? '收起扣分依据' : '展开逐分依据' }}
            <component :is="showScoreLedger ? ChevronUp : ChevronDown" :size="14" />
          </span>
        </div>

        <div v-if="showScoreLedger" class="wb-score-ledger-body">
          <div
            v-if="!result.scoreBreakdown || result.scoreBreakdown.length === 0"
            style="padding: 8px 10px; border-radius: 8px; background: rgba(16, 185, 129, 0.1); border: 1px solid rgba(52, 211, 153, 0.28); font-size: 12.5px; color: #a7f3d0;"
          >
            ✓ 基准 100 分，经实档建筑与在岗帕鲁核对后无任何扣分项。
          </div>
          <div
            v-for="(item, idx) in result.scoreBreakdown"
            :key="`${item.category}_${idx}`"
            class="wb-ledger-row"
            :class="{ 'is-minor': Math.abs(item.delta) <= 6 }"
          >
            <span class="wb-ledger-delta">{{ item.delta }} 分</span>
            <div style="min-width: 0; flex: 1;">
              <strong style="font-size: 12.5px; color: #f1f9f7;">{{ item.labelZh }}</strong>
              <div class="wb-muted" style="font-size: 11.5px; margin-top: 2px; line-height: 1.45;">
                实档依据：{{ item.reasonZh }}
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 全宽横向 4 列等高 · 24h 可持续挂机底线体检（红灯直跳箱内替补） -->
      <div v-if="result.sustainability" class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
            <strong style="font-size: 14.5px; color: #f4faf8;">24h 挂机底线体检</strong>
            <n-tag
              size="small"
              :bordered="false"
              :type="
                result.sustainability.overall === 'sustainable'
                  ? 'success'
                  : result.sustainability.overall === 'watch'
                    ? 'warning'
                    : 'error'
              "
            >
              {{ result.sustainability.verdictZh }}
            </n-tag>
          </div>
          <span class="wb-muted" style="font-size: 12px;">{{ result.sustainability.summaryZh }}</span>
        </div>

        <div class="wb-pillars-grid">
          <div
            v-for="p in result.sustainability.pillars"
            :key="p.key"
            class="wb-pillar-card"
            :class="`is-${p.status}`"
          >
            <div class="wb-pillar-head">
              <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
                <div class="wb-pillar-icon-wrap">
                  <img :src="p.iconPath" alt="" />
                </div>
                <span style="font-size: 13px; font-weight: 600; color: #e2f1ee;">{{ p.labelZh }}</span>
              </div>
              <span
                style="font-size: 11px; font-weight: 700; white-space: nowrap;"
                :style="{
                  color: p.status === 'ok' ? 'var(--wb-emerald)' : p.status === 'warn' ? 'var(--wb-gold)' : 'var(--wb-danger)',
                }"
              >
                {{ p.status === 'ok' ? '✓ 稳健' : p.status === 'warn' ? '! 需关注' : '✕ 高风险' }}
              </span>
            </div>

            <div>
              <div style="font-size: 13px; font-weight: 700; color: #f8fafc;">{{ p.headlineZh }}</div>
              <div class="tabular-nums" style="font-size: 12px; color: var(--wb-accent); margin-top: 2px; font-weight: 600;">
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
                      ? 'linear-gradient(90deg, #059669, #34d399)'
                      : p.status === 'warn'
                        ? 'linear-gradient(90deg, #d97706, #fbbf24)'
                        : 'linear-gradient(90deg, #dc2626, #f87171)',
                }"
              />
            </div>

            <div class="wb-muted" style="font-size: 11.5px; line-height: 1.48;">{{ p.detailZh }}</div>

            <div style="display: flex; flex-direction: column; gap: 6px; margin-top: auto;">
              <div v-if="p.jumpWorkType" style="display: flex;">
                <button type="button" class="wb-pillar-jump-btn" @click="jumpToWorkGap(p.jumpWorkType)">
                  去挑箱内{{ getWorkLabel(p.jumpWorkType, lang) }}替补
                  <ArrowDownRight :size="12" />
                </button>
              </div>
              <div v-if="p.evidenceTags && p.evidenceTags.length > 0" class="wb-evidence-strip" style="margin-top: 0;">
                <span v-for="(tag, ti) in p.evidenceTags" :key="ti" class="wb-evidence-chip">{{ tag }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 全据点增益清查墙：15 座增益建筑全量平铺（绝不隐藏缺项）+ 24 项 1.1 全据点光环帕鲁与「育婴师」词条 -->
      <div class="wb-card" style="display: flex; flex-direction: column; gap: 14px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <Sparkles :size="16" style="color: var(--wb-accent);" />
            <strong style="font-size: 14.5px; color: #f4faf8;">全据点增益设施清查（15 座全量 · 缺项一目了然）</strong>
            <n-tag size="tiny" :bordered="false" type="success">
              已生效 {{ buffWallSummary.built }}/{{ buffWallSummary.total }}
            </n-tag>
            <n-tag v-if="buffWallSummary.recommendedMissing > 0" size="tiny" :bordered="false" type="warning">
              本据点建议补建 {{ buffWallSummary.recommendedMissing }} 座
            </n-tag>
          </div>
          <span class="wb-muted" style="font-size: 11.5px;">
            亮色为已建生效 · 琥珀虚线为本据点建议补建 · 灰暗为当前暂不涉及
          </span>
        </div>

        <!-- A1: 全局环境 / 工速 / SAN / 卫生（5 座） -->
        <div style="display: flex; flex-direction: column; gap: 7px;">
          <div class="wb-muted" style="font-size: 11.5px; font-weight: 600;">
            全局环境 / 工速 / SAN 与卫生（5 座 · 均不叠加）
          </div>
          <div class="wb-buff-grid">
            <div
              v-for="b in globalBuffFacilities"
              :key="b.id"
              class="wb-buff-tile"
              :class="{
                'is-built': getBuffTileState(b) === 'built',
                'is-guild-shared': getBuffTileState(b) === 'guild_shared',
                'is-recommended': getBuffTileState(b) === 'recommended',
                'is-inactive': getBuffTileState(b) === 'inactive',
              }"
            >
              <div class="wb-buff-tile-icon">
                <img :src="b.iconPath" alt="" />
              </div>
              <div style="min-width: 0; flex: 1;">
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 4px;">
                  <strong style="font-size: 12px; color: #f1f9f7; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                    {{ b.labelZh }}
                  </strong>
                  <span
                    style="font-size: 10.5px; font-weight: 700; flex-shrink: 0;"
                    :style="{
                      color:
                        getBuffTileState(b) === 'built'
                          ? '#34d399'
                          : getBuffTileState(b) === 'guild_shared'
                            ? '#38bdf8'
                            : getBuffTileState(b) === 'recommended'
                              ? '#fbbf24'
                              : '#64748b',
                    }"
                  >
                    {{
                      getBuffTileState(b) === 'built'
                        ? '✓ 已建'
                        : getBuffTileState(b) === 'guild_shared'
                          ? '✓ 他基地已建'
                          : getBuffTileState(b) === 'recommended'
                            ? '缺 · 建议'
                            : '未建'
                    }}
                  </span>
                </div>
                <div class="wb-muted" style="font-size: 11px; margin-top: 2px; line-height: 1.35;">{{ b.effectZh }}</div>
                <div v-if="b.noteZh" style="font-size: 10px; color: #7a948f; margin-top: 1px;">{{ b.noteZh }}</div>
              </div>
            </div>
          </div>
        </div>

        <!-- A2: 10 项专属工种雕像（各 +20%，圣火台与魔女之釜已严格拆分） -->
        <div style="display: flex; flex-direction: column; gap: 7px;">
          <div class="wb-muted" style="font-size: 11.5px; font-weight: 600;">
            10 项专属工种效率雕像（每项 +20% 不叠加；注：搬运与牧场无雕像，靠下方光环帕鲁补足）
          </div>
          <div class="wb-buff-grid">
            <div
              v-for="b in workBuffFacilities"
              :key="b.id"
              class="wb-buff-tile"
              :class="{
                'is-built': getBuffTileState(b) === 'built',
                'is-recommended': getBuffTileState(b) === 'recommended',
                'is-inactive': getBuffTileState(b) === 'inactive',
              }"
            >
              <div class="wb-buff-tile-icon">
                <img :src="b.iconPath" alt="" />
              </div>
              <div style="min-width: 0; flex: 1;">
                <div style="display: flex; align-items: center; justify-content: space-between; gap: 4px;">
                  <strong style="font-size: 12px; color: #f1f9f7; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                    {{ b.labelZh }}
                  </strong>
                  <span
                    style="font-size: 10.5px; font-weight: 700; flex-shrink: 0;"
                    :style="{
                      color:
                        getBuffTileState(b) === 'built'
                          ? '#34d399'
                          : getBuffTileState(b) === 'recommended'
                            ? '#fbbf24'
                            : '#64748b',
                    }"
                  >
                    {{
                      getBuffTileState(b) === 'built'
                        ? '✓ 已建'
                        : getBuffTileState(b) === 'recommended'
                          ? '缺 · 建议'
                          : '未建'
                    }}
                  </span>
                </div>
                <div class="wb-muted" style="font-size: 11px; margin-top: 2px; line-height: 1.35;">{{ b.effectZh }}</div>
              </div>
            </div>
          </div>
        </div>

        <!-- B: 1.1 全据点光环帕鲁（23 种）与「育婴师」全据点光环词条 -->
        <div style="display: flex; flex-direction: column; gap: 9px; padding-top: 12px; border-top: 1px solid var(--wb-border);">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;">
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <strong style="font-size: 13.5px; color: #f4faf8;">1.1 全据点光环帕鲁 &amp; 「育婴师」光环词条</strong>
              <n-tag size="tiny" :bordered="false" type="success">已在岗 {{ auraSummary.active }} 项</n-tag>
              <n-tag v-if="auraSummary.idleReady > 0" size="tiny" :bordered="false" type="warning">
                箱内闲置可调入 {{ auraSummary.idleReady }} 项
              </n-tag>
            </div>
            <n-radio-group v-model:value="auraFilterMode" size="small">
              <n-radio-button value="relevant">本据点相关 ({{ auraSummary.relevantCount }})</n-radio-button>
              <n-radio-button value="all">全部 {{ auraSummary.total }} 项</n-radio-button>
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
                />
                <div
                  v-else
                  style="width: 32px; height: 32px; border-radius: 50%; background: linear-gradient(135deg, rgba(45, 212, 191, 0.28), rgba(234, 182, 77, 0.3)); border: 1px solid rgba(45, 212, 191, 0.55); display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; font-size: 13px;"
                >
                  ✦
                </div>
                <div style="min-width: 0; flex: 1;">
                  <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
                    <strong style="font-size: 12.5px; color: #f8fafc; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                      {{ aura.labelZh }}
                    </strong>
                    <span
                      style="font-size: 10.5px; font-weight: 700; flex-shrink: 0;"
                      :style="{
                        color: aura.active ? '#34d399' : aura.ownedIdlePals.length > 0 ? '#fbbf24' : '#64748b',
                      }"
                    >
                      {{ aura.active ? '✓ 生效中' : aura.ownedIdlePals.length > 0 ? `箱内有 ${aura.ownedIdlePals.length} 只` : '暂未持有' }}
                    </span>
                  </div>
                  <div class="wb-muted" style="font-size: 11px; margin-top: 2px;">
                    {{ aura.effectZh }} · <span style="opacity: 0.8;">{{ aura.stackRuleZh }}</span>
                  </div>
                </div>
              </div>

              <div v-if="aura.activeEffectSummaryZh" style="font-size: 11.5px; color: #6ee7b7;">
                {{ aura.activeEffectSummaryZh }}
              </div>

              <div v-if="aura.ownedIdlePals.length > 0" style="display: flex; flex-wrap: wrap; align-items: center; gap: 5px;">
                <span class="wb-muted" style="font-size: 10.5px;">{{ aura.active ? '箱内备选：' : '点击直达箱格：' }}</span>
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

          <div class="wb-muted" style="font-size: 11px; opacity: 0.8;">
            注：「啦啦队 / 矿山首领 / 采伐领袖」仅在帕鲁随身携带于玩家队伍时提升玩家本人效率，放据点不加帕鲁工速，已从据点工速公式中剔除。
          </div>
        </div>
      </div>

      <!-- 全宽 · 预估每小时产能与透明公式账本 -->
      <div class="wb-card" style="display: flex; flex-direction: column; gap: 13px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 9px; flex-wrap: wrap;">
            <strong style="font-size: 14.5px; color: #f4faf8;">实机产能估算与工位公式账本</strong>
            <span class="wb-pill-stat" style="font-size: 11px; padding: 2px 8px;">
              监控台：{{ workGear === 'brutal' ? '残酷 1.5×' : workGear === 'hard' ? '卖力 1.25×' : '正常 1.0×' }}
            </span>
          </div>
          <n-button size="tiny" quaternary @click="showFormulas = !showFormulas">
            <template #icon><component :is="showFormulas ? EyeOff : Eye" :size="13" /></template>
            {{ showFormulas ? '隐藏推导公式' : '显示推导公式' }}
          </n-button>
        </div>

        <div
          v-if="!result.productionEstimates || result.productionEstimates.length === 0"
          class="wb-muted"
          style="padding: 14px 0; font-size: 12.5px;"
        >
          当前据点未检测到矿场、采油机、农田、牧场或流水线设施（可能为纯配种或传送中转基地）。
        </div>

        <template v-else>
          <div v-if="resourceEstimates.length > 0" style="display: flex; flex-direction: column; gap: 8px;">
            <div class="wb-muted" style="font-size: 11.5px; font-weight: 600; letter-spacing: 0.03em;">
              持续挂机资源产出（{{ resourceEstimates.length }} 项）
            </div>
            <div class="wb-prod-grid">
              <div
                v-for="est in resourceEstimates"
                :key="est.key"
                class="wb-prod-card"
                :class="`is-${est.status}`"
              >
                <div class="wb-prod-top">
                  <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1;">
                    <div class="wb-prod-icon">
                      <img :src="est.iconPath || getWorkIcon(est.workType)" alt="" />
                    </div>
                    <div style="min-width: 0; flex: 1;">
                      <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                        <strong style="font-size: 13.5px; color: #f8fafc;">{{ est.labelZh }}</strong>
                        <span class="wb-muted tabular-nums" style="font-size: 11.5px;">×{{ est.facilityCount }}</span>
                        <n-tag
                          size="tiny"
                          :bordered="false"
                          :type="est.status === 'optimal' ? 'success' : est.status === 'limited' ? 'warning' : 'error'"
                        >
                          {{ est.status === 'optimal' ? '满速' : est.status === 'limited' ? '受限' : '停摆' }}
                        </n-tag>
                      </div>
                      <div class="wb-muted" style="font-size: 11.5px; margin-top: 2px; line-height: 1.4;">{{ est.noteZh }}</div>
                    </div>
                  </div>
                  <div style="text-align: right; flex-shrink: 0;">
                    <b
                      class="tabular-nums"
                      style="font-size: 20px; letter-spacing: -0.02em;"
                      :style="{ color: est.status === 'stalled' ? 'var(--wb-danger)' : est.status === 'limited' ? 'var(--wb-gold)' : 'var(--wb-accent)' }"
                    >
                      ~{{ est.estimatedPerHour }}
                    </b>
                    <div class="wb-muted" style="font-size: 11px;">{{ est.unitZh }}</div>
                  </div>
                </div>

                <div v-if="est.workerBreakdown && est.workerBreakdown.length > 0" class="wb-prod-workers">
                  <span class="wb-muted" style="font-size: 11px;">参与帕鲁：</span>
                  <button
                    v-for="wb in est.workerBreakdown"
                    :key="wb.speciesId"
                    type="button"
                    class="wb-prod-worker-pill is-clickable"
                    :title="`点击筛选下方「${getWorkLabel(est.workType, lang)}」在岗帕鲁`"
                    @click="filterRosterByWork(est.workType)"
                  >
                    <PalAvatar :species="speciesMap.get(wb.speciesId)" :species-id="wb.speciesId" :size="18" :show-element="false" />
                    <span>{{ formatSpeciesDisplayName(wb.speciesId, speciesMap, lang) }}</span>
                    <span style="color: var(--wb-accent);">×{{ wb.count }}</span>
                    <span class="wb-muted">Lv.{{ wb.maxLv }}</span>
                  </button>
                </div>

                <div v-if="showFormulas && est.formulaZh" class="wb-prod-formula">
                  公式：{{ est.formulaZh }}
                </div>
              </div>
            </div>
          </div>

          <div v-if="workforceEstimates.length > 0" style="display: flex; flex-direction: column; gap: 8px; padding-top: 4px;">
            <div class="wb-muted" style="font-size: 11.5px; font-weight: 600; letter-spacing: 0.03em;">
              按需制造与冶炼有效工力（{{ workforceEstimates.length }} 项）
            </div>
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
                      <img :src="est.iconPath || getWorkIcon(est.workType)" alt="" />
                    </div>
                    <div style="min-width: 0; flex: 1;">
                      <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                        <strong style="font-size: 13.5px; color: #f8fafc;">{{ est.labelZh }}</strong>
                        <span class="wb-muted tabular-nums" style="font-size: 11.5px;">×{{ est.facilityCount }}</span>
                        <n-tag
                          size="tiny"
                          :bordered="false"
                          :type="est.status === 'optimal' ? 'success' : est.status === 'limited' ? 'warning' : 'error'"
                        >
                          {{ est.status === 'optimal' ? '充沛' : est.status === 'limited' ? '偏低' : '无人' }}
                        </n-tag>
                      </div>
                      <div class="wb-muted" style="font-size: 11.5px; margin-top: 2px;">{{ est.noteZh }}</div>
                    </div>
                  </div>
                  <div style="text-align: right; flex-shrink: 0;">
                    <b
                      class="tabular-nums"
                      style="font-size: 20px; letter-spacing: -0.02em;"
                      :style="{ color: est.status === 'stalled' ? 'var(--wb-danger)' : est.status === 'limited' ? 'var(--wb-gold)' : 'var(--wb-accent)' }"
                    >
                      ~{{ est.estimatedPerHour }}
                    </b>
                    <div class="wb-muted" style="font-size: 11px;">{{ est.unitZh }}</div>
                  </div>
                </div>

                <div v-if="est.workerBreakdown && est.workerBreakdown.length > 0" class="wb-prod-workers">
                  <span class="wb-muted" style="font-size: 11px;">参与帕鲁：</span>
                  <button
                    v-for="wb in est.workerBreakdown"
                    :key="wb.speciesId"
                    type="button"
                    class="wb-prod-worker-pill is-clickable"
                    :title="`点击筛选下方「${getWorkLabel(est.workType, lang)}」在岗帕鲁`"
                    @click="filterRosterByWork(est.workType)"
                  >
                    <PalAvatar :species="speciesMap.get(wb.speciesId)" :species-id="wb.speciesId" :size="18" :show-element="false" />
                    <span>{{ formatSpeciesDisplayName(wb.speciesId, speciesMap, lang) }}</span>
                    <span style="color: var(--wb-accent);">×{{ wb.count }}</span>
                    <span class="wb-muted">Lv.{{ wb.maxLv }}</span>
                  </button>
                </div>

                <div v-if="showFormulas && est.formulaZh" class="wb-prod-formula">
                  公式：{{ est.formulaZh }}
                </div>
              </div>
            </div>
          </div>
        </template>

        <div class="wb-muted" style="font-size: 11px; opacity: 0.82; border-top: 1px solid var(--wb-border); padding-top: 8px;">
          核算口径：已计入实档建筑与工位竞争（每矿 3 槽均摊）、全量增益雕像、在岗光环帕鲁（工种 +1 / 农田增幅 / 塞赫麦特 / 双海月 / 棉花糖省粮 / 菇波降 SAN）、满星 +1/技能书、词条工速、昼夜出勤及监控台档位；未计入研究所已解锁节点数值与地形寻路卡顿。
        </div>
      </div>

      <!-- 工种供需诊断与箱内替补 -->
      <div ref="workAuditSectionEl">
        <n-card
          :title="isZh ? `工种供需诊断与箱内替补（异常 ${issueWorkGaps.length} 项 / 达标 ${healthyWorkGaps.length} 项）` : `Workforce Demand & Replacements`"
          size="small"
          class="wb-card"
          :bordered="false"
        >
          <div style="display: flex; flex-direction: column; gap: 12px;">
            <div
              v-for="gap in issueWorkGaps"
              :id="`wb-gap-${gap.workType}`"
              :key="gap.workType"
              :class="{ 'wb-gap-highlight': highlightedGapWork === gap.workType }"
              style="padding: 12px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);"
              :style="gap.status === 'missing' ? 'border-color: rgba(248, 113, 113, 0.45);' : 'border-color: rgba(234, 182, 77, 0.36);'"
            >
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; flex-wrap: wrap; gap: 8px;">
                <span style="display: inline-flex; align-items: center; gap: 7px; flex-wrap: wrap;">
                  <img :src="WORK_META[gap.workType].icon" alt="" style="width: 18px; height: 18px; object-fit: contain;" />
                  <b>{{ getWorkLabel(gap.workType, lang) }}</b>
                  <span class="wb-muted tabular-nums" style="font-size: 12px;">
                    （设施需求 Lv.{{ gap.requiredMinLevel }} / 当前最高 Lv.{{ gap.currentMaxLevel }}）
                  </span>
                </span>
                <n-tag size="tiny" :bordered="false" :type="gap.status === 'missing' ? 'error' : 'warning'">
                  {{
                    gap.status === 'missing'
                      ? (isZh ? '红灯：无人负责' : 'Missing')
                      : gap.status === 'night_halt'
                        ? (isZh ? '黄灯：夜间停工' : 'Night Halt')
                        : (isZh ? '黄灯：等级偏低' : 'Understaffed')
                  }}
                </n-tag>
              </div>

              <div v-if="gap.demandFacilityNames && gap.demandFacilityNames.length > 0" style="display: flex; flex-wrap: wrap; align-items: center; gap: 5px; margin-bottom: 8px;">
                <span class="wb-muted" style="font-size: 11px;">触发建筑：</span>
                <span v-for="(fn, fi) in gap.demandFacilityNames" :key="fi" class="wb-evidence-chip">{{ fn }}</span>
              </div>

              <n-progress
                type="line"
                :percentage="Math.min(100, Math.round(gap.nightCoverageRatio * 100))"
                :status="gap.nightCoverageRatio >= 0.5 ? 'success' : 'warning'"
                style="margin-bottom: 8px;"
              >
                <span class="wb-muted">{{ isZh ? '夜班覆盖' : 'Night' }} {{ Math.round(gap.nightCoverageRatio * 100) }}%</span>
              </n-progress>

              <div v-if="gap.topIdleCandidates.length > 0">
                <div class="wb-muted" style="margin-bottom: 6px; font-size: 12px;">
                  {{
                    gap.status === 'night_halt' && !gap.topIdleCandidates.some((c) => c.isNocturnal)
                      ? (isZh
                          ? `箱内暂缺自带夜行/暗属性的【${getWorkLabel(gap.workType, lang)}】替补（建议给在岗${findDaytimeWorkerToReplace(gap.workType) ? `【${findDaytimeWorkerToReplace(gap.workType)}】` : '帕鲁'}打「夜行性/吸血鬼」词条，或从下方高阶候选中培养）：`
                          : `No nocturnal ${getWorkLabel(gap.workType, lang)} replacement in box (consider adding Nocturnal/Vampiric, or pick from top candidates below):`)
                      : findDaytimeWorkerToReplace(gap.workType) && gap.status === 'night_halt'
                        ? (isZh ? `建议从箱内调出以下夜行帕鲁，替换当前会睡觉的【${findDaytimeWorkerToReplace(gap.workType)}】：` : `Replace sleeping [${findDaytimeWorkerToReplace(gap.workType)}] with:`)
                        : (isZh ? '仓库闲置高阶候选（已标明帕鲁箱页格，点击可直接定位）：' : 'Top idle candidates from box:')
                  }}
                </div>
                <div style="display: flex; flex-wrap: wrap; gap: 8px;">
                  <div
                    v-for="cand in gap.topIdleCandidates"
                    :key="cand.pal.instanceId"
                    style="padding: 8px 10px; border-radius: 8px; background: rgba(10, 18, 21, 0.9); border: 1px solid rgba(45, 212, 191, 0.25); display: flex; flex-direction: column; gap: 5px; cursor: pointer; min-width: 195px;"
                    @click="emit('locate-pal', cand.pal)"
                  >
                    <div style="display: flex; align-items: center; gap: 8px;">
                      <PalAvatar :species="speciesMap.get(cand.pal.speciesId)" :species-id="cand.pal.speciesId" :size="30" :show-element="false" />
                      <div>
                        <div style="font-size: 12.5px; font-weight: 600;">
                          {{ formatSpeciesDisplayName(cand.pal.speciesId, speciesMap, lang) }}
                          <span class="wb-muted" style="font-weight: 400; font-size: 11px;">Lv.{{ cand.pal.level }}</span>
                        </div>
                        <div style="font-size: 11px; color: var(--wb-accent);">{{ cand.reason }}</div>
                      </div>
                    </div>
                    <div class="wb-muted" style="font-size: 11px;">
                      位置：{{ formatPalContainerLabel(cand.pal.location, lang) }}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div v-if="healthyWorkGaps.length > 0" style="display: flex; flex-direction: column; gap: 7px;">
              <div class="wb-muted" style="font-size: 11.5px; font-weight: 600;">已达标工种（{{ healthyWorkGaps.length }} 项）</div>
              <div class="wb-work-ok-grid">
                <div v-for="gap in healthyWorkGaps" :key="gap.workType" class="wb-work-ok-chip">
                  <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                    <span style="display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 600;">
                      <img :src="WORK_META[gap.workType].icon" alt="" style="width: 16px; height: 16px;" />
                      {{ getWorkLabel(gap.workType, lang) }}
                    </span>
                    <span class="tabular-nums" style="font-size: 11.5px; color: var(--wb-emerald); font-weight: 600;">
                      Lv.{{ gap.currentMaxLevel }} ✓
                    </span>
                  </div>
                  <div class="wb-muted tabular-nums" style="font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                    需求 Lv.{{ gap.requiredMinLevel }} · 夜班 {{ Math.round(gap.nightCoverageRatio * 100) }}%
                    <template v-if="gap.demandFacilityNames?.length"> · {{ gap.demandFacilityNames[0] }}</template>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </n-card>
      </div>

      <!-- 当前驻扎在岗帕鲁名单（已按 instanceId 去重，与顶栏人数 100% 一致） -->
      <div ref="rosterSectionEl" class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
        <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;">
          <strong style="font-size: 14.5px; color: #f8fafc; white-space: nowrap;">
            {{ isZh ? `当前驻扎在岗帕鲁 (${displayedCampWorkers.length}/${currentCampWorkers.length} 只)` : `On-Duty Base Pals (${displayedCampWorkers.length}/${currentCampWorkers.length})` }}
          </strong>
          <div v-if="currentCampWorkers.length > 0" style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <n-radio-group v-model:value="workerShiftFilter" size="small">
              <n-radio-button value="all">全部</n-radio-button>
              <n-radio-button value="nocturnal">夜行</n-radio-button>
              <n-radio-button value="daytime">白班</n-radio-button>
            </n-radio-group>
            <n-select
              v-model:value="workerWorkFilter"
              size="small"
              style="width: 112px;"
              :options="campWorkerWorkOptions"
            />
            <n-select
              v-model:value="workerSortBy"
              size="small"
              style="width: 148px;"
              :options="[
                { label: '按工种等级降序', value: 'work_desc' },
                { label: '排查白班/负面词条', value: 'issue_first' },
                { label: '按等级降序', value: 'level_desc' },
              ]"
            />
          </div>
        </div>
        <div v-if="currentCampWorkers.length === 0" class="wb-muted">
          {{ isZh ? '当前据点尚未部署任何在岗帕鲁。' : 'No Pals currently assigned to this base.' }}
        </div>
        <div v-else-if="displayedCampWorkers.length === 0" class="wb-muted">
          当前筛选下无匹配在岗帕鲁，可切换为「全部」查看。
        </div>
        <div v-else class="wb-card-grid-4">
          <div
            v-for="w in displayedCampWorkers"
            :key="w.pal.instanceId"
            style="padding: 9px 10px; border-radius: 9px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); display: flex; flex-direction: column; gap: 6px; cursor: pointer;"
            :style="w.hasNegativePassive ? 'border-color: rgba(248, 113, 113, 0.38);' : ''"
            @click="emit('locate-pal', w.pal)"
          >
            <div style="display: flex; align-items: center; gap: 9px;">
              <PalAvatar :species="w.sp" :species-id="w.pal.speciesId" :size="36" :show-element="false" />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 4px;">
                  <strong style="font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                    {{ formatSpeciesDisplayName(w.pal.speciesId, speciesMap, lang) }}
                  </strong>
                  <n-tag size="tiny" :bordered="false" :type="w.isNocturnal ? 'info' : 'default'">
                    <template #icon><component :is="w.isNocturnal ? Moon : Sun" :size="10" /></template>
                    {{ w.isNocturnal ? (isZh ? '夜行' : '24h') : (isZh ? '白班' : 'Day') }}
                  </n-tag>
                </div>
                <div style="display: flex; gap: 5px; flex-wrap: wrap; margin-top: 3px;">
                  <span
                    v-for="wk in w.works"
                    :key="wk.work"
                    style="display: inline-flex; align-items: center; gap: 2px; font-size: 11px; color: #cbd5e1;"
                  >
                    <img :src="getWorkIcon(wk.work)" :title="getWorkLabel(wk.work, lang)" style="width: 12px; height: 12px;" />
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
    </template>
  </div>
</template>
