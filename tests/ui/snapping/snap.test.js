'use strict';
/* ---------- Smart snapping: which lines count, which snap wins, and the drags ---------- */

test('lines to snap to: centres, edges, ends of open legs and lines, texts; open legs go with their tensor', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 0 }), l = addOpenLeg(b.id, 's');
  addLink(a.id, b.id);
  const w = addLine({ p0: [200, 50], p1: [300, 50] }), x = addText({ x: 0, y: 200, text: 'hi' });
  const of = (lines, kind) => lines.filter(q => q.kind === kind).map(q => r2(q.v));
  const [X, Y] = snapLines(new Set([b.id]), true);
  eq([of(X, 'mid'), of(X, 'edge'), of(X, 'end')], [[100, 100], [76, 124], []], 'the tensor, and its leg straight below');
  eq([of(Y, 'mid'), of(Y, 'end')], [[0], [r2(freeEnd(l)[1])]], 'a leg\'s end is not a centre along the leg');
  const [U, V] = snapLines(new Set([b.id]), false);
  eq([of(U, 'mid')[0], of(V, 'mid')], [0, [0, r2((textWorldBox(x).y0 + textWorldBox(x).y1) / 2), 50, 50]], 'the others');
  eq(of(U, 'edge').slice(-2), [200, 300], 'the ends of a line along it are edges');
  eq(snapLines(new Set(), false, { x0: 150, y0: 0, x1: 400, y1: 100 })[0].map(q => q.v), w.p0.concat(w.p1).filter(v => v !== 50), 'only what is in view');
});

test('the snap lining up the most wins, then one on the grid, then the nearest; none outside the pull', () => {
  const at = (...vs) => vs.map(v => ({ v, lo: 0, hi: 0, kind: 'mid', map: true }));
  near(snapShift(at(0, 50), at(101, 104, 154), 102, 5), 104, 1e-9, 'two lines together beat a nearer one');
  eq(snapShift(at(0), at(94, 96), 94.5, 5), 96, 'on the grid');
  eq(snapShift(at(0), at(94, 99), 98, 5), 99, 'the nearest');
  eq(snapShift(at(0), at(90), 98, 5), null, 'too far');
  eq(snapShift(at(0), at(98).map(q => ({ ...q, kind: 'edge' })), 98, 5), null, 'a centre does not go to an edge');
  // resizing 0, 96, 192 from 0: the column in the middle alone does not count, the last one and equal steps do
  const pick = (T, s) => pickSnap(stretchSnaps(at(0, 96, 192), T, 0, 1, 192), s, 5);
  eq(pick(at(50), 98), null); eq(pick(at(101), 98), 101);
  near(pick(at(1000, 1050, 1100), 98), 100, 1e-9, 'the same steps as a row further off');
});

test('a moved tensor lines up with others, also off the grid, with a guide while it holds; ⌘ or a longer drag lets go', () => {
  settings.snap = settings.snapObjects = true;
  const a = addTensor({ x: 5, y: 0 }), b = addTensor({ x: 200, y: 240 }); commit(); refreshAll();
  let drop = holdMove(b, [-191, 0]);
  near(b.x, 5, 1e-6, 'centre on centre, not on the grid'); eq(b.y, 240);
  const d = guide().getAttribute('d');
  ok(/^M5 /.test(d) && !/M(-19|29) /.test(d), 'one guide, through the centres: ' + d);
  eq(css(guide(), 'pointer-events'), 'none');
  ok(!svgDocument(prepareExport()).includes('guide'), 'not in an export');
  drop(); ok(!guide(), 'gone when dropped');
  undo(); refreshAll();
  const u = tensorById(b.id);
  drop = holdMove(u, [-191, 0], { metaKey: true });
  near(u.x, 9, 0.01, '⌘: where the pointer is'); ok(!guide(), 'no guide'); drop();
  u.x = 200; refreshAll();
  drop = holdMove(u, [-195 + 2 * SNAP_PX / view.k, 0]); ok(Math.abs(u.x - 5) > 4, 'further away it is let go'); drop();
  // the two checkboxes on their own
  const drag200 = dx => { u.x = 200; refreshAll(); holdMove(u, [dx, 0])(); return r2(u.x); };
  $('#chkSnap').click(); ok(!settings.snap && settings.snapObjects);
  eq([drag200(-191), drag200(-131)], [5, 69], 'objects only: lined up, or where the pointer is');
  $('#chkSnap').click(); $('#chkSnapObjects').click(); ok(settings.snap && !settings.snapObjects);
  eq(drag200(-191), 8, 'grid only: whole steps');
  eq(a.x, 5);
});

