<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo.png" />
  <source media="(prefers-color-scheme: light)" srcset="docs/logo.light.png" />
  <img src="docs/logo.png" alt="帕洛斯图志 · Palpagos Atlas" width="560" />
</picture>

<p><strong>《幻兽帕鲁》（Palworld）1.0 / 1.1 存档查看与攻略辅助工具</strong><br/>
导入本地存档文件夹（Windows 便携版支持游戏存盘自动刷新），直接按现有帕鲁算配种路线、对照地图补漏、拆解据点产能与挂机状态，并查看 1.1 高塔招募与世界树进度。</p>

<p>
  <a href="https://github.com/dev-null-sec/palpagos-atlas/releases/latest">
    <img src="https://img.shields.io/badge/Release-v1.1.0-C9A45C?style=flat-square" alt="Release v1.1.0" />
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
> **存档安全**：只读本地 `.sav` 存档，不会改游戏和原档，也不会往网上上传任何存档数据。

---

## 主要功能

- **全流程 Lv.1–80 等级联动与 1.1 实机解包数据**
  内置 Palworld 1.1 实机 `.pak` 解包的 290 种帕鲁野生/分区等级、29 处捕食者等级、124 种鞍具解锁等级与 15 座据点增益设施解锁等级；总览实时推荐当前等级可推高塔/头目/捕食者与 12 捕冲级名单，图鉴/地图/图纸/备战/据点/配种全线按玩家等级联动过滤与预警，顶栏还支持滑块试算任意等级阶段。
- **按现有仓库规划配种与正反查**
  同时读取当前世界帕鲁箱、跨世界全局箱与箱内蛋糕余量，按期望词条算 1～4 代合成路线并标明亲代在箱子第几页第几格；内置 32 套 1.1 常用毕业方案、正反查公式、跨代传词条与帕鲁手术台直打省蛋糕提示。
- **全岛与世界树互动地图**
  包含帕洛斯主岛（534 点，含 29 处捕食者与 33 名通缉犯可按需切换）与世界树（60 点）两张高清地图和区域速跳，标出翠叶鼠雕像、技能果实树、高阶宝箱、传送点、野外头目、捕食者、通缉犯与探索手记；开启「隐藏已收集」后，自动把剩余点位按最近的传送点分组并标注是否已开。
- **据点产能估算、研究所进度与挂机检查**
  自动识别各据点设施、全公会「帕鲁工作研究所」168 项永久进度与在岗帕鲁（含满星 +1、15 项增益建筑与全据点光环宠），按监控台三档工作强度（1.0× / 1.25× / 1.5×）估算每小时产出，将可食用口粮与牧场素材分开统计，逐项列出扣分依据并推荐箱内闲置替补。
- **牧场总览、1.1 进度与高清一图流 / 单宠晒卡**
  分开统计 8 座高塔的首通与 1.1 招募支线、世界树主线节点、翠叶鼠雕像、280 张传奇/史诗设计图缺口和尚未抓满 12 只的帕鲁名单；支持导出「一图流存档档案卡」（横版 1600×1000 / 竖版长图 1080×1620，含随身 5 帕、8 塔徽章墙、战斗/打工/坐骑三项之最、据点与实时库存及一键隐私打码）以及帕鲁箱「单宠毕业展示卡」（1200×675）。
- **配队参考与 14 项首领备战**
  整理 10 套 1.1 战斗配队体系（含唤冬兽冰极冻域多段、觉醒默世鹿、双枯星龙轮切与双【霸】终端保命）、1 套刷材爆率对照，以及 14 项实机解包校准的备战对照（8 座高难塔主、4 个石板团本、2 位多档终局首领，双【霸】支持竞技场 15 宠大军 + 随身 5 宠双轨体检），按主 C 与辅助/光环定位分开核对持宠，并自动排除纯打工词条胚子。
- **6 阶段与资源规划攻略、精确图纸掉点与双语图鉴**
  按世界树前后拆成 6 阶段路线与「资源规划与肉猪流水线」（矿场已建状态、实时核心库存速览、牧场 vs 商人、11 种 1.1 核心解体肉猪与稀缺瓶颈）；逐一校对 280 张高阶设计图的野外头目（支持一键定位地图）、高难塔主、油田/世界树宝箱与商店来源；整合 290 种帕鲁图鉴与 1,100+ 物品/料理/配方双向反查（实时标注存档库存），支持中文拼音/简拼搜索与中英文实时切换。
- **多人联机与 Mod 存档兼容**
  联机或专属服务器存档默认按所选玩家与所属公会分开显示帕鲁箱和据点，也支持切换全服视角；装了 Mod 的存档可正常打开，不认识的物种、词条和建筑会保留显示，并在原版配种计算中自动跳过。

---

## 使用方式

