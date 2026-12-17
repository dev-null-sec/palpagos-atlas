use wasm_bindgen::prelude::*;
use pal_save_core::detect_container_magic;

#[wasm_bindgen]
pub fn inspect_save_header(bytes: &[u8]) -> Result<String, JsValue> {
    let (magic, stype) = detect_container_magic(bytes)
        .map_err(|e| JsValue::from_str(&e.to_string()))?;
    Ok(format!("{{\"magic\":\"{magic}\",\"saveType\":\"0x{stype:02X}\"}}"))
}
