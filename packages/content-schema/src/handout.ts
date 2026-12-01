// 講義題庫（08 的講義題庫一節；維護者 2026-11-04 的決定，14 第 5.2 節）：老師授權、逐字收錄的講義練習題，是原創內容以外的獨立非原創區。
// 題庫可以有好幾個（2026-11-29 起）：content/handout/banks.json 列出題庫 ID 與順序，每個題庫一個資料夾 content/handout/<bankId>/，裡面是
// decks.json（講義清單、各段的投影片範圍、人工排除與請老師確認、整份講義的預設原因與保留清單）、ids.json（投影片到 hq_ ID 的對照表，ID 永不改變）、
// questions.json（題目本身，由 tools/handout-extract.mjs 與 tools/handout-import.mjs 產生，不手改）與可選的 formula-links.json（會計公式的講義對照）。
// 這裡只定義形狀與交叉檢查；不經過 validateBundle、lock 與原創性檢查。
// 講義有兩種來源（2026-11-08）：pptx（抽題工具，段落是投影片範圍，題目以 deck:slide 定位）與 csv（老師在 iClass 用的 ee-class 第 4 版測驗匯入檔，
// 段落依「類別」欄分、沒有投影片範圍，題目以題目文字的雜湊 deck:k<12 碼> 定位，slide 存的是 CSV 的資料列號，給老師對照用）。
// 純 TypeScript、只用 zod，不碰 DOM 與 Node。
import { z } from 'zod';
import { LocalizedText, RevKind, idSchema } from './common.ts';
import type { ContentIssue } from './validate.ts';

/** 選項的字母：講義的練習題是 A、B、C 三選一；CSV 匯入的題最多 5 個選項（2026-11-08），是非題是「是」「否」兩個 */
export const HANDOUT_LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;
export const HandoutLetter = z.enum(HANDOUT_LETTERS);
export type HandoutLetter = z.infer<typeof HandoutLetter>;
export const HANDOUT_MIN_OPTIONS = 2;
export const HANDOUT_MAX_OPTIONS = HANDOUT_LETTERS.length;

/**
 * 題庫 ID（banks.json、資料夾名、HandoutBank.id、網址 /exam/<bankId>/）：小寫字母開頭，只有小寫字母與數字。
 * 保留字是 /exam/ 底下同一個位置已經在用的字（全部、錯題、沒把握、老師頁、模擬考、清單、瀏覽、紀錄），加上講義與段的 ID 形式（d1、d2s3），題庫不能撞到。
 */
export const HANDOUT_BANK_ID_RE = /^[a-z][a-z0-9]*$/;
export const RESERVED_BANK_IDS = ['all', 'wrong', 'unsure', 'teacher', 'mock', 'list', 'browse', 'history'] as const;
const DECK_LIKE_ID_RE = /^(d[1-9]\d*(s[1-9]\d*)?|[gr][1-9]\d*)$/;
/** 題庫 ID 是保留字（含講義、段、分類與角色的 ID 形式） */
export const isReservedBankId = (id: string): boolean => (RESERVED_BANK_IDS as readonly string[]).includes(id) || DECK_LIKE_ID_RE.test(id);
/** 題庫 ID 不合規則時回傳原因，合規則回傳 null */
export function bankIdProblem(id: string): string | null {
  if (!HANDOUT_BANK_ID_RE.test(id)) return `題庫 ID「${id}」要是小寫字母開頭、只含小寫字母與數字`;
  if (isReservedBankId(id)) return `題庫 ID「${id}」是保留字（/exam/ 底下已經有這個位置，或是講義與段的 ID 形式）`;
  return null;
}
export const HandoutBankId = z
  .string()
  .regex(HANDOUT_BANK_ID_RE, '題庫 ID 要是小寫字母開頭、只含小寫字母與數字')
  .refine((id) => !isReservedBankId(id), { message: '題庫 ID 是保留字（/exam/ 底下已經有這個位置，或是講義與段的 ID 形式）' });

/** 題庫清單 content/handout/banks.json：有順序、不重複（重複由 validateHandoutBanks 與讀檔端擋）；每個 ID 對應一個資料夾 */
export const HandoutBanks = z
  .object({
    $comment: z.string().optional(),
    banks: z.array(HandoutBankId).min(1),
  })
  .strict();
export type HandoutBanks = z.infer<typeof HandoutBanks>;

/**
 * 不收或請老師確認的原因（2026-11-29 起六種，2026-12-02 加 teacher_declined）：
 * conflicting_answer 答案在兩份講義不同、explanation_issue 解析有錯字或和公式不合、check 照收但請老師確認、disputed 題目或答案有疑義、
 * ratio 考的是指標計算（不在這個題庫的範圍）、other_type 不是這個題庫收的題型、teacher_declined 問過老師、老師回覆不收（不再列在問老師頁，說明留著當紀錄）。
 */
export const HANDOUT_EXCLUSION_REASONS = ['conflicting_answer', 'explanation_issue', 'check', 'disputed', 'ratio', 'other_type', 'teacher_declined'] as const;
export const HandoutExclusionReason = z.enum(HANDOUT_EXCLUSION_REASONS);
export type HandoutExclusionReason = z.infer<typeof HandoutExclusionReason>;

