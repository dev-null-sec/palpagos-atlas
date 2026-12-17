use std::env;
use std::fs;
use pal_save_core::detect_container_magic;

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() < 2 {
        eprintln!("用法: pal-save-cli <Level.sav>");
        std::process::exit(2);
    }
    let bytes = fs::read(&args[1]).expect("无法读取指定存档文件");
    match detect_container_magic(&bytes) {
        Ok((magic, stype)) => {
            println!("{{\"magic\":\"{magic}\",\"saveType\":\"0x{stype:02X}\",\"bytes\":{}}}", bytes.len());
        }
        Err(e) => {
            eprintln!("解析失败: {e}");
            std::process::exit(1);
        }
    }
}
