// 講義題庫的組裝（08 的講義題庫一節，2026-11-08 抽出來給兩個寫入者共用）：handout-extract.mjs（pptx 講義）與 handout-import.mjs（CSV 講義）
// 各自把來源解析成「紀錄」，這裡負責套整份講義的預設原因、配 ID、依上一版算 rev 與 answerRev、組成題目、合併回 <bankId>/questions.json。純函式：不讀檔不寫檔。
// 收不收只看 HANDOUT_EXCLUSION_RULES（content-schema），不另外寫 if。
//
// 一筆紀錄 Rec：{ deck（decks.json 的那一份）, slide（pptx 是投影片號、CSV 是資料列號）, question（topic、scenario、question、options、answer、explanation）,
//   idKey（ids.json 的鍵：pptx 是 d1:16、CSV 是 d4:k<雜湊>）, key?（CSV 的題才有，寫進題目的 key 欄位）, exclusion（null 或 { reason, note?, relatedKeys }）}
import { HANDOUT_EXCLUSION_RULES, generateId, handoutSourceOf } from '@ledgerland/content-schema';

/** @typedef {{ reason: string; note?: string; relatedKeys: string[] }} Exclusion */
/** @typedef {{ deck: any; slide: number; question: any; idKey: string; key?: string; exclusion: Exclusion | null; sectionId?: string }} Rec */

/** 一題的正規化文字（算 rev 用，不含答案與 rev 欄位） */
export const textKey = (q) => JSON.stringify([q.topic, q.scenario, q.question, q.options.map((o) => [o.letter, o.text]), q.explanation]);
export const answerKey = (q) => q.answer.join('/');

/**
 * 套整份題庫的預設原因（decks.json 的 defaultReason，2026-11-29）：pptx 講義裡不在該講義 keep 清單、也還沒有排除（人工或自動偵測的答案衝突）的題，
 * 一律標成 defaultReason（不帶 note）。沒有 defaultReason 時什麼都不做。回傳套上的紀錄數；會改 records 裡的 exclusion。
 * 要在人工排除之後、配 ID 之前呼叫。CSV 講義的題不套（列號會變，沒有 keep）。
 * @param {Rec[]} records
 * @param {{ defaultReason?: string; decks: { id: string; keep?: number[]; source?: string }[] }} decks
 */
export function applyDefaultReason(records, decks) {
  const reason = decks.defaultReason;
  if (reason === undefined) return 0;
  const keepOf = new Map(decks.decks.map((d) => [d.id, new Set(d.keep ?? [])]));
  let n = 0;
  for (const rec of records) {
    if (handoutSourceOf(rec.deck) === 'csv' || rec.exclusion) continue;
    if (keepOf.get(rec.deck.id)?.has(rec.slide)) continue;
    rec.exclusion = { reason, relatedKeys: [] };
    n += 1;
  }
  return n;
}

/**
 * 配 ID：鍵第一次出現時才產生，之後永不改變；回傳新產生的鍵。會改 ids。
 * @param {Rec[]} records
 * @param {Record<string, string>} ids
 * @param {() => number} [random]
 * @param {Iterable<string>} [taken] 已經用掉的 hq_ ID（預設是這份 ids 的值；多題庫時傳全部題庫的聯集，跨題庫不能撞）
 */
export function assignIds(records, ids, random = Math.random, taken = Object.values(ids)) {
  const newKeys = [];
  const used = new Set([...taken, ...Object.values(ids)]);
  for (const rec of records) {
    if (ids[rec.idKey]) continue;
    let id = generateId('handoutQuestion', random);
    while (used.has(id)) id = generateId('handoutQuestion', random);
    ids[rec.idKey] = id;
    used.add(id);
    newKeys.push(rec.idKey);
  }
  return newKeys;
}

/**
 * 紀錄組成題目：rev 與 answerRev 依上一版（同 ID）的差異遞增；status 由 exclusion 決定；exclusion.related 經 ids 換成 hq_ ID。
 * @param {Rec[]} records 已配好 ID
 * @param {Record<string, string>} ids
 * @param {Map<string, any>} previousById 上一版 questions.json 的題目，依 ID
 * @param {(rec: Rec) => string} sectionIdOf
 */
