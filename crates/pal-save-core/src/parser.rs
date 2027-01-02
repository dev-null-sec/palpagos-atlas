use crate::decompress::decompress_sav;
use crate::gvas::{
    enter_map, enter_struct_array, format_ue_guid_upper, is_zero_guid, next_property,
    normalize_guid, read_byte_array, read_container_id_struct, read_gvas_header, read_prop_bool,
    read_prop_f32, read_prop_i32, read_prop_i64, read_prop_string, read_string_array,
    ue_ticks_to_iso8601, ue_to_game_coords, ue_to_pixel, CursorReader,
};
use crate::rawdata::{
    guild_member_name_map, parse_base_camp_rawdata, parse_character_container_slot_rawdata,
    parse_character_rawdata, parse_guild_lab_rawdata, parse_guild_rawdata, parse_item_slot_entry,
    parse_map_object_model_rawdata, parse_save_parameter_props, parse_worker_director_container_id,
    RawBaseCamp, RawGuild, RawSaveParameter,
};
use crate::{
    BaseCampSummary, BasePlacedObject, GuildSummary, HealthAlert, LoadedSaveParts, PalLocationRef,
    ParseError, ParseWarning, ParsedPalInstance, ParsedSaveContract, PlayerProgressSummary,
    QuestStepProgress, SaveHealthDiagnostics, SaveWorldMeta, SaveWorldOptions, SAVE_SCHEMA_VERSION,
};
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};

/// 单个玩家存档输入（对应 `Players/<PlayerGUID>.sav`）。
#[derive(Debug, Clone, Copy)]
pub struct PlayerSavInput<'a> {
    pub file_name: &'a str,
    pub bytes: &'a [u8],
}

/// 四文件离散存档输入包（所有字段均可选，缺省时通过 `LoadedSaveParts` 与 `warnings` 如实标注）。
#[derive(Debug, Clone, Default)]
pub struct SaveBundleInput<'a> {
    pub level_sav: Option<&'a [u8]>,
    pub level_meta_sav: Option<&'a [u8]>,
    pub world_option_sav: Option<&'a [u8]>,
    pub player_savs: Vec<PlayerSavInput<'a>>,
    pub global_pal_storage_sav: Option<&'a [u8]>,
}

#[derive(Debug, Default)]
struct ParsedLevelMeta {
    world_name: Option<String>,
    host_player_name: Option<String>,
    host_player_level: Option<u32>,
    in_game_day: Option<u32>,
    timestamp_iso: Option<String>,
}

#[derive(Debug, Default)]
struct ParsedWorldOption {
    base_camp_worker_max_num: Option<u32>,
    pal_egg_default_hatching_time_hours: Option<f32>,
    world_options: SaveWorldOptions,
}

#[derive(Debug)]
struct ParsedPlayerFile {
    summary: PlayerProgressSummary,
    otomo_container_id: Option<String>,
    pal_storage_container_id: Option<String>,
    inventory_container_ids: Vec<String>,
    completed_quests: Vec<String>,
    ordered_quests: Vec<String>,
}

#[derive(Debug)]
struct RawCharEntry {
    key_player_uid: Option<String>,
    instance_id: String,
    param: RawSaveParameter,
    group_id: Option<String>,
}

#[derive(Debug)]
struct ContainerSlotLoc {
    container_id: String,
    slot_index: u32,
    slot_player_uid: Option<String>,
}

#[derive(Debug, Default)]
struct ParsedLevelData {
    compression: &'static str,
    uncompressed_bytes: usize,
    timestamp_iso: Option<String>,
    saved_using_mod: bool,
    game_time_ticks: Option<i64>,
    characters: Vec<RawCharEntry>,
    container_slot_counts: HashMap<String, usize>,
    /// `instance_id -> ContainerSlotLoc`
    pal_container_index: HashMap<String, ContainerSlotLoc>,
    base_camps: Vec<RawBaseCamp>,
    /// `worker_container_id -> base_camp_id`
    worker_container_to_base: HashMap<String, String>,
    guilds: Vec<RawGuild>,
    /// `base_camp_id -> BaseCampObjectAgg`
    base_objects: HashMap<String, BaseCampObjectAgg>,
    /// `item_container_id -> base_camp_id`
    item_container_to_base: HashMap<String, String>,
    /// `item_container_id -> guild_id`（公会共享箱 GuildItemStorage）
    guild_storage_container_to_guild: HashMap<String, String>,
    /// `item_container_id -> Vec<Blueprint_* static_id>`
    blueprint_items_by_container: HashMap<String, Vec<String>>,
    /// `item_container_id -> (item_static_id -> total_stack_count)`（全部非设计图物品）
    item_counts_by_container: HashMap<String, BTreeMap<String, u32>>,
    /// `guild_id -> (research_id -> work_amount)`（仅非零研究条目）
    guild_lab_progress: HashMap<String, BTreeMap<String, f32>>,
    /// `guild_id -> current_lab_research_id`
    guild_current_lab_research: HashMap<String, String>,
    map_object_count: usize,
    dynamic_dropped_item_count: usize,
}

#[derive(Debug, Default)]
struct BaseCampObjectAgg {
    facilities: Vec<BasePlacedObject>,
    pal_bed_count: u32,
    hot_spring_count: u32,
    food_box_count: u32,
}

fn default_player_summary(player_uid: String) -> PlayerProgressSummary {
    PlayerProgressSummary {
        player_uid,
        nickname: String::new(),
        level: 1,
        technology_points: 0,
        ancient_technology_points: 0,
        unlocked_recipes: Vec::new(),
        relic_possess_num: 0,
        obtained_relic_guids: Vec::new(),
        unlocked_fast_travel_guids: Vec::new(),
        obtained_note_ids: Vec::new(),
        defeated_boss_ids: Vec::new(),
        quest_progress: HashMap::new(),
        pal_capture_counts: HashMap::new(),
        owned_schematic_item_ids: Vec::new(),
        inventory_item_counts: BTreeMap::new(),
        guild_id: None,
    }
}

fn is_structural_or_noise_object(object_id: &str) -> bool {
    let prefixes = [
        "Stone_",
        "Wood_",
        "Wooden_",
        "Metal_",
        "Glass_",
        "Japanese_",
        "DefenseWall",
        "DamagableRock",
        "CommonDropItem",
        "PickupItem_",
    ];
    if prefixes.iter().any(|p| object_id.starts_with(p)) {
        return true;
    }
    matches!(
        object_id,
        "Lamp" | "Signboard" | "Torch" | "WallTorch" | "Lantern" | "CeilingLamp"
    )
}

fn is_world_tree_ue_coords(world_x: f64, world_y: f64) -> bool {
    world_x.is_finite()
        && world_y.is_finite()
        && (347_000.0..=690_000.0).contains(&world_x)
        && (-819_000.0..=-476_000.0).contains(&world_y)
}

fn base_camp_ue_to_pixel(world_x: f64, world_y: f64) -> (f32, f32) {
    if is_world_tree_ue_coords(world_x, world_y) {
        // 与前端世界树子图层 T_TreeMap 官方边界保持一致
        let u = (world_y + 818_197.0) / 341_797.0;
        let v = (689_148.5 - world_x) / 341_797.0;
        let px = (u * 2048.0).clamp(0.0, 2048.0);
        let py = (v * 2048.0).clamp(0.0, 2048.0);
        return (
            ((px * 10.0).round() / 10.0) as f32,
            ((py * 10.0).round() / 10.0) as f32,
        );
    }
    ue_to_pixel(world_x, world_y)
}

fn is_pal_bed(object_id: &str) -> bool {
    object_id.contains("PalBed") && !object_id.contains("PlayerBed")
}

fn is_hot_spring(object_id: &str) -> bool {
    object_id == "Spa"
        || object_id.starts_with("Spa2")
        || object_id.starts_with("Spa3")
        || object_id.starts_with("Spa_")
        || object_id.starts_with("Ancient_Spa")
        || object_id.starts_with("AncientSpa")
        || object_id.contains("HotSpring")
}

fn is_food_box(object_id: &str) -> bool {
    object_id.contains("FoodBox")
}

fn parse_level_meta(
    bytes: &[u8],
    warnings: &mut Vec<ParseWarning>,
) -> Result<(ParsedLevelMeta, &'static str, usize), ParseError> {
    let dec = decompress_sav(bytes)?;
    warnings.extend(dec.warnings);
    let mut r = CursorReader::new(&dec.gvas_bytes);
    let _hdr = read_gvas_header(&mut r)?;
    let mut meta = ParsedLevelMeta::default();

    while let Some(prop) = next_property(&mut r)? {
        match prop.name.as_str() {
            "Timestamp" if prop.payload.len() >= 8 => {
                if let Ok(ticks) = CursorReader::new(prop.payload).read_i64() {
                    meta.timestamp_iso = ue_ticks_to_iso8601(ticks);
                }
            }
            "SaveData" => {
                let mut sc = CursorReader::new(prop.payload);
                while let Some(sp) = next_property(&mut sc)? {
                    match sp.name.as_str() {
                        "WorldName" => {
                            if let Ok(s) = read_prop_string(&sp) {
                                if !s.trim().is_empty() {
                                    meta.world_name = Some(s);
                                }
                            }
                        }
                        "HostPlayerName" => {
                            if let Ok(s) = read_prop_string(&sp) {
                                if !s.trim().is_empty() {
                                    meta.host_player_name = Some(s);
                                }
                            }
                        }
                        "HostPlayerLevel" => {
                            if let Ok(v) = read_prop_i32(&sp) {
                                meta.host_player_level = Some(v.max(1) as u32);
                            }
                        }
                        "InGameDay" => {
                            if let Ok(v) = read_prop_i32(&sp) {
                                meta.in_game_day = Some(v.max(0) as u32);
                            }
                        }
                        _ => {}
                    }
                }
            }
            _ => {}
        }
    }

    Ok((meta, dec.compression, dec.gvas_bytes.len()))
}

