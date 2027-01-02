use crate::gvas::{
    enter_struct_array, format_ue_guid_upper, is_zero_guid, next_property,
    read_container_id_struct, read_prop_bool, read_prop_f32, read_prop_i32, read_prop_string,
    read_string_array, CursorReader,
};
use crate::{PalIvs, ParseError};
use std::collections::{BTreeMap, HashMap};

#[derive(Debug, Clone)]
pub struct RawSaveParameter {
    pub is_player: bool,
    pub species_id: String,
    pub nickname: Option<String>,
    pub level: u32,
    pub gender: String,
    pub condensation_star: u8,
    pub awakening_tier: u8,
    pub is_mutated: bool,
    pub mutation_tag: Option<String>,
    pub is_lucky: bool,
    pub is_boss: bool,
    pub favorite_index: u8,
    pub is_on_expedition: bool,
    pub ivs: PalIvs,
    pub equipped_active_skills: Vec<String>,
    pub passive_ids: Vec<String>,
    pub work_suitability_bonus: BTreeMap<String, u8>,
    pub san: Option<f32>,
    pub hunger: Option<f32>,
    pub owner_player_uid: Option<String>,
    pub slot_container_id: Option<String>,
    pub slot_index: Option<u32>,
}

impl Default for RawSaveParameter {
    fn default() -> Self {
        Self {
            is_player: false,
            species_id: String::new(),
            nickname: None,
            level: 1,
            gender: "Unknown".to_string(),
            condensation_star: 0,
            awakening_tier: 0,
            is_mutated: false,
            mutation_tag: None,
            is_lucky: false,
            is_boss: false,
            favorite_index: 0,
            is_on_expedition: false,
            ivs: PalIvs {
                hp: 0,
                shot: 0,
                melee: 0,
                defense: 0,
            },
            equipped_active_skills: Vec::new(),
            passive_ids: Vec::new(),
            work_suitability_bonus: BTreeMap::new(),
            san: None,
            hunger: None,
            owner_player_uid: None,
            slot_container_id: None,
            slot_index: None,
        }
    }
}

#[derive(Debug, Clone)]
pub struct RawCharacterRecord {
    pub param: RawSaveParameter,
    pub group_id: Option<String>,
}

#[derive(Debug, Clone)]
pub struct RawBaseCamp {
    pub id: String,
    pub name: String,
    pub state: u8,
    pub world_x: f64,
    pub world_y: f64,
    pub world_z: f64,
    pub area_range: f32,
    pub group_id_belong_to: String,
    pub owner_map_object_instance_id: String,
}

#[derive(Debug, Clone)]
pub struct RawGuildPlayer {
    pub player_uid: String,
    pub last_online: i64,
    pub player_name: String,
    pub role: Option<u8>,
}

#[derive(Debug, Clone)]
pub struct RawGuild {
    pub guild_id: String,
    pub guild_name: String,
    pub base_camp_ids: Vec<String>,
    pub base_camp_level: u32,
    pub admin_player_uid: String,
    pub players: Vec<RawGuildPlayer>,
    pub layout_tag: &'static str,
}

#[derive(Debug, Clone)]
pub struct RawMapObjectModel {
    pub instance_id: String,
    pub base_camp_id: Option<String>,
    pub group_id: Option<String>,
    pub world_x: f64,
    pub world_y: f64,
}

fn normalize_species_id(raw: &str) -> (String, bool) {
    let trimmed = raw.trim();
    if let Some(rest) = trimmed
        .strip_prefix("BOSS_")
        .or_else(|| trimmed.strip_prefix("Boss_"))
        .or_else(|| trimmed.strip_prefix("boss_"))
    {
        return (rest.to_string(), true);
    }
    if let Some(rest) = trimmed
        .strip_prefix("PREDATOR_")
        .or_else(|| trimmed.strip_prefix("Predator_"))
    {
        return (rest.to_string(), true);
    }
    (trimmed.to_string(), false)
}

