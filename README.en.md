<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo.en.png" />
  <source media="(prefers-color-scheme: light)" srcset="docs/logo.en.light.png" />
  <img src="docs/logo.en.png" alt="Palpagos Atlas" width="540" />
</picture>

<p><strong>A read-only save viewer, breeding planner, base checker, and interactive map companion for <em>Palworld</em> 1.0 / 1.1.</strong><br/>
Open your local world save folder (with live auto-refresh on Windows) to plan breeding paths from your own Palbox, clear map collectibles, inspect base production, and track 1.1 Tower recruits and World Tree progress.</p>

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
  <a href="README.md">简体中文</a> &nbsp;|&nbsp; <strong>English</strong>
</p>

<p>
  <a href="https://dev-null-sec.github.io/palpagos-atlas/"><strong>🌐 Online Web App</strong></a>
  &nbsp;&nbsp;|&nbsp;&nbsp;
  <a href="https://github.com/dev-null-sec/palpagos-atlas/releases/latest"><strong>💻 GitHub Releases</strong></a>
  &nbsp;&nbsp;|&nbsp;&nbsp;
  <a href="https://cnb.cool/dev-null-sec/palpagos-atlas/-/releases"><strong>🇨🇳 CNB Mirror</strong></a>
  &nbsp;&nbsp;|&nbsp;&nbsp;
  <a href="https://github.com/dev-null-sec/palpagos-atlas/issues"><strong>🐛 Issues</strong></a>
</p>
<p>
  <a href="#features">Features</a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#how-to-use">How to Use</a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#screenshots">Screenshots</a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#faq">FAQ</a>
</p>

</div>

---

> [!IMPORTANT]
> **Save Safety**: Palpagos Atlas only reads your local `.sav` files. It never edits the game or your saves, and nothing is ever uploaded. Switch between **English** and **Simplified Chinese** anytime in the top bar.

---

## Features

- **Lv.1–80 Level-Aware Progression & 1.1 Pak Data**
  Uses real Palworld 1.1 `.pak` tables for wild/per-region levels across all 290 species, 29 Predator Boss levels, 124 Saddle/Gear unlocks, and 15 Base Buff unlocks; Overview recommends on-level Towers, Alphas, Predators, and 12-capture EXP targets, Codex/Map/Schematics/Base/Breeding/Boss Audits all scale with your current level, and the top bar lets you preview any level from Lv.1 to Lv.80 without touching your save.
- **Owned-Inventory Breeding Planner**
  Reads your current world Palbox, Global Pal Storage, and real Cake stock across bases to plan 1–4 generation chains with exact box page/slot locations, paired with 32 common 1.1 build presets, forward/reverse formula lookup, chain transfer, and Surgery Table passive-implant hints.
- **Interactive Palpagos & World Tree Maps**
  High-resolution maps for Palpagos Islands (534 pins, including toggleable 29 Predators and 33 Bounties) and the World Tree (60 pins) with region quick-jumps and in-game icons for Lifmunk Effigies, Skill Fruit Trees, high-tier chests, fast travel points, field bosses, predators, bounties, and journals; hides collected pins and groups remaining stops by nearest fast travel point (showing unlocked/locked status).
- **Base Production, Research Lab & 24h Sustainability Check**
  Inspects each base's facilities, all 168 guild-wide Pal Labor Research Lab bonuses, and stationed workers (including 4★ +1, 15 buff buildings, and base-wide aura Pals), toggles Monitoring Stand work speeds (1.0× / 1.25× / 1.5×), separates edible ranch food from crafting materials, breaks down every score deduction, and suggests idle box replacements.
- **Ranch Overview, 1.1 Progression & HD Profile / Single-Pal Posters**
  Separately tracks Tower Boss clears and 1.1 recruit quests across all 8 towers, World Tree main story steps, Lifmunk Effigies, 280 Legendary/Epic schematics, and species short of 12 captures; exports HD Save Profile Posters (Landscape 1600×1000 & Portrait 1080×1620 featuring your active 5-Pal party, 8 Tower badges, role-separated Combat/Work/Mount Aces, base & live stock summary, and one-click privacy mask) plus 1200×675 Single-Pal Build Cards right from your Palbox.
- **Combat Teams & 14 Boss Readiness Checks**
  Includes 10 Palworld 1.1 combat team archetypes (including Frostallion Ice Age multi-hit, Awakened Hartalis, Dual Astralym Steadfast rotation, and Supreme Arena Survival), a drop-rate boost reference, and 14 pak-calibrated readiness checks (8 Hard Towers, 4 Raid Slabs, and 2 multi-tier Endgame Bosses with dual-track 15-Pal Arena Palbox + 5-Pal Survival audits), evaluating main DPS vs. support/aura slots by role and filtering out work-passive Pals.
- **6-Stage & Resource Guide, Calibrated Schematics & Bilingual Codex**
  Provides a 6-stage Pre-Tree / World Tree roadmap plus a live-synced Resource & Butcher ("Meat Pig") Pipeline guide with live core material stock; exact 1-to-1 drop sources for all 280 Epic/Legendary schematics (with map pin jumps for Alpha Boss drops); a 290-species Codex (drops, ranch output, speed/stamina specs, habitat maps) and 1,100+ Items/Recipes/Food Buffs bidirectional encyclopedia with live inventory counts, Pinyin search in Chinese mode, and instant EN / ZH switching.
- **Multiplayer Guild Isolation & Mod Compatibility**
  Isolates personal Palboxes and guild bases per player in co-op or dedicated server saves (with a full-server toggle), and keeps modded species, passives, and custom buildings visible while skipping them in vanilla breeding calculations.

