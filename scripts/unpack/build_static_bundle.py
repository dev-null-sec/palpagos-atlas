import json
import os
import re
import shutil
from PIL import Image

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
REF_ROOT = os.environ.get("PST_REF_ROOT", os.path.join(REPO_ROOT, "scripts", "unpack", "cache", "pst_ref"))
GD_DIR = os.path.join(REF_ROOT, "resources", "game_data")
MAPS_DIR = os.path.join(REF_ROOT, "resources", "assets", "maps")
ICONS_SRC = os.path.join(GD_DIR, "icons")
OUT_DIR = os.path.join(REPO_ROOT, "public", "data", "game")
ICONS_OUT = os.path.join(REPO_ROOT, "public", "icons")
MAP_SIZE = 2048


def copy_icon_rel(raw_icon_path: str) -> str:
    """将 /icons/... 映射并复制到 public/icons/...，返回前端可直接加载的 ./icons/... 路径"""
    if not raw_icon_path:
        return ""
    rel = raw_icon_path.lstrip("/")
    if rel.startswith("icons/"):
        rel = rel[len("icons/"):]
    src = os.path.join(ICONS_SRC, rel.replace("/", os.sep))
    if not os.path.isfile(src):
        return ""
    dst = os.path.join(ICONS_OUT, rel.replace("/", os.sep))
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if not os.path.exists(dst):
        shutil.copy2(src, dst)
    return f"./icons/{rel}"


def ue_to_pixel(world_x: float, world_y: float, map_size: int = MAP_SIZE):
    u = (world_y + 724400.0) / 1448800.0
    v = (349400.0 - world_x) / 1448800.0
    return round(u * map_size, 1), round(v * map_size, 1)


def ue_to_game_coords(world_x: float, world_y: float):
    # Palworld UI 显示坐标经验换算（用于对照右下角）
    gx = round((world_y + 157664.0) / 459.0)
    gy = round((world_x - 123888.0) / 459.0)
    return gx, gy


