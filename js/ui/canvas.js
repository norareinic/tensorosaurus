'use strict';
/* ---------- Editor canvas: view, rendering, mouse interaction ---------- */

/* the default zoom (shown as 100%): one grid step of 24 pt is about 19 px on screen */
const DEFAULT_ZOOM = 0.8;
const view = { x: 0, y: 0, k: DEFAULT_ZOOM };
let svgEl, worldEl, sceneEl, overlayEl, haloEl, marqueeEl, gridRect, boxesEl, boxHaloEl;
let drag = null;
let spaceDown = false;
let lastPointer = null; // [clientX, clientY]
/* world point under the pointer if it is over the canvas, else the middle of the view */
function pointerWorldOrCenter() {
  if (lastPointer) {
    const r = svgEl.getBoundingClientRect();
    if (lastPointer[0] >= r.left && lastPointer[0] <= r.right && lastPointer[1] >= r.top && lastPointer[1] <= r.bottom) return toWorld({ clientX: lastPointer[0], clientY: lastPointer[1] });
  }
  return viewCenterWorld();
}

function initCanvas() {
  svgEl = document.getElementById('canvas');
  worldEl = document.getElementById('world');
  sceneEl = document.getElementById('scene');
  overlayEl = document.getElementById('overlay');
  haloEl = document.getElementById('halo');
  boxesEl = document.getElementById('boxes'); boxHaloEl = document.getElementById('boxHalo');
  marqueeEl = document.getElementById('marquee');
  gridRect = document.getElementById('gridRect');
  const r = svgEl.getBoundingClientRect();
  view.x = r.width / 2; view.y = r.height / 2;
  initScrollbars();

  svgEl.addEventListener('pointerdown', onDown);
  // the browser's own mousedown would move the focus after onDown (e.g. away from the text box a double-click opens);
  // the canvas needs none of it: onDown blurs fields itself
  svgEl.addEventListener('mousedown', e => e.preventDefault());
  svgEl.addEventListener('pointermove', onMove);
  svgEl.addEventListener('pointerup', onUp);
  svgEl.addEventListener('pointercancel', onUp);
  // a click outside the canvas while a right-clicked leg hangs on the pointer: the leg stays where it is
  window.addEventListener('pointerdown', e => { if (drag && drag.mode === 'placeleg' && !svgEl.contains(e.target)) finishPlaceLeg(null); }, true);
  // on the whole stage: a pinch over the zoom buttons or a scrollbar zooms the board too, not the page
  document.getElementById('stage').addEventListener('wheel', onWheel, { passive: false });
  svgEl.addEventListener('contextmenu', e => e.preventDefault());

  // remember where the pointer is (paste goes there)
  window.addEventListener('pointermove', e => { lastPointer = [e.clientX, e.clientY]; }, true);
  applyView();
  // keep the drawing centred when the window / pane changes size
  let last = [r.width, r.height];
  new ResizeObserver(() => {
    const nr = svgEl.getBoundingClientRect();
    if (!nr.width || !nr.height) return;
    view.x += (nr.width - last[0]) / 2;
    view.y += (nr.height - last[1]) / 2;
    last = [nr.width, nr.height];
    applyView();
  }).observe(svgEl);
}

function toWorld(e) {
  const r = svgEl.getBoundingClientRect();
  return [(e.clientX - r.left - view.x) / view.k, (e.clientY - r.top - view.y) / view.k];
}
function viewCenterWorld() {
  const r = svgEl.getBoundingClientRect();
  return [(r.width / 2 - view.x) / view.k, (r.height / 2 - view.y) / view.k];
}
let overlayK = null; // zoom the overlay was drawn for (handles keep their size on screen)
function applyView() {
  worldEl.setAttribute('transform', `translate(${r2(view.x)} ${r2(view.y)}) scale(${view.k})`);
  document.getElementById('zoomPct').textContent = Math.round(view.k / DEFAULT_ZOOM * 100) + '%';
  if (overlayK !== null && overlayK !== view.k) renderOverlay();
  if (inplace) placeInplace();
  updateScrollbars();
  saveViewSoon();
}

/* ---------- the view survives a reload: the world point in the middle of the board and the zoom ---------- */
const VIEW_KEY = 'tensorosaurus.view2'; // 2: views saved under 'tensorosaurus.view' were often an automatic fit, far out
let viewSaveTimer = null;
function saveViewSoon() {
  clearTimeout(viewSaveTimer);
  viewSaveTimer = setTimeout(saveView, 250);
}
function saveView() {
  const r = svgEl.getBoundingClientRect();
  if (!r.width) return;
  try { localStorage.setItem(VIEW_KEY, JSON.stringify({ cx: (r.width / 2 - view.x) / view.k, cy: (r.height / 2 - view.y) / view.k, k: view.k })); } catch (e) { /* storage full or off */ }
}
/* back to the saved view; false if there is none */
function restoreView() {
  let v = null;
  try { v = JSON.parse(localStorage.getItem(VIEW_KEY) || 'null'); } catch (e) { v = null; }
  if (!v || ![v.cx, v.cy, v.k].every(Number.isFinite) || v.k <= 0) return false;
  const r = svgEl.getBoundingClientRect();
  view.k = clamp(v.k, 0.15, 8);
  view.x = r.width / 2 - v.cx * view.k; view.y = r.height / 2 - v.cy * view.k;
  applyView();
  return true;
}

/* ---------- scrollbars: the drawing (plus a margin) and the view together are the whole length; the thumb is the
   view. Drag a thumb to pan, click beside it to move a view's length that way. Hidden when it all fits. ---------- */
