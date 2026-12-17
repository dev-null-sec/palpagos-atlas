use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use thiserror::Error;

pub const SAVE_SCHEMA_VERSION: u32 = 2;

#[derive(Debug, Error)]
pub enum ParseError {
    #[error("无效的幻兽帕鲁存档头（未找到 PlZ / PlM 魔数）")]
    InvalidHeader,
    #[error("外层解压缩失败: {0}")]
    DecompressFailed(String),
    #[error("GVAS 二进制流式扫描失败: {0}")]
    GvasScanFailed(String),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadedSaveParts {
    pub has_level_sav: bool,
    pub has_player_sav: bool,
    pub has_global_pal_storage: bool,
    pub has_world_option_sav: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveWorldMeta {
    pub world_name: String,
    pub in_game_day: u32,
    pub host_player_level: u32,
    pub save_timestamp_iso: Option<String>,
    pub compression: String,
    pub uncompressed_bytes: usize,
    pub parse_duration_ms: u64,
    pub base_camp_worker_max_num: Option<u32>,
    pub pal_egg_default_hatching_time_hours: Option<f32>,
    pub loaded_parts: LoadedSaveParts,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GuildSummary {
    pub guild_id: String,
    pub guild_name: String,
    pub admin_player_uid: String,
    pub member_player_uids: Vec<String>,
    pub base_camp_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HealthAlert {
    pub severity: String,
    pub title: String,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveHealthDiagnostics {
    pub dynamic_dropped_item_count: usize,
    pub total_character_count: usize,
    pub orphan_pal_count: usize,
    pub map_object_count: usize,
    pub alerts: Vec<HealthAlert>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuestStepProgress {
    pub status: String,
    pub completed_step_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlayerProgressSummary {
    pub player_uid: String,
    pub nickname: String,
    pub level: u32,
    pub technology_points: i32,
    pub ancient_technology_points: i32,
    pub unlocked_recipes: Vec<String>,
    pub relic_possess_num: i32,
    pub obtained_relic_guids: Vec<String>,
    pub unlocked_fast_travel_guids: Vec<String>,
    pub obtained_note_ids: Vec<String>,
    pub defeated_boss_ids: Vec<String>,
    pub quest_progress: HashMap<String, QuestStepProgress>,
    pub pal_capture_counts: HashMap<String, i32>,
    pub owned_schematic_item_ids: Vec<String>,
    pub guild_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PalIvs {
    pub hp: u8,
    pub shot: u8,
    pub melee: u8,
    pub defense: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PalLocationRef {
    pub kind: String,
    pub base_camp_id: Option<String>,
    pub box_page: Option<u32>,
    pub box_slot: Option<u32>,
    pub container_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ParsedPalInstance {
    pub instance_id: String,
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
    pub ivs: PalIvs,
    pub equipped_active_skills: Vec<String>,
    pub passive_ids: Vec<String>,
    pub san: Option<f32>,
    pub hunger: Option<f32>,
    pub owner_player_uid: Option<String>,
    pub guild_id: Option<String>,
    pub location: PalLocationRef,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BasePlacedObject {
    pub instance_id: String,
    pub object_id: String,
    pub pixel_x: Option<f32>,
    pub pixel_y: Option<f32>,
    pub is_built: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BaseCampSummary {
    pub base_camp_id: String,
    pub name: String,
    pub guild_id: String,
    pub level: u32,
    pub pixel_x: f32,
    pub pixel_y: f32,
    pub game_x: f32,
    pub game_y: f32,
    pub worker_pal_ids: Vec<String>,
    pub facilities: Vec<BasePlacedObject>,
    pub stored_schematic_item_ids: Vec<String>,
    pub pal_bed_count: u32,
    pub hot_spring_count: u32,
    pub food_box_count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ParseWarning {
    pub code: String,
    pub message: String,
    pub recoverable: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ParsedSaveContract {
    pub schema_version: u32,
    pub world_meta: SaveWorldMeta,
    pub guilds: Vec<GuildSummary>,
    pub players: Vec<PlayerProgressSummary>,
    pub default_player_uid: String,
    pub pals: Vec<ParsedPalInstance>,
    pub base_camps: Vec<BaseCampSummary>,
    pub health: SaveHealthDiagnostics,
    pub warnings: Vec<ParseWarning>,
}

/// 识别外层容器魔数与压缩类型：
/// - [0..4]: uncompressed_len (u32 LE)
/// - [4..8]: compressed_len (u32 LE)
/// - [8..11]: "PlZ" (Zlib) 或 "PlM" (Oodle Kraken)
/// - [11]: save_type (0x31 单层 / 0x32 双层 Zlib)
pub fn detect_container_magic(bytes: &[u8]) -> Result<(&'static str, u8), ParseError> {
    if bytes.len() < 16 {
        return Err(ParseError::InvalidHeader);
    }
    let magic = &bytes[8..11];
    let save_type = bytes[11];
    match magic {
        b"PlZ" => Ok(("PlZ", save_type)),
        b"PlM" => Ok(("PlM", save_type)),
        _ => Err(ParseError::InvalidHeader),
    }
}
