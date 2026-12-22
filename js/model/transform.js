'use strict';
/* ---------- Resizing, turning and reflecting tensors, and the selection as a whole: the box round it ----------
   Resizing it by the box's handles is in js/ui/canvas.js (applyScale), which starts from transformStart too. */

/* ---------- tensors on their own: a new size, turned, mirrored ---------- */
/* give tensor t a new size: its legs' ends go with the edge, open legs stay as long */
function resizeTensor(t, w, h) {
  if (!t || !(w > 0) || !(h > 0)) return;
  t.w = w; t.h = h;
  settleEnds(t);
}
/* turn / reflect each of the tensors in place; the legs stay where they are on the page (keepLegs), or go with it (along) */
function rotateTensors(tids, deg, along = false) {
  changeInPlace(tids, t => turnTensor(t, deg), v => rotVec(v, deg), along);
}
function setRotation(tids, deg, along = false) {
  for (const t of tids.map(tensorById).filter(Boolean)) rotateTensors([t.id], deg - (t.rot || 0), along);
}
function flipTensors(tids, axis, along = false) { // axis 'h' mirrors left<->right, 'v' mirrors up<->down
  changeInPlace(tids, t => mirrorTensor(t, axis), v => mirrorVec(v, axis), along);
}
function changeInPlace(tids, change, f, along) {
  for (const t of tids.map(tensorById).filter(Boolean)) {
    if (along) { change(t); turnLegs(new Set([t.id]), f); } else keepLegs(t, () => change(t));
  }
}
const mirrorVec = (v, axis) => (axis === 'h' ? [-v[0], v[1]] : [v[0], -v[1]]);
/* one tensor selected together with open legs turns with its legs, as a group does */
const legsTurnToo = () => selLegs().some(l => !l.b);
/* the tensor alone, without a thought for its legs */
function turnTensor(t, deg) { t.rot = (((t.rot || 0) + deg) % 360 + 360) % 360; }
function mirrorTensor(t, axis) {
  // mirror in world space: equivalent to flipping the local frame and negating rotation
  if (axis === 'h') t.fh = !t.fh; else t.fv = !t.fv;
  t.rot = (360 - (t.rot || 0)) % 360;
}
/* legs whose tensors in `on` (a Set of ids) turned or mirrored as a group (f, on vectors) go with them: their ends sit on
   the tensors already; here the ways they leave, and what goes with both ends */
function turnLegs(on, f) {
  for (const l of state.legs) {
    const a = on.has(l.a), b = l.b ? on.has(l.b) : a;
    if (l.tan) l.tan = [a ? f(l.tan[0]) : l.tan[0], b ? f(l.tan[1]) : l.tan[1]];
    if (!l.b && a) l.end = f(l.end);
    if (l.mid && a && b) l.mid = l.mid.map(f);
  }
}

/* ---------- the box round the selection ---------- */
/* what a resize / rotation changes: selected tensors and texts, and selected open legs (their free ends) */
function transformTargets() {
  const ts = selTensors(), xs = selTexts();
  return { ts, xs, bs: selBoxes(), ws: selLines(), tset: new Set(ts.map(t => t.id)), legs: selLegs().filter(l => !l.b) };
}
function frameOf(pts, ang) {
  const a = ang * Math.PI / 180, e1 = [Math.cos(a), Math.sin(a)], e2 = [-Math.sin(a), Math.cos(a)];
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const p of pts) {
    const u = p[0] * e1[0] + p[1] * e1[1], v = p[0] * e2[0] + p[1] * e2[1];
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  return { c: [e1[0] * cu + e2[0] * cv, e1[1] * cu + e2[1] * cv], w: u1 - u0, h: v1 - v0, ang, e1, e2 };
}
/* the box around the selection: turned with the object when one tensor, one text or one free line is selected
   (forceAng: always use this angle, e.g. 0 for the box along the page axes) */
