// A contraction sequence in four steps: node rendering/render.js rendering/examples/contraction.js out.png --white
// (a figure script: the app's model functions are in scope; see the top of rendering/render.js). Line widths, tensor
// and text sizes are the app's defaults, the fills from its palette; only the tall boundary tensors have their own size
const tensor = (x, y, more = {}) => addTensor({ x, y, fill: GOLD, ...more });
const rect = (x, y) => tensor(x, y, { shape: 'rect', w: 72, h: 240 });
const look = text => ({ label: { text } });
const link = (a, b, text) => addLink(a.id, b.id, look(text));
const open = (t, dir, text) => addOpenLeg(t.id, dir, look(text));
// an open leg leaving t's edge at p, with its free end at q
const openAt = (t, p, q, text) => { const l = open(t, 'e', text); legEndAt(l, 'a', p); freeEndAt(l, q); return l; };
const arrow = (x0, x1, text) => {
  addLine({ kind: 'arrow', p0: [x0, 192], p1: [x1, 192] });
  addText({ x: (x0 + x1) / 2, y: 156, text });
};

// 1: two boundary tensors, a two-site operator in between
const L = rect(96, 192), C = tensor(240, 96, { fill: SLATEBLUE }), S = tensor(240, 192, { shape: 'square', fill: TOMATO }), R = rect(384, 192);
const tL = link(L, S, 't');
levelLegs([link(L, C, 'm'), link(C, R, 'm'), link(C, S, 'd'), tL, link(S, R, 't')].map(l => l.id));
tL.label.t = 0.7; // along its leg, clear of the box edge
open(S, 's', 'd');
openAt(L, [132, 264], [204, 264], 'm');
openAt(R, [348, 264], [276, 264], 'm');
fitBox([L.id, C.id]);
arrow(456, 576, 'dm^3t^2');

// 2: the left side contracted into one tensor; next the tensor and the operator
const C2 = tensor(696, 96), S2 = tensor(696, 192, { shape: 'square', fill: TOMATO }), R2 = rect(840, 192);
open(C2, 'w', 'm');
const d2 = link(C2, S2, 'd'), t2 = link(C2, S2, 't'); // side by side once levelled: the first on the right
levelLegs([link(C2, R2, 'm'), d2, t2, link(S2, R2, 't')].map(l => l.id));
legMiddleTo(t2, [660, 146]); placeLegLabel(t2, 'left');
open(S2, 's', 'd');
openAt(R2, [804, 264], [732, 264], 'm');
fitBox([C2.id, S2.id]);
arrow(900, 1020, 'd^2m^2t^2');

// 3: one tensor left beside the right boundary
const C3 = tensor(1128, 96), R3 = rect(1272, 192);
open(C3, 'w', 'm');
const d3 = open(C3, 's', 'd'); freeEndAt(d3, [1128, 204]); placeLegLabel(d3, 'left'); d3.label.t = 0.85; // below the box edge
levelLegs([link(C3, R3, 'm').id]);
const t3 = link(C3, R3, 't'); // a curve from the circle's lower right into the rectangle's side
legEndAt(t3, 'a', [1150, 118]); legEndAt(t3, 'b', [1236, 180]); legMiddleTo(t3, [1184, 160]);
openAt(R3, [1236, 264], [1164, 264], 'm');
fitBox([C3.id, R3.id]);
arrow(1344, 1464, 'dm^3t');

// 4: the result
const F = tensor(1584, 144);
open(F, 'w', 'm'); open(F, 'e', 'm'); open(F, 's', 'd');
for (const b of state.boxes) b.color = 'none';
