'use strict';
/* ---------- Banner, keyboard, clipboard and settings ---------- */

/* ---------- project name and settings ---------- */
test('project name: ".json" is not doubled, bad characters replaced, empty → tensorosaurus', () => {
  $('#projName').value = 'net.json'; $('#btnSave').click();
  eq(downloads.pop().name, 'net.json');
  $('#projName').value = 'a/b:c'; $('#btnSave').click();
  eq(downloads.pop().name, 'a-b-c.json');
  $('#projName').value = '   '; $('#btnSave').click();
  eq(downloads.pop().name, 'tensorosaurus.json');
});

test('⌘S saves', () => {
  cmdKey('s');
  eq(downloads.length, 1);
  ok(downloads[0].name.endsWith('.json'));
});

/* the app started with these settings stored */
const remembered = stored => {
  Object.assign(settings, defaultSettings());
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(stored));
  loadSettings();
};
test('settings: only snap, background, selection, Customize defaults, colour and name are remembered', () => {
  settings.projName = 'kept';
  realSaveSettings();
  eq(Object.keys(JSON.parse(localStorage.getItem(SETTINGS_KEY))).sort(), [...SAVED_SETTINGS, 'sv'].sort());
  remembered({ edge: 'red', snap: true, projName: 'x', sv: SETTINGS_VERSION });
  eq([settings.edge, settings.snap, settings.projName], [BLACK, true, 'x']);
  remembered({ edgeW: 1.6 });
  eq(settings.edgeW, DEFAULTS.edgeW, 'a line width from before Customize defaults: forgotten');
});

test('settings: snap is on by default; off is remembered, unless stored when off was the default', () => {
  eq([defaultSettings().snap, defaultSettings().snapObjects], [true, true]);
  remembered({ snap: false });
  eq(settings.snap, true, 'from back then: forgotten');
  remembered({ snap: false, sv: SETTINGS_VERSION });
  eq(settings.snap, false, 'turned off yourself');
});

test('settings: no project name by default, also for the old default name', () => {
  eq($('#projName').getAttribute('value'), '', 'page default');
  remembered({ projName: 'tensorosaurus' });
  eq(settings.projName, '', 'the old default name is dropped');
  remembered({ projName: 'my figure' });
  eq(settings.projName, 'my figure', 'a real name is kept');
});

test('settings: Customize defaults is remembered; what is no use in it becomes the app’s own', () => {
  const mine = ['#112233', ...PALETTE.slice(1)], more = { edgeW: 2.5, textSize: 20, labelFont: 'sans', textFont: 'cm' };
  setDefaults({ palette: mine, ...more }); realSaveSettings();
  remembered(JSON.parse(localStorage.getItem(SETTINGS_KEY)));
  eq([settings.palette, settings.newFill], [mine, '#112233'], 'back after a reload, with the colour for new tensors');
  eq(defaultsNow(), { palette: mine, ...more }, 'and the others');
  remembered({ sv: SETTINGS_VERSION, edgeW: 'wide', textSize: null, labelFont: 'Arial', textFont: 3 });
  eq(defaultsNow(), DEFAULTS, 'nothing usable');
  remembered({ sv: SETTINGS_VERSION, edgeW: -5, textSize: 1e9 });
  eq([settings.edgeW, settings.textSize], [0.5, 400], 'kept in range');
  remembered({ sv: SETTINGS_VERSION, savedPalettes: [PALETTE, mine, ['teal'], 'teal', null] });
  eq(settings.savedPalettes, [mine, ['#008080', ...PALETTE.slice(1)]], 'saved palettes: checked the same way, the app’s own not kept twice');
  for (const savedPalettes of [undefined, null, 'teal', {}]) { remembered({ sv: SETTINGS_VERSION, savedPalettes }); eq(settings.savedPalettes, [], 'none'); }
  remembered({ sv: SETTINGS_VERSION, palette: ['teal', 'no colour', null] });
  eq(settings.palette, ['#008080', ...PALETTE.slice(1)], 'names become hex, anything else the default');
  for (const palette of [null, 'teal', 7]) {
    remembered({ sv: SETTINGS_VERSION, palette, newFill: TOMATO });
    eq([settings.palette, settings.newFill], [PALETTE, TOMATO], 'not a list: the default palette');
  }
});

test('settings: remembered colour names become #rrggbb, gold our yellow', () => {
  remembered({ sv: SETTINGS_VERSION, newFill: 'gold' });
  eq(settings.newFill, GOLD);
  remembered({ sv: SETTINGS_VERSION, newFill: 'tomato' });
  eq(settings.newFill, TOMATO);
});

