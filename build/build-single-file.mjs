// ============================================================================
//  SINGLE-FILE BUILD
// ============================================================================
//  Produces dist/bulltoshi-pixel.html: the entire game — every module, the
//  stylesheet, the markup — inlined into one document that runs from a plain
//  double-click, with no server, no install and no network.
//
//  The normal multi-file version is still the one to develop against and to
//  deploy; this exists so the game can be handed to someone as a single file.
//
//    node build/build-single-file.mjs
// ============================================================================

import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist');

const html = await readFile(join(root, 'index.html'), 'utf8');
const css = await readFile(join(root, 'styles', 'ui.css'), 'utf8');
const manifest = JSON.parse(await readFile(join(root, 'version.json'), 'utf8'));

// Where a downloaded copy checks whether it has gone stale. Only the single-file
// build gets this; the hosted build is always current and makes no such request.
const BRANCH = process.env.BULLTOSHI_BRANCH || 'claude/bulltoshi-pixel-mmorpg-125ahu';
const MANIFEST_URL =
  `https://raw.githubusercontent.com/troyph30/troyph30/refs/heads/${BRANCH}/version.json`;

// Bundle every module into one IIFE. `format: iife` matters: a module script
// still counts as a module to the browser and stays blocked on file://.
const bundled = await build({
  entryPoints: [join(root, 'src', 'main.js')],
  bundle: true,
  format: 'iife',
  target: ['chrome100', 'firefox100', 'safari15'],
  write: false,
  legalComments: 'none',
  minify: false,
});
const js = bundled.outputFiles[0].text;

let doc = html;

// inline the stylesheet
doc = doc.replace(/<link rel="stylesheet"[^>]*>/, `<style>\n${css}\n</style>`);

// the file:// warning is exactly what this build makes untrue
doc = doc.replace(/<script>\s*\/\/ Opened by double-clicking[\s\S]*?<\/script>\s*/, '');

// swap the module entry point for the bundle
doc = doc.replace(
  /<script type="module" src="\.\/src\/main\.js"><\/script>/,
  `<script>\n` +
  `globalThis.__BULLTOSHI_VERSION__ = ${JSON.stringify(manifest.version)};\n` +
  `globalThis.__BULLTOSHI_MANIFEST__ = ${JSON.stringify(MANIFEST_URL)};\n` +
  `${js}\n</script>`,
);

// social preview tags are meaningless in a local file, and they point at a host
doc = doc.replace(/<meta property="og:[^>]*>\s*/g, '');
doc = doc.replace(/<meta name="twitter:[^>]*>\s*/g, '');

doc = doc.replace(
  '<title>BULLTOSHI PIXEL</title>',
  '<title>BULLTOSHI PIXEL — single file</title>',
);

await mkdir(out, { recursive: true });
const target = join(out, 'bulltoshi-pixel.html');
await writeFile(target, doc, 'utf8');

const kb = (Buffer.byteLength(doc) / 1024).toFixed(0);
console.log(`built ${target}`);
console.log(`  v${manifest.version} · ${kb} KB · plays fully offline`);
console.log('  makes one optional request on the title screen to check for a newer file');
if (/src=["']\.\//.test(doc) || /href=["']\.\//.test(doc)) {
  console.warn('  WARNING: a relative reference survived — the file is not self-contained');
  process.exitCode = 1;
}
