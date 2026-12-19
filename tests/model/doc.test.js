'use strict';
/* ---------- Document format: loading, defaults and older files ---------- */

test('a short hand-written file loads: defaults filled in, missing ids given, nextId past them all', () => {
  loadDoc({ tensors: [{ id: 't1' }, { id: 't7', x: 96, shape: 'dot' }], legs: [{ a: 't1', b: 't7' }, { a: 't1' }], texts: [{ text: 'hi' }], lines: [{ kind: 'cut', p0: [0, 50], p1: [50, 50] }] });
  const [t, d] = state.tensors, [link, open] = state.legs;
  eq([t.x, t.shape, t.w, t.fill, t.stroke, t.sw, t.label.text], [0, 'circle', 48, SLATEBLUE, BLACK, 4, ''], 'a circle tensor');
  eq([d.w, d.fill, d.stroke], [16, BLACK, 'none'], 'a dot');
  eq([link.end, link.color, link.sw, link.label.t, open.label.t], [null, BLACK, 4, 0.5, 0.78], 'a link and an open leg');
  near(freeEnd(open)[1], -(24 + LEG_OUT), 0.01, 'the open leg points up, as long as a new one');
  eq([state.texts[0].size, state.lines[0].sw, state.lines[0].label], [TEXT_SIZE, CUT_SW, ''], 'text and cut');
  eq([...state.legs, ...state.texts, ...state.lines].map(o => o.id), ['l8', 'l9', 'x10', 'w11'], 'ids after the highest');
  eq(state.nextId, 12);
  ok(buildScene(null, true).length >= 6, 'it draws');
});

test('the defaults saved files leave out are frozen: changing one needs a DOC_VERSION bump and an upgradeDoc step', () => {
  eq(DOC_VERSION, 9);
  const style = { italic: true, font: 'cm' }, lab = { text: '', size: 28, color: BLACK, ...style };
  eq(['circle', 'rect', 'dot'].map(shape => docDefaults('tensors', { shape })), [[48, 48], [72, 48], [16, 16]].map(([w, h], i) => ({
    x: 0, y: 0, shape: 'circle', w, h, rot: 0, fh: false, fv: false, fill: i === 2 ? BLACK : SLATEBLUE, stroke: i === 2 ? 'none' : BLACK, sw: 4, label: lab })), 'tensors');
  eq(['square', 'triangle', 'point', 'hexagon'].map(shape => docDefaults('tensors', { shape })).map(o => [o.w, o.h]), [[48, 48], [48, 48], [0, 0], [48, 48]], 'tensor sizes');
  eq([docDefaults('legs', {}), docDefaults('legs', { b: 't2' })], [null, 't2'].map(b => Object.assign(b ? { end: null } : {}, { b: null, aoA: [0, 0], aoB: [0, 0],
    bend: 0, tan: null, hk: null, mid: null, color: BLACK, sw: 4, dash: false, label: { text: '', t: b ? 0.5 : 0.78, off: 24, size: 28, color: BLACK, ...style } })), 'open legs and links');
  eq(['tensors', 'legs'].map(k => docDefaults(k, { label: { text: 'A' } }).label).map(q => [q.italic, q.font]), [[false, 'sans'], [false, 'sans']], 'labels of files from before there were two fonts: as they were');
  eq([docDefaults('texts', {}), docDefaults('lines', {}), docDefaults('lines', { kind: 'cut' }), docDefaults('boxes', {})], [
    { x: 0, y: 0, text: '', size: 28, color: BLACK, italic: false, font: 'sans', align: 'center', rot: 0 },
    ...[4, 10].map(sw => ({ kind: 'line', p0: [0, 0], p1: [96, 0], bend: 0, color: BLACK, sw, dash: false, label: '', lt: 0.5, loff: null })),
    { shape: 'round', pts: [], r: 18, color: '#efedfd', stroke: BLACK, sw: 3 }], 'texts, lines, cuts, boxes');
});

test('colours in files: names and #rgb become #rrggbb, \'none\' stays, anything else gets the default', () => {
  loadDoc({ tensors: [{ id: 't1', fill: 'Tomato', stroke: '#ABC', label: { color: 'red" onmouseover="alert(1)' } }], legs: [{ a: 't1', color: 'nonsense', label: { color: 'white' } }],
    texts: [{ color: null }], lines: [{ color: 'olive' }], boxes: [{ color: 'none', stroke: 12 }] });
  const [u] = state.tensors, [g] = state.legs;
  eq([u.fill, u.stroke, u.label.color, g.color, g.label.color, state.texts[0].color, state.lines[0].color, state.boxes[0].color, state.boxes[0].stroke],
    [TOMATO, '#aabbcc', BLACK, BLACK, WHITE, BLACK, OLIVE, 'none', BLACK], 'colours');
  refreshAll();
  ok(sceneEl.innerHTML.includes('data-id="t1"') && !/onmouseover|alert/.test(sceneEl.innerHTML), 'drawn, with nothing of the bad colour');
});

test('ids in files are the kind\'s letter and a number, others are refused', () => {
  for (const id of ['t1" onclick="x', 'x1', 7]) {
    let err = '';
    try { loadDoc({ tensors: [{ id }], legs: [] }); } catch (e) { err = e.message; }
    ok(/is not an id of tensors/.test(err), `id ${JSON.stringify(id)} refused`);
  }
});

