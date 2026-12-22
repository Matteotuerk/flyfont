// Custom Parameter „Hangul Composition Groups“: Gruppenglieder übernehmen Varianten + Lage der Schlüsselglyphe; Filter Is Hangul Key
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const r = await p.evaluate(() => { const a = window.__ff.app; const F = a.font;
    for (const n of ['uni1100', 'uni1100.alt', 'uni1102', 'uni1102.alt', 'uni1161', 'uni1161.alt']) { const g = F.addGlyph(n); for (const m of F.masters) g.layers[m].width = 1000; }
    const k = F.addGlyph('uniAC00'); k.unicode = 0xac00; for (const m of F.masters) { k.layers[m].width = 1000; k.layers[m].components = [{ ref: 'uni1100.alt', x: 20, y: 30 }, { ref: 'uni1161', x: 500, y: 0 }]; }
    F.reindex(); F.project.customParams = (F.project.customParams || []).concat([{ name: 'Hangul Composition Groups', value: ['uniAC00 uniB098'] }]);
    const res = window.__ffHangul.buildSyllables([0xb098, 0xb2e4]); const c = (n) => F.layer(n, F.masters[0]) && F.layer(n, F.masters[0]).components.map((x) => [x.ref, x.x, x.y]);
    return { res, na: c('uniB098'), da: c('uniB2E4') }; });
  chk(JSON.stringify(r.na) === JSON.stringify([['uni1102.alt', 20, 30], ['uni1161', 500, 0]]), 'Gruppenglied 나 übernimmt Varianten und Lage von 가 ' + JSON.stringify(r.na));
  chk(r.da == null, 'außerhalb der Gruppe unverändert nach Regeln (다 fehlt Jamo) ' + JSON.stringify(r.res));
  await p.evaluate(() => { window.__ff.changed('glyphs'); window.__ff.runCmd('addFilter'); }); await sleep(300);
  await p.select('.cfRule [data-r="f"]', 'hangulKey'); await sleep(200);
  const cnt = parseInt(await p.$eval('#cfCount', (x) => x.textContent)); chk(cnt === 1, 'Filter Is Hangul Key findet nur die Schlüsselglyphe (' + cnt + ')');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
