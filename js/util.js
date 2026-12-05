'use strict';
/* ---------- Tensorosaurus: shared helpers ---------- */

const GOLD = '#ffc400'; // our yellow
const PALETTE = ['mediumslateblue', 'tomato', 'olive', GOLD];
const BEIGE = '#fdf5e6'; // the sidebar beige
const SWATCHES = [...PALETTE, BEIGE, 'black', 'white'];
const LIGHT_SWATCHES = [BEIGE, 'white']; // these keep an outline so they show on white and beige
const COLOR_NAMES = { [BEIGE]: 'beige', [GOLD]: 'gold' };
const colorName = c => COLOR_NAMES[c] || c || '';
const FONT_SIZE = 22; // default size of tensor labels and text
const LEG_FONT_SIZE = 28; // default size of leg labels
const GRID = 24; // dot grid spacing = half a circle tensor
const FONT_STACK = "'DejaVu Sans', 'DejaVu Sans Web', Verdana, sans-serif";
const SEL_COLOR = 'mediumslateblue';
/* a pale version of a colour (mixed with white), used to fill contract boxes */
function paleOf(c, k = 0.12) {
  const rgb = colorToRGB(c).map(v => Math.round((v * k + (1 - k)) * 255));
  return '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r2 = n => Math.round(n * 100) / 100;
const deepClone = o => JSON.parse(JSON.stringify(o));
const SNAP = GRID / 2; // snapping uses the dots and the points halfway between them
const snapV = v => Math.round(v / SNAP) * SNAP;

function escXML(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/* ---------- colours ---------- */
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
