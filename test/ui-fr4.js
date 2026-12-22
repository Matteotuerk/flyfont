// Runde 4 Filter-Bereich: Hint-Werte im Info-Feld (FT3-129), Add Vertical Hint mit 1 Punkt (FT3-122), Show Pixel Preview schaltet roten Umriss (FT3-173),
// PDF/TIFF ablegen = Bild (FT3-199), SVG auf SVG-Ebene = Bild (FT3-110), Farbebenen ziehen (FT3-101), neuer TT-Stem ohne Rundung (FT3-162)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const VEND = '/tmp/vend/node_modules/';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.setRequestInterception(true); p.on('request', (r) => { const m = r.url().match(/^https:\/\/cdn\.jsdelivr\.net\/npm\/([^@]+)@[^/]+\/(.*)$/); if (m) { const f = path.join(VEND, m[1], m[2]); return fs.existsSync(f) ? r.respond({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(f) }) : r.respond({ status: 404, body: '' }); } r.continue(); });
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  let ok = true; p.setDefaultTimeout(20000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: false });
  await p.evaluate((P) => { const a = window.__ff.app; a.settings.allMasters = false; window.__ff.openEdit(['h'], false); const L = a.font.layer('h', a.master); L.paths = [P]; L.components = []; L.width = 400; L.hints = [{ h: false, o: [0, 0], t: [0, 1] }]; a.sel.clear(); window.__ff.setTool('select'); window.__ff.changed('layer'); },
    { closed: true, pts: [pt(100, 0), pt(180, 0), pt(180, 700), pt(100, 700)] }); await sleep(200);
  // FT3-129: Hint gewählt → Werte an der Stelle des Info-Felds
  { const c = await p.evaluate(() => (window.__ffHint.badges().find((x) => x.k === 0) || {}).c); const s = await p.evaluate((q) => window.__ff.screenOf(q), c); await p.mouse.click(s[0], s[1]); await sleep(250);
    const r = await p.evaluate(() => { const ib = document.getElementById('infoBox'), bx = document.getElementById('psHintBox'); const a = ib.getBoundingClientRect(), c = bx.getBoundingClientRect(); return { docked: ib.classList.contains('hintDocked'), dx: Math.round(a.left - c.left), dy: Math.round(a.top - c.top), vis: !bx.hidden }; });
    chk(r.vis && r.docked && Math.abs(r.dx) <= 1 && Math.abs(r.dy) <= 1, 'Hint-Werte stehen an der Stelle des Info-Felds ' + JSON.stringify(r));
    await p.keyboard.press('Escape'); await p.mouse.click(1000, 200); await sleep(250);
    chk(await p.evaluate(() => !document.getElementById('infoBox').classList.contains('hintDocked')), 'ohne gewählten Hint wieder normales Info-Feld'); }
  // FT3-122: Add Vertical Hint mit einem Punkt
  await p.evaluate(() => { const a = window.__ff.app; a.font.layer('h', a.master).hints = []; a.sel = new Set(['n:0:1']); window.__ff.changed('sel'); window.__ff.runCmd('addVHint'); }); await sleep(150);
  { const H = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('h', a.master).hints; }); chk(H.length === 1 && H[0].h === false && H[0].free && H[0].free[0] === 180 && !H[0].t, 'ein Punkt: freier senkrechter Hint am Punkt, kein selbst gewählter zweiter Punkt ' + JSON.stringify(H)); }
  // FT3-199: PDF auf die Zeichenfläche ziehen
  const drop = (file, type) => p.evaluate(async (b64, name, type) => { const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); const f = new File([bin], name, { type }); const dt = new DataTransfer(); dt.items.add(f); const c = document.getElementById('editCanvas'); const r = c.getBoundingClientRect();
    c.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + 200, clientY: r.top + 200 })); c.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + 200, clientY: r.top + 200 })); }, fs.readFileSync(file).toString('base64'), path.basename(file), type);
  const imgPath = () => p.evaluate(() => { const a = window.__ff.app; const L = window.__ff.app.font.layer('h', a.master); return L.image && L.image.path; });
  await drop('/tmp/imgt/t.pdf', 'application/pdf'); for (let i = 0; i < 40 && (await imgPath()) !== 't.pdf'; i++) await sleep(250);
  chk(await imgPath() === 't.pdf' && await p.evaluate(() => window.__ff.app.font.layer('h', window.__ff.app.master).paths.length) === 1, 'PDF abgelegt = Bild der Ebene (keine Umrisse importiert)');
  await drop('/tmp/imgt/t.tif', ''); for (let i = 0; i < 40 && (await imgPath()) !== 't.tif'; i++) await sleep(250);
  chk(await imgPath() === 't.tif', 'TIFF abgelegt = Bild');
  // FT3-173: Show Pixel Preview schaltet die Umrisse im Instructor
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('h', a.master); delete L.image; L.hints = [{ tt: 'anchor', h: true, o: [0, 2] }]; window.__ff.setTool('ttinstr'); window.__ff.changed('layer'); }); await sleep(300);
  await p.evaluate(() => { const o = CanvasRenderingContext2D.prototype.stroke; window.__redN = 0; CanvasRenderingContext2D.prototype.stroke = function (...a) { if (/214, 40, 40/.test(String(this.strokeStyle))) window.__redN++; return o.apply(this, a); }; });
  const red = async () => { await p.evaluate(() => { window.__redN = 0; window.__ff.changed('view'); }); await sleep(250); return p.evaluate(() => window.__redN); };
  const r0 = await red(); const cc = await p.evaluate(() => { const r = document.getElementById('editCanvas').getBoundingClientRect(); return [r.left + 60, r.top + 60]; });
  await p.mouse.click(cc[0], cc[1], { button: 'right' }); await sleep(200); await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => /Show Pixel Preview/.test(e.textContent)).click()); await sleep(300); const r1 = await red();
  chk(r0 > 0 && r1 === 0, 'Show Pixel Preview blendet den roten Umriss aus (' + r0 + ' → ' + r1 + ')');
  await p.evaluate(() => { window.__ff.app.settings.ttOutlines = true; window.__ff.setTool('select'); });
  // FT3-162: neuer Stem
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('h', a.master); L.hints = []; window.__ff.setTool('ttinstr'); a.sel = new Set(['n:0:0', 'n:0:3']); window.__ff.changed('sel'); }); await sleep(100); await p.keyboard.press('s'); await sleep(150);
  chk(await p.evaluate(() => { const a = window.__ff.app; const h = a.font.layer('h', a.master).hints.find((x) => x.tt === 'stem'); return h && h.round === 4; }), 'neuer TT-Stem steht auf No Rounding');
  await p.evaluate(() => window.__ff.setTool('select'));
  // FT3-110 + FT3-101: SVG-Ebene, Farbebenen ziehen
  await sleep(300); for (let i = 0; i < 2; i++) { await p.evaluate(() => document.querySelector('[data-pal="colors"] [data-cl="add"]').click()); await sleep(200); }
  const order = () => p.evaluate(() => { const a = window.__ff.app; return (a.font.layer('h', a.master).assoc || []).map((e) => JSON.stringify(e.attr)); });
  const o0 = await order(); chk(o0.length === 2, 'zwei Farbebenen');
  await p.evaluate(() => { const rows = [...document.querySelectorAll('.lyColor[data-ci]')]; const dt = new DataTransfer(); const ev = (t, el) => el.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt }));
    ev('dragstart', rows[1]); ev('dragover', rows[0]); ev('drop', rows[0]); ev('dragend', rows[1]); }); await sleep(200);
  const o1 = await order(); chk(o1[0] === o0[1] && o1[1] === o0[0], 'Farbebene per Ziehen nach oben geschoben');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