fn parse_world_option(
    bytes: &[u8],
    warnings: &mut Vec<ParseWarning>,
) -> Result<(ParsedWorldOption, &'static str, usize), ParseError> {
    let dec = decompress_sav(bytes)?;
    warnings.extend(dec.warnings);
    let mut r = CursorReader::new(&dec.gvas_bytes);
    let _hdr = read_gvas_header(&mut r)?;
    let mut opt = ParsedWorldOption::default();

    while let Some(prop) = next_property(&mut r)? {
        if prop.name != "OptionWorldData" {
            continue;
        }
        let mut oc = CursorReader::new(prop.payload);
        while let Some(op) = next_property(&mut oc)? {
            if op.name != "Settings" {
                continue;
            }
            let mut sc = CursorReader::new(op.payload);
            while let Some(sp) = next_property(&mut sc)? {
                let round2_nonneg = |v: f32| -> Option<f32> {
                    if !v.is_finite() || v < 0.0 {
                        return None;
                    }
                    let rounded = (((v as f64) * 100.0).round() / 100.0) as f32;
                    rounded.is_finite().then_some(rounded)
                };
                match sp.name.as_str() {
                    "BaseCampWorkerMaxNum" => {
                        if let Ok(v) = read_prop_i32(&sp) {
                            if v > 0 {
                                opt.base_camp_worker_max_num = Some(v as u32);
                            }
                        }
                    }
                    "PalEggDefaultHatchingTime" => {
                        if let Ok(v) = read_prop_f32(&sp) {
                            opt.pal_egg_default_hatching_time_hours = round2_nonneg(v);
                        }
                    }
                    "ExpRate" => {
                        if let Ok(v) = read_prop_f32(&sp) {
                            opt.world_options.exp_rate = round2_nonneg(v);
                        }
                    }
                    "PalCaptureRate" => {
                        if let Ok(v) = read_prop_f32(&sp) {
                            opt.world_options.pal_capture_rate = round2_nonneg(v);
                        }
                    }
                    "PalSpawnNumRate" => {
                        if let Ok(v) = read_prop_f32(&sp) {
                            opt.world_options.pal_spawn_num_rate = round2_nonneg(v);
                        }
                    }
                    "CollectionDropRate" => {
                        if let Ok(v) = read_prop_f32(&sp) {
                            opt.world_options.collection_drop_rate = round2_nonneg(v);
                        }
                    }
                    "EnemyDropItemRate" => {
                        if let Ok(v) = read_prop_f32(&sp) {
                            opt.world_options.enemy_drop_item_rate = round2_nonneg(v);
                        }
                    }
                    "DeathPenalty" => {
                        if let Ok(s) = read_prop_string(&sp) {
                            let clean = s.rsplit("::").next().unwrap_or(&s).trim().to_string();
                            if !clean.is_empty() {
                                opt.world_options.death_penalty = Some(clean);
                            }
                        }
                    }
                    "bEnableInvaderEnemy" => {
                        if let Some(v) = read_prop_bool(&sp) {
                            opt.world_options.enable_invader_enemy = Some(v);
                        }
                    }
                    "BaseCampMaxNumInGuild" => {
                        if let Ok(v) = read_prop_i32(&sp) {
                            if v > 0 {
                                opt.world_options.base_camp_max_num_in_guild = Some(v as u32);
                            }
                        }
                    }
                    "DayTimeSpeedRate" => {
                        if let Ok(v) = read_prop_f32(&sp) {
                            opt.world_options.day_time_speed_rate = round2_nonneg(v);
                        }
                    }
                    "NightTimeSpeedRate" => {
                        if let Ok(v) = read_prop_f32(&sp) {
                            opt.world_options.night_time_speed_rate = round2_nonneg(v);
                        }
                    }
                    "PalStaminaDecreaceRate" => {
                        if let Ok(v) = read_prop_f32(&sp) {
                            opt.world_options.pal_stamina_decrease_rate = round2_nonneg(v);
                        }
                    }
                    "PalStomachDecreaceRate" => {
                        if let Ok(v) = read_prop_f32(&sp) {
                            opt.world_options.pal_stomach_decrease_rate = round2_nonneg(v);
                        }
                    }
                    "bAllowClientMod" => {
                        if let Some(v) = read_prop_bool(&sp) {
                            opt.world_options.allow_client_mod = Some(v);
                        }
                    }
                    _ => {}
                }
            }
        }
    }

    Ok((opt, dec.compression, dec.gvas_bytes.len()))
}

fn read_name_bool_map_true_keys(payload: &[u8]) -> Result<Vec<String>, ParseError> {
    let mut c = CursorReader::new(payload);
    let _reserved = c.read_i32()?;
    let count = c.read_u32()? as usize;
    if count > c.remaining() / 5 {
        return Err(ParseError::GvasScanFailed(format!(
            "Name->Bool Map count={count} 超出剩余字节上界 ({})",
            c.remaining()
        )));
    }
    let mut out = Vec::new();
    for _ in 0..count {
        if c.is_eof() {
            break;
        }
        let k = c.read_fstring()?;
        let v = c.read_u8()? != 0;
        if v && !k.is_empty() && k != "None" {
            out.push(k);
        }
    }
    Ok(out)
}

fn read_name_int_map(payload: &[u8]) -> Result<HashMap<String, i32>, ParseError> {
    let mut c = CursorReader::new(payload);
    let _reserved = c.read_i32()?;
    let count = c.read_u32()? as usize;
    if count > c.remaining() / 8 {
        return Err(ParseError::GvasScanFailed(format!(
            "Name->Int Map count={count} 超出剩余字节上界 ({})",
            c.remaining()
        )));
    }
    let mut out = HashMap::with_capacity(count.min(4096));
    for _ in 0..count {
        if c.is_eof() {
            break;
        }
        let k = c.read_fstring()?;
        let v = c.read_i32()?;
        if !k.is_empty() && k != "None" {
            out.insert(k, v);
        }
    }
    Ok(out)
}

/// 将 1.0/1.1 玩家已通关高塔、已完成/进行中任务映射至前端 `game_data.json` 的 `questChains` ID。
fn build_quest_progress(
    defeated_bosses: &HashSet<String>,
    completed_quests: &[String],
    ordered_quests: &[String],
) -> HashMap<String, QuestStepProgress> {
    let completed_set: HashSet<&str> = completed_quests.iter().map(|s| s.as_str()).collect();
    let ordered_set: HashSet<&str> = ordered_quests.iter().map(|s| s.as_str()).collect();
    let mut map: HashMap<String, QuestStepProgress> = HashMap::new();

    // 8 位高塔首领招募与觉醒支线（键名与 public/data/game/game_data.json 完全对齐）
    let tower_chains: &[(&str, &[&str], &[&str])] = &[
        (
            "Sub_TowerBossAwaken_GrassBoss",
            &["GrassBoss", "Tower_Grass"],
            &["Sub_TowerBossAwaken_GrassBoss"],
        ),
        (
            "Sub_TowerBossAwaken_Lily",
            &["Lily", "ForestBoss", "Tower_Forest"],
            &["Sub_TowerBossAwaken_Lily"],
        ),
        (
            "Sub_TowerBossAwaken_ElectricBoss",
            &["ElectricBoss", "Tower_Electric"],
            &["Sub_TowerBossAwaken_ElectricBoss"],
        ),
        (
            "Sub_TowerBossAwaken_DesertBoss",
            &["DesertBoss", "Tower_Desert"],
            &["Sub_TowerBossAwaken_DesertBoss"],
        ),
        (
            "Sub_TowerBossAwaken_SnowBoss",
            &["SnowBoss", "SnowyMountainBoss", "Tower_Snow"],
            &["Sub_TowerBossAwaken_SnowBoss"],
        ),
        (
            "Sub_TowerBossAwaken_SakurajimaBoss",
            &["SakurajimaBoss", "Tower_Sakurajima"],
            &["Sub_TowerBossAwaken_SakurajimaBoss"],
        ),
        (
            "Sub_TowerBossAwaken_VikingBoss",
            &["VikingBoss", "Tower_Viking"],
            &["Sub_TowerBossAwaken_VikingBoss"],
        ),
        (
            "Sub_TowerBossAwaken_SorajimaBoss",
            &["SorajimaBoss", "Tower_Sorajima"],
            &["Sub_TowerBossAwaken_SorajimaBoss"],
        ),
    ];

    for (chain_id, boss_aliases, quest_steps) in tower_chains {
        let mut done_steps = Vec::new();
        let boss_defeated = boss_aliases.iter().any(|b| defeated_bosses.contains(*b));
        if boss_defeated {
            done_steps.push("defeat_tower".to_string());
        }
        let mut any_ordered = false;
        let mut all_quest_steps_done = !quest_steps.is_empty();
        for step in *quest_steps {
            if completed_set.contains(*step) {
                done_steps.push((*step).to_string());
            } else {
                all_quest_steps_done = false;
                if ordered_set.contains(*step) {
                    any_ordered = true;
                }
            }
        }
        let status = if all_quest_steps_done {
            "completed"
        } else if !done_steps.is_empty() || any_ordered {
            "in_progress"
        } else {
            "not_started"
        };
        if status != "not_started" {
            map.insert(
                (*chain_id).to_string(),
                QuestStepProgress {
                    status: status.to_string(),
                    completed_step_ids: done_steps,
                },
            );
        }
    }

    // 世界树「遗失的记忆」& 终局龙主线
    let wt_steps = [
        "Main_ReachWorldTree",
        "Main_DefeatWorldTreeMiddleBoss",
        "Main_DefeatWorldTreeDragon",
        "Sub_BossRejoin_WorldTreeDragon",
    ];
    let mut wt_done = Vec::new();
    let mut wt_ordered = false;
    for step in wt_steps {
        if completed_set.contains(step) {
            wt_done.push(step.to_string());
        } else if ordered_set.contains(step) {
            wt_ordered = true;
        }
    }
    if !wt_done.is_empty() || wt_ordered {
        let status = if wt_done.len() == wt_steps.len() {
            "completed"
        } else {
            "in_progress"
        };
        map.insert(
            "WorldTree_Main_LostMemory".to_string(),
            QuestStepProgress {
                status: status.to_string(),
                completed_step_ids: wt_done,
            },
        );
    }

    map
}

