<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NProgress, NSpace, NTag, NTooltip } from 'naive-ui';
import { ArrowRight, CheckCircle2, ShieldAlert } from 'lucide-vue-next';
import type { GameDataBundle } from '@/contracts/game-data';
import type { ParsedPalInstance, ParsedSaveContract } from '@/contracts/save-schema';
import { auditSupremeBossReadiness } from '@/services/workbench-engine';
import { buildSpeciesLookup } from '@/workers/base-audit.core';
import { formatSpeciesDisplayName } from '@/utils/display-names';
import { getElementIcon, getElementLabel } from '@/utils/work-icons';
import {
  DROP_BOOST_STRIP,
  TEAM_PRESETS,
  TEAM_TRACK_META,
  type TeamFlexOption,
  type TeamMemberPreset,
  type TeamPreset,
  type TeamTrack,
} from '@/data/team-presets';
import { ACTIVE_SKILL_META_MAP } from '@/data/skill-meta';
import PassiveBadge from '@/components/PassiveBadge.vue';
import PalAvatar from '@/components/PalAvatar.vue';
import PalElementIcons from '@/components/PalElementIcons.vue';

const props = defineProps<{
  save: ParsedSaveContract;
  gameData: GameDataBundle;
  initialSubTab?: 'teams' | 'supreme';
  navigationTick?: number;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'locate-pal', pal: ParsedPalInstance): void;
  (e: 'breed-with-passives', payload: { speciesId: string; passiveIds: string[] }): void;
  (e: 'breed-utility-preset', speciesId: string): void;
  (e: 'lookup-species', speciesId: string): void;
  (e: 'open-skill-guide'): void;
}>();

const activeSubTab = ref<'teams' | 'supreme'>(props.initialSubTab || 'teams');
const selectedTeamId = ref<string>(TEAM_PRESETS[0]?.id ?? '');
const selectedFlexBySlot = ref<Record<string, string>>({});
const selectedBossId = ref(props.gameData.supremeBosses[0]?.id ?? '');

watch(
  () => [props.initialSubTab, props.navigationTick],
  () => {
    if (props.initialSubTab) activeSubTab.value = props.initialSubTab;
  },
  { immediate: true }
);

const speciesMap = computed(() => buildSpeciesLookup(props.gameData.species));
const passiveMap = computed(() => new Map(props.gameData.passives.map((p) => [p.id, p])));
const activeSkillMap = computed(() => {
  const map = new Map<
    string,
    { id: string; nameZh: string; nameEn: string; element: string; power: number; cooldown: number; hasSkillFruit?: boolean; isUnique?: boolean }
  >();
  for (const s of props.gameData.activeSkills ?? []) {
    map.set(s.id, s);
    map.set(s.id.toLowerCase(), s);
  }
  return map;
});

function formatActiveSkillName(rawId: string): string {
  const clean = rawId.replace(/^EPalWazaID::/i, '').trim();
  const hit = activeSkillMap.value.get(clean) ?? activeSkillMap.value.get(clean.toLowerCase());
  if (!hit) return clean;
  return props.lang === 'zh' ? hit.nameZh : hit.nameEn;
}

function skillSourceTag(skId: string): { code: string; label: string; cls: string } {
  const sk = activeSkillMap.value.get(skId);
  if (sk?.isUnique) return { code: '专', label: '专属技能（建议保留）', cls: 'is-uniq' };
  if (sk?.hasSkillFruit) return { code: '果', label: '技能果实直学（无需配种遗传）', cls: 'is-fruit' };
  return { code: '遗', label: '无对应果实（需自带或配种遗传）', cls: 'is-gen' };
}

function getSkillMetaVerdict(skId: string): string {
  return ACTIVE_SKILL_META_MAP.get(skId)?.verdictZh ?? '';
}

const ownedPalsByCanonical = computed(() => {
  const map = new Map<string, ParsedPalInstance[]>();
  for (const p of props.save.pals) {
    const canon = speciesMap.value.get(p.speciesId)?.id ?? p.speciesId;
    const arr = map.get(canon);
    if (arr) arr.push(p);
    else map.set(canon, [p]);
  }
  for (const arr of map.values()) {
    arr.sort((a, b) => {
      if (b.condensationStar !== a.condensationStar) return b.condensationStar - a.condensationStar;
      if (b.level !== a.level) return b.level - a.level;
      const ivA = a.ivs.hp + Math.max(a.ivs.shot, a.ivs.melee) + a.ivs.defense;
      const ivB = b.ivs.hp + Math.max(b.ivs.shot, b.ivs.melee) + b.ivs.defense;
      return ivB - ivA;
    });
  }
  return map;
});

