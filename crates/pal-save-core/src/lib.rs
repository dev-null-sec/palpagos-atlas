pub mod decompress;
pub mod gvas;
pub mod parser;
pub mod rawdata;

use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};
use thiserror::Error;

pub use decompress::{decompress_sav, detect_container_magic, DecompressedSave};
pub use parser::{parse_level_sav_only, parse_save_bundle, PlayerSavInput, SaveBundleInput};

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

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveWorldOptions {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub exp_rate: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pal_capture_rate: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pal_spawn_num_rate: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub collection_drop_rate: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub enemy_drop_item_rate: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub death_penalty: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub enable_invader_enemy: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub base_camp_max_num_in_guild: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub day_time_speed_rate: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub night_time_speed_rate: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pal_stamina_decrease_rate: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pal_stomach_decrease_rate: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub allow_client_mod: Option<bool>,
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
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub world_options: Option<SaveWorldOptions>,
    #[serde(default)]
    pub saved_using_mod: bool,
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
    /// 1.1 帕鲁工作研究所进度（仅保留 work_amount > 0 的研究条目：`researchId -> workAmount`）
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub lab_research_progress: BTreeMap<String, f32>,
    /// 当前正在进行的研究 ID（来自 GuildExtraSaveDataMap.Lab.RawData）
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub current_lab_research_id: Option<String>,
    /// 公会共享储物箱（GuildItemStorage）内的非设计图物品汇总数量
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub guild_chest_item_counts: BTreeMap<String, u32>,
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
    /// 玩家个人背包/随身容器中的非设计图物品汇总数量
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub inventory_item_counts: BTreeMap<String, u32>,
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

fn is_zero_u8(v: &u8) -> bool {
    *v == 0
}

fn is_false(v: &bool) -> bool {
    !*v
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
    /// 游戏内收藏/上锁档位（0 = 未上锁，1/2/3 = 收藏 I/II/III 已上锁）
    #[serde(default, skip_serializing_if = "is_zero_u8")]
    pub favorite_index: u8,
    /// 是否正被派往帕鲁远征站执行远征（期间在帕鲁箱灰显锁定，无法取出参与配种）
    #[serde(default, skip_serializing_if = "is_false")]
    pub is_on_expedition: bool,
    pub ivs: PalIvs,
    pub equipped_active_skills: Vec<String>,
    pub passive_ids: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub work_suitability_bonus: Option<BTreeMap<String, u8>>,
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
    /// 据点储物箱/饲料箱/冰箱内扫描到的非设计图物品汇总数量
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub stored_item_counts: BTreeMap<String, u32>,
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


