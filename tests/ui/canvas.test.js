'use strict';
/* ---------- The board: view, selecting, dragging, typing in place ---------- */

/* ---------- view ---------- */
test('grid dots are 24 pt apart, half a circle tensor', () => {
  eq(GRID, 24);
  eq(GRID, SHAPES.circle.w / 2);
  const p = $('#gridPat');
  eq([+p.getAttribute('width'), +p.getAttribute('height')], [24, 24]);
  const c = p.querySelector('circle');
  eq([+c.getAttribute('cx') + +p.getAttribute('x'), +c.getAttribute('cy') + +p.getAttribute('y')], [0, 0], 'dots sit on multiples of 24');
});

test('default zoom is further out and shows as 100%', () => {
  ok(DEFAULT_ZOOM < 1, 'zoomed out');
  near(DEFAULT_ZOOM * GRID, 19.2, 3, 'about 19 px between dots');
  $('#zoomPct').click();
  eq(view.k, DEFAULT_ZOOM);
  eq($('#zoomPct').textContent, '100%');
  zoomCenter(1.25);
  eq($('#zoomPct').textContent, '125%');
  $('#zoomPct').click();
  eq(view.k, DEFAULT_ZOOM, 'reset button goes back to the default');
});

test('fit never zooms in past the default (small drawings stay small)', () => {
  addTensor({ x: 0, y: 0 }); renderCanvas();
  fitView();
  ok(view.k <= DEFAULT_ZOOM + 1e-9, `zoom ${view.k}`);
  reset(); renderCanvas(); fitView();
  eq(view.k, DEFAULT_ZOOM, 'empty canvas');
});

test('the view (middle point and zoom) is kept for the next visit', () => {
  const r = svgEl.getBoundingClientRect();
  view.k = 1.6; view.x = r.width / 2 - 300 * 1.6; view.y = r.height / 2 - 200 * 1.6; applyView();
  saveView();
  view.k = 0.5; view.x = 0; view.y = 0; applyView();
  ok(restoreView(), 'restored');
  near(view.k, 1.6, 1e-9, 'same zoom');
  const c = viewCenterWorld();
  near(c[0], 300, 1e-6); near(c[1], 200, 1e-6, 'same place in the middle');
  localStorage.setItem(VIEW_KEY, 'nonsense');
  ok(!restoreView(), 'nothing usable saved');
});

test('without a saved view the app starts at the default zoom on the middle of the drawing, even a big one', () => {
  const r = svgEl.getBoundingClientRect();
  addTensor({ x: -2000, y: -1000 }); addTensor({ x: 2000, y: 1000 });
  commit(); refreshAll();
  startView();
  eq(view.k, DEFAULT_ZOOM, 'default zoom, not shrunk to fit');
  const bb = sceneEl.getBBox(), c = viewCenterWorld();
  near(c[0], bb.x + bb.width / 2, 1e-6); near(c[1], bb.y + bb.height / 2, 1e-6, 'the drawing\'s middle in the middle');
  ok($('#hscroll').classList.contains('on'), 'the scrollbars reach the rest');
  fitView();
  ok(view.k < DEFAULT_ZOOM, 'Fit still shows it all');
  state = newState(); refreshAll(); startView();
  eq([view.k, view.x, view.y], [DEFAULT_ZOOM, r.width / 2, r.height / 2], 'empty: the origin in the middle');
});

test('scrollbars: shown only when the drawing reaches past the view; drag a thumb or click beside it to pan', () => {
  const hs = $('#hscroll'), vs = $('#vscroll');
  refreshAll();
  ok(!hs.classList.contains('on') && !vs.classList.contains('on'), 'empty board: no scrollbars');
  const c = viewCenterWorld();
  addTensor({ x: c[0], y: c[1] }); refreshAll();
  ok(!hs.classList.contains('on') && !vs.classList.contains('on'), 'all in view: none');
  const r = svgEl.getBoundingClientRect();
  addTensor({ x: c[0] + 2 * r.width / view.k, y: c[1] }); refreshAll();
  ok(hs.classList.contains('on') && !vs.classList.contains('on'), 'a tensor far to the right: only the horizontal one');
  const th = hs.firstElementChild, tb = th.getBoundingClientRect(), bb = hs.getBoundingClientRect();
  ok(tb.width < bb.width / 2 && tb.left - bb.left < 2, 'the thumb is the view: small, at the left');
  eq(getComputedStyle(hs).height, '7px', 'thin');
  // drag the thumb right: the view goes right
  const x0 = view.x, from = [tb.left + tb.width / 2, tb.top + tb.height / 2];
  th.dispatchEvent(new PointerEvent('pointerdown', { clientX: from[0], clientY: from[1], bubbles: true, pointerId: 1, button: 0 }));
  th.dispatchEvent(new PointerEvent('pointermove', { clientX: from[0] + 50, clientY: from[1], bubbles: true, pointerId: 1, buttons: 1 }));
  th.dispatchEvent(new PointerEvent('pointerup', { clientX: from[0] + 50, clientY: from[1], bubbles: true, pointerId: 1 }));
  ok(view.x < x0 - 50, 'dragged: the board moved left under the view');
  near(th.getBoundingClientRect().left - tb.left, 50, 0.5, 'the thumb stayed under the pointer');
  // a click on the track beside the thumb: a view's length that way
  const x1 = view.x, tb2 = th.getBoundingClientRect();
  hs.dispatchEvent(new PointerEvent('pointerdown', { clientX: tb2.left - 5, clientY: tb2.top + 2, bubbles: true, pointerId: 1, button: 0 }));
  near(view.x - x1, r.width * 0.9, 0.5, 'clicked left of the thumb: back a page');
});

test('touchpad pinch (a wheel event with Ctrl) zooms about the pointer; nothing covers the board', () => {
  addTensor({ x: 0, y: 0 }); refreshAll();
  const r = svgEl.getBoundingClientRect(), c = [r.left + r.width / 2, r.top + r.height / 2];
  const top = document.elementFromPoint(...c);
  ok(top && svgEl.contains(top), 'the board is what is under the pointer (' + (top && (top.id || top.tagName)) + ')');
  const v0 = { ...view }, under = toWorld({ clientX: c[0] + 40, clientY: c[1] - 30 });
  const pinch = dy => top.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, ctrlKey: true, clientX: c[0] + 40, clientY: c[1] - 30, bubbles: true, cancelable: true }));
  pinch(-20);
  ok(view.k > v0.k * 1.1, 'pinching out zooms in');
  const now = toWorld({ clientX: c[0] + 40, clientY: c[1] - 30 });
  near(now[0], under[0], 0.5); near(now[1], under[1], 0.5, 'about the pointer');
  pinch(40);
  ok(view.k < v0.k, 'pinching in zooms out');
});

test('a pinch that starts over a selection handle keeps zooming (the handle stays in the page); over the zoom buttons too', () => {
  const t1 = addTensor({ x: 0, y: 0 }), t2 = addTensor({ x: 120, y: 0 });
  sel.clear(); sel.add(t1.id); sel.add(t2.id); refreshAll();
  const v0 = { ...view };
  for (const cls of ['rotzone', 'handle']) {
    const z = overlayEl.querySelector('.' + cls); ok(z, 'the selection has a ' + cls);
    const b = z.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
    const el = document.elementFromPoint(x, y);
    // a gesture keeps its first target: every event goes to the same element, as Chrome and Firefox do
    const ks = [];
    for (let i = 0; i < 3; i++) { el.dispatchEvent(new WheelEvent('wheel', { deltaY: -8, ctrlKey: true, clientX: x, clientY: y, bubbles: true, cancelable: true })); ks.push(view.k); }
    ok(el.isConnected, 'the element under the pointer (' + el.getAttribute('class') + ') is still in the page');
    ok(ks[1] > ks[0] && ks[2] > ks[1], cls + ': every step of the pinch zooms ' + JSON.stringify(ks));
    Object.assign(view, v0); applyView();
  }
  const zb = document.getElementById('zoomPct').getBoundingClientRect(), zx = zb.left + zb.width / 2, zy = zb.top + zb.height / 2;
  const ev = new WheelEvent('wheel', { deltaY: -8, ctrlKey: true, clientX: zx, clientY: zy, bubbles: true, cancelable: true });
  document.elementFromPoint(zx, zy).dispatchEvent(ev);
  ok(view.k > v0.k && ev.defaultPrevented, 'a pinch over the zoom buttons zooms the board, not the page');
});

/* ---------- halo and cursor ---------- */
test('selected tensor gets a pale mediumslateblue halo, not a dashed line', () => {
  const t = addTensor({ x: 0, y: 0 }); select(t.id);
  const halo = $('#halo');
  ok(halo.compareDocumentPosition($('#scene')) & Node.DOCUMENT_POSITION_FOLLOWING, 'drawn behind the drawing');
  const p = halo.querySelector('path');
  ok(p, 'halo shape');
  eq(css(p, 'fill'), 'rgb(123, 104, 238)', 'mediumslateblue');
  const op = parseFloat(css(halo, 'opacity'));
  ok(op > 0.15 && op < 0.6, `pale (opacity ${op})`);
  near(+p.getAttribute('stroke-width'), t.sw + 2 * HALO, 1e-6, 'reaches past the edge');
  ok(!$$('#halo *, #overlay *').some(el => css(el, 'stroke-dasharray') !== 'none'), 'no dashed lines');
  ok($$('#overlay *').every(el => el.matches('.selbox, .handle, .rotzone')), 'only the selection box is drawn on top');
  eq(css($('#overlay .selbox'), 'fill'), 'none', 'the box does not cover the tensor');
});

test('selected legs, labels, texts and anchors get the halo too', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 });
  const l = addLink(a.id, b.id, { label: { text: 'χ' } }), o = addOpenLeg(a.id, 'n');
  select(l.id, o.id);
  const lh = $$('#halo path.leghalo');
  eq(lh.length, 2, 'both legs');
  eq(css(lh[0], 'fill'), 'none', 'a band along the leg');
  near(+lh[0].getAttribute('stroke-width'), l.sw + 2 * HALO, 1e-6);
  ok($('#halo circle'), 'label halo');
  eq($$('#overlay .endhandle').length, 1, 'open leg end still has its handle');
  eq(css($('#overlay .endhandle'), 'stroke'), 'rgb(123, 104, 238)', 'handle in mediumslateblue');
  const x = addText({ x: 0, y: 100 }); select(x.id);
  ok($('#halo rect'), 'text halo');
  const p = addTensor({ shape: 'point', x: 50, y: 50 }); select(p.id);
  ok($('#halo circle'), 'anchor halo');
  select();
  eq($('#halo').innerHTML, '', 'cleared when nothing is selected');
});

test('selecting things inside a contract box: their halo shows over the box\'s fill, behind the things', () => {
  const [a, b] = row3();
  const l = addLink(a.id, b.id);
  select(a.id, b.id); clickRight('boxFit');
  const box = state.boxes[0];
  select(a.id, l.id);
  const after = (x, y) => !!(x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING);
  ok(after($('#boxes'), $('#halo')) && after($('#halo'), $('#scene')), 'boxes, then halos, then everything else');
  ok($('#halo').children.length >= 2, 'the tensor and the link have halos');
  // a selected box's own halo stays under the boxes, behind its dashed edge
  select(box.id);
  ok($('#boxHalo').children.length === 1 && !$('#halo').children.length, 'its halo on the layer under the boxes');
  ok(after($('#boxHalo'), $('#boxes')), 'under them');
  // Fit still sees the whole drawing, boxes included
  view.k = 3; applyView(); fitView();
  const bb = boxBBox(box), r = svgEl.getBoundingClientRect(), c0 = toClient([bb.x0, bb.y0]), c1 = toClient([bb.x1, bb.y1]);
  ok(c0[0] >= r.left && c0[1] >= r.top && c1[0] <= r.right && c1[1] <= r.bottom, 'Fit shows the whole box');
});

