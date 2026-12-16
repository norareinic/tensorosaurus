'use strict';
/* ---------- Document format: what a drawing holds, loading it and bringing older files up to date ----------
   tensor: {id:'t…', x, y, shape, w, h, rot, fh, fv, fill, stroke, sw, label:{text,size,color|null}}
   leg:    {id:'l…', a, b|null, aoA:[x,y], aoB:[x,y], end:[dx,dy]|null, bend, tan:[[ux,uy],[ux,uy]]|null, color, sw, dash,
            label:{text, t, off, size, color}}
           tan (links only): a curve that leaves A along tan[0] and B along tan[1] (unit vectors, turned and mirrored
           with their tensor), as made by Connect from the directions of the two open legs; bend is then unused
           a === b      -> a loop (a trace): always with tan; bend > 0 is how far its handles reach (0: automatic)
           hk: [kA, kB]|null  handle lengths set by hand (Handles mode): the leg is then a cubic leaving its tensor
           along tan[0] for kA pt and arriving at B (or its free end, open legs too) along tan[1] for kB pt
           b === null  -> open leg, free end at A + aoA + end
           Legs are drawn from the tensor's edge. aoA/aoB say where:
             [0,0]            aim from the centre at the other end (follows the tensors around)
             inside the shape aim from that point, parallel to the centre line (lanes for side-by-side legs)
             on the edge      pinned there (dragged by hand); kept on the edge if the shape shrinks
   text:   {id:'x…', x, y, text, size, color, align, rot}   free text; '\n' in text starts a new line; align 'left' |
           'center' | 'right': the lines start, are centred or end at x (the block centred on y)
   line:   {id:'w…', kind:'line'|'arrow'|'cut'|'round'|'square'|'curly', p0:[x,y], p1:[x,y], bend, color, sw, dash, label}
           a free line (Misc), not attached to any tensor: a plain line, an arrow (head at p1), an QR / SVD cut
           (scissors at p0; label '' | 'QR' | 'SVD', written beside its middle), or a bracket (bend: its depth)
   box:    {id:'b…', shape:'round'|'hand', pts:[[x,y]…], r, color, sw, dash}   contract box: a closed outline,
           filled with a pale version of color and edged in color; drawn below everything                                                      */

const DOC_VERSION = 8;
/* bring older drawings up to date:
   before 2: 13 / 14 px tensor labels and text become 22 px, 12 px leg labels 28 px;  before 3: the CSS 'gold' becomes our yellow #ffc400;
   before 4: leg labels still at the old 22 px default become 28 px, and move from 16 to 24 pt off the leg;
   before 5: the old near-black defaults (#222222 for edges, legs and text, #111111 for dots) become true black,
   so the palette shows them as black and not as a custom colour;  before 6: legs get tan (null: straight or bent);
   before 7: legs get hk (null: handles not set by hand);  before 8: colours could be CSS names (loadDoc now turns
   every colour, in any file, into '#rrggbb') */
const OLD_BLACKS = ['#222', '#222222', '#111', '#111111'];
const toBlack = c => (typeof c === 'string' && OLD_BLACKS.includes(c.toLowerCase()) ? BLACK : c);
function upgradeDoc(d, from) {
  if (from < 6) d.legs.forEach(l => { if (!('tan' in l)) l.tan = null; });
  if (from < 7) d.legs.forEach(l => { if (!('hk' in l)) l.hk = null; });
  if (from < 2) {
    d.tensors.forEach(t => { if (t.label && t.label.size === 13) t.label.size = 22; }); // the default then
    d.legs.forEach(l => { if (l.label && l.label.size === 12) { l.label.size = LEG_FONT_SIZE; if (l.label.off === 10) l.label.off = LEG_LABEL_OFF; } });
    (d.texts || []).forEach(x => { if (x.size === 14) x.size = 22; });
  }
  if (from < 3) {
    const g = c => (typeof c === 'string' && c.toLowerCase() === 'gold' ? GOLD : c);
    d.tensors.forEach(t => { t.fill = g(t.fill); t.stroke = g(t.stroke); if (t.label) t.label.color = g(t.label.color); });
    d.legs.forEach(l => { l.color = g(l.color); if (l.label) l.label.color = g(l.label.color); });
    (d.texts || []).forEach(x => { x.color = g(x.color); });
  }
  if (from < 4) {
    d.legs.forEach(l => {
      if (!l.label) return;
      if (l.label.size === 22) l.label.size = LEG_FONT_SIZE; // the old default
      if (Math.abs(l.label.off) === 16) l.label.off = Math.sign(l.label.off) * LEG_LABEL_OFF;
    });
  }
  if (from < 5) {
    d.tensors.forEach(t => { t.fill = toBlack(t.fill); t.stroke = toBlack(t.stroke); if (t.label) t.label.color = toBlack(t.label.color); });
    d.legs.forEach(l => { l.color = toBlack(l.color); if (l.label) l.label.color = toBlack(l.label.color); });
    (d.texts || []).forEach(x => { x.color = toBlack(x.color); });
    (d.boxes || []).forEach(b => { b.stroke = toBlack(b.stroke); });
  }
}
function newState() {
  return { v: DOC_VERSION, tensors: [], legs: [], texts: [], boxes: [], lines: [], nextId: 1 };
}
/* A file may leave out any field that has a default (a short hand-written one, say: {"id":"t1","x":0,"y":0} is a
   circle tensor; an open leg without `end` points up), and the ids of objects nothing refers to. Ids that are there
   must be a kind's letter and a number (t12, l3, …) and differ, and legs must be attached to tensors that are there;
   nextId goes past the highest id. Every colour becomes '#rrggbb' (or stays 'none'); one that is not a colour gets the
   default, so nothing from a file goes into the drawing's markup unchecked */
