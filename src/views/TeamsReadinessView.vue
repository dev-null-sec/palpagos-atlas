<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NProgress, NSpace, NTag, NTooltip } from 'naive-ui';
import { ArrowRight, CheckCircle2, Compass, ShieldAlert, Swords, Users } from 'lucide-vue-next';
import type { GameDataBundle } from '@/contracts/game-data';
import type { ParsedPalInstance, ParsedSaveContract } from '@/contracts/save-schema';
import { buildSpeciesLookup } from '@/workers/base-audit.core';
import { formatSpeciesDisplayName } from '@/utils/display-names';
import { getElementIcon, getElementLabel } from '@/utils/work-icons';
import {
  ENDGAME_BOSS_CATALOG,
  ENDGAME_CATEGORY_META,
  type CompSlotRole,
  type EndgameBattleCategory,
  type EndgameDifficultyKey,
} from '@/data/endgame-bosses';
import { auditEndgameBoss } from '@/utils/endgame-audit';
import {
  DROP_BOOST_STRIP,
  FARMING_UTILITY_PALS,
  TEAM_PRESETS,
  TEAM_TRACK_META,
  type TeamFlexOption,
  type TeamMemberPreset,
  type TeamPreset,
  type TeamTrack,
} from '@/data/team-presets';
import { ACTIVE_SKILL_META_MAP, TRAP_SKILL_LIST } from '@/data/skill-meta';
import PassiveBadge from '@/components/PassiveBadge.vue';
import PalAvatar from '@/components/PalAvatar.vue';
import PalElementIcons from '@/components/PalElementIcons.vue';

const FARMING_PANEL_ID = '__farming_drop_guide__';

const props = defineProps<{
  save: ParsedSaveContract;
  gameData: GameDataBundle;
  initialSubTab?: 'teams' | 'supreme';
  initialBossId?: string;
  initialTierKey?: EndgameDifficultyKey;
  navigationTick?: number;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'locate-pal', pal: ParsedPalInstance): void;
  (e: 'breed-with-passives', payload: { speciesId: string; passiveIds: string[] }): void;
  (e: 'open-codex', speciesId: string): void;
  (e: 'lookup-species', speciesId: string): void;
  (e: 'open-skill-guide'): void;
}>();

const activeSubTab = ref<'teams' | 'supreme'>(props.initialSubTab || 'teams');
const selectedTeamId = ref<string>(TEAM_PRESETS[0]?.id ?? '');
const selectedFlexBySlot = ref<Record<string, string>>({});

const selectedBattleCategory = ref<EndgameBattleCategory>('world_endgame');
const selectedEndgameBossId = ref<string>('endgame_world_tree_dragon');
const selectedTierKey = ref<EndgameDifficultyKey>('normal');
const selectedCompIdx = ref<number>(0);
const userPickedComp = ref<boolean>(false);

const isFarmingTrackActive = computed(() => selectedTeamId.value === FARMING_PANEL_ID);
const trapSkillSet = new Set(TRAP_SKILL_LIST.map((s) => s.id));

function selectBattleCategory(cat: EndgameBattleCategory) {
  selectedBattleCategory.value = cat;
  const first = ENDGAME_BOSS_CATALOG.find((b) => b.category === cat);
  if (first) {
    selectedEndgameBossId.value = first.id;
    selectedTierKey.value = first.tiers[0].key;
    userPickedComp.value = false;
  }
}

function selectEndgameBoss(bossId: string, tierOverride?: EndgameDifficultyKey) {
  const hit = ENDGAME_BOSS_CATALOG.find((b) => b.id === bossId);
  if (!hit) return;
  selectedBattleCategory.value = hit.category;
  selectedEndgameBossId.value = hit.id;
  if (tierOverride && hit.tiers.some((t) => t.key === tierOverride)) {
    selectedTierKey.value = tierOverride;
  } else if (!hit.tiers.some((t) => t.key === selectedTierKey.value)) {
    selectedTierKey.value = hit.tiers[0].key;
  }
  userPickedComp.value = false;
}

