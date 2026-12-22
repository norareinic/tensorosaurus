'use strict';
/* ---------- Dragging legs: their ends, middle and the leg itself, and where they catch ---------- */

test('with ⇧ an open leg\'s free end keeps its direction or takes 15° steps; its length snaps; on the right button too', () => {
  const a = addTensor({ x: 0, y: 0 }), l = addOpenLeg(a.id, 'e'), shift = { shiftKey: true };
  const at = (deg, len) => rotVec([len, 0], deg), way = q => [r2(angleOf(q.end)), r2(legLen(q))];
  const pull = (deg, len, mods = shift) => { // l at 37°, 60 long, its end dragged to that angle and distance from where it starts
    l.end = at(37, 60); select(l.id); const p0 = legGeom(l).p0, v = at(deg, len);
    canvasDrag(legHandle(l, 'end'), toClient(freeEnd(l)), toClient([p0[0] + v[0], p0[1] + v[1]]), mods); return way(l);
  };
  near(pull(39, 100)[0], 37, 0.01, 'near its own direction: kept'); near(legLen(l), 100 * Math.cos(Math.PI / 90), 0.01, 'nothing snaps: as long as it is pulled');
  for (const [deg, want] of [[35, 37], [32, 30], [43, 45], [3, 0], [-80, -75], [-86, -90], [172, 165], [-178, 180]]) near(Math.abs(pull(deg, 80)[0]), Math.abs(want), 0.01, `${deg}° → ${want}°`);
  near(pull(39, 100, {})[0], 39, 0.01, 'without ⇧: anywhere');
  settings.snap = true;
  eq([pull(38, 100), pull(47, 64), pull(1, 5)], [[37, 102], [45, 66], [0, 6]], 'the grid: in 6 pt steps from the edge');
  eq(pull(38, 100.5, { ...shift, metaKey: true })[0], 37, '⌘ lets go of the grid, not of the direction'); near(legLen(l), 100.5, 0.1);
  // level with another object, along its direction
  settings.snapObjects = true; addTensor({ x: 103, y: 300 }); refreshAll();
  near(pull(37, 100)[0], 37, 0.01); near(freeEnd(l)[0], 103, 0.01, 'its end over the other tensor\'s centre');
  // a new leg by the right button: 15° steps from its tensor's centre; one picked up by a right-click has its own direction
  settings.snapObjects = false; state.legs = []; state.tensors = [a]; refreshAll();
  const to = at(50, 101), up = { ...shift, button: 2, buttons: 0 }, right = { ...shift, button: 2, buttons: 2 };
  pointer('pointerdown', tensorEl(a.id), toClient([0, 0]), right); for (const k of [0.5, 1]) pointer('pointermove', svgEl, toClient(to.map(v => v * k)), right); pointer('pointerup', svgEl, toClient(to), up);
  const n = state.legs[0]; eq(way(n), [45, 78], 'drawn'); near(angleOf(endOff(n)), 45, 0.1, 'straight out of the centre');
  n.end = at(37, 60); refreshAll(); rightClick(legEl(n.id), freeEnd(n));
  const p0 = legGeom(n).p0, move = deg => { pointer('pointermove', svgEl, toClient(at(deg, 90).map((v, i) => v + p0[i])), { buttons: 0, ...shift }); return way(n); };
  eq([move(39), move(62)], [[37, 90], [60, 90]], 'picked up'); clickAt(freeEnd(n)); eq(way(n), [60, 90], 'and dropped');
});