/* ---------- older files ---------- */
/* objects as older versions saved them */
const oldTensor = (props = {}, label = {}) => ({ id: 't1', x: 0, y: 0, shape: 'circle', w: 48, h: 48, rot: 0, fill: 'tomato', stroke: '#222', sw: 4, ...props, label: { text: 'A', size: 22, color: null, ...label } });
const oldLeg = (props = {}, label = {}) => ({ id: 'l2', a: 't1', b: null, aoA: [0, 0], aoB: [0, 0], end: [0, -48], bend: 0, color: '#222', sw: 4, dash: false, ...props, label: { text: 'i', t: 0.78, off: 16, size: 22, color: '#222', ...label } });
const oldText = (props = {}) => ({ id: 'x4', x: 0, y: 80, text: 'hi', size: 22, color: '#222', ...props });

test('older files: shapes there are no more, custom shapes', () => {
  loadDoc(JSON.stringify({ tensors: [oldTensor({ shape: 'hexagon', w: 40, h: 36, sw: 1.6 })], legs: [], texts: [], customShapes: [], nextId: 2 }));
  eq(getShapeDef('hexagon'), SHAPES.circle, 'unknown shapes fall back to the circle');
  ok(tensorCmds(state.tensors[0]).length > 0, 'still draws');
  eq(state.tensors[0].sw, 1.6, 'old line width kept');
});

test('older files get today’s label sizes; newer ones are left alone', () => {
  const t = oldTensor({}, { size: 13 }), l = oldLeg({}, { off: 10, size: 12 }), x = oldText({ size: 14 });
  loadDoc({ tensors: [t], legs: [l], texts: [x], nextId: 5 });
  eq([state.tensors[0].label.size, state.legs[0].label.size, state.legs[0].label.off, state.texts[0].size], [22, 28, 24, 22]);
  eq(state.v, DOC_VERSION, 'marked as upgraded');
  loadDoc({ v: 2, tensors: [t], legs: [l], texts: [x], nextId: 5 });
  eq(state.tensors[0].label.size, 13, 'a deliberate 13 in a new drawing stays');
  ok(newState().v >= 2, 'new drawings carry the version');
});

test('older files: leg labels left at the old 22 pt default become 28 pt', () => {
  const t = oldTensor(), l1 = oldLeg({}, { text: '' }), l2 = oldLeg({ id: 'l3', end: [0, 48] }, { off: -16, size: 30 });
  loadDoc({ v: 3, tensors: [t], legs: [l1, l2], texts: [oldText()], nextId: 5 });
  eq([state.legs[0].label.size, state.legs[0].label.off], [28, 24], 'old default leg label upgraded');
  eq([state.legs[1].label.size, state.legs[1].label.off], [30, -24], 'own size kept; flipped side kept');
  eq([state.tensors[0].label.size, state.texts[0].size], [22, 22], 'tensor labels and text stay 22');
  loadDoc({ v: DOC_VERSION, tensors: [t], legs: [l1], texts: [], nextId: 5 });
  eq(state.legs[0].label.size, 22, 'a 22 chosen in a current drawing stays');
});

test('older files: colours: near-blacks become black, gold our yellow, automatic text black', () => {
  loadDoc({ v: 4, tensors: [oldTensor({ fill: '#111111', stroke: '#222222' }, { color: '#222' })], legs: [oldLeg({ color: '#222222' }, { color: '#222222' })], texts: [oldText({ color: '#222222' })], boxes: [], nextId: 5 });
  const t = state.tensors[0], g = state.legs[0];
  eq([t.fill, t.stroke, t.label.color, g.color, g.label.color, state.texts[0].color], [BLACK, BLACK, BLACK, BLACK, BLACK, BLACK], 'older drawings: their near-blacks become black');
  eq(state.v, DOC_VERSION);
  loadDoc({ v: 2, tensors: [oldTensor({ fill: 'gold' }, { color: 'gold' })], legs: [], texts: [oldText({ color: 'Gold' })], nextId: 5 });
  eq([state.tensors[0].fill, state.tensors[0].label.color, state.texts[0].color], [GOLD, GOLD, GOLD], 'gold');
  loadDoc({ v: DOC_VERSION, tensors: [oldTensor({ fill: BLACK })], legs: [], texts: [], nextId: 5 });
  eq(buildScene(null, true).find(q => q.role === 'tlabel').color, BLACK, 'automatic text: black now, also on black');
});

test('older files: contract boxes keep their pale look; a colour in a new file is used as it is', () => {
  const colors = v => { loadDoc({ v, tensors: [], legs: [], boxes: [{ color: TOMATO }, { color: 'tomato' }, {}, { color: 'none' }] }); return state.boxes.map(b => b.color); };
  eq(colors(8), [paleOf(TOMATO), paleOf(TOMATO), paleOf(SLATEBLUE), 'none'], 'version 8');
  eq(colors(DOC_VERSION), [TOMATO, TOMATO, paleOf(SLATEBLUE), 'none'], 'today');
});

test('older files: legs from before curves, hand-set handles and middles of their own get tan, hk and mid: null', () => {
  for (const [v, props, field] of [[5, {}, 'tan'], [6, { tan: null }, 'hk'], [8, { tan: null, hk: null }, 'mid']]) {
    loadDoc({ v, tensors: [oldTensor()], legs: [oldLeg(props)], texts: [], nextId: 5 });
    eq([state.legs[0][field], state.v], [null, DOC_VERSION], `${field}, from version ${v}`);
  }
});
