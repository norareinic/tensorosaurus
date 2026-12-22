'use strict';
/* ---------- Joining and cutting legs, and putting tensors on them ---------- */
/* a new tensor on a link, in its middle or (at: a point, e.g. double-clicked) at the nearest point of the link, kept
   far enough from both ends that it does not sit on their tensors */
function splitLink(lid, shape = 'circle', at = null) {
  const l = legById(lid);
  if (!l || !l.b) return null;
  const g = legGeom(l);
  const m = geomAt(g, at ? linkSpot(l, g, at, shape) : 0.5).p;
  const A = tensorById(l.a);
  const props = { x: m[0], y: m[1], shape };
  if (shape === 'circle' || shape === 'square') props.fill = A && !isDot(A) ? A.fill : settings.newFill;
  const t = addTensor(props);
  insertOnLink(l, t);
  return t;
}
function linkSpot(l, g, at, shape) {
  const def = getShapeDef(shape), clear = Math.max(def.w, def.h) / 2 + GRID / 2;
  const ok = t => { const q = geomAt(g, t).p; return Math.min(Math.hypot(q[0] - g.p0[0], q[1] - g.p0[1]), Math.hypot(q[0] - g.p1[0], q[1] - g.p1[1])) >= clear; };
  let t = projectOnLeg(l, at);
  if (!ok(0.5)) return 0.5; // too short: the middle
  while (!ok(t)) t += t < 0.5 ? 0.01 : -0.01;
  return t;
}
/* move an existing tensor to the middle of a link (not one of its own) and put it in between: A → t → B */
function putOnLink(tid, lid) {
  const t = tensorById(tid), l = legById(lid);
  if (!t || !l || !l.b || l.a === tid || l.b === tid) return null;
  const m = geomAt(legGeom(l), 0.5).p;
  t.x = m[0]; t.y = m[1];
  insertOnLink(l, t);
  return t;
}

/* ---------- tensors put on the legs they lie on, where they are (Put tensor on link with an overlap) ---------- */
/* how leg l runs through tensor t (not one of its own): its geometry g, where it goes in
   (tin) and out (tout, null when an open leg ends inside); null when it does not, starts inside, or is a link whose
   other tensor sits in t */
const THROUGH_STEPS = 200;
function legThrough(l, t) {
  if (!l || !t || isLoop(l) || l.a === t.id || l.b === t.id) return null;
  const g = legGeom(l);
  if (!g) return null;
  // inside by the outline the edge points come from (so a cut end pinned there is exactly on the leg)
  const inside = s => outlineDepth(t, geomAt(g, s).p) > 0;
  const edge = (lo, hi) => { const want = inside(hi); for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (inside(m) === want) hi = m; else lo = m; } return (lo + hi) / 2; };
  if (inside(0)) return null;
  let tin = null, tout = null;
  for (let i = 1; i <= THROUGH_STEPS; i++) {
    const s = i / THROUGH_STEPS;
    if (tin === null) { if (inside(s)) tin = edge((i - 1) / THROUGH_STEPS, s); } else if (!inside(s)) { tout = edge((i - 1) / THROUGH_STEPS, s); break; }
  }
  if (tin === null || (tout === null && l.b)) return null;
  return { g, tin, tout };
}
/* the selected tensors that lie on selected legs, as { l, t, r }, r from legThrough. That is slow, so only tensors whose
   bounding box meets the leg's are looked at (the leg's: round its control points, so its curve stays inside) */
function legsThrough(tids, lids) {
  const out = [], ts = tids.map(tensorById).filter(Boolean).map(t => ({ t, box: tensorBox(t) }));
  for (const l of lids.map(legById)) {
    const g = l && legGeom(l);
    if (!g) continue;
    const pts = legCubics(g).flat(), [xs, ys] = [0, 1].map(i => pts.map(p => p[i]));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    for (const { t, box: b } of ts) {
      const r = b.x1 >= x0 && b.x0 <= x1 && b.y1 >= y0 && b.y0 <= y1 && legThrough(l, t);
      if (r) out.push({ l, t, r });
    }
  }
  return out;
}
/* put the tensors on the legs they lie on, where they are: each leg is cut where it goes into and out of the
   tensor, the pieces keeping its path exactly (their ends on the edges there; a curve's pieces as hand-set handles)
   and its style. A link gives two links without labels (two new indices, as putOnLink); an open leg a link to the
   tensor and, unless it ends inside, an open leg on from the tensor to its free end with its label. Pieces running
   through another of the tensors are cut again. Returns the tensors put on legs */