test('a leg\'s ends and middle snap to tensor edges, to the dots of other legs and level with its own other end', () => {
  settings.snapObjects = true;
  const at = (p, q, msg) => { near(p[0], q[0], 0.02, msg); near(p[1], q[1], 0.02, msg); }, mid = l => geomAt(legGeom(l), 0.5).p;
  const guided = (l, lh, to) => { // drag there: is there a guide before letting go?
    const h = legHandle(l, lh); pointer('pointerdown', h, center(h)); pointer('pointermove', svgEl, toClient(to));
    const on = !!guide(); pointer('pointerup', svgEl, toClient(to)); return on;
  };
  const a = addTensor({ x: 0, y: 0, shape: 'square' }), b = addTensor({ x: 203, y: 7, shape: 'rect', w: 50, h: 130 }), c = addTensor({ x: 0, y: 200, shape: 'square' });
  const l = addOpenLeg(a.id, 'n'), o = addOpenLeg(c.id, 'e', { len: 101 }), k = legFrom(addLink(a.id, b.id), [0, 9], [0, 2]);
  commit(); select(l.id);
  ok(guided(l, 'end', [175, 173]), 'a guide'); at(freeEnd(l), [178, 176], 'free end: level with the edges of two tensors');
  const om = mid(o); dragLegHandle(l, 'end', [om[0] + 3, om[1] - 4]); at(freeEnd(l), om, 'on the middle of another leg');
  dragLegHandle(l, 'end', [90, 3]); near(freeEnd(l)[1], 0, 0.02, 'level with where the leg starts');
  dragLegHandle(l, 'end', [90, 75]); at(freeEnd(l), [90, 72], 'lined up one way only: the other is free');
  // an end on its tensor
  select(k.id); ok(guided(k, 'b', [178, 27]), 'a guide');
  near(legGeom(k).p1[1], 24, 0.02, 'level with an edge'); near(legGeom(k).p1[0], 178, 0.02, 'on its tensor');
  dragLegHandle(k, 'b', [178, 12]); at(legGeom(k).p1, [178, 9], 'level with its other end');
  near(legGeom(k).p0[1], 9, 0.02, 'a horizontal link');
  // the middle
  const km = mid(k); dragLegHandle(k, 'mid', [km[0], 60]); ok(k.hk);
  dragLegHandle(k, 'mid', [om[0] + 3, 69]); at(mid(k), [om[0], 72], 'middle: over another leg\'s middle, level with an edge');
  dragLegHandle(k, 'mid', [km[0], 12]); near(mid(k)[1], 9, 0.02, 'level with its ends');
  settings.snapObjects = false; dragLegHandle(k, 'mid', [km[0], 13]); near(mid(k)[1], 13, 0.02, 'switched off: where the pointer is');
  // a curved leg's ends: level with the tensor's middle and the link on its other side, not where its curve would leave by itself
  state.tensors = []; state.legs = [];
  const p = addTensor({ x: 0, y: 0 }), q = addTensor({ x: 72, y: -48 }), z = addTensor({ x: 168, y: -48 }); addLink(q.id, z.id);
  const h = addLink(p.id, q.id, { tan: [norm([-0.06, -1]), norm([-1, -0.06])], hk: [16, 40] });
  for (const [snap, objects] of [[true, true], [false, true], [true, false]]) for (const zoom of [0.8, 4]) {
    Object.assign(settings, { snap, snapObjects: objects }); view.k = zoom; applyView(); commit(); select(h.id);
    legEndAt(h, 'a', [-6, -23.2]); legEndAt(h, 'b', [48.8, -54]); refreshAll();
    dragLegHandle(h, 'b', [48, -49]); dragLegHandle(h, 'a', [-1, -24]);
    const m = `grid ${snap}, objects ${objects}, zoom ${zoom}`;
    near(legGeom(h).p1[1], -48, 0.02, 'level with the link: ' + m); near(legGeom(h).p0[0], 0, 0.02, 'straight above: ' + m);
  }
  // also with something further off at nearly that height, and on a straight link that is nearly level by itself
  Object.assign(settings, { snap: true, snapObjects: true }); view.k = 0.8; applyView();
  addOpenLeg(addTensor({ x: -60, y: -120 }).id, 's').end = [0, 70.6]; commit(); select(h.id);
  dragLegHandle(h, 'b', [55, -65]); dragLegHandle(h, 'b', [48, -49.6]);
  near(legGeom(h).p1[1], -48, 0.02, 'the leg on the same tensor comes first');
  p.x = -72; p.y = -53; legFrom(h, [0, 0]); commit(); select(h.id);
  dragLegHandle(h, 'b', [55, -65]); dragLegHandle(h, 'b', [48, -49]);
  near(legGeom(h).p1[1], -48, 0.02, 'lined up, not at its automatic place');
});

