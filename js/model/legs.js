'use strict';
/* ---------- Legs: where a leg runs (from its tensors' edges), its curve, handles, loops and label ---------- */
const LEG_LABEL_OFF = 24; // how far a leg label sits from its leg, pt
const LEG_LABEL_MAX_OFF = 64; // a dragged leg label goes at most this far either side
const LEG_OUT = 42; // a new open leg, from the tensor edge to its free end: looks as long as the networks' links (NET_STEP), which end in edge lines
const LOOP_OUT = 36; // a loop without handles of its own reaches this far past the edge (also in saved drawings: do not change)
const DIRS = {
  n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0],
  nw: [-Math.SQRT1_2, -Math.SQRT1_2], ne: [Math.SQRT1_2, -Math.SQRT1_2],
  sw: [-Math.SQRT1_2, Math.SQRT1_2], se: [Math.SQRT1_2, Math.SQRT1_2]
};
/* the `end` of a new open leg of t along the unit vector d, from its aim (aoA): where it leaves the real outline (rounded
   corners too), then LEG_OUT more. In the eight directions of the leg pad the length is rounded, so that with t on a
   snap point the free end is where snapEnd puts one: dragging another leg's end there, with snapping on, makes the same leg */
function newLegEnd(t, d, aim = [0, 0]) {
  const at = tensorSides(t).length ? aim : [0, 0]; // on a round tensor legs side by side end level, as from its middle
  const s = isAnchor(t) ? 0 : outlineExit(t, [t.x + at[0], t.y + at[1]], d);
  let len = (s == null ? shapeExtent(t, d) : s) + LEG_OUT;
  const x = Math.abs(d[0]), y = Math.abs(d[1]), step = Math.min(x, y) < 1e-6 ? END_SNAP : Math.abs(x - y) < 1e-6 ? END_SNAP * Math.SQRT2 : 0;
  if (step) { const from = aim[0] * d[0] + aim[1] * d[1]; len = Math.round((from + len) / step) * step - from; }
  return [d[0] * len, d[1] * len];
}

/* aim points of a leg (tensor centre + offset, or the free end), its bend control point, and the points each end
   leaves towards (ta from A, tb from B) */
function legAims(l) {
  const A = tensorById(l.a);
  if (!A) return null;
  const q0 = [A.x + l.aoA[0], A.y + l.aoA[1]];
  let B = null, q1;
  if (l.b) {
    B = tensorById(l.b);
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
/* drawn geometry: from edge to edge (or to the free end), through c when bent, as the cubic with handles k when
   curved; with a middle of its own (l.mid) in two halves that meet smoothly there: mid = [a, m, b], the middle m
   between its own two control points */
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
    const g = { p0, p1, c: null, k: [[p0[0] + u[0] * kA, p0[1] + u[1] * kA], [p1[0] + v[0] * kB, p1[1] + v[1] * kB]] };
    if (l.hk && l.mid) g.mid = cubicMiddle(p0, ...g.k, p1).map((p, i) => [p[0] + l.mid[i][0], p[1] + l.mid[i][1]]);
    return g;
  }
  return { p0, p1, c: r.c };
}
/* the middle (t = 0.5) of a cubic, between the control points of the two halves it falls into there */
function cubicMiddle(p0, k0, k1, p1) {
  const at = (...w) => [0, 1].map(i => (w[0] * p0[i] + w[1] * k0[i] + w[2] * k1[i] + w[3] * p1[i]) / 8);
  return [at(2, 4, 2, 0), at(1, 3, 3, 1), at(0, 2, 4, 2)];
}
/* a middle of its own (mid: [a, m, b] as drawn) as a leg stores it: how far from where its cubic has them */
const middleOff = (B, mid) => cubicMiddle(...B).map((p, i) => [mid[i][0] - p[0], mid[i][1] - p[1]]);
/* a leg's geometry as cubics: one, or its two halves when it has a middle of its own */
function legCubics(g) {
  return g.mid ? legHalves(g) : [[g.p0, ...legHandlePoints(g), g.p1]];
}
/* the two halves of a leg, whose control points are the dots of Handles mode. A half's outer one is half-way to the
   end's handle, as when one cubic is cut in two */
