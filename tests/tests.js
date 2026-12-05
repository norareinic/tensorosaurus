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

  // line defaults come from the app itself (they are not remembered between visits)
  const APP_LINE = { edge: settings.edge, edgeW: settings.edgeW };
  function reset() {
    state = newState();
    sel.clear(); drag = null; lastPress = null; spaceDown = false;
    Object.assign(settings, APP_LINE, { snap: false, white: false, selOnly: true, newFill: 'mediumslateblue', projName: '' });
    $('#projName').value = '';
    clipboardFrag = null; lastPointer = null; addDrag.justDropped = false;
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
    $('#newColor .sw[data-color="olive"]').click();
    eq(settings.newFill, 'olive');
    $('#shapeLib [data-shape="circle"]').click();
    eq(state.tensors[0].fill, 'olive');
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
    const want = { mps: 'mediumslateblue', mpo: 'tomato', peps: 'olive', ttn: '#ffc400' };
    for (const [k, c] of Object.entries(want)) {
      const svg = $(`.neticon[data-net="${k}"] svg`);
      ok(svg && svg.querySelectorAll(`path[fill="${c}"]`).length >= 3, `${k} picture has ${c} tensors`);
    }
  });

  test('network pictures draw tensor edges and legs slightly thicker than the scaled-down network', () => {
    for (const k of ['mps', 'mpo', 'peps', 'ttn']) {
      const svg = $(`.neticon[data-net="${k}"] svg`);
      const c = { mps: 'mediumslateblue', mpo: 'tomato', peps: 'olive', ttn: '#ffc400' }[k];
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

  test('MPS: n sites, n−1 links, n physical legs up, mediumslateblue', () => {
    $('#netMpsN').value = 5; addNet('mps');
    eq(state.tensors.length, 5); eq(links().length, 4); eq(openLegs().length, 5);
    ok(openLegs().every(l => l.end[1] < 0), 'legs point up');
    ok(state.tensors.every(t => t.fill === 'mediumslateblue'), 'colour');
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
    ok(state.tensors.every(t => t.fill === 'tomato'), 'colour');
  });

  test('PEPS: a × b grid, olive', () => {
    $('#netLx').value = 4; $('#netLy').value = 3; addNet('peps');
    eq(state.tensors.length, 12); eq(links().length, 3 * 3 + 4 * 2); eq(openLegs().length, 12);
    ok(state.tensors.every(t => t.fill === 'olive'), 'colour');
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
    eq(state.tensors[0].fill, 'tomato');
  });

  /* ======================================================================
     Misc
     ====================================================================== */
  test('Misc shows picture buttons with their name below: Text, and Contract box (two, stacked)', () => {
    const misc = $$('#left .sec').find(s => s.querySelector('h2').textContent === 'Misc');
    eq([...misc.querySelectorAll('button')].map(b => b.getAttribute('aria-label')), ['Text', 'Rounded rectangle contract box', 'Hand-drawn contract box']);
    ok([...misc.querySelectorAll('button')].every(b => b.querySelector('svg') && !b.textContent.trim()), 'pictures only on the buttons');
    const tiles = [...misc.querySelectorAll('.misctile')];
    eq(tiles.map(t => t.querySelector('.cap').innerText.replace(/\s+/g, ' ')), ['Text', 'Contract box']);
    eq(tiles[1].querySelector('.cap').innerHTML, 'Contract<br>box', 'on two lines');
    const r = id => $(id).getBoundingClientRect(), cap = tiles[1].querySelector('.cap').getBoundingClientRect();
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
  });

  test('Text adds a text box, selects it and focuses its field', () => {
    $('#btnText').click();
    eq(state.texts.length, 1);
    ok(sel.has(state.texts[0].id), 'selected');
    eq(rightTitles(), ['Selection', 'Text']);
    eq(document.activeElement, $('#right input.maintext'), 'text field focused');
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

  test('Save downloads <name>.json with the whole drawing', async () => {
    addNet('mps');
    $('#projName').value = 'my chain';
    $('#btnSave').click();
    eq(downloads.length, 1);
    eq(downloads[0].name, 'my chain.json');
    const doc = JSON.parse(await blobText(downloads[0].blob));
    eq(doc.tensors.length, 5); eq(doc.legs.length, 9);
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
    exportSVG();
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
  test('default font size is 22 px for tensor labels and text, 28 px for leg labels', () => {
    const t = addTensor({ x: 0, y: 0 });
    eq(t.label.size, 22, 'tensor');
    eq(addOpenLeg(t.id, 'n').label.size, 28, 'leg');
    eq(addText({}).size, 22, 'text');
    select(t.id);
    eq($('#right input[data-prop="tsize"]').value, '22', 'shown in the panel');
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
    eq(pop.querySelectorAll('.sw[data-color]').length, SWATCHES.length + 1, 'all colours + automatic');
    pop.querySelector('.sw[data-color="tomato"]').click();
    eq(t.label.color, 'tomato');
    ok(pop.classList.contains('hidden'), 'closes after choosing');
    eq(css($('#right .chip[data-colorpop="tlabel"]'), 'background-color'), 'rgb(255, 99, 71)', 'chip shows the colour');
    undo(); eq(state.tensors[0].label.color, null, 'undoable');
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
      const light = sameColor(sw.dataset.color, BEIGE) || sameColor(sw.dataset.color, 'white');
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

  test('dragging snaps to half-grid points when snap is on', () => {
    settings.snap = true;
    dragFromSidebar($('#shapeLib [data-shape="circle"]'), canvasPoint(0.37, 0.41));
    const t = state.tensors[0];
    eq([t.x % SNAP, t.y % SNAP].map(v => Math.abs(v) < 1e-9), [true, true]);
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
    eq(css($('#right .sub'), 'font-size'), '12px', 'subheadings');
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
    eq(bs.map(b => b.dataset.how), ['left', 'hcenter', 'right', 'top', 'vcenter', 'bottom', 'dh', 'dv']);
    for (const b of bs) {
      ok(b.title, `${b.dataset.how} has a tooltip`);
      ok(b.querySelector('svg [fill="mediumslateblue"]'), `${b.dataset.how} icon is mediumslateblue`);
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
    const R0 = boxes(ts).map(b => b.x1); ok(R0.every(v => Math.abs(v - R0[0]) < 1e-6), 'right edges'); near(R0[0], 150 + 38, 1e-6);
    ts = mk(); $('#right [data-how="hcenter"]').click();
    ok(ts.every(t => Math.abs(t.x - ts[0].x) < 1e-6), 'centres on one vertical line');
    ts = mk(); $('#right [data-how="top"]').click();
    const T0 = boxes(ts).map(b => b.y0); ok(T0.every(v => Math.abs(v - T0[0]) < 1e-6), 'top edges'); near(T0[0], -62, 1e-6);
    ts = mk(); $('#right [data-how="bottom"]').click();
    const B0 = boxes(ts).map(b => b.y1); ok(B0.every(v => Math.abs(v - B0[0]) < 1e-6), 'bottom edges'); near(B0[0], 70 + 21, 1e-6);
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
    near(freeEnd(L(l.id))[1], before[1] - 50, 1e-6, 'leg moved with its tensor');
    undo(); eq(state.tensors[1].y, 50, 'undone');
  });

  test('logo sits left of the title and is the browser tab icon', async () => {
    const logo = $('#banner img.logo');
    ok(logo, 'logo in the banner');
    ok(logo.getAttribute('src').endsWith('tensorosaurus-logo.png'));
    ok(logo.compareDocumentPosition($('.brand')) & Node.DOCUMENT_POSITION_FOLLOWING, 'before the title');
    ok(logo.getBoundingClientRect().right <= $('.brand').getBoundingClientRect().left + 1, 'to the left of it');
    await logo.decode().catch(() => {});
    ok(logo.naturalWidth > 0, 'the image loads');
    const fav = $('link[rel="icon"]');
    ok(fav && fav.getAttribute('href').endsWith('tensorosaurus-logo.png'), 'favicon');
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
    const undo = $('#btnUndo').getBoundingClientRect(), redo = $('#btnRedo').getBoundingClientRect();
    const snap = $('#chkSnap').closest('label').getBoundingClientRect();
    ok(snap.top >= undo.bottom, 'below');
    ok(snap.left < redo.right && snap.right > undo.left, 'under the buttons');
    eq(Math.round(undo.top), Math.round(redo.top), 'undo and redo side by side');
  });

  test('export comes after undo/redo and snap; name, open and save are on the right', () => {
    const r = sel => $(sel).getBoundingClientRect();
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

  test('two legs in the same direction are spread apart', () => {
    const t = addTensor({ x: 0, y: 0 }); select(t.id);
    $('#right .dirbtn[data-dir="n"]').click(); $('#right .dirbtn[data-dir="n"]').click();
    const [a, b] = openLegs();
    ok(Math.abs(a.aoA[0] - b.aoA[0]) > 5, 'different attachment points');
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

  test('Contract moves the open legs onto the kept tensor', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 0 });
    addLink(a.id, b.id);
    const la = addOpenLeg(a.id, 'n'), lb = addOpenLeg(b.id, 's'), lb2 = addOpenLeg(b.id, 'n');
    const keep = JSON.stringify([lb, lb2]);
    select(a.id, b.id); clickRight('merge');
    eq(state.tensors.map(t => t.id), [b.id]);
    eq(links().length, 0, 'inner link removed');
    eq(L(la.id).a, b.id, 'leg moved over');
    eq(JSON.stringify([L(lb.id), L(lb2.id)]), keep, 'the kept tensor’s own legs stay');
    const g = legGeom(L(la.id)), g2 = legGeom(L(lb2.id));
    near(g.p0[0], g.p1[0], 1e-6, 'still points straight up');
    near(outlineDepth(b, g.p0), 0, 0.3, 'starts on the new tensor’s edge');
    near(Math.abs(g.p0[0] - g2.p0[0]), LANE_GAP, 1e-6, 'beside the leg already going up, not on top of it');
    near(g.p0[1] - g.p1[1], LEG_OUT, 0.3, 'usual length');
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
    eq(L(n.id).bend, 0);
  });

  test('Put tensor on link (1 tensor + 1 link): the tensor moves to the middle of the link and sits in between', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 192, y: 0 }), c = addTensor({ x: 96, y: 144 });
    const l = addLink(a.id, b.id, { label: { text: 'χ', t: 0.25 }, color: 'tomato', sw: 6 });
    const o = addOpenLeg(c.id, 'n');
    commit();
    select(c.id, l.id);
    const btnEl = $('#right [data-action="putOnLink"]');
    ok(btnEl, 'offered'); eq(btnEl.textContent, 'Put tensor on link');
    eq(btnEl.closest('.actgroup').dataset.group, 'leg', 'in the leg group');
    clickRight('putOnLink');
    eq([T(c.id).x, T(c.id).y], [96, 0], 'moved to the middle of the link');
    ok(!L(l.id), 'old link gone');
    const ls = links();
    eq(ls.length, 2);
    const ac = ls.find(x => x.a === a.id && x.b === c.id), cb = ls.find(x => x.a === c.id && x.b === b.id);
    ok(ac && cb, 'a → c → b');
    eq([ac.color, ac.sw, cb.color, cb.sw], ['tomato', 6, 'tomato', 6], 'style kept');
    ok(!ac.label.text && !cb.label.text, 'the two new links have no label');
    ok(L(o.id), 'its own open leg stays');
    eq([...sel], [c.id], 'the tensor is selected');
    undo();
    eq([T(c.id).x, T(c.id).y], [96, 144], 'undo puts it back'); ok(L(l.id), 'and the link');
    select(a.id, l.id);
    ok(!$('#right [data-action="putOnLink"]'), 'not for a tensor at one end of the link');
    select(c.id, b.id, l.id);
    ok(!$('#right [data-action="putOnLink"]'), 'not with two tensors');
    select(c.id, o.id);
    ok(!$('#right [data-action="putOnLink"]'), 'not for an open leg');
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

  test('duplicate copies tensors with their legs; delete removes attached legs', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 100, y: 0 });
    addLink(a.id, b.id); addOpenLeg(a.id, 'n');
    select(a.id, b.id); clickRight('duplicate');
    eq(state.tensors.length, 4); eq(state.legs.length, 4);
    select(a.id); clickRight('delete');
    eq(state.tensors.length, 3); eq(state.legs.length, 2);
  });

  test('copy and paste with the keyboard', () => {
    const t = addTensor({ x: 0, y: 0 }); addOpenLeg(t.id, 'n'); select(t.id);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', metaKey: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', metaKey: true }));
    eq(state.tensors.length, 2); eq(state.legs.length, 2);
  });

  test('undo and redo', () => {
    const t = addTensor({ x: 0, y: 0 }); commit();
    t.fill = 'gold'; commit();
    undo(); eq(state.tensors[0].fill, 'mediumslateblue');
    undo(); eq(state.tensors.length, 0);
    eq($('#btnRedo').disabled, false, 'redo button enabled');
    redo(); redo(); eq(state.tensors[0].fill, 'gold');
    eq($('#btnRedo').disabled, true, 'redo button disabled at the end');
  });

  test('Tensor: Color and Edge side by side, each a palette in two rows, Width under Edge', () => {
    const t = addTensor({ x: 0, y: 0 }); select(t.id);
    const subs = $$('#right .colorpair .sub');
    eq(subs.map(s => s.textContent), ['Color', 'Edge']);
    const fill = $('#right .sw[data-field="fill"]').closest('.swatches'), edge = $('#right .sw[data-field="stroke"]').closest('.swatches');
    ok(edge.getBoundingClientRect().left > fill.getBoundingClientRect().right, 'side by side');
    near(edge.getBoundingClientRect().top, fill.getBoundingClientRect().top, 0.5, 'on the same height');
    for (const [name, pal, n, cols] of [['fill', fill, 8, 4], ['edge', edge, 8, 4]]) {
      const sws = [...pal.children];
      eq(sws.length, n, `${name}: ${n} choices`);
      eq(new Set(sws.map(s => Math.round(s.getBoundingClientRect().top))).size, 2, `${name}: two rows`);
      eq(new Set(sws.map(s => Math.round(s.getBoundingClientRect().left))).size, cols, `${name}: ${cols} columns`);
    }
    ok(edge.getBoundingClientRect().right <= $('#right .sec').getBoundingClientRect().right - parseFloat(css($('#right .sec'), 'padding-right')) + 0.5, 'fits in the sidebar');
    const w = $('#right input[data-prop="sw"]'), wl = w.closest('.row').querySelector('.lbl');
    eq(wl.textContent, 'Width');
    ok(w.closest('.colorpair'), 'Width is in the Edge column');
    near(wl.getBoundingClientRect().left, edge.getBoundingClientRect().left, 0.5, 'lined up with the edge colours');
    ok(wl.getBoundingClientRect().top >= edge.getBoundingClientRect().bottom, 'below them');
    $(`#right .sw[data-field="stroke"][data-color="tomato"]`).click();
    eq(t.stroke, 'tomato', 'still sets the edge colour');
  });

  test('edge and line colours: black, white, then the palette colours, without beige', () => {
    const want = ['black', 'white', 'mediumslateblue', 'tomato', 'olive', GOLD];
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
    select(l.id); $('#right .sw[data-field="legColor"][data-color="white"]').click();
    eq(l.color, 'white', 'white can be picked for a line');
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
    const n0 = history.past.length;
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
    ok(hx.classList.contains('bad'), 'half a colour: marked, not used'); eq(a.fill, 'mediumslateblue');
    hx.value = '2e8b57'; hx.dispatchEvent(new Event('input', { bubbles: true }));
    eq(a.fill, '#2e8b57', 'a full hex colour applies as you type (# optional)');
    hx.dispatchEvent(new Event('change', { bubbles: true }));
    eq(history.past.length, n0 + 1, 'one undo step');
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
      ok(sameColor(c, 'black'), `${what} is black (${c})`);
    }
    const marked = field => $$(`#right .sw[data-field="${field}"].on`);
    select(a.id);
    eq(marked('stroke').map(s => s.dataset.color), ['black'], 'edge: the black swatch is marked');
    ok(!$('#right .sw.custom[data-pick="stroke"].on'), 'the custom colour is not');
    select(l.id);
    eq(marked('legColor').map(s => s.dataset.color), ['black'], 'leg: black marked');
    ok(!$('#right .sw.custom.on'), 'custom not marked');
    select(a.id); $('#right [data-action="setShape"][data-shape="dot"]').click();
    ok(sameColor(T(a.id).fill, 'black'), 'turning a tensor into a dot makes it black');
    loadDoc({ v: 4, tensors: [{ id: 't1', x: 0, y: 0, shape: 'circle', w: 48, h: 48, rot: 0, fill: '#111111', stroke: '#222222', sw: 4, label: { text: 'A', size: 22, color: '#222' } }],
      legs: [{ id: 'l2', a: 't1', b: null, aoA: [0, 0], aoB: [0, 0], end: [0, -48], bend: 0, color: '#222222', sw: 4, dash: false, label: { text: 'i', t: 0.78, off: 24, size: 28, color: '#222222' } }],
      texts: [{ id: 'x3', x: 0, y: 80, text: 'hi', size: 22, color: '#222222' }], boxes: [], nextId: 4 });
    const t = state.tensors[0], g = state.legs[0];
    eq([t.fill, t.stroke, t.label.color, g.color, g.label.color, state.texts[0].color], ['black', 'black', 'black', 'black', 'black', 'black'], 'older drawings: their near-blacks become black');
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
    $('#right .sw[data-field="legColor"][data-color="tomato"]').click();
    eq(l.color, 'tomato');
    const d = $('#right input[data-prop="dash"]'); d.checked = true; d.dispatchEvent(new Event('change', { bubbles: true }));
    ok(L(l.id).dash, 'dashed');
  });

  test('rich text: sub/superscripts and LaTeX names', () => {
    eq(parseRich('A_i^{\\dagger}').map(r => [r.text, r.mode]), [['A', 0], ['i', -1], ['†', 1]]);
    eq(parseRich('\\chi').map(r => r.text).join(''), 'χ');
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
    sel.clear();
    exportSVG();
    const svg = await blobText(downloads[0].blob);
    ok(svg.startsWith('<?xml') && svg.includes('<svg'), 'is an SVG');
    ok(svg.includes('mediumslateblue'), 'tensor colour');
    ok((svg.match(/<path/g) || []).length >= 5 + 9, 'tensors and legs');
  });

  test('"Selection only" exports just the selection', async () => {
    const a = addTensor({ x: 0, y: 0 }); addTensor({ x: 100, y: 0, fill: 'gold' });
    select(a.id);
    exportSVG();
    const svg = await blobText(downloads[0].blob);
    ok(!svg.includes('gold'), 'unselected tensor left out');
  });

  test('white background option', async () => {
    addTensor({ x: 0, y: 0 });
    settings.white = true; exportSVG();
    ok((await blobText(downloads.pop().blob)).includes('fill="#ffffff"'), 'white rect');
    settings.white = false; exportSVG();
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
  });

  test('PDF with text and no font falls back to printing', async () => {
    addTensor({ x: 0, y: 0, label: { text: 'A' } });
    let printed = false;
    const origFont = getFontBytes, origPrint = printFallback, cached = _fontBytes;
    _fontBytes = null;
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
    for (const l of state.legs.filter(l => !l.b)) near(legLen(l), 36, 0.5, 'PEPS legs');
    reset(); addPreset(netOptions('ttn', { at: [0, 0], depth: 2 }));
    for (const l of state.legs.filter(l => !l.b)) near(legLen(l), 36, 0.5, 'TTN legs');
    reset(); addPreset(netOptions('mps', { at: [0, 0], n: 3 }));
    for (const l of state.legs.filter(l => !l.b)) near(legLen(l), 36, 0.5, 'MPS legs');
  });

  test('Space connects: two open legs are joined, 2+ tensors chained in picking order; Enter does not', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 }), c = addTensor({ x: 288, y: 0 });
    const oa = addOpenLeg(a.id, 'e'), ob = addOpenLeg(b.id, 'w');
    select(oa.id, ob.id); key('Enter');
    ok(L(oa.id) && L(ob.id), 'Enter no longer connects');
    document.activeElement.blur();
    select(oa.id, ob.id); key(' ');
    ok(!L(oa.id) && !L(ob.id), 'the two open legs are gone');
    const ab = state.legs.find(l => l.b && [l.a, l.b].sort().join() === [a.id, b.id].sort().join());
    ok(ab, 'joined into one link');
    ok(!spaceDown && !svgEl.classList.contains('panready'), 'a Space that connects does not get ready to pan');
    select(c.id, a.id, b.id); key(' ', { repeat: true });
    eq(state.legs.filter(l => l.b).length, 1, 'a held (repeating) Space does nothing more');
    key(' ');
    const links = state.legs.filter(l => l.b);
    ok(links.some(l => l.a === c.id && l.b === a.id) && links.some(l => l.a === a.id && l.b === b.id), 'c → a → b, in picking order');
    select(a.id); key('Enter');
    eq(document.activeElement, $('#right input.maintext'), 'one tensor: Enter still goes to its text');
    document.activeElement.blur();
    key(' ');
    ok(spaceDown && svgEl.classList.contains('panready'), 'nothing to connect: Space gets ready to pan');
    window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true }));
    ok(!spaceDown, 'and stops on release');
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
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 240, y: 0 }); commit(); refreshAll();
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
    const tag = sel => $(`#right ${sel}`).dataset.key;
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
    eq([T(t.id).w, T(t.id).h, T(t.id).x], [48, 48, 0], 'undo restores');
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

  test('resizing several objects spreads them out and stretches the legs with them', () => {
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
    undo(); near(T(t.id).rot, 37, 0.6, 'undo is one step');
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
    eq(X(x.id).rot, 30, 'and can be typed');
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
  const dragLegHandle = (l, lh, toWorld) => { const el = legHandle(l, lh); canvasDrag(el, center(el), toClient(toWorld)); };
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
    near(g.p1[0], 144 - 22, 0.3, 'arrives at the square edge');
    const go = legGeom(o);
    near(go.p0[1], -24, 0.3, 'open leg leaves from the top edge'); near(go.p1[1], -(24 + LEG_OUT), 0.01, 'free end unchanged');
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

  test('a selected leg shows three handles: both edge ends and the middle', () => {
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
    eq(L(o.id).aoA, [0, 0], 'one undo step');
  });

  test('dragging the middle handle bends a leg, open legs too', () => {
    const a = addTensor({ x: 0, y: 0 }), o = addOpenLeg(a.id, 'e', { len: 120 });
    select(o.id);
    const m = geomAt(legGeom(o), 0.5).p;
    dragLegHandle(o, 'mid', [m[0], m[1] + 20]);
    near(Math.abs(o.bend), 20, 1, 'bent by the drag');
    ok(legGeom(o).c, 'drawn as a curve');
    ok($('#right [data-action="straighten"]'), 'Straighten offered');
    clickRight('straighten');
    eq(o.bend, 0);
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
    near(norm(o3.end)[0], 1, 1e-6, 'free leg turned to the nearest direction');
    const d4 = norm(o4.end);
    ok(Math.abs(d4[0] - 1) > 1e-3, 'does not land on the links');
    near(Math.abs(Math.atan2(d4[1], d4[0]) * 180 / Math.PI), 45, 1e-6, 'takes the nearest free direction');
  });

  test('Level fits selected legs around the ones that are not selected', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 });
    const keep = addLink(a.id, b.id), l2 = addLink(a.id, b.id), l3 = addLink(a.id, b.id);
    const up = addOpenLeg(a.id, 'n'), up2 = addOpenLeg(a.id, [-0.3, -1]);
    const before = JSON.stringify([keep, up]);
    select(l2.id, l3.id, up2.id);
    clickRight('level');
    eq(JSON.stringify([L(keep.id), L(up.id)]), before, 'unselected legs did not move');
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
    eq(JSON.stringify(L(straight.id)), before, 'straight leg unchanged');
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
    undo(); eq(L(l.id).aoA, [0, 0], 'one undo step');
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

  test('double-click: a tensor opens its text (even though the first click redraws it), empty canvas adds a circle', () => {
    settings.snap = true;
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), l = addLink(a.id, b.id); commit(); refreshAll();
    dblAt(tensorEl(b.id), toClient([b.x, b.y]));
    eq([...sel], [b.id], 'just that tensor, not its network');
    ok(document.activeElement && document.activeElement.closest('#right') && document.activeElement.matches('input[type="text"]'), 'its text box is focused');
    document.activeElement.blur();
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
    eq(L(ab.id).bend, -20, 'a bent link bends the other way');
    ok(a.fh && b.fh && c.fh, 'each tensor mirrored');
    clickRight('flipH');
    eq(pos(), start, 'flipping twice: back');
    eq(L(ab.id).bend, 20);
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

  test('text options: "Text" and the box on one row, font size and colour below it, without words', () => {
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), l = addLink(a.id, b.id);
    const x = addText({ x: 0, y: 200, text: 'hi' });
    for (const [id, size, chip] of [[a.id, 'tsize', 'tlabel'], [l.id, 'lsize', 'llabel'], [x.id, 'xsize', 'textColor']]) {
      select(id);
      const box = $('#right input.maintext'), tr = box.closest('.row');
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
      ok(gap <= 40, `${size}: the box sits close to "Text" (${r2(gap)} px from it)`);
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
    const a = addTensor({ x: 0, y: 0 }), b = addTensor({ shape: 'square', x: 96, y: 48, fill: 'tomato', rot: 15 });
    const c = addTensor({ x: 300, y: 0 });
    addLink(a.id, b.id); const out = addLink(a.id, c.id), o = addOpenLeg(a.id, 'w');
    select(a.id, b.id);
    clickRight('merge');
    eq(state.tensors.map(t => t.id).sort(), [b.id, c.id].sort(), 'a was contracted into b');
    eq([b.x, b.y, b.shape, b.w, b.rot, b.fill], [96, 48, 'square', SHAPES.square.w, 15, 'tomato'], 'b kept as it was');
    eq([L(out.id).a, L(out.id).b], [b.id, c.id], 'outer link moved over');
    eq(L(o.id).a, b.id, 'open leg moved onto b');
    const go = legGeom(L(o.id));
    near(outlineDepth(b, go.p0), 0, 0.3, 'from b’s edge'); ok(go.p1[0] < go.p0[0] - 20, 'still pointing west');
    eq([...sel], [b.id], 'result selected');
    const d = addTensor({ x: 0, y: 200 }), e = addTensor({ shape: 'rect', x: 150, y: 200 });
    select(e.id, d.id);
    clickRight('merge');
    ok(T(d.id) && !T(e.id), 'other order keeps the other one');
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
    L(l.id).label.off = 60;
    near(Math.abs(legLabelPos(L(l.id))[1]), 60, 1e-6, 'a label 60 pt off is drawn there');
    const lsz = $('#right input[data-prop="lsize"]'); lsz.value = ''; lsz.dispatchEvent(new Event('change', { bubbles: true }));
    eq(L(l.id).label.size, 28, 'an empty size falls back to 28');
  });

  /* ======================================================================
     Cut, and leg labels of older drawings
     ====================================================================== */
  test('Lines: colour, width and length first, the text options last', () => {
    const a = addTensor({ x: 0, y: 0 }), o = addOpenLeg(a.id, 'n');
    select(o.id);
    const sec = $$('#right .sec').find(s => /^Lines/.test(s.querySelector('h2').textContent));
    const y = sel => sec.querySelector(sel).getBoundingClientRect().top;
    ok(y('.sw[data-field="legColor"]') < y('input[data-prop="lw"]'), 'colour, then width');
    ok(y('input[data-prop="lw"]') < y('input[data-prop="llen"]'), 'then length');
    ok(y('input[data-prop="llen"]') < y('input.maintext'), 'then the text');
    ok(y('input.maintext') < y('input[data-prop="lsize"]'), 'font size and colour at the very end');
    eq(sec.lastElementChild, sec.querySelector('input[data-prop="lsize"]').closest('.row'), 'nothing after the text options');
  });

  test('Add tensor on leg: a new tensor on one selected open leg, the leg carrying on from it', () => {
    settings.snap = true;
    const a = addTensor({ x: 0, y: 0, fill: 'tomato' }), o = addOpenLeg(a.id, 'e', { color: 'olive', sw: 3, dash: true });
    o.label.text = 'i';
    select(o.id);
    const b = $('#right [data-group="leg"] [data-action="splitTensor"]');
    ok(b, 'offered in the leg group'); eq(b.textContent, 'Add tensor on leg');
    clickRight('splitTensor');
    eq(state.tensors.length, 2, 'one new tensor');
    const t = state.tensors.find(x => x.id !== a.id);
    eq([t.x, t.y], [96, 0], 'one link length along the leg (like MPS neighbours), on the grid');
    eq(t.fill, 'tomato', 'in the colour of its neighbour');
    ok(sel.has(t.id) && sel.size === 1, 'the new tensor is selected');
    ok(!L(o.id), 'the old leg is gone');
    const link = state.legs.find(l => l.b), open = state.legs.find(l => !l.b);
    eq([link.a, link.b], [a.id, t.id], 'linked to the old tensor');
    eq(open.a, t.id, 'an open leg carries on from it');
    ok(open.end[0] > 0 && Math.abs(open.end[1]) < 1e-6, 'in the same direction');
    eq([open.color, open.sw, open.dash, open.label.text], ['olive', 3, true, 'i'], 'with the old style and label');
    eq([link.color, link.sw, link.dash], ['olive', 3, true]);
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
    const l = addLink(a.id, b.id, { color: 'tomato', label: { text: '\\chi', t: 0.3 } });
    select(l.id);
    const btn = $('#right .actgroup[data-group="leg"] [data-action="cut"]');
    ok(btn, 'Cut is a leg option'); eq(btn.textContent, 'Cut');
    clickRight('cut');
    ok(!L(l.id), 'link gone');
    const [oa, ob] = openLegs();
    eq([oa.a, ob.a], [a.id, b.id], 'one on each tensor');
    const ga = legGeom(oa), gb = legGeom(ob);
    near(ga.p0[0], 24, 0.3); near(ga.p1[0], 24 + LEG_OUT, 0.3, 'a points towards b');
    near(gb.p0[0], 120, 0.3); near(gb.p1[0], 120 - LEG_OUT, 0.3, 'b points towards a');
    ok(gb.p1[0] - ga.p1[0] > 8, 'a gap where it was cut');
    eq([oa.color, ob.color], ['tomato', 'tomato'], 'same style');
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

  test('Contract puts the moved legs on the side where their tensor was', () => {
    const l = addTensor({ x: -96, y: 0 }), k = addTensor({ x: 0, y: 0 }), r = addTensor({ x: 96, y: 0 });
    addLink(l.id, k.id); addLink(k.id, r.id);
    const ul = addOpenLeg(l.id, 'n'), uk = addOpenLeg(k.id, 'n'), ur = addOpenLeg(r.id, 'n'), dl = addOpenLeg(l.id, 's');
    const own = JSON.stringify(uk);
    select(l.id, r.id, k.id); clickRight('merge');
    eq(state.tensors.map(t => t.id), [k.id]);
    eq(JSON.stringify(L(uk.id)), own, 'the kept tensor’s own leg stays');
    const x0 = id => legGeom(L(id)).p0[0];
    near(x0(ul.id), -LANE_GAP, 1e-6, 'leg from the left tensor leaves on the left');
    near(x0(ur.id), LANE_GAP, 1e-6, 'leg from the right tensor leaves on the right');
    near(x0(dl.id), -LANE_GAP, 1e-6, 'on the left even with nothing else going down');
    for (const id of [ul.id, ur.id, dl.id]) { const g = legGeom(L(id)); near(g.p0[0], g.p1[0], 1e-6, 'still straight up / down'); near(outlineDepth(k, g.p0), 0, 0.3, 'from the edge'); }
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
    const el = $(`#scene path[data-id="${b.id}"]`);
    eq($('#scene').firstElementChild, el, 'drawn first, below the tensors and legs');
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
    const ts = row3(), far = addTensor({ x: 0, y: 200 });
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
    for (const l of state.legs.filter(l => ids.has(l.a) && ids.has(l.b))) {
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

  test('contract box: Color and Edge side by side in two rows, Width under Edge, colours with dashed edges', () => {
    const [a, b] = row3();
    select(a.id, b.id); clickRight('boxFit');
    const sec = $$('#right .sec').find(s => s.querySelector('h2').textContent === 'Contract box');
    eq([...sec.querySelectorAll('.colorpair .sub')].map(s => s.textContent), ['Color', 'Edge']);
    const fill = sec.querySelector('.sw.pale').closest('.swatches'), edge = sec.querySelector('.sw[data-field="boxStroke"]').closest('.swatches');
    ok(edge.getBoundingClientRect().left > fill.getBoundingClientRect().right, 'side by side');
    near(edge.getBoundingClientRect().top, fill.getBoundingClientRect().top, 0.5, 'on the same height');
    for (const [name, pal, n, cols] of [['color', fill, 5, 3], ['edge', edge, 7, 4]]) {
      const sws = [...pal.children];
      eq(sws.length, n, `${name}: ${n} choices`);
      eq(new Set(sws.map(s => Math.round(s.getBoundingClientRect().top))).size, 2, `${name}: two rows`);
      eq(new Set(sws.map(s => Math.round(s.getBoundingClientRect().left))).size, cols, `${name}: ${cols} columns`);
    }
    const w = sec.querySelector('input[data-prop="boxsw"]'), wl = w.closest('.row').querySelector('.lbl');
    eq(wl.textContent, 'Width');
    near(wl.getBoundingClientRect().left, edge.getBoundingClientRect().left, 0.5, 'Width lined up with the edge colours');
    ok(wl.getBoundingClientRect().top >= edge.getBoundingClientRect().bottom, 'below them');
    for (const sw of sec.querySelectorAll('.sw.pale')) {
      eq(css(sw, 'border-top-style'), 'dashed', `${sw.dataset.color}: dashed edge`);
      eq(colorToHex(css(sw, 'border-top-color')), colorToHex(sw.dataset.color), 'in its own colour');
    }
    // the tensor section uses the same layout
    select(a.id);
    eq($$('#right .colorpair .sub').map(s => s.textContent), ['Color', 'Edge'], 'tensor: same names');
  });

  test('a contract box can be recoloured, moved, resized, copied, exported and deleted', async () => {
    const [a, b] = row3();
    select(a.id, b.id); clickRight('boxFit');
    const box = state.boxes[0];
    const sws = $$('#right .sw.pale[data-field="boxColor"]');
    eq(sws.map(s => s.dataset.color), PALETTE, 'pale versions of the palette');
    eq(sws.map(s => colorToHex(getComputedStyle(s).backgroundColor)), PALETTE.map(c => paleOf(c)), 'shown pale');
    eq(paleOf('tomato'), '#ffece9', 'very pale');
    $('#right .sw.pale[data-color="tomato"]').click();
    eq(box.color, 'tomato');
    eq($(`#scene path[data-id="${box.id}"]`).getAttribute('fill'), paleOf('tomato'));
    ok(!$('#right [data-prop="boxDash"]') && !/dashed/.test($('#right').textContent.split('Contract box').pop()), 'no switch for the dashes');
    $('#right .sw[data-field="boxStroke"][data-color="olive"]').click();
    eq(box.stroke, 'olive', 'edge colour can change');
    const el = $(`#scene path[data-id="${box.id}"]`);
    eq(el.getAttribute('stroke'), 'olive'); eq(el.getAttribute('stroke-dasharray'), '9 6', 'always dashed');
    // move by dragging its inside
    select();
    const pts0 = deepClone(box.pts), inside = toClient([0, 30]);
    canvasDrag($(`#scene path[data-id="${box.id}"]`), inside, [inside[0] + 24 * view.k, inside[1]]);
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
    ok(svg.indexOf(paleOf('tomato')) >= 0, 'in the export');
    sel.clear(); await exportPDF();
    eq(downloads.length, 1, 'PDF with boxes');
    deleteIds(state.boxes.map(x => x.id));
    eq(state.boxes.length, 0, 'deleted');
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
    box.innerHTML = `<div style="font:bold 20px var(--head);letter-spacing:.04em;color:${failed.length ? 'tomato' : 'olive'};padding-top:3px">${summary.toUpperCase()}</div>
      <button style="position:absolute;right:10px;top:10px" onclick="this.parentElement.remove()">Close</button>
      <pre id="testSummary" style="white-space:pre-wrap;margin:8px 0 0">${escXML(lines.join('\n'))}</pre>`;
    document.body.appendChild(box);
    document.body.dataset.tests = failed.length ? 'failed' : 'passed';
  }

  run();
})();