function putOnLegsHere(tids, lids) {
  const legs = new Set(lids), used = new Set();
  for (const lid of legs) { // the pieces too, added on the way
    const [hit] = legsThrough(tids, [lid]);
    if (!hit) continue;
    used.add(hit.t);
    for (const q of cutThrough(hit.l, hit.t, hit.r)) legs.add(q.id);
  }
  return [...used];
}
function cutThrough(l, t, { g, tin, tout }) {
  const A = tensorById(l.a), Bt = l.b && tensorById(l.b), style = { color: l.color, sw: l.sw, dash: l.dash };
  // a piece of a curve: hand-set handles
  const shape = q => g.k ? q.shape : {};
  const out = [], q1 = legPiece(g, 0, tin);
  out.push(addLink(A.id, t.id, Object.assign({ atA: l.atA.slice(), atB: spotOf(t, q1.p1) }, style, shape(q1))));
  if (tout !== null) {
    const q2 = legPiece(g, tout, 1), atA = spotOf(t, q2.p0);
    if (l.b) out.push(addLink(t.id, Bt.id, Object.assign({ atA, atB: l.atB.slice() }, style, shape(q2))));
    else {
      const o = addOpenLeg(t.id, [1, 0], Object.assign({ atA, end: [q2.p1[0] - q2.p0[0], q2.p1[1] - q2.p0[1]] }, style, shape(q2)));
      o.label = deepClone(l.label);
      out.push(o);
    }
  }
  state.legs = state.legs.filter(x => x.id !== l.id);
  return out;
}
/* replace link l by two links through tensor t, which sits on it: they keep its path (cutThrough) and style but not its
   label, as they are two new indices. A link too short to be cut: two straight links */
function insertOnLink(l, t) {
  const r = legThrough(l, t);
  if (r) { cutThrough(l, t, r); return; }
  const style = { color: l.color, sw: l.sw, dash: l.dash };
  addLink(l.a, t.id, Object.assign({ atA: l.atA.slice() }, style));
  addLink(t.id, l.b, Object.assign({ atB: l.atB.slice() }, style));
  state.legs = state.legs.filter(x => x.id !== l.id);
}
/* put a new tensor on an open leg: it goes along the leg, one link length (48 pt edge to edge) past the tensor,
   linked to it; an open leg carries on from it in the same direction, with the old leg's style and label */
function splitOpenLeg(lid, shape = 'circle', at = null) {
  const l = legById(lid);
  if (!l || l.b) return null;
  const A = tensorById(l.a), g = legGeom(l);
  if (!A || !g) return null;
  const d = norm([g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]]);
  const def = getShapeDef(shape), rA = Math.hypot(g.p0[0] - A.x, g.p0[1] - A.y), rT = Math.min(def.w, def.h) / 2;
  // at a double-clicked point: that far along the leg, but at least a short link (GRID) away from its tensor
  const s = at ? Math.max((at[0] - A.x) * d[0] + (at[1] - A.y) * d[1], rA + GRID + rT) : rA + 2 * GRID + rT;
  let x = A.x + d[0] * s, y = A.y + d[1] * s;
  if (settings.snap) { x = snapV(x); y = snapV(y); }
  const props = { x, y, shape };
  if (shape === 'circle' || shape === 'square') props.fill = !isDot(A) ? A.fill : settings.newFill;
  const t = addTensor(props);
  const style = { color: l.color, sw: l.sw, dash: l.dash };
  aimLink(addLink(A.id, t.id, style), aimPoint(l, 'a'), [t.x, t.y]);
  const o = addOpenLeg(t.id, d, style);
  o.label = deepClone(l.label);
  state.legs = state.legs.filter(q => q.id !== lid);
  return t;
}

/* the pairs of open legs whose free ends touch (within LEG_TOUCH pt), one of the two or its tensor in ids (a Set). An end
   with more than one other near is in no pair: it is not clear which to take */
