'use strict';
/* ---------- Boot, banner and keyboard ---------- */

let clipboardFrag = null;
let legStyleClip = null; // a leg's style (legStyle), copied with only legs selected; ⌘V puts it on selected legs

function refreshAll() {
  cleanSel();
  renderCanvas();
  renderPanel();
  renderLeft();
  renderDefaults();
  updateUndoButtons();
}
function updateUndoButtons() {
  const u = document.getElementById('btnUndo'), r = document.getElementById('btnRedo');
  if (u) u.disabled = !undoHistory.past.length && !drawPts.length;
  if (r) r.disabled = !drawUndone.length && (!!drawPts.length || !undoHistory.future.length);
}
/* the buttons and keys: while a line is being drawn by hand, its strokes; with none left to take back, the drawing's own
   steps (the strokes taken back are then gone, so redo goes back the same way) */
function undoStep() { if (!undoStroke()) { drawUndone = []; undo(); } }
function redoStep() { if (!redoStroke() && !drawPts.length) redo(); }
/* the undo history (history.js) tells the page: after undo / redo redraw everything (and remember the defaults), after a commit
   the buttons */
afterHistory = restored => { if (restored) { saveSettings(); refreshAll(); } else updateUndoButtons(); };

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem('tensorosaurus.settings') || '{}');
    if (!(saved.sv >= 2)) { delete saved.snap; delete saved.edgeW; } // stored before snap was on by default, lines 4 pt
    for (const k of SAVED_SETTINGS) if (k in saved) settings[k] = saved[k];
    if (settings.projName === 'tensorosaurus') settings.projName = ''; // the old default name
    for (const k in DEFAULTS) settings[k] = cleanDefault(k, saved[k]);
    settings.savedPalettes = [].concat(saved.savedPalettes).filter(Array.isArray).map(p => cleanDefault('palette', p))
      .filter(p => p.join() !== PALETTE.join()); // the app's own is always offered
    // our yellow is #ffc400, not CSS gold; colours are kept as '#rrggbb' (older visits saved names)
    settings.newFill = settings.newFill === 'gold' ? GOLD : colorToHex(settings.newFill) || SLATEBLUE;
  } catch (e) { /* ignore */ }
}
function saveSettings() {
  const out = { sv: SETTINGS_VERSION };
  for (const k of SAVED_SETTINGS) out[k] = settings[k];
  try { localStorage.setItem('tensorosaurus.settings', JSON.stringify(out)); } catch (e) { /* ignore */ }
}

/* ---------- project files (.json) ---------- */
function projectName() {
  const n = document.getElementById('projName').value.trim().replace(/\.json$/i, '').replace(/[\\/:*?"<>|]+/g, '-');
  return n || 'tensorosaurus';
}
function saveProject() {
  const name = projectName();
  document.getElementById('projName').value = name;
  settings.projName = name; saveSettings();
  downloadBlob(new Blob([saveDoc()], { type: 'application/json' }), name + '.json');
  toast('Saved ' + name + '.json');
}
function openProject() { document.getElementById('fileOpen').click(); }
function initProjectBar() {
  const name = document.getElementById('projName');
  name.value = settings.projName || '';
  name.addEventListener('change', () => { name.value = projectName(); settings.projName = name.value; saveSettings(); });
  name.addEventListener('keydown', e => { if (e.key === 'Enter') name.blur(); });
  document.getElementById('btnSave').onclick = saveProject;
  document.getElementById('btnOpen').onclick = openProject;
  document.getElementById('fileOpen').onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      loadDoc(await f.text()); commit(); refreshAll(); fitView();
      name.value = f.name.replace(/\.json$/i, ''); settings.projName = name.value; saveSettings();
      toast('Opened ' + f.name);
    } catch (err) { toast('Could not open file: ' + err.message); }
    e.target.value = '';
  };
}

