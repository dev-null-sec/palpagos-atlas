use crate::ParseError;

/// 零拷贝线性游标读取器（Little-Endian），面向 UE4/UE5 GVAS 与 Palworld RawData 流式扫描。
#[derive(Debug, Clone)]
pub struct CursorReader<'a> {
    data: &'a [u8],
    pos: usize,
}

impl<'a> CursorReader<'a> {
    pub fn new(data: &'a [u8]) -> Self {
        Self { data, pos: 0 }
    }

    pub fn pos(&self) -> usize {
        self.pos
    }

    pub fn len(&self) -> usize {
        self.data.len()
    }

    pub fn is_empty(&self) -> bool {
        self.data.is_empty()
    }

    pub fn remaining(&self) -> usize {
        self.data.len().saturating_sub(self.pos)
    }

    pub fn is_eof(&self) -> bool {
        self.pos >= self.data.len()
    }

    pub fn set_pos(&mut self, pos: usize) -> Result<(), ParseError> {
        if pos > self.data.len() {
            return Err(ParseError::GvasScanFailed(format!(
                "游标越界: pos={pos}, len={}",
                self.data.len()
            )));
        }
        self.pos = pos;
        Ok(())
    }

    pub fn skip(&mut self, n: usize) -> Result<(), ParseError> {
        let end = self.pos.checked_add(n).ok_or_else(|| {
            ParseError::GvasScanFailed(format!("跳过长度溢出: pos={}, n={n}", self.pos))
        })?;
        if end > self.data.len() {
            return Err(ParseError::GvasScanFailed(format!(
                "跳过越界: pos={}, n={n}, len={}",
                self.pos,
                self.data.len()
            )));
        }
        self.pos = end;
        Ok(())
    }