fn normalize_gender(raw: &str) -> String {
    let v = raw.rsplit("::").next().unwrap_or(raw);
    match v {
        "Male" => "Male".to_string(),
        "Female" => "Female".to_string(),
        _ => "Unknown".to_string(),
    }
}

fn strip_enum_prefix(raw: &str) -> String {
    raw.rsplit("::").next().unwrap_or(raw).to_string()
}

/// 解析 GVAS `SaveParameter` 属性列表（同时适用于 `CharacterSaveParameterMap` 与 `GlobalPalStorage.sav`）。
pub fn parse_save_parameter_props(payload: &[u8]) -> Result<RawSaveParameter, ParseError> {
    let mut out = RawSaveParameter {
        level: 1,
        gender: "Unknown".to_string(),
        ivs: PalIvs {
            hp: 0,
            shot: 0,
            melee: 0,
            defense: 0,
        },
        ..Default::default()
    };

    let mut filtered_nick: Option<String> = None;
    let mut is_awakening_flag = false;

    let mut c = CursorReader::new(payload);
    let mut base_work_bonus: BTreeMap<String, u8> = BTreeMap::new();
    let mut overflow_work_bonus: BTreeMap<String, u8> = BTreeMap::new();
    while let Some(prop) = next_property(&mut c)? {
        match prop.name.as_str() {
            "IsPlayer" => {
                if let Some(b) = read_prop_bool(&prop) {
                    out.is_player = b;
                }
            }
            "CharacterID" => {
                if let Ok(s) = read_prop_string(&prop) {
                    if !s.is_empty() && s != "None" {
                        let (species, is_boss) = normalize_species_id(&s);
                        out.species_id = species;
                        if is_boss {
                            out.is_boss = true;
                        }
                    }
                }
            }
            "NickName" => {
                if let Ok(s) = read_prop_string(&prop) {
                    if !s.trim().is_empty() {
                        out.nickname = Some(s);
                    }
                }
            }
            "FilteredNickName" => {
                if let Ok(s) = read_prop_string(&prop) {
                    if !s.trim().is_empty() {
                        filtered_nick = Some(s);
                    }
                }
            }
            "Level" => {
                if let Ok(v) = read_prop_i32(&prop) {
                    out.level = v.max(1) as u32;
                }
            }
            "Gender" => {
                if let Ok(s) = read_prop_string(&prop) {
                    out.gender = normalize_gender(&s);
                }
            }
            "Rank" => {
                if let Ok(v) = read_prop_i32(&prop) {
                    // Palworld Rank 为 1 起步（1=0星, 5=4星）
                    out.condensation_star = v.saturating_sub(1).clamp(0, 4) as u8;
                }
            }
            "IsRarePal" => {
                if let Some(b) = read_prop_bool(&prop) {
                    out.is_lucky = b;
                }
            }
            "FavoriteIndex" => {
                if let Ok(v) = read_prop_i32(&prop) {
                    out.favorite_index = v.clamp(0, 255) as u8;
                }
            }
            "IsFavoritePal" => {
                if let Some(true) = read_prop_bool(&prop) {
                    if out.favorite_index == 0 {
                        out.favorite_index = 1;
                    }
                }
            }
            "bIsAwakening" | "IsAwakening" => {
                if let Some(b) = read_prop_bool(&prop) {
                    is_awakening_flag = b;
                }
            }
            "AwakeningTier" | "AwakeningRank" | "AwakeningLevel" => {
                if let Ok(v) = read_prop_i32(&prop) {
                    out.awakening_tier = v.clamp(0, 255) as u8;
                }
            }
            "bIsMutated" | "IsMutated" | "bIsMutation" => {
                if let Some(b) = read_prop_bool(&prop) {
                    out.is_mutated = b;
                }
            }
            "MutationTag" | "MutationType" | "MutationId" => {
                if let Ok(s) = read_prop_string(&prop) {
                    let clean = strip_enum_prefix(&s);
                    if !clean.is_empty() && clean != "None" {
                        out.is_mutated = true;
                        out.mutation_tag = Some(clean);
                    }
                }
            }
            "Talent_HP" => {
                if let Ok(v) = read_prop_i32(&prop) {
                    out.ivs.hp = v.clamp(0, 100) as u8;
                }
            }
            "Talent_Shot" => {
                if let Ok(v) = read_prop_i32(&prop) {
                    out.ivs.shot = v.clamp(0, 100) as u8;
                }
            }
            "Talent_Melee" => {
                if let Ok(v) = read_prop_i32(&prop) {
                    out.ivs.melee = v.clamp(0, 100) as u8;
                }
            }
            "Talent_Defense" => {
                if let Ok(v) = read_prop_i32(&prop) {
                    out.ivs.defense = v.clamp(0, 100) as u8;
                }
            }
            "EquipWaza" => {
                if let Ok(arr) = read_string_array(&prop) {
                    out.equipped_active_skills = arr
                        .into_iter()
                        .map(|s| strip_enum_prefix(&s))
                        .filter(|s| !s.is_empty() && s != "None")
                        .collect();
                }
            }
            "PassiveSkillList" => {
                if let Ok(arr) = read_string_array(&prop) {
                    out.passive_ids = arr
                        .into_iter()
                        .filter(|s| !s.is_empty() && s != "None")
                        .collect();
                }
            }
            "GotWorkSuitabilityAddRankList" | "WorkSuitabilityOverflowGrantedRankList" => {
                let is_overflow = prop.name == "WorkSuitabilityOverflowGrantedRankList";
                if let Ok((_st, count, mut ac)) = enter_struct_array(&prop) {
                    'work_rank_arr: for _ in 0..count {
                        if ac.is_eof() {
                            break;
                        }
                        let mut suit = String::new();
                        let mut rank: i32 = 0;
                        loop {
                            match next_property(&mut ac) {
                                Ok(Some(ep)) => {
                                    if ep.name == "WorkSuitability" {
                                        if let Ok(s) = read_prop_string(&ep) {
                                            suit = strip_enum_prefix(&s);
                                        }
                                    } else if ep.name == "Rank" {
                                        if let Ok(v) = read_prop_i32(&ep) {
                                            rank = v;
                                        }
                                    }
                                }
                                Ok(None) => break,
                                Err(_) => break 'work_rank_arr,
                            }
                        }
                        if !suit.is_empty() && suit != "None" && suit != "MAX" && rank > 0 {
                            let val = rank.clamp(1, 255) as u8;
                            if is_overflow {
                                overflow_work_bonus
                                    .entry(suit)
                                    .and_modify(|cur| *cur = cur.saturating_add(val))
                                    .or_insert(val);
                            } else {
                                base_work_bonus
                                    .entry(suit)
                                    .and_modify(|cur| *cur = (*cur).max(val))
                                    .or_insert(val);
                            }
                        }
                    }
                }
            }
            "SanityValue" => {
                if let Ok(v) = read_prop_f32(&prop) {
                    if v.is_finite() {
                        let rounded = (((v as f64) * 10.0).round() / 10.0) as f32;
                        if rounded.is_finite() {
                            out.san = Some(rounded);
                        }
                    }
                }
            }
            "FullStomach" => {
                if let Ok(v) = read_prop_f32(&prop) {
                    if v.is_finite() {
                        let rounded = (((v as f64) * 10.0).round() / 10.0) as f32;
                        if rounded.is_finite() {
                            out.hunger = Some(rounded);
                        }
                    }
                }
            }
            "OwnerPlayerUId" => {
                if prop.payload.len() == 16 {
                    let mut gc = CursorReader::new(prop.payload);
                    if let Ok(raw) = gc.read_guid_raw() {
                        if !is_zero_guid(&raw) {
                            out.owner_player_uid = Some(format_ue_guid_upper(&raw));
                        }
                    }
                }
            }
            "MapObjectConcreteInstanceIdAssignedToExpedition" => {
                if prop.payload.len() == 16 {
                    let mut gc = CursorReader::new(prop.payload);
                    if let Ok(raw) = gc.read_guid_raw() {
                        if !is_zero_guid(&raw) {
                            out.is_on_expedition = true;
                        }
                    }
                }
            }
            "SlotID" | "SlotId" => {
                let mut sc = CursorReader::new(prop.payload);
                while let Ok(Some(sp)) = next_property(&mut sc) {
                    if sp.name == "ContainerId" {
                        out.slot_container_id = read_container_id_struct(sp.payload);
                    } else if sp.name == "SlotIndex" {
                        if let Ok(idx) = read_prop_i32(&sp) {
                            if idx >= 0 {
                                out.slot_index = Some(idx as u32);
                            }
                        }
                    }
                }
            }
            _ => {}
        }
    }

    for (suit, val) in base_work_bonus {
        out.work_suitability_bonus.insert(suit, val);
    }
    for (suit, val) in overflow_work_bonus {
        out.work_suitability_bonus
            .entry(suit)
            .and_modify(|cur| *cur = cur.saturating_add(val))
            .or_insert(val);
    }

    if out.nickname.is_none() {
        out.nickname = filtered_nick;
    }
    if is_awakening_flag && out.awakening_tier == 0 {
        out.awakening_tier = 1;
    }

    // 1.0/1.1 实机突变（Palworld-Win64-Shipping.exe 核实）：通过 MutationPal_* 突变专属被动词条体现
    if !out.is_mutated {
        for pid in &out.passive_ids {
            if let Some(tag) = match pid.as_str() {
                "MutationPal_Babysitter" => Some("育婴师".to_string()),
                "MutationPal_ExplosionResist" => Some("重装甲".to_string()),
                "MutationPal_Immortal" => Some("不死之身".to_string()),
                "MutationPal_Mutant" => Some("特殊体质".to_string()),
                s if s.starts_with("MutationPal_") => {
                    Some(s.trim_start_matches("MutationPal_").to_string())
                }
                _ => None,
            } {
                out.is_mutated = true;
                if out.mutation_tag.is_none() {
                    out.mutation_tag = Some(tag);
                }
                break;
            }
        }
    }

    Ok(out)
}

