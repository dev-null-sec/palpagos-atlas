/**
 * 全站统一搜索匹配工具（中英文严格隔离 + 中文全拼/首字母简拼/混合拼音支持）。
 *
 * 规则：
 * - 中文模式 (`lang === 'zh'`)：
 *   1. 仅搜索中文文案与纯编号/坐标字段，彻底屏蔽英文名、英文描述与内部英文 ID；
 *   2. 纯拉丁字母查询词（如 `kwl`、`kongwolong`、`kongwl`、`zjjy`、`dangao`）仅匹配汉字拼音，
 *      不匹配中文字段中偶发夹带的英文单词，从而阻断中文模式下误搜英文；
 *   3. 支持汉字直搜、全拼、首字母简拼、音节混拼、ü→v（如 `lv`→绿）、以及 `#135`/坐标/`P3-10` 编号搜索。
 * - 英文模式 (`lang === 'en'`)：
 *   1. 仅搜索英文文案与编号/坐标字段，彻底屏蔽中文文案与拼音；
 *   2. 输入包含任意汉字时直接返回 false，阻断英文模式下误搜中文。
 */

import { match as pinyinMatch, pinyin } from 'pinyin-pro';

export interface LocalizedSearchFields {
  /** 仅中文模式生效的主名称/短标签字段（支持汉字、全拼、首字母简拼与混合拼音） */
  zh?: ReadonlyArray<string | number | null | undefined>;
  /** 仅中文模式生效的长说明/描述字段（仅支持汉字与数字直搜，避免长句拼音误命中无关项或英文词） */
  zhDesc?: ReadonlyArray<string | number | null | undefined>;
  /** 仅英文模式生效的字段 */
  en?: ReadonlyArray<string | number | null | undefined>;
  /** 语言无关的编号/坐标字段（如 `#135`、`135`、`74,-485`、`P3-10`；禁止传英文 ID） */
  common?: ReadonlyArray<string | number | null | undefined>;
}

const CJK_CHAR_RE = /[\u3400-\u9fff\uf900-\ufaff]/;
const NON_CJK_RUN_RE = /[^\u3400-\u9fff\uf900-\ufaff]+/g;
const PURE_LATIN_TOKEN_RE = /^[a-z]+$/;
const HAS_DIGIT_RE = /\d/;

/**
 * 中文模式下玩家高频输入的游戏英文缩写白名单：
 * 允许在保持中英文隔离（阻断 Cake/Coal/Rifle 误撞）的前提下，
 * 搜 SAN / HP / IV / DPS / AOE / CD / ATK / DEF / BOSS 直接命中对应中文词条、属性与说明。
 */
const ZH_GAMER_ACRONYM_ALIASES: Record<string, readonly string[]> = {
  san: ['san', '理智'],
  hp: ['hp', '血量', '生命'],
  iv: ['iv', '个体', '个体值'],
  dps: ['dps', '输出', '秒伤', '伤害'],
  aoe: ['aoe', '范围', '群体'],
  cd: ['cd', '冷却'],
  atk: ['atk', '攻击'],
  def: ['def', '防御'],
  boss: ['boss', '头目', '首领', '高塔'],
  npc: ['npc', '商人', '悬赏'],
};

interface ZhPinyinEntry {
  rawLower: string;
  /** 仅保留汉字的连续片段（标点/英文转为分隔，彻底阻断中文模式下匹配夹带英文词） */
  cjkSegments: string[];
  /** 每个汉字片段对应的逐字拼音数组（用于严格音节边界匹配） */
  syllablesList: string[][];
  /** 每个汉字片段对应的首字母简拼（ü→v） */
  initialPinyins: string[];
}

const zhCache = new Map<string, ZhPinyinEntry>();
const ZH_CACHE_LIMIT = 20000;