test('a leg lines up with the one opposite: its edge end straight across the centre, its free end in line; with a guide while it holds', () => {
  const run = (snap, objects, zoom, deg, shape) => {
    state = newState(); Object.assign(settings, { snap, snapObjects: objects }); view.k = zoom; applyView();
    const dir = rotVec([1, 0], deg), off = q => q[0] * dir[1] - q[1] * dir[0], m = `: ${shape}, ${deg}°, grid ${snap}, objects ${objects}, zoom ${zoom}`; // off: how far off the line of the leg opposite
    const u = addTensor({ x: 0, y: 0, shape }), k = addOpenLeg(u.id, dir), s = addOpenLeg(u.id, 'n'), at = v => rotVec([24, 0], v), angle = () => angleOf(endOff(s));
    addTensor({ x: 96, y: 0, shape: 'dot' }); commit(); select(s.id);
    const put = (e, free) => { legEndAt(s, 'a', e); freeEndAt(s, free); refreshAll(); };
    const hold = (el, from, to, mods) => { // the guides along that line before it is dropped, as [x, y, x, y]
      pointer('pointerdown', el, toClient(from), mods); pointer('pointermove', svgEl, toClient(to), mods);
      const segs = guide() ? guide().getAttribute('d').split('M').slice(1).map(q => q.match(/-?[\d.]+/g).map(Number)) : [];
      pointer('pointerup', svgEl, toClient(to), mods); ok(!guide(), 'gone when dropped' + m);
      return segs.filter(q => q.every(Boolean) && Math.abs(off(q)) < 0.2 && Math.abs(off(q.slice(2))) < 0.2);
    }, seen = (segs, len, what) => { eq(segs.length, 1, `${what}: a guide${m}`); const [q] = segs; near(Math.hypot(q[2] - q[0], q[3] - q[1]), len + 16 / zoom, 0.3, `${what}: from end to end${m}`); };
    if (shape === 'circle') { // the edge end, beside where the leg points at the centre
      const pull = v => { put([0, -24], [-57.1, -72.2]); return hold(legHandle(s, 'a'), [0, -24], at(v)); };
      for (const v of [-182, -178.5]) { const g = pull(deg + v); near(angle(), deg - 180, 0.1, `across, from ${v}${m}`); if (objects) seen(g, 48, 'edge end'); }
      eq(pull(-128), [], 'none beside it' + m); near(angle(), -128.3, 0.1, 'pointing at the centre' + m);
      if (!objects) return;
      put(at(-150), [-32.5, -39.9]); // the leg itself dragged there: the same place, still the same way
      const way = s.end.map(r2), from = geomAt(legGeom(s), 0.8).p, e0 = at(-150), e1 = at(deg - 181.5);
      seen(hold(legBody(s), from, from.map((v, i) => v + e1[i] - e0[i])), 48, 'leg'); near(angle(), deg - 180, 0.1, 'slid across' + m); eq(s.end.map(r2), way, 'the same way' + m);
    }
    // the free end, from there
    const edge = legGeom(k).p0, beside = d => [-60 * dir[0] + d * dir[1], -60 * dir[1] - d * dir[0]];
    const pull = (d, mods) => { put(edge.map(v => -v), [-20, -70]); return hold(legHandle(s, 'end'), [-20, -70], beside(d / zoom), mods); };
    for (const d of [-4, 4]) {
      const g = pull(d), len = Math.hypot(...freeEnd(s)); near(off(freeEnd(s)), 0, 0.1, `in line, from ${d}${m}`); near(len, 60, 5, 'about as long as pulled' + m);
      seen(g, len + Math.hypot(...edge), 'free end'); if (snap && deg === 45) near(freeEnd(s)[0] % 6, 0, 0.01, 'on the grid' + m);
    }
    pull(4, { metaKey: true }); near(off(freeEnd(s)), 4 / zoom, 0.1, '⌘ lets go' + m);
    // a new leg by the right button too
    deleteIds([s.id]); refreshAll(); const to = beside(3 / zoom), right = { button: 2, buttons: 2 };
    pointer('pointerdown', tensorEl(u.id), toClient([0, 0]), right); for (const f of [0.6, 1]) pointer('pointermove', svgEl, toClient(to.map(v => v * f)), right); pointer('pointerup', svgEl, toClient(to), { button: 2, buttons: 0 });
    near(off(freeEnd(state.legs[1])), 0, 0.1, 'a new leg' + m);
  };
  for (const zoom of [1.33, 4]) {
    for (const snap of [true, false]) for (const deg of [45, 41]) for (const shape of ['circle', 'square']) run(snap, true, zoom, deg, shape);
    run(true, false, zoom, 45, 'circle');
  }
});

test('dragging an edge handle slides the leg around the tensor edge', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
  const l = addLink(a.id, b.id), o = addOpenLeg(a.id, 'e', { len: 60 });
  commit();
  select(l.id);
  dragLegHandle(l, 'a', [0, -80]);
  near(endOff(l)[0], 0, 0.3); near(endOff(l)[1], -24, 0.3, 'at the top of the circle');
  near(legGeom(l).p0[1], -24, 0.3);
  eq(endOff(l, 'b'), [-24, 0], 'other end untouched');
  a.w = a.h = 30;
  near(outlineDepth(a, legGeom(l).p0), 0, 0.3, 'stays on the edge when the tensor shrinks');
  a.w = a.h = 48; select(l.id);
  dragLegHandle(l, 'a', [100, 2]);
  near(endOff(l)[0], 24, 0.1, 'back on the side facing the other tensor');
  select(o.id);
  const free = legGeom(o).p1.slice();
  dragLegHandle(o, 'a', [0, 80]);
  near(legGeom(o).p0[1], 24, 0.3, 'open leg now leaves from the bottom');
  near(legGeom(o).p1[0], free[0], 0.01); near(legGeom(o).p1[1], free[1], 0.01, 'its free end stays put');
  undo();
  eq(endOff(legById(o.id)), [24, 0], 'one undo step');
});

