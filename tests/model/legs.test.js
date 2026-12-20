'use strict';
/* ---------- Legs: where they run, loops, their style and label ---------- */

const endSnaps = p => snapEnd(p).every((v, i) => Math.abs(v - p[i]) < 1e-6);
test('a new open leg is 42 pt long from the tensor edge, and ends where a dragged end snaps', () => {
  eq([LEG_OUT, END_SNAP], [42, 6]);
  for (const shape of LIB_SHAPES) {
    const t = addTensor({ shape, x: 480, y: 480 });
    for (const d in DIRS) {
      const l = addOpenLeg(t.id, d), u = norm(l.end);
      near(legLen(l), 42, END_SNAP * Math.SQRT1_2 + 0.01, `${shape} ${d}`);
      near(u[0], DIRS[d][0], 1e-6, 'direction'); near(u[1], DIRS[d][1], 1e-6, 'direction');
      ok(endSnaps(freeEnd(l)), `${shape} ${d}: end snaps`);
      const [m] = addLegsDir([t.id], d); // the pad puts it in a free lane, with Level
      if (d.length === 1 && shape !== 'triangle' && !(shape === 'corner' && 'ne'.includes(d))) near(Math.abs(freeEnd(m)[+!DIRS[d][0]] - 480), Math.abs(l.end[+!DIRS[d][0]]), 1e-6, `${shape} ${d}: the next one beside it as long`);
    }
  }
  for (const shape of ['circle', 'square', 'rect']) for (const d of ['n', 'e', 's', 'w']) near(legLen(addOpenLeg(addTensor({ shape, x: 0, y: 0 }).id, d)), 42, 0.01, `${shape} ${d}: exactly`);
  near(Math.hypot(...addOpenLeg(addTensor({ x: 0, y: 0 }).id, [0.8, 0.6]).end), 24 + 42, 0.3, 'any other direction: exactly, where it ends');
});

test('networks: tensors a multiple of the snap step apart, legs that a new one matches, also by dragging', () => {
  settings.snap = true;
  for (const [net, o] of [['mps', { n: 4 }], ['mpo', { n: 5 }], ['peps', { lx: 3, ly: 2 }], ['ttn', { depth: 3 }]]) {
    state = newState(); addPreset(netOptions(net, { at: [0, 0], ...o }));
    ok(state.tensors.every(t => t.x === snapV(t.x) && t.y === snapV(t.y)), `${net}: tensors`); ok(openLegs().every(l => endSnaps(freeEnd(l))), `${net}: free ends`);
    if (net === 'ttn') ok(openLegs().every(l => freeEnd(l).every(v => Math.abs(v / GRID - Math.round(v / GRID)) < 1e-9)), 'TTN: free ends on the dot grid');
  }
  // MPS and PEPS legs are those of the leg pad, also after dragging one away and back; a TTN leg is made by dragging
  state = newState(); addPreset(netOptions('mps', { at: [0, 0], n: 2 }));
  const m = openLegs()[0], o = addOpenLeg(addTensor({ x: 240, y: 0 }).id, 's');
  eq(o.end.map(r2), m.end.map(r2), 'MPS');
  select(o.id); dragLegHandle(o, 'end', [240, 120]); eq(o.end.map(r2), [0, 120], 'longer');
  dragLegHandle(o, 'end', [241, 64]); eq(o.end.map(r2), m.end.map(r2), 'back to the usual length');
  state = newState(); addPreset(netOptions('peps', { at: [0, 0], lx: 2, ly: 2 }));
  const p = openLegs()[0]; near(Math.hypot(p.end[0] - addOpenLeg(p.a, 'se').end[0], p.end[1] - addOpenLeg(p.a, 'se').end[1]), 0, 1e-6, 'PEPS');
  state = newState(); addPreset(netOptions('ttn', { at: [0, 0], depth: 1 }));
  const [a] = openLegs(), b = addTensor({ x: 240, y: state.tensors[0].y }), l = addOpenLeg(b.id, 's');
  select(l.id); dragLegHandle(l, 'end', [b.x + a.end[0] + 2, b.y + a.end[1] - 2]);
  near(l.end[0], a.end[0], 1e-6); near(l.end[1], a.end[1], 1e-6, 'TTN');
});

