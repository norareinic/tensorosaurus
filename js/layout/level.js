'use strict';
/* ---------- Levelling: straight legs in tidy, non-overlapping lanes; new links clear of tensors and other links ---------- */
const LANE_GAP = 12; // distance between side-by-side legs, pt
/* does v point right, or when steeper than 45° down? Lanes of open legs count that way on every side of a tensor, so
   legs added above and below, or left and right, sit opposite each other */
const rightOrDown = v => v[Math.abs(v[0]) + 1e-6 >= Math.abs(v[1]) ? 0 : 1] > 0;
/* the free place nearest to want between lo and hi: in half-lane steps from it, LANE_GAP from the taken ones; where there
   is no room for that, as far from them as it gets (the middle of the widest gap, or an end) */
function freeLane(want, taken, lo, hi) {
  const gap = c => Math.min(...taken.map(o => Math.abs(o - c))), st = LANE_GAP / 2;
  for (let k = 0; k <= 2 * Math.ceil((hi - lo) / st) + 2; k++) {
    const c = want + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * st; // want, +1, −1, +2, −2 … steps
    if (c >= lo - 1e-6 && c <= hi + 1e-6 && gap(c) >= LANE_GAP - 1e-6) return c;
  }
  const by = taken.slice().sort((a, b) => a - b);
  return [hi, lo, ...by.slice(1).map((o, i) => (o + by[i]) / 2).filter(c => c > lo && c < hi)]
    .reduce((a, b) => (gap(b) > gap(a) + 1e-6 || (gap(b) > gap(a) - 1e-6 && Math.abs(b - want) < Math.abs(a - want) - 1e-6) ? b : a));
}
/* new offsets for lines now at `want`, within ±lim, at least LANE_GAP from the `occupied` ones and each other (closer
   only when there is no room): evenly around the middle when nothing else is there, else snug against what is there */
function pickLanes(want, occupied, lim = Infinity) {
  const idx = want.map((_, i) => i);
  const out = [];
  if (!occupied.length) {
    const gap = Math.min(LANE_GAP, 2 * lim / Math.max(1, want.length - 1));
    idx.sort((i, j) => want[i] - want[j]).forEach((i, r) => { out[i] = (r - (want.length - 1) / 2) * gap; });
    return out;
  }
  const taken = occupied.slice();
  idx.sort((i, j) => Math.abs(want[i]) - Math.abs(want[j]));
  for (const i of idx) {
    // the free lane closest to the legs already there, on the side this leg is on now (in the middle: on either)
    const free = side => {
      let k = 0;
      while (taken.some(o => Math.abs(o - side * k * LANE_GAP / 2) < LANE_GAP - 1e-6)) k++;
      return side * k * LANE_GAP / 2;
    };
    const lanes = (Math.abs(want[i]) < 1e-6 ? [1, -1] : [Math.sign(want[i])]).map(free);
    out[i] = lanes.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
    if (Math.abs(out[i]) > lim) out[i] = freeLane(clamp(want[i], -lim, lim), taken, -lim, lim);
    taken.push(out[i]);
  }
  return out;
}
const angleOf = v => Math.atan2(v[1], v[0]) * 180 / Math.PI;
/* where a link can leave tensor t at a right angle to its edge: a round tensor anywhere from its centre ('round');
   a straight side straight out of it ('side'); a corner (the rounded meeting of two sides, a triangle's tip) in any
   direction between its two sides' outward normals ('corner', from a point just inside it).
   A triangle or a corner tensor also leaves from its centre as a round tensor does, through a slanted side, and of its
   corners only from its tip or right angle; a link to tensor `to` leaves a flat side level with the centre (mid) when
   no leg to elsewhere leaves it */
