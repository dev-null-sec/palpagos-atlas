<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NCollapse, NCollapseItem, NInput, NPagination, NRadioButton, NRadioGroup, NSelect, NSwitch, NTabs, NTabPane, NTag, NSpace } from 'naive-ui';
import type { GameDataBundle, SchematicDef } from '@/contracts/game-data';
import type { GuildSummary, ParsedPalInstance, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import { buildSpeciesLookup } from '@/workers/base-audit.core';
import { formatSpeciesDisplayName } from '@/utils/display-names';
import PassiveBadge from '@/components/PassiveBadge.vue';
import PalAvatar from '@/components/PalAvatar.vue';

const props = defineProps<{
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  guild?: GuildSummary;
  gameData: GameDataBundle;
  highlightedPalId?: string;
  techFilterEnabled?: boolean;
  lang: 'zh' | 'en';
}>();
const isZh = computed(() => props.lang === 'zh');

const keyword = ref('');
const locationFilter = ref<'all' | 'palbox' | 'global_storage' | 'base' | 'party'>('all');
const genderFilter = ref<'all' | 'Male' | 'Female'>('all');
const endgameOnly = ref(false);
const palSortBy = ref<'iv' | 'level' | 'awakening' | 'star'>('iv');

const schematicKeyword = ref('');
const schematicFilter = ref<'all' | 'missing' | 'owned'>('all');
const schematicRarity = ref<'all' | 'legendary' | 'epic'>('all');
const schematicSlot = ref<'all' | 'weapon' | 'armor' | 'helm' | 'accessory'>('all');

const speciesMap = computed(() => buildSpeciesLookup(props.gameData.species));
const passiveMap = computed(() => new Map(props.gameData.passives.map((p) => [p.id, p])));

const palPage = ref(1);
const palPageSize = 36;
const schematicPage = ref(1);
const schematicPageSize = 48;

const palStats = computed(() => {
  const total = props.save.pals.length;
  const globalCount = props.save.pals.filter((p) => p.location.kind === 'global_storage').length;
  const fourStar = props.save.pals.filter((p) => p.condensationStar >= 4).length;
  const awakened = props.save.pals.filter((p) => p.awakeningTier > 0 || p.isMutated).length;
  return { total, globalCount, fourStar, awakened };
});

const filteredPals = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  const rows = props.save.pals.filter((p) => {
    if (locationFilter.value !== 'all' && p.location.kind !== locationFilter.value) return false;
    if (genderFilter.value !== 'all' && p.gender !== genderFilter.value) return false;
    if (endgameOnly.value && p.awakeningTier === 0 && !p.isMutated) return false;
    if (!kw) return true;
    const sp = speciesMap.value.get(p.speciesId);
    const displayName = formatSpeciesDisplayName(p.speciesId, speciesMap.value, props.lang);
    const passiveNames = p.passiveIds.map((pid) => passiveMap.value.get(pid)?.nameZh ?? pid).join(' ');
    const hay = `${displayName} ${sp?.nameEn ?? ''} ${p.speciesId} ${p.nickname ?? ''} ${p.mutationTag ?? ''} ${passiveNames}`.toLowerCase();
    return hay.includes(kw);
  });
  return [...rows].sort((a, b) => {
    if (palSortBy.value === 'level') return b.level - a.level;
    if (palSortBy.value === 'awakening') return b.awakeningTier - a.awakeningTier || b.level - a.level;
    if (palSortBy.value === 'star') return b.condensationStar - a.condensationStar || b.level - a.level;
    return (
      (b.ivs.hp + Math.max(b.ivs.shot, b.ivs.melee) + b.ivs.defense) -
      (a.ivs.hp + Math.max(a.ivs.shot, a.ivs.melee) + a.ivs.defense)
    );
  });
});

const displayedPals = computed(() => {
  const start = (palPage.value - 1) * palPageSize;
  return filteredPals.value.slice(start, start + palPageSize);
});

watch([keyword, locationFilter, genderFilter, endgameOnly, palSortBy, () => props.save.pals], () => {
  palPage.value = 1;
});

watch(
  () => props.highlightedPalId,
  (hid) => {
    if (!hid) return;
    const idx = filteredPals.value.findIndex((p) => p.instanceId === hid);
    if (idx >= 0) {
      palPage.value = Math.floor(idx / palPageSize) + 1;
    }
  },
  { immediate: true }
);

