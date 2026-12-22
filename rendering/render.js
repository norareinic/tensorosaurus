#!/usr/bin/env node
'use strict';
/* ---------- render.js: a Tensorosaurus project file or figure script → PNG, SVG, PDF or a project file, without a browser ----------
   Usage: node rendering/render.js figure.json|figure.js [out.png|out.svg|out.pdf|out.json] [--white]
          (default: figure.png next to the input; PNG at 4×, 288 dpi, like Export in the app; .json: a project file
          that opens in the app, as Save writes it)
   Needs Node 18 or newer and nothing else (no packages). It runs the app's own files (index.html's scripts but the page's
   own, js/ui/) and rendering/raster.js: a .json is read with loadDoc, and the drawing is drawn as Export draws it.
   Labels are in Computer Modern (fonts/cm.js), other text needs DejaVu Sans: fonts/DejaVuSans*.ttf (regular, oblique) when there, else the CDN copy
   the app uses (needs internet).
   For agents: build and check figures this way (write the script, render it, look at the PNG). Example:
   rendering/examples/contraction.js.

   A figure script (.js) is JavaScript run with the app's model in scope, on an empty drawing; it may use await. What it
   makes is checked as a saved file would be (saveDoc → loadDoc) and drawn. Points are [x, y] in pt, y down; a tensor's
   centre is (x, y); angles in degrees, clockwise. Colours: '#rrggbb' or CSS names. Objects come back from the add…
   functions, their ids as .id; ids are 't…' (tensors), 'l…' (legs), 'x…' (texts), 'w…' (lines), 'b…' (boxes).
   Keep the app's default sizes: lines 4 pt, tensors 48 pt (rect 72 × 48), labels and text 28 pt, box edges 3 pt. Their
   ratios are the house style; set sw, w / h or label sizes only when asked to (a tall rect for a big tensor is fine).
   Keep to the app's palette too, unless told which colours to use: fills SLATEBLUE (new tensors), TOMATO, OLIVE, GOLD,
   BEIGE, BLACK, WHITE (constants, in scope); edges, legs, lines and text black.
   Let the app do the layout; place by hand only what it cannot know:
   - Contract boxes: fitBox(tids), never points by hand. It follows the links between those tensors and carves round
     the ones left out (L shapes, notches, a box round a tensor and its neighbour but not the one below); set
     box.color = 'none' for no fill. It does not steer round labels: move a label (placeLegLabel) if a box line crosses it.
   - Straight legs: make the links, then levelLegs(their ids; it straightens curves too, so bend those after). Links come out straight and level (at the smaller
     tensor's height beside a tall rectangle), side by side where several meet; no y to match by hand. legEndAt only
     to choose where along a long side a leg leaves (then keep the free end at the same y: freeEndAt).
   - Open legs: addOpenLeg(t, 's') is already the right length and direction.
   - Curves: legMiddleTo(l, p) after the ends are where they should be.
   - Labels: placeLegLabel(l, side) puts one beside its leg, clear of it; look at the render for clashes.
   Making things
     addTensor({x, y, shape, w, h, rot, fill, stroke, sw, label: {text, size, color, italic, font}})   shape: circle (48 × 48),
       square (48), rect (72 × 48), triangle (60), corner (72, a right triangle,
       right angle at the bottom left, x, y its centroid), dot (27, black)
     addHandTensor(pts, {fill, label, …})   a tensor with a smooth outline of its own through pts ([[x, y], …], every 5 pt or so)
     A leg's ends stay at their spots on the edges: place the tensors first, then their legs.
     addLink(a, b, {label: {text, size, color, italic, font, t, off}, color, sw, dash})   a leg between tensors a and b (ids);
       a === b: a loop, needs tan (see contractTogether); label t: where along the leg (0…1), off: how far off it
     addOpenLeg(tid, dir, {len, label, color, sw, dash})   dir: 'n' 'ne' 'e' 'se' 's' 'sw' 'w' 'nw' or [dx, dy];
       len from the centre (default: LEG_OUT = 42 pt from the edge, its end on the 6 pt steps in the eight named directions)
     addText({x, y, text, size, color, italic, font, align: 'left'|'center'|'right', rot})   text: '\n' for new lines;
       LaTeX-like A_i^{\dagger}, \chi, \hat{m} (also \bar \tilde \dot \vec, over several letters too), d m^3 t^2 (a space is a space); italic (true): the whole text, as in labels;
       font: 'cm' (Computer Modern) or 'sans' (DejaVu Sans). Labels start as 'cm' italic, as in LaTeX; texts as 'sans'
     addLine({kind: 'line'|'arrow'|'cut'|'round'|'square'|'curly', p0, p1, bend, color, sw, dash, label: ''|'QR'|'SVD'})
       a free line, arrow (head at p1), QR / SVD cut or bracket (bend: its depth)
     fitBox(tids, loopIds)   a contract box fitted round tensors, as the app's Contract box (see above)
     addBox({shape: 'round'|'hand', pts, r, color, stroke, sw}), addRectBox([x, y], w, h)   a box through pts, or a
       rectangle (color: its fill, as a rule a pale one: paleOf(TOMATO), or 'none'); 'hand' smooths the points into a curve that bulges past them
     addPreset({type: 'mps'|'mpo'|'peps'|'ttn', at: [x, y] (needed), fill, n | lx, ly | depth})   the new tensor ids
   Shaping legs (l: a leg object; points in pt)
     legEndAt(l, 'a'|'b', p)   that end on its tensor's edge at the point nearest p
     freeEndAt(l, p)            an open leg's free end at p
     legMiddleTo(l, p)          bend the leg so its middle goes through p (ends stay)
     levelLegs(ids)             the app's Level: straight, side by side, straight out of straight sides
     straightenLegs(ids)        the app's Straighten
     placeLegLabel(l, 'left'|'right'|'top'|'bottom'); alignLegLabels(ids, 'left'|'hcenter'|'right'|'top'|'vcenter'|'bottom')
   Editing as in the app
     connectChain(tids)   links in that order; contractTogether(l1id, l2id)   two open legs → a link (one tensor: a loop)
     contractViaLeg(lid, tid); contractViaLegs(lids, tid); cutLinks(ids); splitLink(lid, shape, at); mergeTensors(tids, keepId) (Contract)
     rotateTensors(tids, deg); flipTensors(tids, 'h'|'v') (each in place, its legs staying where they are; a third argument
       true turns the legs too); resizeTensor(t, w, h); deleteIds(ids)
     selection-based ones: sel.clear(); ids.forEach(id => sel.add(id)); then alignSelection('left'|'hcenter'|…|'dh'|'dv'),
       turnSelection(deg), flipSelection('h'|'v') (about the middle of the tensors); selectNetwork(tids) selects whole networks
   Looking things up: state.tensors / legs / texts / lines / boxes, tensorById(id), legById(id), legGeom(l) ({p0, p1,
     …}: where the leg is drawn), geomAt(legGeom(l), 0.5).p (its middle), linksBetween(a, b) */
