// sbix-Bildschrift: Glyphenbild → sbix-Tabelle beim Export (Größen im Fenster Color Palettes), Parameter speichern
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; p.setDefaultTimeout(15000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  // Bild in „a“ (rotes Quadrat 100×100 px, 5 Einheiten je Pixel = 500 Einheiten)
  await p.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 100; const g = c.getContext('2d'); g.fillStyle = '#e03030'; g.fillRect(0, 0, 100, 100); g.fillStyle = '#2f6fdf'; g.fillRect(25, 25, 50, 50);
    const a = window.__ff.app; for (const m of a.font.masters) a.font.layer('a', m).image = { path: 'red.png', data: c.toDataURL('image/png'), x: 20, y: -100, sx: 5, sy: 5, angle: 0, alpha: 0.5 }; window.__ff.openEdit(['a'], false); });
  await sleep(200);
  await p.evaluate(() => { window.__ff.runCmd('colorPalettes'); }); await sleep(300);
  await p.$eval('#cpSbix', (e) => { e.value = '40 100'; }); await p.click('#dlgBtns [data-i="1"]'); await sleep(200);
  const cp = await p.evaluate(() => (window.__ff.app.font.project.customParams || []).find((x) => x.name === 'Export sbix Table')); chk(cp && cp.value === '40 100', 'Größen als Parameter ' + JSON.stringify(cp));
  const txt = await p.evaluate(() => window.__ff.glyphsText()); chk(/name = "Export sbix Table";\s*value = "40 100";/.test(txt), 'in der Datei gespeichert');
  // Export über das Export-Fenster (OTF)
  await p.evaluate(() => { window.__dl = []; const o = URL.createObjectURL; URL.createObjectURL = (bl) => { window.__dl.push(bl); return o(bl); }; window.__ff.runCmd('export'); }); await sleep(400);
  await p.evaluate(() => { document.querySelector('[data-ex-tab="otf"]').click(); document.querySelector('[name="exFl"][value="cff"]').checked = true; const c = document.querySelector('#exC'); if (c.checked) c.click(); const d = document.querySelector('#exD'); if (d && d.checked) d.click(); });
  await p.click('#dlgBtns [data-i="1"]'); for (let i = 0; i < 40; i++) { await sleep(250); if (await p.evaluate(() => window.__dl.length)) break; } await sleep(300);
  const info = await p.evaluate(async () => { const u = new Uint8Array(await window.__dl[0].arrayBuffer()); const dv = new DataView(u.buffer); const n = dv.getUint16(4); let off = -1, len = 0, ng = 0;
    for (let i = 0; i < n; i++) { const o = 12 + 16 * i; const tg = String.fromCharCode(u[o], u[o + 1], u[o + 2], u[o + 3]); if (tg === 'sbix') { off = dv.getUint32(o + 8); len = dv.getUint32(o + 12); } if (tg === 'maxp') ng = dv.getUint16(dv.getUint32(o + 8) + 4); }
    if (off < 0) return null; const ns = dv.getUint32(off + 4); const strikes = [];
    for (let s = 0; s < ns; s++) { const so = off + dv.getUint32(off + 8 + 4 * s); const ppem = dv.getUint16(so); let pngs = 0, w = 0;
      for (let g = 0; g < ng; g++) { const a = dv.getUint32(so + 4 + 4 * g), b2 = dv.getUint32(so + 8 + 4 * g); if (b2 <= a || b2 - a > 1e6) continue; const t = String.fromCharCode(...u.slice(so + a + 4, so + a + 8)); if (t === 'png ') { pngs++; const img = u.slice(so + a + 8, so + b2); w = new DataView(img.buffer).getUint32(16); } }
      strikes.push({ ppem, pngs, w }); }
    // im Browser anzeigen
    const ff = new FontFace('SbixT', u); await ff.load(); document.fonts.add(ff); return { len, strikes }; });
  console.log(JSON.stringify(info));
  chk(info && info.strikes.length === 2 && info.strikes[0].ppem === 40 && info.strikes[1].ppem === 100, 'sbix mit Größen 40 und 100');
  chk(info && info.strikes.every((s) => s.pngs === 1) && info.strikes[1].w === 50 && info.strikes[0].w === 20, 'PNG für a, auf Pixelgröße skaliert (500 E. → 20/50 px)');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
