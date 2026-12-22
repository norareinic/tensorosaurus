'use strict';
/* ---------- Model: making objects and the editing operations ---------- */

/* ---------- new objects ---------- */
test('default font size is 28 px for tensor labels, leg labels and free text', () => {
  const t = addTensor({ x: 0, y: 0 });
  eq(t.label.size, 28, 'tensor');
  eq(addOpenLeg(t.id, 'n').label.size, 28, 'leg');
  eq(addText({}).size, 28, 'text');
  select(t.id);
  eq($('#right input[data-prop="tsize"]').value, '28', 'shown in the panel');
});

test('new edges, legs and text are true black', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), l = addLink(a.id, b.id), o = addOpenLeg(a.id, 'n');
  const x = addText({ x: 0, y: 100 }), d = addTensor({ shape: 'dot', x: 200, y: 0 });
  for (const [what, c] of [['edge', a.stroke], ['link', l.color], ['open leg', o.color], ['leg label', l.label.color], ['text', x.color], ['dot', d.fill]]) {
    eq(c, BLACK, `${what} is black`);
  }
});

/* ---------- Contract ---------- */
test('Contract moves the open legs onto the kept tensor', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 0 });
  addLink(a.id, b.id);
  const la = addOpenLeg(a.id, 'n'), lb = addOpenLeg(b.id, 's'), lb2 = addOpenLeg(b.id, 'n');
  const keep = JSON.stringify([lb, lb2]);
  select(a.id, b.id); clickRight('merge');
  eq(state.tensors.map(t => t.id), [b.id]);
  eq(links().length, 0, 'inner link removed');
  eq(legById(la.id).a, b.id, 'leg moved over');
  eq(JSON.stringify([legById(lb.id), legById(lb2.id)]), keep, 'the kept tensor’s own legs stay');
  const g = legGeom(legById(la.id)), g2 = legGeom(legById(lb2.id));
  near(g.p0[0], g.p1[0], 1e-6, 'still points straight up');
  near(outlineDepth(b, g.p0), 0, 0.3, 'starts on the new tensor’s edge');
  near(Math.abs(g.p0[0] - g2.p0[0]), LANE_GAP, 1e-6, 'beside the leg already going up, not on top of it');
  near(g.p0[1] - g.p1[1], LEG_OUT, END_SNAP, 'usual length');
});

test('Contract keeps the shape and place of the tensor selected last', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ shape: 'square', x: 96, y: 48, fill: TOMATO, rot: 15 });
  const c = addTensor({ x: 300, y: 0 });
  addLink(a.id, b.id); const out = addLink(a.id, c.id), o = addOpenLeg(a.id, 'w');
  select(a.id, b.id);
  clickRight('merge');
  eq(state.tensors.map(t => t.id).sort(), [b.id, c.id].sort(), 'a was contracted into b');
  eq([b.x, b.y, b.shape, b.w, b.rot, b.fill], [96, 48, 'square', SHAPES.square.w, 15, TOMATO], 'b kept as it was');
  eq([legById(out.id).a, legById(out.id).b], [b.id, c.id], 'outer link moved over');
  eq(legById(o.id).a, b.id, 'open leg moved onto b');
  const go = legGeom(legById(o.id));
  near(outlineDepth(b, go.p0), 0, 0.3, 'from b’s edge'); ok(go.p1[0] < go.p0[0] - 20, 'still pointing west');
  eq([...sel], [b.id], 'result selected');
  const d = addTensor({ x: 0, y: 200 }), e = addTensor({ shape: 'rect', x: 150, y: 200 });
  select(e.id, d.id);
  clickRight('merge');
  ok(tensorById(d.id) && !tensorById(e.id), 'other order keeps the other one');
});