test('draggable objects show a hand, closed while dragging', () => {
  const a = addTensor({ x: 0, y: 0, label: { text: 'A' } }), b = addTensor({ x: 96, y: 0 });
  addLink(a.id, b.id, { label: { text: 'χ' } }); addOpenLeg(a.id, 'n');
  addText({ x: 0, y: 100, text: 'hi' }); addTensor({ shape: 'point', x: 50, y: 50 });
  refreshAll();
  for (const s of ['path[data-role=tensor]', 'text[data-role=tlabel]', 'text[data-role=llabel]', 'text[data-role=text]', '.hit', '.endhit', '.anchor']) {
    const el = $('#scene ' + s); ok(el, s);
    eq(css(el, 'cursor'), 'grab', `hand over ${s}`);
  }
  const el = $(`#scene path[data-id="${b.id}"]`), c = center(el);
  pointer('pointerdown', el, c);
  eq(css(el, 'cursor'), 'grabbing', 'closed hand while holding');
  pointer('pointerup', svgEl, c);
  eq(css($(`#scene path[data-id="${b.id}"]`), 'cursor'), 'grab', 'open again after');
});

/* ---------- selection area ---------- */
/* drag a selection area on empty canvas between two world points */
const areaSelect = (p, q, mods) => canvasDrag(svgEl, toClient(p), toClient(q), mods);

test('the selection area picks a tensor as soon as it touches its edge', () => {
  const t = addTensor({ x: 0, y: 0 }); select();
  areaSelect([30, -60], [60, -30]);
  ok(!sel.has(t.id), 'an area next to it, not touching: not selected');
  areaSelect([20, -60], [60, -10]);
  ok(sel.has(t.id), 'only its edge inside the area (centre outside): selected');
  select();
  areaSelect([-60, -3], [60, 3]);
  ok(sel.has(t.id), 'a thin band right across it, no corner of either inside the other: selected');
  const s = addTensor({ shape: 'square', x: 300, y: 0, rot: 45 }); select();
  areaSelect([300 + 26, -5], [300 + 40, 5]);
  ok(sel.has(s.id), 'a turned square, touched at its corner');
  const p = addTensor({ shape: 'point', x: 500, y: 0 }); select();
  areaSelect([505, -5], [520, 5]);
  ok(!sel.has(p.id), 'an anchor point is still picked by its point only');
});

test('the selection area picks a contract box when it touches the box edge, not just its inside', () => {
  const b = addBox({ shape: 'round', r: 18, pts: [[200, -50], [400, -50], [400, 50], [200, 50]] });
  const t = addTensor({ x: 300, y: 0 }); select();
  areaSelect([240, -30], [270, 30]);
  ok(!sel.has(b.id), 'an area inside the box: not the box');
  areaSelect([280, -30], [320, 30]);
  ok(sel.has(t.id) && !sel.has(b.id), 'picks a tensor inside the box without the box');
  select();
  areaSelect([180, -10], [220, 10]);
  ok(sel.has(b.id), 'an area across its edge: the box');
  select();
  areaSelect([150, -100], [450, 100]);
  ok(sel.has(b.id), 'an area around the whole box: the box');
});

test('the selection area picks a leg as soon as one of its handles (an end or the middle) is inside', () => {
  const a = addTensor({ x: 0, y: 0 }), o = addOpenLeg(a.id, 'n');
  const g = legGeom(o); select();
  areaSelect([g.p1[0] - 5, g.p1[1] - 5], [g.p1[0] + 5, g.p1[1] + 5]);
  ok(sel.has(o.id), 'its free end inside: the open leg');
  ok(!sel.has(a.id), 'not its tensor');
  const c = addTensor({ x: 0, y: 300 }), d = addTensor({ x: 300, y: 300 }), l = addLink(c.id, d.id); select();
  const gl = legGeom(l);
  areaSelect([150 - 5, 295], [150 + 5, 305]);
  ok(sel.has(l.id), 'only its middle handle inside: the link');
  areaSelect([100, 295], [110, 305]);
  ok(!sel.has(l.id), 'a bit of the line without a handle: not selected');
  areaSelect([gl.p1[0] - 2, 295], [gl.p1[0] + 10, 305]);
  ok(sel.has(l.id), 'one end (on a tensor edge) inside: the link');
  l.bend = 40; const m = geomAt(legGeom(l), 0.5).p; select();
  areaSelect([m[0] - 5, m[1] - 5], [m[0] + 5, m[1] + 5]);
  ok(sel.has(l.id), 'a bent link: its middle handle, off the straight line');
});

/* ---------- selection box ---------- */
test('a selection gets a box with eight resize handles and four rotate corners', () => {
  const t = addTensor({ x: 0, y: 0 }); select(t.id);
  eq($$('#overlay .handle').length, 8, 'handles');
  eq($$('#overlay .rotzone').length, 4, 'rotate corners');
  ok($('#overlay .selbox'), 'frame');
  eq(css($('#overlay .selbox'), 'stroke'), 'rgb(123, 104, 238)', 'frame in mediumslateblue');
  eq(css(handle('se'), 'fill'), 'rgb(255, 255, 255)', 'white handles');
  near(handle('se').getBoundingClientRect().width, HANDLE_PX, 0.6, 'handles keep their screen size');
  const nw = center(handle('nw')), want = toClient([-24, -24]);
  near(nw[0], want[0], 0.6); near(nw[1], want[1], 0.6, 'box sits on the tensor outline');
  eq(css(handle('se'), 'cursor'), 'nwse-resize'); eq(css(handle('ne'), 'cursor'), 'nesw-resize');
  eq(css(handle('e'), 'cursor'), 'ew-resize'); eq(css(handle('n'), 'cursor'), 'ns-resize');
  ok(/url\(/.test(css(rotzone('ne'), 'cursor')), 'rotate corners show a rotate arrow');
  const rz = rotzone('se').getBoundingClientRect(), hs = handle('se').getBoundingClientRect();
  ok(rz.right > hs.right && rz.bottom > hs.bottom, 'rotate area lies just outside the corner');
  zoomCenter(2);
  near(handle('se').getBoundingClientRect().width, HANDLE_PX, 0.6, 'same size after zooming');
  const b = addTensor({ x: 96, y: 0 }), l = addLink(t.id, b.id); select(l.id);
  eq($$('#overlay .handle').length, 0, 'a link alone has no box');
  select();
  eq($('#overlay').innerHTML, '', 'nothing selected, no box');
});

test('dragging a corner resizes from the opposite corner, in one undo step', () => {
  const t = addTensor({ x: 0, y: 0 }); commit(); select(t.id);
  dragHandle('se', [24, 12]);
  near(t.w, 72, 0.01); near(t.h, 60, 0.01);
  near(t.x, 12, 0.01); near(t.y, 6, 0.01, 'opposite corner stays put');
  undo();
  eq([tensorById(t.id).w, tensorById(t.id).h, tensorById(t.id).x], [48, 48, 0], 'undo restores');
});

test('edge handles stretch one way; Shift keeps proportions; Alt does nothing', () => {
  const t = addTensor({ x: 0, y: 0 }); select(t.id);
  dragHandle('e', [24, 10]);
  near(t.w, 72, 0.01); near(t.h, 48, 0.01, 'height unchanged'); near(t.x, 12, 0.01);
  select(t.id); dragHandle('se', [24, 0], { shiftKey: true });
  near(t.w / t.h, 72 / 48, 0.001, 'Shift keeps the aspect');
  const t2 = addTensor({ x: 200, y: 0 }); select(t2.id);
  dragHandle('e', [24, 0], { shiftKey: true });
  near(t2.w, 72, 0.01); near(t2.h, 72, 0.01, 'Shift on an edge grows both sides'); near(t2.y, 0, 0.01, 'about the middle');
  const t3 = addTensor({ x: 400, y: 0 }); select(t3.id);
  dragHandle('e', [24, 0], { altKey: true });
  near(t3.w, 72, 0.01); near(t3.x, 412, 0.01, 'Alt: as without it, the other edge stays');
  select(t3.id); dragHandle('se', [-300, -300]);
  ok(t3.w >= MIN_SIDE - 1e-6 && t3.h >= MIN_SIDE - 1e-6 && t3.w < 10, 'cannot shrink to nothing or flip');
});

test('resize snaps the dragged handle to the grid', () => {
  settings.snap = true;
  const t = addTensor({ x: 0, y: 0 }); select(t.id);
  dragHandle('se', [17, 17]);
  near(t.w, 60, 0.01); near(t.h, 60, 0.01, 'corner landed on a half-grid point');
  settings.snapObjects = true; addTensor({ x: 100, y: 200 }); refreshAll(); // its left edge at 76
  dragHandle('e', [36, 0]);
  near(tensorBox(t).x1, 76, 1e-6, 'an edge near it, off the grid, wins'); near(t.h, 60, 0.01);
  dragHandle('e', [24, 0], { metaKey: true });
  near(tensorBox(t).x1, 100, 0.01, '⌘: where the pointer is');
});

test('a turned tensor has a turned box and resizes along its own axes', () => {
  const t = addTensor({ shape: 'rect', x: 0, y: 0, rot: 30 }); select(t.id);
  ok(/rotate\(30 /.test(handle('e').getAttribute('transform')), 'handles turned with the tensor');
  const w0 = t.w, h0 = t.h;
  dragHandle('e', rotVec([24, 0], 30));
  near(t.w, w0 + 24, 0.05); near(t.h, h0, 0.05); eq(t.rot, 30);
});

test('resizing several objects spreads them out and stretches the legs with them; the other side stays', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 });
  const l = addLink(a.id, b.id), o = addOpenLeg(a.id, 'n');
  const x = addText({ x: 48, y: 96, text: 'hi' });
  const aoA = l.aoA.slice(), endY = freeEnd(o)[1];
  select(a.id, b.id, l.id, o.id, x.id);
  near(toWorldPt(center(handle('w')))[0], -24, 0.6); near(toWorldPt(center(handle('e')))[0], 120, 0.6, 'box around both tensors');
  const size0 = x.size;
  dragHandle('e', [144, 0]);
  near(a.x, 24, 0.01); near(b.x, 216, 0.01, 'positions doubled from the left edge');
  near(a.w, 96, 0.5); near(a.h, 48, 0.5);
  near(l.aoA[0], aoA[0] * 2, 0.5, 'link attaches on the stretched outline');
  near(freeEnd(o)[1], endY, 0.5, 'selected open leg keeps its free end height');
  near(x.x, 120, 0.5, 'text moves with the box');
  near(x.size, size0 * 2, 0.2, 'text grows along');
  eq([a.label.size, o.label.size], [TEXT_SIZE, TEXT_SIZE], 'tensor and leg labels keep their size');
});

