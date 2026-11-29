// 苦練區各頁讀網址裡的題庫（/exam/:bank/…）：回題庫 ID、帶語系與題庫的連結函式，以及「:bank 其實是舊題組 ID」的情況
// （2026-11-29 之前的網址 /exam/d1/、/exam/all/、/exam/formula:fm_…/；題庫首頁拿到 legacySetId 就轉到 /exam/midterm/<題組>/）。
import { useLocation, useParams } from 'react-router';
import { localePath, type Locale } from '@ledgerland/i18n';
import { useLocale } from '../../lib/useLocale.ts';
import { bankPath } from './bank.ts';
import { isSetId } from './sets.ts';

export interface ExamBankRoute {
  bank: string;
  locale: Locale;
  /** 這個題庫底下的連結：href('/mock/') 是 /exam/<題庫>/mock/（英文站帶 /en） */
  href: (p: string) => string;
  /** 站內其他地方的連結（/exam/、/formulas/…） */
  site: (p: string) => string;
  /** 網址的 :bank 其實是舊題組 ID 時是那個 ID，否則 null */
  legacySetId: string | null;
  /** 目前網址的查詢字串（轉址時帶著） */
  search: string;
}

export function useExamBank(): ExamBankRoute {
  const { bank = '' } = useParams();
  const locale = useLocale();
  const { search } = useLocation();
  return {
    bank,
    locale,
    href: (p) => localePath(locale, bankPath(bank, p)),
    site: (p) => localePath(locale, p),
    legacySetId: isSetId(bank) ? bank : null,
    search,
  };
}
