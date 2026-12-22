// FE3-185: Spalten Components / Note / Last Changed im Spaltenmenü, Last Changed beim Bearbeiten, Write lastChange aus
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1600, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  await F(() => { const a = window.__ff.app; a.settings.fontListView = true; delete a.settings.listCols; window.__ff.changed('font'); }); await sleep(250);
  const h = await F(() => { const r = document.querySelector('#fontList .flHead [data-sort="name"]').getBoundingClientRect(); return [r.left + 5, r.top + 5]; });
  await p.mouse.click(h[0], h[1], { button: 'right' }); await sleep(150);
  const menu = await F(() => [...document.querySelectorAll('#flColMenu [data-col]')].map((i) => i.dataset.col));
  ok(['comps', 'note', 'lastChange'].every((k) => menu.includes(k)), 'Spaltenmenü enthält Components, Note, Last Changed');
  await F(() => { for (const k of ['comps', 'note', 'lastChange']) { const i = document.querySelector('#flColMenu [data-col="' + k + '"]'); if (!i.checked) { i.checked = true; i.dispatchEvent(new Event('change', { bubbles: true })); } } }); await sleep(150);
  const heads = await F(() => [...document.querySelectorAll('#fontList .flHead [data-sort]')].map((x) => x.dataset.sort));
  ok(['comps', 'note', 'lastChange'].every((k) => heads.includes(k)), 'Spalten eingeblendet: ' + heads.join());
  await F(() => { const a = window.__ff.app; const g = a.font.glyph('a'); if (g.extra) delete g.extra.lastChange; const q = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] }); a.font.layer('a', a.master).paths = [{ closed: true, pts: [q(0, 0), q(100, 0), q(100, 100)] }]; window.__ff.openEdit('a'); }); await sleep(200);
  await F(() => { const a = window.__ff.app; a.sel.clear(); a.sel.add('n:0:0'); window.__ff.changed('sel'); }); await p.keyboard.press('ArrowRight'); await sleep(150);
  ok(await F(() => /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d \+0000$/.test((window.__ff.app.font.glyph('a').extra || {}).lastChange || '')), 'Bearbeiten setzt Last Changed');
  await F(() => { const a = window.__ff.app; (a.font.project.customParams = a.font.project.customParams || []).push({ name: 'Write lastChange', value: false }); delete a.font.glyph('a').extra.lastChange; });
  await p.keyboard.press('ArrowRight'); await sleep(150);
  ok(await F(() => !(window.__ff.app.font.glyph('a').extra || {}).lastChange), 'Write lastChange aus: kein Stempel');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' '));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
