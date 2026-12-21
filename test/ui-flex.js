// Flex-Hints wie Glyphs: flacher Napf (Tiefe ≤ blueShift) wird als flex-Befehl geschrieben, tiefer Napf nicht
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { const f = window.__ff.app.font; const N = (a, l, r) => ({ a, l: l || a.slice(), r: r || a.slice(), smooth: false });
    const cup = (dep) => ({ closed: true, pts: [N([50, 0], [120, 0], null), N([50, 300]), N([400, 300]), N([400, 0], null, [330, 0]), { a: [225, -dep], l: [300, -dep], r: [150, -dep], smooth: true }] });
    for (const [n, u, dep] of [['flat', 0xE120, 5], ['deep', 0xE121, 30]]) { const g = f.addGlyph(n); g.unicode = u; for (const m of f.masters) { g.layers[m].paths = [cup(dep)]; g.layers[m].width = 500; } } window.__ff.changed('font'); });
  const r = await p.evaluate(async () => { const res = window.__ff.exportFonts({ otf: true }); const d = res.files[0].data; let l = true; try { await new FontFace('FX', d).load(); } catch (e) { l = String(e); } return { d: Array.from(d), l }; });
  fs.writeFileSync('/tmp/ffshots/flex.otf', Buffer.from(r.d));
  const py = "from fontTools.ttLib import TTFont\nfrom fontTools.pens.recordingPen import RecordingPen\nf=TTFont('/tmp/ffshots/flex.otf'); cm=f.getBestCmap(); cs=f['CFF '].cff.topDictIndex[0].CharStrings\nfor u in (0xE120,0xE121):\n  c=cs[cm[u]]; c.decompile(); pen=RecordingPen(); c.draw(pen); print(hex(u), 'flex' in c.program, len([x for x in pen.value if x[0]=='curveTo']))";
  const out = execFileSync('/tmp/ttfa/v/bin/python', ['-c', py]).toString(); console.log(out.trim());
  chk(/0xe120 True 2/.test(out), 'flacher Napf (5) → flex, Umriss unverändert zwei Kurven');
  chk(/0xe121 False/.test(out), 'tiefer Napf (30) → kein flex');
  chk(r.l === true, 'Browser lädt die OTF (OTS) ' + r.l);
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
