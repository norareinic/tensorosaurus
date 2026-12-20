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

/* ---------- Connect ---------- */
test('Connect (2+ tensors) connects the tensors in the order they were selected', () => {
  const ts = [0, 1, 2].map(i => addTensor({ x: i * 100, y: 0 }));
  select(ts[2].id, ts[0].id, ts[1].id);
  const b = $('#right .actgroup[data-group="leg"] [data-action="connect"]');
  ok(b, 'a leg option'); eq(b.textContent, 'Connect', 'called Connect');
  clickRight('connect');
  eq(links().map(l => [l.a, l.b]), [[ts[2].id, ts[0].id], [ts[0].id, ts[1].id]], 'from tensor to tensor, in picking order');
});

test('Connect joins a selected open leg to a selected tensor', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 0 });
  const la = addOpenLeg(a.id, 'e');
  select(la.id, b.id); clickRight('contractVia');
  eq(openLegs().length, 0); eq(links().length, 1);
  eq([links()[0].a, links()[0].b], [a.id, b.id]);
});

test('contract two open legs together', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 0 });
  const la = addOpenLeg(a.id, 'e'), lb = addOpenLeg(b.id, 'w');
  la.aoA = [0, 8]; // a lane below the middle
  const pa = legGeom(la).p0, pb = legGeom(lb).p0;
  select(la.id, lb.id);
  eq($('#right [data-action="contractTogether"]').textContent, 'Connect', 'called Connect');
  clickRight('contractTogether');
  eq(openLegs().length, 0); eq(links().length, 1);
  const g = legGeom(links()[0]);
  near(g.p0[0], pa[0], 1e-6); near(g.p0[1], pa[1], 1e-6, 'starts where the first leg left its tensor');
  near(g.p1[0], pb[0], 1e-6); near(g.p1[1], pb[1], 1e-6, 'ends where the second one did');
  a.x = -20; b.x = 120;
  near(legGeom(links()[0]).p0[1], pa[1], 1e-6, 'and stays there when tensors move');
  eq(links()[0].tan, [[1, 0], [-1, 0]], 'the legs were not on one line: each end keeps its direction');
  const c = addTensor({ x: 0, y: 200 }), d = addTensor({ x: 100, y: 200 });
  eq(contractTogether(addOpenLeg(c.id, 'e').id, addOpenLeg(d.id, 'w').id).tan, null, 'on one line: a straight link');
});

