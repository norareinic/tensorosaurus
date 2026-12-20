'use strict';
/* ---------- Shape library ---------- */

test('shape library: circle, square, rectangle, triangle, dot, corner, in both sidebars', () => {
  eq(LIB_SHAPES, ['circle', 'square', 'rect', 'triangle', 'dot', 'corner']);
  eq($$('#shapeLib [data-shape]').map(b => b.dataset.shape), LIB_SHAPES);
  select(addTensor({ x: 0, y: 0 }).id);
  eq($$('#right .shapegrid [data-shape]').map(b => b.dataset.shape), LIB_SHAPES, 'to change a tensor');
});

test('default sizes: a 48 pt circle, the other shapes about as big; all lines 4 pt', () => {
  const t = addTensor({ x: 0, y: 0 }), u = addTensor({ shape: 'square', x: 100, y: 0 });
  eq([t.shape, t.w, t.h, t.sw], ['circle', 48, 48, 4]);
  eq([SHAPES.dot.w, SHAPES.dot.h], [27, 27], 'the dot');
  for (const k of ['square', 'rect', 'triangle', 'corner']) {
    const d = SHAPES[k];
    ok(Math.min(d.w, d.h) >= 38 && Math.max(d.w, d.h) <= 80, `${k} is ${d.w}×${d.h}`);
  }
  eq([u.sw, addLink(t.id, u.id).sw, addOpenLeg(t.id, 'n').sw], [4, 4, 4], 'square outline, link, open leg');
});

test('corner tensor: a right triangle, its right angle at the bottom left, centred on its centroid', () => {
  const t = addTensor({ shape: 'corner', x: 0, y: 0 }), b = tensorBox(t);
  near(b.x1, 48, 1.5); near(b.y0, -48, 1.5, 'the two tips'); near(b.x0, -24, 0.01); near(b.y1, 24, 0.01, 'straight sides as far out as a square’s');
  near(Math.hypot(...edgePoint(t, norm([1, -1]))), 24 / Math.SQRT2, 0.01, 'the slanted side at the top right');
  near(Math.hypot(...edgePoint(t, norm([-1, 1]))), 24 * Math.SQRT2, 1, 'the right angle');
  t.rot = 90; near(tensorBox(t).x0, -24, 0.01, 'turned: the right angle at the top left'); near(tensorBox(t).y0, -24, 0.01);
});

test('triangle corners are sharp', () => {
  const d = SHAPES.triangle;
  const xs = d.cmds(d.w, d.h).flatMap(c => c.slice(1).filter((_, i) => i % 2 === 0));
  ok(Math.max(...xs) >= d.w / 2 - 0.6, `tip reaches ${Math.max(...xs).toFixed(2)} of ${d.w / 2}`);
});
