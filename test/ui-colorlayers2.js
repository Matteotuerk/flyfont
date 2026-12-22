// Volle Farbe, SVG- und iColor-Ebenen bearbeitbar: aus Glyphs-Datei lesen, in der Seitenleiste anlegen,
// Füllfarbe setzen, Bild platzieren, speichern/laden, Export COLR (volle Farbe), SVG-Tabelle (SVG-Ebene), sbix (iColor)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const zlib = require('zlib'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Testbilder
fs.mkdirSync('/tmp/ffimg', { recursive: true });
fs.writeFileSync('/tmp/ffimg/star.svg', '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><circle cx="50" cy="50" r="45" fill="#e5484d"/><rect x="30" y="30" width="40" height="40" fill="#2f6fdf"/></svg>');
{ const w = 64, h = 64; const crc = (b) => { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let x = 0xffffffff; for (const v of b) x = t[(x ^ v) & 255] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const ch = (ty, d) => { const L = Buffer.alloc(4); L.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(ty), d]); const C = Buffer.alloc(4); C.writeUInt32BE(crc(td)); return Buffer.concat([L, td, C]); };
  const raw = Buffer.concat(Array.from({ length: h }, () => Buffer.concat([Buffer.from([0]), Buffer.from(Array(w).fill([255, 80, 40, 255]).flat())])));
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  fs.writeFileSync('/tmp/ffimg/red.png', Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', ih), ch('IDAT', zlib.deflateSync(raw)), ch('IEND', Buffer.alloc(0))])); }
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  let ok = true; p.setDefaultTimeout(15000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  // 1. Glyphs-Datei mit voller Farbe und SVG-Ebene
  await p.evaluate((t) => window.__ff.openText(t, 'V3.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsFileFormatv3.glyphs', 'utf8')); await sleep(300);
  const k = await p.evaluate(() => { const f = window.__ff.app.font; const m = f.masters[0]; const at = (n) => ((f.layer(n, m) || {}).assoc || []).map((e) => JSON.stringify(e.attr) + ':' + e.editable + (e.image ? ':img' : '')); return { A: at('A'), D: at('D') }; });
  chk(k.A.some((x) => /"color":1.*true/.test(x)) && k.D.some((x) => /"svg":1.*true:img/.test(x)), 'volle Farbe und SVG-Ebene (mit Bild) bearbeitbar gelesen ' + JSON.stringify(k));
  const t1 = await p.evaluate(() => window.__ff.glyphsText()); chk(/svg = 1;/.test(t1) && /imagePath = files\/Smily.svg;/.test(t1), 'SVG-Ebene mit Bildpfad bleibt beim Speichern');
  // 2. neue Schrift: volle Farbe in der Seitenleiste anlegen und färben
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['a'], false)); await sleep(300);
  await p.click('[data-pal="colors"] [data-cl="addFull"]'); await sleep(250);
  chk(await p.evaluate(() => { const a = window.__ff.app; return !!a.subLayer && +((a.font.layer('a', a.master).assoc[a.subLayer.i].attr || {}).color) === 1; }), '+ Full Color legt Ebene an und wählt sie');
  await p.evaluate(() => { const el = document.querySelector('[data-pal="attributes"] [data-at="fc"]'); el.value = '#2f6fdf'; el.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(200);
  const fill = await p.evaluate(() => { const a = window.__ff.app; const S = a.font.layer('a', a.master).assoc[a.subLayer.i]; return S.paths.map((P) => (P.attr || {}).fillColor); });
  chk(fill.length && fill.every((c) => c && c[0] === 47 && c[1] === 111 && c[2] === 223), 'Füllfarbe für alle Formen gesetzt ' + JSON.stringify(fill[0]));
  await p.screenshot({ path: '/tmp/ffshots/fullcolor.png' });
  // 3. SVG-Ebene mit Bild
  await p.evaluate(() => window.__ff.openEdit(['h'], false)); await sleep(300);
  await p.click('[data-pal="colors"] [data-cl="addSvg"]'); await sleep(250);
  { const [fc] = await Promise.all([p.waitForFileChooser(), p.click('[data-pal="colors"] [data-cl="img"]')]); await fc.accept(['/tmp/ffimg/star.svg']); } await sleep(700);
  chk(await p.evaluate(() => { const a = window.__ff.app; const S = a.font.layer('h', a.master).assoc.find((e) => +(e.attr || {}).svg === 1); return !!(S && S.image && /svg/.test(S.image.data)); }), 'SVG-Ebene: Bild platziert');
  // 4. iColor-Ebene mit PNG
  await p.evaluate(() => window.__ff.openEdit(['n'], false)); await sleep(300);
  await p.click('[data-pal="colors"] [data-cl="addSbix"]'); await sleep(250);
  { const [fc] = await Promise.all([p.waitForFileChooser(), p.click('[data-pal="colors"] [data-cl="img"]')]); await fc.accept(['/tmp/ffimg/red.png']); } await sleep(700);
  const sz = await p.evaluate(() => { const a = window.__ff.app; const S = a.font.layer('n', a.master).assoc.find((e) => (e.attr || {}).sbixSize !== undefined); return S && S.image ? S.attr.sbixSize : null; });
  chk(sz === 160, 'iColor-Ebene 160 px mit Bild');
  // 5. speichern/laden
  const txt = await p.evaluate(() => window.__ff.glyphsText()); fs.writeFileSync('/tmp/ffshots/cl2.glyphs', txt);
  chk(/color = 1;/.test(txt) && /fillColor = \(47,111,223,255\);/.test(txt) && /svg = 1;/.test(txt) && /sbixSize = 160;/.test(txt), 'gespeichert: color/fillColor/svg/sbixSize');
  await p.evaluate((t) => window.__ff.openText(t, 'R2.glyphs'), txt); await sleep(400);
  chk(await p.evaluate(() => { const a = window.__ff.app; const f = a.font, m = a.master; const S = (n, fn) => (f.layer(n, m).assoc || []).find(fn); const A = S('a', (e) => +(e.attr || {}).color === 1), B = S('h', (e) => +(e.attr || {}).svg === 1), C = S('n', (e) => (e.attr || {}).sbixSize !== undefined);
    return !!(A && A.editable && A.paths[0].attr.fillColor && B && B.image && B.image.data && C && C.image && C.image.data); }), 'wieder geladen: Farben und Bilder da');
  // 6. Export
  const r = await p.evaluate(async () => { window.__dl = []; const o = URL.createObjectURL; URL.createObjectURL = (bl) => { window.__dl.push(bl); return o(bl); }; window.__ff.runCmd('export'); }); await sleep(400);
  await p.evaluate(() => { document.querySelector('[data-ex-tab="otf"]').click(); document.querySelector('[name="exFl"][value="cff"]').checked = true; const c = document.querySelector('#exC'); if (c.checked) c.click(); const d = document.querySelector('#exD'); if (d && d.checked) d.click(); const w = document.querySelector('#exW'); if (w && w.checked) w.click(); });
  await p.click('#dlgBtns [data-i="1"]'); for (let i = 0; i < 60; i++) { await sleep(250); if (await p.evaluate(() => window.__dl.length)) break; } await sleep(800);
  const files = await p.evaluate(async () => Promise.all(window.__dl.map(async (bl) => Array.from(new Uint8Array(await bl.arrayBuffer())))));
  const otf = files.find((d) => d[0] === 0x4f && d[1] === 0x54) || files[0]; fs.writeFileSync('/tmp/ffshots/colorlayers.otf', Buffer.from(otf || []));
  const py = `from fontTools.ttLib import TTFont
f=TTFont('/tmp/ffshots/colorlayers.otf'); go=f.getGlyphOrder()
print('tables', ' '.join(sorted(f.keys())))
if 'COLR' in f: print('colr_a', 'a' in (getattr(f['COLR'],'ColorLayers',None) or {}) or any(go[r.BaseGlyph] == 'a' if isinstance(r.BaseGlyph,int) else r.BaseGlyph == 'a' for r in (f['COLR'].table.BaseGlyphRecordArray.BaseGlyphRecord if getattr(f['COLR'],'table',None) and f['COLR'].table.BaseGlyphRecordArray else [])))
if 'SVG ' in f: print('svg_h', any(go.index('h') in range(d[1], d[2]+1) for d in f['SVG '].docList))
if 'sbix' in f: print('sbix', sorted(f['sbix'].strikes.keys()), 'n' in f['sbix'].strikes[160].glyphs and f['sbix'].strikes[160].glyphs['n'].graphicType)`;
  const out = execFileSync('/tmp/ttfa/v/bin/python', ['-c', py]).toString(); console.log(out.trim());
  chk(/colr_a True/.test(out), 'COLR enthält a (volle Farbe)');
  chk(/svg_h True/.test(out), 'SVG-Tabelle enthält h (SVG-Ebene)');
  chk(/sbix \[160\] png/.test(out), 'sbix 160 px enthält n als PNG');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
