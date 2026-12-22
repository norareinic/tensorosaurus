'use strict';
/* ---------- Leg ends: on their tensor's edge, and an open leg's free end ---------- */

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
      if (d.length === 1 && shape !== 'triangle' && !(shape === 'corner' && 'ne'.includes(d))) near(freeEnd(m)[+!DIRS[d][0]], freeEnd(l)[+!DIRS[d][0]], 1e-6, `${shape} ${d}: the next one beside it as long`);
    }
  }
  for (const shape of ['circle', 'square', 'rect']) for (const d of ['n', 'e', 's', 'w']) near(legLen(addOpenLeg(addTensor({ shape, x: 0, y: 0 }).id, d)), 42, 0.01, `${shape} ${d}: exactly`);
  near(Math.hypot(...addOpenLeg(addTensor({ x: 0, y: 0 }).id, [0.8, 0.6]).end), 42, 0.3, 'any other direction: exactly, where it ends');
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
  select(o.id); dragLegHandle(o, 'end', [240, 120]); eq(freeEnd(o).map(r2), [240, 120], 'longer');
  dragLegHandle(o, 'end', [241, 64]); eq(o.end.map(r2), m.end.map(r2), 'back to the usual length');
  state = newState(); addPreset(netOptions('peps', { at: [0, 0], lx: 2, ly: 2 }));
  const p = openLegs()[0]; near(Math.hypot(p.end[0] - addOpenLeg(p.a, 'se').end[0], p.end[1] - addOpenLeg(p.a, 'se').end[1]), 0, 1e-6, 'PEPS');
  state = newState(); addPreset(netOptions('ttn', { at: [0, 0], depth: 1 }));
  const [a] = openLegs(), b = addTensor({ x: 240, y: state.tensors[0].y }), l = addOpenLeg(b.id, 's');
  select(l.id); { const w = freeEnd(a).map((v, i) => v - [state.tensors[0].x, 0][i] + [b.x, 0][i]); dragLegHandle(l, 'end', [w[0] + 2, w[1] - 2]); near(freeEnd(l)[0], w[0], 1e-6); near(freeEnd(l)[1], w[1], 1e-6, 'TTN'); }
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
