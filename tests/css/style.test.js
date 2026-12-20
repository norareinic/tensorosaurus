'use strict';
/* ---------- Style: colours, spacing and sizes of the page (css/style.css) ---------- */

const tight = el => (parseFloat(css(el, 'letter-spacing')) || 0) <= 0.02 * parseFloat(css(el, 'font-size'));

test('both sidebars are beige, and beige in the palette is that beige', () => {
  eq(css($('#right'), 'background-color'), css($('#left'), 'background-color'));
  eq(css($('#left'), 'background-color'), 'rgb(253, 245, 230)');
  eq(css($('#newColor .sw[title="beige"]'), 'background-color'), css($('#left'), 'background-color'), 'the swatch');
});

test('sidebars have no edge lines', () => {
  for (const id of ['#left', '#right']) {
    for (const side of ['left', 'right', 'top', 'bottom']) {
      const w = parseFloat(css($(id), `border-${side}-width`)) || 0;
      ok(w === 0 || css($(id), `border-${side}-style`) === 'none', `${id} ${side} edge`);
    }
  }
});

test('the board is white with a dotted grid, whether snap is on or off', () => {
  eq(css($('#stage'), 'background-color'), 'rgb(255, 255, 255)');
  ok($('#gridPat circle'), 'grid is made of dots');
  eq($('#gridRect').getAttribute('fill'), 'url(#gridPat)');
  for (const snap of [false, true]) {
    settings.snap = snap; renderCanvas();
    ok(css($('#gridRect'), 'display') !== 'none', `grid visible with snap ${snap ? 'on' : 'off'}`);
  }
});

test('section titles are tomato, large, with a thick black line close underneath', () => {
  const hs = $$('#left .sec h2, #right .sec h2');
  ok(hs.length >= 5, 'found section titles');
  for (const h of hs) {
    eq(css(h, 'color'), 'rgb(255, 99, 71)', `colour of "${h.textContent}"`);
    const lineEl = h.closest('.duohead') || h;
    ok(parseFloat(css(lineEl, 'border-bottom-width')) >= 2 && css(lineEl, 'border-bottom-style') === 'solid', `thick line under "${h.textContent}"`);
    eq(css(lineEl, 'border-bottom-color'), 'rgb(34, 34, 34)', `black line under "${h.textContent}"`);
    ok(parseFloat(css(h, 'font-size')) >= 21, `"${h.textContent}" is large`);
    const gap = parseFloat(css(h, 'padding-bottom')) + (lineEl === h ? 0 : parseFloat(css(lineEl, 'padding-bottom')));
    ok(gap <= 4, `"${h.textContent}" sits close to its line (${gap}px)`);
  }
});

test('DIN Condensed text is always tightly spaced', () => {
  const din = $$('*').filter(el => /DIN Condensed/.test(css(el, 'font-family')) && el.textContent.trim() && el.children.length === 0);
  ok(din.length >= 5, 'found DIN text');
  for (const el of din) ok(tight(el), `"${el.textContent.trim()}" is tight`);
});

test('headings ask for a condensed face, so fonts standing in for DIN Condensed (Bahnschrift on Windows) are narrow', () => {
  const heads = [$('.brand'), $('.hlabel'), $('.sec h2')];
  ok(heads.every(Boolean), 'banner title, banner labels and section titles');
  for (const h of heads) {
    const cs = getComputedStyle(h);
    ok(/^"DIN Condensed"/.test(cs.fontFamily) && /Bahnschrift/.test(cs.fontFamily), 'DIN Condensed first, then Bahnschrift: ' + cs.fontFamily);
    eq(cs.fontStretch, '75%', 'condensed');
  }
});

test('sections sit 18 px apart', () => {
  const secs = $$('#left > .sec');
  ok(secs.length >= 3, 'left sidebar sections');
  for (const s of secs) eq([css(s, 'padding-top'), css(s, 'padding-bottom')], ['12px', '6px'], 'padding');
  const gap = secs[1].querySelector('h2').getBoundingClientRect().top - secs[0].getBoundingClientRect().bottom;
  ok(gap <= 18.5, `${r2(gap)} px from one section to the next title`);
});

test('all sidebar text is black, apart from the section titles', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), l = addLink(a.id, b.id, { label: { text: 'x' } });
  select(a.id, b.id, l.id);
  const texts = $$('#left *, #right *').filter(el => !el.closest('h2') && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())
    && parseFloat(css(el, 'font-size')) > 0 && !el.closest('.btn'));
  ok(texts.length > 40, `found ${texts.length} pieces of text`);
  for (const el of texts) eq(css(el, 'color'), 'rgb(34, 34, 34)', `"${el.textContent.trim().slice(0, 20)}" black`);
  for (const h of $$('#left h2, #right h2')) eq(css(h, 'color'), 'rgb(255, 99, 71)', `${h.textContent} stays tomato`);
});