function legHalves(g) {
  const k = legHandlePoints(g), [a, m, b] = g.mid || cubicMiddle(g.p0, ...k, g.p1);
  const half = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  return [[g.p0, half(g.p0, k[0]), a, m], [m, b, half(g.p1, k[1]), g.p1]];
}
/* the piece of a leg from t0 to t1, as hand-set handles that draw it exactly (with a middle where its halves meet,
   when that is in the piece), and its ends */
function legPiece(g, t0, t1) {
  const C = legCubics(g);
  let q;
  if (C.length === 1) q = [subCubic(C[0], t0, t1)];
  else if (t1 <= 0.5) q = [subCubic(C[0], 2 * t0, 2 * t1)];
  else if (t0 >= 0.5) q = [subCubic(C[1], 2 * t0 - 1, 2 * t1 - 1)];
  else q = [subCubic(C[0], 2 * t0, 1), subCubic(C[1], 0, 2 * t1 - 1)];
  const [p0, k0] = q[0], [, , k1, p1] = q[q.length - 1];
  if (q.length === 1) return { p0, p1, shape: handlesOf(p0, k0, k1, p1) };
  const twice = (p, c) => [2 * c[0] - p[0], 2 * c[1] - p[1]];
  return { p0, p1, shape: handlesOf(p0, twice(p0, k0), twice(p1, k1), p1, [q[0][2], q[0][3], q[1][1]]) };
}
/* a straight leg again: no bend, no curve, no handles or middle of its own */
function clearCurve(l) { l.bend = 0; l.tan = null; l.hk = null; l.mid = null; }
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
  Object.assign(l, handlesOf(g.p0, ...legHandlePoints(g), g.p1));
}
/* hand-set handles (tan, hk) for a curve from p0 to p1 with handle points k0, k1 (a handle on its end: along the
   line between the ends); mid: a middle of its own, as legGeom's */
function handlesOf(p0, k0, k1, p1, mid = null) {
  const along = norm([p1[0] - p0[0], p1[1] - p0[1]]), d0 = [k0[0] - p0[0], k0[1] - p0[1]], d1 = [k1[0] - p1[0], k1[1] - p1[1]];
  const n0 = Math.hypot(d0[0], d0[1]), n1 = Math.hypot(d1[0], d1[1]);
  return { tan: [n0 > 1e-9 ? [d0[0] / n0, d0[1] / n0] : along, n1 > 1e-9 ? [d1[0] / n1, d1[1] / n1] : [-along[0], -along[1]]], hk: [n0, n1], bend: 0,
    mid: mid && middleOff([p0, k0, k1, p1], mid) };
}
/* pin a leg's ends on its tensors' edges where they are now (hand-set handles first, so its shape stays): then
   reshaping it (the middle handle) no longer slides them round the edge. Anchor points are fixed already */
function pinLegEnds(l) {
  toHandles(l);
  const g = legGeom(l);
  if (!g) return;
  for (const [id, key, p] of [[l.a, 'aoA', g.p0], [l.b, 'aoB', g.p1]]) {
    const t = id && tensorById(id);
    if (!t || isAnchor(t)) continue;
    const v = [p[0] - t.x, p[1] - t.y];
    if (Math.hypot(v[0], v[1]) < 1e-6) continue;
    // an open leg's free end is kept relative to its aim point: it stays where it is
    if (key === 'aoA' && !l.b) l.end = [l.end[0] - (v[0] - l.aoA[0]), l.end[1] - (v[1] - l.aoA[1])];
    l[key] = v;
  }
}
/* drag a handle ('a': at the tensor end, 'b': at the other end) to point m: it shapes its own half of the leg, the
   middle (which the leg now has for itself) and the other half stay. reach 2: m is the half's own control point,
   half-way to the handle */