test('Contract: two open legs lying on each other between the tensors go, like the link they look like; others stay', () => {
  // [distance, turned by (radians), how far the second leg is off the line of the first, open legs left]
  for (const [dist, rot, off, left] of [[120, 0, 0, 0], [2 * (24 + LEG_OUT), 0, 0, 0], [120, 0.5, 0, 0], [156, 0, 0, 2], [120, 0, 12, 2]]) {
    reset();
    const a = addTensor({ x: 0, y: 0, shape: 'square' }), b = addTensor({ x: 0, y: dist, shape: 'square' }), p = addOpenLeg(a.id, 's'), q = addOpenLeg(b.id, 'n');
    legFrom(q, [off, 0]); addOpenLeg(a.id, 'w'); addOpenLeg(b.id, 'e');
    if (rot) { const r = v => [v[0] * Math.cos(rot) - v[1] * Math.sin(rot), v[0] * Math.sin(rot) + v[1] * Math.cos(rot)]; [b.x, b.y] = r([b.x, b.y]); a.shape = b.shape = 'circle'; for (const l of [p, q]) { l.end = r(l.end); legFrom(l, [0, 0]); } }
    select(a.id, b.id); clickRight('merge');
    eq([state.tensors.length, state.legs.filter(l => l.id === p.id || l.id === q.id).length, state.legs.length], [1, left, left + 2], `${dist} apart, turned ${rot}, ${off} off`);
  }
});

test('Contract puts the moved legs on the side where their tensor was', () => {
  const l = addTensor({ x: -96, y: 0 }), k = addTensor({ x: 0, y: 0 }), r = addTensor({ x: 96, y: 0 });
  addLink(l.id, k.id); addLink(k.id, r.id);
  const ul = addOpenLeg(l.id, 'n'), uk = addOpenLeg(k.id, 'n'), ur = addOpenLeg(r.id, 'n'), dl = addOpenLeg(l.id, 's');
  // the kept tensor's own leg going right, and a tensor there linked to the left one: its link would come to lie on that leg
  const re = addOpenLeg(k.id, 'e'), far = addTensor({ x: 192, y: 0 }), lf = addLink(l.id, far.id);
  const own = JSON.stringify([uk, re]);
  select(l.id, r.id, k.id); clickRight('merge');
  eq(state.tensors.map(t => t.id), [k.id, far.id]);
  eq(JSON.stringify([uk.id, re.id].map(legById)), own, 'the kept tensor’s own legs stay');
  const gf = legGeom(legById(lf.id)), end = legGeom(re).p1;
  ok(legPoly(lf).filter(p => p[0] < end[0] && outlineDepth(k, p) < -LANE_GAP).every(p => segDist(p, legGeom(re).p0, end) >= CLASH_GAP), 'the moved link goes round the own leg');
  ok(gf.k, 'bent');
  const x0 = id => legGeom(legById(id)).p0[0];
  near(x0(ul.id), -LANE_GAP, 1e-6, 'leg from the left tensor leaves on the left');
  near(x0(ur.id), LANE_GAP, 1e-6, 'leg from the right tensor leaves on the right');
  near(x0(dl.id), -LANE_GAP, 1e-6, 'on the left even with nothing else going down');
  for (const id of [ul.id, ur.id, dl.id]) { const g = legGeom(legById(id)); near(g.p0[0], g.p1[0], 1e-6, 'still straight up / down'); near(outlineDepth(k, g.p0), 0, 0.3, 'from the edge'); }
});

test('Contract: a leg that pointed towards the kept tensor comes out on the side its tensor was, level with it', () => {
  // the screenshot: a tall rectangle left of a circle, the circle linked down to a second circle; both orders of
  // making the two circles (which way a lane counts as positive depends on their ids)
  for (const lowerFirst of [false, true]) {
  reset(); settings.snap = true;
  const Lr = addTensor({ x: -132, y: 108, shape: 'rect', w: 48, h: 264 });
  const D0 = lowerFirst ? addTensor({ x: 0, y: 96 }) : null, C = addTensor({ x: 0, y: 0 });
  const D = D0 || addTensor({ x: 0, y: 96 }), Rr = addTensor({ x: 132, y: 108, shape: 'rect', w: 48, h: 264 });
  for (const [p, q] of [[Lr, C], [C, Rr], [C, D], [Lr, D], [D, Rr]]) addLink(p.id, q.id);
  const ldId = linksBetween(Lr.id, D.id)[0].id;
  const o = legFrom(addOpenLeg(Lr.id, 'e'), [0, 108]); // the rectangle's lower leg, pointing right
  levelLegs(state.legs.map(l => l.id)); commit();
  select(Lr.id, C.id); clickRight('merge');
  eq(state.tensors.map(t => t.id).sort(), [C.id, D.id, Rr.id].sort(), 'the rectangle went into the circle');
  const g = legGeom(legById(o.id));
  near(g.p0[0], -24, 0.3); near(g.p0[1], 0, 0.3, "out of the circle's left, where the rectangle was");
  near(g.p1[1], 0, 1e-6, 'pointing left, horizontal');
  near(g.p0[0] - g.p1[0], LEG_OUT, 0.3, 'the usual length');
  const cd = linksBetween(C.id, D.id);
  eq(cd.length, 2, 'two links down to the lower circle');
  for (const l of cd) { const h = legGeom(l); near(h.p0[0], h.p1[0], 1e-6, 'side by side, straight down'); }
  const ld = cd.find(l => l.id === ldId), cd0 = cd.find(l => l.id !== ldId);
  ok(legGeom(ld).p0[0] < legGeom(cd0).p0[0] - 6, 'the rectangle\'s link on the left, the side the rectangle was on');
  near(legGeom(cd0).p0[0], 0, 1e-6, 'the circle\'s own link stays put');
  }
});

