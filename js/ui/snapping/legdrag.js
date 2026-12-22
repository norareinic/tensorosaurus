'use strict';
/* ---------- Dragging legs: sliding them, dragging their ends, and where these catch ----------
   Called by the pointer handlers in js/ui/canvas.js; what lines up with what in general is in snap.js */

/* ---------- what a leg's end or middle lines up with ---------- */
/* the dots of all legs but id, in area: where they end on their tensors or in the open, and their middles */
function legDots(id, area) {
  const out = { ends: [], mids: [] }, seen = p => p[0] >= area.x0 && p[0] <= area.x1 && p[1] >= area.y0 && p[1] <= area.y1;
  for (const l of state.legs) {
    const g = l.id !== id && legGeom(l);
    if (!g) continue;
    out.ends.push(...[g.p0, g.p1].filter(seen));
    out.mids.push(...[geomAt(g, 0.5).p].filter(seen));
  }
  return out;
}
/* a dragged dot of a leg lines up with any line there is, so they are all of one kind, 'dot' */
const dotLines = p => pointLines(p, ['dot', 'dot']).map(q => [q]);
/* p on the nearest of the dots within pull, else each of its coordinates on a line, or null */
function snapDot(p, lines, dots, pull) {
  const far = q => Math.hypot(q[0] - p[0], q[1] - p[1]), hit = dots.filter(q => far(q) <= pull).sort((a, b) => far(a) - far(b))[0];
  if (hit) return hit.slice();
  return dotLines(p).map((mine, i) => { const s = snapShift(mine, lines[i], 0, pull); return s === null ? null : p[i] + s; });
}
/* the point of t's outline nearest to e (on it), within pull, where it crosses one of the lines: { p, axis }, or null. A side
   running along a line does not cross it (its ends, where the corners begin, are no places to catch on) */
function snapOnOutline(t, e, lines, pull) {
  const xf = tensorXf(t), poly = localOutline(t).map(q => xf(q[0], q[1]));
  let best = null;
  poly.forEach((a, k) => {
    const n = poly.length, b = poly[(k + 1) % n], before = poly[(k + n - 1) % n], after = poly[(k + 2) % n];
    for (const i of [0, 1]) for (const { v } of lines[i]) {
      const on = (...qs) => qs.every(q => Math.abs(q[i] - v) < 1e-6);
      if (on(before, a) || on(b, after) || Math.abs(b[i] - a[i]) < 1e-9 || (v - a[i]) * (v - b[i]) > 0) continue;
      const f = (v - a[i]) / (b[i] - a[i]), p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      const far = Math.hypot(p[0] - e[0], p[1] - e[1]);
      if (far <= pull && (!best || far < best.far)) best = { p, axis: i, far };
    }
  });
  return best;
}
/* what a dragged end or middle of leg id lines up with: the centres, edges and ends of the other objects, the dots of
   the other legs (their middles only for a middle: an end can land on one, not line up with it) and its own points */
function legLines(id, own, middle) {
  const L = dragLines(new Set([id])), D = legDotsOf(L, id), pts = [...D.ends, ...(middle ? D.mids : []), ...own].map(dotLines);
  return [0, 1].map(i => [...L.theirs[i], ...pts.flatMap(q => q[i])].map(q => ({ ...q, kind: 'dot' })));
}
const legDotsOf = (L, id) => L.dots || (L.dots = legDots(id, L.area)); // read once per drag, as the lines
/* the end or middle p of leg id on a dot of another leg, or lined up (legLines), else at gridP */
function snapLegDot(p, id, own, gridP, middle = false) {
  const lines = legLines(id, own, middle), D = drag.lines.dots;
  const q = snapDot(p, lines, [...D.ends, ...D.mids], SNAP_PX / view.k).map((v, i) => v ?? gridP[i]);
  drag.guides = { lines: snapGuides(dotLines(q), lines), steps: [[], []] };
  return q;
}

/* ---------- an open leg's free end ---------- */
/* the free end p of open leg id on t, aimed from base, snapped to the grid and / or to other objects: first onto the end or middle
   of another leg, then in line with a slanted leg opposite (oppositeLines), then level with things. held (⇧): only its length
   snaps, along the nearest of the leg's own direction (held.own, if it had one) and the 15° steps, counted from t's edge */
