'use strict';
/* ---------- Tests: what the test files share ----------
   Registering tests, assertions, the reset before each test, and helpers to find things on the page and to use it with
   the pointer and the keyboard. The test files share this scope and the app's; a helper only one file needs stays there. */

const tests = [];
const test = (name, fn) => tests.push({ file: document.currentScript.getAttribute('src'), name, fn });

/* ---------- assertions ---------- */
const Fail = class extends Error {};
const Skip = class extends Error {};
/* leave the rest of the test out, saying why: it is reported as skipped, not as passed */
const skip = why => { throw new Skip(why); };
const ok = (v, msg) => { if (!v) throw new Fail(msg || 'expected a true value'); };
const eq = (a, b, msg) => {
  const ja = JSON.stringify(a), jb = JSON.stringify(b);
  if (ja !== jb) throw new Fail(`${msg ? msg + ': ' : ''}expected ${jb}, got ${ja}`);
};
const near = (a, b, tol = 0.5, msg) => {
  if (!(Math.abs(a - b) <= tol)) throw new Fail(`${msg ? msg + ': ' : ''}expected ≈${b}, got ${a}`);
};

/* ---------- a fresh start: run before every test, and by tests that need more than one drawing ---------- */
const downloads = [], toasts = [], copied = []; // caught by the runner instead of happening (copied: ClipboardItems and texts)
const SETTINGS_KEY = 'tensorosaurus.settings', STORED = ['tensorosaurus.doc', SETTINGS_KEY, VIEW_KEY];
const realSaveSettings = saveSettings, realAutosave = autosave; // the runner switches saving off
function reset() {
  finishInplace(false); setDrawMode(null); closeColorPop(); closePicker(); closeDefaults();
  if (document.activeElement) document.activeElement.blur();
  state = newState();
  sel.clear(); drag = null; lastPress = null; spaceDown = false; svgEl.classList.remove('panready', 'dropok');
  Object.assign(settings, defaultSettings(), { snap: false, snapObjects: false });
  $('#projName').value = '';
  clipboardFrag = null; legStyleClip = null; lastPointer = null; addDrag.justDropped = false;
  ['netMpsN', 'netMpoN'].forEach(id => ($('#' + id).value = 5));
  $('#netLx').value = 4; $('#netLy').value = 3; $('#netDepth').value = 2;
  downloads.length = 0; toasts.length = 0; copied.length = 0;
  STORED.forEach(k => localStorage.removeItem(k)); // the runner puts them back at the end
  initHistory();
  refreshAll();
  startView(); // pan and zoom
}

/* ---------- the page ---------- */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const css = (el, p) => getComputedStyle(el).getPropertyValue(p);
const cc = document.createElement('canvas').getContext('2d');
const cssHex = c => { cc.fillStyle = '#000000'; cc.fillStyle = c; return cc.fillStyle; }; // any CSS colour → '#rrggbb', as a canvas reads it
const center = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
const rightTitles = () => $$('#right .sec h2').map(h => h.textContent);
/* the sidebar section with this title */
const sectionOf = (title, side = '#right') => $$(side + ' .sec').find(s => s.querySelector('h2').textContent === title);
const clickRight = action => {
  const b = $(`#right [data-action="${action}"]`);
  ok(b, `button "${action}" is shown in the right sidebar`);
  b.click();
};
/* fill in a field: 'change' when done, 'input' while typing */
const setField = (el, v, type = 'change') => { el.value = v; el.dispatchEvent(new Event(type, { bubbles: true })); };
/* a colour from the menu of a colour chip in the right sidebar: opens it; the swatches in it; picks one */
const openChip = field => { closeColorPop(); $(`#right .chip[data-colorpop="${field}"]`).click(); };
const chipColors = field => { openChip(field); return $$('#colorPop .sw[data-color]').map(s => s.dataset.color); };
const pickChip = (field, c) => { openChip(field); $(`#colorPop .sw[data-color="${c}"]`).click(); };
const addNet = type => { $(`.neticon[data-net="${type}"]`).click(); };

/* ---------- the drawing ---------- */
const select = (...ids) => { sel.clear(); ids.forEach(id => sel.add(id)); refreshAll(); };
const openLegs = () => state.legs.filter(l => !l.b);
const links = () => state.legs.filter(l => l.b);
const freeEnd = l => legGeom(l).p1;
const legLen = l => { const g = legGeom(l); return Math.hypot(g.p1[0] - g.p0[0], g.p1[1] - g.p0[1]); };
/* where a leg's end is on its tensor, from the tensor's centre */
const endOff = (l, side = 'a') => { const t = tensorById(l[side]), e = legEnds(l), p = side === 'a' ? e.p0 : e.p1; return [r2(p[0] - t.x), r2(p[1] - t.y)]; };
/* a leg coming from v (from the centre) in its tensor: an open one, its free end going along, or a straight link (w: in its b) */
const legFrom = (l, v, w = v) => {
  const at = (t, o) => [t.x + o[0], t.y + o[1]], A = tensorById(l.a);
  if (l.b) aimLink(l, at(A, v), at(tensorById(l.b), w)); else putEnd(l, 'a', leaveFrom(A, at(A, v), norm(l.end)));
  return l;
};
// a loop leaves from its two ends and stays clear of its tensor in between
const loopClear = (l, msg) => {
  const A = tensorById(l.a), pts = legPoly(l, 64).slice(4, -4);
  ok(pts.every(p => outlineDepth(A, p) < -1), `${msg}: clear of the tensor`);
};
const row3 = () => [-96, 0, 96].map(x => addTensor({ x, y: 0 }));
const boxBBox = b => { const xs = b.pts.map(p => p[0]), ys = b.pts.map(p => p[1]); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; };

