// 題庫層（2026-11-29；08 的講義題庫一節、02 第 1.1 節）：苦練區從「期中考一個題庫」變成 /exam/<題庫>/ 底下各一套一模一樣的頁面，
// 期中考是 midterm、期末考是 final。這裡是各頁共用的純函式：一輪與偏好的鍵（期中考不加前綴，既有的紀錄與偏好照舊有效）、
// 路徑、把全裝置的紀錄過濾成某個題庫的（ledgerland-exam 是一份，題目 ID 全站唯一，所以用題庫的題目 ID 集合過濾就好；資料庫不升版本）。
import type { HandoutManifestEntry } from '../../lib/content.ts';
import type { ExamAttempt, QuestionState } from './db.ts';
import { bankQuestionIds } from './sets.ts';

/** 期中考題庫的 ID：它的一輪鍵、偏好鍵與徽章 ID 都不帶題庫前綴（2026-11-29 之前只有這一個題庫，紀錄要相容） */
export const MIDTERM_BANK = 'midterm';

/** runs store 的鍵：期中考照舊（all:handout、mock…），其他題庫加前綴（final:all:handout、final:mock） */
export const runKey = (bank: string, key: string): string => (bank === MIDTERM_BANK ? key : `${bank}:${key}`);

/** localStorage 的偏好鍵（prefs.ts 的 ll:exam-mock、ll:exam-browse-pos）：期中考回原鍵，其他題庫是 ll:exam-<題庫>-mock 這種 */
export const prefKey = (bank: string, base: string): string => (bank === MIDTERM_BANK ? base : base.replace(/^ll:exam-/, `ll:exam-${bank}-`));

/** 不含語系的路徑：bankPath('final', '/mock/') 是 /exam/final/mock/ */
export const bankPath = (bank: string, p: string): string => `/exam/${bank}${p}`;

// 整個題庫的題（含 featured 的講義，2026-12-01）：紀錄不分「全部」與期中考複習，一題只要在這個題庫裡就留
const idSetOf = (index: HandoutManifestEntry): ReadonlySet<string> => new Set(bankQuestionIds(index));

/** 只留這個題庫的題的累計紀錄 */
export function bankStates(states: ReadonlyMap<string, QuestionState>, index: HandoutManifestEntry): Map<string, QuestionState> {
  const ids = idSetOf(index);
  return new Map([...states].filter(([id]) => ids.has(id)));
}

/** 只留這個題庫的題的作答明細（練習紀錄頁） */
export function bankAttempts(attempts: readonly ExamAttempt[], index: HandoutManifestEntry): ExamAttempt[] {
  const ids = idSetOf(index);
  return attempts.filter((a) => ids.has(a.questionId));
}

/** 一題在哪個題庫（公式頁連到苦練時用）；都沒有回 null */
export function bankOfQuestion(banks: readonly HandoutManifestEntry[], questionId: string): string | null {
  for (const b of banks) if (b.decks.some((d) => d.sections.some((s) => s.questionIds.includes(questionId)))) return b.id;
  return null;
}