function snapLegEnd(p, id, t, base, grid, near, held) {
  const gridP = grid ? snapEnd(p) : p, pull = SNAP_PX / view.k, v = [p[0] - base[0], p[1] - base[1]], along = u => v[0] * u[0] + v[1] * u[1];
  const opposite = near ? oppositeLines(t, id, base) : [], off = (u, q) => Math.abs((q[0] - base[0]) * u[1] - (q[1] - base[1]) * u[0]);
  let q = held || !near ? gridP : snapLegDot(p, id, [base], gridP), d = null;
  if (held) {
    const step = rotVec([1, 0], Math.round(angleOf(v) / 15) * 15), own = held.own && norm(held.own);
    d = own && along(own) >= along(step) ? own : step;
  } else if (near && ![...drag.lines.dots.ends, ...drag.lines.dots.mids].some(o => Math.hypot(o[0] - p[0], o[1] - p[1]) <= pull)) {
    const [o] = opposite.filter(k => off(k.d, p) <= pull && along(k.d) > END_SNAP).sort((k, h) => off(k.d, p) - off(h.d, p));
    d = o ? o.d : null;
  }
  const lines = near ? legLines(id, [base], false) : [[], []];
  if (d) { // along d from t's edge: to where it crosses one of the lines, else to the grid
    const e = outlineDepth(t, base) >= 1 ? leaveFrom(t, base, d) : base, s = along(d) - Math.hypot(e[0] - base[0], e[1] - base[1]), i = Math.abs(d[0]) >= Math.abs(d[1]) ? 0 : 1;
    const hits = lines.flatMap((L, k) => (Math.abs(d[k]) < 1e-9 ? [] : L.map(o => (o.v - e[k]) / d[k]))).filter(o => o >= END_SNAP && Math.abs(o - s) <= pull);
    const step = held ? Math.round(s / END_SNAP) * END_SNAP : (snapEnd([e[i] + d[i] * s])[0] - e[i]) / d[i]; // in line: an end on the grid's 6 pt, as any other
    const len = hits.sort((a, b) => Math.abs(a - s) - Math.abs(b - s))[0] ?? (grid ? Math.max(held ? END_SNAP : 1, step) : s);
    q = [e[0] + d[0] * len, e[1] + d[1] * len];
  }
  if (near) drag.guides = { lines: snapGuides(dotLines(q), lines), steps: [[], []], across: opposite.filter(o => off(o.d, q) < SNAP_SAME && (q[0] - base[0]) * o.d[0] + (q[1] - base[1]) * o.d[1] > 0).map(o => [o.p, q]) };
  return q;
}
/* the slanted legs on t, but id, whose line goes on through base (or within half a pt) on the other side: { p: their end on t, d: the way on }. Level and
   upright ones are lined up with as anything else is */
function oppositeLines(t, id, base) {
  return state.legs.filter(o => o.id !== id).flatMap(o => ['a', 'b'].filter(side => o[side] === t.id).map(side => endOn(o, side))).map(({ p, d }) => ({ p, d: [-d[0], -d[1]] }))
    .filter(({ p, d }) => Math.min(Math.abs(d[0]), Math.abs(d[1])) > 1e-3 && (base[0] - p[0]) * d[0] + (base[1] - p[1]) * d[1] > 1 && Math.abs((base[0] - p[0]) * d[1] - (base[1] - p[1]) * d[0]) < 0.5);
}

/* ---------- an end on its tensor's edge ---------- */
/* the ends on t of the legs other than l; the place on t's edge straight across its centre from p */
const legEndsOn = (t, l) => state.legs.filter(o => o !== l).flatMap(o => { const q = legGeom(o); return [o.a === t.id && q.p0, o.b === t.id && q.p1].filter(Boolean); });
const acrossFrom = (t, p) => edgePoint(t, norm([t.x - p[0], t.y - p[1]]));
/* where an end of leg l at raw on t's edge catches: { p, axis, far, lines }, or null. First of all on what is on this tensor, the
   nearest of: level with its centre or a point of own; and, to objects (near), level with its other legs' ends or straight
   across the centre from them. Then level with things further off, which may be at nearly the same height. Else where it
   points at the centre (aim: its direction, if that counts), when nearer than the place across or step, the grid's place */
