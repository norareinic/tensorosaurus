'use strict';
/* ---------- Text: what is typed -> runs -> glyphs, places and boxes -> SVG ----------
   Everything about text but drawing it as pixels or PDF: the LaTeX-like input, the font files, layout (the same for
   the canvas and every export), the boxes round texts and the SVG markup. */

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
/* accents over a letter or several, \hat{m}, \hat m, \hat\psi, \bar{A_i}, drawn as lines (accentItems): the combining mark
   that does the same when typed after a letter; how much of the letters' width it spans and its least width (em); sw: a
   line width of its own; its path for a width w (em): x from -0.5 to 0.5 across it, y in em up from its foot */
const ACCENTS = {
  hat: { mark: '\u0302', share: 0.7, min: 0.3, path: () => [['M', -0.5, 0], ['L', 0, 0.15], ['L', 0.5, 0]] },
  bar: { mark: '\u0304', share: 0.85, min: 0.28, path: () => [['M', -0.5, 0.03], ['L', 0.5, 0.03]] },
  tilde: { mark: '\u0303', share: 0.75, min: 0.36, path: () => {
    const y = v => 0.05 + 0.05 * v; // the same curve up to its middle and, turned half round, after it
    return [['M', -0.5, y(-0.6)], ['C', -0.42, y(0.55), -0.34, y(1), -0.24, y(1)], ['C', -0.153, y(1), -0.078, y(0.51), 0, y(0)],
      ['C', 0.078, y(-0.51), 0.153, y(-1), 0.24, y(-1)], ['C', 0.34, y(-1), 0.42, y(-0.55), 0.5, y(0.6)]];
  } },
  dot: { mark: '\u0307', share: 0, min: 0, sw: 0.12, path: () => [['M', 0, 0.03], ['L', 0, 0.03]] },
  vec: { mark: '\u20d7', share: 0.85, min: 0.4, path: w => [['M', -0.5, 0.08], ['L', 0.5, 0.08], ['M', 0.5 - 0.1 / w, 0.16], ['L', 0.5, 0.08], ['L', 0.5 - 0.1 / w, 0]] }
};
const ACCENT_SW = { sans: 0.065, cm: 0.05 }, ACCENT_GAP = 0.07; // their line width (by font) and the room under them, in em of the text they are on
const MARKS = Object.values(ACCENTS).map(a => a.mark).join(''), TYPED_ACCENTS = new RegExp(`([^\\s{}\\\\_^\\p{M}](?:(?![${MARKS}])\\p{M})*)([${MARKS}]+)`, 'gu');

/* Rich text: supports x_i, x^2, x_{ij}, x^{\dagger}, \alpha …, scripts in scripts as deep as they go (\rho^{T_{N/2}},
   e^{x^{2}}; braces matched, a group without its } runs to the end), accents (\hat{m}, ACCENTS) and \_ \^ for the signs
   themselves; returns runs {text, scale, shift}: the size, of the text's, and the baseline, in em of the text's size
   (+ = down); the last run under an accent has it in accents, inner ones first: {kind, n (how many runs, this one
   included), scale}.
   A subscript and a superscript right after each other (A_i^j, A^j_i) stack as in LaTeX: the second starts where the
   first did (its first run has stack: the number of runs of the first, its last stackEnd), and what follows goes on
   after the wider of the two; when the superscript's lowest baseline comes nearer the subscript's capitals (or
   their accents) than SCRIPT_GAP, both move apart by half of what is missing (as TeX does; \rho^{T_{N/2}}_{AB}) */