function initBanner() {
  document.getElementById('btnUndo').onclick = undoStep;
  document.getElementById('btnRedo').onclick = redoStep;
  const snap = document.getElementById('chkSnap');
  const snapObjects = document.getElementById('chkSnapObjects');
  const white = document.getElementById('chkWhite');
  const selOnly = document.getElementById('chkSelOnly');
  snap.checked = settings.snap; snapObjects.checked = settings.snapObjects; white.checked = settings.white; selOnly.checked = settings.selOnly;
  snap.onchange = () => { settings.snap = snap.checked; saveSettings(); renderCanvas(); };
  snapObjects.onchange = () => { settings.snapObjects = snapObjects.checked; saveSettings(); };
  white.onchange = () => { settings.white = white.checked; saveSettings(); };
  selOnly.onchange = () => { settings.selOnly = selOnly.checked; saveSettings(); };
  document.getElementById('btnCopy').onclick = () => copyToClipboard();
  document.getElementById('btnSVG').onclick = exportSVG;
  document.getElementById('btnPNG').onclick = exportPNG;
  document.getElementById('btnPDF').onclick = exportPDF;
  document.getElementById('zoomIn').onclick = () => zoomCenter(1.25);
  document.getElementById('zoomOut').onclick = () => zoomCenter(0.8);
  document.getElementById('zoomFit').onclick = fitView;
  document.getElementById('zoomPct').onclick = () => { const r = svgEl.getBoundingClientRect(); zoomAt(DEFAULT_ZOOM / view.k, r.width / 2, r.height / 2); };
}

function typingInField(e) {
  const t = e.target;
  return t && (t.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'range', 'color'].includes(t.type) || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}

/* ⌘C / ⌘X: the selected objects for ⌘V here, and their picture on the system's clipboard for other programs: with tensors,
   of just what ⌘V pastes (their links, without the tensors at the other end) */
