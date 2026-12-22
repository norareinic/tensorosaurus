'use strict';
/* ---------- Leg ends: where a leg meets its tensors' edges, and an open leg's free end ----------
   An end sits at a spot on its tensor's edge: atA / atB = [u, v], as fractions of the tensor's width and height from its
   centre, before turning and mirroring (like a tensor label's `at`). So it goes along when the tensor is moved, stretched
   or turned with its group.
   Below, side is 'a' or 'b' (the leg's end on that tensor), p a point on the page, d a unit direction */
function spotOf(t, p) {
  const v = toLocalVec(t, [p[0] - t.x, p[1] - t.y]);
  return [v[0] / t.w, v[1] / t.h];
}
function spotPoint(t, at) { return tensorXf(t)(at[0] * t.w, at[1] * t.h); }
/* a leg's tensors and its two ends on the page (null when a tensor is missing) */
function legEnds(l) {
  const A = tensorById(l.a), B = l.b ? tensorById(l.b) : null;
  if (!A || (l.b && !B)) return null;
  const p0 = spotPoint(A, l.atA);
  return { A, B, p0, p1: B ? spotPoint(B, l.atB) : [p0[0] + l.end[0], p0[1] + l.end[1]] };
}
/* put an end at p, a point on the edge; an open leg's free end moves with it */
function putEnd(l, side, p) { l[side === 'a' ? 'atA' : 'atB'] = spotOf(tensorById(l[side]), p); }
/* for scripts (rendering/render.js) too: put an end on the edge at the outline point nearest p, an open leg's free end
   staying where it is; and that free end at p */
function legEndAt(l, side, p) {
  const t = tensorById(l[side]);
  if (!t) return;
  const free = l.b ? null : legEnds(l).p1;
  putEnd(l, side, nearestOutlinePoint(t, p));
  if (free) freeEndAt(l, free);
}
function freeEndAt(l, p) {
  if (l.b || !tensorById(l.a)) return;
  const { p0 } = legEnds(l);
  l.end = [p[0] - p0[0], p[1] - p0[1]];
}
/* the way a leg leaves an end (unit vector) */
function endDir(l, side, g = legGeom(l)) {
  const [p, q, k] = side === 'a' ? [g.p0, g.p1, g.k && g.k[0]] : [g.p1, g.p0, g.k && g.k[1]];
  const v = k && [k[0] - p[0], k[1] - p[1]];
  return norm(v && Math.hypot(v[0], v[1]) > 1e-6 ? v : [q[0] - p[0], q[1] - p[1]]);
}
/* a leg's end on its tensor t: where it is (p), the way the leg leaves it (d), and whether that is out of the tensor */
function endOn(l, side, g = legGeom(l)) {
  const t = tensorById(l[side]), p = side === 'a' ? g.p0 : g.p1, d = endDir(l, side, g);
  return { side, t, p, d, out: outlineDepth(t, [p[0] + d[0] / 2, p[1] + d[1] / 2]) <= 0 };
}

/* ---------- finding a spot ---------- */
/* where a leg starting at q inside tensor t and going along d comes out of it */
function leaveFrom(t, q, d) {
  const s = outlineExit(t, q, d);
  return s === null ? nearestOutlinePoint(t, q) : [q[0] + d[0] * s, q[1] + d[1] * s];
}
/* where the line through p along d crosses t's edge, nearest to p: going out of t (out) or into it. The leg keeps its
   line; when that misses t, the edge point nearest p */
function edgeAlong(t, p, d, out = true) {
  if (Math.abs(outlineDepth(t, p)) < 0.01) return p.slice();
  const s = lineCrossings(t, p, d).filter((_, i) => (i % 2 === 1) === out).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
  return s === undefined ? nearestOutlinePoint(t, p) : [p[0] + d[0] * s, p[1] + d[1] * s];
}
/* the point inside its tensor a leg's end seems to come from: on the leg's own line, as near the centre as is deep
   enough inside (the centre itself, or beside it in a lane) */
function aimPoint(l, side) {
  const { t, p, d } = endOn(l, side), ao = aimOnLine(t, p, d);
  return ao ? [t.x + ao[0], t.y + ao[1]] : p;
}
/* link l straight between point qa in its tensor a and qb in its tensor b */
function aimLink(l, qa, qb) {
  const d = norm([qb[0] - qa[0], qb[1] - qa[1]]);
  clearCurve(l);
  putEnd(l, 'a', leaveFrom(tensorById(l.a), qa, d));
  putEnd(l, 'b', leaveFrom(tensorById(l.b), qb, [-d[0], -d[1]]));
  return l;
}
/* link l bent between those points (default: along its line now) by b pt at its middle, to its left when b > 0: a detour.
   Its ends go towards the bend; the curve is an ordinary hand-set one (tan, hk) */
