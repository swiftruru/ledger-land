// 期中考苦練的題組（M4c）：由 manifest.handouts 的小索引組出來，不必載題庫。
// 題組 ID：all（全部）、wrong（錯題複習：這台裝置答錯過、還沒熟練、今天要練的題，依優先順序；2026-11-13 之前是「上一次答錯的」）、
// unsure（練過但還沒熟練的，M4c 第二批）、講義 ID（d1）、段 ID（d1s2）、分類 ID（g1，2026-11-29：期末題庫依交易性質分的類，整類一起練，
// 講義依類內順序、段依原順序；期中題庫沒有分類）、角色 ID（r1，2026-11-29：期末題庫每一題是某個利害關係人對這筆交易的看法，
// 分五個角色，整個角色一起練，題依講義順序；期中題庫沒有角色）、
// formula:<公式 ID>（一條會計公式的相關講義題，2026-11-07；題目清單來自公式索引，依講義順序）。
// teacher、list、browse、mock 是苦練區其他頁面的路由，不是題組。
// featured 的講義（2026-12-01，期末題庫的「期中考複習」）自己一條線：不算進「全部」（all、allQuestionIds、mainDecks），
// 自己的講義題組（d19）照舊；依紀錄挑題的 wrong 與 unsure、以及 formula 與 role 的過濾用整個題庫（bankQuestionIds），期中考題答錯一樣會被安排複習。
import type { Locale } from '@ledgerland/i18n';
import {
  titleIn,
  type FormulaIndexEntry,
  type HandoutDeckEntry,
  type HandoutGroupEntry,
  type HandoutManifestEntry,
  type HandoutRoleEntry,
} from '../../lib/content.ts';

export interface ExamSet {
  id: string;
  kind: 'all' | 'wrong' | 'unsure' | 'deck' | 'section' | 'group' | 'role' | 'formula';
  deckIds: string[];
  questionIds: string[];
  /** 講義、段、分類或角色的標題、公式的名稱（all、wrong 與 unsure 由頁面自己翻譯）；分類與角色的已依 locale 選好語言（2026-11-30），講義與段只有中文 */
  title?: string;
  deck?: HandoutDeckEntry;
  /** group 題組：那一類 */
  group?: HandoutGroupEntry;
  /** role 題組：那個角色 */
  role?: HandoutRoleEntry;
  /** formula 題組：公式 ID（回公式頁用） */
  formulaId?: string;
}

const FORMULA_SET_RE = /^formula:(fm_[0-9a-hjkmnp-tv-z]{8})$/;
export const formulaIdOfSet = (id: string): string | null => FORMULA_SET_RE.exec(id)?.[1] ?? null;
export const isSetId = (id: string): boolean =>
  id === 'all' ||
  id === 'wrong' ||
  id === 'unsure' ||
  /^d[1-9]\d*(s[1-9]\d*)?$/.test(id) ||
  /^g[1-9]\d*$/.test(id) ||
  /^r[1-9]\d*$/.test(id) ||
  FORMULA_SET_RE.test(id);

/** 會變動的題組：題目是依這台裝置的紀錄挑的（wrong、unsure），每答一題都可能變。這種題組每次進來都重新出題，不沿用存下來的一輪
 *  （2026-11-13：沿用的話，錯題練習裡再答錯的題下次進來會被跳過，或只看到上一輪的總結卡） */
export const isDynamicSet = (id: string): boolean => id === 'wrong' || id === 'unsure';

/** 依這台裝置的紀錄挑出來的兩組題（stats.ts 的 picksOf） */
export interface SetPicks {
  wrongIds: ReadonlySet<string>;
  unsureIds: ReadonlySet<string>;
  /** wrong 題組的出題順序（錯題複習的優先順序）；沒給就照講義順序 */
  wrongOrder?: readonly string[];
}

const sortedDecks = (index: HandoutManifestEntry): HandoutDeckEntry[] => [...index.decks].sort((a, b) => a.order - b.order);
const idsOf = (decks: readonly HandoutDeckEntry[]): string[] => decks.flatMap((d) => d.sections.flatMap((s) => s.questionIds));

