// Mehrere offene Dokumente (SO01/SO07, G4-01/G4-04), New from Glyph Sets bleibt eigener Test, Save As mit UFO (SO06), Type 1 öffnen (SO03)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  const winItems = () => F(() => { document.querySelector('#menus [data-menu="Window"]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); const r = [...document.querySelectorAll('#menuPop .mi .lb')].map((x) => x.textContent); document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return r; });
  // SO01: Strg+N legt sofort eine Schrift mit ASCII an, ohne Dialog
  await p.keyboard.down('Control'); await p.keyboard.press('n'); await p.keyboard.up('Control'); await sleep(250);
  ok(await F(() => document.getElementById('dialog').hidden && ['A', 'z', 'zero', 'asciitilde', 'bar', 'braceleft', 'at'].every((n) => window.__ff.app.font.glyph(n))), 'Strg+N: sofort neue Schrift mit allen ASCII-Glyphen, kein Dialog');
  await F(() => { const a = window.__ff.app; window.__ffDocs.editFont('Width', (f) => { f.glyph('A').layers[a.master].width = 777; }); });
  // zweites Dokument öffnen: erstes bleibt offen
  await F((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.keyboard.down('Control'); await p.keyboard.press('n'); await p.keyboard.up('Control'); await sleep(250);
  const w1 = await winItems();
  ok(w1.some((x) => /^Untitled •/.test(x)) && w1.includes('U') && w1.some((x) => /Untitled 2/.test(x)), 'Window-Menü listet alle offenen Dokumente (' + w1.slice(-4).join(' | ') + ')');
  // Wechseln
  await F(() => { document.querySelector('#menus [data-menu="Window"]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); [...document.querySelectorAll('#menuPop .mi')].find((x) => x.textContent.trim() === 'U').click(); }); await sleep(250);
  ok(await F(() => window.__ff.app.fileName === 'U.glyphs' && !!window.__ff.app.font.glyph('Adieresis')), 'Klick im Window-Menü wechselt zum Dokument');
  await F(() => { document.querySelector('#menus [data-menu="Window"]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); [...document.querySelectorAll('#menuPop .mi')].find((x) => /^Untitled •/.test(x.textContent.trim())).click(); }); await sleep(250);
  ok(await F(() => window.__ff.app.font.glyph('A').layers[window.__ff.app.master].width === 777), 'zurück: Änderungen des ersten Dokuments sind noch da');
  // Rückgängig je Dokument: Strg+Z in einem anderen Dokument berührt dieses nicht
  const uId = await F(() => window.__ffDocs.docs.find((d) => d.fileName === 'U.glyphs').id), unId = await F(() => window.__ff.app.docId);
  await F((id) => { window.__ffDocs.switchDoc(id); window.__ff.runCmd('undo'); }, uId); await sleep(100); await F((id) => window.__ffDocs.switchDoc(id), unId); await sleep(100);
  const w2 = await F(() => window.__ff.app.font.glyph('A').layers[window.__ff.app.master].width);
  await F(() => window.__ff.runCmd('undo')); await sleep(100);
  ok(w2 === 777 && await F(() => window.__ff.app.font.glyph('A').layers[window.__ff.app.master].width) !== 777, 'Rückgängig-Verlauf je Dokument');
  await F(() => window.__ff.runCmd('redo')); await sleep(80);
  // G4-01: Compare Fonts – Datei-Wähler aus den offenen Schriften
  await F(() => { window.__ff.runCmd('compareFonts'); }); await sleep(250);
  const cf = await F(() => ({ a: [...document.querySelectorAll('#cfDocA option')].map((o) => o.textContent), b: [...document.querySelectorAll('#cfSrc option')].map((o) => o.textContent) }));
  ok(cf.a.length === 3 && cf.b.includes('U') && cf.b.some((x) => /Untitled 2/.test(x)) && cf.b.includes('Other File…'), 'Compare Fonts: beide Datei-Wähler zeigen die offenen Schriften (' + cf.b.join(' | ') + ')');
  await F(() => { const s = document.getElementById('cfSrc'); s.value = [...s.options].find((o) => o.textContent === 'U').value; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(200);
  ok(await F(() => /U ·/.test(document.querySelector('.cfCols').textContent)), 'rechts die Datei U gewählt');
  await F(() => document.querySelector('#dlgBtns .primary').click()); await sleep(150);
  // G4-04: Compare Family – eine Spalte je Dokument
  await F(() => { window.__ff.runCmd('compareFamily'); }); await sleep(250);
  ok(await F(() => window.__ffCF.CF.fonts.length === 3 && window.__ffCF.CF.fonts.some((x) => x.label === 'U')), 'Compare Family: je offenem Dokument eine Spalte');
  await F(() => window.__ffCF.closeCompareFamily());
  // SO07: Save All speichert alle geänderten Dokumente
  const saved = await F(async () => { const n0 = []; window.__ff.app.saveHook = async () => { n0.push(window.__ff.app.fileName); window.__ff.app.savedRev = window.__ff.app.font.rev; return true; }; window.__ff.app.font.touch(); const u = window.__ffDocs.docs.find((d) => d.fileName === 'U.glyphs'); if (u) u.font.touch(); await window.__ff.runCmd('saveAll'); await new Promise((r) => setTimeout(r, 300)); window.__ff.app.saveHook = null; return n0; });
  ok(saved.length >= 2 && saved.includes('Untitled.glyphs') && saved.includes('U.glyphs'), 'Save All: alle geänderten Dokumente gespeichert (' + saved.join(', ') + ')');
  // Close: zum nächsten Dokument
  const before = await F(() => window.__ff.app.fileName);
  await F(() => { window.__ff.runCmd('close'); }); await sleep(250);
  ok(await F((b) => window.__ff.app.fileName !== b && document.getElementById('welcome').hidden, before), 'Close: nächstes offenes Dokument wird aktiv');
  // SO06: Save As – drei Formate
  await F(() => { window.__ff.runCmd('saveAs'); }); await sleep(200);
  ok(await F(() => [...document.querySelectorAll('[name="pkgFmt"]')].map((x) => x.value).join(',')) === 'glyphs,package,ufo', 'Save As: .glyphs, .glyphspackage, UFO');
  await F(() => document.querySelector('#dlgBtns button').click()); await sleep(100);
  // SO03: Type 1 (.pfb) öffnen
  const pfb = fs.readFileSync('/usr/share/fonts/X11/Type1/c0583bt_.pfb').toString('base64');
  await F(async (b64) => { const u = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); await window.__ffx.IM.openFile(new File([u], 'charter.pfb')); }, pfb); await sleep(400);
  const t1 = await F(() => { const f = window.__ff.app.font; const L = (n) => f.layer(n, f.masters[0]); return { n: f.glyphs.length, fam: f.project.familyName, a: L('a').paths.length, w: L('a').width, ac: L('aacute').components.map((c) => c.name || c.ref).join('+'), cap: f.project.capHeight }; });
  ok(t1.n > 200 && t1.a === 2 && t1.w > 300 && /a\+acute/.test(t1.ac) && t1.cap > 500, 'PFB geöffnet: ' + JSON.stringify(t1));
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 400));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
