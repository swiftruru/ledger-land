// 考試苦練的題庫選擇頁（2026-11-29，02 第 1.1 節）：/exam/，列 manifest.handouts 的每個題庫一張卡（期中考、期末考…），
// 卡上是標題、說明、講義數與題數、這台裝置在這個題庫練過幾題與熟練幾題，主要按鈕進 /exam/<題庫>/。只讀 manifest 與這台裝置的紀錄，不載題庫。
// 可索引（苦練區對外的入口）；介面重用 exam.css 既有的 class，不加新 CSS。
// 講義數與題數是「全部」的（不含 featured 的講義，2026-12-01）；有 featured 的講義（期中考複習）時另外一行寫「另有⋯」。
import { Trans, useLingui } from '@lingui/react/macro';
import { useEffect, useState } from 'react';
import { formatNumber, formatPercent, localePath } from '@ledgerland/i18n';
import { ArrowRightIcon, Button, Card, ErrorState, ProgressBar, TopBar } from '@ledgerland/web-ui';
import { bankPath, bankStates } from '../features/exam/bank.ts';
import { useBankTexts } from '../features/exam/bank-text.ts';
import { getExamDb, type QuestionState } from '../features/exam/db.ts';
import { allQuestionIds, mainDecks } from '../features/exam/sets.ts';
import { statsOf } from '../features/exam/stats.ts';
import { loadHandoutBanks, type HandoutManifestEntry } from '../lib/content.ts';
import { usePageReady } from '../lib/page-ready.tsx';
import { useLocale } from '../lib/useLocale.ts';
import '../styles/exam.css';

type State = { kind: 'loading' } | { kind: 'error' } | { kind: 'ok'; banks: HandoutManifestEntry[]; states: ReadonlyMap<string, QuestionState> };

