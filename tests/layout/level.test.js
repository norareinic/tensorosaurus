'use strict';
/* ---------- Level and Straighten; new links kept clear of tensors and other links ---------- */

/* sideways offset of a link's middle from the line between its tensors' centres */
const laneOf = (l, a, b) => {
  const len = Math.hypot(b.x - a.x, b.y - a.y), n = [-(b.y - a.y) / len, (b.x - a.x) / len];
  const p = geomAt(legGeom(l), 0.5).p;
  return (p[0] - (a.x + b.x) / 2) * n[0] + (p[1] - (a.y + b.y) / 2) * n[1];
};

test('Level makes legs straight and puts them side by side', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
  const ls = [addLink(a.id, b.id), addLink(a.id, b.id), addLink(a.id, b.id)];
  eq(ls.map(l => Math.sign(r2(laneOf(l, a, b)))), [0, 1, -1], 'extra links start out curved');
  const o1 = addOpenLeg(a.id, 'n'), o2 = addOpenLeg(a.id, [0.2, -1]);
  const o3 = addOpenLeg(b.id, [1, 0.3]);  // a bit off east
  const o4 = addOpenLeg(a.id, [1, 0.15]); // roughly east, where the links to b already go
  select(...ls.map(l => l.id), o1.id, o2.id, o3.id, o4.id);
  ok($('#right [data-action="level"]'), 'Level is under Selection');
  clickRight('level');
  ok(ls.every(l => !l.tan), 'links straight');
  eq(ls.map(l => Math.round(laneOf(l, a, b))).sort((x, y) => x - y), [-LANE_GAP, 0, LANE_GAP], 'three parallel lanes');
  for (const l of ls) { const g = legGeom(l); near(g.p0[1], g.p1[1], 1e-6, 'each lane is level'); }
  near(Math.abs(legGeom(o1).p1[0] - legGeom(o2).p1[0]), LANE_GAP, 0.01, 'two legs going up sit side by side');
  for (const o of [o1, o2]) { const g = legGeom(o); near(g.p0[0], g.p1[0], 1e-6, 'straight up'); near(g.p1[1], -(24 + LEG_OUT), 1e-6, 'as far as one from the middle'); }
  const d3 = norm(o3.end), w3 = norm([1, 0.3]);
  near(d3[0], w3[0], 1e-6); near(d3[1], w3[1], 1e-6, 'a leg from the centre with no other leg near its direction keeps its angle');
  near(legGeom(o3).p1[0] - legGeom(o3).p0[0], LEG_OUT * w3[0], 0.3, 'usual length');
  const d4 = norm(o4.end);
  ok(Math.abs(d4[0] - 1) > 1e-3, 'does not land on the links');
  near(Math.abs(Math.atan2(d4[1], d4[0]) * 180 / Math.PI), 45, 1e-6, 'takes the nearest free direction');
});

test('Level fits selected legs around the ones that are not selected', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
  const keep = addLink(a.id, b.id), l2 = addLink(a.id, b.id), l3 = addLink(a.id, b.id);
  const up = addOpenLeg(a.id, 'n'), up2 = addOpenLeg(a.id, [-0.3, -1]);
  const before = JSON.stringify([keep, up]);
  select(l2.id, l3.id, up2.id);
  clickRight('level');
  eq(JSON.stringify([legById(keep.id), legById(up.id)]), before, 'unselected legs did not move');
  const lanes = [l2, l3].map(l => Math.round(laneOf(l, a, b))).sort((x, y) => x - y);
  eq(lanes, [-LANE_GAP, LANE_GAP], 'the others sit right beside the kept one');
  near(legGeom(up2).p1[0], legGeom(up).p1[0] - LANE_GAP, 0.01, 'open leg goes beside the kept one, on its own side');
});

