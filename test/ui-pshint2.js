// PS-Autohinting wie Glyphs: Stems-Liste in Schriftinfo › Masters (beliebig viele, je Master) → StemSnapH/V,
// Hint-Ersetzung (hintmask) bei überlappenden Stämmen, manuelle Hints mit Überlappung ebenfalls über hintmask
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const P = await p.evaluate(() => { const p = window.__ff.app.font.project; return { defs: p.stemDefs, vals: p.masters.map((m) => m.stemValues) }; });
  chk(P.defs && P.defs.length >= 3, 'alle Stämme aus der Datei gelesen: ' + JSON.stringify(P.defs) + ' ' + JSON.stringify(P.vals));
  // Schriftinfo › Masters zeigt die Liste
  await p.evaluate(() => { window.__ff.runCmd('fontInfo'); }); await sleep(300);
  await p.evaluate(() => { const b = document.querySelector('[data-page="masters"]'); if (b) b.click(); }); await sleep(200);
  const rows = await p.evaluate(() => document.querySelectorAll('.fiTable.stems .fiTr').length);
  chk(rows === P.defs.length, 'Font Info › Masters › Stems: ' + rows + ' Zeilen');
  await p.evaluate(() => document.querySelector('[data-stem-add]').click()); await sleep(150);
  await p.evaluate(() => { const d = [...document.querySelectorAll('.fiTable.stems [data-stem-dir]')].pop(); d.click(); }); await sleep(150); /* Richtung am Eintrag umschalten (Handbuch) */
  chk(await p.evaluate(() => { const p = window.__ff.app.font.project; return p.stemDefs[p.stemDefs.length - 1].horizontal === true; }), 'Klick auf den Pfeil macht den neuen Stamm waagrecht');
  const inp = await p.$('.fiTable.stems .fiTr:last-child input[data-f^="stem:"]'); await inp.click({ clickCount: 3 }); await inp.type('44'); await p.keyboard.press('Tab'); await sleep(150);
  const after = await p.evaluate(() => { const p = window.__ff.app.font.project; return { n: p.stemDefs.length, v: p.masters[0].stemValues[p.stemDefs.length - 1] }; });
  chk(after.n === P.defs.length + 1 && after.v === 44, 'Stamm hinzugefügt und Wert gesetzt ' + JSON.stringify(after));
  await p.evaluate(() => { const c = document.querySelector('#fontInfo .shClose, .sheet .shClose'); if (c) c.click(); }); await sleep(200);
  const txt = await p.evaluate(() => window.__ff.glyphsText()); chk((txt.match(/stemValues = \(/g) || []).length >= 3 && /hStem\d|44/.test(txt), 'Stämme werden gespeichert');
  // Glyphe mit überlappenden waagrechten Stämmen (zwei versetzte Balken) + Glyphe mit überlappenden manuellen Hints
  await p.evaluate(() => { const f = window.__ff.app.font; const R = (x, y, w, h) => ({ closed: true, pts: [[x, y], [x, y + h], [x + w, y + h], [x + w, y]].map((a) => ({ a: a.slice(), l: a.slice(), r: a.slice(), smooth: false })) });
    for (const [n, u] of [['hmtest', 0xE100], ['hmman', 0xE101]]) { const g = f.addGlyph(n); g.unicode = u; for (const m of f.masters) { g.layers[m].paths = [R(50, 0, 250, 100), R(400, 60, 250, 100)]; g.layers[m].width = 700; } }
    for (const m of f.masters) f.glyph('hmman').layers[m].hints = [{ h: true, o: [0, 0], t: [0, 1] }, { h: true, o: [1, 0], t: [1, 1] }];
    window.__ff.changed('font'); });
  const r = await p.evaluate(() => { const r = window.__ff.exportFonts({ otf: true, autohint: true }); return { n: r.files.length, d: Array.from(r.files[0].data), w: r.warnings || [] }; });
  fs.writeFileSync('/tmp/ffshots/hm.otf', Buffer.from(r.d));
  chk(await p.evaluate(async (a) => { try { const ff = new FontFace('HM', new Uint8Array(a)); await ff.load(); return true; } catch (e) { return String(e); } }, r.d) === true, 'Browser lädt die OTF (OTS)');
  const py = `from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import RecordingPen
f=TTFont('/tmp/ffshots/hm.otf'); cff=f['CFF '].cff; td=cff.topDictIndex[0]; cs=td.CharStrings; pr=td.Private
cm=f.getBestCmap()
for n,u in [('hmtest',0xE100),('hmman',0xE101)]:
  gn=cm[u]; c=cs[gn]; c.decompile(); pen=RecordingPen(); cs[gn].draw(pen)
  print(n, 'hintmask' in c.program, 'hstemhm' in c.program, len(pen.value))
print('snapH', getattr(pr,'StemSnapH',None), 'StdHW', getattr(pr,'StdHW',None))
bad=0
for n in cs.keys():
  try: cs[n].draw(RecordingPen())
  except Exception as e: bad+=1
print('bad', bad)`;
  const out = execFileSync('/tmp/ttfa/v/bin/python', ['-c', py]).toString(); console.log(out.trim());
  chk(/hmtest True True/.test(out), 'Autohint: hintmask + hstemhm bei überlappenden Stämmen');
  chk(/hmman True True/.test(out), 'manuelle Hints mit Überlappung: hintmask');
  chk(/snapH \[[^\]]*,/.test(out), 'StemSnapH aus der Stems-Liste');
  chk(/bad 0/.test(out), 'alle Charstrings gültig');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
