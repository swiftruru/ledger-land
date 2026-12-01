// 講義題庫的讀檔（tools/lib/handout-files.mjs）對 repo 裡真實的 content/handout/：banks.json 列的題庫、資料夾一一對應、零 issues、ID 唯一、
// 期中題庫 307 題收錄、期末題庫三批 124 題收錄（2026-12-02 老師回覆後）（這兩個數字跟著 content/handout/ 的資料走，改題庫時一起改）。不印任何題目文字。
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { roleOfQuestion } from '../lib/content-schema-bridge.mjs';
import { ROOT, readJson } from '../lib/fs.mjs';
import { bankArg, loadAllHandoutIds, loadBankIds, loadHandout, loadHandoutFiles } from '../lib/handout-files.mjs';

/** content/formulas/ 的全部 ID（含草稿），對照檔的檢查要用 */
const formulaIds = () => {
  const dir = join(ROOT, 'content/formulas');
  return new Set(
    readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => readJson(join(dir, f)).id as string),
  );
};

describe('handout-files（真實資料）', () => {
  it('banks.json 列 midterm 與 final 兩個題庫，資料夾對得上；--bank 預設 midterm，不認識的題庫丟錯', () => {
    expect(loadBankIds()).toEqual(['midterm', 'final']);
    expect(bankArg([])).toBe('midterm');
    expect(bankArg(['--bank', 'midterm', '--dry-run'])).toBe('midterm');
    expect(bankArg(['--bank', 'final'])).toBe('final');
    expect(() => bankArg(['--bank', 'nope'])).toThrow('不在');
    expect(() => bankArg(['--bank'])).toThrow('--bank');
    expect(() => loadHandoutFiles('nope')).toThrow('少了');
  });

  it('loadHandout：兩個題庫、零 issues、hq_ ID 跨題庫唯一、期中 307 題與期末 204 題收錄（124 題講義加 80 題期中考複習）、只有期中有公式對照', () => {
    const { handouts, issues } = loadHandout({ formulaIds: formulaIds() });
    expect(issues).toEqual([]);
    // 沒給公式 ID 時，對照檔指到的公式都算不存在（content:check 一定會給）
    expect(loadHandout().issues.every((i) => i.rule === 'handout.formulaLinks')).toBe(true);
    expect(handouts).not.toBeNull();
    expect(handouts!.map((h) => h.id)).toEqual(['midterm', 'final']);
    const [bank, final] = handouts!;
    expect(bank!.bank.id).toBe('midterm');
    const ids = bank!.bank.questions.map((q: { id: string }) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(bank!.bank.questions.filter((q: { status: string }) => q.status === 'included')).toHaveLength(307);
    expect(bank!.links.links.length).toBeGreaterThan(0);
    expect(bank!.resolvedLinks.length).toBe(bank!.links.links.length);
    // 期末（三批十八份講義加 2026-11-30 的期中考兩份考卷）：204 題收錄、49 題財務指標類不收、7 題問過老師後不收（teacher_declined，2026-12-02）；沒有公式對照
    expect(final!.bank.id).toBe('final');
    expect(final!.bank.questions.filter((q: { status: string }) => q.status === 'included')).toHaveLength(204);
    expect(final!.bank.questions.filter((q: { exclusion?: { reason: string } }) => q.exclusion?.reason === 'ratio')).toHaveLength(49);
    expect(final!.bank.questions.filter((q: { exclusion?: { reason: string } }) => q.exclusion?.reason === 'teacher_declined')).toHaveLength(7);
    expect(final!.links.links).toHaveLength(0);
    // 期末的六類（2026-11-29）：每份講義恰好一類
    const groups = final!.decks.groups as { id: string; decks: string[] }[];
    expect(groups.map((g) => g.id)).toEqual(['g1', 'g2', 'g3', 'g4', 'g5', 'g6']);
    // 分類涵蓋全部講義，只有 featured 的「期中考複習」（d19）不歸類（2026-12-01）
    const notGrouped = final!.decks.decks.filter((d: { id: string }) => !groups.some((g) => g.decks.includes(d.id))) as { id: string; featured?: true }[];
    expect(notGrouped.map((d) => d.id)).toEqual(['d19']);
    expect(notGrouped[0]!.featured).toBe(true);
    expect(bank!.decks.groups).toBeUndefined();
    // 期末的五個角色（2026-11-29）：每一題收錄的題都判得出角色（loadHandout 零 issues 已經保證），這裡看分布不要歪掉
    const roles = final!.decks.roles as { id: string; title: { 'zh-TW': string; en: string }; keywords: string[] }[];
    expect(roles.map((r) => r.id)).toEqual(['r1', 'r2', 'r3', 'r4', 'r5']);
    // 期中考兩份考卷（d19、d20，2026-11-30）不分角色：角色總和只算講義的 124 題
    const skipRoles = new Set(final!.decks.decks.filter((d: { skipRoles?: true }) => d.skipRoles).map((d: { id: string }) => d.id));
    expect([...skipRoles].sort()).toEqual(['d19']);
    const roleQuestions = final!.bank.questions.filter((q: { status: string; deck: string }) => q.status === 'included' && !skipRoles.has(q.deck));
    const counts = roles.map((r) => roleQuestions.filter((q: { topic: string; scenario: string }) => roleOfQuestion(q, roles) === r.id).length);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(124);
    // 18 份講義依序對到實驗室故事的 18 步（2026-11-30）；考卷沒有
    const storyFile = readJson(join(ROOT, 'content/stories/story_ywv2dy.json')) as { id: string; steps: { id: string; order: number }[] };
    const stepByOrder = new Map(storyFile.steps.map((x) => [x.order, x.id]));
    // 講義的 code 1 到 18 對故事的第 1 到 18 步（講義的 order 從 2026-12-01 起是 2 到 19，期中考複習排第一）
    const finalDecks = final!.decks.decks as { id: string; code: string; order: number; source?: string; story?: { id: string; step: string } }[];
    expect(finalDecks.find((d) => d.id === 'd19')!.order).toBe(1);
    const expectedStories = finalDecks.map((d) => (d.source === 'csv' ? undefined : { id: storyFile.id, step: stepByOrder.get(Number(d.code)) }));
    expect(finalDecks.map((d) => d.story)).toEqual(expectedStories);
    // 期中考複習（兩份考卷合成一份，2026-12-01）：source csv、一段、80 題、都有 key、都收錄
    for (const id of ['d19']) {
      const deck = final!.decks.decks.find((d: { id: string }) => d.id === id) as { source?: string; sections: unknown[] };
      expect(deck.source).toBe('csv');
      expect(deck.sections).toHaveLength(1);
      const qs = final!.bank.questions.filter((q: { deck: string }) => q.deck === id) as { status: string; key?: string }[];
      expect(qs).toHaveLength(80);
      expect(qs.every((q) => q.status === 'included' && typeof q.key === 'string')).toBe(true);
    }
    for (const c of counts) expect(c).toBeGreaterThanOrEqual(5);
    expect(bank!.decks.roles).toBeUndefined();
    const finalIds = final!.bank.questions.map((q: { id: string }) => q.id);
    expect(finalIds.some((id: string) => ids.includes(id))).toBe(false);
    const all = loadAllHandoutIds();
    expect(all.size).toBe(Object.keys(bank!.ids).length + Object.keys(final!.ids).length);
    for (const id of [...ids, ...finalIds]) expect(all.has(id)).toBe(true);
  });
});