test('Level keeps the angle of open legs pointing out from the centre (a tree tensor’s legs stay where they point)', () => {
  const p = addTensor({ x: 0, y: -144 }), t = addTensor({ x: 0, y: 0 }), up = addLink(t.id, p.id);
  const dl = norm([-0.5, 0.87]), dr = norm([0.5, 0.87]);
  const l = addOpenLeg(t.id, dl), r = addOpenLeg(t.id, dr);
  setLegHandle(l, 'a', [-30, 40]);
  select(t.id, up.id, l.id, r.id); clickRight('level');
  for (const [o, d] of [[l, dl], [r, dr]]) {
    const u = norm(o.end); near(u[0], d[0], 1e-6); near(u[1], d[1], 1e-6, 'same angle');
    ok(!o.hk, 'straight');
  }
  const g = legGeom(r);
  near(Math.hypot(g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]), LEG_OUT, 0.3, 'usual length');
});

test('Straighten puts a curvy leg next to a straight one, not on top of it', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
  const straight = addLink(a.id, b.id), curvy = bendLink(addLink(a.id, b.id), 20);
  const side = Math.sign(laneOf(curvy, a, b)), before = JSON.stringify(straight);
  select(curvy.id);
  clickRight('straighten');
  eq(curvy.tan, null);
  near(laneOf(curvy, a, b), side * LANE_GAP, 1e-6, 'one lane over, on the side it curved to');
  eq(JSON.stringify(legById(straight.id)), before, 'straight leg unchanged');
  a.x = -48; refreshAll();
  near(laneOf(curvy, a, b), side * LANE_GAP, 1e-6, 'stays beside it when a tensor moves');
});

/* ---------- straight sides ---------- */
test('Level: a link meeting a straight side leaves it at a right angle (the MPO-like case)', () => {
  settings.snap = true;
  // a circle between two tall rectangles, level with their upper parts (as in the screenshot)
  const L1 = addTensor({ x: -150, y: 0, shape: 'rect', w: 48, h: 240 }), R1 = addTensor({ x: 150, y: 0, shape: 'rect', w: 48, h: 240 });
  const c = addTensor({ x: 0, y: -84 });
  const l1 = addLink(L1.id, c.id), l2 = addLink(c.id, R1.id);
  commit();
  ok(Math.abs(legGeom(l1).p0[1] - legGeom(l1).p1[1]) > 5, 'before: aimed at the centres, slanted');
  levelLegs([l1.id, l2.id]);
  for (const l of [l1, l2]) {
    const g = legGeom(l);
    near(g.p0[1], -84, 0.01); near(g.p1[1], -84, 0.01, 'horizontal, level with the circle');
  }
  near(legGeom(l1).p0[0], -126, 0.01, 'out of the left rectangle\'s right side');
  near(legGeom(l2).p1[0], 126, 0.01, 'into the right rectangle\'s left side');
  near(legGeom(l2).p0[0], 24, 0.01, 'and straight out of the circle');
  // two links between the same pair: side by side, both straight across
  const l3 = addLink(c.id, R1.id);
  levelLegs([l2.id, l3.id]);
  const y2 = legGeom(l2).p1[1], y3 = legGeom(l3).p1[1];
  near(Math.abs(y2 - y3), LANE_GAP, 0.01, 'LANE_GAP apart');
  for (const l of [l2, l3]) { const g = legGeom(l); near(g.p0[1], g.p1[1], 0.01, 'each horizontal'); }
  // the circle beyond the end of the side (above and to the left of the rectangle): out of its rounded corner,
  // towards the circle's centre (a corner counts as square to any direction between its two sides)
  state.legs = state.legs.filter(l => l !== l3);
  c.y = -200; levelLegs([l2.id]);
  const g = legGeom(l2);
  ok(!sideAt(R1, g.p1, 0.5), 'not on a straight side: on the corner');
  ok(g.p1[0] < 136 && g.p1[1] < -110, 'the top-left one: ' + g.p1.map(v => v.toFixed(1)));
  const d = norm([g.p0[0] - g.p1[0], g.p0[1] - g.p1[1]]), toC = norm([c.x - g.p1[0], c.y - g.p1[1]]);
  near(d[0], toC[0], 1e-6); near(d[1], toC[1], 1e-6, 'straight at the circle\'s centre');
});

