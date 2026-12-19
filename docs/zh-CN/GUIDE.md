# Context Monitor 详细使用指南、工作原理与故障排查（`v3.6.0`）

[← 概览与快速开始](./README.md) | [English Technical Guide](../HOW_IT_WORKS.md) | [Tiếng Việt](../vi/HUONG_DAN_CHI_TIET.md)

本指南以清晰、准确的技术视角，详细说明 **Context Monitor** 如何在 Google Antigravity 内部读取并计算 Token、界面四个功能区域的完整用法、15 种语言自动同步机制，以及常见问题的排查与解决方法。

---

## 1. Token 精确读取与计算机制

Context Monitor **不截获网络流量**、**不修改 API 请求**，也**不调用后台大模型**。它作为纯本地只读观察者，直接读取 Google Antigravity 写入本机磁盘的结构化会话日志（`transcript.jsonl`）：

1. **严格的 3 目录只读范围与 `realpathSync` 边界校验：**
   - 仅允许访问 Google Antigravity 的三个本地日志根目录：
     - `~/.gemini/antigravity/brain/`（Antigravity App）
     - `~/.gemini/antigravity-ide/brain/`（Antigravity IDE）
     - `~/.gemini/antigravity-cli/brain/`（Antigravity CLI）
   - 优先读取体积小 2–3 倍的精简日志 `transcript.jsonl`（仅在缺失时回退至 `transcript_full.jsonl`）。
   - 每次访问前都会对**最终解析出的真实文件路径**执行 `fs.realpathSync()` 边界校验；任何指向这三个目录之外的符号链接（symlink）或 Windows 联接点（junction）都会被直接拒绝。
2. **高性能增量字节偏移解析器（Incremental Byte-Offset Parser）：**
   - 长对话日志可能达到数千行（例如 8.6 MB / 14,000 行）。常驻 MCP 与 IDE 进程内的 `parseTranscriptCached` 会缓存文件指纹 `(mtimeMs, size, ino)` 以及尾部与中段校验片段，并记录最后一次已提交的换行字节偏移量。
   - 每 2 秒轮询时，若文件未变化直接命中热缓存（`~3.5–4.7 ms`）；若 Antigravity 追加了新轮次，解析器仅定位到末尾并解码新增字节（`~4.1–6.4 ms`）。若文件被截断或原地重写，缓存会自动察觉并执行一次干净的全量解析。
3. **上下文占用与缓存命中精确公式（`PLANNER_RESPONSE`）：**
   - 读取最近一条上下文大于 `0` 的有效 `PLANNER_RESPONSE` 步骤（自动跳过瞬时 `0` Token 报错或传输中步骤，防止进度条闪烁回零）：
     - **当前实际上下文占用：** `currentContextTokens = input_tokens + cache_read_tokens`
     - **提示词缓存命中率：** `(cache_read_tokens / currentContextTokens) × 100%`
     - **上下文占用百分比：** `(currentContextTokens / 生效上限) × 100%`
   - `analyzeConversation()` 保持 100% 纯只读，轮询过程**零磁盘写入**、**零模型消耗**。
4. **总和精确对齐的分类拆解与 `CHECKPOINT` 周期重置：**
   - 静态环境开销（按 1:1 实测并受限于 Antigravity `20K` 预算的 `GEMINI.md` / `AGENTS.md` / `.agents/rules/` 规则文件，加上 `Skills`、`自定义智能体`、`系统提示词` 与 `MCP` 定义）保持原始测量值不缩放。
   - 动态对话分类（`对话消息`、`MCP 工具`、`系统工具`、`Checkpoint 压缩摘要`、`距上次更新增量`）按比例平滑对齐，确保全部已占用分类之和在整数层面严格等于 `currentContextTokens`。
   - 使用模型默认上限（未设自定义阈值）时，界面会展示 **8% 压缩预留缓冲（`压缩预留缓冲`）**，并受剩余空间约束，避免进度条溢出 `100%`。
   - 当原生 `CHECKPOINT` 事件写入日志后，动态累计池立即清零并开启新周期；在新周期首条有效模型回复到达前，工具会启用 `awaitingPostCheckpoint` 保护状态，防止压缩前的旧峰值触发误报。