fn parse_player_sav(
    input: &PlayerSavInput<'_>,
    warnings: &mut Vec<ParseWarning>,
) -> Result<(ParsedPlayerFile, &'static str, usize), ParseError> {
    let dec = decompress_sav(input.bytes)?;
    warnings.extend(dec.warnings);
    let mut r = CursorReader::new(&dec.gvas_bytes);
    let _hdr = read_gvas_header(&mut r)?;

    let base_name = input
        .file_name
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or(input.file_name);
    let fallback_uid = base_name
        .strip_suffix(".sav")
        .or_else(|| base_name.strip_suffix(".SAV"))
        .map(normalize_guid)
        .filter(|s| s.len() == 32)
        .unwrap_or_default();

    let mut pf = ParsedPlayerFile {
        summary: default_player_summary(fallback_uid),
        otomo_container_id: None,
        pal_storage_container_id: None,
        inventory_container_ids: Vec::new(),
        completed_quests: Vec::new(),
        ordered_quests: Vec::new(),
    };
    let mut defeated_set: BTreeSet<String> = BTreeSet::new();

    while let Some(root) = next_property(&mut r)? {
        if root.name != "SaveData" {
            continue;
        }
        let mut sc = CursorReader::new(root.payload);
        while let Some(prop) = next_property(&mut sc)? {
            match prop.name.as_str() {
                "PlayerUId" if prop.payload.len() == 16 => {
                    if let Ok(raw) = CursorReader::new(prop.payload).read_guid_raw() {
                        if !is_zero_guid(&raw) {
                            pf.summary.player_uid = format_ue_guid_upper(&raw);
                        }
                    }
                }
                "OtomoCharacterContainerId" => {
                    pf.otomo_container_id = read_container_id_struct(prop.payload);
                }
                "PalStorageContainerId" => {
                    pf.pal_storage_container_id = read_container_id_struct(prop.payload);
                }
                "InventoryInfo" => {
                    let mut ic = CursorReader::new(prop.payload);
                    while let Ok(Some(ip)) = next_property(&mut ic) {
                        if ip.name.ends_with("ContainerId") {
                            if let Some(cid) = read_container_id_struct(ip.payload) {
                                pf.inventory_container_ids.push(cid);
                            }
                        }
                    }
                }
                "TechnologyPoint" => {
                    if let Ok(v) = read_prop_i32(&prop) {
                        pf.summary.technology_points = v;
                    }
                }
                "bossTechnologyPoint" => {
                    if let Ok(v) = read_prop_i32(&prop) {
                        pf.summary.ancient_technology_points = v;
                    }
                }
                "UnlockedRecipeTechnologyNames" => {
                    if let Ok(arr) = read_string_array(&prop) {
                        pf.summary.unlocked_recipes = arr;
                    }
                }
                "CompletedQuestArray_FullRelease" | "CompletedQuestArray" => {
                    if let Ok(arr) = read_string_array(&prop) {
                        pf.completed_quests.extend(arr);
                    }
                }
                "OrderedQuestArray_FullRelease" | "OrderedQuestArray" => {
                    if let Ok((_st, count, mut qc)) = enter_struct_array(&prop) {
                        'ordered_quests: for _ in 0..count {
                            if qc.is_eof() {
                                break;
                            }
                            loop {
                                match next_property(&mut qc) {
                                    Ok(Some(qp)) => {
                                        if qp.name == "QuestName" {
                                            if let Ok(name) = read_prop_string(&qp) {
                                                if !name.is_empty() && name != "None" {
                                                    pf.ordered_quests.push(name);
                                                }
                                            }
                                        }
                                    }
                                    Ok(None) => break,
                                    Err(_) => break 'ordered_quests,
                                }
                            }
                        }
                    }
                }
                "RecordData" => {
                    let mut rc = CursorReader::new(prop.payload);
                    let mut obtained_relics: BTreeSet<String> = BTreeSet::new();
                    let mut has_relic_possess_num = false;
                    let mut relic_possess_map_capture: Option<i32> = None;
                    let mut relic_possess_map_sum: i32 = 0;
                    while let Some(rp) = next_property(&mut rc)? {
                        match rp.name.as_str() {
                            "RelicPossessNum" => {
                                if let Ok(v) = read_prop_i32(&rp) {
                                    pf.summary.relic_possess_num = v;
                                    has_relic_possess_num = true;
                                }
                            }
                            "RelicPossessNumMap" => {
                                if let Ok(map) = read_name_int_map(rp.payload) {
                                    for (k, v) in map {
                                        if k.ends_with("::CapturePower") || k == "CapturePower" {
                                            relic_possess_map_capture = Some(v);
                                        }
                                        relic_possess_map_sum =
                                            relic_possess_map_sum.saturating_add(v.max(0));
                                    }
                                }
                            }
                            "RelicObtainForInstanceFlag" => {
                                if let Ok(keys) = read_name_bool_map_true_keys(rp.payload) {
                                    for k in keys {
                                        obtained_relics.insert(normalize_guid(&k));
                                    }
                                }
                            }
                            "RelicObtainForInstanceFlagByType" => {
                                if let Ok((_st, count, mut ac)) = enter_struct_array(&rp) {
                                    'relic_by_type: for _ in 0..count {
                                        if ac.is_eof() {
                                            break;
                                        }
                                        loop {
                                            match next_property(&mut ac) {
                                                Ok(Some(ep)) => {
                                                    if ep.name == "Flags" {
                                                        if let Ok(keys) =
                                                            read_name_bool_map_true_keys(ep.payload)
                                                        {
                                                            for k in keys {
                                                                obtained_relics
                                                                    .insert(normalize_guid(&k));
                                                            }
                                                        }
                                                    }
                                                }
                                                Ok(None) => break,
                                                Err(_) => break 'relic_by_type,
                                            }
                                        }
                                    }
                                }
                            }
                            "FastTravelPointUnlockFlag" => {
                                if let Ok(keys) = read_name_bool_map_true_keys(rp.payload) {
                                    pf.summary.unlocked_fast_travel_guids =
                                        keys.into_iter().map(|k| normalize_guid(&k)).collect();
                                }
                            }
                            "NoteObtainForInstanceFlag" => {
                                if let Ok(keys) = read_name_bool_map_true_keys(rp.payload) {
                                    pf.summary.obtained_note_ids = keys;
                                }
                            }
                            "PalCaptureCount" => {
                                if let Ok(map) = read_name_int_map(rp.payload) {
                                    pf.summary.pal_capture_counts = map;
                                }
                            }
                            "NormalBossDefeatFlag" => {
                                if let Ok(keys) = read_name_bool_map_true_keys(rp.payload) {
                                    for k in keys {
                                        defeated_set.insert(k);
                                    }
                                }
                            }
                            "TowerBossDefeatFlag" => {
                                if let Ok(keys) = read_name_bool_map_true_keys(rp.payload) {
                                    for k in keys {
                                        let stripped =
                                            k.strip_prefix("BOSS_BATTLE_NAME_").unwrap_or(&k);
                                        defeated_set.insert(stripped.to_string());
                                        // 1.1 高塔招募契约中 ForestBoss 对应莉莉 (Lily)
                                        if stripped == "ForestBoss" {
                                            defeated_set.insert("Lily".to_string());
                                        }
                                    }
                                }
                            }
                            _ => {}
                        }
                    }
                    if !obtained_relics.is_empty() {
                        pf.summary.obtained_relic_guids = obtained_relics.into_iter().collect();
                    }
                    if !has_relic_possess_num {
                        if let Some(cap) = relic_possess_map_capture {
                            pf.summary.relic_possess_num = cap;
                        } else if relic_possess_map_sum > 0 {
                            pf.summary.relic_possess_num = relic_possess_map_sum;
                        }
                    }
                }
                _ => {}
            }
        }
    }

    // 主线已完成任务中也可反推高塔击败记录
    let quest_to_boss = [
        ("Main_DefeatGrassBoss", "GrassBoss"),
        ("Main_DefeatForestBoss", "Lily"),
        ("Main_DefeatVolcanoBoss", "ElectricBoss"),
        ("Main_DefeatDesertBoss", "DesertBoss"),
        ("Main_DefeatSnowyMountainBoss", "SnowBoss"),
        ("Main_DefeatSakurajimaBoss", "SakurajimaBoss"),
        ("Main_DefeatVikingBoss", "VikingBoss"),
        ("Main_DefeatSorajimaBoss", "SorajimaBoss"),
    ];
    for (q, boss) in quest_to_boss {
        if pf.completed_quests.iter().any(|x| x == q) {
            defeated_set.insert(boss.to_string());
        }
    }

    let defeated_hash: HashSet<String> = defeated_set.iter().cloned().collect();
    pf.summary.defeated_boss_ids = defeated_set.into_iter().collect();
    pf.summary.quest_progress =
        build_quest_progress(&defeated_hash, &pf.completed_quests, &pf.ordered_quests);

    Ok((pf, dec.compression, dec.gvas_bytes.len()))
}

