'use strict';
/* ---------- Sidebars: left (add stuff) and right (properties of the selection) ---------- */

const ICONS = {
  rotL: '<svg viewBox="0 0 20 20"><path d="M5 8a6 6 0 1 1 1 7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M2.5 4.5 5 8.6l4-1.9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  rotR: '<svg viewBox="0 0 20 20"><path d="M15 8a6 6 0 1 0-1 7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M17.5 4.5 15 8.6l-4-1.9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  flipH: '<svg viewBox="0 0 20 20"><path d="M10 2v16" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2 2"/><path d="M8 5 3 15h5z" fill="currentColor"/><path d="M12 5l5 10h-5z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
  flipV: '<svg viewBox="0 0 20 20"><path d="M2 10h16" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2 2"/><path d="M5 8 15 3v5z" fill="currentColor"/><path d="M5 12l10 5v-5z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
  // lines of a text lined up on the left, centred, on the right
  ...Object.fromEntries(['left', 'center', 'right'].map(how => [`text${how}`, `<svg viewBox="0 0 20 20">${[[4, 14], [8, 9], [12, 14], [16, 7]].map(([y, w]) => {
    const x = how === 'left' ? 3 : how === 'right' ? 17 - w : 10 - w / 2;
    return `<path d="M${x} ${y}h${w}" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>`;
  }).join('')}</svg>`])),
  // italic text: a slanted I with a bar at its top and bottom
  italic: '<svg viewBox="0 0 20 20"><path d="M8 4h7M5 16h7M11.5 4l-3 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'
};
/* align icons: guide line in ink (currentColor), objects in mediumslateblue */
const ALIGN_ICONS = (() => {
  const L = (x1, y1, x2, y2) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>`;
  const R = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.2" fill="mediumslateblue"/>`;
  const svg = s => `<svg viewBox="0 0 20 20">${s}</svg>`;
  return {
    left: svg(L(3, 2, 3, 18) + R(5, 4.5, 12, 4) + R(5, 11.5, 7, 4)),
    hcenter: svg(R(4, 4.5, 12, 4) + R(6.5, 11.5, 7, 4) + L(10, 2, 10, 18)),
    right: svg(L(17, 2, 17, 18) + R(3, 4.5, 12, 4) + R(8, 11.5, 7, 4)),
    top: svg(L(2, 3, 18, 3) + R(4.5, 5, 4, 12) + R(11.5, 5, 4, 7)),
    vcenter: svg(R(4.5, 4, 4, 12) + R(11.5, 6.5, 4, 7) + L(2, 10, 18, 10)),
    bottom: svg(L(2, 17, 18, 17) + R(4.5, 3, 4, 12) + R(11.5, 8, 4, 7)),
    dh: svg(L(2.5, 3, 2.5, 17) + L(17.5, 3, 17.5, 17) + R(8, 5, 4, 10)),
    dv: svg(L(3, 2.5, 17, 2.5) + L(3, 17.5, 17, 17.5) + R(5, 8, 10, 4))
  };
})();
/* placing a leg label: the leg in ink, the label in mediumslateblue */
const PLACE_ICONS = (() => {
  const L = (x1, y1, x2, y2) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`;
  const R = (x, y) => `<rect x="${x}" y="${y}" width="5.5" height="5.5" rx="1.2" fill="mediumslateblue"/>`;
  const svg = s => `<svg viewBox="0 0 20 20">${s}</svg>`;
  return {
    left: svg(L(13, 3, 13, 17) + R(4, 7.25)), right: svg(L(7, 3, 7, 17) + R(10.5, 7.25)),
    top: svg(L(10, 9, 10, 18) + R(7.25, 1.5)), bottom: svg(L(10, 2, 10, 11) + R(7.25, 13))
  };
})();
const PLACE_BUTTONS = [
  ['left', 'Label on the left, beside the leg\'s middle'], ['right', 'Label on the right, beside the leg\'s middle'],
  ['top', 'Label above the leg\'s top end'], ['bottom', 'Label below the leg\'s bottom end']
];
const ALIGN_BUTTONS = [
  ['left', 'Align left edges'], ['hcenter', 'Align centres (vertical line)'], ['right', 'Align right edges'],
  ['top', 'Align top edges'], ['vcenter', 'Align centres (horizontal line)'], ['bottom', 'Align bottom edges'],
  ['dh', 'Distribute horizontally'], ['dv', 'Distribute vertically']
];
const ARROWS = { nw: '↖', n: '↑', ne: '↗', w: '←', e: '→', sw: '↙', s: '↓', se: '↘' };
/* small pictures that lead the Selection groups */
const GROUP_ICONS = {
  selection: '<svg viewBox="0 0 20 20" width="20" height="20"><rect x="4" y="4" width="12" height="12" fill="none" stroke="mediumslateblue" stroke-width="1.3"/>'
    + [[4, 4], [16, 4], [16, 16], [4, 16]].map(([x, y]) => `<rect x="${x - 1.9}" y="${y - 1.9}" width="3.8" height="3.8" fill="#fff" stroke="mediumslateblue" stroke-width="1.1"/>`).join('') + '</svg>',
  tensor: '<svg viewBox="0 0 20 20" width="20" height="20"><circle cx="10" cy="10" r="6.5" fill="mediumslateblue" stroke="#000" stroke-width="2"/></svg>',
  leg: '<svg viewBox="0 0 20 20" width="20" height="20"><path d="M3 16C5 4 15 16 17 4" fill="none" stroke="#000" stroke-width="2.2" stroke-linecap="round"/></svg>',
  box: '<svg viewBox="0 0 20 20" width="20" height="20"><rect x="2" y="4" width="16" height="12" rx="3.5" fill="#efedfd" stroke="#000" stroke-width="1.3" stroke-dasharray="2.6 2"/></svg>',
};
/* Misc pictures of the free lines (also used on the canvas tiles) */
const LINE_ICONS = {
  line: '<svg viewBox="0 0 36 26" width="30" height="22"><path d="M6 20 30 6" stroke="#000" stroke-width="2.6" stroke-linecap="round"/></svg>',
  arrow: '<svg viewBox="0 0 36 26" width="30" height="22"><path d="M6 20 24 9.5" stroke="#000" stroke-width="2.6" stroke-linecap="round"/><path d="M31 5.5 20.2 6.6l5 7.6Z" fill="#000"/></svg>'
};
/* the QR / SVD tile shows a default cut, built off-screen and scaled down whole: at -45°, scissors top left, just long
   enough for four white dashes (dash + gap = 1.7 × the width; the fourth starts at 5.1 widths) */
function cutIconSVG() {
  const q = CUT_SW * 6.2 / 2 / Math.SQRT2;
  return tileIconSVG(() => addLine({ kind: 'cut', p0: [-q, -q], p1: [q, q] }), 32, 1);
}
/* a tile picture: what build adds, built off-screen and scaled down whole to `height`, pad round it (the Bracket
   tile's three thin buttons: a default bracket each) */
function tileIconSVG(build, height, pad) {
  const p = buildPreview(build), box = { x0: p.x0 - pad, y0: p.y0 - pad, w: p.w + 2 * pad, h: p.h + 2 * pad, items: p.items };
  return previewSVG(box, height * box.w / box.h, height);
}
const LINE_NAMES = { line: 'line', arrow: 'arrow', cut: 'QR / SVD cut', round: 'round bracket', square: 'square bracket', curly: 'curly bracket' };
/* Delete: a red cross */
const DELETE_ICON = '<svg viewBox="0 0 16 16" width="14" height="14"><path d="M3 3l10 10M13 3 3 13" stroke="tomato" stroke-width="2.6" stroke-linecap="round"/></svg>';
/* keyboard shortcuts, shown as small key caps on their buttons (data-key) */
const MOD_KEY = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';
const LEG_KEYS = { n: 'W', w: 'A', s: 'S', e: 'D' };

/* ---------- small builders ---------- */
/* the palette without its light colours (beige): for edges, lines and the pale box fills */
const strongColors = () => settings.palette.filter(c => !isLight(c));
/* opts: none adds that choice first; edge uses the edge and line colours (black, white, strong ones) */
function colorRow(field, current, opts = {}) {
  const list = [...new Set(opts.edge ? [BLACK, WHITE, ...strongColors()] : [...settings.palette, BLACK, WHITE])];
  let h = '<div class="swatches">';
  if (opts.none) h += `<button class="sw none${current === 'none' ? ' on' : ''}" data-field="${field}" data-color="none" title="None"></button>`;
  for (const c of list) {
    h += `<button class="sw${isLight(c) ? ' light' : ''}${c === current ? ' on' : ''}" style="background:${c}" data-field="${field}" data-color="${c}" title="${colorName(c)}"></button>`;
  }
  const isCustom = current && current !== 'none' && !list.includes(current);
  h += pickSwatch(field, isCustom ? current : null, current && current !== 'none' ? current : '#888888');
  return h + '</div>';
}
/* the last swatch: any colour, from the picker (#pickPop). `shown` is the colour it shows (null: the rainbow) */
function pickSwatch(field, shown, value) {
  return `<button class="sw custom${shown ? ' on' : ''}" data-pick="${field}" data-value="${value}" title="Pick any colour"${shown ? ` style="background:${shown}"` : ''}></button>`;
}
/* one rounded colour chip; clicking it opens the colour menu (#colorPop) */
function colorChip(field, current) {
  return `<button class="chip${current === 'none' ? ' none' : isLight(current) ? ' light' : ''}" data-colorpop="${field}" data-current="${escXML(current)}" title="${escXML(colorName(current))} — click to change"${current === 'none' ? '' : ` style="background:${current}"`}></button>`;
}
/* the colours of edges and lines, all on a chip: what its menu offers (colorRow's opts) */
const EDGE_FIELDS = { stroke: { none: true, edge: true }, legColor: { edge: true }, boxStroke: { edge: true }, lineColor: { edge: true } };
/* an edge or line in one row: colour chip, width field and, where there is one (dash: its data-prop), the dashed tick */
function edgeRow(name, field, current, width, dash, dashed) {
  const tick = dash ? `<label class="tick small"><input type="checkbox" data-prop="${dash}"${dashed ? ' checked' : ''}> dashed</label>` : '';
  return optionRow(name, colorChip(field, current) + width + tick);
}
/* multi: a box for several lines (free texts: ⇧Enter starts a new line, Enter is done), one row a line */
function textField(prop, value, placeholder, multi = false) {
  const title = `Supports LaTeX: \\alpha, A_i, B^{\\dagger}, \\hat{m}${multi ? '. ⇧Enter: new line' : ''}`;
  const attrs = `data-prop="${prop}" placeholder="${placeholder || ''}" spellcheck="false" class="maintext" title="${title}"`;
  return `<div class="textfield">${multi ? `<textarea ${attrs} rows="${String(value || '').split('\n').length}">${escXML(value || '')}</textarea>` : `<input type="text" ${attrs} value="${escXML(value || '')}">`}</div>`;
}
/* text box on one row ("Text"), its font size, colour, italic and font on the next, lined up under the box; o: the
   first selected text or label (which buttons are on), what: whose (TEXT_STYLE_OF) */
const textRows = (field, chip, size, o, what) => optionRow('Text', field, ' textrow') + optionRow('', `${size}${chip}<div class="iconrow textstyle"><button class="ibtn${o.italic ? ' on' : ''}" data-action="textItalic" data-what="${what}" title="Italic">${ICONS.italic}</button>${TEXT_FONTS.map(([font, name]) => `<button class="ibtn font-${font}${o.font === font ? ' on' : ''}" data-action="textFont" data-font="${font}" data-what="${what}" title="${name}">Aa</button>`).join('')}</div>`, ' textrow fontrow');
const TEXT_FONTS = [['cm', 'Computer Modern'], ['sans', 'DejaVu Sans']];
/* the selected texts or labels a Text section's italic and font buttons change */
const TEXT_STYLE_OF = { tlabel: () => selTensors().map(t => t.label), llabel: () => selLegs().map(l => l.label), text: () => selTexts() };
/* a number field with its up / down arrows, always there (the browser's own only show on hovering) */
const stepper = input => `<span class="stepper">${input}<span class="steps"><button type="button" data-step="1" tabindex="-1" title="More">▲</button><button type="button" data-step="-1" tabindex="-1" title="Less">▼</button></span></span>`;
function stepField(e) {
  const b = e.target.closest('[data-step]');
  if (!b) return;
  const f = b.closest('.stepper').querySelector('input');
  if (+b.dataset.step > 0) f.stepUp(); else f.stepDown();
  f.dispatchEvent(new Event('change', { bubbles: true }));
}
const unitOf = unit => (unit ? `<span class="unit">${unit}</span>` : '');
/* sizes and widths are in pt, as in the exports */
const num = (prop, value, attrs = '', unit = 'pt') => stepper(`<input type="number" data-prop="${prop}" value="${r2(value)}" ${attrs}>`) + unitOf(unit);
/* the align options (6 + 2 in a named row), for `action`; spread: with the two spreads */
const alignGrid = (action, what, spread = true) => `<div class="aligngrid">${ALIGN_BUTTONS.filter(([how]) => spread || !how.startsWith('d')).map(([how, title]) => `<button class="ibtn" data-action="${action}" data-how="${how}" title="${title}${what}">${ALIGN_ICONS[how]}</button>`).join('')}</div>`;
/* every option on the right of its name; the names in one column, so all options start at one left edge */
const optionRow = (label, inner, cls = '') => `<div class="row${cls}"><span class="lbl">${label}</span>${inner}</div>`;
const section = (title, inner, cls = '') => `<div class="sec ${cls}"><h2>${title}</h2>${inner}</div>`;
const actionBtn = (action, label, extra = '') => `<button class="btn" data-action="${action}" ${extra}>${label}</button>`;
const iconBtn = (action, icon, title) => `<button class="ibtn" data-action="${action}" title="${title}">${ICONS[icon]}</button>`;
/* turning free lines about their middles: `kind` 'cut' for QR / SVD cuts, 'bracket', 'line' for lines and arrows */
const turnBtns = kind => iconBtn(kind + 'RotL', 'rotL', 'Rotate left 90°') + iconBtn(kind + 'RotR', 'rotR', 'Rotate right 90°') + iconBtn(kind + 'FlipV', 'flipV', 'Reflect vertically') + iconBtn(kind + 'FlipH', 'flipH', 'Reflect horizontally');
function shapeGrid(current, action) {
  let h = '<div class="shapegrid">';
  for (const k of LIB_SHAPES) h += `<button class="shapebtn${k === current ? ' on' : ''}" data-action="${action}" data-shape="${k}" title="${escXML(getShapeDef(k).name)}">${shapeIconSVG(k, 'mediumslateblue', 28)}</button>`;
  return h + '</div>';
}
function plural(n, w) { return `${n} ${w}${n === 1 ? '' : 's'}`; }

/* ---------- right sidebar ---------- */
/* the pairs of open legs Connect joins (button and, without tensors selected, Space): the two selected ones, wherever they end, or
   any number whose ends touch (touchingLegs) by a selected leg or tensor; these also when both selected ones touch others */
function legsToConnect() {
  const ls = selLegs(), touching = touchingLegs(sel), touches = l => touching.some(pair => pair.includes(l));
  return ls.length === 2 && ls.every(l => !l.b) && selTensors().length !== 1 && !ls.every(touches) ? [ls] : touching;
}
/* one tensor and one or more open legs of others selected: Contract via this leg / these legs (button and Space) */
function canContractVia() {
  const ls = selLegs(), ts = selTensors();
  return ts.length === 1 && ls.length > 0 && ls.every(l => !l.b && l.a !== ts[0].id);
}
/* the tensors whose network(s) "Select network" would select: the network of the selected tensors and of the
   selected legs' tensors, when it has 2+ tensors and is not all selected yet (with its legs and contract boxes) */
function networkToSelect() {
  const seeds = new Set(selTensors().map(t => t.id));
  selLegs().forEach(l => { seeds.add(l.a); if (l.b) seeds.add(l.b); });
  if (!seeds.size) return null;
  const net = networkOf([...seeds]);
  if (net.length < 2) return null;
  const set = new Set(net);
  const all = net.every(id => sel.has(id)) && state.legs.every(l => !set.has(l.a) || sel.has(l.id))
    && networkBoxes(net).every(b => sel.has(b.id));
  return all ? null : net;
}
function renderPanel() {
  const right = document.getElementById('right');
  const ts = selTensors(), ls = selLegs(), xs = selTexts(), bs = selBoxes(), ws = selLines();
  if (!ls.length) legHandleMode = false; // Handles mode ends with the leg selection
  let h = '';

  /* SELECTION */
  let s = '';
  if (!ts.length && !ls.length && !xs.length && !bs.length && !ws.length) {
    s += `<p class="muted">Nothing selected.</p>
      <ul class="tips"><li>Click a tensor or a leg to select it; <b>Shift</b>-click to add more.</li>
      <li>Drag on empty canvas to select an area.</li><li>Double-click a tensor to select its network, a leg to put a circle on it, a text or label to type it there,
      or empty canvas to add a circle.</li></ul>`;
  } else {
    const parts = [];
    if (ts.length) parts.push(plural(ts.length, 'tensor'));
    const open = ls.filter(l => !l.b).length;
    if (open) parts.push(plural(open, 'open leg'));
    if (ls.length - open) parts.push(plural(ls.length - open, 'link'));
    if (xs.length) parts.push(plural(xs.length, 'text'));
    if (bs.length) parts.push(plural(bs.length, 'contract box').replace('boxs', 'boxes'));
    for (const k of Object.keys(LINE_NAMES)) { const n = ws.filter(w => w.kind === k).length; if (n) parts.push(n === 1 ? `1 ${LINE_NAMES[k]}` : `${n} ${LINE_NAMES[k]}s`); }
    s += `<div class="summary">${parts.join(' · ')}</div>`;
    // options in three groups, each led by a small picture: the selection, its tensors, its legs
    const group = (key, title, acts, cls = '') => acts.length
      ? `<div class="actgroup" data-group="${key}"><span class="acticon" title="${title}">${GROUP_ICONS[key]}</span><div class="actions${cls}">${acts.join('')}</div></div>` : '';
    const selActs = [];
    if (networkToSelect()) selActs.push(actionBtn('selectNetwork', 'Select network', 'title="Select the whole network with all its legs"'));
    // the usual ⌘D / ⌫ only in their tooltips: chips would not leave room for Select network on the same row
    selActs.push(actionBtn('duplicate', 'Duplicate', `title="Duplicate (${MOD_KEY}D)"`), actionBtn('delete', DELETE_ICON, 'data-danger aria-label="Delete" title="Delete (⌫)"'));
    s += group('selection', 'Selection', selActs);
    const tActs = [];
    if (ts.length >= 2) {
      tActs.push(actionBtn('merge', 'Contract', 'title="Contract the selected tensors into the one selected last (it keeps its shape and place)" data-key="M"'));
      tActs.push(actionBtn('matchSize', 'Match size', 'title="Scale the selected tensors to the size of the one selected first, keeping their proportions"'));
    }
    s += group('tensor', 'Tensor', tActs);
    const lActs = [];
    if (ts.length >= 2) lActs.push(actionBtn('connect', 'Connect', 'title="Connect the selected tensors with legs, from tensor to tensor in the order you selected them" data-key="Space"'));
    // open legs: on their own Connect (Space), with tensors Connect legs (beside Connect for 2+ tensors)
    if (legsToConnect().length) lActs.push(actionBtn('contractTogether', ts.length ? 'Connect legs' : 'Connect', `title="Join two open legs into one link, from where they leave their tensors (a loop when they are on one tensor): the two selected, or every pair whose ends touch"${ts.length ? '' : ' data-key="Space"'}`));
    if (canContractVia()) lActs.push(actionBtn('contractVia', ls.length > 1 ? 'Contract via these legs' : 'Contract via this leg', `title="Make the open leg${ls.length > 1 ? 's links' : ' a link'} to the selected tensor" data-key="Space"`));
    // selected tensors lying on selected legs: put on them where they are (any number); else one tensor and one link:
    // the tensor moves to the link's middle
    const through = legsThrough(ts.map(t => t.id), ls.map(l => l.id)), many = new Set(through.map(p => p.t)).size > 1;
    if (through.length)
      lActs.push(actionBtn('putOnLink', many ? 'Put tensors on links' : 'Put tensor on link', 'title="Put the selected tensors on the selected legs they lie on, where they are"'));
    else if (ls.length === 1 && ls[0].b && ts.length === 1 && ts[0].id !== ls[0].a && ts[0].id !== ls[0].b)
      lActs.push(actionBtn('putOnLink', 'Put tensor on link', 'title="Move the selected tensor to the middle of the link and put it in between"'));
    if (ls.length === 1 && ls[0].b && !ts.length) lActs.push(actionBtn('splitTensor', 'Add tensor on link'));
    if (ls.length === 1 && !ls[0].b && !ts.length) lActs.push(actionBtn('splitTensor', 'Add tensor on leg', 'title="Put a new tensor on this open leg, linked to its tensor, with the open leg carrying on from it"'));
    if (ls.length) {
      lActs.push(actionBtn('level', 'Level', 'title="Straighten the selected legs and line them up neatly, next to the legs that are not selected (Enter)" data-key="↵"'));
      if (ls.some(l => !isLoop(l) && l.tan)) lActs.push(actionBtn('straighten', 'Straighten'));
      lActs.push(`<button class="btn toggle${legHandleMode ? ' on' : ''}" data-action="legHandles" title="${legHandleMode ? 'Done shaping: hide the handles (the shape stays)' : 'Shape the leg with handles at its ends and its middle'}">Handles</button>`);
    }
    if (ls.some(l => l.b)) lActs.push(actionBtn('cut', 'Cut', 'title="Cut each selected link into two open legs"'));
    // a leg's style (look, curve, where its ends sit) onto other legs: copied with only legs selected
    if (ls.length && ls.length === sel.size) lActs.push(actionBtn('copyLegStyle', 'Copy style', `title="Copy the look, curve and end positions of the leg${ls.length > 1 ? ' selected last' : ''}, and an open leg's length and direction" data-key="${MOD_KEY}C"`));
    if (ls.length && legStyleClip) lActs.push(actionBtn('pasteLegStyle', 'Paste style', `title="Give the selected legs the copied leg's look, curve and end positions (from open leg to open leg also its length and direction)" data-key="${MOD_KEY}V"`));
    s += group('leg', 'Leg', lActs);
    const bActs = [];
    if (ts.length >= 2 && !bs.length) bActs.push(actionBtn('boxFit', 'Contract box', 'title="Draw a contract box snugly around the selected tensors"'));
    const loopOut = l => isLoop(l) && !legPoly(l, 16).every(p => pointInPoly(p, bs[0].pts));
    if (bs.length === 1 && (ts.some(t => !pointInPoly([t.x, t.y], bs[0].pts)) || ls.some(loopOut)))
      bActs.push(actionBtn('boxAdd', 'Add to box', 'title="Stretch the contract box to take in the selected tensors and loops outside it"'));
    const boxLoops = bs.length === 1 ? loopsInBox(bs[0]) : new Set();
    if (bs.length === 1 && (ts.some(t => pointInPoly([t.x, t.y], bs[0].pts)) || ls.some(l => boxLoops.has(l.id))) && tensorsInBox(bs[0]).some(t => !sel.has(t.id)))
      bActs.push(actionBtn('boxRemove', 'Remove from box', 'title="Shrink the contract box so the selected tensors and loops in it are left out"'));
    if (bs.length === 1 && !ts.length && !ls.length && !xs.length && tensorsInBox(bs[0]).length) bActs.push(actionBtn('boxRefit', 'Refit box', 'title="Fit the box again around the tensors inside it"'));
    s += group('box', 'Contract box', bActs);
  }
  h += section('Selection', s);

  /* ADD A LEG and ALIGN (side by side when both are shown) */
  let pad = '', align = '';
  if (ts.length) {
    pad = `<div class="dirpad">`;
    for (const d of ['nw', 'n', 'ne', 'w', 'c', 'e', 'sw', 's', 'se']) {
      pad += d === 'c'
        ? `<div class="dircenter">${shapeIconSVG(ts[0].shape, ts[0].fill, 30, ts[0].shape === 'hand' ? ts[0] : undefined)}</div>`
        : `<button class="dirbtn" data-action="addLeg" data-dir="${d}" title="Add leg ${d.toUpperCase()}"${LEG_KEYS[d] ? ` data-key="${LEG_KEYS[d]}"` : ''}>${ARROWS[d]}</button>`;
    }
    pad += `</div>`;
  }
  // Align: 2+ tensors, texts, lines and cuts together (not contract boxes); texts on their own have it in Text
  const objects = ts.length + xs.length + ws.length, onlyTexts = xs.length === objects;
  if (objects >= 2 && !onlyTexts) {
    align = `<div class="aligngrid">${ALIGN_BUTTONS.map(([how, title]) => `<button class="ibtn" data-action="align" data-how="${how}" title="${title}">${ALIGN_ICONS[how]}</button>`).join('')}</div>`;
  }
  if (pad && align) h += `<div class="sec duo"><div class="duohead"><h2>Add a leg</h2><h2>Align</h2></div><div class="duobody"><div>${pad}</div><div>${align}</div></div></div>`;
  else if (pad) h += section('Add a leg', pad);
  else if (align) h += section('Align', align);

  /* TENSOR */
  if (ts.length) {
    const t = ts[0];
    let x = optionRow('Shape', shapeGrid(t.shape, 'setShape'));
    if (ts.length === 1) x += optionRow('Size', `${num('w', t.w, 'min="0" step="2" title="Width"', '')}<span class="x">×</span>${num('h', t.h, 'min="0" step="2" title="Height"')}`);
    x += optionRow('Color', colorRow('fill', t.fill)) + edgeRow('Edge', 'stroke', t.stroke, num('sw', t.sw, 'min="0" step="0.2" title="Width"'));
    x += optionRow('Turn', `<div class="iconrow">${iconBtn('rotL', 'rotL', 'Rotate left 90° (⇧R)')}${iconBtn('rotR', 'rotR', 'Rotate right 90° (R)')}${iconBtn('flipV', 'flipV', 'Reflect vertically')}${iconBtn('flipH', 'flipH', 'Reflect horizontally')}${num('rot', t.rot || 0, 'step="15" class="angle" title="Angle in degrees"', '°')}</div>`);
    x += textRows(textField('tlabel', t.label.text, 'e.g. U^\\dagger'), colorChip('tlabel', t.label.color), num('tsize', t.label.size, 'min="4" step="1" title="Font size"'), t.label, 'tlabel');
    h += section(ts.length > 1 ? `Tensors (${ts.length})` : 'Tensor', x);
  }

  /* LEG */
  if (ls.length) {
    const l = ls[0];
    const allOpen = ls.every(q => !q.b);
    // the line first (colour, width, length), its text last
    let x = edgeRow('Line', 'legColor', l.color, num('lw', l.sw, 'min="0.2" step="0.2" title="Width"'), 'dash', l.dash);
    if (allOpen) x += optionRow('Length', num('llen', Math.hypot(l.end[0], l.end[1]), 'min="4" step="2"'));
    x += textRows(textField('llabel', l.label.text, 'e.g. \\chi'), colorChip('llabel', l.label.color), num('lsize', l.label.size, 'min="4" step="1" title="Font size"'), l.label, 'llabel');
    const labelled = ls.filter(q => q.label.text).length;
    if (labelled) x += optionRow('<span class="two">Place label</span>', `<div class="aligngrid">${PLACE_BUTTONS.map(([dir, title]) => `<button class="ibtn" data-action="placeLabel" data-dir="${dir}" title="${title}">${PLACE_ICONS[dir]}</button>`).join('')}</div>`);
    if (labelled >= 2) x += optionRow('<span class="two">Align labels</span>', alignGrid('alignLabels', ' (the labels, as far as their legs allow)', false));
    h += section(ls.length > 1 ? `Lines (${ls.length})` : 'Lines', x);
  }

  /* CONTRACT BOX */
  if (bs.length) {
    const b = bs[0];
    // no fill, then pale versions of the palette, each with a dashed edge like a little contract box; a picked colour is
    // used as it is
    let pale = `<div class="swatches"><button class="sw none${b.color === 'none' ? ' on' : ''}" data-field="boxColor" data-color="none" title="None"></button>`;
    const fills = [...new Set(strongColors())];
    for (const c of fills) pale += `<button class="sw pale${paleOf(c) === b.color ? ' on' : ''}" style="background:${paleOf(c)};--c:${c}" data-field="boxColor" data-color="${paleOf(c)}" title="pale ${colorName(c)}"></button>`;
    const custom = b.color !== 'none' && !fills.some(c => paleOf(c) === b.color);
    pale += pickSwatch('boxColor', custom ? b.color : null, b.color === 'none' ? '#888888' : b.color) + '</div>';
    const x = optionRow('Color', pale) + edgeRow('Edge', 'boxStroke', b.stroke, num('boxsw', b.sw, 'min="0.5" step="0.5" title="Width"'));
    h += section(bs.length > 1 ? `Contract box (${bs.length})` : 'Contract box', x);
  }

  /* FREE LINE: lines and arrows */
  const plain = ws.filter(w => lineGroup(w) === 'line'), cuts = ws.filter(w => lineGroup(w) === 'cut'), brackets = ws.filter(isBracket);
  if (plain.length) {
    const w = plain[0], kinds = new Set(plain.map(q => q.kind));
    let x = edgeRow('Line', 'lineColor', w.color, num('wsw', w.sw, 'min="0.5" step="0.5" title="Width"'), 'wdash', w.dash);
    const bent = plain.some(q => Math.abs(q.bend) > 1e-9);
    x += optionRow('Turn', `<div class="iconrow">${turnBtns('line')}</div>`);
    x += optionRow('', `<button class="btn" data-action="lineStraight"${bent ? '' : ' disabled'} title="Take the bend out">Straighten</button>`);
    const title = kinds.size > 1 ? 'Free lines' : { line: 'Line', arrow: 'Arrow' }[w.kind];
    h += section(plain.length > 1 ? `${title} (${plain.length})` : title, x);
  }
  /* QR / SVD cuts: a label (pick one, pick it again for none) and turning */
  if (cuts.length) {
    const lab = cuts[0].label || '';
    let x = optionRow('Label', `<div class="cutlabels">${CUT_LABELS.map(L2 => `<button class="btn cutlabel${lab === L2 ? ' on' : ''}" data-action="cutLabel" data-label="${L2}" title="${lab === L2 ? 'Remove the label' : `Write ${L2} beside the line`}">${L2}</button>`).join('')}</div>`);
    x += optionRow('Turn', `<div class="iconrow">${turnBtns('cut')}</div>`);
    h += section(cuts.length > 1 ? `QR / SVD (${cuts.length})` : 'QR / SVD', x);
  }
  /* brackets: their width and turning (black, no text) */
  if (brackets.length) {
    let x = optionRow('Width', num('bsw', brackets[0].sw, 'min="0.5" step="0.5"'));
    x += optionRow('Turn', `<div class="iconrow">${turnBtns('bracket')}</div>`);
    h += section(brackets.length > 1 ? `Brackets (${brackets.length})` : 'Bracket', x);
  }

  /* TEXT */
  if (xs.length) {
    const t = xs[0];
    const lineUp = TEXT_ALIGNS.map(how => `<button class="ibtn${(t.align || 'center') === how ? ' on' : ''}" data-action="textAlign" data-how="${how}" title="Lines ${how === 'center' ? 'centred' : `on the ${how}`}">${ICONS['text' + how]}</button>`).join('');
    let x = textRows(textField('text', t.text, 'e.g. \\alpha', true), colorChip('textColor', t.color), num('xsize', t.size, 'min="4" step="1" title="Font size"'), t, 'text');
    x += optionRow('', `<div class="iconrow textalign">${lineUp}</div>`, ' textrow');
    x += optionRow('Turn', `<div class="iconrow">${iconBtn('textRotL', 'rotL', 'Rotate left 90°')}${iconBtn('textRotR', 'rotR', 'Rotate right 90°')}${num('xrot', t.rot || 0, 'step="15" class="angle" title="Angle in degrees"', '°')}</div>`);
    if (xs.length >= 2 && !ts.length && !ws.length) x += optionRow('Align', alignGrid('alignText', ''));
    h += section(xs.length > 1 ? `Texts (${xs.length})` : 'Text', x);
  }

  right.innerHTML = h;
}

/* ---------- applying values ---------- */
const COLOR_FIELDS = {
  fill: c => selTensors().forEach(t => (t.fill = c)),
  stroke: c => selTensors().forEach(t => (t.stroke = c)),
  tlabel: c => selTensors().forEach(t => (t.label.color = c)),
  legColor: c => selLegs().forEach(l => (l.color = c)),
  llabel: c => selLegs().forEach(l => (l.label.color = c)),
  textColor: c => selTexts().forEach(x => (x.color = c)),
  boxColor: c => selBoxes().forEach(b => (b.color = c)),
  boxStroke: c => selBoxes().forEach(b => (b.stroke = c)),
  lineColor: c => selLines().filter(w => lineGroup(w) === 'line').forEach(w => (w.color = c)),
  newFill: c => { settings.newFill = c; saveSettings(); renderLeft(); },
  // Customize defaults: palette0, palette1, …
  ...Object.fromEntries(PALETTE.map((_, i) => ['palette' + i, c => setDefaults({ palette: settings.palette.map((q, j) => (j === i ? c : q)) })]))
};

const PROPS = {
  w: v => selTensors().forEach(t => resizeTensor(t, Math.max(MIN_SIDE, +v || 0), t.h)),
  h: v => selTensors().forEach(t => resizeTensor(t, t.w, Math.max(MIN_SIDE, +v || 0))),
  sw: v => selTensors().forEach(t => (t.sw = Math.max(0, +v))),
  rot: v => {
    if (!selIsGroup()) return setRotation(selTensors().map(t => t.id), +v || 0, legsTurnToo());
    // a group turns as a whole, so that the first tensor ends up at this angle
    const t0 = selTensors()[0], deg = (+v || 0) - (t0.rot || 0);
    if (Math.abs(deg) > 1e-9) turnSelection(deg);
  },
  tlabel: v => selTensors().forEach(t => (t.label.text = v)),
  tsize: v => selTensors().forEach(t => (t.label.size = Math.max(4, +v || settings.textSize))),
  llabel: v => selLegs().forEach(l => (l.label.text = v)),
  lsize: v => selLegs().forEach(l => (l.label.size = Math.max(4, +v || settings.textSize))),
  lw: v => selLegs().forEach(l => (l.sw = Math.max(0.2, +v))),
  dash: (v, el) => selLegs().forEach(l => (l.dash = el.checked)),
  wsw: v => selLines().filter(w => lineGroup(w) === 'line').forEach(w => (w.sw = Math.max(0.5, +v || 1))),
  wdash: (v, el) => selLines().filter(w => lineGroup(w) === 'line').forEach(w => (w.dash = el.checked)),
  bsw: v => selLines().filter(isBracket).forEach(w => (w.sw = Math.max(0.5, +v || 1))),
  boxsw: v => selBoxes().forEach(b => (b.sw = Math.max(0.5, +v || BOX_SW))),
  llen: v => selLegs().filter(l => !l.b).forEach(l => { const d = norm(l.end); l.end = [d[0] * Math.max(4, +v), d[1] * Math.max(4, +v)]; }),
  text: v => selTexts().forEach(x => (x.text = v)),
  xsize: v => selTexts().forEach(x => (x.size = Math.max(4, +v || settings.textSize))),
  xrot: v => selTexts().forEach(x => (x.rot = ((((+v || 0) % 360) + 540) % 360) - 180))
};

/* ids of the selected free lines of one panel section: 'cut', 'bracket' or 'line' (lines and arrows) */
const lineIds = group => selLines().filter(w => lineGroup(w) === group).map(w => w.id);

const ACTIONS = {
  addLeg: el => { const made = addLegsDir(selTensors().map(t => t.id), el.dataset.dir); return made.length; },
  connect: () => {
    const made = connectChain(selOrder().map(t => t.id)); // in the order they were selected
    made.filter(Boolean).forEach(l => sel.add(l.id));
  },
  boxFit: () => { const b = fitBox(selOrder().map(t => t.id), selLegs().filter(isLoop).map(l => l.id)); if (b) { sel.clear(); sel.add(b.id); } },
  boxAdd: () => {
    const b = selBoxes()[0];
    addToBox(b.id, selTensors().filter(t => !pointInPoly([t.x, t.y], b.pts)).map(t => t.id), selLegs().filter(isLoop).map(l => l.id));
    sel.clear(); sel.add(b.id);
  },
  boxRemove: () => {
    const b = selBoxes()[0];
    removeFromBox(b.id, selTensors().filter(t => pointInPoly([t.x, t.y], b.pts)).map(t => t.id), selLegs().filter(isLoop).map(l => l.id));
    sel.clear(); sel.add(b.id);
  },
  boxRefit: () => refitBox(selBoxes()[0].id),
  cut: () => {
    const ids = selLegs().filter(l => l.b).map(l => l.id);
    const made = cutLinks(ids);
    ids.forEach(id => sel.delete(id)); made.forEach(o => sel.add(o.id));
  },
  merge: () => {
    const order = selOrder();
    const m = mergeTensors(order.map(t => t.id), order.length ? order[order.length - 1].id : null);
    sel.clear(); if (m) sel.add(m.id);
  },
  matchSize: () => {
    const order = selOrder();
    // each keeps its own proportions; its longer side becomes as long as the first one's longer side
    const side = Math.max(order[0].w, order[0].h);
    order.slice(1).forEach(t => { const k = side / Math.max(t.w, t.h); resizeTensor(t, t.w * k, t.h * k); });
  },
  contractTogether: () => { const made = legsToConnect().map(([l, o]) => contractTogether(l.id, o.id)); sel.clear(); made.filter(Boolean).forEach(n => sel.add(n.id)); },
  contractVia: () => { const made = contractViaLegs(selLegs().map(l => l.id), selTensors()[0].id); sel.clear(); made.forEach(n => sel.add(n.id)); },
  splitTensor: () => { const l = selLegs()[0], t = l.b ? splitLink(l.id, 'circle') : splitOpenLeg(l.id, 'circle'); sel.clear(); if (t) sel.add(t.id); },
  putOnLink: () => {
    const tids = selTensors().map(t => t.id), lids = selLegs().map(l => l.id);
    const here = putOnLegsHere(tids, lids), done = here.length ? here : [putOnLink(tids[0], lids[0])].filter(Boolean);
    sel.clear(); done.forEach(t => sel.add(t.id));
  },
  // QR / SVD: the label picked (picked again: none), turning about each cut's middle
  cutLabel: el => {
    const cuts = selLines().filter(w => w.kind === 'cut'), L2 = el.dataset.label;
    const off = cuts.every(w => w.label === L2);
    cuts.forEach(w => (w.label = off ? '' : L2));
  },
  // each free-line section's turn buttons (turnBtns): about each line's middle
  ...Object.fromEntries(['line', 'cut', 'bracket'].flatMap(g => [
    [g + 'RotL', () => turnLines(lineIds(g), -90)], [g + 'RotR', () => turnLines(lineIds(g), 90)],
    [g + 'FlipV', () => flipLines(lineIds(g), 'v')], [g + 'FlipH', () => flipLines(lineIds(g), 'h')]
  ])),
  lineStraight: () => lineIds('line').forEach(id => (lineById(id).bend = 0)),
  straighten: () => straightenLegs(selLegs().map(l => l.id)),
  level: () => levelLegs(selLegs().map(l => l.id)),
  legHandles: () => { legHandleMode = !legHandleMode; },
  copyLegStyle: el => { // el: the button; the keys say nothing
    const l = legById([...sel].filter(id => kindOf(id) === 'leg').pop());
    if (!l) return;
    legStyleClip = legStyle(l); clipboardFrag = null; // a copy replaces whatever was copied before
    if (el) toast('Leg style copied');
  },
  pasteLegStyle: el => {
    const ls = selLegs();
    if (!legStyleClip || !ls.length) return;
    ls.forEach(l => applyLegStyle(l, legStyleClip));
    if (el) toast(ls.length === 1 ? 'Leg style pasted' : `Leg style pasted onto ${ls.length} legs`);
  },
  align: el => alignSelection(el.dataset.how),
  alignText: el => alignTexts(selTexts().map(x => x.id), el.dataset.how),
  alignLabels: el => alignLegLabels(selLegs().map(l => l.id), el.dataset.how),
  placeLabel: el => selLegs().forEach(l => placeLegLabel(l, el.dataset.dir)),
  // each selected text turns about its own point, like lines about their middles
  textAlign: el => selTexts().forEach(x => setTextAlign(x, el.dataset.how)),
  // italic on for all of them, or off when the first has it
  textItalic: el => {
    const os = TEXT_STYLE_OF[el.dataset.what](), on = !os[0].italic;
    os.forEach(o => { o.italic = on; });
  },
  textFont: el => TEXT_STYLE_OF[el.dataset.what]().forEach(o => { o.font = el.dataset.font; }),
  textRotL: () => selTexts().forEach(x => (x.rot = ((((x.rot || 0) - 90) % 360) + 540) % 360 - 180)),
  textRotR: () => selTexts().forEach(x => (x.rot = ((((x.rot || 0) + 90) % 360) + 540) % 360 - 180)),
  duplicate: () => duplicateSelection(),
  delete: () => { deleteIds([...sel]); sel.clear(); },
  setShape: el => {
    const key = el.dataset.shape, def = getShapeDef(key);
    selTensors().forEach(t => {
      const wasDot = isDot(t);
      keepLegs(t, () => { t.shape = key; t.w = def.w; t.h = def.h; delete t.pts; });
      delete t.label.at;
      if (key === 'dot') { t.fill = BLACK; t.stroke = 'none'; }
      else if (wasDot) { t.fill = settings.newFill; t.stroke = settings.edge; }
    });
  },
  // one object turns in place; a group turns / reflects as a whole about its centre
  rotL: () => selIsGroup() ? turnSelection(-90) : rotateTensors(selTensors().map(t => t.id), -90, legsTurnToo()),
  rotR: () => selIsGroup() ? turnSelection(90) : rotateTensors(selTensors().map(t => t.id), 90, legsTurnToo()),
  flipH: () => selIsGroup() ? flipSelection('h') : flipTensors(selTensors().map(t => t.id), 'h', legsTurnToo()),
  flipV: () => selIsGroup() ? flipSelection('v') : flipTensors(selTensors().map(t => t.id), 'v', legsTurnToo()),
  selectNetwork: () => { const net = networkToSelect(); if (net) selectNetwork(net); }
};

function duplicateSelection() {
  const frag = fragmentOf([...sel]);
  if (!frag.tensors.length && !frag.texts.length && !frag.boxes.length && !frag.lines.length) return;
  const ids = pasteFragment(frag, GRID * 2, GRID * 2);
  sel.clear();
  ids.forEach(id => sel.add(id));
}

function initRightPanel() {
  const right = document.getElementById('right');
  right.addEventListener('click', e => {
    const sw = e.target.closest('.sw[data-color]');
    if (sw) { COLOR_FIELDS[sw.dataset.field](sw.dataset.color); commit(); refreshAll(); return; }
    const chip = e.target.closest('[data-colorpop]');
    if (chip) { openColorPop(chip); return; }
    const a = e.target.closest('[data-action]');
    if (a && ACTIONS[a.dataset.action]) {
      ACTIONS[a.dataset.action](a);
      commit(); refreshAll();
    }
  });
  bindInputs(right);
}

function bindInputs(root) {
  // labelled legs selected: Place label / Align labels depend on how many there are
  const labelled = () => selLegs().filter(l => l.label.text).length;
  root.addEventListener('input', e => {
    const el = e.target;
    if (el.dataset.prop && PROPS[el.dataset.prop] && el.type !== 'checkbox') {
      if (el.tagName === 'TEXTAREA') el.rows = el.value.split('\n').length; // a row for each line
      const before = el.dataset.prop === 'llabel' ? labelled() : 0;
      if (before && el.dataset.prop === 'llabel' && !el.value) commit(); // clearing a label: what was typed is a step first
      PROPS[el.dataset.prop](el.value, el);
      renderCanvas();
      if (el.dataset.prop === 'llabel' && labelled() !== before) {
        // a label written or cleared: show or hide its options now, keeping the typing where it was
        const at = [el.selectionStart, el.selectionEnd];
        commit(); // the box is made anew, so its own change (commit on leaving it) would not come for this part
        renderPanel();
        const f = document.querySelector('#right input[data-prop="llabel"]');
        if (f) { f.focus(); f.setSelectionRange(at[0], at[1]); }
      }
    }
  });
  root.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.prop && PROPS[el.dataset.prop]) {
      PROPS[el.dataset.prop](el.value, el);
      commit();
      renderCanvas();
      if (el.type === 'checkbox' || el.type === 'number' && el.dataset.prop === 'rot') renderPanel();
    }
  });
  root.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches('input[type=text],input[type=number]')) e.target.blur();
    if (e.key === 'Enter' && !e.shiftKey && e.target.matches('textarea')) { e.preventDefault(); e.target.blur(); } // ⇧Enter: a new line
  });
}

function focusTextField() {
  const el = document.querySelector('#right .maintext');
  if (el) { el.focus(); el.select(); }
}

/* ---------- pop-up menus next to a button: the colour menu of chips, the picker for any colour ---------- */
/* below the anchor, or above it when there is no room; always inside the window */
function placePop(pop, anchor) {
  const r = anchor.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
  pop.style.left = Math.max(8, Math.min(window.innerWidth - pw - 8, r.left)) + 'px';
  const below = r.bottom + 6 + ph <= window.innerHeight - 8;
  pop.style.top = Math.max(8, below ? r.bottom + 6 : r.top - ph - 6) + 'px';
}

/* at the bottom of both: the browser's eyedropper, any colour on the screen (Chrome and Edge have one; elsewhere no button) */
const EYEDROP_ICON = '<svg viewBox="0 0 16 16" width="14" height="14"><path d="M8.5 5 2.8 10.7 2 14l3.3-.8L11 7.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="m7.3 3.8 4.9 4.9M9.8 6.2l2.4-2.4" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
const eyedropBtn = () => (window.EyeDropper ? `<button class="btn eyedrop" data-eyedrop aria-label="Pick from screen" title="Pick any colour on the screen (Esc cancels)">${EYEDROP_ICON}</button>` : '');
async function eyedrop() {
  const field = picker ? picker.field : colorPopField;
  let hex = null;
  try { hex = parseHex((await new window.EyeDropper().open()).sRGBHex); } catch (e) { /* cancelled */ }
  if (!hex) return;
  if (picker) { [picker.h, picker.s, picker.v] = hexToHsv(hex); drawPicker(true); }
  COLOR_FIELDS[field](hex);
  closeColorPop(); commit(); refreshAll();
}

/* the colour menu of a colour chip (text, edges, lines): the palette in a pop-up */
let colorPopField = null;
function openColorPop(chip) {
  const pop = document.getElementById('colorPop');
  if (!pop.classList.contains('hidden') && colorPopField === chip.dataset.colorpop) { closeColorPop(); return; }
  colorPopField = chip.dataset.colorpop;
  pop.innerHTML = colorRow(colorPopField, chip.dataset.current, EDGE_FIELDS[colorPopField]) + eyedropBtn();
  pop.classList.remove('hidden');
  placePop(pop, chip);
}
function closeColorPop() { document.getElementById('colorPop').classList.add('hidden'); colorPopField = null; }
function initColorPop() {
  const pop = document.getElementById('colorPop');
  pop.addEventListener('click', e => {
    const sw = e.target.closest('.sw[data-color]');
    if (!sw) return;
    COLOR_FIELDS[sw.dataset.field](sw.dataset.color);
    closeColorPop(); commit(); refreshAll();
  });
  document.addEventListener('mousedown', e => {
    if (!pop.classList.contains('hidden') && !e.target.closest('#colorPop') && !e.target.closest('[data-colorpop]')) closeColorPop();
  });
  initPicker();
}

/* Customize defaults (banner): a menu with DEFAULTS (model.js), a row each with its Reset, and Reset all. They are for
   new objects (what is drawn stays as it is) and remembered between visits; each change is an undo step */
const defaultsOpen = () => !document.getElementById('defaultsPop').classList.contains('hidden');
/* shows the values in use, without making the menu anew: a click or typing under way goes on */
function renderDefaults() {
  const pop = document.getElementById('defaultsPop'), own = k => JSON.stringify(settings[k]) === JSON.stringify(DEFAULTS[k]);
  pop.querySelectorAll('.sw').forEach((b, i) => {
    const c = settings.palette[i];
    b.style.background = b.dataset.value = c;
    b.title = colorName(c) + ' — click to change';
    b.classList.toggle('light', isLight(c));
  });
  pop.querySelectorAll('input').forEach(f => { if (f !== document.activeElement) f.value = settings[f.dataset.default]; });
  pop.querySelectorAll('[data-font]').forEach(b => b.classList.toggle('on', settings[b.dataset.default] === b.dataset.font));
  pop.querySelectorAll('[data-reset]').forEach(b => { b.disabled = b.dataset.reset === 'all' ? Object.keys(DEFAULTS).every(own) : own(b.dataset.reset); });
  renderSaved();
}
/* Saved palettes: a second menu beside it, a row a palette (click: use it; cross: remove it), the one in use ringed;
   the app's own is always there, first and without a cross */
const palettes = () => [PALETTE, ...settings.savedPalettes];
const savedOpen = () => !document.getElementById('savedPop').classList.contains('hidden');
let _savedKey = '';
function renderSaved() {
  // only made anew when something shown there changed, as the left sidebar
  const now = settings.palette.join(), key = JSON.stringify([settings.savedPalettes, now]);
  if (key === _savedKey) return;
  _savedKey = key;
  const rows = palettes().map((p, i) => `<div class="row"><button class="savedpal${p.join() === now ? ' on' : ''}" data-use="${i}" title="${i ? 'Use this palette' : 'Use Tensorosaurus\'s own palette'}">${p.map(c => `<span class="sw${isLight(c) ? ' light' : ''}" style="background:${c}"></span>`).join('')}</button>`
    + (i ? `<button class="btn" data-forget="${i}" data-danger aria-label="Remove" title="Remove this palette">${DELETE_ICON}</button>` : '') + '</div>').join('');
  const kept = palettes().some(p => p.join() === now);
  document.getElementById('savedPop').innerHTML = section('Saved palettes', `<div class="savedlist">${rows}</div>`
    + `<div class="actions"><button class="btn" id="btnSavePalette" title="${kept ? 'The palette in use is saved' : 'Keep the palette in use'}"${kept ? ' disabled' : ''}>Save current palette</button></div>`);
}
function closeSaved() { document.getElementById('savedPop').classList.add('hidden'); }
function closeDefaults() {
  if (!defaultsOpen()) return;
  closeSaved();
  document.getElementById('defaultsPop').classList.add('hidden');
  commit(); // a number typed but not entered yet is kept
}
/* live, while picking or typing: commit() makes it an undo step */
function setDefaults(values) { emptyLabelsFollow(values); useDefaults(values); saveSettings(); renderDefaults(); renderLeft(); renderPanel(); }
function initDefaults() {
  const pop = document.getElementById('defaultsPop'), btn = document.getElementById('btnDefaults'), savedPop = document.getElementById('savedPop');
  const number = (k, step, title) => stepper(`<input type="number" data-default="${k}" min="${DEFAULT_RANGE[k][0]}" max="${DEFAULT_RANGE[k][1]}" step="${step}" title="${title}">`) + unitOf('pt');
  const fonts = k => `<div class="iconrow textstyle">${TEXT_FONTS.map(([font, name]) => `<button class="ibtn font-${font}" data-default="${k}" data-font="${font}" title="${name}">Aa</button>`).join('')}</div>`;
  const row = (k, name, inner, cls) => optionRow(name, `${inner}<button class="btn" data-reset="${k}" title="${name}: back to Tensorosaurus's own">Reset</button>`, cls);
  pop.innerHTML = section('Customize defaults', row('palette', 'Palette', `<div class="swatches">${PALETTE.map((_, i) => `<button class="sw" data-pick="palette${i}"></button>`).join('')}</div>`)
    + optionRow('', '<button class="btn" id="btnSaved" title="Palettes you keep to switch between">Saved palettes</button>')
    + row('edgeW', 'Line width', number('edgeW', 0.5, 'New tensor edges, legs, lines, arrows and brackets'))
    + row('textSize', 'Text size', number('textSize', 1, 'New tensor labels, leg labels and free texts'))
    + row('labelFont', 'Label font', fonts('labelFont'), ' fontrow') + row('textFont', 'Free text font', fonts('textFont'), ' fontrow')
    + '<div class="actions"><button class="btn" data-reset="all" title="Everything here back to Tensorosaurus\'s own">Reset all</button></div>');
  btn.onclick = () => {
    if (defaultsOpen()) { closeDefaults(); return; }
    pop.classList.remove('hidden');
    placePop(pop, btn);
  };
  pop.addEventListener('click', e => {
    const font = e.target.closest('[data-font]'), k = (e.target.closest('[data-reset]') || { dataset: {} }).dataset.reset;
    if (!font && !k) return;
    setDefaults(font ? { [font.dataset.default]: font.dataset.font } : k === 'all' ? DEFAULTS : { [k]: DEFAULTS[k] });
    commit();
  });
  document.getElementById('btnSaved').onclick = () => {
    if (savedOpen()) { closeSaved(); return; }
    savedPop.classList.remove('hidden');
    const r = pop.getBoundingClientRect(); // on its left, level with it: both stay in sight
    savedPop.style.left = Math.max(8, r.left - savedPop.offsetWidth - 6) + 'px';
    savedPop.style.top = r.top + 'px';
  };
  savedPop.addEventListener('click', e => {
    const b = e.target.closest('[data-use], [data-forget], #btnSavePalette'), saved = settings.savedPalettes;
    if (!b) return;
    if (b.dataset.use) setDefaults({ palette: palettes()[b.dataset.use] });
    else setDefaults({ savedPalettes: b.dataset.forget ? saved.filter((_, i) => i + 1 !== +b.dataset.forget) : [...saved, settings.palette] });
    commit();
  });
  const typed = f => setDefaults({ [f.dataset.default]: cleanDefault(f.dataset.default, f.value) });
  pop.addEventListener('input', e => typed(e.target));
  pop.addEventListener('change', e => { typed(e.target); e.target.value = settings[e.target.dataset.default]; commit(); });
  pop.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) e.target.blur(); });
  document.addEventListener('mousedown', e => { if (!e.target.closest('#defaultsPop, #savedPop, #pickPop, #btnDefaults')) closeDefaults(); });
}

/* the picker for any colour: saturation / brightness square, hue bar and ONE hex field (#rrggbb), used by every
   "Pick any colour" swatch (tensors, edges, lines, boxes, new tensors, the colour menu of chips) and the palette in Customize defaults; the browser's own
   colour input is not used: its R / G / B fields cannot be turned into a single hex field */
let picker = null; // { field, h, s, v }
function openPicker(btn) {
  const pop = document.getElementById('pickPop');
  if (picker && picker.field === btn.dataset.pick) { closePicker(); return; }
  closeColorPop();
  const [h, s, v] = hexToHsv(parseHex(btn.dataset.value) || '#888888');
  picker = { field: btn.dataset.pick, h, s, v };
  pop.innerHTML = '<div class="pick-sv"><span class="pick-dot"></span></div><div class="pick-hue"><span class="pick-dot"></span></div>'
    + '<div class="pick-row"><span class="pick-now"></span><input type="text" class="pick-hex" maxlength="7" spellcheck="false" aria-label="Hex colour" title="Hex colour, e.g. #7b68ee">' + eyedropBtn() + '</div>';
  pop.classList.remove('hidden');
  placePop(pop, btn);
  drawPicker(true);
  const hx = pop.querySelector('.pick-hex');
  hx.focus(); hx.select();
}
/* however it is closed, a colour typed but not entered yet is kept as an undo step */
function closePicker() {
  document.getElementById('pickPop').classList.add('hidden');
  if (picker) { picker = null; commit(); }
}
const pickerHex = () => hsvToHex(picker.h, picker.s, picker.v);
function drawPicker(withField) {
  const pop = document.getElementById('pickPop'), hex = pickerHex();
  pop.querySelector('.pick-sv').style.backgroundColor = hsvToHex(picker.h, 1, 1);
  const sd = pop.querySelector('.pick-sv .pick-dot');
  sd.style.left = picker.s * 100 + '%'; sd.style.top = (1 - picker.v) * 100 + '%'; sd.style.background = hex;
  const hd = pop.querySelector('.pick-hue .pick-dot');
  hd.style.left = picker.h / 360 * 100 + '%'; hd.style.background = hsvToHex(picker.h, 1, 1);
  pop.querySelector('.pick-now').style.background = hex;
  if (withField) { const f = pop.querySelector('.pick-hex'); f.value = hex; f.classList.remove('bad'); }
}
function applyPicked(hex, done) {
  COLOR_FIELDS[picker.field](hex);
  if (done) { commit(); refreshAll(); } else renderCanvas();
}
function initPicker() {
  const pop = document.getElementById('pickPop');
  document.addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (b) openPicker(b); else if (e.target.closest('[data-eyedrop]')) eyedrop(); });
  document.addEventListener('mousedown', e => {
    if (picker && !e.target.closest('#pickPop') && !e.target.closest('[data-pick]')) closePicker();
  });
  // drag in the square (saturation →, brightness ↑) or along the hue bar; the colour follows live, one undo step
  let dragging = null;
  const at = e => {
    const r = dragging.getBoundingClientRect(), x = clamp((e.clientX - r.left) / r.width, 0, 1), y = clamp((e.clientY - r.top) / r.height, 0, 1);
    if (dragging.classList.contains('pick-sv')) { picker.s = x; picker.v = 1 - y; } else picker.h = x * 360;
    drawPicker(true);
    applyPicked(pickerHex(), false);
  };
  pop.addEventListener('pointerdown', e => {
    const area = e.target.closest('.pick-sv, .pick-hue');
    if (!area || !picker) return;
    e.preventDefault();
    dragging = area;
    try { area.setPointerCapture(e.pointerId); } catch (_) { /* pointer already gone */ }
    at(e);
  });
  pop.addEventListener('pointermove', e => { if (dragging && picker) at(e); });
  const end = () => { if (dragging && picker) applyPicked(pickerHex(), true); dragging = null; };
  pop.addEventListener('pointerup', end);
  pop.addEventListener('pointercancel', end);
  // the hex field: applied as you type once it is a full colour; Enter (or leaving it) keeps it, Escape closes
  pop.addEventListener('input', e => {
    if (!e.target.matches('.pick-hex') || !picker) return;
    const hex = parseHex(e.target.value);
    e.target.classList.toggle('bad', !hex && e.target.value.trim() !== '');
    if (!hex) return;
    [picker.h, picker.s, picker.v] = hexToHsv(hex);
    drawPicker(false);
    applyPicked(hex, false);
  });
  pop.addEventListener('change', e => {
    if (!e.target.matches('.pick-hex') || !picker) return;
    const hex = parseHex(e.target.value);
    if (hex) applyPicked(hex, true);
    drawPicker(true);
  });
  pop.addEventListener('keydown', e => {
    if (!e.target.matches('.pick-hex')) return;
    if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); closePicker(); }
    if (e.key === 'Escape') { e.stopPropagation(); closePicker(); }
  });
}

/* ---------- left sidebar ---------- */
const NET_COLORS = { mps: 0, mpo: 1, peps: 2, ttn: 3 }; // places in the palette

/* options for a network from the sidebar fields; `sample` overrides the sizes (used for the icons) */
function netOptions(type, sample = {}) {
  const val = (id, lo, hi, def) => clamp(Math.round(+document.getElementById(id).value || def), lo, hi);
  return Object.assign({
    type, fill: settings.palette[NET_COLORS[type]],
    n: val(type === 'mpo' ? 'netMpoN' : 'netMpsN', 2, 40, 5),
    lx: val('netLx', 1, 20, 4), ly: val('netLy', 1, 20, 3),
    depth: val('netDepth', 1, 5, 2)
  }, sample);
}
const NET_ICON_SAMPLE = { mps: { n: 3 }, mpo: { n: 3 }, peps: { lx: 3, ly: 2 }, ttn: { depth: 2 } };

/* builds something in a scratch drawing and returns its display items and bounding box */
function buildPreview(build) {
  const saved = state;
  let items;
  try { state = newState(); build(); items = buildScene(null, true); } finally { state = saved; }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const it of items) {
    if (it.kind === 'text') { // about the size of the text
      const hw = Math.max(1, ...it.lines.map(line => line.reduce((n, r) => n + r.text.length, 0))) * it.size * 0.3, hh = it.size * (0.6 + (it.lines.length - 1) * TEXT_LINE / 2);
      x0 = Math.min(x0, it.x - hw); x1 = Math.max(x1, it.x + hw); y0 = Math.min(y0, it.y - hh); y1 = Math.max(y1, it.y + hh);
      continue;
    }
    if (it.kind !== 'path') continue;
    const h = (it.sw || 0) / 2;
    for (const c of it.cmds) for (let i = 1; i < c.length; i += 2) {
      x0 = Math.min(x0, c[i] - h); x1 = Math.max(x1, c[i] + h);
      y0 = Math.min(y0, c[i + 1] - h); y1 = Math.max(y1, c[i + 1] + h);
    }
  }
  return { items, x0, y0, w: x1 - x0, h: y1 - y0 };
}
const previewSVG = (p, W, H, attrs = '') =>
  `<svg width="${r2(W)}" height="${r2(H)}" viewBox="${[p.x0, p.y0, p.w, p.h].map(r2).join(' ')}"${attrs}>${p.items.map(it => itemSVG(it, false)).join('')}</svg>`;

/* the icon is the real network, built off-screen and scaled down, so proportions match the canvas;
   tensor edges and legs are the app's own width (whatever Customize defaults says), drawn NET_ICON_EDGE × thicker so
   they still read at that small size */
const NET_ICON_EDGE = 1.5;
function netIconSVG(type, W = 84, H = 38) {
  const p = buildPreview(() => {
    addPreset(netOptions(type, Object.assign({ at: [0, 0] }, NET_ICON_SAMPLE[type])));
    for (const o of [...state.tensors, ...state.legs]) o.sw = DEFAULTS.edgeW;
  });
  p.items = p.items.map(it => it.role === 'tensor' || it.role === 'leg' ? Object.assign({}, it, { sw: it.sw * NET_ICON_EDGE }) : it);
  return previewSVG(p, W, H, ` data-aspect="${r2(p.w / p.h)}" overflow="visible"`);
}

/* ---------- adding things: click = middle of the view, drag = where you drop ---------- */
function addShapeAt(shape, x, y) {
  if (settings.snap) { x = snapV(x); y = snapV(y); }
  const t = addTensor({ shape, x, y });
  sel.clear(); sel.add(t.id);
  commit(); refreshAll();
}
function addNetworkAt(type, at) {
  const ids = addPreset(Object.assign(netOptions(type), at ? { at } : {}));
  sel.clear(); ids.forEach(id => sel.add(id));
  state.legs.forEach(l => { if (sel.has(l.a) && (!l.b || sel.has(l.b))) sel.add(l.id); });
  commit(); refreshAll();
}

/* Misc: text, line, arrow, QR / SVD cut, rounded contract box, bracket, centred on `at` (the hand-drawn box is drawn
   instead) */
function addMiscAt(kind, at, build = false) {
  setDrawMode(null);
  const o = kind === 'text' ? addText({ x: at[0], y: at[1] }) : kind === 'box' ? addRectBox(at) : addLineAt(kind, at);
  if (build) return o; // just building a preview
  sel.clear(); sel.add(o.id); commit(); refreshAll();
  if (kind === 'text') focusTextField();
  return o;
}

const addDrag = { pending: null, ghost: null, off: null, justDropped: false };
function addDragPreview(spec) {
  return spec.shape ? buildPreview(() => addTensor({ shape: spec.shape, x: 0, y: 0 }))
    : spec.misc ? buildPreview(() => addMiscAt(spec.misc, [0, 0], true))
      : buildPreview(() => addPreset(Object.assign(netOptions(spec.net), { at: [0, 0] })));
}
function overCanvas(e) {
  const r = svgEl.getBoundingClientRect();
  return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
}
function initAddDrag() {
  const left = document.getElementById('left');
  left.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const b = e.target.closest('#shapeLib [data-shape], .neticon, .miscbtn[data-misc]');
    if (!b) return;
    e.preventDefault(); // no text selection while dragging
    const spec = b.dataset.shape ? { shape: b.dataset.shape } : b.dataset.misc ? { misc: b.dataset.misc } : { net: b.dataset.net };
    addDrag.pending = { spec, x: e.clientX, y: e.clientY };
  });
  window.addEventListener('pointermove', e => {
    const d = addDrag;
    if (!d.pending) return;
    if (!d.ghost) {
      if (Math.hypot(e.clientX - d.pending.x, e.clientY - d.pending.y) < 5) return;
      const p = addDragPreview(d.pending.spec);
      d.ghost = document.createElement('div');
      d.ghost.id = 'dragGhost';
      d.ghost.innerHTML = previewSVG(p, p.w * view.k, p.h * view.k);
      d.off = [p.x0 * view.k, p.y0 * view.k]; // the drop point is the shape's centre / the network's origin
      document.body.appendChild(d.ghost);
      document.body.classList.add('adding');
    }
    d.ghost.style.left = (e.clientX + d.off[0]) + 'px';
    d.ghost.style.top = (e.clientY + d.off[1]) + 'px';
    d.ghost.classList.toggle('outside', !overCanvas(e));
  });
  const end = e => {
    const d = addDrag;
    if (!d.pending) return;
    const { spec } = d.pending;
    const dragged = !!d.ghost;
    d.pending = null;
    if (d.ghost) { d.ghost.remove(); d.ghost = null; document.body.classList.remove('adding'); }
    if (!dragged) return; // a plain click: the click handler adds it in the middle
    d.justDropped = true;
    setTimeout(() => { d.justDropped = false; }, 0);
    if (e.type !== 'pointerup' || !overCanvas(e)) return;
    const w = toWorld(e);
    if (spec.shape) addShapeAt(spec.shape, w[0], w[1]);
    else if (spec.misc) addMiscAt(spec.misc, settings.snap ? [snapV(w[0]), snapV(w[1])] : w);
    else addNetworkAt(spec.net, w);
  };
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
}

/* Hand-drawn under Add tensor: an outline not quite closed, the pen at its end (as on the hand-drawn contract box) */
const handTensorIcon = fill => `<svg width="30" height="30" viewBox="0 0 30 30"><path d="M18 24C11 26.5 4 23 3.5 16.5S7 9.5 9 6.5 16 2.5 20.5 5.5 26 11.5 24.5 17 21 22.5 18 24Z" fill="${fill}"/><path d="M11.5 25C6.5 23.8 3.8 20.5 3.5 16.5S7 9.5 9 6.5 16 2.5 20.5 5.5 26 11.5 24.5 17 21 22.5 18 24" fill="none" stroke="#000" stroke-width="${ICON_EDGE}" stroke-linecap="round"/><g transform="rotate(-50 18 24)"><path d="M18 24l3.4-1.7v3.4Z" fill="#222"/><rect x="21.4" y="22.3" width="9" height="3.4" rx="0.8" fill="tomato" stroke="#222" stroke-width="0.9"/></g></svg>`;
let _leftKey = '';
function renderLeft() {
  // only rebuild when something shown there changed (keeps drags & focus intact)
  const key = [settings.newFill, ...settings.palette].join();
  if (key === _leftKey) return;
  _leftKey = key;
  const lib = document.getElementById('shapeLib');
  lib.innerHTML = LIB_SHAPES.map(k => `<button class="shapebtn" data-shape="${k}" title="${escXML(getShapeDef(k).name)} — click or drag onto the canvas">${shapeIconSVG(k, settings.newFill, 30)}</button>`).join('')
    + `<button id="btnTensorHand" class="shapebtn${drawMode === 'tensor' ? ' on' : ''}" aria-label="Hand-drawn tensor" title="Draw a tensor by hand: its outline on the canvas, in one or more strokes, until it closes (↵ closes it, Esc cancels)">${handTensorIcon(settings.newFill)}</button>`;
  document.getElementById('newColor').innerHTML = colorRow('newFill', settings.newFill);
  document.querySelectorAll('#left .neticon').forEach(b => { b.innerHTML = netIconSVG(b.dataset.net); });
}

function initLeftPanel() {
  const left = document.getElementById('left');
  const lib = document.getElementById('shapeLib');
  const toggleDraw = (kind, hint) => {
    setDrawMode(drawMode === kind ? null : kind);
    if (drawMode) toast(`${hint}, in one or more strokes (↵ closes it, Esc cancels)`);
  };
  lib.addEventListener('click', e => {
    if (e.target.closest('#btnTensorHand')) { toggleDraw('tensor', 'Draw the outline of the tensor'); return; }
    const b = e.target.closest('[data-shape]');
    if (!b || addDrag.justDropped) return;
    const c = viewCenterWorld();
    let x = settings.snap ? snapV(c[0]) : c[0], y = settings.snap ? snapV(c[1]) : c[1];
    // avoid stacking on top of an existing tensor
    for (let i = 0; i < 40 && state.tensors.some(t => Math.hypot(t.x - x, t.y - y) < 40); i++) x += NET_STEP;
    addShapeAt(b.dataset.shape, x, y);
  });
  initAddDrag();
  left.addEventListener('click', e => {
    const sw = e.target.closest('.sw[data-color]');
    if (sw) { COLOR_FIELDS[sw.dataset.field](sw.dataset.color); return; }
  });
  left.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches('.netfields input')) e.target.closest('.netrow').querySelector('.neticon').click();
  });

  left.querySelectorAll('.netfields input[type=number]').forEach(f => { f.outerHTML = stepper(f.outerHTML); });
  document.addEventListener('click', stepField);
  // pressing an arrow leaves the cursor where it is: leaving a field just typed in can make the sidebar, and the arrow, anew
  document.addEventListener('mousedown', e => { if (e.target.closest('[data-step]')) e.preventDefault(); });

  left.querySelectorAll('.neticon').forEach(b => {
    b.onclick = () => { if (!addDrag.justDropped) addNetworkAt(b.dataset.net); };
  });

  const centre = () => { const c = viewCenterWorld(); return settings.snap ? [snapV(c[0]), snapV(c[1])] : c; };
  document.getElementById('btnBoxRect').onclick = () => { if (!addDrag.justDropped) addMiscAt('box', centre()); };
  document.getElementById('btnBoxHand').onclick = () => toggleDraw('box', 'Draw a loop around the tensors');
  for (const kind of ['line', 'arrow', 'cut']) {
    const b = document.getElementById({ line: 'btnLine', arrow: 'btnArrow', cut: 'btnCut' }[kind]);
    b.innerHTML = kind === 'cut' ? cutIconSVG() : LINE_ICONS[kind];
    b.onclick = () => { if (!addDrag.justDropped) addMiscAt(kind, centre()); };
  }
  for (const b of document.querySelectorAll('#left .miscthree .miscbtn')) { // Bracket: ( [ {
    b.innerHTML = tileIconSVG(() => { addLineAt(b.dataset.misc, [0, 0]).sw = DEFAULTS.edgeW; }, 30, 1.5);
    b.onclick = () => { if (!addDrag.justDropped) addMiscAt(b.dataset.misc, centre()); };
  }
  document.getElementById('btnText').onclick = () => {
    if (addDrag.justDropped) return;
    const c = viewCenterWorld();
    addMiscAt('text', settings.snap ? [snapV(c[0]), snapV(c[1])] : [c[0], c[1] - 60]);
  };
}
