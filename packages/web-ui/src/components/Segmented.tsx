// 分段控制（語言、外觀、深色風味、玻璃效果）：一組單選按鈕（role="radiogroup"），觸控目標至少 44px（07 第 8.4 節、05 第 8.1 節）。
// 方向鍵在群組內移動並選取，焦點跟著新選的項目（07 第 8.1 節；roving tabindex）；Home、End 到第一個與最後一個。
// 放不下一列時（例如英文的玻璃效果在 320px）改成等寬的格子：欄數是「最寬的選項放得下幾欄」（columnsFor；四個短選項 2×2、十八份講義的編號可以一列五六個），
// 一欄也放不下就每列一個，不讓整頁變寬（WCAG 1.4.10）。
// 量法：每個選項文字的自然寬度（Range）加左右內距，和外層可用寬度比；外層尺寸或字型改變時重量（ResizeObserver）。
// 量到之前（第一次繪製、沒有 JS）用 flex-wrap 換列當保底，也不會溢出。
// 量的時候先拿掉格子排法：外層寬度由內容決定時（頁首的動作區），排成格子後外層跟著變窄，再量一次又會判定放不下，永遠停在直排。
// 寬度一律用小數（getBoundingClientRect）比，不無條件進位：clientWidth 會四捨五入成整數，進位後兩個 44px 的選項就可能差 1px 被判定放不下。
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
  /** 選項自己的語言（語言切換開關的每個選項用自己的語言寫，05 第 8.1 節） */
  lang?: string;
  ariaLabel?: string;
}

