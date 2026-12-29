use flate2::write::ZlibEncoder;
use flate2::Compression;
use pal_save_core::decompress::{decompress_sav, detect_container_magic, finalize_oodle_output};
use pal_save_core::gvas::{
    format_ue_guid_upper, read_prop_i32, ue_ticks_to_iso8601, ue_to_game_coords, ue_to_pixel,
    PropertyMeta, RawProperty,
};
use pal_save_core::rawdata::{
    parse_character_container_slot_rawdata, parse_guild_lab_rawdata, parse_guild_rawdata,
    parse_item_slot_entry, parse_item_slot_static_id, parse_save_parameter_props,
};
use pal_save_core::{
    parse_level_sav_only, parse_save_bundle, ParseError, PlayerSavInput, SaveBundleInput,
    SAVE_SCHEMA_VERSION,
};
use std::io::Write;
use std::path::Path;

// ============================================================
// 轻量合成二进制构造辅助（仅用于无 .sav 依赖的 CI 单元测试）
// ============================================================

fn push_fstring_ascii(buf: &mut Vec<u8>, s: &str) {
    if s.is_empty() {
        buf.extend_from_slice(&0i32.to_le_bytes());
        return;
    }
    let len = (s.len() + 1) as i32;
    buf.extend_from_slice(&len.to_le_bytes());
    buf.extend_from_slice(s.as_bytes());
    buf.push(0);
}

fn push_fstring_utf16(buf: &mut Vec<u8>, s: &str) {
    let mut u16s: Vec<u16> = s.encode_utf16().collect();
    u16s.push(0);
    let len = -(u16s.len() as i32);
    buf.extend_from_slice(&len.to_le_bytes());
    for u in u16s {
        buf.extend_from_slice(&u.to_le_bytes());
    }
}

fn guid_from_u32s(a: u32, b: u32, c: u32, d: u32) -> [u8; 16] {
    let mut out = [0u8; 16];
    out[0..4].copy_from_slice(&a.to_le_bytes());
    out[4..8].copy_from_slice(&b.to_le_bytes());
    out[8..12].copy_from_slice(&c.to_le_bytes());
    out[12..16].copy_from_slice(&d.to_le_bytes());
    out
}

fn push_gvas_header(buf: &mut Vec<u8>, class_name: &str) {
    buf.extend_from_slice(b"GVAS");
    buf.extend_from_slice(&3i32.to_le_bytes()); // save_game_version = 3
    buf.extend_from_slice(&522i32.to_le_bytes()); // ue4
    buf.extend_from_slice(&1008i32.to_le_bytes()); // ue5
    buf.extend_from_slice(&5u16.to_le_bytes()); // major
    buf.extend_from_slice(&1u16.to_le_bytes()); // minor
    buf.extend_from_slice(&1u16.to_le_bytes()); // patch
    buf.extend_from_slice(&0u32.to_le_bytes()); // changelist
    push_fstring_ascii(buf, "++UE5+Release-5.1");
    buf.extend_from_slice(&3i32.to_le_bytes()); // custom_version_format
    buf.extend_from_slice(&0u32.to_le_bytes()); // custom_version_count
    push_fstring_ascii(buf, class_name);
}

fn push_prop_plain(buf: &mut Vec<u8>, name: &str, ptype: &str, payload: &[u8]) {
    push_fstring_ascii(buf, name);
    push_fstring_ascii(buf, ptype);
    buf.extend_from_slice(&(payload.len() as u64).to_le_bytes());
    buf.push(0); // has_guid = false
    buf.extend_from_slice(payload);
}

fn push_prop_bool(buf: &mut Vec<u8>, name: &str, val: bool) {
    push_fstring_ascii(buf, name);
    push_fstring_ascii(buf, "BoolProperty");
    buf.extend_from_slice(&0u64.to_le_bytes());
    buf.push(u8::from(val));
    buf.push(0); // has_guid = false
}

fn push_prop_byte(buf: &mut Vec<u8>, name: &str, val: u8) {
    push_fstring_ascii(buf, name);
    push_fstring_ascii(buf, "ByteProperty");
    buf.extend_from_slice(&1u64.to_le_bytes());
    push_fstring_ascii(buf, "None");
    buf.push(0);
    buf.push(val);
}

fn push_prop_enum(buf: &mut Vec<u8>, name: &str, enum_type: &str, val: &str) {
    let mut payload = Vec::new();
    push_fstring_ascii(&mut payload, val);
    push_fstring_ascii(buf, name);
    push_fstring_ascii(buf, "EnumProperty");
    buf.extend_from_slice(&(payload.len() as u64).to_le_bytes());
    push_fstring_ascii(buf, enum_type);
    buf.push(0);
    buf.extend_from_slice(&payload);
}

fn push_prop_struct(buf: &mut Vec<u8>, name: &str, struct_type: &str, payload: &[u8]) {
    push_fstring_ascii(buf, name);
    push_fstring_ascii(buf, "StructProperty");
    buf.extend_from_slice(&(payload.len() as u64).to_le_bytes());
    push_fstring_ascii(buf, struct_type);
    buf.extend_from_slice(&[0u8; 16]); // struct_id
    buf.push(0); // has_guid
    buf.extend_from_slice(payload);
}

fn push_prop_byte_array(buf: &mut Vec<u8>, name: &str, raw: &[u8]) {
    let mut payload = Vec::with_capacity(4 + raw.len());
    payload.extend_from_slice(&(raw.len() as u32).to_le_bytes());
    payload.extend_from_slice(raw);
    push_fstring_ascii(buf, name);
    push_fstring_ascii(buf, "ArrayProperty");
    buf.extend_from_slice(&(payload.len() as u64).to_le_bytes());
    push_fstring_ascii(buf, "ByteProperty");
    buf.push(0);
    buf.extend_from_slice(&payload);
}

fn push_prop_string_array(buf: &mut Vec<u8>, name: &str, elem_type: &str, items: &[&str]) {
    let mut payload = Vec::new();
    payload.extend_from_slice(&(items.len() as u32).to_le_bytes());
    for s in items {
        push_fstring_ascii(&mut payload, s);
    }
    push_fstring_ascii(buf, name);
    push_fstring_ascii(buf, "ArrayProperty");
    buf.extend_from_slice(&(payload.len() as u64).to_le_bytes());
    push_fstring_ascii(buf, elem_type);
    buf.push(0);
    buf.extend_from_slice(&payload);
}

fn push_prop_struct_array(
    buf: &mut Vec<u8>,
    name: &str,
    struct_type: &str,
    elements: &[Vec<u8>],
) {
    let mut inner_body = Vec::new();
    for el in elements {
        inner_body.extend_from_slice(el);
    }
    let mut payload = Vec::new();
    payload.extend_from_slice(&(elements.len() as u32).to_le_bytes());
    if !elements.is_empty() {
        push_fstring_ascii(&mut payload, name);
        push_fstring_ascii(&mut payload, "StructProperty");
        payload.extend_from_slice(&(inner_body.len() as u64).to_le_bytes());
        push_fstring_ascii(&mut payload, struct_type);
        payload.extend_from_slice(&[0u8; 16]);
        payload.push(0);
        payload.extend_from_slice(&inner_body);
    }
    push_fstring_ascii(buf, name);
    push_fstring_ascii(buf, "ArrayProperty");
    buf.extend_from_slice(&(payload.len() as u64).to_le_bytes());
    push_fstring_ascii(buf, "StructProperty");
    buf.push(0);
    buf.extend_from_slice(&payload);
}

fn push_prop_map(
    buf: &mut Vec<u8>,
    name: &str,
    key_type: &str,
    val_type: &str,
    count: u32,
    entries_body: &[u8],
) {
    let mut payload = Vec::with_capacity(8 + entries_body.len());
    payload.extend_from_slice(&0i32.to_le_bytes());
    payload.extend_from_slice(&count.to_le_bytes());
    payload.extend_from_slice(entries_body);
    push_fstring_ascii(buf, name);
    push_fstring_ascii(buf, "MapProperty");
    buf.extend_from_slice(&(payload.len() as u64).to_le_bytes());
    push_fstring_ascii(buf, key_type);
    push_fstring_ascii(buf, val_type);
    buf.push(0);
    buf.extend_from_slice(&payload);
}

fn push_none(buf: &mut Vec<u8>) {
    push_fstring_ascii(buf, "None");
}

fn wrap_plz(gvas: &[u8], double_zlib: bool) -> Vec<u8> {
    let mut enc1 = ZlibEncoder::new(Vec::new(), Compression::default());
    enc1.write_all(gvas).unwrap();
    let pass1 = enc1.finish().unwrap();

    let (payload, save_type) = if double_zlib {
        let mut enc2 = ZlibEncoder::new(Vec::new(), Compression::default());
        enc2.write_all(&pass1).unwrap();
        (enc2.finish().unwrap(), 0x32u8)
    } else {
        (pass1, 0x31u8)
    };

    let mut out = Vec::with_capacity(12 + payload.len());
    out.extend_from_slice(&(gvas.len() as u32).to_le_bytes());
    out.extend_from_slice(&(payload.len() as u32).to_le_bytes());
    out.extend_from_slice(b"PlZ");
    out.push(save_type);
    out.extend_from_slice(&payload);
    out
}

fn push_ftransform(buf: &mut Vec<u8>, x: f64, y: f64, z: f64) {
    // Rotation (0, 0, 0, 1)
    for v in [0.0f64, 0.0, 0.0, 1.0] {
        buf.extend_from_slice(&v.to_le_bytes());
    }
    // Translation
    for v in [x, y, z] {
        buf.extend_from_slice(&v.to_le_bytes());
    }
    // Scale (1, 1, 1)
    for v in [1.0f64, 1.0, 1.0] {
        buf.extend_from_slice(&v.to_le_bytes());
    }
}

// ============================================================
// 单元测试：解压、坐标、时间、RawData 双布局、合成 4 文件联查
// ============================================================

