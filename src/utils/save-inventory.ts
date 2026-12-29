/**
 * 实时存档物品库存聚合工具（严格大小写不敏感 + 多人存档公会/个人隔离）。
 *
 * 实机背景：
 * - 1.1 `Level.sav` 中存在小写键名（如 `bone`），而静态图鉴使用 `Bone`，必须统一小写归一化；
 * - 库存来源合并：当前激活玩家的个人背包 + 当前公会的共享储物箱 + 已隔离范围内的据点箱/饲料箱。
 */

import type { GuildSummary, ParsedSaveContract, PlayerProgressSummary } from '../contracts/save-schema';

export interface SaveInventoryIndex {
  /** 小写 ItemId -> 合并总数量 */
  totalByLower: Map<string, number>;
  /** 合并后共有多少种非零物品 */
  uniqueItemCount: number;
  /** 当前存档是否包含真实解析出的库存数据（旧版/缺省档为 false） */
  hasAnyInventory: boolean;
  /** 按 ItemId（大小写不敏感）查询当前存档持有数量 */
  getCount(itemId: string | null | undefined): number;
}

export interface CakeStockBreakdown {
  total: number;
  regular: number;
  mushroom: number;
  vegetable: number;
  deluxeVegetable: number;
  special: number;
}

export function buildInventoryCountsMap(
  save?: ParsedSaveContract | null,
  player?: PlayerProgressSummary | null,
  guild?: GuildSummary | null,
  options?: { unscoped?: boolean }
): SaveInventoryIndex {
  const totalByLower = new Map<string, number>();

  const addRecord = (rec?: Record<string, number>) => {
    if (!rec) return;
    for (const [rawKey, qty] of Object.entries(rec)) {
      if (typeof qty !== 'number' || !Number.isFinite(qty) || qty <= 0) continue;
      const key = rawKey.toLowerCase();
      totalByLower.set(key, (totalByLower.get(key) ?? 0) + qty);
    }
  };

  if (options?.unscoped) {
    // 全服汇总模式：汇总所有玩家背包、所有公会共享箱与所有据点箱
    for (const p of save?.players ?? []) {
      addRecord(p.inventoryItemCounts);
    }
    for (const g of save?.guilds ?? []) {
      addRecord(g.guildChestItemCounts);
    }
    for (const camp of save?.baseCamps ?? []) {
      addRecord(camp.storedItemCounts);
    }
  } else {
    if (player?.inventoryItemCounts) {
      addRecord(player.inventoryItemCounts);
    }

    // 若指定了当前公会，仅累计该公会共享箱与属于该公会的据点箱（大小写不敏感），严防联机串箱
    if (guild) {
      addRecord(guild.guildChestItemCounts);
      const targetGuildLower = guild.guildId.toLowerCase();
      for (const camp of save?.baseCamps ?? []) {
        if (camp.guildId.toLowerCase() === targetGuildLower) {
          addRecord(camp.storedItemCounts);
        }
      }
    } else {
      // 多人档中若选中了无所属公会的玩家，仅统计其个人背包，绝不把全服其他公会的共享箱/据点箱混算进来
      const isMultiplayerUnguildedPlayer =
        Boolean(player) &&
        ((save?.players?.length ?? 0) > 1 || (save?.guilds?.length ?? 0) > 1);
      if (!isMultiplayerUnguildedPlayer) {
        for (const g of save?.guilds ?? []) {
          addRecord(g.guildChestItemCounts);
        }
        for (const camp of save?.baseCamps ?? []) {
          addRecord(camp.storedItemCounts);
        }
      }
    }
  }

  return {
    totalByLower,
    uniqueItemCount: totalByLower.size,
    hasAnyInventory: totalByLower.size > 0,
    getCount(itemId: string | null | undefined): number {
      if (!itemId) return 0;
      return totalByLower.get(itemId.toLowerCase()) ?? 0;
    },
  };
}

export function getCakeBreakdown(inv: SaveInventoryIndex): CakeStockBreakdown {
  const regular = inv.getCount('Cake');
  const mushroom = inv.getCount('Cake02');
  const vegetable = inv.getCount('Cake03');
  const deluxeVegetable = inv.getCount('Cake04');
  const special = inv.getCount('Cake05');
  return {
    total: regular + mushroom + vegetable + deluxeVegetable + special,
    regular,
    mushroom,
    vegetable,
    deluxeVegetable,
    special,
  };
}

