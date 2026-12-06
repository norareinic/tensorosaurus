'use strict';
/* ---------- Document model, operations and undo history ----------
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
   text:   {id:'x…', x, y, text, size, color}
   line:   {id:'w…', kind:'line'|'arrow'|'cut', p0:[x,y], p1:[x,y], bend, color, sw, dash, label}   a free line (Misc),
           not attached to any tensor: a plain line, an arrow (head at p1), or an QR / SVD cut (scissors at p0;
           label '' | 'QR' | 'SVD', written beside its middle)
   box:    {id:'b…', shape:'round'|'hand', pts:[[x,y]…], r, color, sw, dash}   contract box: a closed outline,
           filled with a pale version of color and edged in color; drawn below everything                                                      */

const DOC_VERSION = 7;
const LEG_LABEL_OFF = 24; // how far a leg label sits from its leg, pt
const LEG_LABEL_MAX_OFF = 64; // a dragged leg label goes at most this far either side
/* bring older drawings up to date:
   before 2: 13 / 14 px tensor labels and text become 22 px, 12 px leg labels 28 px;  before 3: the CSS 'gold' becomes our yellow #ffc400;
   before 4: leg labels still at the old 22 px default become 28 px, and move from 16 to 24 pt off the leg;
   before 5: the old near-black defaults (#222222 for edges, legs and text, #111111 for dots) become true black,
   so the palette shows them as black and not as a custom colour;  before 6: legs get tan (null: straight or bent);
   before 7: legs get hk (null: handles not set by hand) */
const OLD_BLACKS = ['#222', '#222222', '#111', '#111111'];
const toBlack = c => (typeof c === 'string' && OLD_BLACKS.includes(c.toLowerCase()) ? 'black' : c);
function upgradeDoc(d, from) {
  if (from < 6) d.legs.forEach(l => { if (!('tan' in l)) l.tan = null; });
  if (from < 7) d.legs.forEach(l => { if (!('hk' in l)) l.hk = null; });
  if (from < 2) {
    d.tensors.forEach(t => { if (t.label && t.label.size === 13) t.label.size = FONT_SIZE; });
    d.legs.forEach(l => { if (l.label && l.label.size === 12) { l.label.size = LEG_FONT_SIZE; if (l.label.off === 10) l.label.off = LEG_LABEL_OFF; } });
    (d.texts || []).forEach(x => { if (x.size === 14) x.size = FONT_SIZE; });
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
      if (l.label.size === FONT_SIZE) l.label.size = LEG_FONT_SIZE;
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
let state = newState();
const sel = new Set();

const defaultSettings = () => ({
  snap: true, white: false, selOnly: true,
  newFill: 'mediumslateblue',
  edge: 'black', edgeW: 4,
  projName: ''
});
const settings = defaultSettings();
/* settings remembered between visits (styling defaults are not, so new defaults take effect) */
const SAVED_SETTINGS = ['snap', 'white', 'selOnly', 'newFill', 'projName'];
const SETTINGS_VERSION = 2; // 2: snap became on by default
const LEG_OUT = 36; // every new open leg is 1½ grid steps long, from the tensor edge to its free end

const uid = p => p + (state.nextId++);
const T = id => state.tensors.find(t => t.id === id);
const L = id => state.legs.find(l => l.id === id);
const X = id => state.texts.find(x => x.id === id);
const B = id => state.boxes.find(b => b.id === id);
const W = id => state.lines.find(w => w.id === id);
const kindOf = id => (id[0] === 't' ? 'tensor' : id[0] === 'l' ? 'leg' : id[0] === 'b' ? 'box' : id[0] === 'w' ? 'line' : 'text');
const isAnchor = t => t && t.shape === 'point';
const isDot = t => t && t.shape === 'dot';
const isLoop = l => !!l && !!l.b && l.a === l.b;

const selTensors = () => state.tensors.filter(t => sel.has(t.id));
const selOrder = () => [...sel].map(T).filter(Boolean); // selected tensors, in the order they were picked
const selLegs = () => state.legs.filter(l => sel.has(l.id));
const selTexts = () => state.texts.filter(x => sel.has(x.id));
const selBoxes = () => state.boxes.filter(b => sel.has(b.id));
const selLines = () => state.lines.filter(w => sel.has(w.id));

function cleanSel() {
  for (const id of [...sel]) {
    const k = kindOf(id);
    if ((k === 'tensor' && !T(id)) || (k === 'leg' && !L(id)) || (k === 'text' && !X(id)) || (k === 'box' && !B(id)) || (k === 'line' && !W(id))) sel.delete(id);
  }
}

/* ---------- history ---------- */
const history = { past: [], future: [], current: null };
function snapshot() { return JSON.stringify(state); }
function initHistory() { history.past = []; history.future = []; history.current = snapshot(); }
function commit() {
  const s = snapshot();
  if (s === history.current) return;
  history.past.push(history.current);
  if (history.past.length > 300) history.past.shift();
  history.current = s;
  history.future = [];
  autosave();
  updateUndoButtons();
}
function undo() {
  if (!history.past.length) return;
  history.future.push(history.current);
  history.current = history.past.pop();
  state = JSON.parse(history.current);
  cleanSel(); autosave(); refreshAll();
}
function redo() {
  if (!history.future.length) return;
  history.past.push(history.current);
  history.current = history.future.pop();
  state = JSON.parse(history.current);
  cleanSel(); autosave(); refreshAll();
}
function updateUndoButtons() {
  const u = document.getElementById('btnUndo'), r = document.getElementById('btnRedo');
  if (u) u.disabled = !history.past.length;
  if (r) r.disabled = !history.future.length;
}
function autosave() {
  try { localStorage.setItem('tensorosaurus.doc', history.current || snapshot()); } catch (e) { /* ignore */ }
}
function loadDoc(json) {
  const s = typeof json === 'string' ? JSON.parse(json) : deepClone(json);
  if (!s || !Array.isArray(s.tensors) || !Array.isArray(s.legs)) throw new Error('Not a Tensorosaurus file');
  const from = s.v >= 2 ? s.v : 1;
  state = Object.assign(newState(), s);
  if (!Array.isArray(state.boxes)) state.boxes = [];
  if (!Array.isArray(state.lines)) state.lines = [];
  if (from < DOC_VERSION) upgradeDoc(state, from);
  state.v = DOC_VERSION;
  sel.clear();
}

/* ---------- creation ---------- */
function addTensor(props = {}) {
  const shape = props.shape || 'circle';
  const def = getShapeDef(shape);
  const t = {
    id: uid('t'), x: 0, y: 0, shape, w: def.w, h: def.h, rot: 0, fh: false, fv: false,
    fill: settings.newFill, stroke: settings.edge, sw: settings.edgeW,
    label: { text: '', size: FONT_SIZE, color: 'black' } // text is black unless given a colour (never automatic)
  };
  if (shape === 'dot') { t.fill = 'black'; t.stroke = 'none'; }
  Object.assign(t, props);
  if (props.label) t.label = Object.assign({ text: '', size: FONT_SIZE, color: 'black' }, props.label);
  state.tensors.push(t);
  return t;
}
function newLegLabel(open) {
  return { text: '', t: open ? 0.78 : 0.5, off: LEG_LABEL_OFF, size: LEG_FONT_SIZE, color: 'black' };
}
function linksBetween(a, b) {
  return state.legs.filter(l => l.b && ((l.a === a && l.b === b) || (l.a === b && l.b === a)));
}
function addLink(a, b, props = {}) {
  if (!a || !b || (a === b && !props.tan)) return null; // a loop only with its directions
  const n = linksBetween(a, b).length;
  const bends = [0, 16, -16, 32, -32, 48, -48];
  const l = {
    id: uid('l'), a, b, aoA: [0, 0], aoB: [0, 0], end: null, bend: bends[n] || 0, tan: null, hk: null,
    color: settings.edge, sw: settings.edgeW, dash: false, label: newLegLabel(false)
  };
  Object.assign(l, props);
  if (props.label) l.label = Object.assign(newLegLabel(false), props.label);
  state.legs.push(l);
  return l;
}
const DIRS = {
  n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0],
  nw: [-Math.SQRT1_2, -Math.SQRT1_2], ne: [Math.SQRT1_2, -Math.SQRT1_2],
  sw: [-Math.SQRT1_2, Math.SQRT1_2], se: [Math.SQRT1_2, Math.SQRT1_2]
};
/* from the centre to the free end: where the leg leaves the real outline (rounded corners too), then LEG_OUT more */
function legLength(t, d) {
  const s = isAnchor(t) ? 0 : outlineExit(t, [t.x, t.y], d);
  return (s == null ? shapeExtent(t, d) : s) + LEG_OUT;
}
function addOpenLeg(tid, dir, props = {}) {
  const t = T(tid);
  if (!t) return null;
  const d = norm(typeof dir === 'string' ? DIRS[dir] : dir);
  const len = props.len || legLength(t, d);
  const l = {
    id: uid('l'), a: tid, b: null, aoA: [0, 0], aoB: [0, 0], end: [d[0] * len, d[1] * len], bend: 0, tan: null, hk: null,
    color: settings.edge, sw: settings.edgeW, dash: false, label: newLegLabel(true)
  };
  delete props.len;
  Object.assign(l, props);
  state.legs.push(l);
  return l;
}
function addText(props = {}) {
  const x = Object.assign({ id: uid('x'), x: 0, y: 0, text: 'text', size: TEXT_SIZE, color: 'black' }, props);
  state.texts.push(x);
  return x;
}

/* ---------- contract boxes ---------- */
const BOX_PAD = 14;   // room between a fitted box and the tensors in it, pt
const BOX_SW = 3;     // edge width
const BOX_EDGE = '#000000';
const BOX_DASH = [9, 6]; // for BOX_SW; scales with the edge width
function addBox(props = {}) {
  const b = Object.assign({ id: uid('b'), shape: 'round', pts: [], r: 18, color: SEL_COLOR, stroke: BOX_EDGE, sw: BOX_SW }, props);
  state.boxes.push(b);
  return b;
}
/* a rounded rectangle box of size w x h around c */
function addRectBox(c, w = 216, h = 120) {
  const [x, y] = c;
  return addBox({ shape: 'round', r: 18, pts: [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]] });
}
/* smooth closed curve through the points (for hand-drawn and fitted boxes); the handles are scaled by the
   lengths of the pieces, so unevenly spaced points do not make loops or kinks */
