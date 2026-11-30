// 題目的角色標籤（2026-11-29）：有角色表的題庫（期末考）每一題都是某個利害關係人對這筆交易的看法，名稱依頁面語系（role.ts 的 roleTitleOf，2026-11-30）。
// 練習頁與模擬考放在題號列右側、背題閱讀頁與模擬考成績的逐題清單放在來源列。沒有角色的題（期中考）不畫。
import { Badge } from '@ledgerland/web-ui';
import type { HandoutManifestEntry, HandoutQuestionSnapshot } from '../../lib/content.ts';
import { useLocale } from '../../lib/useLocale.ts';
import { roleTitleOf } from './role.ts';

export function RoleTag({ index, q }: { index: HandoutManifestEntry; q: Pick<HandoutQuestionSnapshot, 'role'> }) {
  const locale = useLocale();
  const title = roleTitleOf(index, q, locale);
  if (title === null) return null;
  return (
    <Badge className="ll-exam-role-tag">
      <span data-testid="exam-role-tag">{title}</span>
    </Badge>
  );
}
