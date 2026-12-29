use crate::folder_picker::{pick_folder_modern, try_acquire_picker_lock, FolderPickOutcome};
use pal_save_core::{parse_save_bundle, LoadedSaveParts, PlayerSavInput, SaveBundleInput};
use serde_json::{json, Value};
use std::collections::hash_map::RandomState;
use std::collections::{HashMap, HashSet};
use std::env;
use std::fs;
use std::hash::{BuildHasher, Hasher};
use std::io::{BufRead, BufReader, Read, Seek, SeekFrom, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::{Component, Path, PathBuf};
use std::process::{Command, Stdio};
#[cfg(test)]
use std::sync::atomic::AtomicBool;
use std::sync::atomic::{AtomicU32, AtomicU64, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, RwLock};
use std::thread;
#[cfg(test)]
use std::thread::JoinHandle;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

mod embedded_web {
    include!(concat!(env!("OUT_DIR"), "/embedded_web.rs"));
}

/// 当前二进制是否已内置离线前端静态资源（单文件拖出运行也能直接由 http://127.0.0.1:<port>/ 提供完整工作台）。
pub fn has_embedded_web() -> bool {
    embedded_web::HAS_EMBEDDED_WEB
}

fn lookup_embedded_asset(rel: &str) -> Option<&'static [u8]> {
    embedded_web::EMBEDDED_WEB_ASSETS
        .binary_search_by_key(&rel, |(k, _)| *k)
        .ok()
        .map(|idx| embedded_web::EMBEDDED_WEB_ASSETS[idx].1)
}

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;
#[cfg(target_os = "windows")]
const CREATE_NEW_PROCESS_GROUP: u32 = 0x00000200;
#[cfg(target_os = "windows")]
const CREATE_BREAKAWAY_FROM_JOB: u32 = 0x01000000;
const UPDATE_CSRF_HEADER: &str = "x-pal-update-action";
const UPDATE_TOKEN_HEADER: &str = "x-pal-update-token";
const BRIDGE_ACTION_HEADER: &str = "x-pal-bridge-action";

pub const DEFAULT_BRIDGE_PORT: u16 = 17865;
const MAX_REQUEST_HEADER_BYTES: usize = 16 * 1024;
const MAX_REQUEST_BODY_BYTES: usize = 16 * 1024;
const MAX_CONCURRENT_CONNECTIONS: usize = 32;
const MAX_CACHED_WORLDS: usize = 4;
const MAX_CACHED_META: usize = 64;
const MAX_SCAN_DIRS: usize = 1500;
const MANIFEST_CACHE_TTL_SECS: u64 = 60;
const MANIFEST_FAIL_BACKOFF_SECS: u64 = 12;
const REQUEST_TOTAL_TIMEOUT_SECS: u64 = 5;
const PARSE_RETRY_ATTEMPTS: usize = 3;
const PARSE_RETRY_DELAY_MS: u64 = 150;

const DEFAULT_ALLOWED_HTTPS_ORIGINS: &[&str] = &["https://dev-null-sec.github.io"];
pub const SAVE_ROOT_CONFIG_FILE: &str = "save-root.txt";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SaveRootSource {
    Env,
    SavedConfig,
    Singleplayer,
    PalServer,
    Custom,
    Unmounted,
}

impl SaveRootSource {
    pub fn as_str(self) -> &'static str {
        match self {
            SaveRootSource::Env => "env",
            SaveRootSource::SavedConfig => "saved_config",
            SaveRootSource::Singleplayer => "singleplayer",
            SaveRootSource::PalServer => "pal_server",
            SaveRootSource::Custom => "custom",
            SaveRootSource::Unmounted => "unmounted",
        }
    }
}

pub fn empty_save_root_placeholder() -> PathBuf {
    env::temp_dir().join("palpagos-atlas-no-save-mounted")
}

pub fn is_empty_save_root_placeholder(path: &Path) -> bool {
    path == empty_save_root_placeholder()
}

#[derive(Debug, Clone)]
pub struct ServerConfig {
    pub save_root: PathBuf,
    pub save_root_source: SaveRootSource,
    pub port: u16,
    pub extra_allowed_origins: Vec<String>,
    /// 随包附带的离线静态前端目录（`web/` 或 `dist/`），存在时由 `http://127.0.0.1:<port>/` 直接托管，国内无梯子也能秒开。
    pub static_web_dir: Option<PathBuf>,
}

/// 探测可执行文件同级或工作目录下的离线前端静态包（优先 `<exe_dir>/web`，其次 `<exe_dir>/dist`）。
pub fn detect_bundled_web_dir() -> Option<PathBuf> {
    if let Ok(exe) = env::current_exe() {
        if let Some(exe_dir) = exe.parent() {
            for sub in ["web", "dist"] {
                let candidate = exe_dir.join(sub);
                if candidate.join("index.html").is_file() {
                    return Some(candidate);
                }
            }
        }
    }
    None
}

#[derive(Debug, Clone)]
struct DiscoveredWorld {
    world_id: String,
    world_dir: PathBuf,
    level_sav: PathBuf,
    level_meta_sav: Option<PathBuf>,
    world_option_sav: Option<PathBuf>,
    global_pal_storage_sav: Option<PathBuf>,
    player_savs: Vec<(String, PathBuf)>,
    loaded_parts: LoadedSaveParts,
    fingerprint: String,
    last_modified_ms: u64,
    meta_stamp: Option<String>,
}

#[derive(Debug, Clone)]
struct MetaPreview {
    world_name: String,
    in_game_day: u32,
    host_player_level: u32,
}

#[derive(Debug, Clone)]
struct CachedWorldParse {
    fingerprint: String,
    json: Arc<String>,
    world_name: String,
    in_game_day: u32,
    host_player_level: u32,
    last_used: Instant,
}

struct CachedManifest {
    fetched_at: Instant,
    source: &'static str,
    manifest: Value,
}

#[derive(Default)]
struct BridgeCache {
    meta_by_stamp: HashMap<String, MetaPreview>,
    parsed_by_world: HashMap<String, CachedWorldParse>,
    manifest: Option<CachedManifest>,
    manifest_last_failed_at: Option<Instant>,
}

fn generate_session_token() -> String {
    let mut out = String::with_capacity(64);
    let nanos = now_unix_ms();
    let pid = std::process::id();
    for round in 0u64..4 {
        let mut h = RandomState::new().build_hasher();
        h.write_u64(nanos ^ round.wrapping_mul(0x9e37_79b9_7f4a_7c15));
        h.write_u32(pid);
        out.push_str(&format!("{:016x}", h.finish()));
    }
    out
}

fn constant_time_eq(a: &str, b: &str) -> bool {
    let (ab, bb) = (a.as_bytes(), b.as_bytes());
    if ab.len() != bb.len() {
        return false;
    }
    let mut diff = 0u8;
    for (&x, &y) in ab.iter().zip(bb.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

#[cfg(target_os = "windows")]
fn resolve_windows_system_exe(rel_under_system32: &str, fallback_name: &str) -> PathBuf {
    let sys_root = env::var_os("SystemRoot")
        .or_else(|| env::var_os("WINDIR"))
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(r"C:\Windows"));
    let full = sys_root.join("System32").join(rel_under_system32);
    if full.is_file() {
        full
    } else {
        PathBuf::from(fallback_name)
    }
}

static ATOMIC_WRITE_SEQ: AtomicU64 = AtomicU64::new(0);

fn write_file_atomic(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let seq = ATOMIC_WRITE_SEQ.fetch_add(1, Ordering::Relaxed);
    let base_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("status");
    let stamp = format!("{}.{}.{}", std::process::id(), now_unix_ms(), seq);
    let tmp_path = path.with_file_name(format!("{base_name}.tmp.{stamp}"));
    fs::write(&tmp_path, bytes)?;
    if fs::rename(&tmp_path, path).is_ok() {
        return Ok(());
    }
    // Windows 下目标文件已存在时 rename 会失败：先将原文件移至临时备份，替换失败则回滚恢复，避免丢失原配置
    let bak_path = path.with_file_name(format!("{base_name}.bak.{stamp}"));
    let had_existing = path.exists();
    if had_existing {
        if let Err(e) = fs::rename(path, &bak_path) {
            let _ = fs::remove_file(&tmp_path);
            return Err(e);
        }
    }
    match fs::rename(&tmp_path, path) {
        Ok(()) => {
            if had_existing {
                let _ = fs::remove_file(&bak_path);
            }
            Ok(())
        }
        Err(e) => {
            let _ = fs::remove_file(&tmp_path);
            if had_existing {
                let _ = fs::rename(&bak_path, path);
            }
            Err(e)
        }
    }
}

#[cfg(target_os = "windows")]
fn is_pid_alive(pid: u32) -> bool {
    if pid == 0 {
        return false;
    }
    const PROCESS_QUERY_LIMITED_INFORMATION: u32 = 0x1000;
    const STILL_ACTIVE: u32 = 259;
    extern "system" {
        fn OpenProcess(desired_access: u32, inherit_handle: i32, process_id: u32) -> isize;
        fn GetExitCodeProcess(handle: isize, exit_code: *mut u32) -> i32;
        fn CloseHandle(handle: isize) -> i32;
    }
    unsafe {
        let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if h == 0 {
            return false;
        }
        let mut code: u32 = 0;
        let ok = GetExitCodeProcess(h, &mut code) != 0;
        let _ = CloseHandle(h);
        ok && code == STILL_ACTIVE
    }
}

#[cfg(not(target_os = "windows"))]
fn is_pid_alive(pid: u32) -> bool {
    if pid == 0 {
        return false;
    }
    Path::new(&format!("/proc/{pid}")).exists()
}

struct ConnectionSlotGuard {
    counter: Arc<AtomicUsize>,
}

impl Drop for ConnectionSlotGuard {
    fn drop(&mut self) {
        self.counter.fetch_sub(1, Ordering::SeqCst);
    }
}

fn try_acquire_connection_slot(counter: &Arc<AtomicUsize>) -> Option<ConnectionSlotGuard> {
    let mut cur = counter.load(Ordering::SeqCst);
    loop {
        if cur >= MAX_CONCURRENT_CONNECTIONS {
            return None;
        }
        match counter.compare_exchange(cur, cur + 1, Ordering::SeqCst, Ordering::SeqCst) {
            Ok(_) => {
                return Some(ConnectionSlotGuard {
                    counter: Arc::clone(counter),
                });
            }
            Err(actual) => cur = actual,
        }
    }
}

#[cfg(target_os = "windows")]
const EMBEDDED_UPDATER_PS1: &[u8] = include_bytes!("../../../scripts/update-workbench.ps1");

#[cfg(target_os = "windows")]
pub enum UpdaterScriptSource {
    ExternalFile(PathBuf),
    Embedded(&'static [u8]),
}

#[cfg(target_os = "windows")]
fn stage_updater_script(source: &UpdaterScriptSource, dest: &Path) -> std::io::Result<()> {
    match source {
        UpdaterScriptSource::ExternalFile(src) => fs::copy(src, dest).map(|_| ()),
        UpdaterScriptSource::Embedded(bytes) => {
            if bytes.starts_with(&[0xEF, 0xBB, 0xBF]) {
                fs::write(dest, bytes)
            } else {
                let mut buf = Vec::with_capacity(bytes.len() + 3);
                buf.extend_from_slice(&[0xEF, 0xBB, 0xBF]);
                buf.extend_from_slice(bytes);
                fs::write(dest, buf)
            }
        }
    }
}

/// 探测在线更新脚本：优先使用同级目录 `scripts/update-workbench.ps1`；
/// 若玩家只单拖出 `palpagos-atlas.exe`（或从 `target/release/` 启动），自动回退到内置脚本。
#[cfg(target_os = "windows")]
pub fn detect_updater_script() -> Option<(PathBuf, UpdaterScriptSource)> {
    let exe = env::current_exe().ok()?;
    let exe_dir = exe.parent()?.to_path_buf();
    let bundled = exe_dir.join("scripts").join("update-workbench.ps1");
    if bundled.is_file() {
        Some((exe_dir, UpdaterScriptSource::ExternalFile(bundled)))
    } else {
        Some((exe_dir, UpdaterScriptSource::Embedded(EMBEDDED_UPDATER_PS1)))
    }
}

#[cfg(not(target_os = "windows"))]
pub fn detect_updater_script() -> Option<(PathBuf, ())> {
    None
}

fn update_status_file_path(port: u16) -> PathBuf {
    env::temp_dir().join(format!("palpagos-atlas-update-status-{port}.json"))
}

struct BridgeRuntime {
    config: ServerConfig,
    save_root: RwLock<(PathBuf, SaveRootSource)>,
    save_root_generation: AtomicU64,
    cached_world_count: AtomicUsize,
    listen_port: u16,
    update_token: String,
    cache: Mutex<BridgeCache>,
    parse_singleflight: Mutex<HashMap<String, Arc<Mutex<()>>>>,
    last_update_status: Mutex<Option<(Instant, Value)>>,
    active_updater_pid: AtomicU32,
    last_force_manifest_ms: AtomicU64,
    update_lock: Mutex<()>,
    save_root_switch_lock: Mutex<()>,
    manifest_fetch_lock: Mutex<()>,
    active_connections: Arc<AtomicUsize>,
}

impl BridgeRuntime {
    fn new(config: ServerConfig, listen_port: u16) -> Self {
        Self {
            save_root: RwLock::new((config.save_root.clone(), config.save_root_source)),
            save_root_generation: AtomicU64::new(0),
            cached_world_count: AtomicUsize::new(0),
            config,
            listen_port,
            update_token: generate_session_token(),
            cache: Mutex::new(BridgeCache::default()),
            parse_singleflight: Mutex::new(HashMap::new()),
            last_update_status: Mutex::new(None),
            active_updater_pid: AtomicU32::new(0),
            last_force_manifest_ms: AtomicU64::new(0),
            update_lock: Mutex::new(()),
            save_root_switch_lock: Mutex::new(()),
            manifest_fetch_lock: Mutex::new(()),
            active_connections: Arc::new(AtomicUsize::new(0)),
        }
    }

    fn current_save_root(&self) -> PathBuf {
        self.save_root
            .read()
            .unwrap_or_else(|e| e.into_inner())
            .0
            .clone()
    }

    fn current_save_root_with_source(&self) -> (PathBuf, SaveRootSource) {
        self.save_root
            .read()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    }

    fn discover_worlds_and_update_count(&self, root: &Path, expected_gen: u64) -> Vec<DiscoveredWorld> {
        let worlds = discover_worlds(root);
        if self.save_root_generation.load(Ordering::SeqCst) == expected_gen {
            self.cached_world_count.store(worlds.len(), Ordering::SeqCst);
        }
        worlds
    }

    fn set_save_root_with_source(
        &self,
        new_root: PathBuf,
        source: SaveRootSource,
        pre_scanned_worlds: Option<Vec<DiscoveredWorld>>,
        persist: bool,
    ) -> (Vec<DiscoveredWorld>, bool) {
        let _switch_guard = self
            .save_root_switch_lock
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        let new_gen = self.save_root_generation.fetch_add(1, Ordering::SeqCst) + 1;
        {
            let mut guard = self.save_root.write().unwrap_or_else(|e| e.into_inner());
            *guard = (new_root.clone(), source);
        }
        {
            let mut cache = self.cache.lock().unwrap_or_else(|e| e.into_inner());
            cache.parsed_by_world.clear();
            cache.meta_by_stamp.clear();
        }
        let persisted = if persist {
            persist_saved_save_root(&new_root).is_ok()
        } else {
            false
        };
        let worlds = pre_scanned_worlds.unwrap_or_else(|| discover_worlds(&new_root));
        if self.save_root_generation.load(Ordering::SeqCst) == new_gen {
            self.cached_world_count.store(worlds.len(), Ordering::SeqCst);
        }
        crate::tray::notify_tray_tooltip_refresh();
        (worlds, persisted)
    }

    fn acquire_parse_singleflight(&self, key: &str) -> Arc<Mutex<()>> {
        let mut map = self
            .parse_singleflight
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        if map.len() > 32 {
            map.retain(|_, v| Arc::strong_count(v) > 1);
        }
        Arc::clone(
            map.entry(key.to_string())
                .or_insert_with(|| Arc::new(Mutex::new(()))),
        )
    }
}

#[allow(dead_code)]
pub struct RunningBridgeHandle {
    addr: SocketAddr,
    runtime: Arc<BridgeRuntime>,
}

#[allow(dead_code)]
impl RunningBridgeHandle {
    pub fn local_addr(&self) -> SocketAddr {
        self.addr
    }

    pub fn current_save_root(&self) -> PathBuf {
        self.runtime.current_save_root()
    }

    pub fn cached_world_count(&self) -> usize {
        self.runtime.cached_world_count.load(Ordering::SeqCst)
    }

    pub fn world_count(&self) -> usize {
        let gen = self.runtime.save_root_generation.load(Ordering::SeqCst);
        let root = self.runtime.current_save_root();
        self.runtime.discover_worlds_and_update_count(&root, gen).len()
    }

    pub fn set_save_root(&self, new_root: PathBuf) -> usize {
        self.runtime
            .set_save_root_with_source(new_root, SaveRootSource::Custom, None, true)
            .0
            .len()
    }
}

#[cfg(test)]
pub struct RunningBridgeServer {
    addr: SocketAddr,
    shutdown: Arc<AtomicBool>,
    handle: Option<JoinHandle<()>>,
}

#[cfg(test)]
impl RunningBridgeServer {
    pub fn local_addr(&self) -> SocketAddr {
        self.addr
    }

    pub fn shutdown(mut self) {
        self.shutdown.store(true, Ordering::SeqCst);
        let _ = TcpStream::connect(self.addr);
        if let Some(h) = self.handle.take() {
            let _ = h.join();
        }
    }
}

#[cfg(test)]
impl Drop for RunningBridgeServer {
    fn drop(&mut self) {
        self.shutdown.store(true, Ordering::SeqCst);
        let _ = TcpStream::connect(self.addr);
        if let Some(h) = self.handle.take() {
            let _ = h.join();
        }
    }
}

fn expand_leading_env_vars(raw: &str) -> String {
    let trimmed = raw.trim();
    if !trimmed.starts_with('%') {
        return trimmed.to_string();
    }
    let Some(end_idx) = trimmed[1..].find('%') else {
        return trimmed.to_string();
    };
    let var_name = &trimmed[1..1 + end_idx];
    let rest = &trimmed[2 + end_idx..];
    let allowed = [
        "LOCALAPPDATA",
        "APPDATA",
        "USERPROFILE",
        "PROGRAMFILES",
        "PROGRAMFILES(X86)",
    ];
    let Some(matched_key) = allowed
        .iter()
        .find(|k| k.eq_ignore_ascii_case(var_name))
    else {
        return trimmed.to_string();
    };
    let val = env::var(matched_key)
        .or_else(|_| env::var(var_name))
        .ok();
    match val {
        Some(v) if !v.is_empty() => format!("{}{}", v.trim_end_matches(['\\', '/']), rest),
        _ => trimmed.to_string(),
    }
}

fn clean_path_text(raw: &str) -> String {
    let mut s = raw.trim().trim_start_matches('\u{FEFF}').trim().to_string();
    loop {
        let trimmed = s
            .trim_matches(|c| matches!(c, '"' | '\'' | '“' | '”' | '‘' | '’'))
            .trim();
        if trimmed.len() == s.len() {
            break;
        }
        s = trimmed.to_string();
    }
    s = expand_leading_env_vars(&s);
    let is_drive_root = s.len() == 3
        && s.as_bytes()[0].is_ascii_alphabetic()
        && s.as_bytes()[1] == b':'
        && (s.as_bytes()[2] == b'\\' || s.as_bytes()[2] == b'/');
    if !is_drive_root {
        while s.ends_with('\\') || s.ends_with('/') {
            s.pop();
            let now_drive_bare = s.len() == 2 && s.as_bytes()[0].is_ascii_alphabetic() && s.as_bytes()[1] == b':';
            if now_drive_bare {
                s.push('\\');
                break;
            }
        }
    }
    s
}

/// 规整用户粘贴/拖入的存档路径：去 BOM/外层引号/多余尾斜杠、展开 `%LOCALAPPDATA%` 等常用环境变量；
/// 若误指到 `Level.sav` 或 `Players` 子目录，则自动上退到世界目录。
pub fn normalize_user_save_path(raw: &str) -> PathBuf {
    let cleaned = clean_path_text(raw);
    let path = PathBuf::from(&cleaned);
    if path.is_file() {
        let fname = path
            .file_name()
            .and_then(|n| n.to_str())
            .map(|n| n.to_ascii_lowercase())
            .unwrap_or_default();
        if fname.ends_with(".sav") {
            if let Some(parent) = path.parent() {
                let parent_name = parent
                    .file_name()
                    .and_then(|n| n.to_str())
                    .map(|n| n.to_ascii_lowercase())
                    .unwrap_or_default();
                if parent_name == "players" {
                    if let Some(world_dir) = parent.parent() {
                        return world_dir.to_path_buf();
                    }
                }
                return parent.to_path_buf();
            }
        }
    } else if path.is_dir() {
        let dir_name = path
            .file_name()
            .and_then(|n| n.to_str())
            .map(|n| n.to_ascii_lowercase())
            .unwrap_or_default();
        if dir_name == "players" {
            if let Some(world_dir) = path.parent() {
                if world_dir.join("Level.sav").is_file() {
                    return world_dir.to_path_buf();
                }
            }
        }
    }
    path
}

/// 隐私脱敏展示路径：自动隐藏 Windows 用户名（`Users\***`）与 17 位 SteamID 目录，避免截图或录屏泄露隐私。
pub fn mask_path_for_display(path: &Path) -> String {
    let raw = path.to_string_lossy();
    let sep = if raw.contains('\\') || cfg!(target_os = "windows") {
        '\\'
    } else {
        '/'
    };
    let is_unc = raw.starts_with(r"\\");
    let has_leading_slash = !is_unc && raw.starts_with('/');
    let trimmed = if is_unc {
        raw.trim_start_matches('\\')
    } else if has_leading_slash {
        raw.trim_start_matches('/')
    } else {
        raw.as_ref()
    };
    let parts: Vec<&str> = trimmed
        .split(['\\', '/'])
        .filter(|s| !s.is_empty())
        .collect();
    if parts.is_empty() {
        return raw.into_owned();
    }

    let mut masked: Vec<String> = Vec::with_capacity(parts.len());
    let mut prev_lower = String::new();
    for (idx, seg) in parts.iter().enumerate() {
        let cur_lower = seg.to_ascii_lowercase();
        let should_mask_user = matches!(prev_lower.as_str(), "users" | "home")
            && !matches!(cur_lower.as_str(), "public" | "default" | "shared");
        let should_mask_steamid = prev_lower == "savegames"
            && seg.len() >= 10
            && seg.bytes().all(|b| b.is_ascii_digit());
        if idx > 0 && (should_mask_user || should_mask_steamid) {
            masked.push("***".to_string());
        } else {
            masked.push((*seg).to_string());
        }
        prev_lower = cur_lower;
    }

    let joined = masked.join(&sep.to_string());
    if is_unc {
        format!(r"\\{joined}")
    } else if has_leading_slash {
        format!("/{joined}")
    } else if joined.len() == 2 && joined.as_bytes()[1] == b':' {
        format!("{joined}\\")
    } else {
        joined
    }
}

fn strip_prefix_ignore_ascii_case<'a>(s: &'a str, prefix: &str) -> Option<&'a str> {
    if s.len() >= prefix.len()
        && s.is_char_boundary(prefix.len())
        && s[..prefix.len()].eq_ignore_ascii_case(prefix)
    {
        Some(&s[prefix.len()..])
    } else {
        None
    }
}

