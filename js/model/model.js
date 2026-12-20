'use strict';
/* ---------- Model: the drawing (state), selection and settings, making objects, and the editing operations ----------
   The document format is in doc.js; legs, lines and boxes have their own files, automatic layout is in js/layout/. */
let state = newState();
const sel = new Set();

/* what Customize defaults sets, the app's own values: the drawing colours offered (black and white always are), then for
   new objects the width of edges, legs and lines, the size of labels and texts, the font of labels and of free texts */
const DEFAULTS = { palette: PALETTE, edgeW: 4, textSize: TEXT_SIZE, labelFont: 'cm', textFont: 'sans' };
const DEFAULT_RANGE = { edgeW: [0.5, 48], textSize: [4, 400] };
/* a value typed or stored for one of them, made usable; the app's own when it is none */
function cleanDefault(k, v) {
  if (k === 'palette') return PALETTE.map((c, i) => colorToHex((v || [])[i]) || c);
  if (DEFAULT_RANGE[k]) return clamp(+v || DEFAULTS[k], ...DEFAULT_RANGE[k]);
  return v === 'cm' || v === 'sans' ? v : DEFAULTS[k];
}
const defaultsNow = () => Object.fromEntries(Object.keys(DEFAULTS).map(k => [k, settings[k]]));
const defaultSettings = () => ({
  snap: true, snapObjects: true, white: false, selOnly: true,
  ...DEFAULTS,
  savedPalettes: [], // kept by the user to switch between, beside PALETTE; Reset all leaves them
  newFill: SLATEBLUE, edge: BLACK,
  projName: ''
});
const settings = defaultSettings();
/* new values for some of DEFAULTS, or savedPalettes; the colour for new tensors goes along when it is one of the palette's */
function useDefaults(values) {
  const i = settings.palette.indexOf(settings.newFill);
  Object.assign(settings, values);
  if (i >= 0) settings.newFill = settings.palette[i];
}
/* before useDefaults(values) when the user changes them (not in undo, which brings back the labels too): labels without
   text that still have the default size or font get the new one; others, e.g. set by hand, stay */
function emptyLabelsFollow(values) {
  for (const { label } of [...state.tensors, ...state.legs]) {
    if (label.text) continue;
    for (const [k, def] of [['size', 'textSize'], ['font', 'labelFont']]) if (def in values && label[k] === settings[def]) label[k] = values[def];
  }
}
/* settings remembered between visits */
const SAVED_SETTINGS = ['snap', 'snapObjects', 'white', 'selOnly', ...Object.keys(DEFAULTS), 'savedPalettes', 'newFill', 'projName'];
const SETTINGS_VERSION = 2; // 2: snap became on by default

const uid = p => p + (state.nextId++);
const tensorById = id => state.tensors.find(t => t.id === id);
const legById = id => state.legs.find(l => l.id === id);
const textById = id => state.texts.find(x => x.id === id);
const boxById = id => state.boxes.find(b => b.id === id);
const lineById = id => state.lines.find(w => w.id === id);
const kindOf = id => (id[0] === 't' ? 'tensor' : id[0] === 'l' ? 'leg' : id[0] === 'b' ? 'box' : id[0] === 'w' ? 'line' : 'text');
const isAnchor = t => t && t.shape === 'point';
const isDot = t => t && t.shape === 'dot';
const isLoop = l => !!l && !!l.b && l.a === l.b;

const selTensors = () => state.tensors.filter(t => sel.has(t.id));
const selOrder = () => [...sel].map(tensorById).filter(Boolean); // selected tensors, in the order they were picked
const selLegs = () => state.legs.filter(l => sel.has(l.id));
const selTexts = () => state.texts.filter(x => sel.has(x.id));
const selBoxes = () => state.boxes.filter(b => sel.has(b.id));
const selLines = () => state.lines.filter(w => sel.has(w.id));

function cleanSel() {
  for (const id of [...sel]) {
    const k = kindOf(id);
    if ((k === 'tensor' && !tensorById(id)) || (k === 'leg' && !legById(id)) || (k === 'text' && !textById(id)) || (k === 'box' && !boxById(id)) || (k === 'line' && !lineById(id))) sel.delete(id);
  }
}