test('resizing 2+ tensors holds the side opposite the handle, whatever the size', () => {
  for (const snap of [true, false]) {
    settings.snap = snap;
    const build = () => { state = newState(); addPreset({ type: 'peps', at: [0, 0], fill: GOLD, lx: 4, ly: 3 }); select(...state.tensors.map(t => t.id)); };
    const ends = () => [0, 1].flatMap(i => { const B = state.tensors.map(tensorBox); return [Math.min(...B.map(b => [b.x0, b.y0][i])), Math.max(...B.map(b => [b.x1, b.y1][i]))]; });
    for (const [h, d, kept] of [['e', [-30, 0], [0]], ['w', [30, 0], [1]], ['s', [0, -30], [2]], ['n', [0, 30], [3]], ['se', [-30, -30], [0, 2]], ['nw', [30, 30], [1, 3]]]) for (const mods of [{}, { shiftKey: true }]) {
      build(); const was = ends(); dragHandle(h, d, mods); const now = ends();
      kept.forEach(i => near(now[i], was[i], 1e-6, `${h}: the opposite side stays`));
      ok(Math.abs(now[kept[0] ^ 1] - was[kept[0] ^ 1]) > 15, `${h}: the other one follows a short drag`);
    }
  }
});

test('enlarging a tensor keeps its open legs their length, outside its edge (handles and Size)', () => {
  settings.snap = false;
  const t = addTensor({ x: 0, y: 0 }), legs = ['n', 'e', 'se'].map(d => addOpenLeg(t.id, d));
  const r = addTensor({ x: 300, y: 0, shape: 'rect', w: 48, h: 96 }), rl = addOpenLeg(r.id, 's');
  commit(); refreshAll();
  const len = l => { const g = legGeom(legById(l.id)); return Math.hypot(g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]); };
  const dir = l => norm(legById(l.id).end);
  const before = legs.map(len), dirs = legs.map(dir);
  select(t.id); dragHandle('se', [48, 48]);
  ok(tensorById(t.id).w > 90, 'the tensor got bigger');
  legs.forEach((l, i) => {
    near(len(l), before[i], 0.5, 'the leg as long as before');
    near(dir(l)[0], dirs[i][0], 1e-6); near(dir(l)[1], dirs[i][1], 1e-6, 'pointing the same way');
    ok(outlineDepth(tensorById(t.id), legGeom(legById(l.id)).p1) < -before[i] + 1, 'its end outside the tensor');
  });
  undo(); near(tensorById(t.id).w, 48, 1e-9, 'one undo step');
  // a selected open leg still stretches with the selection
  select(t.id, legs[1].id); const end0 = legGeom(legById(legs[1].id)).p1; dragHandle('e', [60, 0]);
  ok(legGeom(legById(legs[1].id)).p1[0] > end0[0] + 40, 'a selected leg stretches with the selection');
  undo();
  // the Size fields too
  select(r.id); const r0 = len(rl);
  setField($('#right input[data-prop="h"]'), 200, 'input');
  eq(tensorById(r.id).h, 200);
  near(len(rl), r0, 0.5, 'Size: the leg keeps its length');
  ok(legGeom(legById(rl.id)).p1[1] > 100, 'below the taller rectangle');
});

test('dragging past a corner rotates; Shift snaps to 15° steps', () => {
  const t = addTensor({ shape: 'square', x: 0, y: 0 }), o = addOpenLeg(t.id, 'e'); commit();
  const ao = o.aoA.slice();
  select(t.id);
  dragTurn('se', [0, 0], 37);
  near(t.rot, 37, 0.6, 'free rotation');
  near(o.aoA[0], rotVec(ao, t.rot)[0], 0.01, 'legs turn with the tensor');
  select(t.id); dragTurn('se', [0, 0], 10, { shiftKey: true });
  eq(t.rot, 45, 'snapped to 45 (=37+10 rounded to 15)');
  near(t.x, 0, 1e-6); near(t.y, 0, 1e-6, 'single tensor turns in place');
  undo(); near(tensorById(t.id).rot, 37, 0.6, 'undo is one step');
});

test('a turned group rotates about the middle of its box', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 });
  select(a.id, b.id);
  dragTurn('se', [48, 0], 88, { shiftKey: true });
  near(a.x, 48, 0.01); near(a.y, -48, 0.01); near(b.x, 48, 0.01); near(b.y, 48, 0.01);
  eq([a.rot, b.rot], [90, 90]);
});

/* ---------- dragging tensors, legs and lines ---------- */
test('moving with snap on goes in whole snap steps: an object off the snap points keeps its offset', () => {
  settings.snap = true;
  const t = addTensor({ shape: 'rect', x: 5, y: 7 }), u = addTensor({ x: 48, y: 96 }); refreshAll(); select(t.id);
  const el = () => $(`#scene [data-id="${t.id}"]`), c = center(el());
  canvasDrag(el(), c, [c[0] + 3.2 * SNAP * view.k, c[1] + 0.3 * SNAP * view.k]);
  near(t.x, 5 + 3 * SNAP, 1e-6); near(t.y, 7, 1e-6, 'slid sideways, its height kept exactly');
  const back = center(el());
  canvasDrag(el(), back, [back[0] - 3 * SNAP * view.k, back[1]]);
  near(t.x, 5, 1e-6); near(t.y, 7, 1e-6, 'and back to where it was');
  select(u.id); const cu = center($(`#scene [data-id="${u.id}"]`));
  canvasDrag($(`#scene [data-id="${u.id}"]`), cu, [cu[0] + 1.6 * SNAP * view.k, cu[1] - 2.2 * SNAP * view.k]);
  eq([u.x, u.y], [48 + 2 * SNAP, 96 - 2 * SNAP], 'one on a snap point lands on one');
});

/* ---------- smart snapping ---------- */
/* press on tensor t and move it by d (pt), without letting go */
const holdMove = (t, d, mods) => {
  const c = toClient([t.x, t.y]), to = [c[0] + d[0] * view.k, c[1] + d[1] * view.k];
  pointer('pointerdown', tensorEl(t.id), c); pointer('pointermove', svgEl, to, mods);
  return () => pointer('pointerup', svgEl, to, mods);
};
const guide = () => $('#overlay .guide');

test('a moved tensor lines up with others, also off the grid, with a guide while it holds; ⌘ or a longer drag lets go', () => {
  settings.snap = settings.snapObjects = true;
  const a = addTensor({ x: 5, y: 0 }), b = addTensor({ x: 200, y: 240 }); commit(); refreshAll();
  let drop = holdMove(b, [-191, 0]);
  near(b.x, 5, 1e-6, 'centre on centre, not on the grid'); eq(b.y, 240);
  const d = guide().getAttribute('d');
  ok(/^M5 /.test(d) && !/M(-19|29) /.test(d), 'one guide, through the centres: ' + d);
  eq(css(guide(), 'pointer-events'), 'none');
  ok(!svgDocument(prepareExport()).includes('guide'), 'not in an export');
  drop(); ok(!guide(), 'gone when dropped');
  undo(); refreshAll();
  const u = tensorById(b.id);
  drop = holdMove(u, [-191, 0], { metaKey: true });
  near(u.x, 9, 0.01, '⌘: where the pointer is'); ok(!guide(), 'no guide'); drop();
  u.x = 200; refreshAll();
  drop = holdMove(u, [-195 + 2 * SNAP_PX / view.k, 0]); ok(Math.abs(u.x - 5) > 4, 'further away it is let go'); drop();
  // the two checkboxes on their own
  const drag200 = dx => { u.x = 200; refreshAll(); holdMove(u, [dx, 0])(); return r2(u.x); };
  $('#chkSnap').click(); ok(!settings.snap && settings.snapObjects);
  eq([drag200(-191), drag200(-131)], [5, 69], 'objects only: lined up, or where the pointer is');
  $('#chkSnap').click(); $('#chkSnapObjects').click(); ok(settings.snap && !settings.snapObjects);
  eq(drag200(-191), 8, 'grid only: whole steps');
  eq(a.x, 5);
});

test('an MPO is shrunk to the spacing of a TTN\'s open legs, then lines up with all eight, in either order', () => {
  settings.snap = settings.snapObjects = true;
  const ttn = addPreset({ type: 'ttn', at: [0, -96], fill: GOLD, depth: 2 }).map(tensorById);
  const ends = openLegs().filter(l => ttn.some(t => t.id === l.a)).map(l => freeEnd(l)[0]).sort((p, q) => p - q);
  eq(ends.length, 8); near(ends[1] - ends[0], 48, 1e-6);
  const columns = mpo => mpo.forEach((t, i) => near(t.x, ends[i], 1e-6, 'column ' + (i + 1)));
  for (const first of ['size', 'place']) {
    const mpo = addPreset({ type: 'mpo', at: [first === 'size' ? 24 : 0, 168], fill: OLIVE, n: 8 }).map(tensorById);
    const off = first === 'place' ? ends[0] + 12 - mpo[0].x : 0; // the left edge, which stays, 12 from the first column
    mpo.forEach(t => { t.x += off; });
    fitView(); select(...mpo.map(t => t.id));
    const c = center(handle('e')), to = [c[0] + (-selectionFrame().w / 2 + 3) * view.k, c[1]];
    pointer('pointerdown', handle('e'), c); pointer('pointermove', svgEl, to);
    eq((guide().getAttribute('d').match(/M/g) || []).length, first === 'size' ? 18 : 8, 'guides: both rows with a tick at each column, or the columns');
    pointer('pointerup', svgEl, to);
    near(mpo[1].x - mpo[0].x, 48, 1e-6, 'the spacing of the legs');
    if (first === 'size') { select(...mpo.map(t => t.id)); holdMove(mpo[3], [ends[0] - mpo[0].x + 4, 0])(); }
    columns(mpo);
    state.legs = state.legs.filter(l => !mpo.some(t => t.id === l.a)); state.tensors = state.tensors.filter(t => !mpo.includes(t));
  }
});

test('dragged ends of open legs and lines line up too: with other ends and centres', () => {
  settings.snap = settings.snapObjects = true;
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 101, y: 0 }), l = addOpenLeg(a.id, 's'), o = addOpenLeg(b.id, 's');
  o.end = [0, 81]; const w = addLine({ p0: [200, 200], p1: [300, 200] }); refreshAll();
  select(l.id);
  canvasDrag(legHandle(l, 'end'), toClient(freeEnd(l)), toClient([3, 84]));
  near(freeEnd(l)[0], 0, 1e-6, 'under its own tensor'); near(freeEnd(l)[1], freeEnd(o)[1], 1e-6, 'level with the other leg\'s end');
  select(w.id);
  canvasDrag(lineHandle(w, 'p0'), center(lineHandle(w, 'p0')), toClient([104, 197]));
  near(w.p0[0], 101, 1e-6, 'under the other tensor'); near(w.p0[1], 200, 1e-6, 'level with its own other end');
});

const legBody = l => $(`#scene path.hit[data-id="${l.id}"]`);

const slideLeg = (l, from, to) => canvasDrag(legBody(l), toClient(from), toClient(to));

test('dragging a straight link slides it sideways and keeps it straight', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 }), l = addLink(a.id, b.id);
  commit(); refreshAll();
  ok(!sel.has(l.id), 'not selected before');
  slideLeg(l, [72, 0], [80, 10]);
  eq(l.bend, 0, 'still straight, the middle was not grabbed');
  const g = legGeom(l);
  near(g.p0[1], 10, 1e-6); near(g.p1[1], 10, 1e-6, 'moved across by 10, both ends alike');
  near(outlineDepth(a, g.p0), 0, 0.3); near(outlineDepth(b, g.p1), 0, 0.3, 'ends stay on the edges');
  ok(sel.has(l.id), 'and it is selected');
  undo(); eq(legById(l.id).aoA, [0, 0], 'one undo step');
});

test('a curved link keeps its curve when slid', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 }), l = addLink(a.id, b.id, { bend: 16 });
  refreshAll();
  const m = geomAt(legGeom(l), 0.5).p;
  slideLeg(l, m, [m[0], m[1] - 8]);
  eq(l.bend, 16, 'same bend');
  near(geomAt(legGeom(l), 0.5).p[1], m[1] - 8, 0.6, 'whole curve moved');
});

