'use strict';
/* ---------- Tensorosaurus: shared helpers ---------- */

/* ---------- constants ---------- */
/* drawing colours are always '#rrggbb' (or 'none'); their names are only shown in tooltips */
const SLATEBLUE = '#7b68ee', TOMATO = '#ff6347', OLIVE = '#808000', GOLD = '#ffc400'; // GOLD: our yellow, not CSS gold
const BEIGE = '#fdf5e6', BLACK = '#000000', WHITE = '#ffffff'; // BEIGE: the sidebar beige
const PALETTE = [SLATEBLUE, TOMATO, OLIVE, GOLD];
const SWATCHES = [...PALETTE, BEIGE, BLACK, WHITE];
const EDGE_SWATCHES = [BLACK, WHITE, ...PALETTE]; // edges and lines: black and white first, no beige
const LIGHT_SWATCHES = [BEIGE, WHITE]; // these keep an outline so they show on white and beige
const COLOR_NAMES = { [SLATEBLUE]: 'mediumslateblue', [TOMATO]: 'tomato', [OLIVE]: 'olive', [GOLD]: 'gold', [BEIGE]: 'beige', [BLACK]: 'black', [WHITE]: 'white' };
const FONT_STACK = "'DejaVu Sans', 'DejaVu Sans Web', Verdana, sans-serif";
const FONT_SIZE = 28; // default size of tensor labels
const TEXT_SIZE = 28; // default size of a free text (Misc Text)
const TEXT_LINE = 1.2; // a free text's lines are this many times its size apart (⇧Enter starts a new one)
const TEXT_ALIGNS = ['left', 'center', 'right']; // how a free text's lines line up: on its point's left, middle or right
const LEG_FONT_SIZE = 28; // default size of leg labels
const GRID = 24; // dot grid spacing = half a circle tensor
const SNAP = GRID / 2; // snapping uses the dots and the points halfway between them

