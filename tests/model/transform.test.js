'use strict';
/* ---------- The selection as a whole: turning and reflecting it ---------- */

test('Turn buttons turn and reflect a selected group as a whole', () => {
  settings.snap = true;
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), c = addTensor({ x: 192, y: 0 });
  const ab = addLink(a.id, b.id, { bend: 20 }), bc = addLink(b.id, c.id);
  const o = addOpenLeg(a.id, 'n');
  const pos = () => [a, b, c].map(t => [r2(t.x), r2(t.y)]);
  const start = pos();
  select(a.id, b.id, c.id, ab.id, bc.id, o.id);
  clickRight('rotR');
  eq(new Set([a.x, b.x, c.x].map(r2)).size, 1, 'the row is now a column');
  ok(a.y < b.y && b.y < c.y, 'turned clockwise: left end at the top');
  eq([a.rot, b.rot, c.rot], [90, 90, 90], 'each tensor turned too');
  ok(o.end[0] > 0 && Math.abs(o.end[1]) < 1e-6, 'the open leg turned with the group (north -> east)');
  ok([a, b, c].every(t => Math.abs(t.x % SNAP) < 1e-6 && Math.abs(t.y % SNAP) < 1e-6), 'still on snap points');
  clickRight('rotR'); clickRight('rotR'); clickRight('rotR');
  eq(pos(), start, 'four quarter turns: back where it was');
  eq([a.rot, b.rot, c.rot], [0, 0, 0]);
  clickRight('rotL');
  ok(a.y > b.y && b.y > c.y, 'rotate left: left end at the bottom');
  clickRight('rotR');
  eq(pos(), start);
  clickRight('flipH');
  near(a.x, start[2][0], 1e-6, 'left end moves to the right'); near(c.x, start[0][0], 1e-6);
  eq(legById(ab.id).bend, -20, 'a bent link bends the other way');
  ok(a.fh && b.fh && c.fh, 'each tensor mirrored');
  clickRight('flipH');
  eq(pos(), start, 'flipping twice: back');
  eq(legById(ab.id).bend, 20);
  clickRight('flipV');
  ok(o.end[1] > 0, 'reflect vertically: the open leg now points down');
  eq(pos(), start, 'a row reflected up-down keeps its tensors in place (it turns about the middle of its tensors)');
  clickRight('flipV');
  eq(pos(), start, 'reflecting twice: back');
  const x = addText({ x: 96, y: -100, text: 'hi' });
  select(a.id, b.id, c.id, x.id);
  clickRight('flipV');
  ok(x.y > 0, 'texts in the group move with it');
});

test('a leg whose middle was kept while a handle was dragged turns, reflects and resizes as it is drawn', () => {
  settings.snap = false;
  const [a, b, c] = [[0, 0], [192, 48], [400, 0]].map(([x, y]) => addTensor({ x, y }));
  const legs = [addLink(a.id, b.id), addOpenLeg(a.id, 'w', { len: 120 }), contractTogether(addOpenLeg(c.id, 'n').id, addOpenLeg(c.id, 'e').id)];
  setLegHandle(legs[0], 'a', [40, -90]); setLegHandle(legs[1], 'a', [-50, 70]); setLegHandle(legs[2], 'b', [520, -20]);
  ok(legs.every(l => legGeom(l).mid), 'a link, an open leg and a loop with middles of their own');
  const points = () => legs.map(l => [0, 0.2, 0.5, 0.8, 1].map(u => geomAt(legGeom(legById(l.id)), u).p)), P0 = points();
  const check = (f, msg) => points().forEach((ps, i) => ps.forEach((p, j) => { const q = f(P0[i][j]); near(p[0], q[0], 0.01, msg); near(p[1], q[1], 0.01, msg); }));
  select(a.id, b.id, c.id, ...legs.map(l => l.id)); commit();
  const C = groupCentre(true, true), G = groupCentre(false);
  turnSelection(35);
  check(p => { const v = rotVec([p[0] - C[0], p[1] - C[1]], 35); return [C[0] + v[0], C[1] + v[1]]; }, 'turned');
  commit(); undo(); flipSelection('h');
  check(p => [2 * G[0] - p[0], p[1]], 'reflected');
  commit(); undo();
  const d = transformStart(selectionFrame()), F = d.frame, A = [-F.w / 2, -F.h / 2], o = frameWorld(F, ...A);
  applyScale(d, { sx: 2, sy: 2, A, corner: true, axis: 'x' });
  check(p => [o[0] + 2 * (p[0] - o[0]), o[1] + 2 * (p[1] - o[1])], 'twice as big');
  // legs alone: their box reshapes them, the middle with it
  commit(); undo(); select(legs[0].id, legs[1].id);
  const e = transformStart(selectionFrame()), m0 = geomAt(legGeom(legById(legs[0].id)), 0.5).p, E = e.frame;
  applyScale(e, { sx: 1, sy: 2, A: [0, 0], corner: false, axis: 'y' });
  near(geomAt(legGeom(legById(legs[0].id)), 0.5).p[1], E.c[1] + 2 * (m0[1] - E.c[1]), 0.01, 'legs alone: the middle goes with the box');
});

test('one tensor still turns in place; the angle field turns a group as a whole', () => {
  const t = addTensor({ x: 48, y: 48 });
  select(t.id); clickRight('rotR');
  eq([t.x, t.y, t.rot], [48, 48, 90], 'single tensor: in place');
  clickRight('flipH');
  eq([t.x, t.y], [48, 48]);
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }); addLink(a.id, b.id);
  select(a.id, b.id);
  setField($('#right input[data-prop="rot"]'), 90);
  near(a.x, b.x, 1e-6, 'the pair turned into a column'); eq([a.rot, b.rot], [90, 90]);
});