fn normalize_lexical_win_or_posix(raw: &str) -> String {
    let mut s = raw.trim().replace('/', "\\");
    if let Some(stripped) = strip_prefix_ignore_ascii_case(&s, r"\\?\UNC\") {
        s = format!(r"\\{stripped}");
    } else if let Some(stripped) = strip_prefix_ignore_ascii_case(&s, r"\\.\UNC\") {
        s = format!(r"\\{stripped}");
    } else if let Some(stripped) = s.strip_prefix(r"\\?\") {
        s = stripped.to_string();
    } else if let Some(stripped) = s.strip_prefix(r"\\.\") {
        s = stripped.to_string();
    }
    let bytes = s.as_bytes();
    let (prefix, rest) = if bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
        (format!("{}:", (bytes[0] as char).to_ascii_lowercase()), &s[2..])
    } else if let Some(after) = s.strip_prefix(r"\\") {
        (r"\\".to_string(), after)
    } else if let Some(after) = s.strip_prefix('\\') {
        ("\\".to_string(), after)
    } else {
        (String::new(), s.as_str())
    };
    let mut parts: Vec<String> = Vec::new();
    for seg in rest.split('\\') {
        if seg.is_empty() || seg == "." {
            continue;
        }
        if seg == ".." {
            parts.pop();
            continue;
        }
        parts.push(seg.to_ascii_lowercase());
    }
    if prefix.ends_with(':') {
        if parts.is_empty() {
            format!("{prefix}\\")
        } else {
            format!("{prefix}\\{}", parts.join("\\"))
        }
    } else if prefix == "\\" {
        if parts.is_empty() {
            "\\".to_string()
        } else {
            format!("\\{}", parts.join("\\"))
        }
    } else if prefix == r"\\" {
        format!(r"\\{}", parts.join("\\"))
    } else {
        parts.join("\\")
    }
}

fn check_unsafe_root_str(raw: &str) -> Result<(), (&'static str, String)> {
    let norm = normalize_lexical_win_or_posix(raw);
    let is_win_drive_root = (norm.len() == 2 && norm.as_bytes()[1] == b':')
        || (norm.len() == 3
            && norm.as_bytes()[0].is_ascii_alphabetic()
            && norm.as_bytes()[1] == b':'
            && norm.as_bytes()[2] == b'\\');
    if is_win_drive_root || norm == "\\" || norm == r"\\" {
        return Err((
            "UNSAFE_ROOT_PATH",
            "请不要直接填写整个盘符根目录（例如 C:\\ 或 D:\\），请具体到 PalServer、SaveGames\\0 或含 Level.sav 的世界文件夹。".to_string(),
        ));
    }

    let trimmed_no_slash = norm.trim_end_matches('\\');
    let forbidden_sys_roots = [
        "\\windows",
        "\\program files",
        "\\program files (x86)",
        "\\users",
        "\\programdata",
    ];
    if let Some(unc_rest) = trimmed_no_slash.strip_prefix(r"\\") {
        let segs: Vec<&str> = unc_rest.split('\\').filter(|s| !s.is_empty()).collect();
        // 拒绝裸 UNC 主机（\\host）或共享根目录（\\host\share、\\127.0.0.1\c$）
        if segs.len() <= 2 {
            return Err((
                "UNSAFE_ROOT_PATH",
                "请不要直接填写网络共享根目录（例如 \\\\server\\share），请进一步具体到包含存档的子目录。".to_string(),
            ));
        }
        // 拒绝 UNC 共享下的顶级系统目录（例如 \\127.0.0.1\c$\Windows）
        if segs.len() == 3 {
            let sub = format!("\\{}", segs[2]);
            if forbidden_sys_roots.iter().any(|suffix| sub == *suffix) {
                return Err((
                    "UNSAFE_ROOT_PATH",
                    "该目录范围过大，请进一步选到 PalServer、SaveGames\\0 或包含 Level.sav 的具体世界目录。".to_string(),
                ));
            }
        }
    }
    if trimmed_no_slash.len() > 2
        && trimmed_no_slash.as_bytes()[1] == b':'
        && forbidden_sys_roots
            .iter()
            .any(|suffix| &trimmed_no_slash[2..] == *suffix)
    {
        return Err((
            "UNSAFE_ROOT_PATH",
            "该目录范围过大，请进一步选到 PalServer、SaveGames\\0 或包含 Level.sav 的具体世界目录。".to_string(),
        ));
    }
    Ok(())
}

/// 安全校验用户输入的存档根目录：阻止空路径、盘符根目录与系统关键目录（含 `.`/`..`/规范化绕过），避免误扫描整个磁盘。
pub fn validate_save_root_path(path: &Path) -> Result<(), (&'static str, String)> {
    let raw = path.to_string_lossy();
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(("EMPTY_PATH", "请先输入或选择存档目录路径。".to_string()));
    }

    check_unsafe_root_str(trimmed)?;

    if !path.exists() {
        return Err((
            "PATH_NOT_FOUND",
            "本机找不到该路径。请确认路径拼写正确且本电脑可直接访问（若服务器部署在远程云主机，请将存档同步/挂载到本机，或在云主机桌面运行本工具）。".to_string(),
        ));
    }
    if !path.is_dir() {
        return Err((
            "NOT_A_DIRECTORY",
            "所填路径是普通文件而非文件夹，请选择包含 Level.sav 的世界文件夹或 SaveGames\\0 目录。".to_string(),
        ));
    }
    if let Ok(canon) = fs::canonicalize(path) {
        check_unsafe_root_str(&canon.to_string_lossy())?;
    }
    Ok(())
}

fn saved_root_config_path() -> Option<PathBuf> {
    env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.join(SAVE_ROOT_CONFIG_FILE)))
}

/// 读取玩家上次通过弹窗或拖拽记住的自定义存档目录（位于程序同级 `save-root.txt`）。
pub fn load_saved_save_root() -> Option<PathBuf> {
    let cfg = saved_root_config_path()?;
    let raw = fs::read_to_string(cfg).ok()?;
    let cleaned = clean_path_text(&raw);
    if cleaned.is_empty() {
        return None;
    }
    let path = normalize_user_save_path(&cleaned);
    if path.is_dir() {
        Some(path)
    } else {
        None
    }
}

/// 将玩家交互选择的存档目录保存到程序同级 `save-root.txt`（升级时保留，删掉即可重选）。
pub fn persist_saved_save_root(path: &Path) -> std::io::Result<PathBuf> {
    let cfg = saved_root_config_path().ok_or_else(|| {
        std::io::Error::new(std::io::ErrorKind::NotFound, "无法定位程序所在目录")
    })?;
    let line = format!("{}\n", path.display());
    write_file_atomic(&cfg, line.as_bytes())?;
    Ok(cfg)
}

/// 从 Steam 的 `libraryfolders.vdf` 文本中解析所有库目录路径（纯文本解析，无外部依赖）。
pub fn parse_steam_library_paths(vdf_content: &str) -> Vec<PathBuf> {
    let mut out = Vec::new();
    for line in vdf_content.lines() {
        let trimmed = line.trim();
        let Some(rest) = trimmed.strip_prefix("\"path\"") else {
            continue;
        };
        let after_key = rest.trim_start();
        let Some(after_open) = after_key.strip_prefix('"') else {
            continue;
        };
        let Some(end_idx) = after_open.rfind('"') else {
            continue;
        };
        let raw_path = after_open[..end_idx].replace("\\\\", "\\");
        if raw_path.is_empty() {
            continue;
        }
        let pb = PathBuf::from(raw_path);
        if !out.contains(&pb) {
            out.push(pb);
        }
    }
    out
}

fn collect_pal_server_candidates(base_candidates: &mut Vec<PathBuf>) {
    // 1) 若玩家把便携版直接放到开服目录里，直接探测同级或上级 PalServer 存档位置
    if let Ok(exe) = env::current_exe() {
        if let Some(exe_dir) = exe.parent() {
            for anc in exe_dir.ancestors().take(3) {
                for rel in [
                    "Pal/Saved/SaveGames/0",
                    "Pal/Saved/SaveGames",
                    "PalServer/Pal/Saved/SaveGames/0",
                    "PalServer/Pal/Saved/SaveGames",
                ] {
                    let cand = anc.join(rel);
                    if !base_candidates.contains(&cand) {
                        base_candidates.push(cand);
                    }
                }
            }
        }
    }

    // 2) 通过常见 Steam 安装目录及 libraryfolders.vdf 探测跨盘安装的 PalServer 专属服存档
    let mut steam_roots: Vec<PathBuf> = Vec::new();
    for env_key in ["ProgramFiles(x86)", "ProgramFiles"] {
        if let Ok(val) = env::var(env_key) {
            let sr = PathBuf::from(val).join("Steam");
            if sr.is_dir() && !steam_roots.contains(&sr) {
                steam_roots.push(sr);
            }
        }
    }
    if let Ok(home) = env::var("HOME") {
        let linux_steam = PathBuf::from(home).join(".local/share/Steam");
        if linux_steam.is_dir() && !steam_roots.contains(&linux_steam) {
            steam_roots.push(linux_steam);
        }
    }

    let mut libraries = steam_roots.clone();
    for sr in &steam_roots {
        let vdf = sr.join("steamapps").join("libraryfolders.vdf");
        if let Ok(text) = fs::read_to_string(&vdf) {
            for lib in parse_steam_library_paths(&text) {
                if !libraries.contains(&lib) {
                    libraries.push(lib);
                }
            }
        }
    }

    for lib in libraries {
        for rel in [
            "steamapps/common/PalServer/Pal/Saved/SaveGames/0",
            "steamapps/common/PalServer/Pal/Saved/SaveGames",
        ] {
            let cand = lib.join(rel);
            if !base_candidates.contains(&cand) {
                base_candidates.push(cand);
            }
        }
    }

    // 3) 探测常见独立 SteamCMD / 一键开服工具固定根目录（轻量 exists 探测，不递归扫盘）
    #[cfg(target_os = "windows")]
    {
        for drive in ['C', 'D', 'E', 'F', 'G'] {
            let root = PathBuf::from(format!("{drive}:\\"));
            if !root.is_dir() {
                continue;
            }
            for rel in [
                r"PalServer\Pal\Saved\SaveGames\0",
                r"PalworldServer\Pal\Saved\SaveGames\0",
                r"steamcmd\steamapps\common\PalServer\Pal\Saved\SaveGames\0",
                r"SteamCMD\steamapps\common\PalServer\Pal\Saved\SaveGames\0",
            ] {
                let cand = root.join(rel);
                if cand.is_dir() && !base_candidates.contains(&cand) {
                    base_candidates.push(cand);
                }
            }
        }
    }
}

/// 在多个候选目录中优先返回首个确实包含 `Level.sav` 的目录；若都不含世界则退回首个存在的目录。
pub fn pick_best_save_root(candidates: &[PathBuf]) -> Option<PathBuf> {
    let mut first_existing: Option<PathBuf> = None;
    for p in candidates {
        if !p.exists() {
            continue;
        }
        if first_existing.is_none() {
            first_existing = Some(p.clone());
        }
        if !discover_worlds(p).is_empty() {
            return Some(p.clone());
        }
    }
    first_existing
}

#[derive(Debug, Clone)]
pub struct SaveRootCandidate {
    pub id: String,
    pub path: PathBuf,
    pub source: SaveRootSource,
    pub world_count: usize,
}

