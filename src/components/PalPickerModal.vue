<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NInput, NModal, NPagination, NSelect, NSwitch, NTag } from 'naive-ui';
import { ArrowUpDown, RotateCcw, Search, X } from 'lucide-vue-next';
import type { PalElementType, PalSpecies, WorkSuitabilityType } from '@/contracts/game-data';
import { ELEMENT_META, WORK_META } from '@/utils/work-icons';
import { parseZukanSortKey } from '@/utils/breeding-lookup';
import { useToast } from '@/utils/toast';
import { matchesLocalizedSearch } from '@/utils/search-match';
import PalAvatar from '@/components/PalAvatar.vue';
import PalElementIcons from '@/components/PalElementIcons.vue';

export type PalPickerSortKey =
  | 'dex_asc'
  | 'dex_desc'
  | 'owned_desc'
  | 'rank_asc'
  | 'rank_desc'
  | 'work_desc'
  | 'rarity_desc';

const props = withDefaults(
  defineProps<{
    show: boolean;
    speciesList: PalSpecies[];
    selectedId: string;
    ownedCounts: Record<string, number>;
    lang: 'zh' | 'en';
    title?: string;
    allowClear?: boolean;
    defaultSort?: PalPickerSortKey;
  }>(),
  {
    title: '',
    allowClear: false,
    defaultSort: 'dex_asc',
  }
);

const emit = defineEmits<{
  (e: 'update:show', v: boolean): void;
  (e: 'select', speciesId: string): void;
  (e: 'clear'): void;
}>();

const toast = useToast();
const keyword = ref('');
const elementFilters = ref<PalElementType[]>([]);
const workFilters = ref<WorkSuitabilityType[]>([]);
const ownedOnly = ref(false);
const regularOnly = ref(false);
const sortBy = ref<PalPickerSortKey>(props.defaultSort);
const page = ref(1);
const pageSize = 32;

function toggleElement(el: PalElementType) {
  if (elementFilters.value.includes(el)) {
    elementFilters.value = elementFilters.value.filter((x) => x !== el);
  } else {
    if (elementFilters.value.length >= 2) {
      toast.info(props.lang === 'zh' ? '帕鲁最多具备 2 种属性，请先取消一项' : 'Pals have at most 2 elements—deselect one first');
      return;
    }
    elementFilters.value = [...elementFilters.value, el];
  }
}

function toggleWork(wk: WorkSuitabilityType) {
  if (workFilters.value.includes(wk)) {
    workFilters.value = workFilters.value.filter((x) => x !== wk);
  } else {
    workFilters.value = [...workFilters.value, wk];
  }
}

const elementEntries = Object.entries(ELEMENT_META) as Array<
  [PalElementType, (typeof ELEMENT_META)[PalElementType]]
>;
const workEntries = (
  Object.entries(WORK_META) as Array<[WorkSuitabilityType, (typeof WORK_META)[WorkSuitabilityType]]>
).filter(([k]) => k !== 'OilExtraction');

const isZh = computed(() => props.lang === 'zh');
const resolvedTitle = computed(() => props.title || (isZh.value ? '选择帕鲁' : 'Select Pal'));

const sortOptions = computed(() => [
  { label: isZh.value ? '图鉴编号（升序）' : 'Paldeck # (Asc)', value: 'dex_asc' },
  { label: isZh.value ? '图鉴编号（降序）' : 'Paldeck # (Desc)', value: 'dex_desc' },
  { label: isZh.value ? '仓库已有最多优先' : 'Most Owned First', value: 'owned_desc' },
  { label: isZh.value ? '配种值升序（高阶强宠在前）' : 'Breeding Power (High First)', value: 'rank_asc' },
  { label: isZh.value ? '配种值降序（低阶常见在前）' : 'Breeding Power (Low First)', value: 'rank_desc' },
  {
    label:
      workFilters.value.length === 1
        ? isZh.value
          ? `按「${WORK_META[workFilters.value[0]].labelZh}」等级最高`
          : `Highest ${WORK_META[workFilters.value[0]].labelEn} Lv`
        : workFilters.value.length > 1
          ? (isZh.value ? '按所选工种合计等级最高' : 'Highest Combined Work Lv')
          : (isZh.value ? '最高单项工种等级' : 'Highest Work Lv'),
    value: 'work_desc',
  },
  { label: isZh.value ? '稀有度从高到低' : 'Rarity (High First)', value: 'rarity_desc' },
]);

