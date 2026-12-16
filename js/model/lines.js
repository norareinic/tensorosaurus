'use strict';
/* ---------- Free lines (Misc): line, arrow, QR / SVD cut, brackets ---------- */
const LINE_LEN = 96;  // a new free line is 4 grid steps long
const CUT_SW = 10;    // an QR / SVD cut: a wide line (white dashes inside it) with scissors at its start
const SCISSOR_GAP = 10; // from the start of a cut (for CUT_SW) to the scissors' tips
const CUT_LABELS = ['QR', 'SVD']; // what a cut can say (or nothing)
const CUT_LABEL_SIZE = 22; // its size
/* brackets: round ( ), square [ ], curly { }; from p0 to p1, `bend` deep (signed: the side its back is on, as a bent
   line's middle), black, only their width to set */
const BRACKET_KINDS = ['round', 'square', 'curly'];
const BRACKET_DEPTH = 12; // a new bracket's depth
const isBracket = w => BRACKET_KINDS.includes(w.kind);
/* which panel section a free line belongs to: 'cut', 'bracket' or 'line' (lines and arrows) */
const lineGroup = w => w.kind === 'cut' ? 'cut' : isBracket(w) ? 'bracket' : 'line';
function addLine(props = {}) {
  const kind = props.kind || 'line', cut = kind === 'cut', black = cut || BRACKET_KINDS.includes(kind);
  const w = { id: uid('w'), kind, p0: [0, 0], p1: [LINE_LEN, 0], bend: 0, color: black ? BLACK : settings.edge, sw: cut ? CUT_SW : settings.edgeW, dash: false, label: '', lt: 0.5, loff: null };
  Object.assign(w, props);
  state.lines.push(w);
  return w;
}
/* a new free line centred on c: lines and arrows across (pointing right), cuts at -45° (scissors at the top left;
   ends on snap points, so about as long as a line), brackets upright and opening to the right, like ( [ { */
function addLineAt(kind, c) {
  const h = LINE_LEN / 2, q = 3 * SNAP;
  if (kind === 'cut') return addLine({ kind, p0: [c[0] - q, c[1] - q], p1: [c[0] + q, c[1] + q] });
  if (BRACKET_KINDS.includes(kind)) return addLine({ kind, p0: [c[0], c[1] - h], p1: [c[0], c[1] + h], bend: BRACKET_DEPTH });
  return addLine({ kind, p0: [c[0] - h, c[1]], p1: [c[0] + h, c[1]] });
}
/* a bracket's path (M / L / C): drawn in its own frame, s along from p0 to p1, v towards its back (bend deep).
   Round: the bent line itself (a parabola, its back the middle); square: out, along the back, in; curly: a quarter
   ellipse out to half way, along, a quarter ellipse to the tip in the middle, and the same mirrored */
function bracketCmds(w) {
  const d = [w.p1[0] - w.p0[0], w.p1[1] - w.p0[1]], L = Math.hypot(d[0], d[1]) || 1, u = [d[0] / L, d[1] / L], n = [-u[1], u[0]];
  const D = w.bend || 0, P = (s, v) => [w.p0[0] + u[0] * s + n[0] * v, w.p0[1] + u[1] * s + n[1] * v];
  const M = (s, v) => ['M', ...P(s, v)], Ln = (s, v) => ['L', ...P(s, v)], C = (...a) => ['C', ...P(a[0], a[1]), ...P(a[2], a[3]), ...P(a[4], a[5])];
  if (w.kind === 'square') return [M(0, 0), Ln(0, D), Ln(L, D), Ln(L, 0)];
  if (w.kind === 'round') return [M(0, 0), C(L / 3, 4 / 3 * D, 2 * L / 3, 4 / 3 * D, L, 0)]; // the parabola through the middle at D
  const h = D / 2, q = Math.min(L / 4, Math.abs(D)), k = 0.5523; // curly: hooks q along, h deep
  return [M(0, 0), C(0, k * h, q - k * q, h, q, h), Ln(L / 2 - q, h), C(L / 2 - q + k * q, h, L / 2, D - k * h, L / 2, D),
    C(L / 2, D - k * h, L / 2 + q - k * q, h, L / 2 + q, h), Ln(L - q, h), C(L - q + k * q, h, L, k * h, L, 0)];
}
/* points along a free line as drawn (its main stroke: a bracket's whole path, no arrow head or scissors), for the
   boxes of the selection and of Align */
