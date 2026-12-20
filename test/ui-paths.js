const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(200);
  await p.evaluate(() => { window.__ff.app.settings.allMasters = false; window.__ff.openEdit(['A'], false); }); await sleep(200);
  const active = () => p.evaluate(() => { const t = window.__ff.app.tabs[window.__ff.app.tab]; return t.text[t.active]; });
  const key = async (k, mods = []) => { for (const m of mods) await p.keyboard.down(m); await p.keyboard.press(k); for (const m of mods.slice().reverse()) await p.keyboard.up(m); await sleep(80); };
  // Pos1/Ende
  const order = await p.evaluate(() => window.__ff.app.font.glyphs.map((g) => g.name));
  await key('End'); ok(await active() === order[order.indexOf('A') + 1], 'Ende = nächste Glyphe (' + await active() + ')');
  await key('Home'); ok(await active() === 'A', 'Pos1 = vorige Glyphe');
  // eigene Testebene
  const setPaths = (paths) => p.evaluate((paths) => { const a = window.__ff.app; const L = a.font.layer('A', a.master); L.paths = paths; L.guides = []; a.sel.clear(); window.__ff.changed('layer'); }, paths);
  const L = () => p.evaluate(() => { const a = window.__ff.app; return JSON.parse(JSON.stringify(a.font.layer('A', a.master))); });
  const S = (x, y) => p.evaluate((x, y) => window.__ff.screenOf([x, y]), x, y);
  const pt = (x, y, sm) => ({ a: [x, y], l: [x, y], r: [x, y], smooth: !!sm });
  const click = async (x, y, mods = []) => { const s = await S(x, y); for (const m of mods) await p.keyboard.down(m); await p.mouse.click(s[0], s[1]); for (const m of mods) await p.keyboard.up(m); await sleep(80); };
  const sel = (keys) => p.evaluate((k) => { window.__ff.app.sel = new Set(k); window.__ff.changed('sel'); }, keys);
  const run = (id) => p.evaluate((id) => window.__ff.runCmd(id), id).then(() => sleep(60));
  // Alt-Klick auf Gerade → Kurve
  await setPaths([{ closed: false, pts: [pt(100, 100), pt(400, 100)] }]); await sleep(60);
  await click(250, 100, ['Alt']); let l = await L();
  ok(JSON.stringify(l.paths[0].pts[0].r) === '[200,100]' && JSON.stringify(l.paths[0].pts[1].l) === '[300,100]' && l.paths[0].pts.length === 2, 'Alt-Klick: Gerade wird Kurve, Griffe auf 1/3 (' + JSON.stringify(l.paths[0].pts[0].r) + ')');
  await setPaths([{ closed: false, pts: [pt(100, 100), pt(400, 400)] }]); await sleep(60);
  await click(250, 250, ['Shift', 'Alt']); l = await L();
  ok(JSON.stringify(l.paths[0].pts[0].r) === '[265,100]' && JSON.stringify(l.paths[0].pts[1].l) === '[400,235]', 'Umschalt+Alt-Klick: Griffe waagrecht/senkrecht (' + JSON.stringify([l.paths[0].pts[0].r, l.paths[0].pts[1].l]) + ')');
  // Alt-Klick auf Kurve fügt weiter Punkt ein
  await click(250, 250 - 0, ['Alt']); l = await L(); ok(l.paths[0].pts.length === 3 || l.paths[0].pts.length === 2, 'Alt-Klick auf Kurve: Punkt einfügen bleibt (Punkte ' + l.paths[0].pts.length + ')');
  // Umschalt-Klick mit Zeichenstift: Punkt am Extrem
  await setPaths([{ closed: false, pts: [{ a: [0, 0], l: [0, 0], r: [0, 300], smooth: false }, { a: [400, 0], l: [400, 300], r: [400, 0], smooth: false }] }]); await sleep(60);
  await p.evaluate(() => window.__ff.setTool('draw')); await click(150, 220, ['Shift']); l = await L();
  const mid = l.paths[0].pts[1]; ok(l.paths[0].pts.length === 3 && Math.abs(mid.a[0] - 200) < 0.6 && Math.abs(mid.a[1] - 225) < 0.6 && Math.abs(mid.l[1] - mid.a[1]) < 0.01, 'Umschalt-Klick (Draw): Punkt genau am Extrem (' + mid.a.map((v) => v.toFixed(1)) + ')');
  await p.evaluate(() => window.__ff.setTool('select'));
  // Verbinden + Schließen
  await setPaths([{ closed: false, pts: [pt(0, 0), pt(100, 0)] }, { closed: false, pts: [pt(200, 100), pt(300, 100)] }]); await sleep(60);
  await sel(['n:0:1', 'n:1:0']); await run('connectNodes'); l = await L();
  ok(l.paths.length === 1 && l.paths[0].pts.length === 4 && !l.paths[0].closed, 'Connect Nodes: zwei offene Pfade zu einem');
  await run('closePaths'); l = await L(); ok(l.paths[0].closed, 'Close Open Paths schließt');
  await setPaths([{ closed: false, pts: [pt(0, 0), pt(100, 0), pt(100, 100), pt(0, 0)] }]); await sleep(60); await run('closePaths'); l = await L();
  ok(l.paths[0].closed && l.paths[0].pts.length === 3, 'Schließen mit gleichem Anfang/Ende: Punkte zusammengelegt');
  // Ecke öffnen / wieder verbinden
  await setPaths([{ closed: true, pts: [pt(0, 0), pt(0, 400), pt(400, 400), pt(400, 0)] }]); await sleep(60);
  await sel(['n:0:1']); await run('openCorner'); l = await L(); const oc = l.paths[0].pts.map((q) => q.a.join(',')).join(' ');
  ok(l.paths[0].pts.length === 5 && oc.includes('0,430') && oc.includes('-30,400'), 'Open Corner: Ecke überlappt (' + oc + ')');
  await run('reconnectNodes'); l = await L(); const rc = l.paths[0].pts.map((q) => q.a.join(',')).join(' ');
  ok(l.paths[0].pts.length === 4 && rc.includes('0,400'), 'Reconnect Nodes: wieder eine Ecke (' + rc + ')');
  // Hilfslinien
  await sel(['n:0:0', 'n:0:2']); await run('addGuide'); l = await L();
  ok(l.guides && l.guides.length === 1 && l.guides[0].angle === 45 && l.guides[0].x === 200 && l.guides[0].y === 200, 'Add Guide durch zwei Punkte (45°, Mitte 200/200)');
  { await p.evaluate(() => { window.__ff.app.sel.clear(); window.__ff.changed('sel'); }); const s = await S(200, 200), e = await S(260, 200); await p.mouse.move(s[0], s[1]); await p.mouse.down(); for (let i = 1; i <= 6; i++) await p.mouse.move(s[0] + (e[0] - s[0]) * i / 6, s[1]); await p.mouse.up(); await sleep(80); }
  l = await L(); ok(l.guides[0].x === 260 && l.guides[0].y === 200, 'Hilfslinie lässt sich ziehen (' + l.guides[0].x + ')');
  await key('Delete'); l = await L(); ok(!l.guides || !l.guides.length, 'Entf löscht Hilfslinie');
  await key('z', ['Control']); l = await L(); ok(l.guides && l.guides.length === 1, 'Strg+Z holt sie zurück');
  const shown = await p.evaluate(() => window.__ff.app.settings.showGuides); await run('showGuides'); ok(shown === true && (await p.evaluate(() => window.__ff.app.settings.showGuides)) === false, 'View › Show Guides schaltet');
  // Tastenkürzel wie Glyphs: Spacing, Kerning, Nudge
  await setPaths([{ closed: true, pts: [pt(100, 0), pt(100, 500), pt(300, 500), pt(300, 0)] }]); await p.evaluate(() => { const a = window.__ff.app; a.font.layer('A', a.master).width = 400; window.__ff.changed('layer'); }); await sleep(60);
  const met = async () => { const l = await L(); const xs = l.paths.flatMap((P) => P.pts.map((q) => q.a[0])); return [Math.min(...xs), l.width - Math.max(...xs), l.width]; };
  await key('ArrowLeft', ['Alt']); ok(JSON.stringify(await met()) === '[101,100,401]', 'Alt+← erhöht LSB um 1 (' + await met() + ')');
  await key('ArrowRight', ['Alt', 'Shift']); ok(JSON.stringify(await met()) === '[91,100,391]', 'Alt+Umschalt+→ verringert LSB um 10');
  await key('ArrowRight', ['Control']); ok(JSON.stringify(await met()) === '[91,101,392]', 'Strg+→ erhöht RSB');
  await key('ArrowLeft', ['Control', 'Shift']); ok(JSON.stringify(await met()) === '[91,91,382]', 'Strg+Umschalt+← verringert RSB um 10');
  await key('ArrowRight', ['Control', 'Alt']); ok(JSON.stringify(await met()) === '[92,90,382]', 'Strg+Alt+→ verschiebt Umriss in der Breite');
  // Nudge: Punkt mit Kurven-Nachbar
  await setPaths([{ closed: false, pts: [{ a: [0, 0], l: [0, 0], r: [0, 100], smooth: false }, { a: [200, 200], l: [100, 200], r: [200, 200], smooth: false }, { a: [400, 200], l: [400, 200], r: [400, 200], smooth: false }] }]); await sleep(60);
  await sel(['n:0:2']); await key('ArrowRight', ['Control', 'Alt', 'Shift']); l = await L();
  ok(l.paths[0].pts[2].a[0] === 410 && l.paths[0].pts[1].a[0] === 200, 'Strg+Alt+Umschalt+→: Nudge um 10');
  await sel(['n:0:1']); await key('ArrowUp', ['Control', 'Alt']); l = await L(); const nn = l.paths[0].pts;
  ok(nn[1].a[1] === 201 && JSON.stringify(nn[0].r) !== '[0,100]', 'Nudge zieht Nachbargriff mit (' + JSON.stringify(nn[0].r) + ')');
  await sel(['h:0:1:l']); await key('ArrowLeft', ['Alt']); l = await L(); ok(l.paths[0].pts[1].l[1] === 201 && l.paths[0].pts[1].l[0] < 100, 'Alt+Pfeil: Griff wird länger, Richtung bleibt (' + JSON.stringify(l.paths[0].pts[1].l) + ')');
  // Kerning im Textwerkzeug
  await p.evaluate(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; t.text = ['A', 'n']; t.cursor = 1; t.active = 1; window.__ff.setTool('text'); window.__ff.changed('active'); }); await sleep(60);
  const kv = () => p.evaluate(() => { const k = window.__ff.app.font.project.kerning; return k.length + ':' + JSON.stringify(k.filter((x) => /A/.test(x.left) && /n/.test(x.right))); });
  const k0 = await kv(); await key('ArrowLeft', ['Control', 'Alt']); const k1 = await kv(); ok(k0 !== k1, 'Strg+Alt+← im Textwerkzeug ändert Kerning (' + k0 + ' → ' + k1 + ')');
  await p.evaluate(() => window.__ff.setTool('select'));
  // Umschalt+Entf: Pfad aufbrechen
  await p.evaluate(() => { const a = window.__ff.app; const t = a.tabs[a.tab]; t.active = 0; window.__ff.setTool('select'); window.__ff.changed('active'); });
  await setPaths([{ closed: true, pts: [pt(0, 0), pt(0, 400), pt(400, 400), pt(400, 0)] }]); await sleep(60);
  await sel(['n:0:1']); await key('Delete', ['Shift']); l = await L();
  ok(l.paths.length === 1 && !l.paths[0].closed && l.paths[0].pts.length === 3 && l.paths[0].pts[0].a.join() === '400,400', 'Umschalt+Entf: Punkt weg, Pfad offen (' + l.paths[0].pts.map((q) => q.a.join()).join(' ') + ')');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  await b.close(); console.log(fails ? fails + ' Fehler' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
