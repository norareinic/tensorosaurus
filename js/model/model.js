'use strict';
/* ---------- Model: the drawing (state), selection and settings, making objects, and the editing operations ----------
   The document format is in doc.js; legs (js/model/legs/), lines and boxes have their own files, resizing and turning
   tensors is in transform.js, automatic layout in js/layout/. */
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
    id: uid('l'), a, b, atA: null, atB: null, end: null, tan: null, hk: null, mid: null,
    color: settings.edge, sw: settings.edgeW, dash: false, label: newLegLabel(false)
  };
  Object.assign(l, props);
  if (props.label) l.label = Object.assign(newLegLabel(false), props.label);
  if (!l.atA || !l.atB) placeLink(l, bends[n]); // from centre to centre; extra links start out curved
  state.legs.push(l);
  return l;
}
function addOpenLeg(tid, dir, props = {}) {
  const t = tensorById(tid);
  if (!t) return null;
  const d = norm(typeof dir === 'string' ? DIRS[dir] : dir), c = [t.x, t.y];
  const p = props.atA ? spotPoint(t, props.atA) : leaveFrom(t, c, d); // len: from the centre
  const l = {
    id: uid('l'), a: tid, b: null, atA: spotOf(t, p), atB: null, end: props.len ? c.map((v, i) => v + d[i] * props.len - p[i]) : newLegEnd(t, d, p), tan: null, hk: null, mid: null,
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
    detachLegEnd(l.id, gone.has(l.a) ? 'a' : 'b', true);
  }
  state.tensors = state.tensors.filter(t => !set.has(t.id));
  const alive = new Set(state.tensors.map(t => t.id));
  state.legs = state.legs.filter(l => !set.has(l.id) && alive.has(l.a) && (!l.b || alive.has(l.b)));
  state.texts = state.texts.filter(x => !set.has(x.id));
  state.boxes = state.boxes.filter(b => !set.has(b.id));
  state.lines = state.lines.filter(w => !set.has(w.id));
  cleanSel();
}

/* a copy of these objects: tensors with all their legs, texts, boxes, lines. A link to a tensor that is not copied becomes an
   open leg, shaped as it was (takeOff) */
function fragmentOf(ids) {
  const set = new Set(ids);
  const tensors = state.tensors.filter(t => set.has(t.id));
  const tset = new Set(tensors.map(t => t.id));
  const legs = state.legs.filter(l => tset.has(l.a) || tset.has(l.b)).map(deepClone).map(l => (!l.b || tset.has(l.a) === tset.has(l.b) ? l : takeOff(l, tset.has(l.a) ? 'b' : 'a', true)));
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
    if (!t) continue;
    made.push(addOpenLeg(id, dirKey));
    levelOpenLegs([made[made.length - 1].id]); // into a free lane, as Level does: the legs already there stay put
  }
  return made;
}

/* contract tensors into one of them (keepId, else the last): it keeps its shape, size and place.
   Legs between them disappear, also two open ones that look like one (looksLinked); loops (a tensor to itself) stay, on the kept tensor. The other legs move over to it: open legs keep their direction and are
   tidied onto its edge (Level), on the side where their tensor was; links that would lie on top of another
   one go beside it, and links that would run through a tensor or along another link bend round them. */
function mergeTensors(tids, keepId) {
  const ts = tids.map(tensorById).filter(Boolean);
  if (ts.length < 2) return null;
  const K = ts.find(t => t.id === keepId) || ts[ts.length - 1];
  const all = new Set(ts.map(t => t.id)), gone = new Set([...all].filter(id => id !== K.id));
  const movedOpen = [], movedLinks = [], cameFrom = new Map();
  const open = state.legs.filter(l => !l.b && all.has(l.a)), paired = new Set(open.filter(l => open.some(q => looksLinked(l, q))));
  state.legs = state.legs.filter(l => !paired.has(l));
  // a link's end goes over to K: out of its centre, the way the link leaves there (tan) or straight to where its other end
  // comes from. It leans to where it left its old tensor
  const moveLink = (l, side) => {
    const g = legGeom(l), a = side === 'a', q = aimPoint(l, a ? 'b' : 'a'), c = [K.x, K.y];
    movedLinks.push(l.id); cameFrom.set(l.id, a ? g.p0 : g.p1);
    l[side] = K.id;
    if (l.tan) putEnd(l, side, leaveFrom(K, c, l.tan[a ? 0 : 1])); else aimLink(l, a ? c : q, a ? q : c);
  };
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
        l.a = K.id; putEnd(l, 'a', leaveFrom(K, [K.x, K.y], d)); l.end = [d[0] * LEG_OUT, d[1] * LEG_OUT];
        movedOpen.push(l.id); cameFrom.set(l.id, fl > 1e-6 ? P : [G.x, G.y]);
      } else moveLink(l, 'a');
    }
    if (l.b && gone.has(l.b)) moveLink(l, 'b');
  }
  state.tensors = state.tensors.filter(t => !gone.has(t.id));
  if (K.label) { K.label.text = ''; delete K.label.at; } // a new tensor: it starts without the old names
  levelOpenLegs(movedOpen, cameFrom); // on the side of the kept tensor where they came from
  levelLinks(movedLinks.filter(id => { const l = legById(id); return l && linksBetween(l.a, l.b).length > 1; }), cameFrom);
  [...new Set(movedLinks)].forEach(id => avoidClash(legById(id), K.id)); // none runs through a tensor, along another link or K's open legs
  cleanSel();
  return K;
}
