// Handbuch E50: Wechsel-Ebene ohne Grenzen „[]“ + Parameter „Feature for Feature Variations“ (z. B. ss01)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const D = '/tmp/gl/x/glyphslib-6.17.2/tests/data/';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync(D + 'GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['a'], true)); await sleep(120);
  p.evaluate(() => { window.__ff.runCmd('addAlternate'); }); await sleep(200);
  await p.evaluate(() => { for (const s of ['#brMin', '#brMax', '[data-brmin]', '[data-brmax]']) document.querySelectorAll(s).forEach((el) => { el.value = ''; }); });
  await p.click('#dlgBtns [data-i="1"]'); await sleep(200);
  const ks = await p.evaluate(() => Object.keys(window.__ff.app.font.glyph('a').layers)); const k = ks.find((x) => /\[\]$/.test(x));
  ok(!!k, 'Ebene ohne Grenzen angelegt: ' + ks.join('|'));
  const gsub = () => p.evaluate(() => { const { files } = window.__ff.exportFonts({ variable: true }); const d = new Uint8Array(files[0].data); const dv = new DataView(d.buffer, d.byteOffset); const n = dv.getUint16(4); let G = -1;
    for (let i = 0; i < n; i++) { const o = 12 + 16 * i; if (String.fromCharCode(d[o], d[o + 1], d[o + 2], d[o + 3]) === 'GSUB') G = dv.getUint32(o + 8); } if (G < 0) return null;
    const fl = G + dv.getUint16(G + 6); const nf = dv.getUint16(fl); const tags = []; for (let i = 0; i < nf; i++) { const o = fl + 2 + 6 * i; tags.push(String.fromCharCode(d[o], d[o + 1], d[o + 2], d[o + 3])); }
    if (dv.getUint16(G + 2) < 1) return { tags, fv: null }; const fvo = G + dv.getUint32(G + 10); const nr = dv.getUint32(fvo + 4); const recs = [];
    for (let r = 0; r < nr; r++) { const cso = fvo + dv.getUint32(fvo + 8 + 8 * r), fto = fvo + dv.getUint32(fvo + 12 + 8 * r); const nc = dv.getUint16(cso); const conds = []; for (let c = 0; c < nc; c++) { const co = cso + dv.getUint32(cso + 2 + 4 * c); conds.push([dv.getInt16(co + 4) / 16384, dv.getInt16(co + 6) / 16384]); }
      const ns = dv.getUint16(fto + 4); const subs = []; for (let s = 0; s < ns; s++) { const fi = dv.getUint16(fto + 6 + 6 * s); const ao = fto + dv.getUint32(fto + 8 + 6 * s); subs.push({ tag: tags[fi], n: dv.getUint16(ao + 2) }); } recs.push({ conds, subs }); }
    return { tags, fv: recs }; });
  let g = await gsub(); ok(g && g.fv && g.fv.some((r) => r.subs.some((s) => s.tag === 'rvrn') && r.conds.every((c) => c[0] === -1 && c[1] === 1)), 'ohne Parameter: rvrn, gilt überall ' + JSON.stringify(g && g.fv));
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.customParams = (P.customParams || []).concat([{ name: 'Feature for Feature Variations', value: 'ss01' }]); });
  g = await gsub(); ok(g && g.tags.includes('ss01') && !g.tags.includes('rvrn') && g.fv.every((r) => r.subs.every((s) => s.tag === 'ss01')), 'mit Parameter ss01: Umschaltung über ss01 ' + JSON.stringify(g));
  // vorhandenes ss01 im Feature-Code behält seine Lookups
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.features = (P.features || '') + '\nfeature ss01 {\n  sub A by a.sc;\n} ss01;\n'; });
  g = await gsub(); ok(g && g.fv.some((r) => r.subs.some((s) => s.tag === 'ss01' && s.n >= 2)), 'vorhandenes ss01: eigene Lookups + Umschaltung ' + JSON.stringify(g && g.fv));
  const out = await p.evaluate(() => window.__ff.glyphsText()); await p.evaluate((t) => window.__ff.openText(t, 'V.glyphs'), out); await sleep(300);
  ok(await p.evaluate((k) => !!window.__ff.app.font.glyph('a').layers[k], k), 'Ebene „[]“ nach Speichern/Öffnen erhalten');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