test('legs start on the tensor edge, not in the middle', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ shape: 'square', x: 144, y: 0 });
  const l = addLink(a.id, b.id), o = addOpenLeg(a.id, 'n');
  refreshAll();
  let g = legGeom(l);
  near(g.p0[0], 24, 0.3); near(g.p0[1], 0, 0.01, 'leaves the circle at its edge');
  near(g.p1[0], 144 - 24, 0.3, 'arrives at the square edge');
  const go = legGeom(o);
  near(go.p0[1], -24, 0.3, 'open leg leaves from the top edge'); near(go.p1[1], -(24 + LEG_OUT), 0.01, 'free end unchanged');
  // default sizes: a shape centred on a snap point has its edges on snap points too, its new legs' free ends on the finer END_SNAP
  for (const k of ['circle', 'square', 'rect', 'triangle', 'corner']) {
    const s = getShapeDef(k);
    ok(s.w / 2 % SNAP === 0 && s.h / 2 % SNAP === 0, `${k}: ${s.w} × ${s.h}`);
    const q = addTensor({ shape: k, x: 480, y: 480 }), e = legGeom(addOpenLeg(q.id, 's')).p1;
    near(e[1], snapEnd(e)[1], 0.01, `${k}: a new leg's end`);
  }
  const d = $(`#scene path[data-id="${l.id}"]`).getAttribute('d');
  near(+d.match(/^M([-\d.]+)/)[1], 24, 0.3, 'drawn from the edge');
  b.x = 0; b.y = 144;
  g = legGeom(l);
  near(g.p0[0], 0, 0.01); near(g.p0[1], 24, 0.3, 'follows when the other tensor moves');
  const c = addTensor({ shape: 'rect', x: 300, y: 0, rot: 30 }), lc = addLink(a.id, c.id, { bend: 30 });
  const gc = legGeom(lc);
  near(outlineDepth(a, gc.p0), 0, 0.3, 'bent link leaves the circle at its edge');
  near(outlineDepth(c, gc.p1), 0, 0.3, 'and reaches the turned rectangle at its edge');
});

test('leg labels slide along the leg', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 200, y: 0 });
  const l = addLink(a.id, b.id);
  near(projectOnLeg(l, [100, 30]), 0.5, 0.01);
  near(projectOnLeg(l, [500, 0]), 1, 0.01, 'clamped on a link');
});

test('link labels are 28 pt and sit 24 pt from the link', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
  const l = addLink(a.id, b.id, { label: { text: '\\chi' } });
  eq(l.label.size, 28, 'font');
  eq(l.label.off, 24, 'offset');
  const p = legLabelPos(l);
  near(Math.abs(p[1]), 24, 1e-6, 'label 24 pt from the link');
  select(l.id);
  eq($('#right input[data-prop="lsize"]').value, '28', 'shown in the panel');
  eq(LEG_LABEL_MAX_OFF, 64, 'how far it may be dragged');
  legById(l.id).label.off = 60;
  near(Math.abs(legLabelPos(legById(l.id))[1]), 60, 1e-6, 'a label 60 pt off is drawn there');
  setField($('#right input[data-prop="lsize"]'), '');
  eq(legById(l.id).label.size, 28, 'an empty size falls back to 28');
});