function bendLink(l, b, [qa, qb] = [aimPoint(l, 'a'), aimPoint(l, 'b')]) {
  aimLink(l, qa, qb);
  if (!b) return l;
  const u = norm([qb[0] - qa[0], qb[1] - qa[1]]), c = [(qa[0] + qb[0]) / 2 - u[1] * b * 2, (qa[1] + qb[1]) / 2 + u[0] * b * 2];
  putEnd(l, 'a', leaveFrom(tensorById(l.a), qa, norm([c[0] - qa[0], c[1] - qa[1]])));
  putEnd(l, 'b', leaveFrom(tensorById(l.b), qb, norm([c[0] - qb[0], c[1] - qb[1]])));
  const { p0, p1 } = legEnds(l), k = p => [p[0] + 2 / 3 * (c[0] - p[0]), p[1] + 2 / 3 * (c[1] - p[1])];
  return Object.assign(l, handlesOf(p0, k(p0), k(p1), p1));
}
/* a new link's ends that have no spot yet: straight from centre to centre (bent by b), or, when it has directions (tan)
   or one end in place, out of the centre that way */
function placeLink(l, b = 0) {
  const A = tensorById(l.a), B = tensorById(l.b), ca = [A.x, A.y], cb = [B.x, B.y];
  if (!l.atA && !l.atB && !l.tan) { bendLink(l, b, [ca, cb]); return; }
  const pa = l.atA ? spotPoint(A, l.atA) : ca, pb = l.atB ? spotPoint(B, l.atB) : cb;
  if (!l.atA) putEnd(l, 'a', leaveFrom(A, ca, l.tan ? l.tan[0] : norm([pb[0] - ca[0], pb[1] - ca[1]])));
  if (!l.atB) putEnd(l, 'b', leaveFrom(B, cb, l.tan ? l.tan[1] : norm([pa[0] - cb[0], pa[1] - cb[1]])));
}
/* the `end` of a new open leg of t along d from its edge at p: LEG_OUT long (on a round tensor legs side by side end
   level with one from the middle). In the eight directions of the leg pad the length is rounded, so that with t on a
   snap point the free end is where snapEnd puts one: dragging another leg's end there, with snapping on, makes the same leg */
function newLegEnd(t, d, p = leaveFrom(t, [t.x, t.y], d)) {
  const out = q => (q[0] - t.x) * d[0] + (q[1] - t.y) * d[1], at = out(p); // how far along d, from the centre
  let to = (tensorSides(t).length ? at : out(leaveFrom(t, [t.x, t.y], d))) + LEG_OUT;
  const x = Math.abs(d[0]), y = Math.abs(d[1]), step = Math.min(x, y) < 1e-6 ? END_SNAP : Math.abs(x - y) < 1e-6 ? END_SNAP * Math.SQRT2 : 0;
  if (step) to = Math.round(to / step) * step;
  return [d[0] * (to - at), d[1] * (to - at)];
}
/* open leg l as drawn from point q in its tensor to p: it swings about q */
function swingLeg(l, q, p) {
  const d = norm([p[0] - q[0], p[1] - q[1]]), e = leaveFrom(tensorById(l.a), q, d);
  if ((p[0] - e[0]) * d[0] + (p[1] - e[1]) * d[1] < 1) return; // still inside
  putEnd(l, 'a', e);
  freeEndAt(l, p);
}

/* ---------- a tensor that changes under its legs ---------- */
/* t was stretched: its legs' spots with it, but for the rounded corners, which keep their radius: back on the edge */
function settleEnds(t) {
  for (const l of state.legs) for (const side of ['a', 'b']) if (l[side] === t.id) {
    const p = spotPoint(t, side === 'a' ? l.atA : l.atB);
    if (Math.abs(outlineDepth(t, p)) > 0.01) putEnd(l, side, nearestOutlinePoint(t, p));
  }
}
/* change() gives t another shape, or turns or mirrors it on its own: its legs stay where they are
   on the page, their ends going along them to the new edge (edgeAlong) */
const LEG_MIN = 6; // an open leg left shorter than this by it moves out instead, as long as it was
function keepLegs(t, change) {
  const legs = state.legs.filter(l => l.a === t.id || l.b === t.id).map(l => ({ l, g: legGeom(l) }));
  for (const o of legs) o.ends = ['a', 'b'].filter(side => o.l[side] === t.id).map(side => endOn(o.l, side, o.g));
  change();
  for (const { l, g, ends } of legs) {
    let k = g.k && g.k.slice(), { mid, p1 } = g;
    for (const { side, p, d, out } of ends) {
      const q = edgeAlong(t, p, d, out), by = [q[0] - p[0], q[1] - p[1]], i = side === 'a' ? 0 : 1, move = v => [v[0] + by[0], v[1] + by[1]];
      putEnd(l, side, q);
      if (!l.b && (p1[0] - q[0]) * d[0] + (p1[1] - q[1]) * d[1] < LEG_MIN) { p1 = move(p1); k = k && k.map(move); mid = mid && mid.map(move); }
      else if (k && (k[i][0] - q[0]) * d[0] + (k[i][1] - q[1]) * d[1] < 1) k[i] = [q[0] + d[0], q[1] + d[1]]; // the edge reached the handle
    }
    if (!l.b) freeEndAt(l, p1);
    if (l.hk) { const e = legEnds(l); Object.assign(l, handlesOf(e.p0, k[0], k[1], e.p1, mid)); }
  }
}