---

## How to Use

### Option A: Online Web App (Windows / Mac / Linux, No Install)
1. Open the **[Online Web App](https://dev-null-sec.github.io/palpagos-atlas/)**.
2. Drag your **entire world save folder** onto the page (or use **Import Save** in the toolbar)—avoid dropping only `Level.sav`, or personal collectibles and tower progress will show as 0.
3. To include Global Pal Storage Pals, drop `GlobalPalStorage.sav` from the parent SteamID directory as well.

<details>
<summary>📂 Default Steam Save Location (Windows)</summary>

- **World folder**: `%LOCALAPPDATA%\Pal\Saved\SaveGames\<YourSteamID>\<WorldFolder>`
- **Global Pal Storage**: `GlobalPalStorage.sav` inside `<YourSteamID>`.

</details>

### Option B: Windows Portable Bundle (Offline UI + Auto-Refresh)
1. Download and extract the latest `.zip` from **[GitHub Releases](https://github.com/dev-null-sec/palpagos-atlas/releases/latest)** (or **[CNB Mirror](https://cnb.cool/dev-null-sec/palpagos-atlas/-/releases)**).
2. Double-click **`palpagos-atlas.exe`** to auto-detect both Steam client saves and `PalServer` dedicated server saves and open the workbench; the app docks in your taskbar system tray (check `^` on Windows 11) so you can left-click to open or right-click to switch save folders and exit cleanly.
3. **Dedicated Server / Custom Save Folder**: No CLI flags required—click **Folder** in the top bar (or use the auto-opened setup dialog if 0 worlds were found) to paste any local/LAN save path or click **Browse Folder…**; it validates immediately, remembers the path in `save-root.txt`, starts live auto-refresh, and lets you switch between Solo and PalServer folders in one click.
4. When updates arrive, click the version badge in the top-left and choose **Online Update** to download only what changed (UI/data patches are under 1 MB and reload without restarting the app; older builds fall back cleanly to the full zip once).

---

## Screenshots

<div align="center">

| Owned-Inventory & Cake Breeding Planner | Interactive World & World Tree Map |
| :---: | :---: |
| ![Breeding](docs/screenshots/breeding.png) | ![Atlas Map](docs/screenshots/atlas_map.png) |
| **Base Production, Research Lab & 24h Audit** | **Resource Pipeline, Live Stock & Butcher Guide** |
| ![Base Ops](docs/screenshots/base_ops.png) | ![Resource Guide](docs/screenshots/resource_guide.png) |
| **Item & Recipe Codex with Live Save Stock** | **Overview & 1.1 Tower Boss Recruits** |
| ![Item Codex](docs/screenshots/item_codex.png) | ![Overview](docs/screenshots/overview.png) |

</div>

---

## FAQ

<details>
<summary><strong>1. Why do Lifmunk Effigies, Fast Travel points, and Tower progress show 0 after dropping only Level.sav?</strong></summary>

*Palworld* splits world data and player progress across two locations: Pals and bases live in `Level.sav`, while Lifmunk Effigies, fast travel points, 12-capture counts, and personal quests live in `Players/<PlayerID>.sav`. Drop the entire world folder (or also drop your file inside `Players/`) to load everything.

</details>

<details>
<summary><strong>2. Why does the Lifmunk Effigy counter show "+XX legacy records"?</strong></summary>

Saves carried over from earlier major updates can retain outdated effigy IDs that were relocated or reset. Palpagos Atlas separates those legacy records and tracks map progress strictly against the 155 effigies currently present on the map.

</details>

<details>
<summary><strong>3. Windows SmartScreen warns when opening palpagos-atlas.exe for the first time—why?</strong></summary>

This is a personal open-source build without a paid code-signing certificate. Click **More info → Run anyway**, or use the zero-install Online Web App instead.

</details>

<details>
<summary><strong>4. Can I try it without importing my own save first?</strong></summary>

Yes. Opening the app loads a built-in 1.1 sample save by default so you can explore every view right away.

</details>

<details>
<summary><strong>5. How do I report a parsing issue or data mismatch?</strong></summary>

Click **More Tools → Export Diagnostic Log** in the top-right corner (the exported file contains no local file paths or SteamID) and attach it on **[GitHub Issues](https://github.com/dev-null-sec/palpagos-atlas/issues/new/choose)**.

</details>

<details>
<summary><strong>6. I host a dedicated server (PalServer) or keep saves elsewhere—what should I do?</strong></summary>

- **Local Windows PalServer**: Starting in `v1.0.5`, double-clicking `palpagos-atlas.exe` automatically scans Steam `PalServer\Pal\Saved\SaveGames\0` libraries (skipping empty client folders). If your server sits in a custom path, pick the folder in the popup dialog (or drag it into the console)—your selection is remembered in `save-root.txt`.
- **CLI / Shortcut**: Run `palpagos-atlas.exe --dir "D:\path\SaveGames\0"` (no need to add `serve` or `--open`; full-width dashes and `--dir=` are also accepted; avoid a trailing `\` right before `"`).
- **Remote / Cloud server**: The local bridge binds strictly to `127.0.0.1`; download the world folder locally and drop it into the browser web app instead.

</details>

---

## License & Disclaimer

- Palpagos Atlas is an unofficial fan companion tool. *Palworld* and in-game assets are property of Pocketpair, Inc.
- Licensed under the **[MIT License](LICENSE)**.
