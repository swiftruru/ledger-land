// 講義題庫的 schema 與交叉檢查（src/handout.ts）：三個檔案一致時沒有 issue；段落重疊、題目不在範圍、ID 對照不一致、不收的題沒原因、答案不同的題沒指向另一題都要抓到。
// 多題庫（2026-11-29）：題庫 ID 規則與保留字、六種原因與 note 規則、keep 與 defaultReason、跨題庫的 ID 不重複、issue 的 file 路徑帶題庫 ID。題目文字是自己編的。
import { describe, expect, it } from 'vitest';
import {
  HANDOUT_EXCLUSION_REASONS,
  HANDOUT_EXCLUSION_RULES,
  HandoutBankId,
  HandoutBanks,
  RESERVED_BANK_IDS,
  bankIdProblem,
  handoutFiles,
  isReservedBankId,
  roleOfQuestion,
  splitHandout,
  validateHandout,
  validateHandoutBanks,
} from '../src/index.ts';

const decks = {
  title: '題庫',
  decks: [
    {
      id: 'd1',
      order: 1,
      code: '0-1',
      title: '第一份',
      file: 'one.pptx',
      sections: [
        { id: 'd1s1', title: '段一', slides: [2, 5] },
        { id: 'd1s2', title: '段二', slides: [6, 9] },
      ],
    },
  ],
  exclusions: [{ deck: 'd1', slide: 7, reason: 'check', note: '請老師看一眼。' }],
};
const ids = { 'd1:3': 'hq_aaaaaaa1', 'd1:7': 'hq_aaaaaaa2', 'd1:8': 'hq_aaaaaaa3' };
const base = {
  rev: 1,
  revKind: 'text',
  answerRev: 1,
  deck: 'd1',
  topic: '主題',
  scenario: '情境。',
  question: '問題？',
  options: [
    { letter: 'A', text: '甲' },
    { letter: 'B', text: '乙' },
    { letter: 'C', text: '丙' },
  ],
  explanation: '解析。',
};
const bank = {
  id: 'midterm',
  rev: 1,
  title: '題庫',
  questions: [
    { ...base, id: 'hq_aaaaaaa1', section: 'd1s1', slide: 3, answer: ['A'], status: 'included' },
    {
      ...base,
      id: 'hq_aaaaaaa2',
      section: 'd1s2',
      slide: 7,
      answer: ['B', 'C'],
      status: 'included',
      exclusion: { reason: 'check', note: '請老師看一眼。', related: [] },
    },
    {
      ...base,
      id: 'hq_aaaaaaa3',
      section: 'd1s2',
      slide: 8,
      answer: ['B'],
      status: 'excluded',
      exclusion: { reason: 'explanation_issue', note: '解析有錯字。', related: [] },
    },
  ],
};
const messages = (issues: { message: string }[]) => issues.map((i) => i.message);

