// 題庫的介面文字（2026-11-29）：已知的題庫（期中考 midterm、期末考 final）有自己的標題、說明與返回鍵的字；
// 之後再加的題庫先退回 manifest 裡的 title（content/handout/<題庫>/decks.json 的名稱）。徽章頁、問老師頁、題庫選擇頁與各頁的頂欄共用。
import { useLingui } from '@lingui/react/macro';
import type { HandoutManifestEntry } from '../../lib/content.ts';
import { MIDTERM_BANK } from './bank.ts';

export interface BankText {
  /** 題庫首頁與各處的標題，例如「期中考苦練」 */
  title: string;
  /** 返回鍵上的短字（必須是 back 的一部分） */
  short: string;
  /** 題庫首頁開頭的一句說明 */
  intro: string;
  /** 子頁返回鍵的可讀名稱，例如「回到期中考苦練」 */
  back: string;
}

export const FINAL_BANK = 'final';

/** 回一個函式：徽章頁與問老師頁一次要好幾個題庫的文字，hook 不能在迴圈裡呼叫 */
export function useBankTexts(): (bank: string, index?: HandoutManifestEntry | null) => BankText {
  const { t } = useLingui();
  return (bank, index) => {
    const short = t({ id: 'exam.run.back.short', message: '苦練', comment: '練習頁頁首返回按鈕上的短字（必須是「回到期中考苦練」的一部分）' });
    if (bank === MIDTERM_BANK)
      return {
        title: t({ id: 'exam.title', message: '期中考苦練', comment: '期中考題庫的標題；題庫首頁、選擇頁的卡與徽章頁的分區都用這個名稱' }),
        short,
        intro: t({
          id: 'exam.bank.midterm.intro',
          message: '只收陳老師期中考三份講義的練習題，題目、選項與解答都照講義；範圍以老師公告為準。',
          comment: '期中考題庫首頁的一句說明',
        }),
        back: t({ id: 'exam.run.back', message: '回到期中考苦練', comment: '練習頁頁首返回按鈕的可讀名稱' }),
      };
    if (bank === FINAL_BANK)
      return {
        title: t({ id: 'exam.bank.final.title', message: '期末考苦練', comment: '期末考題庫的標題；選擇頁的卡、題庫首頁、徽章頁的分區都用這個名稱' }),
        short,
        intro: t({
          id: 'exam.bank.final.intro',
          message: '只收陳老師期末考講義裡的解讀類型練習題，題目、選項與解答都照講義；有爭議與財務指標的題先不收，範圍以老師公告為準。',
          comment: '期末考題庫首頁的一句說明',
        }),
        back: t({ id: 'exam.bank.final.back', message: '回到期末考苦練', comment: '期末考題庫子頁返回按鈕的可讀名稱（必須包含短字「苦練」）' }),
      };
    const title = index?.title ?? bank;
    return {
      title,
      short: title,
      intro: '',
      back: t({ id: 'exam.bank.other.back', message: `回到${title}`, comment: '沒有專屬文字的題庫，子頁返回按鈕的可讀名稱；title 是題庫在 manifest 裡的名稱' }),
    };
  };
}

export function useBankText(bank: string, index?: HandoutManifestEntry | null): BankText {
  return useBankTexts()(bank, index);
}
