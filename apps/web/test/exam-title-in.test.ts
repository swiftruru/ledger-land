// 題庫分類與角色的名稱（lib/content.ts 的 titleIn、features/exam/role.ts）：manifest 裡中英各一份，依語系取；沒有那個語系的字就退回中文。名稱是自己編的
import { describe, expect, it } from 'vitest';
import { titleIn, type LocalizedTitle } from '../src/lib/content.ts';
import type { HandoutManifestEntry } from '../src/lib/content.ts';
import { roleOf, roleTitleOf } from '../src/features/exam/role.ts';

describe('titleIn', () => {
  const title: LocalizedTitle = { 'zh-TW': '籌資與還款', en: 'Financing and repayment' };

  it('依語系取名稱', () => {
    expect(titleIn(title, 'zh-TW')).toBe('籌資與還款');
    expect(titleIn(title, 'en')).toBe('Financing and repayment');
  });

  it('英文缺字（舊的 manifest 或空字串）就退回中文', () => {
    expect(titleIn({ 'zh-TW': '進貨與銷貨', en: '' }, 'en')).toBe('進貨與銷貨');
    expect(titleIn({ 'zh-TW': '進貨與銷貨' } as LocalizedTitle, 'en')).toBe('進貨與銷貨');
  });
});

describe('roleOf 與 roleTitleOf', () => {
  const index = {
    id: 'final',
    title: '期末',
    rev: 1,
    questionCount: 2,
    decks: [],
    roles: [
      { id: 'r1', title: { 'zh-TW': '股東', en: 'Shareholders' }, questionIds: ['hq_r1111111'] },
      { id: 'r2', title: { 'zh-TW': '銀行', en: 'Banks' }, questionIds: ['hq_r2222222'] },
    ],
    review: { excluded: 0, check: 0, file: 'content/zh-TW/handout_review.json' },
  } satisfies HandoutManifestEntry;

  it('找到這一題的角色並依語系給名稱', () => {
    expect(roleOf(index, { role: 'r2' })?.id).toBe('r2');
    expect(roleTitleOf(index, { role: 'r2' }, 'zh-TW')).toBe('銀行');
    expect(roleTitleOf(index, { role: 'r2' }, 'en')).toBe('Banks');
  });

  it('沒有角色表、題目沒有角色或角色不存在時是 null', () => {
    expect(roleOf({ ...index, roles: undefined }, { role: 'r1' })).toBeNull();
    expect(roleOf(index, {})).toBeNull();
    expect(roleTitleOf(index, { role: 'r9' }, 'en')).toBeNull();
  });
});