test('with snapping, a leg end slides along a straight side in 6 pt steps, right up to its corners', () => {
  settings.snap = true;
  const c = addTensor({ x: 0, y: -96 }), r = addTensor({ x: 200, y: 0, shape: 'rect', w: 48, h: 240 });
  const l = addLink(c.id, r.id), circleEnd = legGeom(l).p0;
  commit(); select(l.id);
  const sides = tensorSides(r);
  eq(sides.length, 4, 'a rectangle has four straight sides');
  ok(tensorSides(c).length === 0, 'a circle none');
  dragLegHandle(l, 'b', [170, -61]);
  let p = legGeom(l).p1;
  near(p[0], 176, 0.3); near(p[1], -60, 0.3, 'on the left side, on the grid line nearest the pointer (15° steps could not)');
  dragLegHandle(l, 'b', [170, -65]); near(legGeom(l).p1[1], -66, 0.01, 'in 6 pt steps');
  dragLegHandle(l, 'b', [170, -95]);
  p = legGeom(l).p1;
  near(p[1], -96, 0.3, 'further up: level with the circle');
  eq(legGeom(l).p0, circleEnd, 'the other end stays');
  for (const q of [[172, -112], [172, -118], [178, -116]]) { // beside the straight part's end, and on the rounded corner
    dragLegHandle(l, 'b', q);
    p = legGeom(l).p1;
    const sd = sideAt(r, p);
    ok(sd && Math.abs(sd.n[0] + 1) < 1e-6, 'still on the left side');
    near(p[1], -108, 0.3, 'at its top grid step, not back down where 15° steps go');
  }
  dragLegHandle(l, 'b', [200, -150]);
  near(legGeom(l).p1[1], -120, 0.3, 'over the top: the top side');
  // near a corner of a small one too, lining up with objects switched on
  settings.snapObjects = true;
  const q = addTensor({ x: 200, y: 300, shape: 'rect' }), k = addLink(c.id, q.id); commit(); select(k.id);
  dragLegHandle(k, 'b', [160, 309]); eq(legGeom(k).p1.map(r2), [164, 312], 'a 6 pt step, not where the corner begins');
  settings.snapObjects = false; select(l.id);
  // a circle still turns in 15° steps
  dragLegHandle(l, 'a', [-20, -96 - 40]);
  near(angleOf([legGeom(l).p0[0] - c.x, legGeom(l).p0[1] - c.y]), -120, 0.5, 'circle: 15° steps (-117° to -120°)');
});

test('dragging the middle handle moves the middle freely (any direction), open legs and links too', () => {
  settings.snap = false;
  const a = addTensor({ x: 0, y: 0 }), o = addOpenLeg(a.id, 'e', { len: 120 });
  select(o.id);
  const m = geomAt(legGeom(o), 0.5).p, end0 = legGeom(o).p1.slice();
  dragLegHandle(o, 'mid', [m[0], m[1] + 20]);
  let p = geomAt(legGeom(o), 0.5).p;
  near(p[0], m[0], 0.1); near(p[1], m[1] + 20, 0.1, 'the middle went down 20');
  ok(o.hk && legGeom(o).k, 'drawn as a curve with handles');
  dragLegHandle(o, 'mid', [m[0] + 25, m[1] + 20]);
  p = geomAt(legGeom(o), 0.5).p;
  near(p[0], m[0] + 25, 0.1); near(p[1], m[1] + 20, 0.1, 'and sideways too: not only across the leg');
  near(legGeom(o).p1[0], end0[0], 1e-6); near(legGeom(o).p1[1], end0[1], 1e-6, 'the free end stays');
  ok($('#right [data-action="straighten"]'), 'Straighten offered');
  clickRight('straighten');
  ok(!o.tan && !o.hk, 'straight again');
  // straight and dragged along itself, also twice: no longer than it was (the curve does not run past its ends)
  for (let i = 0; i < 2; i++) dragLegHandle(o, 'mid', [end0[0] + 30, 0]);
  near(Math.max(...Array.from({ length: 41 }, (_, i) => geomAt(legGeom(o), i / 40).p[0])), end0[0], 0.1, 'as long as before');
  // a link: its middle goes where it is dragged, its ends stay on their tensors
  const b = addTensor({ x: 192, y: 0 }), l = addLink(a.id, b.id);
  select(l.id);
  dragLegHandle(l, 'mid', [70, -40]);
  p = geomAt(legGeom(l), 0.5).p;
  near(p[0], 70, 0.1); near(p[1], -40, 0.1, 'link middle where dropped');
  const g = legGeom(l);
  near(Math.hypot(g.p0[0] - a.x, g.p0[1] - a.y), 24, 0.5); near(Math.hypot(g.p1[0] - b.x, g.p1[1] - b.y), 24, 0.5, 'ends on the edges');
});

