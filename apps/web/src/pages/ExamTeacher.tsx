// 想請教老師的題目（M4c，02 第 1.1 節）：/exam/teacher/，不列導覽、不進 sitemap、noindex，只給老師固定連結。
// 2026-11-30 起一頁一個題庫：/exam/teacher/ 是最新的題庫（manifest 順序的最後一個，不寫死 ID）、/exam/teacher/<題庫>/ 是指定的題庫（不是題庫就是錯誤狀態）；
// 頁尾放到其他題庫（或回最新題庫）的連結。那一區有自己的統計句、依原因的篩選與卡片。列出沒收進苦練區的題（兩份講義答案不同、解析想請教、答案有爭議、
// 財務指標類與非解讀類型依老師交代先不收）與照收但想請老師確認的題，每題一張卡：講義與頁次、主題、情境與問題、選項（正解打勾）、解答、解析原文（HandoutQuestionReadout）、
// 我的想法（沒寫就不畫）。財務指標類那一組預設收合（Disclosure），其他組照常展開。
// 資料只讀各題庫的 handout_<題庫>_review 那一檔（content.ts 的 loadHandoutReview），不載整份題庫。題目 ID 全站唯一，所以 #hq_… 的錨點不會撞。
import { Trans, useLingui } from '@lingui/react/macro';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { formatNumber, localePath } from '@ledgerland/i18n';
import { Badge, Button, Card, Disclosure, ErrorState, Segmented, TextLink, TopBar } from '@ledgerland/web-ui';
import { useBankTexts } from '../features/exam/bank-text.ts';
import { HandoutQuestionReadout } from '../features/exam/HandoutQuestionReadout.tsx';
import {
  loadHandoutBanks,
  loadHandoutReview,
  type HandoutManifestEntry,
  type HandoutReviewFile,
  type HandoutReviewQuestion,
  type HandoutReviewReason,
} from '../lib/content.ts';
import { usePageReady } from '../lib/page-ready.tsx';
import { useLocale } from '../lib/useLocale.ts';
import '../styles/exam.css';

type Filter = 'all' | HandoutReviewReason;
/** 篩選鈕的順序（某個原因在該題庫是 0 題就不列） */
const REASONS: readonly HandoutReviewReason[] = ['conflicting_answer', 'explanation_issue', 'check', 'disputed', 'ratio', 'other_type'];
interface BankReview {
  index: HandoutManifestEntry;
  review: HandoutReviewFile;
}
type State =
  | { kind: 'loading' }
  | { kind: 'error' }
  /** 網址指定的題庫不在 manifest 裡；latest 是最新的題庫（給回去的連結） */
  | { kind: 'none'; latest: HandoutManifestEntry }
  /** bank 是這一頁顯示的題庫；latest 是 manifest 順序的最後一個；others 是這一頁沒顯示的其他題庫 */
  | { kind: 'ok'; bank: BankReview; latest: HandoutManifestEntry; others: HandoutManifestEntry[] };

