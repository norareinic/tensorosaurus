'use strict';
/* ---------- Scene: what is drawn ---------- */

test('tensor text is black unless given a colour: never white by itself on a dark tensor', () => {
  const t = addTensor({ x: 0, y: 0, fill: BLACK, label: { text: 'A' } }), u = addTensor({ x: 96, y: 0, fill: SLATEBLUE });
  u.label.text = 'B'; refreshAll();
  const ink = x => buildScene(null, true).find(q => q.role === 'tlabel' && q.id === x.id).color;
  eq([t.label.color, u.label.color], [BLACK, BLACK], 'new tensors: black text');
  eq([ink(t), ink(u)], [BLACK, BLACK], 'drawn black, even on a black tensor');
  select(t.id); $('#right .chip[data-colorpop="tlabel"]').click();
  $(`#colorPop .sw[data-color="${WHITE}"]`).click();
  eq(ink(tensorById(t.id)), WHITE, 'white when chosen');
});

test('a tensor\'s label is in the middle of its shape: a triangle\'s centroid, turned, mirrored and resized with it', () => {
  const at = props => {
    const t = addTensor({ x: 100, y: 50, label: { text: 'U' }, ...props }), q = buildScene(null, true).find(o => o.role === 'tlabel' && o.id === t.id);
    return [q.x - 100, q.y - 50];
  };
  for (const [props, x, y] of [[{}, -10, 0], [{ fh: true }, 10, 0], [{ rot: 90 }, 0, -10], [{ rot: -90 }, 0, 10], [{ w: 96, h: 120 }, -16, 0]]) {
    const p = at({ shape: 'triangle', ...props });
    near(p[0], x, 1e-6, JSON.stringify(props)); near(p[1], y, 1e-6, JSON.stringify(props));
  }
  for (const shape of ['circle', 'square', 'rect', 'corner']) eq(at({ shape, rot: 90 }), [0, 0], shape);
});
