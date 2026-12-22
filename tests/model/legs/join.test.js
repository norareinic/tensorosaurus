'use strict';
/* ---------- Joining and cutting legs, loops, and tensors put on legs ---------- */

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
  // any number of legs: each as it would be on its own, one undo step; not with a leg of the tensor itself, or a link
  const setup = () => {
    state = newState(); const t = addTensor({ x: 240, y: 72, shape: 'rect', w: 48, h: 192 });
    const legs = [0, 72, 144].map(y => addOpenLeg(addTensor({ x: 0, y }).id, 'e')).concat(addOpenLeg(addTensor({ x: 96, y: 264 }).id, 'e', { color: TOMATO }));
    commit(); refreshAll(); return { t, legs };
  };
  const shapes = () => links().map(l => { const g = legGeom(l); return [l.color, ...[0, 0.5, 1].flatMap(u => geomAt(g, u).p.map(r2))].join(); }).sort();
  let S = setup(); S.legs.forEach(l => contractViaLeg(l.id, S.t.id)); const want = shapes();
  for (const press of [() => clickRight('contractVia'), () => key(' ')]) {
    S = setup(); select(S.t.id, ...S.legs.map(l => l.id));
    eq($('#right [data-action="contractVia"]').textContent.includes('Contract via these legs'), true, 'the button');
    press();
    eq([openLegs().length, links().length, links().every(l => l.b === S.t.id && sel.has(l.id)), sel.size], [0, 4, true, 4], 'all linked to the tensor and selected');
    eq(shapes(), want, 'each placed as on its own');
    undo(); eq([openLegs().length, links().length], [4, 0], 'one undo step');
  }
  // the nearest leg first: a row of five above a circle comes out the same on both sides, each link at its own place
  state = newState(); const row = [2, 0, 4, 1, 3].map(i => addTensor({ x: 96 * i, y: 0 })), c = addTensor({ x: 192, y: 168 });
  const ends = contractViaLegs(row.map(t => addOpenLeg(t.id, 's').id), c.id).map(l => legGeom(l)).sort((g, h) => g.p0[0] - h.p0[0]).map(g => g.p1);
  ends.forEach((p, i) => { near(p[0] - 192, 192 - ends[4 - i][0], 0.01, `end ${i}: mirrored`); near(p[1], ends[4 - i][1], 0.01); if (i) ok(p[0] > ends[i - 1][0] + 5, 'from left to right'); });
  S = setup(); const own = addOpenLeg(S.t.id, 'e'), link = addLink(S.legs[0].a, S.legs[1].a); refreshAll();
  for (const more of [own, link]) { select(S.t.id, S.legs[0].id, more.id); ok(!$('#right [data-action="contractVia"]'), 'not with its own leg or a link'); }
});

test('contract two open legs together', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 0 });
  const la = addOpenLeg(a.id, 'e'), lb = addOpenLeg(b.id, 'w');
  legFrom(la, [0, 8]); // a lane below the middle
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
  // one tensor turned or mirrored: the link stays as it is
  rotateTensors([a.id], 90); flipTensors([b.id], 'v');
  eq(l.tan.map(d => d.map(r2)), [[0, -1], [0, -1]], 'both directions stay');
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

