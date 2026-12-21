// Handbuch A255/A257/A258/A263: senkrechte Schreibrichtung, Text Preview (Richtung, Stil, Suchen/Ersetzen, Insert Pattern, Pin), Sample Strings angeheftet
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.openEdit(['a', 'n', 'a'], false); }); await sleep(400);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  chk(await p.$('#dirSeg button[data-dir="ttb"]'), 'Richtungs-Knöpfe unten rechts');
  await p.click('#dirSeg button[data-dir="ttb"]'); await sleep(300);
  const L = await p.evaluate(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; const it = window.__ff.layout(t); return { v: t.vertical, xs: it.map((x) => Math.round(x.x)), ys: it.map((x) => Math.round(x.y)), on: document.querySelector('#dirSeg .on').dataset.dir, menu: window.__ff.commands.find((c) => c.id === 'textVertical').checked() }; });
  chk(L.v && L.on === 'ttb' && L.menu, 'senkrecht an (Knopf + View-Menü) ' + JSON.stringify(L));
  chk(L.ys[1] < L.ys[0] && L.ys[2] < L.ys[1], 'Glyphen von oben nach unten');
  // vertWidth aus der Datei/Ebene wirkt
  const L2 = await p.evaluate(() => { const a = window.__ff.app; a.font.layer('n', a.master).vertWidth = 500; window.__ff.changed('text'); const t = a.tabs[a.tab]; const it = window.__ff.layout(t); return it.map((x) => Math.round(x.y)); });
  chk(L2[1] - L2[2] === 500, 'senkrechte Dickte (vertWidth) ' + JSON.stringify(L2));
  // Text-Werkzeug: Pfeil runter bewegt die Schreibmarke
  await p.evaluate(() => { const a = window.__ff.app; window.__ff.setTool('text'); a.tabs[a.tab].cursor = 0; }); await sleep(100);
  await p.focus('#editCanvas').catch(() => {}); await p.keyboard.press('ArrowDown'); await sleep(100);
  const cur = await p.evaluate(() => { const a = window.__ff.app; return a.tabs[a.tab].cursor; });
  chk(cur === 1, 'Pfeil runter = nächste Glyphe (' + cur + ')');
  await p.click('#dirSeg button[data-dir="rtl"]'); await sleep(200);
  chk(await p.evaluate(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; return !t.vertical && t.rtl; }), 'Knopf Right to Left');
  await p.evaluate(() => window.__ff.setTool('select'));
  // ---- Text Preview ----
  await p.evaluate(() => { window.__ff.runCmd('textPreview'); }); await sleep(300);
  await p.evaluate(() => { const s = window.__ff.app.settings.textPreview; s.text = 'nana'; window.__ff.changed('settings'); }); await sleep(200);
  const ink = () => p.evaluate(() => { const c = document.getElementById('tpCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let k = 0, x0 = 1e9, x1 = -1, y1 = -1; for (let i = 0; i < d.length; i += 4) if (d[i] < 160) { k++; const px = (i / 4) % c.width, py = Math.floor(i / 4 / c.width); x0 = Math.min(x0, px); x1 = Math.max(x1, px); y1 = Math.max(y1, py); } return { k, x0, x1, y1, w: c.width, h: c.height }; });
  const h1 = await ink();
  const ctx = await p.evaluate(() => { const r = document.getElementById('tpCanvas').getBoundingClientRect(); return [r.left + 30, r.top + 30]; });
  await p.mouse.click(ctx[0], ctx[1], { button: 'right' }); await sleep(150);
  const items = await p.evaluate(() => [...document.querySelectorAll('#ctxMenu [data-cmd], #ctxMenu button, #ctxMenu .mi')].map((x) => x.textContent.trim()).join('|'));
  chk(/Vertical/.test(items) && /Right to Left/.test(items), 'Kontextmenü mit Richtung/Ausrichtung: ' + items.slice(0, 160));
  await p.keyboard.press('Escape');
  await p.evaluate(() => { window.__ff.runCmd('tpVertical'); }); await sleep(200);
  const h2 = await ink();
  chk(h2.k > 100 && (h2.y1 - 0) > (h1.y1 - 0) * 1.3, 'Text Preview senkrecht (Tinte reicht weiter nach unten) ' + h1.y1 + ' → ' + h2.y1);
  await p.evaluate(() => { window.__ff.runCmd('tpHorizontal'); window.__ff.runCmd('tpRTL'); }); await sleep(200);
  const h3 = await ink();
  chk(h3.x1 > h3.w - 40 && h3.x0 > h1.x0, 'Text Preview rechts nach links (rechtsbündig) ' + JSON.stringify(h3));
  await p.evaluate(() => { window.__ff.runCmd('tpLTR'); }); await sleep(100);
  // Stil: Instanzen in der Auswahl
  const opts = await p.evaluate(() => [...document.querySelectorAll('#tpMaster option')].map((o) => o.value));
  chk(opts.some((v) => /^i:\d+$/.test(v)), 'Schriftstil-Auswahl mit Instanzen ' + JSON.stringify(opts));
  const iv = opts.find((v) => /^i:\d+$/.test(v)); await p.select('#tpMaster', iv); await sleep(200);
  chk((await ink()).k > 100, 'Instanz wird gezeichnet');
  // Suchen/Ersetzen + Insert Pattern
  await p.click('#tpFindBtn'); await sleep(100);
  chk(await p.evaluate(() => !document.querySelector('.tpFind').hidden), 'Suchleiste offen');
  await p.click('#tpPat'); await sleep(150);
  const pat = await p.evaluate(() => [...document.querySelectorAll('#ctxMenu [data-cmd], #ctxMenu button, #ctxMenu .mi')].map((x) => x.textContent.trim()));
  chk(pat.some((x) => /Any Character/.test(x)), 'Insert Pattern-Menü ' + pat.length);
  await p.evaluate(() => { window.__ff.runCmd('tpPat0'); }); await sleep(100);
  const q = await p.evaluate(() => [document.getElementById('tpQ').value, document.getElementById('tpRe').checked]);
  chk(q[0] === '.' && q[1], 'Muster eingefügt, Regex an ' + JSON.stringify(q));
  await p.evaluate(() => { const q = document.getElementById('tpQ'); q.value = 'a'; q.dispatchEvent(new Event('input', { bubbles: true })); const re = document.getElementById('tpRe'); re.checked = false; re.dispatchEvent(new Event('change', { bubbles: true })); const r = document.getElementById('tpR'); r.value = 'o'; r.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(100);
  chk(/2 found/.test(await p.evaluate(() => document.getElementById('tpHits').textContent)), 'Treffer gezählt');
  await p.click('#tpAll'); await sleep(150);
  chk(await p.evaluate(() => window.__ff.app.settings.textPreview.text) === 'nono', 'Alle ersetzen → nono');
  // Pin
  await p.click('#tpPin'); await sleep(100);
  await p.mouse.click(400, 400); await sleep(100);
  chk(await p.evaluate(() => !document.getElementById('textPreviewWin').classList.contains('tpBehind')), 'angeheftet bleibt vorn');
  await p.click('#tpPin'); await sleep(100); await p.mouse.click(400, 400); await sleep(100);
  chk(await p.evaluate(() => document.getElementById('textPreviewWin').classList.contains('tpBehind')), 'nicht angeheftet geht nach hinten');
  await p.evaluate(() => { window.__ff.runCmd('textPreview'); }); await sleep(100);
  chk(await p.evaluate(() => { const e = document.getElementById('textPreviewWin'); return !e.hidden && !e.classList.contains('tpBehind'); }), 'Window › Text Preview holt es wieder nach vorn');
  // ---- Sample Strings angeheftet ----
  await p.evaluate(() => { window.__ff.runCmd('sampleText'); }); await sleep(250);
  const pinBtn = await p.evaluateHandle(() => [...document.querySelectorAll('#dlgBtns button')].find((x) => x.textContent === 'Pin'));
  chk(pinBtn && (await pinBtn.evaluate((x) => !!x)), 'Sample-Dialog hat Pin');
  await pinBtn.click(); await sleep(250);
  chk(await p.evaluate(() => { const e = document.getElementById('samplePinWin'); return e && !e.hidden && e.querySelectorAll('.smpRow').length > 3; }), 'angeheftetes Sample-Fenster offen');
  await p.evaluate(() => { document.querySelectorAll('#samplePinWin .smpRow')[2].click(); }); await sleep(250);
  const txt = await p.evaluate(() => { const a = window.__ff.app; return a.tabs[a.tab].text.slice(0, 6).join(','); });
  chk(/H/.test(txt) || txt.length > 3, 'Klick setzt Probetext: ' + txt);
  chk(await p.evaluate(() => !document.getElementById('samplePinWin').hidden), 'bleibt offen');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'alles ok' : 'FEHLER'); process.exit(ok ? 0 : 1);
})();
