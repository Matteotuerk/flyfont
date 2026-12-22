// Bedien-Abgleich Runde 2 (Hauptstrang): Kürzel aus dem Info-Feld, rechtes Kerning-Paar (AltGr), B nach X, Werkzeugreihenfolge,
// Master-Symbole hinter ⓘ/Raster/Liste, Kerning-Symbol unten rechts, Transformations-Werte bleiben, Vorschaufenster, New Glyph, AltGr-Kürzel
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const F = (f, a) => p.evaluate(f, a);
  const key = (o) => F((o) => document.dispatchEvent(new KeyboardEvent('keydown', Object.assign({ bubbles: true, cancelable: true }, o))), o);
  // AltGr-Kürzel in der Übersicht: Strg+Alt+M liefert auf deutscher Tastatur „µ“ → Macro Panel
  await key({ key: 'µ', code: 'KeyM', ctrlKey: true, altKey: true }); await sleep(200);
  chk(await F(() => { const m = document.getElementById('macroPanel'); return !!(m && !m.hidden && getComputedStyle(m).display !== 'none'); }), 'Übersicht: Strg+Alt+M (auch als µ) öffnet das Macro Panel');
  await F(() => { const m = document.getElementById('macroPanel'); if (m) m.hidden = true; });
  // Edit-Ansicht
  await F(() => { window.__ff.app.settings.infoBox = true; window.__ff.openEdit(['h', 'n'], false); window.__ff.setTool('select'); }); await sleep(250);
  chk(await F(() => { const c = window.__ff.commands.find((x) => x.id === 'newGlyph'); return c.enabled && !c.enabled(); }), 'New Glyph in der Edit-Ansicht ausgegraut');
  // Werkzeugreihenfolge
  const order = await F(() => [...document.querySelectorAll('#tools [data-tool]')].map((x) => x.dataset.tool).join(','));
  chk(/^select,draw,(erase|knife),pencil,shape,rotate,pivot,scale,text,annotate,hand,zoom,measure/.test(order), 'Werkzeugreihenfolge wie Glyphs 4 (' + order + ')');
  // Master-Symbole hinter ⓘ, Raster, Liste
  chk(await F(() => { const v = document.getElementById('viewBtns'), m = document.getElementById('masterIcons'); return !!(v && m && v.nextElementSibling === m); }), 'Master-Symbole stehen hinter ⓘ/Raster/Liste');
  // Kerning-Symbol unten rechts
  chk(await F(() => { const k = document.getElementById('btnKernMode'); return !!(k && k.querySelector('svg') && k.previousElementSibling && k.previousElementSibling.classList.contains('zoomBox')); }), 'Kerning-Modus als Symbol ganz rechts in der unteren Leiste');
  // B nach X
  await F(() => document.body.focus()); await p.keyboard.press('x'); await sleep(80); const px = await F(() => window.__ff.app.settings.pencilKind);
  await p.keyboard.press('b'); await sleep(80);
  chk(px === 'pixel' && await F(() => window.__ff.app.settings.pencilKind === 'pencil' && window.__ff.app.tool === 'pencil'), 'X = Pixel, danach B = Bleistift');
  // Menükürzel aus dem Info-Feld (Strg+Umschalt+I = Show Info)
  await F(() => window.__ff.setTool('select')); await sleep(80);
  await F(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; t.active = 0; window.__ff.changed(); }); await sleep(150);
  { const has = await F(() => !!document.querySelector('#infoBox #ib_lsb'));
    if (has) { await p.focus('#infoBox #ib_lsb'); await p.keyboard.down('Control'); await p.keyboard.down('Shift'); await p.keyboard.press('KeyI'); await p.keyboard.up('Shift'); await p.keyboard.up('Control'); await sleep(150); }
    chk(has && await F(() => window.__ff.app.settings.infoBox === false), 'Strg+Umschalt+I wirkt aus dem LSB-Feld (Menükürzel nicht geschluckt)');
    await F(() => { window.__ff.app.settings.infoBox = true; document.activeElement.blur(); window.__ff.changed(); }); }
  // Kerning rechtes Paar: AltGr+→ (Text „hn“, Schreibmarke vor h)
  await F(() => { const a = window.__ff.app; window.__ff.setTool('text'); const t = a.tabs[a.tab]; t.cursor = 0; t.kern = true; window.__ff.changed(); }); await sleep(100);
  const kj = () => F(() => JSON.stringify(window.__ff.app.font.project.kerning || []));
  const k0 = await kj(); await key({ key: 'ArrowRight', code: 'ArrowRight', ctrlKey: true, altKey: true }); await sleep(80); const k1 = await kj();
  await key({ key: 'ArrowRight', code: 'ArrowRight', ctrlKey: true, altKey: true, modifierAltGraph: true }); await sleep(80); const k2 = await kj();
  chk(k0 === k1 && k1 !== k2, 'Strg+Alt = linkes Paar (am Zeilenanfang keins), AltGr = rechtes Paar h–n');
  // Transformations-Werte bleiben beim Neuzeichnen
  await F(() => { const a = window.__ff.app; a.settings.sidebar = true; a.settings.transformations = true; window.__ff.setTool('select'); window.__ff.changed(); }); await sleep(150);
  { const has = await F(() => !!document.getElementById('tScaleX'));
    if (has) { await F(() => { const i = document.getElementById('tScaleX'); i.value = '137'; i.dispatchEvent(new Event('input', { bubbles: true })); window.__ff.changed('sel'); }); await sleep(150); }
    chk(has && await F(() => document.getElementById('tScaleX').value === '137'), 'Transformations: getippter Wert bleibt nach Neuzeichnen'); }
  // Preview Panel bei ausgeschalteter Vorschau
  await F(() => { window.__ff.app.settings.preview = false; window.__ff.runCmd('previewPanel'); }); await sleep(250);
  chk(await F(() => { const e = document.querySelector('#pvWin .pvEmpty'); return !!e && e.hidden; }), 'Preview Panel zeigt sofort die Vorschau (kein „Open an Edit tab…“)');
  await F(() => window.__ff.runCmd('previewPanel'));
  // Titel: Familienname, darunter Master
  chk(await F(() => document.getElementById('docFile').textContent === window.__ff.app.font.project.familyName && document.getElementById('docSub').textContent.startsWith(window.__ff.app.master)), 'Titel: Familienname, darunter Master');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
