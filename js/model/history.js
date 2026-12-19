'use strict';
/* ---------- Undo history: snapshots of the drawing and Customize defaults (as JSON), and the autosave ----------
   Nothing here touches the page: the page sets afterHistory (ui/main.js), called with true after undo / redo (the
   drawing or the defaults changed under the page: redraw everything) and with false after commit (just the undo buttons). */
let afterHistory = () => {};
const undoHistory = { past: [], future: [], current: null };
function snapshot() { return JSON.stringify({ state, defaults: { ...defaultsNow(), savedPalettes: settings.savedPalettes } }); }
function initHistory() { undoHistory.past = []; undoHistory.future = []; undoHistory.current = snapshot(); }
function commit() {
  const s = snapshot();
  if (s === undoHistory.current) return;
  undoHistory.past.push(undoHistory.current);
  if (undoHistory.past.length > 300) undoHistory.past.shift();
  undoHistory.current = s;
  undoHistory.future = [];
  autosave();
  afterHistory(false);
}
/* undo / redo: the last snapshot on `from` becomes the drawing and the defaults, the one shown now goes onto `to` */
function restore(from, to) {
  if (!from.length) return;
  to.push(undoHistory.current);
  undoHistory.current = from.pop();
  const s = JSON.parse(undoHistory.current);
  state = s.state; useDefaults(s.defaults);
  cleanSel(); autosave(); afterHistory(true);
}
function undo() { restore(undoHistory.past, undoHistory.future); }
function redo() { restore(undoHistory.future, undoHistory.past); }
function autosave() {
  try { localStorage.setItem('tensorosaurus.doc', JSON.stringify(state)); } catch (e) { /* ignore */ }
}