const TRIANGLES = { triangle: { flat: [2], tip: 0 }, corner: { flat: [1, 2], tip: 1 } }; // their flat sides; the side before the tip
function emitters(t, to) {
  const sides = tensorSides(t), centre = { kind: 'round', c: [t.x, t.y] }, tri = TRIANGLES[t.shape];
  if (!sides.length) return [centre];
  const out = sides.map(sd => ({ kind: 'side', sd }));
  if (tri) {
    for (const flat of tri.flat.map(i => out[i])) if (!legsOnSide(t, flat.sd, q => q.a === to.id || q.b === to.id).length) flat.mid = [t.x, t.y];
    out.push(centre);
  }
  sides.forEach((s1, i) => {
    if (tri && i !== tri.tip) return;
    const s2 = sides[(i + 1) % sides.length], den = s1.u[0] * s2.u[1] - s1.u[1] * s2.u[0];
    if (Math.abs(den) < 1e-9) return;
    const w = [s2.p[0] - s1.q[0], s2.p[1] - s1.q[1]], k = (w[0] * s2.u[1] - w[1] * s2.u[0]) / den;
    const V = [s1.q[0] + s1.u[0] * k, s1.q[1] + s1.u[1] * k]; // where the two sides' lines meet
    const bis = norm([-(s1.n[0] + s2.n[0]), -(s1.n[1] + s2.n[1])]), r = Math.hypot(w[0], w[1]) + 3;
    const c = [V[0] + bis[0] * r, V[1] + bis[1] * r];
    if (outlineDepth(t, c) >= 1) out.push({ kind: 'corner', c, n1: s1.n, n2: s2.n });
  });
  return out;
}
/* is direction d strictly inside a corner's range (between its two normals, not along either: that is a side's) */
function inCorner(e, d) {
  const ang = (v, w) => Math.acos(clamp(v[0] * w[0] + v[1] * w[1], -1, 1));
  const a1 = ang(d, e.n1), a2 = ang(d, e.n2), span = ang(e.n1, e.n2), tol = Math.PI / 180;
  return a1 > tol && a2 > tol && a1 + a2 <= span + 1e-6;
}
/* the line a link takes leaving emitter ea of tensor ta and eb of tb at a right angle to both, or null:
   { qa, qb, u } with qa / qb the aim points (inside the tensors) and u the sideways direction for lanes;
   place(off) gives the aim points of a lane off to the side */
function emitterLine(ta, ea, tb, eb, mid) {
  const dot = (v, w) => v[0] * w[0] + v[1] * w[1], sub = (v, w) => [v[0] - w[0], v[1] - w[1]];
  const flip = r => r && { u: r.u, place: off => { const [x, y] = r.place(off); return [y, x]; } };
  const pointOf = e => e.kind === 'round' || e.kind === 'corner' ? e.c : null;
  if (ea.kind === 'side' && eb.kind !== 'side') return flip(emitterLine(tb, eb, ta, ea, mid));
  if (ea.kind === 'side' && eb.kind === 'side') {
    const sa = ea.sd, sb = eb.sd;
    if (Math.abs(dot(sa.n, sb.n) + 1) > 1e-3 || dot(sub(sb.p, sa.p), sa.n) < 1) return null; // not facing
    const u = sa.u, b0 = dot(sub(sb.p, sa.p), u), b1 = dot(sub(sb.q, sa.p), u);
    const lo = Math.max(0, Math.min(b0, b1)), hi = Math.min(sa.len, Math.max(b0, b1));
    if (lo > hi) return null; // they do not overlap
    const m = ea.mid || eb.mid, sm = m && dot(sub(m, sa.p), u), atMid = m && sm >= lo && sm <= hi;
    let s = atMid ? sm : clamp(dot(sub(m || mid, sa.p), u), lo, hi);
    if (settings.snap && !atMid) { const t = snapSideS(ta, sa, s); if (t >= lo - 1e-6 && t <= hi + 1e-6) s = t; }
    return { u, place: off => {
      const sA = clamp(s + off, 0, sa.len), P = [sa.p[0] + u[0] * sA, sa.p[1] + u[1] * sA];
      return [sideAim(ta, sa, sA), sideAim(tb, sb, clamp(dot(sub(P, sb.p), sb.u), 0, sb.len))];
    } };
  }
  const c = pointOf(ea);
  if (eb.kind === 'side') { // a point (round centre or corner) straight in front of a side
    const sd = eb.sd;
    if (ea.kind === 'corner' && !inCorner(ea, [-sd.n[0], -sd.n[1]])) return null;
    if (dot(sub(c, sd.p), sd.n) < 1) return null; // not in front of it
    const s0 = dot(sub(c, sd.p), sd.u);
    if (s0 < 0 || s0 > sd.len) return null; // beyond its ends
    const u = sd.u;
    return { u, place: off => [[c[0] + u[0] * off - ta.x, c[1] + u[1] * off - ta.y], sideAim(tb, sd, clamp(s0 + off, 0, sd.len))] };
  }
  const c2 = pointOf(eb), d = norm(sub(c2, c)); // two points: the line between them
  if (ea.kind === 'round' && eb.kind === 'round') return null; // two round tensors: the centre line, as always
  if (ea.kind === 'corner' && !inCorner(ea, d)) return null;
  if (eb.kind === 'corner' && !inCorner(eb, [-d[0], -d[1]])) return null;
  const u = [-d[1], d[0]];
  return { u, place: off => [[c[0] + u[0] * off - ta.x, c[1] + u[1] * off - ta.y], [c2[0] + u[0] * off - tb.x, c2[1] + u[1] * off - tb.y]] };
}
/* links between a and b leaving both at a right angle to their edge, where a straight side or a corner is
   involved (emitters): of the lines that do, the one nearest the link now (sides before corners when equal).
   Side by side LANE_GAP apart, around the links not being moved. false: no such line (two round tensors, nothing
   facing), so the centres are used as before */
