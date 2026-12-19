'use strict';
/* ---------- Free lines: line, arrow, QR / SVD cut, brackets ---------- */

test('Misc Line adds a line like a leg in the middle of the view, selected', () => {
  const at = viewCenterWorld();
  $('#btnLine').click();
  const w = state.lines[0];
  eq(w.kind, 'line'); eq([...sel], [w.id], 'selected');
  eq(w.p0, [at[0] - LINE_LEN / 2, at[1]]); eq(w.p1, [at[0] + LINE_LEN / 2, at[1]], 'across the middle of the view');
  eq(w.sw, settings.edgeW); eq(w.color, settings.edge, 'like a leg');
  eq(rightTitles()[1], 'Line');
});

test('an arrow is a line and a filled head that ends at its end', () => {
  $('#btnArrow').click();
  const w = state.lines[0];
  eq(w.kind, 'arrow');
  const items = buildScene(null, true).filter(it => it.id === w.id);
  eq(items.map(it => it.role), ['line', 'linepart'], 'a line and its head');
  const head = items[1].cmds;
  near(head[0][1], w.p1[0], 1e-6); near(head[0][2], w.p1[1], 1e-6, 'the head ends at the end');
  ok(items[0].cmds[1][1] < w.p1[0] - 5, 'the line stops inside the head');
  eq(items[1].fill, w.color, 'a filled head');
});

test('a QR / SVD cut: a wide black line with white dashes at -45°, plain black scissors before its start, over the tensors', () => {
  const at = viewCenterWorld(); addTensor({ x: at[0], y: at[1] });
  $('#btnCut').click();
  const w = state.lines[0];
  eq(w.kind, 'cut'); eq(w.p0, [at[0] - 3 * SNAP, at[1] - 3 * SNAP], 'at -45°, scissors at the top left'); eq(w.p1, [at[0] + 3 * SNAP, at[1] + 3 * SNAP]);
  const cut = buildScene(null, true).filter(it => it.id === w.id);
  eq([cut[0].stroke, cut[0].sw], [BLACK, CUT_SW], 'a wide black line');
  ok(cut[1].stroke === WHITE && !cut[1].dash && cut[1].cmds.filter(q => q[0] === 'M').length > 1 && cut[1].sw < CUT_SW, 'with white dashes inside');
  const sci = cut.slice(2);
  ok(sci.length, 'and scissors');
  ok(sci.every(it => it.fill !== WHITE && it.stroke !== WHITE), 'all black, no white in the scissors');
  // in the frame of the line: along it from its start, and across
  const u = norm([w.p1[0] - w.p0[0], w.p1[1] - w.p0[1]]), fr = p => [(p[0] - w.p0[0]) * u[0] + (p[1] - w.p0[1]) * u[1], -(p[0] - w.p0[0]) * u[1] + (p[1] - w.p0[1]) * u[0]];
  const sc = sci.flatMap(it => it.cmds.filter(cm => cm[0] !== 'Z').flatMap(cm => { const q = []; for (let i = 1; i < cm.length; i += 2) q.push(fr([cm[i], cm[i + 1]])); return q; }).map(q => [q[0] - it.sw / 2, q[1]]));
  ok(sc.every(q => q[0] < -CUT_SW / 2 - 3), 'the scissors sit before the start, with a gap: ' + Math.max(...sc.map(q => q[0])).toFixed(1));
  const sh = Math.max(...sc.map(q => q[0])) - Math.min(...sc.map(q => q[0])), sw2 = Math.max(...sc.map(q => q[1])) - Math.min(...sc.map(q => q[1]));
  ok(sh < 30 && sw2 < 18, `small: ${sh.toFixed(1)} × ${sw2.toFixed(1)} pt`);
  eq(sci.length, 4, 'two legs and two rings');
  ok(sci.every(it => it.fill === 'none' && it.stroke === w.color && it.sw === sci[0].sw), 'plain lines, all one width, nothing filled');
  eq(sci.filter(it => it.cmds.some(cm => cm[0] === 'C')).length, 2, 'round rings');
  ok(sci.filter(it => !it.cmds.some(cm => cm[0] === 'C')).every(it => it.cmds.every(cm => cm[0] === 'M' || cm[0] === 'L')), 'straight legs');
  const items = buildScene(null, true);
  ok(items.findIndex(it => it.id === w.id) > items.findIndex(it => it.role === 'tensor'), 'drawn over tensors');
});

