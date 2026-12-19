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
