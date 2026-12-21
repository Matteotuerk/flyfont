// View › Show Nodes (Foreground/Background/Extra Nodes/Node Labels), offene Enden als Querstrich, Geist beim Ziehen,
// schräger Metrikrahmen bei Kursivwinkel, Text-Werkzeug: Caret-Dreiecke + LSB/RSB, Kontextmenü nur mit passenden Befehlen
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 860 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  let ok = true; p.setDefaultTimeout(10000); const chk = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) ok = false; };
  const sq = (x, y, w, h) => ({ closed: true, pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map((a) => ({ a: a.slice(), l: a.slice(), r: a.slice(), smooth: false })) });
  await p.evaluate((t) => window.__ff.openText(t, 'R.glyphs'), require('fs').readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate((A, B) => { const f = window.__ff.app.font; const g = f.addGlyph('nvtest'); for (const m of f.masters) { g.layers[m].paths = [A, B]; g.layers[m].width = 700; } window.__ff.changed('font'); window.__ff.openEdit(['nvtest'], false); }, sq(100, 0, 300, 600), sq(250, 200, 300, 200)); await sleep(400);
  const px = () => p.evaluate(() => { const c = document.getElementById('editCanvas'); return Array.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data); });
  const diff = (a, c) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - c[i]) + Math.abs(a[i + 1] - c[i + 1]) + Math.abs(a[i + 2] - c[i + 2]) > 30) n++; return n; };
  // Menü
  const sub = await p.evaluate(() => { const c = window.__ff.commands; return ['nodesFg', 'nodesBg', 'extraNodes', 'nodeLabels'].map((id) => { const x = c.find((k) => k.id === id); return x && (typeof x.label === 'function' ? x.label() : x.label); }); });
  chk(sub.join('|') === 'In Foreground|In Background|Extra Nodes|Node Labels', 'View › Show Nodes: ' + sub.join(', '));
  // In Foreground aus → Punkte verschwinden
  const a0 = await px(); await p.evaluate(() => { window.__ff.runCmd('nodesFg'); }); await sleep(200); const a1 = await px();
  chk(await p.evaluate(() => window.__ff.app.settings.showNodes === false) && diff(a0, a1) > 150, 'In Foreground aus blendet Punkte aus (' + diff(a0, a1) + ' px)');
  await p.evaluate(() => { window.__ff.runCmd('nodesFg'); }); await sleep(200);
  // Extra Nodes: Kreuzungen der beiden Rechtecke
  const e0 = await px(); await p.evaluate(() => { window.__ff.runCmd('extraNodes'); }); await sleep(200); const e1 = await px();
  chk(diff(e0, e1) > 40, 'Extra Nodes zeigt Schnittpunkte (' + diff(e0, e1) + ' px)'); await p.screenshot({ path: '/tmp/ffshots/extranodes.png' });
  await p.evaluate(() => { window.__ff.runCmd('extraNodes'); }); await sleep(150);
  // In Background
  await p.evaluate((B) => { const a = window.__ff.app; const L = a.font.layer('nvtest', a.master); L.background = { paths: [B], components: [], anchors: [] }; window.__ff.changed('layer'); }, sq(30, 650, 120, 120)); await sleep(200);
  const g0 = await px(); await p.evaluate(() => { window.__ff.runCmd('nodesBg'); }); await sleep(200); const g1 = await px();
  chk(diff(g0, g1) > 30, 'In Background zeigt Hintergrund-Punkte (' + diff(g0, g1) + ' px)');
  // offener Pfad: Querstrich statt Ring
  await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('nvtest', a.master); L.background = null; L.paths.push({ closed: false, pts: [[600, 100], [600, 500]].map((q) => ({ a: q.slice(), l: q.slice(), r: q.slice(), smooth: false })) }); window.__ff.changed('layer'); }); await sleep(200);
  const end = await p.evaluate(() => { const c = document.getElementById('editCanvas'); const r = c.getBoundingClientRect(); const s = window.__ff.screenOf([600, 100]); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const dpr = c.width / r.width;
    const at = (dx, dy) => { const x = Math.round((s[0] - r.left + dx) * dpr), y = Math.round((s[1] - r.top + dy) * dpr); const i = (y * c.width + x) * 4; return d[i] + d[i + 1] + d[i + 2]; };
    return { side: Math.min(at(7, 0), at(-7, 0)), below: at(0, 7) }; });
  chk(end.side < 600 && end.below > 600, 'offenes Ende: waagrechter Querstrich quer zum senkrechten Pfad ' + JSON.stringify(end));
  // Geist beim Ziehen
  await p.evaluate(() => { const a = window.__ff.app; a.font.layer('nvtest', a.master).paths.pop(); window.__ff.setTool('select'); window.__ff.changed('layer'); }); await sleep(200);
  const s = await p.evaluate(() => window.__ff.screenOf([100, 0])); await p.mouse.move(s[0], s[1]); await p.mouse.down(); await p.mouse.move(s[0] - 40, s[1] - 40, { steps: 5 }); await sleep(150);
  const ghost = await p.evaluate((x, y) => { const c = document.getElementById('editCanvas'); const r = c.getBoundingClientRect(); const dpr = c.width / r.width; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const br = (xx, yy) => { const i = ((Math.round((yy - r.top) * dpr)) * c.width + Math.round((xx - r.left) * dpr)) * 4; return d[i] + d[i + 1] + d[i + 2]; };
    let n = 0; for (let k = 15; k < 60; k++) { const a = Math.min(br(x + k, y), br(x + k, y - 0.5), br(x + k, y + 0.5)); if (a < br(x + k, y + 6) - 25) n++; } return n; }, s[0], s[1]);
  await p.screenshot({ path: '/tmp/ffshots/dragghost.png' }); await p.mouse.up(); await sleep(150);
  chk(ghost > 10, 'heller Geist der alten Kontur beim Ziehen (' + ghost + ')');
  await p.evaluate(() => { window.__ff.runCmd('undo'); }); await sleep(150);
  // Kursivwinkel: schräger Rahmen
  const box = () => p.evaluate(() => { const c = document.getElementById('editCanvas'); const r = c.getBoundingClientRect(); const dpr = c.width / r.width; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const P = window.__ff.app.font.project;
    const col = (yy) => { const s = window.__ff.screenOf([0, yy]); const y = Math.round((s[1] - r.top) * dpr); let best = null, bv = 1e9; for (let dx = -90; dx <= 90; dx++) { const x = Math.round((s[0] - r.left) * dpr) + dx; const i = (y * c.width + x) * 4; const v = d[i] + d[i + 1] + d[i + 2]; if (Math.abs(d[i] - d[i + 2]) < 30 && v < bv) { bv = v; best = dx; } } return best; };
    return [col(P.ascender - 20), col(P.descender + 20)]; });
  const up = await box(); await p.evaluate(() => { const a = window.__ff.app; a.font.project.italicAngle = 12; for (const m of a.font.project.masters || []) delete m.italicAngle; window.__ff.changed('font'); }); await sleep(200); const it = await box();
  chk(up[0] != null && it[0] != null && it[1] != null && it[0] - it[1] > 20, 'Kursivwinkel 12°: Rahmenlinie schräg ' + JSON.stringify({ up, it }));
  await p.screenshot({ path: '/tmp/ffshots/italicframe.png' });
  await p.evaluate(() => { window.__ff.app.font.project.italicAngle = 0; window.__ff.changed('font'); });
  // Text-Werkzeug: LSB/RSB-Zahlen + Caret-Dreiecke
  await p.evaluate(() => { window.__ff.setTool('select'); window.__ff.changed('view'); }); await sleep(200); const t0 = await px();
  await p.evaluate(() => { window.__ff.setTool('text'); window.__ff.app.settings.showMetrics = true; }); await sleep(100);
  await p.evaluate(() => { const ui = 1; window.__ff.changed('view'); }); await sleep(100); const t1 = await px();
  chk(diff(t0, t1) > 60, 'Text-Werkzeug zeigt Zahlen/Caret (' + diff(t0, t1) + ' px)'); await p.screenshot({ path: '/tmp/ffshots/texttool-metrics.png' });
  // Kontextmenü
  await p.evaluate(() => { window.__ff.setTool('select'); window.__ff.app.sel.clear(); window.__ff.changed('sel'); }); await sleep(100);
  const menu = async (x, y) => { await p.mouse.click(x, y, { button: 'right' }); await sleep(150); const t = await p.evaluate(() => [...document.querySelectorAll('#ctxMenu [data-run]')].map((e) => e.dataset.run)); await p.keyboard.press('Escape'); await p.evaluate(() => { document.getElementById('ctxMenu').hidden = true; }); return t; };
  const far = await p.evaluate(() => window.__ff.screenOf([680, 750])); const m0 = await menu(far[0], far[1]);
  chk(!m0.includes('toggleSmooth') && !m0.includes('connectNodes'), 'leer: keine Punkt-Befehle ' + m0.join(','));
  chk(!m0.includes('closePaths'), 'ohne offene Pfade: kein Close Open Paths');
  const n1 = await p.evaluate(() => window.__ff.screenOf([400, 600])); const m1 = await menu(n1[0], n1[1]);
  chk(m1.includes('toggleSmooth') && m1.includes('setStart') && !m1.includes('addHHint') && !m1.includes('connectNodes'), 'ein Punkt: Smooth/Start ja, Hint/Connect nein ' + m1.join(','));
  const html = await p.evaluate(() => document.getElementById('ctxMenu').innerHTML); chk(!/sep[^>]*>\s*<[^>]*sep/.test(html), 'keine doppelten Trennlinien');
  chk(!errs.length, 'keine Seitenfehler ' + errs.join(' | '));
  console.log(ok ? 'alles ok' : 'FEHLER'); await b.close(); process.exit(ok ? 0 : 1);
})();