#[test]
fn test_decompress_plz_single_double_and_guards() {
    let mut gvas = Vec::new();
    push_gvas_header(&mut gvas, "/Script/Pal.Test");
    push_none(&mut gvas);
    gvas.extend_from_slice(&0u32.to_le_bytes());

    // Raw GVAS
    assert_eq!(detect_container_magic(&gvas).unwrap(), ("GVAS", 0));
    let dec_raw = decompress_sav(&gvas).unwrap();
    assert_eq!(dec_raw.compression, "RawGVAS");
    assert_eq!(dec_raw.gvas_bytes, gvas);

    // PlZ 0x31
    let plz1 = wrap_plz(&gvas, false);
    assert_eq!(detect_container_magic(&plz1).unwrap(), ("PlZ", 0x31));
    let dec1 = decompress_sav(&plz1).unwrap();
    assert_eq!(dec1.compression, "PlZ_0x31");
    assert_eq!(dec1.gvas_bytes, gvas);

    // PlZ 0x32
    let plz2 = wrap_plz(&gvas, true);
    assert_eq!(detect_container_magic(&plz2).unwrap(), ("PlZ", 0x32));
    let dec2 = decompress_sav(&plz2).unwrap();
    assert_eq!(dec2.compression, "PlZ_0x32");
    assert_eq!(dec2.gvas_bytes, gvas);

    // 无效魔数
    assert!(matches!(
        decompress_sav(&[0u8; 20]),
        Err(ParseError::InvalidHeader)
    ));

    // 超限 uncompressed_len 防 DoS
    let mut bomb = vec![0u8; 20];
    bomb[0..4].copy_from_slice(&u32::MAX.to_le_bytes());
    bomb[8..11].copy_from_slice(b"PlM");
    bomb[11] = 0x31;
    assert!(matches!(
        decompress_sav(&bomb),
        Err(ParseError::DecompressFailed(_))
    ));

    // Oodle 短解压可恢复告警（非静默截断）
    let mut oodle_buf = vec![0u8; 128];
    let exact_warn = finalize_oodle_output(&mut oodle_buf, 128, 128);
    assert!(exact_warn.is_none());
    assert_eq!(oodle_buf.len(), 128);

    let short_warn = finalize_oodle_output(&mut oodle_buf, 96, 128).unwrap();
    assert_eq!(oodle_buf.len(), 96);
    assert_eq!(short_warn.code, "OODLE_SHORT_DECOMPRESS");
    assert!(short_warn.recoverable);
}

#[test]
fn test_ue_coords_and_ticks() {
    let (px, py) = ue_to_pixel(349_400.0, -724_400.0);
    assert_eq!((px, py), (0.0, 0.0));

    // 与 scripts/unpack/build_static_bundle.py 实机校准地标一致：
    // Small Settlement: (74, -485) / 疾旋鼬: (173, -418)
    assert_eq!(ue_to_game_coords(-346_503.0, 191_630.0), (74.0, -485.0));
    assert_eq!(ue_to_game_coords(-315_750.0, 237_071.0), (173.0, -418.0));

    // 2024-09-13T11:30:15Z -> ticks
    let iso = ue_ticks_to_iso8601(638_618_238_150_000_000).unwrap();
    assert_eq!(iso, "2024-09-13T11:30:15Z");
}

#[test]
fn test_guild_rawdata_v2_and_v1_fallback() {
    let gid = guid_from_u32s(0x1111_2222, 0x3333_4444, 0x5555_6666, 0x7777_8888);
    let admin = guid_from_u32s(0, 0, 0, 1);
    let bc_id = guid_from_u32s(0xAAAA_0001, 0, 0, 1);

    // 1) 构造 2026 Modern v2 布局
    let mut v2 = Vec::new();
    v2.extend_from_slice(&gid);
    push_fstring_ascii(&mut v2, "00000000000000000000000000000001");
    v2.extend_from_slice(&0u32.to_le_bytes()); // handles = 0
    v2.push(0); // org_type
    v2.extend_from_slice(&0u32.to_le_bytes()); // ext_a
    v2.extend_from_slice(&1u32.to_le_bytes());
    v2.extend_from_slice(&bc_id);
    v2.extend_from_slice(&0u32.to_le_bytes()); // ext_b
    v2.extend_from_slice(&25i32.to_le_bytes()); // base_camp_level
    v2.extend_from_slice(&0u32.to_le_bytes()); // mo_ids
    push_fstring_utf16(&mut v2, "无名公会");
    v2.extend_from_slice(&[0u8; 16]); // last_modifier_uid
    push_fstring_ascii(&mut v2, ""); // filtered_guild_name
    // v2 tail
    v2.extend_from_slice(&2u32.to_le_bytes());
    v2.extend_from_slice(&[2u8, 3u8]); // guild_chest_allowed_roles
    v2.extend_from_slice(&0i32.to_le_bytes()); // unknown_i32
    v2.extend_from_slice(&admin);
    v2.extend_from_slice(&1u32.to_le_bytes()); // players = 1
    v2.extend_from_slice(&admin);
    v2.extend_from_slice(&123_456i64.to_le_bytes());
    push_fstring_utf16(&mut v2, "测试玩家");
    v2.push(1u8); // role
    v2.extend_from_slice(&1u32.to_le_bytes()); // role_permissions = 1
    v2.push(2u8);
    v2.extend_from_slice(&2u32.to_le_bytes());
    v2.extend_from_slice(&[4u8, 7u8]);
    v2.extend_from_slice(&[0u8; 4]); // trailing

    let parsed_v2 = parse_guild_rawdata(&v2).unwrap();
    assert_eq!(parsed_v2.layout_tag, "modern_v2");
    assert_eq!(parsed_v2.guild_name, "无名公会");
    assert_eq!(parsed_v2.base_camp_level, 25);
    assert_eq!(parsed_v2.players.len(), 1);
    assert_eq!(parsed_v2.players[0].player_name, "测试玩家");
    assert_eq!(parsed_v2.players[0].role, Some(1));

    // 2) 构造旧版 Legacy v1 布局（自动回退）
    let mut v1 = Vec::new();
    v1.extend_from_slice(&gid);
    push_fstring_ascii(&mut v1, "LegacyGuild");
    v1.extend_from_slice(&0u32.to_le_bytes()); // handles
    v1.push(0); // org_type
    v1.extend_from_slice(&1u32.to_le_bytes());
    v1.extend_from_slice(&bc_id);
    v1.extend_from_slice(&9i32.to_le_bytes()); // base_camp_level
    v1.extend_from_slice(&0u32.to_le_bytes()); // mo_ids
    push_fstring_ascii(&mut v1, "老版本公会");
    // v1 tail
    v1.extend_from_slice(&admin);
    v1.extend_from_slice(&1u32.to_le_bytes());
    v1.extend_from_slice(&admin);
    v1.extend_from_slice(&999i64.to_le_bytes());
    push_fstring_ascii(&mut v1, "OldPlayer");

    let parsed_v1 = parse_guild_rawdata(&v1).unwrap();
    assert_eq!(parsed_v1.layout_tag, "legacy_v1");
    assert_eq!(parsed_v1.guild_name, "老版本公会");
    assert_eq!(parsed_v1.base_camp_level, 9);
    assert_eq!(parsed_v1.players[0].role, None);
}

#[test]
fn test_save_parameter_and_slots_decoding() {
    let mut sp = Vec::new();
    let mut s_char = Vec::new();
    push_fstring_ascii(&mut s_char, "BOSS_Anubis");
    push_prop_plain(&mut sp, "CharacterID", "NameProperty", &s_char);
    push_prop_enum(&mut sp, "Gender", "EPalGenderType", "EPalGenderType::Male");
    push_prop_byte(&mut sp, "Level", 80);
    push_prop_byte(&mut sp, "Rank", 5);
    push_prop_byte(&mut sp, "Talent_HP", 100);
    push_prop_byte(&mut sp, "Talent_Shot", 96);
    push_prop_byte(&mut sp, "Talent_Defense", 92);
    push_prop_bool(&mut sp, "IsRarePal", true);
    push_prop_bool(&mut sp, "bIsAwakening", true);
    push_prop_byte(&mut sp, "AwakeningTier", 3);
    push_prop_bool(&mut sp, "bIsMutated", true);
    let mut s_mut = Vec::new();
    push_fstring_ascii(&mut s_mut, "DragonBreath");
    push_prop_plain(&mut sp, "MutationTag", "NameProperty", &s_mut);
    push_prop_string_array(
        &mut sp,
        "EquipWaza",
        "EnumProperty",
        &["EPalWazaID::PowerShot", "EPalWazaID::DragonMeteor"],
    );
    push_prop_string_array(
        &mut sp,
        "PassiveSkillList",
        "NameProperty",
        &["Legend", "CraftSpeed_up3"],
    );
    let mut wb1 = Vec::new();
    push_prop_enum(
        &mut wb1,
        "WorkSuitability",
        "EPalWorkSuitability",
        "EPalWorkSuitability::Mining",
    );
    push_prop_plain(&mut wb1, "Rank", "IntProperty", &3i32.to_le_bytes());
    push_none(&mut wb1);
    let mut wb2 = Vec::new();
    push_prop_enum(
        &mut wb2,
        "WorkSuitability",
        "EPalWorkSuitability",
        "EPalWorkSuitability::Handcraft",
    );
    push_prop_plain(&mut wb2, "Rank", "IntProperty", &1i32.to_le_bytes());
    push_none(&mut wb2);
    push_prop_struct_array(
        &mut sp,
        "GotWorkSuitabilityAddRankList",
        "PalWorkSuitabilityInfo",
        &[wb1, wb2],
    );
    push_none(&mut sp);

    let parsed = parse_save_parameter_props(&sp).unwrap();
    assert_eq!(parsed.species_id, "Anubis");
    assert!(parsed.is_boss);
    assert!(parsed.is_lucky);
    assert_eq!(parsed.level, 80);
    assert_eq!(parsed.condensation_star, 4);
    assert_eq!(parsed.awakening_tier, 3);
    assert!(parsed.is_mutated);
    assert_eq!(parsed.mutation_tag.as_deref(), Some("DragonBreath"));
    assert_eq!(parsed.ivs.hp, 100);
    assert_eq!(parsed.ivs.shot, 96);
    assert_eq!(parsed.ivs.defense, 92);
    assert_eq!(
        parsed.equipped_active_skills,
        vec!["PowerShot", "DragonMeteor"]
    );
    assert_eq!(parsed.passive_ids, vec!["Legend", "CraftSpeed_up3"]);
    assert_eq!(parsed.work_suitability_bonus.get("Mining"), Some(&3));
    assert_eq!(parsed.work_suitability_bonus.get("Handcraft"), Some(&1));

    // 1.0/1.1 实机突变反推（MutationPal_* 被动词条）与 WorkSuitabilityOverflowGrantedRankList 溢满书测试
    let mut sp_mut = Vec::new();
    push_prop_byte(&mut sp_mut, "Level", 80);
    push_prop_bool(&mut sp_mut, "bIsAwakening", true);
    push_prop_string_array(
        &mut sp_mut,
        "PassiveSkillList",
        "NameProperty",
        &["Legend", "MutationPal_Immortal"],
    );
    let mut ov1 = Vec::new();
    push_prop_enum(
        &mut ov1,
        "WorkSuitability",
        "EPalWorkSuitability",
        "EPalWorkSuitability::Handcraft",
    );
    push_prop_plain(&mut ov1, "Rank", "IntProperty", &2i32.to_le_bytes());
    push_none(&mut ov1);
    push_prop_struct_array(
        &mut sp_mut,
        "WorkSuitabilityOverflowGrantedRankList",
        "PalWorkSuitabilityInfo",
        &[ov1],
    );
    push_none(&mut sp_mut);
    let parsed_mut = parse_save_parameter_props(&sp_mut).unwrap();
    assert_eq!(parsed_mut.awakening_tier, 1);
    assert!(parsed_mut.is_mutated);
    assert_eq!(parsed_mut.mutation_tag.as_deref(), Some("不死之身"));
    assert_eq!(parsed_mut.work_suitability_bonus.get("Handcraft"), Some(&2));

    // CharacterContainer slot: 0B 空槽 & 38B 新版非空槽
    assert!(parse_character_container_slot_rawdata(&[]).is_none());
    let mut slot38 = Vec::new();
    slot38.extend_from_slice(&guid_from_u32s(0, 0, 0, 1));
    slot38.extend_from_slice(&guid_from_u32s(0xDEAD, 0, 0, 2));
    slot38.extend_from_slice(&[0u8; 6]);
    let (puid, iid) = parse_character_container_slot_rawdata(&slot38).unwrap();
    assert_eq!(
        puid.as_deref(),
        Some("00000000000000000000000000000001")
    );
    assert_eq!(iid, "0000DEAD000000000000000000000002");

    // ItemContainer slot: 2026 RawData 格式
    let mut ic_raw = Vec::new();
    ic_raw.extend_from_slice(&0i32.to_le_bytes()); // slot_index
    ic_raw.extend_from_slice(&1i32.to_le_bytes()); // count
    push_fstring_ascii(&mut ic_raw, "Blueprint_AssaultRifle_5");
    ic_raw.extend_from_slice(&[0u8; 32]);
    assert_eq!(
        parse_item_slot_static_id(None, Some(&ic_raw)).as_deref(),
        Some("Blueprint_AssaultRifle_5")
    );
}