const SCROLL_PAD = 120; // px of room past the drawing
let contentBB = null;   // the drawing's box in world units, from renderCanvas
const scrollHold = { x: null, y: null }; // while a thumb is dragged, its range stays as it was (world units)
/* along one axis, in world units: the view [v0, v1] and the whole range [lo, hi] (drawing + margin, and the view) */
function scrollRange(axis) {
  const r = svgEl.getBoundingClientRect(), size = axis === 'x' ? r.width : r.height, o = axis === 'x' ? view.x : view.y;
  const v0 = -o / view.k, v1 = (size - o) / view.k;
  let lo = v0, hi = v1;
  if (contentBB) {
    const a = axis === 'x' ? contentBB.x : contentBB.y, b = a + (axis === 'x' ? contentBB.width : contentBB.height), pad = SCROLL_PAD / view.k;
    lo = Math.min(lo, a - pad); hi = Math.max(hi, b + pad);
  }
  const h = scrollHold[axis];
  if (h) { lo = Math.min(lo, h.lo); hi = Math.max(hi, h.hi); }
  return { lo, hi, v0, v1, size };
}
function updateScrollbars() {
  for (const axis of ['x', 'y']) {
    const bar = document.getElementById(axis === 'x' ? 'hscroll' : 'vscroll');
    if (!bar || !svgEl) continue;
    const { lo, hi, v0, v1 } = scrollRange(axis), span = hi - lo;
    const on = span > (v1 - v0) * 1.001;
    bar.classList.toggle('on', on);
    if (!on) continue;
    const len = axis === 'x' ? bar.clientWidth : bar.clientHeight, th = bar.firstElementChild;
    const tl = Math.max(20, (v1 - v0) / span * len), t0 = (v0 - lo) / span * len;
    th.style[axis === 'x' ? 'left' : 'top'] = clamp(t0, 0, len - tl) + 'px';
    th.style[axis === 'x' ? 'width' : 'height'] = tl + 'px';
  }
}
function initScrollbars() {
  for (const axis of ['x', 'y']) {
    const bar = document.getElementById(axis === 'x' ? 'hscroll' : 'vscroll');
    if (!bar) continue;
    const th = bar.firstElementChild, pos = e => (axis === 'x' ? e.clientX : e.clientY);
    let d = null;
    th.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      const { lo, hi } = scrollRange(axis), len = axis === 'x' ? bar.clientWidth : bar.clientHeight;
      scrollHold[axis] = { lo, hi }; // the range is kept while dragging, so the thumb stays under the pointer
      d = { start: pos(e), o: axis === 'x' ? view.x : view.y, per: (hi - lo) * view.k / (len || 1) };
      th.classList.add('dragging');
      try { th.setPointerCapture(e.pointerId); } catch (_) { /* gone */ }
    });
    th.addEventListener('pointermove', e => {
      if (!d) return;
      const v = d.o - (pos(e) - d.start) * d.per;
      if (axis === 'x') view.x = v; else view.y = v;
      applyView();
    });
    // the held range stays after the drag too (so the thumb does not jump back), until the drawing changes
    const end = () => { d = null; th.classList.remove('dragging'); };
    th.addEventListener('pointerup', end);
    th.addEventListener('pointercancel', end);
    bar.addEventListener('pointerdown', e => { // beside the thumb: a view's length towards the click
      if (e.target !== bar) return;
      e.preventDefault();
      const rb = th.getBoundingClientRect(), before = axis === 'x' ? e.clientX < rb.left : e.clientY < rb.top;
      const step = scrollRange(axis).size * 0.9 * (before ? 1 : -1); // px
      if (axis === 'x') view.x += step; else view.y += step;
      applyView();
    });
  }
}
function zoomAt(factor, sx, sy) {
  const k = clamp(view.k * factor, 0.15, 8);
  const f = k / view.k;
  view.x = sx - (sx - view.x) * f;
  view.y = sy - (sy - view.y) * f;
  view.k = k;
  applyView();
}
function zoomCenter(factor) {
  const r = svgEl.getBoundingClientRect();
  zoomAt(factor, r.width / 2, r.height / 2);
}
/* the box round everything drawn: contract boxes (#boxes) and the rest (#scene); null when nothing is */
function drawingBBox() {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const el of [boxesEl, sceneEl]) {
    if (!el || !el.querySelector('[data-id]')) continue;
    const b = el.getBBox();
    x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height);
  }
  return x0 === Infinity ? null : { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
function fitView() {
  const bb = drawingBBox();
  if (!bb) { const r = svgEl.getBoundingClientRect(); view.x = r.width / 2; view.y = r.height / 2; view.k = DEFAULT_ZOOM; applyView(); return; }
  const r = svgEl.getBoundingClientRect();
  const pad = 60;
  const k = clamp(Math.min((r.width - 2 * pad) / Math.max(bb.width, 1), (r.height - 2 * pad) / Math.max(bb.height, 1)), 0.15, DEFAULT_ZOOM); // fitting never zooms in past the default
  view.k = k;
  view.x = r.width / 2 - (bb.x + bb.width / 2) * k;
  view.y = r.height / 2 - (bb.y + bb.height / 2) * k;
  applyView();
}
/* the first view without a saved one: the default zoom, the drawing's middle in the middle (a big drawing is not
   shrunk to fit; the scrollbars reach the rest, Fit shows it all) */
function startView() {
  const r = svgEl.getBoundingClientRect();
  view.k = DEFAULT_ZOOM;
  const bb = drawingBBox() || { x: 0, y: 0, width: 0, height: 0 };
  view.x = r.width / 2 - (bb.x + bb.width / 2) * view.k;
  view.y = r.height / 2 - (bb.y + bb.height / 2) * view.k;
  applyView();
}

/* ---------- rendering ---------- */
function renderCanvas() {
  // contract boxes on a layer of their own under the selection halo (#halo), so halos show inside boxes too
  const items = buildScene(null, false), isBox = it => it.role === 'box';
  boxesEl.innerHTML = items.filter(isBox).map(it => itemSVG(it, true)).join('');
  sceneEl.innerHTML = items.filter(it => !isBox(it)).map(it => itemSVG(it, true)).join('');
  const prevBB = JSON.stringify(contentBB && [contentBB.x, contentBB.y, contentBB.width, contentBB.height]);
  try { contentBB = items.length ? drawingBBox() : null; } catch (e) { contentBB = null; }
  if (contentBB && !contentBB.width && !contentBB.height) contentBB = null;
  if (JSON.stringify(contentBB && [contentBB.x, contentBB.y, contentBB.width, contentBB.height]) !== prevBB) scrollHold.x = scrollHold.y = null;
  updateScrollbars();
  renderOverlay();
  if (inplace) {
    // the drawn text and its accents
    for (const t of sceneEl.querySelectorAll(`[data-id="${inplace.id}"][data-role="${inplace.role}"]`)) t.style.visibility = 'hidden';
    placeInplace();
  }
}
/* selection is shown as a pale mediumslateblue halo behind the objects (#halo);
   handles that must stay on top (open leg ends) and the guides of smart snapping go in #overlay */
const HALO = 7; // how far the halo reaches past an object's edge, in pt
function renderOverlay() {
  let h = '', o = '';
  for (const t of selTensors()) {
    if (isAnchor(t)) { h += `<circle cx="${r2(t.x)}" cy="${r2(t.y)}" r="${r2(4.5 + HALO)}"/>`; continue; }
    h += `<path d="${cmdsToD(tensorCmds(t))}" stroke-width="${r2(t.sw + 2 * HALO)}"/>`;
  }
  let bh = ''; // a selected box's halo goes under the boxes (#boxHalo), behind its dashed edge
  for (const b of selBoxes()) bh += `<path d="${cmdsToD(boxCmds(b))}" class="leghalo" stroke-width="${r2(b.sw + 2 * HALO)}"/>`;
  for (const w of selLines()) {
    for (const it of lineItems(w).filter(q => q.kind === 'text')) h += `<circle cx="${r2(it.x)}" cy="${r2(it.y)}" r="${r2(it.size * 0.9)}"/>`;
    for (const it of lineItems(w).filter(q => q.kind === 'path')) h += `<path d="${cmdsToD(it.cmds)}" class="leghalo" stroke-width="${r2(Math.max(it.sw, it.fill !== 'none' ? 1 : 0) + 2 * HALO)}"/>`;
    o += lineHandlesSVG(w);
  }
  for (const l of selLegs()) {
    const g = legGeom(l); if (!g) continue;
    h += `<path d="${cmdsToD(legCmds(g))}" class="leghalo" stroke-width="${r2(l.sw + 2 * HALO)}"/>`;
    o += legHandlesSVG(l, g);
    if (l.label.text) {
      const p = legLabelPos(l, g);
      h += `<circle cx="${r2(p[0])}" cy="${r2(p[1])}" r="${r2(l.label.size * 0.75)}"/>`;
    }
  }
  for (const x of selTexts()) {
    const b = textBox(x);
    const rot = x.rot ? ` transform="rotate(${r2(x.rot)} ${r2(x.x)} ${r2(x.y)})"` : '';
    h += `<rect x="${r2(x.x + b.cx - b.hw - HALO)}" y="${r2(x.y + b.cy - b.hh - HALO)}" width="${r2(2 * b.hw + 2 * HALO)}" height="${r2(2 * b.hh + 2 * HALO)}" rx="${HALO + 2}"${rot}/>`;
  }
  const F = drag && drag.mode === 'rotate' ? turnFrame(drag.frame, drag.delta) : selectionFrame();
  if (F && Math.max(F.w, F.h) >= 1) o += boxSVG(F); // its handles over the legs' own where they meet
  if (drag && drag.guides) o += guidesSVG(drag.guides);
  if (drawPts.length) o += drawnSVG();
  haloEl.innerHTML = h;
  boxHaloEl.innerHTML = bh;
  patchInner(overlayEl, o);
  overlayK = view.k;
}
/* put markup into an element, keeping the elements already there when only their attributes or text change. A pinch
   or scroll gesture sends all its wheel events to the element it started over; zooming redraws the handles, and a
   handle taken out of the page would get the rest of the gesture, so the zoom would stop (in Chrome and Firefox). */
const patchScratch = document.createElementNS('http://www.w3.org/2000/svg', 'g');
function patchInner(el, html) {
  patchScratch.innerHTML = html;
  const same = (a, b) => a.children.length === b.children.length &&
    [...a.children].every((c, i) => c.tagName === b.children[i].tagName && same(c, b.children[i]));
  if (!same(el, patchScratch)) { el.innerHTML = html; return; }
  const sync = (a, b) => {
    for (const at of [...a.attributes]) if (!b.hasAttribute(at.name)) a.removeAttribute(at.name);
    for (const at of b.attributes) if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
    if (!a.children.length) { if (a.textContent !== b.textContent) a.textContent = b.textContent; }
    else [...a.children].forEach((c, i) => sync(c, b.children[i]));
  };
  [...el.children].forEach((c, i) => sync(c, patchScratch.children[i]));
  patchScratch.innerHTML = '';
}

/* sliding a leg: the whole leg moves with the pointer, in any direction; its ends slide along the
   tensor edges and the part in between keeps its shape. Works on aim points kept inside the shapes. */
function aimForSlide(t, ao, toward) { // an aim point inside the shape that gives the same edge point
  if (isAnchor(t) || (!ao[0] && !ao[1]) || outlineDepth(t, [t.x + ao[0], t.y + ao[1]]) > 0.5) return ao.slice();
  const p = attachPoint(t, ao, toward), d = norm([toward[0] - p[0], toward[1] - p[1]]);
  const aim = [p[0] - d[0] * 4 - t.x, p[1] - d[1] * 4 - t.y];
  return outlineDepth(t, [t.x + aim[0], t.y + aim[1]]) > 0.5 ? aim : ao.slice();
}
function startSlide(l) {
  const r = legAims(l);
  const base = { aoA: aimForSlide(r.A, l.aoA, r.ta), aoB: r.B ? aimForSlide(r.B, l.aoB, r.tb) : l.aoB.slice() };
  const need = [];
  const keepIn = (t, ao) => { if (!isAnchor(t)) need.push({ t, ao, min: Math.min(3, outlineDepth(t, [t.x + ao[0], t.y + ao[1]])) - 1e-6 }); };
  keepIn(r.A, base.aoA);
  if (r.B) keepIn(r.B, base.aoB);
  return { mode: 'slide', base, need, fixA: isAnchor(r.A), fixB: !!r.B && isAnchor(r.B), orig: { aoA: l.aoA.slice(), aoB: l.aoB.slice() } };
}
const slideOk = (d, v) => d.need.every(e => outlineDepth(e.t, [e.t.x + e.ao[0] + v[0], e.t.y + e.ao[1] + v[1]]) >= e.min);
function slideFurthest(d, from, step) { // as far along step as the ends stay on their tensors
  const at = f => [from[0] + step[0] * f, from[1] + step[1] * f];
  if (slideOk(d, at(1))) return at(1);
  let lo = 0, hi = 1;
  for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (slideOk(d, at(mid))) lo = mid; else hi = mid; }
  return at(lo);
}
function dragSlide(d, m, snap) {
  let want = [m[0] - d.start[0], m[1] - d.start[1]];
  if (snap) { // whole half-lanes, so slid legs line up with levelled ones
    const a = d.base.aoA, st = LANE_GAP / 2;
    want = [Math.round((a[0] + want[0]) / st) * st - a[0], Math.round((a[1] + want[1]) / st) * st - a[1]];
  }
  let v = [0, 0];
  for (let i = 0; i < 3; i++) { // stopped by an edge: keep sliding along it
    v = slideFurthest(d, v, [want[0] - v[0], want[1] - v[1]]);
    v = slideFurthest(d, v, [want[0] - v[0], 0]);
    v = slideFurthest(d, v, [0, want[1] - v[1]]);
  }
  const l = legById(d.id), move = ao => { const w = [ao[0] + v[0], ao[1] + v[1]]; return Math.hypot(w[0], w[1]) < 1e-6 ? [0, 0] : w; };
  l.aoA = d.fixA ? d.orig.aoA.slice() : move(d.base.aoA);
  if (l.b) l.aoB = d.fixB ? d.orig.aoB.slice() : move(d.base.aoB);
}

