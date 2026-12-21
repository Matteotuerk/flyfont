// Handbuch E69–E71: STAT-Achsenwerte bei mehreren Achsen, Style Name as STAT entry, Elidable STAT Axis Value Name
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const D = '/tmp/gl/x/glyphslib-6.17.2/tests/data/';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'A.glyphs'), fs.readFileSync(D + 'IntermediateLayer.glyphs', 'utf8')); await sleep(300);
  const stat = () => p.evaluate(() => { const { files } = window.__ff.exportFonts({ variable: true }); const d = new Uint8Array(files[0].data); const dv = new DataView(d.buffer, d.byteOffset); const n = dv.getUint16(4); const T = {};
    for (let i = 0; i < n; i++) { const o = 12 + 16 * i; T[String.fromCharCode(d[o], d[o + 1], d[o + 2], d[o + 3])] = dv.getUint32(o + 8); }
    const nm = {}; { const o = T.name, c = dv.getUint16(o + 2), so = dv.getUint16(o + 4); for (let i = 0; i < c; i++) { const r = o + 6 + 12 * i; if (dv.getUint16(r) !== 3) continue; const id = dv.getUint16(r + 6), len = dv.getUint16(r + 8), off = dv.getUint16(r + 10); let s = ''; for (let k = 0; k < len; k += 2) s += String.fromCharCode(dv.getUint16(o + so + off + k)); nm[id] = s; } }
    const s = T.STAT, na = dv.getUint16(s + 6), ao = dv.getUint32(s + 8), nv = dv.getUint16(s + 12), vo = dv.getUint32(s + 14); const tags = [];
    for (let a = 0; a < na; a++) { const o = s + ao + 8 * a; tags.push(String.fromCharCode(d[o], d[o + 1], d[o + 2], d[o + 3])); }
    const vals = []; for (let k = 0; k < nv; k++) { const o = s + vo + dv.getUint16(s + vo + 2 * k); vals.push({ tag: tags[dv.getUint16(o + 2)], flags: dv.getUint16(o + 4), name: nm[dv.getUint16(o + 6)], value: dv.getInt32(o + 8) / 65536 }); } return vals; });
  const v = await stat(); const by = (t) => v.filter((x) => x.tag === t).map((x) => x.name + (x.flags & 2 ? '*' : '')).join('|');
  console.log(JSON.stringify(v.map((x) => x.tag + ':' + x.name + '=' + x.value + (x.flags & 2 ? '*' : ''))));
  ok(v.length > 2 && new Set(v.map((x) => x.tag)).size === 2, 'Werte für beide Achsen');
  ok(/Bold/.test(by('wght')) && /Black/.test(by('wght')) && !/Caps/.test(by('wght')), 'wght: Bold/Black ohne Caps-Wörter ' + by('wght'));
  ok(/Caps/.test(by(v.find((x) => x.tag !== 'wght').tag)), 'zweite Achse: Caps-Namen ' + by(v.find((x) => x.tag !== 'wght').tag));
  ok(v.some((x) => x.tag === 'wght' && x.name === 'Regular' && x.flags & 2), 'Regular weglassbar (Flag 2)');
  // Style Name as STAT entry: ganzer Stilname als Eintrag; Elidable: Eintrag weglassbar
  await p.evaluate(() => { const I = window.__ff.app.font.project.instances; const b = I.find((i) => i.name === 'Bold'); b.statEntry = 'wght'; b.statElidable = 'wght'; });
  const v2 = await stat(); const bo = v2.find((x) => x.tag === 'wght' && x.name === 'Bold');
  ok(!!bo && (bo.flags & 2), 'Bold: per Parameter weglassbar');
  const out = await p.evaluate(() => window.__ff.glyphsText()); ok(/Style Name as STAT entry/.test(out) && /Elidable STAT Axis Value Name/.test(out), 'Parameter in .glyphs gespeichert');
  await p.evaluate((t) => window.__ff.openText(t, 'B.glyphs'), out); await sleep(300);
  ok(await p.evaluate(() => { const b = window.__ff.app.font.project.instances.find((i) => i.name === 'Bold'); return b.statEntry === 'wght' && b.statElidable === 'wght'; }), 'Parameter wieder eingelesen');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
