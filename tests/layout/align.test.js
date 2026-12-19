'use strict';
/* ---------- Align, Align labels, Place label ---------- */

/* ---------- objects ---------- */
test('align edges and centres use the real outlines', () => {
  const mk = () => {
    reset();
    const ts = [addTensor({ x: 0, y: 0 }), addTensor({ shape: 'rect', x: 150, y: 70 }), addTensor({ shape: 'square', x: 60, y: -40 })];
    select(...ts.map(t => t.id));
    return ts;
  };
  const boxes = ts => ts.map(tensorBox);
  let ts = mk(); $('#right [data-how="left"]').click();
  const L0 = boxes(ts).map(b => b.x0); ok(L0.every(v => Math.abs(v - L0[0]) < 1e-6), 'left edges'); near(L0[0], -24, 1e-6, 'to the leftmost edge');
  ts = mk(); $('#right [data-how="right"]').click();
  const R0 = boxes(ts).map(b => b.x1); ok(R0.every(v => Math.abs(v - R0[0]) < 1e-6), 'right edges'); near(R0[0], 150 + 36, 1e-6);
  ts = mk(); $('#right [data-how="hcenter"]').click();
  ok(ts.every(t => Math.abs(t.x - ts[0].x) < 1e-6), 'centres on one vertical line');
  ts = mk(); $('#right [data-how="top"]').click();
  const T0 = boxes(ts).map(b => b.y0); ok(T0.every(v => Math.abs(v - T0[0]) < 1e-6), 'top edges'); near(T0[0], -64, 1e-6);
  ts = mk(); $('#right [data-how="bottom"]').click();
  const B0 = boxes(ts).map(b => b.y1); ok(B0.every(v => Math.abs(v - B0[0]) < 1e-6), 'bottom edges'); near(B0[0], 70 + 24, 1e-6);
  ts = mk(); $('#right [data-how="vcenter"]').click();
  ok(ts.every(t => Math.abs(t.y - ts[0].y) < 1e-6), 'centres on one horizontal line');
});

test('distribute gives equal gaps and keeps the outer tensors', () => {
  const ts = [addTensor({ x: 0, y: 0 }), addTensor({ shape: 'rect', x: 70, y: 0 }), addTensor({ x: 300, y: 10 })];
  select(...ts.map(t => t.id));
  $('#right [data-how="dh"]').click();
  const b = ts.map(tensorBox);
  near(b[1].x0 - b[0].x1, b[2].x0 - b[1].x1, 1e-6, 'equal horizontal gaps');
  eq([ts[0].x, ts[2].x], [0, 300], 'outer ones stay');
  const us = [addTensor({ x: 500, y: 0 }), addTensor({ x: 520, y: 30 }), addTensor({ x: 540, y: 200 })];
  select(...us.map(t => t.id));
  $('#right [data-how="dv"]').click();
  near(us[1].y - us[0].y, us[2].y - us[1].y, 1e-6, 'equal vertical gaps');
});

test('align moves open legs along and can be undone', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 50 });
  const l = addOpenLeg(b.id, 'n'); commit();
  select(a.id, b.id);
  const before = freeEnd(l);
  $('#right [data-how="top"]').click();
  near(freeEnd(legById(l.id))[1], before[1] - 50, 1e-6, 'leg moved with its tensor');
  undo(); eq(state.tensors[1].y, 50, 'undone');
});

