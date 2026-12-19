'use strict';
/* ---------- Smart snapping: lining up what is dragged with the other objects (the drags are in js/ui/canvas.js) ----------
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
    if (b.x1 === b.x0) return; // an anchor: a point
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