export function formatCompactStock(count: number, lang: 'zh' | 'en'): string {
  if (count >= 100000) {
    return lang === 'zh'
      ? `${(count / 10000).toFixed(1)}万`
      : `${(count / 1000).toFixed(0)}k`;
  }
  if (count >= 10000) {
    return lang === 'zh'
      ? `${(count / 10000).toFixed(2).replace(/\.?0+$/, '')}万`
      : `${(count / 1000).toFixed(1)}k`;
  }
  return count.toLocaleString();
}

export interface CoreStockMetricSpec {
  id: string;
  itemIds: string[];
  jumpItemId: string;
  labelZh: string;
  labelEn: string;
  iconPath: string;
  accent?: 'gold' | 'emerald' | 'cyan' | 'purple';
}

export const CORE_STOCK_METRICS: CoreStockMetricSpec[] = [
  { id: 'money', itemIds: ['Money'], jumpItemId: 'Money', labelZh: '金币', labelEn: 'Gold', iconPath: './icons/items/T_itemicon_Material_Money.webp', accent: 'gold' },
  {
    id: 'cakes',
    itemIds: ['Cake', 'Cake02', 'Cake03', 'Cake04', 'Cake05'],
    jumpItemId: 'Cake',
    labelZh: '蛋糕合计',
    labelEn: 'Cakes',
    iconPath: './icons/items/T_itemicon_Food_Cake.webp',
    accent: 'emerald',
  },
  { id: 'crude_oil', itemIds: ['CrudeOil'], jumpItemId: 'CrudeOil', labelZh: '原油', labelEn: 'Crude Oil', iconPath: './icons/items/T_itemicon_Material_CrudeOil.webp', accent: 'cyan' },
  { id: 'hexolite', itemIds: ['RainbowCrystal', 'StainlessSteel'], jumpItemId: 'RainbowCrystal', labelZh: '六棱晶矿/锭', labelEn: 'Hexolite', iconPath: './icons/items/T_itemicon_Material_RainbowCrystal.webp', accent: 'purple' },
  { id: 'chromium', itemIds: ['Chromium'], jumpItemId: 'Chromium', labelZh: '铬铁矿', labelEn: 'Chromite', iconPath: './icons/items/T_itemicon_Material_Chromium.webp', accent: 'cyan' },
  { id: 'coralum', itemIds: ['ManganeseOre', 'ManganeseIngot'], jumpItemId: 'ManganeseOre', labelZh: '珊瑚矿/锭', labelEn: 'Coralum', iconPath: './icons/items/T_itemicon_Material_ManganeseOre.webp', accent: 'cyan' },
  { id: 'sky_ore', itemIds: ['SkyIslandOre', 'SkyislandIngot'], jumpItemId: 'SkyIslandOre', labelZh: '烈阳金属', labelEn: 'Soralite', iconPath: './icons/items/T_itemicon_Material_SkyIslandOre.webp', accent: 'gold' },
  { id: 'ancient_core', itemIds: ['AncientParts2'], jumpItemId: 'AncientParts2', labelZh: '古代核心', labelEn: 'Ancient Core', iconPath: './icons/items/T_itemicon_Material_AncientParts2.webp', accent: 'purple' },
  { id: 'pal_souls', itemIds: ['PalUpgradeStone3', 'PalUpgradeStone4'], jumpItemId: 'PalUpgradeStone4', labelZh: '大/究极魂', labelEn: 'Lg/Gt Souls', iconPath: './icons/items/T_itemicon_PalUpgradeStone4.webp', accent: 'emerald' },
  { id: 'predator_core', itemIds: ['PredatorCrystal'], jumpItemId: 'PredatorCrystal', labelZh: '捕食者核心', labelEn: 'Predator Core', iconPath: './icons/items/T_itemicon_Material_PredatorCrystal.webp', accent: 'gold' },
  { id: 'bounty_token', itemIds: ['BountyProof_1'], jumpItemId: 'BountyProof_1', labelZh: '讨伐证明', labelEn: 'Bounty Token', iconPath: './icons/items/T_icon_item_Jewelry_BountyProof_1.webp', accent: 'gold' },
  { id: 'dog_coin', itemIds: ['DogCoin'], jumpItemId: 'DogCoin', labelZh: '汪汪币', labelEn: 'Dog Coin', iconPath: './icons/items/T_itemicon_Material_DogCoin.webp', accent: 'gold' },
];