test('a curved link slides in every direction and keeps its curve', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: -144 });
  addLink(a.id, b.id); addLink(a.id, b.id); // straight ones next to it, as in a levelled pair
  const l = addLink(a.id, b.id, { bend: 30 });
  refreshAll();
  for (const v of [[0, 10], [0, -10], [8, 6], [-7, -7]]) {
    const c0 = legAims(l).c, m = geomAt(legGeom(l), 0.5).p;
    slideLeg(l, m, [m[0] + v[0], m[1] + v[1]]);
    const c1 = legAims(l).c;
    near(c1[0] - c0[0], v[0], 1e-6); near(c1[1] - c0[1], v[1], 1e-6, `curve moved by ${v}`);
    eq(l.bend, 30, 'same curve');
    const g = legGeom(l);
    near(outlineDepth(a, g.p0), 0, 0.3); near(outlineDepth(b, g.p1), 0, 0.3, 'ends slid along the edges');
    select();
  }
});

test('an open leg moves with the pointer, sliding along the tensor edge', () => {
  const t = addTensor({ x: 0, y: 0 }), o = addOpenLeg(t.id, 'n');
  refreshAll();
  const f0 = legGeom(o).p1.slice();
  slideLeg(o, [0, -36], [9, -30]);
  const g = legGeom(o);
  near(g.p0[0], 9, 1e-6); near(g.p1[0], 9, 1e-6, 'moved sideways, still pointing up');
  near(g.p1[1], f0[1] + 6, 1e-6, 'free end follows the pointer');
  near(outlineDepth(t, g.p0), 0, 0.3, 'leaves from the edge');
});

test('a slid leg stays on its tensor, and snaps to half-lanes', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 }), l = addLink(a.id, b.id);
  refreshAll();
  slideLeg(l, [72, 0], [72, 200]);
  ok(Math.abs(l.aoA[1]) <= 21 + 1e-6, `cannot leave the circle (${l.aoA[1]})`);
  ok(outlineDepth(a, legGeom(l).p0) > -0.3, 'end still on the circle');
  const l2 = addLink(a.id, b.id, { bend: 0 }); settings.snap = true; refreshAll();
  slideLeg(l2, [72, 0], [72, 8]);
  near(l2.aoA[1], LANE_GAP / 2, 1e-6, 'snapped to 6 pt');
});

test('a free line has three handles: drag the ends, bend it from the middle, move it, restyle it', () => {
  const w = addLine({ kind: 'line', p0: [0, 0], p1: [96, 0] });
  select(w.id);
  ok(lineHandle(w, 'p0') && lineHandle(w, 'p1') && lineHandle(w, 'mid'), 'ends and middle');
  canvasDrag(lineHandle(w, 'p1'), center(lineHandle(w, 'p1')), toClient([144, 48]));
  near(w.p1[0], 144, 1e-3); near(w.p1[1], 48, 1e-3, 'the end follows'); eq(w.p0, [0, 0], 'the start stays');
  select(w.id);
  const mid = geomAt(lineGeom(w), 0.5).p, n = norm([-(w.p1[1] - w.p0[1]), w.p1[0] - w.p0[0]]);
  canvasDrag(lineHandle(w, 'mid'), center(lineHandle(w, 'mid')), toClient([mid[0] + n[0] * 30, mid[1] + n[1] * 30]));
  near(w.bend, 30, 1, 'bent');
  const m2 = geomAt(lineGeom(w), 0.5).p;
  near(m2[0], mid[0] + n[0] * 30, 1); near(m2[1], mid[1] + n[1] * 30, 1, 'its middle goes where the handle went');
  // the line itself moves it
  select();
  const p0 = w.p0.slice(), from = toClient(geomAt(lineGeom(w), 0.25).p);
  canvasDrag($(`#scene .hit[data-id="${w.id}"]`), from, [from[0] + 48 * view.k, from[1]]);
  near(w.p0[0], p0[0] + 48, 1e-3); near(w.p0[1], p0[1], 1e-3, 'moved by dragging it'); eq([...sel], [w.id], 'and selected');
  // style
  pickChip('lineColor', TOMATO);
  eq(w.color, TOMATO);
  setField($('#right input[data-prop="wsw"]'), 6);
  eq(w.sw, 6);
  const dash = $('#right input[data-prop="wdash"]'); dash.checked = true; dash.dispatchEvent(new Event('change', { bubbles: true }));
  ok(w.dash && buildScene(null, true).find(it => it.id === w.id).dash, 'dashed');
  undo(); ok(!lineById(w.id).dash, 'undo');
});

/* ---------- leg handles ---------- */
test('a selected leg shows three handles: both edge ends and the middle', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 }), p = addTensor({ shape: 'point', x: 0, y: 144 });
  const l = addLink(a.id, b.id), o = addOpenLeg(a.id, 'n'), lp = addLink(a.id, p.id);
  select(l.id);
  eq($$('#overlay .leghandle').map(e => e.dataset.lh).sort(), ['a', 'b', 'mid']);
  const g = legGeom(l), ca = center(legHandle(l, 'a')), want = toClient(g.p0);
  near(ca[0], want[0], 0.6); near(ca[1], want[1], 0.6, 'edge handle on the tensor edge');
  const cm = center(legHandle(l, 'mid')), wm = toClient([72, 0]);
  near(cm[0], wm[0], 0.6, 'middle handle in the middle');
  eq(LEG_HANDLE_PX, 4, 'small, to leave room to drag a network between them');
  near(+legHandle(l, 'a').getAttribute('r') * view.k, LEG_HANDLE_PX, 0.01, 'their size on screen');
  eq(css(legHandle(l, 'a'), 'fill'), 'rgb(255, 255, 255)'); eq(css(legHandle(l, 'a'), 'stroke'), 'rgb(123, 104, 238)');
  eq(css(legHandle(l, 'a'), 'cursor'), 'grab');
  select(o.id);
  eq($$('#overlay .leghandle').map(e => e.dataset.lh).sort(), ['a', 'end', 'mid'], 'open leg: edge, middle, free end');
  select(lp.id);
  eq($$('#overlay .leghandle').map(e => e.dataset.lh).sort(), ['a', 'mid'], 'no edge handle on an anchor point');
  ok(!handle('s'), 'one leg: no box');
});

test('2+ selected legs also get a box that reshapes them all: their ends on tensors stay', () => {
  const ts = [0, 96, 192].map(x => addTensor({ x, y: -240 })), os = ts.map(t => addOpenLeg(t.id, 's')), k = addLink(ts[0].id, ts[1].id);
  commit(); select(...os.map(q => q.id));
  eq($$('#overlay .handle').length, 8, 'a box with eight resize handles'); eq($$('#overlay .rotzone').length, 4, 'and four rotate corners');
  eq($$('#overlay .leghandle').length, 9, 'each leg keeps its three handles');
  eq(document.elementFromPoint(...center(legHandle(os[0], 'end'))), legHandle(os[0], 'end'), 'a free end away from the box handles is still its own handle');
  const all = $$('#overlay > *'), lastLeg = all.indexOf(legHandle(os[2], 'end'));
  ok($$('#overlay .handle, #overlay .rotzone').every(e => all.indexOf(e) > lastLeg), 'the box handles are drawn over the legs\' handles');
  eq(document.elementFromPoint(...center(handle('s'))), handle('s'), 'where they meet, the box handle is on top');
  const at = os.map(q => legGeom(q)), steps = undoHistory.past.length;
  // stretched down: the ends on the tensors stay, the free ends go down together, the legs stay straight
  dragHandle('s', [0, 24]);
  os.forEach((q, i) => {
    const q2 = legGeom(q);
    near(q2.p0[0], at[i].p0[0], 0.01); near(q2.p0[1], at[i].p0[1], 0.01, 'end on the tensor stays');
    near(q2.p1[0], at[i].p1[0], 0.01, 'free end straight down');
    ok(q2.p1[1] > at[i].p1[1] + 15, `longer (${r2(at[i].p1[1])} → ${r2(q2.p1[1])})`);
    near(q2.p1[1], legGeom(os[0]).p1[1], 0.01, 'all alike');
    for (const c of legHandlePoints(q2)) near(c[0], q2.p0[0], 0.01, 'still straight');
  });
  eq(undoHistory.past.length, steps + 1, 'one undo step');
  undo(); os.forEach((q, i) => near(legGeom(legById(q.id)).p1[1], at[i].p1[1], 0.01, 'undone'));
  // turned: the free ends swing about the box's middle, the ends on the tensors stay
  os.forEach((q, i) => { os[i] = legById(q.id); }); select(...os.map(q => q.id));
  const F = selectionFrame();
  ok(F.legsOnly, 'the box is a legs box');
  dragTurn('se', F.c, 20);
  os.forEach((q, i) => {
    const q2 = legGeom(q), v = rotVec([at[i].p1[0] - F.c[0], at[i].p1[1] - F.c[1]], 20);
    near(q2.p0[0], at[i].p0[0], 0.01); near(q2.p0[1], at[i].p0[1], 0.01, 'end on the tensor stays');
    near(q2.p1[0], F.c[0] + v[0], 0.5); near(q2.p1[1], F.c[1] + v[1], 0.5, 'free end turned about the box');
  });
  // a link with them: its ends stay on its tensors, its curve takes the box's stretch
  undo(); select(os[0].id, k.id);
  const kg = legGeom(legById(k.id));
  dragHandle('n', [0, -24]);
  const kn = legGeom(legById(k.id));
  near(kn.p0[0], kg.p0[0], 0.01); near(kn.p1[0], kg.p1[0], 0.01, 'link ends stay');
  near(kn.p0[1], kg.p0[1], 0.01, 'on their tensors');
  ok(kn.k && legHandlePoints(kn).every(c => c[1] < kg.p0[1] - 5), 'its curve handles go up with the box: it bulges up');
});

test('dragging an edge handle slides the leg around the tensor edge', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
  const l = addLink(a.id, b.id), o = addOpenLeg(a.id, 'e', { len: 60 });
  commit();
  select(l.id);
  dragLegHandle(l, 'a', [0, -80]);
  near(l.aoA[0], 0, 0.3); near(l.aoA[1], -24, 0.3, 'pinned at the top of the circle');
  near(legGeom(l).p0[1], -24, 0.3);
  eq(l.aoB, [0, 0], 'other end untouched');
  a.w = a.h = 30;
  near(outlineDepth(a, legGeom(l).p0), 0, 0.3, 'stays on the edge when the tensor shrinks');
  a.w = a.h = 48; select(l.id);
  dragLegHandle(l, 'a', [100, 2]);
  eq(l.aoA, [0, 0], 'let go near its usual spot: follows the tensors again');
  select(o.id);
  const free = legGeom(o).p1.slice();
  dragLegHandle(o, 'a', [0, 80]);
  near(legGeom(o).p0[1], 24, 0.3, 'open leg now leaves from the bottom');
  near(legGeom(o).p1[0], free[0], 0.01); near(legGeom(o).p1[1], free[1], 0.01, 'its free end stays put');
  undo();
  eq(legById(o.id).aoA, [0, 0], 'one undo step');
});

