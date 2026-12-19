# Context Monitor 詳細使用指南、運作原理與疑難排解（`v3.5.1`）

[← 概覽與快速開始](./README.md) | [English Technical Guide](../HOW_IT_WORKS.md) | [Tiếng Việt](../vi/HUONG_DAN_CHI_TIET.md)

本指南以清晰且具技術準確度的方式，說明 **Context Monitor** 如何在 Google Antigravity 內部讀取與計算 Token、四大介面區塊的完整操作說明、15 語言自動同步系統，以及常見狀況的排除步驟。

---

## 1. Token 精確讀取與計算機制

Context Monitor **不監聽網路封包**、**不介入 API 連線**，也**不會在背景呼叫 AI 模型**。本外掛作為純本機唯讀觀察者，只讀取 Google Antigravity 已寫入本機磁碟的結構化紀錄檔（`transcript.jsonl`）：

1. **嚴格的 3 目錄唯讀範圍與 `realpathSync` 邊界驗證：**
   - 僅存取 Google Antigravity 的三個本機紀錄根目錄：
     - `~/.gemini/antigravity/brain/`（Antigravity App）
     - `~/.gemini/antigravity-ide/brain/`（Antigravity IDE）
     - `~/.gemini/antigravity-cli/brain/`（Antigravity CLI）
   - 優先讀取體積精簡 2–3 倍的 `transcript.jsonl`（僅於缺檔時回退至 `transcript_full.jsonl`）。
   - 每次讀取皆會針對**最終解析出的實體檔案路徑**執行 `fs.realpathSync()` 邊界檢查；凡指向這三個根目錄以外的符號連結（symlink）或 Windows 連接點（junction）一律拒絕。
2. **高效率增量位元組偏移解析器（Incremental Byte-Offset Parser）：**
   - 長時間對話紀錄可能累積達數千列（如 8.6 MB / 14,000 列）。常駐 MCP 與 IDE 行程中的 `parseTranscriptCached` 會以 `(mtimeMs, size, ino)` 及尾段/中段指紋快取解析結果，並記住上次已提交的換行位元組偏移量。
   - 每 2 秒輪詢時，檔案未異動即直接命中熱快取（`~3.5–4.7 ms`）；若 Antigravity 附加了新輪次，解析器只會跳轉至檔案尾端並解碼新附加位元組（`~4.1–6.4 ms`）。若檔案遭截斷或原地重寫，快取會自動偵測不符並改以乾淨的全量解析重建。
3. **上下文佔用與快取命中率精確公式（`PLANNER_RESPONSE`）：**
   - 尋找最近一筆上下文大於 `0` 的有效 `PLANNER_RESPONSE` 步驟（略過短暫的 `0` Token 錯誤或傳輸中步驟，避免進度條閃爍歸零）：
     - **目前上下文實際佔用量：** `currentContextTokens = input_tokens + cache_read_tokens`
     - **提示詞快取命中率：** `(cache_read_tokens / currentContextTokens) × 100%`
     - **已用百分比：** `(currentContextTokens / 有效上限) × 100%`
   - `analyzeConversation()` 維持 100% 純唯讀，輪詢時**零磁碟寫入**、**零 AI Token 消耗**。
4. **總和精確對齊之分類拆解與 `CHECKPOINT` 週期重置：**
   - 靜態環境開銷（依 1:1 實測並受限於 Antigravity `20K` 預算的 `GEMINI.md` / `AGENTS.md` / `.agents/rules/` 檔案，加上 `Skills`、`自訂代理`、`系統提示詞` 與 `MCP` 結構定義）維持原始值不縮放。
   - 動態對話類別（`對話訊息`、`MCP 工具`、`系統工具`、`Checkpoint 壓縮摘要`、`距上次更新增量`）依比例平滑對齊，使全部已佔用項目加總後在整數層級精確等於 `currentContextTokens`。
   - 使用原生模型上限（未設自訂閾值）時，會顯示 **8% 壓縮預留緩衝（`壓縮預留緩衝`）** 並以剩餘空間為上限，確保堆疊條永不超出 `100%`。
   - 當原生 `CHECKPOINT` 事件寫入後，動態累加器立即歸零並進入新週期；在新週期首筆有效模型回覆抵達前，系統會啟用 `awaitingPostCheckpoint` 保護旗標，避免壓縮前的舊高點觸發誤報。

