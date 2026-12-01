// 模擬考的範圍（2026-11-30）：以前只有 all 與一份講義（d1）；期末題庫另有分類（g1，整類的講義）與角色（r1，某個利害關係人的全部題），
// 設定頁改成先選「範圍種類」再選那一種裡的哪一個。這裡是純函式：範圍 ID 是哪一種、它有哪些題（依講義順序）、這個題庫有沒有這個範圍。
// 題目順序和 sets.ts 的 resolveSet 一致（分類依 deckIds 的順序、角色依講義順序）；不在這裡抽題，抽題在頁面（run.ts 的 startRun）。
import type { HandoutDeckEntry, HandoutManifestEntry } from '../../lib/content.ts';
import { allQuestionIds, mainDecks } from './sets.ts';

export type MockScopeKind = 'all' | 'group' | 'role' | 'deck';

/** 範圍 ID 是哪一種：all、g 開頭是分類、r 開頭是角色，其餘（d1）當講義 */
export function mockScopeKind(scope: string): MockScopeKind {
  if (scope === 'all') return 'all';
  if (/^g[1-9]\d*$/.test(scope)) return 'group';
  if (/^r[1-9]\d*$/.test(scope)) return 'role';
  return 'deck';
}

const sortedDecks = (index: HandoutManifestEntry): HandoutDeckEntry[] => [...index.decks].sort((a, b) => a.order - b.order);
const deckIds = (d: HandoutDeckEntry): string[] => d.sections.flatMap((s) => s.questionIds);

/** 這個範圍的題目 ID：all 是全部（講義順序；不含 featured 的講義，2026-12-01）、分類是那一類各講義的題（依 deckIds 的順序）、角色是那個角色的題（講義順序）、講義是那一份的；
 *  題庫裡沒有這個範圍時回空陣列 */
export function mockScopeIds(index: HandoutManifestEntry, scope: string): string[] {
  switch (mockScopeKind(scope)) {
    case 'all':
      return allQuestionIds(index);
    case 'group': {
      const group = index.groups?.find((g) => g.id === scope);
      if (!group) return [];
      return group.deckIds.flatMap((id) => {
        const d = index.decks.find((x) => x.id === id);
        return d ? deckIds(d) : [];
      });
    }
    case 'role': {
      const role = index.roles?.find((r) => r.id === scope);
      if (!role) return [];
      const wanted = new Set(role.questionIds);
      return allQuestionIds(index).filter((id) => wanted.has(id));
    }
    case 'deck': {
      const d = sortedDecks(index).find((x) => x.id === scope);
      return d ? deckIds(d) : [];
    }
  }
}

/** 這個題庫有這個範圍（all 永遠有；分類與角色只有期末題庫有） */
export function isMockScope(index: HandoutManifestEntry, scope: string): boolean {
  switch (mockScopeKind(scope)) {
    case 'all':
      return true;
    case 'group':
      return index.groups?.some((g) => g.id === scope) ?? false;
    case 'role':
      return index.roles?.some((r) => r.id === scope) ?? false;
    case 'deck':
      return index.decks.some((d) => d.id === scope);
  }
}

/** 這個題庫的範圍種類有哪些可以選：有分類才有「依分類」、有角色才有「依角色」；只有 all 與 deck 時設定頁維持一層（期中題庫） */
export function mockScopeKinds(index: HandoutManifestEntry): MockScopeKind[] {
  const kinds: MockScopeKind[] = ['all'];
  if (index.groups && index.groups.length > 0) kinds.push('group');
  if (index.roles && index.roles.length > 0) kinds.push('role');
  kinds.push('deck');
  return kinds;
}

/** 切換範圍種類時的預設範圍：all 是 all，其他是那一種的第一個（講義跳過 featured 的，膠囊順序不變）；那一種沒有東西時退回 all */
export function firstMockScopeOf(index: HandoutManifestEntry, kind: MockScopeKind): string {
  switch (kind) {
    case 'all':
      return 'all';
    case 'group':
      return index.groups?.[0]?.id ?? 'all';
    case 'role':
      return index.roles?.[0]?.id ?? 'all';
    case 'deck':
      return mainDecks(index)[0]?.id ?? sortedDecks(index)[0]?.id ?? 'all';
  }
}
