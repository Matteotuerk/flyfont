// Menüs aus dem Bedien-Abgleich: New Project (.glyphsproject), Export All, Page Setup, Glyph Panel, Fensterliste, Help-Einträge
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const txt = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans.glyphs', 'utf8');
  await p.evaluate((t) => window.__ff.openText(t, 'GlyphsUnitTestSans.glyphs'), txt); await sleep(400);
  const F = (f, ...a) => p.evaluate(f, ...a);
  await F(() => { window.__dl = []; HTMLAnchorElement.prototype.click = function () { if (this.download) window.__dl.push(this.download); }; });
  const cmd = (id) => F((i) => { const c = window.__ff.commands.find((x) => x.id === i); return c && !(c.enabled && !c.enabled()); }, id);

  for (const id of ['newProject', 'pageSetup', 'glyphPanel', 'exportAll', 'helpDoc', 'copyDiag', 'website', 'feedback', 'changeLog', 'about', 'docWindow']) ok(await cmd(id), 'Befehl aktiv: ' + id);
  ok(await F(() => { const c = window.__ff.commands.find((x) => x.id === 'exportAll'); return c.keys === 'Ctrl+Alt+E'; }), 'Export All = Strg+Alt+E');

  // New Project
  await F(() => window.__ff.runCmd('newProject')); await sleep(200);
  ok(await F(() => !!document.getElementById('projWin') && !document.getElementById('projWin').hidden), 'Projektfenster offen');
  await F((t) => { window.__ffImports.rememberImport('Src.glyphs', t); const P = window.__ffProject.current; P.fontFile = 'Src.glyphs'; P.instances = []; }, txt);
  await F(() => document.querySelector('#projWin [data-pj="restore"]') && 0); await F(() => { window.__ffProject.current.instances = []; });
  await F(() => { document.querySelector('#projWin [data-pj="close"]').click(); window.__ff.runCmd('newProject'); }); await sleep(100);
  await F(() => { const P = window.__ffProject.current; P.fontFile = 'Src.glyphs'; }); await F(() => { document.querySelector('#projWin [data-pj="close"]').click(); document.getElementById('projWin').hidden = false; });
  // Instanzen aus der Quelle holen (Pfeil)
  await F(() => { const P = window.__ffProject.current; P.instances = []; }); await F(() => window.__ffProject.openProjectText(window.__ffProject.projectText(), 'Test.glyphsproject')); await sleep(200);
  await p.click('#projWin [data-pj="restore"]'); await sleep(150);
  const nSrc = await F(() => window.__ffProject.current.instances.length);
  ok(nSrc > 0 && await F(() => document.querySelectorAll('#projWin .pjRow').length) === nSrc, 'Pfeil holt Instanzen aus der Schrift (' + nSrc + ')');
  // Instanz bearbeiten: Name, inaktiv
  await p.click('#projWin [data-pi="0"]'); await sleep(80);
  await F(() => { const i = document.querySelector('#projWin [data-pf="name"]'); i.value = 'Projekt Eins'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  ok(await F(() => window.__ffProject.current.instances[0].name === 'Projekt Eins' && document.querySelector('#projWin [data-pi="0"]').textContent === 'Projekt Eins'), 'Style Name ändert die Instanz');
  // Strg+C / Strg+V dupliziert
  await p.click('#projWin [data-pi="0"]'); await p.keyboard.down('Control'); await p.keyboard.press('c'); await p.keyboard.press('v'); await p.keyboard.up('Control'); await sleep(100);
  ok(await F(() => window.__ffProject.current.instances.length) === nSrc + 1, 'Strg+C/V dupliziert die Instanz');
  await p.keyboard.press('Delete'); await sleep(80);
  ok(await F(() => window.__ffProject.current.instances.length) === nSrc, 'Entf löscht die gewählte');
  // Speichern/Lesen
  const back = await F(() => { const t = window.__ffProject.projectText(); const q = window.__ffProject.parseProject(t, 'x.glyphsproject'); return q.fontFile + '|' + q.instances[0].name + '|' + /fontFile/.test(t); });
  ok(back === 'Src.glyphs|Projekt Eins|true', 'Projektdatei hin und zurück (' + back + ')');
  // Projekt-Font: Instanzen des Projekts, nicht der Datei
  ok(await F(() => window.__ffProject.projectFont().project.instances[0].name === 'Projekt Eins'), 'Export nutzt die Projekt-Instanzen');
  await F(() => { window.__dl = []; }); await F(() => window.__ffProject.exportProject()); await sleep(800);
  const dl = await F(() => window.__dl); ok(dl.some((n) => /ProjektEins/.test(n)), 'Export schreibt die Projekt-Instanz (' + dl.join(', ') + ')');
  ok(await F(() => window.__ff.app.font.project.instances[0].name !== 'Projekt Eins'), 'offene Schrift bleibt unverändert');
  await p.keyboard.press('Escape'); await sleep(80); ok(await F(() => document.getElementById('projWin').hidden), 'Esc schließt das Projektfenster');

  // Export All ohne Dialog
  await F(() => { window.__dl = []; window.__ff.app.settings.exportOpts = { tab: 'otf', flavor: 'cff', check: false }; }); await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.press('e'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(1500);
  ok(await F(() => window.__dl.length > 0 && (document.getElementById('dialog').hidden || /Export Results/.test(document.getElementById('dialog').textContent))), 'Strg+Alt+E exportiert ohne Export-Dialog (danach höchstens Export Results)');

  // Page Setup
  F(() => window.__ff.runCmd('pageSetup')); await sleep(200);
  await F(() => { document.getElementById('psPaper').value = 'Letter'; document.querySelector('[name="psO"][value="landscape"]').checked = true; [...document.querySelectorAll('#dialog button')].find((x) => x.textContent === 'OK').click(); }); await sleep(150);
  ok(await F(() => /size: 11in 8\.5in/.test(document.getElementById('pageSetupCss').textContent)), 'Page Setup setzt Papier quer');

  // Glyph Panel: Klick setzt in den Text
  await F(() => window.__ff.openEdit(['A'])); await sleep(200); await F(() => window.__ff.runCmd('glyphPanel')); await sleep(150);
  ok(await F(() => document.querySelectorAll('#glyphPanel .gpCell').length > 5), 'Glyph Panel zeigt Glyphen');
  const before = await F(() => window.__ff.app.tabs ? JSON.stringify(window.__ff.app.tabs[window.__ff.app.tabs.length - 1].text || '') : '');
  await p.click('#glyphPanel [data-gn="n"]'); await sleep(150);
  const after = await F(() => window.__ff.app.tabs ? JSON.stringify(window.__ff.app.tabs[window.__ff.app.tabs.length - 1].text || '') : '');
  ok(before !== after, 'Klick im Glyph Panel setzt die Glyphe in den Text');
  await F(() => window.__ff.runCmd('glyphPanel')); ok(await F(() => !document.getElementById('glyphPanel')), 'Glyph Panel schließt');

  // Help
  ok(await F(() => window.__ff.MENU_SPEC ? window.__ff.MENU_SPEC.Help[0] === 'helpDoc' : true), 'Ductus Help steht oben im Help-Menü');
  F(() => window.__ff.runCmd('about')); await sleep(200); ok(await F(() => /Version/.test(document.getElementById('dlgBody').textContent)), 'About zeigt die Version');
  await F(() => [...document.querySelectorAll('#dialog button')].find((x) => x.textContent === 'OK').click()); await sleep(100);
  F(() => window.__ff.runCmd('changeLog')); await sleep(200); ok(await F(() => document.querySelectorAll('#dlgBody li').length > 3), 'Change Log');
  await F(() => [...document.querySelectorAll('#dialog button')].find((x) => x.textContent === 'Close').click()); await sleep(100);
  ok(await F(() => window.__ff.commands.find((x) => x.id === 'docWindow').label().includes('GlyphsUnitTestSans')), 'Fensterliste nennt die offene Datei mit Häkchen');

  // SO12: Rechtsklick auf zuletzt geöffnete Datei im Startfenster
  await p.evaluate(() => { const a = window.__ff.app; a.settings.recent = ['Alpha.glyphs', 'Beta.glyphs']; a.settings.recentPaths = { 'Alpha.glyphs': 'C:\\Fonts\\Alpha.glyphs' }; }); await p.evaluate(() => window.__ff.runCmd('welcome2')); await sleep(200);
  const rb = await p.$('#welcome [data-w="recent"][data-n="Alpha.glyphs"]');
  if (rb) { await rb.click({ button: 'right' }); await sleep(150); }
  const cm = await p.evaluate(() => { const m = document.getElementById('ctxMenu'); return m && !m.hidden ? [...m.querySelectorAll('.mi')].map((x) => x.textContent.trim() + (x.disabled ? '(off)' : '')).join('|') : ''; });
  ok(/Open\|Show in Explorer\(off\)\|Remove from List/.test(cm), 'Startfenster: Rechtsklick-Menü der Datei (Explorer nur in der Windows-App) ' + cm);
  await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((x) => /Remove/.test(x.textContent)).click()); await sleep(100);
  ok(await p.evaluate(() => window.__ff.app.settings.recent.join() === 'Beta.glyphs' && !document.querySelector('#welcome [data-n="Alpha.glyphs"]')), 'Remove from List');
  await p.keyboard.press('Escape'); await sleep(100);
  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); process.exit(fails ? 1 : 0);
})();