fn parse_global_pal_storage(
    bytes: &[u8],
    default_owner_uid: Option<&str>,
    default_guild_id: Option<&str>,
    player_to_guild: &HashMap<String, String>,
    warnings: &mut Vec<ParseWarning>,
) -> Result<(Vec<ParsedPalInstance>, &'static str, usize), ParseError> {
    let dec = decompress_sav(bytes)?;
    warnings.extend(dec.warnings);
    let mut r = CursorReader::new(&dec.gvas_bytes);
    let _hdr = read_gvas_header(&mut r)?;
    let mut pals = Vec::new();

    while let Some(root) = next_property(&mut r)? {
        if root.name != "SaveParameterArray" {
            continue;
        }
        let (_st, count, mut sc) = enter_struct_array(&root)?;
        for slot_idx in 0..count {
            if sc.is_eof() {
                break;
            }
            let mut param_opt: Option<RawSaveParameter> = None;
            let mut inst_id = String::new();
            let mut owner_from_inst: Option<String> = None;

            while let Some(sp) = next_property(&mut sc)? {
                match sp.name.as_str() {
                    "SaveParameter" => {
                        if let Ok(p) = parse_save_parameter_props(sp.payload) {
                            if !p.species_id.is_empty() {
                                param_opt = Some(p);
                            }
                        }
                    }
                    "InstanceId" => {
                        let mut ic = CursorReader::new(sp.payload);
                        while let Ok(Some(ip)) = next_property(&mut ic) {
                            if ip.name == "InstanceId" && ip.payload.len() == 16 {
                                if let Ok(raw) = CursorReader::new(ip.payload).read_guid_raw() {
                                    if !is_zero_guid(&raw) {
                                        inst_id = format_ue_guid_upper(&raw);
                                    }
                                }
                            } else if ip.name == "PlayerUId" && ip.payload.len() == 16 {
                                if let Ok(raw) = CursorReader::new(ip.payload).read_guid_raw() {
                                    if !is_zero_guid(&raw) {
                                        owner_from_inst = Some(format_ue_guid_upper(&raw));
                                    }
                                }
                            }
                        }
                    }
                    _ => {}
                }
            }

            if let Some(p) = param_opt {
                if p.is_player || p.species_id.is_empty() {
                    continue;
                }
                let final_inst_id = if !inst_id.is_empty() {
                    inst_id
                } else {
                    format!("GPS_SLOT_{slot_idx:04}")
                };
                let box_page = (slot_idx as u32) / 30 + 1;
                let box_slot = (slot_idx as u32) % 30 + 1;

                let owner_uid = p
                    .owner_player_uid
                    .or(owner_from_inst)
                    .or_else(|| default_owner_uid.map(str::to_string));
                let resolved_guild_id = owner_uid
                    .as_deref()
                    .and_then(|u| player_to_guild.get(u).cloned())
                    .or_else(|| default_guild_id.map(str::to_string));

                pals.push(ParsedPalInstance {
                    instance_id: final_inst_id,
                    species_id: p.species_id,
                    nickname: p.nickname,
                    level: p.level,
                    gender: p.gender,
                    condensation_star: p.condensation_star,
                    awakening_tier: p.awakening_tier,
                    is_mutated: p.is_mutated,
                    mutation_tag: p.mutation_tag,
                    is_lucky: p.is_lucky,
                    is_boss: p.is_boss,
                    favorite_index: p.favorite_index,
                    is_on_expedition: false,
                    ivs: p.ivs,
                    equipped_active_skills: p.equipped_active_skills,
                    passive_ids: p.passive_ids,
                    work_suitability_bonus: (!p.work_suitability_bonus.is_empty())
                        .then_some(p.work_suitability_bonus),
                    san: p.san,
                    hunger: p.hunger,
                    owner_player_uid: owner_uid,
                    guild_id: resolved_guild_id,
                    location: PalLocationRef {
                        kind: "global_storage".to_string(),
                        base_camp_id: None,
                        box_page: Some(box_page),
                        box_slot: Some(box_slot),
                        container_id: Some("GlobalPalStorage".to_string()),
                    },
                });
            }
        }
    }

    Ok((pals, dec.compression, dec.gvas_bytes.len()))
}

