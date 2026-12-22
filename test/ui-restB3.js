// Restlücken out_B Teil 3: Spiegeln an Ebenenmitte mit Metrikpunkt (B50), Ecken-Bauteile beim Spiegeln (B51), Align Selection mit Ursprung und Ankern (B54)
const puppeteer = require('/tmp/w/node_modules/puppeteer-core');
const fs = require('fs'); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FEHLER ') + m); if (!c) fails++; };
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], defaultViewport: { width: 1400, height: 900 } });
  const p = await b.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.stack));
  await p.goto('file:///tmp/ff/index.html'); await sleep(300); await p.click('[data-w="close"]');
  await p.evaluate((t) => window.__ff.openText(t, 'U.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/GlyphsUnitTestSans3.glyphs', 'utf8')); await sleep(300);
  await p.evaluate(() => { window.__ff.openEdit(['A'], true); window.__ff.setTool('select'); }); await sleep(200);
  // B50: Metrikpunkt-Ursprung: waagrecht an der Ebenenmitte spiegeln
  const r50 = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); const w = L.width; const q0 = L.paths[0].pts.map((q) => q.a.slice()); a.sel.clear(); L.paths[0].pts.forEach((_, i) => a.sel.add('n:0:' + i));
    a.settings.tOriginMode = 'box'; a.settings.tOriginY = 'xh2'; window.__ff.changed('sel'); window.__ff.runCmd('flipH'); const q1 = a.font.layer('A', a.master).paths[0].pts.map((q) => q.a);
    delete a.settings.tOriginY; window.__ff.runCmd('undo'); return q0.every((q) => q1.some((r) => Math.abs(r[0] - (w - q[0])) < 0.6 && Math.abs(r[1] - q[1]) < 0.6)); });
  ok(r50, 'Spiegeln mit Metrikpunkt: an der Mitte der Ebene (Breite/2)');
  // B54: Align Selection nimmt den Ursprung (links)
  const r54 = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); const P = L.paths[0].pts; let bi = 0, bj = 1, best = -1;
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const dy = Math.abs(P[i].a[1] - P[j].a[1]), dx = Math.abs(P[i].a[0] - P[j].a[0]); if (dy > dx && dy - dx > best) { best = dy - dx; bi = i; bj = j; } }
    const xs = [P[bi].a[0], P[bj].a[0]]; a.sel = new Set(['n:0:' + bi, 'n:0:' + bj]); a.settings.tOrigin = 'ml'; a.settings.tOriginMode = 'box'; window.__ff.changed('sel'); window.__ff.runCmd('alignSel');
    const Q = a.font.layer('A', a.master).paths[0].pts; const r = [Q[bi].a[0], Q[bj].a[0]]; window.__ff.runCmd('undo'); a.settings.tOrigin = 'c'; return { ok: r[0] === r[1] && r[0] === Math.min(...xs), xs, r }; });
  ok(r54.ok, 'Align Selection richtet an der linken Kante aus, wenn der Ursprung links ist (' + JSON.stringify(r54) + ')');
  const ra = await p.evaluate(() => { const a = window.__ff.app; const L = a.font.layer('A', a.master); const P = L.paths[0].pts; const k = L.anchors.findIndex((x) => x.name === 'top'); a.sel = new Set(['a:' + k, 'n:0:0', 'n:0:1']); window.__ff.changed('sel'); window.__ff.runCmd('alignSel');
    const an = a.font.layer('A', a.master).anchors[k]; const mx = (P[0].a[0] + P[1].a[0]) / 2; window.__ff.runCmd('undo'); return { x: an.x, mx }; });
  ok(Math.abs(ra.x - Math.round(ra.mx)) <= 1, 'Anker + zwei Punkte: Anker mittig dazwischen (' + JSON.stringify(ra) + ')');
  // B63/B64: Kachel-Zeichen – gelbe Notiz bei Anmerkung auf der Master-Ebene, schwarzes „i“ bei eigenen Glyph-Eigenschaften
  const marks = await p.evaluate(() => { const a = window.__ff.app; const draw = (g) => { const c = document.createElement('canvas'); c.width = 120; c.height = 120; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 120, 120); window.__ffOv.tileMarks(x, g, { x: 0, y: 0, w: 100, h: 110 }, 100, false); const d = x.getImageData(0, 0, 100, 110).data; let yel = 0, blk = 0; for (let i = 0; i < d.length; i += 4) { if (d[i] > 200 && d[i + 1] > 170 && d[i + 2] < 120) yel++; if (d[i] < 60 && d[i + 1] < 60 && d[i + 2] < 75) blk++; } return { yel, blk }; };
    const g = a.font.glyph('a'); const L = g.layers[a.master]; const n0 = draw(g); L.annotations = [{ type: 'text', x: 10, y: 10, text: 'x' }]; const n1 = draw(g); delete L.annotations; g.extra = g.extra || {}; g.extra.script = 'latin'; const n2 = draw(g); delete g.extra.script; return { n0, n1, n2 }; });
  ok(marks.n0.yel === 0 && marks.n1.yel > 10, 'Anmerkung auf der Master-Ebene: gelbe Notiz in der Kachel (' + JSON.stringify(marks) + ')');
  ok(marks.n0.blk === 0 && marks.n2.blk > 10, 'eigene Glyph-Eigenschaft (Script): schwarzes Info-Zeichen');
  // B69: Bilder in der Übersicht (leere Glyphe immer, sonst mit Show Image)
  const img = await p.evaluate(async () => { const a = window.__ff.app; const c0 = document.createElement('canvas'); c0.width = 40; c0.height = 40; const x0 = c0.getContext('2d'); x0.fillStyle = '#e03030'; x0.fillRect(0, 0, 40, 40); const data = c0.toDataURL();
    const g = a.font.glyph('a'); const L = g.layers[a.master]; L.image = { path: 'r.png', data, x: 0, y: 0, sx: 10, sy: 10, angle: 0, alpha: 1 }; await new Promise((r) => { const im = new Image(); im.onload = r; im.src = data; }); await new Promise((r) => setTimeout(r, 50));
    const draw = (has) => { const c = document.createElement('canvas'); c.width = 120; c.height = 120; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 120, 120); for (const f of window.__ffOvImg.hooks) f(x, g, (q) => [10 + q[0] * 0.1, 90 - q[1] * 0.1], 0.1, { x: 0, y: 0, w: 120, h: 120 }, has); const d = x.getImageData(0, 0, 120, 120).data; let red = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i] - d[i + 1] > 60) red++; return red; };
    draw(false); await new Promise((r) => setTimeout(r, 60)); const empty = draw(false); a.settings.showImage = false; const hidden = draw(true), emptyHidden = draw(false); a.settings.showImage = true; const shown = draw(true); delete L.image; return { empty, hidden, emptyHidden, shown }; });
  ok(img.empty > 100 && img.emptyHidden > 100 && img.hidden === 0 && img.shown > 100, 'Übersicht zeigt Bilder: leere Glyphe immer, sonst nur mit View › Show Image (' + JSON.stringify(img) + ')');
  // B135/B189/B191: Bilder per Dateiname und per Ziehen auf eine Kachel
  const imb = await p.evaluate(async () => { const a = window.__ff.app; const mk = (n) => { const c = document.createElement('canvas'); c.width = 8; c.height = 8; const x = c.getContext('2d'); x.fillStyle = '#0a0'; x.fillRect(0, 0, 8, 8); const b = atob(c.toDataURL().split(',')[1]); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new File([u], n, { type: 'image/png' }); };
    const names = a.font.glyphs.slice(0, 3).map((g) => g.name); const n = await window.__ffOvImg.addImages([mk(names[0] + '.png'), mk(names[1] + ' 32.png'), mk('gibtsnicht.png')]);
    const has = names.map((nm) => !!(a.font.glyph(nm).layers[a.master].image));
    for (const nm of names) delete a.font.glyph(nm).layers[a.master].image;
    window.__ff.runCmd('undo'); return { n, has, sizeName: window.__ffOvImg.glyphForFile(names[1] + ' 32.png').name === names[1] }; });
  ok(imb.n === 2 && imb.has[0] && imb.has[1] && !imb.has[2] && imb.sizeName, 'Add Image mit mehreren Dateien ordnet nach Dateinamen zu (' + JSON.stringify(imb) + ')');
  await p.evaluate(() => window.__ff.runCmd('fontTab')); await sleep(300);
  const dropTo = await p.evaluate(async () => { const a = window.__ff.app; const cv = document.getElementById('fontCanvas'); const R = cv.getBoundingClientRect(); const c = document.createElement('canvas'); c.width = 4; c.height = 4; const blob = await new Promise((r) => c.toBlob(r)); const f = new File([blob], 'irgendwas.png', { type: 'image/png' }); const dt = new DataTransfer(); dt.items.add(f);
    const x = R.left + 30, y = R.top + 80; cv.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, clientX: x, clientY: y, bubbles: true, cancelable: true })); await new Promise((r) => setTimeout(r, 300));
    const g = a.font.glyphs.find((gg) => gg.layers[a.master] && gg.layers[a.master].image && gg.layers[a.master].image.path === 'irgendwas.png'); return g ? g.name : 'nix ' + a.tab + ' ' + (window.__ffOvImg.glyphAt({ clientX: x, clientY: y }) || {}).name + ' ' + R.width; });
  ok(!!dropTo && !/^nix/.test(dropTo), 'Bild auf eine Kachel ziehen legt es in diese Glyphe (' + dropTo + ')');
  // D92: Align Selection mit Punkt + Komponente nutzt den Anker „origin“ der Komponenten-Glyphe
  const d92 = await p.evaluate(() => { const a = window.__ff.app; window.__ff.openEdit(['A'], true); window.__ff.setTool('select'); const L = a.font.layer('A', a.master); const ref = a.font.glyphs.find((g) => g.name !== 'A' && a.font.layer(g.name, a.master) && !a.font.layer(g.name, a.master).components.length).name;
    const RL = a.font.layer(ref, a.master); RL.anchors = (RL.anchors || []).filter((x) => x.name !== 'origin').concat([{ name: 'origin', x: 40, y: 10 }]); L.components.push({ ref, x: 0, y: 0 }); const ci = L.components.length - 1; const q = L.paths[0].pts[0].a.slice();
    a.sel = new Set(['n:0:0', 'k:' + ci]); window.__ff.runCmd('alignSel'); const c = a.font.layer('A', a.master).components[ci]; const r = [c.x, c.y, q[0] - 40, q[1] - 10]; window.__ff.runCmd('undo'); L.components.splice(ci, 1); RL.anchors = RL.anchors.filter((x) => x.name !== 'origin'); return r; });
  ok(d92[0] === d92[2] && d92[1] === d92[3], 'Punkt + Komponente: der Anker „origin“ landet auf dem Punkt (' + d92 + ')');
  // B99/D3: senkrechte Metrik – Info-Feld in senkrechter Schreibrichtung zeigt TSB/BSB/Höhe; Glyph-Info schaltet um
  const vm = await p.evaluate(async () => { const a = window.__ff.app; const sl = (ms) => new Promise((r) => setTimeout(r, ms)); window.__ff.openEdit(['A'], true); window.__ff.setTool('select'); a.settings.infoBox = true; window.__ff.runCmd('textVertical'); await sl(200);
    const has = !!document.getElementById('ib_tsb') && !!document.getElementById('ib_bsb') && !!document.getElementById('ib_vw') && !document.getElementById('ib_lsb');
    const b = a.font.bounds('A', a.master); const asc = a.font.project.ascender; const i = document.getElementById('ib_tsb'); i.value = '100'; i.dispatchEvent(new Event('change', { bubbles: true })); await sl(150);
    const L = a.font.layer('A', a.master); const vo = L.vertOrigin; const tsb = asc - (L.vertOrigin || 0) - b.yMax; const j = document.getElementById('ib_bsb'); j.value = '50'; j.dispatchEvent(new Event('change', { bubbles: true })); await sl(150);
    const top = asc - (L.vertOrigin || 0); const bsb = b.yMin - (top - L.vertWidth); document.activeElement && document.activeElement.blur(); window.__ff.runCmd('undo'); window.__ff.runCmd('undo'); window.__ff.runCmd('textVertical'); await sl(150);
    const L2 = a.font.layer('A', a.master); return { has, tsb, bsb, back: L2.vertOrigin == null && L2.vertWidth == null }; });
  ok(vm.has && Math.abs(vm.tsb - 100) < 0.01 && Math.abs(vm.bsb - 50) < 0.01 && vm.back, 'senkrecht: Info-Feld mit TSB/BSB/Höhe setzt vertikalen Ursprung/Breite (' + JSON.stringify(vm) + ')');
  // B123: Umbenennen – neuer Grundname übernimmt die Eigenschaften, nur Suffix nicht
  const rn = await p.evaluate(() => { const a = window.__ff.app; const f = a.font; const g = f.addGlyph ? f.addGlyph('eacute') : null; if (!g) return null; g.unicode = 0xe9; f.reindex && f.reindex();
    window.__ff.renameGlyph('eacute', 'plus'); const u1 = f.glyph('plus').unicode; window.__ff.renameGlyph('plus', 'plus.sc'); const u2 = f.glyph('plus.sc').unicode; window.__ff.renameGlyph('plus.sc', 'plus.pc'); const u3 = f.glyph('plus.pc').unicode; return [u1, u2, u3]; });
  ok(rn && rn[0] === 0x2b && rn[2] === rn[1], 'eacute → plus: Unicode folgt dem Namen (2B); plus.sc → plus.pc ändert nichts (' + JSON.stringify(rn) + ')');
  // D27: kleines Info-Feld der vorigen Glyphe im Text-Werkzeug (Name, Schloss, rechte Gruppe)
  const d27 = await p.evaluate(async () => { const sl = (ms) => new Promise((r) => setTimeout(r, ms)); const a = window.__ff.app, f = a.font; f.glyph('h').rightGroup = 'h'; f.glyph('n').leftGroup = 'n'; f.project.kerning = [{ left: '@h', right: '@n', value: -30, mv: {} }]; a.settings.infoBox = true; window.__ff.changed('font');
    window.__ff.openEdit(['h', 'n'], false); a.tabs[a.tab].active = 1; window.__ff.setTool('text'); window.__ff.changed('active'); await sl(300);
    const b = document.getElementById('ibPrev'); if (!b || b.hidden) return 'kein Feld'; const txt = b.querySelector('.ibpName').textContent + '|' + b.querySelector('#ibp_rg').value;
    b.querySelector('[data-pvlock]').click(); await sl(250); const exc = f.project.kerning.some((k) => k.left === 'h' && k.right === '@n');
    const i = b.querySelector('#ibp_rg'); i.value = 'hh'; i.dispatchEvent(new Event('change', { bubbles: true })); await sl(100); const grp = f.glyph('h').rightGroup;
    window.__ff.setTool('select'); await sl(150); const hid = b.hidden; return txt + '|' + exc + '|' + grp + '|' + hid; });
  ok(d27 === 'h|h|true|hh|true', 'Text-Werkzeug: kleines Feld der vorigen Glyphe mit Name, Schloss (Ausnahme) und Gruppe (' + d27 + ')');
  // B51: Ecken-Bauteile beim Spiegeln (Stichprobe aus CornerComponents.glyphs)
  await p.evaluate((t) => window.__ff.openText(t, 'C.glyphs'), fs.readFileSync('/tmp/gl/x/glyphslib-6.17.2/tests/data/CornerComponents.glyphs', 'utf8')); await sleep(300);
  const r51 = await p.evaluate(() => { const a = window.__ff.app; const names = a.font.glyphs.filter((g) => !/expectation|^_|^real_/.test(g.name) && Object.values(g.layers).some((L) => L.parts && L.parts.length)).map((g) => g.name); let good = 0, n = 0;
    for (const nm of names.filter((_, i) => i % 6 === 0)) for (const cmd of ['flipH', 'flipV']) { n++; window.__ff.openEdit([nm], true); a.sel.clear(); a.settings.tOrigin = 'c'; delete a.settings.tOriginY; window.__ff.changed('sel');
      const B = a.font.flatPaths(nm, a.master).flatMap((Q) => Q.pts.map((q) => cmd === 'flipH' ? [-q.a[0], q.a[1]] : [q.a[0], -q.a[1]])); window.__ff.runCmd(cmd); const A = a.font.flatPaths(nm, a.master).flatMap((Q) => Q.pts.map((q) => q.a)); window.__ff.runCmd('undo');
      const ax = cmd === 'flipH' ? 0 : 1; const d = Math.min(...A.map((q) => q[ax])) - Math.min(...B.map((q) => q[ax])); const sh = (q) => (ax ? [q[0], q[1] + d] : [q[0] + d, q[1]]);
      if (A.length === B.length && B.every((q) => { const s = sh(q); return A.some((r) => Math.abs(r[0] - s[0]) <= 3.5 && Math.abs(r[1] - s[1]) <= 3.5); })) good++; } return { good, n }; });
  ok(r51.good >= r51.n - 1, 'Gespiegelte Ecken-Bauteile bleiben am Punkt und spiegeln mit (' + r51.good + '/' + r51.n + ')');
  ok(!errs.length, 'keine Seitenfehler ' + errs.join(' | ').slice(0, 300));
  await b.close(); console.log(fails ? fails + ' FEHLER' : 'alles ok'); process.exit(fails ? 1 : 0);
})();
