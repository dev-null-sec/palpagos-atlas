<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NInput, NModal, NPagination, NSelect, NSwitch, NTag } from 'naive-ui';
import { ArrowUpDown, RotateCcw, Search, X } from 'lucide-vue-next';
import type { PalElementType, PalSpecies, WorkSuitabilityType } from '@/contracts/game-data';
import { ELEMENT_META, WORK_META } from '@/utils/work-icons';
import { parseZukanSortKey } from '@/utils/breeding-lookup';
import PalAvatar from '@/components/PalAvatar.vue';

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
    title: '选择帕鲁',
    allowClear: false,
    defaultSort: 'dex_asc',
  }
);

const emit = defineEmits<{
  (e: 'update:show', v: boolean): void;
  (e: 'select', speciesId: string): void;
  (e: 'clear'): void;
}>();

const keyword = ref('');
const elementFilters = ref<PalElementType[]>([]);
const elementMatchMode = ref<'and' | 'or'>('and');
const workFilters = ref<WorkSuitabilityType[]>([]);
const workMatchMode = ref<'and' | 'or'>('and');
const ownedOnly = ref(false);
const regularOnly = ref(false);
const sortBy = ref<PalPickerSortKey>(props.defaultSort);
const page = ref(1);
const pageSize = 32;

function toggleElement(el: PalElementType) {
  if (elementFilters.value.includes(el)) {
    elementFilters.value = elementFilters.value.filter((x) => x !== el);
  } else {
    const next = [...elementFilters.value, el];
    elementFilters.value = next;
    if (next.length >= 3 && elementMatchMode.value === 'and') {
      elementMatchMode.value = 'or';
    }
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

const sortOptions = computed(() => [
  { label: '图鉴编号（升序）', value: 'dex_asc' },
  { label: '图鉴编号（降序）', value: 'dex_desc' },
  { label: '仓库已有最多优先', value: 'owned_desc' },
  { label: '配种值升序（高阶强宠在前）', value: 'rank_asc' },
  { label: '配种值降序（低阶常见在前）', value: 'rank_desc' },
  {
    label:
      workFilters.value.length === 1
        ? `按「${WORK_META[workFilters.value[0]].labelZh}」等级最高`
        : workFilters.value.length > 1
          ? '按所选工种合计等级最高'
          : '最高单项工种等级',
    value: 'work_desc',
  },
  { label: '稀有度从高到低', value: 'rarity_desc' },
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
  elementMatchMode.value = 'and';
  workFilters.value = [];
  workMatchMode.value = 'and';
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

const filteredSpecies = computed(() => {
  const tokens = keyword.value
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const elSel = elementFilters.value;
  const wkSel = workFilters.value;

  const list = props.speciesList.filter((sp) => {
    if (elSel.length > 0) {
      const ok =
        elementMatchMode.value === 'and'
          ? elSel.every((el) => sp.elements.includes(el))
          : elSel.some((el) => sp.elements.includes(el));
      if (!ok) return false;
    }
    if (wkSel.length > 0) {
      const ok =
        workMatchMode.value === 'and'
          ? wkSel.every((wk) => (sp.workSuitability[wk] ?? 0) > 0)
          : wkSel.some((wk) => (sp.workSuitability[wk] ?? 0) > 0);
      if (!ok) return false;
    }
    if (ownedOnly.value && (props.ownedCounts[sp.id] ?? 0) <= 0) return false;
    if (regularOnly.value && !sp.allowRegularBreeding) return false;
    if (tokens.length === 0) return true;
    const hay = `${sp.zukanIndex} #${sp.zukanIndex} ${sp.nameZh} ${sp.nameEn} ${sp.id} ${sp.partnerSkillNameZh ?? ''}`.toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });

  return [...list].sort((a, b) => {
    if (sortBy.value === 'owned_desc') {
      const oa = props.ownedCounts[a.id] ?? 0;
      const ob = props.ownedCounts[b.id] ?? 0;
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

watch([keyword, elementFilters, elementMatchMode, workFilters, workMatchMode, ownedOnly, regularOnly, sortBy], () => {
  page.value = 1;
});

watch(
  () => props.show,
  (open) => {
    if (open) {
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
    style="width: min(1060px, 95vw); background: #0e1619; border: 1px solid rgba(148, 179, 174, 0.22);"
    :title="title"
    @update:show="(v) => emit('update:show', v)"
  >
    <div style="display: flex; flex-direction: column; gap: 11px;">
      <!-- 顶部搜索 + 排序 + 快捷开关 -->
      <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 10px;">
        <n-input
          v-model:value="keyword"
          clearable
          size="small"
          placeholder="搜名称 / 编号 / 英文名（支持空格多词，如 阿努比斯、100）"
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

        <label style="display: inline-flex; align-items: center; gap: 5px; cursor: pointer; user-select: none;">
          <n-switch v-model:value="ownedOnly" size="small" />
          <span class="wb-muted">仅仓库已有</span>
        </label>

        <label style="display: inline-flex; align-items: center; gap: 5px; cursor: pointer; user-select: none;">
          <n-switch v-model:value="regularOnly" size="small" />
          <span class="wb-muted">仅常规可出</span>
        </label>

        <n-button v-if="hasActiveFilters" size="tiny" quaternary type="info" @click="resetFilters">
          <template #icon><RotateCcw :size="12" /></template>
          重置
        </n-button>
        <n-button v-if="allowClear && selectedId" size="tiny" secondary type="warning" @click="clearSelection">
          <template #icon><X :size="12" /></template>
          不限/清除
        </n-button>
      </div>

      <!-- 属性筛选栏（支持多选） -->
      <div style="display: flex; align-items: center; gap: 8px;">
        <span class="wb-muted" style="font-size: 12px; min-width: 38px; flex-shrink: 0;">属性：</span>
        <div class="wb-chip-strip" style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px; flex: 1; min-width: 0;">
          <button
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': elementFilters.length === 0 }"
            @click="elementFilters = []; elementMatchMode = 'and'"
          >
            全部
          </button>
          <button
            v-for="[elKey, meta] in elementEntries"
            :key="elKey"
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': elementFilters.includes(elKey) }"
            @click="toggleElement(elKey)"
          >
            <img :src="meta.icon" alt="" style="width: 14px; height: 14px; object-fit: contain;" />
            <span>{{ lang === 'zh' ? meta.labelZh : meta.labelEn }}</span>
          </button>
          <div v-if="elementFilters.length >= 2" class="wb-match-mode-mini" title="多选属性匹配方式">
            <button type="button" :class="{ 'is-active': elementMatchMode === 'and' }" @click="elementMatchMode = 'and'">
              同时具备
            </button>
            <button type="button" :class="{ 'is-active': elementMatchMode === 'or' }" @click="elementMatchMode = 'or'">
              任一满足
            </button>
          </div>
        </div>
      </div>

      <!-- 工种筛选栏（支持多选） -->
      <div style="display: flex; align-items: center; gap: 8px;">
        <span class="wb-muted" style="font-size: 12px; min-width: 38px; flex-shrink: 0;">工种：</span>
        <div class="wb-chip-strip" style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px; flex: 1; min-width: 0;">
          <button
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': workFilters.length === 0 }"
            @click="workFilters = []; workMatchMode = 'and'"
          >
            不限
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
          <div v-if="workFilters.length >= 2" class="wb-match-mode-mini" title="多选工种匹配方式">
            <button type="button" :class="{ 'is-active': workMatchMode === 'and' }" @click="workMatchMode = 'and'">
              同时具备
            </button>
            <button type="button" :class="{ 'is-active': workMatchMode === 'or' }" @click="workMatchMode = 'or'">
              任一满足
            </button>
          </div>
        </div>
      </div>

      <!-- 统计与分页头 -->
      <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; padding-top: 2px;">
        <span class="wb-muted" style="font-size: 12px;">
          命中 <b class="tabular-nums" style="color: var(--wb-text);">{{ filteredSpecies.length }}</b> 种帕鲁（点击卡片立即选定）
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
        <span>当前筛选条件下没有匹配的帕鲁。</span>
        <n-button
          v-if="(elementFilters.length >= 2 && elementMatchMode === 'and') || (workFilters.length >= 2 && workMatchMode === 'and')"
          size="tiny"
          type="primary"
          secondary
          @click="if (elementFilters.length >= 2) elementMatchMode = 'or'; if (workFilters.length >= 2) workMatchMode = 'or';"
        >
          改为「任一满足」查看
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
            <PalAvatar :species="sp" :species-id="sp.id" :size="44" :show-element="false" />
            <div style="flex: 1; min-width: 0;">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 4px;">
                <strong style="font-size: 13.5px; color: #f8fafc; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                  {{ lang === 'zh' ? sp.nameZh : sp.nameEn }}
                </strong>
                <div style="display: inline-flex; align-items: center; gap: 3px; flex-shrink: 0;">
                  <img
                    v-for="el in sp.elements"
                    :key="el"
                    :src="ELEMENT_META[el]?.icon"
                    :title="ELEMENT_META[el]?.labelZh"
                    alt=""
                    style="width: 14px; height: 14px; object-fit: contain;"
                  />
                  <span class="wb-muted tabular-nums" style="font-size: 11px;">#{{ sp.zukanIndex }}</span>
                </div>
              </div>
              <div class="wb-muted" style="font-size: 11.5px; margin-top: 2px;">
                配种值 <b class="tabular-nums">{{ sp.combiRank < 9000 ? sp.combiRank : '--' }}</b>
                <template v-if="(ownedCounts[sp.id] ?? 0) > 0">
                  · <span style="color: var(--wb-emerald);">库存 {{ ownedCounts[sp.id] }} 只</span>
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
                style="display: inline-flex; align-items: center; gap: 2px; font-size: 11px; color: #cbd5e1;"
                :style="workFilters.includes(wk.type) ? 'color: #5eead4; font-weight: 700;' : ''"
              >
                <img :src="wk.icon" alt="" style="width: 13px; height: 13px; object-fit: contain;" />
                <span class="tabular-nums">{{ wk.level }}</span>
              </span>
            </div>
            <n-tag v-if="!sp.allowRegularBreeding" size="tiny" type="warning" :bordered="false">固定/同种</n-tag>
          </div>
        </button>
      </div>
    </div>
  </n-modal>
</template>
