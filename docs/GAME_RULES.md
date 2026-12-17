# 《幻兽帕鲁》工作台业务规则白皮书（GAME_RULES.md · v2 1.0/1.1 版）

> **用途说明**：本文档专为**未玩过《幻兽帕鲁》的协作者及 AI 辅助开发**编写，明确所有确定性计算公式、剪枝硬约束与三表联查逻辑。

---

## 一、存档四文件分散架构与三表归属链（防对齐出错必读）

《幻兽帕鲁》的真实进度分散在 **4 个不同位置的文件** 中，解析端必须分别提取并在输出 JSON 中合并：
1. `Level.sav`：世界实体、帕鲁参数（`CharacterSaveParameterMap`）、槽位容器（`CharacterContainerSaveData`）、据点（`BaseCampSaveData`）、建造物与储物箱（`MapObjectSaveData` / `ItemContainerSaveData`）、公会映射（`GroupSaveDataMap`）、地面掉落物（`DynamicItemSaveData`）。
2. `Players/<PlayerGUID>.sav`：玩家等级（1.0/1.1 上限 80）、翠叶鼠收集（`RelicObtainForInstanceFlag`）、未花费数量（`RelicPossessNum`）、传送点（`FastTravelPointUnlockFlag`）、手记（`NoteObtainForInstanceFlag`）、12 捕计数（`PalCaptureCount`）、1.1 塔主招募/遗失记忆任务进度及个人背包。
3. `WorldOption.sav`：世界设置倍率、据点最大在岗帕鲁上限（15~50）、孵蛋时间等。
4. `../GlobalPalStorage.sav`（位于世界文件夹的**上一级** `SaveGames/<SteamID>/` 目录）：跨世界全局帕鲁箱库存。

### 帕鲁位置与公会归属三表联查链
- `CharacterSaveParameterMap` 节点**本身不包含**“我在帕鲁箱第几页第几格”或“我在哪个据点”。
- 解析器必须建立索引联动：
  1. `CharacterContainerSaveData` 中的 `ContainerId` + `SlotIndex` $\rightarrow$ 反查 `Players/*.sav` 的 `PalStorageContainerId`（帕鲁箱，每页 30 格）或 `OtomoCharacterContainerId`（随身队伍）；
  2. `BaseCampSaveData` 的 `WorkerDirector` / 容器 ID $\rightarrow$ 判定在岗据点 ID；
  3. `GroupSaveDataMap` $\rightarrow$ 将玩家 `PlayerUId` 映射到 `GuildId`，前端据此隔离多人存档中**只属于当前玩家公会的据点与储物箱设计图**。

---

## 二、配种计算规则与状态爆炸剪枝红线

### 1. 子代物种判定顺序
1. **特殊固定配种表（`unique_breeding.json`）**：优先检查 `(A, B)` 或 `(B, A)` 是否命中 `uniqueCombos`（**注意部分配方如 `Katress + Wixen` 带性别条件要求**），命中直接返回 `child`，跳过后续步骤。
2. **常规 `CombiRank` 公式**：
   - 计算平均配种值：`targetRank = Math.ceil((A.combiRank + B.combiRank) / 2)`（即向上取整平均）
   - 仅在 `species.allowRegularBreeding === true`（排除仅限特殊配种/传说/头目池）的物种池中，寻找 `|species.combiRank - targetRank|` 最小者；
   - **平局打破规则（Tie-Breaker）**：先按 `CombiDuplicatePriority` 优先级打破，再取 `indexOrder` 最小者。
3. **同种自交与亚种注意点**：同种两只普通帕鲁自交通常产出同种（`allowRegularBreeding === false` 的传说帕鲁也允许同种自交）；部分特殊装饰变体若无突变可能生出基础型。

### 地图坐标转换公式（已对照 `DT_WorldMapUIData` 校准）
```text
u = (worldY + 724400) / 1448800
v = (349400 - worldX) / 1448800
pixelX = u * mapWidth
pixelY = v * mapHeight
```

### 2. 防状态爆炸剪枝硬约束（Worker 必须遵守）
面对 287+ 物种与数百只帕鲁，3 代以上全排列会指数爆炸导致浏览器卡死，Worker **必须强制执行以下 4 条剪枝**：
1. **代数封顶**：硬限制 `maxGenerations <= 4`（默认搜 1~3 代，无解时才扩至 4 代）。
2. **库存去重代表制**：同一物种、同一性别、同一「目标有效被动词条子集」的帕鲁，**只保留 1 只最高个体值且无多余垃圾词条的代表个体**进入搜索图（例如 20 只同词条白板棉悠悠合并为 1 个搜索节点）。
3. **方向性裁剪**：优先从目标物种反向推算合法 `(ParentA, ParentB)` 物种对（反向物种图仅几百条边，几乎 O(1)），再向下映射库存持有情况，禁止盲目枚举全库两两配对。
4. **时间预算熔断**：单次求解设定计算预算（如 `800 ms` 或 `50,000` 扩展节点），超时即刻优雅返回当前已找到的最优解并置 `truncatedByBudget = true`。

### 3. 被动词条遗传模型
- 子代最多继承 4 个词条，来自父母词条去重并集 `Pool`；继承数量经验概率约为：`4词条 10% / 3词条 20% / 2词条 30% / 1词条 40%`。
- 父母带目标外多余词条会严重稀释命中率，因此无杂质个体评分高于带杂词条个体。

---

## 三、据点红灯体检 & 全岛收集分组规则

### 1. 据点体检（不搞黑盒自动换人）
- 玩家据点常为高度专精布局（如纯配种据点、纯石油矿场），工作台**只做红灯诊断 + 按空缺筛选闲置高阶替补**，绝不自作聪明拆掉玩家流水线。
- 工作等级权重：`Lv.1 = 1`、`Lv.2 = 2.5`、`Lv.3 = 6`、`Lv.4 = 15`、`Lv.5 = 30`；
- 夜间不断工判定：`species.isNocturnal === true` 或携带 `passive.effects.grantsNocturnal === true`（如「夜行性」「吸血鬼」）。
- 搬运匹配警告：当据点「采矿/伐木/农田」总权重极高而「搬运」等级与人力过低时，触发“满地掉矿”预警。

### 2. 全岛收集排序（取代 TSP）
- 玩家真实动线是「传到最近已解锁传送点 $\rightarrow$ 飞过去拿附近 1~2 个点 $\rightarrow$ 再传下一个」。
- 算法直接按**每个未收集点位最近的传送点（优先已解锁传送点）分组，组内按直线距离由近到远排序**，不运行环岛一笔划 TSP。

---

## 四、1.0 / 1.1 终局进度与备战审计规则

1. **觉醒与突变**：1.0 新增觉醒（Awakening）与突变（Mutation）养成状态，帕鲁最高等级为 `80`。
2. **「霸」难度备战审计**：针对奥沧鲸、世界树头目等高难挑战，审计玩家帕鲁池中是否具备足够数量同时满足「克制属性、接近满级(>=75)、高浓缩/觉醒/突变、携带对应克制主动技能」的主力队伍。
3. **传奇/史诗设计图查漏**：合并「玩家个人背包 + 所属公会所有据点储物箱（`ItemContainerSaveData`）」中的设计图静态 ID，对比全图鉴设计图清单直接报出缺失项及掉落源头。