/// 解析 `CharacterSaveParameterMap` 单条 `RawData`（GVAS 属性列表 + 4B unknown + 16B group_id + 可选尾字节）。
pub fn parse_character_rawdata(raw: &[u8]) -> Result<RawCharacterRecord, ParseError> {
    let mut c = CursorReader::new(raw);
    let mut param = RawSaveParameter::default();

    while let Some(prop) = next_property(&mut c)? {
        if prop.name == "SaveParameter" {
            param = parse_save_parameter_props(prop.payload)?;
        }
    }

    let mut group_id = None;
    if c.remaining() >= 20 {
        let _unknown = c.read_u32()?;
        let gid_raw = c.read_guid_raw()?;
        if !is_zero_guid(&gid_raw) {
            group_id = Some(format_ue_guid_upper(&gid_raw));
        }
    }

    Ok(RawCharacterRecord { param, group_id })
}

/// 解析 `CharacterContainerSaveData` 槽位 `RawData`（空槽为 0 字节，非空为 33B 旧版或 38B 2026 新版）。
/// 返回 `Some((player_uid_opt, instance_id))`。
pub fn parse_character_container_slot_rawdata(raw: &[u8]) -> Option<(Option<String>, String)> {
    if raw.len() < 32 {
        return None;
    }
    let mut c = CursorReader::new(raw);
    let player_raw = c.read_guid_raw().ok()?;
    let inst_raw = c.read_guid_raw().ok()?;
    if is_zero_guid(&inst_raw) {
        return None;
    }
    let player_uid = if is_zero_guid(&player_raw) {
        None
    } else {
        Some(format_ue_guid_upper(&player_raw))
    };
    Some((player_uid, format_ue_guid_upper(&inst_raw)))
}

