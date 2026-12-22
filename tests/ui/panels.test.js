'use strict';
/* ---------- Sidebars ---------- */

/* ---------- left: tensors and networks ---------- */
/* width and height of all that is drawn, edges included */
const drawingBox = () => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const it of buildScene(null, true)) {
    if (it.kind !== 'path') continue;
    const h = it.sw / 2;
    for (const c of it.cmds) for (let i = 1; i < c.length; i += 2) {
      x0 = Math.min(x0, c[i] - h); x1 = Math.max(x1, c[i] + h); y0 = Math.min(y0, c[i + 1] - h); y1 = Math.max(y1, c[i + 1] + h);
    }
  }
  return { w: x1 - x0, h: y1 - y0 };
};
test('left sidebar has Add tensor, Add network, Misc, Mouse & keys', () => {
  eq($$('#left .sec h2').map(h => h.textContent), ['Add tensor', 'Add network', 'Misc', 'Mouse & keys']);
});

test('clicking a library shape adds it in view and selects it', () => {
  $('#shapeLib [data-shape="triangle"]').click();
  eq(state.tensors.length, 1);
  eq(state.tensors[0].shape, 'triangle');
  ok(sel.has(state.tensors[0].id), 'selected');
  $('#shapeLib [data-shape="triangle"]').click();
  ok(Math.hypot(state.tensors[0].x - state.tensors[1].x, state.tensors[0].y - state.tensors[1].y) >= 40, 'second one does not stack on the first');
});

test('colour for new tensors applies to new tensors', () => {
  $(`#newColor .sw[data-color="${OLIVE}"]`).click();
  eq(settings.newFill, OLIVE);
  $('#shapeLib [data-shape="circle"]').click();
  eq(state.tensors[0].fill, OLIVE);
});

test('changing a tensor shape uses the new default size', () => {
  const t = addTensor({ x: 0, y: 0 }); select(t.id);
  $('#right [data-action="setShape"][data-shape="square"]').click();
  eq([t.shape, t.w, t.h], ['square', SHAPES.square.w, SHAPES.square.h]);
});

test('Add network has four rows: MPS and MPO (sites), PEPS (columns × rows), TTN (layers)', () => {
  eq($$('#left .neticon').map(b => b.dataset.net), ['mps', 'mpo', 'peps', 'ttn']);
  eq($$('#left .netname').map(n => n.textContent), ['MPS', 'MPO', 'PEPS', 'TTN']);
  ok(/sites/.test($('#netMpsN').closest('.netfields').textContent), 'MPS sites');
  ok(/sites/.test($('#netMpoN').closest('.netfields').textContent), 'MPO sites');
  ok(/×/.test($('#netLx').closest('.netfields').textContent), 'PEPS a × b');
  ok(/layers/.test($('#netDepth').closest('.netfields').textContent), 'TTN layers');
});

test('each network row shows a picture in its colour', () => {
  const want = { mps: SLATEBLUE, mpo: TOMATO, peps: OLIVE, ttn: '#ffc400' };
  for (const [k, c] of Object.entries(want)) {
    const svg = $(`.neticon[data-net="${k}"] svg`);
    ok(svg && svg.querySelectorAll(`path[fill="${c}"]`).length >= 3, `${k} picture has ${c} tensors`);
  }
});

test('network pictures draw tensor edges and legs slightly thicker than the scaled-down network', () => {
  for (const k of ['mps', 'mpo', 'peps', 'ttn']) {
    const svg = $(`.neticon[data-net="${k}"] svg`);
    const c = { mps: SLATEBLUE, mpo: TOMATO, peps: OLIVE, ttn: '#ffc400' }[k];
    const tensors = [...svg.querySelectorAll(`path[fill="${c}"]`)], legs = [...svg.querySelectorAll('path[fill="none"]')];
    ok(tensors.length >= 3 && legs.length >= 1, `${k} has tensors and legs`);
    for (const t of tensors) near(+t.getAttribute('stroke-width'), 4 * NET_ICON_EDGE, 0.01, `${k} tensor edge ${NET_ICON_EDGE}× the 4 pt edge`);
    for (const l of legs) near(+l.getAttribute('stroke-width'), 4 * NET_ICON_EDGE, 0.01, `${k} legs ${NET_ICON_EDGE}× too`);
    ok(NET_ICON_EDGE > 1 && NET_ICON_EDGE <= 1.6, 'only slightly thicker');
  }
});

test('network pictures are centred and have the same proportions as the drawn networks', () => {
  for (const k of ['mps', 'mpo', 'peps', 'ttn']) {
    const svg = $(`.neticon[data-net="${k}"] svg`);
    ok(svg.getAttribute('viewBox') && !svg.hasAttribute('preserveAspectRatio'), `${k} scales to fit, centred`);
    reset();
    addPreset(netOptions(k, NET_ICON_SAMPLE[k]));
    const b = drawingBox();
    near(+svg.dataset.aspect, b.w / b.h, 0.02, `${k} proportions`);
    const vb = svg.getAttribute('viewBox').split(' ').map(Number);
    near(vb[2], b.w, 0.5, `${k} picture width matches`); near(vb[3], b.h, 0.5, `${k} picture height matches`);
    const r = svg.getBoundingClientRect(), br = svg.parentElement.getBoundingClientRect();
    near(r.left + r.width / 2, br.left + br.width / 2, 1, `${k} centred horizontally`);
    near(r.top + r.height / 2, br.top + br.height / 2, 1, `${k} centred vertically`);
  }
});

test('network fields have up/down arrows', async () => {
  for (const id of ['netMpsN', 'netMpoN', 'netLx', 'netLy', 'netDepth']) {
    const st = $('#' + id).closest('.stepper');
    ok(st && st.querySelector('[data-step="1"]') && st.querySelector('[data-step="-1"]'), `${id} has arrows`);
  }
  const up = $('#netMpsN').closest('.stepper').querySelector('[data-step="1"]');
  const down = $('#netMpsN').closest('.stepper').querySelector('[data-step="-1"]');
  up.click(); eq($('#netMpsN').value, '6', 'up');
  down.click(); down.click(); eq($('#netMpsN').value, '4', 'down');
  $('#netMpsN').value = 2; down.click(); eq($('#netMpsN').value, '2', 'stops at the minimum');
  $('#netDepth').value = 5; $('#netDepth').closest('.stepper').querySelector('[data-step="1"]').click();
  eq($('#netDepth').value, '5', 'stops at the maximum');
  eq(state.tensors.length, 0, 'arrows do not add a network');
  $('#netMpsN').value = 3; up.click(); addNet('mps');
  eq(state.tensors.length, 4, 'the network uses the new number');
});

test('adding a network selects it and can be undone', () => {
  addNet('mps');
  eq(sel.size, state.tensors.length + state.legs.length, 'everything selected');
  undo();
  eq(state.tensors.length, 0, 'undone');
  redo();
  eq(state.tensors.length, 5, 'redone');
});

test('Enter in a network field adds that network', () => {
  const f = $('#netMpoN'); f.value = 2;
  f.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  eq(state.tensors.length, 2);
  eq(state.tensors[0].fill, TOMATO);
});

/* ---------- left: Misc ---------- */
test('Misc shows picture buttons with their name below: Text, Line, Arrow, QR / SVD, Contract box (two, stacked), Bracket (three thin)', () => {
  const misc = sectionOf('Misc', '#left');
  eq([...misc.querySelectorAll('button')].map(b => b.getAttribute('aria-label')), ['Text', 'Line', 'Arrow', 'QR / SVD', 'Rounded rectangle contract box', 'Hand-drawn contract box', 'Round bracket', 'Square bracket', 'Curly bracket']);
  ok([...misc.querySelectorAll('button')].every(b => b.querySelector('svg') && !b.textContent.trim()), 'pictures only on the buttons');
  const tiles = [...misc.querySelectorAll('.misctile')];
  eq(tiles.map(t => t.querySelector('.cap').innerText.replace(/\s+/g, ' ')), ['Text', 'Line', 'Arrow', 'QR / SVD', 'Contract box', 'Bracket']);
  ok(['#btnLine', '#btnArrow', '#btnCut', '#btnBoxRect'].every(id => Math.abs($(id).getBoundingClientRect().top - $('#btnText').getBoundingClientRect().top) < 0.5), 'side by side in one row');
  eq(tiles[4].querySelector('.cap').innerHTML, 'Contract<br>box', 'on two lines');
  const r = id => $(id).getBoundingClientRect(), cap = tiles[4].querySelector('.cap').getBoundingClientRect();
  ok(r('#btnBoxHand').top >= r('#btnBoxRect').bottom, 'box buttons one on top of the other');
  ok(cap.top >= r('#btnBoxHand').bottom && tiles[0].querySelector('.cap').getBoundingClientRect().top >= r('#btnText').bottom, 'names below');
  const tx = r('#btnText');
  near(tx.width, tx.height, 0.5, 'the Text button is square');
  const shape = $('#shapeLib .shapebtn').getBoundingClientRect();
  near(tx.width, shape.width, 0.5, 'as big as a tensor button'); near(tx.left, shape.left, 0.5, 'lined up with the tensor column');
  near(r('#btnBoxHand').bottom - r('#btnBoxRect').top, tx.height, 0.5, 'the two box buttons together are as tall as Text');
  near(r('#btnBoxRect').width, tx.width, 0.5, 'and as wide: one square');
  ok($('#btnBoxHand svg rect[fill="tomato"]') && $('#btnBoxHand svg path[stroke-dasharray]'), 'a small pen drawing a dashed line');
  // Bracket: three thin buttons side by side, one square together, each showing its bracket
  const br = [...tiles[5].querySelectorAll('.miscbtn')].map(b => b.getBoundingClientRect());
  eq(tiles[5].querySelectorAll('.miscbtn').length, 3, 'three bracket buttons');
  ok(br.every(b => Math.abs(b.top - br[0].top) < 0.5 && b.width < tx.width / 3 && b.height > 2 * b.width), 'thin, side by side');
  near(br[2].right - br[0].left, tx.width, 0.5, 'together as wide as Text'); near(br[0].height, tx.height, 0.5, 'and as tall');
  ok([...tiles[5].querySelectorAll('.miscbtn svg')].every(s => s.querySelector('path')), 'each with its bracket');
});

test('Text adds a text box, selects it and focuses its field', () => {
  $('#btnText').click();
  eq(state.texts.length, 1);
  ok(sel.has(state.texts[0].id), 'selected');
  eq(rightTitles(), ['Selection', 'Text']);
  eq(document.activeElement, $('#right textarea.maintext'), 'text field focused');
});