describe('validateHandout', () => {
  it('一致的三個檔案沒有 issue；splitHandout 分出收錄與審核', () => {
    expect(validateHandout(decks, ids, bank, 'midterm')).toEqual([]);
    const { included, review } = splitHandout(decks as never, bank as never);
    expect(included.map((q) => q.id)).toEqual(['hq_aaaaaaa1', 'hq_aaaaaaa2']);
    expect(review.map((q) => q.id)).toEqual(['hq_aaaaaaa2', 'hq_aaaaaaa3']);
  });

  it('形狀錯誤：少欄位、字母不對、ID 格式', () => {
    const bad = { ...bank, questions: [{ ...bank.questions[0], id: 'q_aaaaaaa1', options: bank.questions[0]!.options.slice(0, 2) }] };
    const issues = validateHandout(decks, ids, bad, 'midterm');
    expect(issues.length).toBeGreaterThan(0);
    expect(issues.every((i) => i.file === 'content/handout/midterm/questions.json')).toBe(true);
  });

  it('交叉檢查：段落重疊、不在範圍、ID 對照不一致、不收沒原因、答案不同沒相關題、exclusions 指到不是題目的投影片', () => {
    const overlapping = { ...decks, decks: [{ ...decks.decks[0], sections: [decks.decks[0]!.sections[0], { id: 'd1s2', title: '段二', slides: [5, 9] }] }] };
    expect(messages(validateHandout(overlapping, ids, bank, 'midterm'))).toContainEqual(expect.stringContaining('重疊'));
    const outside = { ...bank, questions: [{ ...bank.questions[0], slide: 1 }, ...bank.questions.slice(1)] };
    expect(messages(validateHandout(decks, { ...ids, 'd1:1': 'hq_aaaaaaa1' }, outside, 'midterm'))).toContainEqual(expect.stringContaining('不在 d1 任何一段'));
    expect(messages(validateHandout(decks, { ...ids, 'd1:3': 'hq_zzzzzzz9' }, bank, 'midterm'))).toContainEqual(expect.stringContaining('ids.json 的 d1:3'));
    const noReason = { ...bank, questions: [{ ...bank.questions[2], exclusion: undefined }] };
    expect(messages(validateHandout(decks, ids, { ...noReason, questions: [...bank.questions.slice(0, 2), noReason.questions[0]] }, 'midterm'))).toContainEqual(
      expect.stringContaining('不收的題要有'),
    );
    const conflict = { ...bank.questions[2], exclusion: { reason: 'conflicting_answer', note: 'x', related: [] } };
    expect(messages(validateHandout(decks, ids, { ...bank, questions: [...bank.questions.slice(0, 2), conflict] }, 'midterm'))).toContainEqual(
      expect.stringContaining('指向另一題'),
    );
    const badEx = { ...decks, exclusions: [{ deck: 'd1', slide: 4, reason: 'check', note: 'x' }] };
    expect(messages(validateHandout(badEx, ids, bank, 'midterm'))).toContainEqual(expect.stringContaining('不是題目'));
    const includedButIssue = { ...bank.questions[2], status: 'included' };
    expect(messages(validateHandout(decks, ids, { ...bank, questions: [...bank.questions.slice(0, 2), includedButIssue] }, 'midterm'))).toContainEqual(
      expect.stringContaining('不能收錄'),
    );
  });
});