function resolveActiveMember(teamId: string, index: number, member: TeamMemberPreset) {
  const flexKey = `${teamId}:${index}`;
  const chosenId = selectedFlexBySlot.value[flexKey];
  const flexList = member.flexOptions ?? [];
  const chosenFlex: TeamFlexOption | undefined =
    flexList.length > 0
      ? flexList.find((o) => o.speciesId === chosenId) ?? flexList[0]
      : undefined;
  return {
    flexKey,
    flexOptions: flexList,
    speciesId: chosenFlex?.speciesId ?? member.speciesId,
    passiveIds: chosenFlex?.passiveIds ?? member.passiveIds,
    activeSkillIds: chosenFlex?.activeSkillIds ?? member.activeSkillIds,
    whyZh: chosenFlex?.whyZh ?? member.whyZh,
    mustCondenseStar: chosenFlex?.mustCondenseStar ?? member.mustCondenseStar ?? 4,
  };
}

function selectFlexOption(flexKey: string, speciesId: string) {
  selectedFlexBySlot.value = {
    ...selectedFlexBySlot.value,
    [flexKey]: speciesId,
  };
}

function resolveTeamOwnership(team: TeamPreset) {
  const cursor = new Map<string, number>();
  let readySlots = 0;
  let fourStarSlots = 0;
  let coreSlots = 0;
  let coreReady = 0;
  const slots = team.members.map((member, index) => {
    const resolved = resolveActiveMember(team.id, index, member);
    const isFlex = resolved.flexOptions.length > 0;
    const list = ownedPalsByCanonical.value.get(resolved.speciesId) ?? [];
    const idx = cursor.get(resolved.speciesId) ?? 0;
    cursor.set(resolved.speciesId, idx + 1);
    const assigned = list[idx] ?? null;
    if (assigned) readySlots += 1;
    if (assigned && assigned.condensationStar >= resolved.mustCondenseStar) fourStarSlots += 1;
    if (!isFlex) {
      coreSlots += 1;
      if (assigned) coreReady += 1;
    }
    return {
      index,
      member,
      isFlex,
      flexKey: resolved.flexKey,
      flexOptions: resolved.flexOptions.map((opt) => ({
        ...opt,
        species: speciesMap.value.get(opt.speciesId),
        ownedCount: (ownedPalsByCanonical.value.get(opt.speciesId) ?? []).length,
      })),
      activeSpeciesId: resolved.speciesId,
      activePassiveIds: resolved.passiveIds,
      activeSkillIds: resolved.activeSkillIds,
      activeWhyZh: resolved.whyZh,
      mustCondenseStar: resolved.mustCondenseStar,
      species: speciesMap.value.get(resolved.speciesId),
      assignedPal: assigned,
      totalOwnedOfSpecies: list.length,
    };
  });
  return {
    team,
    slots,
    readySlots,
    fourStarSlots,
    coreSlots,
    coreReady,
    flexSlotCount: team.members.length - coreSlots,
    totalSlots: team.members.length,
  };
}

const teamEvaluations = computed(() => TEAM_PRESETS.map((t) => resolveTeamOwnership(t)));
const groupedTeamEvaluations = computed(() =>
  (['human', 'pal'] as TeamTrack[]).map((track) => ({
    track,
    meta: TEAM_TRACK_META[track],
    items: teamEvaluations.value.filter((ev) => ev.team.track === track),
  }))
);
const activeTeamEval = computed(
  () => teamEvaluations.value.find((e) => e.team.id === selectedTeamId.value) ?? teamEvaluations.value[0]
);

const doubleDropEntries = computed(() => DROP_BOOST_STRIP.filter((d) => d.isDoubleStack));
const singleDropEntries = computed(() => DROP_BOOST_STRIP.filter((d) => !d.isDoubleStack));

