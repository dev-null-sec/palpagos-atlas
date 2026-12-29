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


def is_world_tree_coords(world_x: float, world_y: float, hint: str = "") -> bool:
    # 「FootOfWorldTree（世界树下）」位于帕洛斯主岛西北角，严禁误归为世界树子图层
    if "FootOfWorldTree" in hint:
        return False
    if 347000.0 <= world_x <= 690000.0 and -819000.0 <= world_y <= -476000.0:
        return True
    return "WorldTree_" in hint or "SkillFruits_WorldTree" in hint


def ue_to_pixel(world_x: float, world_y: float, map_size: int = MAP_SIZE, world_tree: bool = False):
    if world_tree:
        # 官方 DT_WorldMapUIData Tree 图层精确边界
        u = (world_y - (-818197.0)) / ( -476400.0 - (-818197.0) )
        v = (689148.5 - world_x) / (689148.5 - 347351.5)
    else:
        # 官方 DT_WorldMapUIData MainMap 精确边界
        u = (world_y - (-724400.0)) / 1448800.0
        v = (349400.0 - world_x) / 1448800.0
    return round(max(0.0, min(float(map_size), u * map_size)), 1), round(max(0.0, min(float(map_size), v * map_size)), 1)


def ue_to_game_coords(world_x: float, world_y: float):
    # Palworld UI 右下角实机坐标公式（已用 Small Settlement (74, -485) / 疾旋鼬 (173, -418) 实测校准）
    gx = round((world_y - 157664.0) / 459.0)
    gy = round((world_x + 123888.0) / 459.0)
    return gx, gy


def infer_region(world_x: float, world_y: float, is_wt: bool):
    if is_wt:
        return "世界树", "World Tree"
    # 以下边界已与 T_WorldMap 2048px 实机像素坐标及传送点/头目群组逐一校准
    if world_x < -513000 and world_y < -257000:
        return "天坠之地", "Feybreak Island"
    if -490000 <= world_x <= -202000 and -257000 <= world_y <= 15000:
        return "黑曜火山", "Mount Obsidian"
    if -118000 <= world_x <= 60000 and -201000 <= world_y <= 15000:
        return "樱岛", "Sakurajima"
    if -19000 <= world_x <= 280000 and -35000 <= world_y <= 262000:
        return "白银灵峰", "Astral Mountains"
    if -132000 <= world_x <= 230000 and world_y > 262000:
        return "干燥沙漠", "Dessicated Dunes"
    if -868000 <= world_x <= -697000 and -145000 <= world_y <= 82000:
        return "天屿浮岛", "Sky Islands"
    return "帕洛斯群岛", "Palpagos Islands"


def load_json(name: str):
    with open(os.path.join(GD_DIR, name), "r", encoding="utf-8") as f:
        return json.load(f)


STATION_ZH_MAP = {
    "Factory Hard 01": "流水线工厂",
    "Factory Hard 02": "流水线工厂 II",
    "Factory Hard 03": "高级流水线工厂",
    "WeaponFactory Dirty 01": "武器制作台",
    "WeaponFactory Dirty 02": "武器流水线工厂",
    "WeaponFactory Dirty 03": "武器流水线工厂 II",
    "WeaponFactory Dirty 04": "高阶武器流水线",
    "古代文明工作台": "古代文明工作台",
    "原始的作业台": "原始作业台",
}


