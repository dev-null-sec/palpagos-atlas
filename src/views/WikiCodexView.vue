<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NCard, NEmpty, NInput, NModal, NPagination, NRadioButton, NRadioGroup, NSwitch, NTabs, NTabPane, NTag } from 'naive-ui';
import {
  Compass,
  GitFork,
  LocateFixed,
  Search,
  Sparkles,
  Swords,
} from 'lucide-vue-next';
import type { ActiveSkillDef, GameDataBundle, PalElementType, PalSpecies, PassiveRankTier, WorkSuitabilityType } from '@/contracts/game-data';
import type { ParsedPalInstance, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import { buildSpeciesLookup } from '@/workers/base-audit.core';
import { formatPalContainerLabel, formatSpeciesDisplayName, stripUeRichText } from '@/utils/display-names';
import { ELEMENT_META, WORK_META, getElementIcon, getElementLabel, getWorkIcon, getWorkLabel } from '@/utils/work-icons';
import PalAvatar from '@/components/PalAvatar.vue';
import PassiveBadge from '@/components/PassiveBadge.vue';

const props = defineProps<{
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  gameData: GameDataBundle;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'breed-target', speciesId: string): void;
  (e: 'locate-boss', speciesId: string): void;
  (e: 'locate-pal', pal: ParsedPalInstance): void;
}>();

const subTab = ref<'paldex' | 'skills'>('paldex');
const speciesMap = computed(() => buildSpeciesLookup(props.gameData.species));
const passiveMap = computed(() => new Map(props.gameData.passives.map((p) => [p.id, p])));
const activeSkillMap = computed(() => new Map((props.gameData.activeSkills ?? []).map((s) => [s.id, s])));

const ownedBySpecies = computed(() => {
  const map = new Map<string, ParsedPalInstance[]>();
  for (const p of props.save.pals) {
    const canon = speciesMap.value.get(p.speciesId)?.id ?? p.speciesId;
    const arr = map.get(canon);
    if (arr) arr.push(p);
    else map.set(canon, [p]);
  }
  return map;
});

const captureMapLower = computed(() => {
  const m = new Map<string, number>();
  for (const [k, v] of Object.entries(props.player.palCaptureCounts)) {
    m.set(k.toLowerCase(), v);
  }
  return m;
});

function getCaptureCount(speciesId: string): number {
  return props.player.palCaptureCounts[speciesId] ?? captureMapLower.value.get(speciesId.toLowerCase()) ?? 0;
}

const bossSpeciesSet = computed(() => {
  const set = new Set<string>();
  for (const m of props.gameData.markers) {
    if (m.type === 'field_boss' && m.speciesId) set.add(m.speciesId.toLowerCase());
  }
  return set;
});

// ======================== 1. 帕鲁全图鉴 ========================
const palSearch = ref('');
const palElementFilter = ref<PalElementType | 'all'>('all');
const palWorkFilter = ref<WorkSuitabilityType | 'all'>('all');
const palIncompleteTwelveOnly = ref(false);
const selectedSpecies = ref<PalSpecies | null>(props.gameData.species[0] ?? null);
const showPalDetailModal = ref(false);

const paldexPage = ref(1);
const PALDEX_PAGE_SIZE = 36;

const ELEMENT_KEYS = Object.keys(ELEMENT_META) as PalElementType[];
const WORK_KEYS = (Object.keys(WORK_META) as WorkSuitabilityType[]).filter((w) => w !== 'OilExtraction');

const filteredSpecies = computed(() => {
  const kw = palSearch.value.trim().toLowerCase();
  return props.gameData.species.filter((sp) => {
    if (palElementFilter.value !== 'all' && !sp.elements.includes(palElementFilter.value)) return false;
    if (palWorkFilter.value !== 'all' && !(sp.workSuitability[palWorkFilter.value] ?? 0)) return false;
    if (palIncompleteTwelveOnly.value && getCaptureCount(sp.id) >= 12) return false;
    if (!kw) return true;
    return `${sp.zukanIndex} ${sp.id} ${sp.nameZh} ${sp.nameEn} ${sp.partnerSkillNameZh ?? ''}`
      .toLowerCase()
      .includes(kw);
  });
});