describe('CSV 講義（2026-11-08）', () => {
  const csvDeck = {
    id: 'd4',
    order: 4,
    code: 'c',
    title: '老師的 CSV',
    file: 'teacher.csv',
    source: 'csv',
    sections: [
      { id: 'd4s1', title: '財務結構' },
      { id: 'd4s2', title: '償債能力' },
    ],
  };
  const both = { ...decks, decks: [...decks.decks, csvDeck] };
  const csvIds = { ...ids, 'd4:kaaaaaaaaaaaa': 'hq_aaaaaaa4', 'd4:kbbbbbbbbbbbb': 'hq_aaaaaaa5' };
  const five = ['A', 'B', 'C', 'D', 'E'].map((letter) => ({ letter, text: `選項 ${letter}` }));
  const csvQ = {
    ...base,
    id: 'hq_aaaaaaa4',
    deck: 'd4',
    section: 'd4s1',
    slide: 3,
    key: 'kaaaaaaaaaaaa',
    scenario: '',
    options: five,
    answer: ['E'],
    status: 'included',
  };
  const tf = {
    ...base,
    id: 'hq_aaaaaaa5',
    deck: 'd4',
    section: 'd4s2',
    slide: 4,
    key: 'kbbbbbbbbbbbb',
    options: [
      { letter: 'A', text: '是' },
      { letter: 'B', text: '否' },
    ],
    answer: ['B'],
    status: 'included',
  };
  const csvBank = { ...bank, questions: [...bank.questions, csvQ, tf] };

  it('五個選項、兩個選項、空情境、雜湊鍵都通過；splitHandout 依講義順序再列號', () => {
    expect(validateHandout(both, csvIds, csvBank, 'midterm')).toEqual([]);
    const { included } = splitHandout(both as never, csvBank as never);
    expect(included.map((q) => q.id)).toEqual(['hq_aaaaaaa1', 'hq_aaaaaaa2', 'hq_aaaaaaa4', 'hq_aaaaaaa5']);
  });

  it('CSV 講義的段不能有投影片範圍、title 不能重複；pptx 講義的段一定要有範圍；檔名要對上來源', () => {
    const withSlides = { ...both, decks: [decks.decks[0], { ...csvDeck, sections: [{ id: 'd4s1', title: '財務結構', slides: [1, 2] }, csvDeck.sections[1]] }] };
    expect(messages(validateHandout(withSlides, csvIds, csvBank, 'midterm'))).toContainEqual(expect.stringContaining('沒有投影片範圍'));
    const dupTitle = { ...both, decks: [decks.decks[0], { ...csvDeck, sections: [csvDeck.sections[0], { id: 'd4s2', title: '財務結構' }] }] };
    expect(messages(validateHandout(dupTitle, csvIds, csvBank, 'midterm'))).toContainEqual(expect.stringContaining('重複'));
    const pptxNoSlides = { ...decks, decks: [{ ...decks.decks[0], sections: [{ id: 'd1s1', title: '段一' }] }] };
    expect(messages(validateHandout(pptxNoSlides, ids, bank, 'midterm'))).toContainEqual(expect.stringContaining('要有投影片範圍'));
    const wrongFile = { ...both, decks: [decks.decks[0], { ...csvDeck, file: 'teacher.pptx' }] };
    expect(messages(validateHandout(wrongFile, csvIds, csvBank, 'midterm'))).toContainEqual(expect.stringContaining('.csv 結尾'));
  });

  it('CSV 的題要有 key 且對得上 ids.json；段要存在；pptx 的題不能有 key、情境不能空；ids 的鍵形式要對來源', () => {
    const noKey = { ...csvBank, questions: [...bank.questions, { ...csvQ, key: undefined }, tf] };
    expect(messages(validateHandout(both, csvIds, noKey, 'midterm'))).toContainEqual(expect.stringContaining('要有 key'));
    expect(messages(validateHandout(both, { ...csvIds, 'd4:kaaaaaaaaaaaa': 'hq_zzzzzzz9' }, csvBank, 'midterm'))).toContainEqual(
      expect.stringContaining('ids.json 的 d4:kaaaaaaaaaaaa'),
    );
    const badSection = { ...csvBank, questions: [...bank.questions, { ...csvQ, section: 'd4s9' }, tf] };
    expect(messages(validateHandout(both, csvIds, badSection, 'midterm'))).toContainEqual(expect.stringContaining('段 d4s9 不在'));
    const pptxWithKey = { ...bank, questions: [{ ...bank.questions[0], key: 'kaaaaaaaaaaaa' }, ...bank.questions.slice(1)] };
    expect(messages(validateHandout(decks, ids, pptxWithKey, 'midterm'))).toContainEqual(expect.stringContaining('沒有 key'));
    const emptyScenario = { ...bank, questions: [{ ...bank.questions[0], scenario: '' }, ...bank.questions.slice(1)] };
    expect(messages(validateHandout(decks, ids, emptyScenario, 'midterm'))).toContainEqual(expect.stringContaining('一定有情境'));
    expect(messages(validateHandout(both, { ...csvIds, 'd4:9': 'hq_aaaaaaa6' }, csvBank, 'midterm'))).toContainEqual(expect.stringContaining('d4:k<雜湊>'));
    expect(messages(validateHandout(both, { ...csvIds, 'd1:kaaaaaaaaaaaa': 'hq_aaaaaaa7' }, csvBank, 'midterm'))).toContainEqual(
      expect.stringContaining('<投影片號>'),
    );
  });

  it('exclusions 不能指到 CSV 講義；選項超過五個或字母不對被擋', () => {
    const ex = { ...both, exclusions: [...decks.exclusions, { deck: 'd4', slide: 3, reason: 'check', note: 'x' }] };
    expect(messages(validateHandout(ex, csvIds, csvBank, 'midterm'))).toContainEqual(expect.stringContaining('不支援 exclusions'));
    const six = { ...csvBank, questions: [...bank.questions, { ...csvQ, options: [...five, { letter: 'F', text: '六' }] }, tf] };
    expect(validateHandout(both, csvIds, six, 'midterm').some((i) => i.path.includes('options'))).toBe(true);
    const wrongLetter = { ...csvBank, questions: [...bank.questions, { ...csvQ, options: [five[0], five[2]], answer: ['A'] }, tf] };
    expect(messages(validateHandout(both, csvIds, wrongLetter, 'midterm'))).toContainEqual(expect.stringContaining('應該是 B'));
  });
});

