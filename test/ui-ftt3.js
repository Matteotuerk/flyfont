// Runde 3 TrueType Instructor: Rundungs-Symbole (inkl. GDI), No Stem, Triple, Umschalt-Mehrfachwahl, Abzeichen ziehen, Kontextmenü, E ohne Dialog, Interpolate-Regel, DirectWrite, Wasserfall mit Tab-Glyphen + Maßstab
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; p.setDefaultTimeout(15000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => window.__ff.openEdit(['a', 'h'], false)); await sleep(200);
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); L.hints = (L.hints || []).filter((x) => !x.tt); window.__ff.setTool('ttinstr'); window.__ff.changed('layer'); }); await sleep(200);
  const pts = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); const all = []; L.paths.forEach((P, ci) => P.pts.forEach((q, i) => { if (q.t !== 'o') all.push([ci, i, q.a[0], q.a[1]]); })); return all.sort((x, y) => x[3] - y[3] || x[2] - y[2]); });
  const sel = (keys) => p.evaluate((keys) => { const a = window.__ff.app; a.sel.clear(); for (const k of keys) a.sel.add('n:' + k[0] + ':' + k[1]); window.__ff.changed('sel'); }, keys);
  const tt = () => p.evaluate(() => { const a = window.__ff.app; return (a.font.layer('a', a.master).hints || []); });
  const n = pts.length; const P0 = pts[0], P1 = pts[1], P2 = pts[Math.floor(n / 3)], P3 = pts[Math.floor(n / 2)], P4 = pts[Math.floor(2 * n / 3)], P5 = pts[n - 1], P6 = pts[n - 2];
  // drei Stems
  for (const [x, y] of [[P0, P2], [P1, P3], [P4, P5]]) { await sel([x, y]); await p.keyboard.press('s'); await sleep(80); }
  let h = await tt(); const st = h.map((x, k) => [x, k]).filter(([x]) => x.tt === 'stem').map(([, k]) => k);
  chk(st.length === 3 && st.every((k) => h[k].round === 4), 'drei Stems, Standard No Rounding wie im Handbuch (' + st.length + ')');
  // Info-Feld: fünf Rundungs-Symbole, GDI = 3
  await p.evaluate((k) => { window.__ffTT.ttUI.sel = k; window.__ff.changed('view'); }, st[0]); await sleep(120);
  chk(await p.evaluate(() => document.querySelectorAll('#ttHint .thR button').length) === 5, 'fünf Rundungsknöpfe mit Symbolen');
  chk(await p.evaluate(() => [...document.querySelectorAll('#ttHint .thR button')].map((b) => b.title).join('|')) === 'Round|Round Up|Round Down|No Rounding|Round only in GDI ClearType', 'Titel der Knöpfe in Handbuch-Reihenfolge');
  await p.click('#ttHint [data-thr="3"]'); await sleep(100); chk((await tt())[st[0]].round === 3, 'Round only in GDI ClearType gespeichert (3)');
  chk(await p.evaluate(() => document.querySelector('#ttHint [data-thr="3"]').classList.contains('on')), 'aktiver Knopf markiert');
  // No Stem
  await p.select('#thStem', '-1'); await sleep(100); chk((await tt())[st[0]].stem === -1, 'No Stem gespeichert (-1)');
  await p.select('#thStem', '-2'); await sleep(100); chk((await tt())[st[0]].stem === undefined, 'Auto entfernt den Stem-Index');
  // Umschalt-Klick auf Abzeichen → Mehrfachwahl, Make Triple Hint
  const badge = (k) => p.evaluate((k) => { const u = window.__ffTT.ttUI; const c = document.querySelector('#editWrap canvas').getBoundingClientRect(); const x = u.badges.find((b) => b.k === k); return x ? { x: c.left + x.x + 4, y: c.top + x.y + 7 } : null; }, k);
  const bs = []; for (const k of st) bs.push(await badge(k));
  chk(bs.every(Boolean), 'Abzeichen aller drei Stems gefunden');
  if (bs.every(Boolean)) {
    await p.mouse.click(bs[0].x, bs[0].y); await p.keyboard.down('Shift'); await p.mouse.click(bs[1].x, bs[1].y); await p.mouse.click(bs[2].x, bs[2].y); await p.keyboard.up('Shift'); await sleep(120);
    chk(await p.evaluate(() => new Set([window.__ffTT.ttUI.sel, ...window.__ffTT.ttUI.multi]).size) === 3, 'Umschalt-Klick wählt drei Anweisungen');
    await p.mouse.click(bs[2].x, bs[2].y, { button: 'right' }); await sleep(200);
    const items = await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].map((e) => e.textContent.trim()));
    chk(items[0] === 'Reverse' && items[1] === 'Make Triple Hint', 'Kontextmenü: Reverse + Make Triple Hint (' + items.slice(0, 6).join(', ') + ')');
    await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].find((e) => /Make Triple Hint/.test(e.textContent)).click()); await sleep(150); h = await tt();
    chk(st.every((k) => (h[k].round & 128) === 128), 'Make Triple Hint setzt +128 an allen drei');
    const t = await p.evaluate(() => window.__ff.glyphsText()); chk(/options = 13[0-9];/.test(t), 'Triple als options ≥128 gespeichert');
  }
  // Abzeichen ziehen = Ursprung an anderen Punkt setzen
  await p.evaluate(() => { window.__ffTT.ttUI.multi.clear(); window.__ffTT.ttUI.sel = null; window.__ff.changed('view'); }); await sleep(80);
  { const b0 = await badge(st[2]); const to = await p.evaluate((q) => { const c = document.querySelector('#editWrap canvas').getBoundingClientRect(); const s = window.__ffTT.scr([q[2], q[3]]); return [c.left + s[0], c.top + s[1]]; }, P6);
    const before = (await tt())[st[2]].o.join();
    await p.mouse.move(b0.x, b0.y); await p.mouse.down(); await p.mouse.move((b0.x + to[0]) / 2, (b0.y + to[1]) / 2, { steps: 4 }); await p.mouse.move(to[0], to[1], { steps: 4 }); await p.mouse.up(); await sleep(150);
    const after = (await tt())[st[2]].o.join(); chk(after === P6[0] + ',' + P6[1] && after !== before, 'Abzeichen ziehen hängt den Ursprung um (' + before + ' → ' + after + ')'); }
  // Interpolate: braucht zwei berührte + einen unberührten Punkt
  { const un = pts.find((q) => !(h = null) && ![P0, P1, P2, P3, P4, P5, P6].includes(q)); const n0 = (await tt()).length;
    await sel([P0, P1, P2]); await p.keyboard.press('g'); await sleep(100); chk((await tt()).length === n0, 'G mit drei berührten Punkten legt nichts an');
    await sel([P0, P3, un]); await p.keyboard.press('g'); await sleep(100); const L = await tt(); chk(L.length === n0 + 1 && L[n0].tt === 'ip' && L[n0].p[1] === un[1], 'G mit zwei berührten + einem unberührten = Interpolate'); }
  // E: Delta ohne Dialog, im Info-Feld
  { const n0 = (await tt()).length; await sel([P5]); await p.keyboard.press('e'); await sleep(150);
    chk(!(await p.evaluate(() => !!document.querySelector('#dlg:not([hidden]), .dlg.open'))), 'E öffnet keinen Dialog');
    const L = await tt(); chk(L.length === n0 + 1 && L[n0].tt === 'delta' && L[n0].h === true, 'E legt senkrechtes Delta an');
    chk(await p.evaluate(() => { const b = document.getElementById('ttHint'); return b && !b.hidden && /Delta/.test(b.textContent); }), 'Delta im Info-Feld gewählt'); }
  // Kontextmenü mit gewählten Punkten
  { await p.evaluate(() => { window.__ffTT.ttUI.sel = null; window.__ff.changed('view'); }); await sel([P0, P2]);
    const c = await p.evaluate(() => { const r = document.querySelector('#editWrap canvas').getBoundingClientRect(); return [r.left + 60, r.top + 60]; });
    await p.mouse.click(c[0], c[1], { button: 'right' }); await sleep(200);
    const items = await p.evaluate(() => [...document.querySelectorAll('#ctxMenu .mi')].map((e) => e.textContent.trim()).join('|'));
    for (const w of ['Snap Point', 'Stem', 'Shift Points', 'Autohint', 'Show Pixel Preview', 'Show Point Indexes', '2×']) chk(items.includes(w), 'Kontextmenü enthält ' + w);
    await p.keyboard.press('Escape'); await sleep(80); }
  // Vorschau: DirectWrite, Wasserfall mit allen Tab-Glyphen, Maßstab
  await p.evaluate(() => { window.__ff.runCmd('ttwScale2'); }); await sleep(100);
  chk(await p.evaluate(() => window.__ff.app.settings.ttwScale) === 2, 'Maßstab 2× gesetzt');
  const modes = await p.evaluate(() => [...document.querySelectorAll('#ttBar select option, #ttBar [data-ttm]')].map((o) => o.textContent.trim() || o.dataset.ttm));
  chk(modes.includes('DirectWrite') && modes.indexOf('Grayscale') === 0, 'Darstellung Grayscale/ClearType/DirectWrite (' + modes.join(',') + ')');
  const wf = await p.evaluate(() => { const r = document.querySelector('#ttWater .ttwR'); return r ? [...r.querySelectorAll('canvas')].map((c) => c.dataset.ttn) : []; });
  chk(wf.includes('a') && wf.includes('h'), 'Wasserfall zeigt alle Glyphen des Tabs (' + wf.join(',') + ')');
  chk(await p.evaluate(() => { const c = document.querySelector('#ttWater canvas'); return c && parseFloat(c.style.width) === c.width * 2; }), 'Wasserfall-Pixel im Maßstab 2×');
  { const s0 = await p.evaluate(() => { const w = document.getElementById('ttWater'); w.scrollTop = 0; return w.scrollHeight > w.clientHeight; }); const r = await p.evaluate(() => { const b = document.getElementById('ttWater').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height - 20]; });
    await p.mouse.move(r[0], r[1]); await p.mouse.down(); await p.mouse.move(r[0], r[1] - 120, { steps: 6 }); await p.mouse.up(); await sleep(80);
    chk(!s0 || await p.evaluate(() => document.getElementById('ttWater').scrollTop) > 50, 'Wasserfall mit der Maus ziehen scrollt'); }
  await p.screenshot({ path: '/tmp/ffshots/ftt3.png' });
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
