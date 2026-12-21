// PostScript-Parameter wie Glyphs: blueScale/blueShift/blueFuzz, Family Alignment Zones → Private DICT; zu große Zonen setzen BlueScale automatisch
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const exp = async (f) => { await p.evaluate(f); const r = await p.evaluate(() => { const r = window.__ff.exportFonts({ otf: true }); return { d: Array.from(r.files[0].data), w: r.warnings || [] }; }); fs.writeFileSync('/tmp/ffshots/psp.otf', Buffer.from(r.d));
    const py = "from fontTools.ttLib import TTFont\nf=TTFont('/tmp/ffshots/psp.otf'); pr=f['CFF '].cff.topDictIndex[0].Private\nimport json; print(json.dumps({k:getattr(pr,k,None) for k in ['BlueValues','OtherBlues','FamilyBlues','FamilyOtherBlues','BlueScale','BlueShift','BlueFuzz']}))";
    return { pr: JSON.parse(execFileSync('/tmp/ttfa/v/bin/python', ['-c', py]).toString()), w: r.w }; };
  let r = await exp(() => { const pj = window.__ff.app.font.project; pj.customParams = (pj.customParams || []).concat([{ name: 'blueScale', value: 0.03 }, { name: 'blueShift', value: 10 }, { name: 'blueFuzz', value: 0 }, { name: 'Family Alignment Zones', value: [{ position: 0, size: -16 }, { position: 500, size: 16 }, '-200 -16'] }]); });
  chk(Math.abs(r.pr.BlueScale - 0.03) < 1e-9 && r.pr.BlueShift === 10 && r.pr.BlueFuzz === 0, 'blueScale/blueShift/blueFuzz im Private DICT ' + JSON.stringify(r.pr));
  chk(JSON.stringify(r.pr.FamilyBlues) === '[-16,0,500,516]' && JSON.stringify(r.pr.FamilyOtherBlues) === '[-216,-200]', 'Family Alignment Zones → FamilyBlues/FamilyOtherBlues');
  r = await exp(() => { const pj = window.__ff.app.font.project; pj.customParams = pj.customParams.filter((c) => !/^(blue|Family)/.test(c.name)); pj.masters.forEach((m) => { m.overshoot = 40; }); pj.overshoot = 40; });
  chk(r.pr.BlueScale && r.pr.BlueScale * 40 < 1, 'große Zone (40) → BlueScale automatisch kleiner ' + r.pr.BlueScale);
  r = await exp(() => { const pj = window.__ff.app.font.project; pj.customParams.push({ name: 'blueScale', value: 0.1 }); });
  chk(r.w.some((x) => /blueScale/.test(x)), 'zu großer blueScale → Warnung ' + JSON.stringify(r.w.filter((x) => /blue/i.test(x))));
  // Master Color (Glyphs-Parameter je Master): gespeichert, wieder gelesen, Farbe der inaktiven Glyphen
  await p.evaluate(() => { const pj = window.__ff.app.font.project; pj.masters[0].masterColor = [200, 30, 40, 255]; window.__ff.changed('font'); });
  const txt = await p.evaluate(() => window.__ff.glyphsText()); chk(/name = "Master Color";\s*value = \(\s*200,\s*30,\s*40,\s*255\s*\)/.test(txt), 'Master Color gespeichert');
  await p.evaluate((t) => window.__ff.openText(t, 'R2.glyphs'), txt); await sleep(300);
  chk(await p.evaluate(() => JSON.stringify(window.__ff.app.font.project.masters[0].masterColor)) === '[200,30,40,255]', 'Master Color wieder gelesen');
  await p.evaluate(() => { window.__ff.openEdit(['a', 'b', 'a'], false); }); await sleep(500);
  const red = await p.evaluate(() => { const c = document.querySelector('#editCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i + 1] < 80 && d[i + 2] < 90) n++; return n; });
  chk(red > 200, 'inaktive Glyphe in der Master-Farbe gezeichnet (' + red + ' rote Pixel)');
  // TrueType Curve Error: kleinere Toleranz → mehr Punkte; Browser lädt die Datei
  const tc = async (v) => p.evaluate(async (v) => { const pj = window.__ff.app.font.project; pj.customParams = pj.customParams.filter((c) => c.name !== 'TrueType Curve Error'); if (v != null) pj.customParams.push({ name: 'TrueType Curve Error', value: v });
    const d = window.__ff.exportFonts({ ttf: true }).files[0].data; let okL = true; try { await new FontFace('TC' + String(v).replace('.', ''), d).load(); } catch (e) { okL = String(e); } const t = window.__ffx ? null : null;
    const dv = new DataView(d.buffer, d.byteOffset); const n = dv.getUint16(4); let mp = 0; for (let i = 0; i < n; i++) { const tag = String.fromCharCode(d[12 + 16 * i], d[13 + 16 * i], d[14 + 16 * i], d[15 + 16 * i]); if (tag === 'glyf') mp = dv.getUint32(12 + 16 * i + 12); } return { pts: mp, okL }; }, v);
  const c0 = await tc(null), c1 = await tc(0.05), c2 = await tc(3);
  chk(c1.okL === true && c2.okL === true && c1.pts > c2.pts, 'TrueType Curve Error: 0.05 → glyf ' + c1.pts + ' Bytes, 3 → ' + c2.pts + ' (ohne Parameter ' + c0.pts + '), Browser lädt beide');
  // Variable Font mit genauerer Kurven-Umwandlung: lädt im Browser, gvar vorhanden
  const vf = await p.evaluate(async () => { const r = window.__ff.exportFonts({ variable: true }); const d = r.files[0].data; try { await new FontFace('VFX', d).load(); return 'ok ' + d.length; } catch (e) { return String(e); } });
  chk(/^ok/.test(vf), 'Variable Font lädt ' + vf);
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