#[test]
fn test_synthetic_four_file_three_table_join_and_foliage_skip() {
    let player_uid = guid_from_u32s(0, 0, 0, 1);
    let guild_id = guid_from_u32s(0x1000, 0, 0, 1);
    let base_id = guid_from_u32s(0x2000, 0, 0, 1);
    let party_cid = guid_from_u32s(0x3000, 0, 0, 1);
    let palbox_cid = guid_from_u32s(0x3000, 0, 0, 2);
    let worker_cid = guid_from_u32s(0x3000, 0, 0, 3);
    let bag_ic_id = guid_from_u32s(0x4000, 0, 0, 1);
    let chest_ic_id = guid_from_u32s(0x4000, 0, 0, 2);
    let guild_ic_id = guid_from_u32s(0x4000, 0, 0, 3);

    let pal_party_id = guid_from_u32s(0x5000, 0, 0, 1);
    let pal_box_id = guid_from_u32s(0x5000, 0, 0, 2);
    let pal_base_id = guid_from_u32s(0x5000, 0, 0, 3);
    let player_char_id = guid_from_u32s(0x5000, 0, 0, 9);

    // 1. 构造 Level.sav（含伪造的 256KB 不可解析 FoliageGridSaveDataMap，验证线性游标 O(1) 跳过）
    let mut wsd = Vec::new();

    // 伪造超大不可解析 FoliageGridSaveDataMap：如果解析器试图反序列化它会立刻报错！
    let fake_foliage_junk = vec![0xFFu8; 256 * 1024];
    push_prop_map(
        &mut wsd,
        "FoliageGridSaveDataMap",
        "StructProperty",
        "StructProperty",
        999_999,
        &fake_foliage_junk,
    );

    // CharacterSaveParameterMap (1 player + 3 pals)
    let mut chars_body = Vec::new();
    let add_char = |buf: &mut Vec<u8>,
                    puid: [u8; 16],
                    iid: [u8; 16],
                    is_player: bool,
                    species: &str,
                    nick: &str,
                    lv: u8| {
        // Key struct
        push_prop_struct(buf, "PlayerUId", "Guid", &puid);
        push_prop_struct(buf, "InstanceId", "Guid", &iid);
        push_none(buf);
        // Value struct -> RawData
        let mut sp = Vec::new();
        if is_player {
            push_prop_bool(&mut sp, "IsPlayer", true);
        } else {
            let mut s = Vec::new();
            push_fstring_ascii(&mut s, species);
            push_prop_plain(&mut sp, "CharacterID", "NameProperty", &s);
            push_prop_enum(&mut sp, "Gender", "EPalGenderType", "EPalGenderType::Female");
        }
        if !nick.is_empty() {
            let mut s = Vec::new();
            push_fstring_ascii(&mut s, nick);
            push_prop_plain(&mut sp, "NickName", "StrProperty", &s);
        }
        push_prop_byte(&mut sp, "Level", lv);
        push_none(&mut sp);

        let mut raw = Vec::new();
        push_prop_struct(&mut raw, "SaveParameter", "PalIndividualCharacterSaveParameter", &sp);
        push_none(&mut raw);
        raw.extend_from_slice(&0u32.to_le_bytes()); // unknown
        raw.extend_from_slice(&guild_id); // group_id
        raw.extend_from_slice(&0u32.to_le_bytes()); // trailing

        push_prop_byte_array(buf, "RawData", &raw);
        push_none(buf);
    };
    add_char(&mut chars_body, player_uid, player_char_id, true, "", "Tester", 75);
    add_char(&mut chars_body, player_uid, pal_party_id, false, "JetDragon", "Mount", 75);
    add_char(&mut chars_body, player_uid, pal_box_id, false, "Anubis", "", 60);
    add_char(&mut chars_body, player_uid, pal_base_id, false, "Kitsunebi", "Worker", 50);
    push_prop_map(
        &mut wsd,
        "CharacterSaveParameterMap",
        "StructProperty",
        "StructProperty",
        4,
        &chars_body,
    );

    // CharacterContainerSaveData (party slot 0, palbox slot 35 -> page 2 slot 6, worker slot 0)
    let mut cc_body = Vec::new();
    let add_cc = |buf: &mut Vec<u8>, cid: [u8; 16], total_slots: usize, occupied: &[(usize, [u8; 16])]| {
        push_prop_struct(buf, "ID", "Guid", &cid);
        push_none(buf);
        let mut slots = Vec::new();
        for idx in 0..total_slots {
            let mut slot_el = Vec::new();
            if let Some((_, iid)) = occupied.iter().find(|(s, _)| *s == idx) {
                let mut raw = Vec::new();
                raw.extend_from_slice(&player_uid);
                raw.extend_from_slice(iid);
                raw.extend_from_slice(&[0u8; 6]);
                push_prop_byte_array(&mut slot_el, "RawData", &raw);
            } else {
                push_prop_byte_array(&mut slot_el, "RawData", &[]);
            }
            push_none(&mut slot_el);
            slots.push(slot_el);
        }
        push_prop_struct_array(buf, "Slots", "PalCharacterSlotSaveData", &slots);
        push_none(buf);
    };
    add_cc(&mut cc_body, party_cid, 5, &[(0, pal_party_id)]);
    add_cc(&mut cc_body, palbox_cid, 60, &[(35, pal_box_id)]);
    add_cc(&mut cc_body, worker_cid, 15, &[(0, pal_base_id)]);
    push_prop_map(
        &mut wsd,
        "CharacterContainerSaveData",
        "StructProperty",
        "StructProperty",
        3,
        &cc_body,
    );

    // BaseCampSaveData (1 base camp linked to worker_cid & guild_id)
    let mut bc_body = Vec::new();
    bc_body.extend_from_slice(&base_id);
    let mut wd_raw = Vec::new();
    wd_raw.extend_from_slice(&base_id);
    push_ftransform(&mut wd_raw, 0.0, 0.0, 0.0);
    wd_raw.extend_from_slice(&[0u8, 0u8]);
    wd_raw.extend_from_slice(&worker_cid);
    wd_raw.extend_from_slice(&[0u8; 4]);
    let mut wd_struct = Vec::new();
    push_prop_byte_array(&mut wd_struct, "RawData", &wd_raw);
    push_none(&mut wd_struct);
    push_prop_struct(&mut bc_body, "WorkerDirector", "PalBaseCampSaveData_WorkerDirector", &wd_struct);

    let mut bc_raw = Vec::new();
    bc_raw.extend_from_slice(&base_id);
    push_fstring_ascii(&mut bc_raw, "MainBase");
    bc_raw.push(1);
    push_ftransform(&mut bc_raw, -134_358.0, -59_190.0, 1000.0);
    bc_raw.extend_from_slice(&3500.0f32.to_le_bytes());
    bc_raw.extend_from_slice(&guild_id);
    push_ftransform(&mut bc_raw, 0.0, 0.0, 0.0);
    bc_raw.extend_from_slice(&[0u8; 16]);
    push_prop_byte_array(&mut bc_body, "RawData", &bc_raw);
    push_none(&mut bc_body);
    push_prop_map(
        &mut wsd,
        "BaseCampSaveData",
        "StructProperty",
        "StructProperty",
        1,
        &bc_body,
    );

    // GroupSaveDataMap (1 guild)
    let mut grp_body = Vec::new();
    grp_body.extend_from_slice(&guild_id);
    push_prop_enum(&mut grp_body, "GroupType", "EPalGroupType", "EPalGroupType::Guild");
    let mut graw = Vec::new();
    graw.extend_from_slice(&guild_id);
    push_fstring_ascii(&mut graw, "TestGuild");
    graw.extend_from_slice(&0u32.to_le_bytes());
    graw.push(0);
    graw.extend_from_slice(&1u32.to_le_bytes());
    graw.extend_from_slice(&base_id);
    graw.extend_from_slice(&20i32.to_le_bytes());
    graw.extend_from_slice(&0u32.to_le_bytes());
    push_fstring_ascii(&mut graw, "AlphaGuild");
    graw.extend_from_slice(&player_uid);
    graw.extend_from_slice(&1u32.to_le_bytes());
    graw.extend_from_slice(&player_uid);
    graw.extend_from_slice(&1000i64.to_le_bytes());
    push_fstring_ascii(&mut graw, "Tester");
    push_prop_byte_array(&mut grp_body, "RawData", &graw);
    push_none(&mut grp_body);
    push_prop_map(
        &mut wsd,
        "GroupSaveDataMap",
        "StructProperty",
        "StructProperty",
        1,
        &grp_body,
    );

    // GuildExtraSaveDataMap (Guild Chest -> guild_ic_id)
    let mut gex_body = Vec::new();
    gex_body.extend_from_slice(&guild_id);
    let mut gis_raw = Vec::new();
    gis_raw.extend_from_slice(&guild_ic_id);
    gis_raw.extend_from_slice(&[0u8; 4]);
    let mut gis_struct = Vec::new();
    push_prop_byte_array(&mut gis_struct, "RawData", &gis_raw);
    push_none(&mut gis_struct);
    push_prop_struct(&mut gex_body, "GuildItemStorage", "PalGuildItemStorageSaveData", &gis_struct);
    push_none(&mut gex_body);
    push_prop_map(
        &mut wsd,
        "GuildExtraSaveDataMap",
        "StructProperty",
        "StructProperty",
        1,
        &gex_body,
    );

    // MapObjectSaveData (1 ItemChest in base_id linked to chest_ic_id + 1 MedicalPalBed_03 + 1 Spa2 + 1 PalFoodBox)
    let make_mo = |oid: &str, inst: [u8; 16], ic_opt: Option<[u8; 16]>| -> Vec<u8> {
        let mut el = Vec::new();
        let mut s = Vec::new();
        push_fstring_ascii(&mut s, oid);
        push_prop_plain(&mut el, "MapObjectId", "NameProperty", &s);
        let mut mraw = Vec::new();
        mraw.extend_from_slice(&inst);
        mraw.extend_from_slice(&[0u8; 16]);
        mraw.extend_from_slice(&base_id);
        mraw.extend_from_slice(&guild_id);
        mraw.extend_from_slice(&1000i32.to_le_bytes());
        mraw.extend_from_slice(&1000i32.to_le_bytes());
        push_ftransform(&mut mraw, -134_358.0, -59_190.0, 1000.0);
        let mut model = Vec::new();
        push_prop_byte_array(&mut model, "RawData", &mraw);
        let mut bp = Vec::new();
        push_prop_byte_array(&mut bp, "RawData", &[1u8; 17]);
        push_none(&mut bp);
        push_prop_struct(&mut model, "BuildProcess", "PalMapObjectBuildProcessSaveData", &bp);
        push_none(&mut model);
        push_prop_struct(&mut el, "Model", "PalMapObjectModelSaveData", &model);

        if let Some(ic) = ic_opt {
            let mut mm_body = Vec::new();
            push_fstring_ascii(&mut mm_body, "EPalMapObjectConcreteModelModuleType::ItemContainer");
            let mut m_ic_raw = Vec::new();
            m_ic_raw.extend_from_slice(&ic);
            m_ic_raw.extend_from_slice(&[0u8; 14]);
            push_prop_byte_array(&mut mm_body, "RawData", &m_ic_raw);
            push_none(&mut mm_body);
            let mut cm = Vec::new();
            push_prop_map(&mut cm, "ModuleMap", "EnumProperty", "StructProperty", 1, &mm_body);
            push_none(&mut cm);
            push_prop_struct(&mut el, "ConcreteModel", "PalMapObjectConcreteModelSaveData", &cm);
        }
        push_none(&mut el);
        el
    };
    let mos = vec![
        make_mo("ItemChest", guid_from_u32s(0x6000, 0, 0, 1), Some(chest_ic_id)),
        make_mo("MedicalPalBed_03", guid_from_u32s(0x6000, 0, 0, 2), None),
        make_mo("Spa2", guid_from_u32s(0x6000, 0, 0, 3), None),
        make_mo("PalFoodBox", guid_from_u32s(0x6000, 0, 0, 4), None),
    ];
    push_prop_struct_array(&mut wsd, "MapObjectSaveData", "PalMapObjectSaveData", &mos);

    // ItemContainerSaveData (personal bag BP + base chest BP + guild chest BP)
    let mut ic_body = Vec::new();
    let add_ic = |buf: &mut Vec<u8>, cid: [u8; 16], item_id: &str| {
        push_prop_struct(buf, "ID", "Guid", &cid);
        push_none(buf);
        let mut sraw = Vec::new();
        sraw.extend_from_slice(&0i32.to_le_bytes());
        sraw.extend_from_slice(&1i32.to_le_bytes());
        push_fstring_ascii(&mut sraw, item_id);
        sraw.extend_from_slice(&[0u8; 32]);
        let mut slot = Vec::new();
        push_prop_byte_array(&mut slot, "RawData", &sraw);
        push_none(&mut slot);
        push_prop_struct_array(buf, "Slots", "PalItemSlotSaveData", &[slot]);
        push_none(buf);
    };
    add_ic(&mut ic_body, bag_ic_id, "Blueprint_BagWeapon_5");
    add_ic(&mut ic_body, chest_ic_id, "Blueprint_BaseChestArmor_5");
    add_ic(&mut ic_body, guild_ic_id, "Blueprint_GuildChestHelm_5");
    push_prop_map(
        &mut wsd,
        "ItemContainerSaveData",
        "StructProperty",
        "StructProperty",
        3,
        &ic_body,
    );

    push_none(&mut wsd);

    let mut level_gvas = Vec::new();
    push_gvas_header(&mut level_gvas, "/Script/Pal.PalWorldSaveGame");
    push_prop_struct(&mut level_gvas, "worldSaveData", "PalWorldSaveData", &wsd);
    push_none(&mut level_gvas);
    level_gvas.extend_from_slice(&0u32.to_le_bytes());
    let level_sav = wrap_plz(&level_gvas, false);

    // 2. 构造 Player.sav
    let mut psd = Vec::new();
    push_prop_struct(&mut psd, "PlayerUId", "Guid", &player_uid);
    let mut otomo_s = Vec::new();
    push_prop_struct(&mut otomo_s, "ID", "Guid", &party_cid);
    push_none(&mut otomo_s);
    push_prop_struct(&mut psd, "OtomoCharacterContainerId", "PalContainerId", &otomo_s);
    let mut box_s = Vec::new();
    push_prop_struct(&mut box_s, "ID", "Guid", &palbox_cid);
    push_none(&mut box_s);
    push_prop_struct(&mut psd, "PalStorageContainerId", "PalContainerId", &box_s);
    let mut inv_s = Vec::new();
    let mut bag_s = Vec::new();
    push_prop_struct(&mut bag_s, "ID", "Guid", &bag_ic_id);
    push_none(&mut bag_s);
    push_prop_struct(&mut inv_s, "CommonContainerId", "PalContainerId", &bag_s);
    push_none(&mut inv_s);
    push_prop_struct(&mut psd, "InventoryInfo", "PalPlayerDataInventoryInfo", &inv_s);
    push_prop_plain(&mut psd, "TechnologyPoint", "IntProperty", &12i32.to_le_bytes());

    let mut rd = Vec::new();
    let mut tb_body = Vec::new();
    push_fstring_ascii(&mut tb_body, "BOSS_BATTLE_NAME_GrassBoss");
    tb_body.push(1);
    push_prop_map(&mut rd, "TowerBossDefeatFlag", "NameProperty", "BoolProperty", 1, &tb_body);

    // 1.0/1.1 分类型雕像收集表 RelicObtainForInstanceFlagByType + RelicPossessNumMap 合并去重
    let mut relic_legacy = Vec::new();
    push_fstring_ascii(&mut relic_legacy, "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
    relic_legacy.push(1);
    push_prop_map(
        &mut rd,
        "RelicObtainForInstanceFlag",
        "NameProperty",
        "BoolProperty",
        1,
        &relic_legacy,
    );

    let mut relic_entry_cap = Vec::new();
    push_prop_enum(
        &mut relic_entry_cap,
        "Type",
        "EPalRelicType",
        "EPalRelicType::CapturePower",
    );
    let mut flags_cap = Vec::new();
    push_fstring_ascii(&mut flags_cap, "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
    flags_cap.push(1);
    push_fstring_ascii(&mut flags_cap, "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB");
    flags_cap.push(1);
    push_prop_map(
        &mut relic_entry_cap,
        "Flags",
        "NameProperty",
        "BoolProperty",
        2,
        &flags_cap,
    );
    push_none(&mut relic_entry_cap);

    let mut relic_entry_spd = Vec::new();
    push_prop_enum(
        &mut relic_entry_spd,
        "Type",
        "EPalRelicType",
        "EPalRelicType::MoveSpeed",
    );
    let mut flags_spd = Vec::new();
    push_fstring_ascii(&mut flags_spd, "cccccccccccccccccccccccccccccccc");
    flags_spd.push(1);
    push_prop_map(
        &mut relic_entry_spd,
        "Flags",
        "NameProperty",
        "BoolProperty",
        1,
        &flags_spd,
    );
    push_none(&mut relic_entry_spd);

    push_prop_struct_array(
        &mut rd,
        "RelicObtainForInstanceFlagByType",
        "PalRelicObtainFlagSaveEntry",
        &[relic_entry_cap, relic_entry_spd],
    );

    let mut relic_num_map = Vec::new();
    push_fstring_ascii(&mut relic_num_map, "EPalRelicType::CapturePower");
    relic_num_map.extend_from_slice(&15i32.to_le_bytes());
    push_fstring_ascii(&mut relic_num_map, "EPalRelicType::MoveSpeed");
    relic_num_map.extend_from_slice(&9i32.to_le_bytes());
    push_prop_map(
        &mut rd,
        "RelicPossessNumMap",
        "EnumProperty",
        "IntProperty",
        2,
        &relic_num_map,
    );

    push_none(&mut rd);
    push_prop_struct(&mut psd, "RecordData", "PalLoggedinPlayerSaveDataRecordData", &rd);
    push_none(&mut psd);

    let mut player_gvas = Vec::new();
    push_gvas_header(&mut player_gvas, "/Script/Pal.PalWorldPlayerSaveGame");
    push_prop_struct(&mut player_gvas, "SaveData", "PalWorldPlayerSaveData", &psd);
    push_none(&mut player_gvas);
    player_gvas.extend_from_slice(&0u32.to_le_bytes());
    let player_sav = wrap_plz(&player_gvas, false);

    // 3. 测试完整多文件联查
    let res = parse_save_bundle(&SaveBundleInput {
        level_sav: Some(&level_sav),
        player_savs: vec![PlayerSavInput {
            file_name: "00000000000000000000000000000001.sav",
            bytes: &player_sav,
        }],
        ..Default::default()
    })
    .unwrap();

    assert_eq!(res.schema_version, SAVE_SCHEMA_VERSION);
    assert!(res.world_meta.loaded_parts.has_level_sav);
    assert!(res.world_meta.loaded_parts.has_player_sav);
    assert!(!res.world_meta.loaded_parts.has_global_pal_storage);
    assert!(!res.world_meta.loaded_parts.has_world_option_sav);

    assert_eq!(res.guilds.len(), 1);
    assert_eq!(res.guilds[0].guild_name, "AlphaGuild");
    assert_eq!(res.players.len(), 1);
    assert_eq!(res.players[0].owned_schematic_item_ids, vec!["Blueprint_BagWeapon_5"]);
    assert_eq!(res.players[0].relic_possess_num, 15);
    assert_eq!(
        res.players[0].obtained_relic_guids,
        vec![
            "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
            "BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB",
            "CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC",
        ]
    );
    assert_eq!(
        res.players[0]
            .quest_progress
            .get("Sub_TowerBossAwaken_GrassBoss")
            .unwrap()
            .status,
        "in_progress"
    );

    assert_eq!(res.base_camps.len(), 1);
    let bc = &res.base_camps[0];
    assert_eq!(bc.level, 20);
    assert_eq!(bc.pal_bed_count, 1);
    assert_eq!(bc.hot_spring_count, 1);
    assert_eq!(bc.food_box_count, 1);
    assert_eq!(bc.worker_pal_ids, vec![format_ue_guid_upper(&pal_base_id)]);
    assert_eq!(
        bc.stored_schematic_item_ids,
        vec!["Blueprint_BaseChestArmor_5", "Blueprint_GuildChestHelm_5"]
    );

    assert_eq!(res.pals.len(), 3);
    let p_party = res.pals.iter().find(|p| p.species_id == "JetDragon").unwrap();
    assert_eq!(p_party.location.kind, "party");
    let p_box = res.pals.iter().find(|p| p.species_id == "Anubis").unwrap();
    assert_eq!(p_box.location.kind, "palbox");
    assert_eq!(p_box.location.box_page, Some(2));
    assert_eq!(p_box.location.box_slot, Some(6));
    let p_base = res.pals.iter().find(|p| p.species_id == "Kitsunebi").unwrap();
    assert_eq!(p_base.location.kind, "base");
    assert_eq!(p_base.location.base_camp_id.as_deref(), Some(bc.base_camp_id.as_str()));
    assert_eq!(res.health.orphan_pal_count, 0);

    // 4. 测试仅拖入 Level.sav（缺少 Players/*.sav 时如实发出警告，不静音显示 0）
    let partial = parse_level_sav_only(&level_sav).unwrap();
    assert!(partial.world_meta.loaded_parts.has_level_sav);
    assert!(!partial.world_meta.loaded_parts.has_player_sav);
    assert!(partial.warnings.iter().any(|w| w.code == "MISSING_PLAYER_SAV"));

    // 5. 验证序列化 JSON 符合 camelCase 契约
    let json = serde_json::to_value(&res).unwrap();
    assert_eq!(json["schemaVersion"], 2);
    assert!(json["worldMeta"]["loadedParts"]["hasLevelSav"].as_bool().unwrap());
    assert!(json["baseCamps"][0]["storedSchematicItemIds"].is_array());
}

/// 本地真实存档集成验收测试（仅当设置环境变量 PALPAGOS_SAMPLES_DIR 时运行，CI 零 .sav 依赖自动跳过）。
#[test]
fn test_real_samples_if_env_provided() {
    let Ok(dir) = std::env::var("PALPAGOS_SAMPLES_DIR") else {
        return;
    };
    let root = Path::new(&dir);

    // A. 老版 PlZ 4 件套
    let leg = root.join("sav_plz_legacy");
    if leg.is_dir() {
        let level = std::fs::read(leg.join("Level.sav")).unwrap();
        let meta = std::fs::read(leg.join("LevelMeta.sav")).unwrap();
        let opt = std::fs::read(leg.join("WorldOption.sav")).unwrap();
        let player = std::fs::read(leg.join("Players/00000000000000000000000000000001.sav")).unwrap();
        let out = parse_save_bundle(&SaveBundleInput {
            level_sav: Some(&level),
            level_meta_sav: Some(&meta),
            world_option_sav: Some(&opt),
            player_savs: vec![PlayerSavInput {
                file_name: "00000000000000000000000000000001.sav",
                bytes: &player,
            }],
            global_pal_storage_sav: None,
        })
        .unwrap();
        assert_eq!(out.world_meta.compression, "PlZ_0x32");
        assert!(out.world_meta.loaded_parts.has_level_sav);
        assert!(out.world_meta.loaded_parts.has_player_sav);
        assert!(!out.world_meta.loaded_parts.has_global_pal_storage);
        assert!(out.world_meta.loaded_parts.has_world_option_sav);
        assert_eq!(out.guilds.len(), 1);
        assert_eq!(out.base_camps.len(), 1);
        assert_eq!(out.pals.len(), 63);
        assert_eq!(out.health.orphan_pal_count, 0);
        assert!(out.warnings.is_empty());
    }

    // B. 2026 新版 PlM1 (Oodle Kraken) 5 件套
    let s26 = root.join("sav_plm1_2026");
    if s26.is_dir() {
        let level = std::fs::read(s26.join("Level.sav")).unwrap();
        let meta = std::fs::read(s26.join("LevelMeta.sav")).unwrap();
        let opt = std::fs::read(s26.join("WorldOption.sav")).unwrap();
        let gps = std::fs::read(s26.join("GlobalPalStorage.sav")).unwrap();
        let player = std::fs::read(s26.join("Players/00000000000000000000000000000001.sav")).unwrap();
        let out = parse_save_bundle(&SaveBundleInput {
            level_sav: Some(&level),
            level_meta_sav: Some(&meta),
            world_option_sav: Some(&opt),
            player_savs: vec![PlayerSavInput {
                file_name: "00000000000000000000000000000001.sav",
                bytes: &player,
            }],
            global_pal_storage_sav: Some(&gps),
        })
        .unwrap();
        assert_eq!(out.world_meta.compression, "PlM1_Oodle");
        assert!(out.world_meta.loaded_parts.has_level_sav);
        assert!(out.world_meta.loaded_parts.has_player_sav);
        assert!(out.world_meta.loaded_parts.has_global_pal_storage);
        assert!(out.world_meta.loaded_parts.has_world_option_sav);
        assert_eq!(out.guilds.len(), 1);
        assert_eq!(out.guilds[0].guild_name, "无名公会");
        assert_eq!(out.base_camps.len(), 3);
        assert_eq!(out.pals.len(), 326);
        assert_eq!(
            out.pals
                .iter()
                .filter(|p| p.location.kind == "global_storage")
                .count(),
            7
        );
        assert_eq!(out.health.orphan_pal_count, 0);
        assert!(out.warnings.is_empty());
        assert_eq!(out.players[0].quest_progress.len(), 6);
        assert!(
            out.players[0].obtained_relic_guids.len() >= 95,
            "2026 实档雕像收集数应 >= 95，实际={}",
            out.players[0].obtained_relic_guids.len()
        );
        let book_pals: Vec<_> = out
            .pals
            .iter()
            .filter(|p| p.work_suitability_bonus.is_some())
            .collect();
        assert!(
            book_pals.len() >= 4,
            "2026 实档含工作效率书加成的帕鲁（Level+GlobalPalStorage）应 >= 4，实际={}",
            book_pals.len()
        );
    }
}

#[test]
fn mod_save_and_dedicated_server_dps_file_are_safely_handled() {
    // 1. Mod 帕鲁/词条/超 80 级参数容错
    let mut sp_mod = Vec::new();
    let mut s_char = Vec::new();
    push_fstring_ascii(&mut s_char, "Mod_CyberDragon_X");
    push_prop_plain(&mut sp_mod, "CharacterID", "NameProperty", &s_char);
    push_prop_byte(&mut sp_mod, "Level", 120);
    push_prop_string_array(
        &mut sp_mod,
        "PassiveSkillList",
        "NameProperty",
        &["Legend", "Mod_HyperWork", "Mod_CustomCrit", "CraftSpeed_up3", "Mod_FifthSlot"],
    );
    push_none(&mut sp_mod);
    let parsed_mod = parse_save_parameter_props(&sp_mod).unwrap();
    assert_eq!(parsed_mod.species_id, "Mod_CyberDragon_X");
    assert_eq!(parsed_mod.level, 120);
    assert_eq!(parsed_mod.passive_ids.len(), 5);

    // 2. 专用服 Players/ 中的 *_dps.sav 次元帕鲁箱文件应静默跳过，不产生伪报错或空玩家
    let mut level_props = Vec::new();
    push_none(&mut level_props);
    let mut wsd = Vec::new();
    push_prop_bool(&mut wsd, "bSavedUsingMod", true);
    push_prop_struct(&mut wsd, "worldSaveData", "PalWorldSaveData", &level_props);
    push_none(&mut wsd);
    let mut gvas = Vec::new();
    push_gvas_header(&mut gvas, "/Script/Pal.PalWorldSaveGame");
    gvas.extend_from_slice(&wsd);
    gvas.extend_from_slice(&0u32.to_le_bytes());

    let out = parse_save_bundle(&SaveBundleInput {
        level_sav: Some(&gvas),
        player_savs: vec![PlayerSavInput {
            file_name: "11223344556677889900AABBCCDDEEFF_dps.sav",
            bytes: b"NOT_A_PLAYER_PROFILE_DPS_STUB",
        }],
        ..Default::default()
    })
    .unwrap();
    assert!(out.world_meta.saved_using_mod, "应透出 bSavedUsingMod=true 标记");
    assert!(
        !out.warnings.iter().any(|w| w.code == "PLAYER_SAV_PARSE_FAILED"),
        "应静默跳过 *_dps.sav 不报玩家解析失败警告: {:?}",
        out.warnings
    );
    assert!(out.players.is_empty());
}

#[test]
fn hot_spring_variants_spa3_and_ancient_spa_are_counted() {
    let base_id = guid_from_u32s(0x3100, 0, 0, 1);
    let guild_id = guid_from_u32s(0x3200, 0, 0, 1);
    let worker_cid = guid_from_u32s(0x3300, 0, 0, 1);

    let mut wsd = Vec::new();
    let mut bc_body = Vec::new();
    bc_body.extend_from_slice(&base_id);
    let mut wd_raw = Vec::new();
    wd_raw.extend_from_slice(&base_id);
    push_ftransform(&mut wd_raw, 0.0, 0.0, 0.0);
    wd_raw.extend_from_slice(&[0u8, 0u8]);
    wd_raw.extend_from_slice(&worker_cid);
    wd_raw.extend_from_slice(&[0u8; 4]);
    let mut wd_struct = Vec::new();
    push_prop_byte_array(&mut wd_struct, "RawData", &wd_raw);
    push_none(&mut wd_struct);
    push_prop_struct(&mut bc_body, "WorkerDirector", "PalBaseCampSaveData_WorkerDirector", &wd_struct);

    let mut bc_raw = Vec::new();
    bc_raw.extend_from_slice(&base_id);
    push_fstring_ascii(&mut bc_raw, "SpringBase");
    bc_raw.push(1);
    push_ftransform(&mut bc_raw, -134_358.0, -59_190.0, 1000.0);
    bc_raw.extend_from_slice(&3500.0f32.to_le_bytes());
    bc_raw.extend_from_slice(&guild_id);
    push_ftransform(&mut bc_raw, 0.0, 0.0, 0.0);
    bc_raw.extend_from_slice(&[0u8; 16]);
    push_prop_byte_array(&mut bc_body, "RawData", &bc_raw);
    push_none(&mut bc_body);
    push_prop_map(&mut wsd, "BaseCampSaveData", "StructProperty", "StructProperty", 1, &bc_body);

    let make_mo = |oid: &str, inst: [u8; 16]| -> Vec<u8> {
        let mut el = Vec::new();
        let mut s = Vec::new();
        push_fstring_ascii(&mut s, oid);
        push_prop_plain(&mut el, "MapObjectId", "NameProperty", &s);
        let mut mraw = Vec::new();
        mraw.extend_from_slice(&inst);
        mraw.extend_from_slice(&[0u8; 16]);
        mraw.extend_from_slice(&base_id);
        mraw.extend_from_slice(&guild_id);
        mraw.extend_from_slice(&1000i32.to_le_bytes());
        mraw.extend_from_slice(&1000i32.to_le_bytes());
        push_ftransform(&mut mraw, -134_358.0, -59_190.0, 1000.0);
        let mut model = Vec::new();
        push_prop_byte_array(&mut model, "RawData", &mraw);
        let mut bp = Vec::new();
        push_prop_byte_array(&mut bp, "RawData", &[1u8; 17]);
        push_none(&mut bp);
        push_prop_struct(&mut model, "BuildProcess", "PalMapObjectBuildProcessSaveData", &bp);
        push_none(&mut model);
        push_prop_struct(&mut el, "Model", "PalMapObjectModelSaveData", &model);
        push_none(&mut el);
        el
    };

    let mos = vec![
        make_mo("Spa", guid_from_u32s(0x7000, 0, 0, 1)),
        make_mo("Spa2", guid_from_u32s(0x7000, 0, 0, 2)),
        make_mo("Spa3", guid_from_u32s(0x7000, 0, 0, 3)),
        make_mo("Ancient_Spa", guid_from_u32s(0x7000, 0, 0, 4)),
        make_mo("PalBed_03", guid_from_u32s(0x7000, 0, 0, 5)),
    ];
    push_prop_struct_array(&mut wsd, "MapObjectSaveData", "PalMapObjectSaveData", &mos);
    push_none(&mut wsd);

    let mut gvas = Vec::new();
    push_gvas_header(&mut gvas, "/Script/Pal.PalWorldSaveGame");
    push_prop_struct(&mut gvas, "worldSaveData", "PalWorldSaveData", &wsd);
    push_none(&mut gvas);
    gvas.extend_from_slice(&0u32.to_le_bytes());

    let out = parse_save_bundle(&SaveBundleInput {
        level_sav: Some(&gvas),
        ..Default::default()
    })
    .unwrap();
    assert_eq!(out.base_camps.len(), 1);
    assert_eq!(out.base_camps[0].hot_spring_count, 4);
    assert_eq!(out.base_camps[0].pal_bed_count, 1);
}

#[test]
fn lab_research_and_inventory_counts_are_parsed_and_isolated() {
    // 1. 直接单测 parse_guild_lab_rawdata 二进制布局
    let mut lab_raw = Vec::new();
    lab_raw.extend_from_slice(&3u32.to_le_bytes());
    push_fstring_ascii(&mut lab_raw, "Mining1");
    lab_raw.extend_from_slice(&2000.0f32.to_le_bytes());
    push_fstring_ascii(&mut lab_raw, "Mining4");
    lab_raw.extend_from_slice(&15000.0f32.to_le_bytes());
    push_fstring_ascii(&mut lab_raw, "Mining1_5");
    lab_raw.extend_from_slice(&450.5f32.to_le_bytes());
    push_fstring_ascii(&mut lab_raw, "Mining1_5");
    lab_raw.extend_from_slice(&0u32.to_le_bytes());

    let (prog, cur) = parse_guild_lab_rawdata(&lab_raw).expect("lab rawdata 应解析成功");
    assert_eq!(prog.len(), 3);
    assert_eq!(prog.get("Mining1").copied(), Some(2000.0));
    assert_eq!(prog.get("Mining4").copied(), Some(15000.0));
    assert_eq!(prog.get("Mining1_5").copied(), Some(450.5));
    assert_eq!(cur.as_deref(), Some("Mining1_5"));

    // 2. 直接单测 parse_item_slot_entry（2026 RawData + 旧版 GVAS ItemId/StackCount 双布局）
    let mut modern_slot = Vec::new();
    modern_slot.extend_from_slice(&0u32.to_le_bytes()); // slot_index
    modern_slot.extend_from_slice(&42u32.to_le_bytes()); // stack_count
    push_fstring_ascii(&mut modern_slot, "Cake");
    modern_slot.extend_from_slice(&[0u8; 16]); // dynamic_item_id
    assert_eq!(
        parse_item_slot_entry(None, None, Some(&modern_slot)),
        Some(("Cake".to_string(), 42))
    );

    let mut legacy_item_id = Vec::new();
    let mut sid_val = Vec::new();
    push_fstring_ascii(&mut sid_val, "CrudeOil");
    push_prop_plain(&mut legacy_item_id, "StaticId", "NameProperty", &sid_val);
    push_none(&mut legacy_item_id);
    assert_eq!(
        parse_item_slot_entry(Some(&legacy_item_id), Some(180), None),
        Some(("CrudeOil".to_string(), 180))
    );

    // 3. 合成完整 Level.sav + Player.sav：验证公会研究所、公会箱、据点箱、玩家背包各自归属，且野外未开宝箱不混入库存
    let guild_id = guid_from_u32s(0x8100, 0, 0, 1);
    let player_uid = guid_from_u32s(0x0000, 0, 0, 1);
    let base_id = guid_from_u32s(0x8200, 0, 0, 1);
    let base_cid = guid_from_u32s(0x8300, 0, 0, 1);
    let guild_chest_cid = guid_from_u32s(0x8300, 0, 0, 2);
    let player_bag_cid = guid_from_u32s(0x8300, 0, 0, 3);
    let wild_chest_cid = guid_from_u32s(0x8300, 0, 0, 9);

    let mut wsd = Vec::new();

    // GroupSaveDataMap (v1 guild layout)
    let mut g_raw = Vec::new();
    g_raw.extend_from_slice(&guild_id);
    push_fstring_ascii(&mut g_raw, "TestGuild");
    g_raw.extend_from_slice(&0u32.to_le_bytes()); // handle_count
    g_raw.push(0); // org_type
    g_raw.extend_from_slice(&1u32.to_le_bytes()); // base_camp_ids len
    g_raw.extend_from_slice(&base_id);
    g_raw.extend_from_slice(&10i32.to_le_bytes()); // base_camp_level
    g_raw.extend_from_slice(&0u32.to_le_bytes()); // map_object_ids len
    push_fstring_ascii(&mut g_raw, "TestGuild");
    g_raw.extend_from_slice(&player_uid); // admin
    g_raw.extend_from_slice(&1u32.to_le_bytes()); // player_cnt
    g_raw.extend_from_slice(&player_uid);
    g_raw.extend_from_slice(&0i64.to_le_bytes());
    push_fstring_ascii(&mut g_raw, "Tester");
    let mut grp_entry = Vec::new();
    grp_entry.extend_from_slice(&guild_id);
    push_prop_enum(&mut grp_entry, "GroupType", "EPalGroupType", "EPalGroupType::Guild");
    push_prop_byte_array(&mut grp_entry, "RawData", &g_raw);
    push_none(&mut grp_entry);
    push_prop_map(&mut wsd, "GroupSaveDataMap", "StructProperty", "StructProperty", 1, &grp_entry);

    // GuildExtraSaveDataMap (GuildItemStorage + Lab)
    let mut ge_entry = Vec::new();
    ge_entry.extend_from_slice(&guild_id);
    let mut gis_struct = Vec::new();
    let mut gis_raw = Vec::new();
    gis_raw.extend_from_slice(&guild_chest_cid);
    gis_raw.extend_from_slice(&0u32.to_le_bytes());
    push_prop_byte_array(&mut gis_struct, "RawData", &gis_raw);
    push_none(&mut gis_struct);
    push_prop_struct(&mut ge_entry, "GuildItemStorage", "PalGuildItemStorage", &gis_struct);
    let mut lab_struct = Vec::new();
    push_prop_byte_array(&mut lab_struct, "RawData", &lab_raw);
    push_none(&mut lab_struct);
    push_prop_struct(&mut ge_entry, "Lab", "PalGuildLab", &lab_struct);
    push_none(&mut ge_entry);
    push_prop_map(&mut wsd, "GuildExtraSaveDataMap", "StructProperty", "StructProperty", 1, &ge_entry);

    // BaseCampSaveData
    let mut bc_body = Vec::new();
    bc_body.extend_from_slice(&base_id);
    let mut bc_raw = Vec::new();
    bc_raw.extend_from_slice(&base_id);
    push_fstring_ascii(&mut bc_raw, "MainBase");
    bc_raw.push(1);
    push_ftransform(&mut bc_raw, 0.0, 0.0, 0.0);
    bc_raw.extend_from_slice(&3500.0f32.to_le_bytes());
    bc_raw.extend_from_slice(&guild_id);
    push_ftransform(&mut bc_raw, 0.0, 0.0, 0.0);
    bc_raw.extend_from_slice(&[0u8; 16]);
    push_prop_byte_array(&mut bc_body, "RawData", &bc_raw);
    push_none(&mut bc_body);
    push_prop_map(&mut wsd, "BaseCampSaveData", "StructProperty", "StructProperty", 1, &bc_body);

    // MapObjectSaveData: 1 chest attached to base_id with base_cid
    let mut chest_mo = Vec::new();
    let mut oid_s = Vec::new();
    push_fstring_ascii(&mut oid_s, "ItemChest_04");
    push_prop_plain(&mut chest_mo, "MapObjectId", "NameProperty", &oid_s);
    let mut mraw = Vec::new();
    mraw.extend_from_slice(&guid_from_u32s(0x8400, 0, 0, 1));
    mraw.extend_from_slice(&[0u8; 16]);
    mraw.extend_from_slice(&base_id);
    mraw.extend_from_slice(&guild_id);
    mraw.extend_from_slice(&1000i32.to_le_bytes());
    mraw.extend_from_slice(&1000i32.to_le_bytes());
    push_ftransform(&mut mraw, 0.0, 0.0, 0.0);
    let mut model = Vec::new();
    push_prop_byte_array(&mut model, "RawData", &mraw);
    push_none(&mut model);
    push_prop_struct(&mut chest_mo, "Model", "PalMapObjectModelSaveData", &model);
    let mut cm = Vec::new();
    let mut mod_entry = Vec::new();
    push_fstring_ascii(&mut mod_entry, "EPalMapObjectConcreteModelModuleType::ItemContainer");
    let mut ic_mraw = Vec::new();
    ic_mraw.extend_from_slice(&base_cid);
    ic_mraw.extend_from_slice(&[0u8; 17]);
    push_prop_byte_array(&mut mod_entry, "RawData", &ic_mraw);
    push_none(&mut mod_entry);
    push_prop_map(&mut cm, "ModuleMap", "EnumProperty", "StructProperty", 1, &mod_entry);
    push_none(&mut cm);
    push_prop_struct(&mut chest_mo, "ConcreteModel", "PalMapObjectConcreteModelSaveData", &cm);
    push_none(&mut chest_mo);
    push_prop_struct_array(&mut wsd, "MapObjectSaveData", "PalMapObjectSaveData", &[chest_mo]);

    // ItemContainerSaveData: base chest, guild chest, player bag, and an unowned wild treasure chest
    let make_ic_entry = |cid: [u8; 16], items: &[(&str, u32)]| -> Vec<u8> {
        let mut entry = Vec::new();
        push_prop_struct(&mut entry, "ID", "Guid", &cid);
        push_none(&mut entry);
        let mut slots = Vec::new();
        for (idx, (sid, qty)) in items.iter().enumerate() {
            let mut sraw = Vec::new();
            sraw.extend_from_slice(&(idx as u32).to_le_bytes());
            sraw.extend_from_slice(&qty.to_le_bytes());
            push_fstring_ascii(&mut sraw, sid);
            sraw.extend_from_slice(&[0u8; 16]);
            let mut sl = Vec::new();
            push_prop_byte_array(&mut sl, "RawData", &sraw);
            push_none(&mut sl);
            slots.push(sl);
        }
        push_prop_struct_array(&mut entry, "Slots", "PalItemSlotSaveData", &slots);
        push_none(&mut entry);
        entry
    };
    let mut ic_map_body = Vec::new();
    ic_map_body.extend_from_slice(&make_ic_entry(base_cid, &[("Cake", 15), ("Salad", 200)]));
    ic_map_body.extend_from_slice(&make_ic_entry(guild_chest_cid, &[("CrudeOil", 500), ("bone", 88)]));
    ic_map_body.extend_from_slice(&make_ic_entry(player_bag_cid, &[("Money", 12345), ("DogCoin", 50)]));
    ic_map_body.extend_from_slice(&make_ic_entry(wild_chest_cid, &[("DogCoin", 9999), ("Money", 888888)]));
    push_prop_map(&mut wsd, "ItemContainerSaveData", "StructProperty", "StructProperty", 4, &ic_map_body);
    push_none(&mut wsd);

    let mut level_gvas = Vec::new();
    push_gvas_header(&mut level_gvas, "/Script/Pal.PalWorldSaveGame");
    push_prop_struct(&mut level_gvas, "worldSaveData", "PalWorldSaveData", &wsd);
    push_none(&mut level_gvas);
    level_gvas.extend_from_slice(&0u32.to_le_bytes());

    // Player.sav referencing player_bag_cid
    let mut psd = Vec::new();
    push_prop_struct(&mut psd, "PlayerUId", "Guid", &player_uid);
    let mut inv_info = Vec::new();
    let mut cid_struct = Vec::new();
    push_prop_struct(&mut cid_struct, "ID", "Guid", &player_bag_cid);
    push_none(&mut cid_struct);
    push_prop_struct(&mut inv_info, "CommonContainerId", "PalContainerId", &cid_struct);
    push_none(&mut inv_info);
    push_prop_struct(&mut psd, "InventoryInfo", "PalPlayerInventoryData", &inv_info);
    push_none(&mut psd);
    let mut player_gvas = Vec::new();
    push_gvas_header(&mut player_gvas, "/Script/Pal.PalWorldPlayerSaveGame");
    push_prop_struct(&mut player_gvas, "SaveData", "PalWorldPlayerSaveData", &psd);
    push_none(&mut player_gvas);
    player_gvas.extend_from_slice(&0u32.to_le_bytes());

    let res = parse_save_bundle(&SaveBundleInput {
        level_sav: Some(&level_gvas),
        player_savs: vec![PlayerSavInput {
            file_name: "00000000000000000000000000000001.sav",
            bytes: &player_gvas,
        }],
        ..Default::default()
    })
    .unwrap();

    assert_eq!(res.guilds.len(), 1);
    assert_eq!(res.guilds[0].lab_research_progress.get("Mining4").copied(), Some(15000.0));
    assert_eq!(res.guilds[0].current_lab_research_id.as_deref(), Some("Mining1_5"));
    assert_eq!(res.guilds[0].guild_chest_item_counts.get("CrudeOil").copied(), Some(500));
    assert_eq!(res.guilds[0].guild_chest_item_counts.get("bone").copied(), Some(88));
    assert_eq!(res.base_camps[0].stored_item_counts.get("Cake").copied(), Some(15));
    assert_eq!(res.base_camps[0].stored_item_counts.get("Salad").copied(), Some(200));
    assert_eq!(res.players[0].inventory_item_counts.get("Money").copied(), Some(12345));
    assert_eq!(res.players[0].inventory_item_counts.get("DogCoin").copied(), Some(50));
    // 确认野外未开宝箱未混入任何库存
    assert!(!res.base_camps[0].stored_item_counts.contains_key("DogCoin"));
    assert!(!res.guilds[0].guild_chest_item_counts.contains_key("DogCoin"));
}

#[test]
fn malformed_oodle_and_truncated_map_count_fail_fast() {
    // 1) 16 字节 PlM1 头伪造 512 MiB 解压长度必须在分配前被比例预算立即拦截
    let mut bad_oodle = Vec::new();
    bad_oodle.extend_from_slice(&(512u32 * 1024 * 1024).to_le_bytes());
    bad_oodle.extend_from_slice(&4u32.to_le_bytes());
    bad_oodle.extend_from_slice(b"PlM");
    bad_oodle.push(0x31);
    bad_oodle.extend_from_slice(&[0u8; 4]);
    let err = decompress_sav(&bad_oodle).expect_err("16B 膨胀 PlM1 头应被快速拒绝");
    assert!(matches!(err, ParseError::DecompressFailed(_)));

    // 2) 畸形 CharacterSaveParameterMap 声明 count = 0xFFFFFFFF 必须在毫秒内中止，不得空转 42.9 亿次
    let mut wsd = Vec::new();
    push_prop_map(
        &mut wsd,
        "CharacterSaveParameterMap",
        "StructProperty",
        "StructProperty",
        u32::MAX,
        &[],
    );
    push_none(&mut wsd);
    let mut level_gvas = Vec::new();
    push_gvas_header(&mut level_gvas, "/Script/Pal.PalWorldSaveGame");
    push_prop_struct(&mut level_gvas, "worldSaveData", "PalWorldSaveData", &wsd);
    push_none(&mut level_gvas);
    let start = std::time::Instant::now();
    let res = parse_level_sav_only(&level_gvas);
    assert!(res.is_err(), "伪造超大 count 的截断 Map 应报错");
    assert!(start.elapsed().as_secs() < 2, "解析畸形 count 不得挂死");

    // 3) NaN 坐标返回有限默认值而非 NaN（避免序列化为 JSON null）
    let (px, py) = ue_to_pixel(f64::NAN, 100.0);
    assert!(px.is_finite() && py.is_finite());
    let (gx, gy) = ue_to_game_coords(f64::INFINITY, f64::NAN);
    assert!(gx.is_finite() && gy.is_finite());

    // 4) StackCount = 0 的槽位应被忽略而非按 1 计入
    let mut item_id_struct = Vec::new();
    let mut static_id_val = Vec::new();
    push_fstring_ascii(&mut static_id_val, "Cake");
    push_prop_plain(&mut item_id_struct, "StaticId", "NameProperty", &static_id_val);
    push_none(&mut item_id_struct);
    assert_eq!(parse_item_slot_entry(Some(&item_id_struct), Some(0), None), None);
    assert_eq!(
        parse_item_slot_entry(Some(&item_id_struct), Some(3), None),
        Some(("Cake".to_string(), 3))
    );
}

#[test]
fn r3_empty_player_uid_guild_chest_mutex_and_numeric_bounds() {
    // 1. read_prop_i32 对超 i32::MAX 的无符号大值执行饱和钳制，不回绕为负数
    let huge_u32 = 3_000_000_000u32.to_le_bytes();
    let prop_u32 = RawProperty {
        name: "StackCount".to_string(),
        prop_type: "UInt32Property".to_string(),
        size: huge_u32.len(),
        meta: PropertyMeta::Plain,
        payload: &huge_u32,
    };
    assert_eq!(read_prop_i32(&prop_u32).unwrap(), i32::MAX);

    // 2. ue_to_game_coords 极端超大有限值溢出 f32 时返回有限默认值 (0, 0)
    let (gx, gy) = ue_to_game_coords(1e300, -1e300);
    assert!(gx.is_finite() && gy.is_finite());

    // 3. 研究所极小正进度 (< 0.05) 不得被舍入归零
    let mut lab_raw = Vec::new();
    lab_raw.extend_from_slice(&1u32.to_le_bytes());
    push_fstring_ascii(&mut lab_raw, "Mining1");
    lab_raw.extend_from_slice(&0.02f32.to_le_bytes());
    push_fstring_ascii(&mut lab_raw, "Mining1");
    lab_raw.extend_from_slice(&0u32.to_le_bytes());
    let (prog, _) = parse_guild_lab_rawdata(&lab_raw).unwrap();
    assert!(
        prog.get("Mining1").copied().unwrap_or(0.0) > 0.0,
        "极小正进度 0.02 不应舍入为 0.0"
    );

    // 4. 文件名非 32 位 hex 且内部缺 PlayerUId 的玩家档不得污染容器归属映射，应产出 EMPTY_PLAYER_UID 告警
    let bag_cid = guid_from_u32s(0x9100, 0, 0, 1);
    let mut psd = Vec::new();
    let mut inv_info = Vec::new();
    let mut cid_struct = Vec::new();
    push_prop_struct(&mut cid_struct, "ID", "Guid", &bag_cid);
    push_none(&mut cid_struct);
    push_prop_struct(&mut inv_info, "CommonContainerId", "PalContainerId", &cid_struct);
    push_none(&mut inv_info);
    push_prop_struct(&mut psd, "InventoryInfo", "PalPlayerInventoryData", &inv_info);
    push_none(&mut psd);
    let mut bad_player_gvas = Vec::new();
    push_gvas_header(&mut bad_player_gvas, "/Script/Pal.PalWorldPlayerSaveGame");
    push_prop_struct(&mut bad_player_gvas, "SaveData", "PalWorldPlayerSaveData", &psd);
    push_none(&mut bad_player_gvas);
    bad_player_gvas.extend_from_slice(&0u32.to_le_bytes());

    // 5. 同时出现在 GuildItemStorage 与 MapObject ItemContainer 的共享箱不得在 base_camps.stored_item_counts 中重复统计
    let guild_id = guid_from_u32s(0x9200, 0, 0, 1);
    let base_id = guid_from_u32s(0x9300, 0, 0, 1);
    let shared_cid = guid_from_u32s(0x9400, 0, 0, 1);
    let admin_uid = guid_from_u32s(0x0000, 0, 0, 1);

    let mut wsd = Vec::new();
    let mut g_raw = Vec::new();
    g_raw.extend_from_slice(&guild_id);
    push_fstring_ascii(&mut g_raw, "MutexGuild");
    g_raw.extend_from_slice(&0u32.to_le_bytes());
    g_raw.push(0);
    g_raw.extend_from_slice(&1u32.to_le_bytes());
    g_raw.extend_from_slice(&base_id);
    g_raw.extend_from_slice(&10i32.to_le_bytes());
    g_raw.extend_from_slice(&0u32.to_le_bytes());
    push_fstring_ascii(&mut g_raw, "MutexGuild");
    g_raw.extend_from_slice(&admin_uid);
    g_raw.extend_from_slice(&1u32.to_le_bytes());
    g_raw.extend_from_slice(&admin_uid);
    g_raw.extend_from_slice(&0i64.to_le_bytes());
    push_fstring_ascii(&mut g_raw, "Host");
    let mut grp_entry = Vec::new();
    grp_entry.extend_from_slice(&guild_id);
    push_prop_enum(&mut grp_entry, "GroupType", "EPalGroupType", "EPalGroupType::Guild");
    push_prop_byte_array(&mut grp_entry, "RawData", &g_raw);
    push_none(&mut grp_entry);
    push_prop_map(&mut wsd, "GroupSaveDataMap", "StructProperty", "StructProperty", 1, &grp_entry);

    let mut ge_entry = Vec::new();
    ge_entry.extend_from_slice(&guild_id);
    let mut gis_struct = Vec::new();
    let mut gis_raw = Vec::new();
    gis_raw.extend_from_slice(&shared_cid);
    gis_raw.extend_from_slice(&0u32.to_le_bytes());
    push_prop_byte_array(&mut gis_struct, "RawData", &gis_raw);
    push_none(&mut gis_struct);
    push_prop_struct(&mut ge_entry, "GuildItemStorage", "PalGuildItemStorage", &gis_struct);
    push_none(&mut ge_entry);
    push_prop_map(&mut wsd, "GuildExtraSaveDataMap", "StructProperty", "StructProperty", 1, &ge_entry);

    let mut bc_body = Vec::new();
    bc_body.extend_from_slice(&base_id);
    let mut bc_raw = Vec::new();
    bc_raw.extend_from_slice(&base_id);
    push_fstring_ascii(&mut bc_raw, "MutexBase");
    bc_raw.push(1);
    push_ftransform(&mut bc_raw, 0.0, 0.0, 0.0);
    bc_raw.extend_from_slice(&3500.0f32.to_le_bytes());
    bc_raw.extend_from_slice(&guild_id);
    push_ftransform(&mut bc_raw, 0.0, 0.0, 0.0);
    bc_raw.extend_from_slice(&[0u8; 16]);
    push_prop_byte_array(&mut bc_body, "RawData", &bc_raw);
    push_none(&mut bc_body);
    push_prop_map(&mut wsd, "BaseCampSaveData", "StructProperty", "StructProperty", 1, &bc_body);

    let mut chest_mo = Vec::new();
    let mut oid_s = Vec::new();
    push_fstring_ascii(&mut oid_s, "GuildChest");
    push_prop_plain(&mut chest_mo, "MapObjectId", "NameProperty", &oid_s);
    let mut mraw = Vec::new();
    mraw.extend_from_slice(&guid_from_u32s(0x9500, 0, 0, 1));
    mraw.extend_from_slice(&[0u8; 16]);
    mraw.extend_from_slice(&base_id);
    mraw.extend_from_slice(&guild_id);
    mraw.extend_from_slice(&1000i32.to_le_bytes());
    mraw.extend_from_slice(&1000i32.to_le_bytes());
    push_ftransform(&mut mraw, 0.0, 0.0, 0.0);
    let mut model = Vec::new();
    push_prop_byte_array(&mut model, "RawData", &mraw);
    push_none(&mut model);
    push_prop_struct(&mut chest_mo, "Model", "PalMapObjectModelSaveData", &model);
    let mut cm = Vec::new();
    let mut mod_entry = Vec::new();
    push_fstring_ascii(&mut mod_entry, "EPalMapObjectConcreteModelModuleType::ItemContainer");
    let mut ic_mraw = Vec::new();
    ic_mraw.extend_from_slice(&shared_cid);
    ic_mraw.extend_from_slice(&[0u8; 17]);
    push_prop_byte_array(&mut mod_entry, "RawData", &ic_mraw);
    push_none(&mut mod_entry);
    push_prop_map(&mut cm, "ModuleMap", "EnumProperty", "StructProperty", 1, &mod_entry);
    push_none(&mut cm);
    push_prop_struct(&mut chest_mo, "ConcreteModel", "PalMapObjectConcreteModelSaveData", &cm);
    push_none(&mut chest_mo);
    push_prop_struct_array(&mut wsd, "MapObjectSaveData", "PalMapObjectSaveData", &[chest_mo]);

    let mut ic_entry = Vec::new();
    push_prop_struct(&mut ic_entry, "ID", "Guid", &shared_cid);
    push_none(&mut ic_entry);
    let mut sraw = Vec::new();
    sraw.extend_from_slice(&0u32.to_le_bytes());
    sraw.extend_from_slice(&77u32.to_le_bytes());
    push_fstring_ascii(&mut sraw, "Cake");
    sraw.extend_from_slice(&[0u8; 16]);
    let mut sl = Vec::new();
    push_prop_byte_array(&mut sl, "RawData", &sraw);
    push_none(&mut sl);
    push_prop_struct_array(&mut ic_entry, "Slots", "PalItemSlotSaveData", &[sl]);
    push_none(&mut ic_entry);
    push_prop_map(&mut wsd, "ItemContainerSaveData", "StructProperty", "StructProperty", 1, &ic_entry);
    push_none(&mut wsd);

    let mut level_gvas = Vec::new();
    push_gvas_header(&mut level_gvas, "/Script/Pal.PalWorldSaveGame");
    push_prop_struct(&mut level_gvas, "worldSaveData", "PalWorldSaveData", &wsd);
    push_none(&mut level_gvas);
    level_gvas.extend_from_slice(&0u32.to_le_bytes());

    let out = parse_save_bundle(&SaveBundleInput {
        level_sav: Some(&level_gvas),
        player_savs: vec![PlayerSavInput {
            file_name: "backup.sav",
            bytes: &bad_player_gvas,
        }],
        ..Default::default()
    })
    .unwrap();
    assert!(
        out.warnings.iter().any(|w| w.code == "EMPTY_PLAYER_UID"),
        "空 PlayerUId 的玩家文件应产出 EMPTY_PLAYER_UID 告警"
    );
    assert_eq!(out.guilds[0].guild_chest_item_counts.get("Cake").copied(), Some(77));
    assert!(
        !out.base_camps[0].stored_item_counts.contains_key("Cake"),
        "已计入公会共享箱的容器不得重复计入据点储物箱"
    );
}

#[test]
fn corrupted_single_character_rawdata_degrades_with_warning() {
    // 第 1 条角色 RawData 长度越界损坏，第 2 条角色正常，验证不会导致整份 Level.sav 解析失败
    let mut map_body = Vec::new();
    // entry 1: key + corrupted RawData byte array (declares length 999999 inside 8-byte payload)
    let inst1 = guid_from_u32s(1, 2, 3, 4);
    push_prop_struct(&mut map_body, "InstanceId", "Guid", &inst1);
    push_none(&mut map_body);
    let mut bad_raw_payload = Vec::new();
    bad_raw_payload.extend_from_slice(&999_999u32.to_le_bytes());
    bad_raw_payload.extend_from_slice(&[0u8; 4]);
    push_fstring_ascii(&mut map_body, "RawData");
    push_fstring_ascii(&mut map_body, "ArrayProperty");
    map_body.extend_from_slice(&(bad_raw_payload.len() as u64).to_le_bytes());
    push_fstring_ascii(&mut map_body, "ByteProperty");
    map_body.push(0);
    map_body.extend_from_slice(&bad_raw_payload);
    push_none(&mut map_body);

    let mut wsd = Vec::new();
    push_prop_map(
        &mut wsd,
        "CharacterSaveParameterMap",
        "StructProperty",
        "StructProperty",
        1,
        &map_body,
    );
    push_none(&mut wsd);

    let mut level_gvas = Vec::new();
    push_gvas_header(&mut level_gvas, "/Script/Pal.PalWorldSaveGame");
    push_prop_struct(&mut level_gvas, "worldSaveData", "PalWorldSaveData", &wsd);
    push_none(&mut level_gvas);

    let parsed = parse_level_sav_only(&level_gvas).expect("单条角色 RawData 损坏应降级告警而非整包失败");
    assert!(
        parsed.warnings.iter().any(|w| w.code == "CHAR_RAWDATA_SKIP" && w.recoverable),
        "应产出可恢复的 CHAR_RAWDATA_SKIP 告警"
    );
}

#[test]
fn parses_favorite_index_and_legacy_is_favorite_pal() {
    // 1) Palworld 0.4+ / 1.0 / 1.1 FavoriteIndex (ByteProperty 1..3)
    let mut sp1 = Vec::new();
    let mut cid = Vec::new();
    push_fstring_ascii(&mut cid, "Anubis");
    push_prop_plain(&mut sp1, "CharacterID", "NameProperty", &cid);
    push_prop_byte(&mut sp1, "FavoriteIndex", 3);
    push_none(&mut sp1);
    let parsed1 = parse_save_parameter_props(&sp1).expect("parse FavoriteIndex=3");
    assert_eq!(parsed1.species_id, "Anubis");
    assert_eq!(parsed1.favorite_index, 3);

    // 2) Unlocked default (omitted FavoriteIndex -> 0)
    let mut sp2 = Vec::new();
    push_prop_plain(&mut sp2, "CharacterID", "NameProperty", &cid);
    push_none(&mut sp2);
    let parsed2 = parse_save_parameter_props(&sp2).expect("parse unlocked");
    assert_eq!(parsed2.favorite_index, 0);

    // 3) Legacy pre-0.4 IsFavoritePal (BoolProperty = true -> favorite_index = 1)
    let mut sp3 = Vec::new();
    push_prop_plain(&mut sp3, "CharacterID", "NameProperty", &cid);
    push_prop_bool(&mut sp3, "IsFavoritePal", true);
    push_none(&mut sp3);
    let parsed3 = parse_save_parameter_props(&sp3).expect("parse IsFavoritePal=true");
    assert_eq!(parsed3.favorite_index, 1);

    // 4) FavoriteIndex=2 takes precedence even if legacy IsFavoritePal=true also appears
    let mut sp4 = Vec::new();
    push_prop_plain(&mut sp4, "CharacterID", "NameProperty", &cid);
    push_prop_byte(&mut sp4, "FavoriteIndex", 2);
    push_prop_bool(&mut sp4, "IsFavoritePal", true);
    push_none(&mut sp4);
    let parsed4 = parse_save_parameter_props(&sp4).expect("parse FavoriteIndex=2 + legacy");
    assert_eq!(parsed4.favorite_index, 2);
}