test('dragging the middle handle leaves both ends where they are on their tensors', () => {
  settings.snap = false;
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 240, y: 48, shape: 'rect', w: 48, h: 144 });
  const l = addLink(a.id, b.id), o = addOpenLeg(a.id, 's');
  commit(); refreshAll();
  for (const [leg, to] of [[l, [100, -60]], [l, [140, 90]], [o, [40, 70]]]) {
    select(leg.id);
    const g0 = legGeom(legById(leg.id));
    dragLegHandle(legById(leg.id), 'mid', to);
    const g = legGeom(legById(leg.id)), mid = geomAt(g, 0.5).p;
    near(mid[0], to[0], 0.1); near(mid[1], to[1], 0.1, 'the middle where it was dragged');
    near(g.p0[0], g0.p0[0], 1e-6); near(g.p0[1], g0.p0[1], 1e-6, 'the first end stays on its edge');
    near(g.p1[0], g0.p1[0], 1e-6); near(g.p1[1], g0.p1[1], 1e-6, 'the other end stays too');
  }
});

test('dragging a straight link slides it sideways and keeps it straight', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 }), l = addLink(a.id, b.id);
  commit(); refreshAll();
  ok(!sel.has(l.id), 'not selected before');
  slideLeg(l, [72, 0], [80, 10]);
  eq(l.tan, null, 'still straight, the middle was not grabbed');
  const g = legGeom(l);
  near(g.p0[1], 10, 1e-6); near(g.p1[1], 10, 1e-6, 'moved across by 10, both ends alike');
  near(outlineDepth(a, g.p0), 0, 0.3); near(outlineDepth(b, g.p1), 0, 0.3, 'ends stay on the edges');
  ok(sel.has(l.id), 'and it is selected');
  undo(); eq(endOff(legById(l.id)), [24, 0], 'one undo step');
});

test('a curved link slides with the pointer, its ends along the edges, and keeps its curve', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: -144 });
  addLink(a.id, b.id); addLink(a.id, b.id); // straight ones next to it, as in a levelled pair
  const l = bendLink(addLink(a.id, b.id), 30), was = JSON.stringify([l.tan, l.hk]);
  refreshAll();
  for (const v of [[0, 10], [0, -10], [8, 6], [-7, -7]]) {
    const g0 = legGeom(l), m = geomAt(g0, 0.5).p;
    slideLeg(l, m, [m[0] + v[0], m[1] + v[1]]);
    const g = legGeom(l);
    [[g0.p0, g.p0], [g0.p1, g.p1]].forEach(([p, q], i) => ok((q[0] - p[0]) * v[0] + (q[1] - p[1]) * v[1] > 0, `end ${i + 1} goes along with ${v}`));
    eq(JSON.stringify([l.tan, l.hk]), was, 'same handles');
    near(outlineDepth(a, g.p0), 0, 0.3); near(outlineDepth(b, g.p1), 0, 0.3, 'ends slid along the edges');
    select();
  }
});

test('a curved link slides down an edge it leaves almost along, and in between the tensors it hangs under', () => {
  // from the side of a tall rectangle over to the upper left of a hand-drawn tensor, which it leaves nearly straight up
  const r = addTensor({ x: 0, y: 0, shape: 'rect', w: 48, h: 144 }), c = addHandTensor(Array.from({ length: 40 }, (_, i) => { const w = i / 20 * Math.PI; return [90 + 24 * Math.cos(w), 60 * Math.sin(w)]; }));
  const l = addLink(r.id, c.id || c), C = tensorById(l.b);
  legEndAt(l, 'a', [24, -36]); legEndAt(l, 'b', [69, -30]); Object.assign(l, handlesOf(legEnds(l).p0, [50, -50], [67, -50], legEnds(l).p1));
  refreshAll();
  const g0 = legGeom(l), m = geomAt(g0, 0.5).p;
  slideLeg(l, m, [m[0], m[1] + 24]);
  let g = legGeom(l);
  near(g.p0[1] - g0.p0[1], 24, 0.01, 'the end on the straight side: as far as the pointer'); near(g.p1[1] - g0.p1[1], 24, 1.5, 'the other one too');
  near(geomAt(g, 0.5).p[1] - m[1], 24, 2, 'and the middle'); near(outlineDepth(C, g.p1), 0, 0.01, 'on the edge');
  // hanging under two tensors
  for (const shape of ['circle', 'square']) for (const snap of [false, true]) {
    state = newState(); settings.snap = snap;
    const a = addTensor({ x: 0, y: 0, shape }), b = addTensor({ x: 120, y: 0, shape }), u = addLink(a.id, b.id), what = `${shape}, snap ${snap}`;
    legEndAt(u, 'a', [0, 24]); legEndAt(u, 'b', [120, 24]); u.tan = [[0, 1], [0, 1]]; refreshAll();
    const at = () => [endOff(u), endOff(u, 'b')], bottom = () => geomAt(legGeom(u), 0.5).p, slide = (dx, dy) => { const p = bottom(); slideLeg(u, p, [p[0] + dx, p[1] + dy]); };
    slide(0, 30); eq(at(), [[0, 24], [0, 24]], `${what}: pulled down, it stays`);
    slide(12, 0); near(at()[0][0], 12, 0.05); near(at()[1][0], 12, 0.05, `${what}: sideways, both ends alike`);
    slide(-12, 0); near(at()[0][0], 0, 1); undo(); undo();
    const y0 = bottom()[1], v = legById(u.id), end = side => endOff(v, side), mid = () => geomAt(legGeom(v), 0.5).p;
    slideLeg(v, mid(), [60, y0 - 36]);
    ok(end('a')[0] > 18 && end('b')[0] < -18, `${what}: pushed up, its ends come round to the sides that face each other`);
    near(end('a')[0], -end('b')[0], 0.05); near(end('a')[1], end('b')[1], 0.05, `${what}: both alike`);
    ok(mid()[1] < y0 - 15, `${what}: it moved up`);
    for (const [t, i] of [[a, 0], [b, 1]]) { const w = tensorById(t.id), e = i ? legGeom(v).p1 : legGeom(v).p0, p = [e[0] + 3 * v.tan[i][0], e[1] + 3 * v.tan[i][1]]; ok(outlineDepth(w, p) < -1, `${what}: leaves its tensor, not into it`); }
  }
});

