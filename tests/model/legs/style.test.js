'use strict';
/* ---------- leg style (Copy / Paste style) ---------- */
/* a link from a circle to a square, pinned off the centre line on both, curved by hand, restyled */
const pair = (x, y, opts = {}) => [addTensor({ x, y }), addTensor({ shape: 'square', x: x + 192, y, ...opts })];
const styledLink = () => {
  const [a, b] = pair(0, 1000), s = addLink(a.id, b.id);
  const pin = edgePoint(a, [Math.cos(-Math.PI / 6), Math.sin(-Math.PI / 6)]); legEndAt(s, 'a', pin); legEndAt(s, 'b', [b.x - 24, b.y - 8]); // as dragging puts them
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
  const [g, h] = pair(600, 1000, { rot: 90, x: 600, y: 1384 }), t3 = addLink(g.id, h.id);
  applyLegStyle(t3, st);
  const rel = q => JSON.stringify({ ...q, u: null, chordEnds: null }, (k, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);
  eq(rel(legStyle(t3)), rel(st), 'turned 90° and twice as long: the same style');
  ok(Math.abs(legGeom(t3).p1[1] - (h.y - 24)) < 0.01, 'the end on the square\'s side facing the circle');
});

test('an open leg’s style on another open leg: the same leg, length, direction and curve too', () => {
  const a = addTensor({ x: 0, y: 0 }), q = addTensor({ shape: 'square', x: 400, y: 0 }), big = addTensor({ x: 800, y: 0, w: 96, h: 96 });
  const kinds = { // straight, beside the centre, pinned on the edge, curved with both handles
    plain: l => { l.end = [30, 80]; }, lane: l => { l.end = [0, 90]; legFrom(l, [12, 0]); }, edge: l => { legEndAt(l, 'a', [24, -8]); freeEndAt(l, [90, -60]); },
    curved: l => { l.end = [100, 20]; setLegHandle(l, 'a', [40, -60]); setLegHandle(l, 'b', [120, 70]); }
  };
  for (const [kind, make] of Object.entries(kinds)) {
    const s = addOpenLeg(a.id, 'n', { color: TOMATO }); make(s);
    const same = addOpenLeg(a.id, 'w'), st = legStyle(s), P = legPoints(s), out = l => { const g = legGeom(l); return [g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]]; };
    applyLegStyle(same, st); samePoints(legPoints(same), P, [0, 0], `${kind}: on the same tensor, the same leg`);
    const shape = l => [l.atA, l.end, l.tan, l.hk, l.mid].map(v => v && v.flat().map(r2));
    eq([shape(same), same.color], [shape(s), TOMATO], `${kind}: stored the same`);
    if (same.mid) ok(same.mid !== s.mid && same.mid[0] !== s.mid[0], 'its own copy');
    applyLegStyle(s, st); samePoints(legPoints(s), P, [0, 0], `${kind}: onto itself nothing changes`);
    for (const t of [q, big]) { // other shapes and sizes: as long from the edge, the same way
      const l = addOpenLeg(t.id, 'w'); applyLegStyle(l, st);
      near(out(l)[0], out(s)[0], 1e-6, kind); near(out(l)[1], out(s)[1], 1e-6, `${kind}: as long, the same way`);
      near(outlineDepth(t, legGeom(l).p0), 0, 0.01, `${kind}: from the edge`);
    }
  }
});

test('a link’s style on an open leg keeps its direction and length; a loop takes the look only', () => {
  const st = legStyle(styledLink());
  const k = addTensor({ x: 900, y: 1000 }), o = addOpenLeg(k.id, 'e'), end0 = o.end.slice(), len0 = legLen(o);
  applyLegStyle(o, st);
  near(angleOf(o.end), angleOf(end0), 0.01, 'open leg: same direction'); near(legLen(o), len0, 0.01, 'and length from the edge');
  eq(o.color, TOMATO, 'and the look');
  // whichever way the link runs, and whether it was curved by hand or by connecting two legs: the curve bulges to the same
  // side on the page; on an open leg running as the link does it is the same curve
  const corner = l => { legEndAt(l, 'a', [0, 1976]); legEndAt(l, 'b', [56, 1952]); }; // out of the top, into the left
  const shapes = { hand: l => { corner(l); legMiddleTo(l, [20, 1955]); }, joined: l => { corner(l); l.tan = [[0, -1], [-1, 0]]; }, bent: l => bendLink(l, -20) };
  for (const [name, shape] of Object.entries(shapes)) {
    const p = addTensor({ x: 0, y: 2000 }), q = addTensor({ x: 80, y: 1952 }), z = addTensor({ x: 400, y: 2000 }), l = addLink(p.id, q.id);
    shape(l);
    const P = legPoints(l), G = legGeom(l), back = deepClone(l), r = addOpenLeg(z.id, 'e');
    Object.assign(back, { a: l.b, b: l.a, atA: l.atB, atB: l.atA, tan: l.tan && [l.tan[1], l.tan[0]], hk: l.hk && [l.hk[1], l.hk[0]], mid: l.mid && l.mid.slice().reverse() });
    samePoints(legPoints(back).reverse(), P, [0, 0], name + ': the same link the other way round');
    for (const from of [l, back]) {
      legEndAt(r, 'a', [G.p0[0] + 400, G.p0[1]]); freeEndAt(r, [G.p1[0] + 400, G.p1[1]]); clearCurve(r);
      applyLegStyle(r, legStyle(from));
      samePoints(legPoints(r), P, [400, 0], `${name}, on an open leg: the same curve`);
      const m = legPoints(r)[2], g = legGeom(r), side = (g.p1[0] - g.p0[0]) * (m[1] - g.p0[1]) - (g.p1[1] - g.p0[1]) * (m[0] - g.p0[0]);
      ok(side < -50, `${name}: bulging up`);
    }
    const w = addLink(q.id, p.id); applyLegStyle(w, legStyle(r)); // an open leg's style on a link running the other way
    const m = legPoints(w)[2], g = legGeom(w); ok((g.p0[0] - g.p1[0]) * (m[1] - g.p1[1]) - (g.p0[1] - g.p1[1]) * (m[0] - g.p1[0]) < -50, name + ', back on a link: bulging up');
  }
  const m = addTensor({ x: 1200, y: 1000 }), loop = contractTogether(addOpenLeg(m.id, 'n').id, addOpenLeg(m.id, 'e').id), L0 = legPoints(loop);
  applyLegStyle(loop, st);
  ok(isLoop(loop) && loop.color === TOMATO, 'a loop takes the look'); samePoints(legPoints(loop), L0, [0, 0], 'but keeps its shape');
});