export default function ExamTeacher() {
  const { t } = useLingui();
  const locale = useLocale();
  const bankText = useBankTexts();
  /** 網址上的題庫 ID（/exam/teacher/<題庫>/）；沒有就是最新的題庫 */
  const { bank: bankParam } = useParams();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [filter, setFilter] = useState<Filter>('all');
  useEffect(() => {
    let alive = true;
    setState({ kind: 'loading' });
    setFilter('all');
    loadHandoutBanks()
      .then(async (list): Promise<State> => {
        const latest = list.at(-1);
        if (latest === undefined) return { kind: 'error' };
        const index = bankParam === undefined ? latest : list.find((b) => b.id === bankParam);
        if (index === undefined) return { kind: 'none', latest };
        const review = await loadHandoutReview(index.id);
        return { kind: 'ok', bank: { index, review }, latest, others: list.filter((b) => b.id !== index.id) };
      })
      .then(
        (next) => alive && setState(next),
        () => alive && setState({ kind: 'error' }),
      );
    return () => {
      alive = false;
    };
  }, [bankParam]);
  usePageReady(state.kind !== 'loading');

  // 這一頁是給老師看的：分類標籤用請教的語氣，只有依老師交代先不收的兩類寫明「先不收」（2026-11-06、2026-11-29）
  const reasonLabel: Record<HandoutReviewReason, string> = {
    conflicting_answer: t({ id: 'exam.teacher.reason.conflict', message: '兩份講義答案不同', comment: '審核頁的原因標籤' }),
    explanation_issue: t({
      id: 'exam.teacher.reason.explanation',
      message: '還沒收錄，想請教',
      comment: '給老師的頁面的分類標籤：我對解析有疑問、還沒放進苦練區的題；語氣是請教，不是指正',
    }),
    check: t({ id: 'exam.teacher.reason.check', message: '已收錄，想請教', comment: '給老師的頁面的分類標籤：已經放進苦練區，但想請老師看看的題' }),
    disputed: t({ id: 'exam.teacher.reason.disputed', message: '答案有爭議，想請教', comment: '給老師的頁面的分類標籤：答案有爭議、還沒放進苦練區的題' }),
    ratio: t({ id: 'exam.teacher.reason.ratio', message: '財務指標類，依老師交代先不收', comment: '給老師的頁面的分類標籤：財務指標類的題，老師交代先不收' }),
    other_type: t({ id: 'exam.teacher.reason.otherType', message: '非解讀類型，先不收', comment: '給老師的頁面的分類標籤：不是解讀類型的題，先不收' }),
  };
  const badgeKind = (reason: HandoutReviewReason): 'warning' | 'danger' | 'neutral' =>
    reason === 'check' ? 'warning' : reason === 'ratio' || reason === 'other_type' ? 'neutral' : 'danger';
  const n = (x: number) => formatNumber(x, locale);

  const topBar = (
    <TopBar
      title={t({ id: 'exam.teacher.title', message: '想請教老師的題目', comment: '給老師的頁面的標題；不用「審核」這種字' })}
      titleId="ll-exam-teacher-title"
      backHref={localePath(locale, '/exam/')}
      backLabel={t({ id: 'exam.drills.back', message: '回到考試苦練' })}
      backShortLabel={t({ id: 'exam.drills.back.short', message: '苦練' })}
    />
  );
  const teacherHref = (bank?: string) => localePath(locale, bank === undefined ? '/exam/teacher/' : `/exam/teacher/${bank}/`);
  /** 回最新題庫那一頁的連結文字，例如「回到期末考苦練的題」 */
  const backToLatest = (latest: HandoutManifestEntry) =>
    t({
      id: 'exam.teacher.backToLatest',
      message: `回到${bankText(latest.id, latest).title}的題`,
      comment: '給老師的頁面：看指定題庫時，頁尾回到最新題庫那一頁的連結文字；title 是最新題庫的名稱，例如「期末考苦練」',
    });
  if (state.kind === 'loading') return topBar;
  if (state.kind === 'none')
    return (
      <>
        {topBar}
        <ErrorState
          title={t({ id: 'exam.teacher.noBank', message: '沒有這個題庫', comment: '給老師的頁面：網址的題庫 ID 不在 manifest 裡' })}
          action={
            <Button variant="primary" href={teacherHref()} data-testid="exam-teacher-no-bank-back">
              {backToLatest(state.latest)}
            </Button>
          }
        />
      </>
    );
  if (state.kind === 'error')
    return (
      <>
        {topBar}
        <ErrorState
          title={t({ id: 'exam.error.title', message: '題庫載入不到' })}
          description={t({ id: 'exam.error.desc', message: '重新整理再試一次；離線時要先在有網路時開過這一頁。' })}
          onRetry={() => window.location.reload()}
        />
      </>
    );
  return (
    <>
      {topBar}
      <div className="ll-exam-teacher">
        <p className="ll-exam-intro">
          <Trans id="exam.teacher.intro" comment="給老師的頁面開頭的話：謙遜、請教的語氣">
            老師好，這一頁整理了我還沒放進苦練區的題目，以及幾題已經放進去、但想請老師幫忙看看的題。題目、選項、解答與解析都是講義原文，我只在每一題下面寫了自己的想法；很可能是我理解得不夠，還請老師指正。這個網址沒有放在網站的任何地方，只給老師。
          </Trans>
        </p>
        <BankSection
          key={state.bank.index.id}
          index={state.bank.index}
          review={state.bank.review}
          title={bankText(state.bank.index.id, state.bank.index).title}
          filter={filter}
          onFilter={setFilter}
          reasonLabel={reasonLabel}
          badgeKind={badgeKind}
          n={n}
        />
        {/* 頁尾：看最新題庫時列其他題庫的連結；看其他題庫時放回最新題庫的連結 */}
        {state.bank.index.id === state.latest.id ? (
          state.others.length > 0 && (
            <p className="ll-exam-hero__note" data-testid="exam-teacher-other-banks">
              {state.others.map((b, i) => (
                <span key={b.id}>
                  {i > 0 && '、'}
                  <TextLink href={teacherHref(b.id)}>
                    {t({
                      id: 'exam.teacher.otherBank',
                      message: `${bankText(b.id, b).title}的題在這裡`,
                      comment: '給老師的頁面：頁尾連到另一個題庫那一頁的連結文字；title 是那個題庫的名稱，例如「期中考苦練」',
                    })}
                  </TextLink>
                </span>
              ))}
            </p>
          )
        ) : (
          <p className="ll-exam-hero__note" data-testid="exam-teacher-back-latest">
            <TextLink href={teacherHref()}>{backToLatest(state.latest)}</TextLink>
          </p>
        )}
      </div>
    </>
  );
}