test('a tensor moved with its link selected: the link keeps its angle, its other end sliding along the tensor that stays', () => {
  const T = addTensor({ x: 0, y: 0, shape: 'triangle' }), c = addTensor({ x: 0, y: 0 }), l = addLink(T.id, c.id);
  // out of the triangle's upper slanted side, square to it, as far as a circle's edge
  const side = tensorSides(T).find(s => s.n[1] < -0.3 && s.n[0] > 0), p = [0, 1].map(i => (side.p[i] + side.q[i]) / 2);
  const home = [p[0] + side.n[0] * 64, p[1] + side.n[1] * 64], along = side.u[0] > 0 ? side.u : side.u.map(v => -v);
  const place = () => { [c.x, c.y] = home; aimLink(l, [p[0] - side.n[0] * 6, p[1] - side.n[1] * 6], home); };
  const angle = () => { const g = legGeom(l); return angleOf([g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]]); };
  place(); const a0 = angle(), on0 = endOff(l, 'b'), len0 = legLen(l), at0 = endOff(l);
  const move = (v, ...ids) => { place(); select(...ids); holdMove(c, v)(); return legGeom(l); };
  let g = move([along[0] * 10, along[1] * 10], c.id, l.id);
  near(angle(), a0, 0.01, 'along the side: the same angle'); near(legLen(l), len0, 0.01, 'as long');
  near(g.p0[0] - p[0], along[0] * 10, 0.01); near(g.p0[1] - p[1], along[1] * 10, 0.01, 'its end slid along the side'); eq(endOff(l, 'b'), on0, 'and stayed on the circle');
  g = move([0, 12], c.id, l.id);
  near(angle(), a0, 0.01, 'down: the same angle'); near(legLen(l), len0 + 12 * side.n[1], 0.01, 'shorter'); near(outlineDepth(T, g.p0), 0, 0.01, 'on the edge');
  move([side.n[0] * 30, side.n[1] * 30], c.id, l.id);
  near(angle(), a0, 0.01); near(legLen(l), len0 + 30, 0.01, 'away: longer'); eq(endOff(l), at0, 'from the same place');
  g = move([200, 0], c.id, l.id);
  ok(Math.abs(angle() - a0) > 10, 'too far to the right: it tilts'); near(outlineDepth(T, g.p0), 0, 0.01); ok(g.p0[0] > p[0] + 10, 'from as far along as it got');
  g = move([0, 200], c.id, l.id);
  ok(Math.abs(angle() - a0) > 10, 'down past the triangle: it tilts'); near(outlineDepth(T, g.p0), 0, 0.01, 'from where the two met'); near(sideAt(T, g.p0).off, 0, 0.01);
  // there and back in one drag; one undo step
  place(); commit(); select(c.id, l.id); const q = toClient([c.x, c.y]), pt = v => [q[0] + v[0] * view.k, q[1] + v[1] * view.k];
  pointer('pointerdown', tensorEl(c.id), q); for (const v of [[0, 90], [200, 40], [0, 0]]) pointer('pointermove', svgEl, pt(v));
  near(angle(), a0, 0.01, 'back again: as it was'); eq(endOff(l), at0);
  pointer('pointermove', svgEl, pt([6, 3])); pointer('pointerup', svgEl, pt([6, 3])); undo(); eq(endOff(legById(l.id)), at0, 'one undo step');
});

