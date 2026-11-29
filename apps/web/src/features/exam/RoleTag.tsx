// 題目的角色標籤（2026-11-29）：有角色表的題庫（期末考）每一題都是某個利害關係人對這筆交易的看法，講義檔的題帶 role（r1…），
// 名稱在 manifest 的 roles 裡。練習頁與模擬考放在題號列右側、背題閱讀頁與模擬考成績的逐題清單放在來源列。沒有角色的題（期中考）不畫。
import { Badge } from '@ledgerland/web-ui';
import type { HandoutManifestEntry, HandoutQuestionSnapshot } from '../../lib/content.ts';

/** 這一題的角色名稱；題庫沒有角色表或這一題沒有角色時回 null */
export function roleTitleOf(index: HandoutManifestEntry, q: Pick<HandoutQuestionSnapshot, 'role'>): string | null {
  if (!q.role || !index.roles) return null;
  return index.roles.find((r) => r.id === q.role)?.title ?? null;
}

export function RoleTag({ index, q }: { index: HandoutManifestEntry; q: Pick<HandoutQuestionSnapshot, 'role'> }) {
  const title = roleTitleOf(index, q);
  if (title === null) return null;
  return (
    <Badge className="ll-exam-role-tag">
      <span lang="zh-TW" data-testid="exam-role-tag">
        {title}
      </span>
    </Badge>
  );
}