/** 每種原因的規則：included 收不收、review 問老師頁列不列、noteRequired 說明是否必填。收不收、列不列都只看這張表，不另外寫 if */
export interface HandoutExclusionRule {
  included: boolean;
  review: boolean;
  noteRequired: boolean;
}
export const HANDOUT_EXCLUSION_RULES: Readonly<Record<HandoutExclusionReason, HandoutExclusionRule>> = {
  conflicting_answer: { included: false, review: true, noteRequired: true },
  explanation_issue: { included: false, review: true, noteRequired: true },
  check: { included: true, review: true, noteRequired: true },
  disputed: { included: false, review: true, noteRequired: true },
  ratio: { included: false, review: true, noteRequired: false },
  other_type: { included: false, review: true, noteRequired: false },
  teacher_declined: { included: false, review: false, noteRequired: true },
};
/** 不收的原因（defaultReason 只能用這些） */
export const EXCLUDING_REASONS = HANDOUT_EXCLUSION_REASONS.filter((r) => !HANDOUT_EXCLUSION_RULES[r].included);

export const HANDOUT_SOURCES = ['pptx', 'csv'] as const;
export const HandoutSource = z.enum(HANDOUT_SOURCES);
export type HandoutSource = z.infer<typeof HandoutSource>;

const DECK_ID_RE = /^d[1-9]\d*$/;
/** 分類（好幾份講義的一組，2026-11-29 期末題庫用）的 ID：g1、g2…，和講義、段一樣可以當題組 ID（/exam/<題庫>/g1/） */
const GROUP_ID_RE = /^g[1-9]\d*$/;
/** 角色（利害關係人，2026-11-29 期末題庫用）的 ID：r1、r2…，也可以當題組 ID（/exam/<題庫>/r1/） */
const ROLE_ID_RE = /^r[1-9]\d*$/;
const SECTION_ID_RE = /^d[1-9]\d*s[1-9]\d*$/;
/** CSV 題目的鍵：k 加題目文字雜湊的前 12 碼（十六進位），由匯入工具算 */
const CSV_KEY_RE = /^k[0-9a-f]{12}$/;
const SLIDE_KEY_RE = /^d[1-9]\d*:([1-9]\d*|k[0-9a-f]{12})$/;
const slide = z.number().int().min(1);

export const HandoutSection = z
  .object({
    id: z.string().regex(SECTION_ID_RE, '段的 ID 寫成 d1s1'),
    title: z.string().min(1),
    /** 投影片範圍（pptx 講義必填）；CSV 講義的段沒有範圍，題目依「類別」欄的值對上段的 title */
    slides: z.tuple([slide, slide]).optional(),
  })
  .strict();
export const HandoutDeck = z
  .object({
    id: z.string().regex(DECK_ID_RE, '講義的 ID 寫成 d1'),
    order: z.number().int().min(1),
    /** 講義在教材裡的編號，例如 0-1 */
    code: z.string().min(1),
    title: z.string().min(1),
    /** 本機講義資料夾裡的檔名（永不 commit 的 pptx，或老師的 csv） */
    file: z.string().regex(/\.(pptx|csv)$/, '講義檔是 pptx 或 csv'),
    /** 來源：省略就是 pptx（抽題工具）；csv 是 ee-class 第 4 版測驗匯入檔（匯入工具） */
    source: HandoutSource.optional(),
    sections: z.array(HandoutSection).min(1),
    /** 保留清單（只給 pptx 講義，不重複）：decks.json 有 defaultReason 時，列在這裡的題目投影片才收；沒列、也沒有個別排除的題一律套 defaultReason */
    keep: z.array(slide).optional(),
    /** 這份講義的題不分角色（2026-11-30，期末題庫裡的期中考考卷）：題庫有 roles 時不要求它的題判得出角色，manifest 的 roles 與題目的 role 也不含它 */
    skipRoles: z.literal(true).optional(),
    /** 不歸任何分類、在苦練首頁上方自己一張卡（2026-12-01，期末題庫的「期中考複習」）；有 groups 時不要求它屬於一類 */
    featured: z.literal(true).optional(),
    /** 這份講義對應的實驗室故事步（2026-11-30：期末 18 份講義就是故事的 18 筆交易）；content:check 確認故事與步都存在。練習頁與故事步驟頁互相連 */
    story: z
      .object({ id: z.string().regex(/^story_[0-9a-z]+$/, '故事 ID 寫成 story_xxxxxx'), step: z.string().regex(/^st_[0-9a-z]+$/, '步的 ID 寫成 st_xxxxxx') })
      .strict()
      .optional(),
  })
  .strict();
/** 講義的來源（省略視為 pptx） */
export const handoutSourceOf = (deck: { source?: HandoutSource | undefined }): HandoutSource => deck.source ?? 'pptx';
const SlideRef = z.object({ deck: z.string().regex(DECK_ID_RE), slide }).strict();
export const HandoutExclusionEntry = z
  .object({
    deck: z.string().regex(DECK_ID_RE),
    slide,
    reason: HandoutExclusionReason,
    /** 老師審核頁顯示的說明（台灣中文、第一人稱）；是否必填依 HANDOUT_EXCLUSION_RULES（validateHandout 檢查） */
    note: z.string().min(1).optional(),
    /** 相關的題（答案不同的另一題） */
    related: z.array(SlideRef).optional(),
  })
  .strict();