/// 解析 `BaseCampSaveData` 单条 `RawData`。
pub fn parse_base_camp_rawdata(raw: &[u8]) -> Result<RawBaseCamp, ParseError> {
    let mut c = CursorReader::new(raw);
    let id = c.read_guid_hex()?;
    let name = c.read_fstring()?;
    let state = c.read_u8()?;
    let (world_x, world_y, world_z) = c.read_ftransform_translation()?;
    let area_range = c.read_f32()?;
    let group_id_belong_to = c.read_guid_hex()?;
    let _fast_travel = c.read_ftransform_translation()?;
    let owner_map_object_instance_id = c.read_guid_hex()?;

    Ok(RawBaseCamp {
        id,
        name,
        state,
        world_x,
        world_y,
        world_z,
        area_range,
        group_id_belong_to,
        owner_map_object_instance_id,
    })
}

/// 解析 `BaseCampSaveData.WorkerDirector.RawData` 中的在岗帕鲁容器 ID（位于偏移 `[98..114]`，兼容 114B/118B）。
pub fn parse_worker_director_container_id(raw: &[u8]) -> Option<String> {
    if raw.len() < 114 {
        return None;
    }
    let mut c = CursorReader::new(raw);
    c.skip(98).ok()?;
    let gid = c.read_guid_raw().ok()?;
    if is_zero_guid(&gid) {
        None
    } else {
        Some(format_ue_guid_upper(&gid))
    }
}

