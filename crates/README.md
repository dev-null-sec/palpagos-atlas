# Rust 解析内核与本地服务架构说明

`crates/` 工作区包含 3 个同源 Rust crate，共用同一套只读 `.sav` 解析内核：

- `pal-save-core`：核心 `.sav` 容器解压与 GVAS 线性游标解析库。
- `pal-save-wasm`：编译为 `wasm32-unknown-unknown`，供浏览器 Web Worker 直接在本地解析存档。
- `pal-save-cli`：Windows 便携版独立可执行程序，提供 `127.0.0.1` 本机只读跟进服务、离线静态前端托管与受保护的一键热更新入口。

## 核心设计原则

1. **MIT 协议兼容与纯 Rust Oodle 解压**
   使用纯 Rust MIT 许可的 [`oozextract`](https://crates.io/crates/oozextract) 解压 `PlM1` Oodle Kraken 存档，天然兼容 `wasm32-unknown-unknown` 与 Windows 原生目标，无 C/C++ 工具链依赖。
2. **线性游标扫描（避免整树 OOM）**
   解析 `Level.sav` 时按 GVAS 属性头与字节长度顺序推进，直接跳过 `FoliageGridSaveDataMap` 等海量环境数据块，仅对业务必需的白名单根键（`CharacterSaveParameterMap`、`CharacterContainerSaveData`、`BaseCampSaveData`、`MapObjectSaveData`、`ItemContainerSaveData`、`GroupSaveDataMap`、`DynamicItemSaveData`）执行深层解析。
3. **多文件合并与三表联查**
   支持合并读取 `Level.sav`、`LevelMeta.sav`、`WorldOption.sav`、`Players/*.sav` 与 `GlobalPalStorage.sav`（缺失任意可选文件时在 `LoadedSaveParts` 中如实标注），并通过 `CharacterContainerSaveData` ↔ `BaseCampSaveData` ↔ `GroupSaveDataMap` 联查帕鲁箱内页格与公会归属。
4. **存档结构参考**
   详见 [docs/RAWDATA_BINARY_SPEC.md](../docs/RAWDATA_BINARY_SPEC.md)。