fn canonical_dedup_key(path: &Path) -> String {
    let resolved = fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let s = resolved.to_string_lossy().replace('/', "\\");
    let stripped = s.strip_prefix(r"\\?\").unwrap_or(&s);
    stripped.trim_end_matches('\\').to_ascii_lowercase()
}

/// 枚举本机同时存在且含有效世界存档的所有候选目录（支持单机与开服双修玩家一键切换，不再互相遮蔽）。
pub fn discover_candidate_save_roots() -> Vec<SaveRootCandidate> {
    let mut raw_list: Vec<(PathBuf, SaveRootSource)> = Vec::new();
    if let Ok(explicit) = env::var("PALPAGOS_SAVE_ROOT") {
        let p = normalize_user_save_path(&explicit);
        if p.is_dir() {
            raw_list.push((p, SaveRootSource::Env));
        }
    }
    if let Some(saved) = load_saved_save_root() {
        raw_list.push((saved, SaveRootSource::SavedConfig));
    }
    if let Ok(local_app_data) = env::var("LOCALAPPDATA") {
        raw_list.push((
            PathBuf::from(local_app_data)
                .join("Pal")
                .join("Saved")
                .join("SaveGames"),
            SaveRootSource::Singleplayer,
        ));
    }
    if let Ok(home) = env::var("HOME") {
        raw_list.push((
            PathBuf::from(home).join(
                ".local/share/Steam/steamapps/compatdata/1623730/pfx/drive_c/users/steamuser/AppData/Local/Pal/Saved/SaveGames",
            ),
            SaveRootSource::Singleplayer,
        ));
    }
    let mut server_cands = Vec::new();
    collect_pal_server_candidates(&mut server_cands);
    for p in server_cands {
        raw_list.push((p, SaveRootSource::PalServer));
    }

    let mut seen = Vec::<String>::new();
    let mut seen_world_sets = Vec::<String>::new();
    let mut out = Vec::new();
    for (p, src) in raw_list {
        if !p.is_dir() {
            continue;
        }
        let key = canonical_dedup_key(&p);
        if seen.contains(&key) {
            continue;
        }
        let worlds = discover_worlds(&p);
        if worlds.is_empty() {
            continue;
        }
        let mut world_keys: Vec<String> = worlds
            .iter()
            .map(|w| canonical_dedup_key(&w.world_dir))
            .collect();
        world_keys.sort();
        let world_set_sig = world_keys.join("|");
        if seen_world_sets.contains(&world_set_sig) {
            continue;
        }
        seen.push(key.clone());
        seen_world_sets.push(world_set_sig);
        out.push(SaveRootCandidate {
            id: format!("cand_{:016x}", fnv1a_64(key.as_bytes())),
            path: p,
            source: src,
            world_count: worlds.len(),
        });
    }
    out
}

#[derive(Debug, Clone)]
pub struct AutoDetectedSaveRoot {
    pub path: PathBuf,
    pub source: SaveRootSource,
    pub from_saved_config: bool,
    pub world_count: usize,
}

/// 自动探测本机《幻兽帕鲁》存档目录：
/// 优先级：`PALPAGOS_SAVE_ROOT` > 程序同级 `save-root.txt` > 单机默认目录 / Proton / Steam & 常见 PalServer 开服目录。
/// 当多个默认目录并存时，优先选择确实含有 `Level.sav` 世界文件的目录（避免单机空目录遮蔽开服存档）。
pub fn detect_default_save_root_detailed() -> Option<AutoDetectedSaveRoot> {
    if let Ok(explicit) = env::var("PALPAGOS_SAVE_ROOT") {
        let p = normalize_user_save_path(&explicit);
        if p.exists() {
            let wc = discover_worlds(&p).len();
            return Some(AutoDetectedSaveRoot {
                path: p,
                source: SaveRootSource::Env,
                from_saved_config: false,
                world_count: wc,
            });
        }
    }
    if let Some(saved) = load_saved_save_root() {
        let wc = discover_worlds(&saved).len();
        if wc > 0 {
            return Some(AutoDetectedSaveRoot {
                path: saved,
                source: SaveRootSource::SavedConfig,
                from_saved_config: true,
                world_count: wc,
            });
        }
    }

    let mut sp_candidates: Vec<PathBuf> = Vec::new();
    if let Ok(local_app_data) = env::var("LOCALAPPDATA") {
        sp_candidates.push(
            PathBuf::from(local_app_data)
                .join("Pal")
                .join("Saved")
                .join("SaveGames"),
        );
    }
    if let Ok(home) = env::var("HOME") {
        sp_candidates.push(
            PathBuf::from(home).join(
                ".local/share/Steam/steamapps/compatdata/1623730/pfx/drive_c/users/steamuser/AppData/Local/Pal/Saved/SaveGames",
            ),
        );
    }
    let mut server_candidates: Vec<PathBuf> = Vec::new();
    collect_pal_server_candidates(&mut server_candidates);

    let mut all_candidates = sp_candidates.clone();
    for p in &server_candidates {
        if !all_candidates.contains(p) {
            all_candidates.push(p.clone());
        }
    }

    let best = pick_best_save_root(&all_candidates)?;
    let wc = discover_worlds(&best).len();
    let source = if server_candidates.contains(&best) && !sp_candidates.contains(&best) {
        SaveRootSource::PalServer
    } else {
        SaveRootSource::Singleplayer
    };
    Some(AutoDetectedSaveRoot {
        path: best,
        source,
        from_saved_config: false,
        world_count: wc,
    })
}

/// 自动探测本机《幻兽帕鲁》默认存档根目录（含环境变量、记住的目录、单机默认与 Steam PalServer 专属服）。
#[allow(dead_code)]
pub fn detect_default_save_root() -> Option<PathBuf> {
    detect_default_save_root_detailed().map(|r| r.path)
}

/// 启动只读本地伴侣微服务（强制仅绑定 `127.0.0.1`），返回可编程控制的句柄（用于集成测试）。
#[cfg(test)]
pub fn start_bridge_server(config: ServerConfig) -> std::io::Result<RunningBridgeServer> {
    let bind_addr = SocketAddr::from(([127, 0, 0, 1], config.port));
    let listener = TcpListener::bind(bind_addr)?;
    let actual_addr = listener.local_addr()?;
    let shutdown = Arc::new(AtomicBool::new(false));
    let shutdown_loop = Arc::clone(&shutdown);
    let runtime = Arc::new(BridgeRuntime::new(config, actual_addr.port()));
    let init_worlds = discover_worlds(&runtime.current_save_root());
    runtime
        .cached_world_count
        .store(init_worlds.len(), Ordering::SeqCst);

    let handle = thread::spawn(move || {
        for incoming in listener.incoming() {
            if shutdown_loop.load(Ordering::SeqCst) {
                break;
            }
            match incoming {
                Ok(mut stream) => {
                    if shutdown_loop.load(Ordering::SeqCst) {
                        break;
                    }
                    let Some(slot) = try_acquire_connection_slot(&runtime.active_connections)
                    else {
                        write_json(
                            &mut stream,
                            &ResponseOptions {
                                status: 503,
                                reason: "Service Unavailable",
                                allowed_origin: None,
                                include_pna: false,
                                extra_headers: &[],
                            },
                            &json!({ "error": "TOO_MANY_CONNECTIONS", "message": "本地连接数达到上限，请稍后重试。" }),
                        );
                        continue;
                    };
                    let rt = Arc::clone(&runtime);
                    thread::spawn(move || {
                        let _slot = slot;
                        handle_client_connection(stream, &rt);
                    });
                }
                Err(e) => {
                    if !shutdown_loop.load(Ordering::SeqCst) {
                        eprintln!("[pal-save-cli] 接受本地连接失败: {e}");
                    }
                }
            }
        }
    });

    Ok(RunningBridgeServer {
        addr: actual_addr,
        shutdown,
        handle: Some(handle),
    })
}

fn print_server_banner(actual_addr: SocketAddr, world_count: usize) {
    eprintln!("================================================================");
    eprintln!("《帕洛斯图志》本地只读伴侣微服务已启动（纯只读，绝不修改存档）");
    eprintln!("  监听地址: http://{actual_addr}（仅本机 127.0.0.1 可访问）");
    if world_count == 0 {
        eprintln!("  存档状态: 当前未挂载有效世界存档（发现 0 个世界）");
        eprintln!("  解决提示: 1) 直接把包含 Level.sav 的世界文件夹拖进浏览器网页即可使用；");
        eprintln!("            2) 如需实时跟进开服存档，可右击托盘图标选「重新选择存档目录…」或运行：");
        eprintln!("               palpagos-atlas.exe --dir \"<含 Level.sav 的世界文件夹或 SaveGames\\0>\"");
    } else {
        eprintln!("  存档状态: 已挂载存档目录（发现 {world_count} 个世界，路径已脱敏隐藏）");
    }
    eprintln!("  只读接口: GET /api/health | /api/worlds | /api/status | /api/save");
    eprintln!("  退出方式: 右击任务栏右下角托盘图标选「退出」，或在本窗口按 Ctrl+C");
    eprintln!("================================================================");
}

fn accept_loop(listener: TcpListener, runtime: Arc<BridgeRuntime>) {
    for incoming in listener.incoming() {
        match incoming {
            Ok(mut stream) => {
                let Some(slot) = try_acquire_connection_slot(&runtime.active_connections) else {
                    write_json(
                        &mut stream,
                        &ResponseOptions {
                            status: 503,
                            reason: "Service Unavailable",
                            allowed_origin: None,
                            include_pna: false,
                            extra_headers: &[],
                        },
                        &json!({ "error": "TOO_MANY_CONNECTIONS", "message": "本地连接数达到上限，请稍后重试。" }),
                    );
                    continue;
                };
                let rt = Arc::clone(&runtime);
                thread::spawn(move || {
                    let _slot = slot;
                    handle_client_connection(stream, &rt);
                });
            }
            Err(e) => {
                eprintln!("[pal-save-cli] 接受本地连接失败: {e}");
            }
        }
    }
}

/// 在后台线程启动只读本地伴侣微服务（供 Windows 系统托盘主线程托管退出与热切存档目录）。
#[allow(dead_code)]
pub fn start_bridge_server_background(config: ServerConfig) -> std::io::Result<RunningBridgeHandle> {
    let bind_addr = SocketAddr::from(([127, 0, 0, 1], config.port));
    let listener = TcpListener::bind(bind_addr)?;
    let actual_addr = listener.local_addr()?;
    let runtime = Arc::new(BridgeRuntime::new(config, actual_addr.port()));

    let world_count = discover_worlds(&runtime.current_save_root()).len();
    runtime
        .cached_world_count
        .store(world_count, Ordering::SeqCst);
    print_server_banner(actual_addr, world_count);

    let rt_loop = Arc::clone(&runtime);
    thread::spawn(move || accept_loop(listener, rt_loop));

    Ok(RunningBridgeHandle {
        addr: actual_addr,
        runtime,
    })
}

/// 阻塞运行只读本地伴侣微服务，直到进程被外部信号终止。
pub fn run_bridge_server_blocking<F>(config: ServerConfig, on_ready: F) -> std::io::Result<()>
where
    F: FnOnce(SocketAddr),
{
    let bind_addr = SocketAddr::from(([127, 0, 0, 1], config.port));
    let listener = TcpListener::bind(bind_addr)?;
    let actual_addr = listener.local_addr()?;
    let runtime = Arc::new(BridgeRuntime::new(config, actual_addr.port()));

    let worlds = discover_worlds(&runtime.current_save_root());
    runtime
        .cached_world_count
        .store(worlds.len(), Ordering::SeqCst);
    print_server_banner(actual_addr, worlds.len());

    on_ready(actual_addr);
    accept_loop(listener, runtime);
    Ok(())
}

// ============================================================================
// HTTP 请求解析与安全边界（仅 GET / OPTIONS + Origin 白名单 + PNA）
// ============================================================================

struct HttpRequest {
    method: String,
    path: String,
    query: HashMap<String, String>,
    headers: HashMap<String, String>,
    body: Vec<u8>,
}

fn apply_remaining_read_deadline(
    stream: &TcpStream,
    deadline: Instant,
) -> Result<(), (u16, &'static str)> {
    let now = Instant::now();
    if now >= deadline {
        return Err((408, "Request Timeout"));
    }
    let rem = deadline.duration_since(now).min(Duration::from_secs(3));
    let _ = stream.set_read_timeout(Some(rem));
    Ok(())
}

fn read_bounded_line(
    reader: &mut BufReader<&mut TcpStream>,
    total_bytes: &mut usize,
    max_total_bytes: usize,
    deadline: Instant,
) -> Result<Option<String>, (u16, &'static str)> {
    let mut line_bytes = Vec::new();
    loop {
        let remaining = max_total_bytes.saturating_sub(*total_bytes);
        if remaining == 0 {
            return Err((431, "Request Header Fields Too Large"));
        }
        apply_remaining_read_deadline(reader.get_ref(), deadline)?;
        let chunk = reader.fill_buf().map_err(|e| match e.kind() {
            std::io::ErrorKind::TimedOut | std::io::ErrorKind::WouldBlock => {
                (408u16, "Request Timeout")
            }
            _ => (400u16, "Bad Request"),
        })?;
        if chunk.is_empty() {
            if line_bytes.is_empty() {
                return Ok(None);
            }
            return Ok(Some(String::from_utf8_lossy(&line_bytes).into_owned()));
        }
        let scan_len = chunk.len().min(remaining);
        if let Some(pos) = chunk[..scan_len].iter().position(|&b| b == b'\n') {
            let take = pos + 1;
            line_bytes.extend_from_slice(&chunk[..take]);
            reader.consume(take);
            *total_bytes += take;
            return Ok(Some(String::from_utf8_lossy(&line_bytes).into_owned()));
        }
        line_bytes.extend_from_slice(&chunk[..scan_len]);
        reader.consume(scan_len);
        *total_bytes += scan_len;
        if *total_bytes >= max_total_bytes {
            return Err((431, "Request Header Fields Too Large"));
        }
    }
}

fn read_http_request(stream: &mut TcpStream) -> Result<HttpRequest, (u16, &'static str)> {
    let deadline = Instant::now() + Duration::from_secs(REQUEST_TOTAL_TIMEOUT_SECS);
    let _ = stream.set_read_timeout(Some(Duration::from_secs(3)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(15)));

    let mut reader = BufReader::new(stream);
    let mut total_bytes = 0usize;

    let Some(request_line) =
        read_bounded_line(&mut reader, &mut total_bytes, MAX_REQUEST_HEADER_BYTES, deadline)?
    else {
        return Err((400, "Empty Request"));
    };

    let mut parts = request_line.split_whitespace();
    let method = parts
        .next()
        .ok_or((400u16, "Bad Request"))?
        .to_ascii_uppercase();
    let raw_target = parts.next().ok_or((400u16, "Bad Request"))?;
    let _version = parts.next().ok_or((400u16, "Bad Request"))?;

    let (path, query) = split_path_and_query(raw_target);

    let mut headers = HashMap::new();
    let mut saw_header_end = false;
    while let Some(line) =
        read_bounded_line(&mut reader, &mut total_bytes, MAX_REQUEST_HEADER_BYTES, deadline)?
    {
        let trimmed = line.trim_end_matches(['\r', '\n']);
        if trimmed.is_empty() {
            saw_header_end = true;
            break;
        }
        if let Some((k, v)) = trimmed.split_once(':') {
            let key = k.trim().to_ascii_lowercase();
            let val = v.trim().to_string();
            if matches!(
                key.as_str(),
                "host" | "origin" | "content-length" | "transfer-encoding"
            ) && headers.contains_key(&key)
            {
                return Err((400, "Bad Request"));
            }
            headers.insert(key, val);
        } else {
            return Err((400, "Bad Request"));
        }
    }
    if !saw_header_end {
        return Err((400, "Bad Request"));
    }
    if headers.contains_key("transfer-encoding") {
        return Err((501, "Not Implemented"));
    }

    let mut body = Vec::new();
    if let Some(cl_raw) = headers.get("content-length") {
        let cl = cl_raw
            .trim()
            .parse::<usize>()
            .map_err(|_| (400u16, "Bad Request"))?;
        if cl > MAX_REQUEST_BODY_BYTES {
            return Err((413, "Payload Too Large"));
        }
        if cl > 0 {
            body.resize(cl, 0);
            let mut offset = 0usize;
            while offset < cl {
                apply_remaining_read_deadline(reader.get_ref(), deadline)?;
                match reader.read(&mut body[offset..]) {
                    Ok(0) => return Err((400, "Bad Request")),
                    Ok(n) => offset += n,
                    Err(e)
                        if matches!(
                            e.kind(),
                            std::io::ErrorKind::TimedOut | std::io::ErrorKind::WouldBlock
                        ) =>
                    {
                        return Err((408, "Request Timeout"));
                    }
                    Err(_) => return Err((400, "Bad Request")),
                }
            }
        }
    }

    Ok(HttpRequest {
        method,
        path,
        query,
        headers,
        body,
    })
}

fn split_path_and_query(raw_target: &str) -> (String, HashMap<String, String>) {
    let (path_part, query_part) = match raw_target.split_once('?') {
        Some((p, q)) => (p, Some(q)),
        None => (raw_target, None),
    };
    let mut query = HashMap::new();
    if let Some(q) = query_part {
        for pair in q.split('&') {
            if pair.is_empty() {
                continue;
            }
            let (k, v) = match pair.split_once('=') {
                Some((k, v)) => (percent_decode(k), percent_decode(v)),
                None => (percent_decode(pair), String::new()),
            };
            query.insert(k, v);
        }
    }
    (path_part.to_string(), query)
}

fn percent_decode(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(hi), Some(lo)) = (hex_val(bytes[i + 1]), hex_val(bytes[i + 2])) {
                out.push((hi << 4) | lo);
                i += 3;
                continue;
            }
        } else if bytes[i] == b'+' {
            out.push(b' ');
            i += 1;
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn hex_val(b: u8) -> Option<u8> {
    match b {
        b'0'..=b'9' => Some(b - b'0'),
        b'a'..=b'f' => Some(b - b'a' + 10),
        b'A'..=b'F' => Some(b - b'A' + 10),
        _ => None,
    }
}

/// 严格校验浏览器 `Origin`，防范任意第三方网页跨站窃取本机存档。
pub fn is_allowed_origin(origin: &str, extra_allowed: &[String]) -> bool {
    let trimmed = origin.trim();
    if trimmed.is_empty() || trimmed.contains(['\r', '\n', ' ']) {
        return false;
    }
    if DEFAULT_ALLOWED_HTTPS_ORIGINS
        .iter()
        .any(|o| o.eq_ignore_ascii_case(trimmed))
    {
        return true;
    }
    if extra_allowed
        .iter()
        .any(|o| o.trim().eq_ignore_ascii_case(trimmed))
    {
        return true;
    }
    // 允许本机 http://localhost[:port]、http://127.0.0.1[:port]、http://[::1][:port]
    let Some(host_port) = trimmed.strip_prefix("http://") else {
        return false;
    };
    if host_port.contains(['/', '@', '?', '#']) {
        return false;
    }
    is_loopback_host_port(host_port)
}

fn is_loopback_host_port(host_port: &str) -> bool {
    if let Some(rest) = host_port.strip_prefix("[::1]") {
        return rest.is_empty() || is_valid_port_suffix(rest);
    }
    let (host, port_suffix) = match host_port.split_once(':') {
        Some((h, p)) => (h, Some(p)),
        None => (host_port, None),
    };
    if !host.eq_ignore_ascii_case("localhost") && host != "127.0.0.1" {
        return false;
    }
    match port_suffix {
        None => true,
        Some(p) => !p.is_empty() && p.bytes().all(|b| b.is_ascii_digit()) && p.parse::<u16>().is_ok(),
    }
}

fn is_valid_port_suffix(suffix: &str) -> bool {
    let Some(p) = suffix.strip_prefix(':') else {
        return false;
    };
    !p.is_empty() && p.bytes().all(|b| b.is_ascii_digit()) && p.parse::<u16>().is_ok()
}

fn normalize_etag(raw: &str) -> &str {
    let trimmed = raw.trim();
    let without_weak = trimmed.strip_prefix("W/").unwrap_or(trimmed).trim();
    without_weak.trim_matches('"')
}

fn if_none_match_matches(header_value: &str, current_fp: &str) -> bool {
    header_value
        .split(',')
        .any(|item| item.trim() == "*" || normalize_etag(item) == current_fp)
}

struct ResponseOptions<'a> {
    status: u16,
    reason: &'static str,
    allowed_origin: Option<&'a str>,
    include_pna: bool,
    extra_headers: &'a [(&'a str, String)],
}

fn write_http_response(
    stream: &mut TcpStream,
    opts: &ResponseOptions<'_>,
    content_type: Option<&str>,
    body: &[u8],
) {
    let has_custom_cache_control = opts
        .extra_headers
        .iter()
        .any(|(k, _)| k.eq_ignore_ascii_case("cache-control"));
    let mut head = format!(
        "HTTP/1.1 {} {}\r\n\
         Connection: close\r\n\
         X-Content-Type-Options: nosniff\r\n",
        opts.status, opts.reason
    );
    if !has_custom_cache_control {
        head.push_str("Cache-Control: no-store\r\n");
    }
    if let Some(origin) = opts.allowed_origin {
        head.push_str(&format!(
            "Access-Control-Allow-Origin: {origin}\r\n\
             Vary: Origin\r\n\
             Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n\
             Access-Control-Allow-Headers: If-None-Match, Content-Type, X-Pal-Update-Action, X-Pal-Update-Token, X-Pal-Bridge-Action\r\n\
             Access-Control-Expose-Headers: ETag, X-Pal-World-Id, X-Pal-Fingerprint\r\n"
        ));
        if opts.include_pna {
            head.push_str("Access-Control-Allow-Private-Network: true\r\n");
        }
    }
    for (k, v) in opts.extra_headers {
        head.push_str(&format!("{k}: {v}\r\n"));
    }
    if let Some(ct) = content_type {
        head.push_str(&format!("Content-Type: {ct}\r\n"));
    }
    if opts.status != 204 && opts.status != 304 {
        head.push_str(&format!("Content-Length: {}\r\n", body.len()));
    }
    head.push_str("\r\n");

    let _ = stream.write_all(head.as_bytes());
    if !body.is_empty() && opts.status != 204 && opts.status != 304 {
        let _ = stream.write_all(body);
    }
    let _ = stream.flush();
    let _ = stream.shutdown(std::net::Shutdown::Write);
}

fn write_json(stream: &mut TcpStream, opts: &ResponseOptions<'_>, value: &Value) {
    let body = serde_json::to_vec(value).unwrap_or_else(|_| b"{}".to_vec());
    write_http_response(stream, opts, Some("application/json; charset=utf-8"), &body);
}

