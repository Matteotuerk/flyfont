// UFO-Export im Export-Dialog: Reiter UFO, ZIP mit UFOs (+ .designspace bei mehreren Mastern) wird heruntergeladen
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const DL = '/tmp/ufodl';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  const cdp = await p.target().createCDPSession(); await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const masters = await p.evaluate(() => window.__ff.app.font.masters.length);
  await p.evaluate(() => { window.__ff.runCmd('export'); }); await sleep(200);
  ok(await p.$('[data-ex-tab="ufo"]') != null, 'Reiter UFO im Export-Dialog');
  await p.click('[data-ex-tab="ufo"]'); await sleep(100);
  const hint = await p.evaluate(() => { const x = document.querySelector('.exPane[data-pane="ufo"]'); return x && !x.hidden ? x.textContent : ''; });
  ok(/UFO 3/.test(hint), 'UFO-Bereich sichtbar: ' + hint.slice(0, 80));
  await p.screenshot({ path: '/tmp/ui-ufo.png' });
  await p.click('#dlgBtns .primary'); 
  let f = null; for (let i = 0; i < 50 && !f; i++) { await sleep(100); f = fs.readdirSync(DL).find((n) => /\.(zip|ufoz)$/.test(n)); }
  ok(!!f, 'Datei heruntergeladen: ' + f);
  if (f) { const buf = fs.readFileSync(path.join(DL, f)); const s = buf.toString('latin1');
    ok(buf.readUInt32LE(0) === 0x04034b50 && /metainfo\.plist/.test(s) && /contents\.plist/.test(s), 'ZIP enthält UFO-Dateien');
    ok(masters < 2 || /\.designspace/.test(s), masters + ' Master' + (masters > 1 ? ' → .designspace dabei' : '')); }
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.slice(0, 2).join(' | '));
  await b.close(); process.exit(fails ? 1 : 0);
})();
