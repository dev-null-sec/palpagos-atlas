<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { NInput, NModal } from 'naive-ui';
import { BookOpen, Compass, MapPin, Package, Search, Sparkles, Swords, Zap } from 'lucide-vue-next';
import type { EncyclopediaExtraBundle } from '@/contracts/encyclopedia';
import { getCachedEncyclopediaExtra, loadEncyclopediaExtra } from '@/contracts/encyclopedia';
import type { GameDataBundle } from '@/contracts/game-data';
import { ENDGAME_BOSS_CATALOG, type EndgameDifficultyKey } from '@/data/endgame-bosses';
import { ENDGAME_BOSS_EN } from '@/i18n/data-en';
import { matchesLocalizedSearch, startsWithLocalizedSearch } from '@/utils/search-match';
import type { WorkbenchTab } from '@/views/OverviewView.vue';

export type QuickSearchResultAction =
  | { kind: 'pal'; speciesId: string }
  | { kind: 'item'; itemId: string }
  | { kind: 'passive'; passiveId: string }
  | { kind: 'skill'; skillId: string }
  | { kind: 'marker'; guid: string }
  | { kind: 'boss'; bossId: string; tierKey?: EndgameDifficultyKey }
  | { kind: 'route'; tab: WorkbenchTab; subTab?: string };

interface QuickSearchHit {
  key: string;
  group: 'pal' | 'item' | 'boss' | 'marker' | 'skill' | 'guide';
  title: string;
  subtitle: string;
  badge: string;
  iconPath?: string;
  action: QuickSearchResultAction;
  priority: number;
}

const props = defineProps<{
  show: boolean;
  gameData: GameDataBundle;
  lang: 'zh' | 'en';
}>();

const emit = defineEmits<{
  (e: 'update:show', value: boolean): void;
  (e: 'select', action: QuickSearchResultAction): void;
}>();

const isZh = computed(() => props.lang === 'zh');
const query = ref('');
const activeIndex = ref(0);
const inputRef = ref<{ focus?: () => void } | null>(null);
const extraData = ref<EncyclopediaExtraBundle | null>(getCachedEncyclopediaExtra());

