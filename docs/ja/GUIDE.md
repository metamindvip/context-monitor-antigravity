# Context Monitor 詳細ガイド・動作原理・トラブルシューティング（`v3.5.1`）

[← 概要とクイックスタート](./README.md) | [English Technical Guide](../HOW_IT_WORKS.md) | [Tiếng Việt](../vi/HUONG_DAN_CHI_TIET.md)

本ガイドでは、**Context Monitor** が Google Antigravity 内部でどのようにトークンを正確に計測しているか、UI の 4 つのゾーンの使い方、15 言語の自動同期メカニズム、およびトラブル発生時の対処手順を技術的にわかりやすく解説します。

---

## 1. トークンの正確な読み取りと計算メカニズム

Context Monitor は**ネットワーク通信の傍受を行わず**、**API リクエストに介入せず**、**バックグラウンドで AI を呼び出すこともありません**。Google Antigravity がローカルディスクに記録している構造化ログ（`transcript.jsonl`）を読み取り専用で観察します。

1. **3 つの brain ディレクトリ限定アクセスと `realpathSync` 境界検証:**
   - 読み取りを許可するルートは以下の 3 ディレクトリのみです。
     - `~/.gemini/antigravity/brain/`（Antigravity App）
     - `~/.gemini/antigravity-ide/brain/`（Antigravity IDE）
     - `~/.gemini/antigravity-cli/brain/`（Antigravity CLI）
   - 2〜3 倍軽量な `transcript.jsonl` を優先して読み込みます（存在しない場合のみ `transcript_full.jsonl` にフォールバック）。
   - すべての候補パスは**最終解決された実体ファイル**に対して `fs.realpathSync()` で境界包含チェックを実施し、3 ディレクトリ外へ抜けるシンボリックリンクや Windows ジャンクションを拒否します。
2. **高速な増分バイトオフセットパーサー（Incremental Byte-Offset Parser）:**
   - 長時間の会話ログ（例：8.6 MB / 14,000 行）を 2 秒ごとに先頭から読み直すことはありません。常駐 MCP / IDE プロセスの `parseTranscriptCached` は `(mtimeMs, size, ino)` と末尾・中間のバイト指紋をキャッシュし、最後に確定した改行位置のバイトオフセットを保持します。
   - ファイルに変更がなければディスク読込をスキップし（`~3.5–4.7 ms`）、新ターンが追記された場合も末尾の差分バイトのみをデコードします（`~4.1–6.4 ms`）。ファイルが切り詰め・上書きされた場合は自動で検知し、クリーンに全量再パースします。
3. **コンテキスト使用量とキャッシュ率の厳密式（`PLANNER_RESPONSE`）:**
   - 正のコンテキスト量を持つ最新の `PLANNER_RESPONSE` ステップを参照します（一時的な 0 トークンのエラーや処理中ステップを除外し、ゲージが 0 へちらつくのを防ぎます）。
     - **現在のコンテキスト使用量:** `currentContextTokens = input_tokens + cache_read_tokens`
     - **キャッシュヒット率:** `(cache_read_tokens / currentContextTokens) × 100%`
     - **使用率:** `(currentContextTokens / 有効上限) × 100%`
   - `analyzeConversation()` は完全に読み取り専用であり、2 秒ごとのポーリングで**ディスク書き込みゼロ**・**トークン消費ゼロ**を保ちます。
4. **実測合計と厳密一致する内訳および `CHECKPOINT` リセット:**
   - 静的オーバーヘッド（`GEMINI.md` / `AGENTS.md` / `.agents/rules/` を Antigravity の `20K` 予算上限まで 1:1 で計測した `メモリ / Rules`、`Skills`、`カスタムエージェント`、`システムプロンプト`、`MCPツール` 定義）は実測値のまま保持します。
   - 動的カテゴリ（`メッセージ`、`MCPツール`、`システムツール`、`Checkpoint要約`、`前回更新からの増加`）を比率調整し、使用中カテゴリの合計が整数 1 トークン単位で `currentContextTokens` と一致するように計算します。
   - モデルの既定上限を使用している場合（カスタムしきい値未設定時）は **8% の圧縮用リザーブ領域（`圧縮用リザーブ領域`）** を空き容量の範囲内で表示し、バーが `100%` を超えないようにします。
   - ネイティブ `CHECKPOINT` が記録されると動的カウンタをリセットし、新サイクルの初回モデル応答が届くまで `awaitingPostCheckpoint` 状態を有効にして、圧縮前の古い数値で誤って警告が鳴るのを防ぎます。