test('Misc adds a rounded rectangle contract box: very pale, black dashed 3 pt edge, below everything', () => {
  const [a] = row3(); addOpenLeg(a.id, 'n');
  $('#btnBoxRect').click();
  eq(state.boxes.length, 1);
  const b = state.boxes[0];
  eq([...sel], [b.id], 'selected');
  const el = $(`#boxes path[data-id="${b.id}"]`);
  ok(el && $('#boxes').compareDocumentPosition($('#scene')) & Node.DOCUMENT_POSITION_FOLLOWING, 'on the box layer, below the tensors and legs');
  eq(el.getAttribute('fill'), '#efedfd', 'very pale mediumslateblue');
  eq(el.getAttribute('stroke'), '#000000', 'black edge');
  eq(+el.getAttribute('stroke-width'), 3, '3 pt');
  eq(el.getAttribute('stroke-dasharray'), '9 6', 'dashed edge');
  ok(/C/.test(el.getAttribute('d')), 'rounded corners');
  const icon = $('#btnBoxRect svg'), icon2 = $('#btnBoxHand svg');
  ok(icon && icon2, 'both buttons have a picture');
  ok($('#btnBoxHand').getBoundingClientRect().top >= $('#btnBoxRect').getBoundingClientRect().bottom, 'one above the other');
});

/* ---------- dragging from the left sidebar ---------- */
test('drag a shape from the sidebar onto the board', () => {
  const to = canvasPoint(0.3, 0.4);
  dragFromSidebar($('#shapeLib [data-shape="square"]'), to);
  eq(state.tensors.length, 1);
  const w = toWorld({ clientX: to[0], clientY: to[1] });
  near(state.tensors[0].x, w[0], 0.01); near(state.tensors[0].y, w[1], 0.01);
  eq(state.tensors[0].shape, 'square');
  ok(sel.has(state.tensors[0].id), 'selected');
  ok(!$('#dragGhost'), 'preview removed');
});

test('drag a network from the sidebar onto the board', () => {
  const to = canvasPoint(0.6, 0.5);
  $('#netMpsN').value = 3;
  dragFromSidebar($('.neticon[data-net="mps"]'), to);
  eq(state.tensors.length, 3);
  const w = toWorld({ clientX: to[0], clientY: to[1] });
  near(state.tensors.reduce((a, t) => a + t.x, 0) / 3, w[0], 0.01, 'centred on the drop point');
  near(state.tensors[0].y, w[1], 0.01);
  eq(sel.size, 3 + 2 + 3, 'whole network selected');
});

test('drag Misc items from the sidebar onto the board: text, line, arrow, QR / SVD, rounded box', () => {
  const cases = [['#btnText', 'text'], ['#btnBoxRect', 'box'], ['#btnLine', 'line'], ['#btnArrow', 'arrow'], ['#btnCut', 'cut']];
  cases.forEach(([id, kind], i) => {
    const to = canvasPoint(0.25 + 0.12 * i, 0.4 + 0.05 * i), w = toWorld({ clientX: to[0], clientY: to[1] });
    const el = $(id);
    pointer('pointerdown', el, center(el));
    pointer('pointermove', document.body, [center(el)[0] + 40, center(el)[1]]);
    ok($('#dragGhost') && $('#dragGhost svg').innerHTML.length > 20, `${kind}: a preview follows the pointer`);
    pointer('pointermove', document.body, to);
    pointer('pointerup', document.body, to);
    el.click(); // the click that ends a drag adds nothing more
    ok(!$('#dragGhost'), `${kind}: preview removed`);
    const id1 = [...sel][0];
    eq(sel.size, 1, `${kind}: the new one is selected`);
    const c = kind === 'text' ? [textById(id1).x, textById(id1).y] : kind === 'box' ? (b => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2])(boxBBox(boxById(id1)))
      : (q => [(q.p0[0] + q.p1[0]) / 2, (q.p0[1] + q.p1[1]) / 2])(lineById(id1));
    near(c[0], w[0], 0.5); near(c[1], w[1], 0.5, `${kind}: centred where it was dropped`);
    if (kind !== 'text' && kind !== 'box') eq(lineById(id1).kind, kind);
  });
  eq([state.texts.length, state.boxes.length, state.lines.length], [1, 1, 3], 'one of each, nothing added twice');
  // the hand-drawn box is not dragged: it is drawn
  const hand = $('#btnBoxHand');
  pointer('pointerdown', hand, center(hand));
  pointer('pointermove', document.body, canvasPoint(0.5, 0.5));
  ok(!$('#dragGhost'), 'no preview for the hand-drawn box');
  pointer('pointerup', document.body, canvasPoint(0.5, 0.5));
  eq(state.boxes.length, 1, 'and nothing dropped');
});

test('dragging snaps to half-grid points when snap is on', () => {
  settings.snap = true;
  dragFromSidebar($('#shapeLib [data-shape="circle"]'), canvasPoint(0.37, 0.41));
  const t = state.tensors[0];
  eq([t.x % SNAP, t.y % SNAP].map(v => Math.abs(v) < 1e-9), [true, true]);
});

test('drag preview shows the real size while dragging', () => {
  const el = $('.neticon[data-net="peps"]');
  pointer('pointerdown', el, center(el));
  pointer('pointermove', document.body, canvasPoint());
  const g = $('#dragGhost svg');
  ok(g, 'preview shown');
  reset(); // (keeps the pending drag)
  const vb = g.getAttribute('viewBox').split(' ').map(Number);
  near(+g.getAttribute('width'), vb[2] * view.k, 0.5, 'width at current zoom');
  pointer('pointerup', document.body, [5, 5]);
  eq(state.tensors.length, 0, 'dropping outside the board adds nothing');
  ok(!$('#dragGhost'), 'preview removed');
});

test('a drag that ends on its own button does not also count as a click', () => {
  const el = $('#shapeLib [data-shape="circle"]');
  const c = center(el);
  pointer('pointerdown', el, c);
  pointer('pointermove', document.body, [c[0] + 60, c[1]]);
  pointer('pointerup', el, c);
  el.click();
  eq(state.tensors.length, 0);
});

/* ---------- right: sections ---------- */
test('the right sidebar shows the sections that fit the selection', () => {
  eq(rightTitles(), ['Selection'], 'nothing selected');
  addNet('mps');
  const [t] = state.tensors, l = links()[0], o = openLegs()[0];
  for (const [what, ids, titles] of [
    ['a tensor', [t.id], ['Selection', 'Add a leg', 'Tensor']],
    ['a link', [l.id], ['Selection', 'Lines']],
    ['an open leg', [o.id], ['Selection', 'Lines']],
    ['both', [l.id, o.id], ['Selection', 'Lines (2)']],
    ['a whole network', [...state.tensors, ...state.legs].map(q => q.id), ['Selection', 'Add a leg', 'Align', 'Tensors (5)', 'Lines (9)']]
  ]) { select(...ids); eq(rightTitles(), titles, what); }
});

test('every sidebar section: options on the right of their names, all starting at one left edge, inside the sidebar', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 }), l = addLink(a.id, b.id), o = addOpenLeg(a.id, 'n');
  const w = addLine({ kind: 'arrow', p0: [0, 150], p1: [96, 150], bend: 10 }), c = addLine({ kind: 'cut', p0: [200, 100], p1: [200, 200] });
  const x = addText({ x: 0, y: 250 }), y = addText({ x: 100, y: 280 });
  commit(); select(a.id, b.id); clickRight('boxFit'); const bx = state.boxes[0];
  const rightEdge = $('#right').getBoundingClientRect().right;
  for (const [what, ids] of [['tensor', [a.id]], ['link', [l.id]], ['open leg', [o.id]], ['box', [bx.id]], ['arrow', [w.id]], ['cut', [c.id]], ['texts', [x.id, y.id]], ['all', [a.id, o.id, bx.id, w.id, c.id, x.id]]]) {
    select(...ids);
    for (const sec of $$('#right .sec').filter(s => !s.classList.contains('duo') && !['Selection', 'Add a leg', 'Align'].includes(s.querySelector('h2').textContent))) {
      const name = `${what}, ${sec.querySelector('h2').textContent}`;
      ok(!sec.querySelector('.sub'), `${name}: no names above options`);
      const rows = [...sec.children].filter(e => e.tagName !== 'H2');
      ok(rows.length && rows.every(r => r.classList.contains('row')), `${name}: everything in named rows`);
      const starts = rows.map(r => r.querySelector('.lbl').nextElementSibling.getBoundingClientRect().left);
      ok(starts.every(s => Math.abs(s - starts[0]) < 0.5), `${name}: one left edge (${starts.map(r2).join(', ')})`);
      for (const el of sec.querySelectorAll('.row *')) ok(el.getBoundingClientRect().right <= rightEdge + 0.5, `${name}: inside the sidebar`);
    }
  }
});

test('Selection options come in groups led by small pictures', () => {
  const groups = () => $$('#right .actgroup').map(g => g.dataset.group);
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 }), l = addLink(a.id, b.id), o = addOpenLeg(b.id, 'n');
  select(a.id);
  eq(groups(), ['selection'], 'one tensor: only the selection group');
  select(a.id, b.id);
  eq(groups(), ['selection', 'tensor', 'leg', 'box']);
  eq($$('#right .actgroup[data-group="tensor"] [data-action]').map(e => e.dataset.action), ['merge', 'matchSize']);
  eq($('#right [data-action="merge"]').textContent, 'Contract');
  eq($$('#right .actgroup[data-group="leg"] [data-action]').map(e => e.dataset.action), ['connect'], 'Connect is a leg option');
  select(l.id);
  eq(groups(), ['selection', 'leg']);
  ok($$('#right .actgroup[data-group="leg"] [data-action]').map(e => e.dataset.action).includes('level'), 'Level among the leg options');
  select(a.id, o.id);
  eq(groups(), ['selection', 'leg'], 'contract via a leg is a leg option');
  eq($$('#right .actgroup[data-group="selection"] [data-action]').map(e => e.dataset.action), ['selectNetwork', 'duplicate', 'delete'], 'a is part of a network');
  select(a.id, b.id, l.id);
  eq(groups(), ['selection', 'tensor', 'leg', 'box'], 'in this order');
  ok($('#right [data-group="selection"] .acticon svg rect'), 'selection: a small selection box');
  ok($('#right [data-group="tensor"] .acticon svg circle'), 'tensor: a small circle');
  ok($('#right [data-group="leg"] .acticon svg path[d*="C"]'), 'leg: a curvy leg');
  for (const ic of $$('#right .acticon')) ok(ic.getBoundingClientRect().width <= 22, 'small');
  for (const g of $$('#right .actgroup')) {
    const ir = g.querySelector('.acticon').getBoundingClientRect(), br = g.querySelector('.btn').getBoundingClientRect();
    ok(ir.right <= br.left, 'picture at the start of its group');
  }
});

