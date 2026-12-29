import type { MapMarkerType } from '../contracts/game-data';
import type { EndgameDifficultyKey } from '../data/endgame-bosses';

export type NavTabId =
  | 'overview'
  | 'breeding'
  | 'teams'
  | 'base'
  | 'atlas'
  | 'guide'
  | 'palbox'
  | 'codex';

export type NavOverlayState =
  | { kind: 'pal'; speciesId: string }
  | { kind: 'item'; itemId: string }
  | { kind: 'codex_pal'; speciesId: string }
  | { kind: 'codex_skill'; skillId: string }
  | { kind: 'poster'; palInstanceId?: string }
  | { kind: 'changelog' };

export interface AppNavSnapshot {
  __palpagosNav: 1;
  /** 单调序号：0 表示站点首页初始条目，>0 表示存在可返回的站内历史 */
  idx: number;
  tab: NavTabId;
  subTab?: string;
  overlay?: NavOverlayState | null;
  /** 连续弹窗钻取深度（0=页面本体，1=第1层弹窗，2=弹窗内跳转第2层弹窗…），用于 X 关闭整串弹窗 */
  overlayDepth: number;
  /** 是否属于跨页跳转（用于在页顶展示「← 返回来源页」快捷条） */
  isCrossJump?: boolean;
  prevLabelZh?: string;
  prevLabelEn?: string;
  /** 离开该条目时记录的滚动位置，popstate 返回时自动还原 */
  scrollY: number;
  /** 可选定向焦点参数（跨页定位/预设恢复） */
  highlightedPalId?: string;
  atlasFocusMarkerGuid?: string;
  atlasFocusLayer?: MapMarkerType;
  baseCampId?: string;
  teamsInitialBossId?: string;
  teamsInitialTierKey?: EndgameDifficultyKey;
  breedingPresetSpeciesId?: string;
  breedingPresetPassives?: string[];
  breedingLookupMode?: 'reverse' | 'forward' | 'chain';
  breedingLookupSpeciesId?: string;
  codexInitialSpeciesId?: string;
  codexInitialItemId?: string;
}

const VALID_TABS: ReadonlySet<NavTabId> = new Set([
  'overview',
  'breeding',
  'teams',
  'base',
  'atlas',
  'guide',
  'palbox',
  'codex',
]);

const TAB_LABELS: Record<NavTabId, { zh: string; en: string }> = {
  overview: { zh: '牧场总览', en: 'Overview' },
  breeding: { zh: '配种计算器', en: 'Breeding' },
  teams: { zh: '配队与备战', en: 'Teams' },
  base: { zh: '据点产能检查', en: 'Base Ops' },
  atlas: { zh: '全岛收集地图', en: 'Atlas Map' },
  guide: { zh: '游玩攻略', en: 'Guides' },
  palbox: { zh: '帕鲁箱与图纸', en: 'Palbox' },
  codex: { zh: '帕鲁百科图鉴', en: 'Codex' },
};

const SUBTAB_LABELS: Record<string, { zh: string; en: string }> = {
  'breeding:breeding': { zh: '词条路线', en: 'Solver' },
  'breeding:lookup': { zh: '正反查公式', en: 'Lookup' },
  'teams:early': { zh: '开荒过渡', en: 'Early & Mounts' },
  'teams:teams': { zh: '毕业配队', en: 'Teams' },
  'teams:supreme': { zh: '首领备战', en: 'Boss Audit' },
  'guide:roadmap': { zh: '闯关路线', en: 'Roadmap' },
  'guide:resource_plan': { zh: '资源与肉猪', en: 'Resources' },
  'guide:breeding_pipeline': { zh: '配种双蛋', en: 'Breeding' },
  'guide:combat_matrix': { zh: '战斗体系', en: 'Combat' },
  'guide:base_books': { zh: '夜行与技能书', en: 'Work Books' },
  'guide:reference_tables': { zh: '蛋表/远征/魂', en: 'Eggs & Refs' },
  'palbox:palbox': { zh: '帕鲁箱', en: 'Palbox' },
  'palbox:schematics': { zh: '高阶图纸', en: 'Schematics' },
  'codex:paldex': { zh: '帕鲁全图鉴', en: 'Paldex' },
  'codex:items': { zh: '物品与配方', en: 'Items' },
  'codex:passive': { zh: '被动词条', en: 'Passives' },
  'codex:active': { zh: '主动技能', en: 'Skills' },
};

