'use strict';
/* ---------- Tensorosaurus test suite ----------
   Runs inside the real page: open index.html?test (or run tests/run.sh).
   Every test starts from an empty drawing with default settings. Downloads, toasts and
   autosave are captured instead of happening, and localStorage is restored at the end. */

(() => {
  const tests = [];
  const test = (name, fn) => tests.push({ name, fn });

  /* ---------- assertions ---------- */
  class Fail extends Error {}
  const ok = (v, msg) => { if (!v) throw new Fail(msg || 'expected a true value'); };
  const eq = (a, b, msg) => {
    const ja = JSON.stringify(a), jb = JSON.stringify(b);
    if (ja !== jb) throw new Fail(`${msg ? msg + ': ' : ''}expected ${jb}, got ${ja}`);
  };
  const near = (a, b, tol = 0.5, msg) => {
    if (!(Math.abs(a - b) <= tol)) throw new Fail(`${msg ? msg + ': ' : ''}expected ≈${b}, got ${a}`);
  };

  /* ---------- helpers ---------- */
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const css = (el, p) => getComputedStyle(el).getPropertyValue(p);
  const downloads = [], toasts = [];
  const openLegs = () => state.legs.filter(l => !l.b);
  const links = () => state.legs.filter(l => l.b);
  const rightTitles = () => $$('#right .sec h2').map(h => h.textContent);
  const select = (...ids) => { sel.clear(); ids.forEach(id => sel.add(id)); refreshAll(); };
  const clickRight = action => {
    const b = $(`#right [data-action="${action}"]`);
    ok(b, `button "${action}" is shown in the right sidebar`);
    b.click();
  };
  const freeEnd = l => { const g = legGeom(l); return g.p1; };
  const drawingBox = () => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const it of buildScene(null, true)) {
      if (it.kind !== 'path') continue;
      const h = it.sw / 2;
      for (const c of it.cmds) for (let i = 1; i < c.length; i += 2) {
        x0 = Math.min(x0, c[i] - h); x1 = Math.max(x1, c[i] + h); y0 = Math.min(y0, c[i + 1] - h); y1 = Math.max(y1, c[i + 1] + h);
      }
    }
    return { w: x1 - x0, h: y1 - y0 };
  };
  const center = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const canvasPoint = (fx = 0.5, fy = 0.5) => { const r = svgEl.getBoundingClientRect(); return [r.left + r.width * fx, r.top + r.height * fy]; };
  const pointer = (type, target, [x, y]) => target.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, pointerId: 1, isPrimary: true }));
  const dragFromSidebar = (el, to, via) => {
    pointer('pointerdown', el, center(el));
    pointer('pointermove', document.body, via || [center(el)[0] + 40, center(el)[1]]);
    pointer('pointermove', document.body, to);
    pointer('pointerup', document.body, to);
  };
  const tight = el => (parseFloat(css(el, 'letter-spacing')) || 0) <= 0.02 * parseFloat(css(el, 'font-size'));
  const blobText = b => b.text();
  const cc = document.createElement('canvas').getContext('2d');
  const cssHex = c => { cc.fillStyle = '#000000'; cc.fillStyle = c; return cc.fillStyle; }; // any CSS colour → '#rrggbb', as a canvas reads it

  // line defaults come from the app itself (they are not remembered between visits)
  const APP_LINE = { edge: settings.edge, edgeW: settings.edgeW };
  function reset() {
    state = newState();
    sel.clear(); drag = null; lastPress = null; spaceDown = false;
    Object.assign(settings, APP_LINE, { snap: false, white: false, selOnly: true, newFill: SLATEBLUE, projName: '' });
    $('#projName').value = '';
    clipboardFrag = null; legStyleClip = null; lastPointer = null; addDrag.justDropped = false;
    closeColorPop(); closePicker();
    ['netMpsN', 'netMpoN'].forEach(id => ($('#' + id).value = 5));
    $('#netLx').value = 4; $('#netLy').value = 3; $('#netDepth').value = 3;
    downloads.length = 0; toasts.length = 0;
    initHistory();
    refreshAll();
  }

  /* ======================================================================
     Layout and style
     ====================================================================== */
  test('title letters are set close together', () => {
    const b = $('.brand');
    eq(b.textContent, 'TENSOROSAURUS');
    const ls = parseFloat(css(b, 'letter-spacing')) || 0;
    ok(ls <= 0.02 * parseFloat(css(b, 'font-size')), `letter-spacing ${ls}px is small`);
  });

  test('section titles are tomato, tightly spaced, with a thick black line underneath', () => {
    const hs = $$('#left .sec h2, #right .sec h2');
    ok(hs.length >= 5, 'found section titles');
    for (const h of hs) {
      eq(css(h, 'color'), 'rgb(255, 99, 71)', `colour of "${h.textContent}"`);
      ok(tight(h), `letters of "${h.textContent}" close together`);
      const lineEl = h.closest('.duohead') || h;
      ok(parseFloat(css(lineEl, 'border-bottom-width')) >= 2 && css(lineEl, 'border-bottom-style') === 'solid', `thick line under "${h.textContent}"`);
      eq(css(lineEl, 'border-bottom-color'), 'rgb(34, 34, 34)', `black line under "${h.textContent}"`);
      ok(parseFloat(css(h, 'font-size')) >= 21, `"${h.textContent}" is larger than before (19 px)`);
      const gap = parseFloat(css(h, 'padding-bottom')) + (lineEl === h ? 0 : parseFloat(css(lineEl, 'padding-bottom')));
      ok(gap <= 4, `"${h.textContent}" sits close to its line (${gap}px)`);
    }
  });

  test('DIN Condensed text is always tightly spaced', () => {
    const din = $$('*').filter(el => /DIN Condensed/.test(css(el, 'font-family')) && el.textContent.trim() && el.children.length === 0);
    ok(din.length >= 5, 'found DIN text');
    for (const el of din) ok(tight(el), `"${el.textContent.trim()}" is tight`);
  });

  test('sidebars have no edge lines', () => {
    for (const id of ['#left', '#right']) {
      for (const side of ['left', 'right', 'top', 'bottom']) {
        const w = parseFloat(css($(id), `border-${side}-width`)) || 0;
        ok(w === 0 || css($(id), `border-${side}-style`) === 'none', `${id} ${side} edge`);
      }
    }
  });

  test('left sidebar has Add tensor, Add network, Misc, Mouse & keys', () => {
    eq($$('#left .sec h2').map(h => h.textContent), ['Add tensor', 'Add network', 'Misc', 'Mouse & keys']);
  });

  test('right sidebar has the same beige as the left one', () => {
    eq(css($('#right'), 'background-color'), css($('#left'), 'background-color'));
    eq(css($('#left'), 'background-color'), 'rgb(253, 245, 230)');
  });

  test('artboard is white, shows a dotted grid and no empty-canvas message', () => {
    eq(css($('#stage'), 'background-color'), 'rgb(255, 255, 255)');
    ok(!$('#hint'), 'no hint element');
    ok(!/empty swamp/i.test($('#stage').textContent), 'no empty message text');
    const grid = $('#gridRect');
    ok(grid && css(grid, 'display') !== 'none', 'grid is visible');
    ok($('#gridPat circle'), 'grid is made of dots');
    eq(grid.getAttribute('fill'), 'url(#gridPat)');
  });

  test('grid dots are 24 pt apart, half a circle tensor', () => {
    eq(GRID, 24);
    eq(GRID, SHAPES.circle.w / 2);
    const p = $('#gridPat');
    eq([+p.getAttribute('width'), +p.getAttribute('height')], [24, 24]);
    const c = p.querySelector('circle');
    eq([+c.getAttribute('cx') + +p.getAttribute('x'), +c.getAttribute('cy') + +p.getAttribute('y')], [0, 0], 'dots sit on multiples of 24');
  });

  test('snapping and open legs line up with the dots', () => {
    eq(snapV(13), 12); eq(snapV(5), 0); eq(snapV(19), 24);
    const t = addTensor({ x: 0, y: 0 });
    const l = addOpenLeg(t.id, 'n');
    eq(Math.abs(l.end[1]) % SNAP, 0, 'free end of an up leg is on a snap point');
    eq(LEG_OUT, 36, 'open legs stick out 36 pt (was 24)');
    near(legGeom(l).p0[1] - legGeom(l).p1[1], 36, 0.3, 'drawn that long past the circle');
  });

  test('default zoom is further out and shows as 100%', () => {
    ok(DEFAULT_ZOOM < 1, 'zoomed out');
    near(DEFAULT_ZOOM * GRID, 19.2, 3, 'about 19 px between dots');
    $('#zoomPct').click();
    eq(view.k, DEFAULT_ZOOM);
    eq($('#zoomPct').textContent, '100%');
    zoomCenter(1.25);
    eq($('#zoomPct').textContent, '125%');
    $('#zoomPct').click();
    eq(view.k, DEFAULT_ZOOM, 'reset button goes back to the default');
  });

  test('fit never zooms in past the default (small drawings stay small)', () => {
    addTensor({ x: 0, y: 0 }); renderCanvas();
    fitView();
    ok(view.k <= DEFAULT_ZOOM + 1e-9, `zoom ${view.k}`);
    reset(); renderCanvas(); fitView();
    eq(view.k, DEFAULT_ZOOM, 'empty canvas');
  });

  test('grid stays visible with snap off and on', () => {
    settings.snap = false; renderCanvas();
    ok(css($('#gridRect'), 'display') !== 'none', 'snap off');
    settings.snap = true; renderCanvas();
    ok(css($('#gridRect'), 'display') !== 'none', 'snap on');
  });

  test('grid dots are not part of exports', () => {
    addTensor({ x: 0, y: 0 });
    const prep = prepareExport();
    ok(!/gridPat|<pattern/.test(prep.body), 'no grid in export body');
  });

  /* ======================================================================
     Shapes and default sizes
     ====================================================================== */
  test('shape library is circle, square, rectangle, triangle, dot', () => {
    eq(LIB_SHAPES, ['circle', 'square', 'rect', 'triangle', 'dot']);
    eq($$('#shapeLib [data-shape]').map(b => b.dataset.shape), LIB_SHAPES);
  });

  test('trapezoid, rhombus, hexagon and half circle are gone', () => {
    for (const k of ['trapezoid', 'diamond', 'hexagon', 'dshape']) ok(!SHAPES[k], `${k} removed`);
    eq(getShapeDef('hexagon'), SHAPES.circle, 'unknown shapes (old files) fall back to circle');
  });

  test('no "create your own shape" option anywhere', () => {
    ok(!$('#btnCustomShape') && !$('#modal') && !$('[data-action="customShape"]'), 'no custom-shape controls');
    const t = addTensor({ x: 0, y: 0 }); select(t.id);
    eq($$('#right .shapegrid [data-shape]').length, LIB_SHAPES.length, 'tensor panel offers only library shapes');
    ok(!/create your own/i.test(document.body.textContent), 'no such text');
    ok(typeof openShapeEditor === 'undefined', 'editor code removed');
  });

  test('default circle is 48×48 with 4 pt outline', () => {
    const t = addTensor({ x: 0, y: 0 });
    eq([t.shape, t.w, t.h, t.sw], ['circle', 48, 48, 4]);
  });

  test('other shapes are roughly the same size as the circle', () => {
    for (const k of ['square', 'rect', 'triangle']) {
      const d = SHAPES[k];
      ok(Math.min(d.w, d.h) >= 38 && Math.max(d.w, d.h) <= 80, `${k} is ${d.w}×${d.h}`);
    }
    const t = addTensor({ shape: 'square', x: 0, y: 0 });
    eq(t.sw, 4, 'square outline');
  });

  test('new legs and links are 4 pt', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 0 });
    eq(addLink(a.id, b.id).sw, 4, 'link');
    eq(addOpenLeg(a.id, 'n').sw, 4, 'open leg');
  });

  test('triangle corners are sharp', () => {
    const d = SHAPES.triangle;
    const xs = d.cmds(d.w, d.h).flatMap(c => c.slice(1).filter((_, i) => i % 2 === 0));
    ok(Math.max(...xs) >= d.w / 2 - 0.6, `tip reaches ${Math.max(...xs).toFixed(2)} of ${d.w / 2}`);
  });

  test('changing a tensor shape uses the new default size', () => {
    const t = addTensor({ x: 0, y: 0 }); select(t.id);
    $('#right [data-action="setShape"][data-shape="square"]').click();
    eq([t.shape, t.w, t.h], ['square', SHAPES.square.w, SHAPES.square.h]);
  });

  test('clicking a library shape adds it in view and selects it', () => {
    $('#shapeLib [data-shape="triangle"]').click();
    eq(state.tensors.length, 1);
    eq(state.tensors[0].shape, 'triangle');
    ok(sel.has(state.tensors[0].id), 'selected');
    $('#shapeLib [data-shape="triangle"]').click();
    ok(Math.hypot(state.tensors[0].x - state.tensors[1].x, state.tensors[0].y - state.tensors[1].y) >= 40, 'second one does not stack on the first');
  });

  test('colour for new tensors applies to new tensors', () => {
    $(`#newColor .sw[data-color="${OLIVE}"]`).click();
    eq(settings.newFill, OLIVE);
    $('#shapeLib [data-shape="circle"]').click();
    eq(state.tensors[0].fill, OLIVE);
  });

  test('Add tensor: white shape buttons without edges and no hint text', () => {
    const sec = $$('#left .sec').find(x => x.querySelector('h2').textContent === 'Add tensor');
    ok(!/Click a shape/.test(sec.textContent) && !sec.querySelector('.note'), 'no hint text');
    for (const b of $$('#shapeLib .shapebtn')) {
      eq(css(b, 'border-top-width'), '0px', 'without edges');
      eq(css(b, 'background-color'), 'rgb(255, 255, 255)', 'white');
    }
  });

  test('page files load by relative paths, so the app works in a GitHub Pages subfolder', () => {
    const refs = [...document.querySelectorAll('script[src], link[href], img[src]')].map(e => e.getAttribute('src') || e.getAttribute('href'));
    ok(refs.length >= 10, 'scripts, styles and logo found');
    for (const r of refs) ok(!/^(\/|[a-z]+:)/i.test(r), `${r} is relative`);
  });

  test('Misc buttons are the same size as the Add tensor buttons', () => {
    const shape = $('#shapeLib .shapebtn').getBoundingClientRect(), tx = $('#btnText').getBoundingClientRect();
    near(tx.width, shape.width, 0.5, 'Text as wide as a tensor button'); near(tx.height, shape.height, 0.5, 'and as tall');
    near($('#btnBoxHand').getBoundingClientRect().bottom - $('#btnBoxRect').getBoundingClientRect().top, shape.height, 0.5, 'the box pair makes one tensor-sized square');
    near($('#btnBoxRect').getBoundingClientRect().width, shape.width, 0.5, 'box buttons as wide');
    near(tx.left, shape.left, 0.5, 'lined up with the tensor column');
    for (const id of ['#btnText', '#btnBoxRect', '#btnBoxHand']) {
      const b = $(id).getBoundingClientRect(), i = $(id + ' svg').getBoundingClientRect();
      ok(i.width <= b.width && i.height <= b.height, `${id} picture fits its button`);
    }
  });

  /* ======================================================================
     Add network
     ====================================================================== */
  test('Add network has four rows in order MPS, MPO, PEPS, TTN', () => {
    eq($$('#left .neticon').map(b => b.dataset.net), ['mps', 'mpo', 'peps', 'ttn']);
    eq($$('#left .netname').map(n => n.textContent), ['MPS', 'MPO', 'PEPS', 'TTN']);
  });

  test('each network row shows a picture in its colour', () => {
    const want = { mps: SLATEBLUE, mpo: TOMATO, peps: OLIVE, ttn: '#ffc400' };
    for (const [k, c] of Object.entries(want)) {
      const svg = $(`.neticon[data-net="${k}"] svg`);
      ok(svg && svg.querySelectorAll(`path[fill="${c}"]`).length >= 3, `${k} picture has ${c} tensors`);
    }
  });

  test('network pictures draw tensor edges and legs slightly thicker than the scaled-down network', () => {
    for (const k of ['mps', 'mpo', 'peps', 'ttn']) {
      const svg = $(`.neticon[data-net="${k}"] svg`);
      const c = { mps: SLATEBLUE, mpo: TOMATO, peps: OLIVE, ttn: '#ffc400' }[k];
      const tensors = [...svg.querySelectorAll(`path[fill="${c}"]`)], legs = [...svg.querySelectorAll('path[fill="none"]')];
      ok(tensors.length >= 3 && legs.length >= 1, `${k} has tensors and legs`);
      for (const t of tensors) near(+t.getAttribute('stroke-width'), 4 * NET_ICON_EDGE, 0.01, `${k} tensor edge ${NET_ICON_EDGE}× the 4 pt edge`);
      for (const l of legs) near(+l.getAttribute('stroke-width'), 4 * NET_ICON_EDGE, 0.01, `${k} legs ${NET_ICON_EDGE}× too`);
      ok(NET_ICON_EDGE > 1 && NET_ICON_EDGE <= 1.6, 'only slightly thicker');
    }
  });

  test('network pictures are centred and have the same proportions as the drawn networks', () => {
    for (const k of ['mps', 'mpo', 'peps', 'ttn']) {
      const svg = $(`.neticon[data-net="${k}"] svg`);
      ok(svg.getAttribute('viewBox') && !svg.hasAttribute('preserveAspectRatio'), `${k} scales to fit, centred`);
      reset();
      addPreset(netOptions(k, NET_ICON_SAMPLE[k]));
      const b = drawingBox();
      near(+svg.dataset.aspect, b.w / b.h, 0.02, `${k} proportions`);
      const vb = svg.getAttribute('viewBox').split(' ').map(Number);
      near(vb[2], b.w, 0.5, `${k} picture width matches`); near(vb[3], b.h, 0.5, `${k} picture height matches`);
      const r = svg.getBoundingClientRect(), br = svg.parentElement.getBoundingClientRect();
      near(r.left + r.width / 2, br.left + br.width / 2, 1, `${k} centred horizontally`);
      near(r.top + r.height / 2, br.top + br.height / 2, 1, `${k} centred vertically`);
    }
  });

  test('network fields have up/down arrows', async () => {
    for (const id of ['netMpsN', 'netMpoN', 'netLx', 'netLy', 'netDepth']) {
      const st = $('#' + id).closest('.stepper');
      ok(st && st.querySelector('[data-step="1"]') && st.querySelector('[data-step="-1"]'), `${id} has arrows`);
    }
    const up = $('#netMpsN').closest('.stepper').querySelector('[data-step="1"]');
    const down = $('#netMpsN').closest('.stepper').querySelector('[data-step="-1"]');
    up.click(); eq($('#netMpsN').value, '6', 'up');
    down.click(); down.click(); eq($('#netMpsN').value, '4', 'down');
    $('#netMpsN').value = 2; down.click(); eq($('#netMpsN').value, '2', 'stops at the minimum');
    $('#netDepth').value = 6; $('#netDepth').closest('.stepper').querySelector('[data-step="1"]').click();
    eq($('#netDepth').value, '6', 'stops at the maximum');
    eq(state.tensors.length, 0, 'arrows do not add a network');
    $('#netMpsN').value = 3; up.click(); addNet('mps');
    eq(state.tensors.length, 4, 'the network uses the new number');
  });

  test('Add network: slightly smaller white pictures without edges, no hint text, black units', () => {
    const sec = $$('#left .sec').find(x => x.querySelector('h2').textContent === 'Add network');
    ok(!/Click a network/.test(sec.textContent) && !sec.querySelector('.note'), 'no hint text');
    for (const b of $$('#left .neticon')) {
      const r = b.getBoundingClientRect();
      near(r.width, 92, 0.5, 'a bit smaller (was 104 wide)'); near(r.height, 46, 0.5, 'a bit smaller (was 52 high)');
      eq(css(b, 'border-top-width'), '0px', 'without edges');
      eq(css(b, 'background-color'), 'rgb(255, 255, 255)', 'white');
      const svg = b.querySelector('svg');
      ok(+svg.getAttribute('width') <= 84 && +svg.getAttribute('height') <= 38, 'picture fits the smaller button');
    }
    for (const u of $$('#left .netfields .unit')) eq(css(u, 'color'), css($('#left .netname'), 'color'), `"${u.textContent}" black like the names`);
    eq(css($('#netMpsN').closest('.netfields').querySelector('.unit'), 'color'), 'rgb(34, 34, 34)', 'sites in black ink');
  });

  test('network fields: sites, sites, columns × rows, layers', () => {
    ok($('#netMpsN') && $('#netMpoN') && $('#netLx') && $('#netLy') && $('#netDepth'), 'all fields exist');
    ok(/sites/.test($('#netMpsN').closest('.netfields').textContent), 'MPS sites');
    ok(/sites/.test($('#netMpoN').closest('.netfields').textContent), 'MPO sites');
    ok(/×/.test($('#netLx').closest('.netfields').textContent), 'PEPS a × b');
    ok(/layers/.test($('#netDepth').closest('.netfields').textContent), 'TTN layers');
    ok(!$('#netType') && !$('#netStyle') && !$('#btnAddNet'), 'old preset form is gone');
  });

  const addNet = type => { $(`.neticon[data-net="${type}"]`).click(); };

  test('MPS: n sites, n−1 links, n physical legs down, mediumslateblue', () => {
    $('#netMpsN').value = 5; addNet('mps');
    eq(state.tensors.length, 5); eq(links().length, 4); eq(openLegs().length, 5);
    ok(openLegs().every(l => l.end[1] > 0 && Math.abs(l.end[0]) < 1e-9), 'legs point straight down');
    ok(state.tensors.every(t => t.fill === SLATEBLUE), 'colour');
    ok(state.tensors.every(t => t.w === 48 && t.sw === 4), 'default size');
  });

  test('MPS uses the sites field', () => {
    $('#netMpsN').value = 3; addNet('mps');
    eq(state.tensors.length, 3);
    reset(); $('#netMpsN').value = 999; addNet('mps');
    eq(state.tensors.length, 40, 'clamped to 40');
  });

  test('networks sit on the dot grid', () => {
    for (const k of ['mps', 'mpo', 'peps', 'ttn']) {
      reset(); addNet(k);
      const xs = [...new Set(state.tensors.map(t => t.x))].sort((a, b) => a - b);
      ok(xs.every(x => Math.abs((x - xs[0]) % GRID) < 1e-6), `${k} columns are grid steps apart`);
    }
  });

  test('MPS tensors do not overlap', () => {
    addNet('mps');
    const xs = state.tensors.map(t => t.x).sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) ok(xs[i] - xs[i - 1] >= 48 + 20, 'gap between neighbours');
  });

  test('MPO: n square sites, legs up and down, tomato', () => {
    $('#netMpoN').value = 4; addNet('mpo');
    eq(state.tensors.length, 4); eq(links().length, 3); eq(openLegs().length, 8);
    ok(state.tensors.every(t => t.shape === 'square'), 'squares');
    eq(openLegs().filter(l => l.end[1] < 0).length, 4, 'up');
    eq(openLegs().filter(l => l.end[1] > 0).length, 4, 'down');
    ok(state.tensors.every(t => t.fill === TOMATO), 'colour');
  });

  test('PEPS: a × b grid, olive', () => {
    $('#netLx').value = 4; $('#netLy').value = 3; addNet('peps');
    eq(state.tensors.length, 12); eq(links().length, 3 * 3 + 4 * 2); eq(openLegs().length, 12);
    ok(state.tensors.every(t => t.fill === OLIVE), 'colour');
    eq(new Set(state.tensors.map(t => t.x)).size, 4, 'columns');
    eq(new Set(state.tensors.map(t => t.y)).size, 3, 'rows');
    for (const l of openLegs()) ok(l.end[0] > 0 && l.end[1] > 0, 'physical legs point to the bottom right');
  });

  test('TTN: number of layers, gold, spread narrowly', () => {
    $('#netDepth').value = 3; addNet('ttn');
    eq(state.tensors.length, 1 + 2 + 4); eq(links().length, 6); eq(openLegs().length, 8);
    const bottom = state.tensors.filter(t => t.y === Math.max(...state.tensors.map(u => u.y))).map(t => t.x).sort((a, b) => a - b);
    ok(bottom[1] - bottom[0] < 112, `bottom spacing ${bottom[1] - bottom[0]} (was 112)`);
    eq((bottom[1] - bottom[0]) % GRID, 0, 'on the grid');
    ok(state.tensors.every(t => t.fill === GOLD), 'colour');
    eq(new Set(state.tensors.map(t => t.y)).size, 3, 'layers');
  });

  test('adding a network selects it and can be undone', () => {
    addNet('mps');
    eq(sel.size, state.tensors.length + state.legs.length, 'everything selected');
    undo();
    eq(state.tensors.length, 0, 'undone');
    redo();
    eq(state.tensors.length, 5, 'redone');
  });

  test('Enter in a network field adds that network', () => {
    const f = $('#netMpoN'); f.value = 2;
    f.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    eq(state.tensors.length, 2);
    eq(state.tensors[0].fill, TOMATO);
  });

  /* ======================================================================
     Misc
     ====================================================================== */
  test('Misc shows picture buttons with their name below: Text, Line, Arrow, QR / SVD, Contract box (two, stacked), Bracket (three thin)', () => {
    const misc = $$('#left .sec').find(s => s.querySelector('h2').textContent === 'Misc');
    eq([...misc.querySelectorAll('button')].map(b => b.getAttribute('aria-label')), ['Text', 'Line', 'Arrow', 'QR / SVD', 'Rounded rectangle contract box', 'Hand-drawn contract box', 'Round bracket', 'Square bracket', 'Curly bracket']);
    ok([...misc.querySelectorAll('button')].every(b => b.querySelector('svg') && !b.textContent.trim()), 'pictures only on the buttons');
    const tiles = [...misc.querySelectorAll('.misctile')];
    eq(tiles.map(t => t.querySelector('.cap').innerText.replace(/\s+/g, ' ')), ['Text', 'Line', 'Arrow', 'QR / SVD', 'Contract box', 'Bracket']);
    ok(['#btnLine', '#btnArrow', '#btnCut', '#btnBoxRect'].every(id => Math.abs($(id).getBoundingClientRect().top - $('#btnText').getBoundingClientRect().top) < 0.5), 'all five tiles on one row');
    eq(tiles[4].querySelector('.cap').innerHTML, 'Contract<br>box', 'on two lines');
    const r = id => $(id).getBoundingClientRect(), cap = tiles[4].querySelector('.cap').getBoundingClientRect();
    ok(r('#btnBoxHand').top >= r('#btnBoxRect').bottom, 'box buttons one on top of the other');
    ok(cap.top >= r('#btnBoxHand').bottom && tiles[0].querySelector('.cap').getBoundingClientRect().top >= r('#btnText').bottom, 'names below');
    near(r('#btnText').top, r('#btnBoxRect').top, 0.5, 'side by side');
    const tx = r('#btnText');
    near(tx.width, tx.height, 0.5, 'the Text button is square');
    eq(css($('#btnText'), 'background-color'), 'rgb(255, 255, 255)', 'white');
    eq(css($('#btnText'), 'border-top-width'), '0px', 'without edges');
    near(r('#btnBoxHand').bottom - r('#btnBoxRect').top, tx.height, 0.5, 'the two box buttons together are as tall as Text');
    near(r('#btnBoxRect').width, tx.width, 0.5, 'and as wide: one square');
    ok($('#btnBoxHand svg rect[fill="tomato"]') && $('#btnBoxHand svg path[stroke-dasharray]'), 'a small pen drawing a dashed line');
    // Bracket: three thin buttons side by side, one square together, each showing its bracket
    const br = [...tiles[5].querySelectorAll('.miscbtn')].map(b => b.getBoundingClientRect());
    eq(tiles[5].querySelectorAll('.miscbtn').length, 3, 'three bracket buttons');
    ok(br.every(b => Math.abs(b.top - br[0].top) < 0.5 && b.width < tx.width / 3 && b.height > 2 * b.width), 'thin, side by side');
    near(br[2].right - br[0].left, tx.width, 0.5, 'together as wide as Text'); near(br[0].height, tx.height, 0.5, 'and as tall');
    ok([...tiles[5].querySelectorAll('.miscbtn svg')].every(s => s.querySelector('path')), 'each with its bracket');
  });

  test('Text adds a text box, selects it and focuses its field', () => {
    $('#btnText').click();
    eq(state.texts.length, 1);
    ok(sel.has(state.texts[0].id), 'selected');
    eq(rightTitles(), ['Selection', 'Text']);
    eq(document.activeElement, $('#right textarea.maintext'), 'text field focused');
    document.activeElement.blur();
  });

  /* ======================================================================
     Project name, open and save
     ====================================================================== */
  test('top bar has Name: [box].json, Open and Save', () => {
    const bar = $('#banner');
    ok(bar.contains($('#projName')) && bar.contains($('#btnOpen')) && bar.contains($('#btnSave')), 'controls in the banner');
    ok(/Name:/.test($('.hname').textContent) && $('.hname .ext').textContent === '.json', 'label and extension');
    const order = [$('#projName'), $('#btnOpen'), $('#btnSave')];
    ok(order[0].compareDocumentPosition(order[1]) & Node.DOCUMENT_POSITION_FOLLOWING, 'Open after name');
    ok(order[1].compareDocumentPosition(order[2]) & Node.DOCUMENT_POSITION_FOLLOWING, 'Save after Open');
    ok(!/Save project|Open project/.test($('#left').textContent), 'not in the sidebar any more');
  });

  test('Save downloads <name>.json with the whole drawing, short (defaults, leg ids and indenting left out, numbers rounded); it loads as it was', async () => {
    addNet('mps');
    const [a, b] = state.tensors;
    rotateTensors([a.id], 30);
    Object.assign(b, { fill: TOMATO, label: { text: 'B', size: 22, color: BLACK, italic: true } });
    setLegHandle(linksBetween(a.id, b.id)[0], 'a', [a.x + 10.123456, a.y - 60]); // a curve with hand-set handles
    addText({ x: 10.123456, y: 5, text: 'two\nlines', align: 'left', rot: 15, italic: true });
    addLineAt('cut', [0, 200]); addLine({ kind: 'arrow', p0: [0.333333, 1], p1: [50, 2], dash: true });
    addRectBox([0, 0]); fitBox(state.tensors.slice(0, 2).map(t => t.id));
    $('#projName').value = 'my chain';
    $('#btnSave').click();
    eq(downloads.length, 1);
    eq(downloads[0].name, 'my chain.json');
    const text = await blobText(downloads[0].blob), doc = JSON.parse(text);
    eq([doc.tensors.length, doc.legs.length, doc.texts.length, doc.lines.length, doc.boxes.length], [5, 9, 1, 2, 2]);
    const old = JSON.stringify(state, null, 1).length; // what Save wrote before
    ok(!text.includes('\n') && text.length < old / 3, `short, no indenting: ${text.length} of ${old}`);
    eq(doc.tensors[3], { id: state.tensors[3].id, x: 96 }, 'a tensor at its defaults: its id and the coordinates that are not 0');
    ok(!/"id":"[lxwb]|nextId|"sw":4|"dash":false|"tan":null|"italic":false/.test(text), 'no defaults, no ids but the tensors\'');
    eq([doc.tensors[1].label, doc.texts[0].italic], [{ text: 'B', size: 22, italic: true }, true], 'italic kept, only when on; DejaVu Sans left out');
    eq([doc.texts[0].x, doc.lines[1].p0, doc.texts[0].rot], [10.12, [0.33, 1], 15], 'numbers rounded to 0.01');
    // loaded again: every object as it was (numbers to 0.01), only the ids nobody refers to numbered again
    const before = (loadDoc(JSON.stringify(state)), deepClone(state)), bad = [];
    loadDoc(text);
    const same = (x, y, at) => {
      if (typeof x === 'number') { if (!(Math.abs(x - y) <= 0.006)) bad.push(at); return; }
      if (x && typeof x === 'object') {
        for (const k of new Set([...Object.keys(x), ...Object.keys(y || {})])) if (k !== 'nextId' && !(k === 'id' && !at.startsWith('.tensors'))) same(x[k], (y || {})[k], at + '.' + k);
        return;
      }
      if (x !== y) bad.push(at);
    };
    same(before, state, '');
    eq(bad, [], 'fields that changed');
    eq(saveDoc(), text, 'saving it again gives the same file');
    // a label on an upright leg keeps its side though saving rounds the curve: within 1e-3 of vertical is vertical
    eq([labelNormal([2e-4, 1]), labelNormal([-2e-4, 1]), labelNormal([0, -1])].map(n => n.map(v => Math.round(v))), [[1, 0], [1, 0], [1, 0]], 'labels right of upright legs');
  });

  test('project name: ".json" is not doubled, bad characters replaced, empty → tensorosaurus', () => {
    $('#projName').value = 'net.json'; $('#btnSave').click();
    eq(downloads.pop().name, 'net.json');
    $('#projName').value = 'a/b:c'; $('#btnSave').click();
    eq(downloads.pop().name, 'a-b-c.json');
    $('#projName').value = '   '; $('#btnSave').click();
    eq(downloads.pop().name, 'tensorosaurus.json');
  });

  test('⌘S saves', () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 's', metaKey: true, bubbles: true }));
    eq(downloads.length, 1);
    ok(downloads[0].name.endsWith('.json'));
  });

  const openFile = async (text, name) => {
    const dt = new DataTransfer();
    dt.items.add(new File([text], name, { type: 'application/json' }));
    const inp = $('#fileOpen');
    inp.files = dt.files;
    inp.dispatchEvent(new Event('change'));
    for (let i = 0; i < 50 && inp.value; i++) await new Promise(r => setTimeout(r, 10));
    await new Promise(r => setTimeout(r, 20));
  };

  test('Open loads a saved file and takes its name', async () => {
    addNet('peps');
    $('#btnSave').click();
    const text = await blobText(downloads[0].blob);
    reset();
    await openFile(text, 'grid.json');
    eq(state.tensors.length, 12); eq(state.legs.length, 29);
    eq($('#projName').value, 'grid');
  });

  test('Open rejects a file that is not a drawing', async () => {
    addNet('mps');
    await openFile('{"hello": 1}', 'nope.json');
    eq(state.tensors.length, 5, 'drawing untouched');
    ok(toasts.some(t => /Could not open/.test(t)), 'error shown');
    for (const bad of [{ tensors: [{ id: 't1' }, { id: 't1' }], legs: [] }, { tensors: [{ id: 't1' }], legs: [{ a: 't1', b: 't9' }] }]) {
      await openFile(JSON.stringify(bad), 'bad.json');
      eq(state.tensors.length, 5, 'drawing untouched by a broken file');
    }
    ok(toasts.some(t => /Two objects have the id t1/.test(t)), 'one id twice');
    ok(toasts.some(t => /attached to a tensor that is not there/.test(t)), 'a leg to a missing tensor');
  });

  test('a short hand-written file loads: defaults filled in, missing ids given, nextId past them all, colours made #rrggbb, ids checked (render.js); the functions figure scripts use', () => {
    const drawnHook = drawnBoxHook;
    loadDoc({ tensors: [{ id: 't1' }, { id: 't7', x: 96, shape: 'dot' }], legs: [{ a: 't1', b: 't7' }, { a: 't1' }], texts: [{ text: 'hi' }], lines: [{ kind: 'cut', p0: [0, 50], p1: [50, 50] }] });
    const [t, d] = state.tensors, [link, open] = state.legs;
    eq([t.x, t.shape, t.w, t.fill, t.stroke, t.sw, t.label.text], [0, 'circle', 48, SLATEBLUE, BLACK, 4, ''], 'a circle tensor');
    eq([d.w, d.fill, d.stroke], [16, BLACK, 'none'], 'a dot');
    eq([link.end, link.color, link.sw, link.label.t, open.label.t], [null, BLACK, 4, 0.5, 0.78], 'a link and an open leg');
    near(freeEnd(open)[1], -(24 + LEG_OUT), 0.01, 'the open leg points up, as long as a new one');
    eq([state.texts[0].size, state.lines[0].sw, state.lines[0].label], [TEXT_SIZE, CUT_SW, ''], 'text and cut');
    eq([...state.legs, ...state.texts, ...state.lines].map(o => o.id), ['l8', 'l9', 'x10', 'w11'], 'ids after the highest');
    eq(state.nextId, 12);
    ok(buildScene(null, true).length >= 6, 'it draws');
    // the defaults are frozen (saved files leave them out): changing one needs a DOC_VERSION bump and an upgradeDoc step
    const style = { italic: true, font: 'cm' }, lab = { text: '', size: 28, color: BLACK, ...style };
    eq(['circle', 'rect', 'dot'].map(shape => docDefaults('tensors', { shape })), [[48, 48], [72, 48], [16, 16]].map(([w, h], i) => ({
      x: 0, y: 0, shape: 'circle', w, h, rot: 0, fh: false, fv: false, fill: i === 2 ? BLACK : SLATEBLUE, stroke: i === 2 ? 'none' : BLACK, sw: 4, label: lab })), 'tensors');
    eq(['square', 'triangle', 'point', 'hexagon'].map(shape => docDefaults('tensors', { shape })).map(o => [o.w, o.h]), [[48, 48], [48, 48], [0, 0], [48, 48]], 'tensor sizes');
    eq([docDefaults('legs', {}), docDefaults('legs', { b: 't2' })], [null, 't2'].map(b => Object.assign(b ? { end: null } : {}, { b: null, aoA: [0, 0], aoB: [0, 0],
      bend: 0, tan: null, hk: null, color: BLACK, sw: 4, dash: false, label: { text: '', t: b ? 0.5 : 0.78, off: 24, size: 28, color: BLACK, ...style } })), 'open legs and links');
    eq(['tensors', 'legs'].map(k => docDefaults(k, { label: { text: 'A' } }).label).map(q => [q.italic, q.font]), [[false, 'sans'], [false, 'sans']], 'labels of files from before there were two fonts: as they were');
    eq([docDefaults('texts', {}), docDefaults('lines', {}), docDefaults('lines', { kind: 'cut' }), docDefaults('boxes', {})], [
      { x: 0, y: 0, text: '', size: 28, color: BLACK, italic: false, font: 'sans', align: 'center', rot: 0 },
      ...[4, 10].map(sw => ({ kind: 'line', p0: [0, 0], p1: [96, 0], bend: 0, color: BLACK, sw, dash: false, label: '', lt: 0.5, loff: null })),
      { shape: 'round', pts: [], r: 18, color: SLATEBLUE, stroke: BLACK, sw: 3 }], 'texts, lines, cuts, boxes');
    // colours: names (older or hand-written files) and #rgb become #rrggbb, 'none' stays, anything else gets the default
    loadDoc({ tensors: [{ id: 't1', fill: 'Tomato', stroke: '#ABC', label: { color: 'red" onmouseover="alert(1)' } }], legs: [{ a: 't1', color: 'nonsense', label: { color: 'white' } }],
      texts: [{ color: null }], lines: [{ color: 'olive' }], boxes: [{ color: 'none', stroke: 12 }] });
    const [u] = state.tensors, [g] = state.legs;
    eq([u.fill, u.stroke, u.label.color, g.color, g.label.color, state.texts[0].color, state.lines[0].color, state.boxes[0].color, state.boxes[0].stroke],
      [TOMATO, '#aabbcc', BLACK, BLACK, WHITE, BLACK, OLIVE, 'none', BLACK], 'colours');
    refreshAll();
    ok(sceneEl.innerHTML.includes('data-id="t1"') && !/onmouseover|alert/.test(sceneEl.innerHTML), 'drawn, with nothing of the bad colour');
    // ids: the kind's letter and a number
    for (const id of ['t1" onclick="x', 'x1', 7]) {
      let err = '';
      try { loadDoc({ tensors: [{ id }], legs: [] }); } catch (e) { err = e.message; }
      ok(/is not an id of tensors/.test(err), `id ${JSON.stringify(id)} refused`);
    }
    // for figure scripts (render.js): where a leg meets its tensor and an open leg's free end as points, a leg's middle
    // through a point, labels placed and measured without the page's drawing
    reset();
    const R = addTensor({ x: 300, shape: 'rect', w: 72, h: 240 }), C = addTensor({ x: 144 });
    const side = addOpenLeg(R.id, 'w', { label: { text: 'm', size: 20 } }), lk = addLink(C.id, R.id), bent = addLink(C.id, R.id);
    eq([side.label.t, side.label.off, side.label.size], [0.78, LEG_LABEL_OFF, 20], 'addOpenLeg: a label given is put on the default one');
    const end0 = freeEnd(side), r1 = p => p.map(v => +v.toFixed(1));
    legEndAt(side, 'a', [262, -90]);
    eq([r1(legGeom(side).p0), r1(freeEnd(side))], [[264, -90], r1(end0)], 'legEndAt: on the edge at the nearest point, the free end staying');
    freeEndAt(side, [228, -90]);
    eq(r1(legGeom(side).p1), [228, -90], 'freeEndAt');
    legEndAt(lk, 'b', [264, 60]);
    eq(r1(legGeom(lk).p1), [264, 60], 'legEndAt on a link\'s b end');
    const ends = [legGeom(bent).p0, legGeom(bent).p1].map(r1);
    legMiddleTo(bent, [210, 60]);
    eq([geomAt(legGeom(bent), 0.5).p, legGeom(bent).p0, legGeom(bent).p1].map(r1), [[210, 60], ...ends], 'legMiddleTo: the middle there, the ends where they were');
    refreshAll();
    const drawn = legLabelBox(side);
    let b0;
    try { drawnBoxHook = null; b0 = legLabelBox(side); } finally { drawnBoxHook = drawnHook; }
    ok(Math.abs(b0.x0 - drawn.x0) < 2 && Math.abs(b0.y1 - drawn.y1) < 3, `a label measured as the exports do, near the drawn box: ${JSON.stringify([b0, drawn])}`);
  });

  test('Open accepts older files (removed shapes, custom shapes field)', async () => {
    const old = { tensors: [{ id: 't1', x: 0, y: 0, shape: 'hexagon', w: 40, h: 36, rot: 0, fh: false, fv: false, fill: 'gold', stroke: '#222', sw: 1.6, label: { text: '', size: 13, color: null } }], legs: [], texts: [], customShapes: [], nextId: 2 };
    await openFile(JSON.stringify(old), 'old.json');
    eq(state.tensors.length, 1);
    ok(tensorCmds(state.tensors[0]).length > 0, 'still draws');
    eq(state.tensors[0].sw, 1.6, 'old line width kept');
  });

  test('exports are named after the project', async () => {
    addTensor({ x: 0, y: 0 });
    $('#projName').value = 'figure 1';
    await exportSVG();
    eq(downloads.pop().name, 'figure 1.svg');
  });

  test('settings: only snap, background, selection, colour and name are remembered', () => {
    const backup = localStorage.getItem('tensorosaurus.settings');
    try {
      settings.edgeW = 1.6; settings.projName = 'kept';
      realSaveSettings();
      eq(Object.keys(JSON.parse(localStorage.getItem('tensorosaurus.settings'))).sort(), [...SAVED_SETTINGS, 'sv'].sort());
      localStorage.setItem('tensorosaurus.settings', JSON.stringify({ edgeW: 1.6, edge: 'red', snap: true, projName: 'x', sv: SETTINGS_VERSION }));
      Object.assign(settings, APP_LINE);
      loadSettings();
      eq([settings.edgeW, settings.edge, settings.snap, settings.projName], [APP_LINE.edgeW, APP_LINE.edge, true, 'x']);
    } finally {
      if (backup == null) localStorage.removeItem('tensorosaurus.settings'); else localStorage.setItem('tensorosaurus.settings', backup);
    }
  });

  /* ======================================================================
     Right sidebar sections
     ====================================================================== */
  test('nothing selected → Selection only', () => {
    eq(rightTitles(), ['Selection']);
  });

  test('tensor selected → Selection, Add a leg, Tensor', () => {
    const t = addTensor({ x: 0, y: 0 }); select(t.id);
    eq(rightTitles(), ['Selection', 'Add a leg', 'Tensor']);
  });

  test('leg or link selected → Selection, Lines', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 0 });
    const l = addLink(a.id, b.id); select(l.id);
    eq(rightTitles(), ['Selection', 'Lines']);
    const o = addOpenLeg(a.id, 'n'); select(o.id);
    eq(rightTitles(), ['Selection', 'Lines']);
    select(l.id, o.id);
    eq(rightTitles(), ['Selection', 'Lines (2)']);
  });

  test('tensors and legs selected → all four sections, never Network', () => {
    addNet('mps');
    select(...state.tensors.map(t => t.id), ...state.legs.map(l => l.id));
    eq(rightTitles(), ['Selection', 'Add a leg', 'Align', 'Tensors (5)', 'Lines (9)']);
    ok(!rightTitles().some(t => /network/i.test(t)), 'no Network section');
  });

  test('Add a leg pad has 8 directions around the tensor picture', () => {
    const t = addTensor({ x: 0, y: 0 }); select(t.id);
    const sec = $$('#right .sec').find(s => s.querySelector('h2').textContent === 'Add a leg');
    eq([...sec.querySelectorAll('.dirbtn')].map(b => b.dataset.dir), ['nw', 'n', 'ne', 'w', 'e', 'sw', 's', 'se']);
    ok(sec.querySelector('.dircenter svg'), 'tensor picture in the middle');
    const selSec = $$('#right .sec')[0];
    ok(!selSec.querySelector('.dirpad'), 'pad is no longer inside Selection');
  });

  /* ======================================================================
     Colours and text
     ====================================================================== */
  test('default font size is 28 px for tensor labels, leg labels and free text', () => {
    const t = addTensor({ x: 0, y: 0 });
    eq(t.label.size, 28, 'tensor');
    eq(addOpenLeg(t.id, 'n').label.size, 28, 'leg');
    eq(addText({}).size, 28, 'text');
    select(t.id);
    eq($('#right input[data-prop="tsize"]').value, '28', 'shown in the panel');
  });

  test('font colour is one rounded chip, not a row of circles', () => {
    const t = addTensor({ x: 0, y: 0 });
    const a = addTensor({ x: 100, y: 0 }), l = addLink(t.id, a.id);
    const x = addText({});
    for (const [id, field] of [[t.id, 'tlabel'], [l.id, 'llabel'], [x.id, 'textColor']]) {
      select(id);
      const chip = $(`#right .chip[data-colorpop="${field}"]`);
      ok(chip, `${field} chip`);
      ok(parseFloat(css(chip, 'border-top-left-radius')) > 0 && chip.offsetWidth > chip.offsetHeight, `${field} chip is a rounded rectangle`);
      ok(!$(`#right .sw[data-field="${field}"]`), `${field} has no swatch row`);
    }
  });

  test('clicking the font colour chip opens the colour menu and applies a colour', () => {
    const t = addTensor({ x: 0, y: 0 }); commit(); select(t.id);
    const pop = $('#colorPop');
    ok(pop.classList.contains('hidden'), 'closed at first');
    $('#right .chip[data-colorpop="tlabel"]').click();
    ok(!pop.classList.contains('hidden'), 'opens');
    eq(pop.querySelectorAll('.sw[data-color]').length, SWATCHES.length, 'all colours, no automatic');
    pop.querySelector(`.sw[data-color="${TOMATO}"]`).click();
    eq(t.label.color, TOMATO);
    ok(pop.classList.contains('hidden'), 'closes after choosing');
    eq(css($('#right .chip[data-colorpop="tlabel"]'), 'background-color'), 'rgb(255, 99, 71)', 'chip shows the colour');
    undo(); eq(state.tensors[0].label.color, BLACK, 'undoable');
  });

  test('tensor text is black unless given a colour: never white by itself on a dark tensor', () => {
    const t = addTensor({ x: 0, y: 0, fill: BLACK, label: { text: 'A' } }), u = addTensor({ x: 96, y: 0, fill: SLATEBLUE });
    u.label.text = 'B'; refreshAll();
    const ink = x => buildScene(null, true).find(q => q.role === 'tlabel' && q.id === x.id).color;
    eq([t.label.color, u.label.color], [BLACK, BLACK], 'new tensors: black text');
    eq([ink(t), ink(u)], [BLACK, BLACK], 'drawn black, even on a black tensor');
    select(t.id); $('#right .chip[data-colorpop="tlabel"]').click();
    ok(!$('#colorPop .sw[data-color="auto"]'), 'no automatic choice');
    $(`#colorPop .sw[data-color="${WHITE}"]`).click();
    eq(ink(tensorById(t.id)), WHITE, 'white when chosen');
    loadDoc({ v: DOC_VERSION, tensors: [{ ...deepClone(u), id: 't9', fill: BLACK, label: { text: 'C', size: 22, color: null } }], legs: [], texts: [], nextId: 10 });
    eq(buildScene(null, true).find(q => q.role === 'tlabel').color, BLACK, 'an older drawing\'s automatic text: black now');
  });

  test('colour menu closes on a click elsewhere and on Escape', () => {
    const t = addTensor({ x: 0, y: 0 }); select(t.id);
    $('#right .chip[data-colorpop="tlabel"]').click();
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    ok($('#colorPop').classList.contains('hidden'), 'click elsewhere');
    $('#right .chip[data-colorpop="tlabel"]').click();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    ok($('#colorPop').classList.contains('hidden'), 'Escape');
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

  test('beige is the sidebar beige', () => {
    const sw = $('#newColor .sw[title="beige"]');
    ok(sw, 'beige swatch');
    eq(css(sw, 'background-color'), css($('#left'), 'background-color'));
  });

  test('no symbol bar; LaTeX still works in text fields', () => {
    ok(!$('#greek') && !$('.alpha') && !$('[data-greek]'), 'no symbol button or menu');
    ok(typeof openGreek === 'undefined', 'code removed');
    const t = addTensor({ x: 0, y: 0 }); select(t.id);
    const f = $('#right input[data-prop="tlabel"]');
    f.value = '\\lambda_1'; f.dispatchEvent(new Event('change', { bubbles: true }));
    renderCanvas();
    ok(/λ/.test($('#scene text').textContent), 'λ drawn');
  });

  /* ======================================================================
     Snapping, icons, name, dragging, paste, align, logo, banner
     ====================================================================== */
  test('snap to grid uses half-grid points (every 12 pt)', () => {
    eq(SNAP, GRID / 2);
    settings.snap = true;
    eq([snapV(11), snapV(13), snapV(-7)], [12, 12, -12]);
    const t = addTensor({ x: 12, y: 0 }); select(t.id);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    eq(t.x, 24, 'arrow key moves one half-grid step');
  });

  test('sidebar shape icons all share one edge width, as thick as the circle\u2019s', () => {
    const circle = +$('#shapeLib [data-shape="circle"] path').getAttribute('stroke-width');
    near(circle, settings.edgeW * (30 - 6) / SHAPES.circle.w, 0.01, 'circle icon edge = real 4 pt edge at icon scale');
    ok(circle >= 1.9, 'thicker than the old 1.3');
    for (const k of ['square', 'rect', 'triangle']) eq(+$(`#shapeLib [data-shape="${k}"] path`).getAttribute('stroke-width'), circle, `${k} same as circle`);
    ok(!$('#shapeLib [data-shape="dot"] path').hasAttribute('stroke'), 'dot has no edge, like the real dot');
    const t = addTensor({ x: 0, y: 0, sw: 6 }); select(t.id);
    for (const p of $$('#right .shapegrid path[stroke], #right .dircenter path')) eq(+p.getAttribute('stroke-width'), circle, 'right sidebar icons too');
  });

  test('project name is empty by default', () => {
    eq($('#projName').getAttribute('value'), '', 'page default');
    const backup = localStorage.getItem('tensorosaurus.settings');
    try {
      localStorage.setItem('tensorosaurus.settings', JSON.stringify({ projName: 'tensorosaurus' }));
      loadSettings();
      eq(settings.projName, '', 'the old default name is dropped');
      localStorage.setItem('tensorosaurus.settings', JSON.stringify({ projName: 'my figure' }));
      loadSettings();
      eq(settings.projName, 'my figure', 'a real name is kept');
    } finally {
      if (backup == null) localStorage.removeItem('tensorosaurus.settings'); else localStorage.setItem('tensorosaurus.settings', backup);
    }
  });

  test('drag a shape from the sidebar onto the board', () => {
    const to = canvasPoint(0.3, 0.4);
    dragFromSidebar($('#shapeLib [data-shape="square"]'), to);
    eq(state.tensors.length, 1);
    const w = toWorld({ clientX: to[0], clientY: to[1] });
    near(state.tensors[0].x, w[0], 0.01); near(state.tensors[0].y, w[1], 0.01);
    eq(state.tensors[0].shape, 'square');
    ok(sel.has(state.tensors[0].id), 'selected');
    ok(!$('#dragGhost'), 'preview removed');
  });

  test('drag a network from the sidebar onto the board', () => {
    const to = canvasPoint(0.6, 0.5);
    $('#netMpsN').value = 3;
    dragFromSidebar($('.neticon[data-net="mps"]'), to);
    eq(state.tensors.length, 3);
    const w = toWorld({ clientX: to[0], clientY: to[1] });
    near(state.tensors.reduce((a, t) => a + t.x, 0) / 3, w[0], 0.01, 'centred on the drop point');
    near(state.tensors[0].y, w[1], 0.01);
    eq(sel.size, 3 + 2 + 3, 'whole network selected');
  });

  test('drag Misc items from the sidebar onto the board: text, line, arrow, QR / SVD, rounded box', () => {
    const cases = [['#btnText', 'text'], ['#btnBoxRect', 'box'], ['#btnLine', 'line'], ['#btnArrow', 'arrow'], ['#btnCut', 'cut']];
    cases.forEach(([id, kind], i) => {
      const to = canvasPoint(0.25 + 0.12 * i, 0.4 + 0.05 * i), w = toWorld({ clientX: to[0], clientY: to[1] });
      const el = $(id);
      pointer('pointerdown', el, center(el));
      pointer('pointermove', document.body, [center(el)[0] + 40, center(el)[1]]);
      ok($('#dragGhost') && $('#dragGhost svg').innerHTML.length > 20, `${kind}: a preview follows the pointer`);
      pointer('pointermove', document.body, to);
      pointer('pointerup', document.body, to);
      el.click(); // the click that ends a drag adds nothing more
      ok(!$('#dragGhost'), `${kind}: preview removed`);
      const id1 = [...sel][0];
      eq(sel.size, 1, `${kind}: the new one is selected`);
      const c = kind === 'text' ? [textById(id1).x, textById(id1).y] : kind === 'box' ? (b => [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2])(boxBBox(boxById(id1)))
        : (q => [(q.p0[0] + q.p1[0]) / 2, (q.p0[1] + q.p1[1]) / 2])(lineById(id1));
      near(c[0], w[0], 0.5); near(c[1], w[1], 0.5, `${kind}: centred where it was dropped`);
      if (kind !== 'text' && kind !== 'box') eq(lineById(id1).kind, kind);
    });
    eq([state.texts.length, state.boxes.length, state.lines.length], [1, 1, 3], 'one of each, nothing added twice');
    // the hand-drawn box is not dragged: it is drawn
    const hand = $('#btnBoxHand');
    pointer('pointerdown', hand, center(hand));
    pointer('pointermove', document.body, canvasPoint(0.5, 0.5));
    ok(!$('#dragGhost'), 'no preview for the hand-drawn box');
    pointer('pointerup', document.body, canvasPoint(0.5, 0.5));
    eq(state.boxes.length, 1, 'and nothing dropped');
  });

  test('dragging snaps to half-grid points when snap is on', () => {
    settings.snap = true;
    dragFromSidebar($('#shapeLib [data-shape="circle"]'), canvasPoint(0.37, 0.41));
    const t = state.tensors[0];
    eq([t.x % SNAP, t.y % SNAP].map(v => Math.abs(v) < 1e-9), [true, true]);
  });

  test('moving with snap on goes in whole snap steps: an object off the snap points keeps its offset', () => {
    settings.snap = true;
    const t = addTensor({ shape: 'rect', x: 5, y: 7 }), u = addTensor({ x: 48, y: 96 }); refreshAll(); select(t.id);
    const el = () => $(`#scene [data-id="${t.id}"]`), c = center(el());
    canvasDrag(el(), c, [c[0] + 3.2 * SNAP * view.k, c[1] + 0.3 * SNAP * view.k]);
    near(t.x, 5 + 3 * SNAP, 1e-6); near(t.y, 7, 1e-6, 'slid sideways, its height kept exactly');
    const back = center(el());
    canvasDrag(el(), back, [back[0] - 3 * SNAP * view.k, back[1]]);
    near(t.x, 5, 1e-6); near(t.y, 7, 1e-6, 'and back to where it was');
    select(u.id); const cu = center($(`#scene [data-id="${u.id}"]`));
    canvasDrag($(`#scene [data-id="${u.id}"]`), cu, [cu[0] + 1.6 * SNAP * view.k, cu[1] - 2.2 * SNAP * view.k]);
    eq([u.x, u.y], [48 + 2 * SNAP, 96 - 2 * SNAP], 'one on a snap point lands on one');
  });

  test('drag preview shows the real size while dragging', () => {
    const el = $('.neticon[data-net="peps"]');
    pointer('pointerdown', el, center(el));
    pointer('pointermove', document.body, canvasPoint());
    const g = $('#dragGhost svg');
    ok(g, 'preview shown');
    reset(); // (keeps the pending drag)
    const vb = g.getAttribute('viewBox').split(' ').map(Number);
    near(+g.getAttribute('width'), vb[2] * view.k, 0.5, 'width at current zoom');
    pointer('pointerup', document.body, [5, 5]);
    eq(state.tensors.length, 0, 'dropping outside the board adds nothing');
    ok(!$('#dragGhost'), 'preview removed');
  });

  test('a drag that ends on its own button does not also count as a click', () => {
    const el = $('#shapeLib [data-shape="circle"]');
    const c = center(el);
    pointer('pointerdown', el, c);
    pointer('pointermove', document.body, [c[0] + 60, c[1]]);
    pointer('pointerup', el, c);
    el.click();
    eq(state.tensors.length, 0);
  });

  test('clicking still adds in the middle of the view', () => {
    $('#shapeLib [data-shape="circle"]').click();
    $('.neticon[data-net="mpo"]').click();
    eq(state.tensors.length, 1 + 5);
  });

  test('copy shows no message; paste goes where the pointer is', () => {
    const t = addTensor({ x: 0, y: 0 }); addOpenLeg(t.id, 'n'); select(t.id);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', metaKey: true }));
    eq(toasts.length, 0, 'no message');
    const at = canvasPoint(0.7, 0.3);
    pointer('pointermove', svgEl, at);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', metaKey: true }));
    const w = toWorld({ clientX: at[0], clientY: at[1] });
    const p = state.tensors[1];
    near(p.x, w[0], 0.01); near(p.y, w[1], 0.01);
    eq(state.legs.length, 2, 'legs come along');
    ok(sel.has(p.id) && !sel.has(t.id), 'pasted copy selected');
  });

  test('paste keeps the layout of several objects, centred on the pointer (ctrl too)', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 48 });
    select(a.id, b.id);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', ctrlKey: true }));
    const at = canvasPoint(0.4, 0.6);
    pointer('pointermove', svgEl, at);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', ctrlKey: true }));
    const [p, q] = state.tensors.slice(2);
    eq([q.x - p.x, q.y - p.y], [96, 48], 'same layout');
    const w = toWorld({ clientX: at[0], clientY: at[1] });
    near((p.x + q.x) / 2, w[0], 0.01); near((p.y + q.y) / 2, w[1], 0.01);
  });

  test('paste with the pointer off the board goes to the middle of the view', () => {
    const t = addTensor({ x: 500, y: 500 }); select(t.id);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', metaKey: true }));
    pointer('pointermove', document.body, [3, 3]);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', metaKey: true }));
    const c = viewCenterWorld();
    near(state.tensors[1].x, c[0], 0.01); near(state.tensors[1].y, c[1], 0.01);
  });

  test('Align appears only with more than one tensor selected', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 30 });
    select(a.id);
    ok(!rightTitles().includes('Align'), 'one tensor: no Align');
    select(a.id, b.id);
    ok(rightTitles().includes('Align'), 'two tensors: Align');
    ok(!/Arrange/.test($('#right').textContent), 'old Arrange row is gone');
    const l = addLink(a.id, b.id); select(l.id);
    ok(!rightTitles().includes('Align'), 'a link alone: no Align');
  });

  test('Text: two or more selected texts get the align grid, which lines them up by what they show', () => {
    const a = addText({ x: 0, y: 0, text: 'short' }), b = addText({ x: 40, y: 100, text: 'a much longer text' });
    const c = addText({ x: -30, y: 160, text: 'mid one', rot: 90 });
    commit(); refreshAll();
    const alignBtn = how => $(`#right .sec [data-action="alignText"][data-how="${how}"]`);
    select(a.id); ok(!alignBtn('left'), 'one text: nothing to line up with');
    select(a.id, b.id);
    ok(rightTitles().includes('Texts (2)'), 'its section says how many');
    ok(!rightTitles().includes('Align'), 'not the tensor Align section');
    eq(ALIGN_BUTTONS.map(([how]) => !!alignBtn(how)), ALIGN_BUTTONS.map(() => true), 'all eight buttons, under Text');
    const box = x => textWorldBox(textById(x.id));
    alignBtn('left').click();
    near(box(a).x0, box(b).x0, 0.01, 'left edges lined up');
    ok(Math.abs(textById(a.id).x - textById(b.id).x) > 10, 'by their edges, not their points');
    eq([textById(a.id).y, textById(b.id).y], [0, 100], 'not moved up or down');
    undo(); near(textById(a.id).x, 0, 1e-9, 'one undo step'); near(textById(b.id).x, 40, 1e-9);
    select(a.id, b.id); alignBtn('right').click();
    near(box(a).x1, box(b).x1, 0.01, 'right edges');
    select(a.id, b.id, c.id); alignBtn('top').click();
    near(box(a).y0, box(c).y0, 0.01, 'tops, a turned text by its turned box');
    near(box(b).y0, box(c).y0, 0.01);
    select(a.id, b.id, c.id); alignBtn('dv').click();
    eq(new Set([a, b, c].map(x => box(x).y0.toFixed(6))).size, 1, 'all at one height: nothing to spread');
    const d = addText({ x: 400, y: 0, text: 'x' }), e = addText({ x: 470, y: 50, text: 'wider one' }), f = addText({ x: 700, y: 20, text: 'yy' });
    commit(); select(d.id, e.id, f.id); alignBtn('dh').click();
    const bs = [d, e, f].map(box).sort((p, q) => p.x0 - q.x0);
    ok(bs[1].x0 - bs[0].x1 > 10, 'apart');
    near(bs[1].x0 - bs[0].x1, bs[2].x0 - bs[1].x1, 0.01, 'spread across: equal gaps');
    near(textById(d.id).x, 400, 1e-9, 'the outermost stay'); near(textById(f.id).x, 700, 1e-9);
  });

  test('every sidebar section: options on the right of their names, all starting at one left edge, inside the sidebar', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 }), l = addLink(a.id, b.id), o = addOpenLeg(a.id, 'n');
    const w = addLine({ kind: 'arrow', p0: [0, 150], p1: [96, 150], bend: 10 }), c = addLine({ kind: 'cut', p0: [200, 100], p1: [200, 200] });
    const x = addText({ x: 0, y: 250 }), y = addText({ x: 100, y: 280 });
    commit(); select(a.id, b.id); clickRight('boxFit'); const bx = state.boxes[0];
    const rightEdge = $('#right').getBoundingClientRect().right;
    for (const [what, ids] of [['tensor', [a.id]], ['link', [l.id]], ['open leg', [o.id]], ['box', [bx.id]], ['arrow', [w.id]], ['cut', [c.id]], ['texts', [x.id, y.id]], ['all', [a.id, o.id, bx.id, w.id, c.id, x.id]]]) {
      select(...ids);
      for (const sec of $$('#right .sec').filter(s => !s.classList.contains('duo') && !['Selection', 'Add a leg', 'Align'].includes(s.querySelector('h2').textContent))) {
        const name = `${what}, ${sec.querySelector('h2').textContent}`;
        ok(!sec.querySelector('.sub'), `${name}: no names above options`);
        const rows = [...sec.children].filter(e => e.tagName !== 'H2');
        ok(rows.length && rows.every(r => r.classList.contains('row')), `${name}: everything in named rows`);
        const starts = rows.map(r => r.querySelector('.lbl').nextElementSibling.getBoundingClientRect().left);
        ok(starts.every(s => Math.abs(s - starts[0]) < 0.5), `${name}: one left edge (${starts.map(r2).join(', ')})`);
        for (const el of sec.querySelectorAll('.row *')) ok(el.getBoundingClientRect().right <= rightEdge + 0.5, `${name}: inside the sidebar`);
      }
    }
  });

  test('Text section: Turn and Align on the right of their names, all lined up with the text box', () => {
    const a = addText({ x: 0, y: 0, text: 'one', rot: 0 }), b = addText({ x: 0, y: 96, text: 'two', rot: 30 });
    commit(); select(a.id, b.id);
    const sec = $$('#right .sec').find(s => s.querySelector('h2').textContent === 'Texts (2)');
    ok(sec, 'the Texts section');
    const rows = [...sec.querySelectorAll('.row')], byName = n => rows.find(r => r.querySelector('.lbl').textContent === n);
    ok(!byName('Angle'), 'no separate Angle row');
    ok(!sec.querySelector('.sub'), 'no names above the buttons');
    const left = el => el.getBoundingClientRect().left, mid = el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
    const field = left(sec.querySelector('.textfield')), turn = byName('Turn'), align = byName('Align');
    ok(turn && align, 'Turn and Align rows');
    near(left(turn.querySelector('.ibtn')), field, 0.5, 'Turn buttons start where the text box does');
    near(left(align.querySelector('.ibtn')), field, 0.5, 'and Align');
    near(left(sec.querySelector('[data-prop="xsize"]')), field, 0.5, 'and the font size');
    ok(left(turn.querySelector('.ibtn')) >= turn.querySelector('.lbl').getBoundingClientRect().right, 'on the right of the name');
    near(mid(align.querySelector('.lbl')), mid(align.querySelector('.ibtn')), 2, 'Align level with its first row');
    ok(turn.querySelector('[data-prop="xrot"]'), 'the angle in the Turn row');
    const tops = [...align.querySelectorAll('.ibtn')].map(e => Math.round(e.getBoundingClientRect().top));
    eq(new Set(tops.slice(0, 6)).size, 1, 'the six edge and centre options on one line');
    ok(tops[6] > tops[0] && tops[6] === tops[7], 'the two spreads on the next');
    near(left(align.querySelectorAll('.ibtn')[6]), field, 0.5, 'which starts at the same left edge');
    clickRight('textRotR');
    eq([textById(a.id).rot, textById(b.id).rot], [90, 120], 'each text turns right, about its own point');
    eq([textById(a.id).x, textById(a.id).y, textById(b.id).x, textById(b.id).y], [0, 0, 0, 96], 'in place');
    clickRight('textRotL'); clickRight('textRotL');
    eq([textById(a.id).rot, textById(b.id).rot], [-90, -60], 'and left');
    undo(); eq([textById(a.id).rot, textById(b.id).rot], [0, 30], 'one undo step a click');
    select(a.id);
    const one = $$('#right .sec').find(s => s.querySelector('h2').textContent === 'Text');
    ok(one.querySelector('[data-action="textRotR"]') && !one.querySelector('[data-action="alignText"]'), 'one text: Turn, no Align');
  });

  test('Align lines up tensors with texts, lines, arrows and cuts; not contract boxes', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 72 });
    const x = addText({ x: 200, y: 160, text: 'hello' }), w = addLine({ kind: 'arrow', p0: [-40, 240], p1: [60, 300] });
    const c = addLine({ kind: 'cut', p0: [300, 0], p1: [300, 96] });
    commit(); select(a.id, b.id); clickRight('boxFit'); const bx = state.boxes[0];
    const btn = how => $(`#right [data-action="align"][data-how="${how}"]`);
    const boxOf = id => {
      if (tensorById(id)) return tensorBox(tensorById(id));
      if (textById(id)) return textWorldBox(textById(id));
      const g = lineGeom(lineById(id)); return { x0: Math.min(g.p0[0], g.p1[0]), x1: Math.max(g.p0[0], g.p1[0]), y0: Math.min(g.p0[1], g.p1[1]), y1: Math.max(g.p0[1], g.p1[1]) };
    };
    select(a.id, x.id);
    ok(btn('left'), 'a tensor and a text: Align');
    const duo = $('#right .duo .duohead');
    ok(duo && [...duo.querySelectorAll('h2')].map(h => h.textContent).join() === 'Add a leg,Align', 'next to Add a leg');
    ok(!$('#right [data-action="alignText"]'), 'not a second Align under Text');
    select(x.id, w.id); ok(btn('top'), 'a text and an arrow: Align');
    eq(rightTitles()[1], 'Align', 'on its own without a tensor, at the top');
    select(bx.id, a.id); ok(!btn('top'), 'a contract box and a tensor: no Align');
    select(bx.id, x.id); ok(!btn('top'), 'nor a box and a text');
    const pts0 = JSON.stringify(bx.pts);
    select(a.id, b.id, x.id, w.id, c.id, bx.id); btn('left').click();
    const ids = [a.id, b.id, x.id, w.id, c.id];
    for (const id of ids) near(boxOf(id).x0, boxOf(a.id).x0, 0.6, `${id}: left edges lined up`);
    eq(JSON.stringify(boxById(bx.id).pts), pts0, 'the contract box stays where it is');
    undo(); near(textById(x.id).x, 200, 1e-9, 'one undo step');
    select(...ids); btn('vcenter').click();
    for (const id of ids) near((boxOf(id).y0 + boxOf(id).y1) / 2, (boxOf(a.id).y0 + boxOf(a.id).y1) / 2, 0.6, `${id}: middles on one line`);
    select(x.id, addText({ x: 0, y: 400 }).id); ok($('#right [data-action="alignText"]') && !btn('left'), 'texts on their own: still the Align row under Text');
  });

  test('Align sits to the right of Add a leg, sharing one line', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 30 }); select(a.id, b.id);
    const head = $('#right .duo .duohead');
    ok(head, 'shared header row');
    const [h1, h2] = head.querySelectorAll('h2');
    eq([h1.textContent, h2.textContent], ['Add a leg', 'Align']);
    near(h1.getBoundingClientRect().top, h2.getBoundingClientRect().top, 1, 'same row');
    ok(h2.getBoundingClientRect().left > h1.getBoundingClientRect().right, 'Align on the right');
    ok(parseFloat(css(head, 'border-bottom-width')) >= 2, 'one line under both');
    eq([css(h1, 'border-bottom-style'), css(h2, 'border-bottom-style')], ['none', 'none'], 'no separate lines');
    const pad = $('#right .duo .dirpad').getBoundingClientRect(), grid = $('#right .duo .aligngrid').getBoundingClientRect();
    ok(grid.left >= pad.right, 'buttons side by side');
    ok(grid.right <= $('#right').getBoundingClientRect().right, 'fits in the sidebar');
  });

  test('Add a leg stays put when Align appears next to it', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 30 });
    const place = () => {
      const pad = $('#right .dirpad').getBoundingClientRect(), h = $$('#right h2').find(x => x.textContent === 'Add a leg').getBoundingClientRect();
      return { left: pad.left, below: pad.top - h.top, sec: $('#right .dirpad').closest('.sec').getBoundingClientRect().left };
    };
    select(a.id);
    ok(!rightTitles().includes('Align'), 'one tensor: no Align');
    const one = place();
    near(one.left - one.sec, parseFloat(css($('#right .sec'), 'padding-left')), 0.5, 'on the left of its section');
    select(a.id, b.id);
    ok(rightTitles().includes('Align'), 'two tensors: Align');
    const two = place();
    near(two.left, one.left, 0.5, 'same place across');
    near(two.below, one.below, 0.5, 'same place under its title');
  });

  test('sidebar text is slightly bigger: 13 px, small text 12 px; the banner is unchanged', () => {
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
    eq(css($('#btnSave'), 'font-size'), '12px', 'banner buttons unchanged');
  });

  test('Align has the eight standard buttons with mediumslateblue icons', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 30 }); select(a.id, b.id);
    const bs = $$('#right .aligngrid [data-action="align"]');
    eq(bs.map(q => q.dataset.how), ['left', 'hcenter', 'right', 'top', 'vcenter', 'bottom', 'dh', 'dv']);
    for (const q of bs) {
      ok(q.title, `${q.dataset.how} has a tooltip`);
      ok(q.querySelector('svg [fill="mediumslateblue"]'), `${q.dataset.how} icon is mediumslateblue`);
    }
  });

  test('align edges and centres use the real outlines', () => {
    const mk = () => {
      reset();
      const ts = [addTensor({ x: 0, y: 0 }), addTensor({ shape: 'rect', x: 150, y: 70 }), addTensor({ shape: 'square', x: 60, y: -40 })];
      select(...ts.map(t => t.id));
      return ts;
    };
    const boxes = ts => ts.map(tensorBox);
    let ts = mk(); $('#right [data-how="left"]').click();
    const L0 = boxes(ts).map(b => b.x0); ok(L0.every(v => Math.abs(v - L0[0]) < 1e-6), 'left edges'); near(L0[0], -24, 1e-6, 'to the leftmost edge');
    ts = mk(); $('#right [data-how="right"]').click();
    const R0 = boxes(ts).map(b => b.x1); ok(R0.every(v => Math.abs(v - R0[0]) < 1e-6), 'right edges'); near(R0[0], 150 + 36, 1e-6);
    ts = mk(); $('#right [data-how="hcenter"]').click();
    ok(ts.every(t => Math.abs(t.x - ts[0].x) < 1e-6), 'centres on one vertical line');
    ts = mk(); $('#right [data-how="top"]').click();
    const T0 = boxes(ts).map(b => b.y0); ok(T0.every(v => Math.abs(v - T0[0]) < 1e-6), 'top edges'); near(T0[0], -64, 1e-6);
    ts = mk(); $('#right [data-how="bottom"]').click();
    const B0 = boxes(ts).map(b => b.y1); ok(B0.every(v => Math.abs(v - B0[0]) < 1e-6), 'bottom edges'); near(B0[0], 70 + 24, 1e-6);
    ts = mk(); $('#right [data-how="vcenter"]').click();
    ok(ts.every(t => Math.abs(t.y - ts[0].y) < 1e-6), 'centres on one horizontal line');
  });

  test('distribute gives equal gaps and keeps the outer tensors', () => {
    const ts = [addTensor({ x: 0, y: 0 }), addTensor({ shape: 'rect', x: 70, y: 0 }), addTensor({ x: 300, y: 10 })];
    select(...ts.map(t => t.id));
    $('#right [data-how="dh"]').click();
    const b = ts.map(tensorBox);
    near(b[1].x0 - b[0].x1, b[2].x0 - b[1].x1, 1e-6, 'equal horizontal gaps');
    eq([ts[0].x, ts[2].x], [0, 300], 'outer ones stay');
    const us = [addTensor({ x: 500, y: 0 }), addTensor({ x: 520, y: 30 }), addTensor({ x: 540, y: 200 })];
    select(...us.map(t => t.id));
    $('#right [data-how="dv"]').click();
    near(us[1].y - us[0].y, us[2].y - us[1].y, 1e-6, 'equal vertical gaps');
  });

  test('align moves open legs along and can be undone', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 50 });
    const l = addOpenLeg(b.id, 'n'); commit();
    select(a.id, b.id);
    const before = freeEnd(l);
    $('#right [data-how="top"]').click();
    near(freeEnd(legById(l.id))[1], before[1] - 50, 1e-6, 'leg moved with its tensor');
    undo(); eq(state.tensors[1].y, 50, 'undone');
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

  test('logo sits left of the title and is the browser tab icon', async () => {
    const logo = $('#banner img.logo');
    ok(logo, 'logo in the banner');
    eq(logo.getAttribute('src'), 'logo/circle-tensorosaurus-logo.svg', 'the SVG logo with its own white circle');
    ok(logo.compareDocumentPosition($('.brand')) & Node.DOCUMENT_POSITION_FOLLOWING, 'before the title');
    ok(logo.getBoundingClientRect().right <= $('.brand').getBoundingClientRect().left + 1, 'to the left of it');
    await logo.decode().catch(() => {});
    ok(logo.naturalWidth > 0, 'the image loads');
    const fav = $('link[rel="icon"]');
    ok(fav && fav.getAttribute('href') === 'logo/circle-tensorosaurus-logo.svg', 'favicon');
    eq(getComputedStyle(logo).backgroundColor, 'rgba(0, 0, 0, 0)', 'no white badge behind it: the SVG has one');
    eq(logo.getBoundingClientRect().width, 68, '68 px');
  });

  test('banner is taller than the original, with title and logo scaled to it', () => {
    const h = $('#banner').getBoundingClientRect().height;
    ok(h >= 80 && h <= 96, `banner ${h}px (was 52, then 104)`);
    ok(parseFloat(css($('.brand'), 'font-size')) >= 40, 'title (40 px on narrow windows, 50 px otherwise)');
    const lh = $('#banner img.logo').getBoundingClientRect().height;
    ok(lh >= 56 && lh <= h - 12, `logo ${lh}px fits with a margin`);
  });

  test('banner fits a 1280 px wide window without cutting anything off', () => {
    if (window.innerWidth < 1280) return; // only meaningful at laptop width (tests/run.sh uses 1280 × 800)
    const b = $('#banner');
    ok(b.scrollWidth <= b.clientWidth, `needs ${b.scrollWidth}px of ${b.clientWidth}px`);
    for (const id of ['#chkWhite', '#chkSelOnly', '#btnPDF']) ok($(id).getBoundingClientRect().right <= b.clientWidth, `${id} visible`);
  });

  test('older drawings get today\u2019s label sizes; newer ones are left alone', () => {
    const t = { id: 't1', x: 0, y: 0, shape: 'circle', w: 48, h: 48, rot: 0, fill: 'gold', stroke: '#222', sw: 4, label: { text: 'A', size: 13, color: null } };
    const l = { id: 'l2', a: 't1', b: null, aoA: [0, 0], aoB: [0, 0], end: [0, -48], bend: 0, color: '#222', sw: 4, dash: false, label: { text: 'i', t: 0.8, off: 10, size: 12, color: '#222' } };
    const x = { id: 'x3', x: 0, y: 80, text: 'hi', size: 14, color: '#222' };
    loadDoc({ tensors: [t], legs: [l], texts: [x], nextId: 4 });
    eq([state.tensors[0].label.size, state.legs[0].label.size, state.legs[0].label.off, state.texts[0].size], [22, 28, 24, 22]);
    eq(state.v, DOC_VERSION, 'marked as upgraded');
    loadDoc({ v: 2, tensors: [t], legs: [l], texts: [x], nextId: 4 });
    eq(state.tensors[0].label.size, 13, 'a deliberate 13 in a new drawing stays');
    ok(newState().v >= 2, 'new drawings carry the version');
  });

  /* ======================================================================
     Banner order, snap on by default, selection halo
     ====================================================================== */
  test('snap to grid is on by default', () => {
    eq(defaultSettings().snap, true);
    const backup = localStorage.getItem('tensorosaurus.settings');
    try {
      localStorage.setItem('tensorosaurus.settings', JSON.stringify({ snap: false }));
      settings.snap = true; loadSettings();
      eq(settings.snap, true, '"off" stored back when off was the default is forgotten');
      localStorage.setItem('tensorosaurus.settings', JSON.stringify({ snap: false, sv: SETTINGS_VERSION }));
      loadSettings();
      eq(settings.snap, false, 'turning it off yourself is remembered');
    } finally {
      if (backup == null) localStorage.removeItem('tensorosaurus.settings'); else localStorage.setItem('tensorosaurus.settings', backup);
    }
  });

  test('snap to grid sits below undo/redo', () => {
    const u = $('#btnUndo').getBoundingClientRect(), r = $('#btnRedo').getBoundingClientRect();
    const snap = $('#chkSnap').closest('label').getBoundingClientRect();
    ok(snap.top >= u.bottom, 'below');
    ok(snap.left < r.right && snap.right > u.left, 'under the buttons');
    eq(Math.round(u.top), Math.round(r.top), 'undo and redo side by side');
  });

  test('export comes after undo/redo and snap; name, open and save are on the right', () => {
    const r = s => $(s).getBoundingClientRect();
    const snapRight = Math.max(r('#btnRedo').right, $('#chkSnap').closest('label').getBoundingClientRect().right);
    ok(r('#btnCopy').left > snapRight, 'export after undo/redo/snap');
    ok(r('#chkWhite').left > r('#btnPDF').right && r('#chkSelOnly').left > r('#btnPDF').right, 'export options right after the export buttons');
    ok(r('#projName').left > r('#chkWhite').right, 'name after export');
    ok(r('#btnOpen').left > r('#projName').right && r('#btnSave').left > r('#btnOpen').right, 'name, Open, Save');
    if (window.innerWidth >= 1280) near(r('#btnSave').right, r('#banner').right - parseFloat(css($('#banner'), 'padding-right')), 1, 'at the right end');
  });

  test('selected tensor gets a pale mediumslateblue halo, not a dashed line', () => {
    const t = addTensor({ x: 0, y: 0 }); select(t.id);
    const halo = $('#halo');
    ok(halo.compareDocumentPosition($('#scene')) & Node.DOCUMENT_POSITION_FOLLOWING, 'drawn behind the drawing');
    const p = halo.querySelector('path');
    ok(p, 'halo shape');
    eq(css(p, 'fill'), 'rgb(123, 104, 238)', 'mediumslateblue');
    const op = parseFloat(css(halo, 'opacity'));
    ok(op > 0.15 && op < 0.6, `pale (opacity ${op})`);
    near(+p.getAttribute('stroke-width'), t.sw + 2 * HALO, 1e-6, 'reaches past the edge');
    ok(!$$('#halo *, #overlay *').some(el => css(el, 'stroke-dasharray') !== 'none'), 'no dashed lines');
    ok($$('#overlay *').every(el => el.matches('.selbox, .handle, .rotzone')), 'only the selection box is drawn on top');
    eq(css($('#overlay .selbox'), 'fill'), 'none', 'the box does not cover the tensor');
  });

  test('selected legs, labels, texts and anchors get the halo too', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 });
    const l = addLink(a.id, b.id, { label: { text: 'χ' } }), o = addOpenLeg(a.id, 'n');
    select(l.id, o.id);
    const lh = $$('#halo path.leghalo');
    eq(lh.length, 2, 'both legs');
    eq(css(lh[0], 'fill'), 'none', 'a band along the leg');
    near(+lh[0].getAttribute('stroke-width'), l.sw + 2 * HALO, 1e-6);
    ok($('#halo circle'), 'label halo');
    eq($$('#overlay .endhandle').length, 1, 'open leg end still has its handle');
    eq(css($('#overlay .endhandle'), 'stroke'), 'rgb(123, 104, 238)', 'handle in mediumslateblue');
    const x = addText({ x: 0, y: 100 }); select(x.id);
    ok($('#halo rect'), 'text halo');
    const p = addTensor({ shape: 'point', x: 50, y: 50 }); select(p.id);
    ok($('#halo circle'), 'anchor halo');
    select();
    eq($('#halo').innerHTML, '', 'cleared when nothing is selected');
  });

  test('halo is not part of exports', () => {
    const t = addTensor({ x: 0, y: 0 }); select(t.id);
    ok(!/opacity|halo/.test(prepareExport().body), 'export body has no halo');
  });

  /* ======================================================================
     Connecting, contracting, editing, export
     ====================================================================== */
  test('leg pad adds open legs in each direction, outside the tensor', () => {
    const t = addTensor({ x: 0, y: 0 }); select(t.id);
    const want = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0], ne: [1, -1], se: [1, 1], sw: [-1, 1], nw: [-1, -1] };
    for (const [d, v] of Object.entries(want)) {
      $(`#right .dirbtn[data-dir="${d}"]`).click();
      const l = state.legs[state.legs.length - 1];
      ok(Math.sign(Math.round(l.end[0])) === v[0] && Math.sign(Math.round(l.end[1])) === v[1], `${d} direction`);
      ok(Math.hypot(...l.end) > 24 + 10, `${d} leg sticks out`);
    }
    eq(openLegs().length, 8);
  });

  test('a leg added beside others goes into a free lane; the legs already there stay put', () => {
    const t = addTensor({ x: 0, y: 0 }); select(t.id);
    $('#right .dirbtn[data-dir="n"]').click(); const a0 = JSON.stringify(openLegs()[0]); $('#right .dirbtn[data-dir="n"]').click();
    const [a, b] = openLegs();
    ok(Math.abs(a.aoA[0] - b.aoA[0]) > 5, 'different attachment points'); eq(JSON.stringify(a), a0, 'the first one stays');
    // a tall rectangle with a link in the middle of its left side and an open leg lower down: a new left leg goes
    // beside the link, and the open leg stays where it was
    const r = addTensor({ shape: 'rect', x: 300, y: 0 }); r.h = 240; addLink(addTensor({ x: 156, y: 0 }).id, r.id);
    const o = addOpenLeg(r.id, 'w'); o.aoA = [0, 96]; const p0 = legGeom(o).p0; select(r.id);
    $('#right .dirbtn[data-dir="w"]').click();
    const n = state.legs[state.legs.length - 1], q = legGeom(n).p0;
    eq(legGeom(o).p0, p0, 'the lower leg stays');
    near(q[0], 300 - r.w / 2, 1e-6, 'the new one leaves the left side');
    ok(Math.abs(q[1]) >= LANE_GAP - 1e-6 && Math.abs(q[1] - 96) >= LANE_GAP - 1e-6, 'clear of the link and the other leg (' + q[1] + ')');
  });

  test('contraction leg between two tensors', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 0 }); select(a.id, b.id);
    clickRight('connect');
    eq(links().length, 1);
  });

  test('Connect (2+ tensors) connects the tensors in the order they were selected', () => {
    const ts = [0, 1, 2].map(i => addTensor({ x: i * 100, y: 0 }));
    select(ts[2].id, ts[0].id, ts[1].id);
    const b = $('#right .actgroup[data-group="leg"] [data-action="connect"]');
    ok(b, 'a leg option'); eq(b.textContent, 'Connect', 'called Connect (was Contract via leg)');
    ok(!$('#right [data-action="hub"]'), 'no shared contraction leg any more');
    clickRight('connect');
    eq(links().map(l => [l.a, l.b]), [[ts[2].id, ts[0].id], [ts[0].id, ts[1].id]], 'from tensor to tensor, in picking order');
  });

  // a link is clear when it keeps CLASH_GAP from every other tensor and never runs along another leg
  const clearOf = (l, msg) => {
    const pts = legPoly(l, 64), A = tensorById(l.a), B = tensorById(l.b);
    for (const t of state.tensors) if (t !== A && t !== B) ok(pts.every(p => outlineDepth(t, p) <= -CLASH_GAP + 1e-6), `${msg}: not through ${t.id}`);
    const mid = pts.filter(p => outlineDepth(A, p) < -LANE_GAP && outlineDepth(B, p) < -LANE_GAP);
    for (const o of links()) if (o !== l) ok(mid.filter((p, i) => runsAlong(p, mid[Math.min(i + 1, mid.length - 1)], mid[Math.max(i - 1, 0)], legPoly(o))).length < 3, `${msg}: not along ${o.id}`);
  };
  test('Connect: a link that would run through other tensors and along their links bends round them', () => {
    const ts = addPreset({ type: 'mpo', n: 5, fill: TOMATO, at: [0, 0] }).map(tensorById);
    const c = addTensor({ x: ts[2].x, y: 192 }); connectChain([c.id, ts[2].id]); // something below the middle
    eq(links().pop().bend, 0, 'straight down, though it lies on the open leg there');
    const before = links().length;
    select(ts[1].id, ts[3].id); clickRight('connect'); // chain-select 2 and 4
    eq(links().length, before + 1);
    const l = links().pop();
    ok(l.bend, 'bent'); clearOf(l, '2 → 4');
    ok(geomAt(legGeom(l), 0.5).p[1] < ts[2].y, 'over the top, away from the link going down');
    ok(Math.abs(l.bend) <= 4 * LANE_GAP, 'no more bend than it needs');
    select(ts[0].id, ts[2].id, ts[4].id); clickRight('connect'); // 1 → 3 → 5, both over a tensor
    links().slice(-2).forEach((m, i) => { ok(m.bend, `link ${i + 1} bent`); clearOf(m, `link ${i + 1}`); });
    select(ts[0].id, ts[1].id); clickRight('connect'); // next to each other: straight, beside the bond already there
    const n = links().pop(); eq(n.bend, 0, 'nothing in the way: straight'); clearOf(n, '1 → 2');
  });
  test('Contract: a moved link that would run through a tensor and along its links bends round it', () => {
    const a = addTensor({ x: 0, y: 0 }), z = addTensor({ x: 100, y: 0 }), k = addTensor({ x: 200, y: 0 });
    addLink(a.id, z.id); addLink(z.id, k.id);
    const x = addTensor({ x: 200, y: 100 }), lx = addLink(x.id, a.id), lk = addLink(x.id, k.id);
    select(x.id, k.id); clickRight('merge');
    eq(legById(lk.id), undefined, 'the link between them is gone');
    const l = legById(lx.id); eq([l.a, l.b].sort(), [a.id, k.id].sort(), 'moved over to the kept tensor');
    ok(l.bend, 'bent'); clearOf(l, 'a → k');
    const m = addTensor({ x: 300, y: 100 }), lm = addLink(m.id, z.id); addLink(m.id, k.id);
    select(m.id, k.id); clickRight('merge'); // z – k: a second link, beside the first
    eq(linksBetween(z.id, k.id).length, 2); clearOf(legById(lm.id), 'z → k');
  });

  test('Contract moves the open legs onto the kept tensor', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 0 });
    addLink(a.id, b.id);
    const la = addOpenLeg(a.id, 'n'), lb = addOpenLeg(b.id, 's'), lb2 = addOpenLeg(b.id, 'n');
    const keep = JSON.stringify([lb, lb2]);
    select(a.id, b.id); clickRight('merge');
    eq(state.tensors.map(t => t.id), [b.id]);
    eq(links().length, 0, 'inner link removed');
    eq(legById(la.id).a, b.id, 'leg moved over');
    eq(JSON.stringify([legById(lb.id), legById(lb2.id)]), keep, 'the kept tensor’s own legs stay');
    const g = legGeom(legById(la.id)), g2 = legGeom(legById(lb2.id));
    near(g.p0[0], g.p1[0], 1e-6, 'still points straight up');
    near(outlineDepth(b, g.p0), 0, 0.3, 'starts on the new tensor’s edge');
    near(Math.abs(g.p0[0] - g2.p0[0]), LANE_GAP, 1e-6, 'beside the leg already going up, not on top of it');
    near(g.p0[1] - g.p1[1], LEG_OUT, 0.3, 'usual length');
  });

  /* ---------- loops: a link from a tensor back to itself ---------- */
  // a loop leaves from its two ends and stays clear of its tensor in between
  const loopClear = (l, msg) => {
    const A = tensorById(l.a), pts = legPoly(l, 64).slice(4, -4);
    ok(pts.every(p => outlineDepth(A, p) < -1), `${msg}: clear of the tensor`);
  };
  const tipPast = l => { const A = tensorById(l.a), p = geomAt(legGeom(l), 0.5).p, d = norm([p[0] - A.x, p[1] - A.y]); return Math.hypot(p[0] - A.x, p[1] - A.y) - outlineExit(A, [A.x, A.y], d); };
  test('Connect joins two open legs of one tensor into a loop', () => {
    const a = addTensor({ x: 0, y: 0 }), ln = addOpenLeg(a.id, 'n'), le = addOpenLeg(a.id, 'e');
    const pN = legGeom(ln).p0, pe = legGeom(le).p0;
    select(ln.id, le.id);
    const b = $('#right [data-action="contractTogether"]');
    ok(b, 'Connect is offered for two legs on one tensor'); eq(b.textContent, 'Connect');
    clickRight('contractTogether');
    eq(openLegs().length, 0); eq(links().length, 1);
    const l = links()[0], g = legGeom(l);
    ok(isLoop(l), 'a loop: from the tensor to itself'); eq([...sel], [l.id], 'selected');
    near(g.p0[0], pN[0], 1e-6); near(g.p0[1], pN[1], 1e-6, 'starts where the first leg left');
    near(g.p1[0], pe[0], 1e-6); near(g.p1[1], pe[1], 1e-6, 'ends where the second one did');
    near(geomAt(g, 0).d[1], -1, 1e-6, 'leaves upwards'); near(geomAt(g, 1).d[0], -1, 1e-6, 'comes back in from the right');
    loopClear(l, 'top and right');
    near(tipPast(l), LEG_OUT, 2, 'reaches as far past the edge as an open leg');
    ok(buildScene(null, true).some(it => it.id === l.id && it.cmds.some(c => c[0] === 'C')), 'drawn as a curve');
    // Space does it too
    const c = addTensor({ x: 300, y: 0 }), o1 = addOpenLeg(c.id, 'w'), o2 = addOpenLeg(c.id, 'sw');
    select(o1.id, o2.id); window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    ok(isLoop(links().pop()), 'Space makes a loop'); spaceDown = false;
  });

  test('a loop between legs pointing apart goes round the freer side', () => {
    const a = addTensor({ x: 0, y: 0, shape: 'square' }), r = addTensor({ x: 144, y: 0 });
    addLink(a.id, r.id); // something on the right
    const ln = addOpenLeg(a.id, 'n'), ls = addOpenLeg(a.id, 's');
    select(ln.id, ls.id); clickRight('contractTogether');
    const l = links().find(isLoop);
    loopClear(l, 'top and bottom');
    ok(geomAt(legGeom(l), 0.5).p[0] < -a.w / 2 - 12, 'round the left, away from the link');
    const b = addTensor({ x: 0, y: 300, shape: 'square' }), lft = addTensor({ x: -144, y: 300 });
    addLink(lft.id, b.id);
    const ln2 = addOpenLeg(b.id, 'n'), ls2 = addOpenLeg(b.id, 's');
    select(ln2.id, ls2.id); clickRight('contractTogether');
    ok(geomAt(legGeom(links().find(m => isLoop(m) && m.a === b.id)), 0.5).p[0] > b.w / 2 + 12, 'link on the left: round the right');
  });

  test('a loop between two legs side by side is a round ear, not a thin hairpin', () => {
    const a = addTensor({ x: 0, y: 0 }), nn = addLegsDir([a.id], 'n').concat(addLegsDir([a.id], 'n'));
    select(nn[0].id, nn[1].id); clickRight('contractTogether');
    const l = links()[0], pts = legPoly(l, 64), xs = pts.map(p => p[0]);
    loopClear(l, 'two legs up');
    ok(Math.max(...xs) - Math.min(...xs) > 2 * LANE_GAP, 'wider than the lane gap: ' + (Math.max(...xs) - Math.min(...xs)).toFixed(1));
    ok(tipPast(l) > LEG_OUT / 2, 'and it sticks out');
  });

  test('loops turn with their tensor, resize from their middle, keep their shape and cut into two legs', () => {
    const a = addTensor({ x: 0, y: 0 }), ln = addOpenLeg(a.id, 'n'), le = addOpenLeg(a.id, 'e');
    select(ln.id, le.id); clickRight('contractTogether');
    const l = links()[0], tip0 = geomAt(legGeom(l), 0.5).p;
    rotateTensors([a.id], 90);
    const tip1 = geomAt(legGeom(l), 0.5).p;
    near(tip1[0], -tip0[1], 0.5); near(tip1[1], tip0[0], 0.5, 'turned with the tensor');
    rotateTensors([a.id], -90);
    // dragging the middle handle out makes it bigger, and it stays a loop
    const far = [tip0[0] * 2, tip0[1] * 2];
    settings.snap = false; select(l.id); dragLegHandle(l, 'mid', far);
    const tip2 = geomAt(legGeom(l), 0.5).p;
    near(tip2[0], far[0], 1); near(tip2[1], far[1], 1, 'the tip follows the handle');
    ok(isLoop(l) && l.tan, 'still a loop');
    const keep = JSON.stringify(l);
    select(l.id);
    ok(!$('#right [data-action="straighten"]'), 'no Straighten for a loop');
    clickRight('level');
    eq(JSON.stringify(legById(l.id)), keep, 'Level leaves it as it is');
    clickRight('cut');
    eq(links().length, 0); eq(openLegs().length, 2, 'cut: two open legs');
    ok(openLegs().every(o => o.a === a.id), 'both on the tensor');
  });

  test('Contract keeps loops: they move over to the kept tensor', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
    addLink(a.id, b.id);
    const mk = (t, d1, d2) => { const o1 = addOpenLeg(t.id, d1), o2 = addOpenLeg(t.id, d2); return contractTogether(o1.id, o2.id); };
    const la = mk(a, 'n', 'w'), lb = mk(b, 'n', 'e');
    select(a.id, b.id); clickRight('merge');
    eq(state.tensors.map(t => t.id), [b.id]);
    eq(links().map(l => l.id).sort(), [la.id, lb.id].sort(), 'the link between them goes, both loops stay');
    ok(links().every(l => l.a === b.id && l.b === b.id), 'on the kept tensor');
    links().forEach((l, i) => loopClear(l, 'loop ' + (i + 1)));
  });

  test('a contract box leaves loops out unless they are selected too', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
    addLink(a.id, b.id);
    const o1 = addOpenLeg(a.id, 'n'), o2 = addOpenLeg(a.id, 'w'), loop = contractTogether(o1.id, o2.id);
    const tip = () => geomAt(legGeom(loop), 0.5).p;
    select(a.id, b.id); clickRight('boxFit');
    let box = state.boxes[0];
    ok(!pointInPoly(tip(), box.pts), 'tensors only: the loop is left out');
    select(box.id); clickRight('boxRefit');
    ok(!pointInPoly(tip(), box.pts), 'and stays out on Refit');
    deleteIds([box.id]);
    select(a.id, b.id, loop.id); clickRight('boxFit');
    box = state.boxes[0];
    ok(legPoly(loop).every(p => pointInPoly(p, box.pts)), 'loop selected too: all of it in the box');
    select(box.id); clickRight('boxRefit');
    ok(pointInPoly(tip(), box.pts), 'and still in after Refit');
  });

  test('two open legs with one tensor selected: no Connect (it would join the legs, Space would not)', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
    for (const legs of [[addOpenLeg(a.id, 'n'), addOpenLeg(a.id, 's')], [addOpenLeg(a.id, 'e'), addOpenLeg(b.id, 'w')]]) {
      select(a.id, legs[0].id, legs[1].id);
      ok(!$('#right [data-action="contractTogether"]') && !$('#right [data-action="connect"]'), 'no Connect');
      select(legs[0].id, legs[1].id);
      ok($('#right [data-action="contractTogether"]'), 'the legs alone: Connect');
      select(a.id, b.id, legs[0].id, legs[1].id);
      ok($('#right [data-action="contractTogether"]') && $('#right [data-action="connect"]'), 'two tensors and the legs: Connect and Connect legs');
    }
  });

  test('contract two open legs together', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 0 });
    const la = addOpenLeg(a.id, 'e'), lb = addOpenLeg(b.id, 'w');
    la.aoA = [0, 8]; // a lane below the middle
    const pa = legGeom(la).p0, pb = legGeom(lb).p0;
    select(la.id, lb.id);
    eq($('#right [data-action="contractTogether"]').textContent, 'Connect', 'called Connect');
    clickRight('contractTogether');
    eq(openLegs().length, 0); eq(links().length, 1);
    const g = legGeom(links()[0]);
    near(g.p0[0], pa[0], 1e-6); near(g.p0[1], pa[1], 1e-6, 'starts where the first leg left its tensor');
    near(g.p1[0], pb[0], 1e-6); near(g.p1[1], pb[1], 1e-6, 'ends where the second one did');
    a.x = -20; b.x = 120;
    near(legGeom(links()[0]).p0[1], pa[1], 1e-6, 'and stays there when tensors move');
    eq(links()[0].tan, null, 'legs pointing at each other: a straight link');
  });

  test('Connect keeps the directions of the two legs: the link leaves each tensor the way its leg did', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 240, y: 0 });
    const la = addOpenLeg(a.id, 'n'), lb = addOpenLeg(b.id, 'n');
    const pa = legGeom(la).p0, pb = legGeom(lb).p0;
    select(la.id, lb.id); clickRight('contractTogether');
    const l = links()[0];
    near(l.tan[0][1], -1, 1e-9); near(l.tan[1][1], -1, 1e-9, 'both directions kept (up)');
    let g = legGeom(l);
    near(g.p0[0], pa[0], 1e-6); near(g.p0[1], pa[1], 1e-6, 'from where the first leg left');
    near(g.p1[0], pb[0], 1e-6); near(g.p1[1], pb[1], 1e-6, 'to where the second one did');
    near(geomAt(g, 0).d[0], 0, 1e-9); near(geomAt(g, 0).d[1], -1, 1e-9, 'leaves A upwards');
    near(geomAt(g, 1).d[1], 1, 1e-9, 'comes down into B');
    ok(geomAt(g, 0.5).p[1] < -60, 'an arch above the tensors');
    const cmds = legCmds(g);
    eq(cmds.map(c => c[0]).join(''), 'MC', 'drawn as one cubic (SVG and PDF)');
    ok($(`#scene path[data-id="${l.id}"]`).getAttribute('d').includes('C'), 'in the scene too');
    // the directions turn and mirror with their tensor
    rotateTensors([a.id], 90);
    near(l.tan[0][0], 1, 1e-9, 'turned with A');
    flipTensors([b.id], 'v');
    near(l.tan[1][1], 1, 1e-9, 'mirrored with B');
    flipTensors([b.id], 'v'); rotateTensors([a.id], -90);
    // cutting the link gives back legs pointing up
    const [oa, ob] = cutLinks([l.id]);
    ok(geomAt(legGeom(oa), 0).d[1] < -0.9 && geomAt(legGeom(ob), 0).d[1] < -0.9, 'cut: two legs pointing up again');
    // an L: right from A, down from C above B
    reset();
    const c = addTensor({ x: 0, y: 0 }), d = addTensor({ x: 240, y: -240 });
    const lc = addOpenLeg(c.id, 'e'), ld = addOpenLeg(d.id, 's');
    const n = contractTogether(lc.id, ld.id);
    g = legGeom(n);
    near(geomAt(g, 0).d[0], 1, 1e-9, 'L: leaves C to the right');
    near(geomAt(g, 1).d[1], -1, 1e-9, 'L: comes up into D');
    // Straighten turns it into a straight link; dragging the middle handle into an ordinary bent one
    select(n.id); refreshAll();
    ok($('#right [data-action="straighten"]'), 'Straighten offered for a curved link');
    clickRight('straighten');
    eq(n.tan, null, 'straightened');
  });

  test('older drawings get tan: null on their legs', () => {
    loadDoc({ v: 5, tensors: [{ id: 't1', x: 0, y: 0, shape: 'circle', w: 48, h: 48, rot: 0, fill: 'white', stroke: 'black', sw: 4, label: { text: '', size: 22, color: 'black' } }],
      legs: [{ id: 'l2', a: 't1', b: null, aoA: [0, 0], aoB: [0, 0], end: [0, -60], bend: 0, color: 'black', sw: 4, dash: false, label: { text: '', t: 0.7, off: 24, size: 28, color: 'black' } }],
      texts: [], nextId: 3 });
    eq(state.legs[0].tan, null);
    eq(state.v, DOC_VERSION);
  });

  test('Connect joins a selected open leg to a selected tensor', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 0 });
    const la = addOpenLeg(a.id, 'e');
    select(la.id, b.id); clickRight('contractVia');
    eq(openLegs().length, 0); eq(links().length, 1);
    eq([links()[0].a, links()[0].b], [a.id, b.id]);
  });

  test('add tensor / anchor on a link, and straighten', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 200, y: 0 });
    const l = addLink(a.id, b.id, { label: { text: 'χ', t: 0.5 } });
    select(l.id); clickRight('splitTensor');
    eq(state.tensors.length, 3); eq(links().length, 2);
    ok(links().every(x => !x.label.text), 'a tensor on a link: no labels on the two new links');
    reset();
    const c = addTensor({ x: 0, y: 0 }), d = addTensor({ x: 200, y: 0 });
    const m = addLink(c.id, d.id, { bend: 30 });
    select(m.id); clickRight('splitAnchor');
    ok(state.tensors.some(isAnchor), 'anchor added');
    const e = addTensor({ x: 0, y: 200 }), f = addTensor({ x: 200, y: 200 });
    const lab = addLink(e.id, f.id, { label: { text: 'χ', t: 0.75 } });
    select(lab.id); clickRight('splitAnchor');
    eq(links().filter(x => x.label.text === 'χ').map(x => x.a === e.id ? 'first' : 'second'), ['second'],
      'an anchor point only bends the link: the label stays, on the half it was on');
    const n = addLink(c.id, d.id, { bend: 30 }); select(n.id); clickRight('straighten');
    eq(legById(n.id).bend, 0);
  });

  test('Put tensor on link: tensors lying on selected legs go on them where they are (links, open legs, any number); else 1 tensor + 1 link: to its middle', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 192, y: 0 }), c = addTensor({ x: 96, y: 144 });
    const l = addLink(a.id, b.id, { label: { text: 'χ', t: 0.25 }, color: TOMATO, sw: 6 });
    const o = addOpenLeg(c.id, 'n');
    commit();
    select(c.id, l.id);
    const btnEl = $('#right [data-action="putOnLink"]');
    ok(btnEl, 'offered'); eq(btnEl.textContent, 'Put tensor on link');
    eq(btnEl.closest('.actgroup').dataset.group, 'leg', 'in the leg group');
    clickRight('putOnLink');
    eq([tensorById(c.id).x, tensorById(c.id).y], [96, 0], 'moved to the middle of the link');
    ok(!legById(l.id), 'old link gone');
    const ls = links();
    eq(ls.length, 2);
    const ac = ls.find(x => x.a === a.id && x.b === c.id), cb = ls.find(x => x.a === c.id && x.b === b.id);
    ok(ac && cb, 'a → c → b');
    eq([ac.color, ac.sw, cb.color, cb.sw], [TOMATO, 6, TOMATO, 6], 'style kept');
    ok(!ac.label.text && !cb.label.text, 'the two new links have no label');
    ok(legById(o.id), 'its own open leg stays');
    eq([...sel], [c.id], 'the tensor is selected');
    undo();
    eq([tensorById(c.id).x, tensorById(c.id).y], [96, 144], 'undo puts it back'); ok(legById(l.id), 'and the link');
    select(a.id, l.id);
    ok(!$('#right [data-action="putOnLink"]'), 'not for a tensor at one end of the link');
    select(c.id, b.id, l.id);
    ok(!$('#right [data-action="putOnLink"]'), 'not with two tensors');
    select(c.id, o.id);
    ok(!$('#right [data-action="putOnLink"]'), 'not for its own open leg');
    ok(!$('#right [data-action="putOnLink"]', select(b.id, o.id)), 'nor an open leg it does not lie on');
    // lying on an open leg (off its middle): on it where it is; the leg's path stays exactly
    settings.snap = false;
    const p = addTensor({ x: 0, y: 400 }), lo = addOpenLeg(p.id, 's', { len: 200 }), r = addTensor({ shape: 'rect', x: 20, y: 510 });
    lo.label.text = 'i'; commit();
    const g0 = legGeom(lo), steps = undoHistory.past.length;
    select(r.id, lo.id);
    eq($('#right [data-action="putOnLink"]').textContent, 'Put tensor on link', 'offered for a tensor lying on an open leg');
    clickRight('putOnLink');
    eq([r.x, r.y], [20, 510], 'the tensor stays where it is');
    ok(!legById(lo.id), 'the leg is cut');
    const pr = state.legs.find(x => x.a === p.id && x.b === r.id), ro = state.legs.find(x => x.a === r.id && !x.b);
    ok(pr && ro, 'a link to it, and an open leg on from it');
    const gp = legGeom(pr), go = legGeom(ro);
    near(gp.p0[0], g0.p0[0], 0.01); near(gp.p0[1], g0.p0[1], 0.01, 'the link leaves its tensor where the leg did');
    near(gp.p1[0], 0, 0.01); near(gp.p1[1], 510 - r.h / 2, 0.3, 'and meets the tensor where the leg went in (its top edge)');
    near(go.p0[0], 0, 0.01); near(go.p0[1], 510 + r.h / 2, 0.3, 'the open leg leaves where the leg came out');
    near(go.p1[0], g0.p1[0], 0.01); near(go.p1[1], g0.p1[1], 0.01, 'and ends where the leg did');
    eq([pr.label.text, ro.label.text], ['', 'i'], 'the open leg keeps the label, the new link has none');
    eq([...sel], [r.id], 'the tensor selected'); eq(undoHistory.past.length, steps + 1, 'one undo step');
    // two tensors on one link: a chain, in place
    const u = addTensor({ x: 0, y: 700 }), v = addTensor({ x: 400, y: 700 }), lk = addLink(u.id, v.id);
    const s1 = addTensor({ x: 130, y: 700 }), s2 = addTensor({ x: 270, y: 706 });
    commit(); select(s1.id, s2.id, lk.id);
    eq($('#right [data-action="putOnLink"]').textContent, 'Put tensors on links', 'several: plural');
    clickRight('putOnLink');
    const chain = [[u, s1], [s1, s2], [s2, v]].map(([a1, b1]) => state.legs.find(x => (x.a === a1.id && x.b === b1.id) || (x.a === b1.id && x.b === a1.id)));
    ok(chain.every(Boolean) && state.legs.filter(x => [u.id, v.id, s1.id, s2.id].includes(x.a)).length === 3, 'u → s1 → s2 → v');
    eq([s1.x, s1.y, s2.x, s2.y], [130, 700, 270, 706], 'neither moved');
    for (const x of chain) { const gx = legGeom(x); near(gx.p0[1], 700, 0.01); near(gx.p1[1], 700, 0.01, 'all on the old line'); }
    // a curved link: the pieces follow its curve
    const c1 = addTensor({ x: 0, y: 1000 }), c2 = addTensor({ x: 300, y: 1000 }), cv = addLink(c1.id, c2.id, { tan: [norm([1, -1]), norm([-1, -1])] });
    const gc = legGeom(cv), on = geomAt(gc, 0.5).p, mid = addTensor({ x: on[0], y: on[1], w: 30, h: 30 });
    const old = [...Array(201).keys()].map(i => geomAt(gc, i / 200).p), off = q => Math.min(...old.slice(1).map((o2, i) => segDist(q, old[i], o2)));
    commit(); select(mid.id, cv.id); clickRight('putOnLink');
    const pieces = state.legs.filter(x => x.a === mid.id || x.b === mid.id);
    eq(pieces.length, 2, 'two pieces');
    for (const x of pieces) for (const s of [0.25, 0.5, 0.75]) ok(off(geomAt(legGeom(x), s).p) < 0.5, `on the old curve (${r2(off(geomAt(legGeom(x), s).p))})`);
  });

  test('labels: Connect (two legs), Contract and a tensor on a link drop them; Cut puts the label on both legs', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 192, y: 0 });
    const oa = addOpenLeg(a.id, 'e'), ob = addOpenLeg(b.id, 'w');
    oa.label.text = 'i'; ob.label.text = 'j'; commit();
    select(oa.id, ob.id); clickRight('contractTogether');
    eq(links().length, 1); eq(links()[0].label.text, '', 'Connect two labelled legs: no label');
    reset();
    const c = addTensor({ x: 0, y: 0, label: { text: 'A' } }), d = addTensor({ x: 144, y: 0, label: { text: 'B' } });
    addLink(c.id, d.id); commit();
    select(c.id, d.id); clickRight('merge');
    eq(state.tensors.length, 1); eq(state.tensors[0].label.text, '', 'Contract: the tensor has no text');
    reset();
    const e = addTensor({ x: 0, y: 0 }), f = addTensor({ x: 192, y: 0 }), g = addTensor({ x: 96, y: 144 });
    const l = addLink(e.id, f.id, { label: { text: '\\chi' } }); commit();
    select(l.id); clickRight('splitTensor');
    ok(links().every(x => !x.label.text), 'Add tensor on link: no labels');
    const l2 = links()[0]; l2.label.text = 'k'; commit();
    select(g.id, l2.id); clickRight('putOnLink');
    ok(links().every(x => !x.label.text), 'Put tensor on link: no labels');
    reset();
    const h = addTensor({ x: 0, y: 0 }), k = addTensor({ x: 192, y: 0 });
    const m = addLink(h.id, k.id, { label: { text: '\\chi', t: 0.8 } }); commit();
    select(m.id); clickRight('cut');
    eq(openLegs().map(o => o.label.text), ['\\chi', '\\chi'], 'Cut: the same label on both open legs');
  });

  test('rotate and flip move open legs with the tensor', () => {
    const t = addTensor({ x: 0, y: 0 });
    const l = addOpenLeg(t.id, 'e');
    select(t.id); clickRight('rotR');
    eq(t.rot, 90);
    ok(l.end[1] > 0 && Math.abs(l.end[0]) < 1e-6, 'east leg now points south');
    clickRight('flipV');
    ok(l.end[1] < 0, 'flipped up');
    clickRight('flipH'); clickRight('rotL');
  });

  test('align on a line', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 40 });
    select(a.id, b.id);
    $('#right [data-action="align"][data-how="vcenter"]').click();
    eq(a.y, b.y);
  });

  test('duplicate copies tensors with their legs; delete removes the tensor’s open legs and loops, links to others stay', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 0 });
    const ab = addLink(a.id, b.id, { color: TOMATO }); addOpenLeg(a.id, 'n');
    select(a.id, b.id); clickRight('duplicate');
    eq(state.tensors.length, 4); eq(state.legs.length, 4);
    const g = legGeom(ab), edge = g.p0.slice();
    select(a.id); clickRight('delete');
    eq(state.tensors.length, 3);
    eq(state.legs.length, 3, 'only a’s open leg is gone');
    const o = legById(ab.id);
    ok(o && o.a === b.id && !o.b, 'the link to b stays, as an open leg of b');
    const g2 = legGeom(o);
    near(g2.p1[0], edge[0], 1e-6); near(g2.p1[1], edge[1], 1e-6, 'ending where it met a');
    eq(o.color, TOMATO, 'same style');
    undo(); ok(legById(ab.id).b, 'undo: the link is back');
  });

  test('delete: loops and open legs go with their tensor; links between deleted tensors, and selected links, go too', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), c = addTensor({ x: 192, y: 0 }), d = addTensor({ x: 0, y: 144 });
    const ab = addLink(a.id, b.id), bc = addLink(b.id, c.id), ad = addLink(a.id, d.id);
    const o = addOpenLeg(b.id, 'n'), u = addOpenLeg(b.id, 's'), w = addOpenLeg(b.id, 'e');
    const loop = contractTogether(u.id, w.id);
    ok(isLoop(loop), 'a loop on b');
    // b and the link a–d go; a, c, d stay
    deleteIds([b.id, ad.id]);
    ok(!legById(o.id) && !legById(loop.id), 'b’s open leg and loop are gone');
    ok(!legById(ad.id), 'a selected link goes');
    eq([legById(ab.id).a, legById(ab.id).b], [a.id, null], 'a keeps its leg');
    eq([legById(bc.id).a, legById(bc.id).b], [c.id, null], 'and so does c');
    // both ends deleted: the link goes
    const e = addTensor({ x: 0, y: 300 }), f = addTensor({ x: 96, y: 300 }), ef = addLink(e.id, f.id);
    deleteIds([e.id, f.id]);
    ok(!legById(ef.id), 'a link between two deleted tensors goes');
    // with the keyboard too
    select(c.id); key('Backspace');
    ok(!tensorById(c.id) && !legById(bc.id), 'c and its (now open) leg go');
  });

  test('copy and paste with the keyboard; with only legs, ⌘C / ⌘V (Copy / Paste style) give legs another leg\'s look, curve and ends', () => {
    const cmdKey = k => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, metaKey: true }));
    const t = addTensor({ x: 0, y: 0 }); addOpenLeg(t.id, 'n'); select(t.id);
    cmdKey('c'); cmdKey('v');
    eq(state.tensors.length, 2); eq(state.legs.length, 2);
    // the leg to copy: pinned off the centre line on a circle and on a square's side, curved by hand, restyled
    const pair = (x, y, opts = {}) => [addTensor({ x, y }), addTensor({ shape: 'square', x: x + 192, y, ...opts })];
    const [a, b] = pair(0, 1000), s = addLink(a.id, b.id);
    const pin = edgePoint(a, [Math.cos(-Math.PI / 6), Math.sin(-Math.PI / 6)]); s.aoA = [pin[0] - a.x, pin[1] - a.y]; s.aoB = [-24, -8]; // as dragging puts them
    setLegHandle(s, 'a', [60, 940]); setLegHandle(s, 'b', [122, 1040]);
    Object.assign(s, { color: TOMATO, sw: 6, dash: true }); Object.assign(s.label, { text: 'i', size: 20, color: OLIVE, italic: false, font: 'sans', t: 0.3, off: -30 });
    const pts = l => { const g = legGeom(l); return [0, 0.25, 0.5, 0.75, 1].map(u => geomAt(g, u).p); };
    const same = (P, Q, d, msg) => P.forEach((p, i) => { near(p[0], Q[i][0] + d[0], 0.01, msg); near(p[1], Q[i][1] + d[1], 0.01, msg); });
    const P0 = pts(s);
    applyLegStyle(s, legStyle(s)); same(pts(s), P0, [0, 0], 'pasted onto itself: nothing changes');
    // the buttons: Copy style with only legs selected, Paste style once something is copied
    const btn = act => $(`#right [data-action="${act}"]`);
    select(a.id, s.id); ok(!btn('copyLegStyle'), 'no Copy style with a tensor selected');
    select(s.id); ok(btn('copyLegStyle') && !btn('pasteLegStyle'), 'Copy style, nothing to paste yet');
    eq(btn('copyLegStyle').dataset.key, MOD_KEY + 'C', 'its shortcut shown');
    cmdKey('c');
    ok(legStyleClip && toasts.includes('Leg style copied') && btn('pasteLegStyle'), '⌘C copies the style: Paste style shows');
    eq(btn('pasteLegStyle').dataset.key, MOD_KEY + 'V', 'its shortcut shown');
    // the same pair elsewhere: drawn the same; a link running the other way round: matched end to end
    const [c, d] = pair(0, 1300), t1 = addLink(c.id, d.id), [e, f] = pair(0, 1600), t2 = addLink(f.id, e.id);
    commit(); select(t1.id, t2.id); cmdKey('v');
    eq(toasts.pop(), 'Leg style pasted onto 2 legs');
    same(pts(t1), P0, [0, 300], 'same shape, same ends');
    same(pts(t2).reverse(), P0, [0, 600], 'the other way round: the same too');
    eq([t1.color, t1.sw, t1.dash, t1.label.size, t1.label.color, t1.label.italic, t1.label.font, t1.label.t, t1.label.off, t1.label.text], [TOMATO, 6, true, 20, OLIVE, false, 'sans', 0.3, -30, ''], 'the look, not the label text');
    undo(); ok(!legById(t1.id).tan && legById(t1.id).color !== TOMATO, 'one undo step');
    // turned and longer: the same relative to the leg (ends against their centre lines, the curve against its length)
    const [g, h] = pair(600, 1000, { rot: 90, y: 1384 }), t3 = addLink(g.id, h.id);
    h.x = 600; applyLegStyle(t3, legStyleClip);
    const rel = st => JSON.stringify({ ...st, u: null }, (k, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);
    eq(rel(legStyle(t3)), rel(legStyleClip), 'turned 90° and twice as long: the same style');
    ok(Math.abs(legGeom(t3).p1[1] - (h.y - 24)) < 0.01, 'the end on the square\'s side facing the circle');
    // an open leg keeps its direction and length; a loop takes the look only
    const k = addTensor({ x: 900, y: 1000 }), o = addOpenLeg(k.id, 'e'), end0 = o.end.slice();
    applyLegStyle(o, legStyleClip);
    near(angleOf(o.end), angleOf(end0), 0.01, 'open leg: same direction'); near(Math.hypot(...o.end), Math.hypot(...end0), 0.01, 'and length');
    eq(o.color, TOMATO, 'and the look');
    const m = addTensor({ x: 1200, y: 1000 }), loop = contractTogether(addOpenLeg(m.id, 'n').id, addOpenLeg(m.id, 'e').id), L0 = pts(loop);
    applyLegStyle(loop, legStyleClip);
    ok(isLoop(loop) && loop.color === TOMATO, 'a loop takes the look'); same(pts(loop), L0, [0, 0], 'but keeps its shape');
    // ⌘C with anything else copies objects again, and ⌘V pastes them
    select(k.id); cmdKey('c'); ok(!legStyleClip, 'copying objects: no leg style any more');
    const n = state.tensors.length; cmdKey('v'); eq(state.tensors.length, n + 1, 'objects pasted');
  });

  test('undo and redo', () => {
    const t = addTensor({ x: 0, y: 0 }); commit();
    t.fill = 'gold'; commit();
    undo(); eq(state.tensors[0].fill, SLATEBLUE);
    undo(); eq(state.tensors.length, 0);
    eq($('#btnRedo').disabled, false, 'redo button enabled');
    redo(); redo(); eq(state.tensors[0].fill, 'gold');
    eq($('#btnRedo').disabled, true, 'redo button disabled at the end');
  });

  test('Tensor: Color, Edge and Width each a row, each palette in one line on the right of its name', () => {
    const t = addTensor({ x: 0, y: 0 }); select(t.id);
    const fill = $('#right .sw[data-field="fill"]').closest('.swatches'), edge = $('#right .sw[data-field="stroke"]').closest('.swatches');
    eq(fill.closest('.row').querySelector('.lbl').textContent, 'Color');
    eq(edge.closest('.row').querySelector('.lbl').textContent, 'Edge');
    ok(edge.getBoundingClientRect().top >= fill.getBoundingClientRect().bottom, 'Edge below Color');
    near(edge.getBoundingClientRect().left, fill.getBoundingClientRect().left, 0.5, 'lined up');
    for (const [name, pal] of [['fill', fill], ['edge', edge]]) {
      const sws = [...pal.children];
      eq(sws.length, 8, `${name}: 8 choices`);
      eq(new Set(sws.map(s => Math.round(s.getBoundingClientRect().top))).size, 1, `${name}: one line`);
    }
    ok(edge.getBoundingClientRect().right <= $('#right .sec').getBoundingClientRect().right - parseFloat(css($('#right .sec'), 'padding-right')) + 0.5, 'fits in the sidebar');
    const w = $('#right input[data-prop="sw"]');
    eq(w.closest('.row').querySelector('.lbl').textContent, 'Width');
    ok(w.getBoundingClientRect().top >= edge.getBoundingClientRect().bottom, 'below Edge');
    $(`#right .sw[data-field="stroke"][data-color="${TOMATO}"]`).click();
    eq(t.stroke, TOMATO, 'still sets the edge colour');
  });

  test('edge and line colours: black, white, then the palette colours, without beige', () => {
    const want = [BLACK, WHITE, SLATEBLUE, TOMATO, OLIVE, GOLD];
    const colors = field => $$(`#right .sw[data-field="${field}"][data-color]`).map(s => s.dataset.color).filter(c => c !== 'none');
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), l = addLink(a.id, b.id);
    select(a.id);
    eq(colors('stroke'), want, 'tensor edge');
    eq($('#right .sw[data-field="stroke"]').dataset.color, 'none', 'no edge stays the first choice');
    ok($('#right .sw[data-field="stroke"]').closest('.swatches').querySelector('.sw.custom'), 'and any colour the last');
    eq(colors('fill'), SWATCHES, 'tensor colour is unchanged (with beige)');
    select(l.id);
    eq(colors('legColor'), want, 'line colour');
    select(a.id, b.id); clickRight('boxFit');
    eq(colors('boxStroke'), want, 'contract box edge');
    select(l.id); $(`#right .sw[data-field="legColor"][data-color="${WHITE}"]`).click();
    eq(l.color, WHITE, 'white can be picked for a line');
  });

  test('any colour: our own picker with ONE hex field (no R / G / B), in every palette', () => {
    eq(parseHex('#7B68EE'), '#7b68ee'); eq(parseHex('abc'), '#aabbcc'); eq(parseHex('#12345'), null); eq(parseHex('red'), null);
    eq(hsvToHex(...hexToHsv('#7b68ee')), '#7b68ee', 'hex to hsv and back');
    eq(hsvToHex(120, 1, 1), '#00ff00');
    ok(!$$('input[type="color"]').length, 'no browser colour inputs anywhere');
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), l = addLink(a.id, b.id); commit();
    // every palette ends with the picker swatch
    select(a.id);
    eq(['fill', 'stroke'].map(f => !!$(`#right .sw.custom[data-pick="${f}"]`)), [true, true], 'tensor colour and edge');
    ok($('#left .sw.custom[data-pick="newFill"]'), 'colour for new tensors');
    select(l.id); ok($('#right .sw.custom[data-pick="legColor"]'), 'line colour');
    select(a.id, b.id); clickRight('boxFit');
    ok($('#right .sw.custom[data-pick="boxColor"]') && $('#right .sw.custom[data-pick="boxStroke"]'), 'contract box colour and edge');
    // open it for the tensor colour
    state.boxes = []; commit(); refreshAll(); select(a.id);
    const n0 = undoHistory.past.length;
    $('#right .sw.custom[data-pick="fill"]').click();
    const pop = $('#pickPop');
    ok(!pop.classList.contains('hidden'), 'opens');
    const inputs = $$('#pickPop input');
    eq(inputs.length, 1, 'one field');
    const hx = inputs[0];
    eq(hx.value, colorToHex(a.fill), 'showing the current colour as #rrggbb');
    eq(document.activeElement, hx, 'ready to type');
    ok($('#pickPop .pick-sv') && $('#pickPop .pick-hue'), 'with a colour square and a hue bar');
    hx.value = '#12'; hx.dispatchEvent(new Event('input', { bubbles: true }));
    ok(hx.classList.contains('bad'), 'half a colour: marked, not used'); eq(a.fill, SLATEBLUE);
    hx.value = '2e8b57'; hx.dispatchEvent(new Event('input', { bubbles: true }));
    eq(a.fill, '#2e8b57', 'a full hex colour applies as you type (# optional)');
    hx.dispatchEvent(new Event('change', { bubbles: true }));
    eq(undoHistory.past.length, n0 + 1, 'one undo step');
    eq(hx.value, '#2e8b57', 'written out in full');
    ok($('#right .sw.custom[data-pick="fill"].on'), 'the picker swatch is marked');
    hx.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    ok(pop.classList.contains('hidden'), 'Enter closes it');
    // drag in the square: top right = full saturation and brightness of the hue
    $('#right .sw.custom[data-pick="fill"]').click();
    const sv = $('#pickPop .pick-sv'), r = sv.getBoundingClientRect();
    const hue = hexToHsv('#2e8b57')[0];
    ptr('pointerdown', sv, [r.right - 0.01, r.top + 0.01]); ptr('pointerup', sv, [r.right - 0.01, r.top + 0.01]);
    eq(a.fill, hsvToHex(hue, 1, 1), 'top right of the square: the pure hue');
    eq($('#pickPop .pick-hex').value, a.fill, 'the hex field follows');
    const hb = $('#pickPop .pick-hue'), hr = hb.getBoundingClientRect();
    ptr('pointerdown', hb, [hr.left, hr.top + 5]); ptr('pointerup', hb, [hr.left, hr.top + 5]);
    eq(a.fill, '#ff0000', 'left end of the hue bar: red');
    key('Escape');
    ok($('#pickPop').classList.contains('hidden'), 'Escape closes it');
    // in the colour menu of a chip (text colours) too
    const x = addText({ x: 0, y: 200 }); refreshAll(); select(x.id);
    $('#right [data-colorpop]').click();
    ok($('#colorPop .sw.custom[data-pick]'), 'the colour menu ends with the picker swatch');
    $('#colorPop .sw.custom[data-pick]').click();
    ok($('#colorPop').classList.contains('hidden') && !$('#pickPop').classList.contains('hidden'), 'which opens the picker in its place');
    const h2 = $('#pickPop .pick-hex');
    h2.value = '#808000'; h2.dispatchEvent(new Event('input', { bubbles: true })); h2.dispatchEvent(new Event('change', { bubbles: true }));
    eq(x.color, '#808000', 'text colour from hex');
    closePicker();
  });

  test('default edges, legs and text are true black, and the palette marks black (not the custom colour)', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), l = addLink(a.id, b.id), o = addOpenLeg(a.id, 'n');
    const x = addText({ x: 0, y: 100 }), d = addTensor({ shape: 'dot', x: 200, y: 0 });
    for (const [what, c] of [['edge', a.stroke], ['link', l.color], ['open leg', o.color], ['leg label', l.label.color], ['text', x.color], ['dot', d.fill]]) {
      eq(c, BLACK, `${what} is black`);
    }
    const marked = field => $$(`#right .sw[data-field="${field}"].on`);
    select(a.id);
    eq(marked('stroke').map(s => s.dataset.color), [BLACK], 'edge: the black swatch is marked');
    ok(!$('#right .sw.custom[data-pick="stroke"].on'), 'the custom colour is not');
    select(l.id);
    eq(marked('legColor').map(s => s.dataset.color), [BLACK], 'leg: black marked');
    ok(!$('#right .sw.custom.on'), 'custom not marked');
    select(a.id); $('#right [data-action="setShape"][data-shape="dot"]').click();
    eq(tensorById(a.id).fill, BLACK, 'turning a tensor into a dot makes it black');
    loadDoc({ v: 4, tensors: [{ id: 't1', x: 0, y: 0, shape: 'circle', w: 48, h: 48, rot: 0, fill: '#111111', stroke: '#222222', sw: 4, label: { text: 'A', size: 22, color: '#222' } }],
      legs: [{ id: 'l2', a: 't1', b: null, aoA: [0, 0], aoB: [0, 0], end: [0, -48], bend: 0, color: '#222222', sw: 4, dash: false, label: { text: 'i', t: 0.78, off: 24, size: 28, color: '#222222' } }],
      texts: [{ id: 'x3', x: 0, y: 80, text: 'hi', size: 22, color: '#222222' }], boxes: [], nextId: 4 });
    const t = state.tensors[0], g = state.legs[0];
    eq([t.fill, t.stroke, t.label.color, g.color, g.label.color, state.texts[0].color], [BLACK, BLACK, BLACK, BLACK, BLACK, BLACK], 'older drawings: their near-blacks become black');
    eq(state.v, DOC_VERSION);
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

  test('tensor properties from the Tensor panel', () => {
    const t = addTensor({ x: 0, y: 0 }); select(t.id);
    $(`#right .sw[data-field="fill"][data-color="${GOLD}"]`).click();
    eq(t.fill, GOLD);
    const w = $('#right input[data-prop="w"]'); w.value = 60; w.dispatchEvent(new Event('change', { bubbles: true }));
    eq(t.w, 60);
    const lab = $('#right input[data-prop="tlabel"]'); lab.value = 'A_i'; lab.dispatchEvent(new Event('change', { bubbles: true }));
    eq(t.label.text, 'A_i');
  });

  test('line properties from the Lines panel', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 0 });
    const l = addLink(a.id, b.id); select(l.id);
    $(`#right .sw[data-field="legColor"][data-color="${TOMATO}"]`).click();
    eq(l.color, TOMATO);
    const d = $('#right input[data-prop="dash"]'); d.checked = true; d.dispatchEvent(new Event('change', { bubbles: true }));
    ok(legById(l.id).dash, 'dashed');
  });

  test('rich text: sub/superscripts, nested as deep as they go, and LaTeX names', () => {
    const k = SCRIPT_SCALE, up = SCRIPT_SHIFT['^'], dn = SCRIPT_SHIFT._;
    const runs = s => parseRich(s).map(r => [r.text, r2(r.scale), r2(r.shift)]);
    eq(runs('A_i^{\\dagger}'), [['A', 1, 0], ['i', r2(k), r2(dn)], ['†', r2(k), r2(up)]]);
    eq(parseRich('\\chi').map(r => r.text).join(''), 'χ');
    // a script on a script: smaller again, shifted from where its own text sits
    eq(runs('\\rho^{T_{N/2}}'), [['ρ', 1, 0], ['T', r2(k), r2(up)], ['N/2', r2(k * k), r2(up + k * dn)]], 'ρ^{T_{N/2}}');
    eq(runs('e^{x^{2}}+1'), [['e', 1, 0], ['x', r2(k), r2(up)], ['2', r2(k * k), r2(up + k * up)], ['+1', 1, 0]], 'a double exponent, then back to the line');
    eq(runs('e^{x^2_i}'), [['e', 1, 0], ['x', r2(k), r2(up)], ['2', r2(k * k), r2(up + k * up)], ['i', r2(k * k), r2(up + k * dn)]], 'single letters nest too');
    eq(runs('A_{a{b}c}d'), [['A', 1, 0], ['a{b}c', r2(k), r2(dn)], ['d', 1, 0]], 'braces inside a group are matched, and kept');
    eq(runs('A_{i^{j'), [['A', 1, 0], ['i', r2(k), r2(dn)], ['j', r2(k * k), r2(dn + k * up)]], 'a group left open runs to the end');
    eq(runs('a\\_b\\^c^'), [['a_b^c^', 1, 0]], '\\_ and \\^, and a ^ at the end, are the signs');
    // accents: the last run under one has it, with how many runs it covers
    const accs = s => parseRich(s).map(r => [r.text, ...(r.accents || []).map(a => `${a.kind} ${a.n}`)]);
    eq(Object.keys(ACCENTS).map(n => accs(`\\${n}{m}`)), [[['m', 'hat 1']], [['m', 'bar 1']], [['m', 'tilde 1']], [['m', 'dot 1']], [['m', 'vec 1']]]);
    eq(['\\hat m', '\\hat\\psi', 'm\u0302', '\\hat{i}'].map(s => accs(s)[0]), [['m', 'hat 1'], ['ψ', 'hat 1'], ['m', 'hat 1'], ['ı', 'hat 1']], 'without braces, on symbols, typed as a combining mark; no dot under it');
    eq(accs('a\\bar{A_i}b'), [['a'], ['A'], ['i', 'bar 2'], ['b']], 'over several runs');
    eq([accs('\\hat{\\bar{AB}}'), accs('D\u0302\u0303')], [[['AB', 'bar 1', 'hat 1']], [['D', 'hat 1', 'tilde 1']]], 'over each other, the inner one first');
    eq(accs('\\hat{A}_i^\\bar{x}B'), [['A', 'hat 1'], ['i'], ['x', 'bar 1'], ['B']], 'with scripts, and in one');
    eq(['\\hatm', '\\hat', '\\dots'].map(s => accs(s)), [[['\\hatm']], [['\\hat']], [['…']]], 'other names, or nothing under it: as typed');
    // drawn and laid out alike: the canvas (tspans) and every export (textRuns)
    const x = addText({ x: 0, y: 0, text: 'e^{x^{2}}' }); refreshAll();
    const ts = [...$(`#scene text[data-id="${x.id}"]`).querySelectorAll('tspan')];
    eq(ts.map(t => [t.textContent, t.getAttribute('font-size'), t.getAttribute('dy')]),
      [['e', null, null], ['x', String(r2(x.size * k)), String(r2(up * x.size))], ['2', String(r2(x.size * k * k)), String(r2(k * up * x.size))]], 'tspans: sizes and steps up');
    const rs = textRuns(textItem(x));
    near(rs[2].size, x.size * k * k, 0.01, 'the export: its size'); near(rs[2].y - rs[0].y, (up + k * up) * x.size, 0.01, 'and its height');
    const b1 = $(`#scene text[data-id="${x.id}"] tspan:last-child`).getBoundingClientRect(), b0 = $(`#scene text[data-id="${x.id}"] tspan:nth-child(2)`).getBoundingClientRect();
    ok(b1.top < b0.top && b1.height < b0.height, 'on the canvas: the 2 above the x, and smaller');
    // a subscript and a superscript right after each other stack, as in LaTeX; what follows goes on after the wider
    const marks = s => parseRich(s).map(r => [r.text, r.stack || 0, !!r.stackEnd]);
    eq(marks('A_{ij}^\\dagger B'), [['A', 0, false], ['ij', 0, false], ['†', 1, true], [' B', 0, false]], 'A_{ij}^† B');
    eq(marks('A^{x_1}_k'), [['A', 0, false], ['x', 0, false], ['1', 0, false], ['k', 2, true]], 'either order, over all runs of the first');
    eq(marks('A_i B^j').map(m => m[1]), [0, 0, 0, 0], 'not with anything between');
    eq(marks('A_i_j^k').map(m => m[1]), [0, 0, 0, 1], 'two subscripts follow each other; the superscript stacks on the last');
    eq(marks('x_{a_i^j}').map(m => m[1]), [0, 0, 0, 1], 'inside a script too');
    const sh = s => parseRich(s).map(r => r2(r.shift));
    eq(sh('A_i^\\dagger'), [0, r2(dn), r2(up)], 'room enough: where they would be alone');
    const far = parseRich('\\rho^{T_{N/2}}_{AB}'), lowSup = far[2].shift, capSub = far[3].shift - CAP_HEIGHT * far[3].scale;
    near(capSub - lowSup, SCRIPT_GAP, 0.001, 'too near (N/2 over AB): pushed apart to SCRIPT_GAP');
    near(far[3].shift - dn, up + k * dn - lowSup, 0.001, 'half each way');
    const acc = parseRich('x^n_\\bar{k}');
    near(acc[2].shift - (CAP_HEIGHT + ACCENT_ROOM) * k - acc[1].shift, SCRIPT_GAP, 0.001, 'room for an accent on the subscript too');
    x.text = 'A_{ij}^\\dagger B'; refreshAll();
    const pr = textRuns(textItem(x));
    near(pr[2].x, pr[1].x, 0.01, 'the export: † starts where ij does');
    near(pr[3].x, pr[1].x + pr[1].width, 0.01, 'and B goes on after ij, the wider');
    const tsp = [...$(`#scene text[data-id="${x.id}"]`).querySelectorAll('tspan')].map(t => t.getBoundingClientRect());
    ok(Math.abs(tsp[2].left - tsp[1].left) < 1.5, `on the canvas: † over ij (${r2(tsp[2].left)} vs ${r2(tsp[1].left)})`);
    ok(Math.abs(tsp[3].left - tsp[1].right) < 1.5, `B after ij (${r2(tsp[3].left)} vs ${r2(tsp[1].right)})`);
    const el = $(`#scene text[data-id="${x.id}"]`).getBBox();
    near(el.width, pr[3].x + pr[3].width - pr[0].x, 2, 'the drawn text as wide as the export lays it out');
    near(el.x + el.width / 2, x.x, 1.5, 'and centred on its point');
  });

  test('leg labels slide along the leg', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 200, y: 0 });
    const l = addLink(a.id, b.id);
    near(projectOnLeg(l, [100, 30]), 0.5, 0.01);
    near(projectOnLeg(l, [500, 0]), 1, 0.01, 'clamped on a link');
  });

  test('snap to grid', () => {
    settings.snap = true;
    eq(snapV(27), 24); eq(snapV(37), 36);
  });

  test('SVG export contains the drawing', async () => {
    addNet('mps');
    addTensor({ x: 0, y: 200, label: { text: 'A_i', color: TOMATO } }); addText({ x: 0, y: 300, text: 'plain' });
    sel.clear();
    await exportSVG();
    const svg = await blobText(downloads[0].blob);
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
    const svg = await blobText(downloads[0].blob);
    ok(!svg.includes('gold'), 'unselected tensor left out');
  });

  test('white background option', async () => {
    addTensor({ x: 0, y: 0 });
    settings.white = true; await exportSVG();
    ok((await blobText(downloads.pop().blob)).includes('fill="#ffffff"'), 'white rect');
    settings.white = false; await exportSVG();
    ok(!(await blobText(downloads.pop().blob)).includes('<rect'), 'no rect');
  });

  test('PNG export at 288 dpi', async () => {
    addTensor({ x: 0, y: 0 });
    await exportPNG();
    eq(downloads.length, 1);
    eq(downloads[0].blob.type, 'image/png');
    const bytes = new Uint8Array(await downloads[0].blob.arrayBuffer());
    ok(new TextDecoder('latin1').decode(bytes.slice(0, 200)).includes('pHYs'), 'has resolution chunk');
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

  test('exports measure and colour without the browser (render.js): the box as getBBox gives it, colours from a table', () => {
    addNet('mps');
    const a = addTensor({ x: 300, y: 0 }), b = addTensor({ x: 400, y: 60, shape: 'triangle', rot: 30 });
    addLink(a.id, b.id, { bend: 30 });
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

  test('raster.js draws a PNG like the browser does (render.js), italic text and accents too; PDF and PNG embed each face used', async () => {
    if (!window.rasterize) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'rendering/raster.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    const pixels = async blob => {
      const im = await createImageBitmap(blob), c = document.createElement('canvas');
      c.width = im.width; c.height = im.height;
      const x = c.getContext('2d'); x.drawImage(im, 0, 0);
      return x.getImageData(0, 0, c.width, c.height);
    };
    addNet('mps');
    const r = addTensor({ x: 0, y: 140, shape: 'rect', rot: 20 });
    addOpenLeg(r.id, 'e', { dash: true, color: TOMATO });
    addLine({ kind: 'arrow', p0: [80, 140], p1: [200, 180], bend: 20 });
    addLine({ kind: 'cut', p0: [220, 100], p1: [280, 160] });
    addBox({ pts: [[-60, 90], [50, 90], [50, 200], [-60, 200]] });
    const font = await getFontBytes().then(() => true, () => false); // offline without fonts/: shapes only
    if (font) addText({ x: 120, y: 240, text: '\\rho_{AB}^2 Tensor', rot: 15 });
    if (font) addText({ x: 120, y: 300, text: 'italic', italic: true }); // in that face here too
    const cm = [false, true].map(italic => addText({ x: 120, y: italic ? 380 : 340, text: 'V_{ij} + \\sum é', font: 'cm', italic })); // é: DejaVu Sans's
    sel.clear();
    const compare = async () => { // the mean difference of the pixels (of 255), and the shares that clearly differ and that are plainly wrong
      const prep = await exportPrep(), A = await pixels((await renderPNG(2)).blob), B = await pixels(await rasterPNG(prep, 2));
      eq([B.width, B.height], [A.width, A.height], 'same size');
      let off = 0, wrong = 0, sum = 0;
      for (let i = 0; i < A.data.length; i += 4) {
        let d = Math.abs(A.data[i + 3] - B.data[i + 3]);
        for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(A.data[i + c] * A.data[i + 3] - B.data[i + c] * B.data[i + 3]) / 255);
        sum += d; if (d > 64) off++; if (d > 200) wrong++;
      }
      const n = A.data.length / 4;
      return { prep, mean: sum / n, off: off / n, wrong: wrong / n };
    };
    const { prep, mean, off } = await compare();
    // the shapes match to the edge pixels; text is a few pixels off (the browser kerns pairs such as "Te", the PDF
    // writer and raster.js do not), about 0.8 % of these pixels
    ok(mean < 3, `mean difference ${mean.toFixed(2)} of 255`);
    ok(off < 0.015, `${(100 * off).toFixed(2)} % of the pixels clearly differ`);
    if (!font) return;
    const pdf = new TextDecoder('latin1').decode(new Uint8Array(await (await pdfBlob(prep)).arrayBuffer()));
    eq([...new Set(pdf.match(/\/BaseFont \/[\w-]+/g))].sort(), ['/BaseFont /DejaVuSans', '/BaseFont /DejaVuSans-Oblique', '/BaseFont /TensorosaurusCM', '/BaseFont /TensorosaurusCM-Italic'], 'the PDF: both fonts, upright and italic');
    eq((await fontFaceCSS(prep)).match(/font-family:'[^']+';font-style:\w+/g), ['normal', 'italic'].map(s => `font-family:'DejaVu Sans';font-style:${s}`), 'the PNG\'s SVG: DejaVu Sans\'s two (Computer Modern is outlines)');
    for (const x of cm) {
      const [V, ij] = textRuns(textItem(x)), s = shapeText('Vé', faceOf(x));
      eq(s.faces, x.italic ? [3, 1] : [2, 0], 'what Computer Modern does not have: DejaVu Sans, as slanted');
      near(V.x + V.width - ij.x, x.italic ? CM_LEAN[1].V * 28 : 0, 0.01, 'a subscript goes back under a V that leans');
    }
    eq([...document.fonts].filter(f => f.family.includes(CM_FAMILY)).map(f => f.status), ['loaded', 'loaded'], 'the page has both faces');
    for (const c of 'Hx') near(inkBox(c, 2).y1 / inkBox(c, 0).y1, 1, 0.1, `${c}: about as high as in DejaVu Sans`);
    // in a tensor: centred by its look, an A left of where its outline is centred, a V right, an H and upright letters there
    const tl = addTensor({ x: 0, y: -200, label: { text: 'A' } }), inkMid = (text, italic) => {
      Object.assign(tl.label, { text, italic });
      const [q0] = textRuns(buildScene(null, true).find(q => q.id === tl.id && q.role === 'tlabel')), k = inkBox(text, faceOf(tl.label));
      return q0.x + (k.x0 + k.x1) / 2 * q0.size;
    };
    near(inkMid('H', true), 0, 0.1); near(inkMid('A', false), 0, 0.1); near(inkMid('A', true), -1.4, 0.3, 'A'); near(inkMid('V', true), 1.4, 0.3, 'V');
    inkMid('A', true); refreshAll();
    const drawnAt = $(`#scene text[data-id="${tl.id}"]`).getBoundingClientRect();
    startInplace(tl.id, 'tlabel', [0, -200]);
    near(center(inplace.el)[0], drawnAt.left + drawnAt.width / 2, 0.6, 'typed in place where it is drawn');
    finishInplace(false); tl.label.text = ''; sel.clear();
    for (const c of Object.values(LATEX).join('')) ok(glyphFace(c, 3) === 3, `Computer Modern has ${c}`);
    // accents are drawn as lines, as wide as their letters, alike in the browser and here
    state = newState();
    ['\\tilde{W}', '\\hat{\\Lambda}', '\\vec{AB}', '\\dot{m}'].forEach((text, i) => addText({ x: 70 * i, y: 0, text, italic: i === 3 }));
    const acc = await compare();
    ok(acc.wrong < 0.003, `accents: ${(100 * acc.wrong).toFixed(2)} % of the pixels are wrong`);
    const span = (text, props = {}) => {
      const it = textItem(addText({ x: 0, y: 0, text, ...props })), [a] = accentItems(it), [t] = textRuns(it), k = inkBox(t.text, 0);
      return { a, b: sceneBBox([a]), left: t.x + k.x0 * 28, right: t.x + k.x1 * 28, top: t.y - k.y1 * 28 };
    };
    for (const text of ['\\hat{t}', '\\hat{W}', '\\hat{AB}']) {
      const q = span(text);
      near(q.b.x + q.b.w / 2, (q.left + q.right) / 2, 0.05, `${text}: centred`);
      near(q.b.w + q.a.sw, Math.max(ACCENTS.hat.min * 28, ACCENTS.hat.share * (q.right - q.left)), 0.05, 'as wide as the letters ask for');
      near(q.top - (q.b.y + q.b.h) - q.a.sw / 2, ACCENT_GAP * 28, 0.05, 'just over them'); near(q.a.sw, ACCENT_SW.sans * 28, 0.01, 'always as thick');
    }
    const two = accentItems(textItem(addText({ x: 0, y: 0, text: '\\tilde{\\hat{D}}' }))).map(a => sceneBBox([a]));
    ok(two[1].y + two[1].h < two[0].y, 'two on a letter: over each other');
    const flat = span('\\bar{m}').a.cmds, turned = span('\\bar{m}', { rot: 90 }).a.cmds;
    near(turned[1][2] - turned[0][2], flat[1][1] - flat[0][1], 0.01, 'turned with the text');
    for (const t of ['W', 'AB']) for (const fc of [1, 3]) { const a = measureInkHook(t, fc), b = inkBox(t, fc); for (const k in b) near(a[k], b[k], 0.02, `${t} ${k}, face ${fc}: measured by the page as from the font file`); }
    // part of the text on the canvas: hidden with it while it is typed in place, and the text keeps its box
    const x = addText({ x: 0, y: 200, text: 'a\\hat{W}b' }), plain = addText({ x: 0, y: 300, text: 'aWb' }); refreshAll();
    const drawn = () => $$(`#scene [data-id="${x.id}"][data-role="text"]`);
    eq(drawn().map(e => e.tagName), ['text', 'path'], 'the text and its accent');
    near(textBox(x).hw, textBox(plain).hw, 1, 'as wide as without'); near(textBox(x).hh, textBox(plain).hh, 0.5, 'as high');
    startInplace(x.id, 'text', [0, 200]);
    ok(drawn().every(e => e.style.visibility === 'hidden'), 'both hidden while typing in place');
    finishInplace(false);
    // other marks: one character where the font has it, else over the letter
    const f = loadedFont(), o = shapeText('\u039b\u0308', 0), mid = g => (f.ink(g)[0] + f.ink(g)[2]) / 2;
    eq([shapeText('A\u0308', 0).cps, shapeText('A\u0308', 0).moves], [[0xc4], [null]]);
    near(o.advs[0] + o.moves[1][0] + mid(o.gids[1]) / f.upem, mid(o.gids[0]) / f.upem, 0.001, 'centred'); ok(o.moves[1][1] > 0, 'and raised');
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

  /* ======================================================================
     Selection box: resize handles and rotate corners
     ====================================================================== */
  const toClient = p => { const r = svgEl.getBoundingClientRect(); return [r.left + view.x + p[0] * view.k, r.top + view.y + p[1] * view.k]; };
  const toWorldPt = c => { const r = svgEl.getBoundingClientRect(); return [(c[0] - r.left - view.x) / view.k, (c[1] - r.top - view.y) / view.k]; };
  const ptr = (type, target, [x, y], mods = {}) => target.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, pointerId: 1, isPrimary: true, ...mods }));
  const canvasDrag = (el, from, to, mods = {}) => {
    ptr('pointerdown', el, from, mods);
    ptr('pointermove', svgEl, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], mods);
    ptr('pointermove', svgEl, to, mods);
    ptr('pointerup', svgEl, to, mods);
  };
  // a double-click as the browser sends it: two presses, the element looked up again for the second (the first
  // click redraws the scene)
  const dblAt = (getEl, p) => { for (let i = 0; i < 2; i++) { ptr('pointerdown', getEl(), p); ptr('pointerup', svgEl, p); } };
  const tensorEl = id => () => $(`#scene [data-id="${id}"][data-role="tensor"]`);
  const handle = h => $(`#overlay .handle[data-h="${h}"]`);
  const rotzone = h => $(`#overlay .rotzone[data-h="${h}"]`);
  /* drag a handle by an offset in pt */
  const dragHandle = (h, d, mods) => { const c = center(handle(h)); canvasDrag(handle(h), c, [c[0] + d[0] * view.k, c[1] + d[1] * view.k], mods); };
  /* drag a rotate corner around centre c (pt) by deg */
  const dragTurn = (h, c, deg, mods) => {
    const from = center(rotzone(h)), w = toWorldPt(from), v = rotVec([w[0] - c[0], w[1] - c[1]], deg);
    canvasDrag(rotzone(h), from, toClient([c[0] + v[0], c[1] + v[1]]), mods);
  };

  /* drag a selection area on empty canvas between two world points */
  const areaSelect = (p, q, mods) => canvasDrag(svgEl, toClient(p), toClient(q), mods);

  const key = (k, mods = {}) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, ...mods }));
  const legLen = l => { const g = legGeom(l); return Math.hypot(g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]); };
  // points around a tensor, BOX_PAD outside its edge (a fitted contract box must keep them inside)
  const boxRing = t => {
    const out = [];
    for (let i = 0; i < 32; i++) {
      const a = i / 32 * 2 * Math.PI, d = [Math.cos(a), Math.sin(a)];
      const e = isAnchor(t) ? [t.x, t.y] : edgePoint(t, d), g = BOX_PAD + (isAnchor(t) ? 0 : (t.sw || 0) / 2);
      out.push([e[0] + d[0] * g, e[1] + d[1] * g]);
    }
    return out;
  };

  test('every new open leg is 1½ grid steps (36 pt) long, from the tensor edge', () => {
    eq(LEG_OUT, GRID * 1.5);
    for (const shape of ['circle', 'square', 'rect', 'triangle', 'dot']) {
      const t = addTensor({ shape, x: 0, y: 0 });
      for (const d of ['n', 'e', 'sw']) near(legLen(addOpenLeg(t.id, d)), 36, 0.5, `${shape} ${d}`);
    }
    reset(); addPreset(netOptions('peps', { at: [0, 0], lx: 2, ly: 2 }));
    for (const l of openLegs()) near(legLen(l), 36, 0.5, 'PEPS legs');
    reset(); addPreset(netOptions('ttn', { at: [0, 0], depth: 2 }));
    for (const l of openLegs()) near(legLen(l), 36, 0.5, 'TTN legs');
    reset(); addPreset(netOptions('mps', { at: [0, 0], n: 3 }));
    for (const l of openLegs()) near(legLen(l), 36, 0.5, 'MPS legs');
  });

  test('Space connects: two open legs are joined, 2+ tensors chained in picking order; Enter does not', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 }), c = addTensor({ x: 288, y: 0 });
    const oa = addOpenLeg(a.id, 'e'), ob = addOpenLeg(b.id, 'w');
    select(oa.id, ob.id); key('Enter');
    ok(legById(oa.id) && legById(ob.id), 'Enter no longer connects');
    document.activeElement.blur();
    select(oa.id, ob.id); key(' ');
    ok(!legById(oa.id) && !legById(ob.id), 'the two open legs are gone');
    const ab = state.legs.find(l => l.b && [l.a, l.b].sort().join() === [a.id, b.id].sort().join());
    ok(ab, 'joined into one link');
    ok(!spaceDown && !svgEl.classList.contains('panready'), 'a Space that connects does not get ready to pan');
    select(c.id, a.id, b.id); key(' ', { repeat: true });
    eq(state.legs.filter(l => l.b).length, 1, 'a held (repeating) Space does nothing more');
    key(' ');
    const ls = links();
    ok(ls.some(l => l.a === c.id && l.b === a.id) && ls.some(l => l.a === a.id && l.b === b.id), 'c → a → b, in picking order');
    select(a.id); key('Enter');
    ok(!(document.activeElement && document.activeElement.closest && document.activeElement.closest('#right')), 'one tensor: Enter does nothing (T is the text)');
    key(' ');
    ok(spaceDown && svgEl.classList.contains('panready'), 'nothing to connect: Space gets ready to pan');
    window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true }));
    ok(!spaceDown, 'and stops on release');
  });

  test('T opens the text of what is selected: tensors, legs, a group, free text; Enter does not', () => {
    const press = k => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    const focused = () => document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.prop : null;
    const blur = () => document.activeElement && document.activeElement.blur();
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), l = addOpenLeg(a.id, 'n'), m = addOpenLeg(b.id, 'n'), x = addText({ x: 0, y: 120 });
    refreshAll();
    press('t'); ok(!focused(), 'nothing selected: nothing to edit');
    select(a.id); press('t'); eq(focused(), 'tlabel', 'a tensor');
    ok(document.activeElement.selectionStart === 0 && document.activeElement.selectionEnd === document.activeElement.value.length, 'its text selected, ready to type over');
    blur();
    select(a.id, b.id); press('T'); eq(focused(), 'tlabel', 'a group of tensors (capital T too)'); blur();
    select(l.id); press('t'); eq(focused(), 'llabel', 'a leg'); blur();
    select(l.id, m.id); press('t'); eq(focused(), 'llabel', 'a group of legs'); blur();
    select(x.id); press('t'); eq(focused(), 'text', 'a free text'); blur();
    select(a.id); press('Enter'); ok(!focused(), 'Enter does not'); select(a.id, b.id); press('Enter'); ok(!focused(), 'nor on a group');
    select(x.id); press('Enter'); ok(!focused(), 'nor on a free text');
  });

  test('right-click a leg: near an end, that end follows the pointer (off its tensor); in the middle, a link is cut', () => {
    settings.snap = false;
    const rclick = (el, p) => { ptr('pointerdown', el, toClient(p), { button: 2, buttons: 2 }); ptr('pointerup', svgEl, toClient(p), { button: 2, buttons: 0 }); };
    const legEl = id => $(`#scene .hit[data-id="${id}"]`);
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 192, y: 0 }), c = addTensor({ x: 192, y: 192 });
    const l = addLink(a.id, b.id, { color: TOMATO });
    commit(); refreshAll();
    // near b's end: the link comes off b, an open leg of a whose end follows the pointer
    rclick(legEl(l.id), [160, 0]);
    eq(drag && drag.mode, 'placeleg', 'following the pointer');
    eq([legById(l.id).a, legById(l.id).b], [a.id, null], 'off b, still on a');
    ptr('pointermove', svgEl, toClient([120, 80]), { buttons: 0 });
    const g = legGeom(legById(l.id));
    near(g.p1[0], 120, 1e-6); near(g.p1[1], 80, 1e-6, 'its end is at the pointer');
    ptr('pointerdown', svgEl, toClient([120, 80])); ptr('pointerup', svgEl, toClient([120, 80]));
    ok(!drag, 'dropped');
    eq([legById(l.id).b, legById(l.id).color], [null, TOMATO], 'an open leg now, same style');
    eq([...sel], [l.id], 'selected');
    undo(); eq(legById(l.id).b, b.id, 'one undo step: the link is back'); refreshAll();
    // near a's end, dropped on c: now a link from b to c
    rclick(legEl(l.id), [30, 0]);
    eq(legById(l.id).a, b.id, 'off a, on b');
    ptr('pointermove', svgEl, toClient([192, 192]), { buttons: 0 });
    ptr('pointerdown', svgEl, toClient([192, 192])); ptr('pointerup', svgEl, toClient([192, 192]));
    const n = state.legs.find(q => q.b && [q.a, q.b].sort().join() === [b.id, c.id].sort().join());
    ok(n, 'dropped on c: b – c');
    ok(!state.legs.some(q => q.b && (q.a === a.id || q.b === a.id)), 'nothing on a any more');
    undo(); refreshAll();
    // Esc puts it back as it was
    rclick(legEl(l.id), [165, 0]);
    ptr('pointermove', svgEl, toClient([100, 120]), { buttons: 0 });
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    ok(!drag, 'cancelled');
    eq([legById(l.id).a, legById(l.id).b], [a.id, b.id], 'Esc: the link as it was');
    refreshAll();
    // the middle: cut in two
    rclick(legEl(l.id), [96, 0]);
    ok(!legById(l.id), 'the link is gone');
    const stubs = state.legs.filter(q => !q.b);
    eq(stubs.map(q => q.a).sort(), [a.id, b.id].sort(), 'an open leg on each tensor');
    eq([...sel].sort(), stubs.map(q => q.id).sort(), 'both selected');
    ok(!drag, 'nothing on the pointer');
    undo(); ok(legById(l.id), 'one undo step'); refreshAll();
    // an open leg: its free end follows the pointer, wherever it is clicked
    const o = addOpenLeg(c.id, 'e'); commit(); refreshAll();
    const go = legGeom(o);
    rclick(legEl(o.id), [(go.p0[0] + go.p1[0]) / 2, 192]);
    eq(drag && drag.mode, 'placeleg', 'open leg: following the pointer');
    ptr('pointermove', svgEl, toClient([300, 260]), { buttons: 0 });
    ptr('pointerdown', svgEl, toClient([300, 260])); ptr('pointerup', svgEl, toClient([300, 260]));
    const go2 = legGeom(legById(o.id));
    near(go2.p1[0], 300, 1e-6); near(go2.p1[1], 260, 1e-6, 'dropped there');
    eq(legById(o.id).a, c.id, 'still on its tensor');
    // a right-drag on a leg pans, as anywhere
    const vx = view.x;
    ptr('pointerdown', legEl(l.id), toClient([96, 0]), { button: 2, buttons: 2 });
    ptr('pointermove', svgEl, [toClient([96, 0])[0] + 60, toClient([96, 0])[1]], { button: 2, buttons: 2 });
    ptr('pointerup', svgEl, [toClient([96, 0])[0], toClient([96, 0])[1]], { button: 2, buttons: 0 });
    ok(legById(l.id) && Math.abs(view.x - vx - 60) < 1e-6, 'right-drag: panned, the link untouched');
    view.x = vx; applyView();
  });

  test('right-click on a selected leg’s end handle also picks that end up', () => {
    settings.snap = false;
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 192, y: 0 }), l = addLink(a.id, b.id);
    commit(); select(l.id); refreshAll();
    const h = $(`#overlay .leghandle[data-lid="${l.id}"][data-lh="b"]`);
    ok(h, 'the handle is there');
    const p = center(h);
    ptr('pointerdown', h, p, { button: 2, buttons: 2 }); ptr('pointerup', svgEl, p, { button: 2, buttons: 0 });
    eq(drag && drag.mode, 'placeleg');
    eq(legById(l.id).b, null, 'off b');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    eq(legById(l.id).b, b.id, 'and back');
  });

  test('scrollbars: shown only when the drawing reaches past the view; drag a thumb or click beside it to pan', () => {
    const v0 = { ...view };
    try { scrollbarChecks(); } finally { Object.assign(view, v0); applyView(); }
  });
  function scrollbarChecks() {
    const hs = $('#hscroll'), vs = $('#vscroll');
    refreshAll();
    ok(!hs.classList.contains('on') && !vs.classList.contains('on'), 'empty board: no scrollbars');
    const c = viewCenterWorld();
    addTensor({ x: c[0], y: c[1] }); refreshAll();
    ok(!hs.classList.contains('on') && !vs.classList.contains('on'), 'all in view: none');
    const r = svgEl.getBoundingClientRect();
    addTensor({ x: c[0] + 2 * r.width / view.k, y: c[1] }); refreshAll();
    ok(hs.classList.contains('on') && !vs.classList.contains('on'), 'a tensor far to the right: only the horizontal one');
    const th = hs.firstElementChild, tb = th.getBoundingClientRect(), bb = hs.getBoundingClientRect();
    ok(tb.width < bb.width / 2 && tb.left - bb.left < 2, 'the thumb is the view: small, at the left');
    eq(getComputedStyle(hs).height, '7px', 'thin');
    // drag the thumb right: the view goes right
    const x0 = view.x, from = [tb.left + tb.width / 2, tb.top + tb.height / 2];
    th.dispatchEvent(new PointerEvent('pointerdown', { clientX: from[0], clientY: from[1], bubbles: true, pointerId: 1, button: 0 }));
    th.dispatchEvent(new PointerEvent('pointermove', { clientX: from[0] + 50, clientY: from[1], bubbles: true, pointerId: 1, buttons: 1 }));
    th.dispatchEvent(new PointerEvent('pointerup', { clientX: from[0] + 50, clientY: from[1], bubbles: true, pointerId: 1 }));
    ok(view.x < x0 - 50, 'dragged: the board moved left under the view');
    near(th.getBoundingClientRect().left - tb.left, 50, 0.5, 'the thumb stayed under the pointer');
    // a click on the track beside the thumb: a view's length that way
    const x1 = view.x, tb2 = th.getBoundingClientRect();
    hs.dispatchEvent(new PointerEvent('pointerdown', { clientX: tb2.left - 5, clientY: tb2.top + 2, bubbles: true, pointerId: 1, button: 0 }));
    near(view.x - x1, r.width * 0.9, 0.5, 'clicked left of the thumb: back a page');
  }

  test('the view (middle point and zoom) is kept for the next visit', () => {
    const v0 = { ...view }, r = svgEl.getBoundingClientRect();
    view.k = 1.6; view.x = r.width / 2 - 300 * 1.6; view.y = r.height / 2 - 200 * 1.6; applyView();
    saveView();
    view.k = 0.5; view.x = 0; view.y = 0; applyView();
    ok(restoreView(), 'restored');
    near(view.k, 1.6, 1e-9, 'same zoom');
    const c = viewCenterWorld();
    near(c[0], 300, 1e-6); near(c[1], 200, 1e-6, 'same place in the middle');
    localStorage.setItem(VIEW_KEY, 'nonsense');
    ok(!restoreView(), 'nothing usable saved');
    Object.assign(view, v0); applyView(); saveView();
  });

  test('without a saved view the app starts at the default zoom on the middle of the drawing, even a big one', () => {
    const v0 = { ...view }, snap = JSON.stringify(state), r = svgEl.getBoundingClientRect();
    try {
      ok(VIEW_KEY !== 'tensorosaurus.view', 'views saved by the old key (often an automatic fit far out) are not used');
      addTensor({ x: -2000, y: -1000 }); addTensor({ x: 2000, y: 1000 });
      commit(); refreshAll();
      startView();
      eq(view.k, DEFAULT_ZOOM, 'default zoom, not shrunk to fit');
      const bb = sceneEl.getBBox(), c = viewCenterWorld();
      near(c[0], bb.x + bb.width / 2, 1e-6); near(c[1], bb.y + bb.height / 2, 1e-6, 'the drawing\'s middle in the middle');
      ok($('#hscroll').classList.contains('on'), 'the scrollbars reach the rest');
      fitView();
      ok(view.k < DEFAULT_ZOOM, 'Fit still shows it all');
      state = newState(); refreshAll(); startView();
      eq([view.k, view.x, view.y], [DEFAULT_ZOOM, r.width / 2, r.height / 2], 'empty: the origin in the middle');
    } finally { loadDoc(snap); refreshAll(); Object.assign(view, v0); applyView(); }
  });

  test('phones get a notice instead of the app: the title curved over the circle logo on beige, and the message', () => {
    const html = document.documentElement, note = $('#phoneNote');
    ok(!looksLikePhone() && !html.classList.contains('phone'), 'a computer: no notice');
    const is = (coarse, ua, touchPoints = coarse ? 5 : 0) => looksLikePhone(q => q === '(pointer: coarse)' && coarse, ua, touchPoints);
    const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
    const ANDROID = 'Mozilla/5.0 (Linux; Android 15; SM-S928B) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36';
    const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36';
    const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36';
    const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15';
    const IPAD_CHROME = 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 CriOS/131.0 Mobile/15E148 Safari/604.1';
    const ANDROID_TAB = 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/131.0 Safari/537.36';
    ok(is(true, IPHONE), 'iPhone');
    ok(is(true, ANDROID), 'Android phone (a stylus reporting a fine pointer does not matter)');
    ok(is(false, ANDROID), 'Android phone whose main pointer is reported fine: its browser says Mobile');
    ok(is(true, MAC), 'a phone asking for the desktop site: touch is its main input');
    ok(is(true, IPAD), 'iPad (Safari calls itself a Mac)');
    ok(is(false, IPAD, 5), 'iPad with a trackpad: still touch points on a "Mac"');
    ok(is(true, IPAD_CHROME), 'iPad, Chrome');
    ok(is(true, ANDROID_TAB), 'Android tablet');
    ok(is(true, WIN), 'Windows tablet used by touch');
    ok(!is(false, MAC), 'Mac: the app');
    ok(!is(false, WIN), 'Windows computer: the app');
    ok(!is(false, WIN, 10), 'laptop with a touch screen (main pointer the trackpad): the app');
    eq(getComputedStyle(note).display, 'none', 'hidden');
    html.classList.add('phone');
    try {
      const cs = getComputedStyle(note), r = note.getBoundingClientRect();
      eq(cs.display, 'flex'); eq(cs.position, 'fixed');
      ok(r.width >= innerWidth - 1 && r.height >= innerHeight - 1, 'covers the whole page');
      eq(cs.backgroundColor, 'rgb(253, 245, 230)', 'beige');
      const badge = note.querySelector('.badge'), logo = badge.querySelector('img');
      ok(logo && logo.getAttribute('src') === 'logo/circle-tensorosaurus-logo.svg', 'the circle logo (its own white circle)');
      const b = logo.getBoundingClientRect();
      eq(b.width, 196, '196 px');
      near(b.left + b.width / 2, innerWidth / 2, 1, 'in the middle');
      // the title on an arc around the circle's centre, above it: letter outlines, so it needs no font
      const arc = badge.querySelector('svg.arc'), tp = arc && arc.querySelector('path');
      ok(tp && !arc.querySelector('text'), 'the title as a path, no text');
      eq(getComputedStyle(tp).fill, 'rgb(255, 99, 71)', 'tomato');
      eq((tp.getAttribute('d').match(/M/g) || []).length, 18, 'its 13 letters (O, R twice and A have holes: 18 outlines)');
      const tb = tp.getBoundingClientRect();
      ok(tb.bottom <= b.top + b.height / 2 && tb.top < b.top, 'above the circle');
      near(tb.left + tb.width / 2, b.left + b.width / 2, 3, 'centred over it (the ink of T…S is not quite symmetric)');
      ok(tb.width > b.width && tb.width < b.width + 124, 'curving round it, no wider than the arc');
      ok(tb.top >= 0, 'not cut off at the top');
      eq([...note.querySelectorAll('p')].map(p => p.innerText).join(' '), 'Desktop-friendly only Open on your computer or laptop to start drawing');
      ok(!note.querySelector('button, a'), 'no way past it');
    } finally { html.classList.remove('phone'); }
  });

  test('W A S D add a leg up, left, down, right on each selected tensor; R turns the selection', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
    select(a.id, b.id);
    const dirs = { w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0] };
    for (const [k, v] of Object.entries(dirs)) {
      const before = state.legs.length;
      key(k);
      const made = state.legs.slice(before);
      eq(made.length, 2, `${k}: one leg on each tensor`);
      for (const l of made) { const u = norm(l.end); near(u[0], v[0], 1e-6, `${k} direction`); near(u[1], v[1], 1e-6); }
    }
    select(); const n = state.legs.length; key('w');
    eq(state.legs.length, n, 'nothing selected: no legs');
    select(a.id, b.id); key('r');
    near(a.x, b.x, 1e-6, 'R turns the pair as a whole (now a column)');
    key('R', { shiftKey: true });
    near(a.y, 0, 1e-9); near(b.y, 0, 1e-9, '⇧R turns it back');
  });

  test('right-dragging from a tensor draws a new leg: open where it is dropped, a link when dropped on a tensor', () => {
    settings.snap = true;
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ shape: 'rect', x: 240, y: 0 }); b.h = 336; commit(); refreshAll(); // tall
    const el = id => $(`#scene [data-id="${id}"][data-role="tensor"]`);
    const rdrag = (from, to) => {
      ptr('pointerdown', el(a.id), toClient(from), { button: 2, buttons: 2 });
      ptr('pointermove', svgEl, toClient([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]), { buttons: 2 });
      ptr('pointermove', svgEl, toClient(to), { buttons: 2 });
      ptr('pointerup', svgEl, toClient(to), { button: 2, buttons: 0 });
    };
    const v0 = [view.x, view.y];
    rdrag([0, 0], [70, -95]);
    eq([view.x, view.y], v0, 'no panning');
    eq(state.legs.length, 1, 'one new leg');
    const o = state.legs[0];
    eq([o.a, o.b], [a.id, null], 'an open leg on the tensor');
    eq([a.x + o.aoA[0] + o.end[0], a.y + o.aoA[1] + o.end[1]], [72, -96], 'its free end where it was dropped (snapped)');
    ok(sel.has(o.id) && sel.size === 1, 'and selected');
    undo(); eq(state.legs.length, 0, 'one undo step'); refreshAll();
    rdrag([0, 0], [168, 72]); // 48 pt left of the tall tensor: its outline counts, not a circle round it
    ok(state.legs.length === 1 && !state.legs[0].b, 'dropped beside a tensor: open'); undo(); refreshAll();
    rdrag([0, 0], [240, 6]);
    eq(state.legs.length, 1);
    eq([state.legs[0].a, state.legs[0].b], [a.id, b.id], 'dropped on another tensor: a link');
    // a plain right-click: a leg of the usual length towards the click, that then hangs on the pointer
    const rclick = p => {
      ptr('pointerdown', el(a.id), toClient(p), { button: 2, buttons: 2 });
      ptr('pointerup', svgEl, toClient(p), { button: 2, buttons: 0 });
    };
    const nLinks = state.legs.length;
    rclick([-10, 0]);
    const c = state.legs.find(l => !l.b);
    ok(c, 'a right-click adds an open leg');
    near(norm(c.end)[0], -1, 1e-6, 'pointing to the click (left)'); near(legLen(c), LEG_OUT, 0.5, 'the usual length');
    ok(sel.has(c.id), 'selected');
    ptr('pointermove', svgEl, toClient([-70, 50]), { buttons: 0 });
    ptr('pointermove', svgEl, toClient([-95, 70]), { buttons: 0 });
    eq([a.x + c.aoA[0] + c.end[0], a.y + c.aoA[1] + c.end[1]], [-96, 72], 'its free end follows the pointer, no button held (snapped)');
    ptr('pointerdown', svgEl, toClient([-95, 70]));
    ptr('pointerup', svgEl, toClient([-95, 70]));
    eq([a.x + c.aoA[0] + c.end[0], a.y + c.aoA[1] + c.end[1]], [-96, 72], 'the next click drops it there');
    ptr('pointermove', svgEl, toClient([-200, 200]), { buttons: 0 });
    eq([a.x + c.aoA[0] + c.end[0], a.y + c.aoA[1] + c.end[1]], [-96, 72], 'and it no longer follows');
    ok(sel.has(c.id) && sel.size === 1, 'still selected: no area selection from that click');
    undo(); eq(state.legs.length, nLinks, 'one undo step'); refreshAll();
    // placed onto another tensor: a link
    rclick([10, 0]);
    ptr('pointermove', svgEl, toClient([200, 0]), { buttons: 0 });
    ptr('pointermove', svgEl, toClient([236, 4]), { buttons: 0 });
    ok(svgEl.classList.contains('dropok'), 'over a tensor: shows it can be dropped');
    ptr('pointerdown', svgEl, toClient([236, 4]));
    ptr('pointerup', svgEl, toClient([236, 4]));
    eq(state.legs.filter(l => l.b).length, nLinks + 1, 'the click on a tensor makes a link');
    eq(state.legs.filter(l => !l.b).length, 0, 'no open leg left');
    // Escape takes the hanging leg back
    rclick([0, 10]);
    eq(state.legs.length, nLinks + 2);
    key('Escape');
    eq(state.legs.length, nLinks + 1, 'Escape: no new leg');
    ptr('pointermove', svgEl, toClient([0, 200]), { buttons: 0 });
    eq(drag, null, 'nothing hangs on the pointer any more');
    // the right button on empty canvas still pans
    ptr('pointerdown', svgEl, toClient([600, 600]), { button: 2, buttons: 2 });
    ptr('pointermove', svgEl, toClient([620, 600]).map((v, i) => v + (i ? 0 : 30)), { buttons: 2 });
    ptr('pointerup', svgEl, toClient([620, 600]), { button: 2, buttons: 0 });
    ok(view.x !== v0[0], 'empty canvas: pans');
  });

  test('buttons with a keyboard shortcut show it as a small key cap after their label (leg pad: in the corner)', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
    select(a.id, b.id);
    const tag = s => $(`#right ${s}`).dataset.key;
    eq(tag('[data-action="merge"]'), 'M'); eq(tag('[data-action="connect"]'), 'Space');
    eq(['n', 'w', 's', 'e'].map(d => tag(`.dirbtn[data-dir="${d}"]`)), ['W', 'A', 'S', 'D'], 'leg pad');
    ok(!$('#right [data-action="rotR"]').dataset.key && !$('#right [data-action="rotL"]').dataset.key, 'no keys on the turn buttons');
    const dup = $('#right [data-action="duplicate"]'), del = $('#right [data-action="delete"]');
    ok(!dup.dataset.key && !del.dataset.key, 'Duplicate and Delete: no key cap (no room beside Select network)');
    ok(/\((⌘|Ctrl\+)D\)$/.test(dup.title) && del.title === 'Delete (⌫)', 'their keys are in the tooltip');
    const m = $('#right [data-action="merge"]'), after = getComputedStyle(m, '::after');
    eq(after.content, '"M"', 'the key is drawn');
    eq(after.position, 'static', 'after the label, inside the button');
    eq([after.color, after.backgroundColor], ['rgb(123, 104, 238)', 'rgb(239, 236, 253)'], 'mediumslateblue on pale mediumslateblue');
    eq(after.fontSize, '10px', 'small');
    ok(m.scrollWidth <= Math.ceil(m.getBoundingClientRect().width), 'the button holds it');
    const w = $('#right .dirbtn[data-dir="n"]'), wa = getComputedStyle(w, '::after');
    eq([wa.position, wa.right, wa.bottom], ['absolute', '3px', '3px'], 'arrow buttons: in the bottom right corner');
    eq([wa.color, wa.backgroundColor], ['rgb(123, 104, 238)', 'rgb(239, 236, 253)']);
    const oa = addOpenLeg(a.id, 'e'), ob = addOpenLeg(b.id, 'w');
    select(oa.id, ob.id);
    eq(tag('[data-action="contractTogether"]'), 'Space', 'Connect for two open legs');
    eq(tag('[data-action="level"]'), '↵', 'Level for legs alone: Enter, as the return arrow');
    commit(); select(oa.id, b.id);
    eq(tag('[data-action="contractVia"]'), 'Space', 'Contract via this leg');
    const cv = $('#right [data-action="contractVia"]');
    ok(cv.scrollWidth <= Math.ceil(cv.getBoundingClientRect().width), 'the button holds it');
    key(' ');
    const n = state.legs.find(q => q.b && [q.a, q.b].sort().join() === [a.id, b.id].sort().join());
    ok(n && !legById(oa.id), 'Space: the open leg is now a link to the other tensor');
    eq([...sel], [n.id], 'the link selected');
    undo(); ok(legById(oa.id) && !legById(oa.id).b, 'one undo step');
    select(oa.id, a.id);
    ok(!$('#right [data-action="contractVia"]'), 'not with its own tensor');
    window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ' }));
    const lv = $('#right [data-action="level"]');
    ok(lv.scrollWidth <= Math.ceil(lv.getBoundingClientRect().width), 'the button holds it');
    select(a.id, oa.id);
    eq(tag('[data-action="level"]'), '↵', 'with a tensor too: wherever Level is');
  });

  test('the selection area picks a tensor as soon as it touches its edge', () => {
    const t = addTensor({ x: 0, y: 0 }); select();
    areaSelect([30, -60], [60, -30]);
    ok(!sel.has(t.id), 'an area next to it, not touching: not selected');
    areaSelect([20, -60], [60, -10]);
    ok(sel.has(t.id), 'only its edge inside the area (centre outside): selected');
    select();
    areaSelect([-60, -3], [60, 3]);
    ok(sel.has(t.id), 'a thin band right across it, no corner of either inside the other: selected');
    const s = addTensor({ shape: 'square', x: 300, y: 0, rot: 45 }); select();
    areaSelect([300 + 26, -5], [300 + 40, 5]);
    ok(sel.has(s.id), 'a turned square, touched at its corner');
    const p = addTensor({ shape: 'point', x: 500, y: 0 }); select();
    areaSelect([505, -5], [520, 5]);
    ok(!sel.has(p.id), 'an anchor point is still picked by its point only');
  });

  test('the selection area picks a contract box when it touches the box edge, not just its inside', () => {
    const b = addBox({ shape: 'round', r: 18, pts: [[200, -50], [400, -50], [400, 50], [200, 50]] });
    const t = addTensor({ x: 300, y: 0 }); select();
    areaSelect([240, -30], [270, 30]);
    ok(!sel.has(b.id), 'an area inside the box: not the box');
    areaSelect([280, -30], [320, 30]);
    ok(sel.has(t.id) && !sel.has(b.id), 'picks a tensor inside the box without the box');
    select();
    areaSelect([180, -10], [220, 10]);
    ok(sel.has(b.id), 'an area across its edge: the box');
    select();
    areaSelect([150, -100], [450, 100]);
    ok(sel.has(b.id), 'an area around the whole box: the box');
  });

  test('the selection area picks a leg as soon as one of its handles (an end or the middle) is inside', () => {
    const a = addTensor({ x: 0, y: 0 }), o = addOpenLeg(a.id, 'n');
    const g = legGeom(o); select();
    areaSelect([g.p1[0] - 5, g.p1[1] - 5], [g.p1[0] + 5, g.p1[1] + 5]);
    ok(sel.has(o.id), 'its free end inside: the open leg');
    ok(!sel.has(a.id), 'not its tensor');
    const c = addTensor({ x: 0, y: 300 }), d = addTensor({ x: 300, y: 300 }), l = addLink(c.id, d.id); select();
    const gl = legGeom(l);
    areaSelect([150 - 5, 295], [150 + 5, 305]);
    ok(sel.has(l.id), 'only its middle handle inside: the link');
    areaSelect([100, 295], [110, 305]);
    ok(!sel.has(l.id), 'a bit of the line without a handle: not selected');
    areaSelect([gl.p1[0] - 2, 295], [gl.p1[0] + 10, 305]);
    ok(sel.has(l.id), 'one end (on a tensor edge) inside: the link');
    l.bend = 40; const m = geomAt(legGeom(l), 0.5).p; select();
    areaSelect([m[0] - 5, m[1] - 5], [m[0] + 5, m[1] + 5]);
    ok(sel.has(l.id), 'a bent link: its middle handle, off the straight line');
  });

  test('a selection gets a box with eight resize handles and four rotate corners', () => {
    const t = addTensor({ x: 0, y: 0 }); select(t.id);
    eq($$('#overlay .handle').length, 8, 'handles');
    eq($$('#overlay .rotzone').length, 4, 'rotate corners');
    ok($('#overlay .selbox'), 'frame');
    eq(css($('#overlay .selbox'), 'stroke'), 'rgb(123, 104, 238)', 'frame in mediumslateblue');
    eq(css(handle('se'), 'fill'), 'rgb(255, 255, 255)', 'white handles');
    near(handle('se').getBoundingClientRect().width, HANDLE_PX, 0.6, 'handles keep their screen size');
    const nw = center(handle('nw')), want = toClient([-24, -24]);
    near(nw[0], want[0], 0.6); near(nw[1], want[1], 0.6, 'box sits on the tensor outline');
    eq(css(handle('se'), 'cursor'), 'nwse-resize'); eq(css(handle('ne'), 'cursor'), 'nesw-resize');
    eq(css(handle('e'), 'cursor'), 'ew-resize'); eq(css(handle('n'), 'cursor'), 'ns-resize');
    ok(/url\(/.test(css(rotzone('ne'), 'cursor')), 'rotate corners show a rotate arrow');
    const rz = rotzone('se').getBoundingClientRect(), hs = handle('se').getBoundingClientRect();
    ok(rz.right > hs.right && rz.bottom > hs.bottom, 'rotate area lies just outside the corner');
    zoomCenter(2);
    near(handle('se').getBoundingClientRect().width, HANDLE_PX, 0.6, 'same size after zooming');
    const b = addTensor({ x: 96, y: 0 }), l = addLink(t.id, b.id); select(l.id);
    eq($$('#overlay .handle').length, 0, 'a link alone has no box');
    select();
    eq($('#overlay').innerHTML, '', 'nothing selected, no box');
  });

  test('dragging a corner resizes from the opposite corner, in one undo step', () => {
    const t = addTensor({ x: 0, y: 0 }); commit(); select(t.id);
    dragHandle('se', [24, 12]);
    near(t.w, 72, 0.01); near(t.h, 60, 0.01);
    near(t.x, 12, 0.01); near(t.y, 6, 0.01, 'opposite corner stays put');
    undo();
    eq([tensorById(t.id).w, tensorById(t.id).h, tensorById(t.id).x], [48, 48, 0], 'undo restores');
  });

  test('edge handles stretch one way; Shift keeps proportions; Alt resizes about the centre', () => {
    const t = addTensor({ x: 0, y: 0 }); select(t.id);
    dragHandle('e', [24, 10]);
    near(t.w, 72, 0.01); near(t.h, 48, 0.01, 'height unchanged'); near(t.x, 12, 0.01);
    select(t.id); dragHandle('se', [24, 0], { shiftKey: true });
    near(t.w / t.h, 72 / 48, 0.001, 'Shift keeps the aspect');
    const t2 = addTensor({ x: 200, y: 0 }); select(t2.id);
    dragHandle('e', [24, 0], { shiftKey: true });
    near(t2.w, 72, 0.01); near(t2.h, 72, 0.01, 'Shift on an edge grows both sides'); near(t2.y, 0, 0.01, 'about the middle');
    const t3 = addTensor({ x: 400, y: 0 }); select(t3.id);
    dragHandle('e', [12, 0], { altKey: true });
    near(t3.w, 72, 0.01); near(t3.x, 400, 0.01, 'Alt keeps the centre');
    select(t3.id); dragHandle('se', [-300, -300]);
    ok(t3.w >= MIN_SIDE - 1e-6 && t3.h >= MIN_SIDE - 1e-6 && t3.w < 10, 'cannot shrink to nothing or flip');
  });

  test('resize snaps the dragged handle to the grid', () => {
    settings.snap = true;
    const t = addTensor({ x: 0, y: 0 }); select(t.id);
    dragHandle('se', [17, 17]);
    near(t.w, 60, 0.01); near(t.h, 60, 0.01, 'corner landed on a half-grid point');
  });

  test('a turned tensor has a turned box and resizes along its own axes', () => {
    const t = addTensor({ shape: 'rect', x: 0, y: 0, rot: 30 }); select(t.id);
    ok(/rotate\(30 /.test(handle('e').getAttribute('transform')), 'handles turned with the tensor');
    const w0 = t.w, h0 = t.h;
    dragHandle('e', rotVec([24, 0], 30));
    near(t.w, w0 + 24, 0.05); near(t.h, h0, 0.05); eq(t.rot, 30);
  });

  test('resizing several objects spreads them out and stretches the legs with them; ', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 });
    const l = addLink(a.id, b.id), o = addOpenLeg(a.id, 'n');
    const x = addText({ x: 48, y: 96, text: 'hi' });
    const aoA = l.aoA.slice(), endY = freeEnd(o)[1];
    select(a.id, b.id, l.id, o.id, x.id);
    const left = toWorldPt(center(handle('w')))[0], right = toWorldPt(center(handle('e')))[0];
    near(left, -24, 0.6); near(right, 120, 0.6, 'box around both tensors');
    const size0 = x.size;
    dragHandle('e', [right - left, 0]);
    near(a.x, 24, 0.5); near(b.x, 216, 0.5, 'positions doubled from the left edge');
    near(a.w, 96, 0.5); near(a.h, 48, 0.5);
    near(l.aoA[0], aoA[0] * 2, 0.5, 'link attaches on the stretched outline');
    near(freeEnd(o)[1], endY, 0.5, 'selected open leg keeps its free end height');
    near(x.x, -24 + 2 * 72, 0.5, 'text moves with the box');
    near(x.size, size0 * 2, 0.2, 'text grows along');
    eq([a.label.size, o.label.size], [FONT_SIZE, LEG_FONT_SIZE], 'tensor and leg labels keep their size');
  });

  test('dragging past a corner rotates; Shift snaps to 15° steps', () => {
    const t = addTensor({ shape: 'square', x: 0, y: 0 }), o = addOpenLeg(t.id, 'e'); commit();
    const ao = o.aoA.slice();
    select(t.id);
    dragTurn('se', [0, 0], 37);
    near(t.rot, 37, 0.6, 'free rotation');
    near(o.aoA[0], rotVec(ao, t.rot)[0], 0.01, 'legs turn with the tensor');
    select(t.id); dragTurn('se', [0, 0], 10, { shiftKey: true });
    eq(t.rot, 45, 'snapped to 45 (=37+10 rounded to 15)');
    near(t.x, 0, 1e-6); near(t.y, 0, 1e-6, 'single tensor turns in place');
    undo(); near(tensorById(t.id).rot, 37, 0.6, 'undo is one step');
  });

  test('a turned group rotates about the middle of its box', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 });
    select(a.id, b.id);
    dragTurn('se', [48, 0], 88, { shiftKey: true });
    near(a.x, 48, 0.01); near(a.y, -48, 0.01); near(b.x, 48, 0.01); near(b.y, 48, 0.01);
    eq([a.rot, b.rot], [90, 90]);
  });

  test('texts turn too: scene, halo, panel, SVG and PDF', async () => {
    const x = addText({ x: 0, y: 0, text: 'abc' }); select(x.id);
    dragTurn('ne', [0, 0], 92, { shiftKey: true });
    eq(x.rot, 90);
    ok(/rotate\(90 /.test($(`#scene text[data-id="${x.id}"]`).getAttribute('transform')), 'drawn turned');
    ok(/rotate\(90/.test($('#halo rect').getAttribute('transform')), 'halo turned');
    ok(/rotate\(90/.test(handle('e').getAttribute('transform')), 'box turned with the text');
    eq(+$('#right [data-prop="xrot"]').value, 90, 'angle shown in the Text panel');
    const inp = $('#right [data-prop="xrot"]'); inp.value = 30; inp.dispatchEvent(new Event('change', { bubbles: true }));
    eq(textById(x.id).rot, 30, 'and can be typed');
    ok(/rotate\(30 /.test(prepareExport().body), 'SVG export keeps the angle');
    await exportPDF();
    eq(downloads.length, 1, 'PDF still written');
  });

  test('draggable objects show a hand, closed while dragging', () => {
    const a = addTensor({ x: 0, y: 0, label: { text: 'A' } }), b = addTensor({ x: 96, y: 0 });
    addLink(a.id, b.id, { label: { text: 'χ' } }); addOpenLeg(a.id, 'n');
    addText({ x: 0, y: 100, text: 'hi' }); addTensor({ shape: 'point', x: 50, y: 50 });
    refreshAll();
    for (const s of ['path[data-role=tensor]', 'text[data-role=tlabel]', 'text[data-role=llabel]', 'text[data-role=text]', '.hit', '.endhit', '.anchor']) {
      const el = $('#scene ' + s); ok(el, s);
      eq(css(el, 'cursor'), 'grab', `hand over ${s}`);
    }
    const el = $(`#scene path[data-id="${b.id}"]`), c = center(el);
    ptr('pointerdown', el, c);
    eq(css(el, 'cursor'), 'grabbing', 'closed hand while holding');
    ptr('pointerup', svgEl, c);
    eq(css($(`#scene path[data-id="${b.id}"]`), 'cursor'), 'grab', 'open again after');
  });

  /* ======================================================================
     Legs: edge anchors, handles, level and straighten
     ====================================================================== */
  const legHandle = (l, lh) => $(`#overlay .leghandle[data-lid="${l.id}"][data-lh="${lh}"]`);
  const dragLegHandle = (l, lh, to) => { const el = legHandle(l, lh); canvasDrag(el, center(el), toClient(to)); };
  /* sideways offset of a link's middle from the line between its tensors' centres */
  const laneOf = (l, a, b) => {
    const len = Math.hypot(b.x - a.x, b.y - a.y), n = [-(b.y - a.y) / len, (b.x - a.x) / len];
    const p = geomAt(legGeom(l), 0.5).p;
    return (p[0] - (a.x + b.x) / 2) * n[0] + (p[1] - (a.y + b.y) / 2) * n[1];
  };

  test('legs start on the tensor edge, not in the middle', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ shape: 'square', x: 144, y: 0 });
    const l = addLink(a.id, b.id), o = addOpenLeg(a.id, 'n');
    refreshAll();
    let g = legGeom(l);
    near(g.p0[0], 24, 0.3); near(g.p0[1], 0, 0.01, 'leaves the circle at its edge');
    near(g.p1[0], 144 - 24, 0.3, 'arrives at the square edge');
    const go = legGeom(o);
    near(go.p0[1], -24, 0.3, 'open leg leaves from the top edge'); near(go.p1[1], -(24 + LEG_OUT), 0.01, 'free end unchanged');
    // default sizes: a shape centred on a snap point has its edges, and its new legs' free ends, on snap points too
    for (const k of ['circle', 'square', 'rect', 'triangle']) {
      const s = getShapeDef(k);
      ok(s.w / 2 % SNAP === 0 && s.h / 2 % SNAP === 0, `${k}: ${s.w} × ${s.h}`);
      const q = addTensor({ shape: k, x: 480, y: 480 }), e = legGeom(addOpenLeg(q.id, 's')).p1;
      near(e[1], snapV(e[1]), 0.01, `${k}: a new leg ends on a snap point`);
    }
    const d = $(`#scene path[data-id="${l.id}"]`).getAttribute('d');
    near(+d.match(/^M([-\d.]+)/)[1], 24, 0.3, 'drawn from the edge');
    b.x = 0; b.y = 144;
    g = legGeom(l);
    near(g.p0[0], 0, 0.01); near(g.p0[1], 24, 0.3, 'follows when the other tensor moves');
    const c = addTensor({ shape: 'rect', x: 300, y: 0, rot: 30 }), lc = addLink(a.id, c.id, { bend: 30 });
    const gc = legGeom(lc);
    near(outlineDepth(a, gc.p0), 0, 0.3, 'bent link leaves the circle at its edge');
    near(outlineDepth(c, gc.p1), 0, 0.3, 'and reaches the turned rectangle at its edge');
  });

  test('a selected leg shows three handles: both edge ends and the middle; 2+ legs also get a box that reshapes them all', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 }), p = addTensor({ shape: 'point', x: 0, y: 144 });
    const l = addLink(a.id, b.id), o = addOpenLeg(a.id, 'n'), lp = addLink(a.id, p.id);
    select(l.id);
    eq($$('#overlay .leghandle').map(e => e.dataset.lh).sort(), ['a', 'b', 'mid']);
    const g = legGeom(l), ca = center(legHandle(l, 'a')), want = toClient(g.p0);
    near(ca[0], want[0], 0.6); near(ca[1], want[1], 0.6, 'edge handle on the tensor edge');
    const cm = center(legHandle(l, 'mid')), wm = toClient([72, 0]);
    near(cm[0], wm[0], 0.6, 'middle handle in the middle');
    eq(css(legHandle(l, 'a'), 'fill'), 'rgb(255, 255, 255)'); eq(css(legHandle(l, 'a'), 'stroke'), 'rgb(123, 104, 238)');
    eq(css(legHandle(l, 'a'), 'cursor'), 'grab');
    select(o.id);
    eq($$('#overlay .leghandle').map(e => e.dataset.lh).sort(), ['a', 'end', 'mid'], 'open leg: edge, middle, free end');
    select(lp.id);
    eq($$('#overlay .leghandle').map(e => e.dataset.lh).sort(), ['a', 'mid'], 'no edge handle on an anchor point');
    ok(!handle('s'), 'one leg: no box');
    // legs alone, 2+: a box round them, their own handles kept (drawn over it)
    settings.snap = false;
    const ts = [0, 96, 192].map(x => addTensor({ x, y: -240 })), os = ts.map(t => addOpenLeg(t.id, 's')), k = addLink(ts[0].id, ts[1].id);
    commit(); select(...os.map(q => q.id));
    eq($$('#overlay .handle').length, 8, 'a box with eight resize handles'); eq($$('#overlay .rotzone').length, 4, 'and four rotate corners');
    eq($$('#overlay .leghandle').length, 9, 'each leg keeps its three handles');
    eq(document.elementFromPoint(...center(legHandle(os[0], 'end'))), legHandle(os[0], 'end'), 'a free end away from the box handles is still its own handle');
    const all = $$('#overlay > *'), lastLeg = all.indexOf(legHandle(os[2], 'end'));
    ok($$('#overlay .handle, #overlay .rotzone').every(e => all.indexOf(e) > lastLeg), 'the box handles are drawn over the legs\' handles');
    eq(document.elementFromPoint(...center(handle('s'))), handle('s'), 'where they meet, the box handle is on top');
    const at = os.map(q => legGeom(q)), steps = undoHistory.past.length;
    // stretched down: the ends on the tensors stay, the free ends go down together, the legs stay straight
    dragHandle('s', [0, 24]);
    os.forEach((q, i) => {
      const q2 = legGeom(q);
      near(q2.p0[0], at[i].p0[0], 0.01); near(q2.p0[1], at[i].p0[1], 0.01, 'end on the tensor stays');
      near(q2.p1[0], at[i].p1[0], 0.01, 'free end straight down');
      ok(q2.p1[1] > at[i].p1[1] + 15, `longer (${r2(at[i].p1[1])} → ${r2(q2.p1[1])})`);
      near(q2.p1[1], legGeom(os[0]).p1[1], 0.01, 'all alike');
      for (const c of legHandlePoints(q2)) near(c[0], q2.p0[0], 0.01, 'still straight');
    });
    eq(undoHistory.past.length, steps + 1, 'one undo step');
    undo(); os.forEach((q, i) => near(legGeom(legById(q.id)).p1[1], at[i].p1[1], 0.01, 'undone'));
    // turned: the free ends swing about the box's middle, the ends on the tensors stay
    os.forEach((q, i) => { os[i] = legById(q.id); }); select(...os.map(q => q.id));
    const F = selectionFrame();
    ok(F.legsOnly, 'the box is a legs box');
    dragTurn('se', F.c, 20);
    os.forEach((q, i) => {
      const q2 = legGeom(q), v = rotVec([at[i].p1[0] - F.c[0], at[i].p1[1] - F.c[1]], 20);
      near(q2.p0[0], at[i].p0[0], 0.01); near(q2.p0[1], at[i].p0[1], 0.01, 'end on the tensor stays');
      near(q2.p1[0], F.c[0] + v[0], 0.5); near(q2.p1[1], F.c[1] + v[1], 0.5, 'free end turned about the box');
    });
    // a link with them: its ends stay on its tensors, its curve takes the box's stretch
    undo(); select(os[0].id, k.id);
    const kg = legGeom(legById(k.id));
    dragHandle('n', [0, -24]);
    const kn = legGeom(legById(k.id));
    near(kn.p0[0], kg.p0[0], 0.01); near(kn.p1[0], kg.p1[0], 0.01, 'link ends stay');
    near(kn.p0[1], kg.p0[1], 0.01, 'on their tensors');
    ok(kn.k && legHandlePoints(kn).every(c => c[1] < kg.p0[1] - 5), 'its curve handles go up with the box: it bulges up');
  });

  test('dragging an edge handle slides the leg around the tensor edge', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
    const l = addLink(a.id, b.id), o = addOpenLeg(a.id, 'e', { len: 60 });
    commit();
    select(l.id);
    dragLegHandle(l, 'a', [0, -80]);
    near(l.aoA[0], 0, 0.3); near(l.aoA[1], -24, 0.3, 'pinned at the top of the circle');
    near(legGeom(l).p0[1], -24, 0.3);
    eq(l.aoB, [0, 0], 'other end untouched');
    a.w = a.h = 30;
    near(outlineDepth(a, legGeom(l).p0), 0, 0.3, 'stays on the edge when the tensor shrinks');
    a.w = a.h = 48; select(l.id);
    dragLegHandle(l, 'a', [100, 2]);
    eq(l.aoA, [0, 0], 'let go near its usual spot: follows the tensors again');
    select(o.id);
    const free = legGeom(o).p1.slice();
    dragLegHandle(o, 'a', [0, 80]);
    near(legGeom(o).p0[1], 24, 0.3, 'open leg now leaves from the bottom');
    near(legGeom(o).p1[0], free[0], 0.01); near(legGeom(o).p1[1], free[1], 0.01, 'its free end stays put');
    undo();
    eq(legById(o.id).aoA, [0, 0], 'one undo step');
  });

  test('with snapping, a leg end slides along a straight side in grid steps, right up to its corners', () => {
    settings.snap = true;
    const c = addTensor({ x: 0, y: -96 }), r = addTensor({ x: 200, y: 0, shape: 'rect', w: 48, h: 240 });
    const l = addLink(c.id, r.id);
    commit(); select(l.id);
    const sides = tensorSides(r);
    eq(sides.length, 4, 'a rectangle has four straight sides');
    ok(tensorSides(c).length === 0, 'a circle none');
    dragLegHandle(l, 'b', [170, -61]);
    let p = legGeom(l).p1;
    near(p[0], 176, 0.3); near(p[1], -60, 0.3, 'on the left side, on the grid line nearest the pointer (15° steps could not)');
    dragLegHandle(l, 'b', [170, -95]);
    p = legGeom(l).p1;
    near(p[1], -96, 0.3, 'further up: level with the circle, a horizontal link');
    near(legGeom(l).p0[1], -96, 1, 'the circle end is level too');
    for (const q of [[172, -112], [172, -118], [178, -116]]) { // beside the straight part's end, and on the rounded corner
      dragLegHandle(l, 'b', q);
      p = legGeom(l).p1;
      const sd = sideAt(r, p);
      ok(sd && Math.abs(sd.n[0] + 1) < 1e-6, 'still on the left side');
      near(p[1], -108, 0.3, 'at its top grid step, not back down where 15° steps go');
    }
    dragLegHandle(l, 'b', [200, -150]);
    near(legGeom(l).p1[1], -120, 0.3, 'over the top: the top side');
    // a circle still turns in 15° steps
    dragLegHandle(l, 'a', [-10, -96 - 40]);
    near(angleOf([legGeom(l).p0[0] - c.x, legGeom(l).p0[1] - c.y]), -105, 0.5, 'circle: 15° steps (-104° to -105°)');
  });

  test('Level: a link meeting a straight side leaves it at a right angle (the MPO-like case)', () => {
    settings.snap = true;
    // a circle between two tall rectangles, level with their upper parts (as in the screenshot)
    const L1 = addTensor({ x: -150, y: 0, shape: 'rect', w: 48, h: 240 }), R1 = addTensor({ x: 150, y: 0, shape: 'rect', w: 48, h: 240 });
    const c = addTensor({ x: 0, y: -84 });
    const l1 = addLink(L1.id, c.id), l2 = addLink(c.id, R1.id);
    commit();
    ok(Math.abs(legGeom(l1).p0[1] - legGeom(l1).p1[1]) > 5, 'before: aimed at the centres, slanted');
    levelLegs([l1.id, l2.id]);
    for (const l of [l1, l2]) {
      const g = legGeom(l);
      near(g.p0[1], -84, 0.01); near(g.p1[1], -84, 0.01, 'horizontal, level with the circle');
    }
    near(legGeom(l1).p0[0], -126, 0.01, 'out of the left rectangle\'s right side');
    near(legGeom(l2).p1[0], 126, 0.01, 'into the right rectangle\'s left side');
    near(legGeom(l2).p0[0], 24, 0.01, 'and straight out of the circle');
    // two links between the same pair: side by side, both straight across
    const l3 = addLink(c.id, R1.id);
    levelLegs([l2.id, l3.id]);
    const y2 = legGeom(l2).p1[1], y3 = legGeom(l3).p1[1];
    near(Math.abs(y2 - y3), LANE_GAP, 0.01, 'LANE_GAP apart');
    for (const l of [l2, l3]) { const g = legGeom(l); near(g.p0[1], g.p1[1], 0.01, 'each horizontal'); }
    // the circle beyond the end of the side (above and to the left of the rectangle): out of its rounded corner,
    // towards the circle's centre (a corner counts as square to any direction between its two sides)
    state.legs = state.legs.filter(l => l !== l3);
    c.y = -200; levelLegs([l2.id]);
    const g = legGeom(l2);
    ok(!sideAt(R1, g.p1, 0.5), 'not on a straight side: on the corner');
    ok(g.p1[0] < 136 && g.p1[1] < -110, 'the top-left one: ' + g.p1.map(v => v.toFixed(1)));
    const d = norm([g.p0[0] - g.p1[0], g.p0[1] - g.p1[1]]), toC = norm([c.x - g.p1[0], c.y - g.p1[1]]);
    near(d[0], toC[0], 1e-6); near(d[1], toC[1], 1e-6, 'straight at the circle\'s centre');
  });

  test('Level: a triangle\'s tip counts as square to a side in front of it (an isometry into an MPO tensor)', () => {
    settings.snap = true;
    const tri = addTensor({ x: 0, y: 96, shape: 'triangle' }), r = addTensor({ x: 132, y: 0, shape: 'rect', w: 48, h: 240 });
    const l = addLink(tri.id, r.id);
    commit();
    ok(Math.abs(legGeom(l).p0[1] - legGeom(l).p1[1]) > 5, 'before: aimed at the centres, slanted');
    levelLegs([l.id]);
    const g = legGeom(l);
    near(g.p0[1], 96, 0.01); near(g.p1[1], 96, 0.01, 'horizontal, level with the tip');
    near(g.p0[0], 23, 1, 'out of the (slightly rounded) tip');
    near(g.p1[0], 108, 0.01, 'into the rectangle\'s left side');
    // Connect does the same
    state.legs = []; connectChain([tri.id, r.id]);
    near(legGeom(state.legs[0]).p1[1], 96, 0.01, 'Connect: horizontal at once');
  });

  test('Level: two facing straight sides that overlap get a link straight across', () => {
    settings.snap = true;
    const a = addTensor({ x: 0, y: 0, shape: 'rect', w: 48, h: 120 }), b = addTensor({ x: 144, y: 36, shape: 'rect', w: 48, h: 120 });
    const l = addLink(a.id, b.id);
    commit(); levelLegs([l.id]);
    const g = legGeom(l);
    near(g.p0[1], g.p1[1], 0.01, 'horizontal');
    near(g.p0[0], 24, 0.01); near(g.p1[0], 120, 0.01, 'between the facing sides');
    eq(g.p0[1] % SNAP, 0, 'on the grid');
    ok(g.p0[1] >= -60 + 48 * 0.22 && g.p0[1] <= 96 - 48 * 0.22, 'where both sides are');
    // rectangles that do not overlap: no straight line across, so corner to corner (each square to its corner)
    b.y = 300; levelLegs([l.id]);
    const gc = legGeom(l);
    ok(!sideAt(a, gc.p0, 0.5) && !sideAt(b, gc.p1, 0.5), 'from a corner to a corner');
    ok(gc.p0[0] > 12 && gc.p0[1] > 48 && gc.p1[0] < 132 && gc.p1[1] < 252, 'the facing ones (a\'s bottom right, b\'s top left)');
    // two circles: the centre line, as before
    const p = addTensor({ x: 0, y: 400 }), q = addTensor({ x: 100, y: 430 }), m = addLink(p.id, q.id);
    levelLegs([m.id]);
    eq([m.aoA, m.aoB], [[0, 0], [0, 0]], 'circles: centre to centre');
  });

  test('Level: open legs on a straight side go straight out where they are, on the grid, kept apart; diagonals stay', () => {
    settings.snap = true;
    const r = addTensor({ x: 0, y: 0, shape: 'rect', w: 48, h: 240 });
    const o1 = addOpenLeg(r.id, norm([1, -0.2])), o2 = addOpenLeg(r.id, [1, 0]), o3 = addOpenLeg(r.id, norm([1, 0.05]));
    o1.aoA = [0, -90]; o2.aoA = [0, 33]; o3.aoA = [0, 39]; // leaving the right side at three heights, two close together
    const sq = addTensor({ x: 200, y: 0, shape: 'square' }), dg = addOpenLeg(sq.id, 'ne');
    commit();
    levelLegs([o1.id, o2.id, o3.id, dg.id]);
    const ys = [o1, o2, o3].map(o => { const g = legGeom(o); near(g.p0[1], g.p1[1], 0.01, 'horizontal'); near(g.p0[0], 24, 0.01, 'from the right side'); return g.p0[1]; });
    near(legGeom(o1).p1[0] - 24, LEG_OUT, 0.01, 'the usual length');
    ok(ys.every(y => Math.abs(y % SNAP) < 1e-6), 'on the grid: ' + ys.map(y => y.toFixed(1)));
    ok(Math.abs(ys[0] - (-108)) < 13, 'the top one stays up there: ' + ys[0]);
    ok(Math.abs(ys[1] - ys[2]) >= LANE_GAP - 1e-6, 'the two close ones kept apart');
    const d = norm(legGeom(dg).p1.map((v, i) => v - legGeom(dg).p0[i]));
    near(Math.abs(d[0]), Math.SQRT1_2, 1e-6); near(Math.abs(d[1]), Math.SQRT1_2, 1e-6, 'the diagonal leg on the square stays diagonal');
  });

  test('Connect puts a new link straight out of a side it meets; a right-drag leg runs from where it was pressed', () => {
    settings.snap = true;
    const c = addTensor({ x: 0, y: -84 }), r = addTensor({ x: 150, y: 0, shape: 'rect', w: 48, h: 240 });
    commit(); refreshAll();
    sel.clear(); sel.add(c.id); sel.add(r.id);
    connectChain([c.id, r.id]);
    const l = state.legs[0], g = legGeom(l);
    near(g.p0[1], -84, 0.01); near(g.p1[1], -84, 0.01, 'horizontal at once');
    state.legs = []; commit(); refreshAll();
    const el = $(`#scene [data-id="${r.id}"][data-role="tensor"]`);
    const from = [160, 61], to = [240, 63];
    ptr('pointerdown', el, toClient(from), { button: 2, buttons: 2 });
    ptr('pointermove', svgEl, toClient([200, 62]), { buttons: 2 });
    ptr('pointermove', svgEl, toClient(to), { buttons: 2 });
    ptr('pointerup', svgEl, toClient(to), { button: 2, buttons: 0 });
    const o = state.legs.find(x => !x.b), go = legGeom(o);
    near(go.p0[1], 60, 0.01); near(go.p1[1], 60, 0.01, 'from where it was pressed (snapped) to the drop: horizontal, not aimed at the centre');
    near(go.p1[0], 240, 0.01, 'ending where it was dropped');
  });

  test('dragging the middle handle moves the middle freely (any direction), open legs and links too', () => {
    settings.snap = false;
    const a = addTensor({ x: 0, y: 0 }), o = addOpenLeg(a.id, 'e', { len: 120 });
    select(o.id);
    const m = geomAt(legGeom(o), 0.5).p, end0 = legGeom(o).p1.slice();
    dragLegHandle(o, 'mid', [m[0], m[1] + 20]);
    let p = geomAt(legGeom(o), 0.5).p;
    near(p[0], m[0], 0.1); near(p[1], m[1] + 20, 0.1, 'the middle went down 20');
    ok(o.hk && legGeom(o).k, 'drawn as a curve with handles');
    dragLegHandle(o, 'mid', [m[0] + 25, m[1] + 20]);
    p = geomAt(legGeom(o), 0.5).p;
    near(p[0], m[0] + 25, 0.1); near(p[1], m[1] + 20, 0.1, 'and sideways too: not only across the leg');
    near(legGeom(o).p1[0], end0[0], 1e-6); near(legGeom(o).p1[1], end0[1], 1e-6, 'the free end stays');
    ok($('#right [data-action="straighten"]'), 'Straighten offered');
    clickRight('straighten');
    ok(!o.bend && !o.tan && !o.hk, 'straight again');
    // a link: its middle goes where it is dragged, its ends stay on their tensors
    const b = addTensor({ x: 192, y: 0 }), l = addLink(a.id, b.id);
    select(l.id);
    dragLegHandle(l, 'mid', [70, -40]);
    p = geomAt(legGeom(l), 0.5).p;
    near(p[0], 70, 0.1); near(p[1], -40, 0.1, 'link middle where dropped');
    const g = legGeom(l);
    near(Math.hypot(g.p0[0] - a.x, g.p0[1] - a.y), 24, 0.5); near(Math.hypot(g.p1[0] - b.x, g.p1[1] - b.y), 24, 0.5, 'ends on the edges');
  });

  test('dragging the middle handle leaves both ends where they are on their tensors', () => {
    settings.snap = false;
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 240, y: 48, shape: 'rect', w: 48, h: 144 });
    const l = addLink(a.id, b.id), o = addOpenLeg(a.id, 's');
    commit(); refreshAll();
    for (const [leg, to] of [[l, [100, -60]], [l, [140, 90]], [o, [40, 70]]]) {
      select(leg.id);
      const g0 = legGeom(legById(leg.id));
      dragLegHandle(legById(leg.id), 'mid', to);
      const g = legGeom(legById(leg.id)), mid = geomAt(g, 0.5).p;
      near(mid[0], to[0], 0.1); near(mid[1], to[1], 0.1, 'the middle where it was dragged');
      near(g.p0[0], g0.p0[0], 1e-6); near(g.p0[1], g0.p0[1], 1e-6, 'the first end stays on its edge');
      near(g.p1[0], g0.p1[0], 1e-6); near(g.p1[1], g0.p1[1], 1e-6, 'the other end stays too');
    }
  });

  test('enlarging a tensor keeps its open legs their length, outside its edge (handles and Size)', () => {
    settings.snap = false;
    const t = addTensor({ x: 0, y: 0 }), legs = ['n', 'e', 'se'].map(d => addOpenLeg(t.id, d));
    const r = addTensor({ x: 300, y: 0, shape: 'rect', w: 48, h: 96 }), rl = addOpenLeg(r.id, 's');
    commit(); refreshAll();
    const len = l => { const g = legGeom(legById(l.id)); return Math.hypot(g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]); };
    const dir = l => norm(legById(l.id).end);
    const before = legs.map(len), dirs = legs.map(dir);
    select(t.id); dragHandle('se', [48, 48]);
    ok(tensorById(t.id).w > 90, 'the tensor got bigger');
    legs.forEach((l, i) => {
      near(len(l), before[i], 0.5, 'the leg as long as before');
      near(dir(l)[0], dirs[i][0], 1e-6); near(dir(l)[1], dirs[i][1], 1e-6, 'pointing the same way');
      ok(outlineDepth(tensorById(t.id), legGeom(legById(l.id)).p1) < -before[i] + 1, 'its end outside the tensor');
    });
    undo(); near(tensorById(t.id).w, 48, 1e-9, 'one undo step');
    // a selected open leg still stretches with the selection
    select(t.id, legs[1].id); const end0 = legGeom(legById(legs[1].id)).p1; dragHandle('e', [60, 0]);
    ok(legGeom(legById(legs[1].id)).p1[0] > end0[0] + 40, 'a selected leg stretches with the selection');
    undo();
    // the Size fields too
    select(r.id); const r0 = len(rl);
    const f = $('#right input[data-prop="h"]'); f.value = 200; f.dispatchEvent(new Event('input', { bubbles: true }));
    eq(tensorById(r.id).h, 200);
    near(len(rl), r0, 0.5, 'Size: the leg keeps its length');
    ok(legGeom(legById(rl.id)).p1[1] > 100, 'below the taller rectangle');
  });

  test('touchpad pinch (a wheel event with Ctrl) zooms about the pointer; nothing covers the board', () => {
    addTensor({ x: 0, y: 0 }); refreshAll();
    const r = svgEl.getBoundingClientRect(), c = [r.left + r.width / 2, r.top + r.height / 2];
    const top = document.elementFromPoint(...c);
    ok(top && svgEl.contains(top), 'the board is what is under the pointer (' + (top && (top.id || top.tagName)) + ')');
    const v0 = { ...view }, under = toWorld({ clientX: c[0] + 40, clientY: c[1] - 30 });
    const pinch = dy => top.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, ctrlKey: true, clientX: c[0] + 40, clientY: c[1] - 30, bubbles: true, cancelable: true }));
    try {
      pinch(-20);
      ok(view.k > v0.k * 1.1, 'pinching out zooms in');
      const now = toWorld({ clientX: c[0] + 40, clientY: c[1] - 30 });
      near(now[0], under[0], 0.5); near(now[1], under[1], 0.5, 'about the pointer');
      pinch(40);
      ok(view.k < v0.k, 'pinching in zooms out');
    } finally { Object.assign(view, v0); applyView(); } // the next tests expect the usual view
  });

  test('a pinch that starts over a selection handle keeps zooming (the handle stays in the page); over the zoom buttons too', () => {
    const t1 = addTensor({ x: 0, y: 0 }), t2 = addTensor({ x: 120, y: 0 });
    sel.clear(); sel.add(t1.id); sel.add(t2.id); refreshAll();
    const v0 = { ...view };
    try {
      for (const cls of ['rotzone', 'handle']) {
        const z = overlayEl.querySelector('.' + cls); ok(z, 'the selection has a ' + cls);
        const b = z.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
        const el = document.elementFromPoint(x, y);
        // a gesture keeps its first target: every event goes to the same element, as Chrome and Firefox do
        const ks = [];
        for (let i = 0; i < 3; i++) { el.dispatchEvent(new WheelEvent('wheel', { deltaY: -8, ctrlKey: true, clientX: x, clientY: y, bubbles: true, cancelable: true })); ks.push(view.k); }
        ok(el.isConnected, 'the element under the pointer (' + el.getAttribute('class') + ') is still in the page');
        ok(ks[1] > ks[0] && ks[2] > ks[1], cls + ': every step of the pinch zooms ' + JSON.stringify(ks));
        Object.assign(view, v0); applyView();
      }
      const zb = document.getElementById('zoomPct').getBoundingClientRect(), zx = zb.left + zb.width / 2, zy = zb.top + zb.height / 2;
      const ev = new WheelEvent('wheel', { deltaY: -8, ctrlKey: true, clientX: zx, clientY: zy, bubbles: true, cancelable: true });
      document.elementFromPoint(zx, zy).dispatchEvent(ev);
      ok(view.k > v0.k && ev.defaultPrevented, 'a pinch over the zoom buttons zooms the board, not the page');
    } finally { Object.assign(view, v0); applyView(); }
  });

  test('Level makes legs straight and puts them side by side', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
    const ls = [addLink(a.id, b.id), addLink(a.id, b.id), addLink(a.id, b.id)];
    eq(ls.map(l => l.bend), [0, 16, -16], 'extra links start out curved');
    const o1 = addOpenLeg(a.id, 'n'), o2 = addOpenLeg(a.id, [0.2, -1]);
    const o3 = addOpenLeg(b.id, [1, 0.3]);  // a bit off east
    const o4 = addOpenLeg(a.id, [1, 0.15]); // roughly east, where the links to b already go
    select(...ls.map(l => l.id), o1.id, o2.id, o3.id, o4.id);
    ok($('#right [data-action="level"]'), 'Level is under Selection');
    clickRight('level');
    eq(ls.map(l => l.bend), [0, 0, 0], 'links straight');
    eq(ls.map(l => Math.round(laneOf(l, a, b))).sort((x, y) => x - y), [-LANE_GAP, 0, LANE_GAP], 'three parallel lanes');
    for (const l of ls) { const g = legGeom(l); near(g.p0[1], g.p1[1], 1e-6, 'each lane is level'); }
    near(Math.abs(legGeom(o1).p1[0] - legGeom(o2).p1[0]), LANE_GAP, 0.01, 'two legs going up sit side by side');
    for (const o of [o1, o2]) { const g = legGeom(o); near(g.p0[0], g.p1[0], 1e-6, 'straight up'); near(g.p1[1] - g.p0[1], -LEG_OUT, 0.3, 'usual length'); }
    const d3 = norm(o3.end), w3 = norm([1, 0.3]);
    near(d3[0], w3[0], 1e-6); near(d3[1], w3[1], 1e-6, 'a leg from the centre with no other leg near its direction keeps its angle');
    near(legGeom(o3).p1[0] - legGeom(o3).p0[0], LEG_OUT * w3[0], 0.3, 'usual length');
    const d4 = norm(o4.end);
    ok(Math.abs(d4[0] - 1) > 1e-3, 'does not land on the links');
    near(Math.abs(Math.atan2(d4[1], d4[0]) * 180 / Math.PI), 45, 1e-6, 'takes the nearest free direction');
  });

  test('Level keeps the angle of open legs pointing out from the centre (a tree tensor’s legs stay where they point)', () => {
    const p = addTensor({ x: 0, y: -144 }), t = addTensor({ x: 0, y: 0 }), up = addLink(t.id, p.id);
    const dl = norm([-0.5, 0.87]), dr = norm([0.5, 0.87]);
    const l = addOpenLeg(t.id, dl), r = addOpenLeg(t.id, dr);
    l.bend = 10;
    select(t.id, up.id, l.id, r.id); clickRight('level');
    for (const [o, d] of [[l, dl], [r, dr]]) {
      const u = norm(o.end); near(u[0], d[0], 1e-6); near(u[1], d[1], 1e-6, 'same angle');
      eq(o.bend, 0, 'straight');
    }
    const g = legGeom(r);
    near(Math.hypot(g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]), LEG_OUT, 0.3, 'usual length');
  });

  test('Handles: a yellow toggle; a handle out of each end shapes the leg; the shape stays when it is turned off', () => {
    settings.snap = false;
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 192, y: 0 }), l = addLink(a.id, b.id);
    commit(); select(l.id); refreshAll();
    const hb = () => $('#right [data-action="legHandles"]'), h = k => $(`#overlay .leghandle[data-lid="${l.id}"][data-lh="${k}"]`);
    ok(hb() && !hb().classList.contains('on'), 'a Handles button, off');
    ok(h('mid') && !h('ka'), 'the usual handles');
    const before = JSON.stringify(legGeom(l));
    hb().click();
    ok(hb().classList.contains('on'), 'on');
    eq(getComputedStyle(hb()).backgroundColor, 'rgb(255, 196, 0)', 'palette yellow');
    ok(h('ka') && h('kb') && !h('mid'), 'a handle out of each end instead of the middle one');
    ok(h('a') && h('b'), 'the ends can still slide round the edges');
    eq($$('#overlay .hkline').length, 2, 'each on a line from its end');
    eq(JSON.stringify(legGeom(l)), before, 'turning it on changes nothing');
    // a straight leg's handles sit a third of the way along
    const k0 = [Number(h('ka').getAttribute('cx')), Number(h('ka').getAttribute('cy'))], g0 = legGeom(l);
    near(k0[0], g0.p0[0] + (g0.p1[0] - g0.p0[0]) / 3, 0.01); near(k0[1], 0, 0.01, 'a third of the way');
    // drag A's handle up: the leg leaves A towards it
    canvasDrag(h('ka'), center(h('ka')), toClient([60, -80]));
    const L1 = legById(l.id), g = legGeom(L1);
    ok(L1.tan && L1.hk, 'hand-set handles');
    near(g.k[0][0], 60, 0.01); near(g.k[0][1], -80, 0.01, 'the handle is where it was dropped');
    const d = norm([60 - g.p0[0], -80 - g.p0[1]]), dA = norm([g.p0[0] - a.x, g.p0[1] - a.y]);
    near(d[0], dA[0], 1e-6); near(d[1], dA[1], 1e-6, 'the leg leaves the edge from the centre, towards the handle');
    near(g.k[1][0], 192 - 24 - (192 - 48) / 3, 0.5, 'the other handle stays');
    ok(geomAt(g, 0.25).p[1] < -5, 'bent up');
    // the other end
    canvasDrag(h('kb'), center(h('kb')), toClient([150, 60]));
    near(legGeom(legById(l.id)).k[1][1], 60, 0.01, 'B’s handle too');
    const shaped = JSON.stringify(legGeom(legById(l.id)));
    hb().click();
    ok(!hb().classList.contains('on') && !h('ka') && h('mid'), 'off: the usual handles again');
    eq(JSON.stringify(legGeom(legById(l.id))), shaped, 'the shape stays');
    undo(); undo(); ok(!legById(l.id).hk, 'two drags, two undo steps');
    // deselecting ends Handles mode
    select(l.id); hb().click(); ok(legHandleMode); select(); ok(!legHandleMode, 'nothing selected: mode off');
  });

  test('Handles on an open leg: its free end too; it turns with its tensor; Straighten and the middle handle clear it', () => {
    settings.snap = false;
    const a = addTensor({ x: 0, y: 0 }), o = addOpenLeg(a.id, 'e');
    o.end = [96, 0]; commit(); select(o.id); refreshAll();
    $('#right [data-action="legHandles"]').click();
    const h = k => $(`#overlay .leghandle[data-lid="${o.id}"][data-lh="${k}"]`);
    ok(h('kb') && h('end'), 'a handle at the free end, and the end itself');
    canvasDrag(h('kb'), center(h('kb')), toClient([100, 70]));
    let l = legById(o.id), g = legGeom(l);
    near(g.k[1][0], 100, 0.01); near(g.k[1][1], 70, 0.01, 'free-end handle where dropped');
    near(g.p1[0], 96, 0.01, 'the free end stays');
    ok(geomAt(g, 0.6).p[1] > 3, 'curved');
    // turning the tensor turns the whole shape
    const m0 = geomAt(g, 0.5).p;
    rotateTensors([a.id], 90);
    const m1 = geomAt(legGeom(l), 0.5).p;
    near(m1[0], -m0[1], 1e-6); near(m1[1], m0[0], 1e-6, 'turned with its tensor');
    commit(); refreshAll();
    ok($('#right [data-action="straighten"]'), 'Straighten is offered');
    clickRight('straighten');
    l = legById(o.id);
    ok(!l.tan && !l.hk, 'straight again');
    // the middle handle (Handles off) moves the hand-set shape: both handles go along, so the middle follows
    ok(legHandleMode, 'still in Handles mode while the leg stays selected');
    canvasDrag(h('ka'), center(h('ka')), toClient([30, 60]));
    ok(legById(o.id).hk, 'shaped');
    $('#right [data-action="legHandles"]').click();
    const g1 = legGeom(legById(o.id)), mid1 = geomAt(g1, 0.5).p, k1 = legHandlePoints(g1);
    canvasDrag(h('mid'), toClient(mid1), toClient([mid1[0] - 12, mid1[1] + 18]));
    l = legById(o.id);
    ok(l.hk && l.tan && !l.bend, 'the hand-set handles survive');
    const g2 = legGeom(l), mid2 = geomAt(g2, 0.5).p, k2 = legHandlePoints(g2);
    near(mid2[0], mid1[0] - 12, 0.5); near(mid2[1], mid1[1] + 18, 0.5, 'the middle followed the pointer');
    near(k2[1][0] - k1[1][0], k2[0][0] - k1[0][0], 1e-6); near(k2[1][1] - k1[1][1], k2[0][1] - k1[0][1], 1e-6, 'both handles moved together, by the same step');
    // Level resets them
    clickRight('level');
    ok(!legById(o.id).hk && !legById(o.id).tan, 'Level: back to a plain straight leg');
  });

  test('older drawings: legs get hk (no hand-set handles)', () => {
    loadDoc({ v: 6, tensors: [{ id: 't1', x: 0, y: 0, shape: 'circle', w: 48, h: 48, rot: 0, fill: 'white', stroke: 'black', sw: 4, label: { text: '', size: 22, color: 'black' } }],
      legs: [{ id: 'l2', a: 't1', b: null, aoA: [0, 0], aoB: [0, 0], end: [0, -60], bend: 0, tan: null, color: 'black', sw: 4, dash: false, label: { text: '', t: 0.78, off: 24, size: 28, color: 'black' } }],
      texts: [], boxes: [], nextId: 3 });
    eq(state.legs[0].hk, null); eq(state.v, DOC_VERSION); eq(DOC_VERSION, 8);
  });

  test('Level fits selected legs around the ones that are not selected', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
    const keep = addLink(a.id, b.id), l2 = addLink(a.id, b.id), l3 = addLink(a.id, b.id);
    const up = addOpenLeg(a.id, 'n'), up2 = addOpenLeg(a.id, [-0.3, -1]);
    const before = JSON.stringify([keep, up]);
    select(l2.id, l3.id, up2.id);
    clickRight('level');
    eq(JSON.stringify([legById(keep.id), legById(up.id)]), before, 'unselected legs did not move');
    const lanes = [l2, l3].map(l => Math.round(laneOf(l, a, b))).sort((x, y) => x - y);
    eq(lanes, [-LANE_GAP, LANE_GAP], 'the others sit right beside the kept one');
    near(legGeom(up2).p1[0], legGeom(up).p1[0] - LANE_GAP, 0.01, 'open leg goes beside the kept one, on its own side');
  });

  test('Straighten puts a curvy leg next to a straight one, not on top of it', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
    const straight = addLink(a.id, b.id), curvy = addLink(a.id, b.id, { bend: 20 });
    const side = Math.sign(laneOf(curvy, a, b)), before = JSON.stringify(straight);
    select(curvy.id);
    clickRight('straighten');
    eq(curvy.bend, 0);
    near(laneOf(curvy, a, b), side * LANE_GAP, 1e-6, 'one lane over, on the side it curved to');
    eq(JSON.stringify(legById(straight.id)), before, 'straight leg unchanged');
    a.x = -48; refreshAll();
    near(laneOf(curvy, a, b), side * LANE_GAP, 1e-6, 'stays beside it when a tensor moves');
  });

  /* ======================================================================
     Sliding legs, and our yellow
     ====================================================================== */
  const legBody = l => $(`#scene path.hit[data-id="${l.id}"]`);
  const slideLeg = (l, from, to) => canvasDrag(legBody(l), toClient(from), toClient(to));

  test('dragging a straight link slides it sideways and keeps it straight', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 }), l = addLink(a.id, b.id);
    commit(); refreshAll();
    ok(!sel.has(l.id), 'not selected before');
    slideLeg(l, [72, 0], [80, 10]);
    eq(l.bend, 0, 'still straight, the middle was not grabbed');
    const g = legGeom(l);
    near(g.p0[1], 10, 1e-6); near(g.p1[1], 10, 1e-6, 'moved across by 10, both ends alike');
    near(outlineDepth(a, g.p0), 0, 0.3); near(outlineDepth(b, g.p1), 0, 0.3, 'ends stay on the edges');
    ok(sel.has(l.id), 'and it is selected');
    undo(); eq(legById(l.id).aoA, [0, 0], 'one undo step');
  });

  test('a curved link keeps its curve when slid', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 }), l = addLink(a.id, b.id, { bend: 16 });
    refreshAll();
    const m = geomAt(legGeom(l), 0.5).p;
    slideLeg(l, m, [m[0], m[1] - 8]);
    eq(l.bend, 16, 'same bend');
    near(geomAt(legGeom(l), 0.5).p[1], m[1] - 8, 0.6, 'whole curve moved');
  });

  test('an open leg moves with the pointer, sliding along the tensor edge', () => {
    const t = addTensor({ x: 0, y: 0 }), o = addOpenLeg(t.id, 'n');
    refreshAll();
    const f0 = legGeom(o).p1.slice();
    slideLeg(o, [0, -36], [9, -30]);
    const g = legGeom(o);
    near(g.p0[0], 9, 1e-6); near(g.p1[0], 9, 1e-6, 'moved sideways, still pointing up');
    near(g.p1[1], f0[1] + 6, 1e-6, 'free end follows the pointer');
    near(outlineDepth(t, g.p0), 0, 0.3, 'leaves from the edge');
  });

  test('a slid leg stays on its tensor, and snaps to half-lanes', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 }), l = addLink(a.id, b.id);
    refreshAll();
    slideLeg(l, [72, 0], [72, 200]);
    ok(Math.abs(l.aoA[1]) <= 21 + 1e-6, `cannot leave the circle (${l.aoA[1]})`);
    ok(outlineDepth(a, legGeom(l).p0) > -0.3, 'end still on the circle');
    const l2 = addLink(a.id, b.id, { bend: 0 }); settings.snap = true; refreshAll();
    slideLeg(l2, [72, 0], [72, 8]);
    near(l2.aoA[1], LANE_GAP / 2, 1e-6, 'snapped to 6 pt');
  });

  test('our yellow is #ffc400', () => {
    eq(GOLD, '#ffc400');
    ok(PALETTE.includes('#ffc400') && !PALETTE.includes('gold'), 'in the palette');
    const sw = $(`#newColor .sw[data-color="${GOLD}"]`);
    ok(sw, 'swatch for new tensors');
    eq(css(sw, 'background-color'), 'rgb(255, 196, 0)');
    eq(NET_COLORS.ttn, GOLD, 'TTN uses it');
    loadDoc({ v: 2, tensors: [{ id: 't1', x: 0, y: 0, shape: 'circle', w: 48, h: 48, rot: 0, fill: 'gold', stroke: '#222', sw: 4, label: { text: '', size: 22, color: 'gold' } }], legs: [], texts: [{ id: 'x2', x: 0, y: 0, text: 'a', size: 22, color: 'Gold' }], nextId: 3 });
    eq([state.tensors[0].fill, state.tensors[0].label.color, state.texts[0].color], [GOLD, GOLD, GOLD], 'old drawings switch to the new yellow');
    localStorage.setItem('tensorosaurus.settings', JSON.stringify({ sv: SETTINGS_VERSION, newFill: 'gold' }));
    loadSettings();
    eq(settings.newFill, GOLD, 'a remembered gold colour for new tensors too');
    localStorage.setItem('tensorosaurus.settings', JSON.stringify({ sv: SETTINGS_VERSION, newFill: 'tomato' }));
    loadSettings();
    eq(settings.newFill, TOMATO, 'other remembered names become #rrggbb');
  });

  /* ======================================================================
     Free sliding, grouped Selection options, Match size, Contract into the last one
     ====================================================================== */
  test('a curved link slides in every direction and keeps its curve', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: -144 });
    addLink(a.id, b.id); addLink(a.id, b.id); // straight ones next to it, as in a levelled pair
    const l = addLink(a.id, b.id, { bend: 30 });
    refreshAll();
    for (const v of [[0, 10], [0, -10], [8, 6], [-7, -7]]) {
      const c0 = legAims(l).c, m = geomAt(legGeom(l), 0.5).p;
      slideLeg(l, m, [m[0] + v[0], m[1] + v[1]]);
      const c1 = legAims(l).c;
      near(c1[0] - c0[0], v[0], 1e-6); near(c1[1] - c0[1], v[1], 1e-6, `curve moved by ${v}`);
      eq(l.bend, 30, 'same curve');
      const g = legGeom(l);
      near(outlineDepth(a, g.p0), 0, 0.3); near(outlineDepth(b, g.p1), 0, 0.3, 'ends slid along the edges');
      select();
    }
  });

  test('Selection options come in groups led by small pictures', () => {
    const groups = () => $$('#right .actgroup').map(g => g.dataset.group);
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 }), l = addLink(a.id, b.id), o = addOpenLeg(b.id, 'n');
    select(a.id);
    eq(groups(), ['selection'], 'one tensor: only the selection group');
    select(a.id, b.id);
    eq(groups(), ['selection', 'tensor', 'leg', 'box']);
    eq($$('#right .actgroup[data-group="tensor"] [data-action]').map(e => e.dataset.action), ['merge', 'matchSize']);
    eq($('#right [data-action="merge"]').textContent, 'Contract');
    eq($$('#right .actgroup[data-group="leg"] [data-action]').map(e => e.dataset.action), ['connect'], 'Connect is a leg option');
    select(l.id);
    eq(groups(), ['selection', 'leg']);
    ok($$('#right .actgroup[data-group="leg"] [data-action]').map(e => e.dataset.action).includes('level'), 'Level among the leg options');
    select(a.id, o.id);
    eq(groups(), ['selection', 'leg'], 'contract via a leg is a leg option');
    eq($$('#right .actgroup[data-group="selection"] [data-action]').map(e => e.dataset.action), ['selectNetwork', 'duplicate', 'delete'], 'a is part of a network');
    select(a.id, b.id, l.id);
    eq(groups(), ['selection', 'tensor', 'leg', 'box'], 'in this order');
    ok($('#right [data-group="selection"] .acticon svg rect'), 'selection: a small selection box');
    ok($('#right [data-group="tensor"] .acticon svg circle'), 'tensor: a small circle');
    ok($('#right [data-group="leg"] .acticon svg path[d*="C"]'), 'leg: a curvy leg');
    for (const ic of $$('#right .acticon')) ok(ic.getBoundingClientRect().width <= 22, 'small');
    for (const g of $$('#right .actgroup')) {
      const ir = g.querySelector('.acticon').getBoundingClientRect(), br = g.querySelector('.btn').getBoundingClientRect();
      ok(ir.right <= br.left, 'picture at the start of its group');
    }
  });

  test('Select network is the first Selection option for a tensor or leg in a network', () => {
    const acts = () => $$('#right .actgroup[data-group="selection"] [data-action]').map(e => e.dataset.action);
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), c = addTensor({ x: 192, y: 0 });
    const ab = addLink(a.id, b.id), bc = addLink(b.id, c.id), o = addOpenLeg(a.id, 'n');
    const lone = addTensor({ x: 0, y: 300 }), lo = addOpenLeg(lone.id, 'n');
    select(b.id);
    eq(acts(), ['selectNetwork', 'duplicate', 'delete'], 'first option');
    clickRight('selectNetwork');
    eq(new Set(sel), new Set([a.id, b.id, c.id, ab.id, bc.id, o.id]), 'all its tensors and legs');
    eq(acts(), ['duplicate', 'delete'], 'not offered once the whole network is selected');
    select(o.id);
    eq(acts()[0], 'selectNetwork', 'also from an open leg');
    clickRight('selectNetwork');
    ok(sel.has(c.id) && sel.has(bc.id), 'from a leg too');
    select(b.id);
    const row = $$('#right .actgroup[data-group="selection"] .btn').map(e => e.getBoundingClientRect());
    ok(row.every(r => Math.abs(r.top - row[0].top) < 0.5), 'Select network, Duplicate and the cross fit on one row');
    ok(row[2].right <= $('#right .actgroup[data-group="selection"]').getBoundingClientRect().right + 0.5, 'inside the sidebar');
    select(lone.id); eq(acts(), ['duplicate', 'delete'], 'a tensor on its own is not a network');
    select(lo.id); eq(acts(), ['duplicate', 'delete'], 'nor its open leg');
  });

  test('Select network also selects the contract boxes that belong to the network', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), c = addTensor({ x: 192, y: 0 });
    addLink(a.id, b.id); addLink(b.id, c.id);
    const lone = addTensor({ x: 192, y: 192 });
    const mine = fitBox([a.id, b.id]);
    const mixed = fitBox([c.id, lone.id]);
    const empty = addBox({ shape: 'round', r: 18, pts: [[500, 500], [600, 500], [600, 560], [500, 560]] });
    ok(mine && mixed && empty, 'three boxes');
    select(a.id);
    clickRight('selectNetwork');
    ok(sel.has(mine.id), 'a box around part of the network is selected with it');
    ok(!sel.has(mixed.id), 'a box that also holds a tensor from elsewhere is not');
    ok(!sel.has(empty.id), 'an empty box is not');
    ok(!$('#right [data-action="selectNetwork"]'), 'nothing left to select');
    sel.delete(mine.id); refreshAll();
    ok($('#right [data-action="selectNetwork"]'), 'offered again while its box is not selected');
    select();
    select(c.id); clickRight('selectNetwork');
    ok(sel.has(mine.id), 'from the other tensor: the box too');
  });

  test('Delete is a red cross; Select network still selects the rest after a delete', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }); addLink(a.id, b.id);
    select(a.id);
    const del = $('#right [data-action="delete"]');
    eq(del.textContent.trim(), '', 'no word on it');
    eq(del.getAttribute('aria-label'), 'Delete'); eq(del.title, 'Delete (⌫)');
    ok(del.querySelector('svg path[stroke="tomato"]'), 'a cross in tomato red');
    clickRight('delete'); eq(state.tensors.length, 1);
    const t = state.tensors[0], u = addTensor({ x: 200, y: 0 }), l = addLink(t.id, u.id); refreshAll();
    select(t.id); clickRight('selectNetwork');
    eq(new Set(sel), new Set([t.id, u.id, l.id]));
  });

  test('double-click: a tensor selects its network (even though the first click redraws it), empty canvas adds a circle, a text or label is typed in place', () => {
    settings.snap = true;
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), l = addLink(a.id, b.id), o = addOpenLeg(b.id, 'n'), lone = addTensor({ x: 0, y: 200 });
    commit(); refreshAll();
    dblAt(tensorEl(b.id), toClient([b.x, b.y]));
    eq([...sel].sort(), [a.id, b.id, l.id, o.id].sort(), 'its network, with all its legs');
    ok(!sel.has(lone.id), 'not other tensors');
    ok(!(document.activeElement && document.activeElement.closest && document.activeElement.closest('#right')), 'no text box');
    const n = state.tensors.length;
    dblAt(() => svgEl, toClient([205, 130]));
    eq(state.tensors.length, n + 1, 'empty canvas: a new tensor');
    const t = state.tensors[n];
    eq([t.shape, t.x, t.y], ['circle', 204, 132], 'a circle where it was double-clicked (snapped)');
    eq(t.fill, settings.newFill, 'in the colour for new tensors');
    ok(sel.has(t.id) && sel.size === 1, 'selected');
    undo(); eq(state.tensors.length, n, 'one undo step'); refreshAll();
    ptr('pointerdown', svgEl, toClient([300, 300])); ptr('pointerup', svgEl, toClient([300, 300]));
    ptr('pointerdown', svgEl, toClient([360, 300])); ptr('pointerup', svgEl, toClient([360, 300]));
    eq(state.tensors.length, n, 'two clicks in different places: no tensor');
    ptr('pointerdown', svgEl, toClient([300, 400])); ptr('pointerup', svgEl, toClient([300, 400]));
    ptr('pointerdown', svgEl, toClient([300, 400]), { shiftKey: true }); ptr('pointerup', svgEl, toClient([300, 400]));
    eq(state.tensors.length, n, 'a shift-click is not a double-click');
    select(); ok($('#right').textContent.includes('or empty canvas to add a circle'), 'the hint says so');
    // a free text: a box right on it, the caret where it was clicked; typing changes the text (and the sidebar's box)
    settings.snap = false;
    const x = addText({ x: 400, y: 0, text: 'Hello' }); commit(); refreshAll();
    const ed = () => $('#stage textarea.inplace'), drawn = id => $(`#scene text[data-id="${id}"]`);
    const keyIn = (k, mods = {}) => { const ev = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...mods }); ed().dispatchEvent(ev); return ev.defaultPrevented; };
    const typeIn = v => { ed().value = v; ed().dispatchEvent(new Event('input', { bubbles: true })); };
    measureCtx.font = `${x.size}px ${FONT_STACK}`;
    const W = measureCtx.measureText('Hello').width, at = [x.x - W / 2 + measureCtx.measureText('He').width, x.y];
    dblAt(() => drawn(x.id), toClient(at));
    ok(ed() && document.activeElement === ed(), 'a box to type in, focused');
    eq([ed().value, ed().selectionStart, ed().selectionEnd, [...sel]], ['Hello', 2, 2, [x.id]], 'its text, the caret where it was clicked, selected');
    eq(drawn(x.id).style.visibility, 'hidden', 'the drawn text hidden meanwhile');
    const box = ed().getBoundingClientRect(), tb = drawn(x.id).getBoundingClientRect();
    ok(Math.abs((box.left + box.right) / 2 - (tb.left + tb.right) / 2) < 2 && Math.abs(box.width - tb.width) < 6, `on the drawn text across (${r2(box.left)}–${r2(box.right)} vs ${r2(tb.left)}–${r2(tb.right)})`);
    ok(Math.abs((box.top + box.bottom) / 2 - (tb.top + tb.bottom) / 2) < 3, `and up and down (${r2(box.top)}–${r2(box.bottom)} vs ${r2(tb.top)}–${r2(tb.bottom)})`);
    eq(css(ed(), 'font-size'), r2(x.size * view.k) + 'px', 'its size at this zoom');
    typeIn('Hello there');
    eq([x.text, $('#right .maintext').value], ['Hello there', 'Hello there'], 'typed: the text and the sidebar box');
    ok(!keyIn('Enter', { shiftKey: true }), '⇧Enter: a new line');
    const v0 = { ...view };
    zoomAt(2, 100, 100); eq(css(ed(), 'font-size'), r2(x.size * view.k) + 'px', 'zooming: the box follows');
    Object.assign(view, v0); applyView(); // the view as it was, for the tests after this one
    const steps = undoHistory.past.length;
    ok(keyIn('Enter'), 'Enter: done');
    ok(!ed() && x.text === 'Hello there' && drawn(x.id).style.visibility !== 'hidden', 'kept, drawn again');
    eq(undoHistory.past.length, steps + 1, 'one undo step');
    // Esc puts it back; turned with the text
    x.rot = 30; commit(); refreshAll();
    const steps2 = undoHistory.past.length;
    dblAt(() => drawn(x.id), toClient([x.x, x.y]));
    ok(/rotate\(30deg\)/.test(ed().style.transform), 'turned with the text');
    typeIn('nope'); keyIn('Escape');
    ok(!ed() && x.text === 'Hello there' && undoHistory.past.length === steps2, 'Esc: as it was, no undo step');
    // a leg label: one line; a tensor label: its letters edit it, the rest of the tensor still selects the network
    const p = addTensor({ x: 400, y: 200, label: { text: 'A', size: 22, color: BLACK } }), q = addTensor({ x: 600, y: 200 }), ln = addLink(p.id, q.id);
    ln.label.text = 'i'; commit(); refreshAll();
    dblAt(() => $(`#scene text[data-id="${ln.id}"][data-role="llabel"]`), toClient(legLabelPos(ln)));
    typeIn('j\nk'); eq([ln.label.text, ed().value], ['jk', 'jk'], 'a leg label stays one line');
    ed().blur(); ok(!ed() && ln.label.text === 'jk', 'a click elsewhere keeps it');
    dblAt(() => $(`#scene text[data-id="${p.id}"][data-role="tlabel"]`), toClient([p.x, p.y]));
    ok(ed() && ed().value === 'A' && sel.size === 1 && sel.has(p.id), 'a tensor label: typed in place, not its network');
    typeIn('B'); ok(keyIn('Enter', { shiftKey: true }) && !ed(), 'in a label ⇧Enter is done too: no new line');
    eq(p.label.text, 'B', 'the tensor label');
    dblAt(tensorEl(p.id), toClient([p.x + 20, p.y + 14]));
    ok(!ed() && sel.has(q.id) && sel.has(ln.id), 'beside its letters: the network');
  });

  test('double-click a leg: a circle tensor where it was clicked (a link: kept off its ends; an open leg: carrying on)', () => {
    settings.snap = false;
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 192, y: 0 }), l = addLink(a.id, b.id, { color: TOMATO });
    commit(); refreshAll();
    const n = state.tensors.length, legEl = id => () => $(`#scene .hit[data-id="${id}"]`);
    dblAt(legEl(l.id), toClient([60, 0]));
    eq(state.tensors.length, n + 1, 'a new tensor');
    const t = state.tensors[n];
    eq(t.shape, 'circle');
    near(t.x, 60, 1e-6); near(t.y, 0, 1e-6, 'where it was double-clicked');
    eq([...sel], [t.id], 'selected');
    ok(!legById(l.id), 'the link is split');
    const ls = state.legs.filter(q => q.b);
    ok(ls.some(q => [q.a, q.b].sort().join() === [a.id, t.id].sort().join()) && ls.some(q => [q.a, q.b].sort().join() === [t.id, b.id].sort().join()), 'a – new – b');
    ok(ls.every(q => q.color === TOMATO), 'in the link’s style');
    undo(); eq(state.tensors.length, n, 'one undo step'); ok(legById(l.id), 'the link is back'); refreshAll();
    // right next to a tensor: moved off it
    dblAt(legEl(l.id), toClient([28, 0]));
    const u = state.tensors[n];
    near(u.x, 24 + 24 + GRID / 2, 1.5, 'clear of the tensor it would sit on: ' + u.x);
    undo(); refreshAll();
    // an open leg, long enough: there; a short one: a short link out from its tensor
    const c = addTensor({ x: 0, y: 300 }), o = addOpenLeg(c.id, 'e');
    o.end = [160, 0]; commit(); refreshAll();
    const g = legGeom(o);
    dblAt(legEl(o.id), toClient([g.p0[0] + 110, 300]));
    const v = state.tensors[state.tensors.length - 1];
    near(v.x, g.p0[0] + 110, 1e-6); near(v.y, 300, 1e-6, 'on the open leg, where clicked');
    const out = state.legs.find(q => q.a === v.id && !q.b);
    ok(out && norm(out.end)[0] > 0.99, 'the open leg carries on from it');
    undo(); refreshAll();
    const q = addOpenLeg(c.id, 'w'); commit(); refreshAll();
    dblAt(legEl(q.id), toClient([-30, 300]));
    const w = state.tensors[state.tensors.length - 1];
    near(w.x, -(24 + GRID + 24), 1e-6, 'a short leg: a short link away');
  });

  test('Enter levels the selected legs whenever Level is offered (with tensors too); without legs it does nothing', () => {
    const press = k => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 192, y: 0 }), l = addLink(a.id, b.id, { bend: 30 }), m = addLink(a.id, b.id, { bend: -40 });
    commit(); refreshAll();
    select(l.id);
    press('Enter');
    ok(!legById(l.id).bend && !legById(l.id).tan, 'one leg: levelled');
    ok(!(document.activeElement && document.activeElement.closest && document.activeElement.closest('#right')), 'no text box');
    undo(); ok(legById(l.id).bend, 'one undo step');
    select(l.id, m.id); press('Enter');
    ok(!legById(l.id).bend && !legById(l.id).tan && !legById(m.id).tan, 'two legs: levelled together');
    eq(state.legs.map(q => q.id).sort(), [l.id, m.id].sort(), 'still both');
    undo(); refreshAll();
    select(a.id, l.id); press('Enter');
    ok($('#right [data-action="level"]'), 'Level is offered for a tensor and a leg');
    ok(!legById(l.id).bend && !legById(l.id).tan, 'with a tensor: levelled too');
    ok(!(document.activeElement && document.activeElement.closest && document.activeElement.closest('#right')), 'no text box');
    select(a.id); press('Enter');
    ok(!(document.activeElement && document.activeElement.closest && document.activeElement.closest('#right')), 'no legs: nothing, no text box');
  });

  test('Turn buttons turn and reflect a selected group as a whole', () => {
    settings.snap = true;
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), c = addTensor({ x: 192, y: 0 });
    const ab = addLink(a.id, b.id, { bend: 20 }), bc = addLink(b.id, c.id);
    const o = addOpenLeg(a.id, 'n');
    const pos = () => [a, b, c].map(t => [r2(t.x), r2(t.y)]);
    const start = pos();
    select(a.id, b.id, c.id, ab.id, bc.id, o.id);
    clickRight('rotR');
    eq(new Set([a.x, b.x, c.x].map(r2)).size, 1, 'the row is now a column');
    ok(a.y < b.y && b.y < c.y, 'turned clockwise: left end at the top');
    eq([a.rot, b.rot, c.rot], [90, 90, 90], 'each tensor turned too');
    ok(o.end[0] > 0 && Math.abs(o.end[1]) < 1e-6, 'the open leg turned with the group (north -> east)');
    ok([a, b, c].every(t => Math.abs(t.x % SNAP) < 1e-6 && Math.abs(t.y % SNAP) < 1e-6), 'still on snap points');
    clickRight('rotR'); clickRight('rotR'); clickRight('rotR');
    eq(pos(), start, 'four quarter turns: back where it was');
    eq([a.rot, b.rot, c.rot], [0, 0, 0]);
    clickRight('rotL');
    ok(a.y > b.y && b.y > c.y, 'rotate left: left end at the bottom');
    clickRight('rotR');
    eq(pos(), start);
    clickRight('flipH');
    near(a.x, start[2][0], 1e-6, 'left end moves to the right'); near(c.x, start[0][0], 1e-6);
    eq(legById(ab.id).bend, -20, 'a bent link bends the other way');
    ok(a.fh && b.fh && c.fh, 'each tensor mirrored');
    clickRight('flipH');
    eq(pos(), start, 'flipping twice: back');
    eq(legById(ab.id).bend, 20);
    clickRight('flipV');
    ok(o.end[1] > 0, 'reflect vertically: the open leg now points down');
    eq(pos(), start, 'a row reflected up-down keeps its tensors in place (it turns about the middle of its tensors)');
    clickRight('flipV');
    eq(pos(), start, 'reflecting twice: back');
    const x = addText({ x: 96, y: -100, text: 'hi' });
    select(a.id, b.id, c.id, x.id);
    clickRight('flipV');
    ok(x.y > 0, 'texts in the group move with it');
  });

  test('one tensor still turns in place; the angle field turns a group as a whole', () => {
    const t = addTensor({ x: 48, y: 48 });
    select(t.id); clickRight('rotR');
    eq([t.x, t.y, t.rot], [48, 48, 90], 'single tensor: in place');
    clickRight('flipH');
    eq([t.x, t.y], [48, 48]);
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }); addLink(a.id, b.id);
    select(a.id, b.id);
    const f = $('#right input[data-prop="rot"]'); f.value = 90; f.dispatchEvent(new Event('change', { bubbles: true }));
    near(a.x, b.x, 1e-6, 'the pair turned into a column'); eq([a.rot, b.rot], [90, 90]);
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

  test('Size is only offered for one tensor', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 });
    select(a.id);
    ok($('#right input[data-prop="w"]') && $('#right input[data-prop="h"]'), 'one tensor: size');
    select(a.id, b.id);
    ok(!$('#right input[data-prop="w"]') && !$('#right input[data-prop="h"]'), 'two tensors: no size');
    ok($('#right input[data-prop="sw"]'), 'edge width still there');
  });

  test('free text takes LaTeX like labels (its box says e.g. \\alpha) and several lines (⇧Enter), lined up left, centred or right', () => {
    $('#btnText').click();
    const x = state.texts[0], box = $('#right textarea.maintext');
    eq(box.placeholder, 'e.g. \\alpha', 'the hint');
    ok(/LaTeX/.test(box.title), 'and the tooltip');
    box.value = '\\alpha_i^{\\dagger}'; box.dispatchEvent(new Event('change', { bubbles: true }));
    eq(x.text, '\\alpha_i^{\\dagger}');
    const it = buildScene(null, true).find(q => q.id === x.id);
    eq(it.lines, [[{ text: 'α', scale: 1, shift: 0 }, { text: 'i', scale: SCRIPT_SCALE, shift: SCRIPT_SHIFT._ }, { text: '†', scale: SCRIPT_SCALE, shift: SCRIPT_SHIFT['^'], stack: 1, stackEnd: true }]], 'a Greek letter with a sub- and superscript, stacked');
    const el = $(`#scene text[data-id="${x.id}"]`);
    eq(el.textContent, 'αi†', 'drawn that way'); eq(el.querySelectorAll('tspan').length, 3);
    // several lines: ⇧Enter is a new line in the box (a row each), Enter is done
    const one = textBox(x), keyIn = mods => { const e = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...mods }); $('#right textarea.maintext').dispatchEvent(e); return e.defaultPrevented; };
    ok(!keyIn({ shiftKey: true }) && keyIn({}), '⇧Enter types a new line, Enter does not');
    const area = $('#right textarea.maintext');
    eq(area.rows, 1, 'one row');
    area.value = 'ab\nA_i\nlonger line'; area.dispatchEvent(new Event('input', { bubbles: true }));
    eq([x.text, area.rows], ['ab\nA_i\nlonger line', 3], 'three lines, three rows');
    area.dispatchEvent(new Event('change', { bubbles: true }));
    const runs = () => textRuns(buildScene(null, true).find(q => q.id === x.id));
    const ys = [...new Set(runs().filter(r => r.size === x.size).map(r => r.y))];
    eq(ys.length, 3, 'drawn on three lines');
    near(ys[1] - ys[0], TEXT_LINE * x.size, 0.01, 'TEXT_LINE apart'); near((ys[0] + ys[2]) / 2, x.y + x.size * 0.36, 0.01, 'the block centred on its point');
    eq($$(`#scene text[data-id="${x.id}"] tspan[x]`).length, 2, 'each line after the first starts again at the point');
    ok(2 * textBox(x).hh > 2 * TEXT_LINE * x.size + x.size && textBox(x).hh > one.hh, 'its box (selection, Align) holds all the lines');
    // left / centred / right: the lines start, are centred or end at the point; the text stays where it is
    const how = () => $$('#right [data-action="textAlign"]').map(b => [b.dataset.how, b.classList.contains('on')]);
    eq(how(), [['left', false], ['center', true], ['right', false]], 'three buttons, centred by default');
    const sz = $('#right input[data-prop="xsize"]').getBoundingClientRect(), R = $('#right').getBoundingClientRect();
    ok($$('#right [data-action="textAlign"]').map(b => b.getBoundingClientRect()).every(r => r.top > sz.bottom && r.right <= R.right), 'on a row of their own under the size (it has italic), inside the sidebar');
    near($('#right [data-action="textAlign"]').getBoundingClientRect().left, sz.left, 0.5, 'lined up with the size');
    const lineEnds = () => { // [start, end] of each line (sub- and superscripts sit at most 0.4 em off its baseline)
      const byLine = {};
      for (const q of runs()) { const i = Math.round((q.y - x.y - 0.36 * x.size) / (TEXT_LINE * x.size)); (byLine[i] = byLine[i] || []).push(q); }
      return Object.values(byLine).map(q => [q[0].x, q[q.length - 1].x + q[q.length - 1].width]);
    };
    const box0 = textWorldBox(x);
    $('#right [data-action="textAlign"][data-how="left"]').click();
    eq([x.align, how()[0][1]], ['left', true], 'left picked');
    lineEnds().forEach(([s]) => near(s, x.x, 0.01, 'every line starts at the point'));
    ['x0', 'x1', 'y0', 'y1'].forEach(k => near(textWorldBox(x)[k], box0[k], 1, `the text stays put (${k})`));
    $('#right [data-action="textAlign"][data-how="right"]').click();
    lineEnds().forEach(([, e]) => near(e, x.x, 0.01, 'every line ends at the point'));
    ['x0', 'x1'].forEach(k => near(textWorldBox(x)[k], box0[k], 1, `still in place (${k})`));
    ok(/text-anchor="end"/.test(prepareExport().body), 'exported lined up on the right');
    undo(); eq(textById(x.id).align, 'left', 'undo: one step each');
    loadDoc({ tensors: [], legs: [], texts: [{ id: 'x1', text: 'a' }, { id: 'x2', text: 'b', align: 'middle' }, { id: 'x3', text: 'c', align: 'right' }] });
    eq(state.texts.map(t => t.align), ['center', 'center', 'right'], 'files: centred unless left or right');
  });

  test('text options: "Text" and the box on one row, font size, colour, italic and font below it, without words; labels start in Computer Modern italic', () => {
    const a = addTensor({ x: 0, y: 0, label: { text: 'A' } }), b = addTensor({ x: 96, y: 0 }), l = addLink(a.id, b.id, { label: { text: 'i' } });
    const x = addText({ x: 0, y: 200, text: 'hi' }); commit();
    for (const [id, size, chip] of [[a.id, 'tsize', 'tlabel'], [l.id, 'lsize', 'llabel'], [x.id, 'xsize', 'textColor']]) {
      select(id);
      const box = $('#right .maintext'), tr = box.closest('.row');
      eq(tr.querySelector('.lbl').textContent, 'Text', `${size}: "Text" before the box`);
      const sz = $(`#right input[data-prop="${size}"]`), ch = $(`#right [data-colorpop="${chip}"]`);
      eq(sz.closest('.row'), ch.closest('.row'), `${size}: size and colour on one row`);
      eq(sz.closest('.row').previousElementSibling, tr, 'right below the text row');
      near(sz.getBoundingClientRect().left, box.getBoundingClientRect().left, 0.5, 'lined up with the text box');
      ok(ch.getBoundingClientRect().left > sz.getBoundingClientRect().right, 'colour after the size');
      ok(Math.abs(ch.getBoundingClientRect().top + ch.getBoundingClientRect().height / 2 - sz.getBoundingClientRect().top - sz.getBoundingClientRect().height / 2) < 1, 'same height');
      eq(sz.title, 'Font size');
      ok(!/Font size|Font colou?r/.test($('#right').textContent), 'no "Font size" / "Font color" words');
      const gap = box.getBoundingClientRect().left - tr.querySelector('.lbl').getBoundingClientRect().left;
      ok(gap <= 46.5, `${size}: the box sits close to "Text", in the one name column (${r2(gap)} px from it)`);
      // italic: after the colour on that row, inside the sidebar; each click turns it on or off, one undo step
      const o = () => (id === x.id ? textById(id) : id === a.id ? tensorById(id).label : legById(id).label), btn = () => $('#right [data-action="textItalic"]');
      const ib = btn().getBoundingClientRect();
      ok(ib.left > ch.getBoundingClientRect().right && ib.right <= $('#right').getBoundingClientRect().right && btn().closest('.row') === sz.closest('.row'), `${size}: I after the colour`);
      eq(btn().title, 'Italic');
      // the font: two buttons after it, the one in use ringed
      const isText = id === x.id, fonts = () => $$('#right [data-action="textFont"]'), el = () => $(`#scene text[data-role="${isText ? 'text' : chip}"][data-id="${id}"]`);
      eq([o().font, o().italic], isText ? ['sans', false] : ['cm', true], `${size}: labels start in Computer Modern italic, texts in DejaVu Sans`);
      eq(fonts().map(q => [q.title, q.classList.contains('on')]), [['Computer Modern', !isText], ['DejaVu Sans', isText]]);
      ok([btn(), ...fonts()].map(q => q.getBoundingClientRect()).every(q => Math.abs(q.width - 28) < 0.5 && q.right <= $('#right .sec').getBoundingClientRect().right), 'not squeezed, inside the sidebar');
      const other = isText ? 'cm' : 'sans', was = o().font;
      $(`#right [data-font="${other}"]`).click();
      eq([o().font, el().getAttribute('font-family').includes(CM_FAMILY)], [other, isText], 'the other one: drawn in it');
      undo(); eq(o().font, was, 'undo: one step');
      if (!isText) { btn().click(); eq([o().italic, el().getAttribute('font-style')], [false, null], 'italic off: upright'); }
      btn().click();
      eq([o().italic, btn().classList.contains('on')], [true, true], `${size}: on, the button ringed`);
      eq(el().getAttribute('font-style'), 'italic', 'drawn italic');
      btn().click(); eq(o().italic, false, 'off again');
      undo(); eq(o().italic, true, 'undo: one step a click');
    }
    select(a.id); eq($('#right input.maintext').placeholder, 'e.g. U^\\dagger', 'tensor hint');
    select(l.id); eq($('#right input.maintext').placeholder, 'e.g. \\chi', 'leg hint');
  });

  test('Match size scales the tensors to the one selected first, keeping their proportions', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ shape: 'rect', x: 144, y: 0 }), c = addTensor({ shape: 'square', x: 300, y: 0 });
    const r = addTensor({ shape: 'rect', x: 0, y: 200, w: 60, h: 30 });
    const o = addOpenLeg(a.id, 'n');
    const go = legGeom(o), len = Math.hypot(go.p1[0] - go.p0[0], go.p1[1] - go.p0[1]);
    const l = addLink(a.id, c.id); l.aoA = [0, 24]; // pinned at the bottom of a
    select(b.id, a.id, c.id, r.id);
    clickRight('matchSize');
    near(a.w, b.w, 1e-9); near(a.h, b.w, 1e-9, 'circle stays round, as wide as the first one');
    near(c.w, b.w, 1e-9); near(c.h, b.w, 1e-9, 'square stays square');
    near(r.w, b.w, 1e-9); near(r.h, b.w / 2, 1e-9, '2:1 rectangle keeps 2:1');
    eq([b.w, b.h], [SHAPES.rect.w, SHAPES.rect.h], 'the first one is unchanged');
    eq([a.shape, c.shape], ['circle', 'square'], 'shapes kept');
    const g = legGeom(o);
    near(Math.hypot(g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]), len, 0.3, 'open leg keeps its length');
    near(outlineDepth(a, legGeom(l).p0), 0, 0.3, 'pinned leg still on the edge');
  });

  test('Contract keeps the shape and place of the tensor selected last', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ shape: 'square', x: 96, y: 48, fill: TOMATO, rot: 15 });
    const c = addTensor({ x: 300, y: 0 });
    addLink(a.id, b.id); const out = addLink(a.id, c.id), o = addOpenLeg(a.id, 'w');
    select(a.id, b.id);
    clickRight('merge');
    eq(state.tensors.map(t => t.id).sort(), [b.id, c.id].sort(), 'a was contracted into b');
    eq([b.x, b.y, b.shape, b.w, b.rot, b.fill], [96, 48, 'square', SHAPES.square.w, 15, TOMATO], 'b kept as it was');
    eq([legById(out.id).a, legById(out.id).b], [b.id, c.id], 'outer link moved over');
    eq(legById(o.id).a, b.id, 'open leg moved onto b');
    const go = legGeom(legById(o.id));
    near(outlineDepth(b, go.p0), 0, 0.3, 'from b’s edge'); ok(go.p1[0] < go.p0[0] - 20, 'still pointing west');
    eq([...sel], [b.id], 'result selected');
    const d = addTensor({ x: 0, y: 200 }), e = addTensor({ shape: 'rect', x: 150, y: 200 });
    select(e.id, d.id);
    clickRight('merge');
    ok(tensorById(d.id) && !tensorById(e.id), 'other order keeps the other one');
  });

  /* ======================================================================
     Leg labels: 28 pt, a little farther out
     ====================================================================== */
  test('link labels are 28 pt and sit a little farther from the link', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
    const l = addLink(a.id, b.id, { label: { text: '\\chi' } });
    eq(l.label.size, 28, 'font');
    eq(l.label.off, 24, 'offset (was 16)');
    const p = legLabelPos(l);
    near(Math.abs(p[1]), 24, 1e-6, 'label 24 pt from the link');
    select(l.id);
    eq($('#right input[data-prop="lsize"]').value, '28', 'shown in the panel');
    eq(LEG_LABEL_MAX_OFF, 64, 'dragging reaches farther (was ±40)');
    legById(l.id).label.off = 60;
    near(Math.abs(legLabelPos(legById(l.id))[1]), 60, 1e-6, 'a label 60 pt off is drawn there');
    const lsz = $('#right input[data-prop="lsize"]'); lsz.value = ''; lsz.dispatchEvent(new Event('change', { bubbles: true }));
    eq(legById(l.id).label.size, 28, 'an empty size falls back to 28');
  });

  /* ======================================================================
     Cut, and leg labels of older drawings
     ====================================================================== */
  test('Lines: colour, width and length first, the text options last', () => {
    const a = addTensor({ x: 0, y: 0 }), o = addOpenLeg(a.id, 'n');
    select(o.id);
    const sec = $$('#right .sec').find(s => /^Lines/.test(s.querySelector('h2').textContent));
    const y = s => sec.querySelector(s).getBoundingClientRect().top;
    ok(y('.sw[data-field="legColor"]') < y('input[data-prop="lw"]'), 'colour, then width');
    ok(y('input[data-prop="lw"]') < y('input[data-prop="llen"]'), 'then length');
    ok(y('input[data-prop="llen"]') < y('input.maintext'), 'then the text');
    ok(y('input.maintext') < y('input[data-prop="lsize"]'), 'font size and colour at the very end');
    eq(sec.lastElementChild, sec.querySelector('input[data-prop="lsize"]').closest('.row'), 'nothing after the text options');
  });

  test('Add tensor on leg: a new tensor on one selected open leg, the leg carrying on from it', () => {
    settings.snap = true;
    const a = addTensor({ x: 0, y: 0, fill: TOMATO }), o = addOpenLeg(a.id, 'e', { color: OLIVE, sw: 3, dash: true });
    o.label.text = 'i';
    select(o.id);
    const b = $('#right [data-group="leg"] [data-action="splitTensor"]');
    ok(b, 'offered in the leg group'); eq(b.textContent, 'Add tensor on leg');
    clickRight('splitTensor');
    eq(state.tensors.length, 2, 'one new tensor');
    const t = state.tensors.find(x => x.id !== a.id);
    eq([t.x, t.y], [96, 0], 'one link length along the leg (like MPS neighbours), on the grid');
    eq(t.fill, TOMATO, 'in the colour of its neighbour');
    ok(sel.has(t.id) && sel.size === 1, 'the new tensor is selected');
    ok(!legById(o.id), 'the old leg is gone');
    const link = state.legs.find(l => l.b), open = state.legs.find(l => !l.b);
    eq([link.a, link.b], [a.id, t.id], 'linked to the old tensor');
    eq(open.a, t.id, 'an open leg carries on from it');
    ok(open.end[0] > 0 && Math.abs(open.end[1]) < 1e-6, 'in the same direction');
    eq([open.color, open.sw, open.dash, open.label.text], [OLIVE, 3, true, 'i'], 'with the old style and label');
    eq([link.color, link.sw, link.dash], [OLIVE, 3, true]);
    // a turned leg, and the other cases
    const c = addTensor({ x: 0, y: 300 }), n = addOpenLeg(c.id, 'ne'); select(n.id); clickRight('splitTensor');
    const u = state.tensors[state.tensors.length - 1];
    ok(u.x > c.x && u.y < c.y && Math.abs((u.x - c.x) + (u.y - c.y)) < SNAP, 'along a diagonal leg too');
    const l = addLink(a.id, c.id); select(l.id);
    eq($('#right [data-action="splitTensor"]').textContent, 'Add tensor on link', 'a link keeps "Add tensor on link"');
    select(o.id === open.id ? a.id : open.id, a.id);
    ok(!$('#right [data-action="splitTensor"]'), 'not with tensors selected too');
  });

  test('Lines has no Position, Offset, label side or Bend options (drag the label or the middle handle instead)', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
    const l = addLink(a.id, b.id, { label: { text: '\\chi' } }), o = addOpenLeg(a.id, 'n');
    for (const ids of [[l.id], [o.id], [l.id, o.id]]) {
      select(...ids);
      ok($$('#right h2').some(h => /^Lines/.test(h.textContent)), 'Lines shown');
      for (const p of ['lt', 'loff', 'bend']) ok(!$(`#right [data-prop="${p}"]`), `no ${p} control`);
      ok(!$('#right [data-action="flipLabel"]'), 'no "Label to other side"');
      ok(!/Position|Offset|Bend|other side/.test($('#right').textContent), 'none of the words either');
      ok($('#right input[data-prop="lsize"]') && $('#right input[data-prop="lw"]') && $('#right .sw[data-field="legColor"]'), 'text, width and colour stay');
    }
    select(o.id); ok($('#right input[data-prop="llen"]'), 'open legs keep Length');
    const sub = $('#right .sw[data-field="legColor"]').closest('.swatches').previousElementSibling;
    eq(sub.textContent, 'Color', 'the line colours are headed "Color"');
    ok(!$$('#right .sub').some(s => s.textContent === 'Line'), 'not "Line"');
  });

  test('Cut turns a link into two open legs, one on each tensor', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
    const l = addLink(a.id, b.id, { color: TOMATO, label: { text: '\\chi', t: 0.3 } });
    select(l.id);
    const btn = $('#right .actgroup[data-group="leg"] [data-action="cut"]');
    ok(btn, 'Cut is a leg option'); eq(btn.textContent, 'Cut');
    clickRight('cut');
    ok(!legById(l.id), 'link gone');
    const [oa, ob] = openLegs();
    eq([oa.a, ob.a], [a.id, b.id], 'one on each tensor');
    const ga = legGeom(oa), gb = legGeom(ob);
    near(ga.p0[0], 24, 0.3); near(ga.p1[0], 24 + LEG_OUT, 0.3, 'a points towards b');
    near(gb.p0[0], 120, 0.3); near(gb.p1[0], 120 - LEG_OUT, 0.3, 'b points towards a');
    ok(gb.p1[0] - ga.p1[0] > 8, 'a gap where it was cut');
    eq([oa.color, ob.color], [TOMATO, TOMATO], 'same style');
    eq([oa.label.text, ob.label.text], ['\\chi', '\\chi'], 'both new legs get the label');
    eq([...sel].sort(), [oa.id, ob.id].sort(), 'the new legs are selected');
  });

  test('Cut works on each selected link, also short and curved ones', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 60, y: 0 }), c = addTensor({ x: 0, y: 200 });
    const short = addLink(a.id, b.id), curved = addLink(a.id, c.id, { bend: 30 }), o = addOpenLeg(a.id, 'w');
    select(o.id);
    ok(!$('#right [data-action="cut"]'), 'nothing to cut on an open leg');
    select(short.id, curved.id, o.id);
    clickRight('cut');
    eq(links().length, 0); eq(openLegs().length, 5);
    const sa = openLegs().find(l => l.a === a.id && norm(l.end)[0] > 0.9), sb = openLegs().find(l => l.a === b.id);
    ok(legGeom(sb).p1[0] - legGeom(sa).p1[0] >= 6, 'short link: the stubs do not meet');
    const fromC = openLegs().find(l => l.a === c.id), g = legGeom(fromC);
    ok(g.p1[1] < g.p0[1], 'curved link: the stub on c points back up the curve');
  });

  test('leg labels left at the old 22 pt default become 28 pt', () => {
    const t = { id: 't1', x: 0, y: 0, shape: 'circle', w: 48, h: 48, rot: 0, fill: 'tomato', stroke: '#222', sw: 4, label: { text: 'A', size: 22, color: null } };
    const l1 = { id: 'l2', a: 't1', b: null, aoA: [0, 0], aoB: [0, 0], end: [0, -48], bend: 0, color: '#222', sw: 4, dash: false, label: { text: '', t: 0.78, off: 16, size: 22, color: '#222' } };
    const l2 = { id: 'l3', a: 't1', b: null, aoA: [0, 0], aoB: [0, 0], end: [0, 48], bend: 0, color: '#222', sw: 4, dash: false, label: { text: 'i', t: 0.78, off: -16, size: 30, color: '#222' } };
    loadDoc({ v: 3, tensors: [t], legs: [l1, l2], texts: [{ id: 'x4', x: 0, y: 99, text: 'hi', size: 22, color: '#222' }], nextId: 5 });
    eq([state.legs[0].label.size, state.legs[0].label.off], [28, 24], 'old default leg label upgraded');
    eq([state.legs[1].label.size, state.legs[1].label.off], [30, -24], 'own size kept; flipped side kept');
    eq([state.tensors[0].label.size, state.texts[0].size], [22, 22], 'tensor labels and text stay 22');
    loadDoc({ v: DOC_VERSION, tensors: [t], legs: [l1], texts: [], nextId: 5 });
    eq(state.legs[0].label.size, 22, 'a 22 chosen in a current drawing stays');
  });

  test('leg labels can be dragged along the leg and away from it, within a margin', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 200, y: 0 });
    const l = addLink(a.id, b.id, { label: { text: 'x' } });
    refreshAll();
    const lab = () => $(`#scene text[data-role="llabel"][data-id="${l.id}"]`);
    const p0 = legLabelPos(l);
    canvasDrag(lab(), toClient(p0), toClient([p0[0] + 40, p0[1] - 20]));
    near(l.label.t, (140 - 24) / 152, 0.01, 'moved along (measured from edge to edge)');
    near(Math.abs(l.label.off), 44, 0.6, 'and farther from the leg');
    const p1 = legLabelPos(l);
    near(p1[0], p0[0] + 40, 0.6); near(p1[1], p0[1] - 20, 0.6, 'label follows the pointer');
    canvasDrag(lab(), toClient(p1), toClient([p1[0], p1[1] - 300]));
    eq(Math.abs(l.label.off), LEG_LABEL_MAX_OFF, 'but no farther than the margin');
    canvasDrag(lab(), toClient(legLabelPos(l)), toClient([100, 30]));
    ok(l.label.off < 0 || legLabelPos(l)[1] > 0, 'can go to the other side');
    near(legLabelPos(l)[1], 30, 0.6);
  });

  test('Lines: Align lines up the selected legs\' labels, as far as each may go from its leg', () => {
    const ts = [0, 60, 192].map(x => addTensor({ x, y: 0 }));
    const ls = ts.map(t => { const o = addOpenLeg(t.id, 's'); o.label = { ...o.label, text: 'd' }; return o; });
    const u = addOpenLeg(ts[0].id, 'n'); // no label
    setLegLabelAt(ls[1], [legLabelPos(ls[1])[0], legGeom(ls[1]).p1[1] + 30]); // one label dragged below its leg
    commit(); refreshAll();
    const btn = how => $(`#right [data-action="alignLabels"][data-how="${how}"]`);
    select(ls[0].id, u.id); ok(!btn('top'), 'one label: nothing to line up');
    select(ls[0].id, ls[1].id);
    const row = btn('top') && btn('top').closest('.row');
    ok(row && row.querySelector('.lbl').textContent === 'Align labels', 'an "Align labels" row under Lines');
    const nm = row.querySelector('.lbl .two').getBoundingClientRect();
    ok(nm.height > 20, '"Align labels" on two lines');
    eq(row.closest('.sec').querySelector('h2').textContent, 'Lines (2)');
    eq(row.querySelectorAll('.ibtn').length, 6, 'the six edge and centre options, no spreads');
    eq(new Set([...row.querySelectorAll('.ibtn')].map(e => Math.round(e.getBoundingClientRect().top))).size, 1, 'on one line');
    ok(Math.abs(nm.top + nm.height / 2 - row.querySelector('.ibtn').getBoundingClientRect().top - row.querySelector('.ibtn').getBoundingClientRect().height / 2) < 2, 'level with the buttons');
    const box = l => legLabelBox(legById(l.id));
    const y0 = legLabelPos(legById(ls[0].id))[1];
    select(...ls.map(l => l.id), u.id); btn('bottom').click();
    for (const l of ls) near(box(l).y1, box(ls[1]).y1, 0.6, 'bottoms lined up, down to the dragged one');
    ok(legLabelPos(legById(ls[0].id))[1] > y0 + 10, 'moved down');
    undo(); near(legLabelPos(legById(ls[0].id))[1], y0, 1e-9, 'one undo step');
    select(...ls.map(l => l.id)); btn('top').click();
    for (const l of ls) near(box(l).y0, box(ls[0]).y0, 0.6, 'tops lined up');
    // left edges 192 pt apart: each goes only as far as it may from its leg
    select(...ls.map(l => l.id)); btn('left').click();
    for (const l of ls) ok(Math.abs(legById(l.id).label.off) <= LEG_LABEL_MAX_OFF, 'within the margin');
    near(box(ls[0]).x0, box(ls[1]).x0, 0.6, 'the near one reaches the leftmost');
    eq(legById(ls[2].id).label.off, -LEG_LABEL_MAX_OFF, 'the far one goes as far as it may');
    ok(box(ls[2]).x0 > box(ls[0]).x0 + 10, 'and stops there');
  });

  test('Lines: Place label puts each selected label left / right of the leg\'s middle, above / below its end', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 192, y: 0 }), c = addTensor({ x: 96, y: 200 });
    const o = addOpenLeg(a.id, 's'), lk = addLink(a.id, b.id), v = addLink(a.id, c.id), bare = addOpenLeg(b.id, 's');
    for (const l of [o, lk, v]) l.label = { ...l.label, text: 'd' };
    commit(); refreshAll();
    select(bare.id); ok(!$('#right [data-action="placeLabel"]'), 'no label: no Place');
    select(o.id);
    const row = $('#right [data-action="placeLabel"]').closest('.row');
    eq(row.querySelector('.lbl').textContent, 'Place label');
    eq([...row.querySelectorAll('.ibtn')].map(e => e.dataset.dir), ['left', 'right', 'top', 'bottom']);
    ok(!$('#right [data-action="alignLabels"]'), 'one label: no Align labels');
    const box = l => legLabelBox(legById(l.id)), place = (l, dir) => { select(l.id); $(`#right [data-action="placeLabel"][data-dir="${dir}"]`).click(); };
    const g = legGeom(o), clear = o.sw / 2 + LABEL_GAP, mid = (p, q) => (p + q) / 2;
    place(o, 'bottom');
    near(box(o).y0, g.p1[1] + clear, 0.6, 'below the free end, clear of it');
    near(mid(box(o).x0, box(o).x1), g.p1[0], 0.6, 'centred under it');
    place(o, 'left');
    near(box(o).x1, g.p0[0] - clear, 0.6, 'left of the leg');
    near(mid(box(o).y0, box(o).y1), mid(g.p0[1], g.p1[1]), 0.6, 'beside its middle');
    place(o, 'right');
    near(box(o).x0, g.p0[0] + clear, 0.6, 'right of it');
    undo(); near(box(o).x1, g.p0[0] - clear, 0.6, 'one undo step a click');
    const gl = legGeom(lk);
    place(lk, 'top');
    near(box(lk).y1, gl.p0[1] - clear, 0.6, 'a level link: above its middle');
    near(mid(box(lk).x0, box(lk).x1), mid(gl.p0[0], gl.p1[0]), 0.6);
    const gv = legGeom(v);
    place(v, 'bottom');
    ok(Math.abs(legById(v.id).label.off) <= LEG_LABEL_MAX_OFF, 'a slanted link: within its limits');
    ok(mid(box(v).y0, box(v).y1) > mid(gv.p0[1], gv.p1[1]) + 20, 'towards its lower end');
    select(o.id, lk.id); $('#right [data-action="placeLabel"][data-dir="bottom"]').click();
    ok(box(o).y0 > legGeom(legById(o.id)).p1[1] && box(lk).y0 > legGeom(legById(lk.id)).p0[1], 'several at once');
  });

  test('Place label beside a slanted link\'s middle anchor, clear of the line, not at its ends', () => {
    // the screenshot: a W of links between circles
    const p = [[0, 0], [72, 216], [144, 48], [216, 192], [192, -48]].map(([x, y]) => addTensor({ x, y, fill: TOMATO }));
    const ls = [[0, 1], [1, 2], [0, 3], [3, 4]].map(([i, j]) => { const l = addLink(p[i].id, p[j].id); l.label = { ...l.label, text: '\\chi' }; return l; });
    commit(); refreshAll();
    const box = l => legLabelBox(legById(l.id)), mid = l => geomAt(legGeom(legById(l.id)), 0.5).p;
    // the line's x at height y (straight links)
    const xAt = (l, y) => { const g = legGeom(legById(l.id)); return g.p0[0] + (g.p1[0] - g.p0[0]) * (y - g.p0[1]) / (g.p1[1] - g.p0[1]); };
    for (const dir of ['left', 'right']) {
      select(...ls.map(l => l.id)); $(`#right [data-action="placeLabel"][data-dir="${dir}"]`).click();
      for (const l of ls) {
        const b = box(l), m = mid(l), cy = (b.y0 + b.y1) / 2;
        near(cy, m[1], 0.6, `${dir}: level with the middle anchor`);
        const edge = Math.min(...[b.y0, b.y1].map(y => xAt(l, y))), far = Math.max(...[b.y0, b.y1].map(y => xAt(l, y)));
        if (dir === 'left') { ok(b.x1 <= edge - LABEL_GAP + 0.6, 'left of the line all along the label'); ok(b.x1 >= edge - LABEL_GAP - 6, 'and close to it (the line\'s width in between)'); }
        else { ok(b.x0 >= far + LABEL_GAP - 0.6, 'right of the line all along the label'); ok(b.x0 <= far + LABEL_GAP + 6, 'and close to it (the line\'s width in between)'); }
      }
    }
  });

  test('typing a leg label shows Place label / Align labels at once, and the typing carries on', () => {
    const a = addTensor({ x: 0, y: 0 }), o = addOpenLeg(a.id, 's'), q = addOpenLeg(a.id, 'e');
    commit(); select(o.id, q.id);
    ok(!$('#right [data-action="placeLabel"]'), 'no labels yet: no options');
    const type = s => { const f = document.activeElement; f.value = s; f.setSelectionRange(s.length, s.length); f.dispatchEvent(new Event('input', { bubbles: true })); };
    const f0 = $('#right input[data-prop="llabel"]'); f0.focus();
    type('d');
    ok($('#right [data-action="placeLabel"]') && $('#right [data-action="alignLabels"]'), 'Place label and Align labels right away');
    eq(document.activeElement && document.activeElement.dataset.prop, 'llabel', 'still typing in the label box');
    eq([document.activeElement.selectionStart, document.activeElement.selectionEnd], [1, 1], 'the caret where it was');
    type('d_1');
    eq(document.activeElement.dataset.prop, 'llabel'); eq(legById(o.id).label.text, 'd_1');
    type('');
    ok(!$('#right [data-action="placeLabel"]'), 'cleared: the options go');
    eq(document.activeElement.dataset.prop, 'llabel', 'and the box keeps the typing');
    document.activeElement.blur();
    undo(); eq(legById(o.id).label.text, 'd_1', 'clearing it is an undo step');
    undo(); eq(legById(o.id).label.text, 'd', 'and so is writing it');
  });

  test('an open leg\'s label can go as far past the leg\'s end as to its side', () => {
    const a = addTensor({ x: 0, y: 0 }), o = addOpenLeg(a.id, 's');
    o.label = { ...o.label, text: 'd' }; refreshAll();
    const lab = () => $(`#scene text[data-role="llabel"][data-id="${o.id}"]`), end = legGeom(o).p1;
    canvasDrag(lab(), toClient(legLabelPos(o)), toClient([end[0], end[1] + 40]));
    near(legLabelPos(o)[1], end[1] + 40, 0.6, 'well clear of the end, under the pointer');
    near(legLabelPos(o)[0], end[0], 0.6, 'straight below it');
    canvasDrag(lab(), toClient(legLabelPos(o)), toClient([end[0], end[1] + 300]));
    near(legLabelPos(o)[1], end[1] + LEG_LABEL_MAX_OFF, 0.6, 'but no farther than the margin');
  });

  test('contracting via a leg makes straight legs, side by side when there already is one', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 }), c = addTensor({ x: 288, y: 0 });
    addLink(a.id, b.id);
    select(a.id, b.id, c.id); clickRight('connect');
    ok(links().every(l => l.bend === 0), 'all straight');
    const [first, second] = linksBetween(a.id, b.id);
    near(Math.abs(geomAt(legGeom(second), 0.5).p[1] - geomAt(legGeom(first), 0.5).p[1]), LANE_GAP, 1e-6, 'beside the existing link, not on it');
    const o = addOpenLeg(a.id, 'e');
    select(o.id, b.id); clickRight('contractVia');
    ok(links().every(l => l.bend === 0), 'contract via this leg: straight too');
    eq(new Set(linksBetween(a.id, b.id).map(l => Math.round(geomAt(legGeom(l), 0.5).p[1]))).size, 3, 'three separate lanes');
  });

  test('Contract: a leg that pointed towards the kept tensor comes out on the side its tensor was, level with it', () => {
    // the screenshot: a tall rectangle left of a circle, the circle linked down to a second circle; both orders of
    // making the two circles (which way a lane counts as positive depends on their ids)
    for (const lowerFirst of [false, true]) {
    reset(); settings.snap = true;
    const Lr = addTensor({ x: -132, y: 108, shape: 'rect', w: 48, h: 264 });
    const D0 = lowerFirst ? addTensor({ x: 0, y: 96 }) : null, C = addTensor({ x: 0, y: 0 });
    const D = D0 || addTensor({ x: 0, y: 96 }), Rr = addTensor({ x: 132, y: 108, shape: 'rect', w: 48, h: 264 });
    for (const [p, q] of [[Lr, C], [C, Rr], [C, D], [Lr, D], [D, Rr]]) addLink(p.id, q.id);
    const ldId = linksBetween(Lr.id, D.id)[0].id;
    const o = addOpenLeg(Lr.id, 'e'); o.aoA = [0, 108]; // the rectangle's lower leg, pointing right
    levelLegs(state.legs.map(l => l.id)); commit();
    select(Lr.id, C.id); clickRight('merge');
    eq(state.tensors.map(t => t.id).sort(), [C.id, D.id, Rr.id].sort(), 'the rectangle went into the circle');
    const g = legGeom(legById(o.id));
    near(g.p0[0], -24, 0.3); near(g.p0[1], 0, 0.3, "out of the circle's left, where the rectangle was");
    near(g.p1[1], 0, 1e-6, 'pointing left, horizontal');
    near(g.p0[0] - g.p1[0], LEG_OUT, 0.3, 'the usual length');
    const cd = linksBetween(C.id, D.id);
    eq(cd.length, 2, 'two links down to the lower circle');
    for (const l of cd) { const h = legGeom(l); near(h.p0[0], h.p1[0], 1e-6, 'side by side, straight down'); }
    const ld = cd.find(l => l.id === ldId), cd0 = cd.find(l => l.id !== ldId);
    ok(legGeom(ld).p0[0] < legGeom(cd0).p0[0] - 6, 'the rectangle\'s link on the left, the side the rectangle was on');
    near(legGeom(cd0).p0[0], 0, 1e-6, 'the circle\'s own link stays put');
    }
  });

  test('Contract puts the moved legs on the side where their tensor was', () => {
    const l = addTensor({ x: -96, y: 0 }), k = addTensor({ x: 0, y: 0 }), r = addTensor({ x: 96, y: 0 });
    addLink(l.id, k.id); addLink(k.id, r.id);
    const ul = addOpenLeg(l.id, 'n'), uk = addOpenLeg(k.id, 'n'), ur = addOpenLeg(r.id, 'n'), dl = addOpenLeg(l.id, 's');
    const own = JSON.stringify(uk);
    select(l.id, r.id, k.id); clickRight('merge');
    eq(state.tensors.map(t => t.id), [k.id]);
    eq(JSON.stringify(legById(uk.id)), own, 'the kept tensor’s own leg stays');
    const x0 = id => legGeom(legById(id)).p0[0];
    near(x0(ul.id), -LANE_GAP, 1e-6, 'leg from the left tensor leaves on the left');
    near(x0(ur.id), LANE_GAP, 1e-6, 'leg from the right tensor leaves on the right');
    near(x0(dl.id), -LANE_GAP, 1e-6, 'on the left even with nothing else going down');
    for (const id of [ul.id, ur.id, dl.id]) { const g = legGeom(legById(id)); near(g.p0[0], g.p1[0], 1e-6, 'still straight up / down'); near(outlineDepth(k, g.p0), 0, 0.3, 'from the edge'); }
  });

  /* ======================================================================
     Contract boxes
     ====================================================================== */
  const boxBBox = b => { const xs = b.pts.map(p => p[0]), ys = b.pts.map(p => p[1]); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; };
  const row3 = () => [-96, 0, 96].map(x => addTensor({ x, y: 0 }));

  test('Misc adds a rounded rectangle contract box: very pale, black dashed 3 pt edge, below everything', () => {
    const [a] = row3(); addOpenLeg(a.id, 'n');
    $('#btnBoxRect').click();
    eq(state.boxes.length, 1);
    const b = state.boxes[0];
    eq([...sel], [b.id], 'selected');
    const el = $(`#boxes path[data-id="${b.id}"]`);
    ok(el && $('#boxes').compareDocumentPosition($('#scene')) & Node.DOCUMENT_POSITION_FOLLOWING, 'on the box layer, below the tensors and legs');
    eq(el.getAttribute('fill'), '#efedfd', 'very pale mediumslateblue');
    eq(el.getAttribute('stroke'), '#000000', 'black edge');
    eq(+el.getAttribute('stroke-width'), 3, '3 pt');
    eq(el.getAttribute('stroke-dasharray'), '9 6', 'dashed edge');
    ok(/C/.test(el.getAttribute('d')), 'rounded corners');
    const icon = $('#btnBoxRect svg'), icon2 = $('#btnBoxHand svg');
    ok(icon && icon2, 'both buttons have a picture');
    ok($('#btnBoxHand').getBoundingClientRect().top >= $('#btnBoxRect').getBoundingClientRect().bottom, 'one above the other');
  });

  test('Hand-drawn: drag a loop on the canvas, smoothed out; Esc or a click cancels', () => {
    $('#btnBoxHand').click();
    ok(svgEl.classList.contains('drawmode') && $('#btnBoxHand').classList.contains('on'), 'drawing mode on');
    const cur = css(svgEl, 'cursor');
    ok(/^url\("data:image\/svg\+xml/.test(cur) && /tomato/.test(cur) && /3 23/.test(cur), 'the cursor is the little pen, tip on the pointer: ' + cur.slice(-40));
    ok(/^url/.test(css($('#scene'), 'cursor')), 'over the drawing too');
    // a shaky hand: ±5 pt wobble on an ellipse
    const loop = Array.from({ length: 121 }, (_, i) => { const a = i / 120 * 2 * Math.PI, w = i % 120 === 0 ? 0 : (i % 2 ? 5 : -5); return toClient([(100 + w) * Math.cos(a), (60 + w) * Math.sin(a)]); });
    ptr('pointerdown', svgEl, loop[0]);
    loop.slice(1).forEach(p => ptr('pointermove', svgEl, p));
    ptr('pointerup', svgEl, loop[loop.length - 1]);
    eq(state.boxes.length, 1, 'box made');
    const b = state.boxes[0];
    eq(b.shape, 'hand');
    ok(b.pts.length >= 6, 'follows the drawn line');
    const bb = boxBBox(b);
    near(bb.x1 - bb.x0, 200, 6); near(bb.y1 - bb.y0, 120, 6);
    const off = b.pts.map(p => Math.hypot(p[0] / 100, p[1] / 60) - 1);
    ok(Math.max(...off.map(Math.abs)) < 0.03, 'the wobble is smoothed away: ' + Math.max(...off.map(Math.abs)).toFixed(3));
    ok(!svgEl.classList.contains('drawmode'), 'back to normal afterwards');
    eq([...sel], [b.id]);
    $('#btnBoxHand').click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    ok(!drawMode, 'Esc cancels');
    $('#btnBoxHand').click();
    const c = toClient([300, 300]);
    ptr('pointerdown', svgEl, c); ptr('pointerup', svgEl, c);
    eq(state.boxes.length, 1, 'a click draws nothing');
  });

  test('Contract box fits snugly round the selected tensors, without narrowing in between', () => {
    const ts = row3();
    addTensor({ x: 0, y: 200 }); // one more, not selected
    select(...ts.map(t => t.id));
    const btn = $('#right .actgroup[data-group="box"] [data-action="boxFit"]');
    ok(btn, 'Contract box under its own group'); eq(btn.textContent, 'Contract box');
    ok($('#right [data-group="box"] .acticon svg rect[stroke-dasharray]'), 'with a small dashed box picture');
    clickRight('boxFit');
    const b = state.boxes[0];
    eq(tensorsInBox(b).map(t => t.id).sort(), ts.map(t => t.id).sort(), 'all three inside, not the far one');
    for (const t of ts) for (const p of boxRing(t)) ok(pointInPoly([p[0] - Math.sign(p[0] - t.x) * 0.5, p[1] - Math.sign(p[1] - t.y) * 0.5], b.pts), 'outlines inside with room');
    const bb = boxBBox(b);
    near(bb.x1 - bb.x0, 192 + 48 + 2 * (BOX_PAD + 2), 1.5, 'snug: width');
    near(bb.y1 - bb.y0, 48 + 2 * (BOX_PAD + 2), 1.5, 'snug: height');
    // how tall the box is along the vertical line at x
    const tall = x0 => { const x = x0 + 0.013, ys = []; b.pts.forEach((p, i) => { const q = b.pts[(i + 1) % b.pts.length]; if ((p[0] - x) * (q[0] - x) < 0) ys.push(p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0])); }); return Math.max(...ys) - Math.min(...ys); };
    for (const x of [-48, 48]) ok(tall(x) >= tall(0) - 1, `as tall between the tensors as at them (${tall(x).toFixed(1)}, ${tall(0).toFixed(1)})`);
    eq(b.shape, 'fit');
    ok(!pointInPoly([0, 200], b.pts));
    eq([...sel], [b.id]);
    select(ts[0].id);
    ok(!$('#right [data-action="boxFit"]'), 'needs two or more tensors');
  });

  test('Add to box stretches a box over tensors outside it', () => {
    const [a, b, c] = row3();
    select(a.id, b.id); clickRight('boxFit');
    const box = state.boxes[0];
    ok(!pointInPoly([c.x, c.y], box.pts), 'c starts outside');
    select(box.id, a.id);
    ok(!$('#right [data-action="boxAdd"]'), 'nothing to add when the tensors are already in');
    select(box.id, c.id);
    clickRight('boxAdd');
    eq(tensorsInBox(box).map(t => t.id).sort(), [a.id, b.id, c.id].sort(), 'now all three are in');
  });

  test('Remove from box shrinks a box so the selected tensors in it are left out', () => {
    const [a, b, c] = row3(); addLink(a.id, b.id); addLink(b.id, c.id);
    const d = addTensor({ x: 0, y: 192 });
    select(a.id, b.id, c.id); clickRight('boxFit');
    const box = state.boxes[0];
    select(box.id, d.id);
    ok(!$('#right [data-action="boxRemove"]'), 'not for a tensor outside the box');
    select(box.id, a.id, b.id, c.id);
    ok(!$('#right [data-action="boxRemove"]'), 'not when nothing would stay in the box');
    select(box.id, c.id);
    const btn = $('#right .actgroup[data-group="box"] [data-action="boxRemove"]');
    ok(btn, 'a contract box option'); eq(btn.textContent, 'Remove from box');
    clickRight('boxRemove');
    eq(tensorsInBox(box).map(t => t.id).sort(), [a.id, b.id].sort(), 'c is out');
    ok(outlinePoly(c, BOX_CARVE - 1.5).every(p => !pointInPoly(p, box.pts)), 'with some room');
    eq([...sel], [box.id], 'the box stays selected');
    eq(state.tensors.length, 4, 'no tensor deleted');
    undo(); eq(tensorsInBox(boxById(box.id)).length, 3, 'one undo step');
    select(box.id, b.id); clickRight('boxRemove'); // the middle one
    eq(tensorsInBox(boxById(box.id)).map(t => t.id).sort(), [a.id, c.id].sort(), 'the middle one is out, the ends stay');
  });

  test('Contract box keeps every leg between its tensors inside, with room, and keeps out the others', () => {
    // a tree like a TTN: top, α, β, four at the bottom; box: top, β and the three bottom-right ones
    const top = addTensor({ x: 0, y: 0 }), al = addTensor({ x: -156, y: 144 }), be = addTensor({ x: 156, y: 144 });
    const bot = [-240, -72, 72, 240].map(x => addTensor({ x, y: 288 }));
    addLink(top.id, al.id); addLink(top.id, be.id);
    addLink(al.id, bot[0].id); addLink(al.id, bot[1].id); addLink(be.id, bot[2].id); addLink(be.id, bot[3].id);
    const bent = addLink(top.id, be.id); bent.bend = 40; // a curvy leg inside the box too
    const pick = [top, be, bot[1], bot[2], bot[3]];
    select(...pick.map(t => t.id)); clickRight('boxFit');
    const b = state.boxes[0], ids = new Set(pick.map(t => t.id));
    eq(tensorsInBox(b).map(t => t.id).sort(), [...ids].sort(), 'just the picked tensors');
    const half = 24 + 2 + BOX_PAD - 2; // a band as wide as the tensors along each leg
    for (const l of links().filter(q => ids.has(q.a) && ids.has(q.b))) {
      const g = legGeom(l);
      for (let i = 0; i <= 10; i++) {
        const { p, d } = geomAt(g, i / 10), n = [-d[1], d[0]];
        ok(pointInPoly(p, b.pts), 'the leg is inside');
        ok(pointInPoly([p[0] + n[0] * half, p[1] + n[1] * half], b.pts) && pointInPoly([p[0] - n[0] * half, p[1] - n[1] * half], b.pts), 'with room on both sides');
      }
    }
    for (const t of [al, bot[0]]) ok(outlinePoly(t).every(p => !pointInPoly(p, b.pts)), 'tensors left out stay outside');
    ok(outlinePoly(al, BOX_CARVE - 1.5).every(p => !pointInPoly(p, b.pts)), 'with some room');
  });

  // largest turn (degrees) between neighbouring little pieces of a drawn closed curve
  const sharpest = cmds => {
    const pts = []; let cur = null;
    for (const c of cmds) {
      if (c[0] === 'M') cur = [c[1], c[2]];
      if (c[0] === 'L') { pts.push(cur); cur = [c[1], c[2]]; }
      if (c[0] === 'C') { const [x1, y1, x2, y2, x, y] = c.slice(1); for (let i = 0; i < 24; i++) { const t = i / 24, u = 1 - t; pts.push([u * u * u * cur[0] + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x, u * u * u * cur[1] + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y]); } cur = [x, y]; }
    }
    const q = pts.filter((p, i) => Math.hypot(p[0] - pts[(i + 1) % pts.length][0], p[1] - pts[(i + 1) % pts.length][1]) > 0.05);
    let worst = 0;
    for (let i = 0; i < q.length; i++) {
      const a = q[(i - 1 + q.length) % q.length], b = q[i], c = q[(i + 1) % q.length];
      const t1 = Math.atan2(b[1] - a[1], b[0] - a[0]), t2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
      worst = Math.max(worst, Math.abs(Math.atan2(Math.sin(t2 - t1), Math.cos(t2 - t1))) * 180 / Math.PI);
    }
    return worst;
  };
  test('Contract box outlines have no sharp corners', () => {
    const top = addTensor({ x: 0, y: 0 }), al = addTensor({ x: -156, y: 144 }), be = addTensor({ x: 156, y: 144 });
    const bot = [-240, -72, 72, 240].map(x => addTensor({ x, y: 288 }));
    for (const [a, c] of [[top, al], [top, be], [al, bot[0]], [al, bot[1]], [be, bot[2]], [be, bot[3]]]) addLink(a.id, c.id);
    const b = fitBox([top, be, bot[1], bot[2], bot[3]].map(t => t.id));
    ok(sharpest(boxCmds(b)) < 8, 'fitted box: sharpest turn ' + sharpest(boxCmds(b)).toFixed(1) + '°');
    const spacing = b.pts.map((p, i) => Math.hypot(p[0] - b.pts[(i + 1) % b.pts.length][0], p[1] - b.pts[(i + 1) % b.pts.length][1]));
    ok(Math.max(...spacing) < 3 * Math.min(...spacing) + 1, 'points spread evenly along it');
    // uneven points (as from an old box) are drawn smoothly too
    const uneven = [[0, 0], [200, 0], [204, 2], [206, 6], [206, 100], [0, 100]];
    ok(sharpest(smoothClosedCmds(uneven)) < 30, 'uneven points: sharpest turn ' + sharpest(smoothClosedCmds(uneven)).toFixed(1) + '°');
  });

  test('Contract box around a 2×2 block has no notch', () => {
    const q = [[-48, -48], [48, -48], [-48, 48], [48, 48]].map(([x, y]) => addTensor({ x, y }));
    select(...q.map(t => t.id)); clickRight('boxFit');
    const b = state.boxes[0];
    for (const p of [[0, -48], [0, 48], [-48, 0], [48, 0], [0, 0]]) ok(pointInPoly(p, b.pts), `${p} is inside`);
  });

  test('Add to box joins a tensor to a box with nothing in it yet', () => {
    $('#btnBoxRect').click();
    const box = state.boxes[0], c = addTensor({ x: 216, y: 0 });
    const corners = box.pts.map(p => [p[0] * 0.8, p[1] * 0.8]);
    select(box.id, c.id); clickRight('boxAdd');
    eq(tensorsInBox(box).map(t => t.id), [c.id], 'tensor taken in');
    ok(corners.every(p => pointInPoly(p, box.pts)), 'the old box is still covered');
  });

  test('Refit box fits a box again around the tensors still in it', () => {
    const [a, b, c] = row3();
    select(a.id, b.id, c.id); clickRight('boxFit');
    const box = state.boxes[0], w0 = boxBBox(box).x1 - boxBBox(box).x0;
    deleteIds([c.id]);
    select(box.id);
    clickRight('boxRefit');
    const bb = boxBBox(box);
    near(w0 - (bb.x1 - bb.x0), 96, 1.5, 'shrunk by the deleted tensor');
    eq(tensorsInBox(box).map(t => t.id).sort(), [a.id, b.id].sort());
    deleteIds([a.id, b.id]); select(box.id);
    ok(!$('#right [data-action="boxRefit"]'), 'no refit for an empty box');
  });

  test('contract box: Color, Edge and Width rows like a tensor\'s, colours with dashed edges', () => {
    const [a, b] = row3();
    select(a.id, b.id); clickRight('boxFit');
    const sec = $$('#right .sec').find(s => s.querySelector('h2').textContent === 'Contract box');
    eq([...sec.querySelectorAll('.row .lbl')].map(s => s.textContent), ['Color', 'Edge', 'Width']);
    const fill = sec.querySelector('.sw.pale').closest('.swatches'), edge = sec.querySelector('.sw[data-field="boxStroke"]').closest('.swatches');
    for (const [name, pal, n] of [['color', fill, 6], ['edge', edge, 7]]) {
      const sws = [...pal.children];
      eq(sws.length, n, `${name}: ${n} choices`);
      eq(new Set(sws.map(s => Math.round(s.getBoundingClientRect().top))).size, 1, `${name}: one line`);
    }
    for (const sw of sec.querySelectorAll('.sw.pale')) {
      eq(css(sw, 'border-top-style'), 'dashed', `${sw.dataset.color}: dashed edge`);
      eq(cssHex(css(sw, 'border-top-color')), sw.dataset.color, 'in its own colour');
    }
  });

  test('selecting things inside a contract box: their halo shows over the box\'s fill, behind the things', () => {
    const [a, b] = row3();
    const l = addLink(a.id, b.id);
    select(a.id, b.id); clickRight('boxFit');
    const box = state.boxes[0];
    select(a.id, l.id);
    const after = (x, y) => !!(x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING);
    ok(after($('#boxes'), $('#halo')) && after($('#halo'), $('#scene')), 'boxes, then halos, then everything else');
    ok($('#halo').children.length >= 2, 'the tensor and the link have halos');
    // a selected box's own halo stays under the boxes, behind its dashed edge
    select(box.id);
    ok($('#boxHalo').children.length === 1 && !$('#halo').children.length, 'its halo on the layer under the boxes');
    ok(after($('#boxHalo'), $('#boxes')), 'under them');
    // Fit still sees the whole drawing, boxes included
    const v0 = { ...view };
    view.k = 3; applyView(); fitView();
    const bb = boxBBox(box), r = svgEl.getBoundingClientRect(), c0 = toClient([bb.x0, bb.y0]), c1 = toClient([bb.x1, bb.y1]);
    ok(c0[0] >= r.left && c0[1] >= r.top && c1[0] <= r.right && c1[1] <= r.bottom, 'Fit shows the whole box');
    Object.assign(view, v0); applyView(); // the next tests expect the usual view
  });

  test('contract box: no colour, like no edge on a tensor; still picked by a click inside', () => {
    const [a, b] = row3();
    select(a.id, b.id); clickRight('boxFit');
    const box = state.boxes[0];
    select(box.id);
    const none = $('#right .sw[data-field="boxColor"]');
    eq(none.dataset.color, 'none', 'first choice: none');
    ok(none.classList.contains('none'), 'the same look as no edge');
    select(a.id); const edgeNone = $('#right .sw[data-field="stroke"][data-color="none"]');
    eq(css(edgeNone, 'background-image'), (select(box.id), css($('#right .sw[data-field="boxColor"][data-color="none"]'), 'background-image')), 'same icon');
    $('#right .sw[data-field="boxColor"][data-color="none"]').click();
    eq(boxById(box.id).color, 'none');
    ok($('#right .sw[data-field="boxColor"][data-color="none"]').classList.contains('on'), 'shown as chosen');
    ok(!$('#right .sw.custom[data-pick="boxColor"]').classList.contains('on'), 'not as a custom colour');
    const it = buildScene(null, true).find(q => q.role === 'box');
    eq(it.fill, 'none', 'drawn without a fill');
    ok(!/pointer-events/.test(itemSVG(it, false)), 'exports: just no fill');
    // a click inside (away from the tensors) still finds the box
    const bb = boxBBox(boxById(box.id)), inside = [(bb.x0 + bb.x1) / 2, bb.y0 + 6];
    const hit = document.elementFromPoint(...toClient(inside));
    ok(hit && hit.dataset.role === 'box' && hit.dataset.id === box.id, 'the box takes clicks inside');
    undo(); ok(boxById(box.id).color !== 'none', 'one undo step');
  });

  test('a contract box can be recoloured, moved, resized, copied, exported and deleted', async () => {
    const [a, b] = row3();
    select(a.id, b.id); clickRight('boxFit');
    const box = state.boxes[0];
    const sws = $$('#right .sw.pale[data-field="boxColor"]');
    eq(sws.map(s => s.dataset.color), PALETTE, 'pale versions of the palette');
    eq(sws.map(s => cssHex(getComputedStyle(s).backgroundColor)), PALETTE.map(c => paleOf(c)), 'shown pale');
    eq(paleOf(TOMATO), '#ffece9', 'very pale');
    $(`#right .sw.pale[data-color="${TOMATO}"]`).click();
    eq(box.color, TOMATO);
    eq($(`#boxes path[data-id="${box.id}"]`).getAttribute('fill'), paleOf(TOMATO));
    ok(!$('#right [data-prop="boxDash"]') && !/dashed/.test($('#right').textContent.split('Contract box').pop()), 'no switch for the dashes');
    $(`#right .sw[data-field="boxStroke"][data-color="${OLIVE}"]`).click();
    eq(box.stroke, OLIVE, 'edge colour can change');
    const el = $(`#boxes path[data-id="${box.id}"]`);
    eq(el.getAttribute('stroke'), OLIVE); eq(el.getAttribute('stroke-dasharray'), '9 6', 'always dashed');
    // move by dragging its inside
    select();
    const pts0 = deepClone(box.pts), inside = toClient([0, 30]);
    canvasDrag($(`#boxes path[data-id="${box.id}"]`), inside, [inside[0] + 24 * view.k, inside[1]]);
    near(box.pts[0][0], pts0[0][0] + 24, 1e-6, 'moved');
    eq(a.x, -96, 'tensors stay where they are');
    // resize with the selection box
    const w0 = boxBBox(box).x1 - boxBBox(box).x0;
    select(box.id); dragHandle('e', [24, 0]);
    near(boxBBox(box).x1 - boxBBox(box).x0, w0 + 24, 0.01, 'resized');
    // duplicate, export, delete
    select(box.id); clickRight('duplicate');
    eq(state.boxes.length, 2, 'duplicated');
    const svg = prepareExport().body;
    ok(svg.indexOf(paleOf(TOMATO)) >= 0, 'in the export');
    sel.clear(); await exportPDF();
    eq(downloads.length, 1, 'PDF with boxes');
    deleteIds(state.boxes.map(x => x.id));
    eq(state.boxes.length, 0, 'deleted');
  });

  test('Add to box takes in a selected loop (and its tensor)', () => {
    const [a, b, c] = row3(); addLink(a.id, b.id); addLink(b.id, c.id);
    const o1 = addOpenLeg(a.id, 'n'), o2 = addOpenLeg(a.id, 'w'), loop = contractTogether(o1.id, o2.id);
    select(a.id, b.id); clickRight('boxFit');
    const box = state.boxes[0], tip = () => geomAt(legGeom(loop), 0.5).p;
    ok(!pointInPoly(tip(), box.pts), 'the loop starts outside');
    select(box.id, b.id);
    ok(!$('#right [data-action="boxAdd"]'), 'nothing to add');
    select(box.id, loop.id);
    clickRight('boxAdd');
    ok(legPoly(loop).every(p => pointInPoly(p, box.pts)), 'the loop is in now');
    eq(tensorsInBox(box).map(t => t.id).sort(), [a.id, b.id].sort(), 'the same tensors');
    eq([...sel], [box.id]);
    // a loop on a tensor outside the box brings its tensor in too
    const o3 = addOpenLeg(c.id, 'n'), o4 = addOpenLeg(c.id, 'e'), loop2 = contractTogether(o3.id, o4.id);
    select(box.id, loop2.id); clickRight('boxAdd');
    ok(pointInPoly([c.x, c.y], box.pts) && legPoly(loop2).every(p => pointInPoly(p, box.pts)), 'tensor and loop in');
  });

  test('Remove from box leaves a selected loop out, its tensor stays in', () => {
    const [a, b] = row3(); addLink(a.id, b.id);
    const o1 = addOpenLeg(a.id, 'n'), o2 = addOpenLeg(a.id, 'w'), loop = contractTogether(o1.id, o2.id);
    const o3 = addOpenLeg(b.id, 'n'), o4 = addOpenLeg(b.id, 'e'), keep = contractTogether(o3.id, o4.id);
    select(a.id, b.id, loop.id, keep.id); clickRight('boxFit');
    const box = state.boxes[0], tip = l => geomAt(legGeom(l), 0.5).p;
    ok(pointInPoly(tip(loop), box.pts) && pointInPoly(tip(keep), box.pts), 'both loops start in the box');
    const o5 = addOpenLeg(b.id, 's'), o6 = addOpenLeg(b.id, 'se'), out = contractTogether(o5.id, o6.id);
    select(box.id, out.id);
    ok(!$('#right [data-action="boxRemove"]'), 'not for a loop outside the box');
    select(box.id, loop.id);
    eq($('#right .actgroup[data-group="box"] [data-action="boxRemove"]').textContent, 'Remove from box');
    clickRight('boxRemove');
    ok(!pointInPoly(tip(loop), box.pts), 'the loop is out');
    ok(pointInPoly(tip(keep), box.pts), 'the other loop stays in');
    eq(tensorsInBox(box).map(t => t.id).sort(), [a.id, b.id].sort(), 'both tensors stay in');
    eq([...sel], [box.id]);
    select(box.id); clickRight('boxRefit');
    ok(!pointInPoly(tip(loop), box.pts) && pointInPoly(tip(keep), box.pts), 'and Refit keeps it that way');
  });

  /* ---------- free lines (Misc): line, arrow, SVD / QR cut ---------- */
  const lineHandle = (w, wh) => $(`#overlay .leghandle[data-wid="${w.id}"][data-wh="${wh}"]`);
  test('Misc Line, Arrow, QR / SVD and Bracket add a free line in the middle of the view, selected; a bracket has only Width and Turn', () => {
    const c = viewCenterWorld(), at = settings.snap ? [snapV(c[0]), snapV(c[1])] : c;
    $('#btnLine').click();
    let w = state.lines[0];
    eq(w.kind, 'line'); eq([...sel], [w.id], 'selected');
    eq(w.p0, [at[0] - LINE_LEN / 2, at[1]]); eq(w.p1, [at[0] + LINE_LEN / 2, at[1]], 'across the middle of the view');
    eq(w.sw, settings.edgeW); eq(w.color, settings.edge, 'like a leg');
    eq(rightTitles()[1], 'Line');
    $('#btnArrow').click();
    w = state.lines[1];
    eq(w.kind, 'arrow');
    const items = buildScene(null, true).filter(it => it.id === w.id);
    eq(items.map(it => it.role), ['line', 'linepart'], 'a line and its head');
    const head = items[1].cmds;
    near(head[0][1], w.p1[0], 1e-6); near(head[0][2], w.p1[1], 1e-6, 'the head ends at the end');
    ok(items[0].cmds[1][1] < w.p1[0] - 5, 'the line stops inside the head');
    eq(items[1].fill, w.color, 'a filled head');
    $('#btnCut').click();
    w = state.lines[2];
    eq(w.kind, 'cut'); eq(w.p0, [at[0] - 3 * SNAP, at[1] - 3 * SNAP], 'at -45°, scissors at the top left'); eq(w.p1, [at[0] + 3 * SNAP, at[1] + 3 * SNAP]);
    const cut = buildScene(null, true).filter(it => it.id === w.id);
    eq([cut[0].stroke, cut[0].sw], [BLACK, CUT_SW], 'a wide black line');
    ok(cut[1].stroke === WHITE && !cut[1].dash && cut[1].cmds.filter(q => q[0] === 'M').length > 1 && cut[1].sw < CUT_SW, 'with white dashes inside');
    const sci = cut.slice(2);
    ok(sci.length, 'and scissors');
    ok(sci.every(it => it.fill !== WHITE && it.stroke !== WHITE), 'all black, no white in the scissors');
    // in the frame of the line: along it from its start, and across
    const u = norm([w.p1[0] - w.p0[0], w.p1[1] - w.p0[1]]), fr = p => [(p[0] - w.p0[0]) * u[0] + (p[1] - w.p0[1]) * u[1], -(p[0] - w.p0[0]) * u[1] + (p[1] - w.p0[1]) * u[0]];
    const sc = sci.flatMap(it => it.cmds.filter(cm => cm[0] !== 'Z').flatMap(cm => { const q = []; for (let i = 1; i < cm.length; i += 2) q.push(fr([cm[i], cm[i + 1]])); return q; }).map(q => [q[0] - it.sw / 2, q[1]]));
    ok(sc.every(q => q[0] < -CUT_SW / 2 - 3), 'the scissors sit before the start, with a gap: ' + Math.max(...sc.map(q => q[0])).toFixed(1));
    const sh = Math.max(...sc.map(q => q[0])) - Math.min(...sc.map(q => q[0])), sw2 = Math.max(...sc.map(q => q[1])) - Math.min(...sc.map(q => q[1]));
    ok(sh < 30 && sw2 < 18, `small: ${sh.toFixed(1)} × ${sw2.toFixed(1)} pt`);
    eq(sci.length, 4, 'two legs and two rings');
    ok(sci.every(it => it.fill === 'none' && it.stroke === w.color && it.sw === sci[0].sw), 'plain lines, all one width, nothing filled');
    eq(sci.filter(it => it.cmds.some(cm => cm[0] === 'C')).length, 2, 'round rings');
    ok(sci.filter(it => !it.cmds.some(cm => cm[0] === 'C')).every(it => it.cmds.every(cm => cm[0] === 'M' || cm[0] === 'L')), 'straight legs');
    // the tile shows the default cut itself
    const icon = $('#btnCut svg');
    ok(icon.querySelector(`path[stroke="${WHITE}"]`) && icon.querySelector(`path[stroke="${BLACK}"][stroke-width="${CUT_SW}"]`), 'the tile shows a cut: black, with white dashes');
    eq(icon.querySelectorAll('path').length, cut.length, 'with its scissors');
    const ib = icon.getBoundingClientRect();
    ok(Math.abs(ib.height - ib.width) < ib.width * 0.2, 'at -45° as well');
    eq(rightTitles()[1], 'QR / SVD');
    ok(buildScene(null, true).findIndex(it => it.id === w.id) > buildScene(null, true).findIndex(it => it.role === 'tensor') || !state.tensors.length, 'drawn over tensors');
    // brackets: upright, opening to the right like ( [ {, black, their back BRACKET_DEPTH to the left
    const paths = {};
    for (const kind of BRACKET_KINDS) {
      $(`#left .miscbtn[data-misc="${kind}"]`).click();
      const b = state.lines[state.lines.length - 1];
      eq([b.kind, [...sel], b.p0, b.p1, b.color], [kind, [b.id], [at[0], at[1] - LINE_LEN / 2], [at[0], at[1] + LINE_LEN / 2], BLACK], `${kind}: upright in the middle of the view, selected, black`);
      const its = buildScene(null, true).filter(it => it.id === b.id), xs = flattenCmds(its[0].cmds).flat().map(p => p[0]);
      eq(its.length, 1, `${kind}: one path`); near(Math.min(...xs), at[0] - BRACKET_DEPTH, 0.01, `${kind}: its back to the left`); near(Math.max(...xs), at[0], 0.01, `${kind}: its ends on the right`);
      near(geomAt(lineGeom(b), 0.5).p[0], at[0] - BRACKET_DEPTH, 0.01, `${kind}: the middle handle on its back`);
      paths[kind] = its[0].cmds.map(cm => cm[0]).join('');
    }
    eq(paths, { round: 'MC', square: 'MLLL', curly: 'MCLCCLC' }, 'a curve; out, along, in; hooks and a tip');
    eq($('#left .miscbtn[data-misc="curly"] svg path').getAttribute('d').replace(/[^MLC]/g, ''), 'MCLCCLC', 'its tile shows it');
    eq(rightTitles()[1], 'Bracket');
    const sec = $$('#right .sec').find(s => s.querySelector('h2').textContent === 'Bracket'), b = state.lines[state.lines.length - 1];
    eq([...sec.querySelectorAll('.row > .lbl')].map(l => l.textContent), ['Width', 'Turn'], 'only Width and Turn: no colour, dashes, text or Straighten');
    const f = sec.querySelector('input[data-prop="bsw"]');
    f.value = '2'; f.dispatchEvent(new Event('change', { bubbles: true }));
    eq(b.sw, 2, 'thinner');
    clickRight('bracketRotR'); eq([b.p0, b.p1], [[at[0] + LINE_LEN / 2, at[1]], [at[0] - LINE_LEN / 2, at[1]]], 'turned a quarter: across');
    clickRight('bracketFlipV'); eq(b.bend, -BRACKET_DEPTH, 'reflected: opening the other way');
    ok(selectionFrame().turnOnly && selectionFrame().h >= BRACKET_DEPTH, 'a box to turn it by, round its depth');
    const turnedBy = a0 => (((angleOf([b.p1[0] - b.p0[0], b.p1[1] - b.p0[1]]) - a0) % 360) + 360) % 360, ba = angleOf([b.p1[0] - b.p0[0], b.p1[1] - b.p0[1]]);
    settings.snap = true; dragTurn('ne', selectionFrame().c, 37);
    near(turnedBy(ba), 30, 0.01, 'snapping to the grid: turned in whole 15° steps, without ⇧');
    settings.snap = false; dragTurn('ne', selectionFrame().c, 20);
    near(turnedBy(ba), 50, 0.5, 'not snapping: any angle');
    select(...state.lines.filter(isBracket).map(q => q.id), state.lines[0].id);
    eq($('.summary').textContent, '1 line · 1 round bracket · 1 square bracket · 1 curly bracket', 'named in the summary');
    eq(rightTitles().slice(-2), ['Line', 'Brackets (3)'], 'a line and brackets: each its own section');
    const ww = $('#right input[data-prop="wsw"]');
    ww.value = '7'; ww.dispatchEvent(new Event('change', { bubbles: true }));
    ok(state.lines[0].sw === 7 && state.lines.filter(isBracket).every(q => q.sw !== 7), 'the width of the line leaves the brackets alone');
    loadDoc({ tensors: [], legs: [], lines: [{ kind: 'square', p0: [0, 0], p1: [0, 96], bend: 12 }] });
    eq(state.lines[0].color, BLACK, 'from a file: black');
  });

  test('a free line has three handles: drag the ends, bend it from the middle, move it, restyle it', () => {
    const w = addLine({ kind: 'line', p0: [0, 0], p1: [96, 0] });
    select(w.id);
    ok(lineHandle(w, 'p0') && lineHandle(w, 'p1') && lineHandle(w, 'mid'), 'ends and middle');
    canvasDrag(lineHandle(w, 'p1'), center(lineHandle(w, 'p1')), toClient([144, 48]));
    near(w.p1[0], 144, 1e-3); near(w.p1[1], 48, 1e-3, 'the end follows'); eq(w.p0, [0, 0], 'the start stays');
    select(w.id);
    const mid = geomAt(lineGeom(w), 0.5).p, n = norm([-(w.p1[1] - w.p0[1]), w.p1[0] - w.p0[0]]);
    canvasDrag(lineHandle(w, 'mid'), center(lineHandle(w, 'mid')), toClient([mid[0] + n[0] * 30, mid[1] + n[1] * 30]));
    near(w.bend, 30, 1, 'bent');
    const m2 = geomAt(lineGeom(w), 0.5).p;
    near(m2[0], mid[0] + n[0] * 30, 1); near(m2[1], mid[1] + n[1] * 30, 1, 'its middle goes where the handle went');
    // the line itself moves it
    select();
    const p0 = w.p0.slice(), from = toClient(geomAt(lineGeom(w), 0.25).p);
    canvasDrag($(`#scene .hit[data-id="${w.id}"]`), from, [from[0] + 48 * view.k, from[1]]);
    near(w.p0[0], p0[0] + 48, 1e-3); near(w.p0[1], p0[1], 1e-3, 'moved by dragging it'); eq([...sel], [w.id], 'and selected');
    // style
    $(`#right .sw[data-field="lineColor"][data-color="${TOMATO}"]`).click();
    eq(w.color, TOMATO);
    const wsw = $('#right input[data-prop="wsw"]'); wsw.value = 6; wsw.dispatchEvent(new Event('change', { bubbles: true }));
    eq(w.sw, 6);
    const dash = $('#right input[data-prop="wdash"]'); dash.checked = true; dash.dispatchEvent(new Event('change', { bubbles: true }));
    ok(w.dash && buildScene(null, true).find(it => it.id === w.id).dash, 'dashed');
    undo(); ok(!lineById(w.id).dash, 'undo');
  });

  test('QR / SVD: pick a label (yellow; pick it again for none), turn and reflect; no colour or width', () => {
    let c = addLine({ kind: 'cut', p0: [0, 0], p1: [96, 96] });
    select(c.id);
    eq(rightTitles(), ['Selection', 'QR / SVD']);
    ok(!$('#right [data-field="lineColor"]') && !$('#right input[data-prop="wsw"]') && !$('#right input[data-prop="wdash"]'), 'no colour, width or dashes');
    ok(!$('#right [data-action="reverseLine"]'), 'no Reverse');
    const lab = name => $(`#right .cutlabel[data-label="${name}"]`);
    eq([...$$('#right .cutlabel')].map(b => b.textContent), ['QR', 'SVD']);
    ok(!$('#right .cutlabel.on'), 'no label at first');
    ok(!buildScene(null, true).some(it => it.id === c.id && it.role === 'linelabel'), 'nothing written');
    lab('SVD').click();
    eq(c.label, 'SVD');
    ok(lab('SVD').classList.contains('on') && !lab('QR').classList.contains('on'), 'SVD picked');
    eq(getComputedStyle(lab('SVD')).backgroundColor, 'rgb(255, 196, 0)', 'palette yellow');
    const t = buildScene(null, true).find(it => it.id === c.id && it.role === 'linelabel');
    ok(t && t.lines.length === 1 && t.lines[0].map(q => q.text).join('') === 'SVD', 'written beside the line');
    const d = Math.abs((t.x - 48) - (t.y - 48)) / Math.SQRT2;
    ok(d > CUT_SW / 2 + 4 && d < 60, 'beside the middle: ' + d.toFixed(1));
    ok($$('#halo circle').length >= 1, 'the label has a halo too');
    lab('QR').click();
    eq(c.label, 'QR', 'the other one instead');
    lab('QR').click();
    eq(c.label, '', 'picked again: no label');
    ok(!$('#right .cutlabel.on'));
    undo(); eq(lineById(c.id).label, 'QR', 'undo');
    // turning about the middle
    select(c.id); c = lineById(c.id);
    clickRight('cutRotR');
    eq([c.p0, c.p1], [[96, 0], [0, 96]], 'rotated right 90°');
    clickRight('cutRotL');
    eq([c.p0, c.p1], [[0, 0], [96, 96]], 'and back');
    clickRight('cutFlipH');
    eq([c.p0, c.p1], [[96, 0], [0, 96]], 'reflected left to right');
    clickRight('cutFlipV');
    eq([c.p0, c.p1], [[96, 96], [0, 0]], 'reflected up and down');
  });

  test('the QR / SVD tile shows four white dashes', () => {
    const dash = $(`#btnCut svg path[stroke="${WHITE}"]`);
    ok(dash && !dash.getAttribute('stroke-dasharray'), 'separate pieces, no dash pattern');
    eq((dash.getAttribute('d').match(/M/g) || []).length, 4, 'four of them');
  });

  test('QR / SVD dashes fill the cut exactly: one more for each snap step longer', () => {
    const dashes = w => lineItems(w).filter(it => it.stroke === WHITE)[0].cmds;
    const count = w => dashes(w).filter(c => c[0] === 'M').length;
    const S = SNAP;
    // at 45°: one dash per diagonal snap step
    const c = addLine({ kind: 'cut', p0: [0, 0], p1: [6 * S, 6 * S] });
    eq(count(c), 6, 'six steps, six dashes');
    c.p1 = [7 * S, 7 * S]; eq(count(c), 7, 'one step longer, one more');
    c.p1 = [9 * S, 9 * S]; eq(count(c), 9);
    // across: one per snap
    const h = addLine({ kind: 'cut', p0: [0, 100], p1: [8 * S, 100] });
    eq(count(h), 8); h.p1 = [9 * S, 100]; eq(count(h), 9, 'across too');
    // centred: half a gap before the first and after the last, all the same length
    const d = dashes(h), len = 9 * S, share = len / 9;
    near(d[0][1], share * (1 - CUT_DASH) / 2, 1e-6, 'half a gap at the start');
    near(len - d[d.length - 1][1], share * (1 - CUT_DASH) / 2, 1e-6, 'and at the end');
    ok(d.filter(q => q[0] === 'L').every((q, i) => Math.abs(q[1] - d[2 * i][1] - share * CUT_DASH) < 1e-6), 'equal dashes');
    // bent: the pieces follow the curve, end to end
    c.bend = 30;
    const g = lineGeom(c), bd = dashes(c);
    ok(bd.some(q => q[0] === 'C'), 'curved pieces');
    const ends = bd.filter(q => q[0] === 'C').map(q => [q[5], q[6]]).concat(bd.filter(q => q[0] === 'M').map(q => [q[1], q[2]]));
    ok(ends.every(p => { const t = projectOnGeom(g, p), a = geomAt(g, t).p; return Math.hypot(a[0] - p[0], a[1] - p[1]) < 1; }), 'on the curve');
  });

  test('a QR / SVD label is dragged along and off its cut, like a leg label', () => {
    const c = addLine({ kind: 'cut', p0: [0, 0], p1: [96, 96], label: 'QR' });
    refreshAll();
    const el = () => $(`#scene text[data-role="linelabel"][data-id="${c.id}"]`);
    ok(el(), 'the label is on the canvas');
    const p0 = lineLabelPos(c), from = toClient(p0);
    // along the cut, towards its end, and further off it
    const n = labelNormal(geomAt(lineGeom(c), 0.5).d), to = [p0[0] + 24 + n[0] * 10, p0[1] + 24 + n[1] * 10];
    canvasDrag(el(), from, toClient(to));
    const w = lineById(c.id);
    eq([...sel], [c.id], 'the cut is selected');
    ok(w.lt > 0.6 && w.lt < 0.9, 'moved along: ' + w.lt);
    near(w.loff, CUT_SW / 2 + CUT_LABEL_SIZE * 0.75 + 10, 1.5, 'and further off');
    const p1 = lineLabelPos(w);
    near(p1[0], to[0], 1.5); near(p1[1], to[1], 1.5, 'it went where it was dragged');
    ok(Math.abs(w.p0[0]) < 1e-9 && Math.abs(w.p1[0] - 96) < 1e-9, 'the cut itself stays');
    // never further than a leg label
    const off1 = w.loff;
    canvasDrag(el(), toClient(lineLabelPos(w)), toClient([200, -100]));
    ok(Math.abs(lineById(c.id).loff) <= LEG_LABEL_MAX_OFF, 'kept near');
    undo(); near(lineById(c.id).loff, off1, 1e-9, 'undo');
    // it turns with the cut
    select(c.id); clickRight('cutRotR');
    const q = lineById(c.id), r = lineLabelPos(q), m = geomAt(lineGeom(q), q.lt).p;
    near(Math.hypot(r[0] - m[0], r[1] - m[1]), Math.abs(q.loff), 1e-6, 'same distance off after turning');
  });

  test('Turn options sit on the Turn row; Straighten below, lined up with them', () => {
    const a = addLine({ kind: 'arrow', p0: [0, 0], p1: [96, 0], bend: 20 }), c = addLine({ kind: 'cut', p0: [0, 100], p1: [96, 196] });
    select(a.id, c.id);
    for (const k of ['line', 'cut']) {
      const b = $(`#right [data-action="${k}RotL"]`), r = b.closest('.row');
      ok(r && r.querySelector('.lbl').textContent === 'Turn', `${k}: on the Turn row`);
      eq(r.querySelectorAll('.ibtn').length, 4, `${k}: all four`);
    }
    const st = $('#right [data-action="lineStraight"]'), turn = $('#right [data-action="lineRotL"]');
    ok(st.closest('.row') !== turn.closest('.row'), 'Straighten on its own row');
    near(st.getBoundingClientRect().left, turn.getBoundingClientRect().left, 0.5, 'lined up on the left');
    ok(st.getBoundingClientRect().top >= turn.getBoundingClientRect().bottom, 'below');
  });

  test('Line and Arrow: turn, reflect and straighten', () => {
    let a = addLine({ kind: 'arrow', p0: [0, 0], p1: [96, 0], bend: 20 }), l = addLine({ kind: 'line', p0: [0, 200], p1: [0, 296] });
    let cut = addLine({ kind: 'cut', p0: [300, 0], p1: [396, 96] });
    select(a.id);
    ok(['lineRotL', 'lineRotR', 'lineFlipV', 'lineFlipH'].every(k => $(`#right [data-action="${k}"]`)), 'turn buttons');
    ok(!$('#right .cutlabel'), 'no QR / SVD labels');
    const st = $('#right [data-action="lineStraight"]');
    ok(st && !st.disabled, 'Straighten, for a bent arrow');
    clickRight('lineRotR');
    eq([a.p0, a.p1], [[48, -48], [48, 48]], 'rotated right about its middle');
    eq(a.bend, 20, 'still bent the same way');
    clickRight('lineFlipH');
    eq(a.bend, -20, 'reflected: bent the other way');
    clickRight('lineStraight');
    eq(a.bend, 0, 'straight');
    ok($('#right [data-action="lineStraight"]').disabled, 'nothing more to straighten');
    undo(); eq(lineById(a.id).bend, -20, 'undo');
    // with a cut in the selection, each section turns only its own
    select(l.id, cut.id); l = lineById(l.id); cut = lineById(cut.id);
    eq(rightTitles().slice(1), ['Align', 'Line', 'QR / SVD'], 'two objects: Align them, then each its own section');
    clickRight('lineRotL');
    eq([l.p0, l.p1], [[-48, 248], [48, 248]], 'the line turns');
    eq([cut.p0, cut.p1], [[300, 0], [396, 96]], 'the cut stays');
  });

  test('free lines: area select, selected like legs, turn, reflect and resize with a group, copy, export, delete', async () => {
    const t = addTensor({ x: 0, y: 0 });
    let w = addLine({ kind: 'arrow', p0: [48, 0], p1: [144, 0], bend: 12 });
    // area: picked when an end or the middle is inside
    const r = svgEl.getBoundingClientRect();
    const a1 = toClient([120, -40]), a2 = toClient([160, 40]);
    canvasDrag(svgEl, a1, a2);
    eq([...sel], [w.id], 'the area around its end picks it');
    select(t.id, w.id);
    flipSelection('h');
    const c = groupCentre(false);
    eq(w.bend, -12, 'reflected: bends the other way');
    turnSelection(90);
    ok(Math.abs(w.p0[0] - w.p1[0]) < 1e-6, 'turned upright with the group');
    // alone it is selected like a leg (its halo and three handles), with a box along it only to turn it by
    select(w.id);
    ok(lineHandle(w, 'p0') && lineHandle(w, 'mid') && lineHandle(w, 'p1') && $('#halo .leghalo'), 'its halo and handles');
    const dir = v => angleOf([v.p1[0] - v.p0[0], v.p1[1] - v.p0[1]]), turned = v => (((dir(v) - a0) % 360) + 360) % 360;
    const F = selectionFrame(), a0 = dir(w), L1 = Math.hypot(w.p1[0] - w.p0[0], w.p1[1] - w.p0[1]);
    ok($('#overlay .selbox') && $$('#overlay .rotzone').length === 4 && !$('#overlay .handle'), 'a box with rotate corners, no resize handles');
    near(F.ang, a0, 0.01, 'the box lies along the line');
    ok(F.h > 12 + w.sw && F.w >= L1 + w.sw - 0.01, 'round the whole drawn arrow (bend, head and stroke)');
    dragTurn('ne', F.c, 37, { shiftKey: true });
    near(turned(w), 30, 0.01, '⇧: turned in whole 15° steps');
    near(Math.hypot(w.p1[0] - w.p0[0], w.p1[1] - w.p0[1]), L1, 0.01, 'same length');
    near(selectionFrame().ang, dir(w), 0.01, 'the box turns with it');
    dragTurn('ne', selectionFrame().c, 20);
    near(turned(w), 50, 0.5, 'any angle without ⇧');
    undo(); w = lineById(w.id); near(turned(w), 30, 0.01, 'one undo step a turn');
    // with a tensor it goes with the selection box
    select(t.id, w.id);
    ok($('#overlay .selbox'), 'a box round a tensor and a line');
    const L0 = Math.hypot(w.p1[0] - w.p0[0], w.p1[1] - w.p0[1]);
    dragHandle('s', [0, 48]);
    ok(Math.hypot(w.p1[0] - w.p0[0], w.p1[1] - w.p0[1]) > L0 + 20, 'longer after resizing the group');
    select(w.id); clickRight('duplicate');
    eq(state.lines.length, 2, 'duplicated');
    ok(prepareExport().body.includes('<path'), 'exported');
    sel.clear(); await exportPDF();
    eq(downloads.length, 1, 'PDF with free lines');
    select(...state.lines.map(x => x.id)); clickRight('delete');
    eq(state.lines.length, 0, 'deleted'); void r; void c;
  });

  /* ---------- runner ---------- */
  const realSaveSettings = saveSettings;

  async function run() {
    const keys = ['tensorosaurus.doc', 'tensorosaurus.settings'];
    const backup = Object.fromEntries(keys.map(k => [k, localStorage.getItem(k)]));
    const saved = { downloadBlob, toast, autosave, saveSettings };
    window.downloadBlob = (blob, name) => downloads.push({ blob, name });
    window.toast = msg => toasts.push(msg);
    window.autosave = () => {};
    window.saveSettings = () => {};

    const results = [];
    for (const t of tests) {
      reset();
      try { await t.fn(); results.push({ name: t.name, pass: true }); }
      catch (e) { results.push({ name: t.name, pass: false, msg: e instanceof Fail ? e.message : (e && e.stack) || String(e) }); }
    }

    Object.assign(window, saved);
    for (const k of keys) { if (backup[k] == null) localStorage.removeItem(k); else localStorage.setItem(k, backup[k]); }
    reset();
    report(results);
  }

  function report(results) {
    const failed = results.filter(r => !r.pass);
    const lines = results.map(r => (r.pass ? 'ok   ' : 'FAIL ') + r.name + (r.pass ? '' : '\n       ' + r.msg));
    const summary = failed.length ? `FAILED ${failed.length} of ${results.length}` : `PASSED all ${results.length}`;
    lines.push('', summary);
    document.title = summary + ' · Tensorosaurus tests';
    failed.forEach(r => console.error('FAIL', r.name, r.msg));
    console.log(summary);

    const box = document.createElement('div');
    box.id = 'testReport';
    box.setAttribute('style', 'position:fixed;right:12px;top:64px;z-index:100;width:440px;max-height:80vh;overflow:auto;background:#fff;border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.25);font:12px/1.5 var(--ui);padding:12px 14px');
    box.innerHTML = `<div style="font:bold 20px var(--head);letter-spacing:.04em;color:${failed.length ? TOMATO : OLIVE};padding-top:3px">${summary.toUpperCase()}</div>
      <button style="position:absolute;right:10px;top:10px" onclick="this.parentElement.remove()">Close</button>
      <pre id="testSummary" style="white-space:pre-wrap;margin:8px 0 0">${escXML(lines.join('\n'))}</pre>`;
    document.body.appendChild(box);
    document.body.dataset.tests = failed.length ? 'failed' : 'passed';
  }

  run();
})();
