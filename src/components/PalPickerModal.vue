<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NInput, NModal, NPagination, NSwitch, NTag } from 'naive-ui';
import { Search } from 'lucide-vue-next';
import type { PalElementType, PalSpecies, WorkSuitabilityType } from '@/contracts/game-data';
import { ELEMENT_META, WORK_META } from '@/utils/work-icons';
import PalAvatar from '@/components/PalAvatar.vue';

const props = defineProps<{
  show: boolean;
  speciesList: PalSpecies[];
  selectedId: string;
  ownedCounts: Record<string, number>;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'update:show', v: boolean): void;
  (e: 'select', speciesId: string): void;
}>();

const keyword = ref('');
const elementFilter = ref<'all' | PalElementType>('all');
const workFilter = ref<'all' | WorkSuitabilityType>('all');
const ownedOnly = ref(false);
const regularOnly = ref(false);
const page = ref(1);
const pageSize = 24;

const elementEntries = Object.entries(ELEMENT_META) as Array<
  [PalElementType, (typeof ELEMENT_META)[PalElementType]]
>;
const workEntries = Object.entries(WORK_META) as Array<
  [WorkSuitabilityType, (typeof WORK_META)[WorkSuitabilityType]]
>;

const filteredSpecies = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  return props.speciesList.filter((sp) => {
    if (elementFilter.value !== 'all' && !sp.elements.includes(elementFilter.value)) return false;
    if (workFilter.value !== 'all' && (sp.workSuitability[workFilter.value] ?? 0) <= 0) return false;
    if (ownedOnly.value && (props.ownedCounts[sp.id] ?? 0) <= 0) return false;
    if (regularOnly.value && !sp.allowRegularBreeding) return false;
    if (!kw) return true;
    const hay = `${sp.zukanIndex} #${sp.zukanIndex} ${sp.nameZh} ${sp.nameEn} ${sp.id}`.toLowerCase();
    return hay.includes(kw);
  });
});

const pagedSpecies = computed(() => {
  const start = (page.value - 1) * pageSize;
  return filteredSpecies.value.slice(start, start + pageSize);
});

watch([keyword, elementFilter, workFilter, ownedOnly, regularOnly], () => {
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

function topWorks(sp: PalSpecies): Array<{ type: WorkSuitabilityType; level: number; icon: string; label: string }> {
  return (Object.entries(sp.workSuitability) as Array<[WorkSuitabilityType, number]>)
    .filter(([, lv]) => lv > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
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
    style="width: min(1020px, 94vw); background: #0e1619; border: 1px solid rgba(148, 179, 174, 0.22);"
    title="选择目标子代帕鲁"
    @update:show="(v) => emit('update:show', v)"
  >
    <div style="display: flex; flex-direction: column; gap: 12px;">
      <!-- 顶部搜索 + 快捷开关 -->
      <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 12px;">
        <n-input
          v-model:value="keyword"
          clearable
          placeholder="搜索中文名 / 英文名 / 图鉴号（如 阿努比斯、100、JetDragon）"
          style="flex: 1; min-width: min(220px, 100%);"
        >
          <template #prefix><Search :size="14" style="color: var(--wb-muted);" /></template>
        </n-input>

        <label style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer; user-select: none;">
          <n-switch v-model:value="ownedOnly" size="small" />
          <span class="wb-muted">仅看仓库已有物种</span>
        </label>

        <label style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer; user-select: none;">
          <n-switch v-model:value="regularOnly" size="small" />
          <span class="wb-muted">仅常规公式可出</span>
        </label>
      </div>

      <!-- 属性筛选栏 -->
      <div style="display: flex; align-items: center; gap: 8px;">
        <span class="wb-muted" style="font-size: 12px; min-width: 38px; flex-shrink: 0;">属性：</span>
        <div class="wb-chip-strip" style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px; flex: 1; min-width: 0;">
          <button
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': elementFilter === 'all' }"
            @click="elementFilter = 'all'"
          >
            全部
          </button>
          <button
            v-for="[elKey, meta] in elementEntries"
            :key="elKey"
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': elementFilter === elKey }"
            @click="elementFilter = elementFilter === elKey ? 'all' : elKey"
          >
            <img :src="meta.icon" alt="" style="width: 14px; height: 14px; object-fit: contain;" />
            <span>{{ lang === 'zh' ? meta.labelZh : meta.labelEn }}</span>
          </button>
        </div>
      </div>

      <!-- 工种筛选栏 -->
      <div style="display: flex; align-items: center; gap: 8px;">
        <span class="wb-muted" style="font-size: 12px; min-width: 38px; flex-shrink: 0;">工种：</span>
        <div class="wb-chip-strip" style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px; flex: 1; min-width: 0;">
          <button
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': workFilter === 'all' }"
            @click="workFilter = 'all'"
          >
            不限
          </button>
          <button
            v-for="[wKey, wMeta] in workEntries"
            :key="wKey"
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': workFilter === wKey }"
            @click="workFilter = workFilter === wKey ? 'all' : wKey"
          >
            <img :src="wMeta.icon" alt="" style="width: 14px; height: 14px; object-fit: contain;" />
            <span>{{ lang === 'zh' ? wMeta.labelZh : wMeta.labelEn }}</span>
          </button>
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
          size="small"
        />
      </div>

      <!-- 4 列带头像帕鲁卡片网格 -->
      <div v-if="pagedSpecies.length === 0" class="wb-muted" style="padding: 36px 0; text-align: center;">
        当前筛选条件下没有匹配的帕鲁，可尝试清空搜索或放宽属性/工种限制。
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
          style="text-align: left; cursor: pointer; display: flex; flex-direction: column; gap: 8px; padding: 11px 12px;"
          :style="
            selectedId === sp.id
              ? 'border-color: rgba(45,212,191,0.85); background: rgba(45,212,191,0.13); box-shadow: 0 0 0 1px rgba(45,212,191,0.35) inset;'
              : ''
          "
          @click="pickSpecies(sp.id)"
        >
          <div style="display: flex; align-items: center; gap: 10px;">
            <PalAvatar :species="sp" :species-id="sp.id" :size="44" />
            <div style="flex: 1; min-width: 0;">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
                <strong style="font-size: 13.5px; color: #f8fafc; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                  {{ lang === 'zh' ? sp.nameZh : sp.nameEn }}
                </strong>
                <span class="wb-muted tabular-nums" style="font-size: 11px; flex-shrink: 0;">#{{ sp.zukanIndex }}</span>
              </div>
              <div class="wb-muted" style="font-size: 11.5px; margin-top: 2px;">
                配种值 <b class="tabular-nums">{{ sp.combiRank }}</b>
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
