'use strict';
/* ---------- Document format: what a drawing holds, loading it and bringing older files up to date ----------
   tensor: {id:'t…', x, y, shape, w, h, rot, fh, fv, fill, stroke, sw, label:{text,size,color|null}, pts}
           label.at (once dragged): [u,v] in w and h from (x, y), before turning and mirroring; without it in the shape's middle
           pts (shape 'hand' only): [[x,y]…], its hand-drawn outline round (x, y), stretched to w × h
   leg:    {id:'l…', a, b|null, atA:[u,v], atB:[u,v]|null, end:[dx,dy]|null, tan:[[ux,uy],[ux,uy]]|null, hk, mid, color, sw,
            dash, label:{text, t, off, size, color}}
           Legs are drawn from edge to edge. atA/atB: the spot on the edge of a and b, in w and h from (x, y), before
           turning and mirroring (js/model/legs/ends.js); a file may leave them out: placed as Connect does
           b === null  -> open leg, its free end at `end` from its spot on the edge
           a === b     -> a loop (a trace): always with tan
           tan: a curve that leaves a along tan[0] and b (or the free end) along tan[1] (unit vectors on the page), as made
           by Connect from the directions of the two open legs
           hk: [kA, kB]|null  handle lengths set by hand (Handles mode, or a detour): the leg is then a cubic with those
           handles, open legs too; null: ~0.4 of the distance
           mid: [a, m, b]|null  a middle of its own (with hk: a handle was dragged): how far the middle m and the
           control points a, b beside it are from where that cubic has them, pt; the leg is then two cubics through m
   text:   {id:'x…', x, y, text, size, color, align, rot}   free text; '\n' in text starts a new line; align 'left' |
           'center' | 'right': the lines start, are centred or end at x (the block centred on y)
   line:   {id:'w…', kind:'line'|'arrow'|'cut'|'round'|'square'|'curly', p0:[x,y], p1:[x,y], bend, color, sw, dash, label}
           a free line (Misc), not attached to any tensor: a plain line, an arrow (head at p1), an QR / SVD cut
           (scissors at p0; label '' | 'QR' | 'SVD', written beside its middle), or a bracket (bend: its depth)
   box:    {id:'b…', shape:'round'|'hand', pts:[[x,y]…], r, color, sw, dash}   contract box: a closed outline,
           filled with color ('none': not) and edged in stroke; drawn below everything */

const DOC_VERSION = 2;
/* the colour a tensor label without one had in files before v 8: white on a dark fill, else black */
function autoLabelColor(fill) {
  const c = colorToHex(fill), lin = c && colorToRGB(c).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return c && 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2] < 0.36 ? WHITE : BLACK; // by the fill's luminance
}
/* bring older drawings up to date (a later format: one more step here, for a lower d.version).
   The count started again at 1: files from before that have v (4 to 9) in place of version.
   Before v 8: a tensor label without a colour was white on a dark fill, else black;
   before v 9: a box was filled with a pale version of its colour, now with the colour itself;
   before version 2: a triangle's label was centred on the triangle's box, now on the triangle itself, and
   a leg's ends were aimed (aoA, aoB): js/model/legs/upgrade.js, called by loadDoc */
function upgradeDoc(d) {
  if (d.v < 8) d.tensors.forEach(t => { if (t.label && t.label.color === null) t.label.color = autoLabelColor(t.fill); });
  if (d.v < 9) d.boxes.forEach(b => { if (b.color !== 'none') b.color = paleOf(colorToHex(b.color) || SLATEBLUE); });
  if (d.v || d.version < 2) d.tensors.forEach(t => { if (t.shape === 'triangle' && t.label && t.label.text) t.label.at = [0, 0]; });
  delete d.v;
}
function newState() {
  return { version: DOC_VERSION, tensors: [], legs: [], texts: [], boxes: [], lines: [], nextId: 1 };
}
/* the fields of each kind that have no default */
const DOC_OWN = { tensors: ['id', 'pts'], legs: ['id', 'a', 'end'], texts: ['id'], boxes: ['id'], lines: ['id'] };
const DOC_KINDS = [['tensors', 't'], ['legs', 'l'], ['texts', 'x'], ['boxes', 'b'], ['lines', 'w']];
/* The defaults of the file format: a field a file leaves out has this value (loadDoc fills it in, saveDoc leaves it
   out). Frozen: they are numbers here, not the app's values for new objects (DEFAULTS, SHAPES, …), so a new default
   in the app does not change files saved before. Changing one here does: it needs a DOC_VERSION bump and an upgradeDoc
   step that writes the old value into older files. The tests pin these values. An open leg's `end` has none (saveDoc
   always writes it; loadDoc points a missing one up, as long as a new leg) */
