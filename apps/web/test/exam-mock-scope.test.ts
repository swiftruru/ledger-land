// 模擬考的範圍（2026-11-30，features/exam/mock-scope.ts）：all、講義、分類、角色各是哪些題、題庫有沒有這個範圍、可選的種類與切種類時的預設。
// 全部用自編的小索引（講義順序故意和索引裡的順序不同），不碰老師的題庫。
import { describe, expect, it } from 'vitest';
import { firstMockScopeOf, isMockScope, mockScopeIds, mockScopeKind, mockScopeKinds } from '../src/features/exam/mock-scope.ts';
import type { HandoutManifestEntry } from '../src/lib/content.ts';

const deck = (id: string, order: number, questionIds: string[], source?: 'pptx' | 'csv', featured?: true) => ({
  id,
  order,
  code: `1-${order}`,
  title: `講義${order}`,
  questionCount: questionIds.length,
  sections: [{ id: `${id}s1`, title: '整份', questionIds }],
  file: `content/zh-TW/handout_${id}.x.json`,
  ...(source ? { source } : {}),
  ...(featured ? { featured } : {}),
});

/** 期中那種：只有講義（索引裡 d2 排在 d1 前面） */
const plain: HandoutManifestEntry = {
  id: 'midterm',
  title: '期中考',
  rev: 1,
  questionCount: 5,
  decks: [deck('d2', 2, ['hq_a2222221', 'hq_a2222222']), deck('d1', 1, ['hq_a1111111']), deck('d3', 3, ['hq_a3333331', 'hq_a3333332'])],
  review: { excluded: 0, check: 0, file: 'x' },
};

/** 期末那種：有分類（類內的講義順序是 deckIds 的順序）與角色（題散在各講義） */
const layered: HandoutManifestEntry = {
  ...plain,
  id: 'final',
  decks: [...plain.decks, deck('d4', 4, ['hq_a4444441'], 'csv')],
  questionCount: 6,
  groups: [
    { id: 'g1', title: { 'zh-TW': '籌資', en: 'Financing' }, deckIds: ['d3', 'd1'], questionCount: 3 },
    { id: 'g2', title: { 'zh-TW': '進貨', en: 'Purchases' }, deckIds: ['d2'], questionCount: 2 },
    { id: 'g3', title: { 'zh-TW': '期中考複習', en: 'Midterm review' }, deckIds: ['d4'], questionCount: 1 },
  ],
  roles: [
    { id: 'r1', title: { 'zh-TW': '股東', en: 'Shareholders' }, questionIds: ['hq_a3333332', 'hq_a1111111'] },
    { id: 'r2', title: { 'zh-TW': '銀行', en: 'Banks' }, questionIds: ['hq_a2222222'] },
  ],
  review: { excluded: 0, check: 0, file: 'x' },
};

/** 期末那種再加一份 featured 的講義（期中考複習，2026-12-01）：order 排最前面、不算進「全部」 */
const starred: HandoutManifestEntry = { ...layered, decks: [...layered.decks, deck('d5', 0, ['hq_a5555551'], 'csv', true)], questionCount: 7 };

describe('mockScopeKind', () => {
  it('all、g 開頭是分類、r 開頭是角色、其餘當講義', () => {
    expect(mockScopeKind('all')).toBe('all');
    expect(mockScopeKind('g1')).toBe('group');
    expect(mockScopeKind('g12')).toBe('group');
    expect(mockScopeKind('r3')).toBe('role');
    expect(mockScopeKind('d1')).toBe('deck');
    // g0 與沒有數字的不算分類或角色（parseMockSettings 也不會存這種）
    expect(mockScopeKind('g0')).toBe('deck');
    expect(mockScopeKind('r')).toBe('deck');
  });
});

