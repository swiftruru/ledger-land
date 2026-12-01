// 期中考苦練的狀態機、題組與統計（features/exam/run.ts、sets.ts、stats.ts）：純函式，題目是自己編的
import { describe, expect, it } from 'vitest';
import type { HandoutManifestEntry, HandoutQuestionSnapshot } from '../src/lib/content.ts';
import type { QuestionState } from '../src/features/exam/db.ts';
import {
  answerOf,
  checkAnswer,
  chosenCount,
  comesAgain,
  currentQuestionId,
  currentSlot,
  isRetrySlot,
  questionOf,
  requeueWrong,
  RETRY_GAP,
  RETRY_MAX,
  gotoQuestion,
  isExpired,
  isMock,
  remainingSeconds,
  selectMock,
  submitRun,
  usedSeconds,
  isCorrectChoice,
  isFinished,
  nextQuestion,
  restoreRun,
  runWithin,
  selectAnswer,
  shuffleIds,
  startRun,
  summarise,
} from '../src/features/exam/run.ts';
import { allQuestionIds, bankQuestionIds, isDynamicSet, isSetId, mainDecks, resolveSet } from '../src/features/exam/sets.ts';
import { isMastered, MASTERY_STREAK, picksOf, statsOf, unsureIdsOf, wrongIdsOf } from '../src/features/exam/stats.ts';
import {
  DEFAULT_MOCK_SETTINGS,
  defaultMockSecondsFor,
  defaultMockSettingsFor,
  encodeMockSettings,
  limitOf,
  parseCount,
  parseMockSettings,
  parseSeconds,
} from '../src/features/exam/options.ts';

const q = (id: string, answer: string[] = ['B'], rev = 1, answerRev = 1): HandoutQuestionSnapshot => ({
  id,
  rev,
  revKind: 'text',
  answerRev,
  deck: 'd1',
  section: 'd1s1',
  slide: 1,
  topic: `主題 ${id}`,
  scenario: '情境。',
  question: '問題？',
  options: [
    { letter: 'A', text: '甲' },
    { letter: 'B', text: '乙' },
    { letter: 'C', text: '丙' },
  ],
  answer: answer as ('A' | 'B' | 'C')[],
  explanation: '解析。',
});
const Q = [q('hq_aaaaaaa1'), q('hq_aaaaaaa2', ['A']), q('hq_aaaaaaa3', ['B', 'C'])];
const fixedRandom = () => 0.5;

describe('run', () => {
  it('講義順序不限題數；隨機依注入的亂數排序並可限題數', () => {
    const a = startRun({ key: 'all:handout', questions: Q, order: 'handout', bankRev: 1, random: fixedRandom, now: '2026-11-04T00:00:00Z' });
    expect(a.questionIds).toEqual(Q.map((x) => x.id));
    expect(a.runId).toHaveLength(10);
    const b = startRun({ key: 'all:random', questions: Q, order: 'random', bankRev: 1, limit: 2, random: fixedRandom });
    expect(b.questionIds).toHaveLength(2);
    expect(shuffleIds(['1', '2', '3', '4'], fixedRandom)).toEqual(['1', '4', '2', '3']);
  });

  it('選、確認、下一題；確認後不能改；最後一題之後完成；任一正確', () => {
    let r = startRun({ key: 'k', questions: Q, order: 'handout', bankRev: 1 });
    expect(checkAnswer(r, Q[0]!.id, Q[0]!.answer)).toBe(r); // 還沒選
    r = selectAnswer(r, Q[0]!.id, 'A');
    r = checkAnswer(r, Q[0]!.id, Q[0]!.answer);
    expect(answerOf(r, Q[0]!.id)).toEqual({ chosen: 'A', checked: true, correct: false });
    expect(selectAnswer(r, Q[0]!.id, 'B')).toBe(r);
    r = nextQuestion(r);
    expect(r.index).toBe(1);
    r = checkAnswer(selectAnswer(r, Q[1]!.id, 'A'), Q[1]!.id, Q[1]!.answer);
    r = nextQuestion(r);
    r = checkAnswer(selectAnswer(r, Q[2]!.id, 'C'), Q[2]!.id, Q[2]!.answer);
    expect(answerOf(r, Q[2]!.id).correct).toBe(true);
    expect(isFinished(r)).toBe(false);
    r = nextQuestion(r, '2026-11-04T01:00:00Z');
    expect(isFinished(r)).toBe(true);
    expect(r.finishedAt).toBe('2026-11-04T01:00:00Z');
    expect(summarise(r)).toEqual({ total: 3, answered: 3, correct: 2, wrongIds: [Q[0]!.id], unanswered: 0, retried: 0, fixedIds: [] });
    expect(isCorrectChoice(['B', 'C'], 'B')).toBe(true);
    expect(isCorrectChoice(['B'], null)).toBe(false);
  });

  it('runWithin：一輪的每一格（含答錯後再出現的格子）都在集合裡才算；空的一輪算在裡面（2026-12-01，首頁判斷存下來的「全部」一輪）', () => {
    const r = startRun({ key: 'k', questions: Q, order: 'handout', bankRev: 1 });
    const ids = new Set(Q.map((x) => x.id));
    expect(runWithin(r, ids)).toBe(true);
    const again = { ...r, questionIds: [Q[0]!.id, Q[1]!.id, `${Q[0]!.id}~2`, Q[2]!.id] };
    expect(runWithin(again, ids)).toBe(true);
    expect(runWithin(again, new Set([Q[1]!.id, Q[2]!.id]))).toBe(false);
    expect(runWithin({ ...r, questionIds: [Q[0]!.id, 'hq_zzzzzzzz'] }, ids)).toBe(false);
    expect(runWithin({ ...r, questionIds: [] }, new Set())).toBe(true);
  });

  it('還原：題目不見了整輪重來；rev 變了的題作廢重答並退到第一個沒確認的題', () => {
    let r = startRun({ key: 'k', questions: Q, order: 'handout', bankRev: 1 });
    r = nextQuestion(checkAnswer(selectAnswer(r, Q[0]!.id, 'B'), Q[0]!.id, Q[0]!.answer));
    r = nextQuestion(checkAnswer(selectAnswer(r, Q[1]!.id, 'A'), Q[1]!.id, Q[1]!.answer));
    expect(r.index).toBe(2);
    const same = restoreRun(r, new Map(Q.map((x) => [x.id, x])));
    expect(same?.run).toEqual(r);
    const revisedQ = [q('hq_aaaaaaa1', ['C'], 2, 2), Q[1]!, Q[2]!];
    const restored = restoreRun(r, new Map(revisedQ.map((x) => [x.id, x])));
    expect(restored?.revised).toEqual([Q[0]!.id]);
    expect(restored?.run.index).toBe(0);
    expect(restored?.run.answers[Q[0]!.id]).toBeUndefined();
    expect(restored?.run.answers[Q[1]!.id]?.checked).toBe(true);
    expect(restoreRun(r, new Map(Q.slice(1).map((x) => [x.id, x])))).toBeNull();
  });
});

