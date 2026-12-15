'use strict';
/* ---------- Raster: an export as a PNG without a browser (render.js) ----------
   The same scene Export draws (prepareExport), turned into pixels here instead of by a canvas: every fill, stroke and
   glyph becomes polygons, filled with the non-zero rule and anti-aliased (exact across each pixel, RASTER_SUB rows of
   samples down it). Strokes are their segments as rectangles plus a disc at every point (round caps and joins),
   dashes cut along the length first; text is drawn from DejaVu Sans's own outlines, laid out by textRuns as in PDFs. */

const RASTER_SUB = 8;

/* path commands (M / L / C / Z) → subpaths {pts, closed} through f (pt → pixel), curves cut into ~3 px pieces */
function rasterPaths(cmds, f) {
  const out = [], d = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  let cur = null, p = null;
  for (const c of cmds) {
    if (c[0] === 'M') { p = f(c[1], c[2]); cur = { pts: [p], closed: false }; out.push(cur); }
    else if (c[0] === 'L') { p = f(c[1], c[2]); cur.pts.push(p); }
    else if (c[0] === 'C') {
      const a = f(c[1], c[2]), b = f(c[3], c[4]), q = f(c[5], c[6]), n = clamp(Math.ceil((d(p, a) + d(a, b) + d(b, q)) / 3), 1, 256);
      for (let i = 1; i <= n; i++) cur.pts.push(cubicAt(p, a, b, q, i / n));
      p = q;
    } else if (cur) { cur.closed = true; p = cur.pts[0]; }
  }
  return out;
}

/* the outline of a stroke of width w as polygons, all turning the same way (so non-zero fills their union) */
function strokePolys(paths, w, dash) {
  const h = w / 2, polys = [];
  const area = q => q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
  const same = q => (area(q) < 0 ? q.reverse() : q);
  const disc = c => { const n = clamp(Math.ceil(h * 2), 8, 96); return same(Array.from({ length: n }, (_, i) => [c[0] + h * Math.cos(2 * Math.PI * i / n), c[1] + h * Math.sin(2 * Math.PI * i / n)])); };
  const line = pts => {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 1e-9) continue;
      const n = [-(b[1] - a[1]) / L * h, (b[0] - a[0]) / L * h];
      polys.push(same([[a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]], [a[0] - n[0], a[1] - n[1]]]));
    }
    if (pts.length > 1) pts.forEach(p => polys.push(disc(p)));
  };
  for (const sp of paths) {
    const pts = sp.closed ? [...sp.pts, sp.pts[0]] : sp.pts;
    if (!dash) { line(pts); continue; }
    // dashes: on for dash[0], off for dash[1], … along the length, from the start
    let k = 0, left = dash[0], piece = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      let a = pts[i - 1];
      const b = pts[i];
      let L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      while (L > left) {
        const t = left / L, m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        if (k % 2 === 0) { piece.push(m); line(piece); }
        piece = [m]; a = m; L -= left; k++; left = dash[k % dash.length];
      }
      left -= L;
      piece.push(b);
    }
    if (k % 2 === 0) line(piece);
  }
  return polys;
}

/* how much of each pixel the polygons cover (non-zero rule): {x0, y0, w, h, cov} inside the W × H image */
function coverage(polys, W, H) {
  const edges = [];
  let ylo = Infinity, yhi = -Infinity, xlo = Infinity, xhi = -Infinity;
  for (const q of polys) for (let i = 0; i < q.length; i++) {
    const a = q[i], b = q[(i + 1) % q.length];
    xlo = Math.min(xlo, a[0]); xhi = Math.max(xhi, a[0]); ylo = Math.min(ylo, a[1]); yhi = Math.max(yhi, a[1]);
    if (a[1] === b[1]) continue;
    const [p, r, dir] = a[1] < b[1] ? [a, b, 1] : [b, a, -1];
    edges.push({ y0: p[1], y1: r[1], x0: p[0], k: (r[0] - p[0]) / (r[1] - p[1]), dir });
  }
  const x0 = clamp(Math.floor(xlo), 0, W), x1 = clamp(Math.ceil(xhi), 0, W), y0 = clamp(Math.floor(ylo), 0, H), y1 = clamp(Math.ceil(yhi), 0, H);
  const w = x1 - x0, cov = new Float32Array(Math.max(0, w * (y1 - y0)));
  edges.sort((a, b) => a.y0 - b.y0);
  let next = 0, active = [];
  const xs = [], part = 1 / RASTER_SUB;
  for (let row = y0; row < y1; row++) {
    const o = (row - y0) * w - x0;
    for (let s = 0; s < RASTER_SUB; s++) {
      const y = row + (s + 0.5) * part;
      while (next < edges.length && edges[next].y0 <= y) active.push(edges[next++]);
      active = active.filter(e => e.y1 > y);
      xs.length = 0;
      for (const e of active) if (e.y0 <= y) xs.push([e.x0 + (y - e.y0) * e.k, e.dir]);
      xs.sort((a, b) => a[0] - b[0]);
      let wind = 0, from = 0;
      for (const [x, dir] of xs) {
        if (!wind) from = x;
        wind += dir;
        if (wind) continue;
        // a span from `from` to x: whole pixels in it get a full share, the two end pixels the part they hold
        const a = clamp(from, x0, x1), b = clamp(x, x0, x1);
        if (b <= a) continue;
        const ia = Math.floor(a), ib = Math.floor(b);
        if (ia === ib) { cov[o + ia] += (b - a) * part; continue; }
        cov[o + ia] += (ia + 1 - a) * part;
        for (let i = ia + 1; i < ib; i++) cov[o + i] += part;
        if (ib < x1) cov[o + ib] += (b - ib) * part;
      }
    }
  }
  return { x0, y0, w, h: y1 - y0, cov };
}