/** 講義的分類（2026-11-29）：期末題庫的 18 份講義是同一家公司依序發生的 18 筆交易，依交易性質分成幾類，苦練首頁一類一張卡、整類可以一起練 */
export const HandoutGroup = z
  .object({
    id: z.string().regex(GROUP_ID_RE, '分類的 ID 寫成 g1'),
    /** 分類名稱，中英雙語（2026-11-30 起；英文站要顯示英文） */
    title: LocalizedText,
    /** 這一類的講義 ID，依要顯示的順序；每份講義只能屬於一類 */
    decks: z.array(z.string().regex(DECK_ID_RE)).min(1),
  })
  .strict();
export type HandoutGroup = z.infer<typeof HandoutGroup>;
/**
 * 利害關係人的角色（2026-11-29）：期末講義的每一題都是某個角色對這筆交易的看法（題目的 topic 寫「股東對…的決策」「銀行債權人對…的反面看法」，
 * 第 32、33 張的題 topic 沒寫角色、情境以「財務主管…」開頭）。角色由 keywords 判定（roleOfQuestion），不寫進 questions.json；情境開頭優先、最早出現的關鍵字算。
 */
export const HandoutRole = z
  .object({
    id: z.string().regex(ROLE_ID_RE, '角色的 ID 寫成 r1'),
    /** 角色名稱，中英雙語（2026-11-30 起） */
    title: LocalizedText,
    /** 判定用的關鍵字：先找 scenario 開頭（ROLE_SCENARIO_HEAD 個字），再找 topic；同一段文字裡最早出現的算 */
    keywords: z.array(z.string().min(1)).min(1),
  })
  .strict();
export type HandoutRole = z.infer<typeof HandoutRole>;
/** roleOfQuestion 在 scenario 裡只看開頭這麼多個字（角色通常在第一句：「你是出資股東…」「財務主管觀察到…」） */
export const ROLE_SCENARIO_HEAD = 30;
/**
 * 一題的角色 ID：先看 scenario 的開頭（「你是出資股東，…」「財務主管觀察到…」），沒中再看 topic；
 * 同一段文字裡以最早出現的關鍵字為準（「供應商對『授信條件』的決策」是供應商，不是銀行），同一個位置依 roles 的順序；都沒中回 null
 */
export function roleOfQuestion(q: { topic: string; scenario: string }, roles: readonly HandoutRole[]): string | null {
  for (const field of [q.scenario.slice(0, ROLE_SCENARIO_HEAD), q.topic]) {
    let best: { id: string; at: number } | null = null;
    for (const r of roles) {
      for (const k of r.keywords) {
        const at = field.indexOf(k);
        if (at >= 0 && (best === null || at < best.at)) best = { id: r.id, at };
      }
    }
    if (best) return best.id;
  }
  return null;
}
export const HandoutDecks = z
  .object({
    $comment: z.string().optional(),
    title: z.string().min(1),
    decks: z.array(HandoutDeck).min(1),
    /** 選用的分類（validateHandout 檢查：ID 不重複、講義存在、每份講義恰好屬於一類）；沒設時首頁一份講義一張卡 */
    groups: z.array(HandoutGroup).min(1).optional(),
    /** 選用的角色表（validateHandout 檢查：ID 不重複、每一題收錄的題都判得出角色）；沒設時首頁沒有「依角色練」 */
    roles: z.array(HandoutRole).min(1).optional(),
    exclusions: z.array(HandoutExclusionEntry),
    /** 整份題庫的預設原因（只能是不收的原因，validateHandout 檢查）：有設時，pptx 講義裡不在 keep、也沒有個別排除的題一律套這個原因（不需要 note） */
    defaultReason: HandoutExclusionReason.optional(),
  })
  .strict();
export type HandoutDecks = z.infer<typeof HandoutDecks>;

export const HandoutIds = z.record(z.string().regex(SLIDE_KEY_RE, '鍵寫成 d1:16'), idSchema('handoutQuestion'));
export type HandoutIds = z.infer<typeof HandoutIds>;

export const HandoutOption = z.object({ letter: HandoutLetter, text: z.string().min(1) }).strict();
export const HandoutExclusion = z
  .object({ reason: HandoutExclusionReason, note: z.string().min(1).optional(), related: z.array(idSchema('handoutQuestion')) })
  .strict();
export const HandoutQuestion = z
  .object({
    id: idSchema('handoutQuestion'),
    rev: z.number().int().min(1),
    revKind: RevKind,
    answerRev: z.number().int().min(1),
    deck: z.string().regex(DECK_ID_RE),
    section: z.string().regex(SECTION_ID_RE),
    /** pptx 講義：投影片編號（1 起算）；CSV 講義：CSV 的資料列號（第 1 筆資料是 1），每次匯入重算 */
    slide,
    /** CSV 講義的題才有：ids.json 的鍵是 deck:key，題目文字改了就是新題 */
    key: z.string().regex(CSV_KEY_RE, 'CSV 題目的鍵寫成 k 加 12 碼十六進位').optional(),
    /** 投影片標題「練習題：」後面的短語；CSV 的題是題幹開頭的一句 */
    topic: z.string().min(1),
    /** 情境；CSV 的題沒有「情境：」「問題：」分段時是空字串 */
    scenario: z.string(),
    question: z.string().min(1),
    /** 講義的練習題固定三個；CSV 匯入的題 2 到 5 個 */
    options: z.array(HandoutOption).min(HANDOUT_MIN_OPTIONS).max(HANDOUT_MAX_OPTIONS),
    /** 正解的字母；兩個以上是任一正確（講義標 B/C 都對的題）。CSV 的複選題（全選才對）還不支援，匯入時略過 */
    answer: z.array(HandoutLetter).min(1).max(HANDOUT_MAX_OPTIONS),
    explanation: z.string().min(1),
    status: z.enum(['included', 'excluded']),
    exclusion: HandoutExclusion.optional(),
  })
  .strict();