test('buttons with a keyboard shortcut show it as a small key cap after their label (leg pad: in the corner)', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
  select(a.id, b.id);
  const tag = s => $(`#right ${s}`).dataset.key;
  eq(tag('[data-action="merge"]'), 'M'); eq(tag('[data-action="connect"]'), 'Space');
  eq(['n', 'w', 's', 'e'].map(d => tag(`.dirbtn[data-dir="${d}"]`)), ['W', 'A', 'S', 'D'], 'leg pad');
  ok(!$('#right [data-action="rotR"]').dataset.key && !$('#right [data-action="rotL"]').dataset.key, 'no keys on the turn buttons');
  const dup = $('#right [data-action="duplicate"]'), del = $('#right [data-action="delete"]');
  ok(!dup.dataset.key && !del.dataset.key, 'Duplicate and Delete: no key cap (no room beside Select network)');
  ok(/\((⌘|Ctrl\+)D\)$/.test(dup.title) && del.title === 'Delete (⌫)', 'their keys are in the tooltip');
  const m = $('#right [data-action="merge"]'), after = getComputedStyle(m, '::after');
  eq(after.content, '"M"', 'the key is drawn');
  eq(after.position, 'static', 'after the label, inside the button');
  eq([after.color, after.backgroundColor], ['rgb(123, 104, 238)', 'rgb(239, 236, 253)'], 'mediumslateblue on pale mediumslateblue');
  eq(after.fontSize, '10px', 'small');
  ok(m.scrollWidth <= Math.ceil(m.getBoundingClientRect().width), 'the button holds it');
  const w = $('#right .dirbtn[data-dir="n"]'), wa = getComputedStyle(w, '::after');
  eq([wa.position, wa.right, wa.bottom], ['absolute', '3px', '3px'], 'arrow buttons: in the bottom right corner');
  eq([wa.color, wa.backgroundColor], ['rgb(123, 104, 238)', 'rgb(239, 236, 253)']);
  const oa = addOpenLeg(a.id, 'e'), ob = addOpenLeg(b.id, 'w');
  select(oa.id, ob.id);
  eq(tag('[data-action="contractTogether"]'), 'Space', 'Connect for two open legs');
  eq(tag('[data-action="level"]'), '↵', 'Level for legs alone: Enter, as the return arrow');
  commit(); select(oa.id, b.id);
  eq(tag('[data-action="contractVia"]'), 'Space', 'Contract via this leg');
  const cv = $('#right [data-action="contractVia"]');
  ok(cv.scrollWidth <= Math.ceil(cv.getBoundingClientRect().width), 'the button holds it');
  key(' ');
  const n = state.legs.find(q => q.b && [q.a, q.b].sort().join() === [a.id, b.id].sort().join());
  ok(n && !legById(oa.id), 'Space: the open leg is now a link to the other tensor');
  eq([...sel], [n.id], 'the link selected');
  undo(); ok(legById(oa.id) && !legById(oa.id).b, 'one undo step');
  select(oa.id, a.id);
  ok(!$('#right [data-action="contractVia"]'), 'not with its own tensor');
  window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ' }));
  const lv = $('#right [data-action="level"]');
  ok(lv.scrollWidth <= Math.ceil(lv.getBoundingClientRect().width), 'the button holds it');
  select(a.id, oa.id);
  eq(tag('[data-action="level"]'), '↵', 'with a tensor too: wherever Level is');
});

test('Select network is the first Selection option for a tensor or leg in a network', () => {
  const acts = () => $$('#right .actgroup[data-group="selection"] [data-action]').map(e => e.dataset.action);
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), c = addTensor({ x: 192, y: 0 });
  const ab = addLink(a.id, b.id), bc = addLink(b.id, c.id), o = addOpenLeg(a.id, 'n');
  const lone = addTensor({ x: 0, y: 300 }), lo = addOpenLeg(lone.id, 'n');
  select(b.id);
  eq(acts(), ['selectNetwork', 'duplicate', 'delete'], 'first option');
  clickRight('selectNetwork');
  eq(new Set(sel), new Set([a.id, b.id, c.id, ab.id, bc.id, o.id]), 'all its tensors and legs');
  eq(acts(), ['duplicate', 'delete'], 'not offered once the whole network is selected');
  select(o.id);
  eq(acts()[0], 'selectNetwork', 'also from an open leg');
  clickRight('selectNetwork');
  ok(sel.has(c.id) && sel.has(bc.id), 'from a leg too');
  select(b.id);
  const row = $$('#right .actgroup[data-group="selection"] .btn').map(e => e.getBoundingClientRect());
  ok(row.every(r => Math.abs(r.top - row[0].top) < 0.5), 'Select network, Duplicate and the cross fit on one row');
  ok(row[2].right <= $('#right .actgroup[data-group="selection"]').getBoundingClientRect().right + 0.5, 'inside the sidebar');
  select(lone.id); eq(acts(), ['duplicate', 'delete'], 'a tensor on its own is not a network');
  select(lo.id); eq(acts(), ['duplicate', 'delete'], 'nor its open leg');
});

test('Delete is a red cross; Select network still selects the rest after a delete', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }); addLink(a.id, b.id);
  select(a.id);
  const del = $('#right [data-action="delete"]');
  eq(del.textContent.trim(), '', 'no word on it');
  eq(del.getAttribute('aria-label'), 'Delete'); eq(del.title, 'Delete (⌫)');
  ok(del.querySelector('svg path[stroke="tomato"]'), 'a cross in tomato red');
  clickRight('delete'); eq(state.tensors.length, 1);
  const t = state.tensors[0], u = addTensor({ x: 200, y: 0 }), l = addLink(t.id, u.id); refreshAll();
  select(t.id); clickRight('selectNetwork');
  eq(new Set(sel), new Set([t.id, u.id, l.id]));
});

/* ---------- right: Add a leg and Align ---------- */
test('Add a leg pad has 8 directions around the tensor picture', () => {
  const t = addTensor({ x: 0, y: 0 }); select(t.id);
  const sec = sectionOf('Add a leg');
  eq([...sec.querySelectorAll('.dirbtn')].map(b => b.dataset.dir), ['nw', 'n', 'ne', 'w', 'e', 'sw', 's', 'se']);
  ok(sec.querySelector('.dircenter svg'), 'tensor picture in the middle');
});

test('leg pad adds open legs in each direction, outside the tensor', () => {
  const t = addTensor({ x: 0, y: 0 }); select(t.id);
  const want = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0], ne: [1, -1], se: [1, 1], sw: [-1, 1], nw: [-1, -1] };
  for (const [d, v] of Object.entries(want)) {
    $(`#right .dirbtn[data-dir="${d}"]`).click();
    const l = state.legs[state.legs.length - 1];
    ok(Math.sign(Math.round(l.end[0])) === v[0] && Math.sign(Math.round(l.end[1])) === v[1], `${d} direction`);
    ok(Math.hypot(...l.end) > 24 + 10, `${d} leg sticks out`);
  }
  eq(openLegs().length, 8);
});

test('a leg added beside others goes into a free lane; the legs already there stay put', () => {
  const t = addTensor({ x: 0, y: 0 }); select(t.id);
  $('#right .dirbtn[data-dir="n"]').click(); const a0 = JSON.stringify(openLegs()[0]); $('#right .dirbtn[data-dir="n"]').click();
  const [a, b] = openLegs();
  ok(Math.abs(endOff(a)[0] - endOff(b)[0]) > 5, 'different attachment points'); eq(JSON.stringify(a), a0, 'the first one stays');
  // a tall rectangle with a link in the middle of its left side and an open leg lower down: a new left leg goes
  // beside the link, and the open leg stays where it was
  const r = addTensor({ shape: 'rect', x: 300, y: 0 }); r.h = 240; addLink(addTensor({ x: 156, y: 0 }).id, r.id);
  const o = legFrom(addOpenLeg(r.id, 'w'), [0, 96]); const p0 = legGeom(o).p0; select(r.id);
  $('#right .dirbtn[data-dir="w"]').click();
  const n = state.legs[state.legs.length - 1], q = legGeom(n).p0;
  eq(legGeom(o).p0, p0, 'the lower leg stays');
  near(q[0], 300 - r.w / 2, 1e-6, 'the new one leaves the left side');
  ok(Math.abs(q[1]) >= LANE_GAP - 1e-6 && Math.abs(q[1] - 96) >= LANE_GAP - 1e-6, 'clear of the link and the other leg (' + q[1] + ')');
});

test('Align appears with two or more tensors, on the right of Add a leg, which stays put', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 30 });
  const place = () => {
    const pad = $('#right .dirpad').getBoundingClientRect(), h = $$('#right h2').find(x => x.textContent === 'Add a leg').getBoundingClientRect();
    return { left: pad.left, below: pad.top - h.top, sec: $('#right .dirpad').closest('.sec').getBoundingClientRect().left };
  };
  select(a.id);
  ok(!rightTitles().includes('Align'), 'one tensor: no Align');
  const one = place();
  near(one.left - one.sec, parseFloat(css($('#right .sec'), 'padding-left')), 0.5, 'on the left of its section');
  select(a.id, b.id);
  ok(rightTitles().includes('Align'), 'two tensors: Align');
  const two = place();
  near(two.left, one.left, 0.5, 'same place across');
  near(two.below, one.below, 0.5, 'same place under its title');
  const head = $('#right .duo .duohead'), [h1, h2] = head.querySelectorAll('h2');
  near(h1.getBoundingClientRect().top, h2.getBoundingClientRect().top, 1, 'same row');
  ok(h2.getBoundingClientRect().left > h1.getBoundingClientRect().right, 'Align on the right');
  ok(parseFloat(css(head, 'border-bottom-width')) >= 2, 'one line under both');
  eq([css(h1, 'border-bottom-style'), css(h2, 'border-bottom-style')], ['none', 'none'], 'no separate lines');
  const pad = $('#right .duo .dirpad').getBoundingClientRect(), grid = $('#right .duo .aligngrid').getBoundingClientRect();
  ok(grid.left >= pad.right, 'buttons side by side');
  ok(grid.right <= $('#right').getBoundingClientRect().right, 'fits in the sidebar');
  select(addLink(a.id, b.id).id);
  ok(!rightTitles().includes('Align'), 'a link alone: no Align');
});

