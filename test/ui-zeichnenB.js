// Runde 3 (Zuteilung Bauteile): Zeichnen HS3-006/012/013, View › Show Metrics HS3-246
const puppeteer = require('/tmp/w/node_modules/puppeteer-core'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => { const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } }); const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack || String(e)));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]'); await sleep(200);
  const ev = (fn, ...a) => p.evaluate(fn, ...a);
  const fresh = async (paths) => { await ev((ps) => { const a = window.__ff.app, f = a.font; if (!f.glyph('zz')) f.addGlyph('zz'); const L = f.layer('zz', a.master); L.paths = ps; L.components = []; L.anchors = []; window.__ff.openEdit(['zz']); window.__ff.setTool('draw'); a.sel.clear(); window.__ff.changed('layer'); }, paths); await sleep(300); };
  const sc = (x, y) => ev((x, y) => window.__ff.screenOf([x, y]), x, y);
  const L = () => ev(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('zz', a.master).paths)); });
  // HS3-006: Umschalt beim Ziehen am neuen Punkt rastet den Griff auf 45°
  await fresh([]);
  let s = await sc(100, 100); await p.mouse.click(s[0], s[1]); await sleep(80);
  s = await sc(300, 100); const t = await sc(400, 130); await p.mouse.move(s[0], s[1]); await p.mouse.down(); await p.mouse.move((s[0] + t[0]) / 2, (s[1] + t[1]) / 2, { steps: 3 }); await p.keyboard.down('Shift'); await p.mouse.move(t[0], t[1], { steps: 4 }); await p.mouse.up(); await p.keyboard.up('Shift'); await sleep(100);
  let ps = await L(); const q = ps[0].pts[1]; ok(Math.abs(q.r[1] - q.a[1]) < 0.6, 'Umschalt: Griff waagrecht eingerastet (' + q.r.map(Math.round) + ')');
  // HS3-013: eigenen letzten Punkt nochmal klicken → kein zweiter Punkt
  s = await sc(300, 100); await p.mouse.click(s[0], s[1]); await sleep(80);
  ps = await L(); ok(ps[0].pts.length === 2, 'letzten Punkt erneut geklickt: weiterhin 2 Punkte (' + ps[0].pts.length + ')');
  await p.keyboard.down('Alt'); await p.mouse.click(s[0], s[1]); await p.keyboard.up('Alt'); await sleep(80);
  ps = await L(); ok(ps[0].pts.length === 2, 'auch mit Alt kein Punkt der Länge 0 (' + ps[0].pts.length + ')');
  // HS3-012: auf das Ende eines anderen offenen Pfads klicken verbindet beide
  const pt = (x, y) => ({ a: [x, y], l: [x, y], r: [x, y] });
  await fresh([{ closed: false, pts: [pt(100, 300), pt(200, 300)] }, { closed: false, pts: [pt(400, 300), pt(500, 300)] }]);
  s = await sc(200, 300); await p.mouse.click(s[0], s[1]); await sleep(80); /* Ende von Pfad 1 aufnehmen */
  s = await sc(400, 300); await p.mouse.click(s[0], s[1]); await sleep(120);
  ps = await L(); ok(ps.length === 1 && ps[0].pts.length === 4 && !ps[0].closed, 'zwei offene Pfade verbunden (' + ps.length + ' Pfad, ' + (ps[0] && ps[0].pts.map((x) => x.a[0]).join(',')) + ')');
  await ev(() => window.__ff.runCmd('undo')); await sleep(100);
  ps = await L(); ok(ps.length === 2, 'Rückgängig trennt wieder (' + ps.length + ')');
  // umgekehrt: am Anfang aufnehmen, auf den Anfang des anderen klicken
  await fresh([{ closed: false, pts: [pt(100, 300), pt(200, 300)] }, { closed: false, pts: [pt(400, 300), pt(500, 300)] }]);
  s = await sc(100, 300); await p.mouse.click(s[0], s[1]); await sleep(80); s = await sc(500, 300); await p.mouse.click(s[0], s[1]); await sleep(120);
  ps = await L(); ok(ps.length === 1 && ps[0].pts.map((x) => x.a[0]).join() === '200,100,500,400', 'Richtung beim Verbinden stimmt (' + (ps[0] && ps[0].pts.map((x) => x.a[0]).join(',')) + ')');
  // HS3-246: View › Show Metrics schaltet Linien und Zonen wirklich aus
  await fresh([{ closed: true, pts: [pt(100, 0), pt(300, 0), pt(300, 200)] }]);
  const px = async () => { const s = await ev(() => { const a = window.__ff.app; const p = a.font.project; const m = p.masters.find((x) => x.name === a.master) || {}; const xh = m.xHeight != null ? +m.xHeight : +p.xHeight; return window.__ff.screenOf([20, xh]); });
    const b64 = await p.screenshot({ encoding: 'base64', clip: { x: Math.round(s[0]), y: Math.round(s[1]) - 1, width: 1, height: 3 } }); return ev(async (src) => { const im = new Image(); im.src = 'data:image/png;base64,' + src; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, 1, 3).data; return Math.min(d[0], d[4], d[8]) + ',' + Math.min(d[1], d[5], d[9]) + ',' + Math.min(d[2], d[6], d[10]); }, b64); };
  const on = await px(); await ev(() => window.__ff.runCmd('toggleMetrics')); await sleep(200); const off = await px();
  ok(on !== off && +off.split(',')[0] > +on.split(',')[0], 'Metriklinie an x-Höhe verschwindet (' + on + ' → ' + off + ')');
  await ev(() => window.__ff.runCmd('toggleMetrics')); await sleep(150); ok((await px()) === on, 'wieder eingeschaltet');
  // HS3-085: Umschalt-Rahmen über schon Gewähltem wählt es ab
  await fresh([{ closed: true, pts: [pt(100, 0), pt(300, 0), pt(300, 200), pt(100, 200)] }]);
  await ev(() => { window.__ff.setTool('select'); const a = window.__ff.app; a.sel = new Set(['n:0:0', 'n:0:1']); window.__ff.changed('sel'); }); await sleep(100);
  let r1 = await sc(450, 100), r2 = await sc(280, -30); await p.keyboard.down('Shift'); await p.mouse.move(r1[0], r1[1]); await p.mouse.down(); await p.mouse.move(r2[0], r2[1], { steps: 5 }); await p.mouse.up(); await p.keyboard.up('Shift'); await sleep(100);
  let sel = await ev(() => [...window.__ff.app.sel].sort().join(' '));
  ok(sel === 'n:0:0', 'Umschalt-Rahmen nimmt den gewählten Punkt weg (' + sel + ')');
  r1 = await sc(450, 100); r2 = await sc(280, 230); await p.keyboard.down('Shift'); await p.mouse.move(r1[0], r1[1]); await p.mouse.down(); await p.mouse.move(r2[0], r2[1], { steps: 5 }); await p.mouse.up(); await p.keyboard.up('Shift'); await sleep(100);
  sel = await ev(() => [...window.__ff.app.sel].sort().join(' ')); ok(sel === 'n:0:0 n:0:2', 'und fügt nicht Gewählte hinzu (' + sel + ')');
  // HS3-174: senkrechte Schreibrichtung zentriert die Ansicht neu
  await ev(() => { window.__ff.openEdit(['zz', 'zz', 'zz']); window.__ff.runCmd('textVertical'); }); await sleep(300);
  const vis = await ev(() => { const a = window.__ff.app; const s = window.__ff.screenOf([150, 100]); return [s[0] > 0 && s[0] < innerWidth && s[1] > 0 && s[1] < innerHeight, s.map(Math.round)]; });
  ok(vis[0], 'senkrecht: aktive Glyphe im Bild (' + vis[1] + ')');
  await ev(() => window.__ff.runCmd('textVertical')); await sleep(150);
  ok(errs.length === 0, 'keine Seitenfehler ' + errs.join('\n'));
  console.log(fails ? fails + ' FEHLER' : 'alles ok'); await b.close(); process.exit(fails ? 1 : 0); })();
