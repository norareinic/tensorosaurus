'use strict';
/* ---------- Save, Open and export names: from the buttons to the file and back ---------- */

/* choose a file for Open, and wait until its handler has read and loaded (or refused) it */
const openFile = (text, name) => {
  const dt = new DataTransfer(), input = $('#fileOpen');
  dt.items.add(new File([text], name, { type: 'application/json' }));
  input.files = dt.files;
  return input.onchange({ target: input });
};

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
  const text = await downloads[0].blob.text(), doc = JSON.parse(text);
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

test('Open loads a saved file and takes its name', async () => {
  addNet('peps');
  $('#btnSave').click();
  const text = await downloads[0].blob.text();
  reset();
  await openFile(text, 'grid.json');
  eq(state.tensors.length, 12); eq(state.legs.length, 29);
  eq($('#projName').value, 'grid');
});

test('Open keeps the looks of the file, whatever Customize defaults says; new objects use it', async () => {
  addTensor({ x: 0, y: 0 }); addTensor({ x: 96, y: 0, fill: TOMATO }); addRectBox([0, 0]); addOpenLeg('t1', 'n'); addText({ x: 0, y: 99 });
  const text = saveDoc(), mine = ['#112233', '#445566', ...PALETTE.slice(2)];
  ok(!text.includes(SLATEBLUE), 'mediumslateblue is the format\'s default: not written out');
  setDefaults({ palette: mine, edgeW: 2, textSize: 20, labelFont: 'sans', textFont: 'cm' });
  await openFile(text, 'old.json');
  eq([...state.tensors.map(t => t.fill), state.boxes[0].color], [SLATEBLUE, TOMATO, paleOf(SLATEBLUE)], 'as saved');
  eq(JSON.parse(saveDoc()), JSON.parse(text), 'widths, sizes and fonts too');
  eq(settings.palette, mine, 'the palette stays');
  eq(addTensor({}).fill, '#112233', 'a new tensor');
  const again = saveDoc(); setDefaults(DEFAULTS); loadDoc(again);
  eq(state.tensors.map(t => t.fill), [SLATEBLUE, TOMATO, '#112233'], 'and the other way round');
  const t = state.tensors[2]; eq([t.sw, t.label.size, t.label.font], [2, 20, 'sans'], 'with its width, size and font');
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

test('exports are named after the project', async () => {
  addTensor({ x: 0, y: 0 });
  $('#projName').value = 'figure 1';
  await exportSVG();
  eq(downloads.pop().name, 'figure 1.svg');
});