function smoothClosedCmds(pts) {
  const n = pts.length;
  if (n < 3) return roundedPolyCmds(pts, 0);
  const cmds = [['M', pts[0][0], pts[0][1]]];
  const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const d01 = len(p0, p1), d12 = len(p1, p2), d23 = len(p2, p3);
    const k1 = d12 / (3 * (d01 + d12)), k2 = d12 / (3 * (d12 + d23));
    cmds.push(['C', p1[0] + (p2[0] - p0[0]) * k1, p1[1] + (p2[1] - p0[1]) * k1, p2[0] - (p3[0] - p1[0]) * k2, p2[1] - (p3[1] - p1[1]) * k2, p2[0], p2[1]]);
  }
  cmds.push(['Z']);
  return cmds;
}
function boxCmds(b) { return b.shape === 'round' ? roundedPolyCmds(b.pts, b.r) : smoothClosedCmds(b.pts); }
function pointInPoly(p, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], c = pts[j];
    if ((a[1] > p[1]) !== (c[1] > p[1]) && p[0] < (c[0] - a[0]) * (p[1] - a[1]) / (c[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
/* a tensor is in a box when its centre is */
const tensorsInBox = b => state.tensors.filter(t => pointInPoly([t.x, t.y], b.pts));
/* ids of the loops a box takes in: their tip is inside it */
const loopsInBox = b => new Set(state.legs.filter(l => isLoop(l) && pointInPoly(geomAt(legGeom(l), 0.5).p, b.pts)).map(l => l.id));
/* contract boxes that belong to a network (tensor ids): something inside, and everything inside is in it */
function networkBoxes(net) {
  const set = new Set(net);
  return state.boxes.filter(b => { const ins = tensorsInBox(b); return ins.length && ins.every(t => set.has(t.id)); });
}

/* ---------- fitted boxes ----------
   1. the tensors, BOX_PAD around each, and bands along the legs between them that are as wide as the
      tensors (so every contracting leg is inside and the box does not narrow along it); groups with no
      leg between them are joined by such a band too, so it is one box;
   2. bays narrower than BOX_CLOSE are filled (a closing: grow by BOX_CLOSE, then shrink by it);
   3. tensors left out keep BOX_CARVE of room.
   Traced on a fine grid (marching squares). */
const BOX_STEP = 2;    // tracing grid, pt
const BOX_CLOSE = 72;  // bays narrower than about twice this are filled in
const BOX_CARVE = 8;   // room kept around tensors that are left out
const sminK = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
function segDist(p, a, b) {
  const d = [b[0] - a[0], b[1] - a[1]], L2 = d[0] * d[0] + d[1] * d[1];
  const s = L2 ? clamp(((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / L2, 0, 1) : 0;
  return Math.hypot(p[0] - a[0] - d[0] * s, p[1] - a[1] - d[1] * s);
}
function lineDist(p, line) {
  let d = Infinity;
  for (let i = 1; i < line.length; i++) d = Math.min(d, segDist(p, line[i - 1], line[i]));
  return d;
}
/* signed distance to a polygon: negative inside */
function polyDist(p, poly) {
  let d = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) d = Math.min(d, segDist(p, poly[j], poly[i]));
  return pointInPoly(p, poly) ? -d : d;
}
const polyArea = pts => pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const bbOf = pts => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
/* half the smaller side of a tensor, edge line included (0 for anchor points) */
const tensorHalf = t => isAnchor(t) ? 0 : Math.min(t.w, t.h) / 2 + (t.sw || 0) / 2;
/* a tensor's outline in the world, edge line included */
function outlinePoly(t, extra = 0) {
  const g = (t.sw || 0) / 2 + extra, poly = [];
  for (let i = 0; i < 48; i++) { const a = i / 48 * 2 * Math.PI, d = [Math.cos(a), Math.sin(a)], e = edgePoint(t, d); poly.push([e[0] + d[0] * g, e[1] + d[1] * g]); }
  return poly;
}
/* shapes whose union is the box before bays are filled; each part: bounding box, how far it reaches past it, distance.
   lines: more bands, BOX_PAD either side; loops: ids of the loops to take in (the others are left out) */
function fitParts(ts, oldPts = null, lines = [], loops = new Set()) {
  const parts = [], ids = new Set(ts.map(t => t.id));
  const band = (line, r) => parts.push({ bb: bbOf(line), off: r, f: p => lineDist(p, line) - r });
  for (const t of ts) {
    if (isAnchor(t)) { band([[t.x, t.y], [t.x, t.y]], BOX_PAD); continue; }
    const poly = outlinePoly(t);
    parts.push({ bb: bbOf(poly), off: BOX_PAD, solid: true, f: p => polyDist(p, poly) - BOX_PAD });
  }
  const width = (A, B) => Math.min(tensorHalf(A), tensorHalf(B)) + BOX_PAD;
  // groups joined by legs (and everything already in the old box is one group)
  const group = new Map(ts.map(t => [t.id, t.id]));
  const root = id => { while (group.get(id) !== id) id = group.get(id); return id; };
  const join = (a, b) => group.set(root(a), root(b));
  if (oldPts) ts.filter(t => pointInPoly([t.x, t.y], oldPts)).forEach((t, i, a) => i && join(a[0].id, t.id));
  for (const l of state.legs) {
    if (!l.b || !ids.has(l.a) || !ids.has(l.b) || (isLoop(l) && !loops.has(l.id))) continue;
    const A = T(l.a), B = T(l.b), g = legGeom(l);
    if (!g) continue;
    const line = [[A.x, A.y]];
    const n = g.c || g.k ? 16 : 1;
    for (let i = 0; i <= n; i++) line.push(geomAt(g, i / n).p);
    line.push([B.x, B.y]);
    band(line, width(A, B));
    join(l.a, l.b);
  }
  // join the groups that no leg joins: shortest bands first (Kruskal)
  const nodes = ts.map(t => ({ id: t.id, p: [t.x, t.y], t }));
  if (oldPts && !ts.some(t => pointInPoly([t.x, t.y], oldPts))) {
    group.set('box', 'box');
    for (const q of oldPts) nodes.push({ id: 'box', p: q, t: null });
  }
  const pairs = [];
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    if (nodes[i].id === nodes[j].id) continue;
    pairs.push([Math.hypot(nodes[i].p[0] - nodes[j].p[0], nodes[i].p[1] - nodes[j].p[1]), nodes[i], nodes[j]]);
  }
  pairs.sort((a, b) => a[0] - b[0]);
  for (const [, a, b] of pairs) {
    if (root(a.id) === root(b.id)) continue;
    join(a.id, b.id);
    const ta = a.t || b.t, tb = b.t || a.t;
    band([a.p, b.p], width(ta, tb));
  }
  if (oldPts) parts.push({ bb: bbOf(oldPts), off: 0, solid: true, f: p => polyDist(p, oldPts) });
  lines.forEach(line => band(line, BOX_PAD));
  return parts;
}
/* distance to the union of the parts (exact outside it) */
function unionDist(parts, p) {
  let v = Infinity;
  for (const e of parts) {
    const dx = Math.max(e.bb[0] - p[0], 0, p[0] - e.bb[2]), dy = Math.max(e.bb[1] - p[1], 0, p[1] - e.bb[3]), out = Math.hypot(dx, dy);
    const lb = out > 0 ? out - e.off : (e.solid ? -Infinity : -e.off);
    if (lb >= v) continue; // cannot be nearer
    v = Math.min(v, e.f(p));
  }
  return v;
}
/* closed lines where the grid values v (nx × ny, step h from x0, y0) cross 0 (marching squares) */
function traceGrid(v, nx, ny, x0, y0, h) {
  const at = (i, j) => v[j * nx + i], pt = new Map(), nb = new Map();
  const cross = (key, i0, j0, i1, j1) => {
    if (!pt.has(key)) { const a = at(i0, j0), s = a / (a - at(i1, j1)); pt.set(key, [x0 + (i0 + (i1 - i0) * s) * h, y0 + (j0 + (j1 - j0) * s) * h]); }
    return key;
  };
  const link = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) { if (!nb.has(p)) nb.set(p, []); nb.get(p).push(q); } };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = [at(i, j) < 0, at(i + 1, j) < 0, at(i + 1, j + 1) < 0, at(i, j + 1) < 0];
    if (c[0] === c[1] && c[1] === c[2] && c[2] === c[3]) continue;
    // edges: 0 top, 1 right, 2 bottom, 3 left
    const E = [() => cross(`h${i},${j}`, i, j, i + 1, j), () => cross(`v${i + 1},${j}`, i + 1, j, i + 1, j + 1),
      () => cross(`h${i},${j + 1}`, i, j + 1, i + 1, j + 1), () => cross(`v${i},${j}`, i, j, i, j + 1)];
    const on = [c[0] !== c[1], c[1] !== c[2], c[3] !== c[2], c[0] !== c[3]].map((x, k) => x ? k : -1).filter(k => k >= 0);
    if (on.length === 2) link(E[on[0]](), E[on[1]]());
    else if (on.length === 4) { // saddle: the centre decides which corners join
      const mid = (at(i, j) + at(i + 1, j) + at(i + 1, j + 1) + at(i, j + 1)) / 4 < 0;
      if (mid === c[0]) { link(E[0](), E[1]()); link(E[2](), E[3]()); } else { link(E[0](), E[3]()); link(E[1](), E[2]()); }
    }
  }
  const seen = new Set(), loops = [];
  for (const k0 of nb.keys()) {
    if (seen.has(k0)) continue;
    const loop = [];
    let prev = null, k = k0;
    while (k && !seen.has(k)) {
      seen.add(k); loop.push(pt.get(k));
      const n = nb.get(k), next = n[0] !== prev ? n[0] : n[1];
      prev = k; k = next;
    }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}
/* the box outline around the tensors (and an old box), as a closed line for smoothClosedCmds.
   keepOut: more polygons to keep BOX_CARVE away from; lines: more bands in the box; loops: loop ids to take in */
function fitOutline(ts, oldPts = null, keepOut = [], lines = [], loops = new Set()) {
  const parts = fitParts(ts, oldPts, lines, loops), ids = new Set(ts.map(t => t.id));
  const out = state.tensors.filter(t => !ids.has(t.id) && !(oldPts && pointInPoly([t.x, t.y], oldPts)))
    .map(t => ({ poly: isAnchor(t) ? null : outlinePoly(t), p: [t.x, t.y] }))
    .concat(keepOut.map(poly => ({ poly, p: poly[0] })));
  // fill bays, but never so much that a tensor left out ends up inside
  for (const R of [BOX_CLOSE, BOX_CLOSE / 2, 0]) {
    const pts = traceOutline(parts, out, R);
    if (!pts || R === 0 || !out.some(o => pointInPoly(o.p, pts))) return pts;
  }
}
function traceOutline(parts, out, R) {
  const all = parts.map(e => [e.bb[0] - e.off, e.bb[1] - e.off, e.bb[2] + e.off, e.bb[3] + e.off]);
  const span = (Math.max(...all.map(b => b[2])) - Math.min(...all.map(b => b[0])) + 2 * R) * (Math.max(...all.map(b => b[3])) - Math.min(...all.map(b => b[1])) + 2 * R);
  const h = Math.max(BOX_STEP, Math.sqrt(span / 40000)), m = R + 4 * h; // at most about 40 000 grid points
  const x0 = Math.min(...all.map(b => b[0])) - m, y0 = Math.min(...all.map(b => b[1])) - m;
  const nx = Math.ceil((Math.max(...all.map(b => b[2])) + m - x0) / h) + 1, ny = Math.ceil((Math.max(...all.map(b => b[3])) + m - y0) / h) + 1;
  const P = (i, j) => [x0 + i * h, y0 + j * h], fix = x => x || 1e-9;
  // grown by R
  const grown = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) grown[j * nx + i] = fix(unionDist(parts, P(i, j)) - R);
  const rim = traceGrid(grown, nx, ny, x0, y0, h).flat();
  if (!rim.length) return null;
  // shrunk back by R: R minus the distance to the rim of the grown shape
  const cell = R + 4 * h, buckets = new Map(), key = (a, b) => a + ',' + b;
  for (const q of rim) { const k = key(Math.floor(q[0] / cell), Math.floor(q[1] / cell)); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(q); }
  const shut = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const g = grown[j * nx + i];
    if (g > 0) { shut[j * nx + i] = g + R; continue; }
    const p = P(i, j), bi = Math.floor(p[0] / cell), bj = Math.floor(p[1] / cell);
    let d = Infinity;
    for (let a = bi - 1; a <= bi + 1; a++) for (let b = bj - 1; b <= bj + 1; b++) {
      for (const q of buckets.get(key(a, b)) || []) d = Math.min(d, (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2);
    }
    shut[j * nx + i] = fix(R - Math.min(Math.sqrt(d), R + 4 * h));
  }
  // room around the tensors left out
  const lx = x0 + nx * h, ly = y0 + ny * h;
  for (const { poly, p: c } of out) {
    const bb = poly ? bbOf(poly) : [c[0], c[1], c[0], c[1]], reach = BOX_CARVE + 12;
    if (bb[2] + reach < x0 || bb[0] - reach > lx || bb[3] + reach < y0 || bb[1] - reach > ly) continue;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const p = P(i, j);
      if (p[0] < bb[0] - reach || p[0] > bb[2] + reach || p[1] < bb[1] - reach || p[1] > bb[3] + reach) continue;
      const d = poly ? polyDist(p, poly) : Math.hypot(p[0] - c[0], p[1] - c[1]);
      const k = j * nx + i;
      shut[k] = fix(-sminK(-shut[k], -(BOX_CARVE - d), 8)); // smooth max: keep out of the room
    }
  }
  const loops = traceGrid(shut, nx, ny, x0, y0, h);
  if (!loops.length) return null;
  const loop = loops.reduce((a, b) => Math.abs(polyArea(b)) > Math.abs(polyArea(a)) ? b : a); // the outside line, no holes
  // evenly spaced points (a curve through them stays smooth), the grid's little steps smoothed away
  return smoothLoop(loop, 4, 3).map(p => [r2(p[0]), r2(p[1])]);
}
/* loopIds: loops to take in with their tensors (a box leaves the others out) */
function fitBox(tids, loopIds = []) {
  const ts = tids.map(T).filter(Boolean);
  const pts = ts.length ? fitOutline(ts, null, [], [], new Set(loopIds)) : null;
  return pts ? addBox({ shape: 'fit', pts }) : null;
}
/* stretch a box so that it also takes in these tensors and loops (with their tensor) */
function addToBox(bid, tids, loopIds = []) {
  const b = B(bid), lps = loopIds.map(L).filter(isLoop);
  const ts = [...new Set(tids.map(T).concat(lps.map(l => T(l.a))).filter(Boolean))];
  if (!b || !ts.length) return;
  const inside = tensorsInBox(b), loops = loopsInBox(b);
  lps.forEach(l => loops.add(l.id));
  const pts = fitOutline(inside.concat(ts.filter(t => !inside.includes(t))), b.shape === 'round' ? roundedPolyPts(b) : b.pts, [], [], loops);
  if (pts) { b.pts = pts; b.shape = 'fit'; }
}
/* shrink a box so that these tensors (and loops) in it are left out: fitted again around the ones that stay. A tensor left
   between them would sit in a hole: the box opens on the side nearest to it and goes round it instead */