function setLegHandle(l, side, m, reach = 1) {
  toHandles(l);
  const g0 = legGeom(l);
  if (!g0) return;
  const mid = g0.mid || cubicMiddle(g0.p0, ...g0.k, g0.p1);
  aimLegHandle(l, side, m, reach);
  const g = legGeom(l);
  l.mid = middleOff([g.p0, ...g.k, g.p1], mid);
}
/* drag a handle of the middle (its control point on side 'a' or 'b') to point p: the one across turns along, its length
   kept, so the leg stays smooth there; the middle itself and the ends stay */
function setMiddleHandle(l, side, p) {
  toHandles(l);
  const g = legGeom(l);
  if (!g) return;
  const B = [g.p0, ...g.k, g.p1], mid = (g.mid || cubicMiddle(...B)).slice(), m = mid[1], i = side === 'a' ? 0 : 2;
  const v = [m[0] - p[0], m[1] - p[1]];
  if (Math.hypot(v[0], v[1]) < 1) return;
  const d = norm(v), n = Math.hypot(mid[2 - i][0] - m[0], mid[2 - i][1] - m[1]);
  mid[i] = p; mid[2 - i] = [m[0] + d[0] * n, m[1] + d[1] * n];
  l.mid = middleOff(B, mid);
}
/* a handle of a leg with hand-set ones to m: the leg leaves that end towards m, and the handle ends at m. An end
   that is not pinned leaves its tensor on the line from its aim point (the centre, or its lane) towards m, so aim at
   m from there first; then the end sits on that line and the handle reaches m */
function aimLegHandle(l, side, m, reach = 1) {
  const i = side === 'a' ? 0 : 1, r = legAims(l);
  if (!r) return;
  const q = i ? r.q1 : r.q0, d0 = [m[0] - q[0], m[1] - q[1]], n0 = Math.hypot(d0[0], d0[1]);
  if (n0 > 1e-9) l.tan[i] = [d0[0] / n0, d0[1] / n0];
  const g = legGeom(l), p = i ? g.p1 : g.p0, d = [m[0] - p[0], m[1] - p[1]], n = Math.hypot(d[0], d[1]);
  if (n < 1) return;
  l.tan[i] = [d[0] / n, d[1] / n]; l.hk[i] = n * reach;
}
/* move a leg's middle (half-way along its curve) to point want, its ends pinned: both handles (and a middle of
   its own) move together from k, the handle points when the reshaping began (the middle then at mid; the middle
   handle's drag keeps them from its start). Without k: pinned here, from the leg as it is now (scripts). The middle of a cubic moves ¾ as far as its
   handles do, and an end on a tensor may slide round the edge as its direction changes, so correct a few times */
function legMiddleTo(l, want, k, mid) {
  if (!k) {
    pinLegEnds(l);
    const g = legGeom(l);
    k = legHandlePoints(g); mid = geomAt(g, 0.5).p;
  }
  let dx = (want[0] - mid[0]) * 4 / 3, dy = (want[1] - mid[1]) * 4 / 3;
  for (let i = 0; i < 6; i++) {
    aimLegHandle(l, 'a', [k[0][0] + dx, k[0][1] + dy]);
    aimLegHandle(l, 'b', [k[1][0] + dx, k[1][1] + dy]);
    const now = geomAt(legGeom(l), 0.5).p, ex = want[0] - now[0], ey = want[1] - now[1];
    if (Math.hypot(ex, ey) < 0.05) break;
    dx += ex * 4 / 3; dy += ey * 4 / 3;
  }
}
/* for scripts (rendering/render.js), points in world coordinates: where leg l meets its tensor ('a' or 'b' end),
   pinned on the edge at the outline point nearest p (an open leg's free end stays where it is); an open leg's free end */