/* ---------- copy and paste ---------- */
test('copy shows no message; paste goes where the pointer is', () => {
  const t = addTensor({ x: 0, y: 0 }); addOpenLeg(t.id, 'n'); select(t.id);
  cmdKey('c');
  eq(toasts.length, 0, 'no message');
  const at = canvasPoint(0.7, 0.3);
  pointer('pointermove', svgEl, at);
  cmdKey('v');
  const w = toWorld({ clientX: at[0], clientY: at[1] });
  const p = state.tensors[1];
  near(p.x, w[0], 0.01); near(p.y, w[1], 0.01);
  eq(state.legs.length, 2, 'legs come along');
  ok(sel.has(p.id) && !sel.has(t.id), 'pasted copy selected');
});

test('paste keeps the layout of several objects, centred on the pointer (ctrl too)', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 48 });
  select(a.id, b.id);
  key('c', { ctrlKey: true });
  const at = canvasPoint(0.4, 0.6);
  pointer('pointermove', svgEl, at);
  key('v', { ctrlKey: true });
  const [p, q] = state.tensors.slice(2);
  eq([q.x - p.x, q.y - p.y], [96, 48], 'same layout');
  const w = toWorld({ clientX: at[0], clientY: at[1] });
  near((p.x + q.x) / 2, w[0], 0.01); near((p.y + q.y) / 2, w[1], 0.01);
});

test('paste with the pointer off the board goes to the middle of the view', () => {
  const t = addTensor({ x: 500, y: 500 }); select(t.id);
  cmdKey('c');
  pointer('pointermove', document.body, [3, 3]);
  cmdKey('v');
  const c = viewCenterWorld();
  near(state.tensors[1].x, c[0], 0.01); near(state.tensors[1].y, c[1], 0.01);
});

test('⌘C / ⌘X also put a picture of the selection on the system\'s clipboard; ⌘V still pastes the objects', async () => {
  const a = addTensor({ x: 0, y: 0, fill: TOMATO, label: { text: 'A' } }), b = addTensor({ x: 96, y: 0, fill: OLIVE });
  addLink(a.id, b.id); addOpenLeg(a.id, 'n'); commit();
  const svgOf = async item => (await item.getType('image/svg+xml')).text();
  settings.selOnly = false; // for the export buttons: ⌘C copies the selection all the same
  for (const k of ['c', 'x']) {
    copied.length = 0;
    select(a.id); cmdKey(k);
    const item = copied[0], svg = await svgOf(item), png = await createImageBitmap(await item.getType('image/png'));
    eq([copied.length, item.types.includes('image/png')], [1, true], k + ': one picture');
    ok(svg.includes(TOMATO) && !svg.includes(OLIVE), k + ': just the selection, as it was before ⌘X');
    eq((svg.match(/<path/g) || []).length, 4, k + ': tensor, open leg, link and label, not the tensor the link goes to');
    const size = svg.match(/width="(\d+)" height="(\d+)"/).slice(1).map(Number);
    eq([png.width, png.height], size.map(v => 3 * v), k + ': the PNG the same picture, at 3×');
  }
  await new Promise(r => { setTimeout(r, 50); });
  eq([copied.length, toasts.length], [1, 0], 'the keys show no message');
  $('#btnCopy').click(); await new Promise(r => { setTimeout(r, 50); });
  ok(toasts.pop().startsWith('Copied') && copied.length === 2 && copied[1].types.includes('image/png'), 'the Copy button does, and copies the picture');
  eq(state.tensors.map(t => t.id), [b.id], 'cut');
  cmdKey('v'); eq([state.tensors.length, state.tensors[1].fill, openLegs().filter(l => l.a !== b.id).length], [2, TOMATO, 2], 'the objects pasted here, the link as an open leg');
  // nothing selected: what was copied stays; only legs: their style, no picture
  copied.length = 0; sel.clear(); cmdKey('c'); cmdKey('x'); cmdKey('v'); eq([state.tensors.length, copied.length], [3, 0], 'nothing selected');
  select(openLegs()[0].id); cmdKey('c'); ok(legStyleClip && !copied.length, 'a leg\'s style');
  // a font that comes only after the copy: still the drawing as it was
  const x = addText({ x: 0, y: 0, text: 'x' }), had = _fontBytes.slice(), real = getFontBytes;
  settings.selOnly = true; select(x.id);
  _fontBytes[0] = _fontBytes[1] = null;
  window.getFontBytes = async f => (_fontBytes[f] = had[2 + f]); // any font will do
  try {
    const prep = exportPrep();
    deleteIds([x.id]);
    eq([(await prep).items.length, state.texts.length], [1, 0], 'the text in the picture, deleted in the drawing');
  } finally { window.getFontBytes = real; _fontBytes = had; }
});

