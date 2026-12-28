<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NEmpty, NInput, NModal, NPagination, NSelect, NSwitch, NTag } from 'naive-ui';
import { ArrowUpDown, Check, Lock, RotateCcw, Search, Trash2, X } from 'lucide-vue-next';
import type { PassiveRankTier, PassiveSkill } from '@/contracts/game-data';
import { stripUeRichText } from '@/utils/display-names';
import { matchesLocalizedSearch } from '@/utils/search-match';
import PassiveBadge from '@/components/PassiveBadge.vue';

const props = withDefaults(
  defineProps<{
    show: boolean;
    passives: PassiveSkill[];
    selectedIds: string[];
    ownedPassiveCounts: Record<string, number>;
    maxCount?: number;
    lang: 'zh' | 'en';
  }>(),
  {
    maxCount: 4,
  }
);

const emit = defineEmits<{
  (e: 'update:show', v: boolean): void;
  (e: 'update:selectedIds', ids: string[]): void;
}>();

const keyword = ref('');
const tierFilter = ref<'all' | PassiveRankTier>('all');
const tagFilter = ref<'all' | 'work_speed' | 'move_speed' | 'attack' | 'defense' | 'nocturnal'>('all');
const ownedOnly = ref(false);
const sortBy = ref<'tier' | 'owned_desc' | 'name'>('tier');
const page = ref(1);
const pageSize = 30;

const isZh = computed(() => props.lang === 'zh');

const sortOptions = computed(() => [
  { label: isZh.value ? '品质优先（虹 → 金 → 白）' : 'Tier (Rainbow → Gold → White)', value: 'tier' },
  { label: isZh.value ? '仓库持有最多优先' : 'Most Owned First', value: 'owned_desc' },
  { label: isZh.value ? '按中文名称排序' : 'Name (A–Z)', value: 'name' },
]);

const hasActiveFilters = computed(
  () =>
    keyword.value.trim().length > 0 ||
    tierFilter.value !== 'all' ||
    tagFilter.value !== 'all' ||
    ownedOnly.value ||
    sortBy.value !== 'tier'
);

function resetFilters() {
  keyword.value = '';
  tierFilter.value = 'all';
  tagFilter.value = 'all';
  ownedOnly.value = false;
  sortBy.value = 'tier';
  page.value = 1;
}

const passiveMap = computed(() => new Map(props.passives.map((p) => [p.id, p])));
const isFull = computed(() => props.selectedIds.length >= props.maxCount);

const TIER_ORDER: Record<PassiveRankTier, number> = {
  rainbow: 0,
  gold: 1,
  white: 2,
  negative: 3,
};

const filteredPassives = computed(() => {
  const kw = keyword.value.trim();
  return [...props.passives]
    .filter((p) => {
      if (p.nonBreedable && !props.selectedIds.includes(p.id)) return false;
      if (tierFilter.value !== 'all' && p.tier !== tierFilter.value) return false;
      if (tagFilter.value !== 'all' && !p.tags.includes(tagFilter.value)) return false;
      if (ownedOnly.value && (props.ownedPassiveCounts[p.id] ?? 0) <= 0) return false;
      if (!kw) return true;
      return matchesLocalizedSearch(
        kw,
        {
          zh: [p.nameZh],
          zhDesc: [stripUeRichText(p.descZh)],
          en: [p.nameEn, stripUeRichText(p.descEn ?? '')],
        },
        props.lang
      );
    })
    .sort((a, b) => {
      const aSel = props.selectedIds.includes(a.id) ? 0 : 1;
      const bSel = props.selectedIds.includes(b.id) ? 0 : 1;
      if (aSel !== bSel) return aSel - bSel;
      if (sortBy.value === 'owned_desc') {
        const diff = (props.ownedPassiveCounts[b.id] ?? 0) - (props.ownedPassiveCounts[a.id] ?? 0);
        if (diff !== 0) return diff;
        return (TIER_ORDER[a.tier] ?? 9) - (TIER_ORDER[b.tier] ?? 9);
      }
      if (sortBy.value === 'name') {
        return isZh.value ? a.nameZh.localeCompare(b.nameZh, 'zh-Hans-CN') : a.nameEn.localeCompare(b.nameEn, 'en');
      }
      const tierDiff = (TIER_ORDER[a.tier] ?? 9) - (TIER_ORDER[b.tier] ?? 9);
      if (tierDiff !== 0) return tierDiff;
      return (props.ownedPassiveCounts[b.id] ?? 0) - (props.ownedPassiveCounts[a.id] ?? 0);
    });
});