test('contracting via a leg keeps its direction: straight where it was, side by side when there already is one; else a curve', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 }), c = addTensor({ x: 288, y: 0 });
  addLink(a.id, b.id);
  select(a.id, b.id, c.id); clickRight('connect');
  ok(links().every(l => !l.tan), 'all straight');
  const [first, second] = linksBetween(a.id, b.id);
  near(Math.abs(geomAt(legGeom(second), 0.5).p[1] - geomAt(legGeom(first), 0.5).p[1]), LANE_GAP, 1e-6, 'beside the existing link, not on it');
  const o = addOpenLeg(a.id, 'e');
  select(o.id, b.id); clickRight('contractVia');
  ok(links().every(l => !l.tan), 'contract via this leg: straight too');
  eq(new Set(linksBetween(a.id, b.id).map(l => Math.round(geomAt(legGeom(l), 0.5).p[1]))).size, 3, 'three separate lanes');
  // [y where the link leaves, y where it arrives] of a leg pointing right from A at height y, its end dropped at p, with
  // links at heights ys; end null: a leg just drawn there, with no direction of its own
  const via = (A, B, y, p, ys = [], end = [66, 0]) => {
    state.tensors = []; state.legs = [];
    const s = addTensor(A), t = addTensor(B);
    for (const h of ys) legFrom(addLink(s.id, t.id), [0, h]);
    const q = legFrom(addOpenLeg(s.id, 'e'), [0, y]);
    freeEndAt(q, p);
    const n = contractViaLeg(q.id, t.id, end, end ? null : [s.x, s.y + y]), g = legGeom(n);
    eq(n.tan, null, 'straight');
    return [r2(g.p0[1]), r2(g.p1[1])];
  };
  const sq = (x, y, h = 48) => ({ shape: 'rect', x, y, w: 48, h });
  eq(via(sq(0, 0), sq(120, 0), 12, [110, 12]), [12, 12], 'stays at its height');
  eq(via(sq(0, 0), sq(120, 0), 12, [110, 4]), [12, 12], 'also when dropped a little higher');
  eq(via(sq(0, 0), sq(120, 0), 12, [110, 12], [18]), [12, 12], 'half a lane from another link: stays');
  eq(via(sq(0, 0), sq(120, 0), 12, [110, 12], [12]), [0, 0], 'on another link: the nearest free lane');
  eq(via(sq(0, 0, 192), sq(120, 66), 0, [110, 66], [], null), [66, 66], 'a new leg whose height misses the tensor: where it was dropped');
  eq(via({ x: 0, y: 0 }, { x: 120, y: 10 }, 0, [110, 10]), [0, 0], 'round tensors a little apart in height: straight on, not towards the centre');
  eq(via({ x: 0, y: 0 }, { x: 120, y: 0 }, 12, [110, 12]), [12, 12], 'round tensors: keeps its lane');
  eq(via({ x: 0, y: 0 }, { x: 80, y: 60 }, 0, [80, 60], [], null).map(Math.round), [14, 46], 'a new leg between round tensors: the centre line');
  eq(via(sq(0, 0), sq(120, 0), 0, [0, -66], [], null), [0, 0], 'a new leg pointing elsewhere: placed as Connect does');
  // not pointing at the tensor: the same link as with a leg on the tensor's side d2 (Connect on two legs)
  const at = l => { const g = legGeom(l); return [0, 0.25, 0.5, 0.75, 1].flatMap(u => geomAt(g, u).p).map(r2); };
  for (const [d1, x, y, d2] of [['n', 96, -72, 'w'], ['n', 120, 0, 'n'], ['n', 48, -120, 's'], ['e', 120, 72, 'n'], ['e', 120, 30, 'w'], ['ne', 120, 0, 'w']]) for (const shape of ['circle', 'square']) {
    const run = (join, more = {}) => {
      state.tensors = []; state.legs = [];
      const s = addTensor({ x: 0, y: 0 }), t = addTensor({ x, y, shape });
      return join(addOpenLeg(s.id, d1, more), t);
    };
    const n = run((l, t) => contractViaLeg(l.id, t.id), { color: TOMATO, label: { text: 'i' } }), P = at(n), what = `${d1} to a ${shape} at ${x}, ${y}`;
    eq([state.legs.length, n.color, n.label.text], [1, TOMATO, 'i'], `${what}: one link, its style and label kept`);
    near(angleOf(geomAt(legGeom(n), 0).d), angleOf(DIRS[d1]), 0.01, `${what}: leaves the way the leg did`);
    eq(at(run((l, t) => contractTogether(l.id, addOpenLeg(t.id, d2).id))), P, `${what}: as two legs joined`);
    eq(at(run((l, t) => { const end = l.end; l.end = [x, y]; return contractViaLeg(l.id, t.id, end); })), P, `${what}: the same when dragged there`);
  }
  // a handle set by hand stays; a leg already on that side is stepped aside for; pointing away: straight
  state.tensors = []; state.legs = [];
  const s = addTensor({ x: 0, y: 0 }), t = addTensor({ x: 144, y: 0 }), hand = addOpenLeg(s.id, 'e');
  setLegHandle(hand, 'a', [50, -40]);
  const kept = contractViaLeg(hand.id, t.id).id; near(Math.hypot(legGeom(legById(kept)).k[0][0] - 50, legGeom(legById(kept)).k[0][1] + 40), 0, 0.5, 'handle kept');
  const there = addOpenLeg(t.id, 'n'), g2 = legGeom(contractViaLeg(addOpenLeg(s.id, 'n').id, t.id));
  ok(Math.abs(g2.p1[0] - legGeom(there).p0[0]) > 5, 'not on the leg already there');
  state.legs = []; eq(contractViaLeg(addOpenLeg(s.id, 'w').id, t.id).tan, null, 'pointing away: a straight link');
});

/* ---------- loops ---------- */

const tipPast = l => { const A = tensorById(l.a), p = geomAt(legGeom(l), 0.5).p, d = norm([p[0] - A.x, p[1] - A.y]); return Math.hypot(p[0] - A.x, p[1] - A.y) - outlineExit(A, [A.x, A.y], d); };