describe('答錯的題排回同一輪（run.ts 的 requeueWrong）', () => {
  const many = Array.from({ length: 8 }, (_, i) => q(`hq_cccccc${String(i).padStart(2, '0')}`));
  const ids = many.map((x) => x.id);
  /** 作答現在這一格（對或錯）並排回，再到下一格 */
  const answer = (r: ReturnType<typeof startRun>, correct: boolean) => {
    const slot = currentSlot(r)!;
    const checked = checkAnswer(selectAnswer(r, slot, correct ? 'B' : 'A'), slot, ['B']);
    return nextQuestion(requeueWrong(checked, slot));
  };

  it('答錯的題隔 RETRY_GAP 題再出現；後面不夠就排在最後；答對的不排', () => {
    let r = startRun({ key: 'k', questions: many, order: 'handout', bankRev: 1 });
    r = answer(r, true);
    expect(r.questionIds).toEqual(ids);
    r = answer(r, false); // 第 2 題（index 1）答錯
    expect(RETRY_GAP).toBe(3);
    expect(r.questionIds).toEqual([ids[0], ids[1], ids[2], ids[3], ids[4], `${ids[1]}~2`, ids[5], ids[6], ids[7]]);
    expect(isRetrySlot(r.questionIds[5]!)).toBe(true);
    expect(questionOf(r.questionIds[5]!)).toBe(ids[1]);
    expect(comesAgain(r, ids[1]!)).toBe(true);
    expect(comesAgain(r, ids[0]!)).toBe(false);
    // 走到再出現的那一格：題目 ID 是原來那一題，格子不同
    r = answer(answer(answer(r, true), true), true);
    expect(currentSlot(r)).toBe(`${ids[1]}~2`);
    expect(currentQuestionId(r)).toBe(ids[1]);
    expect(answerOf(r, currentSlot(r)!)).toEqual({ chosen: null, checked: false });
    // 再出現時答對：不再排
    r = answer(r, true);
    expect(r.questionIds).toHaveLength(9);
    expect(comesAgain(r, ids[1]!)).toBe(false);
    // 倒數第 2 題答錯：後面只剩 1 題，排在最後
    r = answer(r, true);
    r = answer(r, false);
    expect(r.questionIds.slice(-2)).toEqual([ids[7], `${ids[6]}~2`]);
    // 最後一題答錯：排在它後面
    r = answer(r, false);
    expect(r.questionIds.slice(-3)).toEqual([ids[7], `${ids[6]}~2`, `${ids[7]}~2`]);
  });

  it('同一題一輪最多再出現 RETRY_MAX 次；重複呼叫不會多排；沒確認、模擬考、練完的一輪都不排', () => {
    expect(RETRY_MAX).toBe(2);
    const one = [many[0]!];
    let r = startRun({ key: 'k', questions: one, order: 'handout', bankRev: 1 });
    const fresh = r;
    expect(requeueWrong(r, ids[0]!)).toBe(r); // 還沒確認
    r = checkAnswer(selectAnswer(r, ids[0]!, 'A'), ids[0]!, ['B']);
    r = requeueWrong(r, ids[0]!);
    expect(r.questionIds).toEqual([ids[0], `${ids[0]}~2`]);
    expect(requeueWrong(r, ids[0]!)).toBe(r); // 已經排過
    r = answer(nextQuestion(r), false);
    expect(r.questionIds).toEqual([ids[0], `${ids[0]}~2`, `${ids[0]}~3`]);
    r = answer(r, false); // 第三次還錯：不再排，這一輪結束
    expect(r.questionIds).toHaveLength(3);
    expect(isFinished(r)).toBe(true);
    expect(requeueWrong(r, `${ids[0]}~3`)).toBe(r);
    expect(summarise(r)).toEqual({ total: 1, answered: 1, correct: 0, wrongIds: [ids[0]], unanswered: 0, retried: 2, fixedIds: [] });
    const mock = submitRun(startRun({ key: 'mock', questions: one, order: 'random', bankRev: 1, mode: 'mock' }), new Map(one.map((x) => [x.id, x])));
    expect(requeueWrong(mock, ids[0]!)).toBe(mock);
    expect(requeueWrong(fresh, 'hq_nothere1')).toBe(fresh);
  });

  it('成績以題為單位：再出現的不算進題數與第一次答對，另外數加練幾次與訂正成功的題', () => {
    let r = startRun({ key: 'k', questions: many.slice(0, 3), order: 'handout', bankRev: 1 });
    r = answer(r, false); // 第 1 題錯，排在最後（後面只有 2 題）
    r = answer(r, true);
    r = answer(r, false); // 第 3 題錯，排在最後
    expect(r.questionIds).toEqual([ids[0], ids[1], ids[2], `${ids[0]}~2`, `${ids[2]}~2`]);
    r = answer(r, true); // 第 1 題訂正成功
    expect(summarise(r)).toEqual({ total: 3, answered: 3, correct: 1, wrongIds: [ids[0], ids[2]], unanswered: 0, retried: 1, fixedIds: [ids[0]] });
    r = answer(r, false); // 第 3 題又錯，再排一次
    r = answer(r, true);
    expect(isFinished(r)).toBe(true);
    expect(summarise(r)).toEqual({ total: 3, answered: 3, correct: 1, wrongIds: [ids[0], ids[2]], unanswered: 0, retried: 3, fixedIds: [ids[0], ids[2]] });
  });

  it('還原：之前存的一輪（沒有再出現的格子）照常；排回的格子留著；改版的題連再出現的格子一起拿掉', () => {
    const bank = new Map(many.map((x) => [x.id, x]));
    let r = startRun({ key: 'k', questions: many, order: 'handout', bankRev: 1 });
    r = answer(r, false); // 第 1 題錯，排到第 5 格
    r = answer(r, true);
    expect(r.index).toBe(2);
    const same = restoreRun(r, bank);
    expect(same?.run).toEqual(r);
    expect(same?.revised).toEqual([]);
    // 第 1 題改版：作答作廢、再出現的格子拿掉、退回第 1 題
    const revisedBank = new Map(bank).set(ids[0]!, q(ids[0]!, ['C'], 2, 2));
    const restored = restoreRun(r, revisedBank);
    expect(restored?.revised).toEqual([ids[0]]);
    expect(restored?.run.questionIds).toEqual(ids);
    expect(restored?.run.index).toBe(0);
    expect(restored?.run.answers[ids[0]!]).toBeUndefined();
    expect(restored?.run.answers[ids[1]!]?.checked).toBe(true);
    // 再出現的那一格已經答過之後才改版：那一格的作答也拿掉，只列一次
    let later = answer(answer(r, true), true);
    expect(currentSlot(later)).toBe(`${ids[0]}~2`);
    later = answer(later, true);
    const again = restoreRun(later, revisedBank);
    expect(again?.revised).toEqual([ids[0]]);
    expect(again?.run.questionIds).toEqual(ids);
    expect(again?.run.answers[`${ids[0]}~2`]).toBeUndefined();
    expect(again?.run.index).toBe(0);
    // 題目不在題庫裡了：整輪重來
    expect(restoreRun(r, new Map(many.slice(1).map((x) => [x.id, x])))).toBeNull();
  });
});