fn handle_client_connection(mut stream: TcpStream, rt: &BridgeRuntime) {
    let req = match read_http_request(&mut stream) {
        Ok(r) => r,
        Err((code, reason)) => {
            write_json(
                &mut stream,
                &ResponseOptions {
                    status: code,
                    reason,
                    allowed_origin: None,
                    include_pna: false,
                    extra_headers: &[],
                },
                &json!({ "error": "BAD_REQUEST", "message": reason }),
            );
            return;
        }
    };

    match req.headers.get("host").map(|s| s.trim()) {
        Some(host) if is_loopback_host_port(host) => {}
        _ => {
            write_json(
                &mut stream,
                &ResponseOptions {
                    status: 403,
                    reason: "Forbidden",
                    allowed_origin: None,
                    include_pna: false,
                    extra_headers: &[],
                },
                &json!({
                    "error": "HOST_FORBIDDEN",
                    "message": "拒绝缺失或非本机回环 Host 访问（防范 DNS Rebinding）。"
                }),
            );
            return;
        }
    }

    let origin_header = req.headers.get("origin").map(String::as_str);
    let wants_pna = req
        .headers
        .get("access-control-request-private-network")
        .is_some_and(|v| v.eq_ignore_ascii_case("true"));

    let allowed_origin = match origin_header {
        Some(orig) => {
            if is_allowed_origin(orig, &rt.config.extra_allowed_origins) {
                Some(orig)
            } else {
                write_json(
                    &mut stream,
                    &ResponseOptions {
                        status: 403,
                        reason: "Forbidden",
                        allowed_origin: None,
                        include_pna: false,
                        extra_headers: &[],
                    },
                    &json!({
                        "error": "ORIGIN_FORBIDDEN",
                        "message": "拒绝来自未授权来源的跨站本地存档访问（如需信任自定义来源，请使用 --allow-origin 启动）。"
                    }),
                );
                return;
            }
        }
        None => None,
    };

    if req.method == "OPTIONS" {
        write_http_response(
            &mut stream,
            &ResponseOptions {
                status: 204,
                reason: "No Content",
                allowed_origin,
                include_pna: wants_pna || allowed_origin.is_some(),
                extra_headers: &[],
            },
            None,
            &[],
        );
        return;
    }

    // 仅允许受防跨站头与会话令牌保护的更新/目录配置端点使用 POST；所有存档读取路由严格维持只读 GET / OPTIONS。
    if req.method == "POST" {
        match req.path.as_str() {
            "/api/update/apply" => {
                handle_update_apply(&mut stream, rt, &req, allowed_origin);
                return;
            }
            "/api/save-root" => {
                handle_save_root_set(&mut stream, rt, &req, allowed_origin);
                return;
            }
            "/api/save-root/pick" => {
                handle_save_root_pick(&mut stream, rt, &req, allowed_origin);
                return;
            }
            _ => {}
        }
    }

    if req.method != "GET" {
        let allow_hdr = [("Allow", "GET, OPTIONS".to_string())];
        write_json(
            &mut stream,
            &ResponseOptions {
                status: 405,
                reason: "Method Not Allowed",
                allowed_origin,
                include_pna: false,
                extra_headers: &allow_hdr,
            },
            &json!({
                "error": "READ_ONLY_SERVICE",
                "message": "存档接口严格只读，仅支持 GET 与 OPTIONS 请求。"
            }),
        );
        return;
    }

    match req.path.as_str() {
        "/api/health" => handle_health(&mut stream, rt, allowed_origin),
        "/api/worlds" => handle_worlds(&mut stream, rt, allowed_origin),
        "/api/status" => handle_status(&mut stream, rt, &req, allowed_origin),
        "/api/save" | "/api/save/latest" => handle_save(&mut stream, rt, &req, allowed_origin),
        "/api/save-root" => handle_save_root_get(&mut stream, rt, allowed_origin),
        "/api/update/status" => handle_update_status(&mut stream, rt, allowed_origin),
        "/api/update/manifest" => handle_update_manifest(&mut stream, rt, &req, allowed_origin),
        path if !path.starts_with("/api/") => {
            if let Some(ref web_dir) = rt.config.static_web_dir {
                handle_static_file(&mut stream, web_dir, path, allowed_origin);
            } else if has_embedded_web() {
                handle_embedded_static_file(&mut stream, path, allowed_origin);
            } else {
                write_json(
                    &mut stream,
                    &ResponseOptions {
                        status: 404,
                        reason: "Not Found",
                        allowed_origin,
                        include_pna: false,
                        extra_headers: &[],
                    },
                    &json!({ "error": "NOT_FOUND", "message": "未知接口路径" }),
                );
            }
        }
        _ => write_json(
            &mut stream,
            &ResponseOptions {
                status: 404,
                reason: "Not Found",
                allowed_origin,
                include_pna: false,
                extra_headers: &[],
            },
            &json!({ "error": "NOT_FOUND", "message": "未知接口路径" }),
        ),
    }
}

fn guess_content_type(path: &Path) -> &'static str {
    match path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .as_deref()
    {
        Some("html") => "text/html; charset=utf-8",
        Some("js") | Some("mjs") => "application/javascript; charset=utf-8",
        Some("css") => "text/css; charset=utf-8",
        Some("json") => "application/json; charset=utf-8",
        Some("wasm") => "application/wasm",
        Some("webp") => "image/webp",
        Some("png") => "image/png",
        Some("jpg") | Some("jpeg") => "image/jpeg",
        Some("svg") => "image/svg+xml",
        Some("ico") => "image/x-icon",
        Some("txt") => "text/plain; charset=utf-8",
        Some("xml") => "application/xml; charset=utf-8",
        _ => "application/octet-stream",
    }
}

fn percent_decode_path(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(hi), Some(lo)) = (hex_val(bytes[i + 1]), hex_val(bytes[i + 2])) {
                out.push((hi << 4) | lo);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn sanitize_static_rel_path(req_path: &str) -> Result<String, ()> {
    let decoded = percent_decode_path(req_path);
    let trimmed = decoded.trim_start_matches('/');
    if trimmed.is_empty() {
        return Ok("index.html".to_string());
    }
    if trimmed.contains('\\')
        || trimmed.contains('\0')
        || trimmed.contains(':')
        || trimmed.chars().any(|c| c.is_control())
    {
        return Err(());
    }
    let mut parts = Vec::new();
    for comp in Path::new(trimmed).components() {
        match comp {
            Component::Normal(seg) => {
                let s = seg.to_str().ok_or(())?;
                if s.is_empty() || s == "." || s == ".." {
                    return Err(());
                }
                parts.push(s);
            }
            _ => return Err(()),
        }
    }
    if parts.is_empty() {
        Ok("index.html".to_string())
    } else {
        Ok(parts.join("/"))
    }
}

fn static_cache_control_for(rel: &str, ext_source: &Path) -> &'static str {
    if rel.starts_with("wasm/") {
        return "no-cache";
    }
    match ext_source
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_ascii_lowercase()
        .as_str()
    {
        "html" | "json" | "wasm" => "no-cache",
        "js" | "mjs" | "css" if rel.starts_with("assets/") => "public, max-age=31536000, immutable",
        _ => "public, max-age=3600",
    }
}

fn handle_static_file(
    stream: &mut TcpStream,
    web_root: &Path,
    req_path: &str,
    allowed_origin: Option<&str>,
) {
    let Ok(rel) = sanitize_static_rel_path(req_path) else {
        write_http_response(
            stream,
            &ResponseOptions {
                status: 403,
                reason: "Forbidden",
                allowed_origin,
                include_pna: false,
                extra_headers: &[],
            },
            Some("text/plain; charset=utf-8"),
            b"Forbidden",
        );
        return;
    };

    let Ok(canon_root) = fs::canonicalize(web_root) else {
        write_http_response(
            stream,
            &ResponseOptions {
                status: 404,
                reason: "Not Found",
                allowed_origin,
                include_pna: false,
                extra_headers: &[],
            },
            Some("text/plain; charset=utf-8"),
            b"Offline web root missing",
        );
        return;
    };

    let candidate = web_root.join(&rel);
    let target = if candidate.is_file() {
        candidate
    } else if !rel.contains('.') {
        web_root.join("index.html")
    } else {
        candidate
    };

    let Ok(canon_target) = fs::canonicalize(&target) else {
        write_http_response(
            stream,
            &ResponseOptions {
                status: 404,
                reason: "Not Found",
                allowed_origin,
                include_pna: false,
                extra_headers: &[],
            },
            Some("text/plain; charset=utf-8"),
            b"Not Found",
        );
        return;
    };

    if !canon_target.starts_with(&canon_root) || !canon_target.is_file() {
        write_http_response(
            stream,
            &ResponseOptions {
                status: 403,
                reason: "Forbidden",
                allowed_origin,
                include_pna: false,
                extra_headers: &[],
            },
            Some("text/plain; charset=utf-8"),
            b"Forbidden",
        );
        return;
    }

    match fs::read(&canon_target) {
        Ok(bytes) => {
            // 增量更新可能会在不重启进程的情况下替换 web/ 文件；对入口 HTML/JSON 禁强缓存，确保刷新立即生效
            let cache_val = static_cache_control_for(&rel, &canon_target);
            let cache_hdr = [("Cache-Control", cache_val.to_string())];
            write_http_response(
                stream,
                &ResponseOptions {
                    status: 200,
                    reason: "OK",
                    allowed_origin,
                    include_pna: false,
                    extra_headers: &cache_hdr,
                },
                Some(guess_content_type(&canon_target)),
                &bytes,
            );
        }
        Err(_) => {
            write_http_response(
                stream,
                &ResponseOptions {
                    status: 500,
                    reason: "Internal Server Error",
                    allowed_origin,
                    include_pna: false,
                    extra_headers: &[],
                },
                Some("text/plain; charset=utf-8"),
                b"Read failed",
            );
        }
    }
}

fn handle_embedded_static_file(
    stream: &mut TcpStream,
    req_path: &str,
    allowed_origin: Option<&str>,
) {
    let Ok(rel) = sanitize_static_rel_path(req_path) else {
        write_http_response(
            stream,
            &ResponseOptions {
                status: 403,
                reason: "Forbidden",
                allowed_origin,
                include_pna: false,
                extra_headers: &[],
            },
            Some("text/plain; charset=utf-8"),
            b"Forbidden",
        );
        return;
    };

    let (served_rel, bytes) = if let Some(b) = lookup_embedded_asset(&rel) {
        (rel.as_str(), b)
    } else if !rel.contains('.') {
        if let Some(b) = lookup_embedded_asset("index.html") {
            ("index.html", b)
        } else {
            write_http_response(
                stream,
                &ResponseOptions {
                    status: 404,
                    reason: "Not Found",
                    allowed_origin,
                    include_pna: false,
                    extra_headers: &[],
                },
                Some("text/plain; charset=utf-8"),
                b"Not Found",
            );
            return;
        }
    } else {
        write_http_response(
            stream,
            &ResponseOptions {
                status: 404,
                reason: "Not Found",
                allowed_origin,
                include_pna: false,
                extra_headers: &[],
            },
            Some("text/plain; charset=utf-8"),
            b"Not Found",
        );
        return;
    };

    let served_path = Path::new(served_rel);
    let cache_val = static_cache_control_for(served_rel, served_path);
    let cache_hdr = [("Cache-Control", cache_val.to_string())];
    write_http_response(
        stream,
        &ResponseOptions {
            status: 200,
            reason: "OK",
            allowed_origin,
            include_pna: false,
            extra_headers: &cache_hdr,
        },
        Some(guess_content_type(served_path)),
        bytes,
    );
}

fn handle_health(stream: &mut TcpStream, rt: &BridgeRuntime, allowed_origin: Option<&str>) {
    let gen = rt.save_root_generation.load(Ordering::SeqCst);
    let (cur_root, cur_source) = rt.current_save_root_with_source();
    let mounted = !is_empty_save_root_placeholder(&cur_root) && cur_root.exists();
    let display_path = if mounted {
        Some(mask_path_for_display(&cur_root))
    } else {
        None
    };
    let worlds = rt.discover_worlds_and_update_count(&cur_root, gen);
    let default_world_id = worlds.first().map(|w| w.world_id.as_str());
    write_json(
        stream,
        &ResponseOptions {
            status: 200,
            reason: "OK",
            allowed_origin,
            include_pna: false,
            extra_headers: &[],
        },
        &json!({
            "ok": true,
            "service": "pal-save-cli",
            "version": env!("CARGO_PKG_VERSION"),
            "mode": "read-only",
            "offlineWeb": rt.config.static_web_dir.is_some() || has_embedded_web(),
            "embeddedWeb": has_embedded_web(),
            "supportsSelfUpdate": detect_updater_script().is_some(),
            "supportsSaveRootConfig": true,
            "saveRootMounted": mounted,
            "saveRootSource": if mounted { cur_source.as_str() } else { SaveRootSource::Unmounted.as_str() },
            "saveRootDisplay": display_path,
            "port": rt.listen_port,
            "pid": std::process::id(),
            "updateToken": rt.update_token,
            "worldCount": worlds.len(),
            "defaultWorldId": default_world_id,
        }),
    );
}

fn verify_mutating_bridge_request(
    stream: &mut TcpStream,
    rt: &BridgeRuntime,
    req: &HttpRequest,
    allowed_origin: Option<&str>,
    action_header: &str,
    expected_action: &str,
) -> bool {
    if allowed_origin.is_none() {
        write_json(
            stream,
            &ResponseOptions {
                status: 403,
                reason: "Forbidden",
                allowed_origin: None,
                include_pna: false,
                extra_headers: &[],
            },
            &json!({
                "error": "ORIGIN_REQUIRED",
                "message": "该操作必须来自受信任的工作台页面来源（缺少 Origin 请求头）。"
            }),
        );
        return false;
    }

    let csrf_ok = req
        .headers
        .get(action_header)
        .is_some_and(|v| v.eq_ignore_ascii_case(expected_action));
    if !csrf_ok {
        write_json(
            stream,
            &ResponseOptions {
                status: 403,
                reason: "Forbidden",
                allowed_origin,
                include_pna: false,
                extra_headers: &[],
            },
            &json!({
                "error": "CSRF_GUARD_REQUIRED",
                "message": format!("缺少合法的防跨站确认请求头（{action_header}: {expected_action}）。")
            }),
        );
        return false;
    }

    let token_ok = req
        .headers
        .get(UPDATE_TOKEN_HEADER)
        .is_some_and(|v| constant_time_eq(v.trim(), &rt.update_token));
    if !token_ok {
        write_json(
            stream,
            &ResponseOptions {
                status: 403,
                reason: "Forbidden",
                allowed_origin,
                include_pna: false,
                extra_headers: &[],
            },
            &json!({
                "error": "UPDATE_TOKEN_INVALID",
                "message": "本机会话令牌缺失或已失效，请刷新页面后重试。"
            }),
        );
        return false;
    }
    true
}

fn build_world_summaries(rt: &BridgeRuntime, worlds: &[DiscoveredWorld]) -> Vec<Value> {
    let mut items = Vec::with_capacity(worlds.len());
    for (idx, w) in worlds.iter().enumerate() {
        let preview = resolve_world_preview(rt, w, idx + 1);
        items.push(json!({
            "worldId": w.world_id,
            "worldName": preview.world_name,
            "inGameDay": preview.in_game_day,
            "hostPlayerLevel": preview.host_player_level,
            "lastModifiedMs": w.last_modified_ms,
            "fingerprint": w.fingerprint,
            "playerCount": w.player_savs.len(),
            "loadedParts": w.loaded_parts,
        }));
    }
    items
}

fn handle_save_root_get(stream: &mut TcpStream, rt: &BridgeRuntime, allowed_origin: Option<&str>) {
    let gen = rt.save_root_generation.load(Ordering::SeqCst);
    let (cur_root, cur_source) = rt.current_save_root_with_source();
    let mounted = !is_empty_save_root_placeholder(&cur_root) && cur_root.exists();
    let worlds = rt.discover_worlds_and_update_count(&cur_root, gen);
    let cur_key = if mounted {
        Some(canonical_dedup_key(&cur_root))
    } else {
        None
    };

    let candidates: Vec<Value> = discover_candidate_save_roots()
        .into_iter()
        .map(|c| {
            let is_current = cur_key
                .as_deref()
                .is_some_and(|k| k == canonical_dedup_key(&c.path));
            json!({
                "id": c.id,
                "source": c.source.as_str(),
                "displayPath": mask_path_for_display(&c.path),
                "worldCount": c.world_count,
                "isCurrent": is_current,
            })
        })
        .collect();

    write_json(
        stream,
        &ResponseOptions {
            status: 200,
            reason: "OK",
            allowed_origin,
            include_pna: false,
            extra_headers: &[],
        },
        &json!({
            "ok": true,
            "mounted": mounted,
            "displayPath": if mounted { Some(mask_path_for_display(&cur_root)) } else { None },
            "source": if mounted { cur_source.as_str() } else { SaveRootSource::Unmounted.as_str() },
            "worldCount": worlds.len(),
            "canBrowseFolder": cfg!(target_os = "windows"),
            "candidates": candidates,
        }),
    );
}

fn handle_save_root_set(
    stream: &mut TcpStream,
    rt: &BridgeRuntime,
    req: &HttpRequest,
    allowed_origin: Option<&str>,
) {
    if !verify_mutating_bridge_request(
        stream,
        rt,
        req,
        allowed_origin,
        BRIDGE_ACTION_HEADER,
        "set-save-root",
    ) {
        return;
    }

    let payload: Value = match serde_json::from_slice(&req.body) {
        Ok(v) => v,
        Err(_) => {
            write_json(
                stream,
                &ResponseOptions {
                    status: 400,
                    reason: "Bad Request",
                    allowed_origin,
                    include_pna: false,
                    extra_headers: &[],
                },
                &json!({
                    "error": "INVALID_JSON",
                    "message": "请求体格式无效。"
                }),
            );
            return;
        }
    };

    let (target_path, target_source) = if let Some(cid) = payload
        .get("candidateId")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        let found = discover_candidate_save_roots()
            .into_iter()
            .find(|c| c.id == cid);
        match found {
            Some(c) => (c.path, c.source),
            None => {
                write_json(
                    stream,
                    &ResponseOptions {
                        status: 404,
                        reason: "Not Found",
                        allowed_origin,
                        include_pna: false,
                        extra_headers: &[],
                    },
                    &json!({
                        "error": "CANDIDATE_NOT_FOUND",
                        "message": "候选目录已失效或不存在，请刷新后重试或手动粘贴路径。"
                    }),
                );
                return;
            }
        }
    } else if let Some(raw_path) = payload.get("path").and_then(Value::as_str) {
        (normalize_user_save_path(raw_path), SaveRootSource::Custom)
    } else {
        write_json(
            stream,
            &ResponseOptions {
                status: 400,
                reason: "Bad Request",
                allowed_origin,
                include_pna: false,
                extra_headers: &[],
            },
            &json!({
                "error": "EMPTY_PATH",
                "message": "请先输入或选择存档目录路径。"
            }),
        );
        return;
    };

    if let Err((code, msg)) = validate_save_root_path(&target_path) {
        write_json(
            stream,
            &ResponseOptions {
                status: 400,
                reason: "Bad Request",
                allowed_origin,
                include_pna: false,
                extra_headers: &[],
            },
            &json!({
                "error": code,
                "message": msg,
                "displayPath": mask_path_for_display(&target_path),
            }),
        );
        return;
    }

    let worlds = discover_worlds(&target_path);
    if worlds.is_empty() {
        write_json(
            stream,
            &ResponseOptions {
                status: 422,
                reason: "Unprocessable Entity",
                allowed_origin,
                include_pna: false,
                extra_headers: &[],
            },
            &json!({
                "error": "NO_WORLDS_IN_DIR",
                "message": "目录存在，但未扫描到 Level.sav 世界存档（已保留原目录）。请再往里进到 SaveGames\\0 或直接包含 Level.sav 的具体世界文件夹。",
                "displayPath": mask_path_for_display(&target_path),
                "worldCount": 0,
            }),
        );
        return;
    }

    let (applied_worlds, persisted) =
        rt.set_save_root_with_source(target_path.clone(), target_source, Some(worlds), true);
    let items = build_world_summaries(rt, &applied_worlds);
    let default_world_id = applied_worlds.first().map(|w| w.world_id.as_str());

    write_json(
        stream,
        &ResponseOptions {
            status: 200,
            reason: "OK",
            allowed_origin,
            include_pna: false,
            extra_headers: &[],
        },
        &json!({
            "ok": true,
            "persisted": persisted,
            "applied": true,
            "displayPath": mask_path_for_display(&target_path),
            "source": target_source.as_str(),
            "worldCount": applied_worlds.len(),
            "defaultWorldId": default_world_id,
            "worlds": items,
        }),
    );
}