### 方式一：在线网页版（Windows / Mac / Linux 通用，免安装）
1. 打开 **[在线网页版](https://dev-null-sec.github.io/palpagos-atlas/)**。
2. 点击顶部 **「导入存档」→ 选择整个世界文件夹**，或直接把整个世界存档文件夹拖进浏览器窗口（别只拖里面的单个文件，否则个人收集与高塔进度会读不全）。
3. 如需同时看跨世界全局箱中的帕鲁，把上一级目录里的 `GlobalPalStorage.sav` 顺手一并拖进去即可。

<details>
<summary>📂 Steam 默认存档位置</summary>

- **Windows**：`%LOCALAPPDATA%\Pal\Saved\SaveGames\<你的SteamID>\<世界目录>`
- 跨世界全局箱 `GlobalPalStorage.sav` 位于 `<你的SteamID>` 这一级目录中。

</details>

### 方式二：Windows 便携版（自带离线界面，游戏存盘自动刷新）
1. 从 **[国内镜像（CNB）](https://cnb.cool/dev-null-sec/palpagos-atlas/-/releases)** 或 **[GitHub Releases](https://github.com/dev-null-sec/palpagos-atlas/releases/latest)** 下载压缩包并解压到本地普通目录。
2. 双击运行 **`palpagos-atlas.exe`**，会自动查找本机单机与 `PalServer` 开服存档并在浏览器打开工作台；启动后自动驻留任务栏右下角托盘（Win11 可在 `^` 折叠区查看），左键打开网页、右键可重选目录或干净退出。
3. 游戏或服务器保存存档后，页面自动刷新最新数据；顶栏可直接切换本机不同的世界存档。
4. **开服 / 自定义存档目录**：无需敲命令行！在工作台顶栏点 **「目录」**（未自动找到存档时会自动弹出设置面板），直接粘贴本地或共享盘里的 `SaveGames\0` / 世界目录路径，或点 **「浏览文件夹…」**，立即生效、记住到 `save-root.txt` 并持续自动刷新；也支持在单机与开服目录间一键切换。
5. 后续有新版本时，点页面左上角版本号弹窗里的 **「立即在线更新」** 会自动只下载变动的部分（纯界面或攻略数据改动不到 1 MB，也不用重启程序；老版本升级会自动补一次完整包）。也可双击目录里的 **`一键更新工作台.bat`** 更新。

---

## 界面截图

<div align="center">

| 按仓库库存与蛋糕余量规划配种 | 全岛与世界树互动地图（含捕食者/通缉犯） |
| :---: | :---: |
| ![配种规划](docs/screenshots/breeding.png) | ![全岛收集地图](docs/screenshots/atlas_map.png) |
| **据点产能、研究所进度与挂机检查** | **资源规划、实时库存与肉猪流水线** |
| ![据点产能与挂机检查](docs/screenshots/base_ops.png) | ![资源规划与肉猪流水线](docs/screenshots/resource_guide.png) |
| **物品配方反查（联动存档库存与拼音搜索）** | **牧场总览与 1.1 高塔招募进度** |
| ![物品与配方图鉴](docs/screenshots/item_codex.png) | ![牧场总览](docs/screenshots/overview.png) |

</div>

---

## 常见问题

<details>
<summary><strong>1. 为什么只拖了 Level.sav 后，翠叶鼠、传送点和高塔进度显示为 0？</strong></summary>

《幻兽帕鲁》把世界数据和个人数据分在两处保存：帕鲁和据点在 `Level.sav` 中，而翠叶鼠雕像、传送点、12 捕计数和个人任务进度在 `Players/<玩家ID>.sav` 中。直接拖入整个世界文件夹（或补拖 `Players` 目录里的文件）即可完整显示。

</details>

<details>
<summary><strong>2. 为什么翠叶鼠数量旁边会显示「+XX 旧档记录」？</strong></summary>

如果存档经历过早期大版本更新，部分雕像的位置和编号发生过重置，个人存档里仍保留了旧编号记录。工具会把旧记录单独标出来，地图只按当前版本实际存在的 155 座雕像统计，避免漏显或误隐藏。

</details>

<details>
<summary><strong>3. Windows 便携版首次打开提示 Windows 保护电脑怎么办？</strong></summary>

个人开源工具没有做代码签名，Windows SmartScreen 首次运行可能会弹提示。点「更多信息 → 仍要运行」即可，介意也可以直接用免安装的在线网页版。

</details>

<details>
<summary><strong>4. 手头暂时没有存档，可以先试用吗？</strong></summary>

可以。网页打开后默认自带了一份 1.1 示例存档，可以直接体验图鉴、配种规划、据点体检和互动地图。

</details>

<details>
<summary><strong>5. 遇到读档异常或数据与游戏内对不上怎么反馈？</strong></summary>

点页面右上角 **「更多工具 → 导出排查日志」**（导出的文件不含本机路径和 SteamID），到 **[GitHub Issues](https://github.com/dev-null-sec/palpagos-atlas/issues/new/choose)** 提交问题时附上该文件即可。

</details>

<details>
<summary><strong>6. 独立开服（PalServer）或自定义存档位置找不到怎么办？</strong></summary>

- **Windows 本机开服**：升级到 `v1.0.5` 后双击 `palpagos-atlas.exe` 会自动探测 Steam `PalServer\Pal\Saved\SaveGames\0`；如果装在自定义盘符没搜到，会弹出文件夹选择窗口（也支持直接把含 `Level.sav` 的世界文件夹拖进黑框），选一次后自动记住到 `save-root.txt`（删掉即可重选）。
- **命令行 / 快捷方式启动**：直接写 `palpagos-atlas.exe --dir "D:\你的路径\SaveGames\0"` 即可启动并自动弹浏览器（不用再单独加 `serve` / `--open`，并兼容全角 `－－dir` 与 `--dir=`）；注意路径结尾双引号前不要带 `\`。
- **云服 / Linux 面板服**：便携版仅监听本机 `127.0.0.1`，请先将世界文件夹下载到本地后直接拖进网页版查看。

</details>

---

## 说明与协议

- 本项目为非官方玩家辅助工具，《幻兽帕鲁》（Palworld）及相关游戏图标版权归 Pocketpair, Inc. 所有。
- 本项目使用 **[MIT License](LICENSE)** 开源协议。