const index: HandoutManifestEntry = {
  id: 'midterm',
  title: '題庫',
  rev: 1,
  questionCount: 3,
  decks: [
    {
      id: 'd2',
      order: 2,
      code: '0-2',
      title: '第二份',
      questionCount: 1,
      sections: [{ id: 'd2s1', title: '段', questionIds: ['hq_bbbbbbb1'] }],
      file: 'content/zh-TW/handout_d2.x.json',
    },
    {
      id: 'd1',
      order: 1,
      code: '0-1',
      title: '第一份',
      questionCount: 2,
      sections: [
        { id: 'd1s1', title: '段一', questionIds: ['hq_aaaaaaa1'] },
        { id: 'd1s2', title: '段二', questionIds: ['hq_aaaaaaa2'] },
      ],
      file: 'content/zh-TW/handout_d1.x.json',
    },
  ],
  review: { excluded: 0, check: 0, file: 'content/zh-TW/handout_review.x.json' },
};

/** 有 featured 的講義（期末那種的「期中考複習」，2026-12-01）：order 排最前面、不算進「全部」 */
const starred: HandoutManifestEntry = {
  ...index,
  id: 'final',
  questionCount: 4,
  decks: [
    ...index.decks,
    {
      id: 'd3',
      order: 0,
      code: '複習',
      title: '複習卷',
      questionCount: 1,
      source: 'csv',
      featured: true,
      sections: [{ id: 'd3s1', title: '複習卷', questionIds: ['hq_ccccccc1'] }],
      file: 'content/zh-TW/handout_d3.x.json',
    },
  ],
};