const pagedPassives = computed(() => {
  const start = (page.value - 1) * pageSize;
  return filteredPassives.value.slice(start, start + pageSize);
});

watch([keyword, tierFilter, tagFilter, ownedOnly, sortBy], () => {
  page.value = 1;
});

watch(
  () => props.show,
  (open) => {
    if (open) page.value = 1;
  }
);

function togglePassive(id: string) {
  if (props.selectedIds.includes(id)) {
    emit(
      'update:selectedIds',
      props.selectedIds.filter((x) => x !== id)
    );
    return;
  }
  if (props.selectedIds.length >= props.maxCount) {
    return;
  }
  emit('update:selectedIds', [...props.selectedIds, id]);
}

function removePassive(id: string) {
  emit(
    'update:selectedIds',
    props.selectedIds.filter((x) => x !== id)
  );
}

function clearAll() {
  emit('update:selectedIds', []);
}

function tierMeta(tier: PassiveRankTier): { label: string; type: 'info' | 'warning' | 'default' | 'error' } {
  switch (tier) {
    case 'rainbow':
      return { label: isZh.value ? '虹色词条' : 'Rainbow', type: 'info' };
    case 'gold':
      return { label: isZh.value ? '金色词条' : 'Gold', type: 'warning' };
    case 'negative':
      return { label: isZh.value ? '负面词条' : 'Negative', type: 'error' };
    default:
      return { label: isZh.value ? '常规词条' : 'Standard', type: 'default' };
  }
}
</script>

