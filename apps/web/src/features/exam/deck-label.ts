// 講義與考卷怎麼稱呼（2026-11-30）：期末題庫除了 18 份 pptx 講義，還會收老師的期中考 A、B 兩份考卷（manifest 的 source 是 csv）。
// 講義前面寫「講義 N」、題目的來源寫「第 N 頁」（投影片號）；考卷只寫 title（「期中考 A 卷」，不加「講義」）、來源寫「第 N 題」
// （這題在這份考卷裡的順位，CSV 的列號對學生沒有意義）。首頁、練習頁、模擬考、背題瀏覽與錯題清單都從這裡拿字，不各自寫。
// 字串用 msg 巨集定義（抽字時和 t 一樣進 pages.po），由呼叫端把 useLingui 的 t 傳進來翻；沒有 source 的講義視為 pptx，所以沒有考卷時文字一字不變。
import { msg } from '@lingui/core/macro';
import type { MessageDescriptor } from '@lingui/core';
import type { HandoutDeckEntry, HandoutQuestionSnapshot } from '../../lib/content.ts';

/** useLingui 巨集給的 t（執行時就是 i18n._）：翻一個訊息描述 */
export type Translate = (descriptor: MessageDescriptor) => string;
/** 已格式化的數字（頁面裡的 n） */
export type FormatCount = (value: number) => string;

type DeckSource = Pick<HandoutDeckEntry, 'source'>;
type DeckWithCode = Pick<HandoutDeckEntry, 'code' | 'source'>;
type DeckWithSections = Pick<HandoutDeckEntry, 'source' | 'sections'>;

/** 這一份是老師的考卷（source 是 csv）；省略 source 的是 pptx 講義 */
export function isPaperDeck(deck: DeckSource): boolean {
  return deck.source === 'csv';
}

/** 名稱前面的編號小字：講義是「講義 N」；考卷不加前綴，回 null（只顯示 title） */
export function deckCodeLabel(t: Translate, deck: DeckWithCode): string | null {
  if (isPaperDeck(deck)) return null;
  return t(msg({ id: 'exam.deck.code', message: `講義 ${deck.code}`, comment: '講義卡的小標；code 是講義編號，例如 0-1' }));
}

/** 整句裡怎麼叫這一份：講義是「講義 N」、考卷是它的 title（「期中考 A 卷」）；給「把 ○○ 改回未讀」「○○ 都讀完了」「接著讀 ○○」這類句子用 */
export function deckName(t: Translate, deck: Pick<HandoutDeckEntry, 'code' | 'title' | 'source'>): string {
  return deckCodeLabel(t, deck) ?? deck.title;
}

/** 這題在這份講義（各段的 questionIds 連起來）裡的順位，從 1 起算；不在裡面回 null */
export function itemPosition(deck: Pick<HandoutDeckEntry, 'sections'>, questionId: string): number | null {
  let at = 0;
  for (const s of deck.sections) {
    for (const id of s.questionIds) {
      at += 1;
      if (id === questionId) return at;
    }
  }
  return null;
}

/** 題目的來源位置：講義是「第 N 頁」（投影片號）；考卷是「第 N 題」（在考卷裡的順位；找不到順位時退回列號） */
export function positionLabel(t: Translate, n: FormatCount, deck: DeckWithSections, q: Pick<HandoutQuestionSnapshot, 'id' | 'slide'>): string {
  if (!isPaperDeck(deck)) return t(msg({ id: 'exam.q.slide', message: `第 ${n(q.slide)} 頁`, comment: '唯讀題目的來源：講義的頁次（已格式化）' }));
  // 佔位符和 exam.q.slide 一樣是 {0}（抽字時成員運算式會變成位置編號），英文 catalog 才能照樣寫 Question {0}
  const pos = { n: n(itemPosition(deck, q.id) ?? q.slide) };
  return t(msg({ id: 'exam.q.item', message: `第 ${pos.n} 題`, comment: '唯讀題目的來源：這題是考卷的第幾題（順位，已格式化）' }));
}