test('Connect keeps the directions of the two legs: the link leaves each tensor the way its leg did', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 240, y: 0 });
  const la = addOpenLeg(a.id, 'n'), lb = addOpenLeg(b.id, 'n');
  const pa = legGeom(la).p0, pb = legGeom(lb).p0;
  select(la.id, lb.id); clickRight('contractTogether');
  const l = links()[0];
  near(l.tan[0][1], -1, 1e-9); near(l.tan[1][1], -1, 1e-9, 'both directions kept (up)');
  let g = legGeom(l);
  near(g.p0[0], pa[0], 1e-6); near(g.p0[1], pa[1], 1e-6, 'from where the first leg left');
  near(g.p1[0], pb[0], 1e-6); near(g.p1[1], pb[1], 1e-6, 'to where the second one did');
  near(geomAt(g, 0).d[0], 0, 1e-9); near(geomAt(g, 0).d[1], -1, 1e-9, 'leaves A upwards');
  near(geomAt(g, 1).d[1], 1, 1e-9, 'comes down into B');
  ok(geomAt(g, 0.5).p[1] < -60, 'an arch above the tensors');
  const cmds = legCmds(g);
  eq(cmds.map(c => c[0]).join(''), 'MC', 'drawn as one cubic (SVG and PDF)');
  ok($(`#scene path[data-id="${l.id}"]`).getAttribute('d').includes('C'), 'in the scene too');
  // the directions turn and mirror with their tensor
  rotateTensors([a.id], 90);
  near(l.tan[0][0], 1, 1e-9, 'turned with A');
  flipTensors([b.id], 'v');
  near(l.tan[1][1], 1, 1e-9, 'mirrored with B');
  flipTensors([b.id], 'v'); rotateTensors([a.id], -90);
  // cutting the link gives back legs pointing up
  const [oa, ob] = cutLinks([l.id]);
  ok(geomAt(legGeom(oa), 0).d[1] < -0.9 && geomAt(legGeom(ob), 0).d[1] < -0.9, 'cut: two legs pointing up again');
  // also when they nearly face each other, or do so side by side
  for (const [d1, d2, y] of [[[0.985, -0.174], [-0.985, -0.174], 0], ['e', 'w', 12], ['e', [-0.995, 0.1], 0]]) {
    state = newState();
    const o = [addOpenLeg(addTensor({ x: 0, y: 0 }).id, d1), addOpenLeg(addTensor({ x: 240, y }).id, d2)], was = o.map(q => geomAt(legGeom(q), 0).d);
    const n = legGeom(contractTogether(o[0].id, o[1].id)), now = [geomAt(n, 0).d, geomAt(n, 1).d.map(v => -v)];
    was.forEach((d, i) => near(Math.hypot(d[0] - now[i][0], d[1] - now[i][1]), 0, 1e-6, `nearly facing (${d1} + ${d2}): direction ${i + 1} kept`));
  }
  // hand-set handles stay where they are, also on legs that nearly face each other and in a loop; the other leg's is the usual one
  for (const [d1, d2, m1, m2] of [['e', 'w', [60, -8], [170, -6]], ['ne', 'n', [10, -90], null], ['n', 'nw', null, [200, -70]], ['n', 'e', [-30, -80], null]]) {
    state = newState();
    const p = addTensor({ x: 0, y: 0 }), q = d2 === 'e' ? p : addTensor({ x: 240, y: 0 }), o = [addOpenLeg(p.id, d1), addOpenLeg(q.id, d2)];
    if (m1) setLegHandle(o[0], 'a', m1);
    if (m2) setLegHandle(o[1], 'a', m2);
    const before = o.map(legGeom), n = contractTogether(o[0].id, o[1].id), after = legGeom(n), what = `${d1} + ${d2}`;
    [m1, m2].forEach((m, i) => {
      const e = i ? after.p1 : after.p0;
      near(Math.hypot(e[0] - before[i].p0[0], e[1] - before[i].p0[1]), 0, 1e-6, `${what}: same place on the edge`);
      if (m) near(Math.hypot(after.k[i][0] - m[0], after.k[i][1] - m[1]), 0, 0.5, `${what}: handle kept`);
      else ok(n.hk[i] > 30, `${what}: the other one has a usual length`);
    });
  }
});

test('Connect: legs at a right angle make an L; Straighten makes it a straight link', () => {
  const c = addTensor({ x: 0, y: 0 }), d = addTensor({ x: 240, y: -240 });
  const lc = addOpenLeg(c.id, 'e'), ld = addOpenLeg(d.id, 's');
  const n = contractTogether(lc.id, ld.id);
  const g = legGeom(n);
  near(geomAt(g, 0).d[0], 1, 1e-9, 'L: leaves C to the right');
  near(geomAt(g, 1).d[1], -1, 1e-9, 'L: comes up into D');
  // Straighten turns it into a straight link; dragging the middle handle into an ordinary bent one
  select(n.id); refreshAll();
  ok($('#right [data-action="straighten"]'), 'Straighten offered for a curved link');
  clickRight('straighten');
  eq(n.tan, null, 'straightened');
});

test('contracting via a leg makes straight legs, side by side when there already is one', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 }), c = addTensor({ x: 288, y: 0 });
  addLink(a.id, b.id);
  select(a.id, b.id, c.id); clickRight('connect');
  ok(links().every(l => l.bend === 0), 'all straight');
  const [first, second] = linksBetween(a.id, b.id);
  near(Math.abs(geomAt(legGeom(second), 0.5).p[1] - geomAt(legGeom(first), 0.5).p[1]), LANE_GAP, 1e-6, 'beside the existing link, not on it');
  const o = addOpenLeg(a.id, 'e');
  select(o.id, b.id); clickRight('contractVia');
  ok(links().every(l => l.bend === 0), 'contract via this leg: straight too');
  eq(new Set(linksBetween(a.id, b.id).map(l => Math.round(geomAt(legGeom(l), 0.5).p[1]))).size, 3, 'three separate lanes');
});