---

## 2. 界面四大功能区域详解

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Context Monitor 侧边面板深色与浅色完整视图" width="100%" />
</p>

### 区域 1 — 环境与本机滚动统计（`环境`）
- **Meta Mind 标识与窗口隔离标签：** 徽章 **`🔒 仅当前对话`** 表明此侧边面板已独立锁定至当前对话窗口，不会被其他项目的活跃聊天抢占；若手动切换为自动跟随，则显示 **`全部项目`**。
- **语言选择器（`EN ▾` / `ZH-CN ▾`）：** 点击或使用键盘方向键即可在 `自动（同步 Antigravity）` 与 15 种语言间切换，设置自动跨 App、IDE 与 CLI 同步。
- **`⚡ Orchestrator` 卡片：** 当 Antigravity 启用多模型编排（`Planner → Executor`）时自动出现，展示交接次数、各角色轮次与共享窗口上限。
- **`本机用量统计（全部项目）`（近 7 天 & 近 5 小时）：** 汇总本机所有项目的本地会话日志 Token（`新输入 + 输出` 与缓存读取），支持展开 **`按项目与模型分布`**。*（透明说明：此数据为本机日志累计值，并非 Google AI 官方账号 `%` 配额；账号配额请查看聊天框内的 **Usage**。）*
- **两个快捷开关：**
  - `在对话中显示 Token 行`：在当前对话流中插入一行紧凑状态条，不发送给模型（消耗 **`0` Token**）。
  - `新对话时自动打开`：全局设置，在 Antigravity App 中所有项目的新对话第 1 轮自动展开侧边面板（自动跳过 Subagent 与 `/swarm` 节点）。

### 区域 2 — Subagent 与 `/swarm` 协作队面板（`Subagent 协作队（当前对话）`）
- 仅在当前对话启动了子代理或 `/swarm` 时自动显示，与其他项目完全隔离。
- 直接读取当前对话目录内的 `.system_generated/swarm/members.json`、`.system_generated/subagents/*.json` 与各子代理日志。
- 展示每位成员的真实状态（`运行中` / `等待中` / `已完成` / `已停止`）、角色与最新动作、模型、轮次、运行时长、独立上下文进度条，以及子体与全队合计消耗。
- **安全豁免保障：** 在检查对话消息前即验证父子注册关系，所有 Subagent 与 `/swarm` 工作节点均永久免受用户阈值暂停影响。

### 区域 3 — 当前对话上下文仪表盘（`当前对话上下文`）
- **多色进度条与增速预测（`+X/轮 · 约 N 轮触及压缩`）：** 基于当前周期最近若干步的中位数平滑增速，估算距离阈值或原生压缩还剩大约多少轮。
- **预警/暂停阈值与达到阈值时的策略（`预警/暂停阈值` & `达到阈值时`）：**
  - 每个对话窗口可独立设定阈值与策略，也可点击 **`设为新对话默认`** 将当前配置保存为后续新对话的默认值。
  - 默认策略为 **`精简提示并建议 /compact（不自动压缩）`**（`auto_compact`）：温和提醒模型精简回复，**绝不锁死对话**。
  - 可选策略 **`达到阈值时自动暂停循环`**（`pause_at_limit`）：仅在代理内部工具循环（`invocationNum >= 1`）时暂停，且每个压缩周期最多触发一次，**绝不拦截**用户自己发送的消息（`invocationNum === 0`）。
- **三项核心 KPI 卡片：** `新输入`（上轮未命中缓存的新 Token）、`缓存读取`（上轮命中量、命中率与会话均值，附缓存骤降预警）以及 `输出（本对话）`（上轮输出与本对话累计输出）。
- **`复制 /compact 并继续` 与 `Compact /停止`：**
  - 点击 **`复制 /compact 并继续`** 会向剪贴板复制精确的 8 字符 `/compact`（无尾随空格），同时激活 15 分钟有效的一次性续跑标记。粘贴（Windows/Linux 按 `Ctrl+V`，macOS 按 `⌘V`）到聊天输入框后，按 `Enter` 选中蓝色 `compact` 候选项，再按 `Enter` 发送即可触发原生 `CHECKPOINT` 压缩；压缩完成后 `Stop` Hook 会自动通知 AI 继续当前任务。
  - 点击 **`Compact /停止`** 仅复制 `/compact` 并取消自动续跑标记（压缩完成后暂停等待您的下一步指示）。

