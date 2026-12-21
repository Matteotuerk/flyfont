// Ebenen-Palette: Zwischen-/Wechsel-Ebenen anzeigen, auswählen, bearbeiten, anlegen, Re-Interpolate, löschen, speichern; Show all Masters
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const D = '/tmp/gl/x/glyphslib-6.17.2/tests/data/';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]').catch(() => {});
  await p.evaluate((t) => window.__ff.openText(t, 'Brace.glyphs'), fs.readFileSync(D + 'BraceTestFontV3.glyphs', 'utf8')); await sleep(300);
  const info = await p.evaluate(() => { const f = window.__ff.app.font; return f.glyphs.filter((g) => Object.keys(g.layers).length > f.masters.length).map((g) => g.name + ':' + Object.keys(g.layers).join('|')); });
  console.log(info.join('\n')); ok(info.some((x) => /\{75, 100\}/.test(x)), 'Brace-Ebene {75, 100} ist im Modell');
  const g0 = await p.evaluate(() => window.__ff.app.font.glyphs.find((g) => Object.keys(g.layers).some((k) => /\{75/.test(k))).name);
  await p.evaluate((n) => window.__ff.openEdit([n], true), g0); await sleep(300);
  const rows = await p.evaluate(() => [...document.querySelectorAll('#sidebar [data-lkey]')].map((r) => r.dataset.lkey + (r.classList.contains('lySub') ? '(sub)' : '')));
  console.log('Palette:', rows.join(', ')); ok(rows.some((r) => /\{75.*\(sub\)/.test(r)), 'Palette zeigt die Zwischen-Ebene eingerückt');
  // Zwischen-Ebene auswählen und Punkt verschieben → nur diese Ebene ändert sich
  await p.click('#sidebar [data-lkey^="{75"]'); await sleep(200);
  const st = await p.evaluate(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; return { key: t.keys && t.keys[t.active], master: a.master }; });
  ok(/\{75/.test(st.key || ''), 'Auswahl zeigt die Zwischen-Ebene in der Zeile: ' + JSON.stringify(st));
  const before = await p.evaluate((n) => { const g = window.__ff.app.font.glyph(n); return JSON.stringify(Object.fromEntries(Object.entries(g.layers).map(([k, L]) => [k, L.paths[0] && L.paths[0].pts[0].a]))); }, g0);
  await p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(['n:0:0']); }); await p.keyboard.press('ArrowUp'); await sleep(150);
  const after = await p.evaluate((n) => { const g = window.__ff.app.font.glyph(n); return JSON.stringify(Object.fromEntries(Object.entries(g.layers).map(([k, L]) => [k, L.paths[0] && L.paths[0].pts[0].a]))); }, g0);
  const B = JSON.parse(before), A = JSON.parse(after); const changedKeys = Object.keys(A).filter((k) => JSON.stringify(A[k]) !== JSON.stringify(B[k]));
  ok(changedKeys.length === 1 && /\{75/.test(changedKeys[0]), 'Pfeil hoch ändert nur die Zwischen-Ebene: ' + changedKeys.join(','));
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(120);
  const und = await p.evaluate((n) => { const g = window.__ff.app.font.glyph(n); return JSON.stringify(Object.fromEntries(Object.entries(g.layers).map(([k, L]) => [k, L.paths[0] && L.paths[0].pts[0].a]))); }, g0);
  ok(und === before, 'Strg+Z nimmt es zurück');
  // Neue Sicherungs-Ebene mit +
  await p.click('#sidebar [data-lyact="add"]'); await sleep(200);
  const bk = await p.evaluate((n) => { const g = window.__ff.app.font.glyph(n); return Object.keys(g.layers).filter((k) => g.layers[k].meta && g.layers[k].meta.kind === 'backup').map((k) => g.layers[k].meta.name); }, g0);
  ok(bk.length === 1, '+ legt eine Sicherungs-Ebene an: ' + bk.join(','));
  const sel = await p.evaluate(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; return t.keys[t.active]; }); ok(/^~/.test(sel), 'Neue Ebene ist gleich ausgewählt (Glyphs-Kritik behoben)');
  // Zwischen-Ebene neu anlegen über Befehl (Dialog)
  await p.evaluate(() => { window.__ff.runCmd('addIntermediate'); }); await sleep(200);
  const dl = await p.evaluate(() => [...document.querySelectorAll('#dlgBody [data-ax]')].map((i) => i.value)); console.log('Dialog-Vorschlag:', dl.join(','));
  await p.evaluate(() => { const i = document.querySelector('#dlgBody [data-ax="0"]'); i.value = '40'; }); await p.keyboard.press('Enter'); await sleep(250);
  const nb = await p.evaluate((n) => { const g = window.__ff.app.font.glyph(n); return Object.keys(g.layers).filter((k) => g.layers[k].meta && g.layers[k].meta.kind === 'brace'); }, g0);
  ok(nb.some((k) => /^\{40/.test(k)), 'Zwischen-Ebene {40…} angelegt: ' + nb.join(' '));
  // Speichern und wieder öffnen: Ebenen bleiben erhalten
  const txt = await p.evaluate(() => window.__ff.glyphsText());
  await p.evaluate((t) => window.__ff.openText(t, 'B2.glyphs'), txt); await sleep(300);
  const nb2 = await p.evaluate((n) => { const g = window.__ff.app.font.glyph(n); return Object.keys(g.layers).map((k) => k + ':' + ((g.layers[k].meta || {}).kind || 'master')); }, g0);
  ok(nb2.some((k) => /^\{40/.test(k)) && nb2.some((k) => /backup/.test(k)), 'Nach Speichern/Öffnen noch da: ' + nb2.join(' '));
  // Show all Masters
  await p.evaluate((n) => window.__ff.openEdit([n, 'a'].filter((x) => window.__ff.app.font.glyph(x)), true), g0); await sleep(200);
  await p.evaluate(() => window.__ff.runCmd('showAllMasters')); await sleep(200);
  const sa = await p.evaluate(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; return { text: t.text, keys: t.keys || [] }; });
  console.log('Show all Masters:', JSON.stringify(sa)); ok(sa.keys.length === sa.text.length && new Set(sa.keys).size === 6 && sa.keys.slice(0, 6).join() === 'Light,Bold,Condensed Light,Condensed Bold,{40, 550},{75, 100}', 'Jede Glyphe in allen Mastern, danach Zwischen-Ebenen (Handbuch)');
  await p.screenshot({ path: '/tmp/ffshots/layers-1.png' });
  // Klick auf zweite Kopie → Master folgt
  const m2 = await p.evaluate(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; t.active = 1; window.__ff.changed('active'); return t.keys[1]; }); await sleep(200);
  ok(await p.evaluate(() => window.__ff.app.master) === m2, 'Master-Anzeige folgt der angeklickten Kopie (' + m2 + ')');
  await p.evaluate(() => window.__ff.runCmd('showAllMasters')); await sleep(150);
  ok(await p.evaluate(() => { const a = window.__ff.app; return !a.tabs[a.tab].keys; }), 'Zweites Mal: wieder normale Zeile');
  // Re-Interpolate an einer einfachen Schrift (eine Achse, Regular 400 / Bold 700)
  await p.evaluate(() => { window.__ff.runCmd('new'); });
  await sleep(200); await p.keyboard.press('Enter').catch(() => {}); await sleep(200);
  const syn = await p.evaluate(() => { const a = window.__ff.app, f = a.font; f.project.masters = [{ name: 'Regular', loc: 400 }, { name: 'Bold', loc: 700 }];
    const sq = (x0, w) => ({ closed: true, pts: [[x0, 0], [x0 + w, 0], [x0 + w, 700], [x0, 700]].map((q) => ({ a: q, l: q.slice(), r: q.slice(), smooth: false })) });
    const g = f.glyph('I'); g.layers.Regular = { width: 300, paths: [sq(100, 100)], components: [], anchors: [{ name: 'top', x: 150, y: 700 }] }; g.layers.Bold = { width: 500, paths: [sq(100, 300)], components: [], anchors: [{ name: 'top', x: 250, y: 700 }] };
    a.master = 'Regular'; f.touch(); window.__ff.openEdit(['I'], true); return f.masters.join(','); }); await sleep(200);
  console.log('Synthetische Schrift:', syn);
  await p.evaluate(() => { window.__ff.runCmd('addIntermediate'); }); await sleep(200);
  const prop = await p.evaluate(() => document.querySelector('#dlgBody [data-ax="0"]').value); ok(prop === '550', 'Vorschlag: Mitte zwischen den Mastern (' + prop + ')');
  await p.keyboard.press('Enter'); await sleep(200);
  const mid = await p.evaluate(() => { const g = window.__ff.app.font.glyph('I'); const L = g.layers['{550}']; return L && { w: L.width, x2: L.paths[0].pts[1].a[0], top: L.anchors[0].x }; });
  ok(mid && mid.w === 400 && mid.x2 === 300 && mid.top === 200, 'Neue Zwischen-Ebene ist gleich interpoliert: ' + JSON.stringify(mid));
  await p.evaluate(() => { const a = window.__ff.app; a.sel = new Set(['n:0:1', 'n:0:2']); }); for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowRight'); await sleep(100);
  ok(await p.evaluate(() => window.__ff.app.font.glyph('I').layers['{550}'].paths[0].pts[1].a[0]) === 303, 'Zwischen-Ebene bearbeitbar');
  await p.evaluate(() => window.__ff.runCmd('reinterpolate')); await sleep(150);
  ok(await p.evaluate(() => window.__ff.app.font.glyph('I').layers['{550}'].paths[0].pts[1].a[0]) === 300, 'Re-Interpolate stellt den Zwischenwert wieder her');
  await p.evaluate(() => { const a = window.__ff.app; a.font.glyph('I').layers.Bold.paths[0].pts[1].a[0] = 500; a.font.glyph('I').layers.Bold.paths[0].pts[2].a[0] = 500; });
  await p.evaluate(() => window.__ff.runCmd('reinterpolate')); await sleep(150);
  ok(await p.evaluate(() => window.__ff.app.font.glyph('I').layers['{550}'].paths[0].pts[1].a[0]) === 350, 'Re-Interpolate folgt geänderten Mastern');
  // Export: Zwischen-Ebene wirkt in der Instanz 550
  const exp = await p.evaluate(() => { const { project, raws } = window.__ff.app.font.toEngine(); return Object.keys(raws.find((r) => r.name === 'I').layers).join(','); });
  ok(/\{550\}/.test(exp), 'Zwischen-Ebene geht in den Export: ' + exp);
  await p.screenshot({ path: '/tmp/ffshots/layers-3.png' });
  // Bracket-Datei: Wechsel-Ebenen in der Palette
  await p.evaluate((t) => window.__ff.openText(t, 'Bracket.glyphs'), fs.readFileSync(D + 'BracketTestFont_v3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => window.__ff.openEdit(['x'], true)); await sleep(200);
  const br = await p.evaluate(() => [...document.querySelectorAll('#sidebar .lySub')].map((r) => r.textContent)); console.log('Bracket-Palette:', br.join(' | '));
  ok(br.some((x) => /\[300‹wg\]/.test(x)) && br.some((x) => /\[600‹wg\]/.test(x)), 'Wechsel-Ebenen [300‹wg] und [600‹wg] sichtbar');
  await p.screenshot({ path: '/tmp/ffshots/layers-2.png' });
  console.log(errs.join('\n') || 'keine Seitenfehler'); console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close();
})();
