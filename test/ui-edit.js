const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push('PAGE ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await p.goto('file:///tmp/ff/index.html'); await sleep(500); await p.evaluate(() => { window.__ff.app.settings.metricMagnet = false; }); // dieser Test prüft genaues Ziehen ohne Metrik-Magnet
  // Neue Schrift über Startfenster
  await p.click('[data-w="new"]'); await sleep(200);
  await p.keyboard.press('Enter'); await sleep(200); // Name bestätigen
  ok(await p.evaluate(() => window.__ff.app.font.glyphs.length > 60), 'Neue Schrift angelegt');
  // Font view: H suchen per Tippen, Enter öffnet
  await p.keyboard.press('h'); await sleep(50); await p.keyboard.press('Enter'); await sleep(300);
  ok(await p.evaluate(() => window.__ff.app.tabs.length === 2 && window.__ff.app.tabs[1].text[0] === 'h'), 'Tippen + Enter öffnet Glyphe h');
  const S = (x, y) => p.evaluate((x, y) => window.__ff.screenOf([x, y]), x, y);
  const L = () => p.evaluate(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('h', a.master))); });
  // Stift: Rechteck
  await p.keyboard.press('p'); await sleep(50);
  ok(await p.evaluate(() => window.__ff.app.tool === 'draw'), 'Taste P = Zeichnen');
  for (const [x, y] of [[100, 0], [100, 700], [200, 700], [200, 0]]) { const s = await S(x, y); await p.mouse.click(s[0], s[1]); await sleep(30); }
  let s0 = await S(100, 0); await p.mouse.click(s0[0], s0[1]); await sleep(60);
  let l = await L(); ok(l.paths.length === 1 && l.paths[0].closed && l.paths[0].pts.length === 4, 'Rechteck gezeichnet und geschlossen (' + JSON.stringify(l.paths.map((P) => [P.closed, P.pts.length])) + ')');
  // Stift: Kurve durch Ziehen
  let a = await S(300, 0); await p.mouse.click(a[0], a[1]); await sleep(30);
  a = await S(400, 300); await p.mouse.move(a[0], a[1]); await p.mouse.down(); const a2 = await S(480, 300); await p.mouse.move(a2[0], a2[1], { steps: 5 }); await p.mouse.up(); await sleep(30);
  a = await S(300, 600); await p.mouse.click(a[0], a[1]); await p.keyboard.press('Escape'); await sleep(50);
  l = await L(); const c = l.paths[1]; ok(c && !c.closed && c.pts.length === 3 && c.pts[1].smooth && Math.abs(c.pts[1].r[0] - 480) < 2, 'Kurve mit Griffen gezogen');
  // Auswählen und ziehen
  await p.keyboard.press('v'); await p.evaluate(() => { window.__ff.app.settings.pointSnap = false; }); /* Einrasten an Punkten (14 px) würde y=700 fangen */
  a = await S(200, 700); await p.mouse.move(a[0], a[1]); await p.mouse.down(); const b2 = await S(250, 720); await p.mouse.move(b2[0], b2[1], { steps: 6 }); await p.mouse.up(); await sleep(50);
  l = await L(); ok(Math.round(l.paths[0].pts[2].a[0]) === 250 && Math.round(l.paths[0].pts[2].a[1]) === 720, 'Punkt gezogen auf 250/720 (' + l.paths[0].pts[2].a + ')');
  await p.keyboard.press('ArrowRight'); await p.keyboard.down('Shift'); await p.keyboard.press('ArrowUp'); await p.keyboard.up('Shift'); await sleep(50);
  l = await L(); ok(Math.round(l.paths[0].pts[2].a[0]) === 251 && Math.round(l.paths[0].pts[2].a[1]) === 730, 'Pfeiltasten: +1, Umschalt +10');
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.press('z'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(50);
  l = await L(); ok(Math.round(l.paths[0].pts[2].a[0]) === 200 && Math.round(l.paths[0].pts[2].a[1]) === 700, 'Strg+Z dreimal stellt zurück');
  // Auswahlrahmen
  const r1 = await S(80, 750), r2 = await S(220, -50); await p.mouse.move(r1[0], r1[1]); await p.mouse.down(); await p.mouse.move(r2[0], r2[1], { steps: 5 }); await p.mouse.up(); await sleep(30);
  ok(await p.evaluate(() => [...window.__ff.app.sel].filter((k) => k[0] === 'n').length === 4), 'Rahmen wählt 4 Punkte');
  // Duplizieren + Überlappung entfernen
  await p.keyboard.down('Control'); await p.keyboard.press('d'); await p.keyboard.up('Control'); await sleep(50);
  await p.keyboard.down('Shift'); for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowRight'); await p.keyboard.up('Shift');
  l = await L(); ok(l.paths.length === 3, 'Strg+D dupliziert (3 Pfade)');
  await p.keyboard.press('Escape');
  await p.keyboard.down('Control'); await p.keyboard.down('Shift'); await p.keyboard.press('o'); await p.keyboard.up('Shift'); await p.keyboard.up('Control'); await sleep(100);
  l = await L(); ok(l.paths.filter((P) => P.closed).length === 1, 'Strg+Umschalt+O vereinigt die zwei Rechtecke (' + l.paths.length + ' Pfade)');
  // Maße unter der Glyphe
  await p.click('#ib_lsb', { clickCount: 3 }); await p.keyboard.type('60'); await p.keyboard.press('Enter'); await sleep(80);
  ok(await p.evaluate(() => { const a = window.__ff.app; return Math.round(a.font.lsb('h', a.master)) === 60; }), 'LSB 60 gesetzt');
  await p.click('#ib_rsb', { clickCount: 3 }); await p.keyboard.type('=|h'); await p.keyboard.press('Enter'); await sleep(80);
  ok(await p.evaluate(() => { const a = window.__ff.app; return Math.round(a.font.rsb('h', a.master)) === 60 && a.font.glyph('h').keys.rsb === '=|h'; }), 'RSB =|h → 60, Schlüssel gemerkt');
  // Text-Werkzeug
  await p.keyboard.press('t'); await p.keyboard.type('allo'); await sleep(50);
  ok(await p.evaluate(() => window.__ff.app.tabs[1].text.join(' ') === 'h a l l o'), 'Text tippen: h a l l o');
  await p.keyboard.press('/'); await sleep(50); await p.keyboard.type('zer'); await p.keyboard.press('Enter'); await sleep(50);
  ok(await p.evaluate(() => window.__ff.app.tabs[1].text.slice(-1)[0] === 'zero'), '/zer + Enter fügt „zero“ ein');
  await p.keyboard.press('Escape'); ok(await p.evaluate(() => window.__ff.app.tool === 'select'), 'Esc → Auswählen');
  await p.screenshot({ path: '/tmp/ffshots/04-edit-drawn.png' });
  // Befehlssuche
  await p.keyboard.down('Control'); await p.keyboard.press('k'); await p.keyboard.up('Control'); await sleep(50);
  await p.keyboard.type('direction'); await sleep(50);
  const first = await p.evaluate(() => document.querySelector('#palList li[data-run]').dataset.run);
  ok(first === 'correctDirection', 'Strg+K „richtung“ findet Pfadrichtung (' + first + ')');
  await p.screenshot({ path: '/tmp/ffshots/05-palette.png' });
  await p.keyboard.press('Enter'); await sleep(50);
  // Rechtsklick
  const rc = await S(150, 300); await p.mouse.click(rc[0], rc[1], { button: 'right' }); await sleep(50);
  ok(await p.evaluate(() => !document.querySelector('#ctxMenu').hidden && document.querySelectorAll('#ctxMenu .mi').length > 4), 'Rechtsklick-Menü erscheint');
  await p.screenshot({ path: '/tmp/ffshots/06-context.png' });
  await p.keyboard.press('Escape');
  // Umbenennen über Info-Feld
  await p.evaluate(() => { const t = window.__ff.app.tabs[1]; t.active = 1; window.__ff.runCmd('zoomFit'); });
  await p.evaluate(() => window.__ff.renameGlyph('a', 'a.alt'));
  ok(await p.evaluate(() => window.__ff.app.tabs[1].text[1] === 'a.alt' && !!window.__ff.app.font.glyph('a.alt')), 'Umbenennen passt Reiter-Text an');
  // Speichern als .glyphs und wieder öffnen
  const rt = await p.evaluate(() => { const f = window.__ff; const t = f.glyphsText(); f.openText(t, 'Test.glyphs'); const L = f.app.font.layer('h', f.app.master); return { len: t.length, paths: L.paths.length, w: L.width, n: f.app.font.glyphs.length, alt: !!f.app.font.glyph('a.alt') }; });
  ok(rt.paths === 1 && rt.alt && rt.n > 60, 'Speichern + wieder öffnen (Remove Overlap entfernt offene Pfade wie im Handbuch): ' + JSON.stringify(rt));
  // Export
  const ex = await p.evaluate(() => { try { const r = window.__ff.exportFonts({ otf: true, ttf: true, woff: true }); return { files: r.files.map((x) => x.name + ':' + x.data.length), w: r.warnings.length }; } catch (e) { return 'ERR ' + e.message; } });
  ok(ex.files && ex.files.length === 3, 'Export OTF/TTF/WOFF: ' + JSON.stringify(ex));
  // Schriftübersicht: Kategorie + Suche
  await p.evaluate(() => window.__ff.runCmd('fontTab')); await sleep(100);
  await p.click('[data-cat="Number"]'); await sleep(100);
  ok(await p.evaluate(() => document.querySelector('#fontCount').textContent.startsWith('10 of')), 'Kategorie Ziffern: ' + await p.evaluate(() => document.querySelector('#fontCount').textContent));
  await p.click('[data-cat="all"]'); await p.click('#fontSearch'); await p.keyboard.type('par'); await sleep(100);
  ok(await p.evaluate(() => document.querySelector('#fontCount').textContent.startsWith('2 of')), 'Suche „par“: ' + await p.evaluate(() => document.querySelector('#fontCount').textContent));
  await p.keyboard.press('Escape');
  await p.screenshot({ path: '/tmp/ffshots/07-font-new.png' });
  console.log(errs.join('\n') || 'keine Seitenfehler');
  console.log(fails ? fails + ' FEHLER' : 'alles ok');
  await b.close();
})();