test('Align has the eight standard buttons with mediumslateblue icons', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 30 }); select(a.id, b.id);
  const bs = $$('#right .aligngrid [data-action="align"]');
  eq(bs.map(q => q.dataset.how), ['left', 'hcenter', 'right', 'top', 'vcenter', 'bottom', 'dh', 'dv']);
  for (const q of bs) {
    ok(q.title, `${q.dataset.how} has a tooltip`);
    ok(q.querySelector('svg [fill="mediumslateblue"]'), `${q.dataset.how} icon is mediumslateblue`);
  }
});

/* ---------- right: Connect ---------- */
test('two open legs with one tensor selected: no Connect (it would join the legs, Space would not)', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
  for (const legs of [[addOpenLeg(a.id, 'n'), addOpenLeg(a.id, 's')], [addOpenLeg(a.id, 'e'), addOpenLeg(b.id, 'w')]]) {
    select(a.id, legs[0].id, legs[1].id);
    ok(!$('#right [data-action="contractTogether"]') && !$('#right [data-action="connect"]'), 'no Connect');
    select(legs[0].id, legs[1].id);
    ok($('#right [data-action="contractTogether"]'), 'the legs alone: Connect');
    select(a.id, b.id, legs[0].id, legs[1].id);
    ok($('#right [data-action="contractTogether"]') && $('#right [data-action="connect"]'), 'two tensors and the legs: Connect and Connect legs');
  }
});

/* ---------- right: tensors and lines ---------- */
test('tensor properties from the Tensor panel', () => {
  const t = addTensor({ x: 0, y: 0 }); select(t.id);
  $(`#right .sw[data-field="fill"][data-color="${GOLD}"]`).click();
  eq(t.fill, GOLD);
  setField($('#right input[data-prop="w"]'), 60);
  eq(t.w, 60);
  setField($('#right input[data-prop="tlabel"]'), 'A_i');
  eq(t.label.text, 'A_i');
});

test('Size is only offered for one tensor', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 });
  select(a.id);
  ok($('#right input[data-prop="w"]') && $('#right input[data-prop="h"]'), 'one tensor: size');
  select(a.id, b.id);
  ok(!$('#right input[data-prop="w"]') && !$('#right input[data-prop="h"]'), 'two tensors: no size');
  ok($('#right input[data-prop="sw"]'), 'edge width still there');
});

test('Tensor: the colours in one line on the right of their name; Edge one row below: colour chip, then width', () => {
  const t = addTensor({ x: 0, y: 0 }); select(t.id);
  const fill = $('#right .sw[data-field="fill"]').closest('.swatches'), chip = $('#right .chip[data-colorpop="stroke"]'), w = $('#right input[data-prop="sw"]');
  eq(fill.closest('.row').querySelector('.lbl').textContent, 'Color');
  eq(fill.children.length, 8, '8 choices');
  eq(new Set([...fill.children].map(s => Math.round(s.getBoundingClientRect().top))).size, 1, 'one line');
  const row = chip.closest('.row');
  eq([row.querySelector('.lbl').textContent, w.closest('.row') === row], ['Edge', true], 'colour and width in the Edge row');
  ok(row.getBoundingClientRect().top >= fill.getBoundingClientRect().bottom, 'below Color');
  near(chip.getBoundingClientRect().left, fill.getBoundingClientRect().left, 0.5, 'lined up');
  ok(chip.getBoundingClientRect().right < w.getBoundingClientRect().left, 'the colour first');
  const size = q => [q.offsetWidth, q.offsetHeight];
  eq(size(chip), size($('#right .chip[data-colorpop="tlabel"]')), 'as big as the text colour');
  ok(!$('#right .sw[data-field="stroke"]') && !$('#right input[data-prop="dash"]'), 'no palette, nothing to dash');
  pickChip('stroke', TOMATO);
  eq([t.stroke, cssHex(css($('#right .chip[data-colorpop="stroke"]'), 'background-color'))], [TOMATO, TOMATO], 'sets the edge colour and shows it');
  pickChip('stroke', 'none');
  eq(t.stroke, 'none'); ok($('#right .chip[data-colorpop="stroke"]').classList.contains('none'), 'no edge: crossed out');
});

test('line properties from the Lines panel', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 0 });
  const l = addLink(a.id, b.id); select(l.id);
  pickChip('legColor', TOMATO);
  eq(l.color, TOMATO);
  const d = $('#right input[data-prop="dash"]'); d.checked = true; d.dispatchEvent(new Event('change', { bubbles: true }));
  ok(legById(l.id).dash, 'dashed');
});

test('Lines: colour, width and length first, the text options last', () => {
  const a = addTensor({ x: 0, y: 0 }), o = addOpenLeg(a.id, 'n');
  select(o.id);
  const sec = $$('#right .sec').find(s => /^Lines/.test(s.querySelector('h2').textContent));
  const y = s => sec.querySelector(s).getBoundingClientRect().top;
  const line = sec.querySelector('.chip[data-colorpop="legColor"]').closest('.row'), parts = ['.chip', 'input[data-prop="lw"]', 'input[data-prop="dash"]'].map(q => line.querySelector(q).getBoundingClientRect());
  ok(parts[0].right < parts[1].left && parts[1].right < parts[2].left, 'colour, width and dashed in one row');
  ok(parts.every(r => Math.abs(r.top + r.height / 2 - parts[0].top - parts[0].height / 2) < 4), 'on one line');
  ok(line.querySelector('.tick').getBoundingClientRect().right <= sec.getBoundingClientRect().right, 'it fits');
  ok(y('input[data-prop="lw"]') < y('input[data-prop="llen"]'), 'then length');
  ok(y('input[data-prop="llen"]') < y('input.maintext'), 'then the text');
  ok(y('input.maintext') < y('input[data-prop="lsize"]'), 'font size and colour at the very end');
  eq(line.querySelector('.lbl').textContent, 'Line');
  eq(sec.lastElementChild, sec.querySelector('input[data-prop="lsize"]').closest('.row'), 'nothing after the text options');
});

test('typing a leg label shows Place label / Align labels at once, and the typing carries on', () => {
  const a = addTensor({ x: 0, y: 0 }), o = addOpenLeg(a.id, 's'), q = addOpenLeg(a.id, 'e');
  commit(); select(o.id, q.id);
  ok(!$('#right [data-action="placeLabel"]'), 'no labels yet: no options');
  const type = s => { const f = document.activeElement; f.value = s; f.setSelectionRange(s.length, s.length); f.dispatchEvent(new Event('input', { bubbles: true })); };
  const f0 = $('#right input[data-prop="llabel"]'); f0.focus();
  type('d');
  ok($('#right [data-action="placeLabel"]') && $('#right [data-action="alignLabels"]'), 'Place label and Align labels right away');
  eq(document.activeElement && document.activeElement.dataset.prop, 'llabel', 'still typing in the label box');
  eq([document.activeElement.selectionStart, document.activeElement.selectionEnd], [1, 1], 'the caret where it was');
  type('d_1');
  eq(document.activeElement.dataset.prop, 'llabel'); eq(legById(o.id).label.text, 'd_1');
  type('');
  ok(!$('#right [data-action="placeLabel"]'), 'cleared: the options go');
  eq(document.activeElement.dataset.prop, 'llabel', 'and the box keeps the typing');
  document.activeElement.blur();
  undo(); eq(legById(o.id).label.text, 'd_1', 'clearing it is an undo step');
  undo(); eq(legById(o.id).label.text, 'd', 'and so is writing it');
});

/* ---------- right: texts ---------- */
test('text options: "Text" and the box on one row, font size, colour, italic and font below it, without words; labels start in Computer Modern italic', () => {
  const a = addTensor({ x: 0, y: 0, label: { text: 'A' } }), b = addTensor({ x: 96, y: 0 }), l = addLink(a.id, b.id, { label: { text: 'i' } });
  const x = addText({ x: 0, y: 200, text: 'hi' }); commit();
  for (const [id, size, chip] of [[a.id, 'tsize', 'tlabel'], [l.id, 'lsize', 'llabel'], [x.id, 'xsize', 'textColor']]) {
    select(id);
    const box = $('#right .maintext'), tr = box.closest('.row');
    eq(tr.querySelector('.lbl').textContent, 'Text', `${size}: "Text" before the box`);
    const sz = $(`#right input[data-prop="${size}"]`), ch = $(`#right [data-colorpop="${chip}"]`);
    eq(sz.closest('.row'), ch.closest('.row'), `${size}: size and colour on one row`);
    eq(sz.closest('.row').previousElementSibling, tr, 'right below the text row');
    near(sz.getBoundingClientRect().left, box.getBoundingClientRect().left, 0.5, 'lined up with the text box');
    ok(ch.getBoundingClientRect().left > sz.getBoundingClientRect().right, 'colour after the size');
    ok(Math.abs(ch.getBoundingClientRect().top + ch.getBoundingClientRect().height / 2 - sz.getBoundingClientRect().top - sz.getBoundingClientRect().height / 2) < 1, 'same height');
    eq(sz.title, 'Font size');
    ok(!/Font size|Font colou?r/.test($('#right').textContent), 'no "Font size" / "Font color" words');
    const gap = box.getBoundingClientRect().left - tr.querySelector('.lbl').getBoundingClientRect().left;
    ok(gap <= 46.5, `${size}: the box sits close to "Text", in the one name column (${r2(gap)} px from it)`);
    // italic: after the colour on that row, inside the sidebar; each click turns it on or off, one undo step
    const o = () => (id === x.id ? textById(id) : id === a.id ? tensorById(id).label : legById(id).label), btn = () => $('#right [data-action="textItalic"]');
    const ib = btn().getBoundingClientRect();
    ok(ib.left > ch.getBoundingClientRect().right && ib.right <= $('#right').getBoundingClientRect().right && btn().closest('.row') === sz.closest('.row'), `${size}: I after the colour`);
    eq(btn().title, 'Italic');
    // the font: two buttons after it, the one in use ringed
    const isText = id === x.id, fonts = () => $$('#right [data-action="textFont"]'), el = () => $(`#scene text[data-role="${isText ? 'text' : chip}"][data-id="${id}"]`);
    eq([o().font, o().italic], isText ? ['sans', false] : ['cm', true], `${size}: labels start in Computer Modern italic, texts in DejaVu Sans`);
    eq(fonts().map(q => [q.title, q.classList.contains('on')]), [['Computer Modern', !isText], ['DejaVu Sans', isText]]);
    ok([btn(), ...fonts()].map(q => q.getBoundingClientRect()).every(q => Math.abs(q.width - 28) < 0.5 && q.right <= $('#right .sec').getBoundingClientRect().right), 'not squeezed, inside the sidebar');
    const other = isText ? 'cm' : 'sans', was = o().font;
    $(`#right [data-font="${other}"]`).click();
    eq([o().font, el().getAttribute('font-family').includes(CM_FAMILY)], [other, isText], 'the other one: drawn in it');
    undo(); eq(o().font, was, 'undo: one step');
    if (!isText) { btn().click(); eq([o().italic, el().getAttribute('font-style')], [false, null], 'italic off: upright'); }
    btn().click();
    eq([o().italic, btn().classList.contains('on')], [true, true], `${size}: on, the button ringed`);
    eq(el().getAttribute('font-style'), 'italic', 'drawn italic');
    btn().click(); eq(o().italic, false, 'off again');
    undo(); eq(o().italic, true, 'undo: one step a click');
  }
  select(a.id); eq($('#right input.maintext').placeholder, 'e.g. U^\\dagger', 'tensor hint');
  select(l.id); eq($('#right input.maintext').placeholder, 'e.g. \\chi', 'leg hint');
});

