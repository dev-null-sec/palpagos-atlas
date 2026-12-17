## 改动说明
- 本 PR 认领模块：（例如 `pal-save-core` 游标解析 / `wasm32` Oodle 解压 / 配种 Worker / 据点体检）
- 关联规则文档：[docs/GAME_RULES.md](../docs/GAME_RULES.md) / [docs/RAWDATA_BINARY_SPEC.md](../docs/RAWDATA_BINARY_SPEC.md)

## 自检清单（提交 PR 前请确认）
- [ ] 未擅自修改 `src/contracts/*.ts` 契约字段名（如需调整已提前协商同步 Rust 与前端）
- [ ] 未包含任何个人 `.sav` 原档、本机路径或密钥
- [ ] 前端通过 `npm run build`（`vue-tsc --noEmit && vite build`）
- [ ] Rust 通过 `cargo check --workspace` 与 `cargo check -p pal-save-wasm --target wasm32-unknown-unknown`
- [ ] 附带了对应的单元测试或输入/输出验证说明
