#!/usr/bin/env node
'use strict';
/* ---------- render.js: a Tensorosaurus project file → PNG, SVG or PDF, without a browser ----------
   Usage: node rendering/render.js drawing.json [out.png|out.svg|out.pdf] [--white]
          (default: drawing.png next to the .json; PNG at 4×, 288 dpi, like Export in the app)
   Needs Node 18 or newer and nothing else (no packages). It runs the app's own files (index.html's scripts but the page's
   own, js/ui/) and rendering/raster.js: the drawing is read with loadDoc and drawn as Export draws it, the PNG by raster.js.
   Text needs DejaVu Sans: fonts/DejaVuSans.ttf when it is there, else the CDN copy the app uses (needs internet).
   For agents: build and check figures this way (write the .json, render it, look at the PNG). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const args = process.argv.slice(2), white = args.includes('--white'), [src, dst] = args.filter(a => a !== '--white');
const fail = msg => { console.error('render.js: ' + msg); process.exit(1); };
if (!src) { console.error('Usage: node rendering/render.js drawing.json [out.png|out.svg|out.pdf] [--white]'); process.exit(2); }
const out = dst || src.replace(/\.json$/i, '') + '.png', as = path.extname(out).slice(1).toLowerCase();
if (!['png', 'svg', 'pdf'].includes(as)) fail('the output must end in .png, .svg or .pdf');
if (!fs.existsSync(src)) fail(`no file ${src}`);
if (!globalThis.CompressionStream) fail('needs Node 18 or newer');
// the app's files share one global scope, as classic <script> tags do in the page: all of index.html's but the page's
// own (js/ui/), in its order, then raster.js
const root = path.join(__dirname, '..');
const scripts = [...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
for (const f of [...scripts.filter(s => !s.startsWith('js/ui/')), 'rendering/raster.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
}
const fontFile = path.join(root, 'fonts', 'DejaVuSans.ttf');
globalThis.renderJob = { json: fs.readFileSync(src, 'utf8'), as, white, font: fs.existsSync(fontFile) ? new Uint8Array(fs.readFileSync(fontFile)) : null };
vm.runInThisContext(`(async ({ json, as, white, font }) => {
  if (font) _fontBytes = font;
  loadDoc(json); settings.white = white;
  const prep = await exportPrep();
  if (!prep) throw new Error('the drawing is empty');
  return as === 'svg' ? new Blob([svgDocument(prep)]) : as === 'pdf' ? pdfBlob(prep) : withDPI(await rasterPNG(prep, 4), 288);
})(renderJob)`).then(async blob => {
  fs.writeFileSync(out, new Uint8Array(await blob.arrayBuffer()));
  console.log(out);
}, e => fail(e.message));