test('Level: a triangle\'s tip counts as square to a side in front of it (an isometry into an MPO tensor)', () => {
  settings.snap = true;
  const tri = addTensor({ x: 0, y: 96, shape: 'triangle' }), r = addTensor({ x: 132, y: 0, shape: 'rect', w: 48, h: 240 });
  const l = addLink(tri.id, r.id);
  commit();
  ok(Math.abs(legGeom(l).p0[1] - legGeom(l).p1[1]) > 5, 'before: aimed at the centres, slanted');
  levelLegs([l.id]);
  const g = legGeom(l);
  near(g.p0[1], 96, 0.01); near(g.p1[1], 96, 0.01, 'horizontal, level with the tip');
  near(g.p0[0], 29, 1, 'out of the (slightly rounded) tip');
  near(g.p1[0], 108, 0.01, 'into the rectangle\'s left side');
  // Connect does the same
  state.legs = []; connectChain([tri.id, r.id]);
  near(legGeom(state.legs[0]).p1[1], 96, 0.01, 'Connect: horizontal at once');
  // the other sides: a tall rectangle at the flat side (a link straight into its middle), a square below that is a little
  // off to the side or straight below, or a circle (straight down from the triangle's centre); also turned a quarter
  for (const rot of [0, 90]) for (const [shape, dx] of [['square', 0], ['square', 12], ['circle', 0]]) {
    state.legs = []; state.tensors = [];
    const at = (x, y) => (rot ? { x: 300 - y, y: 300 + x } : { x: 300 + x, y: 300 + y });
    const t = addTensor({ ...at(0, 0), shape: 'triangle', rot }), L = addTensor({ ...at(-144, 96), shape: 'rect', w: 48, h: 240, rot });
    const W = addTensor({ ...at(dx, 96), shape }), l1 = addLink(L.id, t.id), l2 = addLink(t.id, W.id);
    levelLegs([l1.id, l2.id]);
    const p = (x, y) => Object.values(at(x, y)), name = `${shape} ${dx}, turned ${rot}: `;
    [[legGeom(l1).p0, p(-120, 0)], [legGeom(l1).p1, p(-30, 0)], [legGeom(l2).p0, p(0, 15)], [legGeom(l2).p1, p(0, 72)]]
      .forEach(([q, w], i) => q.forEach((v, k) => near(v, w[k], 0.01, name + ['flat side, far end', 'flat side, middle', 'out of the slanted side', 'straight below'][i])));
    // with another leg at that middle, the link stays where it is on the side, still straight up to the sharp corner
    addOpenLeg(t.id, rot ? 'n' : 'w');
    legFrom(l1, [0, 0]); levelLegs([l1.id]);
    const { p0, p1 } = legGeom(l1), y = rot ? 0 : 1;
    near(p0[y], p1[y], 0.01, name + 'straight'); ok(Math.abs(p1[y] - 300) >= LANE_GAP, name + 'clear of the leg there');
  }
});

