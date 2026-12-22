'use strict';
/* ---------- Smart snapping: lining up what is dragged with the other objects (a leg's ends and middle: legdrag.js) ----------
   Objects line up by lines, x values ([0]) and y values ([1]) apart: { v, lo, hi, kind, map }, at v, reaching from lo to
   hi along the other axis. Only lines of one kind line up: 'mid' (centres; the ends of open legs and free lines, across
   their direction: an upright leg's x), 'end' (the ends of open legs along their direction) and 'edge' (outer edges;
   the ends of free lines along their direction). map: a resize takes it through the selection box's map */
const SNAP_SAME = 0.05; // lines this close (pt) count as lined up

/* the kinds of the end of a line going in direction d; both along it when it goes at 45° */
const endKinds = (d, along) => [0, 1].map(i => Math.abs(d[i]) > Math.abs(d[1 - i]) - SNAP_SAME ? along : 'mid');
function pointLines(p, kinds, map = [true, true]) {
  return [0, 1].map(i => ({ v: p[i], lo: p[1 - i], hi: p[1 - i], kind: kinds[i], map: map[i] }));
}
/* the lines of the objects in moving (a Set of ids; open legs go with their tensors), or of all others touching area */
function snapLines(moving, own, area = null) {
  const out = [[], []];
  const seen = b => !area || (b.x1 >= area.x0 && b.x0 <= area.x1 && b.y1 >= area.y0 && b.y0 <= area.y1);
  const point = (p, kinds, map) => {
    if (seen({ x0: p[0], x1: p[0], y0: p[1], y1: p[1] })) pointLines(p, kinds, map).forEach((q, i) => out[i].push(q));
  };
  const box = (b, c, map, edgeMap) => {
    if (!seen(b)) return;
    pointLines(c, ['mid', 'mid'], [map, map]).forEach((q, i) => out[i].push(q));
    for (const v of [b.x0, b.x1]) out[0].push({ v, lo: b.y0, hi: b.y1, kind: 'edge', map: edgeMap });
    for (const v of [b.y0, b.y1]) out[1].push({ v, lo: b.x0, hi: b.x1, kind: 'edge', map: edgeMap });
  };
  for (const t of state.tensors) if (moving.has(t.id) === own) box(tensorBox(t), [t.x, t.y], true, (t.rot || 0) % 90 === 0);
  for (const x of state.texts) if (moving.has(x.id) === own) {
    const b = textWorldBox(x);
    box(b, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], false, false); // a resize changes its font size, not its box
  }
  for (const l of state.legs) {
    if (l.b || (moving.has(l.a) || moving.has(l.id)) !== own) continue;
    const g = legGeom(l);
    if (!g) continue;
    const d = [g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]];
    // a leg going with its resized tensor keeps its length, so its end is on the box's map only straight across
    point(g.p1, endKinds(d, 'end'), d.map(v => moving.has(l.id) || Math.abs(v) < SNAP_SAME));
  }
  for (const w of state.lines) if (moving.has(w.id) === own) {
    const kinds = endKinds([w.p1[0] - w.p0[0], w.p1[1] - w.p0[1]], 'edge');
    point(w.p0, kinds); point(w.p1, kinds);
  }
  return out;
}

/* the centre p of tensor id on the nearest leg within pull that is not its own: at the leg's middle or where it lines up with
   something, the nearest of these within pull, else anywhere along it; lineUp(q): the x and y (or null) at which it does, near q.
   Along a level or upright leg that coordinate is null, free to line up as ever. null: no leg near */
function snapOnLeg(p, id, pull, lineUp) {
  const far = q => Math.hypot(q[0] - p[0], q[1] - p[1]);
  let best = null;
  for (const l of state.legs) {
    const g = l.a !== id && l.b !== id && legGeom(l);
    if (!g) continue;
    let t = projectOnGeom(g, p);
    if (g.k) for (let h = 0.005; h > 1e-6; h /= 2) t = [t, clamp(t - h, 0, 1), clamp(t + h, 0, 1)].sort((a, b) => far(geomAt(g, a).p) - far(geomAt(g, b).p))[0]; // a curve: found in steps
    const q = geomAt(g, t).p;
    if (far(q) <= pull && (!best || far(q) < far(best.q))) best = { q, g };
  }
  if (!best) return null;
  const { q, g } = best, mid = geomAt(g, 0.5).p, free = [0, 1].map(i => !g.k && Math.abs(g.p1[1 - i] - g.p0[1 - i]) < SNAP_SAME);
  if (free.some(Boolean)) return far(mid) <= pull ? mid : q.map((v, i) => (free[i] ? null : v));
  const spots = [mid, ...lineUp(q).flatMap((v, i) => (v === null ? [] : legCrossings(g, i, v)))], from = s => Math.hypot(s[0] - q[0], s[1] - q[1]);
  return spots.filter(s => from(s) <= pull).sort((a, b) => from(a) - from(b))[0] || q;
}
/* the points of a leg where its x (i = 0) or y (1) is v */
function legCrossings(g, i, v) {
  const at = t => geomAt(g, t).p[i] - v, N = 64, out = [];
  for (let k = 0; k < N; k++) {
    let a = k / N, b = (k + 1) / N;
    if ((at(a) < 0) === (at(b) < 0)) continue;
    for (let n = 0; n < 30; n++) { const c = (a + b) / 2; if ((at(a) < 0) === (at(c) < 0)) a = c; else b = c; }
    out.push(geomAt(g, b).p);
  }
  return out;
}

