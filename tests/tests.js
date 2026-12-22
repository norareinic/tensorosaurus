'use strict';
/* ---------- Tensorosaurus tests: the runner ----------
   Runs inside the real page: open index.html?test, or run tests/run.sh. index.html?test=canvas (tests/run.sh canvas)
   runs only the tests whose file or name contains "canvas".
   The test files follow the app's folders: a test goes with the file whose code it checks, also when it gets there by
   clicking buttons; integration/ is for what several layers do together. A new file goes into FILES.
   Every test starts from an empty drawing with default settings and view (reset in helpers.js). Downloads, toasts, the
   system's clipboard and saving are caught instead of happening, and localStorage is restored at the end. */

(() => {
  const FILES = [
    'index', 'css/style',
    'base/util', 'base/shapes',
    'model/doc', 'model/legs/geometry', 'model/legs/ends', 'model/legs/join', 'model/legs/style', 'model/lines',
    'model/boxes', 'model/history', 'model/model', 'model/transform', 'model/presets',
    'layout/boxfit', 'layout/level', 'layout/align',
    'output/text', 'output/scene', 'output/export', 'rendering/raster',
    'ui/snapping/snap', 'ui/snapping/legdrag', 'ui/canvas', 'ui/panels', 'ui/main',
    'integration/files', 'integration/objects'
  ].map(f => `tests/${f}.test.js`);

  /* load the scripts one after the other; a file that is missing, broken or empty is a failure, not skipped */
  const broken = [];
  const load = src => new Promise(done => {
    const s = document.createElement('script');
    const onError = e => broken.push({ file: src, name: 'loads', msg: e.message });
    const end = () => { window.removeEventListener('error', onError); done(); };
    window.addEventListener('error', onError);
    s.src = src; s.onload = end;
    s.onerror = () => { broken.push({ file: src, name: 'loads', msg: 'file not found' }); end(); };
    document.body.appendChild(s);
  });

  async function run() {
    await load('tests/helpers.js');
    for (const f of FILES) {
      const n = tests.length, b = broken.length;
      await load(f);
      if (tests.length === n && broken.length === b) broken.push({ file: f, name: 'loads', msg: 'no tests in it' });
    }
    const part = (new URLSearchParams(location.search).get('test') || '').toLowerCase();
    const picked = tests.filter(t => (t.file + ' ' + t.name).toLowerCase().includes(part));

    // the page loads a font when it first draws with it: all of them now, so text measures the same in any order
    await Promise.all([...document.fonts].map(f => f.load().catch(() => {}))); // a font that cannot load: the fallback

    const backup = STORED.map(k => [k, localStorage.getItem(k)]), v0 = { ...view };
    const saved = { downloadBlob, toast, autosave, saveSettings, saveViewSoon };
    window.downloadBlob = (blob, name) => downloads.push({ blob, name });
    window.toast = msg => toasts.push(msg);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { write: async items => { copied.push(...items); }, writeText: async s => { copied.push(s); } } });
    window.autosave = window.saveSettings = window.saveViewSoon = () => {};

    const results = broken.slice();
    for (const t of picked) {
      let msg = null, skipped = false;
      try { reset(); await t.fn(); } catch (e) {
        skipped = e instanceof Skip;
        msg = skipped || e instanceof Fail ? e.message : (e && e.stack) || String(e);
      }
      results.push({ file: t.file, name: t.name, msg, skipped });
    }
    if (!picked.length) results.push({ file: 'tests', name: `"${part}"`, msg: 'no test has this in its file or name' });

    reset();
    Object.assign(view, v0); applyView();
    for (const [k, v] of backup) { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); }
    Object.assign(window, saved); delete navigator.clipboard; // the browser's own again
    report(results);
  }

  /* run.sh reads #testSummary and its last line. Skipped tests are listed with the reason and counted apart */
  function report(results) {
    const skipped = results.filter(r => r.skipped), failed = results.filter(r => r.msg != null && !r.skipped), lines = [];
    results.forEach((r, i) => {
      if (!i || r.file !== results[i - 1].file) lines.push('', r.file);
      lines.push((r.msg == null ? 'ok   ' : r.skipped ? 'skip ' : 'FAIL ') + r.name + (r.msg == null ? '' : '\n       ' + r.msg));
    });
    const n = results.length - skipped.length;
    const summary = (failed.length ? `FAILED ${failed.length} of ${n}` : `PASSED all ${n}`) + (skipped.length ? `, skipped ${skipped.length}` : '');
    lines.push('', summary);
    document.title = summary + ' · Tensorosaurus tests';
    failed.forEach(r => console.error('FAIL', r.file, r.name, r.msg));
    console.log(summary);

    const box = document.createElement('div');
    box.id = 'testReport';
    box.setAttribute('style', 'position:fixed;right:12px;top:64px;z-index:100;width:440px;max-height:80vh;overflow:auto;background:#fff;border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.25);font:12px/1.5 var(--ui);padding:12px 14px');
    box.innerHTML = `<div style="font:bold 20px var(--head);letter-spacing:.04em;color:${failed.length ? TOMATO : OLIVE};padding-top:3px">${summary.toUpperCase()}</div>
      <button style="position:absolute;right:10px;top:10px" onclick="this.parentElement.remove()">Close</button>
      <pre id="testSummary" style="white-space:pre-wrap;margin:8px 0 0">${escXML(lines.join('\n').trim())}</pre>`;
    document.body.appendChild(box);
    document.body.dataset.tests = failed.length ? 'failed' : 'passed';
  }

  run().catch(e => report([...broken, { file: 'tests/tests.js', name: 'runs', msg: (e && e.stack) || String(e) }]));
})();
