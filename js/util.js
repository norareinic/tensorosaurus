'use strict';
/* ---------- Tensorosaurus: shared helpers ---------- */

/* ---------- constants ---------- */
const GOLD = '#ffc400'; // our yellow
const PALETTE = ['mediumslateblue', 'tomato', 'olive', GOLD];
const BEIGE = '#fdf5e6'; // the sidebar beige
const SWATCHES = [...PALETTE, BEIGE, 'black', 'white'];
const EDGE_SWATCHES = ['black', 'white', ...PALETTE]; // edges and lines: black and white first, no beige
const LIGHT_SWATCHES = [BEIGE, 'white']; // these keep an outline so they show on white and beige
const COLOR_NAMES = { [BEIGE]: 'beige', [GOLD]: 'gold' };
const SEL_COLOR = 'mediumslateblue';
const FONT_STACK = "'DejaVu Sans', 'DejaVu Sans Web', Verdana, sans-serif";
const FONT_SIZE = 22; // default size of tensor labels
const TEXT_SIZE = 28; // default size of a free text (Misc Text)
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
const _cc = document.createElement('canvas').getContext('2d');
const _hexCache = new Map();
function colorToHex(c) {
  if (!c || c === 'none') return '#000000';
  if (_hexCache.has(c)) return _hexCache.get(c);
  _cc.fillStyle = '#000000';
  _cc.fillStyle = c;
  let v = _cc.fillStyle;
  if (v[0] !== '#') {
    const m = v.match(/[\d.]+/g) || [0, 0, 0];
    v = '#' + m.slice(0, 3).map(n => (+n | 0).toString(16).padStart(2, '0')).join('');
  }
  _hexCache.set(c, v);
  return v;
}
function colorToRGB(c) {
  const h = colorToHex(c);
  return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
}
function luminance(c) {
  const [r, g, b] = colorToRGB(c).map(v => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function autoTextColor(fill) {
  if (!fill || fill === 'none') return '#000000';
  return luminance(fill) < 0.36 ? '#ffffff' : '#000000';
}
function sameColor(a, b) {
  if (a === b) return true;
  if (!a || !b || a === 'none' || b === 'none') return false;
  return colorToHex(a) === colorToHex(b);
}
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

/* Rich text: supports x_i, x^2, x_{ij}, x^{\dagger}, \alpha … ; returns runs {text, mode:-1|0|1} */
function parseRich(str) {
  str = String(str || '').replace(/\\([A-Za-z]+)/g, (m, n) => (LATEX[n] !== undefined ? LATEX[n] : m));
  const runs = [];
  let buf = '';
  const push = (text, mode) => { if (text) runs.push({ text, mode }); };
  let i = 0;
  while (i < str.length) {
    const ch = str[i];
    if (ch === '\\' && (str[i + 1] === '_' || str[i + 1] === '^')) { buf += str[i + 1]; i += 2; continue; }
    if ((ch === '_' || ch === '^') && i + 1 < str.length) {
      push(buf, 0); buf = '';
      let arg;
      if (str[i + 1] === '{') {
        const j = str.indexOf('}', i + 2);
        if (j < 0) { arg = str.slice(i + 2); i = str.length; } else { arg = str.slice(i + 2, j); i = j + 1; }
      } else {
        arg = String.fromCodePoint(str.codePointAt(i + 1));
        i += 1 + arg.length;
      }
      push(arg, ch === '_' ? -1 : 1);
      continue;
    }
    buf += ch; i++;
  }
  push(buf, 0);
  return runs;
}
const RUN_SCALE = { '-1': 0.68, '0': 1, '1': 0.68 };
const RUN_SHIFT = { '-1': 0.26, '0': 0, '1': -0.4 }; // in em of base size, +y = down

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
function cubicTan(p0, c1, c2, p1, t) {
  const u = 1 - t, a = 3 * u * u, b = 6 * u * t, c = 3 * t * t;
  return [a * (c1[0] - p0[0]) + b * (c2[0] - c1[0]) + c * (p1[0] - c2[0]), a * (c1[1] - p0[1]) + b * (c2[1] - c1[1]) + c * (p1[1] - c2[1])];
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
