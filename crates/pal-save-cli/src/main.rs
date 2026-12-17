use pal_save_core::{
    decompress_sav, detect_container_magic, parse_save_bundle, PlayerSavInput, SaveBundleInput,
};
use std::env;
use std::fs;
use std::path::{Path, PathBuf};

fn print_usage() {
    eprintln!("用法:");
    eprintln!("  pal-save-cli <存档目录 | .sav 文件> [--pretty] [--summary] [--header-only]");
    eprintln!();
    eprintln!("说明:");
    eprintln!("  - 传入目录时：自动扫描 Level.sav / LevelMeta.sav / WorldOption.sav / Players/*.sav / GlobalPalStorage.sav");
    eprintln!("  - 传入单文件时：按文件名路由解析并输出 ParsedSaveContract JSON");
}

fn read_if_exists(path: &Path) -> Option<Vec<u8>> {
    if path.is_file() {
        fs::read(path).ok()
    } else {
        None
    }
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    if args.is_empty() || args.iter().any(|a| a == "-h" || a == "--help") {
        print_usage();
        std::process::exit(if args.is_empty() { 2 } else { 0 });
    }

    let pretty = args.iter().any(|a| a == "--pretty");
    let summary_only = args.iter().any(|a| a == "--summary");
    let header_only = args.iter().any(|a| a == "--header-only");
    let target = match args.iter().find(|a| !a.starts_with('-')) {
        Some(p) => PathBuf::from(p),
        None => {
            print_usage();
            std::process::exit(2);
        }
    };

    if header_only {
        let bytes = fs::read(&target).unwrap_or_else(|e| {
            eprintln!("无法读取文件 {}: {e}", target.display());
            std::process::exit(1);
        });
        match detect_container_magic(&bytes) {
            Ok((magic, stype)) => {
                let dec_info = decompress_sav(&bytes).ok();
                let comp = dec_info.as_ref().map(|d| d.compression).unwrap_or("Unknown");
                let uncomp = dec_info.as_ref().map(|d| d.gvas_bytes.len()).unwrap_or(0);
                println!(
                    "{{\"magic\":\"{magic}\",\"saveType\":\"0x{stype:02X}\",\"compression\":\"{comp}\",\"bytes\":{},\"uncompressedBytes\":{uncomp}}}",
                    bytes.len()
                );
                return;
            }
            Err(e) => {
                eprintln!("解析失败: {e}");
                std::process::exit(1);
            }
        }
    }

    let mut level_buf: Option<Vec<u8>> = None;
    let mut meta_buf: Option<Vec<u8>> = None;
    let mut option_buf: Option<Vec<u8>> = None;
    let mut global_buf: Option<Vec<u8>> = None;
    let mut player_bufs: Vec<(String, Vec<u8>)> = Vec::new();

    if target.is_dir() {
        level_buf = read_if_exists(&target.join("Level.sav"));
        meta_buf = read_if_exists(&target.join("LevelMeta.sav"));
        option_buf = read_if_exists(&target.join("WorldOption.sav"));
        global_buf = read_if_exists(&target.join("GlobalPalStorage.sav")).or_else(|| {
            target
                .parent()
                .and_then(|p| read_if_exists(&p.join("GlobalPalStorage.sav")))
        });

        let players_dir = target.join("Players");
        if players_dir.is_dir() {
            if let Ok(entries) = fs::read_dir(&players_dir) {
                let mut paths: Vec<PathBuf> = entries
                    .filter_map(|e| e.ok().map(|x| x.path()))
                    .filter(|p| {
                        p.is_file()
                            && p.extension()
                                .and_then(|ext| ext.to_str())
                                .is_some_and(|ext| ext.eq_ignore_ascii_case("sav"))
                    })
                    .collect();
                paths.sort();
                for p in paths {
                    if let (Some(fname), Ok(bytes)) = (
                        p.file_name().and_then(|n| n.to_str()).map(str::to_string),
                        fs::read(&p),
                    ) {
                        player_bufs.push((fname, bytes));
                    }
                }
            }
        }
    } else if target.is_file() {
        let bytes = fs::read(&target).unwrap_or_else(|e| {
            eprintln!("无法读取文件 {}: {e}", target.display());
            std::process::exit(1);
        });
        let fname = target
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("Level.sav")
            .to_string();
        let lower = fname.to_ascii_lowercase();
        if lower == "levelmeta.sav" {
            meta_buf = Some(bytes);
        } else if lower == "worldoption.sav" {
            option_buf = Some(bytes);
        } else if lower == "globalpalstorage.sav" {
            global_buf = Some(bytes);
        } else if lower != "level.sav"
            && lower.ends_with(".sav")
            && lower.len() == 36
            && lower[..32].chars().all(|c| c.is_ascii_hexdigit())
        {
            player_bufs.push((fname, bytes));
        } else {
            level_buf = Some(bytes);
        }
    } else {
        eprintln!("路径不存在: {}", target.display());
        std::process::exit(1);
    }

    let bundle = SaveBundleInput {
        level_sav: level_buf.as_deref(),
        level_meta_sav: meta_buf.as_deref(),
        world_option_sav: option_buf.as_deref(),
        player_savs: player_bufs
            .iter()
            .map(|(name, bytes)| PlayerSavInput {
                file_name: name.as_str(),
                bytes: bytes.as_slice(),
            })
            .collect(),
        global_pal_storage_sav: global_buf.as_deref(),
    };

    match parse_save_bundle(&bundle) {
        Ok(contract) => {
            if summary_only {
                let mut loc_counts: std::collections::BTreeMap<&str, usize> =
                    std::collections::BTreeMap::new();
                for pal in &contract.pals {
                    *loc_counts.entry(pal.location.kind.as_str()).or_insert(0) += 1;
                }
                println!("World: {} (Day {}, Host Lv.{})", contract.world_meta.world_name, contract.world_meta.in_game_day, contract.world_meta.host_player_level);
                println!("Compression: {} | Uncompressed: {} B | Elapsed: {} ms", contract.world_meta.compression, contract.world_meta.uncompressed_bytes, contract.world_meta.parse_duration_ms);
                println!("LoadedParts: {:?}", contract.world_meta.loaded_parts);
                println!("WorldOption: maxWorkers={:?}, eggHatchHours={:?}", contract.world_meta.base_camp_worker_max_num, contract.world_meta.pal_egg_default_hatching_time_hours);
                println!("Guilds: {} | Players: {} | BaseCamps: {} | Pals: {} ({:?})", contract.guilds.len(), contract.players.len(), contract.base_camps.len(), contract.pals.len(), loc_counts);
                println!("Health: dropped={}, chars={}, orphanPals={}, mapObjects={}", contract.health.dynamic_dropped_item_count, contract.health.total_character_count, contract.health.orphan_pal_count, contract.health.map_object_count);
                for g in &contract.guilds {
                    println!("  Guild {} {:?} admin={} members={} bases={}", g.guild_id, g.guild_name, g.admin_player_uid, g.member_player_uids.len(), g.base_camp_ids.len());
                }
                for p in &contract.players {
                    println!(
                        "  Player {} {:?} Lv.{} tech={}/{} relics={} (+{} unspent) ft={} notes={} bosses={} quests={} captures={} ownBPs={}",
                        p.player_uid, p.nickname, p.level, p.technology_points, p.ancient_technology_points,
                        p.obtained_relic_guids.len(), p.relic_possess_num, p.unlocked_fast_travel_guids.len(),
                        p.obtained_note_ids.len(), p.defeated_boss_ids.len(), p.quest_progress.len(),
                        p.pal_capture_counts.len(), p.owned_schematic_item_ids.len()
                    );
                }
                for bc in &contract.base_camps {
                    println!(
                        "  BaseCamp {} {:?} Lv.{} px=({:.1},{:.1}) game=({:.0},{:.0}) workers={} facilities={} beds={} spas={} food={} storedBPs={}",
                        bc.base_camp_id, bc.name, bc.level, bc.pixel_x, bc.pixel_y, bc.game_x, bc.game_y,
                        bc.worker_pal_ids.len(), bc.facilities.len(), bc.pal_bed_count, bc.hot_spring_count,
                        bc.food_box_count, bc.stored_schematic_item_ids.len()
                    );
                }
                if !contract.warnings.is_empty() {
                    println!("Warnings ({}):", contract.warnings.len());
                    for w in &contract.warnings {
                        println!("  [{}] {}", w.code, w.message);
                    }
                }
            } else {
                let json = if pretty {
                    serde_json::to_string_pretty(&contract)
                } else {
                    serde_json::to_string(&contract)
                }
                .expect("JSON 序列化失败");
                println!("{json}");
            }
        }
        Err(e) => {
            eprintln!("解析失败: {e}");
            std::process::exit(1);
        }
    }
}