test('Connect joins every pair of open legs whose ends touch, by a selected leg or tensor; not where three meet', () => {
  // two rows of tensors facing each other, each pair's legs ending gap pt apart
  const rows = (n, gap = 0) => {
    state = newState(); const pair = i => { const u = addTensor({ x: 96 * i, y: 0 }), d = addTensor({ x: 96 * i, y: 132 + gap }); return { u, d, lu: addOpenLeg(u.id, 's'), ld: addOpenLeg(d.id, 'n') }; };
    const P = Array.from({ length: n }, (_, i) => pair(i)); commit(); refreshAll(); return P;
  };
  const btn = () => $('#right [data-action="contractTogether"]'), ids = (P, ...keys) => P.flatMap(p => keys.map(k => p[k].id));
  const joined = P => P.map(p => links().some(l => [l.a, l.b].sort().join() === [p.u.id, p.d.id].sort().join()));
  for (const [what, keys] of [['the legs', ['lu', 'ld']], ['the legs of one row', ['lu']], ['both rows', ['u', 'd']], ['one row', ['d']]]) for (const n of [1, 2, 5]) {
    const P = rows(n); select(...ids(P, ...keys));
    eq(btn() && btn().textContent, keys[0][0] === 'l' ? 'Connect' : 'Connect legs', `${what}, ${n}`);
    clickRight('contractTogether');
    eq([joined(P).every(Boolean), links().length, openLegs().length], [true, n, 0], `${what}, ${n}: all pairs`);
    ok(links().every(l => !l.tan && sel.has(l.id)) && sel.size === n, `${what}, ${n}: straight, the new links selected`);
    undo(); eq([links().length, openLegs().length], [0, 2 * n], 'one undo step');
  }
  let P = rows(3); select(...ids(P, 'lu')); key(' '); eq(links().length, 3, 'Space too, with only legs selected');
  P = rows(3); select(P[1].u.id); clickRight('contractTogether'); eq(joined(P), [false, true, false], 'only by what is selected');
  // how near: LEG_TOUCH, at any zoom
  P = rows(3, LEG_TOUCH); select(...ids(P, 'u')); ok(btn(), 'just near enough');
  P = rows(3, LEG_TOUCH + 0.5); select(...ids(P, 'u')); ok(!btn(), 'too far apart'); select(...ids(P, 'lu')); ok(!btn(), 'their legs too');
  // a third end there: that pair is left out, the others are joined
  P = rows(3); const t = addTensor({ x: 192, y: 66 }), third = addOpenLeg(t.id, 'e'); freeEndAt(third, [96 + 5, 66]); refreshAll();
  select(...ids(P, 'u', 'd')); clickRight('contractTogether'); eq([joined(P), !!legById(third.id)], [[true, false, true], true], 'three ends in one place: none of them');
  // exactly two legs selected are joined wherever they end, but not when both touch others
  P = rows(2, 60); select(P[0].lu.id, P[1].ld.id); clickRight('contractTogether'); eq([links().length, links()[0].a, links()[0].b], [1, P[0].u.id, P[1].d.id], 'far apart, as ever');
  P = rows(2); select(P[0].lu.id, P[1].lu.id); clickRight('contractTogether'); eq(joined(P), [true, true], 'each with the one it touches');
});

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

test('loops stay when their tensor alone is turned, resize from their middle, keep their shape and cut into two legs', () => {
  const a = addTensor({ x: 0, y: 0 }), ln = addOpenLeg(a.id, 'n'), le = addOpenLeg(a.id, 'e');
  select(ln.id, le.id); clickRight('contractTogether');
  const l = links()[0], tip0 = geomAt(legGeom(l), 0.5).p;
  rotateTensors([a.id], 90);
  const tip1 = geomAt(legGeom(l), 0.5).p;
  near(tip1[0], tip0[0], 0.5); near(tip1[1], tip0[1], 0.5, 'as it was');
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

/* ---------- tensors on legs, Cut ---------- */
test('add tensor on a link, and straighten', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 200, y: 0 });
  const l = addLink(a.id, b.id, { label: { text: 'χ', t: 0.5 } });
  select(l.id); clickRight('splitTensor');
  eq(state.tensors.length, 3); eq(links().length, 2);
  ok(links().every(x => !x.label.text), 'a tensor on a link: no labels on the two new links');
  reset();
  const c = addTensor({ x: 0, y: 0 }), d = addTensor({ x: 200, y: 0 });
  const n = bendLink(addLink(c.id, d.id), 30); select(n.id); clickRight('straighten');
  eq(legById(n.id).tan, null);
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
  // a big network all selected: only tensors near a leg are looked at closely (every pair froze the sidebar), and one
  // lying on a leg is still found
  reset();
  addPreset({ type: 'peps', lx: 6, ly: 6, fill: SLATEBLUE, at: [0, 0] });
  const on = addTensor({ x: 0, y: -240, w: 24, h: 24 }), slow = window.legThrough; // on the middle link of the top row
  let looked = 0;
  window.legThrough = (l, t) => { looked++; return slow(l, t); };
  try { select(...state.tensors.map(t => t.id), ...state.legs.map(l => l.id)); } finally { window.legThrough = slow; }
  ok(looked > 0 && looked < 4 * state.legs.length, `${looked} pairs looked at, of ${state.tensors.length * state.legs.length}`);
  const pairs = state.legs.flatMap(l => state.tensors.filter(t => legThrough(l, t)).map(t => [t.id, l.id]));
  eq(pairs.length, 1); eq(pairs[0][0], on.id);
  eq(legsThrough(state.tensors.map(t => t.id), state.legs.map(l => l.id)).map(({ t, l }) => [t.id, l.id]), pairs, 'the same as looking at every pair');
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
  const short = addLink(a.id, b.id), curved = bendLink(addLink(a.id, c.id), 30), o = addOpenLeg(a.id, 'w');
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