/* ---------- the board: client coordinates and what is drawn on it ---------- */
const canvasPoint = (fx = 0.5, fy = 0.5) => { const r = svgEl.getBoundingClientRect(); return [r.left + r.width * fx, r.top + r.height * fy]; };
const toClient = p => { const r = svgEl.getBoundingClientRect(); return [r.left + view.x + p[0] * view.k, r.top + view.y + p[1] * view.k]; };
const toWorldPt = c => toWorld({ clientX: c[0], clientY: c[1] });
const tensorEl = id => $(`#scene [data-id="${id}"][data-role="tensor"]`);
const legEl = id => $(`#scene .hit[data-id="${id}"]`);
const handle = h => $(`#overlay .handle[data-h="${h}"]`);
const rotzone = h => $(`#overlay .rotzone[data-h="${h}"]`);
const legHandle = (l, lh) => $(`#overlay .leghandle[data-lid="${l.id}"][data-lh="${lh}"]`);
const lineHandle = (w, wh) => $(`#overlay .leghandle[data-wid="${w.id}"][data-wh="${wh}"]`);

/* for tests that measure or export DejaVu Sans: skipped when its files, upright and italic, cannot be loaded (without
   fonts/ and offline) */
const needFont = () => Promise.all([0, 1].map(f => getFontBytes(f))).catch(() => skip('the DejaVu Sans files could not be loaded'));

/* ---------- pointer and keyboard ---------- */
const pointer = (type, target, [x, y], mods = {}) => target.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1, bubbles: true, pointerId: 1, isPrimary: true, ...mods }));
/* press on el at from, move over `over` by way of via, let go at to */
const dragOver = (el, over, from, via, to, mods) => {
  pointer('pointerdown', el, from, mods);
  pointer('pointermove', over, via, mods);
  pointer('pointermove', over, to, mods);
  pointer('pointerup', over, to, mods);
};
const dragFromSidebar = (el, to) => { const c = center(el); dragOver(el, document.body, c, [c[0] + 40, c[1]], to); };
const canvasDrag = (el, from, to, mods) => dragOver(el, svgEl, from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], to, mods);
/* a click on empty canvas (or wherever the pointer is let go) at a world point */
const clickAt = p => { pointer('pointerdown', svgEl, toClient(p)); pointer('pointerup', svgEl, toClient(p)); };
/* a double-click as the browser sends it: two presses, the element looked up again for the second (the first
   click redraws the scene) */
const dblAt = (getEl, p) => { for (let i = 0; i < 2; i++) { pointer('pointerdown', getEl(), p); pointer('pointerup', svgEl, p); } };
/* a right-click at a world point */
const rightClick = (el, p) => { pointer('pointerdown', el, toClient(p), { button: 2, buttons: 2 }); pointer('pointerup', svgEl, toClient(p), { button: 2, buttons: 0 }); };
/* the pointer moves with no button held, to a world point */
const hover = p => pointer('pointermove', svgEl, toClient(p), { buttons: 0 });
/* drag a selection handle by an offset in pt */
const dragHandle = (h, d, mods) => { const c = center(handle(h)); canvasDrag(handle(h), c, [c[0] + d[0] * view.k, c[1] + d[1] * view.k], mods); };
/* drag a rotate corner around centre c (pt) by deg */
const dragTurn = (h, c, deg, mods) => {
  const from = center(rotzone(h)), w = toWorldPt(from), v = rotVec([w[0] - c[0], w[1] - c[1]], deg);
  canvasDrag(rotzone(h), from, toClient([c[0] + v[0], c[1] + v[1]]), mods);
};
const dragLegHandle = (l, lh, to) => { const el = legHandle(l, lh); canvasDrag(el, center(el), toClient(to)); };
/* a leg's own hit area; drag the leg by it, from one world point to another */
const legBody = l => $(`#scene path.hit[data-id="${l.id}"]`);
const slideLeg = (l, from, to) => canvasDrag(legBody(l), toClient(from), toClient(to));
/* press on tensor t and move it by d (pt), without letting go */
const holdMove = (t, d, mods) => {
  const c = toClient([t.x, t.y]), to = [c[0] + d[0] * view.k, c[1] + d[1] * view.k];
  pointer('pointerdown', tensorEl(t.id), c); pointer('pointermove', svgEl, to, mods);
  return () => pointer('pointerup', svgEl, to, mods);
};
const guide = () => $('#overlay .guide');
/* a key press; with ⌘ */
const key = (k, mods = {}) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...mods }));
const cmdKey = k => key(k, { metaKey: true });