function getZhEntry(raw: string): ZhPinyinEntry {
  const cached = zhCache.get(raw);
  if (cached) return cached;

  const rawLower = raw.toLowerCase();
  const cjkSegments = raw
    .replace(NON_CJK_RUN_RE, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const syllablesList: string[][] = [];
  const initialPinyins: string[] = [];

  for (const seg of cjkSegments) {
    const syls = pinyin(seg, { toneType: 'none', v: true, type: 'array' }).map((s) => s.toLowerCase());
    syllablesList.push(syls);
    initialPinyins.push(syls.map((s) => s[0] ?? '').join(''));
  }

  const entry: ZhPinyinEntry = {
    rawLower,
    cjkSegments,
    syllablesList,
    initialPinyins,
  };

  if (zhCache.size >= ZH_CACHE_LIMIT) {
    zhCache.clear();
  }
  zhCache.set(raw, entry);
  return entry;
}

/** 仅从任意汉字音节起点开始匹配全拼前缀，杜绝跨音节中段误命中 */
function matchesSyllableAlignedFull(syls: string[], token: string): boolean {
  for (let start = 0; start < syls.length; start++) {
    let acc = '';
    for (let j = start; j < syls.length; j++) {
      acc += syls[j];
      if (acc.length >= token.length) {
        if (acc.startsWith(token)) return true;
        break;
      }
      if (!token.startsWith(acc)) break;
    }
  }
  return false;
}

function includesNormalizedToken(haystackLower: string, token: string): boolean {
  if (haystackLower.includes(token)) return true;
  const lvMatch = token.match(/^lv(\d+)$/);
  if (lvMatch && haystackLower.includes(`lv.${lvMatch[1]}`)) {
    return true;
  }
  return false;
}

function matchZhTokenInString(raw: string, token: string): boolean {
  const entry = getZhEntry(raw);

  // 1. 纯拉丁字母词（如 kwl / kongwolong / zjjy / jetragon / cake）：
  // 严格只匹配汉字拼音，绝不命中字符串里夹带的英文单词
  if (PURE_LATIN_TOKEN_RE.test(token)) {
    for (let i = 0; i < entry.cjkSegments.length; i++) {
      if (
        entry.initialPinyins[i].includes(token) ||
        matchesSyllableAlignedFull(entry.syllablesList[i], token)
      ) {
        return true;
      }
      // 混合拼法（如 kongwl / zhuojy）仅对短名称生效，且走连续音节前缀匹配
      if (token.length >= 2 && entry.cjkSegments[i].length >= 2 && entry.cjkSegments[i].length <= 12) {
        if (pinyinMatch(entry.cjkSegments[i], token, { continuous: true, precision: 'start', v: true })) {
          return true;
        }
      }
    }
    return false;
  }

  // 2. 含汉字词：先直匹配中文原文，再支持“汉字+拼音”混输（如 卓绝jy）；若同时含数字则必须保留所有数字约束
  if (CJK_CHAR_RE.test(token)) {
    if (entry.rawLower.includes(token)) return true;
    const digitRuns = token.match(/\d+/g);
    if (digitRuns && !digitRuns.every((d) => entry.rawLower.includes(d))) {
      return false;
    }
    const stripped = token.replace(/[^\u3400-\u9fff\uf900-\ufaffa-z]/g, '');
    if (stripped.length >= 2) {
      for (const seg of entry.cjkSegments) {
        if (pinyinMatch(seg, stripped, { continuous: true, v: true })) {
          return true;
        }
      }
    }
    return false;
  }

  // 3. 含数字/符号词（如 #135、55、74,-485、p3-10、lv55）：允许匹配编号、坐标与原文数字（lv55 兼容 Lv.55）
  if (HAS_DIGIT_RE.test(token)) {
    return includesNormalizedToken(entry.rawLower, token);
  }

  // 4. 其余纯符号
  return entry.rawLower.includes(token);
}

/**
 * 将搜索词拆为标准化 token 数组（全角空格/大小写统一）。
 */
export function tokenizeSearchQuery(query: string): string[] {
  const trimmed = query.replace(/\u3000/g, ' ').trim().toLowerCase();
  if (!trimmed) return [];
  return trimmed.split(/\s+/).filter(Boolean);
}

/**
 * 判断某条记录是否命中当前语言模式下的搜索词。
 * - 中文模式：只查 `zh`（支持拼音）与 `common`（仅含数字/符号的编号或坐标），阻断英文；
 * - 英文模式：只查 `en` 与 `common`，输入含中文直接阻断。
 */
export function matchesLocalizedSearch(
  query: string,
  fields: LocalizedSearchFields,
  lang: 'zh' | 'en'
): boolean {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) return true;

  if (lang === 'en') {
    // 英文模式下阻断任何含中文字符的搜索
    if (CJK_CHAR_RE.test(query)) return false;

    const enParts: string[] = [];
    if (fields.en) {
      for (const v of fields.en) {
        if (v !== null && v !== undefined && v !== '') {
          enParts.push(String(v).toLowerCase());
        }
      }
    }
    if (fields.common) {
      for (const v of fields.common) {
        if (v !== null && v !== undefined && v !== '') {
          enParts.push(String(v).toLowerCase());
        }
      }
    }
    if (enParts.length === 0) return false;
    return tokens.every((tok) => enParts.some((p) => includesNormalizedToken(p, tok)));
  }

  // 中文模式（lang === 'zh'）
  const zhTexts: string[] = [];
  if (fields.zh) {
    for (const v of fields.zh) {
      if (v !== null && v !== undefined && v !== '') {
        zhTexts.push(String(v));
      }
    }
  }
  const zhDescLower: string[] = [];
  if (fields.zhDesc) {
    for (const v of fields.zhDesc) {
      if (v !== null && v !== undefined && v !== '') {
        zhDescLower.push(String(v).toLowerCase());
      }
    }
  }
  const commonLower: string[] = [];
  if (fields.common) {
    for (const v of fields.common) {
      if (v !== null && v !== undefined && v !== '') {
        commonLower.push(String(v).toLowerCase());
      }
    }
  }

  return tokens.every((tok) => {
    const acronymAliases = ZH_GAMER_ACRONYM_ALIASES[tok];
    if (acronymAliases) {
      if (
        zhTexts.some((txt) => {
          const low = txt.toLowerCase();
          return acronymAliases.some((a) => low.includes(a));
        }) ||
        zhDescLower.some((d) => acronymAliases.some((a) => d.includes(a)))
      ) {
        return true;
      }
    }
    // 中文模式下，common / zhDesc 仅响应非纯英文词（汉字或含数字/编号），杜绝英文或长句拼音误命中
    if (!PURE_LATIN_TOKEN_RE.test(tok)) {
      if (commonLower.some((c) => includesNormalizedToken(c, tok))) return true;
      if (zhDescLower.some((d) => includesNormalizedToken(d, tok))) return true;
    }
    return zhTexts.some((txt) => matchZhTokenInString(txt, tok));
  });
}

/**
 * 辅助：用于排序置顶（前缀命中优先），同样遵循中英文严格隔离与中文拼音前缀。
 */
export function startsWithLocalizedSearch(
  query: string,
  textZh: string | null | undefined,
  textEn: string | null | undefined,
  lang: 'zh' | 'en'
): boolean {
  const kw = query.replace(/\u3000/g, ' ').trim().toLowerCase();
  if (!kw) return false;
  if (lang === 'en') {
    if (CJK_CHAR_RE.test(kw)) return false;
    return (textEn ?? '').toLowerCase().startsWith(kw);
  }
  const raw = textZh ?? '';
  if (!raw) return false;
  if (raw.toLowerCase().startsWith(kw)) return true;
  if (PURE_LATIN_TOKEN_RE.test(kw)) {
    const entry = getZhEntry(raw);
    const firstFull = (entry.syllablesList[0] ?? []).join('');
    const firstInit = entry.initialPinyins[0] ?? '';
    return firstFull.startsWith(kw) || firstInit.startsWith(kw);
  }
  return false;
}