---

## 2. UI 4 つのゾーンの詳細ガイド

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Context Monitor のサイドパネル全体表示（ダーク・ライト両テーマ）" width="100%" />
</p>

### ゾーン 1 — 環境とローカル累計統計（`環境`）
- **Meta Mind ロゴと分離バッジ:** **`🔒 このチャット`** はサイドパネルが現在のチャットウィンドウに独立固定され、他プロジェクトに割り込まれない状態を示します。自動追従時は **`全プロジェクト`** と表示されます。
- **言語ピッカー（`EN ▾` / `JA ▾`）:** クリックまたはキーボード矢印キーで `自動（Antigravityに同期）` と 15 言語を切り替えられます。変更は App・IDE・CLI 間で同期されます。
- **`⚡ Orchestrator` カード:** Antigravity がマルチモデル構成（`Planner → Executor`）で動作している際に自動表示され、引き継ぎ回数、各ロールのターン数、共通上限を確認できます。
- **`ローカル消費量（全プロジェクト）`（7 日・5 時間）:** この PC 上の全プロジェクトのセッションログを集計（`新規入力 + 出力` およびキャッシュ読込）し、**`プロジェクト・モデル別内訳`** を展開できます。*（透明性注記：ローカルログの集計値であり、Google AI 公式アカウントの `%` クォータではありません。アカウント残量はチャット内の **Usage** で確認してください。）*
- **2 つのクイックトグル:**
  - `チャット内にトークン行を表示`：モデルへ送信せずチャット内にコンパクトな進捗行を表示（消費 **`0` トークン**）。
  - `新規チャット時に自動で開く`：全プロジェクト共通設定。Antigravity App で新しいチャットを始めた 1 ターン目にサイドパネルを自動で開きます（Subagent・`/swarm` は自動スキップ）。

### ゾーン 2 — Subagent / `/swarm` チームボード（`Subagentチーム（このチャット）`）
- 現在のチャットで Subagent または `/swarm` が起動されたときにのみ自動表示され、他プロジェクトとは完全に分離されます。
- 当該チャットディレクトリ内の `.system_generated/swarm/members.json`、`.system_generated/subagents/*.json`、および子ログを直接読み取ります。
- 各メンバーのリアルタイム状態（`実行中` / `待機中` / `完了` / `停止`）、役割と最新操作、使用モデル、ターン数、経過時間、個別コンテキストバー、子合計・チーム全体合計を表示します。
- **安全免除:** メッセージ確認前に親子メタデータを検証するため、Subagent や `/swarm` ワーカーがユーザーのしきい値で強制停止されることはありません。

### ゾーン 3 — このセッションのコンテキスト（`このセッションのコンテキスト`）
- **マルチカラーバーと増加速度予測（`+X/ターン · 圧縮まで約 N ターン`）:** 今サイクルの直近ステップから中央値ブレンドで算出した平均増加ペースに基づき、しきい値や圧縮までの残りターン目安を表示します。
- **しきい値としきい値到達時の動作（`しきい値` & `しきい値到達時`）:**
  - チャットごとに独立して設定でき、**`新規チャットの既定に保存`** で今後の新規チャットにも引き継げます。
  - 既定動作は **`簡潔ヒント＆/compact案内（自動圧縮なし）`**（`auto_compact`）で、チャットを強制ロックせず簡潔な応答を促します。
  - 任意の **`しきい値でループを自動一時停止`**（`pause_at_limit`）はエージェントの内部ツールループ（`invocationNum >= 1`）のみを 1 サイクルにつき 1 回一時停止し、ユーザー自身のメッセージ（`invocationNum === 0`）は**決してブロックしません**。