test('Contract keeps loops: they move over to the kept tensor', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
  addLink(a.id, b.id);
  const mk = (t, d1, d2) => { const o1 = addOpenLeg(t.id, d1), o2 = addOpenLeg(t.id, d2); return contractTogether(o1.id, o2.id); };
  const la = mk(a, 'n', 'w'), lb = mk(b, 'n', 'e');
  select(a.id, b.id); clickRight('merge');
  eq(state.tensors.map(t => t.id), [b.id]);
  eq(links().map(l => l.id).sort(), [la.id, lb.id].sort(), 'the link between them goes, both loops stay');
  ok(links().every(l => l.a === b.id && l.b === b.id), 'on the kept tensor');
  links().forEach((l, i) => loopClear(l, 'loop ' + (i + 1)));
});

/* ---------- copies, deleting, networks, hand-drawn tensors ---------- */
test('duplicate copies tensors with their legs; delete removes the tensor’s open legs and loops, links to others stay', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 0 });
  const ab = addLink(a.id, b.id, { color: TOMATO }); addOpenLeg(a.id, 'n');
  select(a.id, b.id); clickRight('duplicate');
  eq(state.tensors.length, 4); eq(state.legs.length, 4);
  // one of them: its link comes along as an open leg, as long, in the same style, and the original stays a link
  const legs0 = state.legs.length;
  select(b.id); clickRight('duplicate');
  const c = selTensors()[0], cl = state.legs[legs0];
  eq([state.legs.length, state.tensors.length, cl.a, cl.b, cl.color], [legs0 + 1, 5, c.id, null, TOMATO], 'a copied tensor brings its link, without the other tensor');
  const e = legGeom(ab), f = legGeom(cl);
  [[e.p1, f.p0], [e.p0, f.p1]].forEach(([p, q]) => { near(q[0] - p[0], c.x - b.x, 1e-6); near(q[1] - p[1], c.y - b.y, 1e-6, 'where it was, moved with the copy'); });
  eq([ab.a, ab.b], [a.id, b.id], 'the link itself stays'); undo(); eq(state.tensors.length, 4);
  const g = legGeom(legById(ab.id)), edge = g.p0.slice();
  select(a.id); clickRight('delete');
  eq(state.tensors.length, 3);
  eq(state.legs.length, 3, 'only a’s open leg is gone');
  const o = legById(ab.id);
  ok(o && o.a === b.id && !o.b, 'the link to b stays, as an open leg of b');
  const g2 = legGeom(o);
  near(g2.p1[0], edge[0], 1e-6); near(g2.p1[1], edge[1], 1e-6, 'ending where it met a');
  eq(o.color, TOMATO, 'same style');
  undo(); ok(legById(ab.id).b, 'undo: the link is back');
  // a curved link keeps its shape, whichever of its tensors goes
  const shapes = { hand: l => { legMiddleTo(l, [40, 420]); setLegHandle(l, 'a', [20, 440], 2); }, joined: l => { l.tan = [[0, -1], [-1, 0]]; }, bent: l => bendLink(l, 20) };
  for (const [name, shape] of Object.entries(shapes)) for (const which of ['a', 'b']) {
    const p = addTensor({ x: 0, y: 500 }), q = addTensor({ x: 100, y: 450 }), l = addLink(p.id, q.id); shape(l);
    const pts = (q1 = l) => [0, 0.2, 0.5, 0.8, 1].map(u => geomAt(legGeom(q1), which === 'a' && !q1.b ? 1 - u : u).p), P = pts(), saved = JSON.stringify(l);
    const n = state.legs.length, stays = l[which === 'a' ? 'b' : 'a']; pasteFragment(fragmentOf([stays]), 300, 0); // copied without that tensor
    pts(state.legs[n]).forEach((v, i) => { near(v[0] - 300, P[i][0], 0.01, `${name}, copied without ${which}: the same curve`); near(v[1], P[i][1], 0.01, `${name}, copied without ${which}: the same curve`); });
    eq(JSON.stringify(l), saved, 'the original untouched');
    deleteIds([l[which]]);
    ok(!l.b && l.a === (which === 'a' ? q : p).id, 'an open leg of the other tensor');
    pts().forEach((v, i) => { near(v[0], P[i][0], 0.01, `${name}, ${which} deleted: the same curve`); near(v[1], P[i][1], 0.01, `${name}, ${which} deleted: the same curve`); });
    deleteIds([l.a]);
  }
});

