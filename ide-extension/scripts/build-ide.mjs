import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { deflateRawSync } from 'node:zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const IDE_ROOT = resolve(__dirname, '..');
const REPO_ROOT = resolve(IDE_ROOT, '..');
const PLUGIN_ROOT = join(REPO_ROOT, 'plugin');
const DIST_DIR = join(IDE_ROOT, 'dist');

// Reuse esbuild already installed in plugin/node_modules (zero duplicate node_modules!)
const esbuild = await import(pathToFileURL(join(PLUGIN_ROOT, 'node_modules', 'esbuild', 'lib', 'main.js')).href);

mkdirSync(DIST_DIR, { recursive: true });

// 1. Bundle extension.mjs + plugin/lib/analyzer.mjs + plugin/lib/i18n.mjs into single CJS file
const extBundlePath = join(DIST_DIR, 'extension.cjs');
await esbuild.build({
  entryPoints: [join(IDE_ROOT, 'src', 'extension.mjs')],
  bundle: true,
  platform: 'node',
  target: ['node18'],
  format: 'cjs',
  minify: true,
  external: ['vscode'],
  define: {
    'import.meta.url': '__cmImportMetaUrl',
  },
  banner: {
    js: [
      '/*! Context Monitor IDE — Required Notice: Copyright (c) 2026 David Pham — Meta Mind (https://metamind.vip | contact@metamind.vip) | SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0 */',
      "const __cmImportMetaUrl = require('node:url').pathToFileURL(__filename).href;",
    ].join('\n'),
  },
  outfile: extBundlePath,
});

// 2. Copy shared UI bundle from plugin/server/ui.html
const srcUiHtml = join(PLUGIN_ROOT, 'server', 'ui.html');
if (!existsSync(srcUiHtml)) {
  throw new Error('Missing plugin/server/ui.html — run plugin/scripts/build-ui.mjs first.');
}
const distUiHtml = join(DIST_DIR, 'ui.html');
copyFileSync(srcUiHtml, distUiHtml);

// 3. Minimal pure-Node ZIP/VSIX builder (zero vsce/external zip tools required)
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipBuffer(entries) {
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
    const raw = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, 'utf8');
    const comp = deflateRawSync(raw, { level: 9 });
    const crc = crc32(raw);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0x5821, 12); // mod date
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(comp.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localChunks.push(localHeader, nameBuf, comp);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8
    centralHeader.writeUInt16LE(8, 10); // deflate
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0x5821, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(comp.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + comp.length;
  }

  const centralBuf = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralBuf, eocd]);
}

const pkg = JSON.parse(readFileSync(join(IDE_ROOT, 'package.json'), 'utf8'));
const escXml = (s) =>
  String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const contentTypesXml = `<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="json" ContentType="application/json" />
  <Default Extension="cjs" ContentType="application/javascript" />
  <Default Extension="html" ContentType="text/html" />
  <Default Extension="svg" ContentType="image/svg+xml" />
  <Default Extension="md" ContentType="text/markdown" />
  <Default Extension="vsixmanifest" ContentType="text/xml" />
  <Override PartName="/extension/LICENSE" ContentType="text/plain" />
  <Override PartName="/extension/NOTICE" ContentType="text/plain" />
</Types>
`;

const vsixManifestXml = `<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
  <Metadata>
    <Identity Language="en-US" Id="${escXml(pkg.name)}" Version="${escXml(pkg.version)}" Publisher="${escXml(pkg.publisher)}" />
    <DisplayName>${escXml(pkg.displayName)}</DisplayName>
    <Description xml:space="preserve">${escXml(pkg.description)}</Description>
    <Tags>antigravity,context,tokens,monitor,multilingual,metamind</Tags>
    <Categories>Other,Visualization</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <MoreInfo>https://metamind.vip</MoreInfo>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="${escXml(pkg.engines.vscode)}" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionDependencies" Value="" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionPack" Value="" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="ui" />
    </Properties>
    <License>extension/LICENSE</License>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code" />
  </Installation>
  <Dependencies />
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Content.License" Path="extension/LICENSE" Addressable="true" />
  </Assets>
</PackageManifest>
`;

const vsixEntries = [
  { name: '[Content_Types].xml', data: contentTypesXml },
  { name: 'extension.vsixmanifest', data: vsixManifestXml },
  { name: 'extension/package.json', data: readFileSync(join(IDE_ROOT, 'package.json')) },
  { name: 'extension/dist/extension.cjs', data: readFileSync(extBundlePath) },
  { name: 'extension/dist/ui.html', data: readFileSync(distUiHtml) },
  { name: 'extension/media/icon.svg', data: readFileSync(join(IDE_ROOT, 'media', 'icon.svg')) },
  { name: 'extension/README.md', data: readFileSync(join(IDE_ROOT, 'README.md')) },
  { name: 'extension/LICENSE', data: readFileSync(join(REPO_ROOT, 'LICENSE')) },
  { name: 'extension/NOTICE', data: readFileSync(join(REPO_ROOT, 'NOTICE')) },
  { name: 'extension/TRADEMARK.md', data: readFileSync(join(REPO_ROOT, 'TRADEMARK.md')) },
  { name: 'extension/THIRD_PARTY_NOTICES.md', data: readFileSync(join(REPO_ROOT, 'THIRD_PARTY_NOTICES.md')) },
];

const vsixPath = join(DIST_DIR, 'context-monitor-ide.vsix');
writeFileSync(vsixPath, buildZipBuffer(vsixEntries));

console.log(`Built ${extBundlePath} (${statSync(extBundlePath).size} bytes)`);
console.log(`Built ${vsixPath} (${statSync(vsixPath).size} bytes)`);
