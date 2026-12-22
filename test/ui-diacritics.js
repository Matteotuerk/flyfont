const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  // Vorbereitung: Akzent als dieresiscomb mit _top-Anker, Adieresis/adieresis entfernen
  await p.evaluate(() => { const f = window.__ff.app.font; window.__ff.renameGlyph('dieresis', 'dieresiscomb'); f.removeGlyph('Adieresis'); f.removeGlyph('adieresis');
    for (const m of f.masters) { const L = f.layer('dieresiscomb', m); if (!L.anchors.find((a) => a.name === '_top')) L.anchors.push({ name: '_top', x: 100, y: 500 }); const A = f.layer('A', m); if (!A.anchors.find((a) => a.name === 'top')) A.anchors.push({ name: 'top', x: 300, y: 700 }); }
    window.__ff.changed('font'); }); await sleep(150);
  // Sprachen: Latin › Western European mit Zähler „vorhanden/gesamt“ (Latin aufklappen wie in Glyphs)
  await p.click('[data-tw="lang:Latin"]'); await sleep(150);
  const cnt = await p.evaluate(() => (document.querySelector('[data-missing="lang:Latin/western"]') || {}).textContent); ok(/^\d+\/69$/.test(cnt || ''), 'Languages › Western European mit Zähler (' + cnt + ')');
  await p.click('[data-missing="lang:Latin/western"]', { button: 'right' }); await sleep(200);
  ok(await p.evaluate(() => !!document.querySelector('#ffMissing')), 'Rechtsklick auf den Eintrag mit Badge öffnet „Missing Glyphs“ (Handbuch; Linksklick wählt nur)');
  ok(await p.evaluate(() => !!document.querySelector('#ffMissing input[value="Adieresis"]')), 'Liste enthält Adieresis');
  await p.screenshot({ path: '/tmp/ffshots/missing.png' });
  // nur Adieresis erzeugen
  await p.evaluate(() => { for (const i of document.querySelectorAll('#ffMissing input')) i.checked = i.value === 'Adieresis'; }); await p.click('[data-ms="gen"]'); await sleep(200);
  const r = await p.evaluate(() => { const f = window.__ff.app.font, m = f.masters[0]; const L = f.layer('Adieresis', m); return L && L.components.map((c) => c.ref + '@' + Math.round(c.x) + ',' + Math.round(c.y)); });
  ok(r && r[0].startsWith('A@0,0') && r[1] && r[1].startsWith('dieresiscomb@'), 'Generate baut Adieresis aus A + dieresiscomb (' + r + ')');
  const pos = await p.evaluate(() => { const f = window.__ff.app.font, m = f.masters[0]; const c = f.layer('Adieresis', m).components[1]; const t = f.layer('A', m).anchors.find((a) => a.name === 'top'), u = f.layer('dieresiscomb', m).anchors.find((a) => a.name === '_top'); return [c.x + u.x - t.x, c.y + u.y - t.y]; });
  ok(Math.abs(pos[0]) < 0.01 && Math.abs(pos[1]) < 0.01, 'Akzent sitzt am Anker top ↔ _top');
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(100);
  ok(await p.evaluate(() => !window.__ff.app.font.glyph('Adieresis')), 'Strg+Z nimmt Generate zurück');
  // .case bei Großbuchstaben
  await p.evaluate(() => { const f = window.__ff.app.font; const g = f.addGlyph('dieresiscomb.case'); for (const m of f.masters) { g.layers[m].anchors = [{ name: '_top', x: 100, y: 700 }]; g.layers[m].paths = JSON.parse(JSON.stringify(f.layer('dieresiscomb', m).paths)); } window.__ff.changed('font'); });
  await p.evaluate(() => window.__ff.app.fontSel = new Set()); await p.evaluate(() => { const fv = window.__ff; }); 
  const rc = await p.evaluate(() => { const ff = window.__ff; ff.runCmd && 0; return null; });
  await p.click('[data-missing="lang:Latin/western"]', { button: 'right' }); await sleep(200); await p.evaluate(() => { for (const i of document.querySelectorAll('#ffMissing input')) i.checked = i.value === 'Adieresis'; }); await p.click('[data-ms="gen"]'); await sleep(200);
  const rc2 = await p.evaluate(() => window.__ff.app.font.layer('Adieresis', window.__ff.app.font.masters[0]).components.map((c) => c.ref).join('+')); ok(rc2 === 'A+dieresiscomb.case', 'Großbuchstabe nimmt .case-Akzent (' + rc2 + ')');
  // Mark-Untergruppen (aufklappen)
  await p.click('[data-tw="Mark"]'); await sleep(150);
  const marks = await p.evaluate(() => ["Mark/combining"].map((id) => !!document.querySelector('[data-cat="' + id + '"]'))); ok(marks.every(Boolean), 'Marks: Untergruppe Combining (dieresiscomb) (' + marks + ')');
  // Find and Replace im Namen
  await p.evaluate(() => { window.__ff.app.fontSel = new Set(['a.sc']); window.__ff.changed('sel'); window.__ff.runCmd('findReplace'); }); await sleep(150);
  await p.type('#frFind', '.sc'); await p.type('#frRep', '.smcp'); await sleep(100);
  const prev = await p.evaluate(() => document.querySelector('#frPrev').textContent); ok(/a\.smcp/.test(prev), 'Find and Replace zeigt Vorschau (' + prev.slice(0, 40) + ')');
  await p.evaluate(() => [...document.querySelectorAll('#dlgBtns button')].pop().click()); await sleep(150);
  ok(await p.evaluate(() => !!window.__ff.app.font.glyph('a.smcp') && !window.__ff.app.font.glyph('a.sc')), 'Find and Replace benennt a.sc → a.smcp um');
  /* Regex mit Rückverweis \1 wie Glyphs */
  await p.evaluate(() => { window.__ff.app.fontSel = new Set(['a.smcp']); window.__ff.changed('sel'); window.__ff.runCmd('findReplace'); }); await sleep(150);
  await p.evaluate(() => { document.querySelector('#frRx').checked = true; }); await p.type('#frFind', '^(\\w+)\\.smcp$'); await p.type('#frRep', '\\1.sc'); await sleep(100);
  const pv2 = await p.evaluate(() => document.querySelector('#frPrev').textContent); ok(/a\.sc/.test(pv2) && !/\\1/.test(pv2), 'Regex-Rückverweis \\1 (' + pv2.slice(0, 40) + ')');
  await p.evaluate(() => [...document.querySelectorAll('#dlgBtns button')].pop().click()); await sleep(150);
  ok(await p.evaluate(() => !!window.__ff.app.font.glyph('a.sc')), 'a.smcp → a.sc per \\1');
  // Component from Selection
  await p.evaluate(() => { window.__ff.openEdit('a'); }); await sleep(200);
  const before = await p.evaluate(() => { const f = window.__ff.app.font; return f.masters.map((m) => f.layer('a', m).paths.length); });
  await p.evaluate(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('n:0:0'); window.__ff.changed('sel'); window.__ff.runCmd('compFromSel'); }); await sleep(150);
  ok(await p.evaluate(() => /^_part\./.test(document.querySelector('#dlgCfs').value)), 'Namensvorschlag _part.…'); await p.evaluate(() => { document.querySelector('#dlgCfs').value = '_part.test'; }); await p.keyboard.press('Enter'); await sleep(200);
  const after = await p.evaluate(() => { const f = window.__ff.app.font; return { g: !!f.glyph('_part.test'), n: f.masters.map((m) => f.layer('a', m).paths.length + '/' + f.layer('a', m).components.map((c) => c.ref).join(',')), p: f.masters.map((m) => f.layer('_part.test', m).paths.length) }; });
  ok(after.g && after.p.every((x) => x === 1), 'Component from Selection legt _part.test mit dem Pfad an (' + JSON.stringify(after.p) + ')');
  ok(after.n.every((x, i) => x.startsWith((before[i] - 1) + '/') && x.includes('_part.test')), 'Quelle nutzt es als Komponente in allen Mastern (' + after.n + ')');
  await p.screenshot({ path: '/tmp/ffshots/cfs.png' });
  ok(!errs.length, 'Keine Skriptfehler ' + errs.join('\n'));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