test('free text takes LaTeX like labels', () => {
  $('#btnText').click();
  const x = state.texts[0], box = $('#right textarea.maintext');
  eq(box.placeholder, 'e.g. \\alpha', 'the hint');
  ok(/LaTeX/.test(box.title), 'and the tooltip');
  setField(box, '\\alpha_i^{\\dagger}');
  eq(x.text, '\\alpha_i^{\\dagger}');
  const it = buildScene(null, true).find(q => q.id === x.id);
  eq(it.lines, [[{ text: 'α', scale: 1, shift: 0 }, { text: 'i', scale: SCRIPT_SCALE, shift: SCRIPT_SHIFT._ }, { text: '†', scale: SCRIPT_SCALE, shift: SCRIPT_SHIFT['^'], stack: 1, stackEnd: true }]], 'a Greek letter with a sub- and superscript, stacked');
  const el = $(`#scene text[data-id="${x.id}"]`);
  eq(el.textContent, 'αi†', 'drawn that way'); eq(el.querySelectorAll('tspan').length, 3);
});

const runsOf = x => textRuns(buildScene(null, true).find(q => q.id === x.id));
test('free text has several lines: ⇧Enter types a new one, the block stays centred on its point', () => {
  $('#btnText').click();
  const x = state.texts[0], area = $('#right textarea.maintext');
  const keyIn = mods => !area.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...mods }));
  ok(!keyIn({ shiftKey: true }) && keyIn({}), '⇧Enter types a new line, Enter does not');
  setField(area, 'ab', 'input');
  const one = textBox(x);
  eq(area.rows, 1, 'one row');
  setField(area, 'ab\nA_i\nlonger line', 'input');
  eq([x.text, area.rows], ['ab\nA_i\nlonger line', 3], 'three lines, three rows');
  area.dispatchEvent(new Event('change', { bubbles: true }));
  const ys = [...new Set(runsOf(x).filter(r => r.size === x.size).map(r => r.y))];
  eq(ys.length, 3, 'drawn on three lines');
  near(ys[1] - ys[0], TEXT_LINE * x.size, 0.01, 'TEXT_LINE apart'); near((ys[0] + ys[2]) / 2, x.y + x.size * 0.36, 0.01, 'the block centred on its point');
  eq($$(`#scene text[data-id="${x.id}"] tspan[x]`).length, 2, 'each line after the first starts again at the point');
  ok(2 * textBox(x).hh > 2 * TEXT_LINE * x.size + x.size && textBox(x).hh > one.hh, 'its box (selection, Align) holds all the lines');
});

test('free text is lined up left, centred or right at its point, and stays where it is', () => {
  $('#btnText').click(); setField($('#right textarea.maintext'), 'ab\nA_i\nlonger line');
  const x = state.texts[0];
  const how = () => $$('#right [data-action="textAlign"]').map(b => [b.dataset.how, b.classList.contains('on')]);
  eq(how(), [['left', false], ['center', true], ['right', false]], 'three buttons, centred by default');
  const sz = $('#right input[data-prop="xsize"]').getBoundingClientRect(), R = $('#right').getBoundingClientRect();
  ok($$('#right [data-action="textAlign"]').map(b => b.getBoundingClientRect()).every(r => r.top > sz.bottom && r.right <= R.right), 'on a row of their own under the size (it has italic), inside the sidebar');
  near($('#right [data-action="textAlign"]').getBoundingClientRect().left, sz.left, 0.5, 'lined up with the size');
  const lineEnds = () => { // [start, end] of each line (sub- and superscripts sit at most 0.4 em off its baseline)
    const byLine = {};
    for (const q of runsOf(x)) { const i = Math.round((q.y - x.y - 0.36 * x.size) / (TEXT_LINE * x.size)); (byLine[i] = byLine[i] || []).push(q); }
    return Object.values(byLine).map(q => [q[0].x, q[q.length - 1].x + q[q.length - 1].width]);
  };
  const box0 = textWorldBox(x);
  $('#right [data-action="textAlign"][data-how="left"]').click();
  eq([x.align, how()[0][1]], ['left', true], 'left picked');
  lineEnds().forEach(([s]) => near(s, x.x, 0.01, 'every line starts at the point'));
  ['x0', 'x1', 'y0', 'y1'].forEach(k => near(textWorldBox(x)[k], box0[k], 1, `the text stays put (${k})`));
  $('#right [data-action="textAlign"][data-how="right"]').click();
  lineEnds().forEach(([, e]) => near(e, x.x, 0.01, 'every line ends at the point'));
  ['x0', 'x1'].forEach(k => near(textWorldBox(x)[k], box0[k], 1, `still in place (${k})`));
  ok(/text-anchor="end"/.test(prepareExport().body), 'exported lined up on the right');
  undo(); eq(textById(x.id).align, 'left', 'undo: one step each');
  loadDoc({ tensors: [], legs: [], texts: [{ id: 'x1', text: 'a' }, { id: 'x2', text: 'b', align: 'middle' }, { id: 'x3', text: 'c', align: 'right' }] });
  eq(state.texts.map(t => t.align), ['center', 'center', 'right'], 'files: centred unless left or right');
});

test('Text section: Turn and Align on the right of their names, all lined up with the text box', () => {
  const a = addText({ x: 0, y: 0, text: 'one', rot: 0 }), b = addText({ x: 0, y: 96, text: 'two', rot: 30 });
  commit(); select(a.id, b.id);
  const sec = sectionOf('Texts (2)');
  ok(sec, 'the Texts section');
  const rows = [...sec.querySelectorAll('.row')], byName = n => rows.find(r => r.querySelector('.lbl').textContent === n);
  ok(!byName('Angle'), 'no separate Angle row');
  ok(!sec.querySelector('.sub'), 'no names above the buttons');
  const left = el => el.getBoundingClientRect().left, mid = el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
  const field = left(sec.querySelector('.textfield')), turn = byName('Turn'), align = byName('Align');
  ok(turn && align, 'Turn and Align rows');
  near(left(turn.querySelector('.ibtn')), field, 0.5, 'Turn buttons start where the text box does');
  near(left(align.querySelector('.ibtn')), field, 0.5, 'and Align');
  near(left(sec.querySelector('[data-prop="xsize"]')), field, 0.5, 'and the font size');
  ok(left(turn.querySelector('.ibtn')) >= turn.querySelector('.lbl').getBoundingClientRect().right, 'on the right of the name');
  near(mid(align.querySelector('.lbl')), mid(align.querySelector('.ibtn')), 2, 'Align level with its first row');
  ok(turn.querySelector('[data-prop="xrot"]'), 'the angle in the Turn row');
  const tops = [...align.querySelectorAll('.ibtn')].map(e => Math.round(e.getBoundingClientRect().top));
  eq(new Set(tops.slice(0, 6)).size, 1, 'the six edge and centre options on one line');
  ok(tops[6] > tops[0] && tops[6] === tops[7], 'the two spreads on the next');
  near(left(align.querySelectorAll('.ibtn')[6]), field, 0.5, 'which starts at the same left edge');
  clickRight('textRotR');
  eq([textById(a.id).rot, textById(b.id).rot], [90, 120], 'each text turns right, about its own point');
  eq([textById(a.id).x, textById(a.id).y, textById(b.id).x, textById(b.id).y], [0, 0, 0, 96], 'in place');
  clickRight('textRotL'); clickRight('textRotL');
  eq([textById(a.id).rot, textById(b.id).rot], [-90, -60], 'and left');
  undo(); eq([textById(a.id).rot, textById(b.id).rot], [0, 30], 'one undo step a click');
  select(a.id);
  const one = sectionOf('Text');
  ok(one.querySelector('[data-action="textRotR"]') && !one.querySelector('[data-action="alignText"]'), 'one text: Turn, no Align');
});

/* ---------- right: contract boxes and cuts ---------- */
test('contract box: Color and Edge rows like a tensor\'s, colours with dashed edges', () => {
  const [a, b] = row3();
  select(a.id, b.id); clickRight('boxFit');
  const sec = sectionOf('Contract box');
  eq([...sec.querySelectorAll('.row .lbl')].map(s => s.textContent), ['Color', 'Edge']);
  const sws = [...sec.querySelector('.sw.pale').closest('.swatches').children];
  eq(sws.length, 6, '6 colours');
  eq(new Set(sws.map(s => Math.round(s.getBoundingClientRect().top))).size, 1, 'one line');
  eq(sec.querySelector('.chip[data-colorpop="boxStroke"]').closest('.row'), sec.querySelector('input[data-prop="boxsw"]').closest('.row'), 'edge colour and width in one row');
  for (const [i, sw] of sec.querySelectorAll('.sw.pale').entries()) {
    eq(css(sw, 'border-top-style'), 'dashed', `${sw.dataset.color}: dashed edge`);
    eq(cssHex(css(sw, 'border-top-color')), strongColors()[i], 'in the palette colour');
  }
});

