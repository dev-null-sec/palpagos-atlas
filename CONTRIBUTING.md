# 贡献指南（Contributing）

感谢你对 **《帕洛斯图志》（Palpagos Atlas）** 的关注，欢迎提交 Issue、数据纠偏或 Pull Request。

---

## 目录结构

| 目录 | 说明 |
| :--- | :--- |
| `src/` | Vue 3 + TypeScript 前端界面、配种与据点计算 Worker、本地服务客户端与数据结构定义 |
| `crates/pal-save-core` | Rust `.sav` 线性游标解析核心（支持 `PlZ` / `PlM1` Oodle 解压、多文件合并与公会隔离） |
| `crates/pal-save-wasm` | 面向浏览器的 WebAssembly 绑定层（`wasm32-unknown-unknown`） |
| `crates/pal-save-cli` | Windows 本地便携版服务（`127.0.0.1` 只读热跟进、离线静态托管与一键热更新） |
| `public/data/game/` | 游戏静态数据包（物种、词条、主动技能、高阶设计图与地图坐标） |
| `docs/` | 游戏业务规则说明与 `.sav` 二进制结构参考 |

---

## 本地开发环境

### 前置依赖
- Node.js 20+
- Rust stable（如需编译浏览器 WASM，请额外安装 `wasm32-unknown-unknown` 目标与 `wasm-bindgen-cli`）

### 常用命令

```bash
# 安装依赖并启动前端开发服务
npm ci
npm run dev

# 类型检查、前端构建与自动化测试
npm run build
npm test

# Rust 编译、WASM 检查与单元测试
cargo check --workspace
cargo check -p pal-save-wasm --target wasm32-unknown-unknown
cargo test --workspace
```

---

## 提交 Pull Request 前请确认

1. **保持测试通过**：前端 `npm run build` / `npm test` 与 Rust `cargo test --workspace`、`wasm32` 检查全部通过。
2. **契约同步**：若修改了 `src/contracts/*.ts` 或 `crates/pal-save-core/src/lib.rs` 的字段，请在同一个 PR 中同步前后端。
3. **隐私与安全红线**：切勿将个人 `.sav` 存档文件、本机路径、SteamID 或密钥提交到仓库；所有存档读取接口必须维持只读，不得写入游戏存档目录。
4. **开源协议兼容**：本项目采用 **MIT License**，新增代码与依赖需与 MIT / Apache-2.0 兼容。