const LEG_TOUCH = 10;
function touchingLegs(ids) { // from left to right, each compared only with those less than LEG_TOUCH further on: the sidebar asks at every redraw
  const T = new Map(state.tensors.map(t => [t.id, t])), chosen = o => ids.has(o.l.id) || ids.has(o.l.a);
  const open = state.legs.filter(l => !l.b).map(l => { const p = spotPoint(T.get(l.a), l.atA); return { l, x: p[0] + l.end[0], y: p[1] + l.end[1], near: [] }; }).sort((o, q) => o.x - q.x);
  open.forEach((o, i) => {
    for (let j = i + 1; j < open.length && open[j].x - o.x <= LEG_TOUCH; j++) {
      const q = open[j];
      if (Math.hypot(q.x - o.x, q.y - o.y) <= LEG_TOUCH) { o.near.push(q); q.near.push(o); }
    }
  });
  return open.flatMap((o, i) => { const [q] = o.near; return o.near.length === 1 && q.near.length === 1 && open.indexOf(q, i) > i && (chosen(o) || chosen(q)) ? [[o.l, q.l]] : []; });
}
function contractTogether(l1id, l2id) {
  const l1 = legById(l1id), l2 = legById(l2id);
  if (!l1 || !l2 || l1 === l2 || l1.b || l2.b) return null;
  // the new link starts exactly where the two legs left their tensors, and leaves each one the way its leg did
  // (a curve, tan); only legs on one line give a straight link. A hand-set handle (hk) keeps its length too
  const g1 = legGeom(l1), g2 = legGeom(l2);
  const dA = geomAt(g1, 0).d, dB = geomAt(g2, 0).d, u = norm([g2.p0[0] - g1.p0[0], g2.p0[1] - g1.p0[1]]);
  const loop = l1.a === l2.a, byHand = [l1, l2].map(l => !!l.hk);
  const facing = !loop && !byHand.includes(true) && dA[0] * u[0] + dA[1] * u[1] > 1 - 1e-6 && -(dB[0] * u[0] + dB[1] * u[1]) > 1 - 1e-6; // both along the line (to 0.1°)
  const tan = loop ? loopTan(l1, l2, dA, dB).map((d, i) => (byHand[i] ? [dA, dB][i] : d)) : facing ? null : [dA, dB];
  const n = addLink(l1.a, l2.a, { atA: l1.atA.slice(), atB: l2.atA.slice(), tan, color: l1.color, sw: l1.sw, dash: l1.dash });
  if (byHand.includes(true)) { // the other leg's handle: as long as it would be anyway
    const g = legGeom(n), usual = [[g.k[0], g.p0], [g.k[1], g.p1]].map(([k, p]) => Math.hypot(k[0] - p[0], k[1] - p[1]));
    n.hk = [l1, l2].map((l, i) => (byHand[i] ? l.hk[0] : usual[i]));
  }
  // a new index: the new link starts without the legs' labels
  state.legs = state.legs.filter(x => x.id !== l1id && x.id !== l2id);
  return n;
}
/* an open leg becomes a link to tensor tid, leaving its own tensor the way it did: straight on when it points at the other
   one (legFaces), else curved, as two legs joined (curveToTensor). end: the leg's end offset before it was dragged there;
   null: it had no direction of its own (just drawn, or taken off another tensor). Then, or when it points away from the
   tensor, the link is straight, where the leg was dropped (straightLink). from: the point in its tensor it was drawn
   from, or its link came from (default: aimPoint) */
function contractViaLeg(lid, tid, end, from = null) {
  const l = legById(lid), t = tensorById(tid);
  if (!l || l.b || l.a === tid || !t) return null;
  const q1 = legEnds(l).p1;
  if (end) l.end = end.slice();
  const q0 = from || aimPoint(l, 'a');
  const d = end === null ? null : geomAt(legGeom(l), 0).d, along = d && !l.hk && legFaces(q0, d, t);
  const away = d && Math.abs(angleFrom(d, [t.x - q0[0], t.y - q0[1]])) > 0.75 * Math.PI + 1e-6;
  const n = d && !along && !away && curveToTensor(l, t) ||
    straightLink(addLink(l.a, tid, { atA: l.atA.slice(), color: l.color, sw: l.sw, dash: l.dash }), [q0, q1], along ? d : null);
  if (l.label.text) n.label = Object.assign(deepClone(l.label), { t: 0.5 });
  state.legs = state.legs.filter(x => x.id !== lid);
  return n;
}
/* several open legs to one tensor, each as contractViaLeg places it. The nearest first: the further ones then go round them */
function contractViaLegs(lids, tid) {
  const t = tensorById(tid), far = l => { const { p0 } = legEnds(l); return Math.hypot(p0[0] - t.x, p0[1] - t.y); };
  return lids.map(legById).map(l => [l, far(l)]).sort((x, y) => x[1] - y[1]).map(([l]) => contractViaLeg(l.id, tid)).filter(Boolean);
}
/* does a leg aimed from q along d run straight into tensor t? On a round one at most half-way out from its centre */
function legFaces(q, d, t) {
  const v = [t.x - q[0], t.y - q[1]], off = Math.abs(d[0] * v[1] - d[1] * v[0]);
  return d[0] * v[0] + d[1] * v[1] > 0 && !!aimOnLine(t, q, d) && (tensorSides(t).length > 0 || off <= Math.min(t.w, t.h) / 4);
}
/* open leg l joined (contractTogether) with a new open leg on tensor t, clear of the legs there: on the side of t that
   gives the gentlest curve. null when every one would run through l's tensor or t */