test('moving with links selected: as ever without them or with both tensors; arrow keys and curved links too', () => {
  const a = addTensor({ x: 0, y: 0, shape: 'rect', w: 48, h: 144 }), b = addTensor({ x: 144, y: 0 }), l = addLink(a.id, b.id);
  const back = () => { b.x = 144; b.y = 0; a.x = 0; a.y = 0; aimLink(l, [0, 0], [144, 0]); };
  select(b.id); holdMove(b, [0, 30])(); eq([endOff(l), endOff(l, 'b')], [[24, 0], [-24, 0]], 'the tensor alone: both ends on their spots');
  back(); select(b.id, l.id); holdMove(b, [0, 30])(); eq([endOff(l), endOff(l, 'b')], [[24, 30], [-24, 0]], 'with the link: still level');
  back(); select(a.id, b.id, l.id); holdMove(b, [0, 30])(); eq([endOff(l), endOff(l, 'b')], [[24, 0], [-24, 0]], 'both tensors: all as one');
  back(); select(b.id, l.id); key('ArrowDown'); key('ArrowDown'); eq([b.y, endOff(l)], [2, [24, 2]], 'arrow keys');
  back(); legMiddleTo(l, [72, -40]); select(b.id, l.id); const was = JSON.stringify([l.tan, l.hk]), y0 = endOff(l)[1], far = endOff(l, 'b');
  holdMove(b, [0, 30])();
  near(endOff(l)[1], y0 + 30, 0.05, 'a curve: its other end goes along'); eq([endOff(l, 'b'), JSON.stringify([l.tan, l.hk])], [far, was], 'and keeps its shape');
});

test('an open leg slides along the tensor edge with the pointer and stays as long, whichever way it is dragged', () => {
  const t = addTensor({ x: 0, y: 0 }), o = addOpenLeg(t.id, 'n');
  refreshAll();
  slideLeg(o, [0, -36], [9, -30]);
  let g = legGeom(o);
  near(g.p0[0], 9, 1e-6); near(g.p1[0], 9, 1e-6, 'moved sideways, still pointing up');
  near(outlineDepth(t, g.p0), 0, 0.3, 'leaves from the edge');
  const long = l => { const q = legGeom(l); return Math.hypot(q.p1[0] - q.p0[0], q.p1[1] - q.p0[1]); };
  near(long(o), LEG_OUT, 1e-6, 'as long');
  const tri = addTensor({ x: 300, y: 0, shape: 'triangle' });
  for (const [dir, curved] of [['w'], ['s'], ['sw'], ['w', true]]) for (const snap of [false, true]) {
    settings.snap = snap;
    const l = addOpenLeg(tri.id, dir); if (curved) setLegHandle(l, 'b', [freeEnd(l)[0], 20]); refreshAll();
    const L = long(l), m = geomAt(legGeom(l), 0.5).p, v0 = norm(l.end), g0 = legGeom(l);
    slideLeg(l, m, [m[0] + 24 * v0[0], m[1] + 24 * v0[1]]); g = legGeom(l);
    near(long(l), L, 1e-3, dir + ': pulled out, as long'); near(g.p1[0], g0.p1[0], 1e-6); near(g.p1[1], g0.p1[1], 1e-6, 'it stays');
    slideLeg(l, m, [m[0] - 7, m[1] + 13]); near(long(l), L, 1e-3, dir + ': pulled to a side, as long');
    near(outlineDepth(tri, legGeom(l).p0), 0, 0.3, 'on the edge');
    state.legs = state.legs.filter(q => q !== l);
  }
});

test('a slid leg stays on its tensor, goes along the whole of its side, and snaps to half-lanes', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 }), l = addLink(a.id, b.id);
  refreshAll();
  slideLeg(l, [72, 0], [72, 200]);
  eq([endOff(l), endOff(l, 'b')], [[0, 24], [0, 24]], 'down to the lowest point of the circles, no farther');
  slideLeg(l, [72, 24], [72, 4]); near(endOff(l)[1], 4, 0.3, 'and back up');
  const l2 = legFrom(addLink(a.id, b.id), [0, 0]); settings.snap = true; refreshAll();
  slideLeg(l2, [72, 0], [72, 8]);
  near(endOff(l2)[1], LANE_GAP / 2, 1e-6, 'snapped to 6 pt');
  // a triangle is narrow in the middle, not at its flat side: legs there go up and down to its ends, in one drag or more
  for (const link of [false, true]) {
    const t = addTensor({ x: 0, y: 300, shape: 'triangle' }), far = addTensor({ x: -144, y: 300, shape: 'rect', w: 48, h: 144 });
    const q = link ? addLink(t.id, far.id) : addOpenLeg(t.id, 'w'), at = () => legGeom(q), x = link ? -75 : -51, L0 = at().p1[0];
    refreshAll();
    for (const [from, to, want] of [[0, 12, 12], [12, 18, 18], [18, 24, 24], [24, -24, -24], [-24, -12, -12]]) {
      slideLeg(q, [x, 300 + from], [x, 300 + to]);
      near(at().p0[1], 300 + want, 1.3, `${link ? 'link' : 'open leg'} ${from} → ${to}`); near(at().p1[1], at().p0[1], 1e-6, 'level');
      near(at().p0[0], -30, 0.3, 'on the flat side'); near(at().p1[0], L0, 0.3, 'as long');
    }
  }
  // right to the edge of every shape and size, with snapping on or off, either way; after saving (which rounds it) back to the middle
  for (const snap of [false, true]) for (const [shape, w, far] of [['circle', 48, 24], ['circle', 53, 26.5], ['circle', 400, 200], ['square', 48, 24], ['rect', 100, 24], ['triangle', 60, 30]]) for (const s of [1, -1]) {
    state = newState(); settings.snap = snap;
    const t = addTensor({ x: 0, y: 0, shape, w, h: 2 * far }), q = addOpenLeg(t.id, shape === 'triangle' ? 'w' : 'e'), L = legLen(q), x = geomAt(legGeom(q), 0.8).p[0], what = `${shape} ${w}, snap ${snap}, ${s}`;
    refreshAll(); slideLeg(q, [x, 0], [x, s * (far + 40)]);
    near(endOff(q)[1], s * far, shape === 'triangle' ? 1.5 : 0.01, what); near(outlineDepth(t, legGeom(q).p0), 0, 0.01, `${what}: on the edge`); near(legLen(q), L, 0.01, `${what}: as long`);
    loadDoc(saveDoc()); refreshAll();
    const o = state.legs[0], m = geomAt(legGeom(o), 0.8).p; slideLeg(o, m, [m[0], 0]); near(endOff(o)[1], 0, 0.1, `${what}: and back`);
  }
});

