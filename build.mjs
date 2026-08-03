// Builds dist/chromium and dist/firefox from src/.
// - Bundles the content script with esbuild (IIFE, browser target).
// - Generates per-browser manifest.json.
// - Rasterizes the logo (assets/logo.svg) into the PNG icon sizes.

import { build } from 'esbuild';
import { mkdir, writeFile, rm, copyFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';

const ROOT = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

// Single source of truth for the version: package.json.
const PKG = JSON.parse(await readFile(path.join(ROOT, 'package.json'), 'utf8'));
const ENTRIES = {
  inject: path.join(ROOT, 'src/content/inject.ts'),
  popup: path.join(ROOT, 'src/popup/popup.ts'),
};
const POPUP_HTML = path.join(ROOT, 'src/popup/popup.html');
const LOGO_SVG = path.join(ROOT, 'assets/logo.svg');
const ICON_SIZES = [16, 32, 48, 128];

const TARGETS = [
  { name: 'chromium', extra: {} },
  {
    name: 'firefox',
    extra: {
      browser_specific_settings: {
        gecko: {
          id: 'copy-as-markdown-for-confluence@honeymaro',
          strict_min_version: '115.0',
          // Firefox now requires an explicit data-collection declaration.
          // The extension collects nothing, so declare the "none" sentinel.
          data_collection_permissions: { required: ['none'] },
        },
      },
    },
  },
];

// --- PNG icon generation (rasterize assets/logo.svg per size) ---
const LOGO_SOURCE = await readFile(LOGO_SVG);

function renderIcon(size) {
  const resvg = new Resvg(LOGO_SOURCE, { fitTo: { mode: 'width', value: size } });
  return resvg.render().asPng();
}

function baseManifest() {
  const icons = Object.fromEntries(ICON_SIZES.map((s) => [s, `icons/icon-${s}.png`]));
  return {
    manifest_version: 3,
    name: 'Copy as Markdown for Confluence',
    version: PKG.version,
    description: 'Copy a Confluence Cloud page as Markdown, or export it to a .md file.',
    icons,
    action: { default_title: 'Copy as Markdown for Confluence', default_icon: icons, default_popup: 'popup.html' },
    permissions: ['clipboardWrite', 'storage'],
    content_scripts: [
      {
        matches: ['https://*.atlassian.net/wiki/*'],
        js: ['inject.js'],
        run_at: 'document_idle',
      },
    ],
  };
}

async function buildTarget(target) {
  const outDir = path.join(ROOT, 'dist', target.name);
  await rm(outDir, { recursive: true, force: true });
  await mkdir(path.join(outDir, 'icons'), { recursive: true });

  await build({
    entryPoints: ENTRIES,
    outdir: outDir,
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: target.name === 'firefox' ? ['firefox115'] : ['chrome110'],
    legalComments: 'none',
    logLevel: 'warning',
  });

  await copyFile(POPUP_HTML, path.join(outDir, 'popup.html'));

  const manifest = { ...baseManifest(), ...target.extra };
  await writeFile(
    path.join(outDir, 'manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n'
  );

  for (const size of ICON_SIZES) {
    await writeFile(path.join(outDir, 'icons', `icon-${size}.png`), renderIcon(size));
  }

  return outDir;
}

const built = [];
for (const target of TARGETS) {
  built.push(await buildTarget(target));
}
console.log('Built:\n' + built.map((d) => '  ' + path.relative(ROOT, d)).join('\n'));
