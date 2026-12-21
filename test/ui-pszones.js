// Handbuch F6: PS-Alignment-Zonen frei – Overshoot je Metrik, eigene Metriken als Zusatzzonen, Master-Parameter „Alignment Zones“
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  fs.mkdirSync('/tmp/ffshots', { recursive: true });
  const exp = async (f) => { await p.evaluate(f); const r = await p.evaluate(() => { const r = window.__ff.exportFonts({ otf: true }); return Array.from(r.files[0].data); }); fs.writeFileSync('/tmp/ffshots/psz.otf', Buffer.from(r));
    const py = "from fontTools.ttLib import TTFont\nf=TTFont('/tmp/ffshots/psz.otf'); pr=f['CFF '].cff.topDictIndex[0].Private\nimport json; print(json.dumps({k:getattr(pr,k,None) for k in ['BlueValues','OtherBlues']}))";
    return JSON.parse(execFileSync('/tmp/ttfa/v/bin/python', ['-c', py]).toString()); };
  const z0 = await p.evaluate(() => JSON.stringify(window.__ff.app.font.project.masters.map((m) => m.zones)));
  let r = await exp(() => { const pj = window.__ff.app.font.project; pj.masters.forEach((m) => { m.zones = Object.assign({}, m.zones, { capHeight: 30, xHeight: 10 }); }); });
  const bv = r.BlueValues || []; const pairs = []; for (let i = 0; i < bv.length; i += 2) pairs.push(bv[i + 1] - bv[i]);
  chk(pairs.includes(30) && pairs.includes(10), 'Overshoot je Metrik (cap 30, x 10) ' + JSON.stringify(r) + ' zones ' + z0.slice(0, 120));
  r = await exp(() => { const pj = window.__ff.app.font.project; pj.masters.forEach((m) => { m.extraZones = [{ name: 'smallCap', pos: 560, size: 14 }, { name: 'sub', pos: -120, size: -12 }]; }); });
  chk((r.BlueValues || []).join(',').includes('560,574'), 'eigene Metrik als Zusatzzone oben ' + JSON.stringify(r.BlueValues));
  chk((r.OtherBlues || []).join(',').includes('-132,-120'), 'eigene Metrik als Zusatzzone unten ' + JSON.stringify(r.OtherBlues));
  r = await exp(() => { const pj = window.__ff.app.font.project; pj.masterParams = pj.masterParams || {}; pj.masters.forEach((m) => { (m.customParams = m.customParams || []).push({ name: 'Alignment Zones', value: ['{0, -15}', '{480, 15}', '{690, 15}', '{-210, 15}'] }); }); });
  chk(JSON.stringify(r.BlueValues) === '[-15,0,480,495,690,705]', 'Master-Parameter Alignment Zones ersetzt BlueValues ' + JSON.stringify(r.BlueValues));
  chk(JSON.stringify(r.OtherBlues) === '[-210,-195]' || JSON.stringify(r.OtherBlues) === null, 'Zone unter 0 → OtherBlues ' + JSON.stringify(r.OtherBlues));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