/* ---------- small helpers ---------- */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r2 = n => Math.round(n * 100) / 100;
const deepClone = o => JSON.parse(JSON.stringify(o));
const snapV = v => Math.round(v / SNAP) * SNAP;
function escXML(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/* ---------- colours ---------- */
const colorName = c => COLOR_NAMES[c] || c || '';
/* the CSS colour names, so a file may name its colours (older drawings, hand-written ones): loadDoc makes them hex */
const CSS_COLORS = Object.fromEntries(('aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff ' +
  'beige f5f5dc bisque ffe4c4 black 000000 blanchedalmond ffebcd blue 0000ff blueviolet 8a2be2 brown a52a2a burlywood deb887 ' +
  'cadetblue 5f9ea0 chartreuse 7fff00 chocolate d2691e coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c ' +
  'cyan 00ffff darkblue 00008b darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 darkgreen 006400 darkgrey a9a9a9 ' +
  'darkkhaki bdb76b darkmagenta 8b008b darkolivegreen 556b2f darkorange ff8c00 darkorchid 9932cc darkred 8b0000 ' +
  'darksalmon e9967a darkseagreen 8fbc8f darkslateblue 483d8b darkslategray 2f4f4f darkslategrey 2f4f4f ' +
  'darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 deepskyblue 00bfff dimgray 696969 dimgrey 696969 ' +
  'dodgerblue 1e90ff firebrick b22222 floralwhite fffaf0 forestgreen 228b22 fuchsia ff00ff gainsboro dcdcdc ' +
  'ghostwhite f8f8ff gold ffd700 goldenrod daa520 gray 808080 green 008000 greenyellow adff2f grey 808080 honeydew f0fff0 ' +
  'hotpink ff69b4 indianred cd5c5c indigo 4b0082 ivory fffff0 khaki f0e68c lavender e6e6fa lavenderblush fff0f5 ' +
  'lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080 lightcyan e0ffff lightgoldenrodyellow fafad2 ' +
  'lightgray d3d3d3 lightgreen 90ee90 lightgrey d3d3d3 lightpink ffb6c1 lightsalmon ffa07a lightseagreen 20b2aa ' +
  'lightskyblue 87cefa lightslategray 778899 lightslategrey 778899 lightsteelblue b0c4de lightyellow ffffe0 lime 00ff00 ' +
  'limegreen 32cd32 linen faf0e6 magenta ff00ff maroon 800000 mediumaquamarine 66cdaa mediumblue 0000cd mediumorchid ba55d3 ' +
  'mediumpurple 9370db mediumseagreen 3cb371 mediumslateblue 7b68ee mediumspringgreen 00fa9a mediumturquoise 48d1cc ' +
  'mediumvioletred c71585 midnightblue 191970 mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 navajowhite ffdead ' +
  'navy 000080 oldlace fdf5e6 olive 808000 olivedrab 6b8e23 orange ffa500 orangered ff4500 orchid da70d6 ' +
  'palegoldenrod eee8aa palegreen 98fb98 paleturquoise afeeee palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 ' +
  'peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6 purple 800080 rebeccapurple 663399 red ff0000 rosybrown bc8f8f ' +
  'royalblue 4169e1 saddlebrown 8b4513 salmon fa8072 sandybrown f4a460 seagreen 2e8b57 seashell fff5ee sienna a0522d ' +
  'silver c0c0c0 skyblue 87ceeb slateblue 6a5acd slategray 708090 slategrey 708090 snow fffafa springgreen 00ff7f ' +
  'steelblue 4682b4 tan d2b48c teal 008080 thistle d8bfd8 tomato ff6347 turquoise 40e0d0 violet ee82ee wheat f5deb3 ' +
  'white ffffff whitesmoke f5f5f5 yellow ffff00 yellowgreen 9acd32').split(' ').reduce((a, v, i, all) => (i % 2 ? a : [...a, [v, '#' + all[i + 1]]]), []));
/* a CSS colour name, #rgb or #rrggbb → '#rrggbb'; null when it is none of these */
function colorToHex(c) {
  const s = String(c || '').trim().toLowerCase();
  return CSS_COLORS[s] || (s[0] === '#' ? parseHex(s) : null);
}
/* '#rrggbb' → [r, g, b], 0–1 (PDF and raster export) */
const colorToRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
/* a pale version of a colour (mixed with white), used to fill contract boxes */
function paleOf(c, k = 0.12) {
  const rgb = colorToRGB(c).map(v => Math.round((v * k + (1 - k)) * 255));
  return '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');
}
/* hex colours: '#abc', 'abc', '#aabbcc' or 'aabbcc' → '#aabbcc' (null when not a hex colour) */
function parseHex(s) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(s).trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].replace(/./g, c => c + c) : m[1];
  return '#' + h.toLowerCase();
}
/* '#rrggbb' ↔ hue (0–360), saturation and value (0–1), for the colour picker */
function hexToHsv(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, mx ? d / mx : 0, mx];
}
function hsvToHex(h, s, v) {
  const f = k => { const x = (k + h / 60) % 6; return v - v * s * Math.max(0, Math.min(x, 4 - x, 1)); };
  return '#' + [f(5), f(3), f(1)].map(c => Math.round(c * 255).toString(16).padStart(2, '0')).join('');
}

/* ---------- LaTeX names for rich text ---------- */
const LATEX = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ϵ', varepsilon: 'ε', zeta: 'ζ', eta: 'η',
  theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π',
  rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'ϕ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Upsilon: 'Υ',
  Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω', dagger: '†', ast: '∗', otimes: '⊗', oplus: '⊕', langle: '⟨',
  rangle: '⟩', sum: '∑', prod: '∏', infty: '∞', ell: 'ℓ', hbar: 'ħ', partial: '∂', cdot: '·',
  dots: '…', ldots: '…', prime: '′', approx: '≈', leq: '≤', geq: '≥', to: '→', leftrightarrow: '↔'
};

