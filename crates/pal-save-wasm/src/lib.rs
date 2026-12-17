use pal_save_core::{
    decompress_sav, detect_container_magic, parse_level_sav_only, parse_save_bundle,
    PlayerSavInput, SaveBundleInput,
};
use wasm_bindgen::prelude::*;

/// 检查单个 `.sav` 外层容器魔数与压缩类型（保持向后兼容）。
#[wasm_bindgen]
pub fn inspect_save_header(bytes: &[u8]) -> Result<String, JsValue> {
    let (magic, stype) =
        detect_container_magic(bytes).map_err(|e| JsValue::from_str(&e.to_string()))?;
    Ok(format!(
        "{{\"magic\":\"{magic}\",\"saveType\":\"0x{stype:02X}\"}}"
    ))
}

/// 验证单个 `.sav` 的纯 Rust 解压（支持 PlZ 0x31/0x32、PlM1 Oodle Kraken 及裸 GVAS），返回元信息 JSON。
#[wasm_bindgen]
pub fn inspect_save_decompressed(bytes: &[u8]) -> Result<String, JsValue> {
    let dec = decompress_sav(bytes).map_err(|e| JsValue::from_str(&e.to_string()))?;
    Ok(format!(
        "{{\"compression\":\"{}\",\"declaredUncompressedBytes\":{},\"actualUncompressedBytes\":{}}}",
        dec.compression,
        dec.declared_uncompressed_len,
        dec.gvas_bytes.len()
    ))
}

/// 便捷入口：单份 `Level.sav` 解析为 `ParsedSaveContract` JSON。
#[wasm_bindgen]
pub fn parse_level_sav(bytes: &[u8]) -> Result<String, JsValue> {
    let contract = parse_level_sav_only(bytes).map_err(|e| JsValue::from_str(&e.to_string()))?;
    serde_json::to_string(&contract).map_err(|e| JsValue::from_str(&e.to_string()))
}

/// 浏览器端 4 文件离散存档累积解析器（零额外 JS 依赖，适配拖放文件夹与增量补拖）。
#[wasm_bindgen]
pub struct WasmSaveBundle {
    level_sav: Option<Vec<u8>>,
    level_meta_sav: Option<Vec<u8>>,
    world_option_sav: Option<Vec<u8>>,
    global_pal_storage_sav: Option<Vec<u8>>,
    player_savs: Vec<(String, Vec<u8>)>,
}

#[wasm_bindgen]
impl WasmSaveBundle {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        Self {
            level_sav: None,
            level_meta_sav: None,
            world_option_sav: None,
            global_pal_storage_sav: None,
            player_savs: Vec::new(),
        }
    }

    pub fn set_level_sav(&mut self, bytes: Vec<u8>) {
        self.level_sav = Some(bytes);
    }

    pub fn set_level_meta_sav(&mut self, bytes: Vec<u8>) {
        self.level_meta_sav = Some(bytes);
    }

    pub fn set_world_option_sav(&mut self, bytes: Vec<u8>) {
        self.world_option_sav = Some(bytes);
    }

    pub fn set_global_pal_storage_sav(&mut self, bytes: Vec<u8>) {
        self.global_pal_storage_sav = Some(bytes);
    }

    pub fn add_player_sav(&mut self, file_name: String, bytes: Vec<u8>) {
        if let Some(existing) = self.player_savs.iter_mut().find(|(n, _)| *n == file_name) {
            existing.1 = bytes;
        } else {
            self.player_savs.push((file_name, bytes));
        }
    }

    pub fn clear(&mut self) {
        self.level_sav = None;
        self.level_meta_sav = None;
        self.world_option_sav = None;
        self.global_pal_storage_sav = None;
        self.player_savs.clear();
    }

    /// 执行线性游标扫描与三表联查，输出标准 `ParsedSaveContract` JSON 字符串。
    pub fn parse_to_json(&self) -> Result<String, JsValue> {
        let input = SaveBundleInput {
            level_sav: self.level_sav.as_deref(),
            level_meta_sav: self.level_meta_sav.as_deref(),
            world_option_sav: self.world_option_sav.as_deref(),
            player_savs: self
                .player_savs
                .iter()
                .map(|(name, bytes)| PlayerSavInput {
                    file_name: name.as_str(),
                    bytes: bytes.as_slice(),
                })
                .collect(),
            global_pal_storage_sav: self.global_pal_storage_sav.as_deref(),
        };
        let contract =
            parse_save_bundle(&input).map_err(|e| JsValue::from_str(&e.to_string()))?;
        serde_json::to_string(&contract).map_err(|e| JsValue::from_str(&e.to_string()))
    }
}

impl Default for WasmSaveBundle {
    fn default() -> Self {
        Self::new()
    }
}