/* ---------- loops ---------- */
// a loop leaves from its two ends and stays clear of its tensor in between
const loopClear = (l, msg) => {
  const A = tensorById(l.a), pts = legPoly(l, 64).slice(4, -4);
  ok(pts.every(p => outlineDepth(A, p) < -1), `${msg}: clear of the tensor`);
};

const tipPast = l => { const A = tensorById(l.a), p = geomAt(legGeom(l), 0.5).p, d = norm([p[0] - A.x, p[1] - A.y]); return Math.hypot(p[0] - A.x, p[1] - A.y) - outlineExit(A, [A.x, A.y], d); };

test('Connect joins two open legs of one tensor into a loop', () => {
  const a = addTensor({ x: 0, y: 0 }), ln = addOpenLeg(a.id, 'n'), le = addOpenLeg(a.id, 'e');
  const pN = legGeom(ln).p0, pe = legGeom(le).p0;
  select(ln.id, le.id);
  const b = $('#right [data-action="contractTogether"]');
  ok(b, 'Connect is offered for two legs on one tensor'); eq(b.textContent, 'Connect');
  clickRight('contractTogether');
  eq(openLegs().length, 0); eq(links().length, 1);
  const l = links()[0], g = legGeom(l);
  ok(isLoop(l), 'a loop: from the tensor to itself'); eq([...sel], [l.id], 'selected');
  near(g.p0[0], pN[0], 1e-6); near(g.p0[1], pN[1], 1e-6, 'starts where the first leg left');
  near(g.p1[0], pe[0], 1e-6); near(g.p1[1], pe[1], 1e-6, 'ends where the second one did');
  near(geomAt(g, 0).d[1], -1, 1e-6, 'leaves upwards'); near(geomAt(g, 1).d[0], -1, 1e-6, 'comes back in from the right');
  loopClear(l, 'top and right');
  near(tipPast(l), LOOP_OUT, 2, 'reaches past the edge');
  ok(buildScene(null, true).some(it => it.id === l.id && it.cmds.some(c => c[0] === 'C')), 'drawn as a curve');
  // Space does it too
  const c = addTensor({ x: 300, y: 0 }), o1 = addOpenLeg(c.id, 'w'), o2 = addOpenLeg(c.id, 'sw');
  select(o1.id, o2.id); key(' ');
  ok(isLoop(links().pop()), 'Space makes a loop');
});

test('a loop between legs pointing apart goes round the freer side', () => {
  const a = addTensor({ x: 0, y: 0, shape: 'square' }), r = addTensor({ x: 144, y: 0 });
  addLink(a.id, r.id); // something on the right
  const ln = addOpenLeg(a.id, 'n'), ls = addOpenLeg(a.id, 's');
  select(ln.id, ls.id); clickRight('contractTogether');
  const l = links().find(isLoop);
  loopClear(l, 'top and bottom');
  ok(geomAt(legGeom(l), 0.5).p[0] < -a.w / 2 - 12, 'round the left, away from the link');
  const b = addTensor({ x: 0, y: 300, shape: 'square' }), lft = addTensor({ x: -144, y: 300 });
  addLink(lft.id, b.id);
  const ln2 = addOpenLeg(b.id, 'n'), ls2 = addOpenLeg(b.id, 's');
  select(ln2.id, ls2.id); clickRight('contractTogether');
  ok(geomAt(legGeom(links().find(m => isLoop(m) && m.a === b.id)), 0.5).p[0] > b.w / 2 + 12, 'link on the left: round the right');
});