---

## 2. 介面四大區塊完整說明

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Context Monitor 側邊面板深色與淺色完整介面" width="100%" />
</p>

### 區塊 1 — 環境與本機滾動統計（`環境`）
- **Meta Mind 標誌與隔離狀態：** **`🔒 僅此對話`** 標籤表示此側邊面板已鎖定於目前對話視窗，絕不會被其他專案的對話切換干擾；若切換為自動跟隨，則顯示 **`所有專案`**。
- **語言選擇器（`EN ▾` / `ZH-TW ▾`）：** 點擊或使用鍵盤方向鍵即可於 `自動（同步 Antigravity）` 與 15 種語言間即時切換，設定會同步套用於 App、IDE 與 CLI。
- **`⚡ Orchestrator` 卡片：** 當 Antigravity 採用多模型協作編排（`Planner → Executor`）時自動出現，呈現交接次數、各角色輪次與共享上下文上限。
- **`本機用量統計（所有專案）`（近 7 天 & 近 5 小時）：** 彙總本機所有專案的工作階段紀錄 Token（`新輸入 + 輸出` 及快取讀取），可展開 **`依專案與模型分佈`**。*（透明聲明：此為本機紀錄檔統計加總，並非 Google AI 官方帳號 `%` 配額；帳號配額請以聊天視窗內的 **Usage** 為準。）*
- **兩個便利開關：**
  - `在對話中顯示 Token 列`：在目前對話串中插入單列精簡狀態條，不送往模型（消耗 **`0` Token**）。
  - `新對話時自動開啟`：全域開關，在 Antigravity App 中所有專案的新對話第 1 輪自動展開側邊面板（自動略過 Subagent 與 `/swarm` 工作代理）。

### 區塊 2 — Subagent 與 `/swarm` 協作隊面板（`Subagent 協作隊（此對話）`）
- 僅在目前對話啟動子代理或 `/swarm` 時顯示，與其他專案完全隔離。
- 直接讀取目前對話目錄下的 `.system_generated/swarm/members.json`、`.system_generated/subagents/*.json` 及各子代理紀錄檔。
- 顯示每位成員的即時狀態（`執行中` / `等待中` / `已完成` / `已停止`）、角色與最新動作、模型、輪次、經過時間、獨立上下文進度條，以及子代理與團隊總計用量。
- **零干擾豁免保證：** 在檢查對話訊息前即驗證父子註冊關係，確保所有 Subagent 與 `/swarm` 工作代理永不被使用者閾值暫停或中斷。

### 區塊 3 — 目前對話上下文儀表板（`目前對話上下文`）
- **多色進度條與成長速度預測（`+X/輪 · 約 N 輪達壓縮`）：** 根據本週期近期步驟的中位數平滑成長速率，估算距離設定閾值或原生壓縮約剩餘幾輪。
- **預警/暫停閾值與達到閾值時策略（`預警/暫停閾值` & `達到閾值時`）：**
  - 每個對話視窗皆可個別設定閾值與動作，亦可點擊 **`設為新對話預設`** 儲存為未來新對話的預設值。
  - 預設模式為 **`精簡提示並建議 /compact（不自動壓縮）`**（`auto_compact`）：僅溫和提醒模型精簡回覆，**絕不鎖死對話**。
  - 可選模式 **`達到閾值時自動暫停迴圈`**（`pause_at_limit`）：僅於代理內部工具迴圈（`invocationNum >= 1`）觸發暫停，每個壓縮週期僅觸發 1 次，**絕不攔截**您親自送出的訊息（`invocationNum === 0`）。
- **三張關鍵 KPI 卡片：** `新輸入`（上一輪未命中快取的新增 Token）、`快取讀取`（上一輪命中量、命中率與工作階段均值，附快取驟降警示）以及 `輸出（此對話）`（上一輪輸出與此對話累計輸出）。
- **`複製 /compact 並繼續` 與 `Compact /停止`：**
  - 點擊 **`複製 /compact 並繼續`** 會將精確 8 字元的 `/compact`（不含尾端空白）複製至剪貼簿，並啟用 15 分鐘有效的一次性續跑旗標。貼上（Windows/Linux 按 `Ctrl+V`，macOS 按 `⌘V`）到聊天框後，按 `Enter` 選取藍色 `compact` 標籤，再按 `Enter` 送出即可執行原生 `CHECKPOINT` 壓縮；壓縮結束後 `Stop` Hook 會自動指示 AI 接續未完成的任務。
  - 點擊 **`Compact /停止`** 則複製 `/compact` 並解除自動續跑旗標（壓縮完成後暫停等候您的指示）。