def format_schematic_source(raw_desc: str, rarity: str, slot: str, is_endgame: bool) -> str:
    station = ""
    m = re.search(r"可在「([^」|]+)", raw_desc or "")
    if m:
        raw_st = m.group(1).strip()
        for k, v in STATION_ZH_MAP.items():
            if k in raw_st:
                station = v
                break
        if not station and not any(ch.isascii() and ch.isalpha() for ch in raw_st):
            station = raw_st
    if is_endgame:
        drop_hint = "世界树宝箱 / 1.0~1.1 终局头目与外海油田"
    elif rarity == "legendary" and slot == "weapon":
        drop_hint = "外海油田大宝箱 / 雪山与天坠 Alpha 头目"
    elif rarity == "legendary":
        drop_hint = "樱岛·天坠·世界树高阶宝箱 / Alpha 头目"
    elif slot == "accessory":
        drop_hint = "高阶地下城宝箱 / 野生洞窟与竞技场兑换"
    else:
        drop_hint = "野生高阶宝箱 / 地下城与悬赏头目"
    return f"制作：{station} · 掉落：{drop_hint}" if station else f"掉落：{drop_hint}"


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

    # 1. 导出缩放后的实机地图底图（2048x2048 快速首屏底图 + 8192x8192 原图切分 4x4 超清瓦片）
    tiles_root = os.path.join(OUT_DIR, "tiles")
    for src_name, dst_name, tile_sub in [
        ("T_WorldMap.webp", "world_map.webp", "world"),
        ("T_TreeMap.webp", "tree_map.webp", "tree"),
    ]:
        src_p = os.path.join(MAPS_DIR, src_name)
        dst_p = os.path.join(OUT_DIR, dst_name)
        if os.path.exists(src_p):
            with Image.open(src_p) as im:
                resized = im.resize((MAP_SIZE, MAP_SIZE), Image.Resampling.LANCZOS)
                resized.save(dst_p, "WEBP", quality=84)
                tile_dir = os.path.join(tiles_root, tile_sub)
                os.makedirs(tile_dir, exist_ok=True)
                tw, th = im.size[0] // 4, im.size[1] // 4
                for r in range(4):
                    for c in range(4):
                        im.crop((c * tw, r * th, (c + 1) * tw, (r + 1) * th)).save(
                            os.path.join(tile_dir, f"{c}_{r}.webp"), "WEBP", quality=86
                        )
            print(f"Exported {dst_name} ({os.path.getsize(dst_p):,} bytes) + 16 HD tiles")

    chars = load_json("characters.json")
    bd = load_json("breedingdata.json")
    skills = load_json("skills.json")
    items = load_json("items.json")
    world = load_json("world.json")
    ftp = load_json("fast_travel_points.json")
    learnset_raw = load_json("pals_learnset.json").get("learnset", {})
    zh = load_json(os.path.join("i18n", "zh_CN.json"))

    zh_chars = zh.get("characters", {})
    zh_passives = zh.get("passives", {})
    zh_skills = zh.get("skills", {})
    zh_items = zh.get("items", {})
    zh_structs = zh.get("structures", {})

    # 2a. 技能果实可获取 WazaID 集合 & 主动技能图鉴
    fruit_waza_ids = set()
    for it in items.get("items", []):
        if str(it.get("asset", "")).startswith("SkillCard_"):
            wid = str(it.get("waza_id", "")).replace("EPalWazaID::", "")
            if wid and wid != "None":
                fruit_waza_ids.add(wid)

    active_skills_list = []
    seen_sk = set()
    for sk in skills.get("skills", []):
        sid = sk.get("asset", "")
        if not sid or sid in seen_sk or sid == "None":
            continue
        loc = zh_skills.get(sid)
        if not loc or not loc.get("name"):
            continue
        seen_sk.add(sid)
        active_skills_list.append({
            "id": sid,
            "nameZh": loc.get("name") or sk.get("name") or sid,
            "nameEn": sk.get("name") or sid,
            "element": sk.get("element") or "Normal",
            "power": int(sk.get("display_power") or sk.get("power") or 0),
            "cooldown": float(sk.get("cooldown") or 0),
            "descZh": (loc.get("description") or sk.get("description") or "").replace("\r\n", " ").strip(),
            "descEn": (sk.get("description") or "").replace("\r\n", " ").strip(),
            "isUnique": sid.startswith("Unique_"),
            "hasSkillFruit": sid in fruit_waza_ids,
        })

    # 2b. 科技解锁等级反查表（配方 ID -> 科技等级）
    tech_by_recipe = {}
    for t in world.get("technology", []):
        lv_cap = int(t.get("level_cap", 0) or 0)
        if lv_cap <= 0:
            continue
        for rec in t.get("unlock_item_recipes", []):
            tech_by_recipe[rec] = min(tech_by_recipe.get(rec, lv_cap), lv_cap)
        for bo in t.get("unlock_build_objects", []):
            tech_by_recipe[bo] = min(tech_by_recipe.get(bo, lv_cap), lv_cap)

    pal_info = bd.get("pal_info", {})
    pal_info_lower = {k.lower(): v for k, v in pal_info.items()}
    # 从 breedingdata 常规配种反查表推导官方同 Rank 平局优先级（优先保留常规可出生顺序）
    pal_info_order = {k.lower(): idx for idx, k in enumerate(pal_info.keys(), start=1)}

    # 2. 规范化帕鲁物种（过滤掉 BOSS_/GYM_/NPC_/SUMMON_/*_Quest_*/*_Tower 等内部条目，保留正式图鉴与可区分亚种）
    VARIANT_NAME_OVERRIDES = {
        "ChickenPal_Gold": ("皮皮鸡（黄金变体）", "Chikipi (Gold)"),
        "PlantSlime_Flower": ("叶泥泥（花朵变体）", "Gumoss (Flower)"),
    }
    KNOWN_MALE_PROB = {
        "cowpal": 20,
        "lilyqueen": 10,
        "lilyqueen_dark": 10,
        "nightlady": 10,
        "nightlady_dark": 10,
        "kingalpaca": 90,
        "kingalpaca_ice": 90,
        "flowerdoll": 20,
        "fairy": 20,
        "blueberryfairy": 20,
        "siren": 20,
        "moonqueen": 10,
        "darkmutant": 50,
    }
    species_list = []
    seen_ids = set()
    for idx, p in enumerate(chars.get("pals", []), start=1):
        pid = p.get("asset", "")
        if not pid or pid in seen_ids:
            continue
        if (
            pid.startswith(("BOSS_", "GYM_", "RAID_", "Predator_", "Quest_", "SUMMON_"))
            or pid.endswith(("_Tower", "_MAX"))
            or any(suf in pid for suf in ("_Oilrig", "_Arena", "_Summon", "_NPC", "_Test", "_Quest_"))
        ):
            continue
        seen_ids.add(pid)
        stats = p.get("stats", {})
        zukan = stats.get("zukan_index", 999)
        if zukan is None or zukan <= 0:
            continue

        base_stem = pid.split("_")[0]
        loc_zh = zh_chars.get(pid) or zh_chars.get(base_stem) or {}
        binfo = pal_info.get(pid) or pal_info_lower.get(pid.lower()) or {}
        elems = [el for el in (stats.get("element_type1"), stats.get("element_type2")) if el and el != "None"]
        work_raw = p.get("work_suitabilities", {})
        work_clean = {k: int(v) for k, v in work_raw.items() if isinstance(v, (int, float)) and v > 0}
        pal_learn = []
        for entry in learnset_raw.get(pid, []):
            if entry.get("source") == "levelup":
                wid = str(entry.get("WazaID", "")).replace("EPalWazaID::", "")
                if wid and wid != "None":
                    pal_learn.append({"skillId": wid, "level": int(entry.get("level", 1) or 1)})

        ov_zh, ov_en = VARIANT_NAME_OVERRIDES.get(pid, (None, None))
        # 特殊外观变体若无独立配种值，回退基种配种值但禁止常规公式产出
        base_binfo = pal_info_lower.get(base_stem.lower(), {})
        has_own_binfo = bool(binfo)
        combi_rank = int(binfo.get("combi_rank", base_binfo.get("combi_rank", 9999)))
        allow_regular = (not bool(binfo.get("ignore_combi", False))) if has_own_binfo else False

        desc_zh_raw = loc_zh.get("description") or (zh_chars.get(base_stem, {}).get("description") if pid in VARIANT_NAME_OVERRIDES else "") or p.get("description") or ""
        partner_zh_raw = loc_zh.get("partner_skill") or (zh_chars.get(base_stem, {}).get("partner_skill") if pid in VARIANT_NAME_OVERRIDES else "") or p.get("partner_skill") or ""

        species_list.append({
            "id": pid,
            "zukanIndex": str(zukan),
            "indexOrder": pal_info_order.get(pid.lower(), idx),
            "nameZh": ov_zh or loc_zh.get("name") or p.get("name") or pid,
            "nameEn": ov_en or p.get("name") or pid,
            "elements": elems,
            "combiRank": combi_rank,
            "allowRegularBreeding": allow_regular,
            "maleProbability": KNOWN_MALE_PROB.get(pid.lower(), 50),
            "isNocturnal": "Dark" in elems,
            "foodAmount": int(stats["food_amount"]) if stats.get("food_amount") is not None else 3,
            "workSuitability": work_clean,
            "canAwaken": True,
            "unlockTechLevel": min(80, max(1, int(stats.get("rarity", 1) or 1) * 4)),
            "iconPath": copy_icon_rel(p.get("icon", "")),
            "partnerSkillNameZh": partner_zh_raw,
            "partnerSkillDescZh": desc_zh_raw,
            "partnerSkillNameEn": p.get("partner_skill") or "",
            "partnerSkillDescEn": p.get("description") or "",
            "rarity": int(stats.get("rarity", 1) or 1),
            "baseHp": int(stats.get("hp", 0) or 0),
            "baseAttack": int(stats.get("shot_attack") if stats.get("shot_attack") is not None else (stats.get("melee_attack", 0) or 0)),
            "baseDefense": int(stats.get("defense", 0) or 0),
            "learnset": pal_learn,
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

    # 4. 被动词条（严格按官方 EPalPassiveCategory::SortDisplayable 过滤，彻底剔除饰品/护甲/测试废案词条）
    passives_list = []
    seen_p = set()
    for s in skills.get("passives", []):
        sid = s.get("asset", "")
        if (
            not sid
            or sid in seen_p
            or s.get("category") != "EPalPassiveCategory::SortDisplayable"
            or "PartnerSkill" in sid
        ):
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

        eff_types = [str(s.get(f"efftype{i}", "")) for i in range(1, 5)]
        eff_vals = [float(s.get(f"effect{i}", 0) or 0) for i in range(1, 5)]
        is_trainer_only = sid.startswith("Trainer") or sid.startswith("Player")
        effects = {}
        tags = []
        for et, ev in zip(eff_types, eff_vals):
            if "CraftSpeed" in et and not is_trainer_only:
                effects["workSpeedPct"] = effects.get("workSpeedPct", 0) + ev
                if "work_speed" not in tags:
                    tags.append("work_speed")
            if "MoveSpeed" in et and not is_trainer_only:
                effects["moveSpeedPct"] = effects.get("moveSpeedPct", 0) + ev
                if "move_speed" not in tags:
                    tags.append("move_speed")
            if ("ShotAttack" in et or "MeleeAttack" in et) and not is_trainer_only:
                if "attackPct" not in effects:
                    effects["attackPct"] = ev
                if "attack" not in tags:
                    tags.append("attack")
            if "Defense" in et and not is_trainer_only:
                effects["defensePct"] = effects.get("defensePct", 0) + ev
                if "defense" not in tags:
                    tags.append("defense")
            if "Sanity" in et:
                # 负值表示减缓 SAN 下降（正向收益），正值表示加快 SAN 消耗（负面）
                reduce_val = -ev
                effects["sanDropReducePct"] = reduce_val
                if reduce_val > 0 and "san_save" not in tags:
                    tags.append("san_save")
            if "FullStomach" in et or "Stomach" in et:
                reduce_val = -ev
                effects["hungerReducePct"] = reduce_val
                if reduce_val > 0 and "hunger_save" not in tags:
                    tags.append("hunger_save")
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

    # 5. 传奇 / 史诗设计图清单（items.json 中的 Blueprint 筛选，剔除 _fix / Test 重复，并匹配本体装备图标）
    items_by_id = {it.get("asset", ""): it for it in items.get("items", []) if it.get("asset")}

    def resolve_schematic_base(blueprint_id: str):
        raw = blueprint_id[len("Blueprint_"):] if blueprint_id.startswith("Blueprint_") else blueprint_id
        cands = [
            raw,
            re.sub(r"_[0-9]+$", "", raw),
            re.sub(r"_Default[0-9]+$", "_Default", raw),
            re.sub(r"_[0-9]+$", "", raw) + "_Default",
            re.sub(r"_[0-9]+$", "_1", raw),
            re.sub(r"_1$", "", raw),
        ]
        for cand in cands:
            base_it = items_by_id.get(cand)
            if base_it:
                return cand, base_it
        return raw, None

    def resolve_schematic_icon(blueprint_id: str, fallback_icon: str) -> str:
        _, base_it = resolve_schematic_base(blueprint_id)
        if base_it and base_it.get("icon"):
            p = copy_icon_rel(base_it["icon"])
            if p:
                return p
        return copy_icon_rel(fallback_icon)

    SCHEMATIC_ZH_FIXES = {
        "Blueprint_Accessory_HCHP_1": "先遣队护身符设计图",
        "Blueprint_Furniture_PalEgg_WorldTreeDragon": "世界树龙蛋模型设计图",
    }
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
        name_zh = SCHEMATIC_ZH_FIXES.get(iid) or (loc.get("name") or it.get("name") or iid).replace("先遣队队", "先遣队")
        dedup_key = (name_zh, rarity_num)
        if dedup_key in seen_bp_names:
            continue
        seen_bp_names.add(dedup_key)
        rarity = "legendary" if rarity_num >= 4 else "epic"
        slot = "accessory" if "Accessory" in iid else ("armor" if "Armor" in iid else ("helm" if "Head" in iid or "Helm" in iid else "weapon"))
        is_endgame = any(k in iid for k in ("Whale", "WorldTree", "Laser", "Plasma", "Terra"))
        base_id, base_it = resolve_schematic_base(iid)
        raw_stem = re.sub(r"_[0-9]+$", "", base_id)
        tech_lv = (
            tech_by_recipe.get(base_id)
            or tech_by_recipe.get(raw_stem)
            or tech_by_recipe.get(raw_stem + "_Default1")
            or (65 if is_endgame else (48 if rarity == "legendary" else 32))
        )
        schematics_list.append({
            "itemId": iid,
            "nameZh": name_zh,
            "nameEn": it.get("name") or iid,
            "rarity": rarity,
            "slotType": slot,
            "isNewEndgame": is_endgame,
            "dropSourceZh": format_schematic_source(loc.get("description", ""), rarity, slot, is_endgame),
            "iconPath": resolve_schematic_icon(iid, it.get("icon", "")),
            "unlockTechLevel": int(tech_lv),
            "physicalAtk": int((base_it or it).get("physical_atk") or 0),
            "physicalDef": int((base_it or it).get("physical_def") or 0),
            "hpValue": int((base_it or it).get("hp_value") or 0),
            "durability": int((base_it or it).get("durability") or 0),
        })

    # 6. 核心据点设施（对齐真实 Palworld 机制：原油泵依赖发电、补全农田/牧场/厨房/制药并修复伐木分类）
    facilities_list = []
    seen_fac = set()
    for st in world.get("structures", []):
        fid = st.get("asset", "")
        if not fid or fid in seen_fac or fid == "---" or fid.startswith("EnemyCamp_"):
            continue
        type_b = str(st.get("type_b", ""))
        req_work = None
        min_lv = 1
        slots = 1
        cat = "production"

        if "BreedFarm" in fid or "Hatching" in fid:
            cat = "breeding"
            slots = 2 if "BreedFarm" in fid else 1
        elif "MonsterFarm" in fid:
            req_work = "MonsterFarm"
            min_lv = 1
            slots = 4
            cat = "farming"
        elif "OilPump" in fid:
            # 游戏内全图鉴没有直接采油的帕鲁，原油提炼机靠发电机供电运转
            req_work = "GenerateElectricity"
            min_lv = 3
            slots = 1
            cat = "mining"
        elif "Deforest" in fid or "Stump" in fid:
            req_work = "Deforest"
            min_lv = 2 if ("2" in fid or "3" in fid) else 1
            slots = 3
            cat = "mining"
        elif "Prod_Furnace" in type_b or "Furnace" in fid or "Cooking" in fid or "Kitchen" in fid or "CampFire" in fid:
            req_work = "EmitFlame"
            min_lv = 3 if ("3" in fid or "4" in fid or "Electric" in fid) else (2 if "Huge" in fid or "2" in fid else 1)
            cat = "production"
        elif "MedicineBox" in fid or "EnergyStorage" in fid:
            req_work = None
            min_lv = 2 if "EnergyStorage" in fid else 1
            cat = "power" if "EnergyStorage" in fid else "production"
        elif "FishingPond" in fid:
            req_work = "Handcraft"
            min_lv = 1
            slots = 3
            cat = "production"
        elif "Medicine" in fid or "Cauldron" in fid:
            req_work = "ProductMedicine"
            min_lv = 2 if ("02" in fid or "03" in fid) else 1
            cat = "production"
        elif "Prod_Resource" in type_b or "Pit" in fid or "Mining" in fid:
            req_work = "Mining"
            min_lv = 2 if ("_2" in fid or "Copper" in fid or "SkyIsland" in fid or "Crystal" in fid or "Coal" in fid or "Quartz" in fid or "Sulfur" in fid) else 1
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
        elif "SphereFactory" in fid or "Factory" in fid or "WorkBench" in fid or "RepairBench" in fid or "CompositeDesk" in fid:
            req_work = "Handcraft"
            min_lv = 3 if ("03" in fid or "04" in fid or "Hard" in fid) else 2
            slots = 2
            cat = "production"
        elif "FarmBlock" in fid or "Prod_Farm" in type_b or "Farm_" in fid:
            req_work = "Seeding"
            min_lv = 1
            slots = 2
            cat = "farming"
        elif fid in ("Lab", "Expedition", "Altar", "PalBoxV2", "GlobalPalStorage"):
            cat = "infra"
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

    # 7. 全量真实世界标点（174 传送点 + 155 翠叶鼠 + 47 技能树 + 87 野外头目 + 49 手记 + 传奇图纸重点点位）
    l10n_zh_path = os.path.join(os.path.dirname(__file__), "l10n_zh.json")
    l10n_zh = json.load(open(l10n_zh_path, "r", encoding="utf-8")) if os.path.isfile(l10n_zh_path) else {}
    ft_zh_map = l10n_zh.get("fastTravel", {})
    note_zh_map = l10n_zh.get("notes", {})

    markers_list = []
    for guid, info in ftp.items():
        fid = str(info.get("id", ""))
        wx = float(info.get("x", 0))
        wy = float(info.get("y", 0))
        wt = is_world_tree_coords(wx, wy, fid)
        px, py = ue_to_pixel(wx, wy, MAP_SIZE, wt)
        gx, gy = ue_to_game_coords(wx, wy)
        reg_zh, reg_en = infer_region(wx, wy, wt)
        en_name = info.get("localized_name") or fid or guid
        zh_name = ft_zh_map.get(fid) or en_name
        markers_list.append({
            "guid": guid,
            "type": "fast_travel",
            "nameZh": zh_name,
            "nameEn": en_name,
            "regionZh": reg_zh,
            "regionEn": reg_en,
            "pixelX": px,
            "pixelY": py,
            "gameX": gx,
            "gameY": gy,
        })

    pak_markers_path = os.path.join(os.path.dirname(__file__), "pak_markers.json")
    if os.path.isfile(pak_markers_path):
        with open(pak_markers_path, "r", encoding="utf-8") as mf:
            pak_m = json.load(mf)

        species_id_lookup = {s["id"].lower(): s["id"] for s in species_list}
        species_zh_lookup = {s["id"].lower(): s["nameZh"] for s in species_list}
        species_en_lookup = {s["id"].lower(): s["nameEn"] for s in species_list}
        species_icon_lookup = {s["id"].lower(): s["iconPath"] for s in species_list}

        # 7a. 155 座经典翠叶鼠雕像（BP_LevelObject_Relic_C，GUID 已实测对齐 Player 存档 RelicObtainForInstanceFlag）
        effigy_idx = 0
        for rel in pak_m.get("relics", []):
            if rel.get("className") != "BP_LevelObject_Relic_C":
                continue
            effigy_idx += 1
            wx, wy = float(rel["x"]), float(rel["y"])
            wt = is_world_tree_coords(wx, wy)
            px, py = ue_to_pixel(wx, wy, MAP_SIZE, wt)
            gx, gy = ue_to_game_coords(wx, wy)
            reg_zh, reg_en = infer_region(wx, wy, wt)
            markers_list.append({
                "guid": rel["guid"],
                "type": "lifmunk_effigy",
                "nameZh": f"{reg_zh} · 翠叶鼠 #{effigy_idx:03d}",
                "nameEn": f"{reg_en} Lifmunk Effigy #{effigy_idx:03d}",
                "regionZh": reg_zh,
                "regionEn": reg_en,
                "pixelX": px,
                "pixelY": py,
                "gameX": gx,
                "gameY": gy,
            })

        # 7b. 47 棵技能果实树刷新点
        sf_biome_zh = {
            "Grass": "草原",
            "Volcano": "火山",
            "Desert": "沙漠",
            "Snow": "雪山",
            "Sakura": "樱岛",
            "DarkIsland": "天坠",
            "SkyIsland": "空岛",
            "WorldTree": "世界树",
        }
        idx_sf = 0
        for sf in pak_m.get("skillFruitTrees", []):
            # 过滤地下城副本（MainGrid_L15_X0_Y0 等 z < -10000 或 z == 0 的副本内部树），仅保留大世界地表果实树
            sf_z = float(sf.get("z", 0))
            if sf_z < -10000.0 or abs(sf_z) < 1.0:
                continue
            idx_sf += 1
            wx, wy = float(sf["x"]), float(sf["y"])
            wt = is_world_tree_coords(wx, wy, sf.get("className", ""))
            px, py = ue_to_pixel(wx, wy, MAP_SIZE, wt)
            gx, gy = ue_to_game_coords(wx, wy)
            reg_zh, reg_en = infer_region(wx, wy, wt)
            m_b = re.search(r"SkillFruits_([A-Za-z]+)_C", sf.get("className", ""))
            b_key = m_b.group(1) if m_b else ""
            b_zh = sf_biome_zh.get(b_key, reg_zh)
            markers_list.append({
                "guid": sf["id"],
                "type": "skill_fruit_tree",
                "nameZh": f"{b_zh}技能果实树 #{idx_sf:02d}",
                "nameEn": f"{b_key or reg_en} Skill Fruit Tree #{idx_sf:02d}",
                "regionZh": reg_zh,
                "regionEn": reg_en,
                "pixelX": px,
                "pixelY": py,
                "gameX": gx,
                "gameY": gy,
            })

        # 7c. 实机野外头目（含世界树头目，附带帕鲁 speciesId 与实机头像）
        for fb in pak_m.get("fieldBosses", []):
            wx, wy = float(fb["x"]), float(fb["y"])
            wt = is_world_tree_coords(wx, wy, fb.get("spawnerId", ""))
            px, py = ue_to_pixel(wx, wy, MAP_SIZE, wt)
            gx, gy = ue_to_game_coords(wx, wy)
            reg_zh, reg_en = infer_region(wx, wy, wt)
            cid = fb["bossCharacterId"]
            base_id = re.sub(r"^BOSS_", "", cid, flags=re.IGNORECASE)
            zh_loc = zh_chars.get(cid) or zh_chars.get(base_id) or {}
            raw_zh = zh_loc.get("name") or species_zh_lookup.get(base_id.lower()) or base_id
            name_zh = re.sub(r"[（(]头目[）)]", "", raw_zh).strip()
            name_en = re.sub(r"\(Boss\)", "", species_en_lookup.get(base_id.lower()) or base_id, flags=re.IGNORECASE).strip()
            lv = fb.get("level")
            lv_zh = f"（{lv}级）" if lv else ""
            lv_en = f" Lv.{lv}" if lv else ""
            sp_id = species_id_lookup.get(base_id.lower())
            sp_icon = species_icon_lookup.get(base_id.lower(), "")
            markers_list.append({
                "guid": fb["spawnerId"],
                "type": "field_boss",
                "nameZh": f"{name_zh}{lv_zh}",
                "nameEn": f"{name_en}{lv_en} (Alpha)",
                "regionZh": reg_zh,
                "regionEn": reg_en,
                "pixelX": px,
                "pixelY": py,
                "gameX": gx,
                "gameY": gy,
                "recommendedLevel": lv,
                "speciesId": sp_id,
                "iconPath": sp_icon,
            })

        # 7d. 49 篇手记 / 备忘录（已对齐 Player sav NoteObtainForInstanceFlag 主键及官方简中篇名）
        for nt in pak_m.get("notes", []):
            wx, wy = float(nt["x"]), float(nt["y"])
            wt = is_world_tree_coords(wx, wy)
            px, py = ue_to_pixel(wx, wy, MAP_SIZE, wt)
            gx, gy = ue_to_game_coords(wx, wy)
            reg_zh, reg_en = infer_region(wx, wy, wt)
            nid = nt["guid"]
            zh_note_title = note_zh_map.get(nid) or f"{reg_zh}手记 · {nid}"
            markers_list.append({
                "guid": nid,
                "type": "note",
                "nameZh": zh_note_title,
                "nameEn": f"{reg_en} Journal · {nid}",
                "regionZh": reg_zh,
                "regionEn": reg_en,
                "pixelX": px,
                "pixelY": py,
                "gameX": gx,
                "gameY": gy,
            })

        # 7e. 传奇设计图重点刷取点（外海三座油田 + 三座禁猎区，均已按实机 Pak 与高清底图校对）
        oilrig_spots = [
            ("SCHEMATIC_OILRIG_30", "新手近海油田 · 30级宝箱", "Syndicate Oil Rig Lv.30", -258241.0, 236647.0, 30),
            ("SCHEMATIC_OILRIG_55", "雷恩外海油田 · 55级传奇大宝箱", "Oil Rig Lv.55 Big Chest", -318594.0, 430224.0, 55),
            ("SCHEMATIC_OILRIG_60", "天坠外海油田 · 60级传奇大宝箱", "Feybreak Oil Rig Lv.60 Big Chest", -793024.0, -632299.0, 60),
            ("SCHEMATIC_SANCTUARY_1", "第一禁猎区高阶宝箱", "Wildlife Sanctuary No.1", -434873.0, 183938.0, 25),
            ("SCHEMATIC_SANCTUARY_2", "第二禁猎区高阶宝箱", "Wildlife Sanctuary No.2", -175083.0, -149650.0, 40),
            ("SCHEMATIC_SANCTUARY_3", "第三禁猎区高阶宝箱", "Wildlife Sanctuary No.3", 166959.0, 461487.0, 45),
        ]
        for s_guid, s_zh, s_en, wx, wy, s_lv in oilrig_spots:
            px, py = ue_to_pixel(wx, wy, MAP_SIZE, False)
            gx, gy = ue_to_game_coords(wx, wy)
            reg_zh, reg_en = infer_region(wx, wy, False)
            markers_list.append({
                "guid": s_guid,
                "type": "schematic_drop",
                "nameZh": s_zh,
                "nameEn": s_en,
                "regionZh": reg_zh,
                "regionEn": reg_en,
                "pixelX": px,
                "pixelY": py,
                "gameX": gx,
                "gameY": gy,
                "recommendedLevel": s_lv,
            })

        # 7f. 8 座主线高塔首领标点（严格复用 1.1 实机高塔入口坐标，挂接搭档帕鲁头像与普通/高难等级）
        ft_by_guid = {m["guid"].upper(): m for m in markers_list if m.get("type") == "fast_travel" and m.get("guid")}
        tower_boss_specs = [
            ("TOWER_GrassBoss", "603ED0CD4CFB9AFDC9E11F805594CCE5", "雷恩盗猎集团的高塔 · 佐伊 & 暴电熊", "Rayne Syndicate Tower · Zoe & Grizzbolt", 10, "ElecPanda", "普通 Lv.10 / 高难 Lv.72 · 弱地"),
            ("TOWER_Lily", "A51FC0C147435750046C48B254793A8B", "帕鲁保护团体的高塔 · 莉莉 & 百合女王", "Free Pal Alliance Tower · Lily & Lyleen", 20, "LilyQueen", "普通 Lv.20 / 高难 Lv.74 · 弱火"),
            ("TOWER_ElectricBoss", "5970E8E648D2A83AFDFF7C9151D9BEF5", "永炎同心会的高塔 · 阿克塞尔 & 波鲁杰克斯", "Brothers of the Eternal Pyre Tower · Axel & Orserk", 30, "ThunderDragonMan", "普通 Lv.30 / 高难 Lv.76 · 弱冰/地"),
            ("TOWER_DesertBoss", "65B10BB14ABDA9C2109167B21901D195", "自卫队的高塔 · 马库斯 & 荷鲁斯", "PIDF Tower · Marcus & Faleris", 40, "Horus", "普通 Lv.40 / 高难 Lv.78 · 弱水"),
            ("TOWER_SnowBoss", "E0819EFB41581AEAC3A029B0EE2FE195", "基因研究部队的高塔 · 维克多 & 异构格里芬", "PAL Genetic Research Unit Tower · Victor & Shadowbeak", 50, "BlackGriffon", "普通 Lv.50 / 高难 Lv.80 · 弱龙"),
            ("TOWER_SakurajimaBoss", "49C3516D459F15C70ABEE88CD7F4D331", "月花众的高塔 · 纱夜 & 辉月伊", "Moonflower Tower · Saya & Selyne", 55, "MoonQueen", "普通 Lv.55 / 高难 Lv.80 · 弱龙/暗"),
            ("TOWER_VikingBoss", "9521FEBF4A6D0D02AE9F80AE9513B99C", "天坠之塔 · 比约恩 & 霜牙王", "Feybreak Tower · Bjorn & Bastigor", 60, "SnowTigerBeastMan", "普通 Lv.60 / 高难 Lv.80 · 弱火"),
            ("TOWER_SorajimaBoss", "AEBCC3FF41ACF9252B3499A89E0BAD55", "盟约之塔 · 苍璃 & 霄龙", "Azure Covenant Tower · Auri & Shaolong", 68, "BlueSkyDragon", "普通 Lv.68 / 高难 Lv.80 · 弱冰/雷"),
        ]
        for t_guid, ft_guid, t_zh, t_en, t_lv, t_sp, t_note in tower_boss_specs:
            anchor = ft_by_guid.get(ft_guid)
            if not anchor:
                continue
            sp_icon = species_icon_lookup.get(t_sp.lower(), "")
            markers_list.append({
                "guid": t_guid,
                "type": "tower_boss",
                "nameZh": t_zh,
                "nameEn": t_en,
                "regionZh": anchor["regionZh"],
                "regionEn": anchor["regionEn"],
                "pixelX": anchor["pixelX"],
                "pixelY": anchor["pixelY"],
                "gameX": anchor["gameX"],
                "gameY": anchor["gameY"],
                "recommendedLevel": t_lv,
                "speciesId": t_sp,
                "iconPath": sp_icon,
                "note": t_note,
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
        "activeSkills": active_skills_list,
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
                "bossElements": ["Water"],
                "counterElements": ["Electricity"],
                "minAwakeningTier": 1,
                "minCondensationStar": 4,
                "keyMechanicsTipZh": "纯水属性海空巨兽，海啸阶段会生成上升气流；建议用空骑雷鸣鸟或电针妖转雷人形队配等离子炮/远程雷技输出，避免用地面站桩帕鲁硬抗。",
            },
            {
                "id": "Supreme_WorldTreeDragon",
                "nameZh": "【霸】世界树巨龙 · 枯星龙",
                "nameEn": "Supreme Astralym",
                "recommendedLevel": 80,
                "bossElements": [],
                "counterElements": [],
                "minAwakeningTier": 1,
                "minCondensationStar": 4,
                "keyMechanicsTipZh": "终局无元素巨龙，全屏星光轰炸与最后 10% 锁血斩杀极高压；主流用满魂觉醒「默世鹿」无敌盾贴脸光之雨，或「毒流贝菈露洁（蛊刺妖+吓丝妮+兔绣袖）」爆发斩杀。",
            },
            {
                "id": "Raid_Xenolord_Ultra",
                "nameZh": "【极】异星霸主 · 杰诺多兰",
                "nameEn": "Xenolord (Ultra)",
                "recommendedLevel": 80,
                "bossElements": ["Dark", "Dragon"],
                "counterElements": ["Ice", "Dragon"],
                "minAwakeningTier": 1,
                "minCondensationStar": 4,
                "keyMechanicsTipZh": "高频召唤小怪与全场横扫激光，建议准备多只 4 星冰/龙系团战主力（如霜牙王、唤冬兽）。",
            },
            {
                "id": "Raid_BlazamutRyu_Ultra",
                "nameZh": "【极】裂焰魔龙 · 殁殃",
                "nameEn": "Blazamut Ryu (Ultra)",
                "recommendedLevel": 80,
                "bossElements": ["Dragon", "Fire"],
                "counterElements": ["Water", "Ice", "Earth"],
                "minAwakeningTier": 0,
                "minCondensationStar": 3,
                "keyMechanicsTipZh": "二阶段切换雷属性，建议第一批上水/地系压血、转阶段后换地系收尾（阿努比斯/覆海龙表现优异）。",
            },
            {
                "id": "Raid_BellanoirLibero_Ultra",
                "nameZh": "【极】暗黑魔女 · 贝菈露洁",
                "nameEn": "Bellanoir Libero (Ultra)",
                "recommendedLevel": 80,
                "bossElements": ["Dark"],
                "counterElements": ["Dragon", "Fire"],
                "minAwakeningTier": 0,
                "minCondensationStar": 3,
                "keyMechanicsTipZh": "二阶段转冰属性，开局用龙系（空涡龙/腾炎龙）强攻，转阶段切火系集中斩杀。",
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