/* scene items → {w, h, rgba} at `scale` pixels per pt over box (white: an opaque white background first) */
function rasterize(items, box, scale, white, font) {
  const W = Math.round(box.w * scale), H = Math.round(box.h * scale), kx = W / box.w, ky = H / box.h;
  const px = new Float32Array(W * H * 4).fill(white ? 1 : 0); // premultiplied
  const P = (x, y) => [(x - box.x) * kx, (y - box.y) * ky];
  const paint = (polys, color) => {
    if (!polys.length) return;
    const { x0, y0, w, h, cov } = coverage(polys, W, H), [r, g, b] = colorToRGB(color);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const a = Math.min(1, cov[j * w + i]);
      if (!a) continue;
      const o = ((y0 + j) * W + x0 + i) * 4, k = 1 - a;
      px[o] = px[o] * k + r * a; px[o + 1] = px[o + 1] * k + g * a; px[o + 2] = px[o + 2] * k + b * a; px[o + 3] = px[o + 3] * k + a;
    }
  };
  for (const it of items) {
    if (it.kind === 'path') {
      const paths = rasterPaths(it.cmds, P);
      if (it.fill && it.fill !== 'none') paint(paths.map(sp => sp.pts), it.fill);
      if (it.stroke && it.stroke !== 'none' && it.sw > 0) paint(strokePolys(paths, it.sw * kx, it.dash && it.dash.map(v => v * kx)), it.stroke);
    } else if (it.kind === 'text') {
      if (!font) throw new Error('DejaVu Sans font could not be loaded');
      const a = (it.rot || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), polys = [];
      for (const r of textRuns(it, font)) {
        const k = r.size / font.upem;
        let pen = r.x;
        for (const g of r.gids) {
          const x = pen, f = (gx, gy) => { const dx = x + gx * k - it.x, dy = r.y - gy * k - it.y; return P(it.x + dx * ca - dy * sa, it.y + dx * sa + dy * ca); };
          rasterPaths(font.glyph(g), f).forEach(sp => polys.push(sp.pts));
          pen += font.adv(g) * k;
        }
      }
      paint(polys, it.color);
    }
  }
  const rgba = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H * 4; i += 4) {
    const al = px[i + 3];
    if (!al) continue;
    for (let c = 0; c < 3; c++) rgba[i + c] = Math.round(clamp(px[i + c] / al, 0, 1) * 255);
    rgba[i + 3] = Math.round(al * 255);
  }
  return { w: W, h: H, rgba };
}

/* RGBA pixels → a PNG file */
async function pngBlob(w, h, rgba) {
  const raw = new Uint8Array((w * 4 + 1) * h); // each row: filter type 0, then its pixels
  for (let y = 0; y < h; y++) raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1);
  const chunk = (type, data) => {
    const c = new Uint8Array(12 + data.length), dv = new DataView(c.buffer);
    dv.setUint32(0, data.length);
    c.set([...type].map(ch => ch.charCodeAt(0)), 4); c.set(data, 8);
    dv.setUint32(8 + data.length, crc32(c.subarray(4, 8 + data.length)));
    return c;
  };
  const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w); dv.setUint32(4, h); ihdr.set([8, 6, 0, 0, 0], 8); // 8 bits, RGBA
  return new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', await deflate(raw)), chunk('IEND', new Uint8Array(0))], { type: 'image/png' });
}

/* an export as a PNG, `scale` pixels per pt (like renderPNG, which draws with the browser's canvas) */
async function rasterPNG(prep, scale) {
  const { w, h, rgba } = rasterize(prep.items, prep.box, scale, settings.white, loadedFont());
  return pngBlob(w, h, rgba);
}