function curveToTensor(l, t) {
  const sides = tensorSides(t).map(s => s.n), before = state.legs;
  const dirs = sides.length ? sides : [0, 90, 180, 270].map(a => turnRad([1, 0], (a + (t.rot || 0)) * Math.PI / 180));
  let best = null, least = Infinity;
  for (const d of dirs) {
    state.legs = before.slice();
    const n = contractTogether(l.id, addLegsDir([t.id], d)[0].id), turn = curveTurn(n);
    if (turn < least - 1e-6) { best = n; least = turn; }
  }
  state.legs = best ? [...before.filter(x => x !== l), best] : before;
  return best;
}
/* how sharply a link turns: its curvature squared along it times its length (the same at any size; an arc: its angle
   squared). Infinity when it runs through one of its own tensors */
function curveTurn(l) {
  const N = 48, g = legGeom(l), ts = [tensorById(l.a), tensorById(l.b)], P = Array.from({ length: N + 1 }, (_, i) => geomAt(g, i / N));
  if (P.slice(1, -1).some(({ p }) => ts.some(t => outlineDepth(t, p) > 1))) return Infinity;
  let len = 0, sum = 0;
  for (let i = 1; i <= N; i++) {
    const ds = Math.hypot(P[i].p[0] - P[i - 1].p[0], P[i].p[1] - P[i - 1].p[1]), a = angleFrom(P[i - 1].d, P[i].d);
    len += ds; sum += a * a / Math.max(ds, 1e-6);
  }
  return sum * len;
}
/* contraction legs from tensor to tensor, in the given order (the order they were selected) */
function connectChain(tids) {
  const ts = tids.map(tensorById).filter(Boolean);
  const made = [];
  for (let i = 0; i + 1 < ts.length; i++) made.push(straightLink(addLink(ts[i].id, ts[i + 1].id)));
  return made;
}
/* take one end of a link (or loop) off its tensor: 'a' or 'b'. It becomes an open leg of the tensor at its other end,
   its free end where the taken end was, straight or (keep) shaped as it was; it keeps its style and label. An open leg
   stays as it is. */
function detachLegEnd(lid, which, keep = false) {
  const l = legById(lid);
  return l && l.b ? takeOff(l, which, keep) : l;
}
/* the same for link l itself, which may also be a copy that is not in the drawing (fragmentOf) */
function takeOff(l, which, keep) {
  const curved = keep && !!l.tan, { p0, p1 } = legEnds(l), [at, free] = which === 'a' ? [p1, p0] : [p0, p1];
  if (curved) toHandles(l); // drawn the same without its other tensor
  if (which === 'a') {
    [l.a, l.b] = [l.b, l.a]; [l.atA, l.atB] = [l.atB, l.atA];
    if (curved) { l.tan.reverse(); l.hk.reverse(); if (l.mid) l.mid.reverse(); }
  }
  l.b = null; l.atB = null;
  if (!curved) clearCurve(l);
  l.end = [free[0] - at[0], free[1] - at[1]];
  if (Math.hypot(l.end[0], l.end[1]) < 1) l.end = [0, -LEG_OUT];
  if (l.label.text) l.label.t = newLegLabel(true).t;
  return l;
}
/* cut links: each becomes two open legs, one on each tensor, pointing where the link went */
function cutLinks(ids) {
  const made = [];
  for (const id of ids) {
    const l = legById(id);
    if (!l || !l.b) continue;
    const g = legGeom(l);
    let total = 0, prev = g.p0; // length along the leg
    for (let i = 1; i <= 16; i++) { const p = geomAt(g, i / 16).p; total += Math.hypot(p[0] - prev[0], p[1] - prev[1]); prev = p; }
    const len = Math.min(LEG_OUT, Math.max(2, total / 2 - 4)); // stubs, with a gap of 8 pt or more where the cut was
    const [oa, ob] = ['a', 'b'].map(side => {
      const d = endDir(l, side, g), at = side === 'a' ? l.atA : l.atB;
      return addOpenLeg(l[side], d, { atA: at.slice(), end: [d[0] * len, d[1] * len], color: l.color, sw: l.sw, dash: l.dash });
    });
    if (l.label.text) for (const o of [oa, ob]) Object.assign(o.label, deepClone(l.label), { t: newLegLabel(true).t }); // both keep the index name
    state.legs = state.legs.filter(x => x !== l);
    made.push(oa, ob);
  }
  return made;
}
/* do open legs l and q of two tensors lie on one line, each with its free end on the other one? They look like one link */
function looksLinked(l, q) {
  if (l.b || q.b || l.a === q.a || l.hk || q.hk) return false;
  const g = legGeom(l), h = legGeom(q), d = norm([g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]]), e = norm([h.p1[0] - h.p0[0], h.p1[1] - h.p0[1]]);
  return d[0] * e[0] + d[1] * e[1] < -0.99 && segDist(g.p1, h.p0, h.p1) < 2 && segDist(h.p1, g.p0, g.p1) < 2;
}
