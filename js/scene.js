'use strict';
/* ---------- Scene: state -> display list -> SVG ----------
   path item: {kind:'path', id, role, cmds, fill, stroke, sw, dash}
   text item: {kind:'text', id, role, x, y, size, color, runs, rot?}   (x,y = visual centre; rot in degrees about it)  */

function legCmds(g) {
  if (g.k) return [['M', g.p0[0], g.p0[1]], ['C', g.k[0][0], g.k[0][1], g.k[1][0], g.k[1][1], g.p1[0], g.p1[1]]];
  if (!g.c) return [['M', g.p0[0], g.p0[1]], ['L', g.p1[0], g.p1[1]]];
  const c1 = [g.p0[0] + 2 / 3 * (g.c[0] - g.p0[0]), g.p0[1] + 2 / 3 * (g.c[1] - g.p0[1])];
  const c2 = [g.p1[0] + 2 / 3 * (g.c[0] - g.p1[0]), g.p1[1] + 2 / 3 * (g.c[1] - g.p1[1])];
  return [['M', g.p0[0], g.p0[1]], ['C', c1[0], c1[1], c2[0], c2[1], g.p1[0], g.p1[1]]];
}

/* the white dashes inside a cut, as separate pieces (no dash pattern, so every export draws them the same): one per
   snap step along the line (SNAP across or down, SNAP·√2 at 45°), stretched to fill the length exactly, each centred
   in its share with half a gap at both ends; so a cut one snap longer has exactly one dash more */