function selectionFrame(forceAng) {
  const { ts, xs, bs, ws, legs } = transformTargets();
  if (!ts.length && !xs.length && !bs.length) {
    if (ws.length) return linesFrame(ws, legs, forceAng);
    const ls = selLegs();
    return ls.length > 1 ? legsFrame(ls, forceAng) : null; // one leg alone: just its own handles
  }
  const ang = forceAng != null ? forceAng : bs.length || ws.length ? 0 : ts.length === 1 && !xs.length ? (ts[0].rot || 0) : xs.length === 1 && !ts.length ? (xs[0].rot || 0) : 0;
  const pts = [];
  for (const t of ts) {
    for (const c of tensorCmds(t)) for (let i = 1; i < c.length; i += 2) pts.push([c[i], c[i + 1]]);
  }
  for (const x of xs) {
    const b = textBox(x);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const v = rotVec([b.cx + sx * b.hw, b.cy + sy * b.hh], x.rot || 0);
      pts.push([x.x + v[0], x.y + v[1]]);
    }
  }
  for (const l of legs) { const g = legGeom(l); if (g) pts.push(g.p1); }
  for (const b of bs) pts.push(...b.pts);
  for (const w of ws) pts.push(...linePoints(w, 8));
  return frameOf(pts, ang);
}
/* free lines (and open legs) without tensors, texts or boxes: a box round what they draw (arrow heads and scissors
   too, the stroke included), along the line when there is one, only to turn them by (no resize handles: the lines'
   own handles stay free) */
function linesFrame(ws, legs, forceAng) {
  const ang = forceAng != null ? forceAng : ws.length === 1 && !legs.length ? angleOf([ws[0].p1[0] - ws[0].p0[0], ws[0].p1[1] - ws[0].p0[1]]) : 0;
  const pts = [];
  for (const w of ws) for (const it of lineItems(w)) if (it.kind === 'path') for (const poly of flattenCmds(it.cmds)) pts.push(...poly);
  for (const l of legs) { const g = legGeom(l); if (g) pts.push(g.p1); }
  const F = frameOf(pts, ang), pad = Math.max(...ws.map(w => w.sw));
  return Object.assign(F, { w: F.w + pad, h: F.h + pad, turnOnly: true });
}
/* 2+ legs and nothing else: a box round the legs as drawn, a little bigger than their lines (so its handles, drawn
   over the legs' own, mostly stay clear of them); resizing and turning it reshapes them (reshapeLegs) */
function legsFrame(ls, forceAng) {
  const pts = [];
  for (const l of ls) { const g = legGeom(l); if (g) for (const poly of flattenCmds(legCmds(g))) pts.push(...poly); }
  if (!pts.length) return null;
  const F = frameOf(pts, forceAng != null ? forceAng : 0), pad = Math.max(...ls.map(l => l.sw)) + 8;
  return Object.assign(F, { w: F.w + pad, h: F.h + pad, legsOnly: true });
}

/* ---------- transforming: from a copy of the start, so each step of a drag starts afresh ---------- */
/* what a transform of the selection starts from: copies of everything it changes, and the free ends of open legs.
   alone: just one tensor, whose legs stay where they are when it turns */
function transformStart(frame) {
  const { ts, xs, bs, ws, tset, legs } = transformTargets();
  const touched = state.legs.filter(l => tset.has(l.a) || (l.b && tset.has(l.b)) || sel.has(l.id));
  const free = new Map(); // open leg id -> free end at the start
  for (const l of legs) free.set(l.id, legEnds(l).p1);
  // a box round legs alone: each leg's ends and curve handles at the start (reshapeLegs moves the free end and handles)
  const shapes = new Map();
  if (frame.legsOnly) for (const l of selLegs()) { const g = legGeom(l); if (g) shapes.set(l.id, { p0: g.p0, p1: g.p1, k: legHandlePoints(g), mid: g.mid }); }
  return { frame, tset, orig: { tensors: ts.map(deepClone), texts: xs.map(deepClone), legs: touched.map(deepClone), boxes: bs.map(deepClone), lines: ws.map(deepClone) }, free, shapes, alone: ts.length === 1 && !selIsGroup() && !legs.length };
}
/* legs reshaped by their box (f: the box's map, world to world): ends on tensors stay where they are, an open leg's free end, both curve handles of every leg and a middle of its own go through f */
function reshapeLegs(d, f) {
  for (const [id, s] of d.shapes) {
    const l = legById(id);
    const p1 = l.b ? s.p1 : f(s.p1);
    freeEndAt(l, p1);
    Object.assign(l, handlesOf(s.p0, f(s.k[0]), f(s.k[1]), p1, s.mid && s.mid.map(f)));
  }
}
/* everything back as it was at the start */
function restoreTransform(d) {
  for (const o of d.orig.tensors) Object.assign(tensorById(o.id), deepClone(o));
  for (const o of d.orig.texts) Object.assign(textById(o.id), deepClone(o));
  for (const o of d.orig.boxes) Object.assign(boxById(o.id), deepClone(o));
  for (const o of d.orig.lines) Object.assign(lineById(o.id), deepClone(o));
  for (const o of d.orig.legs) Object.assign(legById(o.id), deepClone(o));
}
/* turn the selection by deg about the box centre */
function applyRotate(d, deg) {
  restoreTransform(d);
  const c = d.frame.c, turn = p => { const v = rotVec([p[0] - c[0], p[1] - c[1]], deg); return [c[0] + v[0], c[1] + v[1]]; };
  if (d.frame.legsOnly) { reshapeLegs(d, turn); return; }
  const turnIt = o => { const t = tensorById(o.id); [t.x, t.y] = turn([o.x, o.y]); turnTensor(t, deg); };
  if (d.alone) keepLegs(tensorById(d.orig.tensors[0].id), () => turnIt(d.orig.tensors[0]));
  else { d.orig.tensors.forEach(turnIt); turnLegs(d.tset, v => rotVec(v, deg)); }
  for (const o of d.orig.texts) {
    const x = textById(o.id);
    [x.x, x.y] = turn([o.x, o.y]);
    let r = ((((o.rot || 0) + deg) % 360) + 360) % 360;
    if (r > 180) r -= 360;
    x.rot = Math.round(r * 100) / 100;
  }
  for (const o of d.orig.boxes) boxById(o.id).pts = o.pts.map(turn);
  for (const o of d.orig.lines) { const w = lineById(o.id); w.p0 = turn(o.p0); w.p1 = turn(o.p1); }
  for (const [id, p] of d.free) freeEndAt(legById(id), turn(p));
}