function legEndAt(l, side, p) {
  const t = tensorById(side === 'b' ? l.b : l.a), key = side === 'b' ? 'aoB' : 'aoA';
  if (!t) return;
  const q = nearestOutlinePoint(t, p), ao = [q[0] - t.x, q[1] - t.y];
  if (key === 'aoA' && !l.b) l.end = [l.end[0] - (ao[0] - l.aoA[0]), l.end[1] - (ao[1] - l.aoA[1])];
  l[key] = ao;
}
function freeEndAt(l, p) {
  const A = tensorById(l.a);
  if (A && !l.b) l.end = [p[0] - A.x - l.aoA[0], p[1] - A.y - l.aoA[1]];
}
const loopDir = (u, v) => { const s = [u[0] + v[0], u[1] + v[1]], n = Math.hypot(s[0], s[1]); return n < 1e-6 ? null : { m: [s[0] / n, s[1] / n], n }; };
/* handle length for a loop from p0 (leaving along u) to p1 (along v) on tensor A: its tip, half-way along the
   curve, lands LOOP_OUT past A's edge in the direction the loop points */
function loopReach(A, p0, p1, u, v) {
  const o = loopDir(u, v);
  if (!o) return LOOP_OUT;
  const e = isAnchor(A) ? 0 : (outlineExit(A, [A.x, A.y], o.m) || 0);
  const mid = ((p0[0] + p1[0]) / 2 - A.x) * o.m[0] + ((p0[1] + p1[1]) / 2 - A.y) * o.m[1];
  return Math.max(LANE_GAP, (e + LOOP_OUT - mid) / (0.75 * o.n / 2)); // the tip is mid + ¾ k (u + v) / 2
}
function geomAt(g, t) {
  if (g.mid) { const C = legCubics(g)[t < 0.5 ? 0 : 1], s = t < 0.5 ? 2 * t : 2 * t - 1; return { p: cubicAt(...C, s), d: norm(cubicTan(...C, s)) }; }
  if (g.k) return { p: cubicAt(g.p0, g.k[0], g.k[1], g.p1, t), d: norm(cubicTan(g.p0, g.k[0], g.k[1], g.p1, t)) };
  if (g.c) return { p: quadAt(g.p0, g.c, g.p1, t), d: norm(quadTan(g.p0, g.c, g.p1, t)) };
  return { p: [g.p0[0] + (g.p1[0] - g.p0[0]) * t, g.p0[1] + (g.p1[1] - g.p0[1]) * t], d: norm([g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]]) };
}
/* the "reading side" normal: points upward, or right for vertical lines. Within 1e-3 (0.06°) of vertical counts as
   vertical: saving rounds a curve's handles (saveDoc), and a leg upright to 1e-6 must not swap its label's side */