function levelLinksSquare(a, b, ls, moving, from) {
  const ref = ls[0], g0 = legGeom(ref);
  if (!g0) return false;
  const mid = geomAt(g0, 0.5).p, dot = (v, w) => v[0] * w[0] + v[1] * w[1];
  let best = null;
  for (const ea of emitters(a, b)) for (const eb of emitters(b, a)) {
    const r = emitterLine(a, ea, b, eb, mid);
    if (!r) continue;
    const [ao, bo] = r.place(0), qa = [a.x + ao[0], a.y + ao[1]], qb = [b.x + bo[0], b.y + bo[1]];
    const dl = norm([qb[0] - qa[0], qb[1] - qa[1]]);
    const score = Math.abs((mid[0] - qa[0]) * -dl[1] + (mid[1] - qa[1]) * dl[0]) + (ea.kind === 'corner') + (eb.kind === 'corner');
    if (!best || score < best.score - 1e-9) best = { ...r, score, base: qa };
  }
  if (!best) return false;
  const off = l => { const g = legGeom(l), p = (from && from.get(l.id)) || (g && geomAt(g, 0.5).p); return p ? dot([p[0] - best.base[0], p[1] - best.base[1]], best.u) : 0; };
  const fixed = linksBetween(a.id, b.id).filter(l => !moving.has(l.id) && !isLoop(l)).map(off);
  const lanes = pickLanes(ls.map(off), fixed);
  ls.forEach((l, i) => {
    const [ao, bo] = best.place(lanes[i]), qa = [a.x + ao[0], a.y + ao[1]], qb = [b.x + bo[0], b.y + bo[1]];
    if (l.a === a.id) aimLink(l, qa, qb); else aimLink(l, qb, qa);
  });
  return true;
}
/* links: straight, side by side between the same two tensors, around the links that are not being moved.
   from (optional): id → a point the link should lean towards (Contract: where it left the tensor it came from);
   otherwise its middle */
function levelLinks(ids, from) {
  const set = new Set(ids), groups = new Map();
  for (const l of state.legs) {
    if (!l.b || !set.has(l.id) || isLoop(l)) continue; // a loop keeps its shape
    const k = [l.a, l.b].sort().join(' ');
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(l);
  }
  for (const [k, ls] of groups) {
    const [a, b] = k.split(' ').map(tensorById);
    if (levelLinksSquare(a, b, ls, set, from)) continue;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1e-6) { ls.forEach(clearCurve); continue; }
    const u = [(b.x - a.x) / len, (b.y - a.y) / len], n = [-u[1], u[0]], mid = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    const off = l => { const p = (from && from.get(l.id)) || geomAt(legGeom(l), 0.5).p; return (p[0] - mid[0]) * n[0] + (p[1] - mid[1]) * n[1]; };
    const fixed = linksBetween(a.id, b.id).filter(l => !set.has(l.id)).map(off);
    const lanes = pickLanes(ls.map(off), fixed);
    ls.forEach((l, i) => {
      const at = id => { const t = tensorById(id); return [t.x + n[0] * lanes[i], t.y + n[1] * lanes[i]]; };
      aimLink(l, at(l.a), at(l.b));
    });
  }
}
/* open legs: straight, standard length, pointing in one of 8 directions (turned with the tensor)
   that no link uses; legs that share a direction sit side by side */
