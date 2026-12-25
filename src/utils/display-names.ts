import type { PalSpecies } from '@/contracts/game-data';
import type { SpeciesLookup } from '@/workers/base-audit.core';

const SPECIAL_SPECIES_LABELS: Array<{
  test: RegExp;
  zh: string;
  en: string;
  badge: string;
  badgeEn: string;
}> = [
  {
    test: /^(Female|Male)_People|^People_|Merchant|Syndicate|Police|PalDealer|Visitor/i,
    zh: '被捕获人类 NPC',
    en: 'Captured Human NPC',
    badge: '人',
    badgeEn: 'NPC',
  },
  {
    test: /^YakushimaBoss001$/i,
    zh: '月之领主（泰拉瑞亚联动）',
    en: 'Moon Lord (Terraria Collab)',
    badge: '月',
    badgeEn: 'ML',
  },
  {
    test: /^YakushimaBoss002$/i,
    zh: '克苏鲁之眼（泰拉瑞亚联动）',
    en: 'Eye of Cthulhu (Terraria Collab)',
    badge: '眼',
    badgeEn: 'EoC',
  },
  {
    test: /^Yakushima/i,
    zh: '泰拉瑞亚联动特殊体',
    en: 'Terraria Collab Entity',
    badge: '联',
    badgeEn: 'TR',
  },
];

export function isKnownSpecialEntity(speciesId: string): boolean {
  return SPECIAL_SPECIES_LABELS.some((rule) => rule.test.test(speciesId));
}

export function formatModPassiveLabel(rawId: string): string {
  const cleaned = rawId
    .replace(/^(MOD_|Mod_|Custom_)/, '')
    .replace(/_/g, ' ')
    .trim();
  return cleaned || rawId;
}

export function formatSpeciesDisplayName(
  speciesId: string,
  lookup: SpeciesLookup,
  lang: 'zh' | 'en' = 'zh'
): string {
  const sp = lookup.get(speciesId);
  if (sp) {
    return lang === 'zh' ? sp.nameZh : sp.nameEn;
  }
  for (const rule of SPECIAL_SPECIES_LABELS) {
    if (rule.test.test(speciesId)) {
      return lang === 'zh' ? rule.zh : rule.en;
    }
  }
  return speciesId;
}

export function formatSpeciesAvatarFallback(
  species: PalSpecies | undefined,
  speciesId: string,
  lang: 'zh' | 'en' = 'zh'
): string {
  if (species) {
    if (lang === 'en' && species.nameEn) {
      return species.nameEn.slice(0, 2).toUpperCase();
    }
    if (species.nameZh) {
      return species.nameZh.slice(0, 2);
    }
  }
  for (const rule of SPECIAL_SPECIES_LABELS) {
    if (rule.test.test(speciesId)) {
      return lang === 'en' ? rule.badgeEn : rule.badge;
    }
  }
  return lang === 'en' ? speciesId.slice(0, 2).toUpperCase() : speciesId.slice(0, 2);
}

export function formatPlayerNickname(
  nickname: string | undefined,
  lang: 'zh' | 'en' = 'zh'
): string {
  const trimmed = (nickname ?? '').trim();
  if (
    !trimmed ||
    trimmed === '__NO_PLAYER_DATA__' ||
    trimmed === '未载入个人档（仅预览已导入组件）'
  ) {
    return lang === 'zh'
      ? '未载入个人档（仅预览已导入组件）'
      : 'No Player Data (Previewing World Files)';
  }
  return trimmed;
}

/**
 * 将未重命名据点的 Unreal 默认日文占位名（如「新規生成拠点テンプレート名1(仮)」）美化为可读名称。
 */
export function formatBaseCampName(rawName: string | undefined, index: number, lang: 'zh' | 'en' = 'zh'): string {
  const trimmed = (rawName ?? '').trim();
  const isTemplatePlaceholder = /^新規生成拠点テンプレート名\d*\(仮\)$/.test(trimmed);
  if (!trimmed || isTemplatePlaceholder) {
    const num = index + 1;
    return lang === 'zh' ? `第 ${num} 号据点` : `Base Camp #${num}`;
  }
  return trimmed;
}

/** 清理 Unreal RichText 富文本标签（如 `<NumBlue_13>+20.0%</>`、`</>`）。 */
export function stripUeRichText(text: string | undefined): string {
  if (!text) return '';
  return text.replace(/<\/?[A-Za-z0-9_]*>/g, '').trim();
}

export function formatPalContainerLabel(
  loc: { kind: string; boxPage?: number; boxSlot?: number },
  lang: 'zh' | 'en' = 'zh'
): string {
  if (loc.kind === 'palbox') return lang === 'zh' ? `帕鲁箱 P${loc.boxPage ?? '?'}-${loc.boxSlot ?? '?'}` : `Palbox P${loc.boxPage ?? '?'}-${loc.boxSlot ?? '?'}`;
  if (loc.kind === 'global_storage') return lang === 'zh' ? `全局箱 P${loc.boxPage ?? '?'}-${loc.boxSlot ?? '?'}` : `Global P${loc.boxPage ?? '?'}-${loc.boxSlot ?? '?'}`;
  if (loc.kind === 'base') return lang === 'zh' ? '据点在岗' : 'Base Camp';
  if (loc.kind === 'party') return lang === 'zh' ? '随身队伍' : 'Party';
  return lang === 'zh' ? '其他' : 'Other';
}