fn handle_save_root_pick(
    stream: &mut TcpStream,
    rt: &BridgeRuntime,
    req: &HttpRequest,
    allowed_origin: Option<&str>,
) {
    if !verify_mutating_bridge_request(
        stream,
        rt,
        req,
        allowed_origin,
        BRIDGE_ACTION_HEADER,
        "pick-save-root",
    ) {
        return;
    }

    let Some(_busy_guard) = try_acquire_picker_lock() else {
        write_json(
            stream,
            &ResponseOptions {
                status: 409,
                reason: "Conflict",
                allowed_origin,
                include_pna: false,
                extra_headers: &[],
            },
            &json!({
                "error": "PICKER_BUSY",
                "message": "系统文件夹选择窗口已经打开，请先在任务栏切换并完成选择。"
            }),
        );
        return;
    };

    let cur_root = rt.current_save_root();
    let initial = if !is_empty_save_root_placeholder(&cur_root) && cur_root.is_dir() {
        Some(cur_root)
    } else {
        None
    };

    let outcome = pick_folder_modern(
        "请选择《幻兽帕鲁》存档目录（含 Level.sav 的世界文件夹或 SaveGames\\0）",
        initial.as_deref(),
    );

    match outcome {
        FolderPickOutcome::Cancelled => {
            write_json(
                stream,
                &ResponseOptions {
                    status: 200,
                    reason: "OK",
                    allowed_origin,
                    include_pna: false,
                    extra_headers: &[],
                },
                &json!({
                    "ok": true,
                    "cancelled": true,
                    "applied": false,
                }),
            );
        }
        FolderPickOutcome::Error(err_msg) => {
            write_json(
                stream,
                &ResponseOptions {
                    status: 500,
                    reason: "Internal Server Error",
                    allowed_origin,
                    include_pna: false,
                    extra_headers: &[],
                },
                &json!({
                    "error": "PICKER_FAILED",
                    "message": err_msg,
                }),
            );
        }
        FolderPickOutcome::Selected(raw_picked) => {
            let target_path = normalize_user_save_path(&raw_picked.to_string_lossy());
            if let Err((code, msg)) = validate_save_root_path(&target_path) {
                write_json(
                    stream,
                    &ResponseOptions {
                        status: 200,
                        reason: "OK",
                        allowed_origin,
                        include_pna: false,
                        extra_headers: &[],
                    },
                    &json!({
                        "ok": true,
                        "cancelled": false,
                        "applied": false,
                        "error": code,
                        "message": msg,
                        "displayPath": mask_path_for_display(&target_path),
                        "worldCount": 0,
                    }),
                );
                return;
            }
            let worlds = discover_worlds(&target_path);
            if worlds.is_empty() {
                write_json(
                    stream,
                    &ResponseOptions {
                        status: 200,
                        reason: "OK",
                        allowed_origin,
                        include_pna: false,
                        extra_headers: &[],
                    },
                    &json!({
                        "ok": true,
                        "cancelled": false,
                        "applied": false,
                        "error": "NO_WORLDS_IN_DIR",
                        "message": "所选目录下未扫描到 Level.sav（已保留原目录）。请再往里选到 SaveGames\\0 或直接含 Level.sav 的世界文件夹。",
                        "displayPath": mask_path_for_display(&target_path),
                        "worldCount": 0,
                    }),
                );
                return;
            }
            let (applied_worlds, persisted) = rt.set_save_root_with_source(
                target_path.clone(),
                SaveRootSource::Custom,
                Some(worlds),
                true,
            );
            let items = build_world_summaries(rt, &applied_worlds);
            let default_world_id = applied_worlds.first().map(|w| w.world_id.as_str());
            write_json(
                stream,
                &ResponseOptions {
                    status: 200,
                    reason: "OK",
                    allowed_origin,
                    include_pna: false,
                    extra_headers: &[],
                },
                &json!({
                    "ok": true,
                    "cancelled": false,
                    "applied": true,
                    "persisted": persisted,
                    "displayPath": mask_path_for_display(&target_path),
                    "source": SaveRootSource::Custom.as_str(),
                    "worldCount": applied_worlds.len(),
                    "defaultWorldId": default_world_id,
                    "worlds": items,
                }),
            );
        }
    }
}

fn now_unix_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn read_live_update_status(rt: &BridgeRuntime) -> Value {
    let path = update_status_file_path(rt.listen_port);
    let idle = json!({
        "stage": "idle",
        "percent": 0,
        "running": false,
        "message": "",
        "source": null,
        "targetVersion": null,
        "loadedBytes": 0,
        "totalBytes": 0,
        "error": null
    });

    let mut parsed: Option<Value> = None;
    for attempt in 0..3 {
        match fs::read_to_string(&path) {
            Ok(raw) => {
                let trimmed = raw.trim_start_matches('\u{feff}').trim();
                if let Ok(val) = serde_json::from_str::<Value>(trimmed) {
                    parsed = Some(val);
                    break;
                }
            }
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                break;
            }
            Err(_) => {}
        }
        if attempt < 2 {
            thread::sleep(Duration::from_millis(25));
        }
    }

    let Some(mut val) = parsed else {
        // 若更新器文件瞬时被锁或处于替换间隙，优先回退到最近 10 秒内缓存的运行态或活跃更新器 PID，避免误报 idle
        let cached = rt
            .last_update_status
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone();
        if let Some((ts, v)) = cached {
            if ts.elapsed() < Duration::from_secs(10)
                && v.get("running").and_then(Value::as_bool).unwrap_or(false)
            {
                return v;
            }
        }
        let active_pid = rt.active_updater_pid.load(Ordering::SeqCst);
        if active_pid != 0 && is_pid_alive(active_pid) {
            return json!({
                "stage": "applying",
                "percent": 50,
                "running": true,
                "message": "更新程序正在后台运行…",
                "source": null,
                "targetVersion": null,
                "loadedBytes": 0,
                "totalBytes": 0,
                "error": null
            });
        }
        return idle;
    };

    // 超过 10 分钟未刷新的遗留状态视为已过期，纯只读返回 idle（绝不在 GET 路径删文件）
    if let Some(ts) = val.get("updatedAtMs").and_then(Value::as_u64) {
        let now = now_unix_ms();
        if now > ts && now - ts > 10 * 60 * 1000 {
            return idle;
        }
    }
    if val.get("running").is_none() {
        let stage = val.get("stage").and_then(Value::as_str).unwrap_or("idle");
        let is_running = matches!(
            stage,
            "checking" | "downloading" | "verifying" | "extracting" | "applying" | "restarting"
        );
        if let Some(obj) = val.as_object_mut() {
            obj.insert("running".to_string(), json!(is_running));
        }
    }
    let is_running_now = val.get("running").and_then(Value::as_bool).unwrap_or(false);
    let active_pid = rt.active_updater_pid.load(Ordering::SeqCst);
    if is_running_now {
        let status_pid = val
            .get("updaterPid")
            .and_then(Value::as_u64)
            .and_then(|p| u32::try_from(p).ok())
            .unwrap_or(0);
        let effective_pid = if status_pid != 0 { status_pid } else { active_pid };
        let age_ms = val
            .get("updatedAtMs")
            .and_then(Value::as_u64)
            .map(|ts| now_unix_ms().saturating_sub(ts))
            .unwrap_or(u64::MAX);
        // 若更新器进程已意外退出（或主程序重启后残留 running 状态且超过 3 秒启动宽限期），解除 10 分钟死锁允许立即重试
        let dead_process = (effective_pid != 0 && !is_pid_alive(effective_pid))
            || (effective_pid == 0 && age_ms > 3_000);
        if dead_process {
            if active_pid != 0 && !is_pid_alive(active_pid) {
                rt.active_updater_pid.store(0, Ordering::SeqCst);
            }
            if let Some(obj) = val.as_object_mut() {
                obj.insert("stage".to_string(), json!("error"));
                obj.insert("running".to_string(), json!(false));
                obj.insert(
                    "message".to_string(),
                    json!("更新程序已意外退出，请点击重试或手动运行「一键更新工作台.bat」。"),
                );
                obj.insert("error".to_string(), json!("UPDATER_EXITED_UNEXPECTEDLY"));
            }
        }
    } else if active_pid != 0 && !is_pid_alive(active_pid) {
        rt.active_updater_pid.store(0, Ordering::SeqCst);
    }
    {
        let mut cache = rt
            .last_update_status
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        *cache = Some((Instant::now(), val.clone()));
    }
    val
}

const REMOTE_MANIFEST_SOURCES: &[(&str, &str)] = &[
    (
        "CNB",
        "https://cnb.cool/dev-null-sec/palpagos-atlas/-/git/raw/main/public/version.json",
    ),
    (
        "GitHub Pages",
        "https://dev-null-sec.github.io/palpagos-atlas/version.json",
    ),
    (
        "GitHub Raw",
        "https://raw.githubusercontent.com/dev-null-sec/palpagos-atlas/main/public/version.json",
    ),
];

fn fetch_json_via_curl(url: &str) -> Option<Value> {
    const MAX_MANIFEST_BYTES: usize = 256 * 1024;
    #[cfg(target_os = "windows")]
    let mut cmd = {
        let mut c = Command::new(resolve_windows_system_exe("curl.exe", "curl.exe"));
        c.creation_flags(CREATE_NO_WINDOW);
        c
    };
    #[cfg(not(target_os = "windows"))]
    let mut cmd = Command::new("curl");
    let mut child = cmd
        .args([
            "-fsSL",
            "--connect-timeout",
            "3",
            "--max-time",
            "4",
            "--max-filesize",
            "262144",
            url,
        ])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .ok()?;
    let mut raw = Vec::new();
    if let Some(stdout) = child.stdout.take() {
        let mut limited = stdout.take((MAX_MANIFEST_BYTES + 1) as u64);
        let _ = limited.read_to_end(&mut raw);
    }
    if raw.len() > MAX_MANIFEST_BYTES {
        let _ = child.kill();
        let _ = child.wait();
        return None;
    }
    let status = child.wait().ok()?;
    if !status.success() {
        return None;
    }
    let body = raw
        .strip_prefix(&[0xEF, 0xBB, 0xBF])
        .unwrap_or(&raw);
    let val: Value = serde_json::from_slice(body).ok()?;
    let ver = val.get("version").and_then(Value::as_str)?;
    if ver.trim().is_empty() {
        return None;
    }
    Some(val)
}

fn handle_update_manifest(
    stream: &mut TcpStream,
    rt: &BridgeRuntime,
    req: &HttpRequest,
    allowed_origin: Option<&str>,
) {
    let force_requested = req
        .query
        .get("force")
        .is_some_and(|v| v == "1" || v.eq_ignore_ascii_case("true"));
    if !force_requested {
        let cached_state = {
            let guard = rt.cache.lock().unwrap_or_else(|e| e.into_inner());
            let hit = guard.manifest.as_ref().and_then(|c| {
                if c.fetched_at.elapsed() < Duration::from_secs(MANIFEST_CACHE_TTL_SECS) {
                    Some((c.source, c.manifest.clone()))
                } else {
                    None
                }
            });
            let recent_fail = guard.manifest_last_failed_at.is_some_and(|t| {
                t.elapsed() < Duration::from_secs(MANIFEST_FAIL_BACKOFF_SECS)
            });
            (hit, recent_fail)
        };
        if let Some((source, manifest)) = cached_state.0 {
            write_json(
                stream,
                &ResponseOptions {
                    status: 200,
                    reason: "OK",
                    allowed_origin,
                    include_pna: false,
                    extra_headers: &[],
                },
                &json!({
                    "ok": true,
                    "source": source,
                    "manifest": manifest,
                }),
            );
            return;
        }
        if cached_state.1 {
            write_json(
                stream,
                &ResponseOptions {
                    status: 502,
                    reason: "Bad Gateway",
                    allowed_origin,
                    include_pna: false,
                    extra_headers: &[],
                },
                &json!({
                    "ok": false,
                    "error": "MANIFEST_UNREACHABLE",
                    "message": "CNB 与 GitHub 版本清单均暂不可达。"
                }),
            );
            return;
        }
    }

    // 单飞锁防并发请求触发外网 curl 风暴；冷却判定放在锁内消除并发 force TOCTOU
    let _fetch_guard = rt
        .manifest_fetch_lock
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    let now_ms = now_unix_ms();
    let force_cooled_down = force_requested && {
        let prev = rt.last_force_manifest_ms.load(Ordering::SeqCst);
        now_ms.saturating_sub(prev) < 3000
    };
    let effective_force = force_requested && !force_cooled_down;
    if !effective_force {
        let rechecked = {
            let guard = rt.cache.lock().unwrap_or_else(|e| e.into_inner());
            let hit = guard.manifest.as_ref().and_then(|c| {
                if c.fetched_at.elapsed() < Duration::from_secs(MANIFEST_CACHE_TTL_SECS) {
                    Some((c.source, c.manifest.clone()))
                } else {
                    None
                }
            });
            let recent_fail = !force_requested
                && guard.manifest_last_failed_at.is_some_and(|t| {
                    t.elapsed() < Duration::from_secs(MANIFEST_FAIL_BACKOFF_SECS)
                });
            (hit, recent_fail)
        };
        if let Some((source, manifest)) = rechecked.0 {
            write_json(
                stream,
                &ResponseOptions {
                    status: 200,
                    reason: "OK",
                    allowed_origin,
                    include_pna: false,
                    extra_headers: &[],
                },
                &json!({
                    "ok": true,
                    "source": source,
                    "manifest": manifest,
                }),
            );
            return;
        }
        if rechecked.1 {
            write_json(
                stream,
                &ResponseOptions {
                    status: 502,
                    reason: "Bad Gateway",
                    allowed_origin,
                    include_pna: false,
                    extra_headers: &[],
                },
                &json!({
                    "ok": false,
                    "error": "MANIFEST_UNREACHABLE",
                    "message": "CNB 与 GitHub 版本清单均暂不可达。"
                }),
            );
            return;
        }
    } else {
        rt.last_force_manifest_ms.store(now_ms, Ordering::SeqCst);
    }

    for (source, url) in REMOTE_MANIFEST_SOURCES {
        if let Some(manifest) = fetch_json_via_curl(url) {
            {
                let mut guard = rt.cache.lock().unwrap_or_else(|e| e.into_inner());
                guard.manifest = Some(CachedManifest {
                    fetched_at: Instant::now(),
                    source,
                    manifest: manifest.clone(),
                });
                guard.manifest_last_failed_at = None;
            }
            write_json(
                stream,
                &ResponseOptions {
                    status: 200,
                    reason: "OK",
                    allowed_origin,
                    include_pna: false,
                    extra_headers: &[],
                },
                &json!({
                    "ok": true,
                    "source": source,
                    "manifest": manifest,
                }),
            );
            return;
        }
    }
    {
        let mut guard = rt.cache.lock().unwrap_or_else(|e| e.into_inner());
        guard.manifest_last_failed_at = Some(Instant::now());
    }
    write_json(
        stream,
        &ResponseOptions {
            status: 502,
            reason: "Bad Gateway",
            allowed_origin,
            include_pna: false,
            extra_headers: &[],
        },
        &json!({
            "ok": false,
            "error": "MANIFEST_UNREACHABLE",
            "message": "CNB 与 GitHub 版本清单均暂不可达。"
        }),
    );
}

fn handle_update_status(stream: &mut TcpStream, rt: &BridgeRuntime, allowed_origin: Option<&str>) {
    let status = read_live_update_status(rt);
    write_json(
        stream,
        &ResponseOptions {
            status: 200,
            reason: "OK",
            allowed_origin,
            include_pna: false,
            extra_headers: &[],
        },
        &status,
    );
}

