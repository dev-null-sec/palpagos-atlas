# Rust 解析内核接入硬约束（给协作者 · Week 1 必看）

## 1. 严禁把 `Level.sav` 整棵反序列化为全量 AST 树
通用 `uesave` 默认全树解析，后期 200 MB 的 `Level.sav` 展开就是 GB 级内存直接炸毁浏览器 WASM。
**必须采用「线性游标扫描器（Cursor Scanner）」**：
- 顺序读取 GVAS 属性名与 `byte_size`；
- 遇到 `FoliageGridSaveDataMap`、地形渲染等无关海量块，**直接按长度跳过（`seek` / 切片步进）**；
- 仅对白名单根键（`CharacterSaveParameterMap`、`CharacterContainerSaveData`、`BaseCampSaveData`、`MapObjectSaveData`、`ItemContainerSaveData`、`GroupSaveDataMap`、`DynamicItemSaveData`）执行深层解码。

## 2. `wasm32-unknown-unknown` 纯 Rust Oodle（Kraken）编译门禁
开源 `ooz` 原版是 C++。**严禁在 Week 6 才测 WASM 编译**——Week 1 第一步就必须验证**无 C 标准库依赖的纯 Rust Kraken 解压器**能实际编出 `wasm32-unknown-unknown` 产物并成功解压我方提供的 `PlM1` 真存档样本。

## 3. 4 份离散输入与三表联查链
- 输入可能包含：`Level.sav`、`Players/*.sav`、`WorldOption.sav`、`GlobalPalStorage.sav`（支持缺省其中某几份，缺省时通过 `LoadedSaveParts` 如实标注）。
- 帕鲁在箱内页码与据点归属需联查：`CharacterContainerSaveData` ↔ `BaseCampSaveData` ↔ `GroupSaveDataMap`；同时扫描 `ItemContainerSaveData`（仅提取设计图/关键物品静态 ID 计数）用于传奇设计图查漏与 `DynamicItemSaveData` 地面掉落物健康度计数。
