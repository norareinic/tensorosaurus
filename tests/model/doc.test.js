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
  eq(DOC_VERSION, 2);
  const style = { italic: true, font: 'cm' }, lab = { text: '', size: 28, color: BLACK, ...style };
  eq(['circle', 'rect', 'dot'].map(shape => docDefaults('tensors', { shape })), [[48, 48], [72, 48], [16, 16]].map(([w, h], i) => ({
    x: 0, y: 0, shape: 'circle', w, h, rot: 0, fh: false, fv: false, fill: i === 2 ? BLACK : SLATEBLUE, stroke: i === 2 ? 'none' : BLACK, sw: 4, label: lab })), 'tensors');
  eq(['square', 'triangle', 'corner', 'hand', 'hexagon'].map(shape => docDefaults('tensors', { shape })).map(o => [o.w, o.h]), [[48, 48], [48, 48], [72, 72], [48, 48], [48, 48]], 'tensor sizes');
  eq([docDefaults('legs', {}), docDefaults('legs', { b: 't2' })], [null, 't2'].map(b => Object.assign(b ? { end: null } : {}, { b: null, atA: null, atB: null,
    tan: null, hk: null, mid: null, color: BLACK, sw: 4, dash: false, label: { text: '', t: b ? 0.5 : 0.78, off: 24, size: 28, color: BLACK, ...style } })), 'open legs and links');
  eq(['tensors', 'legs'].map(k => docDefaults(k, { label: { text: 'A' } }).label).map(q => [q.italic, q.font]), [[false, 'sans'], [false, 'sans']], 'labels of files from before there were two fonts: as they were');
  eq([docDefaults('texts', {}), docDefaults('lines', {}), docDefaults('lines', { kind: 'cut' }), docDefaults('boxes', {})], [
    { x: 0, y: 0, text: '', size: 28, color: BLACK, italic: false, font: 'sans', align: 'center', rot: 0 },
    ...[4, 10].map(sw => ({ kind: 'line', p0: [0, 0], p1: [96, 0], bend: 0, color: BLACK, sw, dash: false, label: '', lt: 0.5, loff: null })),
    { shape: 'round', pts: [], r: 18, color: '#efedfd', stroke: BLACK, sw: 3 }], 'texts, lines, cuts, boxes');
});

/* A file saved by version 1 and the picture it had. If this fails, files people have saved now open looking different:
   do not just update the picture, bump DOC_VERSION and have upgradeDoc change older files so they look as before */