test('Level: two facing straight sides that overlap get a link straight across', () => {
  settings.snap = true;
  const a = addTensor({ x: 0, y: 0, shape: 'rect', w: 48, h: 120 }), b = addTensor({ x: 144, y: 36, shape: 'rect', w: 48, h: 120 });
  const l = addLink(a.id, b.id);
  commit(); levelLegs([l.id]);
  const g = legGeom(l);
  near(g.p0[1], g.p1[1], 0.01, 'horizontal');
  near(g.p0[0], 24, 0.01); near(g.p1[0], 120, 0.01, 'between the facing sides');
  eq(g.p0[1] % SNAP, 0, 'on the grid');
  ok(g.p0[1] >= -60 + 48 * 0.22 && g.p0[1] <= 96 - 48 * 0.22, 'where both sides are');
  // rectangles that do not overlap: no straight line across, so corner to corner (each square to its corner)
  b.y = 300; levelLegs([l.id]);
  const gc = legGeom(l);
  ok(!sideAt(a, gc.p0, 0.5) && !sideAt(b, gc.p1, 0.5), 'from a corner to a corner');
  ok(gc.p0[0] > 12 && gc.p0[1] > 48 && gc.p1[0] < 132 && gc.p1[1] < 252, 'the facing ones (a\'s bottom right, b\'s top left)');
  // two circles: the centre line, as before
  const p = addTensor({ x: 0, y: 400 }), q = addTensor({ x: 100, y: 430 }), m = addLink(p.id, q.id);
  levelLegs([m.id]);
  eq([m.atA, m.atB].map(v => r2(angleOf(v))), [16.7, -163.3], 'circles: centre to centre');
});

test('Level: open legs on a straight side go straight out where they are, on the grid, kept apart; diagonals stay', () => {
  settings.snap = true;
  const r = addTensor({ x: 0, y: 0, shape: 'rect', w: 48, h: 240 });
  const o1 = addOpenLeg(r.id, norm([1, -0.2])), o2 = addOpenLeg(r.id, [1, 0]), o3 = addOpenLeg(r.id, norm([1, 0.05]));
  [[o1, -90], [o2, 33], [o3, 39]].forEach(([o, y]) => legFrom(o, [0, y])); // leaving the right side at three heights, two close together
  const sq = addTensor({ x: 200, y: 0, shape: 'square' }), dg = addOpenLeg(sq.id, 'ne');
  commit();
  levelLegs([o1.id, o2.id, o3.id, dg.id]);
  const ys = [o1, o2, o3].map(o => { const g = legGeom(o); near(g.p0[1], g.p1[1], 0.01, 'horizontal'); near(g.p0[0], 24, 0.01, 'from the right side'); return g.p0[1]; });
  near(legGeom(o1).p1[0] - 24, LEG_OUT, 0.01, 'the usual length');
  ok(ys.every(y => Math.abs(y % SNAP) < 1e-6), 'on the grid: ' + ys.map(y => y.toFixed(1)));
  ok(Math.abs(ys[0] - (-108)) < 13, 'the top one stays up there: ' + ys[0]);
  ok(Math.abs(ys[1] - ys[2]) >= LANE_GAP - 1e-6, 'the two close ones kept apart');
  const d = norm(legGeom(dg).p1.map((v, i) => v - legGeom(dg).p0[i]));
  near(Math.abs(d[0]), Math.SQRT1_2, 1e-6); near(Math.abs(d[1]), Math.SQRT1_2, 1e-6, 'the diagonal leg on the square stays diagonal');
  // a new leg is centred on its side, also on a tensor off the grid; Level leaves it there, the next one goes beside it
  const off = addTensor({ x: 0, y: 0, shape: 'square' }); off.x = 306; off.y = 203;
  for (const [dir, i] of [['s', 0], ['n', 0], ['e', 1], ['w', 1]]) {
    const [n] = addLegsDir([off.id], dir), at = () => legGeom(n).p0[i], c = [306, 203][i];
    near(at(), c, 1e-6, dir + ': centred'); levelLegs([n.id]); near(at(), c, 1e-6, 'still');
    near(Math.abs(legGeom(addLegsDir([off.id], dir)[0]).p0[i] - c), LANE_GAP, 1e-6, 'the next one beside it');
  }
});