const ownedSchematicSet = computed(() => {
  const set = new Set<string>(props.player.ownedSchematicItemIds);
  const camps = props.guild
    ? props.save.baseCamps.filter((b) => b.guildId === props.guild?.guildId)
    : props.save.baseCamps;
  for (const camp of camps) {
    for (const sid of camp.storedSchematicItemIds) set.add(sid);
  }
  return set;
});

const ownedSchematicCount = computed(
  () => props.gameData.schematics.filter((s) => ownedSchematicSet.value.has(s.itemId)).length
);

const filteredSchematics = computed(() => {
  const kw = schematicKeyword.value.trim().toLowerCase();
  return props.gameData.schematics.filter((sc) => {
    if (props.techFilterEnabled && sc.unlockTechLevel && sc.unlockTechLevel > props.player.level + 5) return false;
    const owned = ownedSchematicSet.value.has(sc.itemId);
    if (schematicFilter.value === 'missing' && owned) return false;
    if (schematicFilter.value === 'owned' && !owned) return false;
    if (schematicRarity.value !== 'all' && sc.rarity !== schematicRarity.value) return false;
    if (schematicSlot.value !== 'all' && sc.slotType !== schematicSlot.value) return false;
    if (!kw) return true;
    return `${sc.nameZh} ${sc.nameEn} ${sc.itemId} ${sc.dropSourceZh}`.toLowerCase().includes(kw);
  });
});

const displayedSchematics = computed(() => {
  const start = (schematicPage.value - 1) * schematicPageSize;
  return filteredSchematics.value.slice(start, start + schematicPageSize);
});

watch([schematicKeyword, schematicFilter, schematicRarity, schematicSlot], () => {
  schematicPage.value = 1;
});

function slotLabel(slot: SchematicDef['slotType']): string {
  switch (slot) {
    case 'weapon':
      return '武器';
    case 'armor':
      return '防具';
    case 'helm':
      return '头盔';
    case 'shield':
      return '护盾';
    case 'accessory':
      return '饰品';
    default:
      return '装备';
  }
}

function formatLoc(p: ParsedPalInstance): string {
  if (p.location.kind === 'palbox') return `帕鲁箱 P${p.location.boxPage ?? '?'}-${p.location.boxSlot ?? '?'}`;
  if (p.location.kind === 'global_storage') return `全局箱 P${p.location.boxPage ?? '?'}-${p.location.boxSlot ?? '?'}`;
  if (p.location.kind === 'base') return '据点在岗';
  if (p.location.kind === 'party') return '随身队伍';
  return '其他';
}

function ivColor(v: number): string {
  if (v >= 95) return '#f5b942';
  if (v >= 80) return '#34d399';
  return '#38bdf8';
}