/* ---------- creation ---------- */
function addTensor(props = {}) {
  const shape = props.shape || 'circle';
  const def = getShapeDef(shape);
  const t = {
    id: uid('t'), x: 0, y: 0, shape, w: def.w, h: def.h, rot: 0, fh: false, fv: false,
    fill: settings.newFill, stroke: settings.edge, sw: settings.edgeW,
    label: newTensorLabel() // text is black unless given a colour (never automatic)
  };
  if (shape === 'dot') { t.fill = BLACK; t.stroke = 'none'; }
  Object.assign(t, props);
  if (props.label) t.label = Object.assign(newTensorLabel(), props.label);
  state.tensors.push(t);
  return t;
}
/* a tensor with a hand-drawn outline through the points (in the world). Its centre, where its label sits and legs aim
   from, is the middle of the outline, or where that lies outside or close to the edge (a crescent, an L) the
   point deepest inside */
function addHandTensor(pts, props = {}) {
  const [[x0, x1], [y0, y1]] = [0, 1].map(i => { const v = pts.map(p => p[i]); return [Math.min(...v), Math.max(...v)]; });
  const about = (x, y) => ({ x, y, pts: pts.map(p => [Math.round((p[0] - x) * 100) / 100, Math.round((p[1] - y) * 100) / 100]) });
  const t = addTensor({ shape: 'hand', w: Math.round(x1 - x0), h: Math.round(y1 - y0), ...about((x0 + x1) / 2, (y0 + y1) / 2), ...props });
  const N = 24, mid = outlineDepth(t, [t.x, t.y]);
  let best = mid, at = null;
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) {
    const p = [x0 + (x1 - x0) * i / N, y0 + (y1 - y0) * j / N], d = outlineDepth(t, p);
    if (d > best) { best = d; at = p; }
  }
  if (at && mid < best / 2) Object.assign(t, about(...at));
  return t;
}
function newTensorLabel() { return { text: '', size: settings.textSize, color: BLACK, italic: true, font: settings.labelFont }; }
function newLegLabel(open) {
  return { text: '', t: open ? 0.78 : 0.5, off: LEG_LABEL_OFF, size: settings.textSize, color: BLACK, italic: true, font: settings.labelFont };
}
function linksBetween(a, b) {
  return state.legs.filter(l => l.b && ((l.a === a && l.b === b) || (l.a === b && l.b === a)));
}
function addLink(a, b, props = {}) {
  if (!a || !b || (a === b && !props.tan)) return null; // a loop only with its directions
  const n = linksBetween(a, b).length;
  const bends = [0, 16, -16, 32, -32, 48, -48];
  const l = {
    id: uid('l'), a, b, aoA: [0, 0], aoB: [0, 0], end: null, bend: bends[n] || 0, tan: null, hk: null, mid: null,
    color: settings.edge, sw: settings.edgeW, dash: false, label: newLegLabel(false)
  };
  Object.assign(l, props);
  if (props.label) l.label = Object.assign(newLegLabel(false), props.label);
  state.legs.push(l);
  return l;
}
function addOpenLeg(tid, dir, props = {}) {
  const t = tensorById(tid);
  if (!t) return null;
  const d = norm(typeof dir === 'string' ? DIRS[dir] : dir);
  const l = {
    id: uid('l'), a: tid, b: null, aoA: [0, 0], aoB: [0, 0], end: props.len ? [d[0] * props.len, d[1] * props.len] : newLegEnd(t, d), bend: 0, tan: null, hk: null, mid: null,
    color: settings.edge, sw: settings.edgeW, dash: false, label: newLegLabel(true)
  };
  delete props.len;
  Object.assign(l, props);
  if (props.label) l.label = Object.assign(newLegLabel(true), props.label);
  state.legs.push(l);
  return l;
}
function addText(props = {}) {
  const x = Object.assign({ id: uid('x'), x: 0, y: 0, text: 'text', size: settings.textSize, color: BLACK, italic: false, font: settings.textFont, align: 'center' }, props);
  state.texts.push(x);
  return x;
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

/* select the whole network(s) of the given tensors, with all their legs and their contract boxes */
function selectNetwork(ids) {
  const net = networkOf(ids);
  sel.clear();
  net.forEach(id => sel.add(id));
  state.legs.forEach(l => { if (sel.has(l.a)) sel.add(l.id); });
  networkBoxes(net).forEach(b => sel.add(b.id));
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
    const t = tensorById(id);
    if (!t || isAnchor(t)) continue;
    made.push(addOpenLeg(id, dirKey));
    levelOpenLegs([made[made.length - 1].id]); // into a free lane, as Level does: the legs already there stay put
  }
  return made;
}

/* a new tensor on a link, in its middle or (at: a point, e.g. double-clicked) at the nearest point of the link, kept
   far enough from both ends that it does not sit on their tensors */