/* lanes as close as possible to the wanted offsets, within ±lim, LANE_GAP from the occupied ones and each other */
function nearLanes(want, occupied, lim) {
  const taken = occupied.slice(), out = [];
  const idx = want.map((_, i) => i).sort((i, j) => Math.abs(want[i]) - Math.abs(want[j]));
  for (const i of idx) {
    let best = null;
    const kMax = Math.floor(lim / (LANE_GAP / 2) + 1e-9);
    for (let k = -kMax; k <= kMax; k++) {
      const c = k * LANE_GAP / 2;
      if (taken.some(o => Math.abs(o - c) < LANE_GAP - 1e-6)) continue;
      if (best === null || Math.abs(c - want[i]) < Math.abs(best - want[i]) - 1e-9) best = c;
    }
    if (best === null) best = freeLane(want[i], taken, -lim, lim); // no room on the face: in the widest gap
    out[i] = best; taken.push(best);
  }
  return out;
}
/* sideOf (optional): leg id -> point the leg should lean towards (where it came from) */
function levelOpenLegs(ids, sideOf = null) {
  const set = new Set(ids), byT = new Map();
  for (const l of state.legs) {
    if (l.b || !set.has(l.id)) continue;
    if (!byT.has(l.a)) byT.set(l.a, []);
    byT.get(l.a).push(l);
  }
  for (const [tid, ls] of byT) {
    const t = tensorById(tid), rot = t.rot || 0;
    const slot = a => ((Math.round((a - rot) / 45) % 8) + 8) % 8;
    // the ways link q leaves t (both of a loop's), as angles from t's centre to a point further along it
    const linkAngles = q => ['a', 'b'].filter(side => q[side] === tid).map(side => {
      const g = legGeom(q), [p, to] = side === 'a' ? [g.p0, g.p1] : [g.p1, g.p0], d = endDir(q, side, g), far = q.tan ? [p[0] + d[0] * 100, p[1] + d[1] * 100] : to;
      return angleOf([far[0] - t.x, far[1] - t.y]);
    });
    const links = state.legs.filter(q => q.b && (q.a === tid || q.b === tid)), linkSlots = new Set(links.flatMap(linkAngles).map(slot));
    const fixedOpen = state.legs.filter(l => !l.b && l.a === tid && !set.has(l.id));
    const groups = new Map();
    // every other leg's direction out of this tensor: a leg from the centre with none of them near keeps its angle
    const dirs = state.legs.filter(q => !q.b && q.a === tid).map(q => ({ id: q.id, a: angleOf(q.end) }))
      .concat(links.flatMap(q => linkAngles(q).map(a => ({ id: q.id, a }))));
    const fromCentre = l => { const { p0 } = legEnds(l), d = norm(l.end); return Math.abs((p0[0] - t.x) * d[1] - (p0[1] - t.y) * d[0]) < AT_CENTRE; };
    const alone = l => {
      const a = angleOf(l.end);
      return dirs.every(o => o.id === l.id || Math.abs((((o.a - a) % 360) + 540) % 360 - 180) >= 22.5);
    };
    const onSides = new Map(); // straight sides: side index -> legs leaving it about straight out
    const sides = tensorSides(t), COS_SIDE = Math.cos(22.5 * Math.PI / 180);
    for (const l of ls) {
      // on a straight side and within 22.5° of straight out of it: straight out, where it leaves now (Contract's
      // legs are placed by where they came from, below)
      if (sides.length && !(sideOf && sideOf.has(l.id))) {
        const g = legGeom(l), sd = g && nearestSide(t, g.p0), d = g && norm([g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]]);
        if (sd && sd.dist < 1 && d[0] * sd.n[0] + d[1] * sd.n[1] >= COS_SIDE) {
          const i = sides.findIndex(q => Math.hypot(q.p[0] - sd.p[0], q.p[1] - sd.p[1]) < 1e-6);
          if (!onSides.has(i)) onSides.set(i, []);
          onSides.get(i).push({ l, s: sd.s });
          continue;
        }
      }
      // one already pointing out from the centre, with no other leg close to its direction, keeps its angle: just
      // straight, standard length (not when Contract places it by where it came from)
      if (fromCentre(l) && Math.hypot(l.end[0], l.end[1]) > 1e-6 && !(sideOf && sideOf.has(l.id)) && alone(l)) {
        placeOpenLeg(l, t, [t.x, t.y], norm(l.end));
        continue;
      }
      const a = angleOf(l.end);
      let best = 0, bd = Infinity;
      for (let k = 0; k < 8; k++) {
        if (linkSlots.has(k) && linkSlots.size < 8) continue;
        const dd = Math.abs((((a - rot - 45 * k) % 360) + 540) % 360 - 180);
        if (dd < bd - 1e-9) { bd = dd; best = k; }
      }
      if (!groups.has(best)) groups.set(best, []);
      groups.get(best).push(l);
    }
    for (const [k, group] of groups) {
      const ang = (rot + 45 * k) * Math.PI / 180, d = [Math.cos(ang), Math.sin(ang)], n = rightOrDown([-d[1], d[0]]) ? [-d[1], d[0]] : [d[1], -d[0]];
      const off = l => { const p = legGeom(l).p1; return (p[0] - t.x) * n[0] + (p[1] - t.y) * n[1]; };
      const fixed = fixedOpen.filter(l => slot(angleOf(l.end)) === k).map(off);
      let lanes;
      const e = Math.min(outlineExit(t, [t.x, t.y], n) || 0, outlineExit(t, [t.x, t.y], [-n[0], -n[1]]) || 0); // to the side of the face
      if (sideOf && group.some(l => sideOf.has(l.id))) {
        // lean towards where each leg came from: up to half-way there
        const want = group.map(l => {
          const P = sideOf.get(l.id);
          return P ? clamp((P[0] - t.x) * n[0] + (P[1] - t.y) * n[1], -e / 2, e / 2) : 0;
        });
        lanes = nearLanes(want, fixed, Math.max(0, e - 6));
      } else lanes = pickLanes(group.map(off), fixed, Math.max(0, e - 6));
      group.forEach((l, i) => placeOpenLeg(l, t, [t.x + n[0] * lanes[i], t.y + n[1] * lanes[i]], d));
    }
    for (const [i, group] of onSides) placeOnSide(t, sides[i], group, new Set(ls.map(l => l.id)));
  }
}
/* how far along straight side sd of t its legs leave it, but for those skip(leg) is true of */
function legsOnSide(t, sd, skip) {
  const out = [];
  for (const q of state.legs) {
    if ((q.a !== t.id && q.b !== t.id) || skip(q)) continue;
    const g = legGeom(q); if (!g) continue;
    for (const p of q.a === t.id && q.b === t.id ? [g.p0, g.p1] : [q.a === t.id ? g.p0 : g.p1]) {
      const hit = sideAt(t, p, 1);
      if (hit && Math.hypot(hit.p[0] - sd.p[0], hit.p[1] - sd.p[1]) < 1e-6) out.push(hit.s);
    }
  }
  return out;
}
/* open legs straight out of one straight side of t, each near where it leaves now (on the grid when snapping, but one
   leaving level with t's centre, as a new one does, stays there also when that is off the grid), LANE_GAP from each other
   and from the legs not being moved that leave the same side (closer when there is no room: freeLane) */
