// Handbuch F88: TrueType-Hinting beim Öffnen einer TTF erhalten (fpgm/prep/cvt als Custom Parameters, beim Export wieder geschrieben)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const src = '/usr/share/fonts/truetype/crosextra/Carlito-Regular.ttf';
  await p.evaluate(async (arr, name) => { const f = new File([new Uint8Array(arr)], name); await window.__ffx.IM.openFile(f); }, Array.from(fs.readFileSync(src)), 'Carlito-Regular.ttf'); await sleep(500);
  const cps = await p.evaluate(() => (window.__ff.app.font.project.customParams || []).map((c) => [c.name, String(c.value).length]));
  chk(['fpgm Table Assembly', 'prep Table Assembly', 'cvt Table'].every((n) => cps.some((c) => c[0] === n && c[1] > 10)), 'fpgm/prep/cvt als Parameter ' + JSON.stringify(cps));
  const rt = await p.evaluate(() => { const T = window.__ffx.TTASM; const fp = window.__ff.app.font.project.customParams.find((c) => c.name === 'fpgm Table Assembly').value; return T.disassemble(T.assemble(fp)) === fp; });
  chk(rt, 'Listing → Bytes → Listing unverändert');
  fs.mkdirSync('/tmp/ffshots', { recursive: true });
  const out = await p.evaluate(async () => { const opts = { ttf: true }; const res = window.__ff.exportFonts(opts); await window.__ffTTA.postExport(res, opts); return Array.from(res.files[0].data); }); fs.writeFileSync('/tmp/ffshots/ttimp.ttf', Buffer.from(out));
  const py = "from fontTools.ttLib import TTFont\nimport json\na=TTFont('" + src + "'); b=TTFont('/tmp/ffshots/ttimp.ttf')\nprint(json.dumps([len(b['fpgm'].program.getBytecode()) if 'fpgm' in b else 0, len(a['fpgm'].program.getBytecode()), list(b['cvt '].values[:5]) if 'cvt ' in b else None, list(a['cvt '].values[:5])]))";
  const r = JSON.parse(execFileSync('/tmp/ttfa/v/bin/python', ['-c', py]).toString());
  chk(r[0] > 0 && Math.abs(r[0] - r[1]) < r[1] * 0.2 && JSON.stringify(r[2]) === JSON.stringify(r[3]), 'Export schreibt fpgm/cvt wieder ' + JSON.stringify(r));
  // Anweisungen der Glyphen: beim Import behalten, gespeichert/geladen, beim Export wieder in glyf (solange die Punktzahl stimmt)
  const tp = await p.evaluate(() => { const a = window.__ff.app; return a.font.glyphs.filter((g) => Object.values(g.layers).some((L) => L.ttProgram)).length; });
  chk(tp > 100, 'Glyphen-Anweisungen beim Import behalten (' + tp + ' Glyphen)');
  const txt = await p.evaluate(() => window.__ff.glyphsText()); chk(/com\.ductus\.ttProgram/.test(txt), 'in der .glyphs-Datei gespeichert');
  await p.evaluate((t) => window.__ff.openText(t, 'C2.glyphs'), txt); await sleep(400);
  chk(await p.evaluate(() => window.__ff.app.font.glyphs.filter((g) => Object.values(g.layers).some((L) => L.ttProgram)).length) === tp, 'wieder geladen gleich');
  const out2 = await p.evaluate(async () => { const opts = { ttf: true }; const res = window.__ff.exportFonts(opts); await window.__ffTTA.postExport(res, opts); return { d: Array.from(res.files[0].data), w: (res.warnings || []).filter((x) => /instructions left out/.test(x)).length }; });
  fs.writeFileSync('/tmp/ffshots/ttimp2.ttf', Buffer.from(out2.d));
  const py2 = "from fontTools.ttLib import TTFont\nimport json\na=TTFont('" + src + "'); b=TTFont('/tmp/ffshots/ttimp2.ttf')\nga,gb=a['glyf'],b['glyf']\nsame=0;tot=0\nfor n in a.getGlyphOrder():\n  x=ga[n]\n  if not hasattr(x,'program') or not len(x.program.getBytecode()): continue\n  if n not in gb.keys(): continue\n  tot+=1\n  if hasattr(gb[n],'program') and gb[n].program.getBytecode()==x.program.getBytecode(): same+=1\nprint(json.dumps([same,tot]))";
  const r2 = JSON.parse(execFileSync('/tmp/ttfa/v/bin/python', ['-c', py2]).toString());
  console.log('     gleiche Glyphen-Programme ' + r2[0] + ' von ' + r2[1] + ', ausgelassen (Umriss anders) ' + out2.w);
  chk(r2[0] > 0 && r2[0] + out2.w >= r2[1] * 0.99, 'Export schreibt die Glyphen-Anweisungen byte-gleich zurück');
  chk(await p.evaluate(async (a) => { try { const ff = new FontFace('TI2', new Uint8Array(a)); await ff.load(); return true; } catch (e) { return false; } }, out2.d), 'Browser lädt die Schrift (OTS)');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