export default function ExamBanks() {
  const { t } = useLingui();
  const locale = useLocale();
  const bankText = useBankTexts();
  const [state, setState] = useState<State>({ kind: 'loading' });
  useEffect(() => {
    let alive = true;
    Promise.all([
      loadHandoutBanks(),
      getExamDb()
        .allStates()
        .catch(() => [] as QuestionState[]),
    ]).then(
      ([banks, list]) => alive && setState({ kind: 'ok', banks, states: new Map(list.map((s) => [s.questionId, s])) }),
      () => alive && setState({ kind: 'error' }),
    );
    return () => {
      alive = false;
    };
  }, []);
  usePageReady(state.kind !== 'loading');
  const n = (x: number) => formatNumber(x, locale);

  const topBar = (
    <TopBar
      title={t({ id: 'exam.drills.title', message: '考試苦練', comment: '題庫選擇頁的標題；首頁與「我的」的入口也用這個名稱' })}
      titleId="ll-exam-banks-title"
      backHref={localePath(locale, '/play/')}
      backLabel={t({ id: 'exam.back', message: '回到闖關地圖', comment: '苦練區頁首返回按鈕的可讀名稱（苦練區在 Tab bar 的「闖關」底下）' })}
      backShortLabel={t({ id: 'exam.back.short', message: '地圖', comment: '苦練區頁首返回按鈕上的短字（必須是「回到闖關地圖」的一部分）' })}
    />
  );
  if (state.kind === 'loading') return topBar;
  if (state.kind === 'error' || state.banks.length === 0)
    return (
      <>
        {topBar}
        <ErrorState
          title={
            state.kind === 'error'
              ? t({ id: 'exam.error.title', message: '題庫載入不到', comment: '苦練區：manifest 讀不到時的標題' })
              : t({ id: 'exam.none.title', message: '這個版本還沒有講義題庫', comment: '苦練區：快照裡沒有講義題庫時的標題' })
          }
          description={t({ id: 'exam.error.desc', message: '重新整理再試一次；離線時要先在有網路時開過這一頁。', comment: '苦練區載入失敗的說明' })}
          onRetry={() => window.location.reload()}
        />
      </>
    );
  return (
    <>
      {topBar}
      <p className="ll-exam-intro">
        <Trans id="exam.banks.intro" comment="題庫選擇頁開頭的一句說明">
          期中考與期末考各一個題庫，進度、錯題複習與徽章各自算；題目、選項與解答都照講義。
        </Trans>
      </p>
      {state.banks.map((bank) => {
        const text = bankText(bank.id, bank);
        const ids = allQuestionIds(bank);
        const stats = statsOf(ids, bankStates(state.states, bank));
        const decks = n(mainDecks(bank).length);
        const total = n(ids.length);
        const featured = bank.decks.filter((d) => d.featured === true);
        return (
          <Card as="section" key={bank.id} className="ll-exam-hero" aria-labelledby={`ll-exam-bank-${bank.id}`} data-testid={`exam-bank-${bank.id}`}>
            <h2 id={`ll-exam-bank-${bank.id}`} className="ll-exam-hero__title">
              {text.title}
            </h2>
            {text.intro !== '' && <p className="ll-exam-hero__note">{text.intro}</p>}
            <p className="ll-exam-hero__note ll-num" data-testid={`exam-bank-size-${bank.id}`}>
              {t({ id: 'exam.banks.size', message: `${decks} 份講義、${total} 題`, comment: '題庫選擇頁的卡：這個題庫有幾份講義、幾題；數字已格式化' })}
            </p>
            {featured.map((d) => {
              const title = d.title;
              const count = n(d.sections.reduce((sum, s) => sum + s.questionIds.length, 0));
              return (
                <p key={d.id} className="ll-exam-hero__note ll-num" data-testid={`exam-bank-featured-${bank.id}`}>
                  <Trans
                    id="exam.banks.featured"
                    comment="題庫選擇頁的卡：講義數與題數下面一行，featured 的講義（期中考複習）另外算；title 是它的名稱（中文，標 lang）、count 是題數（已格式化）"
                  >
                    另有<span lang="zh-TW">{title}</span> {count} 題
                  </Trans>
                </p>
              );
            })}
            <div className="ll-exam-hero__progress">
              <ProgressBar size="md" value={stats.practised} max={stats.total || 1} />
              <span className="ll-exam-hero__count ll-num" data-testid={`exam-bank-progress-${bank.id}`}>
                {stats.accuracy === null
                  ? t({ id: 'exam.hero.untouched', message: '還沒開始練', comment: '主卡進度：這台裝置還沒練過任何一題' })
                  : t({
                      id: 'exam.hero.progress',
                      message: `練過 ${n(stats.practised)}／${n(stats.total)} 題，熟練 ${n(stats.mastered)} 題，答對率 ${formatPercent(stats.accuracy, locale)}`,
                      comment: '主卡進度；熟練是連續答對兩次的題數；數字都已格式化',
                    })}
              </span>
            </div>
            <div className="ll-exam-hero__actions">
              <Button
                variant="primary"
                size="md"
                iconEnd={<ArrowRightIcon />}
                href={localePath(locale, bankPath(bank.id, '/'))}
                data-testid={`exam-bank-go-${bank.id}`}
              >
                {t({ id: 'exam.banks.open', message: '進入題庫', comment: '題庫選擇頁的卡：主要按鈕，進這個題庫的首頁' })}
              </Button>
            </div>
          </Card>
        );
      })}
      {locale !== 'zh-TW' && (
        <p className="ll-exam-hero__note" data-testid="exam-banks-notes">
          <Trans id="exam.note.zhOnly" comment="英文站多一句：題目只有中文">
            題庫只有中文。
          </Trans>
        </p>
      )}
      <p className="ll-exam-hero__licence">
        <Trans id="exam.licence" comment="授權標示（D6、2026-11-04 老師同意）">
          題目經陳彥宏老師授權使用。
        </Trans>
      </p>
    </>
  );
}
