// Probetexte wie Glyphs: /Glyphenname, \n, /Placeholder, Gruppen mit „# “
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { const a = window.__ff.app; a.settings.sampleStrings = ['# Caps', 'AB', '/A.ss01 /Adieresis/A\\nA/Placeholder', '# Lower', 'ab']; a.settings.sampleIdx = 0; }); 
  await p.evaluate(() => window.__ff.runCmd('nextSample')); await sleep(300);
  const t = await p.evaluate(() => { const a = window.__ff.app; const T = a.tabs[a.tab]; return T.text; });
  const names = await p.evaluate(() => window.__ff.app.font.glyphs.map((g) => g.name));
  console.log(JSON.stringify(t));
  const want = ['A'].concat(names.includes('A.ss01') ? [] : []);
  chk(t.includes('Adieresis') && t.includes('\n') && t.includes('/Placeholder') && t[0] === 'A.ss01' && t[1] === 'Adieresis' && t[2] === 'A' && t[3] === '\n', 'Name, Zeilenumbruch und Platzhalter erkannt');
  await p.evaluate(() => window.__ff.runCmd('nextSample')); await sleep(200);
  const t2 = await p.evaluate(() => { const a = window.__ff.app; return a.tabs[a.tab].text; });
  chk(JSON.stringify(t2) === JSON.stringify(['a', 'b']), 'Gruppen-Überschrift wird übersprungen: ' + JSON.stringify(t2));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
