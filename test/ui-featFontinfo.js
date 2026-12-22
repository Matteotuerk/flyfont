// Font Info wie Glyphs 4: + bei General, glyphOrder hinzufügen, Metrik anklicken (Typ/Name/Filter), Stamm-Geltungsbereich
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1300, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const txt = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans.glyphs', 'utf8');
  await p.evaluate((t) => window.__ff.openText(t, 'GlyphsUnitTestSans.glyphs'), txt); await sleep(300);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  const btn = (label) => F((l) => [...document.querySelectorAll('#dialog button')].find((x) => x.textContent === l).click(), label);
  await F(() => { const P = window.__ff.app.font.project; delete P.designer; delete P.designerURL; window.__ff.runCmd('fontInfo'); }); await sleep(200);
  ok(await F(() => !document.querySelector('[data-k="designer"]')), 'leeres Designer-Feld ist ausgeblendet');
  ok(await F(() => { const h = [...document.querySelectorAll('.fiSec')].find((x) => /General/.test(x.textContent)); return h && !!h.querySelector('[data-fpp="menu"]'); }), '+ rechts neben General');
  await p.click('[data-fpp="menu"]'); await sleep(120);
  ok(await F(() => !!document.querySelector('[data-fpp="gen:designer"]') && !!document.querySelector('[data-fpp="add:trademarks"]')), '+ bietet Designer und weitere Eigenschaften');
  await p.click('[data-fpp="gen:designer"]'); await sleep(150);
  ok(await F(() => !!document.querySelector('[data-k="designer"]')), 'Designer-Feld erscheint nach +');
  // glyphOrder
  await p.click('[data-cp-add]'); await sleep(120);
  await F(() => { const b0 = document.querySelector('[data-cp-pick="glyphOrder"]'); if (b0) b0.click(); }); await sleep(150);
  ok(await F(() => !!document.querySelector('[data-cp="glyphOrder"]')), 'glyphOrder hinzufügen zeigt eine Zeile');
  // Masters: Metrik anklicken
  await p.click('[data-page="masters"]'); await sleep(150);
  F(() => document.querySelector('[data-met-edit="xHeight"]').click()); await sleep(200);
  await F(() => { document.getElementById('emName').value = 'Small x'; document.getElementById('emFilter').value = 'case == 3'; }); await btn('OK'); await sleep(200);
  ok(await F(() => { const P = window.__ff.app.font.project; const me = (P.stdMetricMeta || {}).xHeight || {}; return me.name === 'Small x' && me.filter === 'case == 3' && !(P.extraMetrics || []).length && /Small x/.test(document.querySelector('[data-met-edit="xHeight"]').textContent); }), 'Metrik-Klick: Name und Filter ändern die x-Height-Zeile selbst');
  ok(/filter = "case == 3";\nname = "Small x";\ntype = x-height;/.test(await F(() => { window.__ff.app.font.project.fileFormat = 3; return window.__ff.glyphsText(); })), 'Name/Filter stehen an der x-Height-Metrik in der Datei');
  F(() => document.querySelector('[data-met-edit="capHeight"]').click()); await sleep(200);
  await F(() => { const s = document.getElementById('emType'); s.value = 'topHeight'; }); await btn('OK'); await sleep(200);
  ok(await F(() => { const P = window.__ff.app.font.project; const X = P.extraMetrics || []; return P.stdMetricMeta.capHeight.hidden && X.some((x) => x.type === 'topHeight') && !document.querySelector('[data-met-edit="capHeight"]') && P.capHeight > 0; }), 'Andere Kategorie: Zeile wird zu Top Height, Cap Height bleibt nur intern');
  await F(() => { const X = window.__ff.app.font.project.extraMetrics; const k = X.findIndex((x) => x.type === 'topHeight'); const sel = document.querySelector('[data-exm="' + k + ':type"]'); sel.value = 'cap height'; sel.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(200);
  ok(await F(() => { const P = window.__ff.app.font.project; return !(P.stdMetricMeta && P.stdMetricMeta.capHeight) && !(P.extraMetrics || []).some((x) => x.type === 'topHeight') && !!document.querySelector('[data-met-edit="capHeight"]'); }), 'Kategorie zurück auf Cap Height: Standardzeile wieder da');
  // Stamm-Geltungsbereich
  await F(() => { const P = window.__ff.app.font.project; P.stemDefs = [{ name: 'vStem0', horizontal: false }]; P.masters.forEach((m) => { m.stemValues = [80]; }); window.__ff.changed('font'); });
  await p.click('[data-page="font"]'); await sleep(100); await p.click('[data-page="masters"]'); await sleep(150);
  F(() => document.querySelector('[data-stem-scope="0"]').click()); await sleep(200);
  await F(() => { document.getElementById('stFilter').value = 'case == 2'; }); await btn('OK'); await sleep(200);
  ok(await F(() => window.__ff.app.font.project.stemDefs[0].filter === 'case == 2'), 'Stamm auf Glyphen beschränkt');
  await F(() => { window.__ff.app.font.project.fileFormat = 3; }); /* Glyphs-2-Datei: Stamm-Filter gibt es erst ab Version 3 */
  ok(/filter = "case == 2"|filter = "case == 2";/.test(await F(() => window.__ff.glyphsText())), 'Stamm-Filter wird gespeichert');
  await p.click('[data-page="other"]'); await sleep(120);
  ok(await F(() => !!document.querySelector('#fiFormat option[value="4"]')), 'File Format Version nennt Version 4');

  ok(!errs.length, 'keine Seitenfehler ' + errs.join('\n'));
  await b.close(); process.exit(fails ? 1 : 0);
})();