test('sidebar text is 13 px, small text 12 px', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }); addLink(a.id, b.id); select(a.id);
  eq(css($('#right [data-action="duplicate"]'), 'font-size'), '13px', 'option buttons');
  eq(css($('#right .summary'), 'font-size'), '13px', 'summary');
  eq(css($('#right .row .lbl'), 'font-size'), '12px', 'labels');
  eq(css($('#right input[data-prop="tsize"]'), 'font-size'), '13px', 'number fields');
  eq(css($('#right input.maintext'), 'font-size'), '14px', 'text box');
  eq(css($('#left .netname'), 'font-size'), '12px'); eq(css($('#left .keys'), 'font-size'), '12px');
  eq(css($('#left .misctile .cap'), 'font-size'), '13px');
  eq(css($('#netMpsN'), 'font-size'), '13px', 'network fields');
  eq(css($('.steps button'), 'font-size'), '7px', 'stepper arrows keep their own size');
  eq(css($('#right .dirbtn'), 'font-size'), '17px', 'leg arrows keep their own size');
  eq(css($('#btnSave'), 'font-size'), '12px', 'banner buttons');
});

test('left sidebar buttons: white, without edges, their pictures inside them', () => {
  const buttons = $$('#left .shapebtn, #left .neticon, #left .miscbtn');
  ok(buttons.length >= 18, 'shapes, networks and Misc');
  for (const b of buttons) {
    eq(css(b, 'border-top-width'), '0px', 'without edges');
    eq(css(b, 'background-color'), 'rgb(255, 255, 255)', 'white');
    const r = b.getBoundingClientRect(), i = b.querySelector('svg').getBoundingClientRect();
    ok(i.left >= r.left && i.right <= r.right && i.top >= r.top && i.bottom <= r.bottom, 'picture fits its button');
  }
});

test('right sidebar buttons: white, without edges, option buttons as wide as their text', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }); addLink(a.id, b.id); addOpenLeg(a.id, 'n');
  select(a.id, b.id, ...state.legs.map(l => l.id));
  const buttons = $$('#right .btn, #right .ibtn, #right .dirbtn, #right .shapebtn');
  ok(buttons.length > 20, 'options, turn, align, leg pad and shape buttons');
  for (const el of buttons) {
    eq(css(el, 'border-top-width'), '0px', `${el.dataset.action || el.className} without edges`);
    eq(css(el, 'background-color'), 'rgb(255, 255, 255)', 'white');
  }
  for (const el of $$('#right .actions .btn')) {
    if (!el.textContent.trim()) continue;
    const r = document.createRange(); r.selectNodeContents(el);
    const text = r.getBoundingClientRect().width, pad = parseFloat(css(el, 'padding-left')) + parseFloat(css(el, 'padding-right'));
    const w = el.getBoundingClientRect().width;
    if (el.dataset.key) ok(w > text + pad + 10 && w < text + pad + 50, `"${el.textContent}" hugs its text and key cap`);
    else near(w, text + pad, 1, `"${el.textContent}" hugs its text`);
  }
});

test('colour circles have no edge, apart from beige and white', () => {
  const t = addTensor({ x: 0, y: 0 }); select(t.id);
  const sws = $$('#newColor .sw[data-color], #right .sw[data-field="fill"][data-color]');
  ok(sws.length >= 14, 'found swatches');
  for (const sw of sws) {
    const edged = parseFloat(css(sw, 'border-top-width')) > 0 && css(sw, 'border-top-style') !== 'none';
    const light = [BEIGE, WHITE].includes(sw.dataset.color);
    eq(edged, light, `${sw.title} edge`);
  }
});

test('sidebar shape icons all share one edge width, as thick as the circle\u2019s', () => {
  const circle = +$('#shapeLib [data-shape="circle"] path').getAttribute('stroke-width');
  near(circle, settings.edgeW * (30 - 6) / SHAPES.circle.w, 0.01, 'circle icon edge = real 4 pt edge at icon scale');
  for (const k of ['square', 'rect', 'triangle', 'corner']) eq(+$(`#shapeLib [data-shape="${k}"] path`).getAttribute('stroke-width'), circle, `${k} same as circle`);
  ok(!$('#shapeLib [data-shape="dot"] path').hasAttribute('stroke'), 'dot has no edge, like the real dot');
  const t = addTensor({ x: 0, y: 0, sw: 6 }); select(t.id);
  for (const p of $$('#right .shapegrid path[stroke], #right .dircenter path')) eq(+p.getAttribute('stroke-width'), circle, 'right sidebar icons too');
});

test('banner height, with title and logo scaled to it', () => {
  const h = $('#banner').getBoundingClientRect().height;
  ok(h >= 80 && h <= 96, `banner ${h}px`);
  ok(parseFloat(css($('.brand'), 'font-size')) >= 40, 'title (40 px on narrow windows, 50 px otherwise)');
  const lh = $('#banner img.logo').getBoundingClientRect().height;
  ok(lh >= 56 && lh <= h - 12, `logo ${lh}px fits with a margin`);
});

test('banner fits a 1280 px wide window without cutting anything off', () => {
  if (window.innerWidth < 1280) skip('needs a window at least 1280 px wide (as tests/run.sh has)');
  const b = $('#banner');
  ok(b.scrollWidth <= b.clientWidth, `needs ${b.scrollWidth}px of ${b.clientWidth}px`);
  for (const id of ['#chkWhite', '#chkSelOnly', '#btnPDF', '#btnDefaults']) ok($(id).getBoundingClientRect().right <= b.clientWidth, `${id} visible`);
});