const SCRIPT_SCALE = 0.68; // a sub- or superscript's size, of the text it is on
const SCRIPT_SHIFT = { _: 0.26, '^': -0.4 }; // its baseline, in em of the text it is on
const SCRIPT_GAP = 0.12, CAP_HEIGHT = 0.73; // stacked scripts: room between them, in em of the text they are on; DejaVu Sans's capitals
const ACCENT_ROOM = 0.25; // and what an accent adds
function parseRich(str) {
  str = String(str || '').replace(/\\([A-Za-z]+)/g, (m, n) => (LATEX[n] !== undefined ? LATEX[n] : m))
    .replace(TYPED_ACCENTS, (m, ch, marks) => [...marks].reduce((s, c) => `\\${Object.keys(ACCENTS).find(k => ACCENTS[k].mark === c)}{${s}}`, ch));
  const runs = [], push = (text, scale, shift) => { if (text) runs.push({ text, scale, shift }); };
  const groupEnd = (i, end) => { // where the group opened by the { at i ends (its }, else end)
    let depth = 0;
    for (; i < end; i++) if (str[i] === '{') depth++; else if (str[i] === '}' && !--depth) break;
    return i;
  };
  // an accent at i: {kind, from, to (what is under it), next}, else null
  const accentAt = (i, end) => {
    const m = str.slice(i, end).match(/^\\(hat|bar|tilde|dot|vec)(?![A-Za-z]) *(\{|[^\s{}\\_^]\p{M}*)/u);
    if (!m) return null;
    const at = i + m[0].length, to = m[2] === '{' ? groupEnd(at - 1, end) : at;
    return { kind: m[1], from: m[2] === '{' ? at : at - m[2].length, to, next: m[2] === '{' ? Math.min(to + 1, end) : at };
  };
  // the top of runs, accents over them included
  const topOf = rs => Math.min(...rs.map((r, j) => {
    const over = rs.slice(j).reduce((s, q, d) => s + (q.accents || []).filter(a => a.n > d).length, 0);
    return r.shift - (CAP_HEIGHT + ACCENT_ROOM * over) * r.scale;
  }));
  // str from i up to end at this size and baseline
  const read = (i, end, scale, shift) => {
    let buf = '', last = null; // the script just read, nothing after it yet: {ch, from, to} (its runs)
    while (i < end) {
      const ch = str[i];
      if (ch === '\\' && (str[i + 1] === '_' || str[i + 1] === '^')) { buf += str[i + 1]; i += 2; last = null; continue; }
      const acc = ch === '\\' && accentAt(i, end);
      if (acc) {
        push(buf, scale, shift); buf = '';
        const from = runs.length;
        read(acc.from, acc.to, scale, shift);
        const n = runs.length - from, r = runs[runs.length - 1];
        if (n === 1) r.text = { i: 'ı', j: 'ȷ' }[r.text] || r.text; // without its dot
        if (n) r.accents = [...(r.accents || []), { kind: acc.kind, n, scale }];
        i = acc.next; last = null;
        continue;
      }
      if ((ch === '_' || ch === '^') && i + 1 < end) {
        push(buf, scale, shift); buf = '';
        const s = scale * SCRIPT_SCALE, sh = shift + scale * SCRIPT_SHIFT[ch], from = runs.length;
        if (str[i + 1] === '{') {
          const j = groupEnd(i + 1, end);
          read(i + 2, j, s, sh);
          i = Math.min(j + 1, end);
        } else {
          const a = accentAt(i + 1, end), next = a ? a.next : i + 1 + str.slice(i + 1, end).match(/^.\p{M}*/su)[0].length; // a letter, with its accent
          if (a) read(i + 1, next, s, sh); else push(str.slice(i + 1, next), s, sh);
          i = next;
        }
        if (last && last.ch !== ch && last.to > last.from && runs.length > from) { // the other script right after: stacked
          runs[from].stack = last.to - last.from;
          runs[runs.length - 1].stackEnd = true;
          const a = runs.slice(last.from, last.to), b = runs.slice(from), [sup, sb] = ch === '^' ? [b, a] : [a, b];
          const miss = Math.max(...sup.map(r => r.shift)) + SCRIPT_GAP * scale - topOf(sb);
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

/* ---------- fonts ---------- */
/* a text's font (`font`): 'sans', DejaVu Sans, or 'cm', Computer Modern, where italic is TeX's math italic. Its face is
   a number, `faceOf`: 0 and 1 DejaVu Sans and its oblique (italic), 2 and 3 Computer Modern upright and italic. The
   first two are files in fonts/ (else from the CDN), the others always here (fonts/cm.js) */
const FONT_FACES = ['DejaVuSans', 'DejaVuSans-Oblique', 'TensorosaurusCM', 'TensorosaurusCM-Italic'];
const faceOf = it => (it.font === 'cm' ? 2 : 0) + (it.italic ? 1 : 0);
const CM_FAMILY = 'Tensorosaurus CM';
/* the CSS fonts of a face; what Computer Modern does not have comes from DejaVu Sans (glyphFace does the same) */
const fontStack = face => (face > 1 ? `'${CM_FAMILY}', ` : '') + FONT_STACK;
/* how far text leans, x per y, going by its first letter: in Computer Modern lower-case Greek always does, Latin
   letters do in italic, digits, signs and capital Greek never */
const FACE_ANGLE = [0, 11, 14, 14];
const leanOf = (text, face) => (face === 1 || face > 1 && /^\s*[α-ωϵϑϕϖϱℓ∂]/.test(text) || face === 3 && /^\s*[A-Za-zıȷħ]/.test(text) ? Math.tan(FACE_ANGLE[face] * Math.PI / 180) : 0);
let _fontBytes = [null, null, ...CM_FONTS.map(s => Uint8Array.from(atob(s), c => c.charCodeAt(0)))];
async function getFontBytes(face = 0) {
  if (_fontBytes[face]) return _fontBytes[face];
  for (const u of [`fonts/${FONT_FACES[face]}.ttf`, `https://cdn.jsdelivr.net/npm/dejavu-fonts-ttf@2.37.3/ttf/${FONT_FACES[face]}.ttf`]) {
    try {
      const r = await fetch(u);
      if (r.ok) { _fontBytes[face] = new Uint8Array(await r.arrayBuffer()); return _fontBytes[face]; }
    } catch (e) { /* try next */ }
  }
  throw new Error('DejaVu Sans font could not be loaded');
}

const _fonts = []; // _fontBytes, parsed
const loadedFont = (face = 0) => {
  const b = _fontBytes[face];
  return !b ? null : _fonts[face] && _fonts[face].bytes === b ? _fonts[face] : (_fonts[face] = parseTTF(b));
};
/* the face a character is drawn from: DejaVu Sans's for one Computer Modern does not have */
const glyphFace = (ch, face) => { const f = face > 1 && loadedFont(face); return f && !f.gid(ch.codePointAt(0)) ? face - 2 : face; };
/* the faces a scene's texts use */
const textFaces = items => [...new Set(items.filter(i => i.kind === 'text').flatMap(it => it.lines.flat().flatMap(r => [...r.text].map(ch => glyphFace(ch, faceOf(it))))))];

/* ---------- TrueType parsing (just what the PDF writer and raster.js need) ---------- */
function parseTTF(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = o => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  const n = dv.getUint16(4);
  const tables = {};
  for (let i = 0; i < n; i++) { const o = 12 + 16 * i; tables[tag(o)] = { off: dv.getUint32(o + 8), len: dv.getUint32(o + 12) }; }
  const head = tables.head.off, hhea = tables.hhea.off, hmtx = tables.hmtx.off, cmap = tables.cmap.off;
  const upem = dv.getUint16(head + 18);
  const bbox = [dv.getInt16(head + 36), dv.getInt16(head + 38), dv.getInt16(head + 40), dv.getInt16(head + 42)];
  const ascent = dv.getInt16(hhea + 4), descent = dv.getInt16(hhea + 6), nH = dv.getUint16(hhea + 34);
  // pick a unicode cmap subtable
  let sub4 = null, sub12 = null;
  const nSub = dv.getUint16(cmap + 2);
  for (let i = 0; i < nSub; i++) {
    const p = dv.getUint16(cmap + 4 + i * 8), e = dv.getUint16(cmap + 6 + i * 8), off = cmap + dv.getUint32(cmap + 8 + i * 8);
    const fmt = dv.getUint16(off);
    if (fmt === 12 && (p === 3 && e === 10 || p === 0)) sub12 = off;
    if (fmt === 4 && (p === 3 && e === 1 || p === 0)) sub4 = sub4 || off;
  }
  const cache = new Map();
  function gid(cp) {
    if (cache.has(cp)) return cache.get(cp);
    let g = 0;
    if (sub12 !== null) {
      const ng = dv.getUint32(sub12 + 12);
      let lo = 0, hi = ng - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1, o = sub12 + 16 + mid * 12;
        const s = dv.getUint32(o), e = dv.getUint32(o + 4);
        if (cp < s) hi = mid - 1; else if (cp > e) lo = mid + 1; else { g = dv.getUint32(o + 8) + cp - s; break; }
      }
    } else if (sub4 !== null && cp <= 0xffff) {
      const seg2 = dv.getUint16(sub4 + 6);
      const ends = sub4 + 14, starts = ends + seg2 + 2, deltas = starts + seg2, ranges = deltas + seg2;
      for (let i = 0; i < seg2 / 2; i++) {
        if (cp > dv.getUint16(ends + i * 2)) continue;
        const s = dv.getUint16(starts + i * 2);
        if (cp < s) break;
        const delta = dv.getInt16(deltas + i * 2), ro = dv.getUint16(ranges + i * 2);
        if (!ro) g = (cp + delta) & 0xffff;
        else { const gg = dv.getUint16(ranges + i * 2 + ro + (cp - s) * 2); g = gg ? (gg + delta) & 0xffff : 0; }
        break;
      }
    }
    cache.set(cp, g);
    return g;
  }
  const adv = g => dv.getUint16(hmtx + 4 * Math.min(g, nH - 1));
  // glyph outlines (for raster.js): path commands in font units, y up; quadratic pieces as cubics
  const glyf = tables.glyf.off, loca = tables.loca.off, longLoca = dv.getInt16(head + 50) === 1;
  const gOff = g => (longLoca ? dv.getUint32(loca + 4 * g) : dv.getUint16(loca + 2 * g) * 2);
  const outlines = new Map();
  function glyph(g) {
    if (outlines.has(g)) return outlines.get(g);
    const o = glyf + gOff(g), out = [];
    outlines.set(g, out);
    if (gOff(g + 1) <= gOff(g)) return out; // no outline (a space)
    const nc = dv.getInt16(o);
    if (nc < 0) { // made of other glyphs, each moved (and maybe scaled)
      let p = o + 10, f;
      do {
        f = dv.getUint16(p); const part = dv.getUint16(p + 2); p += 4;
        let dx, dy, a = 1, b = 0, c = 0, d = 1;
        if (f & 1) { dx = dv.getInt16(p); dy = dv.getInt16(p + 2); p += 4; } else { dx = dv.getInt8(p); dy = dv.getInt8(p + 1); p += 2; }
        const f2 = q => dv.getInt16(q) / 16384;
        if (f & 8) { a = d = f2(p); p += 2; } else if (f & 0x40) { a = f2(p); d = f2(p + 2); p += 4; } else if (f & 0x80) { a = f2(p); b = f2(p + 2); c = f2(p + 4); d = f2(p + 6); p += 8; }
        if (!(f & 2)) dx = dy = 0; // placed by matching points: not used by DejaVu Sans
        for (const cmd of glyph(part)) out.push(cmd.length < 2 ? cmd : [cmd[0], ...cmd.slice(1).map((v, i, q) => (i % 2 ? b * q[i - 1] + d * v + dy : a * v + c * q[i + 1] + dx))]);
      } while (f & 0x20);
      return out;
    }
    const ends = [];
    for (let i = 0; i < nc; i++) ends.push(dv.getUint16(o + 10 + 2 * i));
    const np = nc ? ends[nc - 1] + 1 : 0; // points
    let p = o + 10 + 2 * nc;
    p += 2 + dv.getUint16(p); // skip the hinting instructions
    const flags = [];
    while (flags.length < np) { const f = bytes[p++]; flags.push(f); if (f & 8) for (let r = bytes[p++]; r > 0; r--) flags.push(f); }
    const coords = (short, same) => {
      let v = 0;
      return flags.map(f => {
        if (f & short) { const d = bytes[p++]; v += f & same ? d : -d; } else if (!(f & same)) { v += dv.getInt16(p); p += 2; }
        return v;
      });
    };
    const xs = coords(2, 16), ys = coords(4, 32);
    let s = 0;
    for (const e of ends) {
      const pts = [];
      for (let i = s; i <= e; i++) pts.push([xs[i], ys[i], flags[i] & 1]);
      s = e + 1;
      if (pts.length < 2) continue;
      // start on a point on the curve (or between the first two, when none is); two off-curve points in a row have
      // one on the curve between them
      const mid = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2, 1];
      let k = pts.findIndex(q => q[2]);
      const start = k >= 0 ? pts[k] : mid(pts[0], pts[1]);
      const seq = k >= 0 ? [...pts.slice(k + 1), ...pts.slice(0, k)] : [...pts.slice(1), pts[0]];
      let cur = start, ctrl = null;
      const quad = (q, e2) => { out.push(['C', cur[0] + 2 / 3 * (q[0] - cur[0]), cur[1] + 2 / 3 * (q[1] - cur[1]), e2[0] + 2 / 3 * (q[0] - e2[0]), e2[1] + 2 / 3 * (q[1] - e2[1]), e2[0], e2[1]]); cur = e2; };
      out.push(['M', start[0], start[1]]);
      for (const q of [...seq, start]) {
        if (q[2]) { if (ctrl) quad(ctrl, q); else { out.push(['L', q[0], q[1]]); cur = q; } ctrl = null; }
        else { if (ctrl) quad(ctrl, mid(ctrl, q)); ctrl = q; }
      }
      out.push(['Z']);
    }
    return out;
  }
  // a glyph's outline box, [x0, y0, x1, y1]; null without an outline (a space)
  const ink = g => (gOff(g + 1) > gOff(g) ? [1, 2, 3, 4].map(i => dv.getInt16(glyf + gOff(g) + 2 * i)) : null);
  return { bytes, upem, bbox, ascent, descent, gid, adv, glyph, ink };
}

/* ---------- layout ---------- */
/* the display items of a leg's label and of a free text (a line of runs for each line of it) */
const legLabelItem = (l, p) => ({ kind: 'text', id: l.id, role: 'llabel', x: p[0], y: p[1], size: l.label.size, color: l.label.color, italic: l.label.italic, font: l.label.font, lines: [parseRich(l.label.text)] });
const textItem = x => ({ kind: 'text', id: x.id, role: 'text', x: x.x, y: x.y, size: x.size, color: x.color, italic: x.italic, font: x.font, lines: String(x.text).split('\n').map(parseRich), align: x.align, rot: x.rot || 0 });
/* the baseline of line i of a text item (with no sub- or superscript): half a capital under its middle */
const lineBase = (it, i) => it.y + it.size * (it.font === 'cm' ? 0.39 : 0.36) + (i - (it.lines.length - 1) / 2) * TEXT_LINE * it.size;

/* how wide text is at a size in a face (faceOf): from the font files when they are loaded here, else as the page
   measures it (canvas.js sets measureTextHook), else about 0.6 em a letter */
let measureTextHook = null;
function textWidth(text, size, face = 0) {
  const s = shapeText(text, face);
  if (s) return s.adv * size;
  return measureTextHook ? measureTextHook(text, size, face) : [...text].length * size * 0.6;
}
/* text as glyphs: {cps, gids, faces, moves, advs, adv} (each one's face, glyphFace; lengths in em), null while a font it
   needs is not loaded here. A combining mark that is not drawn (ACCENTS are) goes on the letter before it: as one
   character where the font has it (Ä), else centred over it, moved there from the pen (its entry in moves, [dx, dy], y
   up; null for the other glyphs) */
function shapeText(text, face) {
  const cps = [], gids = [], faces = [], moves = [], advs = [];
  const boxOf = (f, g) => { const b = f.ink(g); return b && b.map(v => v / f.upem); };
  let base = -1; // where the letter is that marks go on
  for (const ch of text) {
    const cp = ch.codePointAt(0), fc = glyphFace(ch, face), font = loadedFont(fc);
    if (!font) return null;
    let g = font.gid(cp), move = null;
    if (base >= 0 && /\p{M}/u.test(ch)) {
      const one = base === cps.length - 1 ? [...(String.fromCodePoint(cps[base]) + ch).normalize('NFC')] : [], on = loadedFont(faces[base]);
      if (one.length === 1 && (g = on.gid(one[0].codePointAt(0)))) { cps[base] = one[0].codePointAt(0); gids[base] = g; continue; }
      g = font.gid(cp);
      const L = boxOf(on, gids[base]), M = boxOf(font, g);
      if (L && M) { // marks above are drawn for the height of an x
        const dy = M[1] > 0 ? L[3] - boxOf(font, font.gid(0x78))[3] : 0;
        move = [(L[0] + L[2] - M[0] - M[2]) / 2 + leanOf(String.fromCodePoint(cps[base]), face) * ((M[1] + M[3] - L[1] - L[3]) / 2 + dy) - advs[base], dy];
      }
    } else base = cps.length;
    cps.push(cp); gids.push(g); faces.push(fc); moves.push(move); advs.push(font.adv(g) / font.upem);
  }
  return { cps, gids, faces, moves, advs, adv: advs.reduce((s, a) => s + a, 0) };
}
/* the box of a text's outlines from its start on its baseline, in em, y up: {x0, y0, x1, y1}, null without any (spaces);
   from the font files when they are loaded here, else as the page measures it (measureInkHook, set in canvas.js) */
let measureInkHook = null;
function inkBox(text, face) {
  text = text.replace(/ȷ/g, 'ı'); // the hook of a j does not count: accents go over its stem
  const s = shapeText(text, face), b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  if (!s) return measureInkHook ? measureInkHook(text, face) : { x0: 0, y0: 0, x1: textWidth(text, 1, face), y1: CAP_HEIGHT };
  let pen = 0;
  s.gids.forEach((g, i) => {
    const f = loadedFont(s.faces[i]), q = f.ink(g), k = f.upem;
    if (q) { b.x0 = Math.min(b.x0, pen + q[0] / k); b.x1 = Math.max(b.x1, pen + q[2] / k); b.y0 = Math.min(b.y0, q[1] / k); b.y1 = Math.max(b.y1, q[3] / k); }
    pen += s.advs[i];
  });
  return b.x1 > b.x0 ? b : null;
}
/* the runs of one line from x 0, stacked scripts (parseRich) over each other: their x, and the line's width; w(r) is
   a run's width, r.back how far it goes back (textRuns) */
function placeRuns(runs, w) {
  const xs = [];
  let x = 0, right = 0, resume = 0;
  runs.forEach((r, j) => {
    if (r.stack) { resume = x; x = xs[j - r.stack] + (runs[j - r.stack].back || 0); }
    x -= r.back || 0;
    xs.push(x); x += w(r);
    if (r.stackEnd) x = Math.max(x, resume);
    right = Math.max(right, x);
  });
  return { xs, width: right };
}
/* how far a line of runs has to move to look centred on x. Centred by its outline a slanted A looks too far right (it
   leans over its feet), a V too far left; centred as if it stood upright, its feet or arms come too near the edge of
   the tensor. So halfway: each letter slanted back by half, about its own middle height */
function centreShift(runs, face, x) {
  let x0 = Infinity, x1 = -Infinity;
  const add = v => { x0 = Math.min(x0, v); x1 = Math.max(x1, v); };
  for (const r of runs) {
    if (!r.gids) { add(r.x); add(r.x + r.width); continue; } // its font is not loaded here
    let pen = r.x;
    r.gids.forEach((g, i) => {
      const f = loadedFont(r.faces[i]), k = r.size / f.upem, b = f.ink(g), lean = leanOf(String.fromCodePoint(r.cps[i]), face) / 2;
      for (const c of b ? f.glyph(g) : []) for (let j = 1; j < c.length; j += 2) add(pen + (c[j] - lean * (c[j + 1] - (b[1] + b[3]) / 2)) * k);
      pen += r.advs[i] * r.size;
    });
  }
  return x1 > x0 ? x - (x0 + x1) / 2 : 0;
}
/* a text item laid out as Export draws it: each line's runs side by side (stacked scripts over each other), lined up
   on it.x as it.align says, the lines TEXT_LINE apart; all runs of all lines, each {text, size, width, x, y, accents}
   (y = its baseline) and, with the font loaded, its glyphs (shapeText); widths by textWidth, in the
   item's face. A subscript goes back under a letter that leans past its width (CM_LEAN); a tensor
   label in Computer Modern is centred by its look (centreShift) */
function textRuns(it) {
  const face = faceOf(it);
  return it.lines.flatMap((line, i) => {
    const runs = line.map(r => {
      const size = it.size * r.scale;
      return { ...shapeText(r.text, face), text: r.text, accents: r.accents, size, width: textWidth(r.text, size, face), y: lineBase(it, i) + r.shift * it.size, stack: r.stack, stackEnd: r.stackEnd };
    });
    if (face > 1) line.forEach((r, j) => {
      const on = line[j - (r.stack || 0) - 1]; // what a first run of a script is on
      if (on && r.scale < on.scale && r.shift > on.shift) runs[j].back = (CM_LEAN[face - 2][[...on.text].pop()] || 0) * it.size * on.scale;
    });
    const p = placeRuns(runs, r => r.width), x0 = it.x - (it.align === 'left' ? 0 : it.align === 'right' ? p.width : p.width / 2);
    runs.forEach((r, j) => { r.x = x0 + p.xs[j]; });
    const dx = face > 1 && it.role === 'tlabel' ? centreShift(runs, face, it.x) : 0;
    runs.forEach(r => { r.x += dx; });
    return runs;
  });
}

/* a text item's letters as path commands, from the fonts' outlines, where textRuns puts them, turned with the text; null
   while a font it needs is not loaded here */
function textOutline(it) {
  const out = [];
  for (const r of textRuns(it)) {
    if (!r.gids) return null;
    let pen = r.x;
    r.gids.forEach((g, i) => {
      const font = loadedFont(r.faces[i]), k = r.size / font.upem, [mx, my] = r.moves[i] || [0, 0]; // a mark, onto its letter
      const x = pen + mx * r.size - it.x, y = r.y - my * r.size - it.y;
      for (const c of font.glyph(g)) {
        const q = [c[0]];
        for (let j = 1; j < c.length; j += 2) { const p = rotVec([x + c[j] * k, y - c[j + 1] * k], it.rot || 0); q.push(it.x + p[0], it.y + p[1]); }
        out.push(q);
      }
      pen += r.advs[i] * r.size;
    });
  }
  return out;
}

const hasAccents = it => it.lines.some(runs => runs.some(r => r.accents));
/* the accents of a text item as path items (the same id and role: they are part of the text), each as wide as what is
   under it asks for and over its highest letter or inner accent, along the slant of an italic, turned with the text */
function accentItems(it) {
  if (!hasAccents(it)) return [];
  const runs = textRuns(it), face = faceOf(it), out = [];
  runs.forEach((r, j) => (r.accents || []).forEach(a => {
    const on = runs.slice(j - a.n + 1, j + 1), A = ACCENTS[a.kind], em = it.size * a.scale, sw = (A.sw || ACCENT_SW[it.font === 'cm' ? 'cm' : 'sans']) * em;
    const boxes = on.map(q => [q, inkBox(q.text, face)]).filter(([, b]) => b);
    if (!boxes.length) return;
    const x0 = Math.min(...boxes.map(([q, b]) => q.x + b.x0 * q.size)), x1 = Math.max(...boxes.map(([q, b]) => q.x + b.x1 * q.size));
    const top = Math.min(...boxes.map(([q, b]) => q.y - b.y1 * q.size)), low = Math.max(...boxes.map(([q, b]) => q.y - b.y0 * q.size)), mid = (top + low) / 2, lean = leanOf(boxes[0][0].text, face);
    const w = Math.max(A.min * em, A.share * (x1 - x0 - lean * (low - top) / 2)) - sw; // less the round ends (and some of the lean)
    const foot = Math.min(top, ...on.map(q => q.over || Infinity)) - ACCENT_GAP * em - sw / 2;
    let over = foot;
    const at = (u, v) => {
      const y = foot - v * em, p = rotVec([(x0 + x1) / 2 + u * w + lean * (mid - y) - it.x, y - it.y], it.rot || 0);
      over = Math.min(over, y - sw / 2);
      return [it.x + p[0], it.y + p[1]];
    };
    const cmds = A.path(w / em).map(c => [c[0], ...at(c[1], c[2]), ...(c[0] === 'C' ? [...at(c[3], c[4]), ...at(c[5], c[6])] : [])]);
    on.forEach(q => { q.over = over; });
    out.push({ kind: 'path', id: it.id, role: it.role, cmds, fill: 'none', stroke: it.color, sw });
  }));
  return out;
}

/* ---------- boxes ---------- */
/* a text item's box {x0, y0, x1, y1}, in its own frame (its rotation not applied): as drawn on the canvas when the page
   has drawn it (drawnBoxHook, set in canvas.js), else as the exports measure it (also in Node: scripts); null if empty */
let drawnBoxHook = null;
function textItemBox(it) {
  const d = drawnBoxHook && drawnBoxHook(it.role, it.id);
  if (d) return d;
  const b = sceneBBox([{ ...it, rot: 0 }]);
  return b.w >= 0 ? { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h } : null;
}
/* a leg label's box (Align labels, Place label) */
function legLabelBox(l) {
  const p = legLabelPos(l), b = textItemBox(legLabelItem(l, p));
  if (b) return b;
  const hw = Math.max(10, l.label.text.length * l.label.size * 0.275), hh = l.label.size * 0.6;
  return { x0: p[0] - hw, y0: p[1] - hh, x1: p[0] + hw, y1: p[1] + hh };
}
/* a free text's box from its point: centre offset (cx, cy) and half sizes, in its own frame */
function textBox(x) {
  const b = textItemBox(textItem(x));
  return b ? { cx: (b.x0 + b.x1) / 2 - x.x, cy: (b.y0 + b.y1) / 2 - x.y, hw: (b.x1 - b.x0) / 2, hh: (b.y1 - b.y0) / 2 } : { cx: 0, cy: 0, hw: 10, hh: x.size * 0.6 };
}

/* ---------- SVG ---------- */
function textSVG(it, attrs = '') {
  // baselines so that the base-size glyphs of the block are visually centred on y; every line after the first starts
  // at x again (a new text chunk, so text-anchor lines it up on its own); a stacked script steps back (dx) to where
  // the one before it started, and what follows forward past the wider of the two (placeRuns). With
  // accents, and in Computer Modern, every run starts where textRuns puts it: accents stay over their letters however
  // the browser kerns, subscripts go back under theirs
  let inner = '';
  const face = faceOf(it), w = r => textWidth(r.text, it.size * r.scale, face), placed = face > 1 || hasAccents(it) ? textRuns(it) : null;
  it.lines.forEach((runs, i) => {
    const xs = runs.some(r => r.stack) ? placeRuns(runs, w).xs : null;
    let prev = 0;
    runs.forEach((r, j) => {
      const shift = r.shift, dx = xs && j ? xs[j] - xs[j - 1] - w(runs[j - 1]) : 0;
      const p = placed && placed.shift();
      const at = p ? ` x="${r2(p.x)}" y="${r2(p.y)}"` : (i && !j ? ` x="${r2(it.x)}" y="${r2(lineBase(it, i) + shift * it.size)}"` : (shift - prev) ? ` dy="${r2((shift - prev) * it.size)}"` : '') + (Math.abs(dx) > 0.005 ? ` dx="${r2(dx)}"` : '');
      prev = shift;
      inner += `<tspan${at}${r.scale !== 1 ? ` font-size="${r2(it.size * r.scale)}"` : ''}>${escXML(r.text)}</tspan>`;
    });
  });
  const anchor = placed ? 'start' : { left: 'start', right: 'end' }[it.align] || 'middle';
  return `<text x="${r2(it.x)}" y="${r2(lineBase(it, 0))}" font-family="${fontStack(face)}" font-size="${r2(it.size)}"${it.italic ? ' font-style="italic"' : ''} fill="${it.color}" text-anchor="${anchor}"${it.rot ? ` transform="rotate(${r2(it.rot)} ${r2(it.x)} ${r2(it.y)})"` : ''}${attrs}>${inner}</text>`;
}
