// Runde 3: Bilder als PDF/TIFF/PSD (FT3-199, Decoder vom CDN – hier aus node_modules ausgeliefert), Show Image aus nur bei Glyphen mit Umriss (FT3-200),
// Hintergrund-Kontextmenü ohne Anker/Komponente/Export/Farbe (FT3-182), Untermenü bleibt im Fenster (FT3-185)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const VEND = '/tmp/vend/node_modules/';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 850 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.setRequestInterception(true); const cdn = [];
  p.on('request', (r) => { const u = r.url(); const m = u.match(/^https:\/\/cdn\.jsdelivr\.net\/npm\/([^@]+)@[^/]+\/(.*)$/); if (m) { cdn.push(m[1]); const f = path.join(VEND, m[1], m[2]); if (fs.existsSync(f)) return r.respond({ status: 200, contentType: 'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: fs.readFileSync(f) }); return r.respond({ status: 404, body: '' }); } r.continue(); });
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; p.setDefaultTimeout(20000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => window.__ff.openEdit(['a'], false)); await sleep(200);
  const add = async (file) => { const [fc] = await Promise.all([p.waitForFileChooser(), p.evaluate(() => { window.__ff.runCmd('addImage'); })]); await fc.accept([file]);
    for (let i = 0; i < 60; i++) { await sleep(250); const r = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); return L.image && L.image.path; }); if (r && r === path.basename(file)) break; } await sleep(200);
    return p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); const im = L.image; if (!im) return null; return new Promise((res) => { const e = new Image(); e.onload = () => { const c = document.createElement('canvas'); c.width = e.naturalWidth; c.height = e.naturalHeight; const g = c.getContext('2d'); g.drawImage(e, 0, 0); const d = g.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data; const all = g.getImageData(0, 0, c.width, c.height).data; let ink = 0; for (let i = 3; i < all.length; i += 4 * 97) if (all[i] > 128) ink++; res({ ink, path: im.path, png: im.data.startsWith('data:image/png'), w: c.width, h: c.height, mid: [...d] }); }; e.onerror = () => res({ path: im.path, bad: true }); e.src = im.data; }); }); };
  let r = await add('/tmp/imgt/t.tif'); chk(r && r.png && r.w === 200 && r.h === 300 && r.mid[0] > 150 && r.mid[1] < 80, 'TIFF gelesen (UTIF2) ' + JSON.stringify(r));
  r = await add('/tmp/imgt/t.psd'); chk(r && r.png && r.w === 120 && r.h === 80 && r.mid[2] > 180, 'PSD gelesen (ag-psd) ' + JSON.stringify(r));
  r = await add('/tmp/imgt/t.pdf'); chk(r && r.png && Math.max(r.w, r.h) === 2400 && r.ink > 50, 'PDF erste Seite gerendert (pdf.js) ' + JSON.stringify(r && { w: r.w, h: r.h, ink: r.ink }));
  chk(['utif2', 'ag-psd', 'pdfjs-dist'].every((x) => cdn.includes(x)), 'Decoder erst bei Bedarf geladen: ' + [...new Set(cdn)].join(','));
  // Show Image aus: in Glyphe mit Umriss verborgen, in leerer Glyphe sichtbar
  await p.evaluate(() => { window.__ff.app.settings.showImage = false; window.__ff.changed('view'); }); await sleep(150);
  const hitImg = (gn) => p.evaluate((gn) => { const a = window.__ff.app; const L = a.font.layer(gn, a.master); return !!L.image; }, 'a');
  chk(await hitImg('a'), 'Bild an a vorhanden');
  const vis = await p.evaluate(() => { const a = window.__ff.app; return [a.font.layer('a', a.master).paths.length > 0]; });
  chk(vis[0], 'a hat Umrisse');
  chk(await p.evaluate(() => window.__ffImgShown(window.__ff.app.font.layer('a', window.__ff.app.master)) === false), 'Show Image aus: Bild in a verborgen');
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); const im = L.image; window.__ff.openEdit(['h'], false); const L2 = a.font.layer('h', a.master); L2.paths = []; L2.components = []; L2.image = JSON.parse(JSON.stringify(im)); window.__ff.changed('layer'); }); await sleep(150);
  chk(await p.evaluate(() => window.__ffImgShown(window.__ff.app.font.layer('h', window.__ff.app.master)) === true), 'Show Image aus: in leerer Glyphe trotzdem sichtbar');
  await p.evaluate(() => { window.__ff.app.settings.showImage = true; window.__ff.openEdit(['a'], false); delete window.__ff.app.font.layer('a', window.__ff.app.master).image; window.__ff.changed('layer'); }); await sleep(150);
  // Hintergrund-Kontextmenü
  await p.evaluate(() => { window.__ff.runCmd('bgEdit'); }); await sleep(150);
  chk(await p.evaluate(() => window.__ff.app.bgEdit === true), 'Hintergrund bearbeiten an');
  const c = await p.evaluate(() => { const r = document.querySelector('#editWrap canvas').getBoundingClientRect(); return [r.left + 40, r.top + 40]; });
  await p.mouse.click(c[0], c[1], { button: 'right' }); await sleep(200);
  let it = await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].map((e) => e.querySelector('.lb') ? e.querySelector('.lb').textContent.trim() : e.textContent.trim()));
  const colors = await p.evaluate(() => !!document.querySelector('#ctxMenu .ctxColors'));
  chk(!it.some((x) => /^(Add Anchor|Add Component|Export|Locked)$/.test(x)) && !colors, 'Hintergrund: keine Anker/Komponente/Export/Glyphenfarbe (' + it.join('|') + ')');
  await p.keyboard.press('Escape'); await sleep(80); await p.evaluate(() => { window.__ff.runCmd('bgEdit'); }); await sleep(120);
  // Untermenü bleibt im Fenster: Rechtsklick weit unten
  const c2 = await p.evaluate(() => { const r = document.querySelector('#editWrap canvas').getBoundingClientRect(); return [r.left + 60, r.bottom - 20]; });
  await p.mouse.click(c2[0], c2[1], { button: 'right' }); await sleep(200);
  const sub = await p.evaluate(() => { const s = [...document.querySelectorAll('#ctxMenu .mi.sub')].find((e) => /Copy Glyph Names/.test(e.textContent)); if (!s) return null; const r = s.getBoundingClientRect(); return [r.left + 20, r.top + r.height / 2]; });
  chk(!!sub, 'Untermenü Copy Glyph Names da');
  if (sub) { await p.mouse.move(sub[0], sub[1]); await sleep(250); const rr = await p.evaluate(() => { const s = [...document.querySelectorAll('#ctxMenu .mi.sub')].find((e) => /Copy Glyph Names/.test(e.textContent)).querySelector('.subPop').getBoundingClientRect(); return { top: s.top, bottom: s.bottom, right: s.right, h: innerHeight, w: innerWidth }; });
    chk(rr.bottom <= rr.h && rr.top >= 0 && rr.right <= rr.w, 'Untermenü ganz im Fenster ' + JSON.stringify(rr)); }
  await p.keyboard.press('Escape');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