/// 解析 `MapObjectSaveData.Model.RawData`：提取实例 ID、归属据点 ID、归属公会 ID 与世界坐标（兼容 253B 旧版与 261B 2026 新版）。
pub fn parse_map_object_model_rawdata(raw: &[u8]) -> Option<RawMapObjectModel> {
    if raw.len() < 152 {
        return None;
    }
    let mut c = CursorReader::new(raw);
    let instance_id = c.read_guid_hex().ok()?;
    let _concrete_id = c.read_guid_raw().ok()?;
    let base_raw = c.read_guid_raw().ok()?;
    let group_raw = c.read_guid_raw().ok()?;
    c.skip(8).ok()?; // hp current/max (2 * i32)
    let (world_x, world_y, _world_z) = c.read_ftransform_translation().ok()?;

    let base_camp_id = if is_zero_guid(&base_raw) {
        None
    } else {
        Some(format_ue_guid_upper(&base_raw))
    };
    let group_id = if is_zero_guid(&group_raw) {
        None
    } else {
        Some(format_ue_guid_upper(&group_raw))
    };

    Some(RawMapObjectModel {
        instance_id,
        base_camp_id,
        group_id,
        world_x,
        world_y,
    })
}

/// 从 `ItemContainerSaveData` 单条槽位提取物品静态 ID 与堆叠数量：
/// - 旧版存档：`ItemId` GVAS 结构体内 `StaticId` 属性 + `StackCount` 属性；
/// - 2026 新版存档：`RawData` 内 `[slot_index: i32, count: i32, static_id: FString, ...]`。
pub fn parse_item_slot_entry(
    item_id_struct: Option<&[u8]>,
    stack_count: Option<i32>,
    raw_data: Option<&[u8]>,
) -> Option<(String, u32)> {
    if let Some(struct_bytes) = item_id_struct {
        let mut sc = CursorReader::new(struct_bytes);
        while let Ok(Some(p)) = next_property(&mut sc) {
            if p.name == "StaticId" {
                if let Ok(s) = read_prop_string(&p) {
                    if !s.is_empty() && s != "None" {
                        if let Some(raw_cnt) = stack_count {
                            if raw_cnt <= 0 {
                                return None;
                            }
                            return Some((s, raw_cnt as u32));
                        }
                        return Some((s, 1));
                    }
                }
            }
        }
    }

    if let Some(raw) = raw_data {
        // 仅当 RawData 长度足以承载 [slot_index(4) + count(4) + fstring_len(4) + body]
        // 且不存在旧版 ItemId 结构体时按新版格式解码
        if item_id_struct.is_none() && raw.len() >= 16 {
            let mut c = CursorReader::new(raw);
            let _slot_index = c.read_i32().ok()?;
            let count = c.read_i32().ok()?;
            if count <= 0 {
                return None;
            }
            let sid = c.read_fstring().ok()?;
            if !sid.is_empty() && sid != "None" {
                return Some((sid, count as u32));
            }
        }
    }
    None
}