test('leg functions for figure scripts: ends and middle through given points, labels measured as the exports do', () => {
  const drawnHook = drawnBoxHook;
  const R = addTensor({ x: 300, shape: 'rect', w: 72, h: 240 }), C = addTensor({ x: 144 });
  const side = addOpenLeg(R.id, 'w', { label: { text: 'm', size: 20 } }), lk = addLink(C.id, R.id), bent = addLink(C.id, R.id);
  eq([side.label.t, side.label.off, side.label.size], [0.78, LEG_LABEL_OFF, 20], 'addOpenLeg: a label given is put on the default one');
  const end0 = freeEnd(side), r1 = p => p.map(v => +v.toFixed(1));
  legEndAt(side, 'a', [262, -90]);
  eq([r1(legGeom(side).p0), r1(freeEnd(side))], [[264, -90], r1(end0)], 'legEndAt: on the edge at the nearest point, the free end staying');
  freeEndAt(side, [228, -90]);
  eq(r1(legGeom(side).p1), [228, -90], 'freeEndAt');
  legEndAt(lk, 'b', [264, 60]);
  eq(r1(legGeom(lk).p1), [264, 60], 'legEndAt on a link\'s b end');
  const ends = [legGeom(bent).p0, legGeom(bent).p1].map(r1);
  legMiddleTo(bent, [210, 60]);
  eq([geomAt(legGeom(bent), 0.5).p, legGeom(bent).p0, legGeom(bent).p1].map(r1), [[210, 60], ...ends], 'legMiddleTo: the middle there, the ends where they were');
  refreshAll();
  const drawn = legLabelBox(side);
  let b0;
  try { drawnBoxHook = null; b0 = legLabelBox(side); } finally { drawnBoxHook = drawnHook; }
  ok(Math.abs(b0.x0 - drawn.x0) < 2 && Math.abs(b0.y1 - drawn.y1) < 3, `a label measured as the exports do, near the drawn box: ${JSON.stringify([b0, drawn])}`);
});

/* ---------- leg style (Copy / Paste style) ---------- */
/* a link from a circle to a square, pinned off the centre line on both, curved by hand, restyled */
const pair = (x, y, opts = {}) => [addTensor({ x, y }), addTensor({ shape: 'square', x: x + 192, y, ...opts })];
const styledLink = () => {
  const [a, b] = pair(0, 1000), s = addLink(a.id, b.id);
  const pin = edgePoint(a, [Math.cos(-Math.PI / 6), Math.sin(-Math.PI / 6)]); s.aoA = [pin[0] - a.x, pin[1] - a.y]; s.aoB = [-24, -8]; // as dragging puts them
  setLegHandle(s, 'a', [60, 940]); setLegHandle(s, 'b', [122, 1040]);
  Object.assign(s, { color: TOMATO, sw: 6, dash: true }); Object.assign(s.label, { text: 'i', size: 20, color: OLIVE, italic: false, font: 'sans', t: 0.3, off: -30 });
  return s;
};
const legPoints = l => [0, 0.25, 0.5, 0.75, 1].map(u => geomAt(legGeom(l), u).p);
const samePoints = (P, Q, d, msg) => P.forEach((p, i) => { near(p[0], Q[i][0] + d[0], 0.01, msg); near(p[1], Q[i][1] + d[1], 0.01, msg); });

