use crate::{ParseError, ParseWarning};
use flate2::read::ZlibDecoder;
use std::io::Read;

/// 最大允许解压体积（512 MiB），防止恶意或损坏的存档头在浏览器 WASM 中触发内存溢出。
pub const MAX_UNCOMPRESSED_BYTES: usize = 512 * 1024 * 1024;

#[derive(Debug, Clone)]
pub struct DecompressedSave {
    pub compression: &'static str,
    pub declared_uncompressed_len: usize,
    pub gvas_bytes: Vec<u8>,
    pub warnings: Vec<ParseWarning>,
}

/// 识别外层容器魔数与压缩类型：
/// - 若以 `GVAS` 开头：返回 `("GVAS", 0)`
/// - 否则按标准 12 字节头读取：
///   - `[0..4]`: `uncompressed_len` (`u32 LE`)
///   - `[4..8]`: `compressed_len` (`u32 LE`)
///   - `[8..11]`: `"PlZ"` (Zlib) 或 `"PlM"` (Oodle Kraken)
///   - `[11]`: `save_type` (`0x31` 单层 / `0x32` 双层 Zlib)
pub fn detect_container_magic(bytes: &[u8]) -> Result<(&'static str, u8), ParseError> {
    if bytes.len() >= 4 && &bytes[0..4] == b"GVAS" {
        return Ok(("GVAS", 0));
    }
    if bytes.len() < 16 {
        return Err(ParseError::InvalidHeader);
    }
    let slice = if bytes.len() >= 24 && &bytes[8..11] == b"CNK" {
        &bytes[12..]
    } else {
        bytes
    };
    let magic = &slice[8..11];
    let save_type = slice[11];
    match magic {
        b"PlZ" => Ok(("PlZ", save_type)),
        b"PlM" => Ok(("PlM", save_type)),
        _ => Err(ParseError::InvalidHeader),
    }
}

fn zlib_decompress(input: &[u8], expected_hint: Option<usize>) -> Result<Vec<u8>, ParseError> {
    let mut decoder = ZlibDecoder::new(input);
    let mut out = match expected_hint {
        Some(cap) if cap <= MAX_UNCOMPRESSED_BYTES => Vec::with_capacity(cap),
        _ => Vec::new(),
    };
    let mut limited = decoder.by_ref().take((MAX_UNCOMPRESSED_BYTES + 1) as u64);
    limited
        .read_to_end(&mut out)
        .map_err(|e| ParseError::DecompressFailed(format!("Zlib 解压失败: {e}")))?;
    if out.len() > MAX_UNCOMPRESSED_BYTES {
        return Err(ParseError::DecompressFailed(
            "解压后体积超过安全上限 (512 MiB)".to_string(),
        ));
    }
    Ok(out)
}

/// 若 Oodle Kraken 实际写入字节数少于存档头声明的 `declared_uncompressed_len`，
/// 截断至实际写入长度并产出一条可恢复告警（避免静默截断）。
pub fn finalize_oodle_output(
    out: &mut Vec<u8>,
    written: usize,
    declared_uncompressed_len: usize,
) -> Option<ParseWarning> {
    if written != declared_uncompressed_len {
        out.truncate(written);
        Some(ParseWarning {
            code: "OODLE_SHORT_DECOMPRESS".to_string(),
            message: format!(
                "Oodle Kraken 实际解压字节数 ({written}) 与存档头声明长度 ({declared_uncompressed_len}) 不一致，已按实际写入截断并继续扫描"
            ),
            recoverable: true,
        })
    } else {
        None
    }
}

/// 将任意 Palworld `.sav` 字节流（PlZ 0x31/0x32、PlM1 Oodle Kraken 或裸 GVAS）解压为明文 GVAS 字节流。
pub fn decompress_sav(bytes: &[u8]) -> Result<DecompressedSave, ParseError> {
    if bytes.len() >= 4 && &bytes[0..4] == b"GVAS" {
        if bytes.len() > MAX_UNCOMPRESSED_BYTES {
            return Err(ParseError::DecompressFailed(
                "原始 GVAS 体积超过安全上限 (512 MiB)".to_string(),
            ));
        }
        return Ok(DecompressedSave {
            compression: "RawGVAS",
            declared_uncompressed_len: bytes.len(),
            gvas_bytes: bytes.to_vec(),
            warnings: Vec::new(),
        });
    }

    if bytes.len() < 16 {
        return Err(ParseError::InvalidHeader);
    }

    // 兼容可能存在的 12 字节 CNK 前缀
    let data = if bytes.len() >= 24 && &bytes[8..11] == b"CNK" {
        &bytes[12..]
    } else {
        bytes
    };

    let uncompressed_len = u32::from_le_bytes([data[0], data[1], data[2], data[3]]) as usize;
    let _compressed_len = u32::from_le_bytes([data[4], data[5], data[6], data[7]]) as usize;
    let magic = &data[8..11];
    let save_type = data[11];
    let payload = &data[12..];

    if magic != b"PlZ" && magic != b"PlM" {
        return Err(ParseError::InvalidHeader);
    }

    if uncompressed_len == 0 || uncompressed_len > MAX_UNCOMPRESSED_BYTES {
        return Err(ParseError::DecompressFailed(format!(
            "非法的 uncompressed_len: {uncompressed_len}"
        )));
    }

    let mut warnings = Vec::new();
    let (compression, gvas_bytes) = match (magic, save_type) {
        (b"PlZ", 0x31) => {
            let out = zlib_decompress(payload, Some(uncompressed_len))?;
            ("PlZ_0x31", out)
        }
        (b"PlZ", 0x32) => {
            let first = zlib_decompress(payload, None)?;
            let second = zlib_decompress(&first, Some(uncompressed_len))?;
            ("PlZ_0x32", second)
        }
        (b"PlM", 0x31) => {
            let mut out = vec![0u8; uncompressed_len];
            let mut extractor = oozextract::Extractor::new();
            let written = extractor
                .read_from_slice(payload, &mut out)
                .map_err(|e| ParseError::DecompressFailed(format!("Oodle Kraken 解压失败: {e:?}")))?;
            if let Some(w) = finalize_oodle_output(&mut out, written, uncompressed_len) {
                warnings.push(w);
            }
            ("PlM1_Oodle", out)
        }
        (b"PlZ", other) | (b"PlM", other) => {
            return Err(ParseError::DecompressFailed(format!(
                "暂不支持的 save_type: 0x{other:02X}"
            )));
        }
        _ => return Err(ParseError::InvalidHeader),
    };

    if gvas_bytes.len() < 4 || &gvas_bytes[0..4] != b"GVAS" {
        return Err(ParseError::DecompressFailed(
            "解压后数据未以 GVAS 魔数开头".to_string(),
        ));
    }

    Ok(DecompressedSave {
        compression,
        declared_uncompressed_len: uncompressed_len,
        gvas_bytes,
        warnings,
    })
}
