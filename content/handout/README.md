# 講義題庫（期中考苦練）

這個資料夾是陳彥宏老師「財務報表」講義的練習題原文，經老師同意（期中考三份講義 2026-11-04、期末考十八份講義 2026-11-28）收錄在網站的考試苦練區（`/exam/` 是題庫選擇頁，期中考在 `/exam/midterm/`、期末考在 `/exam/final/`）。它不是原創內容，不在 CC BY-SA 4.0 的範圍內，標示「經陳彥宏老師授權使用」；重用前要另外取得老師同意。做法與理由見 `docs/plan/08-content-admin.md` 的「講義題庫」一節與 `docs/plan/14-open-questions.md` 第 5.2 節。

題庫可以有好幾個（2026-11-29 起）：`banks.json` 列出題庫 ID 與順序，每個題庫一個資料夾 `content/handout/<題庫 ID>/`。目前有 `midterm`（期中考三份講義）與 `final`（期末考 18 份講義，加上 2026-11-30 起的 11 月 12 日期中考 A、B 兩份考卷，`source: "csv"`、`skipRoles`、自成一類「期中考複習」）；期末考 `final` 當初分批加入（依老師交代只收解讀類型的題，用下面的 `defaultReason` 與 `keep`）。題庫 ID 只能小寫字母開頭、含小寫字母與數字，而且不能用網址 `/exam/` 底下已經有的字（`all`、`wrong`、`unsure`、`teacher`、`mock`、`list`、`browse`、`history`，以及 `d1`、`d2s3` 這種講義或段的 ID）。

| 檔案 | 內容 | 怎麼改 |
| --- | --- | --- |
| `banks.json` | 題庫清單：有順序、不重複；每個 ID 要有對應的資料夾，沒列的資料夾會被 `content:check` 擋下 | 手改；新題庫先加這裡再建資料夾 |
| `<題庫>/decks.json` | 講義的編號、標題、檔名與來源（`source` 省略是 pptx，`csv` 是老師在 iClass 用的 CSV），各段（pptx 講義有投影片範圍，CSV 講義沒有，題目依「類別」欄對上段的 `title`），人工排除與請老師確認的清單（只能指到 pptx 講義），以及可選的 `defaultReason`（整份題庫的預設原因）與各講義的 `keep`（保留清單，見下面） | 手改；改完重抽或重新匯入 |
| `<題庫>/ids.json` | 題目 ID（`hq_` 加 8 碼）的對照表：pptx 講義的鍵是投影片（`d2:48`），CSV 講義的鍵是題目文字的雜湊（`d4:k3f9a1c2b7d4e`）；ID 永不改變，而且跨題庫不重複 | 工具維護，不手改 |
| `<題庫>/questions.json` | 題目本身：題幹（情境、問題）、選項（講義的練習題三個，CSV 的題 2 到 5 個）、解答字母、解析，逐字照原文；`rev` 與 `answerRev` 由工具依文字與答案的差異遞增；`id` 等於題庫 ID | 工具產生，不手改 |
| `<題庫>/formula-links.json` | 會計公式（`content/formulas/`）的講義對照（2026-11-07，可選）：每條公式在講義裡說明的投影片（公式頁的「講義出處」）與相關的講義題，分三種關係（`formula` 考公式的組成或關係、`numeric` 情境有數字可以驗算、`concept` 只考概念）。用 `deck` 與 `slide` 寫，建置時換成 `hq_` ID；指到不收錄的題或 CSV 講義會被 `content:check` 擋下。公式的原創說明不得寫頁碼，出處只能寫在這裡。好幾個題庫時公式頁只用有對照檔的那一個 | 手改；改完跑 `pnpm content:check` |

排除原因（`exclusions[].reason`）有六種，收不收、問老師頁列不列、`note` 要不要寫都由 `packages/content-schema` 的 `HANDOUT_EXCLUSION_RULES` 這張表決定：

| reason | 意思 | 收錄 | 問老師頁 | note |
| --- | --- | --- | --- | --- |
| `conflicting_answer` | 兩份講義答案不同 | 不收 | 列 | 必填 |
| `explanation_issue` | 解析有錯字或和公式不合 | 不收 | 列 | 必填 |
| `check` | 照收，但請老師確認 | 收 | 列 | 必填 |
| `disputed` | 題目或答案有疑義 | 不收 | 列 | 必填 |
| `ratio` | 考的是指標計算，不在這個題庫的範圍 | 不收 | 列 | 可省略 |
| `other_type` | 不是這個題庫收的題型 | 不收 | 列 | 可省略 |
| `teacher_declined` | 問過老師、老師回覆不收 | 不收 | 不列 | 必填 |

`note` 是給老師的那一頁會顯示的文字（「我的想法」）：寫我讀到什麼、哪裡沒有把握、想請教什麼，用請教的語氣；收不收由 reason 決定，note 裡不寫「我先不收」「題目照收」。

`defaultReason` 與 `keep`：一份講義裡大多數題都不收、只挑幾題時，在 `decks.json` 設 `defaultReason`（只能是不收的原因），再在每份講義的 `keep` 列出要收的題目投影片。抽題時，不在 `keep`、也沒有個別排除的題一律套 `defaultReason`（不帶 note）；`keep` 裡的題若同時在 `exclusions`，原因只能是 `check`。期中題庫沒有設這兩個欄位，所有題照舊依 `exclusions` 決定。

重抽 pptx 講義：pptx 原檔只在本機的 `references/handouts/`（永不 commit），執行 `pnpm handout:extract`（或 `--bank <題庫 ID>`、`--src <講義資料夾>`）；報告在 `.local-reports/handout/<題庫>/report.md`。加 `--sheet` 會另外輸出 `.local-reports/handout/<題庫>/classify.md`，每題一列（講義、投影片、topic、問題第一行、目前狀態、note），給人決定 `keep` 與原因用；`--dry-run` 時也會寫。CSV 講義的題原樣保留。

匯入 CSV 講義（2026-11-08）：老師給的 CSV 是 iClass（ee-class 3.0）「線上測驗匯入」第 4 版格式；先在 `<題庫>/decks.json` 加一份 `source: "csv"` 的講義，CSV 放在同一個講義資料夾，執行 `pnpm handout:import --src <講義資料夾>`（`--bank <題庫 ID>` 選題庫，`--dry-run` 只看報告不寫檔）。只收是非與單選，其他題型略過並列在報告；任何一列有錯就整個不寫，錯誤表格另存 `.local-reports/handout/<題庫>/import-report.json`。pptx 講義的題原樣保留。

`pnpm content:check` 會檢查每個題庫的三個檔案一致、對照檔正確，以及跨題庫的 `hq_` ID 不重複；`pnpm content:build` 把每個題庫收錄的題依講義分檔（`handout_<題庫>_<講義>`）、不收與請老師確認的題另成審核檔（`handout_<題庫>_review`，老師審核頁 `/exam/teacher/` 用）。