export function buildQuestions(records, ids, previousById, sectionIdOf) {
  return records.map((rec) => {
    const id = ids[rec.idKey];
    if (!id) throw new Error(`handout：${rec.idKey} 還沒有 ID`);
    const prev = previousById.get(id);
    const draft = rec.question;
    let rev = 1;
    let answerRev = 1;
    let revKind = 'text';
    if (prev) {
      rev = prev.rev;
      answerRev = prev.answerRev;
      revKind = prev.revKind;
      const textChanged = textKey(prev) !== textKey(draft);
      const answerChanged = answerKey(prev) !== answerKey(draft);
      if (textChanged || answerChanged) rev += 1;
      if (answerChanged) {
        answerRev += 1;
        revKind = 'answer';
      } else if (textChanged) revKind = 'text';
    }
    /** @type {Record<string, any>} */
    const out = {
      id,
      rev,
      revKind,
      answerRev,
      deck: rec.deck.id,
      section: sectionIdOf(rec),
      slide: rec.slide,
      ...(rec.key ? { key: rec.key } : {}),
      topic: draft.topic,
      scenario: draft.scenario,
      question: draft.question,
      options: draft.options,
      answer: draft.answer,
      explanation: draft.explanation,
      status: rec.exclusion && !HANDOUT_EXCLUSION_RULES[rec.exclusion.reason].included ? 'excluded' : 'included',
    };
    if (rec.exclusion) {
      out.exclusion = {
        reason: rec.exclusion.reason,
        ...(rec.exclusion.note ? { note: rec.exclusion.note } : {}),
        related: rec.exclusion.relatedKeys.map((k) => ids[k]).filter((x) => x !== undefined),
      };
    }
    return out;
  });
}

/**
 * 合併回題庫：上一版裡「不是這次重建的講義」的題原樣保留，加上這次組好的題，依講義 order 再 slide 排序；整份有變時 rev 加 1。
 * @param {any | null} previous 上一版 questions.json
 * @param {any} decks decks.json
 * @param {Set<string>} rebuiltDecks 這次重建的講義 ID
 * @param {any[]} questions 這次組好的題
 * @param {string} bankId 題庫 ID（banks.json 與資料夾名）
 * @returns {{ bank: any; changed: boolean }}
 */
export function mergeBank(previous, decks, rebuiltDecks, questions, bankId) {
  if (typeof bankId !== 'string') throw new Error('mergeBank：要給題庫 ID');
  const orderOf = new Map(decks.decks.map((d) => [d.id, d.order]));
  const kept = (previous?.questions ?? []).filter((q) => !rebuiltDecks.has(q.deck) && orderOf.has(q.deck));
  const all = [...kept, ...questions].sort((a, b) => (orderOf.get(a.deck) ?? 0) - (orderOf.get(b.deck) ?? 0) || a.slide - b.slide);
  const bank = { id: bankId, rev: previous?.rev ?? 1, title: decks.title, questions: all };
  const changed = previous === null || JSON.stringify(previous) !== JSON.stringify(bank);
  if (changed && previous !== null) bank.rev = previous.rev + 1;
  return { bank, changed };
}

/**
 * 一份講義這次和上一版的差異（報告用）：新增、文字改版、答案改版、移除、無變動
 * @param {any[]} previousQuestions 上一版這份講義的題
 * @param {any[]} questions 這次這份講義的題
 */
export function diffDeck(previousQuestions, questions) {
  const prevById = new Map(previousQuestions.map((q) => [q.id, q]));
  const nowIds = new Set(questions.map((q) => q.id));
  /** @type {Record<'new' | 'text' | 'answer' | 'removed' | 'unchanged', any[]>} */
  const out = { new: [], text: [], answer: [], removed: [], unchanged: [] };
  for (const q of questions) {
    const prev = prevById.get(q.id);
    if (!prev) out.new.push(q);
    else if (q.answerRev !== prev.answerRev) out.answer.push(q);
    else if (q.rev !== prev.rev) out.text.push(q);
    else out.unchanged.push(q);
  }
  for (const q of previousQuestions) if (!nowIds.has(q.id)) out.removed.push(q);
  return out;
}
