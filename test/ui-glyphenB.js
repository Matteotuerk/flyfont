// Runde 3 (Zuteilung Bauteile): Add Glyphs (Use Custom Naming, Bereich mit Suffix, ungültige Namen, U+/0x) und Glyph-Info-Fenster
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => { const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } }); const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack || String(e)));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(200);
  const ev = (fn, ...a) => p.evaluate(fn, ...a);
  const has = (n) => ev((n) => !!window.__ff.app.font.glyph(n), n);
  const add = async (t) => { await ev((t) => { window.__ffAddGlyphsText(t); }, t); await sleep(250); if (await ev(() => { const d = document.querySelector('#dlgBtns'); return !!(d && d.offsetParent && d.querySelector('button')); })) { await ev(() => { const bs = [...document.querySelectorAll('#dlgBtns button')]; (bs.find((x) => /Keep/.test(x.textContent)) || bs[bs.length - 1]).click(); }); await sleep(150); } };
  // FE3-074: Use Custom Naming
  await ev(() => { window.__ff.app.font.project.productionNames = true; }); await add('uni00E4');
  ok(await has('uni00E4') && !(await has('adieresis')), 'Use Custom Naming: uni00E4 bleibt uni00E4');
  ok(await ev(() => window.__ff.app.font.glyph('uni00E4').unicode === 0xe4), 'und bekommt U+00E4');
  await ev(() => { window.__ff.app.font.project.productionNames = false; }); await add('uni00F6');
  ok(await has('odieresis'), 'ohne Use Custom Naming: uni00F6 → odieresis');
  // FE3-135: Bereich mit Suffix
  await add('d.sc:f.sc');
  ok((await has('d.sc')) && (await has('e.sc')) && (await has('f.sc')) && !(await has('d.sc:f.sc')), 'd.sc:f.sc legt d.sc e.sc f.sc an');
  // FE3-139: ungültige Namen
  await add('A.ss01=A+acutecomb x$y');
  ok(!(await has('A.ss01=A+acutecomb')) && !(await has('x$y')), 'ungültige Namen werden abgelehnt');
  ok(await ev(() => [...document.querySelectorAll('.toast')].some((t) => /not a valid glyph name/.test(t.textContent))), 'Hinweis nennt die Namensregel');
  await add('ü.sc');
  ok(await has('udieresis.sc') && !(await has('ü.sc')), 'ü.sc wird zu udieresis.sc');
  // FE3-138: U+00E9 / 0x00EA
  const n0 = await ev(() => window.__ff.app.font.glyphs.length); await add('U+00E9 0x00EA');
  ok((await has('eacute')) && (await has('ecircumflex')), 'U+00E9 und 0x00EA als Unicode-Werte');
  ok((await ev(() => window.__ff.app.font.glyphs.length)) - n0 <= 2, 'keine Müllglyphen aus den Einzelzeichen');
  // FE3-175/173: Glyph Info – Doppelklick fügt hinzu, Produktionsname und Komponenten
  await ev(() => window.__ff.runCmd('glyphInfoWin')); await sleep(300);
  await ev(() => { const q = document.querySelector('#gwQ'); q.value = 'uni01FD'; q.dispatchEvent(new Event('input')); }); await sleep(250);
  const rowTxt = await ev(() => { const r = document.querySelector('.gwRow'); return r ? r.textContent : ''; });
  ok(/aeacute/.test(rowTxt), 'Suche nach Produktionsname findet aeacute (' + rowTxt.slice(0, 60) + ')');
  await ev(() => { const q = document.querySelector('#gwQ'); q.value = 'scaron'; q.dispatchEvent(new Event('input')); }); await sleep(250);
  const sr = await ev(() => { const r = document.querySelector('.gwRow[data-gw="scaron"]'); return r ? r.querySelector('.gwComp').textContent : null; });
  ok(sr === 's + caroncomb', 'Komponenten-Spalte: ' + sr);
  const box = await ev(() => { const r = document.querySelector('.gwRow[data-gw="scaron"]').getBoundingClientRect(); return [r.left + 60, r.top + 10]; });
  await p.mouse.click(box[0], box[1], { count: 2 }); await sleep(300);
  ok(await has('scaron'), 'Doppelklick auf die Zeile fügt scaron hinzu');
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.join('\n'));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0); })();
