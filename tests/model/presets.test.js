'use strict';
/* ---------- Pre-defined networks ---------- */

test('MPS: n sites, n−1 links, n physical legs down, mediumslateblue', () => {
  $('#netMpsN').value = 5; addNet('mps');
  eq(state.tensors.length, 5); eq(links().length, 4); eq(openLegs().length, 5);
  ok(openLegs().every(l => l.end[1] > 0 && Math.abs(l.end[0]) < 1e-9), 'legs point straight down');
  ok(state.tensors.every(t => t.fill === SLATEBLUE), 'colour');
  ok(state.tensors.every(t => t.w === 48 && t.sw === 4), 'default size');
});

test('MPS uses the sites field', () => {
  $('#netMpsN').value = 3; addNet('mps');
  eq(state.tensors.length, 3);
  reset(); $('#netMpsN').value = 999; addNet('mps');
  eq(state.tensors.length, 40, 'clamped to 40');
});

test('MPO: n square sites, legs up and down, tomato', () => {
  $('#netMpoN').value = 4; addNet('mpo');
  eq(state.tensors.length, 4); eq(links().length, 3); eq(openLegs().length, 8);
  ok(state.tensors.every(t => t.shape === 'square'), 'squares');
  eq(openLegs().filter(l => l.end[1] < 0).length, 4, 'up');
  eq(openLegs().filter(l => l.end[1] > 0).length, 4, 'down');
  ok(state.tensors.every(t => t.fill === TOMATO), 'colour');
});

test('PEPS: a × b grid, olive', () => {
  $('#netLx').value = 4; $('#netLy').value = 3; addNet('peps');
  eq(state.tensors.length, 12); eq(links().length, 3 * 3 + 4 * 2); eq(openLegs().length, 12);
  ok(state.tensors.every(t => t.fill === OLIVE), 'colour');
  eq(new Set(state.tensors.map(t => t.x)).size, 4, 'columns');
  eq(new Set(state.tensors.map(t => t.y)).size, 3, 'rows');
  for (const l of openLegs()) ok(l.end[0] > 0 && l.end[1] > 0, 'physical legs point to the bottom right');
});

test('TTN: number of layers, gold, spread narrowly', () => {
  $('#netDepth').value = 3; addNet('ttn');
  eq(state.tensors.length, 2 + 4 + 8); eq(links().length, 1 + 4 + 8); eq(openLegs().length, 16);
  ok(state.tensors.every(t => state.legs.filter(l => l.a === t.id || l.b === t.id).length === 3), 'three legs on every tensor: no root with two');
  const top = state.tensors.filter(t => t.y === Math.min(...state.tensors.map(u => u.y)));
  eq([top.length, linksBetween(top[0].id, top[1].id).length], [2, 1], 'the two on top linked to each other');
  const g = legGeom(linksBetween(top[0].id, top[1].id)[0]), m = geomAt(g, 0.5).p;
  near(m[0], (top[0].x + top[1].x) / 2, 0.1, 'an even arc');
  near(top[0].y - m[1], Math.abs(top[1].x - top[0].x) * 60 / 192, 0.1, 'its height in proportion: 60 pt for two layers');
  near(g.p0[1], g.p1[1], 0.01, 'its ends level'); near(top[0].y - g.p0[1], 24 * Math.SQRT1_2, 0.3, 'from the upper corners');
  const bottom = state.tensors.filter(t => t.y === Math.max(...state.tensors.map(u => u.y))).map(t => t.x).sort((a, b) => a - b);
  ok(bottom[1] - bottom[0] < 112, `bottom spacing ${bottom[1] - bottom[0]}`);
  eq((bottom[1] - bottom[0]) % GRID, 0, 'on the grid');
  ok(state.tensors.every(t => t.fill === GOLD), 'colour');
  eq(new Set(state.tensors.map(t => t.y)).size, 3, 'layers');
});

test('networks sit on the dot grid, their tensors apart', () => {
  for (const k of ['mps', 'mpo', 'peps', 'ttn']) {
    reset(); addNet(k);
    const xs = [...new Set(state.tensors.map(t => t.x))].sort((a, b) => a - b);
    ok(xs.every(x => Math.abs((x - xs[0]) % GRID) < 1e-6), `${k} columns are grid steps apart`);
    if (k === 'mps') ok(xs.length === 5 && xs.every((x, i) => !i || x - xs[i - 1] >= 48 + 20), 'a gap between neighbours');
  }
});