describe('sets 與 stats', () => {
  it('題組：全部依講義順序；講義；段；錯過的與不熟的只含這台裝置挑出來的題', () => {
    const none = { wrongIds: new Set<string>(), unsureIds: new Set<string>() };
    expect(allQuestionIds(index)).toEqual(['hq_aaaaaaa1', 'hq_aaaaaaa2', 'hq_bbbbbbb1']);
    expect(resolveSet(index, 'all', none)?.deckIds).toEqual(['d1', 'd2']);
    expect(resolveSet(index, 'd2', none)).toMatchObject({ kind: 'deck', deckIds: ['d2'], questionIds: ['hq_bbbbbbb1'], title: '第二份' });
    expect(resolveSet(index, 'd1s2', none)).toMatchObject({ kind: 'section', questionIds: ['hq_aaaaaaa2'], title: '段二' });
    const picks = { wrongIds: new Set(['hq_bbbbbbb1', 'hq_zzzzzzzz']), unsureIds: new Set(['hq_bbbbbbb1', 'hq_aaaaaaa2']) };
    expect(resolveSet(index, 'wrong', picks)).toMatchObject({ kind: 'wrong', deckIds: ['d2'], questionIds: ['hq_bbbbbbb1'] });
    expect(resolveSet(index, 'unsure', picks)).toMatchObject({ kind: 'unsure', deckIds: ['d1', 'd2'], questionIds: ['hq_aaaaaaa2', 'hq_bbbbbbb1'] });
    expect(resolveSet(index, 'd9', none)).toBeNull();
    for (const page of ['teacher', 'list', 'browse', 'mock']) expect(isSetId(page)).toBe(false);
    expect(isSetId('unsure')).toBe(true);
    expect(isSetId('d1s10')).toBe(true);
  });

  it('featured 的講義（2026-12-01）不算進「全部」：allQuestionIds 與 all 題組沒有它、bankQuestionIds 有；錯過的與不熟的可以含它的題；它自己的講義題組照舊', () => {
    const none = { wrongIds: new Set<string>(), unsureIds: new Set<string>() };
    expect(mainDecks(starred).map((d) => d.id)).toEqual(['d1', 'd2']);
    expect(allQuestionIds(starred)).toEqual(['hq_aaaaaaa1', 'hq_aaaaaaa2', 'hq_bbbbbbb1']);
    expect(bankQuestionIds(starred)).toEqual(['hq_ccccccc1', 'hq_aaaaaaa1', 'hq_aaaaaaa2', 'hq_bbbbbbb1']);
    expect(resolveSet(starred, 'all', none)).toMatchObject({ kind: 'all', deckIds: ['d1', 'd2'], questionIds: ['hq_aaaaaaa1', 'hq_aaaaaaa2', 'hq_bbbbbbb1'] });
    const picks = { wrongIds: new Set(['hq_ccccccc1', 'hq_aaaaaaa1']), unsureIds: new Set(['hq_ccccccc1']) };
    expect(resolveSet(starred, 'wrong', picks)).toMatchObject({ kind: 'wrong', deckIds: ['d3', 'd1'], questionIds: ['hq_ccccccc1', 'hq_aaaaaaa1'] });
    expect(resolveSet(starred, 'unsure', picks)).toMatchObject({ kind: 'unsure', deckIds: ['d3'], questionIds: ['hq_ccccccc1'] });
    expect(resolveSet(starred, 'd3', none)).toMatchObject({ kind: 'deck', deckIds: ['d3'], questionIds: ['hq_ccccccc1'], title: '複習卷' });
    // 沒有 featured 的題庫（期中那種）：全部就是整個題庫
    expect(bankQuestionIds(index)).toEqual(allQuestionIds(index));
    expect(mainDecks(index).map((d) => d.id)).toEqual(['d1', 'd2']);
  });

  it('分類題組（g1）：講義依類內的順序、段依原順序；沒有分類的題庫與不存在的類回 null', () => {
    const none = { wrongIds: new Set<string>(), unsureIds: new Set<string>() };
    const deck = (id: string, order: number, questionIds: string[]) => ({
      id,
      order,
      code: `1-${order}`,
      title: `講義${order}`,
      questionCount: questionIds.length,
      sections: [{ id: `${id}s1`, title: '整份', questionIds }],
      file: `content/zh-TW/handout_${id}.x.json`,
    });
    const grouped: HandoutManifestEntry = {
      ...index,
      id: 'final',
      questionCount: 4,
      decks: [deck('d1', 1, ['hq_g1111111']), deck('d2', 2, ['hq_g2222221', 'hq_g2222222']), deck('d3', 3, ['hq_g3333331'])],
      groups: [
        { id: 'g1', title: { 'zh-TW': '籌資', en: 'Financing' }, deckIds: ['d3', 'd1'], questionCount: 2 },
        { id: 'g2', title: { 'zh-TW': '進貨', en: 'Purchases' }, deckIds: ['d2'], questionCount: 2 },
      ],
    };
    expect(isSetId('g1')).toBe(true);
    expect(isSetId('g12')).toBe(true);
    expect(isSetId('g0')).toBe(false);
    expect(isSetId('g')).toBe(false);
    expect(isSetId('g1s1')).toBe(false);
    expect(isDynamicSet('g1')).toBe(false);
    // 類內的順序是 deckIds 的順序（d3 在 d1 前面），不是講義編號
    expect(resolveSet(grouped, 'g1', none)).toMatchObject({
      kind: 'group',
      deckIds: ['d3', 'd1'],
      questionIds: ['hq_g3333331', 'hq_g1111111'],
      title: '籌資',
      group: { id: 'g1', title: { 'zh-TW': '籌資', en: 'Financing' } },
    });
    // 英文站：標題用英文名稱；group 本身還是整組名稱
    expect(resolveSet(grouped, 'g1', none, undefined, 'en')).toMatchObject({ kind: 'group', title: 'Financing', group: { id: 'g1' } });
    expect(resolveSet(grouped, 'g2', none, undefined, 'zh-TW')?.title).toBe('進貨');
    expect(resolveSet(grouped, 'g2', none)).toMatchObject({ kind: 'group', deckIds: ['d2'], questionIds: ['hq_g2222221', 'hq_g2222222'], title: '進貨' });
    expect(resolveSet(grouped, 'g3', none)).toBeNull();
    // 期中題庫沒有分類：g1 是合法的題組 ID 但找不到
    expect(resolveSet(index, 'g1', none)).toBeNull();
    // 分類不影響講義與段的題組
    expect(resolveSet(grouped, 'd2', none)).toMatchObject({ kind: 'deck', questionIds: ['hq_g2222221', 'hq_g2222222'] });
  });

  it('角色題組（r1）：題目是這個角色的、依講義順序（索引裡亂序也一樣），只載有題的講義；沒有角色的題庫與不存在的角色回 null', () => {
    const none = { wrongIds: new Set<string>(), unsureIds: new Set<string>() };
    const deck = (id: string, order: number, questionIds: string[]) => ({
      id,
      order,
      code: `1-${order}`,
      title: `講義${order}`,
      questionCount: questionIds.length,
      sections: [{ id: `${id}s1`, title: '整份', questionIds }],
      file: `content/zh-TW/handout_${id}.x.json`,
    });
    const withRoles: HandoutManifestEntry = {
      ...index,
      id: 'final',
      questionCount: 5,
      decks: [deck('d1', 1, ['hq_r1111111', 'hq_r1111112']), deck('d2', 2, ['hq_r2222221', 'hq_r2222222']), deck('d3', 3, ['hq_r3333331'])],
      roles: [
        // 故意亂序：題組要照講義順序回來
        { id: 'r1', title: { 'zh-TW': '股東', en: 'Shareholders' }, questionIds: ['hq_r3333331', 'hq_r1111112', 'hq_r2222221'] },
        { id: 'r2', title: { 'zh-TW': '銀行', en: 'Banks' }, questionIds: ['hq_r2222222', 'hq_r1111111'] },
      ],
    };
    expect(isSetId('r1')).toBe(true);
    expect(isSetId('r12')).toBe(true);
    expect(isSetId('r0')).toBe(false);
    expect(isSetId('r')).toBe(false);
    expect(isSetId('r1s1')).toBe(false);
    expect(isDynamicSet('r1')).toBe(false);
    expect(resolveSet(withRoles, 'r1', none)).toMatchObject({
      kind: 'role',
      deckIds: ['d1', 'd2', 'd3'],
      questionIds: ['hq_r1111112', 'hq_r2222221', 'hq_r3333331'],
      title: '股東',
      role: { id: 'r1', title: { 'zh-TW': '股東', en: 'Shareholders' } },
    });
    // 英文站：標題用英文名稱
    expect(resolveSet(withRoles, 'r1', none, undefined, 'en')).toMatchObject({
      kind: 'role',
      title: 'Shareholders',
      questionIds: ['hq_r1111112', 'hq_r2222221', 'hq_r3333331'],
    });
    // 第三份講義沒有 r2 的題：不載
    expect(resolveSet(withRoles, 'r2', none)).toMatchObject({
      kind: 'role',
      deckIds: ['d1', 'd2'],
      questionIds: ['hq_r1111111', 'hq_r2222222'],
      title: '銀行',
    });
    expect(resolveSet(withRoles, 'r3', none)).toBeNull();
    // 期中題庫沒有角色：r1 是合法的題組 ID 但找不到
    expect(resolveSet(index, 'r1', none)).toBeNull();
    // 角色不影響講義的題組
    expect(resolveSet(withRoles, 'd2', none)).toMatchObject({ kind: 'deck', questionIds: ['hq_r2222221', 'hq_r2222222'] });
  });

  it('會變動的題組只有錯過的與不熟的：每次進來都重新出題；其他題組沿用存下來的一輪', () => {
    expect(['wrong', 'unsure'].map(isDynamicSet)).toEqual([true, true]);
    expect(['all', 'd1', 'd1s2', 'formula:fm_abcdefgh', 'mock'].map(isDynamicSet)).toEqual([false, false, false, false, false]);
    // 答對之後題目離開「錯過的」：用新的紀錄重新解析，下一輪就沒有它；再答錯的還在
    const before = { wrongIds: new Set(['hq_aaaaaaa1', 'hq_bbbbbbb1']), unsureIds: new Set<string>() };
    const after = { wrongIds: new Set(['hq_bbbbbbb1']), unsureIds: new Set<string>() };
    expect(resolveSet(index, 'wrong', before)?.questionIds).toEqual(['hq_aaaaaaa1', 'hq_bbbbbbb1']);
    expect(resolveSet(index, 'wrong', after)?.questionIds).toEqual(['hq_bbbbbbb1']);
  });

  it('公式題組 formula:<id>：題目是公式索引列的那些、依講義順序，只載有題的講義；沒傳索引或沒這條公式回 null', () => {
    const none = { wrongIds: new Set<string>(), unsureIds: new Set<string>() };
    const formulas = [
      {
        id: 'fm_t3st0001',
        kind: 'ratio' as const,
        category: 'profitability',
        label: '權益報酬率',
        aliases: [],
        formula: 'a ÷ b',
        termRef: 'tm_t3st0001',
        questionIds: ['hq_bbbbbbb1', 'hq_aaaaaaa1', 'hq_zzzzzzzz'],
      },
    ];
    expect(isSetId('formula:fm_t3st0001')).toBe(true);
    expect(isSetId('formula:fm_t3st')).toBe(false);
    expect(isSetId('formula:')).toBe(false);
    expect(resolveSet(index, 'formula:fm_t3st0001', none, formulas)).toMatchObject({
      kind: 'formula',
      deckIds: ['d1', 'd2'],
      questionIds: ['hq_aaaaaaa1', 'hq_bbbbbbb1'],
      title: '權益報酬率',
      formulaId: 'fm_t3st0001',
    });
    expect(resolveSet(index, 'formula:fm_t3st0001', none)).toBeNull();
    expect(resolveSet(index, 'formula:fm_n0n3x1st', none, formulas)).toBeNull();
  });

  it('統計：練過的題數、答錯的題數、熟練的題數、答對率；不熟的是練過但還沒連對兩次的', () => {
    const s = (questionId: string, seen: number, correct: number, lastCorrect: boolean, streak: number): QuestionState => ({
      questionId,
      answerRev: 1,
      seen,
      correct,
      wrong: seen - correct,
      lastCorrect,
      lastAt: '',
      streak,
    });
    const states = new Map([
      ['hq_aaaaaaa1', s('hq_aaaaaaa1', 2, 1, false, 0)],
      ['hq_aaaaaaa2', s('hq_aaaaaaa2', 1, 1, true, 1)],
      ['hq_bbbbbbb1', s('hq_bbbbbbb1', 3, 2, true, MASTERY_STREAK)],
    ]);
    expect(statsOf(allQuestionIds(index), states)).toEqual({ total: 3, practised: 3, wrong: 1, mastered: 1, accuracy: 4 / 6 });
    expect(statsOf(['hq_zzzzzzzz'], states)).toEqual({ total: 1, practised: 0, wrong: 0, mastered: 0, accuracy: null });
    expect([...wrongIdsOf(states)]).toEqual(['hq_aaaaaaa1']);
    expect([...unsureIdsOf(states)]).toEqual(['hq_aaaaaaa1', 'hq_aaaaaaa2']);
    expect(isMastered(states.get('hq_bbbbbbb1'))).toBe(true);
    expect(isMastered(undefined)).toBe(false);
    expect(picksOf(states)).toEqual({ wrongIds: new Set(['hq_aaaaaaa1']), unsureIds: new Set(['hq_aaaaaaa1', 'hq_aaaaaaa2']), wrongOrder: ['hq_aaaaaaa1'] });
    // 題組照錯題複習的優先順序出題，不在題庫裡的題略過；沒給順序就照講義順序
    const order = {
      wrongIds: new Set(['hq_bbbbbbb1', 'hq_aaaaaaa2', 'hq_zzzzzzzz']),
      unsureIds: new Set<string>(),
      wrongOrder: ['hq_bbbbbbb1', 'hq_zzzzzzzz', 'hq_aaaaaaa2'],
    };
    expect(resolveSet(index, 'wrong', order)?.questionIds).toEqual(['hq_bbbbbbb1', 'hq_aaaaaaa2']);
    expect(resolveSet(index, 'wrong', { wrongIds: order.wrongIds, unsureIds: order.unsureIds })?.questionIds).toEqual(['hq_aaaaaaa2', 'hq_bbbbbbb1']);
  });
});