export type HandoutQuestion = z.infer<typeof HandoutQuestion>;

export const HandoutBank = z
  .object({
    id: HandoutBankId,
    rev: z.number().int().min(1),
    title: z.string().min(1),
    questions: z.array(HandoutQuestion),
  })
  .strict();
export type HandoutBank = z.infer<typeof HandoutBank>;

export const HANDOUT_DIR = 'content/handout';
export const HANDOUT_BANKS_FILE = `${HANDOUT_DIR}/banks.json`;
/** 一個題庫的四個檔案（相對 repo 根目錄的路徑；issue 的 file 欄位用這些） */
export const handoutFiles = (bankId: string) =>
  ({
    decks: `${HANDOUT_DIR}/${bankId}/decks.json`,
    ids: `${HANDOUT_DIR}/${bankId}/ids.json`,
    bank: `${HANDOUT_DIR}/${bankId}/questions.json`,
    links: `${HANDOUT_DIR}/${bankId}/formula-links.json`,
  }) as const;
export type HandoutFiles = ReturnType<typeof handoutFiles>;

function parseOrIssues<T>(schema: z.ZodType<T>, data: unknown, file: string, issues: ContentIssue[]): T | undefined {
  const r = schema.safeParse(data);
  if (r.success) return r.data;
  for (const i of r.error.issues) issues.push({ file, path: i.path.map(String).join('.') || '(root)', message: i.message });
  return undefined;
}

/**
 * 一個題庫三個檔案的形狀與交叉檢查：題庫 ID 對上資料夾、段落範圍不重疊、每題落在所屬講義的某一段、ID 對照表與題目一致、答案都在選項裡、
 * 收不收與原因依 HANDOUT_EXCLUSION_RULES、答案不同的題互相指向、keep 與 defaultReason 的一致。
 * 回傳的 issues 和 validateBundle 同一種形狀（file、path、message）
 */