function copySelection() {
  clipboardFrag = fragmentOf([...sel]); legStyleClip = null;
  const filter = clipboardFrag.tensors.length ? Object.fromEntries(Object.entries(clipboardFrag).map(([kind, list]) => [kind, new Set(list.map(o => o.id))])) : exportFilter(true);
  if (prepareExport(filter)) copyToClipboard(filter, true); // nothing to see (an empty text): no picture
}
function initKeys() {
  window.addEventListener('keydown', e => {
    const mod = e.metaKey || e.ctrlKey;
    if (e.key === 'Escape') {
      closeColorPop();
      if (drag && drag.mode === 'placeleg') { cancelPlaceLeg(); return; }
      if (picker) { closePicker(); return; }
      if (savedOpen()) { closeSaved(); return; }
      if (defaultsOpen()) { closeDefaults(); return; }
      if (drawMode) { setDrawMode(null); return; }
      if (typingInField(e)) { e.target.blur(); return; }
      sel.clear(); refreshAll(); return;
    }
    if (mod && e.key.toLowerCase() === 'z') {
      if (typingInField(e)) return; // let the field undo its own text
      e.preventDefault(); e.shiftKey ? redoStep() : undoStep(); return;
    }
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveProject(); return; }
    if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); openProject(); return; }
    if (mod && e.key.toLowerCase() === 'y') { if (typingInField(e)) return; e.preventDefault(); redoStep(); return; }
    if (typingInField(e)) return;
    if (e.key === 'Enter' && drawMode) { e.preventDefault(); closeDrawn(); return; }

    if (e.key === ' ') {
      // Space connects (open legs are joined, a loop when on one tensor: legsToConnect; 2+ tensors chained in picking order;
      // a tensor and open legs of others: contract via the legs); with nothing to connect, holding it lets a drag pan
      e.preventDefault();
      const legs = !selTensors().length && legsToConnect().length > 0, via = canContractVia();
      if (legs || via || selTensors().length >= 2) {
        if (!e.repeat) { (legs ? ACTIONS.contractTogether : via ? ACTIONS.contractVia : ACTIONS.connect)(); commit(); refreshAll(); }
        return;
      }
      spaceDown = true; svgEl.classList.add('panready'); return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (!sel.size) return;
      e.preventDefault(); deleteIds([...sel]); sel.clear(); commit(); refreshAll(); return;
    }
    if (mod && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      state.tensors.forEach(t => sel.add(t.id)); state.legs.forEach(l => sel.add(l.id)); state.texts.forEach(x => sel.add(x.id));
      refreshAll(); return;
    }
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateSelection(); commit(); refreshAll(); return; }
    if (mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'c') {
      if (window.getSelection && String(window.getSelection())) return;
      e.preventDefault();
      if (sel.size && selLegs().length === sel.size) { ACTIONS.copyLegStyle(); refreshAll(); return; } // only legs: their style
      if (sel.size) copySelection();
      return;
    }
    if (mod && e.key.toLowerCase() === 'x') {
      e.preventDefault(); if (!sel.size) return;
      copySelection(); deleteIds([...sel]); sel.clear(); commit(); refreshAll(); return;
    }
    if (mod && e.key.toLowerCase() === 'v') {
      if (legStyleClip) { // a leg's style: onto the selected legs
        e.preventDefault();
        if (!selLegs().length) { toast('Select the legs to paste the style onto'); return; }
        ACTIONS.pasteLegStyle(); commit(); refreshAll(); return;
      }
      if (!clipboardFrag) return;
      e.preventDefault();
      // centre the pasted objects on the pointer (or the middle of the view)
      const f = clipboardFrag, pts = f.tensors.map(t => [t.x, t.y]).concat(f.texts.map(x => [x.x, x.y]), (f.boxes || []).flatMap(b => b.pts), (f.lines || []).flatMap(w => [w.p0, w.p1]));
      if (!pts.length) return;
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      const c = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
      const at = pointerWorldOrCenter();
      let dx = at[0] - c[0], dy = at[1] - c[1];
      if (settings.snap) { dx = snapV(dx); dy = snapV(dy); } // keeps snapped objects on snap points
      const ids = pasteFragment(f, dx, dy);
      sel.clear(); ids.forEach(id => sel.add(id)); commit(); refreshAll(); return;
    }
    if (mod) return;
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (arrows[e.key] && sel.size) {
      e.preventDefault();
      const step = e.shiftKey ? 10 : (settings.snap ? SNAP : 1);
      const [dx, dy] = arrows[e.key];
      const links = linksToKeep(sel);
      selTensors().forEach(t => { t.x += dx * step; t.y += dy * step; });
      keepWay(links, [dx * step, dy * step]);
      selTexts().forEach(t => { t.x += dx * step; t.y += dy * step; });
      selLines().forEach(w => { w.p0 = [w.p0[0] + dx * step, w.p0[1] + dy * step]; w.p1 = [w.p1[0] + dx * step, w.p1[1] + dy * step]; });
      commit(); renderCanvas(); return;
    }
    const k = e.key.toLowerCase();
    if (k === 'g') { settings.snap = !settings.snap; document.getElementById('chkSnap').checked = settings.snap; saveSettings(); renderCanvas(); toast('Snap to grid ' + (settings.snap ? 'on' : 'off')); return; }
    if (k === '0' || k === 'f') { fitView(); return; }
    if (k === '=' || k === '+') { zoomCenter(1.25); return; }
    if (k === '-') { zoomCenter(0.8); return; }
    // Enter with legs in the selection (when Level is offered): level them; T types the text (Enter does not)
    if (e.key === 'Enter' && selLegs().length) { e.preventDefault(); ACTIONS.level(); commit(); refreshAll(); return; }
    if (k === 't') { if (sel.size) { e.preventDefault(); focusTextField(); } return; }
    // W A S D: a leg up / left / down / right on each selected tensor
    const wasd = { w: 'n', a: 'w', s: 's', d: 'e' };
    if (wasd[k] && selTensors().length) { e.preventDefault(); ACTIONS.addLeg({ dataset: { dir: wasd[k] } }); commit(); refreshAll(); return; }
    if (k === 'r' && selTensors().length) { (e.shiftKey ? ACTIONS.rotL : ACTIONS.rotR)(); commit(); refreshAll(); return; }
    if (k === 'c' && selTensors().length >= 2) { ACTIONS.connect(); commit(); refreshAll(); return; }
    if (k === 'm' && selTensors().length >= 2) { ACTIONS.merge(); commit(); refreshAll(); return; }
  });
  window.addEventListener('keyup', e => {
    if (e.key === ' ') { spaceDown = false; svgEl.classList.remove('panready'); }
  });
  window.addEventListener('blur', () => { spaceDown = false; svgEl && svgEl.classList.remove('panready'); });
}

window.addEventListener('DOMContentLoaded', () => {
  loadSettings();
  try {
    const saved = localStorage.getItem('tensorosaurus.doc');
    if (saved) loadDoc(saved);
  } catch (e) { state = newState(); }
  initHistory();
  initCanvas();
  initBanner();
  initLeftPanel();
  initRightPanel();
  initColorPop();
  initDefaults();
  initProjectBar();
  initKeys();
  refreshAll();
  // a reload comes back to where the view was; without a saved view, the default zoom on the drawing's middle
  if (!restoreView()) startView();
  window.addEventListener('resize', () => { renderOverlay(); updateScrollbars(); });
  // index.html?test runs the test suite on top of the real page
  if (/[?&]test\b/.test(location.search)) {
    const s = document.createElement('script');
    s.src = 'tests/tests.js';
    document.body.appendChild(s);
  }
});
