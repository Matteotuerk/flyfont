// Show Master Compatibility: Problemliste, automatische Reparatur; Variable-Vorschau mit Reglern
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]').catch(() => {});
  await p.evaluate(() => { const a = window.__ff.app, f = a.font; f.project.masters = [{ name: 'Regular', loc: 400 }, { name: 'Bold', loc: 700 }]; f.project.instances = [{ name: 'Regular', loc: 400 }, { name: 'Medium', loc: 550 }, { name: 'Bold', loc: 700 }];
    const P = (pts) => ({ closed: true, pts: pts.map((q) => ({ a: q, l: q.slice(), r: q.slice(), smooth: false })) });
    const g = f.glyph('o');
    // Regular: außen gegen den Uhrzeigersinn, innen im Uhrzeigersinn
    g.layers.Regular = { width: 500, paths: [P([[50, 0], [450, 0], [450, 500], [50, 500]]), P([[150, 100], [150, 400], [350, 400], [350, 100]])], components: [], anchors: [{ name: 'top', x: 250, y: 500 }, { name: 'bottom', x: 250, y: 0 }] };
    // Bold: Pfade vertauscht, Innenform anderer Startpunkt, Außenform falsche Richtung, Anker vertauscht
    g.layers.Bold = { width: 600, paths: [P([[350, 300], [350, 200], [250, 200], [250, 300]]), P([[50, 0], [50, 500], [550, 500], [550, 0]])], components: [], anchors: [{ name: 'bottom', x: 300, y: 0 }, { name: 'top', x: 300, y: 500 }] };
    a.master = 'Regular'; a.settings.showMasters = true; f.touch(); window.__ff.openEdit(['o', 'o'], true); });
  await sleep(300);
  const t1 = await p.evaluate(() => document.getElementById('compatBox').innerText); console.log(t1);
  ok(/order/.test(t1) && /anchors/.test(t1), 'Liste nennt vertauschte Pfade und Anker');
  await p.screenshot({ path: '/tmp/ffshots/compat-1.png' });
  await p.click('#compatBox [data-cfix]'); await sleep(250);
  const t2 = await p.evaluate(() => document.getElementById('compatBox').innerText); console.log(t2);
  ok(/All masters compatible/.test(t2), 'Nach „Fix automatically“ kompatibel');
  const bold = await p.evaluate(() => { const L = window.__ff.app.font.glyph('o').layers.Bold; return JSON.stringify([L.paths.map((P) => P.pts.map((q) => q.a.join(',')).join(' ')), L.anchors.map((a) => a.name)]); }); console.log(bold);
  ok(/"50,0 550,0 550,500 50,500"/.test(bold) && /"250,200 250,300 350,300 350,200"/.test(bold), 'Richtung, Startpunkt und Reihenfolge stimmen');
  await p.screenshot({ path: '/tmp/ffshots/compat-2.png' });
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(200);
  ok(/order/.test(await p.evaluate(() => document.getElementById('compatBox').innerText)), 'Strg+Z macht die Reparatur rückgängig');
  await p.evaluate(() => window.__ff.runCmd('fixCompat')); await sleep(150);
  // Variable-Vorschau
  await p.evaluate(() => { const a = window.__ff.app; a.settings.showMasters = false; a.settings.preview = false; window.__ff.runCmd('togglePreview'); }); await sleep(400);
  const has = await p.evaluate(() => !!document.querySelector('#previewStrip .vfBar select')); ok(has, 'Vorschau hat die Regler-Leiste');
  await p.select('#previewStrip .vfBar select', 'i1'); await sleep(250);
  const w = await p.evaluate(() => window.__ff.app.settings.vfPreview); console.log(JSON.stringify(w));
  ok(w && w.mode === 'instance' && w.locs && w.locs[0] === 550, 'Instanz Medium gewählt (550)');
  await p.evaluate(() => { const r = document.querySelector('#previewStrip .vfBar input[type=range]'); r.value = 700; r.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(200);
  ok(await p.evaluate(() => window.__ff.app.settings.vfPreview.mode === 'custom' && window.__ff.app.settings.vfPreview.locs[0] === 700), 'Regler stellt einen freien Ort ein');
  await p.screenshot({ path: '/tmp/ffshots/vf-1.png' });
  console.log(errs.join('\n') || 'keine Seitenfehler'); console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close();
})();
