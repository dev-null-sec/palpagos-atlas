<script setup lang="ts">
import { computed, ref } from 'vue';
import { NCard, NCollapse, NCollapseItem, NInput, NSelect, NTabs, NTabPane, NTag, NSpace } from 'naive-ui';
import type { GameDataBundle } from '@/contracts/game-data';
import type { GuildSummary, ParsedPalInstance, ParsedSaveContract, PlayerProgressSummary } from '@/contracts/save-schema';
import PassiveBadge from '@/components/PassiveBadge.vue';
import PalAvatar from '@/components/PalAvatar.vue';

const props = defineProps<{
  save: ParsedSaveContract;
  player: PlayerProgressSummary;
  guild?: GuildSummary;
  gameData: GameDataBundle;
  highlightedPalId?: string;
  lang: 'zh' | 'en';
}>();

const keyword = ref('');
const schematicKeyword = ref('');
const schematicFilter = ref<'all' | 'missing' | 'owned'>('all');
const locationFilter = ref<'all' | 'palbox' | 'global_storage' | 'base' | 'party'>('all');
const genderFilter = ref<'all' | 'Male' | 'Female'>('all');

const speciesMap = computed(() => new Map(props.gameData.species.map((s) => [s.id, s])));
const passiveMap = computed(() => new Map(props.gameData.passives.map((p) => [p.id, p])));

const filteredPals = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  return props.save.pals.filter((p) => {
    if (locationFilter.value !== 'all' && p.location.kind !== locationFilter.value) return false;
    if (genderFilter.value !== 'all' && p.gender !== genderFilter.value) return false;
    if (!kw) return true;
    const sp = speciesMap.value.get(p.speciesId);
    const passiveNames = p.passiveIds.map((pid) => passiveMap.value.get(pid)?.nameZh ?? pid).join(' ');
    const hay = `${sp?.nameZh ?? ''} ${sp?.nameEn ?? ''} ${p.nickname ?? ''} ${p.mutationTag ?? ''} ${passiveNames}`.toLowerCase();
    return hay.includes(kw);
  });
});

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

const filteredSchematics = computed(() => {
  const kw = schematicKeyword.value.trim().toLowerCase();
  return props.gameData.schematics.filter((sc) => {
    const owned = ownedSchematicSet.value.has(sc.itemId);
    if (schematicFilter.value === 'missing' && owned) return false;
    if (schematicFilter.value === 'owned' && !owned) return false;
    if (!kw) return true;
    return `${sc.nameZh} ${sc.nameEn} ${sc.itemId}`.toLowerCase().includes(kw);
  });
});

function formatLoc(p: ParsedPalInstance): string {
  if (p.location.kind === 'palbox') return `帕鲁箱 P${p.location.boxPage ?? '?'}-${p.location.boxSlot ?? '?'}`;
  if (p.location.kind === 'global_storage') return `全局箱 P${p.location.boxPage ?? '?'}-${p.location.boxSlot ?? '?'}`;
  if (p.location.kind === 'base') return '据点在岗';
  if (p.location.kind === 'party') return '随身队伍';
  return '其他';
}

