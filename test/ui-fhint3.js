// Runde 3 PS-Hints: Farben gelb/grün/blau (FT3-124), Zahlen-Etikett anklicken (FT3-123/125), Make Ghost Hint am Etikett (FT3-133),
// freie Werte im Info-Feld (FT3-130), Pfeile ↑/↓ für Ghost Hints (FT3-134/135), Speichern als place
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { const f = window.__ff.app.font; if (!f.glyph('h')) f.addGlyph('h'); window.__ff.app.settings.allMasters = false; window.__ff.openEdit(['h'], false); window.__ff.setTool('select'); }); await sleep(150);
  const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false });
  await p.evaluate((P) => { const a = window.__ff.app; const L = a.font.layer('h', a.master); L.paths = [P]; L.components = []; L.width = 400; L.hints = [{ h: false, o: [0, 0], t: [0, 1] }, { h: true, o: [0, 1], t: [0, 7] }, { h: true, o: [0, 3], ghost: 'top' }]; a.sel.clear(); window.__ff.changed('layer'); },
    { closed: true, pts: [pt(100, 0), pt(180, 0), pt(180, 600), pt(300, 600), pt(300, 700), pt(100, 700), pt(100, 60), pt(100, 30)].slice(0, 8) }); await sleep(200);
  const hints = () => p.evaluate(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('h', a.master).hints || [])); });
  const S = (q) => p.evaluate((q) => window.__ff.screenOf(q), q);
  const B = async (k) => { const c = await p.evaluate((k) => (window.__ffHint.badges().find((b) => b.k === k) || {}).c, k); return c && S(c); };
  const bs = await p.evaluate(() => window.__ffHint.badges().map((x) => x.text)); chk(JSON.stringify(bs.slice().sort()) === JSON.stringify(['0 30', '100 80', '600 ↑'].sort()), 'Etiketten: Ursprung und Breite, Ghost mit Pfeil ' + JSON.stringify(bs));
  // Farben: Pixel im Band
  const col = async (w) => { const s = await S(w); return p.evaluate((x, y) => { const c = document.querySelector('#editCanvas'); const r = c.getBoundingClientRect(); const d = c.width / r.width; const v = c.getContext('2d').getImageData(Math.round((x - r.left) * d), Math.round((y - r.top) * d), 1, 1).data; return [v[0], v[1], v[2]]; }, s[0], s[1]); };
  const cv = await col([140, 750]), ch = await col([350, 15]); chk(cv[1] > cv[0] && cv[1] > cv[2], 'senkrechter Hint grün ' + cv); chk(ch[0] > ch[2] + 15 && ch[1] > ch[2] + 10, 'waagrechter Hint gelb ' + ch);
  // Klick auf das Etikett wählt
  let A = await B(1); await p.mouse.click(A[0], A[1]); await sleep(150); chk(JSON.stringify(await p.evaluate(() => window.__ffHint.sel())) === '[1]', 'Klick auf das Etikett wählt den Hint');
  // freie Breite 45 (kein Knoten dort)
  await p.evaluate(() => { const i = document.getElementById('phW'); i.value = '45'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  let H = await hints(); chk(H[1].free && H[1].free[0] === 0 && H[1].free[1] === 45 && !H[1].o, 'Breite 45 ohne Knoten bleibt frei ' + JSON.stringify(H[1]));
  chk(await p.evaluate(() => /free/.test(document.getElementById('psHintBox').textContent)), 'Info-Feld zeigt „free“');
  // Rechtsklick auf Etikett › Make Ghost Hint
  A = await B(1); await p.mouse.click(A[0], A[1], { button: 'right' }); await sleep(200);
  const items = await p.$$eval('#ctxMenu .mi', (x) => x.map((e) => e.textContent.trim())); chk(items.some((t) => /^Make Ghost Hint/.test(t)), 'Kontextmenü am Etikett: Make Ghost Hint ' + JSON.stringify(items));
  await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => /^Make Ghost Hint/.test(e.textContent.trim())).click()); await sleep(200);
  H = await hints(); chk(H[1].ghost === 'bottom' && H[1].free && H[1].free[0] === 0, 'Make Ghost Hint: Bottom Ghost an der Grundlinie ' + JSON.stringify(H[1]));
  // Ghost: Pfeil hoch im Info-Feld
  A = await B(1); await p.mouse.click(A[0], A[1]); await sleep(150);
  chk(await p.$$eval('#psHintBox [data-ghost]', (x) => x.length) === 2, 'Info-Feld: Pfeile ↑ ↓');
  await p.click('#psHintBox [data-ghost="top"]'); await sleep(150); H = await hints(); chk(H[1].ghost === 'top', 'Pfeil ↑ macht Top Ghost');
  // Speichern und Laden
  const txt = await p.evaluate(() => window.__ff.glyphsText()); chk(/place = \(/.test(txt) || /place = "?\{/.test(txt), 'freier Hint als place gespeichert');
  await p.evaluate((t) => window.__ff.openText(t, 'U2.glyphs'), txt); await sleep(300);
  H = await p.evaluate(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('h', a.master).hints || [])); });
  chk(H.some((h) => h.free && h.ghost === 'top' && h.free[0] === 0), 'freier Ghost Hint wieder gelesen ' + JSON.stringify(H));
  // Export: CFF mit Hints ohne Fehler
  const r = await p.evaluate(() => { const x = window.__ff.exportFonts({ otf: true }); return { n: x.files.length, w: (x.warnings || []).filter((w) => /hint/i.test(w)) }; }); chk(r.n === 1 && !r.w.length, 'OTF-Export mit freien Hints ' + JSON.stringify(r));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
