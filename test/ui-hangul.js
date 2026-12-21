// Hangeul: Glyph › Hangul Jamo (Grundformen mit Unicode), Glyph › Hangul Syllables… (Silben aus Komponenten, Varianten-Regeln)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; p.setDefaultTimeout(15000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { window.__ff.runCmd('hangulJamo'); }); await sleep(300);
  chk(await p.evaluate(() => { const f = window.__ff.app.font; return f.glyph('uni1100').unicode === 0x1100 && f.glyph('uni1175').unicode === 0x1175 && f.glyph('uni11C2').unicode === 0x11c2 && !f.glyph('uni11A7'); }), 'Jamo angelegt (67, mit Unicode)');
  // Variante uni1100.horz (für ㄱ vor waagrechtem Vokal) und uni1161.f (ㅏ mit Schlusskonsonant)
  await p.evaluate(() => { const f = window.__ff.app.font; f.addGlyph('uni1100.horz'); f.addGlyph('uni1161.f'); f.addGlyph('uni11AB.vert'); window.__ff.changed('font'); });
  await p.evaluate(() => { window.__ff.runCmd('hangulSyllables'); }); await sleep(300);
  await p.select('#hgM', 'text'); await p.$eval('#hgT', (e) => { e.value = '가고간 가'; }); await p.click('#dlgBtns [data-i="1"]'); await sleep(400);
  const r = await p.evaluate(() => { const a = window.__ff.app; const f = a.font; const c = (n) => { const g = f.glyph(n); return g ? { u: g.unicode, c: g.layers[a.master].components.map((k) => k.ref), w: g.layers[a.master].width } : null; }; return { ga: c('uniAC00'), go: c('uniACE0'), gan: c('uniAC04') }; });
  console.log(JSON.stringify(r));
  chk(r.ga && r.ga.u === 0xac00 && r.ga.c.join() === 'uni1100,uni1161', '가 = ㄱ + ㅏ');
  chk(r.go && r.go.c.join() === 'uni1100.horz,uni1169', '고 nimmt ㄱ.horz (waagrechter Vokal)');
  chk(r.gan && r.gan.c.join() === 'uni1100,uni1161.f,uni11AB.vert', '간: ㅏ.f und ㄴ.vert als Schluss');
  chk(r.ga.w === 1000, 'Silbe ist geviertbreit');
  // Text tippen zeigt die Silben
  await p.evaluate(() => { window.__ff.openEdit(['uniAC00', 'uniACE0'], false); }); await sleep(300); await p.screenshot({ path: '/tmp/ffshots/hangul.png' });
  const ex = await p.evaluate(() => window.__ff.exportFonts({ otf: true }).files.length); chk(ex >= 1, 'Export mit Silben');
  // Devanagari: Schulterhöhe als Linie
  const sh = async () => p.evaluate(() => { const c = document.getElementById('editCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 180 && d[i + 2] < 120 && d[i + 1] > 100) n++; return n; });
  await p.evaluate(() => window.__ff.openEdit(['h'], false)); await sleep(200); const s0 = await sh();
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.customParams = (P.customParams || []).concat([{ name: 'shoulderHeight', value: 560 }]); window.__ff.changed('font'); }); await sleep(300);
  chk((await sh()) > s0 + 100, 'Schulterhöhe als Linie');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