function removeFromBox(bid, tids, loopIds = []) {
  const b = B(bid), drop = new Set(tids);
  if (!b) return;
  const stay = tensorsInBox(b).filter(t => !drop.has(t.id));
  if (!stay.length) return;
  const loops = loopsInBox(b);
  loopIds.forEach(id => loops.delete(id)); // loops left out: the box fits round their tensor only
  let pts = fitOutline(stay, null, [], [], loops);
  const keepOut = [], lines = [];
  for (let pass = 0; pass < 3 && pts; pass++) {
    const holed = tids.map(T).filter(t => t && pointInPoly([t.x, t.y], pts));
    if (!holed.length) break;
    for (const t of holed) { const c = channelOut(t, pts); keepOut.push(c.poly); lines.push(c.round); }
    pts = fitOutline(stay, null, keepOut, lines, loops);
  }
  if (pts) { b.pts = pts; b.shape = 'fit'; }
}
/* poly: a strip as wide as tensor t from its centre out of outline pts, the shortest way (16 directions, up first);
   round: a half circle round t on the other side, for a band of box as wide as the others round it */
function channelOut(t, pts) {
  let best = null;
  for (let i = 0; i < 16; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 8, d = [Math.cos(a), Math.sin(a)];
    let s = 0;
    while (s < 4000 && pointInPoly([t.x + d[0] * s, t.y + d[1] * s], pts)) s += 2;
    if (!best || s < best.s - 1e-9) best = { s, d };
  }
  const { d } = best, n = [-d[1], d[0]], w = tensorHalf(t) || BOX_PAD, e = best.s + BOX_PAD;
  const poly = [[t.x + n[0] * w, t.y + n[1] * w], [t.x + d[0] * e + n[0] * w, t.y + d[1] * e + n[1] * w],
    [t.x + d[0] * e - n[0] * w, t.y + d[1] * e - n[1] * w], [t.x - n[0] * w, t.y - n[1] * w]];
  const r = w + BOX_CARVE + BOX_PAD, round = [];
  for (let i = 0; i <= 12; i++) { // from one side of t, round the back, to the other
    const a = Math.PI / 2 + i * Math.PI / 12, c = Math.cos(a), s = Math.sin(a);
    round.push([t.x + (d[0] * c + n[0] * s) * r, t.y + (d[1] * c + n[1] * s) * r]);
  }
  return { poly, round };
}
/* fit a box again around the tensors that are in it now */
function refitBox(bid) {
  const b = B(bid);
  if (!b) return;
  const ts = tensorsInBox(b), pts = ts.length ? fitOutline(ts, null, [], [], loopsInBox(b)) : null;
  if (pts) { b.pts = pts; b.shape = 'fit'; }
}
/* a rounded rectangle box as a polygon (corners cut by its radius), to stretch it */
function roundedPolyPts(b) {
  const n = b.pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const p = b.pts[i], a = b.pts[(i - 1 + n) % n], c = b.pts[(i + 1) % n];
    const da = norm([a[0] - p[0], a[1] - p[1]]), dc = norm([c[0] - p[0], c[1] - p[1]]);
    const r = Math.min(b.r || 0, Math.hypot(a[0] - p[0], a[1] - p[1]) / 2, Math.hypot(c[0] - p[0], c[1] - p[1]) / 2);
    for (let k = 0; k <= 6; k++) { // quadratic corner from one side to the other
      const s = k / 6, P = [p[0] + da[0] * r, p[1] + da[1] * r], Q = [p[0] + dc[0] * r, p[1] + dc[1] * r];
      out.push([(1 - s) ** 2 * P[0] + 2 * s * (1 - s) * p[0] + s * s * Q[0], (1 - s) ** 2 * P[1] + 2 * s * (1 - s) * p[1] + s * s * Q[1]]);
    }
  }
  return out;
}
/* a hand-drawn loop made smooth: even spacing, then a low-pass that keeps its size (Taubin) */
function smoothLoop(pts, spacing = 6, passes = 30) {
  const ring = pts.concat([pts[0]]), cum = [0];
  for (let i = 1; i < ring.length; i++) cum.push(cum[i - 1] + Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]));
  const per = cum[cum.length - 1];
  if (per < 1e-6) return pts.slice();
  const n = clamp(Math.round(per / spacing), 16, 600);
  let q = [], j = 0;
  for (let k = 0; k < n; k++) {
    const s = k / n * per;
    while (cum[j + 1] < s) j++;
    const f = (s - cum[j]) / ((cum[j + 1] - cum[j]) || 1);
    q.push([ring[j][0] + (ring[j + 1][0] - ring[j][0]) * f, ring[j][1] + (ring[j + 1][1] - ring[j][1]) * f]);
  }
  for (let k = 0; k < passes; k++) for (const w of [0.5, -0.53]) {
    q = q.map((p, i) => {
      const a = q[(i - 1 + n) % n], b = q[(i + 1) % n];
      return [p[0] + w * ((a[0] + b[0]) / 2 - p[0]), p[1] + w * ((a[1] + b[1]) / 2 - p[1])];
    });
  }
  return q;
}


/* ---------- free lines (Misc): line, arrow, QR / SVD cut ---------- */
const LINE_LEN = 96;  // a new free line is 4 grid steps long
const CUT_SW = 10;    // an QR / SVD cut: a wide line (white dashes inside it) with scissors at its start
const SCISSOR_GAP = 10; // from the start of a cut (for CUT_SW) to the scissors' tips
const CUT_LABELS = ['QR', 'SVD']; // what a cut can say (or nothing)
function addLine(props = {}) {
  const kind = props.kind || 'line', cut = kind === 'cut';
  const w = { id: uid('w'), kind, p0: [0, 0], p1: [LINE_LEN, 0], bend: 0, color: cut ? 'black' : settings.edge, sw: cut ? CUT_SW : settings.edgeW, dash: false, label: '', lt: 0.5, loff: null };
  Object.assign(w, props);
  state.lines.push(w);
  return w;
}
/* a new free line centred on c: lines and arrows across (pointing right), cuts at -45° (scissors at the top left;
   ends on snap points, so about as long as a line) */
function addLineAt(kind, c) {
  const h = LINE_LEN / 2, q = 3 * SNAP;
  return addLine(kind === 'cut' ? { kind, p0: [c[0] - q, c[1] - q], p1: [c[0] + q, c[1] + q] } : { kind, p0: [c[0] - h, c[1]], p1: [c[0] + h, c[1]] });
}
/* drawn geometry, like a leg's: from p0 to p1, through c when bent (the middle is `bend` off the straight line) */
function lineGeom(w) {
  if (!w.bend) return { p0: w.p0, p1: w.p1, c: null };
  const d = [w.p1[0] - w.p0[0], w.p1[1] - w.p0[1]], len = Math.hypot(d[0], d[1]) || 1, n = [-d[1] / len, d[0] / len];
  return { p0: w.p0, p1: w.p1, c: [(w.p0[0] + w.p1[0]) / 2 + n[0] * w.bend * 2, (w.p0[1] + w.p1[1]) / 2 + n[1] * w.bend * 2] };
}
/* bend that puts the middle of line w at point m (dragging its middle handle) */
function lineBendTo(w, m) {
  const d = [w.p1[0] - w.p0[0], w.p1[1] - w.p0[1]], len = Math.hypot(d[0], d[1]) || 1, n = [-d[1] / len, d[0] / len];
  const b = (m[0] - (w.p0[0] + w.p1[0]) / 2) * n[0] + (m[1] - (w.p0[1] + w.p1[1]) / 2) * n[1];
  return Math.abs(b) < 4 ? 0 : Math.round(b);
}
/* the part of geometry g from its start to where it is `back` (straight) from its end: an arrow's shaft */
function trimEnd(g, back) {
  const L0 = Math.hypot(g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]);
  if (back <= 0 || L0 < 1e-6) return g;
  let lo = 0, hi = 1; // the last point at least `back` from the end
  for (let i = 0; i < 30; i++) { const t = (lo + hi) / 2, p = geomAt(g, t).p; if (Math.hypot(g.p1[0] - p[0], g.p1[1] - p[1]) >= back) lo = t; else hi = t; }
  const t = lo, e = geomAt(g, t).p;
  if (!g.c) return { p0: g.p0, p1: e, c: null };
  return { p0: g.p0, p1: e, c: [g.p0[0] + (g.c[0] - g.p0[0]) * t, g.p0[1] + (g.c[1] - g.p0[1]) * t] }; // de Casteljau
}
/* turn free lines by deg about the middle of their ends (a curve keeps its bend) */
function turnLines(ids, deg) {
  for (const w of ids.map(W).filter(Boolean)) {
    const c = [(w.p0[0] + w.p1[0]) / 2, (w.p0[1] + w.p1[1]) / 2], turn = p => { const v = rotVec([p[0] - c[0], p[1] - c[1]], deg); return [r2(c[0] + v[0]), r2(c[1] + v[1])]; };
    w.p0 = turn(w.p0); w.p1 = turn(w.p1);
  }
}
/* reflect free lines about the middle of their ends: 'h' mirrors left <-> right, 'v' up <-> down (bends change side) */
function flipLines(ids, axis) {
  for (const w of ids.map(W).filter(Boolean)) {
    const c = [(w.p0[0] + w.p1[0]) / 2, (w.p0[1] + w.p1[1]) / 2], m = p => axis === 'h' ? [2 * c[0] - p[0], p[1]] : [p[0], 2 * c[1] - p[1]];
    w.p0 = m(w.p0); w.p1 = m(w.p1); w.bend = -w.bend;
  }
}

/* ---------- geometry of legs ---------- */
/* aim points of a leg (tensor centre + offset, or the free end), its bend control point, and the points each end
   leaves towards (ta from A, tb from B) */