const DOC_SIZES = { circle: [48, 48], square: [48, 48], rect: [72, 48], triangle: [48, 48], corner: [72, 72], hand: [48, 48], dot: [16, 16] };
function docDefaults(kind, o) {
  // a label without a font is from before there were two; one without text has the style new labels start with
  const style = o.label && o.label.text ? { italic: false, font: 'sans' } : { italic: true, font: 'cm' };
  switch (kind) {
    case 'tensors': {
      const dot = o.shape === 'dot', [w, h] = DOC_SIZES[o.shape] || DOC_SIZES.circle;
      return { x: 0, y: 0, shape: 'circle', w, h, rot: 0, fh: false, fv: false, fill: dot ? BLACK : SLATEBLUE, stroke: dot ? 'none' : BLACK, sw: 4,
        label: { text: '', size: 28, color: BLACK, ...style } };
    }
    case 'legs': return Object.assign(o.b == null ? {} : { end: null }, { b: null, atA: null, atB: null, tan: null, hk: null, mid: null, color: BLACK, sw: 4,
      dash: false, label: { text: '', t: o.b == null ? 0.78 : 0.5, off: 24, size: 28, color: BLACK, ...style } });
    case 'texts': return { x: 0, y: 0, text: '', size: 28, color: BLACK, italic: false, font: 'sans', align: 'center', rot: 0 };
    case 'lines': return { kind: 'line', p0: [0, 0], p1: [96, 0], bend: 0, color: BLACK, sw: o.kind === 'cut' ? 10 : 4, dash: false, label: '', lt: 0.5, loff: null };
    case 'boxes': return { shape: 'round', pts: [], r: 18, color: '#efedfd', stroke: BLACK, sw: 3 };
  }
}
const isPlain = v => v !== null && typeof v === 'object' && !Array.isArray(v);
/* the drawing as a short file: fields at their default left out (a label too, when all of it is), numbers rounded
   (0.01 pt; directions and places along a leg or line, `tan` / `t` / `lt`, and in a tensor, `at` / `atA` / `atB`, 0.0001), no ids but the tensors' (legs
   refer to those; loadDoc numbers the rest again), no nextId, no indenting */
function saveDoc(s = state) {
  const round = (v, f) => (typeof v === 'number' ? Math.round(v * f) / f + 0 : Array.isArray(v) ? v.map(x => round(x, f)) : v); // + 0: no -0
  const short = (o, defs) => {
    const out = {};
    for (const k in o) {
      const v = isPlain(o[k]) ? short(o[k], isPlain(defs[k]) ? defs[k] : {}) : round(o[k], ['tan', 't', 'lt', 'at', 'atA', 'atB'].includes(k) ? 1e4 : 100);
      if (isPlain(v) ? Object.keys(v).length : JSON.stringify(v) !== JSON.stringify(defs[k])) out[k] = v;
    }
    return out;
  };
  const out = { version: DOC_VERSION };
  for (const [k] of DOC_KINDS) {
    if (!s[k].length && k !== 'tensors' && k !== 'legs') continue; // loadDoc needs those two
    out[k] = s[k].map(o => { const c = short(o, docDefaults(k, o)); if (k !== 'tensors') delete c.id; return c; });
  }
  return JSON.stringify(out);
}
/* A file may leave out any field that has a default (a short hand-written one, say: {"id":"t1","x":0,"y":0} is a
   circle tensor; an open leg without `end` points up, one without `atA` leaves from the middle; links without ends are
   placed as Connect does), and the ids of objects nothing refers to. Ids that are there
   must be a kind's letter and a number (t12, l3, …) and differ, and legs must be attached to tensors that are there;
   nextId goes past the highest id. A field the format does not know is dropped. Every colour becomes '#rrggbb' (or stays 'none'); one that is not a colour gets the
   default, so nothing from a file goes into the drawing's markup unchecked. (Figures are easier to build with a script:
   rendering/render.js) */
