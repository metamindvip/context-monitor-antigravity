# Context Monitor for Google Antigravity (`v3.5.0`) — Meta Mind 出品

[English](../../README.md) | [Tiếng Việt](../../README.vi.md) | [简体中文](../zh-CN/README.md) | **繁體中文** | [日本語](../ja/README.md) | [한국어](../ko/README.md) | [Español](../es/README.md) | [Français](../fr/README.md) | [Deutsch](../de/README.md) | [Português](../pt/README.md) | [Italiano](../it/README.md) | [Polski](../pl/README.md) | [Bahasa Indonesia](../id/README.md) | [ไทย](../th/README.md) | [हिन्दी](../hi/README.md)

[![版本](https://img.shields.io/badge/version-3.5.0-4f8ff7)](../../CHANGELOG.md)
[![Google Antigravity](https://img.shields.io/badge/Google%20Antigravity-Plugin%20%2B%20MCP%20App%20(SEP--1865)-34a853)](./GUIDE.md)
[![多語言](https://img.shields.io/badge/languages-15%20packs%20%2B%20Auto--Sync-9b72f2)](./GUIDE.md)
[![跨平台](https://img.shields.io/badge/platforms-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-52525b)](#安裝與解除安裝)
[![隱私保護](https://img.shields.io/badge/privacy-local--only%20%C2%B7%20zero%20telemetry-16794b)](../../PRIVACY.md)
[![授權條款](https://img.shields.io/badge/license-PolyForm--Noncommercial--1.0.0-e87d35)](../../LICENSE)

> **作者：** David Pham · **品牌：** [Meta Mind](https://metamind.vip) · **聯絡信箱：** <contact@metamind.vip> · **Telegram：** [t.me/metamindvip](https://t.me/metamindvip) · **授權條款：** [PolyForm Noncommercial License 1.0.0](../../LICENSE)

專為 **Google Antigravity App**、**Antigravity IDE**、**Antigravity CLI** 與 **終端機 CLI** 打造的**即時**、**15 種語言**、**零 `npm` 安裝**、**純本機零遙測**上下文視窗、提示詞快取（Prompt Cache）與 `/swarm` 多代理 Token 監控工具，完整支援 Windows、macOS 與 Linux。

[核心功能](#核心功能) · [運作原理](#運作原理) · [多語言系統](#多語言系統) · [安裝與解除安裝](#安裝與解除安裝) · [終端機CLI模式](#終端機cli模式) · [平台邊界與隱私](#平台邊界與隱私) · [從原始碼建置與貢獻](#從原始碼建置與貢獻) · [維護者與授權聲明](#維護者與授權聲明)

---

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Context Monitor for Google Antigravity — 深色與淺色主題完整側邊面板介面" width="100%" />
</p>
<p align="center">
  <em>直接由 <code>plugin/server/ui.html</code> 繪製的 2× Retina 完整無裁切畫面 — 檢視原始解析度截圖：<a href="../assets/widget-full-dark.png">深色主題完整圖</a> · <a href="../assets/widget-full-light.png">淺色主題完整圖</a> · <a href="../assets/widget-diagnostics-expanded.png">深度診斷展開圖</a>。</em>
</p>

---

## 單一核心，橫跨四大介面

Context Monitor 隨附預先建置的零外部相依執行套件，四大介面共用同一套分析核心（`lib/analyzer.mjs`）、15 語言詞典（`lib/i18n.mjs`）、單一檔案介面（`ui.html`）與統一本機狀態目錄：

| 使用介面 | 提供的功能體驗 | 額外 AI Token 消耗 |
|---|---|---|
| **Antigravity App** | 互動式側邊面板（`aux_pane`）與全域側邊欄 MCP App（`context-monitor_cm`）、新對話第 1 輪自動開啟（含視窗最小化自動恢復）、可選零消耗對話內進度列、`複製 /compact 並繼續` 與 `/context` 斜線指令。 | 每 2 秒介面輪詢與對話內狀態列皆為 **`0` token** |
| **Antigravity IDE** | 原生 IDE 擴充功能（支援解壓安裝與獨立 `.vsix` 安裝）：常駐狀態列（如 `64.1% · 328.4K/512K`，依閾值高亮警示）、多語言側邊欄面板、Remote SSH/WSL 路徑感知對應與受限模式（Restricted Mode）支援。 | **`0` token** |
| **Antigravity CLI (`agy`)** | 遵循 SEP-1865 能力閘控的唯讀工具 `open_context_monitor`（對純文字用戶端自動隱藏並拒絕僅限介面呼叫的變更工具）、`/context` 技能與生命週期 Hook。 | 僅於呼叫時回傳精簡的 10 欄位數值摘要 |
| **終端機 CLI (`cli.mjs`)** | 獨立即時終端機儀表板與持續監視工具（`--watch`、`--oneline`、`--list`、`--json`），適用 PowerShell、Windows Terminal、macOS Terminal/iTerm2 與 Linux/tmux。 | **`0` token** |

---

## 核心功能

- **精確即時 Token 遙測與增量位元組偏移解析：** 直接讀取 Antigravity 本機 `transcript.jsonl` 中的 `input_tokens`、`cache_read_tokens`、`output_tokens` 與 `CHECKPOINT` 紀錄。常駐 MCP 與 IDE 行程只會解析檔案末尾新附加的位元組增量（在 8.6 MB / 14,000 列測試紀錄檔上實測約 `4.1–6.4 ms`）。
- **15 種語言與自動同步：** 預設採用 `Auto` 模式（自動同步 Antigravity App 或 IDE 介面語言，未對應語系時回退至 **English**），標題列附有符合 WAI-ARIA 鍵盤無障礙規範的語言選單（`EN ▾` / `ZH-TW ▾`）。國際通用語系使用 `K / M / B` 與小數點，越南語則自動切換為 `N / Tr / Tỷ`。
- **總和精確對齊的分類明細與 `CHECKPOINT` 週期重置：** 多色堆疊進度條與各類別明細（`對話訊息`、`MCP 工具`、`系統工具`、`Checkpoint 壓縮摘要`、`系統提示詞`、`Skills`、`自訂代理`、`記憶 / Rules 檔案`、`距上次更新增量`、`8% 壓縮預留緩衝`、`剩餘可用空間`）在整數層級嚴格加總為目前上下文總量，並在觸發 `CHECKPOINT` 時自動歸零動態計數器。
- **即時 Subagent 與 `/swarm` 協作指揮中心：** 直接讀取 `.system_generated/swarm/members.json`、`.system_generated/subagents/*.json` 與各子代理紀錄，即時呈現 `執行中` / `等待中` / `已完成` / `已停止` 狀態、個別上下文進度條、目前工作內容與團隊總消耗量，並對所有子代理與 `/swarm` 工作代理提供閾值豁免，絕不因使用者閾值誤中斷背景任務。
- **通用模型辨識與 Orchestrator 偵測：** 自動正規化模型名稱（如 `Gemini 4 Neon (XHigh)`、`GPT-5.4`、`Claude` 與未來新型號）並套用實測校準視窗上限（`512K`、`1M`、`400K`、`200K`），僅在實測值大於 `1.18×` 時自適應擴充上限，並完整追蹤 **Orchestrator**（`Planner → Executor`）多模型交接。
- **深度診斷工具組：** 提供消耗速率與壓縮倒數預測（`約 N 輪達壓縮`）、**最耗 Token 的步驟**（標示觸發的讀檔或指令來源）、**提示詞快取健康度**與快取驟降診斷、本機 **近 5 小時 / 近 7 天滾動用量**（依專案與模型分類），以及 **環境檢查器**（MCP 伺服器、Rules 20K 預算、Skills、自訂代理、壓縮紀錄、輪次成長曲線、閾值觸發紀錄）。
- **新對話首輪自動開啟與最小化恢復：** 在 Antigravity App 的每個新主對話第 1 輪靜默開啟側邊面板（自動略過 IDE、CLI、Subagent、`/swarm` 工作代理與明確執行 `/context` 的情境）。若傳送第 1 輪時視窗處於最小化狀態，會以漸進退避間隔最多重試 8 次；面板一旦掛載成功即永久停止重試，完整尊重您手動點擊 `×` 關閉面板的意圖。
- **智慧 `複製 /compact 並繼續` 與 `Stop` Hook：** 精確複製 8 字元的 `/compact`（**結尾不含多餘空白**），貼上輸入框立即喚出 Antigravity 原生藍色 `compact` 指令標籤（`Enter` 選取 → `Enter` 觸發原生 `CHECKPOINT` 壓縮），同時為目前對話啟用 15 分鐘有效的一次性 `Stop` Hook，在壓縮完成後自動指示 AI 接續手邊工作。
- **多視窗與多對話嚴格隔離：** 每個開啟的對話視窗皆獨立鎖定自身對話（`僅此對話`），保有各自專屬的 `prefs.json` 覆寫設定、`conv/<id>.json` 狀態檔與跨行程檔案鎖（`withStateLock`）。若透過 `+ → Context Monitor` 手動開啟（宿主未傳入對話 ID），系統會偵測為 `bindingSource: 'fallback'` 並切換至 `自動跟隨最新活躍對話`，避免誤鎖到其他專案視窗。
- **WCAG-AA 深色、淺色與高對比主題：** 自動同步宿主佈景主題，在深色、淺色、高對比與 Forced-Colors 模式下皆維持 `>= 4.5:1` 對比度，具備雙主題 **Meta Mind** 品牌標誌，並針對 `220–360px` 窄側邊面板最佳化，不產生水平捲軸。

---

## 運作原理

Context Monitor 完全在您的本機裝置運作，嚴格劃分**純唯讀分析**與**最小化本機設定儲存**。完整技術細節與介面導覽請參閱 [繁體中文詳細使用指南與疑難排解](./GUIDE.md)、[英文技術原理指南](../HOW_IT_WORKS.md)、[系統架構說明](../ARCHITECTURE.md) 與 [資料契約與 Schema](../DATA_CONTRACTS.md)。

```mermaid
flowchart TB
  subgraph Host["Google Antigravity (App · IDE · CLI)"]
    CHAT["對話視窗與 Subagent / Swarm"]
    PANEL["App 側邊面板 / IDE 側邊欄 / 終端機 CLI"]
  end

  subgraph Brain["本機唯讀紀錄與工作區檔案"]
    TR["~/.gemini/antigravity*/brain/<id>/.system_generated/logs/transcript.jsonl"]
    SW["swarm/members.json 與 subagents/*.json"]
    ENV["Rules (GEMINI.md / AGENTS.md)、Skills、Agents、MCP 設定"]
  end

  subgraph Plugin["Context Monitor 引擎 (純本機 · 零遙測)"]
    AN["lib/analyzer.mjs\n(純唯讀增量解析器 + 15 語言 i18n)"]
    MCP["server/mcp-server.bundle.mjs\n(SEP-1865 MCP App · 嚴格 CSP · 10 欄位模型白名單)"]
    HK["hooks/track-context.mjs\n(SessionStart · PreInvocation · PostInvocation · Stop)"]
    ST["統一本機狀態 ($PLUGIN_DATA ↔ ~/.gemini/config/context-monitor-state/)\nprefs.json · active.json · guard-history.json · conv/<id>.json"]
  end

  CHAT -- "生命週期事件" --> HK
  PANEL <-- "JSON-RPC / Webview 橋接 (0 AI Token)" --> MCP
  MCP --> AN
  HK --> AN
  AN -- "唯讀存取 (realpathSync 路徑邊界檢查)" --> TR & SW & ENV
  HK -- "具檔案鎖的原子寫入" --> ST
  MCP -- "僅寫入偏好 / 閾值保護 / 續跑旗標" --> ST
```

### 核心運作步驟

1. **精確上下文量測（`PLANNER_RESPONSE`）：**
   - Antigravity 會將每輪模型互動寫入本機 JSONL 紀錄檔，範圍嚴格限定於 `~/.gemini/antigravity/brain/`、`~/.gemini/antigravity-ide/brain/` 與 `~/.gemini/antigravity-cli/brain/`。引擎會對**最終解析出的實體檔案**執行 `realpathSync` 邊界包含檢查，直接拒絕跳脫至這三個目錄之外的符號連結或 Windows 連接點（junction）。
   - 目前上下文視窗佔用直接取自最近一筆非零的 `PLANNER_RESPONSE` 步驟：
     `currentContextTokens = input_tokens + cache_read_tokens`
   - `analyzeConversation()` 維持 100% 純唯讀：活躍狀態每 2 秒（背景每 8 秒）更新畫面時**零磁碟寫入**、**零模型呼叫**。

2. **總和精確對齊的分類明細與 `CHECKPOINT` 週期感知：**
   - 靜態環境開銷（依 1:1 實測並受限於 Antigravity `20K` 預算的 `Rules`，以及 `Skills`、`自訂代理`、`系統提示詞`、`MCP` 結構定義）維持原始值不縮放。
   - 動態對話分類（`對話訊息`、`MCP 工具`、`系統工具`、`Checkpoint 壓縮摘要`、`距上次更新增量`）依比例對齊，使所有活躍項目加總至整數位精確等於 `currentContextTokens`。
   - 當原生 `CHECKPOINT` 壓縮完成時，動態累加器隨即重置並進入 `awaitingPostCheckpoint` 等待狀態，直到新週期收到第一筆有效模型量測值後才恢復閾值判斷，防止舊週期高點造成誤報。

3. **相容 Antigravity 輸入框的智慧 `/compact` 續跑機制：**
   - 在 Antigravity App 輸入框中，唯有透過藍色原生斜線指令選單點選 `/compact` 才會觸發原生 `CHECKPOINT` 壓縮（貼上帶有尾端空白的 `/compact ` 或 `/compact <指令>` 只會當作一般文字送出，不會觸發壓縮）。
   - 點擊 **`複製 /compact 並繼續`** 會複製精確的 8 字元 **`/compact`**（無尾端空白），貼上後立即展開藍色 `compact` 候選標籤（按 `Enter` 選取 → 再按 `Enter` 送出壓縮），並同步呼叫僅限介面使用的 `app_set_compact_continue`，在 `conv/<id>.json` 中寫入 15 分鐘有效的一次性續跑旗標。壓縮結束且 Antigravity 觸發 `Stop` Hook 時，`hooks/track-context.mjs` 會原子消費該旗標並回傳在地化續跑指示。

4. **不鎖死對話的閾值保護與子代理豁免：**
   - 預設模式（`auto_compact`）僅注入精簡提示，提醒模型精簡回覆，絕不鎖定對話。
   - 可選的 `pause_at_limit` 模式只會於代理內部工具迴圈（`invocationNum >= 1`）觸發，且每個壓縮週期至多暫停一次——**絕不攔截**使用者親自輸入的訊息（`invocationNum === 0`），並**始終豁免**所有子代理與 `/swarm` 工作代理。

5. **單鍵展開 8 項深度診斷與環境檢查器：**

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor — 展開後的 8 項深度診斷與環境檢查器畫面" width="480" />
</p>

---

## 多語言系統

Context Monitor 在 `plugin/lib/i18n.mjs` 內建 **15 套零外部相依語言包**，支援自動同步宿主介面語系並於未對應語系時回退為英文：

<p align="center">
  <img src="../assets/widget-multilingual-showcase.png" alt="Context Monitor — 15 語言選擇器與英文、越南文、日文實機畫面" width="100%" />
</p>

1. **預設啟用 `Auto` 自動同步（`language: "auto"`）：**
   - 自動偵測 Antigravity App（`hostContext.locale`）或 Antigravity IDE（`vscode.env.language`）的介面語系，並正規化 BCP-47 標籤（例如 `zh-Hant-TW` / `zh-HK` / `zh-MO` → `zh-TW`，`zh-CN` / `zh-SG` → `zh-CN`，`pt-BR` → `pt`，`es-MX` → `es`），未對應語系則回退至 **English (`EN`)**。
2. **標題列一鍵切換與跨介面同步（`EN ▾` / `ZH-TW ▾`）：**
   - 遵循 WAI-ARIA `role="listbox"` 無障礙規範，完整支援方向鍵、`Home`、`End`、`Enter`、`Space` 與 `Escape` 鍵盤操作，並於畫面重繪時保留焦點。選擇結果會儲存至 `prefs.json`，在 **Antigravity App**、**Antigravity IDE** 與 **終端機 CLI** 之間雙向同步。
3. **跨介面在地化與數值單位格式：**
   - 側邊面板、IDE 狀態列與懸停提示、對話內狀態列、閾值警示、`/compact` 續跑提示、`/context` 摘要、**複製報告**與 `cli.mjs --lang` 全數共用同一份詞典。
   - 除越南文採用逗號小數與 `N / Tr / Tỷ`（`328,4 N`、`1,48 Tr`）外，包含繁體中文在內的其餘 14 種語言統一採用小數點與國際通用單位 **`K / M / B`**（`328.4K`、`1.48M`、`64.1%`）。

| 代碼 | 語言名稱 | 語系 (`Intl`) | Token 單位 | 代碼 | 語言名稱 | 語系 (`Intl`) | Token 單位 |
|---|---|---|---|---|---|---|---|
| `EN` | English *(預設)* | `en-US` | `K / M / B` | `PT` | Português (Brasil) | `pt-BR` | `K / M / B` |
| `VI` | Tiếng Việt | `vi-VN` | `N / Tr / Tỷ` | `HI` | हिन्दी | `hi-IN` | `K / M / B` |
| `ID` | Bahasa Indonesia | `id-ID` | `K / M / B` | `TH` | ไทย | `th-TH` | `K / M / B` |
| `DE` | Deutsch | `de-DE` | `K / M / B` | `JA` | 日本語 | `ja-JP` | `K / M / B` |
| `ES` | Español | `es-ES` | `K / M / B` | `ZH-CN` | 简体中文 | `zh-CN` | `K / M / B` |
| `FR` | Français | `fr-FR` | `K / M / B` | `ZH-TW` | **繁體中文** | `zh-TW` | `K / M / B` |
| `IT` | Italiano | `it-IT` | `K / M / B` | `KO` | 한국어 | `ko-KR` | `K / M / B` |
| `PL` | Polski | `pl-PL` | `K / M / B` | | | | |

---

## 平台邊界與隱私

Context Monitor 嚴格遵守 Google Antigravity 公開文件定義的外掛邊界（詳見 [平台邊界與實測經驗](../PLATFORM_BOUNDARIES.md) 與 [隱私權政策](../../PRIVACY.md)）：

| 功能項目 | 狀態 | 確切技術行為 |
|---|---|---|
| 即時精確上下文 Token、快取命中、輸出、`/swarm` 與子代理監控 | **完整支援** | 直接唯讀解析 Antigravity 寫入本機磁碟的 `transcript.jsonl`、`swarm/members.json` 與 `subagents/*.json`。 |
| 本機近 5 小時 / 近 7 天滾動用量（依專案與模型） | **完整支援** | 僅加總您本機裝置所保存的工作階段紀錄 Token 總量。 |
| Google AI 官方帳號 `% 每週 / 5 小時配額` | **絕不偽造** | 屬 Google 帳號私有資料，Antigravity 未開放公開 API。本工具絕不探測未公開之宿主端點；帳號配額請以聊天視窗原生 **Usage** 指示為準。 |
| 透過按鈕或 Hook 以程式觸發原生 `CHECKPOINT` 壓縮 | **App 平台不支援** | 實測證實在 Antigravity App 上無法以 `sendMessage` 或 Sidecar 觸發原生壓縮。因此採用 **複製 `/compact 並繼續`**（`Ctrl+V` / `⌘V` → `Enter` → `Enter`）搭配 15 分鐘一次性 `Stop` Hook 自動續跑。 |
| 對外網路連線、遙測或分析追蹤 | **零 (`0`)** | 零遠端伺服器連線；`_meta.ui.csp` 宣告全空允許清單（`connectDomains: []`、`resourceDomains: []`、`frameDomains: []`、`baseUriDomains: []`），建置期注入 SHA-256 獨立 CSP 且 Zod 啟用 `jitless: true`。頁尾的 **Meta Mind** Telegram（`https://t.me/metamindvip`）與 `metamind.vip` 連結僅在使用者主動點擊時才會由外部瀏覽器開啟。 |
| 模型可見資料最小化隱私邊界（`open_context_monitor`） | **嚴格執行** | 僅向大型語言模型回傳嚴格的 10 欄位數值白名單——過濾對話標題、原始提示詞、本機路徑、主機名稱、MCP 指令/URL 與其他工作階段資料。 |
| 修改 `~/.gemini/config/config.json` | **絕不修改** | Antigravity 會自動探索 `~/.gemini/config/plugins/context-monitor/`；本工具僅以唯讀方式檢查外掛是否停用。 |
| 閾值保護與背景工作代理安全 | **嚴格保障** | 絕不攔截使用者親自送出的訊息（`invocationNum === 0`），並一律豁免所有子代理與 `/swarm` 工作代理。 |

---

## 安裝與解除安裝

### 系統需求

- **一般使用者（預建置零 `npm` 執行套件）：** Google Antigravity 與 **Node.js 18+**（以 `node -v` 確認）。不需要執行 `npm install` 或任何建置工具。
- **從原始碼建置的貢獻者：** 需要 **Node.js 20+**（因 `@modelcontextprotocol/ext-apps@1.7.5` 宣告 `engines.node >= 20`）。

請先確認您的 Node.js 版本：

```bash
node -v
```

**預期結果：** 輸出 `v18.x.x` 或更新版本（例如 `v20.20.2` 或 `v22.24.0`）。

### 方式 1 — 從已複製的儲存庫或解壓縮資料夾安裝（推薦）

適用於任何本機 `git clone` 儲存庫或從 GitHub Releases 下載並解壓的壓縮檔，且完整支援路徑中含有空白字元的資料夾。

1. 開啟終端機並切換至儲存庫根目錄：
   - **macOS / Linux (Bash):**
     ```bash
     cd "/path/to/context-monitor"
     ```
   - **Windows (PowerShell):**
     ```powershell
     Set-Location "C:\path\to\context-monitor"
     ```
2. *（選用）* 在不寫入任何檔案的前提下預覽安裝檢查流程：
   ```bash
   node "./install.mjs" --dry-run
   ```
3. 執行零 `npm` 安裝腳本：
   - **macOS / Linux (Bash):**
     ```bash
     node "./install.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node ".\install.mjs"
     ```

**預期結果：** 安裝程式會先預檢目標路徑與 IDE 的 `extensions.json`，接著於暫存區驗證執行套件（檢查必要非空檔案、JS 語法、即時 stdio MCP `initialize` 與 `tools/list` 契約——純文字模式 `1` 項工具、MCP Apps UI 模式 `5` 項工具，以及 `resources/read` 與暫存 `server/ui.html` 的一致性）後才原子切換至 `~/.gemini/config/plugins/context-monitor/`；若偵測到 **Antigravity IDE** 也會同步安裝原生擴充功能（若 IDE 註冊失敗則自動復原 App、IDE 與登錄檔變更），最後輸出 `[install] SUCCESS! Context Monitor is ready.` 並以結束碼 `0` 結束。

**`install.mjs` 選用旗標：**
- `--dry-run`：僅驗證目標歸屬與 IDE `extensions.json`，不寫入任何檔案。
- `--skip-refresh`：略過本機回環 `RefreshMcpServers` 重新整理通知。
- `--skip-ide`：僅安裝 Antigravity App/CLI 外掛，不安裝 IDE 擴充功能。
- `--target <path>`：安裝至空資料夾或既有的 Context Monitor 目錄。
- `--ide-ext-dir <path>`：將 IDE 擴充功能安裝至指定的擴充目錄。

### 方式 2 — 直接從 GitHub 一鍵下載並安裝

將官方儲存庫淺層複製至暫存資料夾，執行零 `npm` 安裝程式並於完成後自動清理暫存目錄：

- **macOS / Linux (Bash):**
  ```bash
  REPO_URL="https://github.com/metamindvip/context-monitor-antigravity.git"
  tmp="$(mktemp -d)"
  git clone --depth 1 "$REPO_URL" "$tmp" && node "$tmp/install.mjs"
  status=$?
  rm -rf "$tmp"
  exit $status
  ```
- **Windows (PowerShell):**
  ```powershell
  $RepoUrl = "https://github.com/metamindvip/context-monitor-antigravity.git"
  $tmp = Join-Path $env:TEMP ("ctxmon-install-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
  $exitCode = 1
  try {
    git clone --depth 1 $RepoUrl $tmp
    if ($LASTEXITCODE -eq 0) {
      node (Join-Path $tmp "install.mjs")
      $exitCode = $LASTEXITCODE
    }
  } finally {
    Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
  }
  exit $exitCode
  ```

### 方式 3 — 透過 Antigravity CLI (`agy plugin`) 或手動複製安裝

依據 [Google Antigravity Build Plugins 官方指南](https://antigravity.google/docs/build-plugins/)，於儲存庫根目錄執行：

```bash
# 依 Google Antigravity 外掛規範執行嚴格驗證
agy plugin validate --strict ./plugin

# 透過官方 Antigravity CLI 安裝外掛套件
agy plugin install ./plugin

# 確認安裝清單
agy plugin list
```

您亦可手動將 `plugin/` 複製至以下路徑：
- **全域套用（所有工作區）：** `~/.gemini/config/plugins/context-monitor/`
- **單一工作區（僅限該專案）：** `.agents/plugins/context-monitor/`

> **注意：** 通過本機嚴格驗證器（`agy plugin validate --strict`）僅代表外掛清單與結構符合規範，**並不代表已通過 Google Antigravity Marketplace 官方審核**。透過 `agy plugin` 或手動複製安裝時，`plugin/mcp_config.json` 會使用 `"command": "node"`，故 `PATH` 中必須具備 Node.js 18+；生命週期 Hook 則隨附 `bin/run-node.cmd` 與 `bin/run-node.sh` 啟動器。

### 方式 4 — 獨立安裝 Antigravity IDE `.vsix` 擴充套件

1. 取得儲存庫中的 `ide-extension/dist/context-monitor-ide.vsix`，或自 GitHub Releases 下載該 `.vsix` 檔案。
2. 於 Antigravity IDE 開啟 **Extensions → `...` → Install from VSIX...** 並選取該檔案。
3. 執行 **Developer: Reload Window**（Windows/Linux 按 `Ctrl+Shift+P`，macOS 按 `Cmd+Shift+P`）。

### 安裝後開啟方式

- 在任意 Antigravity 對話中輸入 **`/context`**（或於側邊面板點擊 **`+` → Context Monitor**），或於 Antigravity IDE 點擊側邊欄 **Context Monitor** 圖示 / 底部狀態列指示器。
- 偏好設定與本機狀態保存於外掛專屬狀態目錄（Marketplace/`agy` 安裝為 `~/.gemini/antigravity/plugin_data/context-monitor/`，GitHub App/IDE/終端機 CLI 為 `~/.gemini/config/context-monitor-state/`），兩處的 `prefs.json` 支援雙向同步。

### 解除安裝與選用資料移除

預設解除安裝僅移除已安裝的外掛程式碼，同時**保留**您的偏好設定與工作階段資料（包含舊版外掛資料夾內的 `.state/` 資料），讓您重新安裝或繼續使用其他介面（App 或 IDE）時不遺失設定。

#### 狀態路徑優先順序與解除安裝旗標說明

Context Monitor 依下列優先順序解析作用中的狀態目錄：

1. `CONTEXT_MONITOR_STATE_DIR`（明確設定時優先），否則
2. 宿主環境變數 `PLUGIN_DATA` 或 `ANTIGRAVITY_PLUGIN_DATA`（Marketplace / `agy plugin` 安裝通常為 `~/.gemini/antigravity/plugin_data/context-monitor/`），否則
3. `~/.gemini/config/context-monitor-state/`（由 GitHub App、Antigravity IDE 與終端機 CLI 共用）。

| 旗標或模式 | 經測試驗證之確切行為 |
|---|---|
| **預設解除安裝** *（不含 `--remove-data`）* | 移除已安裝的 App 外掛與偵測到的預設 Antigravity IDE 擴充功能，並**保留**外部狀態目錄。若已安裝外掛資料夾內仍含舊版 `.state/` 檔案（如 `prefs.json`、`sessions.json`、`active.json`、`guard-history.json`、`conv/*.json`），解除安裝程式會將其複製至解析出的狀態目錄（無獨立狀態覆寫的自訂目標則移至同層 `<target>.state-preserved` 資料夾），並於移除外掛資料夾前逐檔驗證 SHA-256 雜湊值。若目的端已有內容不同的衝突檔案，或發生複製、備份、檔案鎖定錯誤，程式將回傳非零結束碼、完整保留原 `.state/` 與原始檔案並回報未完成項目。 |
| **`--dry-run`** | 執行與實際解除安裝**完全相同**的歸屬驗證、自訂目標範圍檢查、解析狀態檢查與舊 `.state/` 衝突檢查，列印預計動作（以及未更動的鏡像複本路徑），不修改任何檔案。 |
| **`--remove-data`** | **僅刪除該目標安裝所解析出的單一外掛專屬狀態目錄**（依上述 3 層優先順序），外加被移除外掛資料夾內的舊 `.state/`。**宿主/共用鏡像複本說明：** 若您先前同時使用過 Marketplace/`agy`（`~/.gemini/antigravity/plugin_data/context-monitor/`）與 GitHub App/IDE/CLI（`~/.gemini/config/context-monitor-state/`），在一般終端機執行 `--remove-data` 僅會刪除 `~/.gemini/config/context-monitor-state/` 而保留 `~/.gemini/antigravity/plugin_data/context-monitor/`（反之當設定 `PLUGIN_DATA` 或 `ANTIGRAVITY_PLUGIN_DATA` 時亦然）。指令會明確印出未刪除的鏡像路徑，供您視需要手動刪除。 |
| **`--keep-prefs`** | 將目標範圍內最新可讀取的 `prefs.json` 備份至 `~/.gemini/config/context-monitor-prefs.backup.json`（自訂安裝則備份於覆寫目錄或目標旁），並驗證 JSON 合法性與逐位元組 SHA-256 回讀一致性；若備份失敗則立即以非零結束碼中止且不刪除任何檔案。 |
| **自訂目標**（`--target <path>`、`--ide-ext-dir <path>` 或位於自訂目錄的獨立複本） | **僅影響**該自訂目標本身（僅指定 `--ide-ext-dir` 而未指定 `--target` 時不會更動預設 App 外掛）。對自訂目標加上 `--remove-data` 會被**拒絕**（在移除程式或動到資料前即以非零結束碼中止），除非已設定 `CONTEXT_MONITOR_STATE_DIR` 指向專屬目錄，且其**解析後的實體路徑**未與目前設定檔的共用狀態（`~/.gemini/config/context-monitor-state/`）、宿主 plugin-data（`~/.gemini/antigravity/plugin_data/context-monitor/`、`PLUGIN_DATA`、`ANTIGRAVITY_PLUGIN_DATA`）、受保護基礎目錄、符號連結或外部檔案重疊。 |

#### 解除安裝由 `node install.mjs` 安裝的版本（GitHub / 本機原始碼）

`install.mjs` 會於 `~/.gemini/config/plugins/context-monitor/` 複製一份獨立可執行的 `uninstall.mjs`，即使已刪除原始碼資料夾仍可隨時執行。

1. *（選用）* 預覽解除安裝步驟、舊 `.state/` 保留計畫與範圍檢查（不更動任何檔案）：
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --dry-run
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --dry-run
     ```
2. 執行預設解除安裝（移除 App 外掛與偵測到的預設 IDE 擴充功能；保留外部狀態並以 SHA-256 驗證遷移舊 `.state/`）：
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"
     ```
3. *（選用）* 同步刪除解析出的單一外掛專屬狀態目錄（加上 `--keep-prefs` 可先備份並驗證 `prefs.json`）：
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --remove-data --keep-prefs
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --remove-data --keep-prefs
     ```
   - 若您也曾使用 Marketplace/`agy plugin` 並希望清除另一份宿主鏡像，請僅刪除 `~/.gemini/antigravity/plugin_data/context-monitor/`（切勿刪除上層 `plugin_data/` 目錄）。

**預期結果：** 預設解除安裝會移除 `~/.gemini/config/plugins/context-monitor/`（以及偵測到的預設 IDE 擴充項目），保留或經 SHA-256 驗證遷移本機狀態並以結束碼 `0` 結束。若遇檔案鎖定或舊 `.state/` 衝突，指令會回傳非零結束碼、保留歸屬清單與原始資料並列出剩餘路徑。

#### 解除安裝 Marketplace 或 `agy plugin` 版本

1. 於 **Customizations > Installed** 移除外掛，或執行：
   ```bash
   agy plugin uninstall context-monitor
   ```
2. *（選用）* 如欲移除 Context Monitor 的外掛專屬狀態複本，請僅刪除下列專屬目錄（切勿刪除上層 `plugin_data/` 目錄）：
   - `~/.gemini/antigravity/plugin_data/context-monitor/`
   - `~/.gemini/config/context-monitor-state/`

#### 解除安裝獨立 Antigravity IDE `.vsix`

1. 在 IDE 的 Extensions 檢視中解除安裝 **Context Monitor — Meta Mind** 並重新載入視窗。
2. *（選用）* 如欲清除 IDE 與 CLI 共用的本機狀態，請刪除 `~/.gemini/config/context-monitor-state/`（若曾同時使用 Marketplace/`agy`，視需要另刪除 `~/.gemini/antigravity/plugin_data/context-monitor/`）。

---

## 終端機CLI模式

直接在 **PowerShell、Windows Terminal、macOS Terminal/iTerm2 或 Linux/tmux** 中即時監看上下文用量，全程耗用 **0 額外 AI Token**：

- **macOS / Linux (Bash):**
  ```bash
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --watch --lang zh-TW
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang zh-TW
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --list --lang zh-TW
  ```
- **Windows (PowerShell):**
  ```powershell
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --watch --lang zh-TW
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang zh-TW
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --list --lang zh-TW
  ```

| 旗標 | 說明 |
|---|---|
| `--watch`, `-w` | 原地持續重新整理即時監控儀表板 |
| `--interval <1..60>` | `--watch` 更新間隔秒數（預設 `2`） |
| `--oneline` | 輸出精簡單列摘要，適合嵌入 Shell 提示字元或 `tmux` 狀態列 |
| `--list` | 列出跨工作區的近期使用者對話（自動排除子代理與工作代理） |
| `--conv <id>` | 指定監控特定對話 UUID |
| `--lang <code>` | 覆寫輸出語言（例如 `zh-TW`、`zh-CN`、`en`、`ja`、`ko`、`vi` 等） |
| `--json` | 輸出經去敏處理的 JSON 快照（隱藏敏感資訊，MCP 僅保留精簡中繼資料） |
| `--no-color` | 停用 ANSI 色彩以利管線串接或記錄輸出 |

---

## 實測效能表現

*（量測環境：Windows 11 x64，Node.js v26.5.0，8.60 MB / 14,000 列模擬 JSONL 工作階段紀錄檔）：*
- **熱快取命中（檔案未變動，常駐 MCP/IDE 行程）：** 約 `3.5–4.7 ms`（`parseTranscriptCached` 依 `(mtimeMs, size, ino)` 略過磁碟 I/O）。
- **單列增量附加（常駐 MCP/IDE 行程）：** 約 `4.1–6.4 ms`（從上次已提交的換行位元組偏移量僅讀取新增位元組，無須重讀 8.60 MB 全文）。
- **冷啟動完整解析（8.60 MB / 14,000 列）：** 約 `35–53 ms`。
- **冷啟動生命週期 Hook（對 8.60 MB 紀錄檔執行 `node hooks/track-context.mjs`）：** 中位數約 `150 ms`（5 次冷啟動實測 `140–162 ms`，含 Node.js 啟動與完整解析）。

---

## 從原始碼建置與貢獻

**貢獻者前置需求：** **Node.js 20+**（`@modelcontextprotocol/ext-apps@1.7.5` 宣告 `engines.node >= 20`）與 `npm`。

所有執行期產物（`plugin/server/ui.html`、`plugin/server/mcp-server.bundle.mjs`、`ide-extension/dist/extension.cjs`、`ide-extension/dist/ui.html`、`ide-extension/dist/context-monitor-ide.vsix`）與 `THIRD_PARTY_NOTICES.md` 皆已預先建置，終端使用者無須執行 `npm install`。

GitHub Actions CI 設有兩層驗證機制：
- **零 `npm` 預建置執行期冒煙測試：** 於 `windows-latest`、`macos-latest`、`ubuntu-latest` 涵蓋 **Node 18、20、22**。
- **原始碼建置、相依性稽核、逐位元組一致性與完整回歸測試：** 於 `windows-latest`、`macos-latest`、`ubuntu-latest` 涵蓋 **Node 20 與 22**。

於儲存庫根目錄執行：

```bash
# 1. 安裝鎖定版本的建置相依套件並重建所有執行套件與第三方聲明 (Node 20+)
cd plugin
npm ci
npm audit --omit=dev --package-lock-only
npm run build
cd ..

# 2. 執行完整自動化回歸測試套件
node tests/verify-all.mjs

# 3. 執行本機 Node 備援 Schema 與一致性驗證器
node scripts/validate-plugin-fallback.mjs

# 4. 執行官方 Google Antigravity CLI 嚴格驗證器（若已安裝 agy）
agy plugin validate --strict plugin

# 5. 預覽差異並安全部署至本機 Antigravity App 與 IDE
node scripts/diff-with-live.mjs --check
node scripts/deploy-to-antigravity.mjs --dry-run
node scripts/deploy-to-antigravity.mjs
```

---

## 文件導覽

### 繁體中文文件
- [繁體中文詳細使用指南、運作原理與疑難排解](./GUIDE.md)

### 英文主文件與技術參考
- [English Overview & Quickstart](../../README.md)
- [英文技術原理與多語言指南](../HOW_IT_WORKS.md)
- [系統架構說明](../ARCHITECTURE.md)
- [資料契約與 Schema 規範](../DATA_CONTRACTS.md)
- [平台邊界與實測經驗](../PLATFORM_BOUNDARIES.md)
- [英文疑難排解指南](../TROUBLESHOOTING.md)
- [Antigravity Marketplace 上架就緒檢查清單](../MARKETPLACE_READINESS.md)
- [GitHub 與 Marketplace 發佈指南（EN / VI）](../GITHUB_RELEASE_GUIDE.md)
- [版本變更紀錄](../../CHANGELOG.md)
- [Tiếng Việt (越南文概覽)](../../README.vi.md)

---

## 維護者與授權聲明

- **作者與維護者：** David Pham — **Meta Mind**（<https://metamind.vip> · <contact@metamind.vip> · Telegram: [https://t.me/metamindvip](https://t.me/metamindvip)）
- **軟體授權條款：** [PolyForm Noncommercial License 1.0.0](../../LICENSE)（`SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0`）。請注意，此為**非商業原始碼可用（Noncommercial Source-Available）授權條款**，**並非** OSI 認可之開源授權。

| 使用情境 | 是否允許 |
|---|---|
| 個人使用、學習、研究、興趣專案與非營利專案 | **允許 — 免費** |
| 檢視原始碼、回報問題與提交 Pull Request | **允許** *（詳見 [貢獻指南](../../CONTRIBUTING.md)）* |
| 完整保留 `LICENSE`、`NOTICE`、`TRADEMARK.md` 與 `THIRD_PARTY_NOTICES.md` 之非商業使用、修改與再散佈 | **允許** *（須遵守 [PolyForm Noncommercial License 1.0.0](../../LICENSE) 條款）* |
| 商業用途、轉售、納入付費課程/組合包、SaaS 或收費服務 | **禁止** — 須向 <contact@metamind.vip> 取得書面商業授權 |
| 於分支（Fork）或非官方發行版使用 **Meta Mind** 名稱或標誌 | **禁止** *（詳見 [商標使用規範](../../TRADEMARK.md)）* |

- [著作權與署名聲明](../../NOTICE)
- [第三方開源元件聲明](../../THIRD_PARTY_NOTICES.md)
- [隱私權政策（純本機與外掛-宿主邊界）](../../PRIVACY.md)
- [安全性政策](../../SECURITY.md)
- [商標使用規範](../../TRADEMARK.md)
- [貢獻指南](../../CONTRIBUTING.md)
- [支援與回報指南](../../SUPPORT.md)
- **免責聲明：** 本專案為 **Meta Mind** 獨立維護之社群專案，與 Google LLC 無隸屬關係，亦未獲 Google LLC 背書或贊助。Google 與 Google Antigravity 均為 Google LLC 之商標。
