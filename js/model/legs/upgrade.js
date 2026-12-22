'use strict';
/* ---------- Drawings from before version 2 ----------
   Only for converting them (called by loadDoc). A leg's ends were then aimed:
   aoA / aoB, a point in the tensor (offset from its centre) the leg came from, [0,0] the centre itself, or one on the edge,
   the end's own place; an open leg's `end` was measured from there; bend > 0 or < 0 bent a link sideways by that much, or was
   how far a loop's handles reached */
/* leg l of such a file with its ends on the edges and its curve as they were drawn */
function legFromAims(l, byId) {
  if (l.atA || (!l.b && !l.end)) return;
  const A = byId.get(l.a), B = l.b ? byId.get(l.b) : null, { aoA = [0, 0], aoB = [0, 0], bend = 0 } = l;
  const q0 = [A.x + aoA[0], A.y + aoA[1]], q1 = B ? [B.x + aoB[0], B.y + aoB[1]] : [q0[0] + l.end[0], q0[1] + l.end[1]];
  const tan = l.tan && (B || l.hk) ? l.tan : null, d = norm([q1[0] - q0[0], q1[1] - q0[1]]);
  const c = bend && !tan ? [(q0[0] + q1[0]) / 2 - d[1] * bend * 2, (q0[1] + q1[1]) / 2 + d[0] * bend * 2] : null;
  const edge = (t, ao, toward) => {
    const q = [t.x + ao[0], t.y + ao[1]], v = [toward[0] - q[0], toward[1] - q[1]];
    if ((ao[0] || ao[1]) && outlineDepth(t, q) <= 0.5) return edgePoint(t, norm(ao));
    return Math.hypot(v[0], v[1]) < 1e-9 ? nearestOutlinePoint(t, q) : leaveFrom(t, q, norm(v));
  };
  const on = (q, u) => [q[0] + u[0] * 100, q[1] + u[1] * 100];
  const p0 = edge(A, aoA, c || (tan ? on(q0, tan[0]) : q1)), p1 = B ? edge(B, aoB, c || (tan ? on(q1, tan[1]) : q0)) : q1;
  l.atA = spotOf(A, p0);
  if (B) l.atB = spotOf(B, p1); else l.end = [p1[0] - p0[0], p1[1] - p0[1]];
  const third = p => [p[0] + 2 / 3 * (c[0] - p[0]), p[1] + 2 / 3 * (c[1] - p[1])];
  if (c) Object.assign(l, handlesOf(p0, third(p0), third(p1), p1));
  else if (tan && A === B && bend > 0 && !l.hk) l.hk = [bend, bend];
}
