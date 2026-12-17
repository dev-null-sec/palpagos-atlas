# Rust 解析内核接入硬约束（给协作者 · Week 1 必看）

## 0. 开源协议合规红线（全仓库 MIT）
本仓库采用 **MIT License**。
- **Oodle (Kraken) 解压**：必须选用纯 Rust **MIT** 许可的 [`oozextract`](https://crates.io/crates/oozextract)（`0.5.7`，天然支持 `wasm32-unknown-unknown`），**严禁引入 GPLv3 的 C++ `ooz` 或第三方 GPLv3 封装代码**。
- **二进制结构参照**：请严格按 [RAWDATA_BINARY_SPEC.md](../docs/RAWDATA_BINARY_SPEC.md) 规范与 MIT 许可的 `cheahjs/palworld-save-tools` 独立编写 clean-room Rust 解码逻辑；**严禁复制或直译任何 GPLv3 项目（如 PalworldSaveTools `palsav`）的源码**。

## 1. 严禁把 `Level.sav` 整棵反序列化为全量 AST 树
通用 `uesave` 默认全树解析，后期 200 MB 的 `Level.sav` 展开就是 GB 级内存直接炸毁浏览器 WASM。
**必须采用「线性游标扫描器（Cursor Scanner）」**：
- 顺序读取 GVAS 属性名与 `byte_size`；
- 遇到 `FoliageGridSaveDataMap`、地形渲染等无关海量块，**直接按长度跳过（`seek` / 切片步进）**；
- 仅对白名单根键（`CharacterSaveParameterMap`、`CharacterContainerSaveData`、`BaseCampSaveData`、`MapObjectSaveData`、`ItemContainerSaveData`、`GroupSaveDataMap`、`DynamicItemSaveData`）执行深层解码。

## 2. `wasm32-unknown-unknown` 纯 Rust 编译门禁
Week 1 第一步就必须验证 `oozextract` + 游标解析器能实际编出 `wasm32-unknown-unknown` 产物并成功解压 `PlM1` 真存档样本。

## 3. 4 份离散输入与三表联查链
- 输入可能包含：`Level.sav`、`Players/*.sav`、`WorldOption.sav`、`GlobalPalStorage.sav`（支持缺省其中某几份，缺省时通过 `LoadedSaveParts` 如实标注）。
- 帕鲁在箱内页码与据点归属需联查：`CharacterContainerSaveData` ↔ `BaseCampSaveData` ↔ `GroupSaveDataMap`；同时扫描 `ItemContainerSaveData`（仅提取设计图/关键物品静态 ID 计数）用于传奇设计图查漏与 `DynamicItemSaveData` 地面掉落物健康度计数。
