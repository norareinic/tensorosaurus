"""Makes fonts/cm.js, the Computer Modern faces of Tensorosaurus, from the BaKoMa TrueType fonts that matplotlib ships
(needed only to change the fonts: python3 fonts/cm.py, with matplotlib and fontTools installed).

Those fonts keep TeX's layout: letters, Greek and symbols in four files, in places of their own. Here they become two
Unicode fonts: upright (cmr10) and math italic (cmmi10 letters; digits, signs and capital Greek upright, as TeX sets
formulas). As there, a letter that leans past its width is wider by its italic correction; a subscript goes back by it
(CM_LEAN, by character, in em)."""
import base64, io, json, logging, os
import matplotlib
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

logging.disable(logging.ERROR)  # the old fonts' dates
HERE, EM = os.path.dirname(os.path.abspath(__file__)), 2048
SIZE = 1.15  # larger than TeX's, to look as large as DejaVu Sans at one size: capitals 8 % higher, an x 9 % lower
TTF = os.path.join(matplotlib.get_data_path(), 'fonts', 'ttf')
R, M, S, X = (TTFont(os.path.join(TTF, n + '.ttf')) for n in ('cmr10', 'cmmi10', 'cmsy10', 'cmex10'))

LATIN = {c: c for c in 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'}
LATIN.update({'ı': 'dotlessi', 'ȷ': 'dotlessj'})
CAPITAL_GREEK = dict(zip('ΓΔΘΛΞΠΣΥΦΨΩ', 'Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega'.split()))
# cmmi10 calls TeX's \varepsilon epsilon and its \epsilon epsilon1, and \varphi phi1
GREEK = dict(zip('αβγδϵεζηθϑικλμνξπϖρϱσςτυϕφχψω', (
    'alpha beta gamma delta epsilon1 epsilon zeta eta theta theta1 iota kappa lambda mu nu xi pi pi1 rho rho1 sigma '
    'sigma1 tau upsilon phi phi1 chi psi omega').split()))
GREEK.update({'µ': 'mu', 'ℓ': 'lscript', '∂': 'partialdiff', '℘': 'weierstrass'})
SIGNS = dict(zip('0123456789', 'zero one two three four five six seven eight nine'.split()))
SIGNS.update(dict(zip('!”"#$%&’\'()*+,-./:;=?@[]‘“–—¡¿ßæœøÆŒØ^~', (
    'exclam quotedblright quotedblright numbersign dollar percent ampersand quoteright quoteright parenleft parenright '
    'asterisk plus comma hyphen period slash colon semicolon equal question at bracketleft bracketright quoteleft '
    'quotedblleft endash emdash exclamdown questiondown germandbls ae oe oslash AE OE Oslash circumflex tilde').split())))
SYMBOLS = dict(zip('−·⋅×∗÷⋄±∓⊕⊖⊗⊘⊙∘•≍≡⊆⊇≤≥⪯⪰∼≈⊂⊃≪≫≺≻←→↑↓↔↗↘≃⇐⇒⇑⇓⇔↖↙∝∞∈∋△▽↦∀∃¬∅ℜℑ⊤⊥ℵ∪∩⊎∧∨⊢⊣⌊⌋⌈⌉{}⟨⟩|∥↕⇕\\≀√∐∇∫⊔⊓⊑⊒§†‡¶♣♢♡♠', (
    'minus periodcentered periodcentered multiply asteriskmath divide diamondmath plusminus minusplus circleplus '
    'circleminus circlemultiply circledivide circledot openbullet bullet equivasymptotic equivalence reflexsubset '
    'reflexsuperset lessequal greaterequal precedesequal followsequal similar approxequal propersubset propersuperset '
    'lessmuch greatermuch precedes follows arrowleft arrowright arrowup arrowdown arrowboth arrownortheast '
    'arrowsoutheast similarequal arrowdblleft arrowdblright arrowdblup arrowdbldown arrowdblboth arrownorthwest '
    'arrowsouthwest proportional infinity element owner triangle triangleinv mapsto universal existential logicalnot '
    'emptyset Rfractur Ifractur latticetop perpendicular aleph union intersection unionmulti logicaland logicalor '
    'turnstileleft turnstileright floorleft floorright ceilingleft ceilingright braceleft braceright angbracketleft '
    'angbracketright bar bardbl arrowbothv arrowdblbothv backslash wreathproduct radical coproduct nabla integral '
    'unionsq intersectionsq subsetsqequal supersetsqequal section dagger daggerdbl paragraph club diamond heart '
    'spade').split()))


def lean(font, name):
    """TeX's italic correction (em), read off the outline: what reaches past the letter's width, and its side bearing"""
    over = (font['glyf'][name].xMax - font['hmtx'][name][0]) / EM + 0.036
    return over if over > 0.01 else 0


def build(italic):
    chars, leans = {}, {}  # character -> ([(font, glyph name, scale, dx, dy)], advance in em)
    adv = lambda f, n: f['hmtx'][n][0] / EM

    def put(table, font, leaning=False):
        for c, n in table.items():
            ic = lean(font, n) if leaning else 0
            if ic:
                leans[c] = round(ic * SIZE, 3)
            chars[c] = ([(font, n, 1, 0, 0)], adv(font, n) + ic)

    put(SYMBOLS, S)
    put(SIGNS, R)
    put({'<': 'less', '>': 'greater'}, M)
    put(CAPITAL_GREEK, R)
    put(GREEK, M, True)
    put(LATIN, M if italic else R, italic)
    for c, n in (('∑', 'summationtext'), ('∏', 'producttext')):  # cmex10 hangs them under the line: middle on the axis
        g = X['glyf'][n]
        chars[c] = ([(X, n, 1, 0, 0.25 - (g.yMax + g.yMin) / 2 / EM)], adv(X, n))
    chars[' '] = chars['\u00a0'] = ([], 1 / 3)
    step = adv(R, 'period') + 1 / 6
    chars['…'] = ([(R, 'period', 1, i * step, 0) for i in range(3)], 2 * step + adv(R, 'period'))
    chars['ħ'] = (chars['h'][0] + [(R, 'macron', 1, 0, 0)], chars['h'][1])  # as plain TeX's \hbar
    chars['_'] = ([(R, 'endash', 0.8, 0.02, -0.28)], 0.44)
    chars['′'] = ([(S, 'prime', 0.7, 0.02, 0.36)], 0.24)  # as the superscript it is in TeX
    if italic:  # a formula's minus and prime
        chars['-'], chars["'"] = chars['−'], chars['′']

    glyphs, widths, cmap = {'.notdef': TTGlyphPen(None).glyph()}, {'.notdef': EM // 2}, {}
    for c, (parts, w) in sorted(chars.items()):
        pen, name = TTGlyphPen(None), f'u{ord(c):04X}'
        for f, n, k, dx, dy in parts:
            f.getGlyphSet()[n].draw(TransformPen(pen, (k * SIZE, 0, 0, k * SIZE, dx * SIZE * EM, dy * SIZE * EM)))
        glyphs[name], widths[name], cmap[ord(c)] = pen.glyph(), round(w * SIZE * EM), name
    fb = FontBuilder(EM, isTTF=True)
    fb.setupGlyphOrder(list(glyphs))
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics({n: (w, getattr(glyphs[n], 'xMin', 0)) for n, w in widths.items()})
    up, down = round(0.928 * EM), round(0.236 * EM)  # DejaVu Sans's line, so a text's box does not depend on its font
    fb.setupHorizontalHeader(ascent=up, descent=-down)
    fb.setupNameTable({'copyright': 'Copyright (C) 1994, 1995, Basil K. Malyshev. All Rights Reserved. Modified: see LICENSE-CM',
                       'familyName': 'Tensorosaurus CM', 'styleName': 'Italic' if italic else 'Regular'})
    fb.setupOS2(sTypoAscender=up, sTypoDescender=-down, usWinAscent=up, usWinDescent=down, sCapHeight=round(0.683 * SIZE * EM), sxHeight=round(0.431 * SIZE * EM))
    fb.setupPost(keepGlyphNames=False, italicAngle=-14 if italic else 0)
    out = io.BytesIO()
    fb.save(out)
    return out.getvalue(), leans


faces = [build(False), build(True)]
licence = open(os.path.join(HERE, 'LICENSE-CM'), encoding='utf8').read().strip()
with open(os.path.join(HERE, 'cm.js'), 'w', encoding='utf8') as f:
    f.write("'use strict';\n/* ---------- The Computer Modern faces, upright and math italic (made by fonts/cm.py; a script, so that they load\n"
            '   from file:// too) ----------\n' + '\n'.join(('   ' + s).rstrip() for s in licence.split('\n')) + ' */\n')
    f.write('const CM_FONTS = [\n' + ',\n'.join(f"  '{base64.b64encode(b).decode()}'" for b, _ in faces) + '\n];\n')
    f.write('/* how far letters lean past their width, in em: a subscript goes back by it */\n')
    f.write('const CM_LEAN = [\n' + ',\n'.join('  ' + json.dumps(k, ensure_ascii=False) for _, k in faces) + '\n];\n')
print([len(b) for b, _ in faces], 'bytes;', os.path.getsize(os.path.join(HERE, 'cm.js')), 'as a script')