test('with snapping, a leg end slides along a straight side in grid steps, right up to its corners', () => {
  settings.snap = true;
  const c = addTensor({ x: 0, y: -96 }), r = addTensor({ x: 200, y: 0, shape: 'rect', w: 48, h: 240 });
  const l = addLink(c.id, r.id);
  commit(); select(l.id);
  const sides = tensorSides(r);
  eq(sides.length, 4, 'a rectangle has four straight sides');
  ok(tensorSides(c).length === 0, 'a circle none');
  dragLegHandle(l, 'b', [170, -61]);
  let p = legGeom(l).p1;
  near(p[0], 176, 0.3); near(p[1], -60, 0.3, 'on the left side, on the grid line nearest the pointer (15° steps could not)');
  dragLegHandle(l, 'b', [170, -95]);
  p = legGeom(l).p1;
  near(p[1], -96, 0.3, 'further up: level with the circle, a horizontal link');
  near(legGeom(l).p0[1], -96, 1, 'the circle end is level too');
  for (const q of [[172, -112], [172, -118], [178, -116]]) { // beside the straight part's end, and on the rounded corner
    dragLegHandle(l, 'b', q);
    p = legGeom(l).p1;
    const sd = sideAt(r, p);
    ok(sd && Math.abs(sd.n[0] + 1) < 1e-6, 'still on the left side');
    near(p[1], -108, 0.3, 'at its top grid step, not back down where 15° steps go');
  }
  dragLegHandle(l, 'b', [200, -150]);
  near(legGeom(l).p1[1], -120, 0.3, 'over the top: the top side');
  // a circle still turns in 15° steps
  dragLegHandle(l, 'a', [-10, -96 - 40]);
  near(angleOf([legGeom(l).p0[0] - c.x, legGeom(l).p0[1] - c.y]), -105, 0.5, 'circle: 15° steps (-104° to -105°)');
});

test('dragging the middle handle moves the middle freely (any direction), open legs and links too', () => {
  settings.snap = false;
  const a = addTensor({ x: 0, y: 0 }), o = addOpenLeg(a.id, 'e', { len: 120 });
  select(o.id);
  const m = geomAt(legGeom(o), 0.5).p, end0 = legGeom(o).p1.slice();
  dragLegHandle(o, 'mid', [m[0], m[1] + 20]);
  let p = geomAt(legGeom(o), 0.5).p;
  near(p[0], m[0], 0.1); near(p[1], m[1] + 20, 0.1, 'the middle went down 20');
  ok(o.hk && legGeom(o).k, 'drawn as a curve with handles');
  dragLegHandle(o, 'mid', [m[0] + 25, m[1] + 20]);
  p = geomAt(legGeom(o), 0.5).p;
  near(p[0], m[0] + 25, 0.1); near(p[1], m[1] + 20, 0.1, 'and sideways too: not only across the leg');
  near(legGeom(o).p1[0], end0[0], 1e-6); near(legGeom(o).p1[1], end0[1], 1e-6, 'the free end stays');
  ok($('#right [data-action="straighten"]'), 'Straighten offered');
  clickRight('straighten');
  ok(!o.bend && !o.tan && !o.hk, 'straight again');
  // a link: its middle goes where it is dragged, its ends stay on their tensors
  const b = addTensor({ x: 192, y: 0 }), l = addLink(a.id, b.id);
  select(l.id);
  dragLegHandle(l, 'mid', [70, -40]);
  p = geomAt(legGeom(l), 0.5).p;
  near(p[0], 70, 0.1); near(p[1], -40, 0.1, 'link middle where dropped');
  const g = legGeom(l);
  near(Math.hypot(g.p0[0] - a.x, g.p0[1] - a.y), 24, 0.5); near(Math.hypot(g.p1[0] - b.x, g.p1[1] - b.y), 24, 0.5, 'ends on the edges');
});

test('dragging the middle handle leaves both ends where they are on their tensors', () => {
  settings.snap = false;
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 240, y: 48, shape: 'rect', w: 48, h: 144 });
  const l = addLink(a.id, b.id), o = addOpenLeg(a.id, 's');
  commit(); refreshAll();
  for (const [leg, to] of [[l, [100, -60]], [l, [140, 90]], [o, [40, 70]]]) {
    select(leg.id);
    const g0 = legGeom(legById(leg.id));
    dragLegHandle(legById(leg.id), 'mid', to);
    const g = legGeom(legById(leg.id)), mid = geomAt(g, 0.5).p;
    near(mid[0], to[0], 0.1); near(mid[1], to[1], 0.1, 'the middle where it was dragged');
    near(g.p0[0], g0.p0[0], 1e-6); near(g.p0[1], g0.p0[1], 1e-6, 'the first end stays on its edge');
    near(g.p1[0], g0.p1[0], 1e-6); near(g.p1[1], g0.p1[1], 1e-6, 'the other end stays too');
  }
});

test('Handles: a yellow toggle; a handle out of each end shapes its half of the leg, the middle stays; its own handle turns it there; the shape stays when it is turned off', () => {
  settings.snap = false;
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 192, y: 0 }), l = addLink(a.id, b.id);
  commit(); select(l.id); refreshAll();
  const hb = () => $('#right [data-action="legHandles"]'), h = k => $(`#overlay .leghandle[data-lid="${l.id}"][data-lh="${k}"]`);
  ok(hb() && !hb().classList.contains('on'), 'a Handles button, off');
  ok(h('mid') && !h('ka'), 'the usual handles');
  const before = JSON.stringify(legGeom(l));
  hb().click();
  ok(hb().classList.contains('on'), 'on');
  eq(getComputedStyle(hb()).backgroundColor, 'rgb(255, 196, 0)', 'palette yellow');
  ok(h('ka') && h('kb') && h('mid') && h('ma') && h('mb'), 'a handle out of each end, and the middle with two');
  ok(h('a') && h('b'), 'the ends can still slide round the edges');
  eq($$('#overlay .hkline').length, 3, 'on a line from each end and one through the middle');
  eq(JSON.stringify(legGeom(l)), before, 'turning it on changes nothing');
  // on a straight leg all sit evenly spaced along it
  const g0 = legGeom(l);
  ['ka', 'ma', 'mid', 'mb', 'kb'].forEach((k, i) => { near(Number(h(k).getAttribute('cx')), g0.p0[0] + (g0.p1[0] - g0.p0[0]) * (i + 1) / 6, 0.01, k); near(Number(h(k).getAttribute('cy')), 0, 0.01, k); });
  // drag A's handle up: the leg leaves A towards it
  canvasDrag(h('ka'), center(h('ka')), toClient([60, -80]));
  const L1 = legById(l.id), g = legGeom(L1);
  ok(L1.tan && L1.hk, 'hand-set handles');
  const dots = q => legHalves(legGeom(q)).map(C => [C[1], C[2]]).flat(); // ka, ma, mb, kb
  near(dots(L1)[0][0], 60, 0.01); near(dots(L1)[0][1], -80, 0.01, 'the handle is where it was dropped');
  const d = norm([60 - g.p0[0], -80 - g.p0[1]]), dA = norm([g.p0[0] - a.x, g.p0[1] - a.y]);
  near(d[0], dA[0], 1e-6); near(d[1], dA[1], 1e-6, 'the leg leaves the edge from the centre, towards the handle');
  near(g.k[1][0], 192 - 24 - (192 - 48) / 3, 0.5, 'the other handle stays');
  ok(geomAt(g, 0.25).p[1] < -5, 'bent up');
  const at = (q, t) => geomAt(legGeom(q), t).p, atMid = msg => { const m = at(legById(l.id), 0.5); near(m[0], 96, 0.01, msg); near(m[1], 0, 0.01, msg); };
  atMid('the middle stays'); near(at(L1, 0.75)[1], 0, 0.01, 'B’s half too');
  // the other end
  const half = [0.1, 0.25, 0.4].map(t => at(L1, t));
  canvasDrag(h('kb'), center(h('kb')), toClient([150, 60]));
  const L2 = legById(l.id);
  near(dots(L2)[3][1], 60, 0.01, 'B’s handle too'); atMid('the middle still stays');
  [0.1, 0.25, 0.4].forEach((t, i) => eq(at(L2, t).map(r2), half[i].map(r2), 'A’s half stays'));
  const [d0, d1] = [0.5 - 1e-9, 0.5].map(t => geomAt(legGeom(L2), t).d);
  near(d0[0], d1[0], 1e-6); near(d0[1], d1[1], 1e-6, 'smooth in the middle');
  eq($(`#scene [data-id="${l.id}"]`).getAttribute('d').match(/C/g).length, 2, 'drawn in two halves');
  eq(center(h('mid')).map(Math.round), toClient([96, 0]).map(Math.round), 'the middle dot is there');
  // the middle's handle: the one across turns along, its length kept; the middle and the ends' handles stay
  const D0 = dots(L2), len = p => Math.hypot(p[0] - 96, p[1]);
  canvasDrag(h('ma'), center(h('ma')), toClient([96, -40]));
  const L3 = legById(l.id), D1 = dots(L3);
  eq(D1[1].map(r2), [96, -40], 'where it was dropped'); atMid('the middle itself stays');
  eq(D1[2].map(r2), [96, r2(len(D0[2]))], 'straight across, as long as before');
  eq([D1[0], D1[3]].map(p => p.map(r2)), [D0[0], D0[3]].map(p => p.map(r2)), 'the ends’ handles stay');
  canvasDrag(h('mb'), center(h('mb')), toClient([136, 0]));
  eq(dots(legById(l.id)).slice(1, 3).map(p => p.map(r2)), [[56, 0], [136, 0]], 'the other side too');
  const shaped = JSON.stringify(legGeom(legById(l.id)));
  hb().click();
  ok(!hb().classList.contains('on') && !h('ka') && h('mid'), 'off: the usual handles again');
  eq(JSON.stringify(legGeom(legById(l.id))), shaped, 'the shape stays');
  undo(); undo(); undo(); undo(); ok(!legById(l.id).hk, 'four drags, four undo steps');
  // deselecting ends Handles mode
  select(l.id); hb().click(); ok(legHandleMode); select(); ok(!legHandleMode, 'nothing selected: mode off');
});

test('Handles on an open leg: its free end too; it turns with its tensor; Straighten and the middle handle clear it', () => {
  settings.snap = false;
  const a = addTensor({ x: 0, y: 0 }), o = addOpenLeg(a.id, 'e');
  commit(); select(o.id);
  $('#right [data-action="legHandles"]').click();
  const h = k => $(`#overlay .leghandle[data-lid="${o.id}"][data-lh="${k}"]`);
  // as short as a new leg is: the middle handle on top, the curve handles still to be grabbed beside it
  const under = k => { const [x, y] = center(h(k)); return document.elementFromPoint(x, y).dataset.lh; }, all = ['a', 'ka', 'ma', 'mid', 'mb', 'kb', 'end'];
  eq(all.map(under), all, 'all of them on a short leg');
  o.end = [96, 0]; commit(); refreshAll();
  ok(h('kb') && h('end'), 'a handle at the free end, and the end itself');
  canvasDrag(h('kb'), center(h('kb')), toClient([100, 70]));
  let l = legById(o.id), g = legGeom(l);
  eq(legHalves(g)[1][2].map(r2), [100, 70], 'free-end handle where dropped');
  near(g.p1[0], 96, 0.01, 'the free end stays');
  ok(geomAt(g, 0.6).p[1] > 3, 'curved');
  // turning the tensor turns the whole shape
  const m0 = geomAt(g, 0.5).p;
  rotateTensors([a.id], 90);
  const m1 = geomAt(legGeom(l), 0.5).p;
  near(m1[0], -m0[1], 1e-6); near(m1[1], m0[0], 1e-6, 'turned with its tensor');
  commit(); refreshAll();
  ok($('#right [data-action="straighten"]'), 'Straighten is offered');
  clickRight('straighten');
  l = legById(o.id);
  ok(!l.tan && !l.hk && !l.mid, 'straight again');
  // the middle handle (Handles off) moves the hand-set shape: both handles go along, so the middle follows
  ok(legHandleMode, 'still in Handles mode while the leg stays selected');
  canvasDrag(h('ka'), center(h('ka')), toClient([30, 60]));
  ok(legById(o.id).hk && legById(o.id).mid, 'shaped');
  $('#right [data-action="legHandles"]').click();
  const g1 = legGeom(legById(o.id)), mid1 = geomAt(g1, 0.5).p, k1 = legHandlePoints(g1);
  canvasDrag(h('mid'), toClient(mid1), toClient([mid1[0] - 12, mid1[1] + 18]));
  l = legById(o.id);
  ok(l.hk && l.tan && !l.bend, 'the hand-set handles survive');
  const g2 = legGeom(l), mid2 = geomAt(g2, 0.5).p, k2 = legHandlePoints(g2);
  near(mid2[0], mid1[0] - 12, 0.5); near(mid2[1], mid1[1] + 18, 0.5, 'the middle followed the pointer');
  near(k2[1][0] - k1[1][0], k2[0][0] - k1[0][0], 1e-6); near(k2[1][1] - k1[1][1], k2[0][1] - k1[0][1], 1e-6, 'both handles moved together, by the same step');
  // Level resets them
  clickRight('level');
  ok(!legById(o.id).hk && !legById(o.id).tan && !legById(o.id).mid, 'Level: back to a plain straight leg');
});

