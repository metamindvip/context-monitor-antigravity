import { statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const outFile = join(root, 'server', 'mcp-server.bundle.mjs');

await esbuild.build({
  entryPoints: [join(root, 'server', 'mcp-server.mjs')],
  bundle: true,
  platform: 'node',
  target: ['node18'],
  format: 'esm',
  minify: true,
  outfile: outFile,
  banner: {
    js: [
      '/*! Context Monitor — Required Notice: Copyright (c) 2026 David Pham — Meta Mind (https://metamind.vip | contact@metamind.vip) | SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0 */',
      '// Zero-dependency MCP server bundle for Context Monitor (generated from server/mcp-server.mjs).',
      "import { createRequire as __cmCreateRequire } from 'node:module';",
      'const require = __cmCreateRequire(import.meta.url);',
    ].join('\n'),
  },
});

const size = statSync(outFile).size;
console.log(`Built ${outFile} (${size} bytes)`);