test('Align lines up tensors with texts, lines, arrows and cuts; not contract boxes', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 72 });
  const x = addText({ x: 200, y: 160, text: 'hello' }), w = addLine({ kind: 'arrow', p0: [-40, 240], p1: [60, 300] });
  const c = addLine({ kind: 'cut', p0: [300, 0], p1: [300, 96] });
  commit(); select(a.id, b.id); clickRight('boxFit'); const bx = state.boxes[0];
  const btn = how => $(`#right [data-action="align"][data-how="${how}"]`);
  const boxOf = id => {
    if (tensorById(id)) return tensorBox(tensorById(id));
    if (textById(id)) return textWorldBox(textById(id));
    const g = lineGeom(lineById(id)); return { x0: Math.min(g.p0[0], g.p1[0]), x1: Math.max(g.p0[0], g.p1[0]), y0: Math.min(g.p0[1], g.p1[1]), y1: Math.max(g.p0[1], g.p1[1]) };
  };
  select(a.id, x.id);
  ok(btn('left'), 'a tensor and a text: Align');
  const duo = $('#right .duo .duohead');
  ok(duo && [...duo.querySelectorAll('h2')].map(h => h.textContent).join() === 'Add a leg,Align', 'next to Add a leg');
  ok(!$('#right [data-action="alignText"]'), 'not a second Align under Text');
  select(x.id, w.id); ok(btn('top'), 'a text and an arrow: Align');
  eq(rightTitles()[1], 'Align', 'on its own without a tensor, at the top');
  select(bx.id, a.id); ok(!btn('top'), 'a contract box and a tensor: no Align');
  select(bx.id, x.id); ok(!btn('top'), 'nor a box and a text');
  const pts0 = JSON.stringify(bx.pts);
  select(a.id, b.id, x.id, w.id, c.id, bx.id); btn('left').click();
  const ids = [a.id, b.id, x.id, w.id, c.id];
  for (const id of ids) near(boxOf(id).x0, boxOf(a.id).x0, 0.6, `${id}: left edges lined up`);
  eq(JSON.stringify(boxById(bx.id).pts), pts0, 'the contract box stays where it is');
  undo(); near(textById(x.id).x, 200, 1e-9, 'one undo step');
  select(...ids); btn('vcenter').click();
  for (const id of ids) near((boxOf(id).y0 + boxOf(id).y1) / 2, (boxOf(a.id).y0 + boxOf(a.id).y1) / 2, 0.6, `${id}: middles on one line`);
  select(x.id, addText({ x: 0, y: 400 }).id); ok($('#right [data-action="alignText"]') && !btn('left'), 'texts on their own: still the Align row under Text');
});

test('Text: two or more selected texts get the align grid, which lines them up by what they show', () => {
  const a = addText({ x: 0, y: 0, text: 'short' }), b = addText({ x: 40, y: 100, text: 'a much longer text' });
  const c = addText({ x: -30, y: 160, text: 'mid one', rot: 90 });
  commit(); refreshAll();
  const alignBtn = how => $(`#right .sec [data-action="alignText"][data-how="${how}"]`);
  select(a.id); ok(!alignBtn('left'), 'one text: nothing to line up with');
  select(a.id, b.id);
  ok(rightTitles().includes('Texts (2)'), 'its section says how many');
  ok(!rightTitles().includes('Align'), 'not the tensor Align section');
  eq(ALIGN_BUTTONS.map(([how]) => !!alignBtn(how)), ALIGN_BUTTONS.map(() => true), 'all eight buttons, under Text');
  const box = x => textWorldBox(textById(x.id));
  alignBtn('left').click();
  near(box(a).x0, box(b).x0, 0.01, 'left edges lined up');
  ok(Math.abs(textById(a.id).x - textById(b.id).x) > 10, 'by their edges, not their points');
  eq([textById(a.id).y, textById(b.id).y], [0, 100], 'not moved up or down');
  undo(); near(textById(a.id).x, 0, 1e-9, 'one undo step'); near(textById(b.id).x, 40, 1e-9);
  select(a.id, b.id); alignBtn('right').click();
  near(box(a).x1, box(b).x1, 0.01, 'right edges');
  select(a.id, b.id, c.id); alignBtn('top').click();
  near(box(a).y0, box(c).y0, 0.01, 'tops, a turned text by its turned box');
  near(box(b).y0, box(c).y0, 0.01);
  select(a.id, b.id, c.id); alignBtn('dv').click();
  eq(new Set([a, b, c].map(x => box(x).y0.toFixed(6))).size, 1, 'all at one height: nothing to spread');
  const d = addText({ x: 400, y: 0, text: 'x' }), e = addText({ x: 470, y: 50, text: 'wider one' }), f = addText({ x: 700, y: 20, text: 'yy' });
  commit(); select(d.id, e.id, f.id); alignBtn('dh').click();
  const bs = [d, e, f].map(box).sort((p, q) => p.x0 - q.x0);
  ok(bs[1].x0 - bs[0].x1 > 10, 'apart');
  near(bs[1].x0 - bs[0].x1, bs[2].x0 - bs[1].x1, 0.01, 'spread across: equal gaps');
  near(textById(d.id).x, 400, 1e-9, 'the outermost stay'); near(textById(f.id).x, 700, 1e-9);
});

