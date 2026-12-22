mod server;

use pal_save_core::{
    decompress_sav, detect_container_magic, parse_save_bundle, PlayerSavInput, SaveBundleInput,
};
use server::{
    detect_bundled_web_dir, detect_default_save_root, has_embedded_web,
    run_bridge_server_blocking, ServerConfig, DEFAULT_BRIDGE_PORT,
};
use std::env;
use std::fs;
use std::io::{self, Read};
use std::net::{SocketAddr, TcpStream};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;

const PAGES_WORKBENCH_URL: &str = "https://dev-null-sec.github.io/palpagos-atlas/";
const LOCAL_PREVIEW_ADDR: ([u8; 4], u16) = ([127, 0, 0, 1], 5173);

fn print_usage() {
    eprintln!("用法:");
    eprintln!("  双击运行（无参数）              自动探测存档、开启 127.0.0.1:17865 跟进服务并打开工作台网页");
    eprintln!("  pal-save-cli <存档目录 | .sav> [--pretty] [--summary] [--header-only]");
    eprintln!("  pal-save-cli serve [--dir <存档根目录|世界目录>] [--port <17865>] [--allow-origin <Origin>] [--open]");
    eprintln!();
    eprintln!("说明:");
    eprintln!("  - 一次性解析：传入目录时自动扫描 Level.sav / LevelMeta.sav / WorldOption.sav / Players/*.sav / GlobalPalStorage.sav");
    eprintln!("  - 本地只读伴侣（serve / --serve）：仅监听 127.0.0.1，纯只读不改档，支持 F5 热刷新与脱敏多世界发现");
}

fn pick_workbench_url(port: u16, has_offline_web: bool) -> String {
    if has_offline_web {
        return format!("http://127.0.0.1:{port}/");
    }
    let preview_addr = SocketAddr::from(LOCAL_PREVIEW_ADDR);
    if TcpStream::connect_timeout(&preview_addr, Duration::from_millis(200)).is_ok() {
        "http://127.0.0.1:5173/".to_string()
    } else {
        PAGES_WORKBENCH_URL.to_string()
    }
}

fn open_browser_url(url: &str) {
    #[cfg(target_os = "windows")]
    let _ = Command::new("cmd").args(["/C", "start", "", url]).spawn();
    #[cfg(target_os = "macos")]
    let _ = Command::new("open").arg(url).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let _ = Command::new("xdg-open").arg(url).spawn();
}

fn pause_if_interactive(double_clicked: bool) {
    if double_clicked {
        eprintln!();
        eprintln!("按 Enter 键退出...");
        let mut buf = [0u8; 1];
        let _ = io::stdin().read(&mut buf);
    }
}

