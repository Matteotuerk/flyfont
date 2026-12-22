// Bedien-Abgleich Runde 3 (Hauptstrang): Teilauswahl kopieren/ausschneiden, Menü rollt, Schlüssel löschen, 
// Strg+J im Hintergrund, Felder rechnen, Segment löschen ohne flächenlosen Rest
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 700 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const F = (f, a) => p.evaluate(f, a);
  // View-Menü rollt bei kleinem Fenster
  await F(() => { window.__ff.openEdit(['a'], false); window.__ff.setTool('select'); }); await sleep(200);
  await p.click('.menuBtn[data-menu="View"]').catch(() => {}); await sleep(150);
  { const r = await F(() => { const m = document.getElementById('menuPop'); const b = m.getBoundingClientRect(); return { h: m.scrollHeight, c: m.clientHeight, bottom: b.bottom, vh: innerHeight, ov: getComputedStyle(m).overflowY, open: !m.hidden }; });
    chk(r.open && r.bottom <= r.vh && (r.h <= r.c || r.ov === 'auto'), 'View-Menü passt ins Fenster und rollt ' + JSON.stringify(r)); }
  await p.keyboard.press('Escape');
  // Teilauswahl kopieren / einfügen / ausschneiden
  const setRect = () => F(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); const P = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); L.paths = [{ closed: true, pts: [P(100, 100), P(300, 100), P(300, 400), P(100, 400)] }]; L.components = []; a.sel = new Set(['n:0:1', 'n:0:2']); window.__ff.changed('layer'); });
  await setRect(); await sleep(100);
  await F(() => window.__ff.runCmd('copy')); await sleep(80); await F(() => window.__ff.runCmd('paste')); await sleep(250);
  { const r = await F(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); return L.paths.map((P) => (P.closed ? 'c' : 'o') + P.pts.length).join(); });
    chk(r === 'c4,o2', 'Teilauswahl kopieren + einfügen = offener Pfad mit dem Segment (' + r + ')'); }
  await setRect(); await sleep(100); await F(() => window.__ff.runCmd('cut')); await sleep(150);
  { const r = await F(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); return L.paths.map((P) => (P.closed ? 'c' : 'o') + P.pts.length).join(); });
    await F(() => window.__ff.runCmd('paste')); await sleep(250); const r2 = await F(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); return L.paths.map((P) => (P.closed ? 'c' : 'o') + P.pts.length).join(); });
    chk(r === '' && /o2/.test(r2), 'Ausschneiden: Segment weg (kein flächenloser Rest), Einfügen holt es zurück (' + r + ' → ' + r2 + ')'); }
  // Felder rechnen
  await setRect(); await F(() => { const a = window.__ff.app; a.settings.infoBox = true; a.sel = new Set(['n:0:0']); window.__ff.changed('sel'); }); await sleep(150);
  { const has = await F(() => !!document.querySelector('#ib_x'));
    if (has) await F(() => { const i = document.querySelector('#ib_x'); i.value = '100+50'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
    chk(has && await F(() => { const a = window.__ff.app; return a.font.layer('a', a.master).paths[0].pts[0].a[0] === 150; }), 'X-Feld rechnet: 100+50 = 150'); }
  // Strg+J im Hintergrund: Auswahl in den Vordergrund
  await setRect(); await F(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); const P = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); L.background = { paths: [{ closed: true, pts: [P(0, 0), P(50, 0), P(50, 50)] }], components: [], anchors: [] }; a.bgEdit = true; a.sel = new Set(['n:0:0', 'n:0:1', 'n:0:2']); window.__ff.changed('layer'); });
  await F(() => window.__ff.runCmd('bgCopy')); await sleep(150);
  chk(await F(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); a.bgEdit = false; return L.paths.length === 1 && L.paths[0].pts.length === 3 && L.background.paths.length === 1; }), 'Strg+J im Hintergrund kopiert die Auswahl in den Vordergrund');
  // Metrikschlüssel per leerem Feld entfernen
  await F(() => { const a = window.__ff.app; a.sel.clear(); const g = a.font.glyph('a'); g.keys = { lsb: '=77' }; window.__ff.changed('layer'); }); await sleep(150);
  await F(() => { const i = document.querySelector('#ib_lsb'); i.value = ''; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  chk(await F(() => !(window.__ff.app.font.glyph('a').keys || {}).lsb), 'LSB-Feld leeren entfernt den Schlüssel');
  // Globale Hilfslinie: anklicken, Pfeiltasten, Rechtsklick, Geltungsbereich
  await F(() => { const a = window.__ff.app; a.sel.clear(); a.settings.showGuides = true; a.font.project.masterGuides = { [a.master]: [{ x: 0, y: 600, angle: 0 }] }; const L = a.font.layer('a', a.master); L.paths = []; window.__ff.changed('font'); }); await sleep(200);
  { const q = await F(() => window.__ff.screenOf([-150, 600])); await p.mouse.click(q[0], q[1]); await sleep(150);
    await p.keyboard.press('ArrowUp'); await p.keyboard.down('Shift'); await p.keyboard.press('ArrowUp'); await p.keyboard.up('Shift'); await sleep(150);
    chk(await F(() => { const a = window.__ff.app; return a.font.project.masterGuides[a.master][0].y === 611; }), 'globale Hilfslinie: Klick wählt, ↑ +1, Umschalt+↑ +10');
    const q2 = await F(() => window.__ff.screenOf([-150, 611])); await p.mouse.click(q2[0], q2[1], { button: 'right' }); await sleep(200);
    const items = await F(() => [...document.querySelectorAll('#ctxMenu .mi .lb')].map((x) => x.textContent));
    chk(items.includes('Lock Guide') && items.includes('Delete Guide') && items.includes('Show Measurements'), 'Rechtsklick: Lock, Delete, Show Measurements ' + items.slice(0, 5).join('|'));
    await p.keyboard.press('Escape'); await sleep(100);
    const has = await F(() => !!document.querySelector('#ib_ggfilter'));
    if (has) await F(() => { const i = document.querySelector('#ib_ggfilter'); i.value = 'case == "lower"'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
    chk(has && await F(() => { const a = window.__ff.app; return a.font.project.masterGuides[a.master][0].filter === 'case == "lower"'; }), 'Info-Feld: Geltungsbereich „Glyphs“ der globalen Linie'); }
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
