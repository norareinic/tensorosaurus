'use strict';
/* ---------- Export: SVG, PNG, PDF (vector, with embedded DejaVu Sans), clipboard ---------- */

/* ---------- common preparation ---------- */
/* the box round a scene's items, as getBBox gives it (without the stroke widths): paths by the extremes of their
   curves, texts by their runs from the font's ascent to its descent (turned with the text) */
function sceneBBox(items) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); };
  for (const it of items) {
    if (it.kind === 'path') {
      let p = null;
      for (const c of it.cmds) {
        if (c[0] === 'C') {
          const B = [p, [c[1], c[2]], [c[3], c[4]], [c[5], c[6]]];
          for (const k of [0, 1]) for (const t of cubicExtremes(...B.map(q => q[k]))) add(cubicAt(...B, t));
        }
        if (c[0] !== 'Z') { p = c.slice(-2); add(p); }
      }
    } else if (it.kind === 'text') {
      const turn = p => rotVec([p[0] - it.x, p[1] - it.y], it.rot || 0);
      const font = loadedFont(faceOf(it)), asc = font ? font.ascent / font.upem : 0.93, desc = font ? -font.descent / font.upem : 0.24;
      for (const r of textRuns(it)) {
        for (const p of [[r.x, r.y - asc * r.size], [r.x + r.width, r.y - asc * r.size], [r.x, r.y + desc * r.size], [r.x + r.width, r.y + desc * r.size]]) {
          const q = turn(p); add([it.x + q[0], it.y + q[1]]);
        }
      }
    }
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
function prepareExport(filter = exportFilter()) {
  const items = buildScene(filter, true);
  if (!items.length) return null;
  const body = items.map(it => itemSVG(it, false)).join('\n');
  const bb = sceneBBox(items);
  const maxSw = Math.max(0, ...items.filter(i => i.kind === 'path').map(i => i.sw || 0));
  const pad = 6 + maxSw;
  const box = { x: Math.floor(bb.x - pad), y: Math.floor(bb.y - pad) };
  box.w = Math.ceil(bb.x + bb.w + pad) - box.x;
  box.h = Math.ceil(bb.y + bb.h + pad) - box.y;
  return { items, body, box };
}
/* prepareExport, with the faces its texts use loaded first (so the text is measured with them); which: only these texts'.
   The drawing is taken as it is at the call, also when it changes while they load (⌘X) */
async function exportPrep(which = () => true, filter = exportFilter()) {
  const prep = prepareExport(filter);
  const missing = prep ? textFaces(prep.items.filter(which)).filter(f => !loadedFont(f)) : [];
  if (!missing.length) return prep;
  const then = deepClone(state), got = await Promise.all(missing.map(f => getFontBytes(f).then(() => true, () => false)));
  if (!got.some(Boolean)) return prep;
  const now = state;
  state = then;
  try { return prepareExport(filter); } finally { state = now; }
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
/* only Computer Modern text, drawn as outlines, needs its fonts here; DejaVu Sans stays text, by name */
const svgPrep = filter => exportPrep(it => it.font === 'cm', filter);
async function exportSVG() {
  const prep = await svgPrep();
  if (!prep) return nothingToExport();
  downloadBlob(new Blob([svgDocument(prep)], { type: 'image/svg+xml' }), fileBase() + '.svg');
}

/* ---------- PNG ---------- */
function bytesToBase64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
/* the DejaVu Sans faces the texts use, as data: URLs (an <img> of an SVG loads nothing from outside) */
async function fontFaceCSS(prep) {
  let css = '';
  for (const f of textFaces(prep.items.filter(it => it.font !== 'cm'))) {
    try {
      css += `@font-face{font-family:'DejaVu Sans';font-style:${f ? 'italic' : 'normal'};src:url(data:font/ttf;base64,${bytesToBase64(await getFontBytes(f))}) format('truetype');}`;
    } catch (e) { /* drawn in a fallback font */ }
  }
  return css;
}
async function renderPNG(scale, filter) {
  const prep = await exportPrep(undefined, filter);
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
/* the picture as PNG and SVG (the program pasted into takes its pick), or the SVG's code as text; quiet (the keys): only
   a failure is told */
async function copyToClipboard(asSvgText, filter = exportFilter(), quiet = false) {
  if (!prepareExport(filter)) return nothingToExport();
  const svgText = svgPrep(filter).then(prep => svgDocument(prep));
  try {
    if (asSvgText) {
      await navigator.clipboard.writeText(await svgText);
      if (!quiet) toast('SVG code copied — paste into Illustrator, Inkscape, Figma…');
      return;
    }
    const pngPromise = renderPNG(3, filter).then(r => r.blob);
    const data = { 'image/png': pngPromise };
    if (window.ClipboardItem && ClipboardItem.supports && ClipboardItem.supports('image/svg+xml')) {
      data['image/svg+xml'] = svgText.then(s => new Blob([s], { type: 'image/svg+xml' }));
    }
    await navigator.clipboard.write([new ClipboardItem(data)]);
    if (!quiet) toast('Copied — paste into Keynote, PowerPoint, Illustrator…');
  } catch (e) {
    console.error(e);
    toast('Copy failed: ' + (e.message || e));
  }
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
  const prep = await exportPrep();
  if (!prep) return nothingToExport();
  if (!window.CompressionStream) { toast('This browser cannot write PDFs — using the print dialog instead', 4000); return printFallback(prep); }
  let blob;
  try { blob = await pdfBlob(prep); }
  catch (e) { toast('Font unavailable offline — using the print dialog instead (choose “Save as PDF”)', 4500); return printFallback(prep); }
  downloadBlob(blob, fileBase() + '.pdf');
}
/* the PDF file of an export (throws when it has text and a face it uses cannot be loaded): each face used is a font
   of its own, /F1 … /F4 by faceOf */
async function pdfBlob(prep) {
  const { items, box } = prep;
  const faces = textFaces(items);
  for (const f of faces) await getFontBytes(f);
  const used = faces.map(() => new Map()); // per face: gid -> codepoint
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
      const runs = textRuns(it);
      runs.forEach(r => r.gids.forEach((g, i) => { const u = used[faces.indexOf(r.faces[i])]; if (!u.has(g)) u.set(g, r.cps[i]); }));
      ops.push(`${pdfColor(it.color)} rg`);
      // text space has y up; the page is flipped to y down, and turned by it.rot about (it.x, it.y)
      const a = (it.rot || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
      const at = (px, py) => [it.x + (px - it.x) * ca - (py - it.y) * sa, it.y + (px - it.x) * sa + (py - it.y) * ca];
      for (const r of runs) {
        const o = at(r.x, r.y), show = [];
        let hex = '', face = null;
        const flush = () => { if (hex) show.push(`<${hex}> Tj`); hex = ''; };
        r.gids.forEach((g, i) => {
          const h = g.toString(16).padStart(4, '0'), m = r.moves[i];
          if (r.faces[i] !== face) { flush(); face = r.faces[i]; show.push(`/F${face + 1} ${pn(r.size)} Tf`); }
          if (!m) { hex += h; return; }
          // an accent: the pen steps to it and back (TJ, in 1/1000 of the size), raised by Ts
          const dx = m[0] * 1000;
          show.push(`[<${hex}> ${pn(-dx)}] TJ`, `${pn(m[1] * r.size)} Ts`, `[<${h}> ${pn(dx)}] TJ`, '0 Ts');
          hex = '';
        });
        flush();
        ops.push('BT', `${pn(ca)} ${pn(sa)} ${pn(sa)} ${pn(-ca)} ${pn(o[0])} ${pn(o[1])} Tm`, ...show, 'ET');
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
  const fontRes = [];
  for (const [n, face] of faces.entries()) {
    const font = loadedFont(face), name = FONT_FACES[face], used1 = used[n];
    const fontData = await deflate(font.bytes);
    const fileObj = add([`<< /Length ${fontData.length} /Length1 ${font.bytes.length} /Filter /FlateDecode >>\nstream\n`, fontData, '\nendstream']);
    const k = 1000 / font.upem;
    const desc = add([`<< /Type /FontDescriptor /FontName /${name} /Flags ${face % 2 ? 96 : 32} /FontBBox [${font.bbox.map(v => Math.round(v * k)).join(' ')}] /ItalicAngle ${face % 2 ? -FACE_ANGLE[face] : 0} /Ascent ${Math.round(font.ascent * k)} /Descent ${Math.round(font.descent * k)} /CapHeight ${face > 1 ? 785 : 729} /StemV 80 /FontFile2 ${fileObj} 0 R >>`]);
    const gl = [...used1.keys()].sort((a, b) => a - b);
    const W = gl.map(g => `${g} [${Math.round(font.adv(g) * k)}]`).join(' ');
    const cid = add([`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${desc} 0 R /W [${W}] /DW 600 /CIDToGIDMap /Identity >>`]);
    // ToUnicode
    const utf16 = cp => { const s = String.fromCodePoint(cp); let h = ''; for (let i = 0; i < s.length; i++) h += s.charCodeAt(i).toString(16).padStart(4, '0'); return h; };
    let bf = '';
    for (let i = 0; i < gl.length; i += 100) {
      const chunk = gl.slice(i, i + 100);
      bf += `${chunk.length} beginbfchar\n` + chunk.map(g => `<${g.toString(16).padStart(4, '0')}> <${utf16(used1.get(g))}>`).join('\n') + '\nendbfchar\n';
    }
    const cmap = `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n${bf}endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`;
    const tu = add([`<< /Length ${cmap.length} >>\nstream\n${cmap}\nendstream`]);
    const type0 = add([`<< /Type /Font /Subtype /Type0 /BaseFont /${name} /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${tu} 0 R >>`]);
    fontRes.push(`/F${face + 1} ${type0} 0 R`);
  }
  objs[catalog - 1] = [`<< /Type /Catalog /Pages ${pages} 0 R >>`];
  objs[pages - 1] = [`<< /Type /Pages /Kids [${page} 0 R] /Count 1 >>`];
  objs[page - 1] = [`<< /Type /Page /Parent ${pages} 0 R /MediaBox [0 0 ${box.w} ${box.h}] /Resources << ${fontRes.length ? `/Font << ${fontRes.join(' ')} >>` : ''} >> /Contents ${contentObj} 0 R >>`];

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
  return new Blob(chunks, { type: 'application/pdf' });
}

function printFallback(prep) {
  const w = window.open('', '_blank');
  if (!w) { toast('Pop-up blocked — allow pop-ups to print to PDF'); return; }
  const svg = svgDocument(prep).replace(/^<\?xml[^>]*>\s*/, '');
  w.document.write(`<!DOCTYPE html><html><head><title>Tensorosaurus PDF</title><style>@page{size:${prep.box.w}px ${prep.box.h}px;margin:0}html,body{margin:0}svg{display:block}</style></head><body>${svg}</body></html>`);
  w.document.close();
  setTimeout(() => { w.focus(); w.print(); }, 300);
}
