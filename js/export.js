'use strict';
/* ---------- Export: SVG, PNG, PDF (vector, with embedded DejaVu Sans), clipboard ---------- */

const FONT_URLS = [
  'fonts/DejaVuSans.ttf',
  'https://cdn.jsdelivr.net/npm/dejavu-fonts-ttf@2.37.3/ttf/DejaVuSans.ttf'
];
let _fontBytes = null;
async function getFontBytes() {
  if (_fontBytes) return _fontBytes;
  for (const u of FONT_URLS) {
    try {
      const r = await fetch(u);
      if (r.ok) { _fontBytes = new Uint8Array(await r.arrayBuffer()); return _fontBytes; }
    } catch (e) { /* try next */ }
  }
  throw new Error('DejaVu Sans font could not be loaded');
}

/* ---------- common preparation ---------- */
let _measureSvg = null;
function measureBBox(markup) {
  if (!_measureSvg) {
    _measureSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    _measureSvg.setAttribute('style', 'position:absolute;left:-10000px;top:-10000px;width:10px;height:10px;visibility:hidden');
    document.body.appendChild(_measureSvg);
  }
  _measureSvg.innerHTML = `<g>${markup}</g>`;
  const bb = _measureSvg.firstChild.getBBox();
  return { x: bb.x, y: bb.y, w: bb.width, h: bb.height };
}
function prepareExport() {
  const filter = exportFilter();
  const items = buildScene(filter, true);
  if (!items.length) return null;
  const body = items.map(it => itemSVG(it, false)).join('\n');
  const bb = measureBBox(body);
  const maxSw = Math.max(0, ...items.filter(i => i.kind === 'path').map(i => i.sw || 0));
  const pad = 6 + maxSw;
  const box = { x: Math.floor(bb.x - pad), y: Math.floor(bb.y - pad) };
  box.w = Math.ceil(bb.x + bb.w + pad) - box.x;
  box.h = Math.ceil(bb.y + bb.h + pad) - box.y;
  return { items, body, box };
}
function svgDocument(prep, fontCSS = '') {
  const { box, body } = prep;
  const bg = settings.white ? `<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" fill="#ffffff"/>\n` : '';
  const style = fontCSS ? `<style>${fontCSS}</style>\n` : '';
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${box.w}" height="${box.h}" viewBox="${box.x} ${box.y} ${box.w} ${box.h}">
<!-- drawn with Tensorosaurus -->
${style}${bg}${body}
</svg>`;
}
function fileBase() { return projectName(); }
function nothingToExport() { toast(settings.selOnly && sel.size ? 'Selection is empty' : 'Nothing to export yet'); }

/* ---------- SVG ---------- */
function exportSVG() {
  const prep = prepareExport();
  if (!prep) return nothingToExport();
  downloadBlob(new Blob([svgDocument(prep)], { type: 'image/svg+xml' }), fileBase() + '.svg');
}

/* ---------- PNG ---------- */
function bytesToBase64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
async function fontFaceCSS(prep) {
  if (!prep.items.some(i => i.kind === 'text')) return '';
  try {
    const b = await getFontBytes();
    return `@font-face{font-family:'DejaVu Sans';src:url(data:font/ttf;base64,${bytesToBase64(b)}) format('truetype');}`;
  } catch (e) { return ''; }
}
async function renderPNG(scale) {
  const prep = prepareExport();
  if (!prep) return null;
  const svg = svgDocument(prep, await fontFaceCSS(prep));
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('Could not render image')); img.src = url; });
  const c = document.createElement('canvas');
  c.width = Math.round(prep.box.w * scale); c.height = Math.round(prep.box.h * scale);
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  const blob = await new Promise(res => c.toBlob(res, 'image/png'));
  return { blob, prep };
}
/* add a pHYs chunk so that apps place the image at its intended physical size */
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
async function withDPI(blob, dpi) {
  const src = new Uint8Array(await blob.arrayBuffer());
  const ppm = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // 'pHYs'
  dv.setUint32(8, ppm); dv.setUint32(12, ppm); chunk[16] = 1;
  dv.setUint32(17, crc32(chunk.subarray(4, 17)));
  const at = 33; // after signature (8) + IHDR (25)
  const out = new Uint8Array(src.length + 21);
  out.set(src.subarray(0, at), 0); out.set(chunk, at); out.set(src.subarray(at), at + 21);
  return new Blob([out], { type: 'image/png' });
}
async function exportPNG() {
  const r = await renderPNG(4);
  if (!r) return nothingToExport();
  downloadBlob(await withDPI(r.blob, 288), fileBase() + '.png');
}

/* ---------- clipboard ---------- */
async function copyToClipboard(asSvgText) {
  const prep = prepareExport();
  if (!prep) return nothingToExport();
  try {
    if (asSvgText) {
      await navigator.clipboard.writeText(svgDocument(prep));
      toast('SVG code copied — paste into Illustrator, Inkscape, Figma…');
      return;
    }
    const pngPromise = renderPNG(3).then(r => r.blob);
    const data = { 'image/png': pngPromise };
    const svgText = svgDocument(prep);
    if (window.ClipboardItem && ClipboardItem.supports && ClipboardItem.supports('image/svg+xml')) {
      data['image/svg+xml'] = new Blob([svgText], { type: 'image/svg+xml' });
    }
    await navigator.clipboard.write([new ClipboardItem(data)]);
    toast('Copied — paste into Keynote, PowerPoint, Illustrator…');
  } catch (e) {
    console.error(e);
    toast('Copy failed: ' + (e.message || e));
  }
}

/* ---------- TrueType parsing (just what the PDF writer needs) ---------- */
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
  return { bytes, upem, bbox, ascent, descent, gid, adv };
}

async function deflate(u8) {
  const stream = new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/* ---------- PDF writer ---------- */
const pn = v => (Math.round(v * 1000) / 1000).toString();
function pdfColor(c) { return colorToRGB(c).map(pn).join(' '); }
function pathOps(cmds) {
  return cmds.map(c => {
    if (c[0] === 'M') return `${pn(c[1])} ${pn(c[2])} m`;
    if (c[0] === 'L') return `${pn(c[1])} ${pn(c[2])} l`;
    if (c[0] === 'C') return `${pn(c[1])} ${pn(c[2])} ${pn(c[3])} ${pn(c[4])} ${pn(c[5])} ${pn(c[6])} c`;
    return 'h';
  }).join('\n');
}

async function exportPDF() {
  const prep = prepareExport();
  if (!prep) return nothingToExport();
  const { items, box } = prep;
  const hasText = items.some(i => i.kind === 'text');
  let font = null;
  if (hasText) {
    try { font = parseTTF(await getFontBytes()); }
    catch (e) { toast('Font unavailable offline — using the print dialog instead (choose “Save as PDF”)', 4500); return printFallback(prep); }
  }
  if (!window.CompressionStream) { toast('This browser cannot write PDFs — using the print dialog instead', 4000); return printFallback(prep); }

  const used = new Map(); // gid -> codepoint
  const ops = [];
  ops.push(`1 0 0 -1 0 ${pn(box.h)} cm`, `1 0 0 1 ${pn(-box.x)} ${pn(-box.y)} cm`);
  if (settings.white) ops.push('1 1 1 rg', `${box.x} ${box.y} ${box.w} ${box.h} re f`);
  ops.push('1 J 1 j');
  for (const it of items) {
    if (it.kind === 'path') {
      const hasFill = it.fill && it.fill !== 'none';
      const hasStroke = it.stroke && it.stroke !== 'none' && it.sw > 0;
      if (!hasFill && !hasStroke) continue;
      ops.push('q');
      if (hasFill) ops.push(`${pdfColor(it.fill)} rg`);
      if (hasStroke) ops.push(`${pdfColor(it.stroke)} RG`, `${pn(it.sw)} w`, it.dash ? `[${it.dash.map(pn).join(' ')}] 0 d` : '[] 0 d');
      ops.push(pathOps(it.cmds));
      ops.push(hasFill && hasStroke ? 'B' : hasFill ? 'f' : 'S');
      ops.push('Q');
    } else if (it.kind === 'text') {
      const runs = it.runs.map(r => {
        const size = it.size * RUN_SCALE[r.mode];
        const cps = [...r.text].map(ch => ch.codePointAt(0));
        const gids = cps.map(cp => { const g = font.gid(cp); if (!used.has(g)) used.set(g, cp); return g; });
        const width = gids.reduce((s, g) => s + font.adv(g), 0) * size / font.upem;
        return { size, gids, width, shift: RUN_SHIFT[r.mode] * it.size };
      });
      const total = runs.reduce((s, r) => s + r.width, 0);
      let x = it.x - total / 2;
      const base = it.y + it.size * 0.36;
      ops.push(`${pdfColor(it.color)} rg`);
      // text space has y up; the page is flipped to y down, and turned by it.rot about (it.x, it.y)
      const a = (it.rot || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
      const at = (px, py) => [it.x + (px - it.x) * ca - (py - it.y) * sa, it.y + (px - it.x) * sa + (py - it.y) * ca];
      for (const r of runs) {
        const hex = r.gids.map(g => g.toString(16).padStart(4, '0')).join('');
        const o = at(x, base + r.shift);
        ops.push('BT', `/F1 ${pn(r.size)} Tf`, `${pn(ca)} ${pn(sa)} ${pn(sa)} ${pn(-ca)} ${pn(o[0])} ${pn(o[1])} Tm`, `<${hex}> Tj`, 'ET');
        x += r.width;
      }
    }
  }
  const enc = new TextEncoder();
  const content = await deflate(enc.encode(ops.join('\n')));

  // objects
  const objs = []; // each: array of Uint8Array|string parts
  const add = parts => { objs.push(parts); return objs.length; };
  const catalog = add(null), pages = add(null), page = add(null);
  const contentObj = add([`<< /Length ${content.length} /Filter /FlateDecode >>\nstream\n`, content, '\nendstream']);
  let fontRes = '';
  if (font) {
    const fontData = await deflate(font.bytes);
    const fileObj = add([`<< /Length ${fontData.length} /Length1 ${font.bytes.length} /Filter /FlateDecode >>\nstream\n`, fontData, '\nendstream']);
    const k = 1000 / font.upem;
    const desc = add([`<< /Type /FontDescriptor /FontName /DejaVuSans /Flags 32 /FontBBox [${font.bbox.map(v => Math.round(v * k)).join(' ')}] /ItalicAngle 0 /Ascent ${Math.round(font.ascent * k)} /Descent ${Math.round(font.descent * k)} /CapHeight 729 /StemV 80 /FontFile2 ${fileObj} 0 R >>`]);
    const gl = [...used.keys()].sort((a, b) => a - b);
    const W = gl.map(g => `${g} [${Math.round(font.adv(g) * k)}]`).join(' ');
    const cid = add([`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /DejaVuSans /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${desc} 0 R /W [${W}] /DW 600 /CIDToGIDMap /Identity >>`]);
    // ToUnicode
    const utf16 = cp => { const s = String.fromCodePoint(cp); let h = ''; for (let i = 0; i < s.length; i++) h += s.charCodeAt(i).toString(16).padStart(4, '0'); return h; };
    let bf = '';
    for (let i = 0; i < gl.length; i += 100) {
      const chunk = gl.slice(i, i + 100);
      bf += `${chunk.length} beginbfchar\n` + chunk.map(g => `<${g.toString(16).padStart(4, '0')}> <${utf16(used.get(g))}>`).join('\n') + '\nendbfchar\n';
    }
    const cmap = `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n${bf}endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`;
    const tu = add([`<< /Length ${cmap.length} >>\nstream\n${cmap}\nendstream`]);
    const type0 = add([`<< /Type /Font /Subtype /Type0 /BaseFont /DejaVuSans /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${tu} 0 R >>`]);
    fontRes = `/Font << /F1 ${type0} 0 R >>`;
  }
  objs[catalog - 1] = [`<< /Type /Catalog /Pages ${pages} 0 R >>`];
  objs[pages - 1] = [`<< /Type /Pages /Kids [${page} 0 R] /Count 1 >>`];
  objs[page - 1] = [`<< /Type /Page /Parent ${pages} 0 R /MediaBox [0 0 ${box.w} ${box.h}] /Resources << ${fontRes} >> /Contents ${contentObj} 0 R >>`];

  const chunks = [];
  let offset = 0;
  const push = p => { const u = typeof p === 'string' ? enc.encode(p) : p; chunks.push(u); offset += u.length; };
  push('%PDF-1.4\n');
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  const offsets = [];
  objs.forEach((parts, i) => {
    offsets.push(offset);
    push(`${i + 1} 0 obj\n`);
    parts.forEach(push);
    push('\nendobj\n');
  });
  const xref = offset;
  push(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join(''));
  push(`trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info << /Producer (Tensorosaurus) >> >>\nstartxref\n${xref}\n%%EOF\n`);
  downloadBlob(new Blob(chunks, { type: 'application/pdf' }), fileBase() + '.pdf');
}

function printFallback(prep) {
  const w = window.open('', '_blank');
  if (!w) { toast('Pop-up blocked — allow pop-ups to print to PDF'); return; }
  const svg = svgDocument(prep).replace(/^<\?xml[^>]*>\s*/, '');
  w.document.write(`<!DOCTYPE html><html><head><title>Tensorosaurus PDF</title><style>@page{size:${prep.box.w}px ${prep.box.h}px;margin:0}html,body{margin:0}svg{display:block}</style></head><body>${svg}</body></html>`);
  w.document.close();
  setTimeout(() => { w.focus(); w.print(); }, 300);
}
