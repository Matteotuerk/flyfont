// Runde 4 Handbuch-Punkte Filter-Strang: F123 SBIX to SVG Pixelgröße
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1300, height: 800 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  // F123: SBIX to SVG wählt die iColor-Ebene nach Pixelgröße (genau, sonst kleinste darüber, sonst größte)
  const r = await p.evaluate(() => { const L = { assoc: [32, 64, 128].map((s) => ({ attr: { sbixSize: s }, image: { data: 'img' + s } })) }; const k = (px) => (window.__ffSbix.pick(L, px) || {}).data; return [k(128), k(100), k(20), k(300), k(1)]; });
  chk(JSON.stringify(r) === JSON.stringify(['img128', 'img128', 'img32', 'img128', 'img128']), 'SBIX to SVG: 128 → 128, 100 → 128, 20 → 32, 300 → 128, 1 → größte ' + JSON.stringify(r));
  // F65: Show Preview Address… im Instructor-Kontextmenü
  await p.evaluate(() => { const a = window.__ff.app; a.settings.allMasters = false; window.__ff.openEdit(['h'], false); const L = a.font.layer('h', a.master); const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false }); L.paths = [{ closed: true, pts: [pt(100, 0), pt(180, 0), pt(180, 700), pt(100, 700)] }]; L.components = []; L.hints = [{ tt: 'stem', h: false, o: [0, 0], t: [0, 1], round: 4 }]; window.__ff.setTool('ttinstr'); window.__ff.changed('layer'); window.__opened = []; window.open = (u) => { window.__opened.push(u); return {}; }; }); await sleep(300);
  const ctx = async () => { const r = await p.evaluate(() => { const c = document.getElementById('editCanvas').getBoundingClientRect(); return [c.left + 80, c.top + 80]; }); await p.mouse.click(r[0], r[1], { button: 'right' }); await sleep(200); };
  await ctx(); chk(await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].some((e) => /Show Preview Address…/.test(e.textContent))), 'Kontextmenü: Show Preview Address…');
  await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => /Show Preview Address/.test(e.textContent)).click()); for (let i = 0; i < 30 && !(await p.evaluate(() => window.__opened.length)); i++) await sleep(200);
  const pg = await p.evaluate(async () => { const u = window.__opened[0]; if (!u) return null; return (await fetch(u)).text(); });
  chk(pg && /@font-face\{font-family:DuctusHinted\d+;src:url\(data:font\/ttf;base64,/.test(pg) && /40 px/.test(pg), 'Web: Vorschauseite mit gehinteter TTF und Wasserfall 8–40 px im neuen Tab');
  const fpgm = await p.evaluate(async () => { const b = await window.__ffTTWeb.hintedTTF(); const ff = new FontFace('Chk', b); await ff.load(); const v = new DataView(b.buffer, b.byteOffset); const n = v.getUint16(4); const tags = []; for (let i = 0; i < n; i++) tags.push(String.fromCharCode(b[12 + 16 * i], b[13 + 16 * i], b[14 + 16 * i], b[15 + 16 * i])); return tags; });
  chk(fpgm.includes('glyf') && (fpgm.includes('fpgm') || fpgm.includes('prep') || fpgm.includes('cvt ')), 'TTF lädt im Browser und hat TrueType-Programme ' + fpgm.join(','));
  // Windows-App: Server-Adresse im Dialog, Inhalt = Vorschauseite
  await p.evaluate(() => { window.__pushed = []; window.__TAURI__ = { core: { invoke: async (c, a) => { if (c === 'preview_start') return 'http://192.168.0.5:8765/'; if (c === 'preview_push') window.__pushed.push(a.svg); return 0; } } }; });
  await ctx(); await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => /Show Preview Address/.test(e.textContent)).click()); await sleep(600);
  chk(await p.evaluate(() => !document.getElementById('dialog').hidden && document.getElementById('twpUrl').value === 'http://192.168.0.5:8765/' && /Copy/.test(document.getElementById('dlgBtns').textContent)), 'App: Dialog mit Adresse und Copy');
  for (let i = 0; i < 30 && !(await p.evaluate(() => window.__pushed.length)); i++) await sleep(200);
  chk(await p.evaluate(() => /data:font\/ttf;base64/.test(window.__pushed[window.__pushed.length - 1] || '')), 'App: Server bekommt die Vorschauseite mit gehinteter Schrift');
  await p.click('#dlgBtns [data-i="0"]'); await sleep(200); await p.evaluate(() => { delete window.__TAURI__; });
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