### 區塊 4 — 8 項深度診斷抽屜

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor 全部 8 項深度診斷抽屜展開畫面" width="460" />
</p>

1. **最耗 Token 的步驟：** 顯示本週期增量最大的前 5 個步驟及對應原因（讀取檔案、執行指令或編輯操作）。
2. **MCP 工具：** 列出目前啟用的 MCP 伺服器及其載入模式（`預載入` 或 `按需載入`）。
3. **記憶 / Rules 檔案：** 逐檔列出 `GEMINI.md`、`AGENTS.md`、`.agents/rules/` 的實際 Token 用量與 `20K` 預算對照（含截斷標記）。
4. **已偵測 Skills：** 顯示已載入中繼資料的 Skills 清單。
5. **自訂代理：** 顯示工作區內偵測到的自訂代理定義。
6. **壓縮紀錄（Checkpoint）：** 記錄歷次壓縮前後的上下文變化（`壓縮前 → 壓縮後`）。
7. **依模型輪次成長曲線：** 以圖表呈現近期模型輪次的上下文成長趨勢與工具呼叫。
8. **閾值觸發紀錄（此對話）：** 僅記錄此對話視窗觸發過的提醒或暫停事件。

---

## 3. 15 語言自動同步系統與優先順序

<p align="center">
  <img src="../assets/widget-multilingual-showcase.png" alt="Context Monitor 15 語言選單與多語言介面展示" width="100%" />
</p>

全部 15 套語言包均封裝於零相依模組 `plugin/lib/i18n.mjs`，並由 **App 側邊面板**、**IDE 狀態列與側邊欄**、**對話內狀態列**、**閾值警示**、**`/compact` 續跑提示**、**`/context` 摘要**、**複製報告**與 **終端機 CLI（`--lang`）** 一致共用。

語系解析嚴格依下列 4 層優先順序判定：
1. **明確 CLI 旗標：** 執行終端機 CLI 時傳入的 `--lang <代碼>`（例如 `--lang zh-TW`）。
2. **已儲存的使用者偏好：** 於標題列語言選單手動選擇並寫入 `prefs.json` 的語系代碼。
3. **`Auto` 自動同步模式（預設）：** 自動讀取 Antigravity App 的 `hostContext.locale` 或 Antigravity IDE 的 `vscode.env.language`，並正規化 BCP-47 標籤（`zh-TW` / `zh-HK` / `zh-MO` / `zh-Hant` 對應至 `zh-TW`，其餘 `zh*` 對應至 `zh-CN`）。
4. **預設回退語言：** 遇未支援語系時自動回退至 **English (`EN`)**。

數值格式規則：越南文（`VI`）使用逗號小數與 `N / Tr / Tỷ`；其餘 14 種語言（含 `ZH-TW`）統一採用小數點與國際通用精簡單位 **`K / M / B`**，而工具提示中的精確整數則依各語系原生 `Intl.NumberFormat`（`zh-TW`）呈現。

---

## 4. 常見問題與疑難排解（Troubleshooting）

### 1. 更新外掛後，側邊面板仍停留在舊版畫面
- **原因：** 當側邊面板分頁維持開啟時，Antigravity 會快取已載入的 `ui.html`。
- **解決方式：** 點擊 **Context Monitor** 分頁上的 **`×`** 關閉分頁，再於對話中輸入 `/context`（或點擊 **`+` → Context Monitor**）即可載入最新介面。

### 2. macOS 出現 `node: command not found`
- **原因：** 從 Finder、Dock 或 Spotlight 啟動的 macOS 圖形介面應用程式僅帶有最精簡 `PATH`（`/usr/bin:/bin:/usr/sbin:/sbin`），不含 Homebrew、`nvm`、`fnm`、`volta`、`mise` 或 `asdf` 路徑。
- **解決方式：** 請務必透過 `node "./install.mjs"` 安裝（避免直接手動複製 `plugin/`）。安裝程式會自動建立 `bin/run-node.sh` 啟動器並綁定已驗證的 Node.js 18+ 路徑。

