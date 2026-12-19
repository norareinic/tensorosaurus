'use strict';
/* ---------- Text: LaTeX-like input, its layout and fonts ---------- */

test('rich text: LaTeX names, sub/superscripts nested as deep as they go', () => {
  const k = SCRIPT_SCALE, up = SCRIPT_SHIFT['^'], dn = SCRIPT_SHIFT._;
  const runs = s => parseRich(s).map(r => [r.text, r2(r.scale), r2(r.shift)]);
  eq(runs('A_i^{\\dagger}'), [['A', 1, 0], ['i', r2(k), r2(dn)], ['†', r2(k), r2(up)]]);
  eq(parseRich('\\chi').map(r => r.text).join(''), 'χ');
  // a script on a script: smaller again, shifted from where its own text sits
  eq(runs('\\rho^{T_{N/2}}'), [['ρ', 1, 0], ['T', r2(k), r2(up)], ['N/2', r2(k * k), r2(up + k * dn)]], 'ρ^{T_{N/2}}');
  eq(runs('e^{x^{2}}+1'), [['e', 1, 0], ['x', r2(k), r2(up)], ['2', r2(k * k), r2(up + k * up)], ['+1', 1, 0]], 'a double exponent, then back to the line');
  eq(runs('e^{x^2_i}'), [['e', 1, 0], ['x', r2(k), r2(up)], ['2', r2(k * k), r2(up + k * up)], ['i', r2(k * k), r2(up + k * dn)]], 'single letters nest too');
  eq(runs('A_{a{b}c}d'), [['A', 1, 0], ['a{b}c', r2(k), r2(dn)], ['d', 1, 0]], 'braces inside a group are matched, and kept');
  eq(runs('A_{i^{j'), [['A', 1, 0], ['i', r2(k), r2(dn)], ['j', r2(k * k), r2(dn + k * up)]], 'a group left open runs to the end');
  eq(runs('a\\_b\\^c^'), [['a_b^c^', 1, 0]], '\\_ and \\^, and a ^ at the end, are the signs');
});

test('rich text: accents over letters, symbols and several runs', () => {
  const accs = s => parseRich(s).map(r => [r.text, ...(r.accents || []).map(a => `${a.kind} ${a.n}`)]);
  eq(Object.keys(ACCENTS).map(n => accs(`\\${n}{m}`)), [[['m', 'hat 1']], [['m', 'bar 1']], [['m', 'tilde 1']], [['m', 'dot 1']], [['m', 'vec 1']]]);
  eq(['\\hat m', '\\hat\\psi', 'm\u0302', '\\hat{i}'].map(s => accs(s)[0]), [['m', 'hat 1'], ['ψ', 'hat 1'], ['m', 'hat 1'], ['ı', 'hat 1']], 'without braces, on symbols, typed as a combining mark; no dot under it');
  eq(accs('a\\bar{A_i}b'), [['a'], ['A'], ['i', 'bar 2'], ['b']], 'over several runs');
  eq([accs('\\hat{\\bar{AB}}'), accs('D\u0302\u0303')], [[['AB', 'bar 1', 'hat 1']], [['D', 'hat 1', 'tilde 1']]], 'over each other, the inner one first');
  eq(accs('\\hat{A}_i^\\bar{x}B'), [['A', 'hat 1'], ['i'], ['x', 'bar 1'], ['B']], 'with scripts, and in one');
  eq(['\\hatm', '\\hat', '\\dots'].map(s => accs(s)), [[['\\hatm']], [['\\hat']], [['…']]], 'other names, or nothing under it: as typed');
});