fn handle_update_apply(
    stream: &mut TcpStream,
    rt: &BridgeRuntime,
    req: &HttpRequest,
    allowed_origin: Option<&str>,
) {
    // 1. 强制要求受信任浏览器 Origin，拒绝无 Origin 盲触发
    if allowed_origin.is_none() {
        write_json(
            stream,
            &ResponseOptions {
                status: 403,
                reason: "Forbidden",
                allowed_origin: None,
                include_pna: false,
                extra_headers: &[],
            },
            &json!({
                "error": "ORIGIN_REQUIRED",
                "message": "触发在线更新必须来自受信任的浏览器来源（缺少 Origin 请求头）。"
            }),
        );
        return;
    }

    // 2. 强制校验防跨站自定义请求头，杜绝非白名单简单请求触发更新
    let csrf_ok = req
        .headers
        .get(UPDATE_CSRF_HEADER)
        .is_some_and(|v| v.eq_ignore_ascii_case("apply"));
    if !csrf_ok {
        write_json(
            stream,
            &ResponseOptions {
                status: 403,
                reason: "Forbidden",
                allowed_origin,
                include_pna: false,
                extra_headers: &[],
            },
            &json!({
                "error": "CSRF_GUARD_REQUIRED",
                "message": "缺少合法的更新确认请求头（X-Pal-Update-Action: apply）。"
            }),
        );
        return;
    }

    // 3. 强制校验进程一次性会话令牌，防范未读取 /api/health 的盲目触发
    let token_ok = req
        .headers
        .get(UPDATE_TOKEN_HEADER)
        .is_some_and(|v| constant_time_eq(v.trim(), &rt.update_token));
    if !token_ok {
        write_json(
            stream,
            &ResponseOptions {
                status: 403,
                reason: "Forbidden",
                allowed_origin,
                include_pna: false,
                extra_headers: &[],
            },
            &json!({
                "error": "UPDATE_TOKEN_INVALID",
                "message": "更新会话令牌缺失或已失效，请刷新页面后重试。"
            }),
        );
        return;
    }

    let Some((install_dir, script_src)) = detect_updater_script() else {
        write_json(
            stream,
            &ResponseOptions {
                status: 501,
                reason: "Not Implemented",
                allowed_origin,
                include_pna: false,
                extra_headers: &[],
            },
            &json!({
                "error": "UPDATER_NOT_AVAILABLE",
                "message": "未在程序目录找到随包更新脚本（scripts/update-workbench.ps1），请手动下载最新 Windows 便携整合包。"
            }),
        );
        return;
    };

    let _guard = rt.update_lock.lock().unwrap_or_else(|e| e.into_inner());
    let current = read_live_update_status(rt);
    let active_pid = rt.active_updater_pid.load(Ordering::SeqCst);
    let updater_pid_alive = active_pid != 0 && is_pid_alive(active_pid);
    if !updater_pid_alive && active_pid != 0 {
        rt.active_updater_pid.store(0, Ordering::SeqCst);
    }
    if current.get("running").and_then(Value::as_bool).unwrap_or(false) || updater_pid_alive {
        write_json(
            stream,
            &ResponseOptions {
                status: 200,
                reason: "OK",
                allowed_origin,
                include_pna: false,
                extra_headers: &[],
            },
            &json!({
                "ok": true,
                "alreadyRunning": true,
                "status": current
            }),
        );
        return;
    }

    let force = req
        .query
        .get("force")
        .is_some_and(|v| v == "1" || v.eq_ignore_ascii_case("true"));
    let pid = std::process::id();
    let status_file = update_status_file_path(rt.listen_port);
    let temp_script = env::temp_dir().join(format!(
        "palpagos-atlas-updater-{pid}-{}.ps1",
        now_unix_ms()
    ));

    #[cfg(target_os = "windows")]
    let stage_result = stage_updater_script(&script_src, &temp_script);
    #[cfg(not(target_os = "windows"))]
    let stage_result: std::io::Result<()> = {
        let _ = &script_src;
        Err(std::io::Error::new(
            std::io::ErrorKind::Unsupported,
            "unsupported platform",
        ))
    };
    if let Err(e) = stage_result {
        write_json(
            stream,
            &ResponseOptions {
                status: 500,
                reason: "Internal Server Error",
                allowed_origin,
                include_pna: false,
                extra_headers: &[],
            },
            &json!({
                "error": "UPDATER_STAGE_FAILED",
                "message": format!("准备临时更新脚本失败：{e}")
            }),
        );
        return;
    }

    let initial_status = json!({
        "stage": "checking",
        "percent": 5,
        "running": true,
        "message": "正在连接更新服务器检查最新版本…",
        "source": null,
        "targetVersion": null,
        "loadedBytes": 0,
        "totalBytes": 0,
        "error": null,
        "updatedAtMs": now_unix_ms()
    });
    let _ = write_file_atomic(
        &status_file,
        &serde_json::to_vec(&initial_status).unwrap_or_default(),
    );

    let build_updater_cmd = || {
        #[cfg(target_os = "windows")]
        let mut cmd = Command::new(resolve_windows_system_exe(
            r"WindowsPowerShell\v1.0\powershell.exe",
            "powershell.exe",
        ));
        #[cfg(not(target_os = "windows"))]
        let mut cmd = Command::new("powershell.exe");
        cmd.args([
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-WindowStyle",
            "Hidden",
            "-File",
        ])
        .arg(&temp_script)
        .arg("-HotRestart")
        .arg("-InstallDir")
        .arg(&install_dir)
        .arg("-ProgressFile")
        .arg(&status_file)
        .arg("-WaitPid")
        .arg(pid.to_string())
        .arg("-Port")
        .arg(rt.listen_port.to_string())
        .arg("-CurrentBridgeVersion")
        .arg(env!("CARGO_PKG_VERSION"))
        .arg("-SaveDir")
        .arg({
            let cur = rt.current_save_root();
            if is_empty_save_root_placeholder(&cur) || !cur.exists() {
                PathBuf::new()
            } else {
                cur
            }
        });
        if force {
            cmd.arg("-Force");
        }
        cmd.stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        cmd
    };

    #[cfg(target_os = "windows")]
    let spawn_result = {
        let mut breakaway_cmd = build_updater_cmd();
        breakaway_cmd.creation_flags(
            CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP | CREATE_BREAKAWAY_FROM_JOB,
        );
        match breakaway_cmd.spawn() {
            Ok(child) => Ok(child),
            Err(e)
                if e.kind() == std::io::ErrorKind::PermissionDenied
                    || e.raw_os_error() == Some(5) =>
            {
                let mut fallback_cmd = build_updater_cmd();
                fallback_cmd.creation_flags(CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP);
                fallback_cmd.spawn()
            }
            Err(e) => Err(e),
        }
    };
    #[cfg(not(target_os = "windows"))]
    let spawn_result = build_updater_cmd().spawn();

    match spawn_result {
        Ok(child) => {
            rt.active_updater_pid.store(child.id(), Ordering::SeqCst);
            {
                let mut cache = rt
                    .last_update_status
                    .lock()
                    .unwrap_or_else(|e| e.into_inner());
                *cache = Some((Instant::now(), initial_status.clone()));
            }
            write_json(
                stream,
                &ResponseOptions {
                    status: 202,
                    reason: "Accepted",
                    allowed_origin,
                    include_pna: false,
                    extra_headers: &[],
                },
                &json!({
                    "ok": true,
                    "started": true,
                    "status": initial_status
                }),
            );
        }
        Err(e) => {
            let _ = fs::remove_file(&temp_script);
            let err_status = json!({
                "stage": "error",
                "percent": 0,
                "running": false,
                "message": format!("无法启动本地更新程序：{e}"),
                "error": format!("{e}"),
                "updatedAtMs": now_unix_ms()
            });
            let _ = write_file_atomic(
                &status_file,
                &serde_json::to_vec(&err_status).unwrap_or_default(),
            );
            write_json(
                stream,
                &ResponseOptions {
                    status: 500,
                    reason: "Internal Server Error",
                    allowed_origin,
                    include_pna: false,
                    extra_headers: &[],
                },
                &json!({
                    "error": "UPDATER_SPAWN_FAILED",
                    "message": format!("无法启动本地更新程序：{e}")
                }),
            );
        }
    }
}

fn handle_worlds(stream: &mut TcpStream, rt: &BridgeRuntime, allowed_origin: Option<&str>) {
    let gen = rt.save_root_generation.load(Ordering::SeqCst);
    let root = rt.current_save_root();
    let worlds = rt.discover_worlds_and_update_count(&root, gen);
    let default_world_id = worlds.first().map(|w| w.world_id.as_str());
    let items = build_world_summaries(rt, &worlds);

    write_json(
        stream,
        &ResponseOptions {
            status: 200,
            reason: "OK",
            allowed_origin,
            include_pna: false,
            extra_headers: &[],
        },
        &json!({
            "defaultWorldId": default_world_id,
            "worlds": items,
        }),
    );
}

fn select_world<'a>(
    worlds: &'a [DiscoveredWorld],
    requested_id: Option<&str>,
) -> Result<&'a DiscoveredWorld, (u16, &'static str, &'static str, String)> {
    if worlds.is_empty() {
        return Err((
            404,
            "Not Found",
            "NO_SAVES_FOUND",
            "在当前存档目录中未发现包含 Level.sav 的幻兽帕鲁世界存档。".to_string(),
        ));
    }
    if let Some(id) = requested_id.filter(|s| !s.is_empty()) {
        worlds.iter().find(|w| w.world_id == id).ok_or_else(|| {
            (
                404,
                "Not Found",
                "WORLD_NOT_FOUND",
                format!("未找到标识为 {id} 的本地世界存档。"),
            )
        })
    } else {
        Ok(&worlds[0])
    }
}

fn handle_status(
    stream: &mut TcpStream,
    rt: &BridgeRuntime,
    req: &HttpRequest,
    allowed_origin: Option<&str>,
) {
    let gen = rt.save_root_generation.load(Ordering::SeqCst);
    let root = rt.current_save_root();
    let worlds = rt.discover_worlds_and_update_count(&root, gen);
    let requested = req.query.get("world").map(String::as_str);
    let world = match select_world(&worlds, requested) {
        Ok(w) => w,
        Err((code, reason, err_code, msg)) => {
            write_json(
                stream,
                &ResponseOptions {
                    status: code,
                    reason,
                    allowed_origin,
                    include_pna: false,
                    extra_headers: &[],
                },
                &json!({ "error": err_code, "message": msg }),
            );
            return;
        }
    };

    let cached = {
        let guard = rt.cache.lock().unwrap_or_else(|e| e.into_inner());
        guard
            .parsed_by_world
            .get(&world.world_id)
            .is_some_and(|c| c.fingerprint == world.fingerprint)
    };

    let preview = resolve_world_preview(rt, world, 1);
    let hdrs = [
        ("ETag", format!("\"{}\"", world.fingerprint)),
        ("X-Pal-World-Id", world.world_id.clone()),
        ("X-Pal-Fingerprint", world.fingerprint.clone()),
    ];

    write_json(
        stream,
        &ResponseOptions {
            status: 200,
            reason: "OK",
            allowed_origin,
            include_pna: false,
            extra_headers: &hdrs,
        },
        &json!({
            "worldId": world.world_id,
            "worldName": preview.world_name,
            "fingerprint": world.fingerprint,
            "lastModifiedMs": world.last_modified_ms,
            "cached": cached,
            "playerCount": world.player_savs.len(),
            "loadedParts": world.loaded_parts,
        }),
    );
}

fn handle_save(
    stream: &mut TcpStream,
    rt: &BridgeRuntime,
    req: &HttpRequest,
    allowed_origin: Option<&str>,
) {
    let gen = rt.save_root_generation.load(Ordering::SeqCst);
    let root = rt.current_save_root();
    let worlds = rt.discover_worlds_and_update_count(&root, gen);
    let requested = req.query.get("world").map(String::as_str);
    let world = match select_world(&worlds, requested) {
        Ok(w) => w,
        Err((code, reason, err_code, msg)) => {
            write_json(
                stream,
                &ResponseOptions {
                    status: code,
                    reason,
                    allowed_origin,
                    include_pna: false,
                    extra_headers: &[],
                },
                &json!({ "error": err_code, "message": msg }),
            );
            return;
        }
    };

    if let Some(inm) = req.headers.get("if-none-match") {
        if if_none_match_matches(inm, &world.fingerprint) {
            let hdrs = [
                ("ETag", format!("\"{}\"", world.fingerprint)),
                ("X-Pal-World-Id", world.world_id.clone()),
                ("X-Pal-Fingerprint", world.fingerprint.clone()),
            ];
            write_http_response(
                stream,
                &ResponseOptions {
                    status: 304,
                    reason: "Not Modified",
                    allowed_origin,
                    include_pna: false,
                    extra_headers: &hdrs,
                },
                None,
                &[],
            );
            return;
        }
    }

    // 1. 先查内存缓存（命中则零解析开销直接返回）
    let cached_hit = {
        let mut guard = rt.cache.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(entry) = guard.parsed_by_world.get_mut(&world.world_id) {
            if entry.fingerprint == world.fingerprint {
                entry.last_used = Instant::now();
                Some((entry.fingerprint.clone(), Arc::clone(&entry.json)))
            } else {
                None
            }
        } else {
            None
        }
    };

    let (final_fp, json_arc) = match cached_hit {
        Some(pair) => pair,
        None => {
            // 同世界同指纹单飞锁：合并并发首次请求，避免重复解析大档；并在写入缓存前核对代际防旧目录污染
            let sf_key = format!("{gen}:{}:{}", world.world_id, world.fingerprint);
            let sf_lock = rt.acquire_parse_singleflight(&sf_key);
            let _sf_guard = sf_lock.lock().unwrap_or_else(|e| e.into_inner());

            let recheck_hit = {
                let mut guard = rt.cache.lock().unwrap_or_else(|e| e.into_inner());
                if rt.save_root_generation.load(Ordering::SeqCst) == gen {
                    if let Some(entry) = guard.parsed_by_world.get_mut(&world.world_id) {
                        if entry.fingerprint == world.fingerprint {
                            entry.last_used = Instant::now();
                            Some((entry.fingerprint.clone(), Arc::clone(&entry.json)))
                        } else {
                            None
                        }
                    } else {
                        None
                    }
                } else {
                    None
                }
            };

            match recheck_hit {
                Some(pair) => pair,
                None => match parse_world_with_retry(world) {
                    Ok(parsed) => {
                        let fp = parsed.fingerprint.clone();
                        let json_arc = Arc::clone(&parsed.json);
                        if rt.save_root_generation.load(Ordering::SeqCst) == gen {
                            let mut guard = rt.cache.lock().unwrap_or_else(|e| e.into_inner());
                            if rt.save_root_generation.load(Ordering::SeqCst) == gen {
                                guard.parsed_by_world.insert(world.world_id.clone(), parsed);
                                evict_stale_cache_entries(&mut guard);
                            }
                        }
                        (fp, json_arc)
                    }
                    Err(err_msg) => {
                        write_json(
                            stream,
                            &ResponseOptions {
                                status: 503,
                                reason: "Service Unavailable",
                                allowed_origin,
                                include_pna: false,
                                extra_headers: &[],
                            },
                            &json!({
                                "error": "SAVE_BUSY_OR_INVALID",
                                "message": err_msg,
                            }),
                        );
                        return;
                    }
                },
            }
        }
    };

    let hdrs = [
        ("ETag", format!("\"{final_fp}\"")),
        ("X-Pal-World-Id", world.world_id.clone()),
        ("X-Pal-Fingerprint", final_fp),
    ];
    write_http_response(
        stream,
        &ResponseOptions {
            status: 200,
            reason: "OK",
            allowed_origin,
            include_pna: false,
            extra_headers: &hdrs,
        },
        Some("application/json; charset=utf-8"),
        json_arc.as_bytes(),
    );
}

fn evict_stale_cache_entries(cache: &mut BridgeCache) {
    while cache.parsed_by_world.len() > MAX_CACHED_WORLDS {
        let oldest_key = cache
            .parsed_by_world
            .iter()
            .min_by_key(|(_, v)| v.last_used)
            .map(|(k, _)| k.clone());
        if let Some(k) = oldest_key {
            cache.parsed_by_world.remove(&k);
        } else {
            break;
        }
    }
}

// ============================================================================
// 存档目录自动发现、脱敏世界 ID、指纹与抗撕裂解析
// ============================================================================

pub fn discover_world_count(root: &Path) -> usize {
    discover_worlds(root).len()
}

fn discover_worlds(root: &Path) -> Vec<DiscoveredWorld> {
    if !root.exists() {
        return Vec::new();
    }

    let mut world_dirs = Vec::new();
    let mut visited = 0usize;
    let mut visited_canon: HashSet<PathBuf> = HashSet::new();
    // 支持从世界目录(0) / SaveGames\0(1) / SaveGames(2) / Pal\Saved(3) / PalServer 根目录(5) 向下扫描，带上限防卡顿
    collect_world_dirs(root, 0, 5, &mut visited, &mut visited_canon, &mut world_dirs);

    let mut worlds = Vec::with_capacity(world_dirs.len());
    for dir in world_dirs {
        if let Some(w) = inspect_world_dir(root, &dir) {
            worlds.push(w);
        }
    }

    worlds.sort_by(|a, b| {
        b.last_modified_ms
            .cmp(&a.last_modified_ms)
            .then_with(|| a.world_id.cmp(&b.world_id))
    });
    worlds
}

fn collect_world_dirs(
    dir: &Path,
    depth: usize,
    max_depth: usize,
    visited: &mut usize,
    visited_canon: &mut HashSet<PathBuf>,
    out: &mut Vec<PathBuf>,
) {
    if *visited >= MAX_SCAN_DIRS {
        return;
    }
    if let Ok(canon) = fs::canonicalize(dir) {
        if !visited_canon.insert(canon) {
            return;
        }
    }
    *visited += 1;
    if dir.join("Level.sav").is_file() {
        out.push(dir.to_path_buf());
        return;
    }
    if depth >= max_depth {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    let mut subdirs: Vec<PathBuf> = entries
        .filter_map(|e| e.ok().map(|x| x.path()))
        .filter(|p| {
            if !p.is_dir() {
                return false;
            }
            let Some(name) = p.file_name().and_then(|n| n.to_str()) else {
                return false;
            };
            let low = name.to_ascii_lowercase();
            !name.starts_with('.')
                && !matches!(
                    low.as_str(),
                    "backup"
                        | "backups"
                        | "palworld-pal-editor-backup"
                        | "players"
                        | "binaries"
                        | "config"
                        | "content"
                        | "crashes"
                        | "engine"
                        | "logs"
                        | "mods"
                        | "steamapps"
                        | "webcache"
                        | "webcache_4147"
                        | "webcache_4430"
                        | "node_modules"
                )
        })
        .collect();
    subdirs.sort();
    for sub in subdirs {
        if *visited >= MAX_SCAN_DIRS {
            break;
        }
        collect_world_dirs(&sub, depth + 1, max_depth, visited, visited_canon, out);
    }
}

fn inspect_world_dir(root: &Path, world_dir: &Path) -> Option<DiscoveredWorld> {
    let level_sav = world_dir.join("Level.sav");
    if !level_sav.is_file() {
        return None;
    }

    let level_meta_sav = existing_file(world_dir.join("LevelMeta.sav"));
    let world_option_sav = existing_file(world_dir.join("WorldOption.sav"));
    let global_pal_storage_sav = existing_file(world_dir.join("GlobalPalStorage.sav"))
        .or_else(|| world_dir.parent().and_then(|p| existing_file(p.join("GlobalPalStorage.sav"))));

    let mut player_savs = Vec::new();
    let players_dir = world_dir.join("Players");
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
                if let Some(name) = p.file_name().and_then(|n| n.to_str()) {
                    player_savs.push((name.to_string(), p));
                }
            }
        }
    }

    let (fingerprint, last_modified_ms) = compute_world_fingerprint(
        &level_sav,
        level_meta_sav.as_deref(),
        world_option_sav.as_deref(),
        global_pal_storage_sav.as_deref(),
        &player_savs,
    );

    let meta_stamp = level_meta_sav
        .as_deref()
        .and_then(file_stamp)
        .map(|(len, nanos)| format!("{world_id_seed}:{len}:{nanos}", world_id_seed = hash_world_id(root, world_dir)));

    let loaded_parts = LoadedSaveParts {
        has_level_sav: true,
        has_player_sav: !player_savs.is_empty(),
        has_global_pal_storage: global_pal_storage_sav.is_some(),
        has_world_option_sav: world_option_sav.is_some(),
    };

    Some(DiscoveredWorld {
        world_id: hash_world_id(root, world_dir),
        world_dir: world_dir.to_path_buf(),
        level_sav,
        level_meta_sav,
        world_option_sav,
        global_pal_storage_sav,
        player_savs,
        loaded_parts,
        fingerprint,
        last_modified_ms,
        meta_stamp,
    })
}

fn existing_file(p: PathBuf) -> Option<PathBuf> {
    if p.is_file() {
        Some(p)
    } else {
        None
    }
}

/// 生成确定性但不泄露用户名/SteamID/绝对路径的脱敏世界 ID。
fn hash_world_id(root: &Path, world_dir: &Path) -> String {
    let rel = world_dir
        .strip_prefix(root)
        .ok()
        .filter(|p| !p.as_os_str().is_empty())
        .map(|p| p.to_string_lossy().replace('\\', "/"))
        .unwrap_or_else(|| "root-world".to_string());
    format!("w_{:016x}", fnv1a_64(rel.as_bytes()))
}

fn fnv1a_64(bytes: &[u8]) -> u64 {
    let mut hash: u64 = 0xcbf29ce484222325;
    for &b in bytes {
        hash ^= u64::from(b);
        hash = hash.wrapping_mul(0x100000001b3);
    }
    hash
}

fn file_stamp(path: &Path) -> Option<(u64, u128)> {
    let meta = fs::metadata(path).ok()?;
    let nanos = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    Some((meta.len(), nanos))
}

fn file_content_sample_hash(path: &Path, len: u64) -> u64 {
    let Ok(mut file) = fs::File::open(path) else {
        return 0;
    };
    let mut hash: u64 = 0xcbf29ce484222325;
    let mut mix = |bytes: &[u8]| {
        for &b in bytes {
            hash ^= u64::from(b);
            hash = hash.wrapping_mul(0x100000001b3);
        }
    };
    let mut buf = [0u8; 4096];
    if let Ok(n) = file.read(&mut buf) {
        mix(&buf[..n]);
    }
    if len > 8192 {
        let mid_offset = len / 2;
        if file.seek(SeekFrom::Start(mid_offset)).is_ok() {
            if let Ok(n) = file.read(&mut buf) {
                mix(&buf[..n]);
            }
        }
    }
    if len > 4096 {
        let tail_offset = len.saturating_sub(4096);
        if file.seek(SeekFrom::Start(tail_offset)).is_ok() {
            if let Ok(n) = file.read(&mut buf) {
                mix(&buf[..n]);
            }
        }
    }
    hash
}