<template>
  <n-modal
    :show="show"
    preset="card"
    :bordered="false"
    style="width: min(940px, 94vw); background: var(--wb-surface); border: 1px solid var(--wb-border-strong);"
    :title="isZh ? `选择期望必带词条（严格上限 ${maxCount} 个）` : `Select Required Passives (Max ${maxCount})`"
    @update:show="(v) => emit('update:show', v)"
  >
    <div style="display: flex; flex-direction: column; gap: 12px;">
      <!-- 已选 4 格槽位固定展示区 -->
      <div
        style="padding: 10px 12px; border-radius: 10px; background: rgba(14, 24, 27, 0.84); border: 1px solid var(--wb-border); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;"
      >
        <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px;">
          <span class="wb-muted" style="font-size: 12px;">
            {{ isZh ? '已选槽位（' : 'Slots (' }}<b class="tabular-nums" :style="{ color: isFull ? 'var(--wb-gold)' : 'var(--wb-accent)' }">{{ selectedIds.length }}/{{ maxCount }}</b>{{ isZh ? '）：' : '):' }}
          </span>
          <span
            v-for="pid in selectedIds"
            :key="pid"
            style="display: inline-flex; align-items: center; gap: 4px; padding: 2px 6px 2px 4px; border-radius: 8px; background: rgba(30, 41, 59, 0.85); border: 1px solid rgba(148,163,184,0.22);"
          >
            <PassiveBadge :skill-id="pid" :skill-map="passiveMap" :lang="lang" />
            <button
              type="button"
              style="border: none; background: transparent; color: var(--wb-muted); cursor: pointer; padding: 2px; display: inline-flex;"
              :title="isZh ? '移除词条' : 'Remove passive'"
              @click="removePassive(pid)"
            >
              <X :size="12" />
            </button>
          </span>
          <span
            v-for="emptyIdx in Math.max(0, maxCount - selectedIds.length)"
            :key="`empty-${emptyIdx}`"
            style="padding: 3px 10px; border-radius: 6px; border: 1px dashed rgba(148, 163, 184, 0.25); font-size: 11.5px; color: var(--wb-dim);"
          >
            {{ isZh ? '空槽位' : 'Empty' }}
          </span>
        </div>

        <n-button v-if="selectedIds.length > 0" size="tiny" quaternary type="error" @click="clearAll">
          <template #icon><Trash2 :size="12" /></template>
          {{ isZh ? '清空已选' : 'Clear All' }}
        </n-button>
      </div>

      <!-- 搜索与仓库过滤 -->
      <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 12px;">
        <n-input
          v-model:value="keyword"
          clearable
          size="small"
          :placeholder="isZh ? '搜索词条名称或属性效果（如 工匠、传说、移速、夜行）' : 'Search passive name or effect (e.g. Artisan, Legend, Swift)'"
          style="flex: 1; min-width: min(220px, 100%);"
        >
          <template #prefix><Search :size="14" style="color: var(--wb-muted);" /></template>
        </n-input>

        <div style="display: inline-flex; align-items: center; gap: 6px;">
          <ArrowUpDown :size="13" style="color: var(--wb-muted);" />
          <n-select v-model:value="sortBy" size="small" style="width: 178px;" :options="sortOptions" />
        </div>

        <span class="wb-switch-row" @click="ownedOnly = !ownedOnly">
          <n-switch :value="ownedOnly" size="small" @update:value="(v) => (ownedOnly = v)" @click.stop />
          <span class="wb-muted">{{ isZh ? '仅仓库持有' : 'Owned Only' }}</span>
        </span>

        <n-button v-if="hasActiveFilters" size="tiny" quaternary type="info" @click="resetFilters">
          <template #icon><RotateCcw :size="12" /></template>
          {{ isZh ? '重置' : 'Reset' }}
        </n-button>
      </div>

      <!-- 品质 + 用途快捷标签 -->
      <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px;">
        <div class="wb-chip-strip" style="display: flex; flex-wrap: wrap; gap: 6px; align-items: center; max-width: 100%;">
          <span class="wb-muted" style="font-size: 12px;">{{ isZh ? '品质：' : 'Tier:' }}</span>
          <button
            v-for="item in isZh ? [
              { id: 'all', label: '全部' },
              { id: 'rainbow', label: '虹色' },
              { id: 'gold', label: '金色' },
              { id: 'white', label: '常规' },
              { id: 'negative', label: '负面' },
            ] : [
              { id: 'all', label: 'All' },
              { id: 'rainbow', label: 'Rainbow' },
              { id: 'gold', label: 'Gold' },
              { id: 'white', label: 'Standard' },
              { id: 'negative', label: 'Negative' },
            ]"
            :key="item.id"
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': tierFilter === item.id }"
            @click="tierFilter = item.id as typeof tierFilter"
          >
            {{ item.label }}
          </button>
        </div>

        <div class="wb-chip-strip" style="display: flex; flex-wrap: wrap; gap: 6px; align-items: center; max-width: 100%;">
          <span class="wb-muted" style="font-size: 12px;">{{ isZh ? '用途：' : 'Role:' }}</span>
          <button
            v-for="item in isZh ? [
              { id: 'all', label: '全部' },
              { id: 'work_speed', label: '工速' },
              { id: 'move_speed', label: '移速' },
              { id: 'attack', label: '攻击' },
              { id: 'defense', label: '防御' },
              { id: 'nocturnal', label: '夜行' },
            ] : [
              { id: 'all', label: 'All' },
              { id: 'work_speed', label: 'Work SPD' },
              { id: 'move_speed', label: 'Move SPD' },
              { id: 'attack', label: 'ATK' },
              { id: 'defense', label: 'DEF' },
              { id: 'nocturnal', label: 'Nocturnal' },
            ]"
            :key="item.id"
            type="button"
            class="wb-layer-chip"
            :class="{ 'is-active': tagFilter === item.id }"
            @click="tagFilter = item.id as typeof tagFilter"
          >
            {{ item.label }}
          </button>
        </div>
      </div>

      <!-- 分页头 -->
      <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
        <span class="wb-muted" style="font-size: 12px;">
          <template v-if="isZh">共 <b class="tabular-nums" style="color: var(--wb-text);">{{ filteredPassives.length }}</b> 个词条</template>
          <template v-else><b class="tabular-nums" style="color: var(--wb-text);">{{ filteredPassives.length }}</b> passives</template>
          <template v-if="isFull"> · <span style="color: var(--wb-gold);">{{ isZh ? `已达 ${maxCount} 个上限，取消任一已选词条后可替换` : `Max ${maxCount} reached—remove one to swap` }}</span></template>
        </span>
        <n-pagination
          v-if="filteredPassives.length > pageSize"
          v-model:page="page"
          :page-size="pageSize"
          :item-count="filteredPassives.length"
          size="small"
        />
      </div>

      <!-- 词条卡片网格 -->
      <div v-if="pagedPassives.length === 0" style="padding: 28px 12px;">
        <n-empty :description="isZh ? '没有符合当前筛选条件的被动词条。' : 'No passives match the active filters.'">
          <template v-if="hasActiveFilters" #extra>
            <n-button size="tiny" quaternary type="info" @click="resetFilters">
              <template #icon><RotateCcw :size="12" /></template>
              {{ isZh ? '重置筛选' : 'Reset Filters' }}
            </n-button>
          </template>
        </n-empty>
      </div>
      <div
        v-else
        style="display: grid; grid-template-columns: repeat(auto-fill, minmax(min(250px, 100%), 1fr)); gap: 9px; max-height: 46vh; overflow-y: auto; padding-right: 4px;"
      >
        <button
          v-for="p in pagedPassives"
          :key="p.id"
          type="button"
          class="wb-card"
          :disabled="isFull && !selectedIds.includes(p.id)"
          style="text-align: left; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; transition: border-color 0.15s, opacity 0.15s;"
          :style="
            selectedIds.includes(p.id)
              ? 'cursor: pointer; border-color: rgba(45,212,191,0.85); background: rgba(45,212,191,0.13);'
              : isFull
                ? 'cursor: not-allowed; opacity: 0.45;'
                : 'cursor: pointer;'
          "
          @click="togglePassive(p.id)"
        >
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
            <div style="display: flex; align-items: center; gap: 6px; min-width: 0;">
              <img v-if="p.iconPath" :src="p.iconPath" alt="" style="width: 14px; height: 14px; object-fit: contain; flex-shrink: 0;" />
              <strong style="font-size: 13.5px; color: var(--wb-text-strong); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                {{ lang === 'zh' ? p.nameZh : p.nameEn }}
              </strong>
            </div>

            <div style="display: flex; align-items: center; gap: 5px; flex-shrink: 0;">
              <n-tag
                size="tiny"
                :type="tierMeta(p.tier).type"
                :bordered="false"
                class="wb-passive-badge"
                :class="
                  p.tier === 'rainbow'
                    ? 'wb-passive-rainbow'
                    : p.tier === 'gold'
                      ? 'wb-passive-gold'
                      : p.tier === 'negative'
                        ? 'wb-passive-negative'
                        : 'wb-passive-white'
                "
              >
                {{ tierMeta(p.tier).label }}
              </n-tag>
              <Check v-if="selectedIds.includes(p.id)" :size="14" style="color: var(--wb-accent);" />
              <Lock v-else-if="isFull" :size="13" style="color: var(--wb-dim);" />
            </div>
          </div>

          <div class="wb-muted" style="font-size: 12px; line-height: 1.4;">
            {{ stripUeRichText(lang === 'zh' ? p.descZh : (p.descEn || p.descZh)) }}
          </div>

          <div v-if="(ownedPassiveCounts[p.id] ?? 0) > 0" style="font-size: 11px; color: var(--wb-emerald);">
            {{ isZh ? `当前存档持有 ${ownedPassiveCounts[p.id]} 只帕鲁带有此词条` : `Owned by ${ownedPassiveCounts[p.id]} Pal(s) in box` }}
          </div>
          <div v-else style="font-size: 11px; color: var(--wb-dim);">
            {{ isZh ? '当前存档暂未持有此词条' : 'Not currently owned in box' }}
          </div>
        </button>
      </div>

      <div style="display: flex; justify-content: flex-end; gap: 8px; padding-top: 4px; border-top: 1px solid var(--wb-border);">
        <n-button type="info" size="small" @click="emit('update:show', false)">
          {{ isZh ? `完成（已选 ${selectedIds.length}/${maxCount}）` : `Done (${selectedIds.length}/${maxCount})` }}
        </n-button>
      </div>
    </div>
  </n-modal>
</template>