export function validateHandout(decksData: unknown, idsData: unknown, bankData: unknown, bankId: string): ContentIssue[] {
  const issues: ContentIssue[] = [];
  const FILES = handoutFiles(bankId);
  const decks = parseOrIssues(HandoutDecks, decksData, FILES.decks, issues);
  const ids = parseOrIssues(HandoutIds, idsData, FILES.ids, issues);
  const bank = parseOrIssues(HandoutBank, bankData, FILES.bank, issues);
  if (!decks || !ids || !bank) return issues;
  const push = (file: string, path: string, message: string) => issues.push({ file, path, message, rule: 'handout' });
  if (bank.id !== bankId) push(FILES.bank, 'id', `題庫 ID 要和資料夾一樣是 ${bankId}，檔案裡寫 ${bank.id}`);
  if (decks.defaultReason !== undefined && HANDOUT_EXCLUSION_RULES[decks.defaultReason].included)
    push(FILES.decks, 'defaultReason', `defaultReason 要是不收的原因（${EXCLUDING_REASONS.join('、')}），不能是 ${decks.defaultReason}`);
  if (decks.groups) {
    const allDeckIds = new Set(decks.decks.map((d) => d.id));
    const groupIds = new Set<string>();
    const grouped = new Map<string, string>();
    decks.groups.forEach((g, gi) => {
      if (groupIds.has(g.id)) push(FILES.decks, `groups.${gi}.id`, `分類 ID 重複：${g.id}`);
      groupIds.add(g.id);
      g.decks.forEach((deckId, i) => {
        if (!allDeckIds.has(deckId)) push(FILES.decks, `groups.${gi}.decks.${i}`, `分類 ${g.id} 列了不存在的講義 ${deckId}`);
        else if (grouped.has(deckId)) push(FILES.decks, `groups.${gi}.decks.${i}`, `講義 ${deckId} 同時在分類 ${grouped.get(deckId)} 與 ${g.id}`);
        grouped.set(deckId, g.id);
      });
    });
    for (const d of decks.decks)
      if (!grouped.has(d.id) && !d.featured) push(FILES.decks, 'groups', `有分類時每份講義都要屬於一類（featured 的除外）：${d.id} 沒有分類`);
  }
  if (decks.roles) {
    const roleIds = new Set<string>();
    decks.roles.forEach((r, ri) => {
      if (roleIds.has(r.id)) push(FILES.decks, `roles.${ri}.id`, `角色 ID 重複：${r.id}`);
      roleIds.add(r.id);
    });
    const skipRoles = new Set(decks.decks.filter((d) => d.skipRoles).map((d) => d.id));
    const deckSource = new Map(decks.decks.map((d) => [d.id, handoutSourceOf(d)]));
    bank.questions.forEach((q, qi) => {
      if (q.status === 'included' && !skipRoles.has(q.deck) && roleOfQuestion(q, decks.roles!) === null)
        push(
          FILES.bank,
          `questions.${qi}`,
          `有角色表時每一題收錄的題都要判得出角色：${q.deck} 第 ${q.slide} ${deckSource.get(q.deck) === 'csv' ? '列' : '張'}（${q.topic}）沒有中任何關鍵字（不分角色的講義要設 skipRoles）`,
        );
    });
  }
  /** 說明是否必填依規則表 */
  const noteCheck = (file: string, path: string, ex: { reason: HandoutExclusionReason; note?: string | undefined }) => {
    if (HANDOUT_EXCLUSION_RULES[ex.reason].noteRequired && ex.note === undefined)
      push(file, `${path}.note`, `原因是 ${ex.reason} 的題要有 note（給老師看的說明）`);
  };

  const deckById = new Map<string, HandoutDecks['decks'][number]>();
  decks.decks.forEach((d, di) => {
    if (deckById.has(d.id)) push(FILES.decks, `decks.${di}.id`, `講義 ID 重複：${d.id}`);
    deckById.set(d.id, d);
    const source = handoutSourceOf(d);
    if (source === 'csv' && !d.file.endsWith('.csv')) push(FILES.decks, `decks.${di}.file`, `CSV 講義 ${d.id} 的檔名要以 .csv 結尾`);
    if (source === 'pptx' && !d.file.endsWith('.pptx')) push(FILES.decks, `decks.${di}.file`, `pptx 講義 ${d.id} 的檔名要以 .pptx 結尾`);
    if (source === 'csv' && d.keep) push(FILES.decks, `decks.${di}.keep`, `CSV 講義 ${d.id} 不支援 keep（列號會變）`);
    if (d.keep && new Set(d.keep).size !== d.keep.length) push(FILES.decks, `decks.${di}.keep`, `講義 ${d.id} 的 keep 有重複的投影片`);
    const titles = new Set<string>();
    d.sections.forEach((s, i) => {
      if (!s.id.startsWith(`${d.id}s`)) push(FILES.decks, `decks.${di}.sections.${i}.id`, `段的 ID ${s.id} 要以 ${d.id}s 開頭`);
      if (source === 'csv') {
        if (s.slides) push(FILES.decks, `decks.${di}.sections.${i}.slides`, `CSV 講義的段 ${s.id} 沒有投影片範圍`);
        if (titles.has(s.title)) push(FILES.decks, `decks.${di}.sections.${i}.title`, `CSV 講義的段 title「${s.title}」重複（題目依「類別」欄對上 title）`);
        titles.add(s.title);
      } else if (!s.slides) push(FILES.decks, `decks.${di}.sections.${i}.slides`, `pptx 講義的段 ${s.id} 要有投影片範圍`);
    });
    if (source === 'pptx') {
      const sorted = d.sections.filter((s) => s.slides).sort((a, b) => a.slides![0] - b.slides![0]);
      sorted.forEach((s, i) => {
        if (s.slides![0] > s.slides![1]) push(FILES.decks, `decks.${di}.sections.${i}.slides`, `段 ${s.id} 的範圍起點大於終點`);
        const prev = sorted[i - 1];
        if (prev && prev.slides![1] >= s.slides![0]) push(FILES.decks, `decks.${di}.sections.${i}.slides`, `段 ${s.id} 和 ${prev.id} 的投影片範圍重疊`);
      });
    }
  });
  const sectionOf = (deckId: string, n: number) => deckById.get(deckId)?.sections.find((s) => s.slides && n >= s.slides[0] && n <= s.slides[1]);
  const isCsvDeck = (deckId: string) => {
    const d = deckById.get(deckId);
    return d !== undefined && handoutSourceOf(d) === 'csv';
  };

  const idValues = new Map<string, string>();
  for (const [key, id] of Object.entries(ids)) {
    const prev = idValues.get(id);
    if (prev !== undefined) push(FILES.ids, key, `ID ${id} 同時給了 ${prev} 與 ${key}`);
    idValues.set(id, key);
    const [deckId, rest] = key.split(':') as [string, string];
    if (!deckById.has(deckId)) push(FILES.ids, key, `講義 ${deckId} 不在 decks.json 裡`);
    else if (isCsvDeck(deckId) !== rest.startsWith('k'))
      push(FILES.ids, key, isCsvDeck(deckId) ? `CSV 講義 ${deckId} 的鍵要寫成 ${deckId}:k<雜湊>` : `pptx 講義 ${deckId} 的鍵要寫成 ${deckId}:<投影片號>`);
  }

  // 人工排除與保留清單（投影片鍵 deck:slide），給題目那一側的 defaultReason 檢查用
  const manualExclusion = new Map(decks.exclusions.map((ex) => [`${ex.deck}:${ex.slide}`, ex]));
  const keepSet = new Set(decks.decks.flatMap((d) => (d.keep ?? []).map((n) => `${d.id}:${n}`)));

  const byId = new Map<string, HandoutQuestion>();
  const slideKeys = new Set<string>();
  bank.questions.forEach((q, qi) => {
    const path = `questions.${qi}`;
    if (byId.has(q.id)) push(FILES.bank, `${path}.id`, `題目 ID 重複：${q.id}`);
    byId.set(q.id, q);
    const deck = deckById.get(q.deck);
    const csv = deck !== undefined && handoutSourceOf(deck) === 'csv';
    const slideKey = `${q.deck}:${q.slide}`;
    if (slideKeys.has(slideKey)) push(FILES.bank, `${path}.slide`, csv ? `同一列出現兩次：${slideKey}` : `同一張投影片出現兩次：${slideKey}`);
    slideKeys.add(slideKey);
    if (!deck) push(FILES.bank, `${path}.deck`, `講義 ${q.deck} 不在 decks.json 裡`);
    if (csv) {
      if (!q.key) push(FILES.bank, `${path}.key`, `CSV 講義 ${q.deck} 的題要有 key`);
      else {
        const idKey = `${q.deck}:${q.key}`;
        if (ids[idKey] !== q.id) push(FILES.bank, `${path}.id`, `ids.json 的 ${idKey} 是 ${ids[idKey] ?? '（沒有）'}，題目卻是 ${q.id}`);
      }
      if (!deck.sections.some((s) => s.id === q.section)) push(FILES.bank, `${path}.section`, `段 ${q.section} 不在講義 ${q.deck} 裡`);
    } else {
      if (q.key !== undefined) push(FILES.bank, `${path}.key`, `pptx 講義的題沒有 key`);
      if (ids[slideKey] !== q.id) push(FILES.bank, `${path}.id`, `ids.json 的 ${slideKey} 是 ${ids[slideKey] ?? '（沒有）'}，題目卻是 ${q.id}`);
      if (q.scenario === '') push(FILES.bank, `${path}.scenario`, '講義的練習題一定有情境');
      const section = sectionOf(q.deck, q.slide);
      if (deck && !section) push(FILES.bank, `${path}.slide`, `第 ${q.slide} 張不在 ${q.deck} 任何一段的範圍內`);
      else if (section && section.id !== q.section) push(FILES.bank, `${path}.section`, `第 ${q.slide} 張依範圍屬於 ${section.id}，題目寫 ${q.section}`);
      // defaultReason：pptx 講義裡不在 keep、也沒有個別排除的題一律是 defaultReason（抽題時自動偵測到答案衝突的題仍是 conflicting_answer）
      if (deck && decks.defaultReason !== undefined && !keepSet.has(slideKey) && !manualExclusion.has(slideKey)) {
        const reason = q.exclusion?.reason;
        if (reason !== decks.defaultReason && reason !== 'conflicting_answer')
          push(
            FILES.bank,
            `${path}.exclusion`,
            `第 ${q.slide} 張不在 ${q.deck} 的 keep 裡，也沒有個別排除，原因應該是 ${decks.defaultReason}（現在是 ${reason ?? '沒有'}）`,
          );
      }
    }
    q.options.forEach((o, oi) => {
      if (o.letter !== HANDOUT_LETTERS[oi]) push(FILES.bank, `${path}.options.${oi}.letter`, `第 ${oi + 1} 個選項的字母應該是 ${HANDOUT_LETTERS[oi]}`);
    });
    if (new Set(q.answer).size !== q.answer.length) push(FILES.bank, `${path}.answer`, '正解的字母重複');
    if (q.answerRev > q.rev) push(FILES.bank, `${path}.answerRev`, 'answerRev 不能大於 rev');
    if (q.exclusion) noteCheck(FILES.bank, `${path}.exclusion`, q.exclusion);
    const rule = q.exclusion ? HANDOUT_EXCLUSION_RULES[q.exclusion.reason] : undefined;
    if (q.status === 'excluded' && (!rule || rule.included)) push(FILES.bank, `${path}.exclusion`, `不收的題要有不收的原因（${EXCLUDING_REASONS.join('、')}）`);
    if (q.status === 'included' && rule && !rule.included) push(FILES.bank, `${path}.status`, `原因是 ${q.exclusion!.reason} 的題不能收錄`);
    if (q.exclusion?.reason === 'conflicting_answer' && q.exclusion.related.length === 0)
      push(FILES.bank, `${path}.exclusion.related`, '答案不同的題要指向另一題');
  });
  bank.questions.forEach((q, qi) => {
    for (const r of q.exclusion?.related ?? []) {
      const other = byId.get(r);
      if (!other) push(FILES.bank, `questions.${qi}.exclusion.related`, `相關題 ${r} 不存在`);
      else if (other.id === q.id) push(FILES.bank, `questions.${qi}.exclusion.related`, '相關題不能是自己');
    }
  });
  decks.exclusions.forEach((ex, i) => {
    noteCheck(FILES.decks, `exclusions.${i}`, ex);
    if (!deckById.has(ex.deck)) push(FILES.decks, `exclusions.${i}.deck`, `講義 ${ex.deck} 不在 decks 裡`);
    else if (isCsvDeck(ex.deck)) push(FILES.decks, `exclusions.${i}.deck`, `CSV 講義 ${ex.deck} 不支援 exclusions（列號會變；請老師直接改 CSV）`);
    else if (!slideKeys.has(`${ex.deck}:${ex.slide}`))
      push(FILES.decks, `exclusions.${i}.slide`, `${ex.deck} 第 ${ex.slide} 張不是題目（questions.json 裡沒有）`);
    for (const r of ex.related ?? [])
      if (isCsvDeck(r.deck)) push(FILES.decks, `exclusions.${i}.related`, `相關題不能指到 CSV 講義 ${r.deck}`);
      else if (!slideKeys.has(`${r.deck}:${r.slide}`)) push(FILES.decks, `exclusions.${i}.related`, `${r.deck} 第 ${r.slide} 張不是題目`);
  });
  decks.decks.forEach((d, di) => {
    if (!d.keep || handoutSourceOf(d) === 'csv') return;
    d.keep.forEach((n, ki) => {
      const key = `${d.id}:${n}`;
      if (!slideKeys.has(key)) push(FILES.decks, `decks.${di}.keep.${ki}`, `${d.id} 第 ${n} 張不是題目（questions.json 裡沒有）`);
      const ex = manualExclusion.get(key);
      if (ex && ex.reason !== 'check')
        push(FILES.decks, `decks.${di}.keep.${ki}`, `${d.id} 第 ${n} 張同時在 keep 與 exclusions，原因只能是 check（現在是 ${ex.reason}）`);
    });
  });
  return issues;
}