const CUT_DASH = 0.35; // of each share, white (plus the round caps)
function cutDashCmds(g) {
  const c = legCmds(g), P0 = [c[0][1], c[0][2]];
  const B = c[1][0] === 'L' ? null : [P0, [c[1][1], c[1][2]], [c[1][3], c[1][4]], [c[1][5], c[1][6]]];
  const at = t => B ? cubicAt(B[0], B[1], B[2], B[3], t) : [g.p0[0] + (g.p1[0] - g.p0[0]) * t, g.p0[1] + (g.p1[1] - g.p0[1]) * t];
  const N = B ? 96 : 1, ts = [0], ls = [0];
  for (let i = 1; i <= N; i++) { const a = at((i - 1) / N), b = at(i / N); ts.push(i / N); ls.push(ls[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const len = ls[N], u = norm([g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]]);
  const step = SNAP / Math.max(Math.abs(u[0]), Math.abs(u[1]), 1e-6), n = Math.max(1, Math.round(len / step)), share = len / n;
  const tAt = s => { // arc length -> t
    let i = 1; while (i < N && ls[i] < s) i++;
    return ts[i - 1] + (ts[i] - ts[i - 1]) * ((s - ls[i - 1]) / ((ls[i] - ls[i - 1]) || 1));
  };
  const out = [];
  for (let k = 0; k < n; k++) {
    const s0 = share * (k + 0.5 - CUT_DASH / 2), s1 = share * (k + 0.5 + CUT_DASH / 2);
    if (!B) { const a = at(s0 / len), b = at(s1 / len); out.push(['M', a[0], a[1]], ['L', b[0], b[1]]); continue; }
    const q = subCubic(B, tAt(s0), tAt(s1));
    out.push(['M', q[0][0], q[0][1]], ['C', q[1][0], q[1][1], q[2][0], q[2][1], q[3][0], q[3][1]]);
  }
  return out;
}
/* the piece of a cubic between t0 and t1, as a cubic (de Casteljau) */
function subCubic(B, t0, t1) {
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const split = (P, t) => { // the part from t to 1
    const a = lerp(P[0], P[1], t), b = lerp(P[1], P[2], t), c = lerp(P[2], P[3], t), d = lerp(a, b, t), e = lerp(b, c, t), f = lerp(d, e, t);
    return [f, e, c, P[3]];
  };
  const tail = split(B, t0), u = t0 >= 1 ? 0 : (t1 - t0) / (1 - t0);
  const r = split([tail[3], tail[2], tail[1], tail[0]], 1 - u); // reversed: keep the part from t0 up to t1
  return [r[3], r[2], r[1], r[0]];
}

/* the pieces of a free line: its line first (role 'line', the one that is hit and haloed), then the arrow head or
   the white dashes and scissors of a cut (role 'linepart') */
function lineItems(w) {
  const g = lineGeom(w), id = w.id, out = [];
  const path = (role, cmds, fill, stroke, sw, dash = null) => out.push({ kind: 'path', id, role, cmds, fill, stroke, sw, dash });
  if (w.kind === 'arrow') {
    const H = 3 * w.sw + 6, hw = H * 0.42, d = geomAt(g, 1).d, n = [-d[1], d[0]], b = [g.p1[0] - d[0] * H, g.p1[1] - d[1] * H];
    path('line', legCmds(trimEnd(g, H * 0.6)), 'none', w.color, w.sw, w.dash ? [w.sw * 3, w.sw * 2.2] : null);
    path('linepart', [['M', g.p1[0], g.p1[1]], ['L', b[0] + n[0] * hw, b[1] + n[1] * hw], ['L', b[0] - n[0] * hw, b[1] - n[1] * hw], ['Z']], w.color, 'none', 0);
    return out;
  }
  if (w.kind !== 'cut') {
    path('line', legCmds(g), 'none', w.color, w.sw, w.dash ? [w.sw * 3, w.sw * 2.2] : null);
    return out;
  }
  path('line', legCmds(g), 'none', w.color, w.sw);
  path('linepart', cutDashCmds(g), 'none', 'white', w.sw * 0.4);
  // scissors a little before the start, pointing along the line: drawn in a frame along the line (x into it, the
  // start at 0), sized for CUT_SW and scaled with the width; plain lines in the line's colour, all one width: two
  // rings, and two legs, each from its ring through the pivot to the tip of its blade
  const u = geomAt(g, 0).d, v = [-u[1], u[0]], k = w.sw / CUT_SW, lw = 1.8 * k;
  const P = (x, y) => [g.p0[0] + (u[0] * x + v[0] * y) * k, g.p0[1] + (u[1] * x + v[1] * y) * k];
  const map = cmds => cmds.map(c => {
    if (c[0] === 'Z') return c;
    const q = [c[0]];
    for (let i = 1; i < c.length; i += 2) q.push(...P(c[i], c[i + 1]));
    return q;
  });
  const ring = (cx, cy, r) => map(ellipseCmds(r, r).map(c => c[0] === 'Z' ? c : [c[0], ...c.slice(1).map((x, i) => x + (i % 2 ? cy : cx))]));
  const piv = [-SCISSOR_GAP - 10, 0];
  for (const side of [-1, 1]) {
    const R = [piv[0] - 11, 4.6 * side], r = 3.4, tip = [-SCISSOR_GAP, -2.8 * side];
    const a = norm([piv[0] - R[0], piv[1] - R[1]]);
    path('linepart', map([['M', R[0] + a[0] * r, R[1] + a[1] * r], ['L', ...piv], ['L', ...tip]]), 'none', w.color, lw);
    path('linepart', ring(R[0], R[1], r), 'none', w.color, lw);
  }
  if (w.label) { // QR / SVD, beside the middle on the reading side (above, or right of an upright cut) unless dragged
    const p = lineLabelPos(w, g);
    out.push({ kind: 'text', id, role: 'linelabel', x: p[0], y: p[1], size: FONT_SIZE, color: w.color, runs: parseRich(w.label) });
  }
  return out;
}

/* filter: null (everything) or {tensors:Set, legs:Set, texts:Set, boxes:Set, lines:Set} */
function buildScene(filter, forExport) {
  const items = [];
  const inc = (kind, id) => !filter || (filter[kind] && filter[kind].has(id));

  // contract boxes go below everything else
  for (const b of state.boxes) {
    if (!inc('boxes', b.id) || b.pts.length < 3) continue;
    items.push({ kind: 'path', id: b.id, role: 'box', cmds: boxCmds(b), fill: b.color === 'none' ? 'none' : paleOf(b.color), stroke: b.stroke || BOX_EDGE, sw: b.sw, dash: BOX_DASH.map(v => v * b.sw / BOX_SW) });
  }

  for (const l of state.legs) {
    if (!inc('legs', l.id)) continue;
    const g = legGeom(l);
    if (!g) continue;
    items.push({ kind: 'path', id: l.id, role: 'leg', cmds: legCmds(g), fill: 'none', stroke: l.color, sw: l.sw, dash: l.dash ? [l.sw * 3, l.sw * 2.2] : null, open: !l.b });
  }
  for (const t of state.tensors) {
    if (!inc('tensors', t.id)) continue;
    if (isAnchor(t)) { if (!forExport) items.push({ kind: 'anchor', id: t.id, x: t.x, y: t.y }); continue; }
    items.push({ kind: 'path', id: t.id, role: 'tensor', cmds: tensorCmds(t), fill: t.fill, stroke: t.stroke, sw: t.sw, dash: null });
  }
  // free lines over the tensors (a cut goes across one), under all text
  for (const w of state.lines) if (inc('lines', w.id)) items.push(...lineItems(w));
  for (const t of state.tensors) {
    if (!inc('tensors', t.id) || !t.label || !t.label.text) continue;
    items.push({ kind: 'text', id: t.id, role: 'tlabel', x: t.x, y: t.y, size: t.label.size, color: t.label.color || 'black', runs: parseRich(t.label.text) });
  }
  for (const l of state.legs) {
    if (!inc('legs', l.id) || !l.label || !l.label.text) continue;
    const g = legGeom(l);
    if (!g) continue;
    const p = legLabelPos(l, g);
    items.push({ kind: 'text', id: l.id, role: 'llabel', x: p[0], y: p[1], size: l.label.size, color: l.label.color, runs: parseRich(l.label.text) });
  }
  for (const x of state.texts) {
    if (!inc('texts', x.id)) continue;
    items.push({ kind: 'text', id: x.id, role: 'text', x: x.x, y: x.y, size: x.size, color: x.color, runs: parseRich(x.text), rot: x.rot || 0 });
  }
  return items;
}

function textSVG(it, attrs = '') {
  // baseline so that the base-size glyphs are visually centred on y
  const base = it.y + it.size * 0.36;
  let prev = 0, inner = '';
  for (const r of it.runs) {
    const shift = RUN_SHIFT[r.mode], sz = it.size * RUN_SCALE[r.mode];
    const dy = (shift - prev) * it.size;
    prev = shift;
    inner += `<tspan${dy ? ` dy="${r2(dy)}"` : ''}${r.mode ? ` font-size="${r2(sz)}"` : ''}>${escXML(r.text)}</tspan>`;
  }
  return `<text x="${r2(it.x)}" y="${r2(base)}" font-family="${FONT_STACK}" font-size="${r2(it.size)}" fill="${it.color}" text-anchor="middle"${it.rot ? ` transform="rotate(${r2(it.rot)} ${r2(it.x)} ${r2(it.y)})"` : ''}${attrs}>${inner}</text>`;
}

function itemSVG(it, editor) {
  if (it.kind === 'path') {
    const d = cmdsToD(it.cmds);
    const da = it.dash ? ` stroke-dasharray="${it.dash.map(r2).join(' ')}"` : '';
    const stroke = it.stroke && it.stroke !== 'none' && it.sw > 0 ? ` stroke="${it.stroke}" stroke-width="${r2(it.sw)}" stroke-linecap="round" stroke-linejoin="round"${da}` : '';
    const data = editor ? ` data-id="${it.id}" data-role="${it.role}"` : '';
    // a contract box without a fill still takes clicks all over, like a filled one (in the editor only)
    const all = editor && it.role === 'box' && (!it.fill || it.fill === 'none') ? ' pointer-events="all"' : '';
    let s = `<path d="${d}" fill="${it.fill || 'none'}"${stroke}${data}${all}/>`;
    if (editor && it.role === 'line') s += `<path d="${d}" class="hit" data-id="${it.id}" data-role="line"/>`;
    if (editor && it.role === 'leg') {
      s += `<path d="${d}" class="hit" data-id="${it.id}" data-role="leg"/>`;
      if (it.open) { const e = it.cmds[it.cmds.length - 1]; s += `<circle class="endhit" cx="${r2(e[e.length - 2])}" cy="${r2(e[e.length - 1])}" r="7" data-id="${it.id}" data-role="end"/>`; }
    }
    return s;
  }
  if (it.kind === 'text') {
    return textSVG(it, editor ? ` data-id="${it.id}" data-role="${it.role}" class="label"` : '');
  }
  if (it.kind === 'anchor' && editor) {
    return `<circle cx="${r2(it.x)}" cy="${r2(it.y)}" r="4.5" class="anchor" data-id="${it.id}" data-role="tensor"/>`;
  }
  return '';
}

/* ---------- export filter ---------- */
function exportFilter() {
  if (!settings.selOnly || !sel.size) return null;
  const tensors = new Set(), legs = new Set(), texts = new Set(), boxes = new Set(), lines = new Set();
  for (const id of sel) {
    const k = kindOf(id);
    if (k === 'tensor') tensors.add(id);
    if (k === 'text') texts.add(id);
    if (k === 'box') boxes.add(id);
    if (k === 'line') lines.add(id);
  }
  for (const id of sel) {
    if (kindOf(id) !== 'leg') continue;
    const l = L(id); if (!l) continue;
    legs.add(id);
    tensors.add(l.a); if (l.b) tensors.add(l.b);
  }
  for (const l of state.legs) if (tensors.has(l.a) && (!l.b || tensors.has(l.b))) legs.add(l.id);
  return { tensors, legs, texts, boxes, lines };
}
