// F98 (Handbuch Layered Color Fonts): sichtbare Master-Ebenen einer Farb-Achsen-Schrift erscheinen in der Edit-Ansicht als gefüllter
// Stapel in Master-Farben, der erste Master oben; die Vorschau stapelt ebenso (erster Master oben).
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  let ok = true; const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const sq = (x0, y0, x1, y1) => ({ closed: true, pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((q) => ({ a: q, l: q, r: q, smooth: false })) });
  const info = await p.evaluate((A, B) => { const a = window.__ff.app; const P = a.font.project; P.axes = [{ name: 'Color', tag: 'COLR' }];
    const ms = a.font.masters; P.masters[0].masterColor = [255, 0, 0, 255]; P.masters[1].masterColor = [0, 0, 255, 255];
    a.settings.allMasters = false; a.master = ms[1]; window.__ff.openEdit(['h'], false);
    const L0 = a.font.layer('h', ms[0]), L1 = a.font.layer('h', ms[1]); L0.paths = [A]; L0.components = []; L1.paths = [B]; L1.components = []; L0.visible = true; window.__ff.changed('layer');
    return { m0: ms[0], m1: ms[1] }; }, sq(100, 100, 300, 500), sq(200, 100, 400, 500)); await sleep(300);
  const px = (x, y) => p.evaluate(async (x, y) => { const s = window.__ff.screenOf([x, y]); const c = document.getElementById('editCanvas'); const r = c.getBoundingClientRect(); const k = c.width / r.width;
    const d = c.getContext('2d').getImageData(Math.round((s[0] - r.left) * k), Math.round((s[1] - r.top) * k), 1, 1).data; return [d[0], d[1], d[2]]; }, x, y);
  const red = (c) => c[0] > 180 && c[1] < 120 && c[2] < 120, blue = (c) => c[2] > 150 && c[0] < 160;
  const a1 = await px(150, 300), a2 = await px(250, 300), a3 = await px(350, 300);
  chk(red(a1), 'Master 1 sichtbar: gefüllt in seiner Master Color ' + a1);
  chk(red(a2), 'Überschneidung: erster Master liegt oben ' + a2);
  chk(blue(a3), 'aktiver zweiter Master gefüllt in seiner Farbe darunter ' + a3);
  await p.evaluate((m) => { const a = window.__ff.app; delete a.font.layer('h', m).visible; window.__ff.changed('layer'); }, info.m0); await sleep(250);
  const b1 = await px(150, 300); chk(!red(b1) && !blue(b1), 'Auge aus: kein Stapel mehr ' + b1);
  // F120: iColor-Ebene – Bild füllt die Bounding Box der winzigen Pfade der Master-Ebene, grüne Box sichtbar
  await p.evaluate((A, B) => { const a = window.__ff.app; a.font.project.axes = []; a.master = a.font.masters[0]; window.__ff.openEdit(['n'], false); const L = a.font.layer('n', a.master); L.paths = [A, B]; L.components = []; window.__ff.changed('layer'); },
    sq(50, -100, 52, -98), sq(548, 700, 550, 702)); await sleep(300);
  await p.click('[data-pal="colors"] [data-cl="addSbix"]'); await sleep(250);
  { const [fc] = await Promise.all([p.waitForFileChooser(), p.click('[data-pal="colors"] [data-cl="img"]')]); await fc.accept(['/tmp/ffimg/red.png']); } await sleep(800);
  const im = await p.evaluate(() => { const a = window.__ff.app; const S = a.font.layer('n', a.master).assoc.find((e) => (e.attr || {}).sbixSize !== undefined); return S && S.image; });
  const nat = await p.evaluate((d) => new Promise((r) => { const e = new Image(); e.onload = () => r([e.naturalWidth, e.naturalHeight]); e.src = d; }), im.data);
  chk(im.x === 50 && im.y === -100 && Math.abs(nat[1] * im.sy - 802) < 0.5, 'iColor-Bild in die Bounding Box der Master-Pfade gesetzt ' + JSON.stringify([im.x, im.y, im.sy, nat]));
  const gr = await p.evaluate(async () => { const o = CanvasRenderingContext2D.prototype.strokeRect; const hits = []; CanvasRenderingContext2D.prototype.strokeRect = function (...a) { if (/40, ?170, ?80/.test(String(this.strokeStyle))) hits.push(a); return o.apply(this, a); };
    window.__ff.changed('view'); await new Promise((r) => setTimeout(r, 300)); CanvasRenderingContext2D.prototype.strokeRect = o; const s0 = window.__ff.screenOf([50, 702]), s1 = window.__ff.screenOf([550, -100]); const c = document.getElementById('editCanvas').getBoundingClientRect();
    return { hits, s0: [s0[0] - c.left, s0[1] - c.top], s1: [s1[0] - c.left, s1[1] - c.top] }; });
  { const h = gr.hits[0]; chk(h && Math.abs(h[0] - gr.s0[0]) < 2 && Math.abs(h[1] - gr.s0[1]) < 2 && Math.abs(h[0] + h[2] - gr.s1[0]) < 2, 'grüne Bounding Box um die Master-Pfade ' + JSON.stringify(gr)); }
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
