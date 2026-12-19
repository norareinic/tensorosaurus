'use strict';
/* ---------- One object all the way: made, edited, copied, exported, deleted ---------- */

test('texts turn too: scene, halo, panel, SVG and PDF', async () => {
  await needFont(); // the PDF
  const x = addText({ x: 0, y: 0, text: 'abc' }); select(x.id);
  dragTurn('ne', [0, 0], 92, { shiftKey: true });
  eq(x.rot, 90);
  ok(/rotate\(90 /.test($(`#scene text[data-id="${x.id}"]`).getAttribute('transform')), 'drawn turned');
  ok(/rotate\(90/.test($('#halo rect').getAttribute('transform')), 'halo turned');
  ok(/rotate\(90/.test(handle('e').getAttribute('transform')), 'box turned with the text');
  eq(+$('#right [data-prop="xrot"]').value, 90, 'angle shown in the Text panel');
  setField($('#right [data-prop="xrot"]'), 30);
  eq(textById(x.id).rot, 30, 'and can be typed');
  ok(/rotate\(30 /.test(prepareExport().body), 'SVG export keeps the angle');
  await exportPDF();
  eq(downloads.length, 1, 'PDF still written');
});

test('a contract box can be recoloured, moved, resized, copied, exported and deleted', async () => {
  const [a, b] = row3();
  select(a.id, b.id); clickRight('boxFit');
  const box = state.boxes[0];
  const sws = $$('#right .sw.pale[data-field="boxColor"]');
  const fills = [SLATEBLUE, TOMATO, OLIVE, GOLD];
  eq(sws.map(s => s.dataset.color), fills.map(c => paleOf(c)), 'pale versions of the palette, without beige');
  eq(sws.map(s => cssHex(getComputedStyle(s).backgroundColor)), fills.map(c => paleOf(c)), 'shown pale');
  eq(paleOf(TOMATO), '#ffece9', 'very pale');
  // a colour from the picker: used as it is, shown as the custom one
  $('#right .sw.custom[data-pick="boxColor"]').click(); setField($('#pickPop input'), TOMATO, 'input'); setField($('#pickPop input'), TOMATO); closePicker();
  eq([box.color, $(`#boxes path[data-id="${box.id}"]`).getAttribute('fill')], [TOMATO, TOMATO], 'a picked colour is not made pale');
  eq(cssHex(css($('#right .sw.custom.on[data-pick="boxColor"]'), 'background-color')), TOMATO, 'shown so in the sidebar');
  eq($$('#right .sw.pale.on').length, 0);
  $(`#right .sw.pale[data-color="${paleOf(TOMATO)}"]`).click();
  eq([box.color, $$('#right .sw.pale.on').length], [paleOf(TOMATO), 1], 'the pale one of the palette');
  eq($(`#boxes path[data-id="${box.id}"]`).getAttribute('fill'), paleOf(TOMATO));
  pickChip('boxStroke', OLIVE);
  eq(box.stroke, OLIVE, 'edge colour can change');
  const el = $(`#boxes path[data-id="${box.id}"]`);
  eq(el.getAttribute('stroke'), OLIVE); eq(el.getAttribute('stroke-dasharray'), '9 6', 'always dashed');
  // move by dragging its inside
  select();
  const pts0 = deepClone(box.pts), inside = toClient([0, 30]);
  canvasDrag($(`#boxes path[data-id="${box.id}"]`), inside, [inside[0] + 24 * view.k, inside[1]]);
  near(box.pts[0][0], pts0[0][0] + 24, 1e-6, 'moved');
  eq(a.x, -96, 'tensors stay where they are');
  // resize with the selection box
  const w0 = boxBBox(box).x1 - boxBBox(box).x0;
  select(box.id); dragHandle('e', [24, 0]);
  near(boxBBox(box).x1 - boxBBox(box).x0, w0 + 24, 0.01, 'resized');
  // duplicate, export, delete
  select(box.id); clickRight('duplicate');
  eq(state.boxes.length, 2, 'duplicated');
  const svg = prepareExport().body;
  ok(svg.indexOf(paleOf(TOMATO)) >= 0, 'in the export');
  sel.clear(); await exportPDF();
  eq(downloads.length, 1, 'PDF with boxes');
  deleteIds(state.boxes.map(x => x.id));
  eq(state.boxes.length, 0, 'deleted');
});

test('free lines: area select, selected like legs, turn, reflect and resize with a group, copy, export, delete', async () => {
  const t = addTensor({ x: 0, y: 0 });
  let w = addLine({ kind: 'arrow', p0: [48, 0], p1: [144, 0], bend: 12 });
  // area: picked when an end or the middle is inside
  canvasDrag(svgEl, toClient([120, -40]), toClient([160, 40]));
  eq([...sel], [w.id], 'the area around its end picks it');
  select(t.id, w.id);
  flipSelection('h');
  eq(w.bend, -12, 'reflected: bends the other way');
  turnSelection(90);
  ok(Math.abs(w.p0[0] - w.p1[0]) < 1e-6, 'turned upright with the group');
  // alone it is selected like a leg (its halo and three handles), with a box along it only to turn it by
  select(w.id);
  ok(lineHandle(w, 'p0') && lineHandle(w, 'mid') && lineHandle(w, 'p1') && $('#halo .leghalo'), 'its halo and handles');
  const dir = v => angleOf([v.p1[0] - v.p0[0], v.p1[1] - v.p0[1]]), turned = v => (((dir(v) - a0) % 360) + 360) % 360;
  const F = selectionFrame(), a0 = dir(w), L1 = Math.hypot(w.p1[0] - w.p0[0], w.p1[1] - w.p0[1]);
  ok($('#overlay .selbox') && $$('#overlay .rotzone').length === 4 && !$('#overlay .handle'), 'a box with rotate corners, no resize handles');
  near(F.ang, a0, 0.01, 'the box lies along the line');
  ok(F.h > 12 + w.sw && F.w >= L1 + w.sw - 0.01, 'round the whole drawn arrow (bend, head and stroke)');
  dragTurn('ne', F.c, 37, { shiftKey: true });
  near(turned(w), 30, 0.01, '⇧: turned in whole 15° steps');
  near(Math.hypot(w.p1[0] - w.p0[0], w.p1[1] - w.p0[1]), L1, 0.01, 'same length');
  near(selectionFrame().ang, dir(w), 0.01, 'the box turns with it');
  dragTurn('ne', selectionFrame().c, 20);
  near(turned(w), 50, 0.5, 'any angle without ⇧');
  undo(); w = lineById(w.id); near(turned(w), 30, 0.01, 'one undo step a turn');
  // with a tensor it goes with the selection box
  select(t.id, w.id);
  ok($('#overlay .selbox'), 'a box round a tensor and a line');
  const L0 = Math.hypot(w.p1[0] - w.p0[0], w.p1[1] - w.p0[1]);
  dragHandle('s', [0, 48]);
  ok(Math.hypot(w.p1[0] - w.p0[0], w.p1[1] - w.p0[1]) > L0 + 20, 'longer after resizing the group');
  select(w.id); clickRight('duplicate');
  eq(state.lines.length, 2, 'duplicated');
  ok(prepareExport().body.includes('<path'), 'exported');
  sel.clear(); await exportPDF();
  eq(downloads.length, 1, 'PDF with free lines');
  select(...state.lines.map(x => x.id)); clickRight('delete');
  eq(state.lines.length, 0, 'deleted');
});
