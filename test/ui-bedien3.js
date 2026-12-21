// Bedien-Abgleich Teil 3: Ebenen-Palette in der Übersicht, mehrere Formen gemeinsam ziehen, Master als Alternate, Create Composite alle Master (Strg+Alt+Umschalt+C)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  // Übersicht: Layers-Palette
  await p.evaluate(() => { window.__ff.app.settings.sidebar = true; window.__ff.app.fontSel = new Set(['a']); window.__ff.changed('sel'); }); await sleep(250);
  const ly = await p.evaluate(() => [...document.querySelectorAll('#sidebar [data-flkey]')].map((x) => x.dataset.flkey));
  ok(ly.length >= 4 && ly.includes('Light') && ly.includes('Bold'), 'Übersicht: Layers-Palette mit den Ebenen von a (' + ly.length + ')');
  await p.evaluate(() => document.querySelector('#sidebar [data-flkey="Bold"]').click()); await sleep(150);
  ok(await p.evaluate(() => window.__ff.app.master === 'Bold'), 'Klick auf Bold zeigt Bold im Raster');
  await p.evaluate(() => document.querySelector('#sidebar [data-fleye="Light"]').click()); await sleep(150);
  ok(await p.evaluate(() => window.__ff.app.font.glyph('a').layers.Light.visible === true), 'Auge schaltet Sichtbarkeit');
  // mehrere Formen ziehen
  await p.evaluate(() => { const f = window.__ff.app.font; const L = f.layer('A', 'Bold'); const sq = (x) => ({ closed: true, pts: [[x, 0], [x + 10, 0], [x + 10, 10], [x, 10]].map((v) => ({ a: v, l: v.slice(), r: v.slice(), smooth: false })) }); L.paths = [sq(0), sq(100), sq(200), sq(300)]; f.rev++; window.__ff.openEdit(['A'], true); window.__ff.changed('font'); }); await sleep(200);
  const mv = await p.evaluate(() => { const r = window.__ffShapes.moveShapes('p', [0, 1], 3); const L = window.__ff.app.font.layer('A', 'Bold'); return [r, L.paths.map((P) => P.pts[0].a[0]).join(',')]; });
  ok(mv[0] && mv[1] === '200,300,0,100', 'zwei gewählte Formen wandern gemeinsam ans Ende (' + mv[1] + ')');
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(100);
  ok(await p.evaluate(() => window.__ff.app.font.layer('A', 'Bold').paths.map((P) => P.pts[0].a[0]).join(',')) === '0,100,200,300', 'ein Strg+Z stellt die Reihenfolge wieder her');
  // Master als Alternate
  await p.evaluate(() => { const f = window.__ff.app.font; f.layer('A', 'Bold').paths = f.layer('A', 'Bold').paths.slice(0, 1); f.rev++; window.__ff.changed('font'); window.__ff.app.settings.sidebar = true; window.__ff.changed('view'); }); await sleep(200);
  const row = await p.evaluate(() => { const r = document.querySelector('#sidebar [data-lkey="Bold"]').getBoundingClientRect(); return [r.left + 20, r.top + r.height / 2]; });
  await p.mouse.click(row[0], row[1], { button: 'right' }); await sleep(150);
  const alt = await p.evaluate(() => { const it = [...document.querySelectorAll('#ctxMenu [data-i], #ctxMenu .mi, #ctxMenu button')].find((x) => x.textContent.trim() === 'Alternate'); return it ? { dis: it.classList.contains('dis') || it.disabled || it.getAttribute('aria-disabled') === 'true' } : null; });
  ok(alt && !alt.dis, 'Rechtsklick auf Master: „Alternate“ ist wählbar');
  await p.evaluate(() => [...document.querySelectorAll('#ctxMenu [data-i], #ctxMenu .mi, #ctxMenu button')].find((x) => x.textContent.trim() === 'Alternate').click()); await sleep(250);
  await p.evaluate(() => { const i = document.querySelector('#brMin') || document.querySelector('[data-brmin="0"]'); i.value = '150'; [...document.querySelectorAll('#dlgBtns button')].find((x) => x.textContent === 'Add').click(); }); await sleep(250);
  const ks = await p.evaluate(() => Object.entries(window.__ff.app.font.glyph('A').layers).filter(([k, L]) => L.meta && L.meta.kind === 'bracket' && L.meta.master === 'Bold').map(([k, L]) => k + ':' + L.paths.length));
  ok(ks.length === 1 && /:1$/.test(ks[0]), 'Master-Zeichnung wird Wechsel-Ebene ' + JSON.stringify(ks));
  // Create Composite alle Master
  await p.evaluate(() => { const f = window.__ff.app.font; for (const m of f.masters) { const L = f.layer('Adieresis', m); L.components = []; L.paths = []; } f.layer('Adieresis', 'Light').paths = [{ closed: true, pts: [[0, 0], [5, 0], [5, 5]].map((v) => ({ a: v, l: v.slice(), r: v.slice() })) }]; f.rev++; window.__ff.openEdit(['Adieresis'], true); window.__ff.changed('font'); }); await sleep(200);
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.down('Shift'); await p.keyboard.press('KeyC'); await p.keyboard.up('Shift'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(250);
  ok(await p.evaluate(() => { const f = window.__ff.app.font; return f.masters.every((m) => f.layer('Adieresis', m).components.length === 2); }), 'Strg+Alt+Umschalt+C baut die Komponenten in allen Mastern');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 400));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