function edgeCatch(l, t, raw, near, own = [], aim = null, step = null) {
  const c = [t.x, t.y], px = SNAP_PX / view.k, lines = near ? legLines(l.id, own, false) : [[], []], far = p => Math.hypot(p[0] - raw[0], p[1] - raw[1]);
  const legs = near ? legEndsOn(t, l) : [], here = [c, ...own, ...legs].map(dotLines);
  const across = legs.map(p => ({ p: acrossFrom(t, p) })).filter(q => far(q.p) <= px);
  const mid = aim && { p: leaveFrom(t, c, aim) }, midBefore = p => mid && far(mid.p) < Math.min(4, p ? far(p) : 4);
  let hit = [snapOnOutline(t, raw, [0, 1].map(i => here.flatMap(q => q[i])), px), ...across].filter(Boolean).sort((q, r) => far(q.p) - far(r.p))[0];
  if (hit && across.includes(hit) && midBefore(hit.p)) hit = mid;
  hit = hit || snapOnOutline(t, raw, lines, px) || (midBefore(step) ? mid : null);
  return hit && { p: hit.p, axis: hit.axis, far: far(hit.p), lines };
}
/* the guides of leg l's end now at p on t: along the line it is level with, if that is the catch (hit), and to the legs' ends
   it is straight across from, however it got there */
const catchGuides = (l, t, p, hit) => ({
  lines: hit ? snapGuides(dotLines(p), hit.lines).map((q, i) => (i === hit.axis ? q : [])) : [[], []], steps: [[], []],
  across: legEndsOn(t, l).filter(q => Math.hypot(...acrossFrom(t, q).map((v, i) => v - p[i])) < SNAP_SAME).map(q => [q, p]),
});
/* drag a leg's end along its tensor's edge, the other end and an open leg's free end staying. Snapping, it catches (edgeCatch) */
function dragAttach(d, m, snap, near = false) {
  const l = legById(d.id), t = tensorById(l[d.side]), g = legGeom(l), other = d.side === 'a' ? g.p1 : g.p0;
  const step = attachAt(t, m, snap), aim = l.tan ? null : norm([other[0] - t.x, other[1] - t.y]); // a curve leaves at any odd angle
  const hit = snap || near ? edgeCatch(l, t, attachAt(t, m, false), near, [other], aim, snap ? step : null) : null;
  if (near) drag.guides = catchGuides(l, t, hit ? hit.p : step, hit);
  putEnd(l, d.side, hit ? hit.p : step);
  if (!l.b) freeEndAt(l, other);
}
/* the point of t's outline for the pointer at m: on a straight side where the pointer is along it (snapping: to the
   grid, in 6 pt steps all the way to its ends); on a round edge or a corner, towards the pointer from the centre
   (snapping: 15° steps); on a hand-drawn one the nearest point */
function attachAt(t, m, snap) {
  if (t.shape === 'hand') return nearestOutlinePoint(t, m);
  let a = angleOf([m[0] - t.x, m[1] - t.y]);
  const sd = sideAt(t, edgePoint(t, [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)]));
  if (sd) {
    const s = clamp((m[0] - sd.p[0]) * sd.u[0] + (m[1] - sd.p[1]) * sd.u[1], 0, sd.len);
    return snap ? snapOnSide(t, sd, s, END_SNAP) : [sd.p[0] + sd.u[0] * s, sd.p[1] + sd.u[1] * s];
  }
  if (snap) a = (t.rot || 0) + Math.round((a - (t.rot || 0)) / 15) * 15;
  const e = edgePoint(t, [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)]);
  if (!snap || !sideAt(t, e)) return e;
  const q = nearestSide(t, m); // the 15° step would jump off this corner: the side nearest the pointer
  return snapOnSide(t, q, q.s, END_SNAP);
}

/* ---------- the leg itself ---------- */
/* sliding a leg: it moves sideways with the pointer and keeps its shape (directions and handles); its ends go along their
   tensors' edges, each on the leg's own line. A loop moves both ways, a straight link and an open leg only across; an open
   leg stays as long. It goes as far as its line still touches both tensors: a level leg on a circle down to the circle's
   lowest point. An open leg goes on from there, still pointing the same way, when the pointer goes back past the corner:
   round (null before that) + the pointer's move is then where its end is wanted, all the way round the tensor. A curved link
   between two tensors goes round corners too: slideCurve */