def load_json(name: str):
    with open(os.path.join(GD_DIR, name), "r", encoding="utf-8") as f:
        return json.load(f)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(ICONS_OUT, exist_ok=True)

    # 复制全套元素/词条等级/UI工种图标（体积极小，共约 90 KB）
    for sub in ("elements", "passives", "ui"):
        src_sub = os.path.join(ICONS_SRC, sub)
        dst_sub = os.path.join(ICONS_OUT, sub)
        if os.path.isdir(src_sub):
            shutil.copytree(src_sub, dst_sub, dirs_exist_ok=True)
    unknown_src = os.path.join(ICONS_SRC, "T_icon_unknown.webp")
    if os.path.isfile(unknown_src):
        shutil.copy2(unknown_src, os.path.join(ICONS_OUT, "T_icon_unknown.webp"))

    # 1. 导出缩放后的实机地图底图（2048x2048 WebP，兼顾高清与加载速度）
    for src_name, dst_name in [("T_WorldMap.webp", "world_map.webp"), ("T_TreeMap.webp", "tree_map.webp")]:
        src_p = os.path.join(MAPS_DIR, src_name)
        dst_p = os.path.join(OUT_DIR, dst_name)
        if os.path.exists(src_p):
            with Image.open(src_p) as im:
                resized = im.resize((MAP_SIZE, MAP_SIZE), Image.Resampling.LANCZOS)
                resized.save(dst_p, "WEBP", quality=84)
            print(f"Exported {dst_name} ({os.path.getsize(dst_p):,} bytes)")

    chars = load_json("characters.json")
    bd = load_json("breedingdata.json")
    skills = load_json("skills.json")
    items = load_json("items.json")
    world = load_json("world.json")
    ftp = load_json("fast_travel_points.json")
    zh = load_json(os.path.join("i18n", "zh_CN.json"))

    zh_chars = zh.get("characters", {})
    zh_passives = zh.get("passives", {})
    zh_items = zh.get("items", {})
    zh_structs = zh.get("structures", {})

    pal_info = bd.get("pal_info", {})

    # 2. 规范化帕鲁物种（过滤掉 BOSS_/GYM_/NPC_ 等非标准帕鲁条目前缀，保留正式图鉴与亚种）
    species_list = []
    seen_ids = set()
    for idx, p in enumerate(chars.get("pals", []), start=1):
        pid = p.get("asset", "")
        if not pid or pid in seen_ids:
            continue
        if pid.startswith(("BOSS_", "GYM_", "RAID_", "Predator_", "Quest_")) or any(
            suf in pid for suf in ("_Oilrig", "_Arena", "_Summon", "_NPC", "_Test")
        ):
            continue
        seen_ids.add(pid)
        stats = p.get("stats", {})
        zukan = stats.get("zukan_index", 999)
        if zukan is None or zukan <= 0:
            continue

        loc_zh = zh_chars.get(pid, {})
        binfo = pal_info.get(pid, {})
        elems = [el for el in (stats.get("element_type1"), stats.get("element_type2")) if el and el != "None"]
        work_raw = p.get("work_suitabilities", {})
        work_clean = {k: int(v) for k, v in work_raw.items() if isinstance(v, (int, float)) and v > 0}

        species_list.append({
            "id": pid,
            "zukanIndex": str(zukan),
            "indexOrder": idx,
            "nameZh": loc_zh.get("name") or p.get("name") or pid,
            "nameEn": p.get("name") or pid,
            "elements": elems or ["Normal"],
            "combiRank": int(binfo.get("combi_rank", 9999)),
            "allowRegularBreeding": not bool(binfo.get("ignore_combi", False)),
            "maleProbability": 50,
            "isNocturnal": "Dark" in elems,
            "foodAmount": int(stats.get("food_amount", 3) or 3),
            "workSuitability": work_clean,
            "canAwaken": True,
            "unlockTechLevel": min(80, max(1, int(stats.get("rarity", 1) or 1) * 4)),
            "iconPath": copy_icon_rel(p.get("icon", "")),
            "partnerSkillNameZh": loc_zh.get("partner_skill") or p.get("partner_skill") or "",
            "partnerSkillDescZh": loc_zh.get("description") or p.get("description") or "",
        })

    species_list.sort(key=lambda x: (int(re.sub(r"\D", "", x["zukanIndex"]) or 9999), x["id"]))

    # 3. 特殊固定配种表（261 条实机数据）
    unique_combos = []
    for i, u in enumerate(bd.get("unique_combos", []), start=1):
        unique_combos.append({
            "id": f"Unique_{i}_{u['child']}",
            "parentA": u["parent_a"],
            "parentB": u["parent_b"],
            "child": u["child"],
        })

    # 4. 被动词条（过滤出玩家实际可见的常规/虹色/负面词条）
    passives_list = []
    seen_p = set()
    for s in skills.get("passives", []):
        sid = s.get("asset", "")
        if not sid or sid in seen_p or "PartnerSkill" in sid or "Test" in sid:
            continue
        loc = zh_passives.get(sid)
        if not loc or not loc.get("name"):
            continue
        seen_p.add(sid)
        rank = int(s.get("rank", 1) or 1)
        if rank >= 4:
            tier = "rainbow"
        elif rank >= 2:
            tier = "gold"
        elif rank < 0:
            tier = "negative"
        else:
            tier = "white"

        eff1_type = str(s.get("efftype1", ""))
        eff1_val = float(s.get("effect1", 0) or 0)
        effects = {}
        tags = []
        if "CraftSpeed" in eff1_type:
            effects["workSpeedPct"] = eff1_val
            tags.append("work_speed")
        if "MoveSpeed" in eff1_type:
            effects["moveSpeedPct"] = eff1_val
            tags.append("move_speed")
        if "ShotAttack" in eff1_type or "MeleeAttack" in eff1_type:
            effects["attackPct"] = eff1_val
            tags.append("attack")
        if "Defense" in eff1_type:
            effects["defensePct"] = eff1_val
            tags.append("defense")
        if "NonSleep" in sid or "Nocturnal" in sid or "Vampire" in sid:
            effects["grantsNocturnal"] = True
            tags.append("nocturnal")
        if not tags:
            tags.append("player_buff")

        desc_zh = loc.get("description") or s.get("description") or ""
        desc_en = s.get("description") or ""
        passives_list.append({
            "id": sid,
            "nameZh": loc["name"],
            "nameEn": s.get("name") or sid,
            "descZh": desc_zh,
            "descEn": desc_en,
            "tier": tier,
            "iconPath": copy_icon_rel(s.get("icon", "")),
            "tags": tags,
            "effects": effects,
        })

    # 5. 传奇 / 史诗设计图清单（items.json 中的 Blueprint 筛选，剔除 _fix / Test 重复）
    schematics_list = []
    seen_bp_names = set()
    for it in items.get("items", []):
        iid = it.get("asset", "")
        if not iid.startswith("Blueprint_") or "Test" in iid or iid.endswith("_fix"):
            continue
        rarity_num = int(it.get("rarity", 0) or 0)
        if rarity_num < 3:
            continue  # 重点查漏 史诗(3) / 传奇(4+)
        loc = zh_items.get(iid, {})
        name_zh = loc.get("name") or it.get("name") or iid
        dedup_key = (name_zh, rarity_num)
        if dedup_key in seen_bp_names:
            continue
        seen_bp_names.add(dedup_key)
        rarity = "legendary" if rarity_num >= 4 else "epic"
        slot = "accessory" if "Accessory" in iid else ("armor" if "Armor" in iid else ("helm" if "Head" in iid or "Helm" in iid else "weapon"))
        schematics_list.append({
            "itemId": iid,
            "nameZh": name_zh,
            "nameEn": it.get("name") or iid,
            "rarity": rarity,
            "slotType": slot,
            "isNewEndgame": any(k in iid for k in ("Whale", "WorldTree", "Laser", "Plasma", "Terra")),
            "dropSourceZh": loc.get("description") or "高阶宝箱 / Alpha 头目 / 油田与世界树掉落",
            "iconPath": copy_icon_rel(it.get("icon", "")),
        })

    # 6. 核心据点设施（从 world.json structures 提炼并标注工作适应性需求）
    facilities_list = []
    seen_fac = set()
    for st in world.get("structures", []):
        fid = st.get("asset", "")
        if not fid or fid in seen_fac or fid == "---":
            continue
        type_b = str(st.get("type_b", ""))
        req_work = None
        min_lv = 1
        slots = 1
        cat = "production"

        if "BreedFarm" in fid:
            cat = "breeding"
            slots = 2
        elif "Prod_Furnace" in type_b or "Furnace" in fid:
            req_work = "EmitFlame"
            min_lv = 3 if "3" in fid else 2
            cat = "production"
        elif "Oil" in fid:
            req_work = "OilExtraction"
            min_lv = 3
            cat = "mining"
        elif "Prod_Resource" in type_b or "Pit" in fid or "Mining" in fid:
            req_work = "Mining"
            min_lv = 2 if ("_2" in fid or "Copper" in fid or "SkyIsland" in fid) else 1
            slots = 3
            cat = "mining"
        elif "GeneratePower" in type_b or "Generator" in fid:
            req_work = "GenerateElectricity"
            min_lv = 3 if "Large" in fid else 2
            cat = "power"
        elif "IceCrusher" in fid or "Cooler" in fid or "Refrigerator" in fid:
            req_work = "Cool"
            min_lv = 2
            cat = "cooling"
        elif "Crusher" in fid or "FlourMill" in fid:
            req_work = "Watering"
            min_lv = 2
            cat = "production"
        elif "Factory" in fid or "WorkBench" in fid:
            req_work = "Handcraft"
            min_lv = 3 if ("03" in fid or "Hard" in fid) else 2
            slots = 2
            cat = "production"
        elif "Prod_Farm" in type_b or "Farm_" in fid:
            req_work = "Seeding"
            min_lv = 2
            cat = "farming"
        else:
            continue

        seen_fac.add(fid)
        loc = zh_structs.get(fid, {})
        facilities_list.append({
            "id": fid,
            "nameZh": loc.get("name") or st.get("name") or fid,
            "nameEn": st.get("name") or fid,
            "category": cat,
            "unlockLevel": 20,
            "requiredWork": req_work,
            "minWorkLevel": min_lv,
            "slots": slots,
        })

    # 7. 174 个真实传送点（含 1.0/1.1 世界树）+ 示例翠叶鼠点位占位（待 .umap 提取补充全量 400+）
    markers_list = []
    for guid, info in ftp.items():
        wx = float(info.get("x", 0))
        wy = float(info.get("y", 0))
        px, py = ue_to_pixel(wx, wy, MAP_SIZE)
        gx, gy = ue_to_game_coords(wx, wy)
        markers_list.append({
            "guid": guid,
            "type": "fast_travel",
            "nameZh": info.get("localized_name") or info.get("id") or guid,
            "nameEn": info.get("localized_name") or info.get("id") or guid,
            "regionZh": "世界树" if "WorldTree" in str(info.get("id", "")) else "帕洛斯群岛",
            "regionEn": "World Tree" if "WorldTree" in str(info.get("id", "")) else "Palpagos Islands",
            "pixelX": max(0, min(MAP_SIZE, px)),
            "pixelY": max(0, min(MAP_SIZE, py)),
            "gameX": gx,
            "gameY": gy,
        })

    # 8. 1.1 高塔首领招募 & 世界树任务链（对照 questdata.json 实机 ID）
    quest_chains = [
        {
            "id": "Sub_TowerBossAwaken_GrassBoss",
            "category": "tower_recruit",
            "titleZh": "佐伊与暴电熊（高塔首领招募与觉醒）",
            "titleEn": "Zoe & Grizzbolt Recruitment",
            "prereqBossId": "GrassBoss",
            "rewardSummaryZh": "收编佐伊入队 + 解锁老式化妆台对应服装",
            "steps": [
                {"stepId": "defeat_tower", "labelZh": "击败高塔首领佐伊", "hintZh": "回流旧档若已通关可直接激活"},
                {"stepId": "Sub_TowerBossAwaken_GrassBoss", "labelZh": "完成佐伊觉醒委托", "hintZh": "Quest ID: Sub_TowerBossAwaken_GrassBoss"},
                {"stepId": "Sub_TowerBossRejoin_Awaken_GrassBoss", "labelZh": "完成佐伊再加入仪式", "hintZh": "Quest ID: Sub_TowerBossRejoin_Awaken_GrassBoss"},
            ],
        },
        {
            "id": "Sub_TowerBossAwaken_Lily",
            "category": "tower_recruit",
            "titleZh": "莉莉与百合女王（高塔首领招募）",
            "titleEn": "Lily & Lyleen Recruitment",
            "prereqBossId": "Lily",
            "rewardSummaryZh": "收编莉莉入队 + 解锁对应服装",
            "steps": [
                {"stepId": "defeat_tower", "labelZh": "击败高塔首领莉莉", "hintZh": "前置高塔记录"},
                {"stepId": "Sub_TowerBossAwaken_Lily", "labelZh": "完成莉莉觉醒委托", "hintZh": "Quest ID: Sub_TowerBossAwaken_Lily"},
            ],
        },
        {
            "id": "Sub_TowerBossAwaken_ElectricBoss",
            "category": "tower_recruit",
            "titleZh": "阿克塞尔与波鲁杰克斯（高塔首领招募）",
            "titleEn": "Axel & Orserk Recruitment",
            "prereqBossId": "ElectricBoss",
            "rewardSummaryZh": "收编阿克塞尔入队 + 解锁对应服装",
            "steps": [
                {"stepId": "defeat_tower", "labelZh": "击败高塔首领阿克塞尔", "hintZh": "前置高塔记录"},
                {"stepId": "Sub_TowerBossAwaken_ElectricBoss", "labelZh": "完成阿克塞尔觉醒委托", "hintZh": "Quest ID: Sub_TowerBossAwaken_ElectricBoss"},
            ],
        },
        {
            "id": "Sub_TowerBossAwaken_DesertBoss",
            "category": "tower_recruit",
            "titleZh": "马库斯与荷鲁斯（高塔首领招募）",
            "titleEn": "Marcus & Faleris Recruitment",
            "prereqBossId": "DesertBoss",
            "rewardSummaryZh": "收编马库斯入队 + 解锁对应服装",
            "steps": [
                {"stepId": "defeat_tower", "labelZh": "击败高塔首领马库斯", "hintZh": "前置高塔记录"},
                {"stepId": "Sub_TowerBossAwaken_DesertBoss", "labelZh": "完成马库斯觉醒委托", "hintZh": "Quest ID: Sub_TowerBossAwaken_DesertBoss"},
            ],
        },
        {
            "id": "Sub_TowerBossAwaken_SnowBoss",
            "category": "tower_recruit",
            "titleZh": "维克多与异构格里芬（高塔首领招募）",
            "titleEn": "Victor & Shadowbeak Recruitment",
            "prereqBossId": "SnowBoss",
            "rewardSummaryZh": "收编维克多入队 + 解锁对应服装",
            "steps": [
                {"stepId": "defeat_tower", "labelZh": "击败高塔首领维克多", "hintZh": "前置高塔记录"},
                {"stepId": "Sub_TowerBossAwaken_SnowBoss", "labelZh": "完成维克多觉醒委托", "hintZh": "Quest ID: Sub_TowerBossAwaken_SnowBoss"},
            ],
        },
        {
            "id": "Sub_TowerBossAwaken_SakurajimaBoss",
            "category": "tower_recruit",
            "titleZh": "纱夜与辉月伊（樱岛高塔首领招募）",
            "titleEn": "Saya & Selyne Recruitment",
            "prereqBossId": "SakurajimaBoss",
            "rewardSummaryZh": "收编纱夜入队 + 解锁对应服装",
            "steps": [
                {"stepId": "defeat_tower", "labelZh": "击败樱岛高塔首领纱夜", "hintZh": "前置高塔记录"},
                {"stepId": "Sub_TowerBossAwaken_SakurajimaBoss", "labelZh": "完成纱夜觉醒委托", "hintZh": "Quest ID: Sub_TowerBossAwaken_SakurajimaBoss"},
            ],
        },
        {
            "id": "Sub_TowerBossAwaken_VikingBoss",
            "category": "tower_recruit",
            "titleZh": "比约恩与天坠高塔首领招募",
            "titleEn": "Bjorn Recruitment",
            "prereqBossId": "VikingBoss",
            "rewardSummaryZh": "收编比约恩入队 + 解锁对应服装",
            "steps": [
                {"stepId": "defeat_tower", "labelZh": "击败天坠之地高塔首领比约恩", "hintZh": "前置高塔记录"},
                {"stepId": "Sub_TowerBossAwaken_VikingBoss", "labelZh": "完成比约恩觉醒委托", "hintZh": "Quest ID: Sub_TowerBossAwaken_VikingBoss"},
            ],
        },
        {
            "id": "Sub_TowerBossAwaken_SorajimaBoss",
            "category": "tower_recruit",
            "titleZh": "空岛/终局高塔首领招募（1.0/1.1）",
            "titleEn": "Sorajima Tower Boss Recruitment",
            "prereqBossId": "SorajimaBoss",
            "rewardSummaryZh": "收编高塔首领入队 + 解锁对应服装",
            "steps": [
                {"stepId": "defeat_tower", "labelZh": "击败空岛高塔首领", "hintZh": "前置高塔记录"},
                {"stepId": "Sub_TowerBossAwaken_SorajimaBoss", "labelZh": "完成觉醒委托", "hintZh": "Quest ID: Sub_TowerBossAwaken_SorajimaBoss"},
            ],
        },
        {
            "id": "WorldTree_Main_LostMemory",
            "category": "world_tree_memory",
            "titleZh": "世界树「遗失的记忆」& 终局龙主线",
            "titleEn": "World Tree & Lost Memories",
            "rewardSummaryZh": "解锁世界树剧情、终局奖励与初始海滩隐藏后续",
            "steps": [
                {"stepId": "Main_ReachWorldTree", "labelZh": "抵达世界树区域", "hintZh": "Main_ReachWorldTree"},
                {"stepId": "Main_DefeatWorldTreeMiddleBoss", "labelZh": "击败世界树中层守护者", "hintZh": "Main_DefeatWorldTreeMiddleBoss"},
                {"stepId": "Main_DefeatWorldTreeDragon", "labelZh": "击败世界树巨龙", "hintZh": "Main_DefeatWorldTreeDragon"},
                {"stepId": "Sub_BossRejoin_WorldTreeDragon", "labelZh": "完成终局重逢/隐藏线收束", "hintZh": "Sub_BossRejoin_WorldTreeDragon"},
            ],
        },
    ]

    bundle = {
        "gameVersion": "1.1.0",
        "dataSchemaVersion": 2,
        "species": species_list,
        "uniqueCombos": unique_combos,
        "passives": passives_list,
        "facilities": facilities_list,
        "condensation": [
            {"star": 1, "stepRequired": 4, "cumulativeRequired": 4, "workSuitabilityBonusAtMax": False},
            {"star": 2, "stepRequired": 16, "cumulativeRequired": 20, "workSuitabilityBonusAtMax": False},
            {"star": 3, "stepRequired": 32, "cumulativeRequired": 52, "workSuitabilityBonusAtMax": False},
            {"star": 4, "stepRequired": 64, "cumulativeRequired": 116, "workSuitabilityBonusAtMax": True},
        ],
        "questChains": quest_chains,
        "schematics": schematics_list,
        "supremeBosses": [
            {
                "id": "Supreme_KingWhale",
                "nameZh": "【霸】深海巨兽 · 奥沧鲸",
                "nameEn": "Supreme Panthalus",
                "recommendedLevel": 80,
                "bossElements": ["Water", "Dragon"],
                "counterElements": ["Electricity", "Ice"],
                "minAwakeningTier": 2,
                "minCondensationStar": 3,
                "keyMechanicsTipZh": "高血量范围跃击，建议准备 Lv.75~80 高觉醒/高浓缩电或冰系主力。",
            },
            {
                "id": "Supreme_WorldTreeDragon",
                "nameZh": "【霸】世界树巨龙",
                "nameEn": "Supreme WorldTree Dragon",
                "recommendedLevel": 80,
                "bossElements": ["Dragon", "Leaf"],
                "counterElements": ["Ice", "Fire"],
                "minAwakeningTier": 3,
                "minCondensationStar": 4,
                "keyMechanicsTipZh": "高频光束扫射，极度依赖 4 星浓缩 + 觉醒减伤与高防御 IV。",
            },
        ],
        "worldMap": {
            "width": MAP_SIZE,
            "height": MAP_SIZE,
            "imagePath": "./data/game/world_map.webp",
            "calibrationVersion": "dt-worldmap-ui-v1",
        },
        "markers": markers_list,
    }

    out_json = os.path.join(OUT_DIR, "game_data.json")
    with open(out_json, "w", encoding="utf-8", newline="\n") as f:
        json.dump(bundle, f, ensure_ascii=False, separators=(",", ":"))

    print(
        f"Built game_data.json ({os.path.getsize(out_json):,} bytes): "
        f"{len(species_list)} species, {len(unique_combos)} uniqueCombos, "
        f"{len(passives_list)} passives, {len(schematics_list)} schematics, "
        f"{len(markers_list)} fast_travel markers, {len(quest_chains)} questChains"
    )


if __name__ == "__main__":
    main()
