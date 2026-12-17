# Palworld 1.1.0 `RawData` 二进制结构体规范（给 Rust 协作者）

> 本文档整理自 Palworld 1.1.0 实机存档结构验证，专供 `crates/pal-save-core` 实现线性游标解码使用（仅列出读档所需只读字段）。

---

## 1. 外层压缩容器（12 字节头）
- `[0..4]`：`uncompressed_len` (`u32 LE`)
- `[4..8]`：`compressed_len` (`u32 LE`)
- `[8..11]`：魔数 `"PlZ"`（Zlib）或 `"PlM"`（Oodle Kraken）
- `[11]`：`save_type`（`0x31` 单层压缩；`0x32` 双层 Zlib 解压两次，仅老版 `PlZ` 出现）
- `[12..]`：压缩载荷 $\rightarrow$ 解压后起始为 UE `GVAS` 头。

---

## 2. 必须跳过与必须解码的 GVAS 根键（Cursor Scanner 白名单）

在 `worldSaveData` 中遇到海量非核心键（尤其是 `FoliageGridSaveDataMap`）时**直接按 GVAS `size` 跳过**：

| 根键路径 | 处理策略 | 用途 |
| :--- | :--- | :--- |
| `FoliageGridSaveDataMap` | **直接跳过** | 树木矿石再生网格，体积极大且工作台不需要 |
| `CharacterSaveParameterMap` | **解码** | 全部帕鲁与玩家实体（物种、词条、IV、觉醒/突变、主动技、等级） |
| `CharacterContainerSaveData` | **解码** | 帕鲁槽位容器（`ContainerId` + `SlotIndex` -> 页/格反查） |
| `BaseCampSaveData` | **解码** | 据点坐标、范围、`group_id_belong_to`、Worker 列表 |
| `MapObjectSaveData` | **轻量解码** | 仅提取建筑 `MapObjectId`、坐标与关联的 `ItemContainer` ID |
| `ItemContainerSaveData` | **轻量解码** | 提取个人背包/据点箱子内物品 `static_id`（用于传奇设计图查漏） |
| `GroupSaveDataMap` | **解码** | 公会成员 UID 映射、公会名、所属据点（多人隔离核心） |
| `DynamicItemSaveData` | **仅计数/轻扫描** | 统计地面散落未拾取物数量（存档膨胀健康度体检） |

---

## 3. 核心 `RawData` 二进制布局（Little-Endian）

### A. `CharacterSaveParameterMap` 单条 `RawData`
1. `object`: 标准 GVAS 属性列表直到 `None`（内含 `SaveParameter` 结构体：`CharacterID`、`Level`、`Gender`、`Rank`、`Talent_HP/Shot/Melee/Defense`、`PassiveSkillList`、`EquipWaza` 等，1.0/1.1 的觉醒与突变字段同样位于此属性字典中）。
2. `unknown_bytes`: `4` 字节
3. `group_id`: `16` 字节 GUID（所属公会 UUID）
4. `trailing_bytes`: `4` 字节（以及可选尾部未读字节直接忽略）

### B. `CharacterContainerSaveData`（槽位容器）单条 `RawData`
1. `player_uid`: `16` 字节 GUID
2. `instance_id`: `16` 字节 GUID（对应 `CharacterSaveParameterMap` 键里的 `InstanceId`）
3. `permission_tribe_id`: `1` 字节
> 帕鲁箱每页 **30 格**，`boxPage = floor(slotIndex / 30) + 1`，`boxSlot = (slotIndex % 30) + 1`。

### C. `BaseCampSaveData`（据点）单条 `RawData`
1. `id`: `16` 字节 GUID
2. `name`: UE `FString`（`i32 len` + UTF-8/UTF-16 字节）
3. `state`: `1` 字节
4. `transform`: `FTransform`（Rotation `4*f64` + Translation `3*f64` + Scale3D `3*f64` = `80` 字节）
5. `area_range`: `f32`
6. `group_id_belong_to`: `16` 字节 GUID（关联 `GroupSaveDataMap` 公会）
7. `fast_travel_local_transform`: `FTransform`（`80` 字节）
8. `owner_map_object_instance_id`: `16` 字节 GUID
9. `trailing_bytes`: `4` 字节

### D. `GroupSaveDataMap`（公会 —— 注意 `2026-07` 起有 `v1/v2` 双布局！）
先读公共头部（取决于 `GroupType`）：
- 若 `GroupType == "EPalGroupType::Guild"`，尾部无显式版本号，需先尝试 **`v2`（2026-07+ 新版）**，若指针越界或未恰好抵达 `RawData` 末尾 `EOF`，回退 **`v1`（旧版）**：
  - **v2 布局**：
    1. `guild_chest_allowed_roles`: `TArray<u8>`
    2. `unknown_i32`: `i32`
    3. `admin_player_uid`: `16` 字节 GUID
    4. `players`: `TArray<{ player_uid: GUID, last_online: i64, player_name: FString, role: u8 }>`
    5. `role_permissions`: `TArray<{ role: u8, permissions: TArray<u8> }>`
    6. `trailing_bytes`: `4` 字节
  - **v1 布局**：
    1. `admin_player_uid`: `16` 字节 GUID
    2. `players`: `TArray<{ player_uid: GUID, last_online: i64, player_name: FString, role?: 无此字段 }>`
    3. `trailing_bytes`: `4` 字节

### E. `ItemContainerSaveData` 槽位 `Slots` 单条 `RawData`（设计图查漏核心）
1. `slot_index`: `i32`
2. `count`: `i32`
3. `item.static_id`: UE `FString`（匹配 `Blueprint_*` 即为设计图）
4. `item.dynamic_id`: `created_world_id` (`GUID`) + `local_id_in_created_world` (`GUID`)
5. 剩余尾字节跳过。