function legAims(l) {
  const A = T(l.a);
  if (!A) return null;
  const q0 = [A.x + l.aoA[0], A.y + l.aoA[1]];
  let B = null, q1;
  if (l.b) {
    B = T(l.b);
    if (!B) return null;
    q1 = [B.x + l.aoB[0], B.y + l.aoB[1]];
  } else q1 = [q0[0] + l.end[0], q0[1] + l.end[1]];
  let c = null;
  if (l.bend) {
    const d = [q1[0] - q0[0], q1[1] - q0[1]], len = Math.hypot(d[0], d[1]) || 1;
    const n = [-d[1] / len, d[0] / len];
    c = [(q0[0] + q1[0]) / 2 + n[0] * l.bend * 2, (q0[1] + q1[1]) / 2 + n[1] * l.bend * 2];
  }
  const tan = l.tan && (B || l.hk) ? l.tan : null; // an open leg is curved only by hand (hk)
  if (tan) c = null;
  const ta = c || (tan ? [q0[0] + tan[0][0] * 100, q0[1] + tan[0][1] * 100] : q1);
  const tb = c || (tan ? [q1[0] + tan[1][0] * 100, q1[1] + tan[1][1] * 100] : q0);
  return { A, B, q0, q1, c, tan, ta, tb };
}
/* where a leg leaves tensor t: ao is its offset, toward the next point along the leg */
function attachPoint(t, ao, toward) {
  const aim = [t.x + ao[0], t.y + ao[1]];
  if (isAnchor(t)) return aim;
  if ((ao[0] || ao[1]) && outlineDepth(t, aim) <= 0.5) return edgePoint(t, norm(ao)); // pinned on the edge
  const v = [toward[0] - aim[0], toward[1] - aim[1]];
  if (Math.hypot(v[0], v[1]) < 1e-9) return aim;
  const d = norm(v), s = outlineExit(t, aim, d);
  return s === null ? aim : [aim[0] + d[0] * s, aim[1] + d[1] * s];
}
/* drawn geometry: from edge to edge (or to the free end), through c when bent */
function legGeom(l) {
  const r = legAims(l);
  if (!r) return null;
  const p0 = attachPoint(r.A, l.aoA, r.ta);
  const p1 = r.B ? attachPoint(r.B, l.aoB, r.tb) : r.q1;
  if (r.tan) { // a cubic whose handles stick out along the two directions, ~0.4 of the distance between the ends
    const [u, v] = r.tan;
    let k = 0.4 * Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    if (r.A === r.B) k = l.bend > 0 ? l.bend : Math.max(k, loopReach(r.A, p0, p1, u, v));
    const [kA, kB] = l.hk || [k, k];
    return { p0, p1, c: null, k: [[p0[0] + u[0] * kA, p0[1] + u[1] * kA], [p1[0] + v[0] * kB, p1[1] + v[1] * kB]] };
  }
  return { p0, p1, c: r.c };
}
/* Handles mode: the two control points of a leg as it is drawn now (a straight or bent leg as the same curve) */
function legHandlePoints(g) {
  if (g.k) return g.k;
  const c = g.c || [(g.p0[0] + g.p1[0]) / 2, (g.p0[1] + g.p1[1]) / 2];
  return [[g.p0[0] + 2 / 3 * (c[0] - g.p0[0]), g.p0[1] + 2 / 3 * (c[1] - g.p0[1])], [g.p1[0] + 2 / 3 * (c[0] - g.p1[0]), g.p1[1] + 2 / 3 * (c[1] - g.p1[1])]];
}
/* give a leg hand-set handles that draw it exactly as it is now (tan + hk; bend no longer used) */
function toHandles(l) {
  const g = legGeom(l);
  if (!g || l.hk) return;
  const [k0, k1] = legHandlePoints(g), d0 = [k0[0] - g.p0[0], k0[1] - g.p0[1]], d1 = [k1[0] - g.p1[0], k1[1] - g.p1[1]];
  let n0 = Math.hypot(d0[0], d0[1]), n1 = Math.hypot(d1[0], d1[1]);
  const along = norm([g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]]);
  l.tan = [n0 > 1e-9 ? [d0[0] / n0, d0[1] / n0] : along, n1 > 1e-9 ? [d1[0] / n1, d1[1] / n1] : [-along[0], -along[1]]];
  l.hk = [n0, n1]; l.bend = 0;
}
/* pin a leg's ends on its tensors' edges where they are now (hand-set handles first, so its shape stays): then
   reshaping it (the middle handle) no longer slides them round the edge. Anchor points are fixed already */
function pinLegEnds(l) {
  toHandles(l);
  const g = legGeom(l);
  if (!g) return;
  for (const [id, key, p] of [[l.a, 'aoA', g.p0], [l.b, 'aoB', g.p1]]) {
    const t = id && T(id);
    if (!t || isAnchor(t)) continue;
    const v = [p[0] - t.x, p[1] - t.y];
    if (Math.hypot(v[0], v[1]) < 1e-6) continue;
    // an open leg's free end is kept relative to its aim point: it stays where it is
    if (key === 'aoA' && !l.b) l.end = [l.end[0] - (v[0] - l.aoA[0]), l.end[1] - (v[1] - l.aoA[1])];
    l[key] = v;
  }
}
/* drag a handle ('a': at the tensor end, 'b': at the other end) to point m: the leg leaves that end towards m, and
   the handle ends at m. An end that is not pinned leaves its tensor on the line from its aim point (the centre, or
   its lane) towards m, so aim at m from there first; then the end sits on that line and the handle reaches m */
function setLegHandle(l, side, m) {
  toHandles(l);
  const i = side === 'a' ? 0 : 1, r = legAims(l);
  if (!r) return;
  const q = i ? r.q1 : r.q0, d0 = [m[0] - q[0], m[1] - q[1]], n0 = Math.hypot(d0[0], d0[1]);
  if (n0 > 1e-9) l.tan[i] = [d0[0] / n0, d0[1] / n0];
  const g = legGeom(l), p = i ? g.p1 : g.p0, d = [m[0] - p[0], m[1] - p[1]], n = Math.hypot(d[0], d[1]);
  if (n < 1) return;
  l.tan[i] = [d[0] / n, d[1] / n]; l.hk[i] = n;
}
/* a loop reaches as far past the tensor's edge as an open leg does */
const loopDir = (u, v) => { const s = [u[0] + v[0], u[1] + v[1]], n = Math.hypot(s[0], s[1]); return n < 1e-6 ? null : { m: [s[0] / n, s[1] / n], n }; };
/* handle length for a loop from p0 (leaving along u) to p1 (along v) on tensor A: its tip, half-way along the
   curve, lands LEG_OUT past A's edge in the direction the loop points */
function loopReach(A, p0, p1, u, v) {
  const o = loopDir(u, v);
  if (!o) return LEG_OUT;
  const e = isAnchor(A) ? 0 : (outlineExit(A, [A.x, A.y], o.m) || 0);
  const mid = ((p0[0] + p1[0]) / 2 - A.x) * o.m[0] + ((p0[1] + p1[1]) / 2 - A.y) * o.m[1];
  return Math.max(LANE_GAP, (e + LEG_OUT - mid) / (0.75 * o.n / 2)); // the tip is mid + ¾ k (u + v) / 2
}
function geomAt(g, t) {
  if (g.k) return { p: cubicAt(g.p0, g.k[0], g.k[1], g.p1, t), d: norm(cubicTan(g.p0, g.k[0], g.k[1], g.p1, t)) };
  if (g.c) return { p: quadAt(g.p0, g.c, g.p1, t), d: norm(quadTan(g.p0, g.c, g.p1, t)) };
  return { p: [g.p0[0] + (g.p1[0] - g.p0[0]) * t, g.p0[1] + (g.p1[1] - g.p0[1]) * t], d: norm([g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]]) };
}
/* the "reading side" normal: points upward, or right for vertical lines */
function labelNormal(d) {
  let n = [-d[1], d[0]];
  if (n[1] > 1e-6 || (Math.abs(n[1]) <= 1e-6 && n[0] < 0)) n = [-n[0], -n[1]];
  return n;
}
/* a QR / SVD label: at `lt` along its cut (0 = the scissors end) and `loff` off it on the reading side
   (null: the default, just clear of the line) */
const cutLabelOff = w => w.loff == null ? w.sw / 2 + FONT_SIZE * 0.75 : w.loff;
function lineLabelPos(w, g = lineGeom(w)) {
  const { p, d } = geomAt(g, w.lt == null ? 0.5 : w.lt), n = labelNormal(d), off = cutLabelOff(w);
  return [p[0] + n[0] * off, p[1] + n[1] * off];
}
/* put leg l's label as near point p as it may go: along the leg (projectOnLeg's range), at most
   LEG_LABEL_MAX_OFF off it */
function setLegLabelAt(l, p) {
  const t = projectOnLeg(l, p), at = geomAt(legGeom(l), t), n = labelNormal(at.d);
  const off = (p[0] - at.p[0]) * n[0] + (p[1] - at.p[1]) * n[1];
  l.label.t = Math.round(t * 1000) / 1000;
  l.label.off = Math.round(clamp(off, -LEG_LABEL_MAX_OFF, LEG_LABEL_MAX_OFF));
}
function legLabelPos(l, g = legGeom(l)) {
  const { p, d } = geomAt(g, l.label.t);
  const n = labelNormal(d);
  return [p[0] + n[0] * l.label.off, p[1] + n[1] * l.label.off];
}
/* where along leg l point m is (its label's t): a link from end to end; a straight open leg also up to
   LEG_LABEL_MAX_OFF past its free end, as far as a label may go to the side */
function projectOnLeg(l, m) {
  const g = legGeom(l);
  return projectOnGeom(g, m, l.b ? 1 : 1 + LEG_LABEL_MAX_OFF / Math.max(1, Math.hypot(g.p1[0] - g.p0[0], g.p1[1] - g.p0[1])));
}
/* the nearest point to m on a leg's or free line's geometry, as its parameter t (straight: up to tmax) */
function projectOnGeom(g, m, tmax = 1) {
  if (!g.c && !g.k) {
    const d = [g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]];
    const t = ((m[0] - g.p0[0]) * d[0] + (m[1] - g.p0[1]) * d[1]) / ((d[0] ** 2 + d[1] ** 2) || 1);
    return clamp(t, 0, tmax);
  }
  let best = 0.5, bd = Infinity;
  for (let i = 0; i <= 100; i++) {
    const p = geomAt(g, i / 100).p;
    const dd = (p[0] - m[0]) ** 2 + (p[1] - m[1]) ** 2;
    if (dd < bd) { bd = dd; best = i / 100; }
  }
  return best;
}

/* ---------- networks ---------- */
function components() {
  const parent = new Map(state.tensors.map(t => [t.id, t.id]));
  const find = x => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  for (const l of state.legs) if (l.b && parent.has(l.a) && parent.has(l.b)) parent.set(find(l.a), find(l.b));
  const comp = new Map();
  for (const t of state.tensors) comp.set(t.id, find(t.id));
  return comp;
}
function networkOf(ids) {
  const comp = components();
  const roots = new Set([...ids].map(id => comp.get(id)));
  return state.tensors.filter(t => roots.has(comp.get(t.id))).map(t => t.id);
}

/* ---------- operations ---------- */
/* delete: links from a deleted tensor to one that stays (and not deleted themselves) stay, as open legs of the
   other tensor, ending where they met the deleted one; its open legs and loops go with it */
function deleteIds(ids) {
  const set = new Set(ids), gone = new Set(state.tensors.filter(t => set.has(t.id)).map(t => t.id));
  for (const l of state.legs) {
    if (set.has(l.id) || !l.b || l.a === l.b || gone.has(l.a) === gone.has(l.b)) continue;
    detachLegEnd(l.id, gone.has(l.a) ? 'a' : 'b');
  }
  state.tensors = state.tensors.filter(t => !set.has(t.id));
  const alive = new Set(state.tensors.map(t => t.id));
  state.legs = state.legs.filter(l => !set.has(l.id) && alive.has(l.a) && (!l.b || alive.has(l.b)));
  state.texts = state.texts.filter(x => !set.has(x.id));
  state.boxes = state.boxes.filter(b => !set.has(b.id));
  state.lines = state.lines.filter(w => !set.has(w.id));
  cleanSel();
}

/* copy a fragment (tensors + legs touching only them + texts) */
function fragmentOf(ids) {
  const set = new Set(ids);
  const tensors = state.tensors.filter(t => set.has(t.id));
  const tset = new Set(tensors.map(t => t.id));
  const legs = state.legs.filter(l => tset.has(l.a) && (!l.b || tset.has(l.b)));
  const texts = state.texts.filter(x => set.has(x.id));
  const boxes = state.boxes.filter(b => set.has(b.id));
  const lines = state.lines.filter(w => set.has(w.id));
  return deepClone({ tensors, legs, texts, boxes, lines });
}
function pasteFragment(frag, dx, dy) {
  const map = new Map();
  const newIds = [];
  for (const t of frag.tensors) {
    const n = deepClone(t); n.id = uid('t'); n.x += dx; n.y += dy;
    map.set(t.id, n.id); state.tensors.push(n); newIds.push(n.id);
  }
  for (const l of frag.legs) {
    const n = deepClone(l); n.id = uid('l'); n.a = map.get(l.a); n.b = l.b ? map.get(l.b) : null;
    state.legs.push(n);
  }
  for (const x of frag.texts) {
    const n = deepClone(x); n.id = uid('x'); n.x += dx; n.y += dy; state.texts.push(n); newIds.push(n.id);
  }
  for (const b of frag.boxes || []) {
    const n = deepClone(b); n.id = uid('b'); n.pts = n.pts.map(p => [p[0] + dx, p[1] + dy]); state.boxes.push(n); newIds.push(n.id);
  }
  for (const w of frag.lines || []) {
    const n = deepClone(w); n.id = uid('w'); n.p0 = [n.p0[0] + dx, n.p0[1] + dy]; n.p1 = [n.p1[0] + dx, n.p1[1] + dy];
    state.lines.push(n); newIds.push(n.id);
  }
  return newIds;
}

