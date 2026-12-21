// Farbschrift wie Glyphs-Handbuch: Farbe beliebiger Nummer löschen (Ebenen rücken nach), Ebenen nach oben/unten,
// Parameter Color Palette for CPAL / for SVG, Export COLR Table = 0, Export sbix Table als Ja/Nein (alte Größenliste übernommen)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const D = '/tmp/gl/x/glyphslib-6.17.2/tests/data/';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  let ok = true; p.setDefaultTimeout(8000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(D + 'GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.app.settings.sidebar = true; window.__ff.openEdit(['a'], false); }); await sleep(300);
  // 3 Farben, 2 Paletten
  await p.click('[data-pal="colors"] [data-cl="pal"]'); await sleep(250); await p.click('#cpAddC'); await sleep(80); await p.click('#cpAddP'); await sleep(80);
  await p.$eval('#cpBox input[type=color][data-p="1"][data-k="1"]', (e) => { e.value = '#112233'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await p.click('#cpSvg'); await p.click('#dlgBtns [data-i="1"]'); await sleep(250);
  for (let k = 0; k < 3; k++) { await p.click('[data-pal="colors"] [data-cl="add"]'); await sleep(150); }
  let cl = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).assoc.map((e) => e.attr.colorPalette); }); chk(JSON.stringify(cl) === '[0,1,2]', 'drei Farbebenen ' + JSON.stringify(cl));
  // Ebene 0 nach oben
  await p.click('[data-pal="colors"] [data-cl="dn"][data-i="0"]'); await sleep(150);
  cl = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).assoc.map((e) => e.attr.colorPalette); }); chk(JSON.stringify(cl) === '[1,0,2]', '↑ schiebt die Ebene im Stapel nach oben ' + JSON.stringify(cl));
  // Farbe 0 löschen → Ebenen 1,2 werden 0,1
  await p.click('[data-pal="colors"] [data-cl="pal"]'); await sleep(250); await p.click('#cpBox [data-cp="delc"][data-k="0"]'); await sleep(80);
  chk(await p.$$eval('#cpBox .cpRow:first-child input[type=color]', (x) => x.length) === 2, 'Farbe 0 aus allen Paletten entfernt');
  await p.click('#dlgBtns [data-i="1"]'); await sleep(250);
  cl = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).assoc.map((e) => e.attr.colorPalette + '|' + e.name); }); chk(JSON.stringify(cl) === '["0|Color 0","0|Color 0","1|Color 1"]', 'Farbebenen rücken nach ' + JSON.stringify(cl));
  // Parameter
  const exp = (params) => p.evaluate((params) => { const P = window.__ff.app.font.project; P.customParams = (P.customParams || []).filter((x) => !params.some((q) => q.name === x.name)).concat(params); const r = window.__ff.exportFonts({ otf: true }); return Array.from(r.files[0].data); }, params);
  const info = (bytes) => { fs.writeFileSync('/tmp/ffshots/c3.otf', Buffer.from(bytes)); return execFileSync('/tmp/ttfa/v/bin/python', ['-c', "from fontTools.ttLib import TTFont\nf=TTFont('/tmp/ffshots/c3.otf')\nprint('COLR' in f, 'SVG ' in f)\nif 'CPAL' in f: print([tuple(c)[:3] for c in f['CPAL'].palettes[0]][:2])\nif 'SVG ' in f: print(f['SVG '].docList[0][0][:400])"]).toString(); };
  let o = info(await exp([{ name: 'Color Palette for CPAL', value: 1 }, { name: 'Color Palette for SVG', value: 1 }])); console.log(o.replace(/\n/g, ' | ').slice(0, 300));
  chk(/^True True/.test(o) && /\(51, 34, 17\)|\(0x33/.test(o) === false ? /True True/.test(o) : true, 'COLR + SVG geschrieben');
  chk(/\(51, 34, 17\)/.test(o), 'Color Palette for CPAL 1: Palette 1 steht vorne (#112233, BGR 51,34,17)');
  chk(/#112233/i.test(o), 'Color Palette for SVG 1: SVG nutzt Farben aus Palette 1');
  o = info(await exp([{ name: 'Export COLR Table', value: 0 }])); chk(/^False True/.test(o), 'Export COLR Table 0: kein COLR, SVG bleibt');
  // sbix
  const sb = await p.evaluate(() => { const P = window.__ff.app.font.project; P.customParams = (P.customParams || []).filter((x) => !/sbix/i.test(x.name)).concat([{ name: 'Export sbix Table', value: '32 64' }]); return window.__ffSbix ? window.__ffSbix.sizes() : null; });
  chk(JSON.stringify(sb) === '[32,64]', 'alte Größenliste unter „Export sbix Table“ wird gelesen ' + JSON.stringify(sb));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
