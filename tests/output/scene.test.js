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
