// Handbuch E11/E67: externe Achsenkoordinate (Axis Location) je Master/Export, Axis-Mappings-Editor → avar
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const D = '/tmp/gl/x/glyphslib-6.17.2/tests/data/';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'B.glyphs'), fs.readFileSync(D + 'BracketTestFont_v3.glyphs', 'utf8')); await sleep(300);
  const avar = () => p.evaluate(() => { const { files } = window.__ff.exportFonts({ variable: true }); const d = new Uint8Array(files[0].data); const dv = new DataView(d.buffer, d.byteOffset); const n = dv.getUint16(4);
    for (let i = 0; i < n; i++) { const o = 12 + 16 * i; if (String.fromCharCode(d[o], d[o + 1], d[o + 2], d[o + 3]) !== 'avar') continue; let q = dv.getUint32(o + 8) + 8; const na = dv.getUint16(q - 2); const out = []; for (let a = 0; a < na; a++) { const c = dv.getUint16(q); q += 2; const m = []; for (let k = 0; k < c; k++) { m.push([dv.getInt16(q) / 16384, dv.getInt16(q + 2) / 16384].map((x) => Math.round(x * 1000) / 1000)); q += 4; } out.push(m); } return out; } return null; });
  ok(await p.evaluate(() => window.__ff.app.font.project.masters.every((m) => m.ext && m.ext.Weight != null)), 'Axis Location der Master eingelesen');
  const t1 = await p.evaluate(() => window.__ff.glyphsText()); ok((t1.match(/Axis Location/g) || []).length === 4, 'Axis Location beim Speichern erhalten (4×)');
  await p.keyboard.down('Control'); await p.keyboard.press('i'); await p.keyboard.up('Control'); await sleep(150);
  await p.click('[data-page="masters"]'); await sleep(80);
  const nExt = await p.evaluate(() => document.querySelectorAll('[data-m][data-f^="ext"]').length); ok(nExt === 2, 'Feld External je Achse im Master-Reiter (' + nExt + ')');
  // externen Wert ändern → Zuordnung neu
  const before = JSON.stringify(await p.evaluate(() => window.__ff.app.font.project.axisMappings));
  await p.evaluate(() => { const el = document.querySelector('[data-m][data-f="ext1"]'); el.value = '250'; el.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(60);
  const after = await p.evaluate(() => window.__ff.app.font.project.axisMappings); ok(JSON.stringify(after) !== before && JSON.stringify(after).includes('250'), 'externer Wert ändert die Zuordnung ' + JSON.stringify(after));
  ok(/Location = 250/.test(await p.evaluate(() => window.__ff.glyphsText())), 'neuer externer Wert gespeichert');
  await p.click('[data-page="instances"]'); await sleep(80); ok(await p.evaluate(() => document.querySelectorAll('[data-inst][data-f^="ext"]').length === 2), 'Feld External auch bei Exporten');
  // Mappings-Editor
  await p.click('[data-page="font"]'); await sleep(80);
  await p.click('#fiAxMap'); await sleep(150);
  ok(await p.evaluate(() => !document.querySelector('#dialog').hidden && document.querySelectorAll('.amAxis').length === 2 && document.querySelectorAll('.amCv').length === 2), 'Dialog mit Graph je Achse');
  ok(await p.evaluate(() => document.querySelectorAll('.amAxes .amAx').length === 2 && !document.querySelector('[data-am-axis="0"]').hidden && document.querySelector('[data-am-axis="1"]').hidden), 'drei Bereiche: Achsenliste, Punkte, Editor (eine Achse sichtbar)');
  await p.click('[data-am-sel="1"]'); await sleep(50);
  const nr = await p.evaluate(() => document.querySelectorAll('[data-am-axis="1"] .amTr').length);
  await p.click('[data-am-add="1"]'); await sleep(50); ok(await p.evaluate(() => document.querySelectorAll('[data-am-axis="1"] .amTr').length) === nr + 1, 'Punkt hinzufügen');
  await p.click('[data-am-axis="1"] .amTr:last-child'); await sleep(30); await p.click('[data-am-del="1"]'); await sleep(50); ok(await p.evaluate(() => document.querySelectorAll('[data-am-axis="1"] .amTr').length) === nr, 'Punkt entfernen');
  // Weight: Punkt User 400 → Design 150 (stark verbogen) zwischen den Master-Endpunkten
  const W = await p.evaluate(() => window.__ff.app.font.project.axes.findIndex((a) => a.tag === 'wght'));
  await p.click('[data-am-sel="' + W + '"]'); await sleep(50); await p.click('[data-am-masters="' + W + '"]'); await sleep(50); await p.click('[data-am-add="' + W + '"]'); await sleep(50);
  await p.evaluate((W) => { const k = document.querySelectorAll('[data-am-axis="' + W + '"] .amTr').length - 1; const set = (s, v) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }; set('[data-am-u="' + W + ':' + k + '"]', 400); set('[data-am-d="' + W + ':' + k + '"]', 150); }, W);
  { /* grafischer Editor: Klick auf die blaue Linie fügt Punkt ein, Ziehen hoch/runter, Pfeiltasten (Umschalt 10) */
    const n0 = await p.evaluate((W) => document.querySelectorAll('[data-am-axis="' + W + '"] .amTr').length, W);
    const pt = await p.evaluate((W) => { const cv = document.querySelector('[data-am-cv="' + W + '"]'); const r = cv.getBoundingClientRect(); const ctx = cv.getContext('2d'); const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
      const x = Math.round(cv.width * 0.8); for (let y = 0; y < cv.height; y++) { const i = (y * cv.width + x) * 4; if (d[i + 2] > 200 && d[i] < 80) return [r.left + x * r.width / cv.width, r.top + y * r.height / cv.height]; } return null; }, W);
    ok(!!pt, 'blaue Linie im Editor gefunden');
    if (pt) { await p.mouse.click(pt[0], pt[1] + 1); await sleep(80); }
    const n1 = await p.evaluate((W) => document.querySelectorAll('[data-am-axis="' + W + '"] .amTr').length, W); ok(n1 === n0 + 1, 'Klick auf die Linie fügt Punkt hinzu ' + n0 + '→' + n1);
    const k = await p.evaluate((W) => [...document.querySelectorAll('[data-am-axis="' + W + '"] .amTr')].findIndex((e) => e.classList.contains('sel')), W); ok(k === n1 - 1, 'neuer Punkt gewählt und in der Liste hervorgehoben');
    const dv = () => p.evaluate((W, k) => +document.querySelector('[data-am-d="' + W + ':' + k + '"]').value, W, k);
    const d0 = await dv(); if (pt) { await p.mouse.move(pt[0], pt[1] + 1); await p.mouse.down(); await p.mouse.move(pt[0], pt[1] - 30, { steps: 4 }); await p.mouse.up(); await sleep(60); }
    const d1 = await dv(); ok(d1 > d0, 'Punkt nach oben ziehen erhöht den Design-Wert ' + d0 + '→' + d1);
    await p.keyboard.down('Shift'); await p.keyboard.press('ArrowDown'); await p.keyboard.up('Shift'); await sleep(40); await p.keyboard.press('ArrowDown'); await sleep(40);
    ok(await dv() === d1 - 11, 'Pfeil runter: Umschalt −10, ohne −1');
    await p.click('[data-am-del="' + W + '"]'); await sleep(60); ok(await p.evaluate((W) => document.querySelectorAll('[data-am-axis="' + W + '"] .amTr').length, W) === n0, '− entfernt den gewählten Punkt');
  }
  await p.click('#dlgBtns [data-i="2"]'); await sleep(150);
  const cp = await p.evaluate(() => (window.__ff.app.font.project.customParams || []).find((x) => x.name === 'Axis Mappings'));
  ok(cp && cp.value.wght && cp.value.wght['400'] === 150, 'Parameter Axis Mappings gesetzt ' + JSON.stringify(cp && cp.value));
  const av = await avar(); ok(av && av[W] && av[W].some((x) => Math.abs(x[0] - 0.5) < 0.01 && x[1] < 0.1), 'avar: Nutzer-Mitte 400 → Design 150 ' + JSON.stringify(av));
  const t2 = await p.evaluate(() => window.__ff.glyphsText()); ok(/Axis Mappings/.test(t2), 'in .glyphs gespeichert');
  await p.evaluate((t) => window.__ff.openText(t, 'C.glyphs'), t2); await sleep(300);
  ok(JSON.stringify(await avar()) === JSON.stringify(av), 'nach Speichern/Öffnen gleiche avar-Tabelle');
  // entfernen
  await p.keyboard.down('Control'); await p.keyboard.press('i'); await p.keyboard.up('Control'); await sleep(150); await p.click('[data-page="font"]'); await sleep(60);
  await p.click('#fiAxMap'); await sleep(120); await p.click('#dlgBtns [data-i="1"]'); await sleep(120);
  ok(await p.evaluate(() => !(window.__ff.app.font.project.customParams || []).some((x) => x.name === 'Axis Mappings')), 'Remove Mappings entfernt den Parameter');
  // Handbuch E68: Axis Mappings nur für eine Variable-Font-Einstellung
  await p.evaluate(() => { const P = window.__ff.app.font.project; P.vfSettings = [{ name: 'Regular', active: true, customParams: [] }, { name: 'Bent', active: true, customParams: [{ name: 'Variable Font File Name', value: 'Bent-VF' }] }]; });
  await p.click('[data-page="instances"]'); await sleep(100);
  ok(await p.evaluate(() => document.querySelectorAll('[data-sel-vf]').length === 2), 'beide Variable-Font-Einstellungen stehen in der Exportliste');
  await p.click('[data-sel-vf="1"]'); await sleep(150);
  ok(await p.evaluate(() => !!document.querySelector('[data-vfmap="1"]')), 'Mappings-Knopf auf der Seite der Einstellung');
  await p.click('[data-vfmap="1"]'); await sleep(150);
  await p.click('[data-am-sel="' + W + '"]'); await sleep(50); await p.click('[data-am-masters="' + W + '"]'); await sleep(50); await p.click('[data-am-add="' + W + '"]'); await sleep(50);
  await p.evaluate((W) => { const k = document.querySelectorAll('[data-am-axis="' + W + '"] .amTr').length - 1; const set = (s, v) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }; set('[data-am-u="' + W + ':' + k + '"]', 400); set('[data-am-d="' + W + ':' + k + '"]', 150); }, W);
  await p.click('#dlgBtns [data-i="2"]'); await sleep(150);
  const vfp = await p.evaluate(() => { const P = window.__ff.app.font.project; return { font: (P.customParams || []).some((x) => x.name === 'Axis Mappings'), v: P.vfSettings[1].customParams.map((c) => c.name), txt: [...document.querySelectorAll('#fiSheet .fiTable.cp input[data-cp]')].map((x) => x.value).join('|') }; });
  ok(!vfp.font && vfp.v.includes('Axis Mappings') && !/object/.test(vfp.txt), 'nur in der Einstellung gespeichert, Parameterliste ohne [object] ' + JSON.stringify(vfp));
  const two = await p.evaluate((W) => { const { files } = window.__ff.exportFonts({ variable: true }); return files.map((f) => { const d = new Uint8Array(f.data); const dv = new DataView(d.buffer, d.byteOffset); const n = dv.getUint16(4); for (let i = 0; i < n; i++) { const o = 12 + 16 * i; if (String.fromCharCode(d[o], d[o + 1], d[o + 2], d[o + 3]) !== 'avar') continue; let q = dv.getUint32(o + 8) + 8; const out = []; for (let a = 0; a < dv.getUint16(q - 2); a++) { const c = dv.getUint16(q); q += 2; const m = []; for (let k = 0; k < c; k++) { m.push([dv.getInt16(q) / 16384, dv.getInt16(q + 2) / 16384]); q += 4; } out.push(m); } return f.name + ':' + JSON.stringify(out[W].some((x) => Math.abs(x[0] - 0.5) < 0.01 && x[1] < 0.1)); } return f.name + ':none'; }); }, W);
  ok(two.length === 2 && two.some((x) => /Bent-VF.*true/.test(x)) && two.some((x) => !/Bent/.test(x) && !/true/.test(x)), 'nur Bent-VF hat die verbogene Zuordnung ' + JSON.stringify(two));
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
