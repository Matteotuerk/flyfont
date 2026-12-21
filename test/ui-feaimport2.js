// OTF-Import: Kontext-Regeln (verkettet, alle Formate) und Mehrfach-Ersetzung kommen als Feature-Code zurück und kompilieren wieder gleich
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const gsubDump = (fn) => JSON.parse(execFileSync('python3', ['-c', `import json,sys
from fontTools.ttLib import TTFont
f=TTFont(sys.argv[1]); out={}
from fontTools.ttLib.tables import otTables
import fontTools.subset
g=f['GSUB'].table
for fr in g.FeatureList.FeatureRecord:
  out.setdefault(fr.FeatureTag,[]).extend(g.LookupList.Lookup[i].LookupType for i in fr.Feature.LookupListIndex)
print(json.dumps(out))`, fn]).toString());
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1300, height: 820 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const fea = 'lookup SWAP {\n    sub a by b;\n} SWAP;\n\nfeature calt {\n    sub [n m] a\' lookup SWAP [n h];\n    ignore sub h a\';\n    sub o a\' by c;\n} calt;\n\nfeature ccmp {\n    sub d by n m;\n} ccmp;\n\nfeature liga {\n    sub f i by f_i;\n} liga;\n';
  const r = await p.evaluate((fea) => { const a = window.__ff.app; const sq = (x) => [[x, 0], [x + 50, 0], [x + 50, 500], [x, 500]].map((q) => ({ a: q, l: q, r: q }));
    for (const n of ['f_i']) if (!a.font.glyph(n)) window.__ff.app.font.addGlyph ? window.__ff.app.font.addGlyph(n) : null;
    for (const g of a.font.glyphs) a.font.layer(g.name, a.master).paths = [{ closed: true, pts: sq(10) }];
    a.font.project.autoFeatures = false; a.font.project.features = fea; window.__ff.changed('font'); const r = window.__ff.exportFonts({ otf: true }); return { w: r.warnings, d: Array.from(r.files[0].data) }; }, fea);
  fs.writeFileSync('/tmp/fi1.otf', Buffer.from(r.d)); const g1 = gsubDump('/tmp/fi1.otf');
  const back = await p.evaluate(async (d) => { await window.__ffOpenFile(new File([new Uint8Array(d)], 'fi1.otf')); await new Promise((r) => setTimeout(r, 300)); const a = window.__ff.app; a.font.project.autoFeatures = false; window.__ff.changed('font'); const r = window.__ff.exportFonts({ otf: true }); return { code: a.font.project.features, w: r.warnings, d: Array.from(r.files[0].data) }; }, r.d);
  ok(/lookup IMP_\d+ \{\s*sub a by b;/.test(back.code), 'eigenständiges Lookup für Kontext-Verweis ' + back.code.slice(0, 80));
  ok(/sub \[?(m n|n m)\]? a' lookup IMP_\d+ \[?(h n|n h)\]?;/.test(back.code), 'verkettete Kontext-Regel mit lookup');
  ok(/ignore sub h a';/.test(back.code), 'ignore-Regel');
  ok(/sub d by n m;/.test(back.code), 'Mehrfach-Ersetzung');
  ok(!back.w.some((x) => /Feature/.test(x)), 'neu kompiliert ohne Feature-Warnungen ' + back.w.join(' | '));
  fs.writeFileSync('/tmp/fi2.otf', Buffer.from(back.d)); const g2 = gsubDump('/tmp/fi2.otf');
  ok(JSON.stringify(Object.keys(g2).sort()) === JSON.stringify(Object.keys(g1).sort()) && g2.calt.includes(6) && g2.ccmp.includes(2), 'gleiche Features nach Rundweg ' + JSON.stringify(g1) + ' / ' + JSON.stringify(g2));
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  await b.close(); console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
