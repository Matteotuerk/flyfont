// Font Info › Masters › Duplicate Selected: alle gewählten Master, gleicher Name (Handbuch); interner Schlüssel bleibt eindeutig
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  const M = () => p.evaluate(() => window.__ff.app.font.project.masters.map((m) => m.name + '=' + (m.label || m.name)));
  const m0 = await M(); console.log('Master:', m0.join(' | '));
  await p.evaluate(() => window.__ff.runCmd('fontInfo')); await sleep(300); await p.click('[data-page="masters"]'); await sleep(150);
  // zwei Master wählen (Klick + Strg-Klick)
  await p.click('.fiSideList [data-sel-m="0"]'); await sleep(80);
  await p.keyboard.down('Control'); await p.click('.fiSideList [data-sel-m="2"]'); await p.keyboard.up('Control'); await sleep(80);
  await p.click('[data-add-m-menu]'); await sleep(80); await p.click('.fiMenu [data-dup-m]'); await sleep(200);
  const m1 = await M(); console.log('danach:', m1.join(' | '));
  const lab = m1.map((x) => x.split('=')[1]), keys = m1.map((x) => x.split('=')[0]);
  ok(m1.length === m0.length + 2, 'beide gewählten Master dupliziert (' + m0.length + ' → ' + m1.length + ')');
  ok(lab.filter((x) => x === 'Light').length === 2 && lab.filter((x) => x === 'Bold').length === 2, 'Duplikate tragen denselben Namen');
  ok(new Set(keys).size === keys.length, 'interne Schlüssel bleiben eindeutig');
  const side = await p.evaluate(() => [...document.querySelectorAll('.fiSideList [data-sel-m] b')].map((x) => x.textContent));
  ok(side.filter((x) => x === 'Light').length === 2, 'Masterliste zeigt zweimal „Light“ (' + side.join(', ') + ')');
  const dupKey = keys.find((k) => /#/.test(k)); 
  ok(await p.evaluate((k) => { const g = window.__ff.app.font.glyph('A'); return !!g.layers[k] && g.layers[k].paths.length === g.layers.Light.paths.length; }, dupKey), 'Duplikat hat die Ebenen des Originals');
  // Umbenennen auf einen bestehenden Namen: nur der angezeigte Name
  const idx = keys.indexOf(dupKey);
  await p.click('.fiSideList [data-sel-m="' + idx + '"]'); await sleep(100);
  await p.evaluate(() => { const i = document.querySelector('.fiMain input[data-f="name"]'); i.value = 'Regular'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(120);
  ok(await p.evaluate((k) => { const m = window.__ff.app.font.project.masters.find((x) => x.name === k); return m && m.label === 'Regular'; }, dupKey), 'Umbenennen ändert den angezeigten Namen');
  await p.evaluate(() => { const i = document.querySelector('.fiMain input[data-f="name"]'); i.value = 'Light Neu'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(120);
  ok(await p.evaluate(() => window.__ff.app.font.project.masters.some((x) => x.name === 'Light Neu' && !x.label) && !!window.__ff.app.font.glyph('A').layers['Light Neu']), 'eindeutiger neuer Name wird wieder zum Schlüssel, Ebenen folgen');
  await p.evaluate(() => { const i = document.querySelector('.fiMain input[data-f="name"]'); i.value = 'Light'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(120);
  await p.click('.shClose'); await sleep(150);
  // .glyphs: gleiche Namen, wieder einlesen
  const txt = await p.evaluate(() => window.__ff.glyphsText());
  const names = [...txt.slice(txt.indexOf('fontMaster = ('), txt.indexOf('glyphs = (')).matchAll(/\nname = ("?)([^;\n]+)\1;/g)].map((x) => x[2]);
  ok(names.filter((x) => x === 'Light').length === 2 && names.filter((x) => x === 'Bold').length === 2, '.glyphs schreibt die Master-Namen doppelt (' + names.join(', ') + ')');
  await p.evaluate((t) => window.__ff.openText(t, 'U2.glyphs'), txt); await sleep(300);
  const m2 = await M();
  ok(m2.length === m1.length && m2.map((x) => x.split('=')[1]).filter((x) => x === 'Light').length === 2, 'wieder eingelesen: Namen gleich (' + m2.join(' | ') + ')');
  // Anzeige: Masterleiste und Ebenen-Palette zeigen den Namen
  await p.evaluate(() => { window.__ff.openEdit('A'); window.__ff.app.settings.sidebar = true; window.__ff.changed('font'); }); await sleep(250);
  const ly = await p.evaluate(() => [...document.querySelectorAll('#sidebar .lyMaster .lyN')].map((x) => x.textContent));
  ok(ly.filter((x) => x === 'Light').length === 2 && !ly.some((x) => /#/.test(x)), 'Ebenen-Palette: Namen ohne interne Kennung (' + ly.join(', ') + ')');
  const tips = await p.evaluate(() => [...document.querySelectorAll('.mBtn')].map((x) => x.title).join(' | '));
  ok(!/#/.test(tips), 'Master-Symbole: Tooltips ohne interne Kennung');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
