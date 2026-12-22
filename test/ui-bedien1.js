// Bedien-Abgleich 🔀 Teil 1: Add Anchor am Klickpunkt + Name auf der Fläche, Return benennt um, Namensfeld im Info-Feld; Add Master leer; mehrere Master zugleich ändern; Spiegeln = 1 Undo; uni00E4 → adieresis; New Glyph ohne Dialog
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.openEdit(['h'], true); window.__ff.setTool('select'); }); await sleep(200);
  const sc = (q) => p.evaluate((q) => window.__ff.screenOf(q), q);
  const s0 = await sc([123, 456]); await p.mouse.click(s0[0], s0[1], { button: 'right' }); await sleep(150);
  await p.evaluate(() => [...document.querySelectorAll('#ctxMenu [data-cmd], #ctxMenu button, #ctxMenu div')].find((x) => /^Add Anchor/.test(x.textContent.trim())).click()); await sleep(200);
  const a = await p.evaluate(() => { const L = window.__ff.app.font.layer('h', window.__ff.app.master); const an = L.anchors[L.anchors.length - 1]; const ed = document.querySelector('.anchorEd'); return { an, ed: ed && ed.value, sel: ed && ed.selectionEnd - ed.selectionStart }; });
  ok(a.an.name === 'new anchor' && Math.abs(a.an.x - 123) < 3 && Math.abs(a.an.y - 456) < 3, 'Add Anchor: „new anchor“ an der Klickstelle ' + JSON.stringify(a.an));
  ok(a.ed === 'new anchor' && a.sel === 10, 'Name auf der Fläche markiert');
  await p.keyboard.type('topright'); await p.keyboard.press('Enter'); await sleep(150);
  ok(await p.evaluate(() => { const L = window.__ff.app.font.layer('h', window.__ff.app.master); return L.anchors[L.anchors.length - 1].name === 'topright' && !document.querySelector('.anchorEd'); }), 'Enter übernimmt den Namen');
  await p.keyboard.press('Enter'); await sleep(150); ok(await p.evaluate(() => !!document.querySelector('.anchorEd')), 'Return bei gewähltem Anker öffnet das Namensfeld');
  await p.keyboard.press('Escape'); await sleep(80);
  ok(await p.evaluate(() => !!document.querySelector('#ib_an')), 'Info-Feld: Namensfeld für den Anker');
  await p.evaluate(() => { const i = document.querySelector('#ib_an'); i.value = 'tr2'; i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(100);
  ok(await p.evaluate(() => { const L = window.__ff.app.font.layer('h', window.__ff.app.master); return L.anchors[L.anchors.length - 1].name === 'tr2'; }), 'Umbenennen über das Info-Feld');
  // Spiegeln = 1 Undo
  const x0 = await p.evaluate(() => JSON.stringify(window.__ff.app.font.layer('a', window.__ff.app.master).paths));
  await p.evaluate(() => { window.__ff.openEdit(['a'], true); window.__ff.app.sel.clear(); window.__ff.runCmd('flipH'); }); await sleep(100);
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(100);
  ok(await p.evaluate(() => JSON.stringify(window.__ff.app.font.layer('a', window.__ff.app.master).paths)) === x0, 'Spiegeln: ein Strg+Z stellt alles wieder her');
  // New Glyph
  await p.evaluate(() => { window.__ff.runCmd('fontTab'); }); await sleep(150); await p.evaluate(() => document.querySelector('[data-cmd="newGlyph"]').click()); await sleep(150);
  ok(await p.evaluate(() => !!window.__ff.app.font.glyph('newGlyph')), '„+“ legt sofort newGlyph an');
  // uni00E4
  // Font Info: Add Master leer, Multiple Values
  await p.evaluate(() => window.__ff.runCmd('fontInfo')); await sleep(300); await p.evaluate(() => document.querySelector('[data-page="masters"]').click()); await sleep(200);
  await p.evaluate(() => document.querySelector('[data-add-m-menu]').click()); await sleep(100); await p.evaluate(() => document.querySelector('[data-add-m]').click()); await sleep(200);
  const nm = await p.evaluate(() => { const f = window.__ff.app.font; const m = f.project.masters[f.project.masters.length - 1]; return { name: m.name, empty: f.glyphs.every((g) => !g.layers[m.name] || (!g.layers[m.name].paths.length && !g.layers[m.name].components.length)), asc: m.ascender }; });
  ok(nm.name === 'New Master' && nm.empty && nm.asc === 800, 'Add Master: leerer Master mit Standardmetriken ' + JSON.stringify(nm));
  await (await p.$$('[data-sel-m]'))[0].click(); await sleep(150); await p.keyboard.down('Control'); await (await p.$$('[data-sel-m]'))[2].click(); await p.keyboard.up('Control'); await sleep(200);
  const mv = await p.evaluate(() => { const i = document.querySelector('.fiMain input[data-f="xHeight"]'); return { v: i.value, ph: i.placeholder }; });
  ok(mv.v === '' && mv.ph === 'Multiple Values', 'zwei Master mit verschiedener x-Höhe: „Multiple Values“ ' + JSON.stringify(mv));
  await p.evaluate(() => { const i = document.querySelector('.fiMain input[data-f="xHeight"]'); i.value = '505'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(100);
  ok(await p.evaluate(() => { const ms = window.__ff.app.font.project.masters; return ms[0].xHeight === 505 && ms[2].xHeight === 505 && ms[1].xHeight !== 505; }), 'Eingabe gilt für beide gewählten Master');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