test('the QR / SVD tile shows the default cut, with four white dashes', () => {
  $('#btnCut').click();
  const cut = buildScene(null, true);
  const icon = $('#btnCut svg');
  ok(icon.querySelector(`path[stroke="${WHITE}"]`) && icon.querySelector(`path[stroke="${BLACK}"][stroke-width="${CUT_SW}"]`), 'the tile shows a cut: black, with white dashes');
  eq(icon.querySelectorAll('path').length, cut.length, 'with its scissors');
  const ib = icon.getBoundingClientRect();
  ok(Math.abs(ib.height - ib.width) < ib.width * 0.2, 'at -45° as well');
  eq(rightTitles()[1], 'QR / SVD');
  const dash = icon.querySelector(`path[stroke="${WHITE}"]`);
  ok(dash && !dash.getAttribute('stroke-dasharray'), 'separate pieces, no dash pattern');
  eq((dash.getAttribute('d').match(/M/g) || []).length, 4, 'four of them');
});

test('brackets: upright, opening to the right like ( [ {, black, their back BRACKET_DEPTH to the left', () => {
  const at = viewCenterWorld();
  const paths = {};
  for (const kind of BRACKET_KINDS) {
    $(`#left .miscbtn[data-misc="${kind}"]`).click();
    const b = state.lines[state.lines.length - 1];
    eq([b.kind, [...sel], b.p0, b.p1, b.color], [kind, [b.id], [at[0], at[1] - LINE_LEN / 2], [at[0], at[1] + LINE_LEN / 2], BLACK], `${kind}: upright in the middle of the view, selected, black`);
    const its = buildScene(null, true).filter(it => it.id === b.id), xs = flattenCmds(its[0].cmds).flat().map(p => p[0]);
    eq(its.length, 1, `${kind}: one path`); near(Math.min(...xs), at[0] - BRACKET_DEPTH, 0.01, `${kind}: its back to the left`); near(Math.max(...xs), at[0], 0.01, `${kind}: its ends on the right`);
    near(geomAt(lineGeom(b), 0.5).p[0], at[0] - BRACKET_DEPTH, 0.01, `${kind}: the middle handle on its back`);
    paths[kind] = its[0].cmds.map(cm => cm[0]).join('');
  }
  eq(paths, { round: 'MC', square: 'MLLL', curly: 'MCLCCLC' }, 'a curve; out, along, in; hooks and a tip');
  eq($('#left .miscbtn[data-misc="curly"] svg path').getAttribute('d').replace(/[^MLC]/g, ''), 'MCLCCLC', 'its tile shows it');
  eq(rightTitles()[1], 'Bracket');
});

test('a bracket has only Width and Turn, and turns by its box', () => {
  const at = viewCenterWorld();
  $('#left .miscbtn[data-misc="curly"]').click();
  const b = state.lines[0], sec = sectionOf('Bracket');
  eq([...sec.querySelectorAll('.row > .lbl')].map(l => l.textContent), ['Width', 'Turn'], 'only Width and Turn: no colour, dashes, text or Straighten');
  setField(sec.querySelector('input[data-prop="bsw"]'), '2');
  eq(b.sw, 2, 'thinner');
  clickRight('bracketRotR'); eq([b.p0, b.p1], [[at[0] + LINE_LEN / 2, at[1]], [at[0] - LINE_LEN / 2, at[1]]], 'turned a quarter: across');
  clickRight('bracketFlipV'); eq(b.bend, -BRACKET_DEPTH, 'reflected: opening the other way');
  ok(selectionFrame().turnOnly && selectionFrame().h >= BRACKET_DEPTH, 'a box to turn it by, round its depth');
  const turnedBy = a0 => (((angleOf([b.p1[0] - b.p0[0], b.p1[1] - b.p0[1]]) - a0) % 360) + 360) % 360, ba = angleOf([b.p1[0] - b.p0[0], b.p1[1] - b.p0[1]]);
  settings.snap = true; dragTurn('ne', selectionFrame().c, 37);
  near(turnedBy(ba), 30, 0.01, 'snapping to the grid: turned in whole 15° steps, without ⇧');
  settings.snap = false; dragTurn('ne', selectionFrame().c, 20);
  near(turnedBy(ba), 50, 0.5, 'not snapping: any angle');
});

