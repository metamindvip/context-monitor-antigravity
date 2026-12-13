import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  INSTALL_MANIFEST_FILE,
  MCP_SERVER_KEY,
  buildPosixRunNodeScript,
  parseCliFlags,
} from './ide-extension-installer.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEV_PLUGIN = resolve(__dirname, '..', 'plugin');

const parsed = parseCliFlags(process.argv.slice(2), {
  valueFlags: ['--target'],
  boolFlags: ['--check'],
  scriptName: 'diff-with-live',
});

if (!parsed.ok) {
  console.error(parsed.error);
  console.error('Usage: node scripts/diff-with-live.mjs [--target <path>] [--check]');
  process.exit(1);
}
if (parsed.flags['--help']) {
  console.log('Usage: node scripts/diff-with-live.mjs [--target <path>] [--check]');
  process.exit(0);
}

const checkMode = parsed.flags['--check'];
const LIVE_PLUGIN = parsed.values['--target']
  ? resolve(parsed.values['--target'])
  : join(homedir(), '.gemini', 'config', 'plugins', 'context-monitor');

const IGNORED_TOP = new Set(['node_modules', '.state', 'sidecars', 'scripts', 'ui-src', 'package-lock.json']);
const EXTRA_LIVE_OK = new Set([INSTALL_MANIFEST_FILE, 'uninstall.mjs']);

const REQUIRED_RUNTIME_FILES = [
  'plugin.json',
  'package.json',
  'mcp_config.json',
  'hooks.json',
  'cli.mjs',
  'bin/run-node.cmd',
  'bin/run-node.sh',
  'hooks/track-context.mjs',
  'lib/i18n.mjs',
  'lib/analyzer.mjs',
  'server/mcp-server.bundle.mjs',
  'server/ui.html',
  'skills/context/SKILL.md',
  'LICENSE',
  'NOTICE',
  'TRADEMARK.md',
  'THIRD_PARTY_NOTICES.md',
];

function walkFiles(rootDir, baseDir = rootDir, out = new Map()) {
  if (!existsSync(rootDir)) return out;
  for (const entry of readdirSync(rootDir, { withFileTypes: true })) {
    const full = join(rootDir, entry.name);
    const rel = relative(baseDir, full).replace(/\\/g, '/');
    const top = rel.split('/')[0];
    if (IGNORED_TOP.has(top)) continue;
    if (entry.isDirectory()) {
      walkFiles(full, baseDir, out);
    } else if (entry.isFile()) {
      const buf = readFileSync(full);
      const hash = createHash('sha256').update(buf).digest('hex').slice(0, 12);
      out.set(rel, { size: statSync(full).size, hash });
    }
  }
  return out;
}

