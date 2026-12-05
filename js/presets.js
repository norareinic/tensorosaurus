'use strict';
/* ---------- Pre-defined tensor networks ----------
   The sidebar offers MPS, MPO, PEPS and TTN in the circle style. The other networks
   (norm, expectation value, MERA) and styles are kept here for later. */

function accentFor(fill) { return sameColor(fill, 'tomato') ? GOLD : 'tomato'; }
function secondFor(fill) { return sameColor(fill, GOLD) ? 'olive' : GOLD; }

/* site tensor props for a chain-like network in a given style.
   i: site index, n: number of sites, c: orthogonality centre */
function siteProps(style, i, n, c, fill) {
  if (style === 'square') return { shape: 'square', fill };
  if (style === 'svd') {
    if (i < c) return { shape: 'triangle', rot: 0, fill };      // left-isometry, points right
    if (i > c) return { shape: 'triangle', rot: 180, fill };    // right-isometry, points left
    return { shape: 'circle', fill: accentFor(fill) };          // orthogonality centre
  }
  return { shape: 'circle', fill };
}

/* builds a chain; returns {ids, links}.  physDir: 'n' | 's' | null */
function buildChain(o, n, S, style, fill, physDir, pbc) {
  const ids = [];
  const x0 = o[0] - (n - 1) * S / 2;
  const c = Math.floor((n - 1) / 2);
  for (let i = 0; i < n; i++) {
    const t = addTensor(Object.assign({ x: x0 + i * S, y: o[1] }, siteProps(style, i, n, c, fill)));
    ids.push(t.id);
    if (physDir) addOpenLeg(t.id, physDir);
  }
  for (let i = 0; i + 1 < n; i++) {
    const l = addLink(ids[i], ids[i + 1]);
    if (style === 'singval') splitLink(l.id, 'dot');
  }
  if (pbc && n > 2) {
    const sgn = physDir === 's' ? -1 : 1;
    addLink(ids[0], ids[n - 1], { bend: sgn * (46 + n * 2) });
  }
  return ids;
}

/* opt.at: where the network's origin goes (default: middle of the view) */
function addPreset(opt) {
  const c = opt.at || viewCenterWorld();
  const o = settings.snap ? [snapV(c[0]), snapV(c[1])] : c;
  const before = new Set(state.tensors.map(t => t.id));
  const fill = opt.fill;
  const S = opt.style === 'singval' ? 144 : 96; // multiples of the 24 pt grid
  switch (opt.type) {
    case 'mps': buildChain(o, opt.n, S, opt.style, fill, opt.phys === 'down' ? 's' : 'n', opt.pbc); break;
    case 'mpo': {
      const style = opt.style === 'svd' ? 'square' : opt.style;
      const ids = buildChain(o, opt.n, S, style, fill, null, opt.pbc);
      ids.map(T).filter(t => !isDot(t)).forEach(t => { addOpenLeg(t.id, 'n'); addOpenLeg(t.id, 's'); });
      break;
    }
    case 'norm': {
      const ket = buildChain([o[0], o[1] + 48], opt.n, S, opt.style, fill, null, opt.pbc);
      const bra = buildChain([o[0], o[1] - 48], opt.n, S, opt.style, fill, null, opt.pbc);
      linkColumns(ket, bra);
      break;
    }
    case 'expect': {
      const ket = buildChain([o[0], o[1] + 96], opt.n, S, opt.style, fill, null, opt.pbc);
      const mpoStyle = opt.style === 'svd' ? 'square' : opt.style === 'singval' ? 'circle' : opt.style;
      const mpo = buildChain(o, opt.n, S, mpoStyle, secondFor(fill), null, opt.pbc);
      const bra = buildChain([o[0], o[1] - 96], opt.n, S, opt.style, fill, null, opt.pbc);
      // with singular-value dots the rows have the same layout, so columns match up
      linkColumns(ket, mpo); linkColumns(mpo, bra);
      break;
    }
    case 'peps': buildPEPS(o, opt, fill); break;
    case 'ttn': buildTTN(o, opt, fill); break;
    case 'mera': buildMERA(o, opt, fill); break;
  }
  return state.tensors.filter(t => !before.has(t.id)).map(t => t.id);
}

function linkColumns(lowIds, highIds) {
  const lows = lowIds.map(T).filter(t => !isDot(t)), highs = highIds.map(T).filter(t => !isDot(t));
  for (let i = 0; i < Math.min(lows.length, highs.length); i++) addLink(lows[i].id, highs[i].id);
}

