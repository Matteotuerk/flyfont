// Listenansicht: neue Spalten (Production Name, Sort Name, Direction, Tags, Components, Last Changed) und Spalten ziehen
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1600, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  await F(() => { const a = window.__ff.app; a.settings.fontListView = true; a.settings.listCols = ['order', 'name', 'prod', 'sortName', 'dir', 'tags', 'comps', 'lastChange']; window.__ff.changed('font'); }); await sleep(250);
  const heads = () => F(() => [...document.querySelectorAll('#fontList .flHead [data-sort]')].map((h) => h.dataset.sort));
  ok((await heads()).join() === 'order,name,prod,sortName,dir,tags,comps,lastChange', 'neue Spalten sichtbar: ' + (await heads()));
  const cell = (n, k) => F((n, k) => { const r = [...document.querySelectorAll('#fontList [data-row]')].find((x) => x.dataset.row === n); if (!r) return null; const i = [...document.querySelectorAll('#fontList .flHead [data-sort]')].findIndex((h) => h.dataset.sort === k); const sp = r.children[i]; return sp.querySelector('input') ? sp.querySelector('input').value : sp.textContent; }, n, k);
  const target = await F(() => window.__ff.app.font.glyphs.find((g) => /^[a-z]$/.test(g.name)).name);
  ok((await cell(target, 'dir')) === 'LTR', 'Direction Standard LTR');
  // Zeile wählen und Felder bearbeiten
  await F((n) => { window.__ff.app.fontSel = new Set([n]); window.__ff.changed('fontsel'); }, target); await sleep(150);
  const edit = async (k, v) => { await F((a) => { const r = [...document.querySelectorAll('#fontList [data-row]')].find((x) => x.dataset.row === a[0]); const i = r.querySelector('[data-fe="' + a[1] + '"]'); i.value = a[2]; i.dispatchEvent(new Event('change', { bubbles: true })); }, [target, k, v]); await sleep(150); await F((n) => { window.__ff.app.fontSel = new Set([n]); window.__ff.changed('fontsel'); }, target); await sleep(100); };
  await edit('sortName', 'zz-last'); await edit('dir', 'rtl'); await edit('tags', 'round, test'); await edit('prod', 'uniE000'); await edit('comps', 'H, O');
  const g = await F((n) => { const g = window.__ff.app.font.glyph(n); return { extra: g.extra, comps: (g.layers[window.__ff.app.master].components || []).map((c) => c.ref + '@' + c.x) }; }, target);
  ok(g.extra.sortName === 'zz-last' && g.extra.direction === 'RTL' && g.extra.tags.join() === 'round,test' && g.extra.productionName === 'uniE000', 'Felder gespeichert: ' + JSON.stringify(g.extra));
  ok(g.comps.length === 2 && g.comps[0].startsWith('H@') && g.comps[1].startsWith('O@') && +g.comps[1].split('@')[1] > 0, 'Komponenten aus der Spalte: ' + g.comps);
  const txt = await F(() => window.__ff.glyphsText());
  const at = txt.indexOf('glyphname = ' + target + ';'); const nx = txt.indexOf('glyphname = ', at + 12); const blk = txt.slice(at - 60, nx < 0 ? undefined : nx);
  ok(/direction = RTL;/.test(blk) && /sortName = "?zz-last"?;/.test(blk) && /production = uniE000;/.test(blk) && /tags = \(\s*round,\s*test\s*\);/.test(blk), '.glyphs: direction/sortName/production/tags');
  // Last Changed aus Datei
  await F((n) => { const g = window.__ff.app.font.glyph(n); g.extra.lastChange = '2024-05-01 10:00:00 +0000'; window.__ff.changed('font'); }, target); await sleep(150);
  ok((await cell(target, 'lastChange')) === '2024-05-01 10:00:00 +0000' && /lastChange = "2024-05-01 10:00:00 \+0000";/.test(await F(() => window.__ff.glyphsText())), 'Last Changed: Spalte + .glyphs');
  // Spalten ziehen
  await F(() => { const hs = document.querySelectorAll('#fontList .flHead [data-sort]'); const src = [...hs].find((h) => h.dataset.sort === 'tags'); const dst = [...hs].find((h) => h.dataset.sort === 'name'); const dt = new DataTransfer();
    src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt })); const r = dst.getBoundingClientRect(); dst.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + 2 })); dst.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + 2 })); }); await sleep(200);
  ok((await heads()).join() === 'order,tags,name,prod,sortName,dir,comps,lastChange', 'Spalte Tags vor Name gezogen: ' + (await heads()));
  ok(await F(() => window.__ff.app.settings.listCols[1] === 'tags'), 'Reihenfolge in den Einstellungen');
  await p.screenshot({ path: '/tmp/listcols.png' });
  /* Einstellung: Unicode in den Kacheln */
  await F(() => { window.__ff.runCmd('preferences'); }); await sleep(150);
  await F(() => { const b = [...document.querySelectorAll('#sheet button')].find((x) => x.textContent.trim() === 'Appearance'); if (b) b.click(); }); await sleep(150);
  const had = await F(() => !!document.querySelector('#pfUni')); if (had) await p.click('#pfUni'); await sleep(80);
  ok(had && await F(() => window.__ff.app.settings.cellUnicode === true), 'Preferences › Appearance: Display Unicode value');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' '));
  await b.close(); console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
