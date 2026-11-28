// 講義題庫的讀檔（tools/lib/handout-files.mjs）對 repo 裡真實的 content/handout/：banks.json 列的題庫、資料夾一一對應、零 issues、ID 唯一、
// 期中題庫 307 題收錄（這個數字跟著 content/handout/midterm/ 的資料走，改題庫時一起改）。不印任何題目文字。
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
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
  it('banks.json 只有 midterm 一個題庫，資料夾對得上；--bank 預設 midterm，不認識的題庫丟錯', () => {
    expect(loadBankIds()).toEqual(['midterm']);
    expect(bankArg([])).toBe('midterm');
    expect(bankArg(['--bank', 'midterm', '--dry-run'])).toBe('midterm');
    expect(() => bankArg(['--bank', 'final'])).toThrow('不在');
    expect(() => bankArg(['--bank'])).toThrow('--bank');
    expect(() => loadHandoutFiles('final')).toThrow('少了');
  });

  it('loadHandout：一個題庫、零 issues、hq_ ID 唯一、307 題收錄、有公式對照', () => {
    const { handouts, issues } = loadHandout({ formulaIds: formulaIds() });
    expect(issues).toEqual([]);
    // 沒給公式 ID 時，對照檔指到的公式都算不存在（content:check 一定會給）
    expect(loadHandout().issues.every((i) => i.rule === 'handout.formulaLinks')).toBe(true);
    expect(handouts).not.toBeNull();
    expect(handouts!.map((h) => h.id)).toEqual(['midterm']);
    const [bank] = handouts!;
    expect(bank!.bank.id).toBe('midterm');
    const ids = bank!.bank.questions.map((q: { id: string }) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(bank!.bank.questions.filter((q: { status: string }) => q.status === 'included')).toHaveLength(307);
    expect(bank!.links.links.length).toBeGreaterThan(0);
    expect(bank!.resolvedLinks.length).toBe(bank!.links.links.length);
    const all = loadAllHandoutIds();
    expect(all.size).toBe(Object.keys(bank!.ids).length);
    for (const id of ids) expect(all.has(id)).toBe(true);
  });
});