const SLIDE_STEP = LANE_GAP / 2; // snapping: whole half-lanes from the tensor's centre, so slid legs line up with levelled ones
function startSlide(l) {
  const g = legGeom(l);
  const ends = ['a', 'b'].filter(side => l[side]).map(side => endOn(l, side, g));
  if (l.b && l.tan && !isLoop(l)) return { mode: 'slide', curve: true, ends: ends.map(edgeEnd) };
  const across = (a, b, i) => (Math.abs(b.d[i]) < Math.abs(a.d[i]) - 1e-9 ? b : a); // the end that slides along this axis
  const ways = l.b && l.tan ? [0, 1].map(i => ({ n: i ? [0, 1] : [1, 0], ref: ends.reduce((a, b) => across(a, b, i)) }))
    : [{ n: [-ends[0].d[1], ends[0].d[0]], ref: ends[0] }];
  const [{ t, p, d }] = ends, past = !l.b && outlineDepth(t, [p[0] + 2 * d[0], p[1] + 2 * d[1]]) > -0.01; // it is already past a corner
  return { mode: 'slide', ends, ways, past, round: past ? p : null };
}
/* a curved link's end e (endOn) that is to go along its tensor's edge: with that edge (way), its place s on it, the way out there */
const edgeEnd = e => { const way = outlineWay(e.t), s = way.near(e.p); return { ...e, way, s, n: way.out(s) }; };
/* how fast end e, now at s on its edge, goes along that when the leg is moved along u; other: where the leg's other end is.
   It keeps up with the move across the way out of the tensor where the leg began (e.n), up to where the edge has turned 45°
   from there, and then goes on as far as the edge goes that way. Pushed into its tensor, it goes along the edge towards the
   other end: so a link hanging under two tensors comes up between them */
function slideRate(e, s, u, other) {
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1], p = e.way.at(s), v = e.way.dir(s), start = e.way.dir(e.s), x = dot(v, start);
  const rate = dot(u, start) * (x > Math.SQRT1_2 ? 1 / x : 2 * x) + dot(u, e.n) * dot(v, e.n), push = Math.max(0, -dot(u, e.way.out(s)));
  return rate + push * push * Math.max(0, 1 - Math.abs(rate)) * dot(v, norm([other[0] - p[0], other[1] - p[1]]));
}
/* the places of a curved link's ends along their edges when it is moved by v, round corners too; other(i, at, f): where the
   leg's end across from end i is, a share f of the way */
function walkEnds(ends, v, other) {
  const far = Math.hypot(v[0], v[1]), N = Math.ceil(far * 2), u = norm(v);
  let at = ends.map(e => e.s);
  for (let k = 0; k < N; k++) { // half a pt at a time, at the speed half-way there
    const rates = ends.map((e, i) => { const o = other(i, at, k / N), rate = s => slideRate(e, s, u, o); return rate(at[i] + rate(at[i]) * far / N / 2); });
    at = at.map((s, i) => s + rates[i] * far / N);
  }
  return at;
}
/* the way a curved link leaves end e when that is at s: as it did, but never leaning over the edge more than SLIDE_LEAN from
   straight out of it (or than it did), so that the link does not run into its tensor */
const SLIDE_LEAN = 60;
function leaveAt(e, s) {
  const lean = n => ((angleOf(e.d) - angleOf(n) + 540) % 360 + 360) % 360 - 180, max = Math.max(SLIDE_LEAN, Math.abs(lean(e.n))), n = e.way.out(s), a = lean(n);
  return Math.abs(a) <= max ? e.d : rotVec(n, clamp(a, -max, max));
}
/* slide a curved link by the pointer's move mv, from where the drag d began: walkEnds, leaveAt. snap: moved in half-lanes, as a straight leg, counted from the
   centre of the tensor whose edge runs that way (else, or on a hand-drawn one, from where it was); level with a centre it stays there */
function slideCurve(d, l, mv, snap) {
  const move = !snap ? mv : mv.map((v, i) => {
    const e = d.ends.find(q => q.t.shape !== 'hand' && Math.abs(q.way.dir(q.s)[i]) > Math.SQRT1_2), c = e ? e.p[i] - [e.t.x, e.t.y][i] : 0;
    return Math.round((c + v) / SLIDE_STEP) * SLIDE_STEP - c;
  });
  const at = walkEnds(d.ends, move, (i, s) => d.ends[1 - i].way.at(s[1 - i]));
  l.tan = d.ends.map((e, i) => leaveAt(e, at[i]));
  d.ends.forEach((e, i) => {
    const p = e.way.at(at[i]), level = snap && (move[0] || move[1]) ? snapOnOutline(e.t, p, dotLines([e.t.x, e.t.y]), SLIDE_STEP / 2) : null;
    putEnd(l, e.side, level ? level.p : p);
  });
}
/* where end e is with the leg moved by v: how far along its line from there the edge is, nearest to where it was (near);
   null when the line leaves the tensor, or the edge there jumps */
