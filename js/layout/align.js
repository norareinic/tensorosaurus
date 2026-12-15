'use strict';
/* ---------- Align: objects, texts and leg labels lined up or spread (Align, Align labels, Place label) ---------- */
/* bounding box of a tensor's outline (anchors are a point) */
function tensorBox(t) {
  if (isAnchor(t)) return { x0: t.x, y0: t.y, x1: t.x, y1: t.y };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of tensorCmds(t)) for (let i = 1; i < c.length; i += 2) {
    x0 = Math.min(x0, c[i]); x1 = Math.max(x1, c[i]); y0 = Math.min(y0, c[i + 1]); y1 = Math.max(y1, c[i + 1]);
  }
  return { x0, y0, x1, y1 };
}
/* how: left | hcenter | right | top | vcenter | bottom (to the selection's outline), dh | dv (even spacing).
   items: [{ box: {x0, y0, x1, y1}, move(dx, dy) }] */
function alignBoxes(items, how) {
  if (items.length < 2) return;
  const all = items.map(it => it.box);
  const X0 = Math.min(...all.map(b => b.x0)), X1 = Math.max(...all.map(b => b.x1));
  const Y0 = Math.min(...all.map(b => b.y0)), Y1 = Math.max(...all.map(b => b.y1));
  for (const { box: b, move } of items) {
    if (how === 'left') move(X0 - b.x0, 0);
    if (how === 'right') move(X1 - b.x1, 0);
    if (how === 'hcenter') move((X0 + X1) / 2 - (b.x0 + b.x1) / 2, 0);
    if (how === 'top') move(0, Y0 - b.y0);
    if (how === 'bottom') move(0, Y1 - b.y1);
    if (how === 'vcenter') move(0, (Y0 + Y1) / 2 - (b.y0 + b.y1) / 2);
  }
  if (how === 'dh' || how === 'dv') {
    // equal gaps between neighbours; the outermost two stay where they are
    const [lo, hi] = how === 'dh' ? ['x0', 'x1'] : ['y0', 'y1'];
    const order = items.slice().sort((a, b) => (a.box[lo] + a.box[hi]) - (b.box[lo] + b.box[hi]));
    const first = order[0].box, last = order[order.length - 1].box;
    const sizes = order.map(it => it.box[hi] - it.box[lo]);
    const gap = (last[hi] - first[lo] - sizes.reduce((s, v) => s + v, 0)) / (order.length - 1);
    let pos = first[lo];
    order.forEach((it, i) => { const d = pos - it.box[lo]; it.move(how === 'dh' ? d : 0, how === 'dh' ? 0 : d); pos += sizes[i] + gap; });
  }
}
/* line up the selected tensors (their legs go with them), free texts, lines, arrows and QR / SVD cuts together,
   each by its drawn box. Contract boxes are not lined up (for now) */
function alignSelection(how) {
  const shift = (p, dx, dy) => [p[0] + dx, p[1] + dy];
  const ptsBox = ps => ({ x0: Math.min(...ps.map(p => p[0])), x1: Math.max(...ps.map(p => p[0])), y0: Math.min(...ps.map(p => p[1])), y1: Math.max(...ps.map(p => p[1])) });
  const items = [
    ...selTensors().map(t => ({ box: tensorBox(t), move: (dx, dy) => { t.x += dx; t.y += dy; } })),
    ...selTexts().map(x => ({ box: textWorldBox(x), move: (dx, dy) => { x.x += dx; x.y += dy; } })),
    ...selLines().map(w => {
      const g = lineGeom(w), ps = [];
      for (let i = 0; i <= 24; i++) ps.push(geomAt(g, i / 24).p);
      return { box: ptsBox(ps), move: (dx, dy) => { w.p0 = shift(w.p0, dx, dy); w.p1 = shift(w.p1, dx, dy); } };
    })
  ];
  alignBoxes(items, how);
}
/* the world box of a free text as drawn (its turn included) */
function textWorldBox(x) {
  const b = textBox(x), a = (x.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
    const u = b.cx + i * b.hw, v = b.cy + j * b.hh;
    return [x.x + u * c - v * s, x.y + u * s + v * c];
  });
  return { x0: Math.min(...pts.map(p => p[0])), x1: Math.max(...pts.map(p => p[0])), y0: Math.min(...pts.map(p => p[1])), y1: Math.max(...pts.map(p => p[1])) };
}
/* line up the labels of legs ids by the box of what they show, like alignTexts; each label only goes where it may
   (along its leg, near it), so this lines them up as far as their legs allow */
function alignLegLabels(ids, how) {
  alignBoxes(ids.map(legById).filter(l => l && l.label.text).map(l => ({ box: legLabelBox(l), move: (dx, dy) => {
    const p = legLabelPos(l); setLegLabelAt(l, [p[0] + dx, p[1] + dy]);
  } })), how);
}
/* put leg l's label beside it on side dir ('left' | 'right' | 'top' | 'bottom'): centred across that way on the
   leg's middle (left / right: at its height; top / bottom: below / above it), then pushed out that way until its box
   is LABEL_GAP clear of the line along the whole box. So left of an upright or slanted leg is beside its middle,
   below a leg hanging down is under its end, left of a level leg is past its left end. Only as far as the label may
   go (setLegLabelAt) */
const LABEL_GAP = 6;
function placeLegLabel(l, dir) {
  const g = legGeom(l);
  if (!g || !l.label.text) return;
  const D = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] }[dir], ax = D[0] ? 0 : 1, cx = 1 - ax;
  const b = legLabelBox(l), p = legLabelPos(l), c = [(b.x0 + b.x1) / 2 - p[0], (b.y0 + b.y1) / 2 - p[1]];
  const half = [(b.x1 - b.x0) / 2, (b.y1 - b.y0) / 2], M = geomAt(g, 0.5).p, w = l.sw / 2;
  // the line's farthest reach that way within the box's band across (sampled; the middle is always in it)
  let reach = -Infinity;
  for (let i = 0; i <= 200; i++) {
    const q = geomAt(g, i / 200).p;
    if (Math.abs(q[cx] - M[cx]) <= half[cx] + w) reach = Math.max(reach, q[ax] * D[ax]);
  }
  const at = [0, 0];
  at[cx] = M[cx];
  at[ax] = (reach + w + LABEL_GAP + half[ax]) * D[ax];
  setLegLabelAt(l, [at[0] - c[0], at[1] - c[1]]);
}
/* line up free texts by the box of what they show (texts alone: the Align row under Text) */
function alignTexts(ids, how) {
  alignBoxes(ids.map(textById).filter(Boolean).map(x => ({ box: textWorldBox(x), move: (dx, dy) => { x.x += dx; x.y += dy; } })), how);
}
