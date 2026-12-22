// Farbschriften: Palette „Color Layers“, Farbebene bearbeiten, Paletten-Fenster, Export COLR/CPAL, Speichern/Laden
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const D = '/tmp/gl/x/glyphslib-6.17.2/tests/data/';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  let ok = true; p.setDefaultTimeout(8000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const key = async (k, mod) => { if (mod) await p.keyboard.down(mod); await p.keyboard.press(k); if (mod) await p.keyboard.up(mod); await sleep(120); };
  // 1. Datei mit Farbebenen
  await p.evaluate((t) => window.__ff.openText(t, 'C.glyphs'), fs.readFileSync(D + 'ColorComponents.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.app.settings.sidebar = true; window.__ff.openEdit(['A'], false); }); await sleep(350);
  const rows = await p.$$eval('[data-pal="colors"] .clRow', (x) => x.map((r) => r.textContent.trim().slice(0, 20)));
  chk(rows.length === 3, 'Palette zeigt Master + 2 Farbebenen ' + JSON.stringify(rows));
  await p.click('[data-pal="colors"] [data-cl="sel"][data-i="1"]'); await sleep(250);
  chk(await p.evaluate(() => !window.__ff.app.subLayer), 'Ebene mit eigenen Füllfarben: nicht bearbeitbar, bleibt beim Master');
  // Farbe der Ebene wechseln
  await p.select('[data-pal="colors"] select[data-i="1"]', '0'); await sleep(200);
  chk(await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('A', a.master).assoc[1].attr.colorPalette; }) === 0, 'Paletten-Index umgestellt');
  await key('z', 'Control');
  // Speichern: Farbebenen bleiben
  const txt = await p.evaluate(() => window.__ff.glyphsText()); chk((txt.match(/colorPalette = /g) || []).length === 12, 'Speichern behält alle 12 Farbebenen ' + (txt.match(/colorPalette = /g) || []).length);
  // Export COLR/CPAL
  const tags = await p.evaluate(() => { const r = window.__ff.exportFonts({ otf: true }); const d = r.files[0].data; const s = String.fromCharCode(...d.slice(12, 12 + 16 * 14)); return ['COLR', 'CPAL'].map((t) => s.includes(t)); }); chk(tags.every(Boolean), 'Export enthält COLR und CPAL');
  // 2. neue Farbschrift von Grund auf
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(D + 'GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.app.settings.sidebar = true; window.__ff.openEdit(['a'], false); }); await sleep(300);
  await p.click('[data-pal="colors"] [data-cl="pal"]'); await sleep(250);
  chk(await p.$$eval('#cpBox .cplSw', (x) => x.length) === 2, 'Paletten-Fenster mit 2 Farben');
  await p.click('#cpAddC'); await sleep(100); await p.click('#cpGear'); await sleep(80); await p.click('#cpFoot [data-mi="addp"]'); await sleep(100);
  await p.click('#cpBox .cplSw[data-p="0"][data-k="2"]'); await sleep(80);
  await p.$eval('#cpBox input[type=color][data-p="0"][data-k="2"]', (e) => { e.value = '#00aa55'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await p.click('#cpSvg'); await p.click('#dlgBtns [data-i="1"]'); await sleep(250);
  const pal = await p.evaluate(() => { const c = window.__ff.app.font.project.customParams.find((x) => x.name === 'Color Palettes'); return c && c.value; });
  chk(pal && pal.length === 2 && pal[0].length === 3 && pal[0][2][1] === 170, 'Paletten gespeichert ' + JSON.stringify(pal));
  await p.click('[data-pal="colors"] [data-cl="add"]'); await sleep(200); await p.click('[data-pal="colors"] [data-cl="add"]'); await sleep(200);
  const cl = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).assoc.map((e) => e.attr.colorPalette); }); chk(JSON.stringify(cl) === '[0,1]', 'Zwei Farbebenen 0 und 1 angelegt ' + JSON.stringify(cl));
  const m0 = await p.evaluate(() => { const a = window.__ff.app; return JSON.stringify(a.font.layer('a', a.master).paths); });
  await p.click('[data-pal="colors"] [data-cl="sel"][data-i="1"]'); await sleep(250);
  chk(await p.evaluate(() => !!window.__ff.app.subLayer && window.__ff.app.subLayer.i === 1), 'Farbebene 1 aktiv');
  await p.evaluate(() => document.activeElement && document.activeElement.blur()); await sleep(100);
  await key('a', 'Control'); await key('ArrowRight', 'Shift');
  const st = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); return { master: JSON.stringify(L.paths), x: L.assoc[1].paths.length ? L.assoc[1].paths[0].pts[0].a[0] : null }; });
  chk(st.master === m0, 'Master-Ebene bleibt unverändert');
  await key('z', 'Control');
  const x0 = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); return L.assoc[1].paths.length ? L.assoc[1].paths[0].pts[0].a[0] : null; });
  chk(st.x != null && Math.abs(st.x - x0 - 10) < 0.01, 'Umschalt+Pfeil verschiebt die Farbebene um 10, Strg+Z zurück ' + st.x + ' / ' + x0);
  await p.screenshot({ path: '/tmp/ffshots/color-layers.png' });
  const tg = await p.evaluate(() => { const r = window.__ff.exportFonts({ otf: true }); const d = r.files[0].data; const s = String.fromCharCode(...d.slice(12, 12 + 16 * 14)); return s.includes('COLR'); }); chk(tg, 'Export: neue Farbschrift hat COLR');
  { const sv = await p.evaluate(() => { const r = window.__ff.exportFonts({ otf: true }); const d = r.files[0].data; const nt = (d[4] << 8) | d[5]; let s = ''; for (let i = 0; i < nt; i++) s += String.fromCharCode(...d.slice(12 + 16 * i, 16 + 16 * i)) + ','; return [window.__ff.app.font.project.svgTable === true && s.includes('SVG '), s, r.warnings.join('|')]; }); chk(sv[0], 'Häkchen SVG-Tabelle: Export enthält SVG ' + (sv[0] ? '' : JSON.stringify(sv))); }
  const t2 = await p.evaluate(() => window.__ff.glyphsText()); await p.evaluate((t) => window.__ff.openText(t, 'R2.glyphs'), t2); await sleep(300);
  const again = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.font.masters[0]); return (L.assoc || []).map((e) => e.attr.colorPalette + ':' + e.paths.length); }); chk(again.length === 2, 'Wieder geladen: Farbebenen da ' + JSON.stringify(again));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