const SAVED_FILE = '{"version":1,"tensors":[{"id":"t1","label":{"text":"A","italic":true,"font":"cm"}},{"id":"t2","x":120,"shape":"square","rot":30,"fh":true},{"id":"t3","x":240,"shape":"rect"},{"id":"t4","x":360,"shape":"triangle","rot":30,"fh":true,"label":{"text":"T","italic":true,"font":"cm"}},{"id":"t5","x":480,"shape":"dot","w":27,"h":27},{"id":"t6","x":600,"shape":"corner","rot":30,"fh":true},{"id":"t7","x":730,"shape":"hand","w":60,"h":60,"pts":[[-30,-20],[20,-30],[30,30],[-20,20]]}],"legs":[{"a":"t1","end":[0,-66],"label":{"text":"i","italic":true,"font":"cm"}},{"a":"t6","end":[-90,0]},{"a":"t1","b":"t2"},{"a":"t2","b":"t3","bend":24,"label":{"text":"j","italic":true,"font":"cm"}},{"a":"t6","b":"t7"},{"a":"t1","b":"t1","aoA":[-24,0],"aoB":[0,24],"tan":[[-1,0],[0,1]]},{"a":"t3","b":"t5","aoA":[0,24],"aoB":[0,13.5],"tan":[[0,1],[0,1]]},{"a":"t4","b":"t5","aoA":[27.71,0],"aoB":[-13.5,0],"tan":[[0.3002,-0.9539],[-0.5567,-0.8307]],"hk":[55.91,64.2]}],"texts":[{"x":500,"y":180,"text":"hi","rot":30}],"boxes":[{"pts":[[550,150],[650,150],[650,210],[550,210]]},{"shape":"hand","pts":[[700,150],[760,160],[750,210],[705,200]]}],"lines":[{"p0":[0,150],"p1":[0,220]},{"kind":"arrow","p0":[60,150],"p1":[60,220],"bend":12},{"kind":"cut","p0":[120,150],"p1":[120,220],"label":"QR"},{"kind":"round","p0":[180,150],"p1":[180,220],"bend":12},{"kind":"square","p0":[240,150],"p1":[240,220],"bend":12},{"kind":"curly","p0":[300,150],"p1":[300,220],"bend":12}]}';
const SAVED_PICTURE = [
  'box M550 168C550 156 556 150 568 150L632 150C644 150 650 156 650 168L650 192C650 204 644 210 632 210L568 210C556 210 550 204 550 192Z',
  'box M700 150C710.04 142.7 750.93 149.12 760 160C767.6 169.12 759.63 203 750 210C741.3 216.33 712.97 209.57 705 200C696.31 189.57 691.71 156.03 700 150Z',
  'leg M0 -24L0 -66',
  'leg M552 0L510 0',
  'leg M24 0L92.29 0',
  'leg M138.96 15.17C166.32 37.06 190.21 39.83 210.63 23.5',
  'leg M627.71 0L699.41 0',
  'leg M-24 0C-105.14 0 0 105.14 0 24',
  'leg M240 24C240 120.09 480 109.59 480 13.5',
  'leg M387.71 0C404.5 -53.33 430.76 -53.33 466.5 0',
  'tensor M24 0C24 13.25 13.25 24 0 24C-13.25 24 -24 13.25 -24 0C-24 -13.25 -13.25 -24 0 -24C13.25 -24 24 -13.25 24 0Z',
  'tensor M148.94 -2.13C151.5 -6.57 150.57 -10.06 146.13 -12.62L117.87 -28.94C113.43 -31.5 109.94 -30.57 107.38 -26.13L91.06 2.13C88.5 6.57 89.43 10.06 93.87 12.62L122.13 28.94C126.57 31.5 130.06 30.57 132.62 26.13Z',
  'tensor M204 -13.44C204 -20.48 207.52 -24 214.56 -24L265.44 -24C272.48 -24 276 -20.48 276 -13.44L276 13.44C276 20.48 272.48 24 265.44 24L214.56 24C207.52 24 204 20.48 204 13.44Z',
  'tensor M392.18 -7.75C392.58 -8.44 392.39 -8.81 391.59 -8.86L340.41 -11.93C339.61 -11.98 339.44 -11.67 339.88 -11L368.12 31.78C368.56 32.45 368.98 32.44 369.38 31.75Z',
  'tensor M493.5 0C493.5 7.46 487.46 13.5 480 13.5C472.54 13.5 466.5 7.46 466.5 0C466.5 -7.46 472.54 -13.5 480 -13.5C487.46 -13.5 493.5 -7.46 493.5 0Z',
  'tensor M644.18 -28.53C644.58 -29.22 644.4 -29.47 643.63 -29.26L547.59 -3.53C546.82 -3.32 546.78 -3.02 547.47 -2.62L607.75 32.18C608.44 32.58 608.98 32.44 609.38 31.75Z',
  'tensor M700 -20C707.37 -29.22 740.88 -37.6 750 -30C760.88 -20.93 767.25 20.93 760 30C753.92 37.6 721.06 29.22 710 20C701.06 12.55 694.04 -12.55 700 -20Z',
  'line M0 150L0 220',
  'line M60 150C46.12 170.24 44.28 190.48 54.48 210.72',
  'linepart M60 220L43.59 209.43L56.06 200.88Z',
  'line M120 150L120 220',
  'linepart M120 153.79L120 157.88M120 165.46L120 169.54M120 177.13L120 181.21M120 188.79L120 192.88M120 200.46L120 204.54M120 212.13L120 216.21',
  'linepart M123.29 122.14L120 130L117.2 140',
  'linepart M124.6 122.4C122.72 122.4 121.2 120.88 121.2 119C121.2 117.12 122.72 115.6 124.6 115.6C126.48 115.6 128 117.12 128 119C128 120.88 126.48 122.4 124.6 122.4Z',
  'linepart M116.71 122.14L120 130L122.8 140',
  'linepart M115.4 122.4C113.52 122.4 112 120.88 112 119C112 117.12 113.52 115.6 115.4 115.6C117.28 115.6 118.8 117.12 118.8 119C118.8 120.88 117.28 122.4 115.4 122.4Z',
  'linelabel 141.5 185',
  'line M180 150C164 173.33 164 196.67 180 220',
  'line M240 150L228 150L228 220L240 220',
  'line M300 150C296.69 150 294 155.37 294 162L294 173C294 179.63 291.31 185 288 185C291.31 185 294 190.37 294 197L294 208C294 214.63 296.69 220 300 220',
  'tlabel 0 0',
  'tlabel 360 0',
  'llabel 24 -56.76',
  'llabel 180.17 9.83',
  'text 500 180'];
