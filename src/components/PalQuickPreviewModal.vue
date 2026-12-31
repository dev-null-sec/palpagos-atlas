<script lang="ts">
import type { HabitatDataset } from '@/components/PalHabitatMap.vue';

let cachedHabitatsPromise: Promise<HabitatDataset | null> | null = null;
function loadHabitatsCached(): Promise<HabitatDataset | null> {
  if (!cachedHabitatsPromise) {
    const p = fetch('./data/game/habitats.json')
      .then((r) => (r.ok ? (r.json() as Promise<HabitatDataset>) : null))
      .catch(() => null)
      .then((data) => {
        // 请求失败或返回空时不永久缓存 null，允许下次打开弹窗自动重试
        if (!data && cachedHabitatsPromise === p) {
          cachedHabitatsPromise = null;
        }
        return data;
      });
    cachedHabitatsPromise = p;
  }
  return cachedHabitatsPromise;
}
</script>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NEmpty, NModal, NTag } from 'naive-ui';
import {
  ArrowLeft,
  BookOpen,
  Compass,
  ExternalLink,
  GitFork,
  Image as ImageIcon,
  LocateFixed,
} from 'lucide-vue-next';
import type { GameDataBundle, PalSpecies, WorkSuitabilityType } from '@/contracts/game-data';
import type { ParsedPalInstance, ParsedSaveContract } from '@/contracts/save-schema';
import {
  getCachedEncyclopediaExtra,
  loadEncyclopediaExtra,
  type EncyclopediaExtraBundle,
  type ItemCodexEntry,
  type PalExtraInfo,
} from '@/contracts/encyclopedia';
import { getLocalWorldPals } from '@/services/save-scoping';
import { buildSpeciesLookup } from '@/workers/base-audit.core';
import { formatPalContainerLabel, stripUeRichText } from '@/utils/display-names';
import { getWorkIcon, getWorkLabel } from '@/utils/work-icons';
import { getPalWorkBookBonusTotal, getPalWorkSpeedBonusPct, isPalNocturnalWorker } from '@/utils/pal-work-metrics';
import { evaluateCatchStatus, evaluateUnlockStatus } from '@/utils/level-progression';
import PalAvatar from '@/components/PalAvatar.vue';
import PalElementIcons from '@/components/PalElementIcons.vue';
import PassiveBadge from '@/components/PassiveBadge.vue';
import PalHabitatMap, { type SpeciesHabitatRecord } from '@/components/PalHabitatMap.vue';

const props = defineProps<{
  show: boolean;
  speciesId: string | null;
  save: ParsedSaveContract;
  gameData: GameDataBundle;
  playerLevel?: number;
  lang: 'zh' | 'en';
  canStepBack?: boolean;
  backLabel?: string;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'step-back'): void;
  (e: 'open-item', itemId: string): void;
  (e: 'breed-target', speciesId: string): void;
  (e: 'breed-lookup', speciesId: string): void;
  (e: 'locate-boss', speciesId: string): void;
  (e: 'locate-pal', pal: ParsedPalInstance): void;
  (e: 'export-pal-card', pal: ParsedPalInstance): void;
  (e: 'open-full-codex', speciesId: string): void;
}>();

const isZh = computed(() => props.lang === 'zh');
const speciesMap = computed(() => buildSpeciesLookup(props.gameData.species));
const passiveMap = computed(() => new Map(props.gameData.passives.map((p) => [p.id, p])));

const extraData = ref<EncyclopediaExtraBundle | null>(getCachedEncyclopediaExtra());
const habitatDataset = ref<HabitatDataset | null>(null);
const habitatLoading = ref(false);
const showSpecialDrops = ref(false);

const cachedSpeciesId = ref<string | null>(props.speciesId);
watch(
  () => props.speciesId,
  (next) => {
    if (next) cachedSpeciesId.value = next;
  }
);

const species = computed<PalSpecies | null>(() => {
  const id = props.speciesId ?? cachedSpeciesId.value;
  if (!id) return null;
  return speciesMap.value.get(id) ?? null;
});

const extraItemMap = computed(() => {
  const m = new Map<string, ItemCodexEntry>();
  for (const it of extraData.value?.items ?? []) {
    m.set(it.id, it);
    m.set(it.id.toLowerCase(), it);
  }
  return m;
});