/* ---------- labels ---------- */
test('leg labels can be dragged along the leg and away from it, within a margin', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 200, y: 0 });
  const l = addLink(a.id, b.id, { label: { text: 'x' } });
  refreshAll();
  const lab = () => $(`#scene text[data-role="llabel"][data-id="${l.id}"]`);
  const p0 = legLabelPos(l);
  canvasDrag(lab(), toClient(p0), toClient([p0[0] + 40, p0[1] - 20]));
  near(l.label.t, (140 - 24) / 152, 0.01, 'moved along (measured from edge to edge)');
  near(Math.abs(l.label.off), 44, 0.6, 'and farther from the leg');
  const p1 = legLabelPos(l);
  near(p1[0], p0[0] + 40, 0.6); near(p1[1], p0[1] - 20, 0.6, 'label follows the pointer');
  canvasDrag(lab(), toClient(p1), toClient([p1[0], p1[1] - 300]));
  eq(Math.abs(l.label.off), LEG_LABEL_MAX_OFF, 'but no farther than the margin');
  canvasDrag(lab(), toClient(legLabelPos(l)), toClient([100, 30]));
  ok(l.label.off < 0 || legLabelPos(l)[1] > 0, 'can go to the other side');
  near(legLabelPos(l)[1], 30, 0.6);
});

test('an open leg\'s label can go as far past the leg\'s end as to its side', () => {
  const a = addTensor({ x: 0, y: 0 }), o = addOpenLeg(a.id, 's');
  o.label = { ...o.label, text: 'd' }; refreshAll();
  const lab = () => $(`#scene text[data-role="llabel"][data-id="${o.id}"]`), end = legGeom(o).p1;
  canvasDrag(lab(), toClient(legLabelPos(o)), toClient([end[0], end[1] + 40]));
  near(legLabelPos(o)[1], end[1] + 40, 0.6, 'well clear of the end, under the pointer');
  near(legLabelPos(o)[0], end[0], 0.6, 'straight below it');
  canvasDrag(lab(), toClient(legLabelPos(o)), toClient([end[0], end[1] + 300]));
  near(legLabelPos(o)[1], end[1] + LEG_LABEL_MAX_OFF, 0.6, 'but no farther than the margin');
});

test('a QR / SVD label is dragged along and off its cut, like a leg label', () => {
  const c = addLine({ kind: 'cut', p0: [0, 0], p1: [96, 96], label: 'QR' });
  refreshAll();
  const el = () => $(`#scene text[data-role="linelabel"][data-id="${c.id}"]`);
  ok(el(), 'the label is on the canvas');
  const p0 = lineLabelPos(c), from = toClient(p0);
  // along the cut, towards its end, and further off it
  const n = labelNormal(geomAt(lineGeom(c), 0.5).d), to = [p0[0] + 24 + n[0] * 10, p0[1] + 24 + n[1] * 10];
  canvasDrag(el(), from, toClient(to));
  const w = lineById(c.id);
  eq([...sel], [c.id], 'the cut is selected');
  ok(w.lt > 0.6 && w.lt < 0.9, 'moved along: ' + w.lt);
  near(w.loff, CUT_SW / 2 + CUT_LABEL_SIZE * 0.75 + 10, 1.5, 'and further off');
  const p1 = lineLabelPos(w);
  near(p1[0], to[0], 1.5); near(p1[1], to[1], 1.5, 'it went where it was dragged');
  ok(Math.abs(w.p0[0]) < 1e-9 && Math.abs(w.p1[0] - 96) < 1e-9, 'the cut itself stays');
  // never further than a leg label
  const off1 = w.loff;
  canvasDrag(el(), toClient(lineLabelPos(w)), toClient([200, -100]));
  ok(Math.abs(lineById(c.id).loff) <= LEG_LABEL_MAX_OFF, 'kept near');
  undo(); near(lineById(c.id).loff, off1, 1e-9, 'undo');
  // it turns with the cut
  select(c.id); clickRight('cutRotR');
  const q = lineById(c.id), r = lineLabelPos(q), m = geomAt(lineGeom(q), q.lt).p;
  near(Math.hypot(r[0] - m[0], r[1] - m[1]), Math.abs(q.loff), 1e-6, 'same distance off after turning');
});

/* ---------- right button ---------- */
/* a – b linked, c below b on its own */
const linkAndTensor = () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 192, y: 0 }), c = addTensor({ x: 192, y: 192 });
  const l = addLink(a.id, b.id, { color: TOMATO });
  commit(); refreshAll();
  return { a, b, c, l };
};
test('right-click a link near an end: that end comes off its tensor and follows the pointer, until a click drops it', () => {
  const { a, b, c, l } = linkAndTensor();
  // near b's end: the link comes off b, an open leg of a whose end follows the pointer
  rightClick(legEl(l.id), [160, 0]);
  eq(drag && drag.mode, 'placeleg', 'following the pointer');
  eq([legById(l.id).a, legById(l.id).b], [a.id, null], 'off b, still on a');
  hover([120, 80]);
  const g = legGeom(legById(l.id));
  near(g.p1[0], 120, 1e-6); near(g.p1[1], 80, 1e-6, 'its end is at the pointer');
  clickAt([120, 80]);
  ok(!drag, 'dropped');
  eq([legById(l.id).b, legById(l.id).color], [null, TOMATO], 'an open leg now, same style');
  eq([...sel], [l.id], 'selected');
  undo(); eq(legById(l.id).b, b.id, 'one undo step: the link is back'); refreshAll();
  // near a's end, dropped on c: now a link from b to c
  rightClick(legEl(l.id), [30, 0]);
  eq(legById(l.id).a, b.id, 'off a, on b');
  hover([192, 192]);
  clickAt([192, 192]);
  const n = state.legs.find(q => q.b && [q.a, q.b].sort().join() === [b.id, c.id].sort().join());
  ok(n, 'dropped on c: b – c');
  ok(!state.legs.some(q => q.b && (q.a === a.id || q.b === a.id)), 'nothing on a any more');
  undo(); refreshAll();
});

test('Escape puts a leg on the pointer back as it was', () => {
  const { a, b, l } = linkAndTensor();
  rightClick(legEl(l.id), [165, 0]);
  hover([100, 120]);
  key('Escape');
  ok(!drag, 'cancelled');
  eq([legById(l.id).a, legById(l.id).b], [a.id, b.id], 'Esc: the link as it was');
});

test('right-click the middle of a link cuts it in two', () => {
  const { a, b, l } = linkAndTensor();
  rightClick(legEl(l.id), [96, 0]);
  ok(!legById(l.id), 'the link is gone');
  const stubs = state.legs.filter(q => !q.b);
  eq(stubs.map(q => q.a).sort(), [a.id, b.id].sort(), 'an open leg on each tensor');
  eq([...sel].sort(), stubs.map(q => q.id).sort(), 'both selected');
  ok(!drag, 'nothing on the pointer');
  undo(); ok(legById(l.id), 'one undo step');
});

test('right-click an open leg anywhere: its free end follows the pointer', () => {
  const { c } = linkAndTensor();
  const o = addOpenLeg(c.id, 'e'); commit(); refreshAll();
  const go = legGeom(o);
  rightClick(legEl(o.id), [(go.p0[0] + go.p1[0]) / 2, 192]);
  eq(drag && drag.mode, 'placeleg', 'open leg: following the pointer');
  hover([300, 260]);
  clickAt([300, 260]);
  const go2 = legGeom(legById(o.id));
  near(go2.p1[0], 300, 1e-6); near(go2.p1[1], 260, 1e-6, 'dropped there');
  eq(legById(o.id).a, c.id, 'still on its tensor');
});

test('right-click on a selected leg’s end handle also picks that end up', () => {
  settings.snap = false;
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 192, y: 0 }), l = addLink(a.id, b.id);
  commit(); select(l.id); refreshAll();
  const h = $(`#overlay .leghandle[data-lid="${l.id}"][data-lh="b"]`);
  ok(h, 'the handle is there');
  const p = center(h);
  pointer('pointerdown', h, p, { button: 2, buttons: 2 }); pointer('pointerup', svgEl, p, { button: 2, buttons: 0 });
  eq(drag && drag.mode, 'placeleg');
  eq(legById(l.id).b, null, 'off b');
  key('Escape');
  eq(legById(l.id).b, b.id, 'and back');
});

test('right-dragging from a tensor draws a new leg: open where it is dropped, a link when dropped on a tensor', () => {
  settings.snap = true;
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ shape: 'rect', x: 240, y: 0 }); b.h = 336; commit(); refreshAll(); // tall
  const rdrag = (from, to) => {
    pointer('pointerdown', tensorEl(a.id), toClient(from), { button: 2, buttons: 2 });
    pointer('pointermove', svgEl, toClient([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]), { buttons: 2 });
    pointer('pointermove', svgEl, toClient(to), { buttons: 2 });
    pointer('pointerup', svgEl, toClient(to), { button: 2, buttons: 0 });
  };
  const v0 = [view.x, view.y];
  rdrag([0, 0], [70, -95]);
  eq([view.x, view.y], v0, 'no panning');
  eq(state.legs.length, 1, 'one new leg');
  const o = state.legs[0];
  eq([o.a, o.b], [a.id, null], 'an open leg on the tensor');
  eq([a.x + o.aoA[0] + o.end[0], a.y + o.aoA[1] + o.end[1]], [72, -96], 'its free end where it was dropped (snapped)');
  ok(sel.has(o.id) && sel.size === 1, 'and selected');
  undo(); eq(state.legs.length, 0, 'one undo step'); refreshAll();
  rdrag([0, 0], [168, 72]); // 48 pt left of the tall tensor: its outline counts, not a circle round it
  ok(state.legs.length === 1 && !state.legs[0].b, 'dropped beside a tensor: open'); undo(); refreshAll();
  rdrag([0, 0], [240, 6]);
  eq(state.legs.length, 1);
  eq([state.legs[0].a, state.legs[0].b], [a.id, b.id], 'dropped on another tensor: a link');
});