function addLegsDir(tids, dirKey) {
  const made = [];
  for (const id of tids) {
    const t = T(id);
    if (!t || isAnchor(t)) continue;
    made.push(addOpenLeg(id, dirKey));
    spreadLegs(t, dirKey);
  }
  return made;
}
/* several open legs leaving in the same direction get spread across the face */
function spreadLegs(t, dirKey) {
  const d = DIRS[dirKey];
  const legs = state.legs.filter(l => !l.b && l.a === t.id && Math.abs(norm(l.end)[0] - d[0]) < 0.05 && Math.abs(norm(l.end)[1] - d[1]) < 0.05);
  if (legs.length < 2) return;
  const perp = [-d[1], d[0]];
  const ext = Math.abs(perp[0]) * t.w / 2 + Math.abs(perp[1]) * t.h / 2;
  const span = Math.min(ext * 1.2, 20 * (legs.length - 1));
  legs.forEach((l, i) => {
    const s = legs.length === 1 ? 0 : -span / 2 + span * i / (legs.length - 1);
    // keep the free ends at the same "distance" from the face
    const base = shapeExtent(t, d) + LEG_OUT;
    l.aoA = [perp[0] * s, perp[1] * s];
    l.end = [d[0] * base, d[1] * base];
  });
}

/* ---------- levelling: straight legs in tidy, non-overlapping lanes ---------- */
const LANE_GAP = 12; // distance between side-by-side legs, pt
/* new offsets for lines now at `want`, at least LANE_GAP from the `occupied` ones and each other:
   evenly around the middle when nothing else is there, else snug against what is there */
function pickLanes(want, occupied) {
  const idx = want.map((_, i) => i);
  const out = [];
  if (!occupied.length) {
    idx.sort((i, j) => want[i] - want[j]).forEach((i, r) => { out[i] = (r - (want.length - 1) / 2) * LANE_GAP; });
    return out;
  }
  const taken = occupied.slice();
  idx.sort((i, j) => Math.abs(want[i]) - Math.abs(want[j]));
  for (const i of idx) {
    // the free lane closest to the legs already there, on the side this leg is on now
    const side = want[i] < -1e-6 ? -1 : 1;
    let k = 0;
    while (taken.some(o => Math.abs(o - side * k * LANE_GAP / 2) < LANE_GAP - 1e-6)) k++;
    out[i] = side * k * LANE_GAP / 2; taken.push(out[i]);
  }
  return out;
}
const angleOf = v => Math.atan2(v[1], v[0]) * 180 / Math.PI;
/* where a link can leave tensor t at a right angle to its edge: a round tensor anywhere from its centre ('round');
   a straight side straight out of it ('side'); a corner (the rounded meeting of two sides, a triangle's tip) in any
   direction between its two sides' outward normals ('corner', from a point just inside it) */
function emitters(t) {
  if (isAnchor(t)) return [];
  const sides = tensorSides(t);
  if (!sides.length) return [{ kind: 'round', c: [t.x, t.y] }];
  const out = sides.map(sd => ({ kind: 'side', sd }));
  sides.forEach((s1, i) => {
    const s2 = sides[(i + 1) % sides.length], den = s1.u[0] * s2.u[1] - s1.u[1] * s2.u[0];
    if (Math.abs(den) < 1e-9) return;
    const w = [s2.p[0] - s1.q[0], s2.p[1] - s1.q[1]], k = (w[0] * s2.u[1] - w[1] * s2.u[0]) / den;
    const V = [s1.q[0] + s1.u[0] * k, s1.q[1] + s1.u[1] * k]; // where the two sides' lines meet
    const bis = norm([-(s1.n[0] + s2.n[0]), -(s1.n[1] + s2.n[1])]), r = Math.hypot(w[0], w[1]) + 3;
    const c = [V[0] + bis[0] * r, V[1] + bis[1] * r];
    if (outlineDepth(t, c) >= 1) out.push({ kind: 'corner', c, n1: s1.n, n2: s2.n });
  });
  return out;
}
/* is direction d strictly inside a corner's range (between its two normals, not along either: that is a side's) */
function inCorner(e, d) {
  const ang = (v, w) => Math.acos(clamp(v[0] * w[0] + v[1] * w[1], -1, 1));
  const a1 = ang(d, e.n1), a2 = ang(d, e.n2), span = ang(e.n1, e.n2), tol = Math.PI / 180;
  return a1 > tol && a2 > tol && a1 + a2 <= span + 1e-6;
}
/* the line a link takes leaving emitter ea of tensor ta and eb of tb at a right angle to both, or null:
   { qa, qb, u } with qa / qb the aim points (inside the tensors) and u the sideways direction for lanes;
   place(off) gives the aim points of a lane off to the side */
function emitterLine(ta, ea, tb, eb, mid) {
  const dot = (v, w) => v[0] * w[0] + v[1] * w[1], sub = (v, w) => [v[0] - w[0], v[1] - w[1]];
  const flip = r => r && { u: r.u, place: off => { const [x, y] = r.place(off); return [y, x]; } };
  const pointOf = e => e.kind === 'round' || e.kind === 'corner' ? e.c : null;
  if (ea.kind === 'side' && eb.kind !== 'side') return flip(emitterLine(tb, eb, ta, ea, mid));
  if (ea.kind === 'side' && eb.kind === 'side') {
    const sa = ea.sd, sb = eb.sd;
    if (Math.abs(dot(sa.n, sb.n) + 1) > 1e-3 || dot(sub(sb.p, sa.p), sa.n) < 1) return null; // not facing
    const u = sa.u, b0 = dot(sub(sb.p, sa.p), u), b1 = dot(sub(sb.q, sa.p), u);
    const lo = Math.max(0, Math.min(b0, b1)), hi = Math.min(sa.len, Math.max(b0, b1));
    if (lo > hi) return null; // they do not overlap
    let s = clamp(dot(sub(mid, sa.p), u), lo, hi);
    if (settings.snap) { const t = snapSideS(ta, sa, s); if (t >= lo - 1e-6 && t <= hi + 1e-6) s = t; }
    return { u, place: off => {
      const sA = clamp(s + off, 0, sa.len), P = [sa.p[0] + u[0] * sA, sa.p[1] + u[1] * sA];
      return [sideAim(ta, sa, sA), sideAim(tb, sb, clamp(dot(sub(P, sb.p), sb.u), 0, sb.len))];
    } };
  }
  const c = pointOf(ea);
  if (eb.kind === 'side') { // a point (round centre or corner) straight in front of a side
    const sd = eb.sd;
    if (ea.kind === 'corner' && !inCorner(ea, [-sd.n[0], -sd.n[1]])) return null;
    if (dot(sub(c, sd.p), sd.n) < 1) return null; // not in front of it
    const s0 = dot(sub(c, sd.p), sd.u);
    if (s0 < 0 || s0 > sd.len) return null; // beyond its ends
    const u = sd.u;
    return { u, place: off => [[c[0] + u[0] * off - ta.x, c[1] + u[1] * off - ta.y], sideAim(tb, sd, clamp(s0 + off, 0, sd.len))] };
  }
  const c2 = pointOf(eb), d = norm(sub(c2, c)); // two points: the line between them
  if (ea.kind === 'round' && eb.kind === 'round') return null; // two round tensors: the centre line, as always
  if (ea.kind === 'corner' && !inCorner(ea, d)) return null;
  if (eb.kind === 'corner' && !inCorner(eb, [-d[0], -d[1]])) return null;
  const u = [-d[1], d[0]];
  return { u, place: off => [[c[0] + u[0] * off - ta.x, c[1] + u[1] * off - ta.y], [c2[0] + u[0] * off - tb.x, c2[1] + u[1] * off - tb.y]] };
}
/* links between a and b leaving both at a right angle to their edge, where a straight side or a corner is
   involved (emitters): of the lines that do, the one nearest the link now (sides before corners when equal).
   Side by side LANE_GAP apart, around the links not being moved. false: no such line (two round tensors, nothing
   facing), so the centres are used as before */
function levelLinksSquare(a, b, ls, moving, from) {
  const ref = ls[0], g0 = legGeom(ref);
  if (!g0) return false;
  const mid = geomAt(g0, 0.5).p, dot = (v, w) => v[0] * w[0] + v[1] * w[1];
  let best = null;
  for (const ea of emitters(a)) for (const eb of emitters(b)) {
    const r = emitterLine(a, ea, b, eb, mid);
    if (!r) continue;
    const [ao, bo] = r.place(0), qa = [a.x + ao[0], a.y + ao[1]], qb = [b.x + bo[0], b.y + bo[1]];
    const dl = norm([qb[0] - qa[0], qb[1] - qa[1]]);
    const score = Math.abs((mid[0] - qa[0]) * -dl[1] + (mid[1] - qa[1]) * dl[0]) + (ea.kind === 'corner') + (eb.kind === 'corner');
    if (!best || score < best.score - 1e-9) best = { ...r, score, base: qa };
  }
  if (!best) return false;
  const off = l => { const g = legGeom(l), p = (from && from.get(l.id)) || (g && geomAt(g, 0.5).p); return p ? dot([p[0] - best.base[0], p[1] - best.base[1]], best.u) : 0; };
  const fixed = linksBetween(a.id, b.id).filter(l => !moving.has(l.id) && !isLoop(l)).map(off);
  const lanes = pickLanes(ls.map(off), fixed);
  ls.forEach((l, i) => {
    const [ao, bo] = best.place(lanes[i]);
    l.aoA = (l.a === a.id ? ao : bo).slice(); l.aoB = (l.a === a.id ? bo : ao).slice();
    l.bend = 0; l.tan = null; l.hk = null;
  });
  return true;
}
/* links: straight, side by side between the same two tensors, around the links that are not being moved.
   from (optional): id → a point the link should lean towards (Contract: where it left the tensor it came from);
   otherwise its middle */
function levelLinks(ids, from) {
  const set = new Set(ids), groups = new Map();
  for (const l of state.legs) {
    if (!l.b || !set.has(l.id) || isLoop(l)) continue; // a loop keeps its shape
    const k = [l.a, l.b].sort().join(' ');
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(l);
  }
  for (const [k, ls] of groups) {
    const [a, b] = k.split(' ').map(T);
    if (levelLinksSquare(a, b, ls, set, from)) continue;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-6) { ls.forEach(l => { l.bend = 0; l.tan = null; l.hk = null; }); continue; }
    const u = [(b.x - a.x) / len, (b.y - a.y) / len], n = [-u[1], u[0]], mid = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    const off = l => { const p = (from && from.get(l.id)) || geomAt(legGeom(l), 0.5).p; return (p[0] - mid[0]) * n[0] + (p[1] - mid[1]) * n[1]; };
    const fixed = linksBetween(a.id, b.id).filter(l => !set.has(l.id)).map(off);
    const lanes = pickLanes(ls.map(off), fixed);
    ls.forEach((l, i) => {
      const o = lanes[i], v = Math.abs(o) < 1e-9 ? [0, 0] : [n[0] * o, n[1] * o];
      l.aoA = v.slice(); l.aoB = v.slice(); l.bend = 0; l.tan = null; l.hk = null;
    });
  }
}
/* open legs: straight, standard length, pointing in one of 8 directions (turned with the tensor)
   that no link uses; legs that share a direction sit side by side */
