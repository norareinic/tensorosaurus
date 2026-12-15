'use strict';
/* ---------- Box fitting: the outline of a contract box fitted round tensors (fitBox, Add to / Remove from box) ----------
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
    const A = tensorById(l.a), B = tensorById(l.b), g = legGeom(l);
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
