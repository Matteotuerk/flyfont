// Schriftsammlung (.ttc) öffnen: Auswahl der Schrift, diese wird importiert
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  if (!fs.existsSync('/tmp/test2.ttc')) require('child_process').execFileSync('python3', ['-I', '-c', "from fontTools.ttLib import TTFont, TTCollection\nc=TTCollection(); c.fonts=[TTFont('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'), TTFont('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')]; c.save('/tmp/test2.ttc')"]);
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const inp = await p.evaluateHandle(() => { const i = document.createElement('input'); i.type = 'file'; i.id = 'ttcIn'; document.body.appendChild(i); i.onchange = () => window.__ffOpenFile(i.files[0]); return i; });
  const has = await p.evaluate(() => typeof window.__ffOpenFile === 'function'); ok(has, 'Öffnen-Weiche erreichbar');
  await (await p.$('#ttcIn')).uploadFile('/tmp/test2.ttc'); await sleep(800);
  const txt = await p.evaluate(() => document.querySelector('#dlgTitle').textContent + ' | ' + document.querySelector('#dlgBody').textContent);
  ok(/Open Font Collection/.test(txt) && /contains 2 fonts/.test(txt) && /DejaVu Sans Bold/.test(txt), 'Auswahl: ' + txt.slice(0, 140));
  await p.screenshot({ path: '/tmp/ui-ttc.png' });
  await p.click('[name="ttcPick"][value="1"]'); await p.click('#dlgBtns .primary'); await sleep(2500);
  const r = await p.evaluate(() => [window.__ff.app.font.project.familyName, window.__ff.app.font.glyphs.length, window.__ff.app.fileName]);
  ok(/DejaVu Sans/.test(r[0]) && r[1] > 1000 && !/Bold/.test(r[2]), 'zweite Schrift geöffnet: ' + r.join(' | '));
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.slice(0, 2).join(' | '));
  await b.close(); process.exit(fails ? 1 : 0);
})();