fn compute_world_fingerprint(
    level_sav: &Path,
    level_meta_sav: Option<&Path>,
    world_option_sav: Option<&Path>,
    global_pal_storage_sav: Option<&Path>,
    player_savs: &[(String, PathBuf)],
) -> (String, u64) {
    let mut acc = String::new();
    let mut world_own_max_nanos: u128 = 0;

    let mut feed = |tag: &str, path: &Path, count_for_world_mtime: bool| {
        if let Some((len, nanos)) = file_stamp(path) {
            if count_for_world_mtime && nanos > world_own_max_nanos {
                world_own_max_nanos = nanos;
            }
            let sample = file_content_sample_hash(path, len);
            acc.push_str(tag);
            acc.push(':');
            acc.push_str(&len.to_string());
            acc.push(':');
            acc.push_str(&nanos.to_string());
            acc.push(':');
            acc.push_str(&format!("{sample:016x}"));
            acc.push(';');
        }
    };

    feed("level", level_sav, true);
    if let Some(p) = level_meta_sav {
        feed("meta", p, true);
    }
    if let Some(p) = world_option_sav {
        feed("opt", p, true);
    }
    // GlobalPalStorage.sav 为跨世界共享文件：纳入热刷新指纹，但不计入单个世界的最近游玩排序时间
    if let Some(p) = global_pal_storage_sav {
        feed("global", p, false);
    }
    for (fname, p) in player_savs {
        feed(fname, p, true);
    }

    let fp = format!("fp_{:016x}", fnv1a_64(acc.as_bytes()));
    let max_ms = (world_own_max_nanos / 1_000_000) as u64;
    (fp, max_ms)
}

fn resolve_world_preview(rt: &BridgeRuntime, world: &DiscoveredWorld, fallback_idx: usize) -> MetaPreview {
    let gen = rt.save_root_generation.load(Ordering::SeqCst);
    {
        let guard = rt.cache.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(parsed) = guard.parsed_by_world.get(&world.world_id) {
            if parsed.fingerprint == world.fingerprint {
                return MetaPreview {
                    world_name: parsed.world_name.clone(),
                    in_game_day: parsed.in_game_day,
                    host_player_level: parsed.host_player_level,
                };
            }
        }
        if let Some(stamp) = world.meta_stamp.as_deref() {
            if let Some(cached) = guard.meta_by_stamp.get(stamp) {
                return cached.clone();
            }
        }
    }

    if let (Some(meta_path), Some(stamp)) = (world.level_meta_sav.as_deref(), world.meta_stamp.as_deref()) {
        if let Ok(bytes) = fs::read(meta_path) {
            let bundle = SaveBundleInput {
                level_sav: None,
                level_meta_sav: Some(&bytes),
                world_option_sav: None,
                player_savs: Vec::new(),
                global_pal_storage_sav: None,
            };
            if let Ok(contract) = parse_save_bundle(&bundle) {
                let preview = MetaPreview {
                    world_name: contract.world_meta.world_name,
                    in_game_day: contract.world_meta.in_game_day,
                    host_player_level: contract.world_meta.host_player_level,
                };
                if rt.save_root_generation.load(Ordering::SeqCst) == gen {
                    let mut guard = rt.cache.lock().unwrap_or_else(|e| e.into_inner());
                    if rt.save_root_generation.load(Ordering::SeqCst) == gen {
                        if guard.meta_by_stamp.len() >= MAX_CACHED_META
                            && !guard.meta_by_stamp.contains_key(stamp)
                        {
                            guard.meta_by_stamp.clear();
                        }
                        guard.meta_by_stamp.insert(stamp.to_string(), preview.clone());
                    }
                }
                return preview;
            }
        }
    }

    MetaPreview {
        world_name: format!("帕鲁世界 #{fallback_idx}"),
        in_game_day: 0,
        host_player_level: 1,
    }
}