/* a leg label goes along its leg and away from it, up to LEG_LABEL_MAX_OFF either side */
function dragLabel(d, m) {
  setLegLabelAt(legById(d.id), [m[0] + d.grab[0], m[1] + d.grab[1]]);
}
/* the box of a leg label as drawn (an estimate before it is) */

/* a QR / SVD label goes along its cut and away from it, like a leg label */
function dragLineLabel(d, m) {
  const w = lineById(d.id), p = [m[0] + d.grab[0], m[1] + d.grab[1]], g = lineGeom(w);
  const t = projectOnGeom(g, p), at = geomAt(g, t), n = labelNormal(at.d);
  const off = (p[0] - at.p[0]) * n[0] + (p[1] - at.p[1]) * n[1];
  w.lt = Math.round(t * 1000) / 1000;
  w.loff = Math.round(clamp(off, -LEG_LABEL_MAX_OFF, LEG_LABEL_MAX_OFF));
}

/* ---------- hand-drawn contract boxes and tensors: their button, then draw a loop on the canvas ----------
   In one or more strokes: each goes on from where the last one ended (pressed elsewhere: straight over to there). It ends by
   itself when the loop closes: the pen back within CLOSE_PX of where it started; Enter closes it straight from where it is */
const CLOSE_PX = 10; // on screen
const DRAW_BUTTONS = { box: 'btnBoxHand', tensor: 'btnTensorHand' };
let drawMode = null; // 'box' | 'tensor'
let drawPts = [], drawStrokes = []; // the line so far, in the world, and where in it each stroke starts
let drawUndone = []; // the points of the strokes taken back, the last one last
function setDrawMode(kind) {
  drawMode = kind || null;
  if (drag && drag.mode === 'draw') drag = null;
  if (drawPts.length || drawUndone.length) { drawPts = []; drawStrokes = []; drawUndone = []; renderOverlay(); updateUndoButtons(); }
  svgEl.classList.toggle('drawmode', !!drawMode);
  for (const k in DRAW_BUTTONS) {
    const btn = document.getElementById(DRAW_BUTTONS[k]);
    if (btn) btn.classList.toggle('on', drawMode === k);
  }
  if (drawMode && sel.size) { sel.clear(); refreshAll(); } // so no key meant for the line changes other objects
}
/* the pen goes to m: drawing on the way there (down), or put down there */
function drawTo(m, down) {
  const start = drawPts[0], last = drawPts[drawPts.length - 1], px = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) * view.k;
  if (last && px(m, last) < 2) return;
  if (last && (down ? segDist(start, last, m) * view.k : px(m, start)) <= CLOSE_PX) {
    // a loop by now: it has been well away from its start
    if (drawPts.some(p => px(p, start) > 2 * CLOSE_PX) && closeDrawn()) return;
  }
  drawPts.push(m);
  renderOverlay();
  if (!last || drawUndone.length) { drawUndone = []; updateUndoButtons(); } // a new stroke: nothing to put back
}
/* ⌘Z while drawing: take back the last stroke (with the straight bit to where it was pressed); false: there is none */
function undoStroke() {
  if (!drawPts.length) return false;
  if (drag && drag.mode === 'draw') drag = null;
  let n = drawStrokes.pop();
  while (n === drawPts.length) n = drawStrokes.pop(); // a press that drew nothing
  drawUndone.push(drawPts.splice(n));
  renderOverlay(); updateUndoButtons();
  return true;
}
/* ⇧⌘Z while drawing: put back the last stroke taken back; false: there is none */
function redoStroke() {
  if (!drawUndone.length) return false;
  drawStrokes.push(drawPts.length);
  drawPts.push(...drawUndone.pop());
  renderOverlay(); updateUndoButtons();
  return true;
}
/* make the box or tensor of the line so far, straight back to its start; false: it is too small, or just a line there and back */
function closeDrawn() {
  if (!drawPts.length) return false;
  const [x0, y0, x1, y1] = bbOf(drawPts);
  if (Math.min(x1 - x0, y1 - y0) < 12) return false;
  const o = finishDrawn(drawPts, drawMode, Math.max(x1 - x0, y1 - y0));
  setDrawMode(null);
  sel.clear(); sel.add(o.id); commit(); refreshAll();
  return true;
}
/* the line so far, a ring where it closes and, with the pen up, a dot where it goes on */
function drawnSVG() {
  const dot = (p, cls, r) => `<circle class="${cls}" cx="${r2(p[0])}" cy="${r2(p[1])}" r="${r2(r / view.k)}"/>`;
  return `<path class="drawpath" d="${cmdsToD(drawPts.map((p, i) => [i ? 'L' : 'M', p[0], p[1]]))}"/>` + dot(drawPts[0], 'drawstart', CLOSE_PX)
    + (drag && drag.mode === 'draw' ? '' : dot(drawPts[drawPts.length - 1], 'drawend', 4));
}
function finishDrawn(pts, kind, size) {
  // closed back to where it started, evenly spaced; a small tensor in smaller steps, to keep its shape
  const s = kind === 'tensor' ? smoothLoop(pts, clamp(size / 16, 2, 6)) : smoothLoop(pts);
  if (kind === 'tensor') {
    const t = addHandTensor(s);
    if (settings.snap) { t.x = snapV(t.x); t.y = snapV(t.y); }
    return t;
  }
  return addBox({ shape: 'hand', pts: s.map(p => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]) });
}

/* three handles on a selected leg: where it leaves each tensor (or its free end) and its middle; in Handles mode
   (legHandleMode, the Handles button) also curve handles: one out of each end, two through the middle; all smaller on a short leg, for room */