function placeOnSide(t, sd, group, moving) {
  const dir = rightOrDown(sd.u) ? 1 : -1, taken = legsOnSide(t, sd, q => moving.has(q.id)).map(s => dir * s); // places along the side, counted that way
  const mid = (t.x - sd.p[0]) * sd.u[0] + (t.y - sd.p[1]) * sd.u[1];
  group.map(x => ({ ...x, want: settings.snap && Math.abs(x.s - mid) > 0.01 ? snapSideS(t, sd, x.s) : x.s }))
    .sort((x, y) => dir * (x.want - y.want))
    .forEach(({ l, want }) => {
      const s = freeLane(dir * want, taken, Math.min(0, dir * sd.len), Math.max(0, dir * sd.len));
      taken.push(s);
      const ao = sideAim(t, sd, dir * s);
      placeOpenLeg(l, t, [t.x + ao[0], t.y + ao[1]], sd.n);
    });
}
/* open leg l of t as a new one: straight, from q inside t along d */
function placeOpenLeg(l, t, q, d) {
  const p = leaveFrom(t, q, d);
  clearCurve(l); putEnd(l, 'a', p);
  l.end = newLegEnd(t, d, p);
}
function levelLegs(ids) { levelLinks(ids); levelOpenLegs(ids); }
/* straighten bent legs; links move into a free lane next to the straight ones already there */
function straightenLegs(ids) {
  const bent = ids.map(legById).filter(l => l && !isLoop(l) && l.tan);
  levelLinks(bent.filter(l => l.b).map(l => l.id));
  bent.filter(l => !l.b).forEach(clearCurve);
}
/* directions for a loop joining open legs l1 and l2 (leaving along dA and dB) on one tensor: legs more than 90°
   apart lean towards the side the loop goes round, so it clears the tensor; legs pointing apart (no side between
   them) go round the side with fewer other legs on it; legs less than 90° apart lean away from each other, so the
   loop is a round ear and not a thin hairpin */