const condensationSummary = computed(() => {
  const counts = new Map<string, number>();
  for (const p of props.save.pals) {
    counts.set(p.speciesId, (counts.get(p.speciesId) ?? 0) + 1);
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
  <n-tabs type="line" animated>
    <n-tab-pane name="palbox" tab="帕鲁箱与全局箱透视（觉醒/突变/IV）">
      <div style="display: flex; flex-direction: column; gap: 16px;">
        <n-card size="small" class="wb-card" :bordered="false">
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px;">
            <n-input v-model:value="keyword" placeholder="搜索物种 / 昵称 / 突变 / 词条（如 吸血鬼）" clearable />
            <n-select
              v-model:value="locationFilter"
              :options="[
                { label: '全部位置', value: 'all' },
                { label: '帕鲁箱', value: 'palbox' },
                { label: '跨世界全局箱', value: 'global_storage' },
                { label: '据点在岗', value: 'base' },
                { label: '随身队伍', value: 'party' },
              ]"
            />
            <n-select
              v-model:value="genderFilter"
              :options="[
                { label: '全部性别', value: 'all' },
                { label: '仅雄性 ♂', value: 'Male' },
                { label: '仅雌性 ♀', value: 'Female' },
              ]"
            />
          </div>
        </n-card>

        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 12px;">
          <div
            v-for="pal in filteredPals"
            :key="pal.instanceId"
            class="wb-card"
            :style="
              highlightedPalId === pal.instanceId
                ? 'border-color: var(--wb-accent); box-shadow: 0 0 0 1px rgba(56,189,248,0.45);'
                : ''
            "
          >
            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px; gap: 10px;">
              <div style="display: flex; align-items: center; gap: 10px;">
                <PalAvatar
                  :species="speciesMap.get(pal.speciesId)"
                  :species-id="pal.speciesId"
                  :size="42"
                />
                <div>
                  <strong>{{ speciesMap.get(pal.speciesId)?.nameZh ?? pal.speciesId }}</strong>
                  <div class="wb-muted">
                    {{ pal.gender === 'Male' ? '♂' : pal.gender === 'Female' ? '♀' : '?' }} Lv.{{ pal.level }}
                  </div>
                </div>
              </div>
              <n-tag size="tiny" type="info">{{ formatLoc(pal) }}</n-tag>
            </div>

            <div style="display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 6px;">
              <n-tag size="tiny" type="default">★{{ pal.condensationStar }}</n-tag>
              <n-tag v-if="pal.awakeningTier > 0" size="tiny" type="warning">觉醒 +{{ pal.awakeningTier }}</n-tag>
              <n-tag v-if="pal.isMutated" size="tiny" type="success">突变{{ pal.mutationTag ? `·${pal.mutationTag}` : '' }}</n-tag>
              <n-tag v-if="pal.isLucky" size="tiny" type="warning">✨闪光</n-tag>
            </div>

            <div class="wb-muted" style="margin-bottom: 8px;">
              IV: 血{{ pal.ivs.hp }} / 攻{{ pal.ivs.shot }} / 防{{ pal.ivs.defense }}
            </div>

            <n-space size="small">
              <PassiveBadge v-for="pid in pal.passiveIds" :key="pid" :skill-id="pid" :skill-map="passiveMap" :lang="lang" />
            </n-space>
          </div>
        </div>
      </div>
    </n-tab-pane>

    <n-tab-pane name="schematics" tab="传奇/史诗设计图实档查漏">
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <div class="wb-card" style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px;">
          <div class="wb-muted">
            已自动汇总「当前角色背包 + {{ guild?.guildName ?? '所属公会' }} 据点箱子」设计图，共 {{ gameData.schematics.length }} 张（史诗/传奇）。
          </div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            <n-input v-model:value="schematicKeyword" size="small" placeholder="搜图纸名（如 突击步枪 / 鲸）" clearable style="width: 220px;" />
            <n-select
              v-model:value="schematicFilter"
              size="small"
              style="width: 130px;"
              :options="[
                { label: '全部图纸', value: 'all' },
                { label: '仅看未获得', value: 'missing' },
                { label: '仅看已持有', value: 'owned' },
              ]"
            />
          </div>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(295px, 1fr)); gap: 12px;">
          <div v-for="sc in filteredSchematics.slice(0, 60)" :key="sc.itemId" class="wb-card" style="display: flex; gap: 10px; align-items: flex-start;">
            <img
              v-if="sc.iconPath"
              :src="sc.iconPath"
              alt=""
              loading="lazy"
              style="width: 38px; height: 38px; border-radius: 8px; background: #0f172a; border: 1px solid var(--wb-border); object-fit: contain; flex-shrink: 0;"
            />
            <div style="flex: 1; min-width: 0;">
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 5px;">
                <strong style="font-size: 13.5px;">{{ lang === 'zh' ? sc.nameZh : sc.nameEn }}</strong>
                <n-tag size="tiny" :type="ownedSchematicSet.has(sc.itemId) ? 'success' : 'error'">
                  {{ ownedSchematicSet.has(sc.itemId) ? '已持有' : '未获得' }}
                </n-tag>
              </div>
              <div class="wb-muted">
                <n-tag size="tiny" :type="sc.rarity === 'legendary' ? 'warning' : 'info'" style="margin-right: 6px;">
                  {{ sc.rarity === 'legendary' ? '传奇' : '史诗' }}
                </n-tag>
                {{ sc.dropSourceZh }}
              </div>
            </div>
          </div>
        </div>

        <n-collapse>
          <n-collapse-item title="次要账本：12 捕奖励与 4 星浓缩（116 只）狗粮统计" name="condense">
            <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px;">
              <div
                v-for="row in condensationSummary"
                :key="row.species.id"
                style="padding: 10px; border-radius: 8px; background: var(--wb-surface-2); border: 1px solid var(--wb-border); display: flex; align-items: center; gap: 10px;"
              >
                <PalAvatar :species="row.species" :species-id="row.species.id" :size="34" :show-element="false" />
                <div style="flex: 1; min-width: 0;">
                  <div style="display: flex; justify-content: space-between;">
                    <strong>{{ lang === 'zh' ? row.species.nameZh : row.species.nameEn }}</strong>
                    <n-tag size="tiny" :type="row.captured >= 12 ? 'success' : 'warning'">
                      捕获 {{ row.captured }}/12
                    </n-tag>
                  </div>
                  <div class="wb-muted" style="margin-top: 3px;">
                    现存 {{ row.owned }} 只 · 距 4 星满浓缩差 {{ Math.max(0, 116 - row.owned) }} 只
                  </div>
                </div>
              </div>
            </div>
          </n-collapse-item>
        </n-collapse>
      </div>
    </n-tab-pane>
  </n-tabs>
</template>
