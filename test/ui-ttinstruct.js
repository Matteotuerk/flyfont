// Eigene TrueType-Anweisungen: Path › Add TrueType Stem / Align, speichern/laden (TTStem/TTAnchor), Export als Bytecode
// (geprüft mit fontTools aus /tmp/ttfa/v, pip install fonttools), Anzeige in der TrueType-Pixelansicht
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; p.setDefaultTimeout(15000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => window.__ff.openEdit(['a'], false)); await sleep(200);
  // höchster und tiefster Punkt von a
  const sel = (keys) => p.evaluate((keys) => { const a = window.__ff.app; a.sel.clear(); for (const k of keys) a.sel.add('n:' + k[0] + ':' + k[1]); window.__ff.changed('sel'); }, keys);
  const ext = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); let hi = null, lo = null; L.paths.forEach((P, ci) => P.pts.forEach((q, i) => { if (!hi || q.a[1] > hi[2]) hi = [ci, i, q.a[1]]; if (!lo || q.a[1] < lo[2]) lo = [ci, i, q.a[1]]; })); return { hi, lo }; });
  await sel([ext.lo]); await p.evaluate(() => { window.__ff.runCmd('addTTAnchor'); }); await sleep(100);
  await sel([ext.lo, ext.hi]); await p.evaluate(() => { window.__ff.runCmd('addTTStem'); }); await sleep(100);
  const h = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).hints.filter((x) => x.tt); }); chk(h.length === 2 && h[1].tt === 'stem' && h[1].h === true, 'Align + Stem angelegt ' + JSON.stringify(h));
  const txt = await p.evaluate(() => window.__ff.glyphsText()); chk(/type = TTStem;/.test(txt) && /type = TTSnap;/.test(txt), 'als TTStem/TTSnap gespeichert');
  await p.evaluate((t) => window.__ff.openText(t, 'R2.glyphs'), txt); await sleep(300);
  chk(JSON.stringify(await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).hints.filter((x) => x.tt); })) === JSON.stringify(h), 'wieder geladen gleich');
  // PostScript-Export bleibt unberührt
  chk(await p.evaluate(() => window.__ff.exportFonts({ otf: true }).files.length >= 1), 'OTF-Export ohne Fehler');
  // TTF über das Export-Fenster
  await p.evaluate(() => { window.__dl = []; const o = URL.createObjectURL; URL.createObjectURL = (bl) => { window.__dl.push(bl); return o(bl); }; window.__ff.runCmd('export'); }); await sleep(400);
  await p.evaluate(() => { document.querySelector('[data-ex-tab="otf"]').click(); document.querySelector('[name="exFl"][value="ttf"]').checked = true; const h = document.querySelector('#exH'); if (!h.checked) h.click(); const c = document.querySelector('#exC'); if (c.checked) c.click(); const d = document.querySelector('#exD'); if (d && d.checked) d.click(); });
  await p.click('#dlgBtns [data-i="1"]'); for (let i = 0; i < 40; i++) { await sleep(250); if (await p.evaluate(() => window.__dl.length)) break; } await sleep(300);
  const bytes = await p.evaluate(async () => Array.from(new Uint8Array(await window.__dl[0].arrayBuffer())));
  fs.writeFileSync('/tmp/ffshots/tti.ttf', Buffer.from(bytes));
  chk(await p.evaluate(async (a) => { try { const ff = new FontFace('TTI', new Uint8Array(a)); await ff.load(); return true; } catch (e) { return false; } }, bytes), 'Browser lädt die Schrift (OTS)');
  const py = "from fontTools.ttLib import TTFont\nf=TTFont('/tmp/ffshots/tti.ttf')\ng=f['glyf']['a']\nprint(f['cvt '].values[:], g.program.getAssembly(), f['maxp'].maxStackElements)";
  const out = execFileSync('/tmp/ttfa/v/bin/python', ['-c', py]).toString(); console.log(out.trim());
  chk(/M[DI]AP\[1\]/.test(out) && /MIRP\[01101\]/.test(out) && /IUP\[0\]/.test(out) && /SVTCA\[0\]/.test(out), 'Bytecode SVTCA/MDAP/MIRP/IUP in a');
  chk(new RegExp('[\\[ ]' + Math.round(ext.hi[2] - ext.lo[2]) + '\\]').test(out), 'cvt enthält die Stammbreite ' + Math.round(ext.hi[2] - ext.lo[2]));
  // Anzeige in der Pixelansicht
  await p.evaluate(() => { window.__ff.app.settings.ttView = { on: true, ppem: 16, mode: 'gray' }; window.__ff.openEdit(['a'], false); }); await sleep(400);
  const purple = await p.evaluate(() => { const c = document.getElementById('editCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if ((d[i] > 110 && d[i] < 160 && d[i + 1] < 90 && d[i + 2] > 180) || (d[i] < 60 && d[i + 1] > 135 && d[i + 1] < 175 && d[i + 2] > 195)) n++; return n; });
  chk(purple > 30, 'TT-Hints in der Pixelansicht sichtbar ' + purple); await p.screenshot({ path: '/tmp/ffshots/ttinstruct.png' });
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