/* lanes as close as possible to the wanted offsets, within ±lim, LANE_GAP from the occupied ones and each other */
function nearLanes(want, occupied, lim) {
  const taken = occupied.slice(), out = [];
  const idx = want.map((_, i) => i).sort((i, j) => Math.abs(want[i]) - Math.abs(want[j]));
  for (const i of idx) {
    let best = null;
    const kMax = Math.floor(lim / (LANE_GAP / 2) + 1e-9);
    for (let k = -kMax; k <= kMax; k++) {
      const c = k * LANE_GAP / 2;
      if (taken.some(o => Math.abs(o - c) < LANE_GAP - 1e-6)) continue;
      if (best === null || Math.abs(c - want[i]) < Math.abs(best - want[i]) - 1e-9) best = c;
    }
    if (best === null) best = pickLanes([want[i]], taken)[0]; // no room on the face: snug against the others
    out[i] = best; taken.push(best);
  }
  return out;
}
/* sideOf (optional): leg id -> point the leg should lean towards (where it came from) */
function levelOpenLegs(ids, sideOf = null) {
  const set = new Set(ids), byT = new Map();
  for (const l of state.legs) {
    if (l.b || !set.has(l.id)) continue;
    if (!byT.has(l.a)) byT.set(l.a, []);
    byT.get(l.a).push(l);
  }
  for (const [tid, ls] of byT) {
    const t = T(tid), rot = t.rot || 0;
    const slot = a => ((Math.round((a - rot) / 45) % 8) + 8) % 8;
    const linkSlots = new Set();
    for (const l of state.legs) {
      if (!l.b || (l.a !== tid && l.b !== tid)) continue;
      const r = legAims(l); if (!r) continue;
      for (const other of isLoop(l) ? [r.ta, r.tb] : [l.a === tid ? r.ta : r.tb]) linkSlots.add(slot(angleOf([other[0] - t.x, other[1] - t.y])));
    }
    const fixedOpen = state.legs.filter(l => !l.b && l.a === tid && !set.has(l.id));
    const groups = new Map();
    // every other leg's direction out of this tensor: a leg from the centre with none of them near keeps its angle
    const dirs = [];
    for (const q of state.legs) {
      if (q.a !== tid && q.b !== tid) continue;
      if (!q.b) { dirs.push({ id: q.id, a: angleOf(q.end) }); continue; }
      const r = legAims(q); if (!r) continue;
      for (const other of isLoop(q) ? [r.ta, r.tb] : [q.a === tid ? r.ta : r.tb]) dirs.push({ id: q.id, a: angleOf([other[0] - t.x, other[1] - t.y]) });
    }
    const alone = l => {
      const a = angleOf(l.end);
      return dirs.every(o => o.id === l.id || Math.abs((((o.a - a) % 360) + 540) % 360 - 180) >= 22.5);
    };
    const onSides = new Map(); // straight sides: side index -> legs leaving it about straight out
    const sides = tensorSides(t), COS_SIDE = Math.cos(22.5 * Math.PI / 180);
    for (const l of ls) {
      // on a straight side and within 22.5° of straight out of it: straight out, where it leaves now (Contract's
      // legs are placed by where they came from, below)
      if (sides.length && !(sideOf && sideOf.has(l.id))) {
        const g = legGeom(l), sd = g && nearestSide(t, g.p0), d = g && norm([g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]]);
        if (sd && sd.dist < 1 && d[0] * sd.n[0] + d[1] * sd.n[1] >= COS_SIDE) {
          const i = sides.findIndex(q => Math.hypot(q.p[0] - sd.p[0], q.p[1] - sd.p[1]) < 1e-6);
          if (!onSides.has(i)) onSides.set(i, []);
          onSides.get(i).push({ l, s: sd.s });
          continue;
        }
      }
      // one already pointing out from the centre, with no other leg close to its direction, keeps its angle: just
      // straight, standard length (not when Contract places it by where it came from)
      if (Math.hypot(l.aoA[0], l.aoA[1]) < 1e-6 && Math.hypot(l.end[0], l.end[1]) > 1e-6 && !(sideOf && sideOf.has(l.id)) && alone(l)) {
        const d = norm(l.end), s = isAnchor(t) ? 0 : (outlineExit(t, [t.x, t.y], d) || 0);
        l.bend = 0; l.tan = null; l.hk = null;
        l.end = [d[0] * (s + LEG_OUT), d[1] * (s + LEG_OUT)];
        continue;
      }
      const a = angleOf(l.end);
      let best = 0, bd = Infinity;
      for (let k = 0; k < 8; k++) {
        if (linkSlots.has(k) && linkSlots.size < 8) continue;
        const dd = Math.abs((((a - rot - 45 * k) % 360) + 540) % 360 - 180);
        if (dd < bd - 1e-9) { bd = dd; best = k; }
      }
      if (!groups.has(best)) groups.set(best, []);
      groups.get(best).push(l);
    }
    for (const [k, group] of groups) {
      const ang = (rot + 45 * k) * Math.PI / 180, d = [Math.cos(ang), Math.sin(ang)], n = [-d[1], d[0]];
      const off = l => { const p = legGeom(l).p1; return (p[0] - t.x) * n[0] + (p[1] - t.y) * n[1]; };
      const fixed = fixedOpen.filter(l => slot(angleOf(l.end)) === k).map(off);
      let lanes;
      if (sideOf && group.some(l => sideOf.has(l.id))) {
        // lean towards where each leg came from: up to half-way to the side of the face
        const e = isAnchor(t) ? 0 : Math.min(outlineExit(t, [t.x, t.y], n) || 0, outlineExit(t, [t.x, t.y], [-n[0], -n[1]]) || 0);
        const want = group.map(l => {
          const P = sideOf.get(l.id);
          return P ? clamp((P[0] - t.x) * n[0] + (P[1] - t.y) * n[1], -e / 2, e / 2) : 0;
        });
        lanes = nearLanes(want, fixed, Math.max(0, e - 6));
      } else lanes = pickLanes(group.map(off), fixed);
      group.forEach((l, i) => {
        const o = lanes[i], aim = Math.abs(o) < 1e-9 ? [0, 0] : [n[0] * o, n[1] * o];
        const s = isAnchor(t) ? 0 : (outlineExit(t, [t.x + aim[0], t.y + aim[1]], d) || 0);
        const len = s + LEG_OUT;
        l.aoA = aim; l.bend = 0; l.tan = null; l.hk = null;
        l.end = [d[0] * len, d[1] * len];
      });
    }
    for (const [i, group] of onSides) placeOnSide(t, sides[i], group, new Set(ls.map(l => l.id)));
  }
}
/* open legs straight out of one straight side of t, each near where it leaves now (on the grid when snapping),
   LANE_GAP from each other and from the legs not being moved that leave the same side */
function placeOnSide(t, sd, group, moving) {
  const taken = [];
  for (const q of state.legs) {
    if (moving.has(q.id) || (q.a !== t.id && q.b !== t.id)) continue;
    const g = legGeom(q); if (!g) continue;
    for (const p of q.a === t.id && q.b === t.id ? [g.p0, g.p1] : [q.a === t.id ? g.p0 : g.p1]) {
      const hit = sideAt(t, p, 1);
      if (hit && Math.hypot(hit.p[0] - sd.p[0], hit.p[1] - sd.p[1]) < 1e-6) taken.push(hit.s);
    }
  }
  const step = settings.snap ? SNAP : LANE_GAP / 2;
  group.map(x => ({ ...x, want: settings.snap ? snapSideS(t, sd, x.s) : x.s }))
    .sort((x, y) => x.want - y.want)
    .forEach(({ l, want }) => {
      let s = want;
      for (let k = 0; k <= 2 * Math.ceil(sd.len / step) + 2; k++) {
        const c = want + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * step; // want, +1, −1, +2, −2 … steps
        if (c < -1e-6 || c > sd.len + 1e-6) continue;
        if (taken.every(o => Math.abs(o - c) >= LANE_GAP - 1e-6)) { s = c; break; }
      }
      taken.push(s);
      const ao = sideAim(t, sd, s), q0 = [t.x + ao[0], t.y + ao[1]];
      const len = (outlineExit(t, q0, sd.n) || 0) + LEG_OUT;
      l.aoA = ao; l.bend = 0; l.tan = null; l.hk = null;
      l.end = [sd.n[0] * len, sd.n[1] * len];
    });
}
function levelLegs(ids) { levelLinks(ids); levelOpenLegs(ids); }
/* straighten bent legs; links move into a free lane next to the straight ones already there */
function straightenLegs(ids) {
  const bent = ids.map(L).filter(l => l && !isLoop(l) && (l.bend || l.tan));
  levelLinks(bent.filter(l => l.b).map(l => l.id));
  bent.filter(l => !l.b).forEach(l => { l.bend = 0; l.tan = null; l.hk = null; });
}

/* a new tensor on a link, in its middle or (at: a point, e.g. double-clicked) at the nearest point of the link, kept
   far enough from both ends that it does not sit on their tensors */
function splitLink(lid, shape = 'circle', at = null) {
  const l = L(lid);
  if (!l || !l.b) return null;
  const g = legGeom(l);
  const m = geomAt(g, at ? linkSpot(l, g, at, shape) : 0.5).p;
  const A = T(l.a);
  const props = { x: m[0], y: m[1], shape };
  if (shape === 'circle' || shape === 'square') props.fill = A && !isDot(A) && !isAnchor(A) ? A.fill : settings.newFill;
  const t = addTensor(props);
  insertOnLink(l, t, shape === 'point'); // an anchor point only bends the link: it keeps its label
  return t;
}

function linkSpot(l, g, at, shape) {
  const def = getShapeDef(shape), clear = Math.max(def.w, def.h) / 2 + GRID / 2;
  const ok = t => { const q = geomAt(g, t).p; return Math.min(Math.hypot(q[0] - g.p0[0], q[1] - g.p0[1]), Math.hypot(q[0] - g.p1[0], q[1] - g.p1[1])) >= clear; };
  let t = projectOnLeg(l, at);
  if (!ok(0.5)) return 0.5; // too short: the middle
  while (!ok(t)) t += t < 0.5 ? 0.01 : -0.01;
  return t;
}

/* move an existing tensor to the middle of a link (not one of its own) and put it in between: A → t → B */
function putOnLink(tid, lid) {
  const t = T(tid), l = L(lid);
  if (!t || !l || !l.b || l.a === tid || l.b === tid) return null;
  const m = geomAt(legGeom(l), 0.5).p;
  t.x = m[0]; t.y = m[1];
  insertOnLink(l, t, false);
  return t;
}

/* replace link l by two links through tensor t, with l's style; a kept label goes to the half it was on
   (a tensor put on a link makes two new indices, so they start without labels) */
function insertOnLink(l, t, keepLabel) {
  const style = { color: l.color, sw: l.sw, dash: l.dash };
  const l1 = addLink(l.a, t.id, Object.assign({ aoA: l.aoA.slice(), aoB: [0, 0], bend: 0 }, style));
  const l2 = addLink(t.id, l.b, Object.assign({ aoA: [0, 0], aoB: l.aoB.slice(), bend: 0 }, style));
  if (keepLabel && l.label.text) {
    const lab = deepClone(l.label);
    if (lab.t < 0.5) { lab.t = lab.t * 2; l1.label = lab; } else { lab.t = (lab.t - 0.5) * 2; l2.label = lab; }
  }
  state.legs = state.legs.filter(x => x.id !== l.id);
}

/* put a new tensor on an open leg: it goes along the leg, one link length (48 pt edge to edge) past the tensor,
   linked to it; an open leg carries on from it in the same direction, with the old leg's style and label */
function splitOpenLeg(lid, shape = 'circle', at = null) {
  const l = L(lid);
  if (!l || l.b) return null;
  const A = T(l.a), g = legGeom(l);
  if (!A || !g) return null;
  const d = norm([g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]]);
  const def = getShapeDef(shape), rA = Math.hypot(g.p0[0] - A.x, g.p0[1] - A.y), rT = Math.min(def.w, def.h) / 2;
  // at a double-clicked point: that far along the leg, but at least a short link (GRID) away from its tensor
  const s = at ? Math.max((at[0] - A.x) * d[0] + (at[1] - A.y) * d[1], rA + GRID + rT) : rA + 2 * GRID + rT;
  let x = A.x + d[0] * s, y = A.y + d[1] * s;
  if (settings.snap) { x = snapV(x); y = snapV(y); }
  const props = { x, y, shape };
  if (shape === 'circle' || shape === 'square') props.fill = !isDot(A) && !isAnchor(A) ? A.fill : settings.newFill;
  const t = addTensor(props);
  const style = { color: l.color, sw: l.sw, dash: l.dash };
  addLink(A.id, t.id, Object.assign({ aoA: l.aoA.slice(), aoB: [0, 0], bend: 0 }, style));
  const o = addOpenLeg(t.id, d, style);
  o.label = deepClone(l.label);
  state.legs = state.legs.filter(x => x.id !== lid);
  return t;
}