test('a leg’s style pasted on another link: the same look, curve and ends, whichever way it runs, turned and longer too', () => {
  const s = styledLink(), st = legStyle(s), P0 = legPoints(s);
  applyLegStyle(s, st); samePoints(legPoints(s), P0, [0, 0], 'pasted onto itself: nothing changes');
  const [c, d] = pair(0, 1300), t1 = addLink(c.id, d.id), [e, f] = pair(0, 1600), t2 = addLink(f.id, e.id);
  applyLegStyle(t1, st); applyLegStyle(t2, st);
  samePoints(legPoints(t1), P0, [0, 300], 'same shape, same ends');
  samePoints(legPoints(t2).reverse(), P0, [0, 600], 'the other way round: the same too');
  eq([t1.color, t1.sw, t1.dash, t1.label.size, t1.label.color, t1.label.italic, t1.label.font, t1.label.t, t1.label.off, t1.label.text], [TOMATO, 6, true, 20, OLIVE, false, 'sans', 0.3, -30, ''], 'the look, not the label text');
  // turned and longer: the same relative to the leg (ends against their centre lines, the curve against its length)
  const [g, h] = pair(600, 1000, { rot: 90, y: 1384 }), t3 = addLink(g.id, h.id);
  h.x = 600; applyLegStyle(t3, st);
  const rel = q => JSON.stringify({ ...q, u: null }, (k, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);
  eq(rel(legStyle(t3)), rel(st), 'turned 90° and twice as long: the same style');
  ok(Math.abs(legGeom(t3).p1[1] - (h.y - 24)) < 0.01, 'the end on the square\'s side facing the circle');
});

test('an open leg’s style on another open leg: the same leg, length, direction and curve too', () => {
  const a = addTensor({ x: 0, y: 0 }), q = addTensor({ shape: 'square', x: 400, y: 0 }), big = addTensor({ x: 800, y: 0, w: 96, h: 96 }), dot = addTensor({ shape: 'point', x: 1200, y: 0 });
  const kinds = { // straight, beside the centre, pinned on the edge, curved with both handles
    plain: l => { l.end = [30, 80]; }, lane: l => { l.aoA = [12, 0]; l.end = [0, 90]; }, edge: l => { legEndAt(l, 'a', [24, -8]); freeEndAt(l, [90, -60]); },
    curved: l => { l.end = [100, 20]; setLegHandle(l, 'a', [40, -60]); setLegHandle(l, 'b', [120, 70]); }
  };
  for (const [kind, make] of Object.entries(kinds)) {
    const s = addOpenLeg(a.id, 'n', { color: TOMATO }); make(s);
    const same = addOpenLeg(a.id, 'w'), st = legStyle(s), P = legPoints(s), out = l => { const g = legGeom(l); return [g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]]; };
    applyLegStyle(same, st); samePoints(legPoints(same), P, [0, 0], `${kind}: on the same tensor, the same leg`);
    const shape = l => [l.aoA, l.end, l.tan, l.hk, l.mid].map(v => v && v.flat().map(r2));
    eq([shape(same), same.color], [shape(s), TOMATO], `${kind}: stored the same`);
    if (same.mid) ok(same.mid !== s.mid && same.mid[0] !== s.mid[0], 'its own copy');
    applyLegStyle(s, st); samePoints(legPoints(s), P, [0, 0], `${kind}: onto itself nothing changes`);
    for (const t of [q, big, dot]) { // other shapes and sizes: as long from the edge, the same way
      const l = addOpenLeg(t.id, 'w'); applyLegStyle(l, st);
      near(out(l)[0], out(s)[0], 1e-6, kind); near(out(l)[1], out(s)[1], 1e-6, `${kind}: as long, the same way`);
      if (t !== dot) near(outlineDepth(t, legGeom(l).p0), 0, 0.01, `${kind}: from the edge`);
    }
  }
});

test('a link’s style on an open leg keeps its direction and length; a loop takes the look only', () => {
  const st = legStyle(styledLink());
  const k = addTensor({ x: 900, y: 1000 }), o = addOpenLeg(k.id, 'e'), end0 = o.end.slice();
  applyLegStyle(o, st);
  near(angleOf(o.end), angleOf(end0), 0.01, 'open leg: same direction'); near(Math.hypot(...o.end), Math.hypot(...end0), 0.01, 'and length');
  eq(o.color, TOMATO, 'and the look');
  const m = addTensor({ x: 1200, y: 1000 }), loop = contractTogether(addOpenLeg(m.id, 'n').id, addOpenLeg(m.id, 'e').id), L0 = legPoints(loop);
  applyLegStyle(loop, st);
  ok(isLoop(loop) && loop.color === TOMATO, 'a loop takes the look'); samePoints(legPoints(loop), L0, [0, 0], 'but keeps its shape');
});
