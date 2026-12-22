'use strict';
/* ---------- Legs: where a leg runs (from its tensors' edges, ends.js), its curve, handles, loops and label ---------- */
const LEG_LABEL_OFF = 24; // how far a leg label sits from its leg, pt
const LEG_LABEL_MAX_OFF = 64; // a dragged leg label goes at most this far either side
const LEG_OUT = 42; // a new open leg, from the tensor edge to its free end: looks as long as the networks' links (NET_STEP), which end in edge lines
const LOOP_OUT = 36; // a loop without handles of its own reaches this far past the edge (also in saved drawings: do not change)
const DIRS = {
  n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0],
  nw: [-Math.SQRT1_2, -Math.SQRT1_2], ne: [Math.SQRT1_2, -Math.SQRT1_2],
  sw: [-Math.SQRT1_2, Math.SQRT1_2], se: [Math.SQRT1_2, Math.SQRT1_2]
};

/* drawn geometry: from edge to edge (or to the free end), straight, or as the cubic with handles k when curved; with a
   middle of its own (l.mid) in two halves that meet smoothly there: mid = [a, m, b], the middle m between its own two
   control points */
function legGeom(l) {
  const r = legEnds(l);
  if (!r) return null;
  const { A, B, p0, p1 } = r;
  if (!l.tan || !(B || l.hk)) return { p0, p1 }; // an open leg is curved only by hand (hk)
  const [u, v] = l.tan; // the handles stick out along the two directions, ~0.4 of the distance between the ends
  let k = 0.4 * Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  if (A === B) k = Math.max(k, loopReach(A, p0, p1, u, v));
  const [kA, kB] = l.hk || [k, k];
  const g = { p0, p1, k: [[p0[0] + u[0] * kA, p0[1] + u[1] * kA], [p1[0] + v[0] * kB, p1[1] + v[1] * kB]] };
  if (l.hk && l.mid) g.mid = cubicMiddle(p0, ...g.k, p1).map((p, i) => [p[0] + l.mid[i][0], p[1] + l.mid[i][1]]);
  return g;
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
/* a straight leg again: no curve, no handles or middle of its own */
function clearCurve(l) { l.tan = null; l.hk = null; l.mid = null; }
/* Handles mode: the two control points of a leg as it is drawn now (a straight leg as the same curve) */
function legHandlePoints(g) {
  if (g.k) return g.k;
  const third = (p, q) => [p[0] + (q[0] - p[0]) / 3, p[1] + (q[1] - p[1]) / 3];
  return [third(g.p0, g.p1), third(g.p1, g.p0)];
}
/* give a leg hand-set handles that draw it exactly as it is now (tan + hk) */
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
  return { tan: [n0 > 1e-9 ? [d0[0] / n0, d0[1] / n0] : along, n1 > 1e-9 ? [d1[0] / n1, d1[1] / n1] : [-along[0], -along[1]]], hk: [n0, n1],
    mid: mid && middleOff([p0, k0, k1, p1], mid) };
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
/* a handle of a leg with hand-set ones to m: the leg leaves that end towards m, and the handle ends at m */
function aimLegHandle(l, side, m, reach = 1) {
  const i = side === 'a' ? 0 : 1, g = legGeom(l), p = i ? g.p1 : g.p0, d = [m[0] - p[0], m[1] - p[1]], n = Math.hypot(d[0], d[1]);
  if (n < 1) return;
  l.tan[i] = [d[0] / n, d[1] / n]; l.hk[i] = n * reach;
}
/* move a leg's middle (half-way along its curve) to point want, its ends fixed: both handles (and a middle of its own)
   move together from k, the handle points when the reshaping began, the middle then at mid (default: as the leg is now).
   The middle of a cubic moves ¾ as far as its handles do */
function legMiddleTo(l, want, k, mid) {
  toHandles(l);
  const g = legGeom(l), own = l.mid;
  if (!k) { k = legHandlePoints(g); mid = geomAt(g, 0.5).p; }
  const [k0, k1] = k.map(p => p.map((v, i) => v + (want[i] - mid[i]) * 4 / 3));
  Object.assign(l, handlesOf(g.p0, k0, k1, g.p1), { mid: own });
}
const loopDir = (u, v) => { const s = [u[0] + v[0], u[1] + v[1]], n = Math.hypot(s[0], s[1]); return n < 1e-6 ? null : { m: [s[0] / n, s[1] / n], n }; };
/* handle length for a loop from p0 (leaving along u) to p1 (along v) on tensor A: its tip, half-way along the
   curve, lands LOOP_OUT past A's edge in the direction the loop points */
function loopReach(A, p0, p1, u, v) {
  const o = loopDir(u, v);
  if (!o) return LOOP_OUT;
  const e = outlineExit(A, [A.x, A.y], o.m) || 0;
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

const turnRad = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
const angleFrom = (f, v) => Math.atan2(f[0] * v[1] - f[1] * v[0], f[0] * v[0] + f[1] * v[1]); // from f to v, radians