test('contract box: no colour, like no edge on a tensor; still picked by a click inside', () => {
  const [a, b] = row3();
  select(a.id, b.id); clickRight('boxFit');
  const box = state.boxes[0];
  select(box.id);
  const none = $('#right .sw[data-field="boxColor"]');
  eq(none.dataset.color, 'none', 'first choice: none');
  ok(none.classList.contains('none'), 'the same look as no edge');
  select(a.id); openChip('stroke'); const edgeNone = css($('#colorPop .sw[data-color="none"]'), 'background-image');
  eq(edgeNone, (closeColorPop(), select(box.id), css($('#right .sw[data-field="boxColor"][data-color="none"]'), 'background-image')), 'same icon');
  $('#right .sw[data-field="boxColor"][data-color="none"]').click();
  eq(boxById(box.id).color, 'none');
  ok($('#right .sw[data-field="boxColor"][data-color="none"]').classList.contains('on'), 'shown as chosen');
  ok(!$('#right .sw.custom[data-pick="boxColor"]').classList.contains('on'), 'not as a custom colour');
  const it = buildScene(null, true).find(q => q.role === 'box');
  eq(it.fill, 'none', 'drawn without a fill');
  ok(!/pointer-events/.test(itemSVG(it, false)), 'exports: just no fill');
  // a click inside (away from the tensors) still finds the box
  const bb = boxBBox(boxById(box.id)), inside = [(bb.x0 + bb.x1) / 2, bb.y0 + 6];
  const hit = document.elementFromPoint(...toClient(inside));
  ok(hit && hit.dataset.role === 'box' && hit.dataset.id === box.id, 'the box takes clicks inside');
  undo(); ok(boxById(box.id).color !== 'none', 'one undo step');
});

test('QR / SVD: pick a label (yellow; pick it again for none), turn and reflect; no colour or width', () => {
  let c = addLine({ kind: 'cut', p0: [0, 0], p1: [96, 96] });
  select(c.id);
  eq(rightTitles(), ['Selection', 'QR / SVD']);
  ok(!$('#right [data-field="lineColor"]') && !$('#right input[data-prop="wsw"]') && !$('#right input[data-prop="wdash"]'), 'no colour, width or dashes');
  ok(!$('#right [data-action="reverseLine"]'), 'no Reverse');
  const lab = name => $(`#right .cutlabel[data-label="${name}"]`);
  eq([...$$('#right .cutlabel')].map(b => b.textContent), ['QR', 'SVD']);
  ok(!$('#right .cutlabel.on'), 'no label at first');
  ok(!buildScene(null, true).some(it => it.id === c.id && it.role === 'linelabel'), 'nothing written');
  lab('SVD').click();
  eq(c.label, 'SVD');
  ok(lab('SVD').classList.contains('on') && !lab('QR').classList.contains('on'), 'SVD picked');
  eq(getComputedStyle(lab('SVD')).backgroundColor, 'rgb(255, 196, 0)', 'palette yellow');
  const t = buildScene(null, true).find(it => it.id === c.id && it.role === 'linelabel');
  ok(t && t.lines.length === 1 && t.lines[0].map(q => q.text).join('') === 'SVD', 'written beside the line');
  const d = Math.abs((t.x - 48) - (t.y - 48)) / Math.SQRT2;
  ok(d > CUT_SW / 2 + 4 && d < 60, 'beside the middle: ' + d.toFixed(1));
  ok($$('#halo circle').length >= 1, 'the label has a halo too');
  lab('QR').click();
  eq(c.label, 'QR', 'the other one instead');
  lab('QR').click();
  eq(c.label, '', 'picked again: no label');
  ok(!$('#right .cutlabel.on'));
  undo(); eq(lineById(c.id).label, 'QR', 'undo');
  // turning about the middle
  select(c.id); c = lineById(c.id);
  clickRight('cutRotR');
  eq([c.p0, c.p1], [[96, 0], [0, 96]], 'rotated right 90°');
  clickRight('cutRotL');
  eq([c.p0, c.p1], [[0, 0], [96, 96]], 'and back');
  clickRight('cutFlipH');
  eq([c.p0, c.p1], [[96, 0], [0, 96]], 'reflected left to right');
  clickRight('cutFlipV');
  eq([c.p0, c.p1], [[96, 96], [0, 0]], 'reflected up and down');
});

test('Turn options sit on the Turn row; Straighten below, lined up with them', () => {
  const a = addLine({ kind: 'arrow', p0: [0, 0], p1: [96, 0], bend: 20 }), c = addLine({ kind: 'cut', p0: [0, 100], p1: [96, 196] });
  select(a.id, c.id);
  for (const k of ['line', 'cut']) {
    const b = $(`#right [data-action="${k}RotL"]`), r = b.closest('.row');
    ok(r && r.querySelector('.lbl').textContent === 'Turn', `${k}: on the Turn row`);
    eq(r.querySelectorAll('.ibtn').length, 4, `${k}: all four`);
  }
  const st = $('#right [data-action="lineStraight"]'), turn = $('#right [data-action="lineRotL"]');
  ok(st.closest('.row') !== turn.closest('.row'), 'Straighten on its own row');
  near(st.getBoundingClientRect().left, turn.getBoundingClientRect().left, 0.5, 'lined up on the left');
  ok(st.getBoundingClientRect().top >= turn.getBoundingClientRect().bottom, 'below');
});

/* ---------- colours ---------- */
test('edge and line colours: black, white, then the palette colours, without beige', () => {
  const want = [BLACK, WHITE, SLATEBLUE, TOMATO, OLIVE, GOLD];
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), l = addLink(a.id, b.id);
  select(a.id);
  eq(chipColors('stroke'), ['none', ...want], 'tensor edge, no edge first');
  ok($('#colorPop .swatches').lastElementChild.matches('.sw.custom[data-pick="stroke"]'), 'and any colour the last');
  eq($$('#right .sw[data-field="fill"]').map(s => s.dataset.color), [...PALETTE, BLACK, WHITE], 'tensor colour is unchanged (with beige)');
  select(l.id);
  eq(chipColors('legColor'), want, 'line colour');
  select(a.id, b.id); clickRight('boxFit');
  eq(chipColors('boxStroke'), want, 'contract box edge');
  select(l.id); pickChip('legColor', WHITE);
  eq(l.color, WHITE, 'white can be picked for a line');
});

test('the palette marks black for what is black, not the custom colour', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), l = addLink(a.id, b.id);
  const marked = field => { openChip(field); return $$('#colorPop .sw.on'); };
  select(a.id);
  eq(marked('stroke').map(s => s.dataset.color), [BLACK], 'edge: the black swatch is marked');
  select(l.id);
  eq(marked('legColor').map(s => s.dataset.color), [BLACK], 'leg: black marked');
  select(a.id); $('#right [data-action="setShape"][data-shape="dot"]').click();
  eq(tensorById(a.id).fill, BLACK, 'turning a tensor into a dot makes it black');
});

test('font colour is one rounded chip, not a row of circles', () => {
  const t = addTensor({ x: 0, y: 0 });
  const a = addTensor({ x: 100, y: 0 }), l = addLink(t.id, a.id);
  const x = addText({});
  for (const [id, field] of [[t.id, 'tlabel'], [l.id, 'llabel'], [x.id, 'textColor']]) {
    select(id);
    const chip = $(`#right .chip[data-colorpop="${field}"]`);
    ok(chip, `${field} chip`);
    ok(parseFloat(css(chip, 'border-top-left-radius')) > 0 && chip.offsetWidth > chip.offsetHeight, `${field} chip is a rounded rectangle`);
    ok(!$(`#right .sw[data-field="${field}"]`), `${field} has no swatch row`);
  }
});

test('clicking the font colour chip opens the colour menu and applies a colour', () => {
  const t = addTensor({ x: 0, y: 0 }); commit(); select(t.id);
  const pop = $('#colorPop');
  ok(pop.classList.contains('hidden'), 'closed at first');
  $('#right .chip[data-colorpop="tlabel"]').click();
  ok(!pop.classList.contains('hidden'), 'opens');
  eq([...pop.querySelectorAll('.sw[data-color]')].map(s => s.dataset.color), [...PALETTE, BLACK, WHITE], 'all colours, no automatic');
  pop.querySelector(`.sw[data-color="${TOMATO}"]`).click();
  eq(t.label.color, TOMATO);
  ok(pop.classList.contains('hidden'), 'closes after choosing');
  eq(css($('#right .chip[data-colorpop="tlabel"]'), 'background-color'), 'rgb(255, 99, 71)', 'chip shows the colour');
  undo(); eq(state.tensors[0].label.color, BLACK, 'undoable');
});

test('colour menu closes on a click elsewhere and on Escape', () => {
  const t = addTensor({ x: 0, y: 0 }); select(t.id);
  $('#right .chip[data-colorpop="tlabel"]').click();
  document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  ok($('#colorPop').classList.contains('hidden'), 'click elsewhere');
  $('#right .chip[data-colorpop="tlabel"]').click();
  key('Escape');
  ok($('#colorPop').classList.contains('hidden'), 'Escape');
});

test('every palette ends with our own colour picker, not the browser’s', () => {
  ok(!$$('input[type="color"]').length, 'no browser colour inputs anywhere');
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), l = addLink(a.id, b.id); commit();
  select(a.id);
  const onChip = f => { openChip(f); return !!$(`#colorPop .sw.custom[data-pick="${f}"]`); };
  ok($('#right .sw.custom[data-pick="fill"]') && onChip('stroke'), 'tensor colour and edge');
  ok($('#left .sw.custom[data-pick="newFill"]'), 'colour for new tensors');
  select(l.id); ok(onChip('legColor'), 'line colour');
  select(a.id, b.id); clickRight('boxFit');
  ok($('#right .sw.custom[data-pick="boxColor"]') && onChip('boxStroke'), 'contract box colour and edge');
});

test('colour picker: one hex field, applied as you type, one undo step, Enter closes it', () => {
  const a = addTensor({ x: 0, y: 0 }); commit(); select(a.id);
  const n0 = undoHistory.past.length;
  $('#right .sw.custom[data-pick="fill"]').click();
  const pop = $('#pickPop');
  ok(!pop.classList.contains('hidden'), 'opens');
  const inputs = $$('#pickPop input');
  eq(inputs.length, 1, 'one field');
  const hx = inputs[0];
  eq(hx.value, colorToHex(a.fill), 'showing the current colour as #rrggbb');
  eq(document.activeElement, hx, 'ready to type');
  ok($('#pickPop .pick-sv') && $('#pickPop .pick-hue'), 'with a colour square and a hue bar');
  setField(hx, '#12', 'input');
  ok(hx.classList.contains('bad'), 'half a colour: marked, not used'); eq(a.fill, SLATEBLUE);
  setField(hx, '2e8b57', 'input');
  eq(a.fill, '#2e8b57', 'a full hex colour applies as you type (# optional)');
  hx.dispatchEvent(new Event('change', { bubbles: true }));
  eq(undoHistory.past.length, n0 + 1, 'one undo step');
  eq(hx.value, '#2e8b57', 'written out in full');
  ok($('#right .sw.custom[data-pick="fill"].on'), 'the picker swatch is marked');
  hx.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  ok(pop.classList.contains('hidden'), 'Enter closes it');
  $('#right .sw.custom[data-pick="fill"]').click(); setField($('#pickPop .pick-hex'), '#112233', 'input');
  svgEl.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  eq([pop.classList.contains('hidden'), a.fill, undoHistory.past.length], [true, '#112233', n0 + 2], 'so does a click elsewhere, keeping what was typed as a step');
});