const hasActiveFilters = computed(
  () =>
    keyword.value.trim().length > 0 ||
    elementFilters.value.length > 0 ||
    workFilters.value.length > 0 ||
    ownedOnly.value ||
    regularOnly.value ||
    sortBy.value !== props.defaultSort
);

function resetFilters() {
  keyword.value = '';
  elementFilters.value = [];
  workFilters.value = [];
  ownedOnly.value = false;
  regularOnly.value = false;
  sortBy.value = props.defaultSort;
  page.value = 1;
}

function getWorkScore(sp: PalSpecies): number {
  if (workFilters.value.length > 0) {
    return workFilters.value.reduce((sum, wk) => sum + (sp.workSuitability[wk] ?? 0), 0);
  }
  let best = 0;
  for (const lv of Object.values(sp.workSuitability)) {
    if ((lv ?? 0) > best) best = lv ?? 0;
  }
  return best;
}

const ownedCountsLower = computed(() => {
  const m = new Map<string, number>();
  for (const [k, v] of Object.entries(props.ownedCounts ?? {})) {
    const low = k.toLowerCase();
    m.set(low, (m.get(low) ?? 0) + v);
  }
  return m;
});

function getOwnedCount(speciesId: string): number {
  return props.ownedCounts[speciesId] ?? ownedCountsLower.value.get(speciesId.toLowerCase()) ?? 0;
}

const filteredSpecies = computed(() => {
  const kw = keyword.value.trim();
  const elSel = elementFilters.value;
  const wkSel = workFilters.value;

  const list = props.speciesList.filter((sp) => {
    if (elSel.length > 0 && !elSel.every((el) => sp.elements.includes(el))) {
      return false;
    }
    if (wkSel.length > 0 && !wkSel.every((wk) => (sp.workSuitability[wk] ?? 0) > 0)) {
      return false;
    }
    if (ownedOnly.value && getOwnedCount(sp.id) <= 0) return false;
    if (regularOnly.value && !sp.allowRegularBreeding) return false;
    if (!kw) return true;
    return matchesLocalizedSearch(
      kw,
      {
        zh: [sp.nameZh, sp.partnerSkillNameZh],
        en: [sp.nameEn, sp.partnerSkillNameEn],
        common: [sp.zukanIndex, `#${sp.zukanIndex}`],
      },
      props.lang
    );
  });

  return [...list].sort((a, b) => {
    if (sortBy.value === 'owned_desc') {
      const oa = getOwnedCount(a.id);
      const ob = getOwnedCount(b.id);
      if (ob !== oa) return ob - oa;
      return parseZukanSortKey(a.zukanIndex, a.indexOrder) - parseZukanSortKey(b.zukanIndex, b.indexOrder);
    }
    if (sortBy.value === 'dex_desc') {
      return parseZukanSortKey(b.zukanIndex, b.indexOrder) - parseZukanSortKey(a.zukanIndex, a.indexOrder);
    }
    if (sortBy.value === 'rank_asc') {
      return a.combiRank - b.combiRank || a.indexOrder - b.indexOrder;
    }
    if (sortBy.value === 'rank_desc') {
      const ra = a.combiRank >= 9000 ? -1 : a.combiRank;
      const rb = b.combiRank >= 9000 ? -1 : b.combiRank;
      return rb - ra || a.indexOrder - b.indexOrder;
    }
    if (sortBy.value === 'work_desc') {
      const diff = getWorkScore(b) - getWorkScore(a);
      if (diff !== 0) return diff;
      return a.combiRank - b.combiRank;
    }
    if (sortBy.value === 'rarity_desc') {
      const diff = (b.rarity ?? 0) - (a.rarity ?? 0);
      if (diff !== 0) return diff;
      return a.combiRank - b.combiRank;
    }
    return parseZukanSortKey(a.zukanIndex, a.indexOrder) - parseZukanSortKey(b.zukanIndex, b.indexOrder);
  });
});

