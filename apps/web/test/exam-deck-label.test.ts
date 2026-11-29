// 講義與考卷的稱呼（features/exam/deck-label.ts）：講義寫「講義 N」與「第 N 頁」、考卷只有名稱與「第 N 題」（順位）；講義與題目是自己編的
import { describe, expect, it, vi } from 'vitest';
import type { MessageDescriptor } from '@lingui/core';
import type { HandoutDeckEntry } from '../src/lib/content.ts';

// 單元測試沒有 Lingui 的巨集轉換：msg 直接回傳描述（message 已是插好值的中文），t 只把 message 拿出來
vi.mock('@lingui/core/macro', () => ({ msg: (descriptor: MessageDescriptor) => descriptor }));
const { deckCodeLabel, isPaperDeck, itemPosition, positionLabel } = await import('../src/features/exam/deck-label.ts');

const t = (d: MessageDescriptor): string => d.message ?? d.id;
const n = (x: number): string => `#${x}`;

const handout: HandoutDeckEntry = {
  id: 'd1',
  order: 1,
  code: '0-1',
  title: '買進一批貨',
  questionCount: 3,
  sections: [
    { id: 'd1s1', title: '甲', questionIds: ['q1', 'q2'] },
    { id: 'd1s2', title: '乙', questionIds: ['q3'] },
  ],
  file: 'content/zh-TW/handout_d1.x.json',
};
const paper: HandoutDeckEntry = {
  id: 'd19',
  order: 19,
  code: 'A',
  title: '期中考 A 卷',
  questionCount: 3,
  source: 'csv',
  sections: [{ id: 'd19s1', title: '單選', questionIds: ['p1', 'p2', 'p3'] }],
  file: 'content/zh-TW/handout_d19.x.json',
};

describe('isPaperDeck', () => {
  it('source 是 csv 才算考卷；省略與 pptx 都是講義', () => {
    expect(isPaperDeck(paper)).toBe(true);
    expect(isPaperDeck(handout)).toBe(false);
    expect(isPaperDeck({ source: 'pptx' })).toBe(false);
    expect(isPaperDeck({})).toBe(false);
  });
});

describe('deckCodeLabel', () => {
  it('講義回「講義 N」', () => {
    expect(deckCodeLabel(t, handout)).toBe('講義 0-1');
    expect(deckCodeLabel(t, { code: '9', source: 'pptx' })).toBe('講義 9');
  });
  it('考卷不加前綴，回 null', () => {
    expect(deckCodeLabel(t, paper)).toBeNull();
  });
});

describe('itemPosition', () => {
  it('各段的 questionIds 連起來算，從 1 起算', () => {
    expect(itemPosition(handout, 'q1')).toBe(1);
    expect(itemPosition(handout, 'q2')).toBe(2);
    expect(itemPosition(handout, 'q3')).toBe(3);
    expect(itemPosition(paper, 'p3')).toBe(3);
  });
  it('不在這份講義裡回 null', () => {
    expect(itemPosition(handout, 'p1')).toBeNull();
    expect(itemPosition({ sections: [] }, 'q1')).toBeNull();
  });
});

describe('positionLabel', () => {
  it('講義寫「第 N 頁」，N 是投影片號且經過格式化', () => {
    expect(positionLabel(t, n, handout, { id: 'q3', slide: 42 })).toBe('第 #42 頁');
  });
  it('考卷寫「第 N 題」，N 是順位不是 CSV 的列號', () => {
    expect(positionLabel(t, n, paper, { id: 'p2', slide: 17 })).toBe('第 #2 題');
    expect(positionLabel(t, n, paper, { id: 'p1', slide: 3 })).toBe('第 #1 題');
  });
  it('考卷裡找不到這題時退回列號', () => {
    expect(positionLabel(t, n, paper, { id: 'zz', slide: 7 })).toBe('第 #7 題');
  });
});
