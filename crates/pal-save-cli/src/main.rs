mod folder_picker;
mod server;
mod tray;

use folder_picker::{pick_folder_modern, FolderPickOutcome};
use pal_save_core::{
    decompress_sav, detect_container_magic, parse_save_bundle, PlayerSavInput, SaveBundleInput,
};
use server::{
    detect_bundled_web_dir, detect_default_save_root_detailed, discover_world_count,
    empty_save_root_placeholder, has_embedded_web, normalize_user_save_path,
    persist_saved_save_root, run_bridge_server_blocking, validate_save_root_path, SaveRootSource,
    ServerConfig, DEFAULT_BRIDGE_PORT, SAVE_ROOT_CONFIG_FILE,
};
#[cfg(target_os = "windows")]
use server::{is_empty_save_root_placeholder, start_bridge_server_background};
#[cfg(target_os = "windows")]
use std::sync::Arc;
use std::env;
use std::fs;
use std::io::{self, Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::Duration;

const PAGES_WORKBENCH_URL: &str = "https://dev-null-sec.github.io/palpagos-atlas/";
const LOCAL_PREVIEW_ADDR: ([u8; 4], u16) = ([127, 0, 0, 1], 5173);

fn print_usage() {
    eprintln!("用法:");
    eprintln!("  双击运行（无参数）              自动探测单机/开服存档（未找到则弹窗选择并记住），开启本地工作台");
    eprintln!("  palpagos-atlas.exe --dir \"<存档目录>\"");
    eprintln!("                                  直接以指定存档目录启动本地只读工作台并自动打开浏览器（支持开服端）");
    eprintln!("  palpagos-atlas.exe serve [--dir \"<存档根目录|世界目录>\"] [--port 17865] [--open] [--no-browser] [--tray|--no-tray]");
    eprintln!("                                  手动启动本地只读伴侣服务（命令行默认不弹浏览器，加 --open 自动打开）");
    eprintln!("  palpagos-atlas.exe <存档目录 | .sav> [--pretty] [--summary] [--header-only]");
    eprintln!("                                  一次性命令行解析导出 JSON");
    eprintln!();
    eprintln!("说明:");
    eprintln!("  - 支持自动探测 Steam 单机默认目录及 Steam PalServer 开服存档目录；");
    eprintln!("  - 弹窗/拖入选择的目录会记住在程序同级 {SAVE_ROOT_CONFIG_FILE}（删掉即可重选）；");
    eprintln!("  - 全程纯只读不改档，仅监听 127.0.0.1 本机回环。");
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

fn pause_if_interactive(interactive: bool) {
    if interactive {
        eprintln!();
        eprintln!("按 Enter 键退出...");
        let mut buf = [0u8; 1];
        let _ = io::stdin().read(&mut buf);
    }
}

fn normalize_leading_dashes(token: &str) -> String {
    let mut chars = token.chars().peekable();
    let mut dash_count = 0usize;
    let mut had_unicode_dash = false;
    while let Some(&c) = chars.peek() {
        if c == '-' {
            dash_count += 1;
            chars.next();
        } else if matches!(c, '\u{FF0D}' | '\u{2013}' | '\u{2014}' | '\u{2212}') {
            dash_count += 1;
            had_unicode_dash = true;
            chars.next();
        } else {
            break;
        }
    }
    if !had_unicode_dash || dash_count == 0 {
        return token.to_string();
    }
    let rest: String = chars.collect();
    let lower_rest = rest.to_ascii_lowercase();
    let is_long_flag = [
        "dir",
        "port",
        "open",
        "browser",
        "no-browser",
        "tray",
        "no-tray",
        "pick-dir",
        "allow-origin",
        "serve",
        "help",
    ]
    .iter()
    .any(|kw| {
        lower_rest == *kw
            || lower_rest.starts_with(&format!("{kw}="))
            || (*kw == "dir"
                && lower_rest.starts_with("dir")
                && rest.len() > 3
                && looks_like_glued_path(&rest[3..]))
    });
    if dash_count >= 2 || is_long_flag {
        format!("--{rest}")
    } else {
        format!("-{rest}")
    }
}

/// 预处理命令行参数：自动兼容中文全角横线（`－－dir`）、`--dir=路径` 以及忘打空格的 `--dir"D:\..."` / `--dirD:\...`。
fn expand_friendly_args(raw_args: &[String]) -> Vec<String> {
    let mut out = Vec::with_capacity(raw_args.len() + 2);
    for raw in raw_args {
        let norm = normalize_leading_dashes(raw);
        let lower = norm.to_ascii_lowercase();
        if let Some(val) = norm
            .strip_prefix("--dir=")
            .or_else(|| norm.strip_prefix("-d="))
        {
            out.push("--dir".to_string());
            out.push(val.to_string());
            continue;
        }
        if lower.starts_with("--dir") && norm.len() > 5 {
            let tail = &norm[5..];
            if looks_like_glued_path(tail) {
                out.push("--dir".to_string());
                out.push(tail.to_string());
                continue;
            }
        }
        if let Some(val) = norm
            .strip_prefix("--port=")
            .or_else(|| norm.strip_prefix("-p="))
        {
            out.push("--port".to_string());
            out.push(val.to_string());
            continue;
        }
        if let Some(val) = norm.strip_prefix("--allow-origin=") {
            out.push("--allow-origin".to_string());
            out.push(val.to_string());
            continue;
        }
        out.push(match lower.as_str() {
            "serve" | "--serve" => norm.to_ascii_lowercase(),
            "--dir" | "-d" => "--dir".to_string(),
            "--port" | "-p" => "--port".to_string(),
            "--open" | "--browser" => "--open".to_string(),
            "--no-browser" => "--no-browser".to_string(),
            "--tray" => "--tray".to_string(),
            "--no-tray" => "--no-tray".to_string(),
            "--pick-dir" => "--pick-dir".to_string(),
            "--allow-origin" => "--allow-origin".to_string(),
            "-h" | "--help" => "--help".to_string(),
            _ => norm,
        });
    }
    out
}

fn looks_like_glued_path(tail: &str) -> bool {
    let t = tail.trim_start();
    if t.starts_with('"') || t.starts_with('\'') || t.starts_with('“') || t.starts_with('\\') || t.starts_with('/') {
        return true;
    }
    let bytes = t.as_bytes();
    bytes.len() >= 3
        && bytes[0].is_ascii_alphabetic()
        && bytes[1] == b':'
        && (bytes[2] == b'\\' || bytes[2] == b'/')
}

fn is_one_shot_cli_mode(args: &[String]) -> bool {
    args.iter()
        .any(|a| matches!(a.as_str(), "--pretty" | "--summary" | "--header-only"))
}

fn should_route_to_serve(args: &[String]) -> bool {
    if args.is_empty() {
        return true;
    }
    if is_one_shot_cli_mode(args) {
        return false;
    }
    args.iter().any(|a| {
        matches!(
            a.as_str(),
            "serve" | "--serve" | "--dir" | "--port" | "--open" | "--no-browser" | "--tray" | "--no-tray" | "--pick-dir" | "--allow-origin"
        )
    })
}

fn try_windows_folder_dialog(description: &str, initial_dir: Option<&Path>) -> Option<PathBuf> {
    match pick_folder_modern(description, initial_dir) {
        FolderPickOutcome::Selected(raw) => {
            let path = normalize_user_save_path(&raw.to_string_lossy());
            if path.exists() {
                Some(path)
            } else {
                None
            }
        }
        FolderPickOutcome::Cancelled | FolderPickOutcome::Error(_) => None,
    }
}

fn prompt_save_root_interactive() -> Option<PathBuf> {
    eprintln!();
    eprintln!("================================================================");
    eprintln!("未找到包含 Level.sav 的《幻兽帕鲁》存档目录。");
    eprintln!("  · 单机默认：%LOCALAPPDATA%\\Pal\\Saved\\SaveGames");
    eprintln!("  · 开服默认：<PalServer 安装目录>\\Pal\\Saved\\SaveGames\\0");
    eprintln!("正在弹出文件夹选择窗口（请选择 SaveGames\\0 或含 Level.sav 的世界文件夹）...");
    eprintln!("================================================================");

    let dialog_title = "请选择《幻兽帕鲁》存档目录（含 Level.sav 的世界文件夹或 SaveGames\\0）";
    if let Some(picked) = try_windows_folder_dialog(dialog_title, None) {
        if let Err((_code, msg)) = validate_save_root_path(&picked) {
            eprintln!("所选目录不安全，已拒绝挂载：{msg}");
        } else {
            let wc = discover_world_count(&picked);
            eprintln!("已选择目录（发现 {wc} 个世界，路径已脱敏隐藏）");
            if wc > 0 {
                if persist_saved_save_root(&picked).is_ok() {
                    eprintln!("已记住该存档目录（保存于程序同级 {SAVE_ROOT_CONFIG_FILE}，删掉可重新选择）。");
                }
                return Some(picked);
            }
            eprintln!("提示: 所选目录下未发现 Level.sav，可改用下方拖拽/粘贴方式重试。");
        }
    }

    eprintln!();
    eprintln!("也可以直接把含 Level.sav 的世界文件夹拖进本窗口（或粘贴完整路径）后按 Enter：");
    eprintln!("（直接按 Enter 跳过，仍将打开离线工作台，可在网页内直接粘贴/选择存档目录）");
    loop {
        eprint!("存档目录 > ");
        let _ = io::stderr().flush();
        let mut line = String::new();
        if io::stdin().read_line(&mut line).is_err() {
            return None;
        }
        let trimmed = line.trim();
        if trimmed.is_empty() {
            return None;
        }
        let candidate = normalize_user_save_path(trimmed);
        if let Err((_code, msg)) = validate_save_root_path(&candidate) {
            eprintln!("目录无效，请重新输入（直接按 Enter 可跳过）: {msg}");
            continue;
        }
        let wc = discover_world_count(&candidate);
        if wc > 0 {
            if persist_saved_save_root(&candidate).is_ok() {
                eprintln!("已挂载并记住该存档目录（发现 {wc} 个世界，保存于 {SAVE_ROOT_CONFIG_FILE}）。");
            }
            return Some(candidate);
        }
        eprintln!("该目录下未扫到 Level.sav（请选到 SaveGames\\0 或直接含 Level.sav 的文件夹，也可直接按 Enter 跳过）。");
    }
}

fn is_port_already_listening(port: u16) -> bool {
    if port == 0 {
        return false;
    }
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let Ok(mut stream) = TcpStream::connect_timeout(&addr, Duration::from_millis(150)) else {
        return false;
    };
    let _ = stream.set_read_timeout(Some(Duration::from_millis(250)));
    let _ = stream.set_write_timeout(Some(Duration::from_millis(250)));
    let req = format!(
        "GET /api/health HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n"
    );
    if stream.write_all(req.as_bytes()).is_err() {
        return false;
    }
    let mut raw = Vec::new();
    let _ = stream.take(16 * 1024).read_to_end(&mut raw);
    let text = String::from_utf8_lossy(&raw);
    let Some((head, body)) = text.split_once("\r\n\r\n") else {
        return false;
    };
    let status_line = head.lines().next().unwrap_or("");
    if !status_line.starts_with("HTTP/1.1 200") && !status_line.starts_with("HTTP/1.0 200") {
        return false;
    }
    serde_json::from_str::<serde_json::Value>(body.trim())
        .ok()
        .and_then(|v| v.get("service").and_then(|s| s.as_str()).map(|s| s == "pal-save-cli"))
        .unwrap_or(false)
}

fn handle_already_running(
    port: u16,
    has_offline_web: bool,
    has_explicit_dir: bool,
    open_browser: bool,
    interactive_console: bool,
) -> ! {
    let url = pick_workbench_url(port, has_offline_web);
    if has_explicit_dir {
        eprintln!("提示: 本机伴侣服务已在端口 {port} 运行中，未重复启动。");
        eprintln!("  · 如需切换到新指定的存档目录，请先右击任务栏托盘图标选「重新选择存档目录…」或「退出《帕洛斯图志》」后再启动；");
        eprintln!(
            "  · 如需同时查看两个不同存档目录，请在命令末尾加上 --port {} 并行运行。",
            if port == 17865 || port == u16::MAX { 17866 } else { port + 1 }
        );
        if open_browser {
            eprintln!("正在为您打开已在运行的工作台网页: {url}");
            open_browser_url(&url);
        }
        pause_if_interactive(interactive_console);
    } else {
        eprintln!("本机伴侣服务已在端口 {port} 运行中，直接为您打开工作台网页: {url}");
        if open_browser {
            open_browser_url(&url);
        }
    }
    std::process::exit(0);
}

fn run_serve_command(args: &[String], double_clicked: bool) -> ! {
    let mut dir: Option<PathBuf> = None;
    let mut port: u16 = DEFAULT_BRIDGE_PORT;
    let mut extra_allowed_origins: Vec<String> = Vec::new();
    let mut explicit_open = false;
    let mut explicit_no_browser = false;
    let mut explicit_tray = false;
    let mut explicit_no_tray = false;
    let mut force_pick_dir = false;
    let has_serve_keyword = args.iter().any(|a| a == "serve" || a == "--serve");

    let mut i = 0;
    while i < args.len() {
        match args[i].as_str() {
            "serve" | "--serve" => {
                i += 1;
            }
            "--open" | "--browser" => {
                explicit_open = true;
                i += 1;
            }
            "--no-browser" => {
                explicit_no_browser = true;
                i += 1;
            }
            "--tray" => {
                explicit_tray = true;
                i += 1;
            }
            "--no-tray" => {
                explicit_no_tray = true;
                i += 1;
            }
            "--pick-dir" => {
                force_pick_dir = true;
                i += 1;
            }
            "--dir" | "-d" => {
                let Some(val) = args.get(i + 1) else {
                    eprintln!("参数 --dir 缺少目录路径。");
                    eprintln!("正确示例: palpagos-atlas.exe --dir \"D:\\PalServer\\Pal\\Saved\\SaveGames\\0\"");
                    pause_if_interactive(double_clicked || (!has_serve_keyword && !explicit_no_browser));
                    std::process::exit(2);
                };
                dir = Some(normalize_user_save_path(val));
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
                dir = Some(normalize_user_save_path(other));
                i += 1;
            }
            other => {
                eprintln!("未知参数: {other}");
                eprintln!("注意: 参数前缀必须使用两个英文短横 --dir，且与路径之间留一个空格，路径结尾引号前不要带 \\。");
                print_usage();
                pause_if_interactive(double_clicked || (!has_serve_keyword && !explicit_no_browser));
                std::process::exit(2);
            }
        }
    }

    // 体验修复：若用户未写 serve 直接执行 `palpagos-atlas.exe --dir "路径"` 或 `--pick-dir`，视作启动工作台并自动弹浏览器
    #[cfg(not(target_os = "windows"))]
    let _ = (explicit_tray, explicit_no_tray);
    let open_browser = !explicit_no_browser
        && (explicit_open || double_clicked || force_pick_dir || (!has_serve_keyword && dir.is_some()));
    let interactive_console = double_clicked || force_pick_dir || (!has_serve_keyword && !explicit_no_browser);
    let has_explicit_dir = dir.is_some();

    let static_web_dir = detect_bundled_web_dir();
    let embedded_web_ready = has_embedded_web();
    let has_offline_web = static_web_dir.is_some() || embedded_web_ready;

    // 体验修复：在弹窗选目录之前先探测端口是否已启动，避免重复双击时白弹一次文件夹选择窗
    if port != 0 && (double_clicked || (open_browser && !has_serve_keyword)) && is_port_already_listening(port) {
        handle_already_running(port, has_offline_web, has_explicit_dir, open_browser, interactive_console);
    }

    let (save_root, save_root_source) = if force_pick_dir {
        match prompt_save_root_interactive() {
            Some(p) => (p, SaveRootSource::Custom),
            None => (empty_save_root_placeholder(), SaveRootSource::Unmounted),
        }
    } else if let Some(explicit_dir) = dir {
        if let Err((_code, msg)) = validate_save_root_path(&explicit_dir) {
            eprintln!("指定的存档目录无效: {msg} ({})", explicit_dir.display());
            if explicit_dir.to_string_lossy().contains('"') {
                eprintln!("提示: 检测到路径中包含多余引号，请确认英文双引号结尾前没有反斜杠 \\（例如写成 \"...\\0\" 而不是 \"...\\0\\\"）。");
            }
            pause_if_interactive(interactive_console);
            std::process::exit(1);
        }
        (explicit_dir, SaveRootSource::Custom)
    } else {
        let detected = detect_default_save_root_detailed();
        match detected {
            Some(found) if found.world_count > 0 => {
                if found.from_saved_config {
                    eprintln!("已加载上次记住的存档目录（来自 {SAVE_ROOT_CONFIG_FILE}，可在网页内随时切换）");
                }
                (found.path, found.source)
            }
            _ => {
                // 未在默认单机/开服目录发现有效存档：直接拉起工作台网页，在页面内通过图形界面粘贴或浏览目录（不再阻塞在黑框前）
                eprintln!("提示: 暂未在默认路径发现含 Level.sav 的存档，已直接启动工作台，请在网页内设置存档目录。");
                (empty_save_root_placeholder(), SaveRootSource::Unmounted)
            }
        }
    };

    if let Some(ref web_dir) = static_web_dir {
        eprintln!("已检测到随包离线工作台: {}（优先加载本地磁盘目录）", web_dir.display());
    } else if embedded_web_ready {
        eprintln!("已启用程序内置离线工作台（单文件独立运行，直接打开本地服务）");
    } else {
        eprintln!("提示: 未检测到随包 web/ 目录且当前为轻量化构建，将回退打开在线工作台网页。");
    }

    let config = ServerConfig {
        save_root,
        save_root_source,
        port,
        extra_allowed_origins,
        static_web_dir,
    };

    #[cfg(target_os = "windows")]
    {
        let hidden_console = tray::is_console_hidden();
        let enable_tray = !explicit_no_tray
            && (explicit_tray || double_clicked || open_browser || hidden_console)
            && (explicit_tray || double_clicked || port != 0);
        if enable_tray {
            match start_bridge_server_background(config) {
                Ok(handle) => {
                    let handle = Arc::new(handle);
                    let bound_port = handle.local_addr().port();
                    let url = pick_workbench_url(bound_port, has_offline_web);
                    if open_browser {
                        eprintln!("正在打开工作台网页: {url}");
                        open_browser_url(&url);
                    }
                    let hid_console = tray::hide_console_if_owned();
                    let show_balloon = hid_console || hidden_console;
                    let app_dir = env::current_exe()
                        .ok()
                        .and_then(|p| p.parent().map(Path::to_path_buf));
                    let handle_wc = Arc::clone(&handle);
                    let handle_pick = Arc::clone(&handle);
                    let url_open = url.clone();
                    let app_dir_open = app_dir.clone();
                    tray::run_tray_loop(
                        tray::TrayCallbacks {
                            version: env!("CARGO_PKG_VERSION").to_string(),
                            port: bound_port,
                            app_dir,
                            get_world_count: Arc::new(move || handle_wc.cached_world_count()),
                            open_web: Arc::new(move || open_browser_url(&url_open)),
                            pick_save_dir: Arc::new(move || {
                                let title = "请选择《幻兽帕鲁》存档目录（含 Level.sav 的世界文件夹或 SaveGames\\0）";
                                let cur = handle_pick.current_save_root();
                                let initial = if !is_empty_save_root_placeholder(&cur) && cur.is_dir() {
                                    Some(cur)
                                } else {
                                    None
                                };
                                match pick_folder_modern(title, initial.as_deref()) {
                                    FolderPickOutcome::Selected(raw) => {
                                        let picked = normalize_user_save_path(&raw.to_string_lossy());
                                        if let Err((_, msg)) = validate_save_root_path(&picked) {
                                            return Some(Err(msg));
                                        }
                                        let count = discover_world_count(&picked);
                                        if count > 0 {
                                            let _ = handle_pick.set_save_root(picked.clone());
                                            let _ = persist_saved_save_root(&picked);
                                        }
                                        Some(Ok(count))
                                    }
                                    FolderPickOutcome::Cancelled => None,
                                    FolderPickOutcome::Error(err) => Some(Err(err)),
                                }
                            }),
                            open_app_dir: Arc::new(move || {
                                if let Some(ref d) = app_dir_open {
                                    let _ = Command::new("explorer.exe").arg(d).spawn();
                                }
                            }),
                        },
                        show_balloon,
                    );
                    std::process::exit(0);
                }
                Err(e) => {
                    if (double_clicked || (open_browser && !has_serve_keyword))
                        && e.kind() == io::ErrorKind::AddrInUse
                        && is_port_already_listening(port)
                    {
                        handle_already_running(port, has_offline_web, has_explicit_dir, open_browser, interactive_console);
                    }
                    eprintln!("本地伴侣微服务启动失败: {e}");
                    pause_if_interactive(interactive_console);
                    std::process::exit(1);
                }
            }
        }
    }

    if let Err(e) = run_bridge_server_blocking(config, move |addr| {
        if open_browser {
            let url = pick_workbench_url(addr.port(), has_offline_web);
            eprintln!("正在打开工作台网页: {url}");
            open_browser_url(&url);
        } else {
            let url = pick_workbench_url(addr.port(), has_offline_web);
            eprintln!("提示: 当前命令行模式未带 --open，不会自动弹浏览器。请手动访问 {url}（或加 --open 自动打开）。");
        }
    }) {
        if (double_clicked || (open_browser && !has_serve_keyword))
            && e.kind() == io::ErrorKind::AddrInUse
            && is_port_already_listening(port)
        {
            handle_already_running(port, has_offline_web, has_explicit_dir, open_browser, interactive_console);
        }
        eprintln!("本地伴侣微服务启动失败: {e}");
        pause_if_interactive(interactive_console);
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
    let raw_args: Vec<String> = env::args().skip(1).collect();
    if raw_args.is_empty() {
        // 无参数双击运行：自动探测单机/开服存档（找不到则弹窗选择），并启动本地只读服务打开工作台
        run_serve_command(&[], true);
    }

    let args = expand_friendly_args(&raw_args);
    if args.iter().any(|a| a == "-h" || a == "--help") {
        print_usage();
        std::process::exit(0);
    }

    if should_route_to_serve(&args) {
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_friendly_args_normalization() {
        // 中文全角横线 + 忘打空格 + 带引号路径
        let r1 = expand_friendly_args(&["－－dir\"D:\\PalServer\\Pal\\Saved\\SaveGames\\0\"".to_string()]);
        assert_eq!(r1, vec!["--dir", "\"D:\\PalServer\\Pal\\Saved\\SaveGames\\0\""]);
        assert!(should_route_to_serve(&r1));

        // 忘打空格的盘符路径
        let r2 = expand_friendly_args(&["－－dirD:\\PalServer\\SaveGames\\0".to_string()]);
        assert_eq!(r2, vec!["--dir", "D:\\PalServer\\SaveGames\\0"]);
        assert!(should_route_to_serve(&r2));

        // --dir=path 形式与 --port=17866
        let r3 = expand_friendly_args(&["--dir=D:\\Saves".to_string(), "—port=17866".to_string()]);
        assert_eq!(r3, vec!["--dir", "D:\\Saves", "--port", "17866"]);
        assert!(should_route_to_serve(&r3));

        // 一次性 CLI 模式不受影响
        let r4 = expand_friendly_args(&["D:\\Saves\\Level.sav".to_string(), "--summary".to_string()]);
        assert!(!should_route_to_serve(&r4));
        let r5 = expand_friendly_args(&["D:\\Saves\\Level.sav".to_string()]);
        assert!(!should_route_to_serve(&r5));

        // 含非 ASCII 字符的短全角破折号参数不得触发 UTF-8 字符边界 panic
        let r6 = expand_friendly_args(&["—a中".to_string(), "－－中文参数".to_string()]);
        assert_eq!(r6, vec!["-a中", "--中文参数"]);
    }
}
