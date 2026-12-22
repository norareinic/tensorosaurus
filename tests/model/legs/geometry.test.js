'use strict';
/* ---------- Legs: where they run, and their label ---------- */

test('legs start on the tensor edge, not in the middle', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ shape: 'square', x: 144, y: 0 });
  const l = addLink(a.id, b.id), o = addOpenLeg(a.id, 'n');
  refreshAll();
  let g = legGeom(l);
  near(g.p0[0], 24, 0.3); near(g.p0[1], 0, 0.01, 'leaves the circle at its edge');
  near(g.p1[0], 144 - 24, 0.3, 'arrives at the square edge');
  const go = legGeom(o);
  near(go.p0[1], -24, 0.3, 'open leg leaves from the top edge'); near(go.p1[1], -(24 + LEG_OUT), 0.01, 'free end unchanged');
  // default sizes: a shape centred on a snap point has its edges on snap points too (a triangle on the finer END_SNAP), its new legs' free ends on END_SNAP
  for (const k of ['circle', 'square', 'rect', 'triangle', 'corner']) {
    const s = getShapeDef(k);
    const step = k === 'triangle' ? END_SNAP : SNAP;
    ok(s.w / 2 % step === 0 && s.h / 2 % step === 0, `${k}: ${s.w} × ${s.h}`);
    const q = addTensor({ shape: k, x: 480, y: 480 }), e = legGeom(addOpenLeg(q.id, 's')).p1;
    near(e[1], snapEnd(e)[1], 0.01, `${k}: a new leg's end`);
  }
  const d = $(`#scene path[data-id="${l.id}"]`).getAttribute('d');
  near(+d.match(/^M([-\d.]+)/)[1], 24, 0.3, 'drawn from the edge');
  b.x = 0; b.y = 144;
  g = legGeom(l);
  eq([g.p0, g.p1].map(p => p.map(r2)), [[24, 0], [-24, 144]], 'each end stays at its spot when a tensor moves');
  const c = addTensor({ shape: 'rect', x: 300, y: 0, rot: 30 }), lc = bendLink(addLink(a.id, c.id), 30);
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
