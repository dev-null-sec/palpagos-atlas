---
name: palpagos-atlas
description: Project-specific engineering constraints, build/test gates, version manifest management, GitHub Pages / GitHub Release / CNB domestic distribution SOP, and player-facing changelog guidelines for 《帕洛斯图志》 (palpagos-atlas). Use whenever modifying parser/frontend/data files, bumping versions, publishing releases, or writing release notes in palpagos-atlas.
---

# 《帕洛斯图志》(palpagos-atlas) 工程与发版操作规范

## 1. 铁律与不可破坏的边界
1. **存档零修改与严格回环边界**：
   - `pal-save-cli` 本地 HTTP 服务（`127.0.0.1:17865`）的所有存档读取路由（`/api/health`、`/api/worlds`、`/api/status`、`/api/save`）**严禁开放写操作**，严格维持只读 `GET / OPTIONS`，绝不修改任何游戏存档文件。
   - 唯一的例外是受防跨站保护的 `POST /api/update/apply`（同时校验回环 `Host`、授权 `Origin` 白名单与自定义请求头 `X-Pal-Update-Action: apply`），仅用于拉起复制至 `%TEMP%` 的 `scripts/update-workbench.ps1 -HotRestart` 完成程序自更新与静默热重启；仍同时保留独立双击 `一键更新工作台.bat` 兜底。
2. **绝不泄露用户隐私路径**：
   - `/api/worlds`、`/api/status`、`/api/save` 与前端「导出排查日志」严禁包含 Windows 用户名、SteamID、磁盘绝对路径或世界哈希目录名。
3. **跨平台 / Windows 编码安全**：
   - `scripts/update-workbench.ps1` 必须保持 **UTF-8 with BOM**（Windows PowerShell 5.1 才会正确解析中文），路径操作一律使用 `-LiteralPath` 以兼容带方括号 `[ ]` 的目录名。
   - `scripts/launch-updater.bat` 必须保持 **CRLF** 换行。
4. **Rust 本地编译路径（Windows 中文路径规避）**：
   - 本机带中文目录路径下编译 Rust 时，务必设置：
     `$env:CARGO_TARGET_DIR = "$env:USERPROFILE\.cargo\target-palpagos"`
     以规避 MinGW `dlltool.exe` 的中文路径报错。
5. **去黑话与玩家导向文案**：
   - 所有界面文案、`public/version.json` 和 GitHub Release 说明面向真实玩家，**禁止**使用「追踪矩阵」「遥测」「透视」「体检仪」「实验室」「脱敏诊断包」「剪枝搜索」等工程/中二黑话，也不要把内部重构或 CI 脚手架细节塞进玩家更新日志。

## 2. 版本号同步清单（每次发版必对齐 4 处）
发版（例如 `v1.0.1`）前必须同步更新以下 4 处，缺一不可：
1. `Cargo.toml`（`[workspace.package] version = "X.Y.Z"`）
2. `package.json`（`"version": "X.Y.Z"`）
3. `src/App.vue`（`const APP_VERSION = 'X.Y.Z';`）
4. `public/version.json`（`version`, `tag`, `releasedAt`, `minCliVersion`, `title`, `highlights`, `githubReleaseUrl`, `cnbReleaseUrl`, `githubZipUrl`, `cnbZipUrl`, `history` 顶部追加条目）

## 3. 发版前强制验证门禁
每次提交与打 Tag 前，必须全部通过：
1. **Rust 核心与本地服务测试**：`cargo test --workspace` 与 `cargo check -p pal-save-wasm --target wasm32-unknown-unknown`。
2. **前端编译与自动化测试**：`npm run build` + `npm test`（含数据包完整性校验、配种/据点核心、Mod 兼容、多人公会隔离与本地桥接测试）。
3. **PowerShell 脚本语法校验**：用 `[System.Management.Automation.Language.Parser]::ParseFile(...)` 验证 `scripts/update-workbench.ps1` 零语法错误且带 UTF-8 BOM。
4. **真机可视化感知验收**：遵循 `test-perception-coverage` 技能，在 Chromium 下检查桌面端 (`1440×900`)、窄屏 (`1120×840`) 与移动端 (`390×844`) 渲染、点击态与弹窗，并逐张审视截图确认 0 错位、0 裂图、0 控制台报错。

## 4. 三端发布流程（GitHub Pages + GitHub Release + CNB 镜像）
1. 推送代码到 `main`：触发 `CI`、`Deploy Static Web to GitHub Pages` 与 `Sync Repo & Releases to CNB`（同步 `main`）。
2. 创建并推送版本 Tag（如 `git tag v1.0.0; git push origin v1.0.0`）：
   - 自动触发 `Build Windows Offline Portable Bundle`：先在 Ubuntu 编译 `pal-save-wasm` 与 `dist/`，再在 Windows 编译 `pal-save-cli.exe` 并把 `palpagos-atlas.exe`、`web/`、`scripts/update-workbench.ps1`、`一键更新工作台.bat`、`README.md`、`LICENSE` 打成 `palpagos-atlas-vX.Y.Z-windows-x64.zip` + `.sha256` 附到 GitHub Release。
   - **注意 PowerShell 发布 Release Note 的坑**：若使用 `gh release create` / `gh release edit`，务必先把 Markdown 写进临时 UTF-8 文件再用 `--notes-file`，切忌在双引号 here-string 中直接塞反引号 `` ` ``！
3. GitHub Release 发布后自动触发 `Sync Repo & Releases to CNB`，将 Tag、中文更新日志与 `.zip` + `.sha256` 附件同步至 `https://cnb.cool/dev-null-sec/palpagos-atlas/-/releases`。
4. **首次启用 CNB 同步前置条件**：
   - 在 `cnb.cool` 创建仓库 `dev-null-sec/palpagos-atlas`。
   - 在 GitHub 仓库 `Settings -> Secrets and variables -> Actions` 添加 Secret：`CNB_TOKEN`（需含 `repo-code` 与 `repo-release` 权限）。
