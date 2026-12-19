'use strict';
/* ---------- Contract boxes fitted round tensors ---------- */

/* ---------- around tensors ---------- */
// points around a tensor, BOX_PAD outside its edge (a fitted contract box must keep them inside)
const boxRing = t => {
  const out = [];
  for (let i = 0; i < 32; i++) {
    const a = i / 32 * 2 * Math.PI, d = [Math.cos(a), Math.sin(a)];
    const e = isAnchor(t) ? [t.x, t.y] : edgePoint(t, d), g = BOX_PAD + (isAnchor(t) ? 0 : (t.sw || 0) / 2);
    out.push([e[0] + d[0] * g, e[1] + d[1] * g]);
  }
  return out;
};

// largest turn (degrees) between neighbouring little pieces of a drawn closed curve
const sharpest = cmds => {
  const pts = []; let cur = null;
  for (const c of cmds) {
    if (c[0] === 'M') cur = [c[1], c[2]];
    if (c[0] === 'L') { pts.push(cur); cur = [c[1], c[2]]; }
    if (c[0] === 'C') { const [x1, y1, x2, y2, x, y] = c.slice(1); for (let i = 0; i < 24; i++) { const t = i / 24, u = 1 - t; pts.push([u * u * u * cur[0] + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x, u * u * u * cur[1] + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y]); } cur = [x, y]; }
  }
  const q = pts.filter((p, i) => Math.hypot(p[0] - pts[(i + 1) % pts.length][0], p[1] - pts[(i + 1) % pts.length][1]) > 0.05);
  let worst = 0;
  for (let i = 0; i < q.length; i++) {
    const a = q[(i - 1 + q.length) % q.length], b = q[i], c = q[(i + 1) % q.length];
    const t1 = Math.atan2(b[1] - a[1], b[0] - a[0]), t2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
    worst = Math.max(worst, Math.abs(Math.atan2(Math.sin(t2 - t1), Math.cos(t2 - t1))) * 180 / Math.PI);
  }
  return worst;
};

test('Contract box fits snugly round the selected tensors, without narrowing in between', () => {
  const ts = row3();
  addTensor({ x: 0, y: 200 }); // one more, not selected
  select(...ts.map(t => t.id));
  const btn = $('#right .actgroup[data-group="box"] [data-action="boxFit"]');
  ok(btn, 'Contract box under its own group'); eq(btn.textContent, 'Contract box');
  ok($('#right [data-group="box"] .acticon svg rect[stroke-dasharray]'), 'with a small dashed box picture');
  clickRight('boxFit');
  const b = state.boxes[0];
  eq(tensorsInBox(b).map(t => t.id).sort(), ts.map(t => t.id).sort(), 'all three inside, not the far one');
  for (const t of ts) for (const p of boxRing(t)) ok(pointInPoly([p[0] - Math.sign(p[0] - t.x) * 0.5, p[1] - Math.sign(p[1] - t.y) * 0.5], b.pts), 'outlines inside with room');
  const bb = boxBBox(b);
  near(bb.x1 - bb.x0, 192 + 48 + 2 * (BOX_PAD + 2), 1.5, 'snug: width');
  near(bb.y1 - bb.y0, 48 + 2 * (BOX_PAD + 2), 1.5, 'snug: height');
  // how tall the box is along the vertical line at x
  const tall = x0 => { const x = x0 + 0.013, ys = []; b.pts.forEach((p, i) => { const q = b.pts[(i + 1) % b.pts.length]; if ((p[0] - x) * (q[0] - x) < 0) ys.push(p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0])); }); return Math.max(...ys) - Math.min(...ys); };
  for (const x of [-48, 48]) ok(tall(x) >= tall(0) - 1, `as tall between the tensors as at them (${tall(x).toFixed(1)}, ${tall(0).toFixed(1)})`);
  eq(b.shape, 'fit');
  ok(!pointInPoly([0, 200], b.pts));
  eq([...sel], [b.id]);
  select(ts[0].id);
  ok(!$('#right [data-action="boxFit"]'), 'needs two or more tensors');
});