test('colour picker: drag in the square and the hue bar, Escape closes it', () => {
  const a = addTensor({ x: 0, y: 0, fill: '#2e8b57' }); commit(); select(a.id);
  $('#right .sw.custom[data-pick="fill"]').click();
  const sv = $('#pickPop .pick-sv'), r = sv.getBoundingClientRect();
  const hue = hexToHsv('#2e8b57')[0];
  pointer('pointerdown', sv, [r.right - 0.01, r.top + 0.01]); pointer('pointerup', sv, [r.right - 0.01, r.top + 0.01]);
  eq(a.fill, hsvToHex(hue, 1, 1), 'top right of the square: the pure hue');
  eq($('#pickPop .pick-hex').value, a.fill, 'the hex field follows');
  const hb = $('#pickPop .pick-hue'), hr = hb.getBoundingClientRect();
  pointer('pointerdown', hb, [hr.left, hr.top + 5]); pointer('pointerup', hb, [hr.left, hr.top + 5]);
  eq(a.fill, '#ff0000', 'left end of the hue bar: red');
  key('Escape');
  ok($('#pickPop').classList.contains('hidden'), 'Escape closes it');
});

test('the colour menu of a text has the picker too', () => {
  const x = addText({ x: 0, y: 200 }); refreshAll(); select(x.id);
  $('#right [data-colorpop]').click();
  ok($('#colorPop .sw.custom[data-pick]'), 'the colour menu ends with the picker swatch');
  $('#colorPop .sw.custom[data-pick]').click();
  ok($('#colorPop').classList.contains('hidden') && !$('#pickPop').classList.contains('hidden'), 'which opens the picker in its place');
  const h2 = $('#pickPop .pick-hex');
  setField(h2, '#808000', 'input'); h2.dispatchEvent(new Event('change', { bubbles: true }));
  eq(x.color, '#808000', 'text colour from hex');
});

test('every colour menu that opens ends with an eyedropper, where the browser has one', async () => {
  const real = window.EyeDropper, dropper = open => { window.EyeDropper = class { open() { return open(); } }; };
  try {
    const t = addTensor({ x: 0, y: 0 }); commit(); select(t.id);
    const steps = undoHistory.past.length, button = pop => $(`${pop} [data-eyedrop]`), iconOnly = pop => button(pop).querySelector('svg') && !button(pop).textContent;
    // the click starts it; the colour is there once the dropper and what follows it have run
    const drop = async pop => { button(pop).click(); await new Promise(done => setTimeout(done, 0)); };
    dropper(() => Promise.resolve({ sRGBHex: '#2E8B57' }));
    $('#right [data-pick="fill"]').click();
    const hex = $('#pickPop .pick-hex').getBoundingClientRect(), b = button('#pickPop').getBoundingClientRect();
    ok(iconOnly('#pickPop') && b.left >= hex.right && Math.abs(b.top - hex.top) < 1, 'the picker: an icon beside the hex field');
    ok($('#pickPop .pick-hex').scrollWidth <= $('#pickPop .pick-hex').clientWidth, 'where a whole colour still fits');
    await drop('#pickPop');
    eq([t.fill, $('#pickPop .pick-hex').value, undoHistory.past.length], ['#2e8b57', '#2e8b57', steps + 1], 'used, shown in the picker, one undo step');
    closePicker(); $('#right .chip[data-colorpop="tlabel"]').click();
    ok(iconOnly('#colorPop') && $('#colorPop').lastElementChild === button('#colorPop'), 'the menu of text colours: under them');
    await drop('#colorPop');
    eq([t.label.color, $('#colorPop').classList.contains('hidden')], ['#2e8b57', true], 'used, and closed as after any choice');
    $('#btnDefaults').click(); $('#defaultsPop [data-pick="palette1"]').click(); await drop('#pickPop');
    eq(settings.palette[1], '#2e8b57', 'a colour of the palette');
    dropper(() => Promise.reject(new Error('cancelled')));
    const n = undoHistory.past.length; await drop('#pickPop');
    eq([settings.palette[1], undoHistory.past.length], ['#2e8b57', n], 'cancelled: nothing changes');
    closePicker(); window.EyeDropper = undefined;
    $('#right [data-pick="fill"]').click(); ok(!button('#pickPop'), 'a browser without one: no button');
  } finally { window.EyeDropper = real; }
});

test('every width and size has its unit after it and arrows that are always there', () => {
  const t = addTensor({ x: 0, y: 0 }), l = addOpenLeg(t.id, 'n'), x = addText({ x: 0, y: 200 }), w = addLineAt('line', [0, 300]), k = addLineAt('round', [200, 300]), b = addRectBox([300, 0]);
  commit();
  const units = { rot: '°', xrot: '°', w: null }, seen = new Set(); // w: the unit comes after the height
  const check = f => {
    const name = f.dataset.prop || f.dataset.default, st = f.closest('.stepper'), next = st && st.nextElementSibling;
    seen.add(name);
    ok(st && [...st.querySelectorAll('[data-step]')].every(q => css(q, 'opacity') === '1' && q.offsetWidth > 10 && q.offsetHeight > 8), `${name}: arrows`);
    if (units[name] !== null) eq(next && next.className === 'unit' && next.textContent, units[name] || 'pt', `${name}: unit`);
    ok(f.scrollWidth <= f.clientWidth, `${name}: the number fits`);
  };
  for (const o of [t, l, x, w, k, b]) {
    select(o.id); $$('#right input[type=number]').forEach(check);
    ok($('#right').scrollWidth <= $('#right').clientWidth, 'all inside the sidebar');
    for (const r of $$('#right .sec .row')) ok(r.scrollWidth <= r.clientWidth + 1, `"${r.textContent.trim()}" fits its row`);
  }
  $('#btnDefaults').click(); $$('#defaultsPop input').forEach(check);
  eq([...seen].sort(), ['boxsw', 'bsw', 'edgeW', 'h', 'llen', 'lsize', 'lw', 'rot', 'sw', 'textSize', 'tsize', 'w', 'wsw', 'xrot', 'xsize'], 'all of them');
  const step = (f, d) => f.closest('.stepper').querySelector(`[data-step="${d}"]`).click();
  step(defaultField('edgeW'), 1); eq([settings.edgeW, defaultField('edgeW').value], [4.5, '4.5'], 'up');
  select(t.id);
  const steps = undoHistory.past.length;
  step($('#right [data-prop="sw"]'), -1); eq([t.sw, undoHistory.past.length], [3.8, steps + 1], 'down, one undo step');
  step($('#right [data-prop="rot"]'), 1); step($('#right [data-prop="rot"]'), 1); eq(t.rot, 30, 'again and again');
  const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
  $('#right [data-step]').dispatchEvent(press);
  ok(press.defaultPrevented, 'a field just typed in keeps the cursor: the sidebar is not made anew under the arrow');
});

/* ---------- Customize defaults ---------- */
const offeredNew = () => $$('#newColor .sw[data-color]').map(s => s.dataset.color);
const resetBtn = k => $(`#defaultsPop [data-reset="${k}"]`);
const defaultField = k => $(`#defaultsPop input[data-default="${k}"]`);
const pickPaletteColor = (i, hex) => {
  $(`#defaultsPop [data-pick="palette${i}"]`).click();
  setField($('#pickPop .pick-hex'), hex, 'input'); setField($('#pickPop .pick-hex'), hex);
  closePicker();
};
test('Customize defaults: a banner button opens the menu under it; the button, a click elsewhere and Escape close it', () => {
  const pop = $('#defaultsPop'), btn = $('#btnDefaults');
  const down = el => el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  eq(btn.textContent, 'Customize defaults'); ok(!defaultsOpen(), 'closed at first');
  btn.click(); ok(defaultsOpen(), 'opens');
  const b = btn.getBoundingClientRect(), p = pop.getBoundingClientRect();
  ok(p.top >= b.bottom && p.right <= window.innerWidth, 'below the button, inside the window');
  btn.click(); ok(!defaultsOpen(), 'the button again');
  btn.click(); down(svgEl); ok(!defaultsOpen(), 'a click on the canvas');
  btn.click(); $('#defaultsPop [data-pick="palette0"]').click();
  down($('#pickPop .pick-sv')); ok(defaultsOpen() && picker, 'a click in the picker keeps both');
  key('Escape'); ok(defaultsOpen() && !picker, 'Escape: the picker first');
  key('Escape'); ok(!defaultsOpen(), 'then the menu');
});

test('Customize defaults: a new palette is offered everywhere and used for new objects; the drawing keeps its colours', () => {
  const old = addTensor({ x: 0, y: 0 }), l = addOpenLeg(old.id, 'n'), x = addText({ x: 0, y: 96 }), box = addRectBox([0, 0]); commit();
  const steps = undoHistory.past.length, offered = s => $$(s + '[data-color]').map(q => q.dataset.color).filter(c => c !== 'none');
  $('#btnDefaults').click();
  eq($$('#defaultsPop .sw').map(s => s.dataset.value), PALETTE, 'the five colours; black and white are not up for change');
  const mine = ['#112233', '#008080', '#aa3377', '#66ccee', '#225522'];
  select(old.id);
  mine.forEach((c, i) => pickPaletteColor(i, c));
  eq($$('#defaultsPop .sw').map(s => cssHex(css(s, 'background-color'))), mine, 'shown in the menu');
  eq(offeredNew(), [...mine, BLACK, WHITE], 'new tensors');
  eq(offered('#right .sw[data-field="fill"]'), [...mine, BLACK, WHITE], 'the selected tensor, straight away');
  eq(chipColors('stroke'), ['none', BLACK, WHITE, ...mine], 'edges: the last too, now that it is not a light one');
  select(l.id); eq(chipColors('legColor'), [BLACK, WHITE, ...mine], 'legs');
  select(box.id); eq(offered('#right .sw[data-field="boxColor"]'), mine.map(c => paleOf(c)), 'box fills');
  select(x.id); $('#right [data-colorpop]').click(); eq(offered('#colorPop .sw'), [...mine, BLACK, WHITE], 'text'); closeColorPop();
  eq([old.fill, box.color, undoHistory.past.length], [SLATEBLUE, paleOf(SLATEBLUE), steps + 5], 'the drawing is as it was; an undo step a colour');
  eq([addTensor({}).fill, addRectBox([0, 0]).color], [mine[0], paleOf(mine[0])], 'new tensors and boxes');
  ['mps', 'mpo', 'peps', 'ttn'].forEach((net, i) => {
    ok($(`.neticon[data-net="${net}"]`).innerHTML.includes(mine[i]), `${net} picture`);
    state = newState(); addNet(net); ok(state.tensors.every(t => t.fill === mine[i]), `${net} colour`);
  });
});