/** 「全部」的講義：依 order 排序、不含 featured 的（期末的 18 份講義；期中題庫沒有 featured 的講義，就是全部） */
export function mainDecks(index: HandoutManifestEntry): HandoutDeckEntry[] {
  return sortedDecks(index).filter((d) => d.featured !== true);
}

/** 講義順序的全部題目 ID。全部＝不含 featured 的講義（2026-12-01）：首頁的進度、依講義順序練、隨機抽、背題瀏覽的「全部」、模擬考的「全部講義」都用這個 */
export function allQuestionIds(index: HandoutManifestEntry): string[] {
  return idsOf(mainDecks(index));
}

/** 整個題庫的題目 ID（含 featured 的講義，依 order）：紀錄的過濾（bank.ts）、錯題與不熟的題組、錯題清單與練習紀錄用這個 */
export function bankQuestionIds(index: HandoutManifestEntry): string[] {
  return idsOf(sortedDecks(index));
}

/**
 * @param formulas 公式索引（formula 題組才用得到；沒傳時 formula 題組回 null）
 * @param locale 分類與角色的名稱要用的語系（manifest 裡中英各一份）；沒傳就是中文
 */
export function resolveSet(
  index: HandoutManifestEntry,
  setId: string,
  picks: SetPicks,
  formulas?: readonly FormulaIndexEntry[],
  locale: Locale = 'zh-TW',
): ExamSet | null {
  const decks = sortedDecks(index);
  if (setId === 'all') return { id: setId, kind: 'all', deckIds: mainDecks(index).map((d) => d.id), questionIds: allQuestionIds(index) };
  const formulaId = formulaIdOfSet(setId);
  if (formulaId !== null) {
    const formula = formulas?.find((f) => f.id === formulaId);
    if (!formula) return null;
    const wanted = new Set(formula.questionIds);
    const ids = bankQuestionIds(index).filter((id) => wanted.has(id));
    const deckIds = decks.filter((d) => d.sections.some((s) => s.questionIds.some((id) => wanted.has(id)))).map((d) => d.id);
    return { id: setId, kind: 'formula', deckIds, questionIds: ids, title: formula.label, formulaId };
  }
  if (setId === 'wrong' || setId === 'unsure') {
    const picked = setId === 'wrong' ? picks.wrongIds : picks.unsureIds;
    const inBank = bankQuestionIds(index);
    const bank = new Set(inBank);
    const ordered = setId === 'wrong' ? picks.wrongOrder : undefined;
    const ids = ordered ? ordered.filter((id) => picked.has(id) && bank.has(id)) : inBank.filter((id) => picked.has(id));
    const deckIds = decks.filter((d) => d.sections.some((s) => s.questionIds.some((id) => picked.has(id)))).map((d) => d.id);
    return { id: setId, kind: setId, deckIds, questionIds: ids };
  }
  const group = index.groups?.find((g) => g.id === setId);
  if (group) {
    const picked = group.deckIds.map((id) => decks.find((d) => d.id === id)).filter((d): d is HandoutDeckEntry => d !== undefined);
    return {
      id: setId,
      kind: 'group',
      deckIds: picked.map((d) => d.id),
      questionIds: picked.flatMap((d) => d.sections.flatMap((s) => s.questionIds)),
      title: titleIn(group.title, locale),
      group,
    };
  }
  const role = index.roles?.find((r) => r.id === setId);
  if (role) {
    // 角色的題散在各份講義裡：照講義順序挑出屬於這個角色的，講義只載有這些題的
    const wanted = new Set(role.questionIds);
    const ids = bankQuestionIds(index).filter((id) => wanted.has(id));
    const deckIds = decks.filter((d) => d.sections.some((s) => s.questionIds.some((id) => wanted.has(id)))).map((d) => d.id);
    return { id: setId, kind: 'role', deckIds, questionIds: ids, title: titleIn(role.title, locale), role };
  }
  for (const d of decks) {
    if (d.id === setId) return { id: setId, kind: 'deck', deckIds: [d.id], questionIds: d.sections.flatMap((s) => s.questionIds), title: d.title, deck: d };
    const s = d.sections.find((x) => x.id === setId);
    if (s) return { id: setId, kind: 'section', deckIds: [d.id], questionIds: s.questionIds, title: s.title, deck: d };
  }
  return null;
}