/* the best of the snaps { s, key, grid, alone } within pull of at, or null: the one lining up the most lines (keys),
   then one on the grid, then the nearest. One without `alone` needs another line to agree with it */
function pickSnap(snaps, at, pull) {
  const groups = [];
  for (const c of snaps.filter(q => Math.abs(q.s - at) <= pull).sort((a, b) => a.s - b.s)) {
    let g = groups[groups.length - 1];
    if (!g || c.s - g.s > SNAP_SAME) groups.push(g = { s: c.s, keys: new Set(), grid: false, alone: false });
    g.keys.add(c.key);
    g.grid = g.grid || c.grid; g.alone = g.alone || c.alone;
  }
  const best = groups.filter(g => g.alone || g.keys.size > 1)
    .sort((a, b) => b.keys.size - a.keys.size || b.grid - a.grid || Math.abs(a.s - at) - Math.abs(b.s - at))[0];
  return best ? best.s : null;
}
const lineKey = q => q.kind + r2(q.v);
/* one of each line: those at the same place do not count twice */
const distinctLines = lines => [...new Map(lines.map(q => [lineKey(q), q])).values()];
const onGrid = v => Math.abs(v - snapV(v)) < SNAP_SAME;

/* moving by d along one axis: the move near it that lines up the most, or null */
function snapShift(mine, theirs, d, pull) {
  const T = distinctLines(theirs);
  return pickSnap(distinctLines(mine).flatMap(m => T.filter(t => t.kind === m.kind)
    .map(t => ({ s: t.v - m.v, key: lineKey(m), grid: onGrid(t.v), alone: true }))), d, pull);
}

/* resizing along one axis, held at a: the snaps for pickSnap, s = how far the handle is from there (len at the start).
   side: the way the handle lies (0: not along this axis). On its own only the outermost line on that side counts, the
   ones between only together. Equal steps too: a row of mine as far apart as a row of theirs */
function stretchSnaps(mine, theirs, a, side, len) {
  const M = distinctLines(mine.filter(q => q.map)), T = distinctLines(theirs), out = [];
  for (const m of M) {
    if (Math.abs(m.v - a) < 1) continue;
    const same = M.filter(q => q.kind === m.kind);
    const alone = side !== 0 && same.length > 1 && same.every(q => (m.v - q.v) * side >= 0);
    for (const t of T) if (t.kind === m.kind) out.push({ s: (t.v - a) / (m.v - a) * len, key: lineKey(m), grid: onGrid(t.v), alone });
  }
  const steps = evenRows(theirs);
  for (const m of evenRows(mine.filter(q => q.map))) for (const t of steps) {
    for (let i = 0; i < m.n; i++) out.push({ s: t.step / m.step * len, key: 'step' + r2(m.v + i * m.step), grid: false, alone: false });
  }
  return out;
}
/* rows of 3+ points (centres, ends) at even steps: { at, v, step, n }, from v in n steps, at `at` on the other axis */
function evenRows(lines) {
  const rows = new Map(), out = [];
  for (const q of lines) if (q.lo === q.hi) {
    const key = q.kind + r2(q.lo);
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(q);
  }
  for (const row of rows.values()) {
    const vs = distinctLines(row).map(q => q.v).sort((a, b) => a - b);
    for (let i = 0, j; i < vs.length - 2; i = j) {
      const step = vs[i + 1] - vs[i];
      for (j = i + 1; j + 1 < vs.length && Math.abs(vs[j + 1] - vs[j] - step) < SNAP_SAME;) j++;
      if (j > i + 1) out.push({ at: row[0].lo, v: vs[i], step, n: j - i });
    }
  }
  return out;
}

/* the guides for what is lined up now, per axis: { v, lo, hi }, through all that is lined up at v; edges only when
   no centres or ends are */
function snapGuides(mine, theirs) {
  return [0, 1].map(i => {
    const at = new Map();
    for (const m of mine[i]) for (const t of theirs[i]) {
      if (t.kind !== m.kind || Math.abs(t.v - m.v) >= SNAP_SAME) continue;
      const key = r2(t.v), g = at.get(key) || { v: t.v, lo: Infinity, hi: -Infinity, edge: true };
      at.set(key, { v: g.v, lo: Math.min(g.lo, m.lo, t.lo), hi: Math.max(g.hi, m.hi, t.hi), edge: g.edge && m.kind === 'edge' });
    }
    const all = [...at.values()], mids = all.filter(g => !g.edge);
    return mids.length ? mids : all;
  });
}
/* a row of mine and the nearest row of theirs with the same step, or [] (along one axis) */
function equalSteps(mine, theirs) {
  const T = evenRows(theirs);
  for (const m of evenRows(mine)) {
    const t = T.filter(q => Math.abs(q.step - m.step) < SNAP_SAME).sort((a, b) => Math.abs(a.at - m.at) - Math.abs(b.at - m.at))[0];
    if (t) return [m, t];
  }
  return [];
}

