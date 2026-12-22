// Bedien-Abgleich Teil 2 (Glyphs 4): Master-Symbole oben links (Edit + Übersicht, Klick/Strg+n, n-Symbole, Font-Info-Auswahl, .glyphs iconName),
// Palettenknopf oben rechts, Vorschau-Auge unten links, Instanz-Popup unten links (auch 1 Master, Augen je Instanz), ganze Zeile mit aktiver Glyphe mittig,
// waagrecht ziehen, Rechtsklick „Always Center Active Glyph“, Window › Preview Panel als eigenes Fenster
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  // Übersicht: Master-Symbole sichtbar, oben links
  const fv = await p.evaluate(() => { const e = document.querySelector('#masterIcons'); const r = e && e.getBoundingClientRect(); return e && !e.hidden ? { n: e.querySelectorAll('.mBtn').length, x: r.left, svg: e.querySelectorAll('svg.nIcon').length } : null; });
  ok(fv && fv.n === 3 && fv.x < 200 && fv.svg === 3, 'Übersicht: 3 Master-Symbole oben links (n-Symbole) ' + JSON.stringify(fv));
  await p.click('#masterIcons [data-mbi="2"]'); await sleep(150); ok(await p.evaluate(() => window.__ff.app.master === 'Bold' && document.querySelector('#masterIcons [data-mbi="2"]').classList.contains('on')), 'Klick auf Symbol wechselt den Master (Bold, blau)');
  const ic = await p.evaluate(() => [...document.querySelectorAll('#masterIcons svg.nIcon path')].map((x) => x.getAttribute('d')));
  ok(new Set(ic).size === 3, 'Light/Regular/Bold haben verschiedene n-Symbole');
  await p.evaluate(() => { window.__ff.openEdit(['a', 'b', 'c', 'n', 'o'], true); }); await sleep(200);
  await p.keyboard.down('Control'); await p.keyboard.press('1'); await p.keyboard.up('Control'); await sleep(150);
  ok(await p.evaluate(() => window.__ff.app.master === 'Light' && document.querySelector('#masterIcons [data-mbi="0"]').classList.contains('on')), 'Edit-Ansicht: Strg+1 wechselt, Symbol folgt');
  const pos = await p.evaluate(() => { const r = (s) => { const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect(); return { left: q.left, right: q.right, top: q.top }; }; return { side: r('#sideBtnBox .vbtn'), tools: r('#tools'), eye: r('#pvEye'), ms: getComputedStyle(document.querySelector('#masterSwitch')).display }; });
  ok(pos.side && pos.side.left > pos.tools.right - 2, 'Palettenknopf ganz rechts oben ' + JSON.stringify(pos));
  ok(pos.eye && pos.eye.left < 60 && pos.ms === 'none', 'Vorschau-Auge unten links, kein Master-Umschalter mehr unten');
  // Vorschau
  if (!(await p.evaluate(() => window.__ff.app.settings.preview))) await p.click('#pvEye'); await sleep(250);
  ok(await p.evaluate(() => !document.querySelector('#previewStrip').hidden && document.querySelector('#pvEye').classList.contains('on')), 'Auge blendet die Vorschau ein');
  const vb = await p.evaluate(() => { const s = document.querySelector('#previewStrip').getBoundingClientRect(); const e = document.querySelector('#previewStrip .vfBar select').getBoundingClientRect(); const o = document.querySelector('#previewStrip .pvOpts').getBoundingClientRect(); return { l: e.left - s.left, b: s.bottom - e.bottom, opt: o.left - e.right, first: document.querySelector('#previewStrip .vfBar select option').textContent }; });
  ok(vb.l < 30 && vb.b < 40 && vb.opt > -5 && vb.first === '-', 'Instanz-Popup unten links, „-“ zuerst, Invert/Flip rechts daneben ' + JSON.stringify(vb));
  // aktive Glyphe mittig, ganzer Text
  const ink = () => p.evaluate(() => { const c = document.querySelector('#previewCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let mn = 1e9, mx = -1; for (let y = 0; y < c.height; y += 2) for (let x = 0; x < c.width; x++) { if (d[(y * c.width + x) * 4] < 128) { mn = Math.min(mn, x); mx = Math.max(mx, x); } } return { mn, mx, w: c.width }; });
  await p.evaluate(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; t.active = 0; window.__ff.changed('active'); }); await sleep(200);
  const i0 = await ink(); ok(i0.mn > i0.w * 0.3, 'erste Glyphe aktiv: Text beginnt in der Mitte (' + i0.mn + '/' + i0.w + ')');
  await p.evaluate(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; t.active = 4; window.__ff.changed('active'); }); await sleep(200);
  const i4 = await ink(); ok(i4.mx < i4.w * 0.7 && i4.mn < i0.mn, 'letzte Glyphe aktiv: Text endet in der Mitte (' + i4.mx + ')');
  await p.evaluate(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; t.text = 'ab\ncd'.split('').map((c) => c === '\n' ? '\n' : c); t.active = 0; window.__ff.changed('active'); }); await sleep(200);
  ok(await p.evaluate(() => { const c = document.querySelector('#previewCanvas'); return !!c; }), 'zweizeiliger Text läuft');
  // ziehen
  const cr = await p.evaluate(() => { const r = document.querySelector('#previewCanvas').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  const j0 = await ink(); await p.mouse.move(cr[0], cr[1]); await p.mouse.down(); await p.mouse.move(cr[0] - 80, cr[1], { steps: 4 }); await p.mouse.up(); await sleep(150);
  const j1 = await ink(); ok(j0.mn - j1.mn > 60, 'waagrecht ziehen verschiebt den Text (' + j0.mn + ' → ' + j1.mn + ')');
  await p.mouse.click(cr[0], cr[1], { button: 'right' }); await sleep(150);
  ok(await p.evaluate(() => /Always Center Active Glyph/.test(document.querySelector('#ctxMenu').textContent)), 'Rechtsklick: Always Center Active Glyph');
  await p.keyboard.press('Escape');
  // Instanzen: Show All Instances mit Augen
  await p.evaluate(() => { const s = document.querySelector('.vfBar select'); s.value = 'all'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(200);
  const ne = await p.evaluate(() => document.querySelectorAll('.vfBar .vfEye.on').length); ok(ne > 1, 'Show All Instances: Auge je Instanz (' + ne + ')');
  await p.evaluate(() => document.querySelector('.vfBar .vfEye').click()); await sleep(150);
  ok(await p.evaluate(() => document.querySelectorAll('.vfBar .vfEye.on').length) === ne - 1, 'Auge aus blendet die Instanz aus');
  await p.evaluate(() => document.querySelector('.vfBar .vfEye:not(.on)').click()); await sleep(100);
  await p.evaluate(() => { const s = document.querySelector('.vfBar select'); s.value = 'master'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(150);
  // Preview Panel als Fenster
  await p.evaluate(() => window.__ff.runCmd('previewPanel')); await sleep(250);
  ok(await p.evaluate(() => { const w = document.querySelector('#pvWin'); return w && !w.hidden && w.contains(document.querySelector('#previewCanvas')) && document.querySelector('#previewCanvas').clientWidth > 200; }), 'Window › Preview Panel: eigenes Fenster mit Vorschau');
  await p.evaluate(() => window.__ff.runCmd('previewPanel')); await sleep(200);
  ok(await p.evaluate(() => document.querySelector('#pvWin').hidden && document.querySelector('#previewStrip').parentNode.id !== 'pvWin' && !!document.querySelector('.bottombar ~ #previewStrip')), 'Schließen: Vorschau wieder unten');
  // ein Master: Popup bleibt
  // Font Info: Symbolwahl
  await p.keyboard.down('Control'); await p.keyboard.press('i'); await p.keyboard.up('Control'); await sleep(150); await p.click('[data-page="masters"]'); await sleep(100);
  ok(await p.evaluate(() => !!document.querySelector('.fiMIcon svg')), 'Font Info › Masters: Symbol links vom Namen');
  ok(await p.evaluate(() => document.querySelectorAll('.fiSideList [data-sel-m] .fiLIcon svg').length === 3), 'Masterliste links mit Symbol je Master');
  await p.focus('.fiSideList [data-sel-m="0"]'); await p.keyboard.down('Control'); await p.keyboard.press('a'); await p.keyboard.up('Control'); await sleep(120);
  ok(await p.evaluate(() => document.querySelectorAll('.fiSideList [data-sel-m].on').length === 3), 'Strg+A in der Masterliste wählt alle');
  await p.click('.fiSideList [data-sel-m="0"]'); await sleep(100);
  await p.click('.fiMIcon'); await sleep(100); ok(await p.evaluate(() => document.querySelectorAll('.mIconPop [data-icn]').length === 25), 'Auswahl mit 25 n-Symbolen');
  await p.click('.mIconPop [data-icn="Bold_Condensed"]'); await sleep(150);
  const it = await p.evaluate(() => window.__ff.glyphsText()); ok(/iconName = Bold_Condensed;/.test(it), '.glyphs: iconName = Bold_Condensed geschrieben');
  await p.evaluate((t) => window.__ff.openText(t, 'V.glyphs'), it); await sleep(300);
  ok(await p.evaluate(() => window.__ff.app.font.project.masters.some((m) => m.iconName === 'Bold_Condensed')), 'iconName wird wieder gelesen');
  // ein Master: Instanz-Popup bleibt
  await p.evaluate(() => { const f = window.__ff.app.font; f.project.masters.splice(1); f.masters.splice(1); window.__ff.openEdit(['a'], true); window.__ff.changed('font'); }); await sleep(300);
  ok(await p.evaluate(() => !!document.querySelector('#previewStrip .vfBar select option[value="all"]') && document.querySelector('#masterIcons').hidden), 'nur ein Master: Instanz-Popup mit Show All Instances, keine Master-Symbole');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 400));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
