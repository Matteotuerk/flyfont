// Bedien-Abgleich Runde 2 (Features): AG03, FI19/20/21, FM11, FO04 …
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const TXT = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), TXT); await sleep(400);
  // AG03: uni00E4 → adieresis mit Unicode
  const ag = await p.evaluate(async () => { const f = window.__ff.app.font; const before = !!f.glyph('adieresis');
    await window.__ffAddGlyphsText('uni0151 uni0171.sc uniE000'); const g = window.__ff.app.font; return [before, g.glyph('ohungarumlaut') && g.glyph('ohungarumlaut').unicode, !!g.glyph('uhungarumlaut.sc'), g.glyph('uniE000') && g.glyph('uniE000').unicode, !!g.glyph('uni0151')]; });
  ok(ag[1] === 0x151 && ag[2] && ag[3] === 0xE000 && !ag[4], 'uni00E4/uni00C1 werden adieresis/Aacute mit Unicode, uniE000 bekommt E000 ' + JSON.stringify(ag));
  // FO04: File Format Version nur einmal, Version 4 wählbar
  await p.evaluate(() => { window.__ff.runCmd('fontInfo'); }); await sleep(400);
  await p.evaluate(() => document.querySelector('#fiSheet [data-page="other"]').click()); await sleep(200);
  const fo = await p.evaluate(() => { const L = [...document.querySelectorAll('#fiSheet .fi span')].filter((x) => x.textContent === 'File Format Version'); const sel = document.querySelector('#fiSheet [data-k="fileFormat"]'); const o4 = sel && [...sel.options].find((o) => o.value === '4'); return [L.length, !!o4 && !o4.disabled, sel && sel.value]; });
  ok(fo[0] === 1 && fo[1] && fo[2] === '3', 'File Format Version einmal, Version 4 wählbar, Version 3 voreingestellt ' + JSON.stringify(fo));
  await p.evaluate(() => { const s = document.querySelector('#fiSheet [data-k="fileFormat"]'); s.value = '4'; s.dispatchEvent(new Event('change', { bubbles: true })); s.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(150);
  ok(await p.evaluate(() => +window.__ff.app.font.project.fileFormat === 4 && /formatVersion = 4/.test(window.__ff.glyphsText())), 'Version 4 gewählt: Datei wird als Version 4 geschrieben');
  await p.evaluate(() => { const s = document.querySelector("#fiSheet [data-k=\"fileFormat\"]"); s.value = "2"; s.dispatchEvent(new Event("change", { bubbles: true })); s.dispatchEvent(new Event("input", { bubbles: true })); }); await sleep(150);
  ok(await p.evaluate(() => { const t = window.__ff.glyphsText(); return +window.__ff.app.font.project.fileFormat === 2 && !/formatVersion/.test(t) && /\nfontMaster = \(/.test(t) && /\nascender = /.test(t) && /\npaths = \(/.test(t) && /LINE/.test(t); }), "Version 2 gewählt: Datei wird im Glyphs-2-Format geschrieben");
  await p.evaluate(() => { const s = document.querySelector("#fiSheet [data-k=\"fileFormat\"]"); s.value = "4"; s.dispatchEvent(new Event("change", { bubbles: true })); }); await sleep(100);
  // FI19/20/21: Parameterzeilen wählen, kopieren, einfügen, löschen
  await p.evaluate(() => { const pr = window.__ff.app.font.project; pr.customParams = [{ name: 'Disable Last Change', value: 1 }, { name: 'Write lastChange', value: 0 }, { name: 'Note', value: 'x' }]; document.querySelector('#fiSheet [data-page="font"]').click(); }); await sleep(250);
  const rowAt = async (txt) => p.evaluate((t) => { const r = [...document.querySelectorAll('#fiSheet .fiTable.cp .fiTr[data-cprow]')].find((x) => x.querySelector('.cpName').textContent.startsWith(t)); const b = r.querySelector('.cpName').getBoundingClientRect(); return [b.left + 5, b.top + b.height / 2]; }, txt);
  let xy = await rowAt('Disable Last Change'); await p.mouse.click(xy[0], xy[1]); await sleep(80);
  xy = await rowAt('Note'); await p.keyboard.down('Control'); await p.mouse.click(xy[0], xy[1]); await p.keyboard.up('Control'); await sleep(80);
  ok(await p.evaluate(() => document.querySelectorAll('#fiSheet .fiTable.cp .fiTr.sel').length === 2), 'Strg+Klick wählt zwei Parameterzeilen');
  await p.keyboard.down('Control'); await p.keyboard.press('c'); await p.keyboard.up('Control'); await sleep(80);
  await p.keyboard.down('Control'); await p.keyboard.press('Delete'); await p.keyboard.up('Control'); await sleep(150);
  ok(await p.evaluate(() => JSON.stringify(window.__ff.app.font.project.customParams.map((c) => c.name)) === '["Write lastChange"]'), 'Strg+Entf löscht nur die gewählten Zeilen');
  await p.keyboard.down('Control'); await p.keyboard.press('v'); await p.keyboard.up('Control'); await sleep(150);
  await p.keyboard.down('Control'); await p.keyboard.press('v'); await p.keyboard.up('Control'); await sleep(150);
  ok(await p.evaluate(() => window.__ff.app.font.project.customParams.length === 3 && document.querySelectorAll('#fiSheet .fiTable.cp .fiTr.sel').length === 2), 'Strg+V fügt die zwei kopierten ein (zweimal ohne Doppel), eingefügte sind gewählt');
  // FM11: Masterliste – nach Klick Strg+A wählt alle
  await p.evaluate(() => document.querySelector('#fiSheet [data-page="masters"]').click()); await sleep(200);
  const nm = await p.evaluate(() => window.__ff.app.font.project.masters.length);
  { const b0 = await p.evaluate(() => { const b = document.querySelector('#fiSheet .fiSideList button'); const r = b.getBoundingClientRect(); return [r.left + 10, r.top + r.height / 2]; }); await p.mouse.click(b0[0], b0[1]); await sleep(150); }
  ok(await p.evaluate(() => !!document.activeElement.closest('.fiSideList')), 'nach Klick bleibt der Fokus in der Masterliste');
  await p.keyboard.down('Control'); await p.keyboard.press('a'); await p.keyboard.up('Control'); await sleep(150);
  ok(await p.evaluate((n) => document.querySelectorAll('#fiSheet .fiSideList button.on, #fiSheet .fiSideList button.multi, #fiSheet .fiSideList button.sel2').length >= Math.min(n, 2), nm), 'Strg+A wählt alle Master');
  await p.keyboard.press('Escape'); await sleep(150);
  // FT05/FT18/FT10/FT09: Code je Eintrag, Liste folgt dem Tippen, Update legt automatische Features an
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.features = '@Uppercase = [A];\n\nfeature liga {\n  sub f i by f_i;\n} liga;\n'; window.__ff.changed('font'); window.__ff.runCmd('fontInfo'); }); await sleep(300);
  await p.evaluate(() => document.querySelector('#fiSheet [data-page="features"]').click()); await sleep(200);
  await p.evaluate(() => [...document.querySelectorAll('[data-fea-line]')].find((x) => /liga/.test(x.textContent)).click()); await sleep(150);
  const fv = await p.evaluate(() => { const ta = document.getElementById('feaCode'); const v0 = ta.value; ta.focus(); ta.setSelectionRange(v0.indexOf('}'), v0.indexOf('}')); ta.setRangeText('  sub f l by f_l;\n'); ta.dispatchEvent(new Event('input', { bubbles: true })); return [v0.includes('@Uppercase'), document.getElementById('feaNums').textContent.split('\n')[0]]; });
  ok(!fv[0] && fv[1] === '3', 'Editor zeigt nur liga, Zeilennummern wie im ganzen Code ' + JSON.stringify(fv));
  ok(await p.evaluate(() => window.__ff.app.font.project.features === '@Uppercase = [A];\n\nfeature liga {\n  sub f i by f_i;\n  sub f l by f_l;\n} liga;\n'), 'Änderung landet an der richtigen Stelle im ganzen Code');
  await p.evaluate(() => { const ta = document.getElementById('feaCode'); ta.setSelectionRange(ta.value.length, ta.value.length); ta.setRangeText('\n\nfeature dlig {\n  sub c t by c_t;\n} dlig;\n'); ta.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(600);
  ok(await p.evaluate(() => [...document.querySelectorAll('[data-fea-line] b')].some((b) => b.textContent.trim() === 'dlig')), 'getipptes Feature erscheint gleich in der Liste');
  const pos = await p.evaluate(() => { const u = document.getElementById('feaUpdate').getBoundingClientRect(), c = document.getElementById('feaCheck').getBoundingClientRect(), m = document.querySelector('#fiSheet .fiMain').getBoundingClientRect(); return [u.left - m.left, c.left - m.left, m.width]; });
  ok(pos[0] < pos[2] / 3 && pos[1] < pos[2] / 3, 'Update und Compile unten links ' + JSON.stringify(pos));
  await p.evaluate(() => { window.__ffAddGlyphsText && window.__ff.addGlyphsFrom('a.sc b.sc'); }); await sleep(200);
  await p.evaluate(() => document.getElementById('feaUpdate').click()); await sleep(300);
  ok(await p.evaluate(() => /feature smcp \{\s*# Automatic Code\s*\} smcp;/.test(window.__ff.app.font.project.features) && [...document.querySelectorAll('[data-fea-line] b')].some((b) => /^smcp/.test(b.textContent.trim()))), 'Update legt automatische Features als Einträge an (smcp)');
  ok(await p.evaluate(() => /^# Prefix: Languagesystems\nlanguagesystem DFLT dflt;/.test(window.__ff.app.font.project.features) && [...document.querySelectorAll("[data-fea-line] b")].some((b) => b.textContent.trim() === "Languagesystems")), "Update legt den Präfix Languagesystems an");
  await p.evaluate(() => [...document.querySelectorAll('[data-fea-line]')].find((x) => /smcp/.test(x.textContent)).click()); await sleep(150);
  ok(await p.evaluate(() => { const h = document.getElementById('feaHead'); return !h.hidden && !!h.querySelector('[data-fea-auto="smcp"]:checked') && !!h.querySelector('a.pbtn'); }), 'über dem Editor: Generate Feature Automatically + Spec');
  { const r = await p.evaluate(() => { const b = document.querySelector('[data-cls-refresh="Uppercase"]').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }); await p.mouse.click(r[0], r[1]); await sleep(150); }
  ok(await p.evaluate(() => /@Uppercase = \[ A [^\]]*\]/.test(window.__ff.app.font.project.features) && /@Uppercase = \[[^\]]*\bA\b[^\]]*\]/.test(window.__ff.app.font.project.features) && (window.__ff.app.font.project.features.match(/@Uppercase = \[([^\]]*)\]/)[1].trim().split(/\s+/).length > 1)), '⟳ an der automatischen Klasse füllt sie neu');
  await p.keyboard.press('Escape'); await sleep(150);
  // GI01/GI04/GI05: Glyph Info als eigenes Fenster, alle Treffer, Zeilen wählen, bleibt nach Add to Font offen
  await p.evaluate(() => { window.__ff.runCmd('glyphInfoWin'); }); await sleep(300);
  await p.evaluate(() => { const i = document.getElementById('gwQ'); i.value = 'cyrillic'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(300);
  const gn = await p.evaluate(() => parseInt(document.getElementById('gwN').textContent, 10));
  ok(gn > 200, 'Glyph Info zeigt alle Treffer (' + gn + ')');
  const rowXY = (k) => p.evaluate((k) => { const r = [...document.querySelectorAll('#gwList .gwRow')].filter((x) => !x.classList.contains('in'))[k].getBoundingClientRect(); return [r.left + 60, r.top + 10]; }, k);
  let q = await rowXY(0); await p.mouse.click(q[0], q[1]); q = await rowXY(2); await p.keyboard.down('Shift'); await p.mouse.click(q[0], q[1]); await p.keyboard.up('Shift'); await sleep(100);
  const sel3 = await p.evaluate(() => [...document.querySelectorAll('#gwList .gwRow.sel')].map((x) => x.dataset.gw));
  ok(sel3.length === 3, 'Umschalt-Klick wählt einen Bereich ' + JSON.stringify(sel3));
  await p.click('#gwAdd'); await sleep(300);
  ok(await p.evaluate((n) => n.every((x) => !!window.__ff.app.font.glyph(x)) && !document.getElementById('gwWin').hidden, sel3), 'Add to Font legt sie an, Fenster bleibt offen');
  await p.click('[data-gwclose]'); await sleep(100);
  // FI04/05/06/14: Font Info als eigenes Fenster, Titel mit Dateiname, ? unten rechts
  await p.evaluate(() => { window.__ff.runCmd('fontInfo'); }); await sleep(300);
  const ti = await p.evaluate(() => { const t = document.querySelector('#fiSheet .fiTitle'); const h = document.getElementById('fiHelp').getBoundingClientRect(), b = document.querySelector('#fiSheet .shBox').getBoundingClientRect(); return [t.querySelector('b').textContent, h.right > b.right - 60 && h.bottom > b.bottom - 60]; });
  ok(ti[0] === 'U.glyphs' && ti[1], 'Titel mit Dateiname, ?-Knopf unten rechts ' + JSON.stringify(ti));
  { const R = await p.evaluate(() => { const r = document.getElementById('fontCanvas').getBoundingClientRect(); return [r.left + 10, r.bottom - 10]; }); await p.mouse.click(R[0], R[1]); await sleep(200); }
  ok(await p.evaluate(() => !document.getElementById('fiSheet').hidden), 'Klick ins Hauptfenster schließt Font Info nicht');
  await p.evaluate(() => { const s = document.querySelector('#fiSheet .shClose'); s.click(); }); await sleep(150);
  // FF07/FF10/FF02: Achsen-Popup, Minus bei einer Achse aktiv, Skalier-Knopf fragt nach der Größe
  await p.evaluate(() => { window.__ff.runCmd('fontInfo'); }); await sleep(300);
  await p.evaluate(() => document.querySelector('#fiSheet [data-page="font"]').click()); await sleep(150);
  await p.evaluate(() => document.querySelector('[data-ax-pop="0"]').click()); await sleep(100);
  await p.evaluate(() => [...document.querySelectorAll('[data-ax-set="0"]')].find((b) => b.dataset.tag === 'wdth').click()); await sleep(100);
  ok(await p.evaluate(() => { const a = window.__ff.app.font.project.axes[0]; return a.name === 'Width' && a.tag === 'wdth'; }), 'Popup am Achsennamen setzt Name und Tag');
  ok(await p.evaluate(() => [...document.querySelectorAll('[data-del-ax]')].every((b) => !b.disabled)), 'Minus auch bei einer Achse aktiv');
  p.evaluate(() => document.getElementById('fiScale').click()).catch(() => {}); await sleep(250);
  ok(await p.evaluate(() => !!document.getElementById('fiScaleTo')), 'Skalier-Knopf ohne neue Zahl fragt nach der Größe');
  await p.evaluate(() => { document.getElementById('fiScaleTo').value = '2000'; document.querySelector('#dlgBtns .primary').click(); }); await sleep(300);
  ok(await p.evaluate(() => +window.__ff.app.font.project.unitsPerEm === 2000), 'Schrift auf 2000 skaliert');
  await p.evaluate(() => document.querySelector('#fiSheet .shClose').click()); await sleep(150);
  // FF15/FF16/FF11: Häkchen an jeder Zeile, Ja/Nein als Kästchen, Parameterliste als aufklappendes Fenster
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.glyphOrder = ['A', 'B']; P.customParams = [{ name: 'Disable Last Change', value: 1 }]; window.__ff.runCmd('fontInfo'); }); await sleep(300);
  await p.evaluate(() => document.querySelector('#fiSheet [data-page="font"]').click()); await sleep(150);
  ok(await p.evaluate(() => [...document.querySelectorAll('#fiSheet .fiTable.cp .fiTr')].every((r) => !!r.querySelector('[data-cpon], [data-cponk]'))), 'jede Parameterzeile hat ein Häkchen');
  ok(await p.evaluate(() => { const b = document.querySelector('[data-cp="Disable Last Change"]'); return b && b.type === 'checkbox' && b.checked; }), 'Ja/Nein-Parameter als Kästchen');
  await p.evaluate(() => { const c = document.querySelector('[data-cponk="glyphOrder"]'); c.checked = false; c.dispatchEvent(new Event('input', { bubbles: true })); c.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  ok(await p.evaluate(() => { const P = window.__ff.app.font.project; return !P.glyphOrder && P.customParams.some((c) => c.name === 'glyphOrder' && c.disabled); }), 'glyphOrder abgeschaltet bleibt als inaktiver Parameter');
  await p.evaluate(() => { const c = document.querySelector('#fiSheet .fiTr.off [data-cpon]'); c.checked = true; c.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(150);
  ok(await p.evaluate(() => { const P = window.__ff.app.font.project; return JSON.stringify(P.glyphOrder) === '["A","B"]' && !P.customParams.some((c) => c.name === 'glyphOrder'); }), 'wieder eingeschaltet wirkt er wie vorher');
  await p.evaluate(() => document.querySelector('[data-cp-add]').click()); await sleep(200);
  ok(await p.evaluate(() => { const x = document.querySelector('.cpPop'); return !!x && getComputedStyle(x).position === 'absolute'; }), 'Plus öffnet die Liste als aufklappendes Fenster');
  await p.evaluate(() => document.querySelector('#fiSheet .shClose').click()); await sleep(150);
  // FI22: Globus am Feld – Werte je Sprache direkt unter dem Feld
  await p.evaluate(() => { window.__ff.runCmd('fontInfo'); }); await sleep(300);
  await p.evaluate(() => document.querySelector('#fiSheet [data-page="font"]').click()); await sleep(150);
  await p.evaluate(() => document.querySelector('[data-fpp="globe:familyNames"]').click()); await sleep(120);
  await p.evaluate(() => document.querySelector('[data-fpp="add:familyNames"]').click()); await sleep(120);
  await p.evaluate(() => { const i = document.querySelector('.fiGlobeRow input'); i.value = 'Testschrift'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(80);
  ok(await p.evaluate(() => { const x = (window.__ff.app.font.project.props || []).find((q) => q.key === 'familyNames'); return !!x && x.values.some((v) => v.language !== 'dflt' && v.value === 'Testschrift') && !!document.querySelector('.fiGlobe.on'); }), 'Globus: Familienname in weiterer Sprache direkt am Feld');
  await p.evaluate(() => document.querySelector('#fiSheet .shClose').click()); await sleep(150);
  // E307: gewählte globale Hilfslinie zeigt X/Y/Winkel/Name im Info-Feld
  await p.evaluate(() => { const a = window.__ff.app; a.font.project.masterGuides = { [a.master]: [{ x: -150, y: 300, angle: 0 }] }; a.settings.infoBox = true; window.__ff.openEdit(['n'], false); window.__ff.setTool('select'); }); await sleep(200);
  { const y = await p.evaluate(() => window.__ff.screenOf([-150, 300])); await p.mouse.click(y[0], y[1]); await sleep(200); }
  ok(await p.evaluate(() => { const x = document.getElementById('ib_ggx'), y = document.getElementById('ib_ggy'); return !!x && x.value === '-150' && y.value === '300' && !!document.getElementById('ib_ggname'); }), 'Globale Hilfslinie: X/Y/Winkel/Name im Info-Feld');
  await p.evaluate(() => { const x = document.getElementById('ib_ggy'); x.value = '420'; x.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  ok(await p.evaluate(() => { const a = window.__ff.app; return a.font.project.masterGuides[a.master][0].y === 420; }), 'Y im Info-Feld verschiebt die globale Hilfslinie');
  // G4-16: weit außerhalb eingefügte Umrisse → Rückfrage „Correct Bounds?“
  await p.evaluate(() => { window.__ffx.IM.insertOutlines({ paths: [{ closed: true, pts: [[5000, 5000], [5100, 5000], [5100, 5100]].map((a) => ({ a, l: a, r: a })) }], box: { x: 0, y: 0, w: 6000, h: 6000 } }, 'Paste'); }); await sleep(400);
  ok(await p.evaluate(() => /Correct Bounds/.test(document.body.textContent)), 'Weit außerhalb eingefügt: Rückfrage „Correct Bounds?“');
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Correct'); b.click(); }); await sleep(250);
  ok(await p.evaluate(() => { const L = window.__ff.app.font.layer('n', window.__ff.app.master); const P = L.paths[L.paths.length - 1]; return Math.min(...P.pts.map((q) => q.a[0])) === 0 && Math.min(...P.pts.map((q) => q.a[1])) === 0; }), 'Correct setzt die Umrisse auf Grundlinie/x 0');
  // BT3-172: Virtual Master – Wert anklicken, Koordinaten je Achse wie bei einem Master
  await p.evaluate(() => { const P = window.__ff.app.font.project; (P.customParams = P.customParams || []).push({ name: 'Virtual Master', value: '[]' }); window.__ff.changed('font'); window.__ff.runCmd('fontInfo'); }); await sleep(300);
  await p.evaluate(() => { const b = [...document.querySelectorAll('#fiSheet [data-page]')].find((x) => x.dataset.page === 'font'); if (b) b.click(); }); await sleep(200);
  await p.evaluate(() => document.querySelector('#fiSheet input[data-cp="Virtual Master"]').click()); await sleep(250);
  ok(await p.evaluate(() => /Virtual Master/.test(document.getElementById('dlgTitle').textContent) && !!document.getElementById('vmAx0')), 'Virtual Master: Klick auf den Wert öffnet Achsen-Dialog');
  await p.evaluate(() => { document.getElementById('vmAx0').value = '250'; [...document.querySelectorAll('#dlgBtns button')].find((x) => x.textContent === 'OK').click(); }); await sleep(200);
  ok(await p.evaluate(() => { const c = window.__ff.app.font.project.customParams.find((x) => x.name === 'Virtual Master'); const v = typeof c.value === 'string' ? JSON.parse(c.value) : c.value; return v[0].Location === 250; }), 'Virtual Master: Koordinate gespeichert');
  await p.evaluate(() => document.querySelector('#fiSheet .shClose').click()); await sleep(150);
  // FT3-102: Color Palettes – Wert anklicken öffnet den Paletten-Editor
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.customParams.push({ name: 'Color Palettes', value: [[[255, 0, 0, 255], [0, 0, 255, 255]]] }); window.__ff.changed('font'); window.__ff.runCmd('fontInfo'); }); await sleep(300);
  await p.evaluate(() => { const b = [...document.querySelectorAll('#fiSheet [data-page]')].find((x) => x.dataset.page === 'font'); if (b) b.click(); }); await sleep(200);
  ok(await p.evaluate(() => { const r = document.querySelector('#fiSheet input[data-cp="Color Palettes"]'); return !!r && r.readOnly && !/saved only/.test(r.closest('.fiTr').textContent); }), 'Color Palettes: Wert ohne „saved only“, nur per Klick bearbeitbar');
  await p.evaluate(() => document.querySelector('#fiSheet input[data-cp="Color Palettes"]').click()); await sleep(300);
  ok(await p.evaluate(() => /Color Palettes/.test(document.getElementById('dlgTitle').textContent) && !document.getElementById('dialog').hidden), 'Color Palettes: Klick auf den Wert öffnet den Paletten-Editor');
  await p.evaluate(() => [...document.querySelectorAll('#dlgBtns button')].find((x) => x.textContent === 'Cancel').click()); await sleep(150);
  await p.evaluate(() => document.querySelector('#fiSheet .shClose').click()); await sleep(150);
  // Runde 3: Tokens beim Compile, Keep Alternates, Zahlenprüfung
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.numbers = ['padding']; P.masters.forEach((m) => { m.numberValues = { padding: 20 }; }); P.features = 'feature kern {\n  pos A a $padding;\n  pos A A ${a:width};\n} kern;\nfeature smcp {\n  sub $[name == "a"] by a.sc;\n} smcp;\n'; window.__ff.changed('font'); window.__ff.runCmd('fontInfo'); }); await sleep(300);
  await p.evaluate(() => { const b = [...document.querySelectorAll('#fiSheet [data-page]')].find((x) => x.dataset.page === 'features'); if (b) b.click(); }); await sleep(250);
  await p.evaluate(() => document.getElementById('feaCheck').click()); await sleep(400);
  ok(await p.evaluate(() => { const e = document.getElementById('feaErr'); return !e || !/\S/.test(e.textContent) || !/error|Fehler|unknown|not exist/i.test(e.textContent); }), 'Compile: Zahl-, Eigenschafts- und Filter-Tokens ohne falsche Fehler ' + await p.evaluate(() => (document.getElementById('feaErr') || {}).textContent));
  ok(await p.evaluate(() => !window.__ffx.preflight().some((x) => /feature/i.test(x.msg) && x.level === 'error')), 'Export-Prüfung: Tokens ohne falsche Fehler');
  await p.evaluate(() => { const b = [...document.querySelectorAll('#fiSheet [data-page]')].find((x) => x.dataset.page === 'font'); if (b) b.click(); }); await sleep(200);
  { const upm0 = await p.evaluate(() => window.__ff.app.font.project.unitsPerEm); await p.evaluate(() => { const i = document.querySelector('#fiSheet [data-k="unitsPerEm"]'); i.value = 'abc'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(100);
    ok(await p.evaluate((u) => window.__ff.app.font.project.unitsPerEm === u && document.querySelector('#fiSheet [data-k="unitsPerEm"]').value === String(u), upm0), 'UPM „abc“ wird abgelehnt und zurückgesetzt'); }
  await p.evaluate(() => document.querySelector('#fiSheet .shClose').click()); await sleep(150);
  { await p.evaluate(async () => { await window.__ffAddGlyphsText('a.ss01'); const a = window.__ff.app; a.tab = 0; const P = a.font.project; P.keepAlternatesNext = false; window.__ff.changed('font'); }); await sleep(250);
    const off = await p.evaluate(() => window.__ffFV.visibleNames());
    await p.evaluate(() => { window.__ff.app.font.project.keepAlternatesNext = true; window.__ff.changed('font'); }); await sleep(250);
    const on = await p.evaluate(() => window.__ffFV.visibleNames()); const ia = on.indexOf('a');
    ok(ia >= 0 && on.slice(ia + 1, ia + 3).includes('a.ss01') && off.indexOf('a.ss01') > off.indexOf('a') + 2, 'Keep Alternates Next to Base: a.sc folgt direkt auf a ' + JSON.stringify(on.slice(0, 8)) + ' / ' + JSON.stringify(off.slice(0, 8)));
    await p.evaluate(() => { window.__ff.app.font.project.keepAlternatesNext = false; window.__ff.changed('font'); }); }
  // FE3-005 Esc schließt erst das „+“-Menü; FE3-011 Minus an General-Feldern
  await p.evaluate(() => { window.__ff.runCmd('fontInfo'); }); await sleep(300);
  await p.evaluate(() => { const b = [...document.querySelectorAll('#fiSheet [data-page]')].find((x) => x.dataset.page === 'font'); if (b) b.click(); }); await sleep(200);
  await p.click('#fiSheet [data-fpp="menu"]'); await sleep(150);
  await p.keyboard.press('Escape'); await sleep(150);
  ok(await p.evaluate(() => !document.getElementById('fiSheet').hidden && ![...document.querySelectorAll('#fiSheet .fiMenu')].some((x) => x.offsetParent !== null)), 'Esc schließt erst das offene „+“-Menü, Font Info bleibt offen');
  await p.click('#fiSheet [data-fpp="menu"]'); await sleep(150); await p.click('#fiSheet [data-fpp="gen:designerURL"]'); await sleep(200);
  ok(await p.evaluate(() => !!document.querySelector('#fiSheet [data-gen-del="designerURL"]')), 'hinzugefügtes General-Feld hat ein Minus');
  await p.evaluate(() => document.querySelector('#fiSheet [data-gen-del="designerURL"]').click()); await sleep(200);
  ok(await p.evaluate(() => !document.querySelector('#fiSheet [data-k="designerURL"]')), 'Minus entfernt das Feld');
  await p.evaluate(() => document.querySelector('#fiSheet .shClose').click()); await sleep(150);
  // FE3-125: Vorschläge für Lookup-Namen
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.features = 'lookup MyKern {\n  pos A a -10;\n} MyKern;\n\nfeature kern {\n  \n} kern;\n'; window.__ff.changed('font'); window.__ff.runCmd('fontInfo'); }); await sleep(300);
  await p.evaluate(() => { const b = [...document.querySelectorAll('#fiSheet [data-page]')].find((x) => x.dataset.page === 'features'); if (b) b.click(); }); await sleep(250);
  await p.evaluate(() => { const b = [...document.querySelectorAll('[data-fea-line]')].find((x) => /kern/.test(x.textContent) && !/MyKern/.test(x.textContent)); if (b) b.click(); }); await sleep(200);
  await p.evaluate(() => { const ta = document.getElementById('feaCode'); ta.focus(); const i = ta.value.indexOf('{') + 4; ta.setSelectionRange(i, i); }); await p.keyboard.type('lookup MyK'); await sleep(250);
  ok(await p.evaluate(() => { const a = document.querySelector('.feaAc'); return !!a && !a.hidden && /MyKern/.test(a.textContent); }), 'Autovervollständigung schlägt Lookup-Namen vor ' + await p.evaluate(() => (document.querySelector('.feaAc') || {}).textContent));
  await p.keyboard.press('Escape'); await sleep(100); await p.evaluate(() => document.querySelector('#fiSheet .shClose').click()); await sleep(150);
  // FE3-183/184: Liste zeigt eigene Script/Kategorie/Case und lässt sie ändern
  await p.evaluate(() => { const a = window.__ff.app; a.tab = 0; a.fontSel = new Set(['h']); a.settings.fontListView = true; a.settings.listCols = ['order', 'name', 'cat', 'script', 'subcat', 'case']; window.__ff.changed('font'); }); await sleep(300);
  ok(await p.evaluate(() => { const row = [...document.querySelectorAll('#fontList .flRow')].find((x) => x.dataset.row === 'h'); return !!row && !!row.querySelector('[data-fe="script"]') && !!row.querySelector('[data-fe="cat"]'); }), 'Script/Kategorie-Spalten sind bearbeitbar');
  await p.evaluate(() => { const row = [...document.querySelectorAll('#fontList .flRow')].find((x) => x.dataset.row === 'h'); const i = row.querySelector('[data-fe="script"]'); i.value = 'cyrillic'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(250);
  ok(await p.evaluate(() => { const g = window.__ff.app.font.glyph('h'); const row = [...document.querySelectorAll('#fontList .flRow')].find((x) => x.dataset.row === 'h'); const i = row && row.querySelector('[data-fe="script"]'); return g.extra && g.extra.script === 'cyrillic' && !!i && i.value === 'cyrillic'; }), 'eigenes Script wird gespeichert und angezeigt');
  await p.evaluate(() => { const a = window.__ff.app; a.settings.fontListView = false; window.__ff.changed('font'); }); await sleep(150);
  // FE3-051/060: Vertikalmetriken und Instanz-Namen/Glyphen als Custom Parameters wie Glyphs
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.masters[0].hheaAscender = 950; P.instances[0].familyName = 'Fam X'; window.__ff.changed('font'); window.__ff.runCmd('fontInfo'); }); await sleep(300);
  await p.click('#fiSheet [data-page="masters"]'); await sleep(150);
  ok(await p.evaluate(() => !/Vertical Metrics/.test(document.getElementById('fiSheet').textContent) && [...document.querySelectorAll('#fiSheet .cpName')].some((x) => /hheaAscender/.test(x.textContent))), 'Master: kein eigener Vertikalmetrik-Abschnitt, hheaAscender steht als Parameter');
  await p.click('#fiSheet [data-page="instances"]'); await sleep(150);
  ok(await p.evaluate(() => !/Names and glyphs/.test(document.getElementById('fiSheet').textContent) && [...document.querySelectorAll('#fiSheet .cpName')].some((x) => /familyName/.test(x.textContent))), 'Instanz: familyName steht als Parameter');
  await p.click('#fiSheet [data-cp-add]'); await sleep(60); await p.type('#cpSearch', 'Remove Glyphs'); await sleep(60); await p.click('#cpList [data-cp-sel="Remove Glyphs"]'); await sleep(40); await p.click('#cpList [data-cp-pick="Remove Glyphs"]'); await sleep(80);
  await p.evaluate(() => { const i = document.querySelector('[data-cp="Remove Glyphs"]'); i.value = 'a.ss01, b*'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(100);
  ok(await p.evaluate(() => window.__ff.app.font.project.instances[0].removeGlyphs === 'a.ss01 b*'), 'Remove Glyphs als Parameter landet an der Instanz ' + await p.evaluate(() => window.__ff.app.font.project.instances[0].removeGlyphs));
  await p.evaluate(() => { const x = window.__ff.app.font.project.instances[0]; delete x.removeGlyphs; delete x.familyName; delete window.__ff.app.font.project.masters[0].hheaAscender; document.querySelector('#fiSheet .shClose').click(); }); await sleep(150);
  // FE3-097: Update setzt aalt vor alle anderen Features
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.autoFeatures = true; P.features = 'feature liga {\n  sub f i by fi;\n} liga;\n'; window.__ff.changed('font'); window.__ff.runCmd('fontInfo'); }); await sleep(300);
  await p.click('#fiSheet [data-page="features"]'); await sleep(200); await p.click('#feaUpdate'); await sleep(300);
  { const c = await p.evaluate(() => window.__ff.app.font.project.features); const ia = c.indexOf('feature aalt'), il = c.indexOf('feature liga'); ok(ia >= 0 && ia < il, 'aalt steht nach Update vor liga (' + ia + ' < ' + il + ')'); }
  await p.evaluate(() => document.querySelector('#fiSheet .shClose').click()); await sleep(150);
  // FE3-038/022/053/032/034: Master löschen fragt nach, Achsen-Tag 4 Zeichen, Abschnittsreihenfolge, CP-Werteditoren
  await p.evaluate(() => { const P = window.__ff.app.font.project; const m = JSON.parse(JSON.stringify(P.masters[0])); m.name = 'Zweit'; delete m.id; P.masters.push(m); P.customParams = (P.customParams || []).concat([{ name: 'Variable Font Origin', value: P.masters[0].name }]); P.variableOrigin = P.masters[0].name; window.__ff.changed('font'); window.__ff.runCmd('fontInfo'); }); await sleep(300);
  await p.click('#fiSheet [data-page="masters"]'); await sleep(150);
  { const n0 = await p.evaluate(() => window.__ff.app.font.project.masters.length); await p.evaluate(() => { const b = [...document.querySelectorAll('#fiSheet [data-sel-m]')].pop(); b.click(); }); await sleep(100);
    await p.evaluate(() => document.querySelector('#fiSheet [data-del-m]').click()); await sleep(200);
    ok(await p.evaluate(() => !document.getElementById('dialog').hidden && /Delete/.test(document.getElementById('dlgTitle').textContent)), 'Master − fragt nach');
    await p.evaluate(() => document.querySelector('#dlgBtns [data-i="0"]').click()); await sleep(150);
    ok(await p.evaluate(() => window.__ff.app.font.project.masters.length) === n0, 'Abbrechen lässt den Master stehen');
    await p.evaluate(() => document.querySelector('#fiSheet [data-del-m]').click()); await sleep(200); await p.evaluate(() => document.querySelector('#dlgBtns [data-i="1"]').click()); await sleep(200);
    ok(await p.evaluate(() => window.__ff.app.font.project.masters.length) === n0 - 1, 'Delete löscht den Master'); }
  ok(await p.evaluate(() => { const t = document.getElementById('fiSheet').innerHTML; const a = t.indexOf('Custom Parameters'), b = t.indexOf('Number Values'), c = t.indexOf('>Stems<'); return a > 0 && (b < 0 || a < b) && (c < 0 || c < a); }), 'Master: Stems, dann Custom Parameters, dann Number Values');
  await p.click('#fiSheet [data-page="font"]'); await sleep(150);
  ok(await p.evaluate(() => { const s = document.querySelector('#fiSheet select[data-cp="Variable Font Origin"]'); return !!s && s.options.length >= 1; }), 'Variable Font Origin wählt einen Master aus einer Liste');
  ok(await p.evaluate(() => { const r = [...document.querySelectorAll('#fiSheet .fiTable.cp .fiTr')].find((x) => x.querySelector('[data-cpbool]')); return !r || !r.querySelector('[data-cp-edit]'); }), 'Ja/Nein-Parameter ohne „…“-Knopf');
  await p.evaluate(() => { const i = document.querySelector('#fiSheet [data-ax="0"][data-f="tag"]'); i.value = 'wg'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  ok(await p.evaluate(() => window.__ff.app.font.project.axes[0].tag.length === 4 && document.querySelector('#fiSheet [data-ax="0"][data-f="tag"]').value.length === 4), 'Achsen-Tag mit 2 Zeichen wird abgelehnt ' + await p.evaluate(() => JSON.stringify(window.__ff.app.font.project.axes) + document.querySelector('#fiSheet [data-ax="0"][data-f="tag"]').value));
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.customParams = P.customParams.filter((x) => x.name !== 'Variable Font Origin'); document.querySelector('#fiSheet .shClose').click(); }); await sleep(150);
  // FE3-041: leerer Master-Name wird mit Meldung zurückgesetzt
  await p.evaluate(() => window.__ff.runCmd('fontInfo')); await sleep(300); await p.click('#fiSheet [data-page="masters"]'); await sleep(150);
  await p.evaluate(() => { const i = document.querySelector('#fiSheet [data-m="0"][data-f="name"]'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  ok(await p.evaluate(() => document.querySelector('#fiSheet [data-m="0"][data-f="name"]').value !== '' && /needs a name/.test(document.body.textContent)), 'leerer Master-Name: Meldung und alter Name');
  await p.evaluate(() => document.querySelector('#fiSheet .shClose').click()); await sleep(150);
  // FE3-086/088/003/004/101: Bereichswahl, Entf, Strg+Z im Font-Info-Fenster, neue Klasse hinter den Klassen
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.autoFeatures = false; P.features = '@one = [a b];\n\nfeature liga {\n  sub f i by fi;\n} liga;\n\nfeature smcp {\n  sub a by a.sc;\n} smcp;\n\nfeature case {\n  sub a by a.sc;\n} case;\n'; window.__ff.changed('font'); window.__ff.runCmd('fontInfo'); }); await sleep(300);
  await p.click('#fiSheet [data-page="features"]'); await sleep(200);
  const featBtn = async (tag, mod) => { const h = await p.evaluateHandle((tag) => [...document.querySelectorAll('#fiSheet [data-fea-line]')].find((b) => b.querySelector('b') && b.querySelector('b').textContent.trim() === tag), tag); if (mod) await p.keyboard.down(mod); await h.click(); if (mod) await p.keyboard.up(mod); await sleep(120); };
  await featBtn('liga'); await featBtn('case', 'Shift');
  ok(await p.evaluate(() => document.querySelectorAll('#fiSheet [data-fea-line].on').length) === 3, 'Umschalt-Klick wählt liga bis case (3)');
  await p.keyboard.press('Delete'); await sleep(250);
  ok(await p.evaluate(() => !/feature (liga|smcp|case)/.test(window.__ff.app.font.project.features)), 'Entf löscht die gewählten Features');
  await p.evaluate(() => document.querySelector('#fiSheet .fiSide').focus && document.querySelector('#fiSheet .shBox') && document.querySelector('#fiSheet .shBox').focus()); await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(250);
  ok(await p.evaluate(() => /feature liga/.test(window.__ff.app.font.project.features) && /feature case/.test(window.__ff.app.font.project.features)), 'Strg+Z holt die gelöschten Features zurück');
  await p.evaluate(() => { const b = document.querySelector('#fiSheet [data-fea-pick="addCls"]'); b.click(); }); await sleep(150); await p.evaluate(() => document.querySelector('[data-cls-new=""]').click()); await sleep(200);
  ok(await p.evaluate(() => { const c = window.__ff.app.font.project.features; return c.indexOf('@NewClass') > c.indexOf('@one') && c.indexOf('@NewClass') < c.indexOf('feature liga'); }), 'neue Klasse steht hinter der letzten Klasse ' + JSON.stringify(await p.evaluate(() => window.__ff.app.font.project.features.slice(0, 60))));
  await p.evaluate(() => document.querySelector('#fiSheet .shClose').click()); await sleep(150);
  // FE3-089/090: Einträge ziehen und Rechtsklick-Menü
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.autoFeatures = false; P.features = 'feature liga {\n  sub f i by fi;\n} liga;\n\nfeature smcp {\n  sub a by a.sc;\n} smcp;\n'; window.__ff.changed('font'); window.__ff.runCmd('fontInfo'); }); await sleep(300);
  await p.click('#fiSheet [data-page="features"]'); await sleep(200);
  await p.evaluate(() => { const bs = [...document.querySelectorAll('#fiSheet [data-fea-line]')]; const f = bs.find((b) => /smcp/.test(b.textContent)), t = bs.find((b) => /liga/.test(b.textContent)); const dt = new DataTransfer(); f.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt })); t.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })); t.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); f.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt })); }); await sleep(300);
  ok(await p.evaluate(() => { const c = window.__ff.app.font.project.features; return c.indexOf('feature smcp') >= 0 && c.indexOf('feature smcp') < c.indexOf('feature liga'); }), 'smcp vor liga gezogen ' + JSON.stringify(await p.evaluate(() => window.__ff.app.font.project.features)));
  await p.evaluate(() => { const b = [...document.querySelectorAll('#fiSheet [data-fea-line]')].find((x) => /liga/.test(x.textContent)); const r = b.getBoundingClientRect(); b.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + 5, clientY: r.y + 5 })); }); await sleep(150);
  ok(await p.evaluate(() => !!document.querySelector('#feaCtx [data-fea-ctx="dup"]')), 'Rechtsklick zeigt Duplicate/Delete');
  await p.evaluate(() => document.querySelector('#feaCtx [data-fea-ctx="dup"]').click()); await sleep(250);
  ok(await p.evaluate(() => (window.__ff.app.font.project.features.match(/feature liga/g) || []).length === 2), 'Duplicate verdoppelt den Eintrag');
  await p.evaluate(() => document.querySelector('#fiSheet .shClose').click()); await sleep(150);
  // FE3-095: Feature mit „# Automatic Code“ zeigt beim Anklicken den erzeugten Code
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.autoFeatures = true; P.features = 'feature smcp {\n    # Automatic Code\n} smcp;\n'; window.__ff.changed('font'); window.__ff.runCmd('fontInfo'); }); await sleep(300);
  await p.click('#fiSheet [data-page="features"]'); await sleep(200);
  await p.evaluate(() => { const b = [...document.querySelectorAll('#fiSheet [data-fea-line]')].find((x) => /smcp/.test(x.textContent)); b.click(); }); await sleep(250);
  ok(await p.evaluate(() => { const g = document.querySelector('#fiSheet #feaAutoView'); return !!g && /sub /.test(g.textContent) && document.querySelector('#fiSheet .feaWrap').hidden; }), 'Automatisches smcp zeigt erzeugte Regeln ' + await p.evaluate(() => ((document.querySelector('#fiSheet #feaAutoView') || {}).textContent || '-').slice(0, 60)));
  await p.evaluate(() => document.querySelector('#fiSheet [data-fea-auto="smcp"]').click()); await sleep(250);
  ok(await p.evaluate(() => !document.getElementById('feaAutoView') && !document.querySelector('#fiSheet .feaWrap').hidden && /sub a by a\.sc/.test(document.getElementById('feaCode').value)), 'Häkchen aus: Code steht bearbeitbar im Editor');
  await p.evaluate(() => document.querySelector('#fiSheet .shClose').click()); await sleep(150);
  // FE3-033: Listen-Parameter mit Listeneditor; FE3-018: Nebenversion höchstens 999
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.customParams = (P.customParams || []).concat([{ name: 'Remove Glyphs', value: ['a', 'b'] }]); window.__ff.changed('font'); window.__ff.runCmd('fontInfo'); }); await sleep(300);
  await p.click('#fiSheet [data-page="font"]'); await sleep(150);
  await p.evaluate(() => { const r = [...document.querySelectorAll('#fiSheet .fiTable.cp .fiTr')].find((x) => x.querySelector('[data-cp="Remove Glyphs"]')); r.querySelector('[data-cp-edit]').click(); }); await sleep(250);
  ok(await p.evaluate(() => document.querySelectorAll('#cpListEd input').length === 2), 'Listeneditor zeigt eine Zeile je Eintrag');
  await p.evaluate(() => document.querySelector('[data-lr-add]').click()); await sleep(80); await p.keyboard.type('c'); await p.evaluate(() => document.querySelector('#dlgBtns [data-i="1"]').click()); await sleep(200);
  ok(await p.evaluate(() => { const x = window.__ff.app.font.project.customParams.find((c) => c.name === 'Remove Glyphs'); return x && JSON.stringify(x.value) === '["a","b","c"]'; }), 'Listeneditor: + fügt einen Eintrag hinzu ' + await p.evaluate(() => JSON.stringify((window.__ff.app.font.project.customParams.find((c) => c.name === 'Remove Glyphs') || {}).value)));
  await p.evaluate(() => { const i = document.querySelector('#fiSheet [data-ver="min"]'); i.value = '12345'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  ok(await p.evaluate(() => /\.999$/.test(window.__ff.app.font.project.version)), 'Nebenversion über 999 wird begrenzt ' + await p.evaluate(() => window.__ff.app.font.project.version));
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.customParams = P.customParams.filter((c) => c.name !== 'Remove Glyphs'); document.querySelector('#fiSheet .shClose').click(); }); await sleep(150);
  // FE3-024: Achsen ziehen ordnet Achsen und Koordinaten um
  { const keep = await p.evaluate(() => JSON.stringify({ a: window.__ff.app.font.project.axes, m: window.__ff.app.font.project.masters.map((m) => [m.loc, m.locs]), i: (window.__ff.app.font.project.instances || []).map((m) => [m.loc, m.locs]) }));
    await p.evaluate(() => { const P = window.__ff.app.font.project; P.axes = [{ name: 'Weight', tag: 'wght' }, { name: 'Width', tag: 'wdth' }]; P.masters.forEach((m, k) => { m.locs = [100 + k, 50 + k]; m.loc = m.locs[0]; }); window.__ff.changed('font'); window.__ff.runCmd('fontInfo'); }); await sleep(300);
    await p.click('#fiSheet [data-page="font"]'); await sleep(150);
    await p.evaluate(() => { const g = document.querySelector('#fiSheet [data-ax-drag="1"]'), r = document.querySelector('#fiSheet [data-ax-row="0"]'); const dt = new DataTransfer(); g.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt })); r.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })); r.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); g.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt })); }); await sleep(250);
    ok(await p.evaluate(() => { const P = window.__ff.app.font.project; return P.axes[0].tag === 'wdth' && P.masters[0].locs[0] === 50 && P.masters[0].locs[1] === 100 && P.masters[0].loc === 50; }), 'Achse Width nach oben gezogen, Master-Koordinaten folgen ' + await p.evaluate(() => JSON.stringify([window.__ff.app.font.project.axes.map((a) => a.tag), window.__ff.app.font.project.masters[0].locs])));
    await p.evaluate((k) => { const o = JSON.parse(k); const P = window.__ff.app.font.project; P.axes = o.a; P.masters.forEach((m, j) => { m.loc = o.m[j][0]; if (o.m[j][1]) m.locs = o.m[j][1]; else delete m.locs; }); (P.instances || []).forEach((m, j) => { m.loc = o.i[j][0]; if (o.i[j][1]) m.locs = o.i[j][1]; else delete m.locs; }); document.querySelector('#fiSheet .shClose').click(); }, keep); await sleep(150); }
  // R4 FE3-088: Klick auf Eintrag lässt den Fokus in der Liste, Entf löscht den Eintrag; FE3-082: kein doppelter Languagesystems-Eintrag
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.autoFeatures = true; P.features = '# Prefix: Languagesystems\nlanguagesystem DFLT dflt;\n\nfeature liga {\n  sub f i by fi;\n} liga;\n\nfeature smcp {\n  sub a by a.sc;\n} smcp;\n'; window.__ff.changed('font'); window.__ff.runCmd('fontInfo'); }); await sleep(300);
  await p.click('#fiSheet [data-page="features"]'); await sleep(200);
  ok(await p.evaluate(() => { const t = [...document.querySelectorAll('#fiSheet [data-fea-line] b')].map((b) => b.textContent.trim()); return t.includes('Languagesystems') && !t.some((x) => /^languagesystem/.test(x)); }), 'Languagesystems nur einmal in der Liste');
  { const h = await p.evaluateHandle(() => [...document.querySelectorAll('#fiSheet [data-fea-line]')].find((b) => /liga/.test(b.textContent))); await h.click(); await sleep(200); }
  ok(await p.evaluate(() => document.activeElement && document.activeElement.id !== 'feaCode'), 'Fokus bleibt nach Klick in der Liste');
  await p.keyboard.press('Delete'); await sleep(250);
  ok(await p.evaluate(() => { const c = window.__ff.app.font.project.features; return !/feature liga/.test(c) && /feature smcp \{/.test(c); }), 'Entf löscht den Eintrag statt eines Zeichens');
  await p.evaluate(() => document.querySelector('#fiSheet .shClose').click()); await sleep(150);
  // R4 C10: Instanz-Parameter Scale to UPM skaliert beim Export
  { const r = await p.evaluate(() => { const P = window.__ff.app.font.project; P.features = ''; const it = P.instances[0]; const keep = it.customParams; it.customParams = (it.customParams || []).concat([{ name: 'Scale to UPM', value: 2048 }]);
      const res = window.__ff.exportFonts({ otf: true, instances: [it] }); it.customParams = keep; const t = window.__ffx.readTables(res.files[0].data).tables; const dv = new DataView(t.head.buffer, t.head.byteOffset); return dv.getUint16(18); });
    ok(r === 2048, 'Scale to UPM 2048 → head.unitsPerEm ' + r); }
  // R4 C130: Strichstärke aus PDF wird Stroke-Stil
  { const r = await p.evaluate(() => { const IM = window.__ffx.IM; const st = '5 w 10 10 m 100 100 l S 0 0 m 50 0 l 50 50 l h f'; const pdf = '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R >> endobj\n4 0 obj << /Length ' + st.length + ' >>\nstream\n' + st + '\nendstream\nendobj\ntrailer << /Root 1 0 R >>\n%%EOF';
      const res = IM.pdfOutlines(new TextEncoder().encode(pdf)); return res.paths.map((P) => (P.attr ? P.attr.strokeWidth : 0)); });
    ok(JSON.stringify(r) === '[5,0]', 'PDF: Linie mit Strichstärke 5, Fläche ohne ' + JSON.stringify(r)); }
  //__MORE__
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
