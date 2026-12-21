// Glyphs: Kontext-Anker „*top“ mit Feld „Anchor Context“ (Palette, nur mit Show Info), .glyphs userData GPOS_Context, Export als kontextuelle Mark-Regel
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const { execFileSync } = require('child_process'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { const f = window.__ff.app.font; for (const m of f.masters) { const L = f.layer('a', m); L.anchors = L.anchors.filter((x) => x.name !== 'top'); L.anchors.push({ name: 'top', x: 250, y: 500 }, { name: '*top', x: 120, y: 640 }); } f.rev++; window.__ff.openEdit(['a'], true); window.__ff.setTool('select'); window.__ff.app.settings.infoBox = true; window.__ff.app.settings.sidebar = true; const a = window.__ff.app; a.sel.clear(); a.sel.add('a:' + (f.layer('a', a.master).anchors.length - 1)); window.__ff.changed('sel'); }); await sleep(250);
  ok(await p.evaluate(() => !!document.querySelector('#sidebar [data-ancctx]')), 'Palette: Feld „Anchor Context“ bei gewähltem *-Anker');
  await p.evaluate(() => { const t = document.querySelector('#sidebar [data-ancctx]'); t.value = 'n *'; t.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  ok(await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); return L.anchors.find((x) => x.name === '*top').context === 'n *'; }), 'Kontext wird am Anker gespeichert');
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('a:0'); window.__ff.changed('sel'); }); await sleep(120);
  ok(await p.evaluate(() => !document.querySelector('#sidebar [data-ancctx]')), 'normaler Anker: kein Kontextfeld');
  const gt = await p.evaluate(() => window.__ff.glyphsText()); ok(/GPOS_Context = "n \*";/.test(gt), '.glyphs: userData GPOS_Context');
  await p.evaluate((t) => window.__ff.openText(t, 'V.glyphs'), gt); await sleep(300);
  ok(await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).anchors.some((x) => x.name === '*top' && x.context === 'n *'); }), 'wieder gelesen');
  // Export: alle Master mit Kontext, statische OTF
  await p.evaluate(() => { const f = window.__ff.app.font; for (const m of f.masters) { const an = f.layer('a', m).anchors.find((x) => x.name === '*top'); if (an) an.context = 'n *'; } f.rev++; });
  const r = await p.evaluate(async () => { const pj = window.__ff.app.font.project; const res = await window.__ff.exportFonts({ otf: true, instances: [pj.instances[0]] }); const f = res.files.find((x) => /\.otf$/.test(x.name)); return { w: res.warnings.join(' | '), b64: btoa(Array.from(new Uint8Array(f.data), (c) => String.fromCharCode(c)).join('')) }; });
  fs.writeFileSync('/tmp/actx.otf', Buffer.from(r.b64, 'base64')); if (process.env.DBG) console.log('W', r.w);
  const py = execFileSync('/tmp/ttfa/v/bin/python', ['-c', `
from fontTools.ttLib import TTFont
f=TTFont('/tmp/actx.otf'); g=f['GPOS'].table; order=f.getGlyphOrder()
types=[l.LookupType for l in g.LookupList.Lookup]
ctx=[i for i,l in enumerate(g.LookupList.Lookup) if l.LookupType==8]
ok=False
for i in ctx:
  for st in g.LookupList.Lookup[i].SubTable:
    if st.Format==3 and [c.glyphs for c in st.BacktrackCoverage]:
      bt=[c.glyphs for c in st.BacktrackCoverage]
      for r in st.PosLookupRecord:
        L=g.LookupList.Lookup[r.LookupListIndex]
        if L.LookupType==4:
          s=L.SubTable[0]; bi=s.BaseCoverage.glyphs.index('a') if 'a' in s.BaseCoverage.glyphs else -1
          if bi>=0:
            a=s.BaseArray.BaseRecord[bi].BaseAnchor[0]; print('ANCH',a.XCoordinate,a.YCoordinate,'BT',bt); ok=True
print('TYPES',sorted(set(types)),'OK',ok)
`]).toString();
  console.log(py.trim());
  ok(/OK True/.test(py) && /BT \[\['a'\], \['n'\]\]/.test(py), 'Export: kontextuelle Regel „n a“ + Mark an *top (' + (py.match(/ANCH[^\n]*/) || [''])[0] + ')');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 400));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
