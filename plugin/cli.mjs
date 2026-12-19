#!/usr/bin/env node
// Required Notice: Copyright (c) 2026 David Pham — Meta Mind (https://metamind.vip | contact@metamind.vip)
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Zero-dependency Terminal CLI & live watcher for Context Monitor (Windows, macOS, Linux).
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  analyzeConversation,
  formatConversationWorkspaceLabel,
  formatExactInt,
  formatPct,
  formatTokens,
  isValidConvId,
  isValidPrefLanguage,
  listRecentConversations,
  loadPrefs,
  resolveLanguage,
  sanitizeAnalysisOutput,
  t,
} from './lib/analyzer.mjs';
import { applyUpdateNow, checkForUpdatesNow, getCachedUpdateStatus } from './lib/updater.mjs';

const _nodeMajor = Number((process.versions?.node || '0').split('.')[0]);
if (!Number.isFinite(_nodeMajor) || _nodeMajor < 18) {
  process.stderr.write(`[cli] Node.js 18+ is required (detected v${process.versions?.node || 'unknown'}).\n`);
  process.exit(1);
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkgPath = join(__dirname, 'plugin.json');
const VERSION = existsSync(pkgPath)
  ? JSON.parse(readFileSync(pkgPath, 'utf8')).version || '3.6.0'
  : '3.6.0';

// Strip ANSI escape sequences and C0/C1 control characters before printing untrusted text to terminal
function sanitizeTerminalText(raw) {
  return String(raw ?? '')
    .replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '')
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
    .replace(/[\x00-\x1f\x7f-\x9f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseArgs(argv) {
  const opts = {
    watch: false,
    intervalSec: 2,
    lang: null,
    convId: null,
    list: false,
    json: false,
    oneline: false,
    checkUpdate: false,
    applyUpdate: false,
    noColor: Boolean(process.env.NO_COLOR) || !process.stdout.isTTY,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') {
      opts.help = true;
    } else if (a === '-w' || a === '--watch') {
      opts.watch = true;
    } else if (a === '--list') {
      opts.list = true;
    } else if (a === '--json') {
      opts.json = true;
    } else if (a === '--oneline') {
      opts.oneline = true;
    } else if (a === '--check-update') {
      opts.checkUpdate = true;
    } else if (a === '--update') {
      opts.applyUpdate = true;
    } else if (a === '--no-color') {
      opts.noColor = true;
    } else if (a === '--interval' || a.startsWith('--interval=')) {
      const raw = a.includes('=') ? a.slice('--interval='.length) : argv[++i];
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 1 || n > 60) {
        console.error('[cli] --interval must be a number between 1 and 60 seconds.');
        process.exit(1);
      }
      opts.intervalSec = n;
    } else if (a === '--lang' || a.startsWith('--lang=')) {
      const raw = a.includes('=') ? a.slice('--lang='.length) : argv[++i];
      if (!raw || raw.startsWith('--') || !isValidPrefLanguage(raw)) {
        console.error(`[cli] Unsupported --lang value: ${raw || '(missing)'}`);
        process.exit(1);
      }
      opts.lang = raw;
    } else if (a === '--conv' || a.startsWith('--conv=')) {
      const raw = a.includes('=') ? a.slice('--conv='.length) : argv[++i];
      if (!raw || !isValidConvId(raw)) {
        console.error(`[cli] Invalid --conv conversationId: ${raw || '(missing)'}`);
        process.exit(1);
      }
      opts.convId = raw;
    } else {
      console.error(`[cli] Unknown option: ${a} (use --help for usage)`);
      process.exit(1);
    }
  }
  return opts;
}

function makeColors(enabled) {
  const wrap = (code) => (s) => (enabled ? `\x1b[${code}m${s}\x1b[0m` : String(s));
  return {
    bold: wrap('1'),
    dim: wrap('2'),
    cyan: wrap('36'),
    green: wrap('32'),
    yellow: wrap('33'),
    red: wrap('31'),
    magenta: wrap('35'),
    white: wrap('97'),
  };
}

function buildBar(pct, width, c) {
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  const filled = Math.round((clamped / 100) * width);
  const full = '█'.repeat(filled);
  const empty = '░'.repeat(Math.max(0, width - filled));
  const coloredFull = clamped >= 95 ? c.red(full) : clamped >= 75 ? c.yellow(full) : c.green(full);
  return `${coloredFull}${c.dim(empty)}`;
}

function printHelp() {
  console.log(`META MIND — Context Monitor Terminal CLI v${VERSION}
Author : David Pham (https://metamind.vip | contact@metamind.vip)
License: PolyForm Noncommercial 1.0.0

Usage:
  node cli.mjs [options]

Options:
  -w, --watch          Live dashboard refreshing automatically (default: 2s)
  --interval <1..60>   Refresh interval in seconds for --watch mode
  --oneline            Compact single-line status (ideal for shell prompts / tmux)
  --list               List recent Antigravity conversations on this computer
  --conv <id>          Inspect a specific conversation ID
  --lang <code>        Override language (auto, en, vi, ja, ko, zh-CN, zh-TW, de, fr, es, ...)
  --json               Output sanitized structured JSON snapshot (0 tokens)
  --check-update       Check GitHub now for a newer Context Monitor version
  --update             Download, verify, and apply the latest GitHub update
  --no-color           Disable ANSI colors (also honors NO_COLOR)
  -h, --help           Show this help message`);
}

function resolveCliLanguage(opts, convId) {
  const prefs = loadPrefs(convId || null);
  const envLocale = process.env.LC_ALL || process.env.LANG || Intl.DateTimeFormat().resolvedOptions().locale || 'en';
  const prefLang = opts.lang || prefs.language || 'auto';
  return resolveLanguage(prefLang, prefs.hostLocale || envLocale);
}

function renderOneLine(data, lang, c) {
  const ws = sanitizeTerminalText(data.workspaceName);
  if (!data.hasData) {
    return `${c.dim('●')} Context Monitor (${ws}) · 0%`;
  }
  const ex = data.exact;
  const pct = formatPct(ex.usedPercent, lang);
  const cur = formatTokens(ex.currentContextTokens, lang);
  const lim = formatTokens(ex.effectiveLimit, lang);
  const cache = formatPct(ex.cacheHitRate, lang);
  const dot = ex.usedPercent >= 95 || ex.overLimit ? c.red('●') : ex.usedPercent >= 75 ? c.yellow('●') : c.green('●');
  const model = sanitizeTerminalText(data.model.displayName);
  return `${dot} ${c.bold(pct)} · ${cur}/${lim} · ${t(lang, 'lblCache')} ${cache} · ${model} (${ws})`;
}

function renderDashboard(data, lang, opts, c) {
  const lines = [];
  const rule = c.dim('─'.repeat(64));
  const ws = sanitizeTerminalText(data.workspaceName);
  lines.push(
    `${c.bold(c.magenta('META MIND'))} ${c.dim('│')} ${c.bold(c.white(`Context Monitor v${VERSION}`))} ${c.dim('·')} ${c.cyan(ws)}`,
  );
  lines.push(rule);

  if (!data.hasData) {
    lines.push(`${c.yellow(t(lang, 'emptyTitle'))} — ${c.dim(t(lang, 'emptyDesc'))}`);
  } else {
    const ex = data.exact;
    const pct = formatPct(ex.usedPercent, lang);
    const bar = buildBar(ex.usedPercent, 28, c);
    const pctColored =
      ex.usedPercent >= 95 || ex.overLimit ? c.red(c.bold(pct)) : ex.usedPercent >= 75 ? c.yellow(c.bold(pct)) : c.green(c.bold(pct));

    const lblModel = t(lang, 'lblModel');
    const lblSession = t(lang, 'lblSession');
    const lblCache = t(lang, 'lblCache');
    const lblFresh = t(lang, 'lblFresh');
    const lblOut = t(lang, 'lblOut');
    const lblBurn = t(lang, 'lblBurn');
    const lblPeak = t(lang, 'lblPeak');

    lines.push(`${c.dim(`${lblModel}:`)} ${c.bold(sanitizeTerminalText(data.model.displayName))} ${c.dim(`(max ${formatTokens(data.model.contextWindow, lang)})`)}`);
    lines.push(`${c.dim(`${lblSession}:`)} ${sanitizeTerminalText(data.conversationId || '-')} ${c.dim(`(${t(lang, 'ctxStatsLine', { prompts: ex.userTurns, turns: ex.plannerTurns, tools: ex.toolCalls, elapsed: '' })})`)}`);
    lines.push('');
    const awaitTag = ex.awaitingPostCheckpoint ? `  ${c.yellow(`[${t(lang, 'cpAwaitingBadge')}]`)}` : '';
    lines.push(`${bar}  ${pctColored}  ${c.bold(formatTokens(ex.currentContextTokens, lang))} / ${formatTokens(ex.effectiveLimit, lang)} ${c.dim(`(${formatExactInt(ex.currentContextTokens, lang)} tok)`)}${awaitTag}`);
    lines.push(
      `${c.dim(`${lblCache}:`)} ${c.cyan(formatPct(ex.cacheHitRate, lang))} ${c.dim(`(${formatExactInt(ex.lastCacheReadTokens, lang)})`)}  ${c.dim('│')}  ${c.dim(`${lblFresh}:`)} ${formatTokens(ex.lastInputTokens, lang)}  ${c.dim('│')}  ${c.dim(`${lblOut}:`)} ${formatTokens(ex.cumulativeOutputTokens, lang)}`,
    );

    if (data.forecast && data.forecast.sampleSteps >= 2 && data.forecast.avgDeltaPerStep > 0) {
      const rem = data.forecast.stepsToTarget ?? '?';
      lines.push(
        `${c.dim(`${lblBurn}:`)} +${formatTokens(data.forecast.avgDeltaPerStep, lang)}/turn  ${c.dim('│')}  ${t(lang, 'forecastToTarget', { n: rem, limit: formatTokens(ex.effectiveLimit, lang) })}`,
      );
    }

    if (data.rollingUsage) {
      const r5 = data.rollingUsage.last5h;
      const r7 = data.rollingUsage.last7d;
      lines.push('');
      lines.push(
        `${c.dim(`${t(lang, 'usage5hPill')}:`)} ${c.bold(formatTokens(r5.activeTokens, lang))} ${c.dim(`(${t(lang, 'usageMeta5h', { in: formatTokens(r5.inputTokens, lang), out: formatTokens(r5.outputTokens, lang), cache: formatTokens(r5.cacheReadTokens, lang), turns: r5.turns, decay: '' })})`)}`,
      );
      lines.push(
        `${c.dim(`${t(lang, 'usage7dPill')}:`)} ${c.bold(formatTokens(r7.activeTokens, lang))} ${c.dim(`(${t(lang, 'usageMeta7d', { in: formatTokens(r7.inputTokens, lang), out: formatTokens(r7.outputTokens, lang), cache: formatTokens(r7.cacheReadTokens, lang), convs: r7.conversations, decay: '' })})`)}`,
      );
    }

    if (Array.isArray(data.topSteps) && data.topSteps.length > 0) {
      const top = data.topSteps[0];
      lines.push(`${c.dim(`${lblPeak}:`)} #${top.causeStepIndex} ${sanitizeTerminalText(top.label)} (${c.yellow(`+${formatTokens(top.deltaTokens, lang)}`)})`);
    }

    if (data.squad && data.squad.mode !== 'none') {
      const sq = data.squad;
      lines.push(
        `${c.dim('Squad:')} ${sq.totalCount} (${c.green(`${sq.activeCount} ${t(lang, 'sqStatus.working')}`)} · ${sq.waitingCount} ${t(lang, 'sqStatus.waiting')} · ${sq.doneCount} ${t(lang, 'sqStatus.done')} · ${sq.killedCount} ${t(lang, 'sqStatus.killed')}) · ${formatTokens(sq.totalActiveTokens, lang)}`,
      );
    }
  }

  lines.push(rule);
  const cachedUpd = getCachedUpdateStatus({ lang });
  if (cachedUpd.updateAvailable && !cachedUpd.dismissed && cachedUpd.latestVersion) {
    lines.push(
      c.cyan(
        `✨ ${t(lang, 'updateBannerTitle', { latest: cachedUpd.latestVersion })} (${t(lang, 'updateBannerCurrent', { current: cachedUpd.currentVersion })}) · ${cachedUpd.canSelfUpdate ? cachedUpd.fallbackCommand : cachedUpd.releaseUrl}`,
      ),
    );
  }
  const footNote = opts.watch
    ? `Live every ${opts.intervalSec}s · Ctrl+C · © 2026 Meta Mind (https://metamind.vip)`
    : `© 2026 Meta Mind · David Pham · https://metamind.vip · Non-Commercial`;
  lines.push(c.dim(footNote));
  return lines.join('\n');
}

const opts = parseArgs(process.argv.slice(2));
if (opts.help) {
  printHelp();
  process.exit(0);
}

const c = makeColors(!opts.noColor);

if (opts.checkUpdate || opts.applyUpdate) {
  const lang = resolveCliLanguage(opts, null);
  if (opts.checkUpdate) {
    const res = await checkForUpdatesNow({ lang, force: true });
    if (opts.json) {
      console.log(JSON.stringify(res, null, 2));
      process.exit(res.ok ? 0 : 1);
    }
    if (!res.ok) {
      console.error(c.red(t(lang, 'toastUpdateCheckFail')));
      process.exit(1);
    }
    const st = res.status;
    if (st.updateAvailable && st.latestVersion) {
      console.log(c.green(`✨ ${t(lang, 'updateBannerTitle', { latest: st.latestVersion })} (${t(lang, 'updateBannerCurrent', { current: st.currentVersion })})`));
      if (st.note) console.log(`   ${sanitizeTerminalText(st.note)}`);
      console.log(`   ${st.releaseUrl}`);
      if (st.canSelfUpdate) console.log(`   ${c.cyan(st.fallbackCommand)}`);
    } else {
      console.log(c.green(t(lang, 'toastUpdateUpToDate', { version: st.currentVersion })));
    }
    process.exit(0);
  }

  if (opts.applyUpdate) {
    console.log(c.cyan(t(lang, 'updateBtnUpdating')));
    const res = await applyUpdateNow({ lang, skipRefresh: false });
    if (opts.json) {
      console.log(JSON.stringify(res, null, 2));
      process.exit(res.ok ? 0 : 1);
    }
    if (!res.ok) {
      console.error(c.red(t(lang, 'toastUpdateFail')));
      if (res.error) console.error(c.dim(sanitizeTerminalText(res.error)));
      process.exit(1);
    }
    if (res.alreadyUpToDate) {
      console.log(c.green(t(lang, 'toastUpdateUpToDate', { version: res.updatedTo })));
    } else {
      console.log(c.green(`✅ ${t(lang, 'toastUpdateDone', { version: res.updatedTo })}`));
    }
    process.exit(0);
  }
}

if (opts.list) {
  const lang = resolveCliLanguage(opts, null);
  const recent = listRecentConversations(15, lang);
  const sanitizedConvs = recent.conversations.map((item) => ({
    conversationId: item.conversationId,
    workspaceName: sanitizeTerminalText(
      formatConversationWorkspaceLabel(item, t(lang, 'unknownWorkspace')),
    ),
    title: sanitizeTerminalText(item.title),
    modelName: sanitizeTerminalText(item.modelName || ''),
    mtimeMs: item.mtimeMs,
    lastContext: item.lastContext || 0,
  }));
  if (opts.json) {
    console.log(
      JSON.stringify(
        { activeConversationId: recent.activeConversationId, conversations: sanitizedConvs },
        null,
        2,
      ),
    );
    process.exit(0);
  }
  console.log(c.bold(t(lang, 'cliRecentConvs', { n: sanitizedConvs.length })));
  for (const item of sanitizedConvs) {
    const ctx = item.lastContext > 0 ? formatTokens(item.lastContext, lang) : '0';
    console.log(`  ${c.cyan(item.conversationId)}  ${c.bold(ctx.padStart(7))}  [${item.workspaceName}] ${item.title}`);
  }
  process.exit(0);
}

function runOnce() {
  const lang = resolveCliLanguage(opts, opts.convId);
  const raw = analyzeConversation({
    conversationId: opts.convId,
    includeRollingUsage: !opts.oneline,
    includeEnv: opts.json,
    includeRecent: false,
    language: lang,
  });
  const data = sanitizeAnalysisOutput(raw, { surface: 'cli' });

  if (opts.json) {
    process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
    return;
  }
  if (opts.oneline) {
    process.stdout.write(`${renderOneLine(data, lang, c)}\n`);
    return;
  }
  const output = renderDashboard(data, lang, opts, c);
  if (opts.watch && process.stdout.isTTY) {
    process.stdout.write(`\x1b[2J\x1b[H${output}\n`);
  } else {
    process.stdout.write(`${output}\n`);
  }
}

runOnce();

if (opts.watch) {
  const timer = setInterval(runOnce, Math.round(opts.intervalSec * 1000));
  const stop = () => {
    clearInterval(timer);
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