function loopTan(l1, l2, dA, dB) {
  const dot = dA[0] * dB[0] + dA[1] * dB[1], w = Math.max(0, -dot);
  if (dot > 0) {
    const p0 = legGeom(l1).p0, p1 = legGeom(l2).p0, s = [p1[0] - p0[0], p1[1] - p0[1]];
    const e = Math.hypot(s[0], s[1]) < 1e-6 ? [-dA[1], dA[0]] : norm(s); // legs on top of each other: either way
    return [norm([dA[0] - e[0] * dot, dA[1] - e[1] * dot]), norm([dB[0] + e[0] * dot, dB[1] + e[1] * dot])];
  }
  if (!w) return [dA.slice(), dB.slice()];
  let m = loopDir(dA, dB);
  m = m && m.n > 0.5 ? m.m : null;
  if (!m) {
    const tid = l1.a, side = norm([-(dA[1] - dB[1]), dA[0] - dB[0]]);
    let score = 0; // legs on the side + minus legs on the side −
    for (const o of state.legs) {
      if (o === l1 || o === l2 || (o.a !== tid && o.b !== tid)) continue;
      const g = legGeom(o); if (!g) continue;
      const ds = [];
      if (o.a === tid) ds.push(geomAt(g, 0).d);
      if (o.b === tid) { const d = geomAt(g, 1).d; ds.push([-d[0], -d[1]]); }
      for (const d of ds) { const x = d[0] * side[0] + d[1] * side[1]; score += x > 0.3 ? 1 : x < -0.3 ? -1 : 0; }
    }
    m = score > 0 ? [-side[0], -side[1]] : side;
  }
  return [norm([dA[0] + m[0] * w, dA[1] + m[1] * w]), norm([dB[0] + m[0] * w, dB[1] + m[1] * w])];
}
const AT_CENTRE = 0.05; // a leg passing this close to its tensor's centre comes from it (a saved file rounds its end), pt
/* the aim offset in tensor t for a leg running along direction d through c: on that line, as near the centre as is
   deep enough inside; null when the line misses the tensor */
function aimOnLine(t, c, d) {
  const k = (t.x - c[0]) * d[0] + (t.y - c[1]) * d[1], q = [c[0] + d[0] * k - t.x, c[1] + d[1] * k - t.y];
  if (Math.hypot(q[0], q[1]) < AT_CENTRE) return [0, 0];
  for (let s = 0; s <= (t.w + t.h) / 2; s++) for (const m of s ? [s, -s] : [0]) {
    const ao = [q[0] + d[0] * m, q[1] + d[1] * m];
    if (outlineDepth(t, [t.x + ao[0], t.y + ao[1]]) >= 3) return ao;
  }
  return null;
}
/* a link made from an open leg that was aimed from q and ended at p stays where the leg was, straight along the
   tensors' axis nearest its direction: through q, or, when that misses the other tensor, through p. On a link already
   there it moves to the nearest free place (LANE_GAP away, half that when there is no room).
   own: exactly along this direction, through q only.
   false: no such line, or two round tensors and a leg from the centre (the centre line, as Level) */