/* ---------- leg labels ---------- */
test('Lines: Align lines up the selected legs\' labels, as far as each may go from its leg', () => {
  const ts = [0, 60, 192].map(x => addTensor({ x, y: 0 }));
  const ls = ts.map(t => { const o = addOpenLeg(t.id, 's'); o.label = { ...o.label, text: 'd' }; return o; });
  const u = addOpenLeg(ts[0].id, 'n'); // no label
  setLegLabelAt(ls[1], [legLabelPos(ls[1])[0], legGeom(ls[1]).p1[1] + 30]); // one label dragged below its leg
  commit(); refreshAll();
  const btn = how => $(`#right [data-action="alignLabels"][data-how="${how}"]`);
  select(ls[0].id, u.id); ok(!btn('top'), 'one label: nothing to line up');
  select(ls[0].id, ls[1].id);
  const row = btn('top') && btn('top').closest('.row');
  ok(row && row.querySelector('.lbl').textContent === 'Align labels', 'an "Align labels" row under Lines');
  const nm = row.querySelector('.lbl .two').getBoundingClientRect();
  ok(nm.height > 20, '"Align labels" on two lines');
  eq(row.closest('.sec').querySelector('h2').textContent, 'Lines (2)');
  eq(row.querySelectorAll('.ibtn').length, 6, 'the six edge and centre options, no spreads');
  eq(new Set([...row.querySelectorAll('.ibtn')].map(e => Math.round(e.getBoundingClientRect().top))).size, 1, 'on one line');
  ok(Math.abs(nm.top + nm.height / 2 - row.querySelector('.ibtn').getBoundingClientRect().top - row.querySelector('.ibtn').getBoundingClientRect().height / 2) < 2, 'level with the buttons');
  const box = l => legLabelBox(legById(l.id));
  const y0 = legLabelPos(legById(ls[0].id))[1];
  select(...ls.map(l => l.id), u.id); btn('bottom').click();
  for (const l of ls) near(box(l).y1, box(ls[1]).y1, 0.6, 'bottoms lined up, down to the dragged one');
  ok(legLabelPos(legById(ls[0].id))[1] > y0 + 10, 'moved down');
  undo(); near(legLabelPos(legById(ls[0].id))[1], y0, 1e-9, 'one undo step');
  select(...ls.map(l => l.id)); btn('top').click();
  for (const l of ls) near(box(l).y0, box(ls[0]).y0, 0.6, 'tops lined up');
  // left edges 192 pt apart: each goes only as far as it may from its leg
  select(...ls.map(l => l.id)); btn('left').click();
  for (const l of ls) ok(Math.abs(legById(l.id).label.off) <= LEG_LABEL_MAX_OFF, 'within the margin');
  near(box(ls[0]).x0, box(ls[1]).x0, 0.6, 'the near one reaches the leftmost');
  eq(legById(ls[2].id).label.off, -LEG_LABEL_MAX_OFF, 'the far one goes as far as it may');
  ok(box(ls[2]).x0 > box(ls[0]).x0 + 10, 'and stops there');
});

