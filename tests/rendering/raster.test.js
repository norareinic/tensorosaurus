'use strict';
/* ---------- raster.js: exports as pixels without a browser (render.js) ---------- */

/* the page does not load it */
const loadRaster = () => window.rasterize || new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'rendering/raster.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
const pixels = async blob => {
  const im = await createImageBitmap(blob), c = document.createElement('canvas');
  c.width = im.width; c.height = im.height;
  const x = c.getContext('2d'); x.drawImage(im, 0, 0);
  return x.getImageData(0, 0, c.width, c.height);
};
/* the browser's PNG against raster.js's: the mean difference of the pixels (of 255), and the shares that clearly differ
   and that are plainly wrong */
const compare = async () => {
  await loadRaster();
  const prep = await exportPrep(), A = await pixels((await renderPNG(2)).blob), B = await pixels(await rasterPNG(prep, 2));
  eq([B.width, B.height], [A.width, A.height], 'same size');
  let off = 0, wrong = 0, sum = 0;
  for (let i = 0; i < A.data.length; i += 4) {
    let d = Math.abs(A.data[i + 3] - B.data[i + 3]);
    for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(A.data[i + c] * A.data[i + 3] - B.data[i + c] * B.data[i + 3]) / 255);
    sum += d; if (d > 64) off++; if (d > 200) wrong++;
  }
  const n = A.data.length / 4;
  return { mean: sum / n, off: off / n, wrong: wrong / n };
};

test('raster.js draws a PNG like the browser does: shapes, dashes, arrows, cuts, boxes, text in every face', async () => {
  await needFont();
  addNet('mps');
  const r = addTensor({ x: 0, y: 140, shape: 'rect', rot: 20 });
  addOpenLeg(r.id, 'e', { dash: true, color: TOMATO });
  addLine({ kind: 'arrow', p0: [80, 140], p1: [200, 180], bend: 20 });
  addLine({ kind: 'cut', p0: [220, 100], p1: [280, 160] });
  addBox({ pts: [[-60, 90], [50, 90], [50, 200], [-60, 200]] });
  addText({ x: 120, y: 240, text: '\\rho_{AB}^2 Tensor', rot: 15 });
  addText({ x: 120, y: 300, text: 'italic', italic: true });
  for (const italic of [false, true]) addText({ x: 120, y: italic ? 380 : 340, text: 'V_{ij} + \\sum é', font: 'cm', italic }); // é: DejaVu Sans's
  sel.clear();
  const { mean, off } = await compare();
  // the shapes match to the edge pixels; text is a few pixels off (the browser kerns pairs such as "Te", the PDF
  // writer and raster.js do not), about 0.8 % of these pixels
  ok(mean < 3, `mean difference ${mean.toFixed(2)} of 255`);
  ok(off < 0.015, `${(100 * off).toFixed(2)} % of the pixels clearly differ`);
});

test('raster.js draws accents like the browser does: lines as wide as their letters', async () => {
  await needFont();
  ['\\tilde{W}', '\\hat{\\Lambda}', '\\vec{AB}', '\\dot{m}'].forEach((text, i) => addText({ x: 70 * i, y: 0, text, italic: i === 3 }));
  const { wrong } = await compare();
  ok(wrong < 0.003, `${(100 * wrong).toFixed(2)} % of the pixels are wrong`);
});