function contractTogether(l1id, l2id) {
  const l1 = L(l1id), l2 = L(l2id);
  if (!l1 || !l2 || l1 === l2 || l1.b || l2.b) return null;
  // the new link starts exactly where the two legs left their tensors, and leaves each one the way its leg did
  // (a curve, tan); legs that already point at each other give a straight link
  const g1 = legGeom(l1), g2 = legGeom(l2);
  const edge = (l, g) => { const A = T(l.a); if (isAnchor(A)) return l.aoA.slice(); return [g.p0[0] - A.x, g.p0[1] - A.y]; };
  const dA = geomAt(g1, 0).d, dB = geomAt(g2, 0).d, u = norm([g2.p0[0] - g1.p0[0], g2.p0[1] - g1.p0[1]]);
  const loop = l1.a === l2.a;
  const facing = !loop && dA[0] * u[0] + dA[1] * u[1] > 0.97 && -(dB[0] * u[0] + dB[1] * u[1]) > 0.97; // both within ~14° of the line
  const n = addLink(l1.a, l2.a, { aoA: edge(l1, g1), aoB: edge(l2, g2), bend: 0, tan: loop ? loopTan(l1, l2, dA, dB) : facing ? null : [dA, dB],
    color: l1.color, sw: l1.sw, dash: l1.dash });
  // a new index: the new link starts without the legs' labels
  state.legs = state.legs.filter(x => x.id !== l1id && x.id !== l2id);
  return n;
}
function contractViaLeg(lid, tid) {
  const l = L(lid);
  if (!l || l.b || l.a === tid || !T(tid)) return null;
  const n = straightLink(addLink(l.a, tid, { aoA: l.aoA.slice(), color: l.color, sw: l.sw, dash: l.dash }));
  if (l.label.text) n.label = Object.assign(deepClone(l.label), { t: 0.5 });
  state.legs = state.legs.filter(x => x.id !== lid);
  return n;
}
/* contraction legs from tensor to tensor, in the given order (the order they were selected) */
function connectChain(tids) {
  const ts = tids.map(T).filter(Boolean);
  const made = [];
  for (let i = 0; i + 1 < ts.length; i++) made.push(straightLink(addLink(ts[i].id, ts[i + 1].id), true));
  return made;
}
/* directions for a loop joining open legs l1 and l2 (leaving along dA and dB) on one tensor: legs more than 90°
   apart lean towards the side the loop goes round, so it clears the tensor; legs pointing apart (no side between
   them) go round the side with fewer other legs on it; legs less than 90° apart lean away from each other, so the
   loop is a round ear and not a thin hairpin */
function loopTan(l1, l2, dA, dB) {
  const dot = dA[0] * dB[0] + dA[1] * dB[1], w = Math.max(0, -dot);
  if (dot > 0) {
    const p0 = legGeom(l1).p0, p1 = legGeom(l2).p0, s = [p1[0] - p0[0], p1[1] - p0[1]];
    const e = Math.hypot(s[0], s[1]) < 1e-6 ? [-dA[1], dA[0]] : norm(s); // legs on top of each other: either way
    return [norm([dA[0] - e[0] * dot, dA[1] - e[1] * dot]), norm([dB[0] + e[0] * dot, dB[1] + e[1] * dot])];
  }
  if (!w) return [dA.slice(), dB.slice()];
  let m = loopDir(dA, dB);
  m = m && m.n > 0.5 ? m.m : null;
  if (!m) {
    const tid = l1.a, side = norm([-(dA[1] - dB[1]), dA[0] - dB[0]]);
    let score = 0; // legs on the side + minus legs on the side −
    for (const o of state.legs) {
      if (o === l1 || o === l2 || (o.a !== tid && o.b !== tid)) continue;
      const g = legGeom(o); if (!g) continue;
      const ds = [];
      if (o.a === tid) ds.push(geomAt(g, 0).d);
      if (o.b === tid) { const d = geomAt(g, 1).d; ds.push([-d[0], -d[1]]); }
      for (const d of ds) { const x = d[0] * side[0] + d[1] * side[1]; score += x > 0.3 ? 1 : x < -0.3 ? -1 : 0; }
    }
    m = score > 0 ? [-side[0], -side[1]] : side;
  }
  return [norm([dA[0] + m[0] * w, dA[1] + m[1] * w]), norm([dB[0] + m[0] * w, dB[1] + m[1] * w])];
}
/* a new contraction leg is straight; next to links already between the same tensors it takes a free lane.
   square (Connect): placed as Level does, straight out of a side it meets where it can */
function straightLink(l, square = false) {
  if (!l) return l;
  l.bend = 0; l.tan = null; l.hk = null;
  if (square || linksBetween(l.a, l.b).length > 1) levelLinks([l.id]);
  return avoidClash(l);
}
/* a straight link that would run through another tensor or along another link is bent round them:
   the smallest bend, either side, that is clear, preferring fewer crossings with other legs.
   Open legs are only crossed, never avoided (a link may lie on one, as drawn by hand) */
const CLASH_GAP = LANE_GAP / 2; // a link closer than this to another tensor's outline or another leg touches it
const legPoly = (l, n = 32) => { const g = legGeom(l); return g ? Array.from({ length: n + 1 }, (_, i) => geomAt(g, i / n).p) : []; };
/* is point p of a line heading from p0 to p1 within CLASH_GAP of polyline o, going the same way (within ~20°)? */
function runsAlong(p, p1, p0, o) {
  const d = norm([p1[0] - p0[0], p1[1] - p0[1]]);
  for (let j = 1; j < o.length; j++) {
    if (segDist(p, o[j - 1], o[j]) >= CLASH_GAP) continue;
    const e = norm([o[j][0] - o[j - 1][0], o[j][1] - o[j - 1][1]]);
    if (Math.abs(d[0] * e[1] - d[1] * e[0]) < 0.35) return true;
  }
  return false;
}
function linkClash(l, others) {
  const pts = legPoly(l), A = T(l.a), B = T(l.b);
  let hits = 0, along = 0, cross = 0;
  for (const t of state.tensors) {
    if (t === A || t === B) continue;
    if (pts.some(p => outlineDepth(t, p) > -CLASH_GAP)) hits++;
  }
  // points near its own tensors are shared with the other legs there: only the stretch in between counts
  const mid = pts.filter(p => outlineDepth(A, p) < -LANE_GAP && outlineDepth(B, p) < -LANE_GAP);
  for (const { o, link } of others) {
    if (link && mid.filter((p, i) => runsAlong(p, mid[Math.min(i + 1, mid.length - 1)], mid[Math.max(i - 1, 0)], o)).length >= 3) along++;
    for (let i = 1; i < mid.length; i++) {
      if (o.some((q, j) => j && segsCross(mid[i - 1], mid[i], o[j - 1], q))) { cross++; break; }
    }
  }
  return { bad: hits + along, cross };
}
function avoidClash(l) {
  if (!l || !l.b || l.bend || l.tan) return l;
  const others = state.legs.filter(o => o !== l).map(o => ({ o: legPoly(o), link: !!o.b })).filter(x => x.o.length);
  if (!linkClash(l, others).bad) return l;
  let best = null;
  for (let k = 1; k <= 8; k++) {
    for (const s of [1, -1]) {
      l.bend = s * k * LANE_GAP;
      const c = linkClash(l, others);
      if (c.bad) continue;
      const score = c.cross * 2 + k; // a crossing is worth two steps of bend
      if (!best || score < best.score) best = { bend: l.bend, score };
    }
    if (best && best.score <= k + 1) break; // no bigger bend can do better
  }
  l.bend = best ? best.bend : 0;
  return l;
}
/* take one end of a link (or loop) off its tensor: 'a' or 'b'. It becomes an open leg of the tensor at its other end,
   its free end where the taken end was, straight; it keeps its style and label. An open leg stays as it is. */
function detachLegEnd(lid, which) {
  const l = L(lid);
  if (!l || !l.b) return l;
  const g = legGeom(l), p = which === 'a' ? g.p0 : g.p1;
  if (which === 'a') { [l.a, l.b] = [l.b, l.a]; [l.aoA, l.aoB] = [l.aoB, l.aoA]; }
  const A = T(l.a);
  l.b = null; l.aoB = [0, 0]; l.tan = null; l.hk = null; l.bend = 0;
  l.end = [p[0] - A.x - l.aoA[0], p[1] - A.y - l.aoA[1]];
  if (Math.hypot(l.end[0], l.end[1]) < 1) l.end = [0, -LEG_OUT];
  if (l.label.text) l.label.t = newLegLabel(true).t;
  return l;
}
/* where a right-click on a leg lands: 'a' or 'b' near an end (within a third of the leg, at most LEG_END_ZONE pt),
   else 'mid' */
const LEG_END_ZONE = 24;
function legZone(l, m) {
  const g = legGeom(l);
  let total = 0, prev = g.p0;
  for (let i = 1; i <= 16; i++) { const p = geomAt(g, i / 16).p; total += Math.hypot(p[0] - prev[0], p[1] - prev[1]); prev = p; }
  const t = projectOnLeg(l, m), zone = Math.min(total / 3, LEG_END_ZONE) / (total || 1);
  return t <= zone ? 'a' : t >= 1 - zone ? 'b' : 'mid';
}

/* cut links: each becomes two open legs, one on each tensor, pointing where the link went */
function cutLinks(ids) {
  const made = [];
  for (const id of ids) {
    const l = L(id);
    if (!l || !l.b) continue;
    const g = legGeom(l);
    let total = 0, prev = g.p0; // length along the leg
    for (let i = 1; i <= 16; i++) { const p = geomAt(g, i / 16).p; total += Math.hypot(p[0] - prev[0], p[1] - prev[1]); prev = p; }
    const len = Math.min(LEG_OUT, Math.max(2, total / 2 - 4)); // stubs, with a gap of 8 pt or more where the cut was
    const half = (tid, ao, p, toward) => {
      const t = T(tid), d = norm([toward[0] - p[0], toward[1] - p[1]]);
      const free = [p[0] + d[0] * len, p[1] + d[1] * len];
      const o = addOpenLeg(tid, d, { color: l.color, sw: l.sw, dash: l.dash });
      o.aoA = ao.slice(); o.end = [free[0] - t.x - ao[0], free[1] - t.y - ao[1]];
      return o;
    };
    const oa = half(l.a, l.aoA, g.p0, g.k ? g.k[0] : g.c || g.p1), ob = half(l.b, l.aoB, g.p1, g.k ? g.k[1] : g.c || g.p0);
    if (l.label.text) for (const o of [oa, ob]) Object.assign(o.label, deepClone(l.label), { t: newLegLabel(true).t }); // both keep the index name
    state.legs = state.legs.filter(x => x !== l);
    made.push(oa, ob);
  }
  return made;
}

/* contract tensors into one of them (keepId, else the last): it keeps its shape, size and place.
   Legs between them disappear; loops (a tensor to itself) stay, on the kept tensor. The other legs move over to it: open legs keep their direction and are
   tidied onto its edge (Level), on the side where their tensor was; links that would lie on top of another
   one go beside it, and links that would run through a tensor or along another link bend round them. */
