// Bedien-Abgleich Runde 4 (Hauptstrang): neues Kern-Paar nur im aktuellen Master, Info for Selection bleibt offen,
// Auto-Ausrichtung (Schlüssel löschen, Strg+Alt+Pfeil), Messer-Tooltip ohne Erase, Formen-Farben nur in Master Compatibility
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 800 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const F = (f, a) => p.evaluate(f, a);
  // Kern-Paar nur im aktuellen Master
  await F(() => { window.__ff.openEdit(['a', 'n'], false); window.__ff.setTool('text'); const a = window.__ff.app; const t = a.tabs[a.tab]; t.cursor = 1; window.__ff.changed('text'); }); await sleep(200);
  await F(() => { const a = window.__ff.app; a.font.project.kerning = []; a.font.glyph('a').rightGroup = ''; a.font.glyph('n').leftGroup = ''; }); 
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.press('ArrowLeft'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(150);
  { const v = await F(() => { const a = window.__ff.app; const e = a.font.project.kerning.find((k) => k.left === 'a' && k.right === 'n'); return e ? a.font.masters.map((m) => e.mv[m] ?? null) : null; });
    chk(v && v[0] !== 0 && v.slice(1).every((x) => x === 0), 'neues Kern-Paar nur im aktuellen Master ' + JSON.stringify(v)); }
  // Info for Selection bleibt offen
  await F(() => { window.__ff.setTool('select'); window.__ff.app.sel.clear(); window.__ff.runCmd('infoSel'); }); await sleep(200);
  await F(() => window.__ff.changed('layer')); await sleep(200);
  chk(await F(() => { const w = document.getElementById('selInfoWin'); return !!w && !w.hidden; }), 'Selection Info bleibt in Edit nach einer Änderung offen');
  await F(() => { document.querySelector('#selInfoWin .kfX').click(); });
  // Messer-Tooltip
  chk(await F(() => { const t = [...document.querySelectorAll('#tools .tool')].map((x) => x.dataset.tip || '').join('|'); return /Knife/.test(t) && !/Erase/.test(t); }), 'Messer-Tooltip nennt kein Erase');
  // Formen-Farben
  chk(await F(() => window.__ff.app.settings.shapeOrder !== true && !window.__ff.commands.find((c) => c.id === 'shapeOrder').checked()), 'Show Shape Order standardmäßig aus (nur Master Compatibility färbt)');
  // Undo je Glyphe (Handbuch A199): a ändern, n ändern, mit a aktiv Strg+Z → nur a zurück
  { const r = await F(async () => { const ff = window.__ff, a = ff.app; ff.openEdit(['a', 'n'], false); ff.setTool('select'); const t = a.tabs[a.tab];
      const w0a = a.font.layer('a', a.master).width, w0n = a.font.layer('n', a.master).width;
      return { w0a, w0n }; });
    await F(() => { const ff = window.__ff, a = ff.app; const t = a.tabs[a.tab]; t.active = 0; ff.changed('active'); }); await sleep(120);
    await F(() => { const i = document.querySelector('#ib_width'); i.value = '777'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
    await F(() => { const ff = window.__ff, a = ff.app; const t = a.tabs[a.tab]; t.active = 1; ff.changed('active'); }); await sleep(150);
    await F(() => { const i = document.querySelector('#ib_width'); i.value = '888'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
    await F(() => { const ff = window.__ff, a = ff.app; const t = a.tabs[a.tab]; t.active = 0; ff.changed('active'); }); await sleep(150);
    await F(() => window.__ff.runCmd('undo')); await sleep(150);
    const w = await F(() => { const a = window.__ff.app; return [a.font.layer('a', a.master).width, a.font.layer('n', a.master).width]; });
    chk(w[0] === r.w0a && w[1] === 888, 'Strg+Z mit aktiver a nimmt nur die Änderung an a zurück (' + w.join(', ') + ' / vorher ' + r.w0a + ')'); }
  // senkrechtes Info-Feld: Kerning mit der Glyphe darüber + obere Gruppe
  await F(() => { const ff = window.__ff, a = ff.app; ff.openEdit(['a', 'n'], false); ff.setTool('select'); a.sel.clear(); const t = a.tabs[a.tab]; t.vertical = true; t.active = 1; a.settings.infoBox = true; ff.changed('all'); }); await sleep(300);
  await F(() => { const i = document.querySelector('#ib_vkt'); i.value = '-30'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  await F(() => { const i = document.querySelector('#ib_tg'); i.value = 'NT'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  chk(await F(() => { const a = window.__ff.app; const e = (a.font.project.vertKerning || [])[0]; return !!e && e.left === 'a' && e.right === 'n' && e.mv[a.master] === -30 && a.font.glyph('n').topGroup === 'NT'; }), 'senkrechtes Info-Feld: Kern oben = -30 und obere Gruppe gesetzt');
  await F(() => { const a = window.__ff.app; a.tabs[a.tab].vertical = false; });
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  await b.close(); console.log(ok ? 'ok   alle' : 'FEHLER gesamt'); process.exit(ok ? 0 : 1);
})();