test('an open leg slid past a corner goes on round its tensor, pointing the same way and as long; a link stops there', () => {
  const press = l => { const m = geomAt(legGeom(l), 0.8).p; pointer('pointerdown', legBody(l), toClient(m)); return (x, y) => { pointer('pointermove', svgEl, toClient([m[0] + x, m[1] + y])); return endOff(l); }; };
  const drop = () => pointer('pointerup', svgEl, [0, 0]), is = (p, q, tol, msg) => { near(p[0], q[0], tol, msg); near(p[1], q[1], tol, msg); };
  for (const snap of [false, true]) for (const shape of ['square', 'circle']) {
    state = newState(); settings.snap = snap; const m = `${shape}, snap ${snap}: `, round = shape === 'circle';
    const t = addTensor({ x: 0, y: 0, shape }), l = addOpenLeg(t.id, 'e'), end = l.end.map(r2); refreshAll();
    let go = press(l); const corner = go(0, -40);
    near(corner[1], -24, 0.01, m + 'up to the corner'); is(go(-4, -40), corner, 0.01, m + 'resting there a little');
    let p = go(round ? -40 : -30, -30); ok(p[0] < 0 && p[1] < -10, m + `on along the top: ${p}`); near(outlineDepth(t, legGeom(l).p0), 0, 0.01, m + 'on the edge');
    is(go(-60, 0), [-24, 0], round ? 2 : 0.01, m + 'the other side'); p = go(-40, 40); ok(p[0] < 0 && p[1] > 10, m + `and the bottom: ${p}`);
    eq(l.end.map(r2), end, m + 'the same way, as long');
    is(go(0, 12), [round ? Math.sqrt(24 * 24 - 144) : 24, 12], 0.3, m + 'back on its own side'); go(-60, 0); is(endOff(l), [24, 0], 0.01, m + 'not through the tensor'); go(-40, -40); go(-60, 0); drop();
    // picked up there again: on round, and back to where it was
    commit(); refreshAll(); is(endOff(l), [-24, 0], 2, m + 'left there');
    go = press(l); go(20, -40); is(go(60, 0), [24, 0], 2, m + 'round and back'); drop(); eq(l.end.map(r2), end, m + 'still the same way');
  }
  settings.snap = false; state = newState();
  const a = addTensor({ x: 0, y: 0, shape: 'square' }), k = addLink(a.id, addTensor({ x: 144, y: 0, shape: 'square' }).id); refreshAll();
  const go = press(k); go(0, -40); is(go(-40, -40), [16.32, -24], 0.1, 'a link stops at the corner'); drop();
});

test('a slid link catches where either of its ends is level with another leg or straight across from it; ⌘ lets go', () => {
  Object.assign(settings, { snap: true, snapObjects: true });
  const a = addTensor({ x: 0, y: 0, shape: 'square' }), b = addTensor({ x: 144, y: 0, shape: 'square' }), l = addLink(a.id, b.id), o = addOpenLeg(b.id, 'e');
  legEndAt(o, 'a', [168, 9]); freeEndAt(o, [210, 9]); commit(); refreshAll();
  const to = (y, mods) => { const m = geomAt(legGeom(l), 0.5).p; canvasDrag(legBody(l), toClient(m), toClient([m[0], y]), mods); return [legGeom(l).p0[1], legGeom(l).p1[1]].map(r2); };
  eq(to(10), [9, 9], 'level with the leg on the far side'); eq(to(-10), [-9, -9], 'straight across from it'); eq(to(-17), [-18, -18], 'else 6 pt steps'); eq(to(10, { metaKey: true }), [10, 10], '⌘: with the pointer');
});
