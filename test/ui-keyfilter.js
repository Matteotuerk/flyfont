// Preferences › Shortcuts: Filter All / Customized / Menu / Commands und einklappbare Abschnitte (Handbuch A52/A53)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  await p.evaluate(() => { window.__ff.app.settings.shortcuts = {}; window.__ff.runCmd('preferences'); }); await sleep(200);
  await p.evaluate(() => { const b = [...document.querySelectorAll('#sheet [data-pp]')].find((x) => /short/i.test(x.dataset.pp)); b.click(); }); await sleep(200);
  const rows = () => p.evaluate(() => document.querySelectorAll('#sheet .pfRow').length);
  const all = await rows(); chk(all > 100, 'alle Befehle ' + all);
  await p.click('#sheet [data-kf="menu"]'); await sleep(100); const menu = await rows();
  await p.click('#sheet [data-kf="cmds"]'); await sleep(100); const cmds = await rows();
  chk(menu > 50 && cmds > 10 && menu + cmds === all, 'Menu ' + menu + ' + Commands ' + cmds + ' = All');
  await p.click('#sheet [data-kf="custom"]'); await sleep(100); chk(await rows() === 0, 'Customized leer');
  await p.click('#sheet [data-kf="all"]'); await sleep(100);
  const n0 = await rows(); await p.click('#sheet [data-kg="File"]'); await sleep(100); const n1 = await rows();
  chk(n1 < n0, 'Abschnitt File eingeklappt ' + n0 + '→' + n1);
  await p.click('#sheet [data-kg="File"]'); await sleep(100); chk(await rows() === n0, 'wieder aufgeklappt');
  chk(!errs.length, 'keine Fehler ' + errs.join(' | '));
  console.log(ok ? 'ALLES OK' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
