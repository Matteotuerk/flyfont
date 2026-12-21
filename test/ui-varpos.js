// Variable Positionswerte im Feature-Code (Glyphs-Syntax „pos a 10 (wght:220) 40;“) landen als GPOS-Variationen im variablen Font
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  fs.mkdirSync('/tmp/ffshots', { recursive: true });
  const info = await p.evaluate(() => { const pj = window.__ff.app.font.project; return { locs: pj.masters.map((m) => +m.loc), tag: (pj.axes && pj.axes[0] && (pj.axes[0].tag || pj.axes[0].Tag)) || 'wght' }; });
  const lo = Math.min(...info.locs), hi = Math.max(...info.locs), T = info.tag;
  const fea = 'feature ss01 {\n  pos a <0 0 50 0 (' + T + ':' + hi + ') 0 0 150 0>;\n} ss01;\nlookup PP {\n  pos a n 10 (' + T + ':' + hi + ') 90;\n} PP;\nfeature ss02 {\n  lookup PP;\n} ss02;\n';
  const r = await p.evaluate(async (fea) => { const pj = window.__ff.app.font.project; pj.features = (pj.features || '') + '\n' + fea; const r = window.__ff.exportFonts({ variable: true }); const d = r.files[0].data; let load = true; try { await new FontFace('VP', d).load(); } catch (e) { load = String(e); } return { d: Array.from(d), w: r.warnings, load }; }, fea);
  fs.writeFileSync('/tmp/ffshots/varpos.ttf', Buffer.from(r.d));
  chk(r.load === true, 'Variable Font lädt im Browser');
  chk(r.w.some((x) => /variable positioning value\(s\) vary/.test(x)), 'Hinweis: variable Werte ' + JSON.stringify(r.w));
  const py = `
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
import json, sys
out = {}
ax = TTFont('/tmp/ffshots/varpos.ttf')['fvar'].axes[0]
for key, loc in (('lo', ax.minValue), ('hi', ax.maxValue), ('mid', (ax.minValue + ax.maxValue) / 2)):
    f = TTFont('/tmp/ffshots/varpos.ttf')
    g = instancer.instantiateVariableFont(f, {'${T}': loc})
    gpos = g['GPOS'].table
    single = None; pair = None
    for fr in gpos.FeatureList.FeatureRecord:
        for li in fr.Feature.LookupListIndex:
            lk = gpos.LookupList.Lookup[li]
            for st in lk.SubTable:
                if fr.FeatureTag == 'ss01' and lk.LookupType == 1:
                    vr = st.Value if st.Format == 1 else st.Value[st.Coverage.glyphs.index('a')]
                    single = vr.XAdvance
                if fr.FeatureTag == 'ss02' and lk.LookupType == 2 and st.Format == 1:
                    i = st.Coverage.glyphs.index('a')
                    for pv in st.PairSet[i].PairValueRecord:
                        if pv.SecondGlyph == 'n': pair = pv.Value1.XAdvance
    out[key] = [single, pair]
print(json.dumps(out))
`;
  const o = JSON.parse(execFileSync('/tmp/ttfa/v/bin/python', ['-c', py]).toString());
  const at = (x) => o[x === lo ? 'lo' : x === hi ? 'hi' : 'mid'];
  chk(at(lo)[0] === 50 && at(hi)[0] === 150 && at((lo + hi) / 2)[0] > 50 && at((lo + hi) / 2)[0] < 150, 'Einzel-pos variiert: ' + JSON.stringify(o));
  chk(at(lo)[1] === 10 && at(hi)[1] === 90, 'Paar-pos im benannten Lookup variiert: ' + JSON.stringify(o));
  // statische Instanz in der Mitte bekommt den interpolierten Wert (wie bisher)
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