const pagedSpecies = computed(() => {
  const start = (page.value - 1) * pageSize;
  return filteredSpecies.value.slice(start, start + pageSize);
});

watch(
  () => workFilters.value.length,
  (len, prevLen) => {
    if (len > 0 && (prevLen ?? 0) === 0) {
      sortBy.value = 'work_desc';
    } else if (len === 0 && sortBy.value === 'work_desc') {
      sortBy.value = props.defaultSort;
    }
  }
);

watch([keyword, elementFilters, workFilters, ownedOnly, regularOnly, sortBy], () => {
  page.value = 1;
});

watch(
  () => props.show,
  (open) => {
    if (open) {
      keyword.value = '';
      elementFilters.value = [];
      workFilters.value = [];
      ownedOnly.value = false;
      regularOnly.value = false;
      sortBy.value = props.defaultSort;
      page.value = 1;
    }
  }
);

function pickSpecies(id: string) {
  emit('select', id);
  emit('update:show', false);
}

function clearSelection() {
  emit('clear');
  emit('update:show', false);
}

function topWorks(sp: PalSpecies): Array<{ type: WorkSuitabilityType; level: number; icon: string; label: string }> {
  return (Object.entries(sp.workSuitability) as Array<[WorkSuitabilityType, number]>)
    .filter(([, lv]) => lv > 0)
    .sort((a, b) => {
      const aHit = workFilters.value.includes(a[0]) ? 1 : 0;
      const bHit = workFilters.value.includes(b[0]) ? 1 : 0;
      if (bHit !== aHit) return bHit - aHit;
      return b[1] - a[1];
    })
    .slice(0, 4)
    .map(([type, level]) => ({
      type,
      level,
      icon: WORK_META[type].icon,
      label: props.lang === 'zh' ? WORK_META[type].labelZh : WORK_META[type].labelEn,
    }));
}
</script>

