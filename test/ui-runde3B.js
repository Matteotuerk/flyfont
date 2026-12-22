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

  // BT3-063/103: Strg+Alt+I auf Smart-Komponente öffnet den Dialog „Smart Component“
  await ev(() => { const a = window.__ff.app, f = a.font; f.addGlyph('_part.x'); f.addGlyph('sm'); const g = f.glyph('_part.x'); g.extra = { ...(g.extra || {}), smartAxes: [{ name: 'Width', bottom: 0, top: 100 }] }; for (const m of f.masters) { f.layer('_part.x', m).paths = [{ closed: true, pts: [[0,0],[100,0],[100,100]].map((q) => ({ a: q, l: q, r: q })) }]; f.layer('sm', m).components = [{ ref: '_part.x', x: 0, y: 0 }]; } f.reindex(); window.__ff.openEdit(['sm']); a.sel.clear(); a.sel.add('k:0'); window.__ff.changed('sel'); }); await sleep(200);
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.press('i'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(250);
  ok(await ev(() => { const s = document.getElementById('smartPop'); return !!s && !s.hidden && s.querySelectorAll('input[type=range]').length === 1; }), 'Strg+Alt+I: Dialog „Smart Component“ mit Regler');
  await ev(() => { const r = document.querySelector('#smartPop input[type=range]'); r.value = 60; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  ok(await ev(() => { const a = window.__ff.app; return (a.font.layer('sm', a.master).components[0].piece || {}).Width === 60; }), 'Regler im Dialog setzt den Wert');
  await p.keyboard.press('Escape'); await sleep(100);
  // BT3-012: Component from Selection – neue Glyphe kommt in den Tab und wird aktiv
  await ev(() => { const a = window.__ff.app, f = a.font; window.__ff.openEdit(['A']); const L = f.layer('A', a.master); a.sel.clear(); L.paths[0].pts.forEach((_, i) => a.sel.add('n:0:' + i)); window.__ff.changed('sel'); window.__ff.runCmd('compFromSel'); }); await sleep(300);
  await ev(() => { document.getElementById('dlgCfs').value = '_part.Atest'; [...document.querySelectorAll('#dlgBtns button')].find((b) => /^(OK|Create)$/.test(b.textContent.trim())).click(); }); await sleep(300);
  const t12 = await ev(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; return [t.text.join(' '), t.text[t.active]]; });
  ok(/A _part\.Atest/.test(t12[0]) && t12[1] === '_part.Atest', 'Component from Selection: neue Glyphe im Tab und aktiv (' + t12.join(' | ') + ')');
  // BT3-086: Kappen-Ausrichtung
  const r86 = await ev(() => { const a = window.__ff.app, f = a.font; f.addGlyph('_cap.round'); f.addGlyph('st'); const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] });
    for (const m of f.masters) { const C = f.layer('_cap.round', m); C.width = 100; C.paths = [{ closed: false, pts: [pt(0, 0), { a: [50, 40], l: [20, 40], r: [80, 40], smooth: true }, pt(100, 0)] }]; const L = f.layer('st', m); L.paths = [{ closed: true, pts: [pt(100, 0), pt(200, 0), pt(400, 600), pt(300, 600)] }]; L.parts = [{ type: 'cap', name: '_cap.round', at: [0, 2], to: [0, 3] }]; }
    f.reindex(); f.rev++; window.__ff.openEdit(['st']); const mid = () => { f.rev++; return Math.round(f.flatPaths('st', a.master)[0].pts[3].a[0]); }; const x4 = mid(); a.sel.clear(); a.sel.add('p:0'); window.__ff.changed('sel'); return x4; }); await sleep(250);
  ok(await ev(() => document.querySelectorAll('[data-ibpcal]').length === 4), 'Info-Feld der Kappe hat die Ausrichtungsknöpfe');
  await ev(() => document.querySelector('[data-ibpcal="0"]').click()); await sleep(200);
  const x86 = await ev(() => { const a = window.__ff.app, f = a.font; f.rev++; return Math.round(f.flatPaths('st', a.master)[0].pts[3].a[0]); });
  ok(x86 !== r86, 'Kappe folgt der schrägen Stammseite (' + r86 + ' → ' + x86 + ')');
  // BT3-138: Ebene → Alternate fragt min/max
  await ev(() => { window.__ff.openEdit(['A']); }); await sleep(150);
  const k138 = await ev(() => { const a = window.__ff.app, f = a.font; const g = f.glyph('A'); g.layers['~FFt'] = JSON.parse(JSON.stringify(g.layers[a.master])); g.layers['~FFt'].meta = { kind: 'backup', master: a.master, name: 'x' }; window.__ff.changed('font'); return '~FFt'; });
  await ev(() => { window.__ff.app.settings.sidebar = true; window.__ff.changed('view'); }); await sleep(200);
  const row = await ev(() => { const r = document.querySelector('#sidebar [data-lkey="~FFt"]').getBoundingClientRect(); return [r.left + 20, r.top + r.height / 2]; });
  await p.mouse.click(row[0], row[1], { button: 'right' }); await sleep(150);
  await ev(() => [...document.querySelectorAll('#ctxMenu [data-i], #ctxMenu .mi, #ctxMenu button')].find((x) => x.textContent.trim() === 'Alternate').click()); await sleep(300);
  const hasDlg = await ev(() => !!document.querySelector('[data-brmin="0"]'));
  ok(hasDlg, 'Alternate: Felder für min/max erscheinen');
  if (hasDlg) { await ev(() => { document.querySelector('[data-brmin="0"]').value = '90'; [...document.querySelectorAll('#dlgBtns button')].find((b) => b.textContent.trim() === 'OK').click(); }); await sleep(300);
    ok(await ev(() => Object.keys(window.__ff.app.font.glyph('A').layers).some((k) => /\[90/.test(k))), 'Ebene ist jetzt Alternate ab 90'); }
  // BT3-149: Kompatibilitätsansicht mit Komponenten zeichnet ohne Fehler
  await ev(() => { const a = window.__ff.app; a.settings.showMasters = true; window.__ff.openEdit(['Adieresis']); }); await sleep(250); await ev(() => { window.__ff.app.settings.showMasters = false; window.__ff.changed('view'); });


  // BT3-049 / BT3-046: Kontextmenü einer Komponente ohne Pfad-Befehle; gesperrte Komponente per Rechtsklick entsperren
  await ev(() => { const a = window.__ff.app; window.__ff.openEdit(['Adieresis']); window.__ff.setTool('select'); a.sel.clear(); window.__ff.changed('sel'); }); await sleep(200);
  let cq = await ev(() => { const a = window.__ff.app, f = a.font; const b = f.bounds('A', a.master); return window.__ff.screenOf([56, 6]); });
  await p.mouse.click(cq[0], cq[1], { button: 'right' }); await sleep(200);
  const items = await ev(() => [...document.querySelectorAll('#ctxMenu .mi')].map((x) => x.textContent.trim()));
  ok(items.some((x) => /^Decompose/.test(x)) && !items.some((x) => /Reverse/.test(x)), 'Komponenten-Menü ohne Reverse Contours: ' + items.slice(0, 8).join(' | '));
  await p.keyboard.press('Escape'); await sleep(100);
  await ev(() => { const a = window.__ff.app; a.font.layer('Adieresis', a.master).components[0].locked = true; a.sel.clear(); window.__ff.changed('layer'); }); await sleep(150);
  await p.mouse.click(cq[0], cq[1], { button: 'right' }); await sleep(200);
  const hasUn = await ev(() => [...document.querySelectorAll('#ctxMenu .mi')].some((x) => x.textContent.trim() === 'Unlock Component'));
  ok(hasUn, 'Rechtsklick auf gesperrte Komponente: „Unlock Component“');
  if (hasUn) { await ev(() => [...document.querySelectorAll('#ctxMenu .mi')].find((x) => x.textContent.trim() === 'Unlock Component').click()); await sleep(150);
    ok(await ev(() => { const a = window.__ff.app; return !a.font.layer('Adieresis', a.master).components[0].locked && a.sel.has('k:0'); }), 'entsperrt und gewählt'); }

  // BT3-004: Add Component – mehrere Treffer mit Strg-Klick, Suche mit mehreren Begriffen
  await ev(() => { window.__ff.openEdit(['X2']); const a = window.__ff.app; a.font.layer('X2', a.master).components = []; }); await sleep(150);
  p.evaluate(() => { window.__ff.runCmd('addComponent'); }); await sleep(250);
  await ev(() => { const s = document.getElementById('acSearch'); s.value = 'adie sis'; s.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(120);
  const hits = await ev(() => [...document.querySelectorAll('#acList [data-ac] .cpN')].map((x) => x.textContent));
  ok(hits.length && hits.length === 2 && hits.every((h) => /adie/i.test(h) && /sis/i.test(h)), 'Suche mit zwei Begriffen: ' + hits.join(','));
  await ev(() => { const s = document.getElementById('acSearch'); s.value = ''; s.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(120);
  const rowsAc = await ev(() => [...document.querySelectorAll('#acList [data-ac]')].slice(0, 3).map((r) => { const b = r.getBoundingClientRect(); return [b.left + 10, b.top + b.height / 2]; }));
  await p.mouse.click(rowsAc[0][0], rowsAc[0][1]); await p.keyboard.down('Control'); await p.mouse.click(rowsAc[2][0], rowsAc[2][1]); await p.keyboard.up('Control'); await sleep(100);
  await ev(() => [...document.querySelectorAll('#dlgBtns [data-i]')].pop().click()); await sleep(250);
  ok(await ev(() => { const a = window.__ff.app; return a.font.layer('X2', a.master).components.length === 2; }), 'zwei Komponenten auf einmal eingefügt');

  // BT3-154: Shape Order – Formen per Ziehen ordnen
  await ev(() => { const a = window.__ff.app, f = a.font; const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); for (const m of f.masters) { const L = f.layer('X2', m); L.components = []; L.parts = []; L.paths = [{ closed: true, pts: [pt(0, 0), pt(10, 0), pt(10, 10)] }, { closed: true, pts: [pt(100, 0), pt(110, 0), pt(110, 10), pt(100, 10)] }]; } window.__ff.openEdit(['X2']); });
  p.evaluate(() => { window.__ff.runCmd('fShapeOrder'); }); await sleep(300);
  await ev(() => { const cells = [...document.querySelectorAll('.soCell')]; const m = cells[0].dataset.so.split('|')[0]; const row = cells.filter((c) => c.dataset.so.startsWith(m + '|')); const dt = new DataTransfer();
    row[0].dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt })); row[1].dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })); row[1].dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); }); await sleep(100);
  await ev(() => [...document.querySelectorAll('#dlgBtns button')].find((b) => b.textContent.trim() === 'OK').click()); await sleep(250);
  ok(await ev(() => { const a = window.__ff.app; const f = a.font; return f.layer('X2', f.masters[0]).paths[0].pts.length === 4 && f.layer('X2', f.masters[1]).paths[0].pts.length === 3; }), 'Shape Order: erste Form im ersten Master per Ziehen nach hinten');

  // BT3-151: Verbindungslinien-Ende in einem anderen Master auf die richtige Form ziehen
  const sc151 = await ev(() => { const a = window.__ff.app, f = a.font; const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); const sq = (x, y, s) => ({ closed: true, pts: [pt(x, y), pt(x + s, y), pt(x + s, y + s), pt(x, y + s)] });
    for (const m of f.masters) { const L = f.layer('X2', m); L.components = []; L.parts = []; L.paths = m === f.masters[0] ? [sq(0, 0, 100), sq(300, 0, 100)] : [sq(330, 200, 120), sq(30, 200, 120)]; }
    a.master = f.masters[0]; a.settings.showMasters = true; window.__ff.openEdit(['X2']); window.__ff.setTool('select'); window.__ff.changed('view'); }); await sleep(250);
  const sc151b = await ev(() => [window.__ff.screenOf([390, 260]), window.__ff.screenOf([90, 260])]);
  await p.mouse.move(sc151b[0][0], sc151b[0][1]); await p.mouse.down(); await p.mouse.move(sc151b[1][0], sc151b[1][1], { steps: 6 }); await p.mouse.up(); await sleep(200);
  ok(await ev(() => { const f = window.__ff.app.font; return f.layer('X2', f.masters[1]).paths[0].pts[0].a[0] === 30; }), 'im zweiten Master getauscht (Ende der Verbindungslinie gezogen)');
  await ev(() => { window.__ff.app.settings.showMasters = false; window.__ff.changed('view'); });
  // BT3-074: Ecke kopieren und einfügen gilt in allen kompatiblen Mastern
  await ev(() => { const a = window.__ff.app, f = a.font; const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); for (const m of f.masters) { const L = f.layer('X2', m); L.components = []; L.parts = [{ type: 'corner', name: '_corner.a', at: [0, 0] }]; L.paths = [{ closed: true, pts: [pt(0, 0), pt(100, 0), pt(100, 100), pt(0, 100)] }]; }
    a.master = f.masters[0]; window.__ff.openEdit(['X2']); window.__ff.setTool('select'); a.sel.clear(); a.sel.add('p:0'); window.__ff.changed('sel'); window.__ff.runCmd('copy'); a.sel.clear(); a.sel.add('n:0:2'); window.__ff.changed('sel'); window.__ff.runCmd('paste'); }); await sleep(200);
  ok(await ev(() => { const f = window.__ff.app.font; return f.masters.every((m) => (f.layer('X2', m).parts || []).some((P) => P.type === 'corner' && P.at[1] === 2)); }), 'eingefügte Ecke in allen Mastern');
  await ev(() => window.__ff.runCmd('undo')); await sleep(100);
  ok(await ev(() => { const f = window.__ff.app.font; return f.masters.every((m) => (f.layer('X2', m).parts || []).length === 1); }), 'Rückgängig nimmt sie in allen Mastern zurück');
  // BT3-193: Generate Instances öffnet neue Dokumente
  const nd0 = await ev(() => window.__ffDocs.allDocs().length);
  p.evaluate(() => { window.__ff.runCmd('generateInstances'); }); await sleep(250);
  await ev(() => { document.querySelectorAll('#dlgBody [data-gi]').forEach((c, i) => (c.checked = i < 2)); document.querySelector('#dlgBtns [data-i="1"]').click(); }); await sleep(600);
  const nd1 = await ev(() => window.__ffDocs.allDocs().length);
  ok(nd1 === nd0 + 2, 'Generate Instances: zwei neue Dokumente geöffnet (' + nd0 + ' → ' + nd1 + ')');
  ok(await ev(() => window.__ff.app.font.masters.length === 1), 'aktives neues Dokument hat einen Master');
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.join('\n'));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0); })();