const condensationSummary = computed(() => {
  const counts = new Map<string, number>();
  for (const p of props.save.pals) {
    const key = speciesMap.value.get(p.speciesId)?.id ?? p.speciesId;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return props.gameData.species
    .map((s) => ({
      species: s,
      owned: counts.get(s.id) ?? 0,
      captured: props.player.palCaptureCounts[s.id] ?? 0,
    }))
    .filter((x) => x.owned > 0 || x.captured > 0);
});
</script>

<template>
  <div style="display: flex; flex-direction: column; gap: 16px;">
    <div class="wb-page-header" style="margin-bottom: 0;">
      <div>
        <h1 class="wb-page-title">{{ isZh ? '帕鲁全库与设计图查漏' : 'Palbox, Global Storage & Schematics' }}</h1>
        <p class="wb-page-sub">{{ isZh ? '跨世界全局箱 + 帕鲁箱多维秒查，并自动合并背包与公会储物箱盘点传奇设计图' : 'Inspect Palbox/Global Storage Pals & audit inventory + guild chest schematics' }}</p>
      </div>
    </div>

    <n-tabs type="line" animated>
      <n-tab-pane name="palbox" :tab="isZh ? '帕鲁箱与全局箱透视（觉醒/突变/IV）' : 'Palbox & Global Storage'">
        <div style="display: flex; flex-direction: column; gap: 14px;">
          <div class="wb-card" style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px;">
            <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center;">
              <span class="wb-pill-stat">入库总数：<b class="tabular-nums">{{ palStats.total }}</b></span>
              <span class="wb-pill-stat">跨世界全局箱：<b class="tabular-nums" style="color: var(--wb-accent);">{{ palStats.globalCount }}</b></span>
              <span class="wb-pill-stat">满 4 星浓缩：<b class="tabular-nums" style="color: var(--wb-gold);">{{ palStats.fourStar }}</b></span>
              <span class="wb-pill-stat">1.0 觉醒/突变：<b class="tabular-nums" style="color: var(--wb-emerald);">{{ palStats.awakened }}</b></span>
            </div>

            <div style="display: flex; flex-wrap: wrap; gap: 8px; align-items: center;">
              <n-input v-model:value="keyword" size="small" placeholder="搜物种 / 昵称 / 突变 / 词条" clearable style="width: 210px;" />
              <n-radio-group v-model:value="locationFilter" size="small">
                <n-radio-button value="all">全部</n-radio-button>
                <n-radio-button value="palbox">帕鲁箱</n-radio-button>
                <n-radio-button value="global_storage">全局箱</n-radio-button>
                <n-radio-button value="base">据点</n-radio-button>
                <n-radio-button value="party">队伍</n-radio-button>
              </n-radio-group>
              <n-select
                v-model:value="genderFilter"
                size="small"
                style="width: 98px;"
                :options="[
                  { label: '全部性别', value: 'all' },
                  { label: '仅雄性 ♂', value: 'Male' },
                  { label: '仅雌性 ♀', value: 'Female' },
                ]"
              />
              <n-select
                v-model:value="palSortBy"
                size="small"
                style="width: 124px;"
                :options="[
                  { label: '按总 IV 降序', value: 'iv' },
                  { label: '按等级降序', value: 'level' },
                  { label: '按觉醒降序', value: 'awakening' },
                  { label: '按星级降序', value: 'star' },
                ]"
              />
              <div style="display: inline-flex; align-items: center; gap: 6px;">
                <n-switch v-model:value="endgameOnly" size="small" />
                <span class="wb-muted">仅觉醒/突变</span>
              </div>
            </div>
          </div>

          <div
            v-if="filteredPals.length > palPageSize"
            style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;"
          >
            <span class="wb-muted">
              共筛选 <b class="tabular-nums">{{ filteredPals.length }}</b> 只，当前第 {{ (palPage - 1) * palPageSize + 1 }}–{{ Math.min(palPage * palPageSize, filteredPals.length) }} 只
            </span>
            <n-pagination
              v-model:page="palPage"
              :page-size="palPageSize"
              :item-count="filteredPals.length"
              size="small"
            />
          </div>

          <div class="wb-card-grid-4">
            <div
              v-for="pal in displayedPals"
              :key="pal.instanceId"
              class="wb-card wb-card-interactive"
              :style="
                highlightedPalId === pal.instanceId
                  ? 'border-color: var(--wb-accent); box-shadow: 0 0 0 2px rgba(56,189,248,0.35);'
                  : ''
              "
            >
              <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 10px; gap: 8px;">
                <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1;">
                  <PalAvatar
                    :species="speciesMap.get(pal.speciesId)"
                    :species-id="pal.speciesId"
                    :size="44"
                  />
                  <div style="min-width: 0; flex: 1;">
                    <strong
                      style="display: block; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;"
                      :title="formatSpeciesDisplayName(pal.speciesId, speciesMap, lang)"
                    >
                      {{ formatSpeciesDisplayName(pal.speciesId, speciesMap, lang) }}
                    </strong>
                    <div class="wb-muted" style="display: flex; align-items: center; gap: 5px; flex-wrap: nowrap; white-space: nowrap; margin-top: 2px;">
                      <span>{{ pal.gender === 'Male' ? '♂' : pal.gender === 'Female' ? '♀' : '?' }} Lv.{{ pal.level }}</span>
                      <span style="font-size: 11px; color: var(--wb-gold); letter-spacing: 0.5px;">
                        {{ '★'.repeat(pal.condensationStar) }}{{ '☆'.repeat(4 - pal.condensationStar) }}
                      </span>
                    </div>
                  </div>
                </div>
                <n-tag size="tiny" type="info" :bordered="false" style="flex-shrink: 0;">{{ formatLoc(pal) }}</n-tag>
              </div>

              <div v-if="pal.awakeningTier > 0 || pal.isMutated || pal.isLucky" style="display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px;">
                <n-tag v-if="pal.awakeningTier > 0" size="tiny" type="warning" :bordered="false">觉醒 +{{ pal.awakeningTier }}</n-tag>
                <n-tag v-if="pal.isMutated" size="tiny" type="success" :bordered="false">突变{{ pal.mutationTag ? `·${pal.mutationTag}` : '' }}</n-tag>
                <n-tag v-if="pal.isLucky" size="tiny" type="warning" :bordered="false">✨闪光</n-tag>
              </div>

              <!-- 迷你三项 IV 进度条 -->
              <div class="wb-iv-bar" style="margin-bottom: 10px;">
                <div class="wb-iv-cell">
                  <div style="display: flex; justify-content: space-between; font-size: 11px;">
                    <span class="wb-muted">血量</span>
                    <b class="tabular-nums">{{ pal.ivs.hp }}</b>
                  </div>
                  <div class="wb-iv-track"><div class="wb-iv-fill" :style="{ width: `${pal.ivs.hp}%`, background: ivColor(pal.ivs.hp) }" /></div>
                </div>
                <div class="wb-iv-cell">
                  <div style="display: flex; justify-content: space-between; font-size: 11px;">
                    <span class="wb-muted">攻击</span>
                    <b class="tabular-nums">{{ pal.ivs.shot }}</b>
                  </div>
                  <div class="wb-iv-track"><div class="wb-iv-fill" :style="{ width: `${pal.ivs.shot}%`, background: ivColor(pal.ivs.shot) }" /></div>
                </div>
                <div class="wb-iv-cell">
                  <div style="display: flex; justify-content: space-between; font-size: 11px;">
                    <span class="wb-muted">防御</span>
                    <b class="tabular-nums">{{ pal.ivs.defense }}</b>
                  </div>
                  <div class="wb-iv-track"><div class="wb-iv-fill" :style="{ width: `${pal.ivs.defense}%`, background: ivColor(pal.ivs.defense) }" /></div>
                </div>
              </div>

              <n-space size="small">
                <PassiveBadge v-for="pid in pal.passiveIds" :key="pid" :skill-id="pid" :skill-map="passiveMap" :lang="lang" />
              </n-space>
            </div>
          </div>
          <div
            v-if="filteredPals.length > palPageSize"
            style="display: flex; justify-content: center; padding-top: 4px;"
          >
            <n-pagination
              v-model:page="palPage"
              :page-size="palPageSize"
              :item-count="filteredPals.length"
              size="small"
            />
          </div>
        </div>
      </n-tab-pane>

      <n-tab-pane name="schematics" :tab="isZh ? '传奇/史诗设计图实档查漏' : 'Schematics Checklist'">
        <div style="display: flex; flex-direction: column; gap: 14px;">
          <div class="wb-card" style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px;">
            <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px;">
              <span class="wb-pill-stat">
                已持有：<b class="tabular-nums" style="color: var(--wb-gold);">{{ ownedSchematicCount }}</b> / {{ gameData.schematics.length }}
              </span>
              <span class="wb-muted">
                已合并「个人背包 + {{ (!guild?.guildName || guild.guildName === '无名公会' || guild.guildName === 'Unnamed Guild') ? '个人默认公会' : guild.guildName }} 储物箱」· 当前命中 <b class="tabular-nums">{{ filteredSchematics.length }}</b> 张
              </span>
            </div>
            <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
              <n-input v-model:value="schematicKeyword" size="small" placeholder="搜图纸名 / 掉落来源" clearable style="width: 195px;" />
              <n-radio-group v-model:value="schematicFilter" size="small">
                <n-radio-button value="all">全部</n-radio-button>
                <n-radio-button value="missing">未获得</n-radio-button>
                <n-radio-button value="owned">已持有</n-radio-button>
              </n-radio-group>
              <n-radio-group v-model:value="schematicRarity" size="small">
                <n-radio-button value="all">全品质</n-radio-button>
                <n-radio-button value="legendary">传奇</n-radio-button>
                <n-radio-button value="epic">史诗</n-radio-button>
              </n-radio-group>
              <n-select
                v-model:value="schematicSlot"
                size="small"
                style="width: 108px;"
                :options="[
                  { label: '全部部位', value: 'all' },
                  { label: '武器', value: 'weapon' },
                  { label: '防具', value: 'armor' },
                  { label: '头盔', value: 'helm' },
                  { label: '饰品', value: 'accessory' },
                ]"
              />
            </div>
          </div>

          <div class="wb-card-grid-4">
            <div
              v-for="sc in displayedSchematics"
              :key="sc.itemId"
              class="wb-card wb-card-interactive"
              style="display: flex; gap: 11px; align-items: flex-start;"
              :style="ownedSchematicSet.has(sc.itemId) ? 'border-color: rgba(52,211,153,0.38);' : ''"
            >
              <div
                style="position: relative; width: 46px; height: 46px; border-radius: 10px; background: #09101c; flex-shrink: 0; display: flex; align-items: center; justify-content: center; padding: 4px;"
                :style="
                  sc.rarity === 'legendary'
                    ? 'border: 1.5px solid rgba(245,185,66,0.62); box-shadow: 0 0 14px rgba(245,185,66,0.16);'
                    : 'border: 1.5px solid rgba(167,139,250,0.48);'
                "
              >
                <img
                  v-if="sc.iconPath"
                  :src="sc.iconPath"
                  :alt="sc.nameZh"
                  decoding="sync"
                  style="width: 100%; height: 100%; object-fit: contain;"
                />
                <img
                  :src="'./icons/items/T_itemicon_Material_Blueprint.webp'"
                  alt=""
                  decoding="sync"
                  style="position: absolute; right: -4px; bottom: -4px; width: 17px; height: 17px; border-radius: 4px; background: #0b1220; border: 1px solid rgba(148,163,184,0.35); padding: 1px;"
                />
              </div>
              <div style="flex: 1; min-width: 0;">
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 6px;">
                  <strong
                    style="font-size: 13px; line-height: 1.3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; flex: 1;"
                    :title="lang === 'zh' ? sc.nameZh : sc.nameEn"
                  >
                    {{ lang === 'zh' ? sc.nameZh : sc.nameEn }}
                  </strong>
                  <n-tag size="tiny" :bordered="false" :type="ownedSchematicSet.has(sc.itemId) ? 'success' : 'error'" style="flex-shrink: 0;">
                    {{ ownedSchematicSet.has(sc.itemId) ? '已持有' : '未获得' }}
                  </n-tag>
                </div>
                <div style="display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 6px;">
                  <n-tag size="tiny" :bordered="false" :type="sc.rarity === 'legendary' ? 'warning' : 'info'">
                    {{ sc.rarity === 'legendary' ? (isZh ? '传奇' : 'Legendary') : (isZh ? '史诗' : 'Epic') }}
                  </n-tag>
                  <n-tag size="tiny" :bordered="false" type="default">
                    {{ slotLabel(sc.slotType) }}
                  </n-tag>
                  <n-tag v-if="sc.unlockTechLevel" size="tiny" :bordered="false" type="default">
                    Lv.{{ sc.unlockTechLevel }}
                  </n-tag>
                  <n-tag v-if="sc.physicalAtk" size="tiny" :bordered="false" type="error">
                    ATK {{ sc.physicalAtk }}
                  </n-tag>
                  <n-tag v-else-if="sc.physicalDef" size="tiny" :bordered="false" type="info">
                    DEF {{ sc.physicalDef }}
                  </n-tag>
                </div>
                <div class="wb-muted" style="font-size: 12px; line-height: 1.45;">
                  {{ sc.dropSourceZh }}
                </div>
              </div>
            </div>
          </div>

          <div
            v-if="filteredSchematics.length > schematicPageSize"
            style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; padding-top: 4px;"
          >
            <span class="wb-muted">
              当前第 {{ (schematicPage - 1) * schematicPageSize + 1 }}–{{ Math.min(schematicPage * schematicPageSize, filteredSchematics.length) }} 张 / 共 {{ filteredSchematics.length }} 张
            </span>
            <n-pagination
              v-model:page="schematicPage"
              :page-size="schematicPageSize"
              :item-count="filteredSchematics.length"
              size="small"
            />
          </div>

          <n-collapse>
            <n-collapse-item title="次要账本：12 捕奖励与 4 星浓缩（116 只）狗粮统计" name="condense">
              <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px;">
                <div
                  v-for="row in condensationSummary"
                  :key="row.species.id"
                  style="padding: 10px; border-radius: 10px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); display: flex; align-items: center; gap: 10px;"
                >
                  <PalAvatar :species="row.species" :species-id="row.species.id" :size="34" :show-element="false" />
                  <div style="flex: 1; min-width: 0;">
                    <div style="display: flex; justify-content: space-between;">
                      <strong>{{ lang === 'zh' ? row.species.nameZh : row.species.nameEn }}</strong>
                      <n-tag size="tiny" :bordered="false" :type="row.captured >= 12 ? 'success' : 'warning'">
                        {{ row.captured }}/12
                      </n-tag>
                    </div>
                    <div class="wb-muted" style="margin-top: 3px;">
                      现存 {{ row.owned }} 只 · 差 {{ Math.max(0, 116 - row.owned) }} 只满 4 星
                    </div>
                  </div>
                </div>
              </div>
            </n-collapse-item>
          </n-collapse>
        </div>
      </n-tab-pane>
    </n-tabs>
  </div>
</template>