const GUIDE_SHORTCUTS: Array<{
  id: string;
  titleZh: string;
  titleEn: string;
  subZh: string;
  subEn: string;
  keywordsZh: string[];
  keywordsEn: string[];
  action: QuickSearchResultAction;
}> = [
  {
    id: 'early_combat',
    titleZh: '前中期开荒过渡 · 抓来即用战力与纯移速坐骑',
    titleEn: 'Early & Mid-Game Catch-and-Use Fighters & Speed Mounts',
    subZh: '零配种零升星实战排名 + 空/陆/水/滑翔速度跃迁',
    subEn: 'Zero-breed fighter tiers & pure sprint-speed mount ladders',
    keywordsZh: ['开荒', '过渡', '坐骑', '移速', '战力', '抓来即用', '滑翔'],
    keywordsEn: ['early', 'mount', 'speed', 'glider', 'fighter', 'starter'],
    action: { kind: 'route', tab: 'teams', subTab: 'early' },
  },
  {
    id: 'resource_plan',
    titleZh: '资源规划与肉猪解体流水线（铬铁矿 / 原油 / 珊瑚矿 / 古代核心）',
    titleEn: 'Resource Planning & Butcher Pipelines (Chromite / Oil / Coralum)',
    subZh: '矿点、解体产出、稀有素材与远征渠道汇总',
    subEn: 'Ore farming, butcher loops, scarce drops & expeditions',
    keywordsZh: ['资源', '肉猪', '解体', '铬铁矿', '原油', '珊瑚矿', '六棱晶', '古代核心', '矿石'],
    keywordsEn: ['resource', 'butcher', 'chromite', 'oil', 'coralum', 'hexolite', 'ancient core'],
    action: { kind: 'route', tab: 'guide', subTab: 'resource_plan' },
  },
  {
    id: 'skill_books',
    titleZh: '暗系满书与实用技能书获取途径',
    titleEn: 'Dark Nocturnal Workers & Work Suitability Skill Books',
    subZh: '9 工种满级暗系方案 + 技能书五大刷取渠道',
    subEn: 'Nocturnal Lv.5 worker picks & 5 ways to farm work books',
    keywordsZh: ['技能书', '应用书', '暗系', '满书', '打工', '夜行'],
    keywordsEn: ['skill book', 'work book', 'dark worker', 'nocturnal', 'applied'],
    action: { kind: 'route', tab: 'guide', subTab: 'base_books' },
  },
  {
    id: 'breeding_pipe',
    titleZh: '配种词条路线规划器 & 手术台省蛋糕指南',
    titleEn: 'Breeding Route Solver & Surgery Table Cake-Saver',
    subZh: '结合仓库库存算 2–4 代最短路径 + 必换永久词条芯片',
    subEn: '2–4 gen inventory breeding solver & permanent Surgery Implants',
    keywordsZh: ['配种', '蛋糕', '手术台', '芯片', '词条遗传', '双蛋'],
    keywordsEn: ['breeding', 'cake', 'surgery', 'implant', 'passive'],
    action: { kind: 'route', tab: 'breeding', subTab: 'breeding' },
  },
  {
    id: 'egg_expedition_souls',
    titleZh: '帕鲁蛋孵化对照表 / 19 条远征站路线 / 帕鲁之魂与翠叶鼠捕获力',
    titleEn: 'Pal Egg Hatch Table · 19 Expeditions · Pal Souls & Effigy Ranks',
    subZh: '查大/巨大蛋温控与孵化物种、远征战力门槛与掉落、小中大巨魂满级总消耗',
    subEn: 'Egg temps & hatch pools, Expedition power & loot, Pal Soul & Lifmunk Effigy tables',
    keywordsZh: ['蛋', '帕鲁蛋', '巨大暗黑蛋', '龙蛋', '冰冻蛋', '孵蛋', '远征', '帕鲁之魂', '巨魂', '大魂', '翠叶鼠', '捕获率'],
    keywordsEn: ['egg', 'hatch', 'incubator', 'expedition', 'pal soul', 'soul', 'effigy', 'capture rate'],
    action: { kind: 'route', tab: 'guide', subTab: 'reference_tables' },
  },
  {
    id: 'base_ops',
    titleZh: '公会据点产能与 24h 挂机体检',
    titleEn: 'Guild Base Output & 24h Idle Health Audit',
    subZh: '夜班停工诊断、研究所加成、床位/饲料/搬运平衡',
    subEn: 'Night-shift check, Lab Research bonuses & logistics audit',
    keywordsZh: ['据点', '产能', '挂机', '夜班', '研究所', '原油', '搬运'],
    keywordsEn: ['base', 'camp', 'night', 'research', 'lab', 'idle'],
    action: { kind: 'route', tab: 'base' },
  },
];

watch(
  () => props.show,
  async (open) => {
    if (!open) return;
    query.value = '';
    activeIndex.value = 0;
    await nextTick();
    inputRef.value?.focus?.();
    if (!extraData.value) {
      extraData.value = await loadEncyclopediaExtra();
    }
  }
);