test('delete: loops and open legs go with their tensor; links between deleted tensors, and selected links, go too', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), c = addTensor({ x: 192, y: 0 }), d = addTensor({ x: 0, y: 144 });
  const ab = addLink(a.id, b.id), bc = addLink(b.id, c.id), ad = addLink(a.id, d.id);
  const o = addOpenLeg(b.id, 'n'), u = addOpenLeg(b.id, 's'), w = addOpenLeg(b.id, 'e');
  const loop = contractTogether(u.id, w.id);
  ok(isLoop(loop), 'a loop on b');
  // b and the link a–d go; a, c, d stay
  deleteIds([b.id, ad.id]);
  ok(!legById(o.id) && !legById(loop.id), 'b’s open leg and loop are gone');
  ok(!legById(ad.id), 'a selected link goes');
  eq([legById(ab.id).a, legById(ab.id).b], [a.id, null], 'a keeps its leg');
  eq([legById(bc.id).a, legById(bc.id).b], [c.id, null], 'and so does c');
  // both ends deleted: the link goes
  const e = addTensor({ x: 0, y: 300 }), f = addTensor({ x: 96, y: 300 }), ef = addLink(e.id, f.id);
  deleteIds([e.id, f.id]);
  ok(!legById(ef.id), 'a link between two deleted tensors goes');
  // with the keyboard too
  select(c.id); key('Backspace');
  ok(!tensorById(c.id) && !legById(bc.id), 'c and its (now open) leg go');
});

test('Select network also selects the contract boxes that belong to the network', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), c = addTensor({ x: 192, y: 0 });
  addLink(a.id, b.id); addLink(b.id, c.id);
  const lone = addTensor({ x: 192, y: 192 });
  const mine = fitBox([a.id, b.id]);
  const mixed = fitBox([c.id, lone.id]);
  const empty = addBox({ shape: 'round', r: 18, pts: [[500, 500], [600, 500], [600, 560], [500, 560]] });
  ok(mine && mixed && empty, 'three boxes');
  select(a.id);
  clickRight('selectNetwork');
  ok(sel.has(mine.id), 'a box around part of the network is selected with it');
  ok(!sel.has(mixed.id), 'a box that also holds a tensor from elsewhere is not');
  ok(!sel.has(empty.id), 'an empty box is not');
  ok(!$('#right [data-action="selectNetwork"]'), 'nothing left to select');
  sel.delete(mine.id); refreshAll();
  ok($('#right [data-action="selectNetwork"]'), 'offered again while its box is not selected');
  select();
  select(c.id); clickRight('selectNetwork');
  ok(sel.has(mine.id), 'from the other tensor: the box too');
});

test('a hand-drawn tensor’s centre is the middle of its outline, or where that lies outside it the deepest point inside', () => {
  const t = addHandTensor([[0, 0], [60, 0], [60, 40], [0, 40]]);
  eq([t.x, t.y, t.w, t.h, t.pts[0]], [30, 20, 60, 40, [-30, -20]]);
  const L = addHandTensor(smoothLoop([[0, 0], [40, 0], [40, 80], [120, 80], [120, 120], [0, 120]]));
  near(L.w, 120, 4); near(L.h, 120, 4);
  ok(outlineDepth(L, [L.x, L.y]) > 15, 'well inside an L'); ok(L.x < 45 && L.y > 75, `in its elbow: ${L.x}, ${L.y}`);
  near(tensorBox(L).x0, 0, 4, 'the outline itself where it was drawn'); near(tensorBox(L).y1, 120, 4);
});