/**
 * 跨題庫的檢查（2026-11-29）：題庫 ID 合規則且不重複、hq_ ID 在所有題庫的 ids.json 裡只能出現一次（網址與練習紀錄用 ID 找題，不能撞）。
 * 每個題庫自己的三個檔案先過 validateHandout。
 */
export function validateHandoutBanks(banks: readonly { id: string; ids: Record<string, string> }[]): ContentIssue[] {
  const issues: ContentIssue[] = [];
  const push = (file: string, path: string, message: string) => issues.push({ file, path, message, rule: 'handout.banks' });
  const seenBank = new Set<string>();
  const owner = new Map<string, { bankId: string; key: string }>();
  banks.forEach((b, bi) => {
    const problem = bankIdProblem(b.id);
    if (problem) push(HANDOUT_BANKS_FILE, `banks.${bi}`, problem);
    if (seenBank.has(b.id)) push(HANDOUT_BANKS_FILE, `banks.${bi}`, `題庫 ID 重複：${b.id}`);
    seenBank.add(b.id);
    for (const [key, id] of Object.entries(b.ids)) {
      const prev = owner.get(id);
      if (prev && prev.bankId !== b.id)
        push(handoutFiles(b.id).ids, key, `ID ${id} 已經在題庫 ${prev.bankId} 的 ${prev.key} 用過，兩個題庫不能共用同一個 hq_ ID`);
      else if (!prev) owner.set(id, { bankId: b.id, key });
    }
  });
  return issues;
}