function BankSection({
  index,
  review,
  title,
  filter,
  onFilter,
  reasonLabel,
  badgeKind,
  n,
}: {
  index: HandoutManifestEntry;
  review: HandoutReviewFile;
  title: string;
  filter: Filter;
  onFilter: (f: Filter) => void;
  reasonLabel: Record<HandoutReviewReason, string>;
  badgeKind: (reason: HandoutReviewReason) => 'warning' | 'danger' | 'neutral';
  n: (x: number) => string;
}) {
  const { t } = useLingui();
  const byId = useMemo(() => new Map(review.questions.map((q) => [q.id, q] as const)), [review]);
  const counts = Object.fromEntries(REASONS.map((r) => [r, review.questions.filter((q) => q.exclusion.reason === r).length])) as Record<
    HandoutReviewReason,
    number
  >;
  const shown = review.questions.filter((q) => filter === 'all' || q.exclusion.reason === filter);
  // 財務指標類的題依老師交代先不收，數量多、老師不必逐題看：看全部時收在一個展開列裡
  const ratioShown = filter === 'all' ? shown.filter((q) => q.exclusion.reason === 'ratio') : [];
  const plainShown = filter === 'all' ? shown.filter((q) => q.exclusion.reason !== 'ratio') : shown;
  const skipped = counts.ratio + counts.other_type;
  const total = n(index.questionCount);
  const excluded = n(index.review.excluded);
  const check = n(counts.check);
  const ratio = n(counts.ratio);
  const other = n(counts.other_type);
  const conflict = n(counts.conflicting_answer);
  const explanation = n(counts.explanation_issue);
  // 依老師交代先不收的題：只念出有題的類別；其餘（答案不同、解析想請教、有爭議）有題才多一句
  const skippedKinds = [
    ...(counts.ratio > 0
      ? [
          t({
            id: 'exam.teacher.skipped.ratio',
            message: `財務指標類 ${ratio} 題`,
            comment: '給老師的頁面的統計裡的一段：依老師交代先不收的財務指標類題數（已格式化）',
          }),
        ]
      : []),
    ...(counts.other_type > 0
      ? [
          t({
            id: 'exam.teacher.skipped.other',
            message: `非解讀類型 ${other} 題`,
            comment: '給老師的頁面的統計裡的一段：依老師交代先不收的非解讀類型題數（已格式化）',
          }),
        ]
      : []),
  ].join(t({ id: 'exam.teacher.skipped.join', message: '、', comment: '給老師的頁面的統計裡，兩類先不收的題數之間的連接符號' }));
  const askRest = index.review.excluded - skipped;
  const restText =
    askRest > 0
      ? t({
          id: 'exam.teacher.skipped.rest',
          message: `，其餘 ${n(askRest)} 題想先請教老師`,
          comment: '給老師的頁面的統計裡的一段：先不收之外、還想請教老師的題數（已格式化）；開頭的逗號是接在前一段後面',
        })
      : '';
  // 「已收錄，想請教」的題有才多一句（2026-12-02 期末的 7 題老師回覆後是 0，不寫「另外 0 題」）
  const checkText =
    counts.check > 0
      ? t({
          id: 'exam.teacher.statsCheck',
          message: `另外 ${check} 題已經收錄，也想請老師看看。`,
          comment: '給老師的頁面的統計的最後一句：已收錄但想請老師看看的題數（已格式化）；接在前一句的句號後面',
        })
      : '';
  const stats =
    (skipped > 0
      ? t({
          id: 'exam.teacher.statsSkipped2',
          message: `目前收錄 ${total} 題；有 ${excluded} 題我還沒收錄，其中${skippedKinds}是依老師交代先不收${restText}。`,
          comment:
            '給老師的頁面的統計：有依老師交代先不收的題時用這一句；skippedKinds 是「財務指標類 N 題」這種片段、restText 是「，其餘 N 題想先請教老師」或空字串；數字都已格式化',
        })
      : counts.conflicting_answer > 0
        ? t({
            id: 'exam.teacher.stats',
            message: `目前收錄 ${total} 題；有 ${excluded} 題我還沒收錄（兩份講義答案不同 ${conflict}、解析想請教 ${explanation}），想先請教老師。`,
            comment: '給老師的頁面的統計；數字都已格式化',
          })
        : t({
            id: 'exam.teacher.statsNoConflict',
            message: `目前收錄 ${total} 題；有 ${excluded} 題我還沒收錄，想先請教老師。`,
            comment: '給老師的頁面的統計：沒有「兩份講義答案不同」的題時用這一句；數字都已格式化',
          })) + checkText;
  const slideRef = (q: HandoutReviewQuestion) => {
    const d = review.decks.find((x) => x.id === q.deck);
    return t({
      id: 'exam.teacher.slide',
      message: `講義 ${d?.code ?? q.deck} 第 ${n(q.slide)} 頁`,
      comment: '審核頁每張卡的來源；code 是講義編號、n 是頁次（已格式化）',
    });
  };
  const card = (q: HandoutReviewQuestion): ReactNode => {
    const related = q.exclusion.related.filter((id) => byId.has(id));
    const note = q.exclusion.note;
    return (
      <li key={q.id} id={q.id} className="ll-exam-teacher__item">
        <Card as="article" className="ll-exam-q-card" aria-labelledby={`${q.id}-title`} data-testid="exam-teacher-card">
          <HandoutQuestionReadout
            q={q}
            heading="h3"
            headingId={`${q.id}-title`}
            explainTag={false}
            source={
              <>
                <Badge kind={badgeKind(q.exclusion.reason)}>{reasonLabel[q.exclusion.reason]}</Badge>
                <span className="ll-num">{slideRef(q)}</span>
              </>
            }
            answerLine={t({ id: 'exam.teacher.answer', message: `講義的解答：${q.answer.join('／')}`, comment: '審核頁：講義標的解答字母' })}
          >
            {/* 我的想法：依老師交代先不收的題沒有寫，就不畫這一框；相關題只連到這一頁上有的題 */}
            {(note !== undefined || related.length > 0) && (
              <div className="ll-exam-q__reason">
                {note !== undefined && (
                  <>
                    <p className="ll-exam-q__reason-title">
                      {t({ id: 'exam.teacher.note', message: '我的想法', comment: '給老師的頁面每一題下面那一框的小標' })}
                    </p>
                    <p>{note}</p>
                  </>
                )}
                {related.length > 0 && (
                  <p className="ll-exam-q__related">
                    {t({ id: 'exam.teacher.related', message: '相關的題：', comment: '審核頁原因框：答案不同的另一題的連結前綴' })}
                    {related.map((id, i) => {
                      const r = byId.get(id)!;
                      return (
                        <span key={id}>
                          {i > 0 && '、'}
                          <TextLink href={`#${id}`}>
                            {t({
                              id: 'exam.teacher.relatedLink',
                              message: `${slideRef(r)}（解答 ${r.answer.join('／')}）`,
                              comment: '審核頁相關題的連結文字',
                            })}
                          </TextLink>
                        </span>
                      );
                    })}
                  </p>
                )}
              </div>
            )}
          </HandoutQuestionReadout>
        </Card>
      </li>
    );
  };
  return (
    <section aria-labelledby={`ll-exam-teacher-${index.id}`} data-testid={`exam-teacher-bank-${index.id}`}>
      <h2 id={`ll-exam-teacher-${index.id}`} className="ll-exam-decks">
        {title}
      </h2>
      <p className="ll-exam-teacher__stats ll-num" data-testid={`exam-teacher-stats-${index.id}`}>
        {stats}
      </p>
      <Segmented<Filter>
        value={filter}
        onChange={onFilter}
        label={t({ id: 'exam.teacher.filter', message: '依原因篩選', comment: '審核頁篩選列的可讀名稱' })}
        options={[
          { value: 'all', label: t({ id: 'exam.teacher.filter.all', message: `全部 ${n(review.questions.length)}`, comment: '篩選：全部；count 已格式化' }) },
          ...REASONS.filter((r) => counts[r] > 0).map((r) => ({ value: r, label: `${reasonLabel[r]} ${n(counts[r])}` })),
        ]}
        className="ll-exam-teacher__filter"
      />
      <ul className="ll-exam-teacher__list" data-testid={`exam-teacher-list-${index.id}`}>
        {plainShown.map(card)}
      </ul>
      {ratioShown.length > 0 && (
        <Disclosure
          variant="plain"
          summary={t({
            id: 'exam.teacher.ratioGroup',
            message: `財務指標類的題 ${ratio} 題（依老師交代先不收，點開看）`,
            comment: '給老師的頁面：財務指標類那一組預設收合的展開列；count 已格式化',
          })}
          data-testid={`exam-teacher-ratio-${index.id}`}
        >
          <ul className="ll-exam-teacher__list">{ratioShown.map(card)}</ul>
        </Disclosure>
      )}
    </section>
  );
}