    pub fn read_bytes(&mut self, n: usize) -> Result<&'a [u8], ParseError> {
        let end = self.pos.checked_add(n).ok_or_else(|| {
            ParseError::GvasScanFailed(format!("读取长度溢出: pos={}, n={n}", self.pos))
        })?;
        if end > self.data.len() {
            return Err(ParseError::GvasScanFailed(format!(
                "读取越界: pos={}, n={n}, len={}",
                self.pos,
                self.data.len()
            )));
        }
        let slice = &self.data[self.pos..end];
        self.pos = end;
        Ok(slice)
    }

    pub fn read_u8(&mut self) -> Result<u8, ParseError> {
        let b = self.read_bytes(1)?;
        Ok(b[0])
    }

    pub fn read_i8(&mut self) -> Result<i8, ParseError> {
        Ok(self.read_u8()? as i8)
    }

    pub fn read_bool_u8(&mut self) -> Result<bool, ParseError> {
        Ok(self.read_u8()? != 0)
    }

    pub fn read_u16(&mut self) -> Result<u16, ParseError> {
        let b = self.read_bytes(2)?;
        Ok(u16::from_le_bytes([b[0], b[1]]))
    }

    pub fn read_i16(&mut self) -> Result<i16, ParseError> {
        let b = self.read_bytes(2)?;
        Ok(i16::from_le_bytes([b[0], b[1]]))
    }

    pub fn read_u32(&mut self) -> Result<u32, ParseError> {
        let b = self.read_bytes(4)?;
        Ok(u32::from_le_bytes([b[0], b[1], b[2], b[3]]))
    }

    pub fn read_i32(&mut self) -> Result<i32, ParseError> {
        let b = self.read_bytes(4)?;
        Ok(i32::from_le_bytes([b[0], b[1], b[2], b[3]]))
    }

    pub fn read_u64(&mut self) -> Result<u64, ParseError> {
        let b = self.read_bytes(8)?;
        Ok(u64::from_le_bytes([
            b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7],
        ]))
    }

    pub fn read_i64(&mut self) -> Result<i64, ParseError> {
        let b = self.read_bytes(8)?;
        Ok(i64::from_le_bytes([
            b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7],
        ]))
    }

    pub fn read_f32(&mut self) -> Result<f32, ParseError> {
        let b = self.read_bytes(4)?;
        Ok(f32::from_le_bytes([b[0], b[1], b[2], b[3]]))
    }

    pub fn read_f64(&mut self) -> Result<f64, ParseError> {
        let b = self.read_bytes(8)?;
        Ok(f64::from_le_bytes([
            b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7],
        ]))
    }

    /// 读取 16 字节 UE FGuid（4 个 LE u32），返回标准 32 位大写无连字符十六进制字符串，
    /// 与 `game_data.json` 及 `Players/<GUID>.sav` 的 ID 格式保持一致。
    pub fn read_guid_raw(&mut self) -> Result<[u8; 16], ParseError> {
        let b = self.read_bytes(16)?;
        let mut out = [0u8; 16];
        out.copy_from_slice(b);
        Ok(out)
    }

    pub fn read_guid_hex(&mut self) -> Result<String, ParseError> {
        let raw = self.read_guid_raw()?;
        Ok(format_ue_guid_upper(&raw))
    }

    /// 读取 Unreal `FString`（正长度 UTF-8/ASCII，负长度 UTF-16LE）。
    pub fn read_fstring(&mut self) -> Result<String, ParseError> {
        let len = self.read_i32()?;
        if len == 0 {
            return Ok(String::new());
        }
        if len > 0 {
            let byte_len = len as usize;
            let raw = self.read_bytes(byte_len)?;
            let trimmed = raw.strip_suffix(&[0]).unwrap_or(raw);
            Ok(String::from_utf8_lossy(trimmed).into_owned())
        } else {
            // 防止 i32::MIN 溢出
            let char_count = len.unsigned_abs() as usize;
            let byte_len = char_count.checked_mul(2).ok_or_else(|| {
                ParseError::GvasScanFailed(format!("FString UTF-16 长度溢出: {len}"))
            })?;
            let raw = self.read_bytes(byte_len)?;
            let mut u16s = Vec::with_capacity(char_count);
            let (chunks, _) = raw.as_chunks::<2>();
            for chunk in chunks {
                u16s.push(u16::from_le_bytes(*chunk));
            }
            if u16s.last() == Some(&0) {
                u16s.pop();
            }
            Ok(String::from_utf16_lossy(&u16s))
        }
    }

    /// 读取 Unreal `FTransform`（UE5 double 精度：Rotation 4*f64 + Translation 3*f64 + Scale3D 3*f64 = 80 字节）。
    /// 返回 `(translation_x, translation_y, translation_z)`。
    pub fn read_ftransform_translation(&mut self) -> Result<(f64, f64, f64), ParseError> {
        self.skip(32)?; // Rotation (4 * f64)
        let x = self.read_f64()?;
        let y = self.read_f64()?;
        let z = self.read_f64()?;
        self.skip(24)?; // Scale3D (3 * f64)
        Ok((x, y, z))
    }

    /// 创建长度受限的子切片游标并同步推进父游标。
    pub fn read_sub_cursor(&mut self, len: usize) -> Result<CursorReader<'a>, ParseError> {
        let slice = self.read_bytes(len)?;
        Ok(CursorReader::new(slice))
    }
}

/// 将 UE FGuid 原始 16 字节（四个 u32 LE：A, B, C, D）格式化为 32 位大写无连字符字符串。
pub fn format_ue_guid_upper(raw: &[u8; 16]) -> String {
    let a = u32::from_le_bytes([raw[0], raw[1], raw[2], raw[3]]);
    let b = u32::from_le_bytes([raw[4], raw[5], raw[6], raw[7]]);
    let c = u32::from_le_bytes([raw[8], raw[9], raw[10], raw[11]]);
    let d = u32::from_le_bytes([raw[12], raw[13], raw[14], raw[15]]);
    format!("{a:08X}{b:08X}{c:08X}{d:08X}")
}

/// 将任意带连字符/大小写混合的 GUID 规范化为 32 位大写无连字符格式。
pub fn normalize_guid(s: &str) -> String {
    s.chars()
        .filter(|c| c.is_ascii_hexdigit())
        .map(|c| c.to_ascii_uppercase())
        .collect()
}

pub fn is_zero_guid(raw: &[u8; 16]) -> bool {
    raw.iter().all(|&b| b == 0)
}

#[derive(Debug, Clone)]
pub struct GvasHeader {
    pub save_game_version: i32,
    pub package_file_version_ue4: i32,
    pub package_file_version_ue5: i32,
    pub engine_major: u16,
    pub engine_minor: u16,
    pub engine_patch: u16,
    pub engine_changelist: u32,
    pub engine_branch: String,
    pub custom_version_format: i32,
    pub custom_version_count: u32,
    pub save_game_class_name: String,
}