test('a saved file keeps its picture: every shape, leg, line and box is drawn as when it was saved', () => {
  const picture = () => buildScene(null, true).map(it => `${it.role || it.kind} ${it.kind === 'text' ? `${r2(it.x)} ${r2(it.y)}` : cmdsToD(it.cmds)}`);
  loadDoc(SAVED_FILE);
  const pic = picture();
  const form = s => s.replace(/-?[\d.]+/g, '#'), nums = s => (s.match(/-?[\d.]+/g) || []).map(Number);
  eq(pic.map(form), SAVED_PICTURE.map(form), 'the same objects and kinds of outline');
  pic.forEach((p, i) => nums(p).forEach((v, j) => near(v, nums(SAVED_PICTURE[i])[j], 0.1, p.split(' ')[0] + ' ' + i)));
  eq(Object.keys(SHAPES).filter(k => !state.tensors.some(t => t.shape === k)), [], 'every shape is in it');
  loadDoc(saveDoc());
  eq(picture()[pic.indexOf('tlabel 360 0')], 'tlabel 360 0', 'the triangle’s label (centred on its box before version 2) stays there when saved again');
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
const oldLeg = () => ({ id: 'l2', a: 't1', b: null, aoA: [0, 0], aoB: [0, 0], end: [0, -48], bend: 0, color: '#222', sw: 4, dash: false, label: { text: 'i', t: 0.78, off: 16, size: 22, color: '#222' } });
const oldText = (props = {}) => ({ id: 'x4', x: 0, y: 80, text: 'hi', size: 22, color: '#222', ...props });

test('older files: shapes there are no more, custom shapes', () => {
  loadDoc(JSON.stringify({ v: 4, tensors: [oldTensor({ shape: 'hexagon', w: 40, h: 36, sw: 1.6 })], legs: [], texts: [], customShapes: [], nextId: 2 }));
  eq(getShapeDef('hexagon'), SHAPES.circle, 'unknown shapes fall back to the circle');
  ok(tensorCmds(state.tensors[0]).length > 0, 'still draws');
  eq(state.tensors[0].sw, 1.6, 'old line width kept');
  // an anchor point, of no size: an ordinary circle, its legs on the edge
  for (const v of [{ v: 9 }, { version: 1 }, { version: 2 }]) for (const size of [{ w: 0, h: 0 }, {}]) {
    loadDoc({ ...v, tensors: [{ id: 't1' }, { id: 't2', x: 144, shape: 'point', ...size }], legs: [{ a: 't1', b: 't2' }] });
    eq([state.tensors[1].w, state.tensors[1].h, legGeom(state.legs[0]).p1.map(r2)], [48, 48, [120, 0]], JSON.stringify([v, size]));
  }
});

test('older files: sizes and colours stay as they were, also near-blacks and automatic text', () => {
  const t = oldTensor({ fill: '#111111', stroke: '#222222' }, { size: 13, color: '#222' }), l = oldLeg();
  loadDoc({ v: 4, tensors: [t], legs: [l], texts: [oldText({ size: 14 })], boxes: [], nextId: 5 });
  const u = state.tensors[0], g = state.legs[0], x = state.texts[0];
  eq([u.label.size, g.label.size, g.label.off, x.size], [13, 22, 16, 14], 'sizes');
  eq([u.fill, u.stroke, u.label.color, g.color, g.label.color, x.color], ['#111111', ...Array(5).fill('#222222')], 'near-blacks');
  eq([state.version, 'v' in state, JSON.parse(saveDoc()).version], [DOC_VERSION, false, DOC_VERSION], 'today’s version from now on');
  const auto = (v, fill) => { loadDoc({ ...v, tensors: [oldTensor({ fill })], legs: [] }); return buildScene(null, true).find(q => q.role === 'tlabel').color; };
  eq(['mediumslateblue', '#111111', GOLD, 'none'].map(f => auto({ v: 7 }, f)), [WHITE, WHITE, BLACK, BLACK], 'automatic text: white on a dark fill');
  eq([{ version: 1 }, {}].map(v => auto(v, BLACK)), [BLACK, BLACK], 'a new file without a colour: black');
});

test('older files: contract boxes keep their pale look; a colour in a new file is used as it is', () => {
  const colors = v => { loadDoc({ ...v, tensors: [], legs: [], boxes: [{ color: TOMATO }, { color: 'tomato' }, {}, { color: 'none' }] }); return state.boxes.map(b => b.color); };
  eq(colors({ v: 8 }), [paleOf(TOMATO), paleOf(TOMATO), paleOf(SLATEBLUE), 'none'], 'v 8');
  for (const v of [{ version: 1 }, {}]) eq(colors(v), [TOMATO, TOMATO, paleOf(SLATEBLUE), 'none'], 'today');
});

test('older files: a triangle’s label stays in the middle of its box', () => {
  const at = v => { loadDoc({ ...v, tensors: [oldTensor({ shape: 'triangle' })], legs: [] }); const q = buildScene(null, true).find(o => o.role === 'tlabel'); return [q.x, q.y]; };
  for (const v of [{ v: 9 }, { version: 1 }]) eq(at(v), [0, 0], JSON.stringify(v));
  for (const v of [{ version: 2 }, {}]) eq(at(v), [-8, 0], 'a file of today: in the triangle’s own middle');
});