function labelNormal(d) {
  let n = [-d[1], d[0]];
  if (n[1] > 1e-3 || (Math.abs(n[1]) <= 1e-3 && n[0] < 0)) n = [-n[0], -n[1]];
  return n;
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
const legPoly = (l, n = 32) => { const g = legGeom(l); return g ? Array.from({ length: n + 1 }, (_, i) => geomAt(g, i / n).p) : []; };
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
/* open legs (id -> visible length): the free end along the leg's own direction so it is that long again, from
   wherever its tensor's edge is now (a resized tensor does not swallow its legs) */
function keepOpenLegLengths(lens) {
  for (const [id, len] of lens || []) {
    const l = legById(id), g = l && legGeom(l);
    if (!g) continue;
    // how far the end is past the edge along the leg (negative once the tensor has grown over it)
    const d = norm(l.end), now = (g.p1[0] - g.p0[0]) * d[0] + (g.p1[1] - g.p0[1]) * d[1];
    l.end = [l.end[0] + d[0] * (len - now), l.end[1] + d[1] * (len - now)];
  }
}

/* ---------- leg style: copied from one leg and put on others (Copy style / Paste style, ⌘C / ⌘V) ----------
   The look (colour, width, dashes, label size, colour and place), the curve and where the ends sit, all relative to
   the leg itself, so they fit a leg of any length, turned any way: the curve against the line between its aim points
   (bend and handle lengths as fractions of its length, directions as angles off it), each end against its tensor's
   centre line (towards the other tensor, an open leg's free end, or the way a loop points). Loops take the shape of
   loops only (lengths in their tensor's size), other legs of other legs; the look goes on every leg. From one open
   leg to another everything goes over as it is on the page (openShape): on the same tensor it makes an identical leg */
const turnRad = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
const angleFrom = (f, v) => Math.atan2(f[0] * v[1] - f[1] * v[0], f[0] * v[0] + f[1] * v[1]); // from f to v, radians
/* a leg's own frame: fA / fB the centre lines its ends are measured against, ua / ub what its curve's directions are
   measured against at each end, len what its lengths are measured in, u the way it runs (from a to b) */
function legFrame(l) {
  const r = legAims(l);
  if (!r) return null;
  const { A, B, q0, q1 } = r;
  if (isLoop(l)) {
    const o = loopDir(l.tan[0], l.tan[1]), m = o ? o.m : [0, -1];
    return { fA: m, fB: m, ua: m, ub: m, len: isAnchor(A) ? 8 : (A.w + A.h) / 2, u: m };
  }
  const d = [q1[0] - q0[0], q1[1] - q0[1]], u = norm(d), to = B ? [B.x - A.x, B.y - A.y] : [q1[0] - A.x, q1[1] - A.y];
  const fA = Math.hypot(to[0], to[1]) > 1e-9 ? norm(to) : u;
  return { fA, fB: [-fA[0], -fA[1]], ua: u, ub: [-u[0], -u[1]], len: Math.max(1, Math.hypot(d[0], d[1])), u };
}
/* where an end sits on tensor t (aim offset ao), against centre line f: automatic, a lane (offset along and across
   f, pt), or pinned on the edge (angle off f; on a straight side that f also meets: how far along it from there, as
   a fraction of the side, measured the same way round) */
function endStyle(t, ao, f) {
  if (!t || isAnchor(t) || (!ao[0] && !ao[1])) return { kind: 'auto' };
  const n = [-f[1], f[0]];
  if (outlineDepth(t, [t.x + ao[0], t.y + ao[1]]) > 0.5) return { kind: 'lane', v: [ao[0] * f[0] + ao[1] * f[1], ao[0] * n[0] + ao[1] * n[1]] };
  const p = edgePoint(t, norm(ao)), e = { kind: 'edge', a: angleFrom(f, norm(ao)), side: null };
  const sd = sideAt(t, p), sc = sideAt(t, edgePoint(t, f));
  if (sd && sc && Math.hypot(sd.p[0] - sc.p[0], sd.p[1] - sc.p[1]) < 1e-6 && Math.hypot(sd.u[0] - sc.u[0], sd.u[1] - sc.u[1]) < 1e-6) {
    e.side = (sd.s - sc.s) * (Math.sign(sd.u[0] * n[0] + sd.u[1] * n[1]) || 1) / sd.len;
  }
  return e;
}
/* the aim offset for end style e on tensor t with centre line f (a lane that does not fit inside: automatic) */
function endAo(t, e, f) {
  if (!t || isAnchor(t) || e.kind === 'auto') return [0, 0];
  const n = [-f[1], f[0]];
  if (e.kind === 'lane') {
    const ao = [f[0] * e.v[0] + n[0] * e.v[1], f[1] * e.v[0] + n[1] * e.v[1]];
    return outlineDepth(t, [t.x + ao[0], t.y + ao[1]]) > 0.5 ? ao : [0, 0];
  }
  const sc = e.side == null ? null : sideAt(t, edgePoint(t, f));
  let p;
  if (sc) {
    const s = clamp(sc.s + e.side * (Math.sign(sc.u[0] * n[0] + sc.u[1] * n[1]) || 1) * sc.len, 0, sc.len);
    p = [sc.p[0] + sc.u[0] * s, sc.p[1] + sc.u[1] * s];
  } else p = edgePoint(t, turnRad(f, e.a));
  return [p[0] - t.x, p[1] - t.y];
}
/* an open leg's shape as it is: how its end on the tensor is placed (endStyle's kind), its offsets and curve, and v,
   the way from there to its free end */
function openShape(l, kind) {
  const g = legGeom(l);
  return deepClone({ kind, aoA: l.aoA, end: l.end, bend: l.bend, tan: l.tan, hk: l.hk, mid: l.mid, v: [g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]] });
}
/* put shape s (openShape) on open leg l: it leaves its tensor in the same direction from the centre (a lane that does
   not fit inside: from the centre itself) and is as long from the edge, whatever the tensor's size */
