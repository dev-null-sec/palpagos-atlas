/**
 * 多级递归制作原料展开与存档库存缺口计算器（纯函数，无 UI 依赖）。
 * - 支持指定目标数量（如 100 颗究极球 / 1 套六棱晶甲）
 * - 支持「智能扣减已有中间品库存」与「全量展开基础原料」两种口径
 * - 自带循环引用防死循环与深度上限保护
 */

import type { ItemCodexEntry, ItemRecipe } from '@/contracts/encyclopedia';

export interface CraftMaterialLine {
  itemId: string;
  needed: number;
  stock: number;
  deficit: number;
  hasSubRecipe: boolean;
}

export interface CraftShortageResult {
  quantity: number;
  recipeIndex: number;
  batches: number;
  actualOutput: number;
  directMaterials: CraftMaterialLine[];
  rawMaterials: CraftMaterialLine[];
  usedIntermediateStock: Array<{ itemId: string; used: number; stock: number }>;
  allDirectSufficient: boolean;
  allRawSufficient: boolean;
  rawDeficitKinds: number;
}

/**
 * 天然基础原料（直接采矿/伐木/采油/掉落获得）：即使粉碎机或拆解台有副配方，也应作为底层基础原料停止继续展开，
 * 避免把「帕鲁矿碎块」错误折算成「金属矿石 ×2」误导玩家。
 */
const BASE_RAW_LEAF_IDS = new Set<string>([
  'pal_crystal_s',
  'stone',
  'wood',
  'wood_fine',
  'fiber',
  'copperore',
  'coal',
  'sulfur',
  'quartz',
  'crudeoil',
  'paloil',
  'palfluid',
  'bone',
  'leather',
  'wool',
  'horn',
  'flameorgan',
  'electricorgan',
  'iceorgan',
  'venom',
  'chromium',
  'nightstone',
  'coralum',
  'skyislandore',
  'worldtreeore',
  'meteorite',
  'ancientparts',
  'ancientparts2',
  'ancientparts3',
  'predatorcore',
  'money',
  'dogcoin',
]);

/**
 * 为中间品选择最适合展开的主配方（过滤掉“拆解/逆转/金币铸造”这类非主产线副配方）
 */
function pickPrimaryRecipe(item: ItemCodexEntry): ItemRecipe | null {
  if (BASE_RAW_LEAF_IDS.has(item.id.toLowerCase())) return null;
  const list = item.recipes ?? [];
  if (list.length === 0) return null;
  if (list.length === 1) return list[0];
  const sorted = [...list].sort((a, b) => a.materials.length - b.materials.length);
  return sorted[0];
}

export function computeCraftShortage(params: {
  targetItem: ItemCodexEntry;
  quantity: number;
  recipeIndex?: number;
  itemMap: Map<string, ItemCodexEntry>;
  getStock: (itemId: string) => number;
  deductIntermediateStock?: boolean;
  maxDepth?: number;
}): CraftShortageResult | null {
  const {
    targetItem,
    itemMap,
    getStock,
    deductIntermediateStock = true,
    maxDepth = 6,
  } = params;
  const recipes = targetItem.recipes ?? [];
  if (recipes.length === 0) return null;

  const qty = Math.max(1, Math.min(99999, Math.floor(params.quantity || 1)));
  const rIdx = Math.min(Math.max(0, params.recipeIndex ?? 0), recipes.length - 1);
  const rootRecipe = recipes[rIdx];
  const yieldPerBatch = Math.max(1, rootRecipe.count || 1);
  const batches = Math.ceil(qty / yieldPerBatch);
  const actualOutput = batches * yieldPerBatch;

  // 1) 一级直接原料
  const directMaterials: CraftMaterialLine[] = rootRecipe.materials.map((m) => {
    const needed = m.count * batches;
    const stock = Math.max(0, getStock(m.itemId));
    const sub = itemMap.get(m.itemId) ?? itemMap.get(m.itemId.toLowerCase());
    return {
      itemId: sub?.id ?? m.itemId,
      needed,
      stock,
      deficit: Math.max(0, needed - stock),
      hasSubRecipe: Boolean(sub?.recipes?.length),
    };
  });

  // 2) 递归展开基础原料（带虚拟库存扣减池，避免同一中间品被重复扣减两次）
  const remainingStockPool = new Map<string, number>();
  const usedIntermediate = new Map<string, number>();
  const rawTotals = new Map<string, number>();

  function getPoolStock(id: string): number {
    const low = id.toLowerCase();
    if (!remainingStockPool.has(low)) {
      remainingStockPool.set(low, Math.max(0, getStock(id)));
    }
    return remainingStockPool.get(low)!;
  }

  function consumePoolStock(id: string, amount: number): number {
    const low = id.toLowerCase();
    const avail = getPoolStock(id);
    const used = Math.min(avail, amount);
    remainingStockPool.set(low, avail - used);
    return used;
  }

  function expand(itemId: string, needed: number, depth: number, visiting: Set<string>) {
    const entry = itemMap.get(itemId) ?? itemMap.get(itemId.toLowerCase());
    const canonId = entry?.id ?? itemId;
    const low = canonId.toLowerCase();
    const subRecipe = entry && depth < maxDepth && !visiting.has(low) ? pickPrimaryRecipe(entry) : null;

    // 如果是基础原料（无合法下级配方或达到深度上限），直接累计到底层原料表
    if (!subRecipe || subRecipe.materials.length === 0) {
      rawTotals.set(canonId, (rawTotals.get(canonId) ?? 0) + needed);
      return;
    }

    let toCraft = needed;
    if (deductIntermediateStock) {
      const used = consumePoolStock(canonId, toCraft);
      if (used > 0) {
        usedIntermediate.set(canonId, (usedIntermediate.get(canonId) ?? 0) + used);
        toCraft -= used;
      }
    }
    if (toCraft <= 0) return;

    const subYield = Math.max(1, subRecipe.count || 1);
    const subBatches = Math.ceil(toCraft / subYield);
    const nextVisiting = new Set(visiting);
    nextVisiting.add(low);

    for (const mat of subRecipe.materials) {
      expand(mat.itemId, mat.count * subBatches, depth + 1, nextVisiting);
    }
  }

  const rootVisiting = new Set<string>([targetItem.id.toLowerCase()]);
  for (const dm of directMaterials) {
    expand(dm.itemId, dm.needed, 1, rootVisiting);
  }

  const rawMaterials: CraftMaterialLine[] = Array.from(rawTotals.entries())
    .map(([itemId, needed]) => {
      const stock = Math.max(0, getStock(itemId));
      return {
        itemId,
        needed,
        stock,
        deficit: Math.max(0, needed - stock),
        hasSubRecipe: false,
      };
    })
    .sort((a, b) => {
      if ((a.deficit > 0) !== (b.deficit > 0)) return a.deficit > 0 ? -1 : 1;
      return b.deficit - a.deficit || b.needed - a.needed;
    });

  const usedIntermediateStock = Array.from(usedIntermediate.entries())
    .map(([itemId, used]) => ({ itemId, used, stock: Math.max(0, getStock(itemId)) }))
    .sort((a, b) => b.used - a.used);

  return {
    quantity: qty,
    recipeIndex: rIdx,
    batches,
    actualOutput,
    directMaterials,
    rawMaterials,
    usedIntermediateStock,
    allDirectSufficient: directMaterials.every((d) => d.deficit === 0),
    allRawSufficient: rawMaterials.every((r) => r.deficit === 0),
    rawDeficitKinds: rawMaterials.filter((r) => r.deficit > 0).length,
  };
}