const pagedSpecies = computed(() => {
  const maxPage = Math.max(1, Math.ceil(filteredSpecies.value.length / PALDEX_PAGE_SIZE));
  const cur = Math.min(paldexPage.value, maxPage);
  const start = (cur - 1) * PALDEX_PAGE_SIZE;
  return filteredSpecies.value.slice(start, start + PALDEX_PAGE_SIZE);
});

function openPalDetail(sp: PalSpecies) {
  selectedSpecies.value = sp;
  showPalDetailModal.value = true;
}

function getPalBestStats(spId: string) {
  const list = ownedBySpecies.value.get(spId) ?? [];
  let maxIv = 0;
  for (const p of list) {
    const avg = Math.round((p.ivs.hp + Math.max(p.ivs.shot, p.ivs.melee) + p.ivs.defense) / 3);
    if (avg > maxIv) maxIv = avg;
  }
  return { count: list.length, maxIv, list };
}

// ======================== 2. 被动词条 & 主动技能（含果实与可学帕鲁反查） ========================
const skillSubMode = ref<'passive' | 'active'>('passive');
const passiveSearch = ref('');
const passiveTierFilter = ref<'all' | PassiveRankTier>('all');
const focusedPassiveId = ref<string>(props.gameData.passives[0]?.id ?? '');

const filteredPassives = computed(() => {
  const kw = passiveSearch.value.trim().toLowerCase();
  return props.gameData.passives.filter((p) => {
    if (passiveTierFilter.value !== 'all' && p.tier !== passiveTierFilter.value) return false;
    if (!kw) return true;
    return `${p.nameZh} ${p.nameEn} ${p.descZh} ${p.id}`.toLowerCase().includes(kw);
  });
});

const palsWithFocusedPassive = computed(() => {
  if (!focusedPassiveId.value) return [];
  return props.save.pals.filter((p) => p.passiveIds.includes(focusedPassiveId.value)).slice(0, 40);
});

const activeSearch = ref('');
const activeElementFilter = ref<PalElementType | 'all'>('all');
const activeFruitOnly = ref(false);
const activeSkillPage = ref(1);
const ACTIVE_PAGE_SIZE = 36;
const selectedActiveSkill = ref<ActiveSkillDef | null>(null);

const filteredActiveSkills = computed<ActiveSkillDef[]>(() => {
  const kw = activeSearch.value.trim().toLowerCase();
  return (props.gameData.activeSkills ?? [])
    .filter((s) => {
      if (activeElementFilter.value !== 'all' && s.element !== activeElementFilter.value) return false;
      if (activeFruitOnly.value && !s.hasSkillFruit) return false;
      if (!kw) return true;
      return `${s.nameZh} ${s.nameEn} ${s.descZh} ${s.id}`.toLowerCase().includes(kw);
    })
    .sort((a, b) => b.power - a.power);
});

const pagedActiveSkills = computed(() => {
  const maxPage = Math.max(1, Math.ceil(filteredActiveSkills.value.length / ACTIVE_PAGE_SIZE));
  const cur = Math.min(activeSkillPage.value, maxPage);
  const start = (cur - 1) * ACTIVE_PAGE_SIZE;
  return filteredActiveSkills.value.slice(start, start + ACTIVE_PAGE_SIZE);
});

watch([activeSearch, activeElementFilter, activeFruitOnly], () => {
  activeSkillPage.value = 1;
});