### 区域 4 — 8 项深度诊断抽屉

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor 全部 8 项深度诊断抽屉展开视图" width="460" />
</p>

1. **最耗 Token 的步骤：** 列出本压缩周期内增幅最大的前 5 步，并标明具体诱因（读取的文件、执行的命令或编辑操作）。
2. **MCP 工具：** 显示当前启用的 MCP 服务器清单及加载方式（`预加载` 或 `按需加载`）。
3. **记忆 / Rules 文件：** 逐一列出 `GEMINI.md`、`AGENTS.md`、`.agents/rules/` 的实际占用与 `20K` 预算对比（含截断标识）。
4. **已检测 Skills：** 列出当前对话已加载元数据的 Skills。
5. **自定义智能体：** 列出当前工作区检测到的自定义智能体定义。
6. **压缩历史（Checkpoint）：** 记录历次压缩前后的上下文变化（`压缩前 → 压缩后`）。
7. **按模型轮次增长曲线：** 可视化展示最近模型轮次的上下文增长轨迹与工具调用情况。
8. **阈值触发记录（本对话）：** 仅记录当前对话窗口触发过的提示或暂停历史。

---

## 3. 15 种语言自动同步系统与优先级

<p align="center">
  <img src="../assets/widget-multilingual-showcase.png" alt="Context Monitor 15 语言切换与多语言界面示例" width="100%" />
</p>

全部 15 套语言包均打包在零依赖模块 `plugin/lib/i18n.mjs` 中，由 **App 侧边面板**、**IDE 状态栏与侧边栏**、**对话内状态行**、**阈值告警**、**`/compact` 续跑提示**、**`/context` 摘要**、**复制报告**与 **终端 CLI（`--lang`）** 统一共享。

语言解析严格按以下 4 级优先级执行：
1. **显式 CLI 参数：** 运行终端 CLI 时传入的 `--lang <代码>`（例如 `--lang zh-CN`）。
2. **已保存的用户偏好：** 在顶部语言选择器手动选定并写入 `prefs.json` 的语言代码。
3. **`Auto` 自动同步模式（默认）：** 自动读取 Antigravity App 的 `hostContext.locale` 或 Antigravity IDE 的 `vscode.env.language`，并规范化 BCP-47 标签（其中 `zh-TW` / `zh-HK` / `zh-MO` / `zh-Hant` 映射为 `zh-TW`，其余 `zh*` 映射为 `zh-CN`）。
4. **默认回退语言：** 未匹配到支持列表时自动回退至 **English (`EN`)**。

数值格式化规则：越南语（`VI`）使用逗号小数与 `N / Tr / Tỷ` 单位；其余 14 种语言（含 `ZH-CN`）统一使用小数点与国际通用紧凑单位 **`K / M / B`**，悬停精确整数则使用对应区域的原生千分位格式（`zh-CN`）。

---

## 4. 常见问题排查（Troubleshooting）

### 1. 更新插件后，侧边面板仍显示旧版本界面
- **原因：** 当侧边面板标签页保持打开状态时，Antigravity 会缓存已加载的 `ui.html`。
- **解决方法：** 点击 **Context Monitor** 标签页上的 **`×`** 将其关闭，然后在对话中输入 `/context`（或点击 **`+` → Context Monitor**）重新加载最新界面。

### 2. macOS 提示 `node: command not found`
- **原因：** 从 Finder、Dock 或 Spotlight 启动的 macOS 图形应用只继承极简 `PATH`（`/usr/bin:/bin:/usr/sbin:/sbin`），不包含 Homebrew、`nvm`、`fnm`、`volta`、`mise` 或 `asdf` 中的 Node 路径。
- **解决方法：** 请始终使用 `node "./install.mjs"` 安装（避免手动裸复制 `plugin/`）。安装脚本会生成并配置 `bin/run-node.sh` 启动器，将已验证的 Node.js 18+ 绝对路径绑定到当前安装中。

