// TrueType-Anweisungen an Komponenten: im TT-Werkzeug Punkte einer Komponente wählen, Snap/Stem setzen,
// speichern/laden, Export schreibt den Bytecode in die zusammengesetzte Glyphe (WE_HAVE_INSTRUCTIONS),
// Punktnummern über die aufgelösten Komponenten. Geprüft mit fontTools (/tmp/ttfa/v) und ttfautohint-freiem Export.
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const PY = '/tmp/ttfa/v/bin/python';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; p.setDefaultTimeout(15000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  fs.mkdirSync('/tmp/ffshots', { recursive: true });
  // adieresis = a + dieresis (Komponenten); Punkte der Komponente a im Werkzeug
  await p.evaluate(() => { window.__ff.openEdit(['adieresis'], false); window.__ff.setTool('ttinstr'); }); await sleep(300);
  const info = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('adieresis', a.master); const TP = window.__ffx.ttPaths(L);
    let hi = null, lo = null; for (let ci = L.paths.length; ci < TP.length; ci++) TP[ci].pts.forEach((q, i) => { if (q.a[1] > 600) return; /* nur das a, nicht die Punkte oben */ if (!hi || q.a[1] > hi[2]) hi = [ci, i, q.a[1], q.a[0]]; if (!lo || q.a[1] < lo[2]) lo = [ci, i, q.a[1], q.a[0]]; });
    return { nPaths: L.paths.length, nComp: L.components.length, nTP: TP.length, hi, lo }; });
  chk(info.nPaths === 0 && info.nComp >= 2 && info.nTP > 0, 'adieresis besteht aus Komponenten, ' + info.nTP + ' Konturen wählbar');
  // Klick auf den tiefsten Punkt der Komponente wählt ihn (tn:-Schlüssel)
  await p.evaluate((lo) => { const a = window.__ff.app; a.sel.clear(); a.sel.add('tn:' + lo[0] + ':' + lo[1]); window.__ff.changed('sel'); window.__ff.runCmd('addTTAnchor'); }, info.lo); await sleep(100);
  await p.evaluate((k) => { const a = window.__ff.app; a.sel.clear(); a.sel.add('tn:' + k[0][0] + ':' + k[0][1]); a.sel.add('tn:' + k[1][0] + ':' + k[1][1]); window.__ff.changed('sel'); window.__ff.runCmd('addTTStem'); }, [info.lo, info.hi]); await sleep(100);
  const h = await p.evaluate(() => { const a = window.__ff.app; return (a.font.layer('adieresis', a.master).hints || []).filter((x) => x.tt); });
  chk(h.length === 2 && h[0].tt === 'anchor' && h[1].tt === 'stem' && h[1].o[0] >= info.nPaths, 'Snap + Stem an Komponenten-Punkten ' + JSON.stringify(h));
  await p.screenshot({ path: '/tmp/ffshots/ttcompinstr.png' });
  // speichern/laden
  const txt = await p.evaluate(() => window.__ff.glyphsText()); await p.evaluate((t) => window.__ff.openText(t, 'R2.glyphs'), txt); await sleep(300);
  chk(JSON.stringify(await p.evaluate(() => { const a = window.__ff.app; return (a.font.layer('adieresis', a.master).hints || []).filter((x) => x.tt); })) === JSON.stringify(h), 'wieder geladen gleich');
  // Export: Anweisungen in der zusammengesetzten Glyphe
  const out = await p.evaluate(async () => { const opts = { ttf: true }; const res = window.__ff.exportFonts(opts); await window.__ffTTA.postExport(res, opts); return { d: Array.from(res.files[0].data), w: res.warnings || [] }; });
  fs.writeFileSync('/tmp/ffshots/ttci.ttf', Buffer.from(out.d));
  chk(!out.w.some((w) => /adieresis/.test(w)), 'alle Hints finden ihren Punkt ' + out.w.filter((w) => /adieresis/.test(w)).join(' '));
  const py = "from fontTools.ttLib import TTFont\nf=TTFont('/tmp/ffshots/ttci.ttf')\ng=f['glyf']['adieresis']\nprint(g.isComposite(), hasattr(g,'program') and g.program.getAssembly(), f['maxp'].maxSizeOfInstructions)\nraw=TTFont('/tmp/ffshots/ttci.ttf')['glyf'].glyphs['adieresis'].data\nimport struct\np=10;fl=0\nwhile True:\n  fl=struct.unpack('>H',raw[p:p+2])[0]; p+=4+(4 if fl&1 else 2)+(2 if fl&8 else 4 if fl&64 else 8 if fl&128 else 0)\n  if not fl&32: break\nprint(bool(fl&256))\nco,_,_=g.getCoordinates(f['glyf']);print(len(co))";
  const r = execFileSync(PY, ['-c', py]).toString(); console.log(r.trim());
  chk(/^True /.test(r) && /MDAP\[1\]|MIAP\[1\]/.test(r) && /MIRP/.test(r) && /IUP\[0\]/.test(r), 'zusammengesetzt mit Bytecode (Snap/Stem/IUP)');
  chk(/\nTrue\n/.test(r), 'WE_HAVE_INSTRUCTIONS gesetzt');
  // Rasterer (FreeType über fontTools? nein: Browser) lädt die Schrift
  chk(await p.evaluate(async (a) => { try { const ff = new FontFace('TTCI', new Uint8Array(a)); await ff.load(); return true; } catch (e) { return false; } }, out.d), 'Browser lädt die Schrift (OTS)');
  // Punktnummern: Stem-Punkte = Nummern im aufgelösten Composite (gleiche Koordinate)
  const coords = JSON.parse(execFileSync(PY, ['-c', "import json\nfrom fontTools.ttLib import TTFont\nf=TTFont('/tmp/ffshots/ttci.ttf')\ng=f['glyf']['adieresis']\nco,_,_=g.getCoordinates(f['glyf']);print(json.dumps([list(map(int,c)) for c in co]))"]).toString());
  const pushed = (r.match(/'(\d+)'/g) || []).map((x) => +x.replace(/'/g, '')); const ia = pushed[0], ib = pushed[3]; /* MIAP: Punkt, cvt; MIRP: Punkt, cvt */
  chk(coords[ia] && coords[ib] && coords[ia][1] === Math.round(info.lo[2]) && coords[ib][1] === Math.round(info.hi[2]) && coords[ib][0] - coords[ia][0] === Math.round(info.hi[3] - info.lo[3]), 'Punktnummern ' + ia + '/' + ib + ' zeigen auf die gewählten Komponenten-Punkte');
  // Pixelansicht: gehinteter Umriss auch für zusammengesetzte Glyphen
  await p.evaluate(() => { window.__ff.app.settings.ttView = { on: true, ppem: 16, mode: 'gray' }; window.__ff.openEdit(['adieresis'], false); }); await sleep(400);
  const hp = await p.evaluate(() => { const r = window.__ffTTV.hintedPaths('adieresis', 16); return r ? r.length : 0; });
  chk(hp > 0, 'gehinteter Umriss der zusammengesetzten Glyphe in der Pixelansicht (' + hp + ' Konturen)');
  const pid = await p.evaluate(() => { const a = window.__ff.app; const m = window.__ffTTV.pointIndexes('adieresis', a.font.layer('adieresis', a.master)); return m ? m.size : 0; });
  chk(pid > 0, 'Show Point Indexes zeigt Nummern an Komponenten-Punkten (' + pid + ')');
  // Variable Font: Anweisungen auch dort in der Composite-Glyphe
  /* Handbuch: „Decompose Brace Layers“ ist im VF standardmäßig an – „a“ hat eine Zwischenebene, also wird adieresis dort aufgelöst */
  { const d0 = await p.evaluate(async () => { const opts = { variable: true }; const res = window.__ff.exportFonts(opts); await window.__ffTTA.postExport(res, opts); return Array.from(res.files[0].data); }); fs.writeFileSync('/tmp/ffshots/ttcivf0.ttf', Buffer.from(d0));
    chk(execFileSync(PY, ['-c', "from fontTools.ttLib import TTFont\nf=TTFont('/tmp/ffshots/ttcivf0.ttf')\nprint(f['glyf']['adieresis'].isComposite())"]).toString().trim() === 'False', 'Variable Font: Decompose Brace Layers (Standard) löst Komponenten auf Glyphen mit Zwischenebenen auf'); }
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.customParams = (P.customParams || []).concat([{ name: 'Decompose Brace Layers', value: 0 }]); });
  const vf = await p.evaluate(async () => { const opts = { variable: true }; const res = window.__ff.exportFonts(opts); await window.__ffTTA.postExport(res, opts); return Array.from(res.files[0].data); });
  fs.writeFileSync('/tmp/ffshots/ttcivf.ttf', Buffer.from(vf));
  const rv = execFileSync(PY, ['-c', "from fontTools.ttLib import TTFont\nf=TTFont('/tmp/ffshots/ttcivf.ttf')\ng=f['glyf']['adieresis']\nprint(g.isComposite(), hasattr(g,'program') and len(g.program.getBytecode()))"]).toString().trim();
  chk(/^True \d+/.test(rv) && !/ 0$/.test(rv), 'Variable Font: Composite mit Anweisungen (' + rv + ')');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