test('rich text: a subscript and a superscript right after each other stack, as in LaTeX', () => {
  const k = SCRIPT_SCALE, up = SCRIPT_SHIFT['^'], dn = SCRIPT_SHIFT._;
  const marks = s => parseRich(s).map(r => [r.text, r.stack || 0, !!r.stackEnd]);
  eq(marks('A_{ij}^\\dagger B'), [['A', 0, false], ['ij', 0, false], ['†', 1, true], [' B', 0, false]], 'A_{ij}^† B');
  eq(marks('A^{x_1}_k'), [['A', 0, false], ['x', 0, false], ['1', 0, false], ['k', 2, true]], 'either order, over all runs of the first');
  eq(marks('A_i B^j').map(m => m[1]), [0, 0, 0, 0], 'not with anything between');
  eq(marks('A_i_j^k').map(m => m[1]), [0, 0, 0, 1], 'two subscripts follow each other; the superscript stacks on the last');
  eq(marks('x_{a_i^j}').map(m => m[1]), [0, 0, 0, 1], 'inside a script too');
  const sh = s => parseRich(s).map(r => r2(r.shift));
  eq(sh('A_i^\\dagger'), [0, r2(dn), r2(up)], 'room enough: where they would be alone');
  const far = parseRich('\\rho^{T_{N/2}}_{AB}'), lowSup = far[2].shift, capSub = far[3].shift - CAP_HEIGHT * far[3].scale;
  near(capSub - lowSup, SCRIPT_GAP, 0.001, 'too near (N/2 over AB): pushed apart to SCRIPT_GAP');
  near(far[3].shift - dn, up + k * dn - lowSup, 0.001, 'half each way');
  const acc = parseRich('x^n_\\bar{k}');
  near(acc[2].shift - (CAP_HEIGHT + ACCENT_ROOM) * k - acc[1].shift, SCRIPT_GAP, 0.001, 'room for an accent on the subscript too');
});

test('scripts are drawn and laid out alike: the canvas (tspans) and every export (textRuns)', () => {
  const k = SCRIPT_SCALE, up = SCRIPT_SHIFT['^'];
  const x = addText({ x: 0, y: 0, text: 'e^{x^{2}}' }); refreshAll();
  const ts = [...$(`#scene text[data-id="${x.id}"]`).querySelectorAll('tspan')];
  eq(ts.map(t => [t.textContent, t.getAttribute('font-size'), t.getAttribute('dy')]),
    [['e', null, null], ['x', String(r2(x.size * k)), String(r2(up * x.size))], ['2', String(r2(x.size * k * k)), String(r2(k * up * x.size))]], 'tspans: sizes and steps up');
  const rs = textRuns(textItem(x));
  near(rs[2].size, x.size * k * k, 0.01, 'the export: its size'); near(rs[2].y - rs[0].y, (up + k * up) * x.size, 0.01, 'and its height');
  const b1 = $(`#scene text[data-id="${x.id}"] tspan:last-child`).getBoundingClientRect(), b0 = $(`#scene text[data-id="${x.id}"] tspan:nth-child(2)`).getBoundingClientRect();
  ok(b1.top < b0.top && b1.height < b0.height, 'on the canvas: the 2 above the x, and smaller');
});

test('stacked scripts start together and the text goes on after the wider, drawn as it is laid out', async () => {
  await needFont(); // the page and the layout measure the same only with it
  const x = addText({ x: 0, y: 0, text: 'A_{ij}^\\dagger B' }); refreshAll();
  const pr = textRuns(textItem(x));
  near(pr[2].x, pr[1].x, 0.01, 'the export: † starts where ij does');
  near(pr[3].x, pr[1].x + pr[1].width, 0.01, 'and B goes on after ij, the wider');
  const tsp = [...$(`#scene text[data-id="${x.id}"]`).querySelectorAll('tspan')].map(t => t.getBoundingClientRect());
  ok(Math.abs(tsp[2].left - tsp[1].left) < 1.5, `on the canvas: † over ij (${r2(tsp[2].left)} vs ${r2(tsp[1].left)})`);
  ok(Math.abs(tsp[3].left - tsp[1].right) < 1.5, `B after ij (${r2(tsp[3].left)} vs ${r2(tsp[1].right)})`);
  const el = $(`#scene text[data-id="${x.id}"]`).getBBox();
  near(el.width, pr[3].x + pr[3].width - pr[0].x, 2, 'the drawn text as wide as the export lays it out');
  near(el.x + el.width / 2, x.x, 1.5, 'and centred on its point');
});

/* ---------- fonts ---------- */
test('Computer Modern: DejaVu Sans stands in for what it does not have; a subscript goes back under a V that leans', async () => {
  await needFont();
  for (const italic of [false, true]) {
    const x = addText({ x: 120, y: 340, text: 'V_{ij}', font: 'cm', italic });
    const [V, ij] = textRuns(textItem(x)), s = shapeText('Vé', faceOf(x));
    eq(s.faces, x.italic ? [3, 1] : [2, 0], 'what Computer Modern does not have: DejaVu Sans, as slanted');
    near(V.x + V.width - ij.x, x.italic ? CM_LEAN[1].V * 28 : 0, 0.01, 'a subscript goes back under a V that leans');
  }
  for (const c of 'Hx') near(inkBox(c, 2).y1 / inkBox(c, 0).y1, 1, 0.1, `${c}: about as high as in DejaVu Sans`);
  for (const c of Object.values(LATEX).join('')) ok(glyphFace(c, 3) === 3, `Computer Modern has ${c}`);
});

