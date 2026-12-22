// Umrisse aus mehreren SVG-Dateien auf gleichnamige Glyphen verteilen (Übersicht), fehlende Glyphen melden, Strg+Z
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1300, height: 820 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(100);
  const F = (fn, ...a) => p.evaluate(fn, ...a);
  const n0 = await F(() => { const a = window.__ff.app; return ['a', 'b'].map((n) => a.font.layer(n, a.master).paths.length); });
  const r = await F(async () => { const svg = (d) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="' + d + '"/></svg>';
    const files = [new File([svg('M10 10 L90 10 L90 90 Z')], 'a.svg'), new File([svg('M0 0 L50 0 L50 50 L0 50 Z M60 0 L90 0 L90 30 Z')], 'b.svg'), new File([svg('M0 0 L10 0 L10 10 Z')], 'gibtsnicht.svg')];
    const pr = window.__ffImportOutlines(files); setTimeout(() => { window.__askTxt = document.getElementById('dlgBody').textContent; document.querySelector('#dlgBtns [data-i="0"]').click(); }, 300); return pr; });
  ok(await F(() => /gibtsnicht/.test(window.__askTxt || '')), 'Nachfrage nennt die Datei ohne Glyphe');
  ok(r.placed.join() === 'a,b' && r.missing.join() === 'gibtsnicht.svg', 'a.svg → a, b.svg → b, fehlende gemeldet ' + JSON.stringify(r));
  const n1 = await F(() => { const a = window.__ff.app; return ['a', 'b'].map((n) => a.font.layer(n, a.master).paths.length); });
  ok(n1[0] === n0[0] + 1 && n1[1] === n0[1] + 2, 'Pfade hinzugefügt ' + n0 + ' → ' + n1);
  ok(await F(() => /2 files placed/.test((document.querySelector('.toast:last-child') || document.body).textContent)), 'Meldung nennt Anzahl');
  await F(() => window.__ff.runCmd('undo')); await sleep(100);
  const n2 = await F(() => { const a = window.__ff.app; return ['a', 'b'].map((n) => a.font.layer(n, a.master).paths.length); });
  ok(n2.join() === n0.join(), 'ein Strg+Z nimmt alle zurück');
  const rc = await F(async () => { const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M0 0 L10 0 L10 10 Z"/></svg>';
    const pr = window.__ffImportOutlines([new File([svg], 'eacute.svg')]); setTimeout(() => document.querySelector('#dlgBtns [data-i="1"]').click(), 300); const r = await pr; const g = window.__ff.app.font.glyph('eacute'); return { r, has: !!g, u: g && g.unicode, n: g && g.layers[window.__ff.app.master].paths.length }; });
  ok(rc.has && rc.u === 0xE9 && rc.n === 1 && rc.r.created.join() === 'eacute', 'Create Glyphs legt eacute an und füllt es ' + JSON.stringify(rc));
  /* EPS: Illustrator-Kürzel und PostScript mit relativen Befehlen */
  const e = await F(async () => { const ai = '%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 200 200\n%%EndSetup\n10 10 m\n190 10 L\n190 100 l\n150 190 100 190 60 160 c\nh\nf\n%%Trailer\n';
    const ps = '%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 100 100\n%%EndProlog\nnewpath 10 10 moveto 80 0 rlineto 0 80 rlineto -80 0 rlineto closepath fill\nshowpage\n%%Trailer\n';
    const r1 = await window.__ffImportOutlines([new File([ai], 'a.eps'), new File([ps], 'b.eps')]); const a = window.__ff.app; const L = a.font.layer('b', a.master); const P = L.paths[L.paths.length - 1];
    const La = a.font.layer('a', a.master); const Pa = La.paths[La.paths.length - 1];
    return { r1, bn: P && P.pts.length, bx: P && P.pts.map((q) => q.a.join(',')).sort().join(' '), an: Pa && Pa.pts.length, curve: Pa && Pa.pts.some((q) => q.l[0] !== q.a[0] || q.r[0] !== q.a[0]) }; });
  ok(e.r1.placed.join() === 'a,b' && e.an === 4 && e.curve, 'Illustrator-EPS (m L l c h f) mit Kurve ' + JSON.stringify(e));
  ok(e.bn === 4 && e.bx === '10,10 10,90 90,10 90,90', 'PostScript-EPS mit rlineto/closepath: Quadrat 10–90');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  await b.close(); console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
