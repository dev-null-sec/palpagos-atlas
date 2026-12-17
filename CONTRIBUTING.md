# 协作开发指南（PR 工作流 · 零游戏依赖）

欢迎一起开发 **《帕洛斯图志》（Palpagos Atlas）**！本仓库采用 **Contracts-First（契约先行）+ GitHub PR 协作**，你**无需安装 42 GB 游戏本体，也无需玩过《幻兽帕鲁》**即可完成核心工程底座与重算力模块开发。

---

## 一、双方职责与目录边界

| 归属 | 负责目录 | 说明 |
| :--- | :--- | :--- |
| **游戏对齐 & 前端体验组（仓库维护者）** | `public/data/game/`、`scripts/unpack/`、`src/views/`、`src/App.vue`、`src/components/`、`docs/` | 负责游戏本体解包与坐标校准、前端 5 大视区交互体验、以及进游戏实机对照验收 |
| **工程底座 & 重计算组（PR 协作者）** | `crates/`、`src/workers/`、`src/services/`（真实解析与 Worker 替换实现）、`.github/` | 负责 Rust 线性游标 `.sav` 解析与 `wasm32` Oodle 解码、剪枝配种 Solver Worker、据点红灯体检算法、Windows 本地桥接服务与 CI 门禁 |
| **共同锁定的契约（改前需先对齐）** | `src/contracts/*.ts`、`crates/pal-save-core/src/lib.rs` | 两端输入/输出类型一一对应，改动前先开 Issue 或在 PR 中同步两边结构体 |

---

## 二、协作者接手必读文档（按顺序看）

1. [项目规划书 v2.0](docs/PROJECT_PLAN.md) — 整体 1.0/1.1 痛点、5 大视区与 6 周节奏
2. [游戏业务规则白皮书](docs/GAME_RULES.md) — 配种公式、4 重防爆炸剪枝、据点权重、传奇设计图合并规则
3. [RawData 二进制规范](docs/RAWDATA_BINARY_SPEC.md) — `PlZ`/`PlM1` 头、Cursor Scanner 白名单与 `GroupSaveDataMap` v1/v2 双布局
4. [Rust 内核接入约束](crates/README.md) — `wasm32-unknown-unknown` 纯 Rust Kraken 解压与三表联查硬要求

---

## 三、PR 提交流程

1. **Fork 本仓库**（或创建功能分支 `feat/<module>`）；
2. 开发前运行本地基线检查：
   ```bash
   # 前端契约与构建检查
   npm ci && npm run build

   # Rust 原生与浏览器 wasm32 编译检查
   cargo check --workspace
   cargo check -p pal-save-wasm --target wasm32-unknown-unknown
   cargo test --workspace
   ```
3. 提交 Pull Request 到 `main`，确保 GitHub Actions 的 `frontend` 与 `rust-core` 两项 CI 全部变绿后等待 Review 合并。

> ⚠️ **安全与协议红线**：
> 1. 严禁将玩家个人 `.sav` 存档、含本机用户名/SteamID 的路径或密钥提交进 Git。
> 2. 本仓库为 **MIT License**，所有新增 Rust/TS 代码与依赖必须兼容 MIT/Apache-2.0（例如 Oodle 解压请使用纯 Rust MIT 的 `oozextract`），严禁抄录或直译 GPLv3 源码。
