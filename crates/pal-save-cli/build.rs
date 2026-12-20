use std::env;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

fn collect_files(root: &Path, dir: &Path, out: &mut Vec<(String, PathBuf)>) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            // 跳过未使用的旧版演示视频目录，避免无谓增大单文件 exe 体积
            if dir == root
                && path
                    .file_name()
                    .and_then(|n| n.to_str())
                    .is_some_and(|n| n.eq_ignore_ascii_case("guides"))
            {
                continue;
            }
            collect_files(root, &path, out);
        } else if path.is_file() {
            let Ok(rel) = path.strip_prefix(root) else {
                continue;
            };
            let rel_str = rel.to_string_lossy().replace('\\', "/");
            if rel_str.ends_with(".map") || rel_str.ends_with(".DS_Store") {
                continue;
            }
            out.push((rel_str, path));
        }
    }
}

fn main() {
    println!("cargo:rerun-if-env-changed=PALPAGOS_EMBED_WEB_DIR");

    let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap());
    let web_dir = env::var_os("PALPAGOS_EMBED_WEB_DIR")
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| manifest_dir.join("..").join("..").join("dist"));

    println!("cargo:rerun-if-changed={}", web_dir.display());
    println!(
        "cargo:rerun-if-changed={}",
        web_dir.join("index.html").display()
    );
    println!(
        "cargo:rerun-if-changed={}",
        web_dir.join("assets").display()
    );

    let out_dir = PathBuf::from(env::var("OUT_DIR").unwrap());
    let out_file = out_dir.join("embedded_web.rs");
    let mut f = fs::File::create(&out_file).expect("create embedded_web.rs");

    if !web_dir.join("index.html").is_file() {
        writeln!(f, "pub const HAS_EMBEDDED_WEB: bool = false;").unwrap();
        writeln!(f, "pub static EMBEDDED_WEB_ASSETS: &[(&str, &[u8])] = &[];").unwrap();
        return;
    }

    let canon_root = fs::canonicalize(&web_dir).unwrap_or(web_dir);
    let mut files = Vec::new();
    collect_files(&canon_root, &canon_root, &mut files);
    files.sort_by(|a, b| a.0.cmp(&b.0));

    writeln!(f, "pub const HAS_EMBEDDED_WEB: bool = true;").unwrap();
    writeln!(f, "pub static EMBEDDED_WEB_ASSETS: &[(&str, &[u8])] = &[").unwrap();
    for (rel, abs) in &files {
        let abs_str = abs.to_string_lossy().replace('\\', "/");
        writeln!(f, "    ({rel:?}, include_bytes!({abs_str:?})),").unwrap();
    }
    writeln!(f, "];").unwrap();
}