const palExtraLowerMap = computed(() => {
  const m = new Map<string, PalExtraInfo>();
  for (const [k, v] of Object.entries(extraData.value?.palExtra ?? {})) {
    m.set(k.toLowerCase(), v);
  }
  return m;
});

const palExtra = computed<PalExtraInfo | null>(() => {
  const sp = species.value;
  if (!sp || !extraData.value) return null;
  return extraData.value.palExtra[sp.id] ?? palExtraLowerMap.value.get(sp.id.toLowerCase()) ?? null;
});

const habitatRecord = computed<SpeciesHabitatRecord | null>(() => {
  const sp = species.value;
  const ds = habitatDataset.value;
  if (!sp || !ds) return null;
  if (ds.species[sp.id]) return ds.species[sp.id];
  const low = sp.id.toLowerCase();
  const hitKey = Object.keys(ds.species).find((k) => k.toLowerCase() === low);
  return hitKey ? ds.species[hitKey] : null;
});

const hasFieldBoss = computed(() => {
  const sp = species.value;
  if (!sp) return false;
  const low = sp.id.toLowerCase();
  return props.gameData.markers.some(
    (m) => m.type === 'field_boss' && m.speciesId?.toLowerCase() === low
  );
});

const fastTravelMarkers = computed(() =>
  props.gameData.markers.filter((m) => m.type === 'fast_travel')
);

const effectiveLevel = computed(
  () => props.playerLevel ?? props.save.players[0]?.level ?? props.save.worldMeta.hostPlayerLevel ?? 1
);

const catchStatus = computed(() =>
  species.value ? evaluateCatchStatus(species.value, effectiveLevel.value) : null
);

const saddleUnlockStatus = computed(() =>
  species.value?.saddleTechLevel
    ? evaluateUnlockStatus(
        species.value.saddleTechLevel,
        effectiveLevel.value,
        Boolean(species.value.saddleIsAncient)
      )
    : null
);

const workEntries = computed(() => {
  const sp = species.value;
  if (!sp) return [];
  return Object.entries(sp.workSuitability)
    .filter(([, lv]) => (lv ?? 0) > 0)
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
    .map(([work, lv]) => ({ work: work as WorkSuitabilityType, lv: lv ?? 1 }));
});

const ownedInstances = computed(() => {
  const sp = species.value;
  if (!sp) return [];
  const low = sp.id.toLowerCase();
  return getLocalWorldPals(props.save.pals)
    .filter((p) => p.speciesId.toLowerCase() === low)
    .sort(
      (a, b) =>
        b.condensationStar - a.condensationStar ||
        b.ivs.hp + Math.max(b.ivs.shot, b.ivs.melee) + b.ivs.defense - (a.ivs.hp + Math.max(a.ivs.shot, a.ivs.melee) + a.ivs.defense) ||
        b.level - a.level
    );
});

const globalOnlyCount = computed(() => {
  const sp = species.value;
  if (!sp) return 0;
  const low = sp.id.toLowerCase();
  return props.save.pals.filter((p) => p.location.kind === 'global_storage' && p.speciesId.toLowerCase() === low).length;
});

watch(
  [() => props.show, () => props.speciesId],
  async ([open]) => {
    if (!open) return;
    showSpecialDrops.value = false;
    const needExtra = !extraData.value;
    const needHabitats = !habitatDataset.value;
    if (needHabitats) habitatLoading.value = true;
    try {
      const [ex, hab] = await Promise.all([
        needExtra ? loadEncyclopediaExtra() : Promise.resolve(extraData.value),
        needHabitats ? loadHabitatsCached() : Promise.resolve(habitatDataset.value),
      ]);
      if (needExtra && ex) extraData.value = ex;
      if (needHabitats && hab) habitatDataset.value = hab;
    } finally {
      if (needHabitats) habitatLoading.value = false;
    }
  },
  { immediate: true }
);

function clampStar(n: number | undefined): number {
  return Math.max(0, Math.min(4, Math.floor(n ?? 0)));
}

function formatDropQty(minQty: number, maxQty: number): string {
  return minQty === maxQty ? `×${minQty}` : `${minQty}–${maxQty}`;
}

function formatDropCond(cond?: string): string {
  if (cond === 'awakening') return isZh.value ? '觉醒/头目' : 'Awakening';
  if (cond === 'world_tree_70') return isZh.value ? '世界树 Lv.70+' : 'World Tree 70+';
  return isZh.value ? '头目额外' : 'Alpha';
}