function runSearch(q: string, searchLang: 'zh' | 'en'): QuickSearchHit[] {
  const hits: QuickSearchHit[] = [];

  // 1. 攻略专题快捷入口
  for (const g of GUIDE_SHORTCUTS) {
    if (
      matchesLocalizedSearch(
        q,
        { zh: [g.titleZh, ...g.keywordsZh], zhDesc: [g.subZh], en: [g.titleEn, g.subEn, ...g.keywordsEn] },
        searchLang
      )
    ) {
      hits.push({
        key: `guide:${g.id}`,
        group: 'guide',
        title: isZh.value ? g.titleZh : g.titleEn,
        subtitle: isZh.value ? g.subZh : g.subEn,
        badge: isZh.value ? '攻略直达' : 'Guide',
        action: g.action,
        priority: 1,
      });
    }
  }

  // 2. 高塔与终局 Boss
  for (const b of ENDGAME_BOSS_CATALOG) {
    const enInfo = ENDGAME_BOSS_EN[b.id];
    const ok = matchesLocalizedSearch(
      q,
      {
        zh: [b.shortNameZh, b.fullNameZh, b.locationZh],
        en: [enInfo?.shortName ?? b.shortNameZh, enInfo?.fullName ?? b.fullNameZh, enInfo?.location ?? ''],
      },
      searchLang
    );
    if (ok) {
      const normalTier = b.tiers[0];
      hits.push({
        key: `boss:${b.id}`,
        group: 'boss',
        title: isZh.value ? b.shortNameZh : (enInfo?.shortName ?? b.shortNameZh),
        subtitle: isZh.value
          ? `${b.locationZh} · Lv.${normalTier?.bossLevel ?? 60}${b.tiers.length > 1 ? `–${b.tiers[b.tiers.length - 1].bossLevel}` : ''}`
          : `${enInfo?.location ?? b.locationZh} · Lv.${normalTier?.bossLevel ?? 60}`,
        badge: isZh.value ? '备战体检' : 'Boss Audit',
        action: { kind: 'boss', bossId: b.id, tierKey: normalTier?.key },
        priority: 2,
      });
    }
  }

  // 3. 帕鲁物种（最多 8 条）
  const palHits: QuickSearchHit[] = [];
  for (const sp of props.gameData.species) {
    if (
      matchesLocalizedSearch(
        q,
        {
          zh: [sp.nameZh, sp.partnerSkillNameZh],
          en: [sp.nameEn, sp.partnerSkillNameEn],
          common: [sp.zukanIndex, `#${sp.zukanIndex}`],
        },
        searchLang
      )
    ) {
      const exact = startsWithLocalizedSearch(q, sp.nameZh, sp.nameEn, searchLang);
      palHits.push({
        key: `pal:${sp.id}`,
        group: 'pal',
        title: `#${sp.zukanIndex} ${isZh.value ? sp.nameZh : sp.nameEn}`,
        subtitle: isZh.value
          ? `${sp.nameEn}${sp.catchableMinLevel ? ` · 最低可抓 Lv.${sp.catchableMinLevel}` : ''}`
          : `${sp.catchableMinLevel ? `Catch Lv.${sp.catchableMinLevel}` : 'Special / Breeding'}`,
        badge: isZh.value ? '帕鲁图鉴' : 'Paldeck',
        iconPath: sp.iconPath,
        action: { kind: 'pal', speciesId: sp.id },
        priority: exact ? 0 : 3,
      });
    }
  }
  palHits.sort((a, b) => a.priority - b.priority);
  hits.push(...palHits.slice(0, 8));

  // 4. 地图关键标点（高塔 / 商人 / 鉴赏家 / 经典矿点油井 / 防空塔 / 头目 / 捕食者 / 通缉犯 / 油田 / 传送点，最多 6 条）
  const markerHits: QuickSearchHit[] = [];
  const IMPORTANT_MARKER_TYPES = new Set([
    'tower_boss',
    'merchant',
    'pal_critic',
    'resource_cluster',
    'aa_tower',
    'field_boss',
    'predator_boss',
    'bounty_target',
    'schematic_drop',
    'fast_travel',
  ]);
  for (const m of props.gameData.markers) {
    if (!IMPORTANT_MARKER_TYPES.has(m.type) || !m.guid) continue;
    if (
      matchesLocalizedSearch(
        q,
        {
          zh: [m.nameZh, m.regionZh],
          en: [m.nameEn, m.regionEn],
          common: [`${m.gameX},${m.gameY}`],
        },
        searchLang
      )
    ) {
      const exact = startsWithLocalizedSearch(q, m.nameZh, m.nameEn, searchLang);
      markerHits.push({
        key: `marker:${m.guid}`,
        group: 'marker',
        title: isZh.value ? m.nameZh : (m.nameEn || m.nameZh),
        subtitle: `${isZh.value ? m.regionZh : m.regionEn}${m.recommendedLevel ? ` · Lv.${m.recommendedLevel}` : ''} · (${m.gameX}, ${m.gameY})`,
        badge: m.type === 'tower_boss'
          ? (isZh.value ? '地图高塔' : 'Tower Pin')
          : (isZh.value ? '地图定位' : 'Map Pin'),
        iconPath: m.type === 'tower_boss' ? './icons/map/tower_boss.webp' : m.iconPath,
        action: { kind: 'marker', guid: m.guid },
        priority: m.type === 'tower_boss' ? 1 : exact ? 2 : 4,
      });
    }
  }
  markerHits.sort((a, b) => a.priority - b.priority);
  hits.push(...markerHits.slice(0, 6));

  // 5. 物品与配方（最多 8 条）
  if (extraData.value) {
    const itemHits: QuickSearchHit[] = [];
    for (const it of extraData.value.items) {
      if (
        matchesLocalizedSearch(
          q,
          { zh: [it.nameZh], zhDesc: [it.descZh], en: [it.nameEn, it.descEn] },
          searchLang
        )
      ) {
        const exact = startsWithLocalizedSearch(q, it.nameZh, it.nameEn, searchLang);
        itemHits.push({
          key: `item:${it.id}`,
          group: 'item',
          title: isZh.value ? it.nameZh : it.nameEn,
          subtitle: isZh.value
            ? `${it.nameEn}${it.price > 0 ? ` · ${it.price.toLocaleString()} G` : ''}`
            : `${it.price > 0 ? `${it.price.toLocaleString()} G` : it.category}`,
          badge: isZh.value ? '物品配方' : 'Item',
          iconPath: it.iconPath,
          action: { kind: 'item', itemId: it.id },
          priority: exact ? 1 : 5,
        });
      }
    }
    itemHits.sort((a, b) => a.priority - b.priority);
    hits.push(...itemHits.slice(0, 8));
  }

  // 6. 被动词条 & 主动技能（各最多 4 条）
  const passiveHits: QuickSearchHit[] = [];
  for (const p of props.gameData.passives) {
    if (matchesLocalizedSearch(q, { zh: [p.nameZh], zhDesc: [p.descZh], en: [p.nameEn, p.descEn] }, searchLang)) {
      passiveHits.push({
        key: `passive:${p.id}`,
        group: 'skill',
        title: isZh.value ? p.nameZh : p.nameEn,
        subtitle: isZh.value ? p.nameEn : p.tier,
        badge: isZh.value ? '被动词条' : 'Passive',
        action: { kind: 'passive', passiveId: p.id },
        priority: 6,
      });
      if (passiveHits.length >= 4) break;
    }
  }
  hits.push(...passiveHits);

  const activeHits: QuickSearchHit[] = [];
  for (const sk of props.gameData.activeSkills ?? []) {
    if (matchesLocalizedSearch(q, { zh: [sk.nameZh], zhDesc: [sk.descZh], en: [sk.nameEn, sk.descEn] }, searchLang)) {
      activeHits.push({
        key: `skill:${sk.id}`,
        group: 'skill',
        title: isZh.value ? sk.nameZh : sk.nameEn,
        subtitle: isZh.value
          ? `威力 ${sk.power} · CT ${sk.cooldown}s${sk.hasSkillFruit ? ' · 有技能果' : ' · 无果实'}`
          : `Power ${sk.power} · CT ${sk.cooldown}s`,
        badge: isZh.value ? '主动技能' : 'Active Skill',
        action: { kind: 'skill', skillId: sk.id },
        priority: 6,
      });
      if (activeHits.length >= 4) break;
    }
  }
  hits.push(...activeHits);

  return hits.sort((a, b) => a.priority - b.priority).slice(0, 20);
}