function applyOpenShape(l, { kind, aoA, v, ...curve }) {
  const t = tensorById(l.a);
  let ao = [0, 0];
  if (kind === 'edge' && !isAnchor(t)) { const p = edgePoint(t, norm(aoA)); ao = [p[0] - t.x, p[1] - t.y]; }
  else if (kind === 'lane' && outlineDepth(t, [t.x + aoA[0], t.y + aoA[1]]) > 0.5) ao = aoA.slice();
  Object.assign(l, deepClone(curve), { aoA: ao });
  const g = legGeom(l);
  l.end = [l.end[0] + v[0] - (g.p1[0] - g.p0[0]), l.end[1] + v[1] - (g.p1[1] - g.p0[1])];
}
/* everything Paste style puts on a leg, from leg l */
function legStyle(l) {
  const F = legFrame(l);
  if (!F) return null;
  const A = tensorById(l.a), B = l.b ? tensorById(l.b) : null, endA = endStyle(A, l.aoA, F.fA);
  return {
    look: { color: l.color, sw: l.sw, dash: l.dash, label: { size: l.label.size, color: l.label.color, italic: l.label.italic, font: l.label.font, t: l.label.t, off: l.label.off } },
    loop: isLoop(l), open: l.b ? null : openShape(l, endA.kind), u: F.u,
    ends: [endA, B ? endStyle(B, l.aoB, F.fB) : null],
    bend: (l.bend || 0) / F.len,
    tan: l.tan ? [angleFrom(F.ua, l.tan[0]), angleFrom(F.ub, l.tan[1])] : null,
    hk: l.hk ? l.hk.map(k => k / F.len) : null,
    mid: l.hk && l.mid ? l.mid.map(v => [(v[0] * F.ua[0] + v[1] * F.ua[1]) / F.len, (F.ua[0] * v[1] - F.ua[1] * v[0]) / F.len]) : null // along and across
  };
}
/* put style s (legStyle) on leg l. Two links: end goes to the end that leaves the same way (a link running the other
   way round is matched end to end as if turned half round, so its bend changes side). Two open legs: the
   whole shape, length and direction too; an open leg keeps those with a link's style, and a link's far end stays as it is when the style came from an open leg */
function applyLegStyle(l, s) {
  Object.assign(l, { color: s.look.color, sw: s.look.sw, dash: s.look.dash });
  Object.assign(l.label, s.look.label);
  if (s.loop !== isLoop(l)) return;
  if (s.open && !l.b) { applyOpenShape(l, s.open); return; }
  let { ends, tan, hk, mid, bend } = s;
  const F0 = legFrame(l);
  if (!F0) return;
  if (l.b && !s.open && !s.loop && F0.u[0] * s.u[0] + F0.u[1] * s.u[1] < 0) {
    ends = [ends[1], ends[0]]; tan = tan && [tan[1], tan[0]]; hk = hk && [hk[1], hk[0]]; bend = -bend;
    mid = mid && [mid[2], mid[1], mid[0]].map(v => [-v[0], -v[1]]);
  }
  l.aoA = endAo(tensorById(l.a), ends[0], F0.fA);
  if (l.b && ends[1]) l.aoB = endAo(tensorById(l.b), ends[1], F0.fB);
  const F = legFrame(l);
  l.bend = bend * F.len;
  l.hk = tan && hk ? hk.map(k => k * F.len) : null;
  l.mid = l.hk && mid ? mid.map(([x, y]) => [(F.ua[0] * x - F.ua[1] * y) * F.len, (F.ua[1] * x + F.ua[0] * y) * F.len]) : null;
  l.tan = tan && (l.b || l.hk) ? [turnRad(F.ua, tan[0]), turnRad(F.ub, tan[1])] : null; // an open leg is curved only by hand
}
