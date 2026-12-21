<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo.png" />
  <source media="(prefers-color-scheme: light)" srcset="docs/logo.light.png" />
  <img src="docs/logo.png" alt="帕洛斯图志 · Palpagos Atlas" width="560" />
</picture>

<p><strong>《幻兽帕鲁》（Palworld）存档查看与攻略辅助工具</strong><br/>
导入本地存档目录（Windows 版支持游戏保存后自动刷新），用于查看高塔首领招募与世界树进度、翠叶鼠雕像和设计图收集情况、按现有帕鲁规划配种路线、检查据点产能与挂机状态，以及对照大地图补漏。</p>

<p>
  <a href="https://github.com/dev-null-sec/palpagos-atlas/releases/latest">
    <img src="https://img.shields.io/badge/Release-v1.0.0-C9A45C?style=flat-square" alt="Release v1.0.0" />
  </a>
  <img src="https://img.shields.io/badge/Platforms-Win%20%C2%B7%20Mac%20%C2%B7%20Linux-0EA5E9?style=flat-square" alt="Platforms" />
  <img src="https://img.shields.io/badge/Palworld-1.0%20%2F%201.1-2DD4BF?style=flat-square" alt="Palworld 1.0 / 1.1" />
  <img src="https://img.shields.io/badge/Save-Read--Only-2F855A?style=flat-square" alt="Read-Only" />
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-4B5563?style=flat-square" alt="MIT License" />
  </a>
</p>

<p>
  <strong>简体中文</strong> &nbsp;|&nbsp; <a href="README.en.md">English</a>
</p>

<p>
  <a href="https://dev-null-sec.github.io/palpagos-atlas/"><strong>🌐 在线网页版（免安装）</strong></a>
  &nbsp;&nbsp;|&nbsp;&nbsp;
  <a href="https://cnb.cool/dev-null-sec/palpagos-atlas/-/releases"><strong>🇨🇳 国内镜像（CNB）</strong></a>
  &nbsp;&nbsp;|&nbsp;&nbsp;
  <a href="https://github.com/dev-null-sec/palpagos-atlas/releases/latest"><strong>💻 GitHub Releases</strong></a>
  &nbsp;&nbsp;|&nbsp;&nbsp;
  <a href="https://github.com/dev-null-sec/palpagos-atlas/issues"><strong>🐛 问题反馈</strong></a>
</p>
<p>
  <a href="#主要功能">主要功能</a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#使用方式">使用方式</a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#界面截图">界面截图</a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#常见问题">常见问题</a>
</p>

</div>

---

> [!IMPORTANT]
> **存档安全说明**：本工具只读取本地 `.sav` 存档文件内容，不会修改游戏程序、不会写入游戏目录或原存档，也不会上传任何存档数据。

---

## 主要功能

- **牧场总览与版本进度**
  分别统计 8 座高塔的首通与招募支线、世界树主线阶段、翠叶鼠雕像、传奇/史诗设计图进度和尚未抓满 12 只的帕鲁名单，支持导出存档总览图片。
- **按现有仓库规划配种与正反查**
  结合当前世界帕鲁箱与跨世界全局箱中的实际持宠，按期望词条规划 1～4 代配种路线并标明箱内页格；支持正反查配种公式、跨代传词条与 Lv.38 帕鲁手术台直打提示。
- **配队方案与 14 项首领备战体检**
  内置 6 套战斗配队体系、刷材爆率对照与实用工具宠清单，以及 14 项存档达标检查（8 座高塔普通/高难双档、4 个团本石板与 2 位世界树/海空终局首领），自动识别并剔除纯打工词条胚子。
- **据点产能估算与挂机检查**
  自动识别各个据点用途、实建设施与在岗帕鲁（含满星 +1 与高阶工作适应性），可切换监控台三种工作强度估算每小时产出，检查口粮、SAN、供电和搬运能否支撑长时间挂机，并推荐箱内闲置替补。
- **全岛与世界树互动地图**
  包含帕洛斯主岛（463 点）与世界树（51 点）两张高清地图及各自区域速跳，标出翠叶鼠雕像、技能果实树、高阶宝箱、传送点、野外头目与探索手记；已收集点位会自动隐藏，并按最近的已解锁传送点整理补漏清单。
- **6 阶段图文攻略、帕鲁箱图纸与双语百科**
  提供区分世界树前后的 6 阶段闯关路线与多 Boss 分项核销、280 张高阶设计图查漏（含武器/防具/头盔/饰品/杂项筛选）、290 种帕鲁图鉴与栖息云图，以及顶栏一键切换简体中文 / English。