const LEG_HANDLE_PX = 4; // radius on screen: small, so a selected network can be dragged between them
let legHandleMode = false;
function legHandlesSVG(l, g) {
  const A = tensorById(l.a), B = l.b ? tensorById(l.b) : null, mid = geomAt(g, 0.5).p;
  const room = (Math.hypot(mid[0] - g.p0[0], mid[1] - g.p0[1]) + Math.hypot(mid[0] - g.p1[0], mid[1] - g.p1[1])) * view.k;
  const r = (legHandleMode ? Math.max(3, Math.min(LEG_HANDLE_PX, room / 11)) : LEG_HANDLE_PX) / view.k;
  const dot = (p, lh, cls = '') => `<circle class="leghandle${cls}" data-lh="${lh}" data-lid="${l.id}" cx="${r2(p[0])}" cy="${r2(p[1])}" r="${r2(r)}"/>`;
  let s = '';
  if (legHandleMode) {
    const [[, ka, ma], [, mb, kb]] = legHalves(g), line = (p, q) => `<line class="hkline" x1="${r2(p[0])}" y1="${r2(p[1])}" x2="${r2(q[0])}" y2="${r2(q[1])}" stroke-width="${r2(1.5 / view.k)}"/>`;
    s += line(g.p0, ka) + line(g.p1, kb) + line(ma, mb) + dot(ka, 'ka', ' hk') + dot(kb, 'kb', ' hk') + dot(ma, 'ma', ' hk') + dot(mb, 'mb', ' hk');
  }
  s += dot(mid, 'mid', ' mid');
  if (!isAnchor(A)) s += dot(g.p0, 'a', ' edge');
  if (B) { if (!isAnchor(B)) s += dot(g.p1, 'b', ' edge'); }
  else s += dot(g.p1, 'end', ' endhandle');
  return s;
}
/* three handles on a selected free line: its ends and its middle */
function lineHandlesSVG(w) {
  const r = LEG_HANDLE_PX / view.k, g = lineGeom(w);
  const dot = (p, wh, cls) => `<circle class="leghandle ${cls}" data-wh="${wh}" data-wid="${w.id}" cx="${r2(p[0])}" cy="${r2(p[1])}" r="${r2(r)}"/>`;
  return dot(geomAt(g, 0.5).p, 'mid', 'mid') + dot(w.p0, 'p0', 'endhandle') + dot(w.p1, 'p1', 'endhandle');
}
function startLineHandle(el, m, screen) {
  const id = el.dataset.wid, w = lineById(id), which = el.dataset.wh;
  if (!w) return;
  drag = which === 'mid' ? { mode: 'wbend', id, start: m, screen, moved: false } : { mode: 'wend', id, which, start: m, screen, orig: w[which].slice(), moved: false };
  svgEl.classList.add('grabbing');
}
function startLegHandle(el, m, screen) {
  const id = el.dataset.lid, l = legById(id), kind = el.dataset.lh;
  if (!l) return;
  if (kind === 'end') drag = { mode: 'end', id, start: m, screen, orig: l.end.slice(), moved: false };
  else if (kind === 'mid') { // the middle moves freely (see 'bend'): from the handles the leg has now
    const g = legGeom(l);
    drag = { mode: 'bend', id, start: m, screen, moved: false, k: legHandlePoints(g).map(p => p.slice()), mid0: geomAt(g, 0.5).p };
  }
  else if (kind.length === 2) drag = { mode: 'legk', id, side: kind[1], middle: kind[0] === 'm', start: m, screen, moved: false }; // ka, kb, ma, mb
  else drag = { mode: 'attach', id, side: kind, start: m, screen, moved: false, free: l.b ? null : legAims(l).q1 };
  svgEl.classList.add('grabbing');
}
/* slide a leg's end around the tensor's edge; near the automatic spot it lets go and follows the tensors again */
function dragAttach(d, m, snap) {
  const l = legById(d.id), t = tensorById(d.side === 'a' ? l.a : l.b), key = d.side === 'a' ? 'aoA' : 'aoB';
  let a = angleOf([m[0] - t.x, m[1] - t.y]);
  // on a straight side the end goes where the pointer is along it (snapping: to the grid, in even steps all the way
  // to its ends); on a round edge or a corner, towards the pointer from the centre (snapping: 15° steps)
  const sd = sideAt(t, edgePoint(t, [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)]));
  let e;
  if (sd) {
    const s = clamp((m[0] - sd.p[0]) * sd.u[0] + (m[1] - sd.p[1]) * sd.u[1], 0, sd.len);
    e = snap ? snapOnSide(t, sd, s) : [sd.p[0] + sd.u[0] * s, sd.p[1] + sd.u[1] * s];
  } else {
    if (snap) a = (t.rot || 0) + Math.round((a - (t.rot || 0)) / 15) * 15;
    e = edgePoint(t, [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)]);
    if (snap && sideAt(t, e)) { // the 15° step would jump off this corner: the side nearest the pointer
      const q = nearestSide(t, m);
      e = snapOnSide(t, q, q.s);
    }
  }
  const r = legAims(l);
  const toward = (r.c || r.tan) ? (d.side === 'a' ? r.ta : r.tb) : d.free || (d.side === 'a' ? r.q1 : r.q0);
  const auto = attachPoint(t, [0, 0], toward);
  l[key] = Math.hypot(e[0] - auto[0], e[1] - auto[1]) < 4 ? [0, 0] : [e[0] - t.x, e[1] - t.y];
  if (d.free) l.end = [d.free[0] - t.x - l.aoA[0], d.free[1] - t.y - l.aoA[1]]; // the free end stays put
}

/* ---------- selection box: resize handles on the frame, rotation just outside the corners ---------- */
const HANDLES = { nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0] };
const HANDLE_PX = 8;   // handle side on screen
const ROTZONE_PX = 22; // rotate area past each corner, on screen
const MIN_SIDE = 6;    // smallest side (pt) a resize leaves
const RESIZE_CURSORS = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'];

/* unrotated box of a free text around its point: offset of the box centre and half sizes */
/* line up a free text's lines another way ('left' | 'center' | 'right'), the text staying where it is: its point
   moves (along the text, turn included) to the block's left edge, middle or right edge */
function setTextAlign(x, how) {
  if ((x.align || 'center') === how || !TEXT_ALIGNS.includes(how)) return;
  const b = textBox(x), v = rotVec([b.cx + { left: -1, center: 0, right: 1 }[how] * b.hw, 0], x.rot || 0);
  x.x = Math.round((x.x + v[0]) * 100) / 100; x.y = Math.round((x.y + v[1]) * 100) / 100;
  x.align = how;
}
function turnFrame(F, deg) {
  const ang = F.ang + deg, a = ang * Math.PI / 180;
  return { ...F, ang, e1: [Math.cos(a), Math.sin(a)], e2: [-Math.sin(a), Math.cos(a)] };
}
const frameLocal = (F, p) => { const q = [p[0] - F.c[0], p[1] - F.c[1]]; return [q[0] * F.e1[0] + q[1] * F.e1[1], q[0] * F.e2[0] + q[1] * F.e2[1]]; };
const frameWorld = (F, u, v) => [F.c[0] + F.e1[0] * u + F.e2[0] * v, F.c[1] + F.e1[1] * u + F.e2[1] * v];
const dirAngle = (F, hx, hy) => F.ang + Math.atan2(hy, hx) * 180 / Math.PI;

function resizeCursor(deg) {
  return RESIZE_CURSORS[((Math.round(deg / 45) % 4) + 4) % 4];
}
/* curved double arrow, bulging towards the corner it sits at (deg = direction of that corner) */
const rotCursorCache = new Map();
function rotateCursor(deg) {
  const k = Math.round(deg) % 360;
  if (!rotCursorCache.has(k)) {
    const shape = (stroke, sw, aw) => `<path d="M8 6A10 10 0 0 1 18 16" fill="none" stroke="${stroke}" stroke-width="${sw}"/><path d="M4 6 9 2.5 9 9.5ZM18 20 14.5 15 21.5 15Z" fill="${stroke}" stroke="${stroke}" stroke-width="${aw}" stroke-linejoin="round"/>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><g transform="rotate(${k + 45} 12 12)">${shape('#fff', 4, 2.5)}${shape('#000', 1.6, 0)}</g></svg>`;
    rotCursorCache.set(k, `url('data:image/svg+xml,${encodeURIComponent(svg)}') 12 12, alias`);
  }
  return rotCursorCache.get(k);
}
function boxSVG(F) {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => frameWorld(F, a * F.w / 2, b * F.h / 2));
  let s = `<path class="selbox" d="M${corners.map(p => r2(p[0]) + ' ' + r2(p[1])).join('L')}Z"/>`;
  const hs = HANDLE_PX / view.k, z = ROTZONE_PX / view.k, rot = `rotate(${r2(F.ang)}`;
  for (const [name, [hx, hy]] of Object.entries(HANDLES)) {
    if (!hx || !hy) continue;
    // a square past the corner, along the diagonal, that turns the selection
    const p = frameWorld(F, hx * (F.w / 2 + z / 2), hy * (F.h / 2 + z / 2));
    s += `<rect class="rotzone" data-xf="rotate" data-h="${name}" x="${r2(p[0] - z / 2)}" y="${r2(p[1] - z / 2)}" width="${r2(z)}" height="${r2(z)}" transform="${rot} ${r2(p[0])} ${r2(p[1])})" style="cursor: ${rotateCursor(dirAngle(F, hx, hy))}"/>`;
  }
  for (const [name, [hx, hy]] of Object.entries(HANDLES)) {
    if (F.turnOnly || (!hx && F.w < 1) || (!hy && F.h < 1)) continue;
    const p = frameWorld(F, hx * F.w / 2, hy * F.h / 2);
    s += `<rect class="handle" data-xf="scale" data-h="${name}" x="${r2(p[0] - hs / 2)}" y="${r2(p[1] - hs / 2)}" width="${r2(hs)}" height="${r2(hs)}" transform="${rot} ${r2(p[0])} ${r2(p[1])})" style="cursor: ${resizeCursor(dirAngle(F, hx, hy))}"/>`;
  }
  return s;
}

