// Bedien-Abgleich C17: eigene Kategorien/Sprachen aus Groups.plist in der Seitenleiste
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
const PL = '{\ncategories = (\n{\nname = "My Set";\nsubGroup = (\n{ name = Round; list = (o, O, zzmissing); },\n{ name = Straight; list = (H, l); }\n);\n},\n{ name = Figures; list = (zero, one, two); }\n);\nlanguages = (\n{ name = Mini; list = (a, b, "ä"); }\n);\n}\n';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(200);
  await p.evaluate(async (t) => { await window.__ffGroups.importText(t, 'Groups.plist'); }, PL); await sleep(300);
  ok(await p.evaluate(() => !!document.querySelector('[data-cat^="cg:"]') && [...document.querySelectorAll('[data-cat^="cg:"] span')].some((s) => s.textContent === 'My Set')), 'Kategorie „My Set“ in der Seitenleiste');
  const id = await p.evaluate(() => [...document.querySelectorAll('[data-cat^="cg:"]')].find((x) => /My Set/.test(x.textContent)).dataset.cat);
  await p.evaluate((i) => { const a = window.__ff.app; a.settings.catOpen = { ...(a.settings.catOpen || {}), [i]: true }; window.__ff.changed('font'); }, id); await sleep(250);
  const sub = await p.evaluate((i) => { const b = document.querySelector('[data-cat="' + i + '/Round"]'); return b ? b.textContent : ''; }, id);
  ok(/Round/.test(sub) && /2\/3/.test(sub), 'Untergruppe Round mit Badge 2/3: ' + sub);
  await p.click('[data-cat="' + id + '/Round"]'); await sleep(200);
  ok(await p.evaluate(() => window.__ffVisible().join() === 'o,O,zzmissing'), 'Auswahl zeigt die Liste in ihrer Reihenfolge: ' + await p.evaluate(() => window.__ffVisible().join()));
  ok(await p.evaluate(() => [...document.querySelectorAll('[data-cat^="lang:"] span')].some((s) => s.textContent === 'Mini')), 'Sprache „Mini“ unter Languages');
  await p.evaluate(() => window.__ffGroups.clearGroups()); await sleep(200);
  ok(await p.evaluate(() => !document.querySelector('[data-cat^="cg:"]')), 'Remove Groups entfernt die Einträge');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