function formatLoc(pal: ParsedPalInstance): string {
  return formatPalContainerLabel(pal.location, props.lang);
}
</script>

<template>
  <n-modal
    v-if="show"
    :show="show"
    preset="card"
    transform-origin="center"
    :bordered="false"
    style="width: min(760px, 95vw); background: var(--wb-surface); border: 1px solid var(--wb-border-strong);"
    @update:show="(v) => { if (!v) emit('close'); }"
  >
    <template #header>
      <div v-if="species" style="display: flex; align-items: center; gap: 10px; flex-wrap: wrap;">
        <n-button
          v-if="canStepBack"
          size="tiny"
          secondary
          @click="emit('step-back')"
        >
          <template #icon><ArrowLeft :size="12" /></template>
          {{ backLabel || (isZh ? '返回上一项' : 'Back') }}
        </n-button>
        <PalAvatar :species="species" :species-id="species.id" :size="36" :lang="lang" />
        <div style="min-width: 0;">
          <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
            <PalElementIcons :elements="species.elements" :size="14" :lang="lang" />
            <span
              v-if="species.elements.length === 0"
              class="wb-pill-stat"
              style="padding: 1px 6px; font-size: 11px;"
            >
              {{ isZh ? '无元素' : 'Typeless' }}
            </span>
            <strong style="font-size: 16px; color: var(--wb-text-strong);">
              {{ isZh ? species.nameZh : species.nameEn }}
            </strong>
            <span class="wb-muted tabular-nums" style="font-size: 12px;">#{{ species.zukanIndex }}</span>
            <n-tag v-if="species.isNocturnal" size="tiny" type="info" :bordered="false">
              {{ isZh ? '🌙 原生夜行' : '🌙 Nocturnal' }}
            </n-tag>
          </div>
          <div class="wb-muted" style="font-size: 11.5px;">
            <template v-if="isZh">{{ species.nameEn }} · </template>
            {{ isZh ? `配种值 ${species.combiRank}` : `Breeding Power ${species.combiRank}` }} ·
            {{ isZh ? `食量 ${species.foodAmount}` : `Food ${species.foodAmount}` }}
          </div>
        </div>
      </div>
      <div v-else style="display: flex; align-items: center; gap: 8px;">
        <n-button v-if="canStepBack" size="tiny" secondary @click="emit('step-back')">
          <template #icon><ArrowLeft :size="12" /></template>
          {{ backLabel || (isZh ? '返回上一项' : 'Back') }}
        </n-button>
        <strong style="font-size: 15px; color: var(--wb-text-strong);">{{ isZh ? '帕鲁快速预览' : 'Pal Quick Preview' }}</strong>
      </div>
    </template>

    <div
      v-if="species"
      style="display: flex; flex-direction: column; gap: 12px; max-height: 74vh; overflow-y: auto; padding-right: 2px;"
    >
      <!-- 1. 基础面板与工作适应性 -->
      <div
        style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; padding: 10px 12px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);"
      >
        <div style="display: flex; flex-direction: column; gap: 6px;">
          <span class="wb-muted" style="font-size: 11.5px; font-weight: 600;">
            {{ isZh ? '种族面板与机动' : 'Base Stats & Mobility' }}
          </span>
          <div class="tabular-nums" style="display: flex; gap: 12px; flex-wrap: wrap; font-size: 12.5px; color: var(--wb-text);">
            <span>HP <b>{{ species.baseHp ?? '-' }}</b></span>
            <span>{{ isZh ? '攻' : 'ATK' }} <b>{{ species.baseAttack ?? '-' }}</b></span>
            <span>{{ isZh ? '防' : 'DEF' }} <b>{{ species.baseDefense ?? '-' }}</b></span>
            <span v-if="palExtra?.swimDashSpeed">
              {{ isZh ? '水冲' : 'Swim' }} <b style="color: var(--wb-sky-soft);">{{ palExtra.swimDashSpeed }}</b><span v-if="palExtra.isWaterMount" style="color: var(--wb-emerald-soft); font-size: 11px;"> ({{ isZh ? '不耗耐' : '∞ sta' }})</span>
            </span>
            <span v-if="palExtra?.isRideable && palExtra?.rideSprintSpeed">
              {{ palExtra.isWaterMount ? (isZh ? '陆冲' : 'Land') : (isZh ? '冲刺' : 'Sprint') }} <b style="color: var(--wb-accent-soft);">{{ palExtra.rideSprintSpeed }}</b>
            </span>
            <span v-else-if="!palExtra?.swimDashSpeed && palExtra?.runSpeed">
              {{ isZh ? '跑速' : 'Run' }} <b style="color: var(--wb-sky-soft);">{{ palExtra.runSpeed }}</b>
            </span>
            <span v-if="palExtra?.stamina && !palExtra?.isWaterMount">
              {{ isZh ? '耐力' : 'Stamina' }} <b style="color: var(--wb-emerald-soft);">{{ palExtra.stamina }}</b>
            </span>
          </div>
        </div>

        <div style="display: flex; flex-direction: column; gap: 6px;">
          <span class="wb-muted" style="font-size: 11.5px; font-weight: 600;">
            {{ isZh ? '工作适应性' : 'Work Suitability' }}
          </span>
          <div style="display: flex; gap: 6px; flex-wrap: wrap;">
            <span
              v-for="w in workEntries"
              :key="w.work"
              class="wb-pill-stat"
              style="display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px;"
            >
              <img :src="getWorkIcon(w.work)" alt="" style="width: 15px; height: 15px; object-fit: contain;" />
              <span>{{ getWorkLabel(w.work, lang) }}</span>
              <b class="tabular-nums" style="color: var(--wb-accent-soft);">Lv.{{ w.lv }}</b>
            </span>
          </div>
        </div>
      </div>

      <!-- 1.5 1.1 实机野生等级、捕获难度、推荐帕鲁球与鞍具科技解锁 -->
      <div
        v-if="catchStatus"
        class="wb-level-strip"
      >
        <div class="wb-level-strip-item">
          <span
            class="wb-lv-pill tabular-nums"
            :style="{ color: catchStatus.color, background: catchStatus.bg, borderColor: catchStatus.border }"
          >
            {{ isZh ? catchStatus.badgeZh : catchStatus.badgeEn }}
          </span>
          <span class="tabular-nums" style="font-size: 12px; color: var(--wb-text);">
            {{ isZh ? catchStatus.rangeTextZh : catchStatus.rangeTextEn }}
          </span>
        </div>
        <div class="wb-level-strip-meta">
          <span
            v-if="catchStatus.recommendedSphere"
            class="wb-sphere-chip tabular-nums"
            :title="
              isZh
                ? `推荐至少携带 ${catchStatus.recommendedSphere.nameZh}（科技 Lv.${catchStatus.recommendedSphere.unlockLevel} 解锁）`
                : `Recommended: ${catchStatus.recommendedSphere.nameEn} (Tech Lv.${catchStatus.recommendedSphere.unlockLevel})`
            "
          >
            <img :src="catchStatus.recommendedSphere.iconPath" alt="" style="width: 15px; height: 15px; object-fit: contain;" />
            <span>{{ isZh ? catchStatus.recommendedSphere.nameZh : catchStatus.recommendedSphere.nameEn }}</span>
          </span>
          <span
            v-if="saddleUnlockStatus"
            class="wb-lv-pill tabular-nums"
            :style="
              saddleUnlockStatus.unlocked
                ? { color: 'var(--wb-emerald-soft)', background: 'var(--wb-emerald-bg)', borderColor: 'var(--wb-emerald-border)' }
                : { color: 'var(--wb-gold-soft)', background: 'var(--wb-gold-bg)', borderColor: 'var(--wb-gold-border)' }
            "
          >
            {{ isZh ? `鞍具/装备 · ${saddleUnlockStatus.labelZh}` : `Gear · ${saddleUnlockStatus.labelEn}` }}
          </span>
        </div>
      </div>

      <!-- 2. 伙伴技能 -->
      <div
        v-if="species.partnerSkillNameZh || species.partnerSkillDescZh"
        style="padding: 10px 12px; border-radius: var(--wb-r-lg); background: var(--wb-gold-bg); border: 1px solid var(--wb-gold-border);"
      >
        <div style="font-size: 12.5px; font-weight: 600; color: var(--wb-gold-soft); margin-bottom: 4px;">
          {{ isZh ? '伙伴技能' : 'Partner Skill' }} ·
          {{ isZh ? species.partnerSkillNameZh : (species.partnerSkillNameEn || species.partnerSkillNameZh) }}
        </div>
        <div class="wb-muted" style="font-size: 12px; line-height: 1.55;">
          {{ stripUeRichText(isZh ? species.partnerSkillDescZh : (species.partnerSkillDescEn || species.partnerSkillDescZh)) }}
        </div>
      </div>

      <!-- 3. 掉落 / 解体 / 牧场（带实机雪碧图，点击原地切换至物品快查） -->
      <div
        v-if="palExtra && ((palExtra.drops?.length ?? 0) > 0 || (palExtra.ranchDrops?.length ?? 0) > 0 || (palExtra.specialDrops?.length ?? 0) > 0)"
        style="padding: 10px 12px; border-radius: var(--wb-r-lg); background: var(--wb-surface-2); border: 1px solid var(--wb-border); display: flex; flex-direction: column; gap: 8px;"
      >
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
          <strong style="font-size: 12.5px; color: var(--wb-text);">
            {{ isZh ? '击杀 / 解体掉落与牧场产出' : 'Drops, Butcher Yields & Ranch' }}
          </strong>
          <span class="wb-muted" style="font-size: 11px;">
            {{ isZh ? '点击物品原地查看配方与库存' : 'Click item to inspect in place' }}
          </span>
        </div>

        <div v-if="(palExtra.drops?.length ?? 0) > 0" style="display: flex; flex-wrap: wrap; gap: 6px;">
          <button
            v-for="(d, idx) in palExtra.drops"
            :key="`${d.itemId}-${idx}`"
            type="button"
            class="wb-mat-chip"
            @click="emit('open-item', d.itemId)"
          >
            <img
              v-if="extraItemMap.get(d.itemId)?.iconPath"
              :src="extraItemMap.get(d.itemId)!.iconPath"
              alt=""
              style="width: 16px; height: 16px; object-fit: contain; flex-shrink: 0;"
            />
            <span>{{ extraItemMap.get(d.itemId) ? (isZh ? extraItemMap.get(d.itemId)!.nameZh : extraItemMap.get(d.itemId)!.nameEn) : d.itemId }}</span>
            <b class="tabular-nums" :style="{ color: d.rate >= 100 ? 'var(--wb-emerald)' : 'var(--wb-gold-soft)' }">
              {{ formatDropQty(d.minQty, d.maxQty) }} · {{ d.rate }}%
            </b>
          </button>
        </div>

        <div
          v-if="palExtra.ranchDrops && palExtra.ranchDrops.length > 0"
          style="display: flex; align-items: center; flex-wrap: wrap; gap: 6px; padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.06);"
        >
          <span class="wb-item-micro-tag is-ranch" style="font-size: 11px; padding: 2px 7px;">
            {{ isZh ? '家畜牧场产出' : 'Ranch Output' }}
          </span>
          <button
            v-for="rid in palExtra.ranchDrops"
            :key="rid"
            type="button"
            class="wb-mat-chip"
            @click="emit('open-item', rid)"
          >
            <img
              v-if="extraItemMap.get(rid)?.iconPath"
              :src="extraItemMap.get(rid)!.iconPath"
              alt=""
              style="width: 16px; height: 16px; object-fit: contain; flex-shrink: 0;"
            />
            <span>{{ extraItemMap.get(rid) ? (isZh ? extraItemMap.get(rid)!.nameZh : extraItemMap.get(rid)!.nameEn) : rid }}</span>
          </button>
        </div>

        <div
          v-if="palExtra.specialDrops && palExtra.specialDrops.length > 0"
          style="padding-top: 6px; border-top: 1px solid rgba(255,255,255,0.06);"
        >
          <div style="display: flex; align-items: center; justify-content: space-between;">
            <span class="wb-muted" style="font-size: 11.5px;">
              {{ isZh ? `头目 / 觉醒 / 世界树 Lv.70+ 追加掉落（${palExtra.specialDrops.length} 项）` : `Alpha / Awakening / Tree 70+ Extra Drops (${palExtra.specialDrops.length})` }}
            </span>
            <n-button size="tiny" quaternary type="info" @click="showSpecialDrops = !showSpecialDrops">
              {{ showSpecialDrops ? (isZh ? '收起' : 'Hide') : (isZh ? '展开' : 'Show') }}
            </n-button>
          </div>
          <div v-if="showSpecialDrops" style="display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px;">
            <button
              v-for="(d, sIdx) in palExtra.specialDrops"
              :key="`sp-${d.itemId}-${sIdx}`"
              type="button"
              class="wb-mat-chip"
              @click="emit('open-item', d.itemId)"
            >
              <img
                v-if="extraItemMap.get(d.itemId)?.iconPath"
                :src="extraItemMap.get(d.itemId)!.iconPath"
                alt=""
                style="width: 16px; height: 16px; object-fit: contain; flex-shrink: 0;"
              />
              <span class="wb-muted" style="font-size: 10.5px;">[{{ formatDropCond(d.condition) }}]</span>
              <span>{{ extraItemMap.get(d.itemId) ? (isZh ? extraItemMap.get(d.itemId)!.nameZh : extraItemMap.get(d.itemId)!.nameEn) : d.itemId }}</span>
              <b class="tabular-nums" style="color: var(--wb-gold-soft);">{{ formatDropQty(d.minQty, d.maxQty) }} · {{ d.rate }}%</b>
            </button>
          </div>
        </div>
      </div>

      <!-- 4. 8K 精准栖息地分布地图 -->
      <PalHabitatMap
        :species-id="species.id"
        :species-name="isZh ? species.nameZh : species.nameEn"
        :species-icon="species.iconPath"
        :habitat="habitatRecord"
        :loading="habitatLoading"
        :has-field-boss="hasFieldBoss"
        :fast-travel-markers="fastTravelMarkers"
        :acquisition-kind="species.acquisitionKind"
        :acquisition-summary-zh="species.acquisitionSummaryZh"
        :acquisition-summary-en="species.acquisitionSummaryEn"
        :player-level="effectiveLevel"
        :lang="lang"
        @locate-boss="emit('locate-boss', species.id)"
        @breed-lookup="emit('breed-lookup', species.id)"
      />

      <!-- 5. 当前存档持宠一览 -->
      <div
        style="padding: 10px 12px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);"
      >
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
          <strong style="font-size: 12.5px; color: var(--wb-text);">
            {{ isZh ? `当前存档已有（${ownedInstances.length} 只）` : `Owned in Current Save (${ownedInstances.length})` }}
          </strong>
          <span v-if="ownedInstances.length > 6" class="wb-muted" style="font-size: 11px;">
            {{ isZh ? '仅展示综合最高的 6 只' : 'Showing top 6' }}
          </span>
        </div>

        <div v-if="ownedInstances.length === 0" class="wb-muted" style="font-size: 12px;">
          {{ isZh ? '当前存档仓库暂未拥有该物种。' : 'Not yet owned in this save.' }}
          <span v-if="globalOnlyCount > 0" style="color: var(--wb-sky-soft);">
            {{ isZh ? `（跨世界全局箱另存有 ${globalOnlyCount} 只未取出）` : ` (${globalOnlyCount} stored un-withdrawn in Global Box)` }}
          </span>
        </div>
        <div v-else style="display: flex; flex-direction: column; gap: 6px;">
          <div
            v-for="pal in ownedInstances.slice(0, 6)"
            :key="pal.instanceId"
            style="display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 7px 9px; border-radius: var(--wb-r-md); background: var(--wb-surface); border: 1px solid var(--wb-border);"
          >
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <span class="tabular-nums" style="font-size: 12px; color: var(--wb-text-strong); font-weight: 600;">
                {{ pal.gender === 'Male' ? '♂' : pal.gender === 'Female' ? '♀' : '' }} Lv.{{ pal.level }}
              </span>
              <n-tag v-if="pal.isBoss" size="tiny" type="error" :bordered="false">{{ isZh ? 'α头目' : 'α' }}</n-tag>
              <span style="font-size: 11px; color: var(--wb-gold);">
                {{ '★'.repeat(clampStar(pal.condensationStar)) }}{{ '☆'.repeat(4 - clampStar(pal.condensationStar)) }}
              </span>
              <span
                v-if="getPalWorkBookBonusTotal(pal) > 0"
                class="tabular-nums"
                style="font-size: 10.5px; color: var(--wb-gold-soft); font-weight: 600;"
              >
                {{ isZh ? `技能书+${getPalWorkBookBonusTotal(pal)}` : `Book +${getPalWorkBookBonusTotal(pal)}` }}
              </span>
              <span
                v-if="species && isPalNocturnalWorker(pal, species, passiveMap)"
                style="font-size: 10.5px; color: var(--wb-violet-soft);"
              >
                {{ isZh ? '夜行' : 'Noct' }}
              </span>
              <span
                v-if="getPalWorkSpeedBonusPct(pal, passiveMap) !== 0"
                class="tabular-nums"
                :style="{
                  fontSize: '10.5px',
                  fontWeight: 600,
                  color: getPalWorkSpeedBonusPct(pal, passiveMap) > 0 ? 'var(--wb-emerald-soft)' : 'var(--wb-danger)',
                }"
              >
                {{
                  getPalWorkSpeedBonusPct(pal, passiveMap) > 0
                    ? (isZh ? `工速+${getPalWorkSpeedBonusPct(pal, passiveMap)}%` : `Work +${getPalWorkSpeedBonusPct(pal, passiveMap)}%`)
                    : (isZh ? `工速${getPalWorkSpeedBonusPct(pal, passiveMap)}%` : `Work ${getPalWorkSpeedBonusPct(pal, passiveMap)}%`)
                }}
              </span>
              <span class="wb-muted tabular-nums" style="font-size: 11px;">
                IV {{ pal.ivs.hp }}/{{ Math.max(pal.ivs.shot, pal.ivs.melee) }}/{{ pal.ivs.defense }}
              </span>
              <span class="wb-muted" style="font-size: 11px;">{{ formatLoc(pal) }}</span>
              <div style="display: flex; gap: 4px; flex-wrap: wrap;">
                <PassiveBadge
                  v-for="pid in pal.passiveIds"
                  :key="pid"
                  :skill-id="pid"
                  :skill-map="passiveMap"
                  :lang="lang"
                />
              </div>
            </div>
            <div style="display: flex; gap: 4px;">
              <n-button size="tiny" quaternary @click="emit('export-pal-card', pal)">
                <template #icon><ImageIcon :size="11" /></template>
                {{ isZh ? '晒卡' : 'Card' }}
              </n-button>
              <n-button size="tiny" secondary type="info" @click="emit('locate-pal', pal)">
                <template #icon><LocateFixed :size="11" /></template>
                {{ isZh ? '帕鲁箱定位' : 'Locate' }}
              </n-button>
            </div>
          </div>
        </div>
      </div>

      <!-- 6. 底部快捷动作栏 -->
      <div
        style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; padding-top: 8px; border-top: 1px solid var(--wb-border);"
      >
        <div style="display: flex; gap: 6px; flex-wrap: wrap;">
          <n-button size="small" type="primary" secondary @click="emit('breed-target', species.id)">
            <template #icon><GitFork :size="13" /></template>
            {{ isZh ? '按此配种' : 'Breed Target' }}
          </n-button>
          <n-button size="small" secondary @click="emit('breed-lookup', species.id)">
            <template #icon><BookOpen :size="13" /></template>
            {{ isZh ? '正反查公式' : 'Formulas' }}
          </n-button>
          <n-button v-if="hasFieldBoss" size="small" secondary type="info" @click="emit('locate-boss', species.id)">
            <template #icon><Compass :size="13" /></template>
            {{ isZh ? '定位头目地图' : 'Boss Map' }}
          </n-button>
        </div>

        <n-button size="small" quaternary @click="emit('open-full-codex', species.id)">
          <template #icon><ExternalLink :size="12" /></template>
          {{ isZh ? '在完整图鉴打开' : 'Open in Codex' }}
        </n-button>
      </div>
    </div>
    <div v-else style="padding: 24px 12px;">
      <n-empty
        :description="
          isZh
            ? `未在 1.1 原版图鉴中找到物种「${speciesId ?? cachedSpeciesId ?? '?'}」（可能为 Mod 自定义物种或数据正在加载）。`
            : `Species '${speciesId ?? cachedSpeciesId ?? '?'}' not found in vanilla 1.1 Paldeck (may be a custom Mod Pal or still loading).`
        "
      >
        <template #extra>
          <n-button size="small" secondary @click="emit('close')">
            {{ isZh ? '关闭预览' : 'Close' }}
          </n-button>
        </template>
      </n-empty>
    </div>
  </n-modal>
</template>