test('Customize defaults: undo and redo take palette changes and Reset too, in turn with the drawing', () => {
  const now = () => [settings.palette[0], settings.newFill, state.tensors.length], mine = '#112233';
  $('#btnDefaults').click();
  pickPaletteColor(0, mine);
  addTensor({}); commit();
  resetBtn('palette').click();
  eq(now(), [SLATEBLUE, SLATEBLUE, 1]);
  $('#btnUndo').click(); eq(now(), [mine, mine, 1], 'Reset undone, with the colour for new tensors');
  eq([$('#defaultsPop .sw').dataset.value, offeredNew()[0], resetBtn('palette').disabled], [mine, mine, false], 'shown in the menu and the sidebar');
  cmdKey('z'); eq(now(), [mine, mine, 0], 'then the tensor');
  cmdKey('z'); eq(now(), [SLATEBLUE, SLATEBLUE, 0], 'then the palette');
  ok($('#btnUndo').disabled, 'nothing more');
  redo(); redo(); eq(now(), [mine, mine, 1], 'and forward again'); eq(state.tensors[0].fill, mine);
  redo(); eq(now(), [SLATEBLUE, SLATEBLUE, 1]); eq(state.tensors[0].fill, mine, 'the drawing keeps its colours');
});

test('Saved palettes: a second menu beside Customize defaults; save the palette in use, switch, remove, undo', () => {
  const mine = ['#112233', ...PALETTE.slice(1)], list = () => $$('#savedPop [data-use]'), on = () => list().map(b => b.classList.contains('on'));
  const save = () => $('#btnSavePalette'), steps = undoHistory.past.length;
  $('#btnDefaults').click(); ok(!savedOpen(), 'closed at first');
  ok($('#btnSaved').getBoundingClientRect().top >= resetBtn('palette').getBoundingClientRect().bottom, 'its button under the palette');
  $('#btnSaved').click(); ok(savedOpen() && defaultsOpen(), 'opens, the first menu stays');
  eq($('#btnSaved').textContent, 'Saved palettes');
  const a = $('#savedPop').getBoundingClientRect(), b = $('#defaultsPop').getBoundingClientRect();
  ok(a.right <= b.left && a.left >= 0, 'side by side');
  eq([on(), $$('#savedPop [data-forget]').length, save().disabled], [[true], 0, true], 'the app’s own is always there, in use, not to be removed or saved again');
  pickPaletteColor(0, mine[0]); eq([on(), save().disabled], [[false], false], 'another palette in use');
  save().click(); eq([settings.savedPalettes, on(), save().disabled], [[mine], [false, true], true], 'saved, marked as in use; not twice');
  eq([...list()[1].children].map(q => cssHex(css(q, 'background-color'))), mine, 'shown with its colours');
  list()[0].click(); eq([settings.palette, settings.newFill, on()], [PALETTE, SLATEBLUE, [true, false]], 'a click uses it');
  list()[1].click(); eq([settings.palette, offeredNew()[0]], [mine, mine[0]]);
  resetBtn('all').click(); eq([settings.palette, settings.savedPalettes], [PALETTE, [mine]], 'Reset all keeps the saved ones');
  list()[1].click(); $('#savedPop [data-forget]').click(); eq([settings.savedPalettes, settings.palette, on()], [[], mine, [false]], 'removed; the palette in use stays');
  undo(); eq([settings.savedPalettes, list().length], [[mine], 2], 'and back with undo');
  eq(undoHistory.past.length, steps + 6, 'a step each');
  key('Escape'); ok(!savedOpen() && defaultsOpen(), 'Escape closes it first');
  $('#btnSaved').click(); $('#savedPop').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); ok(savedOpen() && defaultsOpen(), 'a click in it keeps both');
  svgEl.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); ok(!savedOpen() && !defaultsOpen(), 'a click elsewhere closes both');
});

test('Customize defaults: line width, text size and the fonts are for new objects, and labels still empty', () => {
  const old = addTensor({ x: 0, y: 0, label: { text: 'A' } }), was = JSON.stringify(old);
  const empty = addTensor({ x: 0, y: 200 }).id, leg = addOpenLeg(empty, 'n').id, byHand = addOpenLeg(empty, 's').id;
  legById(byHand).label.size = 33; commit();
  const labels = () => [tensorById(empty), legById(leg), legById(byHand)].map(o => [o.label.size, o.label.font]);
  const icons = $('#left').innerHTML, steps = undoHistory.past.length;
  $('#btnDefaults').click();
  eq([+defaultField('edgeW').value, +defaultField('textSize').value], [4, 28], 'today\u2019s values');
  const on = k => $$(`#defaultsPop [data-default="${k}"].on`).map(b => b.dataset.font);
  eq([on('labelFont'), on('textFont')], [['cm'], ['sans']], 'and fonts');
  setField(defaultField('edgeW'), 2); setField(defaultField('textSize'), 20);
  $('#defaultsPop [data-default="labelFont"][data-font="sans"]').click(); $('#defaultsPop [data-default="textFont"][data-font="cm"]').click();
  eq([on('labelFont'), on('textFont')], [['sans'], ['cm']], 'the picked ones ringed');
  eq(undoHistory.past.length, steps + 4, 'an undo step each');
  eq(JSON.stringify(old), was, 'what is drawn is as it was');
  eq(labels(), [[20, 'sans'], [20, 'sans'], [33, 'sans']], 'empty labels follow, but not a size set by hand');
  const t = addTensor({ x: 200, y: 0 }), l = addOpenLeg(t.id, 'n'), k = addLink(old.id, t.id), x = addText({});
  eq([t, l, k, ...['line', 'arrow', 'curly'].map(kind => addLineAt(kind, [0, 0]))].map(o => o.sw), [2, 2, 2, 2, 2, 2], 'width of edges, legs, lines, arrows and brackets');
  eq([addLineAt('cut', [0, 0]).sw, addRectBox([0, 0]).sw], [CUT_SW, BOX_SW], 'cuts and contract box edges have their own');
  eq([t.label, l.label, k.label, x].map(o => [o.size, o.font]), [[20, 'sans'], [20, 'sans'], [20, 'sans'], [20, 'cm']], 'size and font of labels and text');
  eq($('#left').innerHTML, icons, 'the sidebar pictures stay');
  undo(); undo(); undo(); undo(); eq(defaultsNow(), DEFAULTS, 'all undone'); eq(labels(), [[28, 'cm'], [28, 'cm'], [33, 'cm']], 'the labels too'); eq(+defaultField('edgeW').value, 4, 'shown');
});

test('Customize defaults: a number applies as it is typed, stays in range, and is kept when the menu closes', () => {
  $('#btnDefaults').click();
  const f = defaultField('textSize'), steps = undoHistory.past.length;
  f.focus();
  const back = resetBtn('textSize');
  setField(f, '1', 'input'); eq([f.value, settings.textSize], ['1', 4], 'half typed: the field is left alone');
  setField(f, '16', 'input'); eq(settings.textSize, 16);
  ok(!back.disabled && back.isConnected, 'its Reset can be clicked straight away');
  eq(undoHistory.past.length, steps, 'not a step yet');
  key('Escape'); ok(!defaultsOpen()); eq([settings.textSize, undoHistory.past.length], [16, steps + 1], 'closing keeps it, as one step');
  $('#btnDefaults').click();
  setField(f, ''); eq([f.value, settings.textSize], ['28', 28], 'emptied: the app\u2019s own');
  setField(defaultField('edgeW'), 900); eq(defaultField('edgeW').value, '48', 'too much: the most there is');
});

test('Customize defaults: a Reset in each row and Reset all at the bottom, greyed out when there is nothing to reset', () => {
  const keys = Object.keys(DEFAULTS), greyed = () => [...keys, 'all'].filter(k => resetBtn(k).disabled);
  $('#btnDefaults').click();
  eq(greyed(), [...keys, 'all'], 'nothing changed yet');
  const bottom = b => b.getBoundingClientRect().bottom;
  ok(keys.every(k => resetBtn(k).closest('.row') && bottom(resetBtn(k)) < bottom(resetBtn('all'))), 'one in each row, Reset all below');
  const changed = { palette: ['#112233', ...PALETTE.slice(1)], edgeW: 2, textSize: 20, labelFont: 'sans', textFont: 'cm' };
  for (const k of keys) {
    setDefaults(changed); commit();
    eq(greyed(), [], 'all changed');
    resetBtn(k).click();
    eq(defaultsNow(), { ...changed, [k]: DEFAULTS[k] }, `${k}: only that`);
    eq(greyed(), [k]);
  }
  const steps = undoHistory.past.length;
  resetBtn('all').click();
  eq(defaultsNow(), DEFAULTS, 'Reset all'); eq(greyed(), [...keys, 'all']);
  eq(undoHistory.past.length, steps + 1, 'one undo step');
  pickPaletteColor(0, TOMATO); pickPaletteColor(1, SLATEBLUE); // swapped
  eq(offeredNew(), [TOMATO, SLATEBLUE, OLIVE, GOLD, BEIGE, BLACK, WHITE]);
  resetBtn('palette').click();
  eq([settings.palette, settings.newFill], [PALETTE, SLATEBLUE], 'palette, and the colour for new tensors with it');
  eq(offeredNew(), [...PALETTE, BLACK, WHITE], 'shown in the sidebar');
  ok(defaultsOpen(), 'the menu stays open');
  COLOR_FIELDS.newFill('#123456'); pickPaletteColor(2, GOLD);
  eq(settings.newFill, '#123456', 'a colour for new tensors that is not in the palette stays');
  eq(offeredNew(), [SLATEBLUE, TOMATO, GOLD, BEIGE, BLACK, WHITE], 'the same colour twice is offered once');
});