- **3 枚の KPI カード:** `新規入力`（直前ターンの非キャッシュトークン）、`キャッシュ読込`（直前キャッシュ量・ヒット率・セッション平均、キャッシュ低下警告付き）、`出力（チャット）`（直前ターン出力とセッション累計出力）。
- **`/compact をコピーして続行` と `Compact /停止`:**
  - **`/compact をコピーして続行`** をクリックすると厳密な 8 文字の `/compact`（末尾スペースなし）をクリップボードにコピーし、15 分間有効なワンショット続行フラグを有効化します。チャット入力欄へ貼り付け（Windows/Linux は `Ctrl+V`、macOS は `⌘V`）→ `Enter` で青い `compact` チップを選択 → もう一度 `Enter` で送信するとネイティブ `CHECKPOINT` 圧縮が走り、完了直後に `Stop` フックが AI へ作業続行を自動指示します。
  - **`Compact /停止`** は `/compact` をコピーしつつ自動続行フラグを解除します（圧縮完了後に一時停止してユーザーの指示を待ちます）。

### ゾーン 4 — 8 種の詳細診断ドロワー

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor の 8 種の詳細診断ドロワー展開画面" width="460" />
</p>

1. **トークン消費が多いステップ:** 今サイクルでコンテキスト増加が大きかった上位 5 ステップと具体的な要因（読込ファイル、実行コマンド、編集内容）。
2. **MCPツール:** 有効な MCP サーバー一覧と読込方式（`常時読込` / `必要時読込`）。
3. **メモリ / Rules:** `GEMINI.md`・`AGENTS.md`・`.agents/rules/` 各ファイルのサイズと `20K` 予算に対する内訳（省略表示あり）。
4. **検出されたSkills:** メタデータが読み込まれた Skills 一覧。
5. **カスタムエージェント:** ワークスペースで検出されたカスタムエージェント定義一覧。
6. **圧縮履歴（Checkpoint）:** 過去の圧縮履歴（`圧縮前 → 圧縮後`）。
7. **ターン別コンテキスト推移:** 直近モデルターンごとのコンテキスト増加推移グラフ。
8. **しきい値イベント（このチャット）:** このチャットウィンドウのみで発生したヒント・一時停止履歴。

---

## 3. 15 言語の自動同期システムと優先順位

<p align="center">
  <img src="../assets/widget-multilingual-showcase.png" alt="Context Monitor の 15 言語ピッカーと多言語表示例" width="100%" />
</p>

全 15 言語パックは依存関係ゼロの単一モジュール `plugin/lib/i18n.mjs` に収められ、**App サイドパネル**、**IDE ステータスバーとサイドバー**、**チャット内トークン行**、**しきい値警告**、**`/compact` 続行指示**、**`/context` 要約**、**レポートをコピー**、および **ターミナル CLI（`--lang`）** で共通利用されます。

言語の解決は次の 4 段階の優先順位で行われます。
1. **明示的な CLI フラグ:** ターミナル CLI 実行時の `--lang <コード>`（例：`--lang ja`）。
2. **保存済みユーザー設定:** ヘッダーピッカーで選択し `prefs.json` に保存された言語コード。
3. **`Auto` 自動同期モード（既定）:** Antigravity App の `hostContext.locale` または Antigravity IDE の `vscode.env.language` を読み取り、BCP-47 タグを正規化します（`zh-TW` / `zh-HK` / `zh-MO` / `zh-Hant` → `zh-TW`、その他 `zh*` → `zh-CN`）。
4. **既定フォールバック:** 未対応ロケールの場合は **English (`EN`)** にフォールバックします。

数値フォーマットはベトナム語（`VI`）のみカンマ小数点と `N / Tr / Tỷ` を使用し、日本語（`JA`）を含むその他 14 言語はドット小数点と **`K / M / B`** を統一使用します（ツールチップ内の正確な整数は `ja-JP` 等のロケール書式で表示）。

---

## 4. トラブルシューティング（よくある問題と解決策）

### 1. アップデート後もサイドパネルが古いバージョンのまま表示される
- **原因:** サイドパネルのタブが開いたままだと、Antigravity が古い `ui.html` をキャッシュし続けます。
- **解決策:** **Context Monitor** タブの **`×`** をクリックして閉じ、チャットで `/context` を実行（または **`+` → Context Monitor**）して最新の UI を再読み込みしてください。

### 2. macOS で `node: command not found` エラーが出る
- **原因:** Finder・Dock・Spotlight から起動した macOS GUI アプリの `PATH` は最小限（`/usr/bin:/bin:/usr/sbin:/sbin`）であり、Homebrew、`nvm`、`fnm`、`volta`、`mise`、`asdf` のパスを含みません。
- **解決策:** 手動コピーではなく必ず `node "./install.mjs"` でインストールしてください。インストーラーが `bin/run-node.sh` を生成し、検証済みの Node.js 18+ パスをインストール先に組み込みます。

