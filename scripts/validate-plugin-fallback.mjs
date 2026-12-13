#!/usr/bin/env node
// Local Node fallback validator for Google Antigravity plugin schema, skills frontmatter,
// MCP server constraints, lifecycle hooks, and legal file parity.
// Used in CI when the official `agy` CLI is not preinstalled on the runner.
// Note: This fallback check is distinct from — and does NOT replace — `agy plugin validate --strict plugin`.
// Usage: node scripts/validate-plugin-fallback.mjs [--plugin-dir <path>] [--repo-root <path>]

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = resolve(__dirname, '..');

function parseArgs(argv) {
  let repoRoot = DEFAULT_REPO_ROOT;
  let pluginDir = null;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      console.log('Usage: node scripts/validate-plugin-fallback.mjs [--plugin-dir <path>] [--repo-root <path>]');
      process.exit(0);
    }
    if (arg === '--plugin-dir') {
      pluginDir = argv[++i];
      continue;
    }
    if (arg.startsWith('--plugin-dir=')) {
      pluginDir = arg.slice('--plugin-dir='.length);
      continue;
    }
    if (arg === '--repo-root') {
      repoRoot = argv[++i];
      continue;
    }
    if (arg.startsWith('--repo-root=')) {
      repoRoot = arg.slice('--repo-root='.length);
      continue;
    }
    if (!arg.startsWith('-') && !pluginDir) {
      pluginDir = arg;
      continue;
    }
    console.error(`[validate-fallback] Unknown argument: ${arg}`);
    process.exit(1);
  }
  const resolvedRepoRoot = resolve(repoRoot);
  const resolvedPluginDir = pluginDir ? resolve(pluginDir) : join(resolvedRepoRoot, 'plugin');
  return { repoRoot: resolvedRepoRoot, pluginDir: resolvedPluginDir };
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sha256File(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

const { repoRoot, pluginDir } = parseArgs(process.argv.slice(2));
const errors = [];

function readJsonFile(filePath, label) {
  if (!existsSync(filePath)) {
    errors.push(`Missing ${label}: ${filePath}`);
    return null;
  }
  try {
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch (err) {
    errors.push(`Invalid JSON in ${label}: ${err?.message || err}`);
    return null;
  }
}

const pkg = readJsonFile(join(pluginDir, 'plugin.json'), 'plugin/plugin.json');
const mcp = readJsonFile(join(pluginDir, 'mcp_config.json'), 'plugin/mcp_config.json');
const hooks = readJsonFile(join(pluginDir, 'hooks.json'), 'plugin/hooks.json');

// 1. Official Google Antigravity v1 plugin.json schema compliance
if (pkg && typeof pkg === 'object' && !Array.isArray(pkg)) {
  const allowedKeys = new Set([
    '$schema',
    'name',
    'displayName',
    'description',
    'version',
    'disabled',
    'logo',
    'suggestedPrompts',
    'skills',
    'author',
    'homepage',
    'repository',
    'license',
    'keywords',
    'extensions',
  ]);
  for (const k of Object.keys(pkg)) {
    if (!allowedKeys.has(k)) {
      errors.push(`Disallowed top-level key in plugin.json: ${k}`);
    }
  }
  if (pkg.$schema !== 'https://antigravity.google/schemas/v1/plugin.json') {
    errors.push(`Missing or invalid $schema in plugin.json: ${pkg.$schema}`);
  }
  if (typeof pkg.name !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(pkg.name)) {
    errors.push(`Invalid kebab-case plugin name: ${pkg.name}`);
  }
  if (typeof pkg.displayName !== 'string' || !pkg.displayName.trim()) {
    errors.push('Missing displayName in plugin.json');
  } else if (/^(antigravity|gemini|claude|cursor)\b/i.test(pkg.displayName)) {
    errors.push(`displayName must not lead with Antigravity/Gemini/Claude/Cursor: ${pkg.displayName}`);
  }
  if (typeof pkg.version !== 'string' || !/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?(\+[0-9A-Za-z.-]+)?$/.test(pkg.version)) {
    errors.push(`Invalid semver version in plugin.json: ${pkg.version}`);
  }
  for (const reqField of ['name', 'displayName', 'version', 'description', 'author', 'homepage', 'license', 'logo']) {
    if (!pkg[reqField]) {
      errors.push(`Missing required manifest field in plugin.json: ${reqField}`);
    }
  }
  if (pkg.author && typeof pkg.author === 'object' && !Array.isArray(pkg.author)) {
    const allowedAuthorKeys = new Set(['name', 'email', 'url']);
    for (const ak of Object.keys(pkg.author)) {
      if (!allowedAuthorKeys.has(ak)) {
        errors.push(`Disallowed author key in plugin.json: ${ak}`);
      }
    }
    if (typeof pkg.author.name !== 'string' || !pkg.author.name.trim()) {
      errors.push('author.name must be a non-empty string in plugin.json');
    }
  } else if (pkg.author !== undefined) {
    errors.push('author must be an object in plugin.json');
  }
  if (
    !Array.isArray(pkg.suggestedPrompts) ||
    pkg.suggestedPrompts.length < 1 ||
    pkg.suggestedPrompts.length > 3 ||
    pkg.suggestedPrompts.some((p) => typeof p !== 'string' || !p.trim())
  ) {
    errors.push('suggestedPrompts must contain 1..3 non-empty strings');
  }
  if (
    typeof pkg.logo !== 'string' ||
    !existsSync(join(pluginDir, pkg.logo)) ||
    !/\.(svg|png|jpe?g|webp)$/i.test(pkg.logo)
  ) {
    errors.push(`Invalid or missing logo asset: ${pkg.logo}`);
  }
  if (
    pkg.keywords !== undefined &&
    (!Array.isArray(pkg.keywords) ||
      pkg.keywords.some((k) => typeof k !== 'string' || !k.trim() || k !== k.toLowerCase()))
  ) {
    errors.push('keywords must be an array of lowercase non-empty strings');
  }
} else if (pkg !== null) {
  errors.push('plugin.json root must be a JSON object');
}

// 2. Skills frontmatter check (name must match parent folder; description must be non-empty)
const skillsDir = join(pluginDir, 'skills');
if (!existsSync(skillsDir)) {
  errors.push(`Missing skills directory: ${skillsDir}`);
} else {
  const skillEntries = readdirSync(skillsDir, { withFileTypes: true }).filter((e) => e.isDirectory());
  if (skillEntries.length === 0) {
    errors.push('skills/ directory contains zero skill subdirectories');
  }
  for (const ent of skillEntries) {
    const skillPath = join(skillsDir, ent.name, 'SKILL.md');
    if (!existsSync(skillPath)) {
      errors.push(`Missing SKILL.md in skills/${ent.name}`);
      continue;
    }
    const sk = readFileSync(skillPath, 'utf8');
    const fm = sk.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    const nameRe = new RegExp(`^name:\\s*${escapeRegex(ent.name)}\\s*$`, 'm');
    if (!fm || !nameRe.test(fm[1]) || !/^description:\s*\S/m.test(fm[1])) {
      errors.push(`Invalid SKILL.md frontmatter in skills/${ent.name}`);
    }
  }
}

// 3. MCP server prefix & command constraints
if (mcp && typeof mcp === 'object' && !Array.isArray(mcp)) {
  const servers = mcp.mcpServers;
  if (!servers || typeof servers !== 'object' || Object.keys(servers).length === 0) {
    errors.push('mcp_config.json must define at least one entry in mcpServers');
  } else {
    for (const [key, srv] of Object.entries(servers)) {
      const prefix = `mcp_${pkg?.name || ''}_${key}_`;
      if (prefix.length > 32) {
        errors.push(`MCP prefix exceeds 32 chars: ${prefix} (${prefix.length})`);
      }
      if (!srv || typeof srv !== 'object' || typeof srv.command !== 'string' || !srv.command.trim()) {
        errors.push(`Missing or invalid command for MCP server "${key}"`);
        continue;
      }
      if (/\$\{PLUGIN_(ROOT|DATA)\}/.test(srv.command)) {
        errors.push(`Disallowed placeholder in MCP server "${key}" command: ${srv.command}`);
      }
      if (Array.isArray(srv.args)) {
        for (const arg of srv.args) {
          if (typeof arg === 'string' && arg.startsWith('${PLUGIN_ROOT}/')) {
            const rel = arg.slice('${PLUGIN_ROOT}/'.length);
            if (!existsSync(join(pluginDir, rel))) {
              errors.push(`MCP server "${key}" references missing file: ${arg}`);
            }
          }
        }
      }
    }
  }
}

// 4. Lifecycle hooks structure
if (hooks && typeof hooks === 'object' && !Array.isArray(hooks)) {
  const tracker = hooks['context-monitor-tracker'];
  for (const ev of ['SessionStart', 'PreInvocation', 'PostInvocation', 'Stop']) {
    const arr = tracker?.[ev];
    if (!Array.isArray(arr) || arr.length === 0) {
      errors.push(`Missing lifecycle hook event in hooks.json: ${ev}`);
      continue;
    }
    for (const item of arr) {
      if (!item || item.type !== 'command' || typeof item.command !== 'string' || !item.command.trim()) {
        errors.push(`Invalid hook entry for event ${ev} in hooks.json`);
      }
    }
  }
}

// 5. Verbatim legal parity between repo root, plugin/, and ide-extension/ (when present)
const ideDir = join(repoRoot, 'ide-extension');
const hasIdeDir = existsSync(join(ideDir, 'package.json'));
for (const legalFile of ['LICENSE', 'NOTICE', 'TRADEMARK.md', 'THIRD_PARTY_NOTICES.md']) {
  const rootPath = join(repoRoot, legalFile);
  const plugPath = join(pluginDir, legalFile);
  if (!existsSync(rootPath)) {
    errors.push(`Missing legal file at repo root: ${legalFile}`);
    continue;
  }
  if (!existsSync(plugPath)) {
    errors.push(`Missing legal file in plugin/: ${legalFile}`);
    continue;
  }
  const rootHash = sha256File(rootPath);
  if (rootHash !== sha256File(plugPath)) {
    errors.push(`Legal file drift between repo root and plugin/: ${legalFile}`);
  }
  if (hasIdeDir) {
    const idePath = join(ideDir, legalFile);
    if (!existsSync(idePath)) {
      errors.push(`Missing legal file in ide-extension/: ${legalFile}`);
    } else if (rootHash !== sha256File(idePath)) {
      errors.push(`Legal file drift between repo root and ide-extension/: ${legalFile}`);
    }
  }
}

if (errors.length > 0) {
  console.error(`[validate-fallback] FAILED (${errors.length} error(s)):`);
  for (const e of errors) {
    console.error(`  - ${e}`);
  }
  process.exit(1);
}

console.log(
  '[validate-fallback] PASS: Local Node fallback checks passed (plugin.json v1 schema, skills frontmatter, MCP constraints, lifecycle hooks, legal parity).',
);
console.log(
  '[validate-fallback] Note: This local fallback check is distinct from official `agy plugin validate --strict plugin`.',
);