/**
 * 講義對照檔 content/handout/<bankId>/formula-links.json（08 的講義題庫一節，2026-11-07）：每一條會計公式在講義裡的出處（講義與投影片）和相關的講義題，
 * 分成三種關係：formula 考這條公式的組成或關係、numeric 情境裡有數字可以拿公式驗算、concept 只考相關概念。
 * 題目用 deck 與 slide 寫（和 decks.json、ids.json 同一套），建置時經 ids.json 換成 hq_ ID。這是講義題庫那一側的檔案，所以可以有投影片號；
 * 原創的 content/formulas/ 不得記錄任何教材頁碼（08 第 1.4 節）。
 */
export const FORMULA_LINK_RELATIONS = ['formula', 'numeric', 'concept'] as const;
export type FormulaLinkRelation = (typeof FORMULA_LINK_RELATIONS)[number];
const FormulaSource = z.object({ deck: z.string().regex(DECK_ID_RE), slides: z.array(slide).min(1) }).strict();
export const FormulaLink = z
  .object({
    formula: idSchema('formula'),
    sources: z.array(FormulaSource).min(1),
    questions: z.object({ formula: z.array(SlideRef), numeric: z.array(SlideRef), concept: z.array(SlideRef) }).strict(),
  })
  .strict();
export type FormulaLink = z.infer<typeof FormulaLink>;
export const FormulaLinks = z.object({ $comment: z.string().optional(), links: z.array(FormulaLink) }).strict();
export type FormulaLinks = z.infer<typeof FormulaLinks>;

/** 一條公式解析後的對照：出處依講義排序去重，題目換成 hq_ ID（只收錄的題） */
export interface ResolvedFormulaLink {
  formula: string;
  sources: { deck: string; slides: number[] }[];
  questions: Record<FormulaLinkRelation, string[]>;
}

/**
 * 對照檔的形狀與交叉檢查：公式存在且只出現一次、講義存在、題目的投影片在 ids.json 與 questions.json 都有而且是收錄的題（指到不收的題報錯，不悄悄略過）、
 * 同一題不在兩種關係裡、出處的投影片不重複。decks、ids、bank 要先通過 validateHandout。bankId 決定 issue 的 file 路徑。
 */
