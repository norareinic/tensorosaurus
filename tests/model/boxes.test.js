'use strict';
/* ---------- Contract boxes: taking tensors and loops in, leaving them out, fitting again ---------- */

/* ---------- Add to, Remove from, Refit ---------- */
test('Add to box stretches a box over tensors outside it', () => {
  const [a, b, c] = row3();
  select(a.id, b.id); clickRight('boxFit');
  const box = state.boxes[0];
  ok(!pointInPoly([c.x, c.y], box.pts), 'c starts outside');
  select(box.id, a.id);
  ok(!$('#right [data-action="boxAdd"]'), 'nothing to add when the tensors are already in');
  select(box.id, c.id);
  clickRight('boxAdd');
  eq(tensorsInBox(box).map(t => t.id).sort(), [a.id, b.id, c.id].sort(), 'now all three are in');
});

test('Add to box joins a tensor to a box with nothing in it yet', () => {
  $('#btnBoxRect').click();
  const box = state.boxes[0], c = addTensor({ x: 216, y: 0 });
  const corners = box.pts.map(p => [p[0] * 0.8, p[1] * 0.8]);
  select(box.id, c.id); clickRight('boxAdd');
  eq(tensorsInBox(box).map(t => t.id), [c.id], 'tensor taken in');
  ok(corners.every(p => pointInPoly(p, box.pts)), 'the old box is still covered');
});

test('Remove from box shrinks a box so the selected tensors in it are left out', () => {
  const [a, b, c] = row3(); addLink(a.id, b.id); addLink(b.id, c.id);
  const d = addTensor({ x: 0, y: 192 });
  select(a.id, b.id, c.id); clickRight('boxFit');
  const box = state.boxes[0];
  select(box.id, d.id);
  ok(!$('#right [data-action="boxRemove"]'), 'not for a tensor outside the box');
  select(box.id, a.id, b.id, c.id);
  ok(!$('#right [data-action="boxRemove"]'), 'not when nothing would stay in the box');
  select(box.id, c.id);
  const btn = $('#right .actgroup[data-group="box"] [data-action="boxRemove"]');
  ok(btn, 'a contract box option'); eq(btn.textContent, 'Remove from box');
  clickRight('boxRemove');
  eq(tensorsInBox(box).map(t => t.id).sort(), [a.id, b.id].sort(), 'c is out');
  ok(outlinePoly(c, BOX_CARVE - 1.5).every(p => !pointInPoly(p, box.pts)), 'with some room');
  eq([...sel], [box.id], 'the box stays selected');
  eq(state.tensors.length, 4, 'no tensor deleted');
  undo(); eq(tensorsInBox(boxById(box.id)).length, 3, 'one undo step');
  select(box.id, b.id); clickRight('boxRemove'); // the middle one
  eq(tensorsInBox(boxById(box.id)).map(t => t.id).sort(), [a.id, c.id].sort(), 'the middle one is out, the ends stay');
});

test('Refit box fits a box again around the tensors still in it', () => {
  const [a, b, c] = row3();
  select(a.id, b.id, c.id); clickRight('boxFit');
  const box = state.boxes[0], w0 = boxBBox(box).x1 - boxBBox(box).x0;
  deleteIds([c.id]);
  select(box.id);
  clickRight('boxRefit');
  const bb = boxBBox(box);
  near(w0 - (bb.x1 - bb.x0), 96, 1.5, 'shrunk by the deleted tensor');
  eq(tensorsInBox(box).map(t => t.id).sort(), [a.id, b.id].sort());
  deleteIds([a.id, b.id]); select(box.id);
  ok(!$('#right [data-action="boxRefit"]'), 'no refit for an empty box');
});