const searchOutcome = computed<{ hits: QuickSearchHit[]; usedEnFallback: boolean }>(() => {
  const q = query.value.trim();
  if (!q) {
    return {
      usedEnFallback: false,
      hits: GUIDE_SHORTCUTS.map((g) => ({
        key: `guide:${g.id}`,
        group: 'guide' as const,
        title: isZh.value ? g.titleZh : g.titleEn,
        subtitle: isZh.value ? g.subZh : g.subEn,
        badge: isZh.value ? '高频入口' : 'Shortcut',
        action: g.action,
        priority: 0,
      })),
    };
  }
  const primary = runSearch(q, props.lang);
  if (primary.length > 0) {
    return { hits: primary, usedEnFallback: false };
  }
  // 中文模式下若用户输入纯英文名（如 Anubis / Jetragon / Hexolite）且中文/拼音零命中，优雅兜底英文名检索
  if (props.lang === 'zh' && /^[a-z0-9\s'-]{3,}$/i.test(q)) {
    const enHits = runSearch(q, 'en');
    return { hits: enHits, usedEnFallback: enHits.length > 0 };
  }
  return { hits: [], usedEnFallback: false };
});

const results = computed<QuickSearchHit[]>(() => searchOutcome.value.hits);
const usedEnFallback = computed(() => searchOutcome.value.usedEnFallback);

watch(results, () => {
  activeIndex.value = 0;
});

function pickHit(hit: QuickSearchHit) {
  emit('update:show', false);
  emit('select', hit.action);
}

function onKeydown(e: KeyboardEvent) {
  if (results.value.length === 0) return;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    activeIndex.value = (activeIndex.value + 1) % results.value.length;
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    activeIndex.value = (activeIndex.value - 1 + results.value.length) % results.value.length;
  } else if (e.key === 'Enter') {
    e.preventDefault();
    const target = results.value[activeIndex.value];
    if (target) pickHit(target);
  }
}

