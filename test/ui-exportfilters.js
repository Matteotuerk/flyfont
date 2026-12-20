// Filter als Export-Parameter: „Filter“/„PreFilter“ in Schrift und Instanz (RoundCorner, Roughenizer, include/exclude), speichern/laden
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const opentype = require('/tmp/w/node_modules/opentype.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const exp = async () => { const r = await p.evaluate(() => { const r = window.__ff.exportFonts({ otf: true, instances: [] }); return { d: Array.from(r.files[0].data), w: r.warnings }; }); const f = opentype.parse(new Uint8Array(r.d).buffer);
    const cnt = (n) => { const g = f.charToGlyph(n); return g.path.commands.length; }; return { n: cnt('n'), h: cnt('h'), a: cnt('a'), w: r.w }; };
  const e0 = await exp();
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.customParams = (P.customParams || []).concat([{ name: 'Filter', value: 'RoundCorner;40;0;exclude:h' }]); });
  const e1 = await exp(); chk(e1.n > e0.n + 4 && e1.h === e0.h, 'RoundCorner rundet n, exclude:h lässt h ' + JSON.stringify([e0.n, e1.n, e0.h, e1.h]));
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.customParams = P.customParams.filter((c) => c.name !== 'Filter').concat([{ name: 'PreFilter', value: 'Roughenizer;20;8;8;0;include:a' }, { name: 'Filter', value: 'FancyUnknown;1' }]); });
  const e2 = await exp(); chk(e2.a > e0.a + 10 && e2.n === e0.n, 'PreFilter Roughenizer nur auf a ' + JSON.stringify([e0.a, e2.a]));
  chk(e2.w.some((w) => /FancyUnknown/.test(w)), 'unbekannter Filter: Hinweis');
  // Instanz-Filter speichern/laden
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.customParams = P.customParams.filter((c) => c.name !== 'Filter' && c.name !== 'PreFilter'); if (!P.instances || !P.instances.length) P.instances = [{ name: 'Regular', loc: P.masters[0].loc, weightClass: 400 }]; P.instances[0].filters = [{ name: 'Filter', value: 'RoundCorner;25;1' }]; });
  const txt = await p.evaluate(() => window.__ff.glyphsText()); chk(/name = Filter;\s*value = "RoundCorner;25;1";/.test(txt), 'Instanz-Filter in der Datei');
  await p.evaluate((t) => window.__ff.openText(t, 'R2.glyphs'), txt); await sleep(300);
  chk(await p.evaluate(() => JSON.stringify(window.__ff.app.font.project.instances[0].filters)) === JSON.stringify([{ name: 'Filter', value: 'RoundCorner;25;1' }]), 'wieder geladen');
  const e3 = await p.evaluate(() => { const P = window.__ff.app.font.project; const r = window.__ff.exportFonts({ otf: true, instances: [P.instances[0]] }); return r.files[0].data.length; });
  const e4 = await p.evaluate(() => { const P = window.__ff.app.font.project; const i = { ...P.instances[0] }; delete i.filters; const r = window.__ff.exportFonts({ otf: true, instances: [i] }); return r.files[0].data.length; });
  chk(e3 !== e4, 'Instanz-Filter wirkt beim Export ' + e3 + ' vs ' + e4);
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
