// 舊網址的轉址（2026-11-29 加了題庫層）：/exam/mock/、/exam/list/、/exam/history/、/exam/browse/ 搬到 /exam/midterm/ 底下，
// 查詢字串照帶（?deck=d1&q=…、?tab=review）。放在 features 不放 pages：route-preload.test.ts 以 import('../pages/X.tsx') 找 lazy 頁面，
// 這個元件不是頁面、也不 lazy（很小，進入口 chunk）。舊題組的網址（/exam/d1/、/exam/all/）由題庫首頁的 legacySetId 處理。
import { Navigate, useLocation } from 'react-router';
import { localePath, stripLocale } from '@ledgerland/i18n';
import { useLocale } from '../../lib/useLocale.ts';
import { bankPath, MIDTERM_BANK } from './bank.ts';

export function LegacyRedirect() {
  const { pathname, search } = useLocation();
  const locale = useLocale();
  const rest = stripLocale(pathname).replace(/^\/exam/, '');
  return <Navigate replace to={localePath(locale, bankPath(MIDTERM_BANK, rest)) + search} />;
}