test('a loop between two legs side by side is a round ear, not a thin hairpin', () => {
  const a = addTensor({ x: 0, y: 0 }), nn = addLegsDir([a.id], 'n').concat(addLegsDir([a.id], 'n'));
  select(nn[0].id, nn[1].id); clickRight('contractTogether');
  const l = links()[0], pts = legPoly(l, 64), xs = pts.map(p => p[0]);
  loopClear(l, 'two legs up');
  ok(Math.max(...xs) - Math.min(...xs) > 2 * LANE_GAP, 'wider than the lane gap: ' + (Math.max(...xs) - Math.min(...xs)).toFixed(1));
  ok(tipPast(l) > LOOP_OUT / 2, 'and it sticks out');
});

test('loops turn with their tensor, resize from their middle, keep their shape and cut into two legs', () => {
  const a = addTensor({ x: 0, y: 0 }), ln = addOpenLeg(a.id, 'n'), le = addOpenLeg(a.id, 'e');
  select(ln.id, le.id); clickRight('contractTogether');
  const l = links()[0], tip0 = geomAt(legGeom(l), 0.5).p;
  rotateTensors([a.id], 90);
  const tip1 = geomAt(legGeom(l), 0.5).p;
  near(tip1[0], -tip0[1], 0.5); near(tip1[1], tip0[0], 0.5, 'turned with the tensor');
  rotateTensors([a.id], -90);
  // dragging the middle handle out makes it bigger, and it stays a loop
  const far = [tip0[0] * 2, tip0[1] * 2];
  settings.snap = false; select(l.id); dragLegHandle(l, 'mid', far);
  const tip2 = geomAt(legGeom(l), 0.5).p;
  near(tip2[0], far[0], 1); near(tip2[1], far[1], 1, 'the tip follows the handle');
  ok(isLoop(l) && l.tan, 'still a loop');
  const keep = JSON.stringify(l);
  select(l.id);
  ok(!$('#right [data-action="straighten"]'), 'no Straighten for a loop');
  clickRight('level');
  eq(JSON.stringify(legById(l.id)), keep, 'Level leaves it as it is');
  clickRight('cut');
  eq(links().length, 0); eq(openLegs().length, 2, 'cut: two open legs');
  ok(openLegs().every(o => o.a === a.id), 'both on the tensor');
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
    q.aoA = [off, 0]; addOpenLeg(a.id, 'w'); addOpenLeg(b.id, 'e');
    if (rot) { const r = v => [v[0] * Math.cos(rot) - v[1] * Math.sin(rot), v[0] * Math.sin(rot) + v[1] * Math.cos(rot)]; [b.x, b.y] = r([b.x, b.y]); a.shape = b.shape = 'circle'; p.end = r(p.end); q.end = r(q.end); }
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
  ok(gf.c, 'bent');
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
  const o = addOpenLeg(Lr.id, 'e'); o.aoA = [0, 108]; // the rectangle's lower leg, pointing right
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

/* ---------- tensors on legs, Cut ---------- */
test('add tensor / anchor on a link, and straighten', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 200, y: 0 });
  const l = addLink(a.id, b.id, { label: { text: 'χ', t: 0.5 } });
  select(l.id); clickRight('splitTensor');
  eq(state.tensors.length, 3); eq(links().length, 2);
  ok(links().every(x => !x.label.text), 'a tensor on a link: no labels on the two new links');
  reset();
  const c = addTensor({ x: 0, y: 0 }), d = addTensor({ x: 200, y: 0 });
  const m = addLink(c.id, d.id, { bend: 30 });
  select(m.id); clickRight('splitAnchor');
  ok(state.tensors.some(isAnchor), 'anchor added');
  const e = addTensor({ x: 0, y: 200 }), f = addTensor({ x: 200, y: 200 });
  const lab = addLink(e.id, f.id, { label: { text: 'χ', t: 0.75 } });
  select(lab.id); clickRight('splitAnchor');
  eq(links().filter(x => x.label.text === 'χ').map(x => x.a === e.id ? 'first' : 'second'), ['second'],
    'an anchor point only bends the link: the label stays, on the half it was on');
  const n = addLink(c.id, d.id, { bend: 30 }); select(n.id); clickRight('straighten');
  eq(legById(n.id).bend, 0);
});