/// 解析 UE4/UE5 GVAS 头，游标将恰好停在根属性列表起始位置。
pub fn read_gvas_header(r: &mut CursorReader<'_>) -> Result<GvasHeader, ParseError> {
    let magic = r.read_bytes(4)?;
    if magic != b"GVAS" {
        return Err(ParseError::GvasScanFailed(format!(
            "非 GVAS 魔数: {magic:?}"
        )));
    }
    let save_game_version = r.read_i32()?;
    let package_file_version_ue4 = r.read_i32()?;
    let package_file_version_ue5 = if save_game_version >= 3 {
        r.read_i32()?
    } else {
        0
    };
    let engine_major = r.read_u16()?;
    let engine_minor = r.read_u16()?;
    let engine_patch = r.read_u16()?;
    let engine_changelist = r.read_u32()?;
    let engine_branch = r.read_fstring()?;
    let custom_version_format = r.read_i32()?;
    let custom_version_count = r.read_u32()?;
    let cv_bytes = (custom_version_count as usize)
        .checked_mul(20)
        .ok_or_else(|| ParseError::GvasScanFailed("custom_version_count 溢出".to_string()))?;
    r.skip(cv_bytes)?;
    let save_game_class_name = r.read_fstring()?;

    Ok(GvasHeader {
        save_game_version,
        package_file_version_ue4,
        package_file_version_ue5,
        engine_major,
        engine_minor,
        engine_patch,
        engine_changelist,
        engine_branch,
        custom_version_format,
        custom_version_count,
        save_game_class_name,
    })
}

/// GVAS 单个属性的元数据头（不含值载荷复制，载荷直接作为零拷贝切片视图提供）。
#[derive(Debug, Clone)]
pub enum PropertyMeta {
    Struct {
        struct_type: String,
        struct_id: [u8; 16],
    },
    Bool {
        value: bool,
    },
    Byte {
        enum_type: String,
    },
    Enum {
        enum_type: String,
    },
    Array {
        array_type: String,
    },
    Set {
        elem_type: String,
    },
    Map {
        key_type: String,
        value_type: String,
    },
    Plain,
}

#[derive(Debug, Clone)]
pub struct RawProperty<'a> {
    pub name: String,
    pub prop_type: String,
    pub size: usize,
    pub meta: PropertyMeta,
    pub payload: &'a [u8],
}

fn skip_optional_property_guid(r: &mut CursorReader<'_>) -> Result<(), ParseError> {
    let has_guid = r.read_u8()?;
    if has_guid != 0 {
        r.skip(16)?;
    }
    Ok(())
}

/// 线性读取属性列表中的下一项属性；遇到 `"None"` 返回 `Ok(None)`。
/// 无论该属性是否需要解码，游标都会严格步进到下一项属性的起始位置（O(1) 跳过大块载荷）。
pub fn next_property<'a>(r: &mut CursorReader<'a>) -> Result<Option<RawProperty<'a>>, ParseError> {
    if r.is_eof() {
        return Ok(None);
    }
    let name = r.read_fstring()?;
    if name.is_empty() || name == "None" {
        return Ok(None);
    }
    let prop_type = r.read_fstring()?;
    // UE FPropertyTag: Size (i32) + ArrayIndex (i32)，不可合并为 u64，否则静态数组 ArrayIndex>0 会触发 4GiB 溢出
    let size_i32 = r.read_i32()?;
    let _array_index = r.read_i32()?;
    if size_i32 < 0 {
        return Err(ParseError::GvasScanFailed(format!(
            "属性 {name} size 为负数: {size_i32}"
        )));
    }
    let size = size_i32 as usize;

    let meta = match prop_type.as_str() {
        "StructProperty" => {
            let struct_type = r.read_fstring()?;
            let struct_id = r.read_guid_raw()?;
            skip_optional_property_guid(r)?;
            PropertyMeta::Struct {
                struct_type,
                struct_id,
            }
        }
        "BoolProperty" => {
            let value = r.read_u8()? != 0;
            skip_optional_property_guid(r)?;
            PropertyMeta::Bool { value }
        }
        "ByteProperty" => {
            let enum_type = r.read_fstring()?;
            skip_optional_property_guid(r)?;
            PropertyMeta::Byte { enum_type }
        }
        "EnumProperty" => {
            let enum_type = r.read_fstring()?;
            skip_optional_property_guid(r)?;
            PropertyMeta::Enum { enum_type }
        }
        "ArrayProperty" => {
            let array_type = r.read_fstring()?;
            skip_optional_property_guid(r)?;
            PropertyMeta::Array { array_type }
        }
        "SetProperty" => {
            let elem_type = r.read_fstring()?;
            skip_optional_property_guid(r)?;
            PropertyMeta::Set { elem_type }
        }
        "MapProperty" => {
            let key_type = r.read_fstring()?;
            let value_type = r.read_fstring()?;
            skip_optional_property_guid(r)?;
            PropertyMeta::Map {
                key_type,
                value_type,
            }
        }
        "OptionalProperty" => {
            let _inner_type = r.read_fstring()?;
            skip_optional_property_guid(r)?;
            PropertyMeta::Plain
        }
        _ => {
            skip_optional_property_guid(r)?;
            PropertyMeta::Plain
        }
    };

    let payload = r.read_bytes(size)?;

    Ok(Some(RawProperty {
        name,
        prop_type,
        size,
        meta,
        payload,
    }))
}