/* ---------- in the drags (js/ui/canvas.js) ---------- */
const SNAP_PX = 6; // on screen: how near something must be to line up with it
/* what the drag can line up: the lines of what it moves (ids) as they were at its start, and of the rest in view */
function dragLines(moving) {
  if (!drag.lines) {
    const r = svgEl.getBoundingClientRect(), x0 = -view.x / view.k, y0 = -view.y / view.k;
    const area = { x0, y0, x1: x0 + r.width / view.k, y1: y0 + r.height / view.k };
    drag.lines = { moving, area, mine: snapLines(moving, true), theirs: snapLines(moving, false, area) };
  }
  return drag.lines;
}
/* the end p of line or leg id lined up with the lines of these kinds (and the extra ones), else at gridP */
function snapPoint(p, id, kinds, gridP, extra = [[], []]) {
  const theirs = dragLines(new Set([id])).theirs.map((T, i) => T.concat(extra[i]));
  const linesAt = q => kinds.map(k => pointLines(q, [k, k])).reduce((a, b) => a.map((v, i) => v.concat(b[i])), [[], []]);
  const mine = linesAt(p);
  const q = p.map((v, i) => { const s = snapShift(mine[i], theirs[i], 0, SNAP_PX / view.k); return s === null ? gridP[i] : v + s; });
  drag.guides = { lines: snapGuides(linesAt(q), theirs), steps: [[], []] };
  return q;
}
/* where the box handle (from h0, now at p; factors k) goes to line the resized selection up with other objects, else
   gridP; uniform: one factor for both axes */
function snapHandle(L, h0, p, k, F, uniform, gridP) {
  const A = frameWorld(F, k.A[0], k.A[1]), reach = [h0[0] - A[0], h0[1] - A[1]], pull = SNAP_PX / view.k;
  const side = reach.map(v => (Math.abs(v) < 0.5 ? 0 : Math.sign(v)));
  if (uniform) {
    const len = Math.hypot(reach[0], reach[1]);
    const s = pickSnap([0, 1].flatMap(i => stretchSnaps(L.mine[i], L.theirs[i], A[i], side[i], len).map(c => ({ ...c, key: i + c.key }))), k.sx * len, pull);
    return s === null ? gridP : A.map((v, i) => v + reach[i] * s / len);
  }
  return p.map((v, i) => {
    if (!side[i]) return v;
    const s = pickSnap(stretchSnaps(L.mine[i], L.theirs[i], A[i], side[i], Math.abs(reach[i])), (v - A[i]) * side[i], pull);
    return s === null ? gridP[i] : A[i] + side[i] * s;
  });
}
/* the guides of a resize, along the axes it changes: what is lined up, or the rows at equal steps when they are and not
   even two of their centres line up */
function stretchGuides(L, h0, F, k) {
  const A = frameWorld(F, k.A[0], k.A[1]), mine = snapLines(L.moving, true), out = { lines: [[], []], steps: [[], []] };
  snapGuides(mine, L.theirs).forEach((g, i) => {
    if (k.sx !== k.sy && Math.abs(h0[i] - A[i]) < 0.5) return; // this axis stays as it is
    if (g.length < 2 || g[0].edge) out.steps[i] = equalSteps(mine[i], L.theirs[i]);
    if (!out.steps[i].length) out.lines[i] = g;
  });
  return out;
}
/* guides: thin lines through what is lined up, a little past it; rows at equal steps as a line with a tick at each; across a
   tensor's centre from one leg's end to another's */
function guidesSVG({ lines, steps, across = [] }) {
  const past = 8 / view.k, at = (i, v, o) => (i ? `${r2(o)} ${r2(v)}` : `${r2(v)} ${r2(o)}`);
  const seg = (i, v, lo, hi) => `M${at(i, v, lo)}L${at(i, v, hi)}`;
  let d = '';
  lines.forEach((gs, i) => gs.forEach(g => { d += seg(i, g.v, g.lo - past, g.hi + past); }));
  steps.forEach((rows, i) => rows.forEach(q => {
    d += seg(1 - i, q.at, q.v, q.v + q.n * q.step);
    for (let j = 0; j <= q.n; j++) d += seg(i, q.v + j * q.step, q.at - past, q.at + past);
  }));
  for (const [p, q] of across) {
    const u = norm([q[0] - p[0], q[1] - p[1]]).map(w => w * past);
    d += `M${r2(p[0] - u[0])} ${r2(p[1] - u[1])}L${r2(q[0] + u[0])} ${r2(q[1] + u[1])}`;
  }
  return d && `<path class="guide" d="${d}"/>`;
}
