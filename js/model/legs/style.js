'use strict';
/* ---------- leg style: copied from one leg and put on others (Copy style / Paste style, ⌘C / ⌘V) ----------
   The look (colour, width, dashes, label size, colour and place), the curve and where the ends sit, all relative to
   the leg itself, so they fit a leg of any length, turned any way: the curve against the line between its ends (handle
   lengths as fractions of its length, directions as angles off it), each end's spot against its tensor's centre line
   (towards the other tensor, an open leg's free end, or the way a loop points), scaled with the tensor. On a tensor of
   another shape the end then goes along the leg to the edge, as when a tensor changes shape (edgeAlong). Loops take the
   shape of loops only (lengths in their tensor's size), other legs of other legs; the look goes on every leg. From one
   open leg to another everything goes over as it is on the page: on the same tensor it makes an identical leg */
/* a leg's own frame: fA / fB the centre lines its ends are measured against, ua / ub what its curve's directions are
   measured against at each end, len what its lengths are measured in, u the way it runs (from a to b) */
function legFrame(l) {
  const r = legEnds(l);
  if (!r) return null;
  const { A, B, p0, p1 } = r;
  if (isLoop(l)) {
    const o = loopDir(l.tan[0], l.tan[1]), m = o ? o.m : [0, -1];
    return { fA: m, fB: m, ua: m, ub: m, len: (A.w + A.h) / 2, u: m };
  }
  const d = [p1[0] - p0[0], p1[1] - p0[1]], u = norm(d), to = B ? [B.x - A.x, B.y - A.y] : [p1[0] - A.x, p1[1] - A.y];
  const fA = Math.hypot(to[0], to[1]) > 1e-9 ? norm(to) : u;
  return { fA, fB: [-fA[0], -fA[1]], ua: u, ub: [-u[0], -u[1]], len: Math.max(1, Math.hypot(d[0], d[1])), u };
}
/* how far tensor t reaches from its centre along line f, either way */
function reachAlong(t, f) {
  const v = toLocalVec(t, f);
  return Math.max(...localOutline(t).map(q => Math.abs(q[0] * v[0] + q[1] * v[1])));
}
/* a spot p on tensor t against centre line f: along and across it, as fractions of how far t reaches that way; and that
   place on another tensor (not always on its edge) */
function spotStyle(t, p, f) {
  const n = [-f[1], f[0]], v = [p[0] - t.x, p[1] - t.y];
  return [f, n].map(e => (v[0] * e[0] + v[1] * e[1]) / reachAlong(t, e));
}
function styledSpot(t, s, f) {
  const n = [-f[1], f[0]], x = s[0] * reachAlong(t, f), y = s[1] * reachAlong(t, n);
  return [t.x + f[0] * x + n[0] * y, t.y + f[1] * x + n[1] * y];
}
const PAGE = [1, 0]; // an open leg's spot for another open leg: as it is on the page
/* everything Paste style puts on a leg, from leg l */
function legStyle(l) {
  const F = legFrame(l);
  if (!F) return null;
  const { A, B, p0, p1 } = legEnds(l), g = legGeom(l);
  return {
    look: { color: l.color, sw: l.sw, dash: l.dash, label: { size: l.label.size, color: l.label.color, italic: l.label.italic, font: l.label.font, t: l.label.t, off: l.label.off } },
    loop: isLoop(l), open: l.b ? null : deepClone({ at: spotStyle(A, p0, PAGE), shape: { end: l.end, tan: l.tan, hk: l.hk, mid: l.mid } }), u: F.u,
    ends: [spotStyle(A, p0, F.fA), B ? spotStyle(B, p1, F.fB) : null],
    chordEnds: [spotStyle(A, p0, F.ua), B ? spotStyle(B, p1, F.ub) : null], // for an open leg, which has no other tensor
    tan: l.tan ? [angleFrom(F.ua, l.tan[0]), angleFrom(F.ub, l.tan[1])] : null,
    hk: l.hk ? l.hk.map(k => k / F.len) : null,
    hkDrawn: g.k ? [[g.k[0], g.p0], [g.k[1], g.p1]].map(([k, p]) => Math.hypot(k[0] - p[0], k[1] - p[1]) / F.len) : null, // as long as it is drawn: an open leg is curved only by hand
    mid: l.hk && l.mid ? l.mid.map(v => [(v[0] * F.ua[0] + v[1] * F.ua[1]) / F.len, (F.ua[0] * v[1] - F.ua[1] * v[0]) / F.len]) : null // along and across
  };
}
/* put style s (legStyle) on leg l. Each end goes to the end that leaves the same way (a leg running the other
   way round is matched end to end as if turned half round), so the curve looks the same on the page. Two open legs: the
   whole shape, length and direction too; an open leg keeps those with a link's style (its end then measured against its
   own line), and a link's far end stays as it is when the style came from an open leg */
function applyLegStyle(l, s) {
  Object.assign(l, { color: s.look.color, sw: s.look.sw, dash: s.look.dash });
  Object.assign(l.label, s.look.label);
  if (s.loop !== isLoop(l)) return;
  const F0 = legFrame(l);
  if (!F0) return;
  const seat = (side, p, d) => putEnd(l, side, edgeAlong(tensorById(l[side]), p, d));
  if (s.open && !l.b) {
    Object.assign(l, deepClone(s.open.shape));
    seat('a', styledSpot(tensorById(l.a), s.open.at, PAGE), l.hk ? l.tan[0] : norm(l.end));
    return;
  }
  let { tan, mid } = s, ends = l.b ? s.ends : s.chordEnds, hk = l.b ? s.hk : s.hk || s.hkDrawn;
  if (!s.loop && F0.u[0] * s.u[0] + F0.u[1] * s.u[1] < 0) {
    ends = [ends[1], ends[0]]; tan = tan && [tan[1], tan[0]]; hk = hk && [hk[1], hk[0]];
    mid = mid && [mid[2], mid[1], mid[0]].map(v => [-v[0], -v[1]]);
  }
  const { p0, p1 } = legEnds(l); // the ends where the style has them, then along the leg to the edge
  const P = ends[0] ? styledSpot(tensorById(l.a), ends[0], l.b ? F0.fA : F0.ua) : p0;
  const Q = l.b ? (ends[1] ? styledSpot(tensorById(l.b), ends[1], F0.fB) : p1) : [P[0] + l.end[0], P[1] + l.end[1]];
  const u = norm([Q[0] - P[0], Q[1] - P[1]]), ways = s.loop ? [F0.ua, F0.ub] : [u, [-u[0], -u[1]]];
  if (ends[0]) seat('a', P, tan ? turnRad(ways[0], tan[0]) : ways[0]);
  if (l.b && ends[1]) seat('b', Q, tan ? turnRad(ways[1], tan[1]) : ways[1]);
  const F = s.loop ? F0 : legFrame(l);
  l.hk = tan && hk ? hk.map(k => k * F.len) : null;
  l.mid = l.hk && mid ? mid.map(([x, y]) => [(F.ua[0] * x - F.ua[1] * y) * F.len, (F.ua[1] * x + F.ua[0] * y) * F.len]) : null;
  l.tan = tan && (l.b || l.hk) ? [turnRad(F.ua, tan[0]), turnRad(F.ub, tan[1])] : null; // an open leg is curved only by hand
}