export function formatNavLocationLabel(
  tab: NavTabId,
  subTab: string | undefined,
  lang: 'zh' | 'en'
): string {
  const base = TAB_LABELS[tab]?.[lang] ?? tab;
  if (!subTab) return base;
  const sub = SUBTAB_LABELS[`${tab}:${subTab}`]?.[lang];
  return sub ? `${base} · ${sub}` : base;
}

export function isAppNavSnapshot(val: unknown): val is AppNavSnapshot {
  if (!val || typeof val !== 'object') return false;
  const obj = val as Record<string, unknown>;
  return (
    obj.__palpagosNav === 1 &&
    typeof obj.idx === 'number' &&
    Number.isFinite(obj.idx) &&
    obj.idx >= 0 &&
    typeof obj.tab === 'string' &&
    VALID_TABS.has(obj.tab as NavTabId)
  );
}

export function buildNavHash(snap: Pick<AppNavSnapshot, 'tab' | 'subTab' | 'overlay'>): string {
  const pathPart = snap.subTab ? `#${snap.tab}/${encodeURIComponent(snap.subTab)}` : `#${snap.tab}`;
  if (!snap.overlay) return pathPart;
  const params = new URLSearchParams();
  if (snap.overlay.kind === 'pal') params.set('pal', snap.overlay.speciesId);
  else if (snap.overlay.kind === 'item') params.set('item', snap.overlay.itemId);
  else if (snap.overlay.kind === 'codex_pal') params.set('detail', snap.overlay.speciesId);
  else if (snap.overlay.kind === 'codex_skill') params.set('skill', snap.overlay.skillId);
  else if (snap.overlay.kind === 'poster') {
    params.set('poster', snap.overlay.palInstanceId || 'profile');
  } else if (snap.overlay.kind === 'changelog') {
    params.set('changelog', '1');
  }
  const qs = params.toString();
  return qs ? `${pathPart}?${qs}` : pathPart;
}