test('a right-click on a tensor adds a leg towards the click, its end on the pointer until the next click', () => {
  settings.snap = true;
  const a = addTensor({ x: 0, y: 0 }); commit(); refreshAll();
  rightClick(tensorEl(a.id), [-10, 0]);
  const [c] = openLegs();
  ok(c, 'a right-click adds an open leg');
  near(norm(c.end)[0], -1, 1e-6, 'pointing to the click (left)'); near(legLen(c), LEG_OUT, 0.5, 'the usual length');
  ok(sel.has(c.id), 'selected');
  hover([-70, 50]);
  hover([-95, 70]);
  eq([a.x + c.aoA[0] + c.end[0], a.y + c.aoA[1] + c.end[1]], [-96, 72], 'its free end follows the pointer, no button held (snapped)');
  clickAt([-95, 70]);
  eq([a.x + c.aoA[0] + c.end[0], a.y + c.aoA[1] + c.end[1]], [-96, 72], 'the next click drops it there');
  hover([-200, 200]);
  eq([a.x + c.aoA[0] + c.end[0], a.y + c.aoA[1] + c.end[1]], [-96, 72], 'and it no longer follows');
  ok(sel.has(c.id) && sel.size === 1, 'still selected: no area selection from that click');
  undo(); eq(state.legs.length, 0, 'one undo step');
});

test('a leg on the pointer: a click on another tensor makes a link, Escape takes it back', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ shape: 'rect', x: 240, y: 0 }); b.h = 336; commit(); refreshAll();
  rightClick(tensorEl(a.id), [10, 0]);
  hover([200, 0]);
  hover([236, 4]);
  ok(svgEl.classList.contains('dropok'), 'over a tensor: shows it can be dropped');
  clickAt([236, 4]);
  eq(state.legs.map(l => [l.a, l.b]), [[a.id, b.id]], 'a link, no open leg left');
  rightClick(tensorEl(a.id), [0, 10]);
  eq(state.legs.length, 2);
  key('Escape');
  eq(state.legs.length, 1, 'Escape: no new leg');
  hover([0, 200]);
  eq(drag, null, 'nothing hangs on the pointer any more');
});

test('dragging with the right button pans, on empty canvas and over a leg', () => {
  const { l } = linkAndTensor();
  for (const [what, el, p] of [['empty canvas', () => svgEl, [600, 600]], ['a leg', () => legEl(l.id), [96, 0]]]) {
    const vx = view.x, q = toClient(p);
    pointer('pointerdown', el(), q, { button: 2, buttons: 2 });
    pointer('pointermove', svgEl, [q[0] + 60, q[1]], { button: 2, buttons: 2 });
    pointer('pointerup', svgEl, [q[0] + 60, q[1]], { button: 2, buttons: 0 });
    near(view.x - vx, 60, 1e-6, what);
  }
  ok(legById(l.id), 'the link untouched');
});

/* ---------- double-click ---------- */
test('double-click: a tensor selects its network (even though the first click redraws it), empty canvas adds a circle', () => {
  settings.snap = true;
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), l = addLink(a.id, b.id), o = addOpenLeg(b.id, 'n'), lone = addTensor({ x: 0, y: 200 });
  commit(); refreshAll();
  dblAt(() => tensorEl(b.id), toClient([b.x, b.y]));
  eq([...sel].sort(), [a.id, b.id, l.id, o.id].sort(), 'its network, with all its legs');
  ok(!sel.has(lone.id), 'not other tensors');
  ok(!(document.activeElement && document.activeElement.closest && document.activeElement.closest('#right')), 'no text box');
  const n = state.tensors.length;
  dblAt(() => svgEl, toClient([205, 130]));
  eq(state.tensors.length, n + 1, 'empty canvas: a new tensor');
  const t = state.tensors[n];
  eq([t.shape, t.x, t.y], ['circle', 204, 132], 'a circle where it was double-clicked (snapped)');
  eq(t.fill, settings.newFill, 'in the colour for new tensors');
  ok(sel.has(t.id) && sel.size === 1, 'selected');
  undo(); eq(state.tensors.length, n, 'one undo step'); refreshAll();
  clickAt([300, 300]);
  clickAt([360, 300]);
  eq(state.tensors.length, n, 'two clicks in different places: no tensor');
  clickAt([300, 400]);
  pointer('pointerdown', svgEl, toClient([300, 400]), { shiftKey: true }); pointer('pointerup', svgEl, toClient([300, 400]));
  eq(state.tensors.length, n, 'a shift-click is not a double-click');
  select(); ok($('#right').textContent.includes('or empty canvas to add a circle'), 'the hint says so');
});

/* typing in place: the box over the drawn text, and what is typed in it */
const inplaceBox = () => $('#stage textarea.inplace'), drawnText = id => $(`#scene text[data-id="${id}"]`);
const keyInBox = (k, mods = {}) => !inplaceBox().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...mods }));
const typeInBox = v => setField(inplaceBox(), v, 'input');
test('double-click a text: typed in place, a box right on it with the caret where it was clicked; Enter keeps it', () => {
  const x = addText({ x: 400, y: 0, text: 'Hello' }); commit(); refreshAll();
  measureCtx.font = `${x.size}px ${FONT_STACK}`;
  const W = measureCtx.measureText('Hello').width, at = [x.x - W / 2 + measureCtx.measureText('He').width, x.y];
  dblAt(() => drawnText(x.id), toClient(at));
  ok(inplaceBox() && document.activeElement === inplaceBox(), 'a box to type in, focused');
  eq([inplaceBox().value, inplaceBox().selectionStart, inplaceBox().selectionEnd, [...sel]], ['Hello', 2, 2, [x.id]], 'its text, the caret where it was clicked, selected');
  eq(drawnText(x.id).style.visibility, 'hidden', 'the drawn text hidden meanwhile');
  const box = inplaceBox().getBoundingClientRect(), tb = drawnText(x.id).getBoundingClientRect();
  ok(Math.abs((box.left + box.right) / 2 - (tb.left + tb.right) / 2) < 2 && Math.abs(box.width - tb.width) < 6, `on the drawn text across (${r2(box.left)}–${r2(box.right)} vs ${r2(tb.left)}–${r2(tb.right)})`);
  ok(Math.abs((box.top + box.bottom) / 2 - (tb.top + tb.bottom) / 2) < 3, `and up and down (${r2(box.top)}–${r2(box.bottom)} vs ${r2(tb.top)}–${r2(tb.bottom)})`);
  eq(css(inplaceBox(), 'font-size'), r2(x.size * view.k) + 'px', 'its size at this zoom');
  typeInBox('Hello there');
  eq([x.text, $('#right .maintext').value], ['Hello there', 'Hello there'], 'typed: the text and the sidebar box');
  ok(!keyInBox('Enter', { shiftKey: true }), '⇧Enter: a new line');
  zoomAt(2, 100, 100); eq(css(inplaceBox(), 'font-size'), r2(x.size * view.k) + 'px', 'zooming: the box follows');
  const steps = undoHistory.past.length;
  ok(keyInBox('Enter'), 'Enter: done');
  ok(!inplaceBox() && x.text === 'Hello there' && drawnText(x.id).style.visibility !== 'hidden', 'kept, drawn again');
  eq(undoHistory.past.length, steps + 1, 'one undo step');
});

test('typing in place: the box is turned with its text, Escape puts the text back', () => {
  const x = addText({ x: 400, y: 0, text: 'Hello there', rot: 30 }); commit(); refreshAll();
  const steps2 = undoHistory.past.length;
  dblAt(() => drawnText(x.id), toClient([x.x, x.y]));
  ok(/rotate\(30deg\)/.test(inplaceBox().style.transform), 'turned with the text');
  typeInBox('nope'); keyInBox('Escape');
  ok(!inplaceBox() && x.text === 'Hello there' && undoHistory.past.length === steps2, 'Esc: as it was, no undo step');
});

test('double-click a label: typed in place, on one line; beside a tensor’s letters: its network', () => {
  const p = addTensor({ x: 400, y: 200, label: { text: 'A', size: 22, color: BLACK } }), q = addTensor({ x: 600, y: 200 }), ln = addLink(p.id, q.id);
  ln.label.text = 'i'; commit(); refreshAll();
  dblAt(() => $(`#scene text[data-id="${ln.id}"][data-role="llabel"]`), toClient(legLabelPos(ln)));
  typeInBox('j\nk'); eq([ln.label.text, inplaceBox().value], ['jk', 'jk'], 'a leg label stays one line');
  inplaceBox().blur(); ok(!inplaceBox() && ln.label.text === 'jk', 'a click elsewhere keeps it');
  dblAt(() => $(`#scene text[data-id="${p.id}"][data-role="tlabel"]`), toClient([p.x, p.y]));
  ok(inplaceBox() && inplaceBox().value === 'A' && sel.size === 1 && sel.has(p.id), 'a tensor label: typed in place, not its network');
  typeInBox('B'); ok(keyInBox('Enter', { shiftKey: true }) && !inplaceBox(), 'in a label ⇧Enter is done too: no new line');
  eq(p.label.text, 'B', 'the tensor label');
  dblAt(() => tensorEl(p.id), toClient([p.x + 20, p.y + 14]));
  ok(!inplaceBox() && sel.has(q.id) && sel.has(ln.id), 'beside its letters: the network');
});

test('double-click a leg: a circle tensor where it was clicked (a link: kept off its ends; an open leg: carrying on)', () => {
  settings.snap = false;
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 192, y: 0 }), l = addLink(a.id, b.id, { color: TOMATO });
  commit(); refreshAll();
  const n = state.tensors.length;
  dblAt(() => legEl(l.id), toClient([60, 0]));
  eq(state.tensors.length, n + 1, 'a new tensor');
  const t = state.tensors[n];
  eq(t.shape, 'circle');
  near(t.x, 60, 1e-6); near(t.y, 0, 1e-6, 'where it was double-clicked');
  eq([...sel], [t.id], 'selected');
  ok(!legById(l.id), 'the link is split');
  const ls = state.legs.filter(q => q.b);
  ok(ls.some(q => [q.a, q.b].sort().join() === [a.id, t.id].sort().join()) && ls.some(q => [q.a, q.b].sort().join() === [t.id, b.id].sort().join()), 'a – new – b');
  ok(ls.every(q => q.color === TOMATO), 'in the link’s style');
  undo(); eq(state.tensors.length, n, 'one undo step'); ok(legById(l.id), 'the link is back'); refreshAll();
  // right next to a tensor: moved off it
  dblAt(() => legEl(l.id), toClient([28, 0]));
  const u = state.tensors[n];
  near(u.x, 24 + 24 + GRID / 2, 1.5, 'clear of the tensor it would sit on: ' + u.x);
  undo(); refreshAll();
  // an open leg, long enough: there; a short one: a short link out from its tensor
  const c = addTensor({ x: 0, y: 300 }), o = addOpenLeg(c.id, 'e');
  o.end = [160, 0]; commit(); refreshAll();
  const g = legGeom(o);
  dblAt(() => legEl(o.id), toClient([g.p0[0] + 110, 300]));
  const v = state.tensors[state.tensors.length - 1];
  near(v.x, g.p0[0] + 110, 1e-6); near(v.y, 300, 1e-6, 'on the open leg, where clicked');
  const out = state.legs.find(q => q.a === v.id && !q.b);
  ok(out && norm(out.end)[0] > 0.99, 'the open leg carries on from it');
  undo(); refreshAll();
  const q = addOpenLeg(c.id, 'w'); commit(); refreshAll();
  dblAt(() => legEl(q.id), toClient([-30, 300]));
  const w = state.tensors[state.tensors.length - 1];
  near(w.x, -(24 + GRID + 24), 1e-6, 'a short leg: a short link away');
});

