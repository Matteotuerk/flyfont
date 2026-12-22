// F80 Make Triple Hint: drei verbundene Stämme halten mindestens 1 px Abstand (FreeType-Rendering über freetype-py in /tmp/ttfa/v)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1300, height: 800 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const run = async (triple) => {
    const bytes = await p.evaluate(async (triple) => { const a = window.__ff.app; const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false });
      const rect = (y0, y1) => ({ closed: true, pts: [pt(100, y0), pt(500, y0), pt(500, y1), pt(100, y1)] });
      for (const m of a.font.masters) { const L = a.font.layer('h', m); L.paths = [rect(0, 60), rect(100, 160), rect(200, 260)]; L.components = []; L.width = 600; L.hints = []; }
      const L = a.font.layer('h', a.master); const r = triple ? 4 | 128 : 4; L.hints = [0, 1, 2].map((k) => ({ tt: 'stem', h: true, o: [k, 0], t: [k, 3], round: r })); window.__ff.changed('layer');
      const ex = window.__ff.exportFonts({ ttf: true, hinting: true, flavor: 'ttf' }); const f = (await ex.files || ex.files).find((x) => /\.ttf$/.test(x.name)); const out = window.__ffTTI.instructTTF(new Uint8Array(f.data || f.bytes), a.master); return Array.from(out.bytes); }, triple);
    fs.writeFileSync('/tmp/ffshots/triple.ttf', Buffer.from(bytes));
    const py = "import freetype,json\nf=freetype.Face('/tmp/ffshots/triple.ttf')\nf.set_pixel_sizes(0,8)\nf.load_char('h', freetype.FT_LOAD_NO_BITMAP|freetype.FT_LOAD_TARGET_MONO)\no=f.glyph.outline\nys=[p[1] for p in o.points]\nc=[0]+[e+1 for e in o.contours]\nb=[(min(ys[c[i]:c[i+1]]),max(ys[c[i]:c[i+1]])) for i in range(len(o.contours))]\nb.sort()\nprint(json.dumps(b))";
    const out = JSON.parse(execFileSync('/tmp/ttfa/v/bin/python', ['-c', py]).toString()); return out; };
  const B0 = await run(false); const g0 = Math.min(B0[1][0] - B0[0][1], B0[2][0] - B0[1][1]); console.log('ohne Triple', JSON.stringify(B0));
  const B1 = await run(true); const g1 = Math.min(B1[1][0] - B1[0][1], B1[2][0] - B1[1][1]); console.log('mit Triple', JSON.stringify(B1));
  chk(g0 < 64, 'ohne Triple fällt ein Zwischenraum unter 1 px (' + g0 + ')');
  chk(g1 >= 64, 'mit Triple bleibt zwischen allen drei Stämmen mindestens 1 px (' + g1 + ')');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