function startTransform(el, m, screen) {
  const frame = selectionFrame();
  if (!frame) return;
  drag = Object.assign(transformStart(frame), { mode: el.dataset.xf, handle: el.dataset.h, start: m, screen, moved: false, delta: 0 });
  svgEl.style.setProperty('--xcur', el.style.cursor);
  svgEl.classList.add('xform');
}
/* scale factors along the box axes for the handle being dragged to world point p; the opposite side of the box stays */
function scaleFactors(F, handle, p, uniform) {
  const [hx, hy] = HANDLES[handle];
  const q = frameLocal(F, p);
  const A = [-hx * F.w / 2, -hy * F.h / 2];
  const H = [hx * F.w / 2, hy * F.h / 2];
  const dx = H[0] - A[0], dy = H[1] - A[1];
  let sx = hx && Math.abs(dx) > 0.5 ? (q[0] - A[0]) / dx : 1;
  let sy = hy && Math.abs(dy) > 0.5 ? (q[1] - A[1]) / dy : 1;
  if (uniform) {
    let s;
    if (hx && hy) s = (dx * dx + dy * dy) > 0 ? ((q[0] - A[0]) * dx + (q[1] - A[1]) * dy) / (dx * dx + dy * dy) : 1;
    else s = hx ? sx : sy;
    sx = sy = s;
  }
  // never flip or shrink a side below MIN_SIDE
  const minX = F.w > 0.5 ? MIN_SIDE / F.w : 0, minY = F.h > 0.5 ? MIN_SIDE / F.h : 0;
  if (uniform) { sx = sy = Math.max(sx, minX, minY); }
  else { sx = Math.max(sx, minX); sy = Math.max(sy, minY); }
  return { sx, sy, A, corner: !!(hx && hy), axis: hx ? 'x' : 'y' };
}
/* resize the selection: positions follow the box, tensors and texts grow with it */
function applyScale(d, k) {
  restoreTransform(d);
  const F = d.frame, { sx, sy, A } = k;
  const f = p => { const l = frameLocal(F, p); return frameWorld(F, A[0] + sx * (l[0] - A[0]), A[1] + sy * (l[1] - A[1])); };
  if (F.legsOnly) { reshapeLegs(d, f); return; }
  const g = Math.sqrt(sx * sy);
  const maps = new Map(); // tensor id -> how its attach points stretch
  for (const o of d.orig.tensors) {
    const t = tensorById(o.id);
    [t.x, t.y] = f([o.x, o.y]);
    if (isAnchor(t)) { maps.set(t.id, v => v); continue; }
    const rel = ((((o.rot || 0) - F.ang) % 180) + 180) % 180;
    let fw = g, fh = g; // turned against the box: keep its proportions
    if (rel < 0.5 || rel > 179.5) { fw = sx; fh = sy; } else if (Math.abs(rel - 90) < 0.5) { fw = sy; fh = sx; }
    t.w = Math.max(MIN_SIDE, o.w * fw); t.h = Math.max(MIN_SIDE, o.h * fh);
    fw = t.w / o.w; fh = t.h / o.h;
    const a = (o.rot || 0) * Math.PI / 180, u1 = [Math.cos(a), Math.sin(a)], u2 = [-Math.sin(a), Math.cos(a)];
    maps.set(t.id, v => {
      const p = (v[0] * u1[0] + v[1] * u1[1]) * fw, q = (v[0] * u2[0] + v[1] * u2[1]) * fh;
      return [u1[0] * p + u2[0] * q, u1[1] * p + u2[1] * q];
    });
  }
  for (const o of d.orig.legs) {
    const l = legById(o.id), ma = maps.get(l.a), mb = l.b ? maps.get(l.b) : null;
    if (ma) l.aoA = ma(o.aoA);
    if (mb) l.aoB = mb(o.aoB);
    if (ma && mb) l.bend = o.bend * g;
    const m1 = l.b ? mb : ma; // an open leg's free end goes with its tensor
    if (o.tan) l.tan = [ma ? norm(ma(o.tan[0])) : o.tan[0].slice(), m1 ? norm(m1(o.tan[1])) : o.tan[1].slice()];
    if (o.hk && (ma || mb)) l.hk = o.hk.map(h => h * g);
    if (o.mid && (ma || mb)) l.mid = o.mid.map(v => [v[0] * g, v[1] * g]);
    if (d.free.has(l.id)) {
      const A2 = tensorById(l.a), p = f(d.free.get(l.id));
      l.end = [p[0] - A2.x - l.aoA[0], p[1] - A2.y - l.aoA[1]];
    }
  }
  keepOpenLegLengths(d.lens);
  const ts = k.corner ? g : k.axis === 'x' ? sx : sy;
  for (const o of d.orig.texts) {
    const x = textById(o.id);
    [x.x, x.y] = f([o.x, o.y]);
    x.size = Math.max(4, Math.round(o.size * ts * 10) / 10);
  }
  for (const o of d.orig.boxes) boxById(o.id).pts = o.pts.map(f);
  for (const o of d.orig.lines) { const w = lineById(o.id); w.p0 = f(o.p0); w.p1 = f(o.p1); w.bend = Math.round(o.bend * g * 100) / 100; }
}

/* ---------- smart snapping (js/layout/snap.js) in the drags ---------- */
const SNAP_PX = 6; // on screen: how near something must be to line up with it
/* what the drag can line up: the lines of what it moves (ids) as they were at its start, and of the rest in view */
function dragLines(moving) {
  if (!drag.lines) {
    const r = svgEl.getBoundingClientRect(), x0 = -view.x / view.k, y0 = -view.y / view.k;
    const area = { x0, y0, x1: x0 + r.width / view.k, y1: y0 + r.height / view.k };
    drag.lines = { moving, mine: snapLines(moving, true), theirs: snapLines(moving, false, area) };
  }
  return drag.lines;
}
/* the end p of line or leg id lined up with the lines of these kinds (and the extra ones), else at gridP */
function snapPoint(p, id, kinds, gridP, extra = [[], []]) {
  const theirs = dragLines(new Set([id])).theirs.map((T, i) => T.concat(extra[i]));
  const linesAt = q => kinds.map(k => pointLines(q, [k, k])).reduce((a, b) => a.map((v, i) => v.concat(b[i])), [[], []]);
  const mine = linesAt(p);
  const q = p.map((v, i) => { const s = snapShift(mine[i], theirs[i], 0, SNAP_PX / view.k); return s === null ? gridP[i] : v + s; });
  drag.guides = { lines: snapGuides(linesAt(q), theirs), steps: [[], []] };
  return q;
}
/* the free end p of open leg id, snapped to the grid and / or to other objects */
function snapLegEnd(p, id, grid, near) {
  const gridP = grid ? snapEnd(p) : p;
  return near ? snapPoint(p, id, ['mid', 'end'], gridP) : gridP;
}
/* where the box handle (from h0, now at p; factors k) goes to line the resized selection up with other objects, else
   gridP; uniform: one factor for both axes */
function snapHandle(L, h0, p, k, F, uniform, gridP) {
  const A = frameWorld(F, k.A[0], k.A[1]), reach = [h0[0] - A[0], h0[1] - A[1]], pull = SNAP_PX / view.k;
  const side = reach.map(v => (Math.abs(v) < 0.5 ? 0 : Math.sign(v)));
  if (uniform) {
    const len = Math.hypot(reach[0], reach[1]);
    const s = pickSnap([0, 1].flatMap(i => stretchSnaps(L.mine[i], L.theirs[i], A[i], side[i], len).map(c => ({ ...c, key: i + c.key }))), k.sx * len, pull);
    return s === null ? gridP : A.map((v, i) => v + reach[i] * s / len);
  }
  return p.map((v, i) => {
    if (!side[i]) return v;
    const s = pickSnap(stretchSnaps(L.mine[i], L.theirs[i], A[i], side[i], Math.abs(reach[i])), (v - A[i]) * side[i], pull);
    return s === null ? gridP[i] : A[i] + side[i] * s;
  });
}
/* the guides of a resize, along the axes it changes: what is lined up, or the rows at equal steps when they are and not
   even two of their centres line up */
function stretchGuides(L, h0, F, k) {
  const A = frameWorld(F, k.A[0], k.A[1]), mine = snapLines(L.moving, true), out = { lines: [[], []], steps: [[], []] };
  snapGuides(mine, L.theirs).forEach((g, i) => {
    if (k.sx !== k.sy && Math.abs(h0[i] - A[i]) < 0.5) return; // this axis stays as it is
    if (g.length < 2 || g[0].edge) out.steps[i] = equalSteps(mine[i], L.theirs[i]);
    if (!out.steps[i].length) out.lines[i] = g;
  });
  return out;
}
/* guides: thin lines through what is lined up, a little past it; rows at equal steps as a line with a tick at each */
function guidesSVG({ lines, steps }) {
  const past = 8 / view.k, at = (i, v, o) => (i ? `${r2(o)} ${r2(v)}` : `${r2(v)} ${r2(o)}`);
  const seg = (i, v, lo, hi) => `M${at(i, v, lo)}L${at(i, v, hi)}`;
  let d = '';
  lines.forEach((gs, i) => gs.forEach(g => { d += seg(i, g.v, g.lo - past, g.hi + past); }));
  steps.forEach((rows, i) => rows.forEach(q => {
    d += seg(1 - i, q.at, q.v, q.v + q.n * q.step);
    for (let j = 0; j <= q.n; j++) d += seg(i, q.v + j * q.step, q.at - past, q.at + past);
  }));
  return d && `<path class="guide" d="${d}"/>`;
}

/* ---------- hit helpers ---------- */
function targetOf(e) {
  const el = e.target.closest && e.target.closest('[data-id]');
  return el ? { id: el.dataset.id, role: el.dataset.role } : null;
}
function tensorAt(m, exclude) {
  for (let i = state.tensors.length - 1; i >= 0; i--) {
    const t = state.tensors[i];
    if (t.id === exclude) continue;
    if (isAnchor(t) ? Math.hypot(m[0] - t.x, m[1] - t.y) <= Math.max(t.w, t.h) / 2 + 8 : flattenCmds(tensorCmds(t)).some(p => pointInPoly(m, p) || p.some((q, j) => segDist(m, q, p[(j + 1) % p.length]) <= t.sw / 2 + 4))) return t; // the real outline + 4 pt
  }
  return null;
}

