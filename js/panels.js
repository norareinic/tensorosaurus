'use strict';
/* ---------- Sidebars: left (add stuff) and right (properties of the selection) ---------- */

const ICONS = {
  rotL: '<svg viewBox="0 0 20 20"><path d="M5 8a6 6 0 1 1 1 7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M2.5 4.5 5 8.6l4-1.9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  rotR: '<svg viewBox="0 0 20 20"><path d="M15 8a6 6 0 1 0-1 7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M17.5 4.5 15 8.6l-4-1.9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  flipH: '<svg viewBox="0 0 20 20"><path d="M10 2v16" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2 2"/><path d="M8 5 3 15h5z" fill="currentColor"/><path d="M12 5l5 10h-5z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
  flipV: '<svg viewBox="0 0 20 20"><path d="M2 10h16" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2 2"/><path d="M5 8 15 3v5z" fill="currentColor"/><path d="M5 12l10 5v-5z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>'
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
const ALIGN_BUTTONS = [
  ['left', 'Align left edges'], ['hcenter', 'Align centres (vertical line)'], ['right', 'Align right edges'],
  ['top', 'Align top edges'], ['vcenter', 'Align centres (horizontal line)'], ['bottom', 'Align bottom edges'],
  ['dh', 'Distribute horizontally'], ['dv', 'Distribute vertically']
];
const ARROWS = { nw: '↖', n: '↑', ne: '↗', w: '←', e: '→', sw: '↙', s: '↓', se: '↘' };

/* ---------- small builders ---------- */
function colorRow(field, current, opts = {}) {
  let h = '<div class="swatches">';
  if (opts.auto) h += `<button class="sw auto${current == null ? ' on' : ''}" data-field="${field}" data-color="auto" title="Automatic (black or white)">A</button>`;
  if (opts.none) h += `<button class="sw none${current === 'none' ? ' on' : ''}" data-field="${field}" data-color="none" title="None"></button>`;
  for (const c of SWATCHES) {
    h += `<button class="sw${LIGHT_SWATCHES.includes(c) ? ' light' : ''}${current != null && sameColor(c, current) ? ' on' : ''}" style="background:${c}" data-field="${field}" data-color="${c}" title="${colorName(c)}"></button>`;
  }
  const isCustom = current && current !== 'none' && !SWATCHES.some(c => sameColor(c, current));
  h += `<label class="sw custom${isCustom ? ' on' : ''}" title="Pick any colour"${isCustom ? ` style="background:${current}"` : ''}><input type="color" data-field="${field}" value="${colorToHex(current && current !== 'none' ? current : '#888888')}"></label>`;
  return h + '</div>';
}
/* one rounded colour chip; clicking it opens the colour menu (#colorPop) */
function colorChip(field, current, opts = {}) {
  const auto = current == null && opts.auto;
  const bg = auto ? 'linear-gradient(90deg, #000 50%, #fff 50%)' : current;
  const title = auto ? 'Automatic (black or white)' : colorName(current);
  return `<button class="chip${LIGHT_SWATCHES.some(c => sameColor(c, current)) ? ' light' : ''}" data-colorpop="${field}" data-current="${current == null ? '' : escXML(current)}" data-auto="${opts.auto ? 1 : ''}" title="${escXML(title)} — click to change" style="background:${bg}"></button>`;
}
function textField(prop, value, placeholder) {
  return `<div class="textfield"><input type="text" data-prop="${prop}" value="${escXML(value || '')}" placeholder="${placeholder || ''}" spellcheck="false" class="maintext" title="Supports LaTeX: \\alpha, A_i, B^{\\dagger}"></div>`;
}
const num = (prop, value, attrs = '') => `<input type="number" data-prop="${prop}" value="${r2(value)}" ${attrs}>`;
const row = (label, inner) => `<div class="row"><span class="lbl">${label}</span>${inner}</div>`;
const section = (title, inner, cls = '') => `<div class="sec ${cls}"><h2>${title}</h2>${inner}</div>`;
/* small pictures that lead the Selection groups */
const GROUP_ICONS = {
  selection: '<svg viewBox="0 0 20 20" width="20" height="20"><rect x="4" y="4" width="12" height="12" fill="none" stroke="mediumslateblue" stroke-width="1.3"/>'
    + [[4, 4], [16, 4], [16, 16], [4, 16]].map(([x, y]) => `<rect x="${x - 1.9}" y="${y - 1.9}" width="3.8" height="3.8" fill="#fff" stroke="mediumslateblue" stroke-width="1.1"/>`).join('') + '</svg>',
  tensor: '<svg viewBox="0 0 20 20" width="20" height="20"><circle cx="10" cy="10" r="6.5" fill="mediumslateblue" stroke="#222" stroke-width="2"/></svg>',
  leg: '<svg viewBox="0 0 20 20" width="20" height="20"><path d="M3 16C5 4 15 16 17 4" fill="none" stroke="#222" stroke-width="2.2" stroke-linecap="round"/></svg>',
  box: '<svg viewBox="0 0 20 20" width="20" height="20"><rect x="2" y="4" width="16" height="12" rx="3.5" fill="#efedfd" stroke="#000" stroke-width="1.3" stroke-dasharray="2.6 2"/></svg>',
};
const btn = (action, label, extra = '') => `<button class="btn" data-action="${action}" ${extra}>${label}</button>`;
const iconBtn = (action, icon, title) => `<button class="ibtn" data-action="${action}" title="${title}">${ICONS[icon]}</button>`;
function shapeGrid(current, action) {
  let h = '<div class="shapegrid">';
  for (const k of LIB_SHAPES) h += `<button class="shapebtn${k === current ? ' on' : ''}" data-action="${action}" data-shape="${k}" title="${escXML(getShapeDef(k).name)}">${shapeIconSVG(k, 'mediumslateblue', 28)}</button>`;
  return h + '</div>';
}
function plural(n, w) { return `${n} ${w}${n === 1 ? '' : 's'}`; }

/* ---------- right sidebar ---------- */
function renderPanel() {
  const right = document.getElementById('right');
  const ts = selTensors(), ls = selLegs(), xs = selTexts(), bs = selBoxes();
  const real = ts.filter(t => !isAnchor(t));
  let h = '';

  /* SELECTION */
  let s = '';
  if (!ts.length && !ls.length && !xs.length && !bs.length) {
    s += `<p class="muted">Nothing selected.</p>
      <ul class="tips"><li>Click a tensor or a leg to select it; <b>Shift</b>-click to add more.</li>
      <li>Drag on empty canvas to select an area.</li><li>Double-click a tensor to select its whole network.</li></ul>`;
  } else {
    const parts = [];
    if (real.length) parts.push(plural(real.length, 'tensor'));
    if (ts.length - real.length) parts.push(plural(ts.length - real.length, 'anchor'));
    const open = ls.filter(l => !l.b).length;
    if (open) parts.push(plural(open, 'open leg'));
    if (ls.length - open) parts.push(plural(ls.length - open, 'link'));
    if (xs.length) parts.push(plural(xs.length, 'text'));
    if (bs.length) parts.push(plural(bs.length, 'contract box').replace('boxs', 'boxes'));
    s += `<div class="summary">${parts.join(' · ')}</div>`;
    // options in three groups, each led by a small picture: the selection, its tensors, its legs
    const group = (key, title, acts, cls = '') => acts.length
      ? `<div class="actgroup" data-group="${key}"><span class="acticon" title="${title}">${GROUP_ICONS[key]}</span><div class="actions${cls}">${acts.join('')}</div></div>` : '';
    s += group('selection', 'Selection', [btn('duplicate', 'Duplicate'), btn('delete', 'Delete', 'data-danger')], ' two');
    const tActs = [];
    if (real.length >= 2) {
      tActs.push(btn('merge', 'Contract', 'title="Contract the selected tensors into the one selected last (it keeps its shape and place)"'));
      tActs.push(btn('matchSize', 'Match size', 'title="Scale the selected tensors to the size of the one selected first, keeping their proportions"'));
    }
    s += group('tensor', 'Tensor', tActs);
    const lActs = [];
    if (ts.length >= 2) lActs.push(btn('connect', 'Contract via leg', 'title="Connect the selected tensors with legs, from tensor to tensor in the order you selected them"')); // anchors too
    const openLs = ls.filter(l => !l.b);
    if (ls.length === 2 && openLs.length === 2 && openLs[0].a !== openLs[1].a) lActs.push(btn('contractTogether', 'Connect', 'title="Join the two open legs into one link, from where they leave their tensors"'));
    if (ls.length === 1 && openLs.length === 1 && ts.length === 1 && ts[0].id !== openLs[0].a) lActs.push(btn('contractVia', 'Contract via this leg'));
    if (ls.length === 1 && ls[0].b && !ts.length) {
      lActs.push(btn('splitTensor', 'Add tensor on link'));
      lActs.push(btn('splitAnchor', 'Add anchor point', 'title="Insert a bend point you can drag around"'));
    }
    if (ls.length) {
      lActs.push(btn('level', 'Level', 'title="Straighten the selected legs and line them up neatly, next to the legs that are not selected"'));
      if (ls.some(l => l.bend)) lActs.push(btn('straighten', 'Straighten'));
    }
    if (ls.some(l => l.b)) lActs.push(btn('cut', 'Cut', 'title="Cut each selected link into two open legs"'));
    s += group('leg', 'Leg', lActs);
    const bActs = [];
    if (real.length >= 2 && !bs.length) bActs.push(btn('boxFit', 'Contract box', 'title="Draw a contract box snugly around the selected tensors"'));
    if (bs.length === 1 && ts.some(t => !pointInPoly([t.x, t.y], bs[0].pts))) bActs.push(btn('boxAdd', 'Add to box', 'title="Stretch the contract box to take in the selected tensors outside it"'));
    if (bs.length === 1 && !ts.length && !ls.length && !xs.length && tensorsInBox(bs[0]).length) bActs.push(btn('boxRefit', 'Refit box', 'title="Fit the box again around the tensors inside it"'));
    s += group('box', 'Contract box', bActs);
  }
  h += section('Selection', s);

  /* ADD A LEG and ALIGN (side by side when both are shown) */
  let pad = '', align = '';
  if (real.length) {
    pad = `<div class="dirpad">`;
    for (const d of ['nw', 'n', 'ne', 'w', 'c', 'e', 'sw', 's', 'se']) {
      pad += d === 'c'
        ? `<div class="dircenter">${shapeIconSVG(real[0].shape, real[0].fill, 30)}</div>`
        : `<button class="dirbtn" data-action="addLeg" data-dir="${d}" title="Add leg ${d.toUpperCase()}">${ARROWS[d]}</button>`;
    }
    pad += `</div>`;
  }
  if (ts.length >= 2) {
    align = `<div class="aligngrid">${ALIGN_BUTTONS.map(([how, title]) => `<button class="ibtn" data-action="align" data-how="${how}" title="${title}">${ALIGN_ICONS[how]}</button>`).join('')}</div>`;
  }
  if (pad && align) h += `<div class="sec duo"><div class="duohead"><h2>Add a leg</h2><h2>Align</h2></div><div class="duobody"><div>${pad}</div><div>${align}</div></div></div>`;
  else if (pad) h += section('Add a leg', pad);
  else if (align) h += section('Align', align);

  /* TENSOR */
  if (real.length) {
    const t = real[0];
    let x = shapeGrid(t.shape, 'setShape');
    x += row('Size', `${num('w', t.w, 'min="0" step="2" title="Width"')}<span class="x">×</span>${num('h', t.h, 'min="0" step="2" title="Height"')}`);
    x += `<div class="sub">Color</div>${colorRow('fill', t.fill)}`;
    x += `<div class="sub">Edge</div>${colorRow('stroke', t.stroke, { none: true })}`;
    x += row('Width', num('sw', t.sw, 'min="0" step="0.2"'));
    x += `<div class="sub">Turn</div><div class="iconrow">${iconBtn('rotL', 'rotL', 'Rotate left 90°')}${iconBtn('rotR', 'rotR', 'Rotate right 90°')}${iconBtn('flipV', 'flipV', 'Reflect vertically')}${iconBtn('flipH', 'flipH', 'Reflect horizontally')}${num('rot', t.rot || 0, 'step="15" class="angle" title="Angle in degrees"')}<span class="unit">°</span></div>`;
    x += `<div class="sub">Text</div>${textField('tlabel', t.label.text, 'e.g. A, U^\\dagger, \\lambda_1')}`;
    x += row('Font size', num('tsize', t.label.size, 'min="4" step="1"'));
    x += row('Font color', colorChip('tlabel', t.label.color, { auto: true }));
    h += section(real.length > 1 ? `Tensors (${real.length})` : 'Tensor', x);
  }

  /* LEG */
  if (ls.length) {
    const l = ls[0];
    const allOpen = ls.every(q => !q.b), allLinks = ls.every(q => q.b);
    let x = `<div class="sub">Text</div>${textField('llabel', l.label.text, 'e.g. \\chi, d, D_2')}`;
    x += row('Font size', num('lsize', l.label.size, 'min="4" step="1"'));
    x += row('Font color', colorChip('llabel', l.label.color));
    x += row('Position', `<input type="range" data-prop="lt" min="0" max="${allOpen ? 1.4 : 1}" step="0.01" value="${l.label.t}">`);
    x += row('Offset', `<input type="range" data-prop="loff" min="-${LEG_LABEL_MAX_OFF}" max="${LEG_LABEL_MAX_OFF}" step="1" value="${l.label.off}">`);
    x += `<div class="actions">${btn('flipLabel', 'Label to other side')}</div>`;
    x += `<div class="sub">Line</div>${colorRow('legColor', l.color)}`;
    x += row('Width', num('lw', l.sw, 'min="0.2" step="0.2"') + `<label class="tick small"><input type="checkbox" data-prop="dash"${l.dash ? ' checked' : ''}> dashed</label>`);
    if (allLinks) x += row('Bend', `<input type="range" data-prop="bend" min="-80" max="80" step="1" value="${l.bend}">`);
    if (allOpen) x += row('Length', num('llen', Math.hypot(l.end[0], l.end[1]), 'min="4" step="2"'));
    h += section(ls.length > 1 ? `Lines (${ls.length})` : 'Lines', x);
  }

  /* CONTRACT BOX */
  if (bs.length) {
    const b = bs[0];
    let x = `<div class="sub">Color</div><div class="swatches">`;
    for (const c of PALETTE) x += `<button class="sw pale${sameColor(c, b.color) ? ' on' : ''}" style="background:${paleOf(c)};--c:${c}" data-field="boxColor" data-color="${c}" title="pale ${colorName(c)}"></button>`;
    const custom = !PALETTE.some(c => sameColor(c, b.color));
    x += `<label class="sw custom${custom ? ' on' : ''}" title="Pick any colour"${custom ? ` style="background:${paleOf(b.color)}"` : ''}><input type="color" data-field="boxColor" value="${colorToHex(b.color)}"></label></div>`;
    x += `<div class="sub">Edge</div>${colorRow('boxStroke', b.stroke || BOX_EDGE)}`;
    x += row('Width', num('boxsw', b.sw, 'min="0.5" step="0.5"'));
    h += section(bs.length > 1 ? `Contract box (${bs.length})` : 'Contract box', x);
  }

  /* TEXT */
  if (xs.length) {
    const t = xs[0];
    let x = textField('text', t.text, 'Text');
    x += row('Font size', num('xsize', t.size, 'min="4" step="1"'));
    x += row('Angle', `${num('xrot', t.rot || 0, 'step="15" class="angle" title="Angle in degrees"')}<span class="unit">°</span>`);
    x += row('Font color', colorChip('textColor', t.color));
    h += section('Text', x);
  }

  right.innerHTML = h;
}

/* ---------- applying values ---------- */
const COLOR_FIELDS = {
  fill: c => selTensors().filter(t => !isAnchor(t)).forEach(t => (t.fill = c)),
  stroke: c => selTensors().forEach(t => (t.stroke = c)),
  tlabel: c => selTensors().forEach(t => (t.label.color = c === 'auto' ? null : c)),
  legColor: c => selLegs().forEach(l => (l.color = c)),
  llabel: c => selLegs().forEach(l => (l.label.color = c)),
  textColor: c => selTexts().forEach(x => (x.color = c)),
  boxColor: c => selBoxes().forEach(b => (b.color = c)),
  boxStroke: c => selBoxes().forEach(b => (b.stroke = c)),
  newFill: c => { settings.newFill = c; saveSettings(); renderLeft(); }
};

const PROPS = {
  w: v => selTensors().filter(t => !isAnchor(t)).forEach(t => (t.w = Math.max(0, +v))),
  h: v => selTensors().filter(t => !isAnchor(t)).forEach(t => (t.h = Math.max(0, +v))),
  sw: v => selTensors().forEach(t => (t.sw = Math.max(0, +v))),
  rot: v => setRotation(selTensors().map(t => t.id), +v || 0),
  tlabel: v => selTensors().filter(t => !isAnchor(t)).forEach(t => (t.label.text = v)),
  tsize: v => selTensors().forEach(t => (t.label.size = Math.max(4, +v || FONT_SIZE))),
  llabel: v => selLegs().forEach(l => (l.label.text = v)),
  lsize: v => selLegs().forEach(l => (l.label.size = Math.max(4, +v || LEG_FONT_SIZE))),
  lt: v => selLegs().forEach(l => (l.label.t = +v)),
  loff: v => selLegs().forEach(l => (l.label.off = +v)),
  lw: v => selLegs().forEach(l => (l.sw = Math.max(0.2, +v))),
  dash: (v, el) => selLegs().forEach(l => (l.dash = el.checked)),
  boxsw: v => selBoxes().forEach(b => (b.sw = Math.max(0.5, +v || BOX_SW))),
  bend: v => selLegs().filter(l => l.b).forEach(l => (l.bend = +v)),
  llen: v => selLegs().filter(l => !l.b).forEach(l => { const d = norm(l.end); l.end = [d[0] * Math.max(4, +v), d[1] * Math.max(4, +v)]; }),
  text: v => selTexts().forEach(x => (x.text = v)),
  xsize: v => selTexts().forEach(x => (x.size = Math.max(4, +v || FONT_SIZE))),
  xrot: v => selTexts().forEach(x => (x.rot = ((((+v || 0) % 360) + 540) % 360) - 180))
};

const ACTIONS = {
  addLeg: el => { const made = addLegsDir(selTensors().map(t => t.id), el.dataset.dir); return made.length; },
  connect: () => {
    const made = connectChain(selOrder().map(t => t.id)); // in the order they were selected
    made.filter(Boolean).forEach(l => sel.add(l.id));
  },
  boxFit: () => { const b = fitBox(selOrder().map(t => t.id)); if (b) { sel.clear(); sel.add(b.id); } },
  boxAdd: () => { const b = selBoxes()[0]; addToBox(b.id, selTensors().filter(t => !pointInPoly([t.x, t.y], b.pts)).map(t => t.id)); sel.clear(); sel.add(b.id); },
  boxRefit: () => refitBox(selBoxes()[0].id),
  cut: () => {
    const ids = selLegs().filter(l => l.b).map(l => l.id);
    const made = cutLinks(ids);
    ids.forEach(id => sel.delete(id)); made.forEach(o => sel.add(o.id));
  },
  merge: () => {
    const order = selOrder().filter(t => !isAnchor(t));
    const m = mergeTensors(order.map(t => t.id), order.length ? order[order.length - 1].id : null);
    sel.clear(); if (m) sel.add(m.id);
  },
  matchSize: () => {
    const order = selOrder().filter(t => !isAnchor(t));
    // each keeps its own proportions; its longer side becomes as long as the first one's longer side
    const side = Math.max(order[0].w, order[0].h);
    order.slice(1).forEach(t => { const k = side / Math.max(t.w, t.h); resizeTensor(t, t.w * k, t.h * k); });
  },
  contractTogether: () => { const ls = selLegs(); const n = contractTogether(ls[0].id, ls[1].id); sel.clear(); if (n) sel.add(n.id); },
  contractVia: () => { const n = contractViaLeg(selLegs()[0].id, selTensors()[0].id); sel.clear(); if (n) sel.add(n.id); },
  splitTensor: () => { const t = splitLink(selLegs()[0].id, 'circle'); sel.clear(); if (t) sel.add(t.id); },
  splitAnchor: () => { const t = splitLink(selLegs()[0].id, 'point'); sel.clear(); if (t) sel.add(t.id); },
  straighten: () => straightenLegs(selLegs().map(l => l.id)),
  level: () => levelLegs(selLegs().map(l => l.id)),
  align: el => alignTensors(selTensors().map(t => t.id), el.dataset.how),
  duplicate: () => duplicateSelection(),
  delete: () => { deleteIds([...sel]); sel.clear(); },
  setShape: el => {
    const key = el.dataset.shape, def = getShapeDef(key);
    selTensors().filter(t => !isAnchor(t)).forEach(t => {
      const wasDot = isDot(t);
      t.shape = key; t.w = def.w; t.h = def.h;
      if (key === 'dot') { t.fill = '#111111'; t.stroke = 'none'; }
      else if (wasDot) { t.fill = settings.newFill; t.stroke = settings.edge; }
    });
  },
  rotL: () => rotateTensors(selTensors().map(t => t.id), -90),
  rotR: () => rotateTensors(selTensors().map(t => t.id), 90),
  flipH: () => flipTensors(selTensors().map(t => t.id), 'h'),
  flipV: () => flipTensors(selTensors().map(t => t.id), 'v'),
  flipLabel: () => selLegs().forEach(l => (l.label.off = -l.label.off))
};

function duplicateSelection() {
  const frag = fragmentOf([...sel]);
  if (!frag.tensors.length && !frag.texts.length && !frag.boxes.length) return;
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
  root.addEventListener('input', e => {
    const el = e.target;
    if (el.type === 'color' && el.dataset.field) {
      COLOR_FIELDS[el.dataset.field](el.value);
      renderCanvas();
      return;
    }
    if (el.dataset.prop && PROPS[el.dataset.prop] && el.type !== 'checkbox') {
      PROPS[el.dataset.prop](el.value, el);
      renderCanvas();
    }
  });
  root.addEventListener('change', e => {
    const el = e.target;
    if (el.type === 'color' && el.dataset.field) {
      COLOR_FIELDS[el.dataset.field](el.value);
      commit(); refreshAll();
      return;
    }
    if (el.dataset.prop && PROPS[el.dataset.prop]) {
      PROPS[el.dataset.prop](el.value, el);
      commit();
      renderCanvas();
      if (el.type === 'checkbox' || el.type === 'number' && el.dataset.prop === 'rot') renderPanel();
    }
  });
  root.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches('input[type=text],input[type=number]')) e.target.blur();
  });
}