/* ---------- hand-drawn contract box ---------- */
test('Hand-drawn: drag a loop on the canvas, smoothed out; Esc cancels', () => {
  $('#btnBoxHand').click();
  ok(svgEl.classList.contains('drawmode') && $('#btnBoxHand').classList.contains('on'), 'drawing mode on');
  const cur = css(svgEl, 'cursor');
  ok(/^url\("data:image\/svg\+xml/.test(cur) && /tomato/.test(cur) && /3 23/.test(cur), 'the cursor is the little pen, tip on the pointer: ' + cur.slice(-40));
  ok(/^url/.test(css($('#scene'), 'cursor')), 'over the drawing too');
  // a shaky hand: ±5 pt wobble on an ellipse
  const loop = Array.from({ length: 121 }, (_, i) => { const a = i / 120 * 2 * Math.PI, w = i % 120 === 0 ? 0 : (i % 2 ? 5 : -5); return toClient([(100 + w) * Math.cos(a), (60 + w) * Math.sin(a)]); });
  pointer('pointerdown', svgEl, loop[0]);
  loop.slice(1).forEach(p => pointer('pointermove', svgEl, p));
  pointer('pointerup', svgEl, loop[loop.length - 1]);
  eq(state.boxes.length, 1, 'box made');
  const b = state.boxes[0];
  eq(b.shape, 'hand');
  ok(b.pts.length >= 6, 'follows the drawn line');
  const bb = boxBBox(b);
  near(bb.x1 - bb.x0, 200, 6); near(bb.y1 - bb.y0, 120, 6);
  const off = b.pts.map(p => Math.hypot(p[0] / 100, p[1] / 60) - 1);
  ok(Math.max(...off.map(Math.abs)) < 0.03, 'the wobble is smoothed away: ' + Math.max(...off.map(Math.abs)).toFixed(3));
  ok(!svgEl.classList.contains('drawmode'), 'back to normal afterwards');
  eq([...sel], [b.id]);
  $('#btnBoxHand').click();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  ok(!drawMode, 'Esc cancels');
  $('#btnBoxHand').click();
  const c = toClient([300, 300]);
  pointer('pointerdown', svgEl, c); pointer('pointerup', svgEl, c);
  eq([state.boxes.length, drawMode], [1, 'box'], 'a click makes nothing yet');
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  eq([drawMode, $$('#overlay .drawpath').length], [null, 0], 'Esc takes the line away too');
});

test('Hand-drawn: the pen can be lifted and go on; drawing ends when the loop closes', () => {
  const at = p => toClient(p), down = p => pointer('pointerdown', svgEl, at(p)), move = p => pointer('pointermove', svgEl, at(p)), up = p => pointer('pointerup', svgEl, at(p));
  const line = (p, q) => Array.from({ length: 11 }, (_, i) => [p[0] + (q[0] - p[0]) * i / 10, p[1] + (q[1] - p[1]) * i / 10]);
  const stroke = (p, q) => { down(p); line(p, q).slice(1).forEach(move); up(q); };
  const ends = () => ['drawstart', 'drawend'].map(c => $$(`#overlay .${c}`).length);
  for (const [btn, kind] of [['#btnBoxHand', 'boxes'], ['#btnTensorHand', 'tensors']]) {
    state = newState(); commit(); refreshAll();
    $(btn).click();
    down([0, 0]); line([0, 0], [120, 0]).slice(1).forEach(move);
    eq(ends(), [1, 0], 'a ring where it closes'); up([120, 0]);
    ok(drawMode, 'pen up: still drawing'); eq(ends(), [1, 1], 'and a dot where it goes on');
    const r = center($('#overlay .drawstart')), s = at([0, 0]); near(r[0], s[0], 0.6); near(r[1], s[1], 0.6);
    near($('#overlay .drawstart').getBoundingClientRect().width, 2 * CLOSE_PX, 2); zoomCenter(2);
    near($('#overlay .drawstart').getBoundingClientRect().width, 2 * CLOSE_PX, 2, 'zooming in between keeps the line'); zoomCenter(0.5);
    stroke([122, 1], [120, 80]);
    down([0, 80]); up([0, 80]); // pressed elsewhere: straight over to there
    eq([state[kind].length, drawPts.length > 15], [0, true], 'one line of three strokes');
    down([0, 80]); line([0, 80], [0, 0]).slice(1, -2).forEach(move);
    eq(state[kind].length, 0, 'not closed yet');
    move([0, CLOSE_PX / view.k - 1]);
    eq([state[kind].length, drawMode, drawPts.length], [1, null, 0], 'closed, though the pen is still down');
    const o = state[kind][0], b = kind === 'boxes' ? boxBBox(o) : tensorBox(o);
    eq([...sel], [o.id]); near(b.x1 - b.x0, 120, 8); near(b.y1 - b.y0, 80, 8, 'the whole outline');
    move([30, 30]); up([30, 30]);
    eq([state[kind].length, ends()], [1, [0, 0]], 'what the pen does after that is nothing more');
    undo(); eq(state[kind].length, 0, 'one undo step'); redo();
  }
  // undo takes back strokes while there is a line, then the drawing's own steps again
  const n = state.tensors.length, off = () => ['#btnUndo', '#btnRedo'].map(b => $(b).disabled), u = addTensor({ x: 0, y: 300 }); commit(); undo(); ok(!off()[1], 'something to redo');
  $('#btnTensorHand').click();
  stroke([300, 0], [400, 0]); const one = drawPts.length;
  stroke([400, 0], [400, 100]); down([400, 100]); up([400, 100]); // a press that draws nothing
  eq(off(), [false, true], 'the buttons');
  const two = JSON.stringify(drawPts), again = () => key('z', { metaKey: true, shiftKey: true });
  again(); eq([JSON.stringify(drawPts), !!tensorById(u.id)], [two, false], 'nothing taken back: the drawing is not redone meanwhile');
  cmdKey('z'); eq([drawPts.length, drawMode, ends()], [one, 'tensor', [1, 1]], '⌘Z: the second stroke');
  eq(off(), [false, false], 'it can be put back'); again(); eq([JSON.stringify(drawPts), ...off()], [two, false, true], '⇧⌘Z: it is back');
  cmdKey('z'); cmdKey('z'); again(); $('#btnRedo').click(); eq(JSON.stringify(drawPts), two, 'both taken back, both put back'); cmdKey('z');
  down([400, 0]); move([420, 40]); cmdKey('z'); move([440, 60]); up([440, 60]); eq([drawPts.length, drawUndone.length], [one, 1], 'one still being drawn; the one before can no longer be put back');
  $('#btnUndo').click(); eq([drawPts.length, drawMode, state.tensors.length, ends()], [0, 'tensor', n, [0, 0]], 'the button: the first one, still drawing');
  cmdKey('z'); eq(state.tensors.length, n - 1, 'no line left: the drawing'); again(); eq([state.tensors.length, drawPts.length], [n, 0], 'and back');
  // round the start before it is a loop: goes on; a press on the ring closes it
  setDrawMode(null);
  $('#btnTensorHand').click();
  stroke([300, 0], [306, 0]); stroke([306, 0], [300, 4]); ok(drawMode, 'a squiggle at the start');
  stroke([300, 4], [400, 4]); stroke([400, 4], [400, 100]); down([300, 0]); up([300, 0]);
  eq([state.tensors.length, drawMode], [2, null], 'closed by a click on the start');
  // Enter: closed with a straight line, also while the pen is down; a single line is no shape
  $('#btnBoxHand').focus(); $('#btnBoxHand').click(); key('Enter'); ok(drawMode, 'nothing drawn yet');
  stroke([600, 0], [700, 0]); key('Enter'); eq([drawMode, state.boxes.length], ['box', 0], 'just a line: still drawing');
  down([700, 0]); line([700, 0], [700, 100]).slice(1).forEach(move); key('Enter');
  eq([drawMode, state.boxes.length, drag], [null, 1, null], 'closed'); up([700, 100]);
  const tri = state.boxes[0]; eq([...sel], [tri.id]);
  ok(tri.pts.some(p => Math.hypot(p[0] - 650, p[1] - 50) < 5), 'straight back to the start'); ok(!pointInPoly([625, 75], tri.pts), 'a triangle');
});

test('Hand-drawn tensor: draw its outline; it has legs, turns, resizes, saves and changes shape like any other', () => {
  const draw = pts => { const q = pts.map(p => toClient(p)); pointer('pointerdown', svgEl, q[0]); q.slice(1).forEach(p => pointer('pointermove', svgEl, p)); pointer('pointerup', svgEl, q[q.length - 1]); };
  const btn = () => $('#btnTensorHand'), on = () => [btn(), $('#btnBoxHand')].map(b => b.classList.contains('on'));
  const s = addTensor({ x: 300, y: 300 });
  for (const b of ['#btnBoxHand', '#btnTensorHand']) { select(s.id); $(b).click(); eq([sel.size, $$('#overlay .handle').length], [0, 0], 'nothing selected while drawing'); }
  key('Delete'); ok(tensorById(s.id), 'Delete leaves what was selected');
  eq([drawMode, ...on()], ['tensor', true, false], 'one drawing mode at a time'); ok(svgEl.classList.contains('drawmode'), 'the pen');
  btn().click(); ok(!drawMode, 'a second click ends it');
  settings.snap = true; settings.newFill = OLIVE; renderLeft(); btn().click();
  // an egg, 80 × 60, pointing right, off the grid
  const egg = a => [100 + 40 * Math.cos(a), 50 + 30 * Math.sin(a) * (1 - 0.3 * Math.cos(a))], n0 = state.tensors.length;
  draw(Array.from({ length: 61 }, (_, i) => egg(i / 60 * 2 * Math.PI)));
  eq([state.tensors.length - n0, state.boxes.length, drawMode, ...on()], [1, 0, null, false, false], 'one tensor, and done');
  const t = state.tensors[n0];
  eq([t.shape, t.fill, t.sw, [...sel]], ['hand', OLIVE, settings.edgeW, [t.id]]);
  near(t.w, 80, 2); near(t.h, 62, 3, 'as big as drawn');
  eq([t.x, t.y], [snapV(t.x), snapV(t.y)], 'its centre snapped'); near(Math.hypot(t.x - 100, t.y - 50), 0, 9, 'where it was drawn');
  const reach = v => Math.hypot(...edgePoint(t, norm(v)).map((q, i) => q - [t.x, t.y][i]));
  ok(reach([1, -1]) < reach([-1, -1]), 'narrower on the right');
  ok($('#right .dircenter path').getAttribute('d').length > 200, 'its own outline on the leg pad');
  $('#right [data-action="addLeg"][data-dir="e"]').click();
  const l = state.legs[state.legs.length - 1], g = legGeom(l);
  near(outlineDepth(t, g.p0), 0, 0.3, 'a leg from its edge'); near(g.p1[0] - g.p0[0], LEG_OUT, END_SNAP, 'of the usual length');
  resizeTensor(t, 160, 62); const b = tensorBox(t); near(b.x1 - b.x0, 160, 2, 'resized'); near(outlineDepth(t, legGeom(l).p0), 0, 0.3);
  const d0 = cmdsToD(tensorCmds(t)); loadDoc(saveDoc()); eq(cmdsToD(tensorCmds(tensorById(t.id))), d0, 'saved and opened');
  select(t.id); $('#right [data-action="setShape"][data-shape="circle"]').click();
  eq([tensorById(t.id).shape, tensorById(t.id).w, 'pts' in tensorById(t.id)], ['circle', 48, false], 'made a circle');
  btn().click(); draw([[300, 300], [300, 300]]); eq(state.tensors.length, n0 + 1, 'a click makes nothing');
});
