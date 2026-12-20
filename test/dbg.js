const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); p.on('console', (m) => console.log('C', m.text())); p.on('pageerror', (e) => console.log('E', e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(400);
  await p.click('[data-w="new"]'); await sleep(200); await p.keyboard.press('Enter'); await sleep(200);
  await p.keyboard.press('h'); await p.keyboard.press('Enter'); await sleep(300); await p.keyboard.press('p'); await p.evaluate(() => { window.__dbg = 1; });
  const s = await p.evaluate(() => window.__ff.screenOf([100, 0])); console.log('screen', s, await p.evaluate(() => JSON.stringify(window.__ff.app.tabs[1].view)));
  const el = await p.evaluate((x, y) => { const e = document.elementFromPoint(x, y); return e.id || e.className; }, s[0], s[1]); console.log('element', el);
  await p.mouse.click(s[0], s[1]); await sleep(50);
  console.log(await p.evaluate(() => JSON.stringify(window.__ff.app.font.layer('h', window.__ff.app.master))));
  await p.screenshot({ path: '/tmp/ffshots/dbg.png' });
  await b.close();
})();
