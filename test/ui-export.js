// Strang Features: Export-Dialog, Prüfung vor dem Export, vertikale Metriken, Custom Parameters beim Export
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  const typeIn = async (sel, v) => { await p.evaluate((sel, v) => { const el = document.querySelector(sel); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }, sel, v); await sleep(40); };
  // Vertikale Metriken in Font Info › Masters
  await p.evaluate(() => window.__ff.runCmd('fontInfo')); await sleep(150); await p.click('[data-page="masters"]'); await sleep(100);
  /* wie Glyphs: Vertikalmetriken sind Master-Parameter; neu hinzugefügt mit dem berechneten Wert */
  const addCp = async (n) => { await p.click('[data-cp-add]'); await sleep(60); await p.type('#cpSearch', n); await sleep(60); await p.click('#cpList [data-cp-sel="' + n + '"]'); await sleep(40); await p.click('#cpList [data-cp-pick="' + n + '"]'); await sleep(80); };
  await addCp('typoAscender');
  const tv = await p.evaluate(() => { const i = document.querySelector('[data-cp="typoAscender"]'); return i ? +i.value : null; });
  ok(tv > 0 && await p.evaluate(() => window.__ff.app.font.project.masters[0].typoAscender > 0), 'Vertical Metrics als Master-Parameter, Startwert berechnet (' + tv + ')');
  await typeIn('[data-cp="typoAscender"]', '900'); await addCp('winDescent'); await typeIn('[data-cp="winDescent"]', '333');
  await p.screenshot({ path: '/tmp/ffshots/ex-vmetrics.png' });
  ok(await p.evaluate(() => window.__ff.app.font.project.masters[0].typoAscender === 900), 'typoAscender pro Master gespeichert');
  // Custom Parameters, die beim Export wirken
  await p.click('[data-page="font"]'); await sleep(60);
  await p.evaluate(() => { const pr = window.__ff.app.font.project; pr.customParams = (pr.customParams || []).concat([{ name: 'openTypeNameDescription', value: 'Ductus Testbeschreibung' }, { name: 'panose', value: [2, 11, 5, 3, 0, 0, 0, 2, 0, 4] }, { name: 'Remove Glyphs', value: ['A*'] }, { name: 'Name Table Entry', value: '19; Sample Text Ductus' }]); });
  await p.click('[data-page="masters"]'); await sleep(40); await p.click('[data-page="font"]'); await sleep(60);
  ok(await p.evaluate(() => ![...document.querySelectorAll('.cpName')].some((x) => /openTypeNameDescription|panose|Remove Glyphs/.test(x.textContent) && /saved only/.test(x.textContent))), 'Description/panose/Remove Glyphs nicht mehr „saved only“');
  await p.keyboard.press('Escape'); await sleep(80);
  const r = await p.evaluate(() => { const res = window.__ff.exportFonts({ otf: true, ttf: true, instances: [window.__ff.app.font.project.instances[0]] }); const f = res.files[0].data; const t = window.__ffx.readTables(f).tables; const dv = new DataView(t['OS/2'].buffer, t['OS/2'].byteOffset); const nm = t.name; let s = ''; for (const x of nm) s += String.fromCharCode(x);
    const op = window.opentype; return { n: res.files.length, typoAsc: dv.getInt16(68), winDesc: dv.getUint16(76), pan: [...t['OS/2'].slice(32, 42)].join(','), desc: s.replace(/\0/g, '').includes('Ductus Testbeschreibung'), sample: s.replace(/\0/g, '').includes('Sample Text Ductus'), names: res.files.map((x) => x.name) }; });
  ok(r.typoAsc === 900 && r.winDesc === 333, 'Export: typoAscender 900, winDescent 333 (' + r.typoAsc + ', ' + r.winDesc + ')');
  ok(r.pan === '2,11,5,3,0,0,0,2,0,4', 'Export: PANOSE geschrieben');
  ok(r.desc && r.sample, 'Export: name ID 10 und Name Table Entry 19');
  const gl = await p.evaluate(() => { const res = window.__ff.exportFonts({ otf: true, instances: [window.__ff.app.font.project.instances[0]] }); const t = window.__ffx.readTables(res.files[0].data).tables; const dv = new DataView(t.maxp.buffer, t.maxp.byteOffset); return dv.getUint16(4); });
  const all = await p.evaluate(() => window.__ff.app.font.glyphs.length);
  ok(gl < all + 1 && gl > 1, 'Remove Glyphs A*: ' + gl + ' Glyphen statt ' + (all + 1));
  // Prüfung vor dem Export
  await p.evaluate(() => { const f = window.__ff.app.font; const g = f.glyphs.find((x) => x.name === 'B') || f.glyphs[1]; g.layers[f.masters[0]].components.push({ ref: 'doesNotExist', x: 0, y: 0 }); });
  const pf = await p.evaluate(() => window.__ffx.preflight());
  ok(pf.some((x) => x.level === 'err' && /doesNotExist/.test(x.msg)), 'Prüfung findet fehlende Komponente');
  ok(pf.every((x) => !/[äöüß]|Glyphe/.test(x.msg)), 'Prüfung auf Englisch');
  // Export-Dialog
  await p.evaluate(() => { window.__ff.runCmd('export'); }); await sleep(200);
  ok(await p.evaluate(() => !!document.querySelector('#exR') && !!document.querySelector('#exH') && !!document.querySelector('#exC') && !!document.querySelector('#exD')), 'Export-Dialog: Remove Overlap, Autohint, Prüfung, Export Destination');
  ok(await p.evaluate(() => [...document.querySelectorAll('[data-ex-tab]')].map((b) => b.textContent).join(',')) === 'OTF,Variable Fonts,UFO,Metrics', 'Reiter wie Glyphs 4: OTF, Variable Fonts, UFO, Metrics');
  ok(await p.evaluate(() => !!document.querySelector('[data-pane="otf"] #exPlain') && !!document.querySelector('[data-pane="otf"] #exWoff') && !!document.querySelector('[data-pane="otf"] #exWoff2')), 'OTF-Reiter: Häkchen .otf / WOFF / WOFF2');
  await p.screenshot({ path: '/tmp/ffshots/ex-dialog.png' });
  await p.click('[data-ex-tab="otf"]'); await p.click('#dlgBtns .primary'); await sleep(300);
  ok(await p.evaluate(() => document.querySelector('#dlgTitle').textContent === 'Before Export' && document.querySelectorAll('.pf.err').length > 0), 'Vor dem Export: Fehlerliste erscheint');
  await p.screenshot({ path: '/tmp/ffshots/ex-preflight.png' });
  await p.click('.pf[data-pf-glyph]'); await sleep(200);
  ok(await p.evaluate(() => document.querySelector('#dialog').hidden && window.__ff.app.tabs.length > 1), 'Klick auf Zeile öffnet die Glyphe');
  ok(await p.evaluate(() => { const o = JSON.parse(localStorage.getItem('flyfont-settings')).exportOpts; return o && o.removeOverlap === true && o.check === true; }), 'Export-Optionen gemerkt');
  // Autohint aus: keine Stamm-Hints
  const hs = await p.evaluate(() => { const a = window.__ff.exportFonts({ otf: true, autohint: true, instances: [window.__ff.app.font.project.instances[0]] }).files[0].data.length; const c = window.__ff.exportFonts({ otf: true, autohint: false, instances: [window.__ff.app.font.project.instances[0]] }).files[0].data.length; return [a, c]; });
  ok(hs[0] > hs[1], 'Autohint an/aus ändert die CFF-Daten (' + hs.join(' > ') + ' Byte)');
  // Devanagari: automatische Features landen mit dev2/deva im GSUB
  await p.evaluate(() => window.__ff.addGlyphsFrom('ka-deva ssa-deva ra-deva halant-deva k-deva k_ssa-deva reph-deva rakar-deva')); await sleep(150);
  const gs = await p.evaluate(() => { const res = window.__ff.exportFonts({ otf: true, instances: [window.__ff.app.font.project.instances[0]] }); const t = window.__ffx.readTables(res.files[0].data).tables; const s = String.fromCharCode(...t.GSUB); return ['dev2', 'deva', 'half', 'akhn', 'rphf', 'blwf'].filter((x) => s.includes(x)).join(); });
  ok(gs === 'dev2,deva,half,akhn,rphf,blwf', 'Export: Devanagari-Features im GSUB (' + gs + ')');
  ok(!errs.length, 'keine Seitenfehler' + (errs.length ? ': ' + errs[0] : ''));
  await b.close(); process.exit(fails ? 1 : 0);
})();
