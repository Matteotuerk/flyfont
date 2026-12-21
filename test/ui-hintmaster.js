// Hints aus einem Master gelten für alle Instanzen (wie Glyphs, Parameter „Get Hints From Master“):
// TrueType-Anweisungen über die Punktreihenfolge, PostScript-Stämme mit den Koordinaten der Instanz
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const info = await p.evaluate(() => { const f = window.__ff.app.font; const M = f.masters; const pj = f.project;
    // Hints im ERSTEN Master von „a“: TT Align unten + Stem nach oben; PS vertikaler Stamm über die Breite
    const L = f.layer('a', M[0]); const P = L.paths[0]; let lo = 0, hi = 0, le = 0, ri = 0; P.pts.forEach((q, i) => { if (q.a[1] < P.pts[lo].a[1]) lo = i; if (q.a[1] > P.pts[hi].a[1]) hi = i; if (q.a[0] < P.pts[le].a[0]) le = i; if (q.a[0] > P.pts[ri].a[0]) ri = i; });
    L.hints = [{ tt: 'anchor', h: true, o: [0, lo] }, { tt: 'stem', h: true, o: [0, lo], t: [0, hi] }, { h: false, o: [0, le], t: [0, ri] }];
    for (const m of M.slice(1)) f.layer('a', m).hints = [];
    window.__ff.changed('font');
    const wOf = (m) => { const Q = f.layer('a', m).paths[0].pts.map((q) => q.a[0]); return Math.round(Math.max(...Q) - Math.min(...Q)); };
    return { masters: M, widths: M.map(wOf), inst: pj.instances.map((i) => i.name) }; });
  console.log(JSON.stringify(info));
  const bold = info.inst.findIndex((n) => /bold/i.test(n)); chk(bold >= 0, 'Instanz Bold vorhanden');
  const r = await p.evaluate((k) => { const pj = window.__ff.app.font.project; const res = window.__ff.exportFonts({ otf: true, ttf: true, instances: [pj.instances[k]] }); const ttf = res.files.find((f) => /\.ttf$/.test(f.name)).data; const tt = window.__ffTTI.instructTTF(ttf, window.__ff.app.font.hintMaster());
    return { otf: Array.from(res.files.find((f) => /\.otf$/.test(f.name)).data), ttf: Array.from(tt.bytes), n: tt.n, w: tt.warnings }; }, bold);
  fs.writeFileSync('/tmp/ffshots/hmb.otf', Buffer.from(r.otf)); fs.writeFileSync('/tmp/ffshots/hmb.ttf', Buffer.from(r.ttf));
  chk(r.n >= 1 && !(r.w || []).some((x) => /^a:/.test(x)), 'TT-Hints aus Master 1 auf die Bold-Instanz übertragen (' + r.n + ' Glyphen, ' + JSON.stringify(r.w) + ')');
  const py = `from fontTools.ttLib import TTFont
t=TTFont('/tmp/ffshots/hmb.ttf'); g=t['glyf']['a']; print('TT', len(g.program.getAssembly()) if hasattr(g,'program') and g.program else 0)
f=TTFont('/tmp/ffshots/hmb.otf'); cs=f['CFF '].cff.topDictIndex[0].CharStrings['a']; cs.decompile(); pr=cs.program
i=[k for k,x in enumerate(pr) if x in ('vstem','vstemhm')]; print('VSTEM', pr[i[0]-1] if i else None)
pts=[]
from fontTools.pens.boundsPen import BoundsPen
bp=BoundsPen(f.getGlyphSet()); f.getGlyphSet()['a'].draw(bp); print('W', round(bp.bounds[2]-bp.bounds[0]))`;
  const out = execFileSync('/tmp/ttfa/v/bin/python', ['-c', py]).toString(); console.log(out.trim());
  const vst = +(/VSTEM (-?\d+)/.exec(out) || [])[1], W = +(/W (\d+)/.exec(out) || [])[1];
  chk(/TT [1-9]/.test(out), 'Bold-TTF hat Anweisungen für a');
  const wl = info.widths[info.widths.length - 1]; chk(Math.abs(vst - W) <= 1 && vst > info.widths[1] && vst < wl, 'PS-Stamm in der Bold-Instanz aus deren Koordinaten (' + vst + ', Bold-Master ' + wl + ', Master 1: ' + info.widths[0] + ')');
  // Get Hints From Master
  const hm = await p.evaluate(() => { const f = window.__ff.app.font; f.project.customParams = (f.project.customParams || []).concat([{ name: 'Get Hints From Master', value: f.masters[f.masters.length - 1] }]); return f.hintMaster(); });
  chk(hm === info.masters[info.masters.length - 1], 'Get Hints From Master wählt ' + hm);
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
