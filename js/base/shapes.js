'use strict';
/* ---------- Shape library ----------
   Every shape is described as path commands (M, L, C, Z) in local coordinates,
   centred on (0,0) (a corner: its centroid there; mid: the centroid, in w and h, where it is elsewhere). The same commands drive the editor SVG, SVG/PNG export and the PDF writer. */

const KAPPA = 0.5522847498;

function ellipseCmds(rx, ry) {
  return [['M', rx, 0],
    ['C', rx, ry * KAPPA, rx * KAPPA, ry, 0, ry],
    ['C', -rx * KAPPA, ry, -rx, ry * KAPPA, -rx, 0],
    ['C', -rx, -ry * KAPPA, -rx * KAPPA, -ry, 0, -ry],
    ['C', rx * KAPPA, -ry, rx, -ry * KAPPA, rx, 0], ['Z']];
}

/* polygon with softly rounded corners (radius r, clamped per edge) */
function roundedPolyCmds(pts, r) {
  const n = pts.length;
  if (!r) return pts.map((p, i) => [i ? 'L' : 'M', p[0], p[1]]).concat([['Z']]);
  const cmds = [];
  const corner = i => {
    const p = pts[i], a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const rr = Math.min(r, la / 2.2, lb / 2.2);
    const pa = [p[0] + (a[0] - p[0]) / la * rr, p[1] + (a[1] - p[1]) / la * rr];
    const pb = [p[0] + (b[0] - p[0]) / lb * rr, p[1] + (b[1] - p[1]) / lb * rr];
    return { p, pa, pb };
  };
  const cs = pts.map((_, i) => corner(i));
  cs.forEach((c, i) => {
    cmds.push([i ? 'L' : 'M', c.pa[0], c.pa[1]]);
    // quadratic (pa -> p -> pb) as cubic
    const c1 = [c.pa[0] + 2 / 3 * (c.p[0] - c.pa[0]), c.pa[1] + 2 / 3 * (c.p[1] - c.pa[1])];
    const c2 = [c.pb[0] + 2 / 3 * (c.p[0] - c.pb[0]), c.pb[1] + 2 / 3 * (c.p[1] - c.pb[1])];
    cmds.push(['C', c1[0], c1[1], c2[0], c2[1], c.pb[0], c.pb[1]]);
  });
  cmds.push(['Z']);
  return cmds;
}
/* a hand-drawn outline: points round the tensor's centre, stretched to w × h (without any: a circle) */
function handCmds(w, h, pts) {
  if (!Array.isArray(pts) || pts.length < 3) return ellipseCmds(w / 2, h / 2);
  const [pw, ph] = [0, 1].map(i => { const v = pts.map(p => p[i]); return Math.max(...v) - Math.min(...v) || 1; });
  return smoothClosedCmds(scalePts(pts, w / pw, h / ph));
}
const scalePts = (pts, w, h) => pts.map(p => [p[0] * w, p[1] * h]);

const SHAPES = {
  circle:   { name: 'Circle', w: 48, h: 48, ellipse: true, cmds: (w, h) => ellipseCmds(w / 2, h / 2) },
  square:   { name: 'Square', w: 48, h: 48, cmds: (w, h) => roundedPolyCmds(scalePts([[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]], w, h), Math.min(w, h) * 0.16) },
  rect:     { name: 'Rectangle', w: 72, h: 48, cmds: (w, h) => roundedPolyCmds(scalePts([[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]], w, h), Math.min(w, h) * 0.22) },
  triangle: { name: 'Isometry (triangle)', w: 60, h: 60, mid: [-1 / 6, 0], cmds: (w, h) => roundedPolyCmds(scalePts([[-.5, -.5], [.5, 0], [-.5, .5]], w, h), 1.2) },
  // a right triangle, its right angle at the bottom left; centred on its centroid, so its two straight sides are as far out as a square's
  corner:   { name: 'Corner', w: 72, h: 72, cmds: (w, h) => roundedPolyCmds(scalePts([[-1 / 3, -2 / 3], [2 / 3, 1 / 3], [-1 / 3, 1 / 3]], w, h), 1.2) },
  dot:      { name: 'Singular values (dot)', w: 27, h: 27, ellipse: true, cmds: (w, h) => ellipseCmds(w / 2, h / 2) },
  hand:     { name: 'Hand-drawn', w: 48, h: 48, cmds: handCmds }
};
const LIB_SHAPES = ['circle', 'square', 'rect', 'triangle', 'dot', 'corner']; // in the sidebars (and Hand-drawn, on the left)

/* unknown shapes (e.g. from older files) are drawn as circles */
const getShapeDef = key => SHAPES[key] || SHAPES.circle;