- **多人联机与 Mod 存档兼容**
  多人或专属服务器存档默认按所选玩家与所属公会分开显示私人帕鲁箱和据点，也支持在顶栏切换全服视角；遇到 Mod 添加的帕鲁物种、词条或建筑时会保留显示并在原版配种计算中自动跳过。

---

## 使用方式

### 方式一：在线网页版（Windows / Mac / Linux 通用，免安装）
1. 打开 **[在线网页版](https://dev-null-sec.github.io/palpagos-atlas/)**。
2. 点击顶部 **「导入存档」→ 选择整个世界文件夹**，或直接把世界存档文件夹拖进浏览器窗口即可读取。
3. 如需同时查看跨世界全局箱中的帕鲁，把上一级目录里的 `GlobalPalStorage.sav` 一并拖入即可。

<details>
<summary>📂 Steam 默认存档位置</summary>

- **Windows**：`%LOCALAPPDATA%\Pal\Saved\SaveGames\<你的SteamID>\<世界目录>`
- 跨世界全局箱 `GlobalPalStorage.sav` 位于 `<你的SteamID>` 这一级目录中。

</details>

### 方式二：Windows 便携版（自带离线界面，支持游戏存盘自动刷新）
1. 从 **[国内镜像（CNB）](https://cnb.cool/dev-null-sec/palpagos-atlas/-/releases)** 或 **[GitHub Releases](https://github.com/dev-null-sec/palpagos-atlas/releases/latest)** 下载压缩包并解压到本地普通目录。
2. 双击运行 **`palpagos-atlas.exe`**，程序会自动查找本机帕鲁存档并在浏览器中打开工作台。
3. 游戏内保存存档后，页面会自动刷新最新数据；顶栏可直接切换本机不同的世界存档。
4. 后续有新版本时，可直接在页面左上角版本号弹窗中点击 **「立即在线更新」** 自动按 `core / wasm / media / exe` 分包增量下载、逐文件校验并刷新（纯界面/数据改动无需重启主程序；首次从旧版升级自动回退整包）。也可双击目录中的 **`一键更新工作台.bat`** 完成更新。

---

## 界面截图

<div align="center">

| 牧场总览与 1.1 高塔招募进度 | 按仓库库存规划配种路线 |
| :---: | :---: |
| ![牧场总览](docs/screenshots/overview.png) | ![配种规划](docs/screenshots/breeding.png) |
| **据点产能估算与挂机检查** | **全岛与世界树互动地图** |
| ![据点产能与挂机检查](docs/screenshots/base_ops.png) | ![全岛收集地图](docs/screenshots/atlas_map.png) |

</div>

---

## 常见问题

<details>
<summary><strong>1. 为什么只拖了 Level.sav 后，翠叶鼠、传送点和高塔进度显示为 0？</strong></summary>

《幻兽帕鲁》把世界数据和个人数据分在两处保存：帕鲁和据点在 `Level.sav` 中，而翠叶鼠雕像、传送点、12 捕计数和个人任务进度在 `Players/<玩家ID>.sav` 中。直接拖入整个世界文件夹（或补拖 `Players` 目录里的文件）即可完整显示。

</details>

<details>
<summary><strong>2. 为什么翠叶鼠数量旁边会显示「+XX 旧档记录」？</strong></summary>

如果存档经历过早期大版本更新，部分雕像的位置和编号发生过重置，个人存档里仍保留了旧编号记录。工具只按当前版本地图实际存在的 155 座雕像进行消点统计，避免地图漏显或误消。

</details>

<details>
<summary><strong>3. Windows 便携版首次打开提示 Windows 保护电脑怎么办？</strong></summary>

开源工具未购买商业签名证书，Windows SmartScreen 首次运行可能会弹出提醒。点击「更多信息 → 仍要运行」即可，也可以直接使用免安装的在线网页版。

</details>

<details>
<summary><strong>4. 手头暂时没有存档，可以先试用吗？</strong></summary>

可以。网页打开后内置了一份脱敏的 1.1 真实存档示例，可以直接浏览图鉴、查配种公式、测试据点体检和查看地图点位。

</details>

<details>
<summary><strong>5. 遇到读档异常或数据与游戏内对不上怎么反馈？</strong></summary>

点击页面右上角 **「更多工具 → 导出排查日志」**（导出的文件不含本机路径和 SteamID），到 **[GitHub Issues](https://github.com/dev-null-sec/palpagos-atlas/issues/new/choose)** 提交问题时附上该文件即可。

</details>

---

## 说明与协议

- 本项目为非官方玩家辅助工具，《幻兽帕鲁》（Palworld）及相关游戏图标版权归 Pocketpair, Inc. 所有。
- 本项目使用 **[MIT License](LICENSE)** 开源协议。