<template>
  <n-modal
    :show="show"
    preset="card"
    :bordered="false"
    style="width: min(1060px, 95vw); background: var(--wb-surface); border: 1px solid var(--wb-border-strong);"
    :title="resolvedTitle"
    @update:show="(v) => emit('update:show', v)"
  >
    <div style="display: flex; flex-direction: column; gap: 11px;">
      <!-- 顶部搜索 + 排序 + 快捷开关 -->
      <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 10px;">
        <n-input
          v-model:value="keyword"
          clearable
          size="small"
          :placeholder="isZh ? '搜名称 / 拼音 / 编号（支持空格多词，如 空涡龙、kwl、100）' : 'Search name, #No., or skill (e.g. Jetragon 135)'"
          style="flex: 1; min-width: min(220px, 100%);"
        >
          <template #prefix><Search :size="14" style="color: var(--wb-muted);" /></template>
        </n-input>

        <div style="display: inline-flex; align-items: center; gap: 6px;">
          <ArrowUpDown :size="13" style="color: var(--wb-muted); flex-shrink: 0;" />
          <n-select
            v-model:value="sortBy"
            size="small"
            style="width: 196px;"
            :options="sortOptions"
          />
        </div>

        <span class="wb-switch-row" style="gap: 5px;" @click="ownedOnly = !ownedOnly">
          <n-switch :value="ownedOnly" size="small" @update:value="(v) => (ownedOnly = v)" @click.stop />
          <span class="wb-muted">{{ isZh ? '仅仓库已有' : 'Owned Only' }}</span>
        </span>

        <span class="wb-switch-row" style="gap: 5px;" @click="regularOnly = !regularOnly">
          <n-switch :value="regularOnly" size="small" @update:value="(v) => (regularOnly = v)" @click.stop />
          <span class="wb-muted">{{ isZh ? '仅常规可出' : 'Regular Only' }}</span>
        </span>

        <n-button v-if="hasActiveFilters" size="tiny" quaternary type="info" @click="resetFilters">
          <template #icon><RotateCcw :size="12" /></template>
          {{ isZh ? '重置' : 'Reset' }}
        </n-button>
        <n-button v-if="allowClear && selectedId" size="tiny" secondary type="warning" @click="clearSelection">
          <template #icon><X :size="12" /></template>
          {{ isZh ? '不限/清除' : 'Clear' }}
        </n-button>
      </div>

      <!-- 属性筛选栏（严格交集 AND，最多选 2 项） -->
      <div style="display: flex; align-items: center; gap: 8px;">
        <span class="wb-muted" style="font-size: 12px; min-width: 38px; flex-shrink: 0;">{{ isZh ? '属性：' : 'Type:' }}</span>
        <div class="wb-chip-strip" style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px; flex: 1; min-width: 0;">
          <button
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': elementFilters.length === 0 }"
            @click="elementFilters = []"
          >
            {{ isZh ? '全部' : 'All' }}
          </button>
          <button
            v-for="[elKey, meta] in elementEntries"
            :key="elKey"
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': elementFilters.includes(elKey) }"
            :style="!elementFilters.includes(elKey) && elementFilters.length >= 2 ? 'opacity: 0.45;' : ''"
            @click="toggleElement(elKey)"
          >
            <img :src="meta.icon" alt="" style="width: 14px; height: 14px; object-fit: contain;" />
            <span>{{ lang === 'zh' ? meta.labelZh : meta.labelEn }}</span>
          </button>
          <span v-if="elementFilters.length >= 1" class="wb-muted" style="font-size: 11px; white-space: nowrap;">
            {{ isZh ? '同时具备 · 最多 2 项' : 'Match ALL · max 2' }}
          </span>
        </div>
      </div>

      <!-- 工种筛选栏（严格交集 AND） -->
      <div style="display: flex; align-items: center; gap: 8px;">
        <span class="wb-muted" style="font-size: 12px; min-width: 38px; flex-shrink: 0;">{{ isZh ? '工种：' : 'Work:' }}</span>
        <div class="wb-chip-strip" style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px; flex: 1; min-width: 0;">
          <button
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': workFilters.length === 0 }"
            @click="workFilters = []"
          >
            {{ isZh ? '不限' : 'All' }}
          </button>
          <button
            v-for="[wKey, wMeta] in workEntries"
            :key="wKey"
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': workFilters.includes(wKey) }"
            @click="toggleWork(wKey)"
          >
            <img :src="wMeta.icon" alt="" style="width: 14px; height: 14px; object-fit: contain;" />
            <span>{{ lang === 'zh' ? wMeta.labelZh : wMeta.labelEn }}</span>
          </button>
          <span v-if="workFilters.length >= 1" class="wb-muted" style="font-size: 11px; white-space: nowrap;">
            {{ isZh ? '同时具备' : 'Match ALL' }}
          </span>
        </div>
      </div>

      <!-- 统计与分页头 -->
      <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; padding-top: 2px;">
        <span class="wb-muted" style="font-size: 12px;">
          <template v-if="isZh">命中 <b class="tabular-nums" style="color: var(--wb-text);">{{ filteredSpecies.length }}</b> 种帕鲁（点击卡片立即选定）</template>
          <template v-else><b class="tabular-nums" style="color: var(--wb-text);">{{ filteredSpecies.length }}</b> Pals matched (click to select)</template>
        </span>
        <n-pagination
          v-if="filteredSpecies.length > pageSize"
          v-model:page="page"
          :page-size="pageSize"
          :item-count="filteredSpecies.length"
          :page-slot="5"
          size="small"
        />
      </div>

      <!-- 4 列带头像与属性/工种帕鲁卡片网格 -->
      <div v-if="pagedSpecies.length === 0" class="wb-muted" style="padding: 36px 0; text-align: center; display: flex; flex-direction: column; align-items: center; gap: 8px;">
        <span>{{ isZh ? '没有同时满足当前全部筛选条件的帕鲁。' : 'No Pals match all active filters.' }}</span>
        <n-button size="tiny" quaternary type="info" @click="resetFilters">
          <template #icon><RotateCcw :size="12" /></template>
          {{ isZh ? '重置筛选' : 'Reset Filters' }}
        </n-button>
      </div>

      <div
        v-else
        style="display: grid; grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr)); gap: 10px; max-height: 52vh; overflow-y: auto; padding-right: 4px;"
      >
        <button
          v-for="sp in pagedSpecies"
          :key="sp.id"
          type="button"
          class="wb-card wb-card-interactive"
          style="text-align: left; cursor: pointer; display: flex; flex-direction: column; gap: 8px; padding: 10px 12px;"
          :style="
            selectedId === sp.id
              ? 'border-color: rgba(45,212,191,0.85); background: rgba(45,212,191,0.13); box-shadow: 0 0 0 1px rgba(45,212,191,0.35) inset;'
              : ''
          "
          @click="pickSpecies(sp.id)"
        >
          <div style="display: flex; align-items: center; gap: 10px;">
            <PalAvatar :species="sp" :species-id="sp.id" :size="44" :show-element="false" :lang="lang" />
            <div style="flex: 1; min-width: 0;">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
                <span class="wb-pal-name-row" style="flex: 1; min-width: 0;">
                  <PalElementIcons :elements="sp.elements" :size="14" :lang="lang" />
                  <strong style="font-size: 13.5px; color: var(--wb-text-strong); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                    {{ lang === 'zh' ? sp.nameZh : sp.nameEn }}
                  </strong>
                </span>
                <span class="wb-muted tabular-nums" style="font-size: 11px; flex-shrink: 0;">#{{ sp.zukanIndex }}</span>
              </div>
              <div class="wb-muted" style="font-size: 11.5px; margin-top: 2px;">
                {{ isZh ? '配种值' : 'Power' }} <b class="tabular-nums">{{ sp.combiRank < 9000 ? sp.combiRank : '--' }}</b>
                <template v-if="getOwnedCount(sp.id) > 0">
                  · <span style="color: var(--wb-emerald);">{{ isZh ? `库存 ${getOwnedCount(sp.id)} 只` : `Box ×${getOwnedCount(sp.id)}` }}</span>
                </template>
              </div>
            </div>
          </div>

          <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; min-height: 20px;">
            <div style="display: flex; align-items: center; gap: 6px;">
              <span
                v-for="wk in topWorks(sp)"
                :key="wk.type"
                :title="`${wk.label} Lv.${wk.level}`"
                style="display: inline-flex; align-items: center; gap: 2px; font-size: 11px; color: var(--wb-text-soft);"
                :style="workFilters.includes(wk.type) ? 'color: var(--wb-accent-soft); font-weight: 700;' : ''"
              >
                <img :src="wk.icon" alt="" style="width: 13px; height: 13px; object-fit: contain;" />
                <span class="tabular-nums">{{ wk.level }}</span>
              </span>
            </div>
            <n-tag v-if="!sp.allowRegularBreeding" size="tiny" type="warning" :bordered="false">{{ isZh ? '固定/同种' : 'Fixed/Self' }}</n-tag>
          </div>
        </button>
      </div>
    </div>
  </n-modal>
</template>