function loadDoc(json) {
  const raw = typeof json === 'string' ? JSON.parse(json) : deepClone(json);
  if (!raw || !Array.isArray(raw.tensors) || !Array.isArray(raw.legs)) throw new Error('Not a Tensorosaurus file');
  const from = raw.v >= 2 ? raw.v : 1, s = Object.assign(newState(), raw);
  if (!Array.isArray(s.texts)) s.texts = [];
  if (!Array.isArray(s.boxes)) s.boxes = [];
  if (!Array.isArray(s.lines)) s.lines = [];
  if (from < DOC_VERSION) upgradeDoc(s, from);
  s.v = DOC_VERSION;
  const d = defaultSettings(), fill = (o, defs) => { for (const k in defs) if (o[k] === undefined) o[k] = defs[k]; };
  const hex = (c, def) => (c === 'none' ? c : colorToHex(c) || def);
  const kinds = [['tensors', 't'], ['legs', 'l'], ['texts', 'x'], ['boxes', 'b'], ['lines', 'w']], seen = new Set();
  for (const [k, p] of kinds) for (const o of s[k]) {
    if (o.id == null) continue;
    if (!new RegExp(`^${p}\\d+$`).test(o.id)) throw new Error(`${JSON.stringify(o.id)} is not an id of ${k}`);
    if (seen.has(o.id)) throw new Error(`Two objects have the id ${o.id}`);
    seen.add(o.id);
    s.nextId = Math.max(s.nextId, +o.id.slice(1) + 1);
  }
  for (const [k, p] of kinds) for (const o of s[k]) if (o.id == null) o.id = p + s.nextId++;
  const byId = new Map(s.tensors.map(t => [t.id, t]));
  for (const t of s.tensors) {
    const dot = t.shape === 'dot', def = getShapeDef(t.shape || 'circle'), color = dot ? BLACK : d.newFill, edge = dot ? 'none' : d.edge;
    fill(t, { x: 0, y: 0, shape: 'circle', w: def.w, h: def.h, rot: 0, fh: false, fv: false, fill: color, stroke: edge, sw: d.edgeW });
    t.label = Object.assign({ text: '', size: FONT_SIZE }, t.label);
    t.fill = hex(t.fill, color); t.stroke = hex(t.stroke, edge); t.label.color = hex(t.label.color, BLACK);
  }
  for (const l of s.legs) {
    if (!byId.has(l.a) || (l.b != null && !byId.has(l.b))) throw new Error(`Leg ${l.id} is attached to a tensor that is not there`);
    fill(l, { b: null, aoA: [0, 0], aoB: [0, 0], bend: 0, tan: null, hk: null, sw: d.edgeW, dash: false });
    if (!('end' in l)) l.end = l.b ? null : [0, -legLength(byId.get(l.a), [0, -1])];
    l.label = Object.assign(newLegLabel(!l.b), l.label);
    l.color = hex(l.color, d.edge); l.label.color = hex(l.label.color, BLACK);
  }
  for (const x of s.texts) {
    fill(x, { x: 0, y: 0, text: '', size: TEXT_SIZE });
    x.color = hex(x.color, BLACK);
    if (!TEXT_ALIGNS.includes(x.align)) x.align = 'center';
  }
  for (const w of s.lines) {
    const cut = w.kind === 'cut';
    fill(w, { kind: 'line', p0: [0, 0], p1: [LINE_LEN, 0], bend: 0, sw: cut ? CUT_SW : d.edgeW, dash: false, label: '', lt: 0.5, loff: null });
    w.color = hex(w.color, cut || isBracket(w) ? BLACK : d.edge);
  }
  for (const b of s.boxes) { fill(b, { shape: 'round', pts: [], r: 18, sw: BOX_SW }); b.color = hex(b.color, SLATEBLUE); b.stroke = hex(b.stroke, BLACK); }
  state = s;
  sel.clear();
}
