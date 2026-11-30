// 殼層依路徑預先載入的路由表（src/shell/route-preload.json，06 第 8.2 節）要和 src/app/router.tsx 一致：
// 每個 lazy 頁面都有一列、module 相同；pattern 只比對「去掉 /en、轉小寫、補結尾斜線」之後的路徑，各自只命中自己的頁面
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import table from '../src/shell/route-preload.json' with { type: 'json' };

const root = fileURLToPath(new URL('..', import.meta.url));
const router = readFileSync(`${root}src/app/router.tsx`, 'utf8');
const lazyPages = [...router.matchAll(/import\('\.\.\/pages\/([A-Za-z]+)\.tsx'\)/g)].map((m) => `src/pages/${m[1]}.tsx`);
// lazyPage 的第三個參數是層名稱（'pages' 或 'lab'）的頁面：字串在第二層或第三層 catalog（lingui.config.ts）
const layerOfPage = new Map(
  [...router.matchAll(/import\('\.\.\/pages\/([A-Za-z]+)\.tsx'\)(?:,\s*[^,()]+(?:\([^)]*\))?)?,\s*'(pages|lab)'\)/g)].map((m) => [
    `src/pages/${m[1]}.tsx`,
    m[2],
  ]),
);
const routes = table.routes as { pattern: string; module: string; content: string[]; catalog?: string }[];
const match = (path: string) => routes.find((r) => new RegExp(r.pattern).test(path))?.module;

describe('route-preload.json', () => {
  it('router.tsx 的每個 lazy 頁面都在表裡，表裡沒有多出來的頁面', () => {
    expect(lazyPages.length).toBeGreaterThan(5);
    expect([...new Set(routes.map((r) => r.module))].sort()).toEqual([...new Set(lazyPages)].sort());
  });

  it('pattern 各自命中自己的頁面；首頁（在入口 chunk 裡）與不存在的路徑不預先載入頁面 chunk', () => {
    expect(match('/play/')).toBe('src/pages/Play.tsx');
    expect(match('/level/lv_h2zx7srx/')).toBe('src/pages/Level.tsx');
    expect(match('/terms/')).toBe('src/pages/Terms.tsx');
    expect(match('/terms/tm_r4w8n2qe/')).toBe('src/pages/Term.tsx');
    expect(match('/chapter/ch_c5f8w2/')).toBe('src/pages/Chapter.tsx');
    expect(match('/me/badges/')).toBe('src/pages/Badges.tsx');
    expect(match('/lab/')).toBe('src/pages/Lab.tsx');
    expect(match('/lab/story/story_ywv2dy/')).toBe('src/pages/LabStory.tsx');
    expect(match('/lab/story/story_ywv2dy/st_98tppx/')).toBe('src/pages/LabStep.tsx');
    expect(match('/lab/ratios/')).toBe('src/pages/LabRatios.tsx');
    // 苦練區（2026-11-29 起有題庫層）：選擇頁、題庫首頁、題庫底下的題組與固定頁；舊網址（沒有題庫那一段）預載轉址後會落到的頁面
    expect(match('/exam/')).toBe('src/pages/ExamBanks.tsx');
    expect(match('/exam/midterm/')).toBe('src/pages/Exam.tsx');
    expect(match('/exam/midterm/d1s1/')).toBe('src/pages/ExamRun.tsx');
    expect(match('/exam/midterm/formula:fm_0tqaf9qd/')).toBe('src/pages/ExamRun.tsx');
    expect(match('/exam/all/')).toBe('src/pages/ExamRun.tsx');
    expect(match('/exam/d2s3/')).toBe('src/pages/ExamRun.tsx');
    expect(match('/exam/mock/')).toBe('src/pages/ExamMock.tsx');
    expect(match('/exam/midterm/mock/')).toBe('src/pages/ExamMock.tsx');
    expect(match('/exam/final/browse/')).toBe('src/pages/ExamBrowse.tsx');
    expect(match('/exam/teacher/')).toBe('src/pages/ExamTeacher.tsx');
    // 問老師頁的指定題庫（2026-11-30）：要排在 ExamRun 的「題庫／題組」那一列前面，不然會被當成 teacher 題庫的 midterm 題組
    expect(match('/exam/teacher/midterm/')).toBe('src/pages/ExamTeacher.tsx');
    expect(match('/')).toBeUndefined();
    expect(match('/me/')).toBe('src/pages/Me.tsx');
    expect(match('/level/lv_h2zx7srx/extra/')).toBeUndefined();
  });

  it('路由的 catalog 層和 router.tsx 裡 lazyPage 第三個參數一致；catalogLayers 每一層兩個語言都有', () => {
    expect(layerOfPage.size).toBeGreaterThan(5);
    // 同一個頁面模組可以有好幾列（苦練區的舊網址與新網址都預載同一頁），所以比對去重後的「模組對層」
    expect([...new Map(routes.filter((r) => r.catalog !== undefined).map((r) => [r.module, r.catalog] as const)).entries()].sort()).toEqual(
      [...layerOfPage.entries()].sort(),
    );
    const layers = (table as { catalogLayers: Record<string, Record<string, string>> }).catalogLayers;
    expect(Object.keys(layers).sort()).toEqual(['lab', 'pages']);
    for (const l of Object.values(layers)) expect(Object.keys(l).sort()).toEqual(['en', 'zh-TW']);
  });

  it('內容種類只用 preload-table.mjs 認得的六種；需要 ID 的種類（level、termDetail、story）所在的 pattern 的第一個捕捉群組是那個 ID', () => {
    const kinds = new Set(['chapterIndex', 'termIndex', 'tombstones', 'level', 'termDetail', 'story']);
    expect(routes.flatMap((r) => r.content).filter((c) => !kinds.has(c))).toEqual([]);
    // 捕捉群組的數量：在 pattern 後面接一個空的分支，空字串一定比對得到，結果陣列長度減一就是群組數
    const withId = routes.filter((r) => r.content.includes('level') || r.content.includes('termDetail') || r.content.includes('story'));
    expect(withId.map((r) => new RegExp(`${r.pattern}|`).exec('')!.length - 1)).toEqual(
      withId.map((r) => (r.content.includes('story') && r.pattern.includes('([^/]+)/([^/]+)') ? 2 : 1)),
    );
  });
});
