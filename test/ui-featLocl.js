// Bedien-Abgleich L074 (Localized Forms + Schrift/Sprache im Features-Menü) und L069 (Knopf zeigt die Tags)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  await F(() => { window.__ff.addGlyphsFrom('idotaccent i.ss01'); const f = window.__ff.app.font; f.project.autoFeatures = false;
    f.project.features = 'languagesystem DFLT dflt;\nlanguagesystem latn dflt;\nlanguagesystem latn TRK;\nfeature locl {\n  script latn;\n  language TRK exclude_dflt;\n  sub i by idotaccent;\n} locl;\nfeature ss01 {\n  sub i by i.ss01;\n} ss01;\n';
    window.__ff.openEdit(['i', 'n'], false); }); await sleep(200);
  await p.click('#btnFeatures'); await sleep(150);
  ok(await F(() => !!document.querySelector('#feaPop [data-fea="locl"]') && /Localized Forms/.test(document.querySelector('#feaPop').textContent)), 'Eintrag Localized Forms');
  const sys = await F(() => [...document.querySelectorAll('#feaSys option')].map((o) => o.value).join(','));
  ok(/latn\/TRK/.test(sys), 'Schrift/Sprache-Auswahl unten ' + sys);
  await p.click('#feaPop [data-fea="locl"]'); await sleep(100);
  const disp = () => F(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; return window.__ffx.FP.shape(t.text, t.fea, t.feaSys).map((g) => g.name).join(' '); });
  ok((await disp()) === 'i n', 'ohne Sprache: i bleibt (' + await disp() + ')');
  await F(() => { const s = document.getElementById('feaSys'); s.value = 'latn/TRK'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(100);
  ok((await disp()) === 'idotaccent n', 'latn/TRK: i → idotaccent (' + await disp() + ')');
  await p.click('#feaPop [data-fea="ss01"]'); await sleep(100);
  ok(await F(() => document.querySelector('#btnFeatures').textContent === 'locl ss01'), 'Knopf zeigt die Tags: ' + await F(() => document.querySelector('#btnFeatures').textContent));
  await p.keyboard.press('Escape'); await sleep(80); ok(await F(() => document.getElementById('feaPop').hidden), 'Esc schließt das Menü');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