/* ---------- pointer handlers ---------- */
function onDown(e) {
  if (e.target.closest('#zoomctl')) return;
  if (drag && drag.mode === 'placeleg') { finishPlaceLeg(toWorld(e)); return; } // this click drops the new leg
  if (isDoublePress(e)) { onDbl(e); return; }
  try { svgEl.setPointerCapture(e.pointerId); } catch (_) { /* pointer already gone */ }
  document.activeElement && document.activeElement.blur && document.activeElement !== document.body && document.activeElement.blur();
  const m = toWorld(e);
  const screen = [e.clientX, e.clientY];

  // right button on a tensor: draw a new leg out of it (see 'newleg'); elsewhere the right button pans
  if (e.button === 2 && !spaceDown) {
    const hit = targetOf(e), t = hit && (hit.role === 'tensor' || hit.role === 'tlabel') && tensorById(hit.id);
    if (t) { drag = { mode: 'newleg', tid: t.id, start: m, screen, moved: false, legId: null }; return; }
  }
  if (e.button === 1 || e.button === 2 || spaceDown) {
    // a right-click on a leg (no drag) is handled on pointer up (rightClickLeg); a right-drag pans as anywhere
    const hit = e.button === 2 && !spaceDown ? targetOf(e) : null, lh = e.button === 2 && e.target.closest && e.target.closest('#overlay [data-lh]');
    const leg = lh ? legById(lh.dataset.lid) : hit && hit.role === 'leg' && legById(hit.id); // a selected leg's handles count too
    drag = { mode: 'pan', screen, vx: view.x, vy: view.y, legRight: leg ? { id: leg.id, m } : null };
    svgEl.classList.add('panning');
    return;
  }
  if (drawMode) { drag = { mode: 'draw', screen, moved: false }; drawStrokes.push(drawPts.length); drawTo(m, false); return; }
  const wh = e.target.closest && e.target.closest('#overlay [data-wh]');
  if (wh) { startLineHandle(wh, m, screen); renderOverlay(); return; }
  const lh = e.target.closest && e.target.closest('#overlay [data-lh]');
  if (lh) { startLegHandle(lh, m, screen); renderOverlay(); return; }
  const xf = e.target.closest && e.target.closest('#overlay [data-xf]');
  if (xf) { startTransform(xf, m, screen); return; }
  const hit = targetOf(e);
  const add = e.shiftKey || e.metaKey || e.ctrlKey;

  if (!hit) {
    if (!add) sel.clear();
    drag = { mode: 'marquee', start: m, screen, base: new Set(sel) };
    renderOverlay(); renderPanel();
    return;
  }
  const { id, role } = hit;

  if (role === 'end') {
    if (!add) { sel.clear(); }
    sel.add(id);
    const l = legById(id);
    drag = { mode: 'end', id, start: m, screen, orig: l.end.slice(), moved: false };
    svgEl.classList.add('grabbing');
    renderOverlay(); renderPanel();
    return;
  }
  if (role === 'linelabel') { // a QR / SVD label: dragged along and off its cut, like a leg label
    if (!add) sel.clear();
    sel.add(id);
    const lp = lineLabelPos(lineById(id));
    drag = { mode: 'wlabel', id, start: m, screen, grab: [lp[0] - m[0], lp[1] - m[1]], moved: false };
    svgEl.classList.add('grabbing');
    renderOverlay(); renderPanel();
    return;
  }
  if (role === 'llabel') {
    if (!add) sel.clear();
    sel.add(id);
    const lp = legLabelPos(legById(id)); // keep the label where it was grabbed, relative to the pointer
    drag = { mode: 'label', id, start: m, screen, grab: [lp[0] - m[0], lp[1] - m[1]], moved: false };
    svgEl.classList.add('grabbing');
    renderOverlay(); renderPanel();
    return;
  }

  // tensors (incl. their labels), free texts, legs
  const objId = id;
  let collapseOnUp = false;
  if (add) {
    if (sel.has(objId)) sel.delete(objId); else sel.add(objId);
  } else if (!sel.has(objId)) {
    sel.clear(); sel.add(objId);
  } else {
    collapseOnUp = true;
  }
  if (role === 'leg') {
    // dragging a leg slides it sideways and keeps its shape; bending is done with its middle handle
    drag = Object.assign(startSlide(legById(objId)), { id: objId, start: m, screen, collapseOnUp, moved: false });
  } else if (sel.has(objId)) {
    const orig = new Map();
    for (const t of selTensors()) orig.set(t.id, [t.x, t.y]);
    for (const x of selTexts()) orig.set(x.id, [x.x, x.y]);
    for (const b of selBoxes()) orig.set(b.id, b.pts.map(p => p.slice()));
    for (const w of selLines()) orig.set(w.id, [w.p0.slice(), w.p1.slice()]);
    drag = { mode: 'move', id: objId, start: m, screen, orig, collapseOnUp, moved: false };
  } else {
    drag = null;
  }
  if (drag) svgEl.classList.add('grabbing');
  renderOverlay(); renderPanel();
}