/// 解析常见标量属性辅助函数。
pub fn read_prop_i32(prop: &RawProperty<'_>) -> Result<i32, ParseError> {
    let mut c = CursorReader::new(prop.payload);
    match prop.prop_type.as_str() {
        "IntProperty" => c.read_i32(),
        "UInt32Property" => Ok(i32::try_from(c.read_u32()?).unwrap_or(i32::MAX)),
        "Int64Property" => Ok(c.read_i64()?.clamp(i32::MIN as i64, i32::MAX as i64) as i32),
        "UInt64Property" => Ok(i32::try_from(c.read_u64()?).unwrap_or(i32::MAX)),
        "Int16Property" => Ok(c.read_i16()? as i32),
        "UInt16Property" => Ok(c.read_u16()? as i32),
        "Int8Property" => Ok(c.read_i8()? as i32),
        "ByteProperty" => Ok(c.read_u8()? as i32),
        other => Err(ParseError::GvasScanFailed(format!(
            "期望整数属性 {}，实际为 {other}",
            prop.name
        ))),
    }
}

pub fn read_prop_i64(prop: &RawProperty<'_>) -> Result<i64, ParseError> {
    let mut c = CursorReader::new(prop.payload);
    match prop.prop_type.as_str() {
        "Int64Property" => c.read_i64(),
        "UInt64Property" => Ok(c.read_u64()? as i64),
        "IntProperty" => Ok(c.read_i32()? as i64),
        "UInt32Property" => Ok(c.read_u32()? as i64),
        "ByteProperty" => Ok(c.read_u8()? as i64),
        other => Err(ParseError::GvasScanFailed(format!(
            "期望 i64 属性 {}，实际为 {other}",
            prop.name
        ))),
    }
}

pub fn read_prop_f32(prop: &RawProperty<'_>) -> Result<f32, ParseError> {
    let mut c = CursorReader::new(prop.payload);
    match prop.prop_type.as_str() {
        "FloatProperty" => c.read_f32(),
        "DoubleProperty" => Ok(c.read_f64()? as f32),
        "IntProperty" => Ok(c.read_i32()? as f32),
        other => Err(ParseError::GvasScanFailed(format!(
            "期望浮点属性 {}，实际为 {other}",
            prop.name
        ))),
    }
}

pub fn read_prop_bool(prop: &RawProperty<'_>) -> Option<bool> {
    match &prop.meta {
        PropertyMeta::Bool { value } => Some(*value),
        _ => None,
    }
}

pub fn read_prop_string(prop: &RawProperty<'_>) -> Result<String, ParseError> {
    let mut c = CursorReader::new(prop.payload);
    match prop.prop_type.as_str() {
        "StrProperty" | "NameProperty" | "EnumProperty" | "ObjectProperty" => c.read_fstring(),
        "ByteProperty" => match &prop.meta {
            PropertyMeta::Byte { enum_type } if enum_type != "None" => c.read_fstring(),
            _ => Ok(c.read_u8()?.to_string()),
        },
        "TextProperty" => read_ftext_best_effort(&mut c),
        other => Err(ParseError::GvasScanFailed(format!(
            "期望字符串属性 {}，实际为 {other}",
            prop.name
        ))),
    }
}