### 3. Antigravity IDE でステータスバーやサイドバーアイコンが表示されない
- **対処 1:** コマンドパレット（Windows/Linux は `Ctrl+Shift+P`、macOS は `Cmd+Shift+P`）から **Developer: Reload Window** を実行します。
- **対処 2:** メニューの **View → Appearance → Status Bar** が有効になっているか確認します。
- **対処 3（`.vsix` 手動導入）:** **Extensions → `...` → Install from VSIX...** から `ide-extension/dist/context-monitor-ide.vsix` を選択し、ウィンドウを再読み込みします。

### 4. `+ → Context Monitor` で開き直すと別のプロジェクトのチャットが表示される
- **原因:** `+` ボタンから手動起動する場合、Antigravity は `conversationId` を渡しません。
- **解決策:** `v3.5.0` ではこの未紐付け起動（`bindingSource: 'fallback'`）を自動判別し、別プロジェクトへ誤固定せず `最新のアクティブチャットを自動追従` へ切り替えて最近のチャット一覧を先読み表示します。上部のドロップダウンから対象チャットを 1 クリックで選択するか、チャット欄で `/context` を実行して即座に固定してください。

### 5. 新規チャット 1 ターン目送信時にウィンドウを最小化していたため自動で開かなかった
- **原因:** Antigravity ウィンドウが最小化されている間、ホストはサイドパネルの自動オープン要求を無視します。
- **自動リカバリの仕組み:** パネルが初めて `aux_pane` にマウントされると `panelConnectedAt` が一度だけ記録されます。これが未記録のままの場合、`hooks/track-context.mjs` が段階的バックオフ（`30s → 60s → 2m → 4m → 8m`）で最大 6 回（ターン内）/ 8 回（総ユーザーターン）まで静かに再試行します。一度マウントされれば再試行は永久に停止します。最小化中に会話が終わった場合や 8 回の上限に達した場合は、`/context` を入力するか **`+` → Context Monitor** から開いてください。

### 6. 不具合報告用のクイック CLI 診断コマンド
GitHub Issue の起票、メール（**<contact@metamind.vip>**）、または Telegram（[https://t.me/metamindvip](https://t.me/metamindvip)）でお問い合わせの際は、以下の診断結果（秘匿情報除去済み）を添えていただけると迅速に調査できます。

- **macOS / Linux (Bash):**
  ```bash
  node -v
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang ja
  ```
- **Windows (PowerShell):**
  ```powershell
  node -v
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang ja
  ```

### 7. アンインストールと状態ディレクトリのクイックリファレンス
- **状態ディレクトリの解決順:** 1) `CONTEXT_MONITOR_STATE_DIR` → 2) ホスト `PLUGIN_DATA` / `ANTIGRAVITY_PLUGIN_DATA`（通常 `~/.gemini/antigravity/plugin_data/context-monitor/`）→ 3) `~/.gemini/config/context-monitor-state/`。
- **既定アンインストール**（Bash：`node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"`、PowerShell：`node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"`）は App プラグインと既定の IDE 拡張を削除し、外部状態を**保持**した上でレガシー `.state/` を SHA-256 検証付きで移行します（競合・ロック・コピー失敗時は元データを保持して非ゼロ終了）。
- **`--dry-run`** はファイルを一切変更せず、所有権・カスタムスコープ・状態解決・レガシー `.state/` 競合チェックを本番同様に実行します。
- **`--remove-data`** は解決された**単一**のプラグイン専用状態ディレクトリと削除対象プラグイン内のレガシー `.state/` のみを削除し、未削除のホスト / 共有ミラーパスがあれば表示します。`--keep-prefs` を併用すると JSON 検証と SHA-256 読み戻し確認付きで `prefs.json` をバックアップし、失敗時は削除を行わず中止します。
- **カスタムターゲット**（`--target` / `--ide-ext-dir`）はそのインストールのみを対象とし、`CONTEXT_MONITOR_STATE_DIR` が共有状態・ホスト plugin-data・保護ディレクトリ・シンボリックリンク・他アプリファイルと重複しない専用ディレクトリを指していない限り `--remove-data` を拒否します。