/// 兼容旧调用：仅返回物品静态 ID。
pub fn parse_item_slot_static_id(
    item_id_struct: Option<&[u8]>,
    raw_data: Option<&[u8]>,
) -> Option<String> {
    parse_item_slot_entry(item_id_struct, Some(1), raw_data).map(|(sid, _)| sid)
}

/// 解析 `GuildExtraSaveDataMap[*].Lab.RawData`：
/// `[count: u32, (research_id: FString, work_amount: f32) * count, current_research_id: FString, trailing_4b]`
/// 仅保留 `work_amount > 0` 的已推进/已完成研究，返回 `(progress_map, current_research_id)`。
pub fn parse_guild_lab_rawdata(raw: &[u8]) -> Option<(BTreeMap<String, f32>, Option<String>)> {
    if raw.len() < 4 {
        return None;
    }
    let mut c = CursorReader::new(raw);
    let count = c.read_u32().ok()? as usize;
    if count > 4096 || count > c.remaining() / 8 {
        return None;
    }
    let mut progress = BTreeMap::new();
    for _ in 0..count {
        if c.is_eof() {
            return None;
        }
        let id = c.read_fstring().ok()?;
        let work_amount = c.read_f32().ok()?;
        if !id.is_empty() && id != "None" && work_amount.is_finite() && work_amount > 0.0 {
            let rounded = (((work_amount as f64) * 10.0).round() / 10.0) as f32;
            let value = if rounded.is_finite() && rounded > 0.0 {
                rounded
            } else {
                work_amount
            };
            progress.insert(id, value);
        }
    }
    let mut current_research = None;
    if c.remaining() >= 4 {
        if let Ok(cur) = c.read_fstring() {
            let trimmed = cur.trim();
            if !trimmed.is_empty() && trimmed != "None" {
                current_research = Some(trimmed.to_string());
            }
        }
    }
    Some((progress, current_research))
}

fn read_guid_array(c: &mut CursorReader<'_>, max_count: usize) -> Result<Vec<String>, ParseError> {
    let n = c.read_u32()? as usize;
    if n > max_count || n > c.remaining() / 16 {
        return Err(ParseError::GvasScanFailed(format!(
            "GUID 数组长度异常: {n}"
        )));
    }
    let mut out = Vec::with_capacity(n);
    for _ in 0..n {
        out.push(c.read_guid_hex()?);
    }
    Ok(out)
}

fn try_parse_guild_tail_v2(
    c: &mut CursorReader<'_>,
) -> Result<(String, Vec<RawGuildPlayer>), ParseError> {
    // 1. guild_chest_allowed_roles: TArray<u8>
    let role_cnt = c.read_u32()? as usize;
    if role_cnt > 64 {
        return Err(ParseError::GvasScanFailed("v2 role_cnt 越界".to_string()));
    }
    c.skip(role_cnt)?;
    // 2. unknown_i32
    let _unknown_i32 = c.read_i32()?;
    // 3. admin_player_uid
    let admin_player_uid = c.read_guid_hex()?;
    // 4. players: TArray<{ player_uid, last_online, player_name, role }>
    let player_cnt = c.read_u32()? as usize;
    if player_cnt > 1024 {
        return Err(ParseError::GvasScanFailed("v2 player_cnt 越界".to_string()));
    }
    let mut players = Vec::with_capacity(player_cnt);
    for _ in 0..player_cnt {
        let player_uid = c.read_guid_hex()?;
        let last_online = c.read_i64()?;
        let player_name = c.read_fstring()?;
        let role = c.read_u8()?;
        players.push(RawGuildPlayer {
            player_uid,
            last_online,
            player_name,
            role: Some(role),
        });
    }
    // 5. role_permissions: TArray<{ role: u8, permissions: TArray<u8> }>
    let perm_cnt = c.read_u32()? as usize;
    if perm_cnt > 64 {
        return Err(ParseError::GvasScanFailed("v2 perm_cnt 越界".to_string()));
    }
    for _ in 0..perm_cnt {
        let _role = c.read_u8()?;
        let p_len = c.read_u32()? as usize;
        if p_len > 256 {
            return Err(ParseError::GvasScanFailed("v2 p_len 越界".to_string()));
        }
        c.skip(p_len)?;
    }
    // 6. trailing_bytes: 允许 0 或 4 字节恰好到达 EOF
    match c.remaining() {
        0 => Ok((admin_player_uid, players)),
        4 => {
            c.skip(4)?;
            Ok((admin_player_uid, players))
        }
        rem => Err(ParseError::GvasScanFailed(format!(
            "v2 未恰好抵达 EOF，剩余 {rem} 字节"
        ))),
    }
}