test('new legs never land on one that is there: LANE_GAP apart while there is room, then in the widest gap, on the face', () => {
  settings.snap = true;
  const add = (t, dir, i, n) => Array.from({ length: n }, () => { const g = legGeom(addLegsDir([t.id], dir)[0]); return r2(g.p1[i] - [t.x, t.y][i]); });
  // a square with a link 6 pt below its middle (as in the screenshot): above the link, then at both ends of the side (first the lower one), then between
  const sq = addTensor({ x: 0, y: 0, shape: 'square' }), r = addTensor({ x: 144, y: 0, shape: 'rect', w: 48, h: 240 }), l = addLink(sq.id, r.id);
  legFrom(l, [0, 6]);
  eq(add(sq, 'e', 1, 4), [-6, 16.32, -16.32, 0]);
  // the second one right of the first above and below, under it left and right; so opposite sides look the same
  for (const shape of LIB_SHAPES.filter(k => k !== 'dot')) for (const rot of [0, 90, 180]) {
    if (shape === 'triangle' && rot) continue;
    const t = addTensor({ x: 400, y: 0, shape, rot });
    for (const dir of ['n', 's', 'w', 'e']) {
      const xs = add(t, dir, 'ns'.includes(dir) ? 0 : 1, 3), gap = shape === 'triangle' && dir === 'e' ? 9 : LANE_GAP; // its tip is narrow
      eq(xs, [0, gap, -gap], `${shape}, turned ${rot}, ${dir}`);
    }
  }
  for (const shape of LIB_SHAPES) for (const dir of ['n', 's']) {
    const t = addTensor({ x: 0, y: 400, shape }), { x0, x1 } = tensorBox(t), xs = add(t, dir, 0, 5), sorted = xs.slice().sort((a, b) => a - b);
    ok(sorted.every((x, i) => !i || x - sorted[i - 1] > 3), `${shape}, ${dir}: all apart: ${xs}`);
    ok(xs.every(x => x > x0 && x < x1), `${shape}, ${dir}: none past the side: ${xs}`);
    levelLegs(openLegs().filter(o => o.a === t.id).map(o => o.id));
    const lev = openLegs().filter(o => o.a === t.id).map(o => freeEnd(o)[0]).sort((a, b) => a - b);
    ok(lev.every((x, i) => x > x0 && x < x1 && (!i || x - lev[i - 1] > 3)), `${shape}, ${dir}: so after Level: ${lev.map(r2)}`);
  }
});

test('Level: two links from a corner tensor, out of a flat or its slanted side: level and LANE_GAP apart', () => {
  for (const [ra, rb, shape] of [[0, 0, 'corner'], [-90, -90, 'corner'], [-90, 90, 'corner'], [0, 0, 'square']]) {
    const a = addTensor({ x: 0, y: 0, shape: 'corner', rot: ra }), b = addTensor({ x: 120, y: 0, shape, rot: rb });
    const ls = [addLink(a.id, b.id), addLink(a.id, b.id)]; levelLegs(ls.map(l => l.id));
    for (const l of ls) { const g = legGeom(l); near(g.p0[1], g.p1[1], 1e-6, `${ra}, ${rb}: level`); }
    near(Math.abs(laneOf(ls[0], a, b) - laneOf(ls[1], a, b)), LANE_GAP, 0.01, `${ra}, ${rb}: apart`);
  }
});

test('Connect puts a new link straight out of a side it meets; a right-drag leg runs from where it was pressed', () => {
  settings.snap = true;
  const c = addTensor({ x: 0, y: -84 }), r = addTensor({ x: 150, y: 0, shape: 'rect', w: 48, h: 240 });
  commit(); refreshAll();
  sel.clear(); sel.add(c.id); sel.add(r.id);
  connectChain([c.id, r.id]);
  const l = state.legs[0], g = legGeom(l);
  near(g.p0[1], -84, 0.01); near(g.p1[1], -84, 0.01, 'horizontal at once');
  state.legs = []; commit(); refreshAll();
  const el = $(`#scene [data-id="${r.id}"][data-role="tensor"]`);
  const from = [160, 61], to = [240, 63];
  pointer('pointerdown', el, toClient(from), { button: 2, buttons: 2 });
  pointer('pointermove', svgEl, toClient([200, 62]), { buttons: 2 });
  pointer('pointermove', svgEl, toClient(to), { buttons: 2 });
  pointer('pointerup', svgEl, toClient(to), { button: 2, buttons: 0 });
  const o = state.legs.find(x => !x.b), go = legGeom(o);
  near(go.p0[1], 60, 0.01); near(go.p1[1], 60, 0.01, 'from where it was pressed (snapped) to the drop: horizontal, not aimed at the centre');
  near(go.p1[0], 240, 0.01, 'ending where it was dropped');
});