test('a tensor dragged over a leg catches on it with its centre: along it, at its middle; not on its own legs, nor in a group', () => {
  settings.snapObjects = true;
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 300, y: 225 }), l = addLink(a.id, b.id), t = addTensor({ x: 0, y: 400 }); addOpenLeg(t.id, 's'); commit(); refreshAll();
  const n = [0.6, -0.8], off = () => (t.x * n[0] + t.y * n[1]), go = (p, mods) => { [t.x, t.y] = [0, 400]; select(); holdMove(t, [p[0], p[1] - 400], mods)(); return [t.x, t.y].map(r2); };
  const beside = (s, d) => [0.8 * s + n[0] * d, 0.6 * s + n[1] * d]; // s along the link from a's centre, d beside it (its middle: 187.5)
  let p = go(beside(100, 3)); near(off(), 0, 0.01, 'on the link'); near(p[0], 80, 0.01, 'where it was along it');
  eq(go(beside(185, -3)), [150, 112.5], 'at its middle');
  p = beside(100, 3); eq(go(p, { metaKey: true }), p.map(r2), '⌘: where the pointer is'); settings.snapObjects = false; eq(go(p), p.map(r2), 'switched off'); settings.snapObjects = true;
  go(beside(100, 2 * SNAP_PX / view.k)); ok(Math.abs(off()) > 1.5 * SNAP_PX / view.k, 'further off it is let go');
  eq([state.legs.length, l.a, l.b], [2, a.id, b.id], 'only placed, not put on the link');
  // along the link it lines up with other objects too: under one, level with one, by its edge; with a guide
  const over = addTensor({ x: 103, y: -200 }), side = addTensor({ x: -100, y: 60 }); refreshAll();
  for (const [s, want, what] of [[126, [103, 77.25], 'under a tensor'], [98, [80, 60], 'level with one'], [178, [144, 108], 'its top edge level with an edge']]) {
    [t.x, t.y] = [0, 400]; select(); p = beside(s, 2); const drop = holdMove(t, [p[0], p[1] - 400]);
    eq([t.x, t.y].map(r2), want, what); ok(guide(), what + ': a guide'); drop();
  }
  deleteIds([over.id, side.id]); refreshAll();
  // two tensors together; its own link
  const u = addTensor({ x: 640, y: 433 }); [t.x, t.y] = [0, 400]; select(t.id, u.id); p = beside(100, 3); holdMove(t, [p[0], p[1] - 400])(); eq([t.x, t.y].map(r2), p.map(r2), 'a group is not caught');
  const own = addLink(t.id, u.id); refreshAll(); const w = geomAt(legGeom(own), 0.3).p.map((v, i) => v + 3 * i), from = [t.x, t.y]; select(); holdMove(t, [w[0] - from[0], w[1] - from[1]])();
  eq([t.x, t.y].map(r2), w.map(r2), 'nor on its own link'); deleteIds([own.id, u.id]);
  // a curved link; a level one, along which it lines up with others and the grid as ever
  bendLink(l, 40); refreshAll(); const c = geomAt(legGeom(l), 0.337).p; go([c[0] + 1, c[1] - 2]);
  const onCurve = () => Math.min(...legPoly(l, 2000).map(q => Math.hypot(q[0] - t.x, q[1] - t.y))) < 0.1; ok(onCurve(), 'on a curve');
  const v = addTensor({ x: c[0] + 3, y: -200 }); refreshAll(); go([c[0] + 1, c[1] - 1]); near(t.x, v.x, 0.01, 'on it, under another tensor'); ok(onCurve(), 'still on it'); deleteIds([v.id]);
  b.y = 0; straightLink(l); settings.snap = true; addTensor({ x: 71, y: -200 }); refreshAll();
  eq([go([73, 3]), go([98, -3])], [[71, 0], [96, 0]], 'level: on it, under another tensor or on the grid');
});

test('an MPO is shrunk to the spacing of a TTN\'s open legs, then lines up with all eight, in either order', () => {
  settings.snap = settings.snapObjects = true;
  const ttn = addPreset({ type: 'ttn', at: [0, -96], fill: GOLD, depth: 2 }).map(tensorById);
  const ends = openLegs().filter(l => ttn.some(t => t.id === l.a)).map(l => freeEnd(l)[0]).sort((p, q) => p - q);
  eq(ends.length, 8); near(ends[1] - ends[0], 48, 1e-6);
  const columns = mpo => mpo.forEach((t, i) => near(t.x, ends[i], 1e-6, 'column ' + (i + 1)));
  for (const first of ['size', 'place']) {
    const mpo = addPreset({ type: 'mpo', at: [first === 'size' ? 24 : 0, 168], fill: OLIVE, n: 8 }).map(tensorById);
    const off = first === 'place' ? ends[0] + 12 - mpo[0].x : 0; // the left edge, which stays, 12 from the first column
    mpo.forEach(t => { t.x += off; });
    fitView(); select(...mpo.map(t => t.id));
    const c = center(handle('e')), to = [c[0] + (-selectionFrame().w / 2 + 3) * view.k, c[1]];
    pointer('pointerdown', handle('e'), c); pointer('pointermove', svgEl, to);
    eq((guide().getAttribute('d').match(/M/g) || []).length, first === 'size' ? 18 : 8, 'guides: both rows with a tick at each column, or the columns');
    pointer('pointerup', svgEl, to);
    near(mpo[1].x - mpo[0].x, 48, 1e-6, 'the spacing of the legs');
    if (first === 'size') { select(...mpo.map(t => t.id)); holdMove(mpo[3], [ends[0] - mpo[0].x + 4, 0])(); }
    columns(mpo);
    state.legs = state.legs.filter(l => !mpo.some(t => t.id === l.a)); state.tensors = state.tensors.filter(t => !mpo.includes(t));
  }
});

test('dragged ends of open legs and lines line up too: with other ends and centres', () => {
  settings.snap = settings.snapObjects = true;
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 101, y: 0 }), l = addOpenLeg(a.id, 's'), o = addOpenLeg(b.id, 's');
  o.end = [0, 57]; const w = addLine({ p0: [200, 200], p1: [300, 200] }); refreshAll();
  select(l.id);
  canvasDrag(legHandle(l, 'end'), toClient(freeEnd(l)), toClient([3, 84]));
  near(freeEnd(l)[0], 0, 1e-6, 'under its own tensor'); near(freeEnd(l)[1], freeEnd(o)[1], 1e-6, 'level with the other leg\'s end');
  select(w.id);
  canvasDrag(lineHandle(w, 'p0'), center(lineHandle(w, 'p0')), toClient([104, 197]));
  near(w.p0[0], 101, 1e-6, 'under the other tensor'); near(w.p0[1], 200, 1e-6, 'level with its own other end');
});
