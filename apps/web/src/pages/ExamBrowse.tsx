// 背題瀏覽（M4c 第二批，2026-11-05；2026-11-06 改成「清單找題、點進去一題一題讀」；02 第 1.1 節）：/exam/<題庫>/browse/（2026-11-29 起有題庫層）。
// 同一條路由兩個畫面，由網址決定：沒有 q 是清單（features/exam/BrowseList.tsx：依講義與段落收合，只列標題），?q=題目 ID 是閱讀頁
// （BrowseReader.tsx：一次一題）。?deck=d1 是範圍（沒給時用上次的範圍），?show=unread|read 是篩選。
// 已讀只在閱讀頁按「讀完了」才記（read-db.ts，以題目 ID 為鍵，全站一份，所以「全部」與各份講義的數字一致）；
// 清單上面的搜尋框用關鍵字找題（?find=，features/exam/search.ts）。
// 在閱讀頁打開一題就記下位置（prefs.ts 的 ll:exam-browse-pos），下次回來清單最上面的卡片可以接著讀。noindex。
// 「全部」不含 featured 的講義（2026-12-01，期中考複習；sets.ts 的 mainDecks）：它自己一個範圍，讀完沒有「接著讀下一份」，徽章也只看 18 份講義。
import { useLingui } from '@lingui/react/macro';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ErrorState, TopBar } from '@ledgerland/web-ui';
import { awardExamBadges } from '../features/badges/award-exam.ts';
import type { ExamBadgeKey } from '../features/badges/exam.ts';
import { ExamBadgeToast } from '../features/badges/ExamBadgeToast.tsx';
import { useBankText } from '../features/exam/bank-text.ts';
import { BrowseList } from '../features/exam/BrowseList.tsx';
import { deckName } from '../features/exam/deck-label.ts';
import { RoleTag } from '../features/exam/RoleTag.tsx';
import { BrowseReader } from '../features/exam/BrowseReader.tsx';
import { readExamBrowseHide, readExamBrowsePos, writeExamBrowseHide, writeExamBrowsePos } from '../features/exam/prefs.ts';
import { getExamReadDb, type ReadMark } from '../features/exam/read-db.ts';
import {
  ALL_SCOPE,
  browseParams,
  neighbours,
  orderOf,
  parseShow,
  readCountOf,
  readSetOf,
  scopeOf,
  withoutPositions,
  withScope,
  withVisited,
  type BrowsePos,
  type ShowFilter,
} from '../features/exam/reading.ts';
import { buildSearchIndex, matchingIds, searchTerms } from '../features/exam/search.ts';
import { mainDecks } from '../features/exam/sets.ts';
import { useExamBank } from '../features/exam/useExamBank.ts';
import { formulasOfQuestion } from '../features/formulas/catalogue.ts';
import { useFormulaIndex } from '../features/formulas/useFormulaIndex.ts';
import { loadHandoutDeck, loadHandoutIndex, type HandoutManifestEntry, type HandoutQuestionSnapshot } from '../lib/content.ts';
import { usePageReady } from '../lib/page-ready.tsx';
import '../styles/exam.css';

type Questions = ReadonlyMap<string, HandoutQuestionSnapshot>;
type State = { kind: 'loading' } | { kind: 'error' } | { kind: 'ok'; index: HandoutManifestEntry; questions: Questions };

export default function ExamBrowse() {
  const { bank } = useExamBank();
  return <BrowsePage key={bank} />;
}

function BrowsePage() {
  const { t } = useLingui();
  const { bank, href } = useExamBank();
  const text = useBankText(bank);
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [marks, setMarks] = useState<readonly ReadMark[] | null>(null);

  useEffect(() => {
    let alive = true;
    (async (): Promise<State> => {
      const index = await loadHandoutIndex(bank);
      if (!index) return { kind: 'error' };
      const files = await Promise.all(index.decks.map((d) => loadHandoutDeck(bank, d.id)));
      return { kind: 'ok', index, questions: new Map(files.flatMap((f) => f.questions).map((q) => [q.id, q] as const)) };
    })().then(
      (s) => alive && setState(s),
      () => alive && setState({ kind: 'error' }),
    );
    void getExamReadDb()
      .all()
      .then(
        (list) => alive && setMarks(list),
        () => alive && setMarks([]),
      );
    return () => {
      alive = false;
    };
  }, [bank]);
  const ready = state.kind !== 'loading' && marks !== null;
  usePageReady(ready);

  if (state.kind === 'ok' && marks !== null) return <Browse index={state.index} questions={state.questions} initialMarks={marks} />;
  const topBar = (
    <TopBar
      title={t({ id: 'exam.browse.title', message: '背題瀏覽', comment: '背題瀏覽頁的標題' })}
      titleId="ll-exam-browse-title"
      backHref={href('/')}
      backLabel={text.back}
      backShortLabel={text.short}
    />
  );
  if (!ready) return topBar;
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
}

