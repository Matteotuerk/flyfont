// Bedien-Abgleich Runde 3 (Bauteile): Decompose, Reset Anchors, Enable Automatic Alignment, B/H gedreht, verschachtelte Anker, Platzhalter
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => { const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } }); const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  const ev = (fn, ...a) => p.evaluate(fn, ...a);
  // Testglyphen: nest = Komponente Adieresis (die selbst A + dieresis enthält) + eigener Anker fehlt
  await ev(() => { const a = window.__ff.app, f = a.font; for (const n of ['nest', 'X2']) if (!f.glyph(n)) f.addGlyph(n); for (const m of f.masters) { f.layer('nest', m).components = [{ ref: 'Adieresis', x: 0, y: 0 }]; f.layer('nest', m).paths = []; f.layer('nest', m).anchors = []; } f.reindex(); f.rev++; window.__ff.changed('font'); });
  // BT3-050: Kontextmenü-Decompose: verschachtelte bleiben Komponenten
  await ev(() => { window.__ff.openEdit(['nest']); window.__ff.setTool('select'); const a = window.__ff.app; a.sel.clear(); a.sel.add('k:0'); window.__ff.runCmd('decomposeSel'); }); await sleep(200);
  let L = await ev(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('nest', a.master))); });
  ok(L.components.map((c) => c.ref).join() === 'A,dieresis' && L.paths.length === 0, 'Decompose (Kontext): A und dieresis bleiben Komponenten (' + L.components.map((c) => c.ref + '@' + c.x).join(' ') + ', Pfade ' + L.paths.length + ')');
  await ev(() => window.__ff.runCmd('undo')); await sleep(100);
  // BT3-051: Glyph › Decompose: alles zu Pfaden + Anker
  await ev(() => { const a = window.__ff.app; a.sel.clear(); window.__ff.runCmd('decompose'); }); await sleep(200);
  L = await ev(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('nest', a.master))); });
  ok(L.components.length === 0 && L.paths.length >= 3, 'Decompose (Menü): alle Komponenten samt verschachtelten zu Pfaden (' + L.paths.length + ')');
  ok(L.anchors.some((x) => x.name === 'top') && L.anchors.some((x) => x.name === 'bottom'), 'Anker übernommen: ' + L.anchors.map((x) => x.name).join(','));
  ok(!L.anchors.some((x) => x.name[0] === '_'), 'keine _-Anker der Akzente');
  await ev(() => window.__ff.runCmd('undo')); await sleep(100);
  // BT3-043: verschachtelte Ankerweitergabe – Akzent auf einem Komposit, dessen Basis selbst ein Komposit ist
  const r43 = await ev(() => { const a = window.__ff.app, f = a.font; for (const m of f.masters) { const L = f.layer('X2', m); L.paths = []; L.anchors = []; L.components = [{ ref: 'nest', x: 0, y: 0 }, { ref: 'dieresis', x: 0, y: 0 }]; } window.__ff.openEdit(['X2']); window.__ff.runCmd('realignComps');
    const L = f.layer('X2', a.master); const top = f.layer('A', a.master).anchors.find((x) => x.name === 'top'); return [L.components[1].x, L.components[1].y, top && top.x, top && top.y]; });
  ok(r43[0] !== 0 || r43[1] !== 0, 'verschachtelt: Akzent landet am weitergereichten Anker, nicht bei 0,0 (' + r43.join(',') + ')');
  // BT3-118: Reset Anchors löscht eigene Anker
  await ev(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.anchors.push({ name: 'mine', x: 5, y: 5 }); window.__ff.openEdit(['A']); }); await sleep(150);
  await p.keyboard.down('Control'); await p.keyboard.down('Shift'); await p.keyboard.press('u'); await p.keyboard.up('Shift'); await p.keyboard.up('Control'); await sleep(200);
  ok(!await ev(() => { const a = window.__ff.app; return a.font.layer('A', a.master).anchors.some((x) => x.name === 'mine'); }), 'Reset Anchors (Strg+Umschalt+U) löscht eigene Anker');
  ok(await ev(() => { const a = window.__ff.app; return a.font.layer('A', a.master).anchors.some((x) => x.name === 'top'); }), 'Standard-Anker sind wieder da');
  // BT3-036: Enable Automatic Alignment richtet sofort wieder aus
  await ev(() => { window.__ff.openEdit(['Adieresis']); const a = window.__ff.app; a.sel.clear(); a.sel.add('k:1'); window.__ff.runCmd('toggleAutoAlign'); const L = a.font.layer('Adieresis', a.master); L.components[1].x += 140; L.components[1].y += 40; window.__ff.changed('layer'); a.sel.clear(); a.sel.add('k:1'); window.__ff.runCmd('toggleAutoAlign'); }); await sleep(200);
  ok(await ev(() => { const a = window.__ff.app, f = a.font; const L = f.layer('Adieresis', a.master); const top = f.layer('A', a.master).anchors.find((x) => x.name === 'top'); const dt = f.layer('dieresis', a.master).anchors.find((x) => x.name === '_top'); return Math.round(L.components[0].x + top.x) === Math.round(L.components[1].x + dt.x) && Math.round(top.y) === Math.round(L.components[1].y + dt.y); }), 'Enable Automatic Alignment: Akzent sitzt sofort wieder am Anker');
  // BT3-029: B/H bei um 90° gedrehter Komponente
  const r29 = await ev(() => { const a = window.__ff.app, f = a.font; const L = f.layer('X2', a.master); L.components = [{ ref: 'A', x: 0, y: 0, angle: 90 }]; window.__ff.openEdit(['X2']); a.sel.clear(); a.sel.add('k:0'); window.__ff.changed('sel'); return null; }); await sleep(250);
  const wh0 = await ev(() => [document.getElementById('ib_cbw').value, document.getElementById('ib_cbh').value]);
  await ev(() => { const i = document.getElementById('ib_cbw'); i.value = '300'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(250);
  const wh1 = await ev(() => [document.getElementById('ib_cbw').value, document.getElementById('ib_cbh').value]);
  ok(Math.abs(+wh1[0] - 300) < 1 && Math.abs(+wh1[1] - +wh0[1]) < 1, 'gedrehte Komponente: W=300 ändert die sichtbare Breite, H bleibt (' + wh0.join('×') + ' → ' + wh1.join('×') + ')');
  // BT3-060: Platzhalter anklickbar
  await ev(() => { const a = window.__ff.app, f = a.font; const L = f.layer('X2', a.master); L.components = [{ ref: 'doesnotexist', x: 0, y: 0 }]; a.sel.clear(); window.__ff.setTool('select'); window.__ff.changed('layer'); }); await sleep(200);
  const q = await ev(() => window.__ff.screenOf([200, 300])); await p.mouse.click(q[0], q[1]); await sleep(150);
  ok(await ev(() => window.__ff.app.sel.has('k:0')), 'Klick auf den Platzhalter wählt die Komponente');
  ok(await ev(() => { const i = document.getElementById('ib_cref'); return !!i && i.value === 'doesnotexist'; }), 'Info-Feld zeigt den Namen');
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.join('\n'));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0); })();
