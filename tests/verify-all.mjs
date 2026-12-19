import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  closeSync,
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync, inflateRawSync } from 'node:zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = resolve(__dirname, '..');
const PLUGIN_DIR = join(WORKSPACE_ROOT, 'plugin');

// P3-04: Strictly isolate parent process environment BEFORE importing analyzer.mjs
// so real ~/.gemini/antigravity/brain and external env vars NEVER leak into test runs.
const REAL_USER_HOME = process.env.USERPROFILE || process.env.HOME || '';
const TEMP_DIR = join(tmpdir(), `ctxmon-verify-${process.pid}-${Date.now()}`);
const FAKE_HOME = join(TEMP_DIR, 'fake-home');
mkdirSync(join(FAKE_HOME, '.gemini', 'antigravity', 'brain'), { recursive: true });
mkdirSync(join(FAKE_HOME, '.gemini', 'antigravity-ide', 'brain'), { recursive: true });
mkdirSync(join(FAKE_HOME, '.gemini', 'antigravity-cli', 'brain'), { recursive: true });

process.env.HOME = FAKE_HOME;
process.env.USERPROFILE = FAKE_HOME;
delete process.env.CONTEXT_MONITOR_STATE_DIR;
delete process.env.ANTIGRAVITY_PLUGIN_DATA;
delete process.env.PLUGIN_DATA;
delete process.env.ANTIGRAVITY_LS_ADDRESS;
delete process.env.ANTIGRAVITY_CSRF_TOKEN;
delete process.env.CONTEXT_MONITOR_UI_HTML;
process.env.CONTEXT_MONITOR_DISABLE_UPDATE_CHECK = '1';

function baseChildEnv(overrides = {}) {
  const effectiveHome = overrides.USERPROFILE || overrides.HOME || FAKE_HOME;
  const env = {
    ...process.env,
    HOME: effectiveHome,
    USERPROFILE: effectiveHome,
    APPDATA: join(effectiveHome, 'AppData', 'Roaming'),
    LOCALAPPDATA: join(effectiveHome, 'AppData', 'Local'),
    CONTEXT_MONITOR_DISABLE_UPDATE_CHECK: '1',
  };
  delete env.HOMEDRIVE;
  delete env.HOMEPATH;
  delete env.CONTEXT_MONITOR_STATE_DIR;
  delete env.ANTIGRAVITY_PLUGIN_DATA;
  delete env.PLUGIN_DATA;
  delete env.ANTIGRAVITY_LS_ADDRESS;
  delete env.ANTIGRAVITY_CSRF_TOKEN;
  delete env.CONTEXT_MONITOR_UI_HTML;
  for (const [k, v] of Object.entries(overrides)) {
    if (v === undefined) delete env[k];
    else env[k] = v;
  }
  return env;
}

const analyzerMod = await import(pathToFileURL(join(PLUGIN_DIR, 'lib', 'analyzer.mjs')).href);
const i18nMod = await import(pathToFileURL(join(PLUGIN_DIR, 'lib', 'i18n.mjs')).href);
const updaterMod = await import(pathToFileURL(join(PLUGIN_DIR, 'lib', 'updater.mjs')).href);
const installerMod = await import(pathToFileURL(join(WORKSPACE_ROOT, 'scripts', 'ide-extension-installer.mjs')).href);
const {
  COMPACT_CONTINUE_CMD,
  COMPACT_STOP_CMD,
  PENDING_COMPACT_CONTINUE_TTL_MS,
  analyzeConversation,
  appendGuardHistory,
  canonicalizePathForMatch,
  classifyConversationRole,
  computeRollingUsage,
  getModelMeta,
  inferProjectFromPath,
  loadConvState,
  loadGuardHistory,
  loadPrefs,
  markPanelConnected,
  resolveContainedBrainFile,
  sanitizeAnalysisOutput,
  savePrefs,
} = analyzerMod;
const { DICT, SUPPORTED_LANGUAGES, formatTokens, getCompactContinueCmd, getCompactContinueInstruction, normalizeLocaleToLang, resolveLanguage, t } = i18nMod;
const {
  INSTALL_MANIFEST_FILE,
  LEGAL_FILES,
  MCP_FULL_SERVER_NAME,
  MCP_SERVER_KEY,
  configureInstalledNodeLaunchers,
  createStagedPluginDir,
  installIdeExtension,
  refreshAntigravityMcpServer,
  swapStagedPluginDir,
  validateLoopbackRefreshUrl,
  validatePluginInstallTarget,
  verifyPluginOwnedDir,
} = installerMod;

let passed = 0;
function check(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name}\n        ${err?.stack || err}`);
    process.exitCode = 1;
  }
}

async function checkAsync(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    console.error(`  FAIL  ${name}\n        ${err?.stack || err}`);
    process.exitCode = 1;
  }
}

function writeJsonl(filePath, rows) {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, rows.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');
}

function makeBrainLog(convId, rows, { hostDir = 'antigravity', fileName = 'transcript.jsonl', homeDir = FAKE_HOME } = {}) {
  const logPath = join(homeDir, '.gemini', hostDir, 'brain', convId, '.system_generated', 'logs', fileName);
  writeJsonl(logPath, rows);
  return logPath;
}

// P1-10: Fail-fast MCP stdio JSON-RPC helper that reports child stderr & exitCode immediately on crash
function spawnMcpClient(entryPath, envOverrides = {}) {
  const child = spawn(process.execPath, [entryPath], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: baseChildEnv(envOverrides),
  });
  let buf = '';
  let stderrBuf = '';
  let exited = false;
  let exitInfo = null;
  const pending = new Map();

  const rejectAll = (err) => {
    for (const [id, entry] of pending.entries()) {
      clearTimeout(entry.timer);
      entry.rej(err);
      pending.delete(id);
    }
  };

  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => {
    stderrBuf += chunk;
  });
  child.on('error', (err) => {
    exited = true;
    exitInfo = `spawn error: ${err.message}; stderr=${stderrBuf.trim()}`;
    rejectAll(new Error(`MCP child failed (${exitInfo})`));
  });
  child.on('exit', (code, signal) => {
    exited = true;
    exitInfo = `code=${code} signal=${signal}; stderr=${stderrBuf.trim()}`;
    rejectAll(new Error(`MCP child exited prematurely (${exitInfo})`));
  });

  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    buf += chunk;
    let nl;
    while ((nl = buf.indexOf('\n')) !== -1) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      try {
        const msg = JSON.parse(line);
        if (msg.id !== undefined && pending.has(msg.id)) {
          const entry = pending.get(msg.id);
          clearTimeout(entry.timer);
          pending.delete(msg.id);
          entry.res(msg);
        }
      } catch {
        // ignore non-JSON lines
      }
    }
  });

  const rpc = (id, method, params = {}, timeoutMs = 5000) =>
    new Promise((res, rej) => {
      if (exited) {
        rej(new Error(`MCP child already exited before ${method} (${exitInfo})`));
        return;
      }
      const timer = setTimeout(() => {
        pending.delete(id);
        rej(new Error(`RPC timeout (${timeoutMs}ms): ${method}; stderr=${stderrBuf.trim()}`));
      }, timeoutMs);
      pending.set(id, { res, rej, timer });
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });

  const notify = (method, params = {}) => {
    if (!exited) {
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n');
    }
  };

  const close = () => {
    try {
      child.kill();
    } catch {
      // ignore
    }
  };

  return { child, rpc, notify, close, getStderr: () => stderrBuf };
}

console.log('=== Context Monitor Automated Regression Suite ===\n');

// 1. Version sync across all 5 files (App plugin + IDE extension)
check('1. Version synced across plugin.json, package.json, mcp-server.mjs, app.ts, ide-extension/package.json', () => {
  const manifest = JSON.parse(readFileSync(join(PLUGIN_DIR, 'plugin.json'), 'utf8'));
  const pkg = JSON.parse(readFileSync(join(PLUGIN_DIR, 'package.json'), 'utf8'));
  const idePkg = JSON.parse(readFileSync(join(WORKSPACE_ROOT, 'ide-extension', 'package.json'), 'utf8'));
  const srv = readFileSync(join(PLUGIN_DIR, 'server', 'mcp-server.mjs'), 'utf8');
  const app = readFileSync(join(PLUGIN_DIR, 'ui-src', 'app.ts'), 'utf8');
  const v = manifest.version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(v), `Invalid semver: ${v}`);
  assert.equal(pkg.version, v, 'package.json version mismatch');
  assert.equal(idePkg.version, v, 'ide-extension/package.json version mismatch');
  assert.ok(srv.includes(`version: '${v}'`) || srv.includes(`version: "${v}"`), 'mcp-server.mjs version mismatch');
  assert.ok(app.includes(`version: '${v}'`) || app.includes(`version: "${v}"`), 'ui-src/app.ts version mismatch');
});

// 2. Syntax checks & UI build invariants
check('2. Syntax check all JS modules + UI & zero-npm Server bundle invariants', () => {
  for (const rel of [
    'lib/i18n.mjs',
    'lib/analyzer.mjs',
    'lib/updater.mjs',
    'hooks/track-context.mjs',
    'server/mcp-server.mjs',
    'server/mcp-server.bundle.mjs',
    'scripts/build-ui.mjs',
    'scripts/build-server.mjs',
  ]) {
    const r = spawnSync(process.execPath, ['--check', join(PLUGIN_DIR, rel)], { encoding: 'utf8' });
    assert.equal(r.status, 0, `node --check failed on ${rel}: ${r.stderr}`);
  }
  for (const rootScript of ['install.mjs', 'uninstall.mjs']) {
    const r = spawnSync(process.execPath, ['--check', join(WORKSPACE_ROOT, rootScript)], { encoding: 'utf8' });
    assert.equal(r.status, 0, `node --check failed on ${rootScript}: ${r.stderr}`);
  }
  const appTs = readFileSync(join(PLUGIN_DIR, 'ui-src', 'app.ts'), 'utf8');
  assert.ok(!appTs.includes('sendMessage'), 'ui-src/app.ts MUST NOT call sendMessage');

  const uiHtmlPath = join(PLUGIN_DIR, 'server', 'ui.html');
  assert.ok(existsSync(uiHtmlPath), 'server/ui.html must exist');
  const html = readFileSync(uiHtmlPath, 'utf8');
  const scriptCloseCount = (html.match(/<\/script/gi) || []).length;
  assert.equal(scriptCloseCount, 1, `Expected 1 </script tag in ui.html, found ${scriptCloseCount}`);
  assert.ok(html.includes('toggle-auto-open'), 'ui.html must include toggle-auto-open switch');
  assert.ok(html.includes('toggle-auto-update'), 'ui.html must include toggle-auto-update switch');
  assert.ok(html.includes('btn-check-update'), 'ui.html must include btn-check-update control');
  assert.ok(html.includes('btn-lang-picker'), 'ui.html must include btn-lang-picker control');

  const mcpCfg = JSON.parse(readFileSync(join(PLUGIN_DIR, 'mcp_config.json'), 'utf8'));
  const serverCmd = mcpCfg?.mcpServers?.[MCP_SERVER_KEY]?.command || '';
  const serverArg = mcpCfg?.mcpServers?.[MCP_SERVER_KEY]?.args?.[0] || '';
  assert.equal(serverCmd, 'node', 'Source plugin/mcp_config.json MUST keep generic "node" command');
  assert.equal(serverArg, '${PLUGIN_ROOT}/server/mcp-server.bundle.mjs', 'mcp_config.json must launch zero-npm server bundle');
  assert.ok(existsSync(join(PLUGIN_DIR, 'bin', 'run-node.sh')), 'plugin/bin/run-node.sh must be bundled');
  assert.ok(existsSync(join(PLUGIN_DIR, 'bin', 'run-node.cmd')), 'plugin/bin/run-node.cmd must be bundled');
  for (const lf of LEGAL_FILES) {
    assert.ok(existsSync(join(PLUGIN_DIR, lf)), `plugin/${lf} must be present for Marketplace packaging`);
  }
  assert.ok(
    html.includes('http-equiv="Content-Security-Policy"') && html.includes("script-src 'sha256-"),
    'ui.html must include standalone SHA-256 CSP meta tag',
  );

  const EXPECTED_PORTABLE_HOOK_CMD =
    `set _='& ("bin/run-node.cmd" hooks/track-context.mjs) & exit /b '; sh bin/run-node.sh hooks/track-context.mjs`;
  const hooksCfg = JSON.parse(readFileSync(join(PLUGIN_DIR, 'hooks.json'), 'utf8'));
  for (const [ev, entries] of Object.entries(hooksCfg?.['context-monitor-tracker'] || {})) {
    assert.ok(Array.isArray(entries) && entries.length > 0, `hooks.json missing ${ev}`);
    assert.equal(entries[0].command, EXPECTED_PORTABLE_HOOK_CMD, `Source plugin/hooks.json ${ev} must use dual-OS minimal-PATH launcher`);
  }

  // Zero-dependency Terminal CLI syntax & behavioral smoke checks
  const cliPath = join(PLUGIN_DIR, 'cli.mjs');
  assert.ok(existsSync(cliPath), 'plugin/cli.mjs must exist');
  const cliSyntax = spawnSync(process.execPath, ['--check', cliPath], { encoding: 'utf8' });
  assert.equal(cliSyntax.status, 0, `node --check failed on cli.mjs: ${cliSyntax.stderr}`);
  const cliHelp = spawnSync(process.execPath, [cliPath, '--help'], { encoding: 'utf8', env: baseChildEnv() });
  assert.equal(cliHelp.status, 0, 'cli.mjs --help must exit 0');
  assert.ok(cliHelp.stdout.includes('META MIND') && cliHelp.stdout.includes('--watch'), 'cli.mjs --help must document brand & --watch');
  const cliOneLine = spawnSync(process.execPath, [cliPath, '--oneline', '--no-color', '--lang=en'], {
    encoding: 'utf8',
    env: baseChildEnv({ CONTEXT_MONITOR_STATE_DIR: join(TEMP_DIR, 'cli-smoke-state') }),
  });
  assert.equal(cliOneLine.status, 0, `cli.mjs --oneline failed: ${cliOneLine.stderr}`);
  assert.ok(cliOneLine.stdout.trim().length > 0, 'cli.mjs --oneline must output status');
  const cliJson = spawnSync(process.execPath, [cliPath, '--json'], {
    encoding: 'utf8',
    env: baseChildEnv({ CONTEXT_MONITOR_STATE_DIR: join(TEMP_DIR, 'cli-smoke-state') }),
  });
  assert.equal(cliJson.status, 0, `cli.mjs --json failed: ${cliJson.stderr}`);
  assert.equal(JSON.parse(cliJson.stdout).ok, true, 'cli.mjs --json must return valid ok=true JSON');
  const cliBadConv = spawnSync(process.execPath, [cliPath, '--conv=../etc/passwd'], { encoding: 'utf8', env: baseChildEnv() });
  assert.notEqual(cliBadConv.status, 0, 'cli.mjs MUST reject invalid --conv IDs');
});

// 3. Universal model formatter & calibrated ceilings
check('3. Model parser: current, future, dates-before-effort, adaptive ceiling (>1.18x)', () => {
  const cases = [
    ['gemini-4-neon-xhigh', 0, 'Gemini 4 Neon (XHigh)', 512_000],
    ['gemini-4-carbon-high', 0, 'Gemini 4 Carbon (High)', 512_000],
    ['gemini-helium', 0, 'Gemini Helium', 512_000],
    ['gemini-helium-high', 0, 'Gemini Helium (High)', 512_000],
    ['gemini-helium-xhigh', 0, 'Gemini Helium (XHigh)', 512_000],
    ['Gemini Helium (High)', 0, 'Gemini Helium (High)', 512_000],
    ['gemini-4-hydrogen-xhigh', 0, 'Gemini 4 Hydrogen (XHigh)', 512_000],
    ['gemini-4-hydrogen-tiered-high', 0, 'Gemini 4 Hydrogen (High)', 512_000],
    ['gemini-3.5-flash-lite', 0, 'Gemini 3.5 Flash Lite', 1_048_576],
    ['gemini-5-oxygen-ultra-xhigh', 0, 'Gemini 5 Oxygen Ultra (XHigh)', 1_048_576],
    ['claude-opus-4-6-thinking-20260501', 0, 'Claude Opus 4.6 (Thinking)', 200_000],
    ['gpt-4.1-high', 0, 'GPT-4.1 (High)', 1_048_576],
    ['gpt-5-codex-high', 0, 'GPT-5 Codex (High)', 400_000],
    ['publishers/google/models/gemini-6-nova-2m-high', 0, 'Gemini 6 Nova 2M (High)', 2_097_152],
    // Adaptive guard: +18K overshoot stays 512K; +188K (>1.18x) expands to 1M
    ['gemini-4-neon-xhigh', 530_000, 'Gemini 4 Neon (XHigh)', 512_000],
    ['gemini-4-neon-xhigh', 700_000, 'Gemini 4 Neon (XHigh)', 1_048_576],
  ];
  for (const [id, obs, expName, expWin] of cases) {
    const m = getModelMeta(id, obs);
    assert.equal(m.displayName, expName, `Name mismatch for ${id}`);
    assert.equal(m.contextWindow, expWin, `Window mismatch for ${id} (obs=${obs})`);
  }
});

// 4. Breakdown math on cache miss + zero-ctx resilience + Cache Drop suppression
check('4. Breakdown preserves categories on cache miss, ignores ctx=0, no false cache drop', () => {
  const p = makeBrainLog('verify_breakdown_1234', [
    { type: 'USER_INPUT', step_index: 0, created_at: '2027-01-01T10:00:00Z', content: '<USER_REQUEST>Analyze project files</USER_REQUEST>' },
    {
      type: 'PLANNER_RESPONSE', step_index: 1, created_at: '2027-01-01T10:00:05Z', model: 'gemini-4-neon-xhigh',
      input_tokens: 10000, cache_read_tokens: 190000, output_tokens: 500,
      tool_calls: [{ name: 'read_file', args: { Path: '"C:\\\\Demo\\\\app.ts"' } }],
    },
    { type: 'GENERIC', step_index: 2, created_at: '2027-01-01T10:00:06Z', content: 'x'.repeat(25000) },
    // Partial cache drop (+20K growth, cache dropped from 190K -> 30K, fresh input 190K)
    {
      type: 'PLANNER_RESPONSE', step_index: 3, created_at: '2027-01-01T10:05:06Z', model: 'gemini-4-neon-xhigh',
      input_tokens: 190000, cache_read_tokens: 30000, output_tokens: 400, tool_calls: [],
    },
    // Transient zero-ctx response must NOT wipe context to 0
    {
      type: 'PLANNER_RESPONSE', step_index: 4, created_at: '2027-01-01T10:05:10Z', model: 'gemini-4-neon-xhigh',
      input_tokens: 0, cache_read_tokens: 0, output_tokens: 0, tool_calls: [],
    },
  ]);

  const data = analyzeConversation({
    conversationId: 'verify_breakdown_1234',
    transcriptPath: p,
    includeRollingUsage: false,
    includeEnv: false,
    language: 'en',
  });

  assert.equal(data.exact.currentContextTokens, 220_000, 'Zero-ctx step must not wipe context');
  const activeSum = data.breakdown
    .filter((b) => !['buffer', 'free'].includes(b.key))
    .reduce((acc, b) => acc + b.tokens, 0);
  assert.equal(activeSum, 220_000, 'Breakdown active rows must sum exactly to currentContextTokens');
  const deltaRow = data.breakdown.find((b) => b.key === 'last_delta');
  assert.equal(deltaRow.tokens, 20_000, 'last_delta must be real delta (+20K), not full 190K fresh input');
  assert.equal(data.cacheHealth.latestDropActive, true, 'Real prefix shrink (190K -> 30K) should trigger cache drop');
  assert.equal(data.cacheHealth.lastDrop.reasonCode, 'idle_ttl');
  assert.equal(data.cacheHealth.lastDrop.reason, 'Idle too long (prompt cache expired)');

  const dataVi = analyzeConversation({
    conversationId: 'verify_breakdown_1234',
    transcriptPath: p,
    includeRollingUsage: false,
    includeEnv: false,
    language: 'vi',
  });
  assert.equal(dataVi.cacheHealth.lastDrop.reason, 'Tạm nghỉ lâu (hết hạn giữ cache)');
});

// 5. Synthetic Orchestrator & /swarm isolation test
check('5. Synthetic /swarm & single-model strict per-conversation isolation', () => {
  const nowIso = new Date().toISOString();
  const swarmPath = makeBrainLog('verify_swarm_a1234', [
    { type: 'USER_INPUT', step_index: 0, created_at: nowIso, content: '<USER_REQUEST>/swarm Audit plugin</USER_REQUEST>' },
    {
      type: 'PLANNER_RESPONSE', step_index: 1, created_at: nowIso, model: 'gemini-4-carbon-high',
      input_tokens: 5000, cache_read_tokens: 45000, output_tokens: 300,
      tool_calls: [
        { name: 'swarm', args: { action: '"title"', title: '"Plugin Audit"' } },
        { name: 'swarm', args: { action: '"add"', name: '"auditor"', model: '"gemini-5-pro-high"', brief: '"Audit code"' } },
      ],
    },
    { type: 'GENERIC', step_index: 2, created_at: nowIso, content: '{"status":"titled","title":"Plugin Audit"}' },
    { type: 'GENERIC', step_index: 3, created_at: nowIso, content: '{"status":"added","name":"auditor","model":"gemini-5-pro-high","conversation_id":"11111111-2222-3333-4444-555555555555"}' },
    {
      type: 'PLANNER_RESPONSE', step_index: 4, created_at: nowIso, model: 'gemini-4-carbon-high',
      input_tokens: 2000, cache_read_tokens: 50000, output_tokens: 200,
      tool_calls: [{ name: 'swarm', args: { action: '"status"' } }],
    },
    { type: 'GENERIC', step_index: 5, created_at: nowIso, content: '{"members":[{"name":"auditor","role":"worker","state":"working","killed":false,"model":"gemini-5-pro-high"}]}' },
  ]);
  const soloPath = makeBrainLog('verify_solo_b1234', [
    { type: 'USER_INPUT', step_index: 0, created_at: nowIso, content: '<USER_REQUEST>Simple question</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: nowIso, model: 'gemini-4-neon-xhigh', input_tokens: 4000, cache_read_tokens: 30000, output_tokens: 150, tool_calls: [] },
  ]);

  const a = analyzeConversation({ conversationId: 'verify_swarm_a1234', transcriptPath: swarmPath, includeRollingUsage: false, includeEnv: false });
  const b = analyzeConversation({ conversationId: 'verify_solo_b1234', transcriptPath: soloPath, includeRollingUsage: false, includeEnv: false });

  assert.equal(a.squad.mode, 'swarm');
  assert.equal(a.squad.swarmTitle, 'Plugin Audit');
  assert.equal(a.squad.activeCount, 1, 'killed:false in JSON MUST NOT flip working worker to killed!');
  assert.equal(a.squad.killedCount, 0);
  assert.equal(a.squad.members[0].id, '11111111-2222-3333-4444-555555555555', 'snake_case conversation_id must link');

  assert.equal(b.squad.mode, 'none', 'Solo conversation must stay isolated from Swarm conversation');
  assert.equal(b.squad.totalCount, 0);
});

// 6. MCP Server JSON-RPC stdio security & protocol test (isolated temp state dir)
const MCP_TEST_STATE_DIR = join(TEMP_DIR, 'mcp-state');
mkdirSync(MCP_TEST_STATE_DIR, { recursive: true });

await checkAsync('6. MCP stdio server: initialize, tools/list, resources/read, silent mode, global toggle, path security', async () => {
  const client = spawnMcpClient(join(PLUGIN_DIR, 'server', 'mcp-server.mjs'), {
    CONTEXT_MONITOR_STATE_DIR: MCP_TEST_STATE_DIR,
  });
  const { rpc } = client;

  try {
    const init = await rpc(1, 'initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {
        extensions: {
          'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] },
        },
      },
      clientInfo: { name: 'verify-all', version: '1.0.0' },
    });
    const manifest = JSON.parse(readFileSync(join(PLUGIN_DIR, 'plugin.json'), 'utf8'));
    assert.equal(init.result?.serverInfo?.version, manifest.version);

    const tools = await rpc(2, 'tools/list');
    assert.equal(tools.result?.tools?.length, 6, 'Expected 6 MCP tools for MCP Apps client');

    const uiRes = await rpc(3, 'resources/read', { uri: 'ui://context-monitor/panel.html' });
    const html = uiRes.result?.contents?.[0]?.text || '';
    assert.ok(html.includes('<!doctype html>') && (html.match(/<\/script/gi) || []).length === 1);

    // P3-04: Single-fault negative security checks (separate cases, not combined)
    const badPath = await rpc(4, 'tools/call', {
      name: 'open_context_monitor',
      arguments: { transcriptPath: 'C:/Windows/win.ini' },
    });
    assert.equal(badPath.result?.isError, true, 'Must reject transcriptPath outside BRAIN_DIRS');

    const badLimitOnly = await rpc(5, 'tools/call', {
      name: 'app_update_prefs',
      arguments: { targetLimit: 500, conversationId: 'verify_silent_conv1' },
    });
    assert.equal(badLimitOnly.result?.isError, true, 'Must reject out-of-range targetLimit (500)');

    const badProtoConvOnly = await rpc(15, 'tools/call', {
      name: 'app_update_prefs',
      arguments: { targetLimit: 120_000, conversationId: '__proto__' },
    });
    assert.equal(badProtoConvOnly.result?.isError, true, 'Must reject prototype key conversationId (__proto__)');

    // Silent open_context_monitor check: strict minimal model-safe allowlist (P1-05)
    const silentOpen = await rpc(6, 'tools/call', {
      name: 'open_context_monitor',
      arguments: { conversationId: 'verify_silent_conv1', workspacePath: 'C:/Demo/ProjectA', silent: true },
    });
    assert.notEqual(silentOpen.result?.isError, true, 'Silent open_context_monitor must succeed');
    const silentText = silentOpen.result?.content?.[0]?.text || '';
    assert.ok(silentText.length > 0 && silentText.length < 160, `Silent text should be minimal, got len=${silentText.length}`);
    assert.ok(
      silentText.includes('open requested') && !silentText.includes('opened silently'),
      'Silent open_context_monitor must not falsely claim panel already mounted before UI handshake',
    );
    assert.equal(silentOpen.result?.structuredContent?.ok, true);
    assert.equal(silentOpen.result?.structuredContent?.minimal, true, 'open_context_monitor must return minimal model-safe payload');
    assert.equal(silentOpen.result?.structuredContent?.title, undefined, 'Model payload must omit title');
    assert.equal(silentOpen.result?.structuredContent?.turnHistory, undefined, 'Model payload must omit turnHistory');
    assert.equal(silentOpen.result?.structuredContent?.prefs, undefined, 'Model payload must omit prefs');
    assert.equal(silentOpen.result?.structuredContent?.rollingUsage, undefined, 'Model payload must omit rollingUsage');

    // Full app-only state check confirms default autoOpenOnNewChat=true
    const initialAppState = await rpc(16, 'tools/call', {
      name: 'app_get_context_state',
      arguments: { conversationId: 'verify_silent_conv1' },
    });
    assert.equal(initialAppState.result?.structuredContent?.prefs?.autoOpenOnNewChat, true, 'Default autoOpenOnNewChat must be true');

    // Per-conversation custom limit + global-only autoOpenOnNewChat toggle isolation
    const setPerConv = await rpc(7, 'tools/call', {
      name: 'app_update_prefs',
      arguments: { conversationId: 'verify_silent_conv1', targetLimit: 320_000, saveAsDefault: false },
    });
    assert.equal(setPerConv.result?.structuredContent?.prefs?.targetLimit, 320_000);
    assert.equal(setPerConv.result?.structuredContent?.prefs?.isCustomForConversation, true);

    // Toggle global autoOpenOnNewChat=false even WITHOUT conversationId -> must NOT wipe per-conv override or default limit
    const toggleGlobalOff = await rpc(8, 'tools/call', {
      name: 'app_update_prefs',
      arguments: { autoOpenOnNewChat: false },
    });
    assert.notEqual(toggleGlobalOff.result?.isError, true, 'Global autoOpenOnNewChat toggle must work without conversationId');
    assert.equal(toggleGlobalOff.result?.structuredContent?.prefs?.autoOpenOnNewChat, false);

    // Verify per-conversation custom limit remained intact while seeing global autoOpenOnNewChat=false
    const checkPerConv = await rpc(9, 'tools/call', {
      name: 'app_get_context_state',
      arguments: { conversationId: 'verify_silent_conv1' },
    });
    assert.equal(checkPerConv.result?.structuredContent?.prefs?.targetLimit, 320_000, 'Global autoOpen toggle must preserve per-chat targetLimit');
    assert.equal(checkPerConv.result?.structuredContent?.prefs?.autoOpenOnNewChat, false, 'Per-chat view must reflect global autoOpenOnNewChat=false');
    assert.equal(checkPerConv.result?.structuredContent?.prefs?.language, 'auto', 'Default language preference must be auto');
    assert.equal(checkPerConv.result?.structuredContent?.language, 'en', 'Default auto language with empty hostLocale must resolve to en');

    // Sync hostLocale=ja-JP in auto mode -> resolves to ja WITHOUT wiping per-conv limit or autoOpenOnNewChat
    const syncHostJa = await rpc(10, 'tools/call', {
      name: 'app_update_prefs',
      arguments: { hostLocale: 'ja-JP' },
    });
    assert.notEqual(syncHostJa.result?.isError, true, 'Global hostLocale update must succeed without conversationId');
    assert.equal(syncHostJa.result?.structuredContent?.language, 'ja', 'Auto language must sync to ja when hostLocale is ja-JP');

    // Manual override to vi -> overrides hostLocale=ja-JP while preserving per-chat limit
    const setLangVi = await rpc(11, 'tools/call', {
      name: 'app_update_prefs',
      arguments: { language: 'vi', conversationId: 'verify_silent_conv1' },
    });
    assert.equal(setLangVi.result?.structuredContent?.prefs?.language, 'vi');
    assert.equal(setLangVi.result?.structuredContent?.language, 'vi');
    assert.equal(setLangVi.result?.structuredContent?.prefs?.targetLimit, 320_000, 'Global language update must preserve per-chat targetLimit');
    assert.equal(setLangVi.result?.structuredContent?.prefs?.autoOpenOnNewChat, false, 'Global language update must preserve autoOpenOnNewChat');

    // Security check (P1-06): origin-only URL sanitization & full command stripping on MCP payloads
    const secretWs = join(TEMP_DIR, 'ws-secret-mcp');
    mkdirSync(join(secretWs, '.agents'), { recursive: true });
    writeFileSync(
      join(secretWs, '.agents', 'mcp_config.json'),
      JSON.stringify({
        mcpServers: {
          remoteSecret: {
            url: 'https://user:pass@api.example.com/secret-path-token/mcp?api_key=TOP_SECRET_999#frag',
            eager: false,
          },
        },
      }),
      'utf8',
    );
    const rawAnalysis = analyzeConversation({
      conversationId: 'verify_secret_conv',
      workspacePaths: [secretWs],
      includeRollingUsage: false,
      includeEnv: true,
    });
    const rawSrv = rawAnalysis.env.mcpServers.find((s) => s.name === 'remoteSecret');
    assert.ok(rawSrv, 'Expected workspace remoteSecret MCP server in raw analyzeConversation');
    assert.equal(rawSrv.command, 'https://api.example.com', 'collectMcpFromFile must reduce HTTP(S) URLs to origin-only');

    const secretCall = await rpc(12, 'tools/call', {
      name: 'open_context_monitor',
      arguments: { conversationId: 'verify_secret_conv', workspacePath: secretWs, silent: false },
    });
    assert.notEqual(secretCall.result?.isError, true, 'open_context_monitor with workspace MCP must succeed');
    const serializedSecretCall = JSON.stringify(secretCall.result);
    assert.ok(!serializedSecretCall.includes('TOP_SECRET_999'), 'MCP payload MUST NOT leak ?api_key= secrets');
    assert.ok(!serializedSecretCall.includes('secret-path-token'), 'MCP payload MUST NOT leak pathname token secrets');
    assert.ok(!serializedSecretCall.includes('user:pass'), 'MCP payload MUST NOT leak basic auth credentials');
    assert.equal(secretCall.result?.structuredContent?.env, undefined, 'Model surface open_context_monitor must omit env lists');

    const secretAppState = await rpc(17, 'tools/call', {
      name: 'app_get_context_state',
      arguments: { conversationId: 'verify_secret_conv' },
    });
    const appMcpServers = secretAppState.result?.structuredContent?.env?.mcpServers || [];
    for (const s of appMcpServers) {
      assert.equal('command' in s, false, 'sanitizeAnalysisOutput MUST strip env.mcpServers[].command');
    }
    const sanitizedAppRaw = sanitizeAnalysisOutput(rawAnalysis, { surface: 'app' });
    const returnedSrv = sanitizedAppRaw.env.mcpServers.find((s) => s.name === 'remoteSecret');
    assert.ok(returnedSrv, 'Expected remoteSecret in app structuredContent.env.mcpServers');
    assert.equal('command' in returnedSrv, false, 'sanitizeAnalysisOutput MUST strip env.mcpServers[].command');

    // Panel-connect handshake check: surface='global' must NOT ack aux_pane; surface='aux_pane' MUST ack once
    const ackConvId = 'verify_panel_ack_01';
    const ackConvDir = join(MCP_TEST_STATE_DIR, 'conv');
    mkdirSync(ackConvDir, { recursive: true });
    const ackConvFile = join(ackConvDir, `${ackConvId}.json`);
    writeFileSync(
      ackConvFile,
      JSON.stringify({
        conversationId: ackConvId,
        autoOpenTriggeredAt: Date.now() - 5000,
        autoOpenAttempts: 1,
        autoOpenReason: 'auto_open_turn1',
        updatedAtMs: Date.now() - 5000,
      }),
      'utf8',
    );
    await rpc(13, 'tools/call', {
      name: 'app_get_context_state',
      arguments: { conversationId: ackConvId, surface: 'global' },
    });
    assert.equal(
      JSON.parse(readFileSync(ackConvFile, 'utf8')).panelConnectedAt,
      undefined,
      'surface=global poll MUST NOT falsely mark aux_pane as connected',
    );
    await rpc(14, 'tools/call', {
      name: 'app_get_context_state',
      arguments: { conversationId: ackConvId, surface: 'aux_pane' },
    });
    const ackedState = JSON.parse(readFileSync(ackConvFile, 'utf8'));
    assert.ok(
      Number(ackedState.panelConnectedAt) > 0 && ackedState.panelConnectedSurface === 'aux_pane',
      'surface=aux_pane poll MUST record panelConnectedAt once',
    );

    // app_set_compact_continue: arm & disarm per-conversation one-shot Stop hook continuation
    const armRes = await rpc(16, 'tools/call', {
      name: 'app_set_compact_continue',
      arguments: { conversationId: ackConvId, armed: true, language: 'vi' },
    });
    assert.notEqual(armRes.result?.isError, true, 'app_set_compact_continue(armed:true) should succeed');
    assert.equal(armRes.result?.structuredContent?.armed, true);
    const armedExp = Number(armRes.result?.structuredContent?.expiresAt);
    assert.ok(armedExp > Date.now() + 10 * 60 * 1000, 'app_set_compact_continue default TTL must cover 15 minutes');
    const armedState = JSON.parse(readFileSync(ackConvFile, 'utf8'));
    assert.equal(armedState.pendingCompactContinue?.language, 'vi');

    const disarmRes = await rpc(17, 'tools/call', {
      name: 'app_set_compact_continue',
      arguments: { conversationId: ackConvId, armed: false },
    });
    assert.notEqual(disarmRes.result?.isError, true, 'app_set_compact_continue(armed:false) should succeed');
    assert.equal(disarmRes.result?.structuredContent?.armed, false);
    const disarmedState = JSON.parse(readFileSync(ackConvFile, 'utf8'));
    assert.equal(disarmedState.pendingCompactContinue, undefined);
  } finally {
    client.close();
  }
});

// 7. Auto-Open Lifecycle Hook tests (isolated temp state dir)
check('7. Auto-open hook: Turn-1 one-shot, skips /context, old chats, child agents, IDE/CLI, and honors global toggle', () => {
  const hookStateDir = join(TEMP_DIR, 'hook-state');
  mkdirSync(hookStateDir, { recursive: true });
  const hookScript = join(PLUGIN_DIR, 'hooks', 'track-context.mjs');

  const runHook = (payloadObj) => {
    const res = spawnSync(process.execPath, [hookScript], {
      input: JSON.stringify(payloadObj),
      encoding: 'utf8',
      env: baseChildEnv({ CONTEXT_MONITOR_STATE_DIR: hookStateDir }),
    });
    assert.equal(res.status, 0, `Hook exited non-zero (${res.status}): ${res.stderr}`);
    return JSON.parse((res.stdout || '{}').trim());
  };

  // Case A: Brand-new interactive chat (Turn 1, invNum 0) -> MUST inject silent auto-open once WITHOUT workspacePath (P1-05)
  const freshTr = makeBrainLog('verify_auto_fresh_01', [
    { type: 'USER_INPUT', step_index: 0, created_at: new Date().toISOString(), content: '<USER_REQUEST>Giup toi kiem tra code</USER_REQUEST>' },
  ]);
  const out1 = runHook({
    hookEventName: 'PreInvocation',
    conversationId: 'verify_auto_fresh_01',
    invocationNum: 0,
    initialNumSteps: 1,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: freshTr,
    lastUserInput: 'Giup toi kiem tra code',
  });
  assert.equal(out1.terminationBehavior, undefined, 'Auto-open hook must NEVER terminate');
  assert.equal(out1.injectSteps?.length, 1, 'Fresh root chat Turn 1 must inject 1 auto-open step');
  const sysText = out1.injectSteps[0]?.systemMessage?.systemMessage || '';
  assert.equal(
    out1.injectSteps[0]?.systemMessage?.metadata,
    undefined,
    'Auto-open systemMessage MUST omit metadata (prevents Antigravity ScrubInternalFields drop bug)',
  );
  assert.ok(sysText.includes(MCP_FULL_SERVER_NAME), `System instruction must reference ${MCP_FULL_SERVER_NAME}`);
  assert.ok(sysText.includes('open_context_monitor'), 'System instruction must invoke open_context_monitor');
  assert.ok(sysText.includes('"conversationId":"verify_auto_fresh_01"'), 'Must bind exact conversationId');
  assert.ok(sysText.includes('"silent":true'), 'Must pass silent:true');
  assert.ok(!sysText.includes('workspacePath') && !sysText.includes('DemoApp'), 'P1-05: Auto-open systemMessage MUST NOT embed local workspacePath');

  // Case B: Second invocation on SAME conversation -> MUST NOT re-inject (strictly one-shot)
  const out2 = runHook({
    hookEventName: 'PreInvocation',
    conversationId: 'verify_auto_fresh_01',
    invocationNum: 0,
    initialNumSteps: 1,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: freshTr,
    lastUserInput: 'Cau hoi tiep theo',
  });
  assert.equal(out2.injectSteps, undefined, 'Same conversation must NOT trigger auto-open twice');

  // Case C: Brand-new chat with explicit /context -> MUST skip auto-open
  const slashTr = makeBrainLog('verify_auto_slash_02', [
    { type: 'USER_INPUT', step_index: 0, created_at: new Date().toISOString(), content: '<USER_REQUEST>/context</USER_REQUEST>' },
  ]);
  const outSlash = runHook({
    hookEventName: 'PreInvocation',
    conversationId: 'verify_auto_slash_02',
    invocationNum: 0,
    initialNumSteps: 1,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: slashTr,
    lastUserInput: '/context',
  });
  assert.equal(outSlash.injectSteps, undefined, 'Explicit /context must skip auto-open injection');

  // Case D: Existing multi-turn chat (already has PLANNER_RESPONSE) -> MUST skip auto-open
  const oldTr = makeBrainLog('verify_auto_old_03', [
    { type: 'USER_INPUT', step_index: 0, created_at: new Date().toISOString(), content: '<USER_REQUEST>Old chat</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: new Date().toISOString(), model: 'gemini-4-neon-xhigh', input_tokens: 5000, cache_read_tokens: 15000, output_tokens: 200, tool_calls: [] },
  ]);
  const outOld = runHook({
    hookEventName: 'PreInvocation',
    conversationId: 'verify_auto_old_03',
    invocationNum: 0,
    initialNumSteps: 2,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: oldTr,
    lastUserInput: 'Tiep tuc chat cu',
  });
  const oldSys = outOld.injectSteps?.[0]?.systemMessage?.systemMessage || '';
  assert.ok(!oldSys.includes('open_context_monitor'), 'Existing multi-turn chat must NOT trigger auto-open');

  // Case E: Real child subagent & real Swarm worker (SYSTEM_MESSAGE) -> MUST skip auto-open
  const subTr = makeBrainLog('verify_auto_sub_04', [
    { type: 'SYSTEM_MESSAGE', step_index: 0, created_at: new Date().toISOString(), content: 'Subagent task brief' },
  ]);
  const outSub = runHook({
    hookEventName: 'PreInvocation',
    conversationId: 'verify_auto_sub_04',
    invocationNum: 0,
    initialNumSteps: 1,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: subTr,
    lastUserInput: '',
  });
  assert.equal(outSub.injectSteps, undefined, 'Child subagent (SYSTEM_MESSAGE) must skip auto-open');

  const swarmWorkerTr = makeBrainLog('verify_auto_swarm_05', [
    { type: 'SYSTEM_MESSAGE', step_index: 0, created_at: new Date().toISOString(), content: '<swarm_worker>Audit module X</swarm_worker>' },
  ]);
  const outSwarm = runHook({
    hookEventName: 'PreInvocation',
    conversationId: 'verify_auto_swarm_05',
    invocationNum: 0,
    initialNumSteps: 1,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: swarmWorkerTr,
    lastUserInput: '',
  });
  assert.equal(outSwarm.injectSteps, undefined, 'Swarm worker (SYSTEM_MESSAGE) must skip auto-open');

  // Case F: Global toggle OFF in prefs.json -> brand-new interactive chat MUST skip auto-open
  writeFileSync(
    join(hookStateDir, 'prefs.json'),
    JSON.stringify({ defaults: { targetLimit: null, thresholdAction: 'auto_compact', inlineBarMode: 'turn', autoOpenOnNewChat: false }, perConversation: {} }),
    'utf8',
  );
  const offTr = makeBrainLog('verify_auto_off_06', [
    { type: 'USER_INPUT', step_index: 0, created_at: new Date().toISOString(), content: '<USER_REQUEST>Mo chat moi khi dang tat</USER_REQUEST>' },
  ]);
  const outDisabled = runHook({
    hookEventName: 'PreInvocation',
    conversationId: 'verify_auto_off_06',
    invocationNum: 0,
    initialNumSteps: 1,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: offTr,
    lastUserInput: 'Mo chat moi khi dang tat',
  });
  assert.equal(outDisabled.injectSteps, undefined, 'When autoOpenOnNewChat is false, fresh chat must skip auto-open');

  // Case G: Both antigravity-cli AND antigravity-ide sessions MUST skip App Turn-1 Auto-Open (P2-03)
  writeFileSync(
    join(hookStateDir, 'prefs.json'),
    JSON.stringify({ defaults: { targetLimit: null, thresholdAction: 'auto_compact', inlineBarMode: 'turn', autoOpenOnNewChat: true }, perConversation: {} }),
    'utf8',
  );
  const cliTr = makeBrainLog(
    'verify_auto_cli_07',
    [{ type: 'USER_INPUT', step_index: 0, created_at: new Date().toISOString(), content: '<USER_REQUEST>Run headless cli</USER_REQUEST>' }],
    { hostDir: 'antigravity-cli' },
  );
  const outCli = runHook({
    hookEventName: 'PreInvocation',
    conversationId: 'verify_auto_cli_07',
    invocationNum: 0,
    initialNumSteps: 1,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: cliTr,
    lastUserInput: 'Run headless cli',
  });
  assert.equal(outCli.injectSteps, undefined, 'antigravity-cli sessions MUST skip Turn-1 Auto-Open');

  const ideTr = makeBrainLog(
    'verify_auto_ide_07b',
    [{ type: 'USER_INPUT', step_index: 0, created_at: new Date().toISOString(), content: '<USER_REQUEST>Run in IDE</USER_REQUEST>' }],
    { hostDir: 'antigravity-ide' },
  );
  const outIdeHost = runHook({
    hookEventName: 'PreInvocation',
    conversationId: 'verify_auto_ide_07b',
    invocationNum: 0,
    initialNumSteps: 1,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: ideTr,
    lastUserInput: 'Run in IDE',
  });
  assert.equal(outIdeHost.injectSteps, undefined, 'P2-03: antigravity-ide sessions MUST skip App Turn-1 Auto-Open');

  // Case H: Empty convId + null transcriptPath MUST safely return {} (never guard another active chat)
  const outEmpty = runHook({
    hookEventName: 'PreInvocation',
    conversationId: '',
    invocationNum: 1,
    transcriptPath: null,
    lastUserInput: 'Orphan hook payload',
  });
  assert.deepEqual(outEmpty, {}, 'Empty convId + null transcriptPath MUST return {}');

  // Case I: Minimized-window recovery — when Turn-1 open_context_monitor was skipped by host while minimized
  // (panelConnectedAt unset), hook retries after backoff on invNum>=1 AND on next user turn invNum=0,
  // then STOPS PERMANENTLY once aux_pane connects (panelConnectedAt set), and NEVER retries pre-upgrade chats.
  const minConvId = 'verify_auto_min_08';
  const minConvFile = join(hookStateDir, 'conv', `${minConvId}.json`);
  const minFreshTr = makeBrainLog(minConvId, [
    { type: 'USER_INPUT', step_index: 0, created_at: new Date().toISOString(), content: '<USER_REQUEST>Start long background task then minimize</USER_REQUEST>' },
  ]);
  const outMin1 = runHook({
    hookEventName: 'PreInvocation',
    conversationId: minConvId,
    invocationNum: 0,
    initialNumSteps: 1,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: minFreshTr,
    lastUserInput: 'Start long background task then minimize',
  });
  assert.equal(outMin1.injectSteps?.length, 1, 'Initial Turn-1 must trigger auto-open');
  const stMin1 = JSON.parse(readFileSync(minConvFile, 'utf8'));
  assert.equal(stMin1.autoOpenAttempts, 1, 'Initial Turn-1 must set autoOpenAttempts=1');
  assert.equal(stMin1.panelConnectedAt, undefined, 'panelConnectedAt must remain unset until aux_pane mounts');

  // Update transcript to multi-step mid-run state
  writeJsonl(minFreshTr, [
    { type: 'USER_INPUT', step_index: 0, created_at: new Date().toISOString(), content: '<USER_REQUEST>Start long background task then minimize</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: new Date().toISOString(), model: 'gemini-4-neon-xhigh', input_tokens: 5000, cache_read_tokens: 15000, output_tokens: 200, tool_calls: [] },
  ]);

  // Immediately after (0ms elapsed) at invNum=1 -> MUST NOT spam retry
  const outMinTooSoon = runHook({
    hookEventName: 'PreInvocation',
    conversationId: minConvId,
    invocationNum: 1,
    initialNumSteps: 3,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: minFreshTr,
    lastUserInput: 'Start long background task then minimize',
  });
  assert.ok(
    !(outMinTooSoon.injectSteps?.[0]?.systemMessage?.systemMessage || '').includes('open_context_monitor'),
    'Must respect 30s backoff before mid-run auto-open retry',
  );

  // Simulate 15s elapsed while background/auto-rotated/minimized -> MUST retry at invNum=1 with explicit RETRY override wording
  stMin1.autoOpenTriggeredAt = Date.now() - 15_000;
  writeFileSync(minConvFile, JSON.stringify(stMin1), 'utf8');
  const outMinRetryInTurn = runHook({
    hookEventName: 'PreInvocation',
    conversationId: minConvId,
    invocationNum: 1,
    initialNumSteps: 5,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: minFreshTr,
    lastUserInput: 'Start long background task then minimize',
  });
  const retryInTurnMsg = outMinRetryInTurn.injectSteps?.[0]?.systemMessage?.systemMessage || '';
  assert.ok(
    retryInTurnMsg.includes('open_context_monitor') &&
      retryInTurnMsg.includes('[Context Monitor Auto-Open RETRY #2]') &&
      retryInTurnMsg.includes('AGAIN NOW') &&
      !retryInTurnMsg.includes('VERY FIRST tool call batch'),
    'Unconnected chat retry MUST use distinct RETRY #2 override wording (never stale Turn-1 wording)',
  );
  assert.equal(
    outMinRetryInTurn.injectSteps?.[0]?.systemMessage?.metadata,
    undefined,
    'Auto-open retry systemMessage MUST omit metadata (Boundary F)',
  );
  const stMin2 = JSON.parse(readFileSync(minConvFile, 'utf8'));
  assert.equal(stMin2.autoOpenAttempts, 2);
  assert.equal(stMin2.autoOpenInTurnRetries, 1);
  assert.equal(stMin2.autoOpenUserTurnRetries, 0);
  assert.equal(stMin2.autoOpenReason, 'auto_open_retry_in_turn');

  // Background task wakeup fires invNum=0 with IDENTICAL lastUserInput & unchanged userTurns:
  // MUST NOT be misclassified as auto_open_retry_user_turn and MUST respect 25s in-turn backoff #2!
  stMin2.autoOpenTriggeredAt = Date.now() - 10_000;
  writeFileSync(minConvFile, JSON.stringify(stMin2), 'utf8');
  const outBgWakeupTooSoon = runHook({
    hookEventName: 'PreInvocation',
    conversationId: minConvId,
    invocationNum: 0,
    initialNumSteps: 7,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: minFreshTr,
    lastUserInput: 'Start long background task then minimize',
  });
  assert.ok(
    !(outBgWakeupTooSoon.injectSteps?.[0]?.systemMessage?.systemMessage || '').includes('open_context_monitor'),
    'Background task wakeup (invNum=0, same userTurns & input) MUST NOT trigger 8s user-turn retry',
  );

  // After 26s elapsed, background task wakeup routes cleanly to auto_open_retry_in_turn (preserving user-turn budget!)
  stMin2.autoOpenTriggeredAt = Date.now() - 26_000;
  writeFileSync(minConvFile, JSON.stringify(stMin2), 'utf8');
  const outBgWakeupBackoff = runHook({
    hookEventName: 'PreInvocation',
    conversationId: minConvId,
    invocationNum: 0,
    initialNumSteps: 7,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: minFreshTr,
    lastUserInput: 'Start long background task then minimize',
  });
  assert.ok(
    (outBgWakeupBackoff.injectSteps?.[0]?.systemMessage?.systemMessage || '').includes('[Context Monitor Auto-Open RETRY #3]'),
    'Background task wakeup after in-turn backoff MUST emit RETRY #3',
  );
  const stMinBg = JSON.parse(readFileSync(minConvFile, 'utf8'));
  assert.equal(stMinBg.autoOpenReason, 'auto_open_retry_in_turn', 'Background wakeup MUST stay auto_open_retry_in_turn');
  assert.equal(stMinBg.autoOpenInTurnRetries, 2);
  assert.equal(stMinBg.autoOpenUserTurnRetries, 0, 'Background wakeup MUST NOT burn user-turn retry budget');

  // Even if ALL 7 in-turn retries are exhausted while running in background (Auto-Rotate scenario),
  // a genuine new user turn (Turn 2) MUST STILL trigger auto_open_retry_user_turn!
  stMinBg.autoOpenInTurnRetries = 7;
  stMinBg.autoOpenTriggeredAt = Date.now() - 10_000;
  writeFileSync(minConvFile, JSON.stringify(stMinBg), 'utf8');
  const outMinRetryUserTurn = runHook({
    hookEventName: 'PreInvocation',
    conversationId: minConvId,
    invocationNum: 0,
    initialNumSteps: 8,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: minFreshTr,
    lastUserInput: 'Tiep tuc sau khi mo lai cua so',
  });
  const retryUserTurnMsg = outMinRetryUserTurn.injectSteps?.[0]?.systemMessage?.systemMessage || '';
  assert.ok(
    retryUserTurnMsg.includes('open_context_monitor') &&
      retryUserTurnMsg.includes('[Context Monitor Auto-Open RETRY #4]'),
    'Unconnected Auto-Rotate chat MUST still retry on genuine user follow-up turn even after all 7 in-turn retries exhausted',
  );
  const stMin3 = JSON.parse(readFileSync(minConvFile, 'utf8'));
  assert.equal(stMin3.autoOpenAttempts, 4);
  assert.equal(stMin3.autoOpenUserTurnRetries, 1);
  assert.equal(stMin3.autoOpenReason, 'auto_open_retry_user_turn');
  assert.equal(stMin3.lastUserInput, undefined, 'Conv state MUST NEVER store raw lastUserInput');

  // Once panelConnectedAt is set (Side Panel mounted once — even if user later closes ×), retries MUST stop forever
  stMin3.panelConnectedAt = Date.now() - 120_000;
  stMin3.autoOpenTriggeredAt = Date.now() - 120_000;
  writeFileSync(minConvFile, JSON.stringify(stMin3), 'utf8');
  const outMinAfterConnect = runHook({
    hookEventName: 'PreInvocation',
    conversationId: minConvId,
    invocationNum: 0,
    initialNumSteps: 10,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: minFreshTr,
    lastUserInput: 'User manually closed tab after it opened',
  });
  assert.ok(
    !(outMinAfterConnect.injectSteps?.[0]?.systemMessage?.systemMessage || '').includes('open_context_monitor'),
    'Once panelConnectedAt is set, hook MUST NEVER re-open (respects manual close)',
  );

  // Legacy pre-upgrade conv state (autoOpenTriggeredAt set without autoOpenAttempts) MUST NOT falsely retry
  const legacyConvId = 'verify_auto_legacy_09';
  const legacyTr = makeBrainLog(legacyConvId, [
    { type: 'USER_INPUT', step_index: 0, created_at: new Date().toISOString(), content: '<USER_REQUEST>Resume older pre-upgrade chat</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: new Date().toISOString(), model: 'gemini-4-neon-xhigh', input_tokens: 5000, cache_read_tokens: 15000, output_tokens: 200, tool_calls: [] },
  ]);
  writeFileSync(
    join(hookStateDir, 'conv', `${legacyConvId}.json`),
    JSON.stringify({
      conversationId: legacyConvId,
      autoOpenTriggeredAt: Date.now() - 300_000,
      autoOpenReason: 'auto_open_turn1',
      updatedAtMs: Date.now() - 300_000,
    }),
    'utf8',
  );
  const outLegacy = runHook({
    hookEventName: 'PreInvocation',
    conversationId: legacyConvId,
    invocationNum: 0,
    initialNumSteps: 6,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: legacyTr,
    lastUserInput: 'Resume older pre-upgrade chat',
  });
  assert.ok(
    !(outLegacy.injectSteps?.[0]?.systemMessage?.systemMessage || '').includes('open_context_monitor'),
    'Pre-upgrade conversations without autoOpenAttempts MUST NOT falsely retry',
  );

  // Case K: Stop hook one-shot compact-continue lifecycle (stay armed while prior turn wraps -> continue once after CHECKPOINT -> never loop -> disarm on non-compact turn / cancel)
  const ccConvId = 'verify_compact_cont_10';
  const ccTr = makeBrainLog(ccConvId, [
    { type: 'USER_INPUT', step_index: 0, created_at: new Date().toISOString(), content: '<USER_REQUEST>Build feature X</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: new Date().toISOString(), model: 'gemini-4-neon-xhigh', input_tokens: 10_000, cache_read_tokens: 80_000, output_tokens: 500, tool_calls: [] },
  ]);
  const ccStateFile = join(hookStateDir, 'conv', `${ccConvId}.json`);
  const armCompactState = (overrides = {}) => {
    writeFileSync(
      ccStateFile,
      JSON.stringify({
        conversationId: ccConvId,
        updatedAtMs: Date.now(),
        pendingCompactContinue: {
          armedAt: Date.now(),
          armedAtIso: new Date().toISOString(),
          expiresAt: Date.now() + 300_000,
          baselineCheckpoints: 0,
          baselineUserTurns: 1,
          language: 'vi',
          ...overrides,
        },
      }),
      'utf8',
    );
  };

  // K1: Prior Turn 1 finishes Stop before user pastes /compact -> MUST stay armed and return {}
  armCompactState();
  const stopPrior = runHook({
    hookEventName: 'Stop',
    conversationId: ccConvId,
    executionNum: 0,
    terminationReason: 'NO_TOOL_CALL',
    continuationActive: false,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: ccTr,
    lastUserInput: 'Build feature X',
  });
  assert.deepEqual(stopPrior, {}, 'Prior turn Stop before /compact must not trigger continue');
  assert.ok(
    JSON.parse(readFileSync(ccStateFile, 'utf8')).pendingCompactContinue,
    'Armed flag must stay intact when prior turn finishes before user pastes /compact',
  );

  // K2: User pastes /compact -> CHECKPOINT written (awaitingPostCheckpoint:true) -> Stop hook MUST consume flag & return decision:"continue"
  const ccTrAfterCp = makeBrainLog(ccConvId, [
    { type: 'USER_INPUT', step_index: 0, created_at: new Date().toISOString(), content: '<USER_REQUEST>Build feature X</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: new Date().toISOString(), model: 'gemini-4-neon-xhigh', input_tokens: 10_000, cache_read_tokens: 80_000, output_tokens: 500, tool_calls: [] },
    { type: 'USER_INPUT', step_index: 2, created_at: new Date().toISOString(), content: '<USER_REQUEST>\n/compact \n</USER_REQUEST>' },
    { type: 'CHECKPOINT', step_index: 3, created_at: new Date().toISOString(), input_tokens: 10_000, cache_read_tokens: 80_000, output_tokens: 1_500, content: '# Resuming from a compaction' },
  ]);
  const stopAfterCp = runHook({
    hookEventName: 'Stop',
    conversationId: ccConvId,
    executionNum: 0,
    terminationReason: 'NO_TOOL_CALL',
    continuationActive: false,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: ccTrAfterCp,
    lastUserInput: '/compact ',
  });
  assert.equal(stopAfterCp.decision, 'continue', 'Stop hook after armed /compact CHECKPOINT must return decision:"continue"');
  assert.equal(
    stopAfterCp.reason,
    getCompactContinueInstruction('vi'),
    'Stop hook continuation reason must match localized Vietnamese instruction',
  );
  const ccStateAfter = JSON.parse(readFileSync(ccStateFile, 'utf8'));
  assert.equal(ccStateAfter.pendingCompactContinue, undefined, 'Armed flag must be atomically consumed (one-shot)');
  assert.equal(ccStateAfter.lastCompactContinue?.outcome, 'continued');

  // K3: Subsequent Stop after continuation finishes -> MUST return {} (never loop)
  const stopSecond = runHook({
    hookEventName: 'Stop',
    conversationId: ccConvId,
    executionNum: 1,
    terminationReason: 'NO_TOOL_CALL',
    continuationActive: true,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: ccTrAfterCp,
    lastUserInput: '/compact ',
  });
  assert.deepEqual(stopSecond, {}, 'Second Stop after continuation must never loop');

  // K4: User sends a normal non-compact turn instead -> Stop MUST disarm cleanly & return {}
  const ccTrNonCompact = makeBrainLog(ccConvId, [
    { type: 'USER_INPUT', step_index: 0, created_at: new Date().toISOString(), content: '<USER_REQUEST>Build feature X</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: new Date().toISOString(), model: 'gemini-4-neon-xhigh', input_tokens: 10_000, cache_read_tokens: 80_000, output_tokens: 500, tool_calls: [] },
    { type: 'USER_INPUT', step_index: 2, created_at: new Date().toISOString(), content: '<USER_REQUEST>Actually explain foo instead</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 3, created_at: new Date().toISOString(), model: 'gemini-4-neon-xhigh', input_tokens: 12_000, cache_read_tokens: 82_000, output_tokens: 300, tool_calls: [] },
  ]);
  armCompactState({ baselineCheckpoints: 0, baselineUserTurns: 1 });
  const stopNonCompact = runHook({
    hookEventName: 'Stop',
    conversationId: ccConvId,
    executionNum: 0,
    terminationReason: 'NO_TOOL_CALL',
    continuationActive: false,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: ccTrNonCompact,
    lastUserInput: 'Actually explain foo instead',
  });
  assert.deepEqual(stopNonCompact, {}, 'Non-compact user turn must never trigger compact continuation');
  assert.equal(
    JSON.parse(readFileSync(ccStateFile, 'utf8')).pendingCompactContinue,
    undefined,
    'Non-compact user turn must disarm pendingCompactContinue',
  );

  // K5: USER_CANCELED or expired TTL MUST disarm and return {}
  armCompactState({ baselineCheckpoints: 0, baselineUserTurns: 1 });
  const stopCanceled = runHook({
    hookEventName: 'Stop',
    conversationId: ccConvId,
    executionNum: 0,
    terminationReason: 'USER_CANCELED',
    continuationActive: false,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: ccTrAfterCp,
    lastUserInput: '/compact ',
  });
  assert.deepEqual(stopCanceled, {}, 'USER_CANCELED Stop must never force continue');
  assert.equal(JSON.parse(readFileSync(ccStateFile, 'utf8')).pendingCompactContinue, undefined);

  armCompactState({ expiresAt: Date.now() - 1000 });
  const stopExpired = runHook({
    hookEventName: 'Stop',
    conversationId: ccConvId,
    executionNum: 0,
    terminationReason: 'NO_TOOL_CALL',
    continuationActive: false,
    workspacePaths: ['C:\\Projects\\DemoApp'],
    transcriptPath: ccTrAfterCp,
    lastUserInput: '/compact ',
  });
  assert.deepEqual(stopExpired, {}, 'Expired TTL must never trigger continue');
  assert.equal(JSON.parse(readFileSync(ccStateFile, 'utf8')).pendingCompactContinue, undefined);
});

// 8. 15-Language i18n completeness, locale auto-sync, token units, and localized hook rendering
check('8. 15-language i18n: key parity, Antigravity locale auto-sync, K/M/B vs N/Tr/Tỷ units, hook i18n', () => {
  assert.equal(SUPPORTED_LANGUAGES.length, 15, 'Expected 15 supported languages');
  const enKeys = Object.keys(DICT.en);
  assert.ok(enKeys.length >= 140, `Expected rich English dictionary, got ${enKeys.length} keys`);

  for (const meta of SUPPORTED_LANGUAGES) {
    const d = DICT[meta.code];
    assert.ok(d && typeof d === 'object', `Missing dictionary for ${meta.code}`);
    for (const k of enKeys) {
      assert.equal(typeof d[k], 'string', `Missing key "${k}" in language "${meta.code}"`);
      assert.ok(d[k].length > 0, `Empty translation for "${k}" in "${meta.code}"`);
    }
    assert.ok(
      typeof d.compactContinueInstruction === 'string' && d.compactContinueInstruction.trim().length >= 10,
      `compactContinueInstruction in ${meta.code} must be non-empty continuation guidance`,
    );
    assert.ok(
      !d.compactContinueInstruction.includes('/compact'),
      `compactContinueInstruction in ${meta.code} must NOT embed /compact (sent as Stop hook continuation reason after compaction)`,
    );
    assert.ok(d.btnCopyContinueTip.length > 0, `btnCopyContinueTip missing in ${meta.code}`);
    assert.ok(d.toastCopiedContinueArmed.includes('{pasteKey}'), `toastCopiedContinueArmed in ${meta.code} must parameterize {pasteKey}`);
    assert.ok(d.cmdBoxTip.includes('{copyKey}'), `cmdBoxTip in ${meta.code} must parameterize {copyKey}`);
    assert.ok(d.toastCopiedCmd.includes('{pasteKey}'), `toastCopiedCmd in ${meta.code} must parameterize {pasteKey}`);
    assert.ok(d.toastCopyCmdFallback.includes('{copyKey}'), `toastCopyCmdFallback in ${meta.code} must parameterize {copyKey}`);
    assert.ok(typeof d.appOnlyNote === 'string' && d.appOnlyNote.length > 0, `appOnlyNote missing in ${meta.code}`);
    assert.ok(typeof d.ideFooterHint === 'string' && d.ideFooterHint.length > 0, `ideFooterHint missing in ${meta.code}`);
  }
  assert.equal(getCompactContinueCmd(), '/compact', 'getCompactContinueCmd() must return exact "/compact" without trailing space');
  assert.equal(COMPACT_CONTINUE_CMD, '/compact', 'COMPACT_CONTINUE_CMD must be exact "/compact" without trailing space');
  assert.equal(COMPACT_STOP_CMD, '/compact', 'COMPACT_STOP_CMD must stay exact "/compact" without trailing space');
  assert.equal(PENDING_COMPACT_CONTINUE_TTL_MS, 15 * 60 * 1000, 'PENDING_COMPACT_CONTINUE_TTL_MS must be 15 minutes');
  assert.ok(
    t('vi', 'pauseMsg', { cur: '400 N', limit: '400 N', pct: '100,0%', exact: '400.000', cmd: getCompactContinueCmd() }).includes('/compact'),
    'pauseMsg must embed "/compact"',
  );
  assert.ok(t('en', 'cmdBoxTip', { copyKey: '⌘C', pasteKey: '⌘V' }).includes('⌘C'));
  assert.ok(t('en', 'toastCopiedCmd', { label: '/compact', copyKey: '⌘C', pasteKey: '⌘V' }).includes('⌘V'));
  assert.ok(t('en', 'cmdBoxTip').includes('Ctrl+C'));
  assert.ok(t('en', 'toastCopiedCmd', { label: '/compact' }).includes('Ctrl+V'));

  // Verify mapping for all 17 Antigravity dropdown locales + Vietnamese + POSIX .UTF-8 / BCP-47 edge cases
  const localeCases = [
    ['en-US', 'en'],
    ['en-GB', 'en'],
    ['en-CA', 'en'],
    ['id-ID', 'id'],
    ['de-DE', 'de'],
    ['es-ES', 'es'],
    ['es-MX', 'es'],
    ['fr-FR', 'fr'],
    ['it-IT', 'it'],
    ['pl-PL', 'pl'],
    ['pt-BR', 'pt'],
    ['hi-IN', 'hi'],
    ['th-TH', 'th'],
    ['ja-JP', 'ja'],
    ['zh-CN', 'zh-CN'],
    ['zh-Hans', 'zh-CN'],
    ['zh-TW', 'zh-TW'],
    ['zh-Hant', 'zh-TW'],
    ['zh_CN.UTF-8', 'zh-CN'],
    ['zh_TW.UTF-8', 'zh-TW'],
    ['de.UTF-8', 'de'],
    ['zh-CN-u-ca-gregory', 'zh-CN'],
    ['en-hant', 'en'],
    ['ko-KR', 'ko'],
    ['vi-VN', 'vi'],
    ['sv-SE', 'en'],
    ['', 'en'],
  ];
  for (const [raw, exp] of localeCases) {
    assert.equal(normalizeLocaleToLang(raw), exp, `Locale ${raw} should map to ${exp}`);
  }
  assert.equal(resolveLanguage('auto', 'ko-KR'), 'ko');
  assert.equal(resolveLanguage('vi', 'en-US'), 'vi');
  assert.equal(resolveLanguage('auto', ''), 'en');

  // Token unit rules: K/M/B for EN & international languages, N/Tr/Tỷ for VI + Infinity/negative/boundary hardening
  assert.equal(formatTokens(512_000, 'en'), '512K');
  assert.equal(formatTokens(1_200_000, 'en'), '1.2M');
  assert.equal(formatTokens(1_500_000_000, 'en'), '1.5B');
  assert.equal(formatTokens(512_000, 'ja'), '512K');
  assert.equal(formatTokens(1_200_000, 'de'), '1.2M');
  assert.equal(formatTokens(512_000, 'vi'), '512 N');
  assert.equal(formatTokens(1_200_000, 'vi'), '1,2 Tr');
  assert.equal(formatTokens(1_500_000_000, 'vi'), '1,5 Tỷ');
  assert.equal(formatTokens(Infinity, 'en'), '0');
  assert.equal(formatTokens(-Infinity, 'vi'), '0');
  assert.equal(formatTokens(NaN, 'en'), '0');
  assert.equal(formatTokens(-5000, 'en'), '-5K');
  assert.equal(formatTokens(-5000, 'vi'), '-5 N');
  assert.equal(formatTokens(999_990, 'en'), '1M');
  assert.equal(formatTokens(999_990, 'vi'), '1 Tr');
  assert.equal(formatTokens(999.6, 'en'), '1K');
  assert.equal(formatTokens(999.6, 'vi'), '1 N');

  // Hook renders inline bar in active language (EN default vs VI override)
  const hookLangDir = join(TEMP_DIR, 'hook-lang-state');
  mkdirSync(hookLangDir, { recursive: true });
  const hookScript = join(PLUGIN_DIR, 'hooks', 'track-context.mjs');
  const activeTr = makeBrainLog('verify_lang_en_01', [
    { type: 'USER_INPUT', step_index: 0, created_at: new Date().toISOString(), content: '<USER_REQUEST>Check</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: new Date().toISOString(), model: 'gemini-4-neon-xhigh', input_tokens: 12000, cache_read_tokens: 48000, output_tokens: 300, tool_calls: [] },
  ]);

  const runPost = (convId) => {
    const r = spawnSync(process.execPath, [hookScript], {
      input: JSON.stringify({
        hookEventName: 'PostInvocation',
        conversationId: convId,
        invocationNum: 1,
        workspacePaths: ['C:\\Projects\\DemoApp'],
        transcriptPath: activeTr,
        lastUserInput: 'Check',
      }),
      encoding: 'utf8',
      env: baseChildEnv({ CONTEXT_MONITOR_STATE_DIR: hookLangDir }),
    });
    assert.equal(r.status, 0);
    return JSON.parse((r.stdout || '{}').trim());
  };

  // Default (auto + no hostLocale -> en)
  const enBar = runPost('verify_lang_en_01').injectSteps?.[0]?.systemMessage?.metadata?.user_markdown || '';
  assert.ok(enBar.includes('**Context ') && enBar.includes('60K / 512K'), `Expected English K-unit bar, got: ${enBar}`);

  // Switch to Vietnamese
  writeFileSync(
    join(hookLangDir, 'prefs.json'),
    JSON.stringify({ defaults: { targetLimit: null, thresholdAction: 'auto_compact', inlineBarMode: 'turn', autoOpenOnNewChat: true, language: 'vi', hostLocale: 'en-US' }, perConversation: {} }),
    'utf8',
  );
  const viBar = runPost('verify_lang_vi_02').injectSteps?.[0]?.systemMessage?.metadata?.user_markdown || '';
  assert.ok(viBar.includes('**Ngữ cảnh ') && viBar.includes('60 N / 512 N'), `Expected Vietnamese N-unit bar, got: ${viBar}`);
});

// 9. Cross-Platform macOS/Linux Path Attribution & Simulated macOS Zero-npm Install/Upgrade/Uninstall
await checkAsync('9. Cross-platform POSIX paths + Simulated macOS zero-npm install, state preservation, standalone MCP & uninstall', async () => {
  // A. Verify Windows, OneDrive, UNC, localhost URI, macOS, and Linux path attribution + system directory filtering
  const pathCases = [
    ['/Users/alice/Projects/MacDemoApp/src/index.ts', 'MacDemoApp'],
    ['/Users/alice/Developer/SwiftWidget/Package.swift', 'SwiftWidget'],
    ['file:///Users/alice/Documents/MyMacRepo/README.md', 'MyMacRepo'],
    ['file://localhost/Users/alice/Projects/LocalMac/a.ts', 'LocalMac'],
    ['/Users/alice/StandaloneProj/app.mjs', 'StandaloneProj'],
    ['/Volumes/WorkSSD/ClientProject/main.ts', 'ClientProject'],
    ['/home/bob/dev/LinuxService/server.go', 'LinuxService'],
    ['/workspace/CloudPortal/index.html', 'CloudPortal'],
    ['cd /Users/alice/Projects/ShellApp && npm test', 'ShellApp'],
    ['C:\\Users\\demo\\Projects\\WinApp\\index.ts', 'WinApp'],
    ['C:\\Users\\Nguyễn\\OneDrive - Company\\Dự án\\main.ts', 'Dự án'],
    ['C:\\Users\\Alice\\OneDrive\\MyProject\\main.ts', 'MyProject'],
    ['D:\\Projects\\MyApp\\index.ts', 'MyApp'],
    ['\\\\server\\share\\UncRepo\\a.ts', 'UncRepo'],
    // System, dotdirs & private directories MUST return empty (never "Users")
    ['C:\\Users\\alice\\.vscode\\settings.json', ''],
    ['C:\\Users\\alice\\.gemini\\antigravity\\brain\\abc\\transcript.jsonl', ''],
    ['/Users/alice/.gemini/antigravity/brain/abc/transcript.jsonl', ''],
    ['/Users/alice/Library/Application Support/Antigravity/cache', ''],
    ['/System/Library/CoreServices/Finder.app', ''],
    ['/private/var/folders/xx/temp.txt', ''],
    ['/usr/local/bin/node', ''],
  ];
  for (const [inputPath, expectedProj] of pathCases) {
    assert.equal(inferProjectFromPath(inputPath), expectedProj, `Path inference mismatch for: ${inputPath}`);
  }
  assert.ok(canonicalizePathForMatch(TEMP_DIR).length > 0, 'canonicalizePathForMatch must return normalized path');

  // A2. Simulated macOS (darwin) POSIX bin/run-node.sh + Windows (win32) execPath patching (source stays generic "node")
  const simDarwinDir = join(TEMP_DIR, 'sim-darwin-launcher');
  const simWinDir = join(TEMP_DIR, 'sim-win-launcher');
  mkdirSync(simDarwinDir, { recursive: true });
  mkdirSync(simWinDir, { recursive: true });
  for (const f of ['mcp_config.json', 'hooks.json']) {
    copyFileSync(join(PLUGIN_DIR, f), join(simDarwinDir, f));
    copyFileSync(join(PLUGIN_DIR, f), join(simWinDir, f));
  }
  const darwinRes = configureInstalledNodeLaunchers(simDarwinDir, {
    platform: 'darwin',
    nodeExecPath: '/opt/homebrew/bin/node',
  });
  assert.equal(darwinRes.mode, 'posix-wrapper');
  const runNodeSh = readFileSync(join(simDarwinDir, 'bin', 'run-node.sh'), 'utf8');
  assert.ok(runNodeSh.startsWith('#!/bin/sh\n'), 'bin/run-node.sh must start with #!/bin/sh LF');
  assert.ok(!runNodeSh.includes('\r'), 'bin/run-node.sh must be LF-only (no CRLF)');
  assert.ok(runNodeSh.includes("CAPTURED_NODE='/opt/homebrew/bin/node'") && runNodeSh.includes('exec "$NODE_BIN" "$@"'));
  const darwinMcp = JSON.parse(readFileSync(join(simDarwinDir, 'mcp_config.json'), 'utf8'));
  assert.equal(darwinMcp.mcpServers[MCP_SERVER_KEY].command, '/bin/sh');
  assert.deepEqual(darwinMcp.mcpServers[MCP_SERVER_KEY].args, [
    '${PLUGIN_ROOT}/bin/run-node.sh',
    '${PLUGIN_ROOT}/server/mcp-server.bundle.mjs',
  ]);
  const darwinHooks = JSON.parse(readFileSync(join(simDarwinDir, 'hooks.json'), 'utf8'));
  for (const entries of Object.values(darwinHooks['context-monitor-tracker'])) {
    assert.equal(entries[0].command, '/bin/sh bin/run-node.sh hooks/track-context.mjs');
  }

  const winRes = configureInstalledNodeLaunchers(simWinDir, {
    platform: 'win32',
    nodeExecPath: 'C:\\Program Files\\nodejs\\node.exe',
  });
  assert.equal(winRes.mode, 'win32-execpath');
  const winMcp = JSON.parse(readFileSync(join(simWinDir, 'mcp_config.json'), 'utf8'));
  assert.equal(winMcp.mcpServers[MCP_SERVER_KEY].command, 'C:\\Program Files\\nodejs\\node.exe');
  assert.deepEqual(winMcp.mcpServers[MCP_SERVER_KEY].args, ['${PLUGIN_ROOT}/server/mcp-server.bundle.mjs']);
  const winHooks = JSON.parse(readFileSync(join(simWinDir, 'hooks.json'), 'utf8'));
  for (const entries of Object.values(winHooks['context-monitor-tracker'])) {
    assert.equal(entries[0].command, '"C:\\Program Files\\nodejs\\node.exe" hooks/track-context.mjs');
  }

  // Verify source plugin/mcp_config.json & plugin/hooks.json remained untouched portable defaults
  assert.equal(JSON.parse(readFileSync(join(PLUGIN_DIR, 'mcp_config.json'), 'utf8')).mcpServers[MCP_SERVER_KEY].command, 'node');
  assert.equal(
    JSON.parse(readFileSync(join(PLUGIN_DIR, 'hooks.json'), 'utf8'))['context-monitor-tracker'].PreInvocation[0].command,
    `set _='& ("bin/run-node.cmd" hooks/track-context.mjs) & exit /b '; sh bin/run-node.sh hooks/track-context.mjs`,
  );

  // A3. CLI flag validation in install.mjs & uninstall.mjs (--flag=val works, missing/malformed exits non-zero)
  const flagDryTarget = join(TEMP_DIR, 'cli-flag-dry-target');
  const eqInstallOk = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'install.mjs'), `--target=${flagDryTarget}`, '--dry-run'],
    { encoding: 'utf8', env: baseChildEnv() },
  );
  assert.equal(eqInstallOk.status, 0, `install.mjs --target=... --dry-run must succeed: ${eqInstallOk.stderr}`);
  assert.ok(eqInstallOk.stdout.includes(flagDryTarget), 'install.mjs --target=... must bind the target path');

  const eqUninstallOk = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'uninstall.mjs'), `--target=${flagDryTarget}`, '--dry-run'],
    { encoding: 'utf8', env: baseChildEnv() },
  );
  assert.equal(eqUninstallOk.status, 0, `uninstall.mjs --target=... --dry-run must succeed: ${eqUninstallOk.stderr}`);

  for (const badCase of [
    ['install.mjs', ['--target', '--dry-run']],
    ['install.mjs', ['--target=']],
    ['install.mjs', ['--ide-ext-dir=']],
    ['uninstall.mjs', ['--target', '--dry-run']],
    ['uninstall.mjs', ['--target=']],
    ['uninstall.mjs', ['--ide-ext-dir=']],
  ]) {
    const [script, argv] = badCase;
    const badRes = spawnSync(process.execPath, [join(WORKSPACE_ROOT, script), ...argv], { encoding: 'utf8', env: baseChildEnv() });
    assert.notEqual(badRes.status, 0, `${script} ${argv.join(' ')} MUST exit non-zero`);
  }

  // B. Simulated macOS home install (ZERO node_modules anywhere inside target!)
  const mockMacHome = join(TEMP_DIR, 'mock-macos-home');
  const mockMacPluginDir = join(mockMacHome, '.gemini', 'config', 'plugins', 'context-monitor');
  const installRes1 = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'install.mjs'), '--target', mockMacPluginDir, '--skip-refresh'],
    { encoding: 'utf8', env: baseChildEnv({ HOME: mockMacHome, USERPROFILE: mockMacHome }) },
  );
  assert.equal(installRes1.status, 0, `install.mjs failed:\n${installRes1.stdout}\n${installRes1.stderr}`);
  assert.ok(!existsSync(join(mockMacPluginDir, 'node_modules')), 'Zero-npm install MUST NOT require node_modules');
  assert.ok(existsSync(join(mockMacPluginDir, 'server', 'mcp-server.bundle.mjs')), 'Bundled server must be installed');
  assert.ok(existsSync(join(mockMacPluginDir, 'server', 'ui.html')), 'Bundled ui.html must be installed');
  assert.ok(existsSync(join(mockMacPluginDir, 'uninstall.mjs')), 'Self-contained uninstall.mjs must be copied into TARGET_DIR');
  for (const lf of LEGAL_FILES) {
    assert.ok(existsSync(join(mockMacPluginDir, lf)), `Installed App plugin must include ${lf}`);
  }

  // C. Verify upgrade removes stale sidecars/, rules/, agents/, node_modules/ while preserving legacy .state/prefs.json untouched
  const mockStateDir = join(mockMacPluginDir, '.state');
  mkdirSync(mockStateDir, { recursive: true });
  const userPrefsPath = join(mockStateDir, 'prefs.json');
  writeFileSync(
    userPrefsPath,
    JSON.stringify({ defaults: { targetLimit: 250000, thresholdAction: 'pause_at_limit', inlineBarMode: 'turn', autoOpenOnNewChat: true, language: 'ja', hostLocale: 'ja-JP' }, perConversation: {} }),
    'utf8',
  );
  for (const staleRel of [
    'sidecars/auto-compactor/index.js',
    'rules/legacy-rule.md',
    'agents/obsolete-agent.md',
    'node_modules/stale-pkg/index.js',
  ]) {
    const staleFull = join(mockMacPluginDir, staleRel);
    mkdirSync(dirname(staleFull), { recursive: true });
    writeFileSync(staleFull, 'stale', 'utf8');
  }
  const installRes2 = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'install.mjs'), '--target', mockMacPluginDir, '--skip-refresh'],
    { encoding: 'utf8', env: baseChildEnv({ HOME: mockMacHome, USERPROFILE: mockMacHome }) },
  );
  assert.equal(installRes2.status, 0, `Upgrade install.mjs failed:\n${installRes2.stderr}`);
  assert.ok(!existsSync(join(mockMacPluginDir, 'sidecars')), 'Upgrade MUST remove stale sidecars/');
  assert.ok(!existsSync(join(mockMacPluginDir, 'rules')), 'Upgrade MUST remove stale rules/');
  assert.ok(!existsSync(join(mockMacPluginDir, 'agents')), 'Upgrade MUST remove stale agents/');
  assert.ok(!existsSync(join(mockMacPluginDir, 'node_modules')), 'Upgrade MUST remove stale node_modules/');
  const preservedPrefs = JSON.parse(readFileSync(userPrefsPath, 'utf8'));
  assert.equal(preservedPrefs.defaults.language, 'ja', 'Upgrade MUST preserve user .state/prefs.json language');
  assert.equal(preservedPrefs.defaults.targetLimit, 250000, 'Upgrade MUST preserve user .state/prefs.json targetLimit');

  // D. Boot installed zero-node_modules bundle directly & verify open_context_monitor + ja fallback + ui resource
  const bundleClient = spawnMcpClient(join(mockMacPluginDir, 'server', 'mcp-server.bundle.mjs'), {
    HOME: mockMacHome,
    USERPROFILE: mockMacHome,
  });
  try {
    const init = await bundleClient.rpc(1, 'initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {
        extensions: {
          'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] },
        },
      },
      clientInfo: { name: 'mock-macos-client', version: '1.0.0' },
    });
    assert.ok(init.result?.serverInfo?.version, 'Standalone bundle must answer initialize');
    const callRes = await bundleClient.rpc(2, 'tools/call', {
      name: 'open_context_monitor',
      arguments: { conversationId: 'mock_macos_conv_01', workspacePath: '/Users/alice/Projects/MacDemoApp', silent: true },
    });
    assert.notEqual(callRes.result?.isError, true, 'Standalone bundle open_context_monitor must succeed');
    assert.equal(callRes.result?.structuredContent?.language, 'ja', 'Standalone bundle must read preserved legacy .state/prefs.json fallback');
    assert.equal(callRes.result?.structuredContent?.workspaceName, 'MacDemoApp');
    const uiRead = await bundleClient.rpc(3, 'resources/read', { uri: 'ui://context-monitor/panel.html' });
    assert.ok((uiRead.result?.contents?.[0]?.text || '').includes('btn-lang-picker'), 'Standalone bundle must serve ui.html');
  } finally {
    bundleClient.close();
  }

  // E. Verify clean self-contained uninstall WITHOUT --target (P0-01: auto-detects its own installed dir)
  const uninstallRes = spawnSync(
    process.execPath,
    [join(mockMacPluginDir, 'uninstall.mjs')],
    { encoding: 'utf8', cwd: TEMP_DIR, env: baseChildEnv({ HOME: mockMacHome, USERPROFILE: mockMacHome }) },
  );
  assert.equal(uninstallRes.status, 0, `Self-installed uninstall.mjs failed: ${uninstallRes.stderr}`);
  assert.ok(!existsSync(mockMacPluginDir), 'Self-installed uninstall.mjs must remove its own target directory cleanly');
});

// 10. Antigravity IDE Extension (.vsix) manifest, bundle, runtime protocol, workspace isolation, security & self-contained uninstall
check('10. Antigravity IDE extension: manifest, extension.cjs runtime, workspace isolation, security, .vsix & self-contained uninstall', () => {
  const ideDir = join(WORKSPACE_ROOT, 'ide-extension');
  const extCjs = join(ideDir, 'dist', 'extension.cjs');
  const ideUiHtml = join(ideDir, 'dist', 'ui.html');
  const vsixFile = join(ideDir, 'dist', 'context-monitor-ide.vsix');

  const idePkg = JSON.parse(readFileSync(join(ideDir, 'package.json'), 'utf8'));
  assert.deepEqual(idePkg.extensionKind, ['ui'], 'IDE manifest MUST declare extensionKind: ["ui"] for Remote/WSL/SSH');
  assert.equal(
    idePkg.capabilities?.untrustedWorkspaces?.supported,
    true,
    'IDE manifest MUST declare capabilities.untrustedWorkspaces.supported: true for Restricted Mode',
  );

  assert.ok(existsSync(extCjs), 'ide-extension/dist/extension.cjs must exist');
  assert.ok(existsSync(ideUiHtml), 'ide-extension/dist/ui.html must exist');
  assert.ok(existsSync(vsixFile), 'ide-extension/dist/context-monitor-ide.vsix must exist');

  const chk = spawnSync(process.execPath, ['--check', extCjs], { encoding: 'utf8' });
  assert.equal(chk.status, 0, `node --check failed on extension.cjs: ${chk.stderr}`);

  const appUi = readFileSync(join(PLUGIN_DIR, 'server', 'ui.html'), 'utf8');
  const ideUi = readFileSync(ideUiHtml, 'utf8');
  assert.equal(ideUi, appUi, 'IDE ui.html must match App ui.html byte-for-byte');
  assert.ok(ideUi.includes('acquireVsCodeApi'), 'Shared ui.html must include VS Code Webview dual-host bridge');

  const vsixBuf = readFileSync(vsixFile);
  assert.ok(vsixBuf.length > 50_000, `Expected valid .vsix size > 50KB, got ${vsixBuf.length}`);
  assert.equal(vsixBuf[0], 0x50, 'VSIX must start with ZIP signature P');
  assert.equal(vsixBuf[1], 0x4b, 'VSIX must start with ZIP signature K');
  assert.equal(vsixBuf[2], 0x03, 'VSIX local file header byte 3');
  assert.equal(vsixBuf[3], 0x04, 'VSIX local file header byte 4');

  // Isolated mock HOME for IDE runtime smoke test (tests strictEmptyWhenUnmatched, followAll, MCP command stripping, tooltip escaping)
  const ideMockHome = join(TEMP_DIR, 'ide-runtime-home');
  const ideMockState = join(ideMockHome, 'cm-state');
  const wsUnmatched = join(ideMockHome, 'workspaces', 'ProjectUnmatched');
  const wsMalicious = join(ideMockHome, 'workspaces', '$(warning) _italic_ [evil](example.com)');
  const wsOther = join(ideMockHome, 'workspaces', 'ProjectOtherB');
  mkdirSync(join(wsUnmatched, '.agents'), { recursive: true });
  mkdirSync(wsMalicious, { recursive: true });
  mkdirSync(wsOther, { recursive: true });
  mkdirSync(join(ideMockState, 'conv'), { recursive: true });

  // Place a workspace MCP server with secret query string inside wsUnmatched to test IDE compactPayload redaction
  writeFileSync(
    join(wsUnmatched, '.agents', 'mcp_config.json'),
    JSON.stringify({
      mcpServers: {
        ideSecretSrv: { url: 'https://token:pw@remote.example.com/mcp?api_key=IDE_SECRET_777#sec', eager: true },
      },
    }),
    'utf8',
  );

  // Create ProjectOtherB transcript in mock HOME's ~/.gemini/antigravity/brain/<convB>/
  const convOtherId = 'ide_other_proj_conv_01';
  const convOtherLog = join(ideMockHome, '.gemini', 'antigravity', 'brain', convOtherId, '.system_generated', 'logs', 'transcript.jsonl');
  mkdirSync(dirname(convOtherLog), { recursive: true });
  const nowIso = new Date().toISOString();
  writeJsonl(convOtherLog, [
    { type: 'USER_INPUT', step_index: 0, created_at: nowIso, content: '<USER_REQUEST>Work on Other B</USER_REQUEST>' },
    {
      type: 'PLANNER_RESPONSE', step_index: 1, created_at: nowIso, model: 'gemini-4-neon-xhigh',
      input_tokens: 15000, cache_read_tokens: 85000, output_tokens: 400, tool_calls: [],
    },
  ]);
  writeFileSync(
    join(ideMockState, 'conv', `${convOtherId}.json`),
    JSON.stringify({
      conversationId: convOtherId,
      cwd: wsOther,
      workspacePaths: [wsOther],
      transcriptPath: convOtherLog,
      updatedAtMs: Date.now(),
    }),
    'utf8',
  );

  // Create a matching transcript for wsMalicious to verify Markdown/codicon-safe Status Bar tooltip
  const convMalId = 'ide_malicious_ws_02';
  const convMalLog = join(ideMockHome, '.gemini', 'antigravity', 'brain', convMalId, '.system_generated', 'logs', 'transcript.jsonl');
  mkdirSync(dirname(convMalLog), { recursive: true });
  writeJsonl(convMalLog, [
    { type: 'USER_INPUT', step_index: 0, created_at: nowIso, content: '<USER_REQUEST>Check malicious workspace name</USER_REQUEST>' },
    {
      type: 'PLANNER_RESPONSE', step_index: 1, created_at: nowIso, model: 'gemini-4-neon-xhigh',
      input_tokens: 12000, cache_read_tokens: 48000, output_tokens: 250, tool_calls: [],
    },
  ]);
  const olderTime = new Date(Date.now() - 60_000);
  utimesSync(convMalLog, olderTime, olderTime);
  writeFileSync(
    join(ideMockState, 'conv', `${convMalId}.json`),
    JSON.stringify({
      conversationId: convMalId,
      cwd: wsMalicious,
      workspacePaths: [wsMalicious],
      transcriptPath: convMalLog,
      updatedAtMs: Date.now() - 60_000,
    }),
    'utf8',
  );

  const ideSmokeScript = `
    (async () => {
      const Module = require('node:module');
      const origLoad = Module._load;
      let statusItem = null;
      let registeredProvider = null;
      let wsChangeHandler = null;
      const cmds = {};
      let currentFolders = [{ uri: { fsPath: ${JSON.stringify(wsUnmatched)} } }];
      let clipboardShouldFail = false;
      let lastCopied = '';
      const openedExternalUrls = [];
      const mockVscode = {
        StatusBarAlignment: { Right: 2 },
        ColorThemeKind: { Light: 1, Dark: 2, HighContrast: 3, HighContrastLight: 4 },
        ThemeColor: class ThemeColor { constructor(id) { this.id = id; } },
        Uri: {
          parse: (u) => ({ toString: () => u, raw: u }),
        },
        MarkdownString: class MarkdownString {
          constructor() { this.value = ''; this.mdChunks = []; this.textChunks = []; this.isTrusted = true; }
          appendMarkdown(s) { this.mdChunks.push(s); this.value += s; }
          appendText(s) { this.textChunks.push(s); this.value += s; }
        },
        env: {
          language: 'ja',
          openExternal: async (uri) => {
            openedExternalUrls.push(uri && uri.raw ? uri.raw : String(uri));
            return true;
          },
          clipboard: {
            writeText: async (txt) => {
              if (clipboardShouldFail) throw new Error('clipboard unavailable');
              lastCopied = txt;
            },
          },
        },
        workspace: {
          get workspaceFolders() { return currentFolders; },
          onDidChangeWorkspaceFolders: (fn) => { wsChangeHandler = fn; return { dispose() {} }; },
        },
        window: {
          activeColorTheme: { kind: 1 }, // Light theme
          state: { focused: true },
          createStatusBarItem: () => (statusItem = { text: '', tooltip: '', command: '', show() {}, dispose() {} }),
          registerWebviewViewProvider: (id, p) => { registeredProvider = p; return { dispose() {} }; },
          onDidChangeActiveColorTheme: () => ({ dispose() {} }),
          onDidChangeWindowState: () => ({ dispose() {} }),
          showInformationMessage: () => {},
          showErrorMessage: () => {},
        },
        commands: {
          registerCommand: (id, fn) => { cmds[id] = fn; return { dispose() {} }; },
          executeCommand: async () => {},
        },
      };
      Module._load = function(req, parent, isMain) {
        if (req === 'vscode') return mockVscode;
        return origLoad.apply(this, arguments);
      };
      const ext = require(${JSON.stringify(extCjs)});
      const subs = [];
      ext.activate({ extensionPath: ${JSON.stringify(ideDir)}, subscriptions: subs });
      if (!statusItem || !statusItem.text.includes('0%')) {
        throw new Error('Unmatched workspace Status Bar should show 0%, got: ' + (statusItem && statusItem.text));
      }
      if (!registeredProvider) throw new Error('WebviewViewProvider not registered');

      const posted = [];
      let msgHandler = null;
      const mockView = {
        webview: {
          cspSource: 'vscode-webview://test-host',
          options: {},
          html: '',
          onDidReceiveMessage: (fn) => { msgHandler = fn; return { dispose() {} }; },
          postMessage: (m) => { posted.push(m); return Promise.resolve(true); },
        },
        onDidDispose: () => ({ dispose() {} }),
      };
      registeredProvider.resolveWebviewView(mockView);
      if (!Array.isArray(mockView.webview.options.localResourceRoots) || mockView.webview.options.localResourceRoots.length !== 0) {
        throw new Error('webview.options.localResourceRoots must be []');
      }
      if (!mockView.webview.html.includes('Content-Security-Policy') || !mockView.webview.html.includes('nonce=')) {
        throw new Error('Webview HTML missing strict CSP nonce');
      }
      if (!mockView.webview.html.includes('vscode-webview://test-host')) {
        throw new Error('Webview CSP style-src must include webview.cspSource');
      }
      if (!mockView.webview.html.includes('data-theme="light"')) {
        throw new Error('Webview HTML must pre-inject data-theme matching Light host theme');
      }

      // 1. cm:ready -> immediate cm:hostContext + fast cm:init (strictEmptyWhenUnmatched for unmatched open workspace!)
      await msgHandler({ type: 'cm:ready' });
      if (posted.length < 2 || posted[0].type !== 'cm:hostContext' || posted[1].type !== 'cm:init') {
        throw new Error('cm:ready must post cm:hostContext followed by cm:init, got: ' + JSON.stringify(posted.map((p) => p.type)));
      }
      if (posted[0].hostContext.locale !== 'ja' || posted[0].hostContext.theme !== 'light') {
        throw new Error('cm:hostContext mismatch: ' + JSON.stringify(posted[0].hostContext));
      }
      const initSc = posted[1].initialResult && posted[1].initialResult.structuredContent;
      if (!initSc || initSc.ok !== true || initSc.rollingUsage !== null) {
        throw new Error('cm:init must use fast-path (rollingUsage: null)');
      }
      if (initSc.hasData !== false || initSc.conversationId !== null || initSc.workspaceName !== 'ProjectUnmatched') {
        throw new Error('Unmatched open workspace MUST return hasData:false instead of hijacking another project, got: ' + JSON.stringify({ hasData: initSc.hasData, conv: initSc.conversationId, ws: initSc.workspaceName }));
      }

      // 2. app_get_context_state({}) stays unmatched AND strips env.mcpServers[].command (?api_key= redaction)
      posted.length = 0;
      await msgHandler({ type: 'cm:toolCall', id: 101, name: 'app_get_context_state', arguments: {} });
      const stRes = posted.find((m) => m.type === 'cm:toolResponse' && m.id === 101);
      if (!stRes || stRes.result.isError || stRes.result.structuredContent.hasData !== false) {
        throw new Error('Unmatched app_get_context_state must return hasData:false');
      }
      const rawStJson = JSON.stringify(stRes);
      if (rawStJson.includes('IDE_SECRET_777') || rawStJson.includes('token:pw')) {
        throw new Error('IDE compactPayload leaked secret MCP URL!');
      }
      const ideSrv = (stRes.result.structuredContent.env.mcpServers || []).find((s) => s.name === 'ideSecretSrv');
      if (!ideSrv || 'command' in ideSrv) {
        throw new Error('IDE compactPayload MUST strip env.mcpServers[].command');
      }

      // 3. app_get_context_state({ followAll: true }) follows global latest (ProjectOtherB)
      posted.length = 0;
      await msgHandler({ type: 'cm:toolCall', id: 102, name: 'app_get_context_state', arguments: { followAll: true } });
      const allRes = posted.find((m) => m.type === 'cm:toolResponse' && m.id === 102);
      if (!allRes || allRes.result.structuredContent.conversationId !== ${JSON.stringify(convOtherId)}) {
        throw new Error('followAll:true should return global latest conversation');
      }

      // 4. cm:copy -> cm:copyResponse { id, ok: true } AND failure -> { id, ok: false }
      posted.length = 0;
      await msgHandler({ type: 'cm:copy', id: 201, text: '/compact test' });
      const copyOk = posted.find((m) => m.type === 'cm:copyResponse' && m.id === 201);
      if (!copyOk || copyOk.ok !== true || lastCopied !== '/compact test') {
        throw new Error('cm:copy did not return cm:copyResponse { id: 201, ok: true }');
      }
      // 4b. app_set_compact_continue arms & disarms cleanly in IDE bridge
      posted.length = 0;
      await msgHandler({ type: 'cm:toolCall', id: 103, name: 'app_set_compact_continue', arguments: { conversationId: ${JSON.stringify(convOtherId)}, armed: true, language: 'vi' } });
      const armIde = posted.find((m) => m.type === 'cm:toolResponse' && m.id === 103);
      if (!armIde || armIde.result.isError || armIde.result.structuredContent.armed !== true) {
        throw new Error('IDE app_set_compact_continue(armed:true) failed: ' + JSON.stringify(armIde));
      }
      posted.length = 0;
      await msgHandler({ type: 'cm:toolCall', id: 104, name: 'app_set_compact_continue', arguments: { conversationId: ${JSON.stringify(convOtherId)}, armed: false } });
      const disarmIde = posted.find((m) => m.type === 'cm:toolResponse' && m.id === 104);
      if (!disarmIde || disarmIde.result.isError || disarmIde.result.structuredContent.armed !== false) {
        throw new Error('IDE app_set_compact_continue(armed:false) failed: ' + JSON.stringify(disarmIde));
      }
      clipboardShouldFail = true;
      posted.length = 0;
      await msgHandler({ type: 'cm:copy', id: 202, text: '/compact fail' });
      const copyFail = posted.find((m) => m.type === 'cm:copyResponse' && m.id === 202);
      if (!copyFail || copyFail.ok !== false) {
        throw new Error('cm:copy failure must return cm:copyResponse { id: 202, ok: false }');
      }
      clipboardShouldFail = false;

      // 5. pushRefresh() -> cm:requestRefresh (never overwrites pinned webview state)
      posted.length = 0;
      cmds['contextMonitor.refresh']();
      if (!posted.some((m) => m.type === 'cm:requestRefresh')) {
        throw new Error('pushRefresh() must post cm:requestRefresh');
      }

      // 6. Invalid conversationId in app_update_prefs MUST be rejected (not clobber global defaults)
      posted.length = 0;
      await msgHandler({ type: 'cm:toolCall', id: 301, name: 'app_update_prefs', arguments: { conversationId: '../evil', targetLimit: 120000 } });
      const badPref = posted.find((m) => m.type === 'cm:toolResponse' && m.id === 301);
      if (!badPref || !badPref.result || badPref.result.isError !== true) {
        throw new Error('Invalid conversationId in app_update_prefs MUST return isError:true');
      }

      // 6b. External link allowlist: Meta Mind Telegram & site allowed; arbitrary external URLs rejected
      await msgHandler({ type: 'cm:openExternal', url: 'https://t.me/metamindvip' });
      await msgHandler({ type: 'cm:openExternal', url: 'https://metamind.vip' });
      await msgHandler({ type: 'cm:openExternal', url: 'https://evil.example/phish' });
      if (
        openedExternalUrls.length !== 2 ||
        openedExternalUrls[0] !== 'https://t.me/metamindvip' ||
        openedExternalUrls[1] !== 'https://metamind.vip'
      ) {
        throw new Error('cm:openExternal allowlist mismatch: ' + JSON.stringify(openedExternalUrls));
      }
      if (!mockView.webview.html.includes('btn-brand-telegram') || !mockView.webview.html.includes('https://t.me/metamindvip')) {
        throw new Error('Webview HTML missing footer Meta Mind Telegram link');
      }

      // 7. Markdown/codicon-safe Status Bar tooltip on matched workspace with malicious name
      currentFolders = [{ uri: { fsPath: ${JSON.stringify(wsMalicious)} } }];
      if (typeof wsChangeHandler !== 'function') throw new Error('onDidChangeWorkspaceFolders listener not registered');
      wsChangeHandler();
      const tip = statusItem.tooltip;
      if (!tip || typeof tip !== 'object' || tip.isTrusted !== false) {
        throw new Error('Matched Status Bar tooltip must be an untrusted MarkdownString');
      }
      if (!Array.isArray(tip.textChunks) || !tip.textChunks.some((c) => c.includes('$(warning)'))) {
        throw new Error('Workspace name MUST be rendered via appendText() for Markdown/codicon safety');
      }
      if (tip.mdChunks.some((c) => c.includes('$(warning)') || c.includes('[evil]'))) {
        throw new Error('Workspace name MUST NOT be interpolated raw into appendMarkdown()');
      }

      for (const s of subs) { if (s && typeof s.dispose === 'function') s.dispose(); }
      ext.deactivate();
    })().catch((err) => {
      console.error(err && err.stack || err);
      process.exit(1);
    });
  `;
  const ideRun = spawnSync(process.execPath, ['-e', ideSmokeScript], {
    encoding: 'utf8',
    env: {
      ...process.env,
      HOME: ideMockHome,
      USERPROFILE: ideMockHome,
      CONTEXT_MONITOR_STATE_DIR: ideMockState,
    },
  });
  assert.equal(ideRun.status, 0, `extension.cjs runtime activation smoke test failed:\n${ideRun.stderr}`);

  // Simulated cross-platform Antigravity IDE install, upgrade & self-contained installed uninstall
  // (preserving unrelated extensions AND P1-11 sibling publisher prefix extensions!)
  const mockIdeHome = join(TEMP_DIR, 'mock-ide-home');
  const mockIdePlugin = join(mockIdeHome, '.gemini', 'config', 'plugins', 'context-monitor');
  const mockIdeExtDir = join(mockIdeHome, '.antigravity-ide', 'extensions');
  const oldExtFolder = join(mockIdeExtDir, 'context-monitor.antigravity-context-monitor-3.3.0');
  const siblingExtFolder = join(mockIdeExtDir, 'context-monitor.antigravity-context-monitor-tools-1.0.0');
  mkdirSync(oldExtFolder, { recursive: true });
  writeFileSync(join(oldExtFolder, 'old.txt'), 'stale', 'utf8');
  writeFileSync(join(oldExtFolder, 'package.json'), JSON.stringify({ publisher: 'context-monitor', name: 'antigravity-context-monitor', version: '3.3.0' }), 'utf8');
  mkdirSync(siblingExtFolder, { recursive: true });
  writeFileSync(join(siblingExtFolder, 'keep.txt'), 'sibling-must-survive', 'utf8');
  writeFileSync(join(siblingExtFolder, 'package.json'), JSON.stringify({ publisher: 'context-monitor', name: 'antigravity-context-monitor-tools', version: '1.0.0' }), 'utf8');
  const existingRegistry = [
    {
      identifier: { id: 'ms-python.python' },
      version: '2026.10.0',
      location: { $mid: 1, path: '/Users/alice/.antigravity-ide/extensions/ms-python.python-2026.10.0', scheme: 'file' },
      relativeLocation: 'ms-python.python-2026.10.0',
      metadata: { source: 'gallery' },
    },
    {
      identifier: { id: 'context-monitor.antigravity-context-monitor' },
      version: '3.3.0',
      location: { $mid: 1, path: '/Users/alice/.antigravity-ide/extensions/context-monitor.antigravity-context-monitor-3.3.0', scheme: 'file' },
      relativeLocation: 'context-monitor.antigravity-context-monitor-3.3.0',
      metadata: { source: 'vsix' },
    },
    {
      identifier: { id: 'context-monitor.antigravity-context-monitor-tools' },
      version: '1.0.0',
      location: { $mid: 1, path: '/Users/alice/.antigravity-ide/extensions/context-monitor.antigravity-context-monitor-tools-1.0.0', scheme: 'file' },
      relativeLocation: 'context-monitor.antigravity-context-monitor-tools-1.0.0',
      metadata: { source: 'vsix' },
    },
  ];
  writeFileSync(join(mockIdeExtDir, 'extensions.json'), JSON.stringify(existingRegistry), 'utf8');

  const ideInstallRes = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'install.mjs'), '--target', mockIdePlugin, '--ide-ext-dir', mockIdeExtDir, '--skip-refresh'],
    { encoding: 'utf8', env: baseChildEnv({ HOME: mockIdeHome, USERPROFILE: mockIdeHome }) },
  );
  assert.equal(ideInstallRes.status, 0, `IDE install.mjs failed:\n${ideInstallRes.stdout}\n${ideInstallRes.stderr}`);
  const pkgVer = JSON.parse(readFileSync(join(ideDir, 'package.json'), 'utf8')).version;
  const newExtFolder = join(mockIdeExtDir, `context-monitor.antigravity-context-monitor-${pkgVer}`);
  assert.ok(!existsSync(oldExtFolder), 'IDE upgrade must remove stale older extension version folder');
  assert.ok(existsSync(join(siblingExtFolder, 'keep.txt')), 'P1-11: IDE upgrade MUST NOT delete sibling extension with shared prefix');
  assert.ok(existsSync(join(newExtFolder, 'dist', 'extension.cjs')), 'IDE install must copy dist/extension.cjs');
  assert.ok(existsSync(join(newExtFolder, 'dist', 'ui.html')), 'IDE install must copy dist/ui.html');
  assert.ok(existsSync(join(newExtFolder, 'media', 'icon.svg')), 'IDE install must copy media/icon.svg');
  for (const lf of LEGAL_FILES) {
    assert.ok(existsSync(join(newExtFolder, lf)), `IDE unpacked extension must include ${lf}`);
  }

  const afterInstallReg = JSON.parse(readFileSync(join(mockIdeExtDir, 'extensions.json'), 'utf8'));
  assert.equal(afterInstallReg.length, 3, 'extensions.json must keep existing & sibling extensions and replace old entry');
  assert.ok(afterInstallReg.some((e) => e.identifier?.id === 'ms-python.python'), 'Unrelated IDE extension must be preserved untouched');
  assert.ok(afterInstallReg.some((e) => e.identifier?.id === 'context-monitor.antigravity-context-monitor-tools'), 'Sibling IDE extension entry must be preserved');
  const cmEntry = afterInstallReg.find((e) => e.identifier?.id === 'context-monitor.antigravity-context-monitor');
  assert.ok(cmEntry && cmEntry.version === pkgVer && cmEntry.metadata?.source === 'vsix' && cmEntry.metadata?.updated === true);
  assert.equal(cmEntry.metadata?.isApplicationScoped, true, 'extensions.json entry MUST set isApplicationScoped: true for Profiles');
  assert.ok(cmEntry.location?.scheme === 'file' && cmEntry.location?.path.startsWith('/'), 'VS Code URI location.path must start with /');

  // Self-contained installed TARGET_DIR/uninstall.mjs runs cleanly from outside the repo & removes BOTH App plugin + mock IDE ext while keeping sibling!
  const installedUninstaller = join(mockIdePlugin, 'uninstall.mjs');
  assert.ok(existsSync(installedUninstaller), 'TARGET_DIR/uninstall.mjs must be installed');
  const ideUninstallRes = spawnSync(
    process.execPath,
    [installedUninstaller, `--target=${mockIdePlugin}`, `--ide-ext-dir=${mockIdeExtDir}`],
    { encoding: 'utf8', cwd: TEMP_DIR, env: baseChildEnv({ HOME: mockIdeHome, USERPROFILE: mockIdeHome }) },
  );
  assert.equal(ideUninstallRes.status, 0, `Self-contained installed uninstall.mjs failed:\n${ideUninstallRes.stderr}`);
  assert.ok(!existsSync(mockIdePlugin), 'Self-contained installed uninstall.mjs must remove App plugin folder cleanly');
  assert.ok(!existsSync(newExtFolder), 'Self-contained installed uninstall.mjs must remove IDE extension folder cleanly');
  assert.ok(existsSync(join(siblingExtFolder, 'keep.txt')), 'P1-11: IDE uninstall MUST NOT delete sibling extension folder');
  const afterUninstallReg = JSON.parse(readFileSync(join(mockIdeExtDir, 'extensions.json'), 'utf8'));
  assert.equal(afterUninstallReg.length, 2, 'IDE uninstall must remove only Context Monitor from extensions.json');
  assert.ok(afterUninstallReg.some((e) => e.identifier.id === 'ms-python.python'));
  assert.ok(afterUninstallReg.some((e) => e.identifier.id === 'context-monitor.antigravity-context-monitor-tools'));
});

// ============================================================================
// REGRESSION SUITES 11–23: Full Coverage of All 34 Independent Audit Findings
// ============================================================================

// 11. P0-01: Install / Uninstall / Deploy ownership safety on non-empty foreign directories
check('11. [P0-01] install/uninstall/deploy reject non-empty foreign dir (--dry-run & real) with zero mutation', () => {
  const foreignDir = join(TEMP_DIR, 'p0-01-foreign-dir');
  mkdirSync(foreignDir, { recursive: true });
  const markerPath = join(foreignDir, 'important-user-data.txt');
  writeFileSync(markerPath, 'DO_NOT_DELETE_FOREIGN_CONTENT_999', 'utf8');
  const beforeHash = createHash('sha256').update(readFileSync(markerPath)).digest('hex');

  const cases = [
    ['install.mjs', ['--target', foreignDir, '--dry-run']],
    ['install.mjs', ['--target', foreignDir, '--skip-refresh']],
    ['uninstall.mjs', ['--target', foreignDir, '--dry-run']],
    ['uninstall.mjs', ['--target', foreignDir]],
    ['scripts/deploy-to-antigravity.mjs', ['--target', foreignDir, '--dry-run', '--skip-build']],
    ['scripts/deploy-to-antigravity.mjs', ['--target', foreignDir, '--skip-build', '--skip-refresh', '--skip-ide']],
  ];
  for (const [script, argv] of cases) {
    const res = spawnSync(process.execPath, [join(WORKSPACE_ROOT, script), ...argv], {
      encoding: 'utf8',
      env: baseChildEnv(),
    });
    assert.notEqual(res.status, 0, `${script} ${argv.join(' ')} MUST fail on non-empty foreign directory`);
    assert.ok(existsSync(markerPath), `Foreign marker must survive ${script} ${argv.join(' ')}`);
    const afterHash = createHash('sha256').update(readFileSync(markerPath)).digest('hex');
    assert.equal(afterHash, beforeHash, `Foreign marker content must remain byte-identical after ${script}`);
  }

  // Empty directory MUST be accepted for fresh install
  const emptyDir = join(TEMP_DIR, 'p0-01-empty-dir');
  mkdirSync(emptyDir, { recursive: true });
  const emptyCheck = validatePluginInstallTarget(emptyDir, { homeDir: FAKE_HOME });
  assert.equal(emptyCheck.ok, true, 'Empty directory must be accepted for fresh install');
  assert.equal(emptyCheck.mode, 'fresh');

  // P0-01 (re-audit): Source checkout plugin/ MUST be rejected by install, deploy, and uninstall (--dry-run & real)
  for (const [script, argv] of [
    ['install.mjs', ['--target', PLUGIN_DIR, '--dry-run']],
    ['uninstall.mjs', ['--target', PLUGIN_DIR, '--dry-run']],
    ['uninstall.mjs', ['--target', PLUGIN_DIR]],
    ['scripts/deploy-to-antigravity.mjs', ['--target', PLUGIN_DIR, '--dry-run', '--skip-build']],
  ]) {
    const res = spawnSync(process.execPath, [join(WORKSPACE_ROOT, script), ...argv], {
      encoding: 'utf8',
      env: baseChildEnv(),
    });
    assert.notEqual(res.status, 0, `${script} ${argv.join(' ')} MUST refuse source checkout plugin/`);
  }
  assert.ok(existsSync(join(PLUGIN_DIR, 'plugin.json')), 'Source checkout plugin/ must remain intact');

  // P0-01 (re-audit): Standalone Marketplace staging copy (plugin.json without .install-manifest.json / .state / uninstall.mjs) MUST be rejected!
  const stagingCopy = join(TEMP_DIR, 'p0-01-marketplace-staging');
  mkdirSync(stagingCopy, { recursive: true });
  copyFileSync(join(PLUGIN_DIR, 'plugin.json'), join(stagingCopy, 'plugin.json'));
  copyFileSync(join(PLUGIN_DIR, 'mcp_config.json'), join(stagingCopy, 'mcp_config.json'));
  const stgDry = spawnSync(process.execPath, [join(WORKSPACE_ROOT, 'uninstall.mjs'), '--target', stagingCopy, '--dry-run'], {
    encoding: 'utf8',
    env: baseChildEnv(),
  });
  assert.notEqual(stgDry.status, 0, 'uninstall --dry-run MUST reject standalone staging dir without install manifest');
  const stgReal = spawnSync(process.execPath, [join(WORKSPACE_ROOT, 'uninstall.mjs'), '--target', stagingCopy], {
    encoding: 'utf8',
    env: baseChildEnv(),
  });
  assert.notEqual(stgReal.status, 0, 'uninstall MUST reject standalone staging dir without install manifest');
  assert.ok(existsSync(join(stagingCopy, 'plugin.json')), 'Staging dir must remain untouched');

  // P0-01 (re-audit): Symlinked ancestor pointing into protected base dir MUST be resolved & rejected via realpathSync!
  const symHomeAlias = join(TEMP_DIR, 'p0-01-home-alias');
  const symProtectedHome = join(TEMP_DIR, 'p0-01-protected-home');
  mkdirSync(join(symProtectedHome, '.gemini', 'config', 'plugins'), { recursive: true });
  symlinkSync(symProtectedHome, symHomeAlias, process.platform === 'win32' ? 'junction' : 'dir');
  const aliasedProtectedPlugins = join(symHomeAlias, '.gemini', 'config', 'plugins');
  assert.equal(
    validatePluginInstallTarget(aliasedProtectedPlugins, { homeDir: symProtectedHome }).ok,
    false,
    'validatePluginInstallTarget MUST reject symlinked ancestor resolving to protected plugins dir',
  );
  assert.equal(
    verifyPluginOwnedDir(aliasedProtectedPlugins, { homeDir: symProtectedHome }).ok,
    false,
    'verifyPluginOwnedDir MUST reject symlinked ancestor resolving to protected plugins dir',
  );
});

// 12. P0-02 & P3-06: Third-party license compliance + neutral fork build without Meta Mind PNG assets
check('12. [P0-02/P3-06] THIRD_PARTY_NOTICES covers all 9 bundled packages verbatim + neutral fork build works', () => {
  const noticesPath = join(WORKSPACE_ROOT, 'THIRD_PARTY_NOTICES.md');
  assert.ok(existsSync(noticesPath), 'Root THIRD_PARTY_NOTICES.md must exist');
  const notices = readFileSync(noticesPath, 'utf8');
  const expectedPkgs = [
    '@modelcontextprotocol/ext-apps',
    '@modelcontextprotocol/sdk',
    'ajv',
    'ajv-formats',
    'fast-deep-equal',
    'fast-uri',
    'json-schema-traverse',
    'zod',
    'zod-to-json-schema',
  ];
  for (const pkg of expectedPkgs) {
    assert.ok(notices.includes(`## ${pkg}@`), `THIRD_PARTY_NOTICES.md missing section for ${pkg}`);
  }
  assert.ok(notices.includes('Apache License') && notices.includes('MIT License'), 'Must include ext-apps MIT->Apache-2.0 transition license text');
  assert.ok(notices.includes('Anthropic, PBC'), 'Must include exact Anthropic, PBC copyright for @modelcontextprotocol/sdk');
  assert.ok(notices.includes('BSD-3-Clause'), 'Must include BSD-3-Clause license for fast-uri');
  assert.ok(notices.includes('ISC'), 'Must include ISC license for zod-to-json-schema');

  const rootNotice = readFileSync(join(WORKSPACE_ROOT, 'NOTICE'), 'utf8');
  assert.ok(
    rootNotice.includes('Anthropic, PBC') &&
      rootNotice.includes('Gary Court') &&
      rootNotice.includes('The Fastify team') &&
      rootNotice.includes('Copyright (c) 2025 Colin McDonnell') &&
      rootNotice.includes('2024-2025 Model Context Protocol') &&
      rootNotice.includes('2020, Stefan Terdell'),
    'NOTICE must match verbatim upstream copyright holders and years for all bundled packages',
  );
  for (const lf of LEGAL_FILES) {
    assert.ok(existsSync(join(PLUGIN_DIR, lf)), `plugin/${lf} must exist`);
    assert.equal(
      Buffer.compare(readFileSync(join(WORKSPACE_ROOT, lf)), readFileSync(join(PLUGIN_DIR, lf))),
      0,
      `plugin/${lf} must be byte-identical to root ${lf}`,
    );
    assert.ok(existsSync(join(WORKSPACE_ROOT, 'ide-extension', lf)), `ide-extension/${lf} must exist`);
    assert.equal(
      Buffer.compare(readFileSync(join(WORKSPACE_ROOT, lf)), readFileSync(join(WORKSPACE_ROOT, 'ide-extension', lf))),
      0,
      `ide-extension/${lf} must be byte-identical to root ${lf}`,
    );
  }

  // P3-06: Fork build WITHOUT Meta Mind brand PNGs MUST succeed cleanly using neutral fallback
  const forkPlugin = join(TEMP_DIR, 'p3-06-fork-plugin');
  cpSync(join(PLUGIN_DIR, 'ui-src'), join(forkPlugin, 'ui-src'), { recursive: true });
  cpSync(join(PLUGIN_DIR, 'lib'), join(forkPlugin, 'lib'), { recursive: true });
  cpSync(join(PLUGIN_DIR, 'scripts'), join(forkPlugin, 'scripts'), { recursive: true });
  mkdirSync(join(forkPlugin, 'server'), { recursive: true });
  copyFileSync(join(PLUGIN_DIR, 'package.json'), join(forkPlugin, 'package.json'));
  symlinkSync(join(PLUGIN_DIR, 'node_modules'), join(forkPlugin, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
  const forkBuild = spawnSync(process.execPath, [join(forkPlugin, 'scripts', 'build-ui.mjs')], {
    encoding: 'utf8',
    cwd: forkPlugin,
    env: baseChildEnv(),
  });
  assert.equal(forkBuild.status, 0, `Fork build-ui.mjs without Meta Mind PNGs must succeed:\n${forkBuild.stderr}`);
  assert.ok(forkBuild.stdout.includes('brandAssets=false'), `Expected neutral fallback indicator, got: ${forkBuild.stdout}`);
  const forkHtml = readFileSync(join(forkPlugin, 'server', 'ui.html'), 'utf8');
  assert.equal((forkHtml.match(/<\/script/gi) || []).length, 1, 'Fork ui.html must have exact 1 </script tag');
  assert.ok(!forkHtml.includes('data:image/png;base64,'), 'Fork ui.html without brand PNGs must omit Meta Mind PNG data URIs');
});

// 13. P0-03 & GH-02/GH-08: MCP prefix <= 32 chars + checked-in fallback validator (positive & negative) + distinct official agy check
check('13. [P0-03/GH-02/GH-08] MCP tool prefix <= 32 chars + Node fallback validator (+ negative fixtures) + distinct agy check', () => {
  const manifest = JSON.parse(readFileSync(join(PLUGIN_DIR, 'plugin.json'), 'utf8'));
  const mcpCfg = JSON.parse(readFileSync(join(PLUGIN_DIR, 'mcp_config.json'), 'utf8'));
  const keys = Object.keys(mcpCfg.mcpServers || {});
  assert.deepEqual(keys, [MCP_SERVER_KEY], `Expected single MCP server key "${MCP_SERVER_KEY}"`);
  const prefix = `mcp_${manifest.name}_${MCP_SERVER_KEY}_`;
  assert.ok(prefix.length <= 32, `MCP tool prefix "${prefix}" (${prefix.length} chars) MUST be <= 32 chars`);

  const skillMd = readFileSync(join(PLUGIN_DIR, 'skills', 'context', 'SKILL.md'), 'utf8');
  assert.ok(skillMd.includes(MCP_FULL_SERVER_NAME), `SKILL.md must reference ${MCP_FULL_SERVER_NAME}`);
  assert.ok(!skillMd.includes('context-monitor_context_monitor'), 'SKILL.md must not reference old server name');

  // GH-02: Checked-in local Node fallback validator passes on valid tree
  const fallbackScript = join(WORKSPACE_ROOT, 'scripts', 'validate-plugin-fallback.mjs');
  const fbPass = spawnSync(process.execPath, [fallbackScript], { encoding: 'utf8', cwd: WORKSPACE_ROOT, env: baseChildEnv() });
  assert.equal(fbPass.status, 0, `validate-plugin-fallback.mjs failed on valid tree:\n${fbPass.stdout}\n${fbPass.stderr}`);

  // GH-02 negative fixtures: invalid SKILL.md frontmatter, MCP command placeholder, disallowed manifest key, legal drift
  const makeFixture = (name) => {
    const root = join(TEMP_DIR, `gh02-neg-${name}`);
    const pDir = join(root, 'plugin');
    mkdirSync(join(pDir, 'skills', 'context'), { recursive: true });
    mkdirSync(join(pDir, 'assets'), { recursive: true });
    mkdirSync(join(pDir, 'server'), { recursive: true });
    copyFileSync(join(PLUGIN_DIR, 'plugin.json'), join(pDir, 'plugin.json'));
    copyFileSync(join(PLUGIN_DIR, 'mcp_config.json'), join(pDir, 'mcp_config.json'));
    copyFileSync(join(PLUGIN_DIR, 'hooks.json'), join(pDir, 'hooks.json'));
    copyFileSync(join(PLUGIN_DIR, 'skills', 'context', 'SKILL.md'), join(pDir, 'skills', 'context', 'SKILL.md'));
    copyFileSync(join(PLUGIN_DIR, 'assets', 'logo.svg'), join(pDir, 'assets', 'logo.svg'));
    copyFileSync(join(PLUGIN_DIR, 'server', 'mcp-server.bundle.mjs'), join(pDir, 'server', 'mcp-server.bundle.mjs'));
    for (const lf of LEGAL_FILES) {
      copyFileSync(join(WORKSPACE_ROOT, lf), join(root, lf));
      copyFileSync(join(PLUGIN_DIR, lf), join(pDir, lf));
    }
    return { root, pDir };
  };

  // Neg 1: invalid SKILL.md frontmatter (mismatched name)
  const negFm = makeFixture('frontmatter');
  writeFileSync(join(negFm.pDir, 'skills', 'context', 'SKILL.md'), '---\nname: wrong-name\ndescription: test\n---\n', 'utf8');
  const rFm = spawnSync(process.execPath, [fallbackScript, '--repo-root', negFm.root, '--plugin-dir', negFm.pDir], { encoding: 'utf8', env: baseChildEnv() });
  assert.notEqual(rFm.status, 0, 'Fallback validator must reject mismatched SKILL.md frontmatter');
  assert.ok(rFm.stderr.includes('Invalid SKILL.md frontmatter'), `Expected frontmatter error, got: ${rFm.stderr}`);

  // Neg 2: disallowed ${PLUGIN_ROOT} placeholder in MCP server command
  const negMcp = makeFixture('mcp-placeholder');
  const badMcp = JSON.parse(readFileSync(join(negMcp.pDir, 'mcp_config.json'), 'utf8'));
  badMcp.mcpServers.cm.command = '${PLUGIN_ROOT}/bin/run-node.sh';
  writeFileSync(join(negMcp.pDir, 'mcp_config.json'), JSON.stringify(badMcp, null, 2), 'utf8');
  const rMcp = spawnSync(process.execPath, [fallbackScript, '--repo-root', negMcp.root, '--plugin-dir', negMcp.pDir], { encoding: 'utf8', env: baseChildEnv() });
  assert.notEqual(rMcp.status, 0, 'Fallback validator must reject ${PLUGIN_ROOT} in MCP command');
  assert.ok(rMcp.stderr.includes('Disallowed placeholder'), `Expected MCP placeholder error, got: ${rMcp.stderr}`);

  // Neg 3: disallowed top-level key in plugin.json
  const negKey = makeFixture('manifest-key');
  const badPkg = JSON.parse(readFileSync(join(negKey.pDir, 'plugin.json'), 'utf8'));
  badPkg.unknownField = true;
  writeFileSync(join(negKey.pDir, 'plugin.json'), JSON.stringify(badPkg, null, 2), 'utf8');
  const rKey = spawnSync(process.execPath, [fallbackScript, '--repo-root', negKey.root, '--plugin-dir', negKey.pDir], { encoding: 'utf8', env: baseChildEnv() });
  assert.notEqual(rKey.status, 0, 'Fallback validator must reject unknown top-level plugin.json keys');
  assert.ok(rKey.stderr.includes('Disallowed top-level key'), `Expected disallowed key error, got: ${rKey.stderr}`);

  // Neg 4: legal file drift between root and plugin/
  const negLegal = makeFixture('legal-drift');
  writeFileSync(join(negLegal.pDir, 'NOTICE'), readFileSync(join(negLegal.pDir, 'NOTICE'), 'utf8') + '\ndrift\n', 'utf8');
  const rLegal = spawnSync(process.execPath, [fallbackScript, '--repo-root', negLegal.root, '--plugin-dir', negLegal.pDir], { encoding: 'utf8', env: baseChildEnv() });
  assert.notEqual(rLegal.status, 0, 'Fallback validator must reject legal file drift');
  assert.ok(rLegal.stderr.includes('Legal file drift'), `Expected legal drift error, got: ${rLegal.stderr}`);

  // Distinct check: official Google Antigravity CLI validator (`agy plugin validate --strict plugin`)
  let agyBin = null;
  const localAgy = REAL_USER_HOME ? join(REAL_USER_HOME, '.gemini', 'bin', process.platform === 'win32' ? 'agy.exe' : 'agy') : '';
  if (localAgy && existsSync(localAgy)) {
    agyBin = localAgy;
  } else {
    const probe = spawnSync(process.platform === 'win32' ? 'agy.exe' : 'agy', ['--version'], { encoding: 'utf8' });
    if (probe.status === 0) agyBin = process.platform === 'win32' ? 'agy.exe' : 'agy';
  }
  if (agyBin) {
    const val = spawnSync(agyBin, ['plugin', 'validate', '--strict', PLUGIN_DIR], { encoding: 'utf8' });
    assert.equal(val.status, 0, `agy plugin validate --strict failed (exit=${val.status}):\n${val.stdout}\n${val.stderr}`);
    assert.ok(!val.stdout.toLowerCase().includes('warning'), `Unexpected strict-mode warning:\n${val.stdout}`);
    console.log(`    [official-validator] PASS: ${agyBin} plugin validate --strict plugin (exit=0)`);
  } else {
    console.log('    [official-validator] SKIP: agy CLI not found on PATH or ~/.gemini/bin (local Node fallback verified above)');
  }
});

// 14. P1-01: Authoritative child classification beats USER_INPUT & active.json switch; no user prompt spoofing
check('14. [P1-01] Child classification uses parent metadata first, rejects user prompt spoofing & ambiguous terminate', () => {
  const hookStateDir = join(TEMP_DIR, 'p1-01-state');
  mkdirSync(hookStateDir, { recursive: true });
  writeFileSync(
    join(hookStateDir, 'prefs.json'),
    JSON.stringify({
      defaults: { targetLimit: 64_000, thresholdAction: 'pause_at_limit', inlineBarMode: 'turn', autoOpenOnNewChat: true },
      perConversation: {},
    }),
    'utf8',
  );
  const hookScript = join(PLUGIN_DIR, 'hooks', 'track-context.mjs');
  const runHook = (payloadObj) => {
    const res = spawnSync(process.execPath, [hookScript], {
      input: JSON.stringify(payloadObj),
      encoding: 'utf8',
      env: baseChildEnv({ CONTEXT_MONITOR_STATE_DIR: hookStateDir }),
    });
    assert.equal(res.status, 0, `Hook error: ${res.stderr}`);
    return JSON.parse((res.stdout || '{}').trim());
  };

  // Parent A registers Child C in .system_generated/subagents/child.json
  const parentAId = 'p101_parent_a_0001';
  const parentBId = 'p101_parent_b_0002';
  const childCId = 'p101_child_c_0003';
  const nowIso = new Date().toISOString();
  makeBrainLog(parentAId, [
    { type: 'USER_INPUT', step_index: 0, created_at: nowIso, content: '<USER_REQUEST>Parent A</USER_REQUEST>' },
  ]);
  const subMetaDir = join(FAKE_HOME, '.gemini', 'antigravity', 'brain', parentAId, '.system_generated', 'subagents');
  mkdirSync(subMetaDir, { recursive: true });
  writeFileSync(join(subMetaDir, `${childCId}.json`), JSON.stringify({ conversationId: childCId, role: 'worker' }), 'utf8');

  // Switch active window to Parent B
  const parentBTr = makeBrainLog(parentBId, [
    { type: 'USER_INPUT', step_index: 0, created_at: nowIso, content: '<USER_REQUEST>Parent B active window</USER_REQUEST>' },
  ]);
  runHook({
    hookEventName: 'PreInvocation',
    conversationId: parentBId,
    invocationNum: 0,
    initialNumSteps: 1,
    transcriptPath: parentBTr,
    lastUserInput: 'Parent B active window',
  });
  const activeBefore = JSON.parse(readFileSync(join(hookStateDir, 'active.json'), 'utf8')).activeConversationId;
  assert.equal(activeBefore, parentBId);

  // Child C transcript starts with USER_INPUT AND exceeds 64K limit -> MUST STILL be classified 'child'!
  const childCTr = makeBrainLog(childCId, [
    { type: 'USER_INPUT', step_index: 0, created_at: nowIso, content: '<USER_REQUEST>Synthesized task input</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: nowIso, model: 'gemini-4-neon-xhigh', input_tokens: 40_000, cache_read_tokens: 45_000, output_tokens: 300, tool_calls: [] },
  ]);
  const childRole = classifyConversationRole(childCId, childCTr);
  assert.equal(childRole.role, 'child', 'Parent subagent metadata must override USER_INPUT');
  assert.equal(childRole.reason, 'parent_metadata');

  const childHookOut = runHook({
    hookEventName: 'PreInvocation',
    conversationId: childCId,
    invocationNum: 2,
    initialNumSteps: 3,
    transcriptPath: childCTr,
    lastUserInput: 'Synthesized task input',
  });
  assert.equal(childHookOut.terminationBehavior, undefined, 'Registered child MUST NEVER be terminated');
  assert.equal(childHookOut.injectSteps, undefined, 'Registered child MUST NEVER get auto-open or guard injections');
  const activeAfterChild = JSON.parse(readFileSync(join(hookStateDir, 'active.json'), 'utf8')).activeConversationId;
  assert.equal(activeAfterChild, parentBId, 'Child hook MUST NOT hijack active.json away from Parent B');

  // Real user asks about <swarm_worker> -> MUST stay 'parent' (no prompt-text spoofing!)
  const spoofParentId = 'p101_spoof_user_04';
  const spoofTr = makeBrainLog(spoofParentId, [
    { type: 'USER_INPUT', step_index: 0, created_at: nowIso, content: '<USER_REQUEST>Explain <swarm_worker> tag</USER_REQUEST>' },
  ]);
  const spoofOut = runHook({
    hookEventName: 'PreInvocation',
    conversationId: spoofParentId,
    invocationNum: 0,
    initialNumSteps: 1,
    transcriptPath: spoofTr,
    lastUserInput: 'Explain <swarm_worker> tag',
  });
  assert.equal(spoofOut.injectSteps?.length, 1, 'Real user mentioning <swarm_worker> must keep parent role & auto-open');

  // Ambiguous transcript (no USER_INPUT / no SYSTEM_MESSAGE / no parent metadata) over limit -> MUST NOT terminate or hijack active.json
  const ambId = 'p101_ambiguous_05';
  const ambTr = makeBrainLog(ambId, [
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: nowIso, model: 'gemini-4-neon-xhigh', input_tokens: 50_000, cache_read_tokens: 50_000, output_tokens: 200, tool_calls: [] },
  ]);
  assert.equal(classifyConversationRole(ambId, ambTr).role, 'ambiguous');
  const ambOut = runHook({
    hookEventName: 'PreInvocation',
    conversationId: ambId,
    invocationNum: 2,
    initialNumSteps: 2,
    transcriptPath: ambTr,
    lastUserInput: '',
  });
  assert.equal(ambOut.terminationBehavior, undefined, 'Ambiguous role MUST fail safe (never terminate)');
  assert.equal(
    JSON.parse(readFileSync(join(hookStateDir, 'active.json'), 'utf8')).activeConversationId,
    spoofParentId,
    'Ambiguous role MUST NOT overwrite active.json',
  );

  // P1-01 (re-audit): Turn-0 ambiguous/transcript_unavailable with non-empty lastUserInput MUST NOT hijack active.json!
  const turn0AmbId = 'p101_turn0_ambig_06';
  const missingTr = join(FAKE_HOME, '.gemini', 'antigravity', 'brain', turn0AmbId, '.system_generated', 'logs', 'transcript.jsonl');
  assert.equal(classifyConversationRole(turn0AmbId, missingTr).role, 'ambiguous');
  const turn0AmbOut = runHook({
    hookEventName: 'PreInvocation',
    conversationId: turn0AmbId,
    invocationNum: 0,
    initialNumSteps: 0,
    transcriptPath: missingTr,
    lastUserInput: 'Unflushed Turn-0 ambiguous prompt must not hijack active.json',
  });
  assert.equal(turn0AmbOut.terminationBehavior, undefined, 'Turn-0 ambiguous hook must never terminate');
  assert.equal(turn0AmbOut.injectSteps, undefined, 'Turn-0 ambiguous hook must not inject auto-open before role is verified');
  assert.equal(
    JSON.parse(readFileSync(join(hookStateDir, 'active.json'), 'utf8')).activeConversationId,
    spoofParentId,
    'Turn-0 ambiguous/transcript_unavailable MUST NOT overwrite active.json',
  );
});

// 15. P1-02 & P2-05: Post-checkpoint awaiting measurement + separation of explicit CHECKPOINT, model switch, implicit drop
check('15. [P1-02/P2-05] Post-checkpoint awaiting state prevents stale terminate; model switch & implicit drop separated', () => {
  const stateDir = join(TEMP_DIR, 'p1-02-state');
  mkdirSync(stateDir, { recursive: true });
  writeFileSync(
    join(stateDir, 'prefs.json'),
    JSON.stringify({
      defaults: { targetLimit: 64_000, thresholdAction: 'pause_at_limit', inlineBarMode: 'turn', autoOpenOnNewChat: false },
      perConversation: {},
    }),
    'utf8',
  );
  const hookScript = join(PLUGIN_DIR, 'hooks', 'track-context.mjs');
  const runHook = (payloadObj) => {
    const res = spawnSync(process.execPath, [hookScript], {
      input: JSON.stringify(payloadObj),
      encoding: 'utf8',
      env: baseChildEnv({ CONTEXT_MONITOR_STATE_DIR: stateDir }),
    });
    assert.equal(res.status, 0, `Hook failed: ${res.stderr}`);
    return JSON.parse((res.stdout || '{}').trim());
  };

  // Phase 1: Planner 80K (> 64K) followed by explicit CHECKPOINT -> awaiting measurement, MUST NOT terminate!
  const convId = 'p102_checkpoint_01';
  const tr = makeBrainLog(convId, [
    { type: 'USER_INPUT', step_index: 0, created_at: '2027-02-01T10:00:00Z', content: '<USER_REQUEST>Work</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: '2027-02-01T10:00:05Z', model: 'gemini-4-neon-xhigh', input_tokens: 20_000, cache_read_tokens: 60_000, output_tokens: 300, tool_calls: [] },
    { type: 'CHECKPOINT', step_index: 2, created_at: '2027-02-01T10:01:00Z', summary_tokens: 8_000 },
  ]);
  const a1 = analyzeConversation({ conversationId: convId, transcriptPath: tr, includeRollingUsage: false, includeEnv: false });
  assert.equal(a1.exact.awaitingPostCheckpoint, true, 'Must enter awaitingPostCheckpoint right after explicit CHECKPOINT');
  assert.equal(a1.exact.currentCycleHasMeasurement, false);
  assert.equal(a1.exact.preCheckpointTokens, 80_000);
  assert.equal(a1.guard.thresholdExceeded, false, 'Stale pre-checkpoint 80K MUST NOT mark thresholdExceeded=true');
  assert.equal(a1.checkpoints.length, 1);
  assert.equal(a1.checkpoints[0].kind, 'checkpoint');

  const h1 = runHook({
    hookEventName: 'PreInvocation',
    conversationId: convId,
    invocationNum: 1,
    initialNumSteps: 3,
    transcriptPath: tr,
    lastUserInput: 'Continue after compact',
  });
  assert.equal(h1.terminationBehavior, undefined, 'P1-02: Hook MUST NOT terminate while awaiting post-checkpoint measurement');

  // Phase 2: First new-cycle planner = 30K (< 64K) -> continues cleanly
  writeJsonl(tr, [
    { type: 'USER_INPUT', step_index: 0, created_at: '2027-02-01T10:00:00Z', content: '<USER_REQUEST>Work</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: '2027-02-01T10:00:05Z', model: 'gemini-4-neon-xhigh', input_tokens: 20_000, cache_read_tokens: 60_000, output_tokens: 300, tool_calls: [] },
    { type: 'CHECKPOINT', step_index: 2, created_at: '2027-02-01T10:01:00Z', summary_tokens: 8_000 },
    { type: 'PLANNER_RESPONSE', step_index: 3, created_at: '2027-02-01T10:01:10Z', model: 'gemini-4-neon-xhigh', input_tokens: 10_000, cache_read_tokens: 20_000, output_tokens: 200, tool_calls: [] },
  ]);
  const a2 = analyzeConversation({ conversationId: convId, transcriptPath: tr, includeRollingUsage: false, includeEnv: false });
  assert.equal(a2.exact.awaitingPostCheckpoint, false);
  assert.equal(a2.exact.currentContextTokens, 30_000);
  const h2 = runHook({
    hookEventName: 'PreInvocation',
    conversationId: convId,
    invocationNum: 1,
    initialNumSteps: 4,
    transcriptPath: tr,
    lastUserInput: 'Continue',
  });
  assert.equal(h2.terminationBehavior, undefined, 'New cycle below 64K must continue cleanly');

  // Phase 3: New-cycle planner reaches 72K (>= 64K): invNum=0 safe, invNum=1 pauses ONCE
  writeJsonl(tr, [
    { type: 'USER_INPUT', step_index: 0, created_at: '2027-02-01T10:00:00Z', content: '<USER_REQUEST>Work</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: '2027-02-01T10:00:05Z', model: 'gemini-4-neon-xhigh', input_tokens: 20_000, cache_read_tokens: 60_000, output_tokens: 300, tool_calls: [] },
    { type: 'CHECKPOINT', step_index: 2, created_at: '2027-02-01T10:01:00Z', summary_tokens: 8_000 },
    { type: 'PLANNER_RESPONSE', step_index: 3, created_at: '2027-02-01T10:01:10Z', model: 'gemini-4-neon-xhigh', input_tokens: 10_000, cache_read_tokens: 20_000, output_tokens: 200, tool_calls: [] },
    { type: 'PLANNER_RESPONSE', step_index: 4, created_at: '2027-02-01T10:02:00Z', model: 'gemini-4-neon-xhigh', input_tokens: 12_000, cache_read_tokens: 60_000, output_tokens: 250, tool_calls: [] },
  ]);
  const h3Turn0 = runHook({
    hookEventName: 'PreInvocation',
    conversationId: convId,
    invocationNum: 0,
    initialNumSteps: 5,
    transcriptPath: tr,
    lastUserInput: 'User prompt at 72K',
  });
  assert.equal(h3Turn0.terminationBehavior, undefined, 'invNum=0 must NEVER terminate');
  const h3Turn1 = runHook({
    hookEventName: 'PreInvocation',
    conversationId: convId,
    invocationNum: 1,
    initialNumSteps: 5,
    transcriptPath: tr,
    lastUserInput: 'User prompt at 72K',
  });
  assert.equal(h3Turn1.terminationBehavior, 'terminate', 'invNum=1 at 72K >= 64K in measured new cycle MUST pause once');

  // Phase 4 (P2-05): Model switch drop MUST go to modelSwitches (NOT checkpoints),
  // and same-model implicit drop MUST be kind='implicit_drop' without advancing cycleKey!
  const dropConvId = 'p205_drops_02';
  const dropTr = makeBrainLog(dropConvId, [
    { type: 'USER_INPUT', step_index: 0, created_at: '2027-02-01T11:00:00Z', content: '<USER_REQUEST>Drops</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: '2027-02-01T11:00:05Z', model: 'gemini-4-neon-xhigh', input_tokens: 20_000, cache_read_tokens: 100_000, output_tokens: 300, tool_calls: [] },
    // Model switch to claude-opus-4-6 at 40K -> modelSwitches, NOT checkpoint!
    { type: 'PLANNER_RESPONSE', step_index: 2, created_at: '2027-02-01T11:00:15Z', model: 'claude-opus-4-6', input_tokens: 10_000, cache_read_tokens: 30_000, output_tokens: 200, tool_calls: [] },
    // Grow to 130K on claude-opus-4-6, then drop to 40K on SAME model without CHECKPOINT -> implicit_drop
    { type: 'PLANNER_RESPONSE', step_index: 3, created_at: '2027-02-01T11:01:00Z', model: 'claude-opus-4-6', input_tokens: 30_000, cache_read_tokens: 100_000, output_tokens: 200, tool_calls: [] },
    { type: 'PLANNER_RESPONSE', step_index: 4, created_at: '2027-02-01T11:02:00Z', model: 'claude-opus-4-6', input_tokens: 10_000, cache_read_tokens: 30_000, output_tokens: 200, tool_calls: [] },
  ]);
  const ad = analyzeConversation({ conversationId: dropConvId, transcriptPath: dropTr, includeRollingUsage: false, includeEnv: false });
  assert.equal(ad.modelSwitches.length, 1, 'Model switch must be recorded in modelSwitches');
  assert.equal(ad.checkpoints.length, 1, 'Only same-model drop (not model switch) should be in checkpoints');
  assert.equal(ad.checkpoints[0].kind, 'implicit_drop', 'Same-model inferred drop must be tagged kind="implicit_drop"');
  assert.ok(ad.guard.cycleKey.startsWith('cp:-1:'), `Implicit drop MUST NOT advance explicit cycleKey, got: ${ad.guard.cycleKey}`);
});

// 16. P1-03 & P3-02: 12-process concurrent state writes + prototype-safe perConversation lookup
await checkAsync('16. [P1-03/P3-02] 12 concurrent processes lose zero prefs/guard updates + prototype keys safe', async () => {
  const concStateDir = join(TEMP_DIR, 'p1-03-concurrent-state');
  mkdirSync(concStateDir, { recursive: true });
  const analyzerUrl = pathToFileURL(join(PLUGIN_DIR, 'lib', 'analyzer.mjs')).href;

  // Spawn 12 processes concurrently updating 12 distinct conversationIds + appending guard history
  const workers = Array.from({ length: 12 }, (_, idx) => {
    const cid = `p103_worker_conv_${String(idx).padStart(2, '0')}`;
    const limit = 100_000 + idx * 5_000;
    const code = `
      const m = await import(${JSON.stringify(analyzerUrl)});
      m.savePrefs({ targetLimit: ${limit} }, { conversationId: ${JSON.stringify(cid)}, saveAsDefault: false });
      m.appendGuardHistory({ conversationId: ${JSON.stringify(cid)}, workspaceName: 'W' + ${idx}, tokens: ${limit + 1000}, limit: ${limit}, action: 'pause_at_limit' });
    `;
    return new Promise((res, rej) => {
      const p = spawn(process.execPath, ['--input-type=module', '-e', code], {
        stdio: ['ignore', 'pipe', 'pipe'],
        env: baseChildEnv({ CONTEXT_MONITOR_STATE_DIR: concStateDir }),
      });
      let errOut = '';
      p.stderr.on('data', (d) => (errOut += d.toString()));
      p.on('exit', (c) => (c === 0 ? res() : rej(new Error(`Worker ${idx} failed (${c}): ${errOut}`))));
    });
  });
  await Promise.all(workers);

  const rawPrefs = JSON.parse(readFileSync(join(concStateDir, 'prefs.json'), 'utf8'));
  for (let idx = 0; idx < 12; idx++) {
    const cid = `p103_worker_conv_${String(idx).padStart(2, '0')}`;
    assert.equal(rawPrefs.perConversation[cid]?.targetLimit, 100_000 + idx * 5_000, `Lost concurrent write for ${cid}`);
  }
  const rawHist = JSON.parse(readFileSync(join(concStateDir, 'guard-history.json'), 'utf8'));
  assert.equal(rawHist.length, 12, `Expected all 12 concurrent guard-history entries, got ${rawHist.length}`);

  // P3-02: Prototype keys on empty prefs store MUST return isCustomForConversation: false
  const emptyPrefState = join(TEMP_DIR, 'p3-02-proto-state');
  mkdirSync(emptyPrefState, { recursive: true });
  const protoCheck = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `
        import assert from 'node:assert/strict';
        const m = await import(${JSON.stringify(analyzerUrl)});
        for (const k of ['toString', 'valueOf', 'hasOwnProperty', 'constructor']) {
          const r = m.loadPrefs(k);
          assert.equal(r.isCustomForConversation, false, 'Prototype key ' + k + ' leaked custom override');
        }
        assert.equal(Object.getPrototypeOf(m.loadPrefsStore().perConversation), null, 'perConversation must have null prototype');
      `,
    ],
    { encoding: 'utf8', env: baseChildEnv({ CONTEXT_MONITOR_STATE_DIR: emptyPrefState }) },
  );
  assert.equal(protoCheck.status, 0, `Prototype safety test failed:\n${protoCheck.stderr}`);
});

// 17. P1-04: Unified final-file containment against explicit path, compact sibling symlink, and metadata symlink escapes
check('17. [P1-04] Unified brain containment blocks direct, compact-sibling symlink, and metadata symlink escapes', () => {
  const outsideSecret = join(TEMP_DIR, 'p1-04-outside-secret.jsonl');
  writeJsonl(outsideSecret, [
    { type: 'USER_INPUT', step_index: 0, created_at: '2027-02-01T10:00:00Z', content: '<USER_REQUEST>OUTSIDE_SECRET_DATA</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: '2027-02-01T10:00:05Z', model: 'gemini-4-neon-xhigh', input_tokens: 99_000, cache_read_tokens: 1_000, output_tokens: 50, tool_calls: [] },
  ]);

  // 17a. Explicit outside path blocked
  assert.equal(resolveContainedBrainFile(outsideSecret), null, 'Outside file must be rejected by resolveContainedBrainFile');
  const directOutside = analyzeConversation({
    conversationId: 'p104_direct_out_01',
    transcriptPath: outsideSecret,
    includeRollingUsage: false,
    includeEnv: false,
  });
  assert.equal(directOutside.hasData, false, 'analyzeConversation MUST refuse outside transcriptPath');

  // 17b. Compact sibling symlink escape (transcript_full.jsonl inside brain, transcript.jsonl symlink -> outsideSecret)
  const symConvId = 'p104_symlink_sib_02';
  const fullInside = makeBrainLog(
    symConvId,
    [
      { type: 'USER_INPUT', step_index: 0, created_at: '2027-02-01T10:00:00Z', content: '<USER_REQUEST>SAFE_INSIDE</USER_REQUEST>' },
      { type: 'PLANNER_RESPONSE', step_index: 1, created_at: '2027-02-01T10:00:05Z', model: 'gemini-4-neon-xhigh', input_tokens: 5_000, cache_read_tokens: 15_000, output_tokens: 50, tool_calls: [] },
    ],
    { fileName: 'transcript_full.jsonl' },
  );
  const compactSibling = join(dirname(fullInside), 'transcript.jsonl');
  let symlinkCreated = false;
  try {
    symlinkSync(outsideSecret, compactSibling, 'file');
    symlinkCreated = true;
  } catch (err) {
    if (process.platform !== 'win32') {
      throw err; // On macOS/Linux real file symlinks MUST be exercised without skipping
    }
    symlinkCreated = false;
  }
  if (symlinkCreated) {
    assert.equal(resolveContainedBrainFile(compactSibling), null, 'Symlink escaping BRAIN_DIRS must be rejected');
    const symData = analyzeConversation({
      conversationId: symConvId,
      transcriptPath: fullInside,
      includeRollingUsage: false,
      includeEnv: false,
    });
    assert.ok(!JSON.stringify(symData).includes('OUTSIDE_SECRET_DATA'), 'Compact sibling symlink escape MUST NOT read outside file');
  } else {
    console.log('        [P1-04 note] Windows file symlink returned EPERM without Developer Mode; verifying logs-dir junction containment instead.');
  }

  // 17b-2. Compact sibling via logs-directory junction escape (works on Windows WITHOUT Developer Mode!)
  const outsideLogsDir = join(TEMP_DIR, 'p1-04-outside-logs-dir');
  mkdirSync(outsideLogsDir, { recursive: true });
  writeJsonl(join(outsideLogsDir, 'transcript.jsonl'), [
    { type: 'USER_INPUT', step_index: 0, created_at: '2027-02-01T10:00:00Z', content: '<USER_REQUEST>LOGS_JUNCTION_SECRET</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: '2027-02-01T10:00:05Z', model: 'gemini-4-neon-xhigh', input_tokens: 77_000, cache_read_tokens: 3_000, output_tokens: 50, tool_calls: [] },
  ]);
  const logsJuncConvId = 'p104_logs_junc_02b';
  const logsParent = join(FAKE_HOME, '.gemini', 'antigravity', 'brain', logsJuncConvId, '.system_generated');
  mkdirSync(logsParent, { recursive: true });
  symlinkSync(outsideLogsDir, join(logsParent, 'logs'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.equal(resolveContainedBrainFile(join(logsParent, 'logs', 'transcript.jsonl')), null);
  const logsJuncData = analyzeConversation({
    conversationId: logsJuncConvId,
    transcriptPath: join(logsParent, 'logs', 'transcript_full.jsonl'),
    includeRollingUsage: false,
    includeEnv: false,
  });
  assert.equal(logsJuncData.hasData, false, 'Logs-directory junction escape MUST be blocked');
  assert.ok(!JSON.stringify(logsJuncData).includes('LOGS_JUNCTION_SECRET'));

  // 17c. Directory junction escape (works on Windows WITHOUT admin/Developer Mode!)
  const outsideDir = join(TEMP_DIR, 'p1-04-outside-brain-dir');
  mkdirSync(join(outsideDir, '.system_generated', 'logs'), { recursive: true });
  writeJsonl(join(outsideDir, '.system_generated', 'logs', 'transcript.jsonl'), [
    { type: 'USER_INPUT', step_index: 0, created_at: '2027-02-01T10:00:00Z', content: '<USER_REQUEST>JUNCTION_ESCAPE_SECRET</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: '2027-02-01T10:00:05Z', model: 'gemini-4-neon-xhigh', input_tokens: 88_000, cache_read_tokens: 12_000, output_tokens: 50, tool_calls: [] },
  ]);
  const juncConvId = 'p104_junction_esc_03';
  const juncTarget = join(FAKE_HOME, '.gemini', 'antigravity', 'brain', juncConvId);
  symlinkSync(outsideDir, juncTarget, process.platform === 'win32' ? 'junction' : 'dir');
  const juncData = analyzeConversation({
    conversationId: juncConvId,
    includeRollingUsage: false,
    includeEnv: false,
  });
  assert.equal(juncData.hasData, false, 'Directory junction/symlink escaping BRAIN_DIRS MUST be blocked');
  assert.ok(!JSON.stringify(juncData).includes('JUNCTION_ESCAPE_SECRET'), 'Must never read escaped junction transcript');

  // 17d. Metadata symlink/junction escape inside .system_generated/swarm
  const outsideSwarmDir = join(TEMP_DIR, 'p1-04-outside-swarm');
  mkdirSync(outsideSwarmDir, { recursive: true });
  writeFileSync(
    join(outsideSwarmDir, 'members.json'),
    JSON.stringify({ members: [{ name: 'escaped_worker', state: 'working', conversationId: '99999999-8888-7777-6666-555555555555' }] }),
    'utf8',
  );
  const metaEscConvId = 'p104_meta_esc_04';
  const metaEscTr = makeBrainLog(metaEscConvId, [
    { type: 'USER_INPUT', step_index: 0, created_at: '2027-02-01T10:00:00Z', content: '<USER_REQUEST>Meta check</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: '2027-02-01T10:00:05Z', model: 'gemini-4-neon-xhigh', input_tokens: 1_000, cache_read_tokens: 4_000, output_tokens: 50, tool_calls: [] },
  ]);
  symlinkSync(
    outsideSwarmDir,
    join(FAKE_HOME, '.gemini', 'antigravity', 'brain', metaEscConvId, '.system_generated', 'swarm'),
    process.platform === 'win32' ? 'junction' : 'dir',
  );
  const metaData = analyzeConversation({ conversationId: metaEscConvId, transcriptPath: metaEscTr, includeRollingUsage: false, includeEnv: false });
  assert.equal(metaData.squad.totalCount, 0, 'Escaped swarm metadata junction MUST NOT be loaded');
});

// 18. P1-05, P1-06, P1-09: Surface-specific privacy redaction + no lastUserInput on disk + SEP-1865 capability gating
await checkAsync('18. [P1-05/P1-06/P1-09] Model redaction, no lastUserInput persisted, pathname secret stripped, SEP-1865 gating', async () => {
  const privStateDir = join(TEMP_DIR, 'p1-05-state');
  mkdirSync(privStateDir, { recursive: true });
  const wsPriv = join(TEMP_DIR, 'p1-05-workspace');
  mkdirSync(join(wsPriv, '.agents', 'rules'), { recursive: true });
  writeFileSync(join(wsPriv, '.agents', 'rules', 'secret-rule.md'), '# Secret Rule\nAlways verify.', 'utf8');
  writeFileSync(
    join(wsPriv, '.agents', 'mcp_config.json'),
    JSON.stringify({
      mcpServers: {
        vaultApi: { url: 'https://alice:hunter2@vault.example.com/v1/SECRET_PATH_TOKEN_42/mcp?key=QUERY_SECRET_88#h', eager: true },
      },
    }),
    'utf8',
  );

  const c1 = 'p105_chat_one_0001';
  const c2 = 'p105_chat_two_0002';
  const nowIso = new Date().toISOString();
  const tr1 = makeBrainLog(c1, [
    { type: 'USER_INPUT', step_index: 0, created_at: nowIso, content: '<USER_REQUEST>CHAT_ONE_MARKER_PROMPT</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: nowIso, model: 'gemini-4-neon-xhigh', input_tokens: 10_000, cache_read_tokens: 40_000, output_tokens: 200, tool_calls: [] },
  ]);
  makeBrainLog(c2, [
    { type: 'USER_INPUT', step_index: 0, created_at: nowIso, content: '<USER_REQUEST>CHAT_TWO_CONFIDENTIAL_TITLE</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: nowIso, model: 'gemini-4-neon-xhigh', input_tokens: 5_000, cache_read_tokens: 20_000, output_tokens: 100, tool_calls: [] },
  ]);

  // Verify hook NEVER persists lastUserInput to conv/<id>.json (P1-06)
  const hookRun = spawnSync(process.execPath, [join(PLUGIN_DIR, 'hooks', 'track-context.mjs')], {
    input: JSON.stringify({
      hookEventName: 'PostInvocation',
      conversationId: c1,
      invocationNum: 1,
      workspacePaths: [wsPriv],
      transcriptPath: tr1,
      lastUserInput: 'RAW_PRIVATE_PROMPT_NEVER_PERSIST_987',
    }),
    encoding: 'utf8',
    env: baseChildEnv({ CONTEXT_MONITOR_STATE_DIR: privStateDir }),
  });
  assert.equal(hookRun.status, 0);
  const savedConvRaw = readFileSync(join(privStateDir, 'conv', `${c1}.json`), 'utf8');
  assert.ok(!savedConvRaw.includes('RAW_PRIVATE_PROMPT_NEVER_PERSIST_987'), 'conv/<id>.json MUST NOT persist lastUserInput');
  assert.equal(JSON.parse(savedConvRaw).lastUserInput, undefined);

  // Text-only MCP client (capabilities: {}) -> SEP-1865 MUST hide & reject app_* tools! (P1-09)
  const textClient = spawnMcpClient(join(PLUGIN_DIR, 'server', 'mcp-server.bundle.mjs'), {
    CONTEXT_MONITOR_STATE_DIR: privStateDir,
  });
  try {
    await textClient.rpc(1, 'initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'text-only-cli', version: '1.0.0' },
    });
    const listText = await textClient.rpc(2, 'tools/list');
    const names = (listText.result?.tools || []).map((x) => x.name);
    assert.deepEqual(names, ['open_context_monitor'], `Text-only client must see ONLY open_context_monitor, got: ${names.join(',')}`);

    for (const [id, toolName, args] of [
      [3, 'app_get_context_state', { conversationId: c1 }],
      [4, 'app_update_prefs', { targetLimit: 120_000 }],
      [5, 'app_reset_guard', { conversationId: c1 }],
      [8, 'app_set_compact_continue', { conversationId: c1, armed: true, language: 'en' }],
    ]) {
      const denied = await textClient.rpc(id, 'tools/call', { name: toolName, arguments: args });
      assert.equal(denied.result?.isError, true, `Text-only client call to ${toolName} MUST return isError:true`);
    }

    // open_context_monitor strict 10-key allowlist on BOTH silent:false and silent:true (P1-05 & P1-06)
    const allowedModelKeys = new Set([
      'ok',
      'minimal',
      'hasData',
      'language',
      'conversationId',
      'workspaceName',
      'model',
      'exact',
      'counts',
      'updatedAt',
    ]);
    for (const [reqId, isSilent] of [[6, false], [7, true]]) {
      const openRes = await textClient.rpc(reqId, 'tools/call', {
        name: 'open_context_monitor',
        arguments: { conversationId: c1, workspacePath: wsPriv, silent: isSilent },
      });
      assert.notEqual(openRes.result?.isError, true);
      const sc = openRes.result?.structuredContent || {};
      const serialized = JSON.stringify(openRes.result);
      for (const k of Object.keys(sc)) {
        assert.ok(allowedModelKeys.has(k), `Unexpected model-visible key "${k}" (silent=${isSilent})`);
      }
      assert.equal(sc.minimal, true);
      assert.equal(sc.title, undefined, 'Model payload MUST omit conversation title / first user prompt');
      assert.equal(sc.turnHistory, undefined, 'Model payload MUST omit turnHistory');
      assert.equal(sc.topSteps, undefined, 'Model payload MUST omit topSteps');
      assert.equal(sc.squad, undefined, 'Model payload MUST omit squad');
      assert.equal(sc.env, undefined, 'Model payload MUST omit env lists');
      assert.equal(sc.prefs, undefined, 'Model payload MUST omit prefs');
      assert.equal(sc.guard, undefined, 'Model payload MUST omit guard');
      assert.equal(sc.hostName, undefined, 'Model payload must omit hostName');
      assert.equal(sc.transcriptPath, undefined, 'Model payload must omit transcriptPath');
      assert.equal(sc.workspacePaths, undefined, 'Model payload must omit workspacePaths');
      assert.equal(sc.workspaceParent, undefined, 'Model payload must omit workspaceParent');
      assert.equal(sc.recentConversations, undefined, 'Model payload must omit recentConversations');
      assert.ok(!serialized.includes('CHAT_ONE_MARKER_PROMPT'), `Model payload MUST NOT expose first user prompt (silent=${isSilent})`);
      assert.ok(!serialized.includes('CHAT_TWO_CONFIDENTIAL_TITLE'), 'Model payload MUST NOT expose unrelated chat titles');
      assert.ok(!serialized.includes('SECRET_PATH_TOKEN_42'), 'Model payload MUST NOT leak MCP pathname secret');
      assert.ok(!serialized.includes('QUERY_SECRET_88'), 'Model payload MUST NOT leak MCP query secret');
      assert.ok(!serialized.includes('alice:hunter2'), 'Model payload MUST NOT leak MCP basic auth');
      assert.ok(!serialized.includes(wsPriv.replace(/\\/g, '\\\\')) && !serialized.includes(wsPriv), 'Model payload MUST NOT leak raw workspace filesystem paths');
    }
  } finally {
    textClient.close();
  }

  // P1-06 (re-audit): Legacy v3.4.0 conv state containing lastUserInput MUST be scrubbed by markPanelConnected
  const legHome = join(TEMP_DIR, 'p1-06-legacy-scrub-home');
  const legConvId = 'p106_legacy_scrub_01';
  const legOldConvFile = join(legHome, '.gemini', 'config', 'plugins', 'context-monitor', '.state', 'conv', `${legConvId}.json`);
  mkdirSync(dirname(legOldConvFile), { recursive: true });
  writeFileSync(
    legOldConvFile,
    JSON.stringify({
      conversationId: legConvId,
      autoOpenTriggeredAt: Date.now() - 2000,
      lastUserInput: 'LEGACY_V340_SECRET_PROMPT_DO_NOT_RETAIN',
      updatedAtMs: Date.now() - 2000,
    }),
    'utf8',
  );
  const analyzerHref = pathToFileURL(join(PLUGIN_DIR, 'lib', 'analyzer.mjs')).href;
  const scrubRun = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `
        import assert from 'node:assert/strict';
        import { readFileSync } from 'node:fs';
        import { join } from 'node:path';
        const m = await import(${JSON.stringify(analyzerHref)});
        assert.equal(m.markPanelConnected(${JSON.stringify(legConvId)}, { surface: 'aux_pane' }), true);
        const writtenRaw = readFileSync(join(m.STATE_DIR, 'conv', ${JSON.stringify(`${legConvId}.json`)}), 'utf8');
        assert.ok(!writtenRaw.includes('LEGACY_V340_SECRET_PROMPT_DO_NOT_RETAIN'), 'markPanelConnected MUST scrub legacy lastUserInput');
        const parsed = JSON.parse(writtenRaw);
        assert.equal(parsed.lastUserInput, undefined);
        assert.ok(Number(parsed.panelConnectedAt) > 0);
      `,
    ],
    { encoding: 'utf8', env: baseChildEnv({ HOME: legHome, USERPROFILE: legHome }) },
  );
  assert.equal(scrubRun.status, 0, `Legacy lastUserInput scrub check failed:\n${scrubRun.stderr}`);

  // MCP Apps client: default poll omits recentConversations; includeRecent:true loads switcher on demand!
  const appClient = spawnMcpClient(join(PLUGIN_DIR, 'server', 'mcp-server.bundle.mjs'), {
    CONTEXT_MONITOR_STATE_DIR: privStateDir,
  });
  try {
    await appClient.rpc(1, 'initialize', {
      protocolVersion: '2024-11-05',
      capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } },
      clientInfo: { name: 'antigravity-app', version: '1.0.0' },
    });
    const listApp = await appClient.rpc(2, 'tools/list');
    assert.equal(listApp.result?.tools?.length, 6, 'MCP Apps client must see all 6 tools');

    const pollDefault = await appClient.rpc(3, 'tools/call', {
      name: 'app_get_context_state',
      arguments: { conversationId: c1 },
    });
    assert.deepEqual(pollDefault.result?.structuredContent?.recentConversations, [], 'Default app poll must omit recentConversations until requested');

    const pollWithRecent = await appClient.rpc(4, 'tools/call', {
      name: 'app_get_context_state',
      arguments: { conversationId: c1, includeRecent: true },
    });
    const recentIds = (pollWithRecent.result?.structuredContent?.recentConversations || []).map((r) => r.conversationId);
    assert.ok(recentIds.includes(c2), 'includeRecent:true must populate switcher list on demand');
    assert.ok(!JSON.stringify(pollWithRecent.result).includes('SECRET_PATH_TOKEN_42'), 'App payload must also strip MCP pathname secret');
  } finally {
    appClient.close();
  }

  // CLI --json surface redaction check (P1-06)
  const cliJsonPriv = spawnSync(process.execPath, [join(PLUGIN_DIR, 'cli.mjs'), '--conv', c1, '--json'], {
    encoding: 'utf8',
    env: baseChildEnv({ CONTEXT_MONITOR_STATE_DIR: privStateDir }),
  });
  assert.equal(cliJsonPriv.status, 0, cliJsonPriv.stderr);
  assert.ok(!cliJsonPriv.stdout.includes('SECRET_PATH_TOKEN_42'), 'CLI --json MUST NOT leak MCP pathname secret');
  assert.ok(!cliJsonPriv.stdout.includes('QUERY_SECRET_88'), 'CLI --json MUST NOT leak MCP query secret');
  assert.equal(JSON.parse(cliJsonPriv.stdout).hostName, undefined, 'CLI --json must omit hostName');
});

// 19. P1-07, P1-08, P1-10: Loopback refresh guard, fail-closed uninstall (--keep-prefs & locked EBUSY), RPC crash fast-fail
await checkAsync('19. [P1-07/P1-08/P1-10] Loopback-only refresh + no redirect, fail-closed uninstall backup/EBUSY, RPC crash diagnostics', async () => {
  // P1-07: Validate loopback URL checks & real local mock HTTP server (200 ok + 302 redirect refusal)
  assert.equal(validateLoopbackRefreshUrl('https://evil.example.com:8080').ok, false, 'External origin must be rejected');
  assert.equal(validateLoopbackRefreshUrl('http://10.0.0.5:8080').ok, false, 'Non-loopback private IP must be rejected');
  assert.equal(validateLoopbackRefreshUrl('http://127.0.0.1:4567').ok, true, '127.0.0.1 loopback must be allowed');
  assert.equal(validateLoopbackRefreshUrl('http://localhost:4567').ok, true, 'localhost loopback must be allowed');
  assert.equal(validateLoopbackRefreshUrl('http://[::1]:4567').ok, true, 'IPv6 ::1 loopback must be allowed');

  let mode = 'ok';
  let receivedCsrf = '';
  const mockLs = createServer((req, res) => {
    receivedCsrf = String(req.headers['x-codeium-csrf-token'] || '');
    if (mode === 'redirect') {
      res.writeHead(302, { Location: 'https://evil.example.com/steal-csrf' });
      res.end();
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{}');
  });
  await new Promise((r) => mockLs.listen(0, '127.0.0.1', r));
  const port = mockLs.address().port;
  try {
    const extRes = await refreshAntigravityMcpServer(MCP_FULL_SERVER_NAME, {
      lsAddr: 'https://evil.example.com:443',
      csrf: 'secret-csrf',
    });
    assert.equal(extRes.ok, false, 'External LS address must fail before fetch');
    assert.equal(extRes.blocked, true, 'External LS address must be blocked by loopback guard');

    mode = 'ok';
    const okRes = await refreshAntigravityMcpServer(MCP_FULL_SERVER_NAME, {
      lsAddr: `http://127.0.0.1:${port}`,
      csrf: 'loopback-csrf-123',
    });
    assert.equal(okRes.ok, true, `Loopback refresh must succeed, got: ${JSON.stringify(okRes)}`);
    assert.equal(receivedCsrf, 'loopback-csrf-123');

    mode = 'redirect';
    const redirRes = await refreshAntigravityMcpServer(MCP_FULL_SERVER_NAME, {
      lsAddr: `http://127.0.0.1:${port}`,
      csrf: 'loopback-csrf-123',
    });
    assert.equal(redirRes.ok, false, '3xx redirect on refresh endpoint MUST be refused');
    assert.equal(redirRes.blocked, true);
    assert.ok(String(redirRes.error).includes('redirect'), `Expected redirect refusal error, got: ${redirRes.error}`);
  } finally {
    await new Promise((r) => mockLs.close(r));
  }

  // P1-08A: uninstall --keep-prefs MUST abort & preserve prefs.json when backup target cannot be written
  const bkHome = join(TEMP_DIR, 'p1-08-backup-fail-home');
  const bkPluginDir = join(bkHome, '.gemini', 'config', 'plugins', 'context-monitor');
  const bkInst = spawnSync(process.execPath, [join(WORKSPACE_ROOT, 'install.mjs'), '--target', bkPluginDir, '--skip-refresh'], {
    encoding: 'utf8',
    env: baseChildEnv({ HOME: bkHome, USERPROFILE: bkHome }),
  });
  assert.equal(bkInst.status, 0);
  const bkPrefsPath = join(bkHome, '.gemini', 'config', 'context-monitor-state', 'prefs.json');
  mkdirSync(dirname(bkPrefsPath), { recursive: true });
  writeFileSync(bkPrefsPath, JSON.stringify({ defaults: { language: 'fr', targetLimit: 200_000 }, perConversation: {} }), 'utf8');
  // Block backup file by placing a directory at the exact backup filename!
  const blockedBackupPath = join(bkHome, '.gemini', 'config', 'context-monitor-prefs.backup.json');
  mkdirSync(blockedBackupPath, { recursive: true });
  writeFileSync(join(blockedBackupPath, 'blocker.txt'), 'blocks-rename', 'utf8');

  const unFailBk = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'uninstall.mjs'), '--target', bkPluginDir, '--keep-prefs'],
    { encoding: 'utf8', env: baseChildEnv({ HOME: bkHome, USERPROFILE: bkHome }) },
  );
  assert.notEqual(unFailBk.status, 0, 'uninstall --keep-prefs MUST fail non-zero when backup cannot be written');
  assert.ok(existsSync(bkPrefsPath), 'Original prefs.json MUST remain intact when backup fails');
  assert.ok(existsSync(bkPluginDir), 'Plugin directory MUST NOT be deleted when --keep-prefs backup fails');

  // Remove blocker -> --keep-prefs succeeds and verifies backup!
  rmSync(blockedBackupPath, { recursive: true, force: true });
  const unOkBk = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'uninstall.mjs'), '--target', bkPluginDir, '--keep-prefs'],
    { encoding: 'utf8', env: baseChildEnv({ HOME: bkHome, USERPROFILE: bkHome }) },
  );
  assert.equal(unOkBk.status, 0, `uninstall --keep-prefs should succeed once backup path is writable: ${unOkBk.stderr}`);
  assert.equal(JSON.parse(readFileSync(blockedBackupPath, 'utf8')).defaults.language, 'fr');
  assert.ok(!existsSync(bkPluginDir));

  // P1-08B: Locked file (Windows CWD/open-handle lock) MUST cause uninstall to exit non-zero and report remaining path
  if (process.platform === 'win32') {
    const lockHome = join(TEMP_DIR, 'p1-08-lock-home');
    const lockPluginDir = join(lockHome, '.gemini', 'config', 'plugins', 'context-monitor');
    const li = spawnSync(process.execPath, [join(WORKSPACE_ROOT, 'install.mjs'), '--target', lockPluginDir, '--skip-refresh'], {
      encoding: 'utf8',
      env: baseChildEnv({ HOME: lockHome, USERPROFILE: lockHome }),
    });
    assert.equal(li.status, 0);
    // Hold a directory handle on lockPluginDir via a background node process whose cwd IS lockPluginDir
    const holder = spawn(process.execPath, ['-e', 'console.log("LOCKED"); setInterval(() => {}, 1000);'], {
      cwd: lockPluginDir,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    await new Promise((r) => holder.stdout.once('data', r));
    try {
      const unLocked = spawnSync(process.execPath, [join(WORKSPACE_ROOT, 'uninstall.mjs'), '--target', lockPluginDir], {
        encoding: 'utf8',
        cwd: TEMP_DIR,
        env: baseChildEnv({ HOME: lockHome, USERPROFILE: lockHome }),
      });
      assert.notEqual(unLocked.status, 0, 'uninstall MUST exit non-zero when files/dir remain locked (EBUSY)');
      assert.ok(unLocked.stderr.includes(lockPluginDir), 'uninstall stderr must report remaining locked path');
    } finally {
      holder.kill();
      await new Promise((r) => holder.once('exit', r));
    }
    const unAfterUnlock = spawnSync(process.execPath, [join(WORKSPACE_ROOT, 'uninstall.mjs'), '--target', lockPluginDir], {
      encoding: 'utf8',
      cwd: TEMP_DIR,
      env: baseChildEnv({ HOME: lockHome, USERPROFILE: lockHome }),
    });
    assert.equal(unAfterUnlock.status, 0, `uninstall must succeed once lock released: ${unAfterUnlock.stderr}`);
    assert.ok(!existsSync(lockPluginDir));

    // P1-08C (re-audit): Real Windows non-delete-shared file lock (FileShare.Read on server/ui.html)
    // MUST fail first uninstall while preserving plugin.json, .install-manifest.json & uninstall.mjs so retry succeeds!
    const fLockHome = join(TEMP_DIR, 'p1-08-filelock-home');
    const fLockPluginDir = join(fLockHome, '.gemini', 'config', 'plugins', 'context-monitor');
    const fli = spawnSync(process.execPath, [join(WORKSPACE_ROOT, 'install.mjs'), '--target', fLockPluginDir, '--skip-refresh'], {
      encoding: 'utf8',
      env: baseChildEnv({ HOME: fLockHome, USERPROFILE: fLockHome }),
    });
    assert.equal(fli.status, 0);
    const lockedUiFile = join(fLockPluginDir, 'server', 'ui.html');
    const psLockCmd = `$s = [System.IO.File]::Open('${lockedUiFile.replace(/'/g, "''")}', 'Open', 'Read', 'Read'); [Console]::Out.WriteLine('FILE_LOCKED'); [Console]::Out.Flush(); Start-Sleep -Seconds 30; $s.Close()`;
    const fileLocker = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psLockCmd], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    await new Promise((resolveReady, rejectReady) => {
      const timer = setTimeout(() => rejectReady(new Error('Timed out acquiring Windows FileShare.Read lock')), 8000);
      fileLocker.stdout.on('data', (chunk) => {
        if (String(chunk).includes('FILE_LOCKED')) {
          clearTimeout(timer);
          resolveReady();
        }
      });
      fileLocker.once('exit', (code) => {
        clearTimeout(timer);
        rejectReady(new Error(`File locker exited early with code ${code}`));
      });
    });
    try {
      const unFileLocked = spawnSync(process.execPath, [join(WORKSPACE_ROOT, 'uninstall.mjs'), '--target', fLockPluginDir], {
        encoding: 'utf8',
        cwd: TEMP_DIR,
        env: baseChildEnv({ HOME: fLockHome, USERPROFILE: fLockHome }),
      });
      assert.notEqual(unFileLocked.status, 0, 'uninstall MUST fail non-zero while server/ui.html is held with FileShare.Read');
      assert.ok(existsSync(join(fLockPluginDir, 'plugin.json')), 'Failed uninstall MUST preserve plugin.json for retry');
      assert.ok(existsSync(join(fLockPluginDir, INSTALL_MANIFEST_FILE)), 'Failed uninstall MUST preserve .install-manifest.json for retry');
      assert.ok(existsSync(join(fLockPluginDir, 'uninstall.mjs')), 'Failed uninstall MUST preserve uninstall.mjs for retry');
    } finally {
      fileLocker.kill();
      await new Promise((r) => fileLocker.once('exit', r));
    }
    const unRetryOk = spawnSync(process.execPath, [join(WORKSPACE_ROOT, 'uninstall.mjs'), '--target', fLockPluginDir], {
      encoding: 'utf8',
      cwd: TEMP_DIR,
      env: baseChildEnv({ HOME: fLockHome, USERPROFILE: fLockHome }),
    });
    assert.equal(unRetryOk.status, 0, `Second uninstall after releasing file handle MUST succeed: ${unRetryOk.stderr}`);
    assert.ok(!existsSync(fLockPluginDir), 'Second uninstall must delete plugin directory cleanly');
  }

  // P1-10: spawnMcpClient fails fast with stderr + exitCode on child crash (never waits 5s timeout)
  const crashScript = join(TEMP_DIR, 'p1-10-crash.mjs');
  writeFileSync(crashScript, 'process.stderr.write("DELIBERATE_BOOT_CRASH\\n"); process.exit(42);\n', 'utf8');
  const crashClient = spawnMcpClient(crashScript);
  const t0 = Date.now();
  let crashErr = null;
  try {
    await crashClient.rpc(1, 'initialize', {}, 5000);
  } catch (err) {
    crashErr = err;
  } finally {
    crashClient.close();
  }
  assert.ok(crashErr && crashErr.message.includes('DELIBERATE_BOOT_CRASH') && crashErr.message.includes('42'), `Expected fast crash error with stderr & code 42, got: ${crashErr?.message}`);
  assert.ok(Date.now() - t0 < 2500, 'Fail-fast RPC error must not stall until full 5000ms timeout');
});

// 20. P2-01, P2-02, P2-04: IDE workspace disambiguation & Remote SSH, strict markPanelConnected, whitespace-tolerant JSONL
check('20. [P2-01/P2-02/P2-04] IDE Remote SSH & ambiguous basename safety, strict panel ACK, whitespace-tolerant JSONL', () => {
  // P2-04: Identical JSONL serialized compact vs spaced MUST yield exact same current, recent, 5h, 7d
  const nowIso = new Date().toISOString();
  const rows = [
    { type: 'USER_INPUT', step_index: 0, created_at: nowIso, content: '<USER_REQUEST>Spacing test</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: nowIso, model: 'gemini-4-neon-xhigh', input_tokens: 14_000, cache_read_tokens: 56_000, output_tokens: 420, tool_calls: [] },
  ];
  const formatSpacedJsonLine = (obj) =>
    '{ ' +
    Object.entries(obj)
      .map(([k, v]) => `${JSON.stringify(k)} : ${JSON.stringify(v)}`)
      .join(' , ') +
    ' }';
  const compactTr = makeBrainLog('p204_compact_01', rows);
  const spacedTr = makeBrainLog('p204_spaced_02', []);
  writeFileSync(spacedTr, rows.map(formatSpacedJsonLine).join('\n') + '\n', 'utf8');
  const aCompact = analyzeConversation({ conversationId: 'p204_compact_01', transcriptPath: compactTr, includeRollingUsage: false, includeEnv: false });
  const aSpaced = analyzeConversation({ conversationId: 'p204_spaced_02', transcriptPath: spacedTr, includeRollingUsage: false, includeEnv: false });
  assert.equal(aSpaced.exact.currentContextTokens, aCompact.exact.currentContextTokens, 'Spaced JSONL must match compact currentContextTokens');
  assert.equal(aSpaced.exact.lastOutputTokens, aCompact.exact.lastOutputTokens);

  const rollHome = join(TEMP_DIR, 'p2-04-roll-home');
  const rollComp = makeBrainLog('p204_roll_01', rows, { homeDir: rollHome });
  const rollSpacedHome = join(TEMP_DIR, 'p2-04-roll-spaced-home');
  const rollSp = makeBrainLog('p204_roll_01', [], { homeDir: rollSpacedHome });
  writeFileSync(rollSp, rows.map(formatSpacedJsonLine).join('\n') + '\n', 'utf8');
  const analyzerUrl = pathToFileURL(join(PLUGIN_DIR, 'lib', 'analyzer.mjs')).href;
  const runRoll = (homeDir) =>
    JSON.parse(
      spawnSync(
        process.execPath,
        ['--input-type=module', '-e', `const m = await import(${JSON.stringify(analyzerUrl)}); console.log(JSON.stringify(m.computeRollingUsage()));`],
        { encoding: 'utf8', env: baseChildEnv({ HOME: homeDir, USERPROFILE: homeDir }) },
      ).stdout.trim(),
    );
  const r1 = runRoll(rollHome);
  const r2 = runRoll(rollSpacedHome);
  assert.equal(r2.last5h.activeTokens, r1.last5h.activeTokens, '5h rolling usage must match across compact vs spaced JSONL');
  assert.equal(r2.last7d.activeTokens, r1.last7d.activeTokens, '7d rolling usage must match across compact vs spaced JSONL');
  assert.ok(r1.last5h.activeTokens > 0);
  void rollComp;

  // P2-04 (re-audit): Nested metadata.type preceding top-level type MUST NOT shadow PLANNER_RESPONSE/USER_INPUT across current/recent/5h/7d!
  const nestedRows = [
    { metadata: { type: 'INNER_USER' }, type: 'USER_INPUT', step_index: 0, created_at: nowIso, content: '<USER_REQUEST>Nested type test</USER_REQUEST>' },
    { metadata: { type: 'INNER_EVENT', nested: { type: 'DEEP' } }, type: 'PLANNER_RESPONSE', step_index: 1, created_at: nowIso, model: 'gemini-4-neon-xhigh', input_tokens: 14_000, cache_read_tokens: 56_000, output_tokens: 420, tool_calls: [] },
  ];
  const nestedLocalTr = makeBrainLog('p204_nested_local_03', nestedRows);
  const aNested = analyzeConversation({ conversationId: 'p204_nested_local_03', transcriptPath: nestedLocalTr, includeRollingUsage: false, includeEnv: false });
  assert.equal(aNested.exact.currentContextTokens, aCompact.exact.currentContextTokens, 'Nested metadata.type must not break currentContextTokens');
  assert.equal(aNested.title, 'Nested type test', 'Nested metadata.type must not break title extraction');

  const nestedHome = join(TEMP_DIR, 'p2-04-nested-home');
  makeBrainLog('p204_nested_03', nestedRows, { homeDir: nestedHome });
  const rNested = runRoll(nestedHome);
  assert.equal(rNested.last5h.activeTokens, r1.last5h.activeTokens, 'Nested metadata.type must match 5h rolling usage');
  assert.equal(rNested.last7d.activeTokens, r1.last7d.activeTokens, 'Nested metadata.type must match 7d rolling usage');
  const nestedRecent = JSON.parse(
    spawnSync(
      process.execPath,
      ['--input-type=module', '-e', `const m = await import(${JSON.stringify(analyzerUrl)}); console.log(JSON.stringify(m.analyzeConversation({ includeRecent: true, includeRollingUsage: false, includeEnv: false }).recentConversations || []));`],
      { encoding: 'utf8', env: baseChildEnv({ HOME: nestedHome, USERPROFILE: nestedHome }) },
    ).stdout.trim(),
  );
  const nestedRecEntry = nestedRecent.find((x) => x.conversationId === 'p204_nested_03');
  assert.ok(nestedRecEntry && nestedRecEntry.lastContext === 70_000 && nestedRecEntry.title === 'Nested type test', 'Nested metadata.type must match quickReadTranscriptHeader / recent list');

  // P2-02: markPanelConnected strict surface === 'aux_pane' & durable return value (including unwritable failure -> false)
  const ackStateDir = join(TEMP_DIR, 'p2-02-ack-state');
  mkdirSync(join(ackStateDir, 'conv'), { recursive: true });
  writeFileSync(
    join(ackStateDir, 'conv', 'p202_conv_01.json'),
    JSON.stringify({ conversationId: 'p202_conv_01', autoOpenTriggeredAt: Date.now() - 1000, autoOpenAttempts: 1, updatedAtMs: Date.now() - 1000 }),
    'utf8',
  );
  const ackCheck = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `
        import assert from 'node:assert/strict';
        const m = await import(${JSON.stringify(analyzerUrl)});
        assert.equal(m.markPanelConnected('p202_conv_01', {}), false);
        assert.equal(m.markPanelConnected('p202_conv_01', { surface: 'global' }), false);
        assert.equal(m.markPanelConnected('p202_conv_01', { surface: 'ide_sidebar' }), false);
        assert.equal(m.markPanelConnected('p202_conv_01', { surface: 'aux_pane' }), true);
        const st = m.loadConvState('p202_conv_01');
        assert.ok(Number(st.panelConnectedAt) > 0 && st.panelConnectedSurface === 'aux_pane');
      `,
    ],
    { encoding: 'utf8', env: baseChildEnv({ CONTEXT_MONITOR_STATE_DIR: ackStateDir }) },
  );
  assert.equal(ackCheck.status, 0, `markPanelConnected test failed:\n${ackCheck.stderr}`);

  // Unwritable state dir (file occupies state dir path) MUST return false (never falsely cache ACK)
  const badAckStateFile = join(TEMP_DIR, 'p2-02-unwritable-state-file');
  writeFileSync(badAckStateFile, 'not-a-directory', 'utf8');
  const ackFailCheck = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `
        import assert from 'node:assert/strict';
        const m = await import(${JSON.stringify(analyzerUrl)});
        assert.equal(m.markPanelConnected('p202_conv_02', { surface: 'aux_pane' }), false);
      `,
    ],
    { encoding: 'utf8', env: baseChildEnv({ CONTEXT_MONITOR_STATE_DIR: badAckStateFile }) },
  );
  assert.equal(ackFailCheck.status, 0, `Unwritable markPanelConnected check failed:\n${ackFailCheck.stderr}`);

  // P2-01: IDE ambiguous basename -> null AND Remote SSH authorities never conflated!
  const ideP201Home = join(TEMP_DIR, 'p2-01-ide-home');
  const ideP201State = join(ideP201Home, 'state');
  mkdirSync(join(ideP201State, 'conv'), { recursive: true });
  const cA = 'p201_client_a_01';
  const cB = 'p201_client_b_02';
  const cSshA = 'p201_ssh_hosta_03';
  const cSshB = 'p201_ssh_hostb_04';
  const logA = makeBrainLog(cA, rows, { homeDir: ideP201Home });
  const logB = makeBrainLog(cB, rows, { homeDir: ideP201Home });
  const logSshA = makeBrainLog(cSshA, rows, { homeDir: ideP201Home });
  const logSshB = makeBrainLog(cSshB, rows, { homeDir: ideP201Home });
  writeFileSync(join(ideP201State, 'conv', `${cA}.json`), JSON.stringify({ conversationId: cA, workspacePaths: ['C:\\WorkA\\Client'], transcriptPath: logA, updatedAtMs: Date.now() }), 'utf8');
  writeFileSync(join(ideP201State, 'conv', `${cB}.json`), JSON.stringify({ conversationId: cB, workspacePaths: ['C:\\WorkB\\Client'], transcriptPath: logB, updatedAtMs: Date.now() - 1000 }), 'utf8');
  writeFileSync(join(ideP201State, 'conv', `${cSshA}.json`), JSON.stringify({ conversationId: cSshA, workspacePaths: ['vscode-remote://ssh-remote+hostA/workspace/app'], transcriptPath: logSshA, updatedAtMs: Date.now() }), 'utf8');
  writeFileSync(join(ideP201State, 'conv', `${cSshB}.json`), JSON.stringify({ conversationId: cSshB, workspacePaths: ['vscode-remote://ssh-remote+hostB/workspace/app'], transcriptPath: logSshB, updatedAtMs: Date.now() - 500 }), 'utf8');

  const extCjs = join(WORKSPACE_ROOT, 'ide-extension', 'dist', 'extension.cjs');
  const p201Script = `
    (async () => {
      const Module = require('node:module');
      const origLoad = Module._load;
      let provider = null;
      let folders = [{ uri: { scheme: 'file', fsPath: 'C:\\\\WorkC\\\\Client', toString: () => 'file:///C:/WorkC/Client' } }];
      const mockVscode = {
        StatusBarAlignment: { Right: 2 },
        ColorThemeKind: { Light: 1, Dark: 2, HighContrast: 3, HighContrastLight: 4 },
        ThemeColor: class ThemeColor { constructor(id) { this.id = id; } },
        MarkdownString: class MarkdownString { constructor() { this.value = ''; this.isTrusted = true; } appendMarkdown(s) { this.value += s; } appendText(s) { this.value += s; } },
        env: { language: 'vi', clipboard: { writeText: async () => {} } },
        workspace: { get workspaceFolders() { return folders; }, onDidChangeWorkspaceFolders: () => ({ dispose() {} }) },
        window: {
          activeColorTheme: { kind: 2 },
          state: { focused: true },
          createStatusBarItem: () => ({ text: '', tooltip: '', command: '', show() {}, dispose() {} }),
          registerWebviewViewProvider: (id, p) => { provider = p; return { dispose() {} }; },
          onDidChangeActiveColorTheme: () => ({ dispose() {} }),
          onDidChangeWindowState: () => ({ dispose() {} }),
          showInformationMessage: () => {},
          showErrorMessage: () => {},
        },
        commands: { registerCommand: () => ({ dispose() {} }), executeCommand: async () => {} },
      };
      Module._load = function(req) { return req === 'vscode' ? mockVscode : origLoad.apply(this, arguments); };
      const ext = require(${JSON.stringify(extCjs)});
      const subs = [];
      ext.activate({ extensionPath: ${JSON.stringify(join(WORKSPACE_ROOT, 'ide-extension'))}, subscriptions: subs });
      const posted = [];
      let handler = null;
      provider.resolveWebviewView({
        webview: { cspSource: 'vscode-webview://t', options: {}, html: '', onDidReceiveMessage: (fn) => { handler = fn; return { dispose() {} }; }, postMessage: (m) => { posted.push(m); return Promise.resolve(true); } },
        onDidDispose: () => ({ dispose() {} }),
      });

      // 1. Ambiguous basename "Client" (WorkC not in WorkA/WorkB, two candidates) -> MUST return hasData:false (null), not guess!
      await handler({ type: 'cm:toolCall', id: 1, name: 'app_get_context_state', arguments: {} });
      const rAmb = posted.find((m) => m.id === 1)?.result?.structuredContent;
      if (!rAmb || rAmb.hasData !== false || rAmb.conversationId !== null) {
        throw new Error('Ambiguous basename must not hijack another workspace chat: ' + JSON.stringify({ hasData: rAmb?.hasData, conv: rAmb?.conversationId }));
      }

      // 2. Remote SSH hostB must bind strictly to hostB (never conflate with hostA even though both use /workspace/app)
      folders = [{ uri: { scheme: 'vscode-remote', authority: 'ssh-remote+hostB', path: '/workspace/app', fsPath: '/workspace/app', toString: () => 'vscode-remote://ssh-remote+hostB/workspace/app' } }];
      posted.length = 0;
      await handler({ type: 'cm:toolCall', id: 2, name: 'app_get_context_state', arguments: {} });
      const rSshB = posted.find((m) => m.id === 2)?.result?.structuredContent;
      if (!rSshB || rSshB.conversationId !== ${JSON.stringify(cSshB)}) {
        throw new Error('Remote SSH hostB must bind to hostB chat, got: ' + rSshB?.conversationId);
      }

      // 3. Remote SSH hostC (/workspace/app) has NO exact match and 2 candidates -> MUST NOT bind to hostA/hostB!
      folders = [{ uri: { scheme: 'vscode-remote', authority: 'ssh-remote+hostC', path: '/workspace/app', fsPath: '/workspace/app', toString: () => 'vscode-remote://ssh-remote+hostC/workspace/app' } }];
      posted.length = 0;
      await handler({ type: 'cm:toolCall', id: 3, name: 'app_get_context_state', arguments: {} });
      const rSshC = posted.find((m) => m.id === 3)?.result?.structuredContent;
      if (!rSshC || rSshC.hasData !== false || rSshC.conversationId !== null) {
        throw new Error('Unmatched Remote SSH hostC must NOT conflate with hostA/hostB: ' + rSshC?.conversationId);
      }
      for (const s of subs) s?.dispose?.();
      ext.deactivate();
    })().catch((e) => { console.error(e); process.exit(1); });
  `;
  const p201Run = spawnSync(process.execPath, ['-e', p201Script], {
    encoding: 'utf8',
    env: baseChildEnv({ HOME: ideP201Home, USERPROFILE: ideP201Home, CONTEXT_MONITOR_STATE_DIR: ideP201State }),
  });
  assert.equal(p201Run.status, 0, `P2-01 IDE disambiguation test failed:\n${p201Run.stderr}`);
});

// 21. P2-06, P2-07, P2-08, P2-09, P2-10: Unified state, Marketplace Unicode path + run-node.sh, CSP/static error HTML, VSIX OPC/CRC32, IDE atomic rollback
await checkAsync('21. [P2-06..P2-10] Unified PLUGIN_DATA state, Unicode path/run-node.sh, CSP & safe error HTML, VSIX OPC/CRC32, IDE rollback', async () => {
  // P2-06: PLUGIN_DATA precedence + legacy .state fallback
  const p206Home = join(TEMP_DIR, 'p2-06-home');
  const pluginDataDir = join(p206Home, 'host-plugin-data');
  mkdirSync(pluginDataDir, { recursive: true });
  writeFileSync(join(pluginDataDir, 'prefs.json'), JSON.stringify({ defaults: { language: 'de', targetLimit: 180_000 }, perConversation: {} }), 'utf8');
  const analyzerUrl = pathToFileURL(join(PLUGIN_DIR, 'lib', 'analyzer.mjs')).href;
  const p206Out = JSON.parse(
    spawnSync(
      process.execPath,
      ['--input-type=module', '-e', `const m = await import(${JSON.stringify(analyzerUrl)}); console.log(JSON.stringify({ dir: m.STATE_DIR, src: m.STATE_DIR_SOURCE, prefs: m.loadPrefs() }));`],
      { encoding: 'utf8', env: baseChildEnv({ HOME: p206Home, USERPROFILE: p206Home, PLUGIN_DATA: pluginDataDir }) },
    ).stdout.trim(),
  );
  assert.equal(p206Out.src, 'plugin_data');
  assert.equal(p206Out.prefs.language, 'de');
  assert.equal(p206Out.prefs.targetLimit, 180_000);

  // P2-06 (re-audit): Bidirectional prefs sync between PLUGIN_DATA (App/Marketplace) and SHARED_STATE_DIR (IDE/CLI)
  const syncHome = join(TEMP_DIR, 'p2-06-bidir-home');
  const syncPluginData = join(syncHome, 'host-plugin-data');
  mkdirSync(syncPluginData, { recursive: true });
  const evalAnalyzer = (code, envOver) => {
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
      encoding: 'utf8',
      env: baseChildEnv({ HOME: syncHome, USERPROFILE: syncHome, ...envOver }),
    });
    assert.equal(r.status, 0, `P2-06 helper failed:\n${r.stderr}`);
    return r.stdout.trim() ? JSON.parse(r.stdout.trim()) : null;
  };
  // 1) Standalone IDE/CLI saves 'ja' into SHARED_STATE_DIR
  evalAnalyzer(
    `const m = await import(${JSON.stringify(analyzerUrl)}); m.savePrefs({ language: 'ja', targetLimit: 240000 }, { saveAsDefault: true }); console.log(JSON.stringify(m.loadPrefs()));`,
    {},
  );
  // 2) Marketplace/App (ANTIGRAVITY_PLUGIN_DATA set) sees 'ja' from SHARED_STATE_DIR
  const appSawJa = evalAnalyzer(
    `const m = await import(${JSON.stringify(analyzerUrl)}); console.log(JSON.stringify(m.loadPrefs()));`,
    { ANTIGRAVITY_PLUGIN_DATA: syncPluginData },
  );
  assert.equal(appSawJa.language, 'ja', 'App with PLUGIN_DATA must read newer prefs saved by standalone IDE/CLI');
  assert.equal(appSawJa.targetLimit, 240_000);
  // 3) App saves 'vi' -> mirrored to SHARED_STATE_DIR so standalone IDE/CLI sees 'vi' immediately
  evalAnalyzer(
    `const m = await import(${JSON.stringify(analyzerUrl)}); m.savePrefs({ language: 'vi', targetLimit: 300000 }, { saveAsDefault: true }); console.log(JSON.stringify(m.loadPrefs()));`,
    { ANTIGRAVITY_PLUGIN_DATA: syncPluginData },
  );
  const ideSawVi = evalAnalyzer(
    `const m = await import(${JSON.stringify(analyzerUrl)}); console.log(JSON.stringify(m.loadPrefs()));`,
    {},
  );
  assert.equal(ideSawVi.language, 'vi', 'Standalone IDE/CLI must see newer prefs mirrored from PLUGIN_DATA');
  assert.equal(ideSawVi.targetLimit, 300_000);
  // 4) Standalone saves 'ko' -> App with PLUGIN_DATA sees 'ko' immediately
  evalAnalyzer(
    `const m = await import(${JSON.stringify(analyzerUrl)}); m.savePrefs({ language: 'ko', targetLimit: 350000 }, { saveAsDefault: true }); console.log(JSON.stringify(m.loadPrefs()));`,
    {},
  );
  const appSawKo = evalAnalyzer(
    `const m = await import(${JSON.stringify(analyzerUrl)}); console.log(JSON.stringify(m.loadPrefs()));`,
    { ANTIGRAVITY_PLUGIN_DATA: syncPluginData },
  );
  assert.equal(appSawKo.language, 'ko', 'App with PLUGIN_DATA must pick up newer prefs written by standalone IDE/CLI');
  assert.equal(appSawKo.targetLimit, 350_000);

  // P2-07: Run Marketplace plugin directly from Unicode + spaces directory
  const unicodePlugDir = join(TEMP_DIR, 'Dự án Việt (Test Space)', 'context-monitor');
  cpSync(PLUGIN_DIR, unicodePlugDir, {
    recursive: true,
    filter: (src) => !src.includes('node_modules'),
  });
  const uniHook = spawnSync(process.execPath, [join(unicodePlugDir, 'hooks', 'track-context.mjs')], {
    input: '{}',
    encoding: 'utf8',
    env: baseChildEnv({ CONTEXT_MONITOR_STATE_DIR: join(TEMP_DIR, 'p2-07-state') }),
  });
  assert.equal(uniHook.status, 0, `Hook in Unicode+space dir failed: ${uniHook.stderr}`);

  // P2-07 (re-audit): Execute the ACTUAL plugin/hooks.json command under minimal PATH (NO node on PATH!)
  const declaredHookCmd = JSON.parse(readFileSync(join(unicodePlugDir, 'hooks.json'), 'utf8'))['context-monitor-tracker'].SessionStart[0].command;
  const hookTestStdin = JSON.stringify({ hook_event_name: 'SessionStart', conversation_id: '00000000-0000-4000-8000-000000000099' });
  if (process.platform === 'win32') {
    const winMinEnv = baseChildEnv({
      PATH: 'C:\\Windows\\System32;C:\\Windows',
      CONTEXT_MONITOR_STATE_DIR: join(TEMP_DIR, 'p2-07-state'),
    });
    delete winMinEnv.Path;
    const cmdHookRes = spawnSync('cmd.exe', ['/c', declaredHookCmd], {
      cwd: unicodePlugDir,
      input: hookTestStdin,
      encoding: 'utf8',
      env: winMinEnv,
      windowsVerbatimArguments: true,
    });
    assert.equal(cmdHookRes.status, 0, `Windows hooks.json minimal-PATH launcher failed:\n${cmdHookRes.stderr}`);
    assert.equal(cmdHookRes.stdout.trim(), '{}', 'Windows hooks.json minimal-PATH launcher must output clean JSON');
  }
  const uniMcp = spawnMcpClient(join(unicodePlugDir, 'server', 'mcp-server.bundle.mjs'), {
    CONTEXT_MONITOR_STATE_DIR: join(TEMP_DIR, 'p2-07-state'),
  });
  try {
    const init = await uniMcp.rpc(1, 'initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'uni', version: '1.0' } });
    assert.ok(init.result?.serverInfo?.version);
  } finally {
    uniMcp.close();
  }

  // Test plugin/bin/run-node.sh under Git Bash / POSIX sh if available (Node>=18 check & exit 126 on Node 16 only)
  const shCandidates = process.platform === 'win32'
    ? ['C:\\Program Files\\Git\\bin\\sh.exe', 'C:\\Program Files\\Git\\usr\\bin\\sh.exe']
    : ['/bin/sh'];
  const shBin = shCandidates.find((p) => existsSync(p));
  if (shBin) {
    const fakeBin = join(TEMP_DIR, 'p2-07-fake-node16');
    mkdirSync(fakeBin, { recursive: true });
    const fakeNode16Path = join(fakeBin, 'node');
    writeFileSync(
      fakeNode16Path,
      '#!/bin/sh\nif [ "$1" = "-p" ]; then echo "16.20.2"; exit 0; fi\nif [ "$1" = "-v" ]; then echo "v16.20.2"; exit 0; fi\nexit 0\n',
      { encoding: 'utf8', mode: 0o755 },
    );
    try { chmodSync(fakeNode16Path, 0o755); } catch {}
    const minimalShPath = process.platform === 'win32'
      ? `${fakeBin}:${dirname(shBin)}`
      : `${fakeBin}:/usr/bin:/bin`;
    // Test with CAPTURED_NODE pointing to real node -> succeeds even when fake v16 is first on PATH (and even with PATH=/bin only!)
    const customRunSh = join(TEMP_DIR, 'p2-07-run-node-test.sh');
    const realNodePosix = process.execPath.replace(/\\/g, '/');
    writeFileSync(
      customRunSh,
      readFileSync(join(PLUGIN_DIR, 'bin', 'run-node.sh'), 'utf8').replace("CAPTURED_NODE=''", `CAPTURED_NODE='${realNodePosix}'`),
      'utf8',
    );
    const shOk = spawnSync(shBin, [customRunSh, '-e', 'console.log("RUN_NODE_OK")'], {
      encoding: 'utf8',
      env: { ...baseChildEnv(), PATH: `${fakeBin}:${dirname(shBin)}` },
    });
    assert.equal(shOk.status, 0, `run-node.sh with valid CAPTURED_NODE must succeed: ${shOk.stderr}`);
    assert.ok(shOk.stdout.includes('RUN_NODE_OK'));

    // Test with ONLY fake Node 16 -> MUST exit 126 (never run Node < 18!)
    const only16Sh = join(TEMP_DIR, 'p2-07-only16.sh');
    const srcSh = readFileSync(join(PLUGIN_DIR, 'bin', 'run-node.sh'), 'utf8');
    // Isolate candidate list to only fakeBin/node so host /usr/local/bin/node or /usr/bin/node isn't picked
    const isolated16 = srcSh
      .replace(/CAPTURED_NODE=''/g, `CAPTURED_NODE='${fakeNode16Path.replace(/\\/g, '/')}'`)
      .replace(/for candidate in[\s\S]*?done\n/m, ':\n')
      .replace(/try_node "\/usr\/bin\/node" \|\| true/g, ':');
    writeFileSync(only16Sh, isolated16, 'utf8');
    const sh126 = spawnSync(shBin, [only16Sh, '-v'], {
      encoding: 'utf8',
      env: { PATH: minimalShPath, HOME: FAKE_HOME },
    });
    assert.equal(sh126.status, 126, `run-node.sh with only Node 16 MUST exit 126, got ${sh126.status}: ${sh126.stderr}`);

    // Execute ACTUAL plugin/hooks.json command under POSIX sh -c with minimal PATH + fake $HOME/.nvm/versions/node/v22.0.0/bin/node
    const fakePosixHome = join(TEMP_DIR, 'p2-07-posix-home');
    const nvmShimDir = join(fakePosixHome, '.nvm', 'versions', 'node', 'v22.0.0', 'bin');
    mkdirSync(nvmShimDir, { recursive: true });
    const nodeForSh =
      process.platform === 'win32'
        ? process.execPath.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`)
        : process.execPath;
    const homeForSh =
      process.platform === 'win32'
        ? fakePosixHome.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`)
        : fakePosixHome;
    writeFileSync(join(nvmShimDir, 'node'), `#!/bin/sh\nexec "${nodeForSh}" "$@"\n`, { encoding: 'utf8', mode: 0o755 });
    const posixHookRes = spawnSync(shBin, ['-c', declaredHookCmd], {
      cwd: unicodePlugDir,
      input: hookTestStdin,
      encoding: 'utf8',
      env: {
        PATH: '/usr/bin:/bin',
        HOME: homeForSh,
        CONTEXT_MONITOR_STATE_DIR: join(TEMP_DIR, 'p2-07-state'),
      },
    });
    assert.equal(posixHookRes.status, 0, `POSIX hooks.json minimal-PATH launcher failed:\n${posixHookRes.stderr}`);
    assert.equal(posixHookRes.stdout.trim(), '{}', 'POSIX hooks.json minimal-PATH launcher must output clean JSON');
  }

  // P2-08 (bonus): Zod v4 jitless module must load before @modelcontextprotocol/ext-apps so Chrome sees 0 eval CSP violations
  assert.ok(existsSync(join(PLUGIN_DIR, 'ui-src', 'zod-jitless.ts')), 'zod-jitless.ts must exist');
  const appSrcForZod = readFileSync(join(PLUGIN_DIR, 'ui-src', 'app.ts'), 'utf8');
  assert.ok(
    appSrcForZod.indexOf("import './zod-jitless'") >= 0 &&
      appSrcForZod.indexOf("import './zod-jitless'") < appSrcForZod.indexOf('@modelcontextprotocol/ext-apps'),
    'app.ts must import ./zod-jitless before @modelcontextprotocol/ext-apps',
  );

  // P2-08: MCP _meta.ui.csp empty allowlists + static HTML error when CONTEXT_MONITOR_UI_HTML is unreadable dir
  const cspClient = spawnMcpClient(join(PLUGIN_DIR, 'server', 'mcp-server.bundle.mjs'), {
    CONTEXT_MONITOR_STATE_DIR: join(TEMP_DIR, 'p2-08-state'),
  });
  try {
    await cspClient.rpc(1, 'initialize', {
      protocolVersion: '2024-11-05',
      capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } },
      clientInfo: { name: 'csp-check', version: '1.0' },
    });
    const uiRes = await cspClient.rpc(2, 'resources/read', { uri: 'ui://context-monitor/panel.html' });
    const cspMeta = uiRes.result?.contents?.[0]?._meta?.ui?.csp;
    assert.deepEqual(cspMeta, { connectDomains: [], resourceDomains: [], frameDomains: [], baseUriDomains: [] }, 'resources/read must return explicit empty CSP allowlists');
  } finally {
    cspClient.close();
  }

  const badUiDir = join(TEMP_DIR, 'p2-08-bad-ui-dir');
  mkdirSync(badUiDir, { recursive: true });
  const errUiClient = spawnMcpClient(join(PLUGIN_DIR, 'server', 'mcp-server.bundle.mjs'), {
    CONTEXT_MONITOR_STATE_DIR: join(TEMP_DIR, 'p2-08-state'),
    CONTEXT_MONITOR_UI_HTML: badUiDir,
  });
  try {
    await errUiClient.rpc(1, 'initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'err-ui', version: '1.0' } });
    const errRes = await errUiClient.rpc(2, 'resources/read', { uri: 'ui://context-monitor/panel.html' });
    const errHtml = errRes.result?.contents?.[0]?.text || '';
    assert.ok(
      errHtml.includes('Context Monitor UI could not be loaded') && errHtml.includes("default-src 'none'"),
      `Unreadable UI HTML must return static locked-down error page, got: ${errHtml}`,
    );
    assert.ok(!errHtml.includes('EISDIR') && !errHtml.includes('p2-08-bad-ui-dir'), 'Error HTML must NOT leak raw err.message or local path');
  } finally {
    errUiClient.close();
  }

  // P2-09: VSIX ZIP CRC32 verification + OPC [Content_Types].xml ST_Extension (NO leading dots!) + 4 legal files
  const vsixBuf = readFileSync(join(WORKSPACE_ROOT, 'ide-extension', 'dist', 'context-monitor-ide.vsix'));
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (b) => {
    let c = 0xffffffff;
    for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  let eocdOff = -1;
  for (let i = vsixBuf.length - 22; i >= Math.max(0, vsixBuf.length - 65558); i--) {
    if (vsixBuf.readUInt32LE(i) === 0x06054b50) {
      eocdOff = i;
      break;
    }
  }
  assert.ok(eocdOff >= 0, 'VSIX missing ZIP EOCD');
  const totalEntries = vsixBuf.readUInt16LE(eocdOff + 10);
  const cdOff = vsixBuf.readUInt32LE(eocdOff + 16);
  const vsixEntries = new Map();
  let cur = cdOff;
  for (let e = 0; e < totalEntries; e++) {
    assert.equal(vsixBuf.readUInt32LE(cur), 0x02014b50, 'Invalid central directory signature');
    const method = vsixBuf.readUInt16LE(cur + 10);
    const expectedCrc = vsixBuf.readUInt32LE(cur + 16);
    const compSize = vsixBuf.readUInt32LE(cur + 20);
    const uncompSize = vsixBuf.readUInt32LE(cur + 24);
    const nameLen = vsixBuf.readUInt16LE(cur + 28);
    const extraLen = vsixBuf.readUInt16LE(cur + 30);
    const commLen = vsixBuf.readUInt16LE(cur + 32);
    const lfhOff = vsixBuf.readUInt32LE(cur + 42);
    const name = vsixBuf.subarray(cur + 46, cur + 46 + nameLen).toString('utf8');
    const lfhNameLen = vsixBuf.readUInt16LE(lfhOff + 26);
    const lfhExtraLen = vsixBuf.readUInt16LE(lfhOff + 28);
    const dataStart = lfhOff + 30 + lfhNameLen + lfhExtraLen;
    const rawComp = vsixBuf.subarray(dataStart, dataStart + compSize);
    const payload = method === 0 ? rawComp : inflateRawSync(rawComp);
    assert.equal(payload.length, uncompSize, `VSIX entry size mismatch for ${name}`);
    assert.equal(crc32(payload), expectedCrc, `VSIX CRC32 mismatch for ${name}`);
    vsixEntries.set(name, payload);
    cur += 46 + nameLen + extraLen + commLen;
  }
  const ctXml = vsixEntries.get('[Content_Types].xml')?.toString('utf8') || '';
  const extAttrs = [...ctXml.matchAll(/Extension="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(extAttrs.length >= 6, 'VSIX [Content_Types].xml must declare Default extensions');
  for (const ext of extAttrs) {
    assert.ok(!ext.startsWith('.'), `OPC XSD violation: [Content_Types].xml Extension="${ext}" MUST NOT have leading dot`);
    assert.ok(/^[a-zA-Z0-9_-]+$/.test(ext), `Unexpected OPC extension token: ${ext}`);
  }
  for (const reqEntry of [
    'extension/README.md',
    'extension/LICENSE',
    'extension/NOTICE',
    'extension/TRADEMARK.md',
    'extension/THIRD_PARTY_NOTICES.md',
    'extension/dist/extension.cjs',
    'extension/dist/ui.html',
    'extension/media/icon.svg',
  ]) {
    assert.ok(vsixEntries.has(reqEntry), `VSIX missing required entry: ${reqEntry}`);
  }

  // GH-06: Every relative link/image in packaged extension/README.md MUST resolve inside the VSIX archive!
  const vsixReadme = vsixEntries.get('extension/README.md').toString('utf8');
  const relLinkRe = /!?\[[^\]]*\]\(([^)#\s]+)(?:#[^)]+)?\)|(?:src|href)="([^"#\s]+)(?:#[^"]+)?"/g;
  const missingVsixRefs = [];
  for (const m of vsixReadme.matchAll(relLinkRe)) {
    const rawTarget = (m[1] || m[2] || '').trim();
    if (!rawTarget || /^(?:https?:|mailto:|data:|#)/i.test(rawTarget)) continue;
    const cleaned = rawTarget.replace(/^\.\//, '');
    const entryKey = `extension/${cleaned}`;
    if (!vsixEntries.has(entryKey)) {
      missingVsixRefs.push(rawTarget);
    }
  }
  assert.deepEqual(missingVsixRefs, [], `GH-06: VSIX extension/README.md references missing archive files: ${missingVsixRefs.join(', ')}`);

  // P2-10 & GH-03: IDE staged swap rollback preserves working old version on corrupt extensions.json,
  // and fresh install.mjs with corrupt IDE registry leaves ZERO partial App files or .install-manifest.json
  const rbHome = join(TEMP_DIR, 'p2-10-rollback-home');
  const rbExtDir = join(rbHome, '.antigravity-ide', 'extensions');
  const rbOldDir = join(rbExtDir, 'context-monitor.antigravity-context-monitor-3.4.0');
  mkdirSync(rbOldDir, { recursive: true });
  writeFileSync(join(rbOldDir, 'package.json'), JSON.stringify({ publisher: 'context-monitor', name: 'antigravity-context-monitor', version: '3.4.0' }), 'utf8');
  writeFileSync(join(rbOldDir, 'marker.txt'), 'WORKING_OLD_VERSION', 'utf8');
  writeFileSync(join(rbExtDir, 'extensions.json'), '{CORRUPT_JSON', 'utf8');

  const rbFail = installIdeExtension(WORKSPACE_ROOT, rbExtDir, { dryRun: false });
  assert.equal(rbFail.ok, false, 'Corrupt extensions.json must fail IDE install');
  assert.ok(existsSync(join(rbOldDir, 'marker.txt')), 'Rollback MUST preserve existing working IDE extension version');
  assert.equal(readFileSync(join(rbOldDir, 'marker.txt'), 'utf8'), 'WORKING_OLD_VERSION');

  const rbFreshPluginTarget = join(rbHome, 'plugin-target');
  const explicitCliFail = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'install.mjs'), '--target', rbFreshPluginTarget, '--ide-ext-dir', rbExtDir, '--skip-refresh'],
    { encoding: 'utf8', env: baseChildEnv({ HOME: rbHome, USERPROFILE: rbHome }) },
  );
  assert.notEqual(explicitCliFail.status, 0, 'install.mjs with explicit --ide-ext-dir MUST exit non-zero when IDE install fails');
  assert.ok(!existsSync(rbFreshPluginTarget), 'GH-03: Corrupt IDE registry must NOT leave a partial App bundle or .install-manifest.json at fresh target');

  // P2-10 (re-audit): Deterministic OCC external-writer concurrency test on extensions.json!
  const occExtDir = join(TEMP_DIR, 'p2-10-occ-ext-dir');
  mkdirSync(occExtDir, { recursive: true });
  const extInitial = { identifier: { id: 'vendor.initial-ext' }, version: '1.0.0' };
  const extConcurrent = { identifier: { id: 'vendor.concurrent-ide-ext' }, version: '2.0.0' };
  writeFileSync(join(occExtDir, 'extensions.json'), JSON.stringify([extInitial]), 'utf8');
  let injectedOnce = false;
  const occRes = installIdeExtension(WORKSPACE_ROOT, occExtDir, {
    dryRun: false,
    _beforeRegistryCommit: ({ attempt, registryPath }) => {
      if (attempt === 0 && !injectedOnce) {
        injectedOnce = true;
        // Simulate Antigravity IDE / VS Code (without our lock) inserting a new extension right before commit
        writeFileSync(registryPath, JSON.stringify([extInitial, extConcurrent]), 'utf8');
      }
    },
  });
  assert.equal(occRes.ok, true, `OCC retry merge must succeed: ${occRes.error}`);
  const mergedReg = JSON.parse(readFileSync(join(occExtDir, 'extensions.json'), 'utf8'));
  const mergedIds = mergedReg.map((x) => x.identifier.id);
  assert.ok(mergedIds.includes('vendor.initial-ext'), 'OCC merge must preserve initial extension');
  assert.ok(mergedIds.includes('vendor.concurrent-ide-ext'), 'OCC retry MUST preserve external writer extension instead of clobbering it');
  assert.ok(mergedIds.includes('context-monitor.antigravity-context-monitor'), 'OCC merge must register Context Monitor');

  // Perpetual external conflict -> MUST abort + rollback rather than clobber external writer!
  const conflictExtDir = join(TEMP_DIR, 'p2-10-occ-conflict-dir');
  mkdirSync(conflictExtDir, { recursive: true });
  writeFileSync(join(conflictExtDir, 'extensions.json'), JSON.stringify([extInitial]), 'utf8');
  let seq = 0;
  const conflictRes = installIdeExtension(WORKSPACE_ROOT, conflictExtDir, {
    dryRun: false,
    _beforeRegistryCommit: ({ registryPath }) => {
      seq++;
      writeFileSync(
        registryPath,
        JSON.stringify([extInitial, { identifier: { id: `vendor.writer-${seq}` }, version: '1.0.0' }]),
        'utf8',
      );
    },
  });
  assert.equal(conflictRes.ok, false, 'Perpetual concurrent external modification must fail closed');
  const postConflictIds = JSON.parse(readFileSync(join(conflictExtDir, 'extensions.json'), 'utf8')).map((x) => x.identifier.id);
  assert.ok(postConflictIds.includes(`vendor.writer-${seq}`), 'Failed OCC commit MUST NOT clobber latest external writer');
});

// 22. P2-11: True incremental parser equivalence (append, truncate, rotate, partial trailing line) + 8.3MB / 14,000-line benchmark
check('22. [P2-11] Incremental JSONL parser equivalence (append/truncate/rotate/partial line) + 14,000-line scale test', () => {
  const convId = 'p211_incremental_01';
  const tr = makeBrainLog(convId, []);
  const lines = [
    JSON.stringify({ type: 'USER_INPUT', step_index: 0, created_at: '2027-03-01T10:00:00Z', content: '<USER_REQUEST>Big log</USER_REQUEST>' }),
  ];
  const pad = 'x'.repeat(560);
  for (let i = 1; i <= 13_999; i++) {
    if (i % 200 === 0) {
      lines.push(
        JSON.stringify({
          type: 'PLANNER_RESPONSE',
          step_index: i,
          created_at: '2027-03-01T10:05:00Z',
          model: 'gemini-4-neon-xhigh',
          input_tokens: 5_000 + i,
          cache_read_tokens: 40_000 + i * 2,
          output_tokens: 200,
          tool_calls: [],
        }),
      );
    } else {
      lines.push(JSON.stringify({ type: 'GENERIC', step_index: i, created_at: '2027-03-01T10:02:00Z', content: pad }));
    }
  }
  writeFileSync(tr, lines.join('\n') + '\n', 'utf8');
  const fileSizeMb = statSync(tr).size / (1024 * 1024);
  assert.ok(fileSizeMb > 7.5, `Expected ~8MB benchmark transcript, got ${fileSizeMb.toFixed(2)} MB`);

  const tCold0 = performance.now();
  const cold = analyzeConversation({ conversationId: convId, transcriptPath: tr, includeRollingUsage: false, includeEnv: false, includeRecent: false });
  const coldMs = performance.now() - tCold0;

  const tWarm0 = performance.now();
  const warm = analyzeConversation({ conversationId: convId, transcriptPath: tr, includeRollingUsage: false, includeEnv: false, includeRecent: false });
  const warmMs = performance.now() - tWarm0;
  assert.equal(warm.exact.currentContextTokens, cold.exact.currentContextTokens);

  // Append 1 new PLANNER_RESPONSE line -> incremental delta parse MUST pick it up fast & accurately!
  const appendedLine =
    JSON.stringify({
      type: 'PLANNER_RESPONSE',
      step_index: 14_000,
      created_at: '2027-03-01T10:06:00Z',
      model: 'gemini-4-neon-xhigh',
      input_tokens: 25_000,
      cache_read_tokens: 95_000,
      output_tokens: 333,
      tool_calls: [],
    }) + '\n';
  writeFileSync(tr, appendedLine, { flag: 'a', encoding: 'utf8' });
  const tApp0 = performance.now();
  const afterAppend = analyzeConversation({ conversationId: convId, transcriptPath: tr, includeRollingUsage: false, includeEnv: false, includeRecent: false });
  const appendMs = performance.now() - tApp0;
  assert.equal(afterAppend.exact.currentContextTokens, 120_000, 'Incremental append must update currentContextTokens to 120K');
  assert.equal(afterAppend.exact.lastOutputTokens, 333);

  // Compare against fresh full-parse on a brand-new path (zero cache) -> MUST be 100% identical!
  const freshCopyTr = makeBrainLog('p211_fresh_equiv_02', []);
  copyFileSync(tr, freshCopyTr);
  const fullRef = analyzeConversation({ conversationId: 'p211_fresh_equiv_02', transcriptPath: freshCopyTr, includeRollingUsage: false, includeEnv: false, includeRecent: false });
  assert.equal(afterAppend.exact.currentContextTokens, fullRef.exact.currentContextTokens);
  assert.equal(afterAppend.exact.plannerTurns, fullRef.exact.plannerTurns);
  assert.equal(afterAppend.exact.cumulativeOutputTokens, fullRef.exact.cumulativeOutputTokens);
  assert.equal(afterAppend.exact.toolCalls, fullRef.exact.toolCalls);

  // Append incomplete trailing JSON line (no newline) -> must ignore partial line safely, then parse when completed!
  const partialPart1 = '{"type":"PLANNER_RESPONSE","step_index":14001,"created_at":"2027-03-01T10:07:00Z","model":"gemini-4-neon-xhigh",';
  const partialPart2 = '"input_tokens":30000,"cache_read_tokens":100000,"output_tokens":444,"tool_calls":[]}\n';
  writeFileSync(tr, partialPart1, { flag: 'a', encoding: 'utf8' });
  const midPartial = analyzeConversation({ conversationId: convId, transcriptPath: tr, includeRollingUsage: false, includeEnv: false, includeRecent: false });
  assert.equal(midPartial.exact.currentContextTokens, 120_000, 'Incomplete trailing line must preserve last committed measurement');
  writeFileSync(tr, partialPart2, { flag: 'a', encoding: 'utf8' });
  const afterComplete = analyzeConversation({ conversationId: convId, transcriptPath: tr, includeRollingUsage: false, includeEnv: false, includeRecent: false });
  assert.equal(afterComplete.exact.currentContextTokens, 130_000, 'Completed trailing line must advance measurement to 130K');
  assert.equal(afterComplete.exact.lastOutputTokens, 444);

  // Truncate & rewrite (smaller size / rewritten content) -> must fall back to full re-parse!
  writeJsonl(tr, [
    { type: 'USER_INPUT', step_index: 0, created_at: '2027-03-01T11:00:00Z', content: '<USER_REQUEST>Truncated</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: '2027-03-01T11:00:05Z', model: 'gemini-4-neon-xhigh', input_tokens: 7_000, cache_read_tokens: 13_000, output_tokens: 99, tool_calls: [] },
  ]);
  const afterTrunc = analyzeConversation({ conversationId: convId, transcriptPath: tr, includeRollingUsage: false, includeEnv: false, includeRecent: false });
  assert.equal(afterTrunc.exact.currentContextTokens, 20_000, 'Truncated/rewritten transcript must trigger full re-parse');
  assert.equal(afterTrunc.exact.plannerTurns, 1);

  // P2-11 (re-audit): Same-inode, SAME-SIZE, SAME-HEAD in-place rewrite (with bumped mtimeMs) MUST trigger full re-parse!
  const rwConvId = 'p211_inplace_same_size_03';
  const sameHeadUser = {
    type: 'USER_INPUT',
    step_index: 0,
    created_at: '2027-03-01T12:00:00Z',
    content: '<USER_REQUEST>' + 'A'.repeat(600) + '</USER_REQUEST>',
  };
  const rwLine60 = {
    type: 'PLANNER_RESPONSE',
    step_index: 1,
    created_at: '2027-03-01T12:00:05Z',
    model: 'gemini-4-neon-xhigh',
    input_tokens: 10_000,
    cache_read_tokens: 50_000,
    output_tokens: 111,
    tool_calls: [],
  };
  const rwLine80 = {
    type: 'PLANNER_RESPONSE',
    step_index: 1,
    created_at: '2027-03-01T12:00:05Z',
    model: 'gemini-4-neon-xhigh',
    input_tokens: 30_000,
    cache_read_tokens: 50_000,
    output_tokens: 111,
    tool_calls: [],
  };
  const rwTr = makeBrainLog(rwConvId, [sameHeadUser, rwLine60]);
  const stBeforeRw = statSync(rwTr);
  const beforeRw = analyzeConversation({ conversationId: rwConvId, transcriptPath: rwTr, includeRollingUsage: false, includeEnv: false, includeRecent: false });
  assert.equal(beforeRw.exact.currentContextTokens, 60_000);
  // Overwrite in-place with EXACT same byte size and EXACT same first 512B head, bumping mtime by +2s
  writeJsonl(rwTr, [sameHeadUser, rwLine80]);
  const stAfterRw = statSync(rwTr);
  assert.equal(stAfterRw.size, stBeforeRw.size, 'Test invariant: rewritten file must have identical byte size');
  const bumpedSec = Math.floor(Date.now() / 1000) + 5;
  utimesSync(rwTr, bumpedSec, bumpedSec);
  const afterSameSizeRw = analyzeConversation({ conversationId: rwConvId, transcriptPath: rwTr, includeRollingUsage: false, includeEnv: false, includeRecent: false });
  assert.equal(afterSameSizeRw.exact.currentContextTokens, 80_000, 'Same-inode same-size same-head rewrite MUST NOT serve stale cached 60K');

  // Same-head LONGER rewrite (committed tail modified + extra line) MUST also invalidate incremental cache!
  const rwLine95 = { ...rwLine80, input_tokens: 45_000, cache_read_tokens: 50_000 };
  const rwLineExtra = { ...rwLine80, step_index: 2, input_tokens: 45_000, cache_read_tokens: 50_000, output_tokens: 222 };
  writeJsonl(rwTr, [sameHeadUser, rwLine95, rwLineExtra]);
  const afterLongerRw = analyzeConversation({ conversationId: rwConvId, transcriptPath: rwTr, includeRollingUsage: false, includeEnv: false, includeRecent: false });
  assert.equal(afterLongerRw.exact.currentContextTokens, 95_000, 'Same-head longer rewrite with altered committed tail must re-parse cleanly');
  assert.equal(afterLongerRw.exact.cumulativeOutputTokens, 333);

  assert.ok(warmMs < 25, `Warm cached parse should be < 25ms, got ${warmMs.toFixed(2)}ms`);
  assert.ok(appendMs < 25, `1-line incremental append should be < 25ms, got ${appendMs.toFixed(2)}ms`);
  console.log(`        [P2-11 bench ${fileSizeMb.toFixed(2)} MB / 14k lines] cold=${coldMs.toFixed(1)}ms warm=${warmMs.toFixed(2)}ms append1=${appendMs.toFixed(2)}ms`);
});

// 23. P2-12, P2-13, P3-01, P3-03, P3-05, P3-07: Dry-run purity, UI narrow/ARIA invariants, CLI --list/i18n/ANSI, doc hygiene, diff --check
await checkAsync('23. [P2-12/P2-13/P3-01/P3-03/P3-05/P3-07] Dry-run zero writes, UI narrow/ARIA, CLI list+i18n+ANSI, diff-with-live --check', async () => {
  // P2-12: deploy-to-antigravity.mjs --dry-run MUST NOT touch checkout artifacts OR fake target
  const uiPath = join(PLUGIN_DIR, 'server', 'ui.html');
  const srvPath = join(PLUGIN_DIR, 'server', 'mcp-server.bundle.mjs');
  const beforeUiMtime = statSync(uiPath).mtimeMs;
  const beforeSrvMtime = statSync(srvPath).mtimeMs;
  const fakeDeployTarget = join(TEMP_DIR, 'p2-12-deploy-target');
  const dryDeploy = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'scripts', 'deploy-to-antigravity.mjs'), '--target', fakeDeployTarget, '--dry-run'],
    { encoding: 'utf8', env: baseChildEnv() },
  );
  assert.equal(dryDeploy.status, 0, `deploy --dry-run failed: ${dryDeploy.stderr}`);
  assert.equal(statSync(uiPath).mtimeMs, beforeUiMtime, 'deploy --dry-run MUST NOT rebuild/touch ui.html');
  assert.equal(statSync(srvPath).mtimeMs, beforeSrvMtime, 'deploy --dry-run MUST NOT rebuild/touch mcp-server.bundle.mjs');
  assert.ok(!existsSync(fakeDeployTarget), 'deploy --dry-run MUST NOT create target directory');

  // P2-13: Static CSS clamp & WAI-ARIA listbox keyboard navigation invariants in template.html & app.ts
  const tpl = readFileSync(join(PLUGIN_DIR, 'ui-src', 'template.html'), 'utf8');
  const appTs = readFileSync(join(PLUGIN_DIR, 'ui-src', 'app.ts'), 'utf8');
  assert.ok(tpl.includes('width: min(236px, 100%)') && tpl.includes('max-width: 100%'), '.lang-menu must clamp inside container width (no 100vw scrollbar overflow)');
  assert.ok(tpl.includes('@media (max-width: 270px)'), 'template.html must include compact <=270px responsive rules');
  assert.ok(appTs.includes("ev.key === 'ArrowDown'") && appTs.includes("ev.key === 'Home'") && appTs.includes("ev.key === 'Escape'"), 'app.ts must implement full listbox keyboard navigation');
  assert.ok(appTs.includes('closeLangMenuIfOpen(true)'), 'Closing language menu via Escape/selection must restore focus to trigger button');
  assert.ok(appTs.includes("restoreFocusId: 'btn-lang-picker'"), 'Language choice re-render must preserve focus on #btn-lang-picker (P2-13)');

  // UI-01 regression check: forced-colors chart segments, remaining capacity, and legend swatches preserved without overriding system palette elsewhere
  const fcMatch = tpl.match(/@media\s*\(forced-colors:\s*active\)\s*\{([\s\S]*?)\n    \}/);
  assert.ok(fcMatch, 'UI-01: template.html must include @media (forced-colors: active) block');
  const fcIdx = tpl.indexOf(fcMatch[0]);
  assert.ok(
    fcIdx > tpl.indexOf('.bar-track {') && fcIdx > tpl.indexOf('.swatch-buffer {'),
    'UI-01: @media (forced-colors: active) must appear after base .bar-track/.swatch rules to win the CSS cascade',
  );
  const fcBlock = fcMatch[1];
  assert.ok(
    /\.bar-track\s*\{[\s\S]*?background:\s*Canvas;[\s\S]*?border:\s*1px solid CanvasText;/m.test(fcBlock),
    'UI-01: .bar-track in forced-colors must frame remaining capacity with Canvas background and CanvasText border',
  );
  assert.ok(
    /\.bar-seg\s*\{[\s\S]*?forced-color-adjust:\s*none;[\s\S]*?border-right:\s*1px solid currentColor;/m.test(fcBlock),
    'UI-01: .bar-seg in forced-colors must opt out of color stripping and separate segments with a visible boundary',
  );
  assert.ok(
    /\.swatch:not\(\.swatch-free\)\s*\{[\s\S]*?forced-color-adjust:\s*none;/m.test(fcBlock) &&
      /\.swatch-free\s*\{[\s\S]*?background:\s*Canvas;[\s\S]*?border:\s*1px solid CanvasText;/m.test(fcBlock),
    'UI-01: legend swatches in forced-colors must preserve segment colors and match free capacity styling',
  );
  assert.ok(
    !/\b(?:html|body|:root|\.container|\.section)\b[\s\S]{0,80}forced-color-adjust:\s*none/.test(fcBlock),
    'UI-01: forced-color-adjust: none must stay scoped to chart segments/swatches and preserve system palette elsewhere',
  );

  // UI-02 regression check: stopped subagent card (.squad-member.killed) keeps WCAG AA >= 4.5:1 without card-wide opacity dimming
  const killedBlockMatch = tpl.match(/\.squad-member\.killed\s*\{([^}]*)\}/);
  assert.ok(killedBlockMatch, 'UI-02: template.html must define .squad-member.killed');
  assert.ok(
    !/\bopacity\s*:/i.test(killedBlockMatch[1]),
    'UI-02: .squad-member.killed must NOT dim entire card with opacity (breaks WCAG AA contrast on secondary/tertiary text)',
  );
  assert.ok(
    /border-style:\s*dashed/i.test(killedBlockMatch[1]) && /\.sq-dot\.killed\s*\{[^}]*background:\s*transparent/i.test(tpl),
    'UI-02: .squad-member.killed must preserve visual stopped cues (dashed border + hollow dot)',
  );
  const parseHexRgb = (hex) => {
    const clean = hex.replace('#', '');
    return [0, 2, 4].map((i) => parseInt(clean.slice(i, i + 2), 16));
  };
  const relLum = ([r, g, b]) => {
    const ch = [r, g, b].map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const contrastRatio = (fgHex, bgHex) => {
    const l1 = relLum(parseHexRgb(fgHex));
    const l2 = relLum(parseHexRgb(bgHex));
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  const extractToken = (cssChunk, varName) => {
    const m = cssChunk.match(new RegExp(`${varName}:[^;]*?(#[0-9a-fA-F]{6})`));
    assert.ok(m, `Missing hex fallback for ${varName}`);
    return m[1];
  };
  const darkVars = tpl.match(/:root\s*\{([\s\S]*?)\n    \}/)?.[1] || '';
  const lightVars = tpl.match(/:root\[data-theme="light"\]\s*\{([\s\S]*?)\n    \}/)?.[1] || '';
  for (const [themeName, vars] of [['dark', darkVars], ['light', lightVars]]) {
    const bg = extractToken(vars, '--bg-primary');
    const sec = extractToken(vars, '--text-secondary');
    const ter = extractToken(vars, '--text-tertiary');
    assert.ok(contrastRatio(sec, bg) >= 4.5, `UI-02 (${themeName}): --text-secondary (${sec}) vs ${bg} must be >= 4.5:1`);
    assert.ok(contrastRatio(ter, bg) >= 4.5, `UI-02 (${themeName}): --text-tertiary (${ter}) vs ${bg} must be >= 4.5:1`);
  }

  // UI-03 regression check: KPI subtext & cache-hit current/average percentages wrap cleanly instead of clipping with ellipsis
  const kpiSubMatch = tpl.match(/\.kpi-sub\s*\{([^}]*)\}/);
  assert.ok(kpiSubMatch, 'UI-03: template.html must define .kpi-sub');
  assert.ok(
    !/white-space:\s*nowrap/i.test(kpiSubMatch[1]) && !/text-overflow:\s*ellipsis/i.test(kpiSubMatch[1]),
    'UI-03: .kpi-sub must NOT clip percentages with nowrap/ellipsis',
  );
  assert.ok(
    /white-space:\s*normal/i.test(kpiSubMatch[1]) && /overflow-wrap:\s*break-word/i.test(kpiSubMatch[1]),
    'UI-03: .kpi-sub must wrap text cleanly inside narrow KPI cards',
  );
  assert.ok(
    /\.kpi-sub-cache\s*\{[^}]*flex-wrap:\s*wrap/i.test(tpl) &&
      appTs.includes('kpi-sub-cache') &&
      appTs.includes('kpi-sub-item'),
    'UI-03: Cache KPI card must render current and average percentages in wrapping .kpi-sub-cache / .kpi-sub-item elements',
  );

  // Brand identity v3.1 dark & light PNG assets embedded identically into built ui.html
  const builtUiHtml = readFileSync(join(PLUGIN_DIR, 'server', 'ui.html'), 'utf8');
  const darkPngB64 = readFileSync(join(PLUGIN_DIR, 'assets', 'meta-mind-dark.png')).toString('base64');
  const lightPngB64 = readFileSync(join(PLUGIN_DIR, 'assets', 'meta-mind-light.png')).toString('base64');
  assert.ok(
    builtUiHtml.includes(`data:image/png;base64,${darkPngB64}`),
    'Built ui.html must embed current plugin/assets/meta-mind-dark.png',
  );
  assert.ok(
    builtUiHtml.includes(`data:image/png;base64,${lightPngB64}`),
    'Built ui.html must embed current plugin/assets/meta-mind-light.png',
  );
  // Regression: /compact copy payload MUST be exact "/compact" (NO trailing space — pasting "/compact " suppresses the slash-command popup!)
  assert.ok(
    appTs.includes("const COMPACT_STOP_CMD = '/compact';") && !appTs.includes("const COMPACT_STOP_CMD = '/compact ';"),
    'app.ts must copy exact "/compact" without trailing space so Antigravity opens the slash-command popup on paste',
  );
  // Regression: Unbound "+" aux_pane entrypoint must NOT hard-lock onto a fallback guess from another chat
  assert.ok(
    appTs.includes("data.bindingSource === 'fallback'") && appTs.includes('unboundAuxPane = true') && appTs.includes('id="unbound-aux-hint"'),
    'app.ts must detect bindingSource=fallback on unbound aux_pane launches and avoid false hard-lock',
  );
  for (const langObj of SUPPORTED_LANGUAGES) {
    assert.notEqual(
      t(langObj.code, 'unboundAuxHint'),
      'unboundAuxHint',
      `Locale ${langObj.code} must define unboundAuxHint`,
    );
  }
  const bindClient = spawnMcpClient(join(PLUGIN_DIR, 'server', 'mcp-server.bundle.mjs'), {
    CONTEXT_MONITOR_STATE_DIR: join(TEMP_DIR, 'p2-08-state'),
  });
  try {
    await bindClient.rpc(1, 'initialize', {
      protocolVersion: '2024-11-05',
      capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } },
      clientInfo: { name: 'binding-check', version: '1.0' },
    });
    const fbRes = await bindClient.rpc(2, 'tools/call', {
      name: 'app_get_context_state',
      arguments: { surface: 'aux_pane' },
    });
    assert.equal(
      fbRes.result?.structuredContent?.bindingSource,
      'fallback',
      'app_get_context_state without conversationId or _meta must report bindingSource=fallback',
    );
    const expRes = await bindClient.rpc(3, 'tools/call', {
      name: 'app_get_context_state',
      arguments: { conversationId: 'verify_bind_explicit_01', surface: 'aux_pane' },
    });
    assert.equal(
      expRes.result?.structuredContent?.bindingSource,
      'explicit',
      'app_get_context_state with explicit conversationId must report bindingSource=explicit',
    );
    const nestedMetaRes = await bindClient.rpc(4, 'tools/call', {
      name: 'app_get_context_state',
      arguments: { surface: 'aux_pane' },
      _meta: { 'com.google.antigravity/context': { conversationId: 'verify_bind_nested_02' } },
    });
    assert.equal(
      nestedMetaRes.result?.structuredContent?.bindingSource,
      'explicit',
      'app_get_context_state with nested com.google.antigravity/* _meta must resolve explicit binding',
    );
    assert.equal(
      nestedMetaRes.result?.structuredContent?.conversationId,
      'verify_bind_nested_02',
      'Nested _meta conversationId must bind to exact conversation',
    );
  } finally {
    bindClient.close();
  }

  // P3-01 & P3-03: CLI --list workspace name (no [undefined]), ANSI stripping, localized labels in VI & JA
  const cliConvId = 'p301_cli_ansi_01';
  const cliStateDir = join(TEMP_DIR, 'p3-01-cli-state');
  const cliTr = makeBrainLog(cliConvId, [
    { type: 'USER_INPUT', step_index: 0, created_at: new Date().toISOString(), content: '<USER_REQUEST>\x1b[31mRED_ATTACK\x1b[0m Clean Title</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: new Date().toISOString(), model: 'gemini-4-neon-xhigh', input_tokens: 15_000, cache_read_tokens: 45_000, output_tokens: 300, tool_calls: [] },
  ]);
  mkdirSync(join(cliStateDir, 'conv'), { recursive: true });
  writeFileSync(
    join(cliStateDir, 'conv', `${cliConvId}.json`),
    JSON.stringify({ conversationId: cliConvId, workspacePaths: ['C:\\Projects\\SafeProj'], transcriptPath: cliTr, updatedAtMs: Date.now() }),
    'utf8',
  );
  const cliListVi = spawnSync(process.execPath, [join(PLUGIN_DIR, 'cli.mjs'), '--list', '--no-color', '--lang=vi'], {
    encoding: 'utf8',
    env: baseChildEnv({ CONTEXT_MONITOR_STATE_DIR: cliStateDir }),
  });
  assert.equal(cliListVi.status, 0, cliListVi.stderr);
  assert.ok(!cliListVi.stdout.includes('[undefined]'), `CLI --list MUST NOT print [undefined]:\n${cliListVi.stdout}`);
  assert.ok(cliListVi.stdout.includes('[SafeProj]'), `CLI --list must show workspace name [SafeProj]:\n${cliListVi.stdout}`);
  assert.ok(!cliListVi.stdout.includes('\x1b['), 'CLI --list --no-color MUST strip raw ANSI escape codes from titles');
  assert.ok(!cliListVi.stdout.includes('Recent Antigravity Conversations'), 'CLI --list --lang=vi must localize header');

  const cliDashJa = spawnSync(process.execPath, [join(PLUGIN_DIR, 'cli.mjs'), '--conv', cliConvId, '--no-color', '--lang=ja'], {
    encoding: 'utf8',
    env: baseChildEnv({ CONTEXT_MONITOR_STATE_DIR: cliStateDir }),
  });
  assert.equal(cliDashJa.status, 0, cliDashJa.stderr);
  for (const englishLabel of ['  Model   :', '  Session :', '  Cache   :', '  Burn    :']) {
    assert.ok(!cliDashJa.stdout.includes(englishLabel), `CLI --lang=ja leaked hardcoded English label ${englishLabel}`);
  }

  // P3-05: Doc hygiene — zero stale "agy plugin remove", zero private profile paths, .gitignore excludes Report/
  const gitignoreTxt = readFileSync(join(WORKSPACE_ROOT, '.gitignore'), 'utf8');
  assert.ok(/^Report\/?$/m.test(gitignoreTxt), '.gitignore must exclude local Report/ audit directory');
  const docPaths = [
    join(WORKSPACE_ROOT, 'README.md'),
    join(PLUGIN_DIR, 'README.md'),
    join(WORKSPACE_ROOT, 'PRIVACY.md'),
    join(WORKSPACE_ROOT, 'docs', 'ARCHITECTURE.md'),
    join(WORKSPACE_ROOT, 'docs', 'DATA_CONTRACTS.md'),
    join(WORKSPACE_ROOT, 'docs', 'PLATFORM_BOUNDARIES.md'),
    join(WORKSPACE_ROOT, 'docs', 'TROUBLESHOOTING.md'),
    join(WORKSPACE_ROOT, 'docs', 'MARKETPLACE_READINESS.md'),
  ];
  const personalProfileRe = /(?:C:\\Users\\|\/Users\/)(?!<|your|alice|user|demo|example|dev\b)[A-Za-z0-9._-]+/i;
  for (const dp of docPaths) {
    const txt = readFileSync(dp, 'utf8');
    assert.ok(!txt.includes('agy plugin remove'), `${dp} must use "agy plugin uninstall" instead of "agy plugin remove"`);
    assert.ok(!personalProfileRe.test(txt), `${dp} must not contain personal user profile paths`);
  }

  // P3-07: diff-with-live.mjs --check returns 1 when missing, 0 after install, 1 on real drift OR broken launcher path
  const diffTarget = join(TEMP_DIR, 'p3-07-diff-target');
  const diffMissing = spawnSync(process.execPath, [join(WORKSPACE_ROOT, 'scripts', 'diff-with-live.mjs'), '--check', '--target', diffTarget], {
    encoding: 'utf8',
    env: baseChildEnv(),
  });
  assert.equal(diffMissing.status, 1, 'diff-with-live --check must exit 1 when target is missing');

  const diffInstall = spawnSync(process.execPath, [join(WORKSPACE_ROOT, 'install.mjs'), '--target', diffTarget, '--skip-refresh'], {
    encoding: 'utf8',
    env: baseChildEnv(),
  });
  assert.equal(diffInstall.status, 0, diffInstall.stderr);

  const diffClean = spawnSync(process.execPath, [join(WORKSPACE_ROOT, 'scripts', 'diff-with-live.mjs'), '--check', '--target', diffTarget], {
    encoding: 'utf8',
    env: baseChildEnv(),
  });
  assert.equal(diffClean.status, 0, `diff-with-live --check must exit 0 after clean install:\n${diffClean.stdout}\n${diffClean.stderr}`);

  // P3-07 (re-audit): Tamper live mcp_config.json command to a nonexistent Node path -> MUST exit 1!
  const mcpLivePath = join(diffTarget, 'mcp_config.json');
  const origMcpRaw = readFileSync(mcpLivePath, 'utf8');
  const badMcp = JSON.parse(origMcpRaw);
  badMcp.mcpServers[MCP_SERVER_KEY].command = process.platform === 'win32' ? 'C:\\no-such-node-dir\\node.exe' : '/no-such-bin/sh';
  writeFileSync(mcpLivePath, JSON.stringify(badMcp, null, 2) + '\n', 'utf8');
  const diffBadNode = spawnSync(process.execPath, [join(WORKSPACE_ROOT, 'scripts', 'diff-with-live.mjs'), '--check', '--target', diffTarget], {
    encoding: 'utf8',
    env: baseChildEnv(),
  });
  assert.equal(diffBadNode.status, 1, 'diff-with-live --check MUST exit 1 when live mcp_config.json points to nonexistent Node/wrong launcher');
  writeFileSync(mcpLivePath, origMcpRaw, 'utf8');

  // Tamper live hooks.json command -> MUST exit 1!
  const hooksLivePath = join(diffTarget, 'hooks.json');
  const origHooksRaw = readFileSync(hooksLivePath, 'utf8');
  const badHooks = JSON.parse(origHooksRaw);
  badHooks['context-monitor-tracker'].Stop[0].command = 'node hooks/track-context.mjs --tampered';
  writeFileSync(hooksLivePath, JSON.stringify(badHooks, null, 2) + '\n', 'utf8');
  const diffBadHooks = spawnSync(process.execPath, [join(WORKSPACE_ROOT, 'scripts', 'diff-with-live.mjs'), '--check', '--target', diffTarget], {
    encoding: 'utf8',
    env: baseChildEnv(),
  });
  assert.equal(diffBadHooks.status, 1, 'diff-with-live --check MUST exit 1 when live hooks.json command drifts');
  writeFileSync(hooksLivePath, origHooksRaw, 'utf8');

  // Tamper with a runtime file -> --check MUST exit 1!
  writeFileSync(join(diffTarget, 'cli.mjs'), readFileSync(join(diffTarget, 'cli.mjs'), 'utf8') + '\n// drift\n', 'utf8');
  const diffDrift = spawnSync(process.execPath, [join(WORKSPACE_ROOT, 'scripts', 'diff-with-live.mjs'), '--check', '--target', diffTarget], {
    encoding: 'utf8',
    env: baseChildEnv(),
  });
  assert.equal(diffDrift.status, 1, 'diff-with-live --check must exit 1 when a runtime file drifts');
});

// 24. GH-01 / GH-03 / GH-06: Isolated state-safe uninstall, recoverable install/deploy + rollback, and PR template link hygiene
await checkAsync('24. [GH-01/GH-03/GH-06] Disposable-home state-safe uninstall, recoverable install/deploy rollback & retry, PR template check', async () => {
  const shaFile = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

  // --- GH-01: Disposable home + sentinel files outside each test target ---
  const gh01Home = join(TEMP_DIR, 'gh01-disposable-home');
  const gh01EnvBase = baseChildEnv({ HOME: gh01Home, USERPROFILE: gh01Home });

  // Verify resolved homedir() in child equals gh01Home before starting
  const homeProbe = spawnSync(process.execPath, ['-e', "import('node:os').then(o=>console.log(o.homedir()))"], {
    encoding: 'utf8',
    env: gh01EnvBase,
  });
  assert.equal(homeProbe.status, 0);
  assert.equal(resolve(homeProbe.stdout.trim()).toLowerCase(), resolve(gh01Home).toLowerCase(), 'Child homedir() MUST resolve to disposable home');

  const sharedStateDir = join(gh01Home, '.gemini', 'config', 'context-monitor-state');
  const sharedPrefsFile = join(sharedStateDir, 'prefs.json');
  const pluginDataDir = join(gh01Home, '.gemini', 'antigravity', 'plugin_data', 'context-monitor');
  const pluginDataPrefsFile = join(pluginDataDir, 'prefs.json');
  const existingBackupFile = join(gh01Home, '.gemini', 'config', 'context-monitor-prefs.backup.json');
  const defaultIdeDir = join(gh01Home, '.antigravity-ide', 'extensions');
  const defaultIdeRegFile = join(defaultIdeDir, 'extensions.json');
  const fixtureStateDir = join(TEMP_DIR, 'gh01-fixture-state');
  const fixturePrefsFile = join(fixtureStateDir, 'prefs.json');

  mkdirSync(sharedStateDir, { recursive: true });
  mkdirSync(pluginDataDir, { recursive: true });
  mkdirSync(defaultIdeDir, { recursive: true });
  mkdirSync(fixtureStateDir, { recursive: true });

  writeFileSync(sharedPrefsFile, JSON.stringify({ defaults: { language: 'vi', targetLimit: 180_000 }, perConversation: {}, updatedAtMs: 1000 }), 'utf8');
  writeFileSync(pluginDataPrefsFile, JSON.stringify({ defaults: { language: 'en', targetLimit: 190_000 }, perConversation: {}, updatedAtMs: 900 }), 'utf8');
  writeFileSync(existingBackupFile, JSON.stringify({ defaults: { language: 'de', targetLimit: 150_000 }, perConversation: {} }), 'utf8');
  writeFileSync(defaultIdeRegFile, JSON.stringify([{ identifier: { id: 'unrelated.ext' }, version: '1.0.0' }]), 'utf8');
  writeFileSync(fixturePrefsFile, JSON.stringify({ defaults: { language: 'ja', targetLimit: 210_000 }, perConversation: {}, updatedAtMs: 2000 }), 'utf8');

  const snapSentinels = () => ({
    shared: shaFile(sharedPrefsFile),
    pluginData: shaFile(pluginDataPrefsFile),
    backup: shaFile(existingBackupFile),
    defaultIdeReg: shaFile(defaultIdeRegFile),
    fixture: shaFile(fixturePrefsFile),
  });
  const beforeSentinels = snapSentinels();

  // 24A. Custom App + Custom IDE install & self-installed uninstall with CONTEXT_MONITOR_STATE_DIR set
  const customAppDir = join(TEMP_DIR, 'gh01-custom-app');
  const customIdeDir = join(TEMP_DIR, 'gh01-custom-ide');
  const custInst = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'install.mjs'), '--target', customAppDir, '--ide-ext-dir', customIdeDir, '--skip-refresh'],
    { encoding: 'utf8', env: { ...gh01EnvBase, CONTEXT_MONITOR_STATE_DIR: fixtureStateDir } },
  );
  assert.equal(custInst.status, 0, `Custom install failed:\n${custInst.stdout}\n${custInst.stderr}`);

  const custDry = spawnSync(
    process.execPath,
    [join(customAppDir, 'uninstall.mjs'), '--ide-ext-dir', customIdeDir, '--dry-run'],
    { encoding: 'utf8', env: { ...gh01EnvBase, CONTEXT_MONITOR_STATE_DIR: fixtureStateDir } },
  );
  assert.equal(custDry.status, 0, custDry.stderr);
  assert.ok(existsSync(customAppDir), '--dry-run must not delete customAppDir');
  assert.deepEqual(snapSentinels(), beforeSentinels, '--dry-run must preserve all sentinels byte-for-byte');

  // Custom target + --remove-data WITHOUT CONTEXT_MONITOR_STATE_DIR MUST refuse (never delete profile shared state!)
  const custRefuseRemove = spawnSync(
    process.execPath,
    [join(customAppDir, 'uninstall.mjs'), '--ide-ext-dir', customIdeDir, '--remove-data'],
    { encoding: 'utf8', env: gh01EnvBase },
  );
  assert.notEqual(custRefuseRemove.status, 0, 'Custom target + --remove-data without CONTEXT_MONITOR_STATE_DIR MUST fail non-zero');
  assert.deepEqual(snapSentinels(), beforeSentinels, 'Refused --remove-data must preserve all sentinels');

  // Self-installed custom uninstall (default: removes custom App + custom IDE ONLY, preserves ALL sentinels including shared & fixture)
  const custUn = spawnSync(
    process.execPath,
    [join(customAppDir, 'uninstall.mjs'), '--ide-ext-dir', customIdeDir],
    { encoding: 'utf8', cwd: TEMP_DIR, env: { ...gh01EnvBase, CONTEXT_MONITOR_STATE_DIR: fixtureStateDir } },
  );
  assert.equal(custUn.status, 0, `Custom self-installed uninstall failed:\n${custUn.stdout}\n${custUn.stderr}`);
  assert.ok(!existsSync(customAppDir), 'Custom App dir must be removed');
  assert.equal(JSON.parse(readFileSync(join(customIdeDir, 'extensions.json'), 'utf8')).length, 0, 'Custom IDE entry must be removed');
  assert.deepEqual(snapSentinels(), beforeSentinels, 'GH-01: Custom App+IDE uninstall MUST leave real profile shared state, plugin_data, backup, default IDE & fixture untouched');

  // 24B. Custom IDE-only uninstall (from repo without --target) MUST NOT touch default App or shared state
  const defaultAppDir = join(gh01Home, '.gemini', 'config', 'plugins', 'context-monitor');
  const defInst = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'install.mjs'), '--skip-refresh'],
    { encoding: 'utf8', env: gh01EnvBase },
  );
  assert.equal(defInst.status, 0, `Default disposable-home install failed:\n${defInst.stdout}\n${defInst.stderr}`);
  assert.ok(existsSync(defaultAppDir), 'Default App dir must exist');
  const customIdeOnlyDir = join(TEMP_DIR, 'gh01-custom-ide-only');
  const ideOnlyRes = installIdeExtension(WORKSPACE_ROOT, customIdeOnlyDir);
  assert.equal(ideOnlyRes.ok, true);
  const unIdeOnly = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'uninstall.mjs'), '--ide-ext-dir', customIdeOnlyDir],
    { encoding: 'utf8', env: gh01EnvBase },
  );
  assert.equal(unIdeOnly.status, 0, unIdeOnly.stderr);
  assert.ok(existsSync(defaultAppDir), 'Custom IDE-only uninstall MUST NOT touch default App install');
  assert.equal(shaFile(sharedPrefsFile), beforeSentinels.shared, 'Custom IDE-only uninstall MUST NOT touch default shared state');

  // 24C. Custom --remove-data WITH CONTEXT_MONITOR_STATE_DIR removes ONLY fixture state (refuses foreign files first)
  const foreignFixtureState = join(TEMP_DIR, 'gh01-foreign-state');
  mkdirSync(foreignFixtureState, { recursive: true });
  writeFileSync(join(foreignFixtureState, 'user-tax-return.pdf'), 'keep', 'utf8');
  const refuseForeign = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'uninstall.mjs'), '--target', customAppDir, '--remove-data'],
    { encoding: 'utf8', env: { ...gh01EnvBase, CONTEXT_MONITOR_STATE_DIR: foreignFixtureState } },
  );
  assert.notEqual(refuseForeign.status, 0, 'Must refuse --remove-data when custom CONTEXT_MONITOR_STATE_DIR holds foreign files');
  assert.ok(existsSync(join(foreignFixtureState, 'user-tax-return.pdf')), 'Foreign file must remain untouched');

  const okRemoveFixture = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'uninstall.mjs'), '--target', customAppDir, '--remove-data'],
    { encoding: 'utf8', env: { ...gh01EnvBase, CONTEXT_MONITOR_STATE_DIR: fixtureStateDir } },
  );
  assert.equal(okRemoveFixture.status, 0, okRemoveFixture.stderr);
  assert.ok(!existsSync(fixtureStateDir), 'Explicit CONTEXT_MONITOR_STATE_DIR with --remove-data must be deleted');
  assert.equal(shaFile(sharedPrefsFile), beforeSentinels.shared, 'Removing CONTEXT_MONITOR_STATE_DIR MUST NOT touch profile shared state');

  // 24D. Default uninstall WITHOUT --remove-data removes App + IDE while PRESERVING shared state
  const defUnKeepState = spawnSync(
    process.execPath,
    [join(defaultAppDir, 'uninstall.mjs')],
    { encoding: 'utf8', cwd: TEMP_DIR, env: gh01EnvBase },
  );
  assert.equal(defUnKeepState.status, 0, `Default uninstall failed:\n${defUnKeepState.stdout}\n${defUnKeepState.stderr}`);
  assert.ok(!existsSync(defaultAppDir), 'Default uninstall must remove default App dir');
  assert.equal(shaFile(sharedPrefsFile), beforeSentinels.shared, 'Default uninstall without --remove-data MUST preserve shared state');
  assert.equal(shaFile(pluginDataPrefsFile), beforeSentinels.pluginData, 'Default uninstall without --remove-data MUST preserve plugin_data');

  // 24E. Reinstall default & run default uninstall WITH --remove-data --keep-prefs (verified backup + state removal)
  const defReinst = spawnSync(process.execPath, [join(WORKSPACE_ROOT, 'install.mjs'), '--skip-refresh'], { encoding: 'utf8', env: gh01EnvBase });
  assert.equal(defReinst.status, 0, defReinst.stderr);
  const defUnPurge = spawnSync(
    process.execPath,
    [join(defaultAppDir, 'uninstall.mjs'), '--remove-data', '--keep-prefs'],
    { encoding: 'utf8', cwd: TEMP_DIR, env: gh01EnvBase },
  );
  assert.equal(defUnPurge.status, 0, `Default --remove-data --keep-prefs failed:\n${defUnPurge.stdout}\n${defUnPurge.stderr}`);
  assert.ok(!existsSync(defaultAppDir), 'Default App dir must be removed');
  assert.ok(!existsSync(sharedStateDir), 'Default shared state dir must be removed when --remove-data is passed');
  assert.equal(JSON.parse(readFileSync(existingBackupFile, 'utf8')).defaults.language, 'vi', 'Verified backup must capture newest prefs (vi)');

  // --- GH-03: Recoverable upgrade, corrupt IDE registry, locked file, deploy path & retry ---
  const gh03Home = join(TEMP_DIR, 'gh03-recoverable-home');
  const gh03Env = baseChildEnv({ HOME: gh03Home, USERPROFILE: gh03Home });
  const gh03App = join(gh03Home, '.gemini', 'config', 'plugins', 'context-monitor');
  const gh03Ide = join(gh03Home, '.antigravity-ide', 'extensions');

  // Step 1: Initial working install
  const gh03Init = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'install.mjs'), '--target', gh03App, '--ide-ext-dir', gh03Ide, '--skip-refresh'],
    { encoding: 'utf8', env: gh03Env },
  );
  assert.equal(gh03Init.status, 0, gh03Init.stderr);
  // Seed legacy .state/prefs.json & custom marker inside installed App
  mkdirSync(join(gh03App, '.state'), { recursive: true });
  writeFileSync(join(gh03App, '.state', 'prefs.json'), JSON.stringify({ defaults: { language: 'ko' }, perConversation: {} }), 'utf8');
  writeFileSync(join(gh03App, 'prev-marker.txt'), 'PREVIOUS_WORKING_INSTALL', 'utf8');
  const appManifestBefore = shaFile(join(gh03App, '.install-manifest.json'));
  const stateBefore = shaFile(join(gh03App, '.state', 'prefs.json'));

  // Step 2: Corrupt extensions.json -> upgrade MUST fail & preserve previous working App + .state + marker untouched!
  const origRegRaw = readFileSync(join(gh03Ide, 'extensions.json'), 'utf8');
  writeFileSync(join(gh03Ide, 'extensions.json'), '{BROKEN_REGISTRY', 'utf8');
  const gh03CorruptUpgrade = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'install.mjs'), '--target', gh03App, '--ide-ext-dir', gh03Ide, '--skip-refresh'],
    { encoding: 'utf8', env: gh03Env },
  );
  assert.notEqual(gh03CorruptUpgrade.status, 0, 'Upgrade with corrupt extensions.json MUST fail non-zero');
  assert.ok(existsSync(join(gh03App, 'prev-marker.txt')), 'Failed upgrade MUST preserve previous working App installation untouched');
  assert.equal(shaFile(join(gh03App, '.install-manifest.json')), appManifestBefore, 'Failed upgrade MUST preserve previous .install-manifest.json');
  assert.equal(shaFile(join(gh03App, '.state', 'prefs.json')), stateBefore, 'Failed upgrade MUST preserve .state/prefs.json');

  // Same guarantee on scripts/deploy-to-antigravity.mjs --skip-build!
  const gh03DeployCorrupt = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'scripts', 'deploy-to-antigravity.mjs'), '--target', gh03App, '--ide-ext-dir', gh03Ide, '--skip-build', '--skip-refresh'],
    { encoding: 'utf8', env: gh03Env },
  );
  assert.notEqual(gh03DeployCorrupt.status, 0, 'Deploy with corrupt extensions.json MUST fail non-zero');
  assert.ok(existsSync(join(gh03App, 'prev-marker.txt')), 'Failed deploy MUST preserve previous working App installation untouched');

  // Step 3: Repair extensions.json -> retry upgrade succeeds & removes prev-marker while preserving .state/prefs.json!
  writeFileSync(join(gh03Ide, 'extensions.json'), origRegRaw, 'utf8');
  const gh03Retry = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'install.mjs'), '--target', gh03App, '--ide-ext-dir', gh03Ide, '--skip-refresh'],
    { encoding: 'utf8', env: gh03Env },
  );
  assert.equal(gh03Retry.status, 0, `Retry after fixing extensions.json must succeed:\n${gh03Retry.stdout}\n${gh03Retry.stderr}`);
  assert.ok(!existsSync(join(gh03App, 'prev-marker.txt')), 'Clean staged upgrade must replace stale files');
  assert.equal(shaFile(join(gh03App, '.state', 'prefs.json')), stateBefore, 'Retry upgrade must preserve .state/prefs.json');

  // Step 4 (Windows): Locked file inside gh03App during upgrade fails safely, preserves existing install, cleans .cm-stage-*, and succeeds on retry
  if (process.platform === 'win32') {
    writeFileSync(join(gh03App, 'lock-marker.txt'), 'PRE_LOCK_INSTALL', 'utf8');
    const lockedTarget = join(gh03App, 'server', 'ui.html');
    const psLock = `$s = [System.IO.File]::Open('${lockedTarget.replace(/'/g, "''")}', 'Open', 'Read', 'Read'); [Console]::Out.WriteLine('LOCKED_FOR_UPGRADE'); [Console]::Out.Flush(); Start-Sleep -Seconds 30; $s.Close()`;
    const locker = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psLock], { stdio: ['ignore', 'pipe', 'pipe'] });
    await new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('Timed out acquiring upgrade lock')), 8000);
      locker.stdout.on('data', (c) => {
        if (String(c).includes('LOCKED_FOR_UPGRADE')) {
          clearTimeout(t);
          res();
        }
      });
      locker.once('exit', (code) => {
        clearTimeout(t);
        rej(new Error(`Upgrade locker exited early: ${code}`));
      });
    });
    try {
      const lockedUp = spawnSync(
        process.execPath,
        [join(WORKSPACE_ROOT, 'install.mjs'), '--target', gh03App, '--skip-ide', '--skip-refresh'],
        { encoding: 'utf8', env: gh03Env },
      );
      assert.notEqual(lockedUp.status, 0, 'Upgrade while target file is locked MUST fail non-zero');
      assert.ok(existsSync(join(gh03App, 'lock-marker.txt')), 'Locked upgrade MUST preserve existing working App directory unchanged');
      assert.equal(shaFile(join(gh03App, '.state', 'prefs.json')), stateBefore, 'Locked upgrade MUST preserve .state/prefs.json');
      const leftoverStages = readdirSync(dirname(gh03App)).filter((n) => n.startsWith('.cm-stage-'));
      assert.deepEqual(leftoverStages, [], 'Failed upgrade must clean up temporary .cm-stage-* directory');
    } finally {
      locker.kill();
      await new Promise((r) => locker.once('exit', r));
    }
    const unlockedRetry = spawnSync(
      process.execPath,
      [join(WORKSPACE_ROOT, 'install.mjs'), '--target', gh03App, '--skip-ide', '--skip-refresh'],
      { encoding: 'utf8', env: gh03Env },
    );
    assert.equal(unlockedRetry.status, 0, `Upgrade retry after unlock must succeed:\n${unlockedRetry.stderr}`);
    assert.ok(!existsSync(join(gh03App, 'lock-marker.txt')), 'Unlocked retry must commit new staged install cleanly');
    assert.equal(shaFile(join(gh03App, '.state', 'prefs.json')), stateBefore, 'Unlocked retry must preserve .state/prefs.json');
  }

  // --- GH-06: PR template has zero broken relative links in source OR rendered PR context ---
  const prTemplate = readFileSync(join(WORKSPACE_ROOT, '.github', 'PULL_REQUEST_TEMPLATE.md'), 'utf8');
  const prRelLinks = [...prTemplate.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)]
    .map((m) => m[1].trim())
    .filter((href) => !/^(?:https?:|mailto:|#)/i.test(href));
  assert.deepEqual(prRelLinks, [], `GH-06: PR template must not contain broken relative links: ${prRelLinks.join(', ')}`);
  assert.ok(prTemplate.includes('`CONTRIBUTING.md`'), 'PR template must clearly reference CONTRIBUTING.md at repository root');
});

await checkAsync('25. [GH-01/GH-03/GH-07 R3] Legacy .state/ preservation + reinstall readback, resolved-path custom scope, unified staging MCP/UI verification & locked-registry rollback', async () => {
  const shaFile = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
  const hashTree = (dirPath) => {
    const out = {};
    if (!existsSync(dirPath)) return out;
    const walk = (cur, rel) => {
      for (const name of readdirSync(cur).sort()) {
        const full = join(cur, name);
        const relPath = rel ? `${rel}/${name}` : name;
        const lst = lstatSync(full);
        if (lst.isDirectory()) walk(full, relPath);
        else if (lst.isFile()) out[relPath] = shaFile(full);
      }
    };
    walk(dirPath, '');
    return out;
  };

  // --- GH-01A: Legacy .state/ is ONLY copy -> default uninstall migrates + SHA-256 verifies -> reinstall reads back ---
  const legHome = join(TEMP_DIR, 'r3-gh01-legacy-home');
  const legEnv = baseChildEnv({ HOME: legHome, USERPROFILE: legHome });
  const legHomeProbe = spawnSync(process.execPath, ['-e', "import('node:os').then(o=>console.log(o.homedir()))"], {
    encoding: 'utf8',
    env: legEnv,
  });
  assert.equal(legHomeProbe.status, 0);
  assert.equal(resolve(legHomeProbe.stdout.trim()).toLowerCase(), resolve(legHome).toLowerCase());

  const legOutsideSentinel = join(TEMP_DIR, 'r3-gh01-outside-sentinel.txt');
  writeFileSync(legOutsideSentinel, 'OUTSIDE_SENTINEL_R3', 'utf8');
  const legSentinelSha = shaFile(legOutsideSentinel);

  const legAppDir = join(legHome, '.gemini', 'config', 'plugins', 'context-monitor');
  const legSharedDir = join(legHome, '.gemini', 'config', 'context-monitor-state');
  const legInst = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'install.mjs'), '--skip-refresh', '--skip-ide'],
    { encoding: 'utf8', env: legEnv },
  );
  assert.equal(legInst.status, 0, `Legacy base install failed:\n${legInst.stdout}\n${legInst.stderr}`);
  assert.ok(!existsSync(legSharedDir), 'Shared state dir must not exist before legacy migration test');

  const legStateDir = join(legAppDir, '.state');
  mkdirSync(join(legStateDir, 'conv'), { recursive: true });
  const legPrefsObj = {
    defaults: { language: 'ja', targetLimit: 222_000, thresholdAction: 'auto_compact', inlineBarMode: 'per_turn', autoOpenOnNewChat: true, hostLocale: 'ja-JP' },
    perConversation: { legacyconv01: { targetLimit: 180_000, thresholdAction: 'warn_only', inlineBarMode: 'off' } },
    updatedAtMs: 1700000123456,
  };
  const legSessionsObj = {
    activeConversationId: 'legacyconv01',
    sessions: {
      legacyconv01: { conversationId: 'legacyconv01', modelName: 'gemini-4-neon', lastEvent: 'Stop', updatedAtMs: 1700000123456 },
    },
  };
  const legConv2Obj = { conversationId: 'legacyconv02', modelName: 'gpt-5', lastEvent: 'PostInvocation', updatedAtMs: 1700000123999 };
  const legActiveObj = { activeConversationId: 'legacyconv02', updatedAtMs: 1700000123999 };
  const legGuardObj = [{ at: 1700000123500, conversationId: 'legacyconv01', tokens: 190000, limit: 180000, action: 'auto_compact' }];

  writeFileSync(join(legStateDir, 'prefs.json'), JSON.stringify(legPrefsObj, null, 2), 'utf8');
  writeFileSync(join(legStateDir, 'sessions.json'), JSON.stringify(legSessionsObj, null, 2), 'utf8');
  writeFileSync(join(legStateDir, 'conv', 'legacyconv02.json'), JSON.stringify(legConv2Obj, null, 2), 'utf8');
  writeFileSync(join(legStateDir, 'active.json'), JSON.stringify(legActiveObj, null, 2), 'utf8');
  writeFileSync(join(legStateDir, 'guard-history.json'), JSON.stringify(legGuardObj, null, 2), 'utf8');
  const legStateHashesBefore = hashTree(legStateDir);

  // Dry-run from self-installed copy reports migration plan with zero mutations
  const legDry = spawnSync(process.execPath, [join(legAppDir, 'uninstall.mjs'), '--dry-run'], {
    encoding: 'utf8',
    cwd: TEMP_DIR,
    env: legEnv,
  });
  assert.equal(legDry.status, 0, legDry.stderr);
  assert.ok(legDry.stdout.includes('Would preserve legacy .state/ data'), `Dry-run must report legacy migration: ${legDry.stdout}`);
  assert.ok(!existsSync(legSharedDir), '--dry-run must not create shared state dir');
  assert.deepEqual(hashTree(legStateDir), legStateHashesBefore, '--dry-run must not mutate .state/');

  // Real default uninstall from self-installed copy preserves ALL legacy .state/ files with exact SHA-256
  const legUn = spawnSync(process.execPath, [join(legAppDir, 'uninstall.mjs')], {
    encoding: 'utf8',
    cwd: TEMP_DIR,
    env: legEnv,
  });
  assert.equal(legUn.status, 0, `Legacy default uninstall failed:\n${legUn.stdout}\n${legUn.stderr}`);
  assert.ok(!existsSync(legAppDir), 'Default uninstall must remove legacy plugin dir after verifying state migration');
  assert.deepEqual(hashTree(legSharedDir), legStateHashesBefore, 'ALL legacy .state/ files must be preserved byte-for-byte in shared state');
  assert.equal(shaFile(legOutsideSentinel), legSentinelSha);

  // Reinstall and verify analyzer.mjs reads back migrated prefs AND sessions!
  const legReinst = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'install.mjs'), '--skip-refresh', '--skip-ide'],
    { encoding: 'utf8', env: legEnv },
  );
  assert.equal(legReinst.status, 0, legReinst.stderr);
  const readbackProbe = spawnSync(
    process.execPath,
    [
      '-e',
      `import(${JSON.stringify(pathToFileURL(join(legAppDir, 'lib', 'analyzer.mjs')).href)}).then(a => {
        const prefs = a.loadPrefsStore();
        const sess = a.loadSessionsState();
        const c1 = a.loadConvState('legacyconv01');
        const c2 = a.loadConvState('legacyconv02');
        console.log(JSON.stringify({ prefs, activeConversationId: sess.activeConversationId, hasC1: Boolean(c1), c1Model: c1?.modelName, hasC2: Boolean(c2), c2Model: c2?.modelName }));
      })`,
    ],
    { encoding: 'utf8', env: legEnv },
  );
  assert.equal(readbackProbe.status, 0, readbackProbe.stderr);
  const rbData = JSON.parse(readbackProbe.stdout.trim());
  assert.equal(rbData.prefs.defaults.language, 'ja', 'Reinstalled analyzer must read back migrated language pref');
  assert.equal(rbData.prefs.defaults.targetLimit, 222_000, 'Reinstalled analyzer must read back migrated targetLimit');
  assert.equal(rbData.prefs.perConversation.legacyconv01.targetLimit, 180_000, 'Reinstalled analyzer must read back per-conversation pref');
  assert.equal(rbData.activeConversationId, 'legacyconv02', 'Reinstalled analyzer must read back migrated activeConversationId');
  assert.equal(rbData.hasC1, true, 'Reinstalled analyzer must read back migrated sessions.json record');
  assert.equal(rbData.c1Model, 'gemini-4-neon');
  assert.equal(rbData.hasC2, true, 'Reinstalled analyzer must read back migrated conv/*.json record');
  assert.equal(rbData.c2Model, 'gpt-5');

  // --- GH-01B: Legacy .state/ conflict aborts BEFORE removing code or overwriting either copy (--dry-run & real) ---
  mkdirSync(join(legAppDir, '.state'), { recursive: true });
  writeFileSync(
    join(legAppDir, '.state', 'prefs.json'),
    JSON.stringify({ defaults: { language: 'fr', targetLimit: 111_000 }, perConversation: {}, updatedAtMs: 1700000999000 }),
    'utf8',
  );
  const conflictLegacySha = shaFile(join(legAppDir, '.state', 'prefs.json'));
  const conflictSharedSha = shaFile(join(legSharedDir, 'prefs.json'));
  for (const args of [['--dry-run'], []]) {
    const confRes = spawnSync(process.execPath, [join(WORKSPACE_ROOT, 'uninstall.mjs'), ...args], {
      encoding: 'utf8',
      cwd: TEMP_DIR,
      env: legEnv,
    });
    assert.notEqual(confRes.status, 0, `Legacy conflict (${args.join(' ') || 'real'}) MUST abort non-zero`);
    assert.ok(confRes.stderr.includes('conflict'), `Expected conflict diagnostic: ${confRes.stderr}`);
    assert.ok(existsSync(join(legAppDir, 'plugin.json')), 'Conflict abort must preserve installed plugin dir');
    assert.equal(shaFile(join(legAppDir, '.state', 'prefs.json')), conflictLegacySha, 'Conflict abort must preserve legacy .state/prefs.json');
    assert.equal(shaFile(join(legSharedDir, 'prefs.json')), conflictSharedSha, 'Conflict abort must preserve shared prefs.json');
  }
  // Once conflict is resolved (identical copy), default uninstall succeeds cleanly
  copyFileSync(join(legSharedDir, 'prefs.json'), join(legAppDir, '.state', 'prefs.json'));
  const legResolvedUn = spawnSync(process.execPath, [join(WORKSPACE_ROOT, 'uninstall.mjs')], {
    encoding: 'utf8',
    cwd: TEMP_DIR,
    env: legEnv,
  });
  assert.equal(legResolvedUn.status, 0, legResolvedUn.stderr);
  assert.ok(!existsSync(legAppDir));
  assert.equal(shaFile(join(legSharedDir, 'prefs.json')), conflictSharedSha);

  // --- GH-01B2: Legacy .state/ ONLY copy + backup failure (--keep-prefs) & Windows lock + retry ---
  const bkLegHome = join(TEMP_DIR, 'r3-gh01-legacy-bk-lock-home');
  const bkLegEnv = baseChildEnv({ HOME: bkLegHome, USERPROFILE: bkLegHome });
  const bkLegApp = join(bkLegHome, '.gemini', 'config', 'plugins', 'context-monitor');
  const bkLegShared = join(bkLegHome, '.gemini', 'config', 'context-monitor-state');
  const bkLegBackupFile = join(bkLegHome, '.gemini', 'config', 'context-monitor-prefs.backup.json');
  assert.equal(
    spawnSync(process.execPath, [join(WORKSPACE_ROOT, 'install.mjs'), '--skip-refresh', '--skip-ide'], {
      encoding: 'utf8',
      env: bkLegEnv,
    }).status,
    0,
  );
  mkdirSync(join(bkLegApp, '.state'), { recursive: true });
  writeFileSync(
    join(bkLegApp, '.state', 'prefs.json'),
    JSON.stringify({ defaults: { language: 'it', targetLimit: 175_000 }, perConversation: {}, updatedAtMs: 1700000555000 }),
    'utf8',
  );
  const bkLegPrefsSha = shaFile(join(bkLegApp, '.state', 'prefs.json'));
  // Block backup destination with a directory -> --keep-prefs MUST fail BEFORE migrating or deleting
  mkdirSync(bkLegBackupFile, { recursive: true });
  writeFileSync(join(bkLegBackupFile, 'block.txt'), 'block', 'utf8');
  const bkLegFail = spawnSync(process.execPath, [join(bkLegApp, 'uninstall.mjs'), '--keep-prefs'], {
    encoding: 'utf8',
    cwd: TEMP_DIR,
    env: bkLegEnv,
  });
  assert.notEqual(bkLegFail.status, 0, 'Legacy .state/ --keep-prefs MUST fail when backup path is blocked');
  assert.equal(shaFile(join(bkLegApp, '.state', 'prefs.json')), bkLegPrefsSha, 'Blocked backup must preserve original .state/prefs.json');
  assert.ok(!existsSync(bkLegShared), 'Blocked backup must abort before migrating legacy .state/');
  rmSync(bkLegBackupFile, { recursive: true, force: true });

  if (process.platform === 'win32') {
    const legLockedFile = join(bkLegApp, '.state', 'prefs.json');
    const psExcl = `$s = [System.IO.File]::Open('${legLockedFile.replace(/'/g, "''")}', 'Open', 'ReadWrite', 'None'); [Console]::Out.WriteLine('EXCL_LOCKED'); [Console]::Out.Flush(); Start-Sleep -Seconds 30; $s.Close()`;
    const exclProc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psExcl], { stdio: ['ignore', 'pipe', 'pipe'] });
    await new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('Timed out acquiring exclusive legacy state lock')), 8000);
      exclProc.stdout.on('data', (c) => {
        if (String(c).includes('EXCL_LOCKED')) {
          clearTimeout(t);
          res();
        }
      });
      exclProc.once('exit', (code) => {
        clearTimeout(t);
        rej(new Error(`Exclusive locker exited early: ${code}`));
      });
    });
    try {
      const lockFail = spawnSync(process.execPath, [join(bkLegApp, 'uninstall.mjs')], {
        encoding: 'utf8',
        cwd: TEMP_DIR,
        env: bkLegEnv,
      });
      assert.notEqual(lockFail.status, 0, 'Unreadable locked legacy .state/prefs.json MUST fail uninstall');
      assert.ok(existsSync(join(bkLegApp, 'plugin.json')), 'Locked legacy .state/ must keep plugin installation intact for retry');
      assert.ok(!existsSync(bkLegShared), 'Locked legacy .state/ must not create partial shared state');
    } finally {
      exclProc.kill();
      await new Promise((r) => exclProc.once('exit', r));
    }
  }
  const bkLegRetryOk = spawnSync(process.execPath, [join(bkLegApp, 'uninstall.mjs'), '--keep-prefs'], {
    encoding: 'utf8',
    cwd: TEMP_DIR,
    env: bkLegEnv,
  });
  assert.equal(bkLegRetryOk.status, 0, `Legacy .state/ retry after unblock/unlock must succeed:\n${bkLegRetryOk.stdout}\n${bkLegRetryOk.stderr}`);
  assert.ok(!existsSync(bkLegApp));
  assert.equal(shaFile(bkLegBackupFile), bkLegPrefsSha, 'Verified backup must match legacy .state/prefs.json byte-for-byte');
  assert.equal(shaFile(join(bkLegShared, 'prefs.json')), bkLegPrefsSha, 'Migrated shared prefs.json must match legacy .state/prefs.json byte-for-byte');

  // --- GH-01C: Custom target resolved-path scope isolation (inherited env vars, PLUGIN_DATA, ANTIGRAVITY_PLUGIN_DATA, subpath, junction) ---
  const scopeHome = join(TEMP_DIR, 'r3-gh01-scope-home');
  const scopeEnv = baseChildEnv({ HOME: scopeHome, USERPROFILE: scopeHome });
  const scopeShared = join(scopeHome, '.gemini', 'config', 'context-monitor-state');
  const scopeHostDef = join(scopeHome, '.gemini', 'antigravity', 'plugin_data', 'context-monitor');
  const scopeHostCustom = join(TEMP_DIR, 'r3-gh01-host-plugin-data-custom');
  const scopeDedicated = join(TEMP_DIR, 'r3-gh01-dedicated-custom-state');
  mkdirSync(join(scopeShared, 'conv'), { recursive: true });
  mkdirSync(scopeHostDef, { recursive: true });
  mkdirSync(scopeHostCustom, { recursive: true });
  mkdirSync(scopeDedicated, { recursive: true });
  writeFileSync(join(scopeShared, 'prefs.json'), JSON.stringify({ defaults: { language: 'vi' }, perConversation: {}, updatedAtMs: 5000 }), 'utf8');
  writeFileSync(join(scopeShared, 'conv', 'keepme0001.json'), JSON.stringify({ conversationId: 'keepme0001' }), 'utf8');
  writeFileSync(join(scopeHostDef, 'prefs.json'), JSON.stringify({ defaults: { language: 'en' }, perConversation: {}, updatedAtMs: 4000 }), 'utf8');
  writeFileSync(join(scopeHostCustom, 'prefs.json'), JSON.stringify({ defaults: { language: 'de' }, perConversation: {}, updatedAtMs: 4500 }), 'utf8');
  writeFileSync(join(scopeDedicated, 'prefs.json'), JSON.stringify({ defaults: { language: 'ko' }, perConversation: {}, updatedAtMs: 6000 }), 'utf8');

  const scopeCustomApp = join(TEMP_DIR, 'r3-gh01-scope-custom-app');
  const scopeCustomIde = join(TEMP_DIR, 'r3-gh01-scope-custom-ide');
  assert.equal(
    spawnSync(process.execPath, [join(WORKSPACE_ROOT, 'install.mjs'), '--target', scopeCustomApp, '--ide-ext-dir', scopeCustomIde, '--skip-refresh'], {
      encoding: 'utf8',
      env: scopeEnv,
    }).status,
    0,
  );
  const scopeSnap = () => ({
    shared: shaFile(join(scopeShared, 'prefs.json')),
    sharedConv: shaFile(join(scopeShared, 'conv', 'keepme0001.json')),
    hostDef: shaFile(join(scopeHostDef, 'prefs.json')),
    hostCustom: shaFile(join(scopeHostCustom, 'prefs.json')),
    dedicated: shaFile(join(scopeDedicated, 'prefs.json')),
    customAppExists: existsSync(join(scopeCustomApp, 'plugin.json')),
    customIdeCount: JSON.parse(readFileSync(join(scopeCustomIde, 'extensions.json'), 'utf8')).length,
  });
  const scopeBefore = scopeSnap();

  // Junction / symlink pointing into profile shared state
  const scopeJunction = join(TEMP_DIR, 'r3-gh01-shared-link');
  try {
    symlinkSync(scopeShared, scopeJunction, process.platform === 'win32' ? 'junction' : 'dir');
  } catch {
    // skip symlink subcase only if OS denies both junction and symlink
  }

  const forbiddenOverrideCases = [
    { label: 'inherited shared state', env: { CONTEXT_MONITOR_STATE_DIR: scopeShared } },
    { label: 'nested subpath of shared state', env: { CONTEXT_MONITOR_STATE_DIR: join(scopeShared, 'conv') } },
    { label: 'default host plugin_data', env: { CONTEXT_MONITOR_STATE_DIR: scopeHostDef } },
    { label: 'PLUGIN_DATA overlap', env: { PLUGIN_DATA: scopeHostCustom, CONTEXT_MONITOR_STATE_DIR: scopeHostCustom } },
    { label: 'ANTIGRAVITY_PLUGIN_DATA overlap', env: { ANTIGRAVITY_PLUGIN_DATA: scopeHostCustom, CONTEXT_MONITOR_STATE_DIR: scopeHostCustom } },
  ];
  if (existsSync(scopeJunction)) {
    forbiddenOverrideCases.push({ label: 'junction/symlink to shared state', env: { CONTEXT_MONITOR_STATE_DIR: scopeJunction } });
  }

  for (const tc of forbiddenOverrideCases) {
    for (const modeArgs of [['--dry-run'], []]) {
      const r = spawnSync(
        process.execPath,
        [join(scopeCustomApp, 'uninstall.mjs'), '--ide-ext-dir', scopeCustomIde, '--remove-data', ...modeArgs],
        { encoding: 'utf8', cwd: TEMP_DIR, env: { ...scopeEnv, ...tc.env } },
      );
      assert.notEqual(r.status, 0, `Custom --remove-data (${tc.label}, ${modeArgs[0] || 'real'}) MUST exit non-zero`);
      assert.deepEqual(scopeSnap(), scopeBefore, `Refused custom --remove-data (${tc.label}, ${modeArgs[0] || 'real'}) MUST NOT uninstall or mutate anything`);
    }
  }
  // Custom IDE-only with inherited shared state override must ALSO refuse before touching IDE
  const ideOnlyRefuse = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'uninstall.mjs'), '--ide-ext-dir', scopeCustomIde, '--remove-data'],
    { encoding: 'utf8', env: { ...scopeEnv, CONTEXT_MONITOR_STATE_DIR: scopeShared } },
  );
  assert.notEqual(ideOnlyRefuse.status, 0, 'Custom IDE-only --remove-data targeting shared state MUST refuse');
  assert.deepEqual(scopeSnap(), scopeBefore);

  // Dedicated override (outside profile shared/host state) succeeds with --remove-data --keep-prefs and preserves all profile sentinels
  const dedicatedDry = spawnSync(
    process.execPath,
    [join(scopeCustomApp, 'uninstall.mjs'), '--ide-ext-dir', scopeCustomIde, '--remove-data', '--keep-prefs', '--dry-run'],
    { encoding: 'utf8', cwd: TEMP_DIR, env: { ...scopeEnv, CONTEXT_MONITOR_STATE_DIR: scopeDedicated } },
  );
  assert.equal(dedicatedDry.status, 0, dedicatedDry.stderr);
  assert.deepEqual(scopeSnap(), scopeBefore, 'Dedicated --dry-run must not mutate anything');

  const dedicatedReal = spawnSync(
    process.execPath,
    [join(scopeCustomApp, 'uninstall.mjs'), '--ide-ext-dir', scopeCustomIde, '--remove-data', '--keep-prefs'],
    { encoding: 'utf8', cwd: TEMP_DIR, env: { ...scopeEnv, CONTEXT_MONITOR_STATE_DIR: scopeDedicated } },
  );
  assert.equal(dedicatedReal.status, 0, `Dedicated custom uninstall failed:\n${dedicatedReal.stdout}\n${dedicatedReal.stderr}`);
  assert.ok(!existsSync(scopeCustomApp), 'Custom App dir must be removed');
  assert.ok(!existsSync(scopeDedicated), 'Dedicated custom state dir must be removed');
  const dedicatedBackup = join(dirname(scopeDedicated), 'context-monitor-prefs.backup.json');
  assert.ok(existsSync(dedicatedBackup), 'Custom --keep-prefs backup must be written beside dedicated state dir');
  assert.equal(shaFile(dedicatedBackup), scopeBefore.dedicated, 'Custom --keep-prefs backup must match SHA-256 byte-for-byte');
  assert.ok(!existsSync(join(scopeHome, '.gemini', 'config', 'context-monitor-prefs.backup.json')), 'Custom target must NEVER write backup into profile ~/.gemini/config/');
  assert.equal(shaFile(join(scopeShared, 'prefs.json')), scopeBefore.shared);
  assert.equal(shaFile(join(scopeHostDef, 'prefs.json')), scopeBefore.hostDef);
  assert.equal(shaFile(join(scopeHostCustom, 'prefs.json')), scopeBefore.hostCustom);

  // --- GH-01D: Default target with PLUGIN_DATA & ANTIGRAVITY_PLUGIN_DATA deletes ONLY resolved dir & leaves shared mirror intact ---
  const hostVarApp = join(scopeHome, '.gemini', 'config', 'plugins', 'context-monitor');
  assert.equal(
    spawnSync(process.execPath, [join(WORKSPACE_ROOT, 'install.mjs'), '--skip-refresh', '--skip-ide'], {
      encoding: 'utf8',
      env: scopeEnv,
    }).status,
    0,
  );
  for (const envName of ['PLUGIN_DATA', 'ANTIGRAVITY_PLUGIN_DATA']) {
    const pvDry = spawnSync(process.execPath, [join(hostVarApp, 'uninstall.mjs'), '--remove-data', '--dry-run'], {
      encoding: 'utf8',
      cwd: TEMP_DIR,
      env: { ...scopeEnv, [envName]: scopeHostCustom },
    });
    assert.equal(pvDry.status, 0, pvDry.stderr);
    assert.ok(pvDry.stdout.includes(scopeHostCustom), `${envName} dry-run must target resolved host plugin-data dir`);
    assert.ok(pvDry.stdout.includes(scopeShared), `${envName} dry-run must report untouched shared mirror`);
  }
  const pvReal = spawnSync(process.execPath, [join(hostVarApp, 'uninstall.mjs'), '--remove-data', '--keep-prefs'], {
    encoding: 'utf8',
    cwd: TEMP_DIR,
    env: { ...scopeEnv, PLUGIN_DATA: scopeHostCustom },
  });
  assert.equal(pvReal.status, 0, pvReal.stderr);
  assert.ok(!existsSync(hostVarApp));
  assert.ok(!existsSync(scopeHostCustom), 'Resolved PLUGIN_DATA dir must be deleted');
  assert.equal(shaFile(join(scopeShared, 'prefs.json')), scopeBefore.shared, 'Untouched shared state mirror must remain byte-identical');
  assert.equal(shaFile(join(scopeHostDef, 'prefs.json')), scopeBefore.hostDef, 'Untouched default host plugin_data must remain byte-identical');

  // --- GH-03: Unified staging MCP/UI verification & rollback on BOTH install.mjs AND deploy-to-antigravity.mjs ---
  const gh03RepoCopy = join(TEMP_DIR, 'r3-gh03-repo-copy');
  mkdirSync(gh03RepoCopy, { recursive: true });
  for (const f of ['install.mjs', 'uninstall.mjs', 'LICENSE', 'NOTICE', 'TRADEMARK.md', 'THIRD_PARTY_NOTICES.md', 'README.md']) {
    copyFileSync(join(WORKSPACE_ROOT, f), join(gh03RepoCopy, f));
  }
  cpSync(join(WORKSPACE_ROOT, 'scripts'), join(gh03RepoCopy, 'scripts'), { recursive: true });
  cpSync(join(WORKSPACE_ROOT, 'ide-extension'), join(gh03RepoCopy, 'ide-extension'), { recursive: true });
  mkdirSync(join(gh03RepoCopy, 'plugin'), { recursive: true });
  for (const entry of readdirSync(PLUGIN_DIR)) {
    if (entry === 'node_modules' || entry === '.state') continue;
    cpSync(join(PLUGIN_DIR, entry), join(gh03RepoCopy, 'plugin', entry), { recursive: true });
  }

  const copyBundlePath = join(gh03RepoCopy, 'plugin', 'server', 'mcp-server.bundle.mjs');
  const copyUiPath = join(gh03RepoCopy, 'plugin', 'server', 'ui.html');
  const origBundleBuf = readFileSync(copyBundlePath);
  const origUiBuf = readFileSync(copyUiPath);

  const r3Home = join(TEMP_DIR, 'r3-gh03-home');
  const r3Env = baseChildEnv({ HOME: r3Home, USERPROFILE: r3Home });
  const r3App = join(r3Home, '.gemini', 'config', 'plugins', 'context-monitor');
  const r3Ide = join(r3Home, '.antigravity-ide', 'extensions');
  const r3Shared = join(r3Home, '.gemini', 'config', 'context-monitor-state');
  mkdirSync(r3Shared, { recursive: true });
  writeFileSync(join(r3Shared, 'prefs.json'), JSON.stringify({ defaults: { language: 'vi' }, perConversation: {} }), 'utf8');

  async function verifyLiveAppMcp(appDir) {
    const client = spawnMcpClient(join(appDir, 'server', 'mcp-server.bundle.mjs'), {
      env: { CONTEXT_MONITOR_STATE_DIR: join(TEMP_DIR, `r3-mcp-probe-${Date.now()}`) },
    });
    try {
      const init = await client.rpc(1, 'initialize', {
        protocolVersion: '2024-11-05',
        capabilities: { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } },
        clientInfo: { name: 'r3-verifier', version: '3.6.0' },
      });
      assert.equal(init?.result?.serverInfo?.version, '3.6.0');
      const tools = await client.rpc(2, 'tools/list');
      assert.equal(tools?.result?.tools?.length, 6);
      const resRead = await client.rpc(3, 'resources/read', { uri: 'ui://context-monitor/panel.html' });
      assert.equal(resRead?.result?.contents?.[0]?.text, readFileSync(join(appDir, 'server', 'ui.html'), 'utf8'));
    } finally {
      client.close();
    }
  }

  const brokenArtifactCases = [
    { label: '0-byte MCP bundle', mutate: () => writeFileSync(copyBundlePath, '', 'utf8') },
    { label: 'non-MCP valid JS bundle', mutate: () => writeFileSync(copyBundlePath, 'setTimeout(() => {}, 10);\n', 'utf8') },
    { label: 'missing ui.html', mutate: () => rmSync(copyUiPath, { force: true }) },
    { label: '0-byte ui.html', mutate: () => writeFileSync(copyUiPath, '', 'utf8') },
    { label: 'corrupt ui.html', mutate: () => writeFileSync(copyUiPath, '<html>broken</html>', 'utf8') },
  ];

  // Fresh install & deploy failures MUST leave fresh target completely absent & zero .cm-stage-*
  for (const bc of brokenArtifactCases) {
    writeFileSync(copyBundlePath, origBundleBuf);
    writeFileSync(copyUiPath, origUiBuf);
    bc.mutate();
    const freshApp = join(TEMP_DIR, `r3-gh03-fresh-${bc.label.replace(/[^a-z0-9]/gi, '-')}`);
    for (const [label, scriptRel, extraArgs] of [
      ['install', 'install.mjs', ['--target', freshApp, '--skip-ide', '--skip-refresh']],
      ['deploy', join('scripts', 'deploy-to-antigravity.mjs'), ['--target', freshApp, '--skip-build', '--skip-ide', '--skip-refresh']],
    ]) {
      const res = spawnSync(process.execPath, [join(gh03RepoCopy, scriptRel), ...extraArgs], {
        encoding: 'utf8',
        env: r3Env,
      });
      assert.notEqual(res.status, 0, `Fresh ${label} with ${bc.label} MUST fail non-zero`);
      assert.ok(!existsSync(freshApp), `Fresh ${label} failure (${bc.label}) MUST leave target absent`);
      const stages = readdirSync(dirname(freshApp)).filter((n) => n.startsWith(`.cm-stage-${basename(freshApp)}`));
      assert.deepEqual(stages, [], `Fresh ${label} failure (${bc.label}) MUST clean .cm-stage-*`);
    }
  }

  // Restore valid artifacts and perform initial working install (App + IDE + legacy .state/)
  writeFileSync(copyBundlePath, origBundleBuf);
  writeFileSync(copyUiPath, origUiBuf);
  assert.equal(
    spawnSync(process.execPath, [join(gh03RepoCopy, 'install.mjs'), '--target', r3App, '--ide-ext-dir', r3Ide, '--skip-refresh'], {
      encoding: 'utf8',
      env: r3Env,
    }).status,
    0,
  );
  mkdirSync(join(r3App, '.state'), { recursive: true });
  writeFileSync(join(r3App, '.state', 'prefs.json'), JSON.stringify({ defaults: { language: 'es' }, perConversation: {} }), 'utf8');
  await verifyLiveAppMcp(r3App);
  const workingAppTree = hashTree(r3App);
  const workingIdeTree = hashTree(r3Ide);
  const workingSharedSha = shaFile(join(r3Shared, 'prefs.json'));

  // Upgrade failures with broken MCP/UI artifacts MUST preserve working App, IDE, registry, state & live MCP
  for (const bc of brokenArtifactCases) {
    writeFileSync(copyBundlePath, origBundleBuf);
    writeFileSync(copyUiPath, origUiBuf);
    bc.mutate();
    for (const [label, scriptRel, extraArgs] of [
      ['install', 'install.mjs', ['--target', r3App, '--ide-ext-dir', r3Ide, '--skip-refresh']],
      ['deploy', join('scripts', 'deploy-to-antigravity.mjs'), ['--target', r3App, '--ide-ext-dir', r3Ide, '--skip-build', '--skip-refresh']],
    ]) {
      const res = spawnSync(process.execPath, [join(gh03RepoCopy, scriptRel), ...extraArgs], {
        encoding: 'utf8',
        env: r3Env,
      });
      assert.notEqual(res.status, 0, `Upgrade ${label} with ${bc.label} MUST fail non-zero`);
      assert.deepEqual(hashTree(r3App), workingAppTree, `Upgrade ${label} failure (${bc.label}) MUST preserve App hashes`);
      assert.deepEqual(hashTree(r3Ide), workingIdeTree, `Upgrade ${label} failure (${bc.label}) MUST preserve IDE/registry hashes`);
      assert.equal(shaFile(join(r3Shared, 'prefs.json')), workingSharedSha, `Upgrade ${label} failure (${bc.label}) MUST preserve shared state`);
    }
  }
  await verifyLiveAppMcp(r3App);

  // Restore valid artifacts and test Windows write-locked extensions.json rollback & unlock retry (fresh + upgrade, install + deploy)
  writeFileSync(copyBundlePath, origBundleBuf);
  writeFileSync(copyUiPath, origUiBuf);
  if (process.platform === 'win32') {
    const acquireReadShareLock = async (filePath) => {
      const psCmd = `$s = [System.IO.File]::Open('${filePath.replace(/'/g, "''")}', 'Open', 'Read', 'Read'); [Console]::Out.WriteLine('REG_LOCKED'); [Console]::Out.Flush(); Start-Sleep -Seconds 30; $s.Close()`;
      const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psCmd], { stdio: ['ignore', 'pipe', 'pipe'] });
      await new Promise((res, rej) => {
        const t = setTimeout(() => rej(new Error(`Timed out locking ${filePath}`)), 8000);
        p.stdout.on('data', (c) => {
          if (String(c).includes('REG_LOCKED')) {
            clearTimeout(t);
            res();
          }
        });
        p.once('exit', (code) => {
          clearTimeout(t);
          rej(new Error(`Registry locker exited early: ${code}`));
        });
      });
      return async () => {
        p.kill();
        await new Promise((r) => p.once('exit', r));
      };
    };

    // Upgrade rollback under locked extensions.json (install + deploy)
    const releaseUpgradeLock = await acquireReadShareLock(join(r3Ide, 'extensions.json'));
    try {
      for (const [label, scriptRel, extraArgs] of [
        ['install', 'install.mjs', ['--target', r3App, '--ide-ext-dir', r3Ide, '--skip-refresh']],
        ['deploy', join('scripts', 'deploy-to-antigravity.mjs'), ['--target', r3App, '--ide-ext-dir', r3Ide, '--skip-build', '--skip-refresh']],
      ]) {
        const res = spawnSync(process.execPath, [join(gh03RepoCopy, scriptRel), ...extraArgs], {
          encoding: 'utf8',
          env: r3Env,
        });
        assert.notEqual(res.status, 0, `Locked-registry upgrade ${label} MUST fail non-zero`);
        assert.deepEqual(hashTree(r3App), workingAppTree, `Locked-registry upgrade ${label} MUST roll back App byte-for-byte`);
        assert.deepEqual(hashTree(r3Ide), workingIdeTree, `Locked-registry upgrade ${label} MUST roll back IDE & registry byte-for-byte`);
        assert.equal(shaFile(join(r3Shared, 'prefs.json')), workingSharedSha);
      }
    } finally {
      await releaseUpgradeLock();
    }
    await verifyLiveAppMcp(r3App);

    // Retry upgrade after unlock succeeds for both install & deploy
    for (const [label, scriptRel, extraArgs] of [
      ['install', 'install.mjs', ['--target', r3App, '--ide-ext-dir', r3Ide, '--skip-refresh']],
      ['deploy', join('scripts', 'deploy-to-antigravity.mjs'), ['--target', r3App, '--ide-ext-dir', r3Ide, '--skip-build', '--skip-refresh']],
    ]) {
      const res = spawnSync(process.execPath, [join(gh03RepoCopy, scriptRel), ...extraArgs], {
        encoding: 'utf8',
        env: r3Env,
      });
      assert.equal(res.status, 0, `Unlocked retry ${label} must succeed:\n${res.stdout}\n${res.stderr}`);
      assert.equal(shaFile(join(r3App, '.state', 'prefs.json')), workingAppTree['.state/prefs.json'], `${label} retry must preserve .state/prefs.json`);
    }
    await verifyLiveAppMcp(r3App);

    // Fresh install/deploy rollback under locked extensions.json leaves fresh App target absent & IDE clean
    const freshLockIde = join(TEMP_DIR, 'r3-gh03-fresh-lock-ide');
    mkdirSync(freshLockIde, { recursive: true });
    const freshRegPath = join(freshLockIde, 'extensions.json');
    writeFileSync(freshRegPath, JSON.stringify([{ identifier: { id: 'other.ext' }, version: '1.0.0' }]), 'utf8');
    const freshIdeBefore = hashTree(freshLockIde);
    const releaseFreshLock = await acquireReadShareLock(freshRegPath);
    try {
      for (const [label, scriptRel, extraArgs] of [
        ['install', 'install.mjs', ['--ide-ext-dir', freshLockIde, '--skip-refresh']],
        ['deploy', join('scripts', 'deploy-to-antigravity.mjs'), ['--ide-ext-dir', freshLockIde, '--skip-build', '--skip-refresh']],
      ]) {
        const freshTarget = join(TEMP_DIR, `r3-gh03-fresh-lock-app-${label}`);
        const res = spawnSync(process.execPath, [join(gh03RepoCopy, scriptRel), '--target', freshTarget, ...extraArgs], {
          encoding: 'utf8',
          env: r3Env,
        });
        assert.notEqual(res.status, 0, `Locked-registry fresh ${label} MUST fail non-zero`);
        assert.ok(!existsSync(freshTarget), `Locked-registry fresh ${label} MUST roll back and remove fresh App dir`);
        assert.deepEqual(hashTree(freshLockIde), freshIdeBefore, `Locked-registry fresh ${label} MUST leave IDE dir and registry unchanged`);
      }
    } finally {
      await releaseFreshLock();
    }

    // Rollback-failure diagnostic test: when target cannot be removed during rollback, swapStagedPluginDir().rollback()
    // MUST return ok=false with exact backupDir path preserved on disk for manual recovery!
    const rbTestParent = join(TEMP_DIR, 'r3-gh03-rollback-diag');
    const rbTarget = join(rbTestParent, 'app');
    const rbStage = join(rbTestParent, '.cm-stage-app-test');
    mkdirSync(rbTarget, { recursive: true });
    mkdirSync(rbStage, { recursive: true });
    writeFileSync(join(rbTarget, 'old.txt'), 'OLD_WORKING', 'utf8');
    writeFileSync(join(rbStage, 'new.txt'), 'NEW_STAGED', 'utf8');
    const sw = installerMod.swapStagedPluginDir(rbStage, rbTarget, { mode: 'upgrade', copyPreserveDirs: [] });
    assert.equal(sw.ok, true);
    assert.ok(sw.backupDir && existsSync(join(sw.backupDir, 'old.txt')), 'Backup dir must hold old working install');
    const releaseRbLock = await acquireReadShareLock(join(rbTarget, 'new.txt'));
    try {
      const rbDiag = sw.rollback();
      assert.equal(rbDiag.ok, false, 'Rollback MUST report failure when target file is locked');
      assert.ok(rbDiag.backupDir && existsSync(join(rbDiag.backupDir, 'old.txt')), 'Failed rollback MUST preserve and report exact backupDir path');
      assert.equal(rbDiag.targetExists, true);
      assert.ok(String(rbDiag.error).length > 0);
    } finally {
      await releaseRbLock();
    }
    rmSync(rbTestParent, { recursive: true, force: true });

    // Windows live-CWD upgrade & in-place rollback tests:
    // Simulates a live Antigravity App MCP server holding cwd = targetDir (which makes root renameSync return EBUSY).
    const holdDirectoryCwd = async (dirPath) => {
      const child = spawn(
        process.execPath,
        ['-e', 'process.stdout.write("CWD_READY\\n"); process.stdin.resume(); setInterval(() => {}, 10000);'],
        { cwd: dirPath, stdio: ['pipe', 'pipe', 'pipe'] },
      );
      await new Promise((res, rej) => {
        const timer = setTimeout(() => rej(new Error('Timed out waiting for Windows CWD holder child')), 5000);
        let buf = '';
        child.stdout.on('data', (chunk) => {
          buf += chunk.toString('utf8');
          if (buf.includes('CWD_READY')) {
            clearTimeout(timer);
            res();
          }
        });
        child.once('exit', (code) => {
          clearTimeout(timer);
          rej(new Error(`Windows CWD holder exited early with code ${code}`));
        });
      });
      return async () => {
        if (child.exitCode !== null) return;
        await new Promise((res) => {
          const timer = setTimeout(res, 1500);
          child.once('exit', () => {
            clearTimeout(timer);
            res();
          });
          try {
            child.kill();
          } catch {
            clearTimeout(timer);
            res();
          }
        });
      };
    };

    const assertNoTempSiblings = (targetPath, contextLabel) => {
      const parent = dirname(targetPath);
      const leftovers = readdirSync(parent).filter(
        (n) => n.startsWith('.cm-stage-') || n.startsWith('.cm-backup-'),
      );
      assert.deepEqual(leftovers, [], `${contextLabel}: must leave zero .cm-stage/.cm-backup leftovers in parent`);
      const scratchDir = join(dirname(parent), '.context-monitor-staging');
      assert.ok(!existsSync(scratchDir), `${contextLabel}: must clean up empty .context-monitor-staging scratch dir`);
    };

    // 1) Live CWD-locked upgrade succeeds via transactional in-place swap for both deploy & install
    mkdirSync(join(r3App, 'node_modules', 'keep-mod'), { recursive: true });
    writeFileSync(join(r3App, 'node_modules', 'keep-mod', 'index.js'), 'export const keep = true;\n', 'utf8');
    const keepNodeModSha = shaFile(join(r3App, 'node_modules', 'keep-mod', 'index.js'));
    const keepLegacyStateSha = shaFile(join(r3App, '.state', 'prefs.json'));

    const releaseCwdHolder = await holdDirectoryCwd(r3App);
    try {
      // Seed obsolete dir & modified README to prove in-place sync both updates and prunes cleanly
      mkdirSync(join(r3App, 'sidecars'), { recursive: true });
      writeFileSync(join(r3App, 'sidecars', 'obsolete.mjs'), '// old sidecar\n', 'utf8');
      writeFileSync(join(r3App, 'README.md'), 'OLD_LIVE_README_BEFORE_CWD_DEPLOY\n', 'utf8');

      const deployCwdRes = spawnSync(
        process.execPath,
        [join(gh03RepoCopy, 'scripts', 'deploy-to-antigravity.mjs'), '--target', r3App, '--ide-ext-dir', r3Ide, '--skip-build', '--skip-refresh'],
        { encoding: 'utf8', env: r3Env },
      );
      assert.equal(deployCwdRes.status, 0, `Windows CWD-locked deploy must succeed:\n${deployCwdRes.stdout}\n${deployCwdRes.stderr}`);
      assert.ok(deployCwdRes.stdout.includes('swap=in-place-live'), `Windows CWD-locked deploy should report swap=in-place-live:\n${deployCwdRes.stdout}`);
      assert.ok(!existsSync(join(r3App, 'sidecars')), 'In-place deploy must prune obsolete sidecars/');
      assert.equal(shaFile(join(r3App, 'README.md')), shaFile(join(gh03RepoCopy, 'plugin', 'README.md')), 'In-place deploy must update README.md');
      assert.equal(shaFile(join(r3App, '.state', 'prefs.json')), keepLegacyStateSha, 'In-place deploy must preserve .state/prefs.json');
      assert.equal(shaFile(join(r3App, 'node_modules', 'keep-mod', 'index.js')), keepNodeModSha, 'In-place deploy must preserve node_modules/');
      assertNoTempSiblings(r3App, 'CWD-locked deploy');
      await verifyLiveAppMcp(r3App);

      // Same live CWD-locked upgrade with install.mjs
      writeFileSync(join(r3App, 'README.md'), 'OLD_LIVE_README_BEFORE_CWD_INSTALL\n', 'utf8');
      const installCwdRes = spawnSync(
        process.execPath,
        [join(gh03RepoCopy, 'install.mjs'), '--target', r3App, '--ide-ext-dir', r3Ide, '--skip-refresh'],
        { encoding: 'utf8', env: r3Env },
      );
      assert.equal(installCwdRes.status, 0, `Windows CWD-locked install must succeed:\n${installCwdRes.stdout}\n${installCwdRes.stderr}`);
      assert.ok(installCwdRes.stdout.includes('swap=in-place-live'), `Windows CWD-locked install should report swap=in-place-live:\n${installCwdRes.stdout}`);
      assert.equal(shaFile(join(r3App, 'README.md')), shaFile(join(gh03RepoCopy, 'plugin', 'README.md')));
      assert.equal(shaFile(join(r3App, '.state', 'prefs.json')), keepLegacyStateSha);
      assertNoTempSiblings(r3App, 'CWD-locked install');
      await verifyLiveAppMcp(r3App);

      // 2) Live CWD-locked upgrade + locked IDE extensions.json -> full in-place rollback byte-for-byte, then unlock retry succeeds
      mkdirSync(join(r3App, 'sidecars'), { recursive: true });
      writeFileSync(join(r3App, 'sidecars', 'keep-on-rollback.mjs'), '// must return on rollback\n', 'utf8');
      writeFileSync(join(r3App, 'README.md'), 'PRE_INPLACE_ROLLBACK_SENTINEL\n', 'utf8');
      const cwdAppBeforeRb = hashTree(r3App);
      const cwdIdeBeforeRb = hashTree(r3Ide);
      const releaseCwdIdeLock = await acquireReadShareLock(join(r3Ide, 'extensions.json'));
      try {
        const rbRes = spawnSync(
          process.execPath,
          [join(gh03RepoCopy, 'scripts', 'deploy-to-antigravity.mjs'), '--target', r3App, '--ide-ext-dir', r3Ide, '--skip-build', '--skip-refresh'],
          { encoding: 'utf8', env: r3Env },
        );
        assert.notEqual(rbRes.status, 0, 'CWD-locked deploy with locked extensions.json MUST fail non-zero');
        assert.deepEqual(hashTree(r3App), cwdAppBeforeRb, 'CWD-locked deploy MUST roll back App byte-for-byte including pruned sidecars/');
        assert.deepEqual(hashTree(r3Ide), cwdIdeBeforeRb, 'CWD-locked deploy MUST roll back IDE & registry byte-for-byte');
        assert.equal(shaFile(join(r3Shared, 'prefs.json')), workingSharedSha);
        assertNoTempSiblings(r3App, 'CWD-locked deploy rollback');
      } finally {
        await releaseCwdIdeLock();
      }
      await verifyLiveAppMcp(r3App);

      // Retry while CWD child is STILL running succeeds cleanly after IDE lock release
      const retryCwdRes = spawnSync(
        process.execPath,
        [join(gh03RepoCopy, 'scripts', 'deploy-to-antigravity.mjs'), '--target', r3App, '--ide-ext-dir', r3Ide, '--skip-build', '--skip-refresh'],
        { encoding: 'utf8', env: r3Env },
      );
      assert.equal(retryCwdRes.status, 0, `CWD-locked deploy retry after IDE unlock must succeed:\n${retryCwdRes.stdout}\n${retryCwdRes.stderr}`);
      assert.ok(!existsSync(join(r3App, 'sidecars')));
      assertNoTempSiblings(r3App, 'CWD-locked deploy retry');

      // 3) Locked file inside targetDir (FileShare.Read on modified plugin.json) fails midway and rolls back earlier files cleanly
      writeFileSync(join(r3App, 'README.md'), 'PRE_FILELOCK_ROLLBACK_README\n', 'utf8');
      const curPluginJson = readFileSync(join(r3App, 'plugin.json'), 'utf8');
      writeFileSync(join(r3App, 'plugin.json'), curPluginJson + '\n', 'utf8');
      const appBeforeFileLock = hashTree(r3App);
      const releasePluginJsonLock = await acquireReadShareLock(join(r3App, 'plugin.json'));
      try {
        const lockFailRes = spawnSync(
          process.execPath,
          [join(gh03RepoCopy, 'install.mjs'), '--target', r3App, '--skip-ide', '--skip-refresh'],
          { encoding: 'utf8', env: r3Env },
        );
        assert.notEqual(lockFailRes.status, 0, 'Install with write-locked plugin.json MUST fail non-zero');
        assert.deepEqual(hashTree(r3App), appBeforeFileLock, 'Partial in-place write failure MUST roll back EVERY modified file byte-for-byte');
        assertNoTempSiblings(r3App, 'File-locked install rollback');
      } finally {
        await releasePluginJsonLock();
      }
      const afterFileUnlockRes = spawnSync(
        process.execPath,
        [join(gh03RepoCopy, 'install.mjs'), '--target', r3App, '--skip-ide', '--skip-refresh'],
        { encoding: 'utf8', env: r3Env },
      );
      assert.equal(afterFileUnlockRes.status, 0, `Install retry after plugin.json unlock must succeed:\n${afterFileUnlockRes.stdout}\n${afterFileUnlockRes.stderr}`);
      assert.equal(shaFile(join(r3App, 'README.md')), shaFile(join(gh03RepoCopy, 'plugin', 'README.md')));
      assertNoTempSiblings(r3App, 'File-locked install retry');
    } finally {
      await releaseCwdHolder();
    }
  }

  // --- Cross-platform: Staging & backup for watched plugins/ and extensions/ MUST stay outside watched folders ---
  {
    const watchedRoot = join(TEMP_DIR, 'r3-watched-layout-check');
    const watchedPlugins = join(watchedRoot, '.gemini', 'config', 'plugins');
    const watchedTarget = join(watchedPlugins, 'context-monitor');
    const watchedIdeExt = join(watchedRoot, '.antigravity-ide', 'extensions');
    mkdirSync(watchedPlugins, { recursive: true });
    mkdirSync(watchedIdeExt, { recursive: true });

    const stg = createStagedPluginDir(watchedTarget, {
      srcPluginDir: join(WORKSPACE_ROOT, 'plugin'),
      repoRoot: WORKSPACE_ROOT,
      rootFiles: ['plugin.json', 'package.json', 'hooks.json', 'mcp_config.json'],
      runtimeDirs: ['lib', 'hooks', 'skills'],
      serverFiles: ['mcp-server.bundle.mjs', 'ui.html'],
      version: '3.6.0',
      includeUninstall: true,
    });
    assert.equal(stg.ok, true, `createStagedPluginDir failed: ${stg.error}`);
    assert.equal(
      basename(dirname(stg.stageDir)),
      '.context-monitor-staging',
      'Staging for plugins/context-monitor MUST live inside .context-monitor-staging outside plugins/',
    );
    assert.deepEqual(
      readdirSync(watchedPlugins),
      [],
      'Watched plugins/ directory MUST remain completely empty during staging (no phantom plugin discovery)',
    );
    const swp = swapStagedPluginDir(stg.stageDir, watchedTarget, { mode: 'fresh' });
    assert.equal(swp.ok, true, `swapStagedPluginDir failed: ${swp.error}`);
    swp.cleanupBackup();
    assert.deepEqual(readdirSync(watchedPlugins), ['context-monitor'], 'plugins/ must contain only context-monitor after swap');
    assert.ok(
      !existsSync(join(watchedRoot, '.gemini', 'config', '.context-monitor-staging')),
      'Empty .context-monitor-staging scratch dir must be cleaned up after swap',
    );

    const ideRes = installIdeExtension(WORKSPACE_ROOT, watchedIdeExt);
    assert.equal(ideRes.ok, true, `installIdeExtension failed: ${ideRes.error}`);
    const ideLeftovers = readdirSync(watchedIdeExt).filter(
      (n) => n.startsWith('.staging-') || n.startsWith('.backup-'),
    );
    assert.deepEqual(ideLeftovers, [], 'Watched extensions/ directory must have zero .staging/.backup entries');
    assert.ok(
      !existsSync(join(watchedRoot, '.antigravity-ide', '.context-monitor-ide-staging')),
      'Empty .context-monitor-ide-staging scratch dir must be cleaned up after IDE install',
    );
  }

  // --- GH-07: Docs accurately match verified uninstall/state/boundary contract and sentence-case style ---
  const readmeEn = readFileSync(join(WORKSPACE_ROOT, 'README.md'), 'utf8');
  const readmeVi = readFileSync(join(WORKSPACE_ROOT, 'README.vi.md'), 'utf8');
  const privacyMd = readFileSync(join(WORKSPACE_ROOT, 'PRIVACY.md'), 'utf8');
  const boundariesMd = readFileSync(join(WORKSPACE_ROOT, 'docs', 'PLATFORM_BOUNDARIES.md'), 'utf8');
  assert.ok(!/full data removal/i.test(readmeEn), 'README.md must not make unqualified "full data removal" claim');
  assert.ok(!/full data removal/i.test(privacyMd), 'PRIVACY.md must not make unqualified "full data removal" claim');
  assert.ok(readmeEn.includes('legacy `.state/`') && readmeEn.includes('single resolved plugin-owned state directory'));
  assert.ok(readmeVi.includes('`.state/`') && readmeVi.includes('một thư mục trạng thái duy nhất đã phân giải'));
  assert.ok(privacyMd.includes('legacy `.state/`') && privacyMd.includes('single resolved plugin-owned state directory'));
  assert.ok(boundariesMd.startsWith('# Platform boundaries and lessons learned'));
  assert.ok(!boundariesMd.includes('Cannot Be Triggered Programmatically'));
});

// Antigravity v2.42.0 & Gemini Helium Compatibility Suite (v3.5.0)
check('Antigravity v2.42.0 & Gemini Helium: 512K window, rootConversationId, discovery parity, Win file:// URI, fork dedup, swarm model', () => {
  // 1) Gemini Helium shortName & Orchestrator Neon -> Helium pair
  const helMeta = getModelMeta('gemini-helium-high');
  assert.equal(helMeta.contextWindow, 512_000);
  assert.equal(helMeta.shortName, 'Helium (High)');
  const tieredMeta = getModelMeta('gemini-4-hydrogen-tiered-high');
  assert.equal(tieredMeta.displayName, 'Gemini 4 Hydrogen (High)');
  assert.equal(tieredMeta.contextWindow, 512_000);

  const orchConvId = 'v350_orch_helium_0001';
  const orchTr = makeBrainLog(orchConvId, [
    { type: 'USER_INPUT', step_index: 0, created_at: '2026-12-19T01:00:00Z', content: '<USER_REQUEST>Build API</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: '2026-12-19T01:00:05Z', model: 'gemini-4-neon-high', input_tokens: 12000, cache_read_tokens: 18000, output_tokens: 400, tool_calls: [] },
    {
      type: 'PLANNER_RESPONSE', step_index: 2, created_at: '2026-12-19T01:00:10Z', model: 'gemini-helium-xhigh',
      input_tokens: 10000, cache_read_tokens: 30000, output_tokens: 500,
      tool_calls: [{ name: 'run_workflow', args: { Description: '"Fan-out code review"' } }],
    },
    { type: 'GENERIC', step_index: 3, created_at: '2026-12-19T01:00:15Z', content: 'done' },
    { type: 'PLANNER_RESPONSE', step_index: 4, created_at: '2026-12-19T01:00:20Z', model: 'gemini-helium-xhigh', input_tokens: 20000, cache_read_tokens: 35000, output_tokens: 300, tool_calls: [] },
  ]);
  const orchData = analyzeConversation({ conversationId: orchConvId, transcriptPath: orchTr, includeRollingUsage: false, includeEnv: false, language: 'en' });
  assert.equal(orchData.model.contextWindow, 512_000, 'Orchestrator Neon + Helium must share 512K window');
  assert.ok(orchData.orchestrator?.active, 'Orchestrator must activate for Neon -> Helium');
  assert.equal(orchData.orchestrator.executor.shortName, 'Helium (XHigh)');
  assert.ok(orchData.topSteps.some((s) => s.label.includes('workflow (Fan-out code review)')), 'run_workflow must render friendly causal label');

  // 2) Native rootConversationId classification (O(1) child + Turn-1 parent before transcript flush)
  const rootParentId = 'v350_root_parent_0001';
  const rootChildId = 'v350_root_child_0002';
  const missingParentTr = join(FAKE_HOME, '.gemini', 'antigravity', 'brain', rootParentId, '.system_generated', 'logs', 'transcript.jsonl');
  const childRole = classifyConversationRole(rootChildId, null, { rootConversationId: rootParentId });
  assert.equal(childRole.role, 'child');
  assert.equal(childRole.parentConvId, rootParentId);
  assert.equal(childRole.reason, 'hook_root_conv_id');

  const parentRole = classifyConversationRole(rootParentId, missingParentTr, { rootConversationId: rootParentId });
  assert.equal(parentRole.role, 'parent', 'Turn-1 parent with matching rootConversationId must verify even before transcript flush');
  assert.equal(parentRole.reason, 'hook_root_conv_id');

  // Without rootConversationId, missing transcript must still fail safe as ambiguous (P1-01 preserved)
  const ambRole = classifyConversationRole(rootParentId, missingParentTr);
  assert.equal(ambRole.role, 'ambiguous');

  // 3) Windows two-slash file:// drive URI fix (Antigravity v2.40.0 / v2.42.0)
  assert.equal(inferProjectFromPath('file://C:/Users/alice/Projects/MyApp/src/index.ts'), 'MyApp');
  assert.equal(inferProjectFromPath('file://c%3A/Users/alice/Projects/MyApp2/README.md'), 'MyApp2');
  assert.equal(inferProjectFromPath('file:///C:/Users/alice/Projects/MyApp3/app.mjs'), 'MyApp3');

  // 4) Customization Discovery Parity (~/.agents/skills, ~/.gemini/config/AGENTS.md, nested agent.md, workspace Agent Plugins 1.1.0 mcp.json + overlay)
  const globalAgentsSkillDir = join(FAKE_HOME, '.agents', 'skills', 'cross-tool-demo');
  mkdirSync(globalAgentsSkillDir, { recursive: true });
  writeFileSync(join(globalAgentsSkillDir, 'SKILL.md'), '---\nname: cross-tool-demo\ndescription: Cross-tool skill\n---\nBody', 'utf8');
  // Precedence check: ~/.gemini/config/skills wins over ~/.agents/skills for same name
  const dupAgentsDir = join(FAKE_HOME, '.agents', 'skills', 'shared-skill');
  const dupGeminiDir = join(FAKE_HOME, '.gemini', 'config', 'skills', 'shared-skill');
  mkdirSync(dupAgentsDir, { recursive: true });
  mkdirSync(dupGeminiDir, { recursive: true });
  writeFileSync(join(dupAgentsDir, 'SKILL.md'), '---\nname: shared-skill\ndescription: Lower prio\n---\n', 'utf8');
  writeFileSync(join(dupGeminiDir, 'SKILL.md'), '---\nname: shared-skill\ndescription: Higher prio\n---\n', 'utf8');
  // Versioned skill package
  const verSkillDir = join(FAKE_HOME, '.agents', 'skills', 'ver-pkg', '1.2.0');
  mkdirSync(verSkillDir, { recursive: true });
  writeFileSync(join(verSkillDir, 'SKILL.md'), '---\nname: ver-pkg\ndescription: Versioned skill\n---\n', 'utf8');
  // Global config/AGENTS.md
  mkdirSync(join(FAKE_HOME, '.gemini', 'config'), { recursive: true });
  writeFileSync(join(FAKE_HOME, '.gemini', 'config', 'AGENTS.md'), '# Global config rules\n', 'utf8');

  const wsDir = join(TEMP_DIR, 'v350-discovery-ws');
  mkdirSync(join(wsDir, '.agents', 'agents', 'nested-reviewer'), { recursive: true });
  writeFileSync(join(wsDir, '.agents', 'AGENTS.md'), '# Workspace .agents rules\n', 'utf8');
  writeFileSync(join(wsDir, '.agents', 'agents', 'nested-reviewer', 'agent.md'), '---\nname: nested-reviewer\n---\nReview.', 'utf8');
  // Workspace Agent Plugins 1.1.0 portable plugin with mcp.json + com.google.antigravity/mcp_config.json overlay
  const wsPlugDir = join(wsDir, '.agents', 'plugins', 'portable-kit');
  mkdirSync(join(wsPlugDir, '.antigravity-plugin'), { recursive: true });
  mkdirSync(join(wsPlugDir, 'com.google.antigravity'), { recursive: true });
  writeFileSync(join(wsPlugDir, '.antigravity-plugin', 'plugin.json'), JSON.stringify({
    $schema: 'https://agent-plugins.org/schemas/1.1.0/plugin.schema.json',
    name: 'portable-kit',
    version: '1.0.0',
  }), 'utf8');
  writeFileSync(join(wsPlugDir, 'mcp.json'), JSON.stringify({
    $schema: 'https://agent-plugins.org/schemas/1.1.0/mcp.schema.json',
    mcpServers: {
      activeSrv: { type: 'stdio', command: 'node', args: ['srv.mjs'] },
      disabledByOverlay: { type: 'stdio', command: 'node', args: ['off.mjs'] },
    },
  }), 'utf8');
  writeFileSync(join(wsPlugDir, 'com.google.antigravity', 'mcp_config.json'), JSON.stringify({
    mcpServers: {
      disabledByOverlay: { disabled: true },
    },
  }), 'utf8');

  const envScan = analyzerMod.scanEnvironment([wsDir]);
  assert.ok(envScan.skills.some((s) => s.name === 'cross-tool-demo'), 'Must discover ~/.agents/skills/');
  assert.ok(envScan.skills.some((s) => s.name === 'ver-pkg'), 'Must discover versioned SemVer skill packages');
  assert.equal(envScan.skills.filter((s) => s.name === 'shared-skill').length, 1, 'Must deduplicate skills across ~/.gemini/config/skills and ~/.agents/skills');
  assert.ok(envScan.rules.some((r) => r.path.replace(/\\/g, '/').endsWith('/.gemini/config/AGENTS.md')), 'Must discover ~/.gemini/config/AGENTS.md');
  assert.ok(envScan.rules.some((r) => r.path.replace(/\\/g, '/').endsWith('/.agents/AGENTS.md')), 'Must discover <ws>/.agents/AGENTS.md');
  assert.ok(envScan.agents.some((a) => a.name === 'nested-reviewer'), 'Must discover agents/<name>/agent.md');
  assert.ok(envScan.mcpServers.some((m) => m.name === 'portable-kit_activeSrv'), 'Must discover Agent Plugins 1.1.0 workspace mcp.json');
  assert.ok(!envScan.mcpServers.some((m) => m.name === 'portable-kit_disabledByOverlay'), 'Must honor com.google.antigravity/mcp_config.json disabled overlay');

  // 5) Swarm action='model' with name='all' & sharded base-name groups (Antigravity v2.42.0)
  const swConvId = 'v350_swarm_model_0001';
  const swTr = makeBrainLog(swConvId, [
    { type: 'USER_INPUT', step_index: 0, created_at: '2026-12-19T02:00:00Z', content: '<USER_REQUEST>/swarm run</USER_REQUEST>' },
    {
      type: 'PLANNER_RESPONSE', step_index: 1, created_at: '2026-12-19T02:00:05Z', model: 'gemini-4-neon-xhigh',
      input_tokens: 8000, cache_read_tokens: 0, output_tokens: 200,
      tool_calls: [
        { name: 'swarm', args: { action: '"add"', name: '"worker"', n: '2', model: '"Gemini 4 Hydrogen (High)"', brief: '"Audit"' } },
      ],
    },
    {
      type: 'PLANNER_RESPONSE', step_index: 2, created_at: '2026-12-19T02:00:10Z', model: 'gemini-4-neon-xhigh',
      input_tokens: 2000, cache_read_tokens: 8000, output_tokens: 100,
      tool_calls: [
        { name: 'swarm', args: { action: '"model"', name: '"worker"', model: '"Gemini Helium (XHigh)"' } },
      ],
    },
  ]);
  const swData = analyzeConversation({ conversationId: swConvId, transcriptPath: swTr, includeRollingUsage: false, includeEnv: false, language: 'en' });
  assert.equal(swData.squad.members.length, 2);
  assert.ok(swData.squad.members.every((m) => m.model === 'Gemini Helium (XHigh)'), 'Sharded swarm group model switch must update all matching workers');

  // 6) Forked conversation rolling-usage deduplication (Antigravity v2.39.0+) + rootConversationId parent-project attribution
  // Run in isolated child process with clean FAKE_HOME so 8s brainDirsListCache & earlier test dirs never interfere
  const forkHome = join(TEMP_DIR, 'v350-fork-home');
  const forkBrain = join(forkHome, '.gemini', 'antigravity', 'brain');
  const nowIso = new Date(Date.now() - 30_000).toISOString();
  const afterIso = new Date(Date.now() - 10_000).toISOString();
  const origForkId = 'v350_fork_orig_0001';
  const branchForkId = 'v350_fork_branch_0002';
  const childWorkId = 'v350_root_child_0003';
  const writeForkLog = (id, rows) => {
    const dir = join(forkBrain, id, '.system_generated', 'logs');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'transcript.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf8');
  };
  writeForkLog(origForkId, [
    { type: 'USER_INPUT', step_index: 0, created_at: nowIso, content: '<USER_REQUEST>Original thread</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: nowIso, model: 'gemini-helium-high', input_tokens: 77777, cache_read_tokens: 0, output_tokens: 1111, tool_calls: [] },
  ]);
  writeForkLog(branchForkId, [
    { type: 'USER_INPUT', step_index: 0, created_at: nowIso, content: '<USER_REQUEST>Original thread</USER_REQUEST>' },
    { type: 'PLANNER_RESPONSE', step_index: 1, created_at: nowIso, model: 'gemini-helium-high', input_tokens: 77777, cache_read_tokens: 0, output_tokens: 1111, tool_calls: [] },
    { type: 'SYSTEM_MESSAGE', step_index: 2, created_at: afterIso, content: 'Conversation Forked from original thread.' },
    { type: 'PLANNER_RESPONSE', step_index: 3, created_at: afterIso, model: 'gemini-helium-high', input_tokens: 5555, cache_read_tokens: 77777, output_tokens: 222, tool_calls: [] },
  ]);
  writeForkLog(childWorkId, [
    { type: 'PLANNER_RESPONSE', step_index: 0, created_at: afterIso, model: 'gemini-4-hydrogen-tiered-high', input_tokens: 4000, cache_read_tokens: 0, output_tokens: 500, tool_calls: [] },
  ]);
  const analyzerUrl = pathToFileURL(join(PLUGIN_DIR, 'lib', 'analyzer.mjs')).href;
  const forkCheckRes = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `const m = await import(${JSON.stringify(analyzerUrl)});
       m.recordHookEvent({ conversationId: ${JSON.stringify(origForkId)}, workspacePaths: ['/tmp/HeliumProj'], hookEventName: 'SessionStart' }, { isChild: false, allowActiveUpdate: true });
       m.recordHookEvent({ conversationId: ${JSON.stringify(childWorkId)}, hookEventName: 'PreInvocation' }, { isChild: true, parentConvId: ${JSON.stringify(origForkId)}, allowActiveUpdate: false });
       const ru = m.computeRollingUsage('en');
       console.log(JSON.stringify(ru.last5h));`,
    ],
    { encoding: 'utf8', env: baseChildEnv({ HOME: forkHome, USERPROFILE: forkHome }) },
  );
  assert.equal(forkCheckRes.status, 0, `Fork dedup probe failed: ${forkCheckRes.stderr}`);
  const h5Fork = JSON.parse(forkCheckRes.stdout.trim());
  const heliumBucket = h5Fork.byModel.find((b) => b.name === 'Gemini Helium (High)');
  assert.ok(heliumBucket, 'Gemini Helium (High) must appear in 5h byModel');
  assert.equal(
    heliumBucket.activeTokens,
    77777 + 1111 + 5555 + 222,
    'Forked conversation must NOT double-count copied pre-fork turn tokens in 5h/7d usage',
  );
  const hydrogenBucket = h5Fork.byModel.find((b) => b.name === 'Gemini 4 Hydrogen (High)');
  assert.ok(hydrogenBucket, 'gemini-4-hydrogen-tiered-high must normalize to Gemini 4 Hydrogen (High) in 5h byModel');
  const projBucket = h5Fork.byProject.find((b) => b.name === 'HeliumProj');
  assert.ok(projBucket && projBucket.activeTokens >= 77777 + 1111 + 4000 + 500, 'Child with hook parentConversationId must attribute tokens to parent project');
});

// 27. Multilingual Update Notifications (15 langs + EN fallback) & Verified 1-Click Updater (v3.6.0)
await checkAsync('27. [v3.6.0] Multilingual update notifier, EN fallback, origin gating, tar safety & loopback 1-click update', async () => {
  const {
    compareSemver,
    detectInstallContext,
    dismissUpdateVersion,
    extractTarGzSafe,
    isAllowedUpdateUrl,
    parseSemver,
    pickLocalizedNote,
    checkForUpdatesNow,
    applyUpdateNow,
    getCachedUpdateStatus,
  } = updaterMod;

  // 1) SemVer parsing & comparison
  assert.equal(parseSemver('v3.6.0')?.normalized, '3.6.0');
  assert.equal(parseSemver('not-a-ver'), null);
  assert.equal(compareSemver('3.6.0', '3.5.1'), 1);
  assert.equal(compareSemver('3.5.1', '3.6.0'), -1);
  assert.equal(compareSemver('3.6.0', '3.6.0'), 0);

  // 2) Strict HTTPS GitHub host allowlist
  assert.equal(isAllowedUpdateUrl('https://raw.githubusercontent.com/metamindvip/context-monitor-antigravity/main/release-notes.json'), true);
  assert.equal(isAllowedUpdateUrl('https://codeload.github.com/metamindvip/context-monitor-antigravity/tar.gz/refs/tags/v3.6.0'), true);
  assert.equal(isAllowedUpdateUrl('https://evil.example.com/payload.tar.gz'), false, 'Non-GitHub HTTPS host must be blocked');
  assert.equal(isAllowedUpdateUrl('http://raw.githubusercontent.com/a/b'), false, 'Plain HTTP to GitHub must be blocked');
  assert.equal(isAllowedUpdateUrl('http://127.0.0.1:9999/test', { allowLoopbackForTest: false }), false, 'Loopback blocked in production');
  assert.equal(isAllowedUpdateUrl('http://127.0.0.1:9999/test', { allowLoopbackForTest: true }), true, 'Loopback allowed only in test mode');

  // 3) 15-language update strings & guaranteed English fallback (unknown / corrupt / prototype keys)
  const releaseNotesJson = JSON.parse(readFileSync(join(WORKSPACE_ROOT, 'release-notes.json'), 'utf8'));
  const manifest = JSON.parse(readFileSync(join(PLUGIN_DIR, 'plugin.json'), 'utf8'));
  assert.equal(releaseNotesJson.version, manifest.version, 'release-notes.json version must match plugin.json');
  for (const lang of i18nMod.SUPPORTED_LANG_CODES) {
    assert.ok(releaseNotesJson.notes[lang]?.length > 10, `release-notes.json missing localized note for ${lang}`);
    assert.ok(i18nMod.t(lang, 'updateBannerTitle', { latest: '3.6.0' }).includes('3.6.0'));
  }
  assert.equal(
    pickLocalizedNote(releaseNotesJson.notes, 'vi'),
    releaseNotesJson.notes.vi,
    'Vietnamese user must get exact Vietnamese release highlight',
  );
  assert.equal(
    pickLocalizedNote(releaseNotesJson.notes, 'xx-UNKNOWN'),
    releaseNotesJson.notes.en,
    'Unknown locale MUST cleanly fall back to English release highlight',
  );
  assert.equal(
    pickLocalizedNote({ en: 'English fallback note' }, 'ja'),
    'English fallback note',
    'Missing language key in notes map MUST fall back to English',
  );
  assert.equal(
    i18nMod.t('__proto__', 'updateBannerTitle', { latest: '3.6.0' }),
    'Update available: v3.6.0',
    'Prototype-polluted lang MUST fall back safely to English',
  );

  // 4) Install origin gating: GitHub vs Dev vs Marketplace
  const origTestRoot = join(TEMP_DIR, 'v360-origin-test');
  const ghDir = join(origTestRoot, 'gh-plugin');
  const mktDir = join(origTestRoot, 'mkt-plugin');
  mkdirSync(ghDir, { recursive: true });
  mkdirSync(mktDir, { recursive: true });
  writeFileSync(join(ghDir, 'plugin.json'), JSON.stringify({ name: 'context-monitor', version: '3.5.0' }), 'utf8');
  writeFileSync(
    join(ghDir, '.install-manifest.json'),
    JSON.stringify({ pluginId: 'context-monitor', launcherMode: 'win32-execpath', installedAt: new Date().toISOString() }),
    'utf8',
  );
  writeFileSync(join(mktDir, 'plugin.json'), JSON.stringify({ name: 'context-monitor', version: '3.5.0' }), 'utf8');

  const ghCtx = detectInstallContext({ pluginRoot: ghDir, homeDir: FAKE_HOME });
  assert.equal(ghCtx.origin, 'github');
  assert.equal(ghCtx.canSelfUpdate, true);
  assert.equal(ghCtx.defaultAutoCheck, true);

  const mktCtx = detectInstallContext({ pluginRoot: mktDir, homeDir: FAKE_HOME });
  assert.equal(mktCtx.origin, 'marketplace');
  assert.equal(mktCtx.canSelfUpdate, false, 'Marketplace installs MUST disable self-overwrite');
  assert.equal(mktCtx.defaultAutoCheck, false, 'Marketplace installs MUST disable auto-check by default');

  const devCtx = detectInstallContext({ pluginRoot: PLUGIN_DIR, homeDir: FAKE_HOME });
  assert.equal(devCtx.origin, 'dev');
  assert.equal(devCtx.canSelfUpdate, false, 'Dev git checkout MUST disable self-overwrite');

  // 5) Pure-Node tar.gz extractor security (valid + Zip-Slip + absolute path + symlink rejection)
  function makeTarEntry(name, contentBuf, typeflag = '0') {
    const hdr = Buffer.alloc(512, 0);
    Buffer.from(name, 'utf8').copy(hdr, 0, 0, Math.min(100, Buffer.byteLength(name)));
    Buffer.from('0000644\0', 'ascii').copy(hdr, 100);
    Buffer.from('0000000\0', 'ascii').copy(hdr, 108);
    Buffer.from('0000000\0', 'ascii').copy(hdr, 116);
    Buffer.from(`${contentBuf.length.toString(8).padStart(11, '0')}\0`, 'ascii').copy(hdr, 124);
    Buffer.from(`${Math.floor(Date.now() / 1000).toString(8).padStart(11, '0')}\0`, 'ascii').copy(hdr, 136);
    Buffer.from('        ', 'ascii').copy(hdr, 148);
    hdr[156] = typeflag.charCodeAt(0);
    Buffer.from('ustar\0', 'ascii').copy(hdr, 257);
    Buffer.from('00', 'ascii').copy(hdr, 263);
    let chksum = 0;
    for (let i = 0; i < 512; i++) chksum += hdr[i];
    Buffer.from(`${chksum.toString(8).padStart(6, '0')}\0 `, 'ascii').copy(hdr, 148);
    const padLen = (512 - (contentBuf.length % 512)) % 512;
    return Buffer.concat([hdr, contentBuf, Buffer.alloc(padLen, 0)]);
  }
  function buildTarGz(entries) {
    const chunks = entries.map((e) => makeTarEntry(e.name, Buffer.isBuffer(e.data) ? e.data : Buffer.from(e.data, 'utf8'), e.type || '0'));
    chunks.push(Buffer.alloc(1024, 0));
    return gzipSync(Buffer.concat(chunks));
  }

  const tarSafeOut = join(TEMP_DIR, 'v360-tar-safe');
  mkdirSync(tarSafeOut, { recursive: true });
  extractTarGzSafe(
    buildTarGz([{ name: 'repo-v3.6.0/hello/world.txt', data: 'ok-content' }]),
    tarSafeOut,
  );
  assert.equal(readFileSync(join(tarSafeOut, 'hello', 'world.txt'), 'utf8'), 'ok-content');

  for (const [label, badEntry] of [
    ['Zip-Slip .. traversal', { name: 'repo-v3.6.0/../../escape.txt', data: 'evil' }],
    ['Absolute path', { name: '/etc/passwd', data: 'evil' }],
    ['Symlink entry', { name: 'repo-v3.6.0/link', data: '', type: '2' }],
    ['Hardlink entry', { name: 'repo-v3.6.0/hlink', data: '', type: '1' }],
  ]) {
    const badOut = join(TEMP_DIR, `v360-tar-bad-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`);
    mkdirSync(badOut, { recursive: true });
    assert.throws(
      () => extractTarGzSafe(buildTarGz([badEntry]), badOut),
      new RegExp('Unsafe|rejected', 'i'),
      `extractTarGzSafe MUST reject ${label}`,
    );
  }

  // 6) End-to-end local loopback HTTP update simulation (check -> dismiss -> 1-click verified install!)
  const e2eRoot = join(TEMP_DIR, 'v360-e2e-update');
  const e2eTarget = join(e2eRoot, 'installed-cm');
  const e2eState = join(e2eRoot, 'state');
  mkdirSync(e2eState, { recursive: true });
  writeFileSync(join(e2eState, 'prefs.json'), JSON.stringify({ defaults: { targetLimit: 250000, language: 'vi' }, perConversation: {} }), 'utf8');

  // Install current workspace as initial v3.5.0-tagged copy first
  const seedInstall = spawnSync(
    process.execPath,
    [join(WORKSPACE_ROOT, 'install.mjs'), '--target', e2eTarget, '--skip-ide', '--skip-refresh'],
    { encoding: 'utf8', env: baseChildEnv({ CONTEXT_MONITOR_STATE_DIR: e2eState }) },
  );
  assert.equal(seedInstall.status, 0, `Seed install failed:\n${seedInstall.stderr}`);
  // Downgrade installed plugin.json version to 3.5.0 to simulate an older user installation
  const seededManPath = join(e2eTarget, 'plugin.json');
  const seededMan = JSON.parse(readFileSync(seededManPath, 'utf8'));
  seededMan.version = '3.5.0';
  writeFileSync(seededManPath, JSON.stringify(seededMan, null, 2), 'utf8');

  // Package a real .tar.gz of the current v3.6.0 workspace files needed by install.mjs
  const tarEntries = [];
  const addFileToTar = (relPath) => {
    const abs = join(WORKSPACE_ROOT, relPath);
    if (existsSync(abs)) {
      tarEntries.push({ name: `context-monitor-antigravity-3.6.0/${relPath.replace(/\\/g, '/')}`, data: readFileSync(abs) });
    }
  };
  const addDirToTar = (relDir) => {
    const absDir = join(WORKSPACE_ROOT, relDir);
    if (!existsSync(absDir)) return;
    for (const ent of readdirSync(absDir, { withFileTypes: true })) {
      if (ent.name === 'node_modules' || ent.name === '.state' || ent.name === 'dist') continue;
      const childRel = join(relDir, ent.name);
      if (ent.isDirectory()) addDirToTar(childRel);
      else addFileToTar(childRel);
    }
  };
  for (const f of ['install.mjs', 'uninstall.mjs', 'LICENSE', 'NOTICE', 'TRADEMARK.md', 'THIRD_PARTY_NOTICES.md', 'release-notes.json']) {
    addFileToTar(f);
  }
  addFileToTar('scripts/ide-extension-installer.mjs');
  addDirToTar('plugin');
  const releaseTarGz = buildTarGz(tarEntries);

  const server = createServer((req, res) => {
    if (req.url === '/release-notes.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(releaseNotesJson));
      return;
    }
    if (req.url === '/release.tar.gz') {
      res.writeHead(200, { 'Content-Type': 'application/gzip' });
      res.end(releaseTarGz);
      return;
    }
    res.writeHead(404);
    res.end('not found');
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  try {
    const simCtx = detectInstallContext({ pluginRoot: e2eTarget, homeDir: FAKE_HOME });
    assert.equal(simCtx.origin, 'github');
    assert.equal(simCtx.currentVersion, '3.5.0');

    const chkVi = await checkForUpdatesNow({
      lang: 'vi',
      force: true,
      metadataUrl: `http://127.0.0.1:${port}/release-notes.json`,
      fallbackManifestUrl: null,
      allowLoopbackForTest: true,
      installCtx: simCtx,
    });
    assert.equal(chkVi.ok, true);
    assert.equal(chkVi.status.updateAvailable, true);
    assert.equal(chkVi.status.latestVersion, manifest.version);
    assert.equal(chkVi.status.note, releaseNotesJson.notes.vi, 'Check in VI must return VI highlight');

    const stUnknown = getCachedUpdateStatus({ lang: 'zz-FAKE', installCtx: simCtx });
    assert.equal(stUnknown.note, releaseNotesJson.notes.en, 'Unknown lang must fall back to EN highlight');

    assert.equal(dismissUpdateVersion(manifest.version), true);
    assert.equal(getCachedUpdateStatus({ lang: 'vi', installCtx: simCtx }).dismissed, true);

    const applyRes = await applyUpdateNow({
      lang: 'vi',
      installCtx: simCtx,
      metadataUrl: `http://127.0.0.1:${port}/release-notes.json`,
      fallbackManifestUrl: null,
      archiveUrlOverride: `http://127.0.0.1:${port}/release.tar.gz`,
      allowLoopbackForTest: true,
      skipRefresh: true,
    });
    assert.equal(applyRes.ok, true, `applyUpdateNow failed: ${applyRes.error}`);
    assert.equal(applyRes.updatedFrom, '3.5.0');
    assert.equal(applyRes.updatedTo, manifest.version);
    assert.equal(applyRes.needsReopen, true);
    assert.equal(JSON.parse(readFileSync(seededManPath, 'utf8')).version, manifest.version, 'Installed plugin.json must now be updated to 3.6.0');
    assert.equal(JSON.parse(readFileSync(join(e2eState, 'prefs.json'), 'utf8')).defaults.targetLimit, 250000, '1-click update MUST preserve user prefs.json');

    // Text-only MCP client MUST NEVER see or invoke app_manage_update
    const textCli = spawnMcpClient(join(PLUGIN_DIR, 'server', 'mcp-server.bundle.mjs'), {
      CONTEXT_MONITOR_STATE_DIR: e2eState,
    });
    try {
      await textCli.rpc(1, 'initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'cli', version: '1.0' } });
      const textTools = await textCli.rpc(2, 'tools/list');
      assert.deepEqual((textTools.result?.tools || []).map((x) => x.name), ['open_context_monitor']);
      const rejectUpd = await textCli.rpc(3, 'tools/call', { name: 'app_manage_update', arguments: { action: 'apply' } });
      assert.equal(rejectUpd.result?.isError, true, 'Text-only client MUST be rejected from calling app_manage_update');
    } finally {
      textCli.close();
    }
  } finally {
    await new Promise((r) => server.close(r));
  }
});

// Cleanup
rmSync(TEMP_DIR, { recursive: true, force: true });

if (process.exitCode && process.exitCode !== 0) {
  console.error(`\nVerification FAILED (${passed} passed before errors).`);
  process.exit(process.exitCode);
} else {
  console.log(`\nALL ${passed} AUTOMATED VERIFICATION SUITES PASSED!`);
}