function splitLink(lid, shape = 'circle', at = null) {
  const l = legById(lid);
  if (!l || !l.b) return null;
  const g = legGeom(l);
  const m = geomAt(g, at ? linkSpot(l, g, at, shape) : 0.5).p;
  const A = tensorById(l.a);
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
  const t = tensorById(tid), l = legById(lid);
  if (!t || !l || !l.b || l.a === tid || l.b === tid) return null;
  const m = geomAt(legGeom(l), 0.5).p;
  t.x = m[0]; t.y = m[1];
  insertOnLink(l, t, false);
  return t;
}

/* ---------- tensors put on the legs they lie on, where they are (Put tensor on link with an overlap) ---------- */
/* how leg l runs through tensor t (not one of its own): its geometry g, where it goes in
   (tin) and out (tout, null when an open leg ends inside); null when it does not, starts inside, or is a link whose
   other tensor sits in t */
const THROUGH_STEPS = 200;
function legThrough(l, t) {
  if (!l || !t || isLoop(l) || isAnchor(t) || l.a === t.id || l.b === t.id) return null;
  const g = legGeom(l);
  if (!g) return null;
  // inside by the outline the edge points come from (so a cut end pinned there is exactly on the leg)
  const inside = s => outlineDepth(t, geomAt(g, s).p) > 0;
  const edge = (lo, hi) => { const want = inside(hi); for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (inside(m) === want) hi = m; else lo = m; } return (lo + hi) / 2; };
  if (inside(0)) return null;
  let tin = null, tout = null;
  for (let i = 1; i <= THROUGH_STEPS; i++) {
    const s = i / THROUGH_STEPS;
    if (tin === null) { if (inside(s)) tin = edge((i - 1) / THROUGH_STEPS, s); } else if (!inside(s)) { tout = edge((i - 1) / THROUGH_STEPS, s); break; }
  }
  if (tin === null || (tout === null && l.b)) return null;
  return { g, tin, tout };
}
/* the selected tensors that lie on selected legs: [tensor, leg] pairs */
function legsThrough(tids, lids) {
  const out = [];
  for (const lid of lids) for (const tid of tids) if (legThrough(legById(lid), tensorById(tid))) out.push([tid, lid]);
  return out;
}
/* put the tensors on the legs they lie on, where they are: each leg is cut where it goes into and out of the
   tensor, the pieces keeping its path exactly (ends pinned on the edges there; a curve's pieces as hand-set handles)
   and its style. A link gives two links without labels (two new indices, as putOnLink); an open leg a link to the
   tensor and, unless it ends inside, an open leg on from the tensor to its free end with its label. Pieces running
   through another of the tensors are cut again. Returns the tensors put on legs */
function putOnLegsHere(tids, lids) {
  const ts = tids.map(tensorById).filter(Boolean), legs = new Set(lids), used = new Set();
  for (let n = 0; n < 1000; n++) {
    let hit = null;
    for (const lid of legs) {
      for (const t of ts) { const r = legThrough(legById(lid), t); if (r) { hit = [legById(lid), t, r]; break; } }
      if (hit) break;
    }
    if (!hit) break;
    const [l, t, r] = hit;
    legs.delete(l.id); used.add(t.id);
    for (const q of cutThrough(l, t, r)) legs.add(q.id);
  }
  return [...used].map(tensorById);
}
function cutThrough(l, t, { g, tin, tout }) {
  const A = tensorById(l.a), Bt = l.b && tensorById(l.b), style = { color: l.color, sw: l.sw, dash: l.dash };
  // an end on a tensor's edge at p: pinned there (an anchor point: as it was); a piece of a curve: hand-set handles
  const pin = (T, p, ao) => isAnchor(T) ? ao.slice() : [p[0] - T.x, p[1] - T.y];
  const shape = q => g.k || g.c ? q.shape : { bend: 0 };
  const out = [], q1 = legPiece(g, 0, tin);
  out.push(addLink(A.id, t.id, Object.assign({ aoA: pin(A, q1.p0, l.aoA), aoB: pin(t, q1.p1, [0, 0]) }, style, shape(q1))));
  if (tout !== null) {
    const q2 = legPiece(g, tout, 1), aoT = pin(t, q2.p0, [0, 0]);
    if (l.b) out.push(addLink(t.id, Bt.id, Object.assign({ aoA: aoT, aoB: pin(Bt, q2.p1, l.aoB) }, style, shape(q2))));
    else {
      const o = addOpenLeg(t.id, [1, 0], Object.assign({ aoA: aoT, end: [q2.p1[0] - t.x - aoT[0], q2.p1[1] - t.y - aoT[1]] }, style, shape(q2)));
      o.label = deepClone(l.label);
      out.push(o);
    }
  }
  state.legs = state.legs.filter(x => x.id !== l.id);
  return out;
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
  const l = legById(lid);
  if (!l || l.b) return null;
  const A = tensorById(l.a), g = legGeom(l);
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
  state.legs = state.legs.filter(q => q.id !== lid);
  return t;
}