function focusTextField() {
  const el = document.querySelector('#right input.maintext');
  if (el) { el.focus(); el.select(); }
}

/* ---------- colour menu for colour chips ---------- */
let colorPopField = null;
function openColorPop(chip) {
  const pop = document.getElementById('colorPop');
  if (!pop.classList.contains('hidden') && colorPopField === chip.dataset.colorpop) { closeColorPop(); return; }
  colorPopField = chip.dataset.colorpop;
  const cur = chip.dataset.current === '' ? null : chip.dataset.current;
  pop.innerHTML = colorRow(colorPopField, cur, { auto: !!chip.dataset.auto });
  pop.classList.remove('hidden');
  const r = chip.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
  pop.style.left = Math.max(8, Math.min(window.innerWidth - pw - 8, r.left)) + 'px';
  const below = r.bottom + 6 + ph <= window.innerHeight - 8;
  pop.style.top = Math.max(8, below ? r.bottom + 6 : r.top - ph - 6) + 'px';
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
  pop.addEventListener('input', e => {
    if (e.target.type === 'color') { COLOR_FIELDS[e.target.dataset.field](e.target.value); renderCanvas(); }
  });
  pop.addEventListener('change', e => {
    if (e.target.type === 'color') { COLOR_FIELDS[e.target.dataset.field](e.target.value); closeColorPop(); commit(); refreshAll(); }
  });
  document.addEventListener('mousedown', e => {
    if (!pop.classList.contains('hidden') && !e.target.closest('#colorPop') && !e.target.closest('[data-colorpop]')) closeColorPop();
  });
}