function onMove(e) {
  if (!drag) {
    return;
  }
  const m = toWorld(e);
  const dist = Math.hypot(e.clientX - drag.screen[0], e.clientY - drag.screen[1]);
  if (!drag.moved && dist < 3) return;
  drag.moved = true;
  drag.guides = null;
  // what snapping is on (⌘ held lets go of both): to the grid, to other objects
  const held = e.metaKey || e.ctrlKey, snap = settings.snap && !held, near = settings.snapObjects && !held;

  switch (drag.mode) {
    case 'pan':
      view.x = drag.vx + e.clientX - drag.screen[0];
      view.y = drag.vy + e.clientY - drag.screen[1];
      applyView();
      return;
    case 'marquee': {
      const a = drag.start;
      const x0 = Math.min(a[0], m[0]), y0 = Math.min(a[1], m[1]), x1 = Math.max(a[0], m[0]), y1 = Math.max(a[1], m[1]);
      const sa = [a[0] * view.k + view.x, a[1] * view.k + view.y], sb = [m[0] * view.k + view.x, m[1] * view.k + view.y];
      marqueeEl.setAttribute('x', Math.min(sa[0], sb[0])); marqueeEl.setAttribute('y', Math.min(sa[1], sb[1]));
      marqueeEl.setAttribute('width', Math.abs(sa[0] - sb[0])); marqueeEl.setAttribute('height', Math.abs(sa[1] - sb[1]));
      marqueeEl.style.display = '';
      const inside = p => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1, R = { x0, y0, x1, y1 };
      sel.clear(); drag.base.forEach(id => sel.add(id));
      // tensors as soon as the area touches them; contract boxes as soon as it touches their edge (not just their
      // inside, so an area drawn inside a box picks tensors without the box); legs as soon as one of their three
      // handles (either end or the middle) is inside
      for (const t of state.tensors) {
        if (isAnchor(t) ? inside([t.x, t.y]) : flattenCmds(tensorCmds(t)).some(p => polyTouchesRect(p, R, true))) sel.add(t.id);
      }
      for (const x of state.texts) if (inside([x.x, x.y])) sel.add(x.id);
      for (const b of state.boxes) if (b.pts.length && flattenCmds(boxCmds(b)).some(p => polyTouchesRect(p, R, false))) sel.add(b.id);
      for (const l of state.legs) { const g = legGeom(l); if (g && (inside(g.p0) || inside(g.p1) || inside(geomAt(g, 0.5).p))) sel.add(l.id); }
      for (const w of state.lines) { const g = lineGeom(w); if (inside(g.p0) || inside(g.p1) || inside(geomAt(g, 0.5).p)) sel.add(w.id); }
      renderOverlay();
      return;
    }
    case 'move': {
      let dx = m[0] - drag.start[0], dy = m[1] - drag.start[1];
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      // lined up with other objects, or else moved by whole snap steps of the grid: an object on a snap point lands on
      // one, and one off them (e.g. a resized rectangle, whose centre is off) slides exactly sideways or up and down,
      // keeping its place on the other axis
      const L = near ? dragLines(new Set(drag.orig.keys())) : null;
      [dx, dy] = [dx, dy].map((d, i) => (L && d ? snapShift(L.mine[i], L.theirs[i], d, SNAP_PX / view.k) : null) ?? (snap ? snapV(d) : d));
      for (const [id, p] of drag.orig) {
        if (kindOf(id) === 'box') { const b = boxById(id); if (b) b.pts = p.map(q => [q[0] + dx, q[1] + dy]); continue; }
        if (kindOf(id) === 'line') { const w = lineById(id); if (w) [w.p0, w.p1] = p.map(q => [q[0] + dx, q[1] + dy]); continue; }
        const obj = kindOf(id) === 'tensor' ? tensorById(id) : textById(id);
        if (obj) { obj.x = p[0] + dx; obj.y = p[1] + dy; }
      }
      if (L) drag.guides = { lines: snapGuides(snapLines(L.moving, true), L.theirs), steps: [[], []] };
      renderCanvas();
      return;
    }
    case 'wend': { // an end of a free line follows the pointer (snapped)
      const w = lineById(drag.id);
      let p = [drag.orig[0] + m[0] - drag.start[0], drag.orig[1] + m[1] - drag.start[1]];
      const other = w[drag.which === 'p0' ? 'p1' : 'p0'];
      const gridP = snap ? p.map(snapV) : p;
      p = near ? snapPoint(p, w.id, ['mid', 'edge'], gridP, pointLines(other, ['mid', 'mid'])) : gridP;
      if (Math.hypot(p[0] - other[0], p[1] - other[1]) >= 4) w[drag.which] = p;
      renderCanvas();
      return;
    }
    case 'wbend':
      lineById(drag.id).bend = lineBendTo(lineById(drag.id), m);
      renderCanvas();
      return;
    case 'attach':
      dragAttach(drag, m, snap);
      renderCanvas();
      return;
    case 'legk': { // a curve handle (Handles mode) goes where the pointer is (snapped); the leg's middle stays
      const l = legById(drag.id), p = snap ? [snapV(m[0]), snapV(m[1])] : m;
      if (drag.middle) setMiddleHandle(l, drag.side, p); else setLegHandle(l, drag.side, p, 2);
      renderCanvas();
      return;
    }
    case 'draw': drawTo(m, true); return;
    case 'slide':
      dragSlide(drag, m, snap);
      renderCanvas();
      return;
    case 'bend': {
      // the middle goes anywhere (snapped), the leg's shape as it was when the drag began reshaped from there
      const l = legById(drag.id);
      if (!drag.pinned) pinLegEnds(l); // the ends stay where they are on their tensors' edges
      drag.pinned = true;
      let want = [drag.mid0[0] + m[0] - drag.start[0], drag.mid0[1] + m[1] - drag.start[1]];
      if (snap) want = [snapV(want[0]), snapV(want[1])];
      legMiddleTo(l, want, drag.k, drag.mid0);
      renderCanvas();
      return;
    }
    case 'end': {
      const l = legById(drag.id);
      let end = [drag.orig[0] + m[0] - drag.start[0], drag.orig[1] + m[1] - drag.start[1]];
      if (snap || near) {
        const A = tensorById(l.a), base = [A.x + l.aoA[0], A.y + l.aoA[1]];
        const p = snapLegEnd([base[0] + end[0], base[1] + end[1]], l.id, snap, near);
        end = [p[0] - base[0], p[1] - base[1]];
      }
      if (Math.hypot(end[0], end[1]) < 4) return;
      l.end = end;
      const over = tensorAt(m, l.a);
      svgEl.classList.toggle('dropok', !!over);
      renderCanvas();
      return;
    }
    case 'label': {
      dragLabel(drag, m);
      renderCanvas();
      return;
    }
    case 'wlabel': {
      dragLineLabel(drag, m);
      renderCanvas();
      return;
    }
    case 'placeleg': { // after a right-click: the new leg's free end follows the pointer, no button held
      const t = tensorById(drag.tid), l = legById(drag.legId);
      if (!t || !l) { drag = null; svgEl.classList.remove('grabbing', 'dropok'); return; }
      const p = snapLegEnd(m, l.id, snap, near), v = [p[0] - t.x - l.aoA[0], p[1] - t.y - l.aoA[1]];
      if (outlineDepth(t, m) < -4) l.end = v; // not back into its tensor
      else drag.guides = null;
      svgEl.classList.toggle('dropok', !!tensorAt(m, t.id));
      renderCanvas();
      return;
    }
    case 'newleg': {
      // the leg appears once the pointer leaves its tensor; its free end then follows the pointer (snapped)
      const t = tensorById(drag.tid);
      if (!t) return;
      // it runs from where the tensor was pressed (a straight-sided one; a round one from its centre) to the pointer
      if (!drag.ao) {
        const s = snap ? [snapV(drag.start[0]), snapV(drag.start[1])] : drag.start;
        const at = !tensorSides(t).length ? null : [s, drag.start].find(q => outlineDepth(t, q) >= 1);
        drag.ao = at ? [at[0] - t.x, at[1] - t.y] : [0, 0];
      }
      const p = snapLegEnd(m, drag.legId, snap, near), v = [p[0] - t.x - drag.ao[0], p[1] - t.y - drag.ao[1]];
      if (!drag.legId) {
        if (outlineDepth(t, m) > -4) return; // still on (or just outside) its tensor
        const l = addOpenLeg(t.id, norm(v), { len: Math.max(4, Math.hypot(v[0], v[1])), aoA: drag.ao.slice() });
        drag.legId = l.id;
        sel.clear(); sel.add(l.id);
        svgEl.classList.add('grabbing');
      } else if (Math.hypot(v[0], v[1]) >= 4) legById(drag.legId).end = v;
      svgEl.classList.toggle('dropok', !!tensorAt(m, t.id));
      renderCanvas(); renderPanel();
      return;
    }
    case 'scale': {
      // where the grabbed handle goes (keeps the offset between pointer and handle)
      const F = drag.frame, [hx, hy] = HANDLES[drag.handle];
      const h0 = frameWorld(F, hx * F.w / 2, hy * F.h / 2);
      let p = [h0[0] + m[0] - drag.start[0], h0[1] + m[1] - drag.start[1]];
      const factors = q => scaleFactors(F, drag.handle, q, e.shiftKey);
      const square = Math.abs(Math.round(F.ang / 90) * 90 - F.ang) < 1e-6, gridP = snap && square && !e.shiftKey ? p.map(snapV) : p;
      const L = near && square ? dragLines(new Set([...drag.tset, ...drag.free.keys(), ...drag.orig.texts.map(x => x.id), ...drag.orig.lines.map(w => w.id)])) : null;
      p = L ? snapHandle(L, h0, p, factors(p), F, e.shiftKey, gridP) : gridP;
      applyScale(drag, factors(p));
      if (L) drag.guides = stretchGuides(L, h0, F, factors(p));
      renderCanvas();
      return;
    }
    case 'rotate': {
      const c = drag.frame.c, ang = p => Math.atan2(p[1] - c[1], p[0] - c[0]) * 180 / Math.PI;
      let deg = ang(m) - ang(drag.start);
      deg = ((deg + 540) % 360) - 180;
      // whole 15° steps: with ⇧, or for brackets alone while snapping to the grid
      const brackets = drag.frame.turnOnly && drag.orig.lines.every(isBracket) && !drag.free.size;
      if (e.shiftKey || (snap && brackets)) deg = Math.round((drag.frame.ang + deg) / 15) * 15 - drag.frame.ang;
      deg = Math.round(deg * 100) / 100;
      drag.delta = deg;
      applyRotate(drag, deg);
      renderCanvas();
      return;
    }
  }
}

function onUp(e) {
  if (!drag) return;
  const d = drag;
  lastPress = !d.moved && e.button === 0 && d.mode !== 'pan' ? { t: e.timeStamp, x: e.clientX, y: e.clientY } : null;
  drag = null;
  svgEl.classList.remove('panning', 'dropok', 'grabbing', 'xform');
  marqueeEl.style.display = 'none';
  try { svgEl.releasePointerCapture(e.pointerId); } catch (_) { /* ignore */ }
  if (d.mode === 'end' && d.moved) {
    const m = toWorld(e);
    const l = legById(d.id);
    const over = l && tensorAt(m, l.a);
    if (over) {
      const n = contractViaLeg(l.id, over.id);
      sel.clear(); if (n) sel.add(n.id);
      toast('Leg contracted');
    }
  }
  if (d.mode === 'newleg') {
    const l = d.legId && legById(d.legId), t = tensorById(d.tid), m = toWorld(e);
    if (l) {
      // dropped on another tensor: a link to it; anywhere else: an open leg ending there
      const over = tensorAt(m, d.tid);
      const n = over ? contractViaLeg(l.id, over.id) : null;
      sel.clear(); sel.add(n ? n.id : l.id);
      if (n) toast('Leg contracted');
    } else if (t && !isAnchor(t)) {
      // a plain right-click: a leg of the usual length, pointing to where the tensor was clicked, that then
      // hangs on the pointer (no button held) until the next click drops it (finishPlaceLeg); Escape takes it back
      const v = [m[0] - t.x, m[1] - t.y], o = addOpenLeg(t.id, Math.hypot(v[0], v[1]) < 2 ? 'n' : norm(v));
      sel.clear(); sel.add(o.id);
      drag = { mode: 'placeleg', tid: t.id, legId: o.id, screen: [e.clientX, e.clientY], moved: true };
      svgEl.classList.add('grabbing');
    }
  }
  if (d.mode === 'pan' && !d.moved && d.legRight) { rightClickLeg(d.legRight.id, d.legRight.m, e); return; }
  if (d.mode === 'draw') { renderOverlay(); return; } // the pen is up: the next stroke goes on from here
  if (!d.moved && d.collapseOnUp && d.id) { sel.clear(); sel.add(d.id); }
  if (d.moved && d.mode !== 'pan') commit();
  renderCanvas(); renderPanel();
}

/* a right-click on a leg: near an end, that end hangs on the pointer until the next click (taken off its tensor if it
   was on one; an open leg's free end, wherever it was clicked); in the middle of a link, the link is cut in two */
function rightClickLeg(id, m, e) {
  const l = legById(id);
  if (!l) return;
  const zone = legZone(l, m);
  if (l.b && zone === 'mid') {
    const made = cutLinks([id]);
    sel.clear(); made.forEach(o => sel.add(o.id));
    commit(); refreshAll();
    toast('Link cut');
    return;
  }
  const orig = deepClone(l);
  if (l.b) detachLegEnd(id, zone);
  sel.clear(); sel.add(id);
  drag = { mode: 'placeleg', tid: l.a, legId: id, screen: [e.clientX, e.clientY], moved: true, orig };
  svgEl.classList.add('grabbing');
  refreshAll();
}

/* the click after a right-click: the leg stays where it is, open, or becomes a link to the tensor under the pointer */
function finishPlaceLeg(m) {
  const d = drag;
  drag = null;
  svgEl.classList.remove('grabbing', 'dropok');
  const l = legById(d.legId);
  if (l) {
    const over = m && tensorAt(m, d.tid), n = over ? contractViaLeg(l.id, over.id) : null;
    sel.clear(); sel.add(n ? n.id : l.id);
    if (n) toast('Leg contracted');
    commit();
  }
  renderCanvas(); renderPanel();
}
function cancelPlaceLeg() {
  const d = drag;
  drag = null;
  svgEl.classList.remove('grabbing', 'dropok');
  if (d.orig) { // an existing leg: back as it was
    const i = state.legs.findIndex(l => l.id === d.legId);
    if (i >= 0) state.legs[i] = d.orig;
  } else {
    state.legs = state.legs.filter(l => l.id !== d.legId);
    sel.delete(d.legId);
  }
  refreshAll();
}