const supremeAudit = computed(() => {
  const boss =
    props.gameData.supremeBosses.find((b) => b.id === selectedBossId.value) ??
    props.gameData.supremeBosses[0];
  if (!boss) return null;
  return auditSupremeBossReadiness(boss, props.save.pals, {
    species: props.gameData.species,
    passives: props.gameData.passives,
  });
});
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <h1 class="wb-page-title">配队与「霸」备战</h1>
      <div class="wb-inline-metrics">
        <span><b>{{ TEAM_PRESETS.length }}</b> 套成套体系</span>
        <span class="wb-sep">·</span>
        <span><b>{{ gameData.supremeBosses.length }}</b> 终局首领体检</span>
        <span class="wb-sep">·</span>
        <span>仓库 <b>{{ save.pals.length }}</b> 只对照</span>
      </div>
    </div>

    <div class="wb-subtabs" role="tablist">
      <button
        type="button"
        role="tab"
        class="wb-subtab"
        :class="{ 'is-active': activeSubTab === 'teams' }"
        @click="activeSubTab = 'teams'"
      >
        <span>毕业配队</span>
        <span class="wb-subtab-count tabular-nums">{{ TEAM_PRESETS.length }} 套</span>
      </button>
      <button
        type="button"
        role="tab"
        class="wb-subtab"
        :class="{ 'is-active': activeSubTab === 'supreme' }"
        @click="activeSubTab = 'supreme'"
      >
        <span>「霸」与团本备战</span>
        <span v-if="supremeAudit" class="wb-subtab-count tabular-nums">{{ supremeAudit.readyCount }} 达标</span>
      </button>
    </div>

    <!-- ==================== TAB 1: 毕业战斗配队（纯 6 套体系 + 极简掉落速查条） ==================== -->
    <template v-if="activeSubTab === 'teams'">
      <div v-if="activeTeamEval" style="display: flex; flex-direction: column; gap: 14px;">
        <!-- 两体系分组切换条 -->
        <div class="wb-team-track-row" role="tablist" aria-label="1.1 毕业战斗配队">
          <div
            v-for="grp in groupedTeamEvaluations"
            :key="grp.track"
            class="wb-team-track-group"
            :title="grp.meta.desc"
          >
            <span class="wb-team-track-label">{{ grp.meta.label }}</span>
            <button
              v-for="ev in grp.items"
              :key="ev.team.id"
              type="button"
              role="tab"
              class="wb-team-pill"
              :class="{ 'is-active': selectedTeamId === ev.team.id }"
              :aria-selected="selectedTeamId === ev.team.id"
              @click="selectedTeamId = ev.team.id"
            >
              <span>{{ ev.team.shortLabel }}</span>
              <span class="wb-team-pill-count tabular-nums">{{ ev.readySlots }}/{{ ev.totalSlots }}</span>
            </button>
          </div>
        </div>

        <!-- 阵容机制概览卡 -->
        <section class="wb-card wb-team-hero">
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap;">
            <div style="flex: 1; min-width: min(280px, 100%);">
              <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <strong style="font-size: 16px; color: #f8fafc;">{{ activeTeamEval.team.title }}</strong>
                <n-tag size="tiny" :bordered="false" style="background: rgba(45, 212, 191, 0.14); color: #5eead4;">
                  {{ activeTeamEval.team.archetypeTag }}
                </n-tag>
                <n-tag size="tiny" :bordered="false" :type="activeTeamEval.team.requireUniqueSpecies ? 'info' : 'warning'">
                  {{ activeTeamEval.team.requireUniqueSpecies ? '5 异种' : '允许同种叠加' }}
                </n-tag>
                <n-tag size="tiny" :bordered="false" style="background: rgba(245, 185, 66, 0.14); color: #fcd34d;">
                  {{ activeTeamEval.team.mathTag }}
                </n-tag>
              </div>
              <p style="margin: 6px 0 0; font-size: 13px; color: var(--wb-text-soft); line-height: 1.55;">
                {{ activeTeamEval.team.summaryZh }}
              </p>
            </div>

            <div style="min-width: 196px; display: flex; flex-direction: column; gap: 5px;">
              <div style="display: flex; justify-content: space-between; align-items: baseline; font-size: 12px;">
                <span class="wb-muted">存档凑齐度</span>
                <b
                  class="tabular-nums"
                  :style="{
                    fontSize: '15px',
                    color: activeTeamEval.readySlots === activeTeamEval.totalSlots ? 'var(--wb-emerald)' : '#f8fafc',
                  }"
                >
                  {{ activeTeamEval.readySlots }} / {{ activeTeamEval.totalSlots }}
                </b>
              </div>
              <n-progress
                type="line"
                :percentage="Math.round((activeTeamEval.readySlots / activeTeamEval.totalSlots) * 100)"
                :show-indicator="false"
                :status="activeTeamEval.readySlots === activeTeamEval.totalSlots ? 'success' : 'info'"
              />
              <span class="wb-muted tabular-nums" style="font-size: 11px;">
                核心 {{ activeTeamEval.coreReady }}/{{ activeTeamEval.coreSlots }} · 灵活 {{ activeTeamEval.flexSlotCount }} 槽 · 满 4★ {{ activeTeamEval.fourStarSlots }}/{{ activeTeamEval.totalSlots }}
              </span>
            </div>
          </div>

          <div class="wb-team-hero-meta">
            <div class="wb-team-meta-box">
              <div class="wb-team-meta-label is-math">强度与乘区测算</div>
              <div>{{ activeTeamEval.team.mathSummaryZh }}</div>
            </div>
            <div class="wb-team-meta-box">
              <div class="wb-team-meta-label">实战循环</div>
              <div>{{ activeTeamEval.team.rotationZh }}</div>
            </div>
            <div class="wb-team-meta-box">
              <div class="wb-team-meta-label is-warn">平替与避坑</div>
              <div>{{ activeTeamEval.team.caveatZh }}</div>
            </div>
          </div>
        </section>

        <!-- 5 帕协同槽位网格 -->
        <div class="wb-team-grid">
          <article
            v-for="slot in activeTeamEval.slots"
            :key="`${activeTeamEval.team.id}-${slot.index}`"
            class="wb-card wb-team-card"
            :class="{ 'is-owned': Boolean(slot.assignedPal), 'is-flex': slot.isFlex }"
          >
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
              <span class="wb-muted tabular-nums" style="font-size: 11.5px; font-weight: 600; display: inline-flex; align-items: center; gap: 5px; min-width: 0;">
                <span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">{{ slot.index + 1 }} · {{ slot.member.roleLabel }}</span>
              </span>
              <span v-if="slot.isFlex" class="wb-slot-badge is-flex">
                灵活 {{ slot.flexOptions.length }}选1
              </span>
              <span
                v-else
                style="display: inline-flex; align-items: center; gap: 4px; font-size: 11px; flex-shrink: 0;"
                :style="{ color: slot.assignedPal ? 'var(--wb-emerald)' : 'var(--wb-muted)' }"
              >
                <span class="wb-status-dot" :class="slot.assignedPal ? 'is-ok' : 'is-idle'" />
                {{ slot.assignedPal ? '已拥有' : '待获取' }}
              </span>
            </div>

            <div style="display: flex; align-items: center; gap: 10px;">
              <PalAvatar :species="slot.species" :species-id="slot.activeSpeciesId" :size="44" />
              <div style="flex: 1; min-width: 0;">
                <span class="wb-pal-name-row">
                  <PalElementIcons :elements="slot.species?.elements" :size="14" :lang="lang" />
                  <strong style="font-size: 14px; color: #f8fafc; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                    {{ formatSpeciesDisplayName(slot.activeSpeciesId, speciesMap, lang) }}
                  </strong>
                </span>
                <div class="wb-muted tabular-nums" style="font-size: 11px; margin-top: 2px;">
                  <template v-if="slot.assignedPal">
                    Lv.{{ slot.assignedPal.level }} ·
                    <span style="color: var(--wb-gold);">
                      {{ '★'.repeat(slot.assignedPal.condensationStar) }}{{ '☆'.repeat(4 - slot.assignedPal.condensationStar) }}
                    </span>
                    <template v-if="slot.totalOwnedOfSpecies > 1"> · 库{{ slot.totalOwnedOfSpecies }}</template>
                  </template>
                  <template v-else>
                    建议 {{ slot.mustCondenseStar }}★ · 库{{ slot.totalOwnedOfSpecies }}
                  </template>
                </div>
              </div>
            </div>

            <p style="margin: 0; font-size: 11.5px; color: var(--wb-muted); line-height: 1.5;">
              {{ slot.activeWhyZh }}
            </p>

            <div style="display: flex; flex-direction: column; gap: 5px;">
              <span class="wb-muted" style="font-size: 11px;">推荐词条</span>
              <div style="display: flex; flex-wrap: wrap; gap: 4px;">
                <PassiveBadge
                  v-for="pid in slot.activePassiveIds"
                  :key="pid"
                  :skill-id="pid"
                  :skill-map="passiveMap"
                  :lang="lang"
                />
              </div>
            </div>

            <div style="display: flex; flex-direction: column; gap: 5px;">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                <span class="wb-muted" style="font-size: 11px;">
                  {{ slot.member.isBacklineSlot ? '可选主动技（后台位）' : '推荐主动技' }}
                </span>
                <span class="wb-muted" style="font-size: 10px;">
                  <b style="color: #fcd34d;">专</b>专属 · <b style="color: #34d399;">果</b>果实
                </span>
              </div>
              <div style="display: flex; flex-wrap: wrap; gap: 4px;">
                <n-tooltip v-for="skId in slot.activeSkillIds" :key="skId" trigger="hover" placement="top">
                  <template #trigger>
                    <span class="wb-team-skill-pill is-interactive">
                      <img
                        v-if="activeSkillMap.get(skId)?.element && activeSkillMap.get(skId)?.element !== 'None'"
                        :src="getElementIcon(activeSkillMap.get(skId)!.element as any)"
                        :alt="getElementLabel(activeSkillMap.get(skId)!.element as any, lang)"
                        style="width: 12px; height: 12px; object-fit: contain;"
                      />
                      <span>{{ formatActiveSkillName(skId) }}</span>
                      <span class="wb-sk-src-tag" :class="skillSourceTag(skId).cls">{{ skillSourceTag(skId).code }}</span>
                    </span>
                  </template>
                  <div style="max-width: 240px; font-size: 11.5px; line-height: 1.5;">
                    <div style="font-weight: 600; color: #f8fafc;">
                      {{ formatActiveSkillName(skId) }}
                      <span v-if="activeSkillMap.get(skId)" style="color: #94a3b8; font-weight: 400;">
                        · P{{ activeSkillMap.get(skId)!.power }} / CT {{ activeSkillMap.get(skId)!.cooldown }}s
                      </span>
                    </div>
                    <div style="color: #5eead4; margin-top: 2px;">{{ skillSourceTag(skId).label }}</div>
                    <div v-if="getSkillMetaVerdict(skId)" style="color: #cbd5e1; margin-top: 3px;">
                      {{ getSkillMetaVerdict(skId) }}
                    </div>
                  </div>
                </n-tooltip>
              </div>
            </div>

            <div v-if="slot.isFlex" class="wb-flex-box">
              <div class="wb-flex-head">
                <span>{{ slot.member.flexTitle || '可选替补' }}</span>
                <span class="wb-muted">点选切换</span>
              </div>
              <div class="wb-flex-strip">
                <button
                  v-for="opt in slot.flexOptions"
                  :key="opt.speciesId"
                  type="button"
                  class="wb-flex-chip"
                  :class="{ 'is-active': slot.activeSpeciesId === opt.speciesId }"
                  :title="`${formatSpeciesDisplayName(opt.speciesId, speciesMap, lang)}：${opt.whyZh}`"
                  @click="selectFlexOption(slot.flexKey, opt.speciesId)"
                >
                  <PalAvatar :species="opt.species" :species-id="opt.speciesId" :size="18" />
                  <span>{{ opt.tagZh }}</span>
                  <span v-if="opt.ownedCount > 0" class="wb-flex-owned-dot" />
                </button>
              </div>
            </div>

            <div class="wb-team-card-foot">
              <n-button
                v-if="slot.assignedPal"
                size="tiny"
                quaternary
                type="info"
                @click="emit('locate-pal', slot.assignedPal)"
              >
                定位
              </n-button>
              <n-button
                v-else
                size="tiny"
                quaternary
                @click="emit('lookup-species', slot.activeSpeciesId)"
              >
                查配方
              </n-button>
              <div style="display: flex; gap: 4px; margin-left: auto;">
                <n-button
                  v-if="slot.assignedPal"
                  size="tiny"
                  quaternary
                  @click="emit('lookup-species', slot.activeSpeciesId)"
                >
                  配方
                </n-button>
                <n-button
                  size="tiny"
                  secondary
                  type="primary"
                  @click="emit('breed-with-passives', { speciesId: slot.activeSpeciesId, passiveIds: slot.activePassiveIds })"
                >
                  按此配种
                </n-button>
              </div>
            </div>
          </article>
        </div>

        <!-- 极简同系双叠 / 属性掉落速查条（点击帕鲁直达配种预设） -->
        <section class="wb-card wb-drop-strip-card">
          <div class="wb-drop-strip-head">
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <strong style="font-size: 13px; color: #eef2f4;">同系双叠 / 属性掉落速查</strong>
              <span class="wb-muted" style="font-size: 11.5px;">
                不同物种同系可双叠至 +160% · 减重/开箱/解体/采集单宠已归入「配种计算器 · 工具与掉落」
              </span>
            </div>
            <span class="wb-muted" style="font-size: 11px;">点击帕鲁去配种</span>
          </div>

          <div class="wb-drop-double-row">
            <div v-for="entry in doubleDropEntries" :key="entry.elementKey" class="wb-drop-pair-card">
              <span class="wb-drop-el-tag">
                <img :src="getElementIcon(entry.elementKey)" :alt="entry.elementLabelZh" style="width: 14px; height: 14px;" />
                <b>{{ entry.elementLabelZh }}</b>
                <span class="wb-drop-pct">{{ entry.boostLabelZh }}</span>
              </span>
              <div class="wb-drop-pals">
                <button
                  v-for="sid in entry.speciesIds"
                  :key="sid"
                  type="button"
                  class="wb-drop-pal-chip"
                  @click="emit('breed-utility-preset', sid)"
                >
                  <PalAvatar :species="speciesMap.get(sid)" :species-id="sid" :size="20" />
                  <span>{{ formatSpeciesDisplayName(sid, speciesMap, lang) }}</span>
                </button>
              </div>
              <span class="wb-muted" style="font-size: 11px;">{{ entry.noteZh }}</span>
            </div>
          </div>

          <div class="wb-drop-single-row">
            <button
              v-for="entry in singleDropEntries"
              :key="entry.elementKey"
              type="button"
              class="wb-drop-single-chip"
              :title="`${entry.elementLabelZh}属性掉落 ${entry.boostLabelZh} · ${entry.noteZh}`"
              @click="emit('breed-utility-preset', entry.speciesIds[0])"
            >
              <img :src="getElementIcon(entry.elementKey)" :alt="entry.elementLabelZh" style="width: 13px; height: 13px;" />
              <span class="wb-muted">{{ entry.elementLabelZh }}</span>
              <PalAvatar :species="speciesMap.get(entry.speciesIds[0])" :species-id="entry.speciesIds[0]" :size="18" />
              <strong>{{ formatSpeciesDisplayName(entry.speciesIds[0], speciesMap, lang) }}</strong>
              <span class="wb-drop-pct-mini">{{ entry.boostLabelZh }}</span>
            </button>
          </div>
        </section>

        <!-- 轻量一行引导：完整技能果实 & 陷阱榜已归位百科图鉴 -->
        <div class="wb-inline-guide-bar">
          <span class="wb-muted" style="font-size: 12px;">
            配队主动技已过滤僵直 / 延迟 / 自爆等陷阱技；想看全部 <b style="color: #6ee7b7;">推荐果实</b> 与 <b style="color: #fca5a5;">避坑陷阱榜</b>？
          </span>
          <n-button size="tiny" quaternary type="info" @click="emit('open-skill-guide')">
            前往「主动技能与果实」查看
            <template #icon><ArrowRight :size="12" /></template>
          </n-button>
        </div>
      </div>
    </template>

    <!-- ==================== TAB 2: 「霸」与团本备战体检 ==================== -->
    <template v-else>
      <div v-if="supremeAudit" style="display: flex; flex-direction: column; gap: 14px;">
        <div class="wb-hero-strip">
          <div style="display: flex; flex-direction: column; gap: 12px; flex: 1; min-width: min(280px, 100%);">
            <div>
              <div class="wb-muted" style="margin-bottom: 8px;">选择挑战目标（对比 Lv.80 / 觉醒 / 突变 / 克制）</div>
              <div style="display: flex; flex-wrap: wrap; gap: 8px;">
                <button
                  v-for="boss in gameData.supremeBosses"
                  :key="boss.id"
                  type="button"
                  class="wb-layer-chip"
                  :class="{ 'is-active': selectedBossId === boss.id }"
                  @click="selectedBossId = boss.id"
                >
                  <span v-if="boss.bossElements.length > 0" style="display: inline-flex; align-items: center; gap: 2px;">
                    <img
                      v-for="el in boss.bossElements"
                      :key="el"
                      :src="getElementIcon(el)"
                      :title="getElementLabel(el, lang)"
                      alt=""
                      style="width: 14px; height: 14px; object-fit: contain;"
                    />
                  </span>
                  <span>{{ lang === 'zh' ? boss.nameZh : boss.nameEn }}</span>
                </button>
              </div>
            </div>
            <div style="display: flex; flex-direction: column; gap: 6px;">
              <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <span class="wb-muted">Boss 属性：</span>
                <span
                  v-for="el in supremeAudit.boss.bossElements"
                  :key="el"
                  class="wb-pill-stat"
                  style="padding: 2px 8px;"
                >
                  <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
                  {{ getElementLabel(el, lang) }}
                </span>
                <span class="wb-muted" style="margin-left: 6px;">推荐克制输出：</span>
                <span
                  v-for="el in supremeAudit.boss.counterElements"
                  :key="`cnt-${el}`"
                  class="wb-pill-stat"
                  style="padding: 2px 8px; border-color: rgba(52,211,153,0.35); color: #6ee7b7;"
                >
                  <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
                  {{ getElementLabel(el, lang) }}
                </span>
              </div>
              <div class="wb-muted">机制要点：{{ supremeAudit.boss.keyMechanicsTipZh }}</div>
            </div>
          </div>

          <n-tag :type="supremeAudit.overallReady ? 'success' : 'warning'" size="large" :bordered="false">
            <template #icon>
              <component :is="supremeAudit.overallReady ? CheckCircle2 : ShieldAlert" :size="15" />
            </template>
            {{ supremeAudit.overallReady ? `备战就绪（${supremeAudit.readyCount} 只达标主力）` : `尚需打磨（仅 ${supremeAudit.readyCount} 只达标主力）` }}
          </n-tag>
        </div>

        <div class="wb-card-grid-3">
          <div v-for="cand in supremeAudit.candidates" :key="cand.pal.instanceId" class="wb-card wb-card-interactive">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; gap: 10px;">
              <div style="display: flex; align-items: center; gap: 10px;">
                <PalAvatar :species="speciesMap.get(cand.pal.speciesId)" :species-id="cand.pal.speciesId" :size="42" />
                <div>
                  <span class="wb-pal-name-row">
                    <PalElementIcons :elements="speciesMap.get(cand.pal.speciesId)?.elements" :size="14" :lang="lang" />
                    <strong style="font-size: 14.5px;">{{ formatSpeciesDisplayName(cand.pal.speciesId, speciesMap, lang) }}</strong>
                  </span>
                  <div class="wb-muted">
                    Lv.{{ cand.pal.level }} · 觉醒 +{{ cand.pal.awakeningTier }} ·
                    <span style="color: var(--wb-gold); letter-spacing: 0.5px;">
                      {{ '★'.repeat(cand.pal.condensationStar) }}{{ '☆'.repeat(4 - cand.pal.condensationStar) }}
                    </span>
                  </div>
                </div>
              </div>
              <n-button size="tiny" secondary type="info" @click="emit('locate-pal', cand.pal)">定位 ↗</n-button>
            </div>

            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
              <span class="wb-muted">战备匹配度</span>
              <b class="tabular-nums" :style="{ color: cand.score >= 70 ? 'var(--wb-emerald)' : 'var(--wb-gold)' }">
                {{ cand.score }}%
              </b>
            </div>
            <n-progress
              type="line"
              :percentage="cand.score"
              :show-indicator="false"
              :status="cand.score >= 70 ? 'success' : 'warning'"
              style="margin-bottom: 10px;"
            />

            <n-space size="small" style="margin-bottom: 10px;">
              <n-tag v-for="ok in cand.passedChecks" :key="ok" size="tiny" type="success" :bordered="false">✓ {{ ok }}</n-tag>
              <n-tag v-for="gap in cand.gaps" :key="gap" size="tiny" type="error" :bordered="false">! {{ gap }}</n-tag>
            </n-space>

            <div style="padding-top: 8px; border-top: 1px solid var(--wb-border); display: flex; flex-wrap: wrap; gap: 6px; align-items: center;">
              <span class="wb-muted">配招：</span>
              <n-tag
                v-for="sk in cand.pal.equippedActiveSkills"
                :key="sk"
                size="tiny"
                :bordered="false"
                style="background: rgba(45,212,191,0.12); color: #99f6e4;"
              >
                {{ formatActiveSkillName(sk) }}
              </n-tag>
              <span v-if="cand.pal.equippedActiveSkills.length === 0" class="wb-muted">未读取主动技</span>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