### 3. Antigravity IDE 中看不到状态栏或侧边栏图标
- **方法 1：** 打开命令面板（Windows/Linux 按 `Ctrl+Shift+P`，macOS 按 `Cmd+Shift+P`），执行 **Developer: Reload Window**。
- **方法 2：** 确认菜单 **View → Appearance → Status Bar** 已勾选启用。
- **方法 3（手动安装 `.vsix`）：** 在 IDE 中点击 **Extensions → `...` → Install from VSIX...**，选择 `ide-extension/dist/context-monitor-ide.vsix` 并重新加载窗口。

### 4. 通过 `+ → Context Monitor` 打开面板时显示了其他项目的对话
- **原因：** 点击 `+` 手动打开侧边面板时，Antigravity 不会向插件传入 `conversationId`。
- **解决方法：** `v3.5.0` 会自动识别此类无绑定启动（`bindingSource: 'fallback'`），不再错误锁定到其他项目的对话，而是切换为 `自动跟随最新活跃对话` 并预加载近期对话列表。您可以在顶部下拉框中一键选中当前对话，或在目标对话中输入 `/context` 立即锁定。

### 5. 发送新对话首轮消息时窗口被最小化，导致面板未自动打开
- **原因：** 当 Antigravity 窗口处于最小化状态时，宿主会忽略自动打开侧边面板的指令。
- **机制与恢复：** 面板首次在 `aux_pane` 成功挂载后会记录一次性时间戳 `panelConnectedAt`。若该字段仍为空，`hooks/track-context.mjs` 会在后续轮次按渐进退避间隔（`30s → 60s → 2m → 4m → 8m`）自动静默重试，最多尝试 6 次轮内 / 8 次总用户轮次；一旦挂载成功即永久停止重试。若短对话在窗口最小化期间就已结束或已达 8 次重试上限，只需输入 `/context` 或点击 **`+` → Context Monitor** 即可手动打开。

### 6. 提交问题前的快速终端诊断命令
如需提交 GitHub Issue、发邮件至 **<contact@metamind.vip>** 或在 Telegram（[https://t.me/metamindvip](https://t.me/metamindvip)）反馈，请先运行以下诊断命令并附上输出（输出已脱敏）：

- **macOS / Linux (Bash):**
  ```bash
  node -v
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang zh-CN
  ```
- **Windows (PowerShell):**
  ```powershell
  node -v
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang zh-CN
  ```

### 7. 卸载行为与状态目录速查
- **状态目录解析顺序：** 1) `CONTEXT_MONITOR_STATE_DIR` → 2) 宿主 `PLUGIN_DATA` / `ANTIGRAVITY_PLUGIN_DATA`（通常为 `~/.gemini/antigravity/plugin_data/context-monitor/`）→ 3) `~/.gemini/config/context-monitor-state/`。
- **默认卸载**（Bash：`node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"`；PowerShell：`node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"`）会移除 App 插件与检测到的默认 IDE 扩展，**保留**外部状态目录，并将旧版插件内的 `.state/` 经 SHA-256 校验安全迁移（若发生冲突、文件锁定或复制错误则以非零退出码中止并保留原始文件）。
- **`--dry-run`** 执行完全一致的归属校验、自定义目标检查与旧 `.state/` 冲突检查，不改动任何文件。
- **`--remove-data`** 仅删除当前解析出的**单个**插件专属状态目录及被移除插件内的旧 `.state/`，并打印可能存在的另一份宿主/共享镜像路径（不会自动删除未解析到的另一份镜像）。配合 `--keep-prefs` 可先备份并校验 JSON 与 SHA-256 回读一致性，备份失败则中止且不删除。
- **自定义目标**（`--target` / `--ide-ext-dir`）仅作用于该目标自身，且默认拒绝 `--remove-data`，除非 `CONTEXT_MONITOR_STATE_DIR` 解析到一个不与共享状态目录、宿主 plugin-data、受保护目录、符号链接或外部文件重叠的专属目录。