function readInstallManifest(liveDir) {
  const p = join(liveDir, INSTALL_MANIFEST_FILE);
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

function isExistingExecutableFile(filePath) {
  try {
    return typeof filePath === 'string' && filePath.length > 0 && statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function isExpectedTransformedFile(rel, liveDir, installManifest) {
  if (!installManifest || installManifest.pluginId !== 'context-monitor') return false;
  if (!Array.isArray(installManifest.transformedFiles)) return false;
  if (!installManifest.transformedFiles.includes(rel)) return false;
  const full = join(liveDir, rel);
  if (!existsSync(full)) return false;
  const samePlatform = !installManifest.platform || installManifest.platform === process.platform;

  try {
    if (rel === 'mcp_config.json') {
      const cfg = JSON.parse(readFileSync(full, 'utf8'));
      const srv = cfg?.mcpServers?.[MCP_SERVER_KEY];
      if (!srv || !Array.isArray(srv.args)) return false;
      if (installManifest.launcherMode === 'posix-wrapper') {
        const expectedArgs = [
          '${PLUGIN_ROOT}/bin/run-node.sh',
          '${PLUGIN_ROOT}/server/mcp-server.bundle.mjs',
        ];
        return (
          srv.command === '/bin/sh' &&
          srv.args.length === expectedArgs.length &&
          expectedArgs.every((a, i) => srv.args[i] === a) &&
          existsSync(join(liveDir, 'bin', 'run-node.sh'))
        );
      }
      if (installManifest.launcherMode === 'win32-execpath') {
        const expectedNode =
          typeof installManifest.nodeExecPath === 'string' ? installManifest.nodeExecPath : '';
        if (!expectedNode || srv.command !== expectedNode) return false;
        if (samePlatform && !isExistingExecutableFile(srv.command)) return false;
        const expectedArgs = ['${PLUGIN_ROOT}/server/mcp-server.bundle.mjs'];
        return srv.args.length === expectedArgs.length && srv.args[0] === expectedArgs[0];
      }
      return false;
    }
    if (rel === 'hooks.json') {
      const cfg = JSON.parse(readFileSync(full, 'utf8'));
      const tracker = cfg?.['context-monitor-tracker'];
      if (!tracker || typeof tracker !== 'object') return false;
      let expectedCmd = '';
      if (installManifest.launcherMode === 'posix-wrapper') {
        expectedCmd = '/bin/sh bin/run-node.sh hooks/track-context.mjs';
      } else if (installManifest.launcherMode === 'win32-execpath') {
        const expectedNode =
          typeof installManifest.nodeExecPath === 'string' ? installManifest.nodeExecPath : '';
        if (!expectedNode) return false;
        if (samePlatform && !isExistingExecutableFile(expectedNode)) return false;
        expectedCmd = `"${expectedNode}" hooks/track-context.mjs`;
      } else {
        return false;
      }
      const events = ['SessionStart', 'PreInvocation', 'PostInvocation', 'Stop'];
      return events.every(
        (ev) =>
          Array.isArray(tracker[ev]) &&
          tracker[ev].length > 0 &&
          tracker[ev].every((h) => h?.type === 'command' && h.command === expectedCmd),
      );
    }
    if (rel === 'bin/run-node.sh') {
      if (installManifest.launcherMode !== 'posix-wrapper') return false;
      const txt = readFileSync(full, 'utf8');
      const expected = buildPosixRunNodeScript(installManifest.nodeExecPath || '');
      if (txt !== expected) return false;
      if (samePlatform && installManifest.nodeExecPath && !isExistingExecutableFile(installManifest.nodeExecPath)) {
        return false;
      }
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

const devFiles = walkFiles(DEV_PLUGIN);
const liveFiles = walkFiles(LIVE_PLUGIN);
const installManifest = readInstallManifest(LIVE_PLUGIN);

const modified = [];
const platformTransformed = [];
const onlyInDev = [];
const onlyInLive = [];
const missingRequired = [];

for (const reqRel of REQUIRED_RUNTIME_FILES) {
  if (!liveFiles.has(reqRel)) {
    missingRequired.push(reqRel);
  }
}

for (const [rel, meta] of devFiles.entries()) {
  const live = liveFiles.get(rel);
  if (!live) {
    onlyInDev.push(rel);
  } else if (live.hash !== meta.hash) {
    if (isExpectedTransformedFile(rel, LIVE_PLUGIN, installManifest)) {
      platformTransformed.push(`${rel} (${installManifest.launcherMode})`);
    } else {
      modified.push(`${rel} (dev=${meta.size}B vs live=${live.size}B)`);
    }
  }
}
for (const rel of liveFiles.keys()) {
  if (!devFiles.has(rel) && !EXTRA_LIVE_OK.has(rel)) {
    onlyInLive.push(rel);
  }
}

console.log(`Dev : ${DEV_PLUGIN} (${devFiles.size} tracked runtime files)`);
console.log(`Live: ${LIVE_PLUGIN} (${liveFiles.size} tracked files${installManifest ? `, launcher=${installManifest.launcherMode}` : ''})`);

if (platformTransformed.length > 0) {
  console.log('\nPlatform-transformed launchers (verified via .install-manifest.json):\n  - ' + platformTransformed.join('\n  - '));
}

const liveInstalled = existsSync(LIVE_PLUGIN) && existsSync(join(LIVE_PLUGIN, 'plugin.json'));
const hasDrift = !liveInstalled || missingRequired.length > 0 || modified.length > 0 || onlyInDev.length > 0;

if (!hasDrift && onlyInLive.length === 0) {
  console.log('\nIN SYNC: Dev plugin/ and Live installed plugin match (accounting for verified platform launchers)!');
} else {
  if (!liveInstalled) console.log('\nStatus: Target plugin is NOT installed.');
  if (missingRequired.length) console.log('\nMissing required runtime files:\n  - ' + missingRequired.join('\n  - '));
  if (modified.length) console.log('\nModified:\n  - ' + modified.join('\n  - '));
  if (onlyInDev.length) console.log('\nOnly in Dev (will be added on deploy):\n  - ' + onlyInDev.join('\n  - '));
  if (onlyInLive.length) console.log('\nOnly in Live (extra files):\n  - ' + onlyInLive.join('\n  - '));
}

if (checkMode && hasDrift) {
  process.exit(1);
}
