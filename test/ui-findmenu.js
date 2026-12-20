// Edit › Find (Find Next/Previous, Replace, Use Selection) und Edit › Other (Sample Strings, Comment, Shift Right/Left) in einem Textfeld und in der Glyphenliste
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), fs.readFileSync(process.argv[2] || '/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const run = (c) => p.evaluate((c) => { window.__ff.runCmd(c); }, c);
  // Textfeld
  await p.evaluate(() => { const t = document.createElement('textarea'); t.id = 'tA'; t.value = 'sub a by b;\nsub a by c;\nfeature x'; document.body.appendChild(t); t.focus(); t.setSelectionRange(4, 5); });
  await run('useSelFind'); await p.evaluate(() => { const t = document.getElementById('tA'); t.focus(); t.setSelectionRange(9, 10); });
  await run('useSelReplace'); // „b“ wird Ersatz
  await p.evaluate(() => { const t = document.getElementById('tA'); t.focus(); t.setSelectionRange(0, 0); });
  await run('findNext'); let sel = await p.evaluate(() => { const t = document.getElementById('tA'); return [t.selectionStart, t.selectionEnd]; }); chk(sel[0] === 4 && sel[1] === 5, 'Find Next findet erstes a ' + sel);
  await run('findNext'); sel = await p.evaluate(() => { const t = document.getElementById('tA'); return [t.selectionStart]; }); chk(sel[0] === 16, 'Find Next findet nächstes a ' + sel);
  await run('findPrev'); sel = await p.evaluate(() => { const t = document.getElementById('tA'); return [t.selectionStart]; }); chk(sel[0] === 4, 'Find Previous ' + sel);
  await run('replaceOne'); let v = await p.evaluate(() => document.getElementById('tA').value); chk(v.startsWith('sub b by b;'), 'Replace ersetzt Auswahl ' + JSON.stringify(v.slice(0, 12)));
  await p.evaluate(() => { const t = document.getElementById('tA'); t.focus(); t.setSelectionRange(0, 15); });
  await run('commentSel'); v = await p.evaluate(() => document.getElementById('tA').value); chk(v.startsWith('# sub b by b;\n# sub a by c;\nfeature'), 'Comment Selection');
  await run('commentSel'); v = await p.evaluate(() => document.getElementById('tA').value); chk(v.startsWith('sub b by b;\nsub a by c;\nfeature'), 'Kommentar wieder weg');
  await p.evaluate(() => { const t = document.getElementById('tA'); t.focus(); t.setSelectionRange(0, 3); }); await run('shiftRight'); v = await p.evaluate(() => document.getElementById('tA').value); chk(v.startsWith('\tsub b'), 'Shift Right');
  await run('shiftLeft'); v = await p.evaluate(() => document.getElementById('tA').value); chk(v.startsWith('sub b'), 'Shift Left');
  await p.evaluate(() => document.getElementById('tA').remove());
  // Glyphen
  await p.evaluate(() => window.__ff.openEdit(['A'], false)); await sleep(200);
  await run('useSelFind'); await run('findNext'); await sleep(200);
  const g = await p.evaluate(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; return t.text[t.active]; }); chk(g !== 'A' && /a/i.test(g), 'Find Next springt zur nächsten Glyphe mit A im Namen: ' + g);
  await run('nextSample'); await sleep(200); const t1 = await p.evaluate(() => window.__ff.app.tabs[window.__ff.app.tab].text.join('')); await run('nextSample'); await sleep(200); const t2 = await p.evaluate(() => window.__ff.app.tabs[window.__ff.app.tab].text.join(''));
  chk(t1 && t2 && t1 !== t2, 'Select Next Sample String wechselt die Textzeile');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(';')); console.log(ok ? 'alles ok' : 'FEHLER'); await b.close();
})();