/* local -> world for a tensor (flip, rotate, translate) */
function tensorXf(t) {
  const a = (t.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const fx = t.fh ? -1 : 1, fy = t.fv ? -1 : 1;
  return (x, y) => { x *= fx; y *= fy; return [t.x + x * c - y * s, t.y + x * s + y * c]; };
}
/* where a tensor's label is centred: where it was dragged to (label.at, in w and h, so it turns, mirrors and stretches
   with the shape), else the shape's own middle (a triangle's centroid, not the middle of its box) */
function tensorLabelPos(t) {
  const m = t.label.at || getShapeDef(t.shape).mid;
  return m ? tensorXf(t)(m[0] * t.w, m[1] * t.h) : [t.x, t.y];
}
/* put it as near world point p as it may go: its middle stays inside the outline */
function setTensorLabelAt(t, p) {
  if (outlineDepth(t, p) < 0) p = nearestOutlinePoint(t, p);
  const v = toLocalVec(t, [p[0] - t.x, p[1] - t.y]);
  t.label.at = [v[0] / t.w, v[1] / t.h];
}
function transformCmds(cmds, f) {
  return cmds.map(cmd => {
    if (cmd[0] === 'Z') return cmd;
    const out = [cmd[0]];
    for (let i = 1; i < cmd.length; i += 2) { const p = f(cmd[i], cmd[i + 1]); out.push(p[0], p[1]); }
    return out;
  });
}
/* a tensor's outline in its own frame (no rotation or flips), and in the world */
const localCmds = t => getShapeDef(t.shape).cmds(t.w, t.h, t.pts);
const tensorCmds = t => transformCmds(localCmds(t), tensorXf(t));
function cmdsToD(cmds) {
  return cmds.map(c => c[0] + c.slice(1).map(r2).join(' ')).join('');
}

/* ---------- outline of a tensor as a polygon, for putting legs on its edge ---------- */
const outlineCache = new Map(), handKeys = new WeakMap(); // a hand-drawn outline's points -> their number, for the key
let handCount = 0;
function localOutline(t) { // flattened outline in the tensor's own frame (no rotation or flips)
  if (t.pts && !handKeys.has(t.pts)) handKeys.set(t.pts, ++handCount);
  const key = `${t.shape}|${t.w}|${t.h}|${t.pts ? handKeys.get(t.pts) : ''}`;
  let poly = outlineCache.get(key);
  if (!poly) {
    poly = [];
    let prev = null;
    for (const c of localCmds(t)) {
      if (c[0] === 'M' || c[0] === 'L') { prev = [c[1], c[2]]; poly.push(prev); }
      else if (c[0] === 'C' && prev) {
        for (let i = 1; i <= 8; i++) {
          const s = i / 8, r = 1 - s;
          poly.push([r * r * r * prev[0] + 3 * r * r * s * c[1] + 3 * r * s * s * c[3] + s * s * s * c[5],
                     r * r * r * prev[1] + 3 * r * r * s * c[2] + 3 * r * s * s * c[4] + s * s * s * c[6]]);
        }
        prev = [c[5], c[6]];
      }
    }
    if (outlineCache.size > 400) outlineCache.clear();
    outlineCache.set(key, poly);
  }
  return poly;
}
function toLocalVec(t, v) { // inverse of tensorXf without the translation
  const r = rotVec(v, -(t.rot || 0));
  return [t.fh ? -r[0] : r[0], t.fv ? -r[1] : r[1]];
}
/* where the line through world point p along unit direction d crosses the outline, as distances from p in order: into
   the shape, out of it, into it again … */
function lineCrossings(t, p, d) {
  const poly = localOutline(t), P = toLocalVec(t, [p[0] - t.x, p[1] - t.y]), D = toLocalVec(t, d), out = [];
  const off = q => (q[0] - P[0]) * D[1] - (q[1] - P[1]) * D[0], along = q => (q[0] - P[0]) * D[0] + (q[1] - P[1]) * D[1];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], oa = off(a), ob = off(b);
    if ((oa > 0) !== (ob > 0)) out.push(along(a) + (along(b) - along(a)) * oa / (oa - ob));
  });
  return out.sort((x, y) => x - y);
}
/* how far from world point p along unit direction d the ray leaves the outline for good (null: it never meets it) */
function outlineExit(t, p, d) {
  const s = lineCrossings(t, p, d).pop();
  return s === undefined || s < -1e-9 ? null : s;
}
/* how deep world point p lies inside the outline (negative: outside) */
function outlineDepth(t, p) {
  const poly = localOutline(t);
  if (poly.length < 3) return -Math.hypot(p[0] - t.x, p[1] - t.y);
  const P = toLocalVec(t, [p[0] - t.x, p[1] - t.y]);
  let inside = false, dist = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > P[1]) !== (b[1] > P[1]) && P[0] < (b[0] - a[0]) * (P[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    const e = [b[0] - a[0], b[1] - a[1]], L2 = e[0] * e[0] + e[1] * e[1] || 1;
    const u = clamp(((P[0] - a[0]) * e[0] + (P[1] - a[1]) * e[1]) / L2, 0, 1);
    dist = Math.min(dist, Math.hypot(P[0] - a[0] - u * e[0], P[1] - a[1] - u * e[1]));
  }
  return inside ? dist : -dist;
}
/* the point on the outline straight out from the centre in direction d */
function edgePoint(t, d) {
  const s = outlineExit(t, [t.x, t.y], d);
  return [t.x + d[0] * (s || 0), t.y + d[1] * (s || 0)];
}

