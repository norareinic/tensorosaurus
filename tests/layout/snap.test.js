'use strict';
/* ---------- Smart snapping: which lines count and which snap wins ---------- */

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
