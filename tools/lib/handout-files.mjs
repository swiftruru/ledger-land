// 講義題庫的讀檔（08 的講義題庫一節）：只讀 content/handout/ 的 banks.json 與各題庫資料夾的 JSON，和 content-files.mjs 的 loadContentFiles 分開，
// 原創內容的 validateBundle、lock、coverage 與原創性檢查都不會看到它。資料夾不存在時回 null（還沒抽題的 repo 也能建置）。
// 題庫可以有好幾個（2026-11-29 起）：banks.json 列 ID 與順序，每個 ID 一個資料夾 content/handout/<bankId>/（decks.json、ids.json、questions.json，可選 formula-links.json）。
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  FormulaLinks,
  HANDOUT_BANKS_FILE,
  HANDOUT_DIR,
  HandoutBank,
  HandoutBanks,
  HandoutDecks,
  HandoutIds,
  handoutFiles,
  resolveFormulaLinks,
  validateFormulaLinks,
  validateHandout,
  validateHandoutBanks,
} from '@ledgerland/content-schema';
import { ROOT, readJson } from './fs.mjs';

export { HANDOUT_DIR };

/** 預設的題庫（--bank 沒給時） */
export const DEFAULT_BANK = 'midterm';

/** 一個題庫的絕對路徑 */
export function bankPaths(bankId) {
  const rel = handoutFiles(bankId);
  return {
    decks: join(ROOT, rel.decks),
    ids: join(ROOT, rel.ids),
    bank: join(ROOT, rel.bank),
    links: join(ROOT, rel.links),
    dir: join(ROOT, HANDOUT_DIR, bankId),
  };
}

/**
 * 讀 banks.json 並檢查資料夾一一對應：每個列出的 ID 要有資料夾，content/handout/ 底下沒列出的資料夾要報錯。
 * banks.json 不存在時回 null（還沒有講義題庫）。形狀不對、資料夾對不上時丟 Error。
 * @returns {string[] | null}
 */
export function loadBankIds() {
  const banksPath = join(ROOT, HANDOUT_BANKS_FILE);
  if (!existsSync(banksPath)) return null;
  const parsed = HandoutBanks.safeParse(readJson(banksPath));
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `${i.path.map(String).join('.') || '(root)'}：${i.message}`);
    throw new Error(`${HANDOUT_BANKS_FILE} 形狀不對：\n  ${lines.join('\n  ')}`);
  }
  const ids = parsed.data.banks;
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (dup.length) throw new Error(`${HANDOUT_BANKS_FILE} 的題庫 ID 重複：${[...new Set(dup)].join('、')}`);
  const dir = join(ROOT, HANDOUT_DIR);
  const folders = readdirSync(dir).filter((name) => statSync(join(dir, name)).isDirectory());
  const missing = ids.filter((id) => !folders.includes(id));
  if (missing.length) throw new Error(`${HANDOUT_BANKS_FILE} 列了題庫 ${missing.join('、')}，但 ${HANDOUT_DIR}/ 裡沒有這些資料夾`);
  const unlisted = folders.filter((name) => !ids.includes(name));
  if (unlisted.length) throw new Error(`${HANDOUT_DIR}/ 裡的資料夾 ${unlisted.join('、')} 沒有列在 ${HANDOUT_BANKS_FILE}（要列進去，或移走）`);
  return ids;
}

/**
 * 讀一個題庫的四個檔案（不驗證）
 * @param {string} bankId
 * @returns {{ decks: any; ids: any; bank: any; links: any }} links：講義對照檔 formula-links.json（2026-11-07），沒有時是空的 { links: [] }
 */
export function loadHandoutFiles(bankId) {
  const paths = bankPaths(bankId);
  const names = { decks: 'decks.json', ids: 'ids.json', bank: 'questions.json' };
  for (const [key, name] of Object.entries(names)) if (!existsSync(paths[key])) throw new Error(`${HANDOUT_DIR}/${bankId}/ 少了 ${name}`);
  return {
    decks: readJson(paths.decks),
    ids: readJson(paths.ids),
    bank: readJson(paths.bank),
    links: existsSync(paths.links) ? readJson(paths.links) : { links: [] },
  };
}