test('with only legs selected, ⌘C / ⌘V copy and paste their style', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 192, y: 0 }), c = addTensor({ x: 96, y: 192 });
  const s = addLink(a.id, b.id, { color: TOMATO, sw: 6, dash: true, label: { text: 'i' } }), t1 = addLink(b.id, c.id), t2 = addLink(c.id, a.id);
  commit(); refreshAll();
  const btn = act => $(`#right [data-action="${act}"]`);
  select(a.id, s.id); ok(!btn('copyLegStyle'), 'no Copy style with a tensor selected');
  select(s.id); ok(btn('copyLegStyle') && !btn('pasteLegStyle'), 'Copy style, nothing to paste yet');
  eq(btn('copyLegStyle').dataset.key, MOD_KEY + 'C', 'its shortcut shown');
  cmdKey('c');
  ok(legStyleClip && !toasts.length && btn('pasteLegStyle'), '⌘C copies the style, without a message: Paste style shows');
  eq(btn('pasteLegStyle').dataset.key, MOD_KEY + 'V', 'its shortcut shown');
  select(t1.id, t2.id); cmdKey('v');
  eq(toasts.length, 0, 'no message');
  for (const t of [t1, t2]) eq([t.color, t.sw, t.dash, t.label.text], [TOMATO, 6, true, ''], 'the look, not the label text');
  undo(); ok(legById(t1.id).color !== TOMATO && legById(t2.id).color !== TOMATO, 'one undo step');
  // ⌘C with anything else copies objects again, and ⌘V pastes them
  select(a.id); cmdKey('c'); ok(!legStyleClip, 'copying objects: no leg style any more');
  const n = state.tensors.length; cmdKey('v'); eq(state.tensors.length, n + 1, 'objects pasted');
});

/* ---------- keys ---------- */
test('arrow keys move the selection one snap step', () => {
  settings.snap = true;
  const t = addTensor({ x: 12, y: 0 }); select(t.id);
  key('ArrowRight');
  eq(t.x, 24);
});

test('Space connects: two open legs are joined, 2+ tensors chained in picking order; Enter does not', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 144, y: 0 }), c = addTensor({ x: 288, y: 0 });
  const oa = addOpenLeg(a.id, 'e'), ob = addOpenLeg(b.id, 'w');
  select(oa.id, ob.id); key('Enter');
  ok(legById(oa.id) && legById(ob.id), 'Enter does not connect');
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
  const focused = () => document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.prop : null;
  const blur = () => document.activeElement && document.activeElement.blur();
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 96, y: 0 }), l = addOpenLeg(a.id, 'n'), m = addOpenLeg(b.id, 'n'), x = addText({ x: 0, y: 120 });
  refreshAll();
  key('t'); ok(!focused(), 'nothing selected: nothing to edit');
  select(a.id); key('t'); eq(focused(), 'tlabel', 'a tensor');
  ok(document.activeElement.selectionStart === 0 && document.activeElement.selectionEnd === document.activeElement.value.length, 'its text selected, ready to type over');
  blur();
  select(a.id, b.id); key('T'); eq(focused(), 'tlabel', 'a group of tensors (capital T too)'); blur();
  select(l.id); key('t'); eq(focused(), 'llabel', 'a leg'); blur();
  select(l.id, m.id); key('t'); eq(focused(), 'llabel', 'a group of legs'); blur();
  select(x.id); key('t'); eq(focused(), 'text', 'a free text'); blur();
  select(a.id); key('Enter'); ok(!focused(), 'Enter does not'); select(a.id, b.id); key('Enter'); ok(!focused(), 'nor on a group');
  select(x.id); key('Enter'); ok(!focused(), 'nor on a free text');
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

test('Enter levels the selected legs whenever Level is offered (with tensors too); without legs it does nothing', () => {
  const a = addTensor({ x: 0, y: 0 }), b = addTensor({ x: 192, y: 0 }), l = bendLink(addLink(a.id, b.id), 30), m = bendLink(addLink(a.id, b.id), -40);
  commit(); refreshAll();
  select(l.id);
  key('Enter');
  ok(!legById(l.id).tan, 'one leg: levelled');
  ok(!(document.activeElement && document.activeElement.closest && document.activeElement.closest('#right')), 'no text box');
  undo(); ok(legById(l.id).tan, 'one undo step');
  select(l.id, m.id); key('Enter');
  ok(!legById(l.id).tan && !legById(m.id).tan, 'two legs: levelled together');
  eq(state.legs.map(q => q.id).sort(), [l.id, m.id].sort(), 'still both');
  undo(); refreshAll();
  select(a.id, l.id); key('Enter');
  ok($('#right [data-action="level"]'), 'Level is offered for a tensor and a leg');
  ok(!legById(l.id).tan, 'with a tensor: levelled too');
  ok(!(document.activeElement && document.activeElement.closest && document.activeElement.closest('#right')), 'no text box');
  select(a.id); key('Enter');
  ok(!(document.activeElement && document.activeElement.closest && document.activeElement.closest('#right')), 'no legs: nothing, no text box');
});
