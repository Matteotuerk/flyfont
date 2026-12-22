// BT3-044 (Filter-Strang): Propagate Anchors – Editor (Mark Cloud nutzt weitergegebene Anker) und Export (eigene Anker überschreiben, Parameter aus = nur eigene)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  // zusammengesetzte Testglyphe: A + Akzent, keine eigenen Anker; dazu ein Mark mit _top
  const setup = await p.evaluate(() => { const a = window.__ff.app, f = a.font; const mk = f.glyphs.find((g) => Object.values(g.layers).some((L) => (L.anchors || []).some((x) => x.name === '_top')));
    const base = f.glyphs.find((g) => g.name === 'A'); if (!mk || !base) return null; if (!f.glyph('Atest')) f.addGlyph('Atest');
    for (const m of f.masters) { const L = f.layer('Atest', m); L.paths = []; L.anchors = []; L.components = [{ ref: 'A', x: 0, y: 0 }]; L.width = f.layer('A', m).width; }
    if (!f.glyph('acutecomb')) f.addGlyph('acutecomb'); for (const m of f.masters) { const L = f.layer('acutecomb', m); const sq = [[0, 700], [80, 700], [80, 780], [0, 780]].map((v) => ({ a: v, l: v.slice(), r: v.slice(), smooth: false })); L.paths = [{ closed: true, pts: sq }]; L.anchors = [{ name: '_top', x: 40, y: 700 }]; L.width = 0; }
    f.rev++; window.__ff.changed('font'); return { mk: mk.name, top: (f.layer('A', a.master).anchors.find((x) => x.name === 'top') || {}).y }; });
  chk(setup && setup.top != null, 'Testglyphe Atest = Komponente A (A hat top) ' + JSON.stringify(setup));
  const eff = () => p.evaluate(() => window.__ffAnch.effectiveAnchors('Atest', window.__ff.app.master).map((x) => x.name + '@' + Math.round(x.y)).sort().join(','));
  let e = await eff(); chk(e.includes('top@' + setup.top), 'Editor: weitergegebener top-Anker ' + e);
  chk(await p.evaluate((mk) => window.__ffAnch.markCloud('Atest', window.__ff.app.master).some((x) => x.name === mk), setup.mk), 'Mark Cloud der zusammengesetzten Glyphe zeigt Akzente');
  await p.evaluate(() => { const a = window.__ff.app; for (const m of a.font.masters) a.font.layer('Atest', m).anchors = [{ name: 'top', x: 10, y: 999 }]; a.font.rev++; });
  e = await eff(); chk(e.includes('top@999') && !e.includes('top@' + setup.top), 'eigener Anker überschreibt den weitergegebenen ' + e);
  const gpos = async () => { const d = await p.evaluate(() => { const r = window.__ff.exportFonts({ otf: true }); return Array.from(new Uint8Array(r.files[0].data)); }); fs.mkdirSync('/tmp/ffshots', { recursive: true }); fs.writeFileSync('/tmp/ffshots/propanch.otf', Buffer.from(d));
    return execFileSync('/tmp/ttfa/v/bin/python', ['-c', `from fontTools.ttLib import TTFont
f=TTFont('/tmp/ffshots/propanch.otf'); res=[]
for l in f['GPOS'].table.LookupList.Lookup:
  for st in l.SubTable:
    st=getattr(st,'ExtSubTable',st)
    if l.LookupType in (4,9) and getattr(st,'Format',0)==1 and hasattr(st,'BaseCoverage'):
      for i,g in enumerate(st.BaseCoverage.glyphs):
        if g=='Atest':
          for a in st.BaseArray.BaseRecord[i].BaseAnchor:
            if a: res.append(a.YCoordinate)
print(sorted(set(res)))`]).toString().trim(); };
  let g = await gpos(); chk(g.includes('999') && !g.includes(String(setup.top)), 'Export: eigener top (999) statt weitergegebenem ' + g);
  await p.evaluate(() => { const a = window.__ff.app; for (const m of a.font.masters) a.font.layer('Atest', m).anchors = []; a.font.project.customParams = (a.font.project.customParams || []).concat([{ name: 'Propagate Anchors', value: 0 }]); a.font.rev++; });
  e = await eff(); chk(e === '', 'Parameter aus: Editor ohne weitergegebene Anker');
  g = await gpos(); chk(g === '[]', 'Parameter aus: Export ohne Anker für Atest ' + g);
  await p.evaluate(() => { const a = window.__ff.app; for (const m of a.font.masters) a.font.layer('Atest', m).anchors = [{ name: 'top', x: 10, y: 777 }]; a.font.rev++; });
  g = await gpos(); chk(g === '[777]', 'Parameter aus: eigene Anker bleiben ' + g);
  // BT3-197: Variable-Reiter des Export-Dialogs ohne Instanzliste
  p.evaluate(() => { window.__ff.runCmd('export'); }).catch(() => {}); await sleep(300);
  const ex = await p.evaluate(() => { const vis = () => { const ib = document.querySelector('.exInstBox'); return !!ib && !ib.hidden && !ib.closest('[hidden]'); }; const o = vis(); document.querySelector('[data-ex-tab="var"]').click(); const v = vis(); const fm = !!document.querySelector('.exPane[data-pane="var"]:not([hidden]) input[type=checkbox]'); document.querySelector('[data-ex-tab="otf"]').click(); return { o, v, fm, back: vis() }; });
  chk(ex.o && !ex.v && ex.back && ex.fm, 'Export-Dialog: Instanzliste nur im OTF-Reiter, Variable-Reiter mit Formatwahl ' + JSON.stringify(ex));
  await p.evaluate(() => [...document.querySelectorAll('#dlgBtns button')].find((x) => x.textContent === 'Cancel').click());
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
