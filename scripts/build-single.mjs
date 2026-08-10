/**
 * Bundles the production build into ONE self-contained .html file.
 *
 * Everything (CSS, JS, the pixel font, the favicon) is inlined, so the result
 * can be opened straight from a phone or USB stick with no server, and the
 * game keeps working offline. Run `npm run build` first.
 *
 * Outputs:
 *   dist-single/bulltoshi-tamapet.html   full standalone document
 *   dist-single/artifact-body.html       same page as a body-only fragment
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const out = join(root, 'dist-single');

if (!existsSync(join(dist, 'index.html'))) {
  console.error('dist/index.html not found — run `npm run build` first.');
  process.exit(1);
}

const html = readFileSync(join(dist, 'index.html'), 'utf8');

const cssHref = html.match(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/)?.[1];
const jsSrc = html.match(/<script[^>]+type="module"[^>]+src="([^"]+)"/)?.[1];
if (!cssHref || !jsSrc) {
  console.error('Could not find the built CSS/JS references in dist/index.html.');
  process.exit(1);
}

let css = readFileSync(join(dist, cssHref.replace(/^\//, '')), 'utf8');
const js = readFileSync(join(dist, jsSrc.replace(/^\//, '')), 'utf8');

// Inline the self-hosted pixel font.
const font = readFileSync(join(dist, 'fonts/press-start-2p-latin.woff2')).toString('base64');
css = css.replace(
  /url\(\/fonts\/press-start-2p-latin\.woff2\)/g,
  `url(data:font/woff2;base64,${font})`,
);

const favicon = readFileSync(join(dist, 'favicon.svg')).toString('base64');
const title = 'Bulltoshi TamaPet — Raise Your Bull';
const description =
  'Turn your Bulltoshi into a virtual pet. Upload your Bull, name it, raise it. No wallet required.';

// The script is inlined verbatim; guard against an early </script> in a string.
const inlineJs = js.replace(/<\/script>/gi, '<\\/script>');

const body = `<title>${title}</title>
<div id="root"></div>
<noscript>Bulltoshi TamaPet needs JavaScript enabled — the whole game runs in your browser.</noscript>
<style>${css}</style>
<script type="module">${inlineJs}</script>`;

const standalone = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover, maximum-scale=5.0" />
    <meta name="theme-color" content="#0b0713" />
    <meta name="description" content="${description}" />
    <meta name="color-scheme" content="dark" />
    <link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${favicon}" />
    <title>${title}</title>
    <style>${css}</style>
  </head>
  <body>
    <div id="root"></div>
    <noscript>Bulltoshi TamaPet needs JavaScript enabled — the whole game runs in your browser.</noscript>
    <script type="module">${inlineJs}</script>
  </body>
</html>
`;

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'bulltoshi-tamapet.html'), standalone);
writeFileSync(join(out, 'artifact-body.html'), body);

const kb = (s) => `${(Buffer.byteLength(s) / 1024).toFixed(0)}KB`;
console.log(`dist-single/bulltoshi-tamapet.html  ${kb(standalone)}`);
console.log(`dist-single/artifact-body.html      ${kb(body)}`);
