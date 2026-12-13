// Required Notice: Copyright (c) 2026 David Pham — Meta Mind (https://metamind.vip | contact@metamind.vip)
// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Generates THIRD_PARTY_NOTICES.md directly from esbuild metafiles of all distributable bundles
// and syncs required legal files (LICENSE, NOTICE, TRADEMARK.md, THIRD_PARTY_NOTICES.md) into plugin/.

import { copyFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const PLUGIN_ROOT = join(REPO_ROOT, 'plugin');
const IDE_ROOT = join(REPO_ROOT, 'ide-extension');

const esbuild = await import(pathToFileURL(join(PLUGIN_ROOT, 'node_modules', 'esbuild', 'lib', 'main.js')).href);

async function collectBundlePackages(bundleName, esbuildOpts) {
  const res = await esbuild.build({ ...esbuildOpts, write: false, metafile: true });
  const found = new Set();
  for (const inp of Object.keys(res.metafile.inputs || {})) {
    const norm = inp.replace(/\\/g, '/');
    const m = /node_modules\/(@[^/]+\/[^/]+|[^/]+)\//.exec(norm);
    if (m && m[1]) {
      found.add(m[1]);
    }
  }
  return { bundleName, packages: Array.from(found).sort() };
}

function readPackageNoticeInfo(pkgName) {
  const pkgDir = join(PLUGIN_ROOT, 'node_modules', ...pkgName.split('/'));
  const pkgJsonPath = join(pkgDir, 'package.json');
  if (!existsSync(pkgJsonPath)) {
    throw new Error(`Missing package.json for bundled dependency: ${pkgName}`);
  }
  const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf8'));
  const files = readdirSync(pkgDir).filter((f) => /^(licen[sc]e|notice|copying)(\..+)?$/i.test(f)).sort();
  if (files.length === 0) {
    throw new Error(`Missing LICENSE/NOTICE file in node_modules for bundled dependency: ${pkgName}@${pkg.version}`);
  }

  const licenseTexts = files.map((f) => ({
    filename: f,
    content: readFileSync(join(pkgDir, f), 'utf8').replace(/\r\n/g, '\n').trim(),
  }));

  const repoUrl =
    typeof pkg.repository === 'string'
      ? pkg.repository
      : pkg.repository && typeof pkg.repository.url === 'string'
        ? pkg.repository.url.replace(/^git\+/, '').replace(/\.git$/, '')
        : '';
  const homepage = typeof pkg.homepage === 'string' ? pkg.homepage : repoUrl;

  return {
    name: pkgName,
    version: String(pkg.version || 'unknown'),
    license: typeof pkg.license === 'string' ? pkg.license : JSON.stringify(pkg.license || 'UNKNOWN'),
    homepage,
    licenseTexts,
  };
}

const serverScan = await collectBundlePackages('plugin/server/mcp-server.bundle.mjs', {
  entryPoints: [join(PLUGIN_ROOT, 'server', 'mcp-server.mjs')],
  bundle: true,
  platform: 'node',
  target: ['node18'],
  format: 'esm',
});

const uiScan = await collectBundlePackages('plugin/server/ui.html & ide-extension/dist/ui.html', {
  entryPoints: [join(PLUGIN_ROOT, 'ui-src', 'app.ts')],
  bundle: true,
  format: 'esm',
  target: ['es2022'],
  define: {
    __BRAND_LOGO_DARK__: JSON.stringify(''),
    __BRAND_LOGO_LIGHT__: JSON.stringify(''),
  },
});

const ideScan = await collectBundlePackages('ide-extension/dist/extension.cjs', {
  entryPoints: [join(IDE_ROOT, 'src', 'extension.mjs')],
  bundle: true,
  platform: 'node',
  target: ['node18'],
  format: 'cjs',
  external: ['vscode'],
  define: {
    'import.meta.url': JSON.stringify('file:///extension.cjs'),
  },
});

const pkgBundles = new Map();
for (const scan of [serverScan, uiScan, ideScan]) {
  for (const pkgName of scan.packages) {
    if (!pkgBundles.has(pkgName)) pkgBundles.set(pkgName, []);
    pkgBundles.get(pkgName).push(scan.bundleName);
  }
}

const allPkgNames = Array.from(pkgBundles.keys()).sort();
const details = allPkgNames.map((name) => ({
  ...readPackageNoticeInfo(name),
  bundles: pkgBundles.get(name),
}));

const lines = [
  '# Third-Party Open-Source Software Notices',
  '',
  'This document is automatically generated from the exact `esbuild` metafiles of all pre-built bundles distributed by **Context Monitor — Meta Mind** (`plugin/server/mcp-server.bundle.mjs`, `plugin/server/ui.html`, `ide-extension/dist/ui.html`, and `ide-extension/dist/extension.cjs`).',
  '',
  'Each component below is reproduced with the exact version, SPDX license metadata, and verbatim copyright/license notice bundled from `plugin/node_modules` at lockfile resolution time.',
  '',
  '## Bundle Coverage Summary',
  '',
  `| Package | Version | Declared License | Included In |`,
  `|---|---|---|---|`,
];

for (const d of details) {
  lines.push(`| \`${d.name}\` | \`${d.version}\` | \`${d.license}\` | ${d.bundles.join('; ')} |`);
}

lines.push('');
lines.push('- `ide-extension/dist/extension.cjs` bundles **0** third-party npm packages (Node.js built-ins + host-provided `vscode` API + project source only).');
lines.push('- `ide-extension/dist/context-monitor-ide.vsix` ships `extension/dist/ui.html`, which incorporates the 4 UI bundle packages listed above, plus this `THIRD_PARTY_NOTICES.md`, `LICENSE`, `NOTICE`, and `TRADEMARK.md`.');
lines.push('- `esbuild` is used strictly as a build-time bundler and is not shipped in any runtime bundle.');
lines.push('');
lines.push('---');
lines.push('');

for (const d of details) {
  lines.push(`## ${d.name}@${d.version}`);
  lines.push('');
  lines.push(`- **Declared License:** \`${d.license}\``);
  if (d.homepage) lines.push(`- **Homepage / Repository:** ${d.homepage}`);
  lines.push(`- **Bundled In:** ${d.bundles.join(', ')}`);
  lines.push('');
  for (const lt of d.licenseTexts) {
    lines.push(`### Verbatim \`${lt.filename}\``);
    lines.push('');
    lines.push('```text');
    lines.push(lt.content);
    lines.push('```');
    lines.push('');
  }
  lines.push('---');
  lines.push('');
}

const outContent = lines.join('\n').trimEnd() + '\n';
const rootNoticesPath = join(REPO_ROOT, 'THIRD_PARTY_NOTICES.md');
writeFileSync(rootNoticesPath, outContent, 'utf8');

// P0-02 Guard: Verify root NOTICE reproduces every verbatim Copyright line from every bundled package's LICENSE
const rootNoticePath = join(REPO_ROOT, 'NOTICE');
if (!existsSync(rootNoticePath)) {
  throw new Error('Missing root NOTICE file.');
}
const noticeText = readFileSync(rootNoticePath, 'utf8').replace(/\r\n/g, '\n');
const missingCopyrights = [];
for (const d of details) {
  if (!noticeText.includes(`${d.name} (v${d.version})`)) {
    missingCopyrights.push(`${d.name}@${d.version}: missing version header in NOTICE`);
  }
  for (const lt of d.licenseTexts) {
    const cLines = lt.content
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => /^(?:Portions\s+)?Copyright\s+(?:\(c\)|©|\d{4})/i.test(l));
    for (const cl of cLines) {
      if (!noticeText.includes(cl)) {
        missingCopyrights.push(`${d.name}@${d.version}: missing verbatim line "${cl}" in NOTICE`);
      }
    }
  }
}
if (missingCopyrights.length > 0) {
  throw new Error(`NOTICE copyright drift detected:\n  - ${missingCopyrights.join('\n  - ')}`);
}

// Keep plugin/ and ide-extension/ self-contained with byte-identical legal files
for (const legalFile of ['LICENSE', 'NOTICE', 'TRADEMARK.md', 'THIRD_PARTY_NOTICES.md']) {
  const src = join(REPO_ROOT, legalFile);
  if (existsSync(src)) {
    copyFileSync(src, join(PLUGIN_ROOT, legalFile));
    if (existsSync(IDE_ROOT)) {
      copyFileSync(src, join(IDE_ROOT, legalFile));
    }
  }
}

console.log(
  `Generated THIRD_PARTY_NOTICES.md (${allPkgNames.length} bundled packages: ${allPkgNames.join(', ')}), verified NOTICE copyright parity, and synced 4 legal files into plugin/ and ide-extension/.`,
);
