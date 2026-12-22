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
  // Komponente doppelklicken: Grundglyphe in dieselbe Zeile links, aktiv
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.openEdit(['Adieresis'], true); window.__ff.setTool('select'); }); await sleep(200);
  const cp = await p.evaluate(() => { const a = window.__ff.app; const P = a.font.layer('A', a.master).paths[0].pts; const q = [0, 1, 2].map((i) => P[i].a); return window.__ff.screenOf([(q[0][0] + q[1][0] + q[2][0]) / 3, (q[0][1] + q[1][1] + q[2][1]) / 3]); });
  await p.mouse.click(cp[0], cp[1], { count: 2 }); await sleep(250);
  const tx = await p.evaluate(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; return { text: t.text.join(' '), act: t.text[t.active], n: window.__ff.app.tabs.length }; });
  ok(tx.text === 'A Adieresis' && tx.act === 'A', 'Doppelklick auf Komponente: „A“ links daneben in derselben Zeile, aktiv (' + JSON.stringify(tx) + ')');
  // Ebenen: Griff macht die Liste auch größer, Sicherung per Doppelklick in der Zeile umbenennen
  await p.evaluate(() => { const f = window.__ff.app.font; const g = f.glyph('A'); g.layers['~bk'] = JSON.parse(JSON.stringify(g.layers[window.__ff.app.master])); g.layers['~bk'].meta = { kind: 'backup', master: window.__ff.app.master, name: 'Backup' }; f.rev++; window.__ff.openEdit(['A'], true); window.__ff.changed('font'); }); await sleep(250);
  const gr = await p.$('[data-lygrip]'); const gb = await gr.boundingBox(); const lh0 = await p.evaluate(() => document.querySelector('.lyList').getBoundingClientRect().height);
  await p.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2); await p.mouse.down(); await p.mouse.move(gb.x + gb.width / 2, gb.y + 80, { steps: 5 }); await p.mouse.up(); await sleep(150);
  const lh1 = await p.evaluate(() => document.querySelector('.lyList').getBoundingClientRect().height); ok(lh1 > lh0 + 40, 'Ebenenliste größer ziehbar (' + Math.round(lh0) + ' → ' + Math.round(lh1) + ')');
  ok(await p.evaluate(() => { const b = document.querySelector('.lyBtns'); const g = b.querySelector('.lyGrip'), f = b.querySelector('.lyFilt'), m = b.querySelector('[data-lyact="menu"]'); return g.getBoundingClientRect().left < f.getBoundingClientRect().left && f.getBoundingClientRect().left < m.getBoundingClientRect().left; }), 'Knopfzeile: Griff mittig, Filter links vom Aktionsmenü ganz rechts');
  const br = await p.evaluate(() => { const r = document.querySelector('[data-lkey="~bk"] .lyN').getBoundingClientRect(); return [r.left + 5, r.top + r.height / 2]; });
  await p.mouse.click(br[0], br[1], { count: 2 }); await sleep(150);
  ok(await p.evaluate(() => !!document.querySelector('.lyNameEd') && !(document.querySelector('#dialog') && !document.querySelector('#dialog').hidden)), 'Doppelklick auf Sicherung: Namensfeld in der Zeile, kein Dialog');
  await p.keyboard.type('Probe'); await p.keyboard.press('Enter'); await sleep(200);
  ok(await p.evaluate(() => Object.values(window.__ff.app.font.glyph('A').layers).some((L) => L.meta && L.meta.name === 'BackupProbe' || (L.meta && /Probe/.test(L.meta.name || '')))), 'Name übernommen');
  // Anker-Kontextmenü ohne Pfadbefehle
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('a:0'); window.__ff.changed('sel'); }); await sleep(100);
  const ap = await p.evaluate(() => { const a = window.__ff.app; const an = a.font.layer('A', a.master).anchors[0]; return window.__ff.screenOf([an.x, an.y]); }); await p.mouse.click(ap[0], ap[1], { button: 'right' }); await sleep(150);
  const am = await p.evaluate(() => document.querySelector('#ctxMenu').textContent); ok(/Rename Anchor/.test(am) && !/Reverse Contours/.test(am), 'Anker-Kontextmenü: Rename Anchor, keine Pfad-Befehle (' + am.slice(0, 300) + ')');
  await p.keyboard.press('Escape');
  // Add Brush auch an geschlossenen Pfaden
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('n:0:0'); a.sel.add('n:0:1'); window.__ff.changed('sel'); }); await sleep(100);
  const np = await p.evaluate(() => { const a = window.__ff.app; return window.__ff.screenOf(a.font.layer('A', a.master).paths[0].pts[0].a); }); await p.mouse.click(np[0], np[1], { button: 'right' }); await sleep(150);
  ok(await p.evaluate(() => /Add Brush/.test(document.querySelector('#ctxMenu').textContent)), 'Punkt-Menü: Add Brush (auch geschlossener Pfad)'); await p.keyboard.press('Escape');
  // Kerning-Fenster: Spaltenköpfe sortieren, Show All Glyphs im Aktionsmenü
  await p.evaluate(() => { const f = window.__ff.app.font; f.project.kerning = [{ left: 'A', right: 'a', value: -30, mv: Object.fromEntries(f.masters.map((m) => [m, -30])) }, { left: 'A', right: 'n', value: 10, mv: Object.fromEntries(f.masters.map((m) => [m, 10])) }, { left: 'a', right: 'h', value: -50, mv: Object.fromEntries(f.masters.map((m) => [m, -50])) }]; f.rev++; window.__ff.runCmd('kerning'); window.__ff.changed('font'); }); await sleep(250);
  const order = () => p.evaluate(() => [...document.querySelectorAll('#kernFloat .kfR input[data-kv]')].map((i) => i.value).join(','));
  ok(await p.evaluate(() => [...document.querySelectorAll('#kernFloat .kfCols [data-ksort]')].map((b) => b.textContent.replace(/[▲▼ ]/g, '')).join(',') === 'Left,Right,Value'), 'Kerning-Fenster: Spaltenköpfe Left/Right/Value');
  await p.click('#kernFloat [data-ksort="value"]'); await sleep(120); const o1 = await order();
  await p.click('#kernFloat [data-ksort="value"]'); await sleep(120); const o2 = await order();
  ok(o1 !== o2 && o1.split(',').length === 3, 'Klick sortiert nach Wert, zweiter Klick kehrt um (' + o1 + ' / ' + o2 + ')');
  ok(await p.evaluate(() => { document.querySelector('#kernFloat .kfGear').click(); return !!document.querySelector('#kfMenu [data-g="showall"]'); }), 'Aktionsmenü enthält Show All Glyphs');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 400));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