const learnersOfSelectedSkill = computed(() => {
  const sk = selectedActiveSkill.value;
  if (!sk) return [];
  const out: Array<{ sp: PalSpecies; level: number }> = [];
  for (const sp of props.gameData.species) {
    const hit = sp.learnset?.find((ls) => ls.skillId === sk.id);
    if (hit) out.push({ sp, level: hit.level });
  }
  return out.sort((a, b) => a.level - b.level);
});
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <div>
        <h1 class="wb-page-title">帕鲁图鉴与词条百科</h1>
        <p class="wb-page-sub">
          全游戏 {{ gameData.species.length }} 种帕鲁图鉴、{{ gameData.passives.length }} 条实机帕鲁词条与 {{ gameData.activeSkills?.length ?? 0 }} 个主动技能果实，实时联动你的存档持宠状态
        </p>
      </div>
      <div style="display: flex; gap: 8px; flex-wrap: wrap;">
        <span class="wb-pill-stat">{{ gameData.species.length }} 物种</span>
        <span class="wb-pill-stat">{{ gameData.passives.length }} 纯帕鲁词条</span>
        <span class="wb-pill-stat">{{ gameData.activeSkills?.length ?? 0 }} 主动技能</span>
      </div>
    </div>

    <n-tabs v-model:value="subTab" type="segment" animated>
      <!-- Tab 1: 帕鲁全图鉴 -->
      <n-tab-pane name="paldex" :tab="`帕鲁全图鉴 (${filteredSpecies.length})`">
        <div class="wb-card" style="padding: 12px 14px; margin-bottom: 14px; display: flex; flex-direction: column; gap: 10px;">
          <div style="display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between;">
            <n-input
              v-model:value="palSearch"
              size="small"
              clearable
              style="width: 280px;"
              placeholder="搜名称 / 编号 / 伙伴技能..."
              @update:value="paldexPage = 1"
            >
              <template #prefix><Search :size="13" /></template>
            </n-input>
            <div style="display: flex; align-items: center; gap: 12px;">
              <label
                style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer; user-select: none;"
                @click="palIncompleteTwelveOnly = !palIncompleteTwelveOnly; paldexPage = 1"
              >
                <n-switch :value="palIncompleteTwelveOnly" size="small" @update:value="(v) => { palIncompleteTwelveOnly = v; paldexPage = 1; }" @click.stop />
                <span class="wb-muted" style="font-size: 12px;">仅看未满 12 捕</span>
              </label>
              <n-button
                v-if="palElementFilter !== 'all' || palWorkFilter !== 'all' || palSearch || palIncompleteTwelveOnly"
                size="tiny"
                quaternary
                type="info"
                @click="palElementFilter = 'all'; palWorkFilter = 'all'; palSearch = ''; palIncompleteTwelveOnly = false; paldexPage = 1;"
              >
                重置筛选
              </n-button>
            </div>
          </div>

          <div style="display: flex; align-items: center; gap: 8px;">
            <span class="wb-muted" style="font-size: 11.5px; min-width: 34px; flex-shrink: 0;">属性</span>
            <div class="wb-chip-strip" style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px; flex: 1; min-width: 0;">
              <button
                type="button"
                class="wb-layer-chip"
                :class="{ 'is-active': palElementFilter === 'all' }"
                style="padding: 3px 9px; font-size: 11.5px;"
                @click="palElementFilter = 'all'; paldexPage = 1"
              >
                全部
              </button>
              <button
                v-for="el in ELEMENT_KEYS"
                :key="el"
                type="button"
                class="wb-layer-chip"
                :class="{ 'is-active': palElementFilter === el }"
                style="padding: 3px 9px; font-size: 11.5px;"
                @click="palElementFilter = palElementFilter === el ? 'all' : el; paldexPage = 1"
              >
                <img :src="getElementIcon(el)" alt="" style="width: 14px; height: 14px;" />
                <span>{{ getElementLabel(el, lang) }}</span>
              </button>
            </div>
          </div>

          <div style="display: flex; align-items: center; gap: 8px;">
            <span class="wb-muted" style="font-size: 11.5px; min-width: 34px; flex-shrink: 0;">工种</span>
            <div class="wb-chip-strip" style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px; flex: 1; min-width: 0;">
              <button
                type="button"
                class="wb-layer-chip"
                :class="{ 'is-active': palWorkFilter === 'all' }"
                style="padding: 3px 9px; font-size: 11.5px;"
                @click="palWorkFilter = 'all'; paldexPage = 1"
              >
                全部
              </button>
              <button
                v-for="wk in WORK_KEYS"
                :key="wk"
                type="button"
                class="wb-layer-chip"
                :class="{ 'is-active': palWorkFilter === wk }"
                style="padding: 3px 9px; font-size: 11.5px;"
                @click="palWorkFilter = palWorkFilter === wk ? 'all' : wk; paldexPage = 1"
              >
                <img :src="getWorkIcon(wk)" alt="" style="width: 14px; height: 14px;" />
                <span>{{ getWorkLabel(wk, lang) }}</span>
              </button>
            </div>
          </div>
        </div>

        <div class="wb-card-grid-4">
          <n-card
            v-for="sp in pagedSpecies"
            :key="sp.id"
            size="small"
            style="cursor: pointer; transition: border-color 0.15s ease;"
            @click="openPalDetail(sp)"
          >
            <div style="display: flex; gap: 10px; align-items: center;">
              <PalAvatar :species="sp" :species-id="sp.id" :size="48" :show-element="false" />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 4px;">
                  <strong style="font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                    #{{ sp.zukanIndex }} {{ sp.nameZh }}
                  </strong>
                  <div style="display: inline-flex; gap: 3px; flex-shrink: 0;">
                    <img
                      v-for="el in sp.elements"
                      :key="el"
                      :src="getElementIcon(el)"
                      :title="getElementLabel(el, lang)"
                      style="width: 16px; height: 16px;"
                    />
                  </div>
                </div>
                <div style="display: flex; gap: 4px; flex-wrap: wrap; margin-top: 4px;">
                  <span
                    v-for="(lv, wk) in sp.workSuitability"
                    :key="wk"
                    style="display: inline-flex; align-items: center; gap: 2px; font-size: 11px; color: #cbd5e1; background: rgba(148,163,184,0.1); padding: 1px 5px; border-radius: 4px;"
                  >
                    <img :src="getWorkIcon(String(wk))" style="width: 12px; height: 12px;" />
                    {{ lv }}
                  </span>
                </div>
                <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 6px; font-size: 11px;">
                  <span
                    class="tabular-nums"
                    :style="{ color: getCaptureCount(sp.id) >= 12 ? '#6ee7b7' : '#fcd34d' }"
                  >
                    捕获 {{ Math.min(12, getCaptureCount(sp.id)) }}/12
                  </span>
                  <span class="wb-muted tabular-nums">
                    {{
                      getPalBestStats(sp.id).count > 0
                        ? `箱内 ${getPalBestStats(sp.id).count}只 · IV ${getPalBestStats(sp.id).maxIv}`
                        : '箱内暂无'
                    }}
                  </span>
                </div>
              </div>
            </div>
          </n-card>
        </div>

        <div v-if="filteredSpecies.length > PALDEX_PAGE_SIZE" style="display: flex; justify-content: center; margin-top: 14px;">
          <n-pagination
            v-model:page="paldexPage"
            :page-size="PALDEX_PAGE_SIZE"
            :item-count="filteredSpecies.length"
            size="small"
          />
        </div>
      </n-tab-pane>

      <!-- Tab 2: 词条与技能果实百科 -->
      <n-tab-pane name="skills" tab="词条与技能果实百科">
        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 12px;">
          <n-radio-group v-model:value="skillSubMode" size="small">
            <n-radio-button value="passive">被动词条 ({{ gameData.passives.length }})</n-radio-button>
            <n-radio-button value="active">主动技能与果实 ({{ gameData.activeSkills?.length ?? 0 }})</n-radio-button>
          </n-radio-group>
        </div>

        <!-- 2A. 被动词条 + 仓库反查 -->
        <div v-if="skillSubMode === 'passive'" class="wb-card-grid-2" style="align-items: start;">
          <n-card title="纯帕鲁词条图鉴（已剔除装备与废案，点击反查持宠）" size="small" class="wb-card" :bordered="false">
            <div style="display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; align-items: center;">
              <n-input v-model:value="passiveSearch" size="small" clearable style="flex: 1; min-width: 160px;" placeholder="搜词条名或效果..." />
              <n-radio-group v-model:value="passiveTierFilter" size="small">
                <n-radio-button value="all">全部</n-radio-button>
                <n-radio-button value="rainbow">虹色</n-radio-button>
                <n-radio-button value="gold">金色</n-radio-button>
                <n-radio-button value="white">白色</n-radio-button>
                <n-radio-button value="negative">负面</n-radio-button>
              </n-radio-group>
            </div>
            <div style="max-height: 500px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px;">
              <div
                v-for="p in filteredPassives"
                :key="p.id"
                style="padding: 8px 10px; border-radius: 8px; cursor: pointer; border: 1px solid var(--wb-border); background: var(--wb-surface-2); transition: all 0.14s ease;"
                :style="focusedPassiveId === p.id ? { borderColor: 'rgba(45, 212, 191, 0.72)', background: 'rgba(45, 212, 191, 0.14)', boxShadow: '0 0 0 1px rgba(45, 212, 191, 0.25) inset' } : {}"
                @click="focusedPassiveId = p.id"
              >
                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <PassiveBadge :skill-id="p.id" :skill-map="passiveMap" :lang="lang" />
                  <span class="wb-muted" style="font-size: 11px;">{{ p.id }}</span>
                </div>
                <div class="wb-muted" style="font-size: 11.5px; margin-top: 4px;">
                  {{ stripUeRichText(p.descZh) }}
                </div>
              </div>
            </div>
          </n-card>

          <n-card :title="`实档持有此词条的帕鲁 (${palsWithFocusedPassive.length})`" size="small" class="wb-card" :bordered="false">
            <n-empty v-if="palsWithFocusedPassive.length === 0" description="当前存档仓库内暂未找到携带该词条的帕鲁" />
            <div v-else style="display: flex; flex-direction: column; gap: 8px; max-height: 540px; overflow-y: auto;">
              <div
                v-for="pal in palsWithFocusedPassive"
                :key="pal.instanceId"
                style="display: flex; justify-content: space-between; align-items: center; padding: 8px 10px; border-radius: 8px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);"
              >
                <div style="display: flex; align-items: center; gap: 8px;">
                  <PalAvatar :species="speciesMap.get(pal.speciesId)" :species-id="pal.speciesId" :size="32" />
                  <div>
                    <strong style="font-size: 13px;">{{ formatSpeciesDisplayName(pal.speciesId, speciesMap, lang) }}</strong>
                    <div class="wb-muted" style="font-size: 11.5px;">
                      Lv.{{ pal.level }} · {{ formatPalContainerLabel(pal.location, lang) }}
                    </div>
                  </div>
                </div>
                <n-button size="tiny" secondary type="info" @click="emit('locate-pal', pal)">
                  <template #icon><LocateFixed :size="12" /></template>
                  在帕鲁箱定位
                </n-button>
              </div>
            </div>
          </n-card>
        </div>

        <!-- 2B. 主动技能与技能果实（全量分页 + 点击反查可学物种） -->
        <div v-else>
          <div class="wb-card" style="padding: 12px 14px; margin-bottom: 12px; display: flex; flex-direction: column; gap: 10px;">
            <div style="display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between;">
              <n-input v-model:value="activeSearch" size="small" clearable style="width: 260px;" placeholder="搜技能名或说明..." />
              <label
                style="display: inline-flex; align-items: center; gap: 6px; cursor: pointer; user-select: none;"
                @click="activeFruitOnly = !activeFruitOnly"
              >
                <n-switch :value="activeFruitOnly" size="small" @update:value="(v) => (activeFruitOnly = v)" @click.stop />
                <span class="wb-muted" style="font-size: 12px;">仅看技能果实可学</span>
              </label>
            </div>
            <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px;">
              <button
                type="button"
                class="wb-layer-chip"
                :class="{ 'is-active': activeElementFilter === 'all' }"
                style="padding: 3px 9px; font-size: 11.5px;"
                @click="activeElementFilter = 'all'"
              >
                全部属性
              </button>
              <button
                v-for="el in ELEMENT_KEYS"
                :key="el"
                type="button"
                class="wb-layer-chip"
                :class="{ 'is-active': activeElementFilter === el }"
                style="padding: 3px 9px; font-size: 11.5px;"
                @click="activeElementFilter = activeElementFilter === el ? 'all' : el"
              >
                <img :src="getElementIcon(el)" alt="" style="width: 14px; height: 14px;" />
                <span>{{ getElementLabel(el, lang) }}</span>
              </button>
            </div>
          </div>

          <div class="wb-card-grid-3">
            <n-card
              v-for="sk in pagedActiveSkills"
              :key="sk.id"
              size="small"
              style="cursor: pointer;"
              @click="selectedActiveSkill = sk"
            >
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                <span style="display: inline-flex; align-items: center; gap: 6px;">
                  <img v-if="sk.element !== 'None'" :src="getElementIcon(sk.element)" style="width: 16px; height: 16px;" />
                  <strong style="font-size: 13.5px;">{{ sk.nameZh }}</strong>
                </span>
                <div style="display: inline-flex; gap: 4px;">
                  <n-tag v-if="sk.hasSkillFruit" size="tiny" type="success" :bordered="false">果实可学</n-tag>
                  <n-tag v-if="sk.isUnique" size="tiny" type="warning" :bordered="false">专属技</n-tag>
                </div>
              </div>
              <div class="wb-muted tabular-nums" style="font-size: 11.5px; margin-top: 5px;">
                威力 {{ sk.power }} · CT {{ sk.cooldown }}s
              </div>
              <div class="wb-muted" style="font-size: 11.5px; margin-top: 4px; line-height: 1.4;">
                {{ stripUeRichText(sk.descZh) }}
              </div>
            </n-card>
          </div>

          <div v-if="filteredActiveSkills.length > ACTIVE_PAGE_SIZE" style="display: flex; justify-content: center; margin-top: 14px;">
            <n-pagination
              v-model:page="activeSkillPage"
              :page-size="ACTIVE_PAGE_SIZE"
              :item-count="filteredActiveSkills.length"
              size="small"
            />
          </div>
        </div>
      </n-tab-pane>
    </n-tabs>

    <!-- 主动技能可学帕鲁反查弹窗 -->
    <n-modal
      :show="selectedActiveSkill !== null"
      preset="card"
      style="width: min(620px, 94vw);"
      :title="selectedActiveSkill ? `${selectedActiveSkill.nameZh} · 升级习得物种` : ''"
      @update:show="(v) => { if (!v) selectedActiveSkill = null; }"
    >
      <div v-if="selectedActiveSkill" style="display: flex; flex-direction: column; gap: 12px;">
        <div class="wb-muted" style="font-size: 12.5px; line-height: 1.5;">
          威力 {{ selectedActiveSkill.power }} · 冷却 {{ selectedActiveSkill.cooldown }}s ·
          {{ selectedActiveSkill.hasSkillFruit ? '可通过技能果实直接学习' : '无对应技能果实，需靠物种自带或配种遗传' }}
        </div>
        <div class="wb-muted" style="font-size: 12.5px;">{{ stripUeRichText(selectedActiveSkill.descZh) }}</div>
        <div v-if="learnersOfSelectedSkill.length === 0" class="wb-muted">暂无常规图鉴物种通过升级习得该技能。</div>
        <div v-else style="display: grid; grid-template-columns: repeat(auto-fill, minmax(175px, 1fr)); gap: 8px; max-height: 360px; overflow-y: auto;">
          <div
            v-for="row in learnersOfSelectedSkill"
            :key="row.sp.id"
            style="display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 8px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); cursor: pointer;"
            @click="selectedActiveSkill = null; openPalDetail(row.sp)"
          >
            <PalAvatar :species="row.sp" :species-id="row.sp.id" :size="30" :show-element="false" />
            <div style="min-width: 0;">
              <div style="font-size: 12.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                {{ row.sp.nameZh }}
              </div>
              <div class="wb-muted tabular-nums" style="font-size: 11px;">Lv.{{ row.level }} 习得</div>
            </div>
          </div>
        </div>
      </div>
    </n-modal>

    <!-- 帕鲁全图鉴详情弹窗 -->
    <n-modal
      v-model:show="showPalDetailModal"
      preset="card"
      style="width: min(760px, 94vw);"
      :title="selectedSpecies ? `#${selectedSpecies.zukanIndex} ${selectedSpecies.nameZh}` : ''"
    >
      <div v-if="selectedSpecies" style="display: flex; flex-direction: column; gap: 14px;">
        <div style="display: flex; gap: 14px; align-items: center; flex-wrap: wrap;">
          <PalAvatar :species="selectedSpecies" :species-id="selectedSpecies.id" :size="68" />
          <div style="flex: 1; min-width: 220px;">
            <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap;">
              <span v-for="el in selectedSpecies.elements" :key="el" class="wb-pill-stat">
                <img :src="getElementIcon(el)" style="width: 14px; height: 14px;" />
                {{ getElementLabel(el, lang) }}
              </span>
              <span class="wb-pill-stat tabular-nums">配种值 {{ selectedSpecies.combiRank }}</span>
              <span class="wb-pill-stat tabular-nums">
                12捕 {{ Math.min(12, getCaptureCount(selectedSpecies.id)) }}/12
              </span>
            </div>
            <div class="wb-muted tabular-nums" style="font-size: 12px; margin-top: 8px;">
              血量 {{ selectedSpecies.baseHp ?? '--' }} · 攻击 {{ selectedSpecies.baseAttack ?? '--' }} · 防御 {{ selectedSpecies.baseDefense ?? '--' }} · 食量 {{ selectedSpecies.foodAmount }}
            </div>
          </div>
          <div style="display: flex; gap: 6px; flex-wrap: wrap;">
            <n-button size="small" type="primary" secondary @click="showPalDetailModal = false; emit('breed-target', selectedSpecies.id)">
              <template #icon><GitFork :size="13" /></template>
              算配种路线
            </n-button>
            <n-button
              v-if="bossSpeciesSet.has(selectedSpecies.id.toLowerCase())"
              size="small"
              type="info"
              secondary
              @click="showPalDetailModal = false; emit('locate-boss', selectedSpecies.id)"
            >
              <template #icon><Compass :size="13" /></template>
              在地图看头目
            </n-button>
          </div>
        </div>

        <div style="padding: 10px 12px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border);">
          <div style="display: flex; align-items: center; gap: 6px; font-weight: 600; font-size: 13px;">
            <Sparkles :size="14" style="color: #f5b942;" />
            伙伴技能：{{ selectedSpecies.partnerSkillNameZh || '--' }}
          </div>
          <div class="wb-muted" style="font-size: 12px; margin-top: 4px; line-height: 1.5;">
            {{ stripUeRichText(selectedSpecies.partnerSkillDescZh) }}
          </div>
        </div>

        <div v-if="(selectedSpecies.learnset?.length ?? 0) > 0">
          <div style="font-size: 12.5px; font-weight: 600; margin-bottom: 6px; display: flex; align-items: center; gap: 6px;">
            <Swords :size="14" style="color: #fb7185;" />
            升级可学主动技能
          </div>
          <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(195px, 1fr)); gap: 6px;">
            <div
              v-for="ls in selectedSpecies.learnset"
              :key="ls.skillId"
              style="padding: 6px 8px; border-radius: 8px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); font-size: 12px;"
            >
              <div style="display: flex; justify-content: space-between; align-items: center;">
                <span style="display: inline-flex; align-items: center; gap: 4px;">
                  <img
                    v-if="activeSkillMap.get(ls.skillId)?.element && activeSkillMap.get(ls.skillId)?.element !== 'None'"
                    :src="getElementIcon(activeSkillMap.get(ls.skillId)!.element as PalElementType)"
                    style="width: 13px; height: 13px;"
                  />
                  <strong>{{ activeSkillMap.get(ls.skillId)?.nameZh ?? ls.skillId }}</strong>
                </span>
                <span class="wb-muted tabular-nums">Lv.{{ ls.level }}</span>
              </div>
              <div v-if="activeSkillMap.get(ls.skillId)" class="wb-muted tabular-nums" style="font-size: 11px; margin-top: 2px;">
                威力 {{ activeSkillMap.get(ls.skillId)!.power }} · CT {{ activeSkillMap.get(ls.skillId)!.cooldown }}s
              </div>
            </div>
          </div>
        </div>

        <div v-if="getPalBestStats(selectedSpecies.id).count > 0">
          <div style="font-size: 12.5px; font-weight: 600; margin-bottom: 6px;">
            实档持有列表 ({{ getPalBestStats(selectedSpecies.id).count }} 只)
          </div>
          <div style="display: flex; flex-direction: column; gap: 6px; max-height: 180px; overflow-y: auto;">
            <div
              v-for="pal in getPalBestStats(selectedSpecies.id).list.slice(0, 12)"
              :key="pal.instanceId"
              style="display: flex; justify-content: space-between; align-items: center; padding: 6px 10px; border-radius: 8px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); font-size: 12px;"
            >
              <span>
                Lv.{{ pal.level }} · {{ formatPalContainerLabel(pal.location, lang) }} · IV {{ pal.ivs.hp }}/{{ Math.max(pal.ivs.shot, pal.ivs.melee) }}/{{ pal.ivs.defense }}
                <span v-if="pal.awakeningTier > 0" style="color: #fcd34d;"> · 觉醒+{{ pal.awakeningTier }}</span>
              </span>
              <n-button size="tiny" secondary type="info" @click="showPalDetailModal = false; emit('locate-pal', pal)">
                <template #icon><LocateFixed :size="12" /></template>
                高亮定位
              </n-button>
            </div>
          </div>
        </div>
      </div>
    </n-modal>
  </div>
</template>
