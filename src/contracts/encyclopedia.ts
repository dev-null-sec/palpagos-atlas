/**
 * 1.1 扩展百科数据结构（按需懒加载 public/data/game/encyclopedia_extra.json）：
 * - 帕鲁机动数值、常规/解体掉落、头目/觉醒特殊掉落、牧场产出
 * - 物品与料理图鉴（合成配方、制作设施、料理增益、商人渠道）
 */

export interface PalDropEntry {
  itemId: string;
  minQty: number;
  maxQty: number;
  /** 掉率百分比（0..100） */
  rate: number;
  condition?: 'alpha' | 'awakening' | 'world_tree_70';
  /** 1.1 BP_PalGameSetting.ExceptMeatCutItemList 官方禁止通过切肉刀/解体流水线掉落的物品 */
  noButcher?: boolean;
}

export interface PalDropLevelTier {
  minLevel: number;
  maxLevel?: number;
  drops: PalDropEntry[];
}

export interface PalExtraInfo {
  isRideable?: boolean;
  isWaterMount?: boolean;
  runSpeed?: number;
  rideSprintSpeed?: number;
  swimSpeed?: number;
  swimDashSpeed?: number;
  transportSpeed?: number;
  stamina?: number;
  size?: string;
  maxFullStomach?: number;
  drops: PalDropEntry[];
  /** 按野生帕鲁等级分档替换基础掉落（如旺财 Lv.1~80 共 9 档） */
  levelTiers?: PalDropLevelTier[];
  specialDrops?: PalDropEntry[];
  ranchDrops?: string[];
}

export interface FoodBuffEffect {
  type: string;
  value: number;
}

export interface ItemRecipe {
  count: number;
  stationZh: string;
  stationEn: string;
  materials: Array<{ itemId: string; count: number }>;
}

export type ItemEncyclopediaCategory =
  | 'material'
  | 'food_med'
  | 'equipment'
  | 'sphere_ammo'
  | 'key_misc';

export type MerchantSourceType = 'wandering' | 'caravan' | 'bounty' | 'medal';

export interface ItemCodexEntry {
  id: string;
  nameZh: string;
  nameEn: string;
  descZh: string;
  descEn: string;
  category: ItemEncyclopediaCategory;
  rarity: number;
  weight: number;
  price: number;
  stack: number;
  iconPath?: string;
  nutrition?: number;
  sanity?: number;
  healHp?: number;
  buffDurationSec?: number;
  buffEffects?: FoodBuffEffect[];
  atk?: number;
  def?: number;
  hp?: number;
  shield?: number;
  durability?: number;
  isCurrency?: boolean;
  /** 是否在官方 ExceptMeatCutItemList 禁解体清单内（仅击杀/捕获可得，解体不可掉落） */
  noButcher?: boolean;
  /** 1.1 DT_TechnologyRecipeUnlock_Common 解包科技解锁元数据 */
  techId?: string;
  techLevel?: number;
  isAncientTech?: boolean;
  techCost?: number;
  merchants?: MerchantSourceType[];
  recipes?: ItemRecipe[];
}

export interface EncyclopediaExtraBundle {
  gameVersion: string;
  /** 1.1 BP_PalGameSetting.ExceptMeatCutItemList 实机禁解体物品清单（15 项） */
  exceptMeatCutItemIds?: string[];
  palExtra: Record<string, PalExtraInfo>;
  items: ItemCodexEntry[];
}

export const EXCEPT_MEAT_CUT_ITEM_IDS = new Set<string>([
  'DogCoin',
  'PalAwakening_Material_Water',
  'PalAwakening_Material_Electric',
  'PalAwakening_Material_Ground',
  'PalAwakening_Material_Grass',
  'PalAwakening_Material_Fire',
  'PalAwakening_Material_Ice',
  'PalAwakening_Material_Dragon',
  'PalAwakening_Material_Dark',
  'PalAwakening_Material_Neutral',
  'WorldTreeRelic_01',
  'WorldTreeRelic_02',
  'WorldTreeRelic_03',
  'WorldTreeRelic_04',
  'WorldTreeRelic_05',
]);

export function isItemButcherBanned(itemId: string, extra?: EncyclopediaExtraBundle | null): boolean {
  if (EXCEPT_MEAT_CUT_ITEM_IDS.has(itemId)) return true;
  if (extra?.exceptMeatCutItemIds?.includes(itemId)) return true;
  return false;
}

let cachedBundle: EncyclopediaExtraBundle | null = null;
let inflightPromise: Promise<EncyclopediaExtraBundle | null> | null = null;

export function getCachedEncyclopediaExtra(): EncyclopediaExtraBundle | null {
  return cachedBundle;
}

export async function loadEncyclopediaExtra(): Promise<EncyclopediaExtraBundle | null> {
  if (cachedBundle) return cachedBundle;
  if (inflightPromise) return inflightPromise;
  inflightPromise = fetch('./data/game/encyclopedia_extra.json')
    .then(async (resp) => {
      if (!resp.ok) return null;
      const data = (await resp.json()) as EncyclopediaExtraBundle;
      cachedBundle = data;
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inflightPromise = null;
    });
  return inflightPromise;
}