test('a line and brackets selected together: each kind its own section', () => {
  addLine({ kind: 'line', p0: [0, 0], p1: [96, 0] });
  BRACKET_KINDS.forEach((kind, i) => addLine({ kind, p0: [48 * i, 50], p1: [48 * i, 146], bend: BRACKET_DEPTH }));
  select(...state.lines.filter(isBracket).map(q => q.id), state.lines[0].id);
  eq($('.summary').textContent, '1 line · 1 round bracket · 1 square bracket · 1 curly bracket', 'named in the summary');
  eq(rightTitles().slice(-2), ['Line', 'Brackets (3)'], 'a line and brackets: each its own section');
  const ww = $('#right input[data-prop="wsw"]');
  setField(ww, '7');
  ok(state.lines[0].sw === 7 && state.lines.filter(isBracket).every(q => q.sw !== 7), 'the width of the line leaves the brackets alone');
  loadDoc({ tensors: [], legs: [], lines: [{ kind: 'square', p0: [0, 0], p1: [0, 96], bend: 12 }] });
  eq(state.lines[0].color, BLACK, 'from a file: black');
});

test('QR / SVD dashes fill the cut exactly: one more for each snap step longer', () => {
  const dashes = w => lineItems(w).filter(it => it.stroke === WHITE)[0].cmds;
  const count = w => dashes(w).filter(c => c[0] === 'M').length;
  const S = SNAP;
  // at 45°: one dash per diagonal snap step
  const c = addLine({ kind: 'cut', p0: [0, 0], p1: [6 * S, 6 * S] });
  eq(count(c), 6, 'six steps, six dashes');
  c.p1 = [7 * S, 7 * S]; eq(count(c), 7, 'one step longer, one more');
  c.p1 = [9 * S, 9 * S]; eq(count(c), 9);
  // across: one per snap
  const h = addLine({ kind: 'cut', p0: [0, 100], p1: [8 * S, 100] });
  eq(count(h), 8); h.p1 = [9 * S, 100]; eq(count(h), 9, 'across too');
  // centred: half a gap before the first and after the last, all the same length
  const d = dashes(h), len = 9 * S, share = len / 9;
  near(d[0][1], share * (1 - CUT_DASH) / 2, 1e-6, 'half a gap at the start');
  near(len - d[d.length - 1][1], share * (1 - CUT_DASH) / 2, 1e-6, 'and at the end');
  ok(d.filter(q => q[0] === 'L').every((q, i) => Math.abs(q[1] - d[2 * i][1] - share * CUT_DASH) < 1e-6), 'equal dashes');
  // bent: the pieces follow the curve, end to end
  c.bend = 30;
  const g = lineGeom(c), bd = dashes(c);
  ok(bd.some(q => q[0] === 'C'), 'curved pieces');
  const ends = bd.filter(q => q[0] === 'C').map(q => [q[5], q[6]]).concat(bd.filter(q => q[0] === 'M').map(q => [q[1], q[2]]));
  ok(ends.every(p => { const t = projectOnGeom(g, p), a = geomAt(g, t).p; return Math.hypot(a[0] - p[0], a[1] - p[1]) < 1; }), 'on the curve');
});

test('Line and Arrow: turn, reflect and straighten', () => {
  let a = addLine({ kind: 'arrow', p0: [0, 0], p1: [96, 0], bend: 20 }), l = addLine({ kind: 'line', p0: [0, 200], p1: [0, 296] });
  let cut = addLine({ kind: 'cut', p0: [300, 0], p1: [396, 96] });
  select(a.id);
  ok(['lineRotL', 'lineRotR', 'lineFlipV', 'lineFlipH'].every(k => $(`#right [data-action="${k}"]`)), 'turn buttons');
  ok(!$('#right .cutlabel'), 'no QR / SVD labels');
  const st = $('#right [data-action="lineStraight"]');
  ok(st && !st.disabled, 'Straighten, for a bent arrow');
  clickRight('lineRotR');
  eq([a.p0, a.p1], [[48, -48], [48, 48]], 'rotated right about its middle');
  eq(a.bend, 20, 'still bent the same way');
  clickRight('lineFlipH');
  eq(a.bend, -20, 'reflected: bent the other way');
  clickRight('lineStraight');
  eq(a.bend, 0, 'straight');
  ok($('#right [data-action="lineStraight"]').disabled, 'nothing more to straighten');
  undo(); eq(lineById(a.id).bend, -20, 'undo');
  // with a cut in the selection, each section turns only its own
  select(l.id, cut.id); l = lineById(l.id); cut = lineById(cut.id);
  eq(rightTitles().slice(1), ['Align', 'Line', 'QR / SVD'], 'two objects: Align them, then each its own section');
  clickRight('lineRotL');
  eq([l.p0, l.p1], [[-48, 248], [48, 248]], 'the line turns');
  eq([cut.p0, cut.p1], [[300, 0], [396, 96]], 'the cut stays');
});
