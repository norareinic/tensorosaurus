'use strict';
/* ---------- Undo and redo ---------- */

test('undo and redo', () => {
  const t = addTensor({ x: 0, y: 0 }); commit();
  t.fill = 'gold'; commit();
  undo(); eq(state.tensors[0].fill, SLATEBLUE);
  undo(); eq(state.tensors.length, 0);
  eq($('#btnRedo').disabled, false, 'redo button enabled');
  redo(); redo(); eq(state.tensors[0].fill, 'gold');
  eq($('#btnRedo').disabled, true, 'redo button disabled at the end');
  realAutosave(); eq(JSON.parse(localStorage.getItem('tensorosaurus.doc')), state, 'the autosave is the drawing alone');
});