function slideSpot(e, v, near) {
  const p = [e.p[0] + v[0], e.p[1] + v[1]], S = lineCrossings(e.t, p, e.d).filter((_, i) => (i % 2 === 1) === e.out);
  const at = [...S, ...outlineOff(e, v).filter(q => Math.abs(q.off) < 1e-6).map(q => q.at)].sort((a, b) => Math.abs(a - near) - Math.abs(b - near))[0];
  return at === undefined || Math.abs(at - near) > 8 ? null : at;
}
/* the points of e's tensor's outline as seen from its leg moved by v: how far off the leg's line, and how far along it */
function outlineOff(e, v) {
  const xf = tensorXf(e.t), n = [-e.d[1], e.d[0]];
  return localOutline(e.t).map(([x, y]) => { const q = xf(x, y), w = [q[0] - e.p[0] - v[0], q[1] - e.p[1] - v[1]]; return { off: w[0] * n[0] + w[1] * n[1], at: w[0] * e.d[0] + w[1] * e.d[1] }; });
}
/* move on from shift v by up to k along n, a point at a time (an edge may jump): how far it gets and where the ends are
   then. No farther than the last point of each tensor's outline that the leg's line touches */
function slideBy(d, v, at, n, k) {
  for (const e of d.ends) {
    const c = n[1] * e.d[0] - n[0] * e.d[1], xs = Math.abs(c) < 1e-6 ? [] : outlineOff(e, v).map(q => q.off / c);
    if (xs.length) k = clamp(k, Math.min(0, ...xs), Math.max(0, ...xs));
  }
  let got = 0;
  for (let h = 1; got !== k && h > 0.01;) {
    const x = Math.abs(k - got) <= h ? k : got + Math.sign(k) * h, w = d.ends.map((e, i) => slideSpot(e, [v[0] + n[0] * x, v[1] + n[1] * x], at[i]));
    if (w.includes(null)) h /= 2; else { at = w; got = x; }
  }
  return { got, at };
}
/* the shift along n (from none) by which a slid straight leg, wanted at k, has an end where it catches as a dragged end does
   (edgeCatch): { k, hit }, or null; none where an edge stops it */
function slideCatch(d, l, n, k, snap) {
  const zero = d.ends.map(() => 0), to = x => { const r = slideBy(d, [0, 0], zero, n, x); return { got: r.got, ps: d.ends.map((e, i) => e.p.map((q, j) => q + n[j] * r.got + e.d[j] * r.at[i])) }; };
  const raw = to(k);
  if (Math.abs(raw.got - k) > 1e-6) return null;
  return d.ends.map((e, i) => {
    const hit = edgeCatch(l, e.t, raw.ps[i], true, [], snap || l.tan ? null : e.d); // with the grid, pointing at the centre is a step
    return hit && { hit, i, k: (hit.p[0] - e.p[0]) * n[0] + (hit.p[1] - e.p[1]) * n[1] };
  }).filter(q => q && Math.hypot(...to(q.k).ps[q.i].map((v, j) => v - q.hit.p[j])) < 0.1).sort((p, q) => p.hit.far - q.hit.far)[0] || null;
}
function dragSlide(d, m, snap, near = false) {
  const l = legById(d.id), mv = [m[0] - d.start[0], m[1] - d.start[1]];
  if (d.curve) { slideCurve(d, l, mv, snap); if (near) drag.guides = catchGuides(l, d.ends[0].t, legGeom(l).p0, null); return; }
  let v = [0, 0], at = d.ends.map(() => 0), hit = null, end = d.ends[0]; // hit: where it catches, with which end
  for (const { n, ref } of d.ways) {
    const c = (ref.p[0] - ref.t.x) * n[0] + (ref.p[1] - ref.t.y) * n[1]; // from the tensor's centre
    let k = mv[0] * n[0] + mv[1] * n[1];
    const on = near && d.ways.length === 1 && !d.round ? slideCatch(d, l, n, k, snap) : null;
    if (on) { k = on.k; hit = on.hit; end = d.ends[on.i]; } else if (snap) k = Math.round((c + k) / SLIDE_STEP) * SLIDE_STEP - c;
    const r = slideBy(d, v, at, n, k); // stopped by an edge: there, also between two steps
    at = r.at; v = [v[0] + n[0] * r.got, v[1] + n[1] * r.got];
    if (l.b || d.past) continue;
    const { t, p, d: u } = ref, back = mv[0] * u[0] + mv[1] * u[1] + END_SNAP; // back this far first, so that it rests at the corner
    if (back >= 0) d.round = null;
    else if (!d.round && Math.abs(k - r.got) > 1e-6) d.round = p.map((q, i) => q + u[i] * (at[0] + END_SNAP));
    if (d.round && outlineDepth(t, [d.round[0] + mv[0], d.round[1] + mv[1]]) > END_SNAP) d.round = null; // back inside: on its own side
  }
  if (d.round) {
    const { t } = d.ends[0], at2 = [d.round[0] + mv[0], d.round[1] + mv[1]];
    hit = near ? edgeCatch(l, t, attachAt(t, at2, false), true) : null;
    putEnd(l, 'a', hit ? hit.p : attachAt(t, at2, snap));
  } else d.ends.forEach((e, i) => putEnd(l, e.side, [e.p[0] + v[0] + e.d[0] * at[i], e.p[1] + v[1] + e.d[1] * at[i]]));
  if (near) drag.guides = catchGuides(l, end.t, endOn(l, end.side).p, hit);
}
/* ---------- selected links of a moved tensor ---------- */
/* the selected links from the tensors in ids (a Set), about to be moved, to one that stays: moving them (keepWay) keeps their
   direction, the end on the tensor that stays sliding along its edge. from: the moved end, len: how long the link is */
