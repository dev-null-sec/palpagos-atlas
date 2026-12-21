<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo.en.png" />
  <source media="(prefers-color-scheme: light)" srcset="docs/logo.en.light.png" />
  <img src="docs/logo.en.png" alt="Palpagos Atlas" width="540" />
</picture>

<p><strong>A read-only save inspector, breeding planner, base check, and interactive map companion for <em>Palworld</em>.</strong><br/>
Open your local world save folder (or auto-refresh when the game saves on Windows) to track tower boss recruits, Lifmunk Effigies, high-tier schematics, owned-inventory breeding routes, base production, and map collectibles.</p>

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

</div>

---

> [!IMPORTANT]
> **Save Safety**: Palpagos Atlas only reads your local `.sav` files. It does not modify the game, write to your save folder, or upload any save data. The UI supports both **English** and **Simplified Chinese** via the top-bar language switch.

---

## Features

- **Ranch Overview & Progression**
  Track both Tower Boss clears and recruit quests across all 8 towers, World Tree main quest steps, Lifmunk Effigy progress, high-tier schematic counts, and species close to the 12-capture EXP bonus, with shareable summary image export.
- **Owned-Inventory Breeding Planner**
  Plans 1–4 generation breeding chains directly from your Palbox and Global Pal Storage with exact box page/slot locations, alongside a forward/reverse formula lookup, chain-transfer planner, and Lv.38 Surgery Table implant hints.
- **Meta Teams & 14 Boss Readiness Checks**
  Includes 6 combat team archetypes, a drop-rate boost and utility Pal reference, and 14 save-based readiness checks (8 Normal/Hard Towers, 4 Raid Slabs, and 2 Endgame Bosses) that automatically filter out work-speed Pals.
- **Base Production Estimates & 24h Sustainability Check**
  Identifies each base's facilities and on-duty workers (including 4★ +1 and high-tier work levels), simulates Monitoring Stand work modes (Normal / Hard / Brutal), estimates hourly output, checks food, SAN, power, and transport balance, and recommends idle box replacements.
- **Interactive Palpagos & World Tree Maps**
  High-resolution maps for both Palpagos Islands (463 pins) and the World Tree (51 pins) with region quick-jumps and official in-game icons for Lifmunk Effigies, Skill Fruit Trees, high-tier chests, fast travel points, field bosses, and journals—automatically hiding collected pins and grouping remaining stops by nearest unlocked fast travel point.
- **6-Stage Guide, Palbox, 280 Schematics & Bilingual Codex**
  Offers a 6-stage Pre-Tree / World Tree progression roadmap with per-sub-boss checkboxes, 280 Legendary/Epic schematic checks (Weapon/Armor/Headgear/Accessory/Misc), 290-species Codex with habitat heatmaps, and live ZH/EN switching.
- **Multiplayer Guild Isolation & Mod Compatibility**
  Isolates personal Palboxes and guild bases per selected player in co-op or dedicated server saves (with an optional full-server toggle), and safely displays modded species, passives, and custom base structures without breaking vanilla checks.

---

## How to Use

### Option A: Online Web App (Windows / Mac / Linux, No Install)
1. Open the **[Online Web App](https://dev-null-sec.github.io/palpagos-atlas/)**.
2. Drag your entire world save folder onto the page (or use **Import Save** in the toolbar).
3. To include Global Pal Storage Pals, drop `GlobalPalStorage.sav` from the parent SteamID directory as well.

### Option B: Windows Portable Bundle (Offline UI + Auto-Refresh)
1. Download and extract the latest `.zip` from **[GitHub Releases](https://github.com/dev-null-sec/palpagos-atlas/releases/latest)** (or **[CNB Mirror](https://cnb.cool/dev-null-sec/palpagos-atlas/-/releases)**).
2. Double-click **`palpagos-atlas.exe`** to auto-detect local Palworld saves and open the local workbench; the page refreshes automatically as the game saves.
3. When a new version is released, click the version badge in the top bar and use **Online Update** to incrementally download only changed packs (`core` / `wasm` / `media` / `exe`) with per-file SHA-256 verification and automatic full-zip fallback (or run the included updater batch file).

---

## Screenshots

<div align="center">

| Overview & Tower Boss Recruits | Owned-Inventory Breeding Planner |
| :---: | :---: |
| ![Overview](docs/screenshots/overview.png) | ![Breeding](docs/screenshots/breeding.png) |
| **Base Production & Sustainability Check** | **Interactive World & World Tree Map** |
| ![Base Ops](docs/screenshots/base_ops.png) | ![Atlas Map](docs/screenshots/atlas_map.png) |

</div>

---

## License & Disclaimer

- Palpagos Atlas is an unofficial fan companion tool. *Palworld* and in-game assets are property of Pocketpair, Inc.
- Licensed under the **[MIT License](LICENSE)**.
