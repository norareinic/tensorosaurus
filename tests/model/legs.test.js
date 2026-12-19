'use strict';
/* ---------- Legs: where they run, loops, their style and label ---------- */

test('every new open leg is 1½ grid steps (36 pt) long, from the tensor edge', () => {
  eq(LEG_OUT, GRID * 1.5);
  for (const shape of ['circle', 'square', 'rect', 'triangle', 'dot']) {
    const t = addTensor({ shape, x: 0, y: 0 });
    for (const d of ['n', 'e', 'sw']) near(legLen(addOpenLeg(t.id, d)), 36, 0.5, `${shape} ${d}`);
  }
  reset(); addPreset(netOptions('peps', { at: [0, 0], lx: 2, ly: 2 }));
  for (const l of openLegs()) near(legLen(l), 36, 0.5, 'PEPS legs');
  reset(); addPreset(netOptions('ttn', { at: [0, 0], depth: 2 }));
  for (const l of openLegs()) near(legLen(l), 36, 0.5, 'TTN legs');
  reset(); addPreset(netOptions('mps', { at: [0, 0], n: 3 }));
  for (const l of openLegs()) near(legLen(l), 36, 0.5, 'MPS legs');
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
  // default sizes: a shape centred on a snap point has its edges, and its new legs' free ends, on snap points too
  for (const k of ['circle', 'square', 'rect', 'triangle']) {
    const s = getShapeDef(k);
    ok(s.w / 2 % SNAP === 0 && s.h / 2 % SNAP === 0, `${k}: ${s.w} × ${s.h}`);
    const q = addTensor({ shape: k, x: 480, y: 480 }), e = legGeom(addOpenLeg(q.id, 's')).p1;
    near(e[1], snapV(e[1]), 0.01, `${k}: a new leg ends on a snap point`);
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

test('a leg’s style on an open leg keeps its direction and length; a loop takes the look only', () => {
  const st = legStyle(styledLink());
  const k = addTensor({ x: 900, y: 1000 }), o = addOpenLeg(k.id, 'e'), end0 = o.end.slice();
  applyLegStyle(o, st);
  near(angleOf(o.end), angleOf(end0), 0.01, 'open leg: same direction'); near(Math.hypot(...o.end), Math.hypot(...end0), 0.01, 'and length');
  eq(o.color, TOMATO, 'and the look');
  const m = addTensor({ x: 1200, y: 1000 }), loop = contractTogether(addOpenLeg(m.id, 'n').id, addOpenLeg(m.id, 'e').id), L0 = legPoints(loop);
  applyLegStyle(loop, st);
  ok(isLoop(loop) && loop.color === TOMATO, 'a loop takes the look'); samePoints(legPoints(loop), L0, [0, 0], 'but keeps its shape');
});