test('Add tensor on leg: a new tensor on one selected open leg, the leg carrying on from it', () => {
  settings.snap = true;
  const a = addTensor({ x: 0, y: 0, fill: TOMATO }), o = addOpenLeg(a.id, 'e', { color: OLIVE, sw: 3, dash: true });
  o.label.text = 'i';
  select(o.id);
  const b = $('#right [data-group="leg"] [data-action="splitTensor"]');
  ok(b, 'offered in the leg group'); eq(b.textContent, 'Add tensor on leg');
  clickRight('splitTensor');
  eq(state.tensors.length, 2, 'one new tensor');
  const t = state.tensors.find(x => x.id !== a.id);
  eq([t.x, t.y], [96, 0], 'one link length along the leg (like MPS neighbours), on the grid');
  eq(t.fill, TOMATO, 'in the colour of its neighbour');
  ok(sel.has(t.id) && sel.size === 1, 'the new tensor is selected');
  ok(!legById(o.id), 'the old leg is gone');
  const link = state.legs.find(l => l.b), open = state.legs.find(l => !l.b);
  eq([link.a, link.b], [a.id, t.id], 'linked to the old tensor');
  eq(open.a, t.id, 'an open leg carries on from it');
  ok(open.end[0] > 0 && Math.abs(open.end[1]) < 1e-6, 'in the same direction');
  eq([open.color, open.sw, open.dash, open.label.text], [OLIVE, 3, true, 'i'], 'with the old style and label');
  eq([link.color, link.sw, link.dash], [OLIVE, 3, true]);
  // a turned leg, and the other cases
  const c = addTensor({ x: 0, y: 300 }), n = addOpenLeg(c.id, 'ne'); select(n.id); clickRight('splitTensor');
  const u = state.tensors[state.tensors.length - 1];
  ok(u.x > c.x && u.y < c.y && Math.abs((u.x - c.x) + (u.y - c.y)) < SNAP, 'along a diagonal leg too');
  const l = addLink(a.id, c.id); select(l.id);
  eq($('#right [data-action="splitTensor"]').textContent, 'Add tensor on link', 'a link keeps "Add tensor on link"');
  select(o.id === open.id ? a.id : open.id, a.id);
  ok(!$('#right [data-action="splitTensor"]'), 'not with tensors selected too');
});

test('Put tensor on link: one tensor not on it goes to its middle, the link in two in its style', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 192, y: 0 }), c = addTensor({ x: 96, y: 144 });
  const l = addLink(a.id, b.id, { label: { text: 'χ', t: 0.25 }, color: TOMATO, sw: 6 });
  const o = addOpenLeg(c.id, 'n');
  commit();
  select(c.id, l.id);
  const btnEl = $('#right [data-action="putOnLink"]');
  ok(btnEl, 'offered'); eq(btnEl.textContent, 'Put tensor on link');
  eq(btnEl.closest('.actgroup').dataset.group, 'leg', 'in the leg group');
  clickRight('putOnLink');
  eq([tensorById(c.id).x, tensorById(c.id).y], [96, 0], 'moved to the middle of the link');
  ok(!legById(l.id), 'old link gone');
  const ls = links();
  eq(ls.length, 2);
  const ac = ls.find(x => x.a === a.id && x.b === c.id), cb = ls.find(x => x.a === c.id && x.b === b.id);
  ok(ac && cb, 'a → c → b');
  eq([ac.color, ac.sw, cb.color, cb.sw], [TOMATO, 6, TOMATO, 6], 'style kept');
  ok(!ac.label.text && !cb.label.text, 'the two new links have no label');
  ok(legById(o.id), 'its own open leg stays');
  eq([...sel], [c.id], 'the tensor is selected');
  undo();
  eq([tensorById(c.id).x, tensorById(c.id).y], [96, 144], 'undo puts it back'); ok(legById(l.id), 'and the link');
  select(a.id, l.id);
  ok(!$('#right [data-action="putOnLink"]'), 'not for a tensor at one end of the link');
  select(c.id, b.id, l.id);
  ok(!$('#right [data-action="putOnLink"]'), 'not with two tensors');
  select(c.id, o.id);
  ok(!$('#right [data-action="putOnLink"]'), 'not for its own open leg');
  select(b.id, o.id); ok(!$('#right [data-action="putOnLink"]'), 'nor an open leg it does not lie on');
});