/* Rich text: supports x_i, x^2, x_{ij}, x^{\dagger}, \alpha …, scripts in scripts as deep as they go (\rho^{T_{N/2}},
   e^{x^{2}}; braces matched, a group without its } runs to the end) and \_ \^ for the signs themselves; returns
   runs {text, scale, shift}: the size, of the text's, and the baseline, in em of the text's size (+ = down).
   A subscript and a superscript right after each other (A_i^j, A^j_i) stack as in LaTeX: the second starts where the
   first did (its first run has stack: the number of runs of the first, its last stackEnd), and what follows goes on
   after the wider of the two; when the superscript's lowest baseline comes nearer the subscript's capitals than
   SCRIPT_GAP, both move apart by half of what is missing (as TeX does; \rho^{T_{N/2}}_{AB}) */
const SCRIPT_SCALE = 0.68; // a sub- or superscript's size, of the text it is on
const SCRIPT_SHIFT = { _: 0.26, '^': -0.4 }; // its baseline, in em of the text it is on
const SCRIPT_GAP = 0.12, CAP_HEIGHT = 0.73; // stacked scripts: room between them, in em of the text they are on; DejaVu Sans's capitals
function parseRich(str) {
  str = String(str || '').replace(/\\([A-Za-z]+)/g, (m, n) => (LATEX[n] !== undefined ? LATEX[n] : m));
  const runs = [], push = (text, scale, shift) => { if (text) runs.push({ text, scale, shift }); };
  // str from i up to end at this size and baseline
  const read = (i, end, scale, shift) => {
    let buf = '', last = null; // the script just read, nothing after it yet: {ch, from, to} (its runs)
    while (i < end) {
      const ch = str[i];
      if (ch === '\\' && (str[i + 1] === '_' || str[i + 1] === '^')) { buf += str[i + 1]; i += 2; last = null; continue; }
      if ((ch === '_' || ch === '^') && i + 1 < end) {
        push(buf, scale, shift); buf = '';
        const s = scale * SCRIPT_SCALE, sh = shift + scale * SCRIPT_SHIFT[ch], from = runs.length;
        if (str[i + 1] === '{') {
          let j = i + 2, depth = 1;
          for (; j < end; j++) if (str[j] === '{') depth++; else if (str[j] === '}' && !--depth) break;
          read(i + 2, j, s, sh);
          i = Math.min(j + 1, end);
        } else {
          const arg = String.fromCodePoint(str.codePointAt(i + 1));
          push(arg, s, sh);
          i += 1 + arg.length;
        }
        if (last && last.ch !== ch && last.to > last.from && runs.length > from) { // the other script right after: stacked
          runs[from].stack = last.to - last.from;
          runs[runs.length - 1].stackEnd = true;
          const a = runs.slice(last.from, last.to), b = runs.slice(from), [sup, sb] = ch === '^' ? [b, a] : [a, b];
          const miss = Math.max(...sup.map(r => r.shift)) + SCRIPT_GAP * scale - Math.min(...sb.map(r => r.shift - CAP_HEIGHT * r.scale));
          if (miss > 0) { sup.forEach(r => { r.shift -= miss / 2; }); sb.forEach(r => { r.shift += miss / 2; }); }
          last = null;
        } else last = { ch, from, to: runs.length };
        continue;
      }
      buf += ch; i++; last = null;
    }
    push(buf, scale, shift);
  };
  read(0, str.length, 1, 0);
  return runs;
}