/* ---------- turning / reflecting the selection as one group (sidebar Turn buttons) ---------- */
/* more than one object selected (tensors, texts, boxes; legs go with their tensors) */
function selIsGroup() { return selTensors().length + selTexts().length + selBoxes().length + selLines().length > 1; }
/* the point a group turns / reflects about: the middle of its tensor centres (so a network keeps its place and only
   its legs swing round), or of the whole selection box when no tensor is selected. With snapping on it moves to the
   nearest point that keeps objects on snap points: for flips a multiple of SNAP/2, for quarter turns also with
   x + y a multiple of SNAP. For tensors on snap points the middle of their centres already is such a point when
   the group is symmetric, so turning four times (or reflecting twice) brings everything back exactly */
function groupCentre(forTurn, free) {
  const ts = selTensors();
  const F = ts.length ? frameOf(ts.map(t => [t.x, t.y]), 0) : selectionFrame(0);
  if (!F) return null;
  let c = F.c.slice();
  if (settings.snap && !free) {
    const h = SNAP / 2;
    c = c.map(v => Math.round(v / h) * h);
    if (forTurn && Math.abs(Math.round((c[0] + c[1]) / SNAP) * SNAP - (c[0] + c[1])) > 1e-6) {
      c[0] += F.c[0] >= c[0] ? h : -h; // the nearer of the two neighbours that fit
    }
  }
  return c;
}
/* turn the whole selection by deg about its centre */
function turnSelection(deg) {
  const exact = Math.abs(deg % 90) < 1e-9;
  const c = groupCentre(true, !exact); // any other angle: about the exact middle, no snapping
  if (!c) return;
  applyRotate(transformStart({ c }), deg);
}
/* reflect the whole selection: 'h' mirrors left <-> right, 'v' up <-> down, about its centre */
function flipSelection(axis) {
  const c = groupCentre(false);
  if (!c) return;
  const d = transformStart({ c });
  const m = p => axis === 'h' ? [2 * c[0] - p[0], p[1]] : [p[0], 2 * c[1] - p[1]];
  for (const o of d.orig.tensors) {
    const t = tensorById(o.id);
    [t.x, t.y] = m([o.x, o.y]); mirrorTensor(t, axis);
  }
  turnLegs(d.tset, v => mirrorVec(v, axis));
  for (const o of d.orig.texts) {
    const x = textById(o.id);
    [x.x, x.y] = m([o.x, o.y]);
    x.rot = o.rot ? -o.rot : 0;
  }
  for (const o of d.orig.boxes) boxById(o.id).pts = o.pts.map(m);
  for (const o of d.orig.lines) { const w = lineById(o.id); w.p0 = m(o.p0); w.p1 = m(o.p1); w.bend = -o.bend; } // mirrored: bends the other way
  for (const [id, p] of d.free) freeEndAt(legById(id), m(p));
  // mirrored legs: labels change side
  for (const l of state.legs) {
    const inA = d.tset.has(l.a), inB = l.b && d.tset.has(l.b);
    if ((inA && inB) || (!l.b && (inA || d.free.has(l.id)))) l.label.off = -l.label.off;
  }
}
