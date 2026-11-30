// 題目的角色（2026-11-29）：有角色表的題庫（期末考）每一題都是某個利害關係人對這筆交易的看法，講義檔的題帶 role（r1…），
// 名稱在 manifest 的 roles 裡（中英各一份，2026-11-30 起依頁面語系顯示）。純函式；標籤元件在 RoleTag.tsx。
import type { Locale } from '@ledgerland/i18n';
import { titleIn, type HandoutManifestEntry, type HandoutQuestionSnapshot, type HandoutRoleEntry } from '../../lib/content.ts';

/** 這一題的角色；題庫沒有角色表或這一題沒有角色時回 null */
export function roleOf(index: HandoutManifestEntry, q: Pick<HandoutQuestionSnapshot, 'role'>): HandoutRoleEntry | null {
  if (!q.role || !index.roles) return null;
  return index.roles.find((r) => r.id === q.role) ?? null;
}

/** 這一題的角色名稱（依語系）；沒有角色時回 null */
export function roleTitleOf(index: HandoutManifestEntry, q: Pick<HandoutQuestionSnapshot, 'role'>, locale: Locale): string | null {
  const role = roleOf(index, q);
  return role === null ? null : titleIn(role.title, locale);
}