describe('抽幾題的選項（options.ts）', () => {
  it('parseCount：20、30、50、all 之外用預設', () => {
    expect(parseCount('30', 20)).toBe(30);
    expect(parseCount('all', 20)).toBe('all');
    expect(parseCount('25', 20)).toBe(20);
    expect(parseCount(null, 30)).toBe(30);
    expect(parseCount('', 20)).toBe(20);
  });

  it('limitOf：all 是全部，其餘不超過題組的題數', () => {
    expect(limitOf('all', 300)).toBe(300);
    expect(limitOf(50, 300)).toBe(50);
    expect(limitOf(50, 12)).toBe(12);
  });
});

describe('模擬考（run.ts 的 mock 模式）', () => {
  const T0 = '2026-11-05T00:00:00.000Z';
  const bank = [q('hq_m0000001', ['A']), q('hq_m0000002', ['B', 'C']), q('hq_m0000003', ['C']), q('hq_m0000004', ['A'])];
  const byId = new Map(bank.map((x) => [x.id, x]));
  const begin = (seconds: number, limit = 3) =>
    startRun({
      key: 'mock',
      questions: bank,
      order: 'random',
      bankRev: 1,
      limit,
      now: T0,
      random: () => 0.5,
      mode: 'mock',
      secondsPerQuestion: seconds,
      settings: 'all|30|60',
    });

  it('開始：隨機抽 limit 題；限時的期限是題數乘每題秒數，不限時沒有期限', () => {
    const timed = begin(60);
    expect(isMock(timed)).toBe(true);
    expect(timed.questionIds).toHaveLength(3);
    expect(timed.deadlineAt).toBe('2026-11-05T00:03:00.000Z');
    expect(timed.settings).toBe('all|30|60');
    expect(remainingSeconds(timed, Date.parse(T0))).toBe(180);
    expect(remainingSeconds(timed, Date.parse(T0) + 179_001)).toBe(1);
    expect(isExpired(timed, Date.parse(T0) + 180_000)).toBe(true);
    const untimed = begin(0);
    expect(untimed.deadlineAt).toBeUndefined();
    expect(remainingSeconds(untimed, Date.parse(T0) + 9e9)).toBeNull();
    expect(isExpired(untimed, Date.parse(T0) + 9e9)).toBe(false);
    // 練習的一輪沒有這些欄位
    expect(isMock(startRun({ key: 'd1:handout', questions: bank, order: 'handout', bankRev: 1, now: T0 }))).toBe(false);
  });

  it('作答中：可以前後移動、改選，不判分', () => {
    let r = begin(0);
    const [a, b] = r.questionIds as [string, string, string];
    r = selectMock(r, a, 'A');
    r = selectMock(r, a, 'B');
    expect(answerOf(r, a)).toEqual({ chosen: 'B', checked: false });
    expect(chosenCount(r)).toBe(1);
    r = gotoQuestion(r, 1);
    expect(r.index).toBe(1);
    expect(gotoQuestion(r, 99).index).toBe(2);
    expect(gotoQuestion(r, -5).index).toBe(0);
    expect(gotoQuestion(r, 1)).toBe(r);
    expect(selectMock(r, 'hq_zzzzzzzz', 'A')).toBe(r);
    expect(isFinished(selectMock(r, b, 'C'))).toBe(false);
  });

  it('交卷：一次判完；沒選的算錯、算未作答；交卷後不能再改', () => {
    let r = begin(60);
    const ids = r.questionIds;
    r = selectMock(r, ids[0]!, byId.get(ids[0]!)!.answer[0]!);
    r = selectMock(r, ids[1]!, byId.get(ids[1]!)!.answer.includes('A') ? 'B' : 'A');
    const done = submitRun(r, byId, '2026-11-05T00:01:30.000Z');
    expect(isFinished(done)).toBe(true);
    expect(answerOf(done, ids[0]!)).toMatchObject({ checked: true, correct: true });
    expect(answerOf(done, ids[1]!)).toMatchObject({ checked: true, correct: false });
    expect(answerOf(done, ids[2]!)).toEqual({ chosen: null, checked: true, correct: false });
    expect(summarise(done)).toEqual({ total: 3, answered: 3, correct: 1, wrongIds: [ids[1], ids[2]], unanswered: 1, retried: 0, fixedIds: [] });
    expect(usedSeconds(done)).toBe(90);
    expect(usedSeconds(r)).toBeNull();
    expect(submitRun(done, byId)).toBe(done);
    expect(selectMock(done, ids[2]!, 'A')).toBe(done);
    expect(gotoQuestion(done, 0)).toBe(done);
  });

  it('還原：改版的題清掉選擇並列為要重答，停在原來那一題；題目不見就整場作廢', () => {
    let r = begin(0);
    const ids = r.questionIds;
    r = selectMock(r, ids[0]!, 'A');
    r = selectMock(r, ids[1]!, 'B');
    r = gotoQuestion(r, 2);
    const revised = new Map(byId);
    revised.set(ids[0]!, { ...byId.get(ids[0]!)!, rev: 2 });
    const restored = restoreRun(r, revised)!;
    expect(restored.revised).toEqual([ids[0]]);
    expect(answerOf(restored.run, ids[0]!)).toEqual({ chosen: null, checked: false });
    expect(answerOf(restored.run, ids[1]!).chosen).toBe('B');
    expect(restored.run.index).toBe(2);
    const gone = new Map(byId);
    gone.delete(ids[1]!);
    expect(restoreRun(r, gone)).toBeNull();
    expect(restoreRun(r, byId)).toEqual({ run: r, revised: [] });
  });

  it('設定：秒數選項與 localStorage 的寫法', () => {
    expect(parseSeconds('45', 60)).toBe(45);
    expect(parseSeconds('0', 60)).toBe(0);
    expect(parseSeconds('50', 60)).toBe(60);
    expect(parseSeconds(null, 90)).toBe(90);
    expect(parseMockSettings(null)).toEqual(DEFAULT_MOCK_SETTINGS);
    expect(parseMockSettings('d2|40|0')).toEqual({ scope: 'd2', count: 40, seconds: 0 });
    // 題數只有 40、50、100：以前存的 20、30 與 all 用預設
    expect(parseMockSettings('d2|30|0')).toEqual({ scope: 'd2', count: DEFAULT_MOCK_SETTINGS.count, seconds: 0 });
    expect(parseMockSettings('d2|all|0')).toEqual({ scope: 'd2', count: DEFAULT_MOCK_SETTINGS.count, seconds: 0 });
    expect(parseMockSettings('all|20|45')).toEqual({ scope: 'all', count: DEFAULT_MOCK_SETTINGS.count, seconds: 45 });
    expect(DEFAULT_MOCK_SETTINGS.count).toBe(40);
    expect(parseMockSettings('teacher|7|x')).toEqual(DEFAULT_MOCK_SETTINGS);
    // 範圍也可以是分類（g1）或角色（r1）（2026-11-30）；段 ID、g0、別的字母都不收
    expect(parseMockSettings('g4|50|90')).toEqual({ scope: 'g4', count: 50, seconds: 90 });
    expect(parseMockSettings('r12|40|0')).toEqual({ scope: 'r12', count: 40, seconds: 0 });
    expect(parseMockSettings('g0|40|0').scope).toBe('all');
    expect(parseMockSettings('d1s2|40|0').scope).toBe('all');
    expect(parseMockSettings('s1|40|0').scope).toBe('all');
    expect(parseMockSettings('wrong|40|0').scope).toBe('all');
    expect(parseMockSettings(encodeMockSettings({ scope: 'r2', count: 100, seconds: 45 }), 'final')).toEqual({ scope: 'r2', count: 100, seconds: 45 });
    expect(encodeMockSettings({ scope: 'd3', count: 50, seconds: 90 })).toBe('d3|50|90');
    expect(parseMockSettings(encodeMockSettings({ scope: 'all', count: 100, seconds: 45 }))).toEqual({ scope: 'all', count: 100, seconds: 45 });
  });

  it('每題秒數的預設依題庫（2026-11-29）：期末考 90 秒、其他 60 秒；存過的設定照舊，只有沒存或讀不懂時才用題庫的預設', () => {
    expect(defaultMockSecondsFor('midterm')).toBe(60);
    expect(defaultMockSecondsFor('final')).toBe(90);
    expect(defaultMockSecondsFor('whatever')).toBe(60);
    expect(defaultMockSettingsFor('final')).toEqual({ scope: 'all', count: 40, seconds: 90 });
    expect(defaultMockSettingsFor('midterm')).toEqual(DEFAULT_MOCK_SETTINGS);
    // 沒存過
    expect(parseMockSettings(null, 'final')).toEqual({ scope: 'all', count: 40, seconds: 90 });
    expect(parseMockSettings(null, 'midterm')).toEqual({ scope: 'all', count: 40, seconds: 60 });
    expect(parseMockSettings(undefined)).toEqual(DEFAULT_MOCK_SETTINGS);
    // 存過的照舊讀自己的（期末考存 60 還是 60、存 0 是不限時）
    expect(parseMockSettings('d3|50|60', 'final')).toEqual({ scope: 'd3', count: 50, seconds: 60 });
    expect(parseMockSettings('all|40|0', 'final')).toEqual({ scope: 'all', count: 40, seconds: 0 });
    // 秒數欄讀不懂才退回題庫的預設；其他欄位不受影響
    expect(parseMockSettings('d3|50|x', 'final')).toEqual({ scope: 'd3', count: 50, seconds: 90 });
    expect(parseMockSettings('d3|50', 'final')).toEqual({ scope: 'd3', count: 50, seconds: 90 });
  });
});
