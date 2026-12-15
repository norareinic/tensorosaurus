'use strict';
/* ---------- Legs: where a leg runs (from its tensors' edges), its curve, handles, loops and label ---------- */
const LEG_LABEL_OFF = 24; // how far a leg label sits from its leg, pt
const LEG_LABEL_MAX_OFF = 64; // a dragged leg label goes at most this far either side
const LEG_OUT = 36; // every new open leg is 1½ grid steps long, from the tensor edge to its free end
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
    const t = id && tensorById(id);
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
