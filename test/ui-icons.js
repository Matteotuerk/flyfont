// Icon-Fonts: File › Import › Icons (SVG)… (Ligatur-Namen, PUA, Größe), Ligatur im Export, File › Export Icon Webfont…
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const D = '/tmp/icons'; fs.mkdirSync(D, { recursive: true });
fs.writeFileSync(D + '/heart.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 21 L3 12 C0 8 3 3 7.5 3 C9.5 3 11 4 12 6 C13 4 14.5 3 16.5 3 C21 3 24 8 21 12 Z"/></svg>');
fs.writeFileSync(D + '/arrow-left.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g transform="translate(2 2)"><polygon points="0,10 10,0 10,6 20,6 20,14 10,14 10,20"/></g></svg>');
fs.writeFileSync(D + '/x.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect x="1" y="1" width="8" height="8" rx="2"/><circle cx="5" cy="5" r="2"/></svg>');
fs.writeFileSync(D + '/empty.svg', '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; p.setDefaultTimeout(10000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  // fehlende Buchstaben für die Ligatur „heart“ anlegen (Testdatei hat nur wenige Glyphen)
  await p.evaluate(() => { const f = window.__ff.app.font; for (const n of ['h', 'e', 'r', 't', 'o', 'w', 'l', 'f', 'hyphen']) if (!f.glyph(n)) f.addGlyph(n); window.__ff.changed('font'); });
  const [fc] = await Promise.all([p.waitForFileChooser(), p.evaluate(() => { window.__ff.runCmd('importIcons'); })]);
  await fc.accept(['heart.svg', 'arrow-left.svg', 'x.svg', 'empty.svg'].map((x) => D + '/' + x)); await sleep(400);
  chk(await p.$eval('#dlgTitle, .dlgBox h2, .dlgBox', (e) => /Import Icons/.test(e.textContent)), 'Dialog Import Icons');
  await p.$eval('#icH', (e) => { e.value = '600'; }); await p.click('#dlgBtns [data-i="1"]'); await sleep(400);
  const g = await p.evaluate(() => { const a = window.__ff.app; return ['h_e_a_r_t', 'a_r_r_o_w_hyphen_l_e_f_t', 'x.icon'].map((n) => { const G = a.font.glyph(n); if (!G) return null; const L = G.layers[a.master]; let y0 = 1e9, y1 = -1e9; for (const P of L.paths) for (const q of P.pts) { y0 = Math.min(y0, q.a[1]); y1 = Math.max(y1, q.a[1]); } return { u: G.unicode, n: L.paths.length, y0, y1, w: L.width, m: a.font.masters.every((m) => G.layers[m].paths.length === L.paths.length) }; }); });
  console.log(JSON.stringify(g));
  chk(g[0] && g[0].u === 0xe000 && g[0].n === 1 && g[0].y0 === 0 && g[0].y1 === 600, 'heart → h_e_a_r_t, U+E000, Höhe 600 auf Grundlinie');
  chk(g[1] && g[1].u === 0xe001 && g[1].n === 1, 'arrow-left → Ligaturname mit hyphen, U+E001 (Gruppen-Transform)');
  chk(g[2] && g[2].u === 0xe002 && g[2].n === 2, 'x.svg überschreibt nicht x, sondern x.icon (Rechteck + Kreis)');
  chk(g.every((x) => x && x.m), 'alle Master gefüllt');
  chk(await p.evaluate(() => !window.__ff.app.font.glyph('x')), 'keine Glyphe x mit PUA-Code angelegt');
  // Ligatur im Export: „heart“ tippen = Breite des Icons
  const lig = await p.evaluate(async () => { const r = window.__ff.exportFonts({ otf: true }); const ff = new FontFace('IcoT', r.files[0].data); await ff.load(); document.fonts.add(ff);
    const s = document.createElement('span'); s.style.cssText = 'font:100px IcoT;position:absolute;white-space:pre'; document.body.appendChild(s);
    s.textContent = 'heart'; const a = s.getBoundingClientRect().width; s.textContent = '\ue000'; const b = s.getBoundingClientRect().width; s.style.fontFeatureSettings = '"liga" 0'; s.textContent = 'heart'; const c = s.getBoundingClientRect().width; s.remove(); return [a, b, c]; });
  chk(Math.abs(lig[0] - lig[1]) < 0.5 && lig[2] > lig[1] + 1, 'Ligatur „heart“ ergibt das Icon ' + JSON.stringify(lig));
  // zweiter Import ersetzt, kein neuer Code
  const [fc2] = await Promise.all([p.waitForFileChooser(), p.evaluate(() => { window.__ff.runCmd('importIcons'); })]); await fc2.accept([D + '/heart.svg']); await sleep(300);
  await p.click('#dlgBtns [data-i="1"]'); await sleep(300);
  chk(await p.evaluate(() => { const f = window.__ff.app.font; return f.glyph('h_e_a_r_t').unicode === 0xe000 && f.glyphs.filter((g) => g.name.startsWith('h_e_a_r_t')).length === 1; }), 'erneuter Import ersetzt, Code bleibt');
  // Icon-Webfont
  await p.evaluate(() => { window.__dl = []; const o = URL.createObjectURL; URL.createObjectURL = (bl) => { window.__dl.push(bl); return o(bl); }; window.__ff.runCmd('exportIconSheet'); }); await sleep(600);
  const dl = await p.evaluate(async () => Promise.all(window.__dl.map(async (bl) => ({ t: bl.type, s: bl.size, x: /text/.test(bl.type) ? await bl.text() : '' }))));
  chk(dl.length === 3 && dl[0].t === 'font/woff' && dl[0].s > 200, 'WOFF + CSS + HTML heruntergeladen');
  const css = (dl.find((x) => x.t === 'text/css') || {}).x || ''; const html = (dl.find((x) => x.t === 'text/html') || {}).x || '';
  chk(/-heart::before \{ content: "\\E000"; \}/.test(css) && /-arrow-left::before/.test(css) && /-x::before/.test(css), 'CSS-Klassen pro Icon');
  chk(/data:font\/woff;base64,/.test(html) && /3 icons/.test(html), 'HTML-Übersicht mit eingebetteter Schrift');
  fs.writeFileSync('/tmp/ffshots/icons.html', html);
  const p2 = await b.newPage(); await p2.goto('file:///tmp/ffshots/icons.html'); await sleep(500); await p2.screenshot({ path: '/tmp/ffshots/icons-sheet.png' });
  await p.evaluate(() => window.__ff.openEdit(['h_e_a_r_t'], false)); await sleep(300); await p.screenshot({ path: '/tmp/ffshots/icons.png' });
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