function linePoints(w, n = 24) {
  if (isBracket(w)) return flattenCmds(bracketCmds(w)).flat();
  const g = lineGeom(w);
  return Array.from({ length: n + 1 }, (_, i) => geomAt(g, i / n).p);
}
/* drawn geometry, like a leg's: from p0 to p1, through c when bent (the middle is `bend` off the straight line) */
function lineGeom(w) {
  if (!w.bend) return { p0: w.p0, p1: w.p1, c: null };
  const d = [w.p1[0] - w.p0[0], w.p1[1] - w.p0[1]], len = Math.hypot(d[0], d[1]) || 1, n = [-d[1] / len, d[0] / len];
  return { p0: w.p0, p1: w.p1, c: [(w.p0[0] + w.p1[0]) / 2 + n[0] * w.bend * 2, (w.p0[1] + w.p1[1]) / 2 + n[1] * w.bend * 2] };
}
/* bend that puts the middle of line w at point m (dragging its middle handle) */
function lineBendTo(w, m) {
  const d = [w.p1[0] - w.p0[0], w.p1[1] - w.p0[1]], len = Math.hypot(d[0], d[1]) || 1, n = [-d[1] / len, d[0] / len];
  const b = (m[0] - (w.p0[0] + w.p1[0]) / 2) * n[0] + (m[1] - (w.p0[1] + w.p1[1]) / 2) * n[1];
  return Math.abs(b) < 4 ? 0 : Math.round(b);
}
/* the part of geometry g from its start to where it is `back` (straight) from its end: an arrow's shaft */
function trimEnd(g, back) {
  const L0 = Math.hypot(g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]);
  if (back <= 0 || L0 < 1e-6) return g;
  let lo = 0, hi = 1; // the last point at least `back` from the end
  for (let i = 0; i < 30; i++) { const t = (lo + hi) / 2, p = geomAt(g, t).p; if (Math.hypot(g.p1[0] - p[0], g.p1[1] - p[1]) >= back) lo = t; else hi = t; }
  const t = lo, e = geomAt(g, t).p;
  if (!g.c) return { p0: g.p0, p1: e, c: null };
  return { p0: g.p0, p1: e, c: [g.p0[0] + (g.c[0] - g.p0[0]) * t, g.p0[1] + (g.c[1] - g.p0[1]) * t] }; // de Casteljau
}
/* turn free lines by deg about the middle of their ends (a curve keeps its bend) */
function turnLines(ids, deg) {
  for (const w of ids.map(lineById).filter(Boolean)) {
    const c = [(w.p0[0] + w.p1[0]) / 2, (w.p0[1] + w.p1[1]) / 2], turn = p => { const v = rotVec([p[0] - c[0], p[1] - c[1]], deg); return [r2(c[0] + v[0]), r2(c[1] + v[1])]; };
    w.p0 = turn(w.p0); w.p1 = turn(w.p1);
  }
}
/* reflect free lines about the middle of their ends: 'h' mirrors left <-> right, 'v' up <-> down (bends change side) */
function flipLines(ids, axis) {
  for (const w of ids.map(lineById).filter(Boolean)) {
    const c = [(w.p0[0] + w.p1[0]) / 2, (w.p0[1] + w.p1[1]) / 2], m = p => axis === 'h' ? [2 * c[0] - p[0], p[1]] : [p[0], 2 * c[1] - p[1]];
    w.p0 = m(w.p0); w.p1 = m(w.p1); w.bend = -w.bend;
  }
}
/* a QR / SVD label: at `lt` along its cut (0 = the scissors end) and `loff` off it on the reading side
   (null: the default, just clear of the line) */
const cutLabelOff = w => w.loff == null ? w.sw / 2 + CUT_LABEL_SIZE * 0.75 : w.loff;
function lineLabelPos(w, g = lineGeom(w)) {
  const { p, d } = geomAt(g, w.lt == null ? 0.5 : w.lt), n = labelNormal(d), off = cutLabelOff(w);
  return [p[0] + n[0] * off, p[1] + n[1] * off];
}