/* ---------- new links clear of tensors ---------- */
// a link is clear when it keeps CLASH_GAP from every other tensor and never runs along another leg
const clearOf = (l, msg) => {
  const pts = legPoly(l, 64), A = tensorById(l.a), B = tensorById(l.b);
  for (const t of state.tensors) if (t !== A && t !== B) ok(pts.every(p => outlineDepth(t, p) <= -CLASH_GAP + 1e-6), `${msg}: not through ${t.id}`);
  const mid = pts.filter(p => outlineDepth(A, p) < -LANE_GAP && outlineDepth(B, p) < -LANE_GAP);
  for (const o of links()) if (o !== l) ok(mid.filter((p, i) => runsAlong(p, mid[Math.min(i + 1, mid.length - 1)], mid[Math.max(i - 1, 0)], legPoly(o))).length < 3, `${msg}: not along ${o.id}`);
};

test('Connect: a link that would run through other tensors and along their links bends round them', () => {
  const ts = addPreset({ type: 'mpo', n: 5, fill: TOMATO, at: [0, 0] }).map(tensorById);
  const c = addTensor({ x: ts[2].x, y: 192 }); connectChain([c.id, ts[2].id]); // something below the middle
  eq(links().pop().tan, null, 'straight down, though it lies on the open leg there');
  const before = links().length;
  select(ts[1].id, ts[3].id); clickRight('connect'); // chain-select 2 and 4
  eq(links().length, before + 1);
  const l = links().pop();
  ok(l.tan, 'bent'); clearOf(l, '2 → 4');
  ok(geomAt(legGeom(l), 0.5).p[1] < ts[2].y, 'over the top, away from the link going down');
  ok(Math.abs(laneOf(l, ts[1], ts[3])) <= 4 * LANE_GAP, 'no more bend than it needs');
  select(ts[0].id, ts[2].id, ts[4].id); clickRight('connect'); // 1 → 3 → 5, both over a tensor
  links().slice(-2).forEach((m, i) => { ok(m.tan, `link ${i + 1} bent`); clearOf(m, `link ${i + 1}`); });
  select(ts[0].id, ts[1].id); clickRight('connect'); // next to each other: straight, beside the bond already there
  const n = links().pop(); eq(n.tan, null, 'nothing in the way: straight'); clearOf(n, '1 → 2');
});

test('Contract: a moved link that would run through a tensor and along its links bends round it', () => {
  const a = addTensor({ x: 0, y: 0 }), z = addTensor({ x: 100, y: 0 }), k = addTensor({ x: 200, y: 0 });
  addLink(a.id, z.id); addLink(z.id, k.id);
  const x = addTensor({ x: 200, y: 100 }), lx = addLink(x.id, a.id), lk = addLink(x.id, k.id);
  select(x.id, k.id); clickRight('merge');
  eq(legById(lk.id), undefined, 'the link between them is gone');
  const l = legById(lx.id); eq([l.a, l.b].sort(), [a.id, k.id].sort(), 'moved over to the kept tensor');
  ok(l.tan, 'bent'); clearOf(l, 'a → k');
  const m = addTensor({ x: 300, y: 100 }), lm = addLink(m.id, z.id); addLink(m.id, k.id);
  select(m.id, k.id); clickRight('merge'); // z – k: a second link, beside the first
  eq(linksBetween(z.id, k.id).length, 2); clearOf(legById(lm.id), 'z → k');
});