function buildPEPS(o, opt, fill) {
  const S = 96, lx = opt.lx, ly = opt.ly;
  const x0 = o[0] - (lx - 1) * S / 2, y0 = o[1] - (ly - 1) * S / 2;
  const grid = [];
  const shape = opt.style === 'square' ? 'square' : 'circle';
  for (let j = 0; j < ly; j++) {
    grid.push([]);
    for (let i = 0; i < lx; i++) {
      const t = addTensor({ shape, x: x0 + i * S, y: y0 + j * S, fill });
      grid[j].push(t.id);
      if (opt.physOn) addOpenLeg(t.id, [0.8, 0.6], { len: 54 }); // physical legs to the bottom right
    }
  }
  for (let j = 0; j < ly; j++) for (let i = 0; i < lx; i++) {
    if (i + 1 < lx) { const l = addLink(grid[j][i], grid[j][i + 1]); if (opt.style === 'singval') splitLink(l.id, 'dot'); }
    if (j + 1 < ly) { const l = addLink(grid[j][i], grid[j + 1][i]); if (opt.style === 'singval') splitLink(l.id, 'dot'); }
  }
  if (opt.pbc) {
    for (let j = 0; j < ly; j++) if (lx > 2) addLink(grid[j][0], grid[j][lx - 1], { bend: -(30 + 6 * j) });
    for (let i = 0; i < lx; i++) if (ly > 2) addLink(grid[0][i], grid[ly - 1][i], { bend: 30 + 6 * i });
  }
}

function buildTTN(o, opt, fill) {
  const d = opt.depth;
  const Sb = 96, dy = 96; // grid-aligned; narrower than before
  const nBottom = Math.pow(2, d - 1);
  const width = nBottom * Sb;
  const yTop = o[1] - (d - 1) * dy / 2;
  let prev = [];
  for (let lvl = 0; lvl < d; lvl++) {
    const cnt = Math.pow(2, lvl), sp = width / cnt;
    const cur = [];
    for (let j = 0; j < cnt; j++) {
      const x = o[0] - width / 2 + (j + 0.5) * sp, y = yTop + lvl * dy;
      let props;
      if (opt.style === 'svd') props = lvl === 0 ? { shape: 'circle', fill: accentFor(fill) } : { shape: 'triangle', rot: 270, w: 46, h: 54, fill };
      else props = { shape: opt.style === 'square' ? 'square' : 'circle', fill };
      const t = addTensor(Object.assign({ x, y }, props));
      cur.push(t.id);
      if (lvl > 0) {
        const parent = prev[j >> 1];
        const l = addLink(parent, t.id);
        if (opt.style === 'singval') splitLink(l.id, 'dot');
      }
      if (lvl === d - 1) {
        addOpenLeg(t.id, [-0.45, 0.9], { len: 62 });
        addOpenLeg(t.id, [0.45, 0.9], { len: 62 });
      }
    }
    prev = cur;
  }
}

/* binary MERA built bottom-up from wires */
function buildMERA(o, opt, fill) {
  const N = opt.meraN, S = 64, layerH = 160;
  const triangle = opt.style !== 'circle' && opt.style !== 'singval';
  const uFill = secondFor(fill);
  let wires = [];
  const x0 = o[0] - (N - 1) * S / 2;
  let y = o[1] + 120;
  const bottom = y + 36; // all physical legs end on this line
  for (let i = 0; i < N; i++) wires.push({ x: x0 + i * S, node: null, ao: [0, 0] });

  const attach = (wire, tid, aoB) => {
    if (wire.node) addLink(wire.node, tid, { aoA: wire.ao.slice(), aoB });
    else {
      const l = addOpenLeg(tid, 's', { len: 40 });
      l.aoA = aoB;
      l.end = [0, Math.max(20, bottom - (T(tid).y + aoB[1]))];
    }
  };
  while (wires.length > 2) {
    // disentanglers on pairs (1,2), (3,4), …
    for (let i = 1; i + 1 < wires.length; i += 2) {
      const a = wires[i], b = wires[i + 1];
      const cx = (a.x + b.x) / 2, w = b.x - a.x + 22;
      const u = addTensor({ shape: 'rect', x: cx, y, w, h: 24, fill: uFill });
      attach(a, u.id, [a.x - cx, 6]); attach(b, u.id, [b.x - cx, 6]);
      wires[i] = { x: a.x, node: u.id, ao: [a.x - cx, -6] };
      wires[i + 1] = { x: b.x, node: u.id, ao: [b.x - cx, -6] };
    }
    y -= layerH / 2;
    // isometries on pairs (0,1), (2,3), …
    const next = [];
    for (let i = 0; i < wires.length; i += 2) {
      const a = wires[i], b = wires[i + 1];
      if (!b) { next.push(a); continue; }
      const cx = (a.x + b.x) / 2, base = b.x - a.x + 22;
      const props = triangle ? { shape: 'triangle', rot: 270, w: 34, h: base, fill } : { shape: 'circle', fill };
      const wT = addTensor(Object.assign({ x: cx, y }, props));
      const ay = triangle ? 8 : 0;
      attach(a, wT.id, [triangle ? a.x - cx : 0, ay]); attach(b, wT.id, [triangle ? b.x - cx : 0, ay]);
      next.push({ x: cx, node: wT.id, ao: [0, 0] });
    }
    wires = next;
    y -= layerH / 2;
  }
  // top tensor
  const cx = wires.reduce((s, w) => s + w.x, 0) / wires.length;
  const top = addTensor({ shape: 'circle', x: cx, y: y + 10, fill: accentFor(fill) });
  wires.forEach(w => attach(w, top.id, [0, 0]));
}
