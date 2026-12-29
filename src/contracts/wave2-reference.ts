/**
 * 1.1 Wave 2 扩展攻略与地图参考数据包（按需懒加载 public/data/game/wave2_reference.json）：
 * - 全部商人完整货单与货币定价（DT_ItemShopCreateData_Common）
 * - 全部 9 位帕鲁鉴赏家 NPC（A-I）的 54 项帕鲁展示与技能书/灵药奖励（DT_PalDisplayNPCData）
 * - 1.1 全蛋种孵化对照表（含温控偏好与物种清单）
 * - 1.1 全 19 条帕鲁远征站路线（前置高塔、战力门槛、默认耗时、真实掉落）
 * - 帕鲁之魂 1-20 级强化表（DT_CharacterUpgradeMasterDataTable）
 * - 翠叶鼠雕像 1-15 级捕获力档位表（DT_PlayerStatusRankMasterDataTable）
 */

import type { PalElementType } from '@/contracts/game-data';

export interface MerchantShopItem {
  itemId: string;
  nameZh: string;
  nameEn: string;
  price: number;
  stock: number;
}

export interface MerchantShopDef {
  shopId: string;
  titleZh: string;
  titleEn: string;
  currencyItemId: string;
  currencyZh: string;
  currencyEn: string;
  items: MerchantShopItem[];
}

export interface PalCriticReward {
  itemId: string;
  nameZh: string;
  nameEn: string;
  count: number;
  isSkillBook: boolean;
  isHighlight: boolean;
}

export interface PalCriticStep {
  step: number;
  speciesId: string;
  palNameZh: string;
  palNameEn: string;
  rewards: PalCriticReward[];
}

export interface PalCriticAreaDef {
  areaId: string;
  titleZh: string;
  titleEn: string;
  gameX: number;
  gameY: number;
  regionZh: string;
  regionEn: string;
  highlightZh: string;
  highlightEn: string;
  steps: PalCriticStep[];
}

export interface EggGroupDef {
  element: PalElementType | 'WorldTree';
  nameZh: string;
  nameEn: string;
  idealTempZh: string;
  idealTempEn: string;
  tipZh: string;
  tipEn: string;
  iconPath: string;
  hugeSpeciesIds: string[];
  largeSpeciesIds: string[];
  normalSpeciesIds: string[];
}

export interface ExpeditionRewardEntry {
  itemId: string;
  nameZh: string;
  nameEn: string;
  min: number;
  max: number;
}

export interface ExpeditionDef {
  id: string;
  nameZh: string;
  nameEn: string;
  isHard: boolean;
  durationMin: number;
  recommendedPower: number;
  reqElement: PalElementType | null;
  reqElementCount: number | null;
  prereqZh: string;
  prereqEn: string;
  prereqQuestId: string;
  rewards: ExpeditionRewardEntry[];
}

export interface PalSoulRankDef {
  rank: number;
  bonusPct: number;
  itemId: string;
  soulNameZh: string;
  soulNameEn: string;
  count: number;
  resetGold: number;
}

export interface EffigyRankDef {
  rank: number;
  cost: number;
  cumulative: number;
  capturePowerBonus: number;
}

export interface Wave2ReferenceBundle {
  gameVersion: string;
  merchantShops: Record<string, MerchantShopDef>;
  palCritics: Record<string, PalCriticAreaDef>;
  eggGroups: EggGroupDef[];
  expeditions: ExpeditionDef[];
  palSoulUpgrades: PalSoulRankDef[];
  effigyRanks: EffigyRankDef[];
}

let cachedWave2: Wave2ReferenceBundle | null = null;
let inflightWave2: Promise<Wave2ReferenceBundle | null> | null = null;

export function getCachedWave2Reference(): Wave2ReferenceBundle | null {
  return cachedWave2;
}

export async function loadWave2Reference(): Promise<Wave2ReferenceBundle | null> {
  if (cachedWave2) return cachedWave2;
  if (inflightWave2) return inflightWave2;
  inflightWave2 = fetch('./data/game/wave2_reference.json')
    .then(async (resp) => {
      if (!resp.ok) return null;
      const data = (await resp.json()) as Wave2ReferenceBundle;
      cachedWave2 = data;
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inflightWave2 = null;
    });
  return inflightWave2;
}