function loadDoc(json) {
  const raw = typeof json === 'string' ? JSON.parse(json) : deepClone(json);
  if (!raw || !Array.isArray(raw.tensors) || !Array.isArray(raw.legs)) throw new Error('Not a Tensorosaurus file');
  const s = newState(); // without a version (written by hand): today's
  for (const k of [...Object.keys(s), 'v']) if (k in raw) s[k] = raw[k];
  const aimed = s.v || s.version < 2;
  if (!Array.isArray(s.texts)) s.texts = [];
  if (!Array.isArray(s.boxes)) s.boxes = [];
  if (!Array.isArray(s.lines)) s.lines = [];
  upgradeDoc(s);
  s.version = DOC_VERSION;
  const fill = (o, defs) => { // a label missing (or not an object) gets the default one
    for (const k in defs) {
      if (isPlain(defs[k])) o[k] = fill(isPlain(o[k]) ? o[k] : {}, defs[k]);
      else if (o[k] === undefined) o[k] = deepClone(defs[k]);
    }
    return o;
  };
  const hex = (c, def) => (c === 'none' ? c : colorToHex(c) || def);
  const seen = new Set();
  for (const [k, p] of DOC_KINDS) for (const o of s[k]) {
    if (o.id == null) continue;
    if (!new RegExp(`^${p}\\d+$`).test(o.id)) throw new Error(`${JSON.stringify(o.id)} is not an id of ${k}`);
    if (seen.has(o.id)) throw new Error(`Two objects have the id ${o.id}`);
    seen.add(o.id);
    s.nextId = Math.max(s.nextId, +o.id.slice(1) + 1);
  }
  for (const [k, p] of DOC_KINDS) for (const o of s[k]) if (o.id == null) o.id = p + s.nextId++;
  const byId = new Map(s.tensors.map(t => [t.id, t]));
  for (const l of s.legs) {
    if (!byId.has(l.a) || (l.b != null && !byId.has(l.b))) throw new Error(`Leg ${l.id} is attached to a tensor that is not there`);
  }
  for (const [k] of DOC_KINDS) for (const o of s[k]) {
    const defs = docDefaults(k, o);
    fill(o, defs);
    if (k === 'tensors') for (const q of ['w', 'h']) if (!(o[q] > 0)) o[q] = defs[q]; // every tensor has a size
    if (k === 'legs' && aimed) legFromAims(o, byId); // tensors are complete by now
    const known = [...Object.keys(defs), ...DOC_OWN[k]];
    for (const q in o) if (!known.includes(q)) delete o[q];
    if (o.label && k !== 'lines') for (const q in o.label) if (!(q in defs.label) && q !== 'at') delete o.label[q];
    for (const c of ['fill', 'stroke', 'color']) if (c in defs) o[c] = hex(o[c], defs[c]);
    if (isPlain(o.label)) o.label.color = hex(o.label.color, BLACK);
  }
  for (const x of s.texts) if (!TEXT_ALIGNS.includes(x.align)) x.align = 'center';
  state = s;
  sel.clear();
  placeLoadedLegs();
}
/* legs whose file did not say where they end: open ones from the middle along `end` (default: up), links straight, as Connect
   places them. An end a file has beside the edge goes on it */
function placeLoadedLegs() {
  const spot = v => (Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) ? v : null), fresh = [];
  for (const l of state.legs) {
    l.atA = spot(l.atA); l.atB = l.b ? spot(l.atB) : null;
    const t = tensorById(l.a);
    if (l.b) {
      if (!l.atA && !l.atB && !l.tan) fresh.push(l);
      if (!l.atA || !l.atB) placeLink(l);
    } else {
      const d = l.end ? norm(l.end) : [0, -1];
      if (!l.atA) putEnd(l, 'a', leaveFrom(t, [t.x, t.y], d));
      if (!l.end) l.end = newLegEnd(t, d, spotPoint(t, l.atA));
    }
    for (const side of ['a', 'b']) if (l[side]) {
      const q = tensorById(l[side]), p = spotPoint(q, side === 'a' ? l.atA : l.atB);
      if (Math.abs(outlineDepth(q, p)) > 0.5) putEnd(l, side, nearestOutlinePoint(q, p));
    }
  }
  fresh.forEach(l => straightLink(l));
}