fn try_parse_guild_tail_v1(
    c: &mut CursorReader<'_>,
) -> Result<(String, Vec<RawGuildPlayer>), ParseError> {
    let admin_player_uid = c.read_guid_hex()?;
    let player_cnt = c.read_u32()? as usize;
    if player_cnt > 1024 {
        return Err(ParseError::GvasScanFailed("v1 player_cnt 越界".to_string()));
    }
    let mut players = Vec::with_capacity(player_cnt);
    for _ in 0..player_cnt {
        let player_uid = c.read_guid_hex()?;
        let last_online = c.read_i64()?;
        let player_name = c.read_fstring()?;
        players.push(RawGuildPlayer {
            player_uid,
            last_online,
            player_name,
            role: None,
        });
    }
    match c.remaining() {
        0 => Ok((admin_player_uid, players)),
        4 => {
            c.skip(4)?;
            Ok((admin_player_uid, players))
        }
        rem => Err(ParseError::GvasScanFailed(format!(
            "v1 未恰好抵达 EOF，剩余 {rem} 字节"
        ))),
    }
}

fn try_parse_guild_after_handles(
    slice: &[u8],
    guild_id: &str,
    fallback_group_name: &str,
    modern_header: bool,
    try_v2: bool,
) -> Result<RawGuild, ParseError> {
    let mut c = CursorReader::new(slice);
    let _org_type = c.read_u8()?;
    if modern_header {
        let _ext_u32_a = c.read_u32()?;
    }
    let base_camp_ids = read_guid_array(&mut c, 2048)?;
    if modern_header {
        let _ext_u32_b = c.read_u32()?;
    }
    let base_camp_level_i32 = c.read_i32()?;
    if !(0..=1000).contains(&base_camp_level_i32) {
        return Err(ParseError::GvasScanFailed(format!(
            "base_camp_level 异常: {base_camp_level_i32}"
        )));
    }
    let _map_object_ids = read_guid_array(&mut c, 2048)?;
    let raw_guild_name = c.read_fstring()?;
    if modern_header {
        let _last_modifier_uid = c.read_guid_raw()?;
        let _filtered_guild_name = c.read_fstring()?;
    }

    let (admin_player_uid, players) = if try_v2 {
        try_parse_guild_tail_v2(&mut c)?
    } else {
        try_parse_guild_tail_v1(&mut c)?
    };

    let guild_name = if !raw_guild_name.trim().is_empty() {
        raw_guild_name
    } else if !fallback_group_name.trim().is_empty() {
        fallback_group_name.to_string()
    } else {
        "未命名公会".to_string()
    };

    let layout_tag = match (modern_header, try_v2) {
        (true, true) => "modern_v2",
        (true, false) => "modern_v1",
        (false, true) => "legacy_v2",
        (false, false) => "legacy_v1",
    };

    Ok(RawGuild {
        guild_id: guild_id.to_string(),
        guild_name,
        base_camp_ids,
        base_camp_level: base_camp_level_i32 as u32,
        admin_player_uid,
        players,
        layout_tag,
    })
}

