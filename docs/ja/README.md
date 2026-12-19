# Context Monitor for Google Antigravity (`v3.5.0`) — Meta Mind

[English](../../README.md) | [Tiếng Việt](../../README.vi.md) | [简体中文](../zh-CN/README.md) | [繁體中文](../zh-TW/README.md) | **日本語** | [한국어](../ko/README.md) | [Español](../es/README.md) | [Français](../fr/README.md) | [Deutsch](../de/README.md) | [Português](../pt/README.md) | [Italiano](../it/README.md) | [Polski](../pl/README.md) | [Bahasa Indonesia](../id/README.md) | [ไทย](../th/README.md) | [हिन्दी](../hi/README.md)

[![Version](https://img.shields.io/badge/version-3.5.0-4f8ff7)](../../CHANGELOG.md)
[![Google Antigravity](https://img.shields.io/badge/Google%20Antigravity-Plugin%20%2B%20MCP%20App%20(SEP--1865)-34a853)](./GUIDE.md)
[![Languages](https://img.shields.io/badge/languages-15%20packs%20%2B%20Auto--Sync-9b72f2)](./GUIDE.md)
[![Platforms](https://img.shields.io/badge/platforms-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-52525b)](#インストールとアンインストール)
[![Privacy](https://img.shields.io/badge/privacy-local--only%20%C2%B7%20zero%20telemetry-16794b)](../../PRIVACY.md)
[![License](https://img.shields.io/badge/license-PolyForm--Noncommercial--1.0.0-e87d35)](../../LICENSE)

> **開発者:** David Pham · **ブランド:** [Meta Mind](https://metamind.vip) · **連絡先:** <contact@metamind.vip> · **Telegram:** [t.me/metamindvip](https://t.me/metamindvip) · **ライセンス:** [PolyForm Noncommercial License 1.0.0](../../LICENSE)

**Google Antigravity App**、**Antigravity IDE**、**Antigravity CLI**、および **ターミナル CLI** 向けに設計された、**リアルタイム**・**15 言語対応**・**`npm` 不要**・**完全ローカル動作（テレメトリゼロ）**のコンテキストウィンドウ、プロンプトキャッシュ、`/swarm` トークン監視ツールです。Windows・macOS・Linux に対応しています。

[主な機能](#主な機能) · [動作の仕組み](#動作の仕組み) · [多言語システム](#多言語システム) · [インストールとアンインストール](#インストールとアンインストール) · [ターミナルCLIモード](#ターミナルcliモード) · [プラットフォームの境界とプライバシー](#プラットフォームの境界とプライバシー) · [ソースからのビルドとコントリビューション](#ソースからのビルドとコントリビューション) · [ライセンスと法的事項](#ライセンスと法的事項)

---

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Context Monitor for Google Antigravity — ダークテーマとライトテーマのサイドパネル全体表示" width="100%" />
</p>
<p align="center">
  <em><code>plugin/server/ui.html</code> から直接レンダリングした 2× Retina 無トリミング画面 — フル解像度スクリーンショット：<a href="../assets/widget-full-dark.png">ダークテーマ</a> · <a href="../assets/widget-full-light.png">ライトテーマ</a> · <a href="../assets/widget-diagnostics-expanded.png">詳細診断の展開表示</a>。</em>
</p>

---

## 1 つの統一コアで 4 つのサーフェスに対応

Context Monitor はビルド済みのゼロ依存バンドルとして配布され、単一の解析エンジン（`lib/analyzer.mjs`）、15 言語辞書（`lib/i18n.mjs`）、単一ファイル UI（`ui.html`）、および統一ローカル状態ストアを 4 つの環境で共有します。

| サーフェス | 提供される機能 | 追加 AI トークン消費 |
|---|---|---|
| **Antigravity App** | インタラクティブなサイドパネル（`aux_pane`）およびグローバルサイドバー MCP App（`context-monitor_cm`）、1 ターン目の自動オープン（最小化ウィンドウからの自動リトライ付き）、任意のトークンゼロ行表示、`/compact をコピーして続行`、`/context` スラッシュコマンド。 | 2 秒ごとのライブ更新・チャット内ステータス行ともに **`0` トークン** |
| **Antigravity IDE** | ネイティブ IDE 拡張機能（展開形式およびスタンドアロン `.vsix`）：常時表示ステータスバー（例：`64.1% · 328.4K/512K`、警告・危険ハイライト付き）、ローカライズ済みサイドバーパネル、Remote SSH/WSL の URI 対応マッチング、Restricted Mode 対応。 | **`0` トークン** |
| **Antigravity CLI (`agy`)** | SEP-1865 ケイパビリティゲートに準拠した読み取り専用 `open_context_monitor` ツール（テキスト専用クライアントでは UI 専用変更ツールを非表示・拒否）、`/context` スキル、ライフサイクルフック。 | 呼び出し時のみ最小 10 キーの数値を返却 |
| **ターミナル CLI (`cli.mjs`)** | PowerShell、Windows Terminal、macOS Terminal/iTerm2、Linux/tmux で動作するスタンドアロン型リアルタイムダッシュボード（`--watch`、`--oneline`、`--list`、`--json`）。 | **`0` トークン** |

---

## 主な機能

- **正確なリアルタイム計測と増分バイトオフセット解析:** Antigravity のローカル `transcript.jsonl` から `input_tokens`、`cache_read_tokens`、`output_tokens`、`CHECKPOINT` イベントを直接読み取ります。常駐 MCP / IDE プロセスは末尾に追記された差分バイトのみを解析します（8.6 MB / 14,000 行の検証用ログで実測 `~4.1–6.4 ms`）。
- **15 言語対応と自動ロケール同期:** 既定の `Auto` モードで Antigravity App / IDE の表示言語に自動同期し、未対応ロケールは **English** にフォールバックします。ヘッダーの WAI-ARIA 準拠キーボード操作対応ピッカー（`EN ▾` / `JA ▾`）から 1 クリックで切り替え可能。国際標準では `K / M / B`（小数点 `.`）、ベトナム語では `N / Tr / Tỷ` を自動適用します。
- **実測合計に厳密一致する内訳と `CHECKPOINT` 計算:** マルチカラー積み上げバーと内訳（`メッセージ`、`MCPツール`、`システムツール`、`Checkpoint要約`、`システムプロンプト`、`Skills`、`カスタムエージェント`、`メモリ / Rules`、`前回更新からの増加`、`8% 圧縮用リザーブ領域`、`空き容量`）の合計を整数単位で現在の実測トークンと一致させ、`CHECKPOINT` 発生時に動的カウンタを自動リセットします。
- **ライブ Subagent / `/swarm` コマンドセンター:** `.system_generated/swarm/members.json`、`.system_generated/subagents/*.json`、各子エージェントのログを読み取り、`実行中` / `待機中` / `完了` / `停止` のステータス、個別コンテキストバー、最新操作、チーム合計トークンを表示します。子エージェントと `/swarm` ワーカーはユーザーしきい値から常に除外され、バックグラウンド処理が誤停止されることはありません。
- **汎用モデル正規化と Orchestrator 検出:** `Gemini 4 Neon (XHigh)`、`GPT-5.4`、`Claude` や将来の新モデル ID を自動正規化し、実測に基づく既定コンテキスト上限（`512K`、`1M`、`400K`、`200K`）を適用。実測値が `1.18×` を超えた場合のみ上限を自動拡張し、**Orchestrator**（`Planner → Executor`）のマルチモデル引き継ぎも正確に追跡します。
- **8 種の詳細診断ドロワー:** 増加ペースと圧縮までの残りターン予測（`圧縮まで約 N ターン`）、**トークン消費が多いステップ**（原因となったファイル読込・コマンドを表示）、**プロンプトキャッシュ健全性**とキャッシュ低下の要因分析、ローカル **過去 5 時間 / 過去 7 日間消費量**（プロジェクト別・モデル別）、および **環境インスペクター**（MCP、Rules 20K 予算、Skills、カスタムエージェント、圧縮履歴、ターン推移、しきい値イベント）を備えています。
- **新規チャット 1 ターン目の自動オープンと最小化リカバリ:** Antigravity App の新規ルートチャットの 1 ターン目にサイドパネルを静かに自動オープンします（IDE、CLI、Subagent、`/swarm` ワーカー、明示的な `/context` 実行時はスキップ）。1 ターン目送信時にウィンドウが最小化されていた場合は段階的バックオフで最大 8 回まで再試行し、一度マウントされた後は再試行を永久停止するため、手動で `×` を閉じた操作が尊重されます。
- **スマートな `/compact をコピーして続行` と `Stop` フック:** Antigravity の入力欄で青い `compact` コマンドチップを即座に開ける厳密な 8 文字の `/compact`（**末尾スペースなし**）をコピーし、`Enter` → `Enter` でネイティブ `CHECKPOINT` 圧縮を実行できるようにします。同時に 15 分間有効なワンショット `Stop` フックをセットし、圧縮完了直後に作業続行を自動で促します。
- **ウィンドウ単位・会話単位の厳密な分離:** 各チャットウィンドウは独立したパネル固定（`🔒 このチャット`）、チャット別 `prefs.json` 設定、`conv/<id>.json` 状態、プロセス間ファイルロック（`withStateLock`）を保持します。`+ → Context Monitor` から手動起動した場合（会話 ID なし）は `bindingSource: 'fallback'` を検出し、別プロジェクトへ誤固定せず `最新のアクティブチャットを自動追従` へ切り替えます。
- **WCAG-AA 準拠ダーク / ライト / ハイコントラストテーマ:** ホストテーマに自動連動し、ダーク・ライト・ハイコントラスト・Forced-Colors すべてで `>= 4.5:1` のコントラスト比を維持。デュアルテーマ **Meta Mind** ブランド表示を備え、`220–360px` の狭いサイドパネルでも横スクロールなしで収まります。

---

## 動作の仕組み

Context Monitor はお使いのマシン上で完全にローカル動作し、**読み取り専用の解析処理**と**最小限のローカル設定永続化**を厳密に分離しています。詳細な技術仕様と UI 操作ガイドは [日本語 詳細ガイド・動作原理・トラブルシューティング](./GUIDE.md)、[英語技術ガイド](../HOW_IT_WORKS.md)、[アーキテクチャ概要](../ARCHITECTURE.md)、[データ契約とスキーマ](../DATA_CONTRACTS.md) を参照してください。

```mermaid
flowchart TB
  subgraph Host["Google Antigravity (App · IDE · CLI)"]
    CHAT["チャットウィンドウ & Subagent / Swarm"]
    PANEL["App サイドパネル / IDE サイドバー / ターミナル CLI"]
  end

  subgraph Brain["ローカル読み取り専用ログとワークスペース"]
    TR["~/.gemini/antigravity*/brain/<id>/.system_generated/logs/transcript.jsonl"]
    SW["swarm/members.json & subagents/*.json"]
    ENV["Rules (GEMINI.md / AGENTS.md), Skills, Agents, MCP 設定"]
  end

  subgraph Plugin["Context Monitor エンジン (完全ローカル · テレメトリゼロ)"]
    AN["lib/analyzer.mjs\n(読み取り専用増分パーサー + 15 言語 i18n)"]
    MCP["server/mcp-server.bundle.mjs\n(SEP-1865 MCP App · 厳格 CSP · 10 キーモデル許可リスト)"]
    HK["hooks/track-context.mjs\n(SessionStart · PreInvocation · PostInvocation · Stop)"]
    ST["統一状態ストア ($PLUGIN_DATA ↔ ~/.gemini/config/context-monitor-state/)\nprefs.json · active.json · guard-history.json · conv/<id>.json"]
  end

  CHAT -- "ライフサイクルイベント" --> HK
  PANEL <-- "JSON-RPC / Webview ブリッジ (0 AI トークン)" --> MCP
  MCP --> AN
  HK --> AN
  AN -- "読み取り専用 (realpathSync 境界検証)" --> TR & SW & ENV
  HK -- "ロック付きアトミック書込" --> ST
  MCP -- "設定 / ガード / 自動続行フラグのみ" --> ST
```

### 動作ステップ

1. **正確なコンテキスト計測（`PLANNER_RESPONSE`）:**
   - Antigravity は各モデルターンを `~/.gemini/antigravity/brain/`、`~/.gemini/antigravity-ide/brain/`、または `~/.gemini/antigravity-cli/brain/` 配下のローカル JSONL ログに書き出します。候補ファイルパスは**最終解決された実体ファイル**に対して `realpathSync` による包含検証を行い、3 ディレクトリ外へ抜けるシンボリックリンクや Windows ジャンクションを拒否します。
   - 現在のコンテキスト使用量は直近の非ゼロ `PLANNER_RESPONSE` ステップから直接取得します。
     `currentContextTokens = input_tokens + cache_read_tokens`
   - `analyzeConversation()` は完全に読み取り専用であり、2 秒ごとのポーリング（非フォーカス時 8 秒）で**ディスク書き込みゼロ**・**LLM 呼び出しゼロ**を維持します。

2. **厳密合計内訳と `CHECKPOINT` サイクル認識:**
   - 静的オーバーヘッド（Antigravity の `20K` 予算上限まで 1:1 計測する `Rules`、`Skills`、`カスタムエージェント`、`システムプロンプト`、`MCP` スキーマ）はスケーリングせず実測値を維持します。
   - 動的カテゴリ（`メッセージ`、`MCPツール`、`システムツール`、`Checkpoint要約`、`前回更新からの増加`）を比率調整し、使用中カテゴリの合計を整数単位で `currentContextTokens` に厳密一致させます。
   - ネイティブ `CHECKPOINT` が実行されると動的カウンタをリセットし、新サイクル最初の正の計測値が届くまで `awaitingPostCheckpoint` で古いピーク値による誤警報を防ぎます。

3. **Antigravity 入力欄に適合したスマートな `/compact` 続行フロー:**
   - Antigravity App の入力欄では、ネイティブのスラッシュコマンド候補チップから `/compact` を選択した場合のみ `CHECKPOINT` 圧縮が発動します（末尾スペース付き `/compact ` や `/compact <指示>` の貼り付けは通常テキストとして送信され圧縮されません）。
   - **`/compact をコピーして続行`** をクリックすると厳密な 8 文字 **`/compact`**（末尾スペースなし）をコピーして青い `compact` 候補を即座に開ける状態にし（`Enter` で選択 → `Enter` で圧縮実行）、同時に UI 専用 `app_set_compact_continue` で `conv/<id>.json` に 15 分有効のワンショット続行フラグを登録します。圧縮完了後に `Stop` フックが発火すると、`hooks/track-context.mjs` がフラグをアトミックに消費してローカライズ済みの続行指示を返します。

4. **チャットをロックしないしきい値ガードと子ワーカー保護:**
   - 既定モード（`auto_compact`）は簡潔なヒントを添えるのみで、チャットを強制ロックしません。
   - 任意の `pause_at_limit` モードは内部ツールループ（`invocationNum >= 1`）でのみ 1 サイクルにつき 1 回だけ一時停止します。ユーザー自身の入力（`invocationNum === 0`）を**決してブロックせず**、子 Subagent および `/swarm` ワーカーは**常に除外**されます。

5. **1 クリックで開く 8 種の詳細診断と環境インスペクター:**

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor — 8 種の詳細診断と環境インスペクターの展開表示" width="480" />
</p>

---

## 多言語システム

Context Monitor は **15 言語のゼロ依存パック**を `plugin/lib/i18n.mjs` に内蔵し、ホスト言語との自動同期と英語フォールバックをサポートしています。

<p align="center">
  <img src="../assets/widget-multilingual-showcase.png" alt="Context Monitor — 15 言語ピッカーと英語・ベトナム語・日本語のライブ表示" width="100%" />
</p>

1. **既定の `Auto` モード（`language: "auto"`）:**
   - Antigravity App（`hostContext.locale`）または Antigravity IDE（`vscode.env.language`）のロケールを検出し、BCP-47 タグを正規化します（例：`zh-Hant-TW` / `zh-HK` → `zh-TW`、`zh-CN` / `zh-SG` → `zh-CN`、`pt-BR` → `pt`、`es-MX` → `es`）。未対応ロケールは **English (`EN`)** にフォールバックします。
2. **ヘッダーから 1 クリックで手動切替（`EN ▾` / `JA ▾`）:**
   - WAI-ARIA `role="listbox"` に準拠し、`ArrowUp`、`ArrowDown`、`Home`、`End`、`Enter`、`Space`、`Escape` によるキーボード操作と再描画時のフォーカス維持をサポート。設定は `prefs.json` に保存され、**Antigravity App**・**Antigravity IDE**・**ターミナル CLI** 間で双方向同期されます。
3. **全サーフェス共通ローカライズと数値表記:**
   - サイドパネル、IDE ステータスバーとツールチップ、チャット内ステータス行、しきい値警告、`/compact` 続行指示、`/context` 要約、**レポートをコピー**、`cli.mjs --lang` すべてが同じ辞書を使用します。
   - 日本語を含む国際 14 言語では **`K / M / B`** とドット小数点（`328.4K`、`1.48M`、`64.1%`）を採用し、ベトナム語のみ `N / Tr / Tỷ` とカンマ小数点（`328,4 N`、`1,48 Tr`）を使用します。

| コード | 言語名 | ロケール (`Intl`) | トークン単位 | コード | 言語名 | ロケール (`Intl`) | トークン単位 |
|---|---|---|---|---|---|---|---|
| `EN` | English *(既定)* | `en-US` | `K / M / B` | `PT` | Português (Brasil) | `pt-BR` | `K / M / B` |
| `VI` | Tiếng Việt | `vi-VN` | `N / Tr / Tỷ` | `HI` | हिन्दी | `hi-IN` | `K / M / B` |
| `ID` | Bahasa Indonesia | `id-ID` | `K / M / B` | `TH` | ไทย | `th-TH` | `K / M / B` |
| `DE` | Deutsch | `de-DE` | `K / M / B` | `JA` | **日本語** | `ja-JP` | `K / M / B` |
| `ES` | Español | `es-ES` | `K / M / B` | `ZH-CN` | 简体中文 | `zh-CN` | `K / M / B` |
| `FR` | Français | `fr-FR` | `K / M / B` | `ZH-TW` | 繁體中文 | `zh-TW` | `K / M / B` |
| `IT` | Italiano | `it-IT` | `K / M / B` | `KO` | 한국어 | `ko-KR` | `K / M / B` |
| `PL` | Polski | `pl-PL` | `K / M / B` | | | | |

---

## プラットフォームの境界とプライバシー

Context Monitor は Google Antigravity の公開プラグイン境界を厳守します（詳細は [プラットフォームの境界と知見](../PLATFORM_BOUNDARIES.md) および [プライバシーポリシー](../../PRIVACY.md) を参照）。

| 機能・項目 | ステータス | 技術的な実動作 |
|---|---|---|
| コンテキストトークン・キャッシュ・出力・`/swarm`・Subagent のリアルタイム計測 | **サポート** | Antigravity のローカル `transcript.jsonl`、`swarm/members.json`、`subagents/*.json` から直接読み取ります。 |
| ローカル過去 5 時間 / 7 日間合計トークン（プロジェクト別・モデル別） | **サポート** | お使いの端末に保存されたセッションログをローカルで集計します。 |
| Google AI 公式アカウントの `% 週間 / 5 時間クォータ` | **非表示・非推測** | Google 側の非公開データであり公開 API は存在しません。未公開エンドポイントの探索は一切行いません。公式クォータ率はチャット内の **Usage** で確認してください。 |
| ボタンやフックからのネイティブ `CHECKPOINT` 自動起動 | **App では不可** | Antigravity App 実機検証により `sendMessage('/compact')` やサイドカーでは圧縮が起動しないことを確認済みです。代わりに **`/compact をコピーして続行`**（`Ctrl+V` / `⌘V` → `Enter` → `Enter`）と 15 分間有効なワンショット `Stop` フックで自動続行を実現します。 |
| 外部通信・テレメトリ・アナリティクス | **ゼロ (`0`)** | 外部エンドポイントへの通信なし。`_meta.ui.csp` の許可リストはすべて空（`connectDomains: []`、`resourceDomains: []`、`frameDomains: []`、`baseUriDomains: []`）、ビルド時 SHA-256 CSP および Zod `jitless: true` を適用。フッターの **Meta Mind** Telegram（`https://t.me/metamindvip`）および `metamind.vip` リンクは、ユーザーが明示的にクリックしたときのみ外部ブラウザで開きます。 |
| モデルへ公開する情報の最小化（`open_context_monitor`） | **厳格適用** | LLM へ返すのは厳密な 10 キーの数値許可リストのみ。チャット名、生のプロンプト、ローカルパス、ホスト名、MCP コマンド/URL、他セッション情報は一切含みません。 |
| `~/.gemini/config/config.json` の書き換え | **一切なし** | Antigravity は `~/.gemini/config/plugins/context-monitor/` を自動検出します。`config.json` は無効化状態の読み取り確認のみに使用します。 |
| しきい値ガードと子ワーカーの安全性 | **厳格保証** | ユーザー送信（`invocationNum === 0`）をブロックせず、子 Subagent および `/swarm` ワーカーを常に免除します。 |

---

## インストールとアンインストール

### 前提条件

- **エンドユーザー（ビルド済み `npm` 不要ランタイム）:** Google Antigravity および **Node.js 18 以上**（`node -v` で確認）。`npm install` やビルドツールは不要です。
- **ソースからビルドするコントリビューター:** **Node.js 20 以上**（`@modelcontextprotocol/ext-apps@1.7.5` が `engines.node >= 20` を要求するため）。

まず Node.js のバージョンを確認してください。

```bash
node -v
```

**期待される出力:** `v18.x.x` 以降が表示されます（例：`v20.20.2`、`v22.24.0`）。

### 方法 1 — クローンしたリポジトリまたは展開済みアーカイブからインストール（推奨）

ローカルの Git クローンや GitHub の ZIP / tarball 展開フォルダからそのまま実行でき、スペースを含むパスにも対応しています。

1. ターミナルを開き、リポジトリのルートディレクトリへ移動します。
   - **macOS / Linux (Bash):**
     ```bash
     cd "/path/to/context-monitor"
     ```
   - **Windows (PowerShell):**
     ```powershell
     Set-Location "C:\path\to\context-monitor"
     ```
2. *（任意）* ファイルを変更せずにインストール手順と検証結果を事前確認します。
   ```bash
   node "./install.mjs" --dry-run
   ```
3. `npm` 不要インストーラーを実行します。
   - **macOS / Linux (Bash):**
     ```bash
     node "./install.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node ".\install.mjs"
     ```

**期待される結果:** インストーラーは対象ディレクトリと IDE の `extensions.json` を事前検証し、ステージング領域でバンドルを検証（必須ファイルの非空確認、JS 構文検証、stdio MCP の `initialize` と `tools/list` 契約——テキスト専用モード `1` ツール / MCP Apps UI モード `5` ツール、および `resources/read` とステージング済み `server/ui.html` の一致確認）した上で `~/.gemini/config/plugins/context-monitor/` へアトミックに切り替えます。**Antigravity IDE** が検出された場合はネイティブ拡張機能もインストールし（IDE 登録失敗時は App・IDE・レジストリの変更を自動ロールバック）、最後に `[install] SUCCESS! Context Monitor is ready.` を表示して終了コード `0` で終了します。

**`install.mjs` の任意オプション:**
- `--dry-run`：ファイルを書き込まずに対象の所有権と IDE `extensions.json` を検証。
- `--skip-refresh`：ローカルループバックの `RefreshMcpServers` 通知をスキップ。
- `--skip-ide`：Antigravity App/CLI プラグインのみをインストール。
- `--target <path>`：空ディレクトリまたは既存の Context Monitor ディレクトリを指定。
- `--ide-ext-dir <path>`：IDE 拡張機能のインストール先ディレクトリを指定。

### 方法 2 — GitHub から直接ワンショットでクローン＆インストール

公式リポジトリを一時ディレクトリに浅くクローンし、`npm` 不要インストーラーを実行して終了後に自動削除します。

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

### 方法 3 — Antigravity CLI (`agy plugin`) または手動コピーでインストール

[Google Antigravity Build Plugins ガイド](https://antigravity.google/docs/build-plugins/)に従い、リポジトリルートから実行します。

```bash
# Google Antigravity のプラグインスキーマに対して厳格検証を実行
agy plugin validate --strict ./plugin

# 公式 Antigravity CLI でプラグインバンドルをインストール
agy plugin install ./plugin

# インストール状況を確認
agy plugin list
```

または、`plugin/` を次の場所へ手動コピーすることも可能です。
- **グローバル（全ワークスペース共通）:** `~/.gemini/config/plugins/context-monitor/`
- **ワークスペース単位（単一プロジェクトのみ）:** `.agents/plugins/context-monitor/`

> **注意:** ローカルの厳格バリデータ（`agy plugin validate --strict`）に合格しても、**Google Antigravity Marketplace の公式審査通過を意味するものではありません**。`agy plugin` または手動コピーによるインストールでは `plugin/mcp_config.json` が `"command": "node"` を実行するため、`PATH` 上に Node.js 18 以上が必要です（ライフサイクルフックには `bin/run-node.cmd` と `bin/run-node.sh` ランチャーが同梱されています）。

### 方法 4 — スタンドアロン Antigravity IDE `.vsix` をインストール

1. リポジトリ内の `ide-extension/dist/context-monitor-ide.vsix`、または GitHub Releases からダウンロードした `.vsix` ファイルを用意します。
2. Antigravity IDE で **Extensions → `...` → Install from VSIX...** を開き、該当ファイルを選択します。
3. **Developer: Reload Window** を実行します（Windows/Linux は `Ctrl+Shift+P`、macOS は `Cmd+Shift+P`）。

### インストール後の起動方法

- 任意の Antigravity チャットで **`/context`** と入力する（またはサイドパネルの **`+` → Context Monitor** をクリック）、あるいは Antigravity IDE のサイドバーアイコン / ステータスバーをクリックします。
- 設定およびセッション状態はプラグイン専用の状態ディレクトリ（Marketplace/`agy` は `~/.gemini/antigravity/plugin_data/context-monitor/`、GitHub App/IDE/ターミナル CLI は `~/.gemini/config/context-monitor-state/`）に保存され、両ディレクトリ間で `prefs.json` が双方向同期されます。

### アンインストールと任意のローカルデータ削除

標準のアンインストールではプラグイン本体のみを削除し、設定やローカルセッションデータ（旧バージョン内のレガシー `.state/` を含む）を**そのまま保持**します。再インストール時やもう一方のサーフェス（App または IDE）の継続利用時にも設定が失われません。

#### 状態ディレクトリの優先順位とアンインストールオプション

Context Monitor は次の優先順位で使用する状態ディレクトリを決定します。

1. `CONTEXT_MONITOR_STATE_DIR`（明示的に設定されている場合）
2. ホストの `PLUGIN_DATA` または `ANTIGRAVITY_PLUGIN_DATA`（Marketplace / `agy plugin` インストールでは通常 `~/.gemini/antigravity/plugin_data/context-monitor/`）
3. `~/.gemini/config/context-monitor-state/`（GitHub App・Antigravity IDE・ターミナル CLI で共有）

| フラグまたはモード | 検証済みの動作 |
|---|---|
| **既定のアンインストール** *（`--remove-data` なし）* | インストール済みの App プラグインと検出された既定の Antigravity IDE 拡張機能を削除し、外部の状態ディレクトリは**保持**します。プラグインフォルダ内にレガシー `.state/`（`prefs.json`、`sessions.json`、`active.json`、`guard-history.json`、`conv/*.json` 等）が残っている場合は、解決された状態ディレクトリ（専用上書きのないカスタムターゲットでは隣接する `<target>.state-preserved`）へコピーし、全ファイルの SHA-256 ハッシュを検証してからプラグインフォルダを削除します。宛先に内容の異なる同名ファイルがある、またはコピー・バックアップ・ファイルロックのエラーが発生した場合は、非ゼロで終了し元の `.state/` とファイルを完全に保持したまま未完了箇所を報告します。 |
| **`--dry-run`** | 実際のアンインストールと**完全に同一の**所有権検証、カスタムターゲット範囲チェック、状態ディレクトリ解決、およびレガシー `.state/` 競合チェックを実行し、ファイルを一切変更せずに予定アクション（および未削除となるミラーパス）を表示します。 |
| **`--remove-data`** | 対象インストールに対して上記 3 段階の優先順位で**解決された単一のプラグイン専用状態ディレクトリのみ**（および削除対象プラグイン内のレガシー `.state/`）を削除します。**ホスト / 共有ミラーに関する注意:** 以前に Marketplace/`agy`（`~/.gemini/antigravity/plugin_data/context-monitor/`）と GitHub App/IDE/CLI（`~/.gemini/config/context-monitor-state/`）の両方を使用していた場合、通常シェルでの `--remove-data` は `~/.gemini/config/context-monitor-state/` のみを削除し `~/.gemini/antigravity/plugin_data/context-monitor/` を残します（`PLUGIN_DATA` / `ANTIGRAVITY_PLUGIN_DATA` が設定されている場合は逆）。未削除のミラーパスは出力に表示されるため、必要に応じて明示的に削除してください。 |
| **`--keep-prefs`** | 対象スコープ内で最新の読み取り可能な `prefs.json` を `~/.gemini/config/context-monitor-prefs.backup.json`（カスタムインストールでは上書き先またはターゲットの隣）にバックアップし、JSON の妥当性とバイト単位の SHA-256 読み戻し検証を行います。バックアップに失敗した場合は何も削除せず非ゼロで中止します。 |
| **カスタムターゲット**（`--target <path>`、`--ide-ext-dir <path>`、またはカスタム配置の独立コピー） | そのターゲット自身のインストール**のみ**に影響します（`--target` なしで `--ide-ext-dir` のみ指定しても既定の App プラグインには触れません）。カスタムターゲットへの `--remove-data` 指定は、解決された実体パスが共有状態（`~/.gemini/config/context-monitor-state/`）、ホスト plugin-data（`~/.gemini/antigravity/plugin_data/context-monitor/`、`PLUGIN_DATA`、`ANTIGRAVITY_PLUGIN_DATA`）、保護ディレクトリ、シンボリックリンク、他アプリファイルと一切重複しない専用ディレクトリへ `CONTEXT_MONITOR_STATE_DIR` を設定していない限り**拒否**されます（インストール削除やデータ変更を行わず非ゼロ終了）。 |

#### GitHub またはローカルチェックアウト（`node install.mjs`）からのアンインストール

`install.mjs` は自己完結型の `uninstall.mjs` を `~/.gemini/config/plugins/context-monitor/` に配置するため、ソースフォルダを削除した後でも実行できます。

1. *（任意）* ファイルを変更せずに予定アクション・レガシー `.state/` 保護・スコープ検証を事前確認：
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --dry-run
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --dry-run
     ```
2. 既定のアンインストールを実行（App プラグインと検出された IDE 拡張を削除し、外部状態を保持、レガシー `.state/` を SHA-256 検証付きで移行）：
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"
     ```
3. *（任意）* 解決された単一のプラグイン専用状態ディレクトリも同時に削除（`--keep-prefs` を併用すると削除前に `prefs.json` をバックアップ＆SHA-256 検証）：
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --remove-data --keep-prefs
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --remove-data --keep-prefs
     ```
   - Marketplace/`agy plugin` も併用していて残存するホスト側ミラーも削除したい場合は、`~/.gemini/antigravity/plugin_data/context-monitor/` のみを削除してください（親ディレクトリ `plugin_data/` は絶対に削除しないでください）。

**期待される結果:** 既定のアンインストールでは `~/.gemini/config/plugins/context-monitor/`（および検出された IDE 拡張エントリ）が削除され、ローカル状態が保持または SHA-256 検証付きで移行され、終了コード `0` で完了します。ファイルロックやレガシー `.state/` 競合がある場合は非ゼロで終了し、所有権マニフェストと元データを保持したまま残存パスを表示します。

#### Google Antigravity Marketplace / `agy plugin` からのアンインストール

1. **Customizations > Installed** から削除するか、以下を実行します。
   ```bash
   agy plugin uninstall context-monitor
   ```
2. *（任意）* Context Monitor 専用のローカル状態コピーを削除する場合は、以下の専用ディレクトリのみを削除してください（親の `plugin_data/` は削除しないでください）。
   - `~/.gemini/antigravity/plugin_data/context-monitor/`
   - `~/.gemini/config/context-monitor-state/`

#### スタンドアロン Antigravity IDE `.vsix` のアンインストール

1. IDE の Extensions ビューから **Context Monitor — Meta Mind** をアンインストールし、ウィンドウを再読み込みします。
2. *（任意）* IDE と CLI が共有するローカル状態を削除する場合は `~/.gemini/config/context-monitor-state/` を削除します（Marketplace/`agy` も併用していた場合は必要に応じて `~/.gemini/antigravity/plugin_data/context-monitor/` も削除）。

---

## ターミナルCLIモード

**PowerShell、Windows Terminal、macOS Terminal/iTerm2、Linux/tmux** から **追加 AI トークン 0** でコンテキスト使用量をリアルタイム監視できます。

- **macOS / Linux (Bash):**
  ```bash
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --watch --lang ja
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang ja
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --list --lang ja
  ```
- **Windows (PowerShell):**
  ```powershell
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --watch --lang ja
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang ja
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --list --lang ja
  ```

| フラグ | 説明 |
|---|---|
| `--watch`, `-w` | ライブダッシュボードをその場で自動更新し続ける |
| `--interval <1..60>` | `--watch` の更新間隔（秒、既定値：`2`） |
| `--oneline` | シェルプロンプトや `tmux` ステータスバー向けの 1 行コンパクト要約 |
| `--list` | 全ワークスペースの最近のユーザー会話を一覧表示（子ワーカーは除外） |
| `--conv <id>` | 特定の会話 UUID を指定して表示 |
| `--lang <code>` | 出力言語を指定（`ja`、`en`、`vi`、`ko`、`zh-CN`、`zh-TW` 等） |
| `--json` | 秘匿情報を除去したサニタイズ済み JSON スナップショットを出力 |
| `--no-color` | パイプ処理やログ出力向けに ANSI カラーを無効化 |

---

## 実測パフォーマンス特性

*（計測環境：Windows 11 x64、Node.js v26.5.0、8.60 MB / 14,000 行の合成 JSONL ログ）：*
- **ウォームキャッシュヒット（変更なし、常駐 MCP/IDE プロセス）：** `~3.5–4.7 ms`（`parseTranscriptCached` が `(mtimeMs, size, ino)` によりディスク I/O をスキップ）。
- **1 行増分追記（常駐 MCP/IDE プロセス）：** `~4.1–6.4 ms`（8.60 MB 全体を再読込せず、最後の確定改行オフセット以降の追記バイトのみ読み込み）。
- **コールド全量パース（8.60 MB / 14,000 行）：** `~35–53 ms`。
- **コールドライフサイクルフック（8.60 MB に対する `node hooks/track-context.mjs`）：** 中央値 `~150 ms`（5 回計測で `140–162 ms`、Node.js 起動および全量パース込み）。

---

## ソースからのビルドとコントリビューション

**コントリビューターの前提条件:** **Node.js 20 以上**（`@modelcontextprotocol/ext-apps@1.7.5` が `engines.node >= 20` を宣言）および `npm`。

すべてのランタイム成果物（`plugin/server/ui.html`、`plugin/server/mcp-server.bundle.mjs`、`ide-extension/dist/extension.cjs`、`ide-extension/dist/ui.html`、`ide-extension/dist/context-monitor-ide.vsix`）と `THIRD_PARTY_NOTICES.md` は事前ビルド済みのため、エンドユーザーが `npm install` を実行する必要はありません。

GitHub Actions CI では 2 段階の検証を実行します。
- **`npm` 不要ランタイムのスモークテスト：** `windows-latest`・`macos-latest`・`ubuntu-latest` 上で **Node 18 / 20 / 22** を検証。
- **ソースビルド・監査・バイト単位パリティ・全回帰テスト：** `windows-latest`・`macos-latest`・`ubuntu-latest` 上で **Node 20 / 22** を検証。

リポジトリルートから以下を実行します。

```bash
# 1. ピン留め済み依存関係をインストールし、全ランタイムバンドルとサードパーティ表記を再ビルド (Node 20+)
cd plugin
npm ci
npm audit --omit=dev --package-lock-only
npm run build
cd ..

# 2. 自動回帰テストスイートを全件実行
node tests/verify-all.mjs

# 3. ローカル Node フォールバックスキーマ＆パリティ検証を実行
node scripts/validate-plugin-fallback.mjs

# 4. 公式 Google Antigravity CLI 厳格検証を実行（agy 導入済みの場合）
agy plugin validate --strict plugin

# 5. 差分確認のうえローカルの Antigravity App & IDE へ安全にデプロイ
node scripts/diff-with-live.mjs --check
node scripts/deploy-to-antigravity.mjs --dry-run
node scripts/deploy-to-antigravity.mjs
```

---

## ドキュメント

### 日本語ドキュメント
- [日本語 詳細ガイド・動作原理・トラブルシューティング](./GUIDE.md)

### 英語メインドキュメント・技術リファレンス
- [English Overview & Quickstart](../../README.md)
- [技術原理と多言語アーキテクチャ（英語）](../HOW_IT_WORKS.md)
- [アーキテクチャ概要](../ARCHITECTURE.md)
- [データ契約とスキーマ](../DATA_CONTRACTS.md)
- [プラットフォームの境界と知見](../PLATFORM_BOUNDARIES.md)
- [トラブルシューティングガイド（英語）](../TROUBLESHOOTING.md)
- [Antigravity Marketplace 公開準備チェックリスト](../MARKETPLACE_READINESS.md)
- [GitHub & Marketplace リリースガイド（EN / VI）](../GITHUB_RELEASE_GUIDE.md)
- [変更履歴（Changelog）](../../CHANGELOG.md)
- [Tiếng Việt (ベトナム語概要)](../../README.vi.md)

---

## ライセンスと法的事項

- **開発・メンテナンス:** David Pham — **Meta Mind**（<https://metamind.vip> · <contact@metamind.vip> · Telegram: [https://t.me/metamindvip](https://t.me/metamindvip)）
- **ソフトウェアライセンス:** [PolyForm Noncommercial License 1.0.0](../../LICENSE)（`SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0`）。本ライセンスは**非商用ソースアベイラブルライセンス**であり、OSI 承認のオープンソースライセンスでは**ありません**。

| 利用形態 | 許可 |
|---|---|
| 個人利用、学習、研究、趣味プロジェクト、非営利プロジェクト | **可 — 無料** |
| ソースコードの閲覧、バグ報告、Pull Request の提出 | **可** *（[コントリビューションガイド](../../CONTRIBUTING.md) 参照）* |
| `LICENSE`・`NOTICE`・`TRADEMARK.md`・`THIRD_PARTY_NOTICES.md` を保持した非商用利用・改変・再配布 | **可** *（[PolyForm Noncommercial License 1.0.0](../../LICENSE) の条件内）* |
| 商用利用、再販、有料講座・バンドルへの組み込み、SaaS、有償提供 | **不可** — <contact@metamind.vip> からの書面による商用ライセンスが必要 |
| フォークや非公式配布物での **Meta Mind** 名称またはロゴの使用 | **不可** *（[商標ガイドライン](../../TRADEMARK.md) 参照）* |

- [著作権および帰属表記](../../NOTICE)
- [サードパーティオープンソース表記](../../THIRD_PARTY_NOTICES.md)
- [プライバシーポリシー（完全ローカルおよびプラグイン・ホスト境界）](../../PRIVACY.md)
- [セキュリティポリシー](../../SECURITY.md)
- [商標ガイドライン](../../TRADEMARK.md)
- [コントリビューションガイド](../../CONTRIBUTING.md)
- [サポートガイド](../../SUPPORT.md)
- **免責事項:** 本プロジェクトは **Meta Mind** による独立したコミュニティプロジェクトであり、Google LLC との提携・推奨・後援関係はありません。Google および Google Antigravity は Google LLC の商標です。
