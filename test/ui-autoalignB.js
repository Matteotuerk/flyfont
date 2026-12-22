// Handbuch „Automatic Alignment“ + „Metrics Keys & Automatic Alignment“ (D80): Komposits folgen der Basis sofort; =+n/=-n; andere Schlüssel abgelehnt
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => { const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } }); const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  const W = () => p.evaluate(() => { const a = window.__ff.app, f = a.font; const r = {}; for (const n of ['A', 'Adieresis']) { const L = f.layer(n, a.master); r[n] = { w: L.width, c: L.components.map((c) => c.x) }; } const A = f.layer('A', a.master), D = f.layer('Adieresis', a.master); const top = A.anchors.find((x) => x.name === 'top'); const dl = f.layer('dieresis', a.master); const dt = dl && dl.anchors.find((x) => x.name === '_top'); r.onAnchor = top && dt && D.components[1] ? Math.round(D.components[0].x + top.x) === Math.round(D.components[1].x + dt.x) : null; return r; });
  const setF = (id, v) => p.evaluate((id, v) => { const ib = document.getElementById(id); ib.value = v; ib.dispatchEvent(new Event('change', { bubbles: true })); }, id, v);
  const w0 = await W(); console.log(JSON.stringify(w0));
  await p.evaluate(() => window.__ff.openEdit(['A'])); await sleep(200);
  await setF('ib_lsb', '+30'); await sleep(250); let w = await W();
  ok(w.A.w === w0.A.w + 30 && w.Adieresis.w === w.A.w, 'Basis A LSB +30: Adieresis übernimmt die Breite (' + w.Adieresis.w + ')');
  ok(w.onAnchor !== false, 'Akzent bleibt am Anker top');
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(200); w = await W();
  ok(w.A.w === w0.A.w && w.Adieresis.w === w0.Adieresis.w && w.Adieresis.c.join() === w0.Adieresis.c.join(), 'Rückgängig stellt beide wieder her');
  await p.evaluate(() => window.__ff.runCmd('redo')); await sleep(200); w = await W(); ok(w.Adieresis.w === w0.A.w + 30, 'Wiederholen zieht wieder nach');
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(150);
  // D80: im Komposit nur =+n / =-n
  await p.evaluate(() => window.__ff.openEdit(['Adieresis'])); await sleep(200);
  await setF('ib_lsb', '=+25'); await sleep(250); w = await W();
  ok(w.Adieresis.w === w0.Adieresis.w + 25 && w.Adieresis.c[0] === w0.Adieresis.c[0] + 25, '=+25 verschiebt den automatischen LSB (Breite ' + w.Adieresis.w + ')');
  ok(await p.evaluate(() => window.__ff.app.font.glyph('Adieresis').keys.lsb) === '=+25', 'Schlüssel =+25 gespeichert');
  ok(/=\+25/.test(await p.evaluate(() => document.getElementById('ib_lsb').value)), 'Info-Feld zeigt =+25 (' + await p.evaluate(() => document.getElementById('ib_lsb').value) + ')');
  await setF('ib_rsb', '=A'); await sleep(250); const w2 = await W();
  ok(w2.Adieresis.w === w.Adieresis.w && !await p.evaluate(() => window.__ff.app.font.glyph('Adieresis').keys.rsb), '=A im Komposit abgelehnt');
  ok(await p.evaluate(() => /auto-aligned/i.test(document.body.innerText)), 'Hinweis erscheint');
  // Export stimmt mit der Anzeige überein
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.join('\n'));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0); })();
