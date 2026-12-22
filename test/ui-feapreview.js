// Features-Knopf in der Edit-Ansicht: Features auf die Textzeile anwenden
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  await F(() => { window.__ff.addGlyphsFrom('a.ss01 f_i e.sc'); const f = window.__ff.app.font; f.project.features = 'feature calt {\n  sub e\' [a a.ss01] by e.sc;\n} calt;\n'; window.__ff.openEdit(['f', 'i', 'a', 'e', 'a'], false); }); await sleep(200);
  ok(await F(() => !!document.querySelector('#btnFeatures')), 'Knopf „Features“ unten links');
  await p.click('#btnFeatures'); await sleep(100);
  const tags = await F(() => [...document.querySelectorAll('#feaPop [data-fea]')].map((x) => x.dataset.fea).join(','));
  ok(/liga/.test(tags) && /ss01/.test(tags) && /calt/.test(tags), 'Liste zeigt liga, ss01, calt (' + tags + ')');
  await p.click('#feaPop [data-fea="ss01"]'); await sleep(100);
  ok(await F(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; t.active = 2; return window.__ffx.FP && t.fea.join() === 'ss01'; }), 'ss01 eingeschaltet');
  const disp = () => F(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; const m = window.__ffx.FP.shape(t.text, t.fea); return m.map((g) => g.name).join(' '); });
  ok((await disp()) === 'f i a.ss01 e a.ss01', 'ss01: a → a.ss01 (' + await disp() + ')');
  await p.click('#feaPop [data-fea="liga"]'); await p.click('#feaPop [data-fea="calt"]'); await sleep(100);
  ok((await disp()) === 'f_i a.ss01 e.sc a.ss01', 'liga + calt: f_i, e vor a → e.sc (' + await disp() + ')');
  await sleep(100); await p.screenshot({ path: '/tmp/ffshots/feapreview.png' });
  ok(await F(() => document.querySelector('#btnFeatures').textContent === 'calt liga ss01'), 'Knopf zeigt die Tags (Glyphs 4)');
  await p.click('#feaPop [data-fea=""]'); await sleep(80);
  ok(await F(() => (window.__ff.app.tabs[window.__ff.app.tab].fea || []).length === 0), 'Default schaltet alle aus');
  ok(!errs.length, 'keine Seitenfehler' + (errs.length ? ': ' + errs[0] : ''));
  await b.close(); process.exit(fails ? 1 : 0);
})();