/**
 * 全部題庫 ids.json 的值（hq_ ID）聯集：配新 ID 時避開，跨題庫不能撞
 * @returns {Set<string>}
 */
export function loadAllHandoutIds() {
  const taken = new Set();
  for (const bankId of loadBankIds() ?? []) {
    const path = bankPaths(bankId).ids;
    if (!existsSync(path)) continue;
    for (const id of Object.values(readJson(path))) taken.add(id);
  }
  return taken;
}

/**
 * @typedef {{ id: string; decks: any; ids: any; bank: any; links: any; resolvedLinks: import('@ledgerland/content-schema').ResolvedFormulaLink[] }} LoadedBank
 */

/**
 * 讀檔加驗證：逐題庫跑 validateHandout 與對照檔檢查，再跑跨題庫的 validateHandoutBanks（hq_ ID 不重複）。
 * 有錯就回 issues（和 validateBundle 同一種形狀），沒有講義題庫（content/handout/ 或 banks.json 不存在）時 handouts 是 null。
 * formulaIds 是 content/formulas/ 的全部 ID（含草稿），有給才檢查對照檔；一個題庫的三個主檔有錯時不檢查它的對照檔。
 * 通過時每個題庫的 resolvedLinks 是換成 hq_ ID 的對照（建置用）。順序依 banks.json。
 * @param {{ formulaIds?: ReadonlySet<string> }} [options]
 * @returns {{ handouts: LoadedBank[] | null; issues: import('@ledgerland/content-schema').ContentIssue[] }}
 */
export function loadHandout(options = {}) {
  if (!existsSync(join(ROOT, HANDOUT_DIR))) return { handouts: null, issues: [] };
  const bankIds = loadBankIds();
  if (bankIds === null) return { handouts: null, issues: [] };
  /** @type {import('@ledgerland/content-schema').ContentIssue[]} */
  const issues = [];
  /** @type {LoadedBank[]} */
  const handouts = [];
  for (const bankId of bankIds) {
    const files = loadHandoutFiles(bankId);
    const own = validateHandout(files.decks, files.ids, files.bank, bankId);
    /** @type {import('@ledgerland/content-schema').ResolvedFormulaLink[]} */
    let resolvedLinks = [];
    if (own.length === 0) {
      const decks = HandoutDecks.parse(files.decks);
      const ids = HandoutIds.parse(files.ids);
      const bank = HandoutBank.parse(files.bank);
      own.push(...validateFormulaLinks(files.links, decks, ids, bank, options.formulaIds ?? new Set(), bankId));
      if (own.length === 0) resolvedLinks = resolveFormulaLinks(FormulaLinks.parse(files.links), decks, ids, bank);
    }
    issues.push(...own);
    handouts.push({ id: bankId, ...files, resolvedLinks });
  }
  issues.push(...validateHandoutBanks(handouts.map((h) => ({ id: h.id, ids: typeof h.ids === 'object' && h.ids !== null ? h.ids : {} }))));
  return { handouts, issues };
}

/**
 * 命令列的 --bank <id>：預設 midterm；要在 banks.json 裡
 * @param {string[]} argv
 * @returns {string}
 */
export function bankArg(argv) {
  const i = argv.indexOf('--bank');
  const bank = i >= 0 ? argv[i + 1] : DEFAULT_BANK;
  if (!bank || bank.startsWith('--')) throw new Error('--bank 後面要接題庫 ID');
  const known = loadBankIds();
  if (known === null) throw new Error(`${HANDOUT_BANKS_FILE} 不存在，先建立題庫清單`);
  if (!known.includes(bank)) throw new Error(`題庫 ${bank} 不在 ${HANDOUT_BANKS_FILE} 裡（有：${known.join('、')}）`);
  return bank;
}
