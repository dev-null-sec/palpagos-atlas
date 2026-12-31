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
  palExtra: Record<string, PalExtraInfo>;
  items: ItemCodexEntry[];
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