test('Lines: Place label puts each selected label left / right of the leg\'s middle, above / below its end', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 192, y: 0 }), c = addTensor({ x: 96, y: 200 });
  const o = addOpenLeg(a.id, 's'), lk = addLink(a.id, b.id), v = addLink(a.id, c.id), bare = addOpenLeg(b.id, 's');
  for (const l of [o, lk, v]) l.label = { ...l.label, text: 'd' };
  commit(); refreshAll();
  select(bare.id); ok(!$('#right [data-action="placeLabel"]'), 'no label: no Place');
  select(o.id);
  const row = $('#right [data-action="placeLabel"]').closest('.row');
  eq(row.querySelector('.lbl').textContent, 'Place label');
  eq([...row.querySelectorAll('.ibtn')].map(e => e.dataset.dir), ['left', 'right', 'top', 'bottom']);
  ok(!$('#right [data-action="alignLabels"]'), 'one label: no Align labels');
  const box = l => legLabelBox(legById(l.id)), place = (l, dir) => { select(l.id); $(`#right [data-action="placeLabel"][data-dir="${dir}"]`).click(); };
  const g = legGeom(o), clear = o.sw / 2 + LABEL_GAP, mid = (p, q) => (p + q) / 2;
  place(o, 'bottom');
  near(box(o).y0, g.p1[1] + clear, 0.6, 'below the free end, clear of it');
  near(mid(box(o).x0, box(o).x1), g.p1[0], 0.6, 'centred under it');
  place(o, 'left');
  near(box(o).x1, g.p0[0] - clear, 0.6, 'left of the leg');
  near(mid(box(o).y0, box(o).y1), mid(g.p0[1], g.p1[1]), 0.6, 'beside its middle');
  place(o, 'right');
  near(box(o).x0, g.p0[0] + clear, 0.6, 'right of it');
  undo(); near(box(o).x1, g.p0[0] - clear, 0.6, 'one undo step a click');
  const gl = legGeom(lk);
  place(lk, 'top');
  near(box(lk).y1, gl.p0[1] - clear, 0.6, 'a level link: above its middle');
  near(mid(box(lk).x0, box(lk).x1), mid(gl.p0[0], gl.p1[0]), 0.6);
  const gv = legGeom(v);
  place(v, 'bottom');
  ok(Math.abs(legById(v.id).label.off) <= LEG_LABEL_MAX_OFF, 'a slanted link: within its limits');
  ok(mid(box(v).y0, box(v).y1) > mid(gv.p0[1], gv.p1[1]) + 20, 'towards its lower end');
  select(o.id, lk.id); $('#right [data-action="placeLabel"][data-dir="bottom"]').click();
  ok(box(o).y0 > legGeom(legById(o.id)).p1[1] && box(lk).y0 > legGeom(legById(lk.id)).p0[1], 'several at once');
});

test('Place label beside a slanted link\'s middle anchor, clear of the line, not at its ends', () => {
  // the screenshot: a W of links between circles
  const p = [[0, 0], [72, 216], [144, 48], [216, 192], [192, -48]].map(([x, y]) => addTensor({ x, y, fill: TOMATO }));
  const ls = [[0, 1], [1, 2], [0, 3], [3, 4]].map(([i, j]) => { const l = addLink(p[i].id, p[j].id); l.label = { ...l.label, text: '\\chi' }; return l; });
  commit(); refreshAll();
  const box = l => legLabelBox(legById(l.id)), mid = l => geomAt(legGeom(legById(l.id)), 0.5).p;
  // the line's x at height y (straight links)
  const xAt = (l, y) => { const g = legGeom(legById(l.id)); return g.p0[0] + (g.p1[0] - g.p0[0]) * (y - g.p0[1]) / (g.p1[1] - g.p0[1]); };
  for (const dir of ['left', 'right']) {
    select(...ls.map(l => l.id)); $(`#right [data-action="placeLabel"][data-dir="${dir}"]`).click();
    for (const l of ls) {
      const b = box(l), m = mid(l), cy = (b.y0 + b.y1) / 2;
      near(cy, m[1], 0.6, `${dir}: level with the middle anchor`);
      const edge = Math.min(...[b.y0, b.y1].map(y => xAt(l, y))), far = Math.max(...[b.y0, b.y1].map(y => xAt(l, y)));
      if (dir === 'left') { ok(b.x1 <= edge - LABEL_GAP + 0.6, 'left of the line all along the label'); ok(b.x1 >= edge - LABEL_GAP - 6, 'and close to it (the line\'s width in between)'); }
      else { ok(b.x0 >= far + LABEL_GAP - 0.6, 'right of the line all along the label'); ok(b.x0 <= far + LABEL_GAP + 6, 'and close to it (the line\'s width in between)'); }
    }
  }
});
