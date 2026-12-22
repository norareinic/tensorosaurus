'use strict';
/* ---------- Export: SVG, PNG, PDF ---------- */

test('SVG export contains the drawing', async () => {
  addNet('mps');
  addTensor({ x: 0, y: 200, label: { text: 'A_i', color: TOMATO } }); addText({ x: 0, y: 300, text: 'plain' });
  sel.clear();
  await exportSVG();
  const svg = await downloads[0].blob.text();
  // Computer Modern as outlines (programs ignore a font inside an SVG), DejaVu Sans as text; on the canvas both are text
  eq([svg.match(/<tspan[^>]*>[^<]*/g).map(t => t.replace(/.*>/, '')), /font-face|Tensorosaurus CM/.test(svg)], [['plain'], false], 'only DejaVu Sans is text');
  const label = svg.match(new RegExp(`<path d="([^"]+)" fill="${TOMATO}"/>`));
  ok(label && label[1].split('Z').length - 1 >= 4, 'the label: one shape with the outlines of A (two) and i (two)');
  const flat = { kind: 'text', x: 5, y: 7, size: 28, font: 'cm', lines: [parseRich('V')] }, xy = rot => textOutline({ ...flat, rot })[0].slice(1, 3);
  near(xy(90)[0] - 5, -(xy(0)[1] - 7), 0.01, 'turned with the text'); near(xy(90)[1] - 7, xy(0)[0] - 5, 0.01);
  ok(svg.startsWith('<?xml') && svg.includes('<svg'), 'is an SVG');
  ok(svg.includes(SLATEBLUE), 'tensor colour');
  ok((svg.match(/<path/g) || []).length >= 5 + 9, 'tensors and legs');
});

test('"Selection only" exports just the selection', async () => {
  const a = addTensor({ x: 0, y: 0 }); addTensor({ x: 100, y: 0, fill: 'gold' });
  select(a.id);
  await exportSVG();
  const svg = await downloads[0].blob.text();
  ok(!svg.includes('gold'), 'unselected tensor left out');
});

test('white background option', async () => {
  addTensor({ x: 0, y: 0 });
  settings.white = true; await exportSVG();
  ok((await downloads.pop().blob.text()).includes('fill="#ffffff"'), 'white rect');
  settings.white = false; await exportSVG();
  ok(!(await downloads.pop().blob.text()).includes('<rect'), 'no rect');
});

test('the grid and the selection halo are not part of exports', () => {
  const t = addTensor({ x: 0, y: 0 }); select(t.id);
  ok(!/gridPat|<pattern|opacity|halo/.test(prepareExport().body));
});

test('PNG export at 288 dpi', async () => {
  addTensor({ x: 0, y: 0 });
  await exportPNG();
  eq(downloads.length, 1);
  eq(downloads[0].blob.type, 'image/png');
  const bytes = new Uint8Array(await downloads[0].blob.arrayBuffer());
  ok(new TextDecoder('latin1').decode(bytes.slice(0, 200)).includes('pHYs'), 'has resolution chunk');
});

test('PDF and PNG embed each font face used', async () => {
  await needFont();
  for (const font of ['sans', 'cm']) for (const italic of [false, true]) addText({ x: 120, y: 340, text: 'V_{ij} + \\sum é', font, italic });
  sel.clear();
  const prep = await exportPrep();
  const pdf = new TextDecoder('latin1').decode(new Uint8Array(await (await pdfBlob(prep)).arrayBuffer()));
  eq([...new Set(pdf.match(/\/BaseFont \/[\w-]+/g))].sort(), ['/BaseFont /DejaVuSans', '/BaseFont /DejaVuSans-Oblique', '/BaseFont /TensorosaurusCM', '/BaseFont /TensorosaurusCM-Italic'], 'the PDF: both fonts, upright and italic');
  eq((await fontFaceCSS(prep)).match(/font-family:'[^']+';font-style:\w+/g), ['normal', 'italic'].map(s => `font-family:'DejaVu Sans';font-style:${s}`), 'the PNG\'s SVG: DejaVu Sans\'s two (Computer Modern is outlines)');
  eq([...document.fonts].filter(f => f.family.includes(CM_FAMILY)).map(f => f.status), ['loaded', 'loaded'], 'the page has both faces');
});

test('PDF export of shapes and lines', async () => {
  addNet('mps');
  sel.clear();
  await exportPDF();
  eq(downloads.length, 1);
  eq(downloads[0].name, 'tensorosaurus.pdf');
  const head = new TextDecoder('latin1').decode(new Uint8Array(await downloads[0].blob.arrayBuffer()));
  ok(head.startsWith('%PDF-'), 'PDF header');
  ok(head.trimEnd().endsWith('%%EOF'), 'PDF trailer');
  const own = new TextDecoder('latin1').decode(new Uint8Array(await (await pdfBlob(prepareExport())).arrayBuffer()));
  eq(own, head, 'pdfBlob gives the same file without downloading (render.js)');
});

test('PDF with text and no font falls back to printing', async () => {
  addTensor({ x: 0, y: 0, label: { text: 'A', font: 'sans' } });
  let printed = false;
  const origFont = getFontBytes, origPrint = printFallback, cached = _fontBytes;
  _fontBytes = [null, null, ...cached.slice(2)]; // Computer Modern is always here
  window.getFontBytes = async () => { throw new Error('offline'); };
  window.printFallback = () => { printed = true; };
  try { await exportPDF(); } finally { window.getFontBytes = origFont; window.printFallback = origPrint; _fontBytes = cached; }
  ok(printed, 'print dialog used');
  eq(downloads.length, 0);
});

test('exports measure and colour without the browser (render.js): the box as getBBox gives it, colours from a table', () => {
  addNet('mps');
  const a = addTensor({ x: 300, y: 0 }), b = addTensor({ x: 400, y: 60, shape: 'triangle', rot: 30 });
  bendLink(addLink(a.id, b.id), 30);
  addLine({ kind: 'arrow', p0: [0, 100], p1: [200, 140], bend: -40 });
  const items = buildScene(null, true), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  document.body.appendChild(svg);
  svg.innerHTML = `<g>${items.map(i => itemSVG(i, false)).join('')}</g>`;
  const bb = svg.firstChild.getBBox(), mine = sceneBBox(items);
  svg.remove();
  near(mine.x, bb.x, 0.05, 'left'); near(mine.y, bb.y, 0.05, 'top'); near(mine.w, bb.width, 0.05, 'width'); near(mine.h, bb.height, 0.05, 'height');
  const text = rot => sceneBBox([{ kind: 'text', x: 0, y: 0, size: 20, lines: [parseRich('abc')], rot }]);
  near(text(90).w, text(0).h, 0.01, 'a turned text turns its box'); near(text(90).h, text(0).w, 0.01, 'both ways');
  for (const c of [...Object.keys(CSS_COLORS), '#ABC', '#7b68ee']) eq(colorToHex(c), cssHex(c), c);
  eq(['rgb(123, 104, 238)', 'nonsense', '#12', 'red" onclick="x', null].map(colorToHex), [null, null, null, null, null], 'anything else: null');
});
