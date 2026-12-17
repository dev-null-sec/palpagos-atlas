# 《帕洛斯图志》 · Palpagos Atlas

100% 本地只读、零数据库的《幻兽帕鲁》（1.0 / 1.1）存档决策与全岛收集导航工具：
- **核心架构**：`Rust`（`uesave` + `ooz` 同源编译为桌面独立 CLI 与浏览器轻量 WASM）+ `Vue 3 / TypeScript / Naive UI`（计算密集型 Solver 运行在独立 Web Worker）
- **核心功能**：真库存多代配种路线规划、据点工种体检与换人调度、翠叶鼠雕像与全岛收集查漏地图、帕鲁全库与 12 捕/浓缩账本

## 目录结构（双人契约协作）

```text
palpagos-atlas/
├── crates/                  # [协作者/工程底座] Rust 解析核心（CLI + WASM）
│   ├── pal-save-core/       # PlZ/PlM1 解压 + 流式投影 -> ParsedSaveContract
│   ├── pal-save-cli/        # Windows 独立零依赖命令行
│   └── pal-save-wasm/       # 浏览器端轻量 WASM 封装
├── src/
│   ├── contracts/           # [双人强类型契约] 游戏数据/存档输出/Worker 协议
│   ├── workers/             # [协作者/重算力] 配种求解、据点调度、顺路路线 Worker
│   ├── services/            # 数据加载与 Mock/WASM/本地桥接适配层
│   ├── views/               # [我方/体验骨架] 5 大专属工作台视区
│   └── components/          # 共享 UI 组件（帕鲁卡片、词条悬停微百科等）
├── public/data/game/        # [我方/离线解包] 标准静态游戏 JSON + 图标 + 地图
├── fixtures/                # 脱敏真存档样例与黄金测试集
└── docs/GAME_RULES.md       # 给协作者与 AI 的确定性游戏规则白皮书
```

- 完整协作规范请看 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [项目规划书](docs/PROJECT_PLAN.md)。

## 前端开发启动（无需安装游戏与 Rust）

```bash
npm install
npm run dev
```
