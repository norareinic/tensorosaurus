'use strict';
/* ---------- Helpers: snapping and colours ---------- */

test('snapping goes to half-grid points (every 12 pt)', () => {
  eq(SNAP, GRID / 2);
  settings.snap = true;
  eq([5, 11, 13, 19, 27, 37, -7].map(snapV), [0, 12, 12, 24, 24, 36, -12]);
});

test('our yellow is #ffc400', () => {
  eq(GOLD, '#ffc400');
  ok(PALETTE.includes('#ffc400') && !PALETTE.includes('gold'), 'in the palette');
  const sw = $(`#newColor .sw[data-color="${GOLD}"]`);
  ok(sw, 'swatch for new tensors');
  eq(css(sw, 'background-color'), 'rgb(255, 196, 0)');
  eq(netOptions('ttn').fill, GOLD, 'TTN uses it');
});

test('hex colours are read in any usual form, and go to hue / saturation / brightness and back', () => {
  eq(parseHex('#7B68EE'), '#7b68ee'); eq(parseHex('abc'), '#aabbcc'); eq(parseHex('#12345'), null); eq(parseHex('red'), null);
  eq(hsvToHex(...hexToHsv('#7b68ee')), '#7b68ee', 'hex to hsv and back');
  eq(hsvToHex(120, 1, 1), '#00ff00');
});
