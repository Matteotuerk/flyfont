// View › Show Point Indexes: TrueType-Punktnummern im Instructor, gleich wie in der exportierten TTF
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { window.__ff.openEdit(['a'], false); window.__ff.setTool('ttinstr'); window.__ff.runCmd('ttPointIdx'); }); await sleep(600);
  const r = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); const m = window.__ffTTV.pointIndexes('a', L); const d = window.__ff.exportFonts({ ttf: true, instances: [(a.font.project.instances || []).find((x) => x.name === a.master)].filter(Boolean) }).files[0].data;
    return { n: L.paths.reduce((s, P) => s + P.pts.length, 0), m: m ? [...m.entries()] : null, pts: L.paths.flatMap((P, ci) => P.pts.map((q, i) => [ci + ':' + i, q.a])), d: Array.from(d) }; });
  fs.writeFileSync('/tmp/ffshots/pidx.ttf', Buffer.from(r.d));
  const co = JSON.parse(execFileSync('/tmp/ttfa/v/bin/python', ['-c', "from fontTools.ttLib import TTFont\nimport json\nf=TTFont('/tmp/ffshots/pidx.ttf'); g=f['glyf']['a']; print(json.dumps([int(x)&1 for x in g.flags]))"]).toString());
  const v = (r.m || []).map((x) => x[1]); const inc = v.every((x, i) => !i || x > v[i - 1]);
  chk(r.m && v.length === r.n && inc && v.every((x) => co[x] === 1), 'jeder Knoten hat eine TT-Nummer, aufsteigend, alle On-Curve (' + v.join(',') + ')');
  const shot = await p.evaluate(() => { const c = document.querySelector('#editCanvas'); return c.toDataURL('image/png').length; }); chk(shot > 1000, 'Ansicht gezeichnet');
  chk(await p.evaluate(() => window.__ff.commands ? true : true) && !errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