/* ---------- geometry ---------- */
function rotVec(v, deg) {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c];
}
function norm(v) { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; }
function quadAt(p0, c, p1, t) {
  const u = 1 - t;
  return [u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]];
}
function quadTan(p0, c, p1, t) {
  return [2 * (1 - t) * (c[0] - p0[0]) + 2 * t * (p1[0] - c[0]), 2 * (1 - t) * (c[1] - p0[1]) + 2 * t * (p1[1] - c[1])];
}
function cubicAt(p0, c1, c2, p1, t) {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return [a * p0[0] + b * c1[0] + c * c2[0] + d * p1[0], a * p0[1] + b * c1[1] + c * c2[1] + d * p1[1]];
}
/* where a cubic (one coordinate: a, b, c, d) turns: the t in (0, 1) where its derivative is 0 */
function cubicExtremes(a, b, c, d) {
  const A = -a + 3 * b - 3 * c + d, B = 2 * (a - 2 * b + c), C = b - a;
  if (Math.abs(A) < 1e-12) return Math.abs(B) < 1e-12 ? [] : [-C / B].filter(t => t > 0 && t < 1);
  const D = B * B - 4 * A * C;
  if (D < 0) return [];
  return [(-B + Math.sqrt(D)) / (2 * A), (-B - Math.sqrt(D)) / (2 * A)].filter(t => t > 0 && t < 1);
}
function cubicTan(p0, c1, c2, p1, t) {
  const u = 1 - t, a = 3 * u * u, b = 6 * u * t, c = 3 * t * t;
  return [a * (c1[0] - p0[0]) + b * (c2[0] - c1[0]) + c * (p1[0] - c2[0]), a * (c1[1] - p0[1]) + b * (c2[1] - c1[1]) + c * (p1[1] - c2[1])];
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
/* path commands (M / L / C / Z) → one polygon per subpath, curves cut into `steps` straight pieces */
function flattenCmds(cmds, steps = 8) {
  const polys = [];
  let cur = null, p = [0, 0];
  for (const c of cmds) {
    if (c[0] === 'M') { cur = [[c[1], c[2]]]; polys.push(cur); p = [c[1], c[2]]; }
    else if (c[0] === 'L') { cur.push([c[1], c[2]]); p = [c[1], c[2]]; }
    else if (c[0] === 'C') {
      for (let i = 1; i <= steps; i++) {
        const t = i / steps, u = 1 - t, a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t;
        cur.push([a * p[0] + b * c[1] + d * c[3] + e * c[5], a * p[1] + b * c[2] + d * c[4] + e * c[6]]);
      }
      p = [c[5], c[6]];
    }
  }
  return polys;
}
/* do segments ab and cd cross (or touch)? */
function segsCross(a, b, c, d) {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d);
  return ((d1 <= 0 && d2 >= 0) || (d1 >= 0 && d2 <= 0)) && ((d3 <= 0 && d4 >= 0) || (d3 >= 0 && d4 <= 0));
}
/* does the closed polygon reach into rectangle r {x0, y0, x1, y1}: a corner inside it, or an edge crossing it?
   filled: also when r lies wholly inside the polygon */
function polyTouchesRect(poly, r, filled) {
  if (!poly.length) return false;
  const inR = p => p[0] >= r.x0 && p[0] <= r.x1 && p[1] >= r.y0 && p[1] <= r.y1;
  if (poly.some(inR)) return true;
  const rc = [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1]];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    for (let j = 0; j < 4; j++) if (segsCross(a, b, rc[j], rc[(j + 1) % 4])) return true;
  }
  return !!filled && pointInPoly(rc[0], poly);
}
/* is point p inside the polygon pts (even-odd rule) */
function pointInPoly(p, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], c = pts[j];
    if ((a[1] > p[1]) !== (c[1] > p[1]) && p[0] < (c[0] - a[0]) * (p[1] - a[1]) / (c[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
/* distance from point p to the segment from a to b */
function segDist(p, a, b) {
  const d = [b[0] - a[0], b[1] - a[1]], L2 = d[0] * d[0] + d[1] * d[1];
  const s = L2 ? clamp(((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / L2, 0, 1) : 0;
  return Math.hypot(p[0] - a[0] - d[0] * s, p[1] - a[1] - d[1] * s);
}

/* ---------- misc ---------- */
function downloadBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
let _toastTimer = null;
function toast(msg, ms = 2200) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