test('a tensor’s label is centred by its look, and typed in place where it is drawn', () => {
  const tl = addTensor({ x: 0, y: -200, label: { text: 'A' } }), inkMid = (text, italic) => {
    Object.assign(tl.label, { text, italic });
    const [q0] = textRuns(buildScene(null, true).find(q => q.id === tl.id && q.role === 'tlabel')), k = inkBox(text, faceOf(tl.label));
    return q0.x + (k.x0 + k.x1) / 2 * q0.size;
  };
  near(inkMid('H', true), 0, 0.1); near(inkMid('A', false), 0, 0.1); near(inkMid('A', true), -1.4, 0.3, 'A'); near(inkMid('V', true), 1.4, 0.3, 'V');
  inkMid('A', true); refreshAll();
  const drawnAt = $(`#scene text[data-id="${tl.id}"]`).getBoundingClientRect();
  startInplace(tl.id, 'tlabel', [0, -200]);
  near(center(inplace.el)[0], drawnAt.left + drawnAt.width / 2, 0.6, 'typed in place where it is drawn');
});

/* ---------- accents ---------- */
test('accents: as wide as their letters, just over them, always as thick, turned with the text', async () => {
  await needFont();
  const span = (text, props = {}) => {
    const it = textItem(addText({ x: 0, y: 0, text, ...props })), [a] = accentItems(it), [t] = textRuns(it), k = inkBox(t.text, 0);
    return { a, b: sceneBBox([a]), left: t.x + k.x0 * 28, right: t.x + k.x1 * 28, top: t.y - k.y1 * 28 };
  };
  for (const text of ['\\hat{t}', '\\hat{W}', '\\hat{AB}']) {
    const q = span(text);
    near(q.b.x + q.b.w / 2, (q.left + q.right) / 2, 0.05, `${text}: centred`);
    near(q.b.w + q.a.sw, Math.max(ACCENTS.hat.min * 28, ACCENTS.hat.share * (q.right - q.left)), 0.05, 'as wide as the letters ask for');
    near(q.top - (q.b.y + q.b.h) - q.a.sw / 2, ACCENT_GAP * 28, 0.05, 'just over them'); near(q.a.sw, ACCENT_SW.sans * 28, 0.01, 'always as thick');
  }
  const two = accentItems(textItem(addText({ x: 0, y: 0, text: '\\tilde{\\hat{D}}' }))).map(a => sceneBBox([a]));
  ok(two[1].y + two[1].h < two[0].y, 'two on a letter: over each other');
  const flat = span('\\bar{m}').a.cmds, turned = span('\\bar{m}', { rot: 90 }).a.cmds;
  near(turned[1][2] - turned[0][2], flat[1][1] - flat[0][1], 0.01, 'turned with the text');
  for (const t of ['W', 'AB']) for (const fc of [1, 3]) { const a = measureInkHook(t, fc), b = inkBox(t, fc); for (const k in b) near(a[k], b[k], 0.02, `${t} ${k}, face ${fc}: measured by the page as from the font file`); }
});

test('an accent is part of its text on the canvas: hidden with it while typing, and the text keeps its box', () => {
  const x = addText({ x: 0, y: 200, text: 'a\\hat{W}b' }), plain = addText({ x: 0, y: 300, text: 'aWb' }); refreshAll();
  const drawn = () => $$(`#scene [data-id="${x.id}"][data-role="text"]`);
  eq(drawn().map(e => e.tagName), ['text', 'path'], 'the text and its accent');
  near(textBox(x).hw, textBox(plain).hw, 1, 'as wide as without'); near(textBox(x).hh, textBox(plain).hh, 0.5, 'as high');
  startInplace(x.id, 'text', [0, 200]);
  ok(drawn().every(e => e.style.visibility === 'hidden'), 'both hidden while typing in place');
  finishInplace(false);
});

test('other combining marks: one character where the font has it, else centred over the letter', async () => {
  await needFont();
  const f = loadedFont(), o = shapeText('\u039b\u0308', 0), mid = g => (f.ink(g)[0] + f.ink(g)[2]) / 2;
  eq([shapeText('A\u0308', 0).cps, shapeText('A\u0308', 0).moves], [[0xc4], [null]]);
  near(o.advs[0] + o.moves[1][0] + mid(o.gids[1]) / f.upem, mid(o.gids[0]) / f.upem, 0.001, 'centred'); ok(o.moves[1][1] > 0, 'and raised');
});