function contractTogether(l1id, l2id) {
  const l1 = legById(l1id), l2 = legById(l2id);
  if (!l1 || !l2 || l1 === l2 || l1.b || l2.b) return null;
  // the new link starts exactly where the two legs left their tensors, and leaves each one the way its leg did
  // (a curve, tan); only legs on one line give a straight link. A hand-set handle (hk) keeps its length too
  const g1 = legGeom(l1), g2 = legGeom(l2);
  const edge = (l, g) => { const A = tensorById(l.a); if (isAnchor(A)) return l.aoA.slice(); return [g.p0[0] - A.x, g.p0[1] - A.y]; };
  const dA = geomAt(g1, 0).d, dB = geomAt(g2, 0).d, u = norm([g2.p0[0] - g1.p0[0], g2.p0[1] - g1.p0[1]]);
  const loop = l1.a === l2.a, byHand = [l1, l2].map(l => !!l.hk);
  const facing = !loop && !byHand.includes(true) && dA[0] * u[0] + dA[1] * u[1] > 1 - 1e-6 && -(dB[0] * u[0] + dB[1] * u[1]) > 1 - 1e-6; // both along the line (to 0.1°)
  const tan = loop ? loopTan(l1, l2, dA, dB).map((d, i) => (byHand[i] ? [dA, dB][i] : d)) : facing ? null : [dA, dB];
  const n = addLink(l1.a, l2.a, { aoA: edge(l1, g1), aoB: edge(l2, g2), bend: 0, tan, color: l1.color, sw: l1.sw, dash: l1.dash });
  if (byHand.includes(true)) { // the other leg's handle: as long as it would be anyway
    const g = legGeom(n), usual = [[g.k[0], g.p0], [g.k[1], g.p1]].map(([k, p]) => Math.hypot(k[0] - p[0], k[1] - p[1]));
    n.hk = [l1, l2].map((l, i) => (byHand[i] ? l.hk[0] : usual[i]));
  }
  // a new index: the new link starts without the legs' labels
  state.legs = state.legs.filter(x => x.id !== l1id && x.id !== l2id);
  return n;
}
function contractViaLeg(lid, tid) {
  const l = legById(lid);
  if (!l || l.b || l.a === tid || !tensorById(tid)) return null;
  const n = straightLink(addLink(l.a, tid, { aoA: l.aoA.slice(), color: l.color, sw: l.sw, dash: l.dash }));
  if (l.label.text) n.label = Object.assign(deepClone(l.label), { t: 0.5 });
  state.legs = state.legs.filter(x => x.id !== lid);
  return n;
}
/* contraction legs from tensor to tensor, in the given order (the order they were selected) */
function connectChain(tids) {
  const ts = tids.map(tensorById).filter(Boolean);
  const made = [];
  for (let i = 0; i + 1 < ts.length; i++) made.push(straightLink(addLink(ts[i].id, ts[i + 1].id), true));
  return made;
}
/* take one end of a link (or loop) off its tensor: 'a' or 'b'. It becomes an open leg of the tensor at its other end,
   its free end where the taken end was, straight; it keeps its style and label. An open leg stays as it is. */
function detachLegEnd(lid, which) {
  const l = legById(lid);
  if (!l || !l.b) return l;
  const g = legGeom(l), p = which === 'a' ? g.p0 : g.p1;
  if (which === 'a') { [l.a, l.b] = [l.b, l.a]; [l.aoA, l.aoB] = [l.aoB, l.aoA]; }
  const A = tensorById(l.a);
  l.b = null; l.aoB = [0, 0]; clearCurve(l);
  l.end = [p[0] - A.x - l.aoA[0], p[1] - A.y - l.aoA[1]];
  if (Math.hypot(l.end[0], l.end[1]) < 1) l.end = [0, -LEG_OUT];
  if (l.label.text) l.label.t = newLegLabel(true).t;
  return l;
}

