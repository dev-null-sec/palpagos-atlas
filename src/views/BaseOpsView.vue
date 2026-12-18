<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NAlert, NButton, NCard, NProgress, NRadioButton, NRadioGroup, NSelect, NTag, NSpace } from 'naive-ui';
import { Activity, AlertTriangle, BedDouble, Compass, Gauge, Hammer, MapPin, Moon, ShieldCheck, Sun, Users, Zap } from 'lucide-vue-next';
import type { GameDataBundle, WorkSuitabilityType } from '@/contracts/game-data';
import type { BaseCampSummary, GuildSummary, ParsedPalInstance, ParsedSaveContract } from '@/contracts/save-schema';
import type { BaseAuditFocus, BaseAuditResult, BaseWorkGear } from '@/contracts/workers';
import { auditBaseCamp } from '@/services/workbench-engine';
import { buildSpeciesLookup } from '@/workers/base-audit.core';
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
const savedFocus = (typeof localStorage !== 'undefined' && localStorage.getItem('palpagos_base_focus')) as BaseAuditFocus | null;
const focus = ref<BaseAuditFocus>(
  savedFocus === 'nocturnal_24h' || savedFocus === 'daytime_output' || savedFocus === 'balanced'
    ? savedFocus
    : 'nocturnal_24h'
);
watch(focus, (v) => {
  try {
    localStorage.setItem('palpagos_base_focus', v);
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

function inferRegionFromCoords(pixelX: number, pixelY: number): string {
  if (pixelX < 660 && pixelY > 1220) return isZh.value ? '天坠之地' : 'Feybreak';
  if (pixelX >= 660 && pixelX <= 1045 && pixelY >= 780 && pixelY <= 1180) return isZh.value ? '黑曜火山' : 'Mt. Obsidian';
  if (pixelX >= 740 && pixelX <= 1045 && pixelY >= 410 && pixelY <= 660) return isZh.value ? '樱岛' : 'Sakurajima';
  if (pixelX >= 975 && pixelX <= 1395 && pixelY >= 100 && pixelY <= 520) return isZh.value ? '白银灵峰' : 'Astral Mts';
  if (pixelX >= 1395 && pixelY >= 180 && pixelY <= 680) return isZh.value ? '干燥沙漠' : 'Desert';
  return isZh.value ? '帕洛斯群岛' : 'Palpagos';
}

function summarizeBaseIdentity(camp: BaseCampSummary, idx: number): {
  title: string;
  roleTag: string;
  region: string;
  facilityChips: Array<{ id: string; label: string; count: number }>;
} {
  const counts = new Map<string, number>();
  for (const f of camp.facilities) {
    counts.set(f.objectId, (counts.get(f.objectId) ?? 0) + 1);
  }
  const oilCount = (counts.get('OilPump') ?? 0) + (counts.get('OilPump02') ?? 0);
  const breedCount = counts.get('BreedFarm') ?? 0;
  const ranchCount = counts.get('MonsterFarm') ?? 0;
  let farmCount = 0;
  let mineCount = 0;
  let factoryCount = 0;
  for (const [oid, c] of counts.entries()) {
    if (oid.includes('FarmBlock')) farmCount += c;
    if (oid.includes('Pit') || oid.includes('Mining')) mineCount += c;
    if (oid.includes('Factory') || oid.includes('Furnace')) factoryCount += c;
  }

  let roleTag = isZh.value ? '综合据点' : 'General Base';
  if (oilCount > 0 && factoryCount === 0 && farmCount === 0) {
    roleTag = isZh.value ? `原油矿场 · ${oilCount} 台采油机` : `Oil Rig Base · ${oilCount} Pumps`;
  } else if (breedCount > 0 && farmCount === 0 && mineCount === 0) {
    roleTag = isZh.value ? `配种基地 · ${breedCount} 座配种场` : `Breeding Base · ${breedCount} Pens`;
  } else if (ranchCount >= 2 && factoryCount === 0 && mineCount === 0) {
    roleTag = isZh.value ? `牧场基地 · ${ranchCount} 座畜牧场` : `Ranch Base · ${ranchCount} Ranches`;
  } else if (farmCount > 0 || factoryCount > 0) {
    roleTag = isZh.value
      ? `主生产/制造基地${farmCount > 0 ? ` · ${farmCount} 块农田` : ''}`
      : `Production Hub${farmCount > 0 ? ` · ${farmCount} Farms` : ''}`;
  } else if (mineCount > 0) {
    roleTag = isZh.value ? `矿石采集据点` : `Mining Outpost`;
  }

  const region = inferRegionFromCoords(camp.pixelX, camp.pixelY);
  const rawTrim = (camp.name ?? '').trim();
  const isDefaultName = !rawTrim || /^新規生成拠点テンプレート名\d*\(仮\)$/.test(rawTrim);
  const title = isDefaultName
    ? `${region}据点 #${idx + 1}`
    : rawTrim;

  const IGNORED_DECOR = new Set(['PalBoxV2', 'MedicalPalBed_03', 'MedicalPalBed_04', 'MedicalPalBed_05', 'PalFoodBox', 'CoolerPalFoodBox']);
  const FRIENDLY_NAMES: Record<string, string> = {
    OilPump: '原油提炼机',
    OilPump02: '高压采油机',
    ElectricGenerator: '发电机',
    ElectricGenerator_Large: '大型发电机',
    MonsterFarm: '家畜牧场',
    BreedFarm: '配种牧场',
    BlastFurnace4: '巨型熔炉',
    HugeKitchen: '巨大电气厨房',
    CookingStove: '料理锅',
    Factory_Hard_04: '高等文明工厂',
    WeaponFactory_Dirty_04: '高阶武器流水线',
    SphereFactory_Black_04: '高阶帕鲁球工厂',
    MedicineFacility_03: '高级制药台',
    StationDeforest2: '伐木场',
    CopperPit_2: '金属矿场 II',
    Stonepit: '采石场',
    CoalPit: '石炭矿场',
    SulfurPit: '硫磺矿场',
    QuartzPit: '纯水晶矿场',
    CrystalPit: '六棱晶矿场',
    Refrigerator: '冰箱',
    Spa2: '高阶温泉',
    HatchingPalEgg: '孵蛋器',
    Lab: '帕鲁研究所',
    Expedition: '远征站',
    GlobalPalStorage: '跨界终端',
  };

  const mergedLabels = new Map<string, number>();
  let modCustomFacilityCount = 0;
  for (const [oid, c] of counts.entries()) {
    if (
      IGNORED_DECOR.has(oid) ||
      oid.startsWith('ItemChest') ||
      oid.startsWith('Container') ||
      /^(Wood|Stone|Metal|Glass|Japanese|Wall|Floor|Roof|Foundation|Stair|Door|Window|Fence|Torch|Lamp|Light|Decor|Sign|Carpet|Chair|Table|Shelf|Bed|PalBed|MedicalPalBed|Defense|Trap|Gate|Pillar|Triangle)/i.test(oid)
    ) {
      continue;
    }
    const label = oid.startsWith('FarmBlock')
      ? (isZh.value ? '农田种植园' : 'Plantation')
      : (FRIENDLY_NAMES[oid] ?? facilityMap.value.get(oid.toLowerCase()) ?? '');
    if (!label) {
      if (/^Mod_|Custom|Reactor|Hyper|Super/i.test(oid)) {
        modCustomFacilityCount += c;
      }
      continue;
    }
    mergedLabels.set(label, (mergedLabels.get(label) ?? 0) + c);
  }
  if (modCustomFacilityCount > 0) {
    mergedLabels.set(isZh.value ? 'Mod 自定义建筑' : 'Mod Facilities', modCustomFacilityCount);
  }
  const facilityChips = Array.from(mergedLabels.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([label, count], i) => ({ id: `${i}_${label}`, label, count }));

  return { title, roleTag, region, facilityChips };
}

const baseOptions = computed(() =>
  guildCamps.value.map((b, idx) => ({
    camp: b,
    meta: summarizeBaseIdentity(b, idx),
  }))
);

const focusOptions = computed<Array<{ label: string; value: BaseAuditFocus }>>(() =>
  isZh.value
    ? [
        { label: '夜间 24h 不断工', value: 'nocturnal_24h' },
        { label: '白昼产能', value: 'daytime_output' },
        { label: '均衡检查', value: 'balanced' },
      ]
    : [
        { label: '24h Night Shift', value: 'nocturnal_24h' },
        { label: 'Daytime Output', value: 'daytime_output' },
        { label: 'Balanced', value: 'balanced' },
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

const workerShiftFilter = ref<'all' | 'nocturnal' | 'daytime'>('all');
const workerWorkFilter = ref<'all' | WorkSuitabilityType>('all');
const workerSortBy = ref<'work_desc' | 'issue_first' | 'level_desc'>('work_desc');

const currentCampWorkers = computed(() => {
  const camp = selectedCamp.value;
  if (!camp) return [];
  const workerSet = new Set(camp.workerPalIds);
  return props.save.pals
    .filter((p) => workerSet.has(p.instanceId))
    .map((pal) => {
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
      const hasVampireOrNocturnal = pal.passiveIds.some(
        (pid) => /Nocturnal|NonSleep|Vampire/i.test(pid)
      );
      const isNocturnal = Boolean(sp?.isNocturnal || hasVampireOrNocturnal);
      const hasNegativePassive = pal.passiveIds.some(
        (pid) => passiveMap.value.get(pid)?.tier === 'negative'
      );
      const topWorkLevel = works[0]?.level ?? 0;
      return { pal, sp, works: works.slice(0, 4), isNocturnal, hasNegativePassive, topWorkLevel };
    });
});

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
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <div>
        <div class="wb-title-row">
          <h1 class="wb-page-title">{{ isZh ? '据点产能与挂机检查' : 'Base Production & Sustainability' }}</h1>
          <GuideHelpButton @click="emit('open-guide')" />
        </div>
        <p class="wb-page-sub">
          {{
            isZh
              ? '自动识别每个据点用途，估算每小时产量、检测 24 小时挂机可持续性（食宿/SAN/供电/搬运）并推荐箱内替补'
              : 'Auto-identifies each base role, estimates hourly output, checks 24h sustainability & suggests idle replacements'
          }}
        </p>
      </div>
    </div>

    <!-- 据点识别切换条 + 检查侧重 + 监控台工作强度模拟换挡 -->
    <n-card size="small" class="wb-card" :bordered="false">
      <div style="display: flex; flex-direction: column; gap: 10px;">
        <div style="display: flex; flex-wrap: wrap; align-items: stretch; gap: 8px;">
          <button
            v-for="opt in baseOptions"
            :key="opt.camp.baseCampId"
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': selectedCamp?.baseCampId === opt.camp.baseCampId }"
            style="padding: 7px 11px; flex-direction: column; align-items: flex-start; gap: 2px;"
            @click="selectedBaseId = opt.camp.baseCampId"
          >
            <div style="display: flex; align-items: center; gap: 6px; font-weight: 600;">
              <MapPin :size="13" style="color: #2dd4bf;" />
              <span>{{ opt.meta.title }}</span>
              <span class="wb-muted tabular-nums" style="font-size: 11px;">({{ Math.round(opt.camp.gameX) }}, {{ Math.round(opt.camp.gameY) }})</span>
            </div>
            <div class="wb-muted" style="font-size: 11px;">
              {{ opt.meta.roleTag }} · {{ opt.camp.workerPalIds.length }} {{ isZh ? '只' : 'pals' }}
            </div>
          </button>
        </div>

        <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding-top: 8px; border-top: 1px solid var(--wb-border);">
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span class="wb-muted">{{ isZh ? '检查侧重：' : 'Focus:' }}</span>
            <n-radio-group v-model:value="focus" size="small">
              <n-radio-button v-for="fo in focusOptions" :key="fo.value" :value="fo.value">
                {{ fo.label }}
              </n-radio-button>
            </n-radio-group>
          </div>
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span class="wb-muted" style="display: inline-flex; align-items: center; gap: 4px;">
              <Gauge :size="13" style="color: var(--wb-gold);" />
              监控台换挡模拟：
            </span>
            <n-radio-group v-model:value="workGear" size="small">
              <n-radio-button v-for="go in workGearOptions" :key="go.value" :value="go.value">
                {{ go.label }}
              </n-radio-button>
            </n-radio-group>
          </div>
        </div>
        <div
          v-if="selectedCamp && selectedCampEntry"
          style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding-top: 8px; border-top: 1px solid var(--wb-border);"
        >
          <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0;">
            <span class="wb-muted" style="font-size: 11.5px; display: inline-flex; align-items: center; gap: 4px;">
              <Hammer :size="12" /> {{ isZh ? '关键生产设施：' : 'Key Facilities:' }}
            </span>
            <span
              v-for="fc in selectedCampEntry.meta.facilityChips"
              :key="fc.id"
              class="wb-pill-stat tabular-nums"
              style="font-size: 11.5px; padding: 2px 8px;"
            >
              {{ fc.label }} ×{{ fc.count }}
            </span>
            <span v-if="selectedCampEntry.meta.facilityChips.length === 0" class="wb-muted" style="font-size: 11.5px;">
              暂无主要生产设施
            </span>
          </div>
          <n-button size="tiny" secondary type="info" @click="emit('locate-camp', selectedCamp)">
            <template #icon><Compass :size="12" /></template>
            {{ isZh ? '在地图看据点' : 'Locate on Map' }}
          </n-button>
        </div>
      </div>
    </n-card>

    <template v-if="result && selectedCamp && selectedCampEntry">

      <div class="wb-kpi-grid">
        <div class="wb-stat-card" :class="result.healthScore >= 80 ? '' : result.healthScore >= 55 ? 'is-gold' : 'is-danger'">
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
                <Activity :size="22" style="color: var(--stat-accent);" />
              </div>
            </div>
            <div class="wb-stat-track">
              <div class="wb-stat-fill" :style="{ width: `${result.healthScore}%` }" />
            </div>
          </div>
          <div class="wb-stat-foot">
            <span class="wb-stat-meta">{{ focus === 'nocturnal_24h' ? '按 24h 夜班需求评估' : focus === 'daytime_output' ? '按白昼产能评估' : '按均衡运营评估' }}</span>
          </div>
        </div>

        <div class="wb-stat-card">
          <div class="wb-stat-head">
            <span class="wb-stat-label">{{ isZh ? '在岗帕鲁 / 世界上限' : 'Workers / World Cap' }}</span>
            <span class="wb-stat-pct">
              {{ Math.min(100, Math.round((selectedCamp.workerPalIds.length / Math.max(1, save.worldMeta.baseCampWorkerMaxNum ?? 15)) * 100)) }}%
            </span>
          </div>
          <div class="wb-stat-body">
            <div class="wb-stat-body-row">
              <div class="wb-stat-value">
                <span class="wb-stat-num">{{ selectedCamp.workerPalIds.length }}</span>
                <span class="wb-stat-denom">/ {{ save.worldMeta.baseCampWorkerMaxNum ?? 15 }} 只</span>
              </div>
              <div class="wb-stat-emblem" aria-hidden="true">
                <Users :size="22" style="color: var(--stat-accent);" />
              </div>
            </div>
            <div class="wb-stat-track">
              <div
                class="wb-stat-fill"
                :style="{ width: `${Math.min(100, Math.round((selectedCamp.workerPalIds.length / Math.max(1, save.worldMeta.baseCampWorkerMaxNum ?? 15)) * 100))}%` }"
              />
            </div>
          </div>
          <div class="wb-stat-foot">
            <span class="wb-stat-meta">{{ isZh ? `实建设施 ${selectedCamp.facilities.length} 座 · 温泉 ${selectedCamp.hotSpringCount} 座` : `${selectedCamp.facilities.length} objects · ${selectedCamp.hotSpringCount} springs` }}</span>
          </div>
        </div>

        <div class="wb-stat-card" :class="selectedCamp.palBedCount >= selectedCamp.workerPalIds.length ? '' : 'is-danger'">
          <div class="wb-stat-head">
            <span class="wb-stat-label">{{ isZh ? '帕鲁床位覆盖' : 'Pal Bed Coverage' }}</span>
            <span class="wb-stat-pct">
              {{ selectedCamp.palBedCount >= selectedCamp.workerPalIds.length ? '充足' : `缺 ${selectedCamp.workerPalIds.length - selectedCamp.palBedCount} 张` }}
            </span>
          </div>
          <div class="wb-stat-body">
            <div class="wb-stat-body-row">
              <div class="wb-stat-value">
                <span class="wb-stat-num">{{ selectedCamp.palBedCount }}</span>
                <span class="wb-stat-denom">张床</span>
              </div>
              <div class="wb-stat-emblem" aria-hidden="true">
                <BedDouble :size="22" style="color: var(--stat-accent);" />
              </div>
            </div>
            <div class="wb-stat-track">
              <div
                class="wb-stat-fill"
                :style="{
                  width: `${selectedCamp.workerPalIds.length === 0 ? 100 : Math.min(100, Math.round((selectedCamp.palBedCount / selectedCamp.workerPalIds.length) * 100))}%`,
                }"
              />
            </div>
          </div>
          <div class="wb-stat-foot">
            <span class="wb-stat-meta">
              {{
                selectedCamp.palBedCount >= selectedCamp.workerPalIds.length
                  ? '床位覆盖全部在岗帕鲁，不易掉 SAN'
                  : `短缺 ${selectedCamp.workerPalIds.length - selectedCamp.palBedCount} 张床，易触发抑郁`
              }}
            </span>
          </div>
        </div>

        <div class="wb-stat-card" :class="issueCount === 0 ? '' : 'is-danger'">
          <div class="wb-stat-head">
            <span class="wb-stat-label">{{ isZh ? '工种缺口与告警' : 'Work Warnings' }}</span>
            <span class="wb-stat-pct">{{ issueCount === 0 ? '全部正常' : `待处理 ${issueCount} 项` }}</span>
          </div>
          <div class="wb-stat-body">
            <div class="wb-stat-body-row">
              <div class="wb-stat-value">
                <span class="wb-stat-num" :style="issueCount > 0 ? 'color: #fca5a5;' : ''">{{ issueCount }}</span>
                <span class="wb-stat-denom">/ {{ result.workBreakdown.length }} 项工种</span>
              </div>
              <div class="wb-stat-emblem" aria-hidden="true">
                <AlertTriangle :size="22" style="color: var(--stat-accent);" />
              </div>
            </div>
            <div class="wb-stat-track">
              <div
                class="wb-stat-fill"
                :style="{
                  width: `${result.workBreakdown.length === 0 ? 0 : Math.min(100, Math.round(((result.workBreakdown.length - issueCount) / result.workBreakdown.length) * 100))}%`,
                }"
              />
            </div>
          </div>
          <div class="wb-stat-foot">
            <span class="wb-stat-meta">{{ issueCount === 0 ? '所有设施需求均已覆盖' : '下方已列出箱内可直接替换人选' }}</span>
          </div>
        </div>
      </div>

      <!-- 可持续挂机检测 + 预估每小时产能 -->
      <div class="wb-card-grid-2" style="align-items: stretch;">
        <!-- 可持续发展 4 项检测 -->
        <div v-if="result.sustainability" class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span style="display: inline-flex; align-items: center; gap: 7px; font-weight: 600; font-size: 14.5px;">
              <ShieldCheck :size="16" style="color: var(--wb-accent);" />
              24h 可持续挂机检测
            </span>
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
          <div class="wb-muted" style="font-size: 12px; margin-top: -6px;">
            {{ result.sustainability.summaryZh }}
          </div>
          <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; flex: 1;">
            <div
              v-for="p in result.sustainability.pillars"
              :key="p.key"
              style="padding: 9px 10px; border-radius: 9px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); display: flex; flex-direction: column; gap: 4px;"
              :style="
                p.status === 'error'
                  ? 'border-color: rgba(248, 113, 113, 0.45);'
                  : p.status === 'warn'
                    ? 'border-color: rgba(234, 182, 77, 0.36);'
                    : 'border-color: rgba(52, 211, 153, 0.28);'
              "
            >
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                <span style="font-size: 12px; color: var(--wb-muted);">{{ p.labelZh }}</span>
                <span
                  style="font-size: 11px; font-weight: 600;"
                  :style="{
                    color: p.status === 'ok' ? 'var(--wb-emerald)' : p.status === 'warn' ? 'var(--wb-gold)' : 'var(--wb-danger)',
                  }"
                >
                  {{ p.status === 'ok' ? '✓ 稳定' : p.status === 'warn' ? '! 需关注' : '✕ 高风险' }}
                </span>
              </div>
              <strong style="font-size: 12.5px; color: var(--wb-text);">{{ p.headlineZh }}</strong>
              <div class="wb-muted" style="font-size: 11.5px; line-height: 1.4;">{{ p.detailZh }}</div>
            </div>
          </div>
        </div>

        <!-- 预估每小时产量 / 产能 -->
        <div class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
            <span style="display: inline-flex; align-items: center; gap: 7px; font-weight: 600; font-size: 14.5px;">
              <Zap :size="16" style="color: var(--wb-gold);" />
              预估每小时产能
            </span>
            <span class="wb-pill-stat" style="font-size: 11px; padding: 2px 8px;">
              档位：{{ workGear === 'brutal' ? '残酷 1.5×' : workGear === 'hard' ? '卖力 1.25×' : '正常 1.0×' }}
            </span>
          </div>
          <div
            v-if="!result.productionEstimates || result.productionEstimates.length === 0"
            class="wb-muted"
            style="padding: 18px 0; font-size: 12.5px;"
          >
            当前据点未检测到矿场、采油机、农田、牧场或流水线设施（可能为纯配种或传送中转基地）。
          </div>
          <div v-else style="display: flex; flex-direction: column; gap: 8px; flex: 1;">
            <div
              v-for="est in result.productionEstimates"
              :key="est.key"
              style="padding: 8px 10px; border-radius: 9px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); display: flex; justify-content: space-between; align-items: center; gap: 10px;"
            >
              <div style="min-width: 0; flex: 1;">
                <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                  <img :src="getWorkIcon(est.workType)" alt="" style="width: 14px; height: 14px;" />
                  <strong style="font-size: 13px;">{{ est.labelZh }}</strong>
                  <span class="wb-muted" style="font-size: 11px;">×{{ est.facilityCount }}</span>
                  <n-tag
                    size="tiny"
                    :bordered="false"
                    :type="est.status === 'optimal' ? 'success' : est.status === 'limited' ? 'warning' : 'error'"
                  >
                    {{ est.status === 'optimal' ? '满速' : est.status === 'limited' ? '受限' : '停摆' }}
                  </n-tag>
                </div>
                <div class="wb-muted" style="font-size: 11.5px; margin-top: 2px;">{{ est.noteZh }}</div>
              </div>
              <div style="text-align: right; flex-shrink: 0;">
                <b
                  class="tabular-nums"
                  style="font-size: 17px;"
                  :style="{ color: est.status === 'stalled' ? 'var(--wb-danger)' : est.status === 'limited' ? 'var(--wb-gold)' : 'var(--wb-accent)' }"
                >
                  ~{{ est.estimatedPerHour }}
                </b>
                <div class="wb-muted" style="font-size: 11px;">{{ est.unitZh }}</div>
              </div>
            </div>
          </div>
          <div class="wb-muted" style="font-size: 11px; opacity: 0.82;">
            口径：按实建建筑、在岗有效工种（含满星+1与技能书）、词条工速、昼夜出勤及监控台档位估算，不含研究所加成与寻路卡顿。
          </div>
        </div>
      </div>

      <!-- 当前在岗打工帕鲁名单（支持夜班/白班筛选、工种筛选与摸鱼排查排序） -->
      <div class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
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

      <n-alert
        v-for="(al, idx) in result.alerts"
        :key="idx"
        :type="al.severity === 'error' ? 'error' : al.severity === 'warn' ? 'warning' : 'info'"
        :bordered="false"
      >
        <strong>{{ al.title }}：</strong>{{ al.detail }}
      </n-alert>

      <n-card :title="isZh ? `工种供需诊断与替补建议（健康度 ${result.healthScore} 分）` : `Workforce Demand Audit (${result.healthScore}/100)`" size="small" class="wb-card" :bordered="false">
        <div style="display: flex; flex-direction: column; gap: 12px;">
          <div
            v-for="gap in result.workBreakdown"
            :key="gap.workType"
            style="padding: 12px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);"
          >
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; flex-wrap: wrap; gap: 8px;">
              <span style="display: inline-flex; align-items: center; gap: 6px;">
                <img :src="WORK_META[gap.workType].icon" alt="" style="width: 18px; height: 18px; object-fit: contain;" />
                <b>{{ getWorkLabel(gap.workType, lang) }}</b>
                <span class="wb-muted">
                  （{{ isZh ? `设施需求 Lv.${gap.requiredMinLevel} / 当前最高 Lv.${gap.currentMaxLevel}` : `Req Lv.${gap.requiredMinLevel} / Max Lv.${gap.currentMaxLevel}` }}）
                </span>
              </span>
              <n-tag
                size="tiny"
                :type="gap.status === 'ok' ? 'success' : gap.status === 'missing' ? 'error' : 'warning'"
              >
                {{
                  gap.status === 'ok'
                    ? (isZh ? '正常' : 'OK')
                    : gap.status === 'missing'
                      ? (isZh ? '红灯：无人负责' : 'Missing')
                      : gap.status === 'night_halt'
                        ? (isZh ? '黄灯：夜间停工' : 'Night Halt')
                        : (isZh ? '黄灯：等级偏低' : 'Understaffed')
                }}
              </n-tag>
            </div>

            <n-progress
              type="line"
              :percentage="Math.min(100, Math.round(gap.nightCoverageRatio * 100))"
              :status="gap.nightCoverageRatio >= 0.5 ? 'success' : 'warning'"
              style="margin-bottom: 8px;"
            >
              <span class="wb-muted">{{ isZh ? '夜班覆盖' : 'Night' }} {{ Math.round(gap.nightCoverageRatio * 100) }}%</span>
            </n-progress>

            <div v-if="gap.topIdleCandidates.length > 0 && gap.status !== 'ok'">
              <div class="wb-muted" style="margin-bottom: 6px;">
                {{
                  findDaytimeWorkerToReplace(gap.workType) && gap.status === 'night_halt'
                    ? (isZh ? `建议从箱内调出以下闲置帕鲁，替换当前会睡觉的【${findDaytimeWorkerToReplace(gap.workType)}】：` : `Replace sleeping [${findDaytimeWorkerToReplace(gap.workType)}] with:`)
                    : (isZh ? '仓库闲置高阶候选（标明了所在页格，可直接去基地替换）：' : 'Top idle candidates from box:')
                }}
              </div>
              <div style="display: flex; flex-wrap: wrap; gap: 8px;">
                <div
                  v-for="cand in gap.topIdleCandidates"
                  :key="cand.pal.instanceId"
                  style="padding: 8px 10px; border-radius: 8px; background: rgba(14, 24, 27, 0.76); border: 1px solid var(--wb-border); display: flex; align-items: center; gap: 10px; cursor: pointer;"
                  @click="emit('locate-pal', cand.pal)"
                >
                  <PalAvatar
                    :species="speciesMap.get(cand.pal.speciesId)"
                    :species-id="cand.pal.speciesId"
                    :size="36"
                  />
                  <div>
                    <div style="font-size: 13px; font-weight: 600; margin-bottom: 3px;">
                      {{ formatSpeciesDisplayName(cand.pal.speciesId, speciesMap, lang) }}
                      <span class="wb-muted" style="font-weight: 400; font-size: 11.5px;">
                        · {{ formatPalContainerLabel(cand.pal.location, lang) }} ({{ cand.reason }})
                      </span>
                    </div>
                    <n-space size="small">
                      <PassiveBadge v-for="pid in cand.pal.passiveIds" :key="pid" :skill-id="pid" :skill-map="passiveMap" :lang="lang" />
                    </n-space>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </n-card>
    </template>
  </div>
</template>