fn read_optional_save_part(path: Option<&Path>, label: &str) -> Result<Option<Vec<u8>>, String> {
    let Some(p) = path else {
        return Ok(None);
    };
    match fs::read(p) {
        Ok(bytes) => Ok(Some(bytes)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(format!("读取 {label} 失败（可能正被游戏占用）: {e}")),
    }
}

/// 带抗写盘撕裂重试的只读解析：
/// 若游戏正处于自动保存写入中（文件被锁、截断或读取前后指纹跳变），自动退避重试最多 3 次。
fn parse_world_with_retry(world: &DiscoveredWorld) -> Result<CachedWorldParse, String> {
    let mut last_err = String::new();

    for attempt in 1..=PARSE_RETRY_ATTEMPTS {
        let (fp_before, _) = compute_world_fingerprint(
            &world.level_sav,
            world.level_meta_sav.as_deref(),
            world.world_option_sav.as_deref(),
            world.global_pal_storage_sav.as_deref(),
            &world.player_savs,
        );

        let level_bytes = match fs::read(&world.level_sav) {
            Ok(b) => b,
            Err(e) => {
                last_err = format!("读取 Level.sav 失败（可能正被游戏占用）: {e}");
                if attempt < PARSE_RETRY_ATTEMPTS {
                    thread::sleep(Duration::from_millis(PARSE_RETRY_DELAY_MS));
                    continue;
                }
                break;
            }
        };

        let (meta_bytes, option_bytes, global_bytes) = match (
            read_optional_save_part(world.level_meta_sav.as_deref(), "LevelMeta.sav"),
            read_optional_save_part(world.world_option_sav.as_deref(), "WorldOption.sav"),
            read_optional_save_part(world.global_pal_storage_sav.as_deref(), "GlobalPalStorage.sav"),
        ) {
            (Ok(m), Ok(o), Ok(g)) => (m, o, g),
            (Err(e), _, _) | (_, Err(e), _) | (_, _, Err(e)) => {
                last_err = e;
                if attempt < PARSE_RETRY_ATTEMPTS {
                    thread::sleep(Duration::from_millis(PARSE_RETRY_DELAY_MS));
                    continue;
                }
                break;
            }
        };

        let mut player_bufs = Vec::with_capacity(world.player_savs.len());
        let mut player_read_failed = false;
        for (fname, path) in &world.player_savs {
            match fs::read(path) {
                Ok(b) => player_bufs.push((fname.clone(), b)),
                Err(e) => {
                    last_err = format!("读取玩家个人存档失败: {e}");
                    player_read_failed = true;
                    break;
                }
            }
        }
        if player_read_failed {
            if attempt < PARSE_RETRY_ATTEMPTS {
                thread::sleep(Duration::from_millis(PARSE_RETRY_DELAY_MS));
                continue;
            }
            break;
        }

        let (fp_after, _) = compute_world_fingerprint(
            &world.level_sav,
            world.level_meta_sav.as_deref(),
            world.world_option_sav.as_deref(),
            world.global_pal_storage_sav.as_deref(),
            &world.player_savs,
        );
        if fp_before != fp_after {
            last_err = "检测到游戏正在写入存档文件，正在等待写盘稳定".to_string();
            if attempt < PARSE_RETRY_ATTEMPTS {
                thread::sleep(Duration::from_millis(PARSE_RETRY_DELAY_MS));
                continue;
            }
            break;
        }

        let bundle = SaveBundleInput {
            level_sav: Some(&level_bytes),
            level_meta_sav: meta_bytes.as_deref(),
            world_option_sav: option_bytes.as_deref(),
            player_savs: player_bufs
                .iter()
                .map(|(n, b)| PlayerSavInput {
                    file_name: n.as_str(),
                    bytes: b.as_slice(),
                })
                .collect(),
            global_pal_storage_sav: global_bytes.as_deref(),
        };

        match parse_save_bundle(&bundle) {
            Ok(contract) => {
                let json_str = serde_json::to_string(&contract)
                    .map_err(|e| format!("JSON 序列化失败: {e}"))?;
                return Ok(CachedWorldParse {
                    fingerprint: fp_after,
                    json: Arc::new(json_str),
                    world_name: contract.world_meta.world_name,
                    in_game_day: contract.world_meta.in_game_day,
                    host_player_level: contract.world_meta.host_player_level,
                    last_used: Instant::now(),
                });
            }
            Err(e) => {
                last_err = format!("存档解析失败（若游戏刚触发自动保存请稍后重试）: {e}");
                if attempt < PARSE_RETRY_ATTEMPTS {
                    thread::sleep(Duration::from_millis(PARSE_RETRY_DELAY_MS));
                    continue;
                }
            }
        }
    }

    // 不在错误消息中泄露任何本机目录绝对路径
    let _ = &world.world_dir;
    Err(last_err)
}

#[cfg(test)]
mod tests {
    use super::*;
    use flate2::write::ZlibEncoder;
    use flate2::Compression;

    fn send_raw_http(addr: SocketAddr, req_text: &str) -> (u16, HashMap<String, String>, String) {
        let mut stream = TcpStream::connect(addr).expect("connect bridge");
        let _ = stream.write_all(req_text.as_bytes());
        let mut buf = Vec::new();
        match stream.read_to_end(&mut buf) {
            Ok(_) => {}
            Err(e) if !buf.is_empty() && e.kind() == std::io::ErrorKind::ConnectionReset => {}
            Err(e) => panic!("read resp: {e:?}"),
        }
        let raw = String::from_utf8_lossy(&buf).into_owned();
        let (head, body) = raw.split_once("\r\n\r\n").expect("http split");
        let mut lines = head.split("\r\n");
        let status_line = lines.next().expect("status line");
        let status: u16 = status_line
            .split_whitespace()
            .nth(1)
            .expect("status code")
            .parse()
            .expect("u16 status");
        let mut headers = HashMap::new();
        for l in lines {
            if let Some((k, v)) = l.split_once(':') {
                headers.insert(k.trim().to_ascii_lowercase(), v.trim().to_string());
            }
        }
        (status, headers, body.to_string())
    }

    fn push_fstring(buf: &mut Vec<u8>, s: &str) {
        let len = (s.len() + 1) as i32;
        buf.extend_from_slice(&len.to_le_bytes());
        buf.extend_from_slice(s.as_bytes());
        buf.push(0);
    }

    fn build_minimal_gvas_plz(world_name: &str) -> Vec<u8> {
        let mut gvas = Vec::new();
        gvas.extend_from_slice(b"GVAS");
        gvas.extend_from_slice(&3i32.to_le_bytes()); // save_game_version = 3
        gvas.extend_from_slice(&522i32.to_le_bytes()); // ue4
        gvas.extend_from_slice(&1008i32.to_le_bytes()); // ue5
        gvas.extend_from_slice(&5u16.to_le_bytes()); // major
        gvas.extend_from_slice(&1u16.to_le_bytes()); // minor
        gvas.extend_from_slice(&1u16.to_le_bytes()); // patch
        gvas.extend_from_slice(&0u32.to_le_bytes()); // changelist
        push_fstring(&mut gvas, "++UE5+Release-5.1");
        gvas.extend_from_slice(&3i32.to_le_bytes()); // custom_version_format
        gvas.extend_from_slice(&0u32.to_le_bytes()); // custom_version_count
        push_fstring(&mut gvas, "PalWorldSaveGame");

        // StrProperty WorldName
        let mut val_bytes = Vec::new();
        push_fstring(&mut val_bytes, world_name);
        push_fstring(&mut gvas, "WorldName");
        push_fstring(&mut gvas, "StrProperty");
        gvas.extend_from_slice(&(val_bytes.len() as u64).to_le_bytes());
        gvas.push(0); // has_guid = false
        gvas.extend_from_slice(&val_bytes);

        // None terminator
        push_fstring(&mut gvas, "None");

        let mut enc = ZlibEncoder::new(Vec::new(), Compression::default());
        enc.write_all(&gvas).unwrap();
        let compressed = enc.finish().unwrap();

        let mut out = Vec::new();
        out.extend_from_slice(&(gvas.len() as u32).to_le_bytes());
        out.extend_from_slice(&(compressed.len() as u32).to_le_bytes());
        out.extend_from_slice(b"PlZ");
        out.push(0x31);
        out.extend_from_slice(&compressed);
        out
    }

    #[test]
    fn test_origin_whitelist_strictness() {
        let extra = vec!["https://custom.example.com".to_string()];
        assert!(is_allowed_origin("http://localhost:5173", &extra));
        assert!(is_allowed_origin("http://127.0.0.1:4173", &extra));
        assert!(is_allowed_origin("http://[::1]:5173", &extra));
        assert!(is_allowed_origin("https://dev-null-sec.github.io", &extra));
        assert!(is_allowed_origin("https://custom.example.com", &extra));

        // 严防绕过攻击与非官方 / 多租户裸域放行
        assert!(!is_allowed_origin("https://luo-5.github.io", &extra));
        assert!(!is_allowed_origin("https://cnb.cool", &extra));
        assert!(!is_allowed_origin("http://localhost.evil.com", &extra));
        assert!(!is_allowed_origin("http://127.0.0.1.evil.com", &extra));
        assert!(!is_allowed_origin("http://localhost@evil.com", &extra));
        assert!(!is_allowed_origin("https://evil.example.com", &extra));
        assert!(!is_allowed_origin("null", &extra));
    }

    #[test]
    fn test_bridge_http_security_privacy_etag_and_hot_reload() {
        let tmp = env::temp_dir().join(format!(
            "pal_bridge_test_{}_{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let steam_dir = tmp.join("76561198000SECRET");
        let world_dir = steam_dir.join("WORLD_HASH_SECRET");
        let backup_dir = world_dir.join("backup");
        fs::create_dir_all(&backup_dir).unwrap();

        let sav_bytes = build_minimal_gvas_plz("AlphaWorld");
        fs::write(world_dir.join("Level.sav"), &sav_bytes).unwrap();
        // backup 目录里的假 Level.sav 必须被忽略
        fs::write(backup_dir.join("Level.sav"), &sav_bytes).unwrap();

        let srv = start_bridge_server(ServerConfig {
            save_root: tmp.clone(),
            save_root_source: SaveRootSource::Custom,
            port: 0,
            extra_allowed_origins: Vec::new(),
            static_web_dir: None,
        })
        .expect("start bridge server");
        let addr = srv.local_addr();

        // 1. 恶意跨站 Origin 与非回环 Host（DNS Rebinding）必须返回 403 且不返回 ACAO
        let (st, hdrs, _) = send_raw_http(
            addr,
            "GET /api/worlds HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: https://evil.attacker.test\r\n\r\n",
        );
        assert_eq!(st, 403);
        assert!(!hdrs.contains_key("access-control-allow-origin"));

        let (st_host, hdrs_host, _) = send_raw_http(
            addr,
            "GET /api/worlds HTTP/1.1\r\nHost: rebind.evil.test:17865\r\n\r\n",
        );
        assert_eq!(st_host, 403);
        assert!(!hdrs_host.contains_key("access-control-allow-origin"));

        // 2. 存档写方法必须 405 拒绝；/api/update/apply 缺防跨站头必须 403 拒绝；/api/update/status 正常返回 idle
        let (st, _, _) = send_raw_http(
            addr,
            "POST /api/save HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: http://localhost:5173\r\n\r\n",
        );
        assert_eq!(st, 405);

        let (st_upd_no_hdr, _, _) = send_raw_http(
            addr,
            "POST /api/update/apply HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: http://localhost:5173\r\n\r\n",
        );
        assert_eq!(st_upd_no_hdr, 403);

        let (st_upd_evil, _, _) = send_raw_http(
            addr,
            "POST /api/update/apply HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: https://evil.attacker.test\r\nX-Pal-Update-Action: apply\r\n\r\n",
        );
        assert_eq!(st_upd_evil, 403);

        let (st_upd_status, _, body_upd_status) = send_raw_http(
            addr,
            "GET /api/update/status HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: http://localhost:5173\r\n\r\n",
        );
        assert_eq!(st_upd_status, 200);
        let upd_json: Value = serde_json::from_str(&body_upd_status).unwrap();
        assert_eq!(upd_json["stage"], "idle");

        // 3. OPTIONS PNA 预检必须放行白名单 Pages 来源
        let (st, hdrs, _) = send_raw_http(
            addr,
            "OPTIONS /api/save HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: https://dev-null-sec.github.io\r\nAccess-Control-Request-Private-Network: true\r\n\r\n",
        );
        assert_eq!(st, 204);
        assert_eq!(
            hdrs.get("access-control-allow-origin").map(String::as_str),
            Some("https://dev-null-sec.github.io")
        );
        assert_eq!(
            hdrs.get("access-control-allow-private-network").map(String::as_str),
            Some("true")
        );

        // 4. /api/worlds 发现 1 个世界（忽略 backup），且绝不泄露 SteamID 或路径
        let (st, _, body) = send_raw_http(
            addr,
            "GET /api/worlds HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: http://localhost:5173\r\n\r\n",
        );
        assert_eq!(st, 200);
        assert!(!body.contains("76561198000SECRET"), "严禁泄露 SteamID");
        assert!(!body.contains("WORLD_HASH_SECRET"), "严禁泄露原始目录名");
        assert!(!body.contains("pal_bridge_test_"), "严禁泄露本机临时路径");
        let worlds_json: Value = serde_json::from_str(&body).unwrap();
        assert_eq!(worlds_json["worlds"].as_array().unwrap().len(), 1);
        let world_id = worlds_json["defaultWorldId"].as_str().unwrap().to_string();

        // 5. /api/save 首次返回 200 + ETag；带 If-None-Match 再次请求返回 304
        let (st, hdrs, body) = send_raw_http(
            addr,
            &format!("GET /api/save?world={world_id} HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n"),
        );
        assert_eq!(st, 200);
        let etag = hdrs.get("etag").cloned().expect("etag");
        let parsed: Value = serde_json::from_str(&body).unwrap();
        assert_eq!(parsed["schemaVersion"], 2);
        assert_eq!(parsed["worldMeta"]["compression"], "PlZ_0x31");

        let (st304, _, body304) = send_raw_http(
            addr,
            &format!(
                "GET /api/save?world={world_id} HTTP/1.1\r\nHost: 127.0.0.1\r\nIf-None-Match: {etag}\r\n\r\n"
            ),
        );
        assert_eq!(st304, 304);
        assert!(body304.is_empty());

        // 6. 模拟游戏重新存盘（写入不同长度的新内容）-> 指纹变化，If-None-Match 不再 304，触发重新解析
        thread::sleep(Duration::from_millis(20));
        let sav_bytes_v2 = build_minimal_gvas_plz("AlphaWorldUpdatedLongerName");
        fs::write(world_dir.join("Level.sav"), &sav_bytes_v2).unwrap();
        let (st_new, hdrs_new, _) = send_raw_http(
            addr,
            &format!(
                "GET /api/save?world={world_id} HTTP/1.1\r\nHost: 127.0.0.1\r\nIf-None-Match: {etag}\r\n\r\n"
            ),
        );
        assert_eq!(st_new, 200);
        assert_ne!(hdrs_new.get("etag"), Some(&etag));

        // 7. 缺失 Host 头必须 403；超长无换行请求头必须 431 限流拒绝
        let (st_no_host, _, _) = send_raw_http(addr, "GET /api/health HTTP/1.1\r\n\r\n");
        assert_eq!(st_no_host, 403);

        let huge_hdr = format!(
            "GET /api/health HTTP/1.1\r\nHost: 127.0.0.1\r\nX-Pad: {}\r\n\r\n",
            "A".repeat(MAX_REQUEST_HEADER_BYTES + 256)
        );
        let (st_431, _, _) = send_raw_http(addr, &huge_hdr);
        assert_eq!(st_431, 431);

        // 8. /api/update/apply 无 Origin 或缺少会话令牌必须 403；/api/health 返回会话令牌
        let (st_no_orig, _, _) = send_raw_http(
            addr,
            "POST /api/update/apply HTTP/1.1\r\nHost: 127.0.0.1\r\nX-Pal-Update-Action: apply\r\n\r\n",
        );
        assert_eq!(st_no_orig, 403);

        let (st_no_tok, _, body_no_tok) = send_raw_http(
            addr,
            "POST /api/update/apply HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: http://localhost:5173\r\nX-Pal-Update-Action: apply\r\n\r\n",
        );
        assert_eq!(st_no_tok, 403);
        assert!(body_no_tok.contains("UPDATE_TOKEN_INVALID"));

        let (st_health, _, body_health) = send_raw_http(
            addr,
            "GET /api/health HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: http://localhost:5173\r\n\r\n",
        );
        assert_eq!(st_health, 200);
        let health_json: Value = serde_json::from_str(&body_health).unwrap();
        let tok = health_json["updateToken"].as_str().expect("updateToken");
        assert_eq!(tok.len(), 64);

        // 9. 同长度内容改动（即使不依赖 mtime 变化）也能改变内容采样指纹
        let fp_sample_a = b"PAL_SAVE_SAME_LEN_PAYLOAD_AAAA";
        let fp_sample_b = b"PAL_SAVE_SAME_LEN_PAYLOAD_BBBB";
        assert_eq!(fp_sample_a.len(), fp_sample_b.len());
        let p_a = tmp.join("sample_a.sav");
        let p_b = tmp.join("sample_b.sav");
        fs::write(&p_a, fp_sample_a).unwrap();
        fs::write(&p_b, fp_sample_b).unwrap();
        assert_ne!(
            file_content_sample_hash(&p_a, fp_sample_a.len() as u64),
            file_content_sample_hash(&p_b, fp_sample_b.len() as u64)
        );

        srv.shutdown();
        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn test_static_file_single_cache_control_header() {
        let tmp = env::temp_dir().join(format!(
            "pal_static_hdr_test_{}_{}",
            std::process::id(),
            now_unix_ms()
        ));
        let web_dir = tmp.join("web");
        fs::create_dir_all(&web_dir).unwrap();
        fs::write(web_dir.join("index.html"), b"<!doctype html>ok").unwrap();

        let srv = start_bridge_server(ServerConfig {
            save_root: tmp.clone(),
            save_root_source: SaveRootSource::Custom,
            port: 0,
            extra_allowed_origins: Vec::new(),
            static_web_dir: Some(web_dir),
        })
        .expect("start bridge server");
        let addr = srv.local_addr();

        let mut stream = TcpStream::connect(addr).expect("connect");
        stream
            .write_all(b"GET /index.html HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n")
            .unwrap();
        let mut buf = Vec::new();
        stream.read_to_end(&mut buf).unwrap();
        let raw = String::from_utf8_lossy(&buf);
        let head = raw.split("\r\n\r\n").next().unwrap_or("");
        let cc_lines: Vec<&str> = head
            .lines()
            .filter(|l| l.to_ascii_lowercase().starts_with("cache-control:"))
            .collect();
        assert_eq!(cc_lines.len(), 1, "静态资源响应不得出现重复冲突的 Cache-Control 头: {cc_lines:?}");
        assert!(cc_lines[0].to_ascii_lowercase().contains("no-cache"));

        srv.shutdown();
        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn test_steam_vdf_parser_and_save_root_helpers() {
        let vdf = r#"
"libraryfolders"
{
	"0"
	{
		"path"		"C:\\Program Files (x86)\\Steam"
	}
	"1"
	{
		"path"		"D:\\SteamLibrary"
	}
}
"#;
        let libs = parse_steam_library_paths(vdf);
        assert_eq!(libs.len(), 2);
        assert_eq!(libs[0], PathBuf::from(r"C:\Program Files (x86)\Steam"));
        assert_eq!(libs[1], PathBuf::from(r"D:\SteamLibrary"));

        // 规整带全角引号、空格、尾斜杠的路径
        let cleaned = normalize_user_save_path("  “D:\\PalServer\\Pal\\Saved\\SaveGames\\0\\”  ");
        assert_eq!(cleaned, PathBuf::from(r"D:\PalServer\Pal\Saved\SaveGames\0"));

        // 验证多级 PalServer 根目录（depth=5）扫描与跳过空单机目录优先选择含世界目录
        let tmp = env::temp_dir().join(format!(
            "pal_server_discover_test_{}_{}",
            std::process::id(),
            now_unix_ms()
        ));
        let empty_client = tmp.join("client_empty");
        let server_root = tmp.join("PalServer");
        let world_dir = server_root
            .join("Pal")
            .join("Saved")
            .join("SaveGames")
            .join("0")
            .join("WORLD_SERVER_ABC");
        let ignored_dir = server_root.join("Content").join("ShouldSkip");
        fs::create_dir_all(&empty_client).unwrap();
        fs::create_dir_all(&world_dir).unwrap();
        fs::create_dir_all(&ignored_dir).unwrap();
        fs::write(world_dir.join("Level.sav"), build_minimal_gvas_plz("ServerWorld")).unwrap();
        fs::write(ignored_dir.join("Level.sav"), build_minimal_gvas_plz("FakeWorld")).unwrap();

        let worlds = discover_worlds(&server_root);
        assert_eq!(worlds.len(), 1, "应能从 PalServer 根目录自动扫到 depth=5 的世界并忽略 Content");

        let picked = pick_best_save_root(&[empty_client, server_root.clone()]);
        assert_eq!(picked, Some(server_root), "应跳过空单机目录，优先选中实际包含 Level.sav 的开服目录");

        // 误传 Level.sav 文件时自动回退到其父级世界目录
        assert_eq!(
            normalize_user_save_path(&world_dir.join("Level.sav").to_string_lossy()),
            world_dir
        );

        let _ = fs::remove_dir_all(&tmp);
    }

    #[cfg(target_os = "windows")]
    #[test]
    fn test_embedded_updater_script_has_utf8_bom_and_stages() {
        assert!(
            EMBEDDED_UPDATER_PS1.starts_with(&[0xEF, 0xBB, 0xBF]),
            "内置 update-workbench.ps1 必须带 UTF-8 BOM 以兼容 PowerShell 5.1"
        );
        let (_, src) = detect_updater_script().expect("Windows 应始终提供内置更新脚本");
        let tmp = env::temp_dir().join(format!(
            "pal_embedded_updater_test_{}_{}.ps1",
            std::process::id(),
            now_unix_ms()
        ));
        stage_updater_script(&src, &tmp).expect("应成功释放更新脚本");
        let written = fs::read(&tmp).expect("read staged script");
        assert!(written.starts_with(&[0xEF, 0xBB, 0xBF]));
        assert!(written.len() > 20_000);
        let _ = fs::remove_file(&tmp);
    }

    #[test]
    fn test_save_root_api_security_masking_and_hot_swap() {
        // 1. 隐私脱敏与 Players 子目录回退单元测试
        assert_eq!(
            mask_path_for_display(Path::new(r"C:\Users\ZhangSan\AppData\Local\Pal\Saved\SaveGames\76561198012345678\ABC")),
            r"C:\Users\***\AppData\Local\Pal\Saved\SaveGames\***\ABC"
        );
        assert_eq!(
            mask_path_for_display(Path::new(r"D:\PalServer\Pal\Saved\SaveGames\0\WORLD1")),
            r"D:\PalServer\Pal\Saved\SaveGames\0\WORLD1"
        );
        assert!(validate_save_root_path(Path::new(r"C:\")).is_err());
        assert!(validate_save_root_path(Path::new(r"C:\Windows")).is_err());
        assert_eq!(
            validate_save_root_path(Path::new(r"C:\.")).unwrap_err().0,
            "UNSAFE_ROOT_PATH"
        );
        assert_eq!(
            validate_save_root_path(Path::new(r"C:\Windows\.")).unwrap_err().0,
            "UNSAFE_ROOT_PATH"
        );
        assert_eq!(
            validate_save_root_path(Path::new(r"\\?\C:\")).unwrap_err().0,
            "UNSAFE_ROOT_PATH"
        );
        assert_eq!(
            validate_save_root_path(Path::new(r"C:\Users\..\Windows")).unwrap_err().0,
            "UNSAFE_ROOT_PATH"
        );

        // 2. 启动带两个独立世界目录的集成测试服务
        let tmp = env::temp_dir().join(format!(
            "pal_save_root_api_test_{}_{}",
            std::process::id(),
            now_unix_ms()
        ));
        let root_a = tmp.join("root_a");
        let world_a = root_a.join("WORLD_A");
        let root_b = tmp.join("root_b");
        let world_b = root_b.join("WORLD_B");
        let world_b_players = world_b.join("Players");
        let empty_dir = tmp.join("empty_dir");
        fs::create_dir_all(&world_a).unwrap();
        fs::create_dir_all(&world_b_players).unwrap();
        fs::create_dir_all(&empty_dir).unwrap();
        fs::write(world_a.join("Level.sav"), build_minimal_gvas_plz("WorldAlpha")).unwrap();
        fs::write(
            world_b.join("Level.sav"),
            build_minimal_gvas_plz("WorldBetaServerLongerNameForDistinctSize"),
        )
        .unwrap();

        // 误传 Players 子文件夹本身应自动回退到世界目录
        assert_eq!(
            normalize_user_save_path(&world_b_players.to_string_lossy()),
            world_b
        );

        let srv = start_bridge_server(ServerConfig {
            save_root: root_a.clone(),
            save_root_source: SaveRootSource::Singleplayer,
            port: 0,
            extra_allowed_origins: Vec::new(),
            static_web_dir: None,
        })
        .expect("start bridge server");
        let addr = srv.local_addr();

        // /api/health 应声明 supportsSaveRootConfig=true 并返回 updateToken
        let (st_h, _, body_h) = send_raw_http(
            addr,
            "GET /api/health HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: http://localhost:5173\r\n\r\n",
        );
        assert_eq!(st_h, 200);
        let h_json: Value = serde_json::from_str(&body_h).unwrap();
        assert_eq!(h_json["supportsSaveRootConfig"], true);
        assert_eq!(h_json["saveRootMounted"], true);
        assert_eq!(h_json["worldCount"], 1);
        let tok = h_json["updateToken"].as_str().unwrap().to_string();

        // GET /api/save-root 正常返回脱敏路径
        let (st_sr, _, body_sr) = send_raw_http(
            addr,
            "GET /api/save-root HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: http://localhost:5173\r\n\r\n",
        );
        assert_eq!(st_sr, 200);
        let sr_json: Value = serde_json::from_str(&body_sr).unwrap();
        assert_eq!(sr_json["mounted"], true);
        assert_eq!(sr_json["worldCount"], 1);

        // 安全拦截：无 CSRF 头 / 错令牌必须 403
        let body_valid = json!({ "path": world_b.to_string_lossy() }).to_string();
        let (st_no_csrf, _, _) = send_raw_http(
            addr,
            &format!(
                "POST /api/save-root HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: http://localhost:5173\r\nX-Pal-Update-Token: {tok}\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{body_valid}",
                body_valid.len()
            ),
        );
        assert_eq!(st_no_csrf, 403);

        let (st_bad_tok, _, _) = send_raw_http(
            addr,
            &format!(
                "POST /api/save-root HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: http://localhost:5173\r\nX-Pal-Bridge-Action: set-save-root\r\nX-Pal-Update-Token: deadbeef\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{body_valid}",
                body_valid.len()
            ),
        );
        assert_eq!(st_bad_tok, 403);

        // 传入盘符根目录必须 400 UNSAFE_ROOT_PATH
        let body_root = json!({ "path": "C:\\" }).to_string();
        let (st_unsafe, _, resp_unsafe) = send_raw_http(
            addr,
            &format!(
                "POST /api/save-root HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: http://localhost:5173\r\nX-Pal-Bridge-Action: set-save-root\r\nX-Pal-Update-Token: {tok}\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{body_root}",
                body_root.len()
            ),
        );
        assert_eq!(st_unsafe, 400);
        assert!(resp_unsafe.contains("UNSAFE_ROOT_PATH"));

        // 传入存在但 0 世界的目录必须 422 NO_WORLDS_IN_DIR 且保留原目录
        let body_empty = json!({ "path": empty_dir.to_string_lossy() }).to_string();
        let (st_empty, _, resp_empty) = send_raw_http(
            addr,
            &format!(
                "POST /api/save-root HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: http://localhost:5173\r\nX-Pal-Bridge-Action: set-save-root\r\nX-Pal-Update-Token: {tok}\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{body_empty}",
                body_empty.len()
            ),
        );
        assert_eq!(st_empty, 422);
        assert!(resp_empty.contains("NO_WORLDS_IN_DIR"));

        // 确认原目录未被覆盖，仍能读到 root_a 的世界（未切换到 world_b）
        let (st_before, _, save_before) = send_raw_http(
            addr,
            "GET /api/save HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n",
        );
        assert_eq!(st_before, 200);
        let save_before_json: Value = serde_json::from_str(&save_before).unwrap();
        let before_bytes = save_before_json["worldMeta"]["uncompressedBytes"]
            .as_u64()
            .unwrap();

        // 传入带引号的 Players 子文件夹 -> 自动回退到 world_b 并立刻热切换！
        let quoted_players = format!("  \"{}\\\"  ", world_b_players.to_string_lossy());
        let body_swap = json!({ "path": quoted_players }).to_string();
        let (st_swap, _, resp_swap) = send_raw_http(
            addr,
            &format!(
                "POST /api/save-root HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: http://localhost:5173\r\nX-Pal-Bridge-Action: set-save-root\r\nX-Pal-Update-Token: {tok}\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{body_swap}",
                body_swap.len()
            ),
        );
        assert_eq!(st_swap, 200, "热切换失败: {resp_swap}");
        let swap_json: Value = serde_json::from_str(&resp_swap).unwrap();
        assert_eq!(swap_json["applied"], true);
        assert_eq!(swap_json["worldCount"], 1);

        // 切换后立即读 /api/save 应返回新世界（字节数与原世界明确不同，证明缓存已清空并热切换）
        let (st_after, _, save_after) = send_raw_http(
            addr,
            "GET /api/save HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n",
        );
        assert_eq!(st_after, 200);
        let save_after_json: Value = serde_json::from_str(&save_after).unwrap();
        let after_bytes = save_after_json["worldMeta"]["uncompressedBytes"]
            .as_u64()
            .unwrap();
        assert!(
            after_bytes > before_bytes,
            "热切换后应读取新的 world_b 存档 (before={before_bytes}, after={after_bytes})"
        );

        srv.shutdown();
        if let Some(cfg) = saved_root_config_path() {
            let _ = fs::remove_file(cfg);
        }
        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn test_http_hardening_static_path_and_no_content_length_on_204_304() {
        assert!(sanitize_static_rel_path("/C:/Windows/win.ini").is_err());
        assert!(sanitize_static_rel_path("/%2e%2e/secret.txt").is_err());
        assert!(sanitize_static_rel_path("/assets/a+b.js").is_ok());
        assert_eq!(
            static_cache_control_for("index.html", Path::new("index.html")),
            "no-cache"
        );
        assert_eq!(
            static_cache_control_for("assets/app-123.js", Path::new("assets/app-123.js")),
            "public, max-age=31536000, immutable"
        );

        let tmp = env::temp_dir().join(format!(
            "pal_http_hardening_test_{}_{}",
            std::process::id(),
            now_unix_ms()
        ));
        let web_dir = tmp.join("web");
        fs::create_dir_all(&web_dir).unwrap();
        fs::write(web_dir.join("index.html"), b"<!doctype html>ok").unwrap();

        let srv = start_bridge_server(ServerConfig {
            save_root: tmp.clone(),
            save_root_source: SaveRootSource::Custom,
            port: 0,
            extra_allowed_origins: Vec::new(),
            static_web_dir: Some(web_dir),
        })
        .expect("start bridge server");
        let addr = srv.local_addr();

        // /C:/Windows/win.ini 必须直接 403，不触发本地文件探测
        let (st_drive, _, _) = send_raw_http(
            addr,
            "GET /C:/Windows/win.ini HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n",
        );
        assert_eq!(st_drive, 403);

        // 重复 Host 头必须 400
        let (st_dup_host, _, _) = send_raw_http(
            addr,
            "GET /api/health HTTP/1.1\r\nHost: 127.0.0.1\r\nHost: evil.test\r\n\r\n",
        );
        assert_eq!(st_dup_host, 400);

        // 204 OPTIONS 不得返回 Content-Length
        let (st_opt, hdrs_opt, _) = send_raw_http(
            addr,
            "OPTIONS /api/health HTTP/1.1\r\nHost: 127.0.0.1\r\nOrigin: http://localhost:5173\r\n\r\n",
        );
        assert_eq!(st_opt, 204);
        assert!(!hdrs_opt.contains_key("content-length"));

        // 提前断连（未发 \r\n\r\n）必须返回 400
        let mut s = TcpStream::connect(addr).expect("connect");
        s.write_all(b"GET /api/health HTTP/1.1\r\nHost: 127.0.0.1\r\n")
            .unwrap();
        let _ = s.shutdown(std::net::Shutdown::Write);
        let mut buf = Vec::new();
        let _ = s.read_to_end(&mut buf);
        let raw = String::from_utf8_lossy(&buf);
        assert!(raw.starts_with("HTTP/1.1 400"), "unexpected resp: {raw}");

        srv.shutdown();
        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn test_r3_unc_root_validation_wasm_no_cache_and_dead_updater_recovery() {
        // 1. UNC 大小写前缀、裸共享根与 UNC 下的系统目录必须全部拦截
        for bad in [
            r"\\?\unc\127.0.0.1\c$\",
            r"\\127.0.0.1\c$",
            r"\\127.0.0.1\c$\Windows",
            r"\\server\share\..",
            r"\\server",
        ] {
            let res = check_unsafe_root_str(bad);
            assert!(
                matches!(res, Err(("UNSAFE_ROOT_PATH", _))),
                "UNC 危险路径应被拦截: {bad}, got {res:?}"
            );
        }
        // 合法的 UNC 深层 PalServer 目录仍应通过词法安全校验
        assert!(check_unsafe_root_str(r"\\nas\palserver\Pal\Saved\SaveGames\0").is_ok());

        // 2. wasm/ 下无哈希资产必须返回 no-cache，防止热更新后命中 1 小时旧缓存
        assert_eq!(
            static_cache_control_for("wasm/pal_save_wasm.js", Path::new("wasm/pal_save_wasm.js")),
            "no-cache"
        );
        assert_eq!(
            static_cache_control_for(
                "wasm/pal_save_wasm_bg.wasm",
                Path::new("wasm/pal_save_wasm_bg.wasm")
            ),
            "no-cache"
        );

        // 3. 更新器状态文件残留 running=true 但对应 updaterPid 已死亡时，read_live_update_status 必须立即解除死锁
        let test_port = 59_876u16;
        let status_path = update_status_file_path(test_port);
        let dead_pid = 999_999_999u32;
        let stale_payload = json!({
            "stage": "downloading",
            "percent": 40,
            "running": true,
            "message": "正在下载更新包…",
            "updaterPid": dead_pid,
            "updatedAtMs": now_unix_ms()
        });
        write_file_atomic(&status_path, &serde_json::to_vec(&stale_payload).unwrap()).unwrap();
        let rt = BridgeRuntime::new(
            ServerConfig {
                save_root: empty_save_root_placeholder(),
                save_root_source: SaveRootSource::Unmounted,
                port: test_port,
                extra_allowed_origins: Vec::new(),
                static_web_dir: None,
            },
            test_port,
        );
        let live = read_live_update_status(&rt);
        let _ = fs::remove_file(&status_path);
        assert_eq!(live["running"], false, "已退出的更新器不应继续卡死 running=true");
        assert_eq!(live["stage"], "error");
        assert_eq!(live["error"], "UPDATER_EXITED_UNEXPECTEDLY");
    }
}
