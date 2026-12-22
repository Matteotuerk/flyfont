// Bedien-Abgleich EX14: UFO-Export „Decompose Smart Stuff“ (Strich/Ecken/Smart-Komponenten werden Umrisse)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const DL = '/tmp/ufodl2';
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  const cdp = await p.target().createCDPSession();
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  await p.evaluate(() => { const F = window.__ff.app.font; const m = F.masters[0]; const L = F.layer('l', m); L.paths = [{ closed: false, attr: { strokeWidth: 40 }, pts: [{ a: [100, 0], l: [100, 0], r: [100, 0] }, { a: [100, 700], l: [100, 700], r: [100, 700] }] }]; window.__ff.changed('font'); });
  const run = async (smart) => {
    fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true }); await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
    await p.evaluate(() => { window.__ff.runCmd('export'); }); await sleep(200); await p.click('[data-ex-tab="ufo"]'); await sleep(100);
    const has = await p.evaluate((s) => { const c = document.getElementById('exUfoSmart'); if (!c) return false; c.checked = s; return true; }, smart);
    await p.click('#dlgBtns .primary'); let f = null; for (let i = 0; i < 50 && !f; i++) { await sleep(100); f = fs.readdirSync(DL).find((n) => /\.(zip|ufoz)$/.test(n)); }
    const s = f ? fs.readFileSync(path.join(DL, f)).toString('latin1') : ''; const i = s.indexOf('<glyph name="l"'); const g = i >= 0 ? s.slice(i, s.indexOf('</glyph>', i)) : '';
    return { has, g };
  };
  const a = await run(false); ok(a.has, 'Häkchen „Decompose Smart Stuff“ im UFO-Reiter');
  ok(/<contour>\s*<point x="100" y="0" type="move"/.test(a.g) || (a.g.match(/<point/g) || []).length === 2, 'ohne Häkchen: Strich bleibt Mittellinie (' + (a.g.match(/<point/g) || []).length + ' Punkte)');
  const c = await run(true); const n = (c.g.match(/<point/g) || []).length;
  ok(n >= 4 && /x="80"|x="120"/.test(c.g), 'mit Häkchen: Strich als Umriss (' + n + ' Punkte)');
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.slice(0, 2).join(' | '));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
