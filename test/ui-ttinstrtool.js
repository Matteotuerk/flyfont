// TrueType-Instructor-Werkzeug (Umschalt+I): Tasten A/S/F/G/X wie Glyphs, Richtung, Abzeichen wählen + Entf, Shift als TTShift + SHP-Bytecode
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const { execFileSync } = require('child_process');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; p.setDefaultTimeout(15000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => window.__ff.openEdit(['a'], false)); await sleep(200);
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); L.hints = (L.hints || []).filter((x) => !x.tt); window.__ff.changed('layer'); });
  await p.keyboard.press('i'); await sleep(150);
  chk(await p.evaluate(() => window.__ff.app.tool) === 'hoi', 'Taste I wählt bei mehreren Mastern Higher-Order Interpolation (Handbuch: shortcut I)');
  await p.keyboard.down('Shift'); await p.keyboard.press('I'); await p.keyboard.up('Shift'); await sleep(150);
  chk(await p.evaluate(() => window.__ff.app.tool) === 'ttinstr', 'Umschalt+I wechselt zum TrueType Instructor');
  await p.keyboard.press('v'); await sleep(80); await p.keyboard.press('i'); await sleep(150);
  chk(await p.evaluate(() => window.__ff.app.tool) === 'ttinstr', 'I merkt sich danach den Instructor');
  chk(await p.evaluate(() => !!document.querySelector('[data-tool="ttinstr"]')), 'Knopf in der Werkzeugleiste');
  chk(await p.evaluate(() => { const b = document.getElementById('ttBar'); return b && !b.hidden && !!b.querySelector('[data-ttd]'); }), 'Pixel-Leiste mit Richtungsknopf sichtbar');
  const pts = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); const all = []; L.paths.forEach((P, ci) => P.pts.forEach((q, i) => all.push([ci, i, q.a[0], q.a[1]]))); return all; });
  const lo = pts.slice().sort((x, y) => x[3] - y[3] || x[2] - y[2]); const bot = lo[0], top = lo[lo.length - 1];
  const mid = pts.find((x) => x[3] > bot[3] + 50 && x[3] < top[3] - 50);
  const other = pts.filter((x) => x !== bot && x !== top && x !== mid).sort((x, y) => x[3] - y[3])[0];
  const sel = (keys) => p.evaluate((keys) => { const a = window.__ff.app; a.sel.clear(); for (const k of keys) a.sel.add('n:' + k[0] + ':' + k[1]); window.__ff.changed('sel'); }, keys);
  const tt = () => p.evaluate(() => { const a = window.__ff.app; return (a.font.layer('a', a.master).hints || []).filter((x) => x.tt); });
  // Klick auf einen Punkt wählt ihn (Bildschirmkoordinaten)
  const scr = await p.evaluate((q) => { return window.__ffTT.scr([q[2], q[3]]); }, bot);
  if (scr) { const r = await p.evaluate(() => { const c = document.querySelector('#editWrap canvas'); const b = c.getBoundingClientRect(); return [b.left, b.top]; }); await p.mouse.click(r[0] + scr[0], r[1] + scr[1]); await sleep(100);
    chk(await p.evaluate((q) => window.__ff.app.sel.has('n:' + q[0] + ':' + q[1]), bot), 'Klick wählt den Punkt'); }
  await sel([bot, top]); await p.keyboard.press('a'); await sleep(100);
  let h = await tt(); chk(h.length === 2 && h.every((x) => x.tt === 'anchor' && x.h === true), 'A = Snap (vertikal) für 2 Punkte');
  chk(await p.evaluate(() => window.__ff.app.tool) === 'ttinstr', 'A wechselt nicht zum Annotation-Werkzeug');
  // roter Umriss: Snap-Punkte liegen bei 12 px genau auf dem Pixelraster, Pixel aus den eigenen Hints
  { const r = await p.evaluate((q) => { const a = window.__ff.app; const upm = +a.font.project.unitsPerEm || 1000; const hp = window.__ffTTV.hintedPaths('a', 12); const y = hp[q[0]].pts[q[1]].a[1] * 12 / upm; const o = q[3] * 12 / upm; const rr = window.__ffTTV.rasterFor('a', 12, 'gray'); return { y, o, h: rr.hinted }; }, top);
    chk(Math.abs(r.y - Math.round(r.y)) < 1e-6 && Math.abs(r.y - r.o) <= 0.5, 'gehinteter Umriss: Snap-Punkt auf ganzem Pixel (' + r.o.toFixed(2) + ' → ' + r.y + ')'); chk(r.h === 'manual', 'Pixelansicht nutzt die eigenen Hints'); }
  await sel([bot, mid]); await p.keyboard.press('s'); await sleep(100); h = await tt(); const st = h.find((x) => x.tt === 'stem');
  chk(st && st.h === true && st.o[0] === bot[0] && st.o[1] === bot[1], 'S = Stem, erster Punkt ist Ursprung');
  { const ipP = pts.find((x) => x !== bot && x !== top && x !== mid && x !== other && x[3] > bot[3] + 20 && x[3] < top[3] - 20) || mid; await sel([bot, top, ipP]); } await p.keyboard.press('g'); await sleep(100); h = await tt(); chk(h.some((x) => x.tt === 'ip' && x.h), 'G = Interpolate');
  { await sel([bot, other]); await p.keyboard.press('f'); await sleep(100); h = await tt(); const sh = h.find((x) => x.tt === 'shift'); chk(sh && sh.o[1] === bot[1] && sh.t[1] === other[1] && sh.h, 'F = Shift vom berührten Punkt aus'); }
  const n0 = (await tt()).length;
  await p.keyboard.press('x'); await sleep(100); chk(await p.evaluate(() => window.__ff.app.settings.ttView.dir) === 'x', 'X = horizontale Richtung');
  await sel([bot]); await p.keyboard.press('a'); await sleep(100); h = await tt(); chk(h.length === n0 + 1 && h[h.length - 1].h === false, 'Snap jetzt horizontal');
  const pp = await p.evaluate(() => window.__ff.app.settings.ttView.ppem); await p.keyboard.press('.'); await sleep(50); chk(await p.evaluate(() => window.__ff.app.settings.ttView.ppem) === pp + 1, '. = größere Pixelgröße');
  await p.keyboard.press(','); await sleep(50);
  await sleep(200); await p.screenshot({ path: '/tmp/ffshots/ttinstrtool.png' });
  // Abzeichen der aktuellen Richtung (horizontal) anklicken und löschen
  const bd = await p.evaluate(() => { const u = window.__ffTT.ttUI; const c = document.querySelector('#editWrap canvas').getBoundingClientRect(); const x = u.badges[0]; return x ? { k: x.k, x: c.left + x.x + 4, y: c.top + x.y + 7, n: u.badges.length } : null; });
  chk(bd && bd.n === 1, 'nur Abzeichen der aktiven Richtung wählbar (' + (bd && bd.n) + ')');
  if (bd) { await p.mouse.click(bd.x, bd.y); await sleep(100); chk(await p.evaluate(() => window.__ffTT.ttUI.sel) === bd.k, 'Klick auf Abzeichen wählt den Hint'); await p.keyboard.press('Delete'); await sleep(100); chk((await tt()).length === n0, 'Entf löscht nur diesen Hint'); }
  // Info-Feld: Stem wählen, Rundung „No Rounding“
  { const k = await p.evaluate(() => { const a = window.__ff.app; return a.font.layer('a', a.master).hints.findIndex((x) => x.tt === 'stem'); }); await p.keyboard.press('x'); await sleep(80);
    await p.evaluate((k) => { window.__ffTT.ttUI.sel = k; window.__ff.changed('view'); }, k); await sleep(100);
    chk(await p.evaluate(() => { const b = document.getElementById('ttHint'); return b && !b.hidden && /Stem/.test(b.textContent); }), 'Info-Feld zeigt den gewählten Stem');
    await p.click('#ttHint [data-thr="4"]'); await sleep(100); chk(await p.evaluate((k) => { const a = window.__ff.app; return a.font.layer('a', a.master).hints[k].round; }, k) === 4, 'Rundung No Rounding gespeichert (options 4)');
    await p.evaluate(() => { window.__ffTT.ttUI.sel = null; window.__ff.changed('view'); }); }
  await p.evaluate(() => window.__ffTT.autohint()); await sleep(100); h = await tt(); chk(h.some((x) => x.tt === 'anchor') && h.some((x) => x.tt === 'stem'), 'Autohint setzt Snap + Stem (' + h.length + ')');
  await p.evaluate(() => { window.__ff.runCmd('undo'); }); await sleep(100);
  const txt = await p.evaluate(() => window.__ff.glyphsText()); chk(/type = TTShift;/.test(txt) && /type = TTSnap;/.test(txt) && /options = 4;\s*origin/.test(txt), 'als TTShift/TTSnap mit options gespeichert');
  h = await tt(); await p.evaluate((t) => window.__ff.openText(t, 'R2.glyphs'), txt); await sleep(300);
  chk(JSON.stringify(await tt()) === JSON.stringify(h), 'wieder geladen gleich (Reihenfolge erhalten)');
  await p.evaluate(() => window.__ff.openEdit(['a'], false)); await sleep(200);
  await p.evaluate(() => { window.__dl = []; const o = URL.createObjectURL; URL.createObjectURL = (bl) => { window.__dl.push(bl); return o(bl); }; window.__ff.runCmd('export'); }); await sleep(400);
  await p.evaluate(() => { document.querySelector('[data-ex-tab="otf"]').click(); document.querySelector('[name="exFl"][value="ttf"]').checked = true; const h = document.querySelector('#exH'); if (!h.checked) h.click(); const c = document.querySelector('#exC'); if (c.checked) c.click(); const d = document.querySelector('#exD'); if (d && d.checked) d.click(); });
  await p.click('#dlgBtns [data-i="1"]'); for (let i = 0; i < 40; i++) { await sleep(250); if (await p.evaluate(() => window.__dl.length)) break; } await sleep(300);
  const bytes = await p.evaluate(async () => Array.from(new Uint8Array(await window.__dl[0].arrayBuffer())));
  fs.writeFileSync('/tmp/ffshots/ttit.ttf', Buffer.from(bytes));
  chk(await p.evaluate(async (a) => { try { const ff = new FontFace('TTIT', new Uint8Array(a)); await ff.load(); return true; } catch (e) { return false; } }, bytes), 'Browser lädt die Schrift (OTS)');
  const out = execFileSync('/tmp/ttfa/v/bin/python', ['-c', "from fontTools.ttLib import TTFont\nf=TTFont('/tmp/ffshots/ttit.ttf')\nprint(f['glyf']['a'].program.getAssembly())"]).toString(); console.log(out.trim().replace(/\n/g, ' '));
  chk(/SHP\[1\]/.test(out) && /MIRP\[01001\]/.test(out) && /IP\[ ?\]/.test(out), 'Bytecode mit SHP, MIRP ohne Rundung, IP');
  // Glyphs-3-Musterdatei: TTSnap/TTDelta (deltaV pro Ort, Achtelpixel) werden gelesen
  await p.evaluate((t) => window.__ff.openText(t, 'V3.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsFileFormatv3.glyphs', 'utf8')); await sleep(300);
  const v3 = await p.evaluate(() => { const a = window.__ff.app; const g = a.font.glyph('A.ss01'); const L = g && Object.values(g.layers)[0]; return (L && L.hints || []).filter((x) => x.tt); });
  chk(v3.some((x) => x.tt === 'anchor' && x.h) && v3.some((x) => x.tt === 'delta' && x.d[100] === 1), 'Glyphs-3-Datei: TTSnap + TTDelta gelesen ' + JSON.stringify(v3));
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
