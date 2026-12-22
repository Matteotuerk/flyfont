// TTFDontPreserveDiagonals: Querbalken eines A – Punkte auf den Schrägen wandern beim Hinting entlang der Schräge (SFVTL), mit Parameter senkrecht
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1300, height: 800 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const run = async (noDiag) => { const d = await p.evaluate(async (noDiag) => { const a = window.__ff.app; const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false });
      /* schräger Balken (Parallelogramm) als linke A-Schräge, Punkte 1/2 = Querbalken-Kanten auf der Schräge */
      for (const m of a.font.masters) { const L = a.font.layer('h', m); L.paths = [{ closed: true, pts: [pt(0, 0), pt(80, 0), pt(160, 300), pt(380, 700), pt(300, 700), pt(124, 360)] }]; L.components = []; L.width = 500; L.hints = []; }
      const L = a.font.layer('h', a.master); L.hints = [{ tt: 'anchor', h: true, o: [0, 2] }]; const P = a.font.project; P.customParams = (P.customParams || []).filter((c) => c.name !== 'TTFDontPreserveDiagonals'); if (noDiag) P.customParams.push({ name: 'TTFDontPreserveDiagonals', value: 1 }); window.__ff.changed('layer');
      const ex = window.__ff.exportFonts({ ttf: true, hinting: true, flavor: 'ttf' }); const f = ((await ex.files) || ex.files).find((x) => /\.ttf$/.test(x.name)); return Array.from(window.__ffTTI.instructTTF(new Uint8Array(f.data), a.master).bytes); }, noDiag);
    fs.writeFileSync('/tmp/ffshots/diag.ttf', Buffer.from(d));
    return JSON.parse(execFileSync('/tmp/ttfa/v/bin/python', ['-c', "import freetype,json\nfrom fontTools.ttLib import TTFont\nt=TTFont('/tmp/ffshots/diag.ttf')\nasm=' '.join(t['glyf']['h'].program.getAssembly())\nf=freetype.Face('/tmp/ffshots/diag.ttf')\nf.set_pixel_sizes(0,11)\nf.load_char('h', freetype.FT_LOAD_NO_BITMAP|freetype.FT_LOAD_TARGET_MONO)\nf2=freetype.Face('/tmp/ffshots/diag.ttf')\nf2.set_pixel_sizes(0,11)\nf2.load_char('h', freetype.FT_LOAD_NO_BITMAP|freetype.FT_LOAD_NO_HINTING)\nprint(json.dumps({'asm':asm,'h':f.glyph.outline.points,'u':f2.glyph.outline.points}))"]).toString()); };
  const A = await run(false), B = await run(true);
  chk(/SFVTL/.test(A.asm) && !/SFVTL/.test(B.asm), 'Standard: SFVTL für den Punkt auf der Schräge, mit TTFDontPreserveDiagonals nicht');
  const idx = A.u.reduce((bi, q, i) => (Math.abs(q[0] - 160 * 11 / 1000 * 64) + Math.abs(q[1] - 300 * 11 / 1000 * 64) < Math.abs(A.u[bi][0] - 160 * 0.704) + Math.abs(A.u[bi][1] - 300 * 0.704) ? i : bi), 0);
  const dA = [A.h[idx][0] - A.u[idx][0], A.h[idx][1] - A.u[idx][1]], dB = [B.h[idx][0] - B.u[idx][0], B.h[idx][1] - B.u[idx][1]];
  console.log('mit Diagonale', dA, 'ohne', dB);
  chk(dA[1] !== 0 && Math.abs(dA[0] / dA[1] - 220 / 400) < 0.15, 'Punkt wandert entlang der längeren Schräge (dx/dy ≈ 220/400)');
  chk(dB[0] === 0, 'mit Parameter nur senkrecht');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
