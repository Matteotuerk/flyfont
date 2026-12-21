// Bedien-Abgleich (Glyphs 4 Handbuch): FL14 Path › Transformations als eigener Dialog, K139 Autohint-Kürzel im TT-Werkzeug
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['a'], false)); await sleep(300);
  const before = await p.evaluate(() => { const L = window.__ff.app.font.layer('a', window.__ff.app.master); return { a: L.paths[0].pts[0].a.slice(), an: L.anchors.map((x) => [x.x, x.y]) }; });
  await p.evaluate(() => { window.__ff.runCmd('transformations'); }); await sleep(400);
  const has = await p.evaluate(() => ['ff_dx', 'ff_dy', 'ff_origin', 'ff_scaleX', 'ff_scaleY', 'ff_lock', 'ff_slant', 'ff_cursivy'].every((id) => document.getElementById(id)));
  chk(has, 'Dialog mit Translate, Origin, Scale + Schloss, Slant, Cursivy');
  await p.evaluate(() => { const s = (id, v) => { document.getElementById(id).value = v; }; s('ff_dx', '10'); s('ff_dy', '-5'); s('ff_origin', 'o'); s('ff_scaleX', '200'); document.getElementById('ff_dx').dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(150);
  await p.evaluate(() => { [...document.querySelectorAll('#dlgBtns button')].find((x) => x.textContent === 'Apply').click(); }); await sleep(250);
  const after = await p.evaluate(() => { const L = window.__ff.app.font.layer('a', window.__ff.app.master); return { a: L.paths[0].pts[0].a.slice(), an: L.anchors.map((x) => [x.x, x.y]) }; });
  chk(after.a[0] === before.a[0] * 2 + 10 && after.a[1] === before.a[1] * 2 - 5, 'Punkt skaliert 200 % um (0,0) und verschoben ' + JSON.stringify([before.a, after.a]));
  chk(!before.an.length || after.an[0][0] === Math.round(before.an[0][0] * 2 + 10), 'Anker mittransformiert ' + JSON.stringify([before.an[0], after.an[0]]));
  await p.evaluate(() => window.__ff.undo ? window.__ff.undo() : window.__ff.runCmd('undo')); await sleep(150);
  const und = await p.evaluate(() => window.__ff.app.font.layer('a', window.__ff.app.master).paths[0].pts[0].a.slice());
  chk(und[0] === before.a[0] && und[1] === before.a[1], 'Undo stellt her');
  // Slant mit Cursivy, Schloss offen
  await p.evaluate(() => { window.__ff.runCmd('transformations'); }); await sleep(300);
  await p.evaluate(() => { const s = (id, v) => { document.getElementById(id).value = v; }; s('ff_dx', '0'); s('ff_dy', '0'); s('ff_origin', 'c'); s('ff_scaleX', '100'); s('ff_slant', '12'); document.getElementById('ff_cursivy').checked = true; }); await sleep(100);
  await p.evaluate(() => { [...document.querySelectorAll('#dlgBtns button')].find((x) => x.textContent === 'Apply').click(); }); await sleep(250);
  const sl = await p.evaluate(() => window.__ff.app.font.layer('a', window.__ff.app.master).paths[0].pts.map((q) => q.a[0]).join());
  chk(sl !== und.join(), 'Cursivy verändert die Form');
  // K139: Strg+Alt+Umschalt+I im TT-Werkzeug = Autohint, sonst Invert Selection
  await p.evaluate(() => window.__ff.openEdit(['n'], false)); await sleep(200);
  await p.evaluate(() => window.__ff.setTool('ttinstr')); await sleep(150);
  await p.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'I', code: 'KeyI', ctrlKey: true, altKey: true, shiftKey: true, bubbles: true }))); await sleep(300);
  const tt = await p.evaluate(() => { const L = window.__ff.app.font.layer('n', window.__ff.app.master); return (L.hints || []).filter((h) => h.tt).length; });
  chk(tt > 0, 'Autohint im TT-Werkzeug per Strg+Alt+Umschalt+I (' + tt + ' TT-Hints)');
  // K3: Alt bei offenem Kontextmenü → Set Layer Color, auch in der Übersicht
  await p.evaluate(() => window.__ff.openEdit(['a'], false)); await sleep(200);
  await p.evaluate(() => { window.__ff.setTool('select'); window.__ff.app.sel.clear(); window.__ff.changed('sel'); }); const box = await (await p.$('#editCanvas') || await p.$('canvas')).boundingBox();
  await p.mouse.click(box.x + 40, box.y + 40, { button: 'right' }); await sleep(200);
  let v = await p.evaluate(() => ({ l: document.querySelector('#ctxMenu .ctxLayerCol').hidden, g: document.querySelector('#ctxMenu .ctxGlyphCol').hidden }));
  chk(v.l && !v.g, 'Edit: ohne Alt Glyph Color sichtbar');
  await p.keyboard.down('Alt'); await sleep(80);
  v = await p.evaluate(() => ({ l: document.querySelector('#ctxMenu .ctxLayerCol').hidden, g: document.querySelector('#ctxMenu .ctxGlyphCol').hidden }));
  chk(!v.l && v.g, 'Edit: Alt gedrückt → Set Layer Color');
  await p.evaluate(() => document.querySelector('#ctxMenu .ctxLayerCol [data-ctx-lcolor="4"]').click()); await p.keyboard.up('Alt'); await sleep(150);
  chk(await p.evaluate(() => window.__ff.app.font.layer('a', window.__ff.app.master).color === 4), 'Ebenenfarbe gesetzt (Edit)');
  await p.evaluate(() => { window.__ff.app.fontSel = new Set(['n', 'A']); window.dispatchEvent(new CustomEvent('ff-context', { detail: { x: 200, y: 200, where: 'font', alt: true, glyph: 'n' } })); }); await sleep(150);
  await p.evaluate(() => document.querySelector('#ctxMenu .ctxLayerCol [data-ctx-lcolor="2"]').click()); await sleep(150);
  const fc = await p.evaluate(() => ['n', 'A'].map((n) => window.__ff.app.font.layer(n, window.__ff.app.master).color));
  chk(fc[0] === 2 && fc[1] === 2, 'Übersicht: Alt-Rechtsklick setzt Ebenenfarbe aller gewählten Glyphen ' + JSON.stringify(fc));
  // E243: Rechtsklick auf ein Segment wählt das Segment, auf die Fläche den Pfad
  await p.keyboard.press('Escape'); await p.evaluate(() => { const a = window.__ff.app; window.__ff.openEdit(['A'], false); }); await sleep(250);
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths = [{ closed: true, pts: [[100, 0], [500, 0], [500, 400], [100, 400]].map((q) => ({ a: q, l: q, r: q })) }]; a.sel.clear(); window.__ff.changed('layer'); }); await sleep(200);
  let s2 = await p.evaluate(() => window.__ff.screenOf([500, 200]));
  await p.mouse.click(s2[0], s2[1], { button: 'right' }); await sleep(200);
  let sel = await p.evaluate(() => [...window.__ff.app.sel].sort().join());
  const items = await p.$$eval('#ctxMenu .mi', (els) => els.map((e) => e.textContent).join('|'));
  chk(sel === 'n:0:1,n:0:2' && /Reverse/.test(items), 'Segment: beide Punkte gewählt + Pfadbefehle (' + sel + ')');
  await p.keyboard.press('Escape'); s2 = await p.evaluate(() => window.__ff.screenOf([300, 200]));
  await p.mouse.click(s2[0], s2[1], { button: 'right' }); await sleep(200);
  sel = await p.evaluate(() => [...window.__ff.app.sel].sort().join());
  chk(sel === 'n:0:0,n:0:1,n:0:2,n:0:3', 'Fläche: ganzer Pfad gewählt (' + sel + ')');
  await p.keyboard.press('Escape');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
