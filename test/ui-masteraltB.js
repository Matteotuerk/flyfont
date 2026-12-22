// P-D27: Master-Ebene selbst als Alternate (Handbuch „Alternate Layers“): Kontextmenü, Anzeige, .glyphs axisRules, Export-Tausch mit „[]“
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ROOT = process.env.FFROOT || '/tmp/ff';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file://' + ROOT + '/index.html'); await sleep(300); await p.click('[data-w="close"]');
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  // Datei mit Master-Ebene als Alternate (glyphsLib-Testdatei)
  const src = fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/ReverseBracketLayers.glyphs', 'utf8');
  await F((t) => window.__ff.openText(t, 'R.glyphs'), src); await sleep(300);
  ok(await F(() => { const g = window.__ff.app.font.glyph('Aacute'); return !!g.layers.Bold.masterAlt && !g.layers.Light.masterAlt; }), 'gelesen: Master-Ebene Bold von Aacute ist Alternate');
  await F(() => { window.__ff.openEdit(['Aacute']); window.__ff.app.master = 'Bold'; window.__ff.changed('font'); }); await sleep(300);
  const row = await F(() => { const r = document.querySelector('.layerRow.lyMaster[data-lkey="Bold"]'); return r ? r.textContent : ''; });
  ok(/Bold\s*\[100/.test(row), 'Ebenen-Palette: Master-Zeile zeigt den Bereich (' + row.slice(0, 40) + ')');
  const out = await F(() => window.__ff.glyphsText());
  const blk = out.slice(out.indexOf('glyphname = Aacute;'), out.indexOf('glyphname = acutecomb;'));
  ok(/\},\s*\{\s*attr = \{\s*axisRules = \(\s*\{\s*min = 100;\s*\}\s*\);\s*\};\s*layerId = [^;]+;\s*shapes/.test(blk.slice(0, 400)), '.glyphs: axisRules an der Master-Ebene bleiben erhalten');
  // Export: Master = „[]“-Zeichnung, Wechsel-Ebene = Master-Zeichnung
  const ex = await F(() => { const a = window.__ff.app, f = a.font; const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); const sq = (x, w) => ({ closed: true, pts: [pt(x, 0), pt(x + w, 0), pt(x + w, 700), pt(x, 700)] });
    const g = f.glyph('A'); g.layers.Bold.paths = [sq(100, 300)]; g.layers.Bold.components = []; g.layers.Bold.masterAlt = [{ min: 600 }];
    const ek = 'Bold []'; g.layers[ek] = { width: 600, paths: [sq(100, 100)], components: [], anchors: [], meta: { kind: 'bracket', master: 'Bold' } };
    const e = f.toEngine(); const raw = e.raws.find((r) => r.name === 'A'); const w = (L) => L && L.contours[0] ? L.contours[0].pts[1].a[0] - L.contours[0].pts[0].a[0] : null;
    return { keys: Object.keys(raw.layers), master: w(raw.layers.Bold), alt: w(raw.layers['Bold [600]']) }; });
  ok(ex.master === 100 && ex.alt === 300 && !ex.keys.includes('Bold []'), 'Export: Master nimmt die „[]“-Form, „[600]“ die Master-Zeichnung ' + JSON.stringify(ex));
  // Kontextmenü auf einer Master-Zeile: Alternate → Bereich
  await F(() => { window.__ff.openEdit(['B'], true); window.__ff.app.master = 'Light'; window.__ff.changed('font'); }); await sleep(300);
  const has = await F(() => !!window.__ff.app.font.glyph('B'));
  if (!has) await F(() => { window.__ff.openEdit(['A'], true); }); await sleep(200);
  const gname = await F(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; return t.text[t.active]; });
  const r0 = await p.$('.layerRow.lyMaster[data-lkey="Light"]'); const bb = await r0.boundingBox();
  await p.mouse.click(bb.x + 30, bb.y + bb.height / 2, { button: 'right' }); await sleep(200);
  const alt = await F(() => [...document.querySelectorAll('.pop .mi, #popMenu .mi, .popMenu .mi')].find((x) => /^\s*✓?\s*Alternate\s*$/.test(x.textContent)));
  ok(!!alt, 'Kontextmenü der Master-Zeile hat „Alternate“');
  await F(() => [...document.querySelectorAll('.pop .mi, #popMenu .mi, .popMenu .mi')].find((x) => /^\s*✓?\s*Alternate\s*$/.test(x.textContent)).click()); await sleep(200);
  ok(await F(() => document.getElementById('dlgTitle').textContent) === 'Master Layer as Alternate', 'Dialog für den Achsenbereich');
  await F(() => { document.querySelector('[data-mamin="0"]').value = '120'; document.querySelector('#dlgBtns .primary').click(); }); await sleep(250);
  ok(await F((n) => JSON.stringify(window.__ff.app.font.glyph(n).layers.Light.masterAlt), gname) === '[{"min":120}]', 'Master-Ebene Light ist jetzt Alternate [120‹]');
  ok(await F(() => /Light\s*\[120/.test(document.querySelector('.layerRow.lyMaster[data-lkey="Light"]').textContent)), 'Zeile zeigt „[120‹wg]“');
  await F(() => window.__ff.runCmd('undo')); await sleep(150);
  ok(await F((n) => !window.__ff.app.font.glyph(n).layers.Light.masterAlt, gname), 'Rückgängig nimmt es zurück');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 400));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