test('Put tensor on link: a tensor lying on an open leg goes on it where it is; the leg keeps its path', () => {
  const p = addTensor({ x: 0, y: 400 }), lo = addOpenLeg(p.id, 's', { len: 200 }), r = addTensor({ shape: 'rect', x: 20, y: 510 });
  lo.label.text = 'i'; commit();
  const g0 = legGeom(lo), steps = undoHistory.past.length;
  select(r.id, lo.id);
  eq($('#right [data-action="putOnLink"]').textContent, 'Put tensor on link', 'offered for a tensor lying on an open leg');
  clickRight('putOnLink');
  eq([r.x, r.y], [20, 510], 'the tensor stays where it is');
  ok(!legById(lo.id), 'the leg is cut');
  const pr = state.legs.find(x => x.a === p.id && x.b === r.id), ro = state.legs.find(x => x.a === r.id && !x.b);
  ok(pr && ro, 'a link to it, and an open leg on from it');
  const gp = legGeom(pr), go = legGeom(ro);
  near(gp.p0[0], g0.p0[0], 0.01); near(gp.p0[1], g0.p0[1], 0.01, 'the link leaves its tensor where the leg did');
  near(gp.p1[0], 0, 0.01); near(gp.p1[1], 510 - r.h / 2, 0.3, 'and meets the tensor where the leg went in (its top edge)');
  near(go.p0[0], 0, 0.01); near(go.p0[1], 510 + r.h / 2, 0.3, 'the open leg leaves where the leg came out');
  near(go.p1[0], g0.p1[0], 0.01); near(go.p1[1], g0.p1[1], 0.01, 'and ends where the leg did');
  eq([pr.label.text, ro.label.text], ['', 'i'], 'the open leg keeps the label, the new link has none');
  eq([...sel], [r.id], 'the tensor selected'); eq(undoHistory.past.length, steps + 1, 'one undo step');
});

test('Put tensors on links: several lying on one link make a chain, in place', () => {
  const u = addTensor({ x: 0, y: 700 }), v = addTensor({ x: 400, y: 700 }), lk = addLink(u.id, v.id);
  const s1 = addTensor({ x: 130, y: 700 }), s2 = addTensor({ x: 270, y: 706 });
  commit(); select(s1.id, s2.id, lk.id);
  eq($('#right [data-action="putOnLink"]').textContent, 'Put tensors on links', 'several: plural');
  clickRight('putOnLink');
  const chain = [[u, s1], [s1, s2], [s2, v]].map(([a1, b1]) => state.legs.find(x => (x.a === a1.id && x.b === b1.id) || (x.a === b1.id && x.b === a1.id)));
  ok(chain.every(Boolean) && state.legs.filter(x => [u.id, v.id, s1.id, s2.id].includes(x.a)).length === 3, 'u → s1 → s2 → v');
  eq([s1.x, s1.y, s2.x, s2.y], [130, 700, 270, 706], 'neither moved');
  for (const x of chain) { const gx = legGeom(x); near(gx.p0[1], 700, 0.01); near(gx.p1[1], 700, 0.01, 'all on the old line'); }
});

