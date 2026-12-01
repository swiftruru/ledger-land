// 題庫層的共用工具（features/exam/bank.ts，2026-11-29）：一輪與偏好的鍵（期中考不加前綴）、路徑、用題庫的題目 ID 過濾紀錄、一題在哪個題庫
import { describe, expect, it } from 'vitest';
import { bankAttempts, bankOfQuestion, bankPath, bankStates, MIDTERM_BANK, prefKey, runKey } from '../src/features/exam/bank.ts';
import type { ExamAttempt, QuestionState } from '../src/features/exam/db.ts';
import type { HandoutManifestEntry } from '../src/lib/content.ts';

const bank = (id: string, decks: { id: string; order: number; questionIds: string[] }[]): HandoutManifestEntry =>
  ({
    id,
    title: id,
    rev: 1,
    questionCount: decks.reduce((n, d) => n + d.questionIds.length, 0),
    decks: decks.map((d) => ({
      id: d.id,
      order: d.order,
      code: d.id,
      title: d.id,
      questionCount: d.questionIds.length,
      file: `x/${d.id}.json`,
      sections: [{ id: `${d.id}s1`, title: 's', questionIds: d.questionIds }],
    })),
    review: { excluded: 0, check: 0, file: 'x/review.json' },
  }) as HandoutManifestEntry;
const midterm = bank('midterm', [
  { id: 'd1', order: 1, questionIds: ['hq_a1', 'hq_a2'] },
  { id: 'd2', order: 2, questionIds: ['hq_b1'] },
]);
const final = bank('final', [{ id: 'd1', order: 1, questionIds: ['hq_f1'] }]);
/** 期末再加一份 featured 的講義（期中考複習，2026-12-01）：不算進「全部」，但紀錄要留 */
const starred: HandoutManifestEntry = {
  ...final,
  decks: [...final.decks, { ...final.decks[0]!, id: 'd19', order: 0, featured: true, sections: [{ id: 'd19s1', title: 's', questionIds: ['hq_m1'] }] }],
};
const state = (questionId: string): QuestionState => ({
  questionId,
  answerRev: 1,
  seen: 1,
  correct: 1,
  wrong: 0,
  lastCorrect: true,
  lastAt: '2026-11-29T10:00:00+08:00',
  streak: 1,
});
const attempt = (questionId: string): ExamAttempt => ({
  id: `r-${questionId}`,
  questionId,
  rev: 1,
  answerRev: 1,
  setId: 'all',
  chosen: 'A',
  correct: true,
  at: '2026-11-29T10:00:00+08:00',
});

describe('bank：鍵與路徑', () => {
  it('期中考的一輪鍵與偏好鍵照舊（2026-11-29 之前的紀錄與偏好要相容）；其他題庫加前綴', () => {
    expect(MIDTERM_BANK).toBe('midterm');
    expect(runKey('midterm', 'all:handout')).toBe('all:handout');
    expect(runKey('midterm', 'mock')).toBe('mock');
    expect(runKey('final', 'all:handout')).toBe('final:all:handout');
    expect(runKey('final', 'mock')).toBe('final:mock');
    expect(prefKey('midterm', 'll:exam-mock')).toBe('ll:exam-mock');
    expect(prefKey('midterm', 'll:exam-browse-pos')).toBe('ll:exam-browse-pos');
    expect(prefKey('final', 'll:exam-mock')).toBe('ll:exam-final-mock');
    expect(prefKey('final', 'll:exam-browse-pos')).toBe('ll:exam-final-browse-pos');
  });
  it('路徑帶題庫、結尾斜線由呼叫端給', () => {
    expect(bankPath('midterm', '/')).toBe('/exam/midterm/');
    expect(bankPath('final', '/mock/')).toBe('/exam/final/mock/');
    expect(bankPath('final', '/all/?order=random')).toBe('/exam/final/all/?order=random');
  });
});

describe('bank：過濾紀錄與反查題庫', () => {
  it('bankStates 與 bankAttempts 只留這個題庫的題（紀錄是全裝置一份）', () => {
    const states = new Map(['hq_a1', 'hq_b1', 'hq_f1', 'hq_zz'].map((id) => [id, state(id)]));
    expect([...bankStates(states, midterm).keys()]).toEqual(['hq_a1', 'hq_b1']);
    expect([...bankStates(states, final).keys()]).toEqual(['hq_f1']);
    const attempts = ['hq_f1', 'hq_a2', 'hq_zz'].map(attempt);
    expect(bankAttempts(attempts, midterm).map((a) => a.questionId)).toEqual(['hq_a2']);
    expect(bankAttempts(attempts, final).map((a) => a.questionId)).toEqual(['hq_f1']);
  });
  it('featured 的講義的題（2026-12-01）一樣是這個題庫的：bankStates、bankAttempts 留著、bankOfQuestion 查得到', () => {
    const states = new Map(['hq_f1', 'hq_m1', 'hq_a1'].map((id) => [id, state(id)]));
    expect([...bankStates(states, starred).keys()]).toEqual(['hq_f1', 'hq_m1']);
    expect(bankAttempts(['hq_m1', 'hq_a1'].map(attempt), starred).map((a) => a.questionId)).toEqual(['hq_m1']);
    expect(bankOfQuestion([midterm, starred], 'hq_m1')).toBe('final');
  });
  it('bankOfQuestion：一題在哪個題庫，都沒有回 null', () => {
    expect(bankOfQuestion([midterm, final], 'hq_b1')).toBe('midterm');
    expect(bankOfQuestion([midterm, final], 'hq_f1')).toBe('final');
    expect(bankOfQuestion([midterm, final], 'hq_zz')).toBeNull();
    expect(bankOfQuestion([], 'hq_a1')).toBeNull();
  });
});