watch(
  () => [props.initialSubTab, props.initialBossId, props.initialTierKey, props.navigationTick],
  () => {
    if (props.initialSubTab) activeSubTab.value = props.initialSubTab;
    if (props.initialBossId) {
      selectEndgameBoss(props.initialBossId, props.initialTierKey);
    }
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

function isTrapSkill(rawId: string): boolean {
  const clean = rawId.replace(/^EPalWazaID::/i, '').trim();
  return trapSkillSet.has(clean);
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

function bestOwnedPal(speciesId: string): { best: ParsedPalInstance | null; count: number } {
  const list = ownedPalsByCanonical.value.get(speciesId) ?? [];
  return { best: list[0] ?? null, count: list.length };
}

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
const farmingUtilityGroups = computed(() => {
  const categories: Array<'配种与捡蛋必备' | '解体与特产' | '钓鱼与打捞' | '探索与减重'> = [
    '配种与捡蛋必备',
    '解体与特产',
    '钓鱼与打捞',
    '探索与减重',
  ];
  return categories.map((cat) => ({
    category: cat,
    items: FARMING_UTILITY_PALS.filter((p) => p.categoryZh === cat),
  }));
});

const ownedDropSpeciesCount = computed(() => {
  const uniq = new Set<string>();
  for (const d of DROP_BOOST_STRIP) {
    for (const sid of d.speciesIds) uniq.add(sid);
  }
  let hit = 0;
  for (const sid of uniq) {
    if ((ownedPalsByCanonical.value.get(sid)?.length ?? 0) > 0) hit++;
  }
  return { hit, total: uniq.size };
});

const categoryBosses = computed(() =>
  ENDGAME_BOSS_CATALOG.filter((b) => b.category === selectedBattleCategory.value)
);

const activeEndgameBoss = computed(
  () => ENDGAME_BOSS_CATALOG.find((b) => b.id === selectedEndgameBossId.value) ?? ENDGAME_BOSS_CATALOG[0]
);

const endgameReport = computed(() =>
  auditEndgameBoss(activeEndgameBoss.value, selectedTierKey.value, props.save.pals, {
    species: props.gameData.species,
    passives: props.gameData.passives,
    activeSkills: props.gameData.activeSkills,
  })
);

watch(
  () => [selectedEndgameBossId.value, selectedTierKey.value, endgameReport.value.mode === 'party' ? endgameReport.value.bestCompIndex : 0],
  () => {
    if (endgameReport.value.mode === 'party' && !userPickedComp.value) {
      selectedCompIdx.value = endgameReport.value.bestCompIndex;
    }
  },
  { immediate: true }
);

const activePartyComp = computed(() => {
  if (endgameReport.value.mode !== 'party') return null;
  return endgameReport.value.comps[selectedCompIdx.value] ?? endgameReport.value.comps[0] ?? null;
});

function slotRoleBadge(role: CompSlotRole): { label: string; cls: string } {
  if (role === 'dps_pal') return { label: '主C输出', cls: 'is-dps' };
  if (role === 'player_buffer') return { label: '人形玩家拐', cls: 'is-human' };
  return { label: '保命/光环拐', cls: 'is-sup' };
}

function verdictTagType(level: 'ready' | 'close' | 'early' | 'far'): 'success' | 'info' | 'warning' | 'error' {
  if (level === 'ready') return 'success';
  if (level === 'close') return 'info';
  if (level === 'early') return 'warning';
  return 'error';
}

const totalEndgameBossCount = ENDGAME_BOSS_CATALOG.length;
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <h1 class="wb-page-title">配队与高难备战</h1>
      <div class="wb-inline-metrics">
        <span><b>{{ TEAM_PRESETS.length }}</b> 套战斗体系</span>
        <span class="wb-sep">·</span>
        <span><b>1</b> 套刷材爆率对照</span>
        <span class="wb-sep">·</span>
        <span><b>{{ totalEndgameBossCount }}</b> 高难/石板/【霸】体检</span>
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
        <span>毕业配队与刷材</span>
        <span class="wb-subtab-count tabular-nums">{{ TEAM_PRESETS.length }} + 1</span>
      </button>
      <button
        type="button"
        role="tab"
        class="wb-subtab"
        :class="{ 'is-active': activeSubTab === 'supreme' }"
        @click="activeSubTab = 'supreme'"
      >
        <span>高难塔主 / 石板 /【霸】备战</span>
        <span class="wb-subtab-count tabular-nums">3 战场</span>
      </button>
    </div>

    <!-- ==================== TAB 1: 毕业战斗配队 + 独立刷材爆率体系 ==================== -->
    <template v-if="activeSubTab === 'teams'">
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <!-- 三体系并列切换条：人形帕鲁体系 | 帕鲁体系 | 刷材与爆率 -->
        <div class="wb-team-track-row" role="tablist" aria-label="1.1 配队与刷材体系">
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

          <div class="wb-team-track-group" title="属性击倒爆率双叠、解体/钓鱼/打捞/探矿实用工具宠（抓满 4★ 浓缩即可，无需洗 4 词条）">
            <span class="wb-team-track-label">刷材与工具</span>
            <button
              type="button"
              role="tab"
              class="wb-team-pill"
              :class="{ 'is-active': isFarmingTrackActive }"
              :aria-selected="isFarmingTrackActive"
              @click="selectedTeamId = FARMING_PANEL_ID"
            >
              <span>爆率与特产工具</span>
              <span class="wb-team-pill-count tabular-nums">{{ ownedDropSpeciesCount.hit }}/{{ ownedDropSpeciesCount.total }}</span>
            </button>
          </div>
        </div>

        <!-- 独立体系三：属性爆率与刷材工具（抓满浓缩即可，绝不误导去洗 4 词条） -->
        <template v-if="isFarmingTrackActive">
          <section class="wb-card wb-team-hero">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap;">
              <div style="flex: 1; min-width: min(280px, 100%);">
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                  <strong style="font-size: 16px; color: #f8fafc;">属性爆率双叠 &amp; 实用刷材工具宠</strong>
                  <n-tag size="tiny" :bordered="false" style="background: rgba(52, 211, 153, 0.14); color: #6ee7b7;">
                    无需洗 4 词条
                  </n-tag>
                  <n-tag size="tiny" :bordered="false" style="background: rgba(245, 185, 66, 0.14); color: #fcd34d;">
                    抓满 4★ 浓缩即毕业
                  </n-tag>
                </div>
                <p style="margin: 6px 0 0; font-size: 13px; color: var(--wb-text-soft); line-height: 1.55;">
                  刷材料和跑图工具宠只吃伙伴技倍率（由浓缩星级决定），<strong>不必浪费蛋糕洗 4 条毕业词条</strong>：野外抓满 116 只浓缩到 4★（或单只开技能）就能直接上岗；需要打什么属性的怪，按下面挑 1~2 只放进随身队即可。
                </p>
              </div>
            </div>
            <div class="wb-team-hero-meta">
              <div class="wb-team-meta-box">
                <div class="wb-team-meta-label is-math">异种双叠规则（+160%）</div>
                <div>「不可叠加」仅限同名帕鲁重复。无属（暗巫猫+狱阎王）、火属（伊西斯+企丸王）、雷属（冥铠蝎+金铠蝎）属于不同物种，同时带满 4★ 可叠加至 <b>+160%</b> 掉落。</div>
              </div>
              <div class="wb-team-meta-box">
                <div class="wb-team-meta-label">世界树 / 圣水刷法</div>
                <div>喝抗毒/备好抗孢子手段进图，只按目标怪属性选对应爆率宠，其余位置留给跑图坐骑（空涡龙带「次元跳跃」顺便防树/矿消失）与清怪主力。</div>
              </div>
              <div class="wb-team-meta-box">
                <div class="wb-team-meta-label is-warn">避坑提醒</div>
                <div>词条「慷慨就义 (+100%) / 奉献精神 (+50%)」只对<strong>被击倒或被解体的目标帕鲁本身</strong>生效，切勿花蛋糕洗到自己的出战工具宠上。</div>
              </div>
            </div>
          </section>

          <!-- 九属性击倒掉落加成表 -->
          <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
              <strong style="font-size: 14px; color: #f8fafc;">一、九属性击倒掉落加成（按目标怪物属性选带）</strong>
              <span class="wb-muted" style="font-size: 11.5px;">点击帕鲁直接看图鉴栖息地与抓捕点</span>
            </div>

            <div class="wb-drop-double-row">
              <div v-for="entry in doubleDropEntries" :key="entry.elementKey" class="wb-drop-pair-card">
                <span class="wb-drop-el-tag">
                  <img :src="getElementIcon(entry.elementKey)" :alt="entry.elementLabelZh" style="width: 14px; height: 14px;" />
                  <b>{{ entry.elementLabelZh }}属性怪</b>
                  <span class="wb-drop-pct">{{ entry.boostLabelZh }}</span>
                </span>
                <div class="wb-drop-pals">
                  <button
                    v-for="sid in entry.speciesIds"
                    :key="sid"
                    type="button"
                    class="wb-drop-pal-chip"
                    @click="emit('open-codex', sid)"
                  >
                    <PalAvatar :species="speciesMap.get(sid)" :species-id="sid" :size="22" />
                    <span>{{ formatSpeciesDisplayName(sid, speciesMap, lang) }}</span>
                    <span
                      v-if="bestOwnedPal(sid).best"
                      class="tabular-nums"
                      style="font-size: 10.5px; color: var(--wb-gold);"
                    >
                      {{ bestOwnedPal(sid).best!.condensationStar }}★
                    </span>
                    <span v-else class="wb-muted" style="font-size: 10.5px;">未抓</span>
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
                :title="`${entry.elementLabelZh}属性掉落 ${entry.boostLabelZh} · ${entry.noteZh}（点击查看栖息地）`"
                @click="emit('open-codex', entry.speciesIds[0])"
              >
                <img :src="getElementIcon(entry.elementKey)" :alt="entry.elementLabelZh" style="width: 13px; height: 13px;" />
                <span class="wb-muted">{{ entry.elementLabelZh }}</span>
                <PalAvatar :species="speciesMap.get(entry.speciesIds[0])" :species-id="entry.speciesIds[0]" :size="18" />
                <strong>{{ formatSpeciesDisplayName(entry.speciesIds[0], speciesMap, lang) }}</strong>
                <span class="wb-drop-pct-mini">{{ entry.boostLabelZh }}</span>
                <span
                  v-if="bestOwnedPal(entry.speciesIds[0]).best"
                  class="tabular-nums"
                  style="font-size: 10.5px; color: var(--wb-gold);"
                >
                  {{ bestOwnedPal(entry.speciesIds[0]).best!.condensationStar }}★
                </span>
              </button>
            </div>
          </section>

          <!-- 特产 / 打捞 / 探索单宠工具 -->
          <section class="wb-card" style="display: flex; flex-direction: column; gap: 14px;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
              <strong style="font-size: 14px; color: #f8fafc;">二、高价值刷材与跑图实用工具宠（按需单带）</strong>
              <span class="wb-muted" style="font-size: 11.5px;">显示当前存档最高浓缩星级，缺哪只直接看栖息地去抓</span>
            </div>

            <div v-for="grp in farmingUtilityGroups" :key="grp.category" style="display: flex; flex-direction: column; gap: 8px;">
              <div class="wb-muted" style="font-size: 12px; font-weight: 600; color: #94a3b8;">{{ grp.category }}</div>
              <div class="wb-card-grid-3">
                <article
                  v-for="item in grp.items"
                  :key="item.speciesId"
                  class="wb-card wb-utility-card"
                >
                  <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
                    <div style="display: flex; align-items: center; gap: 9px; min-width: 0;">
                      <PalAvatar :species="speciesMap.get(item.speciesId)" :species-id="item.speciesId" :size="38" />
                      <div style="min-width: 0;">
                        <span class="wb-pal-name-row">
                          <PalElementIcons :elements="speciesMap.get(item.speciesId)?.elements" :size="13" :lang="lang" />
                          <strong style="font-size: 13.5px; color: #f8fafc;">
                            {{ formatSpeciesDisplayName(item.speciesId, speciesMap, lang) }}
                          </strong>
                        </span>
                        <div class="wb-muted tabular-nums" style="font-size: 11px; margin-top: 2px;">
                          <template v-if="bestOwnedPal(item.speciesId).best">
                            已有 {{ bestOwnedPal(item.speciesId).count }} 只 · 最高
                            <span style="color: var(--wb-gold);">
                              {{ '★'.repeat(bestOwnedPal(item.speciesId).best!.condensationStar) }}{{ '☆'.repeat(4 - bestOwnedPal(item.speciesId).best!.condensationStar) }}
                            </span>
                          </template>
                          <template v-else>仓库暂未捕获</template>
                        </div>
                      </div>
                    </div>
                    <n-tag size="tiny" :bordered="false" style="background: rgba(45,212,191,0.12); color: #5eead4; flex-shrink: 0;">
                      {{ item.roleTagZh }}
                    </n-tag>
                  </div>

                  <p class="wb-muted" style="margin: 8px 0 0; font-size: 11.5px; line-height: 1.5;">
                    {{ item.effectZh }}
                  </p>

                  <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 10px; padding-top: 8px; border-top: 1px solid var(--wb-border);">
                    <span style="font-size: 11px; color: #6ee7b7;">{{ item.investmentZh }}</span>
                    <div style="display: flex; gap: 4px;">
                      <n-button
                        v-if="bestOwnedPal(item.speciesId).best"
                        size="tiny"
                        quaternary
                        type="info"
                        @click="emit('locate-pal', bestOwnedPal(item.speciesId).best!)"
                      >
                        定位
                      </n-button>
                      <n-button size="tiny" secondary @click="emit('open-codex', item.speciesId)">
                        <template #icon><Compass :size="12" /></template>
                        栖息地 / 图鉴
                      </n-button>
                    </div>
                  </div>
                </article>
              </div>
            </div>
          </section>
        </template>

        <!-- 6 套纯粹战斗配队视图（不再在底部拼接无关掉落条） -->
        <template v-else-if="activeTeamEval">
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

          <!-- 轻量一行引导：完整技能果实获取 & 陷阱榜已归位百科图鉴 -->
          <div class="wb-inline-guide-bar">
            <span class="wb-muted" style="font-size: 12px;">
              配队主动技已过滤僵直 / 延迟 / 自爆等陷阱技；想查 <b style="color: #6ee7b7;">技能果实农园突变获取方式</b> 与 <b style="color: #fca5a5;">避坑陷阱榜</b>？
            </span>
            <n-button size="tiny" quaternary type="info" @click="emit('open-skill-guide')">
              前往「主动技能与果实」查看
              <template #icon><ArrowRight :size="12" /></template>
            </n-button>
          </div>
        </template>
      </div>
    </template>

    <!-- ==================== TAB 2: 三大战场分级备战体检（高难塔主 | 石板团本 | 世界树与【霸】） ==================== -->
    <template v-else>
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <!-- 1. 三大战场分类切换 + Boss 选择器 -->
        <section class="wb-card" style="display: flex; flex-direction: column; gap: 12px;">
          <div class="wb-battle-cat-bar" role="tablist" aria-label="终局战场分类">
            <button
              v-for="cat in (['world_endgame', 'tower_hard', 'raid_slab'] as EndgameBattleCategory[])"
              :key="cat"
              type="button"
              role="tab"
              class="wb-battle-cat-btn"
              :class="{ 'is-active': selectedBattleCategory === cat }"
              :aria-selected="selectedBattleCategory === cat"
              @click="selectBattleCategory(cat)"
            >
              <span class="wb-battle-cat-head">
                <component :is="cat === 'raid_slab' ? Users : Swords" :size="14" />
                <strong>{{ ENDGAME_CATEGORY_META[cat].labelZh }}</strong>
                <span class="wb-battle-cat-count tabular-nums">
                  {{ ENDGAME_BOSS_CATALOG.filter((b) => b.category === cat).length }}
                </span>
              </span>
              <span class="wb-battle-cat-sub">{{ ENDGAME_CATEGORY_META[cat].modeTagZh }}</span>
            </button>
          </div>

          <div class="wb-muted" style="font-size: 12px; line-height: 1.5;">
            {{ ENDGAME_CATEGORY_META[selectedBattleCategory].descZh }}
          </div>

          <!-- Boss 头像芯片列表 -->
          <div style="display: flex; flex-wrap: wrap; gap: 7px;">
            <button
              v-for="boss in categoryBosses"
              :key="boss.id"
              type="button"
              class="wb-layer-chip wb-boss-pick-chip"
              :class="{ 'is-active': activeEndgameBoss.id === boss.id }"
              @click="selectEndgameBoss(boss.id)"
            >
              <PalAvatar :species="speciesMap.get(boss.bossSpeciesId)" :species-id="boss.bossSpeciesId" :size="22" :show-element="false" />
              <span style="font-weight: 600;">{{ boss.shortNameZh }}</span>
              <span class="wb-muted tabular-nums" style="font-size: 10.5px;">
                {{ boss.tiers.length > 1 ? `${boss.tiers.length}档` : `Lv.${boss.tiers[0].bossLevel}` }}
              </span>
            </button>
          </div>
        </section>

        <!-- 2. 当前 Boss 档案 + 难度梯度切换（明确区分普通 vs 高难 Lv.100 vs 【霸】Lv.80/120 vs 【极】91%减伤） -->
        <section class="wb-card wb-endgame-brief">
          <div class="wb-endgame-brief-top">
            <div style="display: flex; align-items: center; gap: 12px; flex: 1; min-width: min(280px, 100%);">
              <PalAvatar :species="speciesMap.get(endgameReport.boss.bossSpeciesId)" :species-id="endgameReport.boss.bossSpeciesId" :size="56" />
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                  <strong style="font-size: 16px; color: #f8fafc;">{{ endgameReport.boss.fullNameZh }}</strong>
                  <span class="wb-pill-stat tabular-nums" style="padding: 1px 8px; font-size: 11.5px;">
                    Lv.{{ endgameReport.tier.bossLevel }}
                  </span>
                  <span class="wb-pill-stat tabular-nums" style="padding: 1px 8px; font-size: 11.5px; color: #fcd34d; border-color: rgba(245,185,66,0.32);">
                    HP {{ endgameReport.tier.hpLabelZh }}
                  </span>
                  <span
                    v-if="endgameReport.tier.damageReductionPct !== undefined"
                    class="wb-pill-stat tabular-nums"
                    style="padding: 1px 8px; font-size: 11.5px; color: #fca5a5; border-color: rgba(248,113,113,0.32);"
                  >
                    减伤 {{ endgameReport.tier.damageReductionPct }}% · 攻 {{ endgameReport.tier.attackMultPct }}%
                  </span>
                </div>

                <!-- 属性与二阶段切换 -->
                <div style="display: flex; align-items: center; gap: 7px; flex-wrap: wrap; margin-top: 7px;">
                  <span class="wb-muted" style="font-size: 11.5px;">{{ endgameReport.boss.phase2Elements ? '一阶：' : '属性：' }}</span>
                  <span v-for="el in endgameReport.boss.bossElements" :key="`b1-${el}`" class="wb-el-chip">
                    <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
                    {{ getElementLabel(el, lang) }}
                  </span>
                  <ArrowRight :size="12" style="color: #5eead4;" />
                  <span style="font-size: 11.5px; color: #6ee7b7; font-weight: 600;">弱</span>
                  <span v-for="el in endgameReport.boss.counterElements" :key="`c1-${el}`" class="wb-el-chip is-counter">
                    <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
                    {{ getElementLabel(el, lang) }}
                  </span>

                  <template v-if="endgameReport.boss.phase2Elements && endgameReport.boss.phase2CounterElements">
                    <span class="wb-sep" style="margin: 0 2px;">|</span>
                    <span class="wb-muted" style="font-size: 11.5px;">二阶转：</span>
                    <span v-for="el in endgameReport.boss.phase2Elements" :key="`b2-${el}`" class="wb-el-chip">
                      <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
                      {{ getElementLabel(el, lang) }}
                    </span>
                    <ArrowRight :size="12" style="color: #fcd34d;" />
                    <span v-for="el in endgameReport.boss.phase2CounterElements" :key="`c2-${el}`" class="wb-el-chip is-counter">
                      <img :src="getElementIcon(el)" alt="" style="width: 13px; height: 13px;" />
                      {{ getElementLabel(el, lang) }}
                    </span>
                  </template>
                </div>
              </div>
            </div>

            <!-- 难度档位切换器（多难度 Boss 清晰对比普通 vs 高难 vs 【霸】/【极】） -->
            <div v-if="endgameReport.boss.tiers.length > 1" class="wb-tier-switch" role="tablist" aria-label="Boss 难度梯度">
              <button
                v-for="t in endgameReport.boss.tiers"
                :key="t.key"
                type="button"
                role="tab"
                class="wb-tier-btn"
                :class="{
                  'is-active': endgameReport.tier.key === t.key,
                  'is-extreme': t.key === 'supreme' || t.key === 'ultra' || (t.key === 'hard' && t.bossLevel >= 100),
                }"
                :aria-selected="endgameReport.tier.key === t.key"
                @click="selectedTierKey = t.key; userPickedComp = false"
              >
                <span style="font-weight: 700;">{{ t.labelZh }}</span>
                <span class="wb-tier-btn-sub tabular-nums">Lv.{{ t.bossLevel }} · {{ t.hpLabelZh }}</span>
              </button>
            </div>
          </div>

          <!-- 诚实的阶段定位与实档诊断结论 -->
          <div class="wb-endgame-verdict-strip" :class="`is-${endgameReport.verdictLevel}`">
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <n-tag size="small" :bordered="false" :type="verdictTagType(endgameReport.verdictLevel)">
                <template #icon>
                  <component :is="endgameReport.verdictLevel === 'ready' ? CheckCircle2 : ShieldAlert" :size="13" />
                </template>
                {{ endgameReport.verdictLabelZh }}
              </n-tag>
              <span style="font-size: 12.5px; color: #f1f5f9;">{{ endgameReport.verdictDetailZh }}</span>
            </div>
            <div class="wb-muted" style="font-size: 12px; line-height: 1.55; margin-top: 5px;">
              <strong style="color: #fcd34d;">难度梯度说明：</strong>{{ endgameReport.tier.stageVerdictZh }}
              <span style="margin: 0 6px; opacity: 0.4;">|</span>
              <strong style="color: #94a3b8;">实战机制：</strong>{{ endgameReport.tier.mechanicsZh }}
            </div>
          </div>

          <!-- 存档外硬门槛自核清单（满魂 / 金远古甲 / 传奇武器 / 料理） -->
          <div class="wb-external-check-bar">
            <span class="wb-external-check-label">实战外部门槛（游戏内自核）</span>
            <ul class="wb-external-check-list">
              <li v-for="(item, idx) in endgameReport.tier.externalChecklistZh" :key="idx">{{ item }}</li>
            </ul>
          </div>
        </section>

        <!-- 3A. 随身 5 帕体系化体检（高难塔主 / 奥沧鲸 / 枯星龙） -->
        <template v-if="endgameReport.mode === 'party' && activePartyComp">
          <!-- 方案切换条（系统自动选中仓库最接近的一套，支持自由切换对比） -->
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
            <div style="display: flex; align-items: center; gap: 7px; flex-wrap: wrap;">
              <span class="wb-muted" style="font-size: 12px;">按真实成型体系逐槽核验：</span>
              <button
                v-for="(c, idx) in endgameReport.comps"
                :key="c.comp.id"
                type="button"
                class="wb-layer-chip"
                :class="{ 'is-active': selectedCompIdx === idx }"
                @click="selectedCompIdx = idx; userPickedComp = true"
              >
                <span>{{ c.comp.labelZh }}</span>
                <span class="tabular-nums" style="font-size: 11px; opacity: 0.85;">
                  ({{ c.readySlotCount }}/5 达标 · {{ c.compScore }}%)
                </span>
              </button>
            </div>
            <span class="wb-muted" style="font-size: 11.5px;">
              主C看等级/星级/IV/虹词/觉醒 · 人形与保命拐只看 4★ 与对应光环词条，不误判属性
            </span>
          </div>

          <div class="wb-muted" style="font-size: 12px; padding: 0 2px;">
            <strong style="color: #5eead4;">{{ activePartyComp.comp.styleTagZh }}：</strong>{{ activePartyComp.comp.summaryZh }}
          </div>

          <!-- 5 槽位体检测评卡 -->
          <div class="wb-comp-audit-grid">
            <article
              v-for="(s, sIdx) in activePartyComp.slots"
              :key="`${activePartyComp.comp.id}-${sIdx}`"
              class="wb-card wb-comp-slot-card"
              :class="{ 'is-ready': s.ready, 'is-missing': !s.matchedPal }"
            >
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px;">
                <span class="wb-slot-role-pill" :class="slotRoleBadge(s.slot.role).cls">
                  {{ sIdx + 1 }} · {{ slotRoleBadge(s.slot.role).label }}
                </span>
                <span class="tabular-nums" style="font-size: 12px; font-weight: 700;" :style="{ color: s.ready ? '#34d399' : s.matchedPal ? '#fcd34d' : '#f87171' }">
                  {{ s.matchedPal ? `${s.score}%` : '暂缺' }}
                </span>
              </div>

              <!-- 物种与仓库匹配状态 -->
              <div style="display: flex; align-items: center; gap: 9px;">
                <PalAvatar
                  :species="speciesMap.get(s.matchedPal ? (speciesMap.get(s.matchedPal.speciesId)?.id ?? s.matchedPal.speciesId) : s.slot.speciesId)"
                  :species-id="s.matchedPal?.speciesId ?? s.slot.speciesId"
                  :size="40"
                />
                <div style="flex: 1; min-width: 0;">
                  <div style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap;">
                    <strong style="font-size: 13.5px; color: #f8fafc;">
                      {{ formatSpeciesDisplayName(s.matchedPal?.speciesId ?? s.slot.speciesId, speciesMap, lang) }}
                    </strong>
                    <span class="wb-muted" style="font-size: 11px;">{{ s.slot.roleTagZh }}</span>
                  </div>
                  <div v-if="s.matchedPal" class="wb-muted tabular-nums" style="font-size: 11.5px; margin-top: 2px;">
                    Lv.{{ s.matchedPal.level }} ·
                    <span style="color: var(--wb-gold);">{{ '★'.repeat(s.matchedPal.condensationStar) }}{{ '☆'.repeat(4 - s.matchedPal.condensationStar) }}</span>
                    <template v-if="s.matchedPal.awakeningTier > 0"> · 觉醒+{{ s.matchedPal.awakeningTier }}</template>
                  </div>
                  <div v-else style="font-size: 11.5px; color: #fca5a5; margin-top: 2px;">
                    要求 {{ s.slot.minStar }}★ · 仓库未持有
                  </div>
                </div>
              </div>

              <n-progress
                type="line"
                :percentage="s.score"
                :show-indicator="false"
                :status="s.ready ? 'success' : s.matchedPal ? 'warning' : 'error'"
              />

              <!-- 通过项与缺口 -->
              <div style="display: flex; flex-wrap: wrap; gap: 4px;">
                <n-tag v-for="ok in s.passedChecks" :key="ok" size="tiny" type="success" :bordered="false">✓ {{ ok }}</n-tag>
                <n-tag v-for="gap in s.gaps" :key="gap" size="tiny" type="error" :bordered="false">! {{ gap }}</n-tag>
              </div>

              <!-- 实宠词条或推荐词条 -->
              <div v-if="s.matchedPal && s.matchedPal.passiveIds.length > 0" style="display: flex; flex-wrap: wrap; gap: 4px;">
                <PassiveBadge
                  v-for="pid in s.matchedPal.passiveIds.slice(0, 4)"
                  :key="pid"
                  :skill-id="pid"
                  :skill-map="passiveMap"
                  :lang="lang"
                />
              </div>
              <div v-else class="wb-muted" style="font-size: 11px; line-height: 1.45;">
                {{ s.slot.noteZh }}
              </div>

              <!-- 底部定位/补齐操作 -->
              <div style="margin-top: auto; padding-top: 8px; border-top: 1px solid var(--wb-border); display: flex; justify-content: space-between; align-items: center; gap: 6px;">
                <button
                  type="button"
                  class="wb-action-jump"
                  @click="emit('breed-with-passives', { speciesId: s.slot.speciesId, passiveIds: s.slot.recommendedPassives })"
                >
                  去配种补齐 ↗
                </button>
                <n-button
                  v-if="s.matchedPal"
                  size="tiny"
                  quaternary
                  type="info"
                  @click="emit('locate-pal', s.matchedPal)"
                >
                  箱内定位 ↗
                </n-button>
                <n-button
                  v-else
                  size="tiny"
                  quaternary
                  type="info"
                  @click="emit('open-codex', s.slot.speciesId)"
                >
                  查栖息 ↗
                </n-button>
              </div>
            </article>
          </div>
        </template>

        <!-- 3B. 石板团本 15 帕据点军团审计（普通石板 vs【极】石板 91% 减伤） -->
        <template v-else-if="endgameReport.mode === 'raid_army'">
          <!-- 15 帕军团梯队总览 + 推荐量产军团物种 -->
          <section class="wb-card" style="display: flex; flex-direction: column; gap: 11px;">
            <div class="wb-raid-summary-row">
              <div class="wb-raid-kpi">
                <span class="wb-muted" style="font-size: 11.5px;">首发达标主力</span>
                <strong class="tabular-nums" style="font-size: 18px; color: #34d399;">
                  {{ endgameReport.readyCount }} / {{ endgameReport.targetRosterSize }}
                </strong>
              </div>
              <div class="wb-raid-kpi">
                <span class="wb-muted" style="font-size: 11.5px;">半成品（待拉星/级）</span>
                <strong class="tabular-nums" style="font-size: 18px; color: #fcd34d;">{{ endgameReport.partialCount }}</strong>
              </div>
              <div class="wb-raid-kpi">
                <span class="wb-muted" style="font-size: 11.5px;">需重练/未克制</span>
                <strong class="tabular-nums" style="font-size: 18px; color: #f87171;">{{ endgameReport.weakCount }}</strong>
              </div>
              <div class="wb-raid-kpi">
                <span class="wb-muted" style="font-size: 11.5px;">仓库达标替补池</span>
                <strong class="tabular-nums" style="font-size: 18px; color: #5eead4;">{{ endgameReport.backupReadyCount }} 只</strong>
              </div>
            </div>

            <!-- 推荐批量孵化军团物种（点即跳配种计算器） -->
            <div
              v-if="endgameReport.tier.recommendedArmySpecies && endgameReport.tier.recommendedArmySpecies.length > 0"
              style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding-top: 9px; border-top: 1px solid var(--wb-border);"
            >
              <span class="wb-muted" style="font-size: 12px;">推荐量产军团物种：</span>
              <button
                v-for="rec in endgameReport.tier.recommendedArmySpecies"
                :key="rec.speciesId"
                type="button"
                class="wb-boss-pal-chip"
                @click="emit('breed-with-passives', { speciesId: rec.speciesId, passiveIds: ['WorldTree_ATK', 'PAL_ALLAttack_up3', 'MutationPal_Immortal', 'CoolTimeReduction_Up_1'] })"
              >
                <PalAvatar :species="speciesMap.get(rec.speciesId)" :species-id="rec.speciesId" :size="20" />
                <strong style="font-size: 12px; color: #f8fafc;">{{ formatSpeciesDisplayName(rec.speciesId, speciesMap, lang) }}</strong>
                <span class="wb-boss-pal-role">{{ rec.tagZh }}</span>
              </button>
            </div>
          </section>

          <!-- Top 15 团本军团成员明细 -->
          <div class="wb-card-grid-3">
            <div v-for="(cand, cIdx) in endgameReport.roster" :key="cand.pal.instanceId" class="wb-card wb-card-interactive">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 9px; gap: 8px;">
                <div style="display: flex; align-items: center; gap: 9px; min-width: 0;">
                  <PalAvatar :species="speciesMap.get(cand.pal.speciesId)" :species-id="cand.pal.speciesId" :size="40" />
                  <div style="min-width: 0;">
                    <div style="display: flex; align-items: center; gap: 5px; flex-wrap: wrap;">
                      <span class="wb-muted tabular-nums" style="font-size: 11px;">#{{ cIdx + 1 }}</span>
                      <PalElementIcons :elements="speciesMap.get(cand.pal.speciesId)?.elements" :size="13" :lang="lang" />
                      <strong style="font-size: 13.5px;">{{ formatSpeciesDisplayName(cand.pal.speciesId, speciesMap, lang) }}</strong>
                    </div>
                    <div class="wb-muted tabular-nums" style="font-size: 11.5px;">
                      Lv.{{ cand.pal.level }} ·
                      <span style="color: var(--wb-gold);">{{ '★'.repeat(cand.pal.condensationStar) }}{{ '☆'.repeat(4 - cand.pal.condensationStar) }}</span>
                      · <span style="color: #5eead4;">{{ cand.phaseMatchZh }}</span>
                    </div>
                  </div>
                </div>
                <n-button size="tiny" secondary type="info" @click="emit('locate-pal', cand.pal)">定位 ↗</n-button>
              </div>

              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                <span class="wb-muted" style="font-size: 11.5px;">军团战备度</span>
                <b
                  class="tabular-nums"
                  :style="{ color: cand.bucket === 'ready' ? 'var(--wb-emerald)' : cand.bucket === 'partial' ? 'var(--wb-gold)' : '#f87171' }"
                >
                  {{ cand.score }}%
                </b>
              </div>
              <n-progress
                type="line"
                :percentage="cand.score"
                :show-indicator="false"
                :status="cand.bucket === 'ready' ? 'success' : cand.bucket === 'partial' ? 'warning' : 'error'"
                style="margin-bottom: 9px;"
              />

              <n-space size="small" style="margin-bottom: 8px;">
                <n-tag v-for="ok in cand.passedChecks" :key="ok" size="tiny" type="success" :bordered="false">✓ {{ ok }}</n-tag>
                <n-tag v-for="gap in cand.gaps" :key="gap" size="tiny" type="error" :bordered="false">! {{ gap }}</n-tag>
              </n-space>

              <div style="padding-top: 7px; border-top: 1px solid var(--wb-border); display: flex; flex-wrap: wrap; gap: 5px; align-items: center;">
                <span class="wb-muted" style="font-size: 11.5px;">配招：</span>
                <n-tag
                  v-for="sk in cand.pal.equippedActiveSkills"
                  :key="sk"
                  size="tiny"
                  :bordered="false"
                  :style="
                    isTrapSkill(sk)
                      ? { background: 'rgba(248,113,113,0.16)', color: '#fca5a5' }
                      : { background: 'rgba(45,212,191,0.12)', color: '#99f6e4' }
                  "
                >
                  {{ formatActiveSkillName(sk) }}{{ isTrapSkill(sk) ? ' (陷阱)' : '' }}
                </n-tag>
                <span v-if="cand.pal.equippedActiveSkills.length === 0" class="wb-muted" style="font-size: 11.5px;">未读取主动技</span>
              </div>
            </div>
          </div>
        </template>
      </div>
    </template>
  </div>
</template>