export function parseNavHash(rawHash: string | null | undefined): {
  tab: NavTabId;
  subTab?: string;
  overlay?: NavOverlayState | null;
} {
  const clean = (rawHash ?? '').replace(/^#\/?/, '').trim();
  if (!clean) return { tab: 'overview', overlay: null };

  const qIdx = clean.indexOf('?');
  const pathRaw = qIdx >= 0 ? clean.slice(0, qIdx) : clean;
  const queryRaw = qIdx >= 0 ? clean.slice(qIdx + 1) : '';
  const segs = (pathRaw ?? '').split('/').filter(Boolean);
  const candidateTab = (segs[0] ?? 'overview').toLowerCase() as NavTabId;
  const tab: NavTabId = VALID_TABS.has(candidateTab) ? candidateTab : 'overview';
  let subTab: string | undefined;
  if (segs[1]) {
    try {
      subTab = decodeURIComponent(segs[1]);
    } catch {
      subTab = segs[1];
    }
  }

  let overlay: NavOverlayState | null = null;
  if (queryRaw) {
    const params = new URLSearchParams(queryRaw);
    const pal = params.get('pal');
    const item = params.get('item');
    const detail = params.get('detail');
    const skill = params.get('skill');
    const poster = params.get('poster');
    const changelog = params.get('changelog');
    if (pal) overlay = { kind: 'pal', speciesId: pal };
    else if (item) overlay = { kind: 'item', itemId: item };
    else if (detail) overlay = { kind: 'codex_pal', speciesId: detail };
    else if (skill) overlay = { kind: 'codex_skill', skillId: skill };
    else if (poster) {
      overlay = { kind: 'poster', palInstanceId: poster === 'profile' ? undefined : poster };
    } else if (changelog === '1') {
      overlay = { kind: 'changelog' };
    }
  }

  return { tab, subTab, overlay };
}

export function isSameNavTarget(
  a: Pick<
    AppNavSnapshot,
    | 'tab'
    | 'subTab'
    | 'overlay'
    | 'highlightedPalId'
    | 'atlasFocusMarkerGuid'
    | 'atlasFocusLayer'
    | 'baseCampId'
    | 'teamsInitialBossId'
    | 'teamsInitialTierKey'
    | 'breedingPresetSpeciesId'
    | 'breedingPresetPassives'
    | 'breedingLookupMode'
    | 'breedingLookupSpeciesId'
    | 'codexInitialSpeciesId'
    | 'codexInitialItemId'
  >,
  b: Pick<
    AppNavSnapshot,
    | 'tab'
    | 'subTab'
    | 'overlay'
    | 'highlightedPalId'
    | 'atlasFocusMarkerGuid'
    | 'atlasFocusLayer'
    | 'baseCampId'
    | 'teamsInitialBossId'
    | 'teamsInitialTierKey'
    | 'breedingPresetSpeciesId'
    | 'breedingPresetPassives'
    | 'breedingLookupMode'
    | 'breedingLookupSpeciesId'
    | 'codexInitialSpeciesId'
    | 'codexInitialItemId'
  >
): boolean {
  if (a.tab !== b.tab) return false;
  if ((a.subTab ?? '') !== (b.subTab ?? '')) return false;
  if ((a.highlightedPalId ?? '') !== (b.highlightedPalId ?? '')) return false;
  if ((a.atlasFocusMarkerGuid ?? '') !== (b.atlasFocusMarkerGuid ?? '')) return false;
  if ((a.atlasFocusLayer ?? '') !== (b.atlasFocusLayer ?? '')) return false;
  if ((a.baseCampId ?? '') !== (b.baseCampId ?? '')) return false;
  if ((a.teamsInitialBossId ?? '') !== (b.teamsInitialBossId ?? '')) return false;
  if ((a.teamsInitialTierKey ?? '') !== (b.teamsInitialTierKey ?? '')) return false;
  if ((a.breedingPresetSpeciesId ?? '') !== (b.breedingPresetSpeciesId ?? '')) return false;
  const pa = a.breedingPresetPassives ?? [];
  const pb = b.breedingPresetPassives ?? [];
  if (pa.length !== pb.length || pa.some((v, idx) => v !== pb[idx])) return false;
  if ((a.breedingLookupMode ?? '') !== (b.breedingLookupMode ?? '')) return false;
  if ((a.breedingLookupSpeciesId ?? '') !== (b.breedingLookupSpeciesId ?? '')) return false;
  if ((a.codexInitialSpeciesId ?? '') !== (b.codexInitialSpeciesId ?? '')) return false;
  if ((a.codexInitialItemId ?? '') !== (b.codexInitialItemId ?? '')) return false;
  const oa = a.overlay ?? null;
  const ob = b.overlay ?? null;
  if (oa === null && ob === null) return true;
  if (!oa || !ob || oa.kind !== ob.kind) return false;
  if (oa.kind === 'pal' && ob.kind === 'pal') return oa.speciesId === ob.speciesId;
  if (oa.kind === 'item' && ob.kind === 'item') return oa.itemId === ob.itemId;
  if (oa.kind === 'codex_pal' && ob.kind === 'codex_pal') return oa.speciesId === ob.speciesId;
  if (oa.kind === 'codex_skill' && ob.kind === 'codex_skill') return oa.skillId === ob.skillId;
  if (oa.kind === 'poster' && ob.kind === 'poster') {
    return (oa.palInstanceId ?? '') === (ob.palInstanceId ?? '');
  }
  return true;
}

export function createInitialNavSnapshot(rawHash: string): AppNavSnapshot {
  const parsed = parseNavHash(rawHash);
  return {
    __palpagosNav: 1,
    idx: 0,
    tab: parsed.tab,
    subTab: parsed.subTab,
    overlay: parsed.overlay ?? null,
    overlayDepth: parsed.overlay ? 1 : 0,
    scrollY: 0,
  };
}
