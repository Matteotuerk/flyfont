// Handbuch F31: Intermediate- und Alternate-Ebenen mit eigenen PS-Hints wirken im Export
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  fs.mkdirSync('/tmp/ffshots', { recursive: true });
  const info = await p.evaluate(() => { const a = window.__ff.app; const g = a.font.glyph('a'); return { keys: Object.keys(g.layers), masters: a.font.masters, inst: (a.font.project.instances || []).map((x) => [x.name, x.loc, x.locs]) }; });
  const bk = info.keys.find((k) => /\{/.test(k)); chk(!!bk, 'Zwischen-Ebene vorhanden ' + JSON.stringify(info));
  // Hint in der Zwischen-Ebene: senkrechter Stamm zwischen zwei Punkten mit unterschiedlichem x
  const exp = async (withAlt) => { const r = await p.evaluate((bk, withAlt) => { const a = window.__ff.app; const g = a.font.glyph('a'); const hm = a.font.hintMaster();
      const pick = (L) => { const P = L.paths[0]; let i0 = 0, i1 = 0; P.pts.forEach((q, i) => { if (q.a[0] < P.pts[i0].a[0]) i0 = i; if (q.a[0] > P.pts[i1].a[0]) i1 = i; }); return { h: false, o: [0, i0], t: [0, i1] }; };
      g.layers[hm].hints = []; g.layers[bk].hints = withAlt ? [pick(g.layers[bk])] : [];
      const loc = (/\{([^}]*)\}/.exec(bk)[1] || '').split(',').map(Number); const i0 = a.font.project.instances[0];
      const inst = Object.assign(JSON.parse(JSON.stringify(i0)), { name: 'Mid', loc: loc[0], locs: loc.slice() });
      const out = window.__ff.exportFonts({ otf: true, instances: [inst], autohint: false }); const f = out.files[0]; return Array.from(f.data); }, bk, withAlt);
    fs.writeFileSync('/tmp/ffshots/alth.otf', Buffer.from(r));
    const py = "from fontTools.ttLib import TTFont\nfrom fontTools.pens.basePen import NullPen\nf=TTFont('/tmp/ffshots/alth.otf'); cs=f['CFF '].cff.topDictIndex[0].CharStrings['a']; cs.decompile(); print(' '.join(str(x) for x in cs.program))";
    return execFileSync('/tmp/ttfa/v/bin/python', ['-c', py]).toString(); };
  const without = await exp(false), withA = await exp(true);
  const has = (s) => /vstem/.test(s);
  chk(!has(without), 'ohne Hints: kein vstem');
  chk(has(withA), 'Hint der Zwischen-Ebene erscheint in der Instanz an ihrer Stelle: ' + withA.slice(0, 80));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