function linksToKeep(ids) {
  return selLegs().filter(l => l.b && ids.has(l.a) !== ids.has(l.b)).map(l => {
    const g = legGeom(l), side = ids.has(l.a) ? 'b' : 'a', from = side === 'b' ? g.p0 : g.p1, e = endOn(l, side, g);
    return { id: l.id, curve: !!l.tan, e: l.tan ? edgeEnd(e) : e, from, len: Math.hypot(from[0] - e.p[0], from[1] - e.p[1]) };
  });
}
/* links (linksToKeep) whose tensors are now moved by v. A straight one: its end goes to where its line meets the edge; where it
   does not any more, or the tensors have met (it would point back), the end stays at the last place it reached and the link tilts */
function keepWay(links, v) {
  for (const { id, curve, e, from, len } of links) {
    const l = legById(id);
    if (curve) {
      const [s] = walkEnds([e], v, (i, at, f) => [from[0] + v[0] * f, from[1] + v[1] * f]), out = leaveAt(e, s);
      l.tan = e.side === 'a' ? [out, l.tan[1]] : [l.tan[0], out];
      putEnd(l, e.side, e.way.at(s));
      continue;
    }
    const d = { ends: [e] }, n = norm(v), to = (x, at, k) => slideBy(d, [n[0] * x, n[1] * x], at, n, k);
    let { got, at } = to(0, [0], Math.hypot(v[0], v[1]));
    if (at[0] > len) { // past each other: back to where they met
      let step = got;
      for (got = 0, at = [0]; step > 0.001;) { step /= 2; const r = to(got, at, step); if (r.at[0] <= len) { got += r.got; at = r.at; } }
    }
    putEnd(l, e.side, e.p.map((q, i) => q + n[i] * got + e.d[i] * at[0]));
  }
}
/* where the middle of a straight leg may go: across it anywhere, along it only a quarter of its length or as far as it
   goes across; further, the curve would run past the leg's ends and make it longer */
function middleLimit(g) {
  const v = [g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]], L = Math.hypot(v[0], v[1]), u = norm(v), c = [(g.p0[0] + g.p1[0]) / 2, (g.p0[1] + g.p1[1]) / 2];
  const split = p => { const w = [p[0] - c[0], p[1] - c[1]]; return [w[0] * u[0] + w[1] * u[1], w[1] * u[0] - w[0] * u[1]]; };
  if (legHandlePoints(g).some(p => Math.abs(split(p)[1]) > 0.5)) return p => p; // not straight
  return p => {
    const [s, n] = split(p), max = Math.max(L / 4, Math.abs(n)), k = clamp(s, -max, max) - s;
    return [p[0] + k * u[0], p[1] + k * u[1]];
  };
}