/* cut links: each becomes two open legs, one on each tensor, pointing where the link went */
function cutLinks(ids) {
  const made = [];
  for (const id of ids) {
    const l = legById(id);
    if (!l || !l.b) continue;
    const g = legGeom(l);
    let total = 0, prev = g.p0; // length along the leg
    for (let i = 1; i <= 16; i++) { const p = geomAt(g, i / 16).p; total += Math.hypot(p[0] - prev[0], p[1] - prev[1]); prev = p; }
    const len = Math.min(LEG_OUT, Math.max(2, total / 2 - 4)); // stubs, with a gap of 8 pt or more where the cut was
    const half = (tid, ao, p, toward) => {
      const t = tensorById(tid), d = norm([toward[0] - p[0], toward[1] - p[1]]);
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

/* do open legs l and q of two tensors lie on one line, each with its free end on the other one? They look like one link */
function looksLinked(l, q) {
  if (l.b || q.b || l.a === q.a || l.hk || q.hk) return false;
  const g = legGeom(l), h = legGeom(q), d = norm([g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]]), e = norm([h.p1[0] - h.p0[0], h.p1[1] - h.p0[1]]);
  return d[0] * e[0] + d[1] * e[1] < -0.99 && segDist(g.p1, h.p0, h.p1) < 2 && segDist(h.p1, g.p0, g.p1) < 2;
}
/* contract tensors into one of them (keepId, else the last): it keeps its shape, size and place.
   Legs between them disappear, also two open ones that look like one (looksLinked); loops (a tensor to itself) stay, on the kept tensor. The other legs move over to it: open legs keep their direction and are
   tidied onto its edge (Level), on the side where their tensor was; links that would lie on top of another
   one go beside it, and links that would run through a tensor or along another link bend round them. */
function mergeTensors(tids, keepId) {
  const ts = tids.map(tensorById).filter(t => t && !isAnchor(t));
  if (ts.length < 2) return null;
  const K = ts.find(t => t.id === keepId) || ts[ts.length - 1];
  const all = new Set(ts.map(t => t.id)), gone = new Set([...all].filter(id => id !== K.id));
  const movedOpen = [], movedLinks = [], cameFrom = new Map();
  const open = state.legs.filter(l => !l.b && all.has(l.a)), paired = new Set(open.filter(l => open.some(q => looksLinked(l, q))));
  state.legs = state.legs.filter(l => !paired.has(l));
  for (const l of [...state.legs]) {
    if (all.has(l.a) && l.b && all.has(l.b) && l.a !== l.b) { state.legs = state.legs.filter(x => x !== l); continue; } // loops stay
    if (gone.has(l.a)) {
      if (!l.b) {
        // it leans towards where its tensor was: the nearest point of that tensor's outline, seen from K. It keeps its
        // direction, unless that would take it out of K on the far side (e.g. it pointed towards K): then it is
        // mirrored back to that side
        const G = tensorById(l.a), P = nearestOutlinePoint(G, [K.x, K.y]), f = [P[0] - K.x, P[1] - K.y], fl = Math.hypot(f[0], f[1]);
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
  levelLinks(movedLinks.filter(id => { const l = legById(id); return l && !l.bend && linksBetween(l.a, l.b).length > 1; }), cameFrom);
  [...new Set(movedLinks)].forEach(id => avoidClash(legById(id), K.id)); // none runs through a tensor, along another link or K's open legs
  cleanSel();
  return K;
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

/* legs' own middles (mid) turn or mirror (f) with the tensors when both their ends do; with one end they stay */
function turnMiddles(tids, f) {
  const on = new Set(tids);
  for (const l of state.legs) if (l.mid && on.has(l.a) && (!l.b || on.has(l.b))) l.mid = l.mid.map(f);
}
/* rotate / reflect tensors together with their attached open legs and attachment points */
function rotateTensors(tids, deg) {
  for (const id of tids) {
    const t = tensorById(id); if (!t) continue;
    t.rot = (((t.rot || 0) + deg) % 360 + 360) % 360;
    for (const l of state.legs) {
      if (l.a === id) { l.aoA = rotVec(l.aoA, deg); if (!l.b) l.end = rotVec(l.end, deg); if (l.tan) l.tan[0] = rotVec(l.tan[0], deg); if (!l.b && l.tan) l.tan[1] = rotVec(l.tan[1], deg); }
      if (l.b === id) { l.aoB = rotVec(l.aoB, deg); if (l.tan) l.tan[1] = rotVec(l.tan[1], deg); }
    }
  }
  turnMiddles(tids, v => rotVec(v, deg));
}
function setRotation(tids, deg) {
  for (const id of tids) { const t = tensorById(id); if (t) rotateTensors([id], deg - (t.rot || 0)); }
}
function flipTensors(tids, axis) {
  // axis 'h' mirrors left<->right, 'v' mirrors up<->down
  const fx = axis === 'h' ? -1 : 1, fy = axis === 'v' ? -1 : 1;
  for (const id of tids) {
    const t = tensorById(id); if (!t) continue;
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
  turnMiddles(tids, v => [v[0] * fx, v[1] * fy]);
}