test('Contract box keeps every leg between its tensors inside, with room, and keeps out the others', () => {
  // a tree like a TTN: top, α, β, four at the bottom; box: top, β and the three bottom-right ones
  const top = addTensor({ x: 0, y: 0 }), al = addTensor({ x: -156, y: 144 }), be = addTensor({ x: 156, y: 144 });
  const bot = [-240, -72, 72, 240].map(x => addTensor({ x, y: 288 }));
  addLink(top.id, al.id); addLink(top.id, be.id);
  addLink(al.id, bot[0].id); addLink(al.id, bot[1].id); addLink(be.id, bot[2].id); addLink(be.id, bot[3].id);
  const bent = addLink(top.id, be.id); bent.bend = 40; // a curvy leg inside the box too
  const pick = [top, be, bot[1], bot[2], bot[3]];
  select(...pick.map(t => t.id)); clickRight('boxFit');
  const b = state.boxes[0], ids = new Set(pick.map(t => t.id));
  eq(tensorsInBox(b).map(t => t.id).sort(), [...ids].sort(), 'just the picked tensors');
  const half = 24 + 2 + BOX_PAD - 2; // a band as wide as the tensors along each leg
  for (const l of links().filter(q => ids.has(q.a) && ids.has(q.b))) {
    const g = legGeom(l);
    for (let i = 0; i <= 10; i++) {
      const { p, d } = geomAt(g, i / 10), n = [-d[1], d[0]];
      ok(pointInPoly(p, b.pts), 'the leg is inside');
      ok(pointInPoly([p[0] + n[0] * half, p[1] + n[1] * half], b.pts) && pointInPoly([p[0] - n[0] * half, p[1] - n[1] * half], b.pts), 'with room on both sides');
    }
  }
  for (const t of [al, bot[0]]) ok(outlinePoly(t).every(p => !pointInPoly(p, b.pts)), 'tensors left out stay outside');
  ok(outlinePoly(al, BOX_CARVE - 1.5).every(p => !pointInPoly(p, b.pts)), 'with some room');
});

test('Contract box outlines have no sharp corners', () => {
  const top = addTensor({ x: 0, y: 0 }), al = addTensor({ x: -156, y: 144 }), be = addTensor({ x: 156, y: 144 });
  const bot = [-240, -72, 72, 240].map(x => addTensor({ x, y: 288 }));
  for (const [a, c] of [[top, al], [top, be], [al, bot[0]], [al, bot[1]], [be, bot[2]], [be, bot[3]]]) addLink(a.id, c.id);
  const b = fitBox([top, be, bot[1], bot[2], bot[3]].map(t => t.id));
  ok(sharpest(boxCmds(b)) < 8, 'fitted box: sharpest turn ' + sharpest(boxCmds(b)).toFixed(1) + '°');
  const spacing = b.pts.map((p, i) => Math.hypot(p[0] - b.pts[(i + 1) % b.pts.length][0], p[1] - b.pts[(i + 1) % b.pts.length][1]));
  ok(Math.max(...spacing) < 3 * Math.min(...spacing) + 1, 'points spread evenly along it');
  // uneven points (as from an old box) are drawn smoothly too
  const uneven = [[0, 0], [200, 0], [204, 2], [206, 6], [206, 100], [0, 100]];
  ok(sharpest(smoothClosedCmds(uneven)) < 30, 'uneven points: sharpest turn ' + sharpest(smoothClosedCmds(uneven)).toFixed(1) + '°');
});

test('Contract box around a 2×2 block has no notch', () => {
  const q = [[-48, -48], [48, -48], [-48, 48], [48, 48]].map(([x, y]) => addTensor({ x, y }));
  select(...q.map(t => t.id)); clickRight('boxFit');
  const b = state.boxes[0];
  for (const p of [[0, -48], [0, 48], [-48, 0], [48, 0], [0, 0]]) ok(pointInPoly(p, b.pts), `${p} is inside`);
});
