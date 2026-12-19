'use strict';
/* ---------- Contract boxes: making them, which tensors are inside, fitting them again ---------- */
const BOX_PAD = 14;   // room between a fitted box and the tensors in it, pt
const BOX_SW = 3;     // edge width
const BOX_DASH = [9, 6]; // for BOX_SW; scales with the edge width
function addBox(props = {}) {
  const b = Object.assign({ id: uid('b'), shape: 'round', pts: [], r: 18, color: paleOf(settings.palette[0]), stroke: BLACK, sw: BOX_SW }, props);
  state.boxes.push(b);
  return b;
}
/* a rounded rectangle box of size w x h around c */
function addRectBox(c, w = 216, h = 120) {
  const [x, y] = c;
  return addBox({ shape: 'round', r: 18, pts: [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]] });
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
/* loopIds: loops to take in with their tensors (a box leaves the others out) */
function fitBox(tids, loopIds = []) {
  const ts = tids.map(tensorById).filter(Boolean);
  const pts = ts.length ? fitOutline(ts, null, [], [], new Set(loopIds)) : null;
  return pts ? addBox({ shape: 'fit', pts }) : null;
}
/* stretch a box so that it also takes in these tensors and loops (with their tensor) */
function addToBox(bid, tids, loopIds = []) {
  const b = boxById(bid), lps = loopIds.map(legById).filter(isLoop);
  const ts = [...new Set(tids.map(tensorById).concat(lps.map(l => tensorById(l.a))).filter(Boolean))];
  if (!b || !ts.length) return;
  const inside = tensorsInBox(b), loops = loopsInBox(b);
  lps.forEach(l => loops.add(l.id));
  const pts = fitOutline(inside.concat(ts.filter(t => !inside.includes(t))), b.shape === 'round' ? roundedPolyPts(b) : b.pts, [], [], loops);
  if (pts) { b.pts = pts; b.shape = 'fit'; }
}
/* shrink a box so that these tensors (and loops) in it are left out: fitted again around the ones that stay. A tensor left
   between them would sit in a hole: the box opens on the side nearest to it and goes round it instead */
function removeFromBox(bid, tids, loopIds = []) {
  const b = boxById(bid), drop = new Set(tids);
  if (!b) return;
  const stay = tensorsInBox(b).filter(t => !drop.has(t.id));
  if (!stay.length) return;
  const loops = loopsInBox(b);
  loopIds.forEach(id => loops.delete(id)); // loops left out: the box fits round their tensor only
  let pts = fitOutline(stay, null, [], [], loops);
  const keepOut = [], lines = [];
  for (let pass = 0; pass < 3 && pts; pass++) {
    const holed = tids.map(tensorById).filter(t => t && pointInPoly([t.x, t.y], pts));
    if (!holed.length) break;
    for (const t of holed) { const c = channelOut(t, pts); keepOut.push(c.poly); lines.push(c.round); }
    pts = fitOutline(stay, null, keepOut, lines, loops);
  }
  if (pts) { b.pts = pts; b.shape = 'fit'; }
}
/* fit a box again around the tensors that are in it now */
function refitBox(bid) {
  const b = boxById(bid);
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