function groupIcon(group: QuickSearchHit['group']) {
  if (group === 'pal') return Sparkles;
  if (group === 'item') return Package;
  if (group === 'boss') return Swords;
  if (group === 'marker') return MapPin;
  if (group === 'skill') return Zap;
  return BookOpen;
}
</script>

<template>
  <n-modal
    :show="show"
    preset="card"
    :bordered="false"
    :closable="true"
    style="width: min(620px, 94vw); margin-top: 7vh;"
    :content-style="{ padding: '12px 14px 14px' }"
    :header-style="{ padding: '12px 14px 6px' }"
    @update:show="(v) => emit('update:show', v)"
  >
    <template #header>
      <div style="display: flex; align-items: center; gap: 8px; font-size: 14px;">
        <Compass :size="15" style="color: var(--wb-accent);" />
        <span>{{ isZh ? '全站快捷搜索' : 'Global Quick Search' }}</span>
        <span class="wb-muted" style="font-size: 11.5px; font-weight: 400;">
          {{ isZh ? '帕鲁 · 物品 · 高塔/头目 · 技能 · 攻略一键直达' : 'Pals · Items · Towers · Skills · Guides' }}
        </span>
      </div>
    </template>

    <div style="display: flex; flex-direction: column; gap: 10px;" @keydown="onKeydown">
      <n-input
        ref="inputRef"
        v-model:value="query"
        size="medium"
        clearable
        :placeholder="isZh ? '搜帕鲁 / 物品 / 高塔 / 词条 / SAN / 铬铁矿 / 英文名…' : 'Search Pal, item, Tower, skill, map pin, or guide…'"
      >
        <template #prefix><Search :size="15" style="color: var(--wb-muted);" /></template>
      </n-input>

      <div v-if="usedEnFallback" class="wb-muted" style="font-size: 11.5px;">
        {{ isZh ? '中文与拼音无直接命中，已自动按英文原名兜底匹配：' : '' }}
      </div>

      <div v-if="results.length === 0" class="wb-muted" style="padding: 28px 12px; text-align: center; font-size: 13px;">
        {{ isZh ? '未找到匹配结果，可换拼音首字母（如 kwl）或物品/帕鲁关键词试试。' : 'No matching entries found.' }}
      </div>

      <div v-else style="max-height: min(440px, 56vh); overflow-y: auto; display: flex; flex-direction: column; gap: 4px; padding-right: 2px;">
        <button
          v-for="(hit, idx) in results"
          :key="hit.key"
          type="button"
          class="wb-list-item-interactive"
          :class="{ 'is-selected': idx === activeIndex }"
          style="display: flex; align-items: center; gap: 10px; padding: 8px 10px; width: 100%; text-align: left;"
          @mouseenter="activeIndex = idx"
          @click="pickHit(hit)"
        >
          <img
            v-if="hit.iconPath"
            :src="hit.iconPath"
            alt=""
            style="width: 26px; height: 26px; border-radius: 6px; object-fit: contain; background: var(--wb-surface-2); padding: 2px; flex-shrink: 0;"
          />
          <div
            v-else
            style="width: 26px; height: 26px; border-radius: 6px; background: var(--wb-surface-2); display: flex; align-items: center; justify-content: center; flex-shrink: 0; color: var(--wb-accent-soft);"
          >
            <component :is="groupIcon(hit.group)" :size="14" />
          </div>
          <div style="flex: 1; min-width: 0;">
            <div style="font-size: 13px; font-weight: 600; color: var(--wb-text-strong); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
              {{ hit.title }}
            </div>
            <div class="wb-muted" style="font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
              {{ hit.subtitle }}
            </div>
          </div>
          <span class="wb-pill-stat" style="font-size: 10.5px; padding: 1px 7px; flex-shrink: 0;">
            {{ hit.badge }}
          </span>
        </button>
      </div>

      <div class="wb-muted" style="display: flex; justify-content: space-between; font-size: 11px; padding-top: 6px; border-top: 1px solid var(--wb-border);">
        <span>{{ isZh ? '↑↓ 选择 · Enter 直达 · Esc 关闭' : '↑↓ Move · Enter Open · Esc Close' }}</span>
        <span>{{ isZh ? '支持全拼 / 首字母 / SAN·IV·DPS 缩写 / 英文名' : 'Instant cross-module jump' }}</span>
      </div>
    </div>
  </n-modal>
</template>