/// `Level.sav` 线性游标白名单扫描器：
/// 直接按 GVAS `size` O(1) 跳过 `FoliageGridSaveDataMap`、`MapObjectSpawnerInStageSaveData` 等无关大块，
/// 仅解码 7 个白名单业务块及轻量 `GameTimeSaveData`。
fn parse_level_sav(
    bytes: &[u8],
    warnings: &mut Vec<ParseWarning>,
) -> Result<ParsedLevelData, ParseError> {
    let dec = decompress_sav(bytes)?;
    warnings.extend(dec.warnings);
    let mut r = CursorReader::new(&dec.gvas_bytes);
    let _hdr = read_gvas_header(&mut r)?;

    let mut out = ParsedLevelData {
        compression: dec.compression,
        uncompressed_bytes: dec.gvas_bytes.len(),
        ..Default::default()
    };

    while let Some(root) = next_property(&mut r)? {
        match root.name.as_str() {
            "Timestamp" if root.payload.len() >= 8 => {
                if let Ok(ticks) = CursorReader::new(root.payload).read_i64() {
                    out.timestamp_iso = ue_ticks_to_iso8601(ticks);
                }
            }
            "bSavedUsingMod" => {
                if let Some(v) = read_prop_bool(&root) {
                    out.saved_using_mod = v;
                }
            }
            "worldSaveData" => {
                let mut w = CursorReader::new(root.payload);
                while let Some(prop) = next_property(&mut w)? {
                    match prop.name.as_str() {
                        // 白名单 1：全部帕鲁与玩家实体
                        "CharacterSaveParameterMap" => {
                            let (count, mut c) = enter_map(&prop)?;
                            out.characters.reserve(count.min(4096));
                            for _ in 0..count {
                                if c.is_eof() {
                                    break;
                                }
                                let mut key_player_uid = None;
                                let mut instance_id = String::new();
                                let mut entry_err: Option<ParseError> = None;
                                loop {
                                    match next_property(&mut c) {
                                        Ok(Some(kp)) => {
                                            if kp.name == "PlayerUId" && kp.payload.len() == 16 {
                                                if let Ok(raw) =
                                                    CursorReader::new(kp.payload).read_guid_raw()
                                                {
                                                    if !is_zero_guid(&raw) {
                                                        key_player_uid =
                                                            Some(format_ue_guid_upper(&raw));
                                                    }
                                                }
                                            } else if kp.name == "InstanceId"
                                                && kp.payload.len() == 16
                                            {
                                                if let Ok(gid) =
                                                    CursorReader::new(kp.payload).read_guid_hex()
                                                {
                                                    instance_id = gid;
                                                }
                                            }
                                        }
                                        Ok(None) => break,
                                        Err(e) => {
                                            entry_err = Some(e);
                                            break;
                                        }
                                    }
                                }
                                if let Some(e) = entry_err {
                                    warnings.push(ParseWarning {
                                        code: "CHAR_RAWDATA_SKIP".to_string(),
                                        message: format!(
                                            "CharacterSaveParameterMap 键记录损坏，已保留先前实体并中止该表后续扫描: {e}"
                                        ),
                                        recoverable: true,
                                    });
                                    break;
                                }
                                let mut raw_slice: Option<&[u8]> = None;
                                let mut raw_read_err: Option<ParseError> = None;
                                loop {
                                    match next_property(&mut c) {
                                        Ok(Some(vp)) => {
                                            if vp.name == "RawData" {
                                                match read_byte_array(&vp) {
                                                    Ok(rb) => raw_slice = Some(rb),
                                                    Err(e) => raw_read_err = Some(e),
                                                }
                                            }
                                        }
                                        Ok(None) => break,
                                        Err(e) => {
                                            entry_err = Some(e);
                                            break;
                                        }
                                    }
                                }
                                if let Some(e) = entry_err {
                                    warnings.push(ParseWarning {
                                        code: "CHAR_RAWDATA_SKIP".to_string(),
                                        message: format!(
                                            "角色记录 ({instance_id}) 属性流损坏，已保留先前实体并中止该表后续扫描: {e}"
                                        ),
                                        recoverable: true,
                                    });
                                    break;
                                }
                                if let Some(e) = raw_read_err {
                                    warnings.push(ParseWarning {
                                        code: "CHAR_RAWDATA_SKIP".to_string(),
                                        message: format!(
                                            "跳过一条 RawData 长度异常的角色记录 ({instance_id}): {e}"
                                        ),
                                        recoverable: true,
                                    });
                                    continue;
                                }
                                if let Some(raw) = raw_slice {
                                    match parse_character_rawdata(raw) {
                                        Ok(rec) => out.characters.push(RawCharEntry {
                                            key_player_uid,
                                            instance_id,
                                            param: rec.param,
                                            group_id: rec.group_id,
                                        }),
                                        Err(e) => warnings.push(ParseWarning {
                                            code: "CHAR_RAWDATA_SKIP".to_string(),
                                            message: format!(
                                                "跳过一条无法解码的角色记录 ({instance_id}): {e}"
                                            ),
                                            recoverable: true,
                                        }),
                                    }
                                }
                            }
                        }

                        // 白名单 2：帕鲁槽位容器（箱内页码/格 + 随身队伍 + 据点在岗）
                        "CharacterContainerSaveData" => {
                            let (count, mut c) = enter_map(&prop)?;
                            for _ in 0..count {
                                if c.is_eof() {
                                    break;
                                }
                                let mut container_id = String::new();
                                while let Some(kp) = next_property(&mut c)? {
                                    if kp.name == "ID" && kp.payload.len() == 16 {
                                        container_id =
                                            CursorReader::new(kp.payload).read_guid_hex()?;
                                    }
                                }
                                let mut slot_total = 0usize;
                                while let Some(vp) = next_property(&mut c)? {
                                    if vp.name == "Slots" {
                                        let (_st, n, mut sc) = enter_struct_array(&vp)?;
                                        slot_total = n;
                                        for slot_idx in 0..n {
                                            if sc.is_eof() {
                                                break;
                                            }
                                            while let Some(sp) = next_property(&mut sc)? {
                                                if sp.name == "RawData" {
                                                    if let Ok(rb) = read_byte_array(&sp) {
                                                        if let Some((slot_player_uid, inst_id)) =
                                                            parse_character_container_slot_rawdata(rb)
                                                        {
                                                            out.pal_container_index.insert(
                                                                inst_id,
                                                                ContainerSlotLoc {
                                                                    container_id: container_id.clone(),
                                                                    slot_index: slot_idx as u32,
                                                                    slot_player_uid,
                                                                },
                                                            );
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                                if !container_id.is_empty() {
                                    out.container_slot_counts.insert(container_id, slot_total);
                                }
                            }
                        }

                        // 白名单 3：据点（坐标、归属公会、WorkerDirector 容器关联）
                        "BaseCampSaveData" => {
                            let (count, mut c) = enter_map(&prop)?;
                            for _ in 0..count {
                                if c.is_eof() {
                                    break;
                                }
                                let key_guid = match c.read_guid_hex() {
                                    Ok(g) => g,
                                    Err(e) => {
                                        warnings.push(ParseWarning {
                                            code: "BASECAMP_RAWDATA_SKIP".to_string(),
                                            message: format!("BaseCampSaveData 键截断，已保留先前据点: {e}"),
                                            recoverable: true,
                                        });
                                        break;
                                    }
                                };
                                let mut base_raw: Option<&[u8]> = None;
                                let mut worker_container_id: Option<String> = None;
                                while let Some(vp) = next_property(&mut c)? {
                                    match vp.name.as_str() {
                                        "RawData" => {
                                            base_raw = read_byte_array(&vp).ok();
                                        }
                                        "WorkerDirector" => {
                                            let mut wc = CursorReader::new(vp.payload);
                                            while let Ok(Some(wp)) = next_property(&mut wc) {
                                                if wp.name == "RawData" {
                                                    if let Ok(rb) = read_byte_array(&wp) {
                                                        worker_container_id =
                                                            parse_worker_director_container_id(rb);
                                                    }
                                                }
                                            }
                                        }
                                        _ => {}
                                    }
                                }
                                if let Some(rb) = base_raw {
                                    match parse_base_camp_rawdata(rb) {
                                        Ok(bc) => {
                                            if let Some(wcid) = worker_container_id {
                                                out.worker_container_to_base
                                                    .insert(wcid, bc.id.clone());
                                            }
                                            out.base_camps.push(bc);
                                        }
                                        Err(e) => warnings.push(ParseWarning {
                                            code: "BASECAMP_RAWDATA_SKIP".to_string(),
                                            message: format!("据点 {key_guid} 解码失败: {e}"),
                                            recoverable: true,
                                        }),
                                    }
                                }
                            }
                        }

                        // 白名单 4：建筑轻量扫描（仅解析归属据点的功能设施与箱子容器 ID）
                        "MapObjectSaveData" => {
                            let (_st, count, mut sc) = enter_struct_array(&prop)?;
                            out.map_object_count = count;
                            for _ in 0..count {
                                if sc.is_eof() {
                                    break;
                                }
                                let mut object_id = String::new();
                                let mut model_raw: Option<&[u8]> = None;
                                let mut is_built = true;
                                let mut item_container_id: Option<String> = None;

                                while let Some(mp) = next_property(&mut sc)? {
                                    match mp.name.as_str() {
                                        "MapObjectId" => {
                                            if let Ok(s) = read_prop_string(&mp) {
                                                object_id = s;
                                            }
                                        }
                                        "Model" => {
                                            let mut mc = CursorReader::new(mp.payload);
                                            while let Ok(Some(m2)) = next_property(&mut mc) {
                                                if m2.name == "RawData" {
                                                    model_raw = read_byte_array(&m2).ok();
                                                } else if m2.name == "BuildProcess" {
                                                    let mut bc = CursorReader::new(m2.payload);
                                                    while let Ok(Some(bp)) = next_property(&mut bc)
                                                    {
                                                        if bp.name == "RawData" {
                                                            if let Ok(br) = read_byte_array(&bp) {
                                                                if let Some(&state) = br.first() {
                                                                    is_built = state == 1;
                                                                }
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                        "ConcreteModel" => {
                                            let mut cc = CursorReader::new(mp.payload);
                                            while let Ok(Some(c2)) = next_property(&mut cc) {
                                                if c2.name == "ModuleMap" {
                                                    if let Ok((mn, mut mmc)) = enter_map(&c2) {
                                                        for _ in 0..mn {
                                                            if mmc.is_eof() {
                                                                break;
                                                            }
                                                            let Ok(mk) = mmc.read_fstring() else {
                                                                break;
                                                            };
                                                            let is_ic_mod =
                                                                mk.ends_with("ItemContainer");
                                                            while let Ok(Some(mvp)) =
                                                                next_property(&mut mmc)
                                                            {
                                                                if is_ic_mod
                                                                    && mvp.name == "RawData"
                                                                {
                                                                    if let Ok(mraw) =
                                                                        read_byte_array(&mvp)
                                                                    {
                                                                        if mraw.len() >= 16 {
                                                                            if let Ok(raw_gid) =
                                                                                CursorReader::new(
                                                                                    mraw,
                                                                                )
                                                                                .read_guid_raw()
                                                                            {
                                                                                if !is_zero_guid(
                                                                                    &raw_gid,
                                                                                ) {
                                                                                    item_container_id = Some(format_ue_guid_upper(&raw_gid));
                                                                                }
                                                                            }
                                                                        }
                                                                    }
                                                                }
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                        _ => {}
                                    }
                                }

                                if let Some(mraw) = model_raw {
                                    if let Some(model) = parse_map_object_model_rawdata(mraw) {
                                        if let Some(bc_id) = model.base_camp_id {
                                            if let Some(ic_id) = item_container_id {
                                                out.item_container_to_base
                                                    .insert(ic_id, bc_id.clone());
                                            }
                                            let agg = out.base_objects.entry(bc_id).or_default();
                                            if is_built {
                                                if is_pal_bed(&object_id) {
                                                    agg.pal_bed_count += 1;
                                                }
                                                if is_hot_spring(&object_id) {
                                                    agg.hot_spring_count += 1;
                                                }
                                                if is_food_box(&object_id) {
                                                    agg.food_box_count += 1;
                                                }
                                            }
                                            if !object_id.is_empty()
                                                && !is_structural_or_noise_object(&object_id)
                                            {
                                                let (px, py) = base_camp_ue_to_pixel(
                                                    model.world_x,
                                                    model.world_y,
                                                );
                                                agg.facilities.push(BasePlacedObject {
                                                    instance_id: model.instance_id,
                                                    object_id,
                                                    pixel_x: Some(px),
                                                    pixel_y: Some(py),
                                                    is_built,
                                                });
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        // 白名单 5：储物箱轻量扫描（同时提取 Blueprint_* 设计图与非设计图物品库存数量）
                        "ItemContainerSaveData" => {
                            let (count, mut c) = enter_map(&prop)?;
                            for _ in 0..count {
                                if c.is_eof() {
                                    break;
                                }
                                let mut cid = String::new();
                                while let Some(kp) = next_property(&mut c)? {
                                    if kp.name == "ID" && kp.payload.len() == 16 {
                                        cid = CursorReader::new(kp.payload).read_guid_hex()?;
                                    }
                                }
                                let mut bps: Vec<String> = Vec::new();
                                let mut counts: BTreeMap<String, u32> = BTreeMap::new();
                                while let Some(vp) = next_property(&mut c)? {
                                    if vp.name == "Slots" {
                                        let (_st, n, mut sc) = enter_struct_array(&vp)?;
                                        for _ in 0..n {
                                            if sc.is_eof() {
                                                break;
                                            }
                                            let mut item_id_struct: Option<&[u8]> = None;
                                            let mut stack_count: Option<i32> = None;
                                            let mut slot_raw: Option<&[u8]> = None;
                                            while let Some(sp) = next_property(&mut sc)? {
                                                if sp.name == "ItemId" {
                                                    item_id_struct = Some(sp.payload);
                                                } else if sp.name == "StackCount" {
                                                    stack_count = read_prop_i32(&sp).ok();
                                                } else if sp.name == "RawData" {
                                                    slot_raw = read_byte_array(&sp).ok();
                                                }
                                            }
                                            if let Some((static_id, qty)) = parse_item_slot_entry(
                                                item_id_struct,
                                                stack_count,
                                                slot_raw,
                                            ) {
                                                if static_id.starts_with("Blueprint_") {
                                                    bps.push(static_id);
                                                } else if qty > 0 {
                                                    counts
                                                        .entry(static_id)
                                                        .and_modify(|v| *v = v.saturating_add(qty))
                                                        .or_insert(qty);
                                                }
                                            }
                                        }
                                    }
                                }
                                if !cid.is_empty() {
                                    if !bps.is_empty() {
                                        out.blueprint_items_by_container.insert(cid.clone(), bps);
                                    }
                                    if !counts.is_empty() {
                                        out.item_counts_by_container.insert(cid, counts);
                                    }
                                }
                            }
                        }

                        // 白名单 6：公会映射（自动适配 2026-07+ v2 与旧版 v1 双布局）
                        "GroupSaveDataMap" => {
                            let (count, mut c) = enter_map(&prop)?;
                            for _ in 0..count {
                                if c.is_eof() {
                                    break;
                                }
                                let key_guid = match c.read_guid_hex() {
                                    Ok(g) => g,
                                    Err(e) => {
                                        warnings.push(ParseWarning {
                                            code: "GUILD_RAWDATA_FALLBACK".to_string(),
                                            message: format!("GroupSaveDataMap 键截断，已保留先前公会: {e}"),
                                            recoverable: true,
                                        });
                                        break;
                                    }
                                };
                                let mut gtype = String::new();
                                let mut raw_slice: Option<&[u8]> = None;
                                while let Some(vp) = next_property(&mut c)? {
                                    if vp.name == "GroupType" {
                                        gtype = read_prop_string(&vp).unwrap_or_default();
                                    } else if vp.name == "RawData" {
                                        raw_slice = read_byte_array(&vp).ok();
                                    }
                                }
                                if gtype == "EPalGroupType::Guild" {
                                    if let Some(raw) = raw_slice {
                                        match parse_guild_rawdata(raw) {
                                            Ok(g) => out.guilds.push(g),
                                            Err(e) => warnings.push(ParseWarning {
                                                code: "GUILD_RAWDATA_FALLBACK".to_string(),
                                                message: format!(
                                                    "公会 {key_guid} RawData 布局未识别，已跳过: {e}"
                                                ),
                                                recoverable: true,
                                            }),
                                        }
                                    }
                                }
                            }
                        }

                        // 轻量元数据：公会共享储物箱容器 ID 与帕鲁工作研究所进度（Lab.RawData）
                        "GuildExtraSaveDataMap" => {
                            let (count, mut c) = enter_map(&prop)?;
                            for _ in 0..count {
                                if c.is_eof() {
                                    break;
                                }
                                let guild_id = match c.read_guid_hex() {
                                    Ok(g) => g,
                                    Err(e) => {
                                        warnings.push(ParseWarning {
                                            code: "GUILD_EXTRA_SKIP".to_string(),
                                            message: format!("GuildExtraSaveDataMap 键截断，已保留先前记录: {e}"),
                                            recoverable: true,
                                        });
                                        break;
                                    }
                                };
                                while let Some(vp) = next_property(&mut c)? {
                                    if vp.name == "GuildItemStorage" {
                                        let mut gc = CursorReader::new(vp.payload);
                                        while let Ok(Some(gp)) = next_property(&mut gc) {
                                            if gp.name == "RawData" {
                                                if let Ok(rb) = read_byte_array(&gp) {
                                                    if rb.len() >= 16 {
                                                        if let Ok(raw_gid) =
                                                            CursorReader::new(rb).read_guid_raw()
                                                        {
                                                            if !is_zero_guid(&raw_gid) {
                                                                out.guild_storage_container_to_guild
                                                                    .insert(
                                                                        format_ue_guid_upper(
                                                                            &raw_gid,
                                                                        ),
                                                                        guild_id.clone(),
                                                                    );
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    } else if vp.name == "Lab" {
                                        let mut lc = CursorReader::new(vp.payload);
                                        while let Ok(Some(lp)) = next_property(&mut lc) {
                                            if lp.name == "RawData" {
                                                if let Ok(rb) = read_byte_array(&lp) {
                                                    if let Some((prog, cur)) =
                                                        parse_guild_lab_rawdata(rb)
                                                    {
                                                        if !prog.is_empty() {
                                                            out.guild_lab_progress
                                                                .insert(guild_id.clone(), prog);
                                                        }
                                                        if let Some(cur_id) = cur {
                                                            out.guild_current_lab_research
                                                                .insert(guild_id.clone(), cur_id);
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        // 白名单 7：地面掉落物仅计数（不展开完整结构体）
                        "DynamicItemSaveData" => {
                            if prop.prop_type == "MapProperty" {
                                if let Ok((cnt, _)) = enter_map(&prop) {
                                    out.dynamic_dropped_item_count = cnt;
                                }
                            } else {
                                let mut c = CursorReader::new(prop.payload);
                                if c.remaining() >= 4 {
                                    out.dynamic_dropped_item_count = c.read_u32()? as usize;
                                }
                            }
                        }

                        // 轻量元数据：未传入 LevelMeta.sav 时估算游戏天数
                        "GameTimeSaveData" => {
                            let mut gc = CursorReader::new(prop.payload);
                            while let Ok(Some(gp)) = next_property(&mut gc) {
                                if gp.name == "GameDateTimeTicks" {
                                    if let Ok(ticks) = read_prop_i64(&gp) {
                                        out.game_time_ticks = Some(ticks);
                                    }
                                }
                            }
                        }

                        // 非白名单海量块（FoliageGridSaveDataMap / MapObjectSpawnerInStageSaveData 等）
                        // next_property 已按 byte_size O(1) 步进跳过，此处零解码零分配！
                        _ => {}
                    }
                }
            }
            _ => {}
        }
    }

    Ok(out)
}

/// 统一四文件离散存档解析入口，输出严格对齐 `src/contracts/save-schema.ts` 的 `ParsedSaveContract`。
pub fn parse_save_bundle(input: &SaveBundleInput<'_>) -> Result<ParsedSaveContract, ParseError> {
    #[cfg(not(target_arch = "wasm32"))]
    let t0 = std::time::Instant::now();

    if input.level_sav.is_none()
        && input.level_meta_sav.is_none()
        && input.world_option_sav.is_none()
        && input.player_savs.is_empty()
        && input.global_pal_storage_sav.is_none()
    {
        return Err(ParseError::InvalidHeader);
    }

    let mut warnings: Vec<ParseWarning> = Vec::new();
    let mut primary_compression: &'static str = "RawGVAS";
    let mut total_uncompressed_bytes: usize = 0;

    // 1. 解析 LevelMeta.sav
    let level_meta = if let Some(bytes) = input.level_meta_sav {
        match parse_level_meta(bytes, &mut warnings) {
            Ok((meta, comp, dec_len)) => {
                primary_compression = comp;
                total_uncompressed_bytes += dec_len;
                Some(meta)
            }
            Err(e) => {
                warnings.push(ParseWarning {
                    code: "LEVEL_META_PARSE_FAILED".to_string(),
                    message: format!("LevelMeta.sav 解析失败，已回退默认值: {e}"),
                    recoverable: true,
                });
                None
            }
        }
    } else {
        None
    };

    // 2. 解析 WorldOption.sav
    let mut has_world_option = false;
    let world_option = if let Some(bytes) = input.world_option_sav {
        match parse_world_option(bytes, &mut warnings) {
            Ok((opt, comp, dec_len)) => {
                has_world_option = true;
                if primary_compression == "RawGVAS" {
                    primary_compression = comp;
                }
                total_uncompressed_bytes += dec_len;
                Some(opt)
            }
            Err(e) => {
                warnings.push(ParseWarning {
                    code: "WORLD_OPTION_PARSE_FAILED".to_string(),
                    message: format!("WorldOption.sav 解析失败: {e}"),
                    recoverable: true,
                });
                None
            }
        }
    } else {
        None
    };

    // 3. 解析 Players/*.sav
    let mut player_files_by_uid: HashMap<String, ParsedPlayerFile> = HashMap::new();
    let mut otomo_container_to_player: HashMap<String, String> = HashMap::new();
    let mut palbox_container_to_player: HashMap<String, String> = HashMap::new();
    let mut item_container_to_player: HashMap<String, String> = HashMap::new();

    for p_in in &input.player_savs {
        // 跳过 1.0/1.1 联机/专用服 Players/ 目录中的次元帕鲁箱文件 (*_dps.sav)，防止误当成玩家个人档案报错
        let lower_name = p_in.file_name.to_ascii_lowercase();
        if lower_name.ends_with("_dps.sav") {
            continue;
        }
        match parse_player_sav(p_in, &mut warnings) {
            Ok((pf, comp, dec_len)) => {
                if primary_compression == "RawGVAS" {
                    primary_compression = comp;
                }
                total_uncompressed_bytes += dec_len;
                let uid = pf.summary.player_uid.clone();
                if !uid.is_empty() {
                    if let Some(ref cid) = pf.otomo_container_id {
                        otomo_container_to_player.insert(cid.clone(), uid.clone());
                    }
                    if let Some(ref cid) = pf.pal_storage_container_id {
                        palbox_container_to_player.insert(cid.clone(), uid.clone());
                    }
                    for ic_id in &pf.inventory_container_ids {
                        item_container_to_player.insert(ic_id.clone(), uid.clone());
                    }
                    player_files_by_uid.insert(uid, pf);
                } else {
                    warnings.push(ParseWarning {
                        code: "EMPTY_PLAYER_UID".to_string(),
                        message: format!(
                            "玩家存档 {} 缺少有效的 PlayerUId，已跳过其容器归属映射以免污染其它玩家数据",
                            p_in.file_name
                        ),
                        recoverable: true,
                    });
                }
            }
            Err(e) => warnings.push(ParseWarning {
                code: "PLAYER_SAV_PARSE_FAILED".to_string(),
                message: format!("玩家存档 {} 解析失败: {e}", p_in.file_name),
                recoverable: true,
            }),
        }
    }

    // 4. 解析 Level.sav（核心线性游标扫描）
    let level_data = if let Some(bytes) = input.level_sav {
        let ld = parse_level_sav(bytes, &mut warnings)?;
        primary_compression = ld.compression;
        total_uncompressed_bytes += ld.uncompressed_bytes;
        Some(ld)
    } else {
        None
    };

    let has_level_sav = level_data.is_some();
    let has_player_sav = !player_files_by_uid.is_empty();

    if has_level_sav && !has_player_sav {
        warnings.push(ParseWarning {
            code: "MISSING_PLAYER_SAV".to_string(),
            message: "未载入 Players/*.sav：翠叶鼠雕像、传送点、12 捕计数与 1.1 任务链进度将无法统计，请补拖 Players 目录。".to_string(),
            recoverable: true,
        });
    }
    if has_level_sav && !has_world_option {
        warnings.push(ParseWarning {
            code: "MISSING_WORLD_OPTION".to_string(),
            message: "未载入 WorldOption.sav：据点最大在岗上限与孵蛋倍率未从存档读取。".to_string(),
            recoverable: true,
        });
    }

    // 5. 构建公会索引（三表联查基础：player_uid -> guild_id, base_camp_id -> level）
    let mut guilds: Vec<GuildSummary> = Vec::new();
    let mut player_to_guild: HashMap<String, String> = HashMap::new();
    let mut guild_member_names: HashMap<String, String> = HashMap::new();
    let mut base_camp_level_map: HashMap<String, u32> = HashMap::new();

    if let Some(ref ld) = level_data {
        for rg in &ld.guilds {
            let member_uids: Vec<String> = rg.players.iter().map(|p| p.player_uid.clone()).collect();
            for uid in &member_uids {
                player_to_guild.insert(uid.clone(), rg.guild_id.clone());
            }
            for (uid, name) in guild_member_name_map(rg) {
                guild_member_names.insert(uid, name);
            }
            for bc_id in &rg.base_camp_ids {
                base_camp_level_map.insert(bc_id.clone(), rg.base_camp_level);
            }
            // 汇总该公会共享储物箱内的物品数量
            let mut guild_chest_items: BTreeMap<String, u32> = BTreeMap::new();
            for (cid, counts) in &ld.item_counts_by_container {
                if ld
                    .guild_storage_container_to_guild
                    .get(cid)
                    .map(|g| g.as_str())
                    == Some(rg.guild_id.as_str())
                {
                    for (k, &v) in counts {
                        guild_chest_items
                            .entry(k.clone())
                            .and_modify(|cur| *cur = cur.saturating_add(v))
                            .or_insert(v);
                    }
                }
            }
            guilds.push(GuildSummary {
                guild_id: rg.guild_id.clone(),
                guild_name: rg.guild_name.clone(),
                admin_player_uid: rg.admin_player_uid.clone(),
                member_player_uids: member_uids,
                base_camp_ids: rg.base_camp_ids.clone(),
                lab_research_progress: ld
                    .guild_lab_progress
                    .get(&rg.guild_id)
                    .cloned()
                    .unwrap_or_default(),
                current_lab_research_id: ld
                    .guild_current_lab_research
                    .get(&rg.guild_id)
                    .cloned(),
                guild_chest_item_counts: guild_chest_items,
            });
        }
    }

    // 6. 汇总玩家实体信息（合并 Players/*.sav + Level.sav CharacterSaveParameterMap + Guild 成员表）
    let mut players_map: HashMap<String, PlayerProgressSummary> = player_files_by_uid
        .into_iter()
        .map(|(uid, pf)| (uid, pf.summary))
        .collect();

    let mut host_level_from_chars: u32 = 0;

    if let Some(ref ld) = level_data {
        for ch in &ld.characters {
            if !ch.param.is_player {
                continue;
            }
            let uid = ch
                .key_player_uid
                .clone()
                .or_else(|| ch.param.owner_player_uid.clone())
                .unwrap_or_else(|| ch.instance_id.clone());
            let entry = players_map
                .entry(uid.clone())
                .or_insert_with(|| default_player_summary(uid.clone()));
            if let Some(ref nick) = ch.param.nickname {
                if !nick.trim().is_empty() {
                    entry.nickname = nick.clone();
                }
            }
            entry.level = ch.param.level.max(entry.level);
            host_level_from_chars = host_level_from_chars.max(entry.level);
            if entry.guild_id.is_none() {
                entry.guild_id = ch
                    .group_id
                    .clone()
                    .or_else(|| player_to_guild.get(&uid).cloned());
            }
        }
    }

    // 补充公会成员名、guild_id 与个人背包设计图
    let total_players_count = players_map.len();
    for (uid, p) in players_map.iter_mut() {
        if p.guild_id.is_none() {
            p.guild_id = player_to_guild.get(uid).cloned();
        }
        if p.nickname.trim().is_empty() {
            if let Some(name) = guild_member_names.get(uid) {
                p.nickname = name.clone();
            } else if uid == "00000000000000000000000000000001" || total_players_count == 1 {
                if let Some(ref lm) = level_meta {
                    if let Some(ref hname) = lm.host_player_name {
                        p.nickname = hname.clone();
                    }
                }
            }
        }
        if p.nickname.trim().is_empty() {
            let prefix: String = uid.chars().take(8).collect();
            p.nickname = format!("Player {prefix}");
        }
    }

    // 将玩家个人背包中的设计图与物品库存分别聚合到 player
    if let Some(ref ld) = level_data {
        let mut player_bps: HashMap<String, BTreeSet<String>> = HashMap::new();
        for (cid, bps) in &ld.blueprint_items_by_container {
            if let Some(uid) = item_container_to_player.get(cid) {
                let set = player_bps.entry(uid.clone()).or_default();
                for bp in bps {
                    set.insert(bp.clone());
                }
            }
        }
        for (uid, bps) in player_bps {
            if let Some(p) = players_map.get_mut(&uid) {
                p.owned_schematic_item_ids = bps.into_iter().collect();
            }
        }

        let mut player_items: HashMap<String, BTreeMap<String, u32>> = HashMap::new();
        for (cid, counts) in &ld.item_counts_by_container {
            if let Some(uid) = item_container_to_player.get(cid) {
                let map = player_items.entry(uid.clone()).or_default();
                for (k, &v) in counts {
                    map.entry(k.clone())
                        .and_modify(|cur| *cur = cur.saturating_add(v))
                        .or_insert(v);
                }
            }
        }
        for (uid, items) in player_items {
            if let Some(p) = players_map.get_mut(&uid) {
                p.inventory_item_counts = items;
            }
        }
    }

    // 7. 构建据点列表与据点/公会共享储物箱设计图及物品库存聚合
    let mut base_camps_by_id: HashMap<String, BaseCampSummary> = HashMap::new();
    let mut base_camp_order: Vec<String> = Vec::new();
    let mut base_bps: HashMap<String, BTreeSet<String>> = HashMap::new();
    let mut base_items: HashMap<String, BTreeMap<String, u32>> = HashMap::new();
    let mut guild_chest_bps: HashMap<String, BTreeSet<String>> = HashMap::new();

    if let Some(ref ld) = level_data {
        for (cid, bps) in &ld.blueprint_items_by_container {
            if let Some(bc_id) = ld.item_container_to_base.get(cid) {
                let set = base_bps.entry(bc_id.clone()).or_default();
                for bp in bps {
                    set.insert(bp.clone());
                }
            } else if let Some(gid) = ld.guild_storage_container_to_guild.get(cid) {
                let set = guild_chest_bps.entry(gid.clone()).or_default();
                for bp in bps {
                    set.insert(bp.clone());
                }
            }
        }
        for (cid, counts) in &ld.item_counts_by_container {
            // 与设计图统计保持互斥：已归属公会共享储物箱的容器不重复计入据点箱，避免全量库存双算
            if ld.guild_storage_container_to_guild.contains_key(cid) {
                continue;
            }
            if let Some(bc_id) = ld.item_container_to_base.get(cid) {
                let map = base_items.entry(bc_id.clone()).or_default();
                for (k, &v) in counts {
                    map.entry(k.clone())
                        .and_modify(|cur| *cur = cur.saturating_add(v))
                        .or_insert(v);
                }
            }
        }

        // 将公会共享箱中的设计图合并到该公会首个据点（若无据点则回退并入公会成员个人列表）
        let mut assigned_guild_chests: HashSet<String> = HashSet::new();
        for bc in &ld.base_camps {
            let (pixel_x, pixel_y) = base_camp_ue_to_pixel(bc.world_x, bc.world_y);
            let (game_x, game_y) = ue_to_game_coords(bc.world_x, bc.world_y);
            let agg = ld.base_objects.get(&bc.id);
            let mut stored_set = base_bps.remove(&bc.id).unwrap_or_default();
            if assigned_guild_chests.insert(bc.group_id_belong_to.clone()) {
                if let Some(gbps) = guild_chest_bps.get(&bc.group_id_belong_to) {
                    for bp in gbps {
                        stored_set.insert(bp.clone());
                    }
                }
            }
            let stored_schematics: Vec<String> = stored_set.into_iter().collect();
            let level = base_camp_level_map.get(&bc.id).copied().unwrap_or(1);

            base_camp_order.push(bc.id.clone());
            base_camps_by_id.insert(
                bc.id.clone(),
                BaseCampSummary {
                    base_camp_id: bc.id.clone(),
                    name: bc.name.clone(),
                    guild_id: bc.group_id_belong_to.clone(),
                    level,
                    pixel_x,
                    pixel_y,
                    game_x,
                    game_y,
                    worker_pal_ids: Vec::new(),
                    facilities: agg.map(|a| a.facilities.clone()).unwrap_or_default(),
                    stored_schematic_item_ids: stored_schematics,
                    stored_item_counts: base_items.remove(&bc.id).unwrap_or_default(),
                    pal_bed_count: agg.map(|a| a.pal_bed_count).unwrap_or(0),
                    hot_spring_count: agg.map(|a| a.hot_spring_count).unwrap_or(0),
                    food_box_count: agg.map(|a| a.food_box_count).unwrap_or(0),
                },
            );
        }

        for (gid, gbps) in guild_chest_bps {
            if assigned_guild_chests.contains(&gid) {
                continue;
            }
            for p in players_map.values_mut() {
                if p.guild_id.as_deref() == Some(gid.as_str()) {
                    let mut merged: BTreeSet<String> =
                        p.owned_schematic_item_ids.iter().cloned().collect();
                    for bp in &gbps {
                        merged.insert(bp.clone());
                    }
                    p.owned_schematic_item_ids = merged.into_iter().collect();
                }
            }
        }
    }

    // 8. 三表联查全部帕鲁实例（Level.sav）
    let mut pals: Vec<ParsedPalInstance> = Vec::new();
    let mut orphan_pal_count: usize = 0;

    if let Some(ref ld) = level_data {
        for ch in &ld.characters {
            if ch.param.is_player || ch.param.species_id.is_empty() {
                continue;
            }
            let container_loc = ld.pal_container_index.get(&ch.instance_id);
            let resolved_cid = container_loc
                .map(|l| l.container_id.as_str())
                .or(ch.param.slot_container_id.as_deref());
            let resolved_slot = container_loc
                .map(|l| l.slot_index)
                .or(ch.param.slot_index);

            let mut owner_uid = ch
                .param
                .owner_player_uid
                .clone()
                .or_else(|| container_loc.and_then(|l| l.slot_player_uid.clone()))
                .or_else(|| ch.key_player_uid.clone());

            let location = if let Some(cid) = resolved_cid {
                if let Some(p_uid) = otomo_container_to_player.get(cid) {
                    if owner_uid.is_none() {
                        owner_uid = Some(p_uid.clone());
                    }
                    PalLocationRef {
                        kind: "party".to_string(),
                        base_camp_id: None,
                        box_page: None,
                        box_slot: resolved_slot.map(|s| s + 1),
                        container_id: Some(cid.to_string()),
                    }
                } else if let Some(p_uid) = palbox_container_to_player.get(cid) {
                    if owner_uid.is_none() {
                        owner_uid = Some(p_uid.clone());
                    }
                    PalLocationRef {
                        kind: "palbox".to_string(),
                        base_camp_id: None,
                        box_page: resolved_slot.map(|s| s / 30 + 1),
                        box_slot: resolved_slot.map(|s| s % 30 + 1),
                        container_id: Some(cid.to_string()),
                    }
                } else if let Some(bc_id) = ld.worker_container_to_base.get(cid) {
                    if let Some(bc) = base_camps_by_id.get_mut(bc_id) {
                        bc.worker_pal_ids.push(ch.instance_id.clone());
                    }
                    PalLocationRef {
                        kind: "base".to_string(),
                        base_camp_id: Some(bc_id.clone()),
                        box_page: None,
                        box_slot: resolved_slot.map(|s| s + 1),
                        container_id: Some(cid.to_string()),
                    }
                } else if !has_player_sav {
                    // 未载入 Players/*.sav 时，基于容器容量做兜底推断（5格=随身队伍，>5格=帕鲁箱）
                    let cap = ld.container_slot_counts.get(cid).copied().unwrap_or(0);
                    if cap == 5 {
                        PalLocationRef {
                            kind: "party".to_string(),
                            base_camp_id: None,
                            box_page: None,
                            box_slot: resolved_slot.map(|s| s + 1),
                            container_id: Some(cid.to_string()),
                        }
                    } else if cap > 5 {
                        PalLocationRef {
                            kind: "palbox".to_string(),
                            base_camp_id: None,
                            box_page: resolved_slot.map(|s| s / 30 + 1),
                            box_slot: resolved_slot.map(|s| s % 30 + 1),
                            container_id: Some(cid.to_string()),
                        }
                    } else {
                        PalLocationRef {
                            kind: "other".to_string(),
                            base_camp_id: None,
                            box_page: None,
                            box_slot: None,
                            container_id: Some(cid.to_string()),
                        }
                    }
                } else {
                    PalLocationRef {
                        kind: "other".to_string(),
                        base_camp_id: None,
                        box_page: None,
                        box_slot: None,
                        container_id: Some(cid.to_string()),
                    }
                }
            } else {
                orphan_pal_count += 1;
                PalLocationRef {
                    kind: "other".to_string(),
                    base_camp_id: None,
                    box_page: None,
                    box_slot: None,
                    container_id: None,
                }
            };

            let guild_id = ch
                .group_id
                .clone()
                .or_else(|| {
                    owner_uid
                        .as_ref()
                        .and_then(|u| player_to_guild.get(u).cloned())
                })
                .or_else(|| {
                    location
                        .base_camp_id
                        .as_ref()
                        .and_then(|bid| base_camps_by_id.get(bid).map(|b| b.guild_id.clone()))
                });

            pals.push(ParsedPalInstance {
                instance_id: ch.instance_id.clone(),
                species_id: ch.param.species_id.clone(),
                nickname: ch.param.nickname.clone(),
                level: ch.param.level,
                gender: ch.param.gender.clone(),
                condensation_star: ch.param.condensation_star,
                awakening_tier: ch.param.awakening_tier,
                is_mutated: ch.param.is_mutated,
                mutation_tag: ch.param.mutation_tag.clone(),
                is_lucky: ch.param.is_lucky,
                is_boss: ch.param.is_boss,
                favorite_index: ch.param.favorite_index,
                is_on_expedition: ch.param.is_on_expedition,
                ivs: ch.param.ivs.clone(),
                equipped_active_skills: ch.param.equipped_active_skills.clone(),
                passive_ids: ch.param.passive_ids.clone(),
                work_suitability_bonus: (!ch.param.work_suitability_bonus.is_empty())
                    .then(|| ch.param.work_suitability_bonus.clone()),
                san: ch.param.san,
                hunger: ch.param.hunger,
                owner_player_uid: owner_uid,
                guild_id,
                location,
            });
        }
    }

    // 确定默认主玩家 UID（优先房主 0000...0001，否则等级最高者）
    let mut players: Vec<PlayerProgressSummary> = players_map.into_values().collect();
    players.sort_by(|a, b| {
        let a_host = a.player_uid == "00000000000000000000000000000001";
        let b_host = b.player_uid == "00000000000000000000000000000001";
        b_host
            .cmp(&a_host)
            .then_with(|| b.level.cmp(&a.level))
            .then_with(|| a.player_uid.cmp(&b.player_uid))
    });
    let default_player_uid = players
        .first()
        .map(|p| p.player_uid.clone())
        .unwrap_or_default();
    let default_guild_id = players
        .first()
        .and_then(|p| p.guild_id.clone())
        .or_else(|| {
            if guilds.len() == 1 && players.len() <= 1 {
                guilds.first().map(|g| g.guild_id.clone())
            } else {
                None
            }
        });

    // 9. 解析 GlobalPalStorage.sav（跨世界全局帕鲁箱）
    let mut has_global_pal_storage = false;
    if let Some(bytes) = input.global_pal_storage_sav {
        match parse_global_pal_storage(
            bytes,
            if default_player_uid.is_empty() {
                None
            } else {
                Some(default_player_uid.as_str())
            },
            default_guild_id.as_deref(),
            &player_to_guild,
            &mut warnings,
        ) {
            Ok((gps_pals, comp, dec_len)) => {
                has_global_pal_storage = true;
                if primary_compression == "RawGVAS" {
                    primary_compression = comp;
                }
                total_uncompressed_bytes += dec_len;
                pals.extend(gps_pals);
            }
            Err(e) => warnings.push(ParseWarning {
                code: "GLOBAL_PAL_STORAGE_PARSE_FAILED".to_string(),
                message: format!("GlobalPalStorage.sav 解析失败: {e}"),
                recoverable: true,
            }),
        }
    }

    let base_camps: Vec<BaseCampSummary> = base_camp_order
        .into_iter()
        .filter_map(|id| base_camps_by_id.remove(&id))
        .collect();

    // 10. 存档健康度诊断告警
    let dynamic_dropped_item_count = level_data
        .as_ref()
        .map(|ld| ld.dynamic_dropped_item_count)
        .unwrap_or(0);
    let total_character_count = level_data
        .as_ref()
        .map(|ld| ld.characters.len())
        .unwrap_or(pals.len());
    let map_object_count = level_data.as_ref().map(|ld| ld.map_object_count).unwrap_or(0);

    let mut alerts = Vec::new();
    // DynamicItemSaveData 记录全图带独立状态的动态物品（背包/箱内武器、护甲、护盾、帕鲁蛋及掉落物），中后期常规破千，仅在明显膨胀（>= 5000）时提示
    if dynamic_dropped_item_count >= 5000 {
        alerts.push(HealthAlert {
            severity: "warn".to_string(),
            title: "动态物品实例偏高（读档膨胀提示）".to_string(),
            detail: format!(
                "检测到 {dynamic_dropped_item_count} 条动态物品实例（含背包/储物箱装备、蛋及未拾取掉落物），长期堆积可能拖慢读档速度。"
            ),
        });
    }
    if orphan_pal_count >= 20 {
        alerts.push(HealthAlert {
            severity: "warn".to_string(),
            title: "存在较多未挂载容器的幽灵帕鲁实体".to_string(),
            detail: format!(
                "发现 {orphan_pal_count} 条未出现在任何帕鲁箱/队伍/据点容器中的实体记录。"
            ),
        });
    }
    if level_data.as_ref().is_some_and(|ld| ld.saved_using_mod) {
        alerts.push(HealthAlert {
            severity: "info".to_string(),
            title: "检测到 Mod 存档标记".to_string(),
            detail: "该存档含 bSavedUsingMod=true 标记，未知自定义字段已由游标扫描器安全跳过。".to_string(),
        });
    }
    if alerts.is_empty() {
        alerts.push(HealthAlert {
            severity: "info".to_string(),
            title: "存档健康良好".to_string(),
            detail: format!(
                "动态物品实例 {dynamic_dropped_item_count} 条，未挂载幽灵实体 {orphan_pal_count} 条，结构校验正常。"
            ),
        });
    }

    // 11. 汇总世界元数据
    let world_name = level_meta
        .as_ref()
        .and_then(|m| m.world_name.clone())
        .unwrap_or_else(|| "Palpagos World".to_string());
    let in_game_day = level_meta
        .as_ref()
        .and_then(|m| m.in_game_day)
        .or_else(|| {
            level_data
                .as_ref()
                .and_then(|ld| ld.game_time_ticks)
                .map(|ticks| (ticks.max(0) / 864_000_000_000) as u32)
        })
        .unwrap_or(0);
    let host_player_level = level_meta
        .as_ref()
        .and_then(|m| m.host_player_level)
        .or_else(|| (host_level_from_chars > 0).then_some(host_level_from_chars))
        .or_else(|| players.first().map(|p| p.level))
        .unwrap_or(1);
    let save_timestamp_iso = level_meta
        .as_ref()
        .and_then(|m| m.timestamp_iso.clone())
        .or_else(|| level_data.as_ref().and_then(|ld| ld.timestamp_iso.clone()));

    #[cfg(not(target_arch = "wasm32"))]
    let parse_duration_ms = t0.elapsed().as_millis() as u64;
    #[cfg(target_arch = "wasm32")]
    let parse_duration_ms = 0u64;

    Ok(ParsedSaveContract {
        schema_version: SAVE_SCHEMA_VERSION,
        world_meta: SaveWorldMeta {
            world_name,
            in_game_day,
            host_player_level,
            save_timestamp_iso,
            compression: primary_compression.to_string(),
            uncompressed_bytes: total_uncompressed_bytes,
            parse_duration_ms,
            base_camp_worker_max_num: world_option
                .as_ref()
                .and_then(|o| o.base_camp_worker_max_num),
            pal_egg_default_hatching_time_hours: world_option
                .as_ref()
                .and_then(|o| o.pal_egg_default_hatching_time_hours),
            world_options: world_option.as_ref().map(|o| o.world_options.clone()),
            saved_using_mod: level_data.as_ref().is_some_and(|ld| ld.saved_using_mod),
            loaded_parts: LoadedSaveParts {
                has_level_sav,
                has_player_sav,
                has_global_pal_storage,
                has_world_option_sav: has_world_option,
            },
        },
        guilds,
        players,
        default_player_uid,
        pals,
        base_camps,
        health: SaveHealthDiagnostics {
            dynamic_dropped_item_count,
            total_character_count,
            orphan_pal_count,
            map_object_count,
            alerts,
        },
        warnings,
    })
}

/// 便捷入口：仅解析单份 `Level.sav`。
pub fn parse_level_sav_only(bytes: &[u8]) -> Result<ParsedSaveContract, ParseError> {
    parse_save_bundle(&SaveBundleInput {
        level_sav: Some(bytes),
        ..Default::default()
    })
}

#[cfg(test)]
mod r2_parser_tests {
    use super::*;

    #[test]
    fn zoe_quest_chain_completes_without_nonexistent_rejoin_step() {
        let mut bosses = HashSet::new();
        bosses.insert("Tower_Grass".to_string());
        let completed = vec!["Sub_TowerBossAwaken_GrassBoss".to_string()];
        let progress = build_quest_progress(&bosses, &completed, &[]);
        let zoe = progress
            .get("Sub_TowerBossAwaken_GrassBoss")
            .expect("zoe chain present");
        assert_eq!(zoe.status, "completed");
        assert_eq!(
            zoe.completed_step_ids,
            vec![
                "defeat_tower".to_string(),
                "Sub_TowerBossAwaken_GrassBoss".to_string()
            ]
        );
    }

    #[test]
    fn world_tree_base_camp_maps_to_tree_layer_pixels() {
        // 世界树中心附近 UE 坐标应映射到 T_TreeMap 中部，而非被主岛公式截断到 y=0
        let (px, py) = base_camp_ue_to_pixel(518_250.0, -647_298.5);
        assert!((px - 1024.0).abs() < 2.0, "unexpected tree pixel_x={px}");
        assert!((py - 1024.0).abs() < 2.0, "unexpected tree pixel_y={py}");

        // 主岛据点仍走主岛线性映射
        let (mpx, mpy) = base_camp_ue_to_pixel(-350_000.0, 100_000.0);
        assert_eq!((mpx, mpy), ue_to_pixel(-350_000.0, 100_000.0));

        // NaN 输入不会触发世界树分支且保持安全
        assert!(!is_world_tree_ue_coords(f64::NAN, -600_000.0));
    }

    #[test]
    fn noise_filter_skips_wooden_structures_and_ground_pickups() {
        assert!(is_structural_or_noise_object("Wooden_wall"));
        assert!(is_structural_or_noise_object("Wooden_roof"));
        assert!(is_structural_or_noise_object("PickupItem_Log"));
        assert!(is_structural_or_noise_object("PickupItem_RedBerry"));
        assert!(!is_structural_or_noise_object("PalMedicineBox"));
        assert!(!is_structural_or_noise_object("FishingPond1"));
        assert!(!is_structural_or_noise_object("BreedFarm"));
    }
}