function linkAlongLeg(l, q, p, own = null) {
  const A = tensorById(l.a), B = tensorById(l.b), sided = [A, B].filter(t => tensorSides(t).length);
  if (!own && !sided.length && Math.hypot(q[0] - A.x, q[1] - A.y) < AT_CENTRE) return false;
  const dir = norm([p[0] - q[0], p[1] - q[1]]), dot = (v, w) => v[0] * w[0] + v[1] * w[1];
  const axes = own ? [own] : (sided.length ? sided.map(t => t.rot || 0) : [0]).flatMap(r => [0, 90, 180, 270].map(a => (a + r) * Math.PI / 180))
    .map(a => [Math.cos(a), Math.sin(a)]).filter(d => dot(d, dir) > 0.5).sort((d, e) => dot(e, dir) - dot(d, dir));
  const others = linksBetween(A.id, B.id).filter(o => o !== l).map(o => geomAt(legGeom(o), 0.5).p);
  for (const d of axes) for (const c of own ? [q] : [q, p]) {
    const n = [-d[1], d[0]], clear = o => Math.min(...others.map(m => Math.abs(dot([m[0] - c[0], m[1] - c[1]], n) - o)));
    const at = o => {
      const c1 = [c[0] + n[0] * o, c[1] + n[1] * o], [qa, qb] = [A, B].map(t => { const ao = aimOnLine(t, c1, d); return ao && [t.x + ao[0], t.y + ao[1]]; });
      return qa && qb && dot([qb[0] - qa[0], qb[1] - qa[1]], d) > 0 ? [qa, qb] : null;
    };
    if (!at(0)) continue;
    const st = LANE_GAP / 2, steps = Array.from({ length: Math.ceil((A.w + A.h) / st) }, (_, i) => i + 1).flatMap(i => [i * st, -i * st]);
    const free = gap => steps.find(o => clear(o) >= gap - 1e-6 && at(o));
    const o = clear(0) >= st - 1e-6 ? 0 : free(LANE_GAP) ?? free(st);
    if (o === undefined) return false;
    aimLink(l, ...at(o));
    return true;
  }
  return false;
}
/* a new link is straight: placed as Level does (Connect), or, made from an open leg (along: where it was aimed from
   and its free end; own: the direction it keeps), kept where that was */
function straightLink(l, along = null, own = null) {
  if (!l) return l;
  clearCurve(l);
  if (!along || !linkAlongLeg(l, ...along, own)) levelLinks([l.id]);
  return avoidClash(l);
}
/* a straight link that would run through another tensor or along another link is bent round them:
   the smallest bend, either side, that is clear, preferring fewer crossings with other legs.
   Open legs are only crossed, never avoided (a link may lie on one, as drawn by hand), but for those of tensor keepOff
   (Contract: the kept tensor's) */
const CLASH_GAP = LANE_GAP / 2; // a link closer than this to another tensor's outline or another leg touches it
/* is point p of a line heading from p0 to p1 within CLASH_GAP of polyline o, going the same way (within ~20°)? */
function runsAlong(p, p1, p0, o) {
  const d = norm([p1[0] - p0[0], p1[1] - p0[1]]);
  for (let j = 1; j < o.length; j++) {
    if (segDist(p, o[j - 1], o[j]) >= CLASH_GAP) continue;
    const e = norm([o[j][0] - o[j - 1][0], o[j][1] - o[j - 1][1]]);
    if (Math.abs(d[0] * e[1] - d[1] * e[0]) < 0.35) return true;
  }
  return false;
}
function linkClash(l, others) {
  const pts = legPoly(l), A = tensorById(l.a), B = tensorById(l.b);
  let hits = 0, along = 0, cross = 0;
  for (const t of state.tensors) {
    if (t === A || t === B) continue;
    if (pts.some(p => outlineDepth(t, p) > -CLASH_GAP)) hits++;
  }
  // points near its own tensors are shared with the other legs there: only the stretch in between counts
  const mid = pts.filter(p => outlineDepth(A, p) < -LANE_GAP && outlineDepth(B, p) < -LANE_GAP);
  for (const { o, link } of others) {
    if (link && mid.filter((p, i) => runsAlong(p, mid[Math.min(i + 1, mid.length - 1)], mid[Math.max(i - 1, 0)], o)).length >= 3) along++;
    for (let i = 1; i < mid.length; i++) {
      if (o.some((q, j) => j && segsCross(mid[i - 1], mid[i], o[j - 1], q))) { cross++; break; }
    }
  }
  return { bad: hits + along, cross };
}
function avoidClash(l, keepOff = null) {
  if (!l || !l.b || l.tan) return l;
  const others = state.legs.filter(o => o !== l).map(o => ({ o: legPoly(o), link: !!o.b || o.a === keepOff })).filter(x => x.o.length);
  if (!linkClash(l, others).bad) return l;
  const aims = [aimPoint(l, 'a'), aimPoint(l, 'b')];
  let best = null;
  for (let k = 1; k <= 8; k++) {
    for (const s of [1, -1]) {
      bendLink(l, s * k * LANE_GAP, aims);
      const c = linkClash(l, others);
      if (c.bad) continue;
      const score = c.cross * 2 + k; // a crossing is worth two steps of bend
      if (!best || score < best.score) best = { bend: s * k * LANE_GAP, score };
    }
    if (best && best.score <= k + 1) break; // no bigger bend can do better
  }
  return bendLink(l, best ? best.bend : 0, aims);
}