function mergeTensors(tids, keepId) {
  const ts = tids.map(T).filter(t => t && !isAnchor(t));
  if (ts.length < 2) return null;
  const K = ts.find(t => t.id === keepId) || ts[ts.length - 1];
  const all = new Set(ts.map(t => t.id)), gone = new Set([...all].filter(id => id !== K.id));
  const movedOpen = [], movedLinks = [], cameFrom = new Map();
  for (const l of [...state.legs]) {
    if (all.has(l.a) && l.b && all.has(l.b) && l.a !== l.b) { state.legs = state.legs.filter(x => x !== l); continue; } // loops stay
    if (gone.has(l.a)) {
      if (!l.b) {
        // it leans towards where its tensor was: the nearest point of that tensor's outline, seen from K. It keeps its
        // direction, unless that would take it out of K on the far side (e.g. it pointed towards K): then it is
        // mirrored back to that side
        const G = T(l.a), P = nearestOutlinePoint(G, [K.x, K.y]), f = [P[0] - K.x, P[1] - K.y], fl = Math.hypot(f[0], f[1]);
        let d = norm(l.end);
        if (fl > 1e-6) {
          const fu = [f[0] / fl, f[1] / fl], k = d[0] * fu[0] + d[1] * fu[1];
          if (k < -0.2) d = norm([d[0] - 2 * k * fu[0], d[1] - 2 * k * fu[1]]);
        }
        l.end = [d[0] * 48, d[1] * 48]; movedOpen.push(l.id); cameFrom.set(l.id, fl > 1e-6 ? P : [G.x, G.y]);
      }
      else { movedLinks.push(l.id); cameFrom.set(l.id, legGeom(l).p0); } // a link leans to where it left its tensor
      l.aoA = [0, 0]; l.a = K.id;
    }
    if (l.b && gone.has(l.b)) { cameFrom.set(l.id, legGeom(l).p1); l.aoB = [0, 0]; l.b = K.id; movedLinks.push(l.id); }
  }
  state.tensors = state.tensors.filter(t => !gone.has(t.id));
  if (K.label) K.label.text = ''; // a new tensor: it starts without the old names
  levelOpenLegs(movedOpen, cameFrom); // on the side of the kept tensor where they came from
  levelLinks(movedLinks.filter(id => { const l = L(id); return l && !l.bend && linksBetween(l.a, l.b).length > 1; }), cameFrom);
  [...new Set(movedLinks)].forEach(id => avoidClash(L(id))); // none runs through a tensor or along another link
  cleanSel();
  return K;
}
/* open legs (id -> visible length): the free end along the leg's own direction so it is that long again, from
   wherever its tensor's edge is now (a resized tensor does not swallow its legs) */
function keepOpenLegLengths(lens) {
  for (const [id, len] of lens || []) {
    const l = L(id), g = l && legGeom(l);
    if (!g) continue;
    // how far the end is past the edge along the leg (negative once the tensor has grown over it)
    const d = norm(l.end), now = (g.p1[0] - g.p0[0]) * d[0] + (g.p1[1] - g.p0[1]) * d[1];
    l.end = [l.end[0] + d[0] * (len - now), l.end[1] + d[1] * (len - now)];
  }
}
/* give tensor t a new size; legs pinned on its edge stay on the edge, open legs keep their visible length */
function resizeTensor(t, w, h) {
  if (!t || isAnchor(t) || !(w > 0) || !(h > 0)) return;
  const fw = w / t.w, fh = h / t.h, a = (t.rot || 0) * Math.PI / 180, u1 = [Math.cos(a), Math.sin(a)], u2 = [-u1[1], u1[0]];
  const stretch = v => { const p = (v[0] * u1[0] + v[1] * u1[1]) * fw, q = (v[0] * u2[0] + v[1] * u2[1]) * fh; return [u1[0] * p + u2[0] * q, u1[1] * p + u2[1] * q]; };
  const pinned = ao => (ao[0] || ao[1]) && outlineDepth(t, [t.x + ao[0], t.y + ao[1]]) <= 0.5;
  const legs = state.legs.filter(l => l.a === t.id || l.b === t.id);
  const pins = legs.map(l => [l.a === t.id && pinned(l.aoA), l.b === t.id && pinned(l.aoB)]);
  const lens = legs.map(l => { if (l.b) return 0; const g = legGeom(l); return Math.hypot(g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]); });
  t.w = w; t.h = h;
  legs.forEach((l, i) => {
    if (pins[i][0]) l.aoA = stretch(l.aoA);
    if (pins[i][1]) l.aoB = stretch(l.aoB);
    if (!l.b) {
      const g = legGeom(l), d = norm(l.end), now = (g.p1[0] - g.p0[0]) * d[0] + (g.p1[1] - g.p0[1]) * d[1]; // signed: see keepOpenLegLengths
      l.end = [l.end[0] + d[0] * (lens[i] - now), l.end[1] + d[1] * (lens[i] - now)];
    }
  });
}

/* rotate / reflect tensors together with their attached open legs and attachment points */
function rotateTensors(tids, deg) {
  for (const id of tids) {
    const t = T(id); if (!t) continue;
    t.rot = (((t.rot || 0) + deg) % 360 + 360) % 360;
    for (const l of state.legs) {
      if (l.a === id) { l.aoA = rotVec(l.aoA, deg); if (!l.b) l.end = rotVec(l.end, deg); if (l.tan) l.tan[0] = rotVec(l.tan[0], deg); if (!l.b && l.tan) l.tan[1] = rotVec(l.tan[1], deg); }
      if (l.b === id) { l.aoB = rotVec(l.aoB, deg); if (l.tan) l.tan[1] = rotVec(l.tan[1], deg); }
    }
  }
}
function setRotation(tids, deg) {
  for (const id of tids) { const t = T(id); if (t) rotateTensors([id], deg - (t.rot || 0)); }
}
function flipTensors(tids, axis) {
  // axis 'h' mirrors left<->right, 'v' mirrors up<->down
  const fx = axis === 'h' ? -1 : 1, fy = axis === 'v' ? -1 : 1;
  for (const id of tids) {
    const t = T(id); if (!t) continue;
    // mirror in world space: equivalent to flipping the local frame and negating rotation
    const r = t.rot || 0;
    if (axis === 'h') { t.fh = !t.fh; t.rot = ((360 - r) % 360); }
    else { t.fv = !t.fv; t.rot = ((360 - r) % 360); }
    const m = v => [v[0] * fx, v[1] * fy];
    for (const l of state.legs) {
      if (l.a === id) { l.aoA = m(l.aoA); if (!l.b) l.end = m(l.end); if (l.tan) l.tan[0] = m(l.tan[0]); if (!l.b && l.tan) l.tan[1] = m(l.tan[1]); }
      if (l.b === id) { l.aoB = m(l.aoB); if (l.tan) l.tan[1] = m(l.tan[1]); }
    }
  }
}
/* bounding box of a tensor's outline (anchors are a point) */
function tensorBox(t) {
  if (isAnchor(t)) return { x0: t.x, y0: t.y, x1: t.x, y1: t.y };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of tensorCmds(t)) for (let i = 1; i < c.length; i += 2) {
    x0 = Math.min(x0, c[i]); x1 = Math.max(x1, c[i]); y0 = Math.min(y0, c[i + 1]); y1 = Math.max(y1, c[i + 1]);
  }
  return { x0, y0, x1, y1 };
}
/* how: left | hcenter | right | top | vcenter | bottom (to the selection's outline), dh | dv (even spacing).
   items: [{ box: {x0, y0, x1, y1}, move(dx, dy) }] */
function alignBoxes(items, how) {
  if (items.length < 2) return;
  const all = items.map(it => it.box);
  const X0 = Math.min(...all.map(b => b.x0)), X1 = Math.max(...all.map(b => b.x1));
  const Y0 = Math.min(...all.map(b => b.y0)), Y1 = Math.max(...all.map(b => b.y1));
  for (const { box: b, move } of items) {
    if (how === 'left') move(X0 - b.x0, 0);
    if (how === 'right') move(X1 - b.x1, 0);
    if (how === 'hcenter') move((X0 + X1) / 2 - (b.x0 + b.x1) / 2, 0);
    if (how === 'top') move(0, Y0 - b.y0);
    if (how === 'bottom') move(0, Y1 - b.y1);
    if (how === 'vcenter') move(0, (Y0 + Y1) / 2 - (b.y0 + b.y1) / 2);
  }
  if (how === 'dh' || how === 'dv') {
    // equal gaps between neighbours; the outermost two stay where they are
    const [lo, hi] = how === 'dh' ? ['x0', 'x1'] : ['y0', 'y1'];
    const order = items.slice().sort((a, b) => (a.box[lo] + a.box[hi]) - (b.box[lo] + b.box[hi]));
    const first = order[0].box, last = order[order.length - 1].box;
    const sizes = order.map(it => it.box[hi] - it.box[lo]);
    const gap = (last[hi] - first[lo] - sizes.reduce((s, v) => s + v, 0)) / (order.length - 1);
    let pos = first[lo];
    order.forEach((it, i) => { const d = pos - it.box[lo]; it.move(how === 'dh' ? d : 0, how === 'dh' ? 0 : d); pos += sizes[i] + gap; });
  }
}
/* line up the selected tensors (their legs go with them), free texts, lines, arrows and QR / SVD cuts together,
   each by its drawn box. Contract boxes are not lined up (for now) */
function alignSelection(how) {
  const shift = (p, dx, dy) => [p[0] + dx, p[1] + dy];
  const ptsBox = ps => ({ x0: Math.min(...ps.map(p => p[0])), x1: Math.max(...ps.map(p => p[0])), y0: Math.min(...ps.map(p => p[1])), y1: Math.max(...ps.map(p => p[1])) });
  const items = [
    ...selTensors().map(t => ({ box: tensorBox(t), move: (dx, dy) => { t.x += dx; t.y += dy; } })),
    ...selTexts().map(x => ({ box: textWorldBox(x), move: (dx, dy) => { x.x += dx; x.y += dy; } })),
    ...selLines().map(w => {
      const g = lineGeom(w), ps = [];
      for (let i = 0; i <= 24; i++) ps.push(geomAt(g, i / 24).p);
      return { box: ptsBox(ps), move: (dx, dy) => { w.p0 = shift(w.p0, dx, dy); w.p1 = shift(w.p1, dx, dy); } };
    })
  ];
  alignBoxes(items, how);
}
/* the world box of a free text as drawn (its turn included) */
function textWorldBox(x) {
  const b = textBox(x), a = (x.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
    const u = b.cx + i * b.hw, v = b.cy + j * b.hh;
    return [x.x + u * c - v * s, x.y + u * s + v * c];
  });
  return { x0: Math.min(...pts.map(p => p[0])), x1: Math.max(...pts.map(p => p[0])), y0: Math.min(...pts.map(p => p[1])), y1: Math.max(...pts.map(p => p[1])) };
}
/* line up the labels of legs ids by the box of what they show, like alignTexts; each label only goes where it may
   (along its leg, near it), so this lines them up as far as their legs allow */
function alignLegLabels(ids, how) {
  alignBoxes(ids.map(L).filter(l => l && l.label.text).map(l => ({ box: legLabelBox(l), move: (dx, dy) => {
    const p = legLabelPos(l); setLegLabelAt(l, [p[0] + dx, p[1] + dy]);
  } })), how);
}
/* put leg l's label beside it on side dir ('left' | 'right' | 'top' | 'bottom'): centred across that way on the
   leg's middle (left / right: at its height; top / bottom: below / above it), then pushed out that way until its box
   is LABEL_GAP clear of the line along the whole box. So left of an upright or slanted leg is beside its middle,
   below a leg hanging down is under its end, left of a level leg is past its left end. Only as far as the label may
   go (setLegLabelAt) */
const LABEL_GAP = 6;
function placeLegLabel(l, dir) {
  const g = legGeom(l);
  if (!g || !l.label.text) return;
  const D = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] }[dir], ax = D[0] ? 0 : 1, cx = 1 - ax;
  const b = legLabelBox(l), p = legLabelPos(l), c = [(b.x0 + b.x1) / 2 - p[0], (b.y0 + b.y1) / 2 - p[1]];
  const half = [(b.x1 - b.x0) / 2, (b.y1 - b.y0) / 2], M = geomAt(g, 0.5).p, w = l.sw / 2;
  // the line's farthest reach that way within the box's band across (sampled; the middle is always in it)
  let reach = -Infinity;
  for (let i = 0; i <= 200; i++) {
    const q = geomAt(g, i / 200).p;
    if (Math.abs(q[cx] - M[cx]) <= half[cx] + w) reach = Math.max(reach, q[ax] * D[ax]);
  }
  const at = [0, 0];
  at[cx] = M[cx];
  at[ax] = (reach + w + LABEL_GAP + half[ax]) * D[ax];
  setLegLabelAt(l, [at[0] - c[0], at[1] - c[1]]);
}
/* line up free texts by the box of what they show (texts alone: the Align row under Text) */
function alignTexts(ids, how) {
  alignBoxes(ids.map(X).filter(Boolean).map(x => ({ box: textWorldBox(x), move: (dx, dy) => { x.x += dx; x.y += dy; } })), how);
}
