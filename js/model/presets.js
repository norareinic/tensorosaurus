'use strict';
/* ---------- Pre-defined tensor networks: the MPS, MPO, PEPS and TTN of the sidebar ---------- */

/* neighbouring tensors are this far apart: on the grid */
const NET_STEP = 4 * GRID;

/* a row of n tensors S apart, centred on o, each linked to the next; physDir: 'n' | 's' | null for an open leg
   on each. Returns their ids */
function buildChain(o, n, S, shape, fill, physDir) {
  const ids = [];
  const x0 = o[0] - (n - 1) * S / 2;
  for (let i = 0; i < n; i++) {
    const t = addTensor({ shape, x: x0 + i * S, y: o[1], fill });
    ids.push(t.id);
    if (physDir) addOpenLeg(t.id, physDir);
  }
  for (let i = 0; i + 1 < n; i++) addLink(ids[i], ids[i + 1]);
  return ids;
}

/* opt (from netOptions): type, fill, n (MPS / MPO sites), lx × ly (PEPS), depth (TTN layers: 2, 4, 8 … tensors);
   opt.at: where the network's middle goes (default: middle of the view). Returns the new tensors' ids */
function addPreset(opt) {
  const c = opt.at || viewCenterWorld();
  const o = settings.snap ? [snapV(c[0]), snapV(c[1])] : c;
  const before = new Set(state.tensors.map(t => t.id));
  switch (opt.type) {
    case 'mps': buildChain(o, opt.n, NET_STEP, 'circle', opt.fill, 's'); break; // physical legs down
    case 'mpo': buildChain(o, opt.n, NET_STEP, 'square', opt.fill, null).forEach(id => { addOpenLeg(id, 'n'); addOpenLeg(id, 's'); }); break;
    case 'peps': buildPEPS(o, opt); break;
    case 'ttn': buildTTN(o, opt); break;
  }
  return state.tensors.filter(t => !before.has(t.id)).map(t => t.id);
}

function buildPEPS(o, opt) {
  const S = NET_STEP, lx = opt.lx, ly = opt.ly;
  const x0 = o[0] - (lx - 1) * S / 2, y0 = o[1] - (ly - 1) * S / 2;
  const grid = [];
  for (let j = 0; j < ly; j++) {
    grid.push([]);
    for (let i = 0; i < lx; i++) {
      const t = addTensor({ shape: 'circle', x: x0 + i * S, y: y0 + j * S, fill: opt.fill });
      grid[j].push(t.id);
      addOpenLeg(t.id, 'se'); // physical legs to the bottom right, as the leg pad adds them
    }
  }
  for (let j = 0; j < ly; j++) for (let i = 0; i < lx; i++) {
    if (i + 1 < lx) addLink(grid[j][i], grid[j][i + 1]);
    if (j + 1 < ly) addLink(grid[j][i], grid[j + 1][i]);
  }
}

/* a binary tree of three-legged tensors: the two on top linked by an arc (no root: with its two legs it would be just
   a matrix on that link), two open legs under each tensor of the bottom layer */
function buildTTN(o, opt) {
  const d = opt.depth;
  const dy = NET_STEP, width = Math.pow(2, d) * NET_STEP;
  const yTop = o[1] - (d - 1) * dy / 2;
  let prev = [];
  for (let lvl = 0; lvl < d; lvl++) {
    const cnt = Math.pow(2, lvl + 1), sp = width / cnt;
    const cur = [];
    for (let j = 0; j < cnt; j++) {
      const t = addTensor({ shape: 'circle', x: o[0] - width / 2 + (j + 0.5) * sp, y: yTop + lvl * dy, fill: opt.fill });
      cur.push(t.id);
      if (lvl > 0) addLink(prev[j >> 1], t.id);
      else if (j) { // an arc from their upper corners, its middle 60 pt up for tensors 192 apart
        legMiddleTo(addLink(cur[0], t.id, { tan: [DIRS.ne.slice(), DIRS.nw.slice()] }), [t.x - sp / 2, t.y - sp * 5 / 16]);
      }
      if (lvl === d - 1) {
        // as low as a leg straight down, a grid step to either side: where snapEnd puts a dragged end too
        for (const x of [-GRID, GRID]) { const y = GRID + LEG_OUT; addOpenLeg(t.id, [x, y], { len: Math.hypot(x, y) }); }
      }
    }
    prev = cur;
  }
}
