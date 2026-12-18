<div align="center">

<img src="./public/brand/logo.webp" alt="《帕洛斯图志》Logo" width="88" height="88" style="border-radius: 18px;" />

# 《帕洛斯图志》 Palpagos Atlas

**100% 本地只读、不改档、零上传的《幻兽帕鲁》（Palworld 1.0 / 1.1）存档决策与互动地图工作台**

[![Version](https://img.shields.io/badge/Version-v1.0.0-2dd4bf?style=flat-square)](https://github.com/dev-null-sec/palpagos-atlas/releases)
[![Palworld](https://img.shields.io/badge/Palworld-1.0%20%2F%201.1-eab64d?style=flat-square)](#核心功能)
[![Read-Only](https://img.shields.io/badge/Save%20Safety-100%25%20只读不改档-34d399?style=flat-square)](#安全与隐私承诺)
[![Compatibility](https://img.shields.io/badge/Support-多人联机%20%26%20Mod%20兼容-a78bfa?style=flat-square)](#多人联机与-mod-兼容)
[![License](https://img.shields.io/badge/License-MIT-94a3b8?style=flat-square)](./LICENSE)

[**🌐 在线网页版（即开即用）**](https://dev-null-sec.github.io/palpagos-atlas/) ·
[**⚡ CNB 国内高速镜像下载**](https://cnb.cool/dev-null-sec/palpagos-atlas/-/releases) ·
[**📦 GitHub Releases 下载**](https://github.com/dev-null-sec/palpagos-atlas/releases) ·
[**🐛 问题反馈 / 提建议**](https://github.com/dev-null-sec/palpagos-atlas/issues)

</div>

---

## 为什么做《帕洛斯图志》？

玩到《幻兽帕鲁》中后期与 1.1 新版本时，玩家最常卡在几件事上：**旧档回流不知道 8 位高塔首领招募支线卡在哪一步**、**280 张传奇/史诗设计图刷得眼花缭乱不知道还差哪几张**、**仓库里几百只帕鲁却不知道怎么跨代凑齐四词条目标宠**、**据点挂机一晚总莫名掉 SAN / 断电 / 满地掉矿**，以及 **155 座翠叶鼠雕像补漏不知从哪个传送点开飞最顺路**。

《帕洛斯图志》直接读取你的真实本地存档，把所有繁琐的核对与推演变成一屏直观结论——**纯本地运行，绝不修改任何存档字节，也不上传任何文件**。

---

## 界面实拍

<table>
  <tr>
    <td width="50%">
      <img src="./docs/screenshots/overview.png" alt="牧场总览与 1.1 高塔招募进度" />
      <div align="center"><sub><b>牧场总览</b>：1.1 高塔招募支线、世界树主线、翠叶鼠、传奇图纸与 12 捕进度</sub></div>
    </td>
    <td width="50%">
      <img src="./docs/screenshots/breeding.png" alt="真实库存多代配种与霸难度备战" />
      <div align="center"><sub><b>配种规划与「霸」备战</b>：按箱内已有帕鲁算最短繁育路线并标明页格</sub></div>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="./docs/screenshots/base_ops.png" alt="据点产能估算与 24h 可持续挂机检查" />
      <div align="center"><sub><b>据点产能与挂机检查</b>：每小时产量估算、监控台三档模拟、24h 四项挂机检测</sub></div>
    </td>
    <td width="50%">
      <img src="./docs/screenshots/atlas_map.png" alt="8K 全岛与世界树互动收集地图" />
      <div align="center"><sub><b>全岛与世界树互动地图</b>：8K 高清双图、原版图标、按最近传送点分组补漏</sub></div>
    </td>
  </tr>
</table>

---

## 核心功能

1. **牧场总览与 1.1 版本进度**
   - 一屏核对 **8 位高塔首领招募支线** 与 **世界树「遗失的记忆」主线** 达成阶段；
   - 自动汇总 1.1 地图实消翠叶鼠雕像、个人背包 + 公会箱设计图进度、12 捕临门一脚榜单，支持一键导出 **1080×1260 高清一图流名片**。
2. **真实库存配种与「霸」难度备战**
   - 直接读取 `Level.sav` 与跨世界 `GlobalPalStorage.sav`，在 1~4 代内规划真实可执行路线，每只亲代精确标注 **帕鲁箱页码与格位**；
   - 内置离线 **配种公式正反查**（覆盖 261 条特殊固定配方与全部常规组合）及 **6 大「霸」难度/终局头目备战评分**（核对属性克制、等级、4 星浓缩、觉醒/突变、个体 IV、战斗词条与配招）。
3. **据点产能估算与 24h 挂机检查**
   - 自动识别据点所在岛屿与专精定位（原油矿场 / 农田制造 / 家畜牧场 / 配种基地），完整展示在岗帕鲁（含 1.0/1.1 Lv.6–8 工作适应性突破与满星 +1）；
   - 支持 **监控台三档工作强度模拟（正常 1.0× / 卖力 1.25× / 残酷 1.5×）**，估算各矿种/原油/木材/农田/牧场每小时产能，并从 **口粮循环、SAN 与心理、电力与夜班、搬运防掉矿** 四大维度评估能否 24 小时安心挂机，缺口旁直接给出箱内可替换人选。
4. **8K 全岛与世界树互动地图**
   - 覆盖 **帕洛斯主岛** 与 **世界树区域** 双地图（8192×8192 分步加载进度提示、最高 2400% 无损缩放），全面采用游戏原版实机图标；
   - 收录 514 处实机坐标（翠叶鼠雕像、技能果实树、油田/禁猎区宝箱、传送点、野外头目与探索手记），按 **「最近已解锁传送点」** 自动分组补漏。
5. **帕鲁箱全库、280 张传奇设计图查漏与百科图鉴**
   - 帕鲁箱 + 全局箱多维筛选（觉醒 / 突变 / 4 星浓缩 / 三围 IV / 115 条纯帕鲁词条）；
   - 合并个人背包与公会据点箱子，实档查漏 280 张传奇/史诗设计图；
   - 整合 290 种帕鲁全图鉴、115 条实机词条与 326 个主动技能/技能果实反查，实时联动你的存档持宠与 12 捕状态。

---

## 两种使用方式（免安装 / 离线自动跟进）

### 方式一：在线网页版（零安装，跨平台支持 Win / Mac / Linux）
1. 打开在线地址：👉 [https://dev-null-sec.github.io/palpagos-atlas/](https://dev-null-sec.github.io/palpagos-atlas/)
2. 点击右上角 **「换档 / 导入」→ 选择整个世界文件夹**，或直接把整个世界存档目录拖进浏览器窗口即可秒开（全部解析在浏览器本地 Rust WebAssembly 内完成，**不会上传文件**）。
   - Steam 默认存档位置：`%LOCALAPPDATA%\Pal\Saved\SaveGames\<你的SteamID>\<世界目录>`
   - 如需一并读取跨世界全局箱，把上一级目录中的 `GlobalPalStorage.sav` 补拖进来即可。

### 方式二：Windows 便携离线版（推荐 · 无需代理、双击自动跟进）
1. 从 [**CNB 国内高速镜像**](https://cnb.cool/dev-null-sec/palpagos-atlas/-/releases)（推荐国内玩家）或 [**GitHub Releases**](https://github.com/dev-null-sec/palpagos-atlas/releases) 下载 `palpagos-atlas-vX.Y.Z-windows-x64.zip` 并解压到任意目录。
2. **直接双击 `palpagos-atlas.exe`**：
   - 程序内置完整离线网页，**无需任何运行环境、无需挂代理**，自动打开本地只读工作台（`http://127.0.0.1:17865`）；
   - 自动扫描本机所有帕鲁世界存档，游戏内每次自动保存后工作台自动刷新，支持顶栏一键切换不同存档对比。
3. **日后一键在线更新**：
   - 看到界面左下角 `vX.Y.Z · 更新日志` 亮起金色提示点时，直接双击解压目录里的 **`一键更新工作台.bat`**，脚本会优先走 CNB 国内高速镜像下载、自动校验 SHA-256 并安全原地升级（异常时自动回滚）。

---

## 多人联机与 Mod 兼容

- **多人联机 / 专属服务器存档**：
  - 自动按所选玩家与所属公会隔离 **私人帕鲁箱、随身队伍与公会据点**，防止全服玩家的箱子与据点互相串台；
  - 顶栏提供 **「仅看本人与公会 / 全服视角」** 一键切换，方便服主巡查全服；
  - 自动兼容专属服务器 1.0/1.1 伴生的 `Players/*_dps.sav`（维度帕鲁终端）文件与上百名玩家的 `Players/` 大目录，不报错、不漏读。
- **Mod 存档安全兼容**：
  - 识别带有 Mod 物种、非原版被动词条（含超 4 词条）、突破 80 级上限或 Mod 自定义建筑的存档；
  - 在界面上温和标注 `MOD` 徽章并保留展示，在原版配种与据点测算中自动安全跳过非原版物种与建筑，不崩页、不报错。

---

## 安全与隐私承诺

- **绝对只读不改档**：程序与本地 HTTP 服务仅开放只读查询接口（`GET / OPTIONS`），绝不对游戏 `.sav` 文件做任何写入或修改操作。
- **零数据上传**：网页版所有解析均在本地浏览器 WebAssembly 沙箱执行；Windows 本地服务严格绑定 `127.0.0.1` 仅限本机访问，且所有接口与「导出排查日志」均已剔除 Windows 用户名、SteamID 与磁盘绝对路径。

---

## 常见问题（FAQ）

<details>
<summary><b>1. 为什么我只拖了 Level.sav 后，翠叶鼠、传送点和 1.1 高塔进度是 0？</b></summary>

幻兽帕鲁把世界数据拆在多份文件里：`Level.sav` 存帕鲁和据点，而翠叶鼠雕像、传送点、12 捕和个人任务进度存在 `Players/<玩家ID>.sav` 里。请直接拖入**整个世界存档文件夹**（或再把 `Players/` 里的个人存档补拖进来），工作台会自动合并。
</details>

<details>
<summary><b>2. 为什么我的总览页显示「+80 旧档记录」，和背包翠叶鼠总数对不上？</b></summary>

如果你的老存档跨越了早期版本更新（部分雕像坐标与 GUID 在大版本中重置过），个人存档里会保留历史已拾取的旧 GUID。工作台会严格核对当前 1.1 地图实际存在的 155 座雕像，避免把旧版已失效的记录算错导致地图消点异常。
</details>

<details>
<summary><b>3. Windows 便携版双击后杀毒软件或 SmartScreen 弹窗怎么办？</b></summary>

独立开源编译的 `.exe` 没有购买商业代码签名证书，Windows SmartScreen 首次运行可能会提示「保护了你的电脑」。点击「更多信息 → 仍要运行」即可；如不放心，也可直接通过源码自行编译，或直接使用零安装的在线网页版。
</details>

<details>
<summary><b>4. 遇到读档异常或数据对不上怎么反馈最有效？</b></summary>

点击界面左侧栏最底部的 **「导出排查日志」**，会生成一份不含任何隐私路径与 SteamID 的 `palpagos-diagnostic-sanitized.json`。到 [GitHub Issues](https://github.com/dev-null-sec/palpagos-atlas/issues/new/choose) 选择 Bug 反馈模板并拖入这份日志即可快速排查。
</details>

---

## 本地开发与构建

```bash
# 前端开发与生产构建
npm ci
npm run dev
npm run build

# 静态数据包完整性校验 + 配种 / 据点 / Mod / 联机 / 本地服务测试
npm test

# Rust 解析内核与 Windows 离线伴侣测试与编译
cargo test --workspace
cargo build --release -p pal-save-cli --locked
```

更多设计与协作资料：[docs/PROJECT_PLAN.md](./docs/PROJECT_PLAN.md) · [docs/GAME_RULES.md](./docs/GAME_RULES.md) · [docs/RAWDATA_BINARY_SPEC.md](./docs/RAWDATA_BINARY_SPEC.md) · [CONTRIBUTING.md](./CONTRIBUTING.md)