/* double-clicks are told by hand: the browser's dblclick does not come when the first click redrew what is under
   the pointer (selecting a tensor rebuilds the scene), so a left press soon after a plain left click (no drag, see
   onUp), in the same place, counts as one */
const DBL_MS = 400, DBL_PX = 5;
let lastPress = null; // the last plain left click: {t, x, y}
function isDoublePress(e) {
  const p = lastPress;
  lastPress = null;
  if (!p || e.button !== 0 || spaceDown || drawMode || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return false;
  return e.timeStamp - p.t <= DBL_MS && Math.hypot(e.clientX - p.x, e.clientY - p.y) <= DBL_PX;
}
/* what is under the pointer: the event's own target, or below handles of the overlay */
function hitAt(e) {
  const direct = targetOf(e);
  if (direct) return direct;
  for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
    if (!sceneEl.contains(el) && !boxesEl.contains(el)) continue;
    const h = targetOf({ target: el });
    if (h) return h;
  }
  return null;
}
function onDbl(e) {
  const hit = hitAt(e);
  if (!hit) { addShapeAt('circle', ...toWorld(e)); return; } // empty canvas: a new circle tensor there
  // a free text, a leg label or a tensor label: typed right there
  if (hit.role === 'text' || hit.role === 'llabel' || hit.role === 'tlabel') { startInplace(hit.id, hit.role, toWorld(e)); return; }
  // a tensor: its whole network (with its legs and contract boxes)
  if (hit.role === 'tensor') { selectNetwork([hit.id]); refreshAll(); return; }
  // a leg: a new circle tensor where it was double-clicked (a loop is just selected)
  if (hit.role === 'leg') {
    const l = legById(hit.id), m = toWorld(e);
    const t = l && !isLoop(l) ? (l.b ? splitLink(l.id, 'circle', m) : splitOpenLeg(l.id, 'circle', m)) : null;
    sel.clear(); sel.add(t ? t.id : hit.id);
    if (t) commit();
    refreshAll();
    return;
  }
}

/* ---------- typing a text, leg label or tensor label in place (double-click it) ----------
   A text box over the canvas, in the text's own font, size, colour, alignment and turn, its lines where the drawn
   lines are; it shows what is typed (LaTeX as written), the drawn text hidden meanwhile. Every key changes the text
   (the sidebar's box too); Enter or a click elsewhere keeps it as one undo step, Esc puts the text back. Free texts
   take ⇧Enter for a new line, labels stay one line */
let inplace = null; // {id, role, el, before}
const measureCtx = document.createElement('canvas').getContext('2d');
// Computer Modern for the page (DejaVu Sans: style.css)
_fontBytes.forEach((b, f) => { if (f > 1) document.fonts.add(new FontFace(CM_FAMILY, b, { style: f % 2 ? 'italic' : 'normal' })); });
// text widths for the layout (textWidth) as the page sets DejaVu Sans, while its file is not loaded here
measureTextHook = (text, size, face = 0) => {
  measureCtx.font = `${face % 2 ? 'italic ' : ''}${size}px ${fontStack(face)}`;
  return measureCtx.measureText(text).width;
};
// the box of a text's outlines (inkBox), measured likewise
measureInkHook = (text, face) => {
  measureCtx.font = `${face % 2 ? 'italic ' : ''}100px ${fontStack(face)}`;
  const m = measureCtx.measureText(text), b = { x0: -m.actualBoundingBoxLeft / 100, y0: -m.actualBoundingBoxDescent / 100, x1: m.actualBoundingBoxRight / 100, y1: m.actualBoundingBoxAscent / 100 };
  return b.x1 > b.x0 ? b : null;
};
// text boxes (legLabelBox, textBox) as drawn on the canvas, where the text is drawn
drawnBoxHook = (role, id) => {
  const el = sceneEl && sceneEl.querySelector(`text[data-role="${role}"][data-id="${id}"]`);
  try {
    const b = el && el.getBBox(); // in the text's own frame (its rotation is not applied)
    if (b && b.width > 0) return { x0: b.x, y0: b.y, x1: b.x + b.width, y1: b.y + b.height };
  } catch (_) { /* not laid out */ }
  return null;
};
function inplaceObj(d) {
  if (d.role === 'text') return textById(d.id);
  const o = d.role === 'llabel' ? legById(d.id) : tensorById(d.id);
  return o ? o.label : null;
}
/* where the text sits and how it is set (as the scene draws it; also while it is empty) */
function inplaceItem(d) {
  if (d.role === 'text') return textItem(textById(d.id));
  const o = inplaceObj(d), p = d.role === 'llabel' ? legLabelPos(legById(d.id)) : [tensorById(d.id).x, tensorById(d.id).y];
  return { role: d.role, x: p[0], y: p[1], size: o.size, color: o.color, italic: o.italic, font: o.font, rot: 0 };
}
function startInplace(id, role, m) {
  finishInplace(true);
  const d = { id, role }, o = inplaceObj(d);
  if (!o) return;
  sel.clear(); sel.add(id); refreshAll();
  const el = document.createElement('textarea');
  el.className = 'inplace'; el.spellcheck = false; el.wrap = 'off'; el.value = o.text;
  document.getElementById('stage').appendChild(el);
  inplace = Object.assign(d, { el, before: o.text });
  renderCanvas(); // hides the drawn text, places the box
  el.focus();
  const i = inplaceCaret(m);
  el.setSelectionRange(i, i);
  el.addEventListener('input', () => {
    if (role !== 'text' && el.value.includes('\n')) el.value = el.value.replace(/\n/g, ''); // a label is one line
    o.text = el.value;
    refreshAll();
  });
  el.addEventListener('keydown', e => {
    e.stopPropagation(); // no shortcuts while typing here
    if (e.key === 'Escape') { e.preventDefault(); finishInplace(false); }
    else if (e.key === 'Enter' && (!e.shiftKey || role !== 'text')) { e.preventDefault(); finishInplace(true); }
  });
  el.addEventListener('blur', () => finishInplace(true));
}
/* done typing in place: keep what was typed (one undo step) or put the text back */
function finishInplace(keep) {
  const d = inplace;
  if (!d) return;
  inplace = null;
  const o = inplaceObj(d);
  if (o && !keep) o.text = d.before;
  d.el.remove();
  commit(); refreshAll();
}
/* the box over the text: its lines' baselines on the drawn ones (DejaVu Sans line boxes: half the leading, then the
   ascent), lined up on the text's point as it is, turned about it */
function placeInplace() {
  const d = inplace, it = inplaceItem(d), k = view.k, S = it.size * k, lh = TEXT_LINE * S, lines = d.el.value.split('\n'), n = lines.length;
  const face = faceOf(it), f = loadedFont(face), asc = f ? f.ascent / f.upem : 0.928, desc = f ? -f.descent / f.upem : 0.236;
  const W = Math.max(1, ...lines.map(s => textWidth(s, S, face))) + 2; // room for the caret
  const ax = view.x + it.x * k, ay = view.y + it.y * k;
  const top = view.y + lineBase({ ...it, lines }, 0) * k - ((TEXT_LINE - asc - desc) / 2 + asc) * S;
  const [r] = textRuns({ ...it, lines: [[{ text: lines[0], scale: 1, shift: 0 }]] }); // a label: its middle as drawn
  const left = it.align === 'left' ? ax : it.align === 'right' ? ax - W : (it.align ? ax : view.x + (r.x + r.width / 2) * k) - W / 2;
  Object.assign(d.el.style, {
    left: left + 'px', top: top + 'px', width: W + 'px', height: n * lh + 'px', fontFamily: fontStack(face), fontSize: S + 'px',
    fontStyle: it.italic ? 'italic' : 'normal', lineHeight: lh + 'px', color: it.color, textAlign: it.align || 'center',
    transformOrigin: `${ax - left}px ${ay - top}px`, transform: it.rot ? `rotate(${it.rot}deg)` : ''
  });
}
/* the place in the text nearest world point m (where it was double-clicked): its line, then the letter gap */
function inplaceCaret(m) {
  const d = inplace, it = inplaceItem(d), lines = d.el.value.split('\n'), n = lines.length;
  const v = rotVec([m[0] - it.x, m[1] - it.y], -(it.rot || 0));
  const i = clamp(Math.round(v[1] / (TEXT_LINE * it.size) + (n - 1) / 2), 0, n - 1), s = lines[i];
  const face = faceOf(it), W = textWidth(s, it.size, face), x0 = it.align === 'left' ? 0 : it.align === 'right' ? -W : -W / 2;
  let best = 0, bd = Infinity;
  for (let j = 0; j <= s.length; j++) {
    const dx = Math.abs(x0 + textWidth(s.slice(0, j), it.size, face) - v[0]);
    if (dx < bd) { bd = dx; best = j; }
  }
  return lines.slice(0, i).reduce((a, q) => a + q.length + 1, 0) + best;
}

function onWheel(e) {
  e.preventDefault();
  const r = svgEl.getBoundingClientRect();
  if (e.ctrlKey || e.metaKey) {
    zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top);
  } else {
    view.x -= e.deltaX; view.y -= e.deltaY;
    applyView();
  }
}
