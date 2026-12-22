// Runde 4 (Bauteile): BT3-042 #exit/#entry-Basen, BT3-021 senkrecht spiegeln, BT3-049 Kontextmenü, BT3-063 Strg+Alt+I bei _part.
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => { const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } }); const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  const ev = (fn, ...a) => p.evaluate(fn, ...a);
  // Teile: _part.stem (100 breit, #exit bei 100), _part.arch (300 breit, #entry bei 0, #exit bei 300)
  await ev(() => { const a = window.__ff.app, f = a.font; const q = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] });
    for (const [n, w, an] of [['_part.stem', 100, [['#exit', 100, 0]]], ['_part.arch', 300, [['#entry', 0, 0], ['#exit', 300, 0]]]]) { const g = f.addGlyph(n); for (const m of f.masters) { const L = g.layers[m]; L.width = w; L.paths = [{ closed: true, pts: [q(0, 0), q(w, 0), q(w, 500), q(0, 500)] }]; L.anchors = an.map(([name, x, y]) => ({ name, x, y })); } }
    const g = f.addGlyph('n.test'); for (const m of f.masters) { const L = g.layers[m]; L.paths = []; L.components = [{ ref: '_part.stem', x: 0, y: 0 }, { ref: '_part.arch', x: 0, y: 0 }]; }
    window.__ff.changed('font'); window.__ff.openEdit(['n.test']); }); await sleep(250);
  await ev(() => window.__ff.runCmd('realignComps')); await sleep(200);
  let L = await ev(() => { const a = window.__ff.app; const L = a.font.layer('n.test', a.master); return { w: L.width, x: L.components.map((c) => c.x) }; });
  ok(L.x.join() === '0,100' && L.w === 400, 'n aus stem+arch: Bogen an #exit, Breite bis Bogenende (' + JSON.stringify(L) + ')');
  // zweite Bogen-Komponente wie Add Component (bei x=0 angehängt): rückt sofort an den #exit
  await ev(() => { const a = window.__ff.app; const L = a.font.layer('n.test', a.master); const before = JSON.parse(JSON.stringify(L)); L.components.push({ ref: '_part.arch', x: 0, y: 0 }); });
  await ev(() => window.__ff.runCmd('realignComps')); await sleep(200);
  L = await ev(() => { const a = window.__ff.app; const L = a.font.layer('n.test', a.master); return { w: L.width, x: L.components.map((c) => c.x) }; });
  ok(L.x.join() === '0,100,400' && L.w === 700, 'm: zweiter Bogen nach Realign an #exit, Breite 700 (' + JSON.stringify(L) + ')');
  // über Add Component (Dialog) in eine frische Glyphe
  await ev(() => { const a = window.__ff.app, f = a.font; const g = f.addGlyph('m.test'); for (const m of f.masters) { const L = g.layers[m]; L.paths = []; L.components = [{ ref: '_part.stem', x: 0, y: 0 }, { ref: '_part.arch', x: 100, y: 0 }]; L.width = 400; } window.__ff.changed('font'); window.__ff.openEdit(['m.test']); }); await sleep(250);
  await ev(() => { window.__ff.runCmd('addComponent'); }); await sleep(250);
  await p.type('#acSearch', '_part.arch'); await sleep(150); await p.keyboard.press('Enter'); await sleep(300);
  L = await ev(() => { const a = window.__ff.app; const L = a.font.layer('m.test', a.master); return { w: L.width, x: L.components.map((c) => c.x) }; });
  ok(L.x.join() === '0,100,400' && L.w === 700, 'Add Component: neue Basis sitzt sofort am #exit, Breite 700 (' + JSON.stringify(L) + ')');
  // BT3-021: Akzent senkrecht spiegeln – richtet sich sofort selbst neu aus (wie nach Realign)
  await ev(() => { const a = window.__ff.app; window.__ff.openEdit(['Adieresis']); a.sel.clear(); a.sel.add('k:1'); window.__ff.changed('sel'); }); await sleep(200);
  await ev(() => window.__ff.runCmd('flipV')); await sleep(250);
  const y1 = await ev(() => { const a = window.__ff.app; return a.font.layer('Adieresis', a.master).components.map((c) => c.x + ',' + c.y).join(' '); });
  ok(await ev(() => { const a = window.__ff.app; const c = a.font.layer('Adieresis', a.master).components[1]; return +c.sy === -1 || (c.transform && c.transform[3] < 0); }), 'Akzent ist gespiegelt');
  await ev(() => window.__ff.runCmd('realignComps')); await sleep(200);
  const y2 = await ev(() => { const a = window.__ff.app; return a.font.layer('Adieresis', a.master).components.map((c) => c.x + ',' + c.y).join(' '); });
  ok(y1 === y2, 'nach Flip Vertically sitzt der Akzent schon richtig (' + y1 + ' / nach Realign ' + y2 + ')');
  // BT3-049: Komponente gewählt, Glyphe hat auch Pfade → kein Reverse Contours im Kontextmenü
  await ev(() => { const a = window.__ff.app; window.__ff.openEdit(['Adieresis']); }); await sleep(250);
  await ev(() => { const a = window.__ff.app; const q = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); a.font.layer('Adieresis', a.master).paths.push({ closed: true, pts: [q(0, -200), q(50, -200), q(50, -150)] }); a.sel.clear(); a.sel.add('k:0'); window.__ff.changed('layer'); }); await sleep(150);
  const ks = await ev(() => { const a = window.__ff.app; const L = a.font.layer('Adieresis', a.master); const c = L.components[0]; return window.__ff.screenOf([c.x + 200, 300]); });
  await p.mouse.click(ks[0], ks[1], { button: 'right' }); await sleep(200);
  const menu = await ev(() => [...document.querySelectorAll('.ctxMenu button, #ctxMenu button, .ctxmenu button')].map((x) => x.textContent.trim()));
  ok(menu.some((t) => /Decompose|Component/.test(t)) && !menu.some((t) => /Reverse/.test(t)), 'Kontextmenü einer Komponente ohne Reverse Contours (' + menu.filter((t) => /Comp|Reverse/.test(t)).join(' | ') + ')');
  await p.keyboard.press('Escape'); await sleep(100);
  // BT3-063: neue _part.-Glyphe ohne Eigenschaft, Strg+Alt+I öffnet Smart Glyph Settings
  await ev(() => { const a = window.__ff.app, f = a.font; f.addGlyph('_part.neu'); window.__ff.changed('font'); window.__ff.openEdit(['_part.neu']); a.sel.clear(); }); await sleep(250);
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.press('i'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(300);
  ok(await ev(() => /Smart Glyph Settings|Properties/.test((document.getElementById('dialog') || document.body).innerText)), 'Strg+Alt+I bei _part.neu öffnet Smart Glyph Settings');
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.join('\n'));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0); })();