/// 尽力提取 UE `FText` 的可读字符串（跳过 history header）。
pub fn read_ftext_best_effort(r: &mut CursorReader<'_>) -> Result<String, ParseError> {
    if r.remaining() < 5 {
        return Ok(String::new());
    }
    let _flags = r.read_u32()?;
    let history_type = r.read_i8()?;
    match history_type {
        // Base
        0 => {
            let _namespace = r.read_fstring()?;
            let _key = r.read_fstring()?;
            r.read_fstring()
        }
        // None / Empty
        -1 => {
            if r.remaining() >= 4 {
                let has_invariant = r.read_u32()?;
                if has_invariant != 0 && r.remaining() >= 4 {
                    return r.read_fstring();
                }
            }
            Ok(String::new())
        }
        _ => Ok(String::new()),
    }
}

/// 读取 `ArrayProperty` 内的 `ByteProperty` 原始字节（用于各类 `RawData` 数组）。
pub fn read_byte_array<'a>(prop: &RawProperty<'a>) -> Result<&'a [u8], ParseError> {
    let mut c = CursorReader::new(prop.payload);
    let count = c.read_u32()? as usize;
    c.read_bytes(count)
}

/// 读取 `ArrayProperty` 内的字符串数组（`NameProperty` / `StrProperty` / `EnumProperty`）。
pub fn read_string_array(prop: &RawProperty<'_>) -> Result<Vec<String>, ParseError> {
    let mut c = CursorReader::new(prop.payload);
    let count = c.read_u32()? as usize;
    if count > c.remaining() / 4 {
        return Err(ParseError::GvasScanFailed(format!(
            "字符串数组 count={count} 超出剩余字节上界 ({})",
            c.remaining()
        )));
    }
    let mut out = Vec::with_capacity(count.min(4096));
    for _ in 0..count {
        out.push(c.read_fstring()?);
    }
    Ok(out)
}

/// 读取 `ArrayProperty` 内的 `StructProperty` 元素迭代器（返回内层类型名、元素数量及首个元素的游标）。
pub fn enter_struct_array<'a>(
    prop: &RawProperty<'a>,
) -> Result<(String, usize, CursorReader<'a>), ParseError> {
    let mut c = CursorReader::new(prop.payload);
    let count = c.read_u32()? as usize;
    if count == 0 {
        return Ok((String::new(), 0, c));
    }
    let _inner_name = c.read_fstring()?;
    let _inner_prop_type = c.read_fstring()?;
    let _inner_total_size = c.read_i32()?;
    let _inner_array_index = c.read_i32()?;
    let struct_type = c.read_fstring()?;
    let _struct_id = c.read_guid_raw()?;
    skip_optional_property_guid(&mut c)?;
    if count > c.remaining() / 4 {
        return Err(ParseError::GvasScanFailed(format!(
            "StructArray({struct_type}) count={count} 超出剩余字节上界 ({})",
            c.remaining()
        )));
    }
    Ok((struct_type, count, c))
}

/// 读取 `MapProperty` 头部（4 字节保留 + 4 字节元素个数），返回 `(count, cursor)`。
pub fn enter_map<'a>(prop: &RawProperty<'a>) -> Result<(usize, CursorReader<'a>), ParseError> {
    let mut c = CursorReader::new(prop.payload);
    let _reserved = c.read_i32()?;
    let count = c.read_u32()? as usize;
    if count > c.remaining() / 4 {
        return Err(ParseError::GvasScanFailed(format!(
            "MapProperty({}) count={count} 超出剩余字节上界 ({})",
            prop.name,
            c.remaining()
        )));
    }
    Ok((count, c))
}

/// 读取 `PalContainerId` / 含 `ID: Guid` 属性的结构体里的 GUID。
pub fn read_container_id_struct(payload: &[u8]) -> Option<String> {
    let mut c = CursorReader::new(payload);
    while let Ok(Some(p)) = next_property(&mut c) {
        if p.name == "ID" && p.payload.len() == 16 {
            let mut gc = CursorReader::new(p.payload);
            if let Ok(raw) = gc.read_guid_raw() {
                if !is_zero_guid(&raw) {
                    return Some(format_ue_guid_upper(&raw));
                }
            }
        }
    }
    None
}