export interface SegmentedProps<T extends string> {
  value: T;
  options: readonly SegmentedOption<T>[];
  onChange: (value: T) => void;
  /** 群組的可讀名稱；或改用 labelledBy 指向外部標籤 */
  label?: string;
  labelledBy?: string;
  /** sm：頁首用的精簡版（仍是 44px 高） */
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * 格子的欄數（純函式，量好尺寸後算）：0 表示一列放得下、不用排成格子；否則回傳可用寬度能放幾欄等寬的格子（每欄以最寬的選項算），
 * 至少 1 欄、最多 count 欄。
 * @param widths 每個選項的自然寬度（文字加左右內距，至少 min-width）
 * @param gap 選項之間的間距
 * @param frame 群組自己的左右內距與外框
 * @param avail 外層可用的寬度（扣掉內距與外框）
 * @param count 選項數
 */
export function columnsFor(widths: readonly number[], gap: number, frame: number, avail: number, count: number): number {
  if (count === 0 || widths.length === 0) return 0;
  const one = widths.reduce((a, w) => a + w, 0) + gap * (widths.length - 1) + frame;
  // 多 1px 的寬容：量到的小數在不同引擎差一點點時不會把剛好放得下的判成放不下
  if (one <= avail + 1) return 0;
  const widest = Math.max(...widths);
  if (!(widest > 0)) return 1;
  // k 欄要 k 個最寬的選項加 (k - 1) 個間距再加外框：k ≤ (avail + 1 - frame + gap) / (widest + gap)
  const k = Math.floor((avail + 1 - frame + gap) / (widest + gap));
  return Math.min(count, Math.max(1, k));
}

/** 一列放不下時的欄數：0 表示一列放得下（量尺寸，再交給 columnsFor） */
function stackColumns(group: HTMLElement, buttons: HTMLButtonElement[]): number {
  const parent = group.parentElement;
  if (!parent || buttons.length === 0) return 0;
  const ps = getComputedStyle(parent);
  const avail =
    parent.getBoundingClientRect().width -
    parseFloat(ps.paddingLeft) -
    parseFloat(ps.paddingRight) -
    parseFloat(ps.borderLeftWidth) -
    parseFloat(ps.borderRightWidth);
  if (!(avail > 0)) return 0;
  const gs = getComputedStyle(group);
  const gap = parseFloat(gs.columnGap) || 0;
  const frame = parseFloat(gs.paddingLeft) + parseFloat(gs.paddingRight) + parseFloat(gs.borderLeftWidth) + parseFloat(gs.borderRightWidth);
  const widths = buttons.map((b) => {
    const bs = getComputedStyle(b);
    const range = document.createRange();
    range.selectNodeContents(b);
    const text = range.getBoundingClientRect().width;
    return Math.max(parseFloat(bs.minWidth) || 0, text + parseFloat(bs.paddingLeft) + parseFloat(bs.paddingRight));
  });
  return columnsFor(widths, gap, frame, avail, buttons.length);
}

export function Segmented<T extends string>({ value, options, onChange, label, labelledBy, size = 'md', className }: SegmentedProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const group = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(0);
  const n = options.length;
  useLayoutEffect(() => {
    const el = group.current;
    if (!el) return;
    const measure = () => {
      // 先用一列的排法量（見檔頭），量完立刻還原，React 管的 class 不會留下改動
      const stacked = el.classList.contains('ll-seg--stack');
      if (stacked) el.classList.remove('ll-seg--stack');
      const next = stackColumns(
        el,
        refs.current.slice(0, n).filter((b): b is HTMLButtonElement => b !== null),
      );
      if (stacked) el.classList.add('ll-seg--stack');
      setCols(next);
    };
    // 不在掛載的同一個任務裡量：量寬度會強制排版，掛載時整頁的第一次樣式計算與排版就被拉進啟動的 JS 長任務（名詞圖鑑 2026-10-26 CI
    // 量到 TBT 279ms，剖析裡這個函式自耗 125ms）。ResizeObserver 開始觀察後會在下一次排版之後先回呼一次，就用那一次當第一次量；
    // 沒有 ResizeObserver 時退到下一個影格。量到之前 flex-wrap 的換列保底不會溢出（檔頭）
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    let raf = 0;
    if (ro && el.parentElement) ro.observe(el.parentElement);
    else raf = requestAnimationFrame(measure);
    // 字型載入完成再量一次：用 loadingdone 事件，不用 document.fonts.ready（那個 getter 在 Chromium 會強制一次同步排版，
    // 第一次 commit 時等於把整頁的第一次樣式計算與排版拉進啟動的 JS 長任務，2026-10-26 trace 量到 95ms（4 倍降速））
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    fonts?.addEventListener('loadingdone', measure);
    return () => {
      ro?.disconnect();
      cancelAnimationFrame(raf);
      fonts?.removeEventListener('loadingdone', measure);
    };
    // 只在掛載與選項數改變時重新接上量測：原本沒有相依陣列，父層每一次重繪都切換 class 再量寬度。尺寸（size）改變時 ResizeObserver 會回呼；
    // 選項文字換語言時路徑也換、整頁重新掛載，不用列入
  }, [n]);
  return (
    <div
      ref={group}
      className={`ll-seg ll-seg--keys${size === 'sm' ? ' ll-seg--sm' : ''}${cols ? ' ll-seg--stack' : ''}${className ? ` ${className}` : ''}`}
      style={cols ? ({ '--ll-seg-cols': cols } as CSSProperties) : undefined}
      role="radiogroup"
      aria-label={label}
      aria-labelledby={labelledBy}
    >
      {options.map((o, idx) => (
        <button
          key={o.value}
          ref={(el) => {
            refs.current[idx] = el;
          }}
          type="button"
          role="radio"
          className="ll-seg__opt"
          aria-checked={o.value === value}
          lang={o.lang}
          aria-label={o.ariaLabel}
          tabIndex={o.value === value ? 0 : -1}
          onClick={() => onChange(o.value)}
          onKeyDown={(e) => {
            const i = options.findIndex((x) => x.value === value);
            const from = i < 0 ? idx : i;
            let next: number | null = null;
            if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (from + 1) % n;
            else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (from - 1 + n) % n;
            else if (e.key === 'Home') next = 0;
            else if (e.key === 'End') next = n - 1;
            if (next === null) return;
            e.preventDefault();
            // 先移焦點再選取：tabIndex=-1 的按鈕也能用程式聚焦，重新繪製後它的 tabIndex 會變成 0
            refs.current[next]?.focus();
            if (options[next]!.value !== value) onChange(options[next]!.value);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
