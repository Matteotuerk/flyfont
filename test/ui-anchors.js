const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'A.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/gf/Nunito.glyphs', 'utf8')); await sleep(300);
  // Ausgangslage: alles ausrichten, damit der Test unabhängig ist
  await p.evaluate(() => window.__ff.runCmd('realignComps')); await sleep(100); console.log(await p.evaluate(() => [...document.querySelectorAll('.toast')].pop().textContent));
  const comp = () => p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('aacute', a.master); return L.components.map((c) => c.ref + ':' + c.x + ',' + c.y).join(' '); });
  const c0 = await comp(); console.log('aacute:', c0);
  await p.evaluate(() => { const a = window.__ff.app; a.settings.allMasters = false; window.__ff.openEdit(['a'], false); }); await sleep(200);
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('a', a.master); const k = L.anchors.findIndex((x) => x.name === 'top'); a.sel.clear(); a.sel.add('a:' + k); }); 
  await p.keyboard.down('Shift'); await p.keyboard.press('ArrowRight'); await p.keyboard.up('Shift'); await sleep(150);
  const t = await p.evaluate(() => [...document.querySelectorAll('.toast')].map((x) => x.textContent).join(' | '));
  /* Glyphs 4 „Automatic Alignment“: automatisch ausgerichtete Komposits (aacute) folgen dem Anker sofort; Warnung nur für manuell platzierte */
  const c1 = await comp(); const x0 = +c0.split(' ')[1].split(':')[1].split(',')[0], x1 = +c1.split(' ')[1].split(':')[1].split(',')[0];
  ok(x1 === x0 + 10, 'Akzent im automatisch ausgerichteten aacute folgt sofort um 10: ' + c1);
  ok(!/aacute/.test(t), 'keine Warnung für automatisch ausgerichtete Glyphen');
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('aacute', a.master); const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); L.paths.push({ closed: true, pts: [pt(0, -200), pt(10, -200), pt(10, -190)] }); }); /* mit eigenem Pfad: nicht mehr automatisch ausgerichtet */
  await p.keyboard.down('Shift'); await p.keyboard.press('ArrowRight'); await p.keyboard.up('Shift'); await sleep(150);
  const t2 = await p.evaluate(() => [...document.querySelectorAll('.toast')].map((x) => x.textContent).join(' | '));
  ok(/Anchor “top” moved: \d+ glyph/.test(t2) && /aacute/.test(t2), 'Warnung nennt manuell platzierte abhängige Glyphen: ' + t2.slice(0, 160));
  ok(await comp() === c1, 'Manuell platzierte bleiben unverändert, bis man es auslöst');
  await p.keyboard.down('Control'); await p.keyboard.down('Alt'); await p.keyboard.down('Shift'); await p.keyboard.press('a'); await p.keyboard.up('Shift'); await p.keyboard.up('Alt'); await p.keyboard.up('Control'); await sleep(150);
  const c2 = await comp(); const x2 = +c2.split(' ')[1].split(':')[1].split(',')[0];
  ok(x2 === x1 + 10, 'Realign: Akzent folgt dem Anker um weitere 10: ' + c2);
  await p.keyboard.down('Control'); await p.keyboard.press('z'); await p.keyboard.up('Control'); await sleep(80);
  ok(await comp() === c1, 'Strg+Z nimmt das Ausrichten zurück');
  console.log(errs.join('\n') || 'keine Seitenfehler'); console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close();
})();