/* ---------- loops ---------- */
test('a contract box leaves loops out unless they are selected too', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
  addLink(a.id, b.id);
  const o1 = addOpenLeg(a.id, 'n'), o2 = addOpenLeg(a.id, 'w'), loop = contractTogether(o1.id, o2.id);
  const tip = () => geomAt(legGeom(loop), 0.5).p;
  select(a.id, b.id); clickRight('boxFit');
  let box = state.boxes[0];
  ok(!pointInPoly(tip(), box.pts), 'tensors only: the loop is left out');
  select(box.id); clickRight('boxRefit');
  ok(!pointInPoly(tip(), box.pts), 'and stays out on Refit');
  deleteIds([box.id]);
  select(a.id, b.id, loop.id); clickRight('boxFit');
  box = state.boxes[0];
  ok(legPoly(loop).every(p => pointInPoly(p, box.pts)), 'loop selected too: all of it in the box');
  select(box.id); clickRight('boxRefit');
  ok(pointInPoly(tip(), box.pts), 'and still in after Refit');
});

test('Add to box takes in a selected loop (and its tensor)', () => {
  const [a, b, c] = row3(); addLink(a.id, b.id); addLink(b.id, c.id);
  const o1 = addOpenLeg(a.id, 'n'), o2 = addOpenLeg(a.id, 'w'), loop = contractTogether(o1.id, o2.id);
  select(a.id, b.id); clickRight('boxFit');
  const box = state.boxes[0], tip = () => geomAt(legGeom(loop), 0.5).p;
  ok(!pointInPoly(tip(), box.pts), 'the loop starts outside');
  select(box.id, b.id);
  ok(!$('#right [data-action="boxAdd"]'), 'nothing to add');
  select(box.id, loop.id);
  clickRight('boxAdd');
  ok(legPoly(loop).every(p => pointInPoly(p, box.pts)), 'the loop is in now');
  eq(tensorsInBox(box).map(t => t.id).sort(), [a.id, b.id].sort(), 'the same tensors');
  eq([...sel], [box.id]);
  // a loop on a tensor outside the box brings its tensor in too
  const o3 = addOpenLeg(c.id, 'n'), o4 = addOpenLeg(c.id, 'e'), loop2 = contractTogether(o3.id, o4.id);
  select(box.id, loop2.id); clickRight('boxAdd');
  ok(pointInPoly([c.x, c.y], box.pts) && legPoly(loop2).every(p => pointInPoly(p, box.pts)), 'tensor and loop in');
});

test('Remove from box leaves a selected loop out, its tensor stays in', () => {
  const [a, b] = row3(); addLink(a.id, b.id);
  const o1 = addOpenLeg(a.id, 'n'), o2 = addOpenLeg(a.id, 'w'), loop = contractTogether(o1.id, o2.id);
  const o3 = addOpenLeg(b.id, 'n'), o4 = addOpenLeg(b.id, 'e'), keep = contractTogether(o3.id, o4.id);
  select(a.id, b.id, loop.id, keep.id); clickRight('boxFit');
  const box = state.boxes[0], tip = l => geomAt(legGeom(l), 0.5).p;
  ok(pointInPoly(tip(loop), box.pts) && pointInPoly(tip(keep), box.pts), 'both loops start in the box');
  const o5 = addOpenLeg(b.id, 's'), o6 = addOpenLeg(b.id, 'se'), out = contractTogether(o5.id, o6.id);
  select(box.id, out.id);
  ok(!$('#right [data-action="boxRemove"]'), 'not for a loop outside the box');
  select(box.id, loop.id);
  eq($('#right .actgroup[data-group="box"] [data-action="boxRemove"]').textContent, 'Remove from box');
  clickRight('boxRemove');
  ok(!pointInPoly(tip(loop), box.pts), 'the loop is out');
  ok(pointInPoly(tip(keep), box.pts), 'the other loop stays in');
  eq(tensorsInBox(box).map(t => t.id).sort(), [a.id, b.id].sort(), 'both tensors stay in');
  eq([...sel], [box.id]);
  select(box.id); clickRight('boxRefit');
  ok(!pointInPoly(tip(loop), box.pts) && pointInPoly(tip(keep), box.pts), 'and Refit keeps it that way');
});