const fs = require('fs'), path = require('path'), vm = require('vm');
const args = process.argv.slice(2), white = args.includes('--white'), [src, dst] = args.filter(a => a !== '--white');
const fail = msg => { console.error('render.js: ' + msg); process.exit(1); };
if (!src) { console.error('Usage: node rendering/render.js figure.json|figure.js [out.png|out.svg|out.pdf|out.json] [--white]'); process.exit(2); }
const script = /\.js$/i.test(src), out = dst || src.replace(/\.(json|js)$/i, '') + '.png', as = path.extname(out).slice(1).toLowerCase();
if (!['png', 'svg', 'pdf', 'json'].includes(as)) fail('the output must end in .png, .svg, .pdf or .json');
if (path.resolve(out) === path.resolve(src)) fail('the output would overwrite the input');
if (!fs.existsSync(src)) fail(`no file ${src}`);
if (!globalThis.CompressionStream) fail('needs Node 18 or newer');
// the app's files share one global scope, as classic <script> tags do in the page: all of index.html's but the page's
// own (js/ui/), in its order, then raster.js
const root = path.join(__dirname, '..');
const scripts = [...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
for (const f of [...scripts.filter(s => !s.startsWith('js/ui/')), 'rendering/raster.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
}
const fontFile = face => path.join(root, 'fonts', `${face}.ttf`);
(async () => {
  const text = fs.readFileSync(src, 'utf8');
  // the fonts first, so text is measured as it is drawn (a script's label boxes too): both faces from fonts/; a
  // missing file from the CDN (the regular face now, italic when a text uses it)
  globalThis.renderFonts = vm.runInThisContext('FONT_FACES').map(f => (fs.existsSync(fontFile(f)) ? new Uint8Array(fs.readFileSync(fontFile(f))) : null));
  await vm.runInThisContext('_fontBytes = _fontBytes.map((b, i) => b || renderFonts[i]); getFontBytes()');
  let json = text;
  if (script) {
    // the figure script, in a function of its own (its names stay its own; await works), on its first line's numbers
    vm.runInThisContext('state = newState(); sel.clear();');
    try {
      await new vm.Script(`(async () => { ${text}\n})()`, { filename: path.resolve(src) }).runInThisContext();
    } catch (e) {
      const at = String(e.stack || '').split('\n').find(s => s.includes(path.resolve(src)));
      fail(`${e.message}${at ? '\n  ' + at.trim() : ''}`);
    }
    json = vm.runInThisContext('saveDoc()'); // what the script made, checked as a saved file is
  }
  globalThis.renderJob = { json, as, white };
  const blob = await vm.runInThisContext(`(async ({ json, as, white }) => {
    loadDoc(json); settings.white = white;
    if (as === 'json') return new Blob([saveDoc()]);
    const prep = await exportPrep();
    if (!prep) throw new Error('the drawing is empty');
    return as === 'svg' ? new Blob([svgDocument(prep)]) : as === 'pdf' ? pdfBlob(prep) : withDPI(await rasterPNG(prep, 4), 288);
  })(renderJob)`);
  fs.writeFileSync(out, new Uint8Array(await blob.arrayBuffer()));
  console.log(out);
})().catch(e => fail(e.message));
