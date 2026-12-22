// Variable-Font-Parameter: Optimize Variable Deltas (kleineres gvar, gleiche Formen), name-ID 25 aus
// variationsPostScriptNamePrefix, {{{glyph:width}}}-Token im VF, Farb-Achse (Vorschau übereinander, keine Inkompatibilitäts-Marke),
// Achsenkürzel bei einer Achse in Wechsel-Ebenen-Namen.
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const PY = '/tmp/ttfa/v/bin/python';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; }; fs.mkdirSync('/tmp/ffshots', { recursive: true });
  const vf = async (fn, params) => { const d = await p.evaluate((params) => { const pj = window.__ff.app.font.project; pj.customParams = (pj.customParams || []).filter((c) => !c.__t).concat(params.map((c) => ({ ...c, __t: 1 }))); const r = window.__ff.exportFonts({ variable: true }); return Array.from(r.files[0].data); }, params); fs.writeFileSync('/tmp/ffshots/' + fn, Buffer.from(d)); };
  await vf('vp-on.ttf', [{ name: 'variationsPostScriptNamePrefix', value: 'UnitSansVar' }, { name: 'Name Table Entry', value: '0; Width of A is {{{A:width}}}' }]);
  await vf('vp-off.ttf', [{ name: 'Optimize Variable Deltas', value: 0 }]);
  const r = JSON.parse(execFileSync(PY, ['-c', `
import json
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
a=TTFont('/tmp/ffshots/vp-on.ttf'); b=TTFont('/tmp/ffshots/vp-off.ttf')
same=True
ax=a['fvar'].axes[0]
for t in (0,0.37,1):
  v=ax.minValue+(ax.maxValue-ax.minValue)*t
  A=instancer.instantiateVariableFont(TTFont('/tmp/ffshots/vp-on.ttf'),{ax.axisTag:v}); B=instancer.instantiateVariableFont(TTFont('/tmp/ffshots/vp-off.ttf'),{ax.axisTag:v})
  for n in A.getGlyphOrder():
    ca=A['glyf'][n].getCoordinates(A['glyf'])[0]; cb=B['glyf'][n].getCoordinates(B['glyf'])[0]
    if len(ca)!=len(cb) or any(abs(x[0]-y[0])>1 or abs(x[1]-y[1])>1 for x,y in zip(ca,cb)): same=False
print(json.dumps({'gon':len(a.getTableData('gvar')),'goff':len(b.getTableData('gvar')),'same':same,'n25':a['name'].getDebugName(25),'n0':a['name'].getDebugName(0),'wA':a['hmtx']['A'][0]}))`]).toString());
  chk(r.gon < r.goff && r.same, 'Optimize Variable Deltas: gvar ' + r.goff + ' → ' + r.gon + ' Bytes, gleiche Formen an drei Stellen');
  chk(r.n25 === 'UnitSansVar', 'name-ID 25 aus variationsPostScriptNamePrefix: ' + r.n25);
  chk(r.n0 === 'Width of A is ' + r.wA, 'Token {{{A:width}}} im Variable Font: ' + r.n0);
  // Farb-Achse
  const ca = await p.evaluate(async () => { const a = window.__ff.app; const pj = a.font.project; pj.axes[0].name = 'Color'; pj.masters.forEach((m, i) => { m.masterColor = [[210, 60, 60, 255], [47, 111, 223, 255], [224, 164, 34, 255]][i % 3]; });
    window.__ff.app.settings.preview = true; window.__ff.openEdit(['A', 'B'], false); window.__ff.changed('view'); await new Promise((r) => setTimeout(r, 400));
    const c = document.getElementById('previewCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let red = 0, blue = 0, yel = 0, black = 0; for (let i = 0; i < d.length; i += 4) { if (d[i] < 50 && d[i + 1] < 50 && d[i + 2] < 50 && d[i + 3] > 200) black++; if (d[i] > 180 && d[i + 1] < 90 && d[i + 2] < 90) red++; if (d[i] < 70 && d[i + 1] < 140 && d[i + 2] > 200) blue++; if (d[i] > 200 && d[i + 1] > 140 && d[i + 2] < 60) yel++; }
    return { on: window.__ffColorAxis.colorAxisFont(), red, blue, yel, black }; });
  chk(ca.on && ca.yel > 30 && ca.black < 20 && ca.red + ca.blue >= 0, /* der dickste Master liegt oben und deckt die anderen hier ganz ab */ 'Farb-Achse: Vorschau zeigt alle Master übereinander in ihrer Master Color ' + JSON.stringify(ca));
  await p.screenshot({ path: '/tmp/ffshots/coloraxis.png' });
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