/// 将 UE5 `FDateTime::Ticks`（自 0001-01-01 00:00:00 UTC 起的 100ns 计数）格式化为 ISO-8601 UTC 字符串。
pub fn ue_ticks_to_iso8601(ticks: i64) -> Option<String> {
    // Unix epoch (1970-01-01T00:00:00Z) in 100ns ticks since 0001-01-01
    const UNIX_EPOCH_TICKS: i64 = 621_355_968_000_000_000;
    const TICKS_PER_SEC: i64 = 10_000_000;
    if ticks <= 0 {
        return None;
    }
    let unix_secs = (ticks - UNIX_EPOCH_TICKS).div_euclid(TICKS_PER_SEC);
    if !(0..=4_102_444_800).contains(&unix_secs) {
        return None;
    }
    let days = unix_secs.div_euclid(86_400);
    let secs_of_day = unix_secs.rem_euclid(86_400);
    let hour = secs_of_day / 3600;
    let minute = (secs_of_day % 3600) / 60;
    let second = secs_of_day % 60;

    // Howard Hinnant civil_from_days algorithm
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let mut year = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    if month <= 2 {
        year += 1;
    }
    Some(format!(
        "{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}Z"
    ))
}

/// 地图坐标换算（与 `docs/GAME_RULES.md` 及 `scripts/unpack/build_static_bundle.py` 完全一致，基准 2048px）。
pub const WORLD_MAP_SIZE_PX: f64 = 2048.0;

pub fn ue_to_pixel(world_x: f64, world_y: f64) -> (f32, f32) {
    if !world_x.is_finite() || !world_y.is_finite() {
        return (0.0, 0.0);
    }
    let u = (world_y + 724_400.0) / 1_448_800.0;
    let v = (349_400.0 - world_x) / 1_448_800.0;
    let px = ((u * WORLD_MAP_SIZE_PX * 10.0).round() / 10.0).clamp(0.0, WORLD_MAP_SIZE_PX);
    let py = ((v * WORLD_MAP_SIZE_PX * 10.0).round() / 10.0).clamp(0.0, WORLD_MAP_SIZE_PX);
    (px as f32, py as f32)
}

pub fn ue_to_game_coords(world_x: f64, world_y: f64) -> (f32, f32) {
    if !world_x.is_finite() || !world_y.is_finite() {
        return (0.0, 0.0);
    }
    // Palworld UI 右下角实机坐标公式（与 scripts/unpack/build_static_bundle.py 实机校准一致）
    let gx = ((world_y - 157_664.0) / 459.0).round() as f32;
    let gy = ((world_x + 123_888.0) / 459.0).round() as f32;
    if !gx.is_finite() || !gy.is_finite() {
        return (0.0, 0.0);
    }
    (gx, gy)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn push_fstr(buf: &mut Vec<u8>, s: &str) {
        buf.extend_from_slice(&((s.len() + 1) as i32).to_le_bytes());
        buf.extend_from_slice(s.as_bytes());
        buf.push(0);
    }

    #[test]
    fn test_fproperty_tag_array_index_and_optional_property() {
        let mut buf = Vec::new();
        // 1. IntProperty with Size = 4 AND ArrayIndex = 2 (previously misread as u64 size = 0x0000000200000004!)
        push_fstr(&mut buf, "StaticElem");
        push_fstr(&mut buf, "IntProperty");
        buf.extend_from_slice(&4i32.to_le_bytes()); // size
        buf.extend_from_slice(&2i32.to_le_bytes()); // array_index = 2
        buf.push(0); // has_guid = false
        buf.extend_from_slice(&42i32.to_le_bytes()); // value

        // 2. UE 5.1 OptionalProperty (is_set=1 + 4 bytes payload)
        push_fstr(&mut buf, "OptField");
        push_fstr(&mut buf, "OptionalProperty");
        buf.extend_from_slice(&5i32.to_le_bytes()); // size
        buf.extend_from_slice(&0i32.to_le_bytes()); // array_index
        push_fstr(&mut buf, "IntProperty"); // inner_type
        buf.push(0); // has_guid = false
        buf.push(1); // is_set = true
        buf.extend_from_slice(&99i32.to_le_bytes());

        // 3. Terminator
        push_fstr(&mut buf, "None");

        let mut reader = CursorReader::new(&buf);
        let p1 = next_property(&mut reader).expect("parse p1").expect("some p1");
        assert_eq!(p1.name, "StaticElem");
        assert_eq!(p1.size, 4);
        assert_eq!(p1.payload.len(), 4);
        assert_eq!(i32::from_le_bytes(p1.payload.try_into().unwrap()), 42);

        let p2 = next_property(&mut reader).expect("parse p2").expect("some p2");
        assert_eq!(p2.name, "OptField");
        assert_eq!(p2.size, 5);
        assert_eq!(p2.payload.len(), 5);
        assert_eq!(p2.payload[0], 1);

        assert!(next_property(&mut reader).expect("parse end").is_none());
    }
}
