import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

function loadOptionalPngDataUri(relPath) {
  const full = join(root, relPath);
  if (!existsSync(full)) return '';
  const buf = readFileSync(full);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

// Supports TRADEMARK.md fork compliance: if brand PNGs are removed in a fork, builds cleanly with neutral fallback
const brandLogoDark = loadOptionalPngDataUri(join('assets', 'meta-mind-dark.png'));
const brandLogoLight = loadOptionalPngDataUri(join('assets', 'meta-mind-light.png'));

const result = await esbuild.build({
  entryPoints: [join(root, 'ui-src', 'app.ts')],
  bundle: true,
  format: 'esm',
  minify: true,
  target: ['es2022'],
  define: {
    __BRAND_LOGO_DARK__: JSON.stringify(brandLogoDark),
    __BRAND_LOGO_LIGHT__: JSON.stringify(brandLogoLight),
  },
  write: false,
});

const PLACEHOLDER = '/* __INLINE_BUNDLE__ */';
const CSP_PLACEHOLDER = '<!-- __STANDALONE_CSP__ -->';
const rawJs = result.outputFiles[0].text;
const bundledJs = rawJs.replace(/<\/(script)/gi, '<\\/$1');
const template = readFileSync(join(root, 'ui-src', 'template.html'), 'utf8');
if (!template.includes(PLACEHOLDER)) {
  throw new Error(`Missing required placeholder ${PLACEHOLDER} in ui-src/template.html`);
}

// Compute exact SHA-256 hash of the inline <script type="module"> body for standalone HTML CSP enforcement
const scriptSha256 = createHash('sha256').update(bundledJs, 'utf8').digest('base64');
const standaloneCspMeta =
  `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; ` +
  `script-src 'sha256-${scriptSha256}'; style-src 'unsafe-inline'; img-src data: blob:; font-src data: blob:; base-uri 'none'; form-action 'none';" />`;

let finalHtml = template.includes(CSP_PLACEHOLDER)
  ? template.replace(CSP_PLACEHOLDER, () => standaloneCspMeta)
  : template.replace('<head>', `<head>\n  ${standaloneCspMeta}`);

finalHtml = finalHtml.replace(PLACEHOLDER, () => bundledJs);

const closeScriptCount = (finalHtml.match(/<\/script/gi) || []).length;
if (closeScriptCount !== 1) {
  throw new Error(`Expected exactly 1 </script tag in output HTML, found ${closeScriptCount}`);
}

const outPath = join(root, 'server', 'ui.html');
writeFileSync(outPath, finalHtml, 'utf8');
console.log(
  `Built ${outPath} (${Buffer.byteLength(finalHtml, 'utf8')} bytes, brandAssets=${Boolean(brandLogoDark && brandLogoLight)}, cspHash=sha256-${scriptSha256.slice(0, 12)}...)`,
);
