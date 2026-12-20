// File › New from Glyph Sets: Schrift-Kacheln, Regionen, Akzente aus Komponenten
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  await F(() => { window.__ff.runCmd('newFromSets'); }); await sleep(200);
  ok(await F(() => document.querySelectorAll('.nfsTile').length >= 6 && document.querySelector('.nfsTile.on').dataset.script === 'latin'), 'Kacheln, Latin gewählt');
  ok(await F(() => document.querySelectorAll('[data-reg^="latin:"]').length === 12), '12 Latin-Regionen');
  await p.click('[data-script="cyrillic"]'); await sleep(60);
  ok(await F(() => document.querySelectorAll('[data-reg^="cyrillic:"]').length === 4), 'Cyrillic dazu: Regionen erscheinen');
  await p.click('[data-reg="latin:esperanto"]'); await sleep(60);
  await F(() => { document.querySelector('#nfsQ').value = 'gre'; document.querySelector('#nfsQ').dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(60);
  ok(await F(() => document.querySelectorAll('.nfsTile').length === 1), 'Suche filtert Kacheln');
  await F(() => { document.querySelector('#nfsFam').value = 'Testa'; }); await sleep(30);
  await p.screenshot({ path: '/tmp/ffshots/newfont.png' });
  await F(() => [...document.querySelectorAll('#dlgBtns button')].find((x) => x.textContent === 'Create Document').click()); await sleep(400);
  ok(await F(() => { const f = window.__ff.app.font; return f.project.familyName === 'Testa' || /Testa/.test(JSON.stringify(f.project).slice(0, 400)); }), 'Neue Schrift „Testa“');
  ok(await F(() => { const f = window.__ff.app.font; const g = f.glyph('ccircumflex'), e = f.glyph('Zhe-cy') || f.glyph('Zhecyr') || f.glyphs.find((x) => x.unicode === 0x416); return g && e && f.glyph('acutecomb') && f.layer('aacute', f.masters[0]).components.length === 2; }), 'Esperanto ĉ, Kyrillisch Ж, Akzente aus Komponenten + Marken');
  ok(!errs.length, 'keine Seitenfehler' + (errs.length ? ': ' + errs[0] : ''));
  await b.close(); process.exit(fails ? 1 : 0);
})();