test('Put tensor on link: the pieces follow a curved link, also one whose middle was kept while its handles were dragged', () => {
  for (const [y, at] of [[1000, null], [1400, 0.3], [1800, 0.5], [2200, 0.7]]) { // where the tensor lies on it: before, on and after its middle
    const c1 = addTensor({ x: 0, y }), c2 = addTensor({ x: 300, y }), cv = addLink(c1.id, c2.id, { tan: [norm([1, -1]), norm([-1, -1])] });
    if (at) { setLegHandle(cv, 'a', [70, y - 120]); setLegHandle(cv, 'b', [200, y + 90]); }
    const gc = legGeom(cv), on = geomAt(gc, at || 0.5).p, mid = addTensor({ x: on[0], y: on[1], w: 30, h: 30 });
    const old = [...Array(401).keys()].map(i => geomAt(gc, i / 400).p), off = q => Math.min(...old.slice(1).map((o2, i) => segDist(q, old[i], o2)));
    commit(); select(mid.id, cv.id); clickRight('putOnLink');
    const pieces = state.legs.filter(x => x.a === mid.id || x.b === mid.id);
    eq(pieces.length, 2, 'two pieces');
    for (const x of pieces) for (const s of [0.1, 0.25, 0.5, 0.75, 0.9]) ok(off(geomAt(legGeom(x), s).p) < (at ? 0.1 : 0.5), `on the old curve, at ${at} (${r2(off(geomAt(legGeom(x), s).p))})`);
  }
});

test('labels: Connect (two legs), Contract and a tensor on a link drop them; Cut puts the label on both legs', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 192, y: 0 });
  const oa = addOpenLeg(a.id, 'e'), ob = addOpenLeg(b.id, 'w');
  oa.label.text = 'i'; ob.label.text = 'j'; commit();
  select(oa.id, ob.id); clickRight('contractTogether');
  eq(links().length, 1); eq(links()[0].label.text, '', 'Connect two labelled legs: no label');
  reset();
  const c = addTensor({ x: 0, y: 0, label: { text: 'A' } }), d = addTensor({ x: 144, y: 0, label: { text: 'B' } });
  addLink(c.id, d.id); commit();
  select(c.id, d.id); clickRight('merge');
  eq(state.tensors.length, 1); eq(state.tensors[0].label.text, '', 'Contract: the tensor has no text');
  reset();
  const e = addTensor({ x: 0, y: 0 }), f = addTensor({ x: 192, y: 0 }), g = addTensor({ x: 96, y: 144 });
  const l = addLink(e.id, f.id, { label: { text: '\\chi' } }); commit();
  select(l.id); clickRight('splitTensor');
  ok(links().every(x => !x.label.text), 'Add tensor on link: no labels');
  const l2 = links()[0]; l2.label.text = 'k'; commit();
  select(g.id, l2.id); clickRight('putOnLink');
  ok(links().every(x => !x.label.text), 'Put tensor on link: no labels');
  reset();
  const h = addTensor({ x: 0, y: 0 }), k = addTensor({ x: 192, y: 0 });
  const m = addLink(h.id, k.id, { label: { text: '\\chi', t: 0.8 } }); commit();
  select(m.id); clickRight('cut');
  eq(openLegs().map(o => o.label.text), ['\\chi', '\\chi'], 'Cut: the same label on both open legs');
});

test('Cut turns a link into two open legs, one on each tensor', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
  const l = addLink(a.id, b.id, { color: TOMATO, label: { text: '\\chi', t: 0.3 } });
  select(l.id);
  const btn = $('#right .actgroup[data-group="leg"] [data-action="cut"]');
  ok(btn, 'Cut is a leg option'); eq(btn.textContent, 'Cut');
  clickRight('cut');
  ok(!legById(l.id), 'link gone');
  const [oa, ob] = openLegs();
  eq([oa.a, ob.a], [a.id, b.id], 'one on each tensor');
  const ga = legGeom(oa), gb = legGeom(ob);
  near(ga.p0[0], 24, 0.3); near(ga.p1[0], 24 + LEG_OUT, 0.3, 'a points towards b');
  near(gb.p0[0], 120, 0.3); near(gb.p1[0], 120 - LEG_OUT, 0.3, 'b points towards a');
  ok(gb.p1[0] - ga.p1[0] > 8, 'a gap where it was cut');
  eq([oa.color, ob.color], [TOMATO, TOMATO], 'same style');
  eq([oa.label.text, ob.label.text], ['\\chi', '\\chi'], 'both new legs get the label');
  eq([...sel].sort(), [oa.id, ob.id].sort(), 'the new legs are selected');
});