/* the point of t's outline nearest to world point p */
function nearestOutlinePoint(t, p) {
  const poly = localOutline(t), P = toLocalVec(t, [p[0] - t.x, p[1] - t.y]);
  let best = null, bd = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j], b = poly[i], e = [b[0] - a[0], b[1] - a[1]], L2 = e[0] * e[0] + e[1] * e[1] || 1;
    const u = clamp(((P[0] - a[0]) * e[0] + (P[1] - a[1]) * e[1]) / L2, 0, 1), q = [a[0] + u * e[0], a[1] + u * e[1]];
    const d = Math.hypot(P[0] - q[0], P[1] - q[1]);
    if (d < bd) { bd = d; best = q; }
  }
  return best ? tensorXf(t)(best[0], best[1]) : [t.x, t.y];
}
/* a tensor's outline as a way to go along, s = how far along it (pt, round and round): at(s) the point there, dir(s) and
   out(s) the way on and the outward normal (over 2 pt, so that they turn smoothly), near(p) the s nearest to p */
function outlineWay(t) {
  const xf = tensorXf(t), P = localOutline(t).map(q => xf(q[0], q[1])), next = i => P[(i + 1) % P.length], S = [0];
  P.forEach((p, i) => S.push(S[i] + Math.hypot(next(i)[0] - p[0], next(i)[1] - p[1])));
  const L = S[P.length], turn = Math.sign(P.reduce((sum, p, i) => sum + p[0] * next(i)[1] - next(i)[0] * p[1], 0)) || 1;
  const at = s => {
    const x = ((s % L) + L) % L;
    let i = 0, j = P.length;
    while (j - i > 1) { const k = (i + j) >> 1; if (S[k] <= x) i = k; else j = k; }
    const f = (x - S[i]) / (S[i + 1] - S[i] || 1);
    return P[i].map((v, k) => v + (next(i)[k] - v) * f);
  };
  const dir = s => { const a = at(s - 1), b = at(s + 1); return norm([b[0] - a[0], b[1] - a[1]]); };
  const near = p => {
    let best = null;
    P.forEach((a, i) => {
      const e = [next(i)[0] - a[0], next(i)[1] - a[1]], l = S[i + 1] - S[i] || 1, f = clamp(((p[0] - a[0]) * e[0] + (p[1] - a[1]) * e[1]) / (l * l), 0, 1);
      const far = Math.hypot(a[0] + e[0] * f - p[0], a[1] + e[1] * f - p[1]);
      if (!best || far < best.far) best = { far, s: S[i] + l * f };
    });
    return best.s;
  };
  return { at, dir, out: s => { const u = dir(s); return [u[1] * turn, -u[0] * turn]; }, near };
}
/* the straight sides of a tensor's outline in world coordinates (without the rounded corners): {p, q, u, n} with u the
   unit direction p -> q and n the outward normal. Round shapes (circle, dot) have none */