export function validateFormulaLinks(
  linksData: unknown,
  decks: HandoutDecks,
  ids: HandoutIds,
  bank: HandoutBank,
  formulaIds: ReadonlySet<string>,
  bankId: string,
): ContentIssue[] {
  const issues: ContentIssue[] = [];
  const file = handoutFiles(bankId).links;
  const links = parseOrIssues(FormulaLinks, linksData, file, issues);
  if (!links) return issues;
  const push = (path: string, message: string) => issues.push({ file, path, message, rule: 'handout.formulaLinks' });
  const deckIds = new Set(decks.decks.map((d) => d.id));
  const csvDecks = new Set(decks.decks.filter((d) => handoutSourceOf(d) === 'csv').map((d) => d.id));
  const byId = new Map(bank.questions.map((q) => [q.id, q]));
  const seenFormula = new Set<string>();
  links.links.forEach((link, li) => {
    const path = `links.${li}`;
    if (!formulaIds.has(link.formula)) push(`${path}.formula`, `公式 ${link.formula} 不存在`);
    if (seenFormula.has(link.formula)) push(`${path}.formula`, `公式 ${link.formula} 出現兩次`);
    seenFormula.add(link.formula);
    link.sources.forEach((s, si) => {
      if (!deckIds.has(s.deck)) push(`${path}.sources.${si}.deck`, `講義 ${s.deck} 不在 decks.json 裡`);
      else if (csvDecks.has(s.deck)) push(`${path}.sources.${si}.deck`, `CSV 講義 ${s.deck} 沒有投影片，不能當出處`);
      if (new Set(s.slides).size !== s.slides.length) push(`${path}.sources.${si}.slides`, '出處的投影片重複');
    });
    const seenQuestion = new Map<string, FormulaLinkRelation>();
    for (const relation of FORMULA_LINK_RELATIONS) {
      link.questions[relation].forEach((r, qi) => {
        const qPath = `${path}.questions.${relation}.${qi}`;
        const key = `${r.deck}:${r.slide}`;
        if (!deckIds.has(r.deck)) {
          push(qPath, `講義 ${r.deck} 不在 decks.json 裡`);
          return;
        }
        if (csvDecks.has(r.deck)) {
          push(qPath, `CSV 講義 ${r.deck} 的題不能列為相關題（列號會變）`);
          return;
        }
        const id = ids[key];
        const q = id === undefined ? undefined : byId.get(id);
        if (!q) {
          push(qPath, `${r.deck} 第 ${r.slide} 張不是題目（ids.json 或 questions.json 裡沒有）`);
          return;
        }
        if (q.status !== 'included') push(qPath, `${r.deck} 第 ${r.slide} 張是不收錄的題（${q.exclusion?.reason ?? 'excluded'}），不能列為相關題`);
        const prev = seenQuestion.get(key);
        if (prev !== undefined) push(qPath, `${r.deck} 第 ${r.slide} 張已經列在 ${prev}，同一題只能有一種關係`);
        seenQuestion.set(key, relation);
      });
    }
  });
  return issues;
}

/** 對照檔換成 hq_ ID：出處依講義 order 排、投影片升冪去重；題目依講義順序再投影片，只留收錄的題（驗證過就不會有別的） */
export function resolveFormulaLinks(links: FormulaLinks, decks: HandoutDecks, ids: HandoutIds, bank: HandoutBank): ResolvedFormulaLink[] {
  const orderOf = new Map(decks.decks.map((d) => [d.id, d.order]));
  const included = new Set(bank.questions.filter((q) => q.status === 'included').map((q) => q.id));
  const sortRefs = (refs: readonly { deck: string; slide: number }[]) =>
    [...refs].sort((a, b) => (orderOf.get(a.deck) ?? 0) - (orderOf.get(b.deck) ?? 0) || a.slide - b.slide);
  return links.links.map((link) => {
    const byDeck = new Map<string, Set<number>>();
    for (const s of link.sources) {
      if (!byDeck.has(s.deck)) byDeck.set(s.deck, new Set());
      for (const n of s.slides) byDeck.get(s.deck)!.add(n);
    }
    const sources = [...byDeck.entries()]
      .sort((a, b) => (orderOf.get(a[0]) ?? 0) - (orderOf.get(b[0]) ?? 0))
      .map(([deck, set]) => ({ deck, slides: [...set].sort((a, b) => a - b) }));
    const questions = Object.fromEntries(
      FORMULA_LINK_RELATIONS.map((relation) => [
        relation,
        sortRefs(link.questions[relation])
          .map((r) => ids[`${r.deck}:${r.slide}`])
          .filter((id): id is string => id !== undefined && included.has(id)),
      ]),
    ) as Record<FormulaLinkRelation, string[]>;
    return { formula: link.formula, sources, questions };
  });
}

/** 收錄的題（苦練區用）與需要老師看的題（審核頁用，依 HANDOUT_EXCLUSION_RULES 的 review）；順序依講義 order 再投影片 */
export function splitHandout(decks: HandoutDecks, bank: HandoutBank): { included: HandoutQuestion[]; review: HandoutQuestion[] } {
  const orderOf = new Map(decks.decks.map((d) => [d.id, d.order]));
  const sorted = [...bank.questions].sort((a, b) => (orderOf.get(a.deck) ?? 0) - (orderOf.get(b.deck) ?? 0) || a.slide - b.slide);
  return {
    included: sorted.filter((q) => q.status === 'included'),
    review: sorted.filter((q) => q.exclusion !== undefined && HANDOUT_EXCLUSION_RULES[q.exclusion.reason].review),
  };
}
