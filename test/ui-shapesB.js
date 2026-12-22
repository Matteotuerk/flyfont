// Shapes-Palette: Pfade und Komponenten frei mischen (Glyphs-Handbuch „Shapes Sidebar“: Click and drag a shape to reorder it)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { const f = window.__ff.app.font; const L = f.layer('A', 'Bold'); const sq = (x) => ({ closed: true, pts: [[x, 0], [x + 10, 0], [x + 10, 10], [x, 10]].map((v) => ({ a: v, l: v.slice(), r: v.slice(), smooth: false })) });
    L.paths = [sq(0), sq(100)]; L.components = [{ ref: 'a', x: 0, y: 0 }]; L.parts = [{ type: 'corner', name: '_corner.x', at: [1, 2], raw: {} }]; delete L.shOrder; f.rev++;
    window.__ff.app.master = 'Bold'; window.__ff.openEdit('A'); window.__ff.app.settings.sidebar = true; window.__ff.changed('font'); }); await sleep(300);
  const rows = () => p.evaluate(() => [...document.querySelectorAll('#sidebar .shRow')].map((r) => r.dataset.shk + r.dataset.shi).join(','));
  ok(await rows() === 'p0,p1,k0', 'Palette: erst Pfade, dann Komponente (' + await rows() + ')');
  // Komponente per echtem Ziehen über Pfad 1 → ganz nach oben
  const r1 = await p.evaluate(() => window.__ffShapes.moveMixed(['k0'], 'p0'));
  ok(r1 && await rows() === 'k0,p0,p1', 'Komponente vor die Pfade gezogen (' + await rows() + ')');
  ok(await p.evaluate(() => window.__ff.app.font.layer('A', 'Bold').shOrder) === 'kpp', 'Reihenfolge gemerkt (kpp)');
  // Pfad 2 zwischen Komponente und Pfad 1, Bauteil folgt dem Pfad
  await p.evaluate(() => window.__ffShapes.moveMixed(['p1'], 'p0'));
  const st = await p.evaluate(() => { const L = window.__ff.app.font.layer('A', 'Bold'); return [L.paths.map((P) => P.pts[0].a[0]).join(','), L.parts[0].at.join(','), L.shOrder]; });
  ok(st[0] === '100,0' && st[1] === '0,2' && st[2] === 'kpp', 'Pfad umsortiert, Ecken-Bauteil hängt weiter am selben Pfad (' + st.join(' | ') + ')');
  // .glyphs: shapes in gemischter Reihenfolge, wieder einlesen
  const txt = await p.evaluate(() => window.__ff.glyphsText());
  const blk = txt.slice(txt.search(/glyphname = A;/)); const one = blk.slice(0, blk.indexOf('glyphname', 10));
  ok(/\nshapes = \(\n\{\n(alignment = -?\d+;\n)?ref = a;[^]*?\n\},\n\{\nclosed = 1;/.test(one), '.glyphs: Komponente steht vor den Pfaden');
  await p.evaluate((t) => window.__ff.openText(t, 'U2.glyphs'), txt); await sleep(300);
  ok(await p.evaluate(() => window.__ff.app.font.layer('A', 'Bold').shOrder) === 'kpp', 'Wieder eingelesen: Reihenfolge bleibt');
  // mehrere gemischte Formen gemeinsam; Undo
  await p.evaluate(() => { window.__ff.app.master = 'Bold'; window.__ff.openEdit('A'); window.__ff.app.settings.sidebar = true; window.__ff.changed('font'); }); await sleep(250);
  await p.evaluate(() => window.__ffShapes.moveMixed(['k0', 'p0'], 'p1')); await sleep(200);
  const xs = () => p.evaluate(() => { const L = window.__ff.app.font.layer('A', 'Bold'); return [...document.querySelectorAll('#sidebar .shRow')].map((r) => (r.dataset.shk === 'k' ? 'k' : L.paths[+r.dataset.shi].pts[0].a[0])).join(','); });
  ok(await xs() === '0,k,100', 'Komponente + Pfad wandern gemeinsam ans Ende (' + await xs() + ')');
  ok(await p.evaluate(() => window.__ff.app.font.layer('A', 'Bold').shOrder) === 'pkp', 'Reihenfolge pkp');
  await p.evaluate(() => window.__ff.runCmd('undo')); await sleep(150);
  ok(await rows() === 'k0,p0,p1', 'Strg+Z stellt sie wieder her (' + await rows() + ')');
  // echtes Ziehen in der Palette (HTML5 drag & drop)
  await p.evaluate(() => { const sb = document.getElementById('sidebar'); const a = sb.querySelector('.shRow[data-shk="p"][data-shi="1"]'), t = sb.querySelector('.shRow[data-shk="k"]'); const dt = new DataTransfer();
    a.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt })); t.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })); t.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); }); await sleep(200);
  ok(await xs() === '0,k,100', 'Ziehen in der Palette: Pfad vor die Komponente (' + await xs() + ')');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0);
})();