/* ---------- left sidebar ---------- */
const NET_COLORS = { mps: 'mediumslateblue', mpo: 'tomato', peps: 'olive', ttn: GOLD };

/* options for a network from the sidebar fields; `sample` overrides the sizes (used for the icons) */
function netOptions(type, sample = {}) {
  const val = (id, lo, hi, def) => clamp(Math.round(+document.getElementById(id).value || def), lo, hi);
  return Object.assign({
    type, style: type === 'mpo' ? 'square' : 'circle', phys: 'up', pbc: false, physOn: true, fill: NET_COLORS[type],
    n: val(type === 'mpo' ? 'netMpoN' : 'netMpsN', 2, 40, 5),
    lx: val('netLx', 1, 20, 4), ly: val('netLy', 1, 20, 3),
    depth: val('netDepth', 1, 6, 3)
  }, sample);
}
const NET_ICON_SAMPLE = { mps: { n: 3 }, mpo: { n: 3 }, peps: { lx: 3, ly: 2 }, ttn: { depth: 3 } };

/* builds something in a scratch drawing and returns its display items and bounding box */
function buildPreview(build) {
  const saved = state;
  let items;
  try { state = newState(); build(); items = buildScene(null, true); } finally { state = saved; }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const it of items) {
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
   tensor edges and legs are drawn NET_ICON_EDGE × thicker so they still read at that small size */
const NET_ICON_EDGE = 1.5;
function netIconSVG(type, W = 84, H = 38) {
  const p = buildPreview(() => addPreset(netOptions(type, Object.assign({ at: [0, 0] }, NET_ICON_SAMPLE[type]))));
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

const addDrag = { pending: null, ghost: null, off: null, justDropped: false };
function addDragPreview(spec) {
  return spec.shape
    ? buildPreview(() => addTensor({ shape: spec.shape, x: 0, y: 0 }))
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
    const b = e.target.closest('#shapeLib [data-shape], .neticon');
    if (!b) return;
    e.preventDefault(); // no text selection while dragging
    addDrag.pending = { spec: b.dataset.shape ? { shape: b.dataset.shape } : { net: b.dataset.net }, x: e.clientX, y: e.clientY };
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
    if (spec.shape) addShapeAt(spec.shape, w[0], w[1]); else addNetworkAt(spec.net, w);
  };
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
}

let _leftKey = '';
function renderLeft() {
  // only rebuild when something shown there changed (keeps drags & focus intact)
  const key = settings.newFill;
  if (key === _leftKey) return;
  _leftKey = key;
  const lib = document.getElementById('shapeLib');
  lib.innerHTML = LIB_SHAPES.map(k => `<button class="shapebtn" data-shape="${k}" title="${escXML(getShapeDef(k).name)} — click or drag onto the canvas">${shapeIconSVG(k, settings.newFill, 30)}</button>`).join('');
  document.getElementById('newColor').innerHTML = colorRow('newFill', settings.newFill);
}

function initLeftPanel() {
  const left = document.getElementById('left');
  const lib = document.getElementById('shapeLib');
  lib.addEventListener('click', e => {
    const b = e.target.closest('[data-shape]');
    if (!b || addDrag.justDropped) return;
    const c = viewCenterWorld();
    let x = settings.snap ? snapV(c[0]) : c[0], y = settings.snap ? snapV(c[1]) : c[1];
    // avoid stacking on top of an existing tensor
    for (let i = 0; i < 40 && state.tensors.some(t => Math.hypot(t.x - x, t.y - y) < 40); i++) x += 80;
    addShapeAt(b.dataset.shape, x, y);
  });
  initAddDrag();
  left.addEventListener('click', e => {
    const sw = e.target.closest('.sw[data-color]');
    if (sw) { COLOR_FIELDS[sw.dataset.field](sw.dataset.color); return; }
  });
  left.addEventListener('input', e => {
    if (e.target.type === 'color' && e.target.dataset.field) COLOR_FIELDS[e.target.dataset.field](e.target.value);
  });
  left.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches('.netfields input')) e.target.closest('.netrow').querySelector('.neticon').click();
  });

  // up/down arrows next to each network number field
  left.querySelectorAll('.netfields input[type=number]').forEach(inp => {
    const wrap = document.createElement('span');
    wrap.className = 'stepper';
    inp.replaceWith(wrap);
    wrap.innerHTML = '<span class="steps"><button type="button" data-step="1" tabindex="-1" title="More">▲</button><button type="button" data-step="-1" tabindex="-1" title="Fewer">▼</button></span>';
    wrap.prepend(inp);
  });
  left.addEventListener('click', e => {
    const b = e.target.closest('[data-step]');
    if (!b) return;
    const inp = b.closest('.stepper').querySelector('input');
    if (+b.dataset.step > 0) inp.stepUp(); else inp.stepDown();
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  });

  left.querySelectorAll('.neticon').forEach(b => {
    const type = b.dataset.net;
    b.innerHTML = netIconSVG(type);
    b.onclick = () => { if (!addDrag.justDropped) addNetworkAt(type); };
  });

  document.getElementById('btnBoxRect').onclick = () => {
    setDrawMode(false);
    const c = viewCenterWorld(), at = settings.snap ? [snapV(c[0]), snapV(c[1])] : c;
    const b = addRectBox(at);
    sel.clear(); sel.add(b.id); commit(); refreshAll();
  };
  document.getElementById('btnBoxHand').onclick = () => {
    setDrawMode(!drawMode);
    if (drawMode) toast('Drag a loop around the tensors (Esc cancels)');
  };
  document.getElementById('btnText').onclick = () => {
    const c = viewCenterWorld();
    const x = addText({ x: settings.snap ? snapV(c[0]) : c[0], y: settings.snap ? snapV(c[1]) : c[1] - 60 });
    sel.clear(); sel.add(x.id); commit(); refreshAll(); focusTextField();
  };
}