test('Cut works on each selected link, also short and curved ones', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 60, y: 0 }), c = addTensor({ x: 0, y: 200 });
  const short = addLink(a.id, b.id), curved = addLink(a.id, c.id, { bend: 30 }), o = addOpenLeg(a.id, 'w');
  select(o.id);
  ok(!$('#right [data-action="cut"]'), 'nothing to cut on an open leg');
  select(short.id, curved.id, o.id);
  clickRight('cut');
  eq(links().length, 0); eq(openLegs().length, 5);
  const sa = openLegs().find(l => l.a === a.id && norm(l.end)[0] > 0.9), sb = openLegs().find(l => l.a === b.id);
  ok(legGeom(sb).p1[0] - legGeom(sa).p1[0] >= 6, 'short link: the stubs do not meet');
  const fromC = openLegs().find(l => l.a === c.id), g = legGeom(fromC);
  ok(g.p1[1] < g.p0[1], 'curved link: the stub on c points back up the curve');
});

/* ---------- copies, deleting, turning, sizes ---------- */
test('duplicate copies tensors with their legs; delete removes the tensor’s open legs and loops, links to others stay', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 0 });
  const ab = addLink(a.id, b.id, { color: TOMATO }); addOpenLeg(a.id, 'n');
  select(a.id, b.id); clickRight('duplicate');
  eq(state.tensors.length, 4); eq(state.legs.length, 4);
  const g = legGeom(ab), edge = g.p0.slice();
  select(a.id); clickRight('delete');
  eq(state.tensors.length, 3);
  eq(state.legs.length, 3, 'only a’s open leg is gone');
  const o = legById(ab.id);
  ok(o && o.a === b.id && !o.b, 'the link to b stays, as an open leg of b');
  const g2 = legGeom(o);
  near(g2.p1[0], edge[0], 1e-6); near(g2.p1[1], edge[1], 1e-6, 'ending where it met a');
  eq(o.color, TOMATO, 'same style');
  undo(); ok(legById(ab.id).b, 'undo: the link is back');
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

test('rotate and flip move open legs with the tensor', () => {
  const t = addTensor({ x: 0, y: 0 });
  const l = addOpenLeg(t.id, 'e');
  select(t.id); clickRight('rotR');
  eq(t.rot, 90);
  ok(l.end[1] > 0 && Math.abs(l.end[0]) < 1e-6, 'east leg now points south');
  clickRight('flipV');
  ok(l.end[1] < 0, 'flipped up');
  clickRight('flipH'); clickRight('rotL');
});

test('Match size scales the tensors to the one selected first, keeping their proportions', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ shape: 'rect', x: 144, y: 0 }), c = addTensor({ shape: 'square', x: 300, y: 0 });
  const r = addTensor({ shape: 'rect', x: 0, y: 200, w: 60, h: 30 });
  const o = addOpenLeg(a.id, 'n');
  const go = legGeom(o), len = Math.hypot(go.p1[0] - go.p0[0], go.p1[1] - go.p0[1]);
  const l = addLink(a.id, c.id); l.aoA = [0, 24]; // pinned at the bottom of a
  select(b.id, a.id, c.id, r.id);
  clickRight('matchSize');
  near(a.w, b.w, 1e-9); near(a.h, b.w, 1e-9, 'circle stays round, as wide as the first one');
  near(c.w, b.w, 1e-9); near(c.h, b.w, 1e-9, 'square stays square');
  near(r.w, b.w, 1e-9); near(r.h, b.w / 2, 1e-9, '2:1 rectangle keeps 2:1');
  eq([b.w, b.h], [SHAPES.rect.w, SHAPES.rect.h], 'the first one is unchanged');
  eq([a.shape, c.shape], ['circle', 'square'], 'shapes kept');
  const g = legGeom(o);
  near(Math.hypot(g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]), len, 0.3, 'open leg keeps its length');
  near(outlineDepth(a, legGeom(l).p0), 0, 0.3, 'pinned leg still on the edge');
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