describe('mockScopeIds', () => {
  it('all 是全部題目、依講義的 order（不是索引裡的順序）', () => {
    expect(mockScopeIds(plain, 'all')).toEqual(['hq_a1111111', 'hq_a2222221', 'hq_a2222222', 'hq_a3333331', 'hq_a3333332']);
  });
  it('featured 的講義（2026-12-01）：all 不含它的題；它自己仍是合法的範圍、題是它的', () => {
    expect(mockScopeIds(starred, 'all')).toEqual(mockScopeIds(layered, 'all'));
    expect(mockScopeIds(starred, 'd5')).toEqual(['hq_a5555551']);
    expect(isMockScope(starred, 'd5')).toBe(true);
  });
  it('講義是那一份的題；不存在的講義是空的', () => {
    expect(mockScopeIds(plain, 'd2')).toEqual(['hq_a2222221', 'hq_a2222222']);
    expect(mockScopeIds(plain, 'd9')).toEqual([]);
  });
  it('分類是那一類各講義的題，依 deckIds 的順序（d3 在 d1 前面）；沒有分類的題庫是空的', () => {
    expect(mockScopeIds(layered, 'g1')).toEqual(['hq_a3333331', 'hq_a3333332', 'hq_a1111111']);
    expect(mockScopeIds(layered, 'g3')).toEqual(['hq_a4444441']);
    expect(mockScopeIds(layered, 'g9')).toEqual([]);
    expect(mockScopeIds(plain, 'g1')).toEqual([]);
  });
  it('角色是那個角色的題，保持講義順序（角色裡寫的順序不算）；沒有角色的題庫是空的', () => {
    expect(mockScopeIds(layered, 'r1')).toEqual(['hq_a1111111', 'hq_a3333332']);
    expect(mockScopeIds(layered, 'r2')).toEqual(['hq_a2222222']);
    expect(mockScopeIds(layered, 'r9')).toEqual([]);
    expect(mockScopeIds(plain, 'r1')).toEqual([]);
  });
});

describe('isMockScope', () => {
  it('all 永遠有；講義、分類、角色要題庫裡有才算', () => {
    expect(isMockScope(plain, 'all')).toBe(true);
    expect(isMockScope(plain, 'd3')).toBe(true);
    expect(isMockScope(plain, 'd4')).toBe(false);
    expect(isMockScope(plain, 'g1')).toBe(false);
    expect(isMockScope(plain, 'r1')).toBe(false);
    expect(isMockScope(layered, 'd4')).toBe(true);
    expect(isMockScope(layered, 'g3')).toBe(true);
    expect(isMockScope(layered, 'g4')).toBe(false);
    expect(isMockScope(layered, 'r2')).toBe(true);
    expect(isMockScope(layered, 'r3')).toBe(false);
    expect(isMockScope(layered, 'wrong')).toBe(false);
  });
});

describe('mockScopeKinds 與 firstMockScopeOf', () => {
  it('只有講義的題庫只有 all 與 deck（設定頁維持一層）；有分類與角色的題庫四種都有、順序固定', () => {
    expect(mockScopeKinds(plain)).toEqual(['all', 'deck']);
    expect(mockScopeKinds(layered)).toEqual(['all', 'group', 'role', 'deck']);
    expect(mockScopeKinds({ ...layered, roles: [] })).toEqual(['all', 'group', 'deck']);
    expect(mockScopeKinds({ ...layered, groups: undefined })).toEqual(['all', 'role', 'deck']);
  });
  it('切種類的預設：all 是 all，其他是那一種的第一個（講義依 order）；那一種沒有東西時退回 all', () => {
    expect(firstMockScopeOf(layered, 'all')).toBe('all');
    expect(firstMockScopeOf(layered, 'group')).toBe('g1');
    expect(firstMockScopeOf(layered, 'role')).toBe('r1');
    expect(firstMockScopeOf(layered, 'deck')).toBe('d1');
    expect(firstMockScopeOf(plain, 'group')).toBe('all');
    expect(firstMockScopeOf(plain, 'role')).toBe('all');
  });
  it('切到「各份講義」時跳過 featured 的講義（2026-12-01，膠囊順序不變、預設是第一份講義）；只有 featured 的講義時才退回它', () => {
    expect(firstMockScopeOf(starred, 'deck')).toBe('d1');
    expect(firstMockScopeOf({ ...plain, decks: [deck('d5', 0, ['hq_a5555551'], 'csv', true)] }, 'deck')).toBe('d5');
  });
});
