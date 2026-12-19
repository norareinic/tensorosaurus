'use strict';
/* ---------- ESLint for Tensorosaurus (tests/run.sh runs it: npx fetches ESLint, nothing is installed here) ----------
   The app's files are classic <script>s sharing one global scope. Each file gets as globals the top-level names the
   other files declare, read from the files themselves (with ESLint's own parser), so the list never goes stale:
   a name declared nowhere is no-undef, one declared in two files no-redeclare, a local hiding another file's name
   no-shadow, and assigning to another file's const or function no-global-assign. */
const fs = require('fs'), path = require('path');
const espree = require('module').createRequire(fs.realpathSync(process.argv[1]))('espree'); // ESLint's parser, from ESLint itself

/* the app's files in page order (index.html's <script src>), then raster.js, which render.js adds */
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const APP = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]).concat('rendering/raster.js');

/* top-level names of a script: let / var are 'writable', const and functions 'readonly' */
function topNames(src) {
  const out = {};
  for (const s of espree.parse(src, { ecmaVersion: 'latest', sourceType: 'script' }).body) {
    if (s.type === 'FunctionDeclaration') out[s.id.name] = 'readonly';
    if (s.type === 'VariableDeclaration') for (const d of s.declarations) out[d.id.name] = s.kind === 'const' ? 'readonly' : 'writable';
  }
  return out;
}
const declared = Object.fromEntries(APP.map(f => [f, topNames(fs.readFileSync(path.join(__dirname, f), 'utf8'))]));
// index.html's own inline script (looksLikePhone, for the phone notice)
const inline = topNames([...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n'));
// the tests' shared helpers; a test file sees these and its own names, not another test file's
const HELPERS = topNames(fs.readFileSync(path.join(__dirname, 'tests/helpers.js'), 'utf8'));
const others = file => Object.assign({}, inline, ...APP.filter(f => f !== file).map(f => declared[f]));

/* window properties a top-level name must not hide (history did); locals may use them */
const WINDOW_NAMES = ['history', 'name', 'status', 'top', 'parent', 'self', 'open', 'close', 'print', 'stop', 'find',
  'focus', 'blur', 'event', 'origin', 'length', 'location', 'screen', 'scroll', 'opener', 'closed', 'frames'];
const BROWSER = ['window', 'document', 'navigator', 'console', 'localStorage', 'getComputedStyle', 'matchMedia',
  'requestAnimationFrame', 'setTimeout', 'clearTimeout', 'Blob', 'File', 'FileReader', 'URL', 'Image', 'Event',
  'PointerEvent', 'MouseEvent', 'KeyboardEvent', 'WheelEvent', 'DOMParser', 'XMLSerializer', 'ClipboardItem',
  'CompressionStream', 'Response', 'TextEncoder', 'TextDecoder', 'fetch', 'btoa', 'atob', 'globalThis', 'ResizeObserver',
  'Node', 'DataTransfer', 'URLSearchParams', 'createImageBitmap', 'FontFace', 'innerWidth', 'innerHeight'];
const NODE = ['require', 'module', 'process', '__dirname', 'console', 'globalThis', 'Blob'];
const asGlobals = (names, kind = 'readonly') => Object.fromEntries(names.map(n => [n, kind]));

const RULES = {
  'no-undef': 'error',
  'no-redeclare': ['error', { builtinGlobals: true }],
  'no-shadow': ['error', { builtinGlobals: true, allow: WINDOW_NAMES }],
  'no-global-assign': 'error',
  'no-unused-vars': ['error', { vars: 'local', args: 'none', caughtErrors: 'none' }]
};

module.exports = [
  { ignores: ['fonts/**', 'logo/**', 'css/**'] },
  ...APP.map(f => ({
    files: [f],
    languageOptions: { sourceType: 'script', globals: { ...asGlobals(BROWSER), ...asGlobals(WINDOW_NAMES, 'writable'), ...others(f) } },
    rules: RULES
  })),
  ...[[['tests/**/*.js'], ['tests/helpers.js'], HELPERS], [['tests/helpers.js'], [], {}]].map(([files, ignores, shared]) => ({
    files, ignores,
    languageOptions: { sourceType: 'script', globals: { ...asGlobals(BROWSER), ...asGlobals(WINDOW_NAMES, 'writable'), ...others(null), ...shared } },
    rules: RULES
  })),
  {
    files: ['rendering/render.js', 'eslint.config.js'],
    languageOptions: { sourceType: 'commonjs', globals: asGlobals(NODE) },
    rules: RULES
  }
];
