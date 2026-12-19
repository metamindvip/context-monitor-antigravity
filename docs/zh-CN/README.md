# Context Monitor for Google Antigravity (`v3.5.1`) — Meta Mind 出品

[English](../../README.md) | [Tiếng Việt](../../README.vi.md) | **简体中文** | [繁體中文](../zh-TW/README.md) | [日本語](../ja/README.md) | [한국어](../ko/README.md) | [Español](../es/README.md) | [Français](../fr/README.md) | [Deutsch](../de/README.md) | [Português](../pt/README.md) | [Italiano](../it/README.md) | [Polski](../pl/README.md) | [Bahasa Indonesia](../id/README.md) | [ไทย](../th/README.md) | [हिन्दी](../hi/README.md)

[![版本](https://img.shields.io/badge/version-3.5.1-4f8ff7)](../../CHANGELOG.md)
[![Google Antigravity](https://img.shields.io/badge/Google%20Antigravity-Plugin%20%2B%20MCP%20App%20(SEP--1865)-34a853)](./GUIDE.md)
[![多语言](https://img.shields.io/badge/languages-15%20packs%20%2B%20Auto--Sync-9b72f2)](./GUIDE.md)
[![跨平台](https://img.shields.io/badge/platforms-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-52525b)](#安装与卸载)
[![隐私保护](https://img.shields.io/badge/privacy-local--only%20%C2%B7%20zero%20telemetry-16794b)](../../PRIVACY.md)
[![许可证](https://img.shields.io/badge/license-PolyForm--Noncommercial--1.0.0-e87d35)](../../LICENSE)

> **作者：** David Pham · **品牌：** [Meta Mind](https://metamind.vip) · **联系邮箱：** <contact@metamind.vip> · **Telegram：** [t.me/metamindvip](https://t.me/metamindvip) · **许可证：** [PolyForm Noncommercial License 1.0.0](../../LICENSE)

专为 **Google Antigravity App**、**Antigravity IDE**、**Antigravity CLI** 与 **终端 CLI** 打造的**实时**、**15 种语言**、**零 `npm` 安装**、**纯本地零遥测**上下文窗口、提示词缓存（Prompt Cache）与 `/swarm` 多智能体 Token 监控工具，全面支持 Windows、macOS 与 Linux。

[核心功能](#核心功能) · [工作原理](#工作原理) · [多语言支持](#多语言支持) · [安装与卸载](#安装与卸载) · [终端CLI模式](#终端cli模式) · [平台边界与隐私](#平台边界与隐私) · [源码构建与贡献](#源码构建与贡献) · [维护者与许可声明](#维护者与许可声明)

---

<p align="center">
  <img src="../assets/widget-hero-showcase.png" alt="Context Monitor for Google Antigravity — 深色与浅色主题完整侧边面板界面" width="100%" />
</p>
<p align="center">
  <em>直接从 <code>plugin/server/ui.html</code> 渲染的 2× Retina 完整无裁剪界面 — 查看原尺寸截图：<a href="../assets/widget-full-dark.png">深色主题完整图</a> · <a href="../assets/widget-full-light.png">浅色主题完整图</a> · <a href="../assets/widget-diagnostics-expanded.png">深度诊断展开图</a>。</em>
</p>

---

## 单一核心，覆盖四大使用界面

Context Monitor 预构建了零外部依赖的运行包，四大界面共用同一套分析引擎（`lib/analyzer.mjs`）、15 语言词典（`lib/i18n.mjs`）、单文件界面（`ui.html`）与统一本地状态目录：

| 使用界面 | 核心能力 | 额外 AI Token 消耗 |
|---|---|---|
| **Antigravity App** | 交互式侧边面板（`aux_pane`）与全局侧边栏 MCP App（`context-monitor_cm`）、新对话首轮自动打开（支持窗口最小化自动恢复）、可选零消耗对话内进度条、`复制 /compact 并继续` 与 `/context` 斜杠命令。 | 每 2 秒界面轮询与对话内状态行均为 **`0` token** |
| **Antigravity IDE** | 原生 IDE 扩展（支持解包安装与独立 `.vsix` 安装）：常驻状态栏（如 `64.1% · 328.4K/512K`，按阈值高亮预警）、多语言侧边栏面板、Remote SSH/WSL 路径感知匹配及受限工作区（Restricted Mode）支持。 | **`0` token** |
| **Antigravity CLI (`agy`)** | 遵循 SEP-1865 能力门控的只读工具 `open_context_monitor`（对纯文本客户端自动隐藏并拒绝仅限界面调用的写操作工具）、`/context` 技能与生命周期 Hook。 | 仅在调用时返回精简的 10 字段数值摘要 |
| **终端 CLI (`cli.mjs`)** | 独立的实时终端仪表盘与守护监视器（`--watch`、`--oneline`、`--list`、`--json`），适配 PowerShell、Windows Terminal、macOS Terminal/iTerm2 与 Linux/tmux。 | **`0` token** |

---

## 核心功能

- **精确实时 Token 监控与增量字节偏移解析：** 直接读取 Antigravity 本地 `transcript.jsonl` 中的 `input_tokens`、`cache_read_tokens`、`output_tokens` 与 `CHECKPOINT` 记录。常驻 MCP 与 IDE 进程仅解析文件末尾新增的字节增量（在 8.6 MB / 14,000 行模拟日志上实测约 `4.1–6.4 ms`）。
- **15 种语言与自动同步：** 默认采用 `Auto` 模式（自动同步 Antigravity App 或 IDE 界面语言，未匹配地区回退至 **English**），顶部提供符合 WAI-ARIA 键盘无障碍标准的语言选择器（`EN ▾` / `ZH-CN ▾`）。国际通用场景采用 `K / M / B` 与小数点格式，越南语自动切换为 `N / Tr / Tỷ` 格式。
- **总和精确对齐的占比明细与 `CHECKPOINT` 重置：** 多色堆叠进度条与逐项明细（`对话消息`、`MCP 工具`、`系统工具`、`Checkpoint 压缩摘要`、`系统提示词`、`Skills`、`自定义智能体`、`记忆 / Rules 文件`、`距上次更新增量`、`8% 压缩预留缓冲`、`剩余可用空间`）在整数级别严格对齐当前上下文总量，并在触发 `CHECKPOINT` 时自动清零动态累计池。
- **实时 Subagent 与 `/swarm` 协作指挥面板：** 直接读取 `.system_generated/swarm/members.json`、`.system_generated/subagents/*.json` 与各子代理日志，实时展示 `运行中` / `等待中` / `已完成` / `已停止` 状态、成员独立上下文进度条、当前任务与团队总消耗，并对所有子代理与 `/swarm` 工作节点实行阈值豁免，绝不因用户阈值误杀后台协作进程。
- **通用模型识别与 Orchestrator 检测：** 自动规范化模型名称（如 `Gemini 4 Neon (XHigh)`、`GPT-5.4`、`Claude` 及未来新型号）并匹配经验校准窗口上限（`512K`、`1M`、`400K`、`200K`），仅在实际观测值超过 `1.18×` 时才自适应扩展上限，并完整追踪 **Orchestrator**（`Planner → Executor`）多模型交接。
- **全套深度诊断抽屉：** 包含消耗速率与压缩倒计时预测（`约 N 轮触及压缩`）、**最耗 Token 的步骤**（标注触发的文件读取或命令）、**提示词缓存健康度**与缓存骤降归因、本机 **近 5 小时 / 近 7 天滚动用量**（按项目与模型细分）以及 **环境检查器**（MCP 服务器、Rules 20K 预算、Skills、自定义智能体、压缩历史、轮次增长曲线、阈值事件）。
- **新对话首轮自动打开与最小化恢复：** 在 Antigravity App 中每个新主对话的第 1 轮静默打开侧边面板（自动跳过 IDE、CLI、Subagent、`/swarm` 节点与显式 `/context` 调用）。若第 1 轮发送时窗口处于最小化状态，则采用指数退避最多重试 8 次；面板一旦挂载成功即永久停止重试，充分尊重用户手动点击 `×` 关闭面板的操作。
- **智能 `复制 /compact 并继续` 与 `Stop` Hook：** 精确复制 8 字符的 `/compact`（**末尾无多余空格**），粘贴到输入框即可立刻弹出 Antigravity 原生蓝色 `compact` 命令标签（`Enter` 选中 → `Enter` 触发原生 `CHECKPOINT` 压缩），同时为当前对话激活一个 15 分钟有效的一次性 `Stop` Hook，在压缩完成后自动提示 AI 继续未完成的任务。
- **多窗口与多对话严格隔离：** 每个打开的对话窗口均独立锁定自身对话（`仅当前对话`），拥有独立的 `prefs.json` 覆盖项、`conv/<id>.json` 状态文件以及跨进程文件锁（`withStateLock`）。若通过 `+ → Context Monitor` 手动打开（宿主未传入对话 ID），工具会识别为 `bindingSource: 'fallback'` 并切换为 `自动跟随最新活跃对话`，避免误锁到其他项目的窗口。
- **WCAG-AA 深色、浅色与高对比度主题：** 自动跟随宿主主题切换，在深色、浅色、高对比度与 Forced-Colors 模式下均满足 `>= 4.5:1` 对比度标准，内置双主题 **Meta Mind** 视觉标识，并针对 `220–360px` 窄侧边面板优化，无横向溢出。

---

## 工作原理

Context Monitor 完全在您的本机运行，严格区分**纯只读分析**与**最小化本地配置存储**。完整内部机制与界面操作说明请参阅 [中文详细使用指南与排错手册](./GUIDE.md)、[英文技术原理指南](../HOW_IT_WORKS.md)、[系统架构说明](../ARCHITECTURE.md) 与 [数据契约与 Schema](../DATA_CONTRACTS.md)。

```mermaid
flowchart TB
  subgraph Host["Google Antigravity (App · IDE · CLI)"]
    CHAT["对话窗口与 Subagent / Swarm"]
    PANEL["App 侧边面板 / IDE 侧边栏 / 终端 CLI"]
  end

  subgraph Brain["本地只读日志与工作区文件"]
    TR["~/.gemini/antigravity*/brain/<id>/.system_generated/logs/transcript.jsonl"]
    SW["swarm/members.json 与 subagents/*.json"]
    ENV["Rules (GEMINI.md / AGENTS.md)、Skills、Agents、MCP 配置"]
  end

  subgraph Plugin["Context Monitor 引擎 (纯本地 · 零遥测)"]
    AN["lib/analyzer.mjs\n(纯只读增量解析器 + 15 语言 i18n)"]
    MCP["server/mcp-server.bundle.mjs\n(SEP-1865 MCP App · 严格 CSP · 10 字段模型白名单)"]
    HK["hooks/track-context.mjs\n(SessionStart · PreInvocation · PostInvocation · Stop)"]
    ST["统一本地状态 ($PLUGIN_DATA ↔ ~/.gemini/config/context-monitor-state/)\nprefs.json · active.json · guard-history.json · conv/<id>.json"]
  end

  CHAT -- "生命周期事件" --> HK
  PANEL <-- "JSON-RPC / Webview 通信 (0 AI Token)" --> MCP
  MCP --> AN
  HK --> AN
  AN -- "只读访问 (realpathSync 路径边界校验)" --> TR & SW & ENV
  HK -- "带文件锁的原子写入" --> ST
  MCP -- "仅保存偏好 / 阈值保护 / 续跑标记" --> ST
```

### 核心运行流程

1. **精确上下文度量（`PLANNER_RESPONSE`）：**
   - Antigravity 会将每一轮模型交互记录到本地 JSONL 日志，路径限定于 `~/.gemini/antigravity/brain/`、`~/.gemini/antigravity-ide/brain/` 或 `~/.gemini/antigravity-cli/brain/`。引擎会对**最终解析出的真实文件**执行 `realpathSync` 边界包含校验，直接拒绝指向目录之外的符号链接或 Windows 联接点（junction）。
   - 当前上下文窗口占用直接取自最近一条非零的 `PLANNER_RESPONSE` 记录：
     `currentContextTokens = input_tokens + cache_read_tokens`
   - `analyzeConversation()` 保持 100% 纯只读：活跃状态每 2 秒（后台每 8 秒）刷新界面时**零磁盘写入**、**零模型调用**。

2. **总和精确对齐的分类明细与 `CHECKPOINT` 周期感知：**
   - 静态环境开销（按 1:1 实测并受限于 Antigravity `20K` 预算的 `Rules`，以及 `Skills`、`自定义智能体`、`系统提示词`、`MCP` 定义）保持原值不缩放。
   - 动态对话分类（`对话消息`、`MCP 工具`、`系统工具`、`Checkpoint 压缩摘要`、`距上次更新增量`）按比例对齐，使所有活跃条目之和在整数级别严格等于 `currentContextTokens`。
   - 当原生 `CHECKPOINT` 压缩发生时，动态计数器重置并进入 `awaitingPostCheckpoint` 等待状态，直到新周期收到首条有效模型测量值后才恢复阈值评估，避免旧周期峰值误报。

3. **适配 Antigravity 输入框的智能 `/compact` 续跑流程：**
   - 在 Antigravity App 输入框中，只有通过蓝色原生斜杠命令浮层选中 `/compact` 才会触发真正的 `CHECKPOINT` 压缩（粘贴带尾部空格的 `/compact ` 或 `/compact <指令>` 只会作为普通文本发送，不会触发压缩）。
   - 点击 **`复制 /compact 并继续`** 会向剪贴板写入精确的 8 字符 **`/compact`**（无尾随空格），粘贴后立即触发蓝色 `compact` 候选项（按 `Enter` 选中 → 再按 `Enter` 执行压缩），同时通过仅限界面调用的 `app_set_compact_continue` 在 `conv/<id>.json` 中写入 15 分钟有效的一次性续跑标记。压缩完成且 Antigravity 触发 `Stop` Hook 后，`hooks/track-context.mjs` 会原子消费该标记并返回本地化继续指令。

4. **非锁死阈值保护与子代理安全豁免：**
   - 默认模式（`auto_compact`）仅注入简短提示，提醒模型精简回复，绝不锁定对话。
   - 可选的 `pause_at_limit` 模式仅会在代理内部工具循环（`invocationNum >= 1`）中生效，且每个压缩周期最多触发一次——**绝不拦截**用户自己发送的消息（`invocationNum === 0`），并**始终豁免**所有子代理与 `/swarm` 工作节点。

5. **一键展开 8 项深度诊断与环境检查器：**

<p align="center">
  <img src="../assets/widget-diagnostics-expanded.png" alt="Context Monitor — 展开后的 8 项深度诊断与环境检查器界面" width="480" />
</p>

---

## 多语言支持

Context Monitor 在 `plugin/lib/i18n.mjs` 中内置了 **15 套零依赖语言包**，支持自动同步宿主界面语言并在未覆盖地区回退至英语：

<p align="center">
  <img src="../assets/widget-multilingual-showcase.png" alt="Context Monitor — 15 语言选择器以及英语、越南语、日语实景界面" width="100%" />
</p>

1. **默认开启 `Auto` 自动同步（`language: "auto"`）：**
   - 自动读取 Antigravity App（`hostContext.locale`）或 Antigravity IDE（`vscode.env.language`）的当前区域设置，规范化 BCP-47 标签（例如 `zh-Hant-TW` / `zh-HK` / `zh-MO` → `zh-TW`，`zh-CN` / `zh-SG` → `zh-CN`，`pt-BR` → `pt`，`es-MX` → `es`），未映射地区回退至 **English (`EN`)**。
2. **顶部一键切换与跨端同步（`EN ▾` / `ZH-CN ▾`）：**
   - 符合 WAI-ARIA `role="listbox"` 规范，支持方向键、`Home`、`End`、`Enter`、`Space` 与 `Escape` 键盘导航，并在界面刷新时保持焦点不丢失。选择结果持久化到 `prefs.json`，在 **Antigravity App**、**Antigravity IDE** 与 **终端 CLI** 间双向同步。
3. **全界面本地化与数字单位格式：**
   - 侧边面板界面、IDE 状态栏与悬停提示、对话内状态行、阈值提醒、`/compact` 续跑提示、`/context` 摘要、**复制报告**与 `cli.mjs --lang` 共用同一套翻译词典。
   - 除越南语采用逗号小数与 `N / Tr / Tỷ`（`328,4 N`、`1,48 Tr`）外，包括简体中文在内的其余 14 种语言统一使用小数点与国际通用单位 **`K / M / B`**（`328.4K`、`1.48M`、`64.1%`）。

| 代码 | 语言名称 | 区域代码 (`Intl`) | Token 单位 | 代码 | 语言名称 | 区域代码 (`Intl`) | Token 单位 |
|---|---|---|---|---|---|---|---|
| `EN` | English *(默认)* | `en-US` | `K / M / B` | `PT` | Português (Brasil) | `pt-BR` | `K / M / B` |
| `VI` | Tiếng Việt | `vi-VN` | `N / Tr / Tỷ` | `HI` | हिन्दी | `hi-IN` | `K / M / B` |
| `ID` | Bahasa Indonesia | `id-ID` | `K / M / B` | `TH` | ไทย | `th-TH` | `K / M / B` |
| `DE` | Deutsch | `de-DE` | `K / M / B` | `JA` | 日本語 | `ja-JP` | `K / M / B` |
| `ES` | Español | `es-ES` | `K / M / B` | `ZH-CN` | **简体中文** | `zh-CN` | `K / M / B` |
| `FR` | Français | `fr-FR` | `K / M / B` | `ZH-TW` | 繁體中文 | `zh-TW` | `K / M / B` |
| `IT` | Italiano | `it-IT` | `K / M / B` | `KO` | 한국어 | `ko-KR` | `K / M / B` |
| `PL` | Polski | `pl-PL` | `K / M / B` | | | | |

---

## 平台边界与隐私

Context Monitor 严格遵守 Google Antigravity 公开文档所定义的插件边界（详见 [平台边界与技术验证](../PLATFORM_BOUNDARIES.md) 与 [隐私政策](../../PRIVACY.md)）：

| 能力范围 | 状态 | 精确技术行为 |
|---|---|---|
| 实时上下文 Token、缓存命中、输出、`/swarm` 与子代理监控 | **完整支持** | 直接只读解析 Antigravity 写入本机磁盘的 `transcript.jsonl`、`swarm/members.json` 与 `subagents/*.json`。 |
| 本机近 5 小时 / 近 7 天滚动用量（按项目与模型） | **完整支持** | 仅汇总您本机设备上保存的会话日志 Token 总量。 |
| Google AI 官方账号 `% 周配额 / 5 小时配额` | **不虚构、不探测** | 属于 Google 账号私有数据，Antigravity 未提供公开 API。本工具绝不探测未公开的宿主接口；请以聊天界面内置 **Usage** 指示器为准。 |
| 通过按钮或 Hook 以编程方式触发原生 `CHECKPOINT` 压缩 | **App 平台不支持** | 实测确认在 Antigravity App 中无法通过 `sendMessage` 或 Sidecar 触发原生压缩。因此采用 **复制 `/compact 并继续`**（`Ctrl+V` / `⌘V` → `Enter` → `Enter`）结合 15 分钟一次性 `Stop` Hook 自动续跑。 |
| 网络出站请求、遥测与使用分析 | **零 (`0`)** | 零远程接口调用；`_meta.ui.csp` 全部白名单置空（`connectDomains: []`、`resourceDomains: []`、`frameDomains: []`、`baseUriDomains: []`），构建期注入 SHA-256 独立 CSP 且 Zod 启用 `jitless: true`。页脚的 **Meta Mind** Telegram（`https://t.me/metamindvip`）与 `metamind.vip` 链接仅在用户主动点击时才通过外部浏览器打开。 |
| 模型可见数据的最小化隐私边界（`open_context_monitor`） | **严格强制** | 仅向大语言模型返回严格的 10 字段数值白名单——不暴露对话标题、原始用户输入、本机路径、主机名、MCP 命令/URL 或其他会话信息。 |
| 修改 `~/.gemini/config/config.json` | **绝不修改** | Antigravity 会自动发现 `~/.gemini/config/plugins/context-monitor/`；本工具仅以只读方式检查插件是否被禁用。 |
| 阈值保护与后台工作节点安全 | **严格保障** | 绝不拦截用户的原始输入（`invocationNum === 0`），并始终对所有子代理与 `/swarm` 工作节点免予暂停或干预。 |

---

## 安装与卸载

### 前置要求

- **普通用户（预构建零 `npm` 运行时）：** 已安装 Google Antigravity 以及 **Node.js 18+**（通过 `node -v` 检查），无需运行 `npm install` 或任何编译工具。
- **从源码构建的贡献者：** 需要 **Node.js 20+**（因为 `@modelcontextprotocol/ext-apps@1.7.5` 声明了 `engines.node >= 20`）。

请先在终端检查 Node.js 版本：

```bash
node -v
```

**预期输出：** 显示 `v18.x.x` 或更高版本（例如 `v20.20.2` 或 `v22.24.0`）。

### 方式 1 — 从已克隆仓库或解压目录安装（推荐）

适用于任何本地 `git clone` 目录或从 GitHub Releases 下载并解压的压缩包，完整支持包含空格的文件夹路径。

1. 打开终端并切换到仓库根目录：
   - **macOS / Linux (Bash):**
     ```bash
     cd "/path/to/context-monitor"
     ```
   - **Windows (PowerShell):**
     ```powershell
     Set-Location "C:\path\to\context-monitor"
     ```
2. *（可选）* 在不写入任何文件的前提下预演安装与检查流程：
   ```bash
   node "./install.mjs" --dry-run
   ```
3. 运行零 `npm` 安装脚本：
   - **macOS / Linux (Bash):**
     ```bash
     node "./install.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node ".\install.mjs"
     ```

**预期结果：** 安装程序会先校验目标目录与 IDE 的 `extensions.json`，随后在暂存区验证运行包（检查必需非空文件、JS 语法、实时 stdio MCP `initialize` 与 `tools/list` 契约——纯文本模式 `1` 个工具、MCP Apps UI 模式 `5` 个工具，以及 `resources/read` 与暂存 `server/ui.html` 的一致性），再原子切换至 `~/.gemini/config/plugins/context-monitor/`；若检测到 **Antigravity IDE** 还会同步安装原生扩展（若 IDE 注册失败则自动回滚 App、IDE 与注册表更改），最终输出 `[install] SUCCESS! Context Monitor is ready.` 并以退出码 `0` 结束。

**`install.mjs` 可选参数：**
- `--dry-run`：仅校验目标归属与 IDE `extensions.json`，不写入任何文件。
- `--skip-refresh`：跳过本地回环 `RefreshMcpServers` 刷新通知。
- `--skip-ide`：仅安装 Antigravity App/CLI 插件，不安装 IDE 扩展。
- `--target <path>`：安装到空目录或已有的 Context Monitor 目录。
- `--ide-ext-dir <path>`：将 IDE 扩展安装到指定的扩展目录。

### 方式 2 — 直接从 GitHub 一键克隆并安装

将官方仓库浅克隆到临时目录，执行零 `npm` 安装程序并在结束后自动清理临时目录：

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

### 方式 3 — 使用 Antigravity CLI (`agy plugin`) 或手动复制

参照 [Google Antigravity Build Plugins 官方指南](https://antigravity.google/docs/build-plugins/)，在仓库根目录执行：

```bash
# 按 Google Antigravity 插件规范执行严格校验
agy plugin validate --strict ./plugin

# 通过官方 Antigravity CLI 安装插件包
agy plugin install ./plugin

# 验证已安装列表
agy plugin list
```

您也可以手动将 `plugin/` 目录复制到以下位置：
- **全局生效（所有工作区）：** `~/.gemini/config/plugins/context-monitor/`
- **仅限当前工作区（单项目）：** `.agents/plugins/context-monitor/`

> **说明：** 通过本地严格校验器（`agy plugin validate --strict`）仅代表清单与打包格式符合规范，**并不意味着已获得 Google Antigravity Marketplace 官方审核通过**。直接通过 `agy plugin` 或手动复制安装时，`plugin/mcp_config.json` 使用 `"command": "node"`，因此需要 `PATH` 中存在 Node.js 18+；生命周期 Hook 则内置了 `bin/run-node.cmd` 与 `bin/run-node.sh` 启动器。

### 方式 4 — 独立安装 Antigravity IDE `.vsix` 扩展

1. 从仓库的 `ide-extension/dist/context-monitor-ide.vsix` 获取，或从 GitHub Releases 下载该 `.vsix` 文件。
2. 在 Antigravity IDE 中打开 **Extensions → `...` → Install from VSIX...** 并选中该文件。
3. 执行 **Developer: Reload Window**（Windows/Linux 按 `Ctrl+Shift+P`，macOS 按 `Cmd+Shift+P`）。

### 安装后如何打开

- 在任意 Antigravity 对话中输入 **`/context`**（或在侧边面板点击 **`+` → Context Monitor**），或在 Antigravity IDE 中点击 **Context Monitor** 侧边栏图标 / 底部状态栏指示器。
- 用户偏好与会话状态保存在插件专属状态目录中（Marketplace/`agy` 安装位于 `~/.gemini/antigravity/plugin_data/context-monitor/`，GitHub App/IDE/终端 CLI 位于 `~/.gemini/config/context-monitor-state/`），两个目录之间的 `prefs.json` 支持双向同步。

### 卸载与可选数据清理

默认卸载只会移除已安装的插件代码，同时**完整保留**您的偏好设置与本地会话数据（包括旧版插件目录内遗留的 `.state/` 数据），确保重装或继续使用另一端（App 或 IDE）时配置不丢失。

#### 状态目录优先级与卸载参数说明

Context Monitor 按以下优先级顺序解析当前生效的状态目录：

1. `CONTEXT_MONITOR_STATE_DIR`（显式配置时优先），否则
2. 宿主变量 `PLUGIN_DATA` 或 `ANTIGRAVITY_PLUGIN_DATA`（Marketplace / `agy plugin` 安装通常为 `~/.gemini/antigravity/plugin_data/context-monitor/`），否则
3. `~/.gemini/config/context-monitor-state/`（由 GitHub App 安装、Antigravity IDE 与终端 CLI 共享）。

| 参数或模式 | 经测试验证的实际行为 |
|---|---|
| **默认卸载** *（不带 `--remove-data`）* | 移除已安装的 App 插件及检测到的默认 Antigravity IDE 扩展，同时**保留**外部状态目录。若已安装插件目录中仍残留旧版 `.state/` 文件（如 `prefs.json`、`sessions.json`、`active.json`、`guard-history.json`、`conv/*.json`），卸载程序会将其迁移至当前解析出的状态目录（对于无独立状态覆盖的自定义目标，则迁移至同级 `<target>.state-preserved` 目录），并在删除插件目录前对每个文件执行 SHA-256 校验。若目标处存在内容不同的冲突文件，或发生复制、备份、文件锁定错误，程序会返回非零退出码并原样保留旧 `.state/` 与原始文件，同时报告未完成项。 |
| **`--dry-run`** | 执行与真实卸载**完全相同**的归属校验、自定义目标作用域检查、状态目录解析与旧 `.state/` 冲突检测，输出计划操作及未触碰的镜像路径，不修改任何文件。 |
| **`--remove-data`** | **仅删除当前安装目标所解析出的单个插件专属状态目录**（遵循上述 3 级优先级），以及被移除插件目录内部的旧 `.state/`。**关于可能存在的另一份镜像目录：** 若您曾同时使用过 Marketplace/`agy`（`~/.gemini/antigravity/plugin_data/context-monitor/`）与 GitHub App/IDE/CLI（`~/.gemini/config/context-monitor-state/`），在常规终端运行 `--remove-data` 只会删除 `~/.gemini/config/context-monitor-state/` 而保留 `~/.gemini/antigravity/plugin_data/context-monitor/`（反之当设置了 `PLUGIN_DATA` 或 `ANTIGRAVITY_PLUGIN_DATA` 时亦然）。程序会明确打印未删除的镜像路径，供您按需手动处理。 |
| **`--keep-prefs`** | 在当前目标作用域内查找最新可读的 `prefs.json`，备份至 `~/.gemini/config/context-monitor-prefs.backup.json`（自定义安装则备份至目标或状态覆盖目录旁），并验证 JSON 合法性与逐字节 SHA-256 回读一致性；若备份失败则以非零退出码中止且不删除任何文件。 |
| **自定义安装目标**（`--target <path>`、`--ide-ext-dir <path>` 或自定义目录中的独立副本） | **仅影响**该自定义目标本身（仅传 `--ide-ext-dir` 而不传 `--target` 时不会触碰默认 App 插件）。对自定义目标传入 `--remove-data` 将被**拒绝**（在移除程序或触碰数据前即返回非零退出码），除非同时将 `CONTEXT_MONITOR_STATE_DIR` 指向一个专属目录，且其**解析后的真实路径**不与当前用户配置的共享状态目录（`~/.gemini/config/context-monitor-state/`）、宿主 plugin-data 目录（`~/.gemini/antigravity/plugin_data/context-monitor/`、`PLUGIN_DATA`、`ANTIGRAVITY_PLUGIN_DATA`）、受保护系统/基础目录、符号链接或外部应用文件重叠。 |

#### 卸载通过 `node install.mjs` 安装的版本（GitHub / 本地源码）

`install.mjs` 会在 `~/.gemini/config/plugins/context-monitor/` 中保留一份自包含的 `uninstall.mjs`，即使您已经删除了源码仓库目录也可以随时运行卸载。

1. *（可选）* 预演卸载、旧 `.state/` 保护与作用域校验（不修改任何文件）：
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --dry-run
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --dry-run
     ```
2. 执行默认卸载（移除 App 插件及检测到的默认 IDE 扩展，保留外部状态并经 SHA-256 校验迁移旧 `.state/`）：
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs"
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs"
     ```
3. *（可选）* 同时删除当前解析出的单个插件专属状态目录（附加 `--keep-prefs` 可在删除前备份并校验 `prefs.json`）：
   - **macOS / Linux (Bash):**
     ```bash
     node "$HOME/.gemini/config/plugins/context-monitor/uninstall.mjs" --remove-data --keep-prefs
     ```
   - **Windows (PowerShell):**
     ```powershell
     node "$HOME\.gemini\config\plugins\context-monitor\uninstall.mjs" --remove-data --keep-prefs
     ```
   - 若您还曾使用过 Marketplace/`agy plugin` 并希望一并移除另一份宿主镜像副本，请仅删除 `~/.gemini/antigravity/plugin_data/context-monitor/`（切勿删除上级 `plugin_data/` 目录）。

**预期结果：** 执行默认卸载后，`~/.gemini/config/plugins/context-monitor/`（及检测到的默认 IDE 扩展条目）会被移除，本地状态被保留或通过 SHA-256 校验安全迁移，命令以退出码 `0` 结束。若遇到文件锁定或旧 `.state/` 冲突，命令返回非零退出码、保留原始数据与归属清单并打印待处理路径。

#### 卸载通过 Marketplace 或 `agy plugin` 安装的版本

1. 在 **Customizations > Installed** 中移除插件，或在终端执行：
   ```bash
   agy plugin uninstall context-monitor
   ```
2. *（可选）* 如需清理 Context Monitor 的插件专属状态目录，请仅删除以下目录（切勿删除上级 `plugin_data/` 目录）：
   - `~/.gemini/antigravity/plugin_data/context-monitor/`
   - `~/.gemini/config/context-monitor-state/`

#### 卸载独立安装的 Antigravity IDE `.vsix`

1. 在 IDE 的 Extensions 面板中卸载 **Context Monitor — Meta Mind** 并重新加载窗口。
2. *（可选）* 如需清理 IDE 与 CLI 共享的本地状态，可删除 `~/.gemini/config/context-monitor-state/`（如曾同时使用 Marketplace/`agy`，按需再删除 `~/.gemini/antigravity/plugin_data/context-monitor/`）。

---

## 终端CLI模式

在 **PowerShell、Windows Terminal、macOS Terminal/iTerm2 或 Linux/tmux** 中实时监控上下文用量，全程消耗 **0 AI Token**：

- **macOS / Linux (Bash):**
  ```bash
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --watch --lang zh-CN
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --oneline --lang zh-CN
  node "$HOME/.gemini/config/plugins/context-monitor/cli.mjs" --list --lang zh-CN
  ```
- **Windows (PowerShell):**
  ```powershell
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --watch --lang zh-CN
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --oneline --lang zh-CN
  node "$HOME\.gemini\config\plugins\context-monitor\cli.mjs" --list --lang zh-CN
  ```

| 参数 | 说明 |
|---|---|
| `--watch`, `-w` | 原地持续刷新实时监控面板 |
| `--interval <1..60>` | `--watch` 刷新间隔秒数（默认 `2`） |
| `--oneline` | 输出紧凑单行摘要，适合集成到 Shell 提示符或 `tmux` 状态栏 |
| `--list` | 列出跨工作区的近期用户对话（自动排除子代理与工作节点） |
| `--conv <id>` | 指定监控某个对话 UUID |
| `--lang <code>` | 覆盖输出语言（如 `zh-CN`、`zh-TW`、`en`、`ja`、`ko`、`vi` 等） |
| `--json` | 输出脱敏后的 JSON 快照（隐藏敏感信息，MCP 仅保留最小元数据） |
| `--no-color` | 关闭 ANSI 颜色以便管道处理或日志记录 |

---

## 实测性能指标

*（测试环境：Windows 11 x64，Node.js v26.5.0，8.60 MB / 14,000 行模拟 JSONL 会话日志）：*
- **热缓存命中（文件未变化，常驻 MCP/IDE 进程）：** 约 `3.5–4.7 ms`（`parseTranscriptCached` 依据 `(mtimeMs, size, ino)` 跳过磁盘读取）。
- **单行增量追加（常驻 MCP/IDE 进程）：** 约 `4.1–6.4 ms`（从上次已提交的换行字节偏移处仅读取新增字节，而非重读 8.60 MB 全文）。
- **冷启动全量解析（8.60 MB / 14,000 行）：** 约 `35–53 ms`。
- **冷启动生命周期 Hook（对 8.60 MB 日志执行 `node hooks/track-context.mjs`）：** 中位数约 `150 ms`（5 次冷启动实测 `140–162 ms`，含 Node.js 启动与全量解析）。

---

## 源码构建与贡献

**贡献者环境要求：** **Node.js 20+**（`@modelcontextprotocol/ext-apps@1.7.5` 要求 `engines.node >= 20`）与 `npm`。

所有运行产物（`plugin/server/ui.html`、`plugin/server/mcp-server.bundle.mjs`、`ide-extension/dist/extension.cjs`、`ide-extension/dist/ui.html`、`ide-extension/dist/context-monitor-ide.vsix`）以及 `THIRD_PARTY_NOTICES.md` 均已预构建并提交，终端用户无需执行 `npm install`。

GitHub Actions CI 包含两层自动化验证：
- **零 `npm` 预构建运行时冒烟验证：** 在 `windows-latest`、`macos-latest`、`ubuntu-latest` 上覆盖 **Node 18、20、22**。
- **源码构建、依赖审计、逐字节一致性与完整回归测试：** 在 `windows-latest`、`macos-latest`、`ubuntu-latest` 上覆盖 **Node 20 与 22**。

在仓库根目录执行：

```bash
# 1. 安装锁定版本的构建依赖并重新构建所有运行包与第三方声明 (Node 20+)
cd plugin
npm ci
npm audit --omit=dev --package-lock-only
npm run build
cd ..

# 2. 运行完整自动化回归测试套件
node tests/verify-all.mjs

# 3. 运行本地 Node 回退 Schema 与一致性校验器
node scripts/validate-plugin-fallback.mjs

# 4. 运行官方 Google Antigravity CLI 严格校验器（如已安装 agy）
agy plugin validate --strict plugin

# 5. 预览差异并安全部署至本地 Antigravity App 与 IDE
node scripts/diff-with-live.mjs --check
node scripts/deploy-to-antigravity.mjs --dry-run
node scripts/deploy-to-antigravity.mjs
```

---

## 文档导航

### 简体中文文档
- [中文详细使用指南、工作原理与常见问题排查](./GUIDE.md)

### 英文主文档与技术参考
- [English Overview & Quickstart](../../README.md)
- [英文技术原理与多语言指南](../HOW_IT_WORKS.md)
- [系统架构说明](../ARCHITECTURE.md)
- [数据契约与 Schema 规范](../DATA_CONTRACTS.md)
- [平台边界与经验总结](../PLATFORM_BOUNDARIES.md)
- [英文故障排查指南](../TROUBLESHOOTING.md)
- [Antigravity Marketplace 发布就绪检查清单](../MARKETPLACE_READINESS.md)
- [GitHub 与 Marketplace 发布指南（EN / VI）](../GITHUB_RELEASE_GUIDE.md)
- [版本更新日志](../../CHANGELOG.md)
- [Tiếng Việt (越南语概览)](../../README.vi.md)

---

## 维护者与许可声明

- **作者与维护者：** David Pham — **Meta Mind**（<https://metamind.vip> · <contact@metamind.vip> · Telegram: [https://t.me/metamindvip](https://t.me/metamindvip)）
- **软件许可证：** [PolyForm Noncommercial License 1.0.0](../../LICENSE)（`SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0`）。请注意，这是一款**非商业源码可用（Noncommercial Source-Available）许可证**，**并非** OSI 认证的开源许可证。

| 使用场景 | 是否允许 |
|---|---|
| 个人使用、学习、研究、业余项目及非营利项目 | **允许 — 免费** |
| 查阅源代码、提交缺陷报告及发起 Pull Request | **允许** *（详见 [贡献指南](../../CONTRIBUTING.md)）* |
| 保留 `LICENSE`、`NOTICE`、`TRADEMARK.md` 与 `THIRD_PARTY_NOTICES.md` 的前提下进行非商业使用、修改与再分发 | **允许** *（需遵守 [PolyForm Noncommercial License 1.0.0](../../LICENSE) 条款）* |
| 商业用途、转售、打包进付费课程/合集、SaaS 或收费服务 | **禁止** — 须向 <contact@metamind.vip> 获取书面商业授权 |
| 在分支（Fork）或非官方发行版中使用 **Meta Mind** 名称或标识 | **禁止** *（详见 [商标使用指南](../../TRADEMARK.md)）* |

- [版权与署名声明](../../NOTICE)
- [第三方开源组件声明](../../THIRD_PARTY_NOTICES.md)
- [隐私政策（纯本地与插件-宿主边界）](../../PRIVACY.md)
- [安全策略](../../SECURITY.md)
- [商标使用指南](../../TRADEMARK.md)
- [贡献指南](../../CONTRIBUTING.md)
- [支持与反馈指南](../../SUPPORT.md)
- **免责声明：** 本项目由 **Meta Mind** 独立开发维护，与 Google LLC 无隶属关系，亦未获得 Google LLC 的官方背书或赞助。Google 及 Google Antigravity 均为 Google LLC 的商标。