describe('多題庫（2026-11-29）', () => {
  it('題庫 ID 規則與保留字：小寫字母開頭、只含小寫字母與數字；/exam/ 底下的字與講義、段的 ID 形式不能用', () => {
    for (const id of ['midterm', 'final', 'quiz2']) {
      expect(bankIdProblem(id)).toBeNull();
      expect(HandoutBankId.safeParse(id).success).toBe(true);
    }
    for (const id of ['Final', '2026', 'mid-term', 'mid_term', '', 'final/']) expect(bankIdProblem(id)).toContain('小寫字母開頭');
    for (const id of [...RESERVED_BANK_IDS, 'd1', 'd12', 'd2s3', 'd10s11']) {
      expect(isReservedBankId(id)).toBe(true);
      expect(bankIdProblem(id)).toContain('保留字');
      expect(HandoutBankId.safeParse(id).success).toBe(false);
    }
    for (const id of ['d0', 'd01', 'd1s0', 'dd1', 'd1s', 'all2']) expect(isReservedBankId(id)).toBe(false);
    expect(HandoutBanks.safeParse({ banks: ['midterm', 'final'] }).success).toBe(true);
    expect(HandoutBanks.safeParse({ banks: [] }).success).toBe(false);
    expect(HandoutBanks.safeParse({ banks: ['mock'] }).success).toBe(false);
    expect(HandoutBanks.safeParse({ banks: ['midterm'], extra: 1 }).success).toBe(false);
  });

  it('issue 的 file 路徑帶題庫 ID；questions.json 的 id 要等於資料夾', () => {
    expect(handoutFiles('final')).toEqual({
      decks: 'content/handout/final/decks.json',
      ids: 'content/handout/final/ids.json',
      bank: 'content/handout/final/questions.json',
      links: 'content/handout/final/formula-links.json',
    });
    const finalBank = { ...bank, id: 'final' };
    expect(validateHandout(decks, ids, finalBank, 'final')).toEqual([]);
    const issues = validateHandout(decks, ids, bank, 'final');
    expect(issues).toEqual([expect.objectContaining({ file: 'content/handout/final/questions.json', path: 'id', message: expect.stringContaining('final') })]);
    const badDecks = validateHandout({ ...decks, title: '' }, ids, finalBank, 'final');
    expect(badDecks[0]!.file).toBe('content/handout/final/decks.json');
    const badIds = validateHandout(decks, { ...ids, 'x:1': 'hq_aaaaaaa9' }, finalBank, 'final');
    expect(badIds[0]!.file).toBe('content/handout/final/ids.json');
  });

  it('七種原因的規則表齊全', () => {
    expect(HANDOUT_EXCLUSION_REASONS).toEqual(['conflicting_answer', 'explanation_issue', 'check', 'disputed', 'ratio', 'other_type', 'teacher_declined']);
    expect(Object.keys(HANDOUT_EXCLUSION_RULES).sort()).toEqual([...HANDOUT_EXCLUSION_REASONS].sort());
    expect(HANDOUT_EXCLUSION_RULES).toEqual({
      conflicting_answer: { included: false, review: true, noteRequired: true },
      explanation_issue: { included: false, review: true, noteRequired: true },
      check: { included: true, review: true, noteRequired: true },
      disputed: { included: false, review: true, noteRequired: true },
      ratio: { included: false, review: true, noteRequired: false },
      other_type: { included: false, review: true, noteRequired: false },
      teacher_declined: { included: false, review: false, noteRequired: true },
    });
  });

  const q3 = bank.questions[2]!;
  const withReason = (reason: string, note: string | undefined, status: 'included' | 'excluded') => ({
    ...bank,
    questions: [...bank.questions.slice(0, 2), { ...q3, status, exclusion: { reason, ...(note ? { note } : {}), related: [] } }],
  });
  // conflicting_answer 另外要 related，單獨測
  const plainReasons = HANDOUT_EXCLUSION_REASONS.filter((r) => r !== 'conflicting_answer').map((r) => [r, HANDOUT_EXCLUSION_RULES[r]] as const);
  it.each(plainReasons)('原因 %s 依規則表決定收不收、問老師頁列不列', (reason, rule) => {
    const status = rule.included ? 'included' : 'excluded';
    expect(validateHandout(decks, ids, withReason(reason, '說明。', status), 'midterm')).toEqual([]);
    const flipped = messages(validateHandout(decks, ids, withReason(reason, '說明。', rule.included ? 'excluded' : 'included'), 'midterm'));
    const expected = rule.included ? '不收的題要有' : '不能收錄';
    expect(flipped.filter((m) => m.includes(expected))).toHaveLength(1);
    const { review } = splitHandout(decks as never, withReason(reason, '說明。', status) as never);
    expect(review.some((q) => q.id === q3.id)).toBe(rule.review);
  });
  it.each(plainReasons.filter(([, rule]) => rule.noteRequired))('原因 %s 的 note 必填（題目與 decks.json 的 exclusions 都是）', (reason, rule) => {
    const status = rule.included ? 'included' : 'excluded';
    const noNote = validateHandout(decks, ids, withReason(reason, undefined, status), 'midterm');
    expect(noNote).toEqual([expect.objectContaining({ path: 'questions.2.exclusion.note', message: expect.stringContaining('要有 note') })]);
    const entry = { ...decks, exclusions: [{ deck: 'd1', slide: 8, reason }] };
    expect(validateHandout(entry, ids, withReason(reason, undefined, status), 'midterm').map((i) => i.path)).toContain('exclusions.0.note');
  });
  it.each(plainReasons.filter(([, rule]) => !rule.noteRequired))('原因 %s 的 note 可以省略', (reason, rule) => {
    const status = rule.included ? 'included' : 'excluded';
    expect(validateHandout(decks, ids, withReason(reason, undefined, status), 'midterm')).toEqual([]);
    const entry = { ...decks, exclusions: [{ deck: 'd1', slide: 8, reason }] };
    expect(validateHandout(entry, ids, withReason(reason, undefined, status), 'midterm')).toEqual([]);
  });
  it('conflicting_answer 還要指向另一題；不認識的原因被擋', () => {
    const conflict = validateHandout(decks, ids, withReason('conflicting_answer', '說明。', 'excluded'), 'midterm');
    expect(messages(conflict)).toEqual([expect.stringContaining('指向另一題')]);
    expect(messages(validateHandout(decks, ids, withReason('nonsense', '說明。', 'excluded'), 'midterm')).length).toBeGreaterThan(0);
  });

  it('keep：不重複、要是題目投影片、CSV 講義不能有、和 exclusions 重疊時原因只能是 check', () => {
    const withKeep = (keep: number[]) => ({ ...decks, decks: [{ ...decks.decks[0]!, keep }] });
    expect(validateHandout(withKeep([3, 7]), ids, bank, 'midterm')).toEqual([]);
    expect(messages(validateHandout(withKeep([3, 3]), ids, bank, 'midterm'))).toContainEqual(expect.stringContaining('重複的投影片'));
    expect(messages(validateHandout(withKeep([4]), ids, bank, 'midterm'))).toContainEqual(expect.stringContaining('d1 第 4 張不是題目'));
    expect(validateHandout(withKeep([7]), ids, bank, 'midterm')).toEqual([]);
    const keep8 = { ...withKeep([8]), exclusions: [...decks.exclusions, { deck: 'd1', slide: 8, reason: 'explanation_issue', note: '解析有錯字。' }] };
    expect(messages(validateHandout(keep8, ids, bank, 'midterm'))).toContainEqual(expect.stringContaining('原因只能是 check'));
    const csvDeck = { id: 'd4', order: 4, code: 'c', title: 'CSV', file: 't.csv', source: 'csv', sections: [{ id: 'd4s1', title: '段' }], keep: [1] };
    expect(messages(validateHandout({ ...decks, decks: [...decks.decks, csvDeck] }, ids, bank, 'midterm'))).toContainEqual(
      expect.stringContaining('不支援 keep'),
    );
    expect(validateHandout(withKeep([]), ids, bank, 'midterm')).toEqual([]);
  });

  it('groups（2026-11-29）：ID 寫成 g1 且不重複、講義要存在、每份講義恰好屬於一類；題庫 ID 不能長得像分類', () => {
    const withGroups = (groups: unknown) => ({ ...decks, groups }) as typeof decks;
    const all = decks.decks.map((d) => d.id);
    expect(validateHandout(withGroups([{ id: 'g1', title: { 'zh-TW': '全部', en: '全部' }, decks: all }]), ids, bank, 'midterm')).toEqual([]);
    expect(messages(validateHandout(withGroups([{ id: 'x1', title: '壞', decks: all }]), ids, bank, 'midterm'))).toContainEqual(expect.stringContaining('g1'));
    expect(
      messages(
        validateHandout(
          withGroups([
            { id: 'g1', title: { 'zh-TW': '一', en: '一' }, decks: all },
            { id: 'g1', title: { 'zh-TW': '二', en: '二' }, decks: [all[0]] },
          ]),
          ids,
          bank,
          'midterm',
        ),
      ),
    ).toContainEqual(expect.stringContaining('分類 ID 重複'));
    expect(
      messages(validateHandout(withGroups([{ id: 'g1', title: { 'zh-TW': '全部', en: '全部' }, decks: [...all, 'd99'] }]), ids, bank, 'midterm')),
    ).toContainEqual(expect.stringContaining('不存在的講義 d99'));
    expect(
      messages(
        validateHandout(
          withGroups([
            { id: 'g1', title: { 'zh-TW': '一', en: '一' }, decks: all },
            { id: 'g2', title: { 'zh-TW': '二', en: '二' }, decks: [all[0]] },
          ]),
          ids,
          bank,
          'midterm',
        ),
      ),
    ).toContainEqual(expect.stringContaining('同時在分類 g1 與 g2'));
    // 兩份講義只分了一份：另一份沒有分類
    const twoDecks = {
      ...decks,
      decks: [...decks.decks, { ...decks.decks[0]!, id: 'd2', order: 2, sections: [{ id: 'd2s1', title: '段', slides: [2, 5] as [number, number] }] }],
    };
    expect(
      messages(
        validateHandout({ ...twoDecks, groups: [{ id: 'g1', title: { 'zh-TW': '一', en: '一' }, decks: ['d1'] }] } as typeof decks, ids, bank, 'midterm'),
      ),
    ).toContainEqual(expect.stringContaining('d2 沒有分類'));
    // featured 的講義可以不歸分類（2026-12-01）
    const twoDecksFeatured = { ...twoDecks, decks: twoDecks.decks.map((d: { id: string }) => (d.id === 'd2' ? { ...d, featured: true as const } : d)) };
    expect(
      validateHandout(
        { ...twoDecksFeatured, groups: [{ id: 'g1', title: { 'zh-TW': '一', en: 'One' }, decks: ['d1'] }] } as unknown as typeof decks,
        ids,
        bank,
        'midterm',
      ),
    ).toEqual([]);
    expect(isReservedBankId('g1')).toBe(true);
    expect(isReservedBankId('gold')).toBe(false);
  });

  it('roles（2026-11-29）：關鍵字先看 topic 再看情境開頭、依角色順序先中的算；ID 不重複；收錄的題都要判得出角色；題庫 ID 不能長得像角色', () => {
    const roles = [
      { id: 'r1', title: { 'zh-TW': '股東', en: '股東' }, keywords: ['股東'] },
      { id: 'r2', title: { 'zh-TW': '銀行', en: '銀行' }, keywords: ['銀行', '債權人'] },
    ];
    // 情境開頭優先（「你是股東，…」），最早出現的關鍵字算：topic 寫「銀行對股東的看法」仍是股東
    expect(roleOfQuestion({ topic: '銀行對「股東」的看法', scenario: '你是股東，銀行來電' }, roles)).toBe('r1');
    expect(
      roleOfQuestion({ topic: '供應商對「授信條件」的決策', scenario: '' }, [
        ...roles,
        { id: 'r3', title: { 'zh-TW': '供應商', en: '供應商' }, keywords: ['供應商', '授信'] },
      ]),
    ).toBe('r3');
    expect(roleOfQuestion({ topic: '債權人的決策', scenario: '' }, roles)).toBe('r2');
    // 情境只看開頭 30 字：40 個字後面的「股東」不算，退回 topic
    expect(roleOfQuestion({ topic: '銀行該怎麼辦', scenario: '財務主管' + '，'.repeat(40) + '股東' }, roles)).toBe('r2');
    expect(roleOfQuestion({ topic: '現金水位該怎麼設', scenario: '財務主管' }, roles)).toBeNull();
    const withRoles = (r: unknown) => ({ ...decks, roles: r }) as typeof decks;
    const topics = bank.questions.filter((q) => q.status === 'included').map((q) => q.topic);
    const matchAll = [{ id: 'r1', title: { 'zh-TW': '全部', en: '全部' }, keywords: topics.map((t) => t.slice(0, 2)) }];
    expect(validateHandout(withRoles(matchAll), ids, bank, 'midterm')).toEqual([]);
    expect(
      messages(validateHandout(withRoles([{ id: 'r1', title: { 'zh-TW': '沒人', en: '沒人' }, keywords: ['不會出現的字'] }]), ids, bank, 'midterm')),
    ).toContainEqual(expect.stringContaining('沒有中任何關鍵字'));
    expect(
      messages(validateHandout(withRoles([...matchAll, { id: 'r1', title: { 'zh-TW': '重複', en: '重複' }, keywords: ['x'] }]), ids, bank, 'midterm')),
    ).toContainEqual(expect.stringContaining('角色 ID 重複'));
    expect(isReservedBankId('r1')).toBe(true);
    expect(isReservedBankId('rate')).toBe(false);
    // skipRoles（2026-11-30）：標了的講義不要求判得出角色；沒標的仍被擋
    const noMatch = [{ id: 'r1', title: { 'zh-TW': '沒人', en: '沒人' }, keywords: ['不會出現的字'] }];
    const skipped = { ...decks, roles: noMatch, decks: decks.decks.map((d) => ({ ...d, skipRoles: true as const })) } as typeof decks;
    expect(validateHandout(skipped, ids, bank, 'midterm')).toEqual([]);
    expect(messages(validateHandout(withRoles(noMatch), ids, bank, 'midterm'))).toContainEqual(expect.stringContaining('skipRoles'));
  });

  it('story（2026-11-30）：講義可以指到故事步；ID 形式不對被擋', () => {
    const withStory = (story: unknown) => ({ ...decks, decks: decks.decks.map((d) => ({ ...d, story })) }) as typeof decks;
    expect(validateHandout(withStory({ id: 'story_ywv2dy', step: 'st_9htcrg' }), ids, bank, 'midterm')).toEqual([]);
    expect(validateHandout(withStory({ id: 'ywv2dy', step: 'st_9htcrg' }), ids, bank, 'midterm')).not.toEqual([]);
    expect(validateHandout(withStory({ id: 'story_ywv2dy', step: '9htcrg' }), ids, bank, 'midterm')).not.toEqual([]);
    expect(validateHandout(withStory({ id: 'story_ywv2dy' }), ids, bank, 'midterm')).not.toEqual([]);
  });

  it('defaultReason：只能是不收的原因；pptx 講義不在 keep、沒個別排除的題一律套它（不需要 note），答案衝突的題例外', () => {
    const q1 = bank.questions[0]!;
    const q3 = bank.questions[2]!;
    expect(messages(validateHandout({ ...decks, defaultReason: 'check' }, ids, bank, 'midterm'))).toContainEqual(expect.stringContaining('不能是 check'));
    // 第 8 張個別排除（explanation_issue）、第 7 張在 keep 且 check
    const exclusions = [...decks.exclusions, { deck: 'd1', slide: 8, reason: 'explanation_issue', note: '解析有錯字。' }];
    const withDefault = { ...decks, exclusions, defaultReason: 'ratio', decks: [{ ...decks.decks[0]!, keep: [7] }] };
    // 第 3 張沒在 keep、沒個別排除，卻還是收錄
    expect(messages(validateHandout(withDefault, ids, bank, 'midterm'))).toEqual([expect.stringContaining('原因應該是 ratio（現在是 沒有）')]);
    const applied = { ...bank, questions: [{ ...q1, status: 'excluded', exclusion: { reason: 'ratio', related: [] } }, bank.questions[1], q3] };
    expect(validateHandout(withDefault, ids, applied, 'midterm')).toEqual([]);
    const { included, review } = splitHandout(withDefault as never, applied as never);
    expect(included.map((q) => q.id)).toEqual(['hq_aaaaaaa2']);
    expect(review.map((q) => q.id)).toEqual(['hq_aaaaaaa1', 'hq_aaaaaaa2', 'hq_aaaaaaa3']);
    // 套了別的原因（不是 defaultReason）也不行
    const wrongReason = { ...applied, questions: [{ ...q1, status: 'excluded', exclusion: { reason: 'other_type', related: [] } }, bank.questions[1], q3] };
    expect(messages(validateHandout(withDefault, ids, wrongReason, 'midterm'))).toEqual([expect.stringContaining('原因應該是 ratio（現在是 other_type）')]);
    // 答案衝突的題（抽題時自動偵測）仍是 conflicting_answer；第 8 張這裡沒有個別排除
    const conflictDecks = { ...withDefault, exclusions: decks.exclusions };
    const conflictPair = {
      ...applied,
      questions: [
        { ...q1, status: 'excluded', exclusion: { reason: 'conflicting_answer', note: '兩份講義答案不同。', related: ['hq_aaaaaaa3'] } },
        bank.questions[1],
        { ...q3, exclusion: { reason: 'conflicting_answer', note: '兩份講義答案不同。', related: ['hq_aaaaaaa1'] } },
      ],
    };
    expect(validateHandout(conflictDecks, ids, conflictPair, 'midterm')).toEqual([]);
    // 在 keep 裡的題照常收
    const keepAll = { ...withDefault, decks: [{ ...decks.decks[0]!, keep: [3, 7] }] };
    expect(validateHandout(keepAll, ids, bank, 'midterm')).toEqual([]);
  });

  it('validateHandoutBanks：題庫 ID 不重複且合規則；hq_ ID 跨題庫不能重複', () => {
    expect(
      validateHandoutBanks([
        { id: 'midterm', ids },
        { id: 'final', ids: { 'd1:3': 'hq_bbbbbbb1' } },
      ]),
    ).toEqual([]);
    const dupBank = validateHandoutBanks([
      { id: 'midterm', ids },
      { id: 'midterm', ids: {} },
    ]);
    expect(dupBank).toEqual([expect.objectContaining({ file: 'content/handout/banks.json', path: 'banks.1', message: expect.stringContaining('重複') })]);
    const dupId = validateHandoutBanks([
      { id: 'midterm', ids },
      { id: 'final', ids: { 'd1:9': 'hq_aaaaaaa1' } },
    ]);
    expect(dupId).toEqual([
      expect.objectContaining({ file: 'content/handout/final/ids.json', path: 'd1:9', rule: 'handout.banks', message: expect.stringContaining('midterm') }),
    ]);
    expect(messages(validateHandoutBanks([{ id: 'mock', ids: {} }]))).toContainEqual(expect.stringContaining('保留字'));
    expect(messages(validateHandoutBanks([{ id: 'Final', ids: {} }]))).toContainEqual(expect.stringContaining('小寫字母開頭'));
  });
});