fn run_serve_command(args: &[String], double_clicked: bool) -> ! {
    let mut dir: Option<PathBuf> = None;
    let mut port: u16 = DEFAULT_BRIDGE_PORT;
    let mut extra_allowed_origins: Vec<String> = Vec::new();
    let mut open_browser = double_clicked;

    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "serve" | "--serve" => {
                i += 1;
            }
            "--open" | "--browser" => {
                open_browser = true;
                i += 1;
            }
            "--no-browser" => {
                open_browser = false;
                i += 1;
            }
            "--dir" | "-d" => {
                let Some(val) = args.get(i + 1) else {
                    eprintln!("参数 --dir 缺少目录路径");
                    std::process::exit(2);
                };
                dir = Some(PathBuf::from(val));
                i += 2;
            }
            "--port" | "-p" => {
                let Some(val) = args.get(i + 1) else {
                    eprintln!("参数 --port 缺少端口号");
                    std::process::exit(2);
                };
                port = val.parse::<u16>().unwrap_or_else(|_| {
                    eprintln!("无效端口号: {val}");
                    std::process::exit(2);
                });
                i += 2;
            }
            "--allow-origin" => {
                let Some(val) = args.get(i + 1) else {
                    eprintln!("参数 --allow-origin 缺少来源 URL");
                    std::process::exit(2);
                };
                extra_allowed_origins.push(val.clone());
                i += 2;
            }
            "-h" | "--help" => {
                print_usage();
                std::process::exit(0);
            }
            other if !other.starts_with('-') && dir.is_none() => {
                dir = Some(PathBuf::from(other));
                i += 1;
            }
            other => {
                eprintln!("未知参数: {other}");
                print_usage();
                std::process::exit(2);
            }
        }
    }

    let save_root = match dir.or_else(detect_default_save_root) {
        Some(p) => p,
        None => {
            eprintln!("未自动探测到《幻兽帕鲁》默认存档目录（%LOCALAPPDATA%\\Pal\\Saved\\SaveGames）。");
            eprintln!("请通过 --dir <存档根目录或世界目录> 手动指定。");
            pause_if_interactive(double_clicked);
            std::process::exit(1);
        }
    };

    if !save_root.exists() {
        eprintln!("指定的存档目录不存在: {}", save_root.display());
        pause_if_interactive(double_clicked);
        std::process::exit(1);
    }

    let static_web_dir = detect_bundled_web_dir();
    let embedded_web_ready = has_embedded_web();
    let has_offline_web = static_web_dir.is_some() || embedded_web_ready;
    if let Some(ref web_dir) = static_web_dir {
        eprintln!("已检测到随包离线工作台: {}（优先加载本地磁盘目录）", web_dir.display());
    } else if embedded_web_ready {
        eprintln!("已启用程序内置离线工作台（单文件独立运行，直接打开本地服务）");
    } else {
        eprintln!("提示: 未检测到随包 web/ 目录且当前为轻量化构建，将回退打开在线工作台网页。");
    }

    let config = ServerConfig {
        save_root,
        port,
        extra_allowed_origins,
        static_web_dir,
    };
    if let Err(e) = run_bridge_server_blocking(config, move |addr| {
        if open_browser {
            let url = pick_workbench_url(addr.port(), has_offline_web);
            eprintln!("正在打开工作台网页: {url}");
            open_browser_url(&url);
        }
    }) {
        if double_clicked && e.kind() == io::ErrorKind::AddrInUse {
            let url = pick_workbench_url(port, has_offline_web);
            eprintln!("本机伴侣服务已在端口 {port} 运行中，直接为您打开工作台网页: {url}");
            open_browser_url(&url);
            std::process::exit(0);
        }
        eprintln!("本地伴侣微服务启动失败: {e}");
        pause_if_interactive(double_clicked);
        std::process::exit(1);
    }
    std::process::exit(0);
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
    if args.is_empty() {
        // 无参数双击运行：直接作为独立伴侣启动只读微服并打开工作台网页（无需额外启动脚本）
        run_serve_command(&[], true);
    }

    if args.iter().any(|a| a == "-h" || a == "--help") {
        print_usage();
        std::process::exit(0);
    }

    if args.first().is_some_and(|a| a == "serve" || a == "--serve")
        || args.iter().any(|a| a == "--serve")
    {
        run_serve_command(&args, false);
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
            Ok((magic, stype)) => match decompress_sav(&bytes) {
                Ok(dec) => {
                    let info = serde_json::json!({
                        "magic": magic,
                        "saveType": format!("0x{stype:02X}"),
                        "compression": dec.compression,
                        "bytes": bytes.len(),
                        "declaredUncompressedBytes": dec.declared_uncompressed_len,
                        "uncompressedBytes": dec.gvas_bytes.len(),
                    });
                    println!("{info}");
                    return;
                }
                Err(e) => {
                    let err_json = serde_json::json!({
                        "magic": magic,
                        "saveType": format!("0x{stype:02X}"),
                        "compression": "Unknown",
                        "bytes": bytes.len(),
                        "uncompressedBytes": 0,
                        "error": e.to_string(),
                    });
                    println!("{err_json}");
                    eprintln!("解压失败: {e}");
                    std::process::exit(1);
                }
            },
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
                            && p.file_name()
                                .and_then(|n| n.to_str())
                                .is_some_and(|n| {
                                    let lower = n.to_ascii_lowercase();
                                    lower.ends_with(".sav") && !lower.ends_with("_dps.sav")
                                })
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
        } else if lower.ends_with("_dps.sav") {
            eprintln!("跳过专用服次元帕鲁终端辅助存档（非 Level.sav）: {fname}");
            std::process::exit(2);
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