function tensorSides(t) {
  const def = getShapeDef(t.shape);
  if (def.ellipse) return [];
  const xf = tensorXf(t), segs = [];
  let start = null, prev = null;
  for (const c of localCmds(t)) {
    if (c[0] === 'M') { start = prev = [c[1], c[2]]; }
    else if (c[0] === 'L') { segs.push([prev, [c[1], c[2]]]); prev = [c[1], c[2]]; }
    else if (c[0] === 'C') prev = [c[5], c[6]];
    else if (c[0] === 'Z' && prev && start) segs.push([prev, start]);
  }
  const out = [];
  for (const [a, b] of segs) {
    const p = xf(a[0], a[1]), q = xf(b[0], b[1]), len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len < 1e-6) continue;
    const u = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
    let n = [-u[1], u[0]];
    if ((p[0] + q[0]) / 2 * n[0] - t.x * n[0] + (p[1] + q[1]) / 2 * n[1] - t.y * n[1] < 0) n = [-n[0], -n[1]];
    out.push({ p, q, u, n, len });
  }
  return out;
}
/* the straight side point p lies on (within tol pt), with s = how far along it p is; null on a corner or round edge */
function sideAt(t, p, tol = 0.75) {
  let best = null;
  for (const sd of tensorSides(t)) {
    const s = (p[0] - sd.p[0]) * sd.u[0] + (p[1] - sd.p[1]) * sd.u[1];
    if (s < -tol || s > sd.len + tol) continue;
    const off = Math.abs((p[0] - sd.p[0]) * sd.n[0] + (p[1] - sd.p[1]) * sd.n[1]);
    if (off <= tol && (!best || off < best.off)) best = { ...sd, s: clamp(s, 0, sd.len), off };
  }
  return best;
}
/* a point on a straight side snapped to the grid along it: a side along x or y takes the grid's own lines (every
   step pt; so legs on different tensors line up), a slanted one steps from where the centre faces it; within the side */
function snapSideS(t, sd, s, step = SNAP) {
  const axis = Math.abs(sd.u[0]) > 1 - 1e-6 ? 0 : Math.abs(sd.u[1]) > 1 - 1e-6 ? 1 : -1;
  if (axis >= 0) {
    const v = sd.p[axis] + sd.u[axis] * s, w = Math.round(v / step) * step;
    s += (w - v) * sd.u[axis];
  } else {
    const c = (t.x - sd.p[0]) * sd.u[0] + (t.y - sd.p[1]) * sd.u[1];
    s = c + Math.round((s - c) / step) * step;
  }
  return clamp(s, 0, sd.len);
}
function snapOnSide(t, sd, s, step) {
  s = snapSideS(t, sd, s, step);
  return [sd.p[0] + sd.u[0] * s, sd.p[1] + sd.u[1] * s];
}
/* the straight side of t nearest to point p, with s = where p projects onto it (null for round shapes) */
function nearestSide(t, p) {
  let best = null;
  for (const sd of tensorSides(t)) {
    const s = clamp((p[0] - sd.p[0]) * sd.u[0] + (p[1] - sd.p[1]) * sd.u[1], 0, sd.len);
    const dist = Math.hypot(p[0] - sd.p[0] - sd.u[0] * s, p[1] - sd.p[1] - sd.u[1] * s);
    if (!best || dist < best.dist) best = { ...sd, s, dist };
  }
  return best;
}
/* the aim offset (from t's centre) of a leg that leaves side sd at s straight out (along sd.n): a point inside on
   the normal there, on the line through the centre parallel to the side when that is inside, else just inside, or where
   that is not inside either (by a sharp corner) pinned on the side itself */
function sideAim(t, sd, s) {
  const P = [sd.p[0] + sd.u[0] * s, sd.p[1] + sd.u[1] * s];
  const k = (P[0] - t.x) * sd.n[0] + (P[1] - t.y) * sd.n[1];
  let q = [P[0] - sd.n[0] * k, P[1] - sd.n[1] * k];
  if (k < 3 || outlineDepth(t, q) < 1) q = [P[0] - sd.n[0] * 3, P[1] - sd.n[1] * 3];
  if (outlineDepth(t, q) <= 0.5) q = P;
  return [q[0] - t.x, q[1] - t.y];
}

/* sidebar picture of a shape. All icons share one edge width, as thick as the circle icon's
   (a 4 pt edge on a 48 pt circle drawn 24 px wide) so they look alike. of: the size, and a hand-drawn one's points */
const ICON_EDGE = 2;
function shapeIconSVG(key, fill = 'mediumslateblue', size = 30, of = getShapeDef(key)) {
  const s = size - 6;
  let w = of.w || 36, h = of.h || 36;
  const k = s / Math.max(w, h);
  w *= k; h *= k;
  if (key === 'dot') { w = 10; h = 10; }
  const local = getShapeDef(key).cmds(w, h, of.pts); // a corner or a hand-drawn one lies off its centre
  const [cx, cy] = [2, 1].map(i => { const v = local.filter(c => c.length > 1).map(c => c[c.length - i]); return (Math.min(...v) + Math.max(...v)) / 2; });
  const cmds = transformCmds(local, (x, y) => [x - cx + size / 2, y - cy + size / 2]);
  const stroke = key === 'dot' ? '' : ` stroke="#000" stroke-width="${ICON_EDGE}" stroke-linejoin="round"`;
  const f = key === 'dot' ? '#000' : fill;
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><path d="${cmdsToD(cmds)}" fill="${f}"${stroke}/></svg>`;
}

/* ---------- contract box outlines ---------- */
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
