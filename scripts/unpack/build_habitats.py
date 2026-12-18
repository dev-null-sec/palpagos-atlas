"""
从幻兽帕鲁 1.1 官方 DT_PaldexDistributionData.uasset/.uexp 与 game_data.json 标点
导出轻量化、像素级精确的全物种昼/夜栖息分布云图数据集 -> public/data/game/habitats.json

输出字段（压缩体积同时保留高密度权重与帕洛斯主岛/世界树双图层）：
  version: 1
  species: {
    [speciesId]: {
      dayWorld?:  [[px, py, weight], ...],   # 帕洛斯主岛白天栖息网格中心（0..1024 坐标系）
      nightWorld?: [[px, py, weight], ...],  # 帕洛斯主岛夜晚栖息网格中心（0..1024 坐标系）
      dayTree?:   [[px, py, weight], ...],   # 世界树子图层白天栖息网格中心（0..1024 坐标系）
      nightTree?: [[px, py, weight], ...],   # 世界树子图层夜晚栖息网格中心（0..1024 坐标系）
      bossWorld?: [[px, py, gx, gy, lv], ...],
      bossTree?:  [[px, py, gx, gy, lv], ...],
      regions:    string[],                  # 实机归属区域名称
      specialNote?: string                   # 无常规野生分布时的官方获取渠道说明
    }
  }
"""

import json
import os
import struct
from collections import Counter

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
GAME_DATA_PATH = os.path.join(REPO_ROOT, "public", "data", "game", "game_data.json")
OUT_PATH = os.path.join(REPO_ROOT, "public", "data", "game", "habitats.json")
DEFAULT_HAB_DIR = os.environ.get(
    "PAL_HABITAT_DUMP_DIR",
    os.path.join(REPO_ROOT, "scripts", "unpack", "cache", "dumped_habitat"),
)

# 15 种官方无常规野外分布（团本/陨石/地下城/世界树终局/特殊变体）获取途径说明
SPECIAL_ACQUISITION_ZH = {
    "ChickenPal_Gold": "特殊黄金变体 · 可通过特定事件/配种/收集途径获取",
    "Bastet": "仅出没于地下城洞窟（或野外地下城随机刷新）与配种孵蛋",
    "CatMage_Fire": "无常规野外分布 · 可通过配种合成或特定地下城/孵蛋获取",
    "KingBahamut_Dragon": "团本召唤头目（石板祭坛召唤击败后获蛋）",
    "DarkAlien": "陨石坠落随机事件（樱岛 / 沙漠 / 雪山陨石区）或配种获取",
    "WhiteAlienDragon": "陨石坠落随机事件（天坠之地 / 高阶区域陨石事件）或配种获取",
    "Mothman": "世界树 / 1.0+ 特殊区域地下城与配种孵蛋获取",
    "FlowerPrince": "无常规野外分布 · 可通过特殊配种公式合成或高阶蛋孵化",
    "NightLady": "团本召唤头目（贝菈诺娃石板祭坛召唤击败后获蛋）",
    "NightLady_Dark": "团本召唤头目（贝菈露洁石板祭坛召唤击败后获蛋）",
    "DarkMechaDragon": "团本召唤头目（杰诺多兰石板祭坛召唤击败后获蛋）",
    "LegendDeer": "世界树 / 1.0+ 传说级特殊头目或固定配种获取",
    "PoseidonOrca": "1.0+ 终局海域 / 世界树特殊事件与配种获取",
    "KingWhale": "1.1 世界树终局「霸」级头目（击败 / 捕获获取）",
    "WorldTreeDragon": "1.1 世界树「遗失的记忆」主线终局头目",
}


def read_names(ub: bytes):
    off = 0x20
    plen = struct.unpack_from("<i", ub, off)[0]
    p_base = off + 4 + plen
    ncnt, noff = struct.unpack_from("<ii", ub, p_base + 4)
    names = []
    pos = noff
    for _ in range(ncnt):
        sl = struct.unpack_from("<i", ub, pos)[0]
        pos += 4
        if sl < 0:
            s = ub[pos : pos + (-sl) * 2].decode("utf-16-le", "replace").rstrip("\x00")
            pos += (-sl) * 2
        else:
            s = ub[pos : pos + sl].decode("utf-8", "replace").rstrip("\x00")
            pos += sl
        pos += 4
        names.append(s)
    return names


