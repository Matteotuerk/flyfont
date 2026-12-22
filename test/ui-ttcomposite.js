// Komponenten im TrueType-Export erhalten (wie Glyphs): zusammengesetzte Glyphen statt aufgelöster Umrisse,
// gleiche Form wie aufgelöst; Parameter Decompose Components / Keep Transformed / Keep Overlapping; Curve Error, WOFF
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PY = '/tmp/ttfa/v/bin/python';
const info = (f) => JSON.parse(execFileSync(PY, ['-c', "import json,sys\nfrom fontTools.ttLib import TTFont\nfrom fontTools.pens.boundsPen import BoundsPen\nf=TTFont(sys.argv[1]); gs=f.getGlyphSet(); g=f['glyf']; out={}\nfor n in f.getGlyphOrder():\n  b=BoundsPen(gs); gs[n].draw(b); gl=g[n]; out[n]=[gl.isComposite(), [round(v) for v in b.bounds] if b.bounds else None, [c.glyphName for c in gl.components] if gl.isComposite() else [], [hex(c.flags) for c in gl.components] if gl.isComposite() else []]\nprint(json.dumps(out))", f]).toString());
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  fs.mkdirSync('/tmp/ffshots', { recursive: true });
  const file = (process.argv[2] && !process.argv[2].includes('/') ? process.argv[2] : null) || 'PropagateAnchorsTest.glyphs'; /* Gesamttest übergibt einen vollen Pfad: dann die eigene Testdatei */
  await p.evaluate((t) => window.__ff.openText(t, 'M.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/' + file, 'utf8')); await sleep(400);
  const exp = async (name, params, opts = { ttf: true }) => { const d = await p.evaluate((params, opts) => { const pj = window.__ff.app.font.project; pj.customParams = (pj.customParams || []).filter((c) => !/Components|Curve Error/.test(c.name)).concat(params); const r = window.__ff.exportFonts(opts); const f = r.files.find((x) => /\.(ttf|woff)$/.test(x.name)); return Array.from(f.data); }, params, opts); fs.writeFileSync('/tmp/ffshots/' + name, Buffer.from(d)); return info('/tmp/ffshots/' + name); };
  const C = await exp('comp.ttf', []); const D = await exp('dec.ttf', [{ name: 'Decompose Components', value: 1 }]);
  const comps = Object.keys(C).filter((n) => C[n][0]);
  chk(comps.length > 0, comps.length + ' zusammengesetzte Glyphen: ' + comps.slice(0, 12).join(' '));
  chk(Object.keys(D).every((n) => !D[n][0]), 'Decompose Components: alles aufgelöst');
  const diff = comps.filter((n) => JSON.stringify(C[n][1]) !== JSON.stringify(D[n][1]) && !(C[n][1] && D[n][1] && C[n][1].every((v, i) => Math.abs(v - D[n][1][i]) <= 1)));
  chk(!diff.length, 'zusammengesetzt = gleiche Form wie aufgelöst' + (diff.length ? ' ' + diff.slice(0, 5).map((n) => n + JSON.stringify(C[n][1]) + JSON.stringify(D[n][1])).join(' ') : ''));
  chk(comps.every((n) => C[n][3].every((f) => (parseInt(f, 16) & 4) === 4)), 'ROUND_XY_TO_GRID gesetzt');
  const um = comps.filter((n) => C[n][3].some((f) => (parseInt(f, 16) & 0x200)));
  chk(um.length > 0, 'USE_MY_METRICS bei gleicher Breite: ' + um.slice(0, 6).join(' '));
  const E = await exp('ce.ttf', [{ name: 'TrueType Curve Error', value: 0.2 }]); chk(Object.keys(E).filter((n) => E[n][0]).length === comps.length, 'mit TrueType Curve Error bleiben die Komponenten');
  const W = await exp('w.woff', [], { woff: true }); chk(Object.keys(W).filter((n) => W[n][0]).length === comps.length, 'WOFF ebenso');
  const nice0 = await p.evaluate(() => { const r = window.__ff.app.font.glyphs.find((g) => g.layers[window.__ff.app.master].components.length && !g.layers[window.__ff.app.master].paths.length); return r && r.name; });
  const L = await exp('dl.ttf', [{ name: 'Decompose Components', value: [nice0] }]); chk(Object.keys(L).filter((n) => L[n][0]).length === comps.length - 1, 'Decompose Components mit Glyphenliste (' + nice0 + ')');
  const lo = await p.evaluate(async () => { const r = window.__ff.exportFonts({ ttf: true }); try { await new FontFace('TCX', r.files[0].data).load(); return 'ok'; } catch (e) { return String(e); } }); chk(lo === 'ok', 'Browser lädt die Schrift ' + lo);
  // Variable Font: Komponenten bleiben, Versätze variieren über gvar – an jeder Stelle gleiche Form wie aufgelöst
  const vexp = async (name, params) => { const d = await p.evaluate((params) => { const pj = window.__ff.app.font.project; pj.customParams = (pj.customParams || []).filter((c) => !/Components/.test(c.name)).concat(params); const r = window.__ff.exportFonts({ variable: true }); return Array.from(r.files[0].data); }, params); fs.writeFileSync('/tmp/ffshots/' + name, Buffer.from(d)); };
  await vexp('vc.ttf', []); await vexp('vd.ttf', [{ name: 'Decompose Components in Variable Font', value: 1 }]);
  const vcmp = JSON.parse(execFileSync(PY, ['-c', "import json\nfrom fontTools.ttLib import TTFont\nfrom fontTools.varLib import instancer\nfrom fontTools.pens.boundsPen import BoundsPen\nres={}\nfor fn in ['vc','vd']:\n  f=TTFont('/tmp/ffshots/'+fn+'.ttf'); ax=f['fvar'].axes[0]; comp=[n for n in f.getGlyphOrder() if f['glyf'][n].isComposite()]\n  out={'comp':comp}\n  for t in [0,0.37,1]:\n    v=ax.minValue+(ax.maxValue-ax.minValue)*t; i=instancer.instantiateVariableFont(TTFont('/tmp/ffshots/'+fn+'.ttf'),{ax.axisTag:v}); gs=i.getGlyphSet(); bb={}\n    for n in i.getGlyphOrder():\n      b=BoundsPen(gs); gs[n].draw(b); bb[n]=[round(x) for x in b.bounds] if b.bounds else None\n    out[str(t)]=bb\n  res[fn]=out\nprint(json.dumps(res))"]).toString());
  chk(vcmp.vc.comp.length > 0 && vcmp.vd.comp.length === 0, 'Variable Font: ' + vcmp.vc.comp.length + ' zusammengesetzte Glyphen, mit Parameter aufgelöst');
  const vbad = []; for (const t of ['0', '0.37', '1']) for (const n of vcmp.vc.comp) { const a = vcmp.vc[t][n], c = vcmp.vd[t][n]; if (JSON.stringify(a) !== JSON.stringify(c) && !(a && c && a.every((v, i) => Math.abs(v - c[i]) <= 1))) vbad.push(t + ':' + n + JSON.stringify(a) + JSON.stringify(c)); }
  chk(!vbad.length, 'Variable Font: an drei Stellen gleiche Form wie aufgelöst ' + vbad.slice(0, 4).join(' '));
  const ots = execFileSync(PY, ['-c', "import sys\ntry:\n  import ots\n  print('ots')\nexcept Exception: print('none')"]).toString().trim(); void ots;
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
