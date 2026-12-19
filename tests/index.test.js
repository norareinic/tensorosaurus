'use strict';
/* ---------- The page: what index.html itself holds ---------- */

test('page files load by relative paths, so the app works in a GitHub Pages subfolder', () => {
  const refs = [...document.querySelectorAll('script[src], link[href], img[src]')].map(e => e.getAttribute('src') || e.getAttribute('href'));
  ok(refs.length >= 10, 'scripts, styles and logo found');
  for (const r of refs) ok(!/^(\/|[a-z]+:)/i.test(r), `${r} is relative`);
});

test('logo sits left of the title and is the browser tab icon', async () => {
  const logo = $('#banner img.logo');
  ok(logo, 'logo in the banner');
  eq($('.brand').textContent, 'TENSOROSAURUS', 'the title');
  eq(logo.getAttribute('src'), 'logo/circle-tensorosaurus-logo.svg', 'the SVG logo with its own white circle');
  ok(logo.compareDocumentPosition($('.brand')) & Node.DOCUMENT_POSITION_FOLLOWING, 'before the title');
  ok(logo.getBoundingClientRect().right <= $('.brand').getBoundingClientRect().left + 1, 'to the left of it');
  await logo.decode().catch(() => {});
  ok(logo.naturalWidth > 0, 'the image loads');
  const fav = $('link[rel="icon"]');
  ok(fav && fav.getAttribute('href') === 'logo/circle-tensorosaurus-logo.svg', 'favicon');
  eq(getComputedStyle(logo).backgroundColor, 'rgba(0, 0, 0, 0)', 'no white badge behind it: the SVG has one');
  eq(logo.getBoundingClientRect().width, 68, '68 px');
});

test('banner: undo / redo with both snaps below, export and its options, Customize defaults, then name, Open and Save on the right', () => {
  const r = s => $(s).getBoundingClientRect(), snap = $('#chkSnap').closest('label').getBoundingClientRect();
  eq(Math.round(r('#btnUndo').top), Math.round(r('#btnRedo').top), 'undo and redo side by side');
  ok(snap.top >= r('#btnUndo').bottom && snap.left < r('#btnRedo').right && snap.right > r('#btnUndo').left, 'snap right below them');
  const objects = $('#chkSnapObjects').closest('label').getBoundingClientRect();
  ok(objects.top >= snap.bottom && objects.left === snap.left && objects.bottom <= r('#banner').bottom, 'snap to nearby objects below it');
  ok(r('#btnCopy').left > Math.max(r('#btnRedo').right, objects.right), 'export after undo/redo/snap');
  ok(r('#chkWhite').left > r('#btnPDF').right && r('#chkSelOnly').left > r('#btnPDF').right, 'export options right after the export buttons');
  ok(r('#btnDefaults').left > r('#chkWhite').right, 'Customize defaults after the export options');
  ok(r('#projName').left > r('#btnDefaults').right, 'name after it');
  ok(r('#btnOpen').left > r('#projName').right && r('#btnSave').left > r('#btnOpen').right, 'name, Open, Save');
  if (window.innerWidth >= 1280) near(r('#btnSave').right, r('#banner').right - parseFloat(css($('#banner'), 'padding-right')), 1, 'at the right end');
  ok(/Name:/.test($('.hname').textContent) && $('.hname .ext').textContent === '.json', 'label and extension');
});

test('phones and tablets are told from computers (looksLikePhone)', () => {
  ok(!looksLikePhone() && !document.documentElement.classList.contains('phone'), 'a computer: no notice');
  const is = (coarse, ua, touchPoints = coarse ? 5 : 0) => looksLikePhone(q => q === '(pointer: coarse)' && coarse, ua, touchPoints);
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
  const ANDROID = 'Mozilla/5.0 (Linux; Android 15; SM-S928B) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36';
  const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36';
  const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36';
  const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15';
  const IPAD_CHROME = 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 CriOS/131.0 Mobile/15E148 Safari/604.1';
  const ANDROID_TAB = 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/131.0 Safari/537.36';
  ok(is(true, IPHONE), 'iPhone');
  ok(is(true, ANDROID), 'Android phone (a stylus reporting a fine pointer does not matter)');
  ok(is(false, ANDROID), 'Android phone whose main pointer is reported fine: its browser says Mobile');
  ok(is(true, MAC), 'a phone asking for the desktop site: touch is its main input');
  ok(is(true, IPAD), 'iPad (Safari calls itself a Mac)');
  ok(is(false, IPAD, 5), 'iPad with a trackpad: still touch points on a "Mac"');
  ok(is(true, IPAD_CHROME), 'iPad, Chrome');
  ok(is(true, ANDROID_TAB), 'Android tablet');
  ok(is(true, WIN), 'Windows tablet used by touch');
  ok(!is(false, MAC), 'Mac: the app');
  ok(!is(false, WIN), 'Windows computer: the app');
  ok(!is(false, WIN, 10), 'laptop with a touch screen (main pointer the trackpad): the app');
});

test('phones get a notice instead of the app: the title curved over the circle logo on beige, and the message', () => {
  const html = document.documentElement, note = $('#phoneNote');
  eq(getComputedStyle(note).display, 'none', 'hidden');
  html.classList.add('phone');
  try {
    const cs = getComputedStyle(note), r = note.getBoundingClientRect();
    eq(cs.display, 'flex'); eq(cs.position, 'fixed');
    ok(r.width >= innerWidth - 1 && r.height >= innerHeight - 1, 'covers the whole page');
    eq(cs.backgroundColor, 'rgb(253, 245, 230)', 'beige');
    const badge = note.querySelector('.badge'), logo = badge.querySelector('img');
    ok(logo && logo.getAttribute('src') === 'logo/circle-tensorosaurus-logo.svg', 'the circle logo (its own white circle)');
    const b = logo.getBoundingClientRect();
    eq(b.width, 196, '196 px');
    near(b.left + b.width / 2, innerWidth / 2, 1, 'in the middle');
    // the title on an arc around the circle's centre, above it: letter outlines, so it needs no font
    const arc = badge.querySelector('svg.arc'), tp = arc && arc.querySelector('path');
    ok(tp && !arc.querySelector('text'), 'the title as a path, no text');
    eq(getComputedStyle(tp).fill, 'rgb(255, 99, 71)', 'tomato');
    eq((tp.getAttribute('d').match(/M/g) || []).length, 18, 'its 13 letters (O, R twice and A have holes: 18 outlines)');
    const tb = tp.getBoundingClientRect();
    ok(tb.bottom <= b.top + b.height / 2 && tb.top < b.top, 'above the circle');
    near(tb.left + tb.width / 2, b.left + b.width / 2, 3, 'centred over it (the ink of T…S is not quite symmetric)');
    ok(tb.width > b.width && tb.width < b.width + 124, 'curving round it, no wider than the arc');
    ok(tb.top >= 0, 'not cut off at the top');
    eq([...note.querySelectorAll('p')].map(p => p.innerText).join(' '), 'Desktop-friendly only Open on your computer or laptop to start drawing');
    ok(!note.querySelector('button, a'), 'no way past it');
  } finally { html.classList.remove('phone'); }
});