def read_unv_header(buf: bytes, pos: int):
    frags = []
    while True:
        val = struct.unpack_from("<H", buf, pos)[0]
        pos += 2
        skip = val & 0x7F
        has_zero = bool(val & 0x80)
        is_last = bool(val & 0x100)
        vnum = (val >> 9) & 0x7F
        frags.append((skip, vnum, has_zero, is_last))
        if is_last:
            break
    zero_bits = sum(v for _, v, hz, _ in frags if hz)
    zbytes = (zero_bits + 7) // 8
    zmask = buf[pos : pos + zbytes]
    pos += zbytes
    present = []
    prop_idx = 0
    zbit = 0
    for skip, vnum, hz, _ in frags:
        prop_idx += skip
        for _ in range(vnum):
            is_zero = bool((zmask[zbit // 8] >> (zbit % 8)) & 1) if hz else False
            if hz:
                zbit += 1
            if not is_zero:
                present.append(prop_idx)
            prop_idx += 1
    return present, pos


def is_world_tree_xy(wx: float, wy: float) -> bool:
    return 347000.0 <= wx <= 690000.0 and -819000.0 <= wy <= -476000.0


def ue_to_pixel_1024(wx: float, wy: float, world_tree: bool):
    if world_tree:
        u = (wy - (-818197.0)) / (-476400.0 - (-818197.0))
        v = (689148.5 - wx) / (689148.5 - 347351.5)
    else:
        u = (wy - (-724400.0)) / 1448800.0
        v = (349400.0 - wx) / 1448800.0
    if u < -0.02 or u > 1.02 or v < -0.02 or v > 1.02:
        return None
    px = max(0, min(1024, int(round(u * 1024.0))))
    py = max(0, min(1024, int(round(v * 1024.0))))
    return px, py


def ue_to_game_coords(wx: float, wy: float):
    gx = int(round((wy - 157664.0) / 459.0))
    gy = int(round((wx + 123888.0) / 459.0))
    return gx, gy


def infer_region_zh(wx: float, wy: float, is_wt: bool) -> str:
    if is_wt:
        return "世界树区域"
    if wx < -513000 and wy < -257000:
        return "天坠之地"
    if -490000 <= wx <= -202000 and -257000 <= wy <= 15000:
        return "黑曜火山"
    if -118000 <= wx <= 60000 and -201000 <= wy <= 15000:
        return "樱岛"
    if -19000 <= wx <= 280000 and -35000 <= wy <= 262000:
        return "白银灵峰"
    if -132000 <= wx <= 230000 and wy > 262000:
        return "干燥沙漠"
    if -868000 <= wx <= -697000 and -145000 <= wy <= 82000:
        return "天屿浮岛"
    return "帕洛斯主岛"


def quantize_cloud(points, world_tree: bool):
    """将原始刷怪点按网格聚合为 [px, py, weight] (1024 坐标系)，保留密度梯度且极大压缩体积"""
    cell = 20 if world_tree else 11
    buckets = {}
    for wx, wy, _ in points:
        wt = is_world_tree_xy(wx, wy)
        if wt != world_tree:
            continue
        p = ue_to_pixel_1024(wx, wy, world_tree)
        if p is None:
            continue
        px, py = p
        key = (px // cell, py // cell)
        acc = buckets.get(key)
        if acc is None:
            buckets[key] = [px, py, 1]
        else:
            acc[0] += px
            acc[1] += py
            acc[2] += 1
    out = []
    for sx, sy, cnt in buckets.values():
        cx = int(round(sx / cnt))
        cy = int(round(sy / cnt))
        w = min(9, cnt)
        out.append([cx, cy, w])
    out.sort(key=lambda t: (t[1], t[0]))
    return out


def decode_distribution_table(hab_dir: str):
    ub = open(os.path.join(hab_dir, "DT_PaldexDistributionData.uasset"), "rb").read()
    eb = open(os.path.join(hab_dir, "DT_PaldexDistributionData.uexp"), "rb").read()
    names = read_names(ub)
    p = 10
    row_count = struct.unpack_from("<i", eb, p)[0]
    p += 4
    rows = {}
    for _ in range(row_count):
        name_idx, _ = struct.unpack_from("<II", eb, p)
        p += 8
        row_name = names[name_idx]
        outer_props, p = read_unv_header(eb, p)
        entry = {"day": [], "night": []}
        for pid in outer_props:
            inner_props, p = read_unv_header(eb, p)
            locs = []
            for ipid in inner_props:
                if ipid == 0:
                    cnt = struct.unpack_from("<i", eb, p)[0]
                    p += 4
                    for _ in range(cnt):
                        x, y, z = struct.unpack_from("<ddd", eb, p)
                        p += 24
                        locs.append((x, y, z))
                elif ipid == 1:
                    p += 4
            if pid == 0:
                entry["day"] = locs
            elif pid == 1:
                entry["night"] = locs
        rows[row_name] = entry
    return rows


def main():
    rows = decode_distribution_table(DEFAULT_HAB_DIR)
    lower_rows = {k.lower(): v for k, v in rows.items()}
    gd = json.load(open(GAME_DATA_PATH, encoding="utf-8"))

    # 从已有 1.1 校准过的野外头目标点中索引头目位置（含精确等级与游戏坐标）
    boss_markers_by_sp = {}
    for m in gd.get("markers", []):
        if m.get("type") == "field_boss" and m.get("speciesId"):
            key = m["speciesId"].lower()
            is_wt = m.get("regionEn") == "World Tree"
            px = int(round(float(m.get("pixelX", 0)) * 0.5))
            py = int(round(float(m.get("pixelY", 0)) * 0.5))
            boss_markers_by_sp.setdefault(key, []).append(
                (is_wt, [px, py, int(m.get("gameX", 0)), int(m.get("gameY", 0)), int(m.get("recommendedLevel") or 0)])
            )

    species_out = {}
    stats = Counter()

    for sp in gd["species"]:
        sid = sp["id"]
        low = sid.lower()
        wild = lower_rows.get(low)
        boss_row = lower_rows.get("boss_" + low)

        day_world = quantize_cloud(wild["day"], False) if wild else []
        night_world = quantize_cloud(wild["night"], False) if wild else []
        day_tree = quantize_cloud(wild["day"], True) if wild else []
        night_tree = quantize_cloud(wild["night"], True) if wild else []

        boss_world = []
        boss_tree = []
        seen_boss_xy = set()

        for is_wt, item in boss_markers_by_sp.get(low, []):
            kxy = (is_wt, item[0] // 16, item[1] // 16)
            if kxy in seen_boss_xy:
                continue
            seen_boss_xy.add(kxy)
            if is_wt:
                boss_tree.append(item)
            else:
                boss_world.append(item)

        # 补充 DT_PaldexDistributionData 里固定点位的头目（排除海量随机野生头目点）
        if boss_row and len(boss_row["day"]) <= 6 and len(boss_row["night"]) <= 6:
            for wx, wy, _ in boss_row["day"] + boss_row["night"]:
                wt = is_world_tree_xy(wx, wy)
                p1024 = ue_to_pixel_1024(wx, wy, wt)
                if not p1024:
                    continue
                kxy = (wt, p1024[0] // 16, p1024[1] // 16)
                if kxy in seen_boss_xy:
                    continue
                seen_boss_xy.add(kxy)
                gx, gy = ue_to_game_coords(wx, wy)
                item = [p1024[0], p1024[1], gx, gy, 0]
                if wt:
                    boss_tree.append(item)
                else:
                    boss_world.append(item)

        # 统计主要出没区域（按点位频次排序，最多取前 4 个最具代表性的区域）
        reg_counter = Counter()
        if wild:
            for wx, wy, _ in wild["day"] + wild["night"]:
                reg_counter[infer_region_zh(wx, wy, is_world_tree_xy(wx, wy))] += 1
        if not reg_counter and boss_row:
            for wx, wy, _ in boss_row["day"] + boss_row["night"]:
                reg_counter[infer_region_zh(wx, wy, is_world_tree_xy(wx, wy))] += 1
        regions = [r for r, _ in reg_counter.most_common(4)]
        if not regions and (boss_world or boss_tree):
            regions = ["世界树区域"] if boss_tree and not boss_world else ["帕洛斯主岛"]

        rec = {"regions": regions}
        if day_world:
            rec["dayWorld"] = day_world
        if night_world:
            rec["nightWorld"] = night_world
        if day_tree:
            rec["dayTree"] = day_tree
        if night_tree:
            rec["nightTree"] = night_tree
        if boss_world:
            rec["bossWorld"] = boss_world
        if boss_tree:
            rec["bossTree"] = boss_tree

        has_any_wild = bool(day_world or night_world or day_tree or night_tree)
        has_any_boss = bool(boss_world or boss_tree)

        if has_any_wild:
            stats["wild"] += 1
        elif has_any_boss:
            stats["boss_only"] += 1
            rec["specialNote"] = "仅限野外头目点位固定刷新（也可通过配种合成）"
        else:
            stats["special"] += 1
            rec["specialNote"] = SPECIAL_ACQUISITION_ZH.get(
                sid,
                "无常规野外栖息地 · 可通过特殊配种公式、地下城或团本获取",
            )

        species_out[sid] = rec

    payload = {
        "version": 1,
        "coordScale": 1024,
        "speciesCount": len(species_out),
        "species": species_out,
    }
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))

    sz = os.path.getsize(OUT_PATH)
    print(f"Exported {OUT_PATH}: {sz:,} bytes ({sz / 1024:.1f} KB)")
    print(f"Stats: {dict(stats)}")
    for k in ("SheepBall", "Anubis", "DarkCrow", "JetDragon", "OctopusGirl_Neutral", "KingWhale"):
        if k in species_out:
            r = species_out[k]
            print(
                f"  {k}: regions={r['regions']}, dW={len(r.get('dayWorld',[]))}, nW={len(r.get('nightWorld',[]))}, "
                f"dT={len(r.get('dayTree',[]))}, nT={len(r.get('nightTree',[]))}, bW={len(r.get('bossWorld',[]))}, bT={len(r.get('bossTree',[]))}"
            )


if __name__ == "__main__":
    main()