/// 解析 `GroupSaveDataMap` 中 `GroupType == "EPalGroupType::Guild"` 的 `RawData`。
/// 按精确 EOF 校验依次尝试：2026+ v2 -> 2026+ v1 -> 旧版 v2 -> 旧版 v1，完全兼容 2026-07 双布局演进。
pub fn parse_guild_rawdata(raw: &[u8]) -> Result<RawGuild, ParseError> {
    let mut c = CursorReader::new(raw);
    let guild_id = c.read_guid_hex()?;
    let fallback_group_name = c.read_fstring()?;
    let handle_count = c.read_u32()? as usize;
    let handle_bytes = handle_count
        .checked_mul(32)
        .ok_or_else(|| ParseError::GvasScanFailed("Guild handle_count 溢出".to_string()))?;
    c.skip(handle_bytes)?;
    let tail = c.read_bytes(c.remaining())?;

    // 优先 2026 新版 v2，再依次回退 v1 与旧版头部
    let attempts = [(true, true), (true, false), (false, true), (false, false)];
    let mut last_err = ParseError::GvasScanFailed("Guild RawData 解析失败".to_string());
    for (modern_header, try_v2) in attempts {
        match try_parse_guild_after_handles(
            tail,
            &guild_id,
            &fallback_group_name,
            modern_header,
            try_v2,
        ) {
            Ok(g) => return Ok(g),
            Err(e) => last_err = e,
        }
    }
    Err(last_err)
}

/// 辅助：提取公会中成员 UID -> 名称映射表。
pub fn guild_member_name_map(guild: &RawGuild) -> HashMap<String, String> {
    let mut m = HashMap::new();
    for p in &guild.players {
        if !p.player_name.trim().is_empty() {
            m.insert(p.player_uid.clone(), p.player_name.clone());
        }
    }
    m
}

#[cfg(test)]
mod expedition_parse_tests {
    use super::*;

    fn push_fstring(buf: &mut Vec<u8>, s: &str) {
        let len = (s.len() + 1) as i32;
        buf.extend_from_slice(&len.to_le_bytes());
        buf.extend_from_slice(s.as_bytes());
        buf.push(0);
    }

    fn build_guid_struct_prop(name: &str, guid: [u8; 16]) -> Vec<u8> {
        let mut buf = Vec::new();
        push_fstring(&mut buf, name);
        push_fstring(&mut buf, "StructProperty");
        buf.extend_from_slice(&16i32.to_le_bytes()); // size
        buf.extend_from_slice(&0i32.to_le_bytes()); // array_index
        push_fstring(&mut buf, "Guid");
        buf.extend_from_slice(&[0u8; 16]); // struct_id
        buf.push(0); // has_property_guid = false
        buf.extend_from_slice(&guid);
        push_fstring(&mut buf, "None");
        buf
    }

    #[test]
    fn parses_non_zero_expedition_guid_as_on_expedition() {
        let guid = [
            0xE9, 0xD2, 0x0A, 0x19, 0x31, 0xB4, 0xF6, 0x4F, 0xBE, 0x22, 0xB3, 0xFB, 0x37, 0xC5,
            0xB5, 0x93,
        ];
        let payload =
            build_guid_struct_prop("MapObjectConcreteInstanceIdAssignedToExpedition", guid);
        let param = parse_save_parameter_props(&payload).expect("parse props");
        assert!(param.is_on_expedition);
    }

    #[test]
    fn treats_zero_or_absent_expedition_guid_as_not_on_expedition() {
        let zero_payload =
            build_guid_struct_prop("MapObjectConcreteInstanceIdAssignedToExpedition", [0u8; 16]);
        let param_zero = parse_save_parameter_props(&zero_payload).expect("parse zero");
        assert!(!param_zero.is_on_expedition);

        let mut empty_payload = Vec::new();
        push_fstring(&mut empty_payload, "None");
        let param_empty = parse_save_parameter_props(&empty_payload).expect("parse empty");
        assert!(!param_empty.is_on_expedition);
    }
}