### 3. Antigravity IDE 找不到狀態列或側邊欄圖示
- **方式 1：** 開啟指令面板（Windows/Linux 按 `Ctrl+Shift+P`，macOS 按 `Cmd+Shift+P`），執行 **Developer: Reload Window**。
- **方式 2：** 確認 **View → Appearance → Status Bar** 已開啟。
- **方式 3（手動安裝 `.vsix`）：** 前往 **Extensions → `...` → Install from VSIX...**，選取 `ide-extension/dist/context-monitor-ide.vsix` 並重新載入視窗。

### 4. 以 `+ → Context Monitor` 開啟面板時顯示了其他專案的對話
- **原因：** 透過 `+` 手動開啟時，Antigravity 不會傳入 `conversationId`。
- **解決方式：** 自 `v3.5.0` 起，系統會偵測無綁定啟動（`bindingSource: 'fallback'`），不會誤鎖至其他專案對話，而是自動切換為 `自動跟隨最新活躍對話` 並預載近期對話清單。您可直接於上方下拉選單點選目標對話，或在聊天室輸入 `/context` 立即鎖定。

### 5. 送出新對話第 1 輪時視窗最小化，面板未能自動開啟
- **原因：** Antigravity 視窗最小化至工作列或 Dock 期間，宿主會略過自動開啟側邊面板的請求。
- **自動恢復機制：** 當面板首次於 `aux_pane` 成功掛載時，會寫入一次性時間戳記 `panelConnectedAt`。若該值尚未記錄，`hooks/track-context.mjs` 會依漸進退避間隔（`30s → 60s → 2m → 4m → 8m`）自動靜默重試，上限為單輪內 6 次 / 總使用者輪次 8 次；一旦成功掛載即永久停止重試。若短對話於視窗最小化期間已結束或超過 8 次上限，直接輸入 `/context` 或點擊 **`+` → Context Monitor** 即可開啟。

### 6. 回報問題前的終端機快速診斷指令
若需提交 GitHub Issue、寄信至 **<contact@metamind.vip>** 或透過 Telegram（[https://t.me/metamindvip](https://t.me/metamindvip)）聯繫，請執行以下指令並附上輸出（輸出已移除敏感資訊）：

- **macOS / Linux (Bash):**
  ```bash
  node -v
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang zh-TW
  ```
- **Windows (PowerShell):**
  ```powershell
  node -v
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang zh-TW
  ```

### 7. 解除安裝與狀態目錄速查
- **狀態目錄優先順序：** 1) `CONTEXT_MONITOR_STATE_DIR` → 2) 宿主 `PLUGIN_DATA` / `ANTIGRAVITY_PLUGIN_DATA`（通常為 `~/.gemini/antigravity/plugin_data/context-monitor/`）→ 3) `~/.gemini/config/context-monitor-state/`。
- **預設解除安裝**（Bash：`node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"`；PowerShell：`node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"`）會移除 App 外掛與偵測到的預設 IDE 擴充功能，**保留**外部狀態目錄，並將舊版 `.state/` 經 SHA-256 驗證安全遷移（若遇檔案衝突、鎖定或複製失敗則回傳非零結束碼並原封不動保留原始檔案）。
- **`--dry-run`** 執行完全一致的歸屬驗證、自訂目標範圍檢查與舊 `.state/` 衝突檢查，且不更動任何檔案。
- **`--remove-data`** 僅刪除目前解析出的**單一**外掛專屬狀態目錄與被移除外掛內的舊 `.state/`，並印出未刪除之另一份宿主/共用鏡像路徑。搭配 `--keep-prefs` 可先備份並驗證 JSON 與 SHA-256 回讀一致性，備份失敗則中止且不刪除任何檔案。
- **自訂目標**（`--target` / `--ide-ext-dir`）僅影響該安裝本身，且預設拒絕 `--remove-data`，除非 `CONTEXT_MONITOR_STATE_DIR` 解析至不與共用狀態、宿主 plugin-data、受保護目錄、符號連結或外部檔案重疊的專屬目錄。