function Browse({ index, questions, initialMarks }: { index: HandoutManifestEntry; questions: Questions; initialMarks: readonly ReadMark[] }) {
  const { t } = useLingui();
  const { bank, href } = useExamBank();
  const text = useBankText(bank, index);
  const [search, setSearch] = useSearchParams();
  const [marks, setMarks] = useState(initialMarks);
  const formulaIndex = useFormulaIndex();
  const formulasOf = useMemo(() => formulasOfQuestion(formulaIndex), [formulaIndex]);
  // 只看某條公式的相關題（?formula=，從公式條目頁來）：清單與閱讀頁的翻頁都只在這些題裡；索引還沒到時先不篩（參數留著）
  const formulaId = search.get('formula');
  const formulaEntry = formulaId === null ? null : (formulaIndex.find((f) => f.id === formulaId) ?? null);
  const only = useMemo(() => (formulaEntry === null ? null : new Set(formulaEntry.questionIds)), [formulaEntry]);
  const [pos, setPosState] = useState(() => readExamBrowsePos(bank));
  const posRef = useRef(pos);
  const [hide, setHideState] = useState(readExamBrowseHide);
  /** 剛離開閱讀頁的那一題：回到清單時打開它那一段、捲到它那一列 */
  const [leftQuestion, setLeftQuestion] = useState<string | null>(null);

  const savePos = (next: BrowsePos) => {
    if (next === posRef.current) return;
    posRef.current = next;
    setPosState(next);
    writeExamBrowsePos(bank, next);
  };
  const setHide = (on: boolean) => {
    setHideState(on);
    writeExamBrowseHide(on);
  };

  const read = useMemo(() => readSetOf(marks, (id) => questions.get(id)?.answerRev), [marks, questions]);
  const show = parseShow(search.get('show'));
  // 網址沒給範圍時用上次的範圍
  const listScope = scopeOf(index, search.get('deck') ?? pos.scope);
  const current = questions.get(search.get('q') ?? '');
  // 閱讀頁：題目不在網址的範圍裡（例如貼來的連結）就用全部；題目在 featured 的講義裡（它不在「全部」裡）就用那一份
  const currentDeckEntry = current ? index.decks.find((d) => d.id === current.deck) : undefined;
  const scope =
    current && !orderOf(index, listScope).includes(current.id) ? (currentDeckEntry?.featured === true ? currentDeckEntry.id : ALL_SCOPE) : listScope;
  const order = orderOf(index, scope);

  // 關鍵字搜尋（?find=）：清單只列比中的題，閱讀頁的上一題與下一題也只在結果裡走
  const find = search.get('find') ?? '';
  const terms = searchTerms(find);
  const searchIndex = useMemo(() => buildSearchIndex(questions.values()), [questions]);

  const paramsOf = (s: string, f: ShowFilter, q: string | null, keyword: string = find, formula: string | null = formulaId): Record<string, string> =>
    browseParams({ scope: s, show: f, find: keyword, formula, q });
  const hrefOf = (s: string, f: ShowFilter, q: string | null, keyword: string = find): string => {
    const query = new URLSearchParams(paramsOf(s, f, q, keyword)).toString();
    return href('/browse/') + (query ? `?${query}` : '');
  };

  // 這一頁自己管捲動位置（閱讀頁換題回到頁首、回清單捲到剛才那一題）：關掉瀏覽器按返回時的還原，
  // 不然它會在清單捲好之後又把位置改回離開時的樣子（從開始卡進去的話是頁首）。離開這一頁時還原設定。
  useEffect(() => {
    const before = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    return () => {
      window.history.scrollRestoration = before;
    };
  }, []);

  const currentId = current?.id ?? null;
  const currentDeck = current?.deck ?? null;
  useEffect(() => {
    if (currentId === null || currentDeck === null) return;
    setLeftQuestion(currentId);
    savePos(withVisited(posRef.current, scope, currentDeck, currentId));
    // savePos 只碰 ref 與 setState，不必列進相依
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId, currentDeck, scope]);

  const db = getExamReadDb();
  /** 這一次讀完而新拿到的苦練徽章（浮動提示用） */
  const [newBadges, setNewBadges] = useState<readonly ExamBadgeKey[]>([]);
  const markRead = (q: HandoutQuestionSnapshot) => {
    const mark: ReadMark = { questionId: q.id, answerRev: q.answerRev, at: new Date().toISOString() };
    setMarks((prev) => [...prev.filter((m) => m.questionId !== q.id), mark]);
    void db.put([mark]);
    // 讀題的兩枚徽章：讀完一份、讀遍題庫（features/badges/exam.ts）
    void awardExamBadges(bank, {
      read: { decks: mainDecks(index).map((d) => d.sections.flatMap((sec) => sec.questionIds)), readIds: new Set([...read, q.id]) },
    }).then((award) => {
      if (award.added.length > 0) setNewBadges(award.added);
    });
  };
  const markUnread = (id: string) => {
    setMarks((prev) => prev.filter((m) => m.questionId !== id));
    void db.remove([id]);
  };
  /** 把目前範圍全部改回未讀，位置一起清掉；回傳「復原」 */
  const resetScope = (): (() => void) => {
    const ids = new Set(order);
    const removed = marks.filter((m) => ids.has(m.questionId));
    const before = posRef.current;
    setMarks((prev) => prev.filter((m) => !ids.has(m.questionId)));
    void db.remove(order);
    savePos(
      withoutPositions(
        before,
        (scope === ALL_SCOPE ? mainDecks(index) : index.decks.filter((d) => d.id === scope)).map((d) => d.id),
        ids,
      ),
    );
    return () => {
      setMarks((prev) => [...prev.filter((m) => !ids.has(m.questionId)), ...removed]);
      void db.put(removed);
      savePos(before);
    };
  };

  const decks = [...index.decks].sort((a, b) => a.order - b.order);
  if (current) {
    const deck = decks.find((d) => d.id === current.deck);
    const section = deck?.sections.find((s) => s.id === current.section);
    const scopeDeck = scope === ALL_SCOPE ? null : (decks.find((d) => d.id === scope) ?? null);
    // 讀完一份接著讀下一份：只在「全部」的講義之間走，featured 的講義（期中考複習）沒有下一份
    const main = mainDecks(index);
    const nextDeck = scopeDeck && scopeDeck.featured !== true ? (main[main.indexOf(scopeDeck) + 1] ?? null) : null;
    // 搜尋中而且這一題在結果裡：上一題、下一題與「第幾題」都照搜尋結果；不在結果裡（例如貼來的連結）就照整個範圍
    const hits = terms.length > 0 ? matchingIds(order, searchIndex, terms) : order;
    const searching = terms.length > 0 && hits.includes(current.id);
    // 只看某條公式的相關題：這一題在裡面才照它翻頁（不在裡面例如貼來的連結，就照整個範圍）
    const filtering = only !== null && only.has(current.id);
    const sequence = (searching ? hits : order).filter((id) => !filtering || only!.has(id));
    const posKind = filtering ? 'formula' : searching ? 'find' : 'scope';
    const { prev, next } = neighbours(sequence, current.id, read, show);
    return (
      <>
        <TopBar
          title={t({ id: 'exam.browse.title', message: '背題瀏覽', comment: '背題瀏覽頁的標題' })}
          titleId="ll-exam-browse-title"
          backHref={hrefOf(scope, show, null)}
          backLabel={t({ id: 'exam.browse.back', message: '回到題目清單', comment: '背題瀏覽的閱讀頁：返回鈕' })}
          backShortLabel={t({ id: 'exam.browse.back.short', message: '清單', comment: '背題瀏覽的閱讀頁：返回鈕的短版' })}
        />
        <BrowseReader
          key={current.id}
          q={current}
          formulas={formulasOf}
          deck={deck ?? null}
          sectionTitle={deck && deck.sections.length === 1 ? deck.title : (section?.title ?? '')}
          roleTag={<RoleTag index={index} q={current} />}
          position={sequence.indexOf(current.id) + 1}
          positionTotal={sequence.length}
          posKind={posKind}
          total={order.length}
          readCount={readCountOf(order, read)}
          isRead={read.has(current.id)}
          hide={hide}
          onHide={setHide}
          hasPrev={prev !== null}
          hasNext={next !== null}
          onPrev={() => prev !== null && setSearch(paramsOf(scope, show, prev), { replace: true })}
          onNext={() => next !== null && setSearch(paramsOf(scope, show, next), { replace: true })}
          onRead={() => markRead(current)}
          onUnread={() => markUnread(current.id)}
          listHref={hrefOf(scope, show, null)}
          scopeDeckName={scopeDeck ? deckName(t, scopeDeck) : null}
          nextDeck={nextDeck ? { name: deckName(t, nextDeck), href: hrefOf(nextDeck.id, 'all', null, '') } : null}
          practiseHref={href(`/${scopeDeck ? scopeDeck.id : 'all'}/`)}
        />
        <ExamBadgeToast keys={newBadges} onDismiss={() => setNewBadges([])} />
      </>
    );
  }

  return (
    <>
      <TopBar
        title={t({ id: 'exam.browse.title', message: '背題瀏覽', comment: '背題瀏覽頁的標題' })}
        titleId="ll-exam-browse-title"
        backHref={href('/')}
        backLabel={text.back}
        backShortLabel={text.short}
      />
      <BrowseList
        index={index}
        questions={questions}
        scope={scope}
        show={show}
        read={read}
        pos={pos}
        hide={hide}
        onHide={setHide}
        hrefOf={hrefOf}
        onScope={(s) => {
          savePos(withScope(posRef.current, s));
          setSearch(paramsOf(s, show, null), { replace: true });
        }}
        onShow={(f) => setSearch(paramsOf(scope, f, null), { replace: true })}
        find={find}
        terms={terms}
        searchIndex={searchIndex}
        onFind={(v) => setSearch(paramsOf(scope, show, null, v), { replace: true })}
        only={only}
        onlyLabel={formulaEntry?.label ?? null}
        onClearOnly={() => setSearch(paramsOf(scope, show, null, find, null), { replace: true })}
        onReset={resetScope}
        focusId={leftQuestion}
        onFocusUsed={() => setLeftQuestion(null)}
      />
      <ExamBadgeToast keys={newBadges} onDismiss={() => setNewBadges([])} />
    </>
  );
}
